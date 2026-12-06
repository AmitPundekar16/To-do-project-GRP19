from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field

FocusMode = Literal["focus", "break"]
FocusStatus = Literal["running", "paused", "completed", "reset"]


class FocusSessionCreate(BaseModel):
    mode: FocusMode = "focus"
    task_id: Optional[int] = None
    duration_seconds: int = Field(default=1500, gt=0, le=7200)
    elapsed_seconds: int = Field(default=0, ge=0, le=7200)
    status: FocusStatus = "running"


class FocusSessionUpdate(BaseModel):
    elapsed_seconds: Optional[int] = Field(default=None, ge=0, le=7200)
    status: Optional[FocusStatus] = None
    task_id: Optional[int] = None


class FocusSessionOut(BaseModel):
    id: int
    user_id: int
    task_id: Optional[int]
    task_title: Optional[str] = None
    mode: str
    duration_seconds: int
    elapsed_seconds: int
    status: str
    started_at: datetime
    completed_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


class FocusTaskSummary(BaseModel):
    task_id: int
    task_title: str
    focus_seconds: int
    sessions_count: int


class FocusSummaryOut(BaseModel):
    today_focus_seconds: int
    today_break_seconds: int
    today_sessions_count: int
    week_focus_seconds: int
    week_break_seconds: int
    week_sessions_count: int
    total_focus_seconds: int
    total_break_seconds: int
    total_sessions_count: int
    completed_focus_sessions: int
    completed_break_sessions: int
    by_task: list[FocusTaskSummary]
