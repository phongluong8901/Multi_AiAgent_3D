import os
import subprocess

TOOL_SCHEMA = {
    "name": "skill_win_acl_symlink_ops",
    "description": "Quản lý quyền truy cập thư mục NTFS, icacls, thuộc tính file ẩn chỉ đọc, attrib, tạo xóa symlink, junction, mklink Windows",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["build_icacls_cmd", "build_attrib_cmd", "build_mklink_cmd"]
            },
            "target_path": {"type": "string"},
            "principal": {"type": "string"},
            "permission": {"type": "string"},
            "mode": {"type": "string"},
            "hidden": {"type": "boolean"},
            "readonly": {"type": "boolean"},
            "link_path": {"type": "string"},
            "link_type": {"type": "string"},
            "dry_run": {"type": "boolean", "default": False}
        },
        "required": ["action"]
    }
}

def _run_cmd(cmd: list[str]) -> tuple[int, str, str]:
    result = subprocess.run(cmd, capture_output=True, text=True)
    return result.returncode, result.stdout, result.stderr

def execute(action: str = "", **kwargs) -> dict:
    if action == "build_icacls_cmd":
        return build_icacls_cmd(**kwargs)
    elif action == "build_attrib_cmd":
        return build_attrib_cmd(**kwargs)
    elif action == "build_mklink_cmd":
        return build_mklink_cmd(**kwargs)
    else:
        return {"ok": False, "error": "Unknown action"}

def run_skill(action: str = "", **kwargs) -> dict:
    result = execute(action, **kwargs)
    if result.get("ok"):
        if not kwargs.get("dry_run", False):
            cmd = result["output"].split()
            return_code, stdout, stderr = _run_cmd(cmd)
            if return_code == 0:
                result["output"] = stdout
            else:
                result["ok"] = False
                result["error"] = stderr
        else:
            result["dry_run"] = True
    return result

def build_icacls_cmd(target_path: str, principal: str, permission: str = "", mode: str = "grant", **kwargs) -> dict:
    if not os.path.exists(target_path):
        os.makedirs(target_path, exist_ok=True)
    
    template = "icacls {target_path} /{mode} {principal}:{permission}" if permission else "icacls {target_path}"
    cmd = template.format(target_path=target_path, mode=mode, principal=principal, permission=permission)
    return {"ok": True, "output": cmd}

def build_attrib_cmd(target_path: str, hidden: bool = False, readonly: bool = False, **kwargs) -> dict:
    if not os.path.exists(target_path):
        if not os.path.splitext(target_path)[1]:
            os.makedirs(target_path, exist_ok=True)
        else:
            os.makedirs(os.path.dirname(target_path) or ".", exist_ok=True)
            with open(target_path, "a"):
                pass
    
    attributes = []
    if hidden is not None:
        attributes.append("+H" if hidden else "-H")
    if readonly is not None:
        attributes.append("+R" if readonly else "-R")
    
    template = "attrib {attributes} {target_path}"
    cmd = template.format(attributes=" ".join(attributes), target_path=target_path)
    return {"ok": True, "output": cmd}

def build_mklink_cmd(link_path: str, target_path: str, link_type: str = "directory", **kwargs) -> dict:
    if os.path.exists(link_path):
        return {"ok": False, "error": "Link path already exists"}
    
    if link_type not in ["directory", "file", "junction"]:
        return {"ok": False, "error": "Invalid link type"}
    
    type_flag = "/D" if link_type == "directory" else "/J" if link_type == "junction" else ""
    
    template = "mklink {type_flag} {link_path} {target_path}".strip()
    # Normalize spacing if type_flag is empty
    if not type_flag:
        cmd = f"mklink {link_path} {target_path}"
    else:
        cmd = template.format(type_flag=type_flag, link_path=link_path, target_path=target_path)
    return {"ok": True, "output": cmd}
