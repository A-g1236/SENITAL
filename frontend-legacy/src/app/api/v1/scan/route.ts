import { NextResponse } from "next/server";

// Lightweight in-process scanner for the mock API. The real engine lives in
// the Python backend (backend/app/detection). Keep these aligned.
const PATTERNS: { type: string; regex: RegExp; risk: number }[] = [
  { type: "ssn", regex: /\b\d{3}-\d{2}-\d{4}\b/g, risk: 50 },
  { type: "credit_card", regex: /\b(?:\d[ -]*?){13,16}\b/g, risk: 45 },
  { type: "email", regex: /\b[\w._%+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, risk: 10 },
  { type: "aws_key", regex: /\bAKIA[0-9A-Z]{16}\b/g, risk: 60 },
  { type: "github_token", regex: /\bghp_[A-Za-z0-9]{36}\b/g, risk: 55 },
  { type: "private_key", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, risk: 70 },
  { type: "jwt", regex: /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, risk: 30 },
  { type: "phone", regex: /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g, risk: 12 },
];

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { content?: string };
  const content = body.content ?? "";
  const findings = PATTERNS.flatMap((p) => {
    const matches = content.match(p.regex);
    if (!matches) return [];
    return [{
      type: p.type,
      count: matches.length,
      riskContribution: Math.min(p.risk + (matches.length - 1) * 5, 100),
      example: matches[0]?.slice(0, 24),
    }];
  });
  const riskScore = Math.min(
    findings.reduce((a, f) => a + f.riskContribution, 0),
    100,
  );
  return NextResponse.json({ riskScore, findings, blocked: riskScore >= 60 });
}
