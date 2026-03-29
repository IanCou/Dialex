import json
import traceback
import logging
import os
import shutil
from typing import List, Optional, Literal
from datetime import datetime

from fastapi import APIRouter, HTTPException, UploadFile, File, Form, BackgroundTasks, Request
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from google import genai
from google.genai import types

from app.core.config import settings
from app.models.debate import Debate, FeedbackItem
from app.services.video_analytics import run_video_analytics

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


class GenerateSpeechRequest(BaseModel):
    transcript: List[TranscriptEntry]
    topic: str
    user_side: str  # "for" | "against"
    round_name: str  # "opening" | "rebuttal" | "closing"
    difficulty: str  # "easy" | "medium" | "hard" | "expert"
    research_context: Optional[str] = None  # pre-debate research notes


class GenerateSpeechResponse(BaseModel):
    text: str


class ResearchRequest(BaseModel):
    topic: str
    user_side: str  # "for" | "against"


class ResearchSource(BaseModel):
    title: str
    url: str


class ResearchResponse(BaseModel):
    research_notes: str
    sources: List[ResearchSource]


class AnalyticsResponse(BaseModel):
    status: Literal["pending", "processing", "complete", "error"]
    feedback_items: List[FeedbackItem]
    video_url: Optional[str] = None


class SummarizeRequest(BaseModel):
    transcript: List[TranscriptEntry]
    topic: str
    user_side: str
    difficulty: Optional[str] = None
    duration_seconds: Optional[int] = None
    wpm: Optional[int] = None


class SummarizeResponse(BaseModel):
    overall_assessment: str
    strengths: List[str]
    improvements: List[str]
    score: int


# ── Helpers ──────────────────────────────────────────────────────────────────

def _get_client():
    if not settings.GEMINI_API_KEY:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")
    # genai Client initialization updated for latest SDK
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
            model="gemini-2.5-flash", # Updated to stable flash model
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


DIFFICULTY_INSTRUCTIONS = {
    "easy": "Use simple vocabulary and straightforward arguments. Keep sentences short. Make 1-2 basic points. Speak at a beginner level.",
    "medium": "Use moderate vocabulary and solid arguments with some evidence. Make 2-3 well-structured points.",
    "hard": "Use sophisticated vocabulary, cite specific examples and studies, employ rhetorical techniques. Make 3-4 strong points with counter-arguments.",
    "expert": "Use advanced rhetoric, reference specific experts/studies/data, employ complex argumentation strategies like reductio ad absurdum. Challenge the opponent's framework directly. Championship-level debate.",
}

ROUND_INSTRUCTIONS = {
    "opening": "Deliver an opening statement establishing your position. Present your core thesis and preview your main arguments. 2-3 paragraphs.",
    "rebuttal": "Directly address and counter the opponent's arguments from the transcript. Point out weaknesses in their reasoning and reinforce your position with new evidence. 2-3 paragraphs.",
    "closing": "Deliver a powerful closing statement. Summarize why your side has won the debate, highlight unanswered points, and end with a compelling final thought. 1-2 paragraphs.",
}


@router.post("/generate-speech", response_model=GenerateSpeechResponse)
async def generate_ai_speech(req: GenerateSpeechRequest):
    """
    Generates AI opponent debate speech text using Gemini.
    """
    client = _get_client()
    transcript_text = _format_transcript(req.transcript)
    ai_side = "AGAINST" if req.user_side == "for" else "FOR"
    difficulty_instr = DIFFICULTY_INSTRUCTIONS.get(req.difficulty, DIFFICULTY_INSTRUCTIONS["medium"])
    round_instr = ROUND_INSTRUCTIONS.get(req.round_name, ROUND_INSTRUCTIONS["opening"])

    research_block = ""
    if req.research_context:
        research_block = f"""
Research briefing (use this to cite real data, statistics, and sources in your speech):
{req.research_context}

"""

    prompt = f"""You are a debate opponent in a formal parliamentary debate.

Topic: "{req.topic}"
You are arguing **{ai_side}** the motion.
This is the **{req.round_name}** round.

Difficulty level: {req.difficulty}
{difficulty_instr}

{round_instr}
{research_block}
Transcript so far:
{transcript_text}

Now deliver your {req.round_name} speech. Write ONLY the speech text — no stage directions, no labels, no quotation marks. Speak naturally as if you are actually debating."""

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        text = response.text.strip()
        # Strip any markdown fences or quotes
        if text.startswith("```"):
            text = text.split("\n", 1)[1]
            if text.endswith("```"):
                text = text[: text.rfind("```")]
            text = text.strip()
        if text.startswith('"') and text.endswith('"'):
            text = text[1:-1]
        return GenerateSpeechResponse(text=text)
    except Exception as exc:
        logger.error("Gemini speech generation error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/research", response_model=ResearchResponse)
async def research_topic(req: ResearchRequest):
    """
    Uses Gemini with Google Search grounding to research a debate topic
    before the debate begins. Returns structured research notes and sources.
    """
    client = _get_client()
    ai_side = "AGAINST" if req.user_side == "for" else "FOR"

    prompt = f"""You are preparing for a formal parliamentary debate.
Topic: "{req.topic}"
You will be arguing **{ai_side}** the motion.

Research this topic thoroughly. Provide:
1. 5-8 key arguments for your side with supporting evidence
2. Relevant statistics and data points (with specifics — numbers, dates, studies)
3. Notable expert opinions or institutional positions
4. Recent developments or events relevant to this topic
5. 2-3 potential counter-arguments the opponent may raise and how to rebut them

Format as a structured briefing document the debater can reference during the debate."""

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                tools=[types.Tool(google_search=types.GoogleSearch())],
            ),
        )

        research_notes = response.text.strip()

        # Extract sources from grounding metadata
        sources = []
        candidate = response.candidates[0] if response.candidates else None
        if candidate and candidate.grounding_metadata:
            chunks = candidate.grounding_metadata.grounding_chunks or []
            for chunk in chunks:
                if chunk.web:
                    sources.append(ResearchSource(
                        title=chunk.web.title or "",
                        url=chunk.web.uri or "",
                    ))

        return ResearchResponse(research_notes=research_notes, sources=sources)
    except Exception as exc:
        logger.error("Gemini research error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/summarize", response_model=SummarizeResponse)
