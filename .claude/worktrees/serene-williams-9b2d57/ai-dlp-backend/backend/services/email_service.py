import smtplib
import os
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from urllib.parse import quote
from dotenv import load_dotenv
import httpx

load_dotenv(os.path.join(os.path.dirname(__file__), "..", "..", ".env"))

logger = logging.getLogger(__name__)


class EmailService:
    """
    Two delivery backends, in priority order:
      1. Resend HTTP API (preferred — set RESEND_API_KEY).
      2. SMTP via STARTTLS (fallback — set SMTP_USER + SMTP_PASSWORD).
    If neither is configured, dev mode logs the token and returns False so the
    HTTP layer can surface it in the JSON response for local testing.
    """

    def __init__(self):
        self.resend_api_key = os.getenv("RESEND_API_KEY", "").strip()
        self.smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
        self.smtp_port = int(os.getenv("SMTP_PORT", "587"))
        self.smtp_user = os.getenv("SMTP_USER", "").strip()
        self.smtp_pass = os.getenv("SMTP_PASSWORD", "").strip()

        # Resend's free-tier sandbox sender doesn't need a verified domain.
        default_from = "Shield.ai <onboarding@resend.dev>" if self.resend_api_key else (self.smtp_user or "noreply@shield.ai")
        self.from_email = os.getenv("FROM_EMAIL", "").strip() or default_from
        self.app_url = os.getenv("APP_URL", "http://localhost:3000")

    def _backend(self) -> str:
        if self.resend_api_key:
            return "resend"
        if self.smtp_user and self.smtp_pass:
            return "smtp"
        return "none"

    def _is_configured(self) -> bool:
        return self._backend() != "none"

    # ── Templating ──
    def _render(self, to_email: str, token: str) -> tuple[str, str, str]:
        reset_link = f"{self.app_url}/?reset_token={quote(token)}&reset_email={quote(to_email)}"
        subject = "Shield.ai — Password Reset Request"
        html = f"""<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f7f7f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f7f7f6;padding:40px 0;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #ebebe9;border-radius:16px;overflow:hidden;">
        <tr>
          <td style="padding:32px 40px 24px;border-bottom:1px solid #ebebe9;">
            <table cellpadding="0" cellspacing="0">
              <tr>
                <td style="background:#1a1a1a;border-radius:10px;width:36px;height:36px;text-align:center;vertical-align:middle;">
                  <span style="color:#ffffff;font-size:18px;font-weight:900;">S</span>
                </td>
                <td style="padding-left:12px;">
                  <span style="color:#1a1a1a;font-size:16px;font-weight:700;letter-spacing:-0.02em;">SHIELD<span style="color:#1a1a1a;">.ai</span></span>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:32px 40px;">
            <h1 style="margin:0 0 8px;color:#1a1a1a;font-size:20px;font-weight:700;letter-spacing:-0.02em;">Reset your password</h1>
            <p style="margin:0 0 24px;color:#6b6b6b;font-size:14px;line-height:1.6;">
              A password reset was requested for <strong style="color:#1a1a1a;">{to_email}</strong>.
              Click the button below to set a new password. This link expires in <strong style="color:#1a1a1a;">1 hour</strong>.
            </p>
            <a href="{reset_link}"
               style="display:inline-block;background:#1a1a1a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 28px;border-radius:8px;letter-spacing:0.01em;">
              Reset Password &rarr;
            </a>
            <p style="margin:24px 0 0;color:#6b6b6b;font-size:12px;line-height:1.6;">
              If the button doesn't work, copy this link:<br>
              <a href="{reset_link}" style="color:#1a1a1a;word-break:break-all;">{reset_link}</a>
            </p>
            <hr style="border:none;border-top:1px solid #ebebe9;margin:24px 0;">
            <p style="margin:0;color:#6b6b6b;font-size:12px;">
              If you didn't request this, you can safely ignore this email. Your password won't change.
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 40px;border-top:1px solid #ebebe9;">
            <p style="margin:0;color:#9b9b9b;font-size:11px;">&copy; 2026 Shield.ai &mdash; Secure AI Gateway.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""
        plain = (
            f"Reset your Shield.ai password:\n\n{reset_link}\n\n"
            "This link expires in 1 hour.\n"
            "If you didn't request this, ignore this email."
        )
        return subject, html, plain

    # ── Resend backend ──
    def _send_via_resend(self, to_email: str, subject: str, html: str, plain: str) -> bool:
        try:
            res = httpx.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {self.resend_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": self.from_email,
                    "to": [to_email],
                    "subject": subject,
                    "html": html,
                    "text": plain,
                },
                timeout=15.0,
            )
            if res.status_code in (200, 201, 202):
                logger.info(f"RESEND: password reset email sent to {to_email}")
                return True
            logger.error(f"RESEND failed (HTTP {res.status_code}): {res.text}")
            return False
        except httpx.HTTPError as e:
            logger.error(f"RESEND request error for {to_email}: {e}")
            return False
        except Exception as e:
            logger.error(f"Unexpected Resend error for {to_email}: {e}")
            return False

    # ── SMTP backend ──
    def _send_via_smtp(self, to_email: str, subject: str, html: str, plain: str) -> bool:
        try:
            msg = MIMEMultipart("alternative")
            msg["From"] = f"Shield.ai <{self.from_email}>" if "<" not in self.from_email else self.from_email
            msg["To"] = to_email
            msg["Subject"] = subject
            msg.attach(MIMEText(plain, "plain"))
            msg.attach(MIMEText(html, "html"))

            with smtplib.SMTP(self.smtp_host, self.smtp_port, timeout=10) as server:
                server.ehlo()
                server.starttls()
                server.login(self.smtp_user, self.smtp_pass)
                server.send_message(msg)

            logger.info(f"SMTP: password reset email sent to {to_email}")
            return True
        except smtplib.SMTPAuthenticationError:
            logger.error("SMTP authentication failed. Check SMTP_USER and SMTP_PASSWORD in .env")
            return False
        except smtplib.SMTPException as e:
            logger.error(f"SMTP error sending to {to_email}: {e}")
            return False
        except Exception as e:
            logger.error(f"Unexpected SMTP error for {to_email}: {e}")
            return False

    # ── Public API ──
    def send_password_reset(self, to_email: str, token: str) -> bool:
        subject, html, plain = self._render(to_email, token)
        backend = self._backend()
        if backend == "resend":
            return self._send_via_resend(to_email, subject, html, plain)
        if backend == "smtp":
            return self._send_via_smtp(to_email, subject, html, plain)
        logger.warning(f"[EMAIL NOT CONFIGURED] Password reset token for {to_email}: {token}")
        return False


# Singleton
email_service = EmailService()
