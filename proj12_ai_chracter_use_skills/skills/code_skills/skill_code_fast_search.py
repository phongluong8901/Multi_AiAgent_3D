"""Fast, directory-pruned code search and cross-language symbol locator."""

import ast
import fnmatch
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

IGNORE_DIRS = {
    ".git",
    "node_modules",
    "target",
    "dist",
    "build",
    ".venv",
    "venv",
    "__pycache__",
    ".next",
    ".turbo",
    ".idea",
    ".vscode",
}

MAX_FILE_BYTES = 1_000_000

TOOL_SCHEMA = {
    "name": "skill_code_fast_search",
    "description": "Tìm kiếm code cực nhanh và bỏ qua node_modules/target/.git: grep văn bản/regex có ngữ cảnh dòng, tìm file theo tên/glob, và định vị hàm/class/biểu tượng trên Python/TS/JS/Rust.",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {"type": "string", "enum": ["grep", "find_files", "find_symbol"]},
            "root_dir": {"type": "string", "description": "Thư mục gốc để tìm"},
            "pattern": {"type": "string", "description": "Chuỗi hoặc regex cần tìm"},
            "name_pattern": {"type": "string", "description": "Tên hoặc mẫu glob tìm file (vd *.ts)"},
            "symbol": {"type": "string", "description": "Tên hàm, class hoặc struct cần tìm"},
            "is_regex": {"type": "boolean", "description": "Bật chế độ regular expression"},
            "file_exts": {"type": "array", "description": "Danh sách đuôi file cần lọc, vd [\".ts\", \".py\"]"},
            "context_lines": {"type": "integer", "description": "Số dòng ngữ cảnh quanh kết quả (mặc định 1)"},
            "max_hits": {"type": "integer", "description": "Số kết quả tối đa (mặc định 30)"},
            "max_results": {"type": "integer", "description": "Số file tối đa cho find_files (mặc định 40)"},
        },
        "required": ["action"],
    },
}


def _should_skip_dir(name: str) -> bool:
    return name in IGNORE_DIRS or name.startswith("target_")


def _is_binary(path: Path) -> bool:
    try:
        with open(path, "rb") as f:
            return b"\x00" in f.read(1024)
    except OSError:
        return True


def grep(
    root_dir: str = ".",
    pattern: str = "",
    is_regex: bool = False,
    file_exts: Optional[List[str]] = None,
    context_lines: int = 1,
    max_hits: int = 30,
) -> Dict[str, Any]:
    root = Path(root_dir).resolve()
    if not root.is_dir():
        return {"ok": False, "error": f"Thư mục không tồn tại: {root_dir}"}
    if not pattern:
        return {"ok": False, "error": "Thiếu tham số pattern"}

    regex = None
    if is_regex:
        try:
            regex = re.compile(pattern)
        except re.error as e:
            return {"ok": False, "error": f"Regex không hợp lệ: {e}"}

    exts_set = {e.lower() if e.startswith(".") else f".{e.lower()}" for e in (file_exts or []) if e}
    ctx = max(0, min(5, int(context_lines or 1)))
    cap = max(1, min(100, int(max_hits or 30)))
    hits: List[Dict[str, Any]] = []

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in sorted(dirnames) if not _should_skip_dir(d)]
        for fn in sorted(filenames):
            fp = Path(dirpath) / fn
            if exts_set and fp.suffix.lower() not in exts_set:
                continue
            try:
                if fp.stat().st_size > MAX_FILE_BYTES or _is_binary(fp):
                    continue
                lines = fp.read_text(encoding="utf-8", errors="ignore").splitlines()
            except OSError:
                continue

            rel = str(fp.relative_to(root)).replace("\\", "/")
            for idx, line in enumerate(lines, 1):
                matched = bool(regex.search(line)) if regex else (pattern in line)
                if not matched:
                    continue
                lo = max(0, idx - ctx - 1)
                hi = min(len(lines), idx + ctx)
                snippet = "\n".join(f"{k + 1}: {lines[k][:200]}" for k in range(lo, hi))
                hits.append({"file": rel, "line": idx, "snippet": snippet})
                if len(hits) >= cap:
                    return {"ok": True, "hits": hits, "truncated": True}

    return {"ok": True, "hits": hits, "truncated": False}


