"""Ordered section content (lesson / assignment / lab) and per-activity Persian fonts.

Existing topic text, videos, labs and assignments are moved into items; nothing is lost.
"""
import json
import uuid

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

items = sa.table(
    "section_items",
    sa.column("id", sa.String), sa.column("created_at", sa.DateTime(timezone=True)), sa.column("topic_id", sa.String),
    sa.column("kind", sa.String), sa.column("position", sa.Integer), sa.column("title", sa.String),
    sa.column("body", sa.Text), sa.column("font", sa.String), sa.column("assignment_id", sa.String),
    sa.column("video_job_id", sa.String), sa.column("scene", sa.JSON(none_as_null=True)),
    sa.column("scene_video_job_id", sa.String),
)


def upgrade() -> None:
    op.add_column("assignments", sa.Column("font", sa.String(20), nullable=False, server_default="vazirmatn"))
    op.add_column("quizzes", sa.Column("font", sa.String(20), nullable=False, server_default="vazirmatn"))
    op.create_table(
        "section_items",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("topic_id", sa.String(32), sa.ForeignKey("topics.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("body", sa.Text, nullable=False, server_default=""),
        sa.Column("font", sa.String(20), nullable=False, server_default="vazirmatn"),
        sa.Column("assignment_id", sa.String(32), sa.ForeignKey("assignments.id", ondelete="CASCADE"), unique=True),
        sa.Column("video_job_id", sa.String(32)),
        sa.Column("scene", sa.JSON(none_as_null=True)),
        sa.Column("scene_video_job_id", sa.String(32)),
        sa.CheckConstraint("kind in ('lesson','assignment','lab')", name="section_items_kind"),
    )
    op.create_index("ix_section_items_topic_id", "section_items", ["topic_id"])

    db = op.get_bind()
    topics = db.execute(sa.text(
        "select id, created_at, body, video_job_id, scene, scene_video_job_id from topics")).mappings().all()
    for topic in topics:
        scene = topic["scene"]
        if isinstance(scene, str):
            scene = json.loads(scene)
        rows = []

        def row(kind, title, **extra):
            rows.append({"id": uuid.uuid4().hex, "created_at": topic["created_at"], "topic_id": topic["id"],
                         "kind": kind, "position": len(rows), "title": title, "body": "", "font": "vazirmatn",
                         "assignment_id": None, "video_job_id": None, "scene": None, "scene_video_job_id": None,
                         **extra})

        if topic["body"] or topic["video_job_id"]:
            row("lesson", "درسنامه", body=topic["body"] or "", video_job_id=topic["video_job_id"])
        if scene:
            row("lab", "آزمایشگاه", scene=scene, scene_video_job_id=topic["scene_video_job_id"])
        for assignment in db.execute(sa.text(
                "select id, title from assignments where topic_id = :t order by created_at"), {"t": topic["id"]}):
            row("assignment", assignment.title, assignment_id=assignment.id)
        if rows:
            op.bulk_insert(items, rows)

    for column in ("body", "video_job_id", "scene", "scene_video_job_id"):
        op.drop_column("topics", column)


def downgrade() -> None:
    op.add_column("topics", sa.Column("body", sa.Text, nullable=False, server_default=""))
    op.add_column("topics", sa.Column("video_job_id", sa.String(32)))
    op.add_column("topics", sa.Column("scene", sa.JSON))
    op.add_column("topics", sa.Column("scene_video_job_id", sa.String(32)))
    op.execute("""update topics t set
        body = coalesce((select string_agg(i.body, E'\\n\\n' order by i.position) from section_items i
                         where i.topic_id = t.id and i.kind = 'lesson'), ''),
        video_job_id = (select i.video_job_id from section_items i where i.topic_id = t.id
                        and i.video_job_id is not null order by i.position limit 1),
        scene = (select i.scene from section_items i where i.topic_id = t.id and i.scene is not null
                 order by i.position limit 1),
        scene_video_job_id = (select i.scene_video_job_id from section_items i where i.topic_id = t.id
                              and i.scene is not null order by i.position limit 1)""")
    op.drop_table("section_items")
    op.drop_column("quizzes", "font")
    op.drop_column("assignments", "font")
