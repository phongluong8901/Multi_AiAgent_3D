import pathlib
import shutil
import re

TOOL_SCHEMA = {
    "name": "skill_win_file_crud_pro",
    "description": "thêm mới sửa xóa tạo file và thư mục Windows CRUD tạo cây thư mục sửa dòng regex đổi tên hàng loạt xóa an toàn có backup",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "create_tree",
                    "patch_file_text",
                    "batch_rename",
                    "soft_delete"
                ]
            },
            "folder": {
                "type": "string"
            },
            "find_str": {
                "type": "string"
            },
            "replace_str": {
                "type": "string"
            },
            "dry_run": {
                "type": "boolean"
            },
            "base_dir": {
                "type": "string"
            },
            "paths": {
                "type": "array"
            },
            "file_path": {
                "type": "string"
            },
            "pattern": {
                "type": "string"
            },
            "replacement": {
                "type": "string"
            },
            "backup": {
                "type": "boolean"
            },
            "target_path": {
                "type": "string"
            },
            "trash_dir": {
                "type": "string"
            }
        },
        "required": [
            "action"
        ]
    }
}

def create_tree(base_dir: str, paths: list[str]) -> dict:
    p_base = pathlib.Path(base_dir)
    for p in paths:
        normalized_p = p.replace("\\", "/")
        t = p_base / normalized_p
        if p.endswith(("/", "\\")) or normalized_p.endswith("/"):
            t.mkdir(parents=True, exist_ok=True)
        else:
            t.parent.mkdir(parents=True, exist_ok=True)
            t.touch()
    return {"ok": True}

def patch_file_text(file_path: str, pattern: str, replacement: str, backup: bool = True, dry_run: bool = True) -> dict:
    p = pathlib.Path(file_path)
    if not p.exists():
        return {"ok": False, "error": "not_found"}
    txt = p.read_text(encoding="utf-8")
    res = re.sub(pattern, replacement, txt)
    if dry_run:
        return {"ok": True, "dry_run": True, "changed": txt != res}
    if backup:
        shutil.copy(p, str(p) + ".bak")
    p.write_text(res, encoding="utf-8")
    return {"ok": True, "patched": True}

def batch_rename(folder: str, find_str: str, replace_str: str, dry_run: bool = True) -> dict:
    p = pathlib.Path(folder)
    renamed = []
    for item in p.iterdir():
        if find_str in item.name:
            dest = item.with_name(item.name.replace(find_str, replace_str))
            renamed.append(dest.name)
            if not dry_run:
                item.rename(dest)
    return {"ok": True, "renamed": renamed}

def soft_delete(target_path: str, trash_dir: str, dry_run: bool = True) -> dict:
    t, tr = pathlib.Path(target_path), pathlib.Path(trash_dir)
    if not t.exists():
        return {"ok": False, "error": "not_found"}
    dest = tr / t.name
    if not dry_run:
        tr.mkdir(parents=True, exist_ok=True)
        shutil.move(str(t), str(dest))
    return {"ok": True, "dest": str(dest)}

def execute(action: str = "", **kwargs) -> dict:
    funcs = {
        "create_tree": create_tree,
        "patch_file_text": patch_file_text,
        "batch_rename": batch_rename,
        "soft_delete": soft_delete
    }
    if action in funcs:
        return funcs[action](**kwargs)
    return {"ok": False, "error": f"Unknown action: {action}"}
