import json
import pytest
import skill_chrome_har_perf_analyzer as mod


@pytest.fixture
def sample_har_path(tmp_path):
    har_data = {
        "log": {
            "version": "1.2",
            "creator": {"name": "WebInspector", "version": "537.36"},
            "entries": [
                {
                    "startedDateTime": "2023-10-01T12:00:00.000Z",
                    "time": 45.5,
                    "request": {
                        "method": "GET",
                        "url": "https://example.com/api/data",
                        "headers": [
                            {"name": "Host", "value": "example.com"},
                            {"name": "Authorization", "value": "Bearer secret_token_123"}
                        ],
                        "queryString": [],
                        "headersSize": 150,
                        "bodySize": 0
                    },
                    "response": {
                        "status": 200,
                        "statusText": "OK",
                        "headers": [{"name": "Content-Type", "value": "application/json"}],
                        "headersSize": 200,
                        "bodySize": 1024,
                        "content": {"size": 1024, "mimeType": "application/json"}
                    },
                    "cache": {},
                    "timings": {"send": 5, "wait": 30, "receive": 10.5}
                },
                {
                    "startedDateTime": "2023-10-01T12:00:01.000Z",
                    "time": 1500.0,
                    "request": {
                        "method": "POST",
                        "url": "https://example.com/api/slow",
                        "headers": [
                            {"name": "Host", "value": "example.com"},
                            {"name": "Content-Type", "value": "application/json"}
                        ],
                        "postData": {"mimeType": "application/json", "text": "{\"ping\":true}"},
                        "headersSize": 120,
                        "bodySize": 15
                    },
                    "response": {
                        "status": 500,
                        "statusText": "Internal Server Error",
                        "headers": [{"name": "Content-Type", "value": "application/json"}],
                        "headersSize": 180,
                        "bodySize": 50,
                        "content": {"size": 50, "mimeType": "application/json"}
                    },
                    "cache": {},
                    "timings": {"send": 10, "wait": 1480, "receive": 10}
                },
                {
                    "startedDateTime": "2023-10-01T12:00:02.000Z",
                    "time": 200.0,
                    "request": {
                        "method": "GET",
                        "url": "https://example.com/api/notfound",
                        "headers": [{"name": "Host", "value": "example.com"}],
                        "queryString": [],
                        "headersSize": 100,
                        "bodySize": 0
                    },
                    "response": {
                        "status": 404,
                        "statusText": "Not Found",
                        "headers": [],
                        "headersSize": 100,
                        "bodySize": 20,
                        "content": {"size": 20, "mimeType": "text/plain"}
                    },
                    "cache": {},
                    "timings": {"send": 2, "wait": 190, "receive": 8}
                }
            ]
        }
    }
    har_file = tmp_path / "test.har"
    har_file.write_text(json.dumps(har_data))
    return str(har_file)


def test_tool_schema_contract():
    schema = mod.TOOL_SCHEMA
    assert isinstance(schema, dict)
    assert "name" in schema
    assert "parameters" in schema
    
    params = schema["parameters"]
    assert params.get("type") == "object"
    assert "action" in params.get("required", [])
    
    actions = params["properties"]["action"]["enum"]
    expected_actions = [
        "summarize_har_perf",
        "find_failed_requests",
        "find_slow_requests",
        "export_entry_to_curl"
    ]
    for act in expected_actions:
        assert act in actions


def test_unknown_action():
    res = mod.execute(action="invalid_xyz")
    assert isinstance(res, dict)
    assert res.get("ok") is False


def test_summarize_har_perf(sample_har_path):
    res = mod.execute(action="summarize_har_perf", har_path=sample_har_path)
    assert isinstance(res, dict)
    assert res.get("ok") is True
    data = res.get("data", res)
    assert data.get("total_requests") == 3
    assert "total_transfer_size" in data or "transfer_size" in data
    assert "p50_latency" in data
    assert "p95_latency" in data


def test_find_failed_requests(sample_har_path):
    res = mod.execute(action="find_failed_requests", har_path=sample_har_path)
    assert isinstance(res, dict)
    assert res.get("ok") is True
    failed = res.get("data", res.get("failed_requests", []))
    # Should find the 500 and 404 requests
    assert len(failed) == 2
    statuses = {item.get("status") for item in failed}
    assert 500 in statuses
    assert 404 in statuses


def test_find_slow_requests(sample_har_path):
    # Threshold 500ms should catch the 1500ms request
    res = mod.execute(action="find_slow_requests", har_path=sample_har_path, threshold_ms=500.0)
    assert isinstance(res, dict)
    assert res.get("ok") is True
    slow = res.get("data", res.get("slow_requests", []))
    assert len(slow) == 1
    assert "slow" in slow[0]["url"] or slow[0]["time"] >= 500


def test_export_entry_to_curl_masked(sample_har_path):
    res = mod.execute(
        action="export_entry_to_curl",
        har_path=sample_har_path,
        entry_index=0,
        mask_auth=True
    )
    assert isinstance(res, dict)
    assert res.get("ok") is True
    curl_cmd = res.get("data", res.get("curl", ""))
    assert "curl" in curl_cmd.lower()
    assert "secret_token_123" not in curl_cmd


def test_export_entry_to_curl_unmasked(sample_har_path):
    res = mod.execute(
        action="export_entry_to_curl",
        har_path=sample_har_path,
        entry_index=0,
        mask_auth=False
    )
    assert isinstance(res, dict)
    assert res.get("ok") is True
    curl_cmd = res.get("data", res.get("curl", ""))
    assert "curl" in curl_cmd.lower()
    assert "secret_token_123" in curl_cmd
