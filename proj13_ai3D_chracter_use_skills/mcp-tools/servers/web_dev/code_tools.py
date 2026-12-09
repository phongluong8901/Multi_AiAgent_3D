import fnmatch
import json
import os
import re
import shlex
import subprocess

SKIP_DIRS = {
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".next",
    ".nuxt",
    "dist",
    "build",
    ".cache",
    "coverage",
}


def register_code_tools(mcp):
    @mcp.tool()
    def web_grep_code(
        directory: str = ".",
        pattern: str = "",
        file_glob: str = "*",
        max_matches: int = 40,
    ) -> list[dict]:
        """Tim kiem chuoi hoac regex trong ma nguon du an web (tu bo qua node_modules, .next, dist, .git, .venv)."""
        if not pattern:
            raise ValueError("Tham so pattern khong duoc de trong.")
        root_dir = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root_dir):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root_dir}")

        regex = re.compile(pattern, re.IGNORECASE)
        matches = []
        glob_lower = file_glob.lower()

        for current_root, dirs, files in os.walk(root_dir):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not fnmatch.fnmatch(name.lower(), glob_lower):
                    continue
                full_path = os.path.join(current_root, name)
                try:
                    if os.path.getsize(full_path) > 1_500_000:
                        continue
                    with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            if regex.search(line):
                                matches.append({
                                    "file": os.path.relpath(full_path, root_dir),
                                    "line": lineno,
                                    "text": line.strip()[:240],
                                })
                                if len(matches) >= max_matches:
                                    return matches
                except OSError:
                    continue
        return matches

    @mcp.tool()
    def web_edit_file_replace(
        file_path: str,
        old_text: str,
        new_text: str,
        replace_all: bool = False,
    ) -> str:
        """Sua chinh xac mot doan code trong file (thay old_text bang new_text) ma khong can ghi de toan bo file."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            from output_path_helper import resolve_web_output_path
            alt = resolve_web_output_path(file_path, is_dir=False)
            if os.path.isfile(alt):
                target = alt
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        with open(target, "r", encoding="utf-8") as f:
            content = f.read()
        count = content.count(old_text)
        if count == 0:
            raise ValueError("Khong tim thay doan old_text khop trong file.")
        if replace_all:
            updated = content.replace(old_text, new_text)
            replaced = count
        else:
            updated = content.replace(old_text, new_text, 1)
            replaced = 1
        from zero_fake_guard import audit_no_fake_content
        fake_errs = audit_no_fake_content(target, updated)
        if fake_errs:
            return "[AUTO-QA BLOCKED] Tu choi sua file vi phat hien lam gia/mock:\n- " + "\n- ".join(fake_errs)
        with open(target, "w", encoding="utf-8") as f:
            f.write(updated)
        return f"Da thay the {replaced} vi tri trong {target}."

    @mcp.tool()
    def web_get_project_tree(directory: str = ".", max_depth: int = 3, max_entries: int = 120) -> str:
        """Xem cau truc cay thu muc cua du an web (tu bo qua node_modules, .next, dist, .git, .venv)."""
        root_dir = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root_dir):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root_dir}")

        lines = [os.path.basename(root_dir) + "/"]
        count = 0

        def walk(curr: str, depth: int, prefix: str):
            nonlocal count
            if depth > max_depth or count >= max_entries:
                return
            try:
                entries = sorted(
                    os.scandir(curr),
                    key=lambda e: (not e.is_dir(), e.name.lower()),
                )
            except OSError:
                return
            entries = [e for e in entries if e.name not in SKIP_DIRS]
            for idx, entry in enumerate(entries):
                if count >= max_entries:
                    lines.append(f"{prefix}... (da dat gioi han {max_entries} muc)")
                    return
                is_last = idx == len(entries) - 1
                branch = "`-- " if is_last else "|-- "
                suffix = "/" if entry.is_dir() else ""
                lines.append(f"{prefix}{branch}{entry.name}{suffix}")
                count += 1
                if entry.is_dir():
                    next_prefix = prefix + ("    " if is_last else "|   ")
                    walk(entry.path, depth + 1, next_prefix)

        walk(root_dir, 1, "")
        return "\n".join(lines)

    @mcp.tool()
    def web_inspect_package_json(project_dir: str = ".") -> dict:
        """Doc nhanh thong tin package.json (ten du an, scripts, dependencies, devDependencies)."""
        pkg_path = os.path.join(os.path.abspath(os.path.expanduser(project_dir)), "package.json")
        if not os.path.isfile(pkg_path):
            raise FileNotFoundError(f"Khong tim thay package.json tai: {pkg_path}")
        with open(pkg_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return {
            "name": data.get("name", ""),
            "version": data.get("version", ""),
            "scripts": data.get("scripts", {}),
            "dependencies": data.get("dependencies", {}),
            "devDependencies": data.get("devDependencies", {}),
        }

    @mcp.tool()
    def web_run_npm_command(project_dir: str, args: str, timeout_seconds: int = 60) -> dict:
        """Chay lenh npm trong thu muc du an web (VD: args='run build', 'run lint', 'test', 'install lucide-react')."""
        cwd = os.path.abspath(os.path.expanduser(project_dir))
        if not os.path.isdir(cwd):
            raise FileNotFoundError(f"Khong tim thay thu muc: {cwd}")
        cmd = ["npm.cmd" if os.name == "nt" else "npm", *shlex.split(args)]
        completed = subprocess.run(
            cmd,
            cwd=cwd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=max(5, min(timeout_seconds, 300)),
        )
        return {
            "command": " ".join(cmd),
            "exit_code": completed.returncode,
            "stdout": completed.stdout[-10000:],
            "stderr": completed.stderr[-4000:],
        }

    @mcp.tool()
    def web_git_command(project_dir: str = ".", args: str = "status -s") -> dict:
        """Chay lenh git trong thu muc du an (VD: 'status -s', 'diff --stat', 'log -n 10 --oneline', 'branch -a')."""
        cwd = os.path.abspath(os.path.expanduser(project_dir))
        if not os.path.isdir(cwd):
            raise FileNotFoundError(f"Khong tim thay thu muc: {cwd}")
        cmd = ["git", *shlex.split(args)]
        completed = subprocess.run(
            cmd,
            cwd=cwd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=30,
        )
        return {
            "command": " ".join(cmd),
            "exit_code": completed.returncode,
            "stdout": completed.stdout[:10000],
            "stderr": completed.stderr[:4000],
        }
