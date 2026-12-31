"""Private student ↔ teacher threads (one per question) and in-app notifications."""
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from ..access import NOT_FOUND, visible_topic
from ..db import get_db
from ..deps import current_user, rate_limit, require
from ..infra import publish
from ..models import Attempt, Chapter, Message, Notification, Thread, Topic, User, now
from ..notify import commit_and_push, notify
from .uploads import describe, own_uploads

router = APIRouter(tags=["chat"])
Text_ = Annotated[str, Field(max_length=4000)]


class MessageIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: Text_ = ""
    file_id: str | None = None


class ThreadIn(MessageIn):
    subject: Annotated[str, Field(min_length=1, max_length=200)]


class ResolveIn(BaseModel):
    resolved: bool


def chat_user(user: User = Depends(require("teacher", "student")), db: Session = Depends(get_db)) -> User:
    """Chat is locked for a student while any of their exams is running."""
    if user.role == "student" and db.scalar(select(Attempt.id).where(
            Attempt.student_id == user.id, Attempt.status == "in_progress", Attempt.deadline > now()).limit(1)):
        raise HTTPException(423, "هنگام آزمون گفت‌وگو غیرفعال است")
    return user


def thread_for(db: Session, user: User, thread_id: str) -> Thread:
    thread = db.get(Thread, thread_id)
    if not thread or user.id not in (thread.student_id, thread.teacher_id):
        raise NOT_FOUND
    visible_topic(db, user, thread.topic_id)  # access ends when the course is withdrawn
    return thread


def add_message(db: Session, user: User, thread: Thread, data: MessageIn) -> None:
    if not data.text.strip() and not data.file_id:
        raise HTTPException(400, "پیام خالی است")
    if data.file_id:
        own_uploads(db, user, [data.file_id])
        if not describe(db, [data.file_id])[0]["mime"].startswith("image/"):
            raise HTTPException(400, "در گفت‌وگو فقط عکس پیوست می‌شود")
    db.add(Message(thread_id=thread.id, sender_id=user.id, text=data.text, file_id=data.file_id))
    thread.updated_at = now()
    other = thread.teacher_id if user.id == thread.student_id else thread.student_id
    notify(db, other, f"پیام تازه از {user.display_name}: {thread.subject}", f"/chat/{thread.id}")


def summaries(db: Session, user: User, query) -> list[dict]:
    rows = db.execute(query.join(Topic, Topic.id == Thread.topic_id).join(Chapter, Chapter.id == Topic.chapter_id)
                      .join(User, User.id == Thread.student_id)
                      .add_columns(Topic.title, Chapter.course_id, User.display_name)
                      .order_by(Thread.updated_at.desc()).limit(100)).all()
    unread = dict(db.execute(select(Message.thread_id, func.count()).where(
        Message.thread_id.in_([t.id for t, *_ in rows]), Message.sender_id != user.id, Message.read_at.is_(None))
        .group_by(Message.thread_id)).all())
    return [{"id": t.id, "subject": t.subject, "resolved": t.resolved, "updated_at": t.updated_at, "topic": topic,
             "course_id": course_id, "student": student, "unread": unread.get(t.id, 0)}
            for t, topic, course_id, student in rows]


@router.get("/threads")
def inbox(unread: bool = False, resolved: bool | None = None, course_id: str | None = Query(None, max_length=32),
          user: User = Depends(chat_user), db: Session = Depends(get_db)):
    mine = Thread.teacher_id if user.role == "teacher" else Thread.student_id
    query = select(Thread).where(mine == user.id)
    if resolved is not None:
        query = query.where(Thread.resolved == resolved)
    if course_id:
        query = query.where(Chapter.course_id == course_id)
    if unread:
        query = query.where(Thread.id.in_(select(Message.thread_id).where(
            Message.sender_id != user.id, Message.read_at.is_(None))))
    return summaries(db, user, query)


@router.post("/topics/{topic_id}/threads", status_code=201)
def ask(topic_id: str, data: ThreadIn, user: User = Depends(chat_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "فقط دانش‌آموز سؤال تازه باز می‌کند")
    rate_limit(f"chat:{user.id}", 40, 60)
    topic, course, _ = visible_topic(db, user, topic_id)
    thread = Thread(topic_id=topic.id, student_id=user.id, teacher_id=course.teacher_id, subject=data.subject)
    db.add(thread)
    db.flush()
    add_message(db, user, thread, data)
    commit_and_push(db)
    return {"id": thread.id}


@router.get("/threads/{thread_id}")
def read(thread_id: str, user: User = Depends(chat_user), db: Session = Depends(get_db)):
    thread = thread_for(db, user, thread_id)
    changed = db.execute(update(Message).where(
        Message.thread_id == thread.id, Message.sender_id != user.id, Message.read_at.is_(None))
        .values(read_at=now())).rowcount
    db.commit()
    if changed:
        publish(thread.teacher_id if user.id == thread.student_id else thread.student_id, {"type": "read"})
    rows = db.scalars(select(Message).where(Message.thread_id == thread.id).order_by(Message.created_at).limit(500))
    return {"id": thread.id, "subject": thread.subject, "resolved": thread.resolved, "topic_id": thread.topic_id,
            "messages": [{"id": m.id, "mine": m.sender_id == user.id, "text": m.text, "created_at": m.created_at,
                          "read": m.read_at is not None,
                          "file": describe(db, [m.file_id])[0] if m.file_id else None} for m in rows]}


@router.post("/threads/{thread_id}/messages", status_code=201)
def reply(thread_id: str, data: MessageIn, user: User = Depends(chat_user), db: Session = Depends(get_db)):
    rate_limit(f"chat:{user.id}", 40, 60)
    add_message(db, user, thread_for(db, user, thread_id), data)
    commit_and_push(db)
    return {"ok": True}


@router.patch("/threads/{thread_id}")
def resolve(thread_id: str, data: ResolveIn, user: User = Depends(chat_user), db: Session = Depends(get_db)):
    thread_for(db, user, thread_id).resolved = data.resolved
    db.commit()
    return {"resolved": data.resolved}


@router.get("/notifications")
def notifications(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id)
                      .order_by(Notification.created_at.desc()).limit(50))
    unread = db.scalar(select(func.count()).select_from(Notification).where(
        Notification.user_id == user.id, Notification.read_at.is_(None)))
    return {"unread": unread, "items": [{"id": n.id, "text": n.text, "link": n.link, "read": n.read_at is not None,
                                          "created_at": n.created_at} for n in rows]}


@router.post("/notifications/read")
def mark_read(user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))
               .values(read_at=now()))
    db.commit()
    publish(user.id, {"type": "notification"})  # other screens and devices drop the unread badge
    return {"ok": True}
