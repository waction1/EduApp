import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..cleanup import purge_orphans, topic_files
from ..db import get_db
from ..deps import audit, client_ip, current_user, rate_limit, require
from ..infra import delete_objects
from ..models import Chapter, Course, Job, RefreshToken, Topic, Upload, TeacherRequest, User, new_id, now
from ..schemas import ChangePassword, DeleteAccount, Login, Refresh, Register, TeacherRequestIn
from ..security import DUMMY_HASH, access_token, digest, hash_password, new_refresh, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


def public_user(user: User) -> dict[str, str]:
    return {"id": user.id, "username": user.username, "display_name": user.display_name, "role": user.role}


def is_mobile(request: Request) -> bool:
    return request.headers.get("x-client") == "mobile"


def start_session(db: Session, request: Request, response: Response, user: User, family: str | None = None) -> dict:
    family = family or new_id()
    refresh, refresh_hash = new_refresh()
    db.add(RefreshToken(user_id=user.id, family_id=family, token_hash=refresh_hash,
                        expires_at=now() + timedelta(days=settings.refresh_days)))
    db.commit()
    access = access_token(user.id, family)
    result: dict = {"user": public_user(user)}
    if is_mobile(request):
        result.update(access_token=access, refresh_token=refresh)
        return result
    common = {"secure": settings.cookie_secure, "samesite": "strict"}
    max_age = settings.refresh_days * 86400
    response.set_cookie("access", access, httponly=True, max_age=settings.access_minutes * 60, path="/api", **common)
    response.set_cookie("refresh", refresh, httponly=True, max_age=max_age, path="/api/auth", **common)
    response.set_cookie("csrf", secrets.token_urlsafe(24), httponly=False, max_age=max_age, path="/", **common)
    return result


def clear_cookies(response: Response) -> None:
    response.delete_cookie("access", path="/api")
    response.delete_cookie("refresh", path="/api/auth")
    response.delete_cookie("csrf", path="/")


@router.post("/register", status_code=201)
def register(data: Register, request: Request, response: Response, db: Session = Depends(get_db)):
    rate_limit(f"register:{client_ip(request)}", 20, 3600)
    user = User(username=data.username, display_name=data.display_name,
                password_hash=hash_password(data.password), role="student")
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "این نام کاربری قبلاً ثبت شده است") from None
    audit(db, request, user.id, "register", user.id)
    return start_session(db, request, response, user)


@router.post("/login")
def login(data: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    rate_limit(f"login-ip:{client_ip(request)}", 60, 300)
    # the tight limit is per source, so a stranger cannot lock a student out; the wide one caps distributed guessing
    rate_limit(f"login-user:{data.username}:{client_ip(request)}", 8, 300)
    rate_limit(f"login-account:{data.username}", 100, 900)
    user = db.scalar(select(User).where(User.username == data.username))
    valid = verify_password(user.password_hash if user else DUMMY_HASH, data.password)
    if not user or not valid or not user.is_active:
        audit(db, request, user.id if user else None, "login_failed")
        db.commit()
        raise HTTPException(401, "نام کاربری یا رمز عبور نادرست است")
    audit(db, request, user.id, "login")
    return start_session(db, request, response, user)


def refresh_value(request: Request, data: Refresh) -> str:
    if is_mobile(request):
        return data.refresh_token or ""
    return request.cookies.get("refresh", "")


def revoke_family(db: Session, family: str) -> None:
    db.execute(update(RefreshToken).where(RefreshToken.family_id == family, RefreshToken.revoked_at.is_(None))
               .values(revoked_at=now()))


@router.post("/refresh")
def refresh(data: Refresh, request: Request, response: Response, db: Session = Depends(get_db)):
    token = refresh_value(request, data)
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == digest(token)).with_for_update())
    if not row or row.revoked_at or row.expires_at < now():
        raise HTTPException(401, "نشست منقضی شده است")
    if row.used_at:  # rotation reuse: assume theft and kill the whole family
        revoke_family(db, row.family_id)
        audit(db, request, row.user_id, "refresh_reuse")
        db.commit()
        raise HTTPException(401, "نشست باطل شد")
    user = db.get(User, row.user_id)
    if not user or not user.is_active:
        raise HTTPException(401, "حساب غیرفعال است")
    row.used_at = now()
    return start_session(db, request, response, user, row.family_id)


@router.post("/logout", status_code=204)
def logout(data: Refresh, request: Request, response: Response, db: Session = Depends(get_db)):
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == digest(refresh_value(request, data))))
    if row:
        revoke_family(db, row.family_id)
        db.commit()
    clear_cookies(response)


@router.get("/me")
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    status = db.scalar(select(TeacherRequest.status).where(TeacherRequest.user_id == user.id)
                       .order_by(TeacherRequest.created_at.desc()).limit(1))
    return {**public_user(user), "teacher_request": status}


@router.post("/teacher-request", status_code=201)
def teacher_request(data: TeacherRequestIn, request: Request, user: User = Depends(require("student")),
                    db: Session = Depends(get_db)):
    pending = db.scalar(select(TeacherRequest.id).where(
        TeacherRequest.user_id == user.id, TeacherRequest.status == "pending"))
    if pending:
        raise HTTPException(409, "درخواست شما در انتظار بررسی است")
    db.add(TeacherRequest(user_id=user.id, note=data.note))
    audit(db, request, user.id, "teacher_request")
    db.commit()
    return {"status": "pending"}


@router.delete("/me", status_code=204)
def delete_me(data: DeleteAccount, request: Request, response: Response, user: User = Depends(current_user),
              db: Session = Depends(get_db)):
    rate_limit(f"delete:{user.id}", 5, 3600)
    if not verify_password(user.password_hash, data.password):
        raise HTTPException(400, "رمز عبور نادرست است")
    if user.role == "admin" and db.scalar(select(func.count()).select_from(User).where(User.role == "admin")) == 1:
        raise HTTPException(409, "تنها مدیر سامانه را نمی‌توان حذف کرد")
    keys = list(db.scalars(select(Job.output_key).where(Job.owner_id == user.id, Job.output_key.is_not(None))))
    keys += list(db.scalars(select(Upload.key).where(Upload.owner_id == user.id)))
    topic_ids = list(db.scalars(select(Topic.id).join(Chapter, Chapter.id == Topic.chapter_id)
                                .join(Course, Course.id == Chapter.course_id).where(Course.teacher_id == user.id)))
    files = topic_files(db, topic_ids)  # includes what students attached inside this teacher's courses
    for course in db.scalars(select(Course).where(Course.teacher_id == user.id)):
        db.delete(course)
    audit(db, request, None, "account_deleted")
    db.delete(user)
    db.commit()
    delete_objects(keys)
    purge_orphans(db, files)
    clear_cookies(response)


@router.post("/password")
def change_password(data: ChangePassword, request: Request, response: Response,
                    user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Signs out every other device and starts a fresh session for this one."""
    rate_limit(f"password:{user.id}", 5, 900)
    if not verify_password(user.password_hash, data.current_password):
        raise HTTPException(400, "رمز فعلی نادرست است")
    user.password_hash = hash_password(data.new_password)
    db.execute(update(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
               .values(revoked_at=now()))
    audit(db, request, user.id, "password_changed", user.id)
    return start_session(db, request, response, user)
