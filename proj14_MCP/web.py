import asyncio
import os
import socket
import subprocess
import sys
import time
from contextlib import asynccontextmanager
from dotenv import load_dotenv
import uvicorn
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import FileResponse, JSONResponse
from starlette.routing import Route

from src.core.agent import MCPAgent
from src.core.mcp_manager import MCPManager
from src.llm.gemini import GeminiProvider

load_dotenv()

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
INDEX_HTML = os.path.join(BASE_DIR, "web", "index.html")


async def _init_mcp_background(app: Starlette):
    mcp_manager = MCPManager(os.path.join(BASE_DIR, "mcp_servers.json"))
    app.state.mcp_manager = mcp_manager
    print("[INFO] Dang ket noi cac MCP server o nen...")
    try:
        await mcp_manager.connect_all()
        llm = GeminiProvider()
        agent = MCPAgent(llm, mcp_manager)
        app.state.llm = llm
        app.state.agent = agent
        app.state.ready = True
        app.state.init_error = None
        print(
            f"[SUCCESS] Da ket noi {len(mcp_manager.sessions)} MCP server, "
            f"tong {len(mcp_manager.tools_schema)} tools."
        )
    except Exception as exc:
        app.state.init_error = str(exc)
        print(f"[ERROR] Loi khi khoi tao MCP server: {exc}")


@asynccontextmanager
async def lifespan(app: Starlette):
    app.state.mcp_manager = None
    app.state.llm = None
    app.state.agent = None
    app.state.ready = False
    app.state.init_error = None
    app.state.chat_lock = asyncio.Lock()

    init_task = asyncio.create_task(_init_mcp_background(app))
    try:
        yield
    finally:
        if not init_task.done():
            init_task.cancel()
            try:
                await init_task
            except asyncio.CancelledError:
                pass
        if app.state.mcp_manager is not None:
            print("[INFO] Dang dong ket noi cac MCP server...")
            await app.state.mcp_manager.close()
        for pname, info in list(RUNNING_APPS.items()):
            proc = info.get("proc")
            if proc and proc.poll() is None:
                print(f"[INFO] Dang dung app con: {pname}")
                proc.terminate()
        RUNNING_APPS.clear()


async def index(request: Request):
    return FileResponse(INDEX_HTML)


async def api_status(request: Request):
    if request.app.state.init_error:
        return JSONResponse({
            "ready": False,
            "error": request.app.state.init_error,
            "model": "",
            "total_servers": 0,
            "total_tools": 0,
            "servers": [],
        })

    if not request.app.state.ready:
        mcp: MCPManager | None = request.app.state.mcp_manager
        connected = len(mcp.sessions) if mcp else 0
        loaded_tools = len(mcp.tools_schema) if mcp else 0
        return JSONResponse({
            "ready": False,
            "error": None,
            "model": os.getenv("GEMINI_MODEL", "gemini-3.5-flash"),
            "total_servers": connected,
            "total_tools": loaded_tools,
            "servers": [],
        })

    mcp: MCPManager = request.app.state.mcp_manager
    llm: GeminiProvider = request.app.state.llm

    grouped: dict[str, list[dict]] = {name: [] for name in mcp.sessions.keys()}
    for tool in mcp.tools_schema:
        srv = mcp.tool_to_server.get(tool["name"], "unknown")
        grouped.setdefault(srv, []).append({
            "name": tool["name"],
            "description": tool.get("description", ""),
        })

    servers = [
        {
            "name": name,
            "tool_count": len(tools),
            "tools": tools,
        }
        for name, tools in grouped.items()
    ]
    default_models = [
        llm.model,
        "gemini-2.5-flash",
        "gemini-2.5-pro",
        "gemini-2.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.5-flash-lite",
    ]
    available_models = list(dict.fromkeys(m for m in default_models if m))

    return JSONResponse({
        "ready": True,
        "error": None,
        "model": llm.model,
        "available_models": available_models,
        "total_servers": len(servers),
        "total_tools": len(mcp.tools_schema),
        "servers": servers,
        "session_usage": dict(request.app.state.agent.session_usage),
    })


