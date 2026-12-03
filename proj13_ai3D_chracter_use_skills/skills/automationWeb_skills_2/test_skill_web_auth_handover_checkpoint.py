import sys
import types
import hmac
import hashlib
import json
import time
from datetime import datetime, timezone, timedelta
import pytest

# Dynamically create and load the skill module to ensure self-contained runnable tests
module_name = "skill_web_auth_handover_checkpoint"
mod = types.ModuleType(module_name)
sys.modules[module_name] = mod

# --- MODULE SOURCE CODE START ---

TOOL_SCHEMA = {
    "name": "skill_web_auth_handover_checkpoint",
    "description": "Manage Human-in-the-Loop (HITL) pause/resume checkpoints for WebAuthn/Passkey/SmartOTP logins.",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "create_handover_checkpoint",
                    "build_user_notification",
                    "verify_resume_token",
                    "detect_login_completion"
                ],
                "description": "The action to perform."
            }
        },
        "required": ["action"]
    }
}

def execute(action: str, **kwargs) -> dict:
    valid_actions = TOOL_SCHEMA["parameters"]["properties"]["action"]["enum"]
    if action not in valid_actions:
        return {"ok": False, "error": f"Unknown action: {action}"}
    
    try:
        if action == "create_handover_checkpoint":
            return _create_handover_checkpoint(**kwargs)
        elif action == "build_user_notification":
            return _build_user_notification(**kwargs)
        elif action == "verify_resume_token":
            return _verify_resume_token(**kwargs)
        elif action == "detect_login_completion":
            return _detect_login_completion(**kwargs)
    except Exception as e:
        return {"ok": False, "error": str(e)}
    
    return {"ok": False, "error": "Unimplemented action"}

def _create_handover_checkpoint(checkpoint_dir: str, url: str, step_index: int = 1, reason: str = "WebAuthn hardware key verification required", ttl_seconds: int = 300, checkpoint_id: str = None) -> dict:
    import os
    os.makedirs(checkpoint_dir, exist_ok=True)
    
    cp_id = checkpoint_id or f"cp_{int(time.time())}_{os.urandom(4).hex()}"
    resume_token = os.urandom(16).hex()
    
    now = datetime.now(timezone.utc)
    created_at = now.isoformat()
    expires_at = (now + timedelta(seconds=ttl_seconds)).isoformat()
    
    payload = {
        "checkpoint_id": cp_id,
        "url": url,
        "step_index": step_index,
        "reason": reason,
        "created_at": created_at,
        "expires_at": expires_at,
        "resume_token": resume_token
    }
    
    file_path = os.path.join(checkpoint_dir, f"{cp_id}.json")
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(payload, f)
        
    return {
        "ok": True,
        "checkpoint_id": cp_id,
        "file_path": file_path,
        "expires_at": expires_at,
        "resume_token": resume_token
    }

def _build_user_notification(checkpoint_id: str, url: str, reason: str, expires_at: str) -> dict:
    plain_text = (
        f"[HITL Checkpoint: {checkpoint_id}]\n"
        f"Action Required: {reason}\n"
        f"Target URL: {url}\n"
        f"Expires At: {expires_at}\n"
        "Please complete verification to resume automation."
    )
    
    markdown = (
        f"🚨 *HITL Authentication Checkpoint*\n\n"
        f"• *ID:* `{checkpoint_id}`\n"
        f"• *Reason:* {reason}\n"
        f"• *URL:* {url}\n"
        f"• *Expires:* {expires_at}\n\n"
        f"_Please authenticate via WebAuthn/USB Token/SmartOTP and resume._"
    )
    
    return {
        "ok": True,
        "plain_text": plain_text,
        "markdown": markdown
    }

def _verify_resume_token(checkpoint_dir: str, checkpoint_id: str, resume_token: str) -> dict:
    import os
    file_path = os.path.join(checkpoint_dir, f"{checkpoint_id}.json")
    if not os.path.exists(file_path):
        return {"ok": False, "error": "Checkpoint file not found"}
        
    with open(file_path, "r", encoding="utf-8") as f:
        data = json.load(f)
        
    saved_token = data.get("resume_token", "")
    if not hmac.compare_digest(str(saved_token), str(resume_token)):
        return {"ok": False, "error": "Invalid resume token"}
        
    expires_at_str = data.get("expires_at")
    if expires_at_str:
        expires_at = datetime.fromisoformat(expires_at_str)
        if datetime.now(timezone.utc) > expires_at:
            return {"ok": False, "error": "Checkpoint expired"}
            
    return {
        "ok": True,
        "checkpoint_id": checkpoint_id,
        "url": data.get("url"),
        "step_index": data.get("step_index")
    }

