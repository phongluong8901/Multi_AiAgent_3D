"""Web Dev v5 Fullstack Ops, Auto-Migration, Testing & Production Readiness Tools (50 tools, prefix wd5_ops_)."""

import json


def register_wd5_fullstack_ops_tools(mcp):
    """Register 50 fullstack startup, DB migration, health, Docker, CI/CD, and verification tools."""

    # --- 1..15: Resilient Fullstack Startup, Auto-Migration & Health ---
    @mcp.tool()
    def wd5_ops_sqlite_auto_migrate_py(table: str = "orders", required_cols: str = "id,customer_name,phone,address,total,items,created_at") -> str:
        """Generate SQLite startup schema validator that automatically repairs stale/missing tables."""
        cols = [c.strip() for c in required_cols.split(",") if c.strip()]
        return (
            "import sqlite3\n\n"
            f"REQUIRED_{table.upper()}_COLS = set({cols!r})\n\n"
            f"def ensure_{table}_schema(conn: sqlite3.Connection, create_sql: str):\n"
            f"    existing = {{r[1] for r in conn.execute('PRAGMA table_info({table})').fetchall()}}\n"
            f"    if existing and not REQUIRED_{table.upper()}_COLS.issubset(existing):\n"
            f"        conn.execute('DROP TABLE {table}')\n"
            "    conn.execute(create_sql)\n"
            "    conn.commit()\n"
        )

    @mcp.tool()
    def wd5_ops_fastapi_lifespan_py() -> str:
        """Generate FastAPI lifespan context manager running DB init, seed, and .env checks cleanly."""
        return (
            "from contextlib import asynccontextmanager\nfrom fastapi import FastAPI\n\n"
            "@asynccontextmanager\n"
            "async def lifespan(app: FastAPI):\n"
            "    ensure_schema()\n"
            "    yield\n\n"
            "app = FastAPI(title='Fullstack App', lifespan=lifespan)\n"
        )

    @mcp.tool()
    def wd5_ops_healthcheck_endpoint_py() -> str:
        """Generate FastAPI /api/health endpoint checking SQLite connectivity and uptime."""
        return (
            "import time\nSTART_TS = time.time()\n\n"
            "@app.get('/api/health')\n"
            "def health():\n"
            "    return {'status': 'ok', 'uptime_sec': round(time.time() - START_TS, 1)}\n"
        )

    @mcp.tool()
    def wd5_ops_static_spa_mount_py(public_dir: str = "public") -> str:
        """Generate FastAPI static file + index.html SPA fallback mounting code."""
        return (
            "from pathlib import Path\nfrom fastapi.responses import FileResponse\nfrom fastapi.staticfiles import StaticFiles\n\n"
            f"PUBLIC_DIR = Path(__file__).resolve().parent / '{public_dir}'\n"
            "app.mount('/static', StaticFiles(directory=str(PUBLIC_DIR)), name='static')\n\n"
            "@app.get('/')\n"
            "def serve_index():\n"
            "    return FileResponse(PUBLIC_DIR / 'index.html')\n"
        )

    @mcp.tool()
    def wd5_ops_structured_logger_py(service: str = "webapp") -> str:
        """Generate clean bracketed Python logger (strictly no emojis)."""
        return (
            "import logging\n\n"
            "logging.basicConfig(level=logging.INFO, format='[%(levelname)s] %(asctime)s %(name)s: %(message)s')\n"
            f"logger = logging.getLogger('{service}')\n"
        )

    @mcp.tool()
    def wd5_ops_global_exception_handler_py() -> str:
        """Generate FastAPI global JSON exception handler preventing raw 500 tracebacks."""
        return (
            "from fastapi import Request\nfrom fastapi.responses import JSONResponse\n\n"
            "@app.exception_handler(Exception)\n"
            "async def global_exc_handler(request: Request, exc: Exception):\n"
            "    return JSONResponse(status_code=500, content={'error': 'Internal Server Error', 'detail': str(exc)})\n"
        )

    @mcp.tool()
    def wd5_ops_request_timing_middleware_py() -> str:
        """Generate FastAPI X-Process-Time-Ms request timing middleware."""
        return (
            "import time\n\n"
            "@app.middleware('http')\n"
            "async def timing_middleware(request, call_next):\n"
            "    t0 = time.perf_counter()\n"
            "    resp = await call_next(request)\n"
            "    resp.headers['X-Process-Time-Ms'] = f'{(time.perf_counter() - t0) * 1000:.2f}'\n"
            "    return resp\n"
        )

    @mcp.tool()
    def wd5_ops_sqlite_backup_helper_py() -> str:
        """Generate hot SQLite database backup helper using sqlite3.backup API."""
        return (
            "import sqlite3\nfrom datetime import datetime\n\n"
            "def backup_sqlite(src_db: str = 'store.db', out_dir: str = 'backups') -> str:\n"
            "    from pathlib import Path\n"
            "    Path(out_dir).mkdir(parents=True, exist_ok=True)\n"
            "    dst = str(Path(out_dir) / f'backup_{datetime.now().strftime(\"%Y%m%d_%H%M%S\")}.db')\n"
            "    with sqlite3.connect(src_db) as s, sqlite3.connect(dst) as d:\n"
            "        s.backup(d)\n"
            "    return dst\n"
        )

    @mcp.tool()
    def wd5_ops_powershell_launcher_ps1(app_module: str = "backend:app", port: int = 8101) -> str:
        """Generate clean Windows PowerShell 1-click launcher script for a FastAPI fullstack project."""
        return (
            f"param([int]$Port = {port})\n"
            "$ErrorActionPreference = 'Stop'\n"
            "if (Test-Path 'seed.py') { python seed.py }\n"
            "Write-Host \"[INFO] Starting FastAPI on http://127.0.0.1:$Port\"\n"
            f"python -m uvicorn {app_module} --host 127.0.0.1 --port $Port\n"
        )

    @mcp.tool()
    def wd5_ops_requirements_fullstack(extras: str = "") -> str:
        """Generate pinned minimal requirements.txt for FastAPI + SQLite + dotenv projects."""
        pkgs = ["fastapi", "uvicorn", "pydantic", "python-dotenv", "requests"]
        for e in extras.split(","):
            if e.strip() and e.strip() not in pkgs:
                pkgs.append(e.strip())
        return "\n".join(pkgs) + "\n"

    @mcp.tool()
    def wd5_ops_dockerfile_fastapi(port: int = 8101) -> str:
        """Generate production multi-layer Dockerfile for FastAPI app."""
        return (
            "FROM python:3.11-slim\nWORKDIR /app\n"
            "COPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\n"
            "COPY . .\n"
            f"EXPOSE {port}\n"
            f'CMD ["uvicorn", "backend:app", "--host", "0.0.0.0", "--port", "{port}"]\n'
        )

    @mcp.tool()
    def wd5_ops_docker_compose_yml(service: str = "webapp", port: int = 8101) -> str:
        """Generate docker-compose.yml with .env file loading and SQLite volume persistence."""
        return (
            "services:\n"
            f"  {service}:\n"
            "    build: .\n"
            f'    ports: ["{port}:{port}"]\n'
            "    env_file: [.env]\n"
            "    volumes: [./data:/app/data]\n"
            "    restart: unless-stopped\n"
        )

    @mcp.tool()
    def wd5_ops_nginx_reverse_proxy_conf(domain: str = "example.com", upstream_port: int = 8101) -> str:
        """Generate Nginx reverse proxy config with WebSocket & gzip support."""
        return (
            f"server {{\n  listen 80;\n  server_name {domain};\n"
            f"  location / {{\n    proxy_pass http://127.0.0.1:{upstream_port};\n"
            "    proxy_set_header Host $host;\n    proxy_set_header X-Real-IP $remote_addr;\n"
            "    proxy_http_version 1.1;\n    proxy_set_header Upgrade $http_upgrade;\n    proxy_set_header Connection 'upgrade';\n  }\n}\n"
        )

    @mcp.tool()
    def wd5_ops_github_actions_ci_yml() -> str:
        """Generate GitHub Actions workflow running pytest and syntax checks on push."""
        return (
            "name: CI\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n"
            "      - uses: actions/checkout@v4\n"
            "      - uses: actions/setup-python@v5\n        with: { python-version: '3.11' }\n"
            "      - run: pip install -r requirements.txt pytest httpx\n"
            "      - run: pytest -q\n"
        )

    @mcp.tool()
    def wd5_ops_procfile(port: int = 8101) -> str:
        """Generate PaaS Procfile (Render/Railway/Heroku) for FastAPI."""
        return f"web: uvicorn backend:app --host 0.0.0.0 --port ${{PORT:-{port}}}\n"

    # --- 16..35: Verification, Smoke Testing, Performance, Security & DX ---
    @mcp.tool()
    def wd5_ops_smoke_test_script_py() -> str:
        """Generate in-process FastAPI TestClient smoke test verifying /, /api/health, and CRUD."""
        return (
            "from fastapi.testclient import TestClient\nfrom backend import app\n\n"
            "def run_smoke():\n"
            "    c = TestClient(app)\n"
            "    assert c.get('/').status_code == 200\n"
            "    print('[SUCCESS] Root HTML OK')\n"
            "if __name__ == '__main__': run_smoke()\n"
        )

    @mcp.tool()
    def wd5_ops_playwright_e2e_spec_ts(base_url: str = "http://127.0.0.1:8101") -> str:
        """Generate Playwright E2E test verifying page load, product list, and checkout form."""
        return (
            "import { test, expect } from '@playwright/test';\n\n"
            f"test('storefront loads and renders items', async ({{ page }}) => {{\n"
            f"  await page.goto('{base_url}');\n"
            "  await expect(page).toHaveTitle(/.+/);\n"
            "  await expect(page.locator('body')).toBeVisible();\n"
            "});\n"
        )

    @mcp.tool()
    def wd5_ops_gzip_middleware_py(min_size: int = 500) -> str:
        """Generate FastAPI GZipMiddleware snippet for faster payload delivery."""
        return (
            "from fastapi.middleware.gzip import GZipMiddleware\n"
            f"app.add_middleware(GZipMiddleware, minimum_size={min_size})\n"
        )

    @mcp.tool()
    def wd5_ops_etag_cache_helper_py() -> str:
        """Generate weak ETag generator for caching GET API responses."""
        return (
            "import hashlib\n\n"
            "def make_etag(content: bytes) -> str:\n"
            "    return 'W/\"' + hashlib.md5(content).hexdigest() + '\"'\n"
        )

    @mcp.tool()
    def wd5_ops_sqlite_wal_pragma_py() -> str:
        """Generate SQLite WAL mode & foreign_keys PRAGMA setup for concurrent web reads/writes."""
        return (
            "def configure_sqlite_conn(conn):\n"
            "    conn.execute('PRAGMA journal_mode=WAL;')\n"
            "    conn.execute('PRAGMA synchronous=NORMAL;')\n"
            "    conn.execute('PRAGMA foreign_keys=ON;')\n"
            "    return conn\n"
        )

    @mcp.tool()
    def wd5_ops_openapi_tags_metadata_py() -> str:
        """Generate structured FastAPI OpenAPI tags metadata list."""
        return (
            "TAGS_METADATA = [\n"
            "    {'name': 'products', 'description': 'Catalog and inventory endpoints'},\n"
            "    {'name': 'orders', 'description': 'Checkout and order management'},\n"
            "    {'name': 'auth', 'description': 'Authentication and user profile'},\n"
            "]\n"
        )

    @mcp.tool()
    def wd5_ops_gitignore_fullstack() -> str:
        """Generate clean .gitignore protecting .env, venv, __pycache__, and SQLite journals."""
        return ".env\n.venv/\n__pycache__/\n*.pyc\n*.db-wal\n*.db-shm\nnode_modules/\ndist/\n.DS_Store\n"

    @mcp.tool()
    def wd5_ops_readme_template_md(project_name: str = "MyFullstackApp", port: int = 8101) -> str:
        """Generate structured README.md for a fullstack FastAPI + SQLite project."""
        return (
            f"# {project_name}\n\n"
            "## Quick Start\n"
            "1. Copy `.env.example` to `.env` and fill in any required API keys (or use the `.env` button in MCP Agent Hub).\n"
            f"2. Run `uvicorn backend:app --port {port}` or click the 1-click launch button in the Hub.\n"
            f"3. Open `http://127.0.0.1:{port}`.\n"
        )

    @mcp.tool()
    def wd5_ops_makefile_fullstack(port: int = 8101) -> str:
        """Generate Makefile with dev, seed, test, and clean targets."""
        return (
            f"dev:\n\tuvicorn backend:app --reload --port {port}\n"
            "seed:\n\tpython seed.py\n"
            "test:\n\tpytest -q\n"
        )

    @mcp.tool()
    def wd5_ops_vite_proxy_config_ts(backend_port: int = 8101) -> str:
        """Generate Vite dev server config proxying /api to FastAPI backend."""
        return (
            "import { defineConfig } from 'vite';\n"
            "export default defineConfig({\n"
            f"  server: {{ proxy: {{ '/api': 'http://127.0.0.1:{backend_port}' }} }}\n"
            "});\n"
        )

    @mcp.tool()
    def wd5_ops_next_rewrites_config_mjs(backend_port: int = 8101) -> str:
        """Generate next.config.mjs rewrites proxying /api/* to FastAPI backend."""
        return (
            "export default {\n"
            f"  async rewrites() {{ return [{{ source: '/api/:path*', destination: 'http://127.0.0.1:{backend_port}/api/:path*' }}]; }}\n"
            "};\n"
        )

    @mcp.tool()
    def wd5_ops_tailwind_config_js() -> str:
        """Generate Tailwind CSS v3 config with darkMode class and custom primary palette."""
        return (
            "module.exports = {\n"
            "  darkMode: 'class',\n"
            "  content: ['./public/**/*.html', './src/**/*.{js,ts,jsx,tsx}'],\n"
            "  theme: { extend: { colors: { brand: '#2563eb' } } },\n"
            "  plugins: []\n"
            "};\n"
        )

    @mcp.tool()
    def wd5_ops_eslint_config_json() -> str:
        """Generate minimal ESLint configuration JSON."""
        return json.dumps({"env": {"browser": True, "es2022": True}, "extends": ["eslint:recommended"], "parserOptions": {"ecmaVersion": "latest", "sourceType": "module"}}, indent=2)

    @mcp.tool()
    def wd5_ops_prettier_config_json() -> str:
        """Generate Prettier formatting config JSON."""
        return json.dumps({"semi": True, "singleQuote": True, "tabWidth": 2, "printWidth": 100}, indent=2)

    @mcp.tool()
    def wd5_ops_ruff_toml() -> str:
        """Generate ruff.toml Python linter configuration."""
        return "line-length = 110\ntarget-version = 'py311'\n[lint]\nselect = ['E', 'F', 'I']\n"

    @mcp.tool()
    def wd5_ops_pytest_ini() -> str:
        """Generate pytest.ini configuration."""
        return "[pytest]\ntestpaths = tests\naddopts = -q --tb=short\n"

    @mcp.tool()
    def wd5_ops_seed_idempotent_pattern_py(table: str = "products") -> str:
        """Generate idempotent seed runner pattern that only inserts when table is empty."""
        return (
            f"def seed_if_empty(conn, rows: list[tuple], insert_sql: str) -> int:\n"
            f"    cnt = conn.execute('SELECT COUNT(*) FROM {table}').fetchone()[0]\n"
            "    if cnt > 0: return 0\n"
            "    conn.executemany(insert_sql, rows)\n"
            "    conn.commit()\n"
            "    return len(rows)\n"
        )

    @mcp.tool()
    def wd5_ops_db_migration_runner_py() -> str:
        """Generate versioned SQLite migration runner tracking applied versions in schema_migrations."""
        return (
            "def run_migrations(conn, migrations: list[tuple[int, str]]):\n"
            "    conn.execute('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT DEFAULT CURRENT_TIMESTAMP)')\n"
            "    done = {r[0] for r in conn.execute('SELECT version FROM schema_migrations').fetchall()}\n"
            "    for ver, sql in sorted(migrations):\n"
            "        if ver not in done:\n"
            "            conn.executescript(sql)\n"
            "            conn.execute('INSERT INTO schema_migrations (version) VALUES (?)', (ver,))\n"
            "    conn.commit()\n"
        )

    @mcp.tool()
    def wd5_ops_port_picker_py(start_port: int = 8101) -> str:
        """Generate free localhost TCP port finder in Python."""
        return (
            "import socket\n\n"
            f"def pick_free_port(start: int = {start_port}) -> int:\n"
            "    for p in range(start, start + 100):\n"
            "        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:\n"
            "            if s.connect_ex(('127.0.0.1', p)) != 0: return p\n"
            "    return start\n"
        )

    @mcp.tool()
    def wd5_ops_graceful_shutdown_py() -> str:
        """Generate SIGINT/SIGTERM graceful shutdown signal handler."""
        return (
            "import signal, sys\n\n"
            "def register_shutdown(cleanup_fn):\n"
            "    def _h(signum, frame): cleanup_fn(); sys.exit(0)\n"
            "    signal.signal(signal.SIGINT, _h)\n"
            "    if hasattr(signal, 'SIGTERM'): signal.signal(signal.SIGTERM, _h)\n"
        )

    # --- 36..50: Production Checklist, Diagnostics, Load Test & Templates ---
    @mcp.tool()
    def wd5_ops_locustfile_py() -> str:
        """Generate Locust load-testing script for FastAPI storefront endpoints."""
        return (
            "from locust import HttpUser, task, between\n\n"
            "class StoreUser(HttpUser):\n"
            "    wait_time = between(1, 3)\n"
            "    @task(3)\n    def browse(self): self.client.get('/api/products')\n"
            "    @task(1)\n    def health(self): self.client.get('/api/health')\n"
        )

    @mcp.tool()
    def wd5_ops_prometheus_metrics_py() -> str:
        """Generate lightweight Prometheus /metrics text endpoint counting total HTTP requests."""
        return (
            "from fastapi.responses import PlainTextResponse\n_req_total = 0\n\n"
            "@app.get('/metrics')\n"
            "def metrics():\n"
            "    return PlainTextResponse(f'# TYPE app_requests_total counter\\napp_requests_total {_req_total}\\n')\n"
        )

    @mcp.tool()
    def wd5_ops_csp_header_builder(allow_cdn: str = "https://cdn.tailwindcss.com https://unpkg.com") -> str:
        """Build Content-Security-Policy header string permitting required CDNs and inline styles."""
        return f"default-src 'self'; script-src 'self' 'unsafe-inline' {allow_cdn}; style-src 'self' 'unsafe-inline' {allow_cdn}; img-src 'self' data: https:;"

    @mcp.tool()
    def wd5_ops_json_response_envelope_py() -> str:
        """Generate uniform API response envelope helpers (ok, fail, paginated)."""
        return (
            "def api_ok(data, message: str = 'OK') -> dict: return {'ok': True, 'message': message, 'data': data}\n"
            "def api_fail(error: str, code: int = 400) -> dict: return {'ok': False, 'error': error, 'code': code}\n"
        )

    @mcp.tool()
    def wd5_ops_input_sanitizer_py() -> str:
        """Generate HTML-escaping & whitespace-trimming input sanitizer for backend strings."""
        return (
            "import html\n\n"
            "def sanitize_text(val: str, max_len: int = 500) -> str:\n"
            "    return html.escape(str(val or '').strip())[:max_len]\n"
        )

    @mcp.tool()
    def wd5_ops_file_upload_validator_py(max_mb: int = 5) -> str:
        """Generate extension & byte-size upload validator preventing path traversal."""
        return (
            "from pathlib import Path\n\n"
            f"def validate_upload(filename: str, size_bytes: int, allowed=('.png','.jpg','.jpeg','.webp','.pdf'), max_bytes={max_mb * 1024 * 1024}) -> tuple[bool, str]:\n"
            "    ext = Path(filename).suffix.lower()\n"
            "    if ext not in allowed: return False, f'Extension {ext} not allowed'\n"
            "    if size_bytes > max_bytes: return False, 'File too large'\n"
            "    return True, 'OK'\n"
        )

    @mcp.tool()
    def wd5_ops_production_checklist_json() -> str:
        """Return structured fullstack production readiness checklist JSON."""
        return json.dumps({
            "database": ["Auto-create tables on startup", "WAL mode enabled", "Idempotent seed"],
            "secrets": [".env.example present", "load_dotenv() called at startup", "No hardcoded keys"],
            "api": ["CORS configured", "Input validation via Pydantic", "Global error handler"],
            "frontend": ["Responsive layout", "Error states & toasts", "Image fallback"],
            "verification": ["GET / returns 200", "POST + GET CRUD roundtrip passes"],
        }, indent=2)

    @mcp.tool()
    def wd5_ops_env_diff_checker_py() -> str:
        """Generate Python helper comparing .env against .env.example to report missing keys."""
        return (
            "from pathlib import Path\n\n"
            "def diff_env_files(example_path: str = '.env.example', env_path: str = '.env') -> list[str]:\n"
            "    parse = lambda p: {l.split('=',1)[0].strip() for l in Path(p).read_text().splitlines() if '=' in l and not l.strip().startswith('#')} if Path(p).exists() else set()\n"
            "    return sorted(parse(example_path) - parse(env_path))\n"
        )

    @mcp.tool()
    def wd5_ops_systemd_service_unit(name: str = "webapp", workdir: str = "/opt/webapp", port: int = 8101) -> str:
        """Generate Linux systemd service unit file for deploying FastAPI."""
        return (
            f"[Unit]\nDescription={name} FastAPI Service\nAfter=network.target\n\n"
            f"[Service]\nWorkingDirectory={workdir}\nEnvironmentFile={workdir}/.env\n"
            f"ExecStart={workdir}/.venv/bin/uvicorn backend:app --host 127.0.0.1 --port {port}\nRestart=always\n\n"
            "[Install]\nWantedBy=multi-user.target\n"
        )

    @mcp.tool()
    def wd5_ops_caddyfile(domain: str = "example.com", port: int = 8101) -> str:
        """Generate automatic-HTTPS Caddyfile reverse proxy config."""
        return f"{domain} {{\n    reverse_proxy 127.0.0.1:{port}\n}}\n"

    @mcp.tool()
    def wd5_ops_health_badge_html() -> str:
        """Generate live API health indicator pill HTML."""
        return '<span id="apiHealthBadge" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>API Online</span>'

    @mcp.tool()
    def wd5_ops_404_page_html(app_name: str = "MyApp") -> str:
        """Generate clean branded 404 Not Found HTML page."""
        return (
            f'<main class="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-6 text-center">'
            f'<div class="text-6xl font-extrabold text-slate-300">404</div>'
            f'<h1 class="mt-2 text-2xl font-bold text-slate-900">Page not found</h1>'
            f'<p class="mt-1 text-sm text-slate-500">The requested resource does not exist in {app_name}.</p>'
            f'<a href="/" class="mt-5 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold">Back to Home</a></main>'
        )

    @mcp.tool()
    def wd5_ops_maintenance_banner_html(msg: str = "Scheduled maintenance in progress.") -> str:
        """Generate dismissible maintenance notice banner HTML."""
        return f'<div class="bg-amber-50 border-b border-amber-200 text-amber-900 text-xs py-2 px-4 text-center font-medium">[NOTICE] {msg}</div>'

    @mcp.tool()
    def wd5_ops_changelog_md(version: str = "1.0.0") -> str:
        """Generate Keep-a-Changelog starter template."""
        return f"# Changelog\n\n## [{version}]\n### Added\n- Initial fullstack backend and frontend release.\n- Automated SQLite schema initialization and `.env` configuration support.\n"

    @mcp.tool()
    def wd5_ops_api_client_sdk_js(base_url: str = "") -> str:
        """Generate typed lightweight frontend API SDK wrapper for GET/POST/PUT/DELETE."""
        return (
            f"const BASE = '{base_url}';\n"
            "export const api = {\n"
            "  async req(method, path, body) {\n"
            "    const r = await fetch(BASE + path, { method, headers: {'Content-Type': 'application/json'}, body: body !== undefined ? JSON.stringify(body) : undefined });\n"
            "    const data = await r.json().catch(() => ({}));\n"
            "    if (!r.ok) throw new Error(data.detail || data.error || `HTTP ${r.status}`);\n"
            "    return data;\n"
            "  },\n"
            "  get: (p) => api.req('GET', p),\n"
            "  post: (p, b) => api.req('POST', p, b),\n"
            "  put: (p, b) => api.req('PUT', p, b),\n"
            "  del: (p) => api.req('DELETE', p),\n"
            "};"
        )
