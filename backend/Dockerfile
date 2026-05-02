# Sentinel backend — Flask + SQLAlchemy + JWT + 18-pattern detection engine.
# Runs on port 8001 so it coexists with the AI-DLP FastAPI backend on 8000.

FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential libpq-dev curl \
 && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8001/api/sentinel/health || exit 1

CMD ["gunicorn", "-w", "4", "-b", "0.0.0.0:8001", "--access-logfile", "-", "app:create_app()"]
