"""API Marketplace and Developer Portal routes."""
from __future__ import annotations

from flask import Blueprint, jsonify, request, g
from sqlalchemy import select
from ..auth import require_session
from ..models.db import get_session
from ..models.entities import ApiKey, Incident

bp = Blueprint("marketplace", __name__)

@bp.get("/marketplace/status")
def marketplace_status():
    """Public status endpoint for API services."""
    return jsonify({
        "status": "operational",
        "services": {
            "core-api": "healthy",
            "content-scanning": "healthy",
            "browser-isolation": "healthy"
        }
    })

@bp.get("/marketplace/sdk")
def get_sdk_examples():
    """Provides usage snippets for Python, Go, and cURL."""
    return jsonify({
        "sdk": {
            "python": (
                "import requests\n\n"
                "headers = {'X-Sentinel-Agent-Key': 'YOUR_API_KEY'}\n"
                "res = requests.post(\n"
                "    'https://sentinel.internal/api/sentinel/v1/scan',\n"
                "    headers=headers,\n"
                "    json={'content': 'API Secret AKIA123', 'destination': 'openai.com'}\n"
                ")\n"
                "print(res.json())"
            ),
            "go": (
                "package main\n"
                "import (\n"
                "\t\"bytes\"\n"
                "\t\"net/http\"\n"
                ")\n"
                "func main() {\n"
                "\turl := \"https://sentinel.internal/api/sentinel/v1/scan\"\n"
                "\tpayload := []byte(`{\"content\":\"Secret data\",\"destination\":\"openai.com\"}`)\n"
                "\treq, _ := http.NewRequest(\"POST\", url, bytes.NewBuffer(payload))\n"
                "\treq.Header.Set(\"X-Sentinel-Agent-Key\", \"YOUR_API_KEY\")\n"
                "\treq.Header.Set(\"Content-Type\", \"application/json\")\n"
                "\thttp.DefaultClient.Do(req)\n"
                "}"
            ),
            "curl": (
                "curl -X POST https://sentinel.internal/api/sentinel/v1/scan \\\n"
                "  -H 'X-Sentinel-Agent-Key: YOUR_API_KEY' \\\n"
                "  -H 'Content-Type: application/json' \\\n"
                "  -d '{\"content\":\"Secret data\",\"destination\":\"openai.com\"}'"
            )
        }
    })

@bp.get("/marketplace/usage")
@require_session
def get_api_usage_analytics():
    """Provides key API analytics for developers."""
    db = get_session()
    # Count usage as incident and scans
    stmt = select(Incident)
    if g.tenant_id:
        stmt = stmt.where(Incident.tenant_id == g.tenant_id)
    incidents = db.scalars(stmt).all()
    
    return jsonify({
        "totalScans": len(incidents) * 3,  # Simulated scan volume
        "totalIncidentsBlocked": len([i for i in incidents if i.blocked]),
        "usageByDomain": [
            {"domain": "chatgpt.com", "requests": len(incidents)},
            {"domain": "claude.ai", "requests": len(incidents) // 2}
        ]
    })
