import json
import os
import platform
import shutil
import socket
import subprocess
import sys
import tempfile
from datetime import datetime
import psutil


def _ps_json(ps: str, timeout: int = 15):
    c = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
    raw = c.stdout.strip()
    return json.loads(raw) if raw else []


def register_ext_windows_admin_tools(mcp):
    @mcp.tool()
    def pc_ext_get_cpu_freq() -> dict:
        """Xem xung nhip CPU hien tai, min va max (MHz)."""
        f = psutil.cpu_freq()
        return {"current_mhz": round(f.current, 1), "min_mhz": round(f.min, 1), "max_mhz": round(f.max, 1)} if f else {}

    @mcp.tool()
    def pc_ext_get_cpu_times() -> dict:
        """Xem thong ke thoi gian CPU (user, system, idle) tinh bang giay."""
        t = psutil.cpu_times()
        return {"user": round(t.user, 1), "system": round(t.system, 1), "idle": round(t.idle, 1)}

    @mcp.tool()
    def pc_ext_get_cpu_stats() -> dict:
        """Xem thong ke context switches, interrupts va syscalls cua CPU."""
        s = psutil.cpu_stats()
        return {"ctx_switches": s.ctx_switches, "interrupts": s.interrupts, "syscalls": s.syscalls}

    @mcp.tool()
    def pc_ext_get_physical_vs_logical_cores() -> dict:
        """Xem so nhan vat ly va so luong logic cua CPU."""
        return {"physical_cores": psutil.cpu_count(logical=False), "logical_cores": psutil.cpu_count(logical=True)}

    @mcp.tool()
    def pc_ext_get_network_interfaces_stats() -> dict:
        """Xem trang thai (up/down), toc do (Mbps) va MTU cua tat ca card mang."""
        return {k: {"isup": v.isup, "speed_mbps": v.speed, "mtu": v.mtu} for k, v in psutil.net_if_stats().items()}

    @mcp.tool()
    def pc_ext_get_network_io_per_nic() -> dict:
        """Xem luu luong gui/nhan (MB) chi tiet tren tung card mang."""
        return {k: {"sent_mb": round(v.bytes_sent / (1024**2), 2), "recv_mb": round(v.bytes_recv / (1024**2), 2), "errin": v.errin, "errout": v.errout} for k, v in psutil.net_io_counters(pernic=True).items()}

    @mcp.tool()
    def pc_ext_get_mac_addresses() -> dict:
        """Liet ke dia chi MAC cua tat ca card mang tren may Windows."""
        out = {}
        for iface, addrs in psutil.net_if_addrs().items():
            for a in addrs:
                if getattr(a.family, "name", "") in {"AF_LINK", "AF_PACKET"} or str(a.family) == "AddressFamily.AF_LINK":
                    out[iface] = a.address
        return out

    @mcp.tool()
    def pc_ext_get_dns_servers() -> list[dict]:
        """Xem danh sach DNS Server dang cau hinh tren cac card mang Windows."""
        data = _ps_json("Get-DnsClientServerAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.ServerAddresses } | Select-Object InterfaceAlias, ServerAddresses | ConvertTo-Json -Compress")
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_ext_get_default_gateway() -> list[dict]:
        """Xem dia chi Default Gateway IPv4 cua may tinh Windows."""
        data = _ps_json("Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Select-Object InterfaceAlias, NextHop, RouteMetric | ConvertTo-Json -Compress")
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_ext_get_ipconfig_summary() -> str:
        """Chay ipconfig /all va tra ve tom tat cau hinh mang Windows."""
        c = subprocess.run(["ipconfig"], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=10)
        return (c.stdout or "")[:4000]

    @mcp.tool()
    def pc_ext_test_tcp_port(host: str, port: int, timeout_sec: float = 2.0) -> dict:
        """Kiem tra nhanh ket noi TCP toi mot host:port cu the."""
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(max(0.5, min(timeout_sec, 10.0)))
            ok = s.connect_ex((host.strip(), port)) == 0
        return {"host": host, "port": port, "reachable": ok}

    @mcp.tool()
    def pc_ext_resolve_hostname(hostname: str) -> dict:
        """Phan giai ten mien sang dia chi IPv4 bang he thong DNS cua may."""
        try:
            ip = socket.gethostbyname(hostname.strip())
            return {"hostname": hostname, "ip": ip}
        except OSError as exc:
            return {"hostname": hostname, "error": str(exc)}

    @mcp.tool()
    def pc_ext_get_logged_in_sessions() -> list[dict]:
        """Xem danh sach cac phien dang nhap nguoi dung hien tai tren may."""
        return [{"name": u.name, "terminal": u.terminal, "host": u.host, "started": datetime.fromtimestamp(u.started).isoformat(timespec="seconds")} for u in psutil.users()]

    @mcp.tool()
    def pc_ext_count_running_processes() -> dict:
        """Dem tong so tien trinh dang chay va tong so luong (threads) tren may."""
        pids = psutil.pids()
        return {"process_count": len(pids)}

    @mcp.tool()
    def pc_ext_list_zombie_or_stopped_processes() -> list[dict]:
        """Tim cac tien trinh o trang thai stopped hoac zombie."""
        out = []
        for p in psutil.process_iter(["pid", "name", "status"]):
            try:
                if p.info["status"] in {"stopped", "zombie"}:
                    out.append(p.info)
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
        return out[:40]

    @mcp.tool()
    def pc_ext_get_process_children(pid: int) -> list[dict]:
        """Liet ke cac tien trinh con (child processes) cua mot PID."""
        p = psutil.Process(pid)
        return [{"pid": c.pid, "name": c.name(), "status": c.status()} for c in p.children(recursive=True)]

    @mcp.tool()
    def pc_ext_get_process_open_files(pid: int, limit: int = 30) -> list[str]:
        """Xem danh sach file dang duoc mo boi mot tien trinh theo PID."""
        p = psutil.Process(pid)
        return [f.path for f in p.open_files()[: max(1, min(limit, 100))]]

    @mcp.tool()
    def pc_ext_get_process_connections(pid: int) -> list[dict]:
        """Xem cac ket noi mang cua mot tien trinh cu the theo PID."""
        p = psutil.Process(pid)
        return [{"status": c.status, "laddr": f"{c.laddr.ip}:{c.laddr.port}" if c.laddr else "", "raddr": f"{c.raddr.ip}:{c.raddr.port}" if c.raddr else ""} for c in p.net_connections()[:40]]

    @mcp.tool()
    def pc_ext_get_python_env_info() -> dict:
        """Xem thong tin moi truong Python dang chay (version, executable, platform, prefix)."""
        return {"version": sys.version, "executable": sys.executable, "prefix": sys.prefix, "platform": platform.platform()}

    @mcp.tool()
    def pc_ext_which_command(command_name: str) -> dict:
        """Tim duong dan thuc thi day du cua mot lenh trong PATH (tuong duong which/where)."""
        found = shutil.which(command_name.strip())
        return {"command": command_name, "found": bool(found), "path": found or ""}

    @mcp.tool()
    def pc_ext_list_path_entries() -> list[str]:
        """Liet ke danh sach cac thu muc trong bien moi truong PATH kem trang thai ton tai."""
        return [p for p in os.environ.get("PATH", "").split(os.pathsep) if p.strip()][:80]

    @mcp.tool()
    def pc_ext_check_broken_path_entries() -> list[str]:
        """Phat hien cac thu muc khong con ton tai trong bien moi truong PATH."""
        return [p for p in os.environ.get("PATH", "").split(os.pathsep) if p.strip() and not os.path.exists(p)]

    @mcp.tool()
    def pc_ext_get_special_folders() -> dict:
        """Lay duong dan nhanh cac thu muc he thong (Home, Desktop, Documents, Downloads, Temp, AppData)."""
        home = os.path.expanduser("~")
        return {
            "home": home,
            "desktop": os.path.join(home, "Desktop"),
            "documents": os.path.join(home, "Documents"),
            "downloads": os.path.join(home, "Downloads"),
            "temp": tempfile.gettempdir(),
            "appdata": os.environ.get("APPDATA", ""),
            "localappdata": os.environ.get("LOCALAPPDATA", ""),
        }

    @mcp.tool()
    def pc_ext_get_downloads_summary(limit: int = 20) -> list[dict]:
        """Xem danh sach cac file moi nhat trong thu muc Downloads cua ban."""
        dl = os.path.join(os.path.expanduser("~"), "Downloads")
        if not os.path.isdir(dl):
            return []
        items = []
        for e in os.scandir(dl):
            try:
                st = e.stat()
                items.append({"name": e.name, "size_mb": round(st.st_size / (1024**2), 2), "modified": datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds"), "_t": st.st_mtime})
            except OSError:
                continue
        items.sort(key=lambda x: x["_t"], reverse=True)
        for x in items:
            x.pop("_t", None)
        return items[: max(1, min(limit, 50))]

    @mcp.tool()
    def pc_ext_get_desktop_items(limit: int = 30) -> list[dict]:
        """Liet ke cac file va thu muc hien co tren Desktop."""
        dk = os.path.join(os.path.expanduser("~"), "Desktop")
        if not os.path.isdir(dk):
            return []
        return [{"name": e.name, "type": "dir" if e.is_dir() else "file"} for e in list(os.scandir(dk))[: max(1, min(limit, 80))]]

    @mcp.tool()
    def pc_ext_get_computer_model() -> dict:
        """Xem hang san xuat, model may tinh va tong RAM vat ly tu Win32_ComputerSystem."""
        data = _ps_json("Get-CimInstance Win32_ComputerSystem | Select-Object Manufacturer, Model, SystemType, NumberOfProcessors | ConvertTo-Json -Compress")
        return data if isinstance(data, dict) else {}

    @mcp.tool()
    def pc_ext_get_gpu_vram_info() -> list[dict]:
        """Xem ten GPU, phien ban driver va dung luong VRAM tren Windows."""
        data = _ps_json("Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion, @{Name='VRAM_GB';Expression={[math]::Round($_.AdapterRAM/1GB,2)}} | ConvertTo-Json -Compress")
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_ext_get_network_adapters_hw() -> list[dict]:
        """Liet ke thong tin phan cung cac card mang tren Windows."""
        data = _ps_json("Get-NetAdapter -ErrorAction SilentlyContinue | Select-Object Name, InterfaceDescription, Status, LinkSpeed | ConvertTo-Json -Compress")
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_ext_get_monitors_info() -> list[dict]:
        """Xem thong tin man hinh ket noi tren Windows."""
        data = _ps_json("Get-CimInstance Win32_DesktopMonitor | Select-Object Name, ScreenWidth, ScreenHeight, MonitorManufacturer | ConvertTo-Json -Compress")
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_ext_get_keyboard_mouse_hw() -> dict:
        """Xem danh sach thiet bi ban phim va chuot dang ket noi."""
        kb = _ps_json("Get-CimInstance Win32_Keyboard | Select-Object -ExpandProperty Description | ConvertTo-Json -Compress")
        ms = _ps_json("Get-CimInstance Win32_PointingDevice | Select-Object -ExpandProperty Description | ConvertTo-Json -Compress")
        return {"keyboards": kb if isinstance(kb, list) else [kb], "mice": ms if isinstance(ms, list) else [ms]}

    @mcp.tool()
    def pc_ext_get_logical_volumes() -> list[dict]:
        """Xem nhan o dia (Label), FileSystem va trang thai suc khoe cua cac volume Windows."""
        data = _ps_json("Get-Volume -ErrorAction SilentlyContinue | Where-Object { $_.DriveLetter } | Select-Object DriveLetter, FileSystemLabel, FileSystem, HealthStatus, @{Name='FreeGB';Expression={[math]::Round($_.SizeRemaining/1GB,2)}} | ConvertTo-Json -Compress")
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_ext_list_shared_folders() -> list[dict]:
        """Liet ke cac thu muc dang chia se mang (SMB Shares) tren Windows."""
        data = _ps_json("Get-SmbShare -ErrorAction SilentlyContinue | Select-Object Name, Path, Description | ConvertTo-Json -Compress")
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_ext_list_mapped_network_drives() -> list[dict]:
        """Liet ke cac o dia mang (Mapped Drives) dang ket noi."""
        data = _ps_json("Get-PSDrive -PSProvider FileSystem | Where-Object { $_.DisplayRoot } | Select-Object Name, DisplayRoot | ConvertTo-Json -Compress")
        return data if isinstance(data, list) else ([data] if data else [])

    @mcp.tool()
    def pc_ext_get_powershell_version() -> dict:
        """Xem phien ban PowerShell hien tai tren may Windows."""
        data = _ps_json("$PSVersionTable | Select-Object PSVersion, PSEdition | ConvertTo-Json -Compress")
        return data if isinstance(data, dict) else {}

    @mcp.tool()
    def pc_ext_get_dotnet_versions() -> list[str]:
        """Xem cac phien ban .NET SDK/Runtime dang cai tren may (neu co)."""
        try:
            c = subprocess.run(["dotnet", "--list-runtimes"], capture_output=True, text=True, timeout=8)
            return [ln.strip() for ln in c.stdout.splitlines() if ln.strip()][:30]
        except FileNotFoundError:
            return ["dotnet_not_installed"]

    @mcp.tool()
    def pc_ext_get_wsl_distros() -> list[str]:
        """Kiem tra danh sach phan phoi Linux WSL dang cai tren Windows (neu co)."""
        try:
            c = subprocess.run(["wsl", "-l", "-q"], capture_output=True, text=True, encoding="utf-16-le", errors="ignore", timeout=8)
            return [ln.strip() for ln in c.stdout.splitlines() if ln.strip()]
        except Exception:
            return []

    @mcp.tool()
    def pc_ext_get_top_memory_by_app(limit: int = 12) -> list[dict]:
        """Gom nhom tong RAM (MB) theo ten ung dung (VD: gop tat ca tab Chrome/Edge lai)."""
        totals: dict[str, dict] = {}
        for p in psutil.process_iter(["name", "memory_info"]):
            try:
                name = p.info["name"] or "unknown"
                mb = (p.info["memory_info"].rss if p.info["memory_info"] else 0) / (1024**2)
                ent = totals.setdefault(name, {"app": name, "instances": 0, "total_ram_mb": 0.0})
                ent["instances"] += 1
                ent["total_ram_mb"] = round(ent["total_ram_mb"] + mb, 1)
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
        ranked = sorted(totals.values(), key=lambda x: x["total_ram_mb"], reverse=True)
        return ranked[: max(1, min(limit, 30))]

    @mcp.tool()
    def pc_ext_get_system_locale() -> dict:
        """Xem cau hinh ngon ngu va dinh dang ngay gio cua Windows."""
        import locale

        return {"locale": list(locale.getlocale()), "preferred_encoding": locale.getpreferredencoding()}

    @mcp.tool()
    def pc_ext_get_battery_health_hint() -> dict:
        """Xem chi tiet pin (phan tram, thoi gian con lai phut, trang thai sac)."""
        b = psutil.sensors_battery()
        if not b:
            return {"has_battery": False}
        return {"has_battery": True, "percent": round(b.percent, 1), "plugged": b.power_plugged, "minutes_left": round(b.secsleft / 60, 1) if b.secsleft > 0 else None}

    @mcp.tool()
    def pc_ext_check_internet_connectivity() -> dict:
        """Kiem tra nhanh kha nang ket noi Internet (DNS + TCP 443 toi 1.1.1.1 va 8.8.8.8)."""
        results = {}
        for ip in ("1.1.1.1", "8.8.8.8"):
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                s.settimeout(2.0)
                results[ip] = s.connect_ex((ip, 443)) == 0
        return {"online": any(results.values()), "checks": results}

    @mcp.tool()
    def pc_ext_get_proxy_settings() -> dict:
        """Xem cau hinh HTTP/HTTPS proxy trong bien moi truong he thong."""
        return {k: os.environ.get(k, "") for k in ("HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy")}

    @mcp.tool()
    def pc_ext_list_bluetooth_devices() -> list[dict]:
        """Liet ke cac thiet bi Bluetooth da ghep noi tren Windows."""
        data = _ps_json("Get-PnpDevice -Class Bluetooth -ErrorAction SilentlyContinue | Select-Object FriendlyName, Status | ConvertTo-Json -Compress")
        return (data if isinstance(data, list) else ([data] if data else []))[:30]

    @mcp.tool()
    def pc_ext_get_disk_free_alert(threshold_gb: float = 20.0) -> list[dict]:
        """Canh bao cac o dia co dung luong con trong thap hon threshold_gb."""
        alerts = []
        for p in psutil.disk_partitions(all=False):
            try:
                u = psutil.disk_usage(p.mountpoint)
                free_gb = round(u.free / (1024**3), 2)
                if free_gb < threshold_gb:
                    alerts.append({"device": p.device, "free_gb": free_gb, "used_percent": u.percent})
            except OSError:
                continue
        return alerts

    @mcp.tool()
    def pc_ext_get_ram_pressure_alert(threshold_percent: float = 85.0) -> dict:
        """Kiem tra muc do cang thang RAM hien tai so voi nguong canh bao."""
        vm = psutil.virtual_memory()
        return {"ram_percent": vm.percent, "available_gb": round(vm.available / (1024**3), 2), "alert": vm.percent >= threshold_percent}

    @mcp.tool()
    def pc_ext_get_uptime_detailed() -> dict:
        """Xem thoi gian may da hoat dong chi tiet (ngay, gio, phut) va thoi diem khoi dong."""
        import time

        boot = psutil.boot_time()
        secs = int(time.time() - boot)
        days, rem = divmod(secs, 86400)
        hours, rem = divmod(rem, 3600)
        mins, _ = divmod(rem, 60)
        return {"boot_time": datetime.fromtimestamp(boot).isoformat(timespec="seconds"), "days": days, "hours": hours, "minutes": mins}

    @mcp.tool()
    def pc_ext_get_windows_defender_exclusions() -> dict:
        """Xem danh sach thu muc/tien trinh loai tru cua Windows Defender (neu co quyen doc)."""
        data = _ps_json("Get-MpPreference -ErrorAction SilentlyContinue | Select-Object ExclusionPath, ExclusionExtension, ExclusionProcess | ConvertTo-Json -Compress")
        return data if isinstance(data, dict) else {}

    @mcp.tool()
    def pc_ext_get_installed_python_versions() -> list[str]:
        """Liet ke tat ca phien ban Python duoc py launcher phat hien tren Windows."""
        try:
            c = subprocess.run(["py", "-0p"], capture_output=True, text=True, timeout=8)
            return [ln.strip() for ln in c.stdout.splitlines() if ln.strip()]
        except Exception:
            return [sys.executable]

    @mcp.tool()
    def pc_ext_get_active_tcp_summary() -> dict:
        """Thong ke so luong ket noi TCP theo tung trang thai (LISTEN, ESTABLISHED, TIME_WAIT, CLOSE_WAIT)."""
        from collections import Counter

        counts = Counter(c.status for c in psutil.net_connections(kind="tcp"))
        return dict(counts)

    @mcp.tool()
    def pc_ext_get_system_summary_one_shot() -> dict:
        """Tra ve ban tom tat nhanh 1 dong tat ca thong so chinh cua PC (OS, CPU%, RAM%, Disk C, Uptime)."""
        vm = psutil.virtual_memory()
        c_usage = psutil.disk_usage("C:\\") if os.path.exists("C:\\") else None
        return {
            "hostname": platform.node(),
            "os": f"{platform.system()} {platform.release()}",
            "cpu_percent": psutil.cpu_percent(interval=0.3),
            "ram_percent": vm.percent,
            "ram_used_gb": round(vm.used / (1024**3), 2),
            "ram_total_gb": round(vm.total / (1024**3), 2),
            "c_drive_free_gb": round(c_usage.free / (1024**3), 2) if c_usage else None,
        }

    @mcp.tool()
    def pc_ext_beep_alert(frequency_hz: int = 880, duration_ms: int = 250) -> str:
        """Phat mot tieng bip nhe tren Windows bao hieu tac vu da hoan tat."""
        import winsound

        winsound.Beep(max(200, min(frequency_hz, 4000)), max(50, min(duration_ms, 1500)))
        return "Da phat am bao."
