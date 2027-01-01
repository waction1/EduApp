import secrets

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..access import owned_chapter, owned_course, owned_topic, visible_course, visible_topic
from ..cleanup import purge_orphans, topic_files
from ..db import get_db
from ..deps import audit, current_user, rate_limit, require
from ..infra import delete_objects
from ..models import Chapter, Course, Enrollment, Job, Progress, SectionItem, Topic, User
from .items import public_item, topic_items
from ..schemas import CourseIn, CoursePatch, Join, NodePatch, Order, TitleIn

router = APIRouter(tags=["courses"])
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def published_topics(db: Session, course_id: str) -> list[str]:
    return list(db.scalars(select(Topic.id).join(Chapter, Chapter.id == Topic.chapter_id).where(
        Chapter.course_id == course_id, Chapter.status == "published", Topic.status == "published")))


def percent(db: Session, course_id: str, student_id: str, topic_ids: list[str] | None = None) -> int:
    ids = published_topics(db, course_id) if topic_ids is None else topic_ids
    if not ids:
        return 0
    done = db.scalar(select(func.count()).select_from(Progress).where(
        Progress.student_id == student_id, Progress.topic_id.in_(ids))) or 0
    return round(done * 100 / len(ids))


def summary(db: Session, course: Course, user: User) -> dict:
    owner = course.teacher_id == user.id
    data = {"id": course.id, "title": course.title, "description": course.description, "status": course.status,
            "owner": owner}
    if owner:
        data["invite_code"] = course.invite_code
    else:
        data["progress"] = percent(db, course.id, user.id)
    return data


@router.get("/courses")
def list_courses(user: User = Depends(require("teacher", "student")), db: Session = Depends(get_db)):
    query = select(Course).order_by(Course.created_at.desc())
    if user.role == "teacher":
        query = query.where(Course.teacher_id == user.id)
    else:
        query = query.join(Enrollment, Enrollment.course_id == Course.id).where(
            Enrollment.student_id == user.id, Course.status == "published")
    return [summary(db, c, user) for c in db.scalars(query)]


@router.post("/courses", status_code=201)
def create_course(data: CourseIn, request: Request, user: User = Depends(require("teacher")),
                  db: Session = Depends(get_db)):
    code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))
    course = Course(teacher_id=user.id, title=data.title, description=data.description, invite_code=code)
    db.add(course)
    db.flush()
    audit(db, request, user.id, "course_created", course.id)
    db.commit()
    return summary(db, course, user)


@router.post("/courses/join")
def join(data: Join, user: User = Depends(require("student")), db: Session = Depends(get_db)):
    rate_limit(f"join:{user.id}", 10, 600)
    course = db.scalar(select(Course).where(Course.invite_code == data.code, Course.status == "published"))
    if not course:
        raise HTTPException(404, "کد دعوت معتبر نیست یا درس هنوز منتشر نشده است")
    db.get(User, user.id, with_for_update=True)  # a double click must not insert twice
    exists = db.scalar(select(Enrollment.id).where(
        Enrollment.course_id == course.id, Enrollment.student_id == user.id))
    if not exists:
        db.add(Enrollment(course_id=course.id, student_id=user.id))
        db.commit()
    return summary(db, course, user)


