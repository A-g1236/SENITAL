import smtplib
import os
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", "..", ".env"))

logger = logging.getLogger(__name__)


class EmailService:
    def __init__(self):
        self.smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
        self.smtp_port = int(os.getenv("SMTP_PORT", "587"))
        self.smtp_user = os.getenv("SMTP_USER", "")
        self.smtp_pass = os.getenv("SMTP_PASSWORD", "")
        self.from_email = os.getenv("FROM_EMAIL") or self.smtp_user or "noreply@shield.ai"
        self.app_url = os.getenv("APP_URL", "http://localhost:3000")

    def _is_configured(self) -> bool:
        return bool(self.smtp_user and self.smtp_pass)

    def send_password_reset(self, to_email: str, token: str) -> bool:
        reset_link = f"{self.app_url}/reset-password?token={token}&email={to_email}"

        if not self._is_configured():
            logger.warning(
                f"[SMTP NOT CONFIGURED] Password reset token for {to_email}: {token}"
            )
            return False

        subject = "Shield.ai — Password Reset Request"
        html = f"""
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#09090b;padding:40px 0;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#18181b;border:1px solid #27272a;border-radius:16px;overflow:hidden;">
        <!-- Header -->
        <tr>
          <td style="padding:32px 40px 24px;border-bottom:1px solid #27272a;">
            <table cellpadding="0" cellspacing="0">
              <tr>
                <td style="background:#10b981;border-radius:10px;width:36px;height:36px;text-align:center;vertical-align:middle;">
                  <span style="color:#09090b;font-size:18px;font-weight:900;">S</span>
                </td>
                <td style="padding-left:12px;">
                  <span style="color:#f4f4f5;font-size:16px;font-weight:700;letter-spacing:-0.02em;">SHIELD<span style="color:#10b981;">.ai</span></span>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <!-- Body -->
        <tr>
          <td style="padding:32px 40px;">
            <h1 style="margin:0 0 8px;color:#f4f4f5;font-size:20px;font-weight:700;letter-spacing:-0.02em;">Reset your password</h1>
            <p style="margin:0 0 24px;color:#71717a;font-size:14px;line-height:1.6;">
              A password reset was requested for <strong style="color:#a1a1aa;">{to_email}</strong>.
              Click the button below to set a new password. This link expires in <strong style="color:#a1a1aa;">1 hour</strong>.
            </p>
            <a href="{reset_link}"
               style="display:inline-block;background:#10b981;color:#09090b;text-decoration:none;font-size:14px;font-weight:700;padding:12px 28px;border-radius:8px;letter-spacing:0.01em;">
              Reset Password →
            </a>
            <p style="margin:24px 0 0;color:#52525b;font-size:12px;line-height:1.6;">
              If the button doesn't work, copy this link:<br>
              <a href="{reset_link}" style="color:#10b981;word-break:break-all;">{reset_link}</a>
            </p>
            <hr style="border:none;border-top:1px solid #27272a;margin:24px 0;">
            <p style="margin:0;color:#52525b;font-size:12px;">
              If you didn't request this, you can safely ignore this email. Your password won't change.
            </p>
          </td>
        </tr>
        <!-- Footer -->
        <tr>
          <td style="padding:16px 40px;border-top:1px solid #27272a;">
            <p style="margin:0;color:#3f3f46;font-size:11px;">© 2026 Shield.ai — Secure AI Gateway. No data leaves your infrastructure.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
"""
        plain = f"Reset your Shield.ai password:\n\n{reset_link}\n\nThis link expires in 1 hour.\nIf you didn't request this, ignore this email."

        try:
            msg = MIMEMultipart("alternative")
            msg["From"] = f"Shield.ai <{self.from_email}>"
            msg["To"] = to_email
            msg["Subject"] = subject
            msg.attach(MIMEText(plain, "plain"))
            msg.attach(MIMEText(html, "html"))

            with smtplib.SMTP(self.smtp_host, self.smtp_port, timeout=10) as server:
                server.ehlo()
                server.starttls()
                server.login(self.smtp_user, self.smtp_pass)
                server.send_message(msg)

            logger.info(f"Password reset email sent to {to_email}")
            return True
        except smtplib.SMTPAuthenticationError:
            logger.error(f"SMTP authentication failed. Check SMTP_USER and SMTP_PASSWORD in .env")
            return False
        except smtplib.SMTPException as e:
            logger.error(f"SMTP error sending to {to_email}: {e}")
            return False
        except Exception as e:
            logger.error(f"Unexpected email error for {to_email}: {e}")
            return False


# Singleton
email_service = EmailService()
