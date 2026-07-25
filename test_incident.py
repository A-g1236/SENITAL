import requests

url = "http://127.0.0.1:8001/api/sentinel/v1/incidents"
headers = {"X-Sentinel-Agent-Key": "dev-agent-key-12345"}
data = {
    "hostname": "test-hostname",
    "username": "test-user",
    "timestamp": "2024-05-09T12:00:00Z",
    "category": "agent_startup",
    "title": "Agent started",
    "description": "Test incident",
    "riskScore": 10,
    "severity": "low",
    "blocked": False,
    "os": "linux",
    "osVersion": "1.0",
    "agentVersion": "1.0.0"
}
res = requests.post(url, headers=headers, json=data)
print(res.status_code, res.text)
