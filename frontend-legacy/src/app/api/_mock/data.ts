import type {
  DashboardStats,
  Incident,
  Policy,
  User,
  Endpoint,
  AuthSession,
  ApiKey,
  AuditEvent,
} from "@/lib/types";

// In-memory stores. Reset on server restart. Adequate for demo.

export const session: AuthSession = {
  id: "u_admin",
  email: "admin@sentinel.local",
  username: "admin",
  role: "admin",
  orgName: "Acme Security",
};

const NOW = Date.now();
const minutes = (m: number) => new Date(NOW - m * 60_000).toISOString();
const days = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

export const incidents: Incident[] = [
  {
    id: "inc_001",
    timestamp: minutes(2),
    username: "j.smith",
    hostname: "JSMITH-MBP",
    source: "clipboard",
    destination: "chat.openai.com",
    incidentType: "PII to public AI",
    riskScore: 92,
    findings: [
      { type: "ssn", count: 1, riskContribution: 50, example: "•••-••-1234" },
      { type: "email", count: 2, riskContribution: 20 },
      { type: "credit_card", count: 1, riskContribution: 22, example: "•••• 4242" },
    ],
    contentSnippet:
      "Hi, can you help me draft an email to John (john.doe@acme.com)? His SSN is 123-45-6789 and...",
    blocked: true,
    resolved: false,
  },
  {
    id: "inc_002",
    timestamp: minutes(8),
    username: "m.patel",
    hostname: "MPATEL-WIN",
    source: "browser",
    destination: "claude.ai",
    incidentType: "Source code leak",
    riskScore: 71,
    findings: [
      { type: "aws_key", count: 1, riskContribution: 60, example: "AKIA••••••••••••WXYZ" },
      { type: "private_key", count: 1, riskContribution: 11 },
    ],
    contentSnippet:
      "Why is this Lambda failing?\nAWS_ACCESS_KEY_ID=AKIA1234567890ABCDEF\n-----BEGIN RSA PRIVATE KEY-----",
    blocked: true,
    resolved: false,
  },
  {
    id: "inc_003",
    timestamp: minutes(22),
    username: "l.kim",
    hostname: "LKIM-MBP",
    source: "network",
    destination: "gemini.google.com",
    incidentType: "Customer data exposure",
    riskScore: 64,
    findings: [
      { type: "email", count: 12, riskContribution: 40 },
      { type: "phone", count: 5, riskContribution: 24 },
    ],
    contentSnippet:
      "Please summarize this customer list:\nname,email,phone\nJane Doe,jane@cust.com,(555) 010-9988...",
    blocked: false,
    resolved: false,
  },
  {
    id: "inc_004",
    timestamp: minutes(45),
    username: "r.alvarez",
    hostname: "RALVAREZ-LIN",
    source: "upload",
    destination: "huggingface.co",
    incidentType: "API key exposure",
    riskScore: 58,
    findings: [
      { type: "github_token", count: 1, riskContribution: 45, example: "ghp_••••••••••••••••" },
      { type: "jwt", count: 1, riskContribution: 13 },
    ],
    contentSnippet:
      "Uploading config.yaml: github_token: ghp_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789",
    blocked: false,
    resolved: true,
  },
  {
    id: "inc_005",
    timestamp: minutes(78),
    username: "s.nakamura",
    hostname: "SNAKA-WIN",
    source: "clipboard",
    destination: "chat.openai.com",
    incidentType: "Internal document",
    riskScore: 34,
    findings: [
      { type: "internal_url", count: 3, riskContribution: 21 },
      { type: "email", count: 1, riskContribution: 13 },
    ],
    contentSnippet:
      "Internal Q3 OKRs: see https://wiki.acme.internal/q3-okrs and https://confluence.acme.internal/...",
    blocked: false,
    resolved: false,
  },
  {
    id: "inc_006",
    timestamp: minutes(120),
    username: "j.smith",
    hostname: "JSMITH-MBP",
    source: "clipboard",
    destination: "chat.openai.com",
    incidentType: "PII to public AI",
    riskScore: 81,
    findings: [{ type: "ssn", count: 1, riskContribution: 50 }, { type: "address", count: 1, riskContribution: 31 }],
    contentSnippet: "Generate a cover letter for: SSN 987-65-4321, 123 Main St, Springfield IL...",
    blocked: true,
    resolved: true,
  },
  {
    id: "inc_007",
    timestamp: minutes(180),
    username: "d.wong",
    hostname: "DWONG-MBP",
    source: "browser",
    destination: "perplexity.ai",
    incidentType: "Healthcare PHI",
    riskScore: 88,
    findings: [
      { type: "medical_record", count: 1, riskContribution: 55 },
      { type: "patient_name", count: 1, riskContribution: 33 },
    ],
    contentSnippet: "Patient John Doe, MRN 0000-1234, diagnosed with...",
    blocked: true,
    resolved: false,
  },
  {
    id: "inc_008",
    timestamp: minutes(240),
    username: "a.kowalski",
    hostname: "AKOW-LIN",
    source: "network",
    destination: "you.com",
    incidentType: "Database connection string",
    riskScore: 76,
    findings: [{ type: "db_connection", count: 1, riskContribution: 76, example: "postgres://••••" }],
    contentSnippet: "fix this query: postgres://admin:secret123@db-prod.acme.com:5432/customers",
    blocked: true,
    resolved: false,
  },
];

