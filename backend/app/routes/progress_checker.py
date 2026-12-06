import json
import os
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Literal, Optional
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.milestone import TaskMilestone
from app.models.progress_log import TaskProgressLog
from app.models.task import Task
from app.models.user import User
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/progress-checker", tags=["AI Progress Checker"])


class ProgressCheckRequest(BaseModel):
    task_id: int
    progress_update: str = Field(..., min_length=10, max_length=2000)
    provider: Literal["gemini", "grok", "both"]
    progress_percentage: Optional[int] = Field(default=None, ge=0, le=100)
    challenges: Optional[str] = Field(default=None, max_length=1000)


class ProviderResult(BaseModel):
    report: str
    response_time_seconds: float


class ProgressComparison(BaseModel):
    previous_percentage: Optional[int] = None
    current_percentage: int
    percentage_delta: Optional[int] = None
    work_completed_since_previous: str
    improvements_noticed: str
    remaining_work: str


class StructuredProgressReport(BaseModel):
    progress_summary: str
    progress_evaluation: Literal["On Track", "Needs Improvement", "Falling Behind"]
    strengths: list[str]
    areas_for_improvement: list[str]
    personalized_suggestions: list[str]
    recommended_next_steps: list[str]
    estimated_completion_time: str
    challenge_solutions: list[str] = []
    comparison: Optional[ProgressComparison] = None


class ProgressCheckResponse(BaseModel):
    log_id: int
    task_title: str
    task_description: Optional[str]
    provider: Literal["gemini", "grok", "both"]
    progress_percentage: int
    previous_percentage: Optional[int] = None
    challenges: Optional[str] = None
    gemini: Optional[ProviderResult] = None
    grok: Optional[ProviderResult] = None
    structured_report: Optional[StructuredProgressReport] = None
    created_at: datetime


class UpdatePercentageRequest(BaseModel):
    progress_percentage: int = Field(..., ge=0, le=100)


class MilestoneCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)


class MilestoneUpdateRequest(BaseModel):
    is_completed: bool


class MilestoneOut(BaseModel):
    id: int
    task_id: int
    title: str
    is_completed: bool
    created_at: datetime


class MilestoneStats(BaseModel):
    total: int
    completed: int
    remaining: int
    percentage: int


class ProgressHistoryItem(BaseModel):
    id: int
    progress_percentage: int
    previous_percentage: Optional[int] = None
    progress_update: str
    challenges: Optional[str] = None
    provider: str
    gemini_report: Optional[str] = None
    gemini_time_seconds: Optional[float] = None
    grok_report: Optional[str] = None
    grok_time_seconds: Optional[float] = None
    structured_report: Optional[StructuredProgressReport] = None
    created_at: datetime


class TaskProgressDetailsResponse(BaseModel):
    task_id: int
    latest_percentage: int
    previous_percentage: Optional[int] = None
    history: list[ProgressHistoryItem]
    milestones: list[MilestoneOut]
    milestone_stats: MilestoneStats


def build_prompt(
    task_title: str,
    task_description: Optional[str],
    progress_update: str,
    challenges: Optional[str] = None,
) -> str:
    desc_part = f"\nTask Description: {task_description}" if task_description else ""
    challenges_part = f"\nChallenges / Blockers: {challenges}" if challenges else ""
    return (
        "You are a task progress analyst. Analyze the user's progress update for the given task "
        "and produce a structured report. Base your analysis ONLY on what the user has described. "
        "Do not invent completed work or fabricate percentages. "
        "If the information is insufficient for an exact estimate, say the percentage is approximate.\n\n"
        f"Task Title: {task_title}{desc_part}\n"
        f"Progress Update: {progress_update}{challenges_part}\n\n"
        "Respond with the following sections in order:\n"
        "1. Completed Work\n"
        "2. Remaining Work\n"
        "3. Estimated Completion Percentage (with note if approximate)\n"
        "4. Current Task Status\n"
        "5. Progress Feedback\n"
        "6. Suggested Next Focus\n"
    )


