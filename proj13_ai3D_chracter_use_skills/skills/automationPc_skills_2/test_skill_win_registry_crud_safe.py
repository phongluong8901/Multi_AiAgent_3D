import pytest
import skill_win_registry_crud_safe as mod


def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_registry_crud_safe"
    params = schema["parameters"]
    assert params["type"] == "object"
    action_prop = params["properties"]["action"]
    assert "action" in params["required"]
    
    expected_actions = ["validate_registry_key", "build_reg_backup_cmd", "build_reg_crud_cmd"]
    for act in expected_actions:
        assert act in action_prop["enum"]


def test_unknown_action():
    res = mod.execute_action("invalid_action", {})
    assert res["ok"] is False
    assert "Unknown action" in res["error"]


def test_validate_registry_key():
    # Valid root keys
    assert mod.execute_action("validate_registry_key", {"key_path": r"HKCU\Software\Test"})["ok"] is True
    assert mod.execute_action("validate_registry_key", {"key_path": r"HKEY_LOCAL_MACHINE\Software"})["ok"] is True
    
    # Invalid root keys
    assert mod.execute_action("validate_registry_key", {"key_path": r"HK_INVALID\Software"})["ok"] is False


def test_build_reg_backup_cmd(tmp_path):
    backup = tmp_path / "backup.reg"
    res = mod.execute_action("build_reg_backup_cmd", {
        "key_path": r"HKCU\Software\Test",
        "backup_file": str(backup)
    })
    assert res["ok"] is True
    assert "reg export" in res["command"]
    assert str(backup) in res["command"]


def test_build_reg_crud_cmd_query():
    res = mod.execute_action("build_reg_crud_cmd", {
        "op": "query",
        "key_path": r"HKCU\Software\Test"
    })
    assert res["ok"] is True
    assert "reg query" in res["command"]


def test_build_reg_crud_cmd_mutating_missing_backup(tmp_path):
    # Mutating op (add/delete) requires backup_file
    res = mod.execute_action("build_reg_crud_cmd", {
        "op": "add",
        "key_path": r"HKCU\Software\Test",
        "value_name": "TestVal",
        "value_data": "1"
    })
    assert res["ok"] is False
    assert "backup_file" in res["error"]


def test_build_reg_crud_cmd_mutating_with_backup(tmp_path):
    backup = tmp_path / "backup.reg"
    res = mod.execute_action("build_reg_crud_cmd", {
        "op": "add",
        "key_path": r"HKCU\Software\Test",
        "value_name": "TestVal",
        "value_data": "1",
        "backup_file": str(backup),
        "dry_run": True
    })
    assert res["ok"] is True
    assert res["dry_run"] is True
    assert "reg add" in res["command"]
    assert len(res["backup_command"]) > 0
