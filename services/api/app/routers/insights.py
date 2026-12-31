"""Dashboards, gradebook and class management (announcements, invite code, members)."""
import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import StringConstraints
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..access import NOT_FOUND, owned_course
from ..db import get_db
from ..deps import audit, rate_limit, require
from ..models import (
    Assignment, Attempt, Chapter, Course, Enrollment, Message, Quiz, Submission, Thread, Topic, User, now,
)
from ..notify import commit_and_push, notify
from ..schemas import Body
from .courses import CODE_ALPHABET, percent, published_topics

router = APIRouter(tags=["insights"])
LIMIT = 12


class AnnounceIn(Body):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


def course_work(db: Session, course_ids: list[str], published_only: bool) -> tuple[list, list]:
    """Assignments and quizzes of the given courses as (row, course_id, chapter_status, topic_status)."""
    if not course_ids:
        return [], []
    assignments = select(Assignment, Chapter.course_id).join(Topic, Topic.id == Assignment.topic_id) \
        .join(Chapter, Chapter.id == Topic.chapter_id).where(Chapter.course_id.in_(course_ids))
    topic_quizzes = select(Quiz, Chapter.course_id).join(Topic, Topic.id == Quiz.topic_id) \
        .join(Chapter, Chapter.id == Topic.chapter_id).where(Chapter.course_id.in_(course_ids))
    finals = select(Quiz, Chapter.course_id).join(Chapter, Chapter.id == Quiz.chapter_id) \
        .where(Chapter.course_id.in_(course_ids))
    if published_only:
        visible = (Topic.status == "published", Chapter.status == "published")
        assignments = assignments.where(*visible)
        topic_quizzes = topic_quizzes.where(*visible, Quiz.status == "published")
        finals = finals.where(Chapter.status == "published", Quiz.status == "published")
    quizzes = [*db.execute(topic_quizzes).all(), *db.execute(finals).all()]
    return (list(db.execute(assignments.order_by(Assignment.created_at)).all()),
            sorted(quizzes, key=lambda row: row[0].created_at))


def unread_messages(db: Session, user: User) -> int:
    mine = Thread.teacher_id if user.role == "teacher" else Thread.student_id
    return db.scalar(select(func.count()).select_from(Message).join(Thread, Thread.id == Message.thread_id)
                     .where(mine == user.id, Message.sender_id != user.id, Message.read_at.is_(None))) or 0


def student_dashboard(db: Session, user: User) -> dict:
    courses = list(db.scalars(select(Course).join(Enrollment, Enrollment.course_id == Course.id).where(
        Enrollment.student_id == user.id, Course.status == "published")))
    titles = {c.id: c.title for c in courses}
    assignments, quizzes = course_work(db, list(titles), True)
    latest: dict[str, Submission] = {}
    for row in db.scalars(select(Submission).where(Submission.student_id == user.id).order_by(Submission.version)):
        latest[row.assignment_id] = row
    attempts: dict[str, list[Attempt]] = {}
    for attempt in db.scalars(select(Attempt).where(Attempt.student_id == user.id)):
        attempts.setdefault(attempt.quiz_id, []).append(attempt)

    moment, todo = now(), []
    for a, course_id in assignments:
        sent = latest.get(a.id)
        if sent and sent.status == "revision":
            state = "revision"
        elif not sent and (a.due_at is None or a.due_at > moment):
            state = "assignment"
        else:
            continue
        todo.append({"kind": state, "title": a.title, "course": titles[course_id], "due_at": a.due_at,
                     "link": f"/assignment/{a.id}"})
    for q, course_id in quizzes:
        mine = attempts.get(q.id, [])
        running = next((x for x in mine if x.status == "in_progress" and x.deadline > moment), None)
        if running:
            state, due = "resume", running.deadline
        elif not mine and (q.closes_at is None or q.closes_at > moment):
            state, due = "quiz", q.closes_at
        else:
            continue
        todo.append({"kind": state, "title": q.title, "course": titles[course_id], "due_at": due,
                     "link": f"/quiz/{q.id}"})
    order = {"resume": 0, "revision": 1}
    todo.sort(key=lambda t: (order.get(t["kind"], 2), t["due_at"] is None, t["due_at"] or moment))
    progress = [percent(db, c.id, user.id) for c in courses]
    return {"stats": {"courses": len(courses), "progress": round(sum(progress) / len(progress)) if progress else 0,
                      "todo": len(todo), "unread": unread_messages(db, user)},
            "todo": todo[:LIMIT]}


