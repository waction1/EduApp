"""Entry point inside the disposable sandbox.

stdin : JSON {"mode": "manim"|"scene3d", "code": str, "quality": "preview"|"final"}
stdout: the artifact only (MP4 bytes or scene JSON)
stderr: logs and errors
"""
import ast
import json
import pathlib
import subprocess
import sys

WORK = pathlib.Path("/tmp/work")

# Manim started through this loader draws every number with Persian digits.
PERSIAN_MANIM = (
    "import sys, persian_manim\n"
    "persian_manim.install()\n"
    "from manim.__main__ import main\n"
    "sys.argv[0] = 'manim'\n"
    "main()\n"
)


def scene_names(code: str) -> list[str]:
    tree = ast.parse(code, "scene.py")
    return [
        node.name
        for node in tree.body
        if isinstance(node, ast.ClassDef)
        and any("Scene" in getattr(b, "id", getattr(b, "attr", "")) for b in node.bases)
    ]


def main() -> int:
    job = json.load(sys.stdin)
    WORK.mkdir(parents=True, exist_ok=True)
    source = WORK / "scene.py"
    source.write_text(job["code"], encoding="utf-8")

    if job["mode"] == "scene3d":
        out = WORK / "scene.json"
        loader = (
            "import sys, runpy, json, pathlib\n"
            "ns = runpy.run_path('scene.py', run_name='__scene__')\n"
            "s = ns.get('scene')\n"
            "if not hasattr(s, 'to_dict'):\n"
            "    sys.exit('SceneError: متغیر scene از نوع Scene تعریف نشده است')\n"
            "pathlib.Path('scene.json').write_text(json.dumps(s.to_dict(), ensure_ascii=False, allow_nan=False), 'utf-8')\n"
        )
        proc = subprocess.run([sys.executable, "-c", loader], cwd=WORK, stdout=sys.stderr)
        if proc.returncode == -9:
            return 137  # killed by the cgroup OOM killer
        if proc.returncode != 0 or not out.exists():
            return 1
        sys.stdout.buffer.write(out.read_bytes())
        return 0

    try:
        names = scene_names(job["code"])
    except SyntaxError as error:
        print(f'File "scene.py", line {error.lineno}\nSyntaxError: {error.msg}', file=sys.stderr)
        return 1
    if not names:
        print("SceneError: هیچ کلاسی که از Scene ارث ببرد پیدا نشد", file=sys.stderr)
        return 1

    quality = "-qh" if job.get("quality") == "final" else "-ql"
    proc = subprocess.run(
        [sys.executable, "-c", PERSIAN_MANIM, "render", quality, "--disable_caching", "--media_dir", str(WORK / "media"),
         "-o", "result", "scene.py", names[-1]],
        cwd=WORK,
        stdout=sys.stderr,
    )
    if proc.returncode == -9:
        return 137
    videos = [p for p in (WORK / "media" / "videos").rglob("result.mp4")]
    if proc.returncode != 0 or not videos:
        if proc.returncode == 0:
            print("SceneError: صحنه هیچ انیمیشنی ندارد (از self.play یا self.wait استفاده کنید)", file=sys.stderr)
        return 1
    with videos[0].open("rb") as handle:
        while chunk := handle.read(1 << 16):
            sys.stdout.buffer.write(chunk)
    return 0


if __name__ == "__main__":
    sys.exit(main())
