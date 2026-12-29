"""Celery worker: talks to the isolated runner / renderer over an internal network."""
import logging
import re

import httpx
from celery import Celery
from pydantic import ValidationError

from .config import settings
from .db import SessionLocal
from .infra import publish, put_video
from .models import Job, now
from .scene_schema import SceneDoc

log = logging.getLogger("danesh.worker")
celery_app = Celery("danesh", broker=settings.redis_url)
celery_app.conf.update(task_acks_late=True, worker_prefetch_multiplier=1, task_ignore_result=True,
                       task_time_limit=660, broker_connection_retry_on_startup=True)


class JobFailed(Exception):
    pass


def enqueue(job_id: str) -> None:
    run_job.delay(job_id)


def friendly_error(status: str, output: str) -> str:
    if status == "timeout":
        return "زمان اجرا تمام شد. حلقه‌ی بی‌پایان را بررسی کنید یا انیمیشن را کوتاه‌تر کنید."
    if status == "memory":
        return "حافظه‌ی مجاز تمام شد. تعداد یا اندازه‌ی اشیا را کم کنید."
    if status == "output":
        return "حجم خروجی بیش از حد مجاز است."
    clean = re.sub(r"\x1b\[[0-9;]*m", "", output)
    lines = [line.strip(" │╭╰─╮╯") for line in clean.splitlines()]
    errors = [line for line in lines if re.match(r"^[A-Za-z_.]*(Error|Exception|Interrupt)\b", line)]
    detail = errors[-1] if errors else next((line for line in reversed(lines) if line), "خطای ناشناخته")
    numbers = re.findall(r"scene\.py[\"']?(?:, line |:)(\d+)", clean)
    hints = {"SyntaxError": "خطای نگارشی در کد", "NameError": "نام تعریف‌نشده", "ModuleNotFoundError": "کتابخانه در دسترس نیست",
             "PermissionError": "دسترسی مجاز نیست", "OSError": "دسترسی به فایل یا شبکه مجاز نیست",
             "SceneError": "مشکل صحنه", "ValueError": "مقدار نامعتبر", "TypeError": "نوع نادرست"}
    hint = next((v for k, v in hints.items() if detail.startswith(k)), "اجرای کد ناموفق بود")
    where = f" (خط {numbers[-1]})" if numbers else ""
    return f"{hint}{where}\n{detail[:600]}"


def call_runner(mode: str, code: str, quality: str) -> bytes:
    response = httpx.post(f"{settings.runner_url}/run", headers={"X-Runner-Token": settings.runner_token},
                          json={"mode": mode, "code": code, "quality": quality}, timeout=600)
    response.raise_for_status()
    status = response.headers.get("x-sandbox-status", "error")
    if status != "ok":
        raise JobFailed(friendly_error(status, response.text))
    return response.content


def call_renderer(scene: dict) -> bytes:
    response = httpx.post(f"{settings.renderer_url}/render", headers={"X-Renderer-Token": settings.renderer_token},
                          json=scene, timeout=600)
    if response.status_code != 200:
        raise JobFailed("رندر ویدیوی سه‌بعدی ناموفق بود")
    return response.content


def parse_scene(data: bytes) -> dict:
    try:
        return SceneDoc.model_validate_json(data).model_dump()
    except ValidationError as error:
        first = error.errors()[0]
        place = ".".join(str(p) for p in first["loc"])
        raise JobFailed(f"صحنه با schema سازگار نیست: {place} {first['msg']}"[:600]) from None


def execute(job: Job) -> None:
    if job.kind == "scene_compile":
        job.result = parse_scene(call_runner("scene3d", job.code, "preview"))
        return
    if job.kind == "manim":
        data = call_runner("manim", job.code, job.quality)
    else:
        scene = SceneDoc.model_validate(job.scene_input).model_dump()  # revalidate before rendering
        data = call_renderer(scene)
    if data[4:8] != b"ftyp":
        raise JobFailed("خروجی یک ویدیوی MP4 معتبر نیست")
    job.output_key = f"jobs/{job.id}.mp4"
    put_video(job.output_key, data)


@celery_app.task(name="danesh.run_job")
def run_job(job_id: str) -> None:
    with SessionLocal() as db:
        job = db.get(Job, job_id)
        if not job or job.status in ("succeeded", "failed"):
            return
        job.status = "rendering"
        db.commit()
        publish(job.owner_id, {"type": "job", "id": job.id, "status": job.status})
        try:
            execute(job)
            job.status = "succeeded"
        except JobFailed as error:
            job.status, job.error = "failed", str(error)
        except Exception as error:  # never log teacher code
            log.error("job %s failed: %s", job.id, type(error).__name__)
            job.status, job.error = "failed", "سرویس رندر در دسترس نیست؛ دوباره تلاش کنید"
        job.finished_at = now()
        db.commit()
        publish(job.owner_id, {"type": "job", "id": job.id, "status": job.status})
