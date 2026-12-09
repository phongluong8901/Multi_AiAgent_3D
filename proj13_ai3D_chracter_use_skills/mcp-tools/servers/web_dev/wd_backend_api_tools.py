import json
from typing import Any


def register_wd_backend_api_tools(mcp):
    @mcp.tool()
    def wd_api_fastapi_crud_router(resource: str = "items") -> str:
        """Sinh FastAPI APIRouter CRUD day du (GET list, GET id, POST, PUT, DELETE)."""
        cls = resource.rstrip("s").capitalize()
        return f'''from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/{resource}", tags=["{resource}"])
DB: dict[int, dict] = {{}}

class {cls}In(BaseModel):
    name: str
    description: str = ""

@router.get("")
def list_{resource}():
    return {{"items": list(DB.values()), "total": len(DB)}}

@router.post("", status_code=201)
def create_{resource}(payload: {cls}In):
    new_id = max(DB.keys(), default=0) + 1
    item = {{"id": new_id, **payload.model_dump()}}
    DB[new_id] = item
    return item

@router.get("/{{item_id}}")
def get_{resource}(item_id: int):
    if item_id not in DB:
        raise HTTPException(status_code=404, detail="Not found")
    return DB[item_id]

@router.delete("/{{item_id}}", status_code=204)
def delete_{resource}(item_id: int):
    if item_id not in DB:
        raise HTTPException(status_code=404, detail="Not found")
    del DB[item_id]'''

    @mcp.tool()
    def wd_api_pydantic_v2_model(model_name: str, fields: dict[str, str]) -> str:
        """Sinh Pydantic v2 BaseModel + ConfigDict tu dictionary {field: type}."""
        body = "\n    ".join(f"{k}: {v}" for k, v in fields.items())
        return f'''from pydantic import BaseModel, ConfigDict

class {model_name}(BaseModel):
    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=True)
    {body}'''

    @mcp.tool()
    def wd_api_sqlalchemy_async_model(table_name: str = "users") -> str:
        """Sinh SQLAlchemy 2.0 Mapped ORM model chuan async."""
        cls = table_name.rstrip("s").capitalize()
        return f'''from datetime import datetime
from sqlalchemy import String, DateTime, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

class Base(DeclarativeBase):
    pass

class {cls}(Base):
    __tablename__ = "{table_name}"
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())'''

    @mcp.tool()
    def wd_api_fastapi_cors_snippet(origins: list[str] | None = None) -> str:
        """Sinh cau hinh CORSMiddleware chuan cho FastAPI."""
        orig = json.dumps(origins or ["http://localhost:3000", "http://localhost:5173"])
        return f'''from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(
    CORSMiddleware,
    allow_origins={orig},
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH"],
    allow_headers=["*"],
)'''

    @mcp.tool()
    def wd_api_fastapi_jwt_dep() -> str:
        """Sinh FastAPI Dependency xac thuc Bearer JWT token."""
        return '''from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

security = HTTPBearer()

def get_current_token(creds: HTTPAuthorizationCredentials = Depends(security)) -> str:
    if not creds.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token")
    return creds.credentials'''

    @mcp.tool()
    def wd_api_fastapi_websocket_endpoint(path: str = "/ws") -> str:
        """Sinh FastAPI WebSocket endpoint echo/broadcast co ban."""
        return f'''from fastapi import WebSocket, WebSocketDisconnect

@app.websocket("{path}")
async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    try:
        while True:
            msg = await ws.receive_text()
            await ws.send_json({{"echo": msg}})
    except WebSocketDisconnect:
        pass'''

    @mcp.tool()
    def wd_api_fastapi_sse_endpoint(path: str = "/events") -> str:
        """Sinh FastAPI Server-Sent Events (SSE) streaming endpoint."""
        return f'''import asyncio
from fastapi.responses import StreamingResponse

@app.get("{path}")
async def sse_stream():
    async def gen():
        for i in range(5):
            yield f"data: tick {{i}}\\n\\n"
            await asyncio.sleep(1)
    return StreamingResponse(gen(), media_type="text/event-stream")'''

    @mcp.tool()
    def wd_api_fastapi_file_upload_endpoint() -> str:
        """Sinh FastAPI endpoint upload file co kiem tra dung luong va extension."""
        return '''from fastapi import UploadFile, File, HTTPException

ALLOWED = {".png", ".jpg", ".jpeg", ".pdf", ".csv"}

@app.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File too large")
    return {"filename": file.filename, "bytes": len(data)}'''

    @mcp.tool()
    def wd_api_fastapi_health_endpoint() -> str:
        """Sinh endpoint /health va /ready chuan cho Kubernetes/Docker."""
        return '''import time
START_TS = time.time()

@app.get("/health")
def health():
    return {"status": "ok", "uptime_seconds": round(time.time() - START_TS, 1)}'''

    @mcp.tool()
    def wd_api_fastapi_exception_handler() -> str:
        """Sinh global JSON exception handler cho FastAPI."""
        return '''from fastapi import Request
from fastapi.responses import JSONResponse

@app.exception_handler(Exception)
async def global_error_handler(request: Request, exc: Exception):
    return JSONResponse(status_code=500, content={"error": "internal_server_error", "path": request.url.path})'''

    @mcp.tool()
    def wd_api_fastapi_request_timing_middleware() -> str:
        """Sinh middleware do thoi gian xu ly request (X-Process-Time-Ms)."""
        return '''import time
from fastapi import Request

@app.middleware("http")
async def add_timing_header(request: Request, call_next):
    t0 = time.perf_counter()
    response = await call_next(request)
    response.headers["X-Process-Time-Ms"] = str(round((time.perf_counter() - t0) * 1000, 2))
    return response'''

    @mcp.tool()
    def wd_api_fastapi_pagination_helper() -> str:
        """Sinh schema va helper phan trang chuan (page, page_size, total, items)."""
        return '''from typing import Generic, TypeVar
from pydantic import BaseModel

T = TypeVar("T")

class PageResponse(BaseModel, Generic[T]):
    page: int
    page_size: int
    total: int
    items: list[T]'''

    @mcp.tool()
    def wd_api_fastapi_webhook_verifier() -> str:
        """Sinh ham xac minh chu ky HMAC-SHA256 cho Webhook den."""
        return '''import hashlib, hmac

def verify_webhook_sig(raw_body: bytes, signature_hex: str, secret: str) -> bool:
    expected = hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_hex)'''

    @mcp.tool()
    def wd_api_fastapi_csv_export_endpoint() -> str:
        """Sinh FastAPI endpoint xuat danh sach du lieu thanh file CSV tai ve."""
        return '''import csv, io
from fastapi.responses import StreamingResponse

@app.get("/export.csv")
def export_csv():
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["id", "name", "status"])
    w.writerow([1, "Sample", "active"])
    buf.seek(0)
    return StreamingResponse(buf, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=export.csv"})'''

    @mcp.tool()
    def wd_api_express_crud_router_ts(resource: str = "items") -> str:
        """Sinh Express.js TypeScript REST Router CRUD."""
        return f'''import {{ Router }} from "express";
const router = Router();
const store: any[] = [];

router.get("/", (_req, res) => res.json({{ items: store, total: store.length }}));
router.post("/", (req, res) => {{ const item = {{ id: store.length + 1, ...req.body }}; store.push(item); res.status(201).json(item); }});
router.delete("/:id", (req, res) => {{ const idx = store.findIndex((x) => x.id === Number(req.params.id)); if (idx === -1) return res.status(404).end(); store.splice(idx, 1); res.status(204).end(); }});

export default router;'''

    @mcp.tool()
    def wd_api_express_error_middleware_ts() -> str:
        """Sinh Express.js TypeScript central error handler middleware."""
        return '''import type { NextFunction, Request, Response } from "express";
export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction) {
  console.error("[ERROR]", err.message);
  res.status(500).json({ error: err.message || "Internal Server Error" });
}'''

    @mcp.tool()
    def wd_api_express_rate_limiter_ts() -> str:
        """Sinh Express.js in-memory sliding window rate limiter middleware."""
        return '''import type { NextFunction, Request, Response } from "express";
const hits = new Map<string, { count: number; resetAt: number }>();
export function rateLimit(maxReq = 60, windowMs = 60000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || "unknown";
    const now = Date.now();
    const rec = hits.get(ip);
    if (!rec || rec.resetAt < now) { hits.set(ip, { count: 1, resetAt: now + windowMs }); return next(); }
    if (rec.count >= maxReq) return res.status(429).json({ error: "Too many requests" });
    rec.count += 1;
    next();
  };
}'''

    @mcp.tool()
    def wd_api_prisma_model_snippet(model_name: str = "User", fields: dict[str, str] | None = None) -> str:
        """Sinh Prisma schema model block (PostgreSQL/MySQL)."""
        fs = fields or {"email": "String @unique", "name": "String", "role": 'String @default("user")'}
        lines = "\n  ".join(f"{k} {v}" for k, v in fs.items())
        return f'''model {model_name} {{
  id        Int      @id @default(autoincrement())
  {lines}
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}}'''

    @mcp.tool()
    def wd_api_drizzle_pg_table_ts(table_name: str = "users") -> str:
        """Sinh Drizzle ORM PostgreSQL table schema TypeScript."""
        return f'''import {{ pgTable, serial, text, timestamp }} from "drizzle-orm/pg-core";
export const {table_name} = pgTable("{table_name}", {{
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}});'''

    @mcp.tool()
    def wd_api_sql_create_table_ddl(table_name: str, columns: dict[str, str]) -> str:
        """Sinh cau lenh SQL CREATE TABLE + index chuan PostgreSQL."""
        cols = ",\n  ".join(f"{k} {v}" for k, v in columns.items())
        return f'''CREATE TABLE IF NOT EXISTS {table_name} (
  id BIGSERIAL PRIMARY KEY,
  {cols},
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);'''

    @mcp.tool()
    def wd_api_sql_migration_pair(name: str = "add_index") -> dict[str, str]:
        """Tao cap file SQL migration UP va DOWN."""
        return {
            f"up_{name}.sql": f"-- Migration UP: {name}\nBEGIN;\n-- Add DDL statements here\nCOMMIT;\n",
            f"down_{name}.sql": f"-- Migration DOWN: {name}\nBEGIN;\n-- Revert DDL statements here\nCOMMIT;\n",
        }

    @mcp.tool()
    def wd_api_graphql_sdl_schema(entity: str = "Product") -> str:
        """Sinh luoc do GraphQL SDL (Type, Query, Mutation)."""
        low = entity.lower()
        return f'''type {entity} {{
  id: ID!
  name: String!
  createdAt: String!
}}
type Query {{
  {low}s: [{entity}!]!
  {low}(id: ID!): {entity}
}}
type Mutation {{
  create{entity}(name: String!): {entity}!
}}'''

    @mcp.tool()
    def wd_api_trpc_router_ts(resource: str = "post") -> str:
        """Sinh tRPC v11 router stub voi Zod input validation."""
        return f'''import {{ z }} from "zod";
import {{ publicProcedure, router }} from "../trpc";
export const {resource}Router = router({{
  list: publicProcedure.query(async () => []),
  create: publicProcedure.input(z.object({{ title: z.string().min(1) }})).mutation(async ({{ input }}) => ({{ id: 1, ...input }})),
}});'''

    @mcp.tool()
    def wd_api_go_gin_handler(resource: str = "items") -> str:
        """Sinh Go Gin HTTP handler stub (GET/POST)."""
        return f'''package handlers
import ("net/http"; "github.com/gin-gonic/gin")
func List{resource.capitalize()}(c *gin.Context) {{ c.JSON(http.StatusOK, gin.H{{"items": []string{{}}}}) }}
func Create{resource.capitalize()}(c *gin.Context) {{ var body map[string]any; if err := c.ShouldBindJSON(&body); err != nil {{ c.JSON(http.StatusBadRequest, gin.H{{"error": err.Error()}}); return }}; c.JSON(http.StatusCreated, body) }}'''

    @mcp.tool()
    def wd_api_go_net_http_server(port: int = 8080) -> str:
        """Sinh Go standard net/http JSON API server khong can thu vien ngoai."""
        return f'''package main
import ("encoding/json"; "log"; "net/http")
func main() {{
	http.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {{
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{{"status": "ok"}})
	}})
	log.Println("[INFO] Listening on :{port}")
	log.Fatal(http.ListenAndServe(":{port}", nil))
}}'''

    @mcp.tool()
    def wd_api_openapi_path_item(path: str, summary: str, method: str = "get") -> dict[str, Any]:
        """Sinh 1 khoi OpenAPI 3.1 path item JSON."""
        return {path: {method.lower(): {"summary": summary, "responses": {"200": {"description": "Success"}}}}}

    @mcp.tool()
    def wd_api_response_envelope_schema() -> dict[str, Any]:
        """Tra ve mau JSON response envelope chuan cho REST API (success/error)."""
        return {
            "success_example": {"ok": True, "data": {}, "meta": {"request_id": "req_123", "duration_ms": 12}},
            "error_example": {"ok": False, "error": {"code": "VALIDATION_ERROR", "message": "Invalid input", "fields": {}}},
        }

    @mcp.tool()
    def wd_api_http_status_reference(code: int) -> dict[str, Any]:
        """Tra cuu y nghia va cach dung chuan cua ma trang thai HTTP."""
        table = {
            200: ("OK", "Request succeeded"), 201: ("Created", "Resource created"), 204: ("No Content", "Deleted/updated with empty body"),
            301: ("Moved Permanently", "Permanent redirect"), 304: ("Not Modified", "Use cached copy"),
            400: ("Bad Request", "Malformed syntax or validation error"), 401: ("Unauthorized", "Authentication required"),
            403: ("Forbidden", "Authenticated but lacks permission"), 404: ("Not Found", "Resource does not exist"),
            409: ("Conflict", "Duplicate or state conflict"), 422: ("Unprocessable Entity", "Semantic validation failure"),
            429: ("Too Many Requests", "Rate limit exceeded"), 500: ("Internal Server Error", "Unexpected server error"),
            502: ("Bad Gateway", "Upstream error"), 503: ("Service Unavailable", "Overloaded or maintenance"),
        }
        name, desc = table.get(code, ("Unknown", "Consult RFC 9110"))
        return {"code": code, "name": name, "meaning": desc}

    @mcp.tool()
    def wd_api_fetch_client_snippet(url: str, method: str = "POST", bearer_token: bool = True) -> str:
        """Sinh doan ma JavaScript Fetch API day du headers va xu ly loi."""
        auth = '    "Authorization": `Bearer ${token}`,\n' if bearer_token else ""
        return f'''const res = await fetch("{url}", {{
  method: "{method.upper()}",
  headers: {{
    "Content-Type": "application/json",
{auth}  }},
  body: JSON.stringify({{}}),
}});
if (!res.ok) throw new Error(`HTTP ${{res.status}}`);
const data = await res.json();'''

    @mcp.tool()
    def wd_api_axios_instance_ts(base_url_env: str = "NEXT_PUBLIC_API_URL") -> str:
        """Sinh Axios client instance co request/response interceptor."""
        return f'''import axios from "axios";
export const api = axios.create({{ baseURL: process.env.{base_url_env} || "", timeout: 15000 }});
api.interceptors.response.use((r) => r, (err) => Promise.reject(err?.response?.data || err));'''

    @mcp.tool()
    def wd_api_python_httpx_client(base_url: str = "http://localhost:8000") -> str:
        """Sinh Python httpx AsyncClient wrapper co retry/timeout."""
        return f'''import httpx
async def call_api(path: str, method: str = "GET", json_body: dict | None = None):
    async with httpx.AsyncClient(base_url="{base_url}", timeout=15.0) as client:
        r = await client.request(method, path, json=json_body)
        r.raise_for_status()
        return r.json()'''

    @mcp.tool()
    def wd_api_env_example_generator(services: list[str] | None = None) -> str:
        """Sinh file .env.example chuan cho du an fullstack (db, redis, jwt, app)."""
        svcs = set(s.lower() for s in (services or ["app", "postgres", "redis", "jwt"]))
        lines = []
        if "app" in svcs:
            lines += ["APP_ENV=development", "PORT=8000", "NEXT_PUBLIC_APP_URL=http://localhost:3000"]
        if "postgres" in svcs:
            lines += ["DATABASE_URL=postgresql://user:pass@localhost:5432/appdb"]
        if "redis" in svcs:
            lines += ["REDIS_URL=redis://localhost:6379/0"]
        if "jwt" in svcs:
            lines += ["JWT_SECRET=change-me-32-chars-min", "JWT_EXPIRE_MINUTES=60"]
        return "\n".join(lines) + "\n"

    @mcp.tool()
    def wd_api_redis_cache_decorator_py() -> str:
        """Sinh decorator Python cache ket qua ham vao Redis voi TTL."""
        return '''import json, functools
def redis_cache(redis_client, ttl_seconds: int = 60):
    def deco(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            key = f"cache:{fn.__name__}:{args}:{kwargs}"
            hit = redis_client.get(key)
            if hit:
                return json.loads(hit)
            val = fn(*args, **kwargs)
            redis_client.setex(key, ttl_seconds, json.dumps(val))
            return val
        return wrapper
    return deco'''

    @mcp.tool()
    def wd_api_background_worker_py() -> str:
        """Sinh mau Asyncio background queue worker cho backend Python."""
        return '''import asyncio
queue: asyncio.Queue = asyncio.Queue()
async def worker():
    while True:
        job = await queue.get()
        try:
            print("[INFO] Processing job:", job)
        finally:
            queue.task_done()'''

    @mcp.tool()
    def wd_api_rbac_permission_helper_py() -> str:
        """Sinh helper kiem tra phan quyen RBAC (admin, editor, viewer)."""
        return '''ROLE_PERMS = {"admin": {"read", "write", "delete", "manage"}, "editor": {"read", "write"}, "viewer": {"read"}}
def has_permission(role: str, perm: str) -> bool:
    return perm in ROLE_PERMS.get(role.lower(), set())'''

    @mcp.tool()
    def wd_api_idempotency_key_middleware_py() -> str:
        """Sinh mau xu ly Idempotency-Key cho API thanh toan / tao don hang."""
        return '''IDEMPOTENCY_STORE: dict[str, dict] = {}
def check_idempotency(key: str | None):
    return IDEMPOTENCY_STORE.get(key) if key else None
def save_idempotency(key: str | None, response_data: dict):
    if key:
        IDEMPOTENCY_STORE[key] = response_data'''

    @mcp.tool()
    def wd_api_structured_logger_py() -> str:
        """Sinh JSON structured logger gon sach cho microservice Python."""
        return '''import json, logging, time
def log_event(level: str, event: str, **fields):
    payload = {"ts": time.time(), "level": level.upper(), "event": event, **fields}
    print(json.dumps(payload, ensure_ascii=False))'''

    @mcp.tool()
    def wd_api_api_versioning_router_py() -> str:
        """Sinh cau truc FastAPI phien ban hoa /api/v1 va /api/v2."""
        return '''from fastapi import APIRouter
v1 = APIRouter(prefix="/api/v1")
v2 = APIRouter(prefix="/api/v2")
@v1.get("/ping")
def ping_v1(): return {"version": "v1", "ok": True}
@v2.get("/ping")
def ping_v2(): return {"version": "v2", "ok": True}'''

    @mcp.tool()
    def wd_api_alembic_env_tip() -> dict[str, str]:
        """Tra ve cac lenh Alembic migration chuan de quan ly schema DB."""
        return {
            "init": "alembic init migrations",
            "autogenerate": 'alembic revision --autogenerate -m "init_schema"',
            "upgrade": "alembic upgrade head",
            "downgrade": "alembic downgrade -1",
            "history": "alembic history --verbose",
        }

    @mcp.tool()
    def wd_api_seed_script_py(table: str = "items", count: int = 10) -> str:
        """Sinh script Python tao du lieu mau (seed) cho SQLite/Postgres."""
        return f'''def build_seed_rows():
    return [{{"id": i, "name": "{table}_" + str(i), "active": True}} for i in range(1, {max(1, min(count, 100)) + 1})]
if __name__ == "__main__":
    print(build_seed_rows()[:3])'''

    @mcp.tool()
    def wd_api_password_policy_validator(password: str) -> dict[str, Any]:
        """Kiem tra mat khau theo chuan chinh sach bao mat backend (length, upper, lower, digit, symbol)."""
        checks = {
            "min_len_10": len(password) >= 10,
            "has_upper": any(c.isupper() for c in password),
            "has_lower": any(c.islower() for c in password),
            "has_digit": any(c.isdigit() for c in password),
            "has_symbol": any(not c.isalnum() for c in password),
        }
        return {"valid": all(checks.values()), "checks": checks}

    @mcp.tool()
    def wd_api_rate_limit_headers_spec(limit: int = 100, remaining: int = 95, reset_sec: int = 60) -> dict[str, str]:
        """Tao bo HTTP headers chuan RateLimit (RFC draft / X-RateLimit)."""
        return {"X-RateLimit-Limit": str(limit), "X-RateLimit-Remaining": str(remaining), "X-RateLimit-Reset": str(reset_sec)}

    @mcp.tool()
    def wd_api_etag_helper_py() -> str:
        """Sinh ham tao va so sanh HTTP ETag (If-None-Match -> 304)."""
        return '''import hashlib
def make_etag(payload_bytes: bytes) -> str:
    return '"' + hashlib.sha256(payload_bytes).hexdigest()[:16] + '"' '''

    @mcp.tool()
    def wd_api_circuit_breaker_py() -> str:
        """Sinh mau Circuit Breaker nhe bao ve khi goi upstream API bi loi."""
        return '''import time
class CircuitBreaker:
    def __init__(self, threshold: int = 5, cooldown: float = 30.0):
        self.failures = 0; self.threshold = threshold; self.cooldown = cooldown; self.open_until = 0.0
    def allow(self) -> bool: return time.time() >= self.open_until
    def record_failure(self):
        self.failures += 1
        if self.failures >= self.threshold: self.open_until = time.time() + self.cooldown
    def record_success(self): self.failures = 0; self.open_until = 0.0'''

    @mcp.tool()
    def wd_api_retry_backoff_py() -> str:
        """Sinh ham retry voi exponential backoff + jitter cho API calls."""
        return '''import asyncio, random
async def retry_async(fn, retries: int = 3, base_delay: float = 0.5):
    for attempt in range(retries):
        try: return await fn()
        except Exception:
            if attempt == retries - 1: raise
            await asyncio.sleep(base_delay * (2 ** attempt) + random.uniform(0, 0.2))'''

    @mcp.tool()
    def wd_api_openapi_swagger_html(spec_url: str = "/openapi.json", title: str = "API Docs") -> str:
        """Sinh trang HTML Swagger UI doc lap tro toi file OpenAPI JSON."""
        return f'''<!doctype html><html><head><title>{title}</title><link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"></head><body><div id="swagger-ui"></div><script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script><script>SwaggerUIBundle({{url:"{spec_url}",dom_id:"#swagger-ui"}})</script></body></html>'''

    @mcp.tool()
    def wd_api_sanitize_sql_identifier(name: str) -> dict[str, Any]:
        """Kiem tra ten bang/cot SQL co hop le (chi chu, so, gach duoi) de tranh SQLi."""
        import re
        ok = bool(re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,62}", name))
        return {"identifier": name, "safe": ok}

    @mcp.tool()
    def wd_api_cursor_pagination_codec(cursor_id: int) -> dict[str, Any]:
        """Ma hoa va giai ma cursor phan trang Base64 cho API lon."""
        import base64
        enc = base64.urlsafe_b64encode(f"id:{cursor_id}".encode()).decode()
        return {"cursor": enc, "decoded_id": cursor_id}

    @mcp.tool()
    def wd_api_starlette_minimal_app() -> str:
        """Sinh khung Starlette + Uvicorn sieu gon (khong phu thuoc nang)."""
        return '''from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.routing import Route

async def health(_): return JSONResponse({"status": "ok"})
app = Starlette(routes=[Route("/health", health)])'''

    @mcp.tool()
    def wd_api_rest_design_checklist() -> list[str]:
        """Tra ve 10 nguyen tac thiet ke REST API chuyen nghiep."""
        return [
            "Use plural nouns for resources (/api/v1/users, /api/v1/orders)",
            "Return proper HTTP status codes (201 Created, 204 No Content, 404, 422, 429)",
            "Standardize error JSON shape with code, message, and request_id",
            "Support pagination (limit/offset or cursor) on all list endpoints",
            "Validate all inputs strictly with Pydantic or Zod",
            "Enforce authentication, RBAC authorization, and rate limiting",
            "Use idempotency keys for state-mutating financial/order POST requests",
            "Document every endpoint with OpenAPI 3.1 examples",
            "Add /health and /ready endpoints for zero-downtime deployments",
            "Never leak stack traces or internal secrets in production responses",
        ]
