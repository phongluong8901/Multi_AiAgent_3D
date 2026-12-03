"""Token-saving repository structure, symbol outline, sliced reader, and context packer."""

import ast
import os
import re
from pathlib import Path
from typing import Any, Dict, List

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
    "name": "skill_code_repo_context",
    "description": "Tiết kiệm 70-85% input token khi đọc codebase: tạo sơ đồ cây thư mục gọn, trích xuất danh sách hàm/class kèm số dòng, đọc lát cắt dòng file, và đóng gói ngữ cảnh liên quan nhất theo ngân sách ký tự.",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["repo_map", "extract_outline", "read_slice", "pack_relevant_context"],
            },
            "root_dir": {"type": "string", "description": "Thư mục gốc dự án"},
            "file_path": {"type": "string", "description": "Đường dẫn tới file mã nguồn"},
            "workspace_root": {"type": "string", "description": "Thư mục gốc an toàn (tùy chọn)"},
            "query": {"type": "string", "description": "Từ khóa nhiệm vụ để gom ngữ cảnh liên quan"},
            "max_depth": {"type": "integer", "description": "Độ sâu tối đa cây thư mục (mặc định 3)"},
            "max_files": {"type": "integer", "description": "Số file tối đa (mặc định 120)"},
            "max_symbols": {"type": "integer", "description": "Số symbol tối đa khi outline (mặc định 80)"},
            "start_line": {"type": "integer", "description": "Dòng bắt đầu đọc (1-based)"},
            "end_line": {"type": "integer", "description": "Dòng kết thúc đọc (tối đa +250 dòng/lần)"},
            "max_chars": {"type": "integer", "description": "Giới hạn ký tự ngữ cảnh trả về (mặc định 6000)"},
        },
        "required": ["action"],
    },
}

_TS_OUTLINE_RE = re.compile(
    r"^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?"
    r"(?:function\s+([A-Za-z0-9_$]+)|class\s+([A-Za-z0-9_$]+)|interface\s+([A-Za-z0-9_$]+)|"
    r"type\s+([A-Za-z0-9_$]+)\s*=|(?:const|let)\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s+)?\([^)]*\)\s*=>)"
)
_RUST_OUTLINE_RE = re.compile(
    r"^\s*(?:pub(?:\([^)]+\))?\s+)?(?:async\s+)?(fn|struct|enum|impl|trait|mod)\s+([A-Za-z0-9_<>:]+)"
)
_CSS_OUTLINE_RE = re.compile(r"^([.#@][A-Za-z0-9_:\-.\s,>*\[\]=]+)\{")


def _should_skip_dir(name: str) -> bool:
    return name in IGNORE_DIRS or name.startswith("target_")


def _is_binary(path: Path) -> bool:
    try:
        with open(path, "rb") as f:
            return b"\x00" in f.read(1024)
    except OSError:
        return True


