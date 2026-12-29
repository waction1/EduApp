from sqlalchemy.orm import Session

from .infra import publish
from .models import Notification


def notify(db: Session, user_id: str, text: str, link: str = "") -> None:
    """Adds the row; call push() after commit so clients never read before it exists."""
    db.add(Notification(user_id=user_id, text=text[:300], link=link))
    db.info.setdefault("push", set()).add(user_id)


def commit_and_push(db: Session) -> None:
    db.commit()
    for user_id in db.info.pop("push", set()):
        publish(user_id, {"type": "notification"})
