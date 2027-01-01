"""Queue task, storage, signed files and WebSocket, with the sandbox runner stubbed."""
import json
import time

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app import tasks
from app.main import app
from app.scene_schema import SceneDoc
from scene3d import Scene

MP4 = b"\x00\x00\x00\x18ftypisom" + b"0" * 2000


def test_manim_job_lifecycle_and_signed_file_access(world, queued, monkeypatch):
    w = world
    url = f"/api/topics/{w.topic['id']}/jobs"
    assert w.student.post(url, json={"kind": "manim", "code": "x"}).status_code == 403
    assert w.other.post(url, json={"kind": "manim", "code": "x"}).status_code == 404
    job = w.teacher.post(url, json={"kind": "manim", "code": "code", "quality": "final"}).json()
    assert job["status"] == "queued" and queued == [job["id"]]
    monkeypatch.setattr(tasks, "call_runner", lambda *a: MP4)
    with w.teacher.client.websocket_connect("/api/ws/events") as socket:
        socket.send_json({"token": w.teacher.client.headers["Authorization"][7:]})
        assert socket.receive_json() == {"ready": True}
        tasks.run_job(job["id"])
        assert socket.receive_json()["status"] == "rendering"
        assert socket.receive_json()["status"] == "succeeded"
        socket.close()
        time.sleep(0.3)

    assert w.student.get(f"/api/jobs/{job['id']}/link").status_code == 404  # not published yet
    assert w.teacher.post(f"/api/jobs/{job['id']}/publish").status_code == 200
    link = w.student.get(f"/api/jobs/{job['id']}/link").json()["url"]
    assert w.outsider.get(f"/api/jobs/{job['id']}/link").status_code == 404
    anonymous = TestClient(app)
    assert anonymous.get(link).content == MP4
    part = anonymous.get(link, headers={"Range": "bytes=4-7"})
    assert part.status_code == 206 and part.content == b"ftyp"
    assert anonymous.get(link[:-1] + ("0" if link[-1] != "0" else "1")).status_code == 403


def test_websocket_rejects_bad_token_and_foreign_origin(world):
    client = TestClient(app)
    with pytest.raises(WebSocketDisconnect), client.websocket_connect("/api/ws/events") as socket:
        socket.send_json({"token": "bad"})
        socket.receive_json()
    web = TestClient(app)
    web.post("/api/auth/register", json={"username": "wsuser", "password": "password-123456", "display_name": "ws"})
    with pytest.raises(WebSocketDisconnect), web.websocket_connect(
            "/api/ws/events", headers={"origin": "https://evil.example"}) as socket:
        socket.send_json({})
        socket.receive_json()


def test_failures_are_reported(world, queued, monkeypatch):
    w = world
    job = w.teacher.post(f"/api/topics/{w.topic['id']}/jobs", json={"kind": "manim", "code": "c"}).json()
    monkeypatch.setattr(tasks, "call_runner", lambda *a: b"<html>not a video</html>")
    tasks.run_job(job["id"])
    result = w.teacher.get(f"/api/jobs/{job['id']}").json()
    assert result["status"] == "failed" and "MP4" in result["error"]
    assert w.teacher.post(f"/api/jobs/{job['id']}/publish").status_code == 409


def test_friendly_errors():
    log = 'File "scene.py", line 7, in construct\nNameError: name \'Circel\' is not defined'
    message = tasks.friendly_error("error", log)
    assert "خط 7" in message and "Circel" in message
    assert "زمان" in tasks.friendly_error("timeout", "")


def doc(**changes):
    data = Scene.projectile("تست").object("m", position=(0, "v0*t", 0)).to_dict()
    data.update(changes)
    return data


def test_scene_compile_publish_and_video_source(world, queued, monkeypatch):
    w = world
    url = f"/api/topics/{w.topic['id']}/jobs"
    job = w.teacher.post(url, json={"kind": "scene_compile", "code": "scene"}).json()
    assert w.teacher.post(url, json={"kind": "scene_video", "source_job_id": job["id"]}).status_code == 400
    monkeypatch.setattr(tasks, "call_runner", lambda *a: json.dumps(doc()).encode())
    tasks.run_job(job["id"])
    assert w.teacher.post(f"/api/jobs/{job['id']}/publish").status_code == 200
    assert w.student.get(f"/api/topics/{w.topic['id']}").json()["items"][0]["scene"]["template"] == "projectile"
    video = w.teacher.post(url, json={"kind": "scene_video", "source_job_id": job["id"]}).json()
    monkeypatch.setattr(tasks, "call_renderer", lambda scene: MP4)
    tasks.run_job(video["id"])
    assert w.teacher.post(f"/api/jobs/{video['id']}/publish").status_code == 200


@pytest.mark.parametrize("changes", [
    {"version": 2},
    {"extra": "x"},
    {"template": "script"},
    {"params": []},
    {"duration": 1e9},
    {"objects": [{"id": "a", "shape": "sphere", "position": ["__import__('os')", "0", "0"], "size": 1,
                  "color": "#000000", "label": "", "draggable": False}]},
    {"objects": [{"id": "a", "shape": "sphere", "position": ["0", "0", "0"], "size": 1,
                  "color": "url(javascript:1)", "label": "", "draggable": False}]},
])
def test_scene_schema_rejects(changes):
    with pytest.raises(ValueError):
        SceneDoc.model_validate(doc(**changes))


def test_all_templates_pass_the_schema():
    from app.templates import SCENE3D

    for template in SCENE3D:
        namespace: dict = {}
        exec(template["code"], namespace)  # our own trusted templates, test only
        SceneDoc.model_validate(namespace["scene"].to_dict())


def test_formula_grammar_matches_the_typescript_parser():
    import pathlib

    from app.formula import validate

    path = pathlib.Path(__file__).parents[3] / "packages/shared/test/formula_cases.json"
    cases = json.loads(path.read_text("utf-8"))
    for source, _ in cases["valid"]:
        validate(source, set(cases["variables"]))
    for source in cases["invalid"]:
        with pytest.raises(ValueError):
            validate(source, set(cases["variables"]))
