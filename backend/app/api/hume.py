import logging
import subprocess
import tempfile
import os
from typing import List

from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from pydantic import BaseModel

from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/hume", tags=["hume"])


class HumeAnalyzeResponse(BaseModel):
    wpm: float
    emotions: List[dict]


@router.post("/analyze", response_model=HumeAnalyzeResponse)
async def analyze_prosody(
    audio: UploadFile = File(...),
    word_count: int = Form(default=0),
    duration_seconds: float = Form(default=0.0),
):
    """
    Sends audio to Hume Expression Measurement streaming API for
    prosody analysis. Returns WPM and emotion scores.

    Audio is converted from webm to wav (ffmpeg) since Hume's streaming
    API needs a recognizable audio format.
    """
    if not settings.HUME_API_KEY:
        raise HTTPException(status_code=500, detail="HUME_API_KEY is not configured")

    audio_bytes = await audio.read()
    if len(audio_bytes) < 1000:
        raise HTTPException(status_code=400, detail="Audio too short for analysis")

    # Convert webm → wav using ffmpeg so Hume can recognize the format
    webm_path = None
    wav_path = None
    try:
        webm_fd, webm_path = tempfile.mkstemp(suffix=".webm")
        os.write(webm_fd, audio_bytes)
        os.close(webm_fd)

        wav_fd, wav_path = tempfile.mkstemp(suffix=".wav")
        os.close(wav_fd)

        try:
            proc = subprocess.run(
                ["ffmpeg", "-y", "-i", webm_path, "-ar", "16000", "-ac", "1", wav_path],
                capture_output=True,
                timeout=10,
            )
        except FileNotFoundError:
            logger.error("ffmpeg not found — install ffmpeg for Hume prosody analysis")
            raise HTTPException(status_code=501, detail="ffmpeg is not installed on the server")
        if proc.returncode != 0:
            logger.error("ffmpeg conversion failed: %s", proc.stderr.decode()[:300])
            raise HTTPException(status_code=400, detail="Audio conversion failed")

        emotions = await _stream_prosody(wav_path)
    finally:
        if webm_path and os.path.exists(webm_path):
            os.unlink(webm_path)
        if wav_path and os.path.exists(wav_path):
            os.unlink(wav_path)

    # Calculate WPM from frontend-provided word count and duration
    wpm = 0.0
    if duration_seconds > 0 and word_count > 0:
        wpm = (word_count / duration_seconds) * 60.0

    mapped = _map_emotions(emotions)
    return HumeAnalyzeResponse(wpm=round(wpm, 1), emotions=mapped)


async def _stream_prosody(file_path: str) -> dict:
    """
    Use the Hume SDK streaming API to get prosody emotion scores.
    Returns a dict of {emotion_name: avg_score}.
    """
    from hume import AsyncHumeClient
    from hume.expression_measurement.stream import Config, StreamErrorMessage

    client = AsyncHumeClient(api_key=settings.HUME_API_KEY)
    emotions_agg = {}
    count = 0

    try:
        async with client.expression_measurement.stream.connect() as socket:
            result = await socket.send_file(
                file_path,
                config=Config(prosody={}),
            )

            # Check if Hume returned an error instead of predictions
            if isinstance(result, StreamErrorMessage):
                error_msg = result.error or "Unknown Hume error"
                logger.error("Hume returned error: %s (code: %s)", error_msg, result.code)
                raise HTTPException(status_code=502, detail=f"Hume error: {error_msg}")

            if result.prosody and result.prosody.predictions:
                for prediction in result.prosody.predictions:
                    count += 1
                    if prediction.emotions:
                        for emo in prediction.emotions:
                            name = emo.name
                            score = emo.score
                            if name in emotions_agg:
                                emotions_agg[name] += score
                            else:
                                emotions_agg[name] = score

        # Average across all predictions
        if count > 0:
            for name in emotions_agg:
                emotions_agg[name] /= count

    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Hume streaming error: %s", exc)
        raise HTTPException(status_code=502, detail=f"Hume analysis failed: {exc}")

    return emotions_agg


# Map Hume's 48 prosody emotions to our 4 display categories
EMOTION_MAP = {
    "Confidence": ["Determination", "Pride", "Triumph"],
    "Conviction": ["Concentration", "Contemplation", "Interest"],
    "Calmness": ["Calmness", "Contentment", "Relief"],
    "Engagement": ["Excitement", "Interest", "Surprise (positive)"],
}

EMOTION_COLORS = {
    "Confidence": "oklch(0.7 0.18 160)",
    "Conviction": "oklch(0.65 0.2 280)",
    "Calmness": "oklch(0.7 0.2 200)",
    "Engagement": "oklch(0.75 0.15 45)",
}


def _map_emotions(raw: dict) -> list:
    """Map raw Hume emotion scores to our 4 display categories."""
    result = []
    for display_name, hume_names in EMOTION_MAP.items():
        scores = [raw.get(n, 0) for n in hume_names if n in raw]
        avg = sum(scores) / len(scores) if scores else 0
        # Hume scores are 0-1, convert to 0-100
        result.append({
            "name": display_name,
            "value": round(avg * 100, 1),
            "color": EMOTION_COLORS[display_name],
        })
    return result
