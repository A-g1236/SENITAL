# Sentinel Endpoint Agent

Lightweight Python agent that watches the clipboard for sensitive data and
reports incidents to the Sentinel backend.

## Install (macOS / Linux)

```bash
cd agent
./install.sh --server-url http://localhost:8000 --api-key sk_sentinel_demo
sentinel-agent
```

## Install (Windows)

```powershell
cd agent
pip install --user -e .
$env:SENTINEL_SERVER_URL="http://localhost:8000"
$env:SENTINEL_API_KEY="sk_sentinel_demo"
python -m sentinel_agent
```

## Configuration

Edit `~/.sentinel/config.json`:

```json
{
  "server_url": "http://localhost:8000",
  "api_key": "sk_sentinel_demo",
  "poll_interval_ms": 500,
  "enable_clipboard": true
}
```

## Running as a service

* **macOS** — copy `infra/launchd/com.sentinel.agent.plist` to `~/Library/LaunchAgents/` and `launchctl load` it.
* **Linux (systemd --user)** — copy `infra/systemd/sentinel-agent.service` to `~/.config/systemd/user/`.
* **Windows** — use NSSM or Task Scheduler to run `python -m sentinel_agent` at logon.

## Tests

```bash
cd agent
python -m pytest -q tests
```
