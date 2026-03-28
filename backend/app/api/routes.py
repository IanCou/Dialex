from fastapi import APIRouter

router = APIRouter()

@router.get("/")
async def api_root():
    return {"message": "Dialex API endpoints"}

@router.get("/ping")
async def ping():
    return {"message": "pong"}
