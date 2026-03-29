import asyncio
import io
import json
import logging
from typing import Optional

import httpx
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter()

ELEVENLABS_STT_REST_URL = "https://api.elevenlabs.io/v1/speech-to-text"


async def _transcribe_audio(audio_data: bytes) -> Optional[str]:
    """Send audio to ElevenLabs REST STT and return the transcribed text."""
    if len(audio_data) < 500:
        return None
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                ELEVENLABS_STT_REST_URL,
                headers={"xi-api-key": settings.ELEVENLABS_API_KEY},
                files={"file": ("audio.webm", io.BytesIO(audio_data), "audio/webm")},
                data={"model_id": "scribe_v1", "language_code": "en"},
            )
            if resp.status_code == 200:
                return resp.json().get("text", "")
            else:
                logger.error("ElevenLabs STT %d: %s", resp.status_code, resp.text[:200])
                return None
    except Exception as exc:
        logger.error("ElevenLabs STT request failed: %s", exc)
        return None


@router.websocket("/transcribe/ws")
async def transcribe_ws(websocket: WebSocket):
    """
    Proxies audio from the browser to ElevenLabs REST STT.

    The browser sends binary audio frames (audio/webm;codecs=opus).
    We accumulate the full audio buffer and periodically send the
    entire file to the REST API, returning the growing transcript
    as interim text. On stop, the full text is sent as final.
    """
    print("asdfasdf")
    await websocket.accept()

    if not settings.ELEVENLABS_API_KEY:
        await websocket.send_text(
            json.dumps(
                {"type": "error", "message": "ELEVENLABS_API_KEY is not configured"}
            )
        )
        await websocket.close(code=1011)
        return

    audio_buffer = bytearray()
    transcribe_interval = 3.0  # seconds between interim transcriptions
    running = True
    last_transcribe = asyncio.get_event_loop().time()

    try:
        while running:
            # Wait for data with a timeout so we can periodically transcribe
            try:
                message = await asyncio.wait_for(websocket.receive(), timeout=1.0)
            except asyncio.TimeoutError:
                # Check if it's time to do an interim transcription
                now = asyncio.get_event_loop().time()
                if audio_buffer and (now - last_transcribe) >= transcribe_interval:
                    last_transcribe = now
                    text = await _transcribe_audio(bytes(audio_buffer))
                    if text and text.strip():
                        await websocket.send_text(
                            json.dumps(
                                {
                                    "type": "transcript",
                                    "text": text.strip(),
                                    "is_final": False,
                                }
                            )
                        )
                continue

            if "bytes" in message and message["bytes"]:
                audio_buffer.extend(message["bytes"])

                # Check if it's time for an interim transcription
                now = asyncio.get_event_loop().time()
                if (now - last_transcribe) >= transcribe_interval:
                    last_transcribe = now
                    text = await _transcribe_audio(bytes(audio_buffer))
                    if text and text.strip():
                        await websocket.send_text(
                            json.dumps(
                                {
                                    "type": "transcript",
                                    "text": text.strip(),
                                    "is_final": False,
                                }
                            )
                        )

            elif "text" in message:
                try:
                    data = json.loads(message["text"])
                except json.JSONDecodeError:
                    continue

                if data.get("type") == "stop":
                    # Final transcription of everything
                    if audio_buffer:
                        text = await _transcribe_audio(bytes(audio_buffer))
                        if text and text.strip():
                            await websocket.send_text(
                                json.dumps(
                                    {
                                        "type": "transcript",
                                        "text": text.strip(),
                                        "is_final": True,
                                    }
                                )
                            )
                    running = False

    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.error("Transcription error: %s", exc)
        try:
            await websocket.send_text(
                json.dumps({"type": "error", "message": str(exc)})
            )
        except Exception:
            pass
    finally:
        try:
            await websocket.close()
        except Exception:
            pass
