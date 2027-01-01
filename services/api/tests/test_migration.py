"""Upgrading an existing installation must keep lesson text, videos, labs and assignments."""
import os

from alembic import command
from alembic.config import Config
from sqlalchemy import text

from app.db import engine

ROOT = os.path.dirname(os.path.dirname(__file__))


def test_0004_moves_old_content_into_ordered_items(schema):
    config = Config(os.path.join(ROOT, "alembic.ini"))
    config.set_main_option("script_location", os.path.join(ROOT, "alembic"))
    command.downgrade(config, "0003")
    try:
        with engine.begin() as db:
            db.execute(text("""
                insert into users(id,created_at,username,display_name,password_hash,role,is_active)
                  values ('u',now(),'old','old','x','teacher',true);
                insert into courses(id,created_at,teacher_id,title,description,invite_code,status)
                  values ('c',now(),'u','c','','ABCD2345','draft');
                insert into chapters(id,created_at,course_id,title,position,status) values ('h',now(),'c','h',0,'draft');
                insert into topics(id,created_at,chapter_id,title,position,status,body,scene)
                  values ('t',now(),'h','t',0,'draft','متن $x$','{"template":"pendulum"}');
                insert into assignments(id,created_at,topic_id,title,body,max_score,file_ids)
                  values ('a',now(),'t','تمرین قدیمی','',20,'[]');
            """))
        command.upgrade(config, "head")
        with engine.connect() as db:
            rows = db.execute(text("select kind, body, assignment_id from section_items order by position")).all()
        assert [tuple(r) for r in rows] == [("lesson", "متن $x$", None), ("lab", "", None), ("assignment", "", "a")]
        command.downgrade(config, "0003")
        with engine.connect() as db:
            body, scene = db.execute(text("select body, scene from topics")).one()
        assert body == "متن $x$" and scene["template"] == "pendulum"
    finally:
        command.upgrade(config, "head")
