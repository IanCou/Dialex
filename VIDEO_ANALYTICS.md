# Feature Spec: Timestamped AI Video Analytics (Post-Debate)

## Overview

After a debate with the AI ends, process the recorded session to produce a list of timestamped feedback items anchored to the video. Display these in the post-debate review UI alongside a seekable video player.

**Scope**: Backend pipeline + Frontend review UI.  
**Do not modify**: WebRTC signaling, matchmaking, or live Hume AI streaming logic.

---

## Existing Context (Read Before Starting)

- **Stack**: FastAPI + Beanie/Motor (MongoDB Atlas), Next.js 16 + React 19 + Tailwind CSS 4 + Recharts + Framer Motion.
- **AI**: Google Gemini API (argument analysis), Hume AI (expression data already collected), ElevenLabs (STT).
- **Video stream**: MediaStream API at 5fps WebM via WebSockets during debate.
- **Transcript**: Already generated in 10-second chunks with timestamps during the debate via ElevenLabs STT.
- **Existing data collected**: gesture score, eye contact %, posture — stored in MongoDB per debate session.
- **Entry points**:
  - `backend/app/main.py` — FastAPI entry
  - `backend/app/api/` — existing routers (auth, debate, hume, streaming)
  - `backend/app/core/database.py` — DB connection
  - `frontend/components/debate-arena.tsx` — main debate UI
  - `frontend/app/` — Next.js App Router

---

## Data Models

### MongoDB: `TranscriptChunk` (new embedded model on Debate)
```python
class TranscriptChunk(BaseModel):
    start_ms: int        # e.g. 0, 10000, 20000
    end_ms: int          # start_ms + 10000
    text: str            # ElevenLabs STT output for this window
```

### MongoDB: `FeedbackItem` (new embedded model on Debate)
```python
class FeedbackItem(BaseModel):
    timestamp_ms: int
    category: Literal["argument_quality", "body_language", "logical_fallacy", "missed_rebuttal"]
    severity: Literal["info", "warning", "critical"]
    note: str
    transcript_ref: str  # the chunk text that triggered this
```

### Update existing `Debate` Beanie document
Add these fields to the existing `Debate` model in `backend/app/models/debate.py`:
```python
transcript_chunks: list[TranscriptChunk] = []
feedback_items: list[FeedbackItem] = []
video_url: str | None = None          # S3/R2 URL or local path
analytics_status: Literal["pending", "processing", "complete", "error"] = "pending"
```

---

## Backend Implementation

### Step 1 — Save transcript chunks during debate

In the existing WebSocket handler that receives ElevenLabs STT output (`backend/app/api/streaming.py` or equivalent):

- Each time a 10-second chunk is finalized, append a `TranscriptChunk` to the active `Debate` document.
- Use `await debate.update({"$push": {"transcript_chunks": chunk.dict()}})`.
- Ensure `start_ms` is computed as `chunk_index * 10000` relative to `debate.started_at`.

### Step 2 — Save video on debate end

When the debate ends (existing "End Debate" control):

1. Client-side: stop `MediaRecorder`, collect the full WebM blob, POST it to a new endpoint.
2. Store the video. For now, save to `/tmp/dialex_recordings/{debate_id}.webm` (swap for S3/R2 in production).
3. Set `debate.video_url` to the file path/URL and save.

**New endpoint** — add to `backend/app/api/debate.py`:
```
POST /api/debate/{debate_id}/upload-recording
Content-Type: multipart/form-data
Body: file (WebM blob)
Response: { "video_url": str }
```

### Step 3 — Trigger analytics pipeline

After video is saved, enqueue analysis. Use **FastAPI BackgroundTasks** (no new infrastructure needed):

```python
@router.post("/{debate_id}/upload-recording")
async def upload_recording(debate_id: str, file: UploadFile, background_tasks: BackgroundTasks):
    # save file, update debate.video_url
    background_tasks.add_task(run_video_analytics, debate_id)
    return {"video_url": video_url}
```

### Step 4 — `run_video_analytics` function

Create `backend/app/services/video_analytics.py`:

```python
async def run_video_analytics(debate_id: str):
    """
    For each transcript chunk, extract a representative video frame,
    call Gemini with (transcript text + frame + Hume expression snapshot),
    parse structured feedback, save to MongoDB.
    """
```

**Logic inside `run_video_analytics`**:

1. Fetch the `Debate` document. Set `analytics_status = "processing"`.
2. Load the WebM file from `debate.video_url`.
3. For each `TranscriptChunk` in `debate.transcript_chunks`:
   a. Extract one frame at `chunk.start_ms + 5000` (midpoint) using `ffmpeg-python`.  
      Command: `ffmpeg -ss {ms/1000} -i {video_path} -frames:v 1 -f image2 {frame_path}`
   b. Fetch Hume expression snapshot for this time window from MongoDB (already stored).
   c. Call Gemini (see prompt below).
   d. Parse response into `FeedbackItem`. Append to `debate.feedback_items`.
4. Set `analytics_status = "complete"`. Save debate.

