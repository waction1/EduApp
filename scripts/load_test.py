"""100 students take one quiz at the same time while several renders are queued.

Needs RATE_LIMIT_FACTOR>=20 (all virtual students share one IP).
usage: ADMIN_USERNAME=.. ADMIN_PASSWORD=.. SEED_PASSWORD=.. python scripts/load_test.py
"""
import asyncio
import os
import statistics
import time
import uuid

import httpx

API = os.environ.get("API_URL", "http://localhost:8080") + "/api"
STUDENTS = int(os.environ.get("STUDENTS", "100"))
RENDERS = int(os.environ.get("RENDERS", "6"))
PASSWORD = os.environ["SEED_PASSWORD"]
timings: dict[str, list[float]] = {}


async def call(client: httpx.AsyncClient, name: str, method: str, path: str, **kw):
    started = time.perf_counter()
    response = await client.request(method, path, **kw)
    timings.setdefault(name, []).append(time.perf_counter() - started)
    if response.status_code >= 300:
        raise RuntimeError(f"{name}: {response.status_code} {response.text[:200]}")
    return response.json()


async def session(path: str, body: dict) -> httpx.AsyncClient:
    client = httpx.AsyncClient(base_url=API, headers={"X-Client": "mobile"}, timeout=120,
                               limits=httpx.Limits(max_connections=2))
    data = await call(client, path, "POST", path, json=body)
    client.headers["Authorization"] = f"Bearer {data['access_token']}"
    return client


async def main() -> None:
    run = uuid.uuid4().hex[:6]
    teacher = await session("/auth/login", {"username": "teacher_demo", "password": PASSWORD})
    course = await call(teacher, "setup", "POST", "/courses", json={"title": f"load {run}"})
    chapter = await call(teacher, "setup", "POST", f"/courses/{course['id']}/chapters", json={"title": "c"})
    topic = await call(teacher, "setup", "POST", f"/chapters/{chapter['id']}/topics", json={"title": "t"})
    for path in (f"/courses/{course['id']}", f"/chapters/{chapter['id']}", f"/topics/{topic['id']}"):
        await call(teacher, "setup", "PATCH", path, json={"status": "published"})
    quiz = await call(teacher, "setup", "POST", f"/topics/{topic['id']}/quizzes", json={
        "title": "load", "status": "published", "shuffle": True,
        "questions": [{"type": "numeric", "text": f"{i}+1", "answer": i + 1} for i in range(10)]})

    gate = asyncio.Semaphore(20)  # account creation is deliberately slow (Argon2)

    async def enrol(i: int) -> httpx.AsyncClient:
        async with gate:
            student = await session("/auth/register", {"username": f"l{run}_{i}", "password": PASSWORD, "display_name": f"load {i}"})
            await call(student, "join", "POST", "/courses/join", json={"code": course["invite_code"]})
            return student

    students = await asyncio.gather(*(enrol(i) for i in range(STUDENTS)))

    async def renders() -> int:
        # three active jobs per teacher by default, scaled by RATE_LIMIT_FACTOR
        code = "from manim import *\nclass A(Scene):\n    def construct(self):\n        self.play(Create(Circle()))\n"
        jobs = [await call(teacher, "queue_render", "POST", f"/topics/{topic['id']}/jobs", json={"kind": "manim", "code": code})
                for _ in range(RENDERS)]
        while True:
            states = [(await call(teacher, "job_status", "GET", f"/jobs/{j['id']}"))["status"] for j in jobs]
            if all(s in ("succeeded", "failed") for s in states):
                return states.count("succeeded")
            await asyncio.sleep(1)

    async def exam(student: httpx.AsyncClient) -> float:
        attempt = await call(student, "start", "POST", f"/quizzes/{quiz['id']}/attempts")
        answers = {q["id"]: int(q["text"].split("+")[0]) + 1 for q in attempt["questions"]}
        for count in (3, 6, 10):
            await call(student, "autosave", "PUT", f"/attempts/{attempt['id']}/answers",
                       json={"answers": dict(list(answers.items())[:count])})
        return (await call(student, "submit", "POST", f"/attempts/{attempt['id']}/submit", json={"answers": {}}))["score"]

    started = time.perf_counter()
    render_task = asyncio.create_task(renders())
    scores = await asyncio.gather(*(exam(s) for s in students))
    exam_seconds = time.perf_counter() - started
    rendered = await render_task
    print(f"students={STUDENTS} correct_scores={scores.count(10)} exam_wall={exam_seconds:.1f}s")
    print(f"renders={rendered}/{RENDERS} total_wall={time.perf_counter() - started:.1f}s")
    for name in ("start", "autosave", "submit"):
        values = sorted(timings[name])
        print(f"{name:9s} p50={statistics.median(values) * 1000:.0f}ms p95={values[int(len(values) * 0.95) - 1] * 1000:.0f}ms")
    assert scores.count(10) == STUDENTS and rendered == RENDERS
    await call(teacher, "setup", "PATCH", f"/courses/{course['id']}", json={"status": "draft"})


asyncio.run(main())
