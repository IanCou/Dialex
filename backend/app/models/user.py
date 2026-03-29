from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel, Field
from beanie import Document, Indexed


class UserCreate(BaseModel):
    name: str
    email: str
    password: str


class UserLogin(BaseModel):
    email: str
    password: str


class UserResponse(BaseModel):
    id: str
    name: str
    email: str
    elo: int
    wins: int
    losses: int
    debate_history: list
    created_at: datetime


class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    elo: Optional[int] = None


class User(Document):
    name: str
    email: Indexed(str, unique=True)
    hashed_password: str
    elo: int = 1200
    wins: int = 0
    losses: int = 0
    debate_history: List[dict] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "users"

