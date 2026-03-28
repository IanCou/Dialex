import asyncio
import os
import tempfile
import time
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from hume import HumeClient
from hume.expression_measurement.batch.types import Models, Prosody
from pydantic import BaseModel

load_dotenv()

app = FastAPI(
    title="Dialex API",
    description="Backend API for the Dialex AI Debate Helper. Handles audio/video transcription via Hume AI.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],  # Next.js dev server
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Pydantic response models
# ---------------------------------------------------------------------------


class TranscriptSegment(BaseModel):
    text: str
    start_time: Optional[float] = None
    end_time: Optional[float] = None
    top_emotions: list[dict] = []


class TranscriptResponse(BaseModel):
    job_id: str
    status: str
    segments: list[TranscriptSegment]
    full_transcript: str


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

ALLOWED_AUDIO_TYPES = {
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/wave",
    "audio/x-wav",
    "audio/ogg",
    "audio/webm",
    "audio/mp4",
    "audio/aac",
    "audio/flac",
}

ALLOWED_VIDEO_TYPES = {
    "video/mp4",
    "video/webm",
    "video/ogg",
    "video/quicktime",
    "video/x-msvideo",
    "video/mpeg",
}


def _get_hume_client() -> HumeClient:
    api_key = os.getenv("HUME_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=500,
            detail="HUME_API_KEY environment variable is not set.",
        )
    return HumeClient(api_key=api_key)


def _poll_until_complete(
    client: HumeClient, job_id: str, poll_interval: float = 3.0, timeout: float = 300.0
) -> str:
    """
    Synchronously poll the Hume batch job until it reaches COMPLETED or FAILED.
    Returns the final status string.
    """
    elapsed = 0.0
    while elapsed < timeout:
        job_details = client.expression_measurement.batch.get_job_details(id=job_id)
        status = job_details.state.status

        if status in ("COMPLETED", "FAILED"):
            return status

        time.sleep(poll_interval)
        elapsed += poll_interval

    return "TIMEOUT"


def _extract_transcript(predictions) -> tuple[list[TranscriptSegment], str]:
    """
    Walk the Hume prediction tree and pull out prosody (speech) segments with
    transcribed text and top-3 emotion scores.
    """
    segments: list[TranscriptSegment] = []

    for result in predictions:
        if not result.results or not result.results.predictions:
            continue

        for file_prediction in result.results.predictions:
            prosody_model = file_prediction.models.prosody
            if not prosody_model or not prosody_model.grouped_predictions:
                continue

            for group in prosody_model.grouped_predictions:
                for prediction in group.predictions:
                    text = prediction.text or ""
                    if not text.strip():
                        continue

                    top_emotions = [
                        {"name": e.name, "score": round(e.score, 4)}
                        for e in sorted(
                            prediction.emotions, key=lambda e: e.score, reverse=True
                        )[:3]
                    ]

                    # Time offsets (seconds) – present on utterance-level predictions
                    start_time = getattr(prediction, "time", None)
                    if start_time is not None:
                        # 'time' is a TimeInterval object with begin / end in ms
                        end_ms = getattr(start_time, "end", None)
                        begin_ms = getattr(start_time, "begin", None)
                        start_sec = begin_ms / 1000.0 if begin_ms is not None else None
                        end_sec = end_ms / 1000.0 if end_ms is not None else None
                    else:
                        start_sec = None
                        end_sec = None

                    segments.append(
                        TranscriptSegment(
                            text=text,
                            start_time=start_sec,
                            end_time=end_sec,
                            top_emotions=top_emotions,
                        )
                    )

    full_transcript = " ".join(seg.text for seg in segments).strip()
    return segments, full_transcript


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------


@app.get("/", tags=["Health"])
def root():
    """Health-check endpoint."""
    return {"message": "Dialex API is running."}


@app.get("/health", tags=["Health"])
def health():
    return {"status": "ok"}


@app.post("/transcribe", response_model=TranscriptResponse, tags=["Transcription"])
async def transcribe(
    audio: Optional[UploadFile] = File(
        None, description="Audio file from the frontend recording"
    ),
    video: Optional[UploadFile] = File(
        None, description="Video file from the frontend recording"
    ),
    granularity: str = Form(
        "utterance",
        description="Hume prosody granularity: 'word', 'utterance', or 'sentence'",
    ),
):
    """
    Accept an audio file and/or a video file from the frontend, submit them to
    Hume AI's Expression Measurement batch API with the Prosody model enabled,
    poll until the job is done, and return a structured transcript with per-segment
    emotion scores.

    At least one of `audio` or `video` must be provided.
    """

    if audio is None and video is None:
        raise HTTPException(
            status_code=400,
            detail="At least one of 'audio' or 'video' must be provided.",
        )

    valid_granularities = {"word", "utterance", "sentence"}
    if granularity not in valid_granularities:
        raise HTTPException(
            status_code=400,
            detail=f"'granularity' must be one of {valid_granularities}.",
        )

    # Validate MIME types
    if audio is not None and audio.content_type not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported audio type '{audio.content_type}'. Allowed: {ALLOWED_AUDIO_TYPES}",
        )

    if video is not None and video.content_type not in ALLOWED_VIDEO_TYPES:
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported video type '{video.content_type}'. Allowed: {ALLOWED_VIDEO_TYPES}",
        )

    client = _get_hume_client()

    # Write uploaded files to a temp directory and collect their paths so we
    # can pass them to Hume's local file upload endpoint.
    tmp_paths: list[Path] = []

    with tempfile.TemporaryDirectory() as tmp_dir:
        tmp_dir_path = Path(tmp_dir)

        if audio is not None:
            suffix = Path(audio.filename or "audio.webm").suffix or ".webm"
            audio_path = tmp_dir_path / f"audio{suffix}"
            audio_path.write_bytes(await audio.read())
            tmp_paths.append(audio_path)

        if video is not None:
            suffix = Path(video.filename or "video.webm").suffix or ".webm"
            video_path = tmp_dir_path / f"video{suffix}"
            video_path.write_bytes(await video.read())
            tmp_paths.append(video_path)

        # Submit the batch inference job with the Prosody (speech transcription) model
        try:
            job_id = (
                client.expression_measurement.batch.start_inference_job_from_local_file(
                    file=[str(p) for p in tmp_paths],
                    models=Models(
                        prosody=Prosody(granularity=granularity),
                    ),
                )
            )
        except Exception as exc:
            raise HTTPException(
                status_code=502, detail=f"Failed to submit Hume job: {exc}"
            ) from exc

        # Poll for completion (runs in a thread pool so we don't block the event loop)
        final_status = await asyncio.get_event_loop().run_in_executor(
            None, _poll_until_complete, client, job_id
        )

        if final_status == "FAILED":
            raise HTTPException(status_code=502, detail=f"Hume job {job_id} failed.")

        if final_status == "TIMEOUT":
            raise HTTPException(
                status_code=504,
                detail=f"Hume job {job_id} did not complete within the timeout window.",
            )

        # Retrieve and parse predictions
        try:
            predictions = client.expression_measurement.batch.get_job_predictions(
                id=job_id
            )
        except Exception as exc:
            raise HTTPException(
                status_code=502, detail=f"Failed to retrieve Hume predictions: {exc}"
            ) from exc

        segments, full_transcript = _extract_transcript(predictions)

    return TranscriptResponse(
        job_id=job_id,
        status=final_status,
        segments=segments,
        full_transcript=full_transcript,
    )


# ---------------------------------------------------------------------------
# Entry point (for local development)
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
