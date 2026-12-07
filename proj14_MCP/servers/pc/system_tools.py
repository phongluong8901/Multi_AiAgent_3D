import os
import platform
import subprocess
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
