import { NextResponse } from "next/server";

// Mirrors the backend pattern catalog (subset, sufficient for agent demo).
const patterns = [
  { type: "ssn", label: "US SSN", regex: "\\b\\d{3}-\\d{2}-\\d{4}\\b", flags: 0, baseRisk: 50 },
  { type: "credit_card", label: "Credit card", regex: "\\b(?:\\d[ -]?){13,19}\\b", flags: 0, baseRisk: 45, validator: "luhn" },
  { type: "email", label: "Email", regex: "\\b[\\w._%+-]+@[\\w.-]+\\.[A-Za-z]{2,}\\b", flags: 0, baseRisk: 10 },
  { type: "aws_access_key", label: "AWS access key", regex: "\\bAKIA[0-9A-Z]{16}\\b", flags: 0, baseRisk: 60 },
  { type: "github_token", label: "GitHub PAT", regex: "\\bghp_[A-Za-z0-9]{36}\\b", flags: 0, baseRisk: 55 },
  { type: "private_key", label: "PEM private key", regex: "-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----", flags: 0, baseRisk: 70 },
];

export async function GET() {
  return NextResponse.json({ version: "mock-v1", patterns });
}
