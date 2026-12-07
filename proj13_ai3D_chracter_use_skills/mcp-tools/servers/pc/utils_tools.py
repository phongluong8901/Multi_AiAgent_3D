import hashlib
import os
import subprocess
from collections import deque
from PIL import Image


def register_utils_tools(mcp):
    @mcp.tool()
    def pc_get_file_hash(file_path: str, algorithm: str = "sha256") -> dict:
        """Tinh ma bam (md5, sha1, sha256) cua mot file de kiem tra toan ven hoac tim file trung."""
        algo = algorithm.strip().lower()
        if algo not in {"md5", "sha1", "sha256"}:
            raise ValueError("Chi ho tro algorithm: 'md5', 'sha1', hoac 'sha256'.")
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        h = hashlib.new(algo)
        with open(target, "rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        return {
            "path": target,
            "algorithm": algo,
            "hash": h.hexdigest(),
            "size_bytes": os.path.getsize(target),
        }

    @mcp.tool()
    def pc_find_large_files(
        directory: str = ".",
        min_size_mb: float = 50.0,
        max_results: int = 20,
    ) -> list[dict]:
        """Quet tim cac file co dung luong lon hon min_size_mb trong mot thu muc va thu muc con."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        min_bytes = int(min_size_mb * 1024 * 1024)
        found = []
        for curr, _, files in os.walk(root):
            for name in files:
                full = os.path.join(curr, name)
                try:
                    size = os.path.getsize(full)
                    if size >= min_bytes:
                        found.append({
                            "path": full,
                            "size_mb": round(size / (1024 * 1024), 2),
                        })
                except OSError:
                    continue
        found.sort(key=lambda x: x["size_mb"], reverse=True)
        return found[: max(1, min(max_results, 100))]

    @mcp.tool()
    def pc_get_folder_size(path: str = ".") -> dict:
        """Tinh tong dung luong (MB/GB), tong so file va so thu muc con cua mot thu muc."""
        root = os.path.abspath(os.path.expanduser(path))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        total_bytes = 0
        file_count = 0
        dir_count = 0
        for _, dirs, files in os.walk(root):
            dir_count += len(dirs)
            for name in files:
                file_count += 1
                try:
                    total_bytes += os.path.getsize(os.path.join(_, name))
                except OSError:
                    continue
        return {
            "path": root,
            "file_count": file_count,
            "dir_count": dir_count,
            "size_mb": round(total_bytes / (1024 * 1024), 2),
            "size_gb": round(total_bytes / (1024**3), 3),
        }

    @mcp.tool()
    def pc_tail_file(file_path: str, lines: int = 50) -> str:
        """Doc N dong cuoi cung cua mot file log/van ban lon ma khong can tai toan bo file."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        limit = max(1, min(lines, 500))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            last_lines = deque(f, maxlen=limit)
        return "".join(last_lines)

    @mcp.tool()
    def pc_get_env_vars(filter_name: str = "") -> dict:
        """Xem danh sach bien moi truong tren Windows (co loc theo ten, tu dong an gia tri nhay cam)."""
        flt = filter_name.strip().lower()
        sensitive = ("key", "token", "secret", "password", "passwd", "auth", "cred")
        result = {}
        for k, v in sorted(os.environ.items()):
            if flt and flt not in k.lower():
                continue
            if any(word in k.lower() for word in sensitive):
                result[k] = "***REDACTED***"
            else:
                result[k] = v[:200]
        return result

    @mcp.tool()
    def pc_list_installed_apps(filter_name: str = "", limit: int = 40) -> list[str]:
        """Liet ke ten cac phan mem da cai dat tren Windows (co the loc theo tu khoa filter_name)."""
        ps = (
            "$paths = @("
            "'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',"
            "'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',"
            "'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*');"
            "Get-ItemProperty $paths -ErrorAction SilentlyContinue | "
            "Where-Object { $_.DisplayName } | "
            "Select-Object -ExpandProperty DisplayName -Unique | Sort-Object"
        )
        completed = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=20,
        )
        apps = [line.strip() for line in completed.stdout.splitlines() if line.strip()]
        if filter_name.strip():
            flt = filter_name.strip().lower()
            apps = [a for a in apps if flt in a.lower()]
        return apps[: max(1, min(limit, 200))]

    @mcp.tool()
    def pc_resize_or_convert_image(
        input_path: str,
        output_path: str,
        max_width: int = 0,
        max_height: int = 0,
        quality: int = 85,
    ) -> dict:
        """Doi kich thuoc, nen hoac chuyen dinh dang anh (PNG, JPG, WEBP) tren may tinh."""
        src = os.path.abspath(os.path.expanduser(input_path))
        dst = os.path.abspath(os.path.expanduser(output_path))
        if not os.path.isfile(src):
            raise FileNotFoundError(f"Khong tim thay file anh: {src}")
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with Image.open(src) as img:
            orig_size = (img.width, img.height)
            if max_width > 0 or max_height > 0:
                tw = max_width if max_width > 0 else img.width
                th = max_height if max_height > 0 else img.height
                img.thumbnail((tw, th))
            if dst.lower().endswith((".jpg", ".jpeg")) and img.mode in {"RGBA", "P"}:
                img = img.convert("RGB")
            img.save(dst, quality=max(10, min(quality, 100)))
            new_size = (img.width, img.height)
        return {
            "output_path": dst,
            "original_size": orig_size,
            "new_size": new_size,
            "output_kb": round(os.path.getsize(dst) / 1024, 1),
        }

    @mcp.tool()
    def pc_ping_host(host: str = "8.8.8.8", count: int = 4) -> dict:
        """Kiem tra ket noi mang va do tre (ping) toi mot domain hoac dia chi IP."""
        n = max(1, min(count, 10))
        completed = subprocess.run(
            ["ping", "-n", str(n), host],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=20,
        )
        return {
            "host": host,
            "reachable": completed.returncode == 0,
            "output": completed.stdout[:3000],
        }
