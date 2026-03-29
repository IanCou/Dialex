import logging

logger = logging.getLogger(__name__)

async def connect_db():
    logger.info("Using local JSON-backed auth store instead of MongoDB")

async def close_db():
    pass
