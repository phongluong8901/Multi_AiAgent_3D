import os
import json
import ntpath

TOOL_SCHEMA = {
    "name": "skill_win_env_path_manager",
    "description": "Quản lý biến môi trường Windows User System PATH và Env Vars an toàn, sao lưu PATH trước khi thêm sửa xóa đường dẫn tool dev",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "normalize_win_path_str",
                    "backup_env_vars",
                    "build_set_env_cmd"
                ]
            },
            "output_path": {
                "type": "string"
            },
            "keys": {
                "type": "array"
            },
            "name": {
                "type": "string"
            },
            "value": {
                "type": "string"
            },
            "scope": {
                "type": "string"
            },
            "dry_run": {
                "type": "boolean"
            },
            "path_str": {
                "type": "string"
            },
            "add_dir": {
                "type": "string"
            },
            "remove_dir": {
                "type": "string"
            }
        },
        "required": [
            "action"
        ]
    }
}

def run(params: dict) -> dict:
    action = params.get("action", "")
    kwargs = {k: v for k, v in params.items() if k != "action"}
    return execute(action=action, **kwargs)

def execute(action: str = "", **kwargs) -> dict:
    action_map = {
        "normalize_win_path_str": normalize_win_path_str,
        "backup_env_vars": backup_env_vars,
        "build_set_env_cmd": build_set_env_cmd
    }
    action_func = action_map.get(action)
    if action_func:
        return action_func(**kwargs)
    return {"ok": False}

def normalize_win_path_str(path_str: str = "", add_dir: str = "", remove_dir: str = "") -> dict:
    def norm(p: str) -> str:
        if not p:
            return ""
        p = p.replace("/", "\\")
        n = ntpath.normpath(p)
        if n == ".":
            return ""
        return n

    raw_parts = [p.strip() for p in path_str.split(";") if p.strip()]
    seen_keys = set()
    path_list = []

    for part in raw_parts:
        normalized_p = norm(part)
        if not normalized_p:
            continue
        key = normalized_p.lower()
        if key not in seen_keys:
            seen_keys.add(key)
            path_list.append(normalized_p)

    if add_dir:
        norm_add = norm(add_dir)
        if norm_add:
            key_add = norm_add.lower()
            if key_add not in seen_keys:
                seen_keys.add(key_add)
                path_list.append(norm_add)

    if remove_dir:
        norm_rem = norm(remove_dir)
        if norm_rem:
            key_rem = norm_rem.lower()
            if key_rem in seen_keys:
                seen_keys.remove(key_rem)
                path_list = [p for p in path_list if p.lower() != key_rem]

    normalized_path = ";".join(path_list)
    return {"ok": True, "normalized_path": normalized_path}

def backup_env_vars(output_path: str = "", keys: list = None) -> dict:
    if keys is None:
        keys = []
    env_vars = {key: os.getenv(key) for key in keys if os.getenv(key) is not None}
    try:
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(env_vars, f, ensure_ascii=False, indent=4)
        return {"ok": True}
    except Exception as e:
        return {"ok": False, "error": str(e)}

def build_set_env_cmd(name: str = "", value: str = "", scope: str = "User", dry_run: bool = True) -> dict:
    scope = scope.capitalize()
    target = "User" if scope == "User" else "Machine"
    cmd = f'[Environment]::SetEnvironmentVariable("{name}", "{value}", [System.EnvironmentVariableTarget]::{target})'
    return {
        "ok": True,
        "dry_run": dry_run,
        "command": cmd
    }
