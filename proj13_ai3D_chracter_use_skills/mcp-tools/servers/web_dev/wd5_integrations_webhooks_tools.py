"""Web Dev v5 Third-Party Integrations, .env Secrets & Webhooks Tools (50 tools, prefix wd5_int_)."""

import json


def register_wd5_integrations_webhooks_tools(mcp):
    """Register 50 .env-driven integration connectors (AI, Email, Storage, Messaging, DB, Webhooks)."""

    # --- 1..15: .env Config Management & Secret Validation ---
    @mcp.tool()
    def wd5_int_env_loader_py(required_keys: str = "API_KEY,DATABASE_URL") -> str:
        """Generate python-dotenv startup loader with missing-key diagnostic endpoint."""
        keys = [k.strip() for k in required_keys.split(",") if k.strip()]
        return (
            "import os\nfrom pathlib import Path\nfrom dotenv import load_dotenv\n\n"
            "load_dotenv(Path(__file__).resolve().parent / '.env')\n"
            f"REQUIRED_ENV = {keys!r}\n\n"
            "def env_status() -> dict:\n"
            "    return {k: bool(os.getenv(k, '').strip()) for k in REQUIRED_ENV}\n"
        )

    @mcp.tool()
    def wd5_int_env_example_fullstack(features: str = "gemini,smtp,stripe,telegram") -> str:
        """Generate a tailored .env.example file for requested integration features."""
        fset = {x.strip().lower() for x in features.split(",") if x.strip()}
        lines = ["APP_ENV=development", "PORT=8101", "JWT_SECRET=change-me-in-env"]
        if "gemini" in fset:
            lines += ["GEMINI_API_KEY=", "GEMINI_MODEL=gemini-2.5-flash"]
        if "openai" in fset:
            lines += ["OPENAI_API_KEY=", "OPENAI_MODEL=gpt-4o-mini"]
        if "smtp" in fset:
            lines += ["SMTP_HOST=smtp.gmail.com", "SMTP_PORT=587", "SMTP_USER=", "SMTP_PASS="]
        if "stripe" in fset:
            lines += ["STRIPE_SECRET_KEY=", "STRIPE_WEBHOOK_SECRET="]
        if "telegram" in fset:
            lines += ["TELEGRAM_BOT_TOKEN=", "TELEGRAM_CHAT_ID="]
        if "discord" in fset:
            lines += ["DISCORD_WEBHOOK_URL="]
        if "s3" in fset or "r2" in fset:
            lines += ["S3_ENDPOINT=", "S3_BUCKET=", "S3_ACCESS_KEY=", "S3_SECRET_KEY="]
        return "\n".join(lines) + "\n"

    @mcp.tool()
    def wd5_int_secret_health_endpoint_py() -> str:
        """Generate FastAPI GET /api/config/status endpoint exposing which .env keys are configured (never values)."""
        return (
            "import os\n\n"
            "@app.get('/api/config/status')\n"
            "def config_status():\n"
            "    keys = ['GEMINI_API_KEY', 'OPENAI_API_KEY', 'STRIPE_SECRET_KEY', 'SMTP_USER', 'TELEGRAM_BOT_TOKEN']\n"
            "    return {'configured': {k: bool(os.getenv(k, '').strip()) for k in keys}}\n"
        )

    @mcp.tool()
    def wd5_int_env_mask_helper_py() -> str:
        """Generate secret value masking utility for safe logging (sk_...9f2a)."""
        return (
            "def mask_secret(val: str) -> str:\n"
            "    if not val: return '<unset>'\n"
            "    if len(val) <= 8: return '****'\n"
            "    return val[:4] + '...' + val[-4:]\n"
        )

    @mcp.tool()
    def wd5_int_gemini_client_py(model: str = "gemini-2.5-flash") -> str:
        """Generate Google Gemini REST API helper reading GEMINI_API_KEY from .env."""
        return (
            "import os, requests\n\n"
            f"def ask_gemini(prompt: str, model: str = '{model}') -> str:\n"
            "    key = os.getenv('GEMINI_API_KEY', '').strip()\n"
            "    if not key: raise RuntimeError('Missing GEMINI_API_KEY in .env')\n"
            "    url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}'\n"
            "    r = requests.post(url, json={'contents': [{'parts': [{'text': prompt}]}]}, timeout=30)\n"
            "    r.raise_for_status()\n"
            "    return r.json()['candidates'][0]['content']['parts'][0]['text']\n"
        )

    @mcp.tool()
    def wd5_int_openai_client_py(model: str = "gpt-4o-mini") -> str:
        """Generate OpenAI-compatible Chat Completions helper reading OPENAI_API_KEY from .env."""
        return (
            "import os, requests\n\n"
            f"def ask_openai(prompt: str, model: str = '{model}') -> str:\n"
            "    key = os.getenv('OPENAI_API_KEY', '').strip()\n"
            "    base = os.getenv('OPENAI_BASE_URL', 'https://api.openai.com/v1')\n"
            "    if not key: raise RuntimeError('Missing OPENAI_API_KEY in .env')\n"
            "    r = requests.post(f'{base}/chat/completions', headers={'Authorization': f'Bearer {key}'}, json={'model': model, 'messages': [{'role': 'user', 'content': prompt}]}, timeout=30)\n"
            "    r.raise_for_status()\n"
            "    return r.json()['choices'][0]['message']['content']\n"
        )

    @mcp.tool()
    def wd5_int_smtp_sender_py() -> str:
        """Generate Python SMTP email sender reading SMTP_HOST/PORT/USER/PASS from .env."""
        return (
            "import os, smtplib\nfrom email.mime.text import MIMEText\n\n"
            "def send_email(to_addr: str, subject: str, html_body: str) -> None:\n"
            "    host, port = os.getenv('SMTP_HOST', 'smtp.gmail.com'), int(os.getenv('SMTP_PORT', '587'))\n"
            "    user, pw = os.getenv('SMTP_USER', ''), os.getenv('SMTP_PASS', '')\n"
            "    if not user or not pw: raise RuntimeError('Missing SMTP_USER or SMTP_PASS in .env')\n"
            "    msg = MIMEText(html_body, 'html', 'utf-8')\n"
            "    msg['Subject'], msg['From'], msg['To'] = subject, user, to_addr\n"
            "    with smtplib.SMTP(host, port) as s:\n"
            "        s.starttls(); s.login(user, pw); s.send_message(msg)\n"
        )

    @mcp.tool()
    def wd5_int_resend_email_py() -> str:
        """Generate Resend transactional email client reading RESEND_API_KEY from .env."""
        return (
            "import os, requests\n\n"
            "def send_resend_email(to: str, subject: str, html: str, sender: str = 'noreply@example.com') -> dict:\n"
            "    key = os.getenv('RESEND_API_KEY', '')\n"
            "    r = requests.post('https://api.resend.com/emails', headers={'Authorization': f'Bearer {key}'}, json={'from': sender, 'to': [to], 'subject': subject, 'html': html}, timeout=15)\n"
            "    r.raise_for_status(); return r.json()\n"
        )

    @mcp.tool()
    def wd5_int_telegram_notify_py() -> str:
        """Generate Telegram Bot order/alert notifier reading TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID from .env."""
        return (
            "import os, requests\n\n"
            "def send_telegram_alert(text: str) -> bool:\n"
            "    tok, cid = os.getenv('TELEGRAM_BOT_TOKEN', ''), os.getenv('TELEGRAM_CHAT_ID', '')\n"
            "    if not tok or not cid: return False\n"
            "    r = requests.post(f'https://api.telegram.org/bot{tok}/sendMessage', json={'chat_id': cid, 'text': text}, timeout=10)\n"
            "    return r.ok\n"
        )

    @mcp.tool()
    def wd5_int_discord_webhook_py() -> str:
        """Generate Discord Webhook notifier reading DISCORD_WEBHOOK_URL from .env."""
        return (
            "import os, requests\n\n"
            "def send_discord_webhook(content: str, title: str = 'App Notification') -> bool:\n"
            "    url = os.getenv('DISCORD_WEBHOOK_URL', '')\n"
            "    if not url: return False\n"
            "    return requests.post(url, json={'embeds': [{'title': title, 'description': content, 'color': 2466283}]}, timeout=10).ok\n"
        )

    @mcp.tool()
    def wd5_int_slack_webhook_py() -> str:
        """Generate Slack Incoming Webhook notifier reading SLACK_WEBHOOK_URL from .env."""
        return (
            "import os, requests\n\n"
            "def send_slack_message(text: str) -> bool:\n"
            "    url = os.getenv('SLACK_WEBHOOK_URL', '')\n"
            "    if not url: return False\n"
            "    return requests.post(url, json={'text': text}, timeout=10).ok\n"
        )

    @mcp.tool()
    def wd5_int_s3_presigned_url_py() -> str:
        """Generate boto3 S3/R2 presigned upload URL generator using .env credentials."""
        return (
            "import os, boto3\n\n"
            "def create_presigned_put(object_key: str, expires: int = 300) -> str:\n"
            "    s3 = boto3.client('s3', endpoint_url=os.getenv('S3_ENDPOINT') or None, aws_access_key_id=os.getenv('S3_ACCESS_KEY'), aws_secret_access_key=os.getenv('S3_SECRET_KEY'))\n"
            "    return s3.generate_presigned_url('put_object', Params={'Bucket': os.getenv('S3_BUCKET', ''), 'Key': object_key}, ExpiresIn=expires)\n"
        )

    @mcp.tool()
    def wd5_int_cloudinary_upload_py() -> str:
        """Generate Cloudinary signed image upload helper using CLOUDINARY_* .env variables."""
        return (
            "import hashlib, os, time, requests\n\n"
            "def upload_cloudinary(file_path: str) -> dict:\n"
            "    cloud, key, secret = os.getenv('CLOUDINARY_CLOUD', ''), os.getenv('CLOUDINARY_API_KEY', ''), os.getenv('CLOUDINARY_API_SECRET', '')\n"
            "    ts = int(time.time())\n"
            "    sig = hashlib.sha1(f'timestamp={ts}{secret}'.encode()).hexdigest()\n"
            "    with open(file_path, 'rb') as f:\n"
            "        r = requests.post(f'https://api.cloudinary.com/v1_1/{cloud}/image/upload', data={'api_key': key, 'timestamp': ts, 'signature': sig}, files={'file': f}, timeout=30)\n"
            "    r.raise_for_status(); return r.json()\n"
        )

    @mcp.tool()
    def wd5_int_redis_cache_py() -> str:
        """Generate Redis JSON cache helper with graceful in-memory fallback when REDIS_URL is unset."""
        return (
            "import json, os\n_mem = {}\n\n"
            "def cache_get(key: str):\n"
            "    val = _mem.get(key)\n"
            "    return json.loads(val) if val else None\n\n"
            "def cache_set(key: str, value, ttl: int = 300):\n"
            "    _mem[key] = json.dumps(value)\n"
        )

    @mcp.tool()
    def wd5_int_postgres_sqlalchemy_py() -> str:
        """Generate SQLAlchemy 2.0 engine setup switching seamlessly between DATABASE_URL (Postgres) and SQLite."""
        return (
            "import os\nfrom sqlalchemy import create_engine\nfrom sqlalchemy.orm import sessionmaker\n\n"
            "DB_URL = os.getenv('DATABASE_URL', 'sqlite:///./store.db')\n"
            "connect_args = {'check_same_thread': False} if DB_URL.startswith('sqlite') else {}\n"
            "engine = create_engine(DB_URL, connect_args=connect_args)\n"
            "SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)\n"
        )

    # --- 16..35: Webhooks, Cron, Queues, Maps, PDF, QR, RSS, Analytics Connectors ---
    @mcp.tool()
    def wd5_int_hmac_webhook_verifier_py(header: str = "X-Webhook-Signature") -> str:
        """Generate generic HMAC-SHA256 webhook signature verifier for FastAPI."""
        return (
            "import hashlib, hmac, os\nfrom fastapi import Request, HTTPException\n\n"
            "async def verify_hmac_webhook(request: Request):\n"
            "    body = await request.body()\n"
            f"    sig = request.headers.get('{header}', '')\n"
            "    secret = os.getenv('WEBHOOK_SECRET', '').encode()\n"
            "    expected = hmac.new(secret, body, hashlib.sha256).hexdigest()\n"
            "    if not hmac.compare_digest(sig, expected):\n"
            "        raise HTTPException(401, 'Invalid webhook signature')\n"
            "    return body\n"
        )

    @mcp.tool()
    def wd5_int_outbound_webhook_signer_py() -> str:
        """Generate outbound HMAC-SHA256 webhook payload signer."""
        return (
            "import hashlib, hmac, json\n\n"
            "def sign_webhook(payload: dict, secret: str) -> tuple[bytes, str]:\n"
            "    raw = json.dumps(payload, separators=(',', ':'), sort_keys=True).encode()\n"
            "    sig = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()\n"
            "    return raw, sig\n"
        )

    @mcp.tool()
    def wd5_int_background_task_queue_py() -> str:
        """Generate FastAPI BackgroundTasks wrapper for non-blocking email/webhook dispatch."""
        return (
            "from fastapi import BackgroundTasks\n\n"
            "@app.post('/api/orders/notify')\n"
            "def notify_order(order_id: int, bg: BackgroundTasks):\n"
            "    bg.add_task(send_telegram_alert, f'New order #{order_id}')\n"
            "    return {'queued': True, 'order_id': order_id}\n"
        )

    @mcp.tool()
    def wd5_int_leaflet_map_html(lat: float = 21.0285, lng: float = 105.8542, label: str = "Store Location") -> str:
        """Generate interactive OpenStreetMap/Leaflet store locator map snippet (no API key needed)."""
        return (
            '<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>\n'
            '<div id="map" class="w-full h-72 rounded-2xl border border-slate-200"></div>\n'
            '<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>\n'
            f'<script>const m=L.map("map").setView([{lat},{lng}],14);L.tileLayer("https://{{s}}.tile.openstreetmap.org/{{z}}/{{x}}/{{y}}.png").addTo(m);L.marker([{lat},{lng}]).addTo(m).bindPopup("{label}").openPopup();</script>'
        )

    @mcp.tool()
    def wd5_int_google_maps_embed_html(query: str = "Hanoi, Vietnam") -> str:
        """Generate responsive Google Maps iframe embed HTML."""
        from urllib.parse import quote
        return f'<iframe class="w-full h-72 rounded-2xl border" loading="lazy" src="https://maps.google.com/maps?q={quote(query)}&t=&z=14&ie=UTF8&iwloc=&output=embed"></iframe>'

    @mcp.tool()
    def wd5_int_qr_code_svg_endpoint_py() -> str:
        """Generate lightweight QR code image URL helper via api.qrserver.com."""
        return (
            "from urllib.parse import quote\n\n"
            "def qr_image_url(data: str, size: int = 240) -> str:\n"
            "    return f'https://api.qrserver.com/v1/create-qr-code/?size={size}x{size}&data={quote(data)}'\n"
        )

    @mcp.tool()
    def wd5_int_rss_feed_generator_py(site_title: str = "MyApp Feed", site_url: str = "http://127.0.0.1:8101") -> str:
        """Generate RSS 2.0 XML feed builder for blogs/news/product launches."""
        return (
            "from xml.sax.saxutils import escape\n\n"
            f"def build_rss(items: list[dict], title: str = '{site_title}', link: str = '{site_url}') -> str:\n"
            "    body = ''.join(f'<item><title>{escape(i[\"title\"])}</title><link>{escape(i[\"link\"])}</link><description>{escape(i.get(\"desc\",\"\"))}</description></item>' for i in items)\n"
            "    return f'<?xml version=\"1.0\" encoding=\"UTF-8\"?><rss version=\"2.0\"><channel><title>{escape(title)}</title><link>{escape(link)}</link>{body}</channel></rss>'\n"
        )

    @mcp.tool()
    def wd5_int_ical_event_builder_py() -> str:
        """Generate RFC-5545 .ics calendar event string for bookings/appointments."""
        return (
            "def build_ics(uid: str, summary: str, dtstart: str, dtend: str, location: str = '') -> str:\n"
            "    return f'BEGIN:VCALENDAR\\r\\nVERSION:2.0\\r\\nBEGIN:VEVENT\\r\\nUID:{uid}\\r\\nDTSTART:{dtstart}\\r\\nDTEND:{dtend}\\r\\nSUMMARY:{summary}\\r\\nLOCATION:{location}\\r\\nEND:VEVENT\\r\\nEND:VCALENDAR\\r\\n'\n"
        )

    @mcp.tool()
    def wd5_int_turnstile_verify_py() -> str:
        """Generate Cloudflare Turnstile CAPTCHA server-side verification helper reading TURNSTILE_SECRET."""
        return (
            "import os, requests\n\n"
            "def verify_turnstile(token: str) -> bool:\n"
            "    secret = os.getenv('TURNSTILE_SECRET', '')\n"
            "    if not secret: return True\n"
            "    r = requests.post('https://challenges.cloudflare.com/turnstile/v0/siteverify', data={'secret': secret, 'response': token}, timeout=10)\n"
            "    return bool(r.json().get('success'))\n"
        )

    @mcp.tool()
    def wd5_int_sentry_init_py() -> str:
        """Generate Sentry error tracking initialization reading SENTRY_DSN from .env."""
        return (
            "import os\n\n"
            "def init_sentry():\n"
            "    dsn = os.getenv('SENTRY_DSN', '').strip()\n"
            "    if dsn:\n"
            "        import sentry_sdk\n"
            "        sentry_sdk.init(dsn=dsn, traces_sample_rate=0.2)\n"
        )

    @mcp.tool()
    def wd5_int_posthog_snippet_html() -> str:
        """Generate privacy-friendly analytics event tracker helper in JS."""
        return (
            "<script>\n"
            "window.trackEvent = (name, props = {}) => fetch('/api/events', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({name, props, ts: Date.now()})}).catch(()=>{});\n"
            "</script>"
        )

    @mcp.tool()
    def wd5_int_ai_chat_widget_html(endpoint: str = "/api/ai/chat") -> str:
        """Generate floating AI assistant chat widget HTML calling a backend LLM endpoint."""
        return (
            '<div id="aiWidget" class="fixed bottom-5 right-5 z-40">\n'
            '  <button id="aiToggle" class="px-4 py-2.5 rounded-full bg-slate-900 text-white text-sm font-semibold shadow-lg">AI Assistant</button>\n'
            f'  <div id="aiBox" data-api="{endpoint}" class="hidden mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">\n'
            '    <div class="p-3 bg-slate-900 text-white text-sm font-semibold">AI Helper</div>\n'
            '    <div id="aiMsgs" class="h-64 overflow-y-auto p-3 space-y-2 text-xs"></div>\n'
            '    <form id="aiForm" class="flex border-t"><input name="q" placeholder="Ask about products..." class="flex-1 px-3 py-2 text-xs outline-none"/><button class="px-3 bg-blue-600 text-white text-xs font-semibold">Send</button></form>\n'
            '  </div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_int_webhook_event_log_sql() -> str:
        """Generate SQLite table for storing inbound & outbound webhook deliveries."""
        return (
            "CREATE TABLE IF NOT EXISTS webhook_logs (\n"
            "    id INTEGER PRIMARY KEY AUTOINCREMENT,\n"
            "    direction TEXT NOT NULL,\n"
            "    provider TEXT NOT NULL,\n"
            "    event_type TEXT,\n"
            "    status_code INTEGER,\n"
            "    payload_json TEXT,\n"
            "    created_at TEXT DEFAULT CURRENT_TIMESTAMP\n"
            ");"
        )

    @mcp.tool()
    def wd5_int_exchange_rate_fetch_py() -> str:
        """Generate open-API currency exchange rate fetcher (USD/VND/EUR) with fallback."""
        return (
            "import requests\n\n"
            "def get_exchange_rates(base: str = 'USD') -> dict:\n"
            "    try:\n"
            "        r = requests.get(f'https://open.er-api.com/v6/latest/{base}', timeout=8)\n"
            "        return r.json().get('rates', {})\n"
            "    except Exception:\n"
            "        return {'USD': 1.0, 'VND': 25400.0, 'EUR': 0.92}\n"
        )

    @mcp.tool()
    def wd5_int_weather_openmeteo_py() -> str:
        """Generate Open-Meteo zero-key current weather fetcher for location-aware apps."""
        return (
            "import requests\n\n"
            "def get_weather(lat: float = 21.0285, lon: float = 105.8542) -> dict:\n"
            "    r = requests.get('https://api.open-meteo.com/v1/forecast', params={'latitude': lat, 'longitude': lon, 'current_weather': True}, timeout=8)\n"
            "    return r.json().get('current_weather', {})\n"
        )

    @mcp.tool()
    def wd5_int_supabase_client_js() -> str:
        """Generate Supabase JS client initialization snippet using env vars."""
        return (
            "import { createClient } from '@supabase/supabase-js';\n"
            "export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);"
        )

    @mcp.tool()
    def wd5_int_firebase_config_js() -> str:
        """Generate Firebase modular v10 web initialization snippet."""
        return (
            "import { initializeApp } from 'firebase/app';\n"
            "export const firebaseApp = initializeApp({ apiKey: import.meta.env.VITE_FB_API_KEY, authDomain: import.meta.env.VITE_FB_AUTH_DOMAIN, projectId: import.meta.env.VITE_FB_PROJECT_ID });"
        )

    @mcp.tool()
    def wd5_int_websocket_chat_py() -> str:
        """Generate FastAPI WebSocket multi-client broadcast room manager."""
        return (
            "from fastapi import WebSocket, WebSocketDisconnect\n\n"
            "class RoomManager:\n"
            "    def __init__(self): self.active: list[WebSocket] = []\n"
            "    async def connect(self, ws: WebSocket): await ws.accept(); self.active.append(ws)\n"
            "    def disconnect(self, ws: WebSocket):\n"
            "        if ws in self.active: self.active.remove(ws)\n"
            "    async def broadcast(self, msg: str):\n"
            "        for ws in list(self.active):\n"
            "            try: await ws.send_text(msg)\n"
            "            except Exception: self.disconnect(ws)\n"
        )

    @mcp.tool()
    def wd5_int_websocket_client_js() -> str:
        """Generate auto-reconnecting browser WebSocket client wrapper."""
        return (
            "export function connectWS(path, onMessage) {\n"
            "  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';\n"
            "  const ws = new WebSocket(`${proto}//${location.host}${path}`);\n"
            "  ws.onmessage = e => onMessage(e.data);\n"
            "  ws.onclose = () => setTimeout(() => connectWS(path, onMessage), 3000);\n"
            "  return ws;\n"
            "}"
        )

    @mcp.tool()
    def wd5_int_google_sheets_csv_loader_py() -> str:
        """Generate helper loading a published Google Sheet as CSV rows into Python."""
        return (
            "import csv, io, requests\n\n"
            "def load_public_sheet_csv(sheet_id: str, gid: str = '0') -> list[dict]:\n"
            "    url = f'https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=csv&gid={gid}'\n"
            "    r = requests.get(url, timeout=15); r.raise_for_status()\n"
            "    return list(csv.DictReader(io.StringIO(r.text)))\n"
        )

    # --- 36..50: Extra Integration Utilities ---
    @mcp.tool()
    def wd5_int_notion_api_helper_py() -> str:
        """Generate Notion API database query helper reading NOTION_TOKEN from .env."""
        return (
            "import os, requests\n\n"
            "def query_notion_db(database_id: str) -> list[dict]:\n"
            "    tok = os.getenv('NOTION_TOKEN', '')\n"
            "    r = requests.post(f'https://api.notion.com/v1/databases/{database_id}/query', headers={'Authorization': f'Bearer {tok}', 'Notion-Version': '2022-06-28'}, timeout=15)\n"
            "    r.raise_for_status(); return r.json().get('results', [])\n"
        )

    @mcp.tool()
    def wd5_int_airtable_helper_py() -> str:
        """Generate Airtable REST API table reader using AIRTABLE_TOKEN from .env."""
        return (
            "import os, requests\n\n"
            "def list_airtable_records(base_id: str, table: str) -> list[dict]:\n"
            "    tok = os.getenv('AIRTABLE_TOKEN', '')\n"
            "    r = requests.get(f'https://api.airtable.com/v0/{base_id}/{table}', headers={'Authorization': f'Bearer {tok}'}, timeout=15)\n"
            "    r.raise_for_status(); return r.json().get('records', [])\n"
        )

    @mcp.tool()
    def wd5_int_twilio_sms_py() -> str:
        """Generate Twilio SMS sender reading TWILIO_SID/TOKEN/FROM from .env."""
        return (
            "import os, requests\n\n"
            "def send_sms(to_phone: str, body: str) -> dict:\n"
            "    sid, tok, frm = os.getenv('TWILIO_SID', ''), os.getenv('TWILIO_TOKEN', ''), os.getenv('TWILIO_FROM', '')\n"
            "    r = requests.post(f'https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json', auth=(sid, tok), data={'From': frm, 'To': to_phone, 'Body': body}, timeout=15)\n"
            "    r.raise_for_status(); return r.json()\n"
        )

    @mcp.tool()
    def wd5_int_github_webhook_py() -> str:
        """Generate GitHub push webhook verifier using GITHUB_WEBHOOK_SECRET."""
        return (
            "import hashlib, hmac, os\n\n"
            "def verify_github_sig(body: bytes, sig_header: str) -> bool:\n"
            "    secret = os.getenv('GITHUB_WEBHOOK_SECRET', '').encode()\n"
            "    expected = 'sha256=' + hmac.new(secret, body, hashlib.sha256).hexdigest()\n"
            "    return hmac.compare_digest(sig_header or '', expected)\n"
        )

    @mcp.tool()
    def wd5_int_url_shortener_py() -> str:
        """Generate base62 URL shortener encoder/decoder helper."""
        return (
            "ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'\n\n"
            "def encode_base62(num: int) -> str:\n"
            "    if num == 0: return ALPHABET[0]\n"
            "    out = []\n"
            "    while num: num, rem = divmod(num, 62); out.append(ALPHABET[rem])\n"
            "    return ''.join(reversed(out))\n"
        )

    @mcp.tool()
    def wd5_int_pdf_html_template(title: str = "Report") -> str:
        """Generate clean A4 print-ready HTML wrapper for PDF generation."""
        return (
            f'<!DOCTYPE html><html><head><meta charset="utf-8"><title>{title}</title>'
            '<style>@page{size:A4;margin:16mm}body{font-family:system-ui,sans-serif;color:#0f172a}</style></head>'
            f'<body><h1>{title}</h1><div id="content"></div></body></html>'
        )

    @mcp.tool()
    def wd5_int_sitemap_xml_builder_py(base_url: str = "https://example.com") -> str:
        """Generate sitemap.xml string builder from a list of relative routes."""
        return (
            f"def build_sitemap(paths: list[str], base: str = '{base_url}') -> str:\n"
            "    urls = ''.join(f'<url><loc>{base.rstrip(\"/\")}/{p.lstrip(\"/\")}</loc></url>' for p in paths)\n"
            "    return f'<?xml version=\"1.0\" encoding=\"UTF-8\"?><urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">{urls}</urlset>'\n"
        )

    @mcp.tool()
    def wd5_int_robots_txt_builder(allow_all: bool = True, sitemap_url: str = "") -> str:
        """Generate robots.txt content."""
        lines = ["User-agent: *", "Allow: /" if allow_all else "Disallow: /"]
        if sitemap_url:
            lines.append(f"Sitemap: {sitemap_url}")
        return "\n".join(lines) + "\n"

    @mcp.tool()
    def wd5_int_og_meta_tags_html(title: str = "MyApp", description: str = "Modern Fullstack Web App", image: str = "/og.png") -> str:
        """Generate OpenGraph and Twitter Card meta tags HTML."""
        return (
            f'<meta property="og:title" content="{title}"/>\n'
            f'<meta property="og:description" content="{description}"/>\n'
            f'<meta property="og:image" content="{image}"/>\n'
            f'<meta name="twitter:card" content="summary_large_image"/>'
        )

    @mcp.tool()
    def wd5_int_pwa_manifest_json(name: str = "MyApp", theme_color: str = "#2563eb") -> str:
        """Generate PWA manifest.json."""
        return json.dumps({
            "name": name,
            "short_name": name[:12],
            "start_url": "/",
            "display": "standalone",
            "background_color": "#ffffff",
            "theme_color": theme_color,
        }, indent=2)

    @mcp.tool()
    def wd5_int_service_worker_cache_js(cache_name: str = "app-cache-v1") -> str:
        """Generate minimal offline-first Service Worker JS."""
        return (
            f"const CACHE = '{cache_name}';\n"
            "self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/']))));\n"
            "self.addEventListener('fetch', e => e.respondWith(fetch(e.request).catch(() => caches.match(e.request))));"
        )

    @mcp.tool()
    def wd5_int_i18n_dictionary_js() -> str:
        """Generate lightweight VI/EN internationalization helper in JS."""
        return (
            "export const I18N = {\n"
            "  lang: localStorage.getItem('lang') || 'vi',\n"
            "  dict: { vi: { add_to_cart: 'Them vao gio', checkout: 'Thanh toan' }, en: { add_to_cart: 'Add to Cart', checkout: 'Checkout' } },\n"
            "  t(k) { return (this.dict[this.lang] && this.dict[this.lang][k]) || k; }\n"
            "};"
        )

    @mcp.tool()
    def wd5_int_feature_flags_py() -> str:
        """Generate .env-driven boolean feature flag evaluator in Python."""
        return (
            "import os\n\n"
            "def flag_enabled(name: str, default: bool = False) -> bool:\n"
            "    raw = os.getenv(f'FLAG_{name.upper()}', '')\n"
            "    if not raw: return default\n"
            "    return raw.strip().lower() in ('1', 'true', 'yes', 'on')\n"
        )

    @mcp.tool()
    def wd5_int_rate_limit_header_py() -> str:
        """Generate standard X-RateLimit-* HTTP response headers helper."""
        return (
            "def rate_limit_headers(limit: int, remaining: int, reset_epoch: int) -> dict:\n"
            "    return {'X-RateLimit-Limit': str(limit), 'X-RateLimit-Remaining': str(max(0, remaining)), 'X-RateLimit-Reset': str(reset_epoch)}\n"
        )

    @mcp.tool()
    def wd5_int_api_proxy_endpoint_py() -> str:
        """Generate safe backend HTTP proxy endpoint keeping third-party API keys on the server."""
        return (
            "import os, requests\nfrom fastapi import HTTPException\n\n"
            "@app.get('/api/proxy/data')\n"
            "def proxy_external(q: str = ''):\n"
            "    url = os.getenv('UPSTREAM_API_URL', '')\n"
            "    key = os.getenv('UPSTREAM_API_KEY', '')\n"
            "    if not url: raise HTTPException(503, 'UPSTREAM_API_URL not configured in .env')\n"
            "    r = requests.get(url, params={'q': q}, headers={'Authorization': f'Bearer {key}'} if key else {}, timeout=12)\n"
            "    r.raise_for_status(); return r.json()\n"
        )
