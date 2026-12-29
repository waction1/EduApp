import io
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Response, UploadFile
from PIL import Image
from sqlalchemy import String, cast, select
from sqlalchemy.orm import Session

from ..access import NOT_FOUND, visible_topic
from ..config import settings
from ..db import get_db
from ..deps import current_user, rate_limit
from ..infra import put_object, storage
from ..models import Assignment, Message, Submission, Thread, Upload, User, new_id
from ..security import check_file, sign_file

router = APIRouter(prefix="/uploads", tags=["uploads"])
MAX_SIZE = 5 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 30_000_000
IMAGE_FORMATS = {"PNG": ("image/png", "png"), "JPEG": ("image/jpeg", "jpg"), "WEBP": ("image/webp", "webp")}


def inspect(data: bytes) -> tuple[bytes, str, str]:
    """Content decides the type (never the client's name). Images are re-encoded, which drops EXIF/GPS."""
    if data.startswith(b"%PDF-"):
        return data, "application/pdf", "pdf"
    if data.startswith((b"\x89PNG", b"\xff\xd8\xff", b"RIFF")):
        try:
            with Image.open(io.BytesIO(data)) as image:
                kind = image.format or ""
                mime, extension = IMAGE_FORMATS[kind]
                clean = io.BytesIO()
                image.convert("RGB" if kind == "JPEG" else "RGBA").save(clean, kind)
            return clean.getvalue(), mime, extension
        except Exception:
            raise HTTPException(415, "تصویر خراب یا نامعتبر است") from None
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(415, "فقط تصویر، PDF یا متن ساده پذیرفته می‌شود") from None
    if "\x00" in text or text.lstrip().startswith("<"):
        raise HTTPException(415, "فقط تصویر، PDF یا متن ساده پذیرفته می‌شود")
    return data, "text/plain", "txt"


@router.post("", status_code=201)
def upload(file: UploadFile, user: User = Depends(current_user), db: Session = Depends(get_db)):
    rate_limit(f"upload:{user.id}", 30, 600)
    data = file.file.read(MAX_SIZE + 1)
    if not data or len(data) > MAX_SIZE:
        raise HTTPException(413, "حجم فایل باید بین ۱ بایت و ۵ مگابایت باشد")
    data, mime, extension = inspect(data)
    stem = (file.filename or "file").rsplit("/", 1)[-1].rsplit(".", 1)[0]
    name = "".join(c for c in stem if c.isprintable() and c not in '"\\')[:80] or "file"
    row = Upload(id=new_id(), owner_id=user.id, name=f"{name}.{extension}", mime=mime, size=len(data), key="")
    row.key = f"uploads/{row.id}"
    put_object(row.key, data, mime)
    db.add(row)
    db.commit()
    return public_upload(row)


def public_upload(row: Upload) -> dict:
    return {"id": row.id, "name": row.name, "mime": row.mime, "size": row.size}


def describe(db: Session, ids: list[str]) -> list[dict]:
    rows = {u.id: u for u in db.scalars(select(Upload).where(Upload.id.in_(ids)))} if ids else {}
    return [public_upload(rows[i]) for i in ids if i in rows]


def own_uploads(db: Session, user: User, ids: list[str]) -> list[str]:
    """Only files uploaded by the caller may be attached (prevents attaching someone else's id)."""
    found = list(db.scalars(select(Upload.id).where(Upload.id.in_(ids), Upload.owner_id == user.id))) if ids else []
    if len(found) != len(set(ids)):
        raise HTTPException(400, "پیوست نامعتبر است")
    return ids


def can_read(db: Session, user: User, row: Upload) -> bool:
    if row.owner_id == user.id:
        return True
    needle = f'%"{row.id}"%'
    for assignment in db.scalars(select(Assignment).where(cast(Assignment.file_ids, String).like(needle))):
        try:
            visible_topic(db, user, assignment.topic_id)
            return True
        except HTTPException:
            pass
    for submission in db.scalars(select(Submission).where(cast(Submission.file_ids, String).like(needle))):
        assignment = db.get(Assignment, submission.assignment_id)
        try:
            if assignment and visible_topic(db, user, assignment.topic_id)[2]:
                return True
        except HTTPException:
            pass
    return db.scalar(select(Message.id).join(Thread, Thread.id == Message.thread_id).where(
        Message.file_id == row.id, (Thread.student_id == user.id) | (Thread.teacher_id == user.id)).limit(1)) is not None


@router.get("/{upload_id}/link")
def link(upload_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(Upload, upload_id)
    if not row or not can_read(db, user, row):
        raise NOT_FOUND
    expires, signature = sign_file(row.id, 300)
    return {"url": f"/api/uploads/{row.id}/raw?exp={expires}&sig={signature}"}


@router.get("/{upload_id}/raw")
def raw(upload_id: str, exp: int = Query(), sig: str = Query(max_length=64), db: Session = Depends(get_db)):
    if not check_file(upload_id, exp, sig):
        raise HTTPException(403, "لینک منقضی یا نامعتبر است")
    row = db.get(Upload, upload_id)
    if not row:
        raise NOT_FOUND
    obj = storage().get_object(settings.minio_bucket, row.key)
    try:
        data = obj.read()
    finally:
        obj.close()
        obj.release_conn()
    disposition = "inline" if row.mime.startswith("image/") else "attachment"
    return Response(data, media_type=row.mime, headers={
        "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(row.name)}",
        "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'"})
