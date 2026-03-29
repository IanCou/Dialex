# Video Streaming Implementation: Live Debate Arena

## Overview

Implements real-time peer-to-peer video streaming between two debaters using WebRTC for low-latency video, with a FastAPI signaling server. Each stream is also forwarded to the AI analysis pipeline (ElevenLabs transcription + Gemini).

**Assumed complete:** Auth (JWT), user rooms, MongoDB, basic FastAPI setup.

---

## Architecture

```
Debater A (Browser)          Signaling Server (FastAPI)         Debater B (Browser)
      |                               |                                |
      |-- WS connect (room_id, jwt) ->|<-- WS connect (room_id, jwt) --|
      |                               |                                |
      |-- SDP offer ---------------->|-- forward offer -------------->|
      |<-- SDP answer ---------------|<-- SDP answer -----------------|
      |-- ICE candidates ----------->|-- forward ICE ---------------->|
      |<------------------------------------- ICE candidates ----------|
      |                                                                |
      |<======================== WebRTC P2P Video =====================>|
      |                                                                |
      |-- audio chunks (WebSocket) -->|                                |
                                      |-- ElevenLabs STT               |
                                      |-- Gemini analysis              |
```

---

## Step 1: Backend — Signaling Server

### 1.1 Install dependencies

```bash
pip install fastapi uvicorn websockets python-jose[cryptography] motor
```

### 1.2 File: `backend/signaling.py`

```python
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, HTTPException
from jose import JWTError, jwt
from motor.motor_asyncio import AsyncIOMotorClient
from typing import Dict
from datetime import datetime, timezone
import json
import os

app = FastAPI()

SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key")
ALGORITHM = "HS256"
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")

client = AsyncIOMotorClient(MONGO_URI)
db = client["debate_app"]
debate_sessions = db["debate_sessions"]  # persists room/session metadata

# In-memory WebSocket registry (not persisted — sockets can't be stored in MongoDB)
# room_id -> { user_id -> WebSocket }
rooms: Dict[str, Dict[str, WebSocket]] = {}


def verify_token(token: str) -> str:
    """Returns user_id from JWT or raises HTTPException."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload["sub"]  # user_id stored in 'sub'
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")


@app.websocket("/ws/signal/{room_id}")
async def signaling(
    websocket: WebSocket,
    room_id: str,
    token: str = Query(...)
):
    user_id = verify_token(token)
    await websocket.accept()

    # Register WebSocket in-memory
    if room_id not in rooms:
        rooms[room_id] = {}
    rooms[room_id][user_id] = websocket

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
            # Expected msg shape: { "type": "offer"|"answer"|"ice", "to": user_id, "payload": ... }
            target_id = msg.get("to")
            if target_id and target_id in rooms.get(room_id, {}):
                target_ws = rooms[room_id][target_id]
                await target_ws.send_json({"type": msg["type"], "from": user_id, "payload": msg["payload"]})
    except WebSocketDisconnect:
        rooms[room_id].pop(user_id, None)

        # Record leave time in MongoDB
        await debate_sessions.update_one(
            {"room_id": room_id},
            {"$set": {f"participants.{user_id}.left_at": datetime.now(timezone.utc)}}
        )

        # Notify remaining peers
        for peer_ws in rooms.get(room_id, {}).values():
            await peer_ws.send_json({"type": "peer-left", "from": user_id})
        if not rooms[room_id]:
            del rooms[room_id]
```

### 1.3 Run the server

```bash
uvicorn backend.signaling:app --host 0.0.0.0 --port 8000 --reload
```

---

## Step 2: Frontend — WebRTC + Signaling Client

### 2.1 File: `frontend/src/hooks/useDebateStream.ts`

```typescript
import { useEffect, useRef, useState } from "react";

interface UseDebateStreamOptions {
  roomId: string;
  userId: string;
  token: string;
  onRemoteStream?: (stream: MediaStream) => void;
}

export function useDebateStream({
  roomId,
  userId,
  token,
  onRemoteStream,
}: UseDebateStreamOptions) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [peerId, setPeerId] = useState<string | null>(null);

  const ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }];

  useEffect(() => {
    let localStream: MediaStream;

    async function init() {
      // 1. Get local media
      localStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStream;
      }

      // 2. Connect to signaling server
      const ws = new WebSocket(
        `ws://localhost:8000/ws/signal/${roomId}?token=${token}`
      );
      wsRef.current = ws;

      // 3. Create RTCPeerConnection
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcRef.current = pc;

      // Add local tracks to peer connection
      localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

      // Handle incoming remote tracks
      pc.ontrack = (event) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
        onRemoteStream?.(event.streams[0]);
      };

      // Send ICE candidates to peer via signaling
      pc.onicecandidate = (event) => {
        if (event.candidate && peerId) {
          ws.send(
            JSON.stringify({
              type: "ice",
              to: peerId,
              payload: event.candidate,
            })
          );
        }
      };

      // Handle signaling messages
      ws.onmessage = async (event) => {
        const msg = JSON.parse(event.data);

        if (msg.type === "peer-joined") {
          // We are the initiator — create and send offer
          setPeerId(msg.from);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          ws.send(
            JSON.stringify({ type: "offer", to: msg.from, payload: offer })
          );
        }

        if (msg.type === "offer") {
          setPeerId(msg.from);
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          ws.send(
            JSON.stringify({ type: "answer", to: msg.from, payload: answer })
          );
        }

        if (msg.type === "answer") {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
        }

        if (msg.type === "ice") {
          await pc.addIceCandidate(new RTCIceCandidate(msg.payload));
        }

        if (msg.type === "peer-left") {
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
          setPeerId(null);
        }
      };
    }

    init();

    return () => {
      localStream?.getTracks().forEach((t) => t.stop());
      pcRef.current?.close();
      wsRef.current?.close();
    };
  }, [roomId, userId, token]);

  return { localVideoRef, remoteVideoRef };
}
```

### 2.2 File: `frontend/src/components/DebateArena.tsx`

```tsx
import { useDebateStream } from "../hooks/useDebateStream";

