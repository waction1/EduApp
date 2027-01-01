import re

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..access import NOT_FOUND, owned_topic, visible_topic
from ..config import settings
from ..db import get_db
from ..deps import audit, current_user, rate_limit, require
from ..infra import storage
from ..models import Job, SectionItem, Topic, User
from ..schemas import JobIn
from ..security import check_file, sign_file
from ..tasks import enqueue
from ..templates import MANIM, SCENE3D
from .items import append_item, topic_items

router = APIRouter(tags=["jobs"])
MAX_ACTIVE = 3


def public_job(job: Job) -> dict:
    return {"id": job.id, "topic_id": job.topic_id, "kind": job.kind, "quality": job.quality, "status": job.status,
            "error": job.error, "code": job.code, "scene": job.result, "has_output": bool(job.output_key),
            "created_at": job.created_at}


@router.get("/templates")
def templates(_: User = Depends(require("teacher"))):
    return {"manim": MANIM, "scene3d": SCENE3D}


@router.post("/topics/{topic_id}/jobs", status_code=202)
def create_job(topic_id: str, data: JobIn, request: Request, user: User = Depends(require("teacher")),
               db: Session = Depends(get_db)):
    topic = owned_topic(db, user, topic_id)
    rate_limit(f"render:{user.id}", 40, 600)
    active = db.scalar(select(func.count()).select_from(Job).where(
        Job.owner_id == user.id, Job.status.in_(["queued", "rendering"])))
    if (active or 0) >= MAX_ACTIVE * settings.rate_limit_factor:
        raise HTTPException(429, "تا پایان کارهای در صف صبر کنید")
    job = Job(owner_id=user.id, topic_id=topic.id, kind=data.kind, quality=data.quality, code=data.code)
    if data.kind == "scene_video":
        source = db.get(Job, data.source_job_id) if data.source_job_id else None
        if not source or source.owner_id != user.id or source.topic_id != topic.id \
                or source.kind != "scene_compile" or source.status != "succeeded":
            raise HTTPException(400, "ابتدا صحنه را با موفقیت بسازید")
        job.scene_input, job.code, job.quality = source.result, "", "final"
    elif not data.code.strip():
        raise HTTPException(400, "کد خالی است")
    elif data.kind == "scene_compile":
        job.quality = "preview"
    db.add(job)
    db.flush()
    audit(db, request, user.id, f"job_{data.kind}", job.id)
    db.commit()
    try:
        enqueue(job.id)
    except Exception:
        job.status, job.error = "failed", "صف رندر در دسترس نیست"
        db.commit()
    return public_job(job)


@router.get("/topics/{topic_id}/jobs")
def list_jobs(topic_id: str, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    topic = owned_topic(db, user, topic_id)
    rows = db.scalars(select(Job).where(Job.topic_id == topic.id).order_by(Job.created_at.desc()).limit(30))
    return [public_job(j) for j in rows]


def owned_job(db: Session, user: User, job_id: str) -> Job:
    job = db.get(Job, job_id)
    if not job or job.owner_id != user.id:
        raise NOT_FOUND
    return job


@router.get("/jobs/{job_id}")
def get_job(job_id: str, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    return public_job(owned_job(db, user, job_id))


def target_item(db: Session, topic: Topic, kind: str, item_id: str | None, match=None) -> SectionItem:
    """The lesson or lab of this section that receives a published output (created when missing)."""
    items = [i for i in topic_items(db, topic.id) if i.kind == kind]
    if item_id:
        chosen = next((i for i in items if i.id == item_id), None)
        if not chosen:
            raise NOT_FOUND
        return chosen
    found = next((i for i in items if match is None or match(i)), None)
    return found or append_item(db, topic.id, kind=kind, title="درسنامه" if kind == "lesson" else "آزمایشگاه")


@router.post("/jobs/{job_id}/publish")
def publish(job_id: str, request: Request, item_id: str | None = Query(default=None, max_length=32),
            user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    job = owned_job(db, user, job_id)
    topic = owned_topic(db, user, job.topic_id)
    if job.status != "succeeded":
        raise HTTPException(409, "فقط خروجی موفق قابل انتشار است")
    if job.kind == "manim":
        if job.quality != "final":
            raise HTTPException(409, "برای انتشار، رندر نهایی بگیرید")
        target_item(db, topic, "lesson", item_id).video_job_id = job.id
    elif job.kind == "scene_compile":
        item = target_item(db, topic, "lab", item_id)
        if item.scene != job.result:
            item.scene_video_job_id = None  # an older video would no longer match the lab
        item.scene = job.result
    else:
        item = target_item(db, topic, "lab", item_id, lambda i: i.scene == job.scene_input)
        if item.scene != job.scene_input:
            raise HTTPException(409, "این ویدیو با آزمایشگاه منتشرشده همخوان نیست؛ ابتدا همان صحنه را منتشر کنید")
        item.scene_video_job_id = job.id
    audit(db, request, user.id, "job_published", job.id)
    db.commit()
    return {"ok": True}


@router.get("/jobs/{job_id}/link")
def link(job_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if not job or not job.output_key:
        raise NOT_FOUND
    if job.owner_id != user.id:
        visible_topic(db, user, job.topic_id)
        published = {key for i in topic_items(db, job.topic_id) for key in (i.video_job_id, i.scene_video_job_id)}
        if job.id not in published:
            raise NOT_FOUND
    expires, signature = sign_file(job.id)
    return {"url": f"/api/files/{job.id}?exp={expires}&sig={signature}"}


@router.get("/files/{job_id}")
def download(job_id: str, request: Request, exp: int = Query(), sig: str = Query(max_length=64),
             db: Session = Depends(get_db)):
    if not check_file(job_id, exp, sig):
        raise HTTPException(403, "لینک منقضی یا نامعتبر است")
    job = db.get(Job, job_id)
    if not job or not job.output_key:
        raise NOT_FOUND
    client = storage()
    size = client.stat_object(settings.minio_bucket, job.output_key).size or 0
    start, end, status = 0, size - 1, 200
    match = re.fullmatch(r"bytes=(\d*)-(\d*)", request.headers.get("range", ""))
    if match and (match[1] or match[2]):
        if match[1]:
            start = int(match[1])
            end = min(int(match[2]), size - 1) if match[2] else size - 1
        else:
            start = max(size - int(match[2]), 0)
        if start > end:
            return Response(status_code=416, headers={"Content-Range": f"bytes */{size}"})
        status = 206
    headers = {"Accept-Ranges": "bytes", "Content-Length": str(end - start + 1),
               "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=600"}
    if status == 206:
        headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    obj = client.get_object(settings.minio_bucket, job.output_key, offset=start, length=end - start + 1)

    def body():
        try:
            yield from obj.stream(1 << 16)
        finally:
            obj.close()
            obj.release_conn()

    return StreamingResponse(body(), status_code=status, media_type="video/mp4", headers=headers)
