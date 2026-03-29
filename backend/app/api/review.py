"""
Segment-by-segment debate review system.

Each user speech segment is individually analyzed by Gemini with RAG context,
scored on 6 dimensions, then summarized at the end.
"""

import json
import logging
from typing import List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from google import genai

from app.core.config import settings
from app.api.rag import _get_collection

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/review", tags=["review"])


# ── Gemini client helper ─────────────────────────────────────────────────────

def _get_client():
    if not settings.GEMINI_API_KEY:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")
    return genai.Client(api_key=settings.GEMINI_API_KEY)


# ── RAG helper ───────────────────────────────────────────────────────────────

def _query_rag_context(query_text: str, topic: str, n_results: int = 5) -> List[str]:
    """Query ChromaDB for relevant context. Returns empty list on failure."""
    try:
        collection = _get_collection()
        doc_count = collection.count()
        if doc_count == 0:
            return []

        query = f"{topic}: {query_text[:500]}"
        results = collection.query(
            query_texts=[query],
            n_results=min(n_results, doc_count),
        )

        if results and results["documents"]:
            docs = results["documents"][0]
            logger.info("RAG returned %d context documents for review", len(docs))
            return docs
    except Exception as exc:
        logger.debug("RAG context query error (non-critical): %s", exc)

    return []


# ── Schemas ──────────────────────────────────────────────────────────────────

class EmotionEntry(BaseModel):
    name: str
    value: float
    color: str


class SegmentReviewRequest(BaseModel):
    segment_text: str
    segment_index: int
    total_segments: int
    topic: str
    user_side: str  # "for" or "against"
    difficulty: str
    preceding_context: Optional[str] = None  # previous transcript context
    emotions: List[EmotionEntry] = []
    wpm: Optional[float] = None
    opponent_text: Optional[str] = None  # preceding opponent speech


class DimensionScore(BaseModel):
    name: str
    score: int  # 0-100
    feedback: str


class SegmentReviewResponse(BaseModel):
    segment_index: int
    overall_score: int
    dimensions: List[DimensionScore]
    strengths: List[str]
    improvements: List[str]
    summary: str
    rag_context: List[str] = []


class SummaryRequest(BaseModel):
    topic: str
    user_side: str
    difficulty: str
    segment_reviews: List[dict]  # list of segment review results
    duration_seconds: Optional[int] = None
    wpm: Optional[int] = None


class FinalSummaryResponse(BaseModel):
    overall_score: int
    dimensions: List[DimensionScore]
    overall_assessment: str
    strengths: List[str]
    improvements: List[str]
    recommendations: List[str]


DIMENSION_NAMES = [
    "Argument Strength",
    "Evidence & Examples",
    "Logical Coherence",
    "Rebuttal & Counter-arguments",
    "Clarity & Delivery",
    "Persuasiveness",
]


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/segment", response_model=SegmentReviewResponse)
async def review_segment(req: SegmentReviewRequest):
    """
    Review a single user speech segment with RAG context + Gemini analysis.
    Scores on 6 dimensions.
    """
    # Query RAG for relevant evidence
    rag_context = _query_rag_context(req.segment_text, req.topic)

    # Build metadata block
    metadata_lines = [
        f"Segment {req.segment_index + 1} of {req.total_segments}",
    ]
    if req.wpm is not None and req.wpm > 0:
        metadata_lines.append(f"Speaking pace: {req.wpm:.0f} WPM")
    if req.emotions:
        emotion_str = ", ".join(f"{e.name}: {e.value:.0f}%" for e in req.emotions)
        metadata_lines.append(f"Detected emotions: {emotion_str}")

    context_block = ""
    if req.preceding_context:
        context_block = f"\n\nPreceding debate context:\n{req.preceding_context}"

    opponent_block = ""
    if req.opponent_text:
        opponent_block = (
            f'\n\nOpponent\'s preceding speech (the user is responding to this):\n'
            f'"""{req.opponent_text}"""'
        )

    rag_block = ""
    if rag_context:
        context_items = "\n".join(f"  {i+1}. {doc}" for i, doc in enumerate(rag_context))
        rag_block = (
            f"\n\nRelevant evidence from knowledge base (use when evaluating "
            f"the user's evidence usage and argument strength):\n{context_items}"
        )

    prompt = f"""You are an expert debate coach reviewing a student's speech segment.

IMPORTANT: Use gender-neutral language in all feedback. Use "they/them/their" or role-based terms ("the speaker", "the debater"). Do not use "he", "she", "his", "her", "Mr.", "Mrs.", etc. Be direct and skip formal pleasantries.

Debate topic: "{req.topic}"
Student is arguing: {req.user_side}
Difficulty level: {req.difficulty}
{chr(10).join(metadata_lines)}
{context_block}
{opponent_block}
{rag_block}

Student's speech segment:
\"{req.segment_text}\"

Analyze this segment and provide scores (0-100) on these 6 dimensions:
1. Argument Strength — How well-structured and compelling is the core argument?
2. Evidence & Examples — Does the speaker cite evidence, stats, or concrete examples?
3. Logical Coherence — Is the reasoning sound without fallacies?
4. Rebuttal & Counter-arguments — Does the speaker address opposing viewpoints?
5. Clarity & Delivery — Is the language clear, concise, and well-articulated?
6. Persuasiveness — Overall persuasive impact of this segment.

Respond with ONLY valid JSON in this exact format (no markdown, no extra text):
{{
  "overall_score": <number 0-100>,
  "dimensions": [
    {{"name": "Argument Strength", "score": <number>, "feedback": "<1-2 sentences>"}},
    {{"name": "Evidence & Examples", "score": <number>, "feedback": "<1-2 sentences>"}},
    {{"name": "Logical Coherence", "score": <number>, "feedback": "<1-2 sentences>"}},
    {{"name": "Rebuttal & Counter-arguments", "score": <number>, "feedback": "<1-2 sentences>"}},
    {{"name": "Clarity & Delivery", "score": <number>, "feedback": "<1-2 sentences>"}},
    {{"name": "Persuasiveness", "score": <number>, "feedback": "<1-2 sentences>"}}
  ],
  "strengths": ["<strength 1>", "<strength 2>"],
  "improvements": ["<improvement 1>", "<improvement 2>"],
  "summary": "<2-3 sentence overall summary of this segment>"
}}"""

    try:
        client = _get_client()
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        text = response.text.strip()
        # Strip markdown fences if present
        if text.startswith("```"):
            text = text.split("\n", 1)[1] if "\n" in text else text[3:]
            if text.endswith("```"):
                text = text[:-3]
            text = text.strip()

        data = json.loads(text)

        return SegmentReviewResponse(
            segment_index=req.segment_index,
            overall_score=data.get("overall_score", 50),
            dimensions=[
                DimensionScore(
                    name=d.get("name", DIMENSION_NAMES[i] if i < len(DIMENSION_NAMES) else f"Dim {i}"),
                    score=d.get("score", 50),
                    feedback=d.get("feedback", ""),
                )
                for i, d in enumerate(data.get("dimensions", []))
            ],
            strengths=data.get("strengths", []),
            improvements=data.get("improvements", []),
            summary=data.get("summary", ""),
            rag_context=rag_context,
        )

    except json.JSONDecodeError as exc:
        logger.error("Gemini returned invalid JSON for segment review: %s", exc)
        raise HTTPException(status_code=502, detail="AI returned invalid JSON")
    except Exception as exc:
        logger.error("Segment review error: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/summary", response_model=FinalSummaryResponse)
