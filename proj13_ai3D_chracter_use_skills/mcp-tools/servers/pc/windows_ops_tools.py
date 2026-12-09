import ctypes
import getpass
import json
import os
import platform
import subprocess
from datetime import datetime, timezone
import psutil


def _run_ps_json(ps_script: str, timeout: int = 20):
    completed = subprocess.run(
        ["powershell", "-NoProfile", "-Command", ps_script],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )
    raw = completed.stdout.strip()
    if not raw:
        return []
    return json.loads(raw)


def register_windows_ops_tools(mcp):
    @mcp.tool()
    def pc_list_usb_devices(limit: int = 30) -> list[dict]:
        """Liet ke cac thiet bi USB/PnP dang ket noi tren Windows."""
        data = _run_ps_json(
            "Get-PnpDevice -Class USB -Status OK -ErrorAction SilentlyContinue | "
            "Select-Object FriendlyName, InstanceId, Status | ConvertTo-Json -Compress"
        )
        items = data if isinstance(data, list) else ([data] if data else [])
        return items[: max(1, min(limit, 100))]

    @mcp.tool()
    def pc_list_printers() -> list[dict]:
        """Liet ke danh sach may in da cai dat tren Windows."""
        data = _run_ps_json(
            "Get-Printer -ErrorAction SilentlyContinue | "
            "Select-Object Name, DriverName, PortName, PrinterStatus | ConvertTo-Json -Compress"
        )
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_list_audio_devices() -> list[dict]:
        """Liet ke cac thiet bi am thanh (loa, micro) tren Windows."""
        data = _run_ps_json(
            "Get-CimInstance Win32_SoundDevice | "
            "Select-Object Name, Manufacturer, Status | ConvertTo-Json -Compress"
        )
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_get_windows_version() -> dict:
        """Xem chi tiet phien ban he dieu hanh Windows (Edition, Build, Architecture)."""
        data = _run_ps_json(
            "Get-CimInstance Win32_OperatingSystem | "
            "Select-Object Caption, Version, BuildNumber, OSArchitecture, InstallDate | ConvertTo-Json -Compress"
        )
        return data if isinstance(data, dict) else {"os": platform.platform()}

    @mcp.tool()
    def pc_get_bios_info() -> dict:
        """Xem thong tin BIOS/UEFI va nha san xuat may tinh."""
        data = _run_ps_json(
            "Get-CimInstance Win32_BIOS | "
            "Select-Object Manufacturer, SMBIOSBIOSVersion, SerialNumber, ReleaseDate | ConvertTo-Json -Compress"
        )
        return data if isinstance(data, dict) else {}

    @mcp.tool()
    def pc_get_ram_modules() -> list[dict]:
        """Xem thong so tung thanh RAM (dung luong GB, toc do MHz, hang san xuat)."""
        data = _run_ps_json(
            "Get-CimInstance Win32_PhysicalMemory | "
            "Select-Object Manufacturer, PartNumber, Speed, @{Name='CapacityGB';Expression={[math]::Round($_.Capacity/1GB,2)}} | "
            "ConvertTo-Json -Compress"
        )
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_get_disk_health() -> list[dict]:
        """Xem thong tin o cung vat ly (model, loai SSD/HDD, dung luong, trang thai suc khoe)."""
        data = _run_ps_json(
            "Get-PhysicalDisk -ErrorAction SilentlyContinue | "
            "Select-Object FriendlyName, MediaType, HealthStatus, OperationalStatus, "
            "@{Name='SizeGB';Expression={[math]::Round($_.Size/1GB,2)}} | ConvertTo-Json -Compress"
        )
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_get_event_logs(log_name: str = "Application", level: str = "Error", limit: int = 15) -> list[dict]:
        """Doc N su kien loi/canh bao gan nhat trong Windows Event Log (Application hoac System)."""
        lvl_map = {"critical": 1, "error": 2, "warning": 3, "information": 4}
        lvl_num = lvl_map.get(level.strip().lower(), 2)
        n = max(1, min(limit, 50))
        safe_log = "System" if log_name.strip().lower() == "system" else "Application"
        data = _run_ps_json(
            f"Get-WinEvent -FilterHashtable @{{LogName='{safe_log}'; Level={lvl_num}}} -MaxEvents {n} -ErrorAction SilentlyContinue | "
            "Select-Object TimeCreated, Id, ProviderName, @{Name='Message';Expression={($_.Message -replace '\\s+',' ').Substring(0,[math]::Min(220,$_.Message.Length))}} | "
            "ConvertTo-Json -Compress"
        )
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_list_firewall_profiles() -> list[dict]:
        """Kiem tra trang thai Windows Firewall (Domain, Private, Public)."""
        data = _run_ps_json(
            "Get-NetFirewallProfile -ErrorAction SilentlyContinue | "
            "Select-Object Name, Enabled, DefaultInboundAction, DefaultOutboundAction | ConvertTo-Json -Compress"
        )
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_get_power_plan() -> str:
        """Xem che do nguon dien (Power Plan) dang kich hoat tren Windows."""
        c = subprocess.run(["powercfg", "/getactivescheme"], capture_output=True, text=True, timeout=10)
        return (c.stdout or c.stderr).strip()

    @mcp.tool()
    def pc_list_users() -> list[dict]:
        """Liet ke cac tai khoan nguoi dung cuc bo tren Windows."""
        data = _run_ps_json(
            "Get-LocalUser -ErrorAction SilentlyContinue | "
            "Select-Object Name, Enabled, Description, LastLogon | ConvertTo-Json -Compress"
        )
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_get_current_user() -> dict:
        """Xem thong tin tai khoan dang dang nhap, thu muc Home va quyen Administrator."""
        try:
            is_admin = bool(ctypes.windll.shell32.IsUserAnAdmin())
        except Exception:
            is_admin = False
        return {
            "username": getpass.getuser(),
            "home_dir": os.path.expanduser("~"),
            "cwd": os.getcwd(),
            "is_admin": is_admin,
        }

    @mcp.tool()
    def pc_get_timezone_and_time() -> dict:
        """Xem mui gio he thong, thoi gian local va thoi gian UTC hien tai."""
        local_now = datetime.now().astimezone()
        utc_now = datetime.now(timezone.utc)
        return {
            "local_time": local_now.isoformat(timespec="seconds"),
            "utc_time": utc_now.isoformat(timespec="seconds"),
            "timezone": str(local_now.tzinfo),
            "utc_offset": local_now.strftime("%z"),
        }

    @mcp.tool()
    def pc_list_wifi_profiles() -> list[str]:
        """Liet ke danh sach ten cac mang Wi-Fi da luu tren Windows."""
        c = subprocess.run(
            ["netsh", "wlan", "show", "profiles"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=10,
        )
        profiles = []
        for line in c.stdout.splitlines():
            if "All User Profile" in line and ":" in line:
                profiles.append(line.split(":", 1)[1].strip())
        return profiles

    @mcp.tool()
    def pc_flush_dns_cache() -> str:
        """Xoa bo nho dem DNS Windows (ipconfig /flushdns)."""
        c = subprocess.run(["ipconfig", "/flushdns"], capture_output=True, text=True, timeout=10)
        return (c.stdout or c.stderr).strip()

    @mcp.tool()
    def pc_get_arp_table(limit: int = 40) -> list[str]:
        """Xem bang ARP (cac thiet bi IP/MAC trong mang LAN)."""
        c = subprocess.run(["arp", "-a"], capture_output=True, text=True, timeout=10)
        lines = [ln.strip() for ln in c.stdout.splitlines() if ln.strip()]
        return lines[: max(1, min(limit, 150))]

    @mcp.tool()
    def pc_get_routing_table(limit: int = 40) -> list[str]:
        """Xem bang dinh tuyen mang IPv4 tren Windows."""
        c = subprocess.run(["route", "print", "-4"], capture_output=True, text=True, timeout=10)
        lines = [ln.rstrip() for ln in c.stdout.splitlines() if ln.strip()]
        return lines[: max(1, min(limit, 120))]

    @mcp.tool()
    def pc_traceroute_host(host: str = "8.8.8.8", max_hops: int = 10) -> str:
        """Chay tracert toi mot domain/IP (toi da max_hops) de chan doan duong truyen mang."""
        hops = max(1, min(max_hops, 20))
        c = subprocess.run(
            ["tracert", "-d", "-h", str(hops), "-w", "1000", host],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=30,
        )
        return (c.stdout or c.stderr)[:4000]

    @mcp.tool()
    def pc_get_open_windows(limit: int = 40) -> list[dict]:
        """Liet ke tieu de cac cua so ung dung dang mo tren Desktop Windows."""
        data = _run_ps_json(
            "Get-Process | Where-Object { $_.MainWindowTitle -ne '' } | "
            "Select-Object Id, ProcessName, MainWindowTitle | ConvertTo-Json -Compress"
        )
        items = data if isinstance(data, list) else ([data] if data else [])
        return items[: max(1, min(limit, 100))]

    @mcp.tool()
    def pc_find_process_by_name(name: str, limit: int = 25) -> list[dict]:
        """Tim tat ca tien trinh dang chay khop theo ten kem PID, RAM va trang thai."""
        needle = name.strip().lower()
        found = []
        for p in psutil.process_iter(["pid", "name", "status", "memory_info"]):
            try:
                info = p.info
                pname = info.get("name") or ""
                if needle in pname.lower():
                    mem_mb = round((info["memory_info"].rss if info["memory_info"] else 0) / (1024**2), 1)
                    found.append({
                        "pid": info["pid"],
                        "name": pname,
                        "status": info.get("status", ""),
                        "memory_mb": mem_mb,
                    })
                    if len(found) >= max(1, min(limit, 100)):
                        break
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
        return found

    @mcp.tool()
    def pc_get_cpu_per_core() -> dict:
        """Xem phan tram tai CPU chi tiet tren tung nhan (core)."""
        per_core = psutil.cpu_percent(interval=0.5, percpu=True)
        return {
            "core_count": len(per_core),
            "avg_percent": round(sum(per_core) / len(per_core), 1) if per_core else 0.0,
            "per_core_percent": per_core,
        }

    @mcp.tool()
    def pc_get_swap_memory() -> dict:
        """Xem thong tin bo nho ao (Swap / Pagefile) tren Windows."""
        try:
            sw = psutil.swap_memory()
            return {
                "total_gb": round(sw.total / (1024**3), 2),
                "used_gb": round(sw.used / (1024**3), 2),
                "free_gb": round(sw.free / (1024**3), 2),
                "percent": sw.percent,
            }
        except Exception as exc:
            return {
                "total_gb": 0.0,
                "used_gb": 0.0,
                "free_gb": 0.0,
                "percent": 0.0,
                "note": f"Windows PDH swap counter unavailable: {exc}",
            }

    @mcp.tool()
    def pc_get_disk_io_stats() -> dict:
        """Xem thong ke doc/ghi o dia (read/write MB va so luot I/O)."""
        io = psutil.disk_io_counters()
        if not io:
            return {}
        return {
            "read_count": io.read_count,
            "write_count": io.write_count,
            "read_mb": round(io.read_bytes / (1024**2), 2),
            "write_mb": round(io.write_bytes / (1024**2), 2),
        }

    @mcp.tool()
    def pc_list_recycle_bin(limit: int = 30) -> list[dict]:
        """Liet ke cac file/thu muc hien dang nam trong Thung rac (Recycle Bin) Windows."""
        data = _run_ps_json(
            "$sh = New-Object -ComObject Shell.Application; "
            "$rb = $sh.NameSpace(0xA); "
            "$items = @($rb.Items() | Select-Object -First "
            + str(max(1, min(limit, 100)))
            + " | ForEach-Object { [PSCustomObject]@{Name=$_.Name; Path=$_.Path; Size=$_.Size} }); "
            "$items | ConvertTo-Json -Compress"
        )
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_check_path_exists(path: str) -> dict:
        """Kiem tra nhanh mot duong dan co ton tai khong va la file, thu muc hay symlink."""
        target = os.path.abspath(os.path.expanduser(path))
        return {
            "path": target,
            "exists": os.path.exists(target),
            "is_file": os.path.isfile(target),
            "is_dir": os.path.isdir(target),
            "is_symlink": os.path.islink(target),
        }
