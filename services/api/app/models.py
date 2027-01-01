import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def new_id() -> str:
    return uuid.uuid4().hex


def now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class IdMixin:
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


def fk(target: str, ondelete: str = "CASCADE", nullable: bool = False) -> Mapped[Any]:
    return mapped_column(String(32), ForeignKey(target, ondelete=ondelete), nullable=nullable, index=True)


class User(IdMixin, Base):
    __tablename__ = "users"
    username: Mapped[str] = mapped_column(String(32), unique=True)
    display_name: Mapped[str] = mapped_column(String(60))
    password_hash: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(10), default="student")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class TeacherRequest(IdMixin, Base):
    __tablename__ = "teacher_requests"
    user_id: Mapped[str] = fk("users.id")
    note: Mapped[str] = mapped_column(String(300), default="")
    status: Mapped[str] = mapped_column(String(10), default="pending")
    decided_by: Mapped[str | None] = fk("users.id", "SET NULL", True)


class RefreshToken(IdMixin, Base):
    __tablename__ = "refresh_tokens"
    user_id: Mapped[str] = fk("users.id")
    family_id: Mapped[str] = mapped_column(String(32), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AuditLog(IdMixin, Base):
    __tablename__ = "audit_logs"
    actor_id: Mapped[str | None] = fk("users.id", "SET NULL", True)
    action: Mapped[str] = mapped_column(String(40), index=True)
    target: Mapped[str] = mapped_column(String(80), default="")
    ip: Mapped[str] = mapped_column(String(64), default="")


class Course(IdMixin, Base):
    __tablename__ = "courses"
    teacher_id: Mapped[str] = fk("users.id")
    title: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(String(1000), default="")
    invite_code: Mapped[str] = mapped_column(String(12), unique=True)
    status: Mapped[str] = mapped_column(String(10), default="draft")


class Chapter(IdMixin, Base):
    __tablename__ = "chapters"
    course_id: Mapped[str] = fk("courses.id")
    title: Mapped[str] = mapped_column(String(120))
    position: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(10), default="draft")


class Topic(IdMixin, Base):
    __tablename__ = "topics"
    chapter_id: Mapped[str] = fk("chapters.id")
    title: Mapped[str] = mapped_column(String(120))
    position: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(10), default="draft")


class SectionItem(IdMixin, Base):
    """One step of a section's ordered sequence."""
    __tablename__ = "section_items"
    topic_id: Mapped[str] = fk("topics.id")
    kind: Mapped[str] = mapped_column(String(10))  # lesson | assignment | lab
    position: Mapped[int] = mapped_column(Integer, default=0)
    title: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(Text, default="")
    font: Mapped[str] = mapped_column(String(20), default="vazirmatn")
    assignment_id: Mapped[str | None] = mapped_column(
        String(32), ForeignKey("assignments.id", ondelete="CASCADE"), unique=True)
    video_job_id: Mapped[str | None] = mapped_column(String(32))
    scene: Mapped[dict[str, Any] | None] = mapped_column(JSON(none_as_null=True))
    scene_video_job_id: Mapped[str | None] = mapped_column(String(32))


class Enrollment(IdMixin, Base):
    __tablename__ = "enrollments"
    __table_args__ = (UniqueConstraint("course_id", "student_id"),)
    course_id: Mapped[str] = fk("courses.id")
    student_id: Mapped[str] = fk("users.id")


class Progress(IdMixin, Base):
    __tablename__ = "progress"
    __table_args__ = (UniqueConstraint("topic_id", "student_id"),)
    topic_id: Mapped[str] = fk("topics.id")
    student_id: Mapped[str] = fk("users.id")


class Job(IdMixin, Base):
    __tablename__ = "jobs"
    owner_id: Mapped[str] = fk("users.id")
    topic_id: Mapped[str] = fk("topics.id")
    kind: Mapped[str] = mapped_column(String(16))  # manim | scene_compile | scene_video
    quality: Mapped[str] = mapped_column(String(8), default="preview")
    code: Mapped[str] = mapped_column(Text, default="")
    scene_input: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(10), default="queued")  # queued|rendering|succeeded|failed
    error: Mapped[str] = mapped_column(Text, default="")
    output_key: Mapped[str | None] = mapped_column(String(120))
    result: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Upload(IdMixin, Base):
    __tablename__ = "uploads"
    owner_id: Mapped[str] = fk("users.id")
    name: Mapped[str] = mapped_column(String(120))
    mime: Mapped[str] = mapped_column(String(60))
    size: Mapped[int] = mapped_column(Integer)
    key: Mapped[str] = mapped_column(String(120))


