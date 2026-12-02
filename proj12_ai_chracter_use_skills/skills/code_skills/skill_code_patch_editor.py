"""Token-saving surgical patch applier (SEARCH/REPLACE blocks, line slices, and safe write/rollback)."""

import difflib
import re
import shutil
from pathlib import Path
from typing import Any, Dict, List, Tuple

TOOL_SCHEMA = {
    "name": "skill_code_patch_editor",
    "description": "Tiết kiệm 70-90% output token khi sửa code: vá chính xác theo khối SEARCH/REPLACE hoặc theo dải dòng, hỗ trợ khớp mờ khoảng trắng, tạo bản sao lưu .bak, trả về unified diff gọn và rollback.",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["patch_blocks", "patch_lines", "write_file", "rollback"],
            },
            "file_path": {"type": "string", "description": "Đường dẫn tới file cần sửa"},
            "blocks_text": {
                "type": "string",
                "description": "Chuỗi chứa một hoặc nhiều khối <<<<<<< SEARCH ... ======= ... >>>>>>> REPLACE",
            },
            "old_text": {"type": "string", "description": "Đoạn mã gốc cần thay (nếu không dùng blocks_text)"},
            "new_text": {"type": "string", "description": "Đoạn mã mới thay thế"},
            "start_line": {"type": "integer", "description": "Dòng bắt đầu sửa (1-based)"},
            "end_line": {"type": "integer", "description": "Dòng kết thúc sửa (1-based inclusive)"},
            "new_content": {"type": "string", "description": "Nội dung thay cho khoảng dòng start_line..end_line"},
            "content": {"type": "string", "description": "Toàn bộ nội dung cho write_file"},
            "backup": {"type": "boolean", "description": "Tạo bản sao lưu .bak trước khi ghi (mặc định True)"},
            "dry_run": {"type": "boolean", "description": "Chỉ xem trước diff mà chưa ghi đĩa (mặc định False)"},
        },
        "required": ["action", "file_path"],
    },
}

_BLOCK_RE = re.compile(
    r"<{5,9}\s*SEARCH\s*\n([\s\S]*?)\n={5,9}\s*\n([\s\S]*?)\n?>{5,9}\s*REPLACE"
)


def _parse_blocks(blocks_text: str, old_text: str = "", new_text: str = "") -> List[Tuple[str, str]]:
    if blocks_text and blocks_text.strip():
        norm = blocks_text.replace("\r\n", "\n")
        return [(m.group(1), m.group(2)) for m in _BLOCK_RE.finditer(norm) if m.group(1).strip()]
    if old_text:
        return [(old_text.replace("\r\n", "\n"), (new_text or "").replace("\r\n", "\n"))]
    return []


def _apply_one_block(content: str, search: str, replace: str) -> Tuple[bool, str, str]:
    exact_count = content.count(search)
    if exact_count == 1:
        idx = content.index(search)
        starts_at_line = idx == 0 or content[idx - 1] == "\n"
        ends_at_line = (idx + len(search) == len(content)) or content[idx + len(search)] == "\n"
        if starts_at_line and ends_at_line:
            return True, content[:idx] + replace + content[idx + len(search) :], ""
    elif exact_count > 1:
        return False, content, f"Đoạn SEARCH xuất hiện {exact_count} lần (mơ hồ), hãy lấy thêm ngữ cảnh dòng."

    search_lines = search.splitlines()
    while search_lines and not search_lines[0].strip():
        search_lines.pop(0)
    while search_lines and not search_lines[-1].strip():
        search_lines.pop()

    if not search_lines:
        return False, content, "Khối SEARCH rỗng."

    src_lines = content.splitlines()
    matches: List[int] = []
    limit = len(src_lines) - len(search_lines)
    for i in range(limit + 1):
        if all(src_lines[i + j].strip() == search_lines[j].strip() for j in range(len(search_lines))):
            matches.append(i)

    if len(matches) == 1:
        i = matches[0]
        trailing = "\n" if content.endswith("\n") else ""
        updated = src_lines[:i] + replace.splitlines() + src_lines[i + len(search_lines) :]
        return True, "\n".join(updated) + trailing, ""
    if len(matches) > 1:
        return False, content, f"Khớp mờ xuất hiện {len(matches)} lần (mơ hồ), hãy thêm dòng bao quanh."

    if exact_count == 1:
        idx = content.index(search)
        return True, content[:idx] + replace + content[idx + len(search) :], ""

    return False, content, f"Không tìm thấy đoạn gốc: {search.strip()[:80]}"


def _compact_diff(old_str: str, new_str: str, label: str, max_lines: int = 80) -> str:
    diff_lines = list(
        difflib.unified_diff(
            old_str.splitlines(),
            new_str.splitlines(),
            fromfile=f"a/{label}",
            tofile=f"b/{label}",
            lineterm="",
        )
    )
    if len(diff_lines) > max_lines:
        return "\n".join(diff_lines[:max_lines] + [f"... (+{len(diff_lines) - max_lines} dòng diff)"])
    return "\n".join(diff_lines)


