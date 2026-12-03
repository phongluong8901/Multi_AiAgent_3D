import json
import os
import re
import shutil
import subprocess
import tempfile
import time
import urllib.error
import urllib.request

TOOL_SCHEMA = {
    "name": "skill_chrome_cdp_session_bridge",
    "description": "Launch Chrome with remote debugging port (default 9222), list live open Chrome tabs via CDP /json/list, filter page targets by URL/title, parse targets JSON, and build CDP JSON-RPC payloads.",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "launch_debug_chrome",
                    "list_live_tabs",
                    "parse_targets_json",
                    "build_cdp_rpc_payload",
                    "build_launch_debug_cmd",
                    "filter_page_targets"
                ],
                "description": "Use launch_debug_chrome to start Chrome on port 9222, list_live_tabs to fetch live tabs from http://127.0.0.1:<port>/json/list."
            },
            "targets_json": {"type": "string"},
            "targets": {"type": "array", "items": {"type": "object"}},
            "url_pattern": {"type": "string"},
            "title_pattern": {"type": "string"},
            "method": {"type": "string"},
            "params": {"type": "object"},
            "id": {"type": "integer"},
            "port": {"type": "integer"},
            "user_data_dir": {"type": "string"},
            "headless": {"type": "boolean"},
            "dry_run": {"type": "boolean"}
        },
        "required": ["action"]
    }
}

