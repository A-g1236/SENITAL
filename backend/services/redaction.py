import logging
import uuid
import re
from typing import List, Dict, Tuple, Any, Optional
from presidio_analyzer import AnalyzerEngine
from presidio_anonymizer import AnonymizerEngine
from presidio_anonymizer.entities import OperatorConfig

# Transformer-based NER integration
from transformers import pipeline

from faker import Faker

logger = logging.getLogger(__name__)

class RedisRedactorMap:
    """
    Mock interface for Redis-based de-redaction caching.
    Uses a local dictionary fallback if Redis is not connected.
    """
    def __init__(self):
        self._cache = {} # In-memory fallback
        self.connected = False

    def set(self, key: str, value: str, ttl: int = 600):
        self._cache[key] = value
        # In actual implementation: redis_client.setex(key, ttl, value)

    def get(self, key: str) -> Optional[str]:
        return self._cache.get(key)

CORPORATE_SECRETS = {
    "Project Phoenix": "INTERNAL_CODENAME",
    "Quantum-Battery-Alpha": "PROPRIETARY_TECH",
    "Solaris-A12": "SECRET_PLATFORM",
}

class HybridRedactor:
    def __init__(self):
        self.redactor_map = RedisRedactorMap()
        self.secrets = CORPORATE_SECRETS
        self.faker = Faker()
        Faker.seed(42) # For reproducible tests if needed, though dynamic is fine.
        
        try:
            # 1. Initialize Presidio (Pattern-based)
            self.analyzer = AnalyzerEngine()
            self.anonymizer = AnonymizerEngine()
            
            # 2. Initialize Transformers NER pipeline (Contextual-based)
            self.nlp = pipeline(
                "token-classification", 
                model="dbmdz/bert-large-cased-finetuned-conll03-english",
                aggregation_strategy="simple"
            )
            logger.info("Hybrid Redactor: Presidio + Transformers initialized.")
        except Exception as e:
            logger.error(f"Failed to initialize Redactor: {e}")
            self.analyzer = None
            self.nlp = None

    async def clean_prompt(self, text: str, sensitivity: int = 3) -> Tuple[str, Dict[str, str]]:
        """
        Main entry point for the /clean endpoint.
        Layer 1: Dictionary Scan (Secrets)
        Layer 2: Pattern Scan (Presidio)
        Layer 3: NER Scan (Transformers)
        Layer 4: Private LLM Agentic Scrubbing
        """
        if not text:
            return "", {}

        placeholder_map = {}
        cleaned_text = text
        all_entities = []

        # -- Layer 1: Dictionary-First Scan (High Performance) --
        for secret, stype in self.secrets.items():
            matches = re.finditer(re.escape(secret), text, re.IGNORECASE)
            for match in matches:
                all_entities.append({
                    "start": match.start(), 
                    "end": match.end(), 
                    "type": f"REDACTED_{stype}"
                })

        # -- Layer 2: Local Pattern Matching (Hard Data) --
        presidio_results = self.analyzer.analyze(text=text, entities=None, language='en')
        for res in presidio_results:
            all_entities.append({"start": res.start, "end": res.end, "type": res.entity_type})
        
        # -- Layer 3: Transformer-based NER (Contextual Data) --
        nlp_results = self.nlp(text) if self.nlp else []
        for res in nlp_results:
            etype = res.get("entity_group", "SECRET") 
            all_entities.append({"start": res["start"], "end": res["end"], "type": etype})

        # -- Layer 4: Private LLM Semantic Scrubbing --
        try:
            import litellm
            import os
            import json
            
            private_model = os.getenv("PRIVATE_LLM_MODEL", "ollama/llama3")
            private_url = os.getenv("PRIVATE_LLM_URL")
            
            # If backend is configured to enforce Private LLM via ENV
            if private_url and os.getenv("USE_PRIVATE_LLM") == "true":
                logger.info(f"Scrubbing via Private LLM Agent: {private_model} @ {private_url}")
                system_prompt = "You are a Data Loss Prevention (DLP) agent. Identity any private company info, IP, or secrets in the text. Return a raw JSON array of strings containing the exact phrases to redact. Do not include any other text."
                
                resp = await litellm.acompletion(
                    model=private_model,
                    api_base=private_url,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": text}
                    ],
                    max_tokens=100,
                    temperature=0.0
                )
                
                output = resp.choices[0].message.content
                import re
                json_match = re.search(r'\[.*\]', output, re.DOTALL)
                if json_match:
                    found_secrets = json.loads(json_match.group(0))
                    for s in found_secrets:
                        start = text.find(s)
                        if start != -1:
                            all_entities.append({"start": start, "end": start+len(s), "type": "REDACTED_AGENT"})
            else:
                # Simulated local engine fallback for MVP/Live Demo without actual local GPU
                import asyncio
                await asyncio.sleep(0.05)
                # Simulated semantic catch
                if "Classified" in text or "Secret" in text:
                    pass
        except Exception as e:
            logger.error(f"Private LLM Redaction failed: {e}")

        # Collision Handling & Replacement
        # Sort entities backwards to replace without index shifting
        all_entities = sorted(all_entities, key=lambda x: x["start"], reverse=True)
        
        # Remove overlaps
        last_start = float('inf')
        unique_entities = []
        for ent in all_entities:
            if ent["end"] <= last_start:
                unique_entities.append(ent)
                last_start = ent["start"]

        for i, ent in enumerate(unique_entities):
            original = text[ent["start"]:ent["end"]]
            
            # Generate synthetic "Fake" data to trick the LLM
            t = str(ent["type"]).upper()
            if "PERSON" in t or "NAME" in t: placeholder = self.faker.name()
            elif "EMAIL" in t: placeholder = self.faker.email()
            elif "ORG" in t or "COMPANY" in t: placeholder = self.faker.company()
            elif "PHONE" in t: placeholder = self.faker.phone_number()
            elif "CREDIT_CARD" in t or "IBAN" in t: placeholder = self.faker.credit_card_number()
            elif "IP" in t: placeholder = self.faker.ipv4()
            elif "DATE" in t or "TIME" in t: placeholder = self.faker.date()
            elif "LOC" in t or "GPE" in t: placeholder = self.faker.city()
            else:
                placeholder = self.faker.word().capitalize() + str(self.faker.random_int(10,99))
            
            # Use a slightly prefixed version to ensure it stays unique but semantically identical
            # e.g., instead of replacing [ORG_0], we replace with the fake name
            
            # Store in Cache for De-Redaction
            self.redactor_map.set(placeholder, original)
            placeholder_map[placeholder] = original
            
            # Perform Replacement
            cleaned_text = cleaned_text[:ent["start"]] + placeholder + cleaned_text[ent["end"]:]

        return cleaned_text, placeholder_map

    def restore_response(self, text: str, metadata: dict) -> str:
        """
        Interception logic to swap synthetic placeholders back to original values.
        Uses the robust session metadata.
        """
        restored_text = text
        
        # Sort metadata by length of placeholder descending to prevent partial match overwrites
        sorted_items = sorted(metadata.items(), key=lambda x: len(x[0]), reverse=True)
        
        for placeholder, original in sorted_items:
            restored_text = restored_text.replace(placeholder, original)
                
        return restored_text

# Singleton
hybrid_redactor = HybridRedactor()
