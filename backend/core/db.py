import logging
from prisma import Prisma

logger = logging.getLogger(__name__)

# Global Prisma client instance
db = Prisma()

async def connect_db():
    if not db.is_connected():
        logger.info("Connecting to Prisma database...")
        await db.connect()
        logger.info("Database connected successfully.")

async def disconnect_db():
    if db.is_connected():
        logger.info("Disconnecting from Prisma database...")
        await db.disconnect()

async def get_db() -> Prisma:
    """
    FastAPI Dependency for database sessions.
    Ensures the db is connected before returning the instance.
    """
    if not db.is_connected():
        await connect_db()
    return db
