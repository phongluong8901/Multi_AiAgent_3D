import os
import re

TOOL_SCHEMA = {
    "name": "skill_win_hosts_proxy_manager",
    "description": "Thêm sửa xóa file hosts Windows chặn tên miền ánh xạ IP nội bộ bật tắt cấu hình System Proxy Windows",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["manage_hosts_entry", "build_proxy_config_cmd"]
            },
            "hosts_path": {
                "type": "string"
            },
            "op": {
                "type": "string",
                "enum": ["add", "remove", "update", "list"]
            },
            "ip": {
                "type": "string"
            },
            "hostname": {
                "type": "string"
            },
            "enable": {
                "type": "boolean"
            },
            "proxy_server": {
                "type": "string"
            },
            "dry_run": {
                "type": "boolean"
            }
        },
        "required": ["action"]
    }
}

def run_action(action: str, kwargs_dict=None, **kwargs) -> dict:
    if kwargs_dict is not None and isinstance(kwargs_dict, dict):
        kwargs.update(kwargs_dict)
    
    if action == "manage_hosts_entry":
        return manage_hosts_entry(**kwargs)
    elif action == "build_proxy_config_cmd":
        return build_proxy_config_cmd(**kwargs)
    else:
        return {"ok": False, "error": "Unknown action"}

def manage_hosts_entry(hosts_path: str, op: str, **kwargs) -> dict:
    try:
        if not os.path.exists(hosts_path):
            return {"ok": False, "error": "Hosts file not found"}

        with open(hosts_path, 'r', encoding='utf-8') as file:
            lines = file.readlines()

        if op == "list":
            entries = []
            for line in lines:
                stripped = line.strip()
                if stripped and not stripped.startswith('#'):
                    parts = stripped.split()
                    entries.extend(parts)
            return {"ok": True, "entries": entries}

        ip = kwargs.get("ip")
        hostname = kwargs.get("hostname")
        dry_run = kwargs.get("dry_run", False)

        if op == "add":
            if not ip or not hostname:
                return {"ok": False, "error": "IP and hostname are required for add operation"}
            new_entry = f"{ip} {hostname}\n"
            if new_entry not in lines:
                lines.append(new_entry)
            if not dry_run:
                with open(hosts_path, 'w', encoding='utf-8') as file:
                    file.writelines(lines)
            return {"ok": True}

        if op == "remove":
            if not hostname:
                return {"ok": False, "error": "Hostname is required for remove operation"}
            ip_pat = re.escape(ip) if ip else r"\S+"
            host_pat = re.escape(hostname)
            lines = [line for line in lines if not re.match(rf"^\s*{ip_pat}\s+{host_pat}\s*$", line)]
            if not dry_run:
                with open(hosts_path, 'w', encoding='utf-8') as file:
                    file.writelines(lines)
            return {"ok": True}

        if op == "update":
            if not ip or not hostname:
                return {"ok": False, "error": "IP and hostname are required for update operation"}
            updated = False
            for i, line in enumerate(lines):
                if re.match(rf"^\s*\S+\s+{re.escape(hostname)}\s*$", line):
                    lines[i] = f"{ip} {hostname}\n"
                    updated = True
                    break
            if updated:
                if not dry_run:
                    with open(hosts_path, 'w', encoding='utf-8') as file:
                        file.writelines(lines)
                return {"ok": True}
            else:
                return {"ok": False, "error": "Hostname not found for update"}

        return {"ok": False, "error": "Invalid operation"}

    except Exception as e:
        return {"ok": False, "error": str(e)}

def build_proxy_config_cmd(enable: bool, **kwargs) -> dict:
    try:
        dry_run = kwargs.get("dry_run", False)
        proxy_server = kwargs.get("proxy_server", "")

        if enable:
            if not proxy_server:
                return {"ok": False, "error": "Proxy server is required to enable proxy"}
            cmd = f'netsh winhttp set proxy {proxy_server}'
        else:
            cmd = 'Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" -Name ProxyEnable -Value 0'

        if dry_run:
            return {"ok": True, "cmd": cmd, "dry_run": True}
        else:
            return {"ok": True, "cmd": cmd}

    except Exception as e:
        return {"ok": False, "error": str(e)}

def execute(action: str, **kwargs) -> dict:
    return run_action(action, **kwargs)
