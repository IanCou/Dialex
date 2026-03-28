from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import Dict
import logging
import json
from datetime import datetime

from app.services.transcription import transcription_service

logger = logging.getLogger(__name__)

router = APIRouter()

# Track active WebSocket connections
active_connections: Dict[str, WebSocket] = {}


@router.websocket("/ws/transcribe")
async def websocket_transcribe(websocket: WebSocket):
    """
    WebSocket endpoint for real-time audio transcription

    Client should send:
    - Binary frames: Audio chunks (WebM/Opus format)
    - Text frames: Control messages (JSON format)

    Server responds with:
    - JSON messages containing transcription results
    """
    await websocket.accept()
    connection_id = f"conn_{id(websocket)}"
    active_connections[connection_id] = websocket

    logger.info(f"WebSocket connection established: {connection_id}")

    try:
        # Send initial connection confirmation
        await websocket.send_json({
            "type": "connection",
            "status": "connected",
            "message": "WebSocket connection established",
            "transcription_ready": transcription_service.is_ready(),
            "connection_id": connection_id,
            "timestamp": datetime.utcnow().isoformat()
        })

        chunk_count = 0

        while True:
            # Receive data from client
            try:
                # Try to receive as bytes first (audio data)
                data = await websocket.receive()

                if "bytes" in data:
                    # Handle audio chunk
                    audio_chunk = data["bytes"]
                    chunk_count += 1

                    logger.debug(f"Received audio chunk {chunk_count}: {len(audio_chunk)} bytes")

                    # Transcribe the audio chunk
                    result = await transcription_service.transcribe_audio_chunk(audio_chunk)

                    # Send transcription result back to client
                    response = {
                        "type": "transcription",
                        "chunk_id": chunk_count,
                        "text": result.get("text", ""),
                        "is_final": result.get("is_final", False),
                        "confidence": result.get("confidence", 0.0),
                        "timestamp": datetime.utcnow().isoformat(),
                        "audio_size_bytes": len(audio_chunk)
                    }

                    if "error" in result:
                        response["error"] = result["error"]

                    await websocket.send_json(response)

                elif "text" in data:
                    # Handle control messages
                    try:
                        message = json.loads(data["text"])
                        logger.info(f"Received control message: {message}")

                        # Handle different control message types
                        if message.get("type") == "ping":
                            await websocket.send_json({
                                "type": "pong",
                                "timestamp": datetime.utcnow().isoformat()
                            })
                        elif message.get("type") == "status":
                            await websocket.send_json({
                                "type": "status",
                                "connection_id": connection_id,
                                "chunks_received": chunk_count,
                                "transcription_ready": transcription_service.is_ready(),
                                "timestamp": datetime.utcnow().isoformat()
                            })
                        else:
                            await websocket.send_json({
                                "type": "error",
                                "message": f"Unknown message type: {message.get('type')}",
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
        # Clean up connection
        if connection_id in active_connections:
            del active_connections[connection_id]
        logger.info(f"WebSocket connection closed: {connection_id}. Total chunks received: {chunk_count}")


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