def repo_map(root_dir: str = ".", max_depth: int = 3, max_files: int = 120) -> Dict[str, Any]:
    root = Path(root_dir).resolve()
    if not root.is_dir():
        return {"ok": False, "error": f"Thư mục không tồn tại: {root_dir}"}

    lines: List[str] = [f"{root.name}/"]
    ext_counts: Dict[str, int] = {}
    file_count = 0
    truncated = False

    def walk(dir_path: Path, depth: int, prefix: str) -> None:
        nonlocal file_count, truncated
        if depth > max_depth or truncated:
            return
        try:
            children = sorted(dir_path.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
        except OSError:
            return
        kept: List[Path] = []
        for ch in children:
            if ch.is_dir() and _should_skip_dir(ch.name):
                continue
            kept.append(ch)

        for idx, ch in enumerate(kept):
            if file_count >= max_files:
                truncated = True
                return
            connector = "`-- " if idx == len(kept) - 1 else "|-- "
            next_prefix = prefix + ("    " if idx == len(kept) - 1 else "|   ")
            if ch.is_dir():
                lines.append(f"{prefix}{connector}{ch.name}/")
                walk(ch, depth + 1, next_prefix)
            else:
                file_count += 1
                ext = ch.suffix.lower() or "<noext>"
                ext_counts[ext] = ext_counts.get(ext, 0) + 1
                lines.append(f"{prefix}{connector}{ch.name}")

    walk(root, 1, "")
    return {
        "ok": True,
        "root": str(root),
        "total_files_shown": file_count,
        "truncated": truncated,
        "languages": dict(sorted(ext_counts.items(), key=lambda kv: -kv[1])[:12]),
        "tree": "\n".join(lines),
    }


def extract_outline(file_path: str, max_symbols: int = 80) -> Dict[str, Any]:
    p = Path(file_path)
    if not p.is_file():
        return {"ok": False, "error": f"File không tồn tại: {file_path}"}
    try:
        text = p.read_text(encoding="utf-8", errors="ignore")
    except OSError as e:
        return {"ok": False, "error": str(e)}

    ext = p.suffix.lower()
    symbols: List[Dict[str, Any]] = []

    if ext == ".py":
        try:
            tree = ast.parse(text)
            for node in ast.walk(tree):
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    args = [a.arg for a in node.args.args][:6]
                    prefix = "async def" if isinstance(node, ast.AsyncFunctionDef) else "def"
                    symbols.append(
                        {"line": node.lineno, "kind": prefix, "name": f"{node.name}({', '.join(args)})"}
                    )
                elif isinstance(node, ast.ClassDef):
                    symbols.append({"line": node.lineno, "kind": "class", "name": node.name})
            symbols.sort(key=lambda s: s["line"])
        except SyntaxError as e:
            return {"ok": False, "error": f"SyntaxError line {e.lineno}: {e.msg}"}
    else:
        for i, line in enumerate(text.splitlines(), 1):
            if len(symbols) >= max_symbols:
                break
            if ext in (".ts", ".tsx", ".js", ".jsx", ".mjs"):
                m = _TS_OUTLINE_RE.match(line)
                if m:
                    name = next((g for g in m.groups() if g), "")
                    if name:
                        symbols.append({"line": i, "kind": "decl", "name": name})
            elif ext == ".rs":
                m = _RUST_OUTLINE_RE.match(line)
                if m:
                    symbols.append({"line": i, "kind": m.group(1), "name": m.group(2)})
            elif ext == ".css":
                m = _CSS_OUTLINE_RE.match(line.strip())
                if m:
                    symbols.append({"line": i, "kind": "selector", "name": m.group(1).strip()[:70]})

    return {
        "ok": True,
        "file": str(p),
        "total_lines": len(text.splitlines()),
        "symbols": symbols[:max_symbols],
    }


def read_slice(
    file_path: str, start_line: int = 1, end_line: int = 120, workspace_root: str = ""
) -> Dict[str, Any]:
    p = Path(file_path).resolve()
    if workspace_root:
        root = Path(workspace_root).resolve()
        try:
            p.relative_to(root)
        except ValueError:
            return {"ok": False, "error": "Bị chặn: file nằm ngoài workspace_root"}

    if not p.is_file():
        return {"ok": False, "error": f"File không tồn tại: {file_path}"}

    start = max(1, int(start_line or 1))
    end = max(start, int(end_line or (start + 119)))
    if end - start + 1 > 250:
        end = start + 249

    try:
        all_lines = p.read_text(encoding="utf-8", errors="ignore").splitlines()
    except OSError as e:
        return {"ok": False, "error": str(e)}

    sliced = all_lines[start - 1 : end]
    numbered = "\n".join(f"{idx}: {ln}" for idx, ln in enumerate(sliced, start))
    return {
        "ok": True,
        "file": str(p),
        "start_line": start,
        "end_line": min(end, len(all_lines)),
        "total_lines": len(all_lines),
        "content": numbered,
    }


def pack_relevant_context(
    root_dir: str = ".", query: str = "", max_files: int = 6, max_chars: int = 6000
) -> Dict[str, Any]:
    root = Path(root_dir).resolve()
    if not root.is_dir():
        return {"ok": False, "error": f"Thư mục không tồn tại: {root_dir}"}

    terms = [t.lower() for t in re.split(r"[^A-Za-z0-9_]+", query or "") if len(t) >= 2]
    code_exts = {".py", ".ts", ".tsx", ".js", ".jsx", ".rs", ".css", ".html", ".json"}
    scored: List[tuple] = []

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if not _should_skip_dir(d)]
        for fn in filenames:
            fp = Path(dirpath) / fn
            if fp.suffix.lower() not in code_exts:
                continue
            try:
                if fp.stat().st_size > MAX_FILE_BYTES or _is_binary(fp):
                    continue
                rel = str(fp.relative_to(root)).replace("\\", "/")
                txt = fp.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue

            low_rel = rel.lower()
            low_txt = txt.lower()
            score = 0
            hit_lines: List[int] = []
            for term in terms:
                if term in low_rel:
                    score += 5
                cnt = low_txt.count(term)
                if cnt > 0:
                    score += min(cnt, 8)
            if score > 0 or not terms:
                lines = txt.splitlines()
                for idx, ln in enumerate(lines, 1):
                    ll = ln.lower()
                    if any(t in ll for t in terms):
                        hit_lines.append(idx)
                        if len(hit_lines) >= 6:
                            break
                scored.append((score, rel, fp, lines, hit_lines))

    scored.sort(key=lambda x: (-x[0], x[1]))
    chosen = scored[: max(1, int(max_files or 6))]
    chunks: List[str] = []
    used = 0
    budget = max(800, int(max_chars or 6000))

    for score, rel, fp, lines, hit_lines in chosen:
        outline = extract_outline(str(fp), max_symbols=18)
        syms = ", ".join(f"{s['name']}@{s['line']}" for s in outline.get("symbols", [])[:12])
        header = f"=== {rel} ({len(lines)}L, score={score}) ==="
        if syms:
            header += f"\nSymbols: {syms}"
        snippet_parts: List[str] = []
        if hit_lines:
            for ln_no in hit_lines[:3]:
                lo = max(1, ln_no - 2)
                hi = min(len(lines), ln_no + 3)
                block = "\n".join(f"  {k}: {lines[k - 1]}" for k in range(lo, hi + 1))
                snippet_parts.append(block)
        else:
            snippet_parts.append("\n".join(f"  {k}: {lines[k - 1]}" for k in range(1, min(len(lines), 15) + 1)))

        entry = header + "\n" + "\n...\n".join(snippet_parts)
        if used + len(entry) > budget:
            remain = budget - used
            if remain > 160:
                chunks.append(entry[:remain] + "\n...[truncated]")
                used = budget
            break
        chunks.append(entry)
        used += len(entry) + 2

    return {
        "ok": True,
        "query": query,
        "files_included": len(chunks),
        "chars_used": used,
        "context": "\n\n".join(chunks),
    }


def execute(action: str = "repo_map", **kwargs) -> Dict[str, Any]:
    if action == "repo_map":
        return repo_map(
            root_dir=kwargs.get("root_dir", "."),
            max_depth=int(kwargs.get("max_depth", 3)),
            max_files=int(kwargs.get("max_files", 120)),
        )
    if action == "extract_outline":
        return extract_outline(
            file_path=kwargs.get("file_path", ""),
            max_symbols=int(kwargs.get("max_symbols", 80)),
        )
    if action == "read_slice":
        return read_slice(
            file_path=kwargs.get("file_path", ""),
            start_line=int(kwargs.get("start_line", 1)),
            end_line=int(kwargs.get("end_line", 120)),
            workspace_root=kwargs.get("workspace_root", ""),
        )
    if action == "pack_relevant_context":
        return pack_relevant_context(
            root_dir=kwargs.get("root_dir", "."),
            query=kwargs.get("query", ""),
            max_files=int(kwargs.get("max_files", 6)),
            max_chars=int(kwargs.get("max_chars", 6000)),
        )
    return {"ok": False, "error": f"Unknown action: {action}"}
