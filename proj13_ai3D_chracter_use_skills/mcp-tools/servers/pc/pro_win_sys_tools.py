import json
import os
import platform
import shutil
import socket
import subprocess
import sys
import time
from datetime import datetime, timezone
from typing import Any

import psutil


def _ps_run(cmd: str, timeout: int = 20) -> dict[str, Any]:
    try:
        p = subprocess.run(
            ["powershell", "-NoProfile", "-Command", cmd],
            capture_output=True,
            text=True,
            timeout=timeout,
            encoding="utf-8",
            errors="replace",
        )
        return {"returncode": p.returncode, "stdout": p.stdout.strip(), "stderr": p.stderr.strip()}
    except Exception as e:
        return {"returncode": -1, "stdout": "", "stderr": str(e)}


def _ps_json(cmd: str, timeout: int = 20) -> Any:
    res = _ps_run(f"({cmd}) | ConvertTo-Json -Depth 3 -Compress", timeout=timeout)
    if res["returncode"] != 0 or not res["stdout"]:
        return {"error": res["stderr"] or "empty_output"}
    try:
        return json.loads(res["stdout"])
    except Exception:
        return {"raw": res["stdout"][:4000]}


def register_pro_win_sys_tools(mcp):
    @mcp.tool()
    def pc_sys2_cpu_freq_and_times() -> dict[str, Any]:
        """Lay tan so CPU (MHz) va phan bo thoi gian user/system/idle."""
        freq = psutil.cpu_freq()
        times = psutil.cpu_times_percent(interval=0.2)
        return {
            "physical_cores": psutil.cpu_count(logical=False),
            "logical_cores": psutil.cpu_count(logical=True),
            "freq_current_mhz": round(freq.current, 1) if freq else None,
            "freq_max_mhz": round(freq.max, 1) if freq else None,
            "times_percent": times._asdict(),
        }

    @mcp.tool()
    def pc_sys2_cpu_stats_counters() -> dict[str, Any]:
        """Lay chi so context switches, interrupts va syscalls cua CPU."""
        st = psutil.cpu_stats()
        return st._asdict()

    @mcp.tool()
    def pc_sys2_memory_detailed() -> dict[str, Any]:
        """Lay thong tin RAM va Swap chi tiet theo MB va phan tram."""
        vm = psutil.virtual_memory()
        mb = 1024 * 1024
        try:
            sm = psutil.swap_memory()
            swap_total = round(sm.total / mb, 1)
            swap_used = round(sm.used / mb, 1)
            swap_pct = sm.percent
        except Exception:
            swap_total, swap_used, swap_pct = 0.0, 0.0, 0.0
        return {
            "ram_total_mb": round(vm.total / mb, 1),
            "ram_available_mb": round(vm.available / mb, 1),
            "ram_used_mb": round(vm.used / mb, 1),
            "ram_percent": vm.percent,
            "swap_total_mb": swap_total,
            "swap_used_mb": swap_used,
            "swap_percent": swap_pct,
        }

    @mcp.tool()
    def pc_sys2_disk_partitions_detail() -> list[dict[str, Any]]:
        """Liet ke chi tiet cac phan vung o dia, fstype, opts va dung luong."""
        out = []
        for p in psutil.disk_partitions(all=False):
            item: dict[str, Any] = {"device": p.device, "mountpoint": p.mountpoint, "fstype": p.fstype, "opts": p.opts}
            try:
                u = psutil.disk_usage(p.mountpoint)
                gb = 1024 ** 3
                item.update({"total_gb": round(u.total / gb, 2), "used_gb": round(u.used / gb, 2), "free_gb": round(u.free / gb, 2), "percent": u.percent})
            except Exception:
                pass
            out.append(item)
        return out

    @mcp.tool()
    def pc_sys2_disk_io_per_disk() -> dict[str, Any]:
        """Lay thong ke doc/ghi IO cho tung o dia vat ly."""
        io = psutil.disk_io_counters(perdisk=True) or {}
        return {k: v._asdict() for k, v in io.items()}

    @mcp.tool()
    def pc_sys2_net_if_addrs() -> dict[str, list[dict[str, Any]]]:
        """Liet ke dia chi IPv4, IPv6, MAC cua tat ca card mang."""
        out: dict[str, list[dict[str, Any]]] = {}
        for nic, addrs in psutil.net_if_addrs().items():
            out[nic] = [{"family": str(a.family), "address": a.address, "netmask": a.netmask} for a in addrs]
        return out

    @mcp.tool()
    def pc_sys2_net_if_stats() -> dict[str, dict[str, Any]]:
        """Lay trang thai isup, duplex, speed (Mbps), MTU cua tung card mang."""
        return {k: {"isup": v.isup, "speed_mbps": v.speed, "mtu": v.mtu} for k, v in psutil.net_if_stats().items()}

    @mcp.tool()
    def pc_sys2_net_io_per_nic() -> dict[str, dict[str, Any]]:
        """Lay thong ke bytes/packets gui nhan va loi theo tung card mang."""
        return {k: v._asdict() for k, v in (psutil.net_io_counters(pernic=True) or {}).items()}

    @mcp.tool()
    def pc_sys2_boot_time_and_uptime() -> dict[str, Any]:
        """Lay thoi diem khoi dong may va tong thoi gian hoat dong."""
        bt = psutil.boot_time()
        up = time.time() - bt
        return {
            "boot_time_utc": datetime.fromtimestamp(bt, tz=timezone.utc).isoformat(),
            "uptime_seconds": int(up),
            "uptime_hours": round(up / 3600, 2),
        }

    @mcp.tool()
    def pc_sys2_logged_in_users() -> list[dict[str, Any]]:
        """Liet ke cac phien nguoi dung dang dang nhap tren he thong."""
        return [u._asdict() for u in psutil.users()]

    @mcp.tool()
    def pc_sys2_process_count_by_status() -> dict[str, int]:
        """Dem so luong tien trinh theo trang thai (running, sleeping, stopped...)."""
        counts: dict[str, int] = {}
        for p in psutil.process_iter(["status"]):
            st = p.info.get("status") or "unknown"
            counts[st] = counts.get(st, 0) + 1
        return counts

    @mcp.tool()
    def pc_sys2_top_processes_by_threads(limit: int = 15) -> list[dict[str, Any]]:
        """Liet ke top tien trinh co so luong thread lon nhat."""
        rows = []
        for p in psutil.process_iter(["pid", "name", "num_threads"]):
            try:
                rows.append({"pid": p.info["pid"], "name": p.info["name"], "threads": p.info["num_threads"] or 0})
            except Exception:
                pass
        rows.sort(key=lambda x: x["threads"], reverse=True)
        return rows[: max(1, min(limit, 50))]

    @mcp.tool()
    def pc_sys2_top_processes_by_io(limit: int = 15) -> list[dict[str, Any]]:
        """Liet ke top tien trinh doc/ghi o dia nhieu nhat."""
        rows = []
        for p in psutil.process_iter(["pid", "name", "io_counters"]):
            try:
                io = p.info.get("io_counters")
                if io:
                    rows.append({
                        "pid": p.info["pid"],
                        "name": p.info["name"],
                        "read_mb": round(io.read_bytes / (1024 * 1024), 2),
                        "write_mb": round(io.write_bytes / (1024 * 1024), 2),
                        "total_mb": round((io.read_bytes + io.write_bytes) / (1024 * 1024), 2),
                    })
            except Exception:
                pass
        rows.sort(key=lambda x: x["total_mb"], reverse=True)
        return rows[: max(1, min(limit, 50))]

    @mcp.tool()
    def pc_sys2_process_children(pid: int) -> dict[str, Any]:
        """Xem danh sach tien trinh con cua mot PID."""
        try:
            p = psutil.Process(pid)
            children = [{"pid": c.pid, "name": c.name(), "status": c.status()} for c in p.children(recursive=True)]
            return {"pid": pid, "name": p.name(), "children_count": len(children), "children": children}
        except Exception as e:
            return {"error": str(e)}

    @mcp.tool()
    def pc_sys2_process_open_files(pid: int, limit: int = 30) -> dict[str, Any]:
        """Xem danh sach file dang duoc mo boi mot PID."""
        try:
            p = psutil.Process(pid)
            files = [f.path for f in p.open_files()[: max(1, min(limit, 100))]]
            return {"pid": pid, "name": p.name(), "open_files": files}
        except Exception as e:
            return {"error": str(e)}

    @mcp.tool()
    def pc_sys2_process_connections(pid: int) -> dict[str, Any]:
        """Xem cac ket noi mang cua mot tien trinh theo PID."""
        try:
            p = psutil.Process(pid)
            conns = [
                {
                    "laddr": f"{c.laddr.ip}:{c.laddr.port}" if c.laddr else "",
                    "raddr": f"{c.raddr.ip}:{c.raddr.port}" if c.raddr else "",
                    "status": c.status,
                }
                for c in p.net_connections()
            ]
            return {"pid": pid, "name": p.name(), "connections": conns[:50]}
        except Exception as e:
            return {"error": str(e)}

    @mcp.tool()
    def pc_sys2_find_pid_by_port(port: int) -> list[dict[str, Any]]:
        """Tim PID va ten tien trinh dang su dung mot cong TCP/UDP cu the."""
        hits = []
        for c in psutil.net_connections(kind="inet"):
            if c.laddr and c.laddr.port == port:
                name = ""
                if c.pid:
                    try:
                        name = psutil.Process(c.pid).name()
                    except Exception:
                        pass
                hits.append({"pid": c.pid, "name": name, "laddr": f"{c.laddr.ip}:{c.laddr.port}", "status": c.status})
        return hits

    @mcp.tool()
    def pc_sys2_list_udp_listeners(limit: int = 40) -> list[dict[str, Any]]:
        """Liet ke cac cong UDP dang mo tren may."""
        out = []
        for c in psutil.net_connections(kind="udp"):
            if c.laddr:
                out.append({"ip": c.laddr.ip, "port": c.laddr.port, "pid": c.pid})
                if len(out) >= max(1, min(limit, 100)):
                    break
        return out

    @mcp.tool()
    def pc_sys2_python_env_info() -> dict[str, Any]:
        """Xem thong tin moi truong Python dang chay (version, executable, prefix, platform)."""
        return {
            "python_version": sys.version,
            "executable": sys.executable,
            "prefix": sys.prefix,
            "platform": platform.platform(),
            "machine": platform.machine(),
            "processor": platform.processor(),
        }

    @mcp.tool()
    def pc_sys2_path_entries_audit() -> dict[str, Any]:
        """Kiem tra bien moi truong PATH: phat hien duong dan trung lap hoac khong ton tai."""
        raw = os.environ.get("PATH", "").split(os.pathsep)
        seen, dups, missing = set(), [], []
        for entry in raw:
            e = entry.strip()
            if not e:
                continue
            low = e.lower()
            if low in seen:
                dups.append(e)
            else:
                seen.add(low)
            if not os.path.exists(e):
                missing.append(e)
        return {"total": len(raw), "unique": len(seen), "duplicates": dups, "missing_paths": missing}

    @mcp.tool()
    def pc_sys2_which_executables(names: list[str]) -> dict[str, str]:
        """Kiem tra duong dan thuc thi (which/where) cho danh sach lenh/chuong trinh."""
        return {n: (shutil.which(n) or "NOT_FOUND") for n in names[:30]}

    @mcp.tool()
    def pc_sys2_hostname_and_fqdn() -> dict[str, str]:
        """Lay hostname, FQDN va dia chi IP cuc bo chinh."""
        hn = socket.gethostname()
        try:
            ip = socket.gethostbyname(hn)
        except Exception:
            ip = ""
        return {"hostname": hn, "fqdn": socket.getfqdn(), "local_ip": ip}

    @mcp.tool()
    def pc_sys2_win_os_details() -> Any:
        """Lay thong tin chi tiet he dieu hanh Windows (Caption, Version, BuildNumber, InstallDate)."""
        return _ps_json("Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,BuildNumber,OSArchitecture,LastBootUpTime,TotalVisibleMemorySize")

    @mcp.tool()
    def pc_sys2_win_computer_system() -> Any:
        """Lay thong tin hang san xuat, model may tinh, domain va tong RAM vat ly."""
        return _ps_json("Get-CimInstance Win32_ComputerSystem | Select-Object Manufacturer,Model,Domain,Workgroup,NumberOfProcessors,TotalPhysicalMemory")

    @mcp.tool()
    def pc_sys2_win_motherboard_info() -> Any:
        """Lay thong tin bo mach chu (BaseBoard)."""
        return _ps_json("Get-CimInstance Win32_BaseBoard | Select-Object Manufacturer,Product,SerialNumber,Version")

    @mcp.tool()
    def pc_sys2_win_video_controllers() -> Any:
        """Lay thong tin chi tiet cac card do hoa GPU tren Windows."""
        return _ps_json("Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion,AdapterRAM,CurrentHorizontalResolution,CurrentVerticalResolution,CurrentRefreshRate")

    @mcp.tool()
    def pc_sys2_win_physical_disks() -> Any:
        """Lay danh sach o cung vat ly (MediaType, BusType, HealthStatus, Size)."""
        return _ps_json("Get-PhysicalDisk | Select-Object FriendlyName,MediaType,BusType,HealthStatus,OperationalStatus,Size")

    @mcp.tool()
    def pc_sys2_win_logical_volumes() -> Any:
        """Lay danh sach volume luu tru tren Windows."""
        return _ps_json("Get-Volume | Where-Object {$_.DriveLetter} | Select-Object DriveLetter,FileSystemLabel,FileSystem,HealthStatus,SizeRemaining,Size")

    @mcp.tool()
    def pc_sys2_win_net_adapters() -> Any:
        """Liet ke card mang Windows kem trang thai va toc do lien ket."""
        return _ps_json("Get-NetAdapter | Select-Object Name,InterfaceDescription,Status,MacAddress,LinkSpeed")

    @mcp.tool()
    def pc_sys2_win_dns_servers() -> Any:
        """Xem cau hinh DNS Server dang dung tren cac card mang."""
        return _ps_json("Get-DnsClientServerAddress -AddressFamily IPv4 | Where-Object {$_.ServerAddresses} | Select-Object InterfaceAlias,ServerAddresses")

    @mcp.tool()
    def pc_sys2_win_ip_routes_top(limit: int = 20) -> Any:
        """Xem top bang dinh tuyen IPv4 (Get-NetRoute)."""
        return _ps_json(f"Get-NetRoute -AddressFamily IPv4 | Select-Object -First {max(1, min(limit, 50))} DestinationPrefix,NextHop,InterfaceAlias,RouteMetric")

    @mcp.tool()
    def pc_sys2_win_smb_shares() -> Any:
        """Liet ke cac thu muc chia se SMB tren may Windows."""
        return _ps_json("Get-SmbShare | Select-Object Name,Path,Description")

    @mcp.tool()
    def pc_sys2_win_hotfixes_recent(limit: int = 15) -> Any:
        """Liet ke cac ban va Windows Update (HotFix) gan nhat."""
        return _ps_json(f"Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First {max(1, min(limit, 40))} HotFixID,Description,InstalledOn")

    @mcp.tool()
    def pc_sys2_win_local_groups() -> Any:
        """Liet ke cac nhom nguoi dung cuc bo (LocalGroup) tren Windows."""
        return _ps_json("Get-LocalGroup | Select-Object Name,Description")

    @mcp.tool()
    def pc_sys2_win_admin_group_members() -> Any:
        """Liet ke thanh vien nhom Administrators cuc bo."""
        return _ps_json("Get-LocalGroupMember -Group 'Administrators' | Select-Object Name,ObjectClass,PrincipalSource")

    @mcp.tool()
    def pc_sys2_win_services_by_start_type(start_type: str = "Automatic", limit: int = 35) -> Any:
        """Liet ke Windows Services theo kieu khoi dong (Automatic, Manual, Disabled)."""
        st = start_type if start_type in ("Automatic", "Manual", "Disabled") else "Automatic"
        return _ps_json(f"Get-Service | Where-Object {{$_.StartType -eq '{st}'}} | Select-Object -First {max(1, min(limit, 80))} Name,DisplayName,Status,StartType")

    @mcp.tool()
    def pc_sys2_win_stopped_auto_services() -> Any:
        """Tim cac Windows Service cau hinh Automatic nhung hien dang bi dung (Stopped)."""
        return _ps_json("Get-Service | Where-Object {$_.StartType -eq 'Automatic' -and $_.Status -eq 'Stopped'} | Select-Object -First 40 Name,DisplayName,Status")

    @mcp.tool()
    def pc_sys2_win_scheduled_tasks_ready(limit: int = 30) -> Any:
        """Liet ke cac Scheduled Tasks dang o trang thai Ready/Running."""
        return _ps_json(f"Get-ScheduledTask | Where-Object {{$_.State -in @('Ready','Running')}} | Select-Object -First {max(1, min(limit, 60))} TaskName,TaskPath,State")

    @mcp.tool()
    def pc_sys2_win_event_errors_system(limit: int = 15) -> Any:
        """Doc cac su kien loi (Error/Critical) gan nhat trong System Event Log."""
        return _ps_json(f"Get-WinEvent -FilterHashtable @{{LogName='System';Level=1,2}} -MaxEvents {max(1, min(limit, 30))} | Select-Object TimeCreated,Id,ProviderName,LevelDisplayName,Message")

    @mcp.tool()
    def pc_sys2_win_event_errors_application(limit: int = 15) -> Any:
        """Doc cac su kien loi (Error/Critical) gan nhat trong Application Event Log."""
        return _ps_json(f"Get-WinEvent -FilterHashtable @{{LogName='Application';Level=1,2}} -MaxEvents {max(1, min(limit, 30))} | Select-Object TimeCreated,Id,ProviderName,LevelDisplayName,Message")

    @mcp.tool()
    def pc_sys2_win_firewall_rules_inbound_allow(limit: int = 25) -> Any:
        """Liet ke cac quy tac Windows Firewall chieu Inbound dang Enabled & Allow."""
        return _ps_json(f"Get-NetFirewallRule -Direction Inbound -Enabled True -Action Allow | Select-Object -First {max(1, min(limit, 50))} Name,DisplayName,Profile")

    @mcp.tool()
    def pc_sys2_win_defender_preferences() -> Any:
        """Xem cau hinh bao ve Windows Defender (Exclusions, RealTime, Cloud)."""
        return _ps_json("Get-MpPreference | Select-Object DisableRealtimeMonitoring,DisableBehaviorMonitoring,MAPSReporting,ExclusionPath,ExclusionExtension")

    @mcp.tool()
    def pc_sys2_win_startup_registry_keys() -> Any:
        """Doc danh sach chuong trinh khoi dong trong Registry Run (HKCU & HKLM)."""
        return _ps_json("@((Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -ErrorAction SilentlyContinue), (Get-ItemProperty 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -ErrorAction SilentlyContinue))")

    @mcp.tool()
    def pc_sys2_win_wsl_status() -> dict[str, Any]:
        """Kiem tra trang thai va danh sach distro WSL (Windows Subsystem for Linux)."""
        return _ps_run("wsl --list --verbose", timeout=10)

    @mcp.tool()
    def pc_sys2_win_power_schemes() -> dict[str, Any]:
        """Liet ke cac Power Schemes (powercfg /list) tren Windows."""
        return _ps_run("powercfg /list", timeout=10)

    @mcp.tool()
    def pc_sys2_win_printers_detail() -> Any:
        """Liet ke may in cai dat tren Windows kem trang thai va cong."""
        return _ps_json("Get-Printer | Select-Object Name,DriverName,PortName,PrinterStatus,Shared")

    @mcp.tool()
    def pc_sys2_win_pnp_problem_devices() -> Any:
        """Tim cac thiet bi phan cung (PnPDevice) dang bao loi hoac thieu driver."""
        return _ps_json("Get-PnpDevice | Where-Object {$_.Status -ne 'OK'} | Select-Object -First 30 FriendlyName,Class,Status,InstanceId")

    @mcp.tool()
    def pc_sys2_win_installed_winget_check() -> dict[str, Any]:
        """Kiem tra phien ban winget va danh sach goi co ban cap nhat (nhanh)."""
        return _ps_run("winget --version", timeout=10)

    @mcp.tool()
    def pc_sys2_win_pagefile_usage() -> Any:
        """Xem tinh trang su dung Pagefile (bo nho ao) tren Windows."""
        return _ps_json("Get-CimInstance Win32_PageFileUsage | Select-Object Name,AllocatedBaseSize,CurrentUsage,PeakUsage")

    @mcp.tool()
    def pc_sys2_health_check_scorecard() -> dict[str, Any]:
        """Tong hop nhanh diem suc khoe he thong (CPU, RAM, o C, swap, uptime)."""
        cpu = psutil.cpu_percent(interval=0.2)
        ram = psutil.virtual_memory().percent
        c_free = round(psutil.disk_usage("C:\\").free / (1024 ** 3), 2) if os.path.exists("C:\\") else None
        warnings = []
        if cpu > 85:
            warnings.append("CPU usage > 85%")
        if ram > 85:
            warnings.append("RAM usage > 85%")
        if c_free is not None and c_free < 15:
            warnings.append("C: drive free space < 15 GB")
        return {
            "status": "OK" if not warnings else "WARN",
            "cpu_percent": cpu,
            "ram_percent": ram,
            "c_drive_free_gb": c_free,
            "warnings": warnings,
        }
