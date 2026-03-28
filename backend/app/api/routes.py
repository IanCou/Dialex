from fastapi import APIRouter

from app.api import hume, stream

router = APIRouter()


@router.get("/")
async def api_root():
    return {"message": "Dialex API endpoints"}


@router.get("/ping")
async def ping():
    return {"message": "pong"}


router.include_router(hume.router, tags=["Transcription"])
router.include_router(stream.router, tags=["Streaming"])
