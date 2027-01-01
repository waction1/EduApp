"""The docker command line of the runner (no Docker needed)."""
import importlib.util
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
spec = importlib.util.spec_from_file_location("runner_cmd", os.path.join(ROOT, "services/runner/runner.py"))
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


def value(command: list[str], flag: str) -> str:
    return command[command.index(flag) + 1]


def test_runc_uses_the_cgroup_pid_limit_only(monkeypatch):
    monkeypatch.setattr(runner, "RUNTIME", "")
    command = runner.docker_command("x")
    assert value(command, "--pids-limit") == runner.PIDS
    assert not any(part.startswith("nproc=") for part in command)


def test_runsc_limits_guest_processes_inside_gvisor(monkeypatch):
    monkeypatch.setattr(runner, "RUNTIME", "runsc")
    command = runner.docker_command("x")
    assert value(command, "--runtime") == "runsc"
    assert value(command, "--pids-limit") == runner.HOST_PIDS
    assert f"nproc={runner.PIDS}:{runner.PIDS}" in command
    assert command[-1] == runner.IMAGE
