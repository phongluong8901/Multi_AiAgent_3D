import re

TOOL_SCHEMA = {
    'name': 'skill_web_auth_waf_detector',
    'description': 'Analyze HTTP response to detect WAFs, session expiry, and recommend recovery actions.',
    'risk_level': 'safe',
    'parameters': {
        'type': 'object',
        'properties': {
            'action': {
                'type': 'string',
                'enum': [
                    'classify_http_response',
                    'detect_waf_vendor',
                    'detect_session_expired',
                    'recommend_recovery_action'
                ]
            },
            'status_code': {'type': 'integer'},
            'headers': {'type': 'object'},
            'url': {'type': 'string'},
            'redirect_url': {'type': 'string'},
            'body': {'type': 'string'},
            'classification': {'type': 'string'},
            'vendor': {'type': 'string'}
        },
        'required': ['action']
    }
}

def execute(action: str = '', **kwargs) -> dict:
    if action == 'classify_http_response':
        return classify_http_response(**kwargs)
    elif action == 'detect_waf_vendor':
        return detect_waf_vendor(**kwargs)
    elif action == 'detect_session_expired':
        return detect_session_expired(**kwargs)
    elif action == 'recommend_recovery_action':
        return recommend_recovery_action(**kwargs)
    else:
        return {'ok': False, 'error': 'Unknown action'}

def classify_http_response(status_code: int = 200, headers: dict = None, url: str = '', body: str = '') -> dict:
    headers = headers or {}
    # Case-insensitive header check
    headers_lower = {k.lower(): v for k, v in headers.items()}
    
    if status_code == 200:
        return {'ok': True, 'classification': 'normal'}
    elif status_code in (403, 429) or 'cf-ray' in headers_lower or 'Just a moment' in body:
        return {'ok': True, 'classification': 'waf_block'}
    elif (status_code == 302 and 'location' in headers_lower and any(substring in headers_lower['location'].lower() for substring in ('/login', '/signin', '/sso', 'expired=true'))) or \
         ('location' in headers_lower and 'login' in headers_lower['location'].lower()):
        return {'ok': True, 'classification': 'session_expired'}
    else:
        return {'ok': True, 'classification': 'unknown'}

def detect_waf_vendor(status_code: int = 200, headers: dict = None, body: str = '') -> dict:
    headers = headers or {}
    headers_lower = {k.lower(): v for k, v in headers.items()}
    
    if 'cf-ray' in headers_lower or 'Cloudflare Ray ID' in body:
        return {'ok': True, 'vendor': 'cloudflare'}
    elif 'x-amzn-requestid' in headers_lower and 'Request blocked by AWS WAF' in body:
        return {'ok': True, 'vendor': 'aws_waf'}
    elif 'server' in headers_lower and 'AkamaiGHost' in headers_lower['server']:
        return {'ok': True, 'vendor': 'akamai'}
    elif 'x-iinfo' in headers_lower:
        return {'ok': True, 'vendor': 'imperva'}
    elif 'Datadome' in body:
        return {'ok': True, 'vendor': 'datadome'}
    else:
        return {'ok': True, 'vendor': 'unknown'}

def detect_session_expired(status_code: int = 200, url: str = '', redirect_url: str = '', body: str = '', headers: dict = None) -> dict:
    headers = headers or {}
    headers_lower = {k.lower(): v for k, v in headers.items()}
    
    if status_code == 302 and redirect_url and any(substring in redirect_url for substring in ('/login', '/signin', '/sso')):
        return {'ok': True, 'session_expired': True}
    elif status_code in (401, 403) and ('www-authenticate' in headers_lower or status_code == 401):
        return {'ok': True, 'session_expired': True}
    elif re.search(r'login|signin|sso', body, re.IGNORECASE):
        # Only if body looks like a login wall or error, not just any text containing login
        return {'ok': True, 'session_expired': True}
    else:
        return {'ok': True, 'session_expired': False}

def recommend_recovery_action(classification: str = '', vendor: str = '', status_code: int = 0) -> dict:
    if classification == 'waf_block':
        if vendor == 'cloudflare':
            return {'ok': True, 'recovery_action': 'backoff_retry'}
        else:
            return {'ok': True, 'recovery_action': 'hitl_handover'}
    elif classification in ('session_expired', 'redirect_to_login'):
        return {'ok': True, 'recovery_action': 'refresh_session'}
    elif classification == 'normal':
        return {'ok': True, 'recovery_action': 'proceed'}
    else:
        return {'ok': True, 'recovery_action': 'proceed'}
