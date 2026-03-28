import os
import time
from pathlib import Path

from fastapi import HTTPException
from hume import HumeClient
from hume.expression_measurement.batch.types import Models, Prosody

from app.schemas.hume import TranscriptSegment

# ---------------------------------------------------------------------------
# Allowed media types
# ---------------------------------------------------------------------------

ALLOWED_AUDIO_TYPES = {
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/wave",
    "audio/x-wav",
    "audio/ogg",
    "audio/webm",
    "audio/mp4",
    "audio/aac",
    "audio/flac",
}

ALLOWED_VIDEO_TYPES = {
    "video/mp4",
    "video/webm",
    "video/ogg",
    "video/quicktime",
    "video/x-msvideo",
    "video/mpeg",
}

VALID_GRANULARITIES = {"word", "utterance", "sentence"}

# ---------------------------------------------------------------------------
# Client factory
# ---------------------------------------------------------------------------


def get_hume_client() -> HumeClient:
    """Return an authenticated HumeClient, raising HTTP 500 if the key is missing."""
    api_key = os.getenv("HUME_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=500,
            detail="HUME_API_KEY environment variable is not set.",
        )
    return HumeClient(api_key=api_key)


# ---------------------------------------------------------------------------
# Polling helper
# ---------------------------------------------------------------------------


def poll_until_complete(
    client: HumeClient,
    job_id: str,
    poll_interval: float = 3.0,
    timeout: float = 300.0,
) -> str:
    """
    Synchronously poll the Hume batch job until it reaches COMPLETED or FAILED.
    Returns the final status string: 'COMPLETED', 'FAILED', or 'TIMEOUT'.
    """
    elapsed = 0.0
    while elapsed < timeout:
        job_details = client.expression_measurement.batch.get_job_details(id=job_id)
        status = job_details.state.status

        if status in ("COMPLETED", "FAILED"):
            return status

        time.sleep(poll_interval)
        elapsed += poll_interval

    return "TIMEOUT"


# ---------------------------------------------------------------------------
# Transcript extraction
# ---------------------------------------------------------------------------


def extract_transcript(predictions) -> tuple[list[TranscriptSegment], str]:
    """
    Walk the Hume prediction tree and pull out prosody (speech) segments with
    transcribed text and top-3 emotion scores.

    Returns a tuple of (segments, full_transcript).
    """
    segments: list[TranscriptSegment] = []

    for result in predictions:
        if not result.results or not result.results.predictions:
            continue

        for file_prediction in result.results.predictions:
            prosody_model = file_prediction.models.prosody
            if not prosody_model or not prosody_model.grouped_predictions:
                continue

            for group in prosody_model.grouped_predictions:
                for prediction in group.predictions:
                    text = prediction.text or ""
                    if not text.strip():
                        continue

                    top_emotions = [
                        {"name": e.name, "score": round(e.score, 4)}
                        for e in sorted(
                            prediction.emotions,
                            key=lambda e: e.score,
                            reverse=True,
                        )[:3]
                    ]

                    # time is a TimeInterval with begin/end in milliseconds
                    time_interval = getattr(prediction, "time", None)
                    if time_interval is not None:
                        begin_ms = getattr(time_interval, "begin", None)
                        end_ms = getattr(time_interval, "end", None)
                        start_sec = begin_ms / 1000.0 if begin_ms is not None else None
                        end_sec = end_ms / 1000.0 if end_ms is not None else None
                    else:
                        start_sec = None
                        end_sec = None

                    segments.append(
                        TranscriptSegment(
                            text=text,
                            start_time=start_sec,
                            end_time=end_sec,
                            top_emotions=top_emotions,
                        )
                    )

    full_transcript = " ".join(seg.text for seg in segments).strip()
    return segments, full_transcript
