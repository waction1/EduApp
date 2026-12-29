import hashlib
import hmac
import secrets
import time
from datetime import timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError

from .config import settings
from .models import now

hasher = PasswordHasher()
DUMMY_HASH = hasher.hash("timing-equaliser")


def hash_password(password: str) -> str:
    return hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def access_token(user_id: str, family_id: str) -> str:
    payload = {"sub": user_id, "sid": family_id, "exp": now() + timedelta(minutes=settings.access_minutes)}
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def decode_access(token: str) -> dict[str, str] | None:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=["HS256"], options={"require": ["exp", "sub", "sid"]})
    except jwt.PyJWTError:
        return None


def new_refresh() -> tuple[str, str]:
    token = secrets.token_urlsafe(48)
    return token, digest(token)


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def sign_file(job_id: str, ttl: int = 3600) -> tuple[int, str]:
    expires = int(time.time()) + ttl
    return expires, _mac(job_id, expires)


def check_file(job_id: str, expires: int, signature: str) -> bool:
    return expires >= time.time() and hmac.compare_digest(_mac(job_id, expires).encode(), signature.encode())


def _mac(job_id: str, expires: int) -> str:
    return hmac.new(settings.secret_key.encode(), f"file:{job_id}:{expires}".encode(), "sha256").hexdigest()
