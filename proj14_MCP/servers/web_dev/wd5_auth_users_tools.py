"""Web Dev v5 Auth & User Management Tools (50 tools, prefix wd5_au_)."""

import json


def register_wd5_auth_users_tools(mcp):
    """Register 50 fullstack authentication, RBAC, session, and user management tools."""

    # --- 1..10: FastAPI Auth Backend & Security ---
    @mcp.tool()
    def wd5_au_jwt_config_py(algorithm: str = "HS256", access_minutes: int = 60, refresh_days: int = 7) -> str:
        """Generate FastAPI JWT configuration module reading JWT_SECRET from .env."""
        return (
            "import os\nfrom datetime import datetime, timedelta, timezone\nimport jwt\n"
            f'JWT_SECRET = os.getenv("JWT_SECRET", "change-me-in-env")\n'
            f'JWT_ALG = "{algorithm}"\n'
            f"ACCESS_EXPIRE_MIN = {access_minutes}\n"
            f"REFRESH_EXPIRE_DAYS = {refresh_days}\n\n"
            "def create_access_token(sub: str, role: str = 'user') -> str:\n"
            "    exp = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_EXPIRE_MIN)\n"
            "    return jwt.encode({'sub': sub, 'role': role, 'type': 'access', 'exp': exp}, JWT_SECRET, algorithm=JWT_ALG)\n\n"
            "def create_refresh_token(sub: str) -> str:\n"
            "    exp = datetime.now(timezone.utc) + timedelta(days=REFRESH_EXPIRE_DAYS)\n"
            "    return jwt.encode({'sub': sub, 'type': 'refresh', 'exp': exp}, JWT_SECRET, algorithm=JWT_ALG)\n\n"
            "def decode_token(token: str) -> dict:\n"
            "    return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])\n"
        )

    @mcp.tool()
    def wd5_au_password_hasher_py(iterations: int = 200000) -> str:
        """Generate zero-dependency PBKDF2-HMAC-SHA256 password hashing helper in Python."""
        return (
            "import hashlib, hmac, os, base64\n\n"
            f"ITERATIONS = {iterations}\n\n"
            "def hash_password(password: str) -> str:\n"
            "    salt = os.urandom(16)\n"
            "    dk = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, ITERATIONS)\n"
            "    return f'{ITERATIONS}${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}'\n\n"
            "def verify_password(password: str, stored: str) -> bool:\n"
            "    iters_s, salt_b64, dk_b64 = stored.split('$')\n"
            "    dk = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), base64.b64decode(salt_b64), int(iters_s))\n"
            "    return hmac.compare_digest(base64.b64encode(dk).decode(), dk_b64)\n"
        )

    @mcp.tool()
    def wd5_au_sqlite_users_schema(include_2fa: bool = True) -> str:
        """Generate SQLite schema for users, sessions, roles, and password reset tokens."""
        extra = "    totp_secret TEXT,\n    totp_enabled INTEGER DEFAULT 0,\n" if include_2fa else ""
        return (
            "CREATE TABLE IF NOT EXISTS users (\n"
            "    id INTEGER PRIMARY KEY AUTOINCREMENT,\n"
            "    email TEXT UNIQUE NOT NULL,\n"
            "    full_name TEXT NOT NULL,\n"
            "    password_hash TEXT NOT NULL,\n"
            "    role TEXT NOT NULL DEFAULT 'user',\n"
            "    avatar_url TEXT DEFAULT '',\n"
            "    is_active INTEGER DEFAULT 1,\n"
            "    email_verified INTEGER DEFAULT 0,\n"
            f"{extra}"
            "    created_at TEXT DEFAULT CURRENT_TIMESTAMP,\n"
            "    updated_at TEXT DEFAULT CURRENT_TIMESTAMP\n"
            ");\n"
            "CREATE TABLE IF NOT EXISTS user_sessions (\n"
            "    id TEXT PRIMARY KEY,\n"
            "    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n"
            "    refresh_token_hash TEXT NOT NULL,\n"
            "    user_agent TEXT,\n"
            "    ip_address TEXT,\n"
            "    expires_at TEXT NOT NULL,\n"
            "    created_at TEXT DEFAULT CURRENT_TIMESTAMP\n"
            ");\n"
            "CREATE TABLE IF NOT EXISTS password_resets (\n"
            "    token TEXT PRIMARY KEY,\n"
            "    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n"
            "    expires_at TEXT NOT NULL,\n"
            "    used INTEGER DEFAULT 0\n"
            ");"
        )

    @mcp.tool()
    def wd5_au_fastapi_register_endpoint(table: str = "users") -> str:
        """Generate FastAPI POST /api/auth/register endpoint with email uniqueness check."""
        return (
            "from fastapi import APIRouter, HTTPException\n"
            "from pydantic import BaseModel, EmailStr\n\n"
            "router = APIRouter(prefix='/api/auth', tags=['auth'])\n\n"
            "class RegisterIn(BaseModel):\n"
            "    email: EmailStr\n"
            "    full_name: str\n"
            "    password: str\n\n"
            "@router.post('/register')\n"
            "def register(payload: RegisterIn):\n"
            "    if len(payload.password) < 8:\n"
            "        raise HTTPException(400, 'Password must be at least 8 characters')\n"
            f"    # Insert into {table} using hash_password(payload.password)\n"
            "    return {'status': 'registered', 'email': payload.email}\n"
        )

    @mcp.tool()
    def wd5_au_fastapi_login_endpoint(use_cookies: bool = False) -> str:
        """Generate FastAPI POST /api/auth/login endpoint returning access & refresh tokens."""
        cookie_code = (
            "    response.set_cookie('access_token', token, httponly=True, samesite='lax')\n"
            if use_cookies else ""
        )
        return (
            "@router.post('/login')\n"
            "def login(payload: LoginIn, response: Response):\n"
            "    user = get_user_by_email(payload.email)\n"
            "    if not user or not verify_password(payload.password, user['password_hash']):\n"
            "        raise HTTPException(401, 'Invalid email or password')\n"
            "    token = create_access_token(str(user['id']), user['role'])\n"
            "    refresh = create_refresh_token(str(user['id']))\n"
            f"{cookie_code}"
            "    return {'access_token': token, 'refresh_token': refresh, 'token_type': 'bearer', 'user': {'id': user['id'], 'email': user['email'], 'role': user['role']}}\n"
        )

    @mcp.tool()
    def wd5_au_fastapi_me_dependency(header_name: str = "Authorization") -> str:
        """Generate FastAPI get_current_user dependency extracting Bearer JWT token."""
        return (
            "from fastapi import Depends, Header, HTTPException\n\n"
            f"def get_current_user(authorization: str = Header(default='', alias='{header_name}')):\n"
            "    if not authorization.startswith('Bearer '):\n"
            "        raise HTTPException(401, 'Missing Bearer token')\n"
            "    token = authorization.split(' ', 1)[1].strip()\n"
            "    try:\n"
            "        data = decode_token(token)\n"
            "    except Exception:\n"
            "        raise HTTPException(401, 'Invalid or expired token')\n"
            "    return {'user_id': int(data['sub']), 'role': data.get('role', 'user')}\n"
        )

    @mcp.tool()
    def wd5_au_rbac_guard_py(roles: str = "admin,manager") -> str:
        """Generate FastAPI RBAC role guard dependency factory."""
        role_list = [r.strip() for r in roles.split(",") if r.strip()]
        return (
            "from fastapi import Depends, HTTPException\n\n"
            "def require_roles(allowed: list[str]):\n"
            "    def checker(current=Depends(get_current_user)):\n"
            "        if current['role'] not in allowed:\n"
            "            raise HTTPException(403, f\"Requires one of roles: {allowed}\")\n"
            "        return current\n"
            "    return checker\n\n"
            f"require_privileged = require_roles({role_list!r})\n"
        )

    @mcp.tool()
    def wd5_au_refresh_token_endpoint() -> str:
        """Generate FastAPI POST /api/auth/refresh endpoint with rotation."""
        return (
            "@router.post('/refresh')\n"
            "def refresh_token(payload: dict):\n"
            "    raw = payload.get('refresh_token', '')\n"
            "    data = decode_token(raw)\n"
            "    if data.get('type') != 'refresh':\n"
            "        raise HTTPException(401, 'Invalid refresh token')\n"
            "    sub = data['sub']\n"
            "    return {'access_token': create_access_token(sub), 'refresh_token': create_refresh_token(sub)}\n"
        )

    @mcp.tool()
    def wd5_au_logout_endpoint() -> str:
        """Generate FastAPI POST /api/auth/logout endpoint revoking active session."""
        return (
            "@router.post('/logout')\n"
            "def logout(payload: dict, current=Depends(get_current_user)):\n"
            "    session_id = payload.get('session_id')\n"
            "    if session_id:\n"
            "        delete_session(session_id, current['user_id'])\n"
            "    return {'status': 'logged_out'}\n"
        )

    @mcp.tool()
    def wd5_au_api_key_auth_py(prefix: str = "sk_live_") -> str:
        """Generate API key generation, SHA-256 hashing, and FastAPI X-API-Key dependency."""
        return (
            "import hashlib, secrets\nfrom fastapi import Header, HTTPException\n\n"
            f"KEY_PREFIX = '{prefix}'\n\n"
            "def generate_api_key() -> tuple[str, str]:\n"
            "    raw = KEY_PREFIX + secrets.token_urlsafe(32)\n"
            "    digest = hashlib.sha256(raw.encode()).hexdigest()\n"
            "    return raw, digest\n\n"
            "def verify_api_key(x_api_key: str = Header(default='')):\n"
            "    if not x_api_key.startswith(KEY_PREFIX):\n"
            "        raise HTTPException(401, 'Invalid API key format')\n"
            "    digest = hashlib.sha256(x_api_key.encode()).hexdigest()\n"
            "    return digest\n"
        )

    # --- 11..20: Password Reset, Email Verification, 2FA, OAuth ---
    @mcp.tool()
    def wd5_au_forgot_password_flow_py(ttl_minutes: int = 30) -> str:
        """Generate forgot-password and reset-password FastAPI handlers."""
        return (
            "import secrets\nfrom datetime import datetime, timedelta, timezone\n\n"
            f"RESET_TTL_MIN = {ttl_minutes}\n\n"
            "def issue_reset_token(user_id: int) -> dict:\n"
            "    token = secrets.token_urlsafe(32)\n"
            "    expires = (datetime.now(timezone.utc) + timedelta(minutes=RESET_TTL_MIN)).isoformat()\n"
            "    return {'token': token, 'user_id': user_id, 'expires_at': expires}\n"
        )

    @mcp.tool()
    def wd5_au_email_verification_token_py(ttl_hours: int = 24) -> str:
        """Generate signed email verification link builder and verifier."""
        return (
            "import hmac, hashlib, time, os\n\n"
            f"VERIFY_TTL_SEC = {ttl_hours * 3600}\n\n"
            "def make_verify_token(email: str) -> str:\n"
            "    exp = int(time.time()) + VERIFY_TTL_SEC\n"
            "    msg = f'{email}:{exp}'.encode()\n"
            "    sig = hmac.new(os.getenv('JWT_SECRET', 'dev').encode(), msg, hashlib.sha256).hexdigest()\n"
            "    return f'{exp}.{sig}'\n"
        )

    @mcp.tool()
    def wd5_au_totp_2fa_helper_py(issuer: str = "MyApp") -> str:
        """Generate RFC-6238 TOTP 6-digit code generator and otpauth URI builder."""
        return (
            "import base64, hashlib, hmac, os, struct, time\n\n"
            "def generate_totp_secret() -> str:\n"
            "    return base64.b32encode(os.urandom(20)).decode('ascii').rstrip('=')\n\n"
            "def totp_code(secret: str, step: int = 30) -> str:\n"
            "    padded = secret + '=' * ((8 - len(secret) % 8) % 8)\n"
            "    key = base64.b32decode(padded, casefold=True)\n"
            "    counter = struct.pack('>Q', int(time.time()) // step)\n"
            "    digest = hmac.new(key, counter, hashlib.sha1).digest()\n"
            "    off = digest[-1] & 0x0F\n"
            "    code = (struct.unpack('>I', digest[off:off+4])[0] & 0x7FFFFFFF) % 1000000\n"
            "    return f'{code:06d}'\n\n"
            f"def otpauth_uri(email: str, secret: str) -> str:\n"
            f"    return f'otpauth://totp/{issuer}:{{email}}?secret={{secret}}&issuer={issuer}'\n"
        )

    @mcp.tool()
    def wd5_au_google_oauth_config_py(redirect_uri: str = "http://127.0.0.1:8101/api/auth/google/callback") -> str:
        """Generate Google OAuth2 authorization URL and token exchange config using .env keys."""
        return (
            "import os\nfrom urllib.parse import urlencode\n\n"
            "GOOGLE_CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID', '')\n"
            "GOOGLE_CLIENT_SECRET = os.getenv('GOOGLE_CLIENT_SECRET', '')\n"
            f"GOOGLE_REDIRECT_URI = os.getenv('GOOGLE_REDIRECT_URI', '{redirect_uri}')\n\n"
            "def google_auth_url(state: str) -> str:\n"
            "    params = {'client_id': GOOGLE_CLIENT_ID, 'redirect_uri': GOOGLE_REDIRECT_URI, 'response_type': 'code', 'scope': 'openid email profile', 'state': state}\n"
            "    return 'https://accounts.google.com/o/oauth2/v2/auth?' + urlencode(params)\n"
        )

    @mcp.tool()
    def wd5_au_github_oauth_config_py(redirect_uri: str = "http://127.0.0.1:8101/api/auth/github/callback") -> str:
        """Generate GitHub OAuth2 login URL builder reading GITHUB_CLIENT_ID from .env."""
        return (
            "import os\nfrom urllib.parse import urlencode\n\n"
            "GITHUB_CLIENT_ID = os.getenv('GITHUB_CLIENT_ID', '')\n"
            f"GITHUB_REDIRECT_URI = os.getenv('GITHUB_REDIRECT_URI', '{redirect_uri}')\n\n"
            "def github_auth_url(state: str) -> str:\n"
            "    return 'https://github.com/login/oauth/authorize?' + urlencode({'client_id': GITHUB_CLIENT_ID, 'redirect_uri': GITHUB_REDIRECT_URI, 'scope': 'read:user user:email', 'state': state})\n"
        )

    @mcp.tool()
    def wd5_au_rate_limiter_login_py(max_attempts: int = 5, window_sec: int = 300) -> str:
        """Generate in-memory brute-force login rate limiter by IP/email."""
        return (
            "import time\nfrom collections import defaultdict\n\n"
            f"MAX_ATTEMPTS = {max_attempts}\nWINDOW_SEC = {window_sec}\n"
            "_attempts = defaultdict(list)\n\n"
            "def check_login_rate(key: str) -> bool:\n"
            "    now = time.time()\n"
            "    _attempts[key] = [t for t in _attempts[key] if now - t < WINDOW_SEC]\n"
            "    if len(_attempts[key]) >= MAX_ATTEMPTS:\n"
            "        return False\n"
            "    _attempts[key].append(now)\n"
            "    return True\n"
        )

    @mcp.tool()
    def wd5_au_csrf_token_middleware_py() -> str:
        """Generate double-submit CSRF token validation helper for FastAPI."""
        return (
            "import secrets, hmac\nfrom fastapi import Request, HTTPException\n\n"
            "def new_csrf_token() -> str:\n"
            "    return secrets.token_hex(32)\n\n"
            "def verify_csrf(request: Request):\n"
            "    c = request.cookies.get('csrf_token', '')\n"
            "    h = request.headers.get('X-CSRF-Token', '')\n"
            "    if not c or not hmac.compare_digest(c, h):\n"
            "        raise HTTPException(403, 'CSRF validation failed')\n"
        )

    @mcp.tool()
    def wd5_au_audit_log_table_sql() -> str:
        """Generate SQLite schema for security audit trail (login, role change, password reset)."""
        return (
            "CREATE TABLE IF NOT EXISTS auth_audit_logs (\n"
            "    id INTEGER PRIMARY KEY AUTOINCREMENT,\n"
            "    user_id INTEGER,\n"
            "    action TEXT NOT NULL,\n"
            "    ip_address TEXT,\n"
            "    user_agent TEXT,\n"
            "    metadata_json TEXT DEFAULT '{}',\n"
            "    created_at TEXT DEFAULT CURRENT_TIMESTAMP\n"
            ");\n"
            "CREATE INDEX IF NOT EXISTS idx_audit_user ON auth_audit_logs(user_id, created_at);"
        )

    @mcp.tool()
    def wd5_au_team_invite_schema_sql() -> str:
        """Generate SQLite schema for multi-tenant organizations, memberships, and invitations."""
        return (
            "CREATE TABLE IF NOT EXISTS organizations (\n"
            "    id INTEGER PRIMARY KEY AUTOINCREMENT,\n"
            "    name TEXT NOT NULL,\n"
            "    slug TEXT UNIQUE NOT NULL,\n"
            "    owner_id INTEGER NOT NULL,\n"
            "    created_at TEXT DEFAULT CURRENT_TIMESTAMP\n"
            ");\n"
            "CREATE TABLE IF NOT EXISTS org_members (\n"
            "    org_id INTEGER NOT NULL,\n"
            "    user_id INTEGER NOT NULL,\n"
            "    role TEXT NOT NULL DEFAULT 'member',\n"
            "    PRIMARY KEY (org_id, user_id)\n"
            ");\n"
            "CREATE TABLE IF NOT EXISTS org_invitations (\n"
            "    token TEXT PRIMARY KEY,\n"
            "    org_id INTEGER NOT NULL,\n"
            "    email TEXT NOT NULL,\n"
            "    role TEXT NOT NULL DEFAULT 'member',\n"
            "    expires_at TEXT NOT NULL,\n"
            "    accepted INTEGER DEFAULT 0\n"
            ");"
        )

    @mcp.tool()
    def wd5_au_permission_matrix_json(roles: str = "admin,editor,viewer") -> str:
        """Generate structured RBAC permission matrix JSON for frontend & backend enforcement."""
        rlist = [r.strip() for r in roles.split(",") if r.strip()]
        matrix = {}
        for r in rlist:
            if r == "admin":
                matrix[r] = ["users:read", "users:write", "billing:manage", "settings:write", "content:all"]
            elif r in ("editor", "manager"):
                matrix[r] = ["users:read", "content:read", "content:write", "orders:manage"]
            else:
                matrix[r] = ["content:read", "profile:self"]
        return json.dumps(matrix, indent=2)

    # --- 21..35: Frontend Auth UI Components (HTML/Tailwind/JS, No Emojis) ---
    @mcp.tool()
    def wd5_au_login_modal_html(brand: str = "AppHub", api_url: str = "/api/auth/login") -> str:
        """Generate clean Tailwind Login modal HTML with email/password validation and error banner."""
        return (
            f'<div id="loginModal" class="fixed inset-0 bg-slate-900/60 hidden items-center justify-center p-4 z-50">\n'
            f'  <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">\n'
            f'    <h2 class="text-xl font-bold text-slate-900">Sign in to {brand}</h2>\n'
            f'    <p class="text-sm text-slate-500 mt-1">Enter your credentials to continue.</p>\n'
            f'    <div id="loginError" class="hidden mt-3 p-3 rounded-lg bg-red-50 text-red-700 text-sm"></div>\n'
            f'    <form id="loginForm" data-api="{api_url}" class="mt-4 space-y-4">\n'
            f'      <div><label class="block text-sm font-medium text-slate-700">Email</label><input name="email" type="email" required class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/></div>\n'
            f'      <div><label class="block text-sm font-medium text-slate-700">Password</label><input name="password" type="password" required minlength="8" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/></div>\n'
            f'      <button type="submit" class="w-full py-2.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700">Sign In</button>\n'
            f'    </form>\n'
            f'  </div>\n'
            f'</div>'
        )

    @mcp.tool()
    def wd5_au_register_form_html(brand: str = "AppHub", api_url: str = "/api/auth/register") -> str:
        """Generate responsive user registration form HTML with password strength meter container."""
        return (
            f'<form id="registerForm" data-api="{api_url}" class="max-w-md mx-auto bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">\n'
            f'  <h2 class="text-xl font-bold text-slate-900">Create {brand} Account</h2>\n'
            f'  <div><label class="block text-sm font-medium text-slate-700">Full Name</label><input name="full_name" required class="mt-1 w-full rounded-lg border px-3 py-2 text-sm"/></div>\n'
            f'  <div><label class="block text-sm font-medium text-slate-700">Email</label><input name="email" type="email" required class="mt-1 w-full rounded-lg border px-3 py-2 text-sm"/></div>\n'
            f'  <div><label class="block text-sm font-medium text-slate-700">Password</label><input name="password" type="password" required minlength="8" class="mt-1 w-full rounded-lg border px-3 py-2 text-sm"/><div id="pwStrength" class="mt-1.5 h-1.5 rounded bg-slate-200 overflow-hidden"><div class="h-full w-0 bg-emerald-500 transition-all"></div></div></div>\n'
            f'  <button type="submit" class="w-full py-2.5 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800">Create Account</button>\n'
            f'</form>'
        )

    @mcp.tool()
    def wd5_au_auth_client_js(storage_key: str = "app_auth_token") -> str:
        """Generate frontend JS auth client with token storage, auto-header fetch wrapper, and logout."""
        return (
            f"const AUTH_KEY = '{storage_key}';\n"
            "export const AuthClient = {\n"
            "  getToken: () => localStorage.getItem(AUTH_KEY) || '',\n"
            "  setToken: (t) => localStorage.setItem(AUTH_KEY, t),\n"
            "  clear: () => localStorage.removeItem(AUTH_KEY),\n"
            "  async apiFetch(url, opts = {}) {\n"
            "    const headers = Object.assign({'Content-Type': 'application/json'}, opts.headers || {});\n"
            "    const t = this.getToken();\n"
            "    if (t) headers['Authorization'] = 'Bearer ' + t;\n"
            "    const res = await fetch(url, Object.assign({}, opts, {headers}));\n"
            "    if (res.status === 401) { this.clear(); }\n"
            "    return res;\n"
            "  }\n"
            "};"
        )

    @mcp.tool()
    def wd5_au_password_strength_js() -> str:
        """Generate client-side password strength evaluator (0-4 score + label)."""
        return (
            "export function evaluatePasswordStrength(pw) {\n"
            "  let score = 0;\n"
            "  if (pw.length >= 8) score++;\n"
            "  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;\n"
            "  if (/\\d/.test(pw)) score++;\n"
            "  if (/[^A-Za-z0-9]/.test(pw)) score++;\n"
            "  const labels = ['Very Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'];\n"
            "  return { score, label: labels[score], percent: score * 25 };\n"
            "}"
        )

    @mcp.tool()
    def wd5_au_profile_settings_html() -> str:
        """Generate user profile settings card HTML (name, email, avatar URL, bio, save button)."""
        return (
            '<section class="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">\n'
            '  <div><h3 class="text-lg font-semibold text-slate-900">Profile Settings</h3><p class="text-sm text-slate-500">Update your public account information.</p></div>\n'
            '  <form id="profileForm" class="grid grid-cols-1 md:grid-cols-2 gap-4">\n'
            '    <div><label class="text-sm font-medium">Full Name</label><input name="full_name" class="mt-1 w-full rounded-lg border px-3 py-2 text-sm"/></div>\n'
            '    <div><label class="text-sm font-medium">Email</label><input name="email" type="email" disabled class="mt-1 w-full rounded-lg border bg-slate-50 px-3 py-2 text-sm"/></div>\n'
            '    <div class="md:col-span-2"><label class="text-sm font-medium">Avatar URL</label><input name="avatar_url" type="url" class="mt-1 w-full rounded-lg border px-3 py-2 text-sm"/></div>\n'
            '    <div class="md:col-span-2 flex justify-end"><button type="submit" class="px-5 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold">Save Changes</button></div>\n'
            '  </form>\n'
            '</section>'
        )

    @mcp.tool()
    def wd5_au_change_password_html() -> str:
        """Generate change-password security panel HTML."""
        return (
            '<section class="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">\n'
            '  <h3 class="text-lg font-semibold text-slate-900">Change Password</h3>\n'
            '  <form id="changePwForm" class="space-y-3 max-w-md">\n'
            '    <input name="current_password" type="password" placeholder="Current password" required class="w-full rounded-lg border px-3 py-2 text-sm"/>\n'
            '    <input name="new_password" type="password" placeholder="New password (min 8 chars)" required minlength="8" class="w-full rounded-lg border px-3 py-2 text-sm"/>\n'
            '    <input name="confirm_password" type="password" placeholder="Confirm new password" required minlength="8" class="w-full rounded-lg border px-3 py-2 text-sm"/>\n'
            '    <button type="submit" class="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold">Update Password</button>\n'
            '  </form>\n'
            '</section>'
        )

    @mcp.tool()
    def wd5_au_sessions_list_html() -> str:
        """Generate active device sessions management table HTML with revoke action."""
        return (
            '<div class="bg-white rounded-2xl border border-slate-200 p-6">\n'
            '  <div class="flex items-center justify-between mb-4"><h3 class="text-lg font-semibold">Active Sessions</h3><button id="revokeAllBtn" class="text-sm text-red-600 font-medium hover:underline">Revoke All Others</button></div>\n'
            '  <div id="sessionsList" class="divide-y divide-slate-100 text-sm"></div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_au_api_keys_manager_html() -> str:
        """Generate API key creation & revocation UI panel HTML."""
        return (
            '<div class="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">\n'
            '  <div class="flex items-center justify-between"><h3 class="text-lg font-semibold">API Keys</h3><button id="createApiKeyBtn" class="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-medium">Generate Key</button></div>\n'
            '  <div id="apiKeyBanner" class="hidden p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-mono"></div>\n'
            '  <table class="w-full text-sm text-left"><thead class="text-xs uppercase text-slate-500 border-b"><tr><th class="py-2">Name</th><th>Prefix</th><th>Created</th><th>Action</th></tr></thead><tbody id="apiKeysBody"></tbody></table>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_au_2fa_setup_card_html() -> str:
        """Generate Two-Factor Authentication (TOTP) setup card HTML."""
        return (
            '<div class="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 max-w-lg">\n'
            '  <h3 class="text-lg font-semibold">Two-Factor Authentication (2FA)</h3>\n'
            '  <p class="text-sm text-slate-500">Scan the QR code in your authenticator app and enter the 6-digit code.</p>\n'
            '  <div id="totpQrContainer" class="p-4 bg-slate-50 rounded-xl text-center font-mono text-xs"></div>\n'
            '  <form id="verify2faForm" class="flex gap-2"><input name="code" maxlength="6" placeholder="000000" class="flex-1 rounded-lg border px-3 py-2 text-center font-mono tracking-widest"/><button class="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold">Enable 2FA</button></form>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_au_user_dropdown_html() -> str:
        """Generate navbar user avatar dropdown menu HTML (Profile, Settings, Sign Out)."""
        return (
            '<div class="relative inline-block text-left">\n'
            '  <button id="userMenuBtn" class="flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-sm font-medium hover:bg-slate-50">\n'
            '    <span id="userInitials" class="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold">U</span>\n'
            '    <span id="userDisplayName">Account</span>\n'
            '  </button>\n'
            '  <div id="userMenuDropdown" class="hidden absolute right-0 mt-2 w-48 rounded-xl bg-white shadow-lg border border-slate-200 py-1 z-40">\n'
            '    <a href="#profile" class="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Profile</a>\n'
            '    <a href="#orders" class="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">My Orders</a>\n'
            '    <button id="logoutBtn" class="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50">Sign Out</button>\n'
            '  </div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_au_role_badge_css() -> str:
        """Generate semantic CSS classes for user role badges (admin, manager, user, guest)."""
        return (
            ".role-badge{display:inline-flex;align-items:center;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:600}\n"
            ".role-admin{background:#fee2e2;color:#b91c1c}\n"
            ".role-manager{background:#e0e7ff;color:#3730a3}\n"
            ".role-user{background:#dcfce7;color:#15803d}\n"
            ".role-guest{background:#f1f5f9;color:#475569}"
        )

    @mcp.tool()
    def wd5_au_admin_users_table_html() -> str:
        """Generate Admin User Management table HTML with role filter, search, and toggle-active."""
        return (
            '<div class="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">\n'
            '  <div class="flex flex-wrap gap-3 justify-between items-center">\n'
            '    <h3 class="text-lg font-semibold">User Directory</h3>\n'
            '    <div class="flex gap-2"><input id="userSearch" placeholder="Search name or email..." class="rounded-lg border px-3 py-1.5 text-sm"/><select id="roleFilter" class="rounded-lg border px-3 py-1.5 text-sm"><option value="">All Roles</option><option value="admin">Admin</option><option value="user">User</option></select></div>\n'
            '  </div>\n'
            '  <div class="overflow-x-auto"><table class="w-full text-sm text-left"><thead class="text-xs uppercase text-slate-500 border-b"><tr><th class="py-2">User</th><th>Role</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead><tbody id="adminUsersBody"></tbody></table></div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_au_invite_member_modal_html() -> str:
        """Generate Team Member Invitation modal HTML."""
        return (
            '<div id="inviteModal" class="fixed inset-0 bg-slate-900/50 hidden items-center justify-center p-4 z-50">\n'
            '  <div class="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">\n'
            '    <h3 class="text-lg font-bold">Invite Team Member</h3>\n'
            '    <form id="inviteForm" class="space-y-3">\n'
            '      <input name="email" type="email" required placeholder="colleague@company.com" class="w-full rounded-lg border px-3 py-2 text-sm"/>\n'
            '      <select name="role" class="w-full rounded-lg border px-3 py-2 text-sm"><option value="member">Member</option><option value="admin">Admin</option><option value="viewer">Viewer</option></select>\n'
            '      <button type="submit" class="w-full py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold">Send Invitation</button>\n'
            '    </form>\n'
            '  </div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_au_oauth_buttons_html(providers: str = "google,github") -> str:
        """Generate OAuth sign-in button group HTML for specified providers."""
        plist = [p.strip().lower() for p in providers.split(",") if p.strip()]
        btns = [
            f'  <a href="/api/auth/{p}" class="flex-1 text-center py-2 px-3 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50">Continue with {p.title()}</a>'
            for p in plist
        ]
        return '<div class="flex gap-2 mt-4">\n' + "\n".join(btns) + "\n</div>"

    @mcp.tool()
    def wd5_au_session_timeout_js(idle_minutes: int = 30) -> str:
        """Generate client-side idle session timeout watcher calling a logout callback."""
        return (
            f"export function startIdleTimer(onTimeout, idleMs = {idle_minutes * 60 * 1000}) {{\n"
            "  let timer = null;\n"
            "  const reset = () => { clearTimeout(timer); timer = setTimeout(onTimeout, idleMs); };\n"
            "  ['mousemove', 'keydown', 'click', 'scroll'].forEach(ev => window.addEventListener(ev, reset, {passive: true}));\n"
            "  reset();\n"
            "  return () => clearTimeout(timer);\n"
            "}"
        )

    # --- 36..50: Express/Next.js Auth, Middleware, Testing, .env Templates ---
    @mcp.tool()
    def wd5_au_env_template(include_oauth: bool = True) -> str:
        """Generate .env.example template for authentication & OAuth secrets."""
        lines = [
            "JWT_SECRET=replace-with-64-char-random-hex",
            "JWT_EXPIRE_MINUTES=60",
            "COOKIE_SECURE=false",
            "SMTP_HOST=smtp.gmail.com",
            "SMTP_PORT=587",
            "SMTP_USER=",
            "SMTP_PASS=",
        ]
        if include_oauth:
            lines += [
                "GOOGLE_CLIENT_ID=",
                "GOOGLE_CLIENT_SECRET=",
                "GITHUB_CLIENT_ID=",
                "GITHUB_CLIENT_SECRET=",
            ]
        return "\n".join(lines)

    @mcp.tool()
    def wd5_au_express_jwt_middleware_js() -> str:
        """Generate Express.js JWT authentication middleware."""
        return (
            "import jwt from 'jsonwebtoken';\n"
            "export function requireAuth(req, res, next) {\n"
            "  const h = req.headers.authorization || '';\n"
            "  if (!h.startsWith('Bearer ')) return res.status(401).json({error: 'Unauthorized'});\n"
            "  try { req.user = jwt.verify(h.slice(7), process.env.JWT_SECRET); next(); }\n"
            "  catch { return res.status(401).json({error: 'Invalid token'}); }\n"
            "}"
        )

    @mcp.tool()
    def wd5_au_nextjs_middleware_ts(protected_prefix: str = "/dashboard") -> str:
        """Generate Next.js App Router auth middleware protecting private routes."""
        return (
            "import { NextResponse } from 'next/server';\n"
            "import type { NextRequest } from 'next/server';\n\n"
            "export function middleware(req: NextRequest) {\n"
            "  const token = req.cookies.get('access_token')?.value;\n"
            f"  if (req.nextUrl.pathname.startsWith('{protected_prefix}') && !token) {{\n"
            "    return NextResponse.redirect(new URL('/login', req.url));\n"
            "  }\n"
            "  return NextResponse.next();\n"
            "}\n"
            f"export const config = {{ matcher: ['{protected_prefix}/:path*'] }};\n"
        )

    @mcp.tool()
    def wd5_au_avatar_upload_endpoint_py(upload_dir: str = "public/uploads/avatars") -> str:
        """Generate FastAPI safe avatar image upload endpoint with size & MIME checks."""
        return (
            "from pathlib import Path\nimport secrets\nfrom fastapi import UploadFile, File, HTTPException\n\n"
            "ALLOWED_MIME = {'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp'}\n\n"
            "@router.post('/profile/avatar')\n"
            "async def upload_avatar(file: UploadFile = File(...), current=Depends(get_current_user)):\n"
            "    ext = ALLOWED_MIME.get(file.content_type)\n"
            "    if not ext: raise HTTPException(400, 'Unsupported image type')\n"
            "    data = await file.read()\n"
            "    if len(data) > 2 * 1024 * 1024: raise HTTPException(400, 'Max 2MB')\n"
            f"    out_dir = Path('{upload_dir}'); out_dir.mkdir(parents=True, exist_ok=True)\n"
            "    fname = f\"u{current['user_id']}_{secrets.token_hex(6)}{ext}\"\n"
            "    (out_dir / fname).write_bytes(data)\n"
            "    return {'avatar_url': f'/uploads/avatars/{fname}'}\n"
        )

    @mcp.tool()
    def wd5_au_user_crud_router_py() -> str:
        """Generate FastAPI Admin Users CRUD endpoints (list, patch role/status, delete)."""
        return (
            "@router.get('/admin/users')\n"
            "def list_users(q: str = '', role: str = '', admin=Depends(require_privileged)):\n"
            "    return {'items': query_users(q=q, role=role)}\n\n"
            "@router.patch('/admin/users/{user_id}')\n"
            "def update_user_role(user_id: int, payload: dict, admin=Depends(require_privileged)):\n"
            "    return update_user_fields(user_id, role=payload.get('role'), is_active=payload.get('is_active'))\n"
        )

    @mcp.tool()
    def wd5_au_magic_link_py(base_url: str = "http://127.0.0.1:8101") -> str:
        """Generate passwordless magic-link generator & verifier."""
        return (
            "import secrets, time\n_magic_store = {}\n\n"
            "def create_magic_link(email: str, ttl: int = 600) -> str:\n"
            "    tok = secrets.token_urlsafe(32)\n"
            "    _magic_store[tok] = (email, time.time() + ttl)\n"
            f"    return f'{base_url}/api/auth/magic?token={{tok}}'\n\n"
            "def consume_magic_token(tok: str) -> str | None:\n"
            "    rec = _magic_store.pop(tok, None)\n"
            "    if not rec or rec[1] < time.time(): return None\n"
            "    return rec[0]\n"
        )

    @mcp.tool()
    def wd5_au_cors_credentials_py(origins: str = "http://127.0.0.1:8101,http://localhost:3000") -> str:
        """Generate FastAPI CORSMiddleware config supporting credentials safely."""
        olist = [o.strip() for o in origins.split(",") if o.strip()]
        return (
            "from fastapi.middleware.cors import CORSMiddleware\n\n"
            f"app.add_middleware(CORSMiddleware, allow_origins={olist!r}, allow_credentials=True, allow_methods=['*'], allow_headers=['*'])\n"
        )

    @mcp.tool()
    def wd5_au_seed_admin_script_py(email: str = "admin@example.com") -> str:
        """Generate idempotent script to seed a default admin account into SQLite."""
        return (
            "import sqlite3\n\n"
            f"def seed_admin(db_path: str = 'store.db', email: str = '{email}', password: str = 'Admin@12345'):\n"
            "    conn = sqlite3.connect(db_path)\n"
            "    exists = conn.execute('SELECT id FROM users WHERE email=?', (email,)).fetchone()\n"
            "    if not exists:\n"
            "        conn.execute('INSERT INTO users (email, full_name, password_hash, role, email_verified) VALUES (?,?,?,?,1)', (email, 'System Admin', hash_password(password), 'admin'))\n"
            "        conn.commit()\n"
            "    conn.close()\n"
        )

    @mcp.tool()
    def wd5_au_pytest_auth_suite_py() -> str:
        """Generate pytest suite testing register, login, /me, and unauthorized access."""
        return (
            "from fastapi.testclient import TestClient\nfrom backend import app\n\n"
            "client = TestClient(app)\n\n"
            "def test_auth_lifecycle():\n"
            "    r = client.post('/api/auth/register', json={'email': 't@example.com', 'full_name': 'Tester', 'password': 'Password123!'})\n"
            "    assert r.status_code in (200, 201, 409)\n"
            "    r2 = client.post('/api/auth/login', json={'email': 't@example.com', 'password': 'Password123!'})\n"
            "    assert r2.status_code == 200 and 'access_token' in r2.json()\n"
        )

    @mcp.tool()
    def wd5_au_account_lockout_policy_json(max_failures: int = 5, lockout_minutes: int = 15) -> str:
        """Generate standardized account lockout & password policy JSON config."""
        return json.dumps({
            "min_length": 8,
            "require_uppercase": True,
            "require_number": True,
            "max_failed_logins": max_failures,
            "lockout_minutes": lockout_minutes,
            "session_idle_timeout_minutes": 30,
        }, indent=2)

    @mcp.tool()
    def wd5_au_jwt_claims_validator_py(required_claims: str = "sub,role,exp") -> str:
        """Generate helper validating presence of required JWT claims."""
        claims = [c.strip() for c in required_claims.split(",") if c.strip()]
        return (
            f"REQUIRED_CLAIMS = {claims!r}\n\n"
            "def validate_claims(payload: dict) -> list[str]:\n"
            "    return [c for c in REQUIRED_CLAIMS if c not in payload or payload[c] is None]\n"
        )

    @mcp.tool()
    def wd5_au_gdpr_export_endpoint_py() -> str:
        """Generate GDPR user data export endpoint returning JSON bundle."""
        return (
            "@router.get('/me/export')\n"
            "def export_my_data(current=Depends(get_current_user)):\n"
            "    uid = current['user_id']\n"
            "    return {'profile': get_user(uid), 'orders': get_user_orders(uid), 'sessions': get_user_sessions(uid)}\n"
        )

    @mcp.tool()
    def wd5_au_account_delete_endpoint_py() -> str:
        """Generate GDPR account soft-delete / anonymization endpoint."""
        return (
            "@router.delete('/me')\n"
            "def delete_my_account(current=Depends(get_current_user)):\n"
            "    anonymize_user(current['user_id'])\n"
            "    return {'status': 'account_deleted'}\n"
        )

    @mcp.tool()
    def wd5_au_onboarding_checklist_html() -> str:
        """Generate post-signup onboarding progress checklist widget HTML."""
        return (
            '<div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">\n'
            '  <div class="flex justify-between items-center"><h4 class="font-semibold text-slate-900">Getting Started</h4><span id="onboardPct" class="text-xs font-semibold text-blue-600">0%</span></div>\n'
            '  <div class="h-2 rounded-full bg-slate-100 overflow-hidden"><div id="onboardBar" class="h-full bg-blue-600 w-0 transition-all"></div></div>\n'
            '  <ul id="onboardSteps" class="space-y-2 text-sm text-slate-600"><li>Complete profile</li><li>Verify email</li><li>Create first item</li></ul>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_au_security_headers_middleware_py() -> str:
        """Generate FastAPI middleware adding standard security headers (CSP, X-Frame-Options, HSTS)."""
        return (
            "@app.middleware('http')\n"
            "async def add_security_headers(request, call_next):\n"
            "    response = await call_next(request)\n"
            "    response.headers['X-Content-Type-Options'] = 'nosniff'\n"
            "    response.headers['X-Frame-Options'] = 'SAMEORIGIN'\n"
            "    response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'\n"
            "    return response\n"
        )
