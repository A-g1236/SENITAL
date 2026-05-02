// Sentinel module — endpoint DLP types.
//
// These mirror the Python backend's response shapes under /api/sentinel/v1.
// They are intentionally separate from AI-DLP's existing chat/proxy types.

export interface SentinelFinding {
  type: string;
  label?: string;
  count: number;
  riskContribution: number;
  example?: string | null;
}

export interface SentinelIncident {
  id: string;
  timestamp: string;
  username: string;
  hostname: string;
  source: "clipboard" | "network" | "upload" | "browser" | string;
  destination: string;
  incidentType: string;
  riskScore: number;
  findings: SentinelFinding[];
  contentSnippet: string;
  blocked: boolean;
  resolved: boolean;
  notes?: string | null;
}

export interface SentinelEndpoint {
  id: string;
  hostname: string;
  username: string;
  os: string;
  osVersion: string;
  agentVersion: string;
  ipAddress: string;
  lastSeen: string;
  incidentCount: number;
  status: "online" | "stale" | "offline" | string;
}

export interface SentinelPolicy {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  blockThreshold: number;
  blockedDomains: string[];
  enforcementLevel: "monitor" | "warn" | "block" | string;
  scope: "all" | "department" | "user" | string;
  scopeValues: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface SentinelStats {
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

export interface SentinelTimeline {
  user: { id: string; username: string; email: string; riskScore: number; incidentCount: number };
  timeline: SentinelIncident[];
  summary: {
    totalIncidents: number;
    blocked: number;
    topFindings: [string, number][];
    topDestinations: [string, number][];
  };
}

export interface SentinelCluster {
  key: string;
  count: number;
  totalRisk: number;
  avgRisk: number;
  blocked: number;
  incidentIds: string[];
}
