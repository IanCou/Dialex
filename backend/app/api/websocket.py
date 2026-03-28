from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import Dict
import logging
import json
from datetime import datetime

from app.services.transcription import create_transcription_session, ElevenLabsTranscriptionSession
from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter()

# Track active WebSocket connections and their transcription sessions
active_connections: Dict[str, Dict] = {}


@router.websocket("/ws/transcribe")
async def websocket_transcribe(websocket: WebSocket):
    """
    WebSocket endpoint for real-time audio transcription with ElevenLabs

    Client should send:
    - Binary frames: Audio chunks (PCM 16kHz mono, 16-bit)
    - Text frames: Control messages (JSON format)

    Server responds with:
    - JSON messages containing real-time transcription results
    """
    await websocket.accept()
    connection_id = f"conn_{id(websocket)}"

    # Initialize transcription session
    transcription_session: ElevenLabsTranscriptionSession = None
    chunk_count = 0

    logger.info(f"WebSocket connection established: {connection_id}")

    async def on_transcript(transcript: dict):
        """Callback for transcription results from ElevenLabs"""
        nonlocal chunk_count

        # Forward transcript to client
        response = {
            "type": "transcription",
            "transcript_type": transcript["type"],  # "partial" or "final"
            "text": transcript["text"],
            "is_final": transcript["is_final"],
            "confidence": transcript.get("confidence"),
            "words": transcript.get("words"),  # Word-level timestamps (if final)
            "timestamp": datetime.utcnow().isoformat()
        }

        await websocket.send_json(response)

        logger.debug(f"Sent {transcript['type']} transcript: {transcript['text'][:50]}...")

    async def on_error(error_msg: str):
        """Callback for ElevenLabs errors"""
        logger.error(f"ElevenLabs error for {connection_id}: {error_msg}")

        await websocket.send_json({
            "type": "error",
            "message": error_msg,
            "timestamp": datetime.utcnow().isoformat()
        })

    try:
        # Create ElevenLabs transcription session
        try:
            logger.info(f"Creating transcription session with API key length: {len(settings.ELEVENLABS_API_KEY)}")
            transcription_session = create_transcription_session(
                api_key=settings.ELEVENLABS_API_KEY,
                on_transcript=on_transcript,
                on_error=on_error
            )
            await transcription_session.connect()

            # Store session
            active_connections[connection_id] = {
                "websocket": websocket,
                "transcription": transcription_session
            }

            # Send connection confirmation
            await websocket.send_json({
                "type": "connection",
                "status": "connected",
                "message": "Real-time transcription ready",
                "transcription_ready": True,
                "connection_id": connection_id,
                "model": transcription_session.model_id,
                "language": transcription_session.language_code,
                "timestamp": datetime.utcnow().isoformat()
            })

            logger.info(f"ElevenLabs transcription session ready for {connection_id}")

        except ValueError as e:
            # API key not configured
            error_message = str(e)
            logger.error(f"Failed to create transcription session: {error_message}")

            await websocket.send_json({
                "type": "connection",
                "status": "error",
                "message": error_message,
                "transcription_ready": False,
                "connection_id": connection_id,
                "timestamp": datetime.utcnow().isoformat()
            })

            # Keep connection open for control messages, but transcription won't work
            transcription_session = None

        except Exception as e:
            logger.error(f"Unexpected error creating transcription session: {e}")

            await websocket.send_json({
                "type": "connection",
                "status": "error",
                "message": f"Transcription initialization failed: {str(e)}",
                "transcription_ready": False,
                "connection_id": connection_id,
                "timestamp": datetime.utcnow().isoformat()
            })

            transcription_session = None

        # Main message loop
        while True:
            try:
                data = await websocket.receive()

                if "bytes" in data:
                    # Handle audio chunk
                    audio_chunk = data["bytes"]
                    chunk_count += 1

                    logger.debug(f"Received audio chunk {chunk_count}: {len(audio_chunk)} bytes")

                    if transcription_session and transcription_session.connected:
                        # Forward to ElevenLabs
                        try:
                            await transcription_session.send_audio_chunk(audio_chunk, sample_rate=16000)
                        except Exception as e:
                            logger.error(f"Error sending audio to ElevenLabs: {e}")
                            await websocket.send_json({
                                "type": "error",
                                "message": f"Transcription error: {str(e)}",
                                "timestamp": datetime.utcnow().isoformat()
                            })
                    else:
                        # Transcription not available
                        await websocket.send_json({
                            "type": "error",
                            "message": "Transcription unavailable: ELEVENLABS_API_KEY not configured",
                            "timestamp": datetime.utcnow().isoformat()
                        })

                elif "text" in data:
                    # Handle control messages
                    try:
                        message = json.loads(data["text"])
                        logger.info(f"Received control message: {message}")

                        msg_type = message.get("type")

                        if msg_type == "ping":
                            await websocket.send_json({
                                "type": "pong",
                                "timestamp": datetime.utcnow().isoformat()
                            })

                        elif msg_type == "status":
                            status_data = {
                                "type": "status",
                                "connection_id": connection_id,
                                "chunks_received": chunk_count,
                                "transcription_ready": transcription_session is not None and transcription_session.connected,
                                "timestamp": datetime.utcnow().isoformat()
                            }

                            if transcription_session:
                                status_data.update(transcription_session.get_stats())

                            await websocket.send_json(status_data)

                        else:
                            await websocket.send_json({
                                "type": "error",
                                "message": f"Unknown message type: {msg_type}",
                                "timestamp": datetime.utcnow().isoformat()
                            })

                    except json.JSONDecodeError:
                        await websocket.send_json({
                            "type": "error",
                            "message": "Invalid JSON in control message",
                            "timestamp": datetime.utcnow().isoformat()
                        })

            except Exception as e:
                logger.error(f"Error processing WebSocket data: {e}")
                await websocket.send_json({
                    "type": "error",
                    "message": str(e),
                    "timestamp": datetime.utcnow().isoformat()
                })

    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected: {connection_id}")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
    finally:
        # Clean up
        if connection_id in active_connections:
            del active_connections[connection_id]

        # Close ElevenLabs connection
        if transcription_session:
            try:
                await transcription_session.close()
                logger.info(f"ElevenLabs session closed for {connection_id}")
            except Exception as e:
                logger.error(f"Error closing ElevenLabs session: {e}")

        logger.info(f"WebSocket connection closed: {connection_id}. Total chunks: {chunk_count}")


@router.websocket("/ws/echo")
async def websocket_echo(websocket: WebSocket):
    """
    Simple echo WebSocket for testing

    Echoes back any data received (useful for debugging)
    """
    await websocket.accept()
    connection_id = f"echo_{id(websocket)}"

    logger.info(f"Echo WebSocket connection established: {connection_id}")

    try:
        await websocket.send_json({
            "type": "connection",
            "status": "connected",
            "message": "Echo WebSocket - will echo back all messages",
            "connection_id": connection_id
        })

        while True:
            data = await websocket.receive()

            if "bytes" in data:
                # Echo back binary data
                await websocket.send_bytes(data["bytes"])
                logger.debug(f"Echoed {len(data['bytes'])} bytes")
            elif "text" in data:
                # Echo back text data
                await websocket.send_text(data["text"])
                logger.debug(f"Echoed text: {data['text'][:100]}")

    except WebSocketDisconnect:
        logger.info(f"Echo WebSocket disconnected: {connection_id}")
    except Exception as e:
        logger.error(f"Echo WebSocket error: {e}")
