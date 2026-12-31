"""Dashboards, gradebook, class management and hostile-input regressions."""
import pytest


def assignment(world, **extra):
    r = world.teacher.post(f"/api/topics/{world.topic['id']}/assignments", json={"title": "تمرین", **extra})
    assert r.status_code == 201, r.text
    return r.json()


def test_dashboards_follow_the_work(world):
    a = assignment(world)
    q = world.teacher.post(f"/api/topics/{world.topic['id']}/quizzes", json={
        "title": "کوییز", "status": "published",
        "questions": [{"type": "boolean", "text": "?", "answer": True}]}).json()
    board = world.student.get("/api/dashboard").json()
    assert {t["kind"] for t in board["todo"]} == {"assignment", "quiz"}
    assert board["stats"]["courses"] == 1

    world.student.post(f"/api/assignments/{a['id']}/submissions", json={"text": "پاسخ"})
    attempt = world.student.post(f"/api/quizzes/{q['id']}/attempts").json()
    assert world.student.get("/api/dashboard").json()["todo"][0]["kind"] == "resume"
    qid = attempt["questions"][0]["id"]
    world.student.post(f"/api/attempts/{attempt['id']}/submit", json={"answers": {qid: True}})
    assert world.student.get("/api/dashboard").json()["todo"] == []

    teacher = world.teacher.get("/api/dashboard").json()
    assert teacher["stats"] == {"courses": 1, "students": 1, "todo": 1, "unread": 0}
    assert teacher["todo"][0]["kind"] == "grade_assignment"
    assert world.other.get("/api/dashboard").json()["todo"] == []

    book = world.teacher.get(f"/api/courses/{world.course['id']}/gradebook").json()
    assert [c["kind"] for c in book["columns"]] == ["assignment", "quiz"]
    assert book["rows"][0]["cells"] == [{"status": "submitted", "score": None}, {"status": "graded", "score": 1.0}]


def test_drafts_never_reach_the_student_dashboard(world):
    assignment(world)
    world.teacher.patch(f"/api/topics/{world.topic['id']}", json={"status": "draft"})
    assert world.student.get("/api/dashboard").json()["todo"] == []


def test_management_is_limited_to_the_owner(world):
    course = world.course["id"]
    for actor in (world.other, world.student):
        assert actor.get(f"/api/courses/{course}/gradebook").status_code in (403, 404)
        assert actor.post(f"/api/courses/{course}/invite-code").status_code in (403, 404)
        assert actor.post(f"/api/courses/{course}/announcements", json={"text": "x"}).status_code in (403, 404)
        assert actor.delete(f"/api/courses/{course}/students/{world.student.id}").status_code in (403, 404)


def test_announcement_invite_code_and_removal(world):
    course = world.course["id"]
    assert world.teacher.post(f"/api/courses/{course}/announcements", json={"text": "فردا امتحان"}).json() == {"sent": 1}
    assert "فردا امتحان" in world.student.get("/api/notifications").json()["items"][0]["text"]
    assert world.outsider.get("/api/notifications").json()["items"] == []

    fresh = world.teacher.post(f"/api/courses/{course}/invite-code").json()["invite_code"]
    assert world.outsider.post("/api/courses/join", json={"code": world.course["invite_code"]}).status_code == 404
    assert world.outsider.post("/api/courses/join", json={"code": fresh}).status_code == 200
    assert world.student.get(f"/api/courses/{course}").status_code == 200

    assert world.teacher.delete(f"/api/courses/{course}/students/{world.student.id}").status_code == 204
    assert world.student.get(f"/api/courses/{course}").status_code == 404
    assert world.student.get(f"/api/topics/{world.topic['id']}").status_code == 404


NUL = "a\u0000b"


@pytest.mark.parametrize("method,path,kwargs", [
    ("post", "/api/auth/login", {"json": {"username": NUL, "password": "x"}}),
    ("post", "/api/courses", {"json": {"title": NUL}}),
    ("get", "/api/topics/%00", {}),
])
def test_nul_bytes_are_a_client_error(world, method, path, kwargs):
    assert getattr(world.teacher, method)(path, **kwargs).status_code == 422


def test_nan_bad_length_and_inverted_window(world):
    url = f"/api/topics/{world.topic['id']}/quizzes"
    body = b'{"title":"q","questions":[{"type":"numeric","text":"x","answer":NaN}]}'
    assert world.teacher.post(url, content=body, headers={"content-type": "application/json"}).status_code == 422
    assert world.student.post("/api/courses/join", content=b"{}", headers={
        "content-length": "abc", "content-type": "application/json"}).status_code == 400
    assert world.teacher.post(url, json={
        "title": "q", "opens_at": "2030-01-02T00:00:00Z", "closes_at": "2030-01-01T00:00:00Z",
        "questions": [{"type": "essay", "text": "x"}]}).status_code == 422
