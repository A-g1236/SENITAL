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

---

### 6. Hardware KEM Acceleration

ML-KEM-768 encapsulation/decapsulation is computationally heavier than RSA or ECDH, especially under high throughput. This section documents the hardware acceleration roadmap.

#### 6.1 Intel QAT (QuickAssist Technology)

**Target hardware:** Intel Xeon Scalable (Ice Lake / Sapphire Rapids) with QAT PCIe cards (e.g., QAT8950).

**Integration path:**
- Use the OpenSSL QAT Engine (`intel-ipsec-mb` + `QAT_Engine`) to offload symmetric and KEM operations.
- `liboqs` ML-KEM backend can delegate AES-256-GCM (used in the double-envelope) to QAT while keeping ML-KEM key generation on-CPU.
- Estimated throughput improvement: **3–5× over software-only** for AES-GCM at 10 Gbps+ line rates.

**Implementation steps:**
1. Install QAT kernel driver and firmware on the gateway host.
2. Build OpenSSL 3.x with `--enable-ktls` and QAT engine provider.
3. Set `OPENSSL_CONF` to load the QAT provider before the default.
4. Benchmark with `openssl speed -engine qat aes-256-gcm` and compare against software.

#### 6.2 ARM CryptoCell-315 (Mobile / Edge Deployments)

**Target hardware:** ARM Cortex-A series SoCs with CryptoCell-315 (e.g., NXP i.MX 8, Raspberry Pi Compute Module 4 via CM4).

**Integration path:**
- Use ARM's `cc_lib` (CryptoCell Security Library) via the PSA Crypto API (`mbedtls` 3.x with CryptoCell backend).
- SHA-256 and AES-GCM operations are hardware-accelerated; ML-KEM lattice ops remain software (no current CryptoCell native support).
- Estimated throughput improvement: **2–3× for AES-GCM** on constrained edge nodes.

**Implementation steps:**
1. Enable CryptoCell in the device tree or platform configuration.
2. Build `mbedtls` with `MBEDTLS_PSA_CRYPTO_DRIVERS` and the `cc3xx` driver.
3. Validate with `mbedtls/programs/test/benchmark` targeting `aes_gcm`.

#### 6.3 Throughput Targets

| Deployment Tier | Target | Acceleration |
|-----------------|--------|-------------|
| Cloud gateway (Xeon + QAT) | ≥ 50,000 req/s (AES-GCM) | Intel QAT PCIe |
| On-prem mid-tier (CPU only) | ≥ 5,000 req/s | AVX-512 software AES-NI |
| Edge / mobile (ARM) | ≥ 500 req/s | CryptoCell-315 |

#### 6.4 Rollout Sequence

1. **Phase 1 (Now):** Software-only `liboqs` ML-KEM-768 — functional correctness baseline.
2. **Phase 2 (Q3 2026):** Enable AES-NI + AVX-512 paths in `liboqs` for mid-tier servers.
3. **Phase 3 (Q4 2026):** QAT engine integration for cloud gateway AES-GCM offload.
4. **Phase 4 (2027):** Evaluate hardware ML-KEM acceleration as silicon vendors (Intel, ARM) ship native lattice-crypto co-processors.

---

### 7. Envoy Sidecar Build Requirements

The reference Envoy configuration at `backend/envoy_pqc_config.yaml` declares the curve `x25519_mlkem768` on **both** the downstream listener and every upstream LLM cluster (`openai_upstream`, `anthropic_upstream`, `google_upstream`). Stock Envoy will reject this curve identifier — you must run an OQS-enabled build:

| Option | How |
|---|---|
| **Pre-built image** | `docker pull envoyproxy/envoy-pqc:latest` (community-maintained, BoringSSL+OQS) |
| **From source** | Build Envoy with `--define boringssl=oqs --define tls=oqs` after vendoring `liboqs` ≥ 0.10 |
| **Cloudflare fork** | `cloudflare/boring` BoringSSL fork includes X25519MLKEM768 natively in TLS 1.3 |

After deploying, validate the handshake from the gateway side with:

```bash
openssl s_client -connect api.openai.com:443 -groups X25519MLKEM768 -tls1_3 < /dev/null 2>&1 | grep -i 'Server Temp Key'
```

If the upstream provider does not yet support hybrid PQC, the `ecdh_curves` list falls back to plain `x25519` automatically — no handshake failures, but the session will not be quantum-safe. Track upstream rollout per provider in your runbook.
