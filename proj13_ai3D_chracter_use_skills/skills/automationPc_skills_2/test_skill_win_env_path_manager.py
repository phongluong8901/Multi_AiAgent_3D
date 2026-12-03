import json
import os
import pytest
import skill_win_env_path_manager as mod


def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_env_path_manager"
    params = schema["parameters"]
    assert params["type"] == "object"
    assert "action" in params["required"]
    actions = params["properties"]["action"]["enum"]
    assert set(actions) == {
        "normalize_win_path_str",
        "backup_env_vars",
        "build_set_env_cmd",
    }


def test_unknown_action():
    res = mod.run({"action": "invalid_action"})
    assert res["ok"] is False


def test_normalize_win_path_str():
    # Test case-insensitivity, trailing backslash handling, deduplication, add & remove
    path_str = r"C:\Tools;C:\tools\;D:\Dev;C:\Tools"
    add_dir = r"E:\NewTool\\"
    remove_dir = r"d:\dev"

    res = mod.normalize_win_path_str(
        path_str=path_str, add_dir=add_dir, remove_dir=remove_dir
    )
    assert res["ok"] is True
    normalized = res["normalized_path"]

    # Expected: C:\Tools and E:\NewTool (deduplicated, normalized, D:\Dev removed)
    parts = normalized.split(";")
    assert len(parts) == 2
    assert r"C:\Tools" in parts
    assert r"E:\NewTool" in parts
    assert r"D:\Dev" not in parts


def test_backup_env_vars(tmp_path, monkeypatch):
    backup_file = tmp_path / "env_backup.json"
    monkeypatch.setenv("TEST_PATH_VAR", r"C:\TestBin")

    res = mod.backup_env_vars(
        output_path=str(backup_file), keys=["TEST_PATH_VAR", "NON_EXISTENT_VAR"]
    )
    assert res["ok"] is True
    assert backup_file.exists()

    data = json.loads(backup_file.read_text(encoding="utf-8"))
    assert data["TEST_PATH_VAR"] == r"C:\TestBin"
    assert "NON_EXISTENT_VAR" not in data


def test_build_set_env_cmd_dry_run():
    # dry_run=True (default): should generate command without mutating registry
    res = mod.build_set_env_cmd(
        name="PATH", value=r"C:\Bin", scope="User", dry_run=True
    )
    assert res["ok"] is True
    assert res["dry_run"] is True
    assert "[Environment]::SetEnvironmentVariable" in res["command"]
    assert "C:\\Bin" in res["command"]


def test_dispatch_router():
    # Verify the main entry point correctly routes to actions
    res = mod.run(
        {
            "action": "normalize_win_path_str",
            "path_str": r"C:\A;C:\b\\",
            "add_dir": r"C:\C",
        }
    )
    assert res["ok"] is True
    assert "normalized_path" in res
