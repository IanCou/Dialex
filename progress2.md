# Dialex Session 2 Progress

**Date:** 2026-03-28
**Branch:** ian-branch

---

## What Was Built This Session

### Goals
- Zero dummy/simulated data
- Debate speech timers (structured rounds)
- AI opponent speeches: Gemini generates text → transcript → ElevenLabs TTS plays it
- Hume AI for real WPM and emotion analysis

---

## New Backend Files

### `backend/app/api/tts.py`
ElevenLabs TTS endpoint.
- `POST /api/tts/speak` — sends text to ElevenLabs, returns `audio/mpeg`
- Model: `eleven_turbo_v2_5`, Voice: Rachel (`21m00Tcm4TlvDq8ikWAM`)
- Auth: `ELEVENLABS_API_KEY`

### `backend/app/api/hume.py`
Hume Expression Measurement prosody analysis.
- `POST /api/hume/analyze` — accepts audio file upload + `word_count` + `duration_seconds` form fields
- Converts incoming webm → wav using **ffmpeg** (must be installed: `brew install ffmpeg`)
- Uses official **Hume Python SDK** (`AsyncHumeClient`, streaming WebSocket API)
- Returns: `{ wpm: float, emotions: [{name, value, color}] }`
- Emotions mapped: Confidence, Conviction, Calmness, Engagement
- WPM calculated using **sliding window**: tracks delta words (new words since last 5s tick) divided by interval duration, giving real-time speaking pace instead of diluted total average
- Auth: `HUME_API_KEY` (just the API key, not the secret key)

---

## Modified Backend Files

### `backend/app/api/debate.py`
Added `POST /api/debate/generate-speech` endpoint.
- Takes: `transcript`, `topic`, `user_side`, `round_name` (opening/rebuttal/closing), `difficulty`
- Prompts Gemini 2.5 Flash to generate AI opponent speech
- Tailored by difficulty (easy/medium/hard/expert) and round type

### `backend/app/api/routes.py`
Registered `tts` and `hume` routers.

### `backend/app/core/config.py`
Added `HUME_API_KEY` and `HUME_SECRET_KEY` settings.

### `backend/requirements.txt`
Added `hume>=0.7.0` (installed v0.13.10).

### `backend/.env`
Added `HUME_API_KEY` and `HUME_SECRET_KEY` fields (both filled in).

---

## New Frontend Files

### `frontend/hooks/use-hume.ts`
Hume prosody hook.
- `startCapture(stream)` — every 5s, records a fresh 4s clip (standalone valid webm with its own header), sends to `/api/hume/analyze`
- `stopCapture()` — clears interval, does one final analysis
- WPM uses **sliding window**: tracks delta words per 5s interval for real-time speaking pace (not total words / total time)
- Returns: `{ wpm, emotions, isAnalyzing, error, startCapture, stopCapture }`

---

## Modified Frontend Files

### `frontend/app/debate/ai/page.tsx`
Full rewrite of the debate flow. Key changes:

**Removed:**
- All simulated WPM (`130 + Math.floor(Math.random() * 40)`)
- All simulated emotions (`e.value + (Math.random() - 0.5) * 10`)
- Simple elapsed timer as the only timer

**Added:**
- `DEBATE_ROUNDS` array — structured 6-round debate:
  - Opening (user, 3:00)
  - AI Opening (ai, auto)
  - Rebuttal (user, 2:00)
  - AI Rebuttal (ai, auto)
  - Closing (user, 1:00)
  - AI Closing (ai, auto)
- Countdown timer per user round (color: normal → yellow at 30s → red at 10s)
- Auto-stop mic when timer hits 0
- `generateAndPlayAISpeech(roundKey)` — calls `/api/debate/generate-speech`, adds AI text to transcript, then calls `/api/tts/speak` and plays audio via `new Audio()`
- Skip button to stop AI audio playback
- "End Turn" button to manually end user's round early
- `useHume` integration with `getTranscriptText` callback for WPM
- Real WPM + emotion bars in left column (from Hume)
- Round progress tracker in right column (checkmarks for completed rounds)
- Pre-debate shows round structure preview with durations
- Difficulty dropdown disabled once debate starts

---

## API Endpoints (Full List)

| Method | Path | Description |
|--------|------|-------------|
| WS | `/api/transcribe/ws` | ElevenLabs STT |
| POST | `/api/debate/analyze` | Gemini coaching tips |
| POST | `/api/debate/intervention` | POO/POI detection |
| POST | `/api/debate/generate-speech` | **NEW** Gemini AI opponent speech |
| POST | `/api/tts/speak` | **NEW** ElevenLabs TTS |
| POST | `/api/hume/analyze` | **NEW** Hume prosody (WPM + emotions) |
| POST | `/api/rag/query` | Evidence search |
| POST | `/api/rag/seed` | Seed evidence DB |

---

## Environment Variables Required

```
# backend/.env
ELEVENLABS_API_KEY=...    # STT + TTS
GEMINI_API_KEY=...        # Debate coaching + AI speech generation
HUME_API_KEY=...          # Prosody analysis (streaming WebSocket)
HUME_SECRET_KEY=...       # (stored, not currently used for streaming)
```

---

## Dependencies

**System:** `ffmpeg` must be installed (`brew install ffmpeg`) — used by backend to convert webm→wav before sending to Hume.

**Python (backend/venv):** `hume==0.13.10`, `aiofiles==24.1.0`

---

## How to Run

```bash
# Kill existing servers
lsof -ti:8000,3000 | xargs kill -9 2>/dev/null

# Backend
cd backend && source venv/bin/activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Frontend (separate terminal)
cd frontend && npm run dev
```

---

## Known Issues / Notes

- Hume streaming API uses WebSocket (`wss://api.hume.ai/v0/stream/models`), not REST — raw HTTP calls will fail with auth errors
- Browser webm chunks sent without restarting the recorder are invalid (missing header) — hook now records fresh 4s clips each interval
- Hume prosody predictions on short/silent audio return 0 predictions (no speech detected) — this is expected
- `HUME_SECRET_KEY` is stored in config but not needed for the streaming API (only API key required)
