#!/bin/bash

# 🛡️ SHIELD.ai Setup Script
# Automates environment preparation for local development.

set -e

echo "🚀 Starting SHIELD.ai Setup..."

# 1. Create Python Virtual Environment
if [ ! -d ".venv" ]; then
    echo "📦 Creating virtual environment..."
    python3 -m venv .venv
else
    echo "✅ Virtual environment already exists."
fi

# 2. Install Python Dependencies
echo "🐍 Installing backend dependencies..."
./.venv/bin/pip install --upgrade pip
./.venv/bin/pip install -r backend/requirements.txt

# 3. Generate Prisma Client
echo "💎 Generating Prisma client..."
./.venv/bin/python3 -m prisma generate

# 4. Install Frontend Dependencies
if [ -d "frontend" ]; then
    echo "✨ Installing frontend dependencies..."
    cd frontend
    npm install
    cd ..
else
    echo "⚠️  Frontend directory not found. Skipping npm install."
fi

echo "✅ Setup Complete!"
echo "Run './start.sh' to launch the gateway."
