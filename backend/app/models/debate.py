from typing import List, Literal, Optional
from datetime import datetime
from pydantic import BaseModel, Field
from beanie import Document


class TranscriptChunk(BaseModel):
    start_ms: int        # e.g. 0, 10000, 20000
    end_ms: int          # start_ms + 10000
    text: str            # STT output for this window


class FeedbackItem(BaseModel):
    timestamp_ms: int
    category: Literal["argument_quality", "body_language", "logical_fallacy", "missed_rebuttal"]
    severity: Literal["info", "warning", "critical"]
    note: str
    transcript_ref: str  # the chunk text that triggered this


class Debate(Document):
    id: Optional[str] = None  # Accept UUID strings from frontend
    user_id: str
    topic: str
    user_side: Literal["for", "against"]
    room_id: Optional[str] = None
    started_at: datetime = Field(default_factory=datetime.utcnow)
    ended_at: Optional[datetime] = None
    
    transcript_chunks: List[TranscriptChunk] = []
    feedback_items: List[FeedbackItem] = []
    video_url: Optional[str] = None
    analytics_status: Literal["pending", "processing", "complete", "error"] = "pending"

    class Settings:
        name = "debates"
