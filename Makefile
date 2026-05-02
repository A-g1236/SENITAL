.PHONY: help install seed sentinel-backend aidlp-backend frontend agent test test-backend test-agent typecheck up down clean

help:
	@echo "Sentinel × AI-DLP — merged product"
	@echo ""
	@echo "  Layout:"
	@echo "    frontend/        Next.js console (Shield admin + Sentinel views)"
	@echo "    backend/         Sentinel Flask backend (endpoint DLP)  :8001"
	@echo "    ai-dlp-backend/  AI-DLP FastAPI backend (chat/proxy)    :8000"
	@echo "    agent/           Sentinel cross-platform endpoint agent"
	@echo "    docs/            Preserved AI-DLP design docs"
	@echo ""
	@echo "  Targets:"
	@echo "    make install            install all deps"
	@echo "    make seed               seed Sentinel demo data"
	@echo "    make frontend           run Next.js on :3000"
	@echo "    make sentinel-backend   run Sentinel Flask on :8001"
	@echo "    make aidlp-backend      run AI-DLP FastAPI on :8000"
	@echo "    make agent              run the Sentinel endpoint agent"
	@echo "    make test               run all test suites"
	@echo "    make typecheck          type-check the frontend"
	@echo "    make up                 docker compose up --build"
	@echo "    make down               docker compose down"
	@echo "    make clean              remove build artifacts"

install:
	cd frontend && npm install --legacy-peer-deps
	cd backend && pip install -r requirements.txt
	cd agent && pip install -e .
	@if [ -f ai-dlp-backend/requirements.txt ]; then \
	   cd ai-dlp-backend && pip install -r requirements.txt; \
	 fi

seed:
	cd backend && python seed.py

frontend:
	cd frontend && npm run dev

sentinel-backend:
	cd backend && SENTINEL_PORT=8001 python run.py

aidlp-backend:
	cd ai-dlp-backend && uvicorn backend.main:app --host 0.0.0.0 --port 8000

agent:
	cd agent && python -m sentinel_agent

test: test-backend test-agent

test-backend:
	cd backend && python -m pytest -q tests

test-agent:
	cd agent && python -m pytest -q tests

typecheck:
	cd frontend && npx tsc --noEmit

up:
	docker compose up --build

down:
	docker compose down

clean:
	cd frontend && rm -rf .next out node_modules
	cd backend && rm -rf __pycache__ .pytest_cache *.db
	cd agent && rm -rf __pycache__ .pytest_cache *.egg-info
