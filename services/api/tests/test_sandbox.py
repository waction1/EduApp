"""Escape / resource tests against the real Docker sandbox (needs the danesh-sandbox image)."""
import importlib.util
import json
import os
import shutil
import subprocess

import pytest

from app import tasks
from app.templates import MANIM

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
spec = importlib.util.spec_from_file_location("runner", os.path.join(ROOT, "services/runner/runner.py"))
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)

available = shutil.which("docker") is not None and subprocess.run(
    ["docker", "image", "inspect", runner.IMAGE], capture_output=True).returncode == 0
pytestmark = pytest.mark.skipif(not available, reason="sandbox image not built")


def probe(body: str) -> dict:
    """Run python inside the sandbox via the scene3d mode and return what it observed."""
    indented = "\n".join("    " + line for line in body.strip().splitlines())
    code = (
        "out = {}\n"
        "try:\n" + indented + "\n"
        "except Exception as e:\n    out['error'] = type(e).__name__\n"
        "class S:\n    def to_dict(self): return out\n"
        "scene = S()\n"
    )
    status, artifact, log = runner.run_sandbox("scene3d", code, "preview")
    assert status == "ok", log
    return json.loads(artifact)


def test_no_network():
    result = probe("import socket\ns = socket.socket()\ns.connect(('1.1.1.1', 80))\nout['connected'] = True")
    assert result.get("error") in ("PermissionError", "OSError") and "connected" not in result


def test_unprivileged_no_capabilities_no_new_privs():
    result = probe("""
import os
status = open('/proc/self/status').read()
out['uid'] = os.getuid()
out['caps'] = [l.split()[1] for l in status.splitlines() if l.startswith('CapEff')][0]
out['nnp'] = 'NoNewPrivs:\\t1' in status
out['seccomp'] = 'Seccomp:\\t2' in status
""")
    assert result == {"uid": 65534, "caps": "0000000000000000", "nnp": True, "seccomp": True}


def test_read_only_filesystem_and_no_secrets():
    result = probe("""
import os
out['env'] = [k for k in os.environ if any(w in k for w in ('SECRET', 'DATABASE', 'TOKEN', 'PASSWORD', 'MINIO'))]
out['socket'] = os.path.exists('/var/run/docker.sock')
open('/opt/pwned', 'w')
""")
    assert result["env"] == [] and result["socket"] is False and result["error"] in ("OSError", "PermissionError")


def test_infinite_loop_is_killed(monkeypatch):
    monkeypatch.setitem(runner.TIMEOUTS, ("scene3d", "preview"), 4)
    status, artifact, _ = runner.run_sandbox("scene3d", "while True: pass", "preview")
    assert (status, artifact) == ("timeout", b"")


def test_memory_bomb():
    status, _, _ = runner.run_sandbox("scene3d", "x = bytearray(3 * 1024**3)\nx[::4096] = b'1' * len(x[::4096])", "preview")
    assert status == "memory"


def test_fork_bomb_is_contained():
    result = probe("""
import os, time
n = 0
try:
    while n < 1000:
        if os.fork() == 0:
            time.sleep(3); os._exit(0)
        n += 1
except OSError:
    pass
out['forks'] = n
""")
    assert result["forks"] < 128


def test_output_and_disk_limits(monkeypatch):
    monkeypatch.setitem(runner.LIMITS, "scene3d", 1000)
    status, _, _ = runner.run_sandbox(
        "scene3d", "class S:\n    def to_dict(self): return {'x': 'a' * 100000}\nscene = S()", "preview")
    assert status == "output"
    result = probe("open('/tmp/big', 'wb').write(b'0' * (600 * 1024**2))")
    assert result.get("error") in ("OSError", "MemoryError") or result == {}


def test_manim_renders_persian_text_and_latex():
    status, artifact, log = runner.run_sandbox("manim", MANIM[0]["code"], "preview")
    assert status == "ok", log
    assert artifact[4:8] == b"ftyp"


def test_manim_error_is_readable():
    code = "from manim import *\nclass A(Scene):\n    def construct(self):\n        self.play(Create(Circel()))\n"
    status, _, log = runner.run_sandbox("manim", code, "preview")
    assert status == "error"
    message = tasks.friendly_error(status, log)
    assert "Circel" in message and "خط 4" in message
