from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey
from app.database import Base


class TaskProgressLog(Base):
    __tablename__ = "task_progress_logs"

    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    progress_percentage = Column(Integer, nullable=False, default=0)
    previous_percentage = Column(Integer, nullable=True)
    progress_update = Column(Text, nullable=False)
    challenges = Column(Text, nullable=True)
    provider = Column(String(20), nullable=False)
    gemini_report = Column(Text, nullable=True)
    gemini_time_seconds = Column(Float, nullable=True)
    grok_report = Column(Text, nullable=True)
    grok_time_seconds = Column(Float, nullable=True)
    structured_report_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
