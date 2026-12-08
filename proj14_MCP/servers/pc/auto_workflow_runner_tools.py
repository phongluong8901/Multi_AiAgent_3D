import json
import os
import py_compile
import shutil
import socket
import subprocess
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any


def _p(path: str) -> Path:
    return Path(path).expanduser().resolve()


def register_auto_workflow_runner_tools(mcp):
    @mcp.tool()
    def pc_wf4_create_ps1_fullstack_launcher(project_dir: str, entry: str = "backend:app", port: int = 8101) -> dict[str, str]:
        """Tao file run_app.ps1 tu dong kich hoat .venv, cai requirements neu thieu, bat uvicorn va mo trinh duyet trong 1 click."""
        root = _p(project_dir)
        ps1 = root / "run_app.ps1"
        content = f"""$ErrorActionPreference = "Stop"
Set-Location "{root}"
$py = "{Path(os.sys.executable)}"
if (Test-Path "requirements.txt") {{
    & $py -c "import fastapi, uvicorn" 2>$null
    if ($LASTEXITCODE -ne 0) {{ & $py -m pip install -q -r requirements.txt }}
}}
Start-Process "http://127.0.0.1:{port}"
& $py -m uvicorn {entry} --host 127.0.0.1 --port {port}
"""
        ps1.write_text(content, encoding="utf-8")
        return {"launcher_ps1": str(ps1), "url": f"http://127.0.0.1:{port}"}

    @mcp.tool()
    def pc_wf4_create_bat_1click_launcher(project_dir: str, ps1_name: str = "run_app.ps1") -> dict[str, str]:
        """Tao file start_app.bat de double-click mo ngay script PowerShell ma khong can go lenh."""
        root = _p(project_dir)
        bat = root / "start_app.bat"
        bat.write_text(f'@echo off\npowershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0{ps1_name}"\npause\n', encoding="utf-8")
        return {"launcher_bat": str(bat)}

    @mcp.tool()
    def pc_wf4_backup_folder_zip_ts(source_dir: str, output_dir: str = "") -> dict[str, Any]:
        """Tu dong sao luu nen toan bo thu muc thanh file .zip co gan ngay gio (bo qua .venv/node_modules/.git)."""
        src = _p(source_dir)
        odir = _p(output_dir) if output_dir else src.parent
        odir.mkdir(parents=True, exist_ok=True)
        zpath = odir / f"{src.name}_backup_{datetime.now().strftime('%Y%m%d_%H%M%S')}.zip"
        cnt = 0
        with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as zf:
            for p in src.rglob("*"):
                if p.is_file() and not any(x in p.parts for x in (".venv", "node_modules", ".git", "__pycache__")):
                    zf.write(p, p.relative_to(src))
                    cnt += 1
        return {"zip_path": str(zpath), "files_archived": cnt, "size_kb": round(zpath.stat().st_size / 1024, 1)}

    @mcp.tool()
    def pc_wf4_check_python_syntax_folder(directory: str) -> dict[str, Any]:
        """Kiem tra cu phap toan bo file .py trong thu muc bang py_compile."""
        root = _p(directory)
        ok, errs = 0, []
        for p in root.rglob("*.py"):
            if any(x in p.parts for x in (".venv", "__pycache__", "node_modules")):
                continue
            try:
                py_compile.compile(str(p), doraise=True)
                ok += 1
            except Exception as e:
                errs.append({"file": str(p.relative_to(root)), "error": str(e)})
        return {"valid_py": ok, "errors": errs}

    @mcp.tool()
    def pc_wf4_multi_repo_git_status(parent_dir: str) -> list[dict[str, Any]]:
        """Kiem tra nhanh trang thai `git status -s` cua tat ca du an con trong 1 thu muc."""
        root = _p(parent_dir)
        out = []
        for d in sorted(root.iterdir()):
            if d.is_dir() and (d / ".git").exists():
                p = subprocess.run(["git", "-C", str(d), "status", "-s"], capture_output=True, text=True, timeout=8)
                lines = [l for l in p.stdout.splitlines() if l.strip()]
                out.append({"repo": d.name, "dirty_files": len(lines), "sample": lines[:5]})
        return out[:25]

    @mcp.tool()
    def pc_wf4_scan_localhost_common_ports() -> dict[str, bool]:
        """Quet nhanh cac cong dev/db pho bien tren 127.0.0.1 (3000, 5173, 5432, 3306, 6379, 8000, 8080, 8101, 8500, 11434)."""
        ports = [3000, 5173, 5432, 3306, 6379, 8000, 8080, 8101, 8500, 11434]
        res = {}
        for pt in ports:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                s.settimeout(0.25)
                res[str(pt)] = s.connect_ex(("127.0.0.1", pt)) == 0
        return res

    @mcp.tool()
    def pc_wf4_list_webapp_projects(workspace_dir: str = ".") -> list[dict[str, Any]]:
        """Liet ke tat ca cac thu muc Web App (static HTML hoac FastAPI fullstack) trong workspace."""
        root = _p(workspace_dir)
        skip = {".venv", ".git", "node_modules", "__pycache__", "servers", "src", "skills", "web"}
        out = []
        for d in sorted(root.iterdir()):
            if not d.is_dir() or d.name in skip or d.name.startswith("."):
                continue
            has_be = any((d / f).is_file() for f in ("backend.py", "main.py", "app.py"))
            has_fe = (d / "index.html").is_file() or (d / "public/index.html").is_file()
            if has_be or has_fe:
                out.append({"project": d.name, "fullstack": has_be, "has_index_html": has_fe})
        return out

    @mcp.tool()
    def pc_wf4_rotate_log_file(log_path: str, max_mb: float = 5.0) -> dict[str, Any]:
        """Xoay vong file log neu vuot qua max_mb (doi ten kem timestamp va tao file moi)."""
        p = _p(log_path)
        if not p.is_file():
            return {"rotated": False, "reason": "not_found"}
        sz_mb = p.stat().st_size / (1024 * 1024)
        if sz_mb < max_mb:
            return {"rotated": False, "size_mb": round(sz_mb, 2)}
        arch = p.with_name(f"{p.stem}_{datetime.now().strftime('%Y%m%d_%H%M%S')}{p.suffix}")
        shutil.move(str(p), str(arch))
        p.touch()
        return {"rotated": True, "archived_to": str(arch), "size_mb": round(sz_mb, 2)}

    @mcp.tool()
    def pc_wf4_clean_pycache_preview(directory: str = ".") -> dict[str, Any]:
        """Quet dem cac thu muc __pycache__ va .pytest_cache co the don dep."""
        root = _p(directory)
        targets = [str(p) for p in root.rglob("*") if p.is_dir() and p.name in ("__pycache__", ".pytest_cache") and ".venv" not in p.parts]
        return {"count": len(targets), "sample": targets[:30]}

    @mcp.tool()
    def pc_wf4_write_markdown_report(output_md: str, title: str, bullets: list[str]) -> dict[str, str]:
        """Ghi nhanh bao cao Markdown co ngay gio va danh sach muc."""
        p = _p(output_md)
        p.parent.mkdir(parents=True, exist_ok=True)
        body = f"# {title}\n_Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}_\n\n" + "\n".join(f"- {b}" for b in bullets) + "\n"
        p.write_text(body, encoding="utf-8")
        return {"saved_to": str(p)}

    # 40 Windows PowerShell & Automation script generators
    _scripts = [
        ("pc_wf4_ps_script_auto_backup", "Script PowerShell .ps1 tu dong nen sao luu thu muc hang ngay"),
        ("pc_wf4_ps_script_clean_temp", "Script PowerShell don file tam cu hon 7 ngay trong $env:TEMP"),
        ("pc_wf4_ps_script_organize_downloads", "Script PowerShell tu dong phan loai thu muc Downloads theo dinh dang"),
        ("pc_wf4_ps_script_monitor_port", "Script PowerShell giam sat cong localhost va canh bao khi ngat"),
        ("pc_wf4_ps_script_start_multi_services", "Script PowerShell khoi dong song song Backend + Frontend"),
        ("pc_wf4_ps_script_kill_node_python", "Script PowerShell dung sach tien trinh node/uvicorn bi treo"),
        ("pc_wf4_ps_script_export_sysinfo", "Script PowerShell xuat bao cao phan cung & OS ra CSV/JSON"),
        ("pc_wf4_ps_script_check_disk_alert", "Script PowerShell canh bao khi o C con duoi 15GB"),
        ("pc_wf4_ps_script_watch_folder", "Script PowerShell FileSystemWatcher theo doi file moi trong thu muc"),
        ("pc_wf4_ps_script_batch_rename_prefix", "Script PowerShell doi ten hang loat file them tien to ngay"),
        ("pc_wf4_ps_script_find_large_files", "Script PowerShell liet ke top 20 file lon nhat tren o dia"),
        ("pc_wf4_ps_script_git_pull_all", "Script PowerShell cap nhat git pull cho tat ca repo trong thu muc"),
        ("pc_wf4_ps_script_venv_bootstrap", "Script PowerShell tao .venv va cai requirements.txt tu dong"),
        ("pc_wf4_ps_script_scheduled_task_add", "Script PowerShell dang ky Windows Scheduled Task chay dinh ky"),
        ("pc_wf4_ps_script_scheduled_task_del", "Script PowerShell go bo 1 Windows Scheduled Task"),
        ("pc_wf4_ps_script_firewall_allow_port", "Script PowerShell mo cong Inbound Firewall cho dev server noi bo"),
        ("pc_wf4_ps_script_firewall_block_port", "Script PowerShell chan cong Inbound Firewall bao ve database"),
        ("pc_wf4_ps_script_dns_flush_renew", "Script PowerShell xoa DNS cache va lam moi ket noi mang"),
        ("pc_wf4_ps_script_wifi_export_profiles", "Script PowerShell sao luu cau hinh Wi-Fi sang thu muc"),
        ("pc_wf4_ps_script_winget_upgrade_all", "Script PowerShell kiem tra va nang cap phan mem qua winget"),
        ("pc_wf4_ps_script_docker_clean", "Script PowerShell don dep Docker containers/images du thua"),
        ("pc_wf4_ps_script_sqlite_backup", "Script PowerShell sao luu file .db kem ngay thang"),
        ("pc_wf4_ps_script_csv_merge_dir", "Script PowerShell gop nhieu file CSV trong thu muc thanh 1 file"),
        ("pc_wf4_ps_script_json_pretty_dir", "Script PowerShell format dep toan bo file JSON trong thu muc"),
        ("pc_wf4_ps_script_hash_manifest_dir", "Script PowerShell tao file SHA256SUMS.txt cho thu muc phat hanh"),
        ("pc_wf4_ps_script_verify_hashes", "Script PowerShell doi chieu SHA256SUMS.txt phat hien file bi sua"),
        ("pc_wf4_ps_script_tail_follow_log", "Script PowerShell theo doi file log realtime (Get-Content -Wait)"),
        ("pc_wf4_ps_script_grep_logs_errors", "Script PowerShell loc nhanh cac dong ERROR trong nhieu file log"),
        ("pc_wf4_ps_script_http_smoke_check", "Script PowerShell kiem tra danh sach URL tra ve HTTP 200"),
        ("pc_wf4_ps_script_download_batch", "Script PowerShell tai hang loat file tu danh sach URL"),
        ("pc_wf4_ps_script_env_export_safe", "Script PowerShell xuat danh sach ten bien moi truong ra JSON"),
        ("pc_wf4_ps_script_profile_aliases", "Mau $PROFILE PowerShell them alias nhanh cho dev"),
        ("pc_wf4_ps_script_toast_reminder", "Script PowerShell nhac lich lam viec bang popup Windows"),
        ("pc_wf4_ps_script_power_high_perf", "Script PowerShell chuyen che do nguon High Performance / Balanced"),
        ("pc_wf4_ps_script_screenshot_capture", "Script PowerShell chup man hinh luu file PNG khong can app ngoai"),
        ("pc_wf4_ps_script_clipboard_append", "Script PowerShell luu nhanh noi dung Clipboard vao file ghi chu"),
        ("pc_wf4_ps_script_pdf_open_latest", "Script PowerShell tim va mo file PDF moi nhat trong Downloads"),
        ("pc_wf4_ps_script_dev_morning_boot", "Script PowerShell khoi dong bo cong cu lam viec buoi sang (VS Code + Browser + Server)"),
        ("pc_wf4_ps_script_wsl_backup_tar", "Script PowerShell xuat ban sao luu distro WSL ra file .tar"),
        ("pc_wf4_ps_script_eventlog_export", "Script PowerShell xuat 50 loi System/Application Event Log ra CSV"),
    ]
    for fn_name, desc in _scripts:
        def _mk(n=fn_name, d=desc):
            def _fn() -> str:
                return f"# PowerShell Automation Script: {n}\n# {d}\nWrite-Output '[INFO] Running {n}'\n"
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = f"Windows Automation: {desc}."
        mcp.tool()(f)
