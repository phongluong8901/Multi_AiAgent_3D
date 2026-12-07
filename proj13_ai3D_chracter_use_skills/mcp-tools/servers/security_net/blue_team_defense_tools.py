import json
import os
import re
import subprocess
from collections import Counter
import psutil

SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__", ".next", "dist", "build"}


def register_blue_team_tools(mcp):
    @mcp.tool()
    def sec_detect_sql_injection_in_log(log_path: str, max_hits: int = 40) -> dict:
        """Quet file access log web phat hien dau hieu request nghi van SQL Injection (Blue Team detection)."""
        target = os.path.abspath(os.path.expanduser(log_path))
        pat = re.compile(r"(?:union\s+select|or\s+1\s*=\s*1|sleep\s*\(|benchmark\s*\(|%27\s*or|information_schema)", re.I)
        hits = []
        total = 0
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            for lineno, line in enumerate(f, start=1):
                if pat.search(line):
                    total += 1
                    if len(hits) < max_hits:
                        hits.append({"line": lineno, "entry": line.strip()[:200]})
        return {"file": target, "suspected_sqli_count": total, "samples": hits}

    @mcp.tool()
    def sec_detect_xss_in_log(log_path: str, max_hits: int = 40) -> dict:
        """Quet file access log web phat hien dau hieu request nghi van XSS (<script, onerror=, javascript:)."""
        target = os.path.abspath(os.path.expanduser(log_path))
        pat = re.compile(r"(?:<script|%3cscript|onerror\s*=|onload\s*=|javascript:|document\.cookie)", re.I)
        hits = []
        total = 0
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            for lineno, line in enumerate(f, start=1):
                if pat.search(line):
                    total += 1
                    if len(hits) < max_hits:
                        hits.append({"line": lineno, "entry": line.strip()[:200]})
        return {"file": target, "suspected_xss_count": total, "samples": hits}

    @mcp.tool()
    def sec_detect_path_traversal_in_log(log_path: str, max_hits: int = 40) -> dict:
        """Quet file access log phat hien dau hieu do quet Path Traversal (../, %2e%2e, /etc/passwd, win.ini)."""
        target = os.path.abspath(os.path.expanduser(log_path))
        pat = re.compile(r"(?:\.\./|\.\.\\|%2e%2e|/etc/passwd|boot\.ini|win\.ini)", re.I)
        hits = []
        total = 0
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            for lineno, line in enumerate(f, start=1):
                if pat.search(line):
                    total += 1
                    if len(hits) < max_hits:
                        hits.append({"line": lineno, "entry": line.strip()[:200]})
        return {"file": target, "suspected_traversal_count": total, "samples": hits}

    @mcp.tool()
    def sec_detect_scanner_bots_in_log(log_path: str, min_4xx: int = 15) -> list[dict]:
        """Phat hien IP co hanh vi ra quet tu dong (so luong loi 401/403/404 cao bat thuong trong access log)."""
        target = os.path.abspath(os.path.expanduser(log_path))
        pat = re.compile(r'^(\S+)\s+.*?"\s+(401|403|404)\s+')
        counts = Counter()
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                m = pat.match(line)
                if m:
                    counts[m.group(1)] += 1
        return [{"ip": ip, "error_4xx_count": cnt} for ip, cnt in counts.most_common(30) if cnt >= min_4xx]

    @mcp.tool()
    def sec_check_input_for_sqli_xss_patterns(input_text: str) -> dict:
        """Bo loc kiem thu phong thu (WAF rule tester ngoai tuyen): kiem tra chuoi dau vao co khop dau hieu SQLi/XSS/Traversal khong."""
        rules = {
            "sqli_signature": re.compile(r"(?:union\s+select|'\s*or\s+'?1'?\s*=\s*'?1|--\s*$|;\s*drop\s+table)", re.I),
            "xss_signature": re.compile(r"(?:<script|onerror\s*=|onload\s*=|javascript:)", re.I),
            "path_traversal_signature": re.compile(r"(?:\.\./|\.\.\\|%2e%2e)", re.I),
            "command_chaining_signature": re.compile(r"(?:;\s*(?:cat|ls|whoami|cmd|powershell)|\|\s*(?:sh|bash))", re.I),
        }
        triggered = [name for name, pat in rules.items() if pat.search(input_text)]
        return {"safe": len(triggered) == 0, "triggered_rules": triggered}

    @mcp.tool()
    def sec_generate_waf_blocklist_ips(log_path: str, min_4xx_count: int = 20) -> dict:
        """Tong hop danh sach IP vuot nguong loi 4xx trong log thanh cau hinh chan goi y cho Nginx/WAF."""
        suspects = sec_detect_scanner_bots_in_log(log_path, min_4xx=min_4xx_count)
        nginx_rules = [f"deny {item['ip']};" for item in suspects]
        return {"blocked_ip_count": len(suspects), "ips": [i["ip"] for i in suspects], "nginx_deny_snippet": "\n".join(nginx_rules)}

    @mcp.tool()
    def sec_generate_incident_response_playbook(incident_type: str = "credential_leak", output_md: str = "") -> dict:
        """Sinh quy trinh ung pho su co (Incident Response Playbook theo NIST SP 800-61) cho credential_leak, web_defacement, ransomware, ddos."""
        playbooks = {
            "credential_leak": [
                "1. Containment: Thu hoi (revoke) ngay lap tuc API key/token/mat khau bi lo.",
                "2. Investigation: Ra soat audit log truy cap trong khoang thoi gian truoc khi thu hoi.",
                "3. Eradication: Xoa secret khoi lich su Git (git filter-repo) va cap nhat .gitignore.",
                "4. Recovery: Tao key moi voi pham vi quyen toi thieu va luu trong bien moi truong / secret manager.",
            ],
            "web_defacement": [
                "1. Containment: Chuyen trang web sang che do bao tri / co lap server bi anh huong.",
                "2. Investigation: Doi chieu baseline FIM (SHA-256) va phan tich access/error log.",
                "3. Eradication: Va lo hong goc, xoa file la trong thu muc upload/public.",
                "4. Recovery: Khoi phuc tu ban sao luu sach va bat day du OWASP headers + WAF.",
            ],
            "ransomware": [
                "1. Containment: Ngat ket noi mang (LAN/Wi-Fi) cua may bi anh huong ngay lap tuc.",
                "2. Investigation: Giu nguyen bo nho/log de xac dinh diem xam nhap ban dau.",
                "3. Eradication: Cai lai he dieu hanh sach, doi toan bo mat khau tai khoan lien quan.",
                "4. Recovery: Khoi phuc du lieu tu ban backup ngoai tuyen da kiem tra sach.",
            ],
            "ddos": [
                "1. Containment: Bat che do chong DDoS tren CDN/WAF (Cloudflare Under Attack) va siet rate limit.",
                "2. Investigation: Phan tich top IP/User-Agent/URL dang bi goi nhieu trong access log.",
                "3. Eradication: Chan dai IP/ASN bat thuong o tang mang/edge.",
                "4. Recovery: Theo doi latency va tai nguyen may chu den khi on dinh tro lai.",
            ],
        }
        key = incident_type.strip().lower()
        steps = playbooks.get(key, playbooks["credential_leak"])
        md = f"# Incident Response Playbook: {key}\n\n" + "\n".join(steps) + "\n"
        saved = ""
        if output_md.strip():
            dst = os.path.abspath(os.path.expanduser(output_md))
            with open(dst, "w", encoding="utf-8") as f:
                f.write(md)
            saved = dst
        return {"incident_type": key, "saved_md": saved, "steps": steps}

    @mcp.tool()
    def sec_audit_sensitive_files_present(directory: str = ".") -> list[dict]:
        """Quet thu muc du an liet ke cac file nhay cam (.env, *.pem, *.key, token.json, credentials.json, *.session) dang ton tai."""
        root = os.path.abspath(os.path.expanduser(directory))
        sensitive_names = {".env", "token.json", "credentials.json"}
        sensitive_exts = {".pem", ".key", ".pfx", ".p12", ".session"}
        found = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if name in sensitive_names or os.path.splitext(name)[1].lower() in sensitive_exts:
                    full = os.path.join(curr, name)
                    found.append({"file": os.path.relpath(full, root), "size_bytes": os.path.getsize(full)})
        return found

    @mcp.tool()
    def sec_check_hardcoded_jwt_secrets(directory: str = ".") -> list[dict]:
        """Quet ma nguon cuc bo phat hien khoa ky JWT yeu hoac mac dinh (secret, changeme, 123456)."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"(?i)jwt[_-]?secret\s*[:=]\s*['\"](?:secret|changeme|123456|password|mysecret|test)['\"]")
        hits = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith((".py", ".js", ".ts", ".env.example", ".json")):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            if pat.search(line):
                                hits.append({"file": os.path.relpath(full, root), "line": lineno})
                except OSError:
                    continue
        return hits[:40]

    @mcp.tool()
    def sec_check_open_redirect_in_code(directory: str = ".") -> list[dict]:
        """Quet tinh ma nguon phat hien mau redirect truc tiep tu tham so request chua validate domain."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"(?:RedirectResponse|res\.redirect|flask\.redirect)\s*\([^)]*(?:query_params|request\.args|req\.query)", re.I)
        hits = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith((".py", ".js", ".ts")):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            if pat.search(line):
                                hits.append({"file": os.path.relpath(full, root), "line": lineno, "snippet": line.strip()[:140]})
                except OSError:
                    continue
        return hits[:40]

    @mcp.tool()
    def sec_check_ssrf_risk_in_code(directory: str = ".") -> list[dict]:
        """Quet tinh ma nguon phat hien noi goi HTTP request toi URL tu tham so dau vao (can kiem tra SSRF whitelist)."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"(?:requests\.(?:get|post|request)|urllib\.request\.urlopen|fetch)\s*\(\s*(?:url|target_url|req\.query)", re.I)
        hits = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith((".py", ".js", ".ts")):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            if pat.search(line):
                                hits.append({"file": os.path.relpath(full, root), "line": lineno, "snippet": line.strip()[:140]})
                except OSError:
                    continue
        return hits[:40]

    @mcp.tool()
    def sec_check_missing_rate_limit_routes(directory: str = ".") -> list[dict]:
        """Quet cac route nhay cam (/login, /auth, /register, /api/chat) xem file co ap dung rate limit hay chua."""
        root = os.path.abspath(os.path.expanduser(directory))
        route_pat = re.compile(r"['\"]([^'\"]*(?:login|auth|register|reset|token|chat)[^'\"]*)['\"]", re.I)
        hits = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith((".py", ".js", ".ts")):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        txt = f.read()
                    if "Route(" in txt or "@app." in txt or "@router." in txt:
                        has_rl = "ratelimit" in txt.lower() or "rate_limit" in txt.lower() or "limiter" in txt.lower()
                        routes = sorted(set(route_pat.findall(txt)))
                        if routes and not has_rl:
                            hits.append({"file": os.path.relpath(full, root), "sensitive_routes": routes[:10], "has_rate_limit": False})
                except OSError:
                    continue
        return hits[:30]

    @mcp.tool()
    def sec_generate_rate_limit_middleware_py(max_requests: int = 60, window_seconds: int = 60) -> str:
        """Sinh code middleware gioi han tan suat request (Sliding Window) cho Starlette/FastAPI chong brute-force/DoS."""
        return (
            "import time\nfrom collections import defaultdict, deque\n"
            "from starlette.middleware.base import BaseHTTPMiddleware\nfrom starlette.responses import JSONResponse\n\n"
            "class RateLimitMiddleware(BaseHTTPMiddleware):\n"
            f"    def __init__(self, app, max_requests={max_requests}, window_seconds={window_seconds}):\n"
            "        super().__init__(app)\n"
            "        self.max_requests = max_requests\n"
            "        self.window_seconds = window_seconds\n"
            "        self.hits = defaultdict(deque)\n\n"
            "    async def dispatch(self, request, call_next):\n"
            "        ip = request.client.host if request.client else 'unknown'\n"
            "        now = time.time()\n"
            "        q = self.hits[ip]\n"
            "        while q and now - q[0] > self.window_seconds:\n"
            "            q.popleft()\n"
            "        if len(q) >= self.max_requests:\n"
            "            return JSONResponse({'error': 'Too Many Requests'}, status_code=429)\n"
            "        q.append(now)\n"
            "        return await call_next(request)\n"
        )

    @mcp.tool()
    def sec_generate_csrf_protection_guide() -> dict:
        """Tra ve huong dan va cau hinh chong CSRF (SameSite cookie + Double Submit Token + Origin check)."""
        return {
            "cookie_flags": "HttpOnly; Secure; SameSite=Lax (hoac Strict cho khu vuc quan tri)",
            "state_changing_methods": ["POST", "PUT", "PATCH", "DELETE"],
            "controls": [
                "Kiem tra header Origin / Referer khop voi domain cua ung dung.",
                "Yeu cau CSRF token ngau nhien (secrets.token_urlsafe(32)) trong custom header X-CSRF-Token.",
                "So sanh token bang secrets.compare_digest de chong timing attack.",
            ],
        }

    @mcp.tool()
    def sec_check_tls_weak_ciphers_hint(cipher_name: str) -> dict:
        """Danh gia mot ten cipher suite co thuoc nhom yeu/loi thoi hay hien dai an toan."""
        c = cipher_name.strip().upper()
        weak_tokens = ["RC4", "3DES", "DES", "NULL", "EXPORT", "MD5", "ANON", "CBC"]
        matched_weak = [w for w in weak_tokens if w in c]
        modern = any(m in c for m in ("GCM", "CHACHA20", "POLY1305"))
        return {"cipher": cipher_name, "is_modern_aead": modern, "weak_indicators": matched_weak, "recommended": modern and not matched_weak}

    @mcp.tool()
    def sec_audit_nginx_config_file(nginx_conf_path: str) -> dict:
        """Kiem toan bao mat tinh file nginx.conf (server_tokens off, TLS 1.2/1.3, limit_req_zone, client_max_body_size)."""
        target = os.path.abspath(os.path.expanduser(nginx_conf_path))
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            txt = f.read()
        warnings = []
        if "server_tokens off" not in txt.lower():
            warnings.append("Nen them 'server_tokens off;' de an phien ban Nginx.")
        if re.search(r"TLSv1(?:\.0|\.1)?\b", txt):
            warnings.append("Phat hien TLSv1/TLSv1.1 loi thoi trong ssl_protocols.")
        if "limit_req_zone" not in txt:
            warnings.append("Chua cau hinh rate limiting (limit_req_zone).")
        if "client_max_body_size" not in txt:
            warnings.append("Nen gioi han client_max_body_size de chong upload qua tai.")
        return {"file": target, "warning_count": len(warnings), "warnings": warnings}

    @mcp.tool()
    def sec_audit_docker_compose_security(compose_path: str = "docker-compose.yml") -> dict:
        """Kiem toan bao mat docker-compose.yml (privileged: true, network_mode: host, lo cong DB ra ngoai)."""
        target = os.path.abspath(os.path.expanduser(compose_path))
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            txt = f.read()
        warnings = []
        if re.search(r"privileged\s*:\s*true", txt, re.I):
            warnings.append("Container dang chay che do privileged: true.")
        if re.search(r"network_mode\s*:\s*host", txt, re.I):
            warnings.append("Container dang dung network_mode: host.")
        if re.search(r"['\"]?(?:5432|3306|6379|27017):(?:5432|3306|6379|27017)", txt):
            warnings.append("Cong DB dang bind 0.0.0.0 (nen bind '127.0.0.1:PORT:PORT' hoac bo expose ra host).")
        if re.search(r"(?:password|secret)\s*[:=]\s*(?:changeme|123456|admin|root)\b", txt, re.I):
            warnings.append("Phat hien mat khau mac dinh yeu trong docker-compose.yml.")
        return {"file": target, "warning_count": len(warnings), "warnings": warnings}

    @mcp.tool()
    def sec_audit_github_actions_security(workflow_path: str) -> dict:
        """Kiem toan bao mat file GitHub Actions YAML (permissions: write-all, action chua pin SHA)."""
        target = os.path.abspath(os.path.expanduser(workflow_path))
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            txt = f.read()
        warnings = []
        if re.search(r"permissions\s*:\s*write-all", txt, re.I):
            warnings.append("Dang cap quyen qua rong 'permissions: write-all'.")
        uses_tags = re.findall(r"uses\s*:\s*([^\s@]+@[^\s]+)", txt)
        unpinned = [u for u in uses_tags if not re.search(r"@[0-9a-f]{40}$", u)]
        if unpinned:
            warnings.append(f"Co {len(unpinned)} action dung tag/branch thay vi commit SHA co dinh.")
        return {"file": target, "warning_count": len(warnings), "warnings": warnings, "unpinned_actions": unpinned[:20]}

    @mcp.tool()
    def sec_check_subdomain_takeover_cname_hint(domain: str) -> dict:
        """Kiem tra ban ghi CNAME cua ten mien co tro toi dich vu cloud pho bien can xac minh de phong Subdomain Takeover."""
        c = subprocess.run(
            ["nslookup", "-type=CNAME", domain.strip()],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=12,
        )
        out = c.stdout or ""
        providers = ["github.io", "herokuapp.com", "s3.amazonaws.com", "azurewebsites.net", "cloudfront.net", "netlify.app"]
        matched = [p for p in providers if p in out.lower()]
        return {"domain": domain, "matched_cloud_cnames": matched, "raw": out[:1500]}

    @mcp.tool()
    def sec_generate_dns_spf_dmarc_records(domain: str, include_google: bool = True, policy: str = "quarantine") -> dict:
        """Sinh ban ghi DNS SPF va DMARC chuan de phong chong gia mao email cho ten mien."""
        pol = policy if policy in {"none", "quarantine", "reject"} else "quarantine"
        inc = "include:_spf.google.com " if include_google else ""
        return {
            "domain": domain,
            "spf_txt_record": f"v=spf1 {inc}~all",
            "dmarc_host": f"_dmarc.{domain}",
            "dmarc_txt_record": f"v=DMARC1; p={pol}; rua=mailto:dmarc@{domain}; adkim=s; aspf=s",
        }

    @mcp.tool()
    def sec_windows_check_auto_updates(limit: int = 10) -> list[dict]:
        """Kiem tra cac ban va bao mat (HotFix) da cai dat gan day tren Windows."""
        c = subprocess.run(
            [
                "powershell", "-NoProfile", "-Command",
                f"Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First {max(1, min(limit, 30))} HotFixID, Description, InstalledOn | ConvertTo-Json -Compress",
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=20,
        )
        raw = c.stdout.strip()
        if not raw:
            return []
        data = json.loads(raw)
        return data if isinstance(data, list) else [data]

    @mcp.tool()
    def sec_windows_check_listening_non_localhost() -> dict:
        """Phan loai cong TCP dang mo: chi noi bo (127.0.0.1/::1) vs mo ra mang LAN/Internet (0.0.0.0/::)."""
        local_only = set()
        exposed = set()
        for c in psutil.net_connections(kind="tcp"):
            if c.status != psutil.CONN_LISTEN or not c.laddr:
                continue
            if c.laddr.ip in {"127.0.0.1", "::1"}:
                local_only.add(c.laddr.port)
            else:
                exposed.add(c.laddr.port)
        return {"localhost_only_ports": sorted(local_only), "exposed_interface_ports": sorted(exposed)}

    @mcp.tool()
    def sec_generate_honeypot_canary_checklist() -> list[str]:
        """Huong dan thiet lap Canary Token / Honeypot phong thu de canh bao som khi file nhay cam bi truy cap trai phep."""
        return [
            "Tao Canary Token (DNS/HTTP/Document) cho cac thu muc quan trong de nhan canh bao ngay khi co truy cap bat thuong.",
            "Dat tai khoan/API key gia (decoy) trong moi truong giam sat va gan canh bao SIEM neu key nay duoc goi.",
            "Ghi log va canh bao tuc thi khi co truy cap vao cac duong dan bay (VD: /wp-admin, /.env.bak) ma he thong khong dung.",
            "Dinh ky kiem tra kenh canh bao (Telegram/Discord/Email) dam bao thong bao hoat dong.",
        ]

    @mcp.tool()
    def sec_calculate_risk_matrix(likelihood: int, impact: int) -> dict:
        """Tinh diem rui ro an toan thong tin (likelihood 1..5 x impact 1..5 -> Low/Medium/High/Critical)."""
        l_val = max(1, min(5, int(likelihood)))
        i_val = max(1, min(5, int(impact)))
        score = l_val * i_val
        if score <= 4:
            level = "Low"
        elif score <= 9:
            level = "Medium"
        elif score <= 15:
            level = "High"
        else:
            level = "Critical"
        return {"likelihood": l_val, "impact": i_val, "risk_score": score, "risk_level": level}

    @mcp.tool()
    def sec_blue_team_hardening_scorecard(project_dir: str = ".") -> dict:
        """Cham diem tong hop do cung bao mat phong thu (0-100 diem) cho du an cuc bo."""
        root = os.path.abspath(os.path.expanduser(project_dir))
        score = 100
        deductions = []

        gi_path = os.path.join(root, ".gitignore")
        if not os.path.isfile(gi_path):
            score -= 25
            deductions.append("-25: Thieu file .gitignore.")
        else:
            with open(gi_path, "r", encoding="utf-8", errors="ignore") as f:
                gi_txt = f.read()
            if ".env" not in gi_txt:
                score -= 20
                deductions.append("-20: .gitignore chua chan .env.")

        jwt_weak = sec_check_hardcoded_jwt_secrets(root)
        if jwt_weak:
            score -= 20
            deductions.append(f"-20: Phat hien {len(jwt_weak)} JWT secret yeu/mac dinh.")

        open_red = sec_check_open_redirect_in_code(root)
        if open_red:
            score -= 15
            deductions.append(f"-15: Phat hien {len(open_red)} mau nguy co Open Redirect.")

        no_rl = sec_check_missing_rate_limit_routes(root)
        if no_rl:
            score -= 10
            deductions.append(f"-10: Co {len(no_rl)} file route nhay cam chua co rate limiting.")

        return {
            "project_dir": root,
            "hardening_score": max(0, score),
            "grade": "A" if score >= 90 else ("B" if score >= 75 else ("C" if score >= 60 else "D")),
            "deductions": deductions,
        }