async def api_chat(request: Request):
    if not request.app.state.ready:
        return JSONResponse(
            {"error": "Cac MCP server dang khoi dong, vui long cho vai giay roi thu lai."},
            status_code=503,
        )

    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"error": "JSON khong hop le."}, status_code=400)

    message = str(body.get("message", "")).strip()
    if not message:
        return JSONResponse({"error": "Tin nhan khong duoc de trong."}, status_code=400)

    active_servers = body.get("active_servers")
    if isinstance(active_servers, list):
        active_servers = [str(s) for s in active_servers]
    else:
        active_servers = None
    auto_route = bool(body.get("auto_route", True))
    try:
        max_tools = max(5, min(int(body.get("max_tools", 20)), 120))
    except (TypeError, ValueError):
        max_tools = 20
    model_override = str(body.get("model", "") or "").strip() or None

    agent: MCPAgent = request.app.state.agent
    lock: asyncio.Lock = request.app.state.chat_lock

    async with lock:
        prev_len = len(agent.history)
        try:
            result = await agent.chat_with_trace(
                message,
                active_servers=active_servers,
                auto_route=auto_route,
                max_tools=max_tools,
                model_override=model_override,
            )
            return JSONResponse(result)
        except Exception as exc:
            del agent.history[prev_len:]
            err_str = str(exc)
            print(f"[ERROR] Chat loi: {err_str}")
            if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
                return JSONResponse(
                    {
                        "error": (
                            "Vuot han muc token/phut cua Gemini Free Tier (429 RESOURCE_EXHAUSTED). "
                            "Hay bat 'Auto chon tool' hoac bo tich bot MCP server khong can thiet o sidebar, "
                            "sau do cho ~45 giay roi thu lai."
                        )
                    },
                    status_code=429,
                )
            return JSONResponse({"error": err_str}, status_code=500)


async def api_reset(request: Request):
    if request.app.state.ready and request.app.state.agent is not None:
        async with request.app.state.chat_lock:
            request.app.state.agent.reset()
    return JSONResponse({"ok": True})


PREVIEW_IGNORE_DIRS = {
    ".venv", ".git", "__pycache__", "node_modules", "servers", "src", "skills", "web",
    "output_web_product", "screenshots",
}

OUTPUT_WEB_DIR = os.path.join(BASE_DIR, "output_web_product")
os.makedirs(OUTPUT_WEB_DIR, exist_ok=True)

RUNNING_APPS: dict[str, dict] = {}


def _resolve_project_dir(project: str) -> str | None:
    """Resolve project folder prioritizing output_web_product/<project>, with fallback to BASE_DIR/<project>."""
    if not project or project in PREVIEW_IGNORE_DIRS or project.startswith(".") or "/" in project or "\\" in project:
        return None
    cand_out = os.path.abspath(os.path.join(OUTPUT_WEB_DIR, project))
    if os.path.commonpath([OUTPUT_WEB_DIR, cand_out]) == OUTPUT_WEB_DIR and os.path.isdir(cand_out):
        return cand_out
    cand_root = os.path.abspath(os.path.join(BASE_DIR, project))
    if os.path.commonpath([BASE_DIR, cand_root]) == BASE_DIR and os.path.isdir(cand_root):
        return cand_root
    return None


def _find_free_port(start: int = 8101, end: int = 8199) -> int:
    for port in range(start, end + 1):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", port)) != 0:
                return port
    raise RuntimeError("Khong tim thay cong trong trong dai 8101-8199.")


def _detect_py_backend(proj_dir: str) -> str | None:
    for fname in ("backend.py", "main.py", "app.py", "server.py"):
        fp = os.path.join(proj_dir, fname)
        if os.path.isfile(fp):
            try:
                head = open(fp, "r", encoding="utf-8", errors="replace").read(4000)
                if "FastAPI" in head or "Starlette" in head:
                    return f"{fname[:-3]}:app"
            except Exception:
                pass
    return None


