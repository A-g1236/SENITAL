"""Sentinel backend Flask app factory."""
from __future__ import annotations

import os

from flask import Flask, jsonify
from flask_cors import CORS

from .config import Config
from .models.db import init_db


def create_app(config: Config | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config or Config())

    CORS(
        app,
        supports_credentials=True,
        origins=app.config["CORS_ORIGINS"],
    )

    init_db(app)

    # Register blueprints
    from .api.api_keys import bp as api_keys_bp
    from .api.audit import bp as audit_bp
    from .api.auth import bp as auth_bp
    from .api.devices import bp as devices_bp
    from .api.endpoints import bp as endpoints_bp
    from .api.forensics import bp as forensics_bp
    from .api.incidents import bp as incidents_bp
    from .api.patterns import bp as patterns_bp
    from .api.policies import bp as policies_bp
    from .api.reports import bp as reports_bp
    from .api.scan import bp as scan_bp
    from .api.stats import bp as stats_bp
    from .api.users import bp as users_bp
    from .api.browser_isolation import bp as browser_isolation_bp
    from .api.marketplace import bp as marketplace_bp
    from .api.telemetry import bp as telemetry_bp

    # Sentinel routes are namespaced under /api/sentinel so they coexist
    # with AI-DLP's chat/proxy backend on the shared frontend.
    app.register_blueprint(auth_bp, url_prefix="/api/sentinel/auth")
    for bp in (
        stats_bp,
        incidents_bp,
        policies_bp,
        users_bp,
        endpoints_bp,
        devices_bp,
        scan_bp,
        api_keys_bp,
        audit_bp,
        patterns_bp,
        forensics_bp,
        reports_bp,
        browser_isolation_bp,
        marketplace_bp,
        telemetry_bp,
    ):
        app.register_blueprint(bp, url_prefix="/api/sentinel/v1")

    @app.get("/api/sentinel/health")
    def health() -> tuple:
        return jsonify({"status": "ok", "service": "sentinel"}), 200

    @app.get("/install.sh")
    def serve_installer():
        from flask import send_file
        import os
        agent_dir = os.path.abspath(os.path.join(app.root_path, "..", "agent"))
        install_script = os.path.join(agent_dir, "install.sh")
        if os.path.exists(install_script):
            return send_file(install_script, mimetype="text/plain")
        return jsonify({"detail": "installer script not found"}), 404

    @app.get("/install.ps1")
    def serve_windows_installer():
        from flask import send_file
        import os
        agent_dir = os.path.abspath(os.path.join(app.root_path, "..", "agent"))
        install_script = os.path.join(agent_dir, "install.ps1")
        if os.path.exists(install_script):
            return send_file(install_script, mimetype="text/plain")
        return jsonify({"detail": "installer script not found"}), 404

    @app.errorhandler(404)
    def not_found(_e):
        return jsonify({"detail": "Not found"}), 404

    @app.errorhandler(500)
    def server_err(e):
        app.logger.exception(e)
        return jsonify({"detail": "Internal server error"}), 500

    return app
