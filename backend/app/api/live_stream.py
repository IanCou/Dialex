from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query, HTTPException
from typing import Dict
from datetime import datetime, timezone
import json
import httpx
import random
import uuid
from app.core.database import client
from app.core.config import settings

router = APIRouter(tags=["live_stream"])

# In-memory WebSocket registry (room_id -> { user_id -> WebSocket })
rooms: Dict[str, Dict[str, WebSocket]] = {}

# In-memory Matchmaking Queue
matchmaking_queue = []

DEBATE_TOPICS = [
    "Remote work should become the default for office jobs",
    "Social media platforms should be held liable for user content",
    "Nuclear energy is essential for fighting climate change",
    "Voting should be mandatory in democratic countries",
    "Genetic engineering of humans should be permitted",
]

def get_db():
    if client is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    return client[settings.MONGODB_DB_NAME]

@router.websocket("/ws/signal/{room_id}")
async def signaling(
    websocket: WebSocket,
    room_id: str,
    token: str = Query(...)
):
    user_id = token  # Using plain token as user_id for now
    await websocket.accept()

    # Register WebSocket in-memory
    if room_id not in rooms:
        rooms[room_id] = {}
    rooms[room_id][user_id] = websocket

    db = get_db()
    debate_sessions = db["debate_sessions"]

    # Upsert session doc in MongoDB — track participants and join time
    await debate_sessions.update_one(
        {"room_id": room_id},
        {
            "$set": {f"participants.{user_id}.joined_at": datetime.now(timezone.utc)},
            "$setOnInsert": {"room_id": room_id, "created_at": datetime.now(timezone.utc)},
        },
        upsert=True,
    )

    # Notify existing peer that a new participant joined
    peers = {uid: ws for uid, ws in rooms[room_id].items() if uid != user_id}
    for peer_id, peer_ws in peers.items():
        await peer_ws.send_json({"type": "peer-joined", "from": user_id})

    try:
        while True:
            data = await websocket.receive_text()
            msg = json.loads(data)
            target_id = msg.get("to")
            if target_id and target_id in rooms.get(room_id, {}):
                target_ws = rooms[room_id][target_id]
                await target_ws.send_json({"type": msg["type"], "from": user_id, "payload": msg["payload"]})
    except WebSocketDisconnect:
        rooms[room_id].pop(user_id, None)

        # Record leave time
        await debate_sessions.update_one(
            {"room_id": room_id},
            {"$set": {f"participants.{user_id}.left_at": datetime.now(timezone.utc)}}
        )

        for peer_ws in rooms.get(room_id, {}).values():
            await peer_ws.send_json({"type": "peer-left", "from": user_id})
        if not rooms[room_id]:
            del rooms[room_id]

@router.websocket("/ws/matchmake")
async def matchmake(
    websocket: WebSocket,
    user_id: str = Query(...),
    name: str = Query(default="Anonymous"),
    elo: int = Query(default=1500),
    rank: str = Query(default="Unranked"),
    country: str = Query(default="US"),
    winRate: float = Query(default=50.0),
):
    await websocket.accept()
    
    player_data = {
        "id": user_id,
        "name": name,
        "elo": elo,
        "rank": rank,
        "country": country,
        "winRate": winRate,
        "avatar": None,
        "websocket": websocket
    }
    
    global matchmaking_queue
    matchmaking_queue = [p for p in matchmaking_queue if p["id"] != user_id]
    matchmaking_queue.append(player_data)
    
    # Evaluate matchmaking immediately
    if len(matchmaking_queue) >= 2:
        p1 = matchmaking_queue.pop(0)
        p2 = matchmaking_queue.pop(0)
        
        room_id = str(uuid.uuid4())
        topic = random.choice(DEBATE_TOPICS)
        
        if random.random() > 0.5:
            p1_side, p2_side = "for", "against"
        else:
            p1_side, p2_side = "against", "for"
            
        p1_info = {k: v for k, v in p2.items() if k != "websocket"}
        p2_info = {k: v for k, v in p1.items() if k != "websocket"}

        # Notify both players asynchronously. It's safe if their own handler loops are still in receive_text()
        try:
            await p1["websocket"].send_json({
                "status": "match_found",
                "roomId": room_id,
                "opponent": p1_info,
                "topic": topic,
                "side": p1_side
            })
        except Exception:
            matchmaking_queue.insert(0, p2)
            
        try:
            await p2["websocket"].send_json({
                "status": "match_found",
                "roomId": room_id,
                "opponent": p2_info,
                "topic": topic,
                "side": p2_side
            })
        except Exception:
            if p2 in matchmaking_queue:
                matchmaking_queue.remove(p2)
            matchmaking_queue.insert(0, p1)

    try:
        while True:
            # Wait for messages or ping to keep connection alive
            await websocket.receive_text()
    except WebSocketDisconnect:
        # Remove from queue if they disconnect while waiting
        matchmaking_queue = [p for p in matchmaking_queue if p["id"] != user_id]


from app.models.debate import Debate, TranscriptChunk

@router.websocket("/ws/audio")
async def audio_pipeline(
    websocket: WebSocket, 
    token: str = Query(...), 
    debate_id: str = Query(None)
):
    user_id = token
    await websocket.accept()
    
    # Store start time for relative timestamping
    start_time = datetime.now(timezone.utc)
    chunk_count = 0
    
    try:
        while True:
            chunk_data = await websocket.receive_bytes()
            # If debate_id is provided, we save chunks with timestamps
            await process_audio_chunk(chunk_data, user_id, debate_id, start_time, chunk_count)
            chunk_count += 1
    except WebSocketDisconnect:
        pass


async def process_audio_chunk(chunk: bytes, user_id: str, debate_id: str, start_time: datetime, chunk_index: int):
    # Optional ElevenLabs integration
    if not settings.ELEVENLABS_API_KEY:
        return
        
    try:
        async with httpx.AsyncClient() as client_http:
            response = await client_http.post(
                "https://api.elevenlabs.io/v1/speech-to-text",
                headers={"xi-api-key": settings.ELEVENLABS_API_KEY},
                files={"audio": ("chunk.webm", chunk, "audio/webm")},
            )
        if response.status_code == 200:
            transcript = response.json().get("text", "")
            if transcript:
                # 1. Update legacy flat transcripts collection
                db = get_db()
                await db["transcripts"].insert_one({
                    "user_id": user_id,
                    "debate_id": debate_id,
                    "text": transcript,
                    "timestamp": datetime.now(timezone.utc),
                })
                
                # 2. Update the Debate document with timestamped chunk
                if debate_id:
                    debate = await Debate.get(debate_id)
                    if debate:
                        # Assuming each chunk from frontend is roughly 10s
                        start_ms = chunk_index * 10000 
                        new_chunk = TranscriptChunk(
                            start_ms=start_ms,
                            end_ms=start_ms + 10000,
                            text=transcript
                        )
                        await debate.update({"$push": {"transcript_chunks": new_chunk.dict()}})

                await forward_to_gemini(transcript, user_id)
    except Exception as e:
        print(f"Error processing audio chunk: {e}")

async def forward_to_gemini(transcript: str, user_id: str):
    db = get_db()
    transcripts = db["transcripts"]
    
    try:
        # Fetch recent transcript history
        recent = await transcripts.find(
            {"user_id": user_id},
            sort=[("timestamp", -1)],
            limit=10,
        ).to_list(length=10)
        context = " ".join(t["text"] for t in reversed(recent) if "text" in t)
        
        # Here we could call Gemini for real-time tips as well
    except Exception as e:
        print(f"Error forwarding to Gemini: {e}")

