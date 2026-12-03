import subprocess
import re

TOOL_SCHEMA = {
    "name": "skill_win_firewall_port_guard",
    "description": "kiểm tra cổng đang mở Windows netstat tìm tiến trình chiếm port, tạo và xóa rule Windows Firewall an toàn",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "parse_netstat_output",
                    "find_port_owner",
                    "build_firewall_rule_cmd"
                ]
            },
            "port": {
                "type": "integer"
            },
            "protocol": {
                "type": "string"
            },
            "direction": {
                "type": "string"
            },
            "mode": {
                "type": "string"
            },
            "rule_name": {
                "type": "string"
            },
            "dry_run": {
                "type": "boolean"
            }
        },
        "required": ["action"]
    }
}

def _run_cmd(cmd: list[str]) -> tuple[int, str, str]:
    result = subprocess.run(cmd, capture_output=True, text=True)
    return result.returncode, result.stdout, result.stderr

def parse_netstat_output(raw_text: str, filter_port: int = 0) -> dict:
    entries = []
    lines = raw_text.strip().splitlines()
    for line in lines:
        if "Proto" in line:
            continue
        parts = re.split(r'\s+', line.strip())
        if len(parts) < 4:
            continue
        try:
            protocol = parts[0]
            local_address = parts[1]
            state = parts[3] if len(parts) > 4 else None
            pid = int(parts[-1])
            port = int(local_address.rsplit(':', 1)[-1])
            if filter_port == 0 or port == filter_port:
                entries.append({
                    "protocol": protocol,
                    "port": port,
                    "pid": pid,
                    "state": state
                })
        except ValueError:
            continue
    return {"ok": True, "entries": entries}

def find_port_owner(port: int) -> dict:
    cmd = ["netstat", "-ano"]
    exit_code, stdout, stderr = _run_cmd(cmd)
    if exit_code != 0:
        return {"ok": False, "error": stderr}
    result = parse_netstat_output(stdout, filter_port=port)
    if not result["ok"]:
        return result
    entries = result["entries"]
    for entry in entries:
        if entry["port"] == port:
            return {"ok": True, "found": True, "pid": entry["pid"], "protocol": entry["protocol"]}
    return {"ok": True, "found": False, "pid": None}

def build_firewall_rule_cmd(rule_name: str, port: int, protocol: str = "TCP", direction: str = "in", mode: str = "allow", dry_run: bool = False) -> dict:
    if not (0 < port <= 65535):
        return {"ok": False, "error": "Invalid port number"}
    
    if mode == "allow":
        action = "allow"
    elif mode == "block":
        action = "block"
    elif mode == "delete":
        action = "delete"
    else:
        return {"ok": False, "error": "Invalid mode"}
    
    if mode == "delete":
        cmd_template = "netsh advfirewall firewall delete rule name={rule_name}"
    else:
        cmd_template = "netsh advfirewall firewall add rule name={rule_name} dir={direction} action={action} protocol={protocol} localport={port}"
    
    cmd = cmd_template.replace("{rule_name}", rule_name).replace("{direction}", direction).replace("{action}", action).replace("{protocol}", protocol).replace("{port}", str(port))
    
    if dry_run:
        return {"ok": True, "dry_run": True, "cmd": cmd.split()}
    
    exit_code, stdout, stderr = _run_cmd(cmd.split())
    if exit_code != 0:
        return {"ok": False, "error": stderr}
    
    return {"ok": True, "dry_run": False, "cmd": cmd.split()}

def execute(action: str = "", **kwargs) -> dict:
    if action == "parse_netstat_output":
        return parse_netstat_output(**kwargs)
    elif action == "find_port_owner":
        return find_port_owner(**kwargs)
    elif action == "build_firewall_rule_cmd":
        return build_firewall_rule_cmd(**kwargs)
    else:
        return {"ok": False, "error": f"Unknown action: {action}"}
