import pytest
import skill_chrome_console_error_auditor as mod

def test_tool_schema_contract():
    schema = mod.TOOL_SCHEMA
    assert isinstance(schema, dict)
    assert "name" in schema
    assert isinstance(schema["name"], str)
    
    parameters = schema.get("parameters", {})
    assert parameters.get("type") == "object"
    
    properties = parameters.get("properties", {})
    assert "action" in properties
    
    action_prop = properties["action"]
    assert "enum" in action_prop
    
    required_actions = [
        "parse_console_logs",
        "group_js_exceptions",
        "detect_resource_failures",
        "generate_debug_report"
    ]
    
    enum_vals = action_prop["enum"]
    for act in required_actions:
        assert act in enum_vals
        
    assert "action" in parameters.get("required", [])

def test_unknown_action():
    result = mod.execute(action="invalid_xyz")
    assert isinstance(result, dict)
    assert result.get("ok") is False
    assert "error" in result or "message" in result

def test_action_parse_console_logs():
    raw_logs = [
        {"level": "error", "text": "Uncaught ReferenceError: x is not defined"},
        {"level": "warning", "text": "Deprecation warning: use new API"},
        {"level": "info", "text": "Page loaded successfully"}
    ]
    result = mod.execute(action="parse_console_logs", logs=raw_logs)
    assert isinstance(result, dict)
    assert result.get("ok") is True
    assert "classified" in result or "logs" in result

def test_action_parse_console_logs_edge_cases():
    # Empty or missing logs
    result = mod.execute(action="parse_console_logs", logs=[])
    assert isinstance(result, dict)
    assert result.get("ok") is True

def test_action_group_js_exceptions():
    exceptions = [
        {
            "message": "TypeError: Cannot read properties of undefined (reading 'foo')",
            "stackTrace": {"callFrames": [{"functionName": "init", "url": "app.js", "lineNumber": 10}]}
        },
        {
            "message": "TypeError: Cannot read properties of undefined (reading 'foo')",
            "stackTrace": {"callFrames": [{"functionName": "init", "url": "app.js", "lineNumber": 10}]}
        }
    ]
    result = mod.execute(action="group_js_exceptions", exceptions=exceptions)
    assert isinstance(result, dict)
    assert result.get("ok") is True
    assert "groups" in result or "grouped" in result

def test_action_detect_resource_failures():
    network_events = [
        {"type": "network_response", "status": 404, "url": "https://example.com/missing.js"},
        {"type": "cors_error", "url": "https://api.example.com/data"},
        {"type": "network_response", "status": 200, "url": "https://example.com/index.html"}
    ]
    result = mod.execute(action="detect_resource_failures", network_events=network_events)
    assert isinstance(result, dict)
    assert result.get("ok") is True
    assert "failures" in result or "resource_failures" in result

def test_action_generate_debug_report():
    audit_data = {
        "logs": [{"level": "error", "text": "Failed to load resource"}],
        "exceptions": [{"message": "Uncaught Error"}],
        "resource_failures": [{"url": "https://example.com/style.css", "reason": "404"}]
    }
    result = mod.execute(action="generate_debug_report", audit_data=audit_data)
    assert isinstance(result, dict)
    assert result.get("ok") is True
    assert "report" in result or "summary" in result
