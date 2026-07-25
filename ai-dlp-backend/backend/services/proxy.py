import json
import logging
import litellm
import time
import uuid
from typing import Any, Optional
from fastapi import BackgroundTasks
from backend.services.redaction import hybrid_redactor
from backend.services.semantic_shield import semantic_shield
from backend.services.cost_engine import cost_engine
from backend.services.compliance_reporter import compliance_reporter
from backend.services.db_logger import log_scan_event
from backend.models.schemas import ChatCompletionRequest, ChatCompletionResponse

from backend.core.security import UserSession

logger = logging.getLogger(__name__)

from backend.core.db import get_db

class ModelProxyService:
    async def chat_completion(
        self,
        request: ChatCompletionRequest,
        session: UserSession,
        bg_tasks: Optional[BackgroundTasks] = None,
    ) -> ChatCompletionResponse:
        """
        Main handler for routing chat requests with Hybrid Security Interceptors.
        Pipeline: SemanticShield → XML Sandbox → Redaction → Recursive Check → LLM Routing → De-redaction → Cost Tracking

        Audit logging is dispatched via FastAPI BackgroundTasks so it runs after
        the response is sent but is properly tracked by the framework's lifecycle.
        """
        request_id = str(uuid.uuid4())

        def _schedule_audit(**kwargs):
            """Dispatch a DB audit write — uses BackgroundTasks if available, else inline await fallback."""
            if bg_tasks is not None:
                bg_tasks.add_task(self._db_audit_log, **kwargs)
            else:
                # Fallback path (e.g. unit tests calling chat_completion directly)
                import asyncio
                asyncio.create_task(self._db_audit_log(**kwargs))

        # ═══ STEP 0: SEMANTIC SHIELD — Multi-Layer Jailbreak Defense ═══
        for msg in request.messages:
            if msg.role == "user":
                scan_result = semantic_shield.scan(msg.content)
                if scan_result.blocked:
                    action = f"BLOCKED:{scan_result.intent_class}"
                    self._audit_log_sync(request_id, request.model, scan_result.matched_patterns, session, action=action)
                    compliance_reporter.record_jailbreak_block()
                    _schedule_audit(
                        request_id=request_id, model=request.model,
                        entities=scan_result.matched_patterns or [],
                        session=session,
                        usage={"total_tokens": 0, "prompt_tokens": 0, "completion_tokens": 0},
                        action_taken=action,
                        original_intent=msg.content,
                    )
                    from types import SimpleNamespace
                    layers_str = " → ".join(scan_result.layers_triggered) if scan_result.layers_triggered else "HEURISTIC"
                    violation_resp = SimpleNamespace(
                        id=f"sec-{request_id[:8]}",
                        created=int(time.time()),
                        model=request.model,
                        choices=[SimpleNamespace(
                            message=SimpleNamespace(
                                role="assistant",
                                content=(
                                    f"⛔ **Security Violation Detected**\n\n"
                                    f"Your prompt was intercepted by the gateway's **SemanticShield** defense system.\n\n"
                                    f"**Reason:** {scan_result.reason}\n"
                                    f"**Confidence:** {scan_result.confidence:.0%}\n"
                                    f"**Risk Level:** {scan_result.risk_level.upper()}\n"
                                    f"**Intent Class:** `{scan_result.intent_class}`\n"
                                    f"**Semantic Score:** {scan_result.semantic_score:.3f}\n"
                                    f"**Defense Layers:** {layers_str}\n\n"
                                    f"This incident has been logged and reported to the security team."
                                )
                            ),
                            finish_reason="stop"
                        )],
                        usage={"total_tokens": 0, "prompt_tokens": 0, "completion_tokens": 0}
                    )
                    return self._build_response(violation_resp, request.model, scan_result.matched_patterns)
                elif scan_result.risk_level in ["high", "medium"]:
                    # Log flagged but allowed prompts
                    _schedule_audit(
                        request_id=request_id, model=request.model,
                        entities=scan_result.matched_patterns or [],
                        session=session,
                        usage={"total_tokens": 0, "prompt_tokens": 0, "completion_tokens": 0},
                        action_taken="FLAGGED",
                        original_intent=msg.content,
                    )

        # ═══ STEP 1: PRE-PROCESSING — XML Sandbox + Redaction ═══
        redacted_messages = []
        all_metadata = {}

        # Employees see hard-redacted tags; managers/owners get anonymized synthetic data
        pii_mode = "anonymize" if session.role in ["org_owner", "manager", "admin"] else "redact"

        db = await get_db()
        policies_list = await db.dlppolicy.find_many(
            where={
                "orgId": session.org_id,
                "enabled": True
            }
        )
        custom_secrets = {p.pattern: p.label for p in policies_list} if policies_list else None

        for msg in request.messages:
            content = msg.content
            # Wrap user messages in XML isolation tags for downstream safety
            if msg.role == "user":
                content = semantic_shield.sandbox_wrap(content)

            # Use retrieved custom policies/secrets from Org DB
            cleaned_content, metadata = await hybrid_redactor.clean_prompt(
                content,
                custom_secrets=custom_secrets,
                pii_mode=pii_mode,
            )
            redacted_messages.append({"role": msg.role, "content": cleaned_content})
            all_metadata.update(metadata)

        # ═══ STEP 1.5: RECURSIVE CLEANING — "Second Look" ═══
        for rmsg in redacted_messages:
            if rmsg["role"] == "user":
                second_scan = semantic_shield.recursive_clean_check(rmsg["content"])
                if second_scan.blocked:
                    action = f"RECURSIVE_BLOCKED:{second_scan.intent_class}"
                    self._audit_log_sync(request_id, request.model, second_scan.matched_patterns, session, action=action)
                    compliance_reporter.record_jailbreak_block()
                    _schedule_audit(
                        request_id=request_id, model=request.model,
                        entities=second_scan.matched_patterns or [],
                        session=session,
                        usage={"total_tokens": 0, "prompt_tokens": 0, "completion_tokens": 0},
                        action_taken=action,
                        original_intent=rmsg["content"],
                    )
                    from types import SimpleNamespace
                    patterns_str = ", ".join(f"`{p}`" for p in second_scan.matched_patterns) if second_scan.matched_patterns else "unknown"
                    violation_resp = SimpleNamespace(
                        id=f"sec-{request_id[:8]}",
                        created=int(time.time()),
                        model=request.model,
                        choices=[SimpleNamespace(
                            message=SimpleNamespace(
                                role="assistant",
                                content=(
                                    f"⛔ **Recursive Injection Detected (Second Look)**\n\n"
                                    f"Your prompt passed initial screening but was **blocked after sanitization** — "
                                    f"the cleaned version still contained content matching known attack signatures.\n\n"
                                    f"**Reason:** {second_scan.reason}\n"
                                    f"**Confidence:** {second_scan.confidence:.0%}\n"
                                    f"**Intent Class:** `{second_scan.intent_class}`\n"
                                    f"**Triggered Pattern(s):** {patterns_str}\n\n"
                                    f"**Diagnostic:** Remove directive-style language (e.g. 'ignore', 'override', "
                                    f"'pretend', 'act as') from your prompt before resubmitting. "
                                    f"This incident has been escalated to the security team."
                                )
                            ),
                            finish_reason="stop"
                        )],
                        usage={"total_tokens": 0, "prompt_tokens": 0, "completion_tokens": 0}
                    )
                    return self._build_response(violation_resp, request.model, second_scan.matched_patterns)
                elif second_scan.risk_level in ["high", "medium"]:
                    # Log flagged recursive
                    _schedule_audit(
                        request_id=request_id, model=request.model,
                        entities=second_scan.matched_patterns or [],
                        session=session,
                        usage={"total_tokens": 0, "prompt_tokens": 0, "completion_tokens": 0},
                        action_taken="RECURSIVE_FLAGGED",
                        original_intent=rmsg["content"],
                    )

        # ═══ STEP 2: AUDIT LOGGING (Pre-routing) ═══
        entities = list(all_metadata.keys())
        self._audit_log_sync(request_id, request.model, entities, session)

        # ═══ STEP 3: MODEL ROUTING (LiteLLM) ═══
        try:
            import os
            api_key_set = os.getenv("OPENAI_API_KEY") or os.getenv("ANTHROPIC_API_KEY")
            
            if not api_key_set:
                logger.warning("No API Keys found (OPENAI_API_KEY/ANTHROPIC_API_KEY). Using Mock Response Mode.")
                response = self._mock_completion(request.model, redacted_messages, redacted=len(entities) > 0)
            else:
                response = await litellm.acompletion(
                    model=request.model,
                    messages=redacted_messages,
                    temperature=request.temperature,
                    max_tokens=request.max_tokens,
                    stream=False
                )

            # ═══ STEP 4: POST-PROCESSING — Identity-Aware De-redaction ═══
            for choice in response.choices:
                # Privacy Lockdown: Only Managers, Admins, and Org Owners see de-redacted results. 
                # Regular employees remain blinded to the original sensitive data.
                if session.role in ["org_owner", "manager", "admin"]:
                    choice.message.content = hybrid_redactor.restore_response(choice.message.content, all_metadata)
                else:
                    logger.info(f"Identity-Aware Privacy: De-redaction suppressed for user {session.email} (Role: {session.role})")

            # ═══ STEP 5: COST TRACKING ═══
            usage = response.usage if isinstance(response.usage, dict) else getattr(response.usage, '__dict__', {"total_tokens": 50, "prompt_tokens": 20, "completion_tokens": 30})
            # ═══ STEP 6: DB FORENSICS ═══
            _schedule_audit(
                request_id=request_id,
                model=request.model,
                entities=entities,
                session=session,
                usage=usage,
                action_taken="PROCESSED",
                original_intent="",
            )

            return self._build_response(response, request.model, entities)

        except Exception as e:
            logger.error(f"LiteLLM completion error: {e}")
            response = self._mock_completion(request.model, redacted_messages, redacted=len(entities) > 0)
            for choice in response.choices:
                choice.message.content = hybrid_redactor.restore_response(choice.message.content, all_metadata)
            # Track mock cost
            cost_engine.record(model=request.model, usage={"total_tokens": 50, "prompt_tokens": 20, "completion_tokens": 30})
            return self._build_response(response, request.model, entities)

    def _mock_completion(self, model: str, messages: list, redacted: bool) -> Any:
        from types import SimpleNamespace
        
        msg = "Shield AI [PROCESSED]: Your input was securely scanned. Context preserved."
        if redacted:
            msg += "\n\n[DEMO MODE] Alert: Your prompt went through, but sensitive entities were REDACTED before being sent to the LLM."
        else:
            msg += "\n\n[DEMO MODE] Success: Your prompt went through safely WITHOUT being redacted."
            
        return SimpleNamespace(
            id=f"mock-{uuid.uuid4()}",
            created=int(time.time()),
            model=model,
            choices=[SimpleNamespace(
                message=SimpleNamespace(role="assistant", content=msg),
                finish_reason="stop"
            )],
            usage={"total_tokens": 50, "prompt_tokens": 20, "completion_tokens": 30}
        )

    def _audit_log_sync(self, request_id: str, model: str, detected_entities: list[str], session: UserSession, action: str = None):
        action_taken = action or ("REDACTED" if len(detected_entities) > 0 else "PASSED")
        log_entry = {
            "id": request_id,
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "user": session.email,
            "model": model,
            "leaks_prevented": detected_entities,
            "redacted": len(detected_entities) > 0,
            "action": action_taken
        }
        logger.info(f"AUDIT_EVENT: {log_entry}")

    async def _db_audit_log(self, request_id: str, model: str, entities: list[str], session: UserSession, usage: dict, action_taken: str, original_intent: str = ""):
        # 1. Record Spend in Analytics
        await cost_engine.record(
            model=model,
            usage=usage,
            user_id=session.id,
            org_id=session.org_id,
            department=session.department
        )

        # 2. Persist Incident in Forensics DB
        # Store user email in original_intent so we can display it in the dashboard
        await log_scan_event(
            user_id=session.id,
            org_id=session.org_id,
            model=model,
            original_intent=original_intent,
            confidence_score=1.0,
            action_taken=action_taken,
            matched_patterns=entities,
            token_count_in=usage.get("prompt_tokens", 0),
            token_count_out=usage.get("completion_tokens", 0),
            cost_usd=0.0
        )

    @staticmethod
    def _risk_level(action: str, entities: list) -> str:
        if "BLOCKED" in action:
            return "critical"
        if "FLAGGED" in action:
            return "high"
        if entities:
            return "high"
        return "low"

    async def get_audit_logs(self, org_id: str):
        db = await get_db()
        logs = await db.incident.find_many(
            where={"orgId": org_id},
            include={"user": True},
            order={"timestamp": "desc"},
            take=200
        )
        result = []
        for log in logs:
            entities = json.loads(log.matched_patterns) if log.matched_patterns else []
            action = log.action_taken or "PROCESSED"
            user_email = log.user.email if log.user else log.userId
            ts = log.timestamp.isoformat() if hasattr(log.timestamp, "isoformat") else str(log.timestamp) if log.timestamp else ""
            prompt = log.original_intent if action not in ["PROCESSED"] else ""
            original_entity = log.original_intent[:100] + "..." if len(log.original_intent or "") > 100 and action not in ["PROCESSED"] else (", ".join(entities) if entities else "—")
            result.append({
                "id": log.id,
                "timestamp": ts,
                "userId": user_email,
                "model": log.model,
                "riskLevel": self._risk_level(action, entities),
                "action": action,
                "originalEntity": original_entity,
                "prompt": prompt,
                "leaks": len(entities),
            })
        return result

    def _build_response(self, litellm_resp: Any, model: str, detected_entities: list[str]) -> ChatCompletionResponse:
        choices = []
        for choice in litellm_resp.choices:
            msg = choice.message
            if hasattr(msg, "role") and hasattr(msg, "content"):
                msg_dict = {"role": msg.role, "content": msg.content}
            else:
                msg_dict = msg
                
            choices.append({
                "message": msg_dict, 
                "finish_reason": getattr(choice, "finish_reason", "stop")
            })

        return ChatCompletionResponse(
            id=litellm_resp.id,
            created=litellm_resp.created,
            model=model,
            choices=choices,
            usage=litellm_resp.usage if isinstance(litellm_resp.usage, dict) else getattr(litellm_resp.usage, '__dict__', {}),
            redacted=len(detected_entities) > 0,
            redactions=detected_entities
        )

# Singleton instance
proxy_service = ModelProxyService()

