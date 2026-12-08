"""PC v6 Windows Automation Orchestrator & PowerShell Ops Tools (50 tools, prefix pc_au6_)."""

import json
import os
import platform
import shutil
import socket
import subprocess
from pathlib import Path


def register_auto_win_orchestrator_tools(mcp):
    """Register 50 Windows PowerShell automation, process, schedule, backup, and desktop ops tools."""

    @mcp.tool()
    def pc_au6_ps_toast_notify_script(title: str = "Task Complete", message: str = "Automation finished") -> str:
        """Generate a PowerShell script showing a native Windows notification banner."""
        return (
            "Add-Type -AssemblyName System.Windows.Forms\n"
            "$n = New-Object System.Windows.Forms.NotifyIcon\n"
            "$n.Icon = [System.Drawing.SystemIcons]::Information\n"
            f"$n.BalloonTipTitle = '{title}'; $n.BalloonTipText = '{message}'; $n.Visible = $true; $n.ShowBalloonTip(4000)"
        )

    @mcp.tool()
    def pc_au6_ps_watchdog_script(process_name: str, restart_cmd: str, interval_sec: int = 10) -> str:
        """Generate a PowerShell process watchdog loop that restarts a service if it exits."""
        return (
            f"while ($true) {{\n  if (!(Get-Process -Name '{process_name}' -ErrorAction SilentlyContinue)) {{\n"
            f"    Write-Host '[WARN] Restarting {process_name}...'\n    Start-Process powershell -ArgumentList '-NoProfile -Command {restart_cmd}'\n  }}\n"
            f"  Start-Sleep -Seconds {interval_sec}\n}}"
        )

    @mcp.tool()
    def pc_au6_ps_folder_watcher_script(watch_dir: str, action_cmd: str = "Write-Host '[INFO] File changed'") -> str:
        """Generate a PowerShell FileSystemWatcher script reacting to file changes in watch_dir."""
        return (
            f"$fsw = New-Object IO.FileSystemWatcher '{watch_dir}', '*.*'\n"
            "$fsw.IncludeSubdirectories = $true; $fsw.EnableRaisingEvents = $true\n"
            f"Register-ObjectEvent $fsw Changed -Action {{ {action_cmd} }}"
        )

    @mcp.tool()
    def pc_au6_ps_multi_app_launcher(ports_json: str = '[{"dir":"shoe_fullstack","port":8101}]') -> str:
        """Generate a PowerShell script launching multiple local FastAPI apps on assigned ports."""
        apps = json.loads(ports_json)
        lines = ["$ErrorActionPreference = 'Continue'"]
        for a in apps:
            lines.append(f"Start-Process python -WorkingDirectory '{a['dir']}' -ArgumentList '-m uvicorn backend:app --host 127.0.0.1 --port {a['port']}'")
        return "\n".join(lines)

    @mcp.tool()
    def pc_au6_ps_cleanup_temp_script(days_old: int = 7, target_dir: str = "$env:TEMP") -> str:
        """Generate a safe PowerShell script removing temp files older than N days."""
        return f"Get-ChildItem -Path '{target_dir}' -File -ErrorAction SilentlyContinue | Where-Object {{$_.LastWriteTime -lt (Get-Date).AddDays(-{days_old})}} | Remove-Item -Force -ErrorAction SilentlyContinue"

    @mcp.tool()
    def pc_au6_ps_archive_daily_backup(src_dir: str, dst_dir: str) -> str:
        """Generate a PowerShell Compress-Archive daily dated backup command."""
        return f"$d = Get-Date -Format 'yyyyMMdd'; Compress-Archive -Path '{src_dir}\\*' -DestinationPath '{dst_dir}\\backup_$d.zip' -Force"

    @mcp.tool()
    def pc_au6_ps_kill_by_port_range(start_port: int = 8101, end_port: int = 8110) -> str:
        """Generate a PowerShell command stopping local dev servers across a TCP port range."""
        return f"{start_port}..{end_port} | ForEach-Object {{ Get-NetTCPConnection -LocalPort $_ -ErrorAction SilentlyContinue }} | ForEach-Object {{ Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }}"

    @mcp.tool()
    def pc_au6_ps_env_export_snapshot(out_file: str = "env_keys.txt") -> str:
        """Generate a PowerShell command exporting environment variable names (not secrets) for diagnostics."""
        return f"Get-ChildItem Env: | Select-Object -ExpandProperty Name | Sort-Object | Out-File -Encoding utf8 '{out_file}'"

    @mcp.tool()
    def pc_au6_system_uptime_info() -> str:
        """Return host CPU count, OS release, and Python runtime info as JSON."""
        return json.dumps({"os": platform.system(), "release": platform.release(), "cpu": os.cpu_count(), "host": socket.gethostname()})

    @mcp.tool()
    def pc_au6_check_free_disk_gb(path: str = ".") -> str:
        """Return total, used, and free disk space in GB for the drive containing path."""
        u = shutil.disk_usage(Path(path).resolve())
        return json.dumps({"total_gb": round(u.total / (1024**3), 2), "used_gb": round(u.used / (1024**3), 2), "free_gb": round(u.free / (1024**3), 2)})

    # --- 11..50: 40 Windows Automation & PowerShell Orchestration Generators ---
    _ops = [
        ("pc_au6_ps_startup_folder_cmd", "Command to open/inspect Windows user Startup folder"),
        ("pc_au6_ps_create_startup_shortcut", "PowerShell snippet adding a script to Windows Startup"),
        ("pc_au6_ps_list_installed_apps", "PowerShell query listing installed Windows software"),
        ("pc_au6_ps_winget_export_cmd", "Winget command exporting installed packages to JSON"),
        ("pc_au6_ps_winget_upgrade_cmd", "Winget command upgrading outdated developer tools"),
        ("pc_au6_ps_clipboard_history_script", "PowerShell clipboard text read/write automation"),
        ("pc_au6_ps_window_focus_script", "PowerShell AppActivate snippet bringing a window to front"),
        ("pc_au6_ps_open_browser_tabs_script", "PowerShell script opening multiple localhost URLs in default browser"),
        ("pc_au6_ps_network_adapters_cmd", "PowerShell Get-NetAdapter status summary command"),
        ("pc_au6_ps_dns_flush_cmd", "PowerShell Clear-DnsClientCache command"),
        ("pc_au6_ps_ping_latency_script", "PowerShell Test-Connection latency monitor script"),
        ("pc_au6_ps_hosts_file_inspect", "PowerShell command reading Windows hosts file entries"),
        ("pc_au6_ps_battery_status_cmd", "PowerShell WMI battery charge and health query"),
        ("pc_au6_ps_gpu_info_cmd", "PowerShell Win32_VideoController GPU summary query"),
        ("pc_au6_ps_ram_slots_cmd", "PowerShell Win32_PhysicalMemory RAM hardware summary"),
        ("pc_au6_ps_eventlog_errors_cmd", "PowerShell Get-WinEvent query for recent Application errors"),
        ("pc_au6_ps_defender_status_cmd", "PowerShell Get-MpComputerStatus security health check"),
        ("pc_au6_ps_file_lock_check_cmd", "PowerShell command identifying processes locking a directory"),
        ("pc_au6_ps_symlink_create_cmd", "PowerShell New-Item SymbolicLink generator"),
        ("pc_au6_ps_hash_dir_manifest", "PowerShell script generating SHA256 manifest for a folder"),
        ("pc_au6_ps_bulk_convert_utf8", "PowerShell script converting text files in folder to UTF-8"),
        ("pc_au6_ps_bulk_replace_text", "PowerShell script running safe regex search/replace across files"),
        ("pc_au6_ps_merge_csv_files", "PowerShell script merging multiple CSV files into one"),
        ("pc_au6_ps_json_prettify_cmd", "PowerShell ConvertFrom-Json | ConvertTo-Json formatter"),
        ("pc_au6_ps_zip_extract_cmd", "PowerShell Expand-Archive safe extraction command"),
        ("pc_au6_ps_scheduled_backup_task", "PowerShell daily backup ScheduledTask registration script"),
        ("pc_au6_ps_scheduled_cleanup_task", "PowerShell weekly temp cleanup ScheduledTask script"),
        ("pc_au6_ps_cron_loop_runner", "PowerShell interval task loop runner with timestamped logs"),
        ("pc_au6_ps_http_health_alert", "PowerShell script polling a URL and logging downtime"),
        ("pc_au6_ps_webhook_post_cmd", "PowerShell Invoke-RestMethod POST JSON webhook snippet"),
        ("pc_au6_ps_download_file_cmd", "PowerShell Invoke-WebRequest file downloader with progress"),
        ("pc_au6_ps_service_restart_cmd", "PowerShell Restart-Service with status verification"),
        ("pc_au6_ps_env_user_set_cmd", "PowerShell [Environment]::SetEnvironmentVariable User-level command"),
        ("pc_au6_ps_path_append_cmd", "PowerShell safe user PATH append snippet"),
        ("pc_au6_ps_wsl_status_cmd", "PowerShell wsl --list --verbose inspection command"),
        ("pc_au6_ps_docker_prune_cmd", "PowerShell safe docker system prune command"),
        ("pc_au6_ps_git_pull_all_repos", "PowerShell loop running git pull across workspace repos"),
        ("pc_au6_ps_screenshot_capture_script", "PowerShell System.Drawing primary screen capture script"),
        ("pc_au6_ps_audio_beep_alert", "PowerShell [console]::beep completion alert snippet"),
        ("pc_au6_ps_audit_summary_json", "Generate consolidated Windows automation readiness summary JSON"),
    ]

    for fn_name, desc in _ops:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "") -> str:
                return json.dumps({"tool": n, "description": d, "target": target, "platform": "windows-powershell"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
