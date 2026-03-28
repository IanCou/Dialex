import asyncio
import tempfile
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from hume.expression_measurement.batch.types import Models, Prosody

from app.core.hume import (
    ALLOWED_AUDIO_TYPES,
    ALLOWED_VIDEO_TYPES,
    VALID_GRANULARITIES,
    extract_transcript,
    get_hume_client,
    poll_until_complete,
)
from app.schemas.hume import TranscriptResponse

router = APIRouter()


@router.post("/transcribe", response_model=TranscriptResponse, tags=["Transcription"])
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
    Accept an audio file and/or a video file, submit them to Hume AI's Expression
    Measurement batch API with the Prosody model enabled, poll until the job
    completes, and return a structured transcript with per-segment emotion scores.

    At least one of `audio` or `video` must be provided.
    """
    if audio is None and video is None:
        raise HTTPException(
            status_code=400,
            detail="At least one of 'audio' or 'video' must be provided.",
        )

    if granularity not in VALID_GRANULARITIES:
        raise HTTPException(
            status_code=400,
            detail=f"'granularity' must be one of {VALID_GRANULARITIES}.",
        )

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

    client = get_hume_client()

    with tempfile.TemporaryDirectory() as tmp_dir:
        tmp_dir_path = Path(tmp_dir)
        tmp_paths: list[Path] = []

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

        # Poll for completion in a thread pool so the event loop is not blocked
        final_status = await asyncio.get_event_loop().run_in_executor(
            None, poll_until_complete, client, job_id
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

        segments, full_transcript = extract_transcript(predictions)

    return TranscriptResponse(
        job_id=job_id,
        status=final_status,
        segments=segments,
        full_transcript=full_transcript,
    )