async def api_previews(request: Request):
    projects = []
    seen_names: set[str] = set()
    scan_roots = [OUTPUT_WEB_DIR, BASE_DIR]
    for root_dir in scan_roots:
        if not os.path.isdir(root_dir):
            continue
        for entry in sorted(os.scandir(root_dir), key=lambda e: e.name.lower()):
            if not entry.is_dir() or entry.name in PREVIEW_IGNORE_DIRS or entry.name.startswith("."):
                continue
            if entry.name in seen_names:
                continue
            html_files = sorted(
                f.name for f in os.scandir(entry.path)
                if f.is_file() and f.name.lower().endswith(".html")
            )
            sub_html = []
            for sub in ("public", "frontend"):
                sub_dir = os.path.join(entry.path, sub)
                if os.path.isdir(sub_dir):
                    sub_html.extend(sorted(
                        f"{sub}/{f.name}" for f in os.scandir(sub_dir)
                        if f.is_file() and f.name.lower().endswith(".html")
                    ))
            all_html = html_files + sub_html
            py_entry = _detect_py_backend(entry.path)

            if not all_html and not py_entry:
                continue

            seen_names.add(entry.name)
            run_info = RUNNING_APPS.get(entry.name)
            is_running = bool(run_info and run_info["proc"].poll() is None)
            if run_info and not is_running:
                RUNNING_APPS.pop(entry.name, None)

            main_file = "index.html" if "index.html" in all_html else (all_html[0] if all_html else "")
            projects.append({
                "name": entry.name,
                "kind": "fullstack" if py_entry else "static",
                "entry": py_entry,
                "running": is_running,
                "live_url": run_info["url"] if is_running else None,
                "port": run_info["port"] if is_running else None,
                "main_url": f"/preview/{entry.name}/{main_file}" if main_file else None,
                "files": [
                    {"name": fn, "url": f"/preview/{entry.name}/{fn}"}
                    for fn in all_html
                ],
            })
    # Also detect standalone .html files in output_web_product or workspace root
    for rdir in (OUTPUT_WEB_DIR, BASE_DIR):
        if not os.path.isdir(rdir):
            continue
        root_htmls = sorted(
            f.name for f in os.scandir(rdir)
            if f.is_file() and f.name.lower().endswith(".html") and not f.name.startswith(".")
        )
        for rname in root_htmls:
            if rname in seen_names:
                continue
            seen_names.add(rname)
            projects.append({
                "name": rname,
                "kind": "static",
                "entry": None,
                "running": False,
                "live_url": None,
                "port": None,
                "main_url": f"/preview/{rname}",
                "files": [{"name": rname, "url": f"/preview/{rname}"}],
            })
    return JSONResponse({"projects": projects})


