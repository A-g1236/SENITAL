import smtplib
import os
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

logger = logging.getLogger(__name__)

class EmailService:
    def __init__(self):
        self.smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
        self.smtp_port = int(os.getenv("SMTP_PORT", "587"))
        self.smtp_user = os.getenv("SMTP_USER", "")
        self.smtp_pass = os.getenv("SMTP_PASSWORD", "")
        self.from_email = os.getenv("FROM_EMAIL", "noreply@shield.ai")

    def send_password_reset(self, to_email: str, token: str):
        """
        Sends a password reset link with the provided token.
        Falls back to logging if SMTP is not configured.
        """
        reset_link = f"http://localhost:3000/reset-password?token={token}&email={to_email}"
        
        subject = "Secure AI Gateway - Password Reset Request"
        body = f"""
        Hello,

        A password reset was requested for your Secure AI Gateway account.
        Click the link below to set a new password:

        {reset_link}

        This link will expire in 1 hour. If you did not request this, please ignore this email.

        Regards,
        Shield Security Team
        """

        if not self.smtp_user or not self.smtp_pass:
            logger.warning(f"SMTP NOT CONFIGURED. Reset Token for {to_email}: {token}")
            logger.info(f"SIMULATED EMAIL sent to {to_email}")
            return True

        try:
            msg = MIMEMultipart()
            msg['From'] = self.from_email
            msg['To'] = to_email
            msg['Subject'] = subject
            msg.attach(MIMEText(body, 'plain'))

            server = smtplib.SMTP(self.smtp_host, self.smtp_port)
            server.starttls()
            server.login(self.smtp_user, self.smtp_pass)
            server.send_message(msg)
            server.quit()
            logger.info(f"Password reset email sent to {to_email}")
            return True
        except Exception as e:
            logger.error(f"Failed to send email to {to_email}: {e}")
            return False

# Singleton
email_service = EmailService()
