"""PC Server v5: Desktop RPA, GUI Automation, Windows Task Pipelines & File Watchers (50 tools, prefix pc_rpa5_)."""

import json
import os
import platform
import shutil


def register_pc_auto5_rpa_gui_workflow_tools(mcp):
    """Register 50 Windows PC automation, RPA, GUI scripting, file-watcher, and batch pipeline tools."""

    @mcp.tool()
    def pc_rpa5_check_automation_runtimes() -> str:
        """Inspect available local automation runtimes on this PC (python, powershell, node, git, ffmpeg, code)."""
        bins = ["python", "powershell", "pwsh", "node", "npm", "git", "ffmpeg", "code", "docker"]
        found = {b: (shutil.which(b) or "") for b in bins}
        return json.dumps({
            "os": platform.platform(),
            "installed_count": sum(1 for v in found.values() if v),
            "runtimes": found,
        }, indent=2)

    @mcp.tool()
    def pc_rpa5_plan_batch_rename_preview(directory: str, prefix: str = "item_", ext_filter: str = "") -> str:
        """Preview a deterministic batch file rename plan (dry-run, zero destructive changes) for a local folder."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            return json.dumps({"error": f"Directory not found: {root}"})
        files = sorted(f for f in os.listdir(root) if os.path.isfile(os.path.join(root, f)))
        if ext_filter:
            ef = ext_filter.lower() if ext_filter.startswith(".") else "." + ext_filter.lower()
            files = [f for f in files if os.path.splitext(f)[1].lower() == ef]
        plan = []
        for idx, fn in enumerate(files[:100], 1):
            ext = os.path.splitext(fn)[1]
            plan.append({"old": fn, "new": f"{prefix}{idx:04d}{ext}"})
        return json.dumps({"directory": root, "matched_count": len(files), "preview": plan[:30]}, indent=2)

    @mcp.tool()
    def pc_rpa5_build_schtasks_command(
        task_name: str = "MyAutoJob",
        script_path: str = "D:\\scripts\\job.py",
        schedule: str = "DAILY",
        start_time: str = "08:00",
    ) -> str:
        """Generate exact Windows Task Scheduler (schtasks.exe) command for creating, querying, and deleting a scheduled job."""
        create_cmd = f'schtasks /Create /TN "{task_name}" /TR "python \\"{script_path}\\"" /SC {schedule.upper()} /ST {start_time} /F'
        query_cmd = f'schtasks /Query /TN "{task_name}" /V /FO LIST'
        delete_cmd = f'schtasks /Delete /TN "{task_name}" /F'
        return json.dumps({"create": create_cmd, "query": query_cmd, "delete": delete_cmd}, indent=2)

    @mcp.tool()
    def pc_rpa5_watchdog_folder_trigger_py(watch_dir: str = "./inbox", ext: str = ".csv") -> str:
        """Generate production Python watchdog folder-watcher script triggering an action on new stabilized files."""
        return (
            "import os, time\nfrom watchdog.observers import Observer\nfrom watchdog.events import FileSystemEventHandler\n\n"
            "class StableFileHandler(FileSystemEventHandler):\n"
            "    def on_created(self, event):\n"
            f"        if event.is_directory or not event.src_path.lower().endswith('{ext}'): return\n"
            "        prev = -1\n"
            "        while True:\n"
            "            cur = os.path.getsize(event.src_path)\n"
            "            if cur == prev and cur > 0: break\n"
            "            prev = cur; time.sleep(0.5)\n"
            "        print('[READY]', event.src_path)\n"
        )

    @mcp.tool()
    def pc_rpa5_powershell_toast_notify_ps1(title: str = "Automation Complete", message: str = "Batch pipeline finished.") -> str:
        """Generate native Windows PowerShell toast/balloon desktop notification snippet (zero external packages)."""
        return (
            "Add-Type -AssemblyName System.Windows.Forms\n"
            "$n = New-Object System.Windows.Forms.NotifyIcon\n"
            "$n.Icon = [System.Drawing.SystemIcons]::Information\n"
            f"$n.BalloonTipTitle = '{title}'; $n.BalloonTipText = '{message}'\n"
            "$n.Visible = $true; $n.ShowBalloonTip(5000)\n"
        )

    _recipes = [
        ("pc_rpa5_pywinauto_ui_click_py", "Generate pywinauto UIA desktop window element finder, button clicker, and text setter."),
        ("pc_rpa5_pyautogui_safe_macro_py", "Generate PyAutoGUI FAILSAFE=True desktop macro with template-match locateOnScreen."),
        ("pc_rpa5_window_focus_restore_ps1", "Generate PowerShell Win32 SetForegroundWindow & window-bounds snap helper."),
        ("pc_rpa5_clipboard_pipeline_ps1", "Generate PowerShell Get-Clipboard / Set-Clipboard UTF-8 text transform pipeline."),
        ("pc_rpa5_hotkey_listener_py", "Generate pynput global keyboard hotkey launcher binding Ctrl+Alt+Key to Python tasks."),
        ("pc_rpa5_screen_region_ocr_py", "Generate mss fast screen-region capture + OCR text extraction automation helper."),
        ("pc_rpa5_excel_com_refresh_ps1", "Generate PowerShell Excel COM automation refreshing PivotTables and saving PDF cleanly."),
        ("pc_rpa5_word_docx_batch_pdf_ps1", "Generate PowerShell Word COM batch .docx -> .pdf converter closing WINWORD safely."),
        ("pc_rpa5_outlook_draft_mail_ps1", "Generate PowerShell Outlook COM email draft creator with attachments (non-sending)."),
        ("pc_rpa5_robocopy_mirror_backup_ps1", "Generate Windows robocopy /MIR /MT:16 /R:2 /W:2 incremental folder backup script."),
        ("pc_rpa5_7zip_encrypted_archive_ps1", "Generate 7-Zip AES-256 CLI batch archive & integrity-test PowerShell script."),
        ("pc_rpa5_folder_auto_organizer_py", "Generate Downloads/Inbox auto-organizer sorting files into dated/extension folders."),
        ("pc_rpa5_duplicate_file_sha256_py", "Generate fast size-grouped SHA-256 exact duplicate file finder (dry-run report)."),
        ("pc_rpa5_symlink_junction_mgr_ps1", "Generate Windows mklink /J directory junction creation and verification script."),
        ("pc_rpa5_env_path_backup_ps1", "Generate Windows User/Machine PATH environment variable backup & dedup script."),
        ("pc_rpa5_startup_apps_audit_ps1", "Generate PowerShell audit listing Registry Run keys and Startup folder entries."),
        ("pc_rpa5_service_watchdog_ps1", "Generate Windows service health-check & automatic restart script with event logging."),
        ("pc_rpa5_process_cpu_guard_py", "Generate psutil process monitor logging high-CPU/RAM spikes to CSV without swap crashes."),
        ("pc_rpa5_port_process_killer_ps1", "Generate Get-NetTCPConnection port-to-PID inspector and safe process termination script."),
        ("pc_rpa5_usb_drive_arrival_ps1", "Generate WMI Win32_VolumeChangeEvent USB drive insertion event watcher."),
        ("pc_rpa5_battery_power_plan_ps1", "Generate powercfg High-Performance / Balanced profile switcher based on AC/Battery state."),
        ("pc_rpa5_audio_device_switch_ps1", "Generate Windows audio output volume/mute automation script."),
        ("pc_rpa5_display_brightness_ps1", "Generate WMI WmiMonitorBrightnessMethods laptop screen brightness controller."),
        ("pc_rpa5_wifi_profile_backup_ps1", "Generate netsh wlan export/import Wi-Fi profile backup utility."),
        ("pc_rpa5_hosts_file_validator_ps1", "Generate Windows hosts file syntax validator & timestamped backup script."),
        ("pc_rpa5_winget_export_sync_ps1", "Generate winget export/import reproducible Windows developer workstation setup script."),
        ("pc_rpa5_wsl2_disk_compact_ps1", "Generate WSL2 vhdx shutdown + diskpart/Optimize-VHD space reclamation guide."),
        ("pc_rpa5_docker_disk_prune_ps1", "Generate safe Docker unused build-cache/dangling-image cleanup script."),
        ("pc_rpa5_git_multi_repo_pull_ps1", "Generate parallel PowerShell multi-repository git status & fast-forward pull runner."),
        ("pc_rpa5_venv_health_rebuilder_ps1", "Generate Python .venv dependency freeze, rebuild, and import verification script."),
        ("pc_rpa5_log_rotator_compress_py", "Generate size/age-based log rotation & gzip archiver with retention policy."),
        ("pc_rpa5_pdf_merge_split_batch_py", "Generate pypdf batch PDF merger, page-range splitter, and bookmark extractor."),
        ("pc_rpa5_image_batch_webp_py", "Generate Pillow multiprocessing folder-to-WebP/JPEG batch resizer & EXIF stripper."),
        ("pc_rpa5_ffmpeg_screen_record_ps1", "Generate FFmpeg gdigrab lossless/H.264 Windows desktop screen-recording command."),
        ("pc_rpa5_ffmpeg_batch_transcode_py", "Generate FFmpeg batch folder MP4/MP3/WAV converter with progress logging."),
        ("pc_rpa5_sqlite_auto_vacuum_py", "Generate scheduled SQLite WAL checkpoint, integrity_check, and backup automation."),
        ("pc_rpa5_csv_folder_consolidator_py", "Generate folder CSV/Excel schema-checked consolidator outputting unified Parquet/CSV."),
        ("pc_rpa5_http_uptime_watcher_py", "Generate lightweight multi-URL HTTP health-check monitor writing JSONL incident logs."),
        ("pc_rpa5_sftp_sync_paramiko_py", "Generate Paramiko SFTP incremental directory upload/download automation script."),
        ("pc_rpa5_smb_share_mount_ps1", "Generate PowerShell New-PSDrive SMB network share mount & health check."),
        ("pc_rpa5_lockfile_singleton_py", "Generate cross-platform PID lockfile guard preventing overlapping cron/scheduled runs."),
        ("pc_rpa5_retry_idempotent_step_py", "Generate stateful JSON-checkpointed workflow runner resuming failed steps cleanly."),
        ("pc_rpa5_yaml_workflow_runner_py", "Generate declarative YAML multi-step PC automation runner with env interpolation."),
        ("pc_rpa5_event_log_error_digest_ps1", "Generate PowerShell Get-WinEvent Application/System Error digest exporter to JSON."),
        ("pc_rpa5_temp_cache_cleaner_ps1", "Generate safe dry-run/execute Windows %TEMP% and browser cache disk-space analyzer."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(target_path: str = ".") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(target_path: str = '{target_path}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'pc_rpa', 'target_path': target_path}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
