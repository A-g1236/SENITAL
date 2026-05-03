import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const sentinelBackendUrl = process.env.SENTINEL_BACKEND_URL ?? "http://127.0.0.1:8001";

const nextConfig: NextConfig = {
  output: process.env.STANDALONE === "true" ? "export" : undefined,
  async headers() {
    if (process.env.STANDALONE === "true") return [];
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  async rewrites() {
    if (process.env.STANDALONE === "true") return [];
    return [
      {
        source: "/api/login",
        destination: "http://127.0.0.1:8000/api/login",
      },
      {
        source: "/api/verify",
        destination: "http://127.0.0.1:8000/api/verify",
      },
      {
        source: "/api/forgot-password",
        destination: "http://127.0.0.1:8000/api/forgot-password",
      },
      {
        source: "/api/reset-password",
        destination: "http://127.0.0.1:8000/api/reset-password",
      },
      {
        source: "/api/v1/:path*",
        destination: "http://127.0.0.1:8000/api/v1/:path*",
      },
      {
        source: "/v1/:path*",
        destination: "http://127.0.0.1:8000/v1/:path*",
      },
      // ── Sentinel module — endpoint-side DLP (separate Flask backend) ──
      {
        source: "/api/sentinel/:path*",
        destination: `${sentinelBackendUrl}/api/sentinel/:path*`,
      },
    ];
  },
};

export default nextConfig;
