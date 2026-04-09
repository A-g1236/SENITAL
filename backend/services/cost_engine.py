"""
Token Attribution & Cost Engine
================================
Tracks per-request token usage and calculates spend by model, user, and department.
Admin can configure cost-per-1k-tokens for each model.
"""

import time
import uuid
import logging
from typing import Dict, List, Optional
from dataclasses import dataclass, field

logger = logging.getLogger(__name__)

@dataclass
class TokenUsageRecord:
    id: str
    user_id: str
    org_id: str
    department: str
    model: str
    input_tokens: int
    output_tokens: int
    total_tokens: int
    cost_usd: float
    timestamp: str

# Default cost-per-1k-tokens for known models (admin-configurable)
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
    "llama-3-70b": 0.0,     # Local = free
    "llama-3-8b": 0.0,
}


class CostEngine:
    """Tracks token consumption and calculates API spend across the organization."""

    def __init__(self):
        self.records: List[TokenUsageRecord] = []
        self.model_costs: Dict[str, float] = dict(DEFAULT_MODEL_COSTS)

    def set_model_cost(self, model: str, cost_per_1k: float):
        """Admin sets the cost-per-1k-tokens for a given model."""
        self.model_costs[model] = cost_per_1k
        logger.info(f"CostEngine: {model} → ${cost_per_1k}/1k tokens")

    def record(
        self,
        model: str,
        usage: dict,
        user_id: str = "anonymous",
        org_id: str = "default",
        department: str = "general",
    ) -> TokenUsageRecord:
        """Record a completion's token usage and calculate cost."""
        input_tokens = usage.get("prompt_tokens", 0)
        output_tokens = usage.get("completion_tokens", 0)
        total_tokens = usage.get("total_tokens", input_tokens + output_tokens)

        # Lookup cost — normalize model name
        model_key = model.lower().replace("/", "-").split(":")[-1]
        cost_per_1k = self.model_costs.get(model_key, 0.001)  # Default to $0.001 if unknown
        cost_usd = (total_tokens / 1000.0) * cost_per_1k

        record = TokenUsageRecord(
            id=f"tx-{uuid.uuid4().hex[:8]}",
            user_id=user_id,
            org_id=org_id,
            department=department,
            model=model,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            total_tokens=total_tokens,
            cost_usd=round(cost_usd, 6),
            timestamp=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        )

        self.records.append(record)
        logger.info(f"COST_EVENT: {model} {total_tokens}tok ${cost_usd:.4f}")
        return record

    def get_total_spend(self) -> float:
        return round(sum(r.cost_usd for r in self.records), 4)

    def get_total_tokens(self) -> int:
        return sum(r.total_tokens for r in self.records)

    def get_spend_by_model(self) -> Dict[str, dict]:
        by_model: Dict[str, dict] = {}
        for r in self.records:
            if r.model not in by_model:
                by_model[r.model] = {"tokens": 0, "cost": 0.0, "requests": 0}
            by_model[r.model]["tokens"] += r.total_tokens
            by_model[r.model]["cost"] = round(by_model[r.model]["cost"] + r.cost_usd, 6)
            by_model[r.model]["requests"] += 1
        return by_model

    def get_spend_by_department(self) -> Dict[str, dict]:
        by_dept: Dict[str, dict] = {}
        for r in self.records:
            dept = r.department or "unassigned"
            if dept not in by_dept:
                by_dept[dept] = {"tokens": 0, "cost": 0.0, "requests": 0}
            by_dept[dept]["tokens"] += r.total_tokens
            by_dept[dept]["cost"] = round(by_dept[dept]["cost"] + r.cost_usd, 6)
            by_dept[dept]["requests"] += 1
        return by_dept

    def get_spend_by_user(self) -> Dict[str, dict]:
        by_user: Dict[str, dict] = {}
        for r in self.records:
            if r.user_id not in by_user:
                by_user[r.user_id] = {"tokens": 0, "cost": 0.0, "requests": 0}
            by_user[r.user_id]["tokens"] += r.total_tokens
            by_user[r.user_id]["cost"] = round(by_user[r.user_id]["cost"] + r.cost_usd, 6)
            by_user[r.user_id]["requests"] += 1
        return by_user

    def get_model_costs_table(self) -> Dict[str, float]:
        return dict(self.model_costs)

    def get_recent_records(self, limit: int = 50) -> List[dict]:
        return [
            {
                "id": r.id, "userId": r.user_id, "orgId": r.org_id,
                "department": r.department, "model": r.model,
                "inputTokens": r.input_tokens, "outputTokens": r.output_tokens,
                "totalTokens": r.total_tokens, "costUsd": r.cost_usd,
                "timestamp": r.timestamp,
            }
            for r in reversed(self.records[-limit:])
        ]


# Singleton
cost_engine = CostEngine()