**Gemini call** (use `google-generativeai` SDK, model `gemini-1.5-flash`):
```python
import google.generativeai as genai
import PIL.Image

model = genai.GenerativeModel("gemini-1.5-flash")
frame_image = PIL.Image.open(frame_path)

prompt = f"""
You are analyzing a segment of a competitive debate. Return ONLY valid JSON — no markdown, no preamble.

Transcript ({chunk.start_ms}ms - {chunk.end_ms}ms):
\"\"\"{chunk.text}\"\"\"

Hume expression data: {hume_snapshot}

Respond with a JSON object:
{{
  "timestamp_ms": {chunk.start_ms},
  "category": one of ["argument_quality", "body_language", "logical_fallacy", "missed_rebuttal"],
  "severity": one of ["info", "warning", "critical"],
  "note": "one concise sentence of actionable feedback",
  "transcript_ref": "direct quote from transcript that triggered this feedback"
}}

If this segment has no notable feedback, return null.
"""

response = model.generate_content([prompt, frame_image])
```

Parse with:
```python
import json
raw = response.text.strip()
if raw.lower() == "null":
    continue
item = FeedbackItem(**json.loads(raw))
```

### Step 5 — Polling endpoint

Add to `backend/app/api/debate.py`:
```
GET /api/debate/{debate_id}/analytics
Response: {
  "status": "pending" | "processing" | "complete" | "error",
  "feedback_items": [ ...FeedbackItem list... ],
  "video_url": str
}
```

---

## Frontend Implementation

### New page: `frontend/app/debate/[id]/review/page.tsx`

This is the post-debate review screen. It has two panels:

**Left panel — Video Player**
- `<video>` element pointed at `video_url` (from API).
- Implement a custom seekable progress bar with colored tick marks at each `feedback_item.timestamp_ms`.
- Clicking a tick seeks the video to that timestamp (`videoRef.current.currentTime = timestamp_ms / 1000`).

**Right panel — Feedback Timeline**
- Scrollable list of `FeedbackItem` cards, sorted by `timestamp_ms`.
- Each card shows: formatted timestamp (`MM:SS`), severity badge (color-coded: info=blue, warning=amber, critical=red), category label, and `note` text.
- Clicking a card seeks the video to that timestamp (same seek logic as tick marks).
- Highlight the active card as the video plays (compare `video.currentTime * 1000` to item timestamps).

**Loading state**
- Poll `GET /api/debate/{id}/analytics` every 3 seconds while `status !== "complete"`.
- Show a progress indicator while `status === "processing"`.

**Component structure**:
```
ReviewPage
├── useAnalytics(debateId)        ← custom hook, handles polling
├── VideoPlayer
│   ├── <video> element
│   └── FeedbackSeekBar           ← progress bar with timestamp ticks
└── FeedbackTimeline
    └── FeedbackCard[]
```

**`useAnalytics` hook skeleton**:
```typescript
function useAnalytics(debateId: string) {
  const [data, setData] = useState<AnalyticsResponse | null>(null);

  useEffect(() => {
    const poll = async () => {
      const res = await fetch(`/api/debate/${debateId}/analytics`);
      const json = await res.json();
      setData(json);
      if (json.status !== "complete" && json.status !== "error") {
        setTimeout(poll, 3000);
      }
    };
    poll();
  }, [debateId]);

  return data;
}
```

---

## Dependencies to Install

**Backend**:
```bash
pip install ffmpeg-python Pillow google-generativeai
```
Ensure `ffmpeg` binary is available on the system (`brew install ffmpeg` / `apt install ffmpeg`).

**Frontend**: No new dependencies. Uses existing `<video>` API, Tailwind, and Framer Motion.

---

## File Checklist

| Action | File |
|---|---|
| Create | `backend/app/services/video_analytics.py` |
| Modify | `backend/app/models/debate.py` — add new fields |
| Modify | `backend/app/api/debate.py` — add 2 new endpoints |
| Modify | `backend/app/api/streaming.py` — save transcript chunks |
| Modify | `frontend/components/debate-arena.tsx` — POST recording blob on end |
| Create | `frontend/app/debate/[id]/review/page.tsx` |
| Create | `frontend/components/review/VideoPlayer.tsx` |
| Create | `frontend/components/review/FeedbackTimeline.tsx` |
| Create | `frontend/components/review/FeedbackSeekBar.tsx` |
| Create | `frontend/hooks/useAnalytics.ts` |

---

## Constraints & Edge Cases

- **Windows SSL**: Any new MongoDB calls must go through the existing `database.py` connection (already has `certifi` fix). Do not open new Motor clients.
- **Null feedback**: Gemini may return `null` for low-activity segments — skip these, do not insert into `feedback_items`.
- **Empty transcript**: If `debate.transcript_chunks` is empty when analytics is triggered, set `analytics_status = "error"` and return early.
- **Frame extraction failures**: Wrap `ffmpeg` calls in try/except. On failure, skip that chunk (do not abort entire pipeline).
- **Video storage**: `/tmp/` path is for local dev only. Add a `VIDEO_STORAGE_PATH` env variable and reference it everywhere — swap value for S3/R2 URL in production without code changes.
