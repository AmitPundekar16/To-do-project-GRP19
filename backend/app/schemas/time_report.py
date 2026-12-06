from datetime import date
from typing import Literal, Optional
from pydantic import BaseModel


class TaskTimeSummary(BaseModel):
    task_id: int
    task_title: str
    task_status: str
    total_focus_seconds: int
    total_break_seconds: int
    total_seconds: int
    total_focus_minutes: int
    focus_session_count: int
    break_session_count: int
    session_count: int
    formatted_focus_time: str


class AllTasksTimeSummaryResponse(BaseModel):
    total_focus_seconds: int
    total_break_seconds: int
    total_seconds: int
    total_focus_minutes: int
    total_sessions: int
    formatted_focus_time: str
    tasks: list[TaskTimeSummary]


class GroupedTaskTime(BaseModel):
    task_id: int
    task_title: str
    focus_seconds: int
    break_seconds: int
    total_seconds: int
    focus_minutes: int
    session_count: int
    formatted_focus_time: str


class WeeklyDayBreakdown(BaseModel):
    date: date
    day_name: str
    focus_seconds: int
    break_seconds: int
    total_seconds: int
    focus_minutes: int
    session_count: int


class TimeReportResponse(BaseModel):
    range: Literal["daily", "weekly"]
    start_date: date
    end_date: date
    total_focus_seconds: int
    total_break_seconds: int
    total_seconds: int
    total_focus_minutes: int
    focus_session_count: int
    break_session_count: int
    total_sessions: int
    formatted_focus_time: str
    tasks: list[GroupedTaskTime]
    daily_breakdown: Optional[list[WeeklyDayBreakdown]] = None
