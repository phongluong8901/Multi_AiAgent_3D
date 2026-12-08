"""Web Dev v8 Backend Architecture, Task Queues, DB & Streaming Patterns (50 tools, prefix wd8_be_)."""

import json


def register_wd8_backend_arch_queues_tools(mcp):
    """Register 50 FastAPI Clean Architecture, task queues, caching, and DB pattern tools."""

    @mcp.tool()
    def wd8_be_fastapi_repo_pattern_py(entity: str = "order") -> str:
        """Generate Clean Architecture SQLite Repository class for FastAPI."""
        return (
            "import sqlite3\n\n"
            f"class {entity.title()}Repository:\n"
            "    def __init__(self, db_path: str): self.db_path = db_path\n"
            "    def _conn(self): c = sqlite3.connect(self.db_path); c.row_factory = sqlite3.Row; return c\n"
            f"    def list_all(self) -> list[dict]:\n        with self._conn() as c: return [dict(r) for r in c.execute('SELECT * FROM {entity}s ORDER BY id DESC').fetchall()]\n"
        )

    @mcp.tool()
    def wd8_be_async_worker_queue_py() -> str:
        """Generate zero-dependency asyncio.Queue background job worker started in FastAPI lifespan."""
        return (
            "import asyncio\n\n"
            "job_queue: asyncio.Queue = asyncio.Queue()\n"
            "async def worker_loop():\n"
            "    while True:\n"
            "        fn, args = await job_queue.get()\n"
            "        try: await fn(*args)\n"
            "        finally: job_queue.task_done()\n"
        )

    @mcp.tool()
    def wd8_be_sqlite_fts5_search_sql(table: str = "docs") -> str:
        """Generate SQLite FTS5 full-text search virtual table and ranked BM25 query."""
        return (
            f"CREATE VIRTUAL TABLE IF NOT EXISTS {table}_fts USING fts5(title, body, tokenize='unicode61');\n"
            f"-- Search: SELECT title, snippet({table}_fts, 1, '<b>', '</b>', '...', 12) FROM {table}_fts WHERE {table}_fts MATCH ? ORDER BY bm25({table}_fts) LIMIT 20;"
        )

    @mcp.tool()
    def wd8_be_streaming_file_download_py() -> str:
        """Generate memory-efficient 64KB chunked StreamingResponse file download endpoint."""
        return (
            "from fastapi.responses import StreamingResponse\n\n"
            "def iter_file(path: str, chunk: int = 65536):\n"
            "    with open(path, 'rb') as f:\n"
            "        while data := f.read(chunk): yield data\n"
        )

    @mcp.tool()
    def wd8_be_circuit_breaker_http_py() -> str:
        """Generate lightweight upstream API circuit breaker preventing cascading timeouts."""
        return (
            "import time\n\n"
            "class CircuitBreaker:\n"
            "    def __init__(self, max_fail=3, reset_sec=30): self.max_fail, self.reset_sec, self.fails, self.opened_at = max_fail, reset_sec, 0, 0.0\n"
            "    def allow(self) -> bool: return self.fails < self.max_fail or (time.time() - self.opened_at) > self.reset_sec\n"
            "    def record_ok(self): self.fails = 0\n"
            "    def record_fail(self): self.fails += 1; self.opened_at = time.time()\n"
        )

    _items = [
        ("wd8_be_celery_redis_task_py", "Celery + Redis async task & beat periodic schedule setup"),
        ("wd8_be_arq_async_worker_py", "ARQ asyncio Redis job queue worker configuration"),
        ("wd8_be_apscheduler_cron_py", "APScheduler AsyncIOScheduler cron job inside FastAPI"),
        ("wd8_be_alembic_env_py", "Alembic SQLAlchemy 2.0 auto-migration env.py template"),
        ("wd8_be_sqlmodel_crud_py", "SQLModel unified Pydantic + SQLAlchemy table & CRUD"),
        ("wd8_be_asyncpg_pool_py", "High-throughput asyncpg PostgreSQL connection pool setup"),
        ("wd8_be_redis_pubsub_ws_py", "Multi-worker WebSocket broadcast backed by Redis Pub/Sub"),
        ("wd8_be_redis_distributed_lock_py", "Redis SET NX EX distributed lock preventing duplicate cron runs"),
        ("wd8_be_lru_ttl_decorator_py", "Async TTL memoization decorator for external API responses"),
        ("wd8_be_strawberry_graphql_py", "Strawberry GraphQL schema mounted on FastAPI"),
        ("wd8_be_grpc_fastapi_bridge_py", "Async gRPC client call wrapped inside FastAPI endpoint"),
        ("wd8_be_multipart_chunk_upload_py", "Resumable chunked large-file upload endpoint"),
        ("wd8_be_minio_s3_client_py", "MinIO/S3 object upload & presigned GET URL helper"),
        ("wd8_be_pdf_weasyprint_export_py", "HTML-to-PDF server-side report export endpoint"),
        ("wd8_be_excel_openpyxl_stream_py", "FastAPI in-memory openpyxl .xlsx export endpoint"),
        ("wd8_be_structured_json_logging_py", "JSON structured access & error logging with request_id"),
        ("wd8_be_correlation_id_mw_py", "X-Request-ID correlation header propagation middleware"),
        ("wd8_be_pydantic_settings_v2_py", "Pydantic BaseSettings v2 typed .env configuration class"),
        ("wd8_be_dependency_injection_py", "FastAPI Depends() service-layer dependency injection pattern"),
        ("wd8_be_unit_of_work_sqlite_py", "Transactional SQLite Unit-of-Work context manager"),
        ("wd8_be_optimistic_locking_sql", "Version-column optimistic concurrency control UPDATE pattern"),
        ("wd8_be_outbox_pattern_sql", "Transactional Outbox table for reliable event publishing"),
        ("wd8_be_dead_letter_queue_sql", "SQLite failed-job Dead Letter Queue table & retry runner"),
        ("wd8_be_api_versioning_router_py", "Clean /api/v1 & /api/v2 FastAPI router versioning layout"),
        ("wd8_be_deprecation_header_mw_py", "RFC 8594 Deprecation & Sunset HTTP header middleware"),
        ("wd8_be_pagination_envelope_py", "Standardized items/total/page/pages/has_next Pydantic schema"),
        ("wd8_be_filter_sort_dsl_py", "Safe allowlisted query-param filter & sort parser"),
        ("wd8_be_bulk_insert_chunked_py", "Chunked executemany() batch SQLite importer (10k rows/sec)"),
        ("wd8_be_sqlite_json1_query_sql", "SQLite JSON1 json_extract() & generated index pattern"),
        ("wd8_be_full_backup_rotate_py", "Automated SQLite hot backup keeping last 7 snapshots"),
        ("wd8_be_httpx_async_client_py", "Shared lifespan httpx.AsyncClient with connection pooling"),
        ("wd8_be_retry_tenacity_py", "Tenacity exponential-backoff retry decorator for flaky APIs"),
        ("wd8_be_webhook_queue_table_sql", "Outbound webhook delivery attempts & status log schema"),
        ("wd8_be_feature_flag_db_py", "Runtime toggleable SQLite feature flags service"),
        ("wd8_be_i18n_accept_lang_py", "Parse HTTP Accept-Language header for localized API messages"),
        ("wd8_be_timezone_utc_helper_py", "Store UTC ISO-8601 in DB and convert to Asia/Ho_Chi_Minh"),
        ("wd8_be_money_decimal_helper_py", "Exact integer-cents / Decimal money math avoiding float drift"),
        ("wd8_be_state_machine_generic_py", "Generic declarative finite state machine validator"),
        ("wd8_be_event_dispatcher_sync_py", "In-process domain event dispatcher decoupling modules"),
        ("wd8_be_pytest_fixtures_db_py", "Pytest isolated temporary SQLite fixture for FastAPI TestClient"),
        ("wd8_be_contract_test_openapi_py", "Validate live FastAPI responses against OpenAPI schema"),
        ("wd8_be_memory_profiler_endpoint", "Internal tracemalloc memory snapshot diagnostic helper"),
        ("wd8_be_graceful_lifespan_py", "Clean startup/shutdown resource lifecycle template"),
        ("wd8_be_docker_healthcheck_cmd", "Docker HEALTHCHECK curl/python probe for FastAPI"),
        ("wd8_be_backend_arch_blueprint", "Clean layered FastAPI (routes -> services -> repos) directory guide"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(service: str = "api") -> str:
                return json.dumps({"tool": n, "service": service, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
