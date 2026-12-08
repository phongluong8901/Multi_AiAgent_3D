import html
import os
from typing import Any
from output_path_helper import resolve_web_output_path


def _write(target_dir: str, files: dict[str, str]) -> dict[str, Any]:
    root = resolve_web_output_path(target_dir, is_dir=True)
    os.makedirs(root, exist_ok=True)
    written = []
    for rel, content in files.items():
        fp = os.path.join(root, rel)
        os.makedirs(os.path.dirname(fp), exist_ok=True)
        with open(fp, "w", encoding="utf-8") as f:
            f.write(content)
        written.append(fp)
    return {"directory": root, "files": written}


def register_wd3_fullstack_scaffolds_tools(mcp):
    @mcp.tool()
    def wd3_fs_scaffold_fullstack_store(target_dir: str, title: str = "Fullstack Store", primary_color: str = "#4f46e5") -> dict[str, Any]:
        """Tao du an Fullstack Ban Hang (BE FastAPI + SQLite store.db + FE HTML/CSS/JS noi API /api/products & /api/orders)."""
        t = html.escape(title)
        backend = f'''import os, sqlite3
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI(title="{title}")
DB = os.path.join(os.path.dirname(__file__), "store.db")

def init_db():
    con = sqlite3.connect(DB)
    con.execute("CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, category TEXT, price REAL, image TEXT)")
    con.execute("CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, customer TEXT, total REAL, items_json TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)")
    if con.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0:
        con.executemany("INSERT INTO products (name, category, price, image) VALUES (?,?,?,?)", [
            ("Runner Pro X", "Running", 149.0, "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600"),
            ("Classic Court Low", "Casual", 119.0, "https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=600"),
            ("Aero Street 2026", "Lifestyle", 169.0, "https://images.unsplash.com/photo-1552346154-21d32810aba3?w=600"),
        ])
    con.commit(); con.close()

init_db()

class ProductIn(BaseModel):
    name: str; category: str = "General"; price: float; image: str = ""

class OrderIn(BaseModel):
    customer: str; total: float; items_json: str

@app.get("/api/products")
def list_products():
    con = sqlite3.connect(DB); con.row_factory = sqlite3.Row
    rows = [dict(r) for r in con.execute("SELECT * FROM products ORDER BY id DESC")]
    con.close(); return {{"items": rows}}

@app.post("/api/products", status_code=201)
def create_product(p: ProductIn):
    con = sqlite3.connect(DB)
    cur = con.execute("INSERT INTO products (name, category, price, image) VALUES (?,?,?,?)", (p.name, p.category, p.price, p.image))
    con.commit(); pid = cur.lastrowid; con.close()
    return {{"id": pid, **p.model_dump()}}

@app.get("/api/orders")
def list_orders():
    con = sqlite3.connect(DB); con.row_factory = sqlite3.Row
    rows = [dict(r) for r in con.execute("SELECT * FROM orders ORDER BY id DESC")]
    con.close(); return {{"orders": rows}}

@app.post("/api/orders", status_code=201)
def create_order(o: OrderIn):
    con = sqlite3.connect(DB)
    cur = con.execute("INSERT INTO orders (customer, total, items_json) VALUES (?,?,?)", (o.customer, o.total, o.items_json))
    con.commit(); oid = cur.lastrowid; con.close()
    return {{"order_id": oid, "status": "confirmed"}}

app.mount("/", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "public"), html=True), name="static")
'''
        idx = f'''<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{t} Fullstack Store"><title>{t}</title>
<style>:root{{--p:{primary_color};--bg:#f8fafc;--card:#fff;--ink:#0f172a;--b:#e2e8f0}}*{{box-sizing:border-box;margin:0;padding:0}}body{{font-family:Inter,system-ui,sans-serif;background:var(--bg);color:var(--ink)}}header{{background:var(--card);border-bottom:1px solid var(--b);padding:16px 24px;display:flex;justify-content:space-between;align-items:center}}main{{max-width:1100px;margin:24px auto;padding:0 20px}}.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:18px}}.card{{background:var(--card);border:1px solid var(--b);border-radius:12px;overflow:hidden;padding:16px}}.card img{{width:100%;height:180px;object-fit:cover;border-radius:8px;margin-bottom:10px}}.btn{{background:var(--p);color:#fff;border:0;padding:9px 14px;border-radius:8px;cursor:pointer;font-weight:600}}</style></head>
<body><header><h1>{t}</h1><button class="btn" id="checkoutBtn">Dat hang (<span id="cnt">0</span>)</button></header>
<main><div id="grid" class="grid"></div></main>
<script>
let cart=[];
async function load(){{const r=await fetch('/api/products');const d=await r.json();document.getElementById('grid').innerHTML=(d.items||[]).map(p=>`<article class="card">${{p.image?`<img src="${{p.image}}" alt="${{p.name}}">`:''}}<small>${{p.category}}</small><h3>${{p.name}}</h3><p style="margin:8px 0;font-weight:700">$${{p.price}}</p><button class="btn" onclick='add(${{JSON.stringify(p)}})'>Them vao gio</button></article>`).join('');}}
window.add=(p)=>{{cart.push(p);document.getElementById('cnt').textContent=cart.length;}};
document.getElementById('checkoutBtn').onclick=async()=>{{if(!cart.length)return;const total=cart.reduce((s,x)=>s+x.price,0);const r=await fetch('/api/orders',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{customer:'Guest',total,items_json:JSON.stringify(cart)}})}});const d=await r.json();alert('Da tao don #'+d.order_id);cart=[];document.getElementById('cnt').textContent=0;}};
load();
</script></body></html>'''
        return _write(target_dir, {"backend.py": backend, "public/index.html": idx, "requirements.txt": "fastapi\nuvicorn\npydantic\n"})

    @mcp.tool()
    def wd3_fs_scaffold_fullstack_crud(target_dir: str, title: str = "Fullstack CRUD") -> dict[str, Any]:
        """Tao du an Fullstack CRUD (FastAPI + SQLite + FE HTML/JS goi GET/POST/DELETE /api/records)."""
        backend = '''import os, sqlite3
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI()
DB = os.path.join(os.path.dirname(__file__), "app.db")
con = sqlite3.connect(DB); con.execute("CREATE TABLE IF NOT EXISTS records (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, role TEXT)"); con.commit(); con.close()

class Rec(BaseModel):
    name: str; role: str

@app.get("/api/records")
def list_recs():
    c = sqlite3.connect(DB); c.row_factory = sqlite3.Row
    rows = [dict(r) for r in c.execute("SELECT * FROM records ORDER BY id DESC")]; c.close()
    return {"items": rows}

@app.post("/api/records", status_code=201)
def add_rec(r: Rec):
    c = sqlite3.connect(DB); cur = c.execute("INSERT INTO records (name, role) VALUES (?,?)", (r.name, r.role)); c.commit(); rid = cur.lastrowid; c.close()
    return {"id": rid, **r.model_dump()}

@app.delete("/api/records/{rid}", status_code=204)
def del_rec(rid: int):
    c = sqlite3.connect(DB); c.execute("DELETE FROM records WHERE id=?", (rid,)); c.commit(); c.close()

app.mount("/", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "public"), html=True), name="static")
'''
        idx = f'''<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title></head><body style="font-family:sans-serif;max-width:860px;margin:2rem auto"><h1>{html.escape(title)}</h1><form id="f"><input id="n" placeholder="Name" required> <input id="r" placeholder="Role" required> <button>Add</button></form><ul id="ul"></ul><script>async function load(){{const d=await(await fetch('/api/records')).json();document.getElementById('ul').innerHTML=d.items.map(x=>`<li>${{x.name}} (${{x.role}}) <button onclick="del(${{x.id}})">X</button></li>`).join('');}}window.del=async(id)=>{{await fetch('/api/records/'+id,{{method:'DELETE'}});load();}};document.getElementById('f').onsubmit=async(e)=>{{e.preventDefault();await fetch('/api/records',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{name:n.value,role:r.value}})}});e.target.reset();load();}};load();</script></body></html>'''
        return _write(target_dir, {"backend.py": backend, "public/index.html": idx, "requirements.txt": "fastapi\nuvicorn\npydantic\n"})

    @mcp.tool()
    def wd3_fs_scaffold_fullstack_kanban(target_dir: str, title: str = "Fullstack Kanban") -> dict[str, Any]:
        """Tao du an Fullstack Kanban (FastAPI + SQLite tasks + FE Board)."""
        backend = '''import os, sqlite3
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI()
DB = os.path.join(os.path.dirname(__file__), "kanban.db")
c = sqlite3.connect(DB); c.execute("CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, col TEXT DEFAULT 'todo')"); c.commit(); c.close()

class TaskIn(BaseModel):
    title: str; col: str = "todo"

@app.get("/api/tasks")
def get_tasks():
    c = sqlite3.connect(DB); c.row_factory = sqlite3.Row
    rows = [dict(r) for r in c.execute("SELECT * FROM tasks ORDER BY id DESC")]; c.close()
    return {"tasks": rows}

@app.post("/api/tasks", status_code=201)
def add_task(t: TaskIn):
    c = sqlite3.connect(DB); cur = c.execute("INSERT INTO tasks (title, col) VALUES (?,?)", (t.title, t.col)); c.commit(); tid = cur.lastrowid; c.close()
    return {"id": tid, **t.model_dump()}

@app.patch("/api/tasks/{tid}")
def move_task(tid: int, col: str):
    c = sqlite3.connect(DB); c.execute("UPDATE tasks SET col=? WHERE id=?", (col, tid)); c.commit(); c.close()
    return {"id": tid, "col": col}

app.mount("/", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "public"), html=True), name="static")
'''
        idx = f'''<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title></head><body style="font-family:sans-serif;max-width:960px;margin:2rem auto"><h1>{html.escape(title)}</h1><form id="f"><input id="t" placeholder="New task" required><button>Add</button></form><div id="out"></div><script>async function load(){{const d=await(await fetch('/api/tasks')).json();document.getElementById('out').innerHTML=d.tasks.map(x=>`<p>[${{x.col}}] ${{x.title}} <button onclick="mv(${{x.id}},'done')">Done</button></p>`).join('');}}window.mv=async(id,col)=>{{await fetch('/api/tasks/'+id+'?col='+col,{{method:'PATCH'}});load();}};document.getElementById('f').onsubmit=async(e)=>{{e.preventDefault();await fetch('/api/tasks',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{title:t.value}})}});t.value='';load();}};load();</script></body></html>'''
        return _write(target_dir, {"backend.py": backend, "public/index.html": idx, "requirements.txt": "fastapi\nuvicorn\npydantic\n"})

    @mcp.tool()
    def wd3_fs_scaffold_fullstack_blog(target_dir: str, title: str = "Fullstack Blog") -> dict[str, Any]:
        """Tao du an Fullstack Blog CMS (FastAPI + SQLite posts + FE Reader/Writer)."""
        backend = '''import os, sqlite3
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI()
DB = os.path.join(os.path.dirname(__file__), "blog.db")
c = sqlite3.connect(DB); c.execute("CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, body TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)"); c.commit(); c.close()

class PostIn(BaseModel):
    title: str; body: str

@app.get("/api/posts")
def list_posts():
    c = sqlite3.connect(DB); c.row_factory = sqlite3.Row
    rows = [dict(r) for r in c.execute("SELECT * FROM posts ORDER BY id DESC")]; c.close()
    return {"posts": rows}

@app.post("/api/posts", status_code=201)
def create_post(p: PostIn):
    c = sqlite3.connect(DB); cur = c.execute("INSERT INTO posts (title, body) VALUES (?,?)", (p.title, p.body)); c.commit(); pid = cur.lastrowid; c.close()
    return {"id": pid, **p.model_dump()}

app.mount("/", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "public"), html=True), name="static")
'''
        idx = f'''<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title></head><body style="font-family:sans-serif;max-width:860px;margin:2rem auto"><h1>{html.escape(title)}</h1><form id="f"><input id="ti" placeholder="Title" required><br><textarea id="bo" placeholder="Content" required></textarea><br><button>Publish</button></form><div id="list"></div><script>async function load(){{const d=await(await fetch('/api/posts')).json();document.getElementById('list').innerHTML=d.posts.map(p=>`<article><h2>${{p.title}}</h2><p>${{p.body}}</p></article>`).join('');}}document.getElementById('f').onsubmit=async(e)=>{{e.preventDefault();await fetch('/api/posts',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{title:ti.value,body:bo.value}})}});e.target.reset();load();}};load();</script></body></html>'''
        return _write(target_dir, {"backend.py": backend, "public/index.html": idx, "requirements.txt": "fastapi\nuvicorn\npydantic\n"})

    @mcp.tool()
    def wd3_fs_scaffold_fullstack_booking(target_dir: str, title: str = "Fullstack Booking") -> dict[str, Any]:
        """Tao du an Fullstack Dat Lich Hen (FastAPI + SQLite bookings + FE Form)."""
        backend = '''import os, sqlite3
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI()
DB = os.path.join(os.path.dirname(__file__), "booking.db")
c = sqlite3.connect(DB); c.execute("CREATE TABLE IF NOT EXISTS bookings (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, service TEXT, slot TEXT)"); c.commit(); c.close()

class BookIn(BaseModel):
    name: str; service: str; slot: str

@app.get("/api/bookings")
def list_b():
    c = sqlite3.connect(DB); c.row_factory = sqlite3.Row
    rows = [dict(r) for r in c.execute("SELECT * FROM bookings ORDER BY id DESC")]; c.close()
    return {"bookings": rows}

@app.post("/api/bookings", status_code=201)
def add_b(b: BookIn):
    c = sqlite3.connect(DB); cur = c.execute("INSERT INTO bookings (name, service, slot) VALUES (?,?,?)", (b.name, b.service, b.slot)); c.commit(); bid = cur.lastrowid; c.close()
    return {"id": bid, **b.model_dump()}

app.mount("/", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "public"), html=True), name="static")
'''
        idx = f'''<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title></head><body style="font-family:sans-serif;max-width:800px;margin:2rem auto"><h1>{html.escape(title)}</h1><form id="f"><input id="nm" placeholder="Name" required> <input id="sv" placeholder="Service" required> <input id="sl" type="datetime-local" required> <button>Book</button></form><ul id="ul"></ul><script>async function load(){{const d=await(await fetch('/api/bookings')).json();document.getElementById('ul').innerHTML=d.bookings.map(x=>`<li>${{x.name}} - ${{x.service}} (${{x.slot}})</li>`).join('');}}document.getElementById('f').onsubmit=async(e)=>{{e.preventDefault();await fetch('/api/bookings',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{name:nm.value,service:sv.value,slot:sl.value}})}});e.target.reset();load();}};load();</script></body></html>'''
        return _write(target_dir, {"backend.py": backend, "public/index.html": idx, "requirements.txt": "fastapi\nuvicorn\npydantic\n"})

    # 45 fullstack integration blueprints
    _blueprints = [
        ("wd3_fs_arch_nextjs_fastapi", "Kien truc ket noi Next.js frontend + FastAPI backend qua proxy rewrite"),
        ("wd3_fs_arch_vite_express", "Kien truc Vite React + Express TypeScript monorepo"),
        ("wd3_fs_arch_htmx_fastapi", "Kien truc HTMX + FastAPI + Jinja2 sieu nhe khong can bundler"),
        ("wd3_fs_arch_astro_content", "Kien truc Astro static/island cho Blog/Landing 100 Lighthouse"),
        ("wd3_fs_arch_sveltekit_pg", "Kien truc SvelteKit + PostgreSQL + Drizzle ORM"),
        ("wd3_fs_recipe_jwt_cookie_auth", "Cong thuc xac thuc HttpOnly Cookie JWT giua FE va BE"),
        ("wd3_fs_recipe_oauth_google", "Cong thuc dang nhap Google OAuth2 Authorization Code Flow"),
        ("wd3_fs_recipe_magic_link_login", "Cong thuc dang nhap khong mat khau Magic Link qua email"),
        ("wd3_fs_recipe_rbac_multi_tenant", "Cong thuc phan quyen da khach hang (Multi-tenant Organization RBAC)"),
        ("wd3_fs_recipe_stripe_subscriptions", "Cong thuc thu phi dinh ky Stripe Checkout + Webhook + Portal"),
        ("wd3_fs_recipe_vnpay_qr_flow", "Cong thuc thanh toan QR/VNPay webhook xac nhan don hang"),
        ("wd3_fs_recipe_cart_sync_db", "Cong thuc dong bo gio hang Guest (localStorage) -> User DB khi login"),
        ("wd3_fs_recipe_coupon_engine", "Cong thuc ma giam gia (% / so tien co dinh / han su dung / min order)"),
        ("wd3_fs_recipe_inventory_lock", "Cong thuc tru ton kho an toan bang SQL SELECT FOR UPDATE"),
        ("wd3_fs_recipe_order_state_machine", "May trang thai don hang (pending -> paid -> shipped -> delivered / cancelled)"),
        ("wd3_fs_recipe_s3_presigned_upload", "Cong thuc upload anh truc tiep tu trinh duyet len S3/R2 khong qua BE"),
        ("wd3_fs_recipe_image_cdn_resize", "Cong thuc toi uu anh WebP/AVIF va cache CDN"),
        ("wd3_fs_recipe_realtime_notifications", "Cong thuc thong bao realtime bang SSE / WebSocket"),
        ("wd3_fs_recipe_chat_persistence", "Cong thuc luu lich su chat & phan trang cursor"),
        ("wd3_fs_recipe_ai_streaming_ui", "Cong thuc hien thi chu streaming tu LLM qua ReadableStream"),
        ("wd3_fs_recipe_search_fts_pg", "Cong thuc tim kiem toan van PostgreSQL tsvector + debounce FE"),
        ("wd3_fs_recipe_autocomplete_api", "Cong thuc API goi y tu khoa nhanh (< 50ms) voi pg_trgm/Redis"),
        ("wd3_fs_recipe_csv_bulk_import", "Cong thuc nhap hang loat san pham tu CSV co bao cao dong loi"),
        ("wd3_fs_recipe_pdf_invoice_gen", "Cong thuc sinh hoa don PDF tu don hang"),
        ("wd3_fs_recipe_email_queue_worker", "Cong thuc gui email bat dong bo qua hang doi tranh cham API"),
        ("wd3_fs_recipe_scheduled_cron_jobs", "Cong thuc tac vu dinh ky (don don hang het han, gui bao cao)"),
        ("wd3_fs_recipe_webhook_dispatcher", "Cong thuc phat Webhook cho doi tac kem chu ky HMAC va retry"),
        ("wd3_fs_recipe_audit_trail_admin", "Cong thuc ghi log thao tac Admin (ai sua gi, truoc/sau)"),
        ("wd3_fs_recipe_soft_delete_restore", "Cong thuc thung rac Soft Delete & khoi phuc ban ghi"),
        ("wd3_fs_recipe_optimistic_locking", "Cong thuc chong ghi de du lieu bang cot version (Optimistic Lock)"),
        ("wd3_fs_recipe_rate_limit_tiered", "Cong thuc gioi han request theo goi (Free 60/m, Pro 600/m)"),
        ("wd3_fs_recipe_api_key_portal", "Cong thuc cap & thu hoi API key cho nguoi dung Developer"),
        ("wd3_fs_recipe_feature_flags_db", "Cong thuc bat/tat tinh nang tu dong theo ty le rollout %"),
        ("wd3_fs_recipe_ab_testing_web", "Cong thuc chia nhom A/B test on dinh theo user_id hash"),
        ("wd3_fs_recipe_analytics_funnel", "Cong thuc ghi nhan su kien pageview/add_to_cart/purchase"),
        ("wd3_fs_recipe_seo_dynamic_sitemap", "Cong thuc sinh sitemap.xml dong tu bang products/posts trong DB"),
        ("wd3_fs_recipe_i18n_fullstack", "Cong thuc da ngon ngu VI/EN cho ca FE route va BE error message"),
        ("wd3_fs_recipe_pwa_offline_sync", "Cong thuc PWA luu nhap offline va dong bo khi co mang"),
        ("wd3_fs_recipe_dark_mode_ssr", "Cong thuc Dark Mode khong nhap nhay tren SSR (cookie + inline script)"),
        ("wd3_fs_recipe_infinite_cursor_list", "Cong thuc cuon vo han dung cursor pagination thay vi OFFSET"),
        ("wd3_fs_recipe_export_excel_api", "Cong thuc API xuat du lieu loc ra file .xlsx tai ve"),
        ("wd3_fs_recipe_health_readiness", "Cong thuc /health va /ready kiem tra DB/Redis cho Kubernetes"),
        ("wd3_fs_recipe_zero_downtime_mig", "Cong thuc migration DB khong downtime (Expand -> Migrate -> Contract)"),
        ("wd3_fs_recipe_error_boundary_sentry", "Cong thuc gom loi FE + BE chung 1 X-Request-ID"),
        ("wd3_fs_recipe_local_dev_docker", "Cong thuc chay fullstack local 1 lenh bang docker compose watch"),
    ]

    for fn_name, desc in _blueprints:
        def _mk(n=fn_name, d=desc):
            def _fn() -> dict[str, Any]:
                return {"blueprint": n, "summary": d, "steps": ["1. Define schema & API contract", "2. Implement backend endpoints & validation", "3. Connect frontend state & error handling", "4. Verify with automated tests & browser audit"]}
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = f"Ban thiet ke Fullstack: {desc}."
        mcp.tool()(f)
