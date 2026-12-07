import hashlib
import hmac
import html as html_lib
import json
import math
import os
import re
import secrets
import string
from urllib.parse import urlparse

SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__", ".next", "dist", "build"}


def register_crypto_appsec_tools(mcp):
    @mcp.tool()
    def sec_generate_strong_passphrase(length: int = 20, include_symbols: bool = True) -> dict:
        """Sinh mat khau ngau nhien an toan bang secrets kem entropy bits."""
        n = max(12, min(length, 64))
        alphabet = string.ascii_letters + string.digits + ("!@#$%^&*()-_=+" if include_symbols else "")
        pw = "".join(secrets.choice(alphabet) for _ in range(n))
        return {"password": pw, "length": n, "entropy_bits": round(n * math.log2(len(alphabet)), 2)}

    @mcp.tool()
    def sec_verify_file_checksum(file_path: str, expected_hash: str, algorithm: str = "sha256") -> dict:
        """Doi chieu ma bam (sha256/sha512/md5) cua file voi checksum ky vong de xac minh toan ven."""
        algo = algorithm.strip().lower()
        if algo not in {"md5", "sha1", "sha256", "sha512"}:
            raise ValueError("Chi ho tro: md5, sha1, sha256, sha512.")
        target = os.path.abspath(os.path.expanduser(file_path))
        h = hashlib.new(algo)
        with open(target, "rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        actual = h.hexdigest()
        return {"file": target, "algorithm": algo, "actual": actual, "matches": hmac.compare_digest(actual.lower(), expected_hash.strip().lower())}

    @mcp.tool()
    def sec_verify_hmac_signature(message: str, secret: str, expected_hex: str, algorithm: str = "sha256") -> dict:
        """Xac thuc chu ky HMAC theo thoi gian hang (hmac.compare_digest) phong chong timing attack."""
        algo = algorithm.strip().lower()
        if algo not in {"sha1", "sha256", "sha512"}:
            raise ValueError("Chi ho tro: sha1, sha256, sha512.")
        calc = hmac.new(secret.encode("utf-8"), message.encode("utf-8"), algo).hexdigest()
        return {"valid": hmac.compare_digest(calc.lower(), expected_hex.strip().lower()), "algorithm": algo}

    @mcp.tool()
    def sec_constant_time_compare(value_a: str, value_b: str) -> bool:
        """So sanh 2 chuoi bi mat theo thoi gian hang bang secrets.compare_digest."""
        return secrets.compare_digest(value_a, value_b)

    @mcp.tool()
    def sec_generate_csp_header(trusted_domains: list[str] | None = None, allow_inline_style: bool = False) -> str:
        """Sinh nhanh chuoi header Content-Security-Policy chat che theo danh sach domain tin cay."""
        extra = " ".join(trusted_domains or [])
        src = f"'self' {extra}".strip()
        style_src = f"{src} 'unsafe-inline'" if allow_inline_style else src
        return (
            f"default-src 'self'; script-src {src}; style-src {style_src}; "
            f"img-src {src} data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none';"
        )

    @mcp.tool()
    def sec_generate_security_headers_nginx() -> str:
        """Sinh doan cau hinh Nginx security headers chuan OWASP."""
        return (
            'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;\n'
            'add_header X-Content-Type-Options "nosniff" always;\n'
            'add_header X-Frame-Options "DENY" always;\n'
            'add_header Referrer-Policy "strict-origin-when-cross-origin" always;\n'
            'add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;\n'
        )

    @mcp.tool()
    def sec_generate_security_headers_fastapi() -> str:
        """Sinh doan middleware Python (Starlette/FastAPI) tu dong gan day du OWASP security headers."""
        return (
            "from starlette.middleware.base import BaseHTTPMiddleware\n\n"
            "class SecurityHeadersMiddleware(BaseHTTPMiddleware):\n"
            "    async def dispatch(self, request, call_next):\n"
            "        response = await call_next(request)\n"
            "        response.headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'\n"
            "        response.headers['X-Content-Type-Options'] = 'nosniff'\n"
            "        response.headers['X-Frame-Options'] = 'DENY'\n"
            "        response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'\n"
            "        return response\n"
        )

    @mcp.tool()
    def sec_scan_sql_concat_patterns(directory: str = ".", max_findings: int = 40) -> list[dict]:
        """Quet tinh (SAST) phat hien mau ghep chuoi SQL rui ro trong execute() va goi y dung parameterized query."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"execute\(\s*(?:f['\"]|['\"][^'\"]*(?:SELECT|INSERT|UPDATE|DELETE)[^'\"]*['\"]\s*(?:\+|%|\.format))", re.I)
        findings = []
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
                                findings.append({"file": os.path.relpath(full, root), "line": lineno, "snippet": line.strip()[:150]})
                                if len(findings) >= max_findings:
                                    return findings
                except OSError:
                    continue
        return findings

    @mcp.tool()
    def sec_scan_hardcoded_ips(directory: str = ".", max_findings: int = 40) -> list[dict]:
        """Quet ma nguon cuc bo tim dia chi IP viet cung (hardcoded IP, bo qua 127.0.0.1 va 0.0.0.0)."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
        findings = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith((".py", ".js", ".ts", ".json", ".yaml", ".yml")):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            for ip in pat.findall(line):
                                if ip not in {"127.0.0.1", "0.0.0.0", "255.255.255.0"}:
                                    findings.append({"file": os.path.relpath(full, root), "line": lineno, "ip": ip})
                                    if len(findings) >= max_findings:
                                        return findings
                except OSError:
                    continue
        return findings

    @mcp.tool()
    def sec_scan_insecure_http_urls(directory: str = ".", max_findings: int = 40) -> list[dict]:
        """Quet ma nguon cuc bo tim cac URL http:// khong ma hoa (tru localhost/127.0.0.1)."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"http://[^\s'\"<>)]+")
        findings = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith((".py", ".js", ".ts", ".html", ".env", ".json")):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            for u in pat.findall(line):
                                if not u.startswith(("http://localhost", "http://127.0.0.1", "http://www.w3.org")):
                                    findings.append({"file": os.path.relpath(full, root), "line": lineno, "url": u[:140]})
                                    if len(findings) >= max_findings:
                                        return findings
                except OSError:
                    continue
        return findings

    @mcp.tool()
    def sec_scan_weak_crypto_usage(directory: str = ".", max_findings: int = 40) -> list[dict]:
        """Quet tinh phat hien su dung thuat toan bam/ma hoa yeu (md5, sha1, DES, RC4) trong code cuc bo."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"\b(?:hashlib\.md5|hashlib\.sha1|Crypto\.Cipher\.DES|ARC4)\b")
        findings = []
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
                                findings.append({"file": os.path.relpath(full, root), "line": lineno, "snippet": line.strip()[:140]})
                                if len(findings) >= max_findings:
                                    return findings
                except OSError:
                    continue
        return findings

    @mcp.tool()
    def sec_scan_debug_flags(directory: str = ".", max_findings: int = 40) -> list[dict]:
        """Quet ma nguon cuc bo phat hien co DEBUG=True hoac debug: true co the quen tat truoc khi deploy."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"\b(?:DEBUG\s*=\s*True|debug\s*=\s*True|debug\s*:\s*true)\b")
        findings = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith((".py", ".js", ".ts", ".json", ".yaml", ".yml")):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            if pat.search(line):
                                findings.append({"file": os.path.relpath(full, root), "line": lineno, "snippet": line.strip()[:140]})
                                if len(findings) >= max_findings:
                                    return findings
                except OSError:
                    continue
        return findings

    @mcp.tool()
    def sec_audit_dockerfile_security(dockerfile_path: str = "Dockerfile") -> dict:
        """Kiem tra bao mat tinh Dockerfile (chay quyen root, dung tag :latest, ADD tu URL, thieu HEALTHCHECK)."""
        target = os.path.abspath(os.path.expanduser(dockerfile_path))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            txt = f.read()
        warnings = []
        if not re.search(r"^\s*USER\s+(?!root\b)\S+", txt, re.M | re.I):
            warnings.append("Thieu chi thi USER non-root (container mac dinh chay voi quyen root).")
        if re.search(r"^\s*FROM\s+\S+:latest\b", txt, re.M | re.I):
            warnings.append("Dung tag ':latest' trong FROM (nen co dinh phien ban cu the).")
        if re.search(r"^\s*ADD\s+https?://", txt, re.M | re.I):
            warnings.append("Dung ADD voi URL tu xa (nen dung COPY hoac curl kem kiem tra checksum).")
        if not re.search(r"^\s*HEALTHCHECK\b", txt, re.M | re.I):
            warnings.append("Chua co chi thi HEALTHCHECK.")
        return {"file": target, "warning_count": len(warnings), "warnings": warnings}

    @mcp.tool()
    def sec_audit_package_json_security(project_dir: str = ".") -> dict:
        """Kiem tra package.json phat hien lifecycle scripts (preinstall/postinstall) va dependency wildcard '*'."""
        p = os.path.join(os.path.abspath(os.path.expanduser(project_dir)), "package.json")
        with open(p, "r", encoding="utf-8") as f:
            data = json.load(f)
        scripts = data.get("scripts", {})
        lifecycle = {k: scripts[k] for k in ("preinstall", "install", "postinstall") if k in scripts}
        wildcards = []
        for sec in ("dependencies", "devDependencies"):
            for k, v in data.get(sec, {}).items():
                if str(v).strip() in {"*", "latest"}:
                    wildcards.append(f"{k}: {v}")
        return {"file": p, "lifecycle_scripts": lifecycle, "wildcard_dependencies": wildcards}

    @mcp.tool()
    def sec_audit_cors_config_in_code(directory: str = ".") -> list[dict]:
        """Quet ma nguon cuc bo tim cau hinh CORS qua rong (allow_origins=['*'], Access-Control-Allow-Origin: *)."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"(?:allow_origins\s*=\s*\[\s*['\"]\*['\"]|Access-Control-Allow-Origin['\"]?\s*[:=]\s*['\"]\*['\"])", re.I)
        findings = []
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
                                findings.append({"file": os.path.relpath(full, root), "line": lineno, "snippet": line.strip()[:140]})
                except OSError:
                    continue
        return findings[:40]

    @mcp.tool()
    def sec_sanitize_html_escape(raw_text: str) -> str:
        """Escape chuoi dau vao sang HTML an toan de phong chong XSS khi render."""
        return html_lib.escape(raw_text, quote=True)

    @mcp.tool()
    def sec_validate_safe_filename(filename: str) -> dict:
        """Kiem tra ten file chong Path Traversal (../, ..\\, ky tu null, duong dan tuyet doi)."""
        reasons = []
        if "\x00" in filename:
            reasons.append("Chua ky tu null byte.")
        if ".." in filename or "/" in filename or "\\" in filename:
            reasons.append("Chua ky tu dieu huong thu muc (Path Traversal).")
        if os.path.isabs(filename):
            reasons.append("La duong dan tuyet doi.")
        if not re.match(r"^[a-zA-Z0-9._-]+$", filename):
            reasons.append("Chua ky tu dac biet ngoai [a-zA-Z0-9._-].")
        return {"filename": filename, "is_safe": len(reasons) == 0, "issues": reasons}

    @mcp.tool()
    def sec_check_safe_redirect_url(url: str, allowed_hosts: list[str] | None = None) -> dict:
        """Kiem tra URL chuyen huong chong lo hong Open Redirect."""
        p = urlparse(url.strip())
        if not p.scheme and not p.netloc and url.strip().startswith("/") and not url.strip().startswith("//"):
            return {"url": url, "is_safe": True, "reason": "Duong dan tuong doi noi bo hop le."}
        whitelist = {h.lower() for h in (allowed_hosts or [])}
        ok = p.scheme in {"http", "https"} and (p.hostname or "").lower() in whitelist
        return {"url": url, "is_safe": ok, "hostname": p.hostname or "", "reason": "Nam trong whitelist" if ok else "Khong nam trong whitelist host cho phep."}

    @mcp.tool()
    def sec_redact_pii_text(text: str) -> str:
        """Tu dong che (mask/redact) du lieu nhay cam PII (email, SDT, IPv4) trong van ban/log truoc khi chia se."""
        out = re.sub(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", "[REDACTED_EMAIL]", text)
        out = re.sub(r"\b(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{2,4}\)?[-.\s]?){2,3}\d{3,4}\b", "[REDACTED_PHONE]", out)
        out = re.sub(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", "[REDACTED_IP]", out)
        return out

    @mcp.tool()
    def sec_check_json_depth_and_size(file_path: str, max_allowed_depth: int = 20) -> dict:
        """Kiem tra do sau long nhau va kich thuoc JSON (phong chong DoS do payload long qua sau)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8") as f:
            data = json.load(f)

        def depth(obj, curr: int = 1) -> int:
            if isinstance(obj, dict) and obj:
                return max(depth(v, curr + 1) for v in obj.values())
            if isinstance(obj, list) and obj:
                return max(depth(v, curr + 1) for v in obj)
            return curr

        d = depth(data)
        return {"file": target, "size_bytes": os.path.getsize(target), "max_depth": d, "exceeds_limit": d > max_allowed_depth}

    @mcp.tool()
    def sec_audit_cookie_flags_in_code(directory: str = ".") -> list[dict]:
        """Quet ma nguon cuc bo tim cho goi set_cookie thieu httponly=True hoac secure=True."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"set_cookie\s*\(([^)]*)\)", re.I)
        findings = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith((".py", ".js", ".ts")):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            m = pat.search(line)
                            if m:
                                args_s = m.group(1).lower()
                                if "httponly" not in args_s or "secure" not in args_s:
                                    findings.append({"file": os.path.relpath(full, root), "line": lineno, "snippet": line.strip()[:140]})
                except OSError:
                    continue
        return findings[:40]

    @mcp.tool()
    def sec_generate_security_txt(contact_email: str, expires_iso: str = "2027-12-31T23:59:59.000Z") -> str:
        """Sinh noi dung file /.well-known/security.txt chuan RFC 9116."""
        return (
            f"Contact: mailto:{contact_email.strip()}\n"
            f"Expires: {expires_iso}\n"
            "Preferred-Languages: vi, en\n"
        )

    @mcp.tool()
    def sec_check_xml_xxe_patterns(directory: str = ".") -> list[dict]:
        """Quet tinh ma nguon Python phat hien parser XML de bi XXE (xml.etree, minidom) va goi y defusedxml."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"\b(?:xml\.etree\.ElementTree|xml\.dom\.minidom|xml\.sax)\b")
        findings = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith(".py"):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            if pat.search(line):
                                findings.append({"file": os.path.relpath(full, root), "line": lineno, "recommendation": "Nen dung defusedxml."})
                except OSError:
                    continue
        return findings[:40]

    @mcp.tool()
    def sec_check_yaml_safe_load(directory: str = ".") -> list[dict]:
        """Quet tinh ma nguon Python phat hien yaml.load() khong dung SafeLoader (rui ro deserialization)."""
        root = os.path.abspath(os.path.expanduser(directory))
        pat = re.compile(r"\byaml\.load\s*\(")
        findings = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith(".py"):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            if pat.search(line) and "SafeLoader" not in line:
                                findings.append({"file": os.path.relpath(full, root), "line": lineno, "recommendation": "Dung yaml.safe_load()."})
                except OSError:
                    continue
        return findings[:40]

    @mcp.tool()
    def sec_owasp_top10_checklist() -> list[dict]:
        """Tra ve danh muc kiem tra bao mat OWASP Top 10 kem huong dan phong thu chinh."""
        return [
            {"id": "A01", "name": "Broken Access Control", "defense": "Kiem tra phan quyen phia server tren moi endpoint, mac dinh tu choi (deny by default)."},
            {"id": "A02", "name": "Cryptographic Failures", "defense": "Dung TLS 1.2+/1.3, PBKDF2/Argon2 cho mat khau, khong luu secret trong code."},
            {"id": "A03", "name": "Injection", "defense": "Dung parameterized query / ORM, khong ghep chuoi truc tiep vao SQL hoac shell."},
            {"id": "A04", "name": "Insecure Design", "defense": "Ap dung threat modeling, rate limiting va nguyen tac toi thieu quyen."},
            {"id": "A05", "name": "Security Misconfiguration", "defense": "Tat DEBUG o production, bat day du OWASP headers, khoa cong khong can thiet."},
            {"id": "A06", "name": "Vulnerable Components", "defense": "Co dinh phien ban thu vien va cap nhat dinh ky cac ban va bao mat."},
            {"id": "A07", "name": "Auth Failures", "defense": "Bat MFA, cookie HttpOnly/Secure/SameSite, chong brute-force bang rate limit."},
            {"id": "A08", "name": "Software & Data Integrity", "defense": "Kiem tra checksum/SRI, khong deserialize du lieu khong tin cay (pickle/yaml.load)."},
            {"id": "A09", "name": "Logging & Monitoring Failures", "defense": "Ghi log su kien bao mat, che PII, thiet lap canh bao bat thuong."},
            {"id": "A10", "name": "SSRF", "defense": "Chan dải IP noi bo/metadata cloud va chi cho phep whitelist domain khi fetch URL."},
        ]
