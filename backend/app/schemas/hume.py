from typing import Optional

from pydantic import BaseModel


class TranscriptSegment(BaseModel):
    text: str
    start_time: Optional[float] = None
    end_time: Optional[float] = None
    top_emotions: list[dict] = []


class TranscriptResponse(BaseModel):
    job_id: str
    status: str
    segments: list[TranscriptSegment]
    full_transcript: str
