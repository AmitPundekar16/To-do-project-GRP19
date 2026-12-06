
import json
import logging
import re
from datetime import date, datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.daily_plan import DailyPlan
from app.models.task import Task
from app.models.user import User
from app.routes.ai import generate_content
from app.services.auth_service import get_current_user


router = APIRouter(prefix="/daily-plan", tags=["Daily Planner"])
logger = logging.getLogger(__name__)


# --------------------------------------------------
# REQUEST MODELS
# --------------------------------------------------

class GeneratePlanRequest(BaseModel):
    plan_date: Optional[date] = None
    working_hours_start: str = "09:00"
    working_hours_end: str = "18:00"


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    plan_date: Optional[date] = None


class SavePlanRequest(BaseModel):
    plan_date: Optional[date] = None
    working_hours_start: str
    working_hours_end: str
    schedule: list[dict] = Field(default_factory=list)


# --------------------------------------------------
# HELPERS
# --------------------------------------------------

def validate_time(value: str) -> bool:
    if not isinstance(value, str):
        return False

    try:
        datetime.strptime(value, "%H:%M")
        return True
    except ValueError:
        return False


def time_to_minutes(value: str) -> int:
    hours, minutes = map(int, value.split(":"))
    return hours * 60 + minutes


def get_pending_tasks(db: Session, user_id: int):
    tasks = (
        db.query(Task)
        .filter(
            Task.user_id == user_id,
            Task.status.ilike("pending")
        )
        .order_by(Task.due_date.asc(), Task.id.asc())
        .all()
    )

    return [
        {
            "id": task.id,
            "title": task.title,
            "description": task.description or "",
            "priority": task.priority,
            "due_date": (
                task.due_date.isoformat()
                if task.due_date
                else None
            ),
        }
        for task in tasks
    ]


def get_user_plan(
    db: Session,
    user_id: int,
    plan_date: date
):
    return (
        db.query(DailyPlan)
        .filter(
            DailyPlan.user_id == user_id,
            DailyPlan.plan_date == plan_date
        )
        .first()
    )


def extract_json(response: str):
    response = response.strip()

    response = re.sub(
        r"^```(?:json)?\s*",
        "",
        response,
        flags=re.IGNORECASE
    )

    response = re.sub(r"\s*```$", "", response)

    start = response.find("{")
    end = response.rfind("}")

    if start == -1 or end == -1:
        raise HTTPException(
            status_code=502,
            detail="Gemini did not return valid JSON."
        )

    try:
        return json.loads(response[start:end + 1])
    except json.JSONDecodeError:
        raise HTTPException(
            status_code=502,
            detail="Could not read the schedule returned by Gemini."
        )


def validate_schedule(schedule: list):
    if not isinstance(schedule, list):
        raise HTTPException(
            status_code=400,
            detail="Schedule must be a list."
        )

    normalized = []

    for index, item in enumerate(schedule):
        if not isinstance(item, dict):
            raise HTTPException(
                status_code=400,
                detail=f"Schedule item {index + 1} is invalid."
            )

        title = str(item.get("title", "")).strip()
        start_time = item.get("start_time")
        end_time = item.get("end_time")

        if not title:
            raise HTTPException(
                status_code=400,
                detail=f"Schedule item {index + 1} needs a title."
            )

        if not validate_time(start_time) or not validate_time(end_time):
            raise HTTPException(
                status_code=400,
                detail=f"Invalid time in schedule item: {title}"
            )

        if time_to_minutes(end_time) <= time_to_minutes(start_time):
            raise HTTPException(
                status_code=400,
                detail=f"End time must be after start time: {title}"
            )

        normalized.append({
            **item,
            "id": str(item.get("id") or f"schedule-{index + 1}"),
            "title": title,
            "start_time": start_time,
            "end_time": end_time,
            "description": str(item.get("description", "")),
            "type": str(item.get("type", "task")),
        })

    normalized.sort(
        key=lambda item: time_to_minutes(item["start_time"])
    )

    for index in range(1, len(normalized)):
        previous = normalized[index - 1]
        current = normalized[index]

        if (
            time_to_minutes(current["start_time"])
            < time_to_minutes(previous["end_time"])
        ):
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Schedule conflict between "
                    f"'{previous['title']}' and '{current['title']}'."
                )
            )

    return normalized