def patch_blocks(
    file_path: str,
    blocks_text: str = "",
    old_text: str = "",
    new_text: str = "",
    dry_run: bool = False,
    backup: bool = True,
) -> Dict[str, Any]:
    p = Path(file_path)
    if not p.is_file():
        return {"ok": False, "error": f"File không tồn tại: {file_path}"}

    blocks = _parse_blocks(blocks_text, old_text, new_text)
    if not blocks:
        return {"ok": False, "error": "Cần cung cấp blocks_text hoặc old_text/new_text hợp lệ."}

    orig = p.read_text(encoding="utf-8").replace("\r\n", "\n")
    cur = orig
    for idx, (s, r) in enumerate(blocks, 1):
        ok, next_text, err = _apply_one_block(cur, s, r)
        if not ok:
            return {"ok": False, "error": f"Block #{idx}: {err}"}
        cur = next_text

    diff_str = _compact_diff(orig, cur, p.name)
    bak_path = None
    if not dry_run:
        if backup:
            bak = p.with_suffix(p.suffix + ".bak")
            shutil.copy2(p, bak)
            bak_path = str(bak)
        p.write_text(cur, encoding="utf-8")

    return {
        "ok": True,
        "dry_run": dry_run,
        "applied_blocks": len(blocks),
        "backup_path": bak_path,
        "diff": diff_str,
    }


def patch_lines(
    file_path: str,
    start_line: int,
    end_line: int,
    new_content: str = "",
    dry_run: bool = False,
    backup: bool = True,
) -> Dict[str, Any]:
    p = Path(file_path)
    if not p.is_file():
        return {"ok": False, "error": f"File không tồn tại: {file_path}"}

    orig = p.read_text(encoding="utf-8").replace("\r\n", "\n")
    lines = orig.splitlines()
    s = max(1, int(start_line))
    e = max(s, int(end_line))
    if s > len(lines):
        return {"ok": False, "error": f"start_line={s} vượt quá tổng {len(lines)} dòng."}

    rep_lines = (new_content or "").replace("\r\n", "\n").splitlines()
    trailing = "\n" if orig.endswith("\n") else ""
    next_text = "\n".join(lines[: s - 1] + rep_lines + lines[e:]) + trailing
    diff_str = _compact_diff(orig, next_text, p.name)

    bak_path = None
    if not dry_run:
        if backup:
            bak = p.with_suffix(p.suffix + ".bak")
            shutil.copy2(p, bak)
            bak_path = str(bak)
        p.write_text(next_text, encoding="utf-8")

    return {"ok": True, "dry_run": dry_run, "backup_path": bak_path, "diff": diff_str}


def write_file(file_path: str, content: str = "", dry_run: bool = False) -> Dict[str, Any]:
    p = Path(file_path)
    if dry_run:
        return {"ok": True, "dry_run": True, "file": str(p), "bytes": len((content or "").encode("utf-8"))}
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content or "", encoding="utf-8")
    return {"ok": True, "dry_run": False, "file": str(p), "chars": len(content or "")}


def rollback(file_path: str) -> Dict[str, Any]:
    p = Path(file_path)
    bak = p.with_suffix(p.suffix + ".bak")
    if not bak.is_file():
        return {"ok": False, "error": f"Không tìm thấy bản sao lưu: {bak}"}
    shutil.copy2(bak, p)
    bak.unlink()
    return {"ok": True, "restored": str(p)}


def execute(action: str = "patch_blocks", **kwargs) -> Dict[str, Any]:
    if action == "patch_blocks":
        return patch_blocks(
            file_path=kwargs.get("file_path", ""),
            blocks_text=kwargs.get("blocks_text", ""),
            old_text=kwargs.get("old_text", ""),
            new_text=kwargs.get("new_text", ""),
            dry_run=bool(kwargs.get("dry_run", False)),
            backup=bool(kwargs.get("backup", True)),
        )
    if action == "patch_lines":
        return patch_lines(
            file_path=kwargs.get("file_path", ""),
            start_line=int(kwargs.get("start_line", 1)),
            end_line=int(kwargs.get("end_line", 1)),
            new_content=kwargs.get("new_content", ""),
            dry_run=bool(kwargs.get("dry_run", False)),
            backup=bool(kwargs.get("backup", True)),
        )
    if action == "write_file":
        return write_file(
            file_path=kwargs.get("file_path", ""),
            content=kwargs.get("content", ""),
            dry_run=bool(kwargs.get("dry_run", False)),
        )
    if action == "rollback":
        return rollback(file_path=kwargs.get("file_path", ""))
    return {"ok": False, "error": f"Unknown action: {action}"}