def teacher_dashboard(db: Session, user: User) -> dict:
    courses = list(db.scalars(select(Course).where(Course.teacher_id == user.id)))
    titles = {c.id: c.title for c in courses}
    students = db.scalar(select(func.count(func.distinct(Enrollment.student_id))).where(
        Enrollment.course_id.in_(titles))) if titles else 0
    assignments, quizzes = course_work(db, list(titles), False)

    todo = []
    for a, course_id in assignments:
        newest: dict[str, str] = {}
        for row in db.scalars(select(Submission).where(Submission.assignment_id == a.id)
                              .order_by(Submission.version)):
            newest[row.student_id] = row.status
        waiting = sum(status == "submitted" for status in newest.values())
        if waiting:
            todo.append({"kind": "grade_assignment", "title": a.title, "course": titles[course_id],
                         "count": waiting, "link": f"/assignment/{a.id}"})
    for q, course_id in quizzes:
        waiting = db.scalar(select(func.count()).select_from(Attempt).where(
            Attempt.quiz_id == q.id, Attempt.status == "submitted")) or 0
        if waiting:
            todo.append({"kind": "grade_quiz", "title": q.title, "course": titles[course_id],
                         "count": waiting, "link": f"/quiz/{q.id}"})
    return {"stats": {"courses": len(courses), "students": students or 0,
                      "todo": sum(t["count"] for t in todo), "unread": unread_messages(db, user)},
            "todo": todo[:LIMIT]}


@router.get("/dashboard")
def dashboard(user: User = Depends(require("teacher", "student")), db: Session = Depends(get_db)):
    return teacher_dashboard(db, user) if user.role == "teacher" else student_dashboard(db, user)


@router.get("/courses/{course_id}/gradebook")
def gradebook(course_id: str, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    course = owned_course(db, user, course_id)
    assignments, quizzes = course_work(db, [course.id], False)
    students = list(db.scalars(select(User).join(Enrollment, Enrollment.student_id == User.id)
                               .where(Enrollment.course_id == course.id).order_by(User.display_name)))
    columns = [{"id": a.id, "kind": "assignment", "title": a.title, "max": a.max_score} for a, _ in assignments]
    columns += [{"id": q.id, "kind": "quiz", "title": q.title, "max": sum(x["points"] for x in q.questions)}
                for q, _ in quizzes]
    cells: dict[tuple[str, str], dict] = {}
    for row in db.scalars(select(Submission).where(Submission.assignment_id.in_([a.id for a, _ in assignments]))
                          .order_by(Submission.version)):
        cells[(row.student_id, row.assignment_id)] = {"status": row.status, "score": row.score}
    for attempt in db.scalars(select(Attempt).where(Attempt.quiz_id.in_([q.id for q, _ in quizzes]),
                                                    Attempt.status != "in_progress")):
        key = (attempt.student_id, attempt.quiz_id)
        best = cells.get(key)
        # an attempt still waiting for the teacher wins over any finished one, so it is not overlooked
        if attempt.status == "submitted":
            cells[key] = {"status": "submitted", "score": None}
        elif not best or (best["status"] == "graded" and (attempt.score or 0) > best["score"]):
            cells[key] = {"status": "graded", "score": attempt.score or 0}
    ids = published_topics(db, course.id)
    return {"course": course.title, "columns": columns, "rows": [
        {"id": s.id, "student": s.display_name, "progress": percent(db, course.id, s.id, ids),
         "cells": [cells.get((s.id, c["id"])) for c in columns]} for s in students]}


@router.post("/courses/{course_id}/announcements", status_code=201)
def announce(course_id: str, data: AnnounceIn, request: Request, user: User = Depends(require("teacher")),
             db: Session = Depends(get_db)):
    course = owned_course(db, user, course_id)
    if course.status != "published":
        raise HTTPException(409, "ابتدا درس را منتشر کنید")
    rate_limit(f"announce:{user.id}", 10, 600)
    members = list(db.scalars(select(Enrollment.student_id).where(Enrollment.course_id == course.id)))
    for student_id in members:
        notify(db, student_id, f"اطلاعیه‌ی «{course.title}»: {data.text}", f"/course/{course.id}")
    audit(db, request, user.id, "announcement", course.id)
    commit_and_push(db)
    return {"sent": len(members)}


@router.post("/courses/{course_id}/invite-code")
def new_invite_code(course_id: str, request: Request, user: User = Depends(require("teacher")),
                    db: Session = Depends(get_db)):
    """Revokes a leaked invite code; existing members stay."""
    course = owned_course(db, user, course_id)
    course.invite_code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))
    audit(db, request, user.id, "invite_code_changed", course.id)
    db.commit()
    return {"invite_code": course.invite_code}


@router.delete("/courses/{course_id}/students/{student_id}", status_code=204)
def remove_student(course_id: str, student_id: str, request: Request, user: User = Depends(require("teacher")),
                   db: Session = Depends(get_db)):
    course = owned_course(db, user, course_id)
    enrollment = db.scalar(select(Enrollment).where(
        Enrollment.course_id == course.id, Enrollment.student_id == student_id))
    if not enrollment:
        raise NOT_FOUND
    db.delete(enrollment)
    audit(db, request, user.id, "student_removed", student_id)
    db.commit()
