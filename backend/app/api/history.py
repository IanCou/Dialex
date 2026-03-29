import json
import math
import uuid
import logging
from typing import Any, Dict, List, Optional
from datetime import datetime

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.db import debates_collection
from app.models.user import User, UserResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/history", tags=["history"])


# ── Schemas ──────────────────────────────────────────────────────────────────

class SaveDebateRequest(BaseModel):
    user_email: str
    topic: str
    side: str           # "for" | "against"
    difficulty: str     # "easy" | "medium" | "hard" | "expert"
    score: int          # 0-100 from Gemini summary
    duration_seconds: int
    strengths: List[str] = []
    improvements: List[str] = []
    overall_assessment: str = ""
    # Full debate data (optional — stored in debates collection)
    transcript: List[Dict[str, Any]] = []
    segment_reviews: List[Dict[str, Any]] = []
    gemini_summary: Optional[Dict[str, Any]] = None
    k2_summary: Optional[Dict[str, Any]] = None
    argument_flow: Optional[Dict[str, Any]] = None
    emotions: List[Dict[str, Any]] = []
    wpm: Optional[int] = None


class SaveDebateResponse(BaseModel):
    debate_id: str
    elo_before: int
    elo_after: int
    elo_change: int
    result: str         # "win" | "loss"
    user: UserResponse


class LeaderboardEntry(BaseModel):
    name: str
    email: str
    elo: int
    wins: int
    losses: int
    rank: int


# ── ELO Calculation ─────────────────────────────────────────────────────────

DIFFICULTY_ELO = {
    "easy": 1000,
    "medium": 1400,
    "hard": 1800,
    "expert": 2200,
}

K_FACTOR = 32


def calculate_elo_change(user_elo, difficulty, score):
    """
    Standard ELO formula.
    Score >= 60 = win (actual=1), < 60 = loss (actual=0).
    """
    opponent_elo = DIFFICULTY_ELO.get(difficulty, 1400)
    expected = 1 / (1 + math.pow(10, (opponent_elo - user_elo) / 400))
    actual = 1.0 if score >= 60 else 0.0
    change = round(K_FACTOR * (actual - expected))
    return change, "win" if score >= 60 else "loss"


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/save", response_model=SaveDebateResponse)
async def save_debate(req: SaveDebateRequest):
    """Save a completed debate, update ELO, and append to user history."""
    user = await User.find_one(email=req.user_email)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    elo_before = user.elo
    elo_change, result = calculate_elo_change(user.elo, req.difficulty, req.score)
    elo_after = max(0, elo_before + elo_change)

    # Update user stats
    user.elo = elo_after
    if result == "win":
        user.wins += 1
    else:
        user.losses += 1

    debate_id = str(uuid.uuid4())
    history_entry = {
        "id": debate_id,
        "topic": req.topic,
        "side": req.side,
        "difficulty": req.difficulty,
        "opponent": f"AI - {req.difficulty.capitalize()}",
        "score": req.score,
        "elo_before": elo_before,
        "elo_after": elo_after,
        "elo_change": elo_change,
        "result": result,
        "duration_seconds": req.duration_seconds,
        "strengths": req.strengths,
        "improvements": req.improvements,
        "overall_assessment": req.overall_assessment,
        "date": datetime.utcnow().isoformat(),
    }
    user.debate_history.insert(0, history_entry)  # newest first

    await user.save()

    # Store full debate record in debates collection
    full_record = {
        **history_entry,
        "user_email": req.user_email,
        "transcript": req.transcript,
        "segment_reviews": req.segment_reviews,
        "gemini_summary": req.gemini_summary,
        "k2_summary": req.k2_summary,
        "argument_flow": req.argument_flow,
        "emotions": req.emotions,
        "wpm": req.wpm,
    }
    if debates_collection is not None:
        try:
            debates_collection.insert_one(full_record)
        except Exception as exc:
            logger.warning("Failed to save full debate record: %s", exc)
    else:
        # JSON fallback: append to debates_db.json
        try:
            with open("debates_db.json", "r") as f:
                debates_db = json.load(f)
        except (FileNotFoundError, json.JSONDecodeError):
            debates_db = []
        debates_db.append(full_record)
        try:
            with open("debates_db.json", "w") as f:
                json.dump(debates_db, f, indent=2)
        except Exception as exc:
            logger.warning("Failed to save debates JSON fallback: %s", exc)

    return SaveDebateResponse(
        debate_id=debate_id,
        elo_before=elo_before,
        elo_after=elo_after,
        elo_change=elo_change,
        result=result,
        user=UserResponse(
            id=user.id,
            name=user.name,
            email=user.email,
            elo=user.elo,
            wins=user.wins,
            losses=user.losses,
            debate_history=user.debate_history,
            created_at=user.created_at,
        ),
    )


