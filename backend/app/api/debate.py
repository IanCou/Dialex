import json
import logging
import os
import shutil
from typing import List, Literal, Optional

import httpx
from fastapi import APIRouter, HTTPException, UploadFile, File, Form, BackgroundTasks, Request
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from google import genai

from app.core.config import settings
from app.db import debates_collection
from app.models.debate import FeedbackItem, TranscriptChunk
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


class GenerateSpeechResponse(BaseModel):
    text: str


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
    wpm: Optional[float] = None
    force_provider: Optional[str] = None  # "gemini" | "k2" — if set, use only this provider


class SummarizeResponse(BaseModel):
    overall_assessment: str
    strengths: List[str]
    improvements: List[str]
    score: int
    logical_fallacies: Optional[List[str]] = None
    reasoning_breakdown: Optional[str] = None
    source: str = "gemini"  # "gemini" | "k2"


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


def _strip_json_fences(raw: str) -> str:
    """Extract JSON from a response that may contain thinking text, fences, or tags."""
    import re
    raw = raw.strip()
    # Strip K2 Think V2 reasoning tags if present
    raw = re.sub(r'<think>.*?</think>', '', raw, flags=re.DOTALL).strip()
    # Strip markdown code fences
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1]
        if raw.endswith("```"):
            raw = raw[: raw.rfind("```")]
        raw = raw.strip()
    # Find the first { and extract the balanced JSON object
    start = raw.find('{')
    if start == -1:
        return raw
    # Walk through to find the matching closing brace
    depth = 0
    in_string = False
    escape = False
    for i in range(start, len(raw)):
        c = raw[i]
        if escape:
            escape = False
            continue
        if c == '\\' and in_string:
            escape = True
            continue
        if c == '"' and not escape:
            in_string = not in_string
            continue
        if in_string:
            continue
        if c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return raw[start:i+1]
    # Fallback: return from first { onwards
    return raw[start:]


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
        raw = _strip_json_fences(response.text)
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
        raw = _strip_json_fences(response.text)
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
    "rebuttal": "You MUST directly reference and quote specific claims your opponent made in the transcript. For each point you counter, state what they said first, then explain why it is wrong. Do not make generic arguments — everything must be a response to something they actually said. 2-3 paragraphs.",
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

    prompt = f"""You are a debate opponent in a formal parliamentary debate.

Topic: "{req.topic}"
You are arguing **{ai_side}** the motion.
This is the **{req.round_name}** round.

Difficulty level: {req.difficulty}
{difficulty_instr}

{round_instr}

Transcript so far:
{transcript_text}

Now deliver your {req.round_name} speech. Write ONLY the speech text — no stage directions, no labels, no quotation marks. Speak naturally as if you are actually debating.

IMPORTANT STYLE RULES:
- Do NOT use formal debate pleasantries like "esteemed adjudicators", "worthy opposition", "ladies and gentlemen", "honourable members", "Mr./Madam Speaker", or similar.
- Get straight to the point. Start with your argument, not with greetings or formalities.
- Use a direct, conversational debate style.
- Use gender-neutral language throughout. Do not use "he", "she", "his", "her", "Mr.", "Mrs.", "Ms.", "gentleman", "lady" etc. Use "they/them/their" or refer to people by role (e.g. "my opponent", "the speaker")."""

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


# ── Post-Debate Summary (K2 Think V2 / Gemini fallback) ─────────────────────

SUMMARIZE_PROMPT_TEMPLATE = """You are a Master Debate Adjudicator. Analyze the following debate transcript.
You must output JSON with these keys:
1. "overall_assessment": A 2-3 sentence personalized assessment of the human debater's performance.
2. "strengths": An array of 2-3 specific things the human did well.
3. "improvements": An array of 2-3 areas for improvement.
4. "score": An integer out of 100 based on the human's performance.
5. "logical_fallacies": A list of string descriptions identifying exactly where the human used logical fallacies (e.g., ad hominem, strawman, appeal to authority). If none found, use an empty array.
6. "reasoning_breakdown": A step-by-step logical deduction of why the human won or lost the debate, written as a single multi-sentence string.

Topic: "{topic}"
The user argued **{user_side}** the motion.

Transcript:
{transcript}

Return ONLY valid JSON, no markdown fences."""


