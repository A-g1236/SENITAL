## 2024-05-18 - [Hardcoded Default API and Secret Keys]
**Vulnerability:** The application used weak, predictable hardcoded default values for `SECRET_KEY` and `AGENT_API_KEY` (`dev-secret-change-me` and `sk_sentinel_demo`).
**Learning:** Default configuration values intended for local development can easily leak into production environments if not explicitly overridden, leading to complete authentication bypass or cryptographic key compromise.
**Prevention:** Remove predictable default values entirely. Use cryptographically secure random values generated at runtime (e.g., `secrets.token_hex(32)`) or require environment variables to be set by failing or defaulting to `None`.
