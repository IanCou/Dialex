from datetime import datetime
from typing import Optional

from beanie import Document
from pydantic import Field


class DebateResult(Document):
    user_id: str
    opponent_id: Optional[str] = None  # None for AI debates
    opponent_type: str  # "ai" | "pvp"
    topic: str
    user_side: str  # "for" | "against"
    difficulty: Optional[str] = None  # only for AI debates
    user_score: float  # 0-100 composite
    opponent_score: float
    result: str  # "win" | "loss" | "draw"
    elo_before: int
    elo_after: int
    elo_change: int
    score_breakdown: dict  # category-level scores for transparency
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "debate_results"