export const policies: Policy[] = [
  {
    id: "pol_default",
    name: "Block PII to public AI",
    description: "Prevents PII (SSN, credit cards, health records) from reaching ChatGPT, Claude, Gemini.",
    enabled: true,
    blockThreshold: 60,
    blockedDomains: ["chat.openai.com", "claude.ai", "gemini.google.com", "perplexity.ai", "you.com"],
    enforcementLevel: "block",
    scope: "all",
    scopeValues: [],
    createdAt: days(45),
    updatedAt: days(2),
    createdBy: "admin",
  },
  {
    id: "pol_secrets",
    name: "Block credentials & secrets",
    description: "Catches AWS/GCP/Azure keys, GitHub tokens, JWTs, and private keys before they leave the device.",
    enabled: true,
    blockThreshold: 50,
    blockedDomains: ["chat.openai.com", "claude.ai", "huggingface.co"],
    enforcementLevel: "block",
    scope: "all",
    scopeValues: [],
    createdAt: days(40),
    updatedAt: days(7),
    createdBy: "admin",
  },
  {
    id: "pol_warn",
    name: "Warn on internal URLs",
    description: "Soft-warns employees pasting internal Confluence/wiki URLs into public AI tools.",
    enabled: true,
    blockThreshold: 30,
    blockedDomains: [],
    enforcementLevel: "warn",
    scope: "all",
    scopeValues: [],
    createdAt: days(28),
    updatedAt: days(14),
    createdBy: "admin",
  },
  {
    id: "pol_phi",
    name: "HIPAA — block PHI",
    description: "Strict block on patient identifiers, MRNs, and clinical notes.",
    enabled: true,
    blockThreshold: 40,
    blockedDomains: [],
    enforcementLevel: "block",
    scope: "department",
    scopeValues: ["clinical", "billing"],
    createdAt: days(60),
    updatedAt: days(30),
    createdBy: "admin",
  },
  {
    id: "pol_monitor",
    name: "Engineering — monitor only",
    description: "No block, just log. Used during initial rollout for the eng team.",
    enabled: false,
    blockThreshold: 70,
    blockedDomains: [],
    enforcementLevel: "monitor",
    scope: "department",
    scopeValues: ["engineering"],
    createdAt: days(90),
    updatedAt: days(60),
    createdBy: "admin",
  },
];

