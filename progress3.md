# Dialex Session 3 Progress

**Date:** 2026-03-28
**Branch:** ian-branch

---

## What Was Built This Session

### Goals
- Fix bugged (tiny) video frame in the debate page
- Remove POI/intervention feature entirely
- Fix transcript ordering bug when ending turn early
- Switch to a faster TTS method (edge-tts)
- Fix mic button not reappearing after skipping AI speech
- Make results page use all real data (Gemini-powered post-debate summary)

---

## Bug Fixes

### 1. Video Frame Sizing
**File:** `frontend/components/video-feed.tsx`

The video feed was rendering tiny because the component wrapped everything in a `flex-col` div with `aspect-video` on the inner container, which conflicted with the parent flex layout in `page.tsx`.

**Fix:** Removed the outer wrapper div and `aspect-video` class. The root element is now a relative container with `w-full h-full` that fills whatever space the parent gives it.

```tsx
// Before (broken)
<div className={cn("flex flex-col gap-3", className)}>
  <div className={cn("relative overflow-hidden ...", isFullscreen ? "fixed inset-4 z-50" : "aspect-video")}>
    ...
  </div>
</div>

// After (fixed)
<div className={cn(
  "relative overflow-hidden rounded-xl border border-border bg-black",
  isFullscreen ? "fixed inset-4 z-50" : "w-full h-full",
  className
)}>
  ...
</div>
```

### 2. End-Turn Transcript Ordering Bug
**Files:** `frontend/hooks/use-transcription.ts`, `frontend/app/debate/ai/page.tsx`

When clicking "End Turn" early, the AI speech transcript was inserted *before* the user's final transcript because `handleEndTurn` used a fixed 1.5s `setTimeout` which wasn't long enough for the ElevenLabs final transcript to arrive.

**Fix:** Added `waitForComplete()` to `use-transcription.ts` — a promise that resolves when the WebSocket closes after delivering the final transcript (5s safety timeout). `handleEndTurn` now awaits this before advancing rounds.

```ts
// use-transcription.ts — new method
const waitForComplete = useCallback((): Promise<void> => {
  if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => {
    completeResolversRef.current.push(resolve)
    setTimeout(() => { /* safety timeout 5s */ }, 5000)
  })
}, [])

// page.tsx — fixed handleEndTurn
const handleEndTurn = useCallback(async () => {
  handleStopSpeaking()
  await waitForComplete()  // Wait for final transcript
  advanceRound()
}, [handleStopSpeaking, waitForComplete, advanceRound])
```

### 3. Skip AI → Mic Button Disappears
**File:** `frontend/app/debate/ai/page.tsx`

When skipping AI speech, `audio.pause()` doesn't trigger `onended`/`onerror`, so the promise in `generateAndPlayAISpeech` never resolved → `advanceRound` was stuck → round index never advanced to a user turn → mic button never shown.

**Fix:** Added `audioResolveRef` that stores the pending promise's resolve function. `handleSkipAI` now calls it to unblock `advanceRound`.

```tsx
const audioResolveRef = useRef<(() => void) | null>(null)

// In generateAndPlayAISpeech:
await new Promise<void>((resolve) => {
  audioResolveRef.current = resolve
  audio.onended = () => { audioResolveRef.current = null; resolve() }
  audio.onerror = () => { audioResolveRef.current = null; resolve() }
  audio.play()
})

// In handleSkipAI:
const handleSkipAI = useCallback(() => {
  if (audioRef.current) { audioRef.current.pause(); audioRef.current = null }
  if (audioResolveRef.current) { audioResolveRef.current(); audioResolveRef.current = null }
  setIsAISpeaking(false)
  setIsGeneratingAI(false)
}, [])
```

---

## Feature Removals

### POI/Intervention System Removed
**Files:**
- `frontend/hooks/use-debate-ai.ts` — Removed `intervention` state, `checkIntervention`, `startMonitoring`, `stopMonitoring`, `dismissIntervention`, `updateTranscript`, and the 10s polling timer. Only `analyze` (coaching tips) remains.
- `frontend/app/debate/ai/page.tsx` — Removed intervention alert banner UI, all monitoring calls, the transcript sync `useEffect`, and unused imports (`AlertTriangle`, `X`).

### Fake Visual Analytics Removed
**File:** `frontend/app/debate/ai/results/page.tsx`

