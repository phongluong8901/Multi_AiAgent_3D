import json
import pytest
import skill_chrome_auth_session_vault as mod


def test_tool_schema_contract():
    """Verify that TOOL_SCHEMA is well-formed and contains all required specifications."""
    schema = mod.TOOL_SCHEMA
    assert isinstance(schema, dict)
    assert schema.get("name") == "skill_chrome_auth_session_vault"

    parameters = schema.get("parameters", {})
    assert parameters.get("type") == "object"

    required_fields = parameters.get("required", [])
    assert "action" in required_fields

    properties = parameters.get("properties", {})
    action_prop = properties.get("action", {})
    enum_actions = action_prop.get("enum", [])

    expected_actions = [
        "inspect_storage_state",
        "check_cookie_expiry",
        "mask_sensitive_tokens",
        "merge_storage_states",
    ]
    for act in expected_actions:
        assert act in enum_actions


def test_unknown_action_returns_error():
    """Ensure calling an unknown action returns an error dictionary with ok=False."""
    result = mod.execute(action="unknown_action_xyz")
    assert isinstance(result, dict)
    assert result.get("ok") is False
    assert "error" in result


def test_inspect_storage_state():
    """Test inspecting a Playwright storage_state structure."""
    state = {
        "cookies": [
            {"name": "session_id", "value": "secret123", "domain": ".example.com", "expires": 1800000000},
            {"name": "user", "value": "alice", "domain": "example.com", "expires": -1},
        ],
        "origins": [
            {
                "origin": "https://example.com",
                "localStorage": [{"name": "token", "value": "Bearer abc.def.ghi"}],
            }
        ],
    }

    result = mod.execute(action="inspect_storage_state", storage_state=state)
    assert isinstance(result, dict)
    assert result.get("ok") is True
    assert ".example.com" in result.get("domains", []) or "example.com" in result.get("domains", [])
    assert result.get("cookie_count") == 2
    assert result.get("origin_count") == 1


def test_inspect_storage_state_invalid():
    """Test inspect_storage_state handles invalid input gracefully."""
    result = mod.execute(action="inspect_storage_state", storage_state="not-a-dict")
    assert isinstance(result, dict)
    assert result.get("ok") is False


def test_check_cookie_expiry():
    """Test detecting expired or expiring cookies relative to a timestamp."""
    # Current timestamp say 1,000,000
    current_time = 1000000
    state = {
        "cookies": [
            {"name": "expired_cookie", "value": "val1", "domain": "example.com", "expires": 900000},
            {"name": "valid_cookie", "value": "val2", "domain": "example.com", "expires": 1100000},
            {"name": "session_cookie", "value": "val3", "domain": "example.com", "expires": -1},
        ]
    }

    result = mod.execute(
        action="check_cookie_expiry",
        storage_state=state,
        current_time=current_time,
    )
    assert isinstance(result, dict)
    assert result.get("ok") is True
    expired_list = result.get("expired_cookies", [])
    assert len(expired_list) == 1
    assert expired_list[0]["name"] == "expired_cookie"


def test_mask_sensitive_tokens():
    """Test masking sensitive token, JWT, or cookie values for safe logging."""
    state = {
        "cookies": [
            {"name": "session_token", "value": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.secretpayload.signature", "domain": "example.com"},
            {"name": "regular_pref", "value": "dark_mode", "domain": "example.com"},
        ],
        "origins": [
            {
                "origin": "https://example.com",
                "localStorage": [{"name": "auth_token", "value": "Bearer secret_bearer_token_val"}],
            }
        ],
    }

    result = mod.execute(action="mask_sensitive_tokens", storage_state=state)
    assert isinstance(result, dict)
    assert result.get("ok") is True
    masked_state = result.get("storage_state", {})

    # Check cookies are masked
    cookies = masked_state.get("cookies", [])
    for c in cookies:
        if c["name"] == "session_token":
            assert c["value"] != "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.secretpayload.signature"
            assert "*" in c["value"] or "[MASKED]" in c["value"]

    # Check local storage is masked
    origins = masked_state.get("origins", [])
    for origin in origins:
        for item in origin.get("localStorage", []):
            if item["name"] == "auth_token":
                assert "*" in item["value"] or "[MASKED]" in item["value"]


def test_merge_storage_states():
    """Test merging two storage_state dictionaries cleanly."""
    state1 = {
        "cookies": [
            {"name": "cookie1", "value": "val1", "domain": "a.com", "path": "/"},
        ],
        "origins": [],
    }
    state2 = {
        "cookies": [
            {"name": "cookie2", "value": "val2", "domain": "b.com", "path": "/"},
            {"name": "cookie1", "value": "val1_updated", "domain": "a.com", "path": "/"},
        ],
        "origins": [
            {
                "origin": "https://b.com",
                "localStorage": [{"name": "k", "value": "v"}],
            }
        ],
    }

    result = mod.execute(
        action="merge_storage_states",
        storage_state_1=state1,
        storage_state_2=state2,
    )
    assert isinstance(result, dict)
    assert result.get("ok") is True
    merged = result.get("storage_state", {})

    # Should contain cookies from both, deduplicating or overriding correctly
    cookies = merged.get("cookies", [])
    cookie_names = {c["name"] for c in cookies}
    assert "cookie1" in cookie_names
    assert "cookie2" in cookie_names

    # Verify override behavior (cookie1 from state2 should replace state1)
    for c in cookies:
        if c["name"] == "cookie1" and c["domain"] == "a.com":
            assert c["value"] == "val1_updated"


def test_merge_storage_states_edge_cases():
    """Test merging with empty or malformed inputs."""
    result = mod.execute(
        action="merge_storage_states",
        storage_state_1=None,
        storage_state_2={"cookies": []},
    )
    assert isinstance(result, dict)
    assert result.get("ok") is True
