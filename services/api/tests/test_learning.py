"""Assignments, quizzes, files, chat and notifications."""
import io
import time
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.db import SessionLocal
from app.grading import auto_score, total
from app.main import app
from app.models import Attempt, Quiz, now


def png() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (4, 4), "red").save(buffer, "PNG")
    return buffer.getvalue()


def upload(actor, data: bytes, name: str = "a.png"):
    return actor.post("/api/uploads", files={"file": (name, data)})


@pytest.mark.parametrize("question,answer,score", [
    ({"type": "choice", "answer": 1}, 1, 2), ({"type": "choice", "answer": 1}, True, 0),
    ({"type": "boolean", "answer": False}, False, 2), ({"type": "boolean", "answer": False}, 0, 0),
    ({"type": "numeric", "answer": 9.8, "tolerance": 0.1}, 9.9, 2), ({"type": "numeric", "answer": 9.8, "tolerance": 0.1}, 10, 0),
    ({"type": "numeric", "answer": 1}, "1", 0), ({"type": "essay"}, "متن", 0),
])
def test_auto_score(question, answer, score):
    assert auto_score({**question, "points": 2}, answer) == score


def test_essay_is_pending_until_graded():
    questions = [{"id": "e", "type": "essay", "points": 5}]
    assert total(questions, {"e": "x"}, {}) == (0, True)
    assert total(questions, {"e": "x"}, {"e": 4}) == (4, False)
    assert total(questions, {}, {}) == (0, False)


def test_files_are_checked_by_content(world):
    w = world
    assert upload(w.student, png()).json()["mime"] == "image/png"
    for bad in (b"MZ\x90\x00\x03binary\xff", b"<svg onload=alert(1)>", b"\x89PNG broken"):
        assert upload(w.student, bad, "x.png").status_code == 415
    assert upload(w.student, b"%PDF-" + b"0" * (6 * 1024 * 1024)).status_code == 413
    assert upload(w.student, b"%PDF-1.4 ok", "../../etc/passwd").json()["name"] == "passwd.pdf"


def test_assignment_cycle_history_and_file_permissions(world):
    w = world
    url = f"/api/topics/{w.topic['id']}/assignments"
    assignment = w.teacher.post(url, json={"title": "تمرین ۱", "max_score": 10}).json()
    assert w.other.post(url, json={"title": "x"}).status_code == 404
    file = upload(w.student, png()).json()
    base = f"/api/assignments/{assignment['id']}"
    assert w.outsider.get(base).status_code == 404
    assert w.student.post(f"{base}/submissions", json={}).status_code == 400
    first = w.student.post(f"{base}/submissions", json={"text": "پاسخ", "file_ids": [file["id"]]}).json()
    assert first["version"] == 1
    link = w.teacher.get(f"/api/uploads/{file['id']}/link")
    assert link.status_code == 200 and w.teacher.get(link.json()["url"]).headers["content-type"] == "image/png"
    for stranger in (w.other, w.outsider):
        assert stranger.get(f"/api/uploads/{file['id']}/link").status_code == 404
    assert w.outsider.post(f"/api/assignments/{assignment['id']}/submissions", json={"text": "x"}).status_code == 404

    grade = f"/api/submissions/{first['id']}/grade"
    assert w.other.post(grade, json={"score": 1}).status_code == 404
    assert w.teacher.post(grade, json={"score": 11}).status_code == 400
    assert w.teacher.post(grade, json={"request_revision": True, "feedback": "اصلاح کن"}).status_code == 200
    second = w.student.post(f"{base}/submissions", json={"lab_state": {"params": {"angle": 30}}}).json()
    assert second["version"] == 2
    w.teacher.post(f"/api/submissions/{second['id']}/grade", json={"score": 9, "feedback": "خوب"})
    view = w.student.get(base).json()
    assert [s["version"] for s in view["submissions"]] == [2, 1] and view["can_submit"] is False
    assert w.student.post(f"{base}/submissions", json={"text": "دیر"}).status_code == 409
    assert w.student.get("/api/notifications").json()["unread"] >= 2