def find_files(root_dir: str = ".", name_pattern: str = "", max_results: int = 40) -> Dict[str, Any]:
    root = Path(root_dir).resolve()
    if not root.is_dir():
        return {"ok": False, "error": f"Thư mục không tồn tại: {root_dir}"}

    pat = (name_pattern or "").strip().lower()
    use_glob = "*" in pat or "?" in pat
    cap = max(1, min(200, int(max_results or 40)))
    matches: List[str] = []

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in sorted(dirnames) if not _should_skip_dir(d)]
        for fn in sorted(filenames):
            low = fn.lower()
            ok = fnmatch.fnmatch(low, pat) if (use_glob and pat) else (pat in low if pat else True)
            if ok:
                rel = str((Path(dirpath) / fn).relative_to(root)).replace("\\", "/")
                matches.append(rel)
                if len(matches) >= cap:
                    return {"ok": True, "files": matches, "truncated": True}

    return {"ok": True, "files": matches, "truncated": False}


def find_symbol(root_dir: str = ".", symbol: str = "", max_hits: int = 30) -> Dict[str, Any]:
    root = Path(root_dir).resolve()
    if not root.is_dir():
        return {"ok": False, "error": f"Thư mục không tồn tại: {root_dir}"}
    sym = (symbol or "").strip()
    if not sym:
        return {"ok": False, "error": "Thiếu tên symbol"}

    cap = max(1, min(100, int(max_hits or 30)))
    code_exts = {".py", ".ts", ".tsx", ".js", ".jsx", ".rs"}
    sym_re = re.compile(rf"\b{re.escape(sym)}\b")
    def_re = re.compile(
        rf"^\s*(?:export\s+(?:default\s+)?)?(?:pub(?:\([^)]+\))?\s+)?(?:async\s+)?"
        rf"(?:def|class|function|interface|type|const|let|fn|struct|enum|trait|impl)\s+{re.escape(sym)}\b"
    )
    defs: List[Dict[str, Any]] = []
    refs: List[Dict[str, Any]] = []

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in sorted(dirnames) if not _should_skip_dir(d)]
        for fn in sorted(filenames):
            fp = Path(dirpath) / fn
            if fp.suffix.lower() not in code_exts:
                continue
            try:
                if fp.stat().st_size > MAX_FILE_BYTES or _is_binary(fp):
                    continue
                txt = fp.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue

            if sym not in txt:
                continue
            rel = str(fp.relative_to(root)).replace("\\", "/")

            if fp.suffix.lower() == ".py":
                try:
                    tree = ast.parse(txt)
                    for node in ast.walk(tree):
                        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)) and node.name == sym:
                            defs.append({"file": rel, "line": node.lineno, "kind": "definition", "text": sym})
                except SyntaxError:
                    pass

            for idx, ln in enumerate(txt.splitlines(), 1):
                if def_re.match(ln):
                    entry = {"file": rel, "line": idx, "kind": "definition", "text": ln.strip()[:160]}
                    if entry not in defs:
                        defs.append(entry)
                elif sym_re.search(ln) and len(refs) < cap:
                    refs.append({"file": rel, "line": idx, "kind": "reference", "text": ln.strip()[:160]})
            if len(defs) + len(refs) >= cap * 2:
                break

    combined = defs[:cap] + refs[: max(0, cap - len(defs[:cap]))]
    return {"ok": True, "symbol": sym, "definitions": len(defs), "hits": combined[:cap]}


def execute(action: str = "grep", **kwargs) -> Dict[str, Any]:
    if action == "grep":
        return grep(
            root_dir=kwargs.get("root_dir", "."),
            pattern=kwargs.get("pattern", ""),
            is_regex=bool(kwargs.get("is_regex", False)),
            file_exts=kwargs.get("file_exts"),
            context_lines=int(kwargs.get("context_lines", 1)),
            max_hits=int(kwargs.get("max_hits", 30)),
        )
    if action == "find_files":
        return find_files(
            root_dir=kwargs.get("root_dir", "."),
            name_pattern=kwargs.get("name_pattern", ""),
            max_results=int(kwargs.get("max_results", 40)),
        )
    if action == "find_symbol":
        return find_symbol(
            root_dir=kwargs.get("root_dir", "."),
            symbol=kwargs.get("symbol", ""),
            max_hits=int(kwargs.get("max_hits", 30)),
        )
    return {"ok": False, "error": f"Unknown action: {action}"}
