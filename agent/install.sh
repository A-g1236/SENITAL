#!/usr/bin/env bash
set -euo pipefail

SERVER_URL="${SENTINEL_SERVER_URL:-}"
API_KEY="${SENTINEL_API_KEY:-}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --server-url) [[ $# -ge 2 ]] || { echo "--server-url needs a value" >&2; exit 2; }; SERVER_URL="$2"; shift 2 ;;
    --api-key) [[ $# -ge 2 ]] || { echo "--api-key needs a value" >&2; exit 2; }; API_KEY="$2"; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
[[ -n "$SERVER_URL" ]] || { echo "Pass --server-url or set SENTINEL_SERVER_URL" >&2; exit 2; }
[[ -n "$API_KEY" && "$API_KEY" != "sk_sentinel_demo" ]] || { echo "Pass a real enrollment key with --api-key or SENTINEL_API_KEY" >&2; exit 2; }

AGENT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PYTHON="${PYTHON:-python3}"
"$PYTHON" -m venv "$AGENT_ROOT/.venv"
"$AGENT_ROOT/.venv/bin/python" -m pip install --upgrade pip
"$AGENT_ROOT/.venv/bin/python" -m pip install -e "$AGENT_ROOT"
mkdir -p "$HOME/.sentinel"
SERVER_URL="$SERVER_URL" API_KEY="$API_KEY" "$AGENT_ROOT/.venv/bin/python" -c 'import json,os,pathlib; p=pathlib.Path.home()/".sentinel"/"config.json"; p.write_text(json.dumps({"server_url":os.environ["SERVER_URL"],"api_key":os.environ["API_KEY"],"poll_interval_ms":500,"enable_clipboard":True,"enable_network":True,"log_level":"INFO"},indent=2)); p.chmod(0o600)'

if [[ "$(uname)" == Linux ]]; then
  SERVICE_DIR="$HOME/.config/systemd/user"
  mkdir -p "$SERVICE_DIR"
  cat > "$SERVICE_DIR/sentinel-agent.service" <<EOF
[Unit]
Description=Sentinel Endpoint Agent
After=network.target

[Service]
WorkingDirectory=$AGENT_ROOT
ExecStart=$AGENT_ROOT/.venv/bin/python -m sentinel_agent.agent
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
EOF
  if command -v systemctl >/dev/null 2>&1; then
    systemctl --user daemon-reload
    systemctl --user enable --now sentinel-agent.service
  fi
fi
echo "Installed. Config: $HOME/.sentinel/config.json"
