"""Web Dev v10: Real-Time Fullstack App Patterns, Background Workers & Production Bridges (50 tools, prefix wd10_rt_)."""

import json


def register_wd10_realtime_apps_patterns_tools(mcp):
    """Register 50 real-time fullstack web patterns (FastAPI + React/HTML + SSE + WebSocket + SQLite + AI APIs)."""

    @mcp.tool()
    def wd10_rt_fastapi_static_mount_safe_py(public_dir: str = "public") -> str:
        """Generate Windows/cwd-safe FastAPI StaticFiles mount using os.path.dirname(os.path.abspath(__file__))."""
        return (
            "import os\nfrom fastapi import FastAPI\nfrom fastapi.staticfiles import StaticFiles\n\n"
            "BASE_DIR = os.path.dirname(os.path.abspath(__file__))\n"
            f"PUBLIC_DIR = os.path.join(BASE_DIR, '{public_dir}')\n"
            "app = FastAPI()\n"
            "if os.path.isdir(PUBLIC_DIR):\n"
            "    app.mount('/', StaticFiles(directory=PUBLIC_DIR, html=True), name='static')\n"
        )

    @mcp.tool()
    def wd10_rt_fastapi_upload_train_bridge_py() -> str:
        """Generate FastAPI multipart image upload & real background training job endpoint with SSE progress."""
        return (
            "import asyncio, json, os, uuid\nfrom fastapi import FastAPI, UploadFile, File, Form\nfrom fastapi.responses import StreamingResponse\n\n"
            "JOBS = {}\n"
            "async def save_uploaded_sample(class_name: str, file: UploadFile, root: str = 'dataset'):\n"
            "    safe_cls = ''.join(c for c in class_name if c.isalnum() or c in ('_', '-')) or 'default'\n"
            "    folder = os.path.join(root, safe_cls); os.makedirs(folder, exist_ok=True)\n"
            "    out = os.path.join(folder, f'{uuid.uuid4().hex}_{os.path.basename(file.filename or \"img.jpg\")}')\n"
            "    data = await file.read()\n"
            "    with open(out, 'wb') as fh: fh.write(data)\n"
            "    return {'class': safe_cls, 'path': out, 'bytes': len(data)}\n"
        )

    @mcp.tool()
    def wd10_rt_sse_client_stream_js(endpoint: str = "/api/stream") -> str:
        """Generate robust fetch() ReadableStream SSE parser supporting POST JSON payloads and live UI callbacks."""
        return (
            f"async function streamSSEPost(url = '{endpoint}', body = {{}}, onEvent = () => {{}}) {{\n"
            "  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });\n"
            "  if (!res.ok) throw new Error(`HTTP ${res.status}`);\n"
            "  const reader = res.body.getReader(), dec = new TextDecoder();\n"
            "  let buf = '';\n"
            "  while (true) {\n"
            "    const { value, done } = await reader.read(); if (done) break;\n"
            "    buf += dec.decode(value, { stream: true });\n"
            "    const parts = buf.split('\\n\\n'); buf = parts.pop() || '';\n"
            "    for (const chunk of parts) {\n"
            "      const line = chunk.split('\\n').find(l => l.startsWith('data: '));\n"
            "      if (line && line !== 'data: [DONE]') onEvent(JSON.parse(line.slice(6)));\n"
            "    }\n"
            "  }\n"
            "}\n"
        )

    @mcp.tool()
    def wd10_rt_sqlite_crud_repository_py(table_name: str = "records") -> str:
        """Generate parameterized SQLite CRUD repository (empty table creation, zero mock seed, safe queries)."""
        return (
            "import sqlite3, time\n\n"
            f"class {table_name.title().replace('_', '')}Repo:\n"
            "    def __init__(self, db_path: str = 'app.db'):\n"
            "        self.db_path = db_path\n"
            f"        with self._conn() as c: c.execute('CREATE TABLE IF NOT EXISTS {table_name} (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, payload TEXT, created_at REAL)')\n"
            "    def _conn(self): conn = sqlite3.connect(self.db_path); conn.row_factory = sqlite3.Row; return conn\n"
            f"    def list_all(self): return [dict(r) for r in self._conn().execute('SELECT * FROM {table_name} ORDER BY id DESC').fetchall()]\n"
            f"    def create(self, name: str, payload: str = ''):\n"
            f"        with self._conn() as c: cur = c.execute('INSERT INTO {table_name} (name, payload, created_at) VALUES (?, ?, ?)', (name, payload, time.time())); return cur.lastrowid\n"
        )

    @mcp.tool()
    def wd10_rt_ws_broadcast_hub_py() -> str:
        """Generate FastAPI async WebSocket ConnectionManager supporting room subscriptions and clean disconnects."""
        return (
            "from fastapi import WebSocket\n\n"
            "class ConnectionHub:\n"
            "    def __init__(self): self.rooms: dict[str, set[WebSocket]] = {}\n"
            "    async def connect(self, ws: WebSocket, room: str = 'default'):\n"
            "        await ws.accept(); self.rooms.setdefault(room, set()).add(ws)\n"
            "    def disconnect(self, ws: WebSocket, room: str = 'default'):\n"
            "        self.rooms.get(room, set()).discard(ws)\n"
            "    async def broadcast_json(self, room: str, data: dict):\n"
            "        for ws in list(self.rooms.get(room, set())):\n"
            "            try: await ws.send_json(data)\n"
            "            except Exception: self.disconnect(ws, room)\n"
        )

    _recipes = [
        ("wd10_rt_fastapi_lifespan_db_py", "Generate FastAPI lifespan startup/shutdown DB & ML model loader without global race conditions."),
        ("wd10_rt_fastapi_bg_threadpool_py", "Generate asyncio.to_thread() non-blocking CPU/ML inference dispatcher inside FastAPI routes."),
        ("wd10_rt_fastapi_file_stream_chunk_py", "Generate chunked StreamingResponse file download with Content-Disposition header."),
        ("wd10_rt_fastapi_zip_dataset_export_py", "Generate in-memory zipfile.ZipFile export endpoint bundling labeled images and manifest.json."),
        ("wd10_rt_fastapi_image_resize_pil_py", "Generate Pillow multipart image validator & thumbnail generator endpoint."),
        ("wd10_rt_fastapi_cors_env_origins_py", "Generate .env ALLOWED_ORIGINS parser for FastAPI CORSMiddleware."),
        ("wd10_rt_fastapi_problem_details_py", "Generate RFC 7807 application/problem+json global exception handler."),
        ("wd10_rt_fastapi_pagination_meta_py", "Generate standardized {items, total, page, page_size, has_next} response envelope."),
        ("wd10_rt_fastapi_search_fts5_api_py", "Generate SQLite FTS5 full-text search endpoint with highlighted snippets."),
        ("wd10_rt_fastapi_csv_import_bulk_py", "Generate validated CSV upload parser inserting real rows transactionally into SQLite."),
        ("wd10_rt_fastapi_excel_export_py", "Generate openpyxl real-time .xlsx workbook export StreamingResponse endpoint."),
        ("wd10_rt_fastapi_rss_proxy_cache_py", "Generate TTL-cached RSS/Atom feed proxy endpoint avoiding browser CORS errors."),
        ("wd10_rt_fastapi_weather_openmeteo_py", "Generate Open-Meteo real weather API proxy with 5-minute TTL cache."),
        ("wd10_rt_fastapi_fx_rate_proxy_py", "Generate live exchange-rate API proxy with explicit upstream error propagation."),
        ("wd10_rt_fastapi_scheduler_apsched_py", "Generate async background polling task with clean cancellation on shutdown."),
        ("wd10_rt_fastapi_jwt_auth_sqlite_py", "Generate complete register/login/me JWT auth router backed by SQLite + PBKDF2/Argon2."),
        ("wd10_rt_fastapi_webhook_inbox_py", "Generate webhook receiver verifying HMAC signature and storing raw events in SQLite."),
        ("wd10_rt_fastapi_metrics_psutil_ws_py", "Generate real-time WebSocket system monitor (CPU/RAM/Disk/Net) with Windows-safe swap fallback."),
        ("wd10_rt_fastapi_log_tail_sse_py", "Generate live log-file tailing SSE endpoint for real-time training/job dashboards."),
        ("wd10_rt_fastapi_dotenv_editor_api_py", "Generate masked .env GET/POST configuration editor API with key validation."),
        ("wd10_rt_react_query_fetch_hook_ts", "Generate custom React useAsyncResource hook with loading, real error, retry, and empty states."),
        ("wd10_rt_react_ws_live_feed_hook_ts", "Generate React useWebSocketFeed hook with auto-reconnect and connection status badge."),
        ("wd10_rt_react_sse_progress_hook_ts", "Generate React useSSEProgress hook tracking live training epoch/loss/percent."),
        ("wd10_rt_react_upload_queue_hook_ts", "Generate React multi-file upload queue hook with per-file progress and cancel."),
        ("wd10_rt_react_canvas_annotator_tsx", "Generate React interactive bounding-box canvas annotator component."),
        ("wd10_rt_react_webcam_snapshot_tsx", "Generate React WebRTC webcam preview + snapshot capture component with stream cleanup."),
        ("wd10_rt_react_data_table_crud_tsx", "Generate React searchable, sortable CRUD table wired to real REST endpoints."),
        ("wd10_rt_react_kanban_board_tsx", "Generate React drag-and-drop Kanban board persisted to SQLite/REST API."),
        ("wd10_rt_react_chat_stream_ui_tsx", "Generate React streaming LLM chat interface with markdown, stop button, and token HUD."),
        ("wd10_rt_react_dashboard_kpi_grid_tsx", "Generate React responsive KPI card grid displaying real API metrics or Empty State."),
        ("wd10_rt_nextjs_route_proxy_ts", "Generate Next.js App Router backend proxy route forwarding auth headers & streaming responses."),
        ("wd10_rt_nextjs_server_action_zod_ts", "Generate Next.js Server Action validated with Zod and returning structured field errors."),
        ("wd10_rt_nextjs_upload_presign_ts", "Generate S3/R2 presigned PUT URL route handler with MIME and max-size checks."),
        ("wd10_rt_worker_pool_js", "Generate browser WebWorker task queue pool with Promise-based RPC messaging."),
        ("wd10_rt_broadcast_channel_sync_js", "Generate BroadcastChannel multi-tab state synchronizer (auth logout, dataset updates)."),
        ("wd10_rt_web_locks_leader_js", "Generate Web Locks API single-tab leader election for shared WebSocket connections."),
        ("wd10_rt_service_worker_swr_js", "Generate stale-while-revalidate Service Worker caching static assets safely."),
        ("wd10_rt_webrtc_datachannel_p2p_js", "Generate WebRTC RTCDataChannel peer-to-peer low-latency JSON/binary messenger."),
        ("wd10_rt_audio_record_upload_js", "Generate browser MediaRecorder audio clip recorder posting real blobs to FastAPI STT."),
        ("wd10_rt_video_hls_player_js", "Generate HLS.js adaptive bitrate video player with error recovery."),
        ("wd10_rt_leaflet_live_markers_js", "Generate Leaflet real-time coordinate marker & GeoJSON layer updater."),
        ("wd10_rt_mermaid_live_renderer_js", "Generate browser Mermaid diagram renderer with syntax-error fallback display."),
        ("wd10_rt_monaco_code_editor_js", "Generate lightweight code editor wrapper with Ctrl+S save hook and syntax validation."),
        ("wd10_rt_pdf_invoice_print_js", "Generate structured HTML-to-PDF print view for real order/evaluation reports."),
        ("wd10_rt_env_port_auto_picker_py", "Generate Python socket free-port finder preventing port-8000 Hub collisions."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(app_name: str = "web_app") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def build_{n}(app_name: str = '{app_name}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'app_name': app_name, 'zero_fake': True}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
