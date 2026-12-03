import os
import re

TOOL_SCHEMA = {
    "name": "skill_win_registry_crud_safe",
    "description": "Thêm sửa xóa khóa Windows Registry tổng quát CRUD bắt buộc sao lưu export file reg trước khi chỉnh sửa để rollback",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["validate_registry_key", "build_reg_backup_cmd", "build_reg_crud_cmd"]
            },
            "key_path": {
                "type": "string"
            },
            "backup_file": {
                "type": "string"
            },
            "op": {
                "type": "string",
                "enum": ["query", "add", "delete"]
            },
            "value_name": {
                "type": "string"
            },
            "value_data": {
                "type": "string"
            },
            "dry_run": {
                "type": "boolean"
            }
        },
        "required": ["action"]
    }
}

def execute(action: str = "", **kwargs) -> dict:
    return execute_action(action, **kwargs)

def execute_action(action: str = "", *args, **kwargs) -> dict:
    # Handle if kwargs or dict are passed in args (e.g., tests passing a dict as second positional argument)
    if args:
        if isinstance(args[0], dict):
            kwargs.update(args[0])

    # Handle if kwargs are passed as a single dictionary in the second positional argument (if kwargs was caught or passed weirdly)
    if len(kwargs) == 1 and isinstance(list(kwargs.values())[0], dict):
        kwargs = list(kwargs.values())[0]

    if action == "validate_registry_key":
        return validate_registry_key(**kwargs)
    elif action == "build_reg_backup_cmd":
        return build_reg_backup_cmd(**kwargs)
    elif action == "build_reg_crud_cmd":
        return build_reg_crud_cmd(**kwargs)
    else:
        return {"ok": False, "error": "Unknown action"}

def validate_registry_key(key_path: str) -> dict:
    root_keys = ["HKCU", "HKEY_CURRENT_USER", "HKLM", "HKEY_LOCAL_MACHINE", "HKU", "HKEY_USERS", "HKCR", "HKEY_CLASSES_ROOT"]
    if any(key_path.startswith(root_key) for root_key in root_keys):
        return {"ok": True}
    else:
        return {"ok": False, "error": "Invalid root key"}

def build_reg_backup_cmd(key_path: str, backup_file: str) -> dict:
    if not key_path or not backup_file:
        return {"ok": False, "error": "key_path and backup_file are required"}
    
    command_template = "reg export {key_path} {backup_file}"
    command = command_template.replace("{key_path}", key_path).replace("{backup_file}", backup_file)
    return {"ok": True, "command": command}

def build_reg_crud_cmd(op: str, key_path: str, **kwargs) -> dict:
    if op not in ["query", "add", "delete"]:
        return {"ok": False, "error": "Invalid operation"}
    
    if op == "query":
        command_template = "reg query {key_path}"
        command = command_template.replace("{key_path}", key_path)
        return {"ok": True, "command": command}
    
    if op in ["add", "delete"]:
        if "backup_file" not in kwargs:
            return {"ok": False, "error": "backup_file is required for add and delete operations"}
        
        backup_file = kwargs["backup_file"]
        backup_command_template = "reg export {key_path} {backup_file}"
        backup_command = backup_command_template.replace("{key_path}", key_path).replace("{backup_file}", backup_file)
        
        if op == "add":
            if "value_name" not in kwargs or "value_data" not in kwargs:
                return {"ok": False, "error": "value_name and value_data are required for add operation"}
            value_name = kwargs["value_name"]
            value_data = kwargs["value_data"]
            command_template = "reg add {key_path} /v {value_name} /d {value_data}"
            command = command_template.replace("{key_path}", key_path).replace("{value_name}", value_name).replace("{value_data}", value_data)
        elif op == "delete":
            if "value_name" not in kwargs:
                return {"ok": False, "error": "value_name is required for delete operation"}
            value_name = kwargs["value_name"]
            command_template = "reg delete {key_path} /v {value_name}"
            command = command_template.replace("{key_path}", key_path).replace("{value_name}", value_name)
        
        dry_run = kwargs.get("dry_run", False)
        return {"ok": True, "command": command, "backup_command": backup_command, "dry_run": dry_run}
    
    return {"ok": False, "error": "Unknown operation"}