async def api_launch_app(request: Request):
    project = request.path_params.get("project", "")
    proj_root = _resolve_project_dir(project)
    if not proj_root:
        return JSONResponse({"error": "Khong tim thay thu muc du an hop le."}, status_code=404)

    existing = RUNNING_APPS.get(project)
    if existing and existing["proc"].poll() is None:
        return JSONResponse({"ok": True, "url": existing["url"], "port": existing["port"], "reused": True})

    py_entry = _detect_py_backend(proj_root)
    if not py_entry:
        return JSONResponse({"error": "Khong tim thay backend FastAPI/Starlette trong thu muc nay."}, status_code=400)

    def _start_sync() -> dict:
        import importlib.metadata
        import re

        # Smart dependency check: only pip-install packages from requirements.txt that are missing
        req_file = os.path.join(proj_root, "requirements.txt")
        if os.path.isfile(req_file):
            missing_pkgs = []
            for raw_line in open(req_file, "r", encoding="utf-8", errors="ignore"):
                line = raw_line.split("#", 1)[0].strip()
                if not line or line.startswith("-"):
                    continue
                pkg_name = re.split(r"[=<>!~;\[\s]", line, maxsplit=1)[0].strip()
                if not pkg_name:
                    continue
                try:
                    importlib.metadata.distribution(pkg_name)
                except importlib.metadata.PackageNotFoundError:
                    missing_pkgs.append(line)
            if missing_pkgs:
                print(f"[INFO] Dang cai thu vien con thieu cho {project}: {missing_pkgs}")
                subprocess.run(
                    [sys.executable, "-m", "pip", "install", "-q", *missing_pkgs],
                    cwd=proj_root,
                    timeout=180,
                )

        def _spawn_and_wait() -> dict:
            port = _find_free_port(8101, 8199)
            log_path = os.path.join(proj_root, ".server.log")
            log_f = open(log_path, "w", encoding="utf-8")
            proc = subprocess.Popen(
                [sys.executable, "-m", "uvicorn", py_entry, "--host", "127.0.0.1", "--port", str(port)],
                cwd=proj_root,
                stdout=log_f,
                stderr=subprocess.STDOUT,
            )
            log_f.close()
            deadline = time.time() + 45.0
            while time.time() < deadline:
                if proc.poll() is not None:
                    full_log = open(log_path, "r", encoding="utf-8", errors="replace").read()
                    lines = [ln for ln in full_log.splitlines() if ln.strip()]
                    err_summary = "\n".join(lines[-8:]) if lines else full_log[-600:]
                    raise RuntimeError(f"Backend thoat som (code {proc.returncode}):\n{err_summary}")
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                    if s.connect_ex(("127.0.0.1", port)) == 0:
                        url = f"http://127.0.0.1:{port}"
                        RUNNING_APPS[project] = {"proc": proc, "port": port, "url": url}
                        return {"ok": True, "url": url, "port": port, "reused": False}
                time.sleep(0.25)
            proc.terminate()
            raise RuntimeError("Qua thoi gian cho khoi dong backend (45s).")

        pkg_map = {
            "dotenv": "python-dotenv",
            "cv2": "opencv-python-headless",
            "PIL": "pillow",
            "bs4": "beautifulsoup4",
            "yaml": "pyyaml",
            "jwt": "pyjwt",
            "sklearn": "scikit-learn",
            "multipart": "python-multipart",
            "fitz": "pymupdf",
        }
        installed_tried: set[str] = set()
        for _attempt in range(5):
            try:
                return _spawn_and_wait()
            except RuntimeError as first_err:
                m = re.search(r"No module named ['\"]([A-Za-z0-9_.-]+)['\"]", str(first_err))
                if not m:
                    raise
                missing_mod = m.group(1).split(".")[0]
                install_name = pkg_map.get(missing_mod, missing_mod)
                if install_name in installed_tried:
                    raise
                installed_tried.add(install_name)
                print(f"[INFO] Phat hien thieu module '{missing_mod}', dang tu dong cai '{install_name}'...")
                inst = subprocess.run([sys.executable, "-m", "pip", "install", "-q", install_name], cwd=proj_root, timeout=300)
                if inst.returncode != 0:
                    raise
        return _spawn_and_wait()

    try:
        res = await asyncio.to_thread(_start_sync)
        print(f"[SUCCESS] Da khoi dong fullstack app '{project}' tai {res['url']}")
        return JSONResponse(res)
    except Exception as exc:
        print(f"[ERROR] Loi khoi dong '{project}': {exc}")
        return JSONResponse({"error": str(exc)}, status_code=500)


async def api_stop_app(request: Request):
    project = request.path_params.get("project", "")
    info = RUNNING_APPS.pop(project, None)
    if info and info["proc"].poll() is None:
        info["proc"].terminate()
        try:
            info["proc"].wait(timeout=3)
        except Exception:
            info["proc"].kill()
    return JSONResponse({"ok": True, "stopped": project})


async def api_get_project_env(request: Request):
    project = request.path_params.get("project", "")
    proj_root = _resolve_project_dir(project)
    if not proj_root:
        return JSONResponse({"error": "Khong tim thay thu muc du an hop le."}, status_code=404)
    env_path = os.path.join(proj_root, ".env")
    ex_path = os.path.join(proj_root, ".env.example")
    content = ""
    if os.path.isfile(env_path):
        content = open(env_path, "r", encoding="utf-8", errors="replace").read()
    elif os.path.isfile(ex_path):
        content = open(ex_path, "r", encoding="utf-8", errors="replace").read()
    return JSONResponse({"project": project, "has_env": os.path.isfile(env_path), "content": content})


