from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..access import NOT_FOUND, owned_topic, visible_topic
from ..cleanup import assignment_files, purge_orphans
from ..db import get_db
from ..deps import current_user, rate_limit, require
from ..models import Assignment, Chapter, Enrollment, Submission, Topic, User, now
from ..schemas import Font
from ..notify import commit_and_push, notify
from .items import append_item
from .uploads import describe, own_uploads

router = APIRouter(tags=["assignments"])
Files = Annotated[list[str], Field(max_length=5)]


class AssignmentIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: Annotated[str, Field(min_length=1, max_length=120)]
    body: Annotated[str, Field(max_length=10_000)] = ""
    due_at: AwareDatetime | None = None
    max_score: Annotated[float, Field(gt=0, le=1000)] = 20
    file_ids: Files = []
    font: Font = "vazirmatn"


class SubmissionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: Annotated[str, Field(max_length=10_000)] = ""
    file_ids: Files = []
    lab_state: dict[str, Any] | None = None


class GradeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    score: Annotated[float, Field(ge=0, le=1000)] | None = None
    feedback: Annotated[str, Field(max_length=4000)] = ""
    request_revision: bool = False


def public_assignment(db: Session, a: Assignment) -> dict:
    return {"id": a.id, "topic_id": a.topic_id, "title": a.title, "body": a.body, "due_at": a.due_at,
            "max_score": a.max_score, "font": a.font, "files": describe(db, a.file_ids)}


def public_submission(db: Session, s: Submission) -> dict:
    return {"id": s.id, "version": s.version, "text": s.text, "files": describe(db, s.file_ids), "lab_state": s.lab_state,
            "status": s.status, "score": s.score, "feedback": s.feedback, "created_at": s.created_at}


def can_submit(assignment: Assignment, latest: Submission | None, at: datetime) -> bool:
    if latest and latest.status == "revision":
        return True  # the teacher explicitly asked for another version
    if latest and latest.status == "graded":
        return False
    return assignment.due_at is None or at <= assignment.due_at


