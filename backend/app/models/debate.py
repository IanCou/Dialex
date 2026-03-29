from typing import List, Literal, Optional
from pydantic import BaseModel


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