async def api_save_project_env(request: Request):
    project = request.path_params.get("project", "")
    proj_root = _resolve_project_dir(project)
    if not proj_root:
        return JSONResponse({"error": "Khong tim thay thu muc du an hop le."}, status_code=404)
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"error": "JSON khong hop le."}, status_code=400)
    content = str(body.get("content", ""))
    env_path = os.path.join(proj_root, ".env")
    with open(env_path, "w", encoding="utf-8") as f:
        f.write(content.strip() + ("\n" if content.strip() else ""))
    return JSONResponse({"ok": True, "project": project, "saved_to": env_path})


PREVIEW_ROOT_ASSET_EXTS = {".html", ".htm", ".css", ".js", ".json", ".svg", ".png", ".jpg", ".jpeg", ".webp", ".ico"}


async def preview_static(request: Request):
    project = request.path_params.get("project", "")
    rel_path = request.path_params.get("file_path", "")
    if not project or project.startswith(".") or "/" in project or "\\" in project:
        return JSONResponse({"error": "Thu muc khong hop le."}, status_code=403)
    # Handle /preview/output_web_product/<app>/<file> transparently
    if project == "output_web_product" and rel_path:
        parts = rel_path.split("/", 1)
        project = parts[0]
        rel_path = parts[1] if len(parts) > 1 else ""
    if project in PREVIEW_IGNORE_DIRS:
        return JSONResponse({"error": "Thu muc khong hop le."}, status_code=403)
    # Support standalone HTML/web asset files in output_web_product/ or workspace root
    if not rel_path:
        for base_dir in (OUTPUT_WEB_DIR, BASE_DIR):
            cand_file = os.path.abspath(os.path.join(base_dir, project))
            if os.path.commonpath([base_dir, cand_file]) == base_dir and os.path.isfile(cand_file):
                if os.path.splitext(cand_file)[1].lower() not in PREVIEW_ROOT_ASSET_EXTS:
                    return JSONResponse({"error": "Khong duoc phep xem truoc loai file nay."}, status_code=403)
                return FileResponse(cand_file)
    proj_root = _resolve_project_dir(project)
    if not proj_root:
        return JSONResponse({"error": "Khong tim thay thu muc du an."}, status_code=404)
    rel_path = rel_path or "index.html"
    target = os.path.abspath(os.path.join(proj_root, rel_path))
    if os.path.commonpath([proj_root, target]) != proj_root or not os.path.isfile(target):
        return JSONResponse({"error": "Khong tim thay file preview."}, status_code=404)
    return FileResponse(target)


routes = [
    Route("/", index, methods=["GET"]),
    Route("/api/status", api_status, methods=["GET"]),
    Route("/api/chat", api_chat, methods=["POST"]),
    Route("/api/reset", api_reset, methods=["POST"]),
    Route("/api/previews", api_previews, methods=["GET"]),
    Route("/api/launch/{project:str}", api_launch_app, methods=["POST"]),
    Route("/api/stop/{project:str}", api_stop_app, methods=["POST"]),
    Route("/api/project-env/{project:str}", api_get_project_env, methods=["GET"]),
    Route("/api/project-env/{project:str}", api_save_project_env, methods=["POST"]),
    Route("/preview/{project:str}", preview_static, methods=["GET"]),
    Route("/preview/{project:str}/{file_path:path}", preview_static, methods=["GET"]),
]

app = Starlette(routes=routes, lifespan=lifespan)

if __name__ == "__main__":
    host = os.getenv("WEB_HOST", "127.0.0.1")
    port = int(os.getenv("WEB_PORT", "8000"))
    print(f"[INFO] Mo giao dien MCP Agent Hub tai: http://{host}:{port}")
    uvicorn.run(app, host=host, port=port)