@router.get("/topics/{topic_id}/assignments")
def list_assignments(topic_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    visible_topic(db, user, topic_id)
    rows = db.scalars(select(Assignment).where(Assignment.topic_id == topic_id).order_by(Assignment.created_at))
    return [public_assignment(db, a) for a in rows]


@router.post("/topics/{topic_id}/assignments", status_code=201)
def create(topic_id: str, data: AssignmentIn, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    topic = owned_topic(db, user, topic_id)
    own_uploads(db, user, data.file_ids)
    row = Assignment(topic_id=topic.id, **data.model_dump())
    db.add(row)
    db.flush()
    append_item(db, topic.id, kind="assignment", title=row.title, assignment_id=row.id)
    chapter = db.get(Chapter, topic.chapter_id)
    if chapter and topic.status == "published" and chapter.status == "published":
        for student_id in db.scalars(select(Enrollment.student_id).where(Enrollment.course_id == chapter.course_id)):
            notify(db, student_id, f"تکلیف تازه: {row.title}", f"/assignment/{row.id}")
    commit_and_push(db)
    return public_assignment(db, row)


def find(db: Session, user: User, assignment_id: str) -> tuple[Assignment, Topic, bool]:
    assignment = db.get(Assignment, assignment_id)
    if not assignment:
        raise NOT_FOUND
    topic, _, owner = visible_topic(db, user, assignment.topic_id)
    return assignment, topic, owner


@router.get("/assignments/{assignment_id}")
def get(assignment_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    assignment, _, owner = find(db, user, assignment_id)
    result: dict = {**public_assignment(db, assignment), "owner": owner}
    query = select(Submission).where(Submission.assignment_id == assignment.id)
    if owner:
        rows = db.execute(query.join(User, User.id == Submission.student_id).add_columns(User.display_name)
                          .order_by(User.display_name, Submission.student_id, Submission.version.desc())).all()
        result["submissions"] = [{**public_submission(db, s), "student": name} for s, name in rows]
    else:
        history = list(db.scalars(query.where(Submission.student_id == user.id).order_by(Submission.version.desc())))
        result["submissions"] = [public_submission(db, s) for s in history]
        result["can_submit"] = can_submit(assignment, history[0] if history else None, now())
    return result


@router.delete("/assignments/{assignment_id}", status_code=204)
def delete(assignment_id: str, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    assignment, _, owner = find(db, user, assignment_id)
    if not owner:
        raise NOT_FOUND
    files = assignment_files(db, [assignment.id])
    db.delete(assignment)
    db.commit()
    purge_orphans(db, files)


@router.put("/assignments/{assignment_id}")
def update(assignment_id: str, data: AssignmentIn, user: User = Depends(require("teacher")),
           db: Session = Depends(get_db)):
    assignment, _, owner = find(db, user, assignment_id)
    if not owner:
        raise NOT_FOUND
    own_uploads(db, user, data.file_ids)
    highest = db.scalar(select(func.max(Submission.score)).where(Submission.assignment_id == assignment.id))
    if highest is not None and data.max_score < highest:
        raise HTTPException(409, "بیشینه‌ی نمره نمی‌تواند از نمره‌های ثبت‌شده کمتر باشد")
    removed = set(assignment.file_ids) - set(data.file_ids)
    for key, value in data.model_dump().items():
        setattr(assignment, key, value)
    db.commit()
    purge_orphans(db, removed)
    return public_assignment(db, assignment)


@router.post("/assignments/{assignment_id}/submissions", status_code=201)
def submit(assignment_id: str, data: SubmissionIn, user: User = Depends(require("student")),
           db: Session = Depends(get_db)):
    rate_limit(f"submit:{user.id}", 30, 600)
    assignment, topic, _ = find(db, user, assignment_id)
    if not (data.text.strip() or data.file_ids or data.lab_state):
        raise HTTPException(400, "پاسخ خالی است")
    if data.lab_state is not None and len(str(data.lab_state)) > 8000:
        raise HTTPException(413, "حالت آزمایشگاه بیش از حد بزرگ است")
    own_uploads(db, user, data.file_ids)
    db.get(User, user.id, with_for_update=True)  # two quick sends must get two version numbers
    latest = db.scalar(select(Submission).where(
        Submission.assignment_id == assignment.id, Submission.student_id == user.id)
        .order_by(Submission.version.desc()).limit(1))
    if not can_submit(assignment, latest, now()):
        raise HTTPException(409, "مهلت ارسال تمام شده یا پاسخ نمره گرفته است")
    version = (db.scalar(select(func.max(Submission.version)).where(
        Submission.assignment_id == assignment.id, Submission.student_id == user.id)) or 0) + 1
    row = Submission(assignment_id=assignment.id, student_id=user.id, version=version, **data.model_dump())
    db.add(row)
    chapter = db.get(Chapter, topic.chapter_id)
    _, course, _ = visible_topic(db, user, topic.id)
    if chapter:
        notify(db, course.teacher_id, f"{user.display_name} پاسخ «{assignment.title}» را فرستاد", f"/assignment/{assignment.id}")
    commit_and_push(db)
    return public_submission(db, row)


@router.post("/submissions/{submission_id}/grade")
def grade(submission_id: str, data: GradeIn, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    row = db.get(Submission, submission_id)
    if not row:
        raise NOT_FOUND
    assignment, _, owner = find(db, user, row.assignment_id)
    if not owner:
        raise NOT_FOUND
    if data.request_revision:
        row.status, row.score = "revision", None
    else:
        if data.score is None or data.score > assignment.max_score:
            raise HTTPException(400, "نمره باید بین صفر و بیشینه‌ی تکلیف باشد")
        row.status, row.score = "graded", data.score
    row.feedback = data.feedback
    text = "درخواست اصلاح برای" if data.request_revision else "نمره و بازخورد"
    notify(db, row.student_id, f"{text}: {assignment.title}", f"/assignment/{assignment.id}")
    commit_and_push(db)
    return public_submission(db, row)
