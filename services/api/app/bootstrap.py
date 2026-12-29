"""Run once after migrations: bucket + first administrator from environment variables."""
from sqlalchemy import select

from .config import settings
from .db import SessionLocal
from .infra import ensure_bucket
from .models import User
from .security import hash_password


def main() -> None:
    ensure_bucket()
    if not (settings.admin_username and len(settings.admin_password) >= 10):
        raise SystemExit("ADMIN_USERNAME and ADMIN_PASSWORD (10+ chars) are required")
    with SessionLocal() as db:
        if not db.scalar(select(User.id).where(User.role == "admin")):
            db.add(User(username=settings.admin_username.lower(), display_name="مدیر سامانه", role="admin",
                        password_hash=hash_password(settings.admin_password)))
            db.commit()


if __name__ == "__main__":
    main()
