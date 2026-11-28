// Sentinel module — endpoint DLP types.
// Mirror the Python backend's response shapes under /api/sentinel/v1.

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
  source: "clipboard" | "network" | "upload" | "browser" | "process_monitor" | "usb_monitor" | string;
  destination: string;
  incidentType: string;
  riskScore: number;
  severity: string;
  findings: SentinelFinding[];
  contentSnippet: string;
  blocked: boolean;
  resolved: boolean;
  assignedTo?: string | null;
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
  macAddress: string;
  architecture: string;
  lastSeen: string;
  incidentCount: number;
  status: "online" | "stale" | "offline" | string;
  trustScore: number;
  cpuUsage: number;
  memoryUsage: number;
  diskUsage: number;
  networkBytesSent: number;
  networkBytesReceived: number;
  uptimeSeconds: number;
  blockedRequests: number;
  activeWindow: string;
  policyId?: string | null;
  policyVersion: string;
  components: Record<string, { name: string; status: string; message?: string }> | null;
}

export interface DeviceCommand {
  id: string;
  deviceId: string;
  commandType: string;
  payload: unknown;
  status: "pending" | "sent" | "completed" | "failed";
  result: unknown;
  issuedBy: string;
  createdAt: string;
  sentAt?: string | null;
  completedAt?: string | null;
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

export interface FleetStats {
  total: number;
  online: number;
  stale: number;
  offline: number;
  byPlatform: { platform: string; count: number }[];
  avgCpu: number;
  avgMemory: number;
  totalIncidents: number;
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