def save_plan_to_database(
    db: Session,
    user_id: int,
    plan_date: date,
    working_hours_start: str,
    working_hours_end: str,
    schedule: list
):
    plan = get_user_plan(db, user_id, plan_date)

    if plan:
        plan.working_hours_start = working_hours_start
        plan.working_hours_end = working_hours_end
        plan.schedule = schedule
        plan.updated_at = datetime.now(timezone.utc)
    else:
        plan = DailyPlan(
            user_id=user_id,
            plan_date=plan_date,
            working_hours_start=working_hours_start,
            working_hours_end=working_hours_end,
            schedule=schedule,
        )
        db.add(plan)

    db.commit()
    db.refresh(plan)

    return plan


def plan_response(plan: DailyPlan):
    return {
        "id": plan.id,
        "plan_date": plan.plan_date.isoformat(),
        "working_hours_start": plan.working_hours_start,
        "working_hours_end": plan.working_hours_end,
        "schedule": plan.schedule or [],
        "created_at": (
            plan.created_at.isoformat()
            if plan.created_at else None
        ),
        "updated_at": (
            plan.updated_at.isoformat()
            if plan.updated_at else None
        ),
    }


# --------------------------------------------------
# GET EXISTING DAILY PLAN
# --------------------------------------------------

@router.get("")
def get_daily_plan(
    plan_date: Optional[date] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    selected_date = plan_date or date.today()

    plan = get_user_plan(
        db,
        current_user.id,
        selected_date
    )

    if not plan:
        return {
            "exists": False,
            "plan_date": selected_date.isoformat(),
            "working_hours_start": "09:00",
            "working_hours_end": "18:00",
            "schedule": [],
        }

    return {
        "exists": True,
        **plan_response(plan),
    }


# --------------------------------------------------
# GENERATE DAILY PLAN USING GEMINI
# --------------------------------------------------

@router.post("/generate")
def generate_daily_plan(
    request: GeneratePlanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    selected_date = request.plan_date or date.today()

    if not validate_time(request.working_hours_start):
        raise HTTPException(
            status_code=400,
            detail="Invalid working-hours start time. Use HH:MM."
        )

    if not validate_time(request.working_hours_end):
        raise HTTPException(
            status_code=400,
            detail="Invalid working-hours end time. Use HH:MM."
        )

    if (
        time_to_minutes(request.working_hours_end)
        <= time_to_minutes(request.working_hours_start)
    ):
        raise HTTPException(
            status_code=400,
            detail="Working-hours end must be after start."
        )

    pending_tasks = get_pending_tasks(
        db,
        current_user.id
    )

    if not pending_tasks:
        raise HTTPException(
            status_code=400,
            detail=(
                "You do not have any pending tasks. "
                "Add tasks to Taskly before generating your daily plan."
            )
        )

    prompt = f"""
You are Taskly's intelligent AI Daily Planner.

Create a realistic daily schedule using ONLY the user's actual tasks
provided below.

DATE: {selected_date.isoformat()}

WORKING HOURS:
Start: {request.working_hours_start}
End: {request.working_hours_end}

USER'S ACTUAL PENDING TASKS:
{json.dumps(pending_tasks, indent=2)}

IMPORTANT RULES:
1. Do not invent tasks or pretend that the user has tasks they do not have.
2. Schedule the actual pending tasks provided above.
3. Use each task's real task ID in the task_id field.
4. Give higher priority tasks appropriate attention.
5. Respect task due dates when deciding the order.
6. Include reasonable breaks where time allows.
7. Do not schedule outside the working hours.
8. Avoid overlapping schedule entries.
9. Do not create fake task IDs.
10. If all tasks cannot fit, include the most important ones and explain
    the remaining tasks in the response.

Return ONLY valid JSON in this exact structure:

{{
    "schedule": [
        {{
            "id": "unique-schedule-id",
            "task_id": 1,
            "title": "Actual task title",
            "description": "Short explanation",
            "start_time": "09:00",
            "end_time": "10:00",
            "type": "task"
        }}
    ],
    "message": "Brief explanation of the generated plan"
}}

For breaks, task_id must be null and type must be "break".
"""

    try:
        ai_response = generate_content(
            "gemini",
            prompt
        )

        result = extract_json(ai_response)

        schedule = validate_schedule(
            result.get("schedule", [])
        )

        plan = save_plan_to_database(
            db=db,
            user_id=current_user.id,
            plan_date=selected_date,
            working_hours_start=request.working_hours_start,
            working_hours_end=request.working_hours_end,
            schedule=schedule,
        )

        return {
            "success": True,
            "message": result.get(
                "message",
                "Your daily plan has been generated."
            ),
            "plan": plan_response(plan),
        }

    except HTTPException:
        raise
    except Exception as error:
        logger.exception("Daily plan generation failed")
        raise HTTPException(
            status_code=500,
            detail=f"Daily plan generation failed: {str(error)}"
        )


# --------------------------------------------------
# UPDATE DAILY PLAN THROUGH GEMINI CHAT
# --------------------------------------------------

@router.post("/chat")
def update_plan_with_chat(
    request: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    selected_date = request.plan_date or date.today()

    plan = get_user_plan(
        db,
        current_user.id,
        selected_date
    )

    if not plan:
        raise HTTPException(
            status_code=404,
            detail="Generate a daily plan before asking Gemini to edit it."
        )

    pending_tasks = get_pending_tasks(
        db,
        current_user.id
    )

    prompt = f"""
You are Taskly's AI Daily Planner assistant.

The user wants to modify their existing daily schedule.

CURRENT DATE:
{selected_date.isoformat()}

WORKING HOURS:
{plan.working_hours_start} to {plan.working_hours_end}

CURRENT SCHEDULE:
{json.dumps(plan.schedule or [], indent=2)}

USER'S ACTUAL PENDING TASKS:
{json.dumps(pending_tasks, indent=2)}

USER'S INSTRUCTION:
{request.message}

RULES:
1. Apply the user's instruction to the existing schedule.
2. Return the complete updated schedule, not just changed entries.
3. Preserve existing entries unless the user asks to change or remove them.
4. Do not invent tasks.
5. Only use task IDs from the actual pending tasks above.
6. Keep all entries within working hours.
7. Do not create overlapping entries.
8. Keep breaks separate from tasks.
9. Use task_id null for breaks.
10. Keep the schedule in chronological order.

Return ONLY valid JSON:

{{
    "schedule": [
        {{
            "id": "unique-schedule-id",
            "task_id": 1,
            "title": "Task title",
            "description": "Description",
            "start_time": "09:00",
            "end_time": "10:00",
            "type": "task"
        }}
    ],
    "message": "Explain what you changed"
}}
"""

    try:
        ai_response = generate_content(
            "gemini",
            prompt
        )

        result = extract_json(ai_response)

        schedule = validate_schedule(
            result.get("schedule", [])
        )

        updated_plan = save_plan_to_database(
            db=db,
            user_id=current_user.id,
            plan_date=selected_date,
            working_hours_start=plan.working_hours_start,
            working_hours_end=plan.working_hours_end,
            schedule=schedule,
        )

        return {
            "success": True,
            "message": result.get(
                "message",
                "Your schedule has been updated."
            ),
            "plan": plan_response(updated_plan),
        }

    except HTTPException:
        raise
    except Exception as error:
        logger.exception("Daily plan chat update failed")
        raise HTTPException(
            status_code=500,
            detail=f"Could not update your schedule: {str(error)}"
        )


# --------------------------------------------------
# SAVE MANUALLY EDITED DAILY PLAN
# --------------------------------------------------

@router.put("")
def save_daily_plan(
    request: SavePlanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    selected_date = request.plan_date or date.today()

    if not validate_time(request.working_hours_start):
        raise HTTPException(
            status_code=400,
            detail="Invalid working-hours start time. Use HH:MM."
        )

    if not validate_time(request.working_hours_end):
        raise HTTPException(
            status_code=400,
            detail="Invalid working-hours end time. Use HH:MM."
        )

    if (
        time_to_minutes(request.working_hours_end)
        <= time_to_minutes(request.working_hours_start)
    ):
        raise HTTPException(
            status_code=400,
            detail="Working-hours end must be after start."
        )

    schedule = validate_schedule(request.schedule)

    for item in schedule:
        if (
            time_to_minutes(item["start_time"])
            < time_to_minutes(request.working_hours_start)
            or time_to_minutes(item["end_time"])
            > time_to_minutes(request.working_hours_end)
        ):
            raise HTTPException(
                status_code=400,
                detail=(
                    f"'{item['title']}' is outside your working hours."
                )
            )

    plan = save_plan_to_database(
        db=db,
        user_id=current_user.id,
        plan_date=selected_date,
        working_hours_start=request.working_hours_start,
        working_hours_end=request.working_hours_end,
        schedule=schedule,
    )

    return {
        "success": True,
        "message": "Your daily plan has been saved.",
        "plan": plan_response(plan),
    }
