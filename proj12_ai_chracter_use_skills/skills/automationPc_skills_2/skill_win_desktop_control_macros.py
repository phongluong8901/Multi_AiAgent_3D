import json
import os
import time
import threading
from collections import defaultdict

TOOL_SCHEMA = {
    "name": "skill_win_desktop_control_macros",
    "description": "Tự động hóa điều khiển máy tính Windows theo kịch bản nhiều bước mở ứng dụng chờ cửa sổ gửi phím click chuột macro JSON",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "validate_macro_workflow",
                    "save_load_macro",
                    "execute_macro_plan"
                ]
            },
            "region": {
                "type": "array"
            },
            "x": {
                "type": "integer"
            },
            "y": {
                "type": "integer"
            },
            "steps": {
                "type": "array"
            },
            "dry_run": {
                "type": "boolean"
            },
            "path": {
                "type": "string"
            },
            "op": {
                "type": "string"
            },
            "name": {
                "type": "string"
            },
            "store_path": {
                "type": "string"
            },
            "text": {
                "type": "string"
            },
            "duration": {
                "type": "number"
            },
            "title": {
                "type": "string"
            }
        },
        "required": [
            "action"
        ]
    }
}

DEFAULT_STORE_PATH = "macros.json"

def execute(action: str = "", **kwargs) -> dict:
    return skill_win_desktop_control_macros(action=action, **kwargs)

def skill_win_desktop_control_macros(action: str = "", **kwargs) -> dict:
    action_map = {
        "validate_macro_workflow": validate_macro_workflow,
        "save_load_macro": save_load_macro,
        "execute_macro_plan": execute_macro_plan
    }
    action_func = action_map.get(action)
    if action_func:
        return action_func(**kwargs)
    else:
        return {"ok": False, "error": "Unknown action"}

def validate_macro_workflow(steps: list) -> dict:
    valid_actions = {"launch_app", "sleep", "click_point", "send_keys", "wait_window", "capture_check"}
    required_keys = {
        "launch_app": ["path"],
        "sleep": ["duration"],
        "click_point": ["x", "y"],
        "send_keys": ["text"],
        "wait_window": ["title"],
        "capture_check": ["region"]
    }
    
    for step in steps:
        act = step.get("action")
        if act not in valid_actions:
            return {"ok": True, "valid": False}
        for req_key in required_keys.get(act, []):
            if req_key not in step:
                return {"ok": True, "valid": False}
                
    return {"ok": True, "valid": True}

def save_load_macro(op: str, name: str, store_path: str = DEFAULT_STORE_PATH, **kwargs) -> dict:
    if op == "save":
        steps = kwargs.get("steps", [])
        try:
            with open(store_path, "r") as f:
                macros = json.load(f)
        except (FileNotFoundError, json.JSONDecodeError):
            macros = {}
        macros[name] = steps
        with open(store_path, "w") as f:
            json.dump(macros, f, indent=4)
        return {"ok": True}
    elif op == "load":
        try:
            with open(store_path, "r") as f:
                macros = json.load(f)
            steps = macros.get(name)
            if steps is None:
                return {"ok": False, "error": "Macro not found"}
            return {"ok": True, "steps": steps}
        except (FileNotFoundError, json.JSONDecodeError):
            return {"ok": False, "error": "Failed to load macros"}
    else:
        return {"ok": False, "error": "Invalid operation"}

def execute_macro_plan(steps: list, dry_run: bool = False) -> dict:
    if not validate_macro_workflow(steps)["valid"]:
        return {"ok": False, "error": "Invalid macro steps"}
    
    trace = []
    for step in steps:
        action = step["action"]
        if dry_run:
            trace.append(f"Would execute {action} with {step}")
        else:
            try:
                if action == "launch_app":
                    launch_app(step["path"])
                elif action == "sleep":
                    sleep(step["duration"])
                elif action == "click_point":
                    click_point(step["x"], step["y"])
                elif action == "send_keys":
                    send_keys(step["text"])
                elif action == "wait_window":
                    wait_window(step["title"])
                elif action == "capture_check":
                    capture_check(step["region"])
            except KeyError as e:
                return {"ok": False, "error": f"Missing key {e} in step {step}"}
            except Exception as e:
                return {"ok": False, "error": str(e)}
    
    if dry_run:
        return {"ok": True, "dry_run": True, "trace": trace}
    return {"ok": True}

def launch_app(path: str):
    if not os.path.exists(path):
        raise FileNotFoundError(f"Application path {path} not found")
    os.startfile(path)

def sleep(duration: float):
    time.sleep(duration)

def click_point(x: int, y: int):
    # Placeholder for actual click implementation
    pass

def send_keys(text: str):
    # Placeholder for actual send keys implementation
    pass

def wait_window(title: str):
    # Placeholder for actual wait window implementation
    pass

def capture_check(region: list):
    # Placeholder for actual capture check implementation
    pass
