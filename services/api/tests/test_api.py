from fastapi.testclient import TestClient

from app.main import app


def test_health():
    assert TestClient(app).get("/api/health").json() == {"ok": True}


def test_register_only_creates_students_and_rejects_role_field():
    client = TestClient(app)
    data = {"username": "Newbie", "password": "password-123456", "display_name": "تازه‌وارد"}
    assert client.post("/api/auth/register", json={**data, "role": "admin"}).status_code == 422
    response = client.post("/api/auth/register", json=data)
    assert response.status_code == 201
    assert response.json()["user"]["role"] == "student"
    assert response.json()["user"]["username"] == "newbie"
    assert "access_token" not in response.json()
    cookies = " ".join(response.headers.get_list("set-cookie")).lower()
    assert "httponly" in cookies and "samesite=strict" in cookies
    assert client.post("/api/auth/register", json=data).status_code == 409


def test_web_cookie_requires_csrf_and_known_origin():
    client = TestClient(app)
    client.post("/api/auth/register", json={"username": "webuser", "password": "password-123456", "display_name": "وب"})
    assert client.get("/api/auth/me").status_code == 200
    assert client.post("/api/auth/teacher-request", json={}).status_code == 403
    token = {"X-CSRF-Token": client.cookies["csrf"]}
    evil = client.post("/api/auth/teacher-request", json={}, headers={**token, "Origin": "https://evil.example"})
    assert evil.status_code == 403
    assert client.post("/api/auth/teacher-request", json={}, headers=token).status_code == 201


def test_refresh_rotates_and_reuse_revokes_the_session(make):
    user = make("rotator")
    first = user.post("/api/auth/refresh", json={"refresh_token": user.refresh})
    assert first.status_code == 200
    second = first.json()["refresh_token"]
    assert second != user.refresh
    assert user.post("/api/auth/refresh", json={"refresh_token": user.refresh}).status_code == 401
    assert user.post("/api/auth/refresh", json={"refresh_token": second}).status_code == 401
    assert user.get("/api/auth/me").status_code == 401  # access token of that family is dead too


def test_logout_revokes(make):
    user = make("leaver")
    assert user.post("/api/auth/logout", json={"refresh_token": user.refresh}).status_code == 204
    assert user.get("/api/auth/me").status_code == 401


def test_login_rate_limit_and_tampered_token(make):
    make("victim")
    client = TestClient(app)
    codes = [client.post("/api/auth/login", json={"username": "victim", "password": "wrong"}).status_code
             for _ in range(10)]
    assert 401 in codes and codes[-1] == 429
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer a.b.c"}).status_code == 401


def test_admin_approves_teacher_and_disables_users(make):
    admin, student = make("boss", "admin"), make("wannabe")
    assert student.get("/api/admin/users").status_code == 403
    student.post("/api/auth/teacher-request", json={"note": "معلم ریاضی"})
    request = admin.get("/api/admin/teacher-requests").json()[0]
    assert admin.post(f"/api/admin/teacher-requests/{request['id']}", json={"approve": True}).status_code == 200
    assert student.get("/api/auth/me").json()["role"] == "teacher"
    assert admin.patch(f"/api/admin/users/{student.id}", json={"is_active": False}).status_code == 200
    assert student.get("/api/auth/me").status_code == 401
    actions = {row["action"] for row in admin.get("/api/admin/audit").json()}
    assert {"teacher_approved", "user_disabled", "login"} <= actions
    assert admin.request("DELETE", "/api/auth/me", json={"password": "password-123456"}).status_code == 409


def test_course_visibility_progress_and_drafts(world):
    w = world
    course = w.student.get(f"/api/courses/{w.course['id']}").json()
    assert "invite_code" not in course and course["progress"] == 0
    assert w.student.post(f"/api/topics/{w.topic['id']}/complete").json() == {"progress": 100}
    assert w.teacher.get(f"/api/courses/{w.course['id']}/students").json()[0]["progress"] == 100
    w.teacher.patch(f"/api/topics/{w.topic['id']}", json={"status": "draft"})
    assert w.student.get(f"/api/topics/{w.topic['id']}").status_code == 404
    assert w.student.get(f"/api/courses/{w.course['id']}").json()["chapters"][0]["topics"] == []


def test_idor_is_blocked(world):
    w = world
    for actor in (w.other, w.outsider):
        assert actor.get(f"/api/courses/{w.course['id']}").status_code == 404
        assert actor.get(f"/api/topics/{w.topic['id']}").status_code == 404
    assert w.other.patch(f"/api/topics/{w.topic['id']}", json={"title": "x"}).status_code == 404
    assert w.other.delete(f"/api/chapters/{w.chapter['id']}").status_code == 404
    assert w.other.delete(f"/api/courses/{w.course['id']}").status_code == 404
    assert w.other.get(f"/api/courses/{w.course['id']}/students").status_code == 404
    assert w.student.patch(f"/api/topics/{w.topic['id']}", json={"title": "x"}).status_code == 403
    assert w.outsider.post(f"/api/topics/{w.topic['id']}/complete").status_code == 404


def test_reorder(world):
    w = world
    second = w.teacher.post(f"/api/chapters/{w.chapter['id']}/topics", json={"title": "دوم"}).json()
    url = f"/api/courses/{w.course['id']}/order"
    bad = {"chapters": [{"id": w.chapter["id"], "topic_ids": [second["id"]]}]}
    assert w.teacher.put(url, json=bad).status_code == 400
    good = {"chapters": [{"id": w.chapter["id"], "topic_ids": [second["id"], w.topic["id"]]}]}
    assert w.teacher.put(url, json=good).status_code == 200
    topics = w.teacher.get(f"/api/courses/{w.course['id']}").json()["chapters"][0]["topics"]
    assert [t["title"] for t in topics] == ["دوم", "تابع"]


def test_account_deletion(world):
    w = world
    assert w.student.request("DELETE", "/api/auth/me", json={"password": "nope-nope"}).status_code == 400
    assert w.student.request("DELETE", "/api/auth/me", json={"password": "password-123456"}).status_code == 204
    assert w.student.get("/api/auth/me").status_code == 401
    assert w.teacher.get(f"/api/courses/{w.course['id']}/students").json() == []
