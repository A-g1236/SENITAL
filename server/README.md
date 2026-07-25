# SENITAL Backend Server Package (`/server`)

Production-ready, unified FastAPI microservice providing:
- **AI-DLP Security Gateway**: Chat proxy, PII/Secret redaction, model registry, cost tracking.
- **Sentinel Endpoint DLP**: Incidents, agent management, policy enforcement, forensics, telemetry.

---

## 🛠 Local Setup & Development

### 1. Requirements
- Python 3.10+
- `pip` / `venv`

### 2. Environment Configuration
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

### 3. Install Dependencies
```bash
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 4. Run Development Server
```bash
python run.py
# Server starts on http://localhost:8000
```

---

## 🚀 Health Check & API Docs
- **Health Check:** `http://localhost:8000/health`
- **Swagger Documentation:** `http://localhost:8000/docs`
- **ReDoc Documentation:** `http://localhost:8000/redoc`

---

## 🐳 Docker Deployment

Build and run using Docker:
```bash
docker build -t senital-server .
docker run -d -p 8000:8000 --env-file .env --name senital-server-container senital-server
```
