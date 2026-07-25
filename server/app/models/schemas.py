from __future__ import annotations
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, EmailStr, Field
from datetime import datetime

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
    password: str
    displayName: Optional[str] = None
    department: Optional[str] = "General"
    role: Optional[str] = "employee"

class UserUpdate(BaseModel):
    displayName: Optional[str] = None
    department: Optional[str] = None
    role: Optional[str] = None
    status: Optional[str] = None

class IncidentCreate(BaseModel):
    username: str
    hostname: str
    source: Optional[str] = "clipboard"
    destination: Optional[str] = ""
    incidentType: Optional[str] = "Generic"
    riskScore: Optional[int] = 0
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
    blockThreshold: Optional[int] = 60
    blockedDomains: Optional[List[str]] = []
    enforcementLevel: Optional[str] = "warn"
    scope: Optional[str] = "all"
    scopeValues: Optional[List[str]] = []
    expressionRule: Optional[str] = None

class PolicyUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    enabled: Optional[bool] = None
    blockThreshold: Optional[int] = None
    blockedDomains: Optional[List[str]] = None
    enforcementLevel: Optional[str] = None
    scope: Optional[str] = None
    scopeValues: Optional[List[str]] = None
    expressionRule: Optional[str] = None

class ScanRequest(BaseModel):
    content: str
    context: Optional[Dict[str, Any]] = None

class ApiKeyCreate(BaseModel):
    label: str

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
