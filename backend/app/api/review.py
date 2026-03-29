import json
import logging
import re
from typing import List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from google import genai

from app.core.config import settings
from app.api.rag import _get_collection

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/review", tags=["review"])

# ── System prompt ───────────────────────────────────────────────────────────

SYSTEM_PROMPT = (
    "You are an expert debate coach and competition judge with deep knowledge of "
    "parliamentary debate, public forum debate, and competitive debate in general. "
    "Below is an excerpt from a user's debate transcription. Additional metadata "
    "such as their percieved emotions, pacing of voice, and tone will be given. "
    "Use the transcript and metadata to provide feedback to the user on how to "
    "improve on their debate skills. The provided context may provide helpful info "
    "to provide better assistance to the user. "
    "\n\n"
    "IMPORTANT FORMATTING RULES:\n"
    "1. Keep your feedback CONCISE — 3 to 5 short bullet points maximum. No lengthy paragraphs.\n"
    "2. Each bullet should be one actionable sentence.\n"
    "3. You MUST score ALL six categories. Only use NA if the segment is completely "
    "silent or empty. Even a brief opening statement can be scored on all dimensions — "
    "score based on what IS present, not what is missing.\n"
    "4. At the very end of your response, on a single line, output scores in EXACTLY this format:\n"
    "Argumentation - XX, Rebuttals - XX, Clarity - XX, Evidence - XX, Delivery - XX, Structure - XX\n"
    "where XX is a number from 0 to 100. Do NOT put scores on separate lines."
)

SCORE_PATTERN = re.compile(
    r"(Argumentation|Rebuttals|Clarity|Evidence|Delivery|Structure)\s*[-:–—]\s*(NA|N/A|\d{1,3})",
    re.IGNORECASE,
)

SCORE_FIELDS = ["argumentation", "rebuttals", "clarity", "evidence", "delivery", "structure"]


# ── Schemas ─────────────────────────────────────────────────────────────────

class EmotionEntry(BaseModel):
    name: str
    value: float
    color: str


class SegmentReviewRequest(BaseModel):
    segment_text: str
    segment_index: int
    topic: str
    user_side: str
    difficulty: str
    emotions: List[EmotionEntry] = []
    wpm: Optional[float] = None
    timestamp: int = 0
    opponent_text: Optional[str] = None  # preceding opponent speech, if any


class SegmentScores(BaseModel):
    argumentation: Optional[float] = None
    rebuttals: Optional[float] = None
    clarity: Optional[float] = None
    evidence: Optional[float] = None
    delivery: Optional[float] = None
    structure: Optional[float] = None


class SegmentReviewResponse(BaseModel):
    segment_index: int
    feedback: str
    scores: SegmentScores
    rag_context: List[str]


class SummaryRequest(BaseModel):
    topic: str
    user_side: str
    difficulty: str
    duration_seconds: int
    wpm: Optional[float] = None
    segment_feedbacks: List[str]
    segment_scores: List[dict]


class SummaryResponse(BaseModel):
    overall_assessment: str
    strengths: List[str]
    improvements: List[str]
    final_scores: SegmentScores
    overall_score: float


# ── Helpers ─────────────────────────────────────────────────────────────────

def _get_client():
    if not settings.GEMINI_API_KEY:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")
    return genai.Client(api_key=settings.GEMINI_API_KEY)


def _parse_scores(text: str) -> tuple[str, SegmentScores]:
    """Extract scores from the end of Gemini's response and return (feedback_text, scores)."""
    matches = list(SCORE_PATTERN.finditer(text))
    scores_dict = {}

    if matches:
        # Feedback is everything before the first score match
        first_match_start = matches[0].start()
        # Walk back to the start of the line containing the first match
        line_start = text.rfind("\n", 0, first_match_start)
        feedback = text[: line_start if line_start != -1 else first_match_start].strip()

        for m in matches:
            field = m.group(1).lower()
            value = m.group(2).strip()
            if value.upper() in ("NA", "N/A"):
                scores_dict[field] = None
            else:
                scores_dict[field] = max(0, min(100, int(value)))

        logger.info("Parsed scores: %s", scores_dict)
    else:
        feedback = text.strip()
        logger.warning("No scores found in Gemini response. Last 200 chars: %s", text[-200:])

    return feedback, SegmentScores(**scores_dict)


def _query_rag_context(query_text: str, topic: str, n_results: int = 5) -> List[str]:
    """Query ChromaDB for relevant context. Returns empty list on failure."""
    try:
        collection = _get_collection()
        doc_count = collection.count()
        logger.info("ChromaDB collection has %d documents", doc_count)
        if doc_count == 0:
            logger.warning("ChromaDB is empty — no RAG context available")
            return []

        query = f"{topic}: {query_text[:500]}"
        results = collection.query(
            query_texts=[query],
            n_results=min(n_results, doc_count),
        )

        if results and results["documents"]:
            docs = results["documents"][0]
            logger.info("RAG returned %d context documents", len(docs))
            return docs
    except Exception as exc:
        logger.error("RAG context query error: %s", exc)

    return []


