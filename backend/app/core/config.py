from typing import List

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    PROJECT_NAME: str = "Dialex"
    VERSION: str = "0.1.0"
    API_V1_STR: str = "/api/v1"

    # CORS – stored as comma-separated string in .env
    ALLOWED_ORIGINS: str = "http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000,http://127.0.0.1:5173"

    # ElevenLabs
    ELEVENLABS_API_KEY: str = ""

    # Google Gemini
    GEMINI_API_KEY: str = ""

    # Hume AI (Expression Measurement)
    HUME_API_KEY: str = ""
    HUME_SECRET_KEY: str = ""

    # Database
    DATABASE_URL: str = "sqlite:///./dialex.db"

    # MongoDB (Atlas)
    MONGODB_URL: str = "mongodb://localhost:27017"
    MONGODB_DB_NAME: str = "dialex"

    # ChromaDB
    CHROMA_PERSIST_DIR: str = "./chroma_db"

    K2_API_URL: str = ""
    K2_API_KEY: str = ""
    LAVA_API_KEY: str = ""

    # Video recordings storage
    VIDEO_STORAGE_PATH: str = "./recordings"

    @property
    def allowed_origins_list(self) -> List[str]:
        return [s.strip() for s in self.ALLOWED_ORIGINS.split(",") if s.strip()]

    class Config:
        case_sensitive = True
        env_file = ".env"


settings = Settings()
