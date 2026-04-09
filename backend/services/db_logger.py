import asyncio
import logging
from typing import List
from backend.core.db import get_db

logger = logging.getLogger(__name__)

async def log_scan_event(
    user_id: str,
    org_id: str,
    original_intent: str,
    confidence_score: float,
    action_taken: str,
    matched_patterns: List[str],
    token_count_in: int = 0,
    token_count_out: int = 0,
    cost_usd: float = 0.0,
):
    """
    Asynchronously writes incident logs and token metrics to PostgreSQL via Prisma.
    Designed to be called as a background task in FastAPI to avoid blocking the request cycle.
    """
    try:
        db = await get_db()
        await db.incident.create(
            data={
                "userId": user_id,
                "orgId": org_id,
                "original_intent": original_intent,
                "confidence_score": confidence_score,
                "action_taken": action_taken,
                "matched_patterns": matched_patterns,
                "token_count_in": token_count_in,
                "token_count_out": token_count_out,
                "cost_usd": cost_usd,
            }
        )
        logger.info(f"DB_LOGGER: Successfully logged incident for user {user_id} [{action_taken}]")
    except Exception as e:
        # Fallback to standard stdout logging if db fails
        logger.error(f"DB_LOGGER FAILED: Could not log incident to Prisma PostgreSQL. Error: {e}")


        from fastapi import APIRouter, BackgroundTasks
from app.utils.security_logger import log_scan_event # Import your code

router = APIRouter()

@router.post("/scan")
async def handle_scan(request: ScanRequest, background_tasks: BackgroundTasks):
    # 1. Run your SemanticShield and Redaction (Synchronous/Fast)
    scan_results = await shield.verify(request.prompt)
    
    # 2. Add the DB write as a background task
    # This allows the API to return the result to the user IMMEDIATELY
    background_tasks.add_task(
        log_scan_event,
        user_id=request.user_id,
        org_id=request.org_id,
        original_intent=scan_results.intent,
        confidence_score=scan_results.confidence,
        action_taken=scan_results.action,
        matched_patterns=scan_results.matched_patterns,
        # Pass token/cost data if available
    )

    # 3. Return the sanitized text to the user
    return {"data": scan_results.sanitized_text}
