from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any

class ChatMessage(BaseModel):
    role: str = Field(..., description="The role of the communicator (user, assistant, system)")
    content: str = Field(..., description="The content of the message")

class LoginRequest(BaseModel):
    username: str
    password: str
    remember: bool = False

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    orgId: str = "default"

class OrgProvisionRequest(BaseModel):
    org_name: str
    admin_email: str
    admin_password: str
    admin_display_name: Optional[str] = None

class OrgProvisionResponse(BaseModel):
    org_id: str
    org_name: str
    admin_email: str
    message: str = "Organization provisioned successfully"

class ChatCompletionRequest(BaseModel):
    model: str = Field(..., description="The ID of the model to use (e.g., gpt-4o, claude-3-5-sonnet, gemini-1.5-pro, deepseek-v3)")
    messages: List[ChatMessage]
    temperature: Optional[float] = 1.0
    max_tokens: Optional[int] = None
    stream: Optional[bool] = False

class ChatCompletionResponse(BaseModel):
    id: str
    object: str = "chat.completion"
    created: int
    model: str
    choices: List[Dict[str, Any]]
    usage: Dict[str, Any]
    redacted: bool = False
    redactions: List[str] = []

class CleanRequest(BaseModel):
    user_prompt: str = Field(..., description="The original prompt to be cleaned")
    sensitivity_level: int = Field(3, ge=1, le=5, description="Sensitivity level (1-5)")

class CleanResponse(BaseModel):
    cleaned_prompt: str
    metadata: Dict[str, str] = Field(..., description="Mapping of [PLACEHOLDER] to original tokens")
    latency_ms: float

# ── MANAGEMENT SCHEMAS ──

class UserCreate(BaseModel):
    email: str
    displayName: str = "New User"
    role: str = "employee"
    department: str = ""
    authMethod: str = "email"
    permissions: Dict[str, Any] = {}

class UserUpdate(BaseModel):
    id: str
    displayName: Optional[str] = None
    role: Optional[str] = None
    status: Optional[str] = None
    department: Optional[str] = None
    mfaEnabled: Optional[bool] = None
    permissions: Optional[Dict[str, Any]] = None

class InviteUserRequest(BaseModel):
    email: str
    role: str = "employee"
    department: str = ""

class InviteUserResponse(BaseModel):
    token: str
    invite_url: str
    email: str

class InvitationDetails(BaseModel):
    email: str
    orgName: str
    role: str

class CompleteSignupRequest(BaseModel):
    token: str
    displayName: str
    password: str
