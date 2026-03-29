from fastapi import APIRouter
from app.api import transcribe, debate, rag, review, tts, hume

router = APIRouter()

router.include_router(transcribe.router, tags=["transcription"])
router.include_router(debate.router)
router.include_router(rag.router)
router.include_router(review.router)
router.include_router(tts.router)
router.include_router(hume.router)


@router.get("/")
async def api_root():
    return {"message": "Dialex API endpoints"}


@router.get("/ping")
async def ping():
    return {"message": "pong"}