export const users: User[] = [
  { id: "u1", username: "j.smith", email: "j.smith@acme.com", department: "Sales", role: "employee", riskScore: 87, incidentCount: 14, lastIncidentAt: minutes(2), status: "active", createdAt: days(180) },
  { id: "u2", username: "m.patel", email: "m.patel@acme.com", department: "Engineering", role: "employee", riskScore: 72, incidentCount: 9, lastIncidentAt: minutes(8), status: "active", createdAt: days(220) },
  { id: "u3", username: "l.kim", email: "l.kim@acme.com", department: "Customer Success", role: "manager", riskScore: 61, incidentCount: 7, lastIncidentAt: minutes(22), status: "active", createdAt: days(310) },
  { id: "u4", username: "r.alvarez", email: "r.alvarez@acme.com", department: "Engineering", role: "employee", riskScore: 54, incidentCount: 5, lastIncidentAt: minutes(45), status: "active", createdAt: days(95) },
  { id: "u5", username: "s.nakamura", email: "s.nakamura@acme.com", department: "Marketing", role: "employee", riskScore: 28, incidentCount: 3, lastIncidentAt: minutes(78), status: "active", createdAt: days(420) },
  { id: "u6", username: "d.wong", email: "d.wong@acme.com", department: "Clinical", role: "analyst", riskScore: 84, incidentCount: 6, lastIncidentAt: minutes(180), status: "active", createdAt: days(140) },
  { id: "u7", username: "a.kowalski", email: "a.kowalski@acme.com", department: "Engineering", role: "employee", riskScore: 70, incidentCount: 4, lastIncidentAt: minutes(240), status: "active", createdAt: days(80) },
  { id: "u8", username: "b.osei", email: "b.osei@acme.com", department: "Finance", role: "employee", riskScore: 12, incidentCount: 0, lastIncidentAt: null, status: "active", createdAt: days(60) },
  { id: "u9", username: "c.muller", email: "c.muller@acme.com", department: "HR", role: "manager", riskScore: 19, incidentCount: 1, lastIncidentAt: days(20), status: "active", createdAt: days(540) },
  { id: "u10", username: "ex.contractor", email: "ex@acme.com", department: "Engineering", role: "viewer", riskScore: 95, incidentCount: 12, lastIncidentAt: days(35), status: "suspended", createdAt: days(40) },
];

export const endpoints: Endpoint[] = [
  { id: "e1", hostname: "JSMITH-MBP", username: "j.smith", os: "macos", osVersion: "14.5", agentVersion: "0.1.0", status: "online", lastSeen: minutes(0), ipAddress: "10.0.12.42", incidentCount: 14 },
  { id: "e2", hostname: "MPATEL-WIN", username: "m.patel", os: "windows", osVersion: "11", agentVersion: "0.1.0", status: "online", lastSeen: minutes(1), ipAddress: "10.0.12.51", incidentCount: 9 },
  { id: "e3", hostname: "LKIM-MBP", username: "l.kim", os: "macos", osVersion: "14.4", agentVersion: "0.1.0", status: "online", lastSeen: minutes(2), ipAddress: "10.0.13.18", incidentCount: 7 },
  { id: "e4", hostname: "RALVAREZ-LIN", username: "r.alvarez", os: "linux", osVersion: "Ubuntu 22.04", agentVersion: "0.1.0", status: "online", lastSeen: minutes(3), ipAddress: "10.0.13.22", incidentCount: 5 },
  { id: "e5", hostname: "SNAKA-WIN", username: "s.nakamura", os: "windows", osVersion: "10", agentVersion: "0.0.9", status: "stale", lastSeen: minutes(35), ipAddress: "10.0.14.7", incidentCount: 3 },
  { id: "e6", hostname: "DWONG-MBP", username: "d.wong", os: "macos", osVersion: "14.5", agentVersion: "0.1.0", status: "online", lastSeen: minutes(0), ipAddress: "10.0.15.4", incidentCount: 6 },
  { id: "e7", hostname: "AKOW-LIN", username: "a.kowalski", os: "linux", osVersion: "Fedora 40", agentVersion: "0.1.0", status: "online", lastSeen: minutes(4), ipAddress: "10.0.13.91", incidentCount: 4 },
  { id: "e8", hostname: "BOSEI-MBP", username: "b.osei", os: "macos", osVersion: "14.5", agentVersion: "0.1.0", status: "online", lastSeen: minutes(8), ipAddress: "10.0.16.20", incidentCount: 0 },
  { id: "e9", hostname: "CMULLER-WIN", username: "c.muller", os: "windows", osVersion: "11", agentVersion: "0.1.0", status: "online", lastSeen: minutes(11), ipAddress: "10.0.16.31", incidentCount: 1 },
  { id: "e10", hostname: "OLD-LAPTOP-22", username: "ex.contractor", os: "windows", osVersion: "10", agentVersion: "0.0.7", status: "offline", lastSeen: days(35), ipAddress: "—", incidentCount: 12 },
];

