import json
import os
import socket
import subprocess
from pathlib import Path
from typing import Any

import psutil


def _ps(cmd: str, timeout: int = 20) -> dict[str, Any]:
    try:
        p = subprocess.run(["powershell", "-NoProfile", "-Command", cmd], capture_output=True, text=True, timeout=timeout, encoding="utf-8", errors="replace")
        return {"code": p.returncode, "stdout": p.stdout.strip()[:4000], "stderr": p.stderr.strip()[:1000]}
    except Exception as e:
        return {"code": -1, "stdout": "", "stderr": str(e)}


def register_auto_ps_windows_tools(mcp):
    @mcp.tool()
    def pc_ps4_open_url_browser(url: str) -> dict[str, Any]:
        """Mo 1 dia chi URL (http/https/localhost) bang trinh duyet mac dinh tren Windows."""
        if not url.startswith(("http://", "https://")):
            return {"error": "url_must_start_with_http_or_https"}
        return _ps(f"Start-Process '{url}'")

    @mcp.tool()
    def pc_ps4_open_folder_explorer(folder_path: str) -> dict[str, Any]:
        """Mo thu muc cuc bo trong Windows File Explorer."""
        p = str(Path(folder_path).expanduser().resolve())
        return _ps(f"Start-Process explorer.exe '{p}'")

    @mcp.tool()
    def pc_ps4_open_in_vscode(path: str) -> dict[str, Any]:
        """Mo thu muc hoac file bang Visual Studio Code (`code`)."""
        p = str(Path(path).expanduser().resolve())
        return _ps(f"code '{p}'")

    @mcp.tool()
    def pc_ps4_clipboard_read() -> dict[str, Any]:
        """Doc noi dung van ban hien tai trong Clipboard Windows bang PowerShell Get-Clipboard."""
        return _ps("Get-Clipboard -Raw")

    @mcp.tool()
    def pc_ps4_clipboard_write(text: str) -> dict[str, Any]:
        """Ghi chuoi van ban vao Clipboard Windows bang PowerShell Set-Clipboard."""
        safe = text.replace("'", "''")
        return _ps(f"Set-Clipboard -Value '{safe}'")

    @mcp.tool()
    def pc_ps4_list_dev_ports_3000_9000() -> list[dict[str, Any]]:
        """Liet ke tat ca cac cong dev server (3000..9000) dang LISTEN kem PID va ten tien trinh."""
        out = []
        for c in psutil.net_connections(kind="tcp"):
            if c.status == "LISTEN" and c.laddr and 3000 <= c.laddr.port <= 9000:
                name = ""
                if c.pid:
                    try:
                        name = psutil.Process(c.pid).name()
                    except Exception:
                        pass
                out.append({"ip": c.laddr.ip, "port": c.laddr.port, "pid": c.pid, "process": name})
        out.sort(key=lambda x: x["port"])
        return out

    @mcp.tool()
    def pc_ps4_find_free_local_port(start_port: int = 8100, end_port: int = 8999) -> dict[str, int]:
        """Tim 1 cong TCP localhost dang trong trong khoang [start_port, end_port]."""
        for p in range(max(1024, start_port), min(65535, end_port) + 1):
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                if s.connect_ex(("127.0.0.1", p)) != 0:
                    return {"free_port": p}
        return {"free_port": -1}

    @mcp.tool()
    def pc_ps4_kill_process_on_port(port: int) -> dict[str, Any]:
        """Dung tien trinh dang chiem mot cong TCP localhost cu the (tien giai phong cong bi ket)."""
        killed = []
        for c in psutil.net_connections(kind="tcp"):
            if c.status == "LISTEN" and c.laddr and c.laddr.port == port and c.pid:
                try:
                    p = psutil.Process(c.pid)
                    name = p.name()
                    p.terminate()
                    killed.append({"pid": c.pid, "name": name})
                except Exception as e:
                    killed.append({"pid": c.pid, "error": str(e)})
        return {"port": port, "terminated": killed}

    @mcp.tool()
    def pc_ps4_test_tcp_connection(host: str, port: int) -> dict[str, Any]:
        """Kiem tra ket noi TCP toi host:port bang PowerShell Test-NetConnection."""
        return _ps(f"Test-NetConnection -ComputerName '{host}' -Port {int(port)} -InformationLevel Quiet")

    @mcp.tool()
    def pc_ps4_resolve_dns(hostname: str) -> dict[str, Any]:
        """Tra cuu DNS bang PowerShell Resolve-DnsName."""
        return _ps(f"Resolve-DnsName -Name '{hostname}' | Select-Object Name,Type,IPAddress,NameHost | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_create_desktop_shortcut(name: str, target_path: str, arguments: str = "", workdir: str = "") -> dict[str, Any]:
        """Tao loi tat (.lnk) tren Desktop Windows de chay nhanh 1 ung dung hoac script."""
        desk = Path.home() / "Desktop" / f"{name}.lnk"
        wd = workdir or str(Path(target_path).parent)
        cmd = f"$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut('{desk}'); $s.TargetPath = '{target_path}'; $s.Arguments = '{arguments}'; $s.WorkingDirectory = '{wd}'; $s.Save()"
        res = _ps(cmd)
        return {"shortcut": str(desk), **res}

    @mcp.tool()
    def pc_ps4_compress_archive_zip(source_path: str, dest_zip: str) -> dict[str, Any]:
        """Nen file/thu muc sang .zip bang PowerShell Compress-Archive."""
        s, d = str(Path(source_path).expanduser().resolve()), str(Path(dest_zip).expanduser().resolve())
        return _ps(f"Compress-Archive -Path '{s}' -DestinationPath '{d}' -Force")

    @mcp.tool()
    def pc_ps4_expand_archive_zip(zip_path: str, dest_dir: str) -> dict[str, Any]:
        """Giai nen file .zip bang PowerShell Expand-Archive."""
        s, d = str(Path(zip_path).expanduser().resolve()), str(Path(dest_dir).expanduser().resolve())
        return _ps(f"Expand-Archive -Path '{s}' -DestinationPath '{d}' -Force")

    @mcp.tool()
    def pc_ps4_get_file_hash_ps(file_path: str, algo: str = "SHA256") -> dict[str, Any]:
        """Tinh ma bam file bang PowerShell Get-FileHash."""
        p = str(Path(file_path).expanduser().resolve())
        a = algo.upper() if algo.upper() in ("MD5", "SHA1", "SHA256", "SHA512") else "SHA256"
        return _ps(f"Get-FileHash -Path '{p}' -Algorithm {a} | Select-Object Algorithm,Hash | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_tail_log_ps(file_path: str, lines: int = 30) -> dict[str, Any]:
        """Doc N dong cuoi cua file log bang PowerShell Get-Content -Tail."""
        p = str(Path(file_path).expanduser().resolve())
        return _ps(f"Get-Content -Path '{p}' -Tail {max(1, min(lines, 200))}")

    @mcp.tool()
    def pc_ps4_find_files_ps(directory: str, filter_glob: str = "*", limit: int = 40) -> dict[str, Any]:
        """Tim file nhanh bang PowerShell Get-ChildItem -Recurse."""
        d = str(Path(directory).expanduser().resolve())
        return _ps(f"Get-ChildItem -Path '{d}' -Filter '{filter_glob}' -Recurse -File -ErrorAction SilentlyContinue | Select-Object -First {max(1, min(limit, 100))} FullName,Length,LastWriteTime | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_list_processes_matching(name_pattern: str) -> dict[str, Any]:
        """Liet ke cac tien trinh khop ten (VD: python, node, chrome) bang Get-Process."""
        return _ps(f"Get-Process -Name '*{name_pattern}*' -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,CPU,WorkingSet64 | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_service_status(service_name: str) -> dict[str, Any]:
        """Kiem tra trang thai 1 Windows Service cu the bang Get-Service."""
        return _ps(f"Get-Service -Name '{service_name}' -ErrorAction SilentlyContinue | Select-Object Name,DisplayName,Status,StartType | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_list_scheduled_tasks_custom(keyword: str = "") -> dict[str, Any]:
        """Tim kiem Windows Scheduled Tasks theo tu khoa."""
        flt = f"| Where-Object {{$_.TaskName -like '*{keyword}*'}} " if keyword else ""
        return _ps(f"Get-ScheduledTask {flt}| Select-Object -First 30 TaskName,TaskPath,State | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_env_path_list() -> list[str]:
        """Tra ve danh sach tung muc trong bien moi truong PATH."""
        return [x for x in os.environ.get("PATH", "").split(os.pathsep) if x]

    @mcp.tool()
    def pc_ps4_get_ps_history_tail(lines: int = 20) -> dict[str, Any]:
        """Doc N lenh PowerShell chay gan nhat tu ConsoleHost_history.txt."""
        hist = Path(os.environ.get("APPDATA", "")) / "Microsoft/Windows/PowerShell/PSReadLine/ConsoleHost_history.txt"
        if not hist.is_file():
            return {"exists": False, "commands": []}
        cmds = hist.read_text(encoding="utf-8", errors="replace").splitlines()[-max(1, min(lines, 100)) :]
        return {"exists": True, "commands": cmds}

    @mcp.tool()
    def pc_ps4_get_disk_smart_status() -> dict[str, Any]:
        """Kiem tra tinh trang suc khoe o cung vat ly (Healthy/Warning) qua Get-PhysicalDisk."""
        return _ps("Get-PhysicalDisk | Select-Object FriendlyName,MediaType,HealthStatus,Size | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_net_adapters_up() -> dict[str, Any]:
        """Liet ke cac card mang dang hoat dong (Status=Up) va toc do ket noi."""
        return _ps("Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | Select-Object Name,InterfaceDescription,LinkSpeed,MacAddress | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_ip_config_ipv4() -> dict[str, Any]:
        """Lay danh sach dia chi IPv4 dang gan tren cac card mang Windows."""
        return _ps("Get-NetIPAddress -AddressFamily IPv4 | Where-Object {$_.IPAddress -ne '127.0.0.1'} | Select-Object InterfaceAlias,IPAddress,PrefixLength | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_defender_status_json() -> dict[str, Any]:
        """Lay trang thai bao ve Windows Defender dang JSON gon."""
        return _ps("Get-MpComputerStatus | Select-Object AntivirusEnabled,RealTimeProtectionEnabled,AMProductVersion | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_windows_updates_top(limit: int = 10) -> dict[str, Any]:
        """Liet ke N ban va Windows Update moi nhat."""
        return _ps(f"Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First {max(1, min(limit, 30))} HotFixID,Description,InstalledOn | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_battery_report_quick() -> dict[str, Any]:
        """Lay thong tin nhanh trang thai pin Windows qua Win32_Battery."""
        return _ps("Get-CimInstance Win32_Battery | Select-Object Name,EstimatedChargeRemaining,BatteryStatus | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_gpu_summary() -> dict[str, Any]:
        """Lay ten GPU va phien ban driver hien tai."""
        return _ps("Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion,CurrentHorizontalResolution,CurrentVerticalResolution | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_cpu_summary() -> dict[str, Any]:
        """Lay ten CPU, so nhan va xung nhip."""
        return _ps("Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors,LoadPercentage | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_ram_summary_ps() -> dict[str, Any]:
        """Xem dung luong RAM tong va con trong (MB) bang CIM."""
        return _ps("Get-CimInstance Win32_OperatingSystem | Select-Object @{N='TotalMB';E={[math]::Round($_.TotalVisibleMemorySize/1024)}},@{N='FreeMB';E={[math]::Round($_.FreePhysicalMemory/1024)}} | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_list_audio_devices_ps() -> dict[str, Any]:
        """Liet ke thiet bi am thanh tren Windows."""
        return _ps("Get-CimInstance Win32_SoundDevice | Select-Object Name,Status | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_list_printers_ps() -> dict[str, Any]:
        """Liet ke may in cai tren Windows."""
        return _ps("Get-Printer | Select-Object Name,PortName,PrinterStatus | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_list_usb_pnp_ps() -> dict[str, Any]:
        """Liet ke cac thiet bi USB dang ket noi."""
        return _ps("Get-PnpDevice -Class USB -Status OK | Select-Object -First 25 FriendlyName,Status | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_list_winget_installed(filter_name: str = "") -> dict[str, Any]:
        """Liet ke phan mem cai qua winget (co the loc theo ten)."""
        q = f" --name '{filter_name}'" if filter_name else ""
        return _ps(f"winget list{q} | Select-Object -First 30")

    @mcp.tool()
    def pc_ps4_get_timezone_ps() -> dict[str, Any]:
        """Xem mui gio Windows hien tai."""
        return _ps("Get-TimeZone | Select-Object Id,DisplayName | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_uptime_ps() -> dict[str, Any]:
        """Tinh thoi gian hoat dong (uptime) cua may Windows."""
        return _ps("$b=(Get-CimInstance Win32_OperatingSystem).LastBootUpTime; ((Get-Date)-$b) | Select-Object Days,Hours,Minutes | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_list_local_users_ps() -> dict[str, Any]:
        """Liet ke cac tai khoan nguoi dung cuc bo tren Windows."""
        return _ps("Get-LocalUser | Select-Object Name,Enabled,LastLogon | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_list_startup_registry_ps() -> dict[str, Any]:
        """Doc danh sach chuong trinh tu chay khi khoi dong Windows (HKCU Run)."""
        return _ps("Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -ErrorAction SilentlyContinue | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_firewall_status_ps() -> dict[str, Any]:
        """Kiem tra trang thai bat/tat 3 profile Windows Firewall."""
        return _ps("Get-NetFirewallProfile | Select-Object Name,Enabled | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_list_open_window_titles() -> dict[str, Any]:
        """Liet ke tieu de cac cua so ung dung dang mo tren man hinh Windows."""
        return _ps("Get-Process | Where-Object {$_.MainWindowTitle} | Select-Object Id,ProcessName,MainWindowTitle | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_recycle_bin_count() -> dict[str, Any]:
        """Dem so file dang nam trong Thung rac (Recycle Bin)."""
        return _ps("(New-Object -ComObject Shell.Application).NameSpace(0xA).Items().Count")

    @mcp.tool()
    def pc_ps4_check_admin_elevation() -> dict[str, Any]:
        """Kiem tra phien PowerShell hien tai co quyen Administrator khong."""
        return _ps("([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)")

    @mcp.tool()
    def pc_ps4_get_ps_modules_installed(limit: int = 25) -> dict[str, Any]:
        """Liet ke cac PowerShell modules da cai dat tren may."""
        return _ps(f"Get-Module -ListAvailable | Select-Object -First {max(1, min(limit, 50))} Name,Version | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_get_event_log_errors_last24h(log_name: str = "Application", limit: int = 10) -> dict[str, Any]:
        """Doc cac loi Error trong 24h qua tu Application hoac System Event Log."""
        ln = log_name if log_name in ("Application", "System") else "Application"
        return _ps(f"Get-WinEvent -FilterHashtable @{{LogName='{ln}';Level=2;StartTime=(Get-Date).AddDays(-1)}} -MaxEvents {max(1, min(limit, 25))} -ErrorAction SilentlyContinue | Select-Object TimeCreated,Id,ProviderName | ConvertTo-Json -Compress")

    @mcp.tool()
    def pc_ps4_show_toast_balloon(title: str, message: str) -> dict[str, Any]:
        """Hien thong bao popup Windows Forms nhanh (khong can thu vien ngoai)."""
        t, m = title.replace("'", "''"), message.replace("'", "''")
        return _ps(f"Add-Type -AssemblyName System.Windows.Forms; $n=New-Object System.Windows.Forms.NotifyIcon; $n.Icon=[System.Drawing.SystemIcons]::Information; $n.Visible=$true; $n.ShowBalloonTip(3000,'{t}','{m}',[System.Windows.Forms.ToolTipIcon]::Info); Start-Sleep -Milliseconds 500; $n.Dispose()")

    @mcp.tool()
    def pc_ps4_beep_alert(freq_hz: int = 800, duration_ms: int = 200) -> dict[str, Any]:
        """Phat tieng beep nhe bao hieu hoan thanh tac vu dai."""
        return _ps(f"[console]::beep({max(200, min(freq_hz, 4000))}, {max(50, min(duration_ms, 1000))})")

    @mcp.tool()
    def pc_ps4_run_ps1_script_file(script_path: str, timeout_seconds: int = 25) -> dict[str, Any]:
        """Chay 1 file script PowerShell (.ps1) cuc bo va tra ve stdout/stderr."""
        p = str(Path(script_path).expanduser().resolve())
        if not os.path.isfile(p) or not p.lower().endswith(".ps1"):
            return {"error": "invalid_ps1_file"}
        return _ps(f"& '{p}'", timeout=max(5, min(timeout_seconds, 60)))

    @mcp.tool()
    def pc_ps4_check_python_venvs_in_dir(directory: str = ".") -> list[str]:
        """Quet tim tat ca moi truong ao Python (.venv/venv) trong thu muc."""
        root = Path(directory).expanduser().resolve()
        found = [str(p.parent.parent) for p in root.rglob("python.exe") if p.parent.name.lower() == "scripts"]
        return found[:20]

    @mcp.tool()
    def pc_ps4_get_hosts_file_entries() -> list[str]:
        """Doc cac dong dang kich hoat trong file C:\\Windows\\System32\\drivers\\etc\\hosts."""
        hp = Path("C:/Windows/System32/drivers/etc/hosts")
        if not hp.is_file():
            return []
        return [l.strip() for l in hp.read_text(encoding="utf-8", errors="replace").splitlines() if l.strip() and not l.strip().startswith("#")][:50]

    @mcp.tool()
    def pc_ps4_system_automation_summary() -> dict[str, Any]:
        """Tom tat nhanh tinh trang moi truong automation Windows (CPU, RAM, Free C:, Dev Ports)."""
        vm = psutil.virtual_memory()
        try:
            dev_ports = sorted(set(c.laddr.port for c in psutil.net_connections(kind="tcp") if c.status == "LISTEN" and c.laddr and 3000 <= c.laddr.port <= 9000))
        except Exception:
            dev_ports = []
        return {"cpu_pct": psutil.cpu_percent(interval=0.2), "ram_pct": vm.percent, "c_free_gb": round(psutil.disk_usage("C:\\").free / (1024 ** 3), 2), "listening_dev_ports": dev_ports}
