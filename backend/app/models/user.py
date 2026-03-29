import json
import logging
from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

DB_FILE = "users_db.json"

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
    created_at: datetime

class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    elo: Optional[int] = None

# A simple mock model matching Beanie's interface roughly
class User:
    def __init__(self, name: str, email: str, hashed_password: str, elo: int = 1200):
        self.id = str(hash(email))
        self.name = name
        self.email = email
        self.hashed_password = hashed_password
        self.elo = elo
        self.created_at = datetime.utcnow()

    @classmethod
    def _load_db(cls):
        try:
            with open(DB_FILE, "r") as f:
                return json.load(f)
        except (FileNotFoundError, json.JSONDecodeError):
            return []

    @classmethod
    def _save_db(cls, db_data):
        with open(DB_FILE, "w") as f:
            json.dump(db_data, f, indent=2)

    @classmethod
    async def find_one(cls, email: str):
        db = cls._load_db()
        for u in db:
            if u["email"] == email:
                user = User(
                    name=u["name"],
                    email=u["email"],
                    hashed_password=u["hashed_password"],
                    elo=u.get("elo", 1200)
                )
                user.id = u["id"]
                user.created_at = datetime.fromisoformat(u["created_at"])
                return user
        return None

    async def insert(self):
        db = self._load_db()
        db.append({
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "hashed_password": self.hashed_password,
            "elo": self.elo,
            "created_at": self.created_at.isoformat()
        })
        self._save_db(db)
