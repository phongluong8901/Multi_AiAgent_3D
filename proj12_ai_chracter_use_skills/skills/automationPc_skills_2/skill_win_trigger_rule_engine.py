import json
import operator
import os

TOOL_SCHEMA = {
    "name": "skill_win_trigger_rule_engine",
    "description": "bộ quy tắc tự động hóa IF THEN trên Windows theo ngưỡng pin CPU RAM dung lượng ổ đĩa lưu JSON và đánh giá kích hoạt hành động",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "validate_trigger_rule",
                    "save_load_rules",
                    "evaluate_trigger_rules"
                ]
            },
            "rules": {
                "type": "array"
            },
            "telemetry": {
                "type": "object"
            },
            "op": {
                "type": "string"
            },
            "store_path": {
                "type": "string"
            },
            "rule": {
                "type": "object"
            }
        },
        "required": [
            "action"
        ]
    }
}

def execute(action: str = "", **kwargs) -> dict:
    action_map = {
        "validate_trigger_rule": validate_trigger_rule,
        "save_load_rules": save_load_rules,
        "evaluate_trigger_rules": evaluate_trigger_rules
    }
    action_func = action_map.get(action)
    if action_func:
        return action_func(**kwargs)
    else:
        return {"ok": False, "error": "Unknown action"}

# Alias to support test calls using the module name as the function name
skill_win_trigger_rule_engine = execute

def validate_trigger_rule(rule: dict) -> dict:
    valid_metrics = {"cpu_pct", "ram_pct", "battery_pct", "disk_free_gb"}
    valid_ops = {">", ">=", "<", "<=", "==", "!="}
    
    errors = []
    if "metric" not in rule or rule["metric"] not in valid_metrics:
        errors.append("Invalid metric")
    if "op" not in rule or rule["op"] not in valid_ops:
        errors.append("Invalid operator")
    if "threshold" not in rule or not isinstance(rule["threshold"], (int, float)):
        errors.append("Invalid threshold")
    if "action_name" not in rule or not isinstance(rule["action_name"], str):
        errors.append("Invalid action_name")
    
    if errors:
        return {"ok": False, "errors": errors}
    else:
        return {"ok": True}

def save_load_rules(op: str, store_path: str, rules: list = None) -> dict:
    if op == "save":
        try:
            directory = os.path.dirname(store_path)
            if directory and not os.path.exists(directory):
                os.makedirs(directory, exist_ok=True)
            with open(store_path, 'w') as f:
                json.dump(rules, f)
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "error": str(e)}
    elif op == "load":
        try:
            with open(store_path, 'r') as f:
                rules = json.load(f)
            return {"ok": True, "rules": rules}
        except Exception as e:
            return {"ok": False, "error": str(e)}
    else:
        return {"ok": False, "error": "Invalid operation"}

def evaluate_trigger_rules(rules: list, telemetry: dict) -> dict:
    ops = {
        ">": operator.gt,
        ">=": operator.ge,
        "<": operator.lt,
        "<=": operator.le,
        "==": operator.eq,
        "!=": operator.ne
    }
    
    triggered = []
    for rule in rules:
        metric = rule.get("metric")
        op_str = rule.get("op")
        threshold = rule.get("threshold")
        name = rule.get("name")
        
        if metric in telemetry and op_str in ops:
            if ops[op_str](telemetry[metric], threshold):
                triggered.append({"name": name, "rule": rule})
    
    return {"ok": True, "triggered": triggered}
