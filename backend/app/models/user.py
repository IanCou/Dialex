import json
import logging
import uuid
from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel, Field

from app.db import users_collection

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
        self.bio = ""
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
        user.bio = u.get("bio", "")
        user.debate_history = u.get("debate_history", [])
        # Handle both isoformat strings (JSON) and datetime objects (Mongo)
        created_at = u.get("created_at")
        if isinstance(created_at, str):
            user.created_at = datetime.fromisoformat(created_at)
        elif isinstance(created_at, datetime):
            user.created_at = created_at
        else:
            user.created_at = datetime.utcnow()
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
            "bio": self.bio,
            "debate_history": self.debate_history,
            "created_at": self.created_at # Mongo handles datetime natively
        }

    def _to_json_dict(self):
        d = self._to_dict()
        d["created_at"] = self.created_at.isoformat()
        return d

    @classmethod
    async def find_one(cls, email: str):
        if users_collection is not None:
            try:
                u = users_collection.find_one({"email": email})
                return cls._from_dict(u) if u else None
            except Exception as e:
                logger.error("MongoDB find_one error: %s", e)
        
        # Fallback
        db = cls._load_db()
        for u in db:
            if u["email"] == email:
                return cls._from_dict(u)
        return None

    @classmethod
    async def find_by_id(cls, user_id):
        if users_collection is not None:
            try:
                u = users_collection.find_one({"id": user_id})
                return cls._from_dict(u) if u else None
            except Exception as e:
                logger.error("MongoDB find_by_id error: %s", e)

        # Fallback
        db = cls._load_db()
        for u in db:
            if u["id"] == user_id:
                return cls._from_dict(u)
        return None

    @classmethod
    async def find_all(cls):
        if users_collection is not None:
            try:
                cursor = users_collection.find()
                return [cls._from_dict(u) for u in cursor]
            except Exception as e:
                logger.error("MongoDB find_all error: %s", e)

        # Fallback
        db = cls._load_db()
        return [cls._from_dict(u) for u in db]

    async def insert(self):
        if users_collection is not None:
            try:
                users_collection.insert_one(self._to_dict())
                return
            except Exception as e:
                logger.error("MongoDB insert error: %s", e)

        # Fallback
        db = self._load_db()
        db.append(self._to_json_dict())
        self._save_db(db)

    async def save(self):
        if users_collection is not None:
            try:
                users_collection.replace_one(
                    {"email": self.email}, 
                    self._to_dict(), 
                    upsert=True
                )
                return
            except Exception as e:
                logger.error("MongoDB save error: %s", e)

        # Fallback
        db = self._load_db()
        for i, u in enumerate(db):
            if u["id"] == self.id or u["email"] == self.email:
                db[i] = self._to_json_dict()
                self._save_db(db)
                return
        # Not found — insert
        db.append(self._to_json_dict())
        self._save_db(db)
