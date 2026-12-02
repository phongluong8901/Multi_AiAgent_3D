import pytest

import skill_win_file_lock_resolver as mod


def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_file_lock_resolver"
    params = schema["parameters"]
    assert params["type"] == "object"
    action_enum = params["properties"]["action"]["enum"]
    for action in [
        "build_find_lock_cmd",
        "parse_handle_output",
        "plan_unlock_actions",
    ]:
        assert action in action_enum
    assert "action" in params["required"]


def test_unknown_action():
    res = mod.run({"action": "invalid_action"})
    assert res["ok"] is False


def test_build_find_lock_cmd(tmp_path):
    target = str(tmp_path / "test_file.txt")
    res = mod.run({"action": "build_find_lock_cmd", "target_path": target})
    assert res["ok"] is True
    assert "cmd" in res["data"]


def test_parse_handle_output():
    raw = (
        r"notepad.exe pid: 1234 type: File 3C: C:\Users\test\file.txt"
        "\n"
        r"System pid: 4 type: File 4A: C:\Users\test\file.txt"
    )
    res = mod.run({"action": "parse_handle_output", "raw_text": raw})
    assert res["ok"] is True
    locks = res["data"]["locks"]
    assert len(locks) == 2
    assert locks[0]["pid"] == 1234
    assert locks[0]["process"] == "notepad.exe"


def test_plan_unlock_actions():
    locks = [
        {"process": "System", "pid": 4, "path": r"C:\Windows\System32"},
        {"process": "notepad.exe", "pid": 1234, "path": r"C:\Users\test.txt"},
    ]
    res = mod.run(
        {
            "action": "plan_unlock_actions",
            "locks": locks,
            "allow_kill": True,
            "dry_run": False,
        }
    )
    assert res["ok"] is True
    plans = res["data"]["plans"]
    # System (PID 4) must never be killed
    system_plan = next(p for p in plans if p["pid"] == 4)
    assert system_plan["action"] == "warn"

    notepad_plan = next(p for p in plans if p["pid"] == 1234)
    assert notepad_plan["action"] == "kill"
