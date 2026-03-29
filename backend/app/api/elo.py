import json
import logging
import math
from datetime import datetime
from typing import List, Optional

from bson import ObjectId
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from google import genai

from app.core.config import settings
from app.models.user import User
from app.models.debate_result import DebateResult

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/elo", tags=["elo"])

# ── Constants ────────────────────────────────────────────────────────────────

K_FACTOR = 32

AI_DIFFICULTY_ELO = {
    "easy": 1000,
    "medium": 1400,
    "hard": 1800,
    "expert": 2200,
}

CATEGORY_WEIGHTS = {
    "argument_quality": 0.25,
    "rebuttal_effectiveness": 0.20,
    "rhetoric": 0.15,
    "structure": 0.15,
    "knowledge": 0.10,
    "delivery": 0.10,
    "presence": 0.05,
}

DRAW_MARGIN = 2.0  # composite difference within this range is a draw


# ── Schemas ──────────────────────────────────────────────────────────────────

class TranscriptEntry(BaseModel):
    speaker: str  # "user" | "ai" | "opponent"
    text: str
    timestamp: int


class MetricsData(BaseModel):
    wpm: Optional[float] = None
    emotions: Optional[List[dict]] = None  # [{name, value}, ...]
    visual_analysis: Optional[dict] = None  # {gestureScore, eyeContact, postureScore}


class JudgeRequest(BaseModel):
    user_id: str
    opponent_id: Optional[str] = None  # null for AI debates
    match_type: str  # "ai" | "pvp"
    topic: str
    user_side: str  # "for" | "against"
    difficulty: Optional[str] = None  # "easy"/"medium"/"hard"/"expert" for AI
    transcript: List[TranscriptEntry]
    metrics: Optional[MetricsData] = None


class JudgeResponse(BaseModel):
    user_score: float
    opponent_score: float
    result: str  # "win" | "loss" | "draw"
    elo_before: int
    elo_after: int
    elo_change: int
    score_breakdown: dict


# ── Helpers ──────────────────────────────────────────────────────────────────

def _get_client():
    if not settings.GEMINI_API_KEY:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")
    return genai.Client(api_key=settings.GEMINI_API_KEY)


def _format_transcript(entries: List[TranscriptEntry]) -> str:
    lines = []
    for e in entries:
        label = "User" if e.speaker == "user" else "Opponent"
        lines.append(f"[{label} @ {e.timestamp}s]: {e.text}")
    return "\n".join(lines)


def _compute_delivery_score(metrics: Optional[MetricsData]) -> Optional[float]:
    """Derive a 0-100 delivery score from WPM and emotion metrics."""
    if not metrics:
        return None
    scores = []
    if metrics.wpm is not None:
        # 130-160 WPM is ideal
        if 130 <= metrics.wpm <= 160:
            scores.append(90.0)
        elif metrics.wpm < 130:
            scores.append(max(40.0, 90.0 - (130 - metrics.wpm) * 0.8))
        else:
            scores.append(max(40.0, 90.0 - (metrics.wpm - 160) * 0.8))
    if metrics.emotions:
        emotion_values = [e.get("value", 0) for e in metrics.emotions if isinstance(e.get("value"), (int, float))]
        if emotion_values:
            scores.append(sum(emotion_values) / len(emotion_values))
    return sum(scores) / len(scores) if scores else None


def _compute_presence_score(metrics: Optional[MetricsData]) -> Optional[float]:
    """Derive a 0-100 presence score from visual analysis metrics."""
    if not metrics or not metrics.visual_analysis:
        return None
    va = metrics.visual_analysis
    values = [
        va.get("gestureScore", 0),
        va.get("eyeContact", 0),
        va.get("postureScore", 0),
    ]
    valid = [v for v in values if isinstance(v, (int, float)) and v > 0]
    return sum(valid) / len(valid) if valid else None


def _compute_composite(category_scores: dict) -> float:
    """Compute the weighted composite score from individual category scores."""
    total = 0.0
    weight_sum = 0.0
    for cat, weight in CATEGORY_WEIGHTS.items():
        if cat in category_scores and category_scores[cat] is not None:
            total += category_scores[cat] * weight
            weight_sum += weight
    # Normalize if some categories are missing (metrics not provided)
    return total / weight_sum if weight_sum > 0 else 0.0


def _calc_elo_change(rating_a: int, rating_b: int, score_a: float) -> int:
    """
    Standard ELO calculation.
    score_a: 1.0 = win, 0.5 = draw, 0.0 = loss
    Returns the rating change for player A (can be negative).
    """
    expected = 1.0 / (1.0 + math.pow(10, (rating_b - rating_a) / 400.0))
    return round(K_FACTOR * (score_a - expected))


# ── Endpoint ─────────────────────────────────────────────────────────────────

