"""Local code syntax verification, security/emoji audit, and token-compressed test runner."""

import ast
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List

CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)

TOOL_SCHEMA = {
    "name": "skill_code_quality_verify",
    "description": "Kiểm tra cú pháp (.py/.json/.html/.js/.ts), kiểm toán bảo mật + phát hiện emoji/TODO/hàm quá dài, và chạy pytest/test với output nén gọn tiết kiệm token.",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {"type": "string", "enum": ["check_syntax", "audit_code", "run_tests"]},
            "file_path": {"type": "string", "description": "Đường dẫn tới file cần kiểm tra"},
            "cwd": {"type": "string", "description": "Thư mục làm việc khi chạy test (mặc định .)"},
            "command": {"type": "string", "description": "Lệnh test tùy chọn (mặc định tự chạy pytest)"},
            "timeout_sec": {"type": "integer", "description": "Thời gian chờ tối đa khi chạy test (mặc định 45s)"},
            "max_output_chars": {"type": "integer", "description": "Giới hạn ký tự output test (mặc định 2500)"},
        },
        "required": ["action"],
    },
}

_EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF\u23E9-\u23FA]")
_SECRET_RES = [
    ("google_api_key", re.compile(r"\bAIza[0-9A-Za-z\-_]{30,}\b")),
    ("openai_or_sk", re.compile(r"\bsk-[A-Za-z0-9]{20,}\b")),
    ("github_pat", re.compile(r"\bghp_[A-Za-z0-9]{20,}\b")),
    ("private_key", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
]


def _check_balanced_delimiters(text: str) -> str:
    pairs = {"(": ")", "[": "]", "{": "}"}
    closing = {")": "(", "]": "[", "}": "{"}
    stack: List[tuple] = []
    in_str = ""
    escaped = False
    line = 1
    for ch in text:
        if ch == "\n":
            line += 1
        if escaped:
            escaped = False
            continue
        if in_str:
            if ch == "\\":
                escaped = True
            elif ch == in_str:
                in_str = ""
            continue
        if ch in ("'", '"', "`"):
            in_str = ch
        elif ch in pairs:
            stack.append((ch, line))
        elif ch in closing:
            if not stack or stack[-1][0] != closing[ch]:
                return f"Dấu ngoặc '{ch}' không khớp ở dòng {line}"
            stack.pop()
    if stack:
        ch, ln = stack[-1]
        return f"Dấu ngoặc '{ch}' mở ở dòng {ln} chưa được đóng"
    return ""


def check_syntax(file_path: str) -> Dict[str, Any]:
    p = Path(file_path)
    if not p.is_file():
        return {"ok": False, "error": f"File không tồn tại: {file_path}"}
    try:
        text = p.read_text(encoding="utf-8")
    except OSError as e:
        return {"ok": False, "error": str(e)}

    ext = p.suffix.lower()
    if ext == ".py":
        try:
            ast.parse(text)
            return {"ok": True, "lang": "python", "message": "Python syntax valid."}
        except SyntaxError as e:
            return {"ok": False, "lang": "python", "error": f"SyntaxError line {e.lineno}, col {e.offset}: {e.msg}"}

    if ext == ".json":
        try:
            json.loads(text)
            return {"ok": True, "lang": "json", "message": "JSON valid."}
        except json.JSONDecodeError as e:
            return {"ok": False, "lang": "json", "error": f"JSONDecodeError line {e.lineno}, col {e.colno}: {e.msg}"}

    if ext in (".html", ".htm"):
        issues: List[str] = []
        low = text.lower()
        if _EMOJI_RE.search(text):
            issues.append("Chứa emoji trong HTML/JS")
        if re.search(r"(?:\bwindow\.|(?<![\w$.]))(?:alert|prompt|confirm)\s*\(", text):
            issues.append("Đang dùng alert/prompt/confirm của trình duyệt")
        scripts = re.findall(r"<script[^>]*>([\s\S]*?)</script>", text, flags=re.IGNORECASE)
        if not scripts:
            issues.append("Thiếu khối <script>...</script>")
        for idx, sc in enumerate(scripts, 1):
            err = _check_balanced_delimiters(sc)
            if err:
                issues.append(f"<script #{idx}>: {err}")
        if low.count("<script") != low.count("</script>"):
            issues.append("Thẻ <script> không cân xứng")
        if low.count("<style") != low.count("</style>"):
            issues.append("Thẻ <style> không cân xứng")
        return {
            "ok": len(issues) == 0,
            "lang": "html",
            "issues": issues,
            "has_duckappdb": "DuckAppDB" in text,
        }

    if ext in (".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx"):
        err = _check_balanced_delimiters(text)
        if err:
            return {"ok": False, "lang": ext.lstrip("."), "error": err}
        if ext in (".js", ".mjs", ".cjs"):
            try:
                proc = subprocess.run(
                    ["node", "--check", str(p)],
                    capture_output=True,
                    text=True,
                    timeout=10,
                    creationflags=CREATE_NO_WINDOW,
                )
                if proc.returncode != 0:
                    return {"ok": False, "lang": "js", "error": (proc.stderr or proc.stdout).strip()[:400]}
            except (FileNotFoundError, subprocess.SubprocessError):
                pass
        return {"ok": True, "lang": ext.lstrip("."), "message": "Delimiter check passed."}

    return {"ok": True, "lang": ext.lstrip(".") or "text", "message": "Readable UTF-8 file."}


def audit_code(file_path: str) -> Dict[str, Any]:
    p = Path(file_path)
    if not p.is_file():
        return {"ok": False, "error": f"File không tồn tại: {file_path}"}
    text = p.read_text(encoding="utf-8", errors="ignore")
    findings: List[Dict[str, Any]] = []

    emoji_hits = _EMOJI_RE.findall(text)
    if emoji_hits:
        findings.append({"severity": "medium", "type": "emoji", "count": len(emoji_hits)})

    for label, pat in _SECRET_RES:
        if pat.search(text):
            findings.append({"severity": "high", "type": "hardcoded_secret", "detail": label})

    for idx, line in enumerate(text.splitlines(), 1):
        if re.search(r"\b(eval|exec)\s*\(", line):
            findings.append({"severity": "medium", "type": "dynamic_eval", "line": idx})
        if re.search(r"#\s*TODO|//\s*TODO|NotImplementedError", line):
            findings.append({"severity": "low", "type": "unfinished_stub", "line": idx})

    if p.suffix.lower() == ".py":
        try:
            tree = ast.parse(text)
            for node in ast.walk(tree):
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and getattr(node, "end_lineno", None):
                    span = node.end_lineno - node.lineno
                    if span > 120:
                        findings.append(
                            {"severity": "low", "type": "long_function", "name": node.name, "lines": span}
                        )
        except SyntaxError:
            findings.append({"severity": "high", "type": "syntax_error"})

    return {
        "ok": True,
        "file": str(p),
        "clean": len(findings) == 0,
        "findings": findings[:25],
    }


def _compress_test_output(raw: str, max_chars: int) -> str:
    lines = raw.splitlines()
    kept = [
        ln
        for ln in lines
        if any(tok in ln for tok in ("FAILED", "ERROR", "AssertionError", "passed", "failed", "warnings summary", "E   "))
    ]
    summary = "\n".join(kept) if kept else "\n".join(lines[-40:])
    if len(summary) > max_chars:
        return summary[:max_chars] + "\n...[truncated]"
    return summary


def run_tests(cwd: str = ".", command: str = "", timeout_sec: int = 45, max_output_chars: int = 2500) -> Dict[str, Any]:
    work = Path(cwd or ".").resolve()
    if not work.is_dir():
        return {"ok": False, "error": f"Thư mục không tồn tại: {cwd}"}

    cmd = command.strip().split() if command.strip() else [sys.executable, "-m", "pytest", "-q"]
    try:
        proc = subprocess.run(
            cmd,
            cwd=str(work),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=max(5, int(timeout_sec or 45)),
            creationflags=CREATE_NO_WINDOW,
        )
        raw = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
        return {
            "ok": proc.returncode == 0,
            "returncode": proc.returncode,
            "summary": _compress_test_output(raw, max(500, int(max_output_chars or 2500))),
        }
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": f"Test quá thời gian {timeout_sec}s"}
    except Exception as e:
        return {"ok": False, "error": str(e)}


def execute(action: str = "check_syntax", **kwargs) -> Dict[str, Any]:
    if action == "check_syntax":
        return check_syntax(file_path=kwargs.get("file_path", ""))
    if action == "audit_code":
        return audit_code(file_path=kwargs.get("file_path", ""))
    if action == "run_tests":
        return run_tests(
            cwd=kwargs.get("cwd", "."),
            command=kwargs.get("command", ""),
            timeout_sec=int(kwargs.get("timeout_sec", 45)),
            max_output_chars=int(kwargs.get("max_output_chars", 2500)),
        )
    return {"ok": False, "error": f"Unknown action: {action}"}
