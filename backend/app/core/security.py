"""Password hashing and access-token helpers for FinPilot authentication.

Passwords are stored as salted PBKDF2-HMAC-SHA256 hashes (Python stdlib).
Access tokens are short-lived HS256 JWTs whose ``jti`` is also recorded in the
``auth_sessions`` table so that sign-out, password changes and admin account
deactivation revoke tokens immediately.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt

logger = logging.getLogger("finpilot.security")

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_SECRET_PATH = ROOT / "data" / ".jwt_secret"

PBKDF2_ALGORITHM = "sha256"
PBKDF2_ITERATIONS = 240_000
SALT_BYTES = 16

JWT_ALGORITHM = "HS256"
JWT_ISSUER = "finpilot-api"

_cached_secret: str | None = None
_dummy_hash: str | None = None


def _b64encode(raw: bytes) -> str:
    return base64.b64encode(raw).decode("ascii")


def _b64decode(value: str) -> bytes:
    return base64.b64decode(value.encode("ascii"))


def hash_password(password: str) -> str:
    """Return a self-describing salted PBKDF2 hash string."""
    salt = secrets.token_bytes(SALT_BYTES)
    digest = hashlib.pbkdf2_hmac(
        PBKDF2_ALGORITHM, password.encode("utf-8"), salt, PBKDF2_ITERATIONS
    )
    return f"pbkdf2_{PBKDF2_ALGORITHM}${PBKDF2_ITERATIONS}${_b64encode(salt)}${_b64encode(digest)}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    """Constant-time comparison of ``password`` against a stored hash."""
    if not stored_hash:
        return False
    try:
        scheme, iterations_raw, salt_b64, digest_b64 = stored_hash.split("$")
        if not scheme.startswith("pbkdf2_"):
            return False
        algorithm = scheme[len("pbkdf2_"):]
        iterations = int(iterations_raw)
        salt = _b64decode(salt_b64)
        expected = _b64decode(digest_b64)
    except (ValueError, TypeError):
        return False
    candidate = hashlib.pbkdf2_hmac(algorithm, password.encode("utf-8"), salt, iterations)
    return hmac.compare_digest(candidate, expected)


def burn_password_check(password: str) -> None:
    """Spend the same hashing effort as a real check (used for unknown emails)."""
    global _dummy_hash
    if _dummy_hash is None:
        _dummy_hash = hash_password(secrets.token_urlsafe(16))
    verify_password(password, _dummy_hash)


def token_ttl() -> timedelta:
    try:
        hours = float(os.getenv("FINPILOT_TOKEN_TTL_HOURS", "12"))
    except ValueError:
        hours = 12.0
    return timedelta(hours=max(hours, 0.01))


def get_jwt_secret() -> str:
    """Resolve the signing secret: env var, else a generated local file."""
    env_secret = os.getenv("FINPILOT_JWT_SECRET")
    if env_secret:
        return env_secret

    global _cached_secret
    if _cached_secret:
        return _cached_secret

    secret_path = Path(os.getenv("FINPILOT_SECRET_PATH", str(DEFAULT_SECRET_PATH)))
    if secret_path.exists():
        stored = secret_path.read_text(encoding="utf-8").strip()
        if stored:
            _cached_secret = stored
            return stored

    generated = secrets.token_urlsafe(48)
    secret_path.parent.mkdir(parents=True, exist_ok=True)
    secret_path.write_text(generated, encoding="utf-8")
    try:
        os.chmod(secret_path, 0o600)
    except OSError:
        pass
    logger.info("Generated a new local JWT signing secret at %s", secret_path)
    _cached_secret = generated
    return generated


def create_access_token(user_id: int, role: str) -> tuple[str, str, datetime]:
    """Create a signed token. Returns ``(token, jti, expires_at)``."""
    issued_at = datetime.now(timezone.utc)
    expires_at = issued_at + token_ttl()
    jti = uuid.uuid4().hex
    payload = {
        "sub": str(user_id),
        "role": role,
        "jti": jti,
        "iss": JWT_ISSUER,
        "iat": issued_at,
        "exp": expires_at,
    }
    token = jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)
    return token, jti, expires_at


def decode_access_token(token: str) -> dict:
    """Decode and validate a token; raises ``jwt.PyJWTError`` on failure."""
    return jwt.decode(
        token,
        get_jwt_secret(),
        algorithms=[JWT_ALGORITHM],
        issuer=JWT_ISSUER,
        options={"require": ["exp", "iat", "sub", "jti", "iss"]},
    )
