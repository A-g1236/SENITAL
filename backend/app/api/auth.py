from __future__ import annotations

from flask import Blueprint, current_app, g, jsonify, make_response, request
from sqlalchemy import select

from ..auth import (
    COOKIE_NAME,
    decode_token,
    hash_password,
    issue_token,
    require_session,
    verify_password,
)
from ..models.db import get_session
from ..models.entities import User
from ..services import audit

bp = Blueprint("auth", __name__)


@bp.post("/login")
def login():
    body = request.get_json(silent=True) or {}
    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""
    if not email or not password:
        return jsonify({"detail": "Email and password required"}), 400

    db = get_session()
    user = db.scalar(select(User).where(User.email == email))
    if not user or not user.password_hash or not verify_password(password, user.password_hash):
        audit.record("auth.login_failed", target_type="user", detail={"email": email})
        return jsonify({"detail": "Invalid credentials"}), 401

    token = issue_token(user.id, user.role)
    audit.record("auth.login", target_type="user", target_id=user.id)
    resp = make_response(
        jsonify(
            {
                "id": user.id,
                "email": user.email,
                "username": user.username,
                "role": user.role,
                "orgName": current_app.config.get("ORG_NAME", "Sentinel Demo"),
            }
        )
    )
    resp.set_cookie(
        COOKIE_NAME,
        token,
        httponly=True,
        samesite="Lax",
        max_age=current_app.config["JWT_TTL_SECONDS"],
        path="/",
    )
    return resp


@bp.get("/me")
def me():
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        return jsonify({"detail": "Not authenticated"}), 401
    claims = decode_token(token)
    if not claims:
        return jsonify({"detail": "Session expired"}), 401
    db = get_session()
    user = db.get(User, claims["sub"])
    if not user:
        return jsonify({"detail": "User not found"}), 401
    return jsonify(
        {
            "id": user.id,
            "email": user.email,
            "username": user.username,
            "role": user.role,
            "orgName": current_app.config.get("ORG_NAME", "Sentinel Demo"),
        }
    )


@bp.post("/logout")
def logout():
    token = request.cookies.get(COOKIE_NAME)
    if token:
        claims = decode_token(token)
        if claims:
            audit.record("auth.logout", target_type="user", target_id=claims.get("sub"))
    resp = make_response(jsonify({"ok": True}))
    resp.delete_cookie(COOKIE_NAME, path="/")
    return resp


@bp.post("/register-admin")
def register_admin():
    """Bootstrap endpoint — only works if no users exist yet."""
    db = get_session()
    if db.scalar(select(User).limit(1)) is not None:
        return jsonify({"detail": "Already initialized"}), 403
    body = request.get_json(silent=True) or {}
    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""
    if not email or len(password) < 8:
        return jsonify({"detail": "Email and 8+ char password required"}), 400
    user = User(
        username=email.split("@")[0],
        email=email,
        password_hash=hash_password(password),
        role="admin",
        department="Security",
    )
    db.add(user)
    db.commit()
    return jsonify({"id": user.id}), 201
