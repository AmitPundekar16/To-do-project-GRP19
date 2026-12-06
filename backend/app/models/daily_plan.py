from datetime import date, datetime, timezone

from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, String, JSON, UniqueConstraint

from app.database import Base


class DailyPlan(Base):
    __tablename__ = "daily_plans"

    __table_args__ = (
        UniqueConstraint("user_id", "plan_date", name="uq_daily_plan_user_date"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    plan_date = Column(Date, nullable=False, default=date.today)
    working_hours_start = Column(String(5), nullable=False)
    working_hours_end = Column(String(5), nullable=False)

    # Stores the schedule as JSON, separately for each user and date.
    schedule = Column(JSON, nullable=False, default=list)

    created_at = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )