import subprocess
import re

TOOL_SCHEMA = {
    "name": "skill_win_user_session_control",
    "description": "Quản lý phiên đăng nhập Windows: query user, khóa màn hình (lock workstation), logoff, kiểm tra quyền nhóm Administrators",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "parse_query_user_output",
                    "check_admin_group_membership",
                    "build_session_action_cmd"
                ]
            },
            "raw_text": {"type": "string"},
            "whoami_groups_text": {"type": "string"},
            "op": {"type": "string"},
            "session_id": {"type": "string"},
            "dry_run": {"type": "boolean"}
        },
        "required": ["action"]
    }
}

def execute(action: str = "", **kwargs) -> dict:
    if action == "parse_query_user_output":
        return parse_query_user_output(kwargs.get("raw_text", ""))
    elif action == "check_admin_group_membership":
        return check_admin_group_membership(kwargs.get("whoami_groups_text", ""))
    elif action == "build_session_action_cmd":
        return build_session_action_cmd(kwargs.get("op", ""), kwargs.get("session_id", ""), kwargs.get("dry_run", True))
    else:
        return {"ok": False, "error": "Unknown action"}

def run_action(action: str, params: dict) -> dict:
    return execute(action, **params)

def parse_query_user_output(raw_text: str) -> dict:
    lines = raw_text.strip().split("\n")
    header_line = lines[0]
    
    # Define standard query user header positions or parse using fixed widths/regex
    # Alternatively, map columns based on known header offsets or positions
    # Standard query user output columns: USERNAME, SESSIONNAME, ID, STATE, IDLE TIME, LOGON TIME
    # SESSIONNAME might be empty (spaces). Let's use regex to parse columns reliably or split handling empty sessionname.
    
    sessions = []
    for line in lines[1:]:
        if not line.strip():
            continue
        cleaned_line = line.lstrip(">").rstrip()
        
        # Windows query user typically has fixed column widths or specific spacing:
        # USERNAME: up to ~20 chars
        # SESSIONNAME: up to ~18 chars
        # ID: numeric
        # STATE: Disc/Active
        # IDLE TIME: ...
        # LOGON TIME: ...
        
        # Let's parse by finding the ID (numeric token)
        parts = cleaned_line.split()
        # If SESSIONNAME is missing, parts might look like: ['admin', '1', 'Disc', '.', '2023-10-25', '10:00']
        # If SESSIONNAME is present: ['john_doe', 'console', '2', 'Active', '1', '2023-10-25', '11:30']
        
        username = parts[0]
        # Check if parts[1] is a digit (meaning session name is empty)
        if parts[1].isdigit():
            sessionname = ""
            session_id = parts[1]
            state = parts[2]
            idle_time = parts[3]
            logon_time = " ".join(parts[4:])
        else:
            sessionname = parts[1]
            session_id = parts[2]
            state = parts[3]
            idle_time = parts[4]
            logon_time = " ".join(parts[5:])
            
        sessions.append({
            "username": username,
            "sessionname": sessionname,
            "id": session_id,
            "state": state,
            "idle time": idle_time,
            "logon time": logon_time
        })
        
    return {"ok": True, "sessions": sessions}

def check_admin_group_membership(whoami_groups_text: str) -> dict:
    is_admin = "BUILTIN\\Administrators" in whoami_groups_text
    return {"ok": True, "is_admin": is_admin}

def build_session_action_cmd(op: str, session_id: str, dry_run: bool) -> dict:
    if op not in ["lock", "logoff", "disconnect"]:
        return {"ok": False, "error": "Unsupported operation"}
    
    if op == "lock":
        command = "rundll32.exe user32.dll,LockWorkStation"
    elif op == "logoff":
        command = f"logoff {session_id}"
    elif op == "disconnect":
        command = f"tsdiscon {session_id}"
    
    if dry_run:
        return {"ok": True, "dry_run": True, "command": command}
    
    try:
        subprocess.run(command, shell=True, check=True)
        return {"ok": True}
    except subprocess.CalledProcessError as e:
        return {"ok": False, "error": str(e)}
