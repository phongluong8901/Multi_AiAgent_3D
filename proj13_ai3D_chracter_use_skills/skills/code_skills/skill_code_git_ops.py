"""Token-budgeted Git inspection and safe commit operations."""

import subprocess
from pathlib import Path
from typing import Any, Dict, List

CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)

TOOL_SCHEMA = {
    "name": "skill_code_git_ops",
    "description": "Thao tác Git gọn tiết kiệm token: xem nhánh và phân loại file thay đổi, xem tóm tắt diff kèm giới hạn ký tự, xem lịch sử commit gần đây, và commit an toàn (mặc định dry_run=True).",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {"type": "string", "enum": ["status", "diff_summary", "recent_log", "commit"]},
            "repo_dir": {"type": "string", "description": "Thư mục repo Git (mặc định .)"},
            "staged": {"type": "boolean", "description": "Chỉ xem diff đã stage (mặc định False)"},
            "max_chars": {"type": "integer", "description": "Giới hạn ký tự diff (mặc định 4000)"},
            "limit": {"type": "integer", "description": "Số commit gần nhất (mặc định 8)"},
            "message": {"type": "string", "description": "Nội dung commit message"},
            "add_all": {"type": "boolean", "description": "Chạy git add -A trước khi commit (mặc định False)"},
            "dry_run": {"type": "boolean", "description": "Chỉ xem trước lệnh commit (mặc định True)"},
        },
        "required": ["action"],
    },
}


def _git(repo_dir: str, args: List[str]) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["git", *args],
        cwd=str(Path(repo_dir or ".").resolve()),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=15,
        creationflags=CREATE_NO_WINDOW,
    )


def status(repo_dir: str = ".") -> Dict[str, Any]:
    br = _git(repo_dir, ["rev-parse", "--abbrev-ref", "HEAD"])
    if br.returncode != 0:
        return {"ok": False, "error": (br.stderr or br.stdout).strip() or "Không phải thư mục Git"}
    st = _git(repo_dir, ["status", "--porcelain"])
    if st.returncode != 0:
        return {"ok": False, "error": (st.stderr or st.stdout).strip()}

    staged, modified, untracked = [], [], []
    for ln in st.stdout.splitlines():
        if len(ln) < 4:
            continue
        code, path = ln[:2], ln[3:]
        if code == "??":
            untracked.append(path)
        else:
            if code[0] != " ":
                staged.append(path)
            if code[1] != " ":
                modified.append(path)
    return {
        "ok": True,
        "branch": br.stdout.strip(),
        "counts": {"staged": len(staged), "modified": len(modified), "untracked": len(untracked)},
        "staged": staged[:50],
        "modified": modified[:50],
        "untracked": untracked[:50],
    }


def diff_summary(repo_dir: str = ".", staged: bool = False, max_chars: int = 4000) -> Dict[str, Any]:
    stat_args = ["diff", "--stat"] + (["--cached"] if staged else [])
    diff_args = ["diff"] + (["--cached"] if staged else [])
    stat_p = _git(repo_dir, stat_args)
    if stat_p.returncode != 0:
        return {"ok": False, "error": (stat_p.stderr or stat_p.stdout).strip()}
    diff_p = _git(repo_dir, diff_args)
    cap = max(500, int(max_chars or 4000))
    raw_diff = diff_p.stdout or ""
    truncated = len(raw_diff) > cap
    return {
        "ok": True,
        "stat": stat_p.stdout.strip(),
        "diff": raw_diff[:cap] + ("\n...[truncated]" if truncated else ""),
        "truncated": truncated,
    }


def recent_log(repo_dir: str = ".", limit: int = 8) -> Dict[str, Any]:
    n = max(1, min(30, int(limit or 8)))
    p = _git(repo_dir, ["log", f"-n{n}", "--oneline"])
    if p.returncode != 0:
        return {"ok": False, "error": (p.stderr or p.stdout).strip()}
    return {"ok": True, "commits": [ln for ln in p.stdout.splitlines() if ln.strip()]}


def commit(repo_dir: str = ".", message: str = "", add_all: bool = False, dry_run: bool = True) -> Dict[str, Any]:
    msg = (message or "").strip()
    if not msg:
        return {"ok": False, "error": "Cần cung cấp message cho commit"}
    if dry_run:
        steps = ["git add -A"] if add_all else []
        steps.append(f'git commit -m "{msg}"')
        return {"ok": True, "dry_run": True, "commands": steps}
    if add_all:
        add_p = _git(repo_dir, ["add", "-A"])
        if add_p.returncode != 0:
            return {"ok": False, "error": (add_p.stderr or add_p.stdout).strip()}
    cm_p = _git(repo_dir, ["commit", "-m", msg])
    if cm_p.returncode != 0:
        return {"ok": False, "error": (cm_p.stderr or cm_p.stdout).strip()}
    return {"ok": True, "dry_run": False, "output": cm_p.stdout.strip()}


def execute(action: str = "status", **kwargs) -> Dict[str, Any]:
    if action == "status":
        return status(repo_dir=kwargs.get("repo_dir", "."))
    if action == "diff_summary":
        return diff_summary(
            repo_dir=kwargs.get("repo_dir", "."),
            staged=bool(kwargs.get("staged", False)),
            max_chars=int(kwargs.get("max_chars", 4000)),
        )
    if action == "recent_log":
        return recent_log(repo_dir=kwargs.get("repo_dir", "."), limit=int(kwargs.get("limit", 8)))
    if action == "commit":
        return commit(
            repo_dir=kwargs.get("repo_dir", "."),
            message=kwargs.get("message", ""),
            add_all=bool(kwargs.get("add_all", False)),
            dry_run=bool(kwargs.get("dry_run", True)),
        )
    return {"ok": False, "error": f"Unknown action: {action}"}
