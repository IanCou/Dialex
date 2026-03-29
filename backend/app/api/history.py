import math
import uuid
import logging
from typing import List, Optional
from datetime import datetime

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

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
