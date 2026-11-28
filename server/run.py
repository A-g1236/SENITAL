import os
import ssl
import uvicorn
from app.core.config import settings


def _build_ssl_context():
    """Build an SSL context when TLS_CERT_FILE and TLS_KEY_FILE are set.

    If TLS_CA_FILE is also set and TLS_REQUIRE_CLIENT_CERT is true,
    configures mutual TLS (mTLS) so that only agents presenting a valid
    client certificate signed by the specified CA are accepted.
    """
    if not settings.TLS_CERT_FILE or not settings.TLS_KEY_FILE:
        return None, None

    cert = settings.TLS_CERT_FILE
    key = settings.TLS_KEY_FILE

    if not os.path.isfile(cert):
        raise RuntimeError(f"TLS_CERT_FILE not found: {cert}")
    if not os.path.isfile(key):
        raise RuntimeError(f"TLS_KEY_FILE not found: {key}")

    if settings.TLS_CA_FILE and settings.TLS_REQUIRE_CLIENT_CERT:
        if not os.path.isfile(settings.TLS_CA_FILE):
            raise RuntimeError(f"TLS_CA_FILE not found: {settings.TLS_CA_FILE}")
        # Uvicorn uses ssl-certfile/ssl-keyfile/ssl-ca-certs params directly
        return cert, key

    return cert, key


if __name__ == "__main__":
    ssl_cert, ssl_key = _build_ssl_context()

    uvicorn_kwargs = {
        "host": settings.HOST,
        "port": settings.PORT,
        "reload": settings.ENVIRONMENT == "development",
        "log_level": "info",
    }

    if ssl_cert and ssl_key:
        uvicorn_kwargs["ssl_certfile"] = ssl_cert
        uvicorn_kwargs["ssl_keyfile"] = ssl_key
        if settings.TLS_CA_FILE and settings.TLS_REQUIRE_CLIENT_CERT:
            uvicorn_kwargs["ssl_ca_certs"] = settings.TLS_CA_FILE
            uvicorn_kwargs["ssl_cert_reqs"] = ssl.CERT_REQUIRED

    uvicorn.run("app.main:app", **uvicorn_kwargs)