export function buildStats(): DashboardStats {
  const cutoff = NOW - 86_400_000;
  const last24h = incidents.filter((i) => new Date(i.timestamp).getTime() >= cutoff);
  const blocked = incidents.filter((i) => i.blocked).length;
  const avgRisk =
    incidents.length > 0
      ? incidents.reduce((a, i) => a + i.riskScore, 0) / incidents.length
      : 0;

  // 24-hour sparkline (1-hour buckets)
  const sparkline = Array.from({ length: 24 }, (_, h) => {
    const bucketStart = NOW - (23 - h) * 3_600_000;
    const bucketEnd = bucketStart + 3_600_000;
    const v = incidents.filter((i) => {
      const t = new Date(i.timestamp).getTime();
      return t >= bucketStart && t < bucketEnd;
    }).length;
    return { v };
  });

  const typeCounts = new Map<string, number>();
  for (const i of incidents) {
    typeCounts.set(i.incidentType, (typeCounts.get(i.incidentType) ?? 0) + 1);
  }
  const byType = Array.from(typeCounts.entries())
    .map(([type, count]) => ({ type: type.length > 18 ? type.slice(0, 18) + "…" : type, count }))
    .sort((a, b) => b.count - a.count);

  const topUsers = [...users]
    .sort((a, b) => b.riskScore - a.riskScore)
    .slice(0, 5)
    .map((u) => ({ username: u.username, risk: u.riskScore, incidents: u.incidentCount }));

  return {
    incidents24h: last24h.length,
    blockedTotal: blocked,
    avgRiskScore: avgRisk,
    totalIncidents: incidents.length,
    activeEndpoints: endpoints.filter((e) => e.status === "online").length,
    totalUsers: users.length,
    sparkline,
    byType,
    topUsers,
  };
}

export function genId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export const apiKeys: ApiKey[] = [
  {
    id: "ak_demo01",
    label: "prod-fleet",
    maskedKey: "sk_sentinel_AbC1Z9…o001",
    status: "active",
    revoked: false,
    createdAt: days(60),
    createdBy: "admin",
    lastUsedAt: minutes(0),
    requestCount: 184_215,
  },
  {
    id: "ak_demo02",
    label: "staging",
    maskedKey: "sk_sentinel_DeF2Y8…o002",
    status: "active",
    revoked: false,
    createdAt: days(30),
    createdBy: "admin",
    lastUsedAt: minutes(11),
    requestCount: 2_417,
  },
  {
    id: "ak_demo03",
    label: "rotated 2026-Q1",
    maskedKey: "sk_sentinel_OldKey…o003",
    status: "revoked",
    revoked: true,
    createdAt: days(120),
    createdBy: "admin",
    lastUsedAt: days(40),
    requestCount: 88_201,
  },
];

export const auditEvents: AuditEvent[] = [
  {
    id: "aud_001",
    timestamp: minutes(0),
    actorId: "u_admin",
    actorEmail: "admin@sentinel.local",
    actorIp: "10.0.0.4",
    action: "auth.login",
    targetType: "user",
    targetId: "u_admin",
    detail: null,
  },
  {
    id: "aud_002",
    timestamp: minutes(12),
    actorId: "u_admin",
    actorEmail: "admin@sentinel.local",
    actorIp: "10.0.0.4",
    action: "policy.update",
    targetType: "policy",
    targetId: "pol_default",
    detail: { enabled: true, blockThreshold: 60 },
  },
  {
    id: "aud_003",
    timestamp: minutes(28),
    actorId: "u_admin",
    actorEmail: "admin@sentinel.local",
    actorIp: "10.0.0.4",
    action: "apikey.create",
    targetType: "api_key",
    targetId: "ak_demo02",
    detail: { label: "staging" },
  },
];
