from datetime import date, datetime, time, timedelta, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.task import Task
from app.models.time_session import TimeSession
from app.models.user import User
from app.schemas.time_report import (
    AllTasksTimeSummaryResponse,
    GroupedTaskTime,
    TaskTimeSummary,
    TimeReportResponse,
    WeeklyDayBreakdown,
)
from app.services.auth_service import get_current_user

router = APIRouter(tags=["Focus Time Reports"])


def _format_duration(seconds: int) -> str:
    """Format duration in seconds into a readable hours/minutes string."""
    total_minutes = seconds // 60
    hours, minutes = divmod(total_minutes, 60)
    if hours > 0 and minutes > 0:
        return f"{hours}h {minutes}m"
    if hours > 0:
        return f"{hours}h"
    if total_minutes > 0:
        return f"{total_minutes}m"
    return f"{seconds}s" if seconds > 0 else "0m"


def _session_aggregates():
    """Reusable SQLAlchemy aggregate expressions for focus/break totals."""
    focus_sum = func.coalesce(
        func.sum(case((TimeSession.session_type == "focus", TimeSession.duration_seconds), else_=0)),
        0,
    )
    break_sum = func.coalesce(
        func.sum(case((TimeSession.session_type == "break", TimeSession.duration_seconds), else_=0)),
        0,
    )
    focus_cnt = func.coalesce(
        func.sum(case((TimeSession.session_type == "focus", 1), else_=0)),
        0,
    )
    break_cnt = func.coalesce(
        func.sum(case((TimeSession.session_type == "break", 1), else_=0)),
        0,
    )
    return focus_sum, break_sum, focus_cnt, break_cnt


@router.get("/tasks/time-summary", response_model=AllTasksTimeSummaryResponse)
def get_all_tasks_time_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve total focus and break time spent on each task for the current user."""
    focus_sum, break_sum, focus_cnt, break_cnt = _session_aggregates()

    rows = (
        db.query(
            Task.id.label("task_id"),
            Task.title.label("task_title"),
            Task.status.label("task_status"),
            focus_sum.label("focus_seconds"),
            break_sum.label("break_seconds"),
            focus_cnt.label("focus_sessions"),
            break_cnt.label("break_sessions"),
        )
        .outerjoin(
            TimeSession,
            (TimeSession.task_id == Task.id) & (TimeSession.user_id == current_user.id),
        )
        .filter(Task.user_id == current_user.id)
        .group_by(Task.id, Task.title, Task.status)
        .order_by(focus_sum.desc(), Task.created_at.desc())
        .all()
    )

    task_items: list[TaskTimeSummary] = []
    grand_focus = 0
    grand_break = 0
    grand_sessions = 0

    for row in rows:
        f_sec = int(row.focus_seconds or 0)
        b_sec = int(row.break_seconds or 0)
        f_cnt = int(row.focus_sessions or 0)
        b_cnt = int(row.break_sessions or 0)
        t_sec = f_sec + b_sec
        s_cnt = f_cnt + b_cnt

        grand_focus += f_sec
        grand_break += b_sec
        grand_sessions += s_cnt

        task_items.append(
            TaskTimeSummary(
                task_id=row.task_id,
                task_title=row.task_title,
                task_status=row.task_status,
                total_focus_seconds=f_sec,
                total_break_seconds=b_sec,
                total_seconds=t_sec,
                total_focus_minutes=f_sec // 60,
                focus_session_count=f_cnt,
                break_session_count=b_cnt,
                session_count=s_cnt,
                formatted_focus_time=_format_duration(f_sec),
            )
        )

    return AllTasksTimeSummaryResponse(
        total_focus_seconds=grand_focus,
        total_break_seconds=grand_break,
        total_seconds=grand_focus + grand_break,
        total_focus_minutes=grand_focus // 60,
        total_sessions=grand_sessions,
        formatted_focus_time=_format_duration(grand_focus),
        tasks=task_items,
    )


@router.get("/tasks/{task_id}/time-summary", response_model=TaskTimeSummary)
def get_task_time_summary(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve total focus/break time and session count for a single owned task."""
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == current_user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    focus_sum, break_sum, focus_cnt, break_cnt = _session_aggregates()
    row = (
        db.query(
            focus_sum.label("focus_seconds"),
            break_sum.label("break_seconds"),
            focus_cnt.label("focus_sessions"),
            break_cnt.label("break_sessions"),
        )
        .filter(TimeSession.task_id == task.id, TimeSession.user_id == current_user.id)
        .first()
    )

    f_sec = int(row.focus_seconds or 0) if row else 0
    b_sec = int(row.break_seconds or 0) if row else 0
    f_cnt = int(row.focus_sessions or 0) if row else 0
    b_cnt = int(row.break_sessions or 0) if row else 0

    return TaskTimeSummary(
        task_id=task.id,
        task_title=task.title,
        task_status=task.status,
        total_focus_seconds=f_sec,
        total_break_seconds=b_sec,
        total_seconds=f_sec + b_sec,
        total_focus_minutes=f_sec // 60,
        focus_session_count=f_cnt,
        break_session_count=b_cnt,
        session_count=f_cnt + b_cnt,
        formatted_focus_time=_format_duration(f_sec),
    )


