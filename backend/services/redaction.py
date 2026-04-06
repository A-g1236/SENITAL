import logging
import uuid
import re
from typing import List, Dict, Tuple, Any, Optional
from presidio_analyzer import AnalyzerEngine
from presidio_anonymizer import AnonymizerEngine
from presidio_anonymizer.entities import OperatorConfig

# Transformer-based NER integration
from transformers import pipeline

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

    def clean_prompt(self, text: str, sensitivity: int = 3) -> Tuple[str, Dict[str, str]]:
        """
        Main entry point for the /clean endpoint.
        Layer 1: Dictionary Scan (Secrets)
        Layer 2: Pattern Scan (Presidio)
        Layer 3: NER Scan (Transformers)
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
            placeholder = f"[{ent['type']}_{i}]"
            
            # Store in Cache for De-Redaction
            self.redactor_map.set(placeholder, original)
            placeholder_map[placeholder] = original
            
            # Perform Replacement
            cleaned_text = cleaned_text[:ent["start"]] + placeholder + cleaned_text[ent["end"]:]

        return cleaned_text, placeholder_map

    def restore_response(self, text: str) -> str:
        """
        Interception logic to swap placeholders back to original values.
        Used when the AI response contains placeholders.
        """
        # Find all placeholders like [PERSON_0]
        placeholders = re.findall(r"\[[A-Z_]+_\d+\]", text)
        restored_text = text
        
        for p in placeholders:
            original = self.redactor_map.get(p)
            if original:
                restored_text = restored_text.replace(p, original)
                
        return restored_text

# Singleton
hybrid_redactor = HybridRedactor()
