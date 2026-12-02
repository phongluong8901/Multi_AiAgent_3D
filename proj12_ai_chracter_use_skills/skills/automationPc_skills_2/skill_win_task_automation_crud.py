import csv
import os

TOOL_SCHEMA = {
    "name": "skill_win_task_automation_crud",
    "description": "Thêm mới, sửa, xóa, bật tắt, lịch chạy tự động Windows Task Scheduler (schtasks), chạy định kỳ theo giờ, đăng nhập",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "create",
                    "delete",
                    "enable",
                    "disable",
                    "run",
                    "query"
                ]
            },
            "op": {
                "type": "string"
            },
            "task_name": {
                "type": "string"
            },
            "task_run": {
                "type": "string"
            },
            "schedule": {
                "type": "string"
            },
            "start_time": {
                "type": "string"
            },
            "dry_run": {
                "type": "boolean"
            },
            "csv_data": {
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
        "create": create_task,
        "delete": delete_task,
        "enable": enable_task,
        "disable": disable_task,
        "run": run_task,
        "query": query_task
    }
    if action in action_map:
        return action_map[action](**kwargs)
    else:
        return {"ok": False, "error": "Unknown action"}

def build_schtasks_crud_cmd(op, task_name, task_run="", schedule="", start_time="", dry_run=True) -> dict:
    if op not in ["create", "delete", "enable", "disable", "run", "query"]:
        return {"ok": False, "error": "Invalid operation"}

    cmd_template = "schtasks /{op} /tn {task_name}"
    cmd = cmd_template.replace("{op}", op).replace("{task_name}", task_name)

    if op == "create":
        cmd += f" /tr \"{task_run}\""
        if schedule:
            cmd += f" /sc {schedule}"
        if start_time:
            cmd += f" /st {start_time}"
    elif op in ["delete", "enable", "disable", "run", "query"]:
        pass  # No additional parameters needed for these operations

    if dry_run:
        return {"ok": True, "cmd": cmd.split()}
    else:
        # Simulate command execution
        return {"ok": True}

def create_task(task_name, task_run, schedule, start_time, **kwargs) -> dict:
    return build_schtasks_crud_cmd("create", task_name, task_run, schedule, start_time)

def delete_task(task_name, **kwargs) -> dict:
    return build_schtasks_crud_cmd("delete", task_name)

def enable_task(task_name, **kwargs) -> dict:
    return build_schtasks_crud_cmd("enable", task_name)

def disable_task(task_name, **kwargs) -> dict:
    return build_schtasks_crud_cmd("disable", task_name)

def run_task(task_name, **kwargs) -> dict:
    return build_schtasks_crud_cmd("run", task_name)

def query_task(task_name, **kwargs) -> dict:
    result = build_schtasks_crud_cmd("query", task_name, dry_run=False)
    if not result["ok"]:
        return result
    # Simulate query output
    sample_csv = (
        r'"TaskName","Next Run Time","Status"' + "\r\n"
        r'"\{task_name}","N/A","Ready"' + "\r\n"
    ).replace("{task_name}", task_name)
    return {"ok": True, "tasks": parse_schtasks_csv(sample_csv)}

def parse_schtasks_csv(csv_data: str) -> list:
    if not csv_data.strip():
        return []
    tasks = []
    reader = csv.DictReader(csv_data.splitlines())
    for row in reader:
        tasks.append(row)
    return tasks
