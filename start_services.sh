#!/bin/bash
# Start backend
cd backend
export FLASK_APP=app:create_app
export FLASK_ENV=development
export FLASK_DEBUG=1
export SENTINEL_AGENT_API_KEY="dev-agent-key-12345"
python3 run.py > backend.log 2>&1 &
BACKEND_PID=$!

sleep 2

# Start Rust client
cd ../sentinel-client-rust
cargo run > client.log 2>&1 &
CLIENT_PID=$!

sleep 10
echo "=== Client Log ==="
cat client.log
echo "=== Backend Log ==="
cat ../backend/backend.log

kill $BACKEND_PID
kill $CLIENT_PID
