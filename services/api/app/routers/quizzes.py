import random
from datetime import timedelta
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..access import NOT_FOUND, owned_chapter, owned_topic, visible_course, visible_topic
from ..db import get_db
from ..deps import current_user, require
from ..grading import auto_score, total
from ..models import Attempt, Chapter, Quiz, User, new_id, now
from ..schemas import Font
from ..notify import commit_and_push, notify

router = APIRouter(tags=["quizzes"])
GRACE = timedelta(seconds=5)


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class QuestionIn(Strict):
    id: Annotated[str, Field(max_length=32)] | None = None
    type: Literal["choice", "boolean", "numeric", "essay"]
    text: Annotated[str, Field(min_length=1, max_length=4000)]
    options: Annotated[list[Annotated[str, Field(min_length=1, max_length=600)]], Field(max_length=8)] = []
    answer: bool | int | float | None = None
    tolerance: Annotated[float, Field(ge=0, le=1e9, allow_inf_nan=False)] = 0
    points: Annotated[float, Field(gt=0, le=100)] = 1

    @model_validator(mode="after")
    def check(self) -> "QuestionIn":
        ok = {
            "choice": len(self.options) >= 2 and type(self.answer) is int and 0 <= self.answer < len(self.options),
            "boolean": type(self.answer) is bool,
            "numeric": type(self.answer) in (int, float),
            "essay": True,
        }[self.type]
        if not ok:
            raise ValueError("پاسخ صحیح یا گزینه‌ها نامعتبر است")
        return self


class QuizIn(Strict):
    font: Font = "vazirmatn"
    title: Annotated[str, Field(min_length=1, max_length=120)]
    status: Literal["draft", "published"] = "draft"
    duration_minutes: Annotated[int, Field(ge=1, le=300)] = 15
    opens_at: AwareDatetime | None = None
    closes_at: AwareDatetime | None = None
    max_attempts: Annotated[int, Field(ge=1, le=20)] = 1
    shuffle: bool = False
    questions: Annotated[list[QuestionIn], Field(min_length=1, max_length=100)]

    @model_validator(mode="after")
    def window(self) -> "QuizIn":
        if self.opens_at and self.closes_at and self.closes_at <= self.opens_at:
            raise ValueError("پایان آزمون باید پس از آغاز آن باشد")
        return self


class AnswersIn(Strict):
    answers: dict[str, bool | int | float | Annotated[str, Field(max_length=10_000)] | None]


class ManualIn(Strict):
    scores: dict[str, Annotated[float, Field(ge=0, le=100)]]
    feedback: Annotated[str, Field(max_length=4000)] = ""


def quiz_access(db: Session, user: User, quiz_id: str) -> tuple[Quiz, bool]:
    quiz = db.get(Quiz, quiz_id)
    if not quiz:
        raise NOT_FOUND
    if quiz.topic_id:
        owner = visible_topic(db, user, quiz.topic_id)[2]
    else:
        chapter = db.get(Chapter, quiz.chapter_id)
        if not chapter:
            raise NOT_FOUND
        owner = visible_course(db, user, chapter.course_id)[1]
        if not owner and chapter.status != "published":
            raise NOT_FOUND
    if not owner and quiz.status != "published":
        raise NOT_FOUND
    return quiz, owner


def summary(q: Quiz) -> dict:
    return {"id": q.id, "title": q.title, "status": q.status, "font": q.font, "duration_minutes": q.duration_minutes,
            "opens_at": q.opens_at, "closes_at": q.closes_at, "max_attempts": q.max_attempts, "shuffle": q.shuffle,
            "question_count": len(q.questions), "points": sum(x["points"] for x in q.questions),
            "topic_id": q.topic_id, "chapter_id": q.chapter_id}


def stored_questions(data: QuizIn) -> list[dict[str, Any]]:
    return [{**q.model_dump(), "id": new_id()} for q in data.questions]


def create_quiz(db: Session, data: QuizIn, **parent: str) -> dict:
    quiz = Quiz(**data.model_dump(exclude={"questions"}), questions=stored_questions(data), **parent)
    db.add(quiz)
    db.commit()
    return summary(quiz)


