import csv
import json
import re

TOOL_SCHEMA = {
    "name": "skill_win_hardware_health_probe",
    "description": "Công cụ giám sát phần cứng Windows, bao gồm sức khỏe ổ cứng SMART, pin laptop, GPU thông qua nvidia-smi, nhiệt độ và uptime.",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "parse_nvidia_smi_csv",
                    "parse_disk_health_json",
                    "summarize_hardware_health"
                ]
            },
            "raw_json": {
                "type": "string"
            },
            "raw_csv": {
                "type": "string"
            },
            "gpu": {
                "type": "array"
            },
            "disks": {
                "type": "array"
            },
            "battery_pct": {
                "type": "integer"
            }
        },
        "required": [
            "action"
        ]
    }
}

def _extract_int(val, default=0) -> int:
    if val is None:
        return default
    if isinstance(val, (int, float)):
        return int(val)
    val_str = str(val).strip()
    match = re.search(r'(-?\d+)', val_str)
    if match:
        return int(match.group(1))
    return default

def execute(action: str = "", **kwargs) -> dict:
    if action == "parse_nvidia_smi_csv":
        return parse_nvidia_smi_csv(**kwargs)
    elif action == "parse_disk_health_json":
        return parse_disk_health_json(**kwargs)
    elif action == "summarize_hardware_health":
        return summarize_hardware_health(**kwargs)
    else:
        return {"ok": False, "error": f"Unknown action: {action}"}

def parse_nvidia_smi_csv(raw_csv: str = "", **kwargs) -> dict:
    try:
        if not raw_csv or not raw_csv.strip():
            return {"ok": True, "gpus": []}
        
        lines = [line for line in raw_csv.splitlines() if line.strip()]
        if not lines:
            return {"ok": True, "gpus": []}

        reader = csv.DictReader(lines)
        gpus = []
        for raw_row in reader:
            row = {k.strip(): (v.strip() if isinstance(v, str) else v) for k, v in raw_row.items() if k}
            
            idx = row.get("index", "")
            name = row.get("name", "")
            
            temp_val = None
            util_val = None
            mem_used_val = None
            mem_total_val = None
            
            for k, v in row.items():
                k_lower = k.lower()
                if "temperature" in k_lower:
                    temp_val = v
                elif "utilization" in k_lower:
                    util_val = v
                elif "memory.used" in k_lower or "used" in k_lower:
                    mem_used_val = v
                elif "memory.total" in k_lower or "total" in k_lower:
                    mem_total_val = v

            gpu = {
                "index": idx,
                "name": name,
                "temperature": _extract_int(temp_val),
                "utilization": _extract_int(util_val),
                "memory_used": _extract_int(mem_used_val),
                "memory_total": _extract_int(mem_total_val)
            }
            gpus.append(gpu)
        return {"ok": True, "gpus": gpus}
    except Exception as e:
        return {"ok": False, "error": str(e)}

def parse_disk_health_json(raw_json: str = "", **kwargs) -> dict:
    try:
        if not raw_json or not raw_json.strip():
            return {"ok": True, "disks": []}
        
        disks = json.loads(raw_json)
        return {"ok": True, "disks": disks}
    except (json.JSONDecodeError, Exception) as e:
        return {"ok": False, "error": str(e)}

def summarize_hardware_health(gpu: list = None, disks: list = None, battery_pct: int = None, **kwargs) -> dict:
    try:
        if gpu is None:
            gpu = []
        if disks is None:
            disks = []
        
        warnings = []
        
        for g in gpu:
            if not isinstance(g, dict):
                continue
            name = g.get("name") or g.get("Name") or f"GPU {g.get('index', '')}"
            temp = _extract_int(g.get("temperature", g.get("Temperature", 0)))
            util = _extract_int(g.get("utilization", g.get("Utilization", 0)))
            
            if temp > 80:
                warnings.append(f"GPU {name} quá nóng: {temp}°C")
            if util > 90:
                warnings.append(f"GPU {name} quá tải: {util}%")
        
        for d in disks:
            if not isinstance(d, dict):
                continue
            model = d.get("model") or d.get("Model") or d.get("DeviceId") or "Ổ cứng"
            health = str(d.get("health_status") or d.get("HealthStatus") or d.get("SmartStatus") or d.get("smart_status") or "Healthy")
            free_gb = d.get("free_space_gb")
            if free_gb is None:
                free_gb = d.get("FreeSpaceGB", 100)
            try:
                free_gb = float(free_gb)
            except (ValueError, TypeError):
                free_gb = 100.0
            
            if health.lower() not in ["healthy", "ok"]:
                warnings.append(f"Ổ cứng {model} không khỏe: {health}")
            if free_gb < 10:
                warnings.append(f"Ổ cứng {model} không đủ không gian: {free_gb}GB")
        
        if battery_pct is not None and battery_pct < 20:
            warnings.append(f"Sức pin thấp: {battery_pct}%")
        
        return {"ok": True, "summary": {"warnings": warnings}}
    except Exception as e:
        return {"ok": False, "error": str(e)}
