import json

TOOL_SCHEMA = {
    "name": "skill_win_vpn_tailscale_control",
    "description": "Điều khiển VPN Tailscale Windows lấy địa chỉ IP Tailscale bật tắt kết nối và bật tắt Remote Desktop RDP",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "parse_tailscale_status_json",
                    "build_tailscale_cmd",
                    "build_rdp_toggle_cmd"
                ]
            },
            "enable": {
                "type": "boolean"
            },
            "dry_run": {
                "type": "boolean"
            },
            "op": {
                "type": "string"
            },
            "extra_args": {
                "type": "array"
            },
            "json_str": {
                "type": "string"
            }
        },
        "required": [
            "action"
        ]
    }
}

def execute(action: str = "", **kwargs) -> dict:
    action_map = {
        "parse_tailscale_status_json": parse_tailscale_status_json,
        "build_tailscale_cmd": build_tailscale_cmd,
        "build_rdp_toggle_cmd": build_rdp_toggle_cmd
    }
    action_func = action_map.get(action)
    if action_func:
        return action_func(**kwargs)
    else:
        return {"ok": False, "error": "Unknown action"}

def execute_action(action: str = "", **kwargs) -> dict:
    return execute(action, **kwargs)

def parse_tailscale_status_json(json_str: str) -> dict:
    try:
        data = json.loads(json_str)
        self_ips = data.get("Self", {}).get("TailscaleIPs", [])
        return {"ok": True, "self_ips": self_ips}
    except json.JSONDecodeError:
        return {"ok": False, "error": "Invalid JSON"}

def build_tailscale_cmd(op: str, extra_args: list = None, dry_run: bool = False) -> dict:
    if extra_args is None:
        extra_args = []
    command_template = "tailscale {op} {extra_args}"
    command = command_template.replace("{op}", op).replace("{extra_args}", " ".join(extra_args)).strip()
    if dry_run:
        return {"ok": True, "command": command, "dry_run": command}
    else:
        return {"ok": True, "command": command}

def build_rdp_toggle_cmd(enable: bool, dry_run: bool = False) -> dict:
    if enable:
        command = "powershell -Command \"Set-ItemProperty -Path 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server' -Name 'fDenyTSConnections' -Value 0\""
    else:
        command = "powershell -Command \"Set-ItemProperty -Path 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server' -Name 'fDenyTSConnections' -Value 1\""
    if dry_run:
        return {"ok": True, "command": command, "dry_run": command}
    else:
        return {"ok": True, "command": command}
