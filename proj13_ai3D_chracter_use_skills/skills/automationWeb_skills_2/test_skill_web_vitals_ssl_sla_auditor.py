import pytest
import skill_web_vitals_ssl_sla_auditor as mod

def test_tool_schema_contract():
    assert mod.TOOL_SCHEMA['name'] == 'skill_web_vitals_ssl_sla_auditor'
    params = mod.TOOL_SCHEMA['parameters']
    assert params['type'] == 'object'
    assert 'action' in params['required']
    
    actions = params['properties']['action']['enum']
    expected_actions = [
        'evaluate_web_vitals',
        'audit_security_headers',
        'check_ssl_expiry_days',
        'compute_sla_health_score'
    ]
    for act in expected_actions:
        assert act in actions

def test_unknown_action():
    res = mod.execute(action='invalid_xyz')
    assert res['ok'] is False

def test_evaluate_web_vitals():
    # Good vitals
    res_good = mod.execute(
        action='evaluate_web_vitals',
        lcp_ms=2000,
        cls=0.05,
        inp_ms=100,
        ttfb_ms=600
    )
    assert res_good['ok'] is True
    assert 'grades' in res_good
    assert res_good['grades']['lcp'] == 'good'
    assert res_good['grades']['cls'] == 'good'
    assert res_good['grades']['inp'] == 'good'
    assert res_good['grades']['ttfb'] == 'good'

    # Poor vitals / needs improvement
    res_poor = mod.execute(
        action='evaluate_web_vitals',
        lcp_ms=4500,
        cls=0.3,
        inp_ms=300,
        ttfb_ms=1000
    )
    assert res_poor['ok'] is True
    assert res_poor['grades']['lcp'] == 'poor'
    assert res_poor['grades']['cls'] == 'poor'
    assert res_poor['grades']['inp'] == 'poor'
    assert res_poor['grades']['ttfb'] == 'poor'

def test_audit_security_headers():
    headers = {
        'Strict-Transport-Security': 'max-age=31536000',
        'Content-Security-Policy': "default-src 'self'",
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer'
    }
    res = mod.execute(action='audit_security_headers', headers=headers)
    assert res['ok'] is True
    assert 'audit_results' in res
    assert res['audit_results']['Strict-Transport-Security']['present'] is True

    # Missing headers
    res_empty = mod.execute(action='audit_security_headers', headers={})
    assert res_empty['ok'] is True
    assert res_empty['audit_results']['X-Frame-Options']['present'] is False

def test_check_ssl_expiry_days():
    from datetime import datetime, timedelta, timezone
    
    # Future expiry date 50 days from now
    future_date = (datetime.now(timezone.utc) + timedelta(days=50)).isoformat()
    res = mod.execute(action='check_ssl_expiry_days', expiry_date=future_date)
    assert res['ok'] is True
    assert 'days_remaining' in res
    assert res['days_remaining'] >= 49
    assert 'warning' in res

def test_compute_sla_health_score():
    res = mod.execute(
        action='compute_sla_health_score',
        uptime_percentage=99.95,
        avg_latency_ms=150,
        error_rate_percentage=0.01
    )
    assert res['ok'] is True
    assert 'health_score' in res
    assert 0 <= res['health_score'] <= 100
    assert 'severity' in res
