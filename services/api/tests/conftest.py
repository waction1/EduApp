import os

os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://postgres:postgres@127.0.0.1:5432/danesh_test")
os.environ.setdefault("SECRET_KEY", "test-secret-key-test-secret-key-000000")
os.environ.setdefault("MINIO_ACCESS_KEY", "testminio")
os.environ.setdefault("MINIO_SECRET_KEY", "testminio-secret")
os.environ.setdefault("REDIS_URL", "redis://127.0.0.1:6379/15")
os.environ["COOKIE_SECURE"] = "false"

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import SessionLocal, engine
from app.infra import ensure_bucket, redis_client
from app.main import app
from app.models import User
from app.security import hash_password

ROOT = os.path.dirname(os.path.dirname(__file__))


@pytest.fixture(scope="session", autouse=True)
def schema():
    with engine.begin() as connection:
        connection.execute(text("drop schema public cascade; create schema public"))
    config = Config(os.path.join(ROOT, "alembic.ini"))
    config.set_main_option("script_location", os.path.join(ROOT, "alembic"))
    command.upgrade(config, "head")
    ensure_bucket()


@pytest.fixture(autouse=True)
def clean(schema):
    with engine.begin() as connection:
        connection.execute(text("truncate users, audit_logs cascade"))
    redis_client.flushdb()


@pytest.fixture
def queued(monkeypatch):
    """Jobs are recorded instead of being sent to a live worker."""
    sent: list[str] = []
    monkeypatch.setattr("app.routers.jobs.enqueue", sent.append)
    return sent


class Actor:
    """A mobile-style client (bearer token)."""

    def __init__(self, username: str):
        self.client = TestClient(app, headers={"X-Client": "mobile"})
        body = self.client.post("/api/auth/login", json={"username": username, "password": "password-123456"}).json()
        self.id = body["user"]["id"]
        self.refresh = body["refresh_token"]
        self.client.headers["Authorization"] = f"Bearer {body['access_token']}"

    def __getattr__(self, name):
        return getattr(self.client, name)


@pytest.fixture
def make():
    def factory(username: str, role: str = "student") -> Actor:
        with SessionLocal() as db:
            db.add(User(username=username, display_name=username, role=role,
                        password_hash=hash_password("password-123456")))
            db.commit()
        return Actor(username)

    return factory


@pytest.fixture
def world(make):
    teacher, other = make("teacher1", "teacher"), make("teacher2", "teacher")
    student, outsider = make("student1"), make("student2")
    course = teacher.post("/api/courses", json={"title": "ریاضی"}).json()
    chapter = teacher.post(f"/api/courses/{course['id']}/chapters", json={"title": "فصل ۱"}).json()
    topic = teacher.post(f"/api/chapters/{chapter['id']}/topics", json={"title": "تابع"}).json()
    for path in (f"courses/{course['id']}", f"chapters/{chapter['id']}", f"topics/{topic['id']}"):
        assert teacher.patch(f"/api/{path}", json={"status": "published"}).status_code == 200
    assert student.post("/api/courses/join", json={"code": course["invite_code"]}).status_code == 200

    class World:
        pass

    w = World()
    w.teacher, w.other, w.student, w.outsider = teacher, other, student, outsider
    w.course, w.chapter, w.topic = course, chapter, topic
    return w
