import json
import logging
import uuid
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
    wins: int
    losses: int
    debate_history: list
    created_at: datetime

class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    elo: Optional[int] = None

# A simple mock model matching Beanie's interface roughly
class User:
    def __init__(self, name, email, hashed_password, elo=1200):
        self.id = str(uuid.uuid4())
        self.name = name
        self.email = email
        self.hashed_password = hashed_password
        self.elo = elo
        self.wins = 0
        self.losses = 0
        self.debate_history = []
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
    def _from_dict(cls, u):
        user = cls(
            name=u["name"],
            email=u["email"],
            hashed_password=u["hashed_password"],
            elo=u.get("elo", 1200)
        )
        user.id = u["id"]
        user.wins = u.get("wins", 0)
        user.losses = u.get("losses", 0)
        user.debate_history = u.get("debate_history", [])
        user.created_at = datetime.fromisoformat(u["created_at"])
        return user

    def _to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "hashed_password": self.hashed_password,
            "elo": self.elo,
            "wins": self.wins,
            "losses": self.losses,
            "debate_history": self.debate_history,
            "created_at": self.created_at.isoformat()
        }

    @classmethod
    async def find_one(cls, email):
        db = cls._load_db()
        for u in db:
            if u["email"] == email:
                return cls._from_dict(u)
        return None

    @classmethod
    async def find_by_id(cls, user_id):
        db = cls._load_db()
        for u in db:
            if u["id"] == user_id:
                return cls._from_dict(u)
        return None

    @classmethod
    async def find_all(cls):
        db = cls._load_db()
        return [cls._from_dict(u) for u in db]

    async def insert(self):
        db = self._load_db()
        db.append(self._to_dict())
        self._save_db(db)

    async def save(self):
        db = self._load_db()
        for i, u in enumerate(db):
            if u["id"] == self.id or u["email"] == self.email:
                db[i] = self._to_dict()
                self._save_db(db)
                return
        # Not found — insert
        db.append(self._to_dict())
        self._save_db(db)
