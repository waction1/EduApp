"""Question bank: each teacher sees and changes only their own questions."""
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import StringConstraints
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..access import NOT_FOUND
from ..db import get_db
from ..deps import require
from ..models import BankQuestion, User
from .quizzes import QuestionIn, Strict

router = APIRouter(prefix="/bank/questions", tags=["bank"])
LIMIT = 2000
Difficulty = Literal["easy", "medium", "hard"]


class BankIn(Strict):
    tag: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] = ""
    difficulty: Difficulty = "medium"
    question: QuestionIn


def view(row: BankQuestion) -> dict:
    return {"id": row.id, "tag": row.tag, "difficulty": row.difficulty, "question": row.data}


@router.get("")
def list_questions(search: Annotated[str, Query(max_length=100)] = "", difficulty: Difficulty | None = None,
                   type: Literal["choice", "boolean", "numeric", "essay"] | None = None,
                   offset: Annotated[int, Query(ge=0, le=LIMIT)] = 0,
                   user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    query = select(BankQuestion).where(BankQuestion.teacher_id == user.id)
    if difficulty:
        query = query.where(BankQuestion.difficulty == difficulty)
    if type:
        query = query.where(BankQuestion.type == type)
    if search.strip():
        term = search.strip()
        query = query.where(or_(BankQuestion.text.icontains(term, autoescape=True),
                                BankQuestion.tag.icontains(term, autoescape=True)))
    rows = db.scalars(query.order_by(BankQuestion.created_at.desc(), BankQuestion.id).offset(offset).limit(50))
    return [view(r) for r in rows]


@router.post("", status_code=201)
def add_question(data: BankIn, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    db.get(User, user.id, with_for_update=True)  # the cap holds under concurrent requests
    count = db.scalar(select(func.count()).select_from(BankQuestion).where(BankQuestion.teacher_id == user.id)) or 0
    if count >= LIMIT:
        raise HTTPException(409, "بانک سؤال پر است")
    row = BankQuestion(teacher_id=user.id, tag=data.tag, difficulty=data.difficulty, type=data.question.type,
                       text=data.question.text, data=data.question.model_dump(exclude={"id"}))
    db.add(row)
    db.commit()
    return view(row)


@router.delete("/{question_id}", status_code=204)
def delete_question(question_id: str, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    row = db.get(BankQuestion, question_id)
    if not row or row.teacher_id != user.id:
        raise NOT_FOUND
    db.delete(row)
    db.commit()
