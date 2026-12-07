import csv
import ctypes
import fnmatch
import hashlib
import os
import subprocess
import time
from datetime import datetime
import psutil
import requests
from PIL import Image


def _sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def register_advanced_tools(mcp):
    @mcp.tool()
    def pc_find_duplicate_files(directory: str = ".", max_groups: int = 20) -> list[dict]:
        """Tim cac nhom file trung lap noi dung (theo kich thuoc va SHA-256) trong mot thu muc."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        by_size: dict[int, list[str]] = {}
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules", "__pycache__"}]
            for name in files:
                full = os.path.join(curr, name)
                try:
                    sz = os.path.getsize(full)
                    if sz > 0:
                        by_size.setdefault(sz, []).append(full)
                except OSError:
                    continue
        duplicates = []
        for sz, paths in by_size.items():
            if len(paths) < 2:
                continue
            by_hash: dict[str, list[str]] = {}
            for p in paths:
                try:
                    by_hash.setdefault(_sha256_file(p), []).append(p)
                except OSError:
                    continue
            for digest, group in by_hash.items():
                if len(group) > 1:
                    duplicates.append({"size_bytes": sz, "sha256": digest[:16], "files": group})
                    if len(duplicates) >= max_groups:
                        return duplicates
        return duplicates

    @mcp.tool()
    def pc_list_recent_files(directory: str = ".", hours: int = 24, max_results: int = 30) -> list[dict]:
        """Liet ke cac file moi duoc tao hoac chinh sua trong N gio gan nhat."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        cutoff = time.time() - max(1, hours) * 3600
        found = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules", "__pycache__"}]
            for name in files:
                full = os.path.join(curr, name)
                try:
                    st = os.stat(full)
                    if st.st_mtime >= cutoff:
                        found.append({
                            "path": full,
                            "size_bytes": st.st_size,
                            "modified": datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds"),
                            "_ts": st.st_mtime,
                        })
                except OSError:
                    continue
        found.sort(key=lambda x: x["_ts"], reverse=True)
        for item in found:
            item.pop("_ts", None)
        return found[: max(1, min(max_results, 100))]

    @mcp.tool()
    def pc_search_in_files(
        directory: str = ".",
        text: str = "",
        file_glob: str = "*",
        max_matches: int = 40,
    ) -> list[dict]:
        """Tim kiem chuoi van ban ben trong noi dung cac file tren may tinh."""
        if not text:
            raise ValueError("Tham so text khong duoc de trong.")
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        needle = text.lower()
        glob_l = file_glob.lower()
        matches = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules", "__pycache__"}]
            for name in files:
                if not fnmatch.fnmatch(name.lower(), glob_l):
                    continue
                full = os.path.join(curr, name)
                try:
                    if os.path.getsize(full) > 2_000_000:
                        continue
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            if needle in line.lower():
                                matches.append({"file": full, "line": lineno, "text": line.strip()[:220]})
                                if len(matches) >= max_matches:
                                    return matches
                except OSError:
                    continue
        return matches

    @mcp.tool()
    def pc_head_file(file_path: str, lines: int = 50) -> str:
        """Doc N dong dau tien cua mot file van ban."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        limit = max(1, min(lines, 500))
        out = []
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            for idx, line in enumerate(f, start=1):
                if idx > limit:
                    break
                out.append(line)
        return "".join(out)

    @mcp.tool()
    def pc_file_stats(file_path: str) -> dict:
        """Dem so dong, so tu, so ky tu va kich thuoc cua mot file van ban."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
        return {
            "path": target,
            "lines": len(content.splitlines()),
            "words": len(content.split()),
            "chars": len(content),
            "size_bytes": os.path.getsize(target),
        }

    @mcp.tool()
    def pc_list_drives() -> list[dict]:
        """Liet ke chi tiet tat ca o dia, dinh dang he thong file (NTFS/FAT32) va dung luong con trong."""
        drives = []
        for p in psutil.disk_partitions(all=False):
            try:
                u = psutil.disk_usage(p.mountpoint)
                drives.append({
                    "device": p.device,
                    "mountpoint": p.mountpoint,
                    "fstype": p.fstype,
                    "total_gb": round(u.total / (1024**3), 2),
                    "free_gb": round(u.free / (1024**3), 2),
                    "used_percent": u.percent,
                })
            except OSError:
                continue
        return drives

    @mcp.tool()
    def pc_get_windows_services(
        status_filter: str = "running",
        filter_name: str = "",
        limit: int = 40,
    ) -> list[dict]:
        """Xem danh sach Windows Services (loc theo trang thai 'running', 'stopped', 'all' va ten)."""
        flt = filter_name.strip().lower()
        st = status_filter.strip().lower()
        services = []
        for svc in psutil.win_service_iter():
            try:
                info = svc.as_dict()
                status = (info.get("status") or "").lower()
                if st != "all" and status != st:
                    continue
                name = info.get("name", "")
                display = info.get("display_name", "")
                if flt and flt not in name.lower() and flt not in display.lower():
                    continue
                services.append({
                    "name": name,
                    "display_name": display,
                    "status": status,
                    "start_type": info.get("start_type", ""),
                })
                if len(services) >= max(1, min(limit, 150)):
                    break
            except Exception:
                continue
        return services

    @mcp.tool()
    def pc_list_startup_apps() -> list[dict]:
        """Liet ke cac ung dung tu dong khoi dong cung Windows (Registry Run va thu muc Startup)."""
        ps = (
            "$items = @(); "
            "$keys = @('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',"
            "'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'); "
            "foreach ($k in $keys) { if (Test-Path $k) { "
            "$p = Get-ItemProperty $k; "
            "$p.PSObject.Properties | Where-Object { $_.Name -notlike 'PS*' } | "
            "ForEach-Object { $items += [PSCustomObject]@{Source=$k; Name=$_.Name; Command=$_.Value} } } }; "
            "$items | ConvertTo-Json -Compress"
        )
        completed = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
        )
        raw = completed.stdout.strip()
        if not raw:
            return []
        import json

        data = json.loads(raw)
        return data if isinstance(data, list) else [data]

    @mcp.tool()
    def pc_get_wifi_info() -> str:
        """Xem thong tin mang Wi-Fi dang ket noi tren Windows (SSID, tin hieu, toc do)."""
        completed = subprocess.run(
            ["netsh", "wlan", "show", "interfaces"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=10,
        )
        return (completed.stdout or completed.stderr)[:4000]

    @mcp.tool()
    def pc_get_public_ip() -> dict:
        """Lay dia chi IP cong khai (Public IP) hien tai cua may tinh."""
        resp = requests.get("https://api.ipify.org?format=json", timeout=10)
        resp.raise_for_status()
        return resp.json()

    @mcp.tool()
    def pc_get_active_connections(limit: int = 30) -> list[dict]:
        """Xem cac ket noi mang TCP dang hoat dong (ESTABLISHED) kem remote IP va ten tien trinh."""
        conns = []
        for c in psutil.net_connections(kind="tcp"):
            if c.status != psutil.CONN_ESTABLISHED or not c.raddr:
                continue
            proc_name = ""
            if c.pid:
                try:
                    proc_name = psutil.Process(c.pid).name()
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    proc_name = ""
            conns.append({
                "local": f"{c.laddr.ip}:{c.laddr.port}" if c.laddr else "",
                "remote": f"{c.raddr.ip}:{c.raddr.port}",
                "pid": c.pid,
                "process": proc_name,
            })
            if len(conns) >= max(1, min(limit, 100)):
                break
        return conns

    @mcp.tool()
    def pc_get_process_details(pid: int) -> dict:
        """Xem thong tin chi tiet cua mot tien trinh theo PID (duong dan exe, cmdline, RAM, CPU, threads)."""
        p = psutil.Process(pid)
        mem = p.memory_info()
        return {
            "pid": p.pid,
            "name": p.name(),
            "status": p.status(),
            "exe": p.exe() if p.exe else "",
            "cmdline": p.cmdline()[:20],
            "memory_mb": round(mem.rss / (1024**2), 2),
            "num_threads": p.num_threads(),
            "create_time": datetime.fromtimestamp(p.create_time()).isoformat(timespec="seconds"),
        }

    @mcp.tool()
    def pc_get_gpu_and_hardware() -> dict:
        """Xem thong tin phan cung CPU model, card do hoa (GPU) va bo mach chu tren Windows."""
        ps = (
            "$cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name; "
            "$gpu = @(Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name); "
            "$board = (Get-CimInstance Win32_BaseBoard | Select-Object -First 1).Product; "
            "@{cpu=$cpu; gpus=$gpu; motherboard=$board} | ConvertTo-Json -Compress"
        )
        completed = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
        )
        import json

        return json.loads(completed.stdout.strip() or "{}")

    @mcp.tool()
    def pc_get_display_info() -> dict:
        """Xem do phan giai man hinh chinh hien tai tren Windows."""
        user32 = ctypes.windll.user32
        return {
            "screen_width": user32.GetSystemMetrics(0),
            "screen_height": user32.GetSystemMetrics(1),
            "monitor_count": user32.GetSystemMetrics(80),
        }

    @mcp.tool()
    def pc_get_image_info(file_path: str) -> dict:
        """Xem thong so chi tiet cua mot file anh (dinh dang, kich thuoc, he mau, dung luong)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay anh: {target}")
        with Image.open(target) as img:
            return {
                "path": target,
                "format": img.format,
                "mode": img.mode,
                "width": img.width,
                "height": img.height,
                "size_kb": round(os.path.getsize(target) / 1024, 1),
            }

    @mcp.tool()
    def pc_crop_image(
        input_path: str,
        output_path: str,
        left: int,
        top: int,
        right: int,
        bottom: int,
    ) -> dict:
        """Cat anh theo toa do pixel (left, top, right, bottom) va luu ra output_path."""
        src = os.path.abspath(os.path.expanduser(input_path))
        dst = os.path.abspath(os.path.expanduser(output_path))
        if not os.path.isfile(src):
            raise FileNotFoundError(f"Khong tim thay anh: {src}")
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with Image.open(src) as img:
            cropped = img.crop((left, top, right, bottom))
            cropped.save(dst)
            return {"output_path": dst, "width": cropped.width, "height": cropped.height}

    @mcp.tool()
    def pc_create_pdf_from_images(image_paths: list[str], output_pdf: str) -> dict:
        """Gop mot hoac nhieu file anh (PNG/JPG/WEBP) thanh 1 file PDF."""
        if not image_paths:
            raise ValueError("Danh sach image_paths khong duoc de trong.")
        dst = os.path.abspath(os.path.expanduser(output_pdf))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        rgb_images = []
        for p in image_paths:
            full = os.path.abspath(os.path.expanduser(p))
            if not os.path.isfile(full):
                raise FileNotFoundError(f"Khong tim thay anh: {full}")
            with Image.open(full) as im:
                rgb_images.append(im.convert("RGB"))
        first, rest = rgb_images[0], rgb_images[1:]
        first.save(dst, save_all=True, append_images=rest)
        return {"output_pdf": dst, "page_count": len(rgb_images)}

    @mcp.tool()
    def pc_read_csv_preview(file_path: str, max_rows: int = 20) -> dict:
        """Doc nhanh tieu de cot, tong so dong va N dong dau tien cua mot file CSV."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file CSV: {target}")
        rows = []
        headers = []
        total_rows = 0
        limit = max(1, min(max_rows, 100))
        with open(target, "r", encoding="utf-8", errors="replace", newline="") as f:
            reader = csv.reader(f)
            for idx, row in enumerate(reader):
                if idx == 0:
                    headers = row
                    continue
                total_rows += 1
                if len(rows) < limit:
                    rows.append(row)
        return {
            "path": target,
            "columns": headers,
            "total_rows": total_rows,
            "preview_rows": rows,
        }

    @mcp.tool()
    def pc_list_scheduled_tasks(filter_name: str = "", limit: int = 30) -> list[dict]:
        """Xem danh sach cac tac vu hen gio (Windows Scheduled Tasks)."""
        ps = (
            "Get-ScheduledTask | Select-Object TaskName, TaskPath, State | "
            "ConvertTo-Json -Compress"
        )
        completed = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=20,
        )
        import json

        raw = completed.stdout.strip()
        if not raw:
            return []
        tasks = json.loads(raw)
        if not isinstance(tasks, list):
            tasks = [tasks]
        flt = filter_name.strip().lower()
        out = []
        for t in tasks:
            name = str(t.get("TaskName", ""))
            if flt and flt not in name.lower():
                continue
            out.append({
                "name": name,
                "path": str(t.get("TaskPath", "")),
                "state": str(t.get("State", "")),
            })
            if len(out) >= max(1, min(limit, 100)):
                break
        return out

    @mcp.tool()
    def pc_lock_screen() -> str:
        """Khoa man hinh Windows ngay lap tuc."""
        ctypes.windll.user32.LockWorkStation()
        return "Da khoa man hinh Windows."