async def summarize_debate(req: SummarizeRequest):
    """
    Generates a Gemini-powered post-debate summary with strengths,
    improvements, and an overall score.
    """
    client = _get_client()
    transcript_text = _format_transcript(req.transcript)

    prompt = f"""You are an expert debate coach providing a post-debate assessment.

Topic: "{req.topic}"
The user argued **{req.user_side.upper()}** the motion.
{f'Difficulty level: {req.difficulty}' if req.difficulty else ''}
{f'Debate duration: {req.duration_seconds} seconds' if req.duration_seconds else ''}
{f'Speaking pace: {req.wpm} words per minute' if req.wpm else ''}

Full transcript:
{transcript_text}

Provide a JSON assessment with:
- "overall_assessment": 2-3 sentence summary of performance
- "strengths": array of 2-3 specific things done well (one sentence each)
- "improvements": array of 2-3 actionable improvements (one sentence each)
- "score": integer 0-100 overall debate score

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
        return SummarizeResponse(**data)
    except json.JSONDecodeError:
        logger.error("Gemini returned non-JSON for summary: %s", response.text[:200])
        return SummarizeResponse(
            overall_assessment="Unable to generate assessment.",
            strengths=[],
            improvements=[],
            score=50,
        )
    except Exception as exc:
        logger.error("Gemini summarize error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/{debate_id}/upload-recording")
async def upload_recording(
    debate_id: str,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    transcript_json: Optional[str] = Form(None),
):
    """
    Receives WebM recording, saves to disk, and triggers AI analytics background task.
    Optionally accepts transcript_json to hydrate transcript_chunks for analytics.
    """
    debate = await Debate.get(debate_id)
    if not debate:
        debate = Debate(id=debate_id, user_id="anonymous", topic="Unknown", user_side="for")
        await debate.insert()

    # Hydrate transcript_chunks from frontend if provided
    if transcript_json:
        try:
            entries = json.loads(transcript_json)
            from app.models.debate import TranscriptChunk
            # Subtract 1.5 seconds from timestamps to account for
            # transcription delay (speech happens before the server
            # receives the final transcript result).
            TRANSCRIPTION_DELAY_MS = 1500
            chunks = []
            for entry in entries:
                ts_ms = max(0, int(entry.get("timestamp", 0)) * 1000 - TRANSCRIPTION_DELAY_MS)
                chunks.append(TranscriptChunk(
                    start_ms=ts_ms,
                    end_ms=ts_ms + 10000,
                    text=entry.get("text", ""),
                ))
            debate.transcript_chunks = chunks
        except Exception as e:
            logger.warning(f"Failed to parse transcript_json: {e}")

    # Create recordings directory
    recordings_dir = settings.VIDEO_STORAGE_PATH
    os.makedirs(recordings_dir, exist_ok=True)

    file_path = os.path.join(recordings_dir, f"{debate_id}.webm")

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    debate.video_url = file_path
    debate.analytics_status = "processing"
    await debate.save()

    background_tasks.add_task(run_video_analytics, debate_id)

    return {"video_url": f"/api/debate/{debate_id}/video", "status": "processing"}


@router.get("/{debate_id}/video")
async def serve_video(debate_id: str, request: Request):
    """
    Serves the recorded debate video file with HTTP Range support
    for proper seeking, duration detection, and audio playback.
    """
    video_storage = settings.VIDEO_STORAGE_PATH
    file_path = os.path.join(video_storage, f"{debate_id}.webm")

    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Video not found")

    file_size = os.path.getsize(file_path)
    range_header = request.headers.get("range")

    if range_header:
        # Parse Range header: "bytes=start-end"
        range_spec = range_header.replace("bytes=", "")
        parts = range_spec.split("-")
        start = int(parts[0]) if parts[0] else 0
        end = int(parts[1]) if parts[1] else file_size - 1
        end = min(end, file_size - 1)
        content_length = end - start + 1

        def iter_file():
            with open(file_path, "rb") as f:
                f.seek(start)
                remaining = content_length
                while remaining > 0:
                    chunk_size = min(8192, remaining)
                    data = f.read(chunk_size)
                    if not data:
                        break
                    remaining -= len(data)
                    yield data

        return StreamingResponse(
            iter_file(),
            status_code=206,
            media_type="video/webm",
            headers={
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(content_length),
            },
        )

    # No Range header — return full file
    return FileResponse(
        file_path,
        media_type="video/webm",
        filename=f"{debate_id}.webm",
        headers={"Accept-Ranges": "bytes", "Content-Length": str(file_size)},
    )


@router.get("/{debate_id}/analytics", response_model=AnalyticsResponse)
async def get_analytics(debate_id: str):
    """
    Returns the current status and results of the video analytics.
    """
    debate = await Debate.get(debate_id)
    if not debate:
        raise HTTPException(status_code=404, detail="Debate not found")

    return AnalyticsResponse(
        status=debate.analytics_status,
        feedback_items=debate.feedback_items,
        video_url=f"/api/debate/{debate_id}/video" if debate.video_url else None
    )
