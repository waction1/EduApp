"""Ordered content of a section: lessons, assignments and labs. Quizzes always come after these."""
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import StringConstraints
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..access import NOT_FOUND, owned_topic
from ..cleanup import assignment_files, purge_orphans
from ..db import get_db
from ..deps import require
from ..models import Assignment, SectionItem, User
from ..schemas import Body, Font, Title
from .uploads import describe

router = APIRouter(tags=["items"])
LIMIT = 100


class ItemIn(Body):
    kind: Literal["lesson", "lab"]  # assignments are added through the assignment endpoint
    title: Title
    body: Annotated[str, StringConstraints(max_length=30_000)] = ""
    font: Font = "vazirmatn"


class ItemPatch(Body):
    title: Title | None = None
    body: Annotated[str, StringConstraints(max_length=30_000)] | None = None
    font: Font | None = None


class ItemOrder(Body):
    ids: list[str]


def append_item(db: Session, topic_id: str, **values) -> SectionItem:
    count, last = db.execute(select(func.count(), func.max(SectionItem.position))
                             .where(SectionItem.topic_id == topic_id)).one()
    if count >= LIMIT:
        raise HTTPException(409, "تعداد محتوای این بخش به سقف رسیده است")
    item = SectionItem(topic_id=topic_id, position=0 if last is None else last + 1, **values)
    db.add(item)
    db.flush()
    return item


def topic_items(db: Session, topic_id: str) -> list[SectionItem]:
    return list(db.scalars(select(SectionItem).where(SectionItem.topic_id == topic_id)
                           .order_by(SectionItem.position, SectionItem.created_at)))


def public_item(db: Session, item: SectionItem) -> dict:
    data = {"id": item.id, "kind": item.kind, "title": item.title, "body": item.body, "font": item.font,
            "video_job_id": item.video_job_id, "scene": item.scene, "scene_video_job_id": item.scene_video_job_id,
            "assignment": None}
    assignment = db.get(Assignment, item.assignment_id) if item.assignment_id else None
    if assignment:
        data |= {"title": assignment.title, "font": assignment.font, "assignment": {
            "id": assignment.id, "title": assignment.title, "due_at": assignment.due_at,
            "max_score": assignment.max_score, "body": assignment.body, "files": describe(db, assignment.file_ids)}}
    return data


def owned_item(db: Session, user: User, item_id: str) -> SectionItem:
    item = db.get(SectionItem, item_id)
    if not item:
        raise NOT_FOUND
    owned_topic(db, user, item.topic_id)
    return item


@router.post("/topics/{topic_id}/items", status_code=201)
def create(topic_id: str, data: ItemIn, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    topic = owned_topic(db, user, topic_id)
    item = append_item(db, topic.id, **data.model_dump())
    db.commit()
    return public_item(db, item)


@router.patch("/items/{item_id}")
def update(item_id: str, data: ItemPatch, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    item = owned_item(db, user, item_id)
    if item.kind == "assignment":
        raise HTTPException(400, "تکلیف را از صفحه‌ی خودش ویرایش کنید")
    for key, value in data.model_dump(exclude_none=True).items():
        setattr(item, key, value)
    db.commit()
    return public_item(db, item)


@router.delete("/items/{item_id}", status_code=204)
def delete(item_id: str, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    item = owned_item(db, user, item_id)
    files: set[str] = set()
    if item.assignment_id:
        files = assignment_files(db, [item.assignment_id])
        db.delete(db.get(Assignment, item.assignment_id))  # the item follows by cascade
    else:
        db.delete(item)
    db.commit()
    purge_orphans(db, files)


@router.put("/topics/{topic_id}/items/order")
def reorder(topic_id: str, data: ItemOrder, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    topic = owned_topic(db, user, topic_id)
    items = {i.id: i for i in topic_items(db, topic.id)}
    if sorted(data.ids) != sorted(items):
        raise HTTPException(400, "فهرست ترتیب با محتوای بخش همخوانی ندارد")
    for position, item_id in enumerate(data.ids):
        items[item_id].position = position
    db.commit()
    return {"ok": True}
