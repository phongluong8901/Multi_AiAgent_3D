import skill_chrome_cdp_pipeline_runner as mod
import pytest


def test_tool_schema_contract():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_chrome_cdp_pipeline_runner"
    assert schema["parameters"]["type"] == "object"
    assert "action" in schema["parameters"]["required"]
    
    actions = schema["parameters"]["properties"]["action"]["enum"]
    expected_actions = [
        "compile_cdp_pipeline",
        "parse_cdp_responses",
        "plan_retry_backoff",
        "simulate_pipeline_dry_run"
    ]
    for act in expected_actions:
        assert act in actions


def test_unknown_action():
    res = mod.execute(action="invalid_xyz")
    assert res["ok"] is False
    assert "error" in res


def test_compile_cdp_pipeline_action():
    steps = [
        {"method": "Page.navigate", "params": {"url": "https://example.com"}},
        {"method": "Runtime.evaluate", "params": {"expression": "document.title"}, "sessionId": "ABC-123"}
    ]
    res = mod.execute(action="compile_cdp_pipeline", steps=steps)
    assert res["ok"] is True
    assert "packets" in res
    packets = res["packets"]
    assert len(packets) == 2
    assert packets[0]["id"] == 1
    assert packets[0]["method"] == "Page.navigate"
    assert packets[0]["params"] == {"url": "https://example.com"}
    assert "sessionId" not in packets[0]
    
    assert packets[1]["id"] == 2
    assert packets[1]["method"] == "Runtime.evaluate"
    assert packets[1]["sessionId"] == "ABC-123"


def test_compile_cdp_pipeline_invalid():
    res = mod.execute(action="compile_cdp_pipeline", steps="not_a_list")
    assert res["ok"] is False


def test_parse_cdp_responses_action():
    expected_ids = [1, 2, 3]
    responses = [
        {"id": 1, "result": {"frameId": "123"}},
        {"id": 2, "error": {"code": -32601, "message": "Method not found"}},
        {"id": 99, "result": {"unmatched": True}}
    ]
    res = mod.execute(action="parse_cdp_responses", expected_ids=expected_ids, responses=responses)
    assert res["ok"] is True
    assert len(res["succeeded"]) == 1
    assert len(res["failed"]) == 1
    assert len(res["unmatched"]) == 1
    assert len(res["missing_ids"]) == 1  # id 3 was expected but not in responses

    assert res["succeeded"][0]["id"] == 1
    assert res["failed"][0]["error"]["code"] == -32601
    assert res["missing_ids"] == [3]


def test_parse_cdp_responses_invalid():
    res = mod.execute(action="parse_cdp_responses", expected_ids=123, responses="bad")
    assert res["ok"] is False


def test_plan_retry_backoff_action():
    res = mod.execute(
        action="plan_retry_backoff",
        attempt=1,
        base_delay_ms=100,
        max_retries=3,
        cap_ms=1000
    )
    assert res["ok"] is True
    assert "delay_ms" in res
    assert res["should_retry"] is True
    assert res["delay_ms"] >= 100

    # Test exceeding max retries
    res_exceeded = mod.execute(
        action="plan_retry_backoff",
        attempt=4,
        base_delay_ms=100,
        max_retries=3,
        cap_ms=1000
    )
    assert res_exceeded["ok"] is True
    assert res_exceeded["should_retry"] is False
    assert res_exceeded["delay_ms"] == 0


def test_plan_retry_backoff_invalid():
    res = mod.execute(action="plan_retry_backoff", attempt="first")
    assert res["ok"] is False


def test_simulate_pipeline_dry_run_action():
    steps = [
        {"method": "Target.createTarget", "params": {"url": "about:blank"}}
    ]
    res = mod.execute(action="simulate_pipeline_dry_run", steps=steps, dry_run=True)
    assert res["ok"] is True
    assert res["dry_run"] is True
    assert "execution_plan" in res
    plan = res["execution_plan"]
    assert len(plan) == 1
    assert plan[0]["step_index"] == 0
    assert plan[0]["method"] == "Target.createTarget"
    assert "simulated_packet" in plan[0]


def test_simulate_pipeline_dry_run_invalid_dry_run():
    steps = [{"method": "Page.reload"}]
    res = mod.execute(action="simulate_pipeline_dry_run", steps=steps, dry_run=False)
    assert res["ok"] is False
    assert "dry_run=True" in res["error"]
