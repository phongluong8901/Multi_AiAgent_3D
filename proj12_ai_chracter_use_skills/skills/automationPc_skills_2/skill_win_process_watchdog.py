import csv
import io

RISK_LEVEL = "confirm"

TOOL_SCHEMA = {
    "name": "skill_win_process_watchdog",
    "description": "giám sát tiến trình Windows watchdog phát hiện crash vượt ngưỡng CPU RAM tự khởi động lại tiến trình",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "parse_tasklist_csv",
                    "evaluate_watchdog_rules",
                    "build_restart_plan"
                ]
            },
            "process_name": {
                "type": "string"
            },
            "start_cmd": {
                "type": "string"
            },
            "dry_run": {
                "type": "boolean"
            },
            "processes": {
                "type": "array"
            },
            "rules": {
                "type": "array"
            },
            "raw_csv": {
                "type": "string"
            }
        },
        "required": [
            "action"
        ]
    }
}

def execute(action: str = "", **kwargs) -> dict:
    if action == "parse_tasklist_csv":
        return parse_tasklist_csv(**kwargs)
    elif action == "evaluate_watchdog_rules":
        return evaluate_watchdog_rules(**kwargs)
    elif action == "build_restart_plan":
        return build_restart_plan(**kwargs)
    else:
        return {"ok": False, "error": f"Unknown action: {action}"}

def parse_tasklist_csv(raw_csv: str = "") -> dict:
    try:
        processes = []
        if not raw_csv or not raw_csv.strip():
            return {"ok": True, "processes": []}
        reader = csv.DictReader(io.StringIO(raw_csv.strip()))
        for row in reader:
            if not row or not any(row.values()):
                continue
            name = row.get("Image Name") or ""
            pid_val = row.get("PID", "0")
            session_name = row.get("Session Name", "")
            session_num_val = row.get("Session#", "0")
            mem_val = row.get("Mem Usage", "0")

            try:
                pid = int(pid_val.replace(",", ""))
            except (ValueError, TypeError):
                pid = 0

            try:
                session_number = int(session_num_val.replace(",", ""))
            except (ValueError, TypeError):
                session_number = 0

            try:
                mem_kb = int(mem_val.replace(",", "").replace(" K", "").replace("N/A", "0").strip())
            except (ValueError, TypeError):
                mem_kb = 0

            processes.append({
                "name": name,
                "pid": pid,
                "session_name": session_name,
                "session_number": session_number,
                "mem_kb": mem_kb
            })
        return {"ok": True, "processes": processes}
    except Exception as e:
        return {"ok": False, "error": str(e)}

def evaluate_watchdog_rules(processes: list = None, rules: list = None) -> dict:
    if processes is None:
        processes = []
    if rules is None:
        rules = []
    try:
        alerts = []
        process_names = {p.get("name") for p in processes if isinstance(p, dict)}
        for rule in rules:
            if not isinstance(rule, dict):
                continue
            process_name = rule.get("process_name")
            if process_name not in process_names:
                alerts.append({"process_name": process_name, "reason": "Process not found (crashed)"})
                continue
            for process in processes:
                if isinstance(process, dict) and process.get("name") == process_name:
                    max_cpu = rule.get("max_cpu_percent")
                    if max_cpu is not None and process.get("cpu_percent", 0) > max_cpu:
                        alerts.append({"process_name": process_name, "reason": "CPU usage exceeded threshold"})
                    max_mem = rule.get("max_mem_kb")
                    if max_mem is not None and process.get("mem_kb", 0) > max_mem:
                        alerts.append({"process_name": process_name, "reason": "Memory usage exceeded threshold"})
        return {"ok": True, "alerts": alerts}
    except Exception as e:
        return {"ok": False, "error": str(e)}

def build_restart_plan(process_name: str = "", start_cmd: str = "", dry_run: bool = True) -> dict:
    try:
        kill_cmd = f'taskkill /F /IM {process_name}'
        plan = {
            "process_name": process_name,
            "kill_cmd": kill_cmd,
            "start_cmd": start_cmd,
            "dry_run": dry_run
        }
        return {"ok": True, "plan": plan}
    except Exception as e:
        return {"ok": False, "error": str(e)}
