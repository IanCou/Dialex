# Dialex Project Progress

**Last Updated:** 2026-03-28
**Branch:** ian-branch
**Remote:** https://github.com/IanCou/Dialex

---

## Long-Term Instructions

- Track all progress and instructions in this progress.md document for session continuity
- **Frontend Setup:** v0 generated a template frontend. Iteratively remove template code from the frontend over time as we build out real functionality

---

## Project Overview

Dialex is a real-time AI debate helper that provides live transcription, AI coaching, evidence retrieval, and intervention detection during debate practice sessions. See `DESIGN_DOC.md` for the full design specification.

---

## Architecture

### Backend (FastAPI — Python 3.9)

```
backend/
├── app/
│   ├── api/
│   │   ├── __init__.py
│   │   ├── routes.py            # Router aggregation
│   │   ├── transcribe.py        # ElevenLabs STT via REST API (WebSocket proxy)
│   │   ├── debate.py            # Gemini 2.5 Flash — coaching tips + intervention monitor + AI speech gen
│   │   ├── tts.py               # ElevenLabs TTS — text-to-speech for AI opponent
│   │   ├── hume.py              # Hume AI — prosody analysis (WPM + emotions)
│   │   └── rag.py               # ChromaDB RAG — evidence search, ingest, seed
│   ├── core/
│   │   ├── __init__.py
│   │   └── config.py            # Pydantic settings (env vars)
│   ├── models/                  # Database models (future)
│   ├── schemas/                 # Pydantic schemas (future)
│   ├── __init__.py
│   └── main.py                  # FastAPI app entry point
├── chroma_db/                   # ChromaDB persistent vector store (gitignored)
├── .env                         # API keys (not committed)
├── .env.example                 # Env template
├── requirements.txt
└── venv/
```

### Frontend (Next.js / React)

```
frontend/
├── app/
│   ├── debate/
│   │   ├── ai/
│   │   │   ├── page.tsx         # Main AI debate page (all features integrated)
│   │   │   └── results/
│   │   │       └── page.tsx     # Post-debate analytics/results page
│   │   ├── live/
│   │   │   └── page.tsx         # Live PvP debate (mock matchmaking)
│   │   └── layout.tsx
│   ├── dashboard/
│   │   └── page.tsx             # User dashboard with stats
│   ├── leaderboard/
│   │   └── page.tsx             # ELO leaderboard
│   ├── history/
│   │   ├── page.tsx             # Debate history list
│   │   └── [id]/page.tsx        # Individual debate history
│   ├── profile/
│   │   └── page.tsx
│   ├── layout.tsx               # Root layout with navigation
│   ├── page.tsx                 # Landing page
│   └── globals.css
├── hooks/
│   ├── use-transcription.ts     # WebSocket hook → backend → ElevenLabs REST STT
│   ├── use-debate-ai.ts         # Gemini coaching tips + 10s intervention monitor
│   ├── use-rag.ts               # RAG evidence search hook
│   └── use-hume.ts              # Hume prosody analysis — real WPM + emotions
├── components/
│   ├── video-feed.tsx           # Webcam feed with WebSocket streaming to backend
│   ├── audio-waveform.tsx       # Audio visualizer
│   ├── emotion-indicator.tsx    # Emotion/pacing indicators
│   ├── skill-radar.tsx          # Radar chart for skills
│   ├── navigation.tsx           # App navigation
│   ├── theme-provider.tsx
│   └── ui/                      # shadcn/ui components
└── next.config.mjs
```

---

## Implemented Features

### 1. Transcription Engine (ElevenLabs)
- **Backend:** `backend/app/api/transcribe.py`
- **Frontend:** `frontend/hooks/use-transcription.ts`
- **How it works:** Browser captures mic audio via MediaRecorder → sends binary chunks over WebSocket to backend → backend accumulates full audio buffer → sends to ElevenLabs REST STT API every ~3s for interim transcription → final transcription on stop
- **Note:** Uses REST API (`/v1/speech-to-text`), not WebSocket streaming, for broader plan compatibility

### 2. Debate Intelligence (Gemini 2.5 Flash)
- **Backend:** `backend/app/api/debate.py`
- **Frontend:** `frontend/hooks/use-debate-ai.ts`
- **Endpoints:**
  - `POST /api/debate/analyze` — Takes full transcript, returns 3 coaching tips (good/suggestion/warning) + per-entry feedback
  - `POST /api/debate/intervention` — Checks for Point of Order (POO) or Point of Information (POI) opportunities
- **How it works:** After each finalized user transcript entry, the frontend calls `/analyze`. The intervention monitor polls `/intervention` every 10 seconds. Both send the full transcript + topic + side to Gemini for contextual analysis.

### 3. Knowledge Retrieval (RAG with ChromaDB)
- **Backend:** `backend/app/api/rag.py`
- **Frontend:** `frontend/hooks/use-rag.ts`
- **Endpoints:**
  - `POST /api/rag/query` — Semantic search against the vector store
  - `POST /api/rag/ingest` — Add text evidence
  - `POST /api/rag/upload` — Upload a text file (splits by paragraph)
  - `POST /api/rag/seed` — Seeds 20 pre-built debate evidence entries
  - `GET /api/rag/stats` — Collection size
