import asyncio
import logging
from typing import List, Any
from backend.core.db import get_db

logger = logging.getLogger(__name__)

async def log_scan_event(
    user_id: str,
    org_id: str,
    model: str,
    original_intent: str,
    confidence_score: float,
    action_taken: str,
    matched_patterns: Any,
    token_count_in: int = 0,
    token_count_out: int = 0,
    cost_usd: float = 0.0,
):
    """
    Asynchronously writes incident logs and token metrics to PostgreSQL via Prisma.
    Designed to be called as a background task in FastAPI to avoid blocking the request cycle.
    """
    try:
        import json
        db = await get_db()
        await db.incident.create(
            data={
                "userId": user_id,
                "orgId": org_id,
                "model": model,
                "original_intent": original_intent,
                "confidence_score": confidence_score,
                "action_taken": action_taken,
                "matched_patterns": json.dumps(matched_patterns),
                "token_count_in": token_count_in,
                "token_count_out": token_count_out,
                "cost_usd": cost_usd,
            }
        )
        logger.info(f"DB_LOGGER: Successfully logged incident for user {user_id} [{action_taken}]")
    except Exception as e:
        # Fallback to standard stdout logging if db fails
        logger.error(f"DB_LOGGER FAILED: Could not log incident to Prisma PostgreSQL. Error: {e}")
