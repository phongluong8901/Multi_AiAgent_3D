import pytest

# 1. Import the skill module under test
import skill_win_user_session_control as mod


def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_user_session_control"
    params = schema["parameters"]
    assert params["type"] == "object"
    assert "action" in params["required"]
    actions = params["properties"]["action"]["enum"]
    assert "parse_query_user_output" in actions
    assert "check_admin_group_membership" in actions
    assert "build_session_action_cmd" in actions


def test_unknown_action():
    res = mod.run_action("non_existent_action", {})
    assert res["ok"] is False
    assert "error" in res


def test_parse_query_user_output():
    raw = (
        " USERNAME              SESSIONNAME       ID  STATE   IDLE TIME  LOGON TIME\n"
        " admin                                    1  Disc            .  2023-10-25 10:00\n"
        ">john_doe              console           2  Active          1  2023-10-25 11:30\n"
    )
    res = mod.run_action("parse_query_user_output", {"raw_text": raw})
    assert res["ok"] is True
    sessions = res["sessions"]
    assert len(sessions) == 2
    assert sessions[0]["username"] == "admin"
    assert sessions[0]["id"] == "1"
    assert sessions[1]["username"] == "john_doe"
    assert sessions[1]["state"] == "Active"


def test_check_admin_group_membership():
    groups_text = (
        "GROUP INFORMATION\n"
        "-----------------\n"
        "Mandatory Label\\High Mandatory Level   Well-Known Group S-1-16-12288\n"
        "BUILTIN\\Administrators                 Alias           S-1-5-32-544\n"
    )
    res = mod.run_action("check_admin_group_membership", {"whoami_groups_text": groups_text})
    assert res["ok"] is True
    assert res["is_admin"] is True

    non_admin_text = "BUILTIN\\Users  Alias  S-1-5-32-545\n"
    res2 = mod.run_action("check_admin_group_membership", {"whoami_groups_text": non_admin_text})
    assert res2["ok"] is True
    assert res2["is_admin"] is False


@pytest.mark.parametrize("op", ["lock", "logoff", "disconnect"])
def test_build_session_action_cmd(op):
    # Default dry_run=True should not execute anything, just return command info
    res = mod.run_action("build_session_action_cmd", {"op": op, "session_id": "2", "dry_run": True})
    assert res["ok"] is True
    assert res["dry_run"] is True
    assert "command" in res


def test_build_session_action_cmd_unsupported():
    res = mod.run_action("build_session_action_cmd", {"op": "restart", "session_id": "1", "dry_run": True})
    assert res["ok"] is False
    assert "unsupported" in res["error"].lower()
