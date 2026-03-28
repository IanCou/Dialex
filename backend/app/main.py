from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import routes
from app.core.config import settings

app = FastAPI(
    title=settings.PROJECT_NAME, version=settings.VERSION, description="Dialex API"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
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
