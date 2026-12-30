"""Removes attachments that no longer belong to anything (data minimisation)."""
from sqlalchemy import String, cast, select
from sqlalchemy.orm import Session

from .infra import delete_objects
from .models import Assignment, Message, Submission, Thread, Upload


def assignment_files(db: Session, assignment_ids: list[str]) -> set[str]:
    ids: set[str] = set()
    for files in db.scalars(select(Assignment.file_ids).where(Assignment.id.in_(assignment_ids))):
        ids.update(files)
    for files in db.scalars(select(Submission.file_ids).where(Submission.assignment_id.in_(assignment_ids))):
        ids.update(files)
    return ids


def topic_files(db: Session, topic_ids: list[str]) -> set[str]:
    """Attachment ids referenced under these topics. Call this before deleting them."""
    ids = assignment_files(db, list(db.scalars(select(Assignment.id).where(Assignment.topic_id.in_(topic_ids)))))
    ids.update(f for f in db.scalars(select(Message.file_id).join(Thread, Thread.id == Message.thread_id)
                                     .where(Thread.topic_id.in_(topic_ids), Message.file_id.is_not(None))) if f)
    return ids


def purge_orphans(db: Session, candidates: set[str]) -> None:
    """Call after the delete is committed; files still referenced elsewhere are kept."""
    keys = []
    for upload_id in candidates:
        needle = f'%"{upload_id}"%'
        used = (
            db.scalar(select(Assignment.id).where(cast(Assignment.file_ids, String).like(needle)).limit(1))
            or db.scalar(select(Submission.id).where(cast(Submission.file_ids, String).like(needle)).limit(1))
            or db.scalar(select(Message.id).where(Message.file_id == upload_id).limit(1))
        )
        row = None if used else db.get(Upload, upload_id)
        if row:
            keys.append(row.key)
            db.delete(row)
    db.commit()
    delete_objects(keys)
