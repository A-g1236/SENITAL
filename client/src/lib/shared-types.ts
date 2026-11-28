// Shared types for the admin dashboard
export type Provider = string;
export type ViewName =
  | "overview"
  | "vault"
  | "feed"
  | "models"
  | "private-llm"
  | "users"
  | "cost-analytics"
  | "compliance"
  | "dlp-policies"
  // Sentinel module — endpoint-side DLP
  | "sentinel-incidents"
  | "sentinel-endpoints"
  | "sentinel-policies"
  | "shadow-ai"
  | "sentinel-forensics"
  | "sentinel-reports"
  | "threat-intel";

// ── Multi-Tenant IDAM ──
export interface Organization {
  id: string; name: string; slug: string;
  plan: "starter" | "business" | "enterprise";
  redactionLevel: "strict" | "standard" | "relaxed";
  maxUsers: number; maxModels: number;
  createdAt: string;
}

export interface TokenUsageRecord {
  id: string; userId: string; orgId: string;
  model: string; inputTokens: number; outputTokens: number;
  costUsd: number; timestamp: string; department: string;
}

export interface UserPermissions {
  canAccessChat: boolean; canViewAuditLogs: boolean; canManageKeys: boolean;
  canKillModels: boolean; canManageUsers: boolean; canConfigurePrivateLLM: boolean;
  canExportData: boolean; maxDailyRequests: number; allowedModels: string[];
  redactionLevel: "strict" | "standard" | "relaxed"; dataRetentionDays: number;
}

export interface UserDTO {
  id: string; email: string; displayName: string;
  role: "org_owner" | "admin" | "manager" | "analyst" | "employee" | "viewer";
  authMethod: "email" | "microsoft" | "google" | "okta" | "saml";
  department: string; status: "active" | "suspended" | "invited";
  permissions: UserPermissions; createdAt: string; lastLogin: string | null;
  mfaEnabled: boolean; avatar: string;
}

export interface ApiKeyDTO {
  id: string; provider: Provider; maskedKey: string; label: string;
  status: "active" | "revoked"; createdAt: string; lastUsed: string | null; requestCount: number;
}

export interface SecurityEventDTO {
  id: string; timestamp: string; userId: string;
  riskLevel: "critical" | "high" | "medium" | "low";
  action: string; originalEntity: string; model: string; prompt?: string;
}

export interface ModelDTO {
  id: string; name: string; provider: string; type: "cloud" | "local";
  endpoint: string; status: "active" | "killed"; latency: number;
  requests24h: number; costPer1k: number; color: string; addedAt: string;
}

export interface PrivateLLMDTO {
  id: string; name: string; engine: string; endpoint: string; model: string;
  purpose: "redaction" | "classification" | "embedding" | "general";
  status: "connected" | "disconnected" | "testing";
  maxTokens: number; contextWindow: number; gpuLayers: number;
  addedAt: string; lastPing: string | null; latencyMs: number | null;
}

export interface StatsDTO {
   scanned: number; violations: number; spend: number;
   avgLatency: number; bertLatency: number; sparkline: { v: number }[];
   estimatedSavings: number; formattedSavings: string;
   orgId?: string; orgName?: string;
}

import { secureFetch } from "./api";

export interface ChatMessage {
     id: number;
     role: "user" | "assistant";
     content: string;
     redacted?: boolean | { [type: string]: number };
 }

// Centralized API client wrapper
export async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
   return secureFetch<T>(url, options);
}