interface Props {
  roomId: string;
  userId: string;
  token: string;
}

export default function DebateArena({ roomId, userId, token }: Props) {
  const { localVideoRef, remoteVideoRef } = useDebateStream({
    roomId,
    userId,
    token,
  });

  return (
    <div style={{ display: "flex", gap: "1rem" }}>
      <div>
        <p>You</p>
        <video ref={localVideoRef} autoPlay muted playsInline width={480} />
      </div>
      <div>
        <p>Opponent</p>
        <video ref={remoteVideoRef} autoPlay playsInline width={480} />
      </div>
    </div>
  );
}
```

---

## Step 3: Audio Pipeline to AI Analysis

Audio from the local stream is extracted and chunked to the backend for ElevenLabs STT → Gemini analysis. This runs in parallel with WebRTC video.

### 3.1 File: `frontend/src/hooks/useAudioPipeline.ts`

```typescript
export function useAudioPipeline(stream: MediaStream | null, token: string) {
  useEffect(() => {
    if (!stream) return;

    const audioContext = new AudioContext();
    const source = audioContext.createMediaStreamSource(stream);

    // Use only audio track for the analysis WebSocket
    const audioOnlyStream = new MediaStream(stream.getAudioTracks());
    const recorder = new MediaRecorder(audioOnlyStream, {
      mimeType: "audio/webm;codecs=opus",
    });

    const ws = new WebSocket(`ws://localhost:8000/ws/audio?token=${token}`);

    recorder.ondataavailable = (e) => {
      if (ws.readyState === WebSocket.OPEN && e.data.size > 0) {
        ws.send(e.data);
      }
    };

    ws.onopen = () => recorder.start(1000); // 1s chunks to STT

    return () => {
      recorder.stop();
      ws.close();
      audioContext.close();
    };
  }, [stream, token]);
}
```

### 3.2 File: `backend/audio_pipeline.py`

```python
from fastapi import WebSocket, WebSocketDisconnect, Query
from datetime import datetime, timezone
import httpx

# Reuse db from signaling.py (same module or import)
transcripts = db["transcripts"]  # stores STT output per user/session

@app.websocket("/ws/audio")
async def audio_pipeline(websocket: WebSocket, token: str = Query(...)):
    user_id = verify_token(token)
    await websocket.accept()
    try:
        while True:
            chunk = await websocket.receive_bytes()
            await process_audio_chunk(chunk, user_id)
    except WebSocketDisconnect:
        pass


async def process_audio_chunk(chunk: bytes, user_id: str):
    # Forward to ElevenLabs STT
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://api.elevenlabs.io/v1/speech-to-text",
            headers={"xi-api-key": "YOUR_ELEVENLABS_KEY"},
            files={"audio": ("chunk.webm", chunk, "audio/webm")},
        )
    transcript = response.json().get("text", "")
    if transcript:
        # Persist transcript chunk to MongoDB
        await transcripts.insert_one({
            "user_id": user_id,
            "text": transcript,
            "timestamp": datetime.now(timezone.utc),
        })
        await forward_to_gemini(transcript, user_id)


async def forward_to_gemini(transcript: str, user_id: str):
    # Fetch recent transcript history for this user to build Gemini context
    recent = await transcripts.find(
        {"user_id": user_id},
        sort=[("timestamp", -1)],
        limit=10,
    ).to_list(length=10)
    context = " ".join(t["text"] for t in reversed(recent))
    # TODO: call Gemini API with context
```

---

## Step 4: TURN Server (Production)

STUN alone fails across symmetric NATs (common in corporate/mobile networks). Add a TURN server for production.

**Option A — Self-hosted (coturn):**
```bash
apt install coturn
# /etc/turnserver.conf
listening-port=3478
realm=yourdomain.com
user=debater:password
```

**Option B — Managed (Twilio Network Traversal Service or Xirsys):**
```typescript
// Replace ICE_SERVERS in useDebateStream.ts
const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  {
    urls: "turn:your.turn.server:3478",
    username: "debater",
    credential: "password",
  },
];
```

---

## File Structure

```
backend/
  signaling.py        # WebRTC signaling + room management
  audio_pipeline.py   # Audio chunks -> ElevenLabs -> Gemini

frontend/src/
  hooks/
    useDebateStream.ts   # WebRTC peer connection + signaling
    useAudioPipeline.ts  # Audio extraction -> backend WS
  components/
    DebateArena.tsx      # Video UI
```

---

## Environment Variables

```env
# Backend
SECRET_KEY=your-jwt-secret
MONGO_URI=mongodb://localhost:27017   # or your Atlas connection string
ELEVENLABS_API_KEY=...
GEMINI_API_KEY=...

# Frontend
NEXT_PUBLIC_SIGNALING_URL=ws://localhost:8000
```

---

## Known Edge Cases

| Case | Handling |
|---|---|
| Second user joins before first finishes loading | `peer-joined` event triggers offer creation; first user must have local stream ready before WS connects |
| ICE candidate sent before `peerId` is set | Store candidates in a buffer and flush after `peerId` resolves |
| Audio pipeline disconnects mid-debate | Reconnect with exponential backoff on `ws.onclose` |
| Browser tab loses focus | `MediaRecorder` pauses on some mobile browsers; use `Page Visibility API` to detect and resume |
