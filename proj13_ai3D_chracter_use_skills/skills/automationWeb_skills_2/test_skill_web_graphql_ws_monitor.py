import pytest
import skill_web_graphql_ws_monitor as mod

def test_tool_schema_contract():
    """Verify TOOL_SCHEMA structure, prefix, and exact required actions."""
    schema = mod.TOOL_SCHEMA
    assert schema['name'] == 'skill_web_graphql_ws_monitor'
    params = schema['parameters']
    assert params['type'] == 'object'
    assert 'action' in params['required']
    
    actions = params['properties']['action']['enum']
    expected_actions = [
        'parse_graphql_exchange',
        'detect_graphql_errors',
        'filter_ws_frames',
        'summarize_realtime_stream'
    ]
    for action in expected_actions:
        assert action in actions

def test_unknown_action():
    """Verify execution with an unknown action returns { 'ok': False, ... }."""
    res = mod.execute(action='invalid_xyz')
    assert isinstance(res, dict)
    assert res.get('ok') is False

def test_parse_graphql_exchange():
    """Test parsing GraphQL request/response pairs."""
    request_payload = {
        "operationName": "GetUserProfile",
        "query": "query GetUserProfile($id: ID!) { user(id: $id) { name email } }",
        "variables": {"id": "123"}
    }
    response_payload = {
        "data": {
            "user": {
                "name": "Alice",
                "email": "alice@example.com"
            }
        }
    }
    res = mod.execute(
        action='parse_graphql_exchange',
        request=request_payload,
        response=response_payload,
        http_status=200
    )
    assert res['ok'] is True
    assert res['operation_name'] == 'GetUserProfile'
    assert res['query_type'] == 'query'
    assert res['http_status'] == 200
    assert 'user' in res['parsed_data']

def test_parse_graphql_exchange_mutation():
    """Test parsing a mutation exchange."""
    request_payload = {
        "operationName": "UpdateStatus",
        "query": "mutation UpdateStatus($status: String!) { updateStatus(status: $status) { success } }",
        "variables": {"status": "active"}
    }
    res = mod.execute(
        action='parse_graphql_exchange',
        request=request_payload,
        response={"data": {"updateStatus": {"success": True}}},
        http_status=200
    )
    assert res['ok'] is True
    assert res['query_type'] == 'mutation'
    assert res['operation_name'] == 'UpdateStatus'

def test_detect_graphql_errors():
    """Test detecting hidden business/auth errors inside GraphQL JSON errors[]."""
    response_payload = {
        "data": None,
        "errors": [
            {
                "message": "Unauthorized access to resource",
                "locations": [{"line": 2, "column": 3}],
                "path": ["user"]
            }
        ]
    }
    res = mod.execute(
        action='detect_graphql_errors',
        response=response_payload,
        http_status=200
    )
    assert res['ok'] is True
    assert res['has_errors'] is True
    assert len(res['errors']) == 1
    assert "Unauthorized" in res['errors'][0]['message']

def test_detect_graphql_errors_none():
    """Test response with no errors."""
    response_payload = {"data": {"status": "ok"}}
    res = mod.execute(
        action='detect_graphql_errors',
        response=response_payload,
        http_status=200
    )
    assert res['ok'] is True
    assert res['has_errors'] is False
    assert len(res['errors']) == 0

def test_filter_ws_frames():
    """Test filtering WebSocket/SSE frames by direction, keyword, or JSON field."""
    frames = [
        {"direction": "in", "topic": "chat", "payload": {"text": "hello"}},
        {"direction": "out", "topic": "chat", "payload": {"text": "world"}},
        {"direction": "in", "topic": "notifications", "payload": {"text": "new message"}}
    ]
    res = mod.execute(
        action='filter_ws_frames',
        frames=frames,
        direction='in',
        keyword='hello'
    )
    assert res['ok'] is True
    filtered = res['filtered_frames']
    assert len(filtered) == 1
    assert filtered[0]['payload']['text'] == 'hello'

def test_summarize_realtime_stream():
    """Test summarizing stream throughput, message types, and error frames."""
    frames = [
        {"direction": "in", "type": "message", "payload": {"data": 1}},
        {"direction": "out", "type": "ping", "payload": {}},
        {"direction": "in", "type": "error", "payload": {"message": "Stream dropped"}}
    ]
    res = mod.execute(
        action='summarize_realtime_stream',
        frames=frames
    )
    assert res['ok'] is True
    summary = res['summary']
    assert summary['total_frames'] == 3
    assert summary['inbound_count'] == 2
    assert summary['outbound_count'] == 1
    assert summary['error_count'] == 1
    assert 'message' in summary['message_types']
