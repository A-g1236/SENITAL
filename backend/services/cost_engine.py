import time
import logging
import json
from typing import Dict, List, Optional
from backend.core.db import get_db

logger = logging.getLogger(__name__)

# Default cost-per-1k-tokens for known models
DEFAULT_MODEL_COSTS: Dict[str, float] = {
    "gpt-4o": 0.005,
    "gpt-4o-mini": 0.00015,
    "gpt-4-turbo": 0.01,
    "gpt-3.5-turbo": 0.0005,
    "claude-3-5-sonnet": 0.003,
    "claude-3-opus": 0.015,
    "claude-3-haiku": 0.00025,
    "gemini-1.5-pro": 0.00125,
    "gemini-1.5-flash": 0.000075,
    "gemini-2.0-flash": 0.0001,
    "deepseek-v3": 0.00014,
    "deepseek-r1": 0.00055,
    "mistral-large": 0.002,
    "mistral-small": 0.0002,
}

class CostEngine:
    """Tracks token consumption persistently via the database UsageRecord table."""

    def __init__(self):
        self.model_costs: Dict[str, float] = dict(DEFAULT_MODEL_COSTS)

    def set_model_cost(self, model: str, cost_per_1k: float):
        self.model_costs[model] = cost_per_1k

    async def record(
        self,
        model: str,
        usage: dict,
        user_id: str,
        org_id: str,
        department: str = "general",
    ):
        """Asynchronously record usage in the database."""
        input_tokens = usage.get("prompt_tokens", 0)
        output_tokens = usage.get("completion_tokens", 0)
        total_tokens = usage.get("total_tokens", input_tokens + output_tokens)

        # Lookup cost 
        model_key = model.lower().replace("/", "-").split(":")[-1]
        cost_per_1k = self.model_costs.get(model_key, 0.001)
        cost_usd = (total_tokens / 1000.0) * cost_per_1k

        try:
            db = await get_db()
            await db.usagerecord.create(data={
                "userId": user_id,
                "orgId": org_id,
                "department": department,
                "model": model,
                "inputTokens": input_tokens,
                "outputTokens": output_tokens,
                "totalTokens": total_tokens,
                "costUsd": round(cost_usd, 6)
            })
            logger.info(f"COST_EVENT_PERSISTED: {model} {total_tokens}tok ${cost_usd:.4f}")
        except Exception as e:
            logger.error(f"CostEngine DB Write failed: {e}")

    async def get_total_spend(self, org_id: str) -> float:
        try:
            db = await get_db()
            records = await db.usagerecord.find_many(where={"orgId": org_id})
            return round(sum(r.costUsd for r in records), 4)
        except Exception as e:
            logger.error(f"DB error in get_total_spend: {e}")
            return 0.0

    async def get_total_tokens(self, org_id: str) -> int:
        try:
            db = await get_db()
            records = await db.usagerecord.find_many(where={"orgId": org_id})
            return sum(r.totalTokens for r in records)
        except Exception as e:
            logger.error(f"DB error in get_total_tokens: {e}")
            return 0

    async def get_spend_by_model(self, org_id: str) -> Dict[str, dict]:
        try:
            db = await get_db()
            records = await db.usagerecord.find_many(where={"orgId": org_id})
            by_model = {}
            for r in records:
                if r.model not in by_model:
                    by_model[r.model] = {"tokens": 0, "cost": 0.0, "requests": 0}
                by_model[r.model]["tokens"] += r.totalTokens
                by_model[r.model]["cost"] = round(by_model[r.model]["cost"] + r.costUsd, 6)
                by_model[r.model]["requests"] += 1
            return by_model
        except Exception as e:
            logger.error(f"DB error in get_spend_by_model: {e}")
            return {}

    async def get_spend_by_department(self, org_id: str) -> Dict[str, dict]:
        try:
            db = await get_db()
            records = await db.usagerecord.find_many(where={"orgId": org_id})
            by_dept = {}
            for r in records:
                if r.department not in by_dept:
                    by_dept[r.department] = {"tokens": 0, "cost": 0.0, "requests": 0}
                by_dept[r.department]["tokens"] += r.totalTokens
                by_dept[r.department]["cost"] = round(by_dept[r.department]["cost"] + r.costUsd, 6)
                by_dept[r.department]["requests"] += 1
            return by_dept
        except Exception as e:
            logger.error(f"DB error in get_spend_by_department: {e}")
            return {}

    async def get_spend_by_user(self, org_id: str) -> Dict[str, dict]:
        try:
            db = await get_db()
            records = await db.usagerecord.find_many(where={"orgId": org_id}, include={"user": True})
            by_user = {}
            for r in records:
                u_email = r.user.email if r.user else r.userId
                if u_email not in by_user:
                    by_user[u_email] = {"tokens": 0, "cost": 0.0, "requests": 0}
                by_user[u_email]["tokens"] += r.totalTokens
                by_user[u_email]["cost"] = round(by_user[u_email]["cost"] + r.costUsd, 6)
                by_user[u_email]["requests"] += 1
            return by_user
        except Exception as e:
            logger.error(f"DB error in get_spend_by_user: {e}")
            return {}

    async def get_recent_records(self, org_id: str, limit: int = 50) -> List[dict]:
        db = await get_db()
        records = await db.usagerecord.find_many(
            where={"orgId": org_id},
            order={"timestamp": "desc"},
            take=limit,
            include={"user": True}
        )
        return [
            {
                "id": r.id, 
                "userId": r.user.email if r.user else r.userId, 
                "orgId": r.orgId,
                "department": r.department, 
                "model": r.model,
                "inputTokens": r.inputTokens, 
                "outputTokens": r.outputTokens,
                "totalTokens": r.totalTokens, 
                "costUsd": r.costUsd,
                "timestamp": r.timestamp.isoformat(),
            }
            for r in records
        ]

# Singleton
cost_engine = CostEngine()
