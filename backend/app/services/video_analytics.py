import os
import json
import logging
from app.models.debate import Debate, FeedbackItem
from app.core.config import settings
from google import genai

logger = logging.getLogger(__name__)

async def run_video_analytics(debate_id: str):
    """
    Background task to process debate video and generate AI feedback.
    Uses the transcript chunks attached to the Debate document.
    If no transcript chunks are available, marks complete with no feedback.
    """
    debate = await Debate.get(debate_id)
    if not debate:
        logger.error(f"Debate {debate_id} not found for analytics")
        return

    if not debate.video_url or not os.path.exists(debate.video_url):
        logger.error(f"Video file not found or URL missing for debate {debate_id}")
        debate.analytics_status = "error"
        await debate.save()
        return

    if not debate.transcript_chunks:
        logger.warning(f"No transcript chunks for debate {debate_id} — completing without feedback")
        debate.analytics_status = "complete"
        await debate.save()
        return

    debate.analytics_status = "processing"
    await debate.save()

    try:
        client = genai.Client(api_key=settings.GEMINI_API_KEY)

        for chunk in debate.transcript_chunks:
            if not chunk.text.strip():
                continue

            prompt = f"""You are analyzing a segment of a competitive debate. Return ONLY valid JSON — no markdown, no preamble.

Transcript ({chunk.start_ms}ms - {chunk.end_ms}ms):
\"\"\"{chunk.text}\"\"\"

Respond with a JSON object:
{{
  "timestamp_ms": {chunk.start_ms},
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
                debate.feedback_items.append(feedback)
            except Exception as e:
                logger.error(f"Gemini analysis failed for chunk {chunk.start_ms}ms: {e}")
                continue

        debate.analytics_status = "complete"
        await debate.save()

    except Exception as e:
        logger.error(f"Analytics pipeline failed for debate {debate_id}: {e}")
        debate.analytics_status = "error"
        await debate.save()
