# Dialex Session 4 Progress

**Date:** 2026-03-29
**Branch:** ian-branch

---

## What Was Built This Session

### Goals
- Fix the broken WPM (Words Per Minute) calculation (was displaying 0 or inaccurate values)
- Merge features from the `farhan-additional-features` branch without breaking existing code
- Implement user authentication & persistence
- Add the Gemini Vision-powered handwritten notes analysis feature

---

## Bug Fixes

### 1. Real-time WPM Calculation Fixes
**Files:** `frontend/hooks/use-hume.ts`, `frontend/app/debate/ai/page.tsx`

The WPM calculation was broken in two ways: it averaged cumulative words over total debate time (causing the number to dilute and drop during AI turns), and the transcription array only updated when a final transcript was received.

**Fixes:**
1. **Sliding Window WPM:** Modified `use-hume.ts` to track `deltaWords` (only new words spoken in the last 5-second interval). The backend formula `(word_count / duration) * 60` now receives exactly the delta words and the 5s interval duration. During silence, the frontend preserves the last known active WPM.
2. **Interim Text Integration:** Modified `getTranscriptText` in `page.tsx` to concatenate the live `interimText` with the finalized transcripts. This ensures words are counted immediately as they are spoken, rather than waiting for the user's turn to end.

---

## 🛠 Feature Integration: `farhan-additional-features`

*Attempted an automated `git merge`, but encountered significant conflicts with our recent bug fixes. Reverted the merge and manually ported the features over.*

### 1. User Authentication System
**Files:** `backend/app/api/auth.py`, `backend/app/models/user.py`, `backend/app/schemas/user.py`, `backend/app/core/database.py`, `frontend/app/login/page.tsx`, `frontend/components/navigation.tsx`

- Added `POST /api/auth/login` and `POST /api/auth/register` endpoints.
- Originally implemented using MongoDB Atlas + Beanie ODM. However, due to persistent `TLSV1_ALERT_INTERNAL_ERROR` issues on macOS Python environments (even after upgrading to Python 3.13 / OpenSSL 3.6), MongoDB Atlas was bypassed to unblock development.
- **Hackathon Workaround:** Implemented a drop-in local JSON-backed datastore (`users_db.json`) inside the `User` model, mimicking the Beanie ODM interface so the endpoints work perfectly without requiring an external database connection.
- Added a full React login page with Tabs, storing the authenticated user in `localStorage`.
- Updated `navigation.tsx` to be auth-aware (hiding links when logged out, calculating rank strings from ELO, showing user names/avatars).

### 2. AI Handwritten Prep Note Analyzer
**Files:** `backend/app/api/notes.py`, `frontend/hooks/use-notes.ts`, `frontend/app/debate/ai/page.tsx`

- Added `POST /api/notes/analyze` endpoint.
- Uses **Gemini 2.5 Flash Vision** to process an uploaded image of a student's handwritten debate notes.
- Prompts Gemini to perform 4 tasks:
  1. Full OCR transcription
  2. Argument extraction (claims + evidence + strength rating)
  3. Debate strategy analysis (evaluating structure, logic, counter-arguments)
  4. Overall coach assessment and preparation rating
- Enforces strict JSON return schema from Gemini.
- Added a note upload dropzone in the pre-debate configuration view.
- Added a persistent "Parsed Notes Reference" card in the right column during the live debate, showing extracted claims and the full transcription side-by-side with RAG evidence.

---

## API Endpoints (Updated)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | **NEW** Register user (local JSON) |
| POST | `/api/auth/login` | **NEW** Login user (local JSON) |
| POST | `/api/notes/analyze` | **NEW** Gemini vision note parser |
| WS | `/api/transcribe/ws` | ElevenLabs STT |
| POST | `/api/debate/analyze` | Gemini coaching tips |
| POST | `/api/debate/generate-speech` | Gemini AI opponent speech |
| POST | `/api/debate/summarize` | Gemini post-debate summary |
| POST | `/api/tts/speak` | edge-tts text-to-speech |
| POST | `/api/hume/analyze` | Hume prosody (WPM + emotions) |
| POST | `/api/rag/query` | Evidence search |
| POST | `/api/rag/seed` | Seed evidence DB |

---

## Dependencies Updated

**Python:**
- Removed `motor`, `beanie` (bypassed for local JSON)
- Added `email-validator>=2.0.0` (required for Pydantic `EmailStr`)

---

## Known Issues / Notes
- The `/debate/live` page has a pre-existing build error (`useSearchParams` not wrapped in Suspense)
- The MongoDB Atlas connection string is still in `.env`, but is ignored by the local JSON bypass in `database.py`. If a real MongoDB cluster is needed later, the macOS Python SSL issue must be resolved via Docker or a Linux environment.
