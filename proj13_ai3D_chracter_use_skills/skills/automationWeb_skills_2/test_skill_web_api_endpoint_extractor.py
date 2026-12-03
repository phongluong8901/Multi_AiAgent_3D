import pytest
import skill_web_api_endpoint_extractor as mod


def test_tool_schema_contract():
    """Verify that TOOL_SCHEMA is fully compliant with the expected contract."""
    schema = mod.TOOL_SCHEMA
    assert isinstance(schema, dict)
    assert schema.get("name") == "skill_web_api_endpoint_extractor"

    parameters = schema.get("parameters", {})
    assert parameters.get("type") == "object"

    required_fields = parameters.get("required", [])
    assert "action" in required_fields

    properties = parameters.get("properties", {})
    action_prop = properties.get("action", {})
    enums = action_prop.get("enum", [])

    expected_actions = [
        "extract_xhr_endpoints",
        "infer_json_schema",
        "group_endpoints_by_pattern",
        "build_httpx_snippet",
    ]
    for action in expected_actions:
        assert action in enums


def test_unknown_action_returns_error():
    """Ensure an unknown action gracefully returns {'ok': False, ...}."""
    result = mod.execute(action="invalid_xyz", data={})
    assert isinstance(result, dict)
    assert result.get("ok") is False
    assert "error" in result or "message" in result


def test_extract_xhr_endpoints():
    """Test extracting XHR/Fetch endpoints and normalizing path IDs."""
    har_sample = {
        "log": {
            "entries": [
                {
                    "request": {
                        "method": "GET",
                        "url": "https://api.example.com/v1/users/12345/profile",
                        "headers": [{"name": "Accept", "value": "application/json"}],
                    },
                    "response": {
                        "status": 200,
                        "content": {"mimeType": "application/json", "text": '{"id": 12345}'},
                    },
                },
                {
                    "request": {
                        "method": "POST",
                        "url": "https://api.example.com/v1/items/a1b2c3d4-e5f6-7890-abcd-ef0123456789",
                    },
                    "response": {"status": 201, "content": {"mimeType": "text/html"}},
                },
            ]
        }
    }
    result = mod.execute(action="extract_xhr_endpoints", har_data=har_sample)
    assert isinstance(result, dict)
    assert result.get("ok") is True
    endpoints = result.get("endpoints", [])
    assert len(endpoints) == 1  # Only JSON/XHR expected
    assert endpoints[0]["normalized_path"] == "/v1/users/{id}/profile"
    assert endpoints[0]["method"] == "GET"


def test_extract_xhr_endpoints_empty():
    """Test edge case where HAR data has no entries or is empty."""
    result = mod.execute(action="extract_xhr_endpoints", har_data={})
    assert isinstance(result, dict)
    assert result.get("ok") is True
    assert result.get("endpoints") == []


def test_infer_json_schema():
    """Test lightweight JSON response schema inference."""
    sample_json = {
        "id": 42,
        "name": "Alice",
        "active": True,
        "tags": ["admin", "user"],
        "metadata": {"login_count": 5},
    }
    result = mod.execute(action="infer_json_schema", json_data=sample_json)
    assert isinstance(result, dict)
    assert result.get("ok") is True
    schema = result.get("schema", {})
    assert schema.get("type") == "object"
    properties = schema.get("properties", {})
    assert properties.get("id") == "integer"
    assert properties.get("name") == "string"
    assert properties.get("active") == "boolean"
    assert properties.get("tags") == "array"
    assert isinstance(properties.get("metadata"), dict)


def test_group_endpoints_by_pattern():
    """Test grouping endpoints by their normalized route patterns."""
    endpoints = [
        {"method": "GET", "normalized_path": "/users/{id}", "url": "https://example.com/users/1"},
        {"method": "PUT", "normalized_path": "/users/{id}", "url": "https://example.com/users/2"},
        {"method": "GET", "normalized_path": "/items", "url": "https://example.com/items"},
    ]
    result = mod.execute(action="group_endpoints_by_pattern", endpoints=endpoints)
    assert isinstance(result, dict)
    assert result.get("ok") is True
    groups = result.get("groups", {})
    assert "/users/{id}" in groups
    assert "/items" in groups
    assert len(groups["/users/{id}"]) == 2


def test_build_httpx_snippet():
    """Test generation of a clean Python httpx client snippet."""
    endpoint_spec = {
        "method": "POST",
        "url": "https://api.example.com/v1/data",
        "headers": {"Authorization": "Bearer token123"},
        "json_body": {"key": "value"},
    }
    result = mod.execute(action="build_httpx_snippet", endpoint=endpoint_spec)
    assert isinstance(result, dict)
    assert result.get("ok") is True
    snippet = result.get("snippet", "")
    assert isinstance(snippet, str)
    assert "import httpx" in snippet
    assert "httpx.Client" in snippet or "client.post" in snippet
    assert "https://api.example.com/v1/data" in snippet
