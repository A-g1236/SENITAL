.PHONY: help install seed sentinel-backend aidlp-backend frontend agent test test-backend test-agent typecheck up down clean

help:
	@echo "Sentinel + AI-DLP merged product:"
	@echo ""
	@echo "  Layout:"
	@echo "    ai-dlp/             AI-DLP source (frontend + backend) — UI canonical"
	@echo "    backend/            Sentinel Flask backend (endpoint DLP)"
	@echo "    agent/              Sentinel cross-platform endpoint agent"
	@echo "    frontend-legacy/    Original Sentinel-only UI (archived for reference)"
	@echo ""
	@echo "  Targets:"
	@echo "    make install            install all deps (ai-dlp frontend, sentinel backend, agent)"
	@echo "    make seed               seed Sentinel demo data"
	@echo "    make frontend           run AI-DLP Next.js frontend on :3000"
	@echo "    make sentinel-backend   run Sentinel Flask backend on :8001"
	@echo "    make aidlp-backend      run AI-DLP Flask backend on :8000"
	@echo "    make agent              run the Sentinel endpoint agent"
	@echo "    make test               run all test suites"
	@echo "    make typecheck          type-check the AI-DLP frontend"
	@echo "    make up                 docker compose up --build"
	@echo "    make down               docker compose down"
	@echo "    make clean              remove build artifacts"

install:
	cd ai-dlp/frontend && npm install --legacy-peer-deps
	cd backend && pip install -r requirements.txt
	cd agent && pip install -e .
	@if [ -f ai-dlp/backend/requirements.txt ]; then \
	   cd ai-dlp/backend && pip install -r requirements.txt; \
	 fi

seed:
	cd backend && python seed.py

frontend:
	cd ai-dlp/frontend && npm run dev

sentinel-backend:
	cd backend && SENTINEL_PORT=8001 python run.py

aidlp-backend:
	cd ai-dlp/backend && python main.py

agent:
	cd agent && python -m sentinel_agent

test: test-backend test-agent

test-backend:
	cd backend && python -m pytest -q tests

test-agent:
	cd agent && python -m pytest -q tests

typecheck:
	cd ai-dlp/frontend && npx tsc --noEmit

up:
	docker compose up --build

down:
	docker compose down

clean:
	cd ai-dlp/frontend && rm -rf .next out node_modules
	cd backend && rm -rf __pycache__ .pytest_cache *.db
	cd agent && rm -rf __pycache__ .pytest_cache *.egg-info
