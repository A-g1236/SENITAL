#!/bin/bash
# Multi-Role Portable App Packaging Script

set -e

# Configuration
PROJECT_ROOT=$(pwd)
FRONTEND_DIR="$PROJECT_ROOT/frontend"
BACKEND_DIR="$PROJECT_ROOT/backend"
BIN_DIR="$FRONTEND_DIR/src-tauri/binaries"
DIST_DIR="$PROJECT_ROOT/dist_portable"
TRIPLE="aarch64-apple-darwin" # Correct for local macOS arm64

mkdir -p "$DIST_DIR"
mkdir -p "$BIN_DIR"

export PATH=$PATH:/opt/homebrew/bin:/Users/t/.rustup/toolchains/stable-aarch64-apple-darwin/bin
export STANDALONE=true
export SHIELD_TRIPLE=$TRIPLE

echo "📦 Step 1: Validating Backend Sidecar..."
if [ ! -f "$BIN_DIR/shield-backend-$TRIPLE" ]; then
    echo "  🚀 Compiling sidecar..."
    cd "$BACKEND_DIR"
    ./venv/bin/python3 -m PyInstaller standalone.spec --noconfirm
    cp dist/shield-backend "$BIN_DIR/shield-backend-$TRIPLE"
    chmod +x "$BIN_DIR/shield-backend-$TRIPLE"
    cd "$PROJECT_ROOT"
else
    echo "  ✅ Sidecar already compiled."
fi

build_role() {
    ROLE=$1
    APP_NAME=$2
    IDENTIFIER=$3

    echo "🏗️ Step 2: Building $APP_NAME ($ROLE)..."
    
    cd "$FRONTEND_DIR"
    
    # Exclude routes and build Next.js
    export APP_ROLE=$ROLE
    node scripts/build-roles.js
    
    # Build Tauri application
    echo "  🚀 Compiling Tauri wrapper..."
    npx tauri build --config "{
      \"productName\": \"$APP_NAME\",
      \"identifier\": \"$IDENTIFIER\"
    }"
    
    # Move portable bundle
    echo "  📂 Moving artifacts to dist_portable..."
    mkdir -p "$DIST_DIR/$ROLE"
    cp -R src-tauri/target/release/bundle/dmg/*.dmg "$DIST_DIR/$APP_NAME.dmg" 2>/dev/null || true
    cp src-tauri/target/release/bundle/macos/*.app "$DIST_DIR/$ROLE/" 2>/dev/null || true
    
    cd "$PROJECT_ROOT"
}

# 1. Build Admin App
build_role "admin" "ShieldAdmin" "com.shieldai.admin"

# 2. Build Employee App
build_role "employee" "ShieldEmployee" "com.shieldai.employee"

echo "✨ All portable apps compiled successfully!"
echo "📍 Location: $DIST_DIR"
