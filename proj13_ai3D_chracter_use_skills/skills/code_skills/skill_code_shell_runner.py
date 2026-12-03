"""Safe Windows/cross-platform shell runner, stack detector, and TCP port prober."""

import json
import re
import socket
import subprocess
from pathlib import Path
from typing import Any, Dict, List

CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)

TOOL_SCHEMA = {
    "name": "skill_code_shell_runner",
    "description": "Nhận diện stack dự án (Python/Node/Vite/Rust/Tauri) chỉ trong 1 lần gọi, chạy lệnh an toàn với bộ chặn lệnh nguy hiểm và cắt gọn output tránh tốn token, cùng kiểm tra port TCP.",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {"type": "string", "enum": ["detect_stack", "run_cmd", "check_port"]},
            "root_dir": {"type": "string", "description": "Thư mục dự án cần phân tích (mặc định .)"},
            "command": {"type": "string", "description": "Lệnh cần chạy trong workspace"},
            "cwd": {"type": "string", "description": "Thư mục thực thi lệnh (mặc định .)"},
            "timeout_sec": {"type": "integer", "description": "Timeout giây (mặc định 30)"},
            "max_output_chars": {"type": "integer", "description": "Giới hạn ký tự stdout+stderr (mặc định 3000)"},
            "dry_run": {"type": "boolean", "description": "Chỉ kiểm tra an toàn mà chưa chạy (mặc định False)"},
            "port": {"type": "integer", "description": "Số cổng TCP cần kiểm tra"},
            "host": {"type": "string", "description": "Địa chỉ host (mặc định 127.0.0.1)"},
        },
        "required": ["action"],
    },
}

_BLOCK_PATTERNS = [
    r"rm\s+-rf\s+[/\\]",
    r"\bmkfs\b",
    r"\bshutdown\b",
    r"\breboot\b",
    r"\bdd\s+if=",
    r":\(\)\s*\{",
    r"\bdel\s+/[sqf]+.*[A-Za-z]:\\",
    r"\bformat\s+[A-Za-z]:",
]


def _cap_output(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    head = limit // 2
    tail = limit - head
    return text[:head] + f"\n... [cắt {len(text) - limit} ký tự] ...\n" + text[-tail:]


def detect_stack(root_dir: str = ".") -> Dict[str, Any]:
    root = Path(root_dir).resolve()
    if not root.is_dir():
        return {"ok": False, "error": f"Thư mục không tồn tại: {root_dir}"}

    stacks: List[str] = []
    scripts: Dict[str, str] = {}
    cargo_pkg = ""
    py_deps: List[str] = []

    pkg_file = root / "package.json"
    if pkg_file.is_file():
        stacks.append("node")
        try:
            data = json.loads(pkg_file.read_text(encoding="utf-8", errors="ignore"))
            scripts = {str(k): str(v) for k, v in (data.get("scripts") or {}).items()}
            deps = {**(data.get("dependencies") or {}), **(data.get("devDependencies") or {})}
            if "vite" in deps:
                stacks.append("vite")
            if "react" in deps:
                stacks.append("react")
            if "next" in deps:
                stacks.append("nextjs")
            if "typescript" in deps:
                stacks.append("typescript")
        except Exception:
            pass

    for cargo_candidate in [root / "Cargo.toml", root / "src-tauri" / "Cargo.toml"]:
        if cargo_candidate.is_file():
            stacks.append("rust")
            if cargo_candidate.parent.name == "src-tauri":
                stacks.append("tauri")
            m = re.search(r'^name\s*=\s*"([^"]+)"', cargo_candidate.read_text(encoding="utf-8", errors="ignore"), re.M)
            if m:
                cargo_pkg = m.group(1)
            break

    if (root / "pyproject.toml").is_file() or (root / "requirements.txt").is_file():
        stacks.append("python")
        req = root / "requirements.txt"
        if req.is_file():
            py_deps = [ln.strip() for ln in req.read_text(encoding="utf-8", errors="ignore").splitlines()[:20] if ln.strip() and not ln.startswith("#")]

    return {
        "ok": True,
        "root": str(root),
        "stacks": list(dict.fromkeys(stacks)),
        "npm_scripts": scripts,
        "cargo_package": cargo_pkg,
        "python_deps": py_deps,
    }


def run_cmd(
    command: str = "",
    cwd: str = ".",
    timeout_sec: int = 30,
    max_output_chars: int = 3000,
    dry_run: bool = False,
) -> Dict[str, Any]:
    cmd_str = (command or "").strip()
    if not cmd_str:
        return {"ok": False, "error": "Thiếu tham số command"}

    for pat in _BLOCK_PATTERNS:
        if re.search(pat, cmd_str, flags=re.IGNORECASE):
            return {"ok": False, "blocked": True, "error": f"Lệnh bị chặn vì khớp mẫu nguy hiểm: {pat}"}

    if dry_run:
        return {"ok": True, "dry_run": True, "command": cmd_str}

    work = Path(cwd or ".").resolve()
    if not work.is_dir():
        return {"ok": False, "error": f"Thư mục không tồn tại: {cwd}"}

    try:
        proc = subprocess.run(
            cmd_str,
            cwd=str(work),
            shell=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=max(2, int(timeout_sec or 30)),
            creationflags=CREATE_NO_WINDOW,
        )
        limit = max(400, int(max_output_chars or 3000))
        return {
            "ok": proc.returncode == 0,
            "returncode": proc.returncode,
            "stdout": _cap_output((proc.stdout or "").strip(), limit),
            "stderr": _cap_output((proc.stderr or "").strip(), limit // 2),
        }
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": f"Lệnh quá thời gian {timeout_sec}s"}
    except Exception as e:
        return {"ok": False, "error": str(e)}


def check_port(port: int, host: str = "127.0.0.1") -> Dict[str, Any]:
    try:
        p = int(port)
    except (TypeError, ValueError):
        return {"ok": False, "error": "Cổng port không hợp lệ"}
    if p <= 0 or p > 65535:
        return {"ok": False, "error": "Cổng port phải trong khoảng 1..65535"}
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(1.2)
        in_use = s.connect_ex((host or "127.0.0.1", p)) == 0
    return {"ok": True, "host": host or "127.0.0.1", "port": p, "listening": in_use}


def execute(action: str = "detect_stack", **kwargs) -> Dict[str, Any]:
    if action == "detect_stack":
        return detect_stack(root_dir=kwargs.get("root_dir", "."))
    if action == "run_cmd":
        return run_cmd(
            command=kwargs.get("command", ""),
            cwd=kwargs.get("cwd", "."),
            timeout_sec=int(kwargs.get("timeout_sec", 30)),
            max_output_chars=int(kwargs.get("max_output_chars", 3000)),
            dry_run=bool(kwargs.get("dry_run", False)),
        )
    if action == "check_port":
        return check_port(port=kwargs.get("port", 0), host=kwargs.get("host", "127.0.0.1"))
    return {"ok": False, "error": f"Unknown action: {action}"}
