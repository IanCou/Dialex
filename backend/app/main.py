import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.database import connect_db, close_db
from app.api import routes
from app.api.live import matchmaking_loop


@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_db()
    mm_task = asyncio.create_task(matchmaking_loop())
    yield
    mm_task.cancel()
    try:
        await mm_task
    except asyncio.CancelledError:
        pass
    await close_db()


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Dialex API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(routes.router, prefix="/api")

@app.get("/")
async def root():
    return {"message": "Welcome to Dialex API", "version": settings.VERSION}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}