async def review_summary(req: SummaryRequest):
    """
    Generate a final summary after all segments have been reviewed.
    Aggregates all segment reviews into a holistic assessment.
    """
    segments_text = json.dumps(req.segment_reviews, indent=2)

    extra_info = ""
    if req.duration_seconds:
        extra_info += f"\nDebate duration: {req.duration_seconds} seconds"
    if req.wpm:
        extra_info += f"\nSpeaking pace: {req.wpm} WPM"

    prompt = f"""You are an expert debate coach providing a final holistic assessment.

IMPORTANT: Use gender-neutral language in all feedback. Use "they/them/their" or role-based terms ("the speaker", "the debater"). Do not use "he", "she", "his", "her", "Mr.", "Mrs.", etc. Be direct and skip formal pleasantries.

Debate topic: "{req.topic}"
Student argued: {req.user_side}
Difficulty level: {req.difficulty}
{extra_info}

Here are the individual segment reviews:
{segments_text}

Based on ALL segment reviews, provide a comprehensive final assessment.

Respond with ONLY valid JSON in this exact format (no markdown, no extra text):
{{
  "overall_score": <number 0-100>,
  "dimensions": [
    {{"name": "Argument Strength", "score": <number>, "feedback": "<1-2 sentences>"}},
    {{"name": "Evidence & Examples", "score": <number>, "feedback": "<1-2 sentences>"}},
    {{"name": "Logical Coherence", "score": <number>, "feedback": "<1-2 sentences>"}},
    {{"name": "Rebuttal & Counter-arguments", "score": <number>, "feedback": "<1-2 sentences>"}},
    {{"name": "Clarity & Delivery", "score": <number>, "feedback": "<1-2 sentences>"}},
    {{"name": "Persuasiveness", "score": <number>, "feedback": "<1-2 sentences>"}}
  ],
  "overall_assessment": "<3-4 sentence holistic assessment>",
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
  "improvements": ["<improvement 1>", "<improvement 2>", "<improvement 3>"],
  "recommendations": ["<actionable recommendation 1>", "<actionable recommendation 2>", "<actionable recommendation 3>"]
}}"""

    try:
        client = _get_client()
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        text = response.text.strip()
        if text.startswith("```"):
            text = text.split("\n", 1)[1] if "\n" in text else text[3:]
            if text.endswith("```"):
                text = text[:-3]
            text = text.strip()

        data = json.loads(text)

        return FinalSummaryResponse(
            overall_score=data.get("overall_score", 50),
            dimensions=[
                DimensionScore(
                    name=d.get("name", DIMENSION_NAMES[i] if i < len(DIMENSION_NAMES) else f"Dim {i}"),
                    score=d.get("score", 50),
                    feedback=d.get("feedback", ""),
                )
                for i, d in enumerate(data.get("dimensions", []))
            ],
            overall_assessment=data.get("overall_assessment", ""),
            strengths=data.get("strengths", []),
            improvements=data.get("improvements", []),
            recommendations=data.get("recommendations", []),
        )

    except json.JSONDecodeError as exc:
        logger.error("Gemini returned invalid JSON for summary: %s", exc)
        raise HTTPException(status_code=502, detail="AI returned invalid JSON")
    except Exception as exc:
        logger.error("Summary review error: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))
