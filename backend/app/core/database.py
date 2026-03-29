import certifi
from motor.motor_asyncio import AsyncIOMotorClient
from beanie import init_beanie
from app.core.config import settings

client: AsyncIOMotorClient = None


async def connect_db():
    global client
    client = AsyncIOMotorClient(settings.MONGODB_URL, tlsCAFile=certifi.where())
    # Import document models here to avoid circular imports
    from app.models.user import User
    from app.models.debate_result import DebateResult
    from app.models.debate import Debate

    await init_beanie(
        database=client[settings.MONGODB_DB_NAME],
        document_models=[User, DebateResult, Debate],
    )


async def close_db():
    global client
    if client:
        client.close()