def _find_chrome_executable() -> str:
    candidates = [
        shutil.which("chrome"),
        shutil.which("chrome.exe"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        os.path.join(os.environ.get("LOCALAPPDATA", ""), r"Google\Chrome\Application\chrome.exe"),
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return ""

def _fetch_cdp_targets(port: int = 9222, timeout: float = 2.0) -> list:
    url = f"http://127.0.0.1:{int(port)}/json/list"
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
    data = json.loads(raw)
    return data if isinstance(data, list) else []

def list_live_tabs(port: int = 9222, url_pattern: str = "", title_pattern: str = "") -> dict:
    try:
        targets = _fetch_cdp_targets(port=port, timeout=2.5)
    except Exception as e:
        return {
            "ok": False,
            "port": int(port),
            "error": f"Cannot reach Chrome CDP on http://127.0.0.1:{int(port)}/json/list ({e}). Call action='launch_debug_chrome' with port={int(port)} first."
        }
    pages = []
    for t in targets:
        if t.get("type") != "page":
            continue
        t_url = str(t.get("url", ""))
        t_title = str(t.get("title", ""))
        if url_pattern and not re.search(url_pattern, t_url, re.IGNORECASE):
            continue
        if title_pattern and not re.search(title_pattern, t_title, re.IGNORECASE):
            continue
        pages.append({
            "id": t.get("id", ""),
            "title": t_title,
            "url": t_url,
            "webSocketDebuggerUrl": t.get("webSocketDebuggerUrl", ""),
        })
    return {"ok": True, "port": int(port), "count": len(pages), "tabs": pages, "targets": pages}

def launch_debug_chrome(port: int = 9222, user_data_dir: str = "", headless: bool = False, dry_run: bool = False) -> dict:
    p = int(port or 9222)
    profile_dir = (user_data_dir or "").strip() or os.path.join(tempfile.gettempdir(), f"duck_chrome_cdp_{p}")
    chrome_exe = _find_chrome_executable()
    if not chrome_exe:
        return {"ok": False, "error": "Chrome/Edge executable not found on this Windows machine."}
    cmd = [
        chrome_exe,
        f"--remote-debugging-port={p}",
        f"--user-data-dir={profile_dir}",
        "--no-first-run",
        "--no-default-browser-check",
    ]
    if headless:
        cmd.append("--headless=new")
    if dry_run:
        return {"ok": True, "dry_run": True, "port": p, "command": " ".join(cmd)}

    # Check if already listening
    try:
        existing = _fetch_cdp_targets(port=p, timeout=1.0)
        pages = [t for t in existing if t.get("type") == "page"]
        return {
            "ok": True,
            "already_running": True,
            "port": p,
            "count": len(pages),
            "tabs": [{"id": t.get("id", ""), "title": t.get("title", ""), "url": t.get("url", "")} for t in pages],
        }
    except Exception:
        pass

    os.makedirs(profile_dir, exist_ok=True)
    creationflags = 0
    if os.name == "nt":
        creationflags = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
    try:
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=creationflags,
        )
    except Exception as e:
        return {"ok": False, "error": f"Failed to launch Chrome: {e}"}

    deadline = time.time() + 6.0
    while time.time() < deadline:
        time.sleep(0.35)
        try:
            targets = _fetch_cdp_targets(port=p, timeout=1.0)
            pages = [t for t in targets if t.get("type") == "page"]
            return {
                "ok": True,
                "launched": True,
                "pid": proc.pid,
                "port": p,
                "profile_dir": profile_dir,
                "count": len(pages),
                "tabs": [{"id": t.get("id", ""), "title": t.get("title", ""), "url": t.get("url", "")} for t in pages],
            }
        except Exception:
            continue

    return {
        "ok": False,
        "pid": proc.pid,
        "port": p,
        "error": f"Launched Chrome (PID {proc.pid}) but CDP port {p} did not respond within 6s.",
    }

def execute(action: str = '', **kwargs) -> dict:
    if action == "launch_debug_chrome":
        return launch_debug_chrome(
            port=int(kwargs.get("port", 9222) or 9222),
            user_data_dir=str(kwargs.get("user_data_dir", "") or ""),
            headless=bool(kwargs.get("headless", False)),
            dry_run=bool(kwargs.get("dry_run", False)),
        )
    elif action == "list_live_tabs":
        return list_live_tabs(
            port=int(kwargs.get("port", 9222) or 9222),
            url_pattern=str(kwargs.get("url_pattern", "") or ""),
            title_pattern=str(kwargs.get("title_pattern", "") or ""),
        )
    elif action == "parse_targets_json":
        return parse_targets_json(kwargs.get("targets_json", ""))
    elif action == "filter_page_targets":
        return filter_page_targets(kwargs.get("targets", []), kwargs.get("url_pattern", ""), kwargs.get("title_pattern", ""))
    elif action == "build_cdp_rpc_payload":
        return build_cdp_rpc_payload(kwargs.get("method", ""), kwargs.get("params", {}), kwargs.get("id", 0))
    elif action == "build_launch_debug_cmd":
        return build_launch_debug_cmd(kwargs.get("port", 9222), kwargs.get("user_data_dir", ""), kwargs.get("headless", False), kwargs.get("dry_run", True))
    else:
        return {'ok': False, 'error': f'Unknown action: {action}'}

def parse_targets_json(targets_json: str) -> dict:
    try:
        targets = json.loads(targets_json)
        return {'ok': True, 'targets': targets}
    except json.JSONDecodeError:
        return {'ok': False, 'error': 'Invalid JSON payload'}

def filter_page_targets(targets: list, url_pattern: str, title_pattern: str) -> dict:
    filtered_targets = [
        target for target in targets
        if target.get("type") == "page" and
        re.search(url_pattern, target.get("url", "")) and
        re.search(title_pattern, target.get("title", ""))
    ]
    return {'ok': True, 'targets': filtered_targets}

def build_cdp_rpc_payload(method: str, params: dict, id: int) -> dict:
    if not method:
        return {'ok': False, 'error': 'Method is required'}
    payload = {
        "id": id,
        "method": method,
        "params": params
    }
    return {'ok': True, 'payload': payload}

def build_launch_debug_cmd(port: int, user_data_dir: str, headless: bool, dry_run: bool) -> dict:
    cmd = [
        "chrome",
        f"--remote-debugging-port={port}",
        f"--user-data-dir={user_data_dir}",
        "--disable-gpu",
        "--no-sandbox"
    ]
    if headless:
        cmd.append("--headless")
    if dry_run:
        return {'ok': True, 'command': ' '.join(cmd)}
    else:
        os.system(' '.join(cmd))
        return {'ok': True, 'message': 'Chrome launched'}
