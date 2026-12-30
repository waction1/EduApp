import secrets

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import audit, require
from ..models import AuditLog, RefreshToken, TeacherRequest, User, now
from ..schemas import Decision, UserPatch
from ..security import hash_password

router = APIRouter(prefix="/admin", tags=["admin"])
admin_only = require("admin")


@router.get("/teacher-requests")
def requests(_: User = Depends(admin_only), db: Session = Depends(get_db)):
    rows = db.execute(select(TeacherRequest, User).join(User, User.id == TeacherRequest.user_id)
                      .where(TeacherRequest.status == "pending").order_by(TeacherRequest.created_at))
    return [{"id": r.id, "note": r.note, "created_at": r.created_at, "username": u.username,
             "display_name": u.display_name} for r, u in rows]


@router.post("/teacher-requests/{request_id}")
def decide(request_id: str, data: Decision, request: Request, admin: User = Depends(admin_only),
           db: Session = Depends(get_db)):
    row = db.get(TeacherRequest, request_id, with_for_update=True)
    if not row or row.status != "pending":
        raise HTTPException(404, "درخواست پیدا نشد")
    row.status = "approved" if data.approve else "rejected"
    row.decided_by = admin.id
    if data.approve:
        db.execute(update(User).where(User.id == row.user_id, User.role == "student").values(role="teacher"))
    audit(db, request, admin.id, f"teacher_{row.status}", row.user_id)
    db.commit()
    return {"status": row.status}


@router.get("/users")
def users(q: str = Query("", max_length=60), _: User = Depends(admin_only), db: Session = Depends(get_db)):
    query = select(User).order_by(User.created_at.desc()).limit(100)
    if q:
        query = query.where(User.username.contains(q.lower(), autoescape=True)
                            | User.display_name.contains(q, autoescape=True))
    return [{"id": u.id, "username": u.username, "display_name": u.display_name, "role": u.role,
             "is_active": u.is_active, "created_at": u.created_at} for u in db.scalars(query)]


@router.patch("/users/{user_id}")
def patch_user(user_id: str, data: UserPatch, request: Request, admin: User = Depends(admin_only),
               db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "کاربر پیدا نشد")
    if user.id == admin.id:
        raise HTTPException(409, "نمی‌توانید حساب خودتان را غیرفعال کنید")
    user.is_active = data.is_active
    if not data.is_active:
        db.execute(update(RefreshToken).where(RefreshToken.user_id == user.id).values(revoked_at=now()))
    audit(db, request, admin.id, "user_enabled" if data.is_active else "user_disabled", user.id)
    db.commit()
    return {"is_active": user.is_active}


@router.post("/users/{user_id}/reset-password")
def reset_password(user_id: str, request: Request, admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Account recovery without collecting e-mail or phone: a one-off password shown once to the admin."""
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "کاربر پیدا نشد")
    if user.role == "admin":
        raise HTTPException(409, "رمز مدیر از این مسیر بازنشانی نمی‌شود")
    password = secrets.token_urlsafe(12)
    user.password_hash = hash_password(password)
    db.execute(update(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
               .values(revoked_at=now()))
    audit(db, request, admin.id, "password_reset", user.id)
    db.commit()
    return {"password": password}


@router.get("/audit")
def audit_log(_: User = Depends(admin_only), db: Session = Depends(get_db)):
    rows = db.execute(select(AuditLog, User.username).outerjoin(User, User.id == AuditLog.actor_id)
                      .order_by(AuditLog.created_at.desc()).limit(200))
    return [{"id": a.id, "action": a.action, "target": a.target, "ip": a.ip, "actor": name,
             "created_at": a.created_at} for a, name in rows]
