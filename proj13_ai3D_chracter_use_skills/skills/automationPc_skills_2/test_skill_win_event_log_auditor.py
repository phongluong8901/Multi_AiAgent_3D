"""
Unit tests for skill_win_event_log_auditor module.
"""

import json
import pytest
import skill_win_event_log_auditor as mod


def test_tool_schema():
    """Verify TOOL_SCHEMA structure, metadata, Vietnamese description, and required parameters."""
    schema = getattr(mod, "TOOL_SCHEMA", None)
    assert schema is not None, "TOOL_SCHEMA missing in module"

    assert schema.get("name") == "skill_win_event_log_auditor"

    description = schema.get("description", "")
    vn_keywords = (
        "đọc lọc nhật ký sự kiện Windows Event Viewer System Application crash "
        "lỗi driver service để AI chẩn đoán lỗi máy tính"
    )
    assert vn_keywords in description, "Vietnamese keywords missing or inaccurate in schema description"

    params = schema.get("parameters", {})
    assert params.get("type") == "object"
    assert "action" in params.get("required", [])

    actions = params.get("properties", {}).get("action", {}).get("enum", [])
    required_actions = [
        "build_event_query_cmd",
        "parse_win_events_json",
        "summarize_crash_patterns",
    ]
    for action_name in required_actions:
        assert action_name in actions, f"Action '{action_name}' missing from schema enum"


def test_unknown_action():
    """Verify that calling execute with an invalid action returns ok=False."""
    if hasattr(mod, "execute"):
        res = mod.execute("non_existent_action")
    else:
        pytest.skip("Module does not define generic execute()")

    assert isinstance(res, dict)
    assert res.get("ok") is False
    assert "error" in res or "message" in res


def test_build_event_query_cmd_defaults():
    """Test building safe PowerShell Get-WinEvent query with default parameters."""
    if hasattr(mod, "execute"):
        res = mod.execute("build_event_query_cmd")
    else:
        res = mod.build_event_query_cmd()

    assert isinstance(res, dict)
    assert res.get("ok") is True
    cmd = res.get("command") or res.get("data")
    assert isinstance(cmd, str)
    assert "Get-WinEvent" in cmd
    assert "Application" in cmd
    assert "Error" in cmd or "2" in cmd
    assert "30" in cmd


def test_build_event_query_cmd_custom():
    """Test building PowerShell query with custom parameters."""
    kwargs = {"log_name": "System", "level": "Warning", "max_events": 50}
    if hasattr(mod, "execute"):
        res = mod.execute("build_event_query_cmd", **kwargs)
    else:
        res = mod.build_event_query_cmd(**kwargs)

    assert isinstance(res, dict)
    assert res.get("ok") is True
    cmd = res.get("command") or res.get("data")
    assert isinstance(cmd, str)
    assert "Get-WinEvent" in cmd
    assert "System" in cmd
    assert "Warning" in cmd or "3" in cmd
    assert "50" in cmd


def test_build_event_query_cmd_invalid_level():
    """Test building command with unsupported event level or invalid max_events."""
    kwargs = {"log_name": "System", "level": "SuperCritical", "max_events": -5}
    if hasattr(mod, "execute"):
        res = mod.execute("build_event_query_cmd", **kwargs)
    else:
        res = mod.build_event_query_cmd(**kwargs)

    assert isinstance(res, dict)
    assert res.get("ok") is False
    assert "error" in res or "message" in res


def test_parse_win_events_json_array():
    """Test parsing exported PowerShell JSON array of event logs."""
    sample_events = [
        {
            "Id": 1001,
            "ProviderName": "Application Error",
            "LevelDisplayName": "Error",
            "TimeCreated": "/Date(1700000000000)/",
            "Message": "Faulting application name: app.exe, version: 1.0.0.0",
        },
        {
            "Id": 7034,
            "ProviderName": "Service Control Manager",
            "LevelDisplayName": "Error",
            "TimeCreated": "/Date(1700001000000)/",
            "Message": "The Print Spooler service terminated unexpectedly.",
        },
    ]
    raw_json = json.dumps(sample_events)

    if hasattr(mod, "execute"):
        res = mod.execute("parse_win_events_json", raw_json=raw_json)
    else:
        res = mod.parse_win_events_json(raw_json=raw_json)

    assert isinstance(res, dict)
    assert res.get("ok") is True
    parsed = res.get("events") or res.get("data")
    assert isinstance(parsed, list)
    assert len(parsed) == 2
    assert parsed[0].get("id") == 1001 or parsed[0].get("Id") == 1001


def test_parse_win_events_json_single_object():
    """Test parsing single event JSON object (PowerShell ConvertTo-Json output for single item)."""
    sample_event = {
        "Id": 41,
        "ProviderName": "Kernel-Power",
        "LevelDisplayName": "Critical",
        "Message": "The system has rebooted without cleanly shutting down first.",
    }
    raw_json = json.dumps(sample_event)

    if hasattr(mod, "execute"):
        res = mod.execute("parse_win_events_json", raw_json=raw_json)
    else:
        res = mod.parse_win_events_json(raw_json=raw_json)

    assert isinstance(res, dict)
    assert res.get("ok") is True
    parsed = res.get("events") or res.get("data")
    assert isinstance(parsed, list)
    assert len(parsed) == 1


def test_parse_win_events_json_malformed():
    """Test handling malformed/invalid JSON string input."""
    raw_json = "{ invalid json payload: true "

    if hasattr(mod, "execute"):
        res = mod.execute("parse_win_events_json", raw_json=raw_json)
    else:
        res = mod.parse_win_events_json(raw_json=raw_json)

    assert isinstance(res, dict)
    assert res.get("ok") is False
    assert "error" in res or "message" in res


def test_summarize_crash_patterns_happy_path():
    """Test grouping recurring error EventIDs and sources to diagnose crashes."""
    events = [
        {
            "id": 1001,
            "source": "Application Error",
            "level": "Error",
            "message": "Faulting application name: badapp.exe",
        },
        {
            "id": 1001,
            "source": "Application Error",
            "level": "Error",
            "message": "Faulting application name: badapp.exe",
        },
        {
            "id": 7034,
            "source": "Service Control Manager",
            "level": "Error",
            "message": "Service failed",
        },
        {
            "id": 41,
            "source": "Kernel-Power",
            "level": "Critical",
            "message": "Unexpected shutdown",
        },
    ]

    if hasattr(mod, "execute"):
        res = mod.execute("summarize_crash_patterns", events=events)
    else:
        res = mod.summarize_crash_patterns(events=events)

    assert isinstance(res, dict)
    assert res.get("ok") is True
    summary = res.get("summary") or res.get("patterns") or res.get("data")
    assert summary is not None

    # Verify recurring event aggregation
    if isinstance(summary, dict):
        assert summary.get("total_events") == 4 or summary.get("total") == 4
        patterns = summary.get("patterns") or summary.get("recurring_events") or summary.get("groups")
        assert patterns is not None
    elif isinstance(summary, list):
        assert len(summary) >= 2


def test_summarize_crash_patterns_empty():
    """Test summarizing crash patterns with an empty list of events."""
    events = []

    if hasattr(mod, "execute"):
        res = mod.execute("summarize_crash_patterns", events=events)
    else:
        res = mod.summarize_crash_patterns(events=events)

    assert isinstance(res, dict)
    assert res.get("ok") is True
    summary = res.get("summary") or res.get("patterns") or res.get("data")
    if isinstance(summary, dict):
        assert summary.get("total_events", 0) == 0 or summary.get("total", 0) == 0
    elif isinstance(summary, list):
        assert len(summary) == 0
