# Sentinel × AI-DLP

A single security console combining:

- **AI-DLP** — Shield.ai's secure-AI-proxy + redaction gateway with chat,
  key vault, model registry, private LLMs, cost analytics, compliance
  reporting.
- **Sentinel** — endpoint-side DLP. A cross-platform Python agent watches
  clipboards / network / browsers, detects PII and secrets, and reports
  incidents back to the same admin console.

One Next.js dashboard, two Python backends behind it.

```
┌──────────────────────────────────────────────────────────┐
│                Next.js console  (:3000)                   │
│      Shield Admin · Sentinel section in sidebar           │
└────────────┬───────────────────────────┬─────────────────┘
             │                           │
   /api/v1/* │                           │ /api/sentinel/*
   /api/login│                           │
             ▼                           ▼
   ┌──────────────────┐         ┌────────────────────┐
   │ AI-DLP backend   │         │ Sentinel backend    │
   │ FastAPI :8000    │         │ Flask :8001         │
   │ chat/proxy/redact│         │ endpoint DLP        │
   └──────────────────┘         └─────────┬──────────┘
                                          │ X-Sentinel-Agent-Key
                                          ▼
                                ┌────────────────────┐
                                │ Sentinel agent     │
                                │ (Win/macOS/Linux)  │
                                └────────────────────┘
```

## Layout

```
.
├── frontend/          Next.js 16 + React 19 — Shield admin console
│   └── src/app/admin/sentinel/   Sentinel views (incidents, agents,
│                                  policies, forensics)
├── backend/           Sentinel Flask backend — endpoint DLP
│   ├── app/           Flask app factory + 18-pattern detection engine
│   ├── tests/         pytest suite
│   ├── run.py         dev entry point
│   └── seed.py        demo data
├── ai-dlp-backend/    AI-DLP FastAPI backend — chat / proxy / redaction
│   ├── core/          db, security, vault
│   ├── services/      proxy, redaction, semantic_shield, jailbreak_detector
│   ├── models/        Pydantic schemas
│   ├── prisma/        schema + Prisma client
│   └── scripts/       eval, packaging, pentest helpers
├── agent/             Sentinel cross-platform Python clipboard agent
├── docs/ai-dlp/       Preserved AI-DLP design docs
├── infra/             launchd + systemd unit files for the agent
├── docker-compose.yml three services + Postgres
├── Makefile           local dev commands
├── LICENSE, README.md, .env.example
```

## Quick start (docker)

```bash
docker compose up --build
# → http://localhost:3000
```

## Quick start (local)

```bash
make install      # frontend + both backends + agent

# terminal 1 — Sentinel Flask on :8001
make seed && make sentinel-backend

# terminal 2 — AI-DLP FastAPI on :8000
make aidlp-backend

# terminal 3 — Next.js on :3000
make frontend

# terminal 4 (optional) — Sentinel endpoint agent
make agent
```

## Login

Default AI-DLP admin (auto-seeded by AI-DLP backend on first start):

```
admin@shield.ai
Admin@Shield2026!
```

Once on `/admin`, scroll the sidebar to the **SENTINEL** section. The first
click on a Sentinel view auto-bootstraps a Sentinel session in the
background (demo helper in `frontend/src/app/admin/sentinel/api.ts`),
then loads real data from the Sentinel backend.

## How the merge works

- **Backend isolation** — the two Python services stay completely separate.
  AI-DLP routes (`/api/login`, `/api/v1/*`) hit port 8000; Sentinel routes
  (`/api/sentinel/auth/*`, `/api/sentinel/v1/*`) hit port 8001.
- **One frontend** — `frontend/next.config.ts` rewrites both prefixes. The
  browser sees a single origin. No CORS, no second login.
- **Sidebar integration** — `frontend/src/app/admin/AdminDashboard.tsx`
  has a "Sentinel" section with four views built using AI-DLP's existing
  `Panel` / `EmptyState` / `RiskBadge` / `Skeleton` components. No new
  component library was introduced.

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
make typecheck      # frontend tsc
```
