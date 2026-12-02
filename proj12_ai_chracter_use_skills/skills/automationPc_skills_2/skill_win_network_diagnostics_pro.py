import subprocess
import re

TOOL_SCHEMA = {
    "name": "skill_win_network_diagnostics_pro",
    "description": "Chuẩn đoán mạng Windows sử dụng các lệnh như ipconfig, ping, tracert, nslookup, arp, kiểm tra kết nối, độ trễ, flush DNS",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "parse_ping_output",
                    "parse_ipconfig_output",
                    "run_network_diag"
                ]
            },
            "tool": {
                "type": "string",
                "enum": [
                    "ping",
                    "ipconfig",
                    "tracert",
                    "nslookup",
                    "arp",
                    "flushdns"
                ],
                "description": "Network command tool for run_network_diag"
            },
            "target": {
                "type": "string",
                "description": "Hostname or IP target (e.g. google.com, 8.8.8.8)"
            },
            "raw_text": {
                "type": "string",
                "description": "Raw ping/ipconfig output for parse actions"
            },
            "dry_run": {
                "type": "boolean",
                "description": "Preview command without executing when True"
            }
        },
        "required": [
            "action"
        ]
    }
}

def _run_cmd(cmd: list[str]) -> tuple[int, str, str]:
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        return result.returncode, result.stdout, result.stderr
    except subprocess.CalledProcessError as e:
        return e.returncode, e.stdout, e.stderr

def _validate_target(target: str) -> bool:
    if any(char in target for char in [';', '&', '|']):
        return False
    return True

def skill_win_network_diagnostics_pro(action: str = "", **kwargs) -> dict:
    if action == "parse_ping_output":
        return parse_ping_output(kwargs.get("raw_text", ""))
    elif action == "parse_ipconfig_output":
        return parse_ipconfig_output(kwargs.get("raw_text", ""))
    elif action == "run_network_diag":
        return run_network_diag(tool=kwargs.get("tool", ""), target=kwargs.get("target", ""), dry_run=kwargs.get("dry_run", False))
    else:
        return {"ok": False}

def execute(action: str = "", **kwargs) -> dict:
    return skill_win_network_diagnostics_pro(action=action, **kwargs)

def parse_ping_output(raw_text: str) -> dict:
    try:
        packet_loss_match = re.search(r"Lost = (\d+)", raw_text)
        avg_latency_match = re.search(r"Average = (\d+)ms", raw_text)
        
        packet_loss = float(packet_loss_match.group(1)) if packet_loss_match else 0.0
        avg_latency = float(avg_latency_match.group(1)) if avg_latency_match else 0.0
        
        return {
            "ok": True,
            "packet_loss_pct": packet_loss,
            "avg_latency_ms": avg_latency
        }
    except Exception as e:
        return {"ok": False, "error": str(e)}

def parse_ipconfig_output(raw_text: str) -> dict:
    try:
        adapters = []
        lines = raw_text.splitlines()
        current_adapter = None
        
        for line in lines:
            if "Ethernet adapter" in line:
                adapter_name = line.split(":")[1].strip()
                current_adapter = {"name": adapter_name, "ipv4": None, "gateway": None}
                adapters.append(current_adapter)
            elif current_adapter:
                if "IPv4 Address" in line:
                    ipv4 = line.split(":")[1].strip()
                    current_adapter["ipv4"] = ipv4
                elif "Default Gateway" in line:
                    gateway = line.split(":")[1].strip()
                    current_adapter["gateway"] = gateway
        
        return {
            "ok": True,
            "adapters": adapters
        }
    except Exception as e:
        return {"ok": False, "error": str(e)}

def run_network_diag(tool: str, target: str, dry_run: bool) -> dict:
    if not _validate_target(target):
        return {"ok": False, "error": "Invalid target due to potential command injection"}

    if tool == "ping":
        cmd = ["ping", target]
    elif tool == "ipconfig":
        cmd = ["ipconfig"]
    elif tool == "tracert":
        cmd = ["tracert", target]
    elif tool == "nslookup":
        cmd = ["nslookup", target]
    elif tool == "arp":
        cmd = ["arp", "-a"]
    elif tool == "flush_dns":
        cmd = ["ipconfig", "/flushdns"]
    else:
        return {"ok": False, "error": "Unsupported tool"}

    if dry_run:
        return {"ok": True, "cmd": cmd}

    returncode, stdout, stderr = _run_cmd(cmd)
    return {
        "ok": returncode == 0,
        "returncode": returncode,
        "stdout": stdout,
        "stderr": stderr
    }