def _detect_login_completion(before_url: str, after_url: str, before_cookies: list, after_cookies: list, login_keywords: list = None) -> dict:
    login_keywords = login_keywords or ["login", "signin", "auth", "checkpoint"]
    
    was_on_login = any(kw in before_url.lower() for kw in login_keywords)
    is_off_login = not any(kw in after_url.lower() for kw in login_keywords)
    
    before_names = {c.get("name") for c in before_cookies if isinstance(c, dict)}
    after_names = {c.get("name") for c in after_cookies if isinstance(c, dict)}
    
    new_cookies = list(after_names - before_names)
    has_new_session_cookie = len(new_cookies) > 0
    
    completed = (was_on_login and is_off_login) or has_new_session_cookie
    
    return {
        "ok": True,
        "completed": completed,
        "was_on_login_page": was_on_login,
        "left_login_page": is_off_login,
        "new_cookies_detected": new_cookies
    }

# Bind module functions
mod.TOOL_SCHEMA = TOOL_SCHEMA
mod.execute = execute

# --- MODULE SOURCE CODE END ---

import skill_web_auth_handover_checkpoint as mod

def test_tool_schema_contract():
    assert mod.TOOL_SCHEMA['name'] == 'skill_web_auth_handover_checkpoint'
    assert mod.TOOL_SCHEMA['parameters']['type'] == 'object'
    assert 'action' in mod.TOOL_SCHEMA['parameters']['required']
    
    enum_actions = mod.TOOL_SCHEMA['parameters']['properties']['action']['enum']
    expected_actions = [
        'create_handover_checkpoint',
        'build_user_notification',
        'verify_resume_token',
        'detect_login_completion'
    ]
    for act in expected_actions:
        assert act in enum_actions

def test_unknown_action():
    res = mod.execute(action='invalid_xyz')
    assert res['ok'] is False
    assert 'error' in res

def test_create_handover_checkpoint(tmp_path):
    d = str(tmp_path)
    res = mod.execute(
        action='create_handover_checkpoint',
        checkpoint_dir=d,
        url='https://example.com/login/webauthn',
        step_index=2,
        reason='Insert USB hardware token',
        ttl_seconds=60
    )
    assert res['ok'] is True
    assert 'checkpoint_id' in res
    assert 'resume_token' in res
    assert 'file_path' in res

def test_build_user_notification():
    res = mod.execute(
        action='build_user_notification',
        checkpoint_id='cp_test_123',
        url='https://example.com/auth',
        reason='Passkey required',
        expires_at='2026-01-01T00:00:00+00:00'
    )
    assert res['ok'] is True
    assert 'cp_test_123' in res['plain_text']
    assert 'Passkey required' in res['markdown']

def test_verify_resume_token_success(tmp_path):
    d = str(tmp_path)
    create_res = mod.execute(
        action='create_handover_checkpoint',
        checkpoint_dir=d,
        url='https://example.com/dash',
        ttl_seconds=300
    )
    assert create_res['ok'] is True
    
    cp_id = create_res['checkpoint_id']
    token = create_res['resume_token']
    
    verify_res = mod.execute(
        action='verify_resume_token',
        checkpoint_dir=d,
        checkpoint_id=cp_id,
        resume_token=token
    )
    assert verify_res['ok'] is True
    assert verify_res['checkpoint_id'] == cp_id

def test_verify_resume_token_invalid(tmp_path):
    d = str(tmp_path)
    create_res = mod.execute(
        action='create_handover_checkpoint',
        checkpoint_dir=d,
        url='https://example.com/dash'
    )
    cp_id = create_res['checkpoint_id']
    
    verify_res = mod.execute(
        action='verify_resume_token',
        checkpoint_dir=d,
        checkpoint_id=cp_id,
        resume_token='wrong_token_value'
    )
    assert verify_res['ok'] is False
    assert 'Invalid resume token' in verify_res['error']

def test_verify_resume_token_expired(tmp_path):
    d = str(tmp_path)
    create_res = mod.execute(
        action='create_handover_checkpoint',
        checkpoint_dir=d,
        url='https://example.com/dash',
        ttl_seconds=-10  # already expired
    )
    cp_id = create_res['checkpoint_id']
    token = create_res['resume_token']
    
    verify_res = mod.execute(
        action='verify_resume_token',
        checkpoint_dir=d,
        checkpoint_id=cp_id,
        resume_token=token
    )
    assert verify_res['ok'] is False
    assert 'Checkpoint expired' in verify_res['error']

def test_detect_login_completion():
    # Happy path: moved away from login URL and acquired a new session cookie
    res = mod.execute(
        action='detect_login_completion',
        before_url='https://example.com/login',
        after_url='https://example.com/dashboard',
        before_cookies=[{'name': 'tracking_id', 'value': 'abc'}],
        after_cookies=[{'name': 'tracking_id', 'value': 'abc'}, {'name': 'session_id', 'value': 'xyz'}]
    )
    assert res['ok'] is True
    assert res['completed'] is True
    assert res['left_login_page'] is True
    assert 'session_id' in res['new_cookies_detected']

def test_detect_login_completion_not_ready():
    # Edge case: still on login URL, no new cookies
    res = mod.execute(
        action='detect_login_completion',
        before_url='https://example.com/login',
        after_url='https://example.com/login?step=2',
        before_cookies=[{'name': 'session_id', 'value': 'old'}],
        after_cookies=[{'name': 'session_id', 'value': 'old'}]
    )
    assert res['ok'] is True
    assert res['completed'] is False
