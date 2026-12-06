from sqlalchemy import Column, DateTime, Enum, ForeignKey, Integer
from app.database import Base


class TimeSession(Base):
    """Completed focus or break timer session linked to a task and user."""

    __tablename__ = "time_sessions"

    id = Column(Integer, primary_key=True, autoincrement=True, index=True)
    task_id = Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    session_type = Column(Enum("focus", "break", name="time_session_type"), nullable=False)
    started_at = Column(DateTime, nullable=False, index=True)
    ended_at = Column(DateTime, nullable=False)
    duration_seconds = Column(Integer, nullable=False)