@router.post("/summarize", response_model=SummarizeResponse)
async def summarize_debate(req: SummarizeRequest):
    """
    Post-debate summary powered by K2 Think V2 (MBZUAI IFM).
    Falls back to Gemini if K2 is not configured.
    """
    transcript_text = _format_transcript(req.transcript)
    prompt = SUMMARIZE_PROMPT_TEMPLATE.format(
        topic=req.topic,
        user_side=req.user_side.upper(),
        transcript=transcript_text,
    )

    # Try K2 Think V2 first (unless forced to gemini)
    if settings.K2_API_KEY and req.force_provider != "gemini":
        try:
            headers = {
                "Authorization": f"Bearer {settings.K2_API_KEY}",
                "Content-Type": "application/json",
            }
            payload = {
                "model": "MBZUAI-IFM/K2-Think-v2",
                "messages": [{"role": "user", "content": prompt}],
            }
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    settings.K2_API_URL, headers=headers, json=payload
                )
                response.raise_for_status()
                raw_content = response.json()["choices"][0]["message"]["content"]
                logger.info("K2 raw response (first 300 chars): %s", raw_content[:300])
                raw_content = _strip_json_fences(raw_content)
                data = json.loads(raw_content)
                return SummarizeResponse(
                    overall_assessment=data.get("overall_assessment", ""),
                    strengths=data.get("strengths", []),
                    improvements=data.get("improvements", []),
                    score=data.get("score", 50),
                    logical_fallacies=data.get("logical_fallacies", []),
                    reasoning_breakdown=data.get("reasoning_breakdown"),
                    source="k2",
                )
        except Exception as exc:
            logger.warning("K2 Think V2 failed, falling back to Gemini: %s", exc)
            if req.force_provider == "k2":
                raise HTTPException(status_code=502, detail=f"K2 failed: {exc}")

    # Fallback: Gemini (or forced gemini)
    try:
        gemini_client = _get_client()
        response = gemini_client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        raw = _strip_json_fences(response.text)
        data = json.loads(raw)
        return SummarizeResponse(
            overall_assessment=data.get("overall_assessment", ""),
            strengths=data.get("strengths", []),
            improvements=data.get("improvements", []),
            score=data.get("score", 50),
            logical_fallacies=data.get("logical_fallacies", []),
            reasoning_breakdown=data.get("reasoning_breakdown"),
            source="gemini",
        )
    except json.JSONDecodeError:
        logger.error("Summarize returned non-JSON: %s", response.text[:200])
        return SummarizeResponse(
            overall_assessment="Unable to generate summary.",
            strengths=[],
            improvements=[],
            score=50,
        )
    except Exception as exc:
        logger.error("Summarize error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))


# ── Argument Flow (K2 Think V2 / Gemini fallback) ───────────────────────────

class ArgumentFlowRequest(BaseModel):
    transcript: List[TranscriptEntry]
    topic: str
    user_side: str  # "for" | "against"


class FlowNode(BaseModel):
    speaker: str       # "user" | "ai"
    claim: str         # 1-sentence summary
    type: str          # "argument" | "rebuttal" | "counter" | "concession"


class FlowThread(BaseModel):
    topic_label: str   # short label for this argument thread
    nodes: List[FlowNode]


class ArgumentFlowResponse(BaseModel):
    threads: List[FlowThread]
    source: str = "k2"  # "k2" | "gemini"


ARGUMENT_FLOW_PROMPT = """You are an expert debate analyst. Analyze the following debate transcript and extract the ARGUMENT FLOW — the chain of arguments, rebuttals, and counter-rebuttals.

Topic: "{topic}"
The user argued **{user_side}** the motion.

Transcript:
{transcript}

Extract the argument threads. Each thread starts with an initial argument and tracks how the other side responded, and how those responses were countered.

Return ONLY valid JSON with this structure (no markdown fences):
{{
  "threads": [
    {{
      "topic_label": "<short 3-5 word label for this argument thread>",
      "nodes": [
        {{"speaker": "user"|"ai", "claim": "<1 sentence summary of the point>", "type": "argument"|"rebuttal"|"counter"|"concession"}}
      ]
    }}
  ]
}}

Rules:
- Each thread should have 2-6 nodes showing the back-and-forth
- "argument" = initial claim, "rebuttal" = direct response, "counter" = response to a rebuttal, "concession" = acknowledging the other side's point
- Extract 2-5 threads covering the major argument lines
- Keep claim summaries to one concise sentence
- Use gender-neutral language (they/them/their)
"""


@router.post("/argument-flow", response_model=ArgumentFlowResponse)
async def get_argument_flow(req: ArgumentFlowRequest):
    """
    Extract the argument flow structure from a debate transcript.
    Uses K2 Think V2 for deep reasoning, falls back to Gemini.
    """
    transcript_text = _format_transcript(req.transcript)
    prompt = ARGUMENT_FLOW_PROMPT.format(
        topic=req.topic,
        user_side=req.user_side.upper(),
        transcript=transcript_text,
    )

    # Try K2 Think V2 first
    if settings.K2_API_KEY:
        try:
            headers = {
                "Authorization": f"Bearer {settings.K2_API_KEY}",
                "Content-Type": "application/json",
            }
            payload = {
                "model": "MBZUAI-IFM/K2-Think-v2",
                "messages": [{"role": "user", "content": prompt}],
            }
            async with httpx.AsyncClient(timeout=90.0) as client:
                response = await client.post(
                    settings.K2_API_URL, headers=headers, json=payload
                )
                response.raise_for_status()
                raw_content = response.json()["choices"][0]["message"]["content"]
                logger.info("K2 argument-flow raw (first 300 chars): %s", raw_content[:300])
                raw_content = _strip_json_fences(raw_content)
                data = json.loads(raw_content)
                return ArgumentFlowResponse(
                    threads=[
                        FlowThread(
                            topic_label=t.get("topic_label", "Thread"),
                            nodes=[FlowNode(**n) for n in t.get("nodes", [])],
                        )
                        for t in data.get("threads", [])
                    ],
                    source="k2",
                )
        except Exception as exc:
            logger.warning("K2 argument-flow failed, falling back to Gemini: %s", exc)

    # Fallback: Gemini
    try:
        gemini_client = _get_client()
        response = gemini_client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        raw = _strip_json_fences(response.text)
        data = json.loads(raw)
        return ArgumentFlowResponse(
            threads=[
                FlowThread(
                    topic_label=t.get("topic_label", "Thread"),
                    nodes=[FlowNode(**n) for n in t.get("nodes", [])],
                )
                for t in data.get("threads", [])
            ],
            source="gemini",
        )
    except json.JSONDecodeError:
        logger.error("Argument flow returned non-JSON: %s", response.text[:200])
        return ArgumentFlowResponse(threads=[], source="gemini")
    except Exception as exc:
        logger.error("Argument flow error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))


# ── Video Analytics Endpoints ────────────────────────────────────────────────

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
    if debates_collection is None:
        raise HTTPException(status_code=503, detail="Database not available")

    debate = debates_collection.find_one({"_id": debate_id})
    update_fields: dict = {}

    # Hydrate transcript_chunks from frontend if provided
    if transcript_json:
        try:
            entries = json.loads(transcript_json)
            TRANSCRIPTION_DELAY_MS = 1500
            chunks = []
            for entry in entries:
                ts_ms = max(0, int(entry.get("timestamp", 0)) * 1000 - TRANSCRIPTION_DELAY_MS)
                chunks.append({
                    "start_ms": ts_ms,
                    "end_ms": ts_ms + 10000,
                    "text": entry.get("text", ""),
                })
            update_fields["transcript_chunks"] = chunks
        except Exception as e:
            logger.warning(f"Failed to parse transcript_json: {e}")

    # Create recordings directory
    recordings_dir = settings.VIDEO_STORAGE_PATH
    os.makedirs(recordings_dir, exist_ok=True)

    file_path = os.path.join(recordings_dir, f"{debate_id}.webm")

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    update_fields["video_url"] = file_path
    update_fields["analytics_status"] = "processing"

    if debate:
        debates_collection.update_one({"_id": debate_id}, {"$set": update_fields})
    else:
        debates_collection.insert_one({
            "_id": debate_id,
            "user_id": "anonymous",
            "topic": "Unknown",
            "user_side": "for",
            "feedback_items": [],
            **update_fields,
        })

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
    if debates_collection is None:
        raise HTTPException(status_code=503, detail="Database not available")

    debate = debates_collection.find_one({"_id": debate_id})
    if not debate:
        raise HTTPException(status_code=404, detail="Debate not found")

    feedback_items = [FeedbackItem(**item) for item in debate.get("feedback_items", [])]

    return AnalyticsResponse(
        status=debate.get("analytics_status", "pending"),
        feedback_items=feedback_items,
        video_url=f"/api/debate/{debate_id}/video" if debate.get("video_url") else None,
    )