class Assignment(IdMixin, Base):
    __tablename__ = "assignments"
    topic_id: Mapped[str] = fk("topics.id")
    title: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(Text, default="")
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    max_score: Mapped[float] = mapped_column(Float, default=20)
    file_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    font: Mapped[str] = mapped_column(String(20), default="vazirmatn")


class Submission(IdMixin, Base):
    __tablename__ = "submissions"
    __table_args__ = (UniqueConstraint("assignment_id", "student_id", "version"),)
    assignment_id: Mapped[str] = fk("assignments.id")
    student_id: Mapped[str] = fk("users.id")
    version: Mapped[int] = mapped_column(Integer)
    text: Mapped[str] = mapped_column(Text, default="")
    file_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    lab_state: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(20), default="submitted")  # submitted|graded|revision
    score: Mapped[float | None] = mapped_column(Float)
    feedback: Mapped[str] = mapped_column(Text, default="")


class Quiz(IdMixin, Base):
    __tablename__ = "quizzes"
    topic_id: Mapped[str | None] = fk("topics.id", nullable=True)
    chapter_id: Mapped[str | None] = fk("chapters.id", nullable=True)  # set for a chapter's final exam
    title: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(10), default="draft")
    duration_minutes: Mapped[int] = mapped_column(Integer, default=15)
    opens_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    closes_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    max_attempts: Mapped[int] = mapped_column(Integer, default=1)
    shuffle: Mapped[bool] = mapped_column(Boolean, default=False)
    font: Mapped[str] = mapped_column(String(20), default="vazirmatn")
    questions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)


class Attempt(IdMixin, Base):
    __tablename__ = "attempts"
    __table_args__ = (UniqueConstraint("quiz_id", "student_id", "number"),)
    quiz_id: Mapped[str] = fk("quizzes.id")
    student_id: Mapped[str] = fk("users.id")
    number: Mapped[int] = mapped_column(Integer)
    deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    layout: Mapped[list[dict[str, Any]]] = mapped_column(JSON)  # question and option order
    answers: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    manual: Mapped[dict[str, float]] = mapped_column(JSON, default=dict)
    feedback: Mapped[str] = mapped_column(Text, default="")
    score: Mapped[float | None] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(12), default="in_progress")  # in_progress|submitted|graded


class Thread(IdMixin, Base):
    __tablename__ = "threads"
    topic_id: Mapped[str] = fk("topics.id")
    student_id: Mapped[str] = fk("users.id")
    teacher_id: Mapped[str] = fk("users.id")
    subject: Mapped[str] = mapped_column(String(200))
    resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Message(IdMixin, Base):
    __tablename__ = "messages"
    thread_id: Mapped[str] = fk("threads.id")
    sender_id: Mapped[str] = fk("users.id")
    text: Mapped[str] = mapped_column(Text, default="")
    file_id: Mapped[str | None] = fk("uploads.id", "SET NULL", True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Notification(IdMixin, Base):
    __tablename__ = "notifications"
    user_id: Mapped[str] = fk("users.id")
    text: Mapped[str] = mapped_column(String(300))
    link: Mapped[str] = mapped_column(String(120), default="")
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class BankQuestion(IdMixin, Base):
    """A teacher's reusable question, private to its author."""
    __tablename__ = "bank_questions"
    teacher_id: Mapped[str] = fk("users.id")
    tag: Mapped[str] = mapped_column(String(60), default="")
    difficulty: Mapped[str] = mapped_column(String(6), default="medium")  # easy|medium|hard
    type: Mapped[str] = mapped_column(String(8))
    text: Mapped[str] = mapped_column(Text)
    data: Mapped[dict[str, Any]] = mapped_column(JSON)
