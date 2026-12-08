import json
import locale
import os
import platform
import shutil
import socket
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import psutil


def _ps(cmd: str, timeout: int = 18) -> dict[str, Any]:
    try:
        p = subprocess.run(["powershell", "-NoProfile", "-Command", cmd], capture_output=True, text=True, timeout=timeout, encoding="utf-8", errors="replace")
        return {"code": p.returncode, "out": p.stdout.strip(), "err": p.stderr.strip()}
    except Exception as e:
        return {"code": -1, "out": "", "err": str(e)}


def _psj(cmd: str, timeout: int = 18) -> Any:
    r = _ps(f"({cmd}) | ConvertTo-Json -Depth 3 -Compress", timeout=timeout)
    if r["code"] != 0 or not r["out"]:
        return {"error": r["err"] or "empty"}
    try:
        return json.loads(r["out"])
    except Exception:
        return {"raw": r["out"][:3000]}


def register_ultra_win_diag_tools(mcp):
    @mcp.tool()
    def pc_diag3_cpu_percent_per_core() -> dict[str, Any]:
        """Do % su dung CPU chi tiet cho tung nhan logic."""
        vals = psutil.cpu_percent(interval=0.2, percpu=True)
        return {"cores": len(vals), "avg_percent": round(sum(vals) / max(1, len(vals)), 1), "per_core": vals}

    @mcp.tool()
    def pc_diag3_memory_gb_summary() -> dict[str, float]:
        """Tom tat nhanh RAM va Swap theo GB."""
        vm = psutil.virtual_memory()
        gb = 1024 ** 3
        try:
            swap_used_gb = round(psutil.swap_memory().used / gb, 2)
        except Exception:
            swap_used_gb = 0.0
        return {"ram_total_gb": round(vm.total / gb, 2), "ram_used_gb": round(vm.used / gb, 2), "ram_free_gb": round(vm.available / gb, 2), "ram_pct": vm.percent, "swap_used_gb": swap_used_gb}

    @mcp.tool()
    def pc_diag3_top_cpu_processes(limit: int = 12) -> list[dict[str, Any]]:
        """Liet ke top tien trinh chiem CPU nhat."""
        for p in psutil.process_iter(["pid"]):
            try:
                p.cpu_percent(interval=None)
            except Exception:
                pass
        time.sleep(0.15)
        rows = []
        for p in psutil.process_iter(["pid", "name", "cpu_percent"]):
            try:
                rows.append({"pid": p.info["pid"], "name": p.info["name"], "cpu_pct": p.info["cpu_percent"] or 0.0})
            except Exception:
                pass
        rows.sort(key=lambda x: x["cpu_pct"], reverse=True)
        return rows[: max(1, min(limit, 40))]

    @mcp.tool()
    def pc_diag3_top_ram_processes(limit: int = 12) -> list[dict[str, Any]]:
        """Liet ke top tien trinh chiem RAM (MB) lon nhat."""
        rows = []
        for p in psutil.process_iter(["pid", "name", "memory_info"]):
            try:
                mi = p.info.get("memory_info")
                if mi:
                    rows.append({"pid": p.info["pid"], "name": p.info["name"], "rss_mb": round(mi.rss / (1024 * 1024), 1)})
            except Exception:
                pass
        rows.sort(key=lambda x: x["rss_mb"], reverse=True)
        return rows[: max(1, min(limit, 40))]

    @mcp.tool()
    def pc_diag3_process_memory_maps_count(pid: int) -> dict[str, Any]:
        """Xem thong tin bo nho RSS/VMS va so threads cua 1 PID."""
        try:
            p = psutil.Process(pid)
            mi = p.memory_info()
            return {"pid": pid, "name": p.name(), "rss_mb": round(mi.rss / (1024 ** 2), 2), "vms_mb": round(mi.vms / (1024 ** 2), 2), "threads": p.num_threads()}
        except Exception as e:
            return {"error": str(e)}

    @mcp.tool()
    def pc_diag3_process_parent_chain(pid: int) -> list[dict[str, Any]]:
        """Truy vet chuoi tien trinh cha (parent chain) cua 1 PID."""
        chain = []
        try:
            cur = psutil.Process(pid)
            while cur and len(chain) < 12:
                chain.append({"pid": cur.pid, "name": cur.name()})
                cur = cur.parent()
        except Exception:
            pass
        return chain

    @mcp.tool()
    def pc_diag3_process_cmdline_and_cwd(pid: int) -> dict[str, Any]:
        """Xem dong lenh khoi chay (cmdline), thu muc lam viec (cwd) va exe cua 1 PID."""
        try:
            p = psutil.Process(pid)
            return {"pid": pid, "name": p.name(), "exe": p.exe(), "cwd": p.cwd(), "cmdline": p.cmdline()[:20]}
        except Exception as e:
            return {"error": str(e)}

    @mcp.tool()
    def pc_diag3_process_count_by_name(top_n: int = 15) -> list[dict[str, Any]]:
        """Thong ke cac ung dung dang chay nhieu tien trinh con nhat (VD: chrome, node, python)."""
        counts: dict[str, int] = {}
        for p in psutil.process_iter(["name"]):
            n = p.info.get("name") or "unknown"
            counts[n] = counts.get(n, 0) + 1
        return [{"name": k, "instances": v} for k, v in sorted(counts.items(), key=lambda x: x[1], reverse=True)[:top_n]]

    @mcp.tool()
    def pc_diag3_find_zombie_or_high_ram_procs(min_mb: float = 300.0) -> list[dict[str, Any]]:
        """Tim tat ca tien trinh dang chiem tren min_mb RAM."""
        out = []
        for p in psutil.process_iter(["pid", "name", "memory_info"]):
            try:
                mb = (p.info["memory_info"].rss / (1024 ** 2)) if p.info.get("memory_info") else 0
                if mb >= min_mb:
                    out.append({"pid": p.info["pid"], "name": p.info["name"], "rss_mb": round(mb, 1)})
            except Exception:
                pass
        out.sort(key=lambda x: x["rss_mb"], reverse=True)
        return out[:40]

    @mcp.tool()
    def pc_diag3_disk_usage_all_drives() -> list[dict[str, Any]]:
        """Xem nhanh dung luong con trong cua tat ca o dia dang gan."""
        out = []
        for p in psutil.disk_partitions(all=False):
            try:
                u = psutil.disk_usage(p.mountpoint)
                out.append({"mount": p.mountpoint, "fstype": p.fstype, "free_gb": round(u.free / (1024 ** 3), 2), "total_gb": round(u.total / (1024 ** 3), 2), "used_pct": u.percent})
            except Exception:
                pass
        return out

    @mcp.tool()
    def pc_diag3_net_tcp_state_counts() -> dict[str, int]:
        """Dem so luong ket noi TCP theo tung trang thai (LISTEN, ESTABLISHED, TIME_WAIT...)."""
        c: dict[str, int] = {}
        for conn in psutil.net_connections(kind="tcp"):
            c[conn.status] = c.get(conn.status, 0) + 1
        return c

    @mcp.tool()
    def pc_diag3_net_listening_summary() -> dict[str, Any]:
        """Phan loai nhanh cong TCP dang LISTEN: localhost (127.0.0.1/::1) so voi public (0.0.0.0/::)."""
        local_ports, pub_ports = set(), set()
        for c in psutil.net_connections(kind="tcp"):
            if c.status == "LISTEN" and c.laddr:
                if c.laddr.ip in ("127.0.0.1", "::1"):
                    local_ports.add(c.laddr.port)
                else:
                    pub_ports.add(c.laddr.port)
        return {"localhost_count": len(local_ports), "public_count": len(pub_ports), "public_ports": sorted(pub_ports)[:40]}

    @mcp.tool()
    def pc_diag3_net_total_traffic_mb() -> dict[str, float]:
        """Tong luu luong mang (MB) da gui/nhan ke tu luc khoi dong may."""
        io = psutil.net_io_counters()
        mb = 1024 * 1024
        return {"sent_mb": round(io.bytes_sent / mb, 2), "recv_mb": round(io.bytes_recv / mb, 2), "errin": io.errin, "errout": io.errout}

    @mcp.tool()
    def pc_diag3_battery_detailed() -> dict[str, Any]:
        """Xem tinh trang pin laptop (%, cam sac, thoi gian con lai)."""
        b = psutil.sensors_battery()
        if not b:
            return {"present": False}
        return {"present": True, "percent": b.percent, "plugged_in": b.power_plugged, "secs_left": b.secsleft}

    @mcp.tool()
    def pc_diag3_locale_and_encoding() -> dict[str, Any]:
        """Xem cau hinh locale, encoding he thong va mui gio hien tai."""
        return {"preferred_encoding": locale.getpreferredencoding(False), "fs_encoding": sys.getfilesystemencoding(), "tz_name": time.tzname, "utc_now": datetime.now(timezone.utc).isoformat()}

    @mcp.tool()
    def pc_diag3_user_special_dirs() -> dict[str, str]:
        """Lay duong dan cac thu muc ca nhan Windows (Home, Desktop, Documents, Downloads, Temp)."""
        home = Path.home()
        return {
            "home": str(home), "desktop": str(home / "Desktop"), "documents": str(home / "Documents"),
            "downloads": str(home / "Downloads"), "temp": os.environ.get("TEMP", ""),
        }

    @mcp.tool()
    def pc_diag3_env_var_get(name: str) -> dict[str, Any]:
        """Doc 1 bien moi truong cu the (tu dong an neu ten chua SECRET/KEY/TOKEN/PASS)."""
        val = os.environ.get(name)
        if val is None:
            return {"name": name, "exists": False}
        if any(w in name.upper() for w in ("KEY", "SECRET", "TOKEN", "PASS")):
            return {"name": name, "exists": True, "value": "***REDACTED***"}
        return {"name": name, "exists": True, "value": val}

    @mcp.tool()
    def pc_diag3_runtime_toolchain_versions() -> dict[str, str]:
        """Kiem tra nhanh phien ban python, node, npm, git, go, docker, code."""
        tools = [("python", [sys.executable, "--version"]), ("node", ["node", "--version"]), ("npm", ["npm", "--version"]), ("git", ["git", "--version"]), ("go", ["go", "version"]), ("docker", ["docker", "--version"])]
        out = {}
        for name, cmd in tools:
            if name != "python" and not shutil.which(cmd[0]):
                out[name] = "NOT_INSTALLED"
                continue
            try:
                p = subprocess.run(cmd, capture_output=True, text=True, timeout=6)
                out[name] = (p.stdout or p.stderr).strip().splitlines()[0]
            except Exception as e:
                out[name] = f"ERR: {e}"
        return out

    @mcp.tool()
    def pc_diag3_dns_resolve_local(hostname: str) -> dict[str, Any]:
        """Phan giai DNS IPv4/IPv6 cho 1 ten mien tu may cuc bo."""
        try:
            infos = socket.getaddrinfo(hostname, None)
            ips = sorted(set(i[4][0] for i in infos))
            return {"hostname": hostname, "ips": ips}
        except Exception as e:
            return {"hostname": hostname, "error": str(e)}

    @mcp.tool()
    def pc_diag3_tcp_port_probe(host: str, port: int, timeout_s: float = 1.5) -> dict[str, Any]:
        """Kiem tra 1 cong TCP co ket noi duoc khong kem do tre ms."""
        t0 = time.perf_counter()
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(timeout_s)
        rc = s.connect_ex((host, int(port)))
        s.close()
        return {"host": host, "port": port, "open": rc == 0, "latency_ms": round((time.perf_counter() - t0) * 1000, 2)}

    @mcp.tool()
    def pc_diag3_win_proxy_settings() -> Any:
        """Kiem tra cau hinh Proxy Internet trong Windows Registry (HKCU)."""
        return _psj("Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings' | Select-Object ProxyEnable,ProxyServer,ProxyOverride")

    @mcp.tool()
    def pc_diag3_win_timezone_info() -> Any:
        """Xem thong tin mui gio Windows (Get-TimeZone)."""
        return _psj("Get-TimeZone | Select-Object Id,DisplayName,BaseUtcOffset")

    @mcp.tool()
    def pc_diag3_win_culture_info() -> Any:
        """Xem thong tin ngon ngu/dinh dang he thong Windows (Get-Culture)."""
        return _psj("Get-Culture | Select-Object Name,DisplayName,LCID")

    @mcp.tool()
    def pc_diag3_win_bios_summary() -> Any:
        """Xem phien ban BIOS va ngay phat hanh."""
        return _psj("Get-CimInstance Win32_BIOS | Select-Object Manufacturer,SMBIOSBIOSVersion,ReleaseDate")

    @mcp.tool()
    def pc_diag3_win_cpu_model_info() -> Any:
        """Xem ten model CPU, xung nhip toi da va kien truc."""
        return _psj("Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed")

    @mcp.tool()
    def pc_diag3_win_ram_sticks_info() -> Any:
        """Xem chi tiet cac thanh RAM vat ly (dung luong, toc do MHz, hang)."""
        return _psj("Get-CimInstance Win32_PhysicalMemory | Select-Object Manufacturer,Capacity,Speed,DeviceLocator")

    @mcp.tool()
    def pc_diag3_win_sound_devices() -> Any:
        """Liet ke thiet bi am thanh tren Windows."""
        return _psj("Get-CimInstance Win32_SoundDevice | Select-Object Name,Manufacturer,Status")

    @mcp.tool()
    def pc_diag3_win_monitors_info() -> Any:
        """Liet ke man hinh dang ket noi (Win32_DesktopMonitor)."""
        return _psj("Get-CimInstance Win32_DesktopMonitor | Select-Object Name,ScreenWidth,ScreenHeight,Status")

    @mcp.tool()
    def pc_diag3_win_usb_controllers() -> Any:
        """Liet ke bo dieu khien USB tren Windows."""
        return _psj("Get-CimInstance Win32_USBController | Select-Object Name,Manufacturer,Status")

    @mcp.tool()
    def pc_diag3_win_startup_commands() -> Any:
        """Liet ke lenh tu dong khoi dong (Win32_StartupCommand)."""
        return _psj("Get-CimInstance Win32_StartupCommand | Select-Object -First 30 Name,Command,Location")

    @mcp.tool()
    def pc_diag3_win_environment_user_vars() -> Any:
        """Liet ke ten cac bien moi truong cap User trong Registry."""
        return _psj("[Environment]::GetEnvironmentVariables('User').Keys")

    @mcp.tool()
    def pc_diag3_win_environment_machine_vars() -> Any:
        """Liet ke ten cac bien moi truong cap Machine (System)."""
        return _psj("[Environment]::GetEnvironmentVariables('Machine').Keys")

    @mcp.tool()
    def pc_diag3_win_firewall_profiles_status() -> Any:
        """Xem nhanh trang thai 3 profile Windows Firewall (Domain, Private, Public)."""
        return _psj("Get-NetFirewallProfile | Select-Object Name,Enabled,DefaultInboundAction,DefaultOutboundAction")

    @mcp.tool()
    def pc_diag3_win_defender_quick_status() -> Any:
        """Xem trang thai Antivirus, RealTimeProtection va ngay cap nhat chu ky Defender."""
        return _psj("Get-MpComputerStatus | Select-Object AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignatureLastUpdated,QuickScanEndTime")

    @mcp.tool()
    def pc_diag3_win_uac_registry_check() -> Any:
        """Kiem tra trang thai User Account Control (EnableLUA, ConsentPromptBehaviorAdmin)."""
        return _psj("Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' | Select-Object EnableLUA,ConsentPromptBehaviorAdmin,PromptOnSecureDesktop")

    @mcp.tool()
    def pc_diag3_win_rdp_status_check() -> Any:
        """Kiem tra trang thai Remote Desktop (fDenyTSConnections)."""
        return _psj("Get-ItemProperty 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server' | Select-Object fDenyTSConnections")

    @mcp.tool()
    def pc_diag3_win_smb_server_config() -> Any:
        """Kiem tra cau hinh SMBv1 va SMBv2 tren Windows."""
        return _psj("Get-SmbServerConfiguration | Select-Object EnableSMB1Protocol,EnableSMB2Protocol,EncryptData")

    @mcp.tool()
    def pc_diag3_win_dns_cache_sample(limit: int = 20) -> Any:
        """Xem mau cac ban ghi trong DNS Client Cache cuc bo."""
        return _psj(f"Get-DnsClientCache | Select-Object -First {max(1, min(limit, 50))} Entry,Data,TimeToLive")

    @mcp.tool()
    def pc_diag3_win_net_neighbor_arp(limit: int = 25) -> Any:
        """Xem bang lang gieng mang (ARP / NetNeighbor) IPv4."""
        return _psj(f"Get-NetNeighbor -AddressFamily IPv4 | Where-Object {{$_.State -ne 'Unreachable'}} | Select-Object -First {max(1, min(limit, 50))} IPAddress,LinkLayerAddress,State,InterfaceAlias")

    @mcp.tool()
    def pc_diag3_win_installed_apps_count() -> Any:
        """Dem so phan mem cai dat trong Registry Uninstall (64-bit & 32-bit)."""
        return _psj("@(Get-ItemProperty 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Wow6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object {$_.DisplayName}).Count")

    @mcp.tool()
    def pc_diag3_win_cert_store_personal_count() -> Any:
        """Dem so chung chi trong kho chung chi ca nhan (Cert:\\CurrentUser\\My)."""
        return _psj("@(Get-ChildItem Cert:\\CurrentUser\\My -ErrorAction SilentlyContinue).Count")

    @mcp.tool()
    def pc_diag3_win_installed_fonts_count() -> dict[str, int]:
        """Dem so file font chu da cai trong C:\\Windows\\Fonts."""
        fdir = Path("C:/Windows/Fonts")
        cnt = sum(1 for _ in fdir.iterdir()) if fdir.exists() else 0
        return {"windows_fonts_files": cnt}

    @mcp.tool()
    def pc_diag3_win_powershell_version() -> Any:
        """Xem phien ban PowerShell hien tai ($PSVersionTable)."""
        return _psj("$PSVersionTable | Select-Object PSVersion,PSEdition,OS")

    @mcp.tool()
    def pc_diag3_win_execution_policy() -> dict[str, Any]:
        """Xem chinh sach chay script PowerShell (Get-ExecutionPolicy -List)."""
        return _ps("Get-ExecutionPolicy -List | Format-Table -AutoSize")

    @mcp.tool()
    def pc_diag3_win_event_warnings_system(limit: int = 12) -> Any:
        """Doc cac canh bao (Warning) gan nhat trong System Event Log."""
        return _psj(f"Get-WinEvent -FilterHashtable @{{LogName='System';Level=3}} -MaxEvents {max(1, min(limit, 30))} | Select-Object TimeCreated,Id,ProviderName,Message")

    @mcp.tool()
    def pc_diag3_win_disk_partitions_ps() -> Any:
        """Xem danh sach phan vung o dia qua Get-Partition."""
        return _psj("Get-Partition | Select-Object DiskNumber,PartitionNumber,DriveLetter,Size,Type")

    @mcp.tool()
    def pc_diag3_win_services_running_count() -> Any:
        """Dem so Windows Service dang Running va Stopped."""
        return _psj("Get-Service | Group-Object Status | Select-Object Name,Count")

    @mcp.tool()
    def pc_diag3_win_scheduled_tasks_count() -> Any:
        """Thong ke so luong Scheduled Tasks theo trang thai."""
        return _psj("Get-ScheduledTask | Group-Object State | Select-Object Name,Count")

    @mcp.tool()
    def pc_diag3_win_temp_cleanup_estimate() -> dict[str, Any]:
        """Uoc tinh dung luong thu muc TEMP nguoi dung co the don dep."""
        tdir = Path(os.environ.get("TEMP", ""))
        files, total = 0, 0
        if tdir.is_dir():
            for cur, _, fns in os.walk(tdir):
                for f in fns:
                    files += 1
                    try:
                        total += os.path.getsize(os.path.join(cur, f))
                    except Exception:
                        pass
        return {"temp_dir": str(tdir), "files": files, "size_mb": round(total / (1024 * 1024), 2)}

    @mcp.tool()
    def pc_diag3_full_triage_snapshot() -> dict[str, Any]:
        """Tao ban chup chan doan nhanh toan may trong 1 lan goi (CPU, RAM, Disk C, Processes, Ports)."""
        vm = psutil.virtual_memory()
        c_free = round(psutil.disk_usage("C:\\").free / (1024 ** 3), 2) if os.path.exists("C:\\") else None
        return {
            "hostname": socket.gethostname(),
            "platform": platform.platform(),
            "cpu_pct": psutil.cpu_percent(interval=0.2),
            "ram_pct": vm.percent,
            "ram_available_gb": round(vm.available / (1024 ** 3), 2),
            "c_drive_free_gb": c_free,
            "process_count": len(psutil.pids()),
            "uptime_hours": round((time.time() - psutil.boot_time()) / 3600, 2),
        }