def test_cannot_attach_someone_elses_file_and_deadline(world):
    w = world
    file = upload(w.outsider, png()).json()
    past = (now() - timedelta(hours=1)).isoformat()
    url = f"/api/topics/{w.topic['id']}/assignments"
    assignment = w.teacher.post(url, json={"title": "t"}).json()
    base = f"/api/assignments/{assignment['id']}/submissions"
    assert w.student.post(base, json={"file_ids": [file["id"]]}).status_code == 400
    late = w.teacher.post(url, json={"title": "late", "due_at": past}).json()
    assert w.student.post(f"/api/assignments/{late['id']}/submissions", json={"text": "x"}).status_code == 409


QUESTIONS = [
    {"type": "choice", "text": "۲+۲", "options": ["۳", "۴"], "answer": 1, "points": 2},
    {"type": "boolean", "text": "زمین گرد است", "answer": True},
    {"type": "numeric", "text": "g", "answer": 9.8, "tolerance": 0.1},
    {"type": "essay", "text": "توضیح", "points": 3},
]


def make_quiz(w, **extra):
    body = {"title": "آزمون", "status": "published", "questions": QUESTIONS, "shuffle": True, **extra}
    response = w.teacher.post(f"/api/topics/{w.topic['id']}/quizzes", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def test_quiz_flow_hides_answers_and_grades_on_server(world):
    w = world
    quiz = make_quiz(w, closes_at=(now() + timedelta(days=1)).isoformat())
    assert "questions" not in w.student.get(f"/api/quizzes/{quiz['id']}").json()
    assert w.outsider.post(f"/api/quizzes/{quiz['id']}/attempts").status_code == 404
    attempt = w.student.post(f"/api/quizzes/{quiz['id']}/attempts").json()
    assert all("answer" not in q and "awarded" not in q for q in attempt["questions"])
    resumed = w.student.post(f"/api/quizzes/{quiz['id']}/attempts").json()
    assert resumed["id"] == attempt["id"] and resumed["questions"] == attempt["questions"]
    ids = {q["type"]: q["id"] for q in attempt["questions"]}
    url = f"/api/attempts/{attempt['id']}"
    assert w.student.put(f"{url}/answers", json={"answers": {ids["choice"]: 1, ids["essay"]: "چون"}}).status_code == 200
    assert w.outsider.put(f"{url}/answers", json={"answers": {}}).status_code == 404
    done = w.student.post(f"{url}/submit", json={"answers": {ids["boolean"]: True, ids["numeric"]: 9.85}}).json()
    assert done["score"] == 4 and done["status"] == "submitted"
    assert all("answer" not in q for q in done["questions"])
    assert w.student.post(f"/api/quizzes/{quiz['id']}/attempts").status_code == 409
    graded = w.teacher.post(f"{url}/grade", json={"scores": {ids["essay"]: 3}, "feedback": "آفرین"}).json()
    assert graded["score"] == 7 and graded["status"] == "graded"
    with SessionLocal() as db:
        db.get(Quiz, quiz["id"]).closes_at = now() - timedelta(seconds=1)
        db.commit()
    assert all("answer" in q for q in w.student.get(url).json()["questions"])


def test_server_clock_closes_attempts_and_window_is_enforced(world):
    w = world
    quiz = make_quiz(w)
    attempt = w.student.post(f"/api/quizzes/{quiz['id']}/attempts").json()
    with SessionLocal() as db:
        db.get(Attempt, attempt["id"]).deadline = now() - timedelta(minutes=1)
        db.commit()
    url = f"/api/attempts/{attempt['id']}"
    choice = next(q["id"] for q in attempt["questions"] if q["type"] == "choice")
    assert w.student.put(f"{url}/answers", json={"answers": {choice: 1}}).status_code == 409
    assert w.student.post(f"{url}/submit", json={"answers": {choice: 1}}).json()["score"] == 0
    future = make_quiz(w, opens_at=(now() + timedelta(days=1)).isoformat())
    assert w.student.post(f"/api/quizzes/{future['id']}/attempts").status_code == 409


def test_chat_is_private_tracks_reads_and_locks_during_exams(world):
    w = world
    ask = f"/api/topics/{w.topic['id']}/threads"
    photo = upload(w.student, png()).json()
    thread = w.student.post(ask, json={"subject": "سؤال", "text": "چرا؟", "file_id": photo["id"]}).json()
    url = f"/api/threads/{thread['id']}"
    for stranger in (w.other, w.outsider):
        assert stranger.get(url).status_code == 404
        assert stranger.post(f"{url}/messages", json={"text": "x"}).status_code == 404
    assert w.teacher.get("/api/threads?unread=true").json()[0]["unread"] == 1
    with w.student.client.websocket_connect("/api/ws/events") as socket:
        socket.send_json({"token": w.student.client.headers["Authorization"][7:]})
        socket.receive_json()
        assert w.teacher.get(url).json()["messages"][0]["mine"] is False
        assert socket.receive_json() == {"type": "read"}
        w.teacher.post(f"{url}/messages", json={"text": "چون"})
        assert socket.receive_json() == {"type": "notification"}
        socket.close()
        time.sleep(0.3)  # let the server finish its cleanup before the test portal is torn down
    assert w.teacher.get("/api/threads?unread=true").json() == []
    assert w.student.get(url).json()["messages"][0]["read"] is True
    assert w.teacher.get(f"/api/uploads/{photo['id']}/link").status_code == 200
    quiz = make_quiz(w)
    w.student.post(f"/api/quizzes/{quiz['id']}/attempts")
    assert w.student.get(url).status_code == 423
    assert w.student.post(ask, json={"subject": "تقلب", "text": "؟"}).status_code == 423
    assert w.teacher.get(url).status_code == 200


def test_deleting_accounts_with_learning_data(world):
    w = world
    topic = f"/api/topics/{w.topic['id']}"
    assignment = w.teacher.post(f"{topic}/assignments", json={"title": "a"}).json()
    file = upload(w.student, png()).json()
    w.student.post(f"/api/assignments/{assignment['id']}/submissions", json={"file_ids": [file["id"]]})
    quiz = make_quiz(w)
    attempt = w.student.post(f"/api/quizzes/{quiz['id']}/attempts").json()
    w.student.post(f"/api/attempts/{attempt['id']}/submit", json={"answers": {}})
    w.student.post(f"{topic}/threads", json={"subject": "s", "text": "t"})
    password = {"password": "password-123456"}
    assert w.student.request("DELETE", "/api/auth/me", json=password).status_code == 204
    assert w.teacher.get(f"/api/assignments/{assignment['id']}").json()["submissions"] == []
    assert w.teacher.get("/api/threads").json() == []
    assert w.teacher.request("DELETE", "/api/auth/me", json=password).status_code == 204


def test_draft_quiz_is_hidden_until_its_owner_publishes_it(world):
    w = world
    quiz = make_quiz(w, status="draft")
    url = f"/api/quizzes/{quiz['id']}"
    assert w.student.get(url).status_code == 404
    assert w.student.patch(url, json={"status": "published"}).status_code == 403
    assert w.other.patch(url, json={"status": "published"}).status_code == 404
    assert w.teacher.patch(url, json={"status": "published"}).status_code == 200
    assert w.student.get(url).status_code == 200


def upload_file(actor, content: bytes = b"hello") -> str:
    response = actor.post("/api/uploads", files={"file": ("a.txt", content, "text/plain")})
    assert response.status_code == 201
    return response.json()["id"]


def test_password_change_signs_out_other_devices(make):
    first = make("pupil")
    second = TestClient(app, headers={"X-Client": "mobile"})
    token = second.post("/api/auth/login", json={"username": "pupil", "password": "password-123456"}).json()
    second.headers["Authorization"] = f"Bearer {token['access_token']}"
    wrong = {"current_password": "nope", "new_password": "another-pass-99"}
    assert first.post("/api/auth/password", json=wrong).status_code == 400
    done = first.post("/api/auth/password", json={**wrong, "current_password": "password-123456"})
    assert done.status_code == 200
    assert second.get("/api/auth/me").status_code == 401
    first.client.headers["Authorization"] = f"Bearer {done.json()['access_token']}"
    assert first.get("/api/auth/me").status_code == 200


def test_admin_password_reset(make):
    admin, student = make("boss", "admin"), make("forgetful")
    other_admin = make("boss2", "admin")
    assert student.post(f"/api/admin/users/{admin.id}/reset-password").status_code == 403
    assert admin.post(f"/api/admin/users/{other_admin.id}/reset-password").status_code == 409
    password = admin.post(f"/api/admin/users/{student.id}/reset-password").json()["password"]
    assert student.get("/api/auth/me").status_code == 401
    login = TestClient(app).post("/api/auth/login", json={"username": "forgetful", "password": password})
    assert login.status_code == 200


def test_stranger_cannot_lock_a_student_out(make):
    make("target")
    client = TestClient(app)
    for _ in range(10):
        client.post("/api/auth/login", json={"username": "target", "password": "x"}, headers={"X-Real-IP": "6.6.6.6"})
    ok = client.post("/api/auth/login", json={"username": "target", "password": "password-123456"},
                     headers={"X-Real-IP": "7.7.7.7"})
    assert ok.status_code == 200


def test_edit_assignment_and_purge_attachments(world):
    handout, answer = upload_file(world.teacher), upload_file(world.student, b"answer")
    base = {"title": "کار", "max_score": 20, "file_ids": [handout]}
    item = world.teacher.post(f"/api/topics/{world.topic['id']}/assignments", json=base).json()
    url = f"/api/assignments/{item['id']}"
    assert world.other.put(url, json=base).status_code == 404
    assert world.student.put(url, json=base).status_code == 403
    assert world.student.post(f"{url}/submissions", json={"file_ids": [answer]}).status_code == 201
    sent = world.teacher.get(url).json()["submissions"][0]
    assert world.teacher.post(f"/api/submissions/{sent['id']}/grade", json={"score": 18}).status_code == 200
    assert world.teacher.put(url, json={**base, "max_score": 10}).status_code == 409
    changed = world.teacher.put(url, json={**base, "title": "کار تازه", "file_ids": []})
    assert changed.json()["title"] == "کار تازه"
    assert world.teacher.get(f"/api/uploads/{handout}/link").status_code == 404  # removed file is purged
    assert world.student.get(f"/api/uploads/{answer}/link").status_code == 200
    assert world.teacher.delete(url).status_code == 204
    assert world.student.get(f"/api/uploads/{answer}/link").status_code == 404


def test_deleting_a_course_purges_attachments(world):
    handout = upload_file(world.teacher)
    world.teacher.post(f"/api/topics/{world.topic['id']}/assignments", json={"title": "کار", "file_ids": [handout]})
    assert world.teacher.delete(f"/api/courses/{world.course['id']}").status_code == 204
    assert world.teacher.get(f"/api/uploads/{handout}/link").status_code == 404


def test_edit_quiz_only_before_first_attempt(world):
    question = {"type": "boolean", "text": "۱+۱=۲", "answer": True}
    body = {"title": "آزمون", "status": "published", "questions": [question]}
    quiz = world.teacher.post(f"/api/topics/{world.topic['id']}/quizzes", json=body).json()
    url = f"/api/quizzes/{quiz['id']}"
    assert world.student.put(url, json=body).status_code == 403
    assert world.other.put(url, json=body).status_code == 404
    assert world.teacher.put(url, json={**body, "title": "آزمون ۲"}).json()["title"] == "آزمون ۲"
    assert world.student.post(f"{url}/attempts").status_code == 200
    assert world.teacher.put(url, json=body).status_code == 409
