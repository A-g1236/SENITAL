# Post-Quantum Cryptography (PQC) Strategy

## Secure AI Gateway — ML-KEM (Kyber-768) Transit Protection

### Executive Summary

This document describes the architecture for wrapping all API traffic between the on-premise Secure AI Gateway and cloud LLM providers in a **quantum-resistant cryptographic envelope** using **ML-KEM (FIPS 203, formerly CRYSTALS-Kyber-768)**.

This ensures that even if adversaries capture encrypted traffic today ("**Harvest Now, Decrypt Later**"), the data remains protected against future quantum decryption attacks.

---

### 1. Threat Model

**Harvest Now, Decrypt Later (HNDL)**: Nation-state actors and APTs are known to intercept and store encrypted communications today with the expectation that quantum computers will be able to break RSA/ECDH within the next 10-15 years.

For an AI proxy handling sensitive corporate data (PII, trade secrets, IP), this is an unacceptable risk. A single captured session could expose hundreds of proprietary prompts.

### 2. Architecture

```
┌─────────────────┐       ML-KEM Envelope        ┌──────────────────┐
│                 │  ════════════════════════════  │                  │
│  SHIELD.ai      │  1. KEM Encapsulate           │  Cloud LLM API   │
│  Gateway        │  2. AES-256-GCM(payload)      │  (OpenAI, etc.)  │
│  (On-Premise)   │  3. Send ciphertext + encap   │                  │
│                 │  ════════════════════════════  │                  │
└─────────────────┘       Ephemeral Keys           └──────────────────┘
```

#### Key Flow

1. **Per-Request Key Generation**: For each outbound request, the gateway generates an ephemeral ML-KEM-768 keypair.
2. **Encapsulation**: The gateway encapsulates its public key to derive a 256-bit shared secret.
3. **Payload Encryption**: The shared secret is used with AES-256-GCM to encrypt the full JSON payload (already redacted by the DLP pipeline).
4. **Transit**: The encrypted payload + encapsulated key material are sent over TLS 1.3 as a double envelope.
5. **Decapsulation**: The receiving end uses its private key to derive the same shared secret and decrypt the payload.

#### Why Ephemeral?
Each request generates new keys. This means:
- There is **no single master key** to compromise.
- Forward secrecy is guaranteed: compromising one session reveals nothing about others.
- Even if quantum computers break the encapsulation in 2040, each of the millions of captured sessions requires independent quantum attack.

### 3. Implementation Path

#### Dependencies
```bash
pip install liboqs-python  # Open Quantum Safe Python bindings
```

#### Python Pseudocode
```python
import oqs

def pqc_wrap_request(payload: bytes) -> tuple[bytes, bytes]:
    \"\"\"Wraps a payload in ML-KEM-768 + AES-256-GCM envelope.\"\"\"
    # 1. Generate ephemeral KEM keypair
    kem = oqs.KeyEncapsulation("Kyber768")
    public_key = kem.generate_keypair()
    
    # 2. Encapsulate to get shared secret + ciphertext
    ciphertext, shared_secret = kem.encap_secret(public_key)
    
    # 3. Derive AES key from shared secret
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF
    from cryptography.hazmat.primitives import hashes
    aes_key = HKDF(
        algorithm=hashes.SHA256(), length=32,
        salt=None, info=b"shield-ai-pqc"
    ).derive(shared_secret)
    
    # 4. Encrypt payload with AES-256-GCM
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    import os
    nonce = os.urandom(12)
    aesgcm = AESGCM(aes_key)
    encrypted_payload = aesgcm.encrypt(nonce, payload, None)
    
    # 5. Return: ciphertext (KEM) + nonce + encrypted payload
    return ciphertext + nonce + encrypted_payload, public_key
```

### 4. Current Status

| Component | Status |
|-----------|--------|
| AES-256-GCM API Key encryption | ✅ Implemented |
| TLS 1.3 transit (via infrastructure) | ✅ Active |
| ML-KEM-768 payload wrapping | 📋 Planned (requires `liboqs`) |
| NIST FIPS 203 compliance | 📋 Awaiting final standard |
| Hardware KEM acceleration | 📋 Future (Intel QAT / ARM CryptoCell) |

### 5. Compliance Mapping

| Standard | Requirement | PQC Coverage |
|----------|------------|-------------|
| NIST SP 800-208 | Post-quantum signatures | ML-KEM-768 |
| CNSA 2.0 (NSA) | Quantum-resistant algorithms by 2030 | ML-KEM-768 |
| GDPR Art. 32 | State-of-the-art encryption | AES-256-GCM + ML-KEM |
| HIPAA § 164.312 | Encryption of PHI in transit | Double-envelope |
| PCI-DSS 4.0 | Strong cryptography for cardholder data | AES-256-GCM |