def call_gemini(prompt: str, expect_json: bool = False) -> tuple[str, float]:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="Gemini is not configured. Set GEMINI_API_KEY in backend/.env.",
        )
    model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    gen_config: dict = {"temperature": 0.3}
    if expect_json:
        gen_config["responseMimeType"] = "application/json"

    req = Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        data=json.dumps({
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": gen_config,
        }).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )
    start = time.perf_counter()
    try:
        with urlopen(req, timeout=30) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except HTTPError as e:
        raise HTTPException(status_code=502, detail=f"Gemini request failed: HTTP {e.code}.")
    except (URLError, TimeoutError):
        raise HTTPException(status_code=502, detail="Could not connect to Gemini.")
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="Gemini returned an invalid response.")
    elapsed = round(time.perf_counter() - start, 2)

    try:
        parts = payload["candidates"][0]["content"]["parts"]
        result = "\n".join(
            part["text"] for part in parts
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        ).strip()
    except (KeyError, IndexError, TypeError):
        raise HTTPException(status_code=502, detail="Gemini returned no usable text.")

    if not result:
        raise HTTPException(status_code=502, detail="Gemini returned an empty response.")
    return result, elapsed


def call_grok(prompt: str) -> tuple[str, float]:
    api_key = os.getenv("GROK_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="Grok is not configured. Set GROK_API_KEY in backend/.env.",
        )

    is_groq = api_key.startswith("gsk_")
    endpoint = (
        "https://api.groq.com/openai/v1/chat/completions"
        if is_groq
        else "https://api.x.ai/v1/chat/completions"
    )
    configured_model = os.getenv("GROK_MODEL", "")
    if is_groq:
        model = configured_model if configured_model and not configured_model.startswith("grok-") else "openai/gpt-oss-20b"
    else:
        model = configured_model or "grok-3-mini"

    payload = json.dumps({
        "model": model,
        "messages": [
            {
                "role": "user",
                "content": prompt,
            }
        ],
        "temperature": 0.3,
    }).encode("utf-8")
    req = Request(
        endpoint,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
            "User-Agent": "Taskly/1.0",
        },
        method="POST",
    )
    start = time.perf_counter()
    try:
        with urlopen(req, timeout=30) as response:
            data = json.loads(response.read().decode("utf-8"))
    except HTTPError as e:
        raise HTTPException(status_code=502, detail=f"Grok request failed: HTTP {e.code}.")
    except (URLError, TimeoutError):
        raise HTTPException(status_code=502, detail="Could not connect to Grok.")
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="Grok returned an invalid response.")
    elapsed = round(time.perf_counter() - start, 2)

    try:
        result = data["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError, TypeError):
        raise HTTPException(status_code=502, detail="Grok returned no usable text.")

    if not result:
        raise HTTPException(status_code=502, detail="Grok returned an empty response.")
    return result, elapsed


def generate_structured_report(
    provider: Literal["gemini", "grok", "both"],
    task: Task,
    progress_update: str,
    current_pct: int,
    challenges: Optional[str],
    prev_log: Optional[TaskProgressLog],
) -> Optional[StructuredProgressReport]:
    prev_section = ""
    if prev_log is not None:
        prev_section = (
            f"\nPrevious Progress Log:\n"
            f"- Previous Percentage: {prev_log.progress_percentage}%\n"
            f"- Previous Update: {prev_log.progress_update}\n"
        )
    else:
        prev_section = "\nPrevious Progress Log: None (this is the first check-in).\n"

    due_str = task.due_date.isoformat() if task.due_date else "No due date"
    challenges_str = challenges if challenges else "None mentioned"

    prompt = (
        "You are an expert productivity and task progress coach. "
        "Analyze ONLY the real task details, user's update, challenges, and previous update below. "
        "Do NOT invent completed work. Return ONLY valid JSON with this exact schema:\n"
        "{\n"
        '  "progress_summary": "2-3 sentence summary of current progress",\n'
        '  "progress_evaluation": "On Track" | "Needs Improvement" | "Falling Behind",\n'
        '  "strengths": ["specific strength 1", "specific strength 2"],\n'
        '  "areas_for_improvement": ["area 1", "area 2"],\n'
        '  "personalized_suggestions": ["actionable suggestion 1", "actionable suggestion 2", "actionable suggestion 3"],\n'
        '  "recommended_next_steps": ["next step 1", "next step 2"],\n'
        '  "estimated_completion_time": "realistic estimate based on remaining work, or note if approximate",\n'
        '  "challenge_solutions": ["practical solution if challenges were given, else empty list []"],\n'
        '  "comparison": {\n'
        '    "work_completed_since_previous": "what changed since previous update",\n'
        '    "improvements_noticed": "positive momentum or quality noticed",\n'
        '    "remaining_work": "what still remains"\n'
        "  }  // set comparison to null if there is no previous log\n"
        "}\n\n"
        f"Task Title: {task.title}\n"
        f"Task Description: {task.description or 'None'}\n"
        f"Task Priority: {task.priority} | Due Date: {due_str} | Status: {task.status}\n"
        f"Current Progress Percentage: {current_pct}%\n"
        f"Current Progress Update: {progress_update}\n"
        f"Challenges / Blockers Faced: {challenges_str}\n"
        f"{prev_section}"
    )

    try:
        if provider in ("gemini", "both"):
            raw, _ = call_gemini(prompt, expect_json=True)
        else:
            raw, _ = call_grok(prompt)
            raw = raw.strip()
            if raw.startswith("```"):
                raw = raw.split("\n", 1)[-1].rsplit("```", 1)[0].strip()

        parsed = json.loads(raw)
        eval_val = parsed.get("progress_evaluation", "On Track")
        if eval_val not in ("On Track", "Needs Improvement", "Falling Behind"):
            eval_val = "Needs Improvement"

        comp_obj = None
        if prev_log is not None and isinstance(parsed.get("comparison"), dict):
            c = parsed["comparison"]
            comp_obj = ProgressComparison(
                previous_percentage=prev_log.progress_percentage,
                current_percentage=current_pct,
                percentage_delta=current_pct - prev_log.progress_percentage,
                work_completed_since_previous=str(c.get("work_completed_since_previous") or "Progress recorded."),
                improvements_noticed=str(c.get("improvements_noticed") or "Steady effort."),
                remaining_work=str(c.get("remaining_work") or "Complete remaining items."),
            )

        return StructuredProgressReport(
            progress_summary=str(parsed.get("progress_summary") or "Progress recorded."),
            progress_evaluation=eval_val,
            strengths=[str(x) for x in parsed.get("strengths", [])][:4],
            areas_for_improvement=[str(x) for x in parsed.get("areas_for_improvement", [])][:4],
            personalized_suggestions=[str(x) for x in parsed.get("personalized_suggestions", [])][:5],
            recommended_next_steps=[str(x) for x in parsed.get("recommended_next_steps", [])][:4],
            estimated_completion_time=str(parsed.get("estimated_completion_time") or "Approximate — depends on remaining scope."),
            challenge_solutions=[str(x) for x in parsed.get("challenge_solutions", [])][:4] if challenges else [],
            comparison=comp_obj,
        )
    except Exception:
        return None


def _get_user_task(db: Session, task_id: int, user_id: int) -> Task:
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == user_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    return task


def _milestone_stats(milestones: list[TaskMilestone]) -> MilestoneStats:
    total = len(milestones)
    completed = sum(1 for m in milestones if m.is_completed)
    remaining = total - completed
    pct = round((completed / total) * 100) if total > 0 else 0
    return MilestoneStats(total=total, completed=completed, remaining=remaining, percentage=pct)


@router.post("/check", response_model=ProgressCheckResponse)
def check_progress(
    data: ProgressCheckRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = _get_user_task(db, data.task_id, current_user.id)

    prev_log = (
        db.query(TaskProgressLog)
        .filter(TaskProgressLog.task_id == task.id, TaskProgressLog.user_id == current_user.id)
        .order_by(TaskProgressLog.created_at.desc(), TaskProgressLog.id.desc())
        .first()
    )
    previous_pct = prev_log.progress_percentage if prev_log else None
    current_pct = (
        data.progress_percentage
        if data.progress_percentage is not None
        else (previous_pct if previous_pct is not None else (100 if task.status == "completed" else 0))
    )

    challenges_clean = data.challenges.strip() if data.challenges and data.challenges.strip() else None
    prompt = build_prompt(task.title, task.description, data.progress_update.strip(), challenges_clean)

    gemini_res = None
    grok_res = None
    structured = None

    if data.provider == "gemini":
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_rep = pool.submit(call_gemini, prompt, False)
            f_struct = pool.submit(
                generate_structured_report, "gemini", task, data.progress_update.strip(), current_pct, challenges_clean, prev_log
            )
            report, elapsed = f_rep.result()
            structured = f_struct.result()
        gemini_res = ProviderResult(report=report, response_time_seconds=elapsed)
    elif data.provider == "grok":
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_rep = pool.submit(call_grok, prompt)
            f_struct = pool.submit(
                generate_structured_report, "grok", task, data.progress_update.strip(), current_pct, challenges_clean, prev_log
            )
            report, elapsed = f_rep.result()
            structured = f_struct.result()
        grok_res = ProviderResult(report=report, response_time_seconds=elapsed)
    else:
        with ThreadPoolExecutor(max_workers=3) as pool:
            gem_future = pool.submit(call_gemini, prompt, False)
            grok_future = pool.submit(call_grok, prompt)
            struct_future = pool.submit(
                generate_structured_report, "both", task, data.progress_update.strip(), current_pct, challenges_clean, prev_log
            )
            gem_report, gem_elapsed = gem_future.result()
            grok_report, grok_elapsed = grok_future.result()
            structured = struct_future.result()
        gemini_res = ProviderResult(report=gem_report, response_time_seconds=gem_elapsed)
        grok_res = ProviderResult(report=grok_report, response_time_seconds=grok_elapsed)

    log_entry = TaskProgressLog(
        task_id=task.id,
        user_id=current_user.id,
        progress_percentage=current_pct,
        previous_percentage=previous_pct,
        progress_update=data.progress_update.strip(),
        challenges=challenges_clean,
        provider=data.provider,
        gemini_report=gemini_res.report if gemini_res else None,
        gemini_time_seconds=gemini_res.response_time_seconds if gemini_res else None,
        grok_report=grok_res.report if grok_res else None,
        grok_time_seconds=grok_res.response_time_seconds if grok_res else None,
        structured_report_json=structured.model_dump_json() if structured else None,
    )
    db.add(log_entry)
    db.commit()
    db.refresh(log_entry)

    return ProgressCheckResponse(
        log_id=log_entry.id,
        task_title=task.title,
        task_description=task.description,
        provider=data.provider,
        progress_percentage=current_pct,
        previous_percentage=previous_pct,
        challenges=challenges_clean,
        gemini=gemini_res,
        grok=grok_res,
        structured_report=structured,
        created_at=log_entry.created_at,
    )


@router.get("/tasks/{task_id}/details", response_model=TaskProgressDetailsResponse)
def get_task_progress_details(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = _get_user_task(db, task_id, current_user.id)

    logs = (
        db.query(TaskProgressLog)
        .filter(TaskProgressLog.task_id == task.id, TaskProgressLog.user_id == current_user.id)
        .order_by(TaskProgressLog.created_at.desc(), TaskProgressLog.id.desc())
        .all()
    )
    milestones = (
        db.query(TaskMilestone)
        .filter(TaskMilestone.task_id == task.id, TaskMilestone.user_id == current_user.id)
        .order_by(TaskMilestone.created_at.asc(), TaskMilestone.id.asc())
        .all()
    )

    latest_pct = logs[0].progress_percentage if logs else (100 if task.status == "completed" else 0)
    prev_pct = logs[1].progress_percentage if len(logs) > 1 else (logs[0].previous_percentage if logs else None)

    history_items: list[ProgressHistoryItem] = []
    for log in logs:
        parsed_struct = None
        if log.structured_report_json:
            try:
                parsed_struct = StructuredProgressReport.model_validate_json(log.structured_report_json)
            except Exception:
                parsed_struct = None
        history_items.append(
            ProgressHistoryItem(
                id=log.id,
                progress_percentage=log.progress_percentage,
                previous_percentage=log.previous_percentage,
                progress_update=log.progress_update,
                challenges=log.challenges,
                provider=log.provider,
                gemini_report=log.gemini_report,
                gemini_time_seconds=log.gemini_time_seconds,
                grok_report=log.grok_report,
                grok_time_seconds=log.grok_time_seconds,
                structured_report=parsed_struct,
                created_at=log.created_at,
            )
        )

    milestone_out = [
        MilestoneOut(
            id=m.id,
            task_id=m.task_id,
            title=m.title,
            is_completed=m.is_completed,
            created_at=m.created_at,
        )
        for m in milestones
    ]

    return TaskProgressDetailsResponse(
        task_id=task.id,
        latest_percentage=latest_pct,
        previous_percentage=prev_pct,
        history=history_items,
        milestones=milestone_out,
        milestone_stats=_milestone_stats(milestones),
    )


@router.patch("/tasks/{task_id}/progress")
def update_task_percentage(
    task_id: int,
    data: UpdatePercentageRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = _get_user_task(db, task_id, current_user.id)
    prev_log = (
        db.query(TaskProgressLog)
        .filter(TaskProgressLog.task_id == task.id, TaskProgressLog.user_id == current_user.id)
        .order_by(TaskProgressLog.created_at.desc(), TaskProgressLog.id.desc())
        .first()
    )
    prev_pct = prev_log.progress_percentage if prev_log else None

    log_entry = TaskProgressLog(
        task_id=task.id,
        user_id=current_user.id,
        progress_percentage=data.progress_percentage,
        previous_percentage=prev_pct,
        progress_update=f"Updated task completion percentage to {data.progress_percentage}%.",
        provider="manual",
    )
    db.add(log_entry)
    db.commit()
    return {
        "task_id": task.id,
        "latest_percentage": data.progress_percentage,
        "previous_percentage": prev_pct,
    }


@router.post("/tasks/{task_id}/milestones", response_model=MilestoneOut)
def create_milestone(
    task_id: int,
    data: MilestoneCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = _get_user_task(db, task_id, current_user.id)
    milestone = TaskMilestone(
        task_id=task.id,
        user_id=current_user.id,
        title=data.title.strip(),
        is_completed=False,
    )
    db.add(milestone)
    db.commit()
    db.refresh(milestone)
    return MilestoneOut(
        id=milestone.id,
        task_id=milestone.task_id,
        title=milestone.title,
        is_completed=milestone.is_completed,
        created_at=milestone.created_at,
    )


@router.patch("/milestones/{milestone_id}", response_model=MilestoneOut)
def toggle_milestone(
    milestone_id: int,
    data: MilestoneUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    milestone = (
        db.query(TaskMilestone)
        .filter(TaskMilestone.id == milestone_id, TaskMilestone.user_id == current_user.id)
        .first()
    )
    if not milestone:
        raise HTTPException(status_code=404, detail="Milestone not found.")
    milestone.is_completed = data.is_completed
    db.commit()
    db.refresh(milestone)
    return MilestoneOut(
        id=milestone.id,
        task_id=milestone.task_id,
        title=milestone.title,
        is_completed=milestone.is_completed,
        created_at=milestone.created_at,
    )


@router.delete("/milestones/{milestone_id}", status_code=204)
def delete_milestone(
    milestone_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    milestone = (
        db.query(TaskMilestone)
        .filter(TaskMilestone.id == milestone_id, TaskMilestone.user_id == current_user.id)
        .first()
    )
    if not milestone:
        raise HTTPException(status_code=404, detail="Milestone not found.")
    db.delete(milestone)
    db.commit()
