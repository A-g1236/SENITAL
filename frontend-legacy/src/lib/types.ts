export type ViewName = "overview" | "incidents" | "policies" | "users" | "endpoints" | "reports" | "settings";

export interface DashboardStats {
  incidents24h: number;
  blockedTotal: number;
  avgRiskScore: number;
  totalIncidents: number;
  activeEndpoints: number;
  totalUsers: number;
  sparkline: { v: number }[];
  byType: { type: string; count: number }[];
  topUsers: { username: string; risk: number; incidents: number }[];
}

export interface Incident {
  id: string;
  timestamp: string;
  username: string;
  hostname: string;
  source: "clipboard" | "network" | "upload" | "browser";
  destination: string;
  incidentType: string;
  riskScore: number;
  findings: Finding[];
  contentSnippet: string;
  blocked: boolean;
  resolved: boolean;
  notes?: string;
}

export interface Finding {
  type: string;
  count: number;
  riskContribution: number;
  example?: string;
}

export interface Policy {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  blockThreshold: number;
  blockedDomains: string[];
  enforcementLevel: "monitor" | "warn" | "block";
  scope: "all" | "department" | "user";
  scopeValues: string[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface User {
  id: string;
  username: string;
  email: string;
  department: string;
  role: "admin" | "manager" | "analyst" | "employee" | "viewer";
  riskScore: number;
  incidentCount: number;
  lastIncidentAt: string | null;
  status: "active" | "suspended";
  createdAt: string;
}

export interface Endpoint {
  id: string;
  hostname: string;
  username: string;
  os: "windows" | "macos" | "linux";
  osVersion: string;
  agentVersion: string;
  status: "online" | "offline" | "stale";
  lastSeen: string;
  ipAddress: string;
  incidentCount: number;
}

export interface AuthSession {
  id: string;
  email: string;
  username: string;
  role: User["role"];
  orgName: string;
}

export interface ApiKey {
  id: string;
  label: string;
  maskedKey: string;
  status: "active" | "revoked";
  revoked: boolean;
  createdAt: string;
  createdBy: string | null;
  lastUsedAt: string | null;
  requestCount: number;
  /** Only present on the response from POST /api/v1/api-keys */
  plaintextKey?: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actorId: string | null;
  actorEmail: string | null;
  actorIp: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  detail: unknown;
}