@router.post("/judge", response_model=JudgeResponse)
async def judge_debate(req: JudgeRequest):
    """
    AI-judges a completed debate, computes ELO changes, and updates the database.
    Works for both AI and PvP debates.
    """
    # 1. Look up user
    try:
        user = await User.get(ObjectId(req.user_id))
    except Exception:
        user = None
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Look up opponent for PvP
    opponent_user = None
    if req.match_type == "pvp" and req.opponent_id:
        try:
            opponent_user = await User.get(ObjectId(req.opponent_id))
        except Exception:
            pass
        if not opponent_user:
            raise HTTPException(status_code=404, detail="Opponent not found")

    # 2. AI Judge: score both debaters via Gemini
    client = _get_client()
    transcript_text = _format_transcript(req.transcript)

    prompt = f"""You are an expert parliamentary debate judge. Score both debaters on a 0-100 scale.

Topic: "{req.topic}"
The user argued **{req.user_side.upper()}** the motion.

Transcript:
{transcript_text}

Score BOTH debaters on these 5 categories (0-100 each):
1. argument_quality: Strength of arguments, use of evidence, logical coherence
2. rebuttal_effectiveness: How well they countered the opponent's points
3. structure: Organization — clear opening, development, and closing
4. rhetoric: Persuasive language, rhetorical techniques, clarity of expression
5. knowledge: Depth of topic knowledge, factual accuracy

Return ONLY a JSON object with this exact structure:
{{"user": {{"argument_quality": X, "rebuttal_effectiveness": X, "structure": X, "rhetoric": X, "knowledge": X}}, "opponent": {{"argument_quality": X, "rebuttal_effectiveness": X, "structure": X, "rhetoric": X, "knowledge": X}}}}

Return ONLY valid JSON, no markdown fences."""

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        raw = response.text.strip()
        if raw.startswith("```"):
            raw = raw.split("\n", 1)[1]
            if raw.endswith("```"):
                raw = raw[: raw.rfind("```")]
            raw = raw.strip()
        ai_scores = json.loads(raw)
    except json.JSONDecodeError:
        logger.error("Gemini returned non-JSON for judging: %s", response.text[:300])
        raise HTTPException(status_code=502, detail="Failed to parse AI judge response")
    except Exception as exc:
        logger.error("Gemini judging error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))

    user_ai_scores = ai_scores.get("user", {})
    opponent_ai_scores = ai_scores.get("opponent", {})

    # 3. Merge with frontend metrics (delivery + presence)
    delivery = _compute_delivery_score(req.metrics)
    presence = _compute_presence_score(req.metrics)

    user_all_scores = {**user_ai_scores}
    opponent_all_scores = {**opponent_ai_scores}

    if delivery is not None:
        user_all_scores["delivery"] = delivery
        # Opponent doesn't have frontend metrics in AI mode
        if req.match_type == "pvp":
            opponent_all_scores["delivery"] = delivery  # same session metrics
    if presence is not None:
        user_all_scores["presence"] = presence
        if req.match_type == "pvp":
            opponent_all_scores["presence"] = presence

    # 4. Compute weighted composites
    user_composite = _compute_composite(user_all_scores)
    opponent_composite = _compute_composite(opponent_all_scores)

    # 5. Determine result
    diff = user_composite - opponent_composite
    if diff > DRAW_MARGIN:
        result = "win"
        actual_score = 1.0
    elif diff < -DRAW_MARGIN:
        result = "loss"
        actual_score = 0.0
    else:
        result = "draw"
        actual_score = 0.5

    # 6. Compute ELO change
    elo_before = user.elo
    if req.match_type == "pvp" and opponent_user:
        opponent_elo = opponent_user.elo
    else:
        opponent_elo = AI_DIFFICULTY_ELO.get(req.difficulty or "medium", 1400)

    elo_change = _calc_elo_change(elo_before, opponent_elo, actual_score)
    elo_after = max(0, elo_before + elo_change)  # floor at 0

    # 7. Build score breakdown for transparency
    def _build_breakdown(scores: dict, composite: float) -> dict:
        breakdown = {}
        for cat, weight in CATEGORY_WEIGHTS.items():
            if cat in scores and scores[cat] is not None:
                source = "metrics" if cat in ("delivery", "presence") else "ai_judge"
                breakdown[cat] = {"score": round(scores[cat], 1), "weight": weight, "source": source}
        breakdown["composite"] = round(composite, 1)
        return breakdown

    score_breakdown = {
        "user": _build_breakdown(user_all_scores, user_composite),
        "opponent": _build_breakdown(opponent_all_scores, opponent_composite),
    }

    # 8. Update user in database
    user.elo = elo_after
    user.updated_at = datetime.utcnow()
    if result == "win":
        user.wins += 1
    elif result == "loss":
        user.losses += 1
    else:
        user.draws += 1
    await user.save()

    # 9. Update opponent in PvP
    if req.match_type == "pvp" and opponent_user:
        opp_elo_change = _calc_elo_change(opponent_user.elo, elo_before, 1.0 - actual_score)
        opponent_user.elo = max(0, opponent_user.elo + opp_elo_change)
        opponent_user.updated_at = datetime.utcnow()
        if result == "win":
            opponent_user.losses += 1
        elif result == "loss":
            opponent_user.wins += 1
        else:
            opponent_user.draws += 1
        await opponent_user.save()

    # 10. Save debate result for history
    debate_result = DebateResult(
        user_id=req.user_id,
        opponent_id=req.opponent_id,
        opponent_type=req.match_type,
        topic=req.topic,
        user_side=req.user_side,
        difficulty=req.difficulty,
        user_score=round(user_composite, 1),
        opponent_score=round(opponent_composite, 1),
        result=result,
        elo_before=elo_before,
        elo_after=elo_after,
        elo_change=elo_change,
        score_breakdown=score_breakdown,
    )
    await debate_result.insert()

    return JudgeResponse(
        user_score=round(user_composite, 1),
        opponent_score=round(opponent_composite, 1),
        result=result,
        elo_before=elo_before,
        elo_after=elo_after,
        elo_change=elo_change,
        score_breakdown=score_breakdown,
    )
