import os
import json
import hmac
import hashlib
import time
from datetime import datetime, timezone, timedelta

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
            },
            "checkpoint_dir": {"type": "string"},
            "checkpoint_id": {"type": "string"},
            "url": {"type": "string"},
            "step_index": {"type": "integer"},
            "reason": {"type": "string"},
            "ttl_seconds": {"type": "integer"},
            "expires_at": {"type": "string"},
            "resume_token": {"type": "string"},
            "before_url": {"type": "string"},
            "after_url": {"type": "string"},
            "before_cookies": {"type": "array"},
            "after_cookies": {"type": "array"},
            "login_keywords": {"type": "array"},
            "dry_run": {"type": "boolean"}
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

def _create_handover_checkpoint(checkpoint_dir: str, url: str, step_index: int = 1, reason: str = "WebAuthn hardware key verification required", ttl_seconds: int = 300, checkpoint_id: str = None, dry_run: bool = True) -> dict:
    if not dry_run:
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
    if not dry_run:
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
