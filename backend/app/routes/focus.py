from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.focus_session import FocusSession
from app.models.task import Task
from app.models.user import User
from app.schemas.focus import (
    FocusSessionCreate,
    FocusSessionOut,
    FocusSessionUpdate,
    FocusSummaryOut,
    FocusTaskSummary,
)
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/focus", tags=["Focus Timer"])


def _to_utc_naive(dt: datetime) -> datetime:
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _serialize_session(session: FocusSession, task_title: Optional[str] = None) -> FocusSessionOut:
    resolved_title = task_title
    if resolved_title is None and session.task is not None:
        resolved_title = session.task.title
    return FocusSessionOut(
        id=session.id,
        user_id=session.user_id,
        task_id=session.task_id,
        task_title=resolved_title,
        mode=session.mode,
        duration_seconds=session.duration_seconds,
        elapsed_seconds=session.elapsed_seconds,
        status=session.status,
        started_at=session.started_at,
        completed_at=session.completed_at,
        created_at=session.created_at,
    )


def _validate_own_task(task_id: Optional[int], db: Session, user: User) -> Optional[Task]:
    if task_id is None:
        return None
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    return task


@router.post("/sessions", response_model=FocusSessionOut, status_code=201)
def create_focus_session(
    data: FocusSessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = _validate_own_task(data.task_id, db, current_user)
    now = datetime.now(timezone.utc)
    elapsed = min(data.elapsed_seconds, data.duration_seconds)
    completed_at = now if data.status == "completed" else None

    session = FocusSession(
        user_id=current_user.id,
        task_id=data.task_id,
        mode=data.mode,
        duration_seconds=data.duration_seconds,
        elapsed_seconds=elapsed,
        status=data.status,
        started_at=now,
        completed_at=completed_at,
        created_at=now,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return _serialize_session(session, task.title if task else None)


@router.patch("/sessions/{session_id}", response_model=FocusSessionOut)
def update_focus_session(
    session_id: int,
    data: FocusSessionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = (
        db.query(FocusSession)
        .filter(FocusSession.id == session_id, FocusSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Focus session not found.")

    payload = data.model_dump(exclude_unset=True)
    if "task_id" in payload:
        _validate_own_task(payload["task_id"], db, current_user)
        session.task_id = payload["task_id"]

    if "elapsed_seconds" in payload and payload["elapsed_seconds"] is not None:
        session.elapsed_seconds = min(payload["elapsed_seconds"], session.duration_seconds)

    if "status" in payload and payload["status"] is not None:
        session.status = payload["status"]
        if payload["status"] == "completed":
            session.completed_at = datetime.now(timezone.utc)
            if session.elapsed_seconds == 0:
                session.elapsed_seconds = session.duration_seconds

    db.commit()
    db.refresh(session)
    return _serialize_session(session)


@router.get("/sessions", response_model=list[FocusSessionOut])
def list_focus_sessions(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sessions = (
        db.query(FocusSession)
        .filter(FocusSession.user_id == current_user.id)
        .order_by(FocusSession.created_at.desc(), FocusSession.id.desc())
        .limit(limit)
        .all()
    )
    return [_serialize_session(item) for item in sessions]


@router.get("/summary", response_model=FocusSummaryOut)
def get_focus_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sessions = (
        db.query(FocusSession)
        .filter(FocusSession.user_id == current_user.id)
        .all()
    )

    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    today_start = now_naive.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=today_start.weekday())

    today_focus = 0
    today_break = 0
    today_count = 0
    week_focus = 0
    week_break = 0
    week_count = 0
    total_focus = 0
    total_break = 0
    total_count = 0
    completed_focus = 0
    completed_break = 0
    task_totals: dict[int, dict] = {}

    for item in sessions:
        elapsed = max(item.elapsed_seconds or 0, 0)
        created = _to_utc_naive(item.created_at or item.started_at or now_naive)
        has_time = elapsed > 0 or item.status == "completed"

        if item.status == "completed":
            if item.mode == "focus":
                completed_focus += 1
            elif item.mode == "break":
                completed_break += 1

        if not has_time:
            continue

        total_count += 1
        if item.mode == "focus":
            total_focus += elapsed
        elif item.mode == "break":
            total_break += elapsed

        if created >= week_start:
            week_count += 1
            if item.mode == "focus":
                week_focus += elapsed
            elif item.mode == "break":
                week_break += elapsed

        if created >= today_start:
            today_count += 1
            if item.mode == "focus":
                today_focus += elapsed
            elif item.mode == "break":
                today_break += elapsed

        if item.mode == "focus" and item.task_id is not None and elapsed > 0:
            title = item.task.title if item.task is not None else f"Task #{item.task_id}"
            entry = task_totals.setdefault(
                item.task_id,
                {"task_id": item.task_id, "task_title": title, "focus_seconds": 0, "sessions_count": 0},
            )
            entry["focus_seconds"] += elapsed
            entry["sessions_count"] += 1

    by_task = sorted(
        (FocusTaskSummary(**entry) for entry in task_totals.values()),
        key=lambda item: item.focus_seconds,
        reverse=True,
    )

    return FocusSummaryOut(
        today_focus_seconds=today_focus,
        today_break_seconds=today_break,
        today_sessions_count=today_count,
        week_focus_seconds=week_focus,
        week_break_seconds=week_break,
        week_sessions_count=week_count,
        total_focus_seconds=total_focus,
        total_break_seconds=total_break,
        total_sessions_count=total_count,
        completed_focus_sessions=completed_focus,
        completed_break_sessions=completed_break,
        by_task=by_task,
    )


@router.delete("/sessions/{session_id}", status_code=204)
def delete_focus_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = (
        db.query(FocusSession)
        .filter(FocusSession.id == session_id, FocusSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Focus session not found.")
    db.delete(session)
    db.commit()
    return Response(status_code=204)