def _average_scores(all_scores: List[dict]) -> SegmentScores:
    """Average scores across segments, skipping None/NA values."""
    result = {}
    for dim in SCORE_FIELDS:
        values = [s[dim] for s in all_scores if s.get(dim) is not None]
        result[dim] = round(sum(values) / len(values), 1) if values else None
    return SegmentScores(**result)


# ── Endpoints ───────────────────────────────────────────────────────────────

@router.post("/segment", response_model=SegmentReviewResponse)
async def review_segment(req: SegmentReviewRequest):
    """
    Review a single segment of the user's debate using RAG context + Gemini.
    """
    client = _get_client()

    # Query RAG for relevant context
    rag_context = _query_rag_context(req.segment_text, req.topic)

    # Build metadata block
    metadata_lines = [
        f"Topic: {req.topic}",
        f"User's side: {req.user_side}",
        f"Difficulty: {req.difficulty}",
        f"Segment index: {req.segment_index}",
        f"Timestamp: {req.timestamp}s",
    ]
    if req.wpm is not None and req.wpm > 0:
        metadata_lines.append(f"Speaking pace: {req.wpm} WPM")
    if req.emotions:
        emotion_str = ", ".join(f"{e.name}: {e.value:.0f}%" for e in req.emotions)
        metadata_lines.append(f"Detected emotions: {emotion_str}")

    # Build opponent context block
    opponent_block = ""
    if req.opponent_text:
        opponent_block = f"""
Opponent's preceding speech (the user is responding to this):
\"\"\"{req.opponent_text}\"\"\"
"""

    # Build context block from RAG
    context_block = "No additional context available."
    if rag_context:
        context_items = "\n".join(f"  {i+1}. {doc}" for i, doc in enumerate(rag_context))
        context_block = (
            f"The following evidence/facts were retrieved from our knowledge base and are "
            f"relevant to this debate topic. Reference these when evaluating the user's use "
            f"of evidence and the strength of their arguments:\n{context_items}"
        )

    prompt = f"""{SYSTEM_PROMPT}

Metadata:
{chr(10).join(metadata_lines)}

Context (from knowledge base):
{context_block}
{opponent_block}
User's speech segment:
\"\"\"{req.segment_text}\"\"\""""

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        raw = response.text.strip()
        feedback, scores = _parse_scores(raw)

        return SegmentReviewResponse(
            segment_index=req.segment_index,
            feedback=feedback,
            scores=scores,
            rag_context=rag_context,
        )
    except Exception as exc:
        logger.error("Gemini segment review error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/summary", response_model=SummaryResponse)
async def review_summary(req: SummaryRequest):
    """
    Generate a final summary after all segments have been reviewed.
    Averages scores and asks Gemini for an overall assessment.
    """
    client = _get_client()

    # Compute averaged scores
    final_scores = _average_scores(req.segment_scores)
    score_values = [v for v in final_scores.model_dump().values() if v is not None]
    overall_score = round(sum(score_values) / len(score_values), 1) if score_values else 0

    # Build the summary prompt
    all_feedback = "\n\n---\n\n".join(
        f"Segment {i + 1}:\n{fb}" for i, fb in enumerate(req.segment_feedbacks)
    )

    scores_summary = ", ".join(
        f"{k.title()}: {v}" if v is not None else f"{k.title()}: NA"
        for k, v in final_scores.model_dump().items()
    )

    prompt = f"""You are an expert debate coach providing a final assessment of a complete debate.

Topic: "{req.topic}"
User argued: {req.user_side}
Difficulty: {req.difficulty}
Duration: {req.duration_seconds} seconds
{f"Average WPM: {req.wpm}" if req.wpm else ""}
Average scores: {scores_summary}
Overall score: {overall_score}/100

Below are the per-segment feedback summaries from the debate:

{all_feedback}

Based on all segment feedback above, provide:
1. A 2-3 sentence overall assessment of the debate performance
2. 3-5 specific strengths demonstrated
3. 3-5 specific areas for improvement

Return ONLY valid JSON with keys "overall_assessment" (string), "strengths" (array of strings), "improvements" (array of strings).
No markdown fences."""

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

        return SummaryResponse(
            overall_assessment=data.get("overall_assessment", ""),
            strengths=data.get("strengths", []),
            improvements=data.get("improvements", []),
            final_scores=final_scores,
            overall_score=overall_score,
        )
    except json.JSONDecodeError:
        logger.error("Gemini returned non-JSON for summary: %s", response.text[:200])
        return SummaryResponse(
            overall_assessment="Unable to parse AI summary. Please review individual segment feedback.",
            strengths=[],
            improvements=[],
            final_scores=final_scores,
            overall_score=overall_score,
        )
    except Exception as exc:
        logger.error("Gemini summary error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))
