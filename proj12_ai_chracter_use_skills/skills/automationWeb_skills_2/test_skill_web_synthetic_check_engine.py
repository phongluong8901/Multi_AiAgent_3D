import pytest
import skill_web_synthetic_check_engine as mod

def test_tool_schema_contract():
    """Verify TOOL_SCHEMA structure, name prefix, and required actions."""
    assert mod.TOOL_SCHEMA['name'] == 'skill_web_synthetic_check_engine'
    schema = mod.TOOL_SCHEMA
    assert schema['parameters']['type'] == 'object'
    assert 'action' in schema['parameters']['required']
    
    actions = schema['parameters']['properties']['action']['enum']
    expected_actions = [
        'evaluate_check_assertions',
        'compare_against_baseline',
        'build_incident_alert',
        'summarize_check_history'
    ]
    for act in expected_actions:
        assert act in actions

def test_execute_unknown_action():
    """Verify unknown action returns graceful failure."""
    res = mod.execute(action='invalid_xyz')
    assert res['ok'] is False
    assert 'error' in res or 'message' in res

def test_evaluate_check_assertions():
    """Test evaluating step observations against assertions."""
    steps = [
        {
            "step_name": "home_page",
            "status_code": 200,
            "latency_ms": 150,
            "body": "Welcome to our portal",
            "json_data": {"status": "healthy"},
            "elements": ["#login-btn"]
        }
    ]
    assertions = [
        {"step": "home_page", "check": "status_code", "op": "eq", "value": 200},
        {"step": "home_page", "check": "latency_ms", "op": "lt", "value": 300},
        {"step": "home_page", "check": "body_contains", "value": "Welcome"},
        {"step": "home_page", "check": "json_field", "path": "status", "value": "healthy"},
        {"step": "home_page", "check": "selector_present", "value": "#login-btn"}
    ]
    
    res = mod.execute(
        action='evaluate_check_assertions',
        steps=steps,
        assertions=assertions
    )
    assert res['ok'] is True
    assert 'results' in res
    # All assertions should pass
    for r in res['results']:
        assert r['passed'] is True

def test_evaluate_check_assertions_failures():
    """Test assertions detecting failures properly."""
    steps = [
        {
            "step_name": "api_call",
            "status_code": 500,
            "latency_ms": 1200
        }
    ]
    assertions = [
        {"step": "api_call", "check": "status_code", "op": "eq", "value": 200},
        {"step": "api_call", "check": "latency_ms", "op": "lt", "value": 500}
    ]
    res = mod.execute(
        action='evaluate_check_assertions',
        steps=steps,
        assertions=assertions
    )
    assert res['ok'] is True
    assert len(res['results']) == 2
    assert all(not r['passed'] for r in res['results'])

def test_compare_against_baseline():
    """Test comparison of current metrics against SLA baseline."""
    current_metrics = {
        "status_code": 200,
        "latency_ms": 450
    }
    baseline = {
        "status_code": 200,
        "p95_latency_ms": 300,
        "latency_regression_threshold_pct": 20
    }
    
    res = mod.execute(
        action='compare_against_baseline',
        current_metrics=current_metrics,
        baseline=baseline
    )
    assert res['ok'] is True
    assert 'regression_detected' in res
    assert res['regression_detected'] is True

def test_build_incident_alert():
    """Test building structured incident alert payload."""
    failed_checks = [
        {"step": "checkout", "check": "status_code", "expected": 200, "actual": 502}
    ]
    res = mod.execute(
        action='build_incident_alert',
        title="Checkout Failure",
        severity="critical",
        failed_checks=failed_checks
    )
    assert res['ok'] is True
    assert res['payload']['severity'] == 'critical'
    assert res['payload']['title'] == 'Checkout Failure'
    assert 'markdown_message' in res['payload']
    assert 'Checkout Failure' in res['payload']['markdown_message']

def test_summarize_check_history():
    """Test computing uptime and p95 latency from check history records."""
    history = [
        {"timestamp": 1000, "success": True, "latency_ms": 120},
        {"timestamp": 2000, "success": True, "latency_ms": 250},
        {"timestamp": 3000, "success": False, "latency_ms": 1200},
        {"timestamp": 4000, "success": True, "latency_ms": 180}
    ]
    res = mod.execute(
        action='summarize_check_history',
        history=history
    )
    assert res['ok'] is True
    assert 'uptime_pct' in res
    assert 'p95_latency_ms' in res
    assert res['uptime_pct'] == 75.0
