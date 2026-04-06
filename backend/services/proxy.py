import logging
import litellm
import time
import uuid
from typing import Any
from backend.services.redaction import hybrid_redactor
from backend.models.schemas import ChatCompletionRequest, ChatCompletionResponse

logger = logging.getLogger(__name__)

# In-memory Audit Log for MVP (Replace with PostgreSQL in Prod)
AUDIT_LOG_CACHE = []

class ModelProxyService:
    async def chat_completion(self, request: ChatCompletionRequest) -> ChatCompletionResponse:
        """
        Main handler for routing chat requests with Hybrid Security Interceptors.
        """
        request_id = str(uuid.uuid4())
        
        redacted_messages = []
        all_metadata = {}

        # 1. Pre-Processing: Clean each message with ML + Pattern
        for msg in request.messages:
            cleaned_content, metadata = hybrid_redactor.clean_prompt(msg.content)
            redacted_messages.append({"role": msg.role, "content": cleaned_content})
            all_metadata.update(metadata)

        # 2. Audit Logging
        entities = list(all_metadata.keys())
        self._audit_log(request_id, request.model, entities)

        # 3. Model Routing (LiteLLM)
        try:
            # Check for API keys or use Mock for testing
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

            # 4. Post-Processing: Restore placeholders in the AI response
            for choice in response.choices:
                choice.message.content = hybrid_redactor.restore_response(choice.message.content)

            return self._build_response(response, request.model, entities)

        except Exception as e:
            logger.error(f"LiteLLM completion error: {e}")
            # Fallback to Mock if Litellm fails (for demonstration)
            response = self._mock_completion(request.model, redacted_messages)
            for choice in response.choices:
                choice.message.content = hybrid_redactor.restore_response(choice.message.content)
            return self._build_response(response, request.model, entities)

    def _mock_completion(self, model: str, messages: list) -> Any:
        # Simple mock object mimicking LiteLLM response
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

    def _audit_log(self, request_id: str, model: str, detected_entities: list[str]):
        log_entry = {
            "id": request_id,
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "user": "emp_01@shield.ai", # Mocked for MVP
            "model": model,
            "leaks_prevented": detected_entities,
            "redacted": len(detected_entities) > 0,
            "action": "REDACTED" if len(detected_entities) > 0 else "PASSED"
        }
        AUDIT_LOG_CACHE.append(log_entry)
        logger.info(f"AUDIT_EVENT: {log_entry}")

    def get_audit_logs(self):
        return AUDIT_LOG_CACHE[::-1] # Newest first

    def _build_response(self, litellm_resp: Any, model: str, detected_entities: list[str]) -> ChatCompletionResponse:
        choices = []
        for choice in litellm_resp.choices:
            # Handle both LiteLLM objects (dot notation) and dictionaries/SimpleNamespace
            msg = choice.message
            if hasattr(msg, "role") and hasattr(msg, "content"):
                msg_dict = {"role": msg.role, "content": msg.content}
            else:
                msg_dict = msg # Already a dict
                
            choices.append({
                "message": msg_dict, 
                "finish_reason": getattr(choice, "finish_reason", "stop")
            })

        return ChatCompletionResponse(
            id=litellm_resp.id,
            created=litellm_resp.created,
            model=model,
            choices=choices,
            usage=litellm_resp.usage,
            redacted=len(detected_entities) > 0,
            redactions=detected_entities
        )

# Singleton instance
proxy_service = ModelProxyService()
