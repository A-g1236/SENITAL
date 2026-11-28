import hashlib
import logging
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from urllib.parse import quote
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import create_jwt_token, get_current_user, hash_password, require_role, verify_password
from app.models.entities import AuditLog, PasswordResetToken, User
from app.models.schemas import LoginRequest, TokenResponse

router = APIRouter(tags=["Auth"])
limiter = Limiter(key_func=get_remote_address)
logger = logging.getLogger("sentinel.auth")


def _send_password_reset_email(to_email: str, raw_token: str) -> None:
    """Dispatch a password-reset email via configured SMTP server."""
    base_url = settings.APP_URL.rstrip("/")
    reset_link = (
        f"{base_url}/?reset_token={quote(raw_token)}&reset_email={quote(to_email)}"
    )
    msg = EmailMessage()
    msg["Subject"] = "SENITAL Password Reset"
    msg["From"] = settings.FROM_EMAIL
    msg["To"] = to_email
    msg.set_content(
        "A password reset was requested for your SENITAL account.\n\n"
        f"Reset link (expires in 30 minutes):\n{reset_link}\n\n"
        f"Recovery token: {raw_token}\n\n"
        "If you did not request this, you can safely ignore this message.\n"
    )

    if settings.SMTP_PORT == 465:
        with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as smtp:
            smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            smtp.send_message(msg)
    else:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as smtp:
            smtp.starttls()
            smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            smtp.send_message(msg)


@router.post("/api/login", response_model=TokenResponse)
@router.post("/api/sentinel/auth/login", response_model=TokenResponse)
@limiter.limit("20/minute")
async def login(request: Request, login_req: LoginRequest, response: Response, db: Session = Depends(get_db)):
    email_or_user = login_req.username.strip().lower()

    user = db.query(User).filter(
        (User.email == email_or_user) | (User.username == email_or_user)
    ).first()
    if not user or not user.password_hash:
        raise HTTPException(status_code=401, detail="Invalid username or password")

    if not verify_password(login_req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password")

    if user.status == "suspended":
        raise HTTPException(status_code=403, detail="Account is suspended")

    user.last_login = datetime.now(timezone.utc)
    db.add(AuditLog(
        actor_id=user.id,
        actor_email=user.email,
        actor_ip=request.client.host if request.client else None,
        action="auth.login",
        target_type="user",
        target_id=user.id,
        tenant_id=user.tenant_id,
    ))
    db.commit()

    ttl_hours = 24 * 30 if login_req.remember else 8
    token_data = {
        "sub": user.email,
        "username": user.username,
        "role": user.role,
        "uid": user.id,
        "tenant_id": user.tenant_id,
    }

    token = create_jwt_token(token_data, expires_delta=timedelta(hours=ttl_hours))
    is_https = settings.ENVIRONMENT.lower() == "production" and request.url.scheme == "https"

    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        max_age=ttl_hours * 3600,
        samesite="lax",
        secure=is_https,
    )

    user_dict = user.to_dict()
    user_dict["orgId"] = user.tenant_id or "default"
    user_dict["orgName"] = "Default Org"

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=ttl_hours * 3600,
        user=user_dict,
    )


