"""Sample data through the public API: a math video, a physics lab (+ video) and a chemistry lab.

docker compose run --rm -e API_URL=http://api:8000 -e SEED_PASSWORD -e ADMIN_USERNAME -e ADMIN_PASSWORD api python seed.py
"""
import os
import time

import httpx

from app.templates import MANIM, SCENE3D

API = os.environ.get("API_URL", "http://localhost:8080") + "/api"
PASSWORD = os.environ["SEED_PASSWORD"]


def client(username: str, password: str) -> httpx.Client:
    session = httpx.Client(base_url=API, headers={"X-Client": "mobile"}, timeout=30)
    response = session.post("/auth/login", json={"username": username, "password": password})
    if response.status_code == 401:
        response = session.post("/auth/register", json={"username": username, "password": password,
                                                        "display_name": {"teacher_demo": "معلم نمونه"}.get(username, "دانش‌آموز نمونه")})
    response.raise_for_status()
    session.headers["Authorization"] = f"Bearer {response.json()['access_token']}"
    return session


def ok(response: httpx.Response):
    response.raise_for_status()
    return response.json() if response.content else None


def wait(teacher: httpx.Client, job: dict) -> dict:
    for _ in range(600):
        job = ok(teacher.get(f"/jobs/{job['id']}"))
        if job["status"] in ("succeeded", "failed"):
            break
        time.sleep(1)
    if job["status"] != "succeeded":
        raise SystemExit(f"job {job['kind']} failed: {job['error']}")
    return job


def main() -> None:
    admin = client(os.environ["ADMIN_USERNAME"], os.environ["ADMIN_PASSWORD"])
    teacher = client("teacher_demo", PASSWORD)
    if ok(teacher.get("/auth/me"))["role"] == "student":
        ok(teacher.post("/auth/teacher-request", json={"note": "داده‌ی نمونه"}))
        request = next(r for r in ok(admin.get("/admin/teacher-requests")) if r["username"] == "teacher_demo")
        ok(admin.post(f"/admin/teacher-requests/{request['id']}", json={"approve": True}))
    if ok(teacher.get("/courses")):
        print("sample data already exists")
        return
    course = ok(teacher.post("/courses", json={"title": "علوم و ریاضی نمونه", "description": "ویدیوی ریاضی، آزمایش فیزیک و آزمایش شیمی"}))
    chapter = ok(teacher.post(f"/courses/{course['id']}/chapters", json={"title": "شروع"}))

    def section(title: str) -> str:
        topic_id = ok(teacher.post(f"/chapters/{chapter['id']}/topics", json={"title": title}))["id"]
        ok(teacher.patch(f"/topics/{topic_id}", json={"status": "published"}))
        return topic_id

    def item(topic_id: str, kind: str, title: str, body: str = "") -> str:
        data = {"kind": kind, "title": title, "body": body}
        return ok(teacher.post(f"/topics/{topic_id}/items", json=data))["id"]

    def run(topic_id: str, item_id: str, **body) -> dict:
        job = wait(teacher, ok(teacher.post(f"/topics/{topic_id}/jobs", json=body)))
        ok(teacher.post(f"/jobs/{job['id']}/publish", params={"item_id": item_id}))
        print("published", body["kind"])
        return job

    def homework(topic_id: str, title: str, body: str, font: str) -> None:
        ok(teacher.post(f"/topics/{topic_id}/assignments", json={"title": title, "body": body, "font": font}))

    def quiz(topic_id: str, title: str, text: str, answer: float, font: str) -> None:
        ok(teacher.post(f"/topics/{topic_id}/quizzes", json={
            "title": title, "status": "published", "font": font,
            "questions": [{"type": "numeric", "text": text, "answer": answer, "points": 2}]}))

    # Each section is an ordered sequence: lesson -> video/lab -> homework, and the quiz comes last.
    math = section("تابع درجه دوم")
    lesson = item(math, "lesson", "سهمی چیست؟", "تابع $y = x^{2}$ نموداری به شکل سهمی دارد.\nشیب خط مماس برابر $2x$ است.")
    run(math, lesson, kind="manim", code=MANIM[0]["code"], quality="final")
    homework(math, "تمرین سهمی", "ریشه‌های $x^{2}-5x+6=0$ را پیدا کنید.", "sahel")
    quiz(math, "آزمون سهمی", "شیب خط مماس بر $y=x^{2}$ در $x=3$ چند است؟", 6, "vazirmatn")

    physics = section("حرکت پرتابی")
    item(physics, "lesson", "برد پرتابه", "برد پرتابه برابر است با $$R=\\frac{v_{0}^{2}\\sin 2\\theta}{g}$$")
    lab = item(physics, "lab", "آزمایش فیزیک: پرتاب")
    compiled = run(physics, lab, kind="scene_compile", code=SCENE3D[0]["code"])
    run(physics, lab, kind="scene_video", source_job_id=compiled["id"])
    homework(physics, "گزارش آزمایش پرتاب", "در کدام زاویه برد بیشینه است؟ با رابطه‌ی $\\sin 2\\theta$ توضیح دهید.", "shabnam")
    quiz(physics, "آزمون پرتابه", "زاویه‌ی بیشترین برد چند درجه است؟", 45, "samim")

    chemistry = section("ساخت مولکول آب")
    item(chemistry, "lesson", "پیوندها", "فرمول آب $\\ce{H2O}$ است. واکنش تشکیل آن:\n$$\\ce{2H2 + O2 -> 2H2O}$$")
    lab = item(chemistry, "lab", "آزمایش شیمی: مولکول بساز")
    run(chemistry, lab, kind="scene_compile", code=next(t for t in SCENE3D if t["id"] == "builder")["code"])
    homework(chemistry, "موازنه‌ی واکنش", "واکنش $\\ce{CH4 + O2 -> CO2 + H2O}$ را موازنه کنید.", "naskh")
    ok(teacher.patch(f"/chapters/{chapter['id']}", json={"status": "published"}))
    ok(teacher.patch(f"/courses/{course['id']}", json={"status": "published"}))
    student = client("student_demo", PASSWORD)
    ok(student.post("/courses/join", json={"code": course["invite_code"]}))
    print("done. users: teacher_demo / student_demo, invite code:", course["invite_code"])


if __name__ == "__main__":
    main()
