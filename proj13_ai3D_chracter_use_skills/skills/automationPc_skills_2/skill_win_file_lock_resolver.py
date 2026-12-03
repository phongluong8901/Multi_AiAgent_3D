import os
import re
import subprocess

TOOL_SCHEMA = {
    "name": "skill_win_file_lock_resolver",
    "description": "Tìm tiến trình đang khóa file thư mục Windows lỗi file is open in another program giải phóng file bị lock an toàn",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "build_find_lock_cmd",
                    "parse_handle_output",
                    "plan_unlock_actions"
                ]
            },
            "target_path": {"type": "string"},
            "raw_text": {"type": "string"},
            "locks": {"type": "array", "items": {"type": "object"}},
            "allow_kill": {"type": "boolean"},
            "dry_run": {"type": "boolean"}
        },
        "required": ["action"]
    }
}

def execute(action: str = "", **kwargs) -> dict:
    if action == "build_find_lock_cmd":
        return build_find_lock_cmd(**kwargs)
    elif action == "parse_handle_output":
        return parse_handle_output(**kwargs)
    elif action == "plan_unlock_actions":
        return plan_unlock_actions(**kwargs)
    else:
        return {"ok": False, "error": "Unknown action"}

def build_find_lock_cmd(target_path: str = "") -> dict:
    if not target_path:
        return {"ok": False, "error": "target_path is required"}
    cmd_template = 'handle.exe {target_path} 2>&1'
    cmd = cmd_template.replace("{target_path}", target_path)
    return {"ok": True, "data": {"cmd": cmd}}

def parse_handle_output(raw_text: str = "") -> dict:
    if not raw_text:
        return {"ok": False, "error": "raw_text is required"}
    locks = []
    lines = raw_text.splitlines()
    for line in lines:
        match = re.match(r'^(.+?) pid: (\d+) type: File .+: (.+)$', line)
        if match:
            process, pid, path = match.groups()
            locks.append({"process": process, "pid": int(pid), "path": path})
    return {"ok": True, "data": {"locks": locks}}

def plan_unlock_actions(locks: list = [], allow_kill: bool = False, dry_run: bool = False) -> dict:
    if not locks:
        return {"ok": False, "error": "locks is required"}
    plans = []
    for lock in locks:
        pid = lock["pid"]
        process = lock["process"]
        if pid <= 4 or process.lower() in ["system", "csrss.exe", "wininit.exe"]:
            plans.append({"pid": pid, "process": process, "action": "warn"})
        else:
            action = "kill" if allow_kill and not dry_run else "plan_kill"
            plans.append({"pid": pid, "process": process, "action": action})
    return {"ok": True, "data": {"plans": plans}}

def run(params: dict) -> dict:
    action = params.get("action", "")
    return execute(action, **{k: v for k, v in params.items() if k != "action"})
