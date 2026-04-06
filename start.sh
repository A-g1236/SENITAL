#!/bin/bash

# Secure AI Gateway: One-Click Startup Script
# This script handles the workspace paths correctly to avoid ModuleNotFoundErrors.

ROOT_DIR="/Users/t/Desktop/AI DLP"
cd "$ROOT_DIR"

echo "🛡️  Shield AI: Starting Secure AI Gateway..."

# Ensure __init__.py exists
touch backend/__init__.py backend/services/__init__.py backend/models/__init__.py backend/core/__init__.py

# Start Backend in the background
echo "🚀 Starting FastAPI Backend (Port 8000)..."
./backend/venv/bin/python3 -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!

# Wait for backend to warm up
sleep 3

# Start Frontend
echo "✨ Starting Next.js Frontend (Port 3000)..."
cd frontend
npm run dev &
FRONTEND_PID=$!

# Handle shutdown
trap "kill $BACKEND_PID $FRONTEND_PID; echo '🛑 Gateway Stopped.'; exit" SIGINT SIGTERM

wait
