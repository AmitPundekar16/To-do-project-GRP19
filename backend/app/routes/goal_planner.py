from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.models.user import User
from app.services.auth_service import get_current_user
from app.services.ai_service import generate_plan

router = APIRouter(prefix="/api/ai", tags=["AI Goal Planner"])


class GoalRequest(BaseModel):
    goal: str = Field(min_length=5, max_length=300)
    hours_per_day: float = Field(default=1, gt=0, le=12)


@router.post("/goal-plan")
def goal_plan(data: GoalRequest, current_user: User = Depends(get_current_user)):
    try:
        return generate_plan(data.goal, data.hours_per_day)
    except Exception:
        raise HTTPException(502, "AI service is busy or returned an invalid answer. Try again.")