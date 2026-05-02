#!/usr/bin/env bash
# Install the Sentinel endpoint agent on macOS / Linux.
# Usage: ./install.sh [--server-url URL] [--api-key KEY]

set -euo pipefail

SERVER_URL="${SENTINEL_SERVER_URL:-http://127.0.0.1:8000}"
API_KEY="${SENTINEL_API_KEY:-sk_sentinel_demo}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --server-url) SERVER_URL="$2"; shift 2 ;;
    --api-key) API_KEY="$2"; shift 2 ;;
    *) echo "unknown arg: $1"; exit 1 ;;
  esac
done

CFG_DIR="$HOME/.sentinel"
mkdir -p "$CFG_DIR"

# Write config
cat > "$CFG_DIR/config.json" <<EOF
{
  "server_url": "$SERVER_URL",
  "api_key": "$API_KEY",
  "poll_interval_ms": 500,
  "enable_clipboard": true,
  "enable_network": false,
  "log_level": "INFO"
}
EOF

# Install package in user site-packages
pip install --user -e "$(dirname "$0")"

echo "✓ Sentinel agent installed."
echo "  Config: $CFG_DIR/config.json"
echo "  Run with: sentinel-agent"