@router.get("/courses/{course_id}")
def get_course(course_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    course, owner = visible_course(db, user, course_id)
    done = set() if owner else set(db.scalars(select(Progress.topic_id).where(Progress.student_id == user.id)))
    chapters = []
    for chapter in db.scalars(select(Chapter).where(Chapter.course_id == course.id)
                              .order_by(Chapter.position, Chapter.created_at)):
        if not owner and chapter.status != "published":
            continue
        topics = list(db.scalars(select(Topic).where(Topic.chapter_id == chapter.id)
                                 .order_by(Topic.position, Topic.created_at)))
        contents = list(db.scalars(select(SectionItem).where(SectionItem.topic_id.in_([t.id for t in topics]))))
        chapters.append({"id": chapter.id, "title": chapter.title, "status": chapter.status, "topics": [
            {"id": t.id, "title": t.title, "status": t.status, "done": t.id in done,
             "has_video": any(i.video_job_id for i in contents if i.topic_id == t.id),
             "has_scene": any(i.scene for i in contents if i.topic_id == t.id),
             "item_count": sum(i.topic_id == t.id for i in contents)}
            for t in topics if owner or t.status == "published"]})
    return {**summary(db, course, user), "chapters": chapters}


@router.patch("/courses/{course_id}")
def patch_course(course_id: str, data: CoursePatch, request: Request, user: User = Depends(require("teacher")),
                 db: Session = Depends(get_db)):
    course = owned_course(db, user, course_id)
    for key, value in data.model_dump(exclude_none=True).items():
        setattr(course, key, value)
    audit(db, request, user.id, "course_updated", course.id)
    db.commit()
    return summary(db, course, user)


def output_keys(db: Session, topic_ids: list[str]) -> list[str]:
    return list(db.scalars(select(Job.output_key).where(Job.topic_id.in_(topic_ids), Job.output_key.is_not(None))))


@router.delete("/courses/{course_id}", status_code=204)
def delete_course(course_id: str, request: Request, user: User = Depends(require("teacher")),
                  db: Session = Depends(get_db)):
    course = owned_course(db, user, course_id)
    ids = list(db.scalars(select(Topic.id).join(Chapter, Chapter.id == Topic.chapter_id)
                          .where(Chapter.course_id == course.id)))
    keys = output_keys(db, ids)
    files = topic_files(db, ids)
    audit(db, request, user.id, "course_deleted", course.id)
    db.delete(course)
    db.commit()
    delete_objects(keys)
    purge_orphans(db, files)


@router.get("/courses/{course_id}/students")
def students(course_id: str, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    course = owned_course(db, user, course_id)
    ids = published_topics(db, course.id)
    rows = db.scalars(select(User).join(Enrollment, Enrollment.student_id == User.id)
                      .where(Enrollment.course_id == course.id).order_by(User.display_name))
    return [{"id": s.id, "display_name": s.display_name, "progress": percent(db, course.id, s.id, ids)} for s in rows]


@router.post("/courses/{course_id}/chapters", status_code=201)
def create_chapter(course_id: str, data: TitleIn, user: User = Depends(require("teacher")),
                   db: Session = Depends(get_db)):
    course = owned_course(db, user, course_id)
    last = db.scalar(select(func.max(Chapter.position)).where(Chapter.course_id == course.id))
    position = 0 if last is None else last + 1  # a count would collide after deletions
    chapter = Chapter(course_id=course.id, title=data.title, position=position)
    db.add(chapter)
    db.commit()
    return {"id": chapter.id}


@router.patch("/chapters/{chapter_id}")
def patch_chapter(chapter_id: str, data: NodePatch, user: User = Depends(require("teacher")),
                  db: Session = Depends(get_db)):
    chapter = owned_chapter(db, user, chapter_id)
    for key, value in data.model_dump(exclude_none=True).items():
        setattr(chapter, key, value)
    db.commit()
    return {"id": chapter.id}


@router.delete("/chapters/{chapter_id}", status_code=204)
def delete_chapter(chapter_id: str, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    chapter = owned_chapter(db, user, chapter_id)
    ids = list(db.scalars(select(Topic.id).where(Topic.chapter_id == chapter.id)))
    keys, files = output_keys(db, ids), topic_files(db, ids)
    db.delete(chapter)
    db.commit()
    delete_objects(keys)
    purge_orphans(db, files)


@router.post("/chapters/{chapter_id}/topics", status_code=201)
def create_topic(chapter_id: str, data: TitleIn, user: User = Depends(require("teacher")),
                 db: Session = Depends(get_db)):
    chapter = owned_chapter(db, user, chapter_id)
    last = db.scalar(select(func.max(Topic.position)).where(Topic.chapter_id == chapter.id))
    position = 0 if last is None else last + 1
    topic = Topic(chapter_id=chapter.id, title=data.title, position=position)
    db.add(topic)
    db.commit()
    return {"id": topic.id}


@router.get("/topics/{topic_id}")
def get_topic(topic_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    topic, course, owner = visible_topic(db, user, topic_id)
    done = bool(db.scalar(select(Progress.id).where(Progress.topic_id == topic.id, Progress.student_id == user.id)))
    return {"id": topic.id, "course_id": course.id, "course_title": course.title, "title": topic.title,
            "status": topic.status, "owner": owner, "done": done,
            "items": [public_item(db, i) for i in topic_items(db, topic.id)]}


@router.patch("/topics/{topic_id}")
def patch_topic(topic_id: str, data: NodePatch, user: User = Depends(require("teacher")),
                db: Session = Depends(get_db)):
    topic = owned_topic(db, user, topic_id)
    for key, value in data.model_dump(exclude_none=True).items():
        setattr(topic, key, value)
    db.commit()
    return {"id": topic.id}


@router.delete("/topics/{topic_id}", status_code=204)
def delete_topic(topic_id: str, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    topic = owned_topic(db, user, topic_id)
    keys, files = output_keys(db, [topic.id]), topic_files(db, [topic.id])
    db.delete(topic)
    db.commit()
    delete_objects(keys)
    purge_orphans(db, files)


@router.put("/courses/{course_id}/order")
def reorder(course_id: str, data: Order, user: User = Depends(require("teacher")), db: Session = Depends(get_db)):
    course = owned_course(db, user, course_id)
    chapters = {c.id: c for c in db.scalars(select(Chapter).where(Chapter.course_id == course.id))}
    topics = {t.id: t for t in db.scalars(select(Topic).where(Topic.chapter_id.in_(chapters)))}
    sent_chapters = [c.id for c in data.chapters]
    sent_topics = [t for c in data.chapters for t in c.topic_ids]
    if sorted(sent_chapters) != sorted(chapters) or sorted(sent_topics) != sorted(topics):
        raise HTTPException(400, "فهرست ترتیب با محتوای درس همخوانی ندارد")
    for position, item in enumerate(data.chapters):
        chapters[item.id].position = position
        for index, topic_id in enumerate(item.topic_ids):
            topics[topic_id].chapter_id = item.id
            topics[topic_id].position = index
    db.commit()
    return {"ok": True}


@router.post("/topics/{topic_id}/complete")
def complete(topic_id: str, user: User = Depends(require("student")), db: Session = Depends(get_db)):
    topic, course, _ = visible_topic(db, user, topic_id)
    db.get(User, user.id, with_for_update=True)
    if not db.scalar(select(Progress.id).where(Progress.topic_id == topic.id, Progress.student_id == user.id)):
        db.add(Progress(topic_id=topic.id, student_id=user.id))
        db.commit()
    return {"progress": percent(db, course.id, user.id)}
