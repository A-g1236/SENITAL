#!/usr/bin/env bash
# Sentinel endpoint installer for macOS/Linux. Pass --agent-dir when the source
# is not beside this script, or set SENTINEL_AGENT_DIR.
set -euo pipefail

SERVER_URL="${SENTINEL_SERVER_URL:-http://127.0.0.1:8000}"
API_KEY="${SENTINEL_API_KEY:-}"
AGENT_DIR="${SENTINEL_AGENT_DIR:-}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --server-url) [[ $# -ge 2 ]] || { echo "--server-url needs a value" >&2; exit 2; }; SERVER_URL="$2"; shift 2 ;;
    --api-key) [[ $# -ge 2 ]] || { echo "--api-key needs a value" >&2; exit 2; }; API_KEY="$2"; shift 2 ;;
    --agent-dir) [[ $# -ge 2 ]] || { echo "--agent-dir needs a value" >&2; exit 2; }; AGENT_DIR="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done
if [[ -z "$API_KEY" || "$API_KEY" == "sk_sentinel_demo" ]]; then
  echo "SENTINEL_API_KEY is required and must be a real enrollment key." >&2
  exit 2
fi

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
if [[ -z "$AGENT_DIR" ]]; then AGENT_DIR="$SCRIPT_DIR/../../agent"; fi
if [[ ! -f "$AGENT_DIR/pyproject.toml" ]]; then
  echo "Agent source not found. Pass --agent-dir or set SENTINEL_AGENT_DIR." >&2
  exit 2
fi
AGENT_DIR="$(cd -- "$AGENT_DIR" && pwd)"
if command -v python3 >/dev/null 2>&1; then PYTHON="$(command -v python3)"
elif command -v python >/dev/null 2>&1; then PYTHON="$(command -v python)"
else echo "Python 3 is required to install the endpoint agent." >&2; exit 2
fi

VENV="$AGENT_DIR/.venv"
if [[ ! -x "$VENV/bin/python" ]]; then "$PYTHON" -m venv "$VENV"; fi
if [[ -f "$AGENT_DIR/requirements.txt" ]]; then
  "$VENV/bin/python" -m pip install -r "$AGENT_DIR/requirements.txt"
else
  "$VENV/bin/python" -m pip install -e "$AGENT_DIR"
fi

CFG_DIR="$HOME/.sentinel"
mkdir -p "$CFG_DIR"
chmod 700 "$CFG_DIR"
SERVER_URL="$SERVER_URL" API_KEY="$API_KEY" "$VENV/bin/python" -c 'import json,os,pathlib; p=pathlib.Path.home()/".sentinel"/"config.json"; p.write_text(json.dumps({"server_url":os.environ["SERVER_URL"],"api_key":os.environ["API_KEY"],"poll_interval_ms":500,"enable_clipboard":True,"enable_network":True,"enable_process_monitor":True,"enable_usb_monitor":True,"log_level":"INFO"},indent=2)); p.chmod(0o600)'

start_background() {
  local pid_file="$CFG_DIR/agent.pid"
  if [[ -f "$pid_file" ]] && kill -0 "$(cat "$pid_file")" 2>/dev/null; then
    echo "Sentinel agent is already running (pid $(cat "$pid_file"))."
    return 0
  fi
  nohup "$VENV/bin/python" -m sentinel_agent.agent >>"$CFG_DIR/agent.log" 2>&1 </dev/null &
  echo $! > "$pid_file"
  chmod 600 "$pid_file"
  echo "Sentinel agent started in background (pid $(cat "$pid_file")). Log: $CFG_DIR/agent.log"
}

OS_NAME="$(uname -s)"
if [[ "$OS_NAME" == "Linux" ]] && command -v systemctl >/dev/null 2>&1 && systemctl --user show-environment >/dev/null 2>&1; then
  SERVICE_DIR="$HOME/.config/systemd/user"
  mkdir -p "$SERVICE_DIR"
  cat > "$SERVICE_DIR/sentinel-agent.service" <<EOF
[Unit]
Description=Sentinel Endpoint DLP Agent
After=network.target

[Service]
WorkingDirectory="$AGENT_DIR"
ExecStart="$VENV/bin/python" -m sentinel_agent.agent
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
EOF
  chmod 600 "$SERVICE_DIR/sentinel-agent.service"
  if systemctl --user daemon-reload && systemctl --user enable --now sentinel-agent.service; then
    echo "Sentinel agent installed and started as a systemd user service. Config: $CFG_DIR/config.json"
  else
    echo "systemd user service could not start; using background process fallback." >&2
    start_background
  fi
elif [[ "$OS_NAME" == "Darwin" ]] && command -v launchctl >/dev/null 2>&1; then
  LAUNCH_DIR="$HOME/Library/LaunchAgents"
  mkdir -p "$LAUNCH_DIR"
  AGENT_DIR="$AGENT_DIR" VENV="$VENV" "$VENV/bin/python" -c 'import os,plistlib,pathlib; p=pathlib.Path.home()/"Library/LaunchAgents"/"com.sentinel.agent.plist"; p.write_bytes(plistlib.dumps({"Label":"com.sentinel.agent","ProgramArguments":[os.environ["VENV"]+"/bin/python","-m","sentinel_agent.agent"],"WorkingDirectory":os.environ["AGENT_DIR"],"RunAtLoad":True,"KeepAlive":True,"StandardOutPath":str(pathlib.Path.home()/".sentinel"/"agent.log"),"StandardErrorPath":str(pathlib.Path.home()/".sentinel"/"agent.log")})); p.chmod(0o600)'
  if launchctl bootstrap "gui/$(id -u)" "$LAUNCH_DIR/com.sentinel.agent.plist" 2>/dev/null || launchctl kickstart -k "gui/$(id -u)/com.sentinel.agent"; then
    echo "Sentinel agent installed and started as a LaunchAgent. Config: $CFG_DIR/config.json"
  else
    echo "LaunchAgent could not start; using background process fallback." >&2
    start_background
  fi
else
  start_background
fi
