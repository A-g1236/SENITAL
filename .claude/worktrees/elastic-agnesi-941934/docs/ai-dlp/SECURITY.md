# Security Policy — Shield.ai Secure AI Gateway

## Architecture: Security by Design

Shield.ai is designed around the principle of **on-premise data sovereignty**. All data redaction, prompt scanning, and PII detection happens **entirely on the user's own infrastructure**. No sensitive data is transmitted to external services for processing.

### Data Flow

```
User Prompt → [LOCAL BERT NER + Regex Engine] → Redacted Prompt → LLM Provider API
                    ↑                                                    |
            Runs on YOUR server                                   Only sanitized
            No data leaves                                        text reaches
            your network                                          the provider
```

### Key Security Properties

| Property | Implementation |
|----------|---------------|
| **PII Detection** | BERT-based Named Entity Recognition runs locally. No cloud NER APIs are called. |
| **API Key Storage** | Provider API keys are stored server-side only. The frontend never receives or stores full keys. |
| **Prompt Redaction** | All redaction occurs before any external API call. Original text is never sent to LLM providers. |
| **Audit Logging** | All redaction events are logged locally for compliance review. |
| **Transport Security** | PQC-ready (ML-KEM-768) encryption support for forward-secure communications. |
| **Access Control** | Role-Based Access Control (RBAC) with Employee, Manager, and Org Owner tiers. |

### What We DO NOT Do

- ❌ We do **not** send your prompts to any third-party scanning or moderation service.
- ❌ We do **not** log or store your prompts in any external database.
- ❌ We do **not** phone home or transmit telemetry data.
- ❌ We do **not** store full API keys in the frontend or in plaintext.

### Responsible Disclosure

If you discover a security vulnerability, please email: **security@shield-ai.dev** (or open a GitHub Security Advisory).

We will acknowledge receipt within 48 hours and aim to provide a fix within 7 business days for critical issues.

### Compliance

This architecture is designed to support compliance with:
- **GDPR** — Data minimization and purpose limitation through redaction
- **HIPAA** — PHI is stripped before reaching cloud AI providers
- **SOC 2** — Audit logging and access control enforcement
- **NIST 800-53** — Security controls for AI system data handling

---

*This document was last updated: April 2026.*
