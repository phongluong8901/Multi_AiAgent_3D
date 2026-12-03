import json
import pytest
import skill_win_cmd_batch_orchestrator as mod


def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_cmd_batch_orchestrator"
    params = schema["parameters"]
    assert params["type"] == "object"
    assert "action" in params["required"]
    actions = params["properties"]["action"]["enum"]
    assert "validate_cmd_safety" in actions
    assert "generate_batch_script" in actions
    assert "run_cmd_step" in actions


def test_unknown_action():
    res = mod.execute_action({"action": "invalid_action"})
    assert res["ok"] is False
    assert "error" in res


def test_validate_cmd_safety_safe_and_unsafe():
    # Safe command
    res_safe = mod.validate_cmd_safety("dir C:\\Users")
    assert res_safe["ok"] is True
    assert res_safe["safe"] is True

    # Dangerous command
    res_unsafe = mod.validate_cmd_safety("format c: /fs:ntfs")
    assert res_unsafe["ok"] is True
    assert res_unsafe["safe"] is False


def test_generate_batch_script(tmp_path):
    out_file = str(tmp_path / "test_script.bat")
    steps = ["echo Hello", "dir"]
    res = mod.generate_batch_script(
        steps=steps, output_path=out_file, stop_on_error=True, dry_run=True
    )
    assert res["ok"] is True
    assert "script_path" in res

    with open(res["script_path"], "r", encoding="utf-8") as f:
        content = f.read()
        assert "@echo off" in content
        assert "echo Hello" in content


def test_run_cmd_step_success_and_timeout(monkeypatch):
    # Mock successful run
    monkeypatch.setattr(mod, "_run_cmd", lambda cmd, timeout_sec: (0, "output", ""))
    res = mod.run_cmd_step(command="echo test", timeout_sec=10, dry_run=False)
    assert res["ok"] is True
    assert res["returncode"] == 0

    # Mock timeout / failure run
    monkeypatch.setattr(mod, "_run_cmd", lambda cmd, timeout_sec: (-1, "", "Timeout"))
    res_err = mod.run_cmd_step(
        command="ping 127.0.0.1", timeout_sec=1, dry_run=False
    )
    assert res_err["ok"] is False
    assert res_err["stderr"] == "Timeout"
