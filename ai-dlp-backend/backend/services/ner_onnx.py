"""
ONNX-Optimized NER Backend
==========================
Wraps Hugging Face Optimum's ORT (ONNX Runtime) token-classification path so
the BERT NER model can be served via ONNX instead of vanilla PyTorch.

Best-effort: if `optimum` or `onnxruntime` is not installed, or if conversion
fails, this module exposes `load_onnx_pipeline()` returning None so the
HybridRedactor can transparently fall back to the standard transformers
pipeline.

The first call lazily converts the source model to ONNX and caches it under
`backend/models_cache/onnx/<model_name_safe>/`. Subsequent calls reuse the
cached export.
"""
from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Any, Optional

logger = logging.getLogger(__name__)

DEFAULT_MODEL = os.getenv(
    "BERT_MODEL_NAME",
    "dbmdz/bert-large-cased-finetuned-conll03-english",
)

_CACHE_ROOT = Path(
    os.getenv(
        "SHIELD_ONNX_CACHE",
        str(Path(__file__).resolve().parent.parent / "models_cache" / "onnx"),
    )
)


def _safe_name(model_id: str) -> str:
    return model_id.replace("/", "__").replace(":", "_")


def load_onnx_pipeline(model_id: str = DEFAULT_MODEL) -> Optional[Any]:
    """
    Returns a `transformers.pipeline`-compatible token-classification callable
    backed by ONNX Runtime, or None if the optimized path is unavailable.
    """
    try:
        from optimum.onnxruntime import ORTModelForTokenClassification
        from transformers import AutoTokenizer, pipeline
    except ImportError as e:
        logger.info("ONNX NER unavailable (optimum/onnxruntime missing): %s", e)
        return None

    cache_dir = _CACHE_ROOT / _safe_name(model_id)
    try:
        if (cache_dir / "model.onnx").exists():
            logger.info("ONNX NER: loading cached export from %s", cache_dir)
            model = ORTModelForTokenClassification.from_pretrained(str(cache_dir))
            tokenizer = AutoTokenizer.from_pretrained(str(cache_dir))
        else:
            logger.info("ONNX NER: converting %s → ONNX (one-time, this may take ~30s)", model_id)
            cache_dir.mkdir(parents=True, exist_ok=True)
            model = ORTModelForTokenClassification.from_pretrained(model_id, export=True)
            tokenizer = AutoTokenizer.from_pretrained(model_id)
            model.save_pretrained(str(cache_dir))
            tokenizer.save_pretrained(str(cache_dir))
            logger.info("ONNX NER: cached export at %s", cache_dir)

        nlp = pipeline(
            "token-classification",
            model=model,
            tokenizer=tokenizer,
            aggregation_strategy="simple",
        )
        logger.info("ONNX NER: pipeline ready (backend=onnxruntime)")
        return nlp
    except Exception as e:
        logger.warning("ONNX NER conversion/load failed (%s). Falling back to transformers.", e)
        return None
