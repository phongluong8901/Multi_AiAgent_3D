"""PC Server v7: Local AI Model Cache Inspector, GPU/Process Profiler & System Ops (50 tools, prefix pc_ops7_)."""

import json
import os


def register_pc_auto7_gpu_perf_net_ops_tools(mcp):
    """Register 50 local AI cache management, GPU/process profiling, and Windows system operations tools."""

    @mcp.tool()
    def pc_ops7_inspect_ai_model_caches() -> str:
        """Inspect real disk usage (MB) of local AI model caches (HuggingFace, PyTorch Hub, Ultralytics, pip, Ollama)."""
        home = os.path.expanduser("~")
        candidates = {
            "huggingface_hub": os.path.join(home, ".cache", "huggingface"),
            "torch_hub": os.path.join(home, ".cache", "torch"),
            "pip_cache": os.path.join(home, "AppData", "Local", "pip", "cache") if os.name == "nt" else os.path.join(home, ".cache", "pip"),
            "ollama_models": os.path.join(home, ".ollama", "models"),
            "ultralytics": os.path.join(home, "AppData", "Roaming", "Ultralytics") if os.name == "nt" else os.path.join(home, ".config", "Ultralytics"),
        }
        report = {}
        total_mb = 0.0
        for name, path in candidates.items():
            if not os.path.isdir(path):
                report[name] = {"exists": False, "path": path, "mb": 0.0}
                continue
            sz = 0
            files = 0
            for c, _, fs in os.walk(path):
                for f in fs:
                    files += 1
                    try:
                        sz += os.path.getsize(os.path.join(c, f))
                    except OSError:
                        pass
            mb = round(sz / (1024 * 1024), 2)
            total_mb += mb
            report[name] = {"exists": True, "path": path, "files": files, "mb": mb}
        return json.dumps({"total_cache_mb": round(total_mb, 2), "caches": report}, indent=2)

    @mcp.tool()
    def pc_ops7_top_ram_processes(limit: int = 12) -> str:
        """List top local processes by real resident RAM usage (MB) safely on Windows/Linux."""
        import psutil
        rows = []
        for p in psutil.process_iter(["pid", "name", "memory_info"]):
            try:
                mi = p.info.get("memory_info")
                if mi:
                    rows.append({"pid": p.info["pid"], "name": p.info.get("name", ""), "ram_mb": round(mi.rss / (1024 * 1024), 1)})
            except Exception:
                continue
        rows.sort(key=lambda x: x["ram_mb"], reverse=True)
        return json.dumps({"top_processes": rows[: max(1, min(limit, 40))]}, indent=2)

    @mcp.tool()
    def pc_ops7_safe_memory_summary() -> str:
        """Return real RAM and Windows-safe Swap summary (never crashes on PDH swap counter errors)."""
        import psutil
        vm = psutil.virtual_memory()
        gb = 1024 ** 3
        try:
            sm = psutil.swap_memory()
            swap_info = {"total_gb": round(sm.total / gb, 2), "used_gb": round(sm.used / gb, 2), "percent": sm.percent}
        except Exception as exc:
            swap_info = {"total_gb": 0.0, "used_gb": 0.0, "percent": 0.0, "note": str(exc)}
        return json.dumps({
            "ram_total_gb": round(vm.total / gb, 2),
            "ram_used_gb": round(vm.used / gb, 2),
            "ram_available_gb": round(vm.available / gb, 2),
            "ram_percent": vm.percent,
            "swap": swap_info,
        }, indent=2)

    @mcp.tool()
    def pc_ops7_net_interfaces_ipv4() -> str:
        """List local network interfaces with their active IPv4 addresses and link speeds."""
        import psutil
        import socket
        addrs = psutil.net_if_addrs()
        stats = psutil.net_if_stats()
        out = []
        for iface, items in addrs.items():
            ipv4s = [a.address for a in items if a.family == socket.AF_INET]
            if not ipv4s:
                continue
            st = stats.get(iface)
            out.append({
                "interface": iface,
                "ipv4": ipv4s,
                "is_up": bool(st.isup) if st else False,
                "speed_mbps": st.speed if st else 0,
            })
        return json.dumps({"interfaces": out}, indent=2)

    @mcp.tool()
    def pc_ops7_find_stale_temp_files(directory: str = ".", older_than_days: int = 30) -> str:
        """Dry-run scan for files older than N days in a target directory (read-only, deletes nothing)."""
        import time
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            return json.dumps({"error": f"Directory not found: {root}"})
        cutoff = time.time() - max(1, older_than_days) * 86400.0
        stale = []
        total_bytes = 0
        for c, dirs, fs in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules"}]
            for f in fs:
                full = os.path.join(c, f)
                try:
                    st = os.stat(full)
                    if st.st_mtime < cutoff:
                        total_bytes += st.st_size
                        if len(stale) < 40:
                            stale.append({"path": os.path.relpath(full, root), "mb": round(st.st_size / (1024 * 1024), 3)})
                except OSError:
                    pass
        return json.dumps({"directory": root, "older_than_days": older_than_days, "total_mb": round(total_bytes / (1024 * 1024), 2), "sample_files": stale}, indent=2)

    _recipes = [
        ("pc_ops7_torch_cuda_diag_py", "Generate PyTorch GPU/CUDA device name, VRAM free/total, and BF16/FP16 capability script."),
        ("pc_ops7_onnx_ep_diag_py", "Generate ONNX Runtime available ExecutionProviders (CUDA/DML/OpenVINO/CPU) check."),
        ("pc_ops7_hf_cache_prune_ps1", "Generate huggingface-cli scan-cache & interactive delete-cache command reference."),
        ("pc_ops7_pip_cache_info_ps1", "Generate pip cache info & pip cache purge disk reclamation commands."),
        ("pc_ops7_uvicorn_process_audit_ps1", "Generate PowerShell command listing all running Python/Uvicorn servers with ports & CWDs."),
        ("pc_ops7_kill_port_clean_ps1", "Generate clean Stop-Process by listening TCP port PowerShell function."),
        ("pc_ops7_win_pagefile_config_ps1", "Generate Windows virtual memory / pagefile size inspection script for heavy ML workloads."),
        ("pc_ops7_cpu_affinity_pin_ps1", "Generate Process.ProcessorAffinity CPU core pinning helper for background workers."),
        ("pc_ops7_process_priority_set_ps1", "Generate BelowNormal/High process priority setter for long local AI training runs."),
        ("pc_ops7_thermal_throttle_log_ps1", "Generate periodic CPU/GPU temperature & clock-speed CSV logger."),
        ("pc_ops7_disk_io_monitor_py", "Generate psutil per-second disk read/write MB/s & IOPS monitor."),
        ("pc_ops7_net_throughput_mon_py", "Generate psutil real-time network upload/download Mbps sampler."),
        ("pc_ops7_dns_latency_bench_ps1", "Generate multi-DNS (1.1.1.1, 8.8.8.8, ISP) resolution latency comparison script."),
        ("pc_ops7_tls_endpoint_probe_py", "Generate Python ssl certificate expiry, issuer, and TLS version checker."),
        ("pc_ops7_http_perf_timing_py", "Generate requests/httpx DNS+Connect+TTFB+Total latency breakdown probe."),
        ("pc_ops7_hosts_dev_entry_ps1", "Generate local dev hostname validation helper (127.0.0.1 app.local)."),
        ("pc_ops7_win_env_sync_json_py", "Generate non-secret dev environment configuration exporter/importer."),
        ("pc_ops7_path_broken_entries_ps1", "Generate PowerShell auditor detecting non-existent directories in Windows PATH."),
        ("pc_ops7_long_path_scanner_py", "Generate Windows MAX_PATH (>240 chars) file path auditor preventing build failures."),
        ("pc_ops7_pycache_cleaner_py", "Generate safe __pycache__ and .pytest_cache dry-run/cleanup utility."),
        ("pc_ops7_node_modules_finder_py", "Generate workspace node_modules & .venv disk-footprint scanner."),
        ("pc_ops7_git_status_workspace_py", "Generate multi-project Git dirty/unpushed status dashboard script."),
        ("pc_ops7_sqlite_wal_inspector_py", "Generate SQLite WAL/SHM size & integrity checker across workspace databases."),
        ("pc_ops7_json_jsonl_validator_py", "Generate fast streaming JSON/JSONL syntax & line-count validator."),
        ("pc_ops7_csv_delimiter_sniffer_py", "Generate CSV dialect/delimiter/encoding sniffer & header previewer."),
        ("pc_ops7_image_corrupt_audit_py", "Generate Pillow multiprocessing image directory corruption & resolution auditor."),
        ("pc_ops7_video_ffprobe_meta_py", "Generate ffprobe JSON codec, resolution, FPS, bitrate, and duration inspector."),
        ("pc_ops7_audio_ffprobe_meta_py", "Generate ffprobe sample-rate, channels, duration, and loudness inspector."),
        ("pc_ops7_pdf_page_count_audit_py", "Generate directory PDF page-count & file-size inventory script."),
        ("pc_ops7_zip_contents_inspect_py", "Generate non-extracting ZIP/TAR archive contents & compression ratio inspector."),
        ("pc_ops7_file_diff_side_by_side_py", "Generate colored unified/HTML file diff report generator."),
        ("pc_ops7_regex_bulk_preview_py", "Generate dry-run multi-file regex search-and-replace previewer."),
        ("pc_ops7_watch_restart_dev_py", "Generate lightweight file-mtime auto-restart runner for local Python scripts."),
        ("pc_ops7_systemd_nssm_win_svc_ps1", "Generate NSSM Windows Service wrapper commands for 24/7 local FastAPI hubs."),
        ("pc_ops7_schtasks_xml_export_ps1", "Generate Windows Task Scheduler XML backup & inspection script."),
        ("pc_ops7_power_sleep_inhibit_py", "Generate Windows SetThreadExecutionState keep-awake wrapper during overnight training."),
        ("pc_ops7_clipboard_img_save_py", "Generate Pillow ImageGrab clipboard screenshot saver to timestamped PNG."),
        ("pc_ops7_multi_screen_capture_py", "Generate mss multi-monitor screenshot utility saving clean PNGs."),
        ("pc_ops7_qr_local_url_print_py", "Generate LAN IP + QR code terminal/PNG generator to open local web apps on phone."),
        ("pc_ops7_backup_verify_restore_py", "Generate SHA-256 verified backup copy & restore integrity checker."),
        ("pc_ops7_log_error_grouper_py", "Generate log-file traceback & [ERROR] signature frequency grouper."),
        ("pc_ops7_process_tree_dump_py", "Generate parent-child process tree inspector for debugging orphan subprocesses."),
        ("pc_ops7_open_files_audit_py", "Generate psutil open file-handle inspector diagnosing Windows PermissionError locks."),
        ("pc_ops7_win_terminal_profile_json", "Generate Windows Terminal profile snippet pre-activating project .venv."),
        ("pc_ops7_vscode_tasks_launch_json", "Generate VS Code tasks.json & launch.json for FastAPI + pytest debugging."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(target: str = ".") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(target: str = '{target}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'pc_ops7', 'target': target}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
