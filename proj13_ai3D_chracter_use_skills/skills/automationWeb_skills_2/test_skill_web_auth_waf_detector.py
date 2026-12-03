import pytest
import skill_web_auth_waf_detector as mod

def test_tool_schema_contract():
    """Verify TOOL_SCHEMA structure, prefix, and required actions."""
    schema = mod.TOOL_SCHEMA
    assert schema['name'] == 'skill_web_auth_waf_detector'
    
    params = schema['parameters']
    assert params['type'] == 'object'
    assert 'action' in params['required']
    
    action_enum = params['properties']['action']['enum']
    expected_actions = [
        'classify_http_response',
        'detect_waf_vendor',
        'detect_session_expired',
        'recommend_recovery_action'
    ]
    for act in expected_actions:
        assert act in action_enum

def test_unknown_action():
    """Ensure unknown actions return an error dict with 'ok': False."""
    res = mod.execute(action='invalid_xyz')
    assert isinstance(res, dict)
    assert res.get('ok') is False
    assert 'error' in res or 'message' in res

def test_classify_http_response_happy_and_edge():
    """Test classifying normal, WAF-blocked, and expired session responses."""
    # Normal response
    res_normal = mod.execute(
        action='classify_http_response',
        status_code=200,
        headers={'content-type': 'text/html'},
        url='https://example.com/dashboard',
        body='Welcome to your dashboard!'
    )
    assert isinstance(res_normal, dict)
    assert res_normal.get('ok') is True
    assert res_normal.get('classification') == 'normal'

    # WAF response
    res_waf = mod.execute(
        action='classify_http_response',
        status_code=403,
        headers={'cf-ray': '12345abcdef'},
        url='https://example.com/protected',
        body='Just a moment... Checking your browser before accessing'
    )
    assert res_waf.get('ok') is True
    assert res_waf.get('classification') in ('waf_block', 'challenge')

    # Session expired response
    res_expired = mod.execute(
        action='classify_http_response',
        status_code=302,
        headers={'location': '/login?expired=true'},
        url='https://example.com/settings',
        body='Redirecting to login'
    )
    assert res_expired.get('ok') is True
    assert res_expired.get('classification') in ('session_expired', 'redirect_to_login')

def test_detect_waf_vendor():
    """Test detecting various WAF and anti-bot vendors."""
    # Cloudflare detection
    res_cf = mod.execute(
        action='detect_waf_vendor',
        status_code=403,
        headers={'cf-ray': 'abc123xyz'},
        body='Cloudflare Ray ID: abc123xyz - Please complete the security check'
    )
    assert res_cf.get('ok') is True
    assert res_cf.get('vendor') == 'cloudflare'

    # AWS WAF detection
    res_aws = mod.execute(
        action='detect_waf_vendor',
        status_code=403,
        headers={'x-amzn-requestid': 'req-12345'},
        body='Request blocked by AWS WAF'
    )
    assert res_aws.get('ok') is True
    assert res_aws.get('vendor') == 'aws_waf'

    # Clean response (no WAF)
    res_none = mod.execute(
        action='detect_waf_vendor',
        status_code=200,
        headers={'content-type': 'text/html'},
        body='Hello world'
    )
    assert res_none.get('ok') is True
    assert res_none.get('vendor') in (None, 'none', 'unknown')

def test_detect_session_expired():
    """Test detecting silent session expiry, login walls, and 401/403 states."""
    # Redirect to login URL
    res_redirect = mod.execute(
        action='detect_session_expired',
        status_code=302,
        url='https://example.com/dashboard',
        redirect_url='https://example.com/signin?next=/dashboard',
        body=''
    )
    assert res_redirect.get('ok') is True
    assert res_redirect.get('session_expired') is True

    # 401 Unauthorized
    res_401 = mod.execute(
        action='detect_session_expired',
        status_code=401,
        headers={'www-authenticate': 'Bearer realm="api"'},
        url='https://example.com/api/data',
        body='Token expired'
    )
    assert res_401.get('ok') is True
    assert res_401.get('session_expired') is True

    # Active session
    res_active = mod.execute(
        action='detect_session_expired',
        status_code=200,
        url='https://example.com/dashboard',
        body='Welcome back, User!'
    )
    assert res_active.get('ok') is True
    assert res_active.get('session_expired') is False

def test_recommend_recovery_action():
    """Test recommending deterministic recovery actions based on classifications."""
    # Cloudflare block -> backoff_retry or hitl_handover
    res_rec_waf = mod.execute(
        action='recommend_recovery_action',
        classification='waf_block',
        vendor='cloudflare',
        status_code=403
    )
    assert res_rec_waf.get('ok') is True
    assert res_rec_waf.get('recovery_action') in ('backoff_retry', 'hitl_handover')

    # Session expired -> refresh_session
    res_rec_exp = mod.execute(
        action='recommend_recovery_action',
        classification='session_expired',
        status_code=401
    )
    assert res_rec_exp.get('ok') is True
    assert res_rec_exp.get('recovery_action') == 'refresh_session'

    # Normal -> proceed
    res_rec_norm = mod.execute(
        action='recommend_recovery_action',
        classification='normal',
        status_code=200
    )
    assert res_rec_norm.get('ok') is True
    assert res_rec_norm.get('recovery_action') == 'proceed'
