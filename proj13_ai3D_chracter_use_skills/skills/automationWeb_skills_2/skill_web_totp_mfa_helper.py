import base64
import hmac
import hashlib
import struct
import re
import urllib.parse
from datetime import datetime, timedelta

TOOL_SCHEMA = {
    'name': 'skill_web_totp_mfa_helper',
    'description': 'Pure-stdlib RFC 6238 TOTP / MFA helpers for automated login flows.',
    'risk_level': 'confirm',
    'parameters': {
        'type': 'object',
        'properties': {
            'action': {
                'type': 'string',
                'enum': ['generate_totp_code', 'parse_otpauth_uri', 'extract_otp_from_text', 'verify_totp_window']
            },
            'secret': {'type': 'string'},
            'digits': {'type': 'integer'},
            'uri': {'type': 'string'},
            'text': {'type': 'string'},
            'code': {'type': 'string'},
            'window': {'type': 'integer'},
            'timestamp': {'type': 'integer'}
        },
        'required': ['action']
    }
}

def _generate_totp_code(secret: str, digits: int = 6, period: int = 30, timestamp: int = None) -> dict:
    if timestamp is None:
        timestamp = int(datetime.now().timestamp())
    secret_bytes = base64.b32decode(secret.upper() + '=' * ((8 - len(secret)) % 8))
    time_steps = timestamp // period
    time_bytes = struct.pack('>Q', time_steps)
    hmac_digest = hmac.new(secret_bytes, time_bytes, hashlib.sha1).digest()
    offset = hmac_digest[-1] & 0x0f
    truncated_hash = struct.unpack('>I', hmac_digest[offset:offset+4])[0] & 0x7fffffff
    code = str(truncated_hash % (10 ** digits)).zfill(digits)
    remaining_seconds = period - (timestamp % period)
    return {'ok': True, 'code': code, 'remaining_seconds': remaining_seconds}

def _parse_otpauth_uri(uri: str) -> dict:
    parsed_uri = urllib.parse.urlparse(uri)
    if parsed_uri.scheme != 'otpauth' or parsed_uri.netloc != 'totp':
        return {'ok': False, 'error': 'Invalid URI scheme or netloc'}
    account = parsed_uri.path.lstrip('/')
    if ':' in account:
        issuer, account = account.split(':', 1)
    else:
        issuer = None
    query_params = urllib.parse.parse_qs(parsed_uri.query)
    secret = query_params.get('secret', [None])[0]
    digits = int(query_params.get('digits', ['6'])[0])
    period = int(query_params.get('period', ['30'])[0])
    algorithm = query_params.get('algorithm', ['SHA1'])[0].upper()
    if not secret:
        return {'ok': False, 'error': 'Missing secret in URI'}
    return {
        'ok': True,
        'issuer': issuer,
        'account': account,
        'secret': secret,
        'digits': digits,
        'period': period,
        'algorithm': algorithm
    }

def _extract_otp_from_text(text: str) -> dict:
    match = re.search(r'\b(\d{4,8})\b', text)
    if match:
        return {'ok': True, 'code': match.group(0)}
    return {'ok': False, 'error': 'No OTP code found in text'}

def _verify_totp_window(secret: str, code: str, window: int = 1, period: int = 30, timestamp: int = None) -> dict:
    if timestamp is None:
        timestamp = int(datetime.now().timestamp())
    for step in range(-window, window + 1):
        expected_code = _generate_totp_code(secret, digits=len(code), period=period, timestamp=timestamp + step * period)['code']
        if hmac.compare_digest(expected_code, code):
            return {'ok': True}
    return {'ok': False, 'error': 'Invalid TOTP code'}

def execute(action: str = '', **kwargs) -> dict:
    if action == 'generate_totp_code':
        return _generate_totp_code(**kwargs)
    elif action == 'parse_otpauth_uri':
        return _parse_otpauth_uri(**kwargs)
    elif action == 'extract_otp_from_text':
        return _extract_otp_from_text(**kwargs)
    elif action == 'verify_totp_window':
        return _verify_totp_window(**kwargs)
    else:
        return {'ok': False, 'error': 'Unknown action'}
