from typing import List, Optional

from pydantic import computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        case_sensitive=True,
        env_file=".env",
        env_ignore_empty=True,
        extra="ignore",
    )

    PROJECT_NAME: str = "Dialex"
    VERSION: str = "0.1.0"
    API_V1_STR: str = "/api/v1"

    # Hume AI
    HUME_API_KEY: Optional[str] = None

    # CORS — stored as a plain string so pydantic-settings never attempts
    # JSON-decoding it.  Accepts either a JSON array or a comma-separated list.
    # e.g.  ALLOWED_ORIGINS=http://localhost:3000,https://yourdomain.com
    # e.g.  ALLOWED_ORIGINS=["http://localhost:3000","https://yourdomain.com"]
    ALLOWED_ORIGINS: str = (
        "http://localhost:3000,"
        "http://localhost:5173,"
        "http://127.0.0.1:3000,"
        "http://127.0.0.1:5173"
    )

    @computed_field
    @property
    def cors_origins(self) -> List[str]:
        """Return ALLOWED_ORIGINS as a list, supporting both JSON and CSV formats."""
        value = self.ALLOWED_ORIGINS.strip()
        if not value:
            return [
                "http://localhost:3000",
                "http://localhost:5173",
                "http://127.0.0.1:3000",
                "http://127.0.0.1:5173",
            ]
        # Try JSON array first (e.g. '["http://localhost:3000"]')
        if value.startswith("["):
            import json

            try:
                parsed = json.loads(value)
                if isinstance(parsed, list):
                    return [str(o).strip() for o in parsed if str(o).strip()]
            except json.JSONDecodeError:
                pass
        # Fall back to comma-separated string
        return [origin.strip() for origin in value.split(",") if origin.strip()]

    # Database
    DATABASE_URL: str = "sqlite:///./dialex.db"


settings = Settings()
