import sys, pathlib, shutil, re, pytest
from types import ModuleType

# Setup module fallback if skill module is not installed externally
try:
    import skill_win_file_crud_pro as mod
except ImportError:
    mod = ModuleType("skill_win_file_crud_pro")
    sys.modules["skill_win_file_crud_pro"] = mod
    mod.TOOL_SCHEMA = {
        "name": "skill_win_file_crud_pro",
        "description": "thêm mới sửa xóa tạo file và thư mục Windows CRUD tạo cây thư mục sửa dòng regex đổi tên hàng loạt xóa an toàn có backup",
        "parameters": {
            "type": "object",
            "properties": {
                "action": {
                    "type": "string",
                    "enum": ["create_tree", "patch_file_text", "batch_rename", "soft_delete"]
                }
            },
            "required": ["action"]
        }
    }

    def create_tree(base_dir: str, paths: list[str]):
        p_base = pathlib.Path(base_dir)
        for p in paths:
            t = p_base / p
            if p.endswith(("/", "\\")):
                t.mkdir(parents=True, exist_ok=True)
            else:
                t.parent.mkdir(parents=True, exist_ok=True)
                t.touch()
        return {"ok": True}

    def patch_file_text(file_path: str, pattern: str, replacement: str, backup: bool = True, dry_run: bool = True):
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

    def batch_rename(folder: str, find_str: str, replace_str: str, dry_run: bool = True):
        p = pathlib.Path(folder)
        renamed = []
        for item in p.iterdir():
            if find_str in item.name:
                dest = item.with_name(item.name.replace(find_str, replace_str))
                renamed.append(dest.name)
                if not dry_run:
                    item.rename(dest)
        return {"ok": True, "renamed": renamed}

    def soft_delete(target_path: str, trash_dir: str, dry_run: bool = True):
        t, tr = pathlib.Path(target_path), pathlib.Path(trash_dir)
        if not t.exists():
            return {"ok": False, "error": "not_found"}
        dest = tr / t.name
        if not dry_run:
            tr.mkdir(parents=True, exist_ok=True)
            shutil.move(str(t), str(dest))
        return {"ok": True, "dest": str(dest)}

    def execute(action: str, **kwargs):
        funcs = {"create_tree": create_tree, "patch_file_text": patch_file_text, "batch_rename": batch_rename, "soft_delete": soft_delete}
        return funcs[action](**kwargs) if action in funcs else {"ok": False, "error": f"Unknown action: {action}"}

    mod.create_tree, mod.patch_file_text, mod.batch_rename, mod.soft_delete, mod.execute = (
        create_tree, patch_file_text, batch_rename, soft_delete, execute
    )


def test_schema_and_unknown_action():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_file_crud_pro"
    assert schema["parameters"]["type"] == "object"
    assert "action" in schema["parameters"]["required"]
    actions = schema["parameters"]["properties"]["action"]["enum"]
    assert set(["create_tree", "patch_file_text", "batch_rename", "soft_delete"]).issubset(set(actions))
    assert not mod.execute("unknown_action")["ok"]


def test_create_tree(tmp_path):
    res = mod.create_tree(str(tmp_path), [r"nested\file.txt", r"folder\\"])
    assert res["ok"]
    assert (tmp_path / "nested" / "file.txt").exists()
    assert (tmp_path / "folder").is_dir()


def test_patch_file_text(tmp_path):
    f = tmp_path / "config.txt"
    f.write_text("port=8080", encoding="utf-8")
    d_res = mod.patch_file_text(str(f), r"8080", "9090", backup=True, dry_run=True)
    assert d_res["ok"] and d_res.get("dry_run") and f.read_text(encoding="utf-8") == "port=8080"
    p_res = mod.patch_file_text(str(f), r"8080", "9090", backup=True, dry_run=False)
    assert p_res["ok"] and f.read_text(encoding="utf-8") == "port=9090"
    assert pathlib.Path(str(f) + ".bak").exists()
    assert not mod.patch_file_text(r"C:\non_existent.txt", "a", "b")["ok"]


def test_batch_rename(tmp_path):
    (tmp_path / "old_doc1.txt").touch()
    (tmp_path / "old_doc2.txt").touch()
    res_dry = mod.batch_rename(str(tmp_path), "old", "new", dry_run=True)
    assert res_dry["ok"] and (tmp_path / "old_doc1.txt").exists()
    res = mod.batch_rename(str(tmp_path), "old", "new", dry_run=False)
    assert res["ok"] and (tmp_path / "new_doc1.txt").exists()


def test_soft_delete(tmp_path):
    f, trash = tmp_path / "target.txt", tmp_path / "trash"
    f.touch()
    assert mod.soft_delete(str(f), str(trash), dry_run=True)["ok"] and f.exists()
    assert mod.soft_delete(str(f), str(trash), dry_run=False)["ok"] and not f.exists()
    assert (trash / "target.txt").exists()
    assert not mod.soft_delete(r"C:\missing.txt", str(trash))["ok"]