Removed the simulated gesture/eye contact/posture scores (random jitter from `video-feed.tsx`). The results page no longer shows the "Visual Analytics" section since there's no real vision model processing yet.

---

## New Features

### Faster TTS — edge-tts (replaces ElevenLabs TTS)
**File:** `backend/app/api/tts.py`

Replaced ElevenLabs TTS API (`eleven_turbo_v2_5`) with `edge-tts` (Microsoft Edge neural TTS).

| | ElevenLabs | edge-tts |
|---|---|---|
| Speed | ~1-3s | ~200ms |
| Cost | Paid (API key) | Free |
| Quality | High | High (Microsoft neural) |
| Voice | Rachel (female) | en-US-GuyNeural (male) |

```python
# backend/app/api/tts.py — new implementation
import edge_tts

@router.post("/speak")
async def text_to_speech(req: TTSRequest):
    communicate = edge_tts.Communicate(req.text, req.voice)
    audio_buffer = io.BytesIO()
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            audio_buffer.write(chunk["data"])
    return Response(content=audio_buffer.getvalue(), media_type="audio/mpeg")
```

> **Note:** ElevenLabs API key is still required for STT (speech-to-text transcription). Only TTS was replaced.

### Gemini Post-Debate Summary
**Files:** `backend/app/api/debate.py`, `frontend/app/debate/ai/results/page.tsx`

Added `POST /api/debate/summarize` — Gemini analyzes the full transcript and returns:
- `overall_assessment`: 2-3 sentence personalized assessment
- `strengths`: Array of 2-3 specific things done well
- `improvements`: Array of 2-3 areas for improvement
- `score`: Integer 0-100 performance score

The results page calls this on mount and displays the AI analysis with strengths (green cards) and improvements (accent cards). The overall score ring now uses the Gemini score.

```python
# backend/app/api/debate.py — new endpoint
@router.post("/summarize", response_model=SummarizeResponse)
async def summarize_debate(req: SummarizeRequest):
    # Sends full transcript + metadata to Gemini
    # Returns: overall_assessment, strengths[], improvements[], score
```

---

## Modified Files Summary

| File | Changes |
|------|---------|
| `frontend/components/video-feed.tsx` | Fixed sizing: removed wrapper + `aspect-video` |
| `frontend/hooks/use-debate-ai.ts` | Removed all intervention/POI code |
| `frontend/hooks/use-transcription.ts` | Added `waitForComplete()` for end-turn bug |
| `frontend/app/debate/ai/page.tsx` | Removed POI UI, fixed end-turn, fixed skip bug, removed fake visual data |
| `frontend/app/debate/ai/results/page.tsx` | All real data: removed fake visuals, added Gemini summary |
| `backend/app/api/tts.py` | Replaced ElevenLabs with edge-tts |
| `backend/app/api/debate.py` | Added `POST /api/debate/summarize` |
| `backend/requirements.txt` | Added `edge-tts>=6.1.0` |

---

## API Endpoints (Updated)

| Method | Path | Description |
|--------|------|-------------|
| WS | `/api/transcribe/ws` | ElevenLabs STT |
| POST | `/api/debate/analyze` | Gemini coaching tips |
| POST | `/api/debate/generate-speech` | Gemini AI opponent speech |
| POST | `/api/debate/summarize` | **NEW** Gemini post-debate summary |
| POST | `/api/tts/speak` | **CHANGED** edge-tts (was ElevenLabs) |
| POST | `/api/hume/analyze` | Hume prosody (WPM + emotions) |
| POST | `/api/rag/query` | Evidence search |
| POST | `/api/rag/seed` | Seed evidence DB |

**Removed endpoints:**
- `POST /api/debate/intervention` — POI/POO detection (feature removed)

---

## Dependencies

**New Python (backend/venv):** `edge-tts==7.2.8` + dependencies (`aiohttp`, `aiosignal`, etc.)

**System:** `ffmpeg` still required for Hume webm→wav conversion.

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

- The `/debate/live` page has a pre-existing build error (`useSearchParams` not wrapped in Suspense) — unrelated to this session's changes
- Visual analytics (gesture/eye contact/posture) are not shown on results page since no real vision model is connected yet
- edge-tts default voice is `en-US-GuyNeural` (male) — can be changed by passing `voice` in the TTS request body
- ElevenLabs API key is still needed for STT transcription
- The Gemini post-debate summary requires backend connectivity when the results page loads
