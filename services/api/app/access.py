"""Object-level authorisation. Everything unauthorised is reported as 404 to avoid leaking existence."""
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Chapter, Course, Enrollment, Topic, User

NOT_FOUND = HTTPException(404, "پیدا نشد")


def owned_course(db: Session, user: User, course_id: str) -> Course:
    course = db.get(Course, course_id)
    if not course or user.role != "teacher" or course.teacher_id != user.id:
        raise NOT_FOUND
    return course


def visible_course(db: Session, user: User, course_id: str) -> tuple[Course, bool]:
    """Returns (course, is_owner)."""
    course = db.get(Course, course_id)
    if course:
        if user.role == "teacher" and course.teacher_id == user.id:
            return course, True
        enrolled = db.scalar(select(Enrollment.id).where(
            Enrollment.course_id == course.id, Enrollment.student_id == user.id))
        if user.role == "student" and enrolled and course.status == "published":
            return course, False
    raise NOT_FOUND


def owned_chapter(db: Session, user: User, chapter_id: str) -> Chapter:
    chapter = db.get(Chapter, chapter_id)
    if not chapter:
        raise NOT_FOUND
    owned_course(db, user, chapter.course_id)
    return chapter


def visible_topic(db: Session, user: User, topic_id: str) -> tuple[Topic, Course, bool]:
    topic = db.get(Topic, topic_id)
    chapter = db.get(Chapter, topic.chapter_id) if topic else None
    if not topic or not chapter:
        raise NOT_FOUND
    course, owner = visible_course(db, user, chapter.course_id)
    if not owner and (chapter.status != "published" or topic.status != "published"):
        raise NOT_FOUND
    return topic, course, owner


def owned_topic(db: Session, user: User, topic_id: str) -> Topic:
    topic, _, owner = visible_topic(db, user, topic_id)
    if not owner:
        raise NOT_FOUND
    return topic
