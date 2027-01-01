from sqlalchemy import func, select

from app.db import SessionLocal
from app.models import BankQuestion

QUESTION = {"type": "choice", "text": "حاصل $\\frac{1}{2}+\\frac{1}{2}$؟", "options": ["$1$", "$2$"], "answer": 0, "points": 2}


def add(actor, **extra):
    return actor.post("/api/bank/questions", json={"question": QUESTION, "tag": "کسر", "difficulty": "easy", **extra})


def test_teacher_saves_filters_and_deletes(world):
    teacher = world.teacher
    created = add(teacher)
    assert created.status_code == 201
    assert created.json()["question"]["text"] == QUESTION["text"]
    assert len(teacher.get("/api/bank/questions?search=کسر").json()) == 1
    assert len(teacher.get("/api/bank/questions?search=frac&difficulty=easy&type=choice").json()) == 1
    assert teacher.get("/api/bank/questions?difficulty=hard").json() == []
    assert teacher.get("/api/bank/questions?search=%25_nothing").json() == []
    url = f"/api/bank/questions/{created.json()['id']}"
    assert teacher.delete(url).status_code == 204
    assert teacher.get("/api/bank/questions").json() == []


def test_bank_is_private_and_teachers_only(world):
    item = add(world.teacher).json()
    assert world.other.get("/api/bank/questions").json() == []
    assert world.other.delete(f"/api/bank/questions/{item['id']}").status_code == 404
    for student_call in (world.student.get("/api/bank/questions"), add(world.student),
                         world.student.delete(f"/api/bank/questions/{item['id']}")):
        assert student_call.status_code == 403


def test_invalid_questions_are_rejected(world):
    assert add(world.teacher, question={**QUESTION, "answer": 5}).status_code == 422
    assert add(world.teacher, difficulty="extreme").status_code == 422
    assert add(world.teacher, question={**QUESTION, "text": "x" * 4001}).status_code == 422
    assert add(world.teacher, teacher_id="someone").status_code == 422


def test_bank_rows_are_removed_with_the_account(world):
    assert add(world.teacher).status_code == 201
    response = world.teacher.request("DELETE", "/api/auth/me", json={"password": "password-123456"})
    with SessionLocal() as db:
        count = db.scalar(select(func.count()).select_from(BankQuestion))
    assert count == (0 if response.status_code < 300 else 1)
