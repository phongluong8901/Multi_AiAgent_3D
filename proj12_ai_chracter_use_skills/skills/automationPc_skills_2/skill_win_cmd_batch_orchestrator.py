import os
import subprocess
import json

TOOL_SCHEMA = {
    "name": "skill_win_cmd_batch_orchestrator",
    "description": "Chạy lệnh CMD Windows, tạo script batch bat, kiểm tra lệnh nguy hiểm, chạy chuỗi lệnh có timeout và đọc log lỗi",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "validate_cmd_safety",
                    "generate_batch_script",
                    "run_cmd_step"
                ]
            },
            "steps": {
                "type": "array"
            },
            "output_path": {
                "type": "string"
            },
            "stop_on_error": {
                "type": "boolean"
            },
            "dry_run": {
                "type": "boolean"
            },
            "command": {
                "type": "string"
            },
            "timeout_sec": {
                "type": "integer"
            }
        },
        "required": [
            "action"
        ]
    }
}

def execute(action: str = "", **kwargs) -> dict:
    if action == "validate_cmd_safety":
        return validate_cmd_safety(kwargs.get("command", ""))
    elif action == "generate_batch_script":
        return generate_batch_script(
            steps=kwargs.get("steps", []),
            output_path=kwargs.get("output_path", ""),
            stop_on_error=kwargs.get("stop_on_error", False),
            dry_run=kwargs.get("dry_run", False)
        )
    elif action == "run_cmd_step":
        return run_cmd_step(
            command=kwargs.get("command", ""),
            timeout_sec=kwargs.get("timeout_sec", 30),
            dry_run=kwargs.get("dry_run", False)
        )
    else:
        return {"ok": False, "error": "Unknown action"}

def execute_action(params: dict) -> dict:
    action = params.get("action", "")
    return execute(**params)

def validate_cmd_safety(command: str) -> dict:
    dangerous_commands = ["format", "shutdown", "del", "erase", "ren", "move", "ipconfig /release", "ipconfig /renew"]
    safe = all(dangerous not in command.lower() for dangerous in dangerous_commands)
    return {"ok": True, "safe": safe}

def generate_batch_script(steps: list[str], output_path: str, stop_on_error: bool, dry_run: bool) -> dict:
    script_content = "@echo off\n"
    if stop_on_error:
        script_content += "setlocal\n"
        script_content += "goto :start\n"
        script_content += ":error\n"
        script_content += "echo An error occurred.\n"
        script_content += "exit /b 1\n"
        script_content += ":start\n"
    for step in steps:
        script_content += step + "\n"
        if stop_on_error:
            script_content += "if errorlevel 1 goto :error\n"
    script_content += "endlocal\n"
    script_content += "exit /b 0\n"

    if not dry_run:
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(script_content)
        return {"ok": True, "script_path": output_path}
    else:
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(script_content)
        return {"ok": True, "script_path": output_path, "script_content": script_content}

def _run_cmd(cmd: list[str], timeout_sec: int = 30) -> tuple[int, str, str]:
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_sec, check=False)
        return result.returncode, result.stdout, result.stderr
    except subprocess.TimeoutExpired:
        return -1, "", "Timeout"

def run_cmd_step(command: str, timeout_sec: int, dry_run: bool) -> dict:
    if dry_run:
        return {"ok": True, "command": command, "timeout_sec": timeout_sec}
    else:
        cmd = command.split()
        returncode, stdout, stderr = _run_cmd(cmd, timeout_sec)
        if returncode == 0:
            return {"ok": True, "returncode": returncode, "stdout": stdout}
        else:
            return {"ok": False, "returncode": returncode, "stderr": stderr}
