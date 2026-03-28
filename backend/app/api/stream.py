"""
Real-time Hume Expression Measurement streaming endpoint.

Protocol
--------
Frontend  →  Backend  : binary WebSocket frames, each a valid WAV file
                        (PCM 16-bit mono, any sample rate)
Backend   →  Frontend : JSON text frames

  { "type": "ready" }
      Sent once when the Hume streaming WebSocket is fully connected and the
      endpoint is ready to receive audio.

  { "type": "emotions",
    "emotions": [{"name": str, "score": float}, ...] }
      Sent after every audio chunk is processed.  Emotions are sorted by score
      descending; the full Hume emotion vocabulary (~48 emotions) is returned
      so the frontend can display however many it likes.

  { "type": "error", "message": str }
      Sent when a non-fatal error occurs (e.g. Hume rejects a chunk).
      The WebSocket remains open so subsequent chunks can still be processed.
"""

import os
import tempfile
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from hume import AsyncHumeClient
from hume.expression_measurement.stream import Config

router = APIRouter()
load_dotenv()

# ---------------------------------------------------------------------------
# WebSocket endpoint
# ---------------------------------------------------------------------------


@router.websocket("/ws/stream")
async def stream_audio(websocket: WebSocket) -> None:
    """Accept audio chunks from the frontend and return Hume emotion scores."""
    await websocket.accept()

    api_key = os.getenv("HUME_API_KEY")
    if not api_key:
        await websocket.send_json(
            {
                "type": "error",
                "message": "HUME_API_KEY is not configured on the server.",
            }
        )
        await websocket.close(code=1011)
        return

    hume_client = AsyncHumeClient(api_key=api_key)

    try:
        async with hume_client.expression_measurement.stream.connect() as hume_socket:
            # Signal that we're ready to receive audio
            await websocket.send_json({"type": "ready"})

            while True:
                # ── receive next audio chunk ─────────────────────────────────
                try:
                    audio_bytes: bytes = await websocket.receive_bytes()
                except WebSocketDisconnect:
                    break

                if not audio_bytes:
                    continue
                print(audio_bytes)

                # ── write to a temp WAV and forward to Hume ──────────────────
                tmp_path: Path | None = None
                try:
                    with tempfile.NamedTemporaryFile(
                        suffix=".wav", delete=False
                    ) as tmp:
                        tmp.write(audio_bytes)
                        tmp_path = Path(tmp.name)

                    # send_file base64-encodes the file, sends it over the
                    # persistent Hume WS, and awaits the prediction response.
                    result = await hume_socket.send_file(
                        tmp_path,
                        config=Config(prosody={}),
                    )

                    emotions = _extract_emotions(result)
                    await websocket.send_json(
                        {"type": "emotions", "emotions": emotions}
                    )

                except Exception as exc:
                    # Non-fatal: log and tell the frontend, but keep the loop
                    # running so subsequent chunks can still be processed.
                    await websocket.send_json(
                        {
                            "type": "error",
                            "message": f"Failed to process audio chunk: {exc}",
                        }
                    )

                finally:
                    if tmp_path is not None:
                        tmp_path.unlink(missing_ok=True)

    except WebSocketDisconnect:
        pass
    except Exception as exc:
        # Best-effort: try to tell the frontend before we die
        try:
            await websocket.send_json(
                {"type": "error", "message": f"Streaming session error: {exc}"}
            )
        except Exception:
            pass


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _extract_emotions(result: Any) -> list[dict]:
    """
    Parse a Hume streaming prosody response into a flat list of emotion dicts.

    Each dict: {"name": str, "score": float}
    Sorted by score descending.

    Returns an empty list when the response carries no prosody predictions
    (e.g. silence, error responses, or non-prosody model results).
    """
    # Guard against error / warning response objects
    if getattr(result, "error", None) or getattr(result, "warning", None):
        return []

    prosody = getattr(result, "prosody", None)
    if prosody is None:
        return []

    predictions = getattr(prosody, "predictions", None)
    if not predictions:
        return []

    # Aggregate scores across every time-window prediction in this chunk.
    # Using a simple average so that longer utterances don't get weighted
    # differently from short ones.
    totals: dict[str, list[float]] = {}
    for pred in predictions:
        for emotion in getattr(pred, "emotions", None) or []:
            name: str | None = getattr(emotion, "name", None)
            score: float = getattr(emotion, "score", 0.0)
            if name:
                totals.setdefault(name, []).append(score)

    if not totals:
        return []

    averaged = [
        {"name": name, "score": sum(scores) / len(scores)}
        for name, scores in totals.items()
    ]
    averaged.sort(key=lambda e: e["score"], reverse=True)
    return averaged
