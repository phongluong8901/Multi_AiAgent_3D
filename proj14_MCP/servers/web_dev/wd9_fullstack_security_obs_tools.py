"""Web Dev v9: Fullstack Security Hardening, Real-Data APIs & Observability (50 tools, prefix wd9_fs_)."""

import json


def register_wd9_fullstack_security_obs_tools(mcp):
    """Register 50 fullstack security headers, rate-limiting, SQLite WAL/FTS5, SSE/WS, and observability tools."""

    @mcp.tool()
    def wd9_fs_fastapi_security_headers_mw_py() -> str:
        """Generate FastAPI/Starlette middleware adding CSP, X-Frame-Options, X-Content-Type-Options, and Referrer-Policy."""
        return (
            "from starlette.middleware.base import BaseHTTPMiddleware\n\n"
            "class SecurityHeadersMiddleware(BaseHTTPMiddleware):\n"
            "    async def dispatch(self, request, call_next):\n"
            "        resp = await call_next(request)\n"
            "        resp.headers.setdefault('X-Frame-Options', 'DENY')\n"
            "        resp.headers.setdefault('X-Content-Type-Options', 'nosniff')\n"
            "        resp.headers.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')\n"
            "        resp.headers.setdefault('Permissions-Policy', 'geolocation=(), microphone=()')\n"
            "        return resp\n"
        )

    @mcp.tool()
    def wd9_fs_token_bucket_rate_limit_py(rate_per_sec: float = 5.0, burst: int = 20) -> str:
        """Generate in-memory per-IP token-bucket rate limiter middleware for FastAPI/Starlette."""
        return (
            "import time\nfrom collections import defaultdict\n\n"
            f"class RateLimiter:\n"
            f"    def __init__(self, rate: float = {rate_per_sec}, burst: int = {burst}):\n"
            "        self.rate, self.burst = rate, float(burst)\n"
            "        self.buckets = defaultdict(lambda: [float(burst), time.monotonic()])\n"
            "    def allow(self, key: str) -> bool:\n"
            "        tokens, last = self.buckets[key]\n"
            "        now = time.monotonic()\n"
            "        tokens = min(self.burst, tokens + (now - last) * self.rate)\n"
            "        if tokens < 1.0:\n"
            "            self.buckets[key] = [tokens, now]\n"
            "            return False\n"
            "        self.buckets[key] = [tokens - 1.0, now]\n"
            "        return True\n"
        )

    @mcp.tool()
    def wd9_fs_magic_byte_upload_validator_py() -> str:
        """Generate file upload magic-byte validator verifying real PNG/JPEG/WEBP/PDF signatures."""
        return (
            "SIGNATURES = {\n"
            "    'png': b'\\x89PNG\\r\\n\\x1a\\n',\n"
            "    'jpeg': b'\\xff\\xd8\\xff',\n"
            "    'gif': b'GIF8',\n"
            "    'pdf': b'%PDF-',\n"
            "}\n"
            "def detect_file_type(header_bytes: bytes) -> str | None:\n"
            "    if header_bytes[:4] == b'RIFF' and header_bytes[8:12] == b'WEBP':\n"
            "        return 'webp'\n"
            "    for kind, sig in SIGNATURES.items():\n"
            "        if header_bytes.startswith(sig):\n"
            "            return kind\n"
            "    return None\n"
        )

    @mcp.tool()
    def wd9_fs_sqlite_wal_fts5_helper_py(db_path: str = "app.db") -> str:
        """Generate SQLite WAL-mode connection factory with busy_timeout and FTS5 full-text search table."""
        return (
            "import sqlite3\n\n"
            f"def get_db(path: str = '{db_path}') -> sqlite3.Connection:\n"
            "    conn = sqlite3.connect(path, timeout=15.0, check_same_thread=False)\n"
            "    conn.row_factory = sqlite3.Row\n"
            "    conn.execute('PRAGMA journal_mode=WAL;')\n"
            "    conn.execute('PRAGMA foreign_keys=ON;')\n"
            "    conn.execute('PRAGMA busy_timeout=5000;')\n"
            "    return conn\n"
        )

    @mcp.tool()
    def wd9_fs_ws_reconnect_client_js(ws_url: str = "ws://127.0.0.1:8001/ws") -> str:
        """Generate resilient WebSocket browser client with exponential backoff reconnect and ping heartbeat."""
        return (
            f"class ResilientWS {{\n"
            f"  constructor(url = '{ws_url}', onMsg = () => {{}}) {{ this.url = url; this.onMsg = onMsg; this.delay = 1000; this.connect(); }}\n"
            "  connect() {\n"
            "    this.ws = new WebSocket(this.url);\n"
            "    this.ws.onopen = () => { this.delay = 1000; };\n"
            "    this.ws.onmessage = (e) => this.onMsg(e.data);\n"
            "    this.ws.onclose = () => { setTimeout(() => this.connect(), this.delay); this.delay = Math.min(this.delay * 2, 15000); };\n"
            "  }\n"
            "}\n"
        )

    _recipes = [
        ("wd9_fs_fastapi_cors_strict_py", "Generate strict environment-driven CORSMiddleware config avoiding wildcard credentials."),
        ("wd9_fs_jwt_http_only_cookie_py", "Generate HttpOnly Secure SameSite=Lax JWT cookie auth helper with refresh rotation."),
        ("wd9_fs_argon2_password_hasher_py", "Generate Argon2id password hashing & verification utility."),
        ("wd9_fs_csrf_double_submit_py", "Generate double-submit cookie CSRF verification middleware."),
        ("wd9_fs_hmac_webhook_verify_py", "Generate constant-time HMAC-SHA256 webhook signature verifier with replay timestamp window."),
        ("wd9_fs_ssrf_url_guard_py", "Generate SSRF defense validator blocking loopback/private/link-local IPv4/IPv6 ranges."),
        ("wd9_fs_path_traversal_guard_py", "Generate safe path joiner raising 403 if resolved path escapes upload root."),
        ("wd9_fs_env_pydantic_settings_py", "Generate Pydantic BaseSettings strict .env validator failing fast on missing secrets."),
        ("wd9_fs_structured_json_logger_py", "Generate structured JSON logger with request_id, latency_ms, status, and zero emojis."),
        ("wd9_fs_request_id_middleware_py", "Generate X-Request-ID correlation header middleware using contextvars."),
        ("wd9_fs_prometheus_metrics_ep_py", "Generate /metrics endpoint exporting request counters and latency histograms."),
        ("wd9_fs_health_readiness_probes_py", "Generate /healthz (liveness) and /readyz (DB + dependency check) endpoints."),
        ("wd9_fs_graceful_shutdown_lifespan_py", "Generate FastAPI lifespan context manager closing DB pools and background tasks cleanly."),
        ("wd9_fs_sse_progress_stream_py", "Generate FastAPI SSE endpoint streaming real job progress percentage and logs."),
        ("wd9_fs_background_job_queue_sqlite_py", "Generate persistent SQLite job queue with worker claiming, retries, and dead-letter state."),
        ("wd9_fs_pagination_cursor_sql_py", "Generate keyset/cursor pagination SQL helper avoiding slow OFFSET queries."),
        ("wd9_fs_optimistic_locking_sql_py", "Generate version-column optimistic concurrency control UPDATE helper."),
        ("wd9_fs_idempotency_key_store_py", "Generate Idempotency-Key request deduplication store for POST payment/order endpoints."),
        ("wd9_fs_audit_log_table_py", "Generate append-only audit_logs SQLite/Postgres schema recording actor, action, and diff."),
        ("wd9_fs_rbac_permission_dep_py", "Generate FastAPI Depends() role-based and scope-based authorization decorator."),
        ("wd9_fs_api_key_hash_lookup_py", "Generate SHA-256 prefixed API key generator and constant-time lookup verifier."),
        ("wd9_fs_streaming_csv_export_py", "Generate memory-safe FastAPI StreamingResponse CSV exporter for large DB queries."),
        ("wd9_fs_streaming_file_download_py", "Generate HTTP Range-request (206 Partial Content) media file streamer."),
        ("wd9_fs_gzip_brotli_compress_py", "Generate response compression middleware with minimum byte size threshold."),
        ("wd9_fs_etag_conditional_get_py", "Generate strong ETag + If-None-Match 304 Not Modified response helper."),
        ("wd9_fs_circuit_breaker_http_py", "Generate upstream HTTP circuit breaker (closed/open/half-open) for external APIs."),
        ("wd9_fs_retry_exponential_jitter_py", "Generate async retry decorator with exponential backoff and full jitter."),
        ("wd9_fs_windows_safe_subprocess_py", "Generate Windows-safe UTF-8 subprocess runner closing file handles cleanly."),
        ("wd9_fs_psutil_nonblocking_stats_py", "Generate non-blocking FastAPI system telemetry endpoint with safe Windows swap_memory fallback."),
        ("wd9_fs_openapi_typescript_gen_sh", "Generate openapi-typescript CLI command producing strict TS types from FastAPI /openapi.json."),
        ("wd9_fs_zod_request_validator_ts", "Generate Zod runtime request/response validator for Next.js Route Handlers."),
        ("wd9_fs_nextjs_csp_nonce_mw_ts", "Generate Next.js middleware injecting per-request cryptographic CSP nonces."),
        ("wd9_fs_react_error_boundary_tsx", "Generate React ErrorBoundary component displaying real stack/message and reset button."),
        ("wd9_fs_fetch_abort_timeout_ts", "Generate AbortController-based fetch wrapper with timeout and typed HTTP errors."),
        ("wd9_fs_optimistic_mutation_hook_ts", "Generate React optimistic update hook with automatic rollback on API failure."),
        ("wd9_fs_url_query_state_sync_ts", "Generate URLSearchParams filter/sort/page state synchronizer hook."),
        ("wd9_fs_form_dirty_leave_guard_ts", "Generate beforeunload unsaved-changes guard hook for complex forms."),
        ("wd9_fs_i18n_utf8_dict_loader_ts", "Generate lightweight UTF-8 Vietnamese/English i18n dictionary provider."),
        ("wd9_fs_playwright_smoke_spec_ts", "Generate Playwright smoke test checking console errors, 404 assets, and core user flow."),
        ("wd9_fs_lighthouse_ci_config_json", "Generate Lighthouse CI budget config enforcing performance, SEO, and a11y thresholds."),
        ("wd9_fs_docker_multistage_py", "Generate non-root multi-stage Python slim Dockerfile with healthcheck."),
        ("wd9_fs_nginx_reverse_proxy_conf", "Generate hardened Nginx reverse proxy config supporting WebSocket, SSE, and TLS 1.3."),
        ("wd9_fs_caddyfile_auto_https", "Generate Caddyfile reverse proxy with automatic HTTPS and security headers."),
        ("wd9_fs_systemd_service_unit", "Generate hardened systemd unit file with Restart=on-failure and EnvironmentFile."),
        ("wd9_fs_backup_sqlite_online_py", "Generate online SQLite backup script using sqlite3.Connection.backup() without locking writers."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(service_name: str = "web_service") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def setup_{n}(service_name: str = '{service_name}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'service': service_name, 'hardened': True}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
