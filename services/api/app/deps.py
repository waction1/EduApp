import hmac
from collections.abc import Callable

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .infra import redis_client
from .models import AuditLog, RefreshToken, User
from .security import decode_access

UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}


def client_ip(request: Request) -> str:
    # X-Real-IP is set by our nginx; the API port is never published directly.
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "?")


def rate_limit(bucket: str, limit: int, window: int) -> None:
    key = f"rl:{bucket}"
    pipe = redis_client.pipeline()
    pipe.set(key, 0, ex=window, nx=True)
    pipe.incr(key)
    if pipe.execute()[1] > limit * settings.rate_limit_factor:
        raise HTTPException(429, "تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید")


def user_from_token(db: Session, token: str) -> User | None:
    claims = decode_access(token)
    if not claims:
        return None
    revoked = db.scalar(select(RefreshToken.id).where(
        RefreshToken.family_id == claims["sid"], RefreshToken.revoked_at.is_not(None)).limit(1))
    user = db.get(User, claims["sub"])
    return user if user and user.is_active and not revoked else None


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    header = request.headers.get("authorization", "")
    if header.startswith("Bearer "):
        token = header[7:]
    else:
        token = request.cookies.get("access", "")
        if token and request.method in UNSAFE:
            sent = request.headers.get("x-csrf-token", "")
            expected = request.cookies.get("csrf", "")
            if not expected or not hmac.compare_digest(sent.encode(), expected.encode()):
                raise HTTPException(403, "توکن CSRF نامعتبر است")
    user = user_from_token(db, token) if token else None
    if not user:
        raise HTTPException(401, "لطفاً دوباره وارد شوید")
    return user


def require(*roles: str) -> Callable[..., User]:
    def dependency(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(403, "اجازه‌ی این کار را ندارید")
        return user

    return dependency


def audit(db: Session, request: Request, actor_id: str | None, action: str, target: str = "") -> None:
    db.add(AuditLog(actor_id=actor_id, action=action, target=target[:80], ip=client_ip(request)))
