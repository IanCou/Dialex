"""
MongoDB Atlas integration with graceful fallback.
If MongoDB connection fails, collections will be None and callers
should fall back to the local JSON datastore.
"""
import logging
from typing import Optional

from app.core.config import settings

logger = logging.getLogger(__name__)

_db = None
users_collection = None
debates_collection = None


def _init_mongo():
    global _db, users_collection, debates_collection
    try:
        from pymongo import MongoClient

        client = MongoClient(
            settings.MONGODB_URL,
            tlsAllowInvalidCertificates=True,  # Hackathon workaround for macOS TLS
            serverSelectionTimeoutMS=3000,
        )
        # Test connection
        client.admin.command("ping")
        _db = client[settings.MONGODB_DB_NAME]
        users_collection = _db["users"]
        debates_collection = _db["debates"]
        logger.info("MongoDB Atlas connected successfully (db=%s)", settings.MONGODB_DB_NAME)
    except Exception as exc:
        logger.warning("MongoDB connection failed, using local JSON fallback: %s", exc)
        users_collection = None
        debates_collection = None


# Auto-init on import
_init_mongo()
