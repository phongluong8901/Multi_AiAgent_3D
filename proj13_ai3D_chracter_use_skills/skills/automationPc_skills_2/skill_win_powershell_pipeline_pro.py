import json
import re

TOOL_SCHEMA = {
    "name": "skill_win_powershell_pipeline_pro",
    "description": "Chạy PowerShell nâng cao Windows pipeline xuất JSON kiểm tra quyền Admin UAC truy vấn WMI CIM tự động hóa hệ thống",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "build_ps_json_cmd",
                    "build_cim_query_cmd",
                    "parse_ps_json_output"
                ]
            },
            "class_name": {
                "type": "string"
            },
            "properties": {
                "type": "array"
            },
            "filter_expr": {
                "type": "string"
            },
            "ps_expr": {
                "type": "string"
            },
            "depth": {
                "type": "integer"
            },
            "raw_stdout": {
                "type": "string"
            }
        },
        "required": [
            "action"
        ]
    }
}

def execute(action: str = "", **kwargs) -> dict:
    if action == "build_ps_json_cmd":
        return build_ps_json_cmd(**kwargs)
    elif action == "build_cim_query_cmd":
        return build_cim_query_cmd(**kwargs)
    elif action == "parse_ps_json_output":
        return parse_ps_json_output(**kwargs)
    else:
        return {"ok": False}

def run_skill(action: str = "", **kwargs) -> dict:
    return execute(action, **kwargs)

def build_ps_json_cmd(ps_expr: str = "", depth: int = 1) -> dict:
    ps_expr = ps_expr.strip()
    if not ps_expr:
        return {"ok": False}
    command_template = "({ps_expr}) | ConvertTo-Json -Depth {depth}"
    command = command_template.replace("{ps_expr}", ps_expr).replace("{depth}", str(depth))
    return {"ok": True, "command": command}

def build_cim_query_cmd(class_name: str = "", properties: list = [], filter_expr: str = "") -> dict:
    if not re.match(r'^[a-zA-Z0-9_]+$', class_name):
        return {"ok": False}
    properties_str = ", ".join(properties) if properties else "*"
    filter_expr_str = f" -Filter \"{filter_expr}\"" if filter_expr else ""
    command_template = "Get-CimInstance -ClassName {class_name} -Property {properties} {filter_expr} | ConvertTo-Json"
    command = command_template.replace("{class_name}", class_name).replace("{properties}", properties_str).replace("{filter_expr}", filter_expr_str)
    return {"ok": True, "command": command}

def parse_ps_json_output(raw_stdout: str = "") -> dict:
    try:
        data = json.loads(raw_stdout)
        if isinstance(data, dict):
            data = [data]
        return {"ok": True, "data": data}
    except json.JSONDecodeError:
        return {"ok": False}