@router.get("/reports/time", response_model=TimeReportResponse)
def get_time_report(
    range_type: Literal["daily", "weekly"] = Query("daily", alias="range"),
    target_date: Optional[date] = Query(
        default=None,
        description="Reference date (YYYY-MM-DD). Defaults to today (UTC).",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate daily or weekly focus time reports grouped by task (and by day for weekly)."""
    ref_date = target_date or datetime.now(timezone.utc).date()
    if range_type == "daily":
        start_date = ref_date
        end_date = ref_date
    else:
        start_date = ref_date - timedelta(days=6)
        end_date = ref_date

    window_start = datetime.combine(start_date, time.min)
    window_end = datetime.combine(end_date + timedelta(days=1), time.min)

    focus_sum, break_sum, focus_cnt, break_cnt = _session_aggregates()

    task_rows = (
        db.query(
            Task.id.label("task_id"),
            Task.title.label("task_title"),
            focus_sum.label("focus_seconds"),
            break_sum.label("break_seconds"),
            focus_cnt.label("focus_sessions"),
            break_cnt.label("break_sessions"),
        )
        .join(TimeSession, TimeSession.task_id == Task.id)
        .filter(
            TimeSession.user_id == current_user.id,
            TimeSession.started_at >= window_start,
            TimeSession.started_at < window_end,
        )
        .group_by(Task.id, Task.title)
        .order_by(focus_sum.desc(), Task.title.asc())
        .all()
    )

    grouped_tasks: list[GroupedTaskTime] = []
    total_focus = 0
    total_break = 0
    total_focus_cnt = 0
    total_break_cnt = 0

    for row in task_rows:
        f_sec = int(row.focus_seconds or 0)
        b_sec = int(row.break_seconds or 0)
        f_cnt = int(row.focus_sessions or 0)
        b_cnt = int(row.break_sessions or 0)
        t_sec = f_sec + b_sec
        s_cnt = f_cnt + b_cnt

        total_focus += f_sec
        total_break += b_sec
        total_focus_cnt += f_cnt
        total_break_cnt += b_cnt

        grouped_tasks.append(
            GroupedTaskTime(
                task_id=row.task_id,
                task_title=row.task_title,
                focus_seconds=f_sec,
                break_seconds=b_sec,
                total_seconds=t_sec,
                focus_minutes=f_sec // 60,
                session_count=s_cnt,
                formatted_focus_time=_format_duration(f_sec),
            )
        )

    daily_breakdown: Optional[list[WeeklyDayBreakdown]] = None
    if range_type == "weekly":
        day_col = func.date(TimeSession.started_at)
        day_rows = (
            db.query(
                day_col.label("session_day"),
                focus_sum.label("focus_seconds"),
                break_sum.label("break_seconds"),
                func.count(TimeSession.id).label("session_count"),
            )
            .filter(
                TimeSession.user_id == current_user.id,
                TimeSession.started_at >= window_start,
                TimeSession.started_at < window_end,
            )
            .group_by(day_col)
            .all()
        )
        day_map = {}
        for r in day_rows:
            day_key = r.session_day if isinstance(r.session_day, date) else date.fromisoformat(str(r.session_day))
            day_map[day_key] = r

        daily_breakdown = []
        for offset in range(7):
            current_day = start_date + timedelta(days=offset)
            match = day_map.get(current_day)
            f_sec = int(match.focus_seconds or 0) if match else 0
            b_sec = int(match.break_seconds or 0) if match else 0
            s_cnt = int(match.session_count or 0) if match else 0
            daily_breakdown.append(
                WeeklyDayBreakdown(
                    date=current_day,
                    day_name=current_day.strftime("%a"),
                    focus_seconds=f_sec,
                    break_seconds=b_sec,
                    total_seconds=f_sec + b_sec,
                    focus_minutes=f_sec // 60,
                    session_count=s_cnt,
                )
            )

    return TimeReportResponse(
        range=range_type,
        start_date=start_date,
        end_date=end_date,
        total_focus_seconds=total_focus,
        total_break_seconds=total_break,
        total_seconds=total_focus + total_break,
        total_focus_minutes=total_focus // 60,
        focus_session_count=total_focus_cnt,
        break_session_count=total_break_cnt,
        total_sessions=total_focus_cnt + total_break_cnt,
        formatted_focus_time=_format_duration(total_focus),
        tasks=grouped_tasks,
        daily_breakdown=daily_breakdown,
    )
