import json
import logging
from typing import List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from google import genai

from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/debate", tags=["debate"])


# ── Schemas ──────────────────────────────────────────────────────────────────

class TranscriptEntry(BaseModel):
    speaker: str  # "user" | "ai" | "opponent"
    text: str
    timestamp: int


class AnalyzeRequest(BaseModel):
    transcript: List[TranscriptEntry]
    topic: str
    user_side: str  # "for" | "against"


class Tip(BaseModel):
    type: str  # "good" | "suggestion" | "warning"
    message: str


class AnalyzeResponse(BaseModel):
    tips: List[Tip]
    feedback: Optional[dict] = None  # per-entry feedback


class InterventionRequest(BaseModel):
    transcript: List[TranscriptEntry]
    topic: str
    user_side: str


class InterventionResponse(BaseModel):
    alert: bool
    alert_type: Optional[str] = None  # "poo" | "poi"
    reason: Optional[str] = None
    suggestion: Optional[str] = None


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


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze_debate(req: AnalyzeRequest):
    """
    Sends the current transcript to Gemini and returns real-time
    coaching tips: strengths, suggestions, and warnings.
    """
    client = _get_client()
    transcript_text = _format_transcript(req.transcript)

    prompt = f"""You are an expert debate coach analyzing a live debate in real time.

Topic: "{req.topic}"
The user is arguing **{req.user_side.upper()}** the motion.

Transcript so far:
{transcript_text}

Provide exactly 3 coaching tips as a JSON array. Each tip must have:
- "type": one of "good" (something they did well), "suggestion" (an improvement), or "warning" (a mistake or risk)
- "message": a concise 1-2 sentence tip

Also provide per-entry feedback for the *last* user entry (if any) as a JSON object with:
- "type": "good" | "suggestion" | "warning"
- "message": a short observation

Return a JSON object with keys "tips" (array) and "feedback" (object or null).
Return ONLY valid JSON, no markdown fences."""

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        raw = response.text.strip()
        # Strip markdown code fences if present
        if raw.startswith("```"):
            raw = raw.split("\n", 1)[1]
            if raw.endswith("```"):
                raw = raw[: raw.rfind("```")]
            raw = raw.strip()
        data = json.loads(raw)
        return AnalyzeResponse(
            tips=[Tip(**t) for t in data.get("tips", [])],
            feedback=data.get("feedback"),
        )
    except json.JSONDecodeError:
        logger.error("Gemini returned non-JSON: %s", response.text[:200])
        return AnalyzeResponse(tips=[], feedback=None)
    except Exception as exc:
        logger.error("Gemini analysis error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/intervention", response_model=InterventionResponse)
async def check_intervention(req: InterventionRequest):
    """
    Called every ~10 seconds. Checks the latest transcript for opportunities
    to raise a Point of Order (POO) or Point of Information (POI).
    """
    client = _get_client()
    transcript_text = _format_transcript(req.transcript)

    prompt = f"""You are a parliamentary debate rules expert monitoring a live debate.

Topic: "{req.topic}"
The user is arguing **{req.user_side.upper()}** the motion.

Recent transcript:
{transcript_text}

Analyze the opponent's latest statements for:
1. **Point of Order (POO)**: The opponent violated a debate rule, made a factual error, or used a logical fallacy.
2. **Point of Information (POI)**: There is an opportunity for the user to interject with a strong counter-point or clarifying question.

Return a JSON object with:
- "alert": true if there is an actionable POO or POI, otherwise false
- "alert_type": "poo" or "poi" (only if alert is true)
- "reason": short explanation of what triggered the alert (only if alert is true)
- "suggestion": what the user should say or do (only if alert is true)

Be selective — only trigger alerts for genuinely strong opportunities.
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
        data = json.loads(raw)
        return InterventionResponse(**data)
    except json.JSONDecodeError:
        logger.error("Gemini returned non-JSON for intervention: %s", response.text[:200])
        return InterventionResponse(alert=False)
    except Exception as exc:
        logger.error("Gemini intervention error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))
