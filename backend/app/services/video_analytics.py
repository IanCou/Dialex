import os
import json
import logging
from app.models.debate import FeedbackItem, TranscriptChunk
from app.core.config import settings
from app.db import debates_collection
from google import genai

logger = logging.getLogger(__name__)


def run_video_analytics(debate_id: str):
    """
    Background task to process debate transcript chunks and generate AI feedback.
    Uses pymongo debates_collection directly.
    """
    if debates_collection is None:
        logger.error("MongoDB not available for video analytics")
        return

    debate = debates_collection.find_one({"_id": debate_id})
    if not debate:
        logger.error(f"Debate {debate_id} not found for analytics")
        return

    video_url = debate.get("video_url")
    if not video_url or not os.path.exists(video_url):
        logger.error(f"Video file not found or URL missing for debate {debate_id}")
        debates_collection.update_one(
            {"_id": debate_id},
            {"$set": {"analytics_status": "error"}},
        )
        return

    raw_chunks = debate.get("transcript_chunks", [])
    if not raw_chunks:
        logger.warning(f"No transcript chunks for debate {debate_id} — completing without feedback")
        debates_collection.update_one(
            {"_id": debate_id},
            {"$set": {"analytics_status": "complete"}},
        )
        return

    debates_collection.update_one(
        {"_id": debate_id},
        {"$set": {"analytics_status": "processing"}},
    )

    try:
        client = genai.Client(api_key=settings.GEMINI_API_KEY)
        feedback_items = []

        for chunk in raw_chunks:
            text = chunk.get("text", "").strip()
            if not text:
                continue

            start_ms = chunk.get("start_ms", 0)
            end_ms = chunk.get("end_ms", 0)

            prompt = f"""You are analyzing a segment of a competitive debate. Return ONLY valid JSON — no markdown, no preamble.

Transcript ({start_ms}ms - {end_ms}ms):
\"\"\"{text}\"\"\"

Respond with a JSON object:
{{
  "timestamp_ms": {start_ms},
  "category": "one of ['argument_quality', 'body_language', 'logical_fallacy', 'missed_rebuttal']",
  "severity": "one of ['info', 'warning', 'critical']",
  "note": "one concise sentence of actionable feedback",
  "transcript_ref": "direct quote from transcript that triggered this feedback"
}}

If this segment has no notable feedback, return null."""

            try:
                response = client.models.generate_content(
                    model="gemini-2.5-flash",
                    contents=prompt,
                )
                raw = response.text.strip()

                # Cleanup markdown fences if Gemini includes them
                if raw.startswith("```json"):
                    raw = raw[7:-3].strip()
                elif raw.startswith("```"):
                    raw = raw[3:-3].strip()

                if raw.lower() == "null":
                    continue

                data = json.loads(raw)
                feedback = FeedbackItem(**data)
                feedback_items.append(feedback.model_dump())
            except Exception as e:
                logger.error(f"Gemini analysis failed for chunk {start_ms}ms: {e}")
                continue

        debates_collection.update_one(
            {"_id": debate_id},
            {"$set": {
                "feedback_items": feedback_items,
                "analytics_status": "complete",
            }},
        )

    except Exception as e:
        logger.error(f"Analytics pipeline failed for debate {debate_id}: {e}")
        debates_collection.update_one(
            {"_id": debate_id},
            {"$set": {"analytics_status": "error"}},
        )
