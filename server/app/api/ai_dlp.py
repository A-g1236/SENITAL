from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Dict, Any

from app.core.db import get_db
from app.core.security import get_current_user
from app.models.schemas import ChatCompletionRequest, CleanRequest
from app.detection.engine import scan_text

router = APIRouter(prefix="/api/v1", tags=["AI-DLP Gateway"])

@router.get("/models")
async def get_models(current_user: dict = Depends(get_current_user)):
    return {
        "object": "list",
        "data": [
            {"id": "gpt-4o", "object": "model", "owned_by": "openai", "permission": []},
            {"id": "gpt-3.5-turbo", "object": "model", "owned_by": "openai", "permission": []},
            {"id": "claude-3-5-sonnet-20241022", "object": "model", "owned_by": "anthropic", "permission": []},
            {"id": "llama-3.2-3b-instruct", "object": "model", "owned_by": "meta", "permission": []}
        ]
    }

@router.post("/clean")
async def clean_text(req: CleanRequest, current_user: dict = Depends(get_current_user)):
    scan_res = scan_text(req.text)
    redacted_text = req.text
    for match in sorted(scan_res["findings"], key=lambda x: x["start"], reverse=True):
        start, end = match["start"], match["end"]
        label = f"[{match['category'].upper()}_REDACTED]"
        redacted_text = redacted_text[:start] + label + redacted_text[end:]
        
    return {
        "original_text": req.text,
        "clean_text": redacted_text,
        "findings": scan_res["findings"],
        "risk_score": scan_res["riskScore"]
    }

@router.post("/chat/completions")
async def chat_completions(req: ChatCompletionRequest, current_user: dict = Depends(get_current_user)):
    if not req.messages:
        raise HTTPException(status_code=400, detail="Messages array cannot be empty")
        
    last_msg = req.messages[-1].content
    scan_res = scan_text(last_msg, destination="openai.com")
    
    if scan_res["riskScore"] >= 90:
        return {
            "id": "chatcmpl-blocked",
            "object": "chat.completion",
            "created": 1700000000,
            "model": req.model,
            "choices": [{
                "index": 0,
                "message": {
                    "role": "assistant",
                    "content": f"🚨 **Shield AI DLP Alert**: Request blocked due to high-risk data leakage detection (Risk Score: {scan_res['riskScore']}/100)."
                },
                "finish_reason": "content_filter"
            }],
            "usage": {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
        }

    redacted_text = last_msg
    for match in sorted(scan_res["findings"], key=lambda x: x["start"], reverse=True):
        start, end = match["start"], match["end"]
        label = f"[{match['category'].upper()}_REDACTED]"
        redacted_text = redacted_text[:start] + label + redacted_text[end:]

    return {
        "id": "chatcmpl-mock",
        "object": "chat.completion",
        "created": 1700000000,
        "model": req.model,
        "choices": [{
            "index": 0,
            "message": {
                "role": "assistant",
                "content": f"[Shield AI Secure Proxy Response]\nProcessed input securely. (Detected {scan_res['matchCount']} sensitive findings)."
            },
            "finish_reason": "stop"
        }],
        "usage": {"prompt_tokens": len(last_msg.split()), "completion_tokens": 20, "total_tokens": len(last_msg.split()) + 20}
    }
