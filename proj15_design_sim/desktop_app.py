"""
RoboCAD Studio — Native Windows PC Desktop Application Launcher.

Runs the FastAPI + OpenCascade + MuJoCo engineering engine in an embedded
background server thread (http://127.0.0.1:18472) and opens a GPU-accelerated
native Windows Edge WebView2 window (no browser tabs, no address bar, zero CORS,
native Windows Save File dialogs, and clean shutdown on window close).

Usage:
    engines\\.venv\\Scripts\\python.exe desktop_app.py          # Production desktop app
    engines\\.venv\\Scripts\\python.exe desktop_app.py --dev    # Connect to Vite dev server (1420)
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
DIST_DIR = BASE_DIR / "apps" / "desktop" / "dist"
EXPORTS_DIR = BASE_DIR / "workspace" / "exports"
DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 18472

if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))


def _is_port_open(host: str, port: int, timeout: float = 0.25) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(timeout)
        return s.connect_ex((host, port)) == 0


def _pick_server_port(preferred: int = DEFAULT_PORT) -> tuple[int, bool]:
    """
    Reuse port 18472 if an up-to-date RoboCAD v3.6 server with `desktop_host` is already running.
    If port 18472 is occupied by an older instance or another app, pick a clean free port so the
    PC desktop app ALWAYS launches with the latest backend code without conflicts.
    """
    if _is_port_open(DEFAULT_HOST, preferred):
        try:
            with urllib.request.urlopen(f"http://{DEFAULT_HOST}:{preferred}/health", timeout=1.0) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                caps = set(data.get("capabilities") or [])
                required_caps = {
                    "desktop_host",
                    "mjcf_templates",
                    "slam_sandbox",
                    "ai_full_pipeline",
                    "gazebo_urdf_sdf_export",
                    "bom_excel_export",
                    "mesh_collision_3d",
                    "fem_3d_gmsh",
                }
                if required_caps.issubset(caps):
                    return preferred, True
        except Exception:
            pass
        # Preferred port holds an older or foreign server -> bind an ephemeral free port
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind((DEFAULT_HOST, 0))
            return int(s.getsockname()[1]), False
    return preferred, False


def _ensure_vite_dev_running(host: str = "127.0.0.1", port: int = 1420) -> subprocess.Popen[Any] | None:
    """In --dev mode, reuse an existing Vite server on 1420 or auto-start it so WebView2 never shows 'No internet'."""
    if _is_port_open(host, port):
        print(f"[INFO] Reusing active Vite dev server on http://{host}:{port}")
        return None
    npm_bin = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm_bin:
        raise RuntimeError("Khong tim thay npm de khoi dong Vite dev server.")
    print(f"[INFO] Starting Vite dev server on http://{host}:{port} ...")
    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0
    proc = subprocess.Popen(
        [npm_bin, "run", "dev", "--", "--host", host, "--port", str(port)],
        cwd=str(BASE_DIR / "apps" / "desktop"),
        creationflags=creationflags,
    )
    deadline = time.monotonic() + 20.0
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"Vite dev server thoat som (code={proc.returncode}).")
        if _is_port_open(host, port):
            print(f"[SUCCESS] Vite dev server ready on http://{host}:{port}")
            return proc
        time.sleep(0.2)
    proc.terminate()
    raise RuntimeError(f"Vite dev server khong khoi dong kip tren http://{host}:{port}")


def _ensure_frontend_built() -> None:
    index_html = DIST_DIR / "index.html"
    if index_html.is_file():
        return
    print("[INFO] Frontend dist/ not found. Building apps/desktop ...")
    npm_bin = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm_bin:
        raise RuntimeError("Khong tim thay npm de build giao dien apps/desktop.")
    subprocess.run([npm_bin, "run", "build"], cwd=str(BASE_DIR / "apps" / "desktop"), check=True)


def _start_embedded_server(host: str, port: int):
    import uvicorn
    from engines.server import app

    config = uvicorn.Config(app, host=host, port=port, log_level="warning")
    server = uvicorn.Server(config)
    # Prevent uvicorn from trying to install signal handlers inside worker thread
    server.install_signal_handlers = lambda: None  # type: ignore[method-assign]

    thread = threading.Thread(target=server.run, name="robocad-uvicorn", daemon=True)
    thread.start()

    deadline = time.monotonic() + 20.0
    health_url = f"http://{host}:{port}/health"
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(health_url, timeout=0.6) as resp:
                if resp.status == 200:
                    return server, thread
        except Exception:
            time.sleep(0.15)
    raise RuntimeError(f"Python Sidecar khong khoi dong kip tren {health_url}")


class DesktopBridge:
    """Exposed as `window.pywebview.api` inside the native PC desktop window."""

    def __init__(self, port: int, session_token: str = "") -> None:
        self._port = port
        self._session_token = session_token
        self._window: Any = None

    def attach_window(self, window: Any) -> None:
        self._window = window

    def get_runtime_info(self) -> dict[str, Any]:
        return {
            "mode": "desktop_pc",
            "engine": "Windows Edge WebView2 (GPU)",
            "port": self._port,
            "workspace": str(BASE_DIR / "workspace"),
            "session_token": self._session_token,
        }

    def open_folder(self, rel_path: str = "workspace/exports") -> dict[str, Any]:
        target = (BASE_DIR / rel_path).resolve()
        if not str(target).startswith(str(BASE_DIR.resolve())):
            return {"ok": False, "error": "Invalid path"}
        target.mkdir(parents=True, exist_ok=True)
        if sys.platform == "win32":
            os.startfile(str(target))  # type: ignore[attr-defined]
        elif sys.platform == "darwin":
            subprocess.Popen(["open", str(target)])
        else:
            subprocess.Popen(["xdg-open", str(target)])
        return {"ok": True, "path": str(target)}

    def save_file_base64(self, filename: str, content_base64: str) -> dict[str, Any]:
        import webview

        raw = base64.b64decode(content_base64)
        EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
        safe_name = Path(filename).name or "export.bin"
        ext = Path(safe_name).suffix.lower()
        filter_map = {
            ".stl": ("3D Mesh STL (*.stl)",),
            ".dxf": ("AutoCAD DXF (*.dxf)",),
            ".svg": ("Vector Drawing SVG (*.svg)",),
            ".csv": ("Excel BOM CSV (*.csv)",),
            ".xlsx": ("Excel Workbook (*.xlsx)",),
            ".json": ("RoboCAD Project (*.robocad.json;*.json)",),
        }
        file_types = filter_map.get(ext, ("All files (*.*)",))

        if self._window is not None:
            dialog_mode = getattr(webview, "FileDialog", None)
            save_kind = dialog_mode.SAVE if dialog_mode is not None else webview.SAVE_DIALOG
            chosen = self._window.create_file_dialog(
                save_kind,
                directory=str(EXPORTS_DIR),
                save_filename=safe_name,
                file_types=file_types,
            )
            if not chosen:
                return {"ok": False, "cancelled": True}
            out_path = Path(chosen[0] if isinstance(chosen, (list, tuple)) else chosen)
        else:
            out_path = EXPORTS_DIR / safe_name

        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(raw)
        return {"ok": True, "path": str(out_path), "size_bytes": len(raw)}


def _launch_edge_app_fallback(url: str) -> None:
    edge_candidates = [
        Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
    ]
    edge = next((p for p in edge_candidates if p.is_file()), None)
    if edge is None:
        import webbrowser

        webbrowser.open(url)
        return
    print(f"[INFO] Opening Edge App Window: {url}")
    proc = subprocess.Popen(
        [
            str(edge),
            f"--app={url}",
            "--window-size=1480,920",
            "--disable-features=TranslateUI",
        ]
    )
    proc.wait()


def main() -> int:
    parser = argparse.ArgumentParser(description="RoboCAD Studio Native PC Desktop App")
    parser.add_argument("--dev", action="store_true", help="Connect window to Vite dev server at 127.0.0.1:1420")
    parser.add_argument("--debug", action="store_true", help="Enable WebView DevTools")
    parser.add_argument("--edge-fallback", action="store_true", help="Force Microsoft Edge App Window mode")
    args = parser.parse_args()

    vite_proc: subprocess.Popen[Any] | None = None
    if args.dev:
        vite_proc = _ensure_vite_dev_running(DEFAULT_HOST, 1420)
    else:
        _ensure_frontend_built()

    port, already_running = _pick_server_port(DEFAULT_PORT)
    server = None
    session_token = ""
    if already_running:
        print(f"[INFO] Reusing active RoboCAD Sidecar on http://{DEFAULT_HOST}:{port}")
    else:
        if args.dev:
            # In --dev mode, UI is served from Vite (127.0.0.1:1420) cross-origin to 18472,
            # so skip cookie-bound session token to avoid 401 on API calls.
            os.environ.pop("ROBOCAD_SESSION_TOKEN", None)
        else:
            session_token = secrets.token_urlsafe(24)
            os.environ["ROBOCAD_SESSION_TOKEN"] = session_token
        print(f"[INFO] Starting embedded RoboCAD Engineering Sidecar on http://{DEFAULT_HOST}:{port}")
        server, _thread = _start_embedded_server(DEFAULT_HOST, port)
        print(f"[SUCCESS] Sidecar ready on http://{DEFAULT_HOST}:{port}")

    target_url = "http://127.0.0.1:1420" if args.dev else f"http://{DEFAULT_HOST}:{port}/"

    try:
        if args.edge_fallback:
            _launch_edge_app_fallback(target_url)
            return 0

        try:
            import webview

            bridge = DesktopBridge(port=port, session_token=session_token)
            window = webview.create_window(
                title="RoboCAD Studio — CAD 2D/3D & Lắp ghép Robot",
                url=target_url,
                js_api=bridge,
                width=1480,
                height=920,
                min_size=(1100, 700),
                resizable=True,
                background_color="#080d19",
                text_select=False,
            )
            bridge.attach_window(window)
            print(f"[INFO] Launching Native Windows WebView2 window -> {target_url}")
            webview.start(gui="edgechromium", debug=args.debug)
        except Exception as exc:
            print(f"[WARN] WebView2 shell fallback ({exc}); launching Edge App Window...")
            _launch_edge_app_fallback(target_url)
    finally:
        if server is not None:
            print("[INFO] Shutting down embedded RoboCAD Engineering Sidecar...")
            server.should_exit = True
        if vite_proc is not None and vite_proc.poll() is None:
            print("[INFO] Shutting down Vite dev server...")
            try:
                if sys.platform == "win32":
                    subprocess.run(
                        ["taskkill", "/F", "/T", "/PID", str(vite_proc.pid)],
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                        check=False,
                    )
                else:
                    vite_proc.terminate()
            except Exception:
                vite_proc.terminate()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
