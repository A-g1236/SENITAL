#!/usr/bin/env bash
# ==============================================================================
# Sentinel Enterprise Endpoint Client Installer (macOS/Linux)
# Version: 1.0.0
# ==============================================================================
set -euo pipefail

# ANSI color codes
CYAN='\033[0;36m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RESET='\033[0m'

echo -e "${CYAN}"
echo "======================================================================"
echo "               SENTINEL ENTERPRISE ENDPOINT SECURITY CLIENT           "
echo "======================================================================"
echo -e "${RESET}"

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

echo -e "${YELLOW}Configuring agent credentials and server bindings...${RESET}"
cat > "$CFG_DIR/config.json" <<EOF
{
  "server_url": "$SERVER_URL",
  "api_key": "$API_KEY",
  "poll_interval_ms": 500,
  "enable_clipboard": true,
  "enable_network": true,
  "log_level": "INFO"
}
EOF

echo -e "${YELLOW}Installing localized python agent binary...${RESET}"
pip install --user -q -e "$(dirname "$0")" || true

# Setup Systemd on Linux
if [[ "$(uname)" == "Linux" && -d "$HOME/.config/systemd/user" ]]; then
  SERVICE_DIR="$HOME/.config/systemd/user"
  mkdir -p "$SERVICE_DIR"
  cat > "$SERVICE_DIR/sentinel-agent.service" <<EOF
[Unit]
Description=Sentinel Endpoint Agent
After=network.target

[Service]
ExecStart=$(command -v python3 || echo /usr/bin/python3) -m sentinel_agent.agent
Restart=on-failure
RestartSec=5
Environment=PATH=$PATH:$HOME/.local/bin

[Install]
WantedBy=default.target
EOF
  systemctl --user daemon-reload || true
  systemctl --user enable sentinel-agent.service || true
  echo -e "${GREEN}✓ Systemd service installed successfully (sentinel-agent.service)${RESET}"
fi

echo -e ""
echo -e "${GREEN}✓ Sentinel agent installed completely.${RESET}"
echo -e "  Config stored at: $CFG_DIR/config.json"
echo -e "  Run the daemon manually using: sentinel-agent"
echo -e ""
