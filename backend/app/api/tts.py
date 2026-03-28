import logging

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/tts", tags=["tts"])

ELEVENLABS_TTS_URL = "https://api.elevenlabs.io/v1/text-to-speech"

# Default voice — "Rachel" (a clear, professional female voice)
# Can be changed to any ElevenLabs voice ID
DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"


class TTSRequest(BaseModel):
    text: str
    voice_id: str = DEFAULT_VOICE_ID


@router.post("/speak")
async def text_to_speech(req: TTSRequest):
    """
    Converts text to speech using ElevenLabs TTS API.
    Returns audio/mpeg bytes.
    """
    if not settings.ELEVENLABS_API_KEY:
        raise HTTPException(status_code=500, detail="ELEVENLABS_API_KEY is not configured")

    url = f"{ELEVENLABS_TTS_URL}/{req.voice_id}"
    headers = {
        "xi-api-key": settings.ELEVENLABS_API_KEY,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
    }
    payload = {
        "text": req.text,
        "model_id": "eleven_turbo_v2_5",
        "voice_settings": {
            "stability": 0.5,
            "similarity_boost": 0.75,
            "style": 0.3,
        },
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, json=payload, headers=headers)
            if resp.status_code != 200:
                logger.error("ElevenLabs TTS error %d: %s", resp.status_code, resp.text[:200])
                raise HTTPException(status_code=502, detail=f"ElevenLabs TTS error: {resp.status_code}")
            return Response(
                content=resp.content,
                media_type="audio/mpeg",
                headers={"Content-Disposition": "inline; filename=speech.mp3"},
            )
    except httpx.HTTPError as exc:
        logger.error("ElevenLabs TTS request failed: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))
