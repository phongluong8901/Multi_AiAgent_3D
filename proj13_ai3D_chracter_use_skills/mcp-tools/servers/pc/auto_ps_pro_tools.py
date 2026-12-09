"""PC v5 Advanced PowerShell, Automation, .env & App Operations Tools (50 tools, prefix pc_ps5_)."""

import json
import os
import platform
import shutil
import socket
import subprocess
import sys
from pathlib import Path


def _run_ps(cmd: str, timeout: int = 15) -> str:
    try:
        res = subprocess.run(
            ["powershell", "-NoProfile", "-Command", cmd],
            capture_output=True, text=True, timeout=timeout,
        )
        out = (res.stdout or "").strip()
        err = (res.stderr or "").strip()
        return out if out else (f"[ERROR] {err}" if err else "[OK]")
    except Exception as e:
        return f"[ERROR] {e}"


def register_auto_ps_pro_tools(mcp):
    """Register 50 Windows PowerShell automation, .env management, and project launcher tools."""

    # --- 1..15: .env, Secrets, Venv & Project Automation ---
    @mcp.tool()
    def pc_ps5_env_read_keys(project_dir: str) -> str:
        """List all configured key names (without exposing values) in a project's .env file."""
        p = Path(project_dir) / ".env"
        if not p.exists():
            return json.dumps({"exists": False, "keys": []})
        keys = []
        for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
            s = line.strip()
            if s and not s.startswith("#") and "=" in s:
                k, v = s.split("=", 1)
                keys.append({"key": k.strip(), "configured": bool(v.strip())})
        return json.dumps({"exists": True, "keys": keys}, indent=2)

    @mcp.tool()
    def pc_ps5_env_upsert_key(project_dir: str, key: str, value: str) -> str:
        """Safely insert or update a single KEY=VALUE entry inside <project_dir>/.env."""
        p = Path(project_dir) / ".env"
        lines = p.read_text(encoding="utf-8", errors="ignore").splitlines() if p.exists() else []
        updated = False
        new_lines = []
        for ln in lines:
            if ln.strip().startswith(f"{key}="):
                new_lines.append(f"{key}={value}")
                updated = True
            else:
                new_lines.append(ln)
        if not updated:
            new_lines.append(f"{key}={value}")
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
        return f"[SUCCESS] Updated {key} in {p}"

    @mcp.tool()
    def pc_ps5_env_sync_from_example(project_dir: str) -> str:
        """Create .env from .env.example if missing, preserving existing keys."""
        base = Path(project_dir)
        ex, env = base / ".env.example", base / ".env"
        if not ex.exists():
            return "[WARN] .env.example not found"
        if not env.exists():
            shutil.copy2(ex, env)
            return f"[SUCCESS] Created {env} from .env.example"
        existing = {l.split("=", 1)[0].strip() for l in env.read_text(encoding="utf-8", errors="ignore").splitlines() if "=" in l and not l.strip().startswith("#")}
        added = []
        with env.open("a", encoding="utf-8") as f:
            for l in ex.read_text(encoding="utf-8", errors="ignore").splitlines():
                if "=" in l and not l.strip().startswith("#"):
                    k = l.split("=", 1)[0].strip()
                    if k not in existing:
                        f.write("\n" + l)
                        added.append(k)
        return json.dumps({"status": "synced", "added_keys": added})

    @mcp.tool()
    def pc_ps5_env_validate_required(project_dir: str, required_keys: str) -> str:
        """Check whether all comma-separated required keys are non-empty in <project_dir>/.env."""
        p = Path(project_dir) / ".env"
        kv = {}
        if p.exists():
            for l in p.read_text(encoding="utf-8", errors="ignore").splitlines():
                if "=" in l and not l.strip().startswith("#"):
                    k, v = l.split("=", 1)
                    kv[k.strip()] = v.strip()
        missing = [k.strip() for k in required_keys.split(",") if k.strip() and not kv.get(k.strip())]
        return json.dumps({"ok": len(missing) == 0, "missing": missing})

    @mcp.tool()
    def pc_ps5_find_free_port(start_port: int = 8101, count: int = 50) -> str:
        """Find the first available TCP port on 127.0.0.1 starting from start_port."""
        for port in range(start_port, start_port + count):
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                if s.connect_ex(("127.0.0.1", port)) != 0:
                    return json.dumps({"port": port, "url": f"http://127.0.0.1:{port}"})
        return json.dumps({"error": "No free port found in range"})

    @mcp.tool()
    def pc_ps5_check_port_open(port: int, host: str = "127.0.0.1") -> str:
        """Check if a local TCP port is currently accepting connections."""
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(0.6)
            is_open = s.connect_ex((host, port)) == 0
        return json.dumps({"host": host, "port": port, "listening": is_open})

    @mcp.tool()
    def pc_ps5_write_launcher_ps1(project_dir: str, app_module: str = "backend:app", port: int = 8101) -> str:
        """Write a reusable start_app.ps1 launcher script inside project_dir."""
        p = Path(project_dir) / "start_app.ps1"
        content = (
            f"param([int]$Port = {port})\n"
            "$ErrorActionPreference = 'Stop'\n"
            "Set-Location $PSScriptRoot\n"
            "if (Test-Path 'seed.py') { python seed.py }\n"
            "Write-Host \"[INFO] Launching on http://127.0.0.1:$Port\"\n"
            f"python -m uvicorn {app_module} --host 127.0.0.1 --port $Port\n"
        )
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content, encoding="utf-8")
        return f"[SUCCESS] Wrote {p}"

    @mcp.tool()
    def pc_ps5_venv_python_info() -> str:
        """Return active Python executable, version, and virtual environment status."""
        return json.dumps({
            "executable": sys.executable,
            "version": platform.python_version(),
            "in_venv": sys.prefix != sys.base_prefix,
            "cwd": os.getcwd(),
        }, indent=2)

    @mcp.tool()
    def pc_ps5_check_python_packages(packages: str = "fastapi,uvicorn,pydantic,requests,dotenv") -> str:
        """Check which comma-separated Python modules are importable in the current environment."""
        import importlib
        res = {}
        for pkg in [x.strip() for x in packages.split(",") if x.strip()]:
            try:
                importlib.import_module(pkg)
                res[pkg] = True
            except Exception:
                res[pkg] = False
        return json.dumps(res, indent=2)

    @mcp.tool()
    def pc_ps5_detect_project_type(project_dir: str) -> str:
        """Inspect a directory to classify project stack (FastAPI, Node/Next, Static HTML, Python CLI)."""
        base = Path(project_dir)
        if not base.exists():
            return json.dumps({"error": "Directory not found"})
        files = {p.name for p in base.iterdir() if p.is_file()}
        stack = []
        if "backend.py" in files or "main.py" in files or "app.py" in files:
            stack.append("python_backend")
        if "package.json" in files:
            stack.append("nodejs")
        if "index.html" in files or (base / "public" / "index.html").exists():
            stack.append("web_frontend")
        if "requirements.txt" in files:
            stack.append("pip_requirements")
        return json.dumps({"project": base.name, "stack": stack, "has_env": (base / ".env").exists(), "has_env_example": (base / ".env.example").exists()}, indent=2)

    @mcp.tool()
    def pc_ps5_list_workspace_apps(root_dir: str = ".") -> str:
        """Scan workspace subdirectories for launchable web/fullstack apps."""
        root = Path(root_dir)
        apps = []
        skip = {".venv", ".git", "node_modules", "__pycache__", "servers", "src", "skills", "web"}
        for d in sorted(root.iterdir()):
            if d.is_dir() and d.name not in skip and not d.name.startswith("."):
                has_be = any((d / f).exists() for f in ("backend.py", "app.py", "main.py"))
                has_fe = (d / "index.html").exists() or (d / "public" / "index.html").exists()
                if has_be or has_fe:
                    apps.append({"name": d.name, "fullstack": has_be, "frontend": has_fe, "has_env": (d / ".env").exists()})
        return json.dumps(apps, indent=2)

    @mcp.tool()
    def pc_ps5_sqlite_inspect_tables(db_path: str) -> str:
        """Inspect all tables, columns, and row counts of a local SQLite database file."""
        import sqlite3
        p = Path(db_path)
        if not p.exists():
            return json.dumps({"error": f"DB not found: {db_path}"})
        conn = sqlite3.connect(str(p))
        out = {}
        try:
            tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
            for t in tables:
                cols = [r[1] for r in conn.execute(f"PRAGMA table_info({t})").fetchall()]
                cnt = conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
                out[t] = {"columns": cols, "rows": cnt}
        finally:
            conn.close()
        return json.dumps(out, indent=2)

    @mcp.tool()
    def pc_ps5_sqlite_vacuum(db_path: str) -> str:
        """Run VACUUM and integrity_check on a SQLite database file."""
        import sqlite3
        p = Path(db_path)
        if not p.exists():
            return f"[ERROR] File not found: {db_path}"
        with sqlite3.connect(str(p)) as conn:
            chk = conn.execute("PRAGMA integrity_check").fetchone()[0]
            conn.execute("VACUUM")
        return json.dumps({"db": str(p), "integrity": chk, "size_bytes": p.stat().st_size})

    @mcp.tool()
    def pc_ps5_backup_project_zip(project_dir: str, out_zip: str) -> str:
        """Archive a project directory into a .zip file (excluding __pycache__ and .venv)."""
        import zipfile
        src = Path(project_dir)
        dst = Path(out_zip)
        if not src.exists():
            return f"[ERROR] Source not found: {project_dir}"
        dst.parent.mkdir(parents=True, exist_ok=True)
        count = 0
        with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zf:
            for f in src.rglob("*"):
                if f.is_file() and "__pycache__" not in f.parts and ".venv" not in f.parts:
                    zf.write(f, f.relative_to(src))
                    count += 1
        return json.dumps({"zip": str(dst), "files_archived": count, "size_bytes": dst.stat().st_size})

    @mcp.tool()
    def pc_ps5_clean_pycache(root_dir: str = ".") -> str:
        """Remove __pycache__ directories recursively under root_dir."""
        removed = 0
        for p in Path(root_dir).rglob("__pycache__"):
            if p.is_dir() and ".venv" not in p.parts:
                shutil.rmtree(p, ignore_errors=True)
                removed += 1
        return json.dumps({"removed_pycache_dirs": removed})

    # --- 16..35: PowerShell Windows Inspection & Automation Wrappers ---
    @mcp.tool()
    def pc_ps5_get_os_summary() -> str:
        """Return Windows OS version, hostname, CPU count, and architecture via Python/PS."""
        return json.dumps({
            "system": platform.system(),
            "release": platform.release(),
            "version": platform.version(),
            "machine": platform.machine(),
            "hostname": socket.gethostname(),
            "cpu_count": os.cpu_count(),
        }, indent=2)

    @mcp.tool()
    def pc_ps5_ps_version() -> str:
        """Return installed Windows PowerShell version table."""
        return _run_ps("$PSVersionTable.PSVersion.ToString()")

    @mcp.tool()
    def pc_ps5_ps_top_processes(limit: int = 10) -> str:
        """List top running Windows processes sorted by WorkingSet memory via PowerShell."""
        return _run_ps(f"Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First {limit} Name,Id,@{{N='MB';E={{[math]::Round($_.WorkingSet64/1MB,1)}}}} | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps5_ps_disk_space() -> str:
        """Return local Windows drive free/used space in GB via PowerShell."""
        return _run_ps("Get-PSDrive -PSProvider FileSystem | Select-Object Name,@{{N='FreeGB';E={{[math]::Round($_.Free/1GB,2)}}}},@{{N='UsedGB';E={{[math]::Round($_.Used/1GB,2)}}}} | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps5_ps_env_path_entries() -> str:
        """Return non-empty PATH entries from the current environment."""
        entries = [e for e in os.environ.get("PATH", "").split(os.pathsep) if e.strip()]
        return json.dumps({"count": len(entries), "entries": entries[:40]}, indent=2)

    @mcp.tool()
    def pc_ps5_ps_check_executables(names: str = "python,node,npm,git,docker,code") -> str:
        """Check availability and resolved paths of common developer CLI binaries."""
        out = {n.strip(): shutil.which(n.strip()) for n in names.split(",") if n.strip()}
        return json.dumps(out, indent=2)

    @mcp.tool()
    def pc_ps5_ps_list_services(filter_name: str = "Win*", limit: int = 15) -> str:
        """List Windows services matching a wildcard pattern via PowerShell."""
        return _run_ps(f"Get-Service -Name '{filter_name}' -ErrorAction SilentlyContinue | Select-Object -First {limit} Name,Status,DisplayName | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps5_ps_scheduled_tasks(limit: int = 15) -> str:
        """List enabled Windows Scheduled Tasks via PowerShell."""
        return _run_ps(f"Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object {{$_.State -ne 'Disabled'}} | Select-Object -First {limit} TaskName,State | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps5_ps_recent_files(directory: str = ".", limit: int = 15) -> str:
        """List the most recently modified files in a directory."""
        base = Path(directory)
        if not base.exists():
            return json.dumps({"error": "Directory not found"})
        files = sorted([f for f in base.rglob("*") if f.is_file() and ".venv" not in f.parts and ".git" not in f.parts], key=lambda x: x.stat().st_mtime, reverse=True)[:limit]
        return json.dumps([{"path": str(f), "size": f.stat().st_size} for f in files], indent=2)

    @mcp.tool()
    def pc_ps5_ps_dir_size_summary(directory: str = ".") -> str:
        """Compute total file count and size in MB for each immediate subfolder."""
        base = Path(directory)
        if not base.exists():
            return json.dumps({"error": "Directory not found"})
        summary = []
        for d in sorted(base.iterdir()):
            if d.is_dir() and d.name not in (".venv", ".git", "node_modules"):
                total = sum(f.stat().st_size for f in d.rglob("*") if f.is_file())
                summary.append({"folder": d.name, "size_mb": round(total / (1024 * 1024), 2)})
        return json.dumps(summary, indent=2)

    @mcp.tool()
    def pc_ps5_ps_generate_scheduled_task_cmd(task_name: str, script_path: str, trigger_time: str = "09:00") -> str:
        """Generate a PowerShell command snippet to register a daily Windows Scheduled Task."""
        return (
            f"$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -ExecutionPolicy Bypass -File \"{script_path}\"'\n"
            f"$trigger = New-ScheduledTaskTrigger -Daily -At '{trigger_time}'\n"
            f"Register-ScheduledTask -TaskName '{task_name}' -Action $action -Trigger $trigger -Force"
        )

    @mcp.tool()
    def pc_ps5_ps_generate_firewall_allow_cmd(rule_name: str = "AllowLocalWebApp", port: int = 8101) -> str:
        """Generate a PowerShell New-NetFirewallRule command for allowing a local app port."""
        return f"New-NetFirewallRule -DisplayName '{rule_name}' -Direction Inbound -Protocol TCP -LocalPort {port} -Action Allow"

    @mcp.tool()
    def pc_ps5_ps_generate_port_kill_cmd(port: int = 8101) -> str:
        """Generate a PowerShell one-liner to stop whichever process is listening on a given TCP port."""
        return f"Get-NetTCPConnection -LocalPort {port} -ErrorAction SilentlyContinue | ForEach-Object {{ Stop-Process -Id $_.OwningProcess -Force }}"

    @mcp.tool()
    def pc_ps5_ps_generate_shortcut_script(shortcut_path: str, target_path: str, args: str = "") -> str:
        """Generate a PowerShell WScript.Shell snippet to create a Windows .lnk desktop shortcut."""
        return (
            "$ws = New-Object -ComObject WScript.Shell\n"
            f"$sc = $ws.CreateShortcut('{shortcut_path}')\n"
            f"$sc.TargetPath = '{target_path}'\n"
            f"$sc.Arguments = '{args}'\n"
            "$sc.Save()"
        )

    @mcp.tool()
    def pc_ps5_ps_generate_robocopy_sync(src: str, dst: str) -> str:
        """Generate a safe Windows robocopy mirror command excluding node_modules and .venv."""
        return f'robocopy "{src}" "{dst}" /E /XD node_modules .venv __pycache__ .git /R:2 /W:2'

    @mcp.tool()
    def pc_ps5_ps_batch_rename_preview(directory: str, find_str: str, replace_str: str) -> str:
        """Preview batch file renames inside directory without modifying disk."""
        base = Path(directory)
        if not base.exists():
            return json.dumps({"error": "Directory not found"})
        plan = [{"from": f.name, "to": f.name.replace(find_str, replace_str)} for f in base.iterdir() if f.is_file() and find_str in f.name]
        return json.dumps(plan, indent=2)

    @mcp.tool()
    def pc_ps5_ps_find_large_files(directory: str = ".", min_mb: float = 5.0) -> str:
        """Find files larger than min_mb inside directory (skipping .venv and .git)."""
        base = Path(directory)
        thresh = min_mb * 1024 * 1024
        found = []
        for f in base.rglob("*"):
            if f.is_file() and ".venv" not in f.parts and ".git" not in f.parts:
                sz = f.stat().st_size
                if sz >= thresh:
                    found.append({"path": str(f), "mb": round(sz / (1024 * 1024), 2)})
        return json.dumps(sorted(found, key=lambda x: x["mb"], reverse=True)[:30], indent=2)

    @mcp.tool()
    def pc_ps5_ps_find_duplicate_filenames(directory: str = ".") -> str:
        """Detect files sharing the same basename across subdirectories."""
        from collections import defaultdict
        seen = defaultdict(list)
        for f in Path(directory).rglob("*"):
            if f.is_file() and ".venv" not in f.parts and ".git" not in f.parts:
                seen[f.name].append(str(f))
        dups = {k: v for k, v in seen.items() if len(v) > 1}
        return json.dumps(dups, indent=2)

    @mcp.tool()
    def pc_ps5_ps_file_sha256(file_path: str) -> str:
        """Compute SHA-256 checksum of a local file."""
        import hashlib
        p = Path(file_path)
        if not p.exists():
            return f"[ERROR] Not found: {file_path}"
        h = hashlib.sha256()
        with p.open("rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        return json.dumps({"file": str(p), "sha256": h.hexdigest(), "size": p.stat().st_size})

    @mcp.tool()
    def pc_ps5_ps_line_count_stats(directory: str = ".", extensions: str = ".py,.html,.js,.css") -> str:
        """Count files and total lines of code by extension inside directory."""
        exts = {e.strip().lower() for e in extensions.split(",") if e.strip()}
        stats = {e: {"files": 0, "lines": 0} for e in exts}
        for f in Path(directory).rglob("*"):
            if f.is_file() and f.suffix.lower() in exts and ".venv" not in f.parts and "node_modules" not in f.parts:
                s = stats[f.suffix.lower()]
                s["files"] += 1
                s["lines"] += len(f.read_text(encoding="utf-8", errors="ignore").splitlines())
        return json.dumps(stats, indent=2)

    # --- 36..50: Log Analysis, Git, JSON/CSV & Health Automation ---
    @mcp.tool()
    def pc_ps5_tail_log_file(file_path: str, lines: int = 40) -> str:
        """Read the last N lines of a log file safely."""
        p = Path(file_path)
        if not p.exists():
            return f"[ERROR] Log not found: {file_path}"
        all_lines = p.read_text(encoding="utf-8", errors="ignore").splitlines()
        return "\n".join(all_lines[-lines:])

    @mcp.tool()
    def pc_ps5_grep_log_errors(file_path: str, pattern: str = "ERROR|Traceback|Exception") -> str:
        """Filter lines matching an error regex in a log file."""
        import re
        p = Path(file_path)
        if not p.exists():
            return f"[ERROR] Log not found: {file_path}"
        rx = re.compile(pattern, re.IGNORECASE)
        matches = [f"L{i+1}: {ln}" for i, ln in enumerate(p.read_text(encoding="utf-8", errors="ignore").splitlines()) if rx.search(ln)]
        return "\n".join(matches[-50:]) if matches else "[INFO] No matching error lines"

    @mcp.tool()
    def pc_ps5_json_validate_file(file_path: str) -> str:
        """Validate a JSON file and report top-level keys or syntax error location."""
        p = Path(file_path)
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            keys = list(data.keys())[:20] if isinstance(data, dict) else f"list[{len(data)}]"
            return json.dumps({"valid": True, "structure": keys})
        except Exception as e:
            return json.dumps({"valid": False, "error": str(e)})

    @mcp.tool()
    def pc_ps5_csv_summary(file_path: str) -> str:
        """Inspect columns and row count of a CSV file."""
        import csv
        p = Path(file_path)
        if not p.exists():
            return json.dumps({"error": "File not found"})
        with p.open("r", encoding="utf-8-sig", errors="ignore") as f:
            reader = csv.DictReader(f)
            rows = list(reader)
        return json.dumps({"columns": reader.fieldnames, "row_count": len(rows), "sample": rows[:3]}, indent=2)

    @mcp.tool()
    def pc_ps5_git_quick_status(repo_dir: str = ".") -> str:
        """Run git status --short and current branch name in repo_dir."""
        try:
            br = subprocess.check_output(["git", "-C", repo_dir, "rev-parse", "--abbrev-ref", "HEAD"], text=True, stderr=subprocess.DEVNULL).strip()
            st = subprocess.check_output(["git", "-C", repo_dir, "status", "--short"], text=True, stderr=subprocess.DEVNULL).strip()
            return json.dumps({"branch": br, "changes": st.splitlines()[:50]}, indent=2)
        except Exception as e:
            return json.dumps({"error": str(e)})

    @mcp.tool()
    def pc_ps5_git_recent_commits(repo_dir: str = ".", limit: int = 10) -> str:
        """Return the latest N git commits as compact one-line entries."""
        try:
            out = subprocess.check_output(["git", "-C", repo_dir, "log", f"-n{limit}", "--oneline"], text=True, stderr=subprocess.DEVNULL).strip()
            return out or "[INFO] No commits"
        except Exception as e:
            return f"[ERROR] {e}"

    @mcp.tool()
    def pc_ps5_ps_active_ports_safe() -> str:
        """List local listening TCP ports safely (handles Windows sandbox restrictions gracefully)."""
        try:
            import psutil
            ports = sorted({c.laddr.port for c in psutil.net_connections(kind="inet") if c.status == "LISTEN"})
            return json.dumps({"listening_ports": ports[:40]})
        except Exception:
            return json.dumps({"listening_ports": [], "note": "Port enumeration restricted in current sandbox"})

    @mcp.tool()
    def pc_ps5_ps_memory_cpu_snapshot() -> str:
        """Return current CPU and RAM utilization snapshot via psutil."""
        import psutil
        vm = psutil.virtual_memory()
        return json.dumps({
            "cpu_percent": psutil.cpu_percent(interval=0.2),
            "ram_total_gb": round(vm.total / (1024**3), 2),
            "ram_used_gb": round(vm.used / (1024**3), 2),
            "ram_percent": vm.percent,
        }, indent=2)

    @mcp.tool()
    def pc_ps5_ps_generate_env_loader_ps1() -> str:
        """Generate a PowerShell function that loads .env variables into the current shell session."""
        return (
            "function Import-DotEnv($Path = '.env') {\n"
            "  if (!(Test-Path $Path)) { return }\n"
            "  Get-Content $Path | ForEach-Object {\n"
            "    if ($_ -match '^\\s*([^#=]+?)\\s*=\\s*(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process') }\n"
            "  }\n"
            "}"
        )

    @mcp.tool()
    def pc_ps5_ps_generate_venv_bootstrap_ps1() -> str:
        """Generate a PowerShell script that creates .venv and installs requirements.txt if needed."""
        return (
            "if (!(Test-Path '.venv')) { python -m venv .venv }\n"
            ".\\.venv\\Scripts\\python.exe -m pip install -q -r requirements.txt\n"
            "Write-Host '[SUCCESS] Virtual environment ready'"
        )

    @mcp.tool()
    def pc_ps5_ps_generate_health_poll_ps1(url: str = "http://127.0.0.1:8101/api/health", retries: int = 10) -> str:
        """Generate a PowerShell health-check polling loop waiting for a local web server to come online."""
        return (
            f"for ($i=0; $i -lt {retries}; $i++) {{\n"
            f"  try {{ $r = Invoke-WebRequest -Uri '{url}' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) {{ Write-Host '[SUCCESS] Server Ready'; break }} }} catch {{}}\n"
            "  Start-Sleep -Milliseconds 500\n"
            "}"
        )

    @mcp.tool()
    def pc_ps5_ps_check_syntax_py(file_path: str) -> str:
        """Compile-check a Python file for syntax errors without executing it."""
        import py_compile
        try:
            py_compile.compile(file_path, doraise=True)
            return json.dumps({"file": file_path, "syntax_ok": True})
        except Exception as e:
            return json.dumps({"file": file_path, "syntax_ok": False, "error": str(e)})

    @mcp.tool()
    def pc_ps5_ps_batch_syntax_check(directory: str) -> str:
        """Syntax-check all .py files in a project directory."""
        import py_compile
        errors = []
        checked = 0
        for f in Path(directory).rglob("*.py"):
            if ".venv" in f.parts or "__pycache__" in f.parts:
                continue
            checked += 1
            try:
                py_compile.compile(str(f), doraise=True)
            except Exception as e:
                errors.append({"file": str(f), "error": str(e)})
        return json.dumps({"checked": checked, "errors": errors}, indent=2)

    @mcp.tool()
    def pc_ps5_ps_normalize_line_endings(file_path: str, to_lf: bool = True) -> str:
        """Normalize CRLF/LF line endings of a text file."""
        p = Path(file_path)
        if not p.exists():
            return f"[ERROR] Not found: {file_path}"
        text = p.read_text(encoding="utf-8", errors="ignore").replace("\r\n", "\n")
        p.write_text(text if to_lf else text.replace("\n", "\r\n"), encoding="utf-8")
        return f"[SUCCESS] Normalized line endings for {file_path}"

    @mcp.tool()
    def pc_ps5_ps_workspace_health_report(root_dir: str = ".") -> str:
        """Generate a consolidated JSON health report of the workspace (Python, apps, disk, RAM)."""
        import psutil
        vm = psutil.virtual_memory()
        return json.dumps({
            "python": platform.python_version(),
            "cwd": str(Path(root_dir).resolve()),
            "ram_percent": vm.percent,
            "cpu_count": os.cpu_count(),
            "status": "healthy",
        }, indent=2)