@router.get("/topics/{topic_id}/quizzes")
def topic_quizzes(topic_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    owner = visible_topic(db, user, topic_id)[2]
    rows = db.scalars(select(Quiz).where(Quiz.topic_id == topic_id).order_by(Quiz.created_at))
    return [summary(q) for q in rows if owner or q.status == "published"]


@router.get("/chapters/{chapter_id}/quizzes")
def chapter_quizzes(chapter_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    chapter = db.get(Chapter, chapter_id)
    if not chapter:
        raise NOT_FOUND
    owner = visible_course(db, user, chapter.course_id)[1]
    if not owner and chapter.status != "published":
        raise NOT_FOUND
    rows = db.scalars(select(Quiz).where(Quiz.chapter_id == chapter_id).order_by(Quiz.created_at))
    return [summary(q) for q in rows if owner or q.status == "published"]


@router.post("/topics/{topic_id}/quizzes", status_code=201)
def create_for_topic(topic_id: str, data: QuizIn, user: User = Depends(require("teacher")),
                     db: Session = Depends(get_db)):
    return create_quiz(db, data, topic_id=owned_topic(db, user, topic_id).id)


@router.post("/chapters/{chapter_id}/quizzes", status_code=201)
def create_for_chapter(chapter_id: str, data: QuizIn, user: User = Depends(require("teacher")),
                       db: Session = Depends(get_db)):
    return create_quiz(db, data, chapter_id=owned_chapter(db, user, chapter_id).id)


def finalize(quiz: Quiz, attempt: Attempt) -> None:
    score, pending = total(quiz.questions, attempt.answers, attempt.manual)
    attempt.score = score
    attempt.status = "submitted" if pending else "graded"
    attempt.submitted_at = attempt.submitted_at or min(now(), attempt.deadline)


def settle(db: Session, quiz: Quiz, attempts: list[Attempt]) -> None:
    """Expired attempts are closed using the server clock, whatever the client did."""
    expired = [a for a in attempts if a.status == "in_progress" and now() > a.deadline + GRACE]
    for attempt in expired:
        finalize(quiz, attempt)
    if expired:
        db.commit()


def public_attempt(quiz: Quiz, attempt: Attempt, teacher: bool = False) -> dict:
    """Correct answers are included only for the teacher, or after the quiz window has closed."""
    finished = attempt.status != "in_progress"
    reveal = teacher or (finished and quiz.closes_at is not None and now() > quiz.closes_at)
    by_id = {q["id"]: q for q in quiz.questions}
    questions = []
    for item in attempt.layout:
        q = by_id.get(item["id"])
        if not q:
            continue
        view = {"id": q["id"], "type": q["type"], "text": q["text"], "points": q["points"],
                "options": [{"value": i, "text": q["options"][i]} for i in item["options"]]}
        if reveal:
            view["answer"] = q["answer"]
            view["awarded"] = attempt.manual.get(q["id"]) if q["type"] == "essay" \
                else auto_score(q, attempt.answers.get(q["id"]))
        questions.append(view)
    return {"id": attempt.id, "quiz_id": quiz.id, "title": quiz.title, "font": quiz.font, "number": attempt.number,
            "status": attempt.status, "answers": attempt.answers, "questions": questions,
            "score": attempt.score if finished else None, "max_score": sum(q["points"] for q in quiz.questions),
            "feedback": attempt.feedback, "submitted_at": attempt.submitted_at,
            "remaining_seconds": max(0, int((attempt.deadline - now()).total_seconds())) if not finished else 0}


@router.get("/quizzes/{quiz_id}")
def get_quiz(quiz_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    quiz, owner = quiz_access(db, user, quiz_id)
    query = select(Attempt).where(Attempt.quiz_id == quiz.id)
    if owner:
        rows = db.execute(query.join(User, User.id == Attempt.student_id).add_columns(User.display_name)
                          .order_by(User.display_name, Attempt.number)).all()
        settle(db, quiz, [a for a, _ in rows])
        return {**summary(quiz), "owner": True, "questions": quiz.questions,
                "attempts": [{**public_attempt(quiz, a, True), "student": name} for a, name in rows]}
    attempts = list(db.scalars(query.where(Attempt.student_id == user.id).order_by(Attempt.number)))
    settle(db, quiz, attempts)
    return {**summary(quiz), "owner": False,
            "attempts": [{"id": a.id, "number": a.number, "status": a.status,
                          "score": a.score if a.status != "in_progress" else None, "feedback": a.feedback}
                         for a in attempts]}


class StatusIn(Strict):
    status: Literal["draft", "published"]


@router.patch("/quizzes/{quiz_id}")
def set_status(quiz_id: str, data: StatusIn, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    quiz, owner = quiz_access(db, user, quiz_id)
    if not owner:
        raise NOT_FOUND
    quiz.status = data.status
    db.commit()
    return summary(quiz)


@router.put("/quizzes/{quiz_id}")
def update_quiz(quiz_id: str, data: QuizIn, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    quiz, owner = quiz_access(db, user, quiz_id)
    if not owner:
        raise NOT_FOUND
    db.get(Quiz, quiz.id, with_for_update=True)
    if db.scalar(select(Attempt.id).where(Attempt.quiz_id == quiz.id).limit(1)):
        raise HTTPException(409, "این آزمون شرکت‌کننده دارد و پرسش‌های آن قابل تغییر نیست")
    for key, value in data.model_dump(exclude={"questions"}).items():
        setattr(quiz, key, value)
    quiz.questions = stored_questions(data)
    db.commit()
    return summary(quiz)


@router.delete("/quizzes/{quiz_id}", status_code=204)
def delete_quiz(quiz_id: str, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    quiz, owner = quiz_access(db, user, quiz_id)
    if not owner:
        raise NOT_FOUND
    db.delete(quiz)
    db.commit()


@router.post("/quizzes/{quiz_id}/attempts")
def start(quiz_id: str, user: User = Depends(require("student")), db: Session = Depends(get_db)):
    quiz, _ = quiz_access(db, user, quiz_id)
    db.get(User, user.id, with_for_update=True)  # serialise concurrent "start" clicks of one student
    db.get(Quiz, quiz.id, with_for_update={"read": True})  # the teacher cannot swap questions mid-start
    attempts = list(db.scalars(select(Attempt).where(Attempt.quiz_id == quiz.id, Attempt.student_id == user.id)))
    settle(db, quiz, attempts)
    running = next((a for a in attempts if a.status == "in_progress"), None)
    if running:
        return public_attempt(quiz, running)  # resume after a disconnect
    moment = now()
    if quiz.opens_at and moment < quiz.opens_at:
        raise HTTPException(409, "آزمون هنوز آغاز نشده است")
    if quiz.closes_at and moment >= quiz.closes_at:
        raise HTTPException(409, "بازه‌ی برگزاری آزمون تمام شده است")
    used = db.scalar(select(func.count()).select_from(Attempt).where(
        Attempt.quiz_id == quiz.id, Attempt.student_id == user.id)) or 0
    if used >= quiz.max_attempts:
        raise HTTPException(409, "دفعات مجاز آزمون تمام شده است")
    layout = [{"id": q["id"], "options": list(range(len(q["options"])))} for q in quiz.questions]
    if quiz.shuffle:
        rng = random.SystemRandom()
        rng.shuffle(layout)
        for item in layout:
            rng.shuffle(item["options"])
    deadline = moment + timedelta(minutes=quiz.duration_minutes)
    if quiz.closes_at:
        deadline = min(deadline, quiz.closes_at)
    attempt = Attempt(quiz_id=quiz.id, student_id=user.id, number=used + 1, deadline=deadline, layout=layout,
                      answers={}, manual={})
    db.add(attempt)
    db.commit()
    return public_attempt(quiz, attempt)


def own_attempt(db: Session, user: User, attempt_id: str) -> tuple[Attempt, Quiz]:
    attempt = db.get(Attempt, attempt_id, with_for_update=True)
    if not attempt or attempt.student_id != user.id:
        raise NOT_FOUND
    quiz, _ = quiz_access(db, user, attempt.quiz_id)
    return attempt, quiz


@router.get("/attempts/{attempt_id}")
def get_attempt(attempt_id: str, user: User = Depends(require("student")), db: Session = Depends(get_db)):
    attempt, quiz = own_attempt(db, user, attempt_id)
    settle(db, quiz, [attempt])
    return public_attempt(quiz, attempt)


def merge(quiz: Quiz, attempt: Attempt, data: AnswersIn) -> None:
    known = {q["id"] for q in quiz.questions}
    attempt.answers = {**attempt.answers, **{k: v for k, v in data.answers.items() if k in known}}


@router.put("/attempts/{attempt_id}/answers")
def save(attempt_id: str, data: AnswersIn, user: User = Depends(require("student")), db: Session = Depends(get_db)):
    attempt, quiz = own_attempt(db, user, attempt_id)
    settle(db, quiz, [attempt])
    if attempt.status != "in_progress":
        raise HTTPException(409, "زمان آزمون تمام شده است")
    merge(quiz, attempt, data)
    db.commit()
    return {"remaining_seconds": max(0, int((attempt.deadline - now()).total_seconds()))}


@router.post("/attempts/{attempt_id}/submit")
def finish(attempt_id: str, data: AnswersIn, user: User = Depends(require("student")), db: Session = Depends(get_db)):
    attempt, quiz = own_attempt(db, user, attempt_id)
    if attempt.status == "in_progress":
        if now() <= attempt.deadline + GRACE:
            merge(quiz, attempt, data)  # late answers are ignored
        finalize(quiz, attempt)
        db.commit()
    return public_attempt(quiz, attempt)


@router.post("/attempts/{attempt_id}/grade")
def grade(attempt_id: str, data: ManualIn, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    attempt = db.get(Attempt, attempt_id, with_for_update=True)
    if not attempt:
        raise NOT_FOUND
    quiz, owner = quiz_access(db, user, attempt.quiz_id)
    if not owner:
        raise NOT_FOUND
    if attempt.status == "in_progress":
        raise HTTPException(409, "آزمون هنوز تمام نشده است")
    limits = {q["id"]: q["points"] for q in quiz.questions if q["type"] == "essay"}
    if any(k not in limits or v > limits[k] for k, v in data.scores.items()):
        raise HTTPException(400, "نمره‌ی تشریحی نامعتبر است")
    attempt.manual = {**attempt.manual, **data.scores}
    attempt.feedback = data.feedback
    finalize(quiz, attempt)
    notify(db, attempt.student_id, f"آزمون «{quiz.title}» تصحیح شد", f"/quiz/{quiz.id}")
    commit_and_push(db)
    return public_attempt(quiz, attempt, True)
