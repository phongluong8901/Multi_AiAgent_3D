import json
import re
from datetime import datetime
from typing import Any, Dict, List, Optional

TOOL_SCHEMA = {
    "name": "skill_chrome_auth_session_vault",
    "description": "Manage Playwright/Chrome storage_state.json (cookies + origins/localStorage): inspect domains and token counts, detect expired or expiring cookies against a timestamp, redact/mask sensitive cookie/JWT/Bearer values safely for logs, and merge two storage_state dicts cleanly.",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "inspect_storage_state",
                    "check_cookie_expiry",
                    "mask_sensitive_tokens",
                    "merge_storage_states",
                ],
            },
            "storage_state": {"type": "object"},
            "storage_state_1": {"type": "object"},
            "storage_state_2": {"type": "object"},
            "current_time": {"type": "integer"},
        },
        "required": ["action"],
    },
}

def execute(action: str = '', **kwargs) -> dict:
    if action == "inspect_storage_state":
        return inspect_storage_state(kwargs.get("storage_state"))
    elif action == "check_cookie_expiry":
        return check_cookie_expiry(kwargs.get("storage_state"), kwargs.get("current_time"))
    elif action == "mask_sensitive_tokens":
        return mask_sensitive_tokens(kwargs.get("storage_state"))
    elif action == "merge_storage_states":
        return merge_storage_states(kwargs.get("storage_state_1"), kwargs.get("storage_state_2"))
    else:
        return {'ok': False, 'error': 'Unknown action'}

def inspect_storage_state(storage_state: Optional[Dict[str, Any]]) -> dict:
    if not isinstance(storage_state, dict):
        return {'ok': False, 'error': 'Invalid storage_state format'}
    
    domains = set()
    cookie_count = 0
    origin_count = 0

    if 'cookies' in storage_state:
        cookie_count = len(storage_state['cookies'])
        for cookie in storage_state['cookies']:
            domains.add(cookie.get('domain', ''))

    if 'origins' in storage_state:
        origin_count = len(storage_state['origins'])
        for origin in storage_state['origins']:
            domains.add(origin.get('origin', '').split('://')[-1])

    return {
        'ok': True,
        'domains': list(domains),
        'cookie_count': cookie_count,
        'origin_count': origin_count,
    }

def check_cookie_expiry(storage_state: Optional[Dict[str, Any]], current_time: Optional[int]) -> dict:
    if not isinstance(storage_state, dict) or current_time is None:
        return {'ok': False, 'error': 'Invalid input'}

    expired_cookies = []
    if 'cookies' in storage_state:
        for cookie in storage_state['cookies']:
            if cookie.get('expires', 0) != -1 and cookie['expires'] < current_time:
                expired_cookies.append(cookie)

    return {
        'ok': True,
        'expired_cookies': expired_cookies,
    }

def mask_sensitive_tokens(storage_state: Optional[Dict[str, Any]]) -> dict:
    if not isinstance(storage_state, dict):
        return {'ok': False, 'error': 'Invalid storage_state format'}

    def mask_value(value: str) -> str:
        if re.search(r'Bearer\s+[\w.-]+', value) or re.search(r'[\w.-]+\.[\w.-]+\.[\w.-]+', value):
            return '[MASKED]'
        return value

    if 'cookies' in storage_state:
        for cookie in storage_state['cookies']:
            cookie['value'] = mask_value(cookie['value'])

    if 'origins' in storage_state:
        for origin in storage_state['origins']:
            for item in origin.get('localStorage', []):
                item['value'] = mask_value(item['value'])

    return {
        'ok': True,
        'storage_state': storage_state,
    }

def merge_storage_states(storage_state_1: Optional[Dict[str, Any]], storage_state_2: Optional[Dict[str, Any]]) -> dict:
    if storage_state_1 is None:
        storage_state_1 = {}
    if storage_state_2 is None:
        storage_state_2 = {}

    if not isinstance(storage_state_1, dict) or not isinstance(storage_state_2, dict):
        return {'ok': False, 'error': 'Invalid storage_state format'}

    merged_cookies = {}
    for cookie in storage_state_1.get('cookies', []) + storage_state_2.get('cookies', []):
        key = (cookie['name'], cookie['domain'], cookie.get('path', '/'))
        merged_cookies[key] = cookie

    merged_origins = {origin['origin']: origin for origin in storage_state_1.get('origins', [])}
    for origin in storage_state_2.get('origins', []):
        if origin['origin'] in merged_origins:
            merged_origins[origin['origin']]['localStorage'].extend(origin['localStorage'])
        else:
            merged_origins[origin['origin']] = origin

    return {
        'ok': True,
        'storage_state': {
            'cookies': list(merged_cookies.values()),
            'origins': list(merged_origins.values()),
        },
    }