@router.get("/api/verify")
@router.get("/api/sentinel/auth/me")
async def get_me(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    user = db.query(User).filter_by(email=current_user.get("sub")).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    data = user.to_dict()
    data["orgId"] = user.tenant_id or "default"
    data["orgName"] = "Default Org"
    return data


@router.post("/api/logout")
@router.post("/api/sentinel/auth/logout")
async def logout(response: Response):
    response.delete_cookie(key="access_token", path="/")
    return {"message": "Logged out successfully"}


@router.post("/api/forgot-password")
@limiter.limit("10/minute")
async def forgot_password(request: Request, db: Session = Depends(get_db)):
    body = await request.json()
    email = str(body.get("email", "")).strip().lower()
    if not email:
        raise HTTPException(status_code=400, detail="email required")

    smtp_ready = settings.smtp_configured
    env_mode = settings.ENVIRONMENT.lower()
    if not smtp_ready and env_mode == "production":
        raise HTTPException(
            status_code=503,
            detail="Password reset email delivery is not configured. Contact an administrator.",
        )

    user = db.query(User).filter(User.email == email).first()
    if user:
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        prt = PasswordResetToken(
            token_hash=token_hash,
            email=user.email,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
            used=False,
        )
        db.add(prt)
        db.add(AuditLog(
            actor_id=user.id,
            actor_email=user.email,
            actor_ip=request.client.host if request.client else None,
            action="auth.password_reset_requested",
            target_type="user",
            target_id=user.id,
            tenant_id=user.tenant_id,
        ))
        if smtp_ready:
            try:
                _send_password_reset_email(user.email, raw_token)
            except Exception as exc:
                db.rollback()
                logger.exception("Failed to send password reset email to %s: %s", user.email, exc)
                raise HTTPException(
                    status_code=502,
                    detail="Failed to send password reset email. Check SMTP settings.",
                )
        elif env_mode == "development":
            base_url = settings.APP_URL.rstrip("/")
            logger.warning(
                "SMTP unconfigured in development; local recovery link for %s: %s/?reset_token=%s&reset_email=%s",
                user.email,
                base_url,
                quote(raw_token),
                quote(user.email),
            )
        db.commit()

    return {
        "message": (
            "If an account exists for that email, a reset link has been dispatched."
            if smtp_ready
            else "If an account exists for that email, a recovery token was generated (SMTP unconfigured; check local server logs in development)."
        ),
        "status": "sent",
        "sent": True,
    }


@router.post("/api/reset-password")
@limiter.limit("10/minute")
async def reset_password(request: Request, db: Session = Depends(get_db)):
    body = await request.json()
    raw_token = str(body.get("token") or "").strip()
    new_pwd = str(body.get("new_password") or body.get("password") or "")
    email = str(body.get("email") or "").strip().lower()

    if not raw_token:
        raise HTTPException(status_code=400, detail="reset token required")
    if len(new_pwd) < 8:
        raise HTTPException(status_code=400, detail="password must be at least 8 characters")

    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    prt = db.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == token_hash,
        PasswordResetToken.used == False,
    ).first()
    if not prt:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    if email and prt.email != email:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")

    exp = prt.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")

    user = db.query(User).filter(User.email == prt.email).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.password_hash = hash_password(new_pwd)
    db.query(PasswordResetToken).filter(
        PasswordResetToken.email == prt.email,
        PasswordResetToken.used == False,
    ).update({"used": True}, synchronize_session="fetch")
    prt.used = True
    db.add(AuditLog(
        actor_id=user.id,
        actor_email=user.email,
        actor_ip=request.client.host if request.client else None,
        action="auth.password_reset",
        target_type="user",
        target_id=user.id,
        tenant_id=user.tenant_id,
    ))
    db.commit()
    return {"message": "Password updated successfully", "status": "updated"}


# ─────────────────────────────────────────────────────────────────────────────
# TOP-LEVEL REPORT DOWNLOADS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/api/reports/weekly-summary.pdf")
async def root_report_weekly_summary_pdf(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    from app.services.reports import weekly_summary_pdf
    pdf_bytes = weekly_summary_pdf(db)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "inline; filename=weekly-summary.pdf"},
    )


@router.get("/api/reports/incidents.csv")
async def root_report_incidents_csv(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    from app.services.reports import incidents_csv
    csv_text = incidents_csv(db)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=incidents.csv"},
    )


@router.get("/api/reports/compliance.pdf")
async def root_report_compliance_pdf(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    from app.services.reports import compliance_pdf
    pdf_bytes = compliance_pdf(db)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "inline; filename=compliance.pdf"},
    )
