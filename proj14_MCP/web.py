import asyncio
import os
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
    return JSONResponse({
        "ready": True,
        "error": None,
        "model": llm.model,
        "total_servers": len(servers),
        "total_tools": len(mcp.tools_schema),
        "servers": servers,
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

    agent: MCPAgent = request.app.state.agent
    lock: asyncio.Lock = request.app.state.chat_lock

    async with lock:
        prev_len = len(agent.history)
        try:
            result = await agent.chat_with_trace(message)
            return JSONResponse(result)
        except Exception as exc:
            del agent.history[prev_len:]
            print(f"[ERROR] Chat loi: {exc}")
            return JSONResponse({"error": str(exc)}, status_code=500)


async def api_reset(request: Request):
    if request.app.state.ready and request.app.state.agent is not None:
        async with request.app.state.chat_lock:
            request.app.state.agent.reset()
    return JSONResponse({"ok": True})


routes = [
    Route("/", index, methods=["GET"]),
    Route("/api/status", api_status, methods=["GET"]),
    Route("/api/chat", api_chat, methods=["POST"]),
    Route("/api/reset", api_reset, methods=["POST"]),
]

app = Starlette(routes=routes, lifespan=lifespan)

if __name__ == "__main__":
    host = os.getenv("WEB_HOST", "127.0.0.1")
    port = int(os.getenv("WEB_PORT", "8500"))
    print(f"[INFO] Mo giao dien MCP Agent Hub tai: http://{host}:{port}", flush=True)
    uvicorn.run(app, host=host, port=port)
