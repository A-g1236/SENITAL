"""Dev entry point. For production use gunicorn:

    gunicorn -w 4 -b 0.0.0.0:8001 'app:create_app()'

Sentinel runs on port 8001 by default so it can coexist with AI-DLP's
backend on port 8000 behind the same Next.js frontend.
"""
from __future__ import annotations

import os

from app import create_app

app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("SENTINEL_PORT", "8001"))
    app.run(host="0.0.0.0", port=port, debug=os.environ.get("FLASK_DEBUG") == "1")
