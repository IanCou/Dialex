from typing import List
from datetime import datetime

from beanie import Document, Indexed
from pydantic import EmailStr, Field


class User(Document):
    name: str
    email: Indexed(EmailStr, unique=True)
    hashed_password: str
    elo: int = 1200
    wins: int = 0
    losses: int = 0
    draws: int = 0
    debate_history: List[dict] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "users"
