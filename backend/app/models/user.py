from typing import Optional, List
from datetime import datetime

from beanie import Document, Indexed
from pydantic import BaseModel, EmailStr, Field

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
