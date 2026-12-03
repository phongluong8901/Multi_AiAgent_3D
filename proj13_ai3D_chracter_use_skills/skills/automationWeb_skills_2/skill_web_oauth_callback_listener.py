import base64
import hmac
import hashlib
import secrets
import urllib.parse
from typing import Any, Dict

TOOL_SCHEMA = {
    "name": "skill_web_oauth_callback_listener",
    "description": "Support OAuth2/OIDC automation flows cleanly: generate RFC 7636 PKCE code_verifier & S256 code_challenge, build authorization URLs with state/scope/redirect_uri, parse callback URLs for code/error/state, and verify state using constant-time comparison (hmac.compare_digest).",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "generate_pkce_pair",
                    "build_authorize_url",
                    "parse_callback_url",
                    "verify_state_nonce",
                ],
            },
            "auth_endpoint": {"type": "string"},
            "client_id": {"type": "string"},
            "redirect_uri": {"type": "string"},
            "state": {"type": "string"},
            "code_challenge": {"type": "string"},
            "code_challenge_method": {"type": "string"},
            "scope": {"type": "string"},
            "callback_url": {"type": "string"},
            "expected_state": {"type": "string"},
            "received_state": {"type": "string"},
        },
        "required": ["action"],
    },
}

def execute(action: str = '', **kwargs) -> Dict[str, Any]:
    if action == "generate_pkce_pair":
        return generate_pkce_pair()
    elif action == "build_authorize_url":
        return build_authorize_url(**kwargs)
    elif action == "parse_callback_url":
        return parse_callback_url(**kwargs)
    elif action == "verify_state_nonce":
        return verify_state_nonce(**kwargs)
    else:
        return {'ok': False, 'error': 'Unknown action'}

def generate_pkce_pair() -> Dict[str, Any]:
    code_verifier = secrets.token_urlsafe(32)
    code_challenge = hashlib.sha256(code_verifier.encode('utf-8')).digest()
    code_challenge = base64.urlsafe_b64encode(code_challenge).decode('utf-8').rstrip('=')
    return {
        'ok': True,
        'code_verifier': code_verifier,
        'code_challenge': code_challenge,
        'code_challenge_method': 'S256'
    }

def build_authorize_url(auth_endpoint: str, client_id: str, redirect_uri: str, state: str, code_challenge: str, code_challenge_method: str, scope: str) -> Dict[str, Any]:
    params = {
        'response_type': 'code',
        'client_id': client_id,
        'redirect_uri': redirect_uri,
        'state': state,
        'scope': scope,
        'code_challenge': code_challenge,
        'code_challenge_method': code_challenge_method,
    }
    query_string = urllib.parse.urlencode(params)
    authorize_url = f"{auth_endpoint}?{query_string}"
    return {'ok': True, 'authorize_url': authorize_url}

def parse_callback_url(callback_url: str) -> Dict[str, Any]:
    parsed_url = urllib.parse.urlparse(callback_url)
    query_params = urllib.parse.parse_qs(parsed_url.query)
    if 'error' in query_params:
        return {
            'ok': False,
            'error': query_params['error'][0],
            'error_description': query_params.get('error_description', [''])[0],
            'state': query_params.get('state', [''])[0],
        }
    else:
        return {
            'ok': True,
            'code': query_params['code'][0],
            'state': query_params['state'][0],
        }

def verify_state_nonce(expected_state: str, received_state: str) -> Dict[str, Any]:
    valid = hmac.compare_digest(expected_state, received_state)
    return {'ok': True, 'valid': valid}
