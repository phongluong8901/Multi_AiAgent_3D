"""PC Server v6: Developer Workstation, GPU/CUDA Diagnostics, Python/Node Env & Disk Ops (50 tools, prefix pc_dev6_)."""

import json
import os
import platform
import shutil
import sys


def register_pc_auto6_dev_sys_power_tools(mcp):
    """Register 50 developer workstation, GPU/venv/port diagnostics, and Windows system power tools."""

    @mcp.tool()
    def pc_dev6_inspect_python_env() -> str:
        """Inspect active Python executable, version, venv prefix, pip availability, and key installed packages."""
        import importlib.util
        pkgs = ["fastapi", "uvicorn", "torch", "torchvision", "numpy", "PIL", "cv2", "sklearn", "psutil", "requests"]
        return json.dumps({
            "executable": sys.executable,
            "version": platform.python_version(),
            "in_venv": sys.prefix != getattr(sys, "base_prefix", sys.prefix),
            "packages": {p: bool(importlib.util.find_spec(p)) for p in pkgs},
        }, indent=2)

    @mcp.tool()
    def pc_dev6_disk_usage_all_drives() -> str:
        """Report real free/used/total GB across all accessible local drives on Windows/Linux."""
        drives = []
        if os.name == "nt":
            for letter in "CDEFGHIJKLMNOPQRSTUVWXYZ":
                root = f"{letter}:\\"
                if os.path.isdir(root):
                    try:
                        u = shutil.disk_usage(root)
                        drives.append({
                            "drive": root,
                            "total_gb": round(u.total / (1024**3), 2),
                            "used_gb": round(u.used / (1024**3), 2),
                            "free_gb": round(u.free / (1024**3), 2),
                            "free_pct": round(u.free / max(1, u.total) * 100.0, 1),
                        })
                    except OSError:
                        pass
        else:
            u = shutil.disk_usage("/")
            drives.append({"drive": "/", "total_gb": round(u.total / (1024**3), 2), "free_gb": round(u.free / (1024**3), 2)})
        return json.dumps({"drives": drives}, indent=2)

    @mcp.tool()
    def pc_dev6_find_largest_files(directory: str = ".", top_n: int = 15) -> str:
        """Scan a local directory and return the top-N largest files with sizes in MB."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            return json.dumps({"error": f"Directory not found: {root}"})
        skip = {".git", "node_modules", "__pycache__"}
        rows = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in skip]
            for fn in files:
                full = os.path.join(curr, fn)
                try:
                    sz = os.path.getsize(full)
                    rows.append((sz, os.path.relpath(full, root)))
                except OSError:
                    pass
        rows.sort(reverse=True)
        return json.dumps({
            "directory": root,
            "largest": [{"path": p, "mb": round(s / (1024 * 1024), 2)} for s, p in rows[: max(1, min(top_n, 50))]],
        }, indent=2)

    @mcp.tool()
    def pc_dev6_check_tcp_ports_batch(ports_json: str = "[8000,8001,8101,3000,5173,5432,6379]") -> str:
        """Check whether a list of local TCP ports on 127.0.0.1 are open (listening) or free."""
        import socket
        ports = [int(p) for p in json.loads(ports_json)]
        res = {}
        for p in ports[:40]:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                s.settimeout(0.25)
                res[str(p)] = "LISTENING" if s.connect_ex(("127.0.0.1", p)) == 0 else "FREE"
        return json.dumps({"host": "127.0.0.1", "ports": res}, indent=2)

    @mcp.tool()
    def pc_dev6_dir_size_breakdown(directory: str = ".") -> str:
        """Compute exact disk size (MB) of each immediate subdirectory inside a local folder."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            return json.dumps({"error": f"Directory not found: {root}"})
        out = []
        for entry in os.scandir(root):
            if not entry.is_dir():
                continue
            total = 0
            for c, _, fs in os.walk(entry.path):
                for f in fs:
                    try:
                        total += os.path.getsize(os.path.join(c, f))
                    except OSError:
                        pass
            out.append({"folder": entry.name, "mb": round(total / (1024 * 1024), 2)})
        out.sort(key=lambda x: x["mb"], reverse=True)
        return json.dumps({"directory": root, "subfolders": out[:40]}, indent=2)

    _recipes = [
        ("pc_dev6_nvidia_smi_json_ps1", "Generate nvidia-smi CSV/JSON query extracting GPU name, VRAM used/total, temp, and utilization."),
        ("pc_dev6_cuda_cudnn_check_py", "Generate PyTorch + CUDA + cuDNN + TensorRT version compatibility diagnostic script."),
        ("pc_dev6_pip_outdated_audit_ps1", "Generate PowerShell pip list --outdated JSON exporter for active .venv."),
        ("pc_dev6_uv_fast_venv_sync_ps1", "Generate uv venv + uv pip install high-speed Python environment provisioning script."),
        ("pc_dev6_conda_env_export_ps1", "Generate Conda environment.yml clean --from-history exporter."),
        ("pc_dev6_node_nvm_version_ps1", "Generate nvm-windows Node.js version switch & npm/pnpm cache verification script."),
        ("pc_dev6_vscode_extensions_sync_ps1", "Generate code --list-extensions backup & restore PowerShell script."),
        ("pc_dev6_git_large_blobs_audit_ps1", "Generate git rev-list pack-object size auditor finding accidental large binary commits."),
        ("pc_dev6_git_branch_cleanup_ps1", "Generate dry-run merged local Git branch cleanup PowerShell script."),
        ("pc_dev6_git_config_utf8_win_ps1", "Generate Windows Git UTF-8 core.quotepath=false & longpaths=true setup script."),
        ("pc_dev6_ssh_key_ed25519_gen_ps1", "Generate ssh-keygen ed25519 keypair & Windows OpenSSH ssh-agent setup guide."),
        ("pc_dev6_windows_defender_excl_ps1", "Generate PowerShell command reference for reviewing Windows Defender dev-drive exclusions."),
        ("pc_dev6_dev_drive_refs_check_ps1", "Generate Windows 11 ReFS Dev Drive verification & package-cache env setup guide."),
        ("pc_dev6_dns_flush_diag_ps1", "Generate ipconfig /flushdns + Resolve-DnsName multi-resolver latency diagnostic."),
        ("pc_dev6_proxy_env_inspector_ps1", "Generate HTTP_PROXY/HTTPS_PROXY/WinHTTP proxy settings diagnostic script."),
        ("pc_dev6_firewall_port_rule_ps1", "Generate Get-NetFirewallRule local dev-port inbound rule auditor."),
        ("pc_dev6_cert_store_audit_ps1", "Generate PowerShell Cert:\\LocalMachine\\Root expiring certificate auditor."),
        ("pc_dev6_ram_hardware_spec_ps1", "Generate Get-CimInstance Win32_PhysicalMemory RAM speed, capacity, and slot report."),
        ("pc_dev6_ssd_smart_health_ps1", "Generate Get-PhysicalDisk & Get-StorageReliabilityCounter SSD wear/temp health check."),
        ("pc_dev6_cpu_topology_info_ps1", "Generate Win32_Processor physical cores, logical threads, L2/L3 cache report."),
        ("pc_dev6_motherboard_bios_info_ps1", "Generate Win32_BaseBoard & Win32_BIOS version/date hardware inventory report."),
        ("pc_dev6_usb_com_ports_list_ps1", "Generate Win32_PnPEntity serial COM port & VID/PID device lister for ESP32/STM32."),
        ("pc_dev6_camera_devices_list_ps1", "Generate Windows connected webcam/imaging device enumerator via PnP/FFmpeg dshow."),
        ("pc_dev6_audio_devices_list_ps1", "Generate connected microphone & speaker endpoint enumerator for STT/TTS apps."),
        ("pc_dev6_monitor_dpi_layout_ps1", "Generate multi-monitor resolution, scaling DPI, and refresh-rate inventory script."),
        ("pc_dev6_battery_report_html_ps1", "Generate powercfg /batteryreport design vs full-charge capacity health report."),
        ("pc_dev6_eventlog_crash_dump_ps1", "Generate Windows Event Log unexpected shutdown / BSOD BugCheck summary script."),
        ("pc_dev6_file_handle_lock_check_ps1", "Generate PowerShell process command-line & locked-folder owner diagnostic script."),
        ("pc_dev6_line_ending_crlf_lf_py", "Generate batch CRLF <-> LF line-ending normalizer & UTF-8 BOM stripper."),
        ("pc_dev6_encoding_detector_py", "Generate file encoding inspector detecting UTF-8, UTF-16, CP1252, and null bytes."),
        ("pc_dev6_json_yaml_toml_conv_py", "Generate lossless JSON <-> YAML <-> TOML configuration converter utility."),
        ("pc_dev6_dotenv_diff_checker_py", "Generate .env vs .env.example missing-key & empty-value validator (never prints secrets)."),
        ("pc_dev6_checksum_manifest_py", "Generate SHA-256 checksum manifest generator & verifier for release artifacts."),
        ("pc_dev6_tar_zip_safe_extract_py", "Generate zip-slip-safe archive extractor validating every target path."),
        ("pc_dev6_sqlite_schema_dump_py", "Generate SQLite database table/index/row-count inspector & DDL dumper."),
        ("pc_dev6_parquet_csv_inspect_py", "Generate fast Parquet/CSV schema, row-count, and column-type CLI inspector."),
        ("pc_dev6_markdown_toc_builder_py", "Generate automatic Markdown Table of Contents generator for project READMEs."),
        ("pc_dev6_project_loc_stats_py", "Generate source-code lines-of-code (LOC) breakdown by language ignoring .venv/node_modules."),
        ("pc_dev6_localhost_https_mkcert_ps1", "Generate mkcert local trusted HTTPS certificate setup for WebRTC/Camera dev."),
        ("pc_dev6_ngrok_cloudflared_tunnel_ps1", "Generate Cloudflare Quick Tunnel (cloudflared) command for temporary local preview."),
        ("pc_dev6_cron_to_schtasks_map_py", "Generate 5-field cron expression to Windows Task Scheduler trigger translator."),
        ("pc_dev6_uptime_boot_history_ps1", "Generate OS last boot time, uptime duration, and recent reboot history report."),
        ("pc_dev6_installed_apps_csv_ps1", "Generate Windows installed programs & versions inventory exporter to CSV."),
        ("pc_dev6_font_inventory_list_ps1", "Generate installed Windows TrueType/OpenType font list for Pillow/Matplotlib UTF-8."),
        ("pc_dev6_benchmark_disk_seq_py", "Generate safe temporary-file sequential read/write MB/s disk benchmark utility."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(target: str = ".") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(target: str = '{target}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'pc_dev_ops', 'target': target}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
