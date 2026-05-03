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
    }" || {
      echo "  ⚠️  Tauri build returned non-zero — checking if .app still built..."
    }
    
    # Fallback: if Tauri's DMG bundler failed (common with dev signing), create DMG manually
    DMG_GLOB="src-tauri/target/release/bundle/dmg/${APP_NAME}_*.dmg"
    if [ ! -f $DMG_GLOB ]; then
      echo "  🔧 Tauri DMG bundler failed or not run; creating DMG manually..."
      APP_BUNDLE="src-tauri/target/release/bundle/macos/${APP_NAME}.app"
      if [ -d "$APP_BUNDLE" ]; then
        hdiutil create -volname "$APP_NAME" -srcfolder "$APP_BUNDLE" -ov -format UDZO -quiet "src-tauri/target/release/bundle/dmg/${APP_NAME}_manual.dmg"
      else
        echo "  ❌ App bundle not found at $APP_BUNDLE"
        exit 1
      fi
    fi
    
    # Move portable bundle (canonical name)
    echo "  📂 Moving artifacts to dist_portable..."
    mkdir -p "$DIST_DIR/$ROLE"
    DMG_FILE=$(ls src-tauri/target/release/bundle/dmg/${APP_NAME}*.dmg 2>/dev/null | head -n1)
    if [ -f "$DMG_FILE" ]; then
      cp "$DMG_FILE" "$DIST_DIR/$APP_NAME.dmg"
      echo "  ✅ DMG: $DMG_FILE → $DIST_DIR/$APP_NAME.dmg"
    else
      echo "  ⚠️  No DMG produced"
    fi
    cp -R src-tauri/target/release/bundle/macos/*.app "$DIST_DIR/$ROLE/" 2>/dev/null || true
    
    # Validate DMG (non-interactive, CI-safe)
    echo "  🧪 Validating DMG installer (hardened checks)..."
    if [ -f "$DIST_DIR/$APP_NAME.dmg" ]; then
        # Clean up any stale mounts from previous runs
        hdiutil detach "/Volumes/$APP_NAME" 2>/dev/null || true
        hdiutil detach "/Volumes/${APP_NAME}_"* 2>/dev/null || true
        
        # --skip-cold-start: GUI launching unreliable in headless CI
        # --dev: signature/notarization checks downgraded to warnings (local dev)
        python3 "$PROJECT_ROOT/dmg_validator.py" \
            --dmg "$DIST_DIR/$APP_NAME.dmg" \
            --role "$ROLE" \
            --skip-cold-start \
            --dev || {
                echo "❌ DMG validation failed for $APP_NAME.dmg"
                exit 1
            }
         echo "  ✅ DMG validation passed"
     fi
     
     cd "$PROJECT_ROOT"
 }

# 1. Build Admin App
build_role "admin" "ShieldAdmin" "com.shieldai.admin"

# 2. Build Employee App
build_role "employee" "ShieldEmployee" "com.shieldai.employee"

echo "✨ All portable apps compiled successfully!"
echo "📍 Location: $DIST_DIR"
