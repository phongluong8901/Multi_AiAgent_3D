import os
import platform
import socket
import subprocess
import time
from datetime import datetime
import psutil

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", ".."))


def register_system_tools(mcp):
    @mcp.tool()
    def pc_get_system_info() -> dict:
        """Xem thong tin he thong may tinh: OS, CPU (%), RAM (used/total/%), va dung luong cac o dia."""
        vm = psutil.virtual_memory()
        disks = []
        for part in psutil.disk_partitions(all=False):
            try:
                usage = psutil.disk_usage(part.mountpoint)
                disks.append({
                    "device": part.device,
                    "mountpoint": part.mountpoint,
                    "total_gb": round(usage.total / (1024**3), 2),
                    "used_gb": round(usage.used / (1024**3), 2),
                    "free_gb": round(usage.free / (1024**3), 2),
                    "percent": usage.percent,
                })
            except OSError:
                continue
        return {
            "os": f"{platform.system()} {platform.release()} ({platform.version()})",
            "machine": platform.machine(),
            "hostname": platform.node(),
            "cpu_count_logical": psutil.cpu_count(logical=True),
            "cpu_percent": psutil.cpu_percent(interval=0.5),
            "ram_total_gb": round(vm.total / (1024**3), 2),
            "ram_used_gb": round(vm.used / (1024**3), 2),
            "ram_available_gb": round(vm.available / (1024**3), 2),
            "ram_percent": vm.percent,
            "disks": disks,
        }

    @mcp.tool()
    def pc_list_top_processes(limit: int = 15, sort_by: str = "memory") -> list[dict]:
        """Liet ke cac tien trinh dang chiem nhieu RAM ('memory') hoac CPU ('cpu') nhat."""
        procs = []
        for p in psutil.process_iter(["pid", "name", "memory_info", "cpu_percent"]):
            try:
                info = p.info
                mem_mb = round((info["memory_info"].rss if info["memory_info"] else 0) / (1024**2), 1)
                procs.append({
                    "pid": info["pid"],
                    "name": info["name"] or "",
                    "memory_mb": mem_mb,
                    "cpu_percent": info["cpu_percent"] or 0.0,
                })
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
        key = "cpu_percent" if sort_by == "cpu" else "memory_mb"
        procs.sort(key=lambda x: x[key], reverse=True)
        return procs[: max(1, min(limit, 50))]

    @mcp.tool()
    def pc_run_powershell(command: str, timeout_seconds: int = 20) -> dict:
        """Chay mot lenh PowerShell tren Windows va tra ve stdout, stderr va exit_code."""
        completed = subprocess.run(
            ["powershell", "-NoProfile", "-Command", command],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=max(1, min(timeout_seconds, 120)),
        )
        return {
            "exit_code": completed.returncode,
            "stdout": completed.stdout[:12000],
            "stderr": completed.stderr[:4000],
        }

    @mcp.tool()
    def pc_open_app_or_file(target: str) -> str:
        """Mo mot ung dung, file, thu muc hoac duong link URL tren Windows (VD: 'notepad', 'calc', 'https://google.com')."""
        os.startfile(target)
        return f"Da mo: {target}"

    @mcp.tool()
    def pc_get_clipboard() -> str:
        """Doc noi dung van ban hien co trong Clipboard Windows."""
        completed = subprocess.run(
            ["powershell", "-NoProfile", "-Command", "Get-Clipboard -Raw"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=10,
        )
        return completed.stdout

    @mcp.tool()
    def pc_set_clipboard(text: str) -> str:
        """Ghi noi dung van ban vao Clipboard Windows."""
        subprocess.run(
            ["powershell", "-NoProfile", "-Command", "Set-Clipboard -Value ([Console]::In.ReadToEnd())"],
            input=text,
            text=True,
            encoding="utf-8",
            timeout=10,
            check=True,
        )
        return f"Da sao chep {len(text)} ky tu vao Clipboard."

    @mcp.tool()
    def pc_take_screenshot(save_path: str = "") -> dict:
        """Chup anh man hinh hien tai va luu thanh file PNG (mac dinh luu trong thu muc screenshots/)."""
        from PIL import ImageGrab

        if save_path.strip():
            target = os.path.abspath(os.path.expanduser(save_path.strip()))
        else:
            out_dir = os.path.join(PROJECT_ROOT, "screenshots")
            os.makedirs(out_dir, exist_ok=True)
            ts = datetime.now().strftime("%Y%m%d_%H%M%S")
            target = os.path.join(out_dir, f"screenshot_{ts}.png")
        parent = os.path.dirname(target)
        if parent:
            os.makedirs(parent, exist_ok=True)

        img = ImageGrab.grab()
        img.save(target, format="PNG")
        return {
            "path": target,
            "width": img.width,
            "height": img.height,
        }

    @mcp.tool()
    def pc_kill_process(pid: int) -> str:
        """Dung mot tien trinh dang chay theo PID (lay PID tu pc_list_top_processes hoac web_list_listening_ports)."""
        proc = psutil.Process(pid)
        name = proc.name()
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except psutil.TimeoutExpired:
            proc.kill()
        return f"Da dung tien trinh {name} (PID={pid})."

    @mcp.tool()
    def pc_get_network_info() -> dict:
        """Xem dia chi IP noi bo (LAN/IPv4), hostname va luu luong mang da gui/nhan."""
        interfaces = {}
        for iface, addrs in psutil.net_if_addrs().items():
            ipv4_list = [a.address for a in addrs if a.family == socket.AF_INET and not a.address.startswith("127.")]
            if ipv4_list:
                interfaces[iface] = ipv4_list
        io_stats = psutil.net_io_counters()
        return {
            "hostname": platform.node(),
            "ipv4_interfaces": interfaces,
            "bytes_sent_mb": round(io_stats.bytes_sent / (1024**2), 2),
            "bytes_recv_mb": round(io_stats.bytes_recv / (1024**2), 2),
        }

    @mcp.tool()
    def pc_get_battery_and_uptime() -> dict:
        """Xem trang thai pin (neu la laptop) va thoi gian may tinh da hoat dong (uptime)."""
        boot_ts = psutil.boot_time()
        uptime_sec = int(time.time() - boot_ts)
        hours, rem = divmod(uptime_sec, 3600)
        minutes, _ = divmod(rem, 60)
        battery = psutil.sensors_battery()
        return {
            "boot_time": datetime.fromtimestamp(boot_ts).isoformat(timespec="seconds"),
            "uptime": f"{hours}h {minutes}m",
            "battery_percent": round(battery.percent, 1) if battery else None,
            "power_plugged": battery.power_plugged if battery else None,
        }

    @mcp.tool()
    def pc_show_windows_notification(title: str, message: str) -> str:
        """Hien thong bao popup tren Windows (huu ich khi agent hoan thanh tac vu)."""
        safe_title = title.replace("'", "''")
        safe_msg = message.replace("'", "''")
        ps_script = (
            "Add-Type -AssemblyName System.Windows.Forms; "
            "$n = New-Object System.Windows.Forms.NotifyIcon; "
            "$n.Icon = [System.Drawing.SystemIcons]::Information; "
            "$n.Visible = $true; "
            f"$n.ShowBalloonTip(4000, '{safe_title}', '{safe_msg}', [System.Windows.Forms.ToolTipIcon]::Info); "
            "Start-Sleep -Milliseconds 500; "
            "$n.Dispose()"
        )
        subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_script],
            capture_output=True,
            timeout=10,
            check=False,
        )
        return f"Da gui thong bao Windows: {title}"
