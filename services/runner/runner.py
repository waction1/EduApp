"""Minimal internal service: the only component allowed to talk to Docker.

POST /run  (header X-Runner-Token)  body: {"mode", "code", "quality"}
The docker command line is fixed; user input only travels through stdin.
"""
import hmac
import json
import os
import subprocess
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

IMAGE = os.environ.get("SANDBOX_IMAGE", "danesh-sandbox:1")
RUNTIME = os.environ.get("SANDBOX_RUNTIME", "")  # e.g. "runsc" for gVisor
SECCOMP = os.environ.get("SANDBOX_SECCOMP", os.path.join(os.path.dirname(__file__), "seccomp.json"))
TOKEN = os.environ.get("RUNNER_TOKEN", "")
MEMORY = os.environ.get("SANDBOX_MEMORY", "1g")
TMP_SIZE = os.environ.get("SANDBOX_TMP", "512m")
CPUS = os.environ.get("SANDBOX_CPUS", "1")
PIDS = os.environ.get("SANDBOX_PIDS", "128")
# gVisor's own host threads count against --pids-limit, so under runsc the host cap is only a
# backstop and the guest is limited with RLIMIT_NPROC (enforced inside the gVisor kernel).
HOST_PIDS = os.environ.get("SANDBOX_HOST_PIDS", "1024")
TIMEOUTS = {
    ("manim", "preview"): int(os.environ.get("SANDBOX_TIMEOUT_PREVIEW", "90")),
    ("manim", "final"): int(os.environ.get("SANDBOX_TIMEOUT_FINAL", "300")),
    ("scene3d", "preview"): int(os.environ.get("SANDBOX_TIMEOUT_SCENE", "15")),
}
LIMITS = {"manim": 100 * 1024 * 1024, "scene3d": 200 * 1024}
LOG_LIMIT = 16 * 1024
SLOTS = threading.Semaphore(int(os.environ.get("SANDBOX_CONCURRENCY", "2")))


def docker_command(name: str) -> list[str]:
    command = [
        "docker", "run", "--rm", "-i", "--name", name,
        "--network", "none",
        "--user", "65534:65534",
        "--read-only",
        "--tmpfs", f"/tmp:rw,nosuid,nodev,size={TMP_SIZE},mode=1777",
        "--cap-drop", "ALL",
        "--security-opt", "no-new-privileges",
        "--security-opt", f"seccomp={SECCOMP}",
        "--memory", MEMORY, "--memory-swap", MEMORY,
        "--cpus", CPUS,
        "--ulimit", "nofile=256:256",
        "--ulimit", "fsize=209715200",
        "--ulimit", "core=0",
        "--log-driver", "none",
    ]
    if RUNTIME.startswith("runsc"):
        command += ["--runtime", RUNTIME, "--pids-limit", HOST_PIDS, "--ulimit", f"nproc={PIDS}:{PIDS}"]
    else:
        # RLIMIT_NPROC is per host UID under runc, so only the cgroup limit is used there.
        command += ["--pids-limit", PIDS]
        if RUNTIME:
            command += ["--runtime", RUNTIME]
    return command + [IMAGE]


def run_sandbox(mode: str, code: str, quality: str) -> tuple[str, bytes, str]:
    """Returns (status, artifact, log); status: ok|error|timeout|memory|output."""
    name = f"sbx-{uuid.uuid4().hex}"
    payload = json.dumps({"mode": mode, "code": code, "quality": quality}).encode()
    proc = subprocess.Popen(docker_command(name), stdin=subprocess.PIPE,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    state = {"reason": ""}

    def kill(reason: str) -> None:
        state["reason"] = state["reason"] or reason
        subprocess.run(["docker", "kill", name], capture_output=True)

    log = bytearray()

    def drain() -> None:
        assert proc.stderr
        while chunk := proc.stderr.read1(4096):
            log.extend(chunk)
            del log[:-LOG_LIMIT]  # keep the tail only

    reader = threading.Thread(target=drain, daemon=True)
    reader.start()
    timer = threading.Timer(TIMEOUTS[(mode, quality)], kill, args=("timeout",))
    timer.start()
    output = bytearray()
    try:
        assert proc.stdin and proc.stdout
        try:
            proc.stdin.write(payload)
            proc.stdin.close()
        except BrokenPipeError:
            pass
        while chunk := proc.stdout.read1(1 << 16):
            output.extend(chunk)
            if len(output) > LIMITS[mode]:
                kill("output")
                break
        proc.stdout.close()
        returncode = proc.wait(timeout=30)
    finally:
        timer.cancel()
        subprocess.run(["docker", "rm", "-f", name], capture_output=True)
    reader.join(timeout=5)
    text = log.decode("utf-8", "replace")
    if state["reason"]:
        return state["reason"], b"", text
    if returncode == 137 or "MemoryError" in text:
        return "memory", b"", text
    if returncode != 0:
        return "error", b"", text
    return "ok", bytes(output), text


class Handler(BaseHTTPRequestHandler):
    def reply(self, status: int, body: bytes, headers: dict[str, str]) -> None:
        self.send_response(status)
        for key, value in headers.items():
            self.send_header(key, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        self.reply(200 if self.path == "/health" else 404, b"ok", {})

    def do_POST(self) -> None:
        if self.path != "/run" or not TOKEN or not hmac.compare_digest(
                self.headers.get("X-Runner-Token", "").encode(), TOKEN.encode()):
            return self.reply(403, b"forbidden", {})
        length = int(self.headers.get("Content-Length", "0"))
        if not 0 < length <= 100_000:
            return self.reply(413, b"too large", {})
        try:
            job = json.loads(self.rfile.read(length))
            mode, code, quality = job["mode"], job["code"], job.get("quality", "preview")
            if (mode, quality) not in TIMEOUTS or not isinstance(code, str):
                raise ValueError
        except (ValueError, KeyError, TypeError):
            return self.reply(400, b"bad request", {})
        with SLOTS:
            status, artifact, log = run_sandbox(mode, code, quality)
        body = artifact if status == "ok" else log.encode()
        self.reply(200, body, {"X-Sandbox-Status": status, "Content-Type": "application/octet-stream"})


if __name__ == "__main__":
    if len(TOKEN) < 16:
        raise SystemExit("RUNNER_TOKEN must be at least 16 characters")
    ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", "8100"))), Handler).serve_forever()