@router.get("/list/{user_email}")
async def get_history(user_email: str):
    """Return all debate history for a user."""
    user = await User.find_one(email=user_email)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return {"history": user.debate_history}


@router.get("/leaderboard")
async def get_leaderboard():
    """Return all users sorted by ELO descending."""
    users = await User.find_all()
    users.sort(key=lambda u: u.elo, reverse=True)
    result = []
    for i, u in enumerate(users):
        result.append(LeaderboardEntry(
            name=u.name,
            email=u.email,
            elo=u.elo,
            wins=u.wins,
            losses=u.losses,
            rank=i + 1,
        ))
    return {"leaderboard": result}


@router.get("/export")
async def export_all_data():
    """Export all users and debate history as JSON for Hex analytics ingestion."""
    users = await User.find_all()
    all_debates = []
    user_summaries = []

    for u in users:
        user_summaries.append({
            "name": u.name,
            "email": u.email,
            "elo": u.elo,
            "wins": u.wins,
            "losses": u.losses,
            "created_at": u.created_at,
        })
        for d in (u.debate_history or []):
            all_debates.append({
                **d,
                "user_name": u.name,
                "user_email": u.email,
            })

    return {"users": user_summaries, "debates": all_debates}


@router.get("/user/{user_email}")
async def get_user_stats(user_email: str):
    """Return a user's stats."""
    user = await User.find_one(email=user_email)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    total = user.wins + user.losses
    return {
        "name": user.name,
        "email": user.email,
        "elo": user.elo,
        "wins": user.wins,
        "losses": user.losses,
        "total_debates": total,
        "win_rate": round((user.wins / total) * 100, 1) if total > 0 else 0,
        "debate_history": user.debate_history,
    }


# ── Debate Detail ───────────────────────────────────────────────────────────

@router.get("/detail/{debate_id}")
async def get_debate_detail(debate_id: str):
    """Return the full debate record including transcript and reviews."""
    # Try debates collection first
    record = None
    if debates_collection is not None:
        try:
            record = debates_collection.find_one({"id": debate_id})
        except Exception as exc:
            logger.warning("debates_collection lookup failed: %s", exc)

    if record is None:
        # JSON fallback
        try:
            with open("debates_db.json", "r") as f:
                debates_db = json.load(f)
            for d in debates_db:
                if d.get("id") == debate_id:
                    record = d
                    break
        except (FileNotFoundError, json.JSONDecodeError):
            pass

    if record is not None:
        # Remove MongoDB _id field if present
        record.pop("_id", None)
        return record

    # Fallback: search user debate_history for lightweight metadata
    users = await User.find_all()
    for u in users:
        for entry in (u.debate_history or []):
            if entry.get("id") == debate_id:
                return entry

    raise HTTPException(status_code=404, detail="Debate not found")


# ── User Profile ────────────────────────────────────────────────────────────

ACHIEVEMENT_DEFINITIONS = [
    {"id": "first_victory", "name": "First Victory", "description": "Win your first debate",
     "check": lambda u, _h: u.wins >= 1},
    {"id": "debate_veteran", "name": "Debate Veteran", "description": "Complete 50 debates",
     "check": lambda u, _h: (u.wins + u.losses) >= 50},
    {"id": "century", "name": "Century", "description": "Complete 100 debates",
     "check": lambda u, _h: (u.wins + u.losses) >= 100},
    {"id": "win_streak_5", "name": "On Fire", "description": "Win 5 debates in a row",
     "check": lambda _u, h: _longest_streak(h) >= 5},
    {"id": "win_streak_10", "name": "Streak Master", "description": "Win 10 debates in a row",
     "check": lambda _u, h: _longest_streak(h) >= 10},
    {"id": "advanced_rank", "name": "Advanced Rank", "description": "Reach Advanced rank (1400+ ELO)",
     "check": lambda u, _h: u.elo >= 1400 or _peak_elo(_h) >= 1400},
    {"id": "expert_rank", "name": "Expert Rank", "description": "Reach Expert rank (1800+ ELO)",
     "check": lambda u, _h: u.elo >= 1800 or _peak_elo(_h) >= 1800},
    {"id": "master_rank", "name": "Master Rank", "description": "Reach Master rank (2000+ ELO)",
     "check": lambda u, _h: u.elo >= 2000 or _peak_elo(_h) >= 2000},
    {"id": "grandmaster", "name": "Grandmaster", "description": "Reach Grandmaster rank (2200+ ELO)",
     "check": lambda u, _h: u.elo >= 2200 or _peak_elo(_h) >= 2200},
]


