from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    username: str = Field(..., description="Email or username")
    password: str = Field(..., description="User password")
    remember: Optional[bool] = False


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: Dict[str, Any]


class UserCreate(BaseModel):
    email: EmailStr
    username: str
    password: str = Field(..., min_length=8)
    displayName: Optional[str] = None
    department: Optional[str] = "General"
    role: Optional[str] = "employee"


class UserUpdate(BaseModel):
    id: Optional[str] = None
    displayName: Optional[str] = None
    department: Optional[str] = None
    role: Optional[str] = None
    status: Optional[str] = None
    permissions: Optional[Dict[str, Any]] = None


class IncidentCreate(BaseModel):
    username: str
    hostname: str
    source: Optional[str] = "clipboard"
    destination: Optional[str] = ""
    incidentType: Optional[str] = "Generic"
    riskScore: Optional[int] = Field(default=0, ge=0, le=100)
    severity: Optional[str] = "medium"
    findings: Optional[List[Dict[str, Any]]] = []
    contentSnippet: Optional[str] = ""
    blocked: Optional[bool] = False


class IncidentUpdate(BaseModel):
    resolved: Optional[bool] = None
    assignedTo: Optional[str] = None
    notes: Optional[str] = None
    severity: Optional[str] = None


class PolicyCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    enabled: Optional[bool] = True
    blockThreshold: Optional[int] = Field(default=60, ge=0, le=100)
    blockedDomains: Optional[List[str]] = []
    blockedProcesses: Optional[List[str]] = []
    enforcementLevel: Optional[str] = "block"
    scope: Optional[str] = "all"
    scopeValues: Optional[List[str]] = []
    expressionRule: Optional[str] = None


class PolicyUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    enabled: Optional[bool] = None
    blockThreshold: Optional[int] = Field(default=None, ge=0, le=100)
    blockedDomains: Optional[List[str]] = None
    blockedProcesses: Optional[List[str]] = None
    enforcementLevel: Optional[str] = None
    scope: Optional[str] = None
    scopeValues: Optional[List[str]] = None
    expressionRule: Optional[str] = None


class ScanRequest(BaseModel):
    content: str
    destination: Optional[str] = ""
    source: Optional[str] = "clipboard"
    hostname: Optional[str] = "unknown"
    username: Optional[str] = "unknown"
    report: Optional[bool] = False
    incidentType: Optional[str] = None
    os: Optional[str] = "unknown"
    context: Optional[Dict[str, Any]] = None


class ApiKeyCreate(BaseModel):
    label: str = Field(..., min_length=1, max_length=128)


class DeviceEnrollRequest(BaseModel):
    hostname: str = Field(..., min_length=1, max_length=128)
    username: Optional[str] = "endpoint.user"
    os: Optional[str] = "windows"
    ip_address: Optional[str] = "127.0.0.1"


class DeviceCommandRequest(BaseModel):
    type: str = Field(..., min_length=1, max_length=64)
    payload: Optional[Any] = None


class BulkCommandRequest(BaseModel):
    type: str = Field(..., min_length=1, max_length=64)
    deviceIds: List[str]


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatCompletionRequest(BaseModel):
    messages: List[ChatMessage]
    model: Optional[str] = "gpt-4o"
    temperature: Optional[float] = 0.7
    user_id: Optional[str] = None


class CleanRequest(BaseModel):
    text: str


class VaultKeyCreate(BaseModel):
    provider: str
    key: str = Field(..., min_length=6)
    label: str


class ManagedModelCreate(BaseModel):
    name: str
    provider: str
    type: Optional[str] = "cloud"
    endpoint: Optional[str] = ""
    costPer1k: Optional[float] = 0.005
    color: Optional[str] = "#10b981"


class PrivateLLMCreate(BaseModel):
    name: str
    engine: str
    endpoint: str
    model: str
    purpose: Optional[str] = "redaction"
    maxTokens: Optional[int] = 4096
    contextWindow: Optional[int] = 8192
    gpuLayers: Optional[int] = 0


class CustomDlpPolicyCreate(BaseModel):
    pattern: str = Field(..., min_length=2, max_length=256)
    label: Optional[str] = "INTERNAL_CODENAME"


class ShadowAIToggleRequest(BaseModel):
    id: str
    blocked: bool
