#!/bin/bash

# 🛡️  SHIELD.ai — Secure AI Gateway
# Premium Startup Orchestrator

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
FRONTEND_PORT=3000
BACKEND_PORT=8000

# Ensure bundled Node.js is in PATH if system node is missing
PRISMA_NODE_BIN="$HOME/.cache/prisma-python/nodeenv/src/node-v25.9.0-darwin-arm64/bin"
if [ -d "$PRISMA_NODE_BIN" ]; then
    export PATH="$PRISMA_NODE_BIN:$PATH"
fi


# Color definitions for premium terminal feedback
CYAN='\033[0;36m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BOLD='\033[1m'
NC='\033[0m' # No Color

echo -e "${CYAN}${BOLD}══════════════════════════════════════════════════════════════${NC}"
echo -e "${CYAN}${BOLD}   🛡️  SHIELD.ai  |  SECURE AI GATEWAY  |  v2.0.0${NC}"
echo -e "${CYAN}${BOLD}══════════════════════════════════════════════════════════════${NC}"

cd "$ROOT_DIR" || exit

# ── 1. PORT CHECK ──
check_port() {
  if lsof -Pi :$1 -sTCP:LISTEN -t >/dev/null ; then
    echo -e "${YELLOW}⚠️  Port $1 is already in use. Attempting to clear...${NC}"
    lsof -ti :$1 | xargs kill -9
  fi
}

echo -e "🔍 ${BOLD}Pre-flight checks...${NC}"
check_port $BACKEND_PORT
check_port $FRONTEND_PORT

# ── 2. DEPENDENCY VERIFICATION ──
touch backend/__init__.py backend/services/__init__.py backend/models/__init__.py backend/core/__init__.py

if [ ! -d ".venv" ]; then
    echo -e "${RED}❌ Error: Backend virtual environment not found at .venv${NC}"
    exit 1
fi

# ── 3. START BACKEND ──
echo -e "🚀 ${BOLD}Starting Secure Backend...${NC} (Port $BACKEND_PORT)"
./.venv/bin/python3 -m uvicorn backend.main:app --host 0.0.0.0 --port $BACKEND_PORT --log-level warning > /dev/null 2>&1 &
BACKEND_PID=$!

# Wait for backend health
for i in {1..10}; do
  if curl -s http://localhost:$BACKEND_PORT/health > /dev/null; then
    echo -e "✅ ${GREEN}Backend Operational.${NC}"
    break
  fi
  sleep 1
  if [ $i -eq 10 ]; then
    echo -e "${RED}❌ Error: Backend failed to start.${NC}"
    kill $BACKEND_PID
    exit 1
  fi
done

# ── 4. START FRONTEND ──
echo -e "✨ ${BOLD}Launching Next.js Core...${NC} (Port $FRONTEND_PORT)"
cd frontend || exit
npm run dev -- -p $FRONTEND_PORT > /dev/null 2>&1 &
FRONTEND_PID=$!

echo -e "\n${GREEN}${BOLD}✨ GATEWAY DEPLOYED SUCCESSFULLY${NC}"
echo -e "🔗 ${BOLD}Frontend:${NC} http://localhost:$FRONTEND_PORT"
echo -e "🔗 ${BOLD}API Docs:${NC} http://localhost:$BACKEND_PORT/docs"
echo -e "🛡️  ${CYAN}Shield.ai is monitoring all traffic.${NC}\n"

# Handle shutdown
trap "kill $BACKEND_PID $FRONTEND_PID; echo -e '\n${RED}🛑 Gateway Shutting Down...${NC}'; exit" SIGINT SIGTERM

wait
