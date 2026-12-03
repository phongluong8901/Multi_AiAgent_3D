import pytest
import skill_chrome_cdp_session_bridge as mod


def test_tool_schema_contract():
    """Validate TOOL_SCHEMA structure, required properties, and action enum values."""
    schema = mod.TOOL_SCHEMA
    assert isinstance(schema, dict)
    assert schema.get("name") == "skill_chrome_cdp_session_bridge"

    params = schema.get("parameters", {})
    assert params.get("type") == "object"

    required = params.get("required", [])
    assert "action" in required

    properties = params.get("properties", {})
    action_prop = properties.get("action", {})
    enums = action_prop.get("enum", [])

    expected_actions = [
        "parse_targets_json",
        "build_cdp_rpc_payload",
        "build_launch_debug_cmd",
        "filter_page_targets",
    ]
    for action in expected_actions:
        assert action in enums


def test_unknown_action():
    """Verify unknown action returns {'ok': False, ...}."""
    res = mod.execute(action="invalid_xyz")
    assert isinstance(res, dict)
    assert res.get("ok") is False
    assert "error" in res or "message" in res


def test_parse_targets_json_happy():
    """Test parsing valid /json/list JSON payloads."""
    raw_json = '[{"id": "1", "type": "page", "url": "https://example.com", "title": "Example", "webSocketDebuggerUrl": "ws://localhost:9222/devtools/page/1"}]'
    res = mod.execute(action="parse_targets_json", targets_json=raw_json)
    assert res.get("ok") is True
    targets = res.get("targets", [])
    assert len(targets) == 1
    assert targets[0]["id"] == "1"
    assert targets[0]["type"] == "page"


def test_parse_targets_json_error():
    """Test parsing malformed JSON returns ok=False."""
    res = mod.execute(action="parse_targets_json", targets_json="invalid json payload")
    assert res.get("ok") is False


def test_filter_page_targets_happy():
    """Test filtering targets by URL and title patterns."""
    targets = [
        {"id": "1", "type": "page", "url": "https://example.com/login", "title": "Login"},
        {"id": "2", "type": "page", "url": "https://example.com/dashboard", "title": "Dashboard"},
        {"id": "3", "type": "iframe", "url": "https://example.com/frame", "title": "Frame"},
    ]
    res = mod.execute(
        action="filter_page_targets",
        targets=targets,
        url_pattern="dashboard",
        title_pattern="Dashboard"
    )
    assert res.get("ok") is True
    filtered = res.get("targets", [])
    assert len(filtered) == 1
    assert filtered[0]["id"] == "2"


def test_filter_page_targets_edge():
    """Test filtering with no matches or empty target list."""
    res = mod.execute(action="filter_page_targets", targets=[], url_pattern="nonexistent")
    assert res.get("ok") is True
    assert res.get("targets", []) == []


def test_build_cdp_rpc_payload_happy():
    """Test building valid JSON-RPC payloads for CDP methods."""
    res = mod.execute(
        action="build_cdp_rpc_payload",
        method="Page.navigate",
        params={"url": "https://example.com"},
        id=101
    )
    assert res.get("ok") is True
    payload = res.get("payload", {})
    assert payload.get("id") == 101
    assert payload.get("method") == "Page.navigate"
    assert payload.get("params", {}).get("url") == "https://example.com"


def test_build_cdp_rpc_payload_error():
    """Test building payload with missing required method returns ok=False."""
    res = mod.execute(action="build_cdp_rpc_payload", method="")
    assert res.get("ok") is False


def test_build_launch_debug_cmd_happy():
    """Test building safe Chrome remote-debugging launch command (dry_run=True default)."""
    res = mod.execute(
        action="build_launch_debug_cmd",
        port=9222,
        user_data_dir="/tmp/chrome_test_profile"
    )
    assert res.get("ok") is True
    cmd_info = res.get("command", res)
    # Depending on implementation style, 'command' can be a list or string
    assert "9222" in str(cmd_info)
    assert "/tmp/chrome_test_profile" in str(cmd_info)


def test_build_launch_debug_cmd_edge():
    """Test launch command builder with custom arguments or dry_run explicit."""
    res = mod.execute(
        action="build_launch_debug_cmd",
        port=9333,
        dry_run=True,
        headless=True
    )
    assert res.get("ok") is True
    assert "9333" in str(res)
