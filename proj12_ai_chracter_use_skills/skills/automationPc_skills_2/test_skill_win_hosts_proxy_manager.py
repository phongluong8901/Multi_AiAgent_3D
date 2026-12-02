import json
import pytest
import skill_win_hosts_proxy_manager as mod


def test_tool_schema_structure():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_hosts_proxy_manager"
    params = schema["parameters"]
    assert params["type"] == "object"
    assert "action" in params["required"]
    actions = params["properties"]["action"]["enum"]
    assert "manage_hosts_entry" in actions
    assert "build_proxy_config_cmd" in actions


def test_unknown_action():
    res = mod.run_action("invalid_action", {})
    assert res["ok"] is False
    assert "Unknown action" in res["error"]


def test_manage_hosts_entry_actions(tmp_path):
    dummy_hosts = tmp_path / "hosts"
    dummy_hosts.write_text("127.0.0.1 localhost\n", encoding="utf-8")
    path_str = str(dummy_hosts)

    # List entries
    res = mod.run_action("manage_hosts_entry", {"hosts_path": path_str, "op": "list"})
    assert res["ok"] is True
    assert "localhost" in res["entries"]

    # Add entry
    res = mod.run_action(
        "manage_hosts_entry",
        {"hosts_path": path_str, "op": "add", "ip": "10.0.0.1", "hostname": "dev.local", "dry_run": False}
    )
    assert res["ok"] is True
    content = dummy_hosts.read_text(encoding="utf-8")
    assert "10.0.0.1 dev.local" in content

    # Update entry
    res = mod.run_action(
        "manage_hosts_entry",
        {"hosts_path": path_str, "op": "update", "ip": "10.0.0.2", "hostname": "dev.local", "dry_run": False}
    )
    assert res["ok"] is True
    assert "10.0.0.2 dev.local" in dummy_hosts.read_text(encoding="utf-8")

    # Remove entry
    res = mod.run_action(
        "manage_hosts_entry",
        {"hosts_path": path_str, "op": "remove", "hostname": "dev.local", "dry_run": False}
    )
    assert res["ok"] is True
    assert "dev.local" not in dummy_hosts.read_text(encoding="utf-8")

    # Edge case: missing IP for add
    res = mod.run_action(
        "manage_hosts_entry",
        {"hosts_path": path_str, "op": "add", "hostname": "test.local", "dry_run": False}
    )
    assert res["ok"] is False


def test_build_proxy_config_cmd():
    # Dry run enable
    res = mod.run_action(
        "build_proxy_config_cmd",
        {"enable": True, "proxy_server": "127.0.0.1:8080", "dry_run": True}
    )
    assert res["ok"] is True
    assert "cmd" in res
    assert res["dry_run"] is True

    # Real execution payload generation
    res = mod.run_action(
        "build_proxy_config_cmd",
        {"enable": False, "dry_run": False}
    )
    assert res["ok"] is True
    assert "Set-ItemProperty" in res["cmd"]
