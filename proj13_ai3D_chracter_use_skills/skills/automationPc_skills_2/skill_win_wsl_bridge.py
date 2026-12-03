import subprocess
import os
import re

TOOL_SCHEMA = {
    "name": "skill_win_wsl_bridge",
    "description": "cầu nối điều khiển WSL2 Ubuntu từ Windows, chuyển đổi đường dẫn Windows sang Linux wslpath, liệt kê distro và chạy lệnh trong WSL",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "convert_win_wsl_path",
                    "parse_wsl_list_output",
                    "run_wsl_command"
                ]
            },
            "path": {
                "type": "string"
            },
            "to_wsl": {
                "type": "boolean"
            },
            "command": {
                "type": "string"
            },
            "distro": {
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
    process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    stdout, stderr = process.communicate()
    return process.returncode, stdout, stderr

def convert_win_wsl_path(path: str, to_wsl: bool = True) -> dict:
    try:
        if to_wsl:
            path = re.sub(r"^([A-Za-z]):", lambda m: f"/mnt/{m.group(1).lower()}", path)
            path = path.replace("\\", "/")
            return {"ok": True, "path": path}
        else:
            if not path.startswith("/mnt/"):
                return {"ok": False, "error": "Invalid WSL path"}
            rel = path[5:]
            parts = rel.split("/", 1)
            drive = parts[0].upper()
            rest = parts[1].replace("/", "\\") if len(parts) > 1 else ""
            win_path = f"{drive}:\\{rest}" if rest else f"{drive}:\\"
            return {"ok": True, "path": win_path}
    except Exception as e:
        return {"ok": False, "error": str(e)}

def parse_wsl_list_output(raw_output: str) -> dict:
    try:
        raw_output = raw_output.replace("\x00", "").strip()
        lines = [line.strip() for line in raw_output.splitlines() if line.strip()]
        if not lines:
            return {"ok": True, "distros": []}
        distros = []
        for line in lines:
            if "NAME" in line.upper():
                continue
            is_default = False
            if line.startswith("*"):
                is_default = True
                line = line[1:].strip()
            parts = line.split()
            if not parts:
                continue
            name = parts[0]
            state = parts[1] if len(parts) > 1 else ""
            version = parts[2] if len(parts) > 2 else ""
            distros.append({
                "name": name,
                "is_default": is_default,
                "state": state,
                "version": version
            })
        return {"ok": True, "distros": distros}
    except Exception as e:
        return {"ok": False, "error": str(e)}

def run_wsl_command(command: str, distro: str = "Ubuntu", dry_run: bool = True) -> dict:
    try:
        cmd = ["wsl", "-d", distro, command]
        if dry_run:
            return {"ok": True, "dry_run": True, "command": cmd}
        returncode, stdout, stderr = _run_cmd(cmd)
        if returncode == 0:
            return {"ok": True, "returncode": returncode, "stdout": stdout}
        else:
            return {"ok": False, "returncode": returncode, "stderr": stderr}
    except Exception as e:
        return {"ok": False, "error": str(e)}

def execute(action: str = "", **kwargs) -> dict:
    if action == "convert_win_wsl_path":
        return convert_win_wsl_path(kwargs.get("path", ""), kwargs.get("to_wsl", True))
    elif action == "parse_wsl_list_output":
        return parse_wsl_list_output(kwargs.get("raw_output", ""))
    elif action == "run_wsl_command":
        return run_wsl_command(kwargs.get("command", ""), kwargs.get("distro", "Ubuntu"), kwargs.get("dry_run", True))
    else:
        return {"ok": False, "error": f"Unknown action: {action}"}