def _peak_elo(history: list) -> int:
    if not history:
        return 0
    return max((d.get("elo_after", 0) for d in history), default=0)


def _current_streak(history: list) -> int:
    """Count consecutive wins from most recent."""
    streak = 0
    for d in history:  # newest first
        if d.get("result") == "win":
            streak += 1
        else:
            break
    return streak


def _longest_streak(history: list) -> int:
    """Find longest win streak in history."""
    longest = 0
    current = 0
    for d in reversed(history):  # oldest first
        if d.get("result") == "win":
            current += 1
            longest = max(longest, current)
        else:
            current = 0
    return longest


def _compute_skill_averages(user_email: str, debate_ids: List[str]) -> Dict[str, int]:
    """Average dimension scores from the 10 most recent debate records with reviews."""
    records = []

    if debates_collection is not None:
        try:
            cursor = debates_collection.find(
                {"user_email": user_email, "segment_reviews": {"$exists": True, "$ne": []}},
            ).sort("date", -1).limit(10)
            records = list(cursor)
        except Exception as exc:
            logger.warning("Skill averages query failed: %s", exc)

    if not records:
        # JSON fallback
        try:
            with open("debates_db.json", "r") as f:
                debates_db = json.load(f)
            matching = [d for d in debates_db
                        if d.get("user_email") == user_email
                        and d.get("segment_reviews")]
            # Sort newest first, take 10
            matching.sort(key=lambda d: d.get("date", ""), reverse=True)
            records = matching[:10]
        except (FileNotFoundError, json.JSONDecodeError):
            pass

    if not records:
        return {}

    # Aggregate dimension scores across all segment reviews
    dim_totals: Dict[str, List[int]] = {}
    for rec in records:
        for seg in (rec.get("segment_reviews") or []):
            for dim in (seg.get("dimensions") or []):
                name = dim.get("name", "")
                score = dim.get("score")
                if name and score is not None:
                    dim_totals.setdefault(name, []).append(score)

    return {name: round(sum(scores) / len(scores)) for name, scores in dim_totals.items() if scores}


@router.get("/profile/{user_email}")
async def get_user_profile(user_email: str):
    """Return full profile: stats, achievements, skills, streaks."""
    user = await User.find_one(email=user_email)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    history = user.debate_history or []
    total = user.wins + user.losses
    peak = _peak_elo(history)
    cur_streak = _current_streak(history)
    long_streak = _longest_streak(history)

    # Compute achievements
    achievements = []
    for defn in ACHIEVEMENT_DEFINITIONS:
        earned = defn["check"](user, history)
        achievements.append({
            "id": defn["id"],
            "name": defn["name"],
            "description": defn["description"],
            "earned": earned,
        })

    # Compute skill averages from last 10 reviews
    debate_ids = [d.get("id") for d in history[:10] if d.get("id")]
    skills = _compute_skill_averages(user_email, debate_ids)

    return {
        "name": user.name,
        "email": user.email,
        "bio": getattr(user, "bio", ""),
        "elo": user.elo,
        "peak_elo": max(peak, user.elo),
        "wins": user.wins,
        "losses": user.losses,
        "total_debates": total,
        "win_rate": round((user.wins / total) * 100, 1) if total > 0 else 0,
        "streak": cur_streak,
        "longest_streak": long_streak,
        "join_date": user.created_at.isoformat() if user.created_at else None,
        "achievements": achievements,
        "skills": skills,
    }


# ── Profile Update ──────────────────────────────────────────────────────────

class ProfileUpdateRequest(BaseModel):
    email: str
    name: Optional[str] = None
    bio: Optional[str] = None


@router.put("/profile")
async def update_user_profile(req: ProfileUpdateRequest):
    """Update a user's name and/or bio."""
    user = await User.find_one(email=req.email)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if req.name is not None:
        user.name = req.name
    if req.bio is not None:
        user.bio = req.bio

    await user.save()

    return {
        "name": user.name,
        "email": user.email,
        "bio": getattr(user, "bio", ""),
    }
