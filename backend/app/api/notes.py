import json
import logging
from typing import List

from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from pydantic import BaseModel
from google import genai
from google.genai import types

from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/notes", tags=["notes"])


# ── Schemas ──────────────────────────────────────────────────────────────────

class ArgumentNote(BaseModel):
    claim: str
    supporting_evidence: List[str]
    strength: str  # "strong" | "moderate" | "weak"


class NoteFeedback(BaseModel):
    category: str  # "structure" | "evidence" | "logic" | "counter_arguments" | "strategy"
    rating: str  # "strong" | "needs_work" | "missing"
    message: str


class NoteAnalysisResponse(BaseModel):
    transcription: str
    arguments: List[ArgumentNote]
    feedback: List[NoteFeedback]
    overall_preparedness: str  # "well_prepared" | "partially_prepared" | "needs_more_prep"
    summary: str
    suggested_improvements: List[str]


# ── Helpers ──────────────────────────────────────────────────────────────────

MAX_IMAGE_SIZE = 10 * 1024 * 1024  # 10 MB
ALLOWED_MIME_TYPES = {"image/png", "image/jpeg", "image/webp"}


def _get_client():
    if not settings.GEMINI_API_KEY:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")
    return genai.Client(api_key=settings.GEMINI_API_KEY)


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/analyze", response_model=NoteAnalysisResponse)
async def analyze_notes(
    image: UploadFile = File(...),
    topic: str = Form(default=""),
    side: str = Form(default=""),
):
    """
    Accepts a PNG/JPEG/WebP image of handwritten debate prep notes.
    Uses Gemini 2.5 Flash vision to transcribe and analyze them.
    """
    # Validate content type
    content_type = image.content_type or ""
    if content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported image type '{content_type}'. Upload a PNG, JPEG, or WebP image.",
        )

    # Read and validate size
    image_bytes = await image.read()
    if len(image_bytes) < 1000:
        raise HTTPException(status_code=400, detail="Image file is too small or empty.")
    if len(image_bytes) > MAX_IMAGE_SIZE:
        raise HTTPException(status_code=400, detail="Image exceeds 10 MB limit.")

    # Build context-aware prompt
    topic_context = ""
    if topic:
        side_label = side.upper() if side else "unspecified side"
        topic_context = f"""
The debater is preparing for a parliamentary debate on:
Topic: "{topic}"
Their side: {side_label}

Evaluate how well their notes prepare them for THIS SPECIFIC topic and side.
"""

    prompt_text = f"""You are an expert parliamentary debate coach analyzing a student's handwritten preparation notes.

{topic_context}

TASK 1 — TRANSCRIPTION:
Carefully transcribe ALL handwritten text visible in this image. Preserve the original structure (bullet points, numbering, arrows, headings). If any text is illegible, write [illegible] in its place.

TASK 2 — ARGUMENT EXTRACTION:
Identify each distinct argument or point in the notes. For each, extract:
- "claim": the core assertion
- "supporting_evidence": any evidence, examples, statistics, or sources listed
- "strength": rate as "strong" (has claim + evidence + logical reasoning), "moderate" (has claim + some support), or "weak" (assertion without support)

TASK 3 — DEBATE STRATEGY ANALYSIS:
Evaluate the notes across these categories:
1. "structure" — Are arguments organized logically? Is there a clear thesis, supporting points, and conclusion flow?
2. "evidence" — Is there specific evidence (statistics, expert quotes, case studies) or only general assertions?
3. "logic" — Are the logical connections between claims and evidence sound? Any fallacies?
4. "counter_arguments" — Has the debater anticipated and prepared responses to the opposing side's likely arguments?
5. "strategy" — Is there a coherent debate strategy (e.g., framing, burden of proof, time allocation)?

For each category, provide:
- "rating": "strong", "needs_work", or "missing"
- "message": one actionable sentence of coaching advice

TASK 4 — OVERALL ASSESSMENT:
- "overall_preparedness": "well_prepared" (4-5 categories strong), "partially_prepared" (2-3 strong), or "needs_more_prep" (0-1 strong)
- "summary": 2-3 sentence overall coach assessment
- "suggested_improvements": 3-5 specific, actionable bullet points

Return ONLY a valid JSON object with these keys:
{{
  "transcription": "...",
  "arguments": [...],
  "feedback": [...],
  "overall_preparedness": "...",
  "summary": "...",
  "suggested_improvements": [...]
}}

Return ONLY valid JSON, no markdown fences."""

    client = _get_client()
    mime_type = content_type if content_type in ALLOWED_MIME_TYPES else "image/png"
    image_part = types.Part.from_bytes(data=image_bytes, mime_type=mime_type)

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=[prompt_text, image_part],
        )
        raw = response.text.strip()
        # Strip markdown code fences if present
        if raw.startswith("```"):
            raw = raw.split("\n", 1)[1]
            if raw.endswith("```"):
                raw = raw[: raw.rfind("```")]
            raw = raw.strip()

        data = json.loads(raw)

        # Gemini may return feedback as a dict keyed by category name
        # e.g. {"structure": {"rating": "...", "message": "..."}}
        # or as a list of objects with a "category" field. Handle both.
        raw_feedback = data.get("feedback", [])
        if isinstance(raw_feedback, dict):
            feedback = [
                NoteFeedback(category=cat, **vals)
                for cat, vals in raw_feedback.items()
                if isinstance(vals, dict)
            ]
        else:
            feedback = [NoteFeedback(**f) for f in raw_feedback]

        # Gemini may return supporting_evidence as a string instead of a list
        raw_arguments = data.get("arguments", [])
        for arg in raw_arguments:
            ev = arg.get("supporting_evidence", [])
            if isinstance(ev, str):
                arg["supporting_evidence"] = [ev] if ev else []

        return NoteAnalysisResponse(
            transcription=data.get("transcription", ""),
            arguments=[ArgumentNote(**a) for a in raw_arguments],
            feedback=feedback,
            overall_preparedness=data.get("overall_preparedness", "needs_more_prep"),
            summary=data.get("summary", "Could not generate assessment."),
            suggested_improvements=data.get("suggested_improvements", []),
        )
    except json.JSONDecodeError:
        logger.error("Gemini returned non-JSON for note analysis: %s", response.text[:300])
        raise HTTPException(
            status_code=502,
            detail="Failed to parse AI response. The image may not contain readable handwritten notes.",
        )
    except Exception as exc:
        logger.error("Gemini note analysis error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))
