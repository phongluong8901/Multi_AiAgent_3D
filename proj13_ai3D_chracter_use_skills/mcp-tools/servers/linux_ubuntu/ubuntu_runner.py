"""Chỉ chạy lệnh có sẵn trong danh mục. Không nhận lệnh shell từ MCP."""
import os
import re
from pathlib import Path
import shlex
import subprocess
import sys
from threading import Thread

TOKEN = re.compile(r"[A-Za-z0-9][A-Za-z0-9_+.:@-]{0,180}")
CAP = 48000


def run(argv: list[str], target: str, text: str | None = None) -> dict:
    if target not in ("local", "wsl", "preview"):
        raise ValueError("target phải là local, wsl hoặc preview")
    result = {"command": shlex.join(argv), "target": target, "executed": False}
    if target == "preview":
        return result
    if target == "wsl":
        if sys.platform != "win32":
            return dict(result, error="Chỉ dùng wsl trên Windows")
        wsl = Path(os.environ["SystemRoot"]) / "System32" / "wsl.exe"
        argv = [str(wsl), "--exec", "/usr/bin/env", "LC_ALL=C", "SYSTEMD_PAGER=cat",
                "PATH=/usr/sbin:/usr/bin:/sbin:/bin", *argv]
    elif not sys.platform.startswith("linux"):
        return dict(result, error="Cần Linux. Trên Windows chọn target=wsl hoặc preview.")
    env = os.environ.copy()
    if sys.platform != "win32":
        env.update(PATH="/usr/sbin:/usr/bin:/sbin:/bin", LC_ALL="C", SYSTEMD_PAGER="cat")
    try:
        proc = subprocess.Popen(argv, stdin=subprocess.DEVNULL if text is None else subprocess.PIPE,
                                stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT, env=env, cwd=os.path.abspath(os.sep),
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except OSError as exc:
        return dict(result, error=str(exc))
    # Đọc hết ống để tránh deadlock, chỉ giữ phần đầu trong bộ nhớ.
    output = bytearray()

    def drain():
        with proc.stdout as stream:
            while block := stream.read(8192):
                output.extend(block[:max(0, CAP + 1 - len(output))])

    worker = Thread(target=drain, daemon=True)
    worker.start()
    if text is not None:
        # Chỉ đưa dữ liệu qua stdin, không nội suy nội dung vào câu lệnh.
        def feed():
            try:
                with proc.stdin as stream:
                    stream.write(text.encode("utf-8"))
            except BrokenPipeError:
                pass

        Thread(target=feed, daemon=True).start()
    try:
        proc.wait(timeout=12)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait()
        result["error"] = "Quá thời gian 12 giây"
    worker.join(timeout=1)
    raw = bytes(output[:CAP])
    encoding = "utf-16le" if target == "wsl" and b"\x00" in raw[:100] else "utf-8"
    result.update(executed=True, returncode=proc.returncode, output=raw.decode(encoding, "replace").strip(),
                  truncated=len(output) > CAP or worker.is_alive())
    return result


def token(value: str) -> str:
    if not TOKEN.fullmatch(value):
        raise ValueError("Cần tên không có khoảng trắng, đường dẫn hay tùy chọn lệnh")
    return value

