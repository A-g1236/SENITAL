# Sentinel × AI-DLP — merged product

A single security console that combines:

- **AI-DLP** — Shield.ai's secure-AI-proxy + redaction gateway with chat
  interface, key vault, model registry, private LLM management, cost
  analytics, and compliance reporting.
- **Sentinel** — endpoint-side DLP: a Python agent watches clipboards /
  network / browsers on every workstation, scans for PII and secrets, and
  reports incidents back to the same admin console.

Both halves run behind one Next.js frontend, one auth surface, one
dashboard. The Sentinel module appears as a new section in the existing
admin sidebar.

```
┌──────────────────────────────────────────────────────────┐
│             AI-DLP frontend (Next.js, :3000)              │
│  Shield Admin · Sentinel section                          │
└────────────┬───────────────────────────┬─────────────────┘
             │                           │
   /api/v1/* │                           │ /api/sentinel/*
             ▼                           ▼
   ┌──────────────────┐         ┌────────────────────┐
   │ AI-DLP backend   │         │ Sentinel backend    │
   │ Flask, :8000     │         │ Flask, :8001        │
   │ chat/proxy/redact│         │ endpoint DLP        │
   └──────────────────┘         └─────────┬──────────┘
                                          │ X-Sentinel-Agent-Key
                                          ▼
                                ┌────────────────────┐
                                │ Sentinel agent     │
                                │ (cross-platform)   │
                                └────────────────────┘
```

## Repo layout

```
SENITAL/
├── ai-dlp/                AI-DLP code (frontend + backend) — UI is canonical
│   ├── frontend/          Next.js 16 + React 19 — Shield admin console
│   └── backend/           Flask — chat/proxy/redaction
├── backend/               Sentinel Flask backend (endpoint DLP)
├── agent/                 Sentinel cross-platform endpoint agent
├── frontend-legacy/       Original Sentinel-only UI — archived for reference
├── infra/                 launchd / systemd unit files
├── docker-compose.yml     three services + Postgres
└── Makefile
```

## Quick start (docker)

```bash
docker compose up --build
# → http://localhost:3000  (AI-DLP frontend, Sentinel section in sidebar)
```

## Quick start (local)

```bash
make install      # frontend + both backends + agent

# terminal 1 — Sentinel backend (endpoint DLP) on :8001
make seed && make sentinel-backend

# terminal 2 — AI-DLP backend (chat/proxy) on :8000
make aidlp-backend

# terminal 3 — single frontend on :3000
make frontend

# terminal 4 (optional) — endpoint agent
make agent
```

Login (Sentinel side): `admin@sentinel.local` / `sentinel123`.

## How the merge works

- **Backend isolation** — the two Flask apps stay completely separate. AI-DLP
  routes (`/api/auth/login`, `/api/v1/*`) hit port 8000; Sentinel routes
  (`/api/sentinel/auth/*`, `/api/sentinel/v1/*`) hit port 8001.
- **One frontend** — `ai-dlp/frontend/next.config.ts` has rewrites for both
  prefixes. The browser sees a single origin, no CORS, no second login.
- **Sidebar integration** — `ai-dlp/frontend/src/app/admin/AdminDashboard.tsx`
  was extended with a "Sentinel" section. New views live in
  `ai-dlp/frontend/src/app/admin/sentinel/`:
  - `SentinelIncidentsView` — endpoint-detected incidents with risk filter
    + status filter + detail modal.
  - `SentinelEndpointsView` — agent fleet with online/stale/offline counts.
  - `SentinelPoliciesView` — detection policy CRUD with threshold slider.
  - `SentinelForensicsView` — per-user timeline + arbitrary-key correlation
    clusters.
- **AI-DLP UI style** — all new views use AI-DLP's `Panel`, `EmptyState`,
  `RiskBadge`, `Skeleton`, and `TableRowSkeleton` from
  `ai-dlp/frontend/src/app/admin/components.tsx`. No new component library.
- **Auth** — login still goes through AI-DLP's existing `/api/auth/login`.
  Sentinel routes are configured to accept the same session cookie domain.
  (The Sentinel backend has its own admin user; for a unified-auth follow-up
  we'd point both at the same user table.)

## Sentinel API surface (`/api/sentinel/v1/*`)

```
auth/login | logout | me
stats
incidents [GET POST] /:id [GET PATCH]
policies  [GET POST] /:id [PATCH DELETE]
users
endpoints
scan                                       (X-Sentinel-Agent-Key)
patterns                                   (X-Sentinel-Agent-Key)
api-keys  [GET POST] /:id [PATCH DELETE]
audit
forensics/users/:username/timeline
forensics/incidents/:id/related
forensics/correlate?by=destination|username|hostname|incidentType
reports/weekly-summary.pdf
```

## Detection engine

`backend/app/detection/` — 18 regex patterns with Luhn validation for
credit cards, masked previews, and a 1.15× multiplier for known public-AI
domains. Aggregated risk = top finding + 30 % of the rest, capped at 100.

## Tests

```bash
make test           # 20 backend + 3 agent tests
make typecheck      # AI-DLP frontend tsc
```

## Branches in this repo

- `main` — original AI-DLP
- `sentinel-merge` — this commit; AI-DLP plus the Sentinel module folded in

To push:

```bash
git push -u origin sentinel-merge
```