- **Seeded evidence covers:** AI regulation, UBI trials, social media studies, nuclear energy, crypto, space exploration, debate techniques, parliamentary procedure rules

### 4. Real-time Intervention Monitor
- **Backend:** `POST /api/debate/intervention` (in `debate.py`)
- **Frontend:** 10-second interval in `use-debate-ai.ts`
- **UI:** Animated alert banner at top of page (POO = red, POI = amber) with reason + suggested action. Auto-dismisses after 10 seconds.

### 5. Vision / Video Feed
- **Frontend:** `frontend/components/video-feed.tsx`
- **How it works:** Captures webcam at 5fps → mirrors via canvas → streams video chunks over WebSocket to backend `/stream` endpoint → silently accumulates gesture/eye contact/posture scores during debate → shown on post-debate results page
- **Results page:** `frontend/app/debate/ai/results/page.tsx` — reads analytics from localStorage after debate ends

### 6. AI Debate Page (Main Interface)
- **File:** `frontend/app/debate/ai/page.tsx`
- **Layout:** 3-column during debate:
  - Left: Video feed + Hume voice analysis (WPM + emotions) + waveform + mic controls
  - Center: Live transcript with interim text + per-entry Gemini feedback annotations
  - Right: Round progress tracker + AI Tips panel (Gemini-powered) + Evidence Search (RAG)
- **Pre-debate:** Topic selection + side selection + difficulty dropdown + round structure preview
- **Debate rounds:** Opening (3min) → AI Opening → Rebuttal (2min) → AI Rebuttal → Closing (1min) → AI Closing
- **AI opponent:** Gemini generates speech text → added to transcript → played via ElevenLabs TTS
- **Zero dummy data:** All WPM, emotions, and AI responses are real API-driven

---

## API Endpoints Summary

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Welcome message |
| GET | `/health` | Health check |
| GET | `/api/` | API root |
| GET | `/api/ping` | Ping |
| WS | `/api/transcribe/ws` | Audio transcription proxy |
| POST | `/api/debate/analyze` | Gemini debate coaching |
| POST | `/api/debate/intervention` | POO/POI detection |
| POST | `/api/debate/generate-speech` | Gemini AI opponent speech generation |
| POST | `/api/tts/speak` | ElevenLabs text-to-speech |
| POST | `/api/hume/analyze` | Hume prosody analysis (WPM + emotions) |
| POST | `/api/rag/query` | Evidence search |
| POST | `/api/rag/ingest` | Add evidence |
| POST | `/api/rag/upload` | Upload evidence file |
| POST | `/api/rag/seed` | Seed default evidence |
| GET | `/api/rag/stats` | Collection stats |

---

## Environment Variables

```
# backend/.env
ELEVENLABS_API_KEY=...         # ElevenLabs API key (STT + TTS)
GEMINI_API_KEY=...             # Google Gemini API key
HUME_API_KEY=...               # Hume AI API key (prosody/WPM)
DATABASE_URL=sqlite:///./dialex.db
CHROMA_PERSIST_DIR=./chroma_db
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173
```

---

## How to Run

### Backend
```bash
cd backend
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

App: http://localhost:3000 | API docs: http://localhost:8000/docs

---

## Git History (ian-branch)

- `4ab221b` Merge video-streaming branch: combine video feed with AI features
- `f433b67` Add Gemini debate intelligence, RAG evidence search, and intervention monitor
- `2163db9` Send videos to backend (from video-streaming)
- `81e7ce6` Reformat debate AI page (from video-streaming)
- `9681729` Remove live analytics, show after debate (from video-streaming)
- `aae80a2` Add basic camera functionality (from video-streaming)
- `f6c9f94` Setup Backend Framework
- `e4a0bf0` init3
- `5049d04` Frontend

---

## Important Notes & Decisions

- **Gemini model:** Using `gemini-2.5-flash` (set in `debate.py`)
- **ElevenLabs:** Uses REST API not WebSocket streaming (WebSocket returned 403 on Creator plan)
- **Python version:** Backend runs on Python 3.9 — avoid `X | Y` union syntax, use `Optional[X]` / `List[X]` from `typing`
- **Transcription approach:** Backend accumulates full WebM audio buffer and sends entire file to REST API for each interim/final transcription. Works because WebM chunks after the first lack headers.
- **RAG auto-seeds** on first debate start via `POST /api/rag/seed`
- **Free-tier Gemini quota** can exhaust quickly — if you see 429 errors, wait for daily reset or enable billing
- **ElevenLabs TTS:** Uses `eleven_turbo_v2_5` model with "Rachel" voice (voice_id `21m00Tcm4TlvDq8ikWAM`)
- **Hume API key required** for WPM/emotion analysis — add to `backend/.env` as `HUME_API_KEY=...`
- **Debate rounds:** Structured as Opening (3min) → AI Opening → Rebuttal (2min) → AI Rebuttal → Closing (1min) → AI Closing. Timers count down for user rounds; AI rounds auto-play.

---

## Next Steps

- Wire video streaming backend endpoint (`/stream`) to actual vision model processing
- Connect dashboard/leaderboard/history to real database instead of mock data
- Add post-debate summary generation via Gemini
- Multi-language support
- User authentication
- Add Hume API key to .env for prosody analysis
