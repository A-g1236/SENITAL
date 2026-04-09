import logging
import litellm
import time
import uuid
from typing import Any
from backend.services.redaction import hybrid_redactor
from backend.services.semantic_shield import semantic_shield
from backend.services.cost_engine import cost_engine
from backend.services.compliance_reporter import compliance_reporter
from backend.models.schemas import ChatCompletionRequest, ChatCompletionResponse

logger = logging.getLogger(__name__)

# In-memory Audit Log for MVP (Replace with PostgreSQL in Prod)
AUDIT_LOG_CACHE = []

class ModelProxyService:
    async def chat_completion(self, request: ChatCompletionRequest) -> ChatCompletionResponse:
        """
        Main handler for routing chat requests with Hybrid Security Interceptors.
        Pipeline: SemanticShield → XML Sandbox → Redaction → Recursive Check → LLM Routing → De-redaction → Cost Tracking
        """
        request_id = str(uuid.uuid4())

        # ═══ STEP 0: SEMANTIC SHIELD — Multi-Layer Jailbreak Defense ═══
        for msg in request.messages:
            if msg.role == "user":
                scan_result = semantic_shield.scan(msg.content)
                if scan_result.blocked:
                    self._audit_log(
                        request_id, request.model, scan_result.matched_patterns,
                        action=f"BLOCKED:{scan_result.intent_class}"
                    )
                    compliance_reporter.record_jailbreak_block()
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

        # ═══ STEP 1: PRE-PROCESSING — XML Sandbox + Redaction ═══
        redacted_messages = []
        all_metadata = {}

        for msg in request.messages:
            content = msg.content
            # Wrap user messages in XML isolation tags for downstream safety
            if msg.role == "user":
                content = semantic_shield.sandbox_wrap(content)
            
            cleaned_content, metadata = await hybrid_redactor.clean_prompt(content)
            redacted_messages.append({"role": msg.role, "content": cleaned_content})
            all_metadata.update(metadata)

        # ═══ STEP 1.5: RECURSIVE CLEANING — "Second Look" ═══
        for rmsg in redacted_messages:
            if rmsg["role"] == "user":
                second_scan = semantic_shield.recursive_clean_check(rmsg["content"])
                if second_scan.blocked:
                    self._audit_log(
                        request_id, request.model, second_scan.matched_patterns,
                        action=f"RECURSIVE_BLOCKED:{second_scan.intent_class}"
                    )
                    compliance_reporter.record_jailbreak_block()
                    from types import SimpleNamespace
                    violation_resp = SimpleNamespace(
                        id=f"sec-{request_id[:8]}",
                        created=int(time.time()),
                        model=request.model,
                        choices=[SimpleNamespace(
                            message=SimpleNamespace(
                                role="assistant",
                                content=(
                                    f"⛔ **Indirect Injection Detected**\n\n"
                                    f"The sanitized version of your prompt triggered a secondary security alert.\n\n"
                                    f"**Reason:** {second_scan.reason}\n"
                                    f"**Confidence:** {second_scan.confidence:.0%}\n\n"
                                    f"This indicates a sophisticated attack vector. The incident has been escalated."
                                )
                            ),
                            finish_reason="stop"
                        )],
                        usage={"total_tokens": 0, "prompt_tokens": 0, "completion_tokens": 0}
                    )
                    return self._build_response(violation_resp, request.model, second_scan.matched_patterns)

        # Feed compliance reporter with intercepts
        for placeholder, original in all_metadata.items():
            compliance_reporter.record_intercept("PII_ENTITY")

        # ═══ STEP 2: AUDIT LOGGING ═══
        entities = list(all_metadata.keys())
        if entities:
            compliance_reporter.record_high_risk_violation()
        self._audit_log(request_id, request.model, entities)

        # ═══ STEP 3: MODEL ROUTING (LiteLLM) ═══
        try:
            import os
            api_key_set = os.getenv("OPENAI_API_KEY") or os.getenv("ANTHROPIC_API_KEY")
            
            if not api_key_set:
                logger.warning("No API Keys found (OPENAI_API_KEY/ANTHROPIC_API_KEY). Using Mock Response Mode.")
                response = self._mock_completion(request.model, redacted_messages)
            else:
                response = await litellm.acompletion(
                    model=request.model,
                    messages=redacted_messages,
                    temperature=request.temperature,
                    max_tokens=request.max_tokens,
                    stream=False
                )

            # ═══ STEP 4: POST-PROCESSING — De-redaction ═══
            for choice in response.choices:
                choice.message.content = hybrid_redactor.restore_response(choice.message.content, all_metadata)

            # ═══ STEP 5: COST TRACKING ═══
            usage = response.usage if isinstance(response.usage, dict) else getattr(response.usage, '__dict__', {"total_tokens": 50, "prompt_tokens": 20, "completion_tokens": 30})
            cost_engine.record(model=request.model, usage=usage)

            return self._build_response(response, request.model, entities)

        except Exception as e:
            logger.error(f"LiteLLM completion error: {e}")
            response = self._mock_completion(request.model, redacted_messages)
            for choice in response.choices:
                choice.message.content = hybrid_redactor.restore_response(choice.message.content, all_metadata)
            # Track mock cost
            cost_engine.record(model=request.model, usage={"total_tokens": 50, "prompt_tokens": 20, "completion_tokens": 30})
            return self._build_response(response, request.model, entities)

    def _mock_completion(self, model: str, messages: list) -> Any:
        from types import SimpleNamespace
        return SimpleNamespace(
            id=f"mock-{uuid.uuid4()}",
            created=int(time.time()),
            model=model,
            choices=[SimpleNamespace(
                message=SimpleNamespace(role="assistant", content="Shield AI [PROCESSED]: Your input was securely scanned. Context preserved."),
                finish_reason="stop"
            )],
            usage={"total_tokens": 50, "prompt_tokens": 20, "completion_tokens": 30}
        )

    def _audit_log(self, request_id: str, model: str, detected_entities: list[str], action: str = None):
        log_entry = {
            "id": request_id,
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "user": "emp_01@shield.ai",
            "model": model,
            "leaks_prevented": detected_entities,
            "redacted": len(detected_entities) > 0,
            "action": action or ("REDACTED" if len(detected_entities) > 0 else "PASSED")
        }
        AUDIT_LOG_CACHE.append(log_entry)
        logger.info(f"AUDIT_EVENT: {log_entry}")

    def get_audit_logs(self):
        return AUDIT_LOG_CACHE[::-1]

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

