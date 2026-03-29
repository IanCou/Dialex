import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/signaling", tags=["signaling"])

# In-memory room registry: room_id -> {peer_id: WebSocket}
rooms: dict[str, dict[str, WebSocket]] = {}


async def _relay_to_peer(room_id: str, sender_id: str, message: dict):
    """Send a message to the other peer in the room (if any)."""
    room = rooms.get(room_id)
    if not room:
        return
    for peer_id, ws in room.items():
        if peer_id != sender_id:
            try:
                await ws.send_text(json.dumps({**message, "from": sender_id}))
            except Exception:
                logger.warning("Failed to relay to peer %s in room %s", peer_id, room_id)


async def _remove_peer(room_id: str, peer_id: str):
    """Remove a peer from a room and notify the other peer."""
    room = rooms.get(room_id)
    if not room:
        return
    room.pop(peer_id, None)
    # Notify remaining peer
    for other_id, ws in room.items():
        try:
            await ws.send_text(json.dumps({"type": "peer_left", "peer_id": peer_id}))
        except Exception:
            pass
    # Clean up empty rooms
    if not room:
        rooms.pop(room_id, None)


@router.websocket("/ws")
async def signaling_ws(websocket: WebSocket, room: str = "", peer: str = ""):
    """
    WebSocket signaling endpoint for WebRTC peer connection setup.

    Query params:
        room: Room ID to join
        peer: Unique peer ID for this client
    """
    if not room or not peer:
        await websocket.close(code=1008, reason="Missing room or peer query parameter")
        return

    await websocket.accept()

    # Check room capacity (max 2 peers)
    if room in rooms and len(rooms[room]) >= 2:
        await websocket.send_text(json.dumps({"type": "room_full"}))
        await websocket.close(code=1008, reason="Room is full")
        return

    # Join room
    if room not in rooms:
        rooms[room] = {}

    # Notify existing peers that a new peer joined
    for existing_id, existing_ws in rooms[room].items():
        try:
            await existing_ws.send_text(
                json.dumps({"type": "peer_joined", "peer_id": peer})
            )
        except Exception:
            pass

    rooms[room][peer] = websocket
    logger.info("Peer %s joined room %s (%d peers)", peer, room, len(rooms[room]))

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                message = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_text(
                    json.dumps({"type": "error", "message": "Invalid JSON"})
                )
                continue

            msg_type = message.get("type")

            if msg_type == "leave":
                break

            if msg_type in ("offer", "answer", "ice_candidate"):
                await _relay_to_peer(room, peer, message)
            else:
                await websocket.send_text(
                    json.dumps({"type": "error", "message": f"Unknown message type: {msg_type}"})
                )

    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.error("Signaling error for peer %s in room %s: %s", peer, room, exc)
    finally:
        await _remove_peer(room, peer)
        logger.info("Peer %s left room %s", peer, room)
        try:
            await websocket.close()
        except Exception:
            pass
