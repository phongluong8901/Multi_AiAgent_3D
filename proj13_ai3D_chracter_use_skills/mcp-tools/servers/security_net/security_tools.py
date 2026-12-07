import base64
import hashlib
import ipaddress
import json
import math
import os
import re
import socket
import ssl
import subprocess
import time
from datetime import datetime, timezone
from urllib.parse import urljoin
import psutil
import requests

SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__", ".next", "dist", "build"}


def register_security_tools(mcp):
    @mcp.tool()
    def sec_cidr_subnet_calc(cidr: str) -> dict:
        """Tinh toan thong so mang con IPv4/IPv6 CIDR (network, broadcast, netmask, so luong host kha dung)."""
        net = ipaddress.ip_network(cidr.strip(), strict=False)
        hosts = list(net.hosts()) if net.num_addresses <= 65536 else []
        return {
            "cidr": str(net),
            "version": net.version,
            "network_address": str(net.network_address),
            "broadcast_address": str(net.broadcast_address) if net.version == 4 else "",
            "netmask": str(net.netmask),
            "prefix_length": net.prefixlen,
            "total_addresses": net.num_addresses,
            "usable_hosts": max(0, net.num_addresses - 2) if net.version == 4 and net.prefixlen < 31 else net.num_addresses,
            "first_usable": str(hosts[0]) if hosts else str(net.network_address + 1) if net.num_addresses > 2 else str(net.network_address),
            "last_usable": str(hosts[-1]) if hosts else str(net.broadcast_address - 1) if net.version == 4 and net.num_addresses > 2 else str(net.broadcast_address),
        }

    @mcp.tool()
    def sec_ip_classify(ip_address: str, check_cidr: str = "") -> dict:
        """Phan loai dia chi IP (private, global, loopback, link-local, multicast, reserved) va kiem tra thuoc subnet."""
        ip = ipaddress.ip_address(ip_address.strip())
        res = {
            "ip": str(ip),
            "version": ip.version,
            "is_private": ip.is_private,
            "is_global": ip.is_global,
            "is_loopback": ip.is_loopback,
            "is_link_local": ip.is_link_local,
            "is_multicast": ip.is_multicast,
            "is_reserved": ip.is_reserved,
        }
        if check_cidr.strip():
            net = ipaddress.ip_network(check_cidr.strip(), strict=False)
            res["in_subnet"] = ip in net
            res["checked_cidr"] = str(net)
        return res

    @mcp.tool()
    def sec_reverse_dns(ip_address: str) -> dict:
        """Tra cuu Reverse DNS (PTR / hostname) cho mot dia chi IP."""
        ip = ip_address.strip()
        try:
            host, aliases, addrs = socket.gethostbyaddr(ip)
            return {"ip": ip, "hostname": host, "aliases": aliases, "addresses": addrs}
        except socket.herror as exc:
            return {"ip": ip, "hostname": "", "error": str(exc)}

    @mcp.tool()
    def sec_check_email_auth_dns(domain: str) -> dict:
        """Kiem tra ban ghi DNS bao mat email (SPF, DMARC, MX) cua ten mien de danh gia chong gia mao email."""
        d = domain.strip().lower()

        def nslookup(qtype: str, target: str) -> str:
            c = subprocess.run(
                ["nslookup", f"-type={qtype}", target],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=12,
            )
            return (c.stdout or "")[:3000]

        txt_out = nslookup("TXT", d)
        dmarc_out = nslookup("TXT", f"_dmarc.{d}")
        mx_out = nslookup("MX", d)
        return {
            "domain": d,
            "has_spf": "v=spf1" in txt_out.lower(),
            "has_dmarc": "v=dmarc1" in dmarc_out.lower(),
            "spf_txt_raw": txt_out,
            "dmarc_txt_raw": dmarc_out,
            "mx_raw": mx_out,
        }

    @mcp.tool()
    def sec_rdap_domain_info(domain: str) -> dict:
        """Tra cuu thong tin dang ky ten mien cong khai qua chuan RDAP (nha dang ky, ngay tao/het han, trang thai)."""
        d = domain.strip().lower()
        resp = requests.get(f"https://rdap.org/domain/{d}", timeout=15)
        if not resp.ok:
            return {"domain": d, "status_code": resp.status_code, "error": resp.text[:300]}
        data = resp.json()
        events = {e.get("eventAction", ""): e.get("eventDate", "") for e in data.get("events", [])}
        nameservers = [ns.get("ldhName", "") for ns in data.get("nameservers", [])]
        return {
            "domain": data.get("ldhName", d),
            "status": data.get("status", []),
            "events": events,
            "nameservers": nameservers,
        }

    @mcp.tool()
    def sec_audit_tls_config(hostname: str, port: int = 443) -> dict:
        """Danh gia cau hinh TLS/SSL cua may chu (phien ban TLS, cipher suite, ngay het han chung chi)."""
        ctx = ssl.create_default_context()
        with socket.create_connection((hostname.strip(), port), timeout=10) as sock:
            with ctx.wrap_socket(sock, server_hostname=hostname.strip()) as ssock:
                cert = ssock.getpeercert()
                tls_ver = ssock.version()
                cipher = ssock.cipher()
        not_after = cert.get("notAfter", "")
        days_left = None
        if not_after:
            exp = datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
            days_left = (exp - datetime.now(timezone.utc)).days
        warnings = []
        if tls_ver in {"TLSv1", "TLSv1.1"}:
            warnings.append(f"Phien ban {tls_ver} da loi thoi, nen nang len TLSv1.2/TLSv1.3.")
        if days_left is not None and days_left < 30:
            warnings.append(f"Chung chi sap het han ({days_left} ngay).")
        return {
            "hostname": hostname,
            "tls_version": tls_ver,
            "cipher": cipher[0] if cipher else "",
            "cipher_bits": cipher[2] if cipher else 0,
            "not_after": not_after,
            "days_remaining": days_left,
            "warnings": warnings,
        }

    @mcp.tool()
    def sec_audit_security_headers(url: str) -> dict:
        """Cham diem bao mat HTTP Response Headers theo khuyen nghi OWASP kem goi y khac phuc."""
        resp = requests.get(url, timeout=15)
        checks = {
            "Strict-Transport-Security": "Bat HSTS de ep ket noi HTTPS.",
            "Content-Security-Policy": "Thiet lap CSP de giam thieu nguy co XSS.",
            "X-Frame-Options": "Them DENY hoac SAMEORIGIN de chong Clickjacking.",
            "X-Content-Type-Options": "Dat 'nosniff' de chong MIME sniffing.",
            "Referrer-Policy": "Dat 'strict-origin-when-cross-origin' de bao ve URL nguon.",
            "Permissions-Policy": "Gioi han quyen camera/mic/geolocation cua trinh duyet.",
        }
        present = {}
        missing = []
        for header, advice in checks.items():
            val = resp.headers.get(header)
            if val:
                present[header] = val
            else:
                missing.append({"header": header, "recommendation": advice})
        score = round(len(present) * 100 / len(checks))
        return {
            "url": resp.url,
            "status_code": resp.status_code,
            "score_percent": score,
            "present_headers": present,
            "missing_headers": missing,
        }

    @mcp.tool()
    def sec_analyze_csp_header(csp_value: str) -> dict:
        """Phan tich chuoi Content-Security-Policy phat hien cac chi thi yeu (unsafe-inline, unsafe-eval, wildcard *)."""
        directives = {}
        warnings = []
        for part in csp_value.split(";"):
            s = part.strip()
            if not s:
                continue
            tokens = s.split()
            name, values = tokens[0].lower(), tokens[1:]
            directives[name] = values
            if "'unsafe-inline'" in values:
                warnings.append(f"'{name}' chua 'unsafe-inline' (tang nguy co XSS).")
            if "'unsafe-eval'" in values:
                warnings.append(f"'{name}' chua 'unsafe-eval' (cho phep eval script).")
            if "*" in values:
                warnings.append(f"'{name}' cho phep wildcard '*' qua rong.")
            if any(v.startswith("http:") for v in values):
                warnings.append(f"'{name}' cho phep nguon HTTP khong ma hoa.")
        if "default-src" not in directives:
            warnings.append("Thieu chi thi du phong 'default-src'.")
        return {"directives": directives, "warning_count": len(warnings), "warnings": warnings}

    @mcp.tool()
    def sec_audit_cookies_security(url: str) -> dict:
        """Kiem tra cac co bao mat (HttpOnly, Secure, SameSite) cua Set-Cookie tu mot URL."""
        resp = requests.get(url, timeout=15)
        raw_cookies = resp.raw.headers.getlist("Set-Cookie") if hasattr(resp.raw, "headers") else []
        if not raw_cookies and "Set-Cookie" in resp.headers:
            raw_cookies = [resp.headers["Set-Cookie"]]
        findings = []
        for raw in raw_cookies:
            low = raw.lower()
            name = raw.split("=", 1)[0].strip()
            issues = []
            if "httponly" not in low:
                issues.append("Thieu HttpOnly")
            if "secure" not in low:
                issues.append("Thieu Secure")
            if "samesite" not in low:
                issues.append("Thieu SameSite")
            findings.append({"cookie_name": name, "issues": issues})
        return {"url": resp.url, "cookie_count": len(findings), "cookies": findings}

    @mcp.tool()
    def sec_check_security_txt(base_url: str) -> dict:
        """Kiem tra file /.well-known/security.txt (chuan RFC 9116 ve chinh sach bao cao lo hong)."""
        base = base_url.rstrip("/") + "/"
        url = urljoin(base, ".well-known/security.txt")
        resp = requests.get(url, timeout=12)
        return {
            "url": url,
            "found": resp.status_code == 200,
            "status_code": resp.status_code,
            "content_preview": resp.text[:2000] if resp.status_code == 200 else "",
        }

    @mcp.tool()
    def sec_check_http_methods(url: str) -> dict:
        """Kiem tra header Allow qua request OPTIONS de xem cac HTTP method duoc may chu cho phep."""
        resp = requests.options(url, timeout=12)
        allow = resp.headers.get("Allow") or resp.headers.get("Access-Control-Allow-Methods") or ""
        methods = [m.strip().upper() for m in allow.split(",") if m.strip()]
        risky = [m for m in methods if m in {"TRACE", "TRACK", "DELETE", "PUT"}]
        return {"url": resp.url, "status_code": resp.status_code, "allowed_methods": methods, "review_recommended": risky}

    @mcp.tool()
    def sec_generate_sri_hash(file_path: str, algorithm: str = "sha384") -> dict:
        """Sinh ma Subresource Integrity (integrity='sha384-...') cho file JS/CSS cuc bo de chong gia mao script."""
        algo = algorithm.strip().lower()
        if algo not in {"sha256", "sha384", "sha512"}:
            raise ValueError("SRI chi ho tro: sha256, sha384, sha512.")
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "rb") as f:
            digest = hashlib.new(algo, f.read()).digest()
        integrity = f"{algo}-{base64.b64encode(digest).decode('ascii')}"
        return {"file": target, "integrity": integrity, "html_attr": f'integrity="{integrity}" crossorigin="anonymous"'}

    @mcp.tool()
    def sec_analyze_password_strength(password: str) -> dict:
        """Danh gia do manh mat khau ngoai tuyen (entropy bits, do dai, khuyen nghi NIST/OWASP)."""
        length = len(password)
        charset = 0
        has_lower = any(c.islower() for c in password)
        has_upper = any(c.isupper() for c in password)
        has_digit = any(c.isdigit() for c in password)
        has_symbol = any(not c.isalnum() for c in password)
        if has_lower:
            charset += 26
        if has_upper:
            charset += 26
        if has_digit:
            charset += 10
        if has_symbol:
            charset += 32
        entropy = round(length * math.log2(charset), 2) if length > 0 and charset > 0 else 0.0
        tips = []
        if length < 12:
            tips.append("Nen dai toi thieu 12-16 ky tu theo khuyen nghi NIST/OWASP.")
        if not (has_lower and has_upper):
            tips.append("Nen ket hop ca chu hoa va chu thuong.")
        if not has_digit:
            tips.append("Nen bo sung chu so.")
        if not has_symbol:
            tips.append("Nen bo sung ky tu dac biet.")
        level = "strong" if entropy >= 70 and length >= 12 else ("medium" if entropy >= 45 else "weak")
        return {"length": length, "entropy_bits": entropy, "strength": level, "recommendations": tips}

    @mcp.tool()
    def sec_audit_jwt_security(token: str) -> dict:
        """Kiem tra cau truc va canh bao rui ro bao mat pho bien tren mot chuoi JWT (doc thu dong, khong tan cong)."""
        parts = token.strip().split(".")
        if len(parts) != 3:
            return {"valid_format": False, "warnings": ["JWT khong dung 3 phan (header.payload.signature)."]}

        def dec(seg: str) -> dict:
            return json.loads(base64.urlsafe_b64decode(seg + "=" * (-len(seg) % 4)).decode("utf-8"))

        header = dec(parts[0])
        payload = dec(parts[1])
        warnings = []
        alg = str(header.get("alg", "")).lower()
        if alg == "none" or not alg:
            warnings.append("Nguy hiem: thuat toan 'alg' la 'none' hoac rong.")
        if "exp" not in payload:
            warnings.append("Thieu claim 'exp' (token khong co han su dung).")
        elif isinstance(payload["exp"], (int, float)) and time.time() > payload["exp"]:
            warnings.append("Token da het han (exp < hien tai).")
        if any(k.lower() in {"password", "secret", "ssn", "credit_card"} for k in payload.keys()):
            warnings.append("Payload chua truong co ten nhay cam (JWT payload chi ma hoa Base64, khong duoc ma hoa bi mat).")
        return {"valid_format": True, "header": header, "payload_keys": list(payload.keys()), "warnings": warnings}

    @mcp.tool()
    def sec_scan_local_secrets(directory: str = ".", max_findings: int = 50) -> dict:
        """Quet ma nguon cuc bo phat hien nguy co lo API key/token/private key truoc khi commit Git (tu che gia tri)."""
        root = os.path.abspath(os.path.expanduser(directory))
        patterns = [
            ("Google API Key", re.compile(r"AIza[0-9A-Za-z\-_]{35}")),
            ("Private Key Header", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
            ("AWS Access Key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
            ("GitHub Token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,}\b")),
            ("Generic Secret Assignment", re.compile(r"(?i)(?:api_key|secret_key|password|token)\s*=\s*['\"][^'\"]{12,}['\"]")),
        ]
        findings = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if name in {".env", "credentials.json", "token.json"} or name.endswith((".png", ".jpg", ".pdf", ".xlsx", ".zip", ".session")):
                    continue
                full = os.path.join(curr, name)
                try:
                    if os.path.getsize(full) > 1_000_000:
                        continue
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            for label, pat in patterns:
                                if pat.search(line):
                                    findings.append({
                                        "file": os.path.relpath(full, root),
                                        "line": lineno,
                                        "type": label,
                                    })
                                    if len(findings) >= max_findings:
                                        return {"directory": root, "finding_count": len(findings), "findings": findings}
                except OSError:
                    continue
        return {"directory": root, "finding_count": len(findings), "findings": findings}

    @mcp.tool()
    def sec_static_code_audit(directory: str = ".", max_findings: int = 50) -> dict:
        """Phan tich tinh (SAST co ban) ma nguon cuc bo phat hien mau code rui ro OWASP (eval, shell=True, verify=False, innerHTML...)."""
        root = os.path.abspath(os.path.expanduser(directory))
        rules = [
            ("Python eval/exec", re.compile(r"\b(?:eval|exec)\s*\("), (".py",)),
            ("Unsafe pickle.loads", re.compile(r"\bpickle\.loads?\s*\("), (".py",)),
            ("Subprocess shell=True", re.compile(r"shell\s*=\s*True"), (".py",)),
            ("TLS verify=False", re.compile(r"verify\s*=\s*False"), (".py",)),
            ("DOM innerHTML assignment", re.compile(r"\.innerHTML\s*="), (".js", ".ts", ".jsx", ".tsx", ".html")),
            ("React dangerouslySetInnerHTML", re.compile(r"dangerouslySetInnerHTML"), (".js", ".ts", ".jsx", ".tsx")),
        ]
        findings = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                ext = os.path.splitext(name)[1].lower()
                full = os.path.join(curr, name)
                try:
                    if os.path.getsize(full) > 1_000_000:
                        continue
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            for rule_name, pat, exts in rules:
                                if ext in exts and pat.search(line):
                                    findings.append({
                                        "file": os.path.relpath(full, root),
                                        "line": lineno,
                                        "rule": rule_name,
                                        "snippet": line.strip()[:140],
                                    })
                                    if len(findings) >= max_findings:
                                        return {"directory": root, "finding_count": len(findings), "findings": findings}
                except OSError:
                    continue
        return {"directory": root, "finding_count": len(findings), "findings": findings}

    @mcp.tool()
    def sec_audit_env_permissions(project_dir: str = ".") -> dict:
        """Kiem tra an toan cau hinh .gitignore cho cac file nhay cam (.env, credentials.json, token.json, *.key, *.session)."""
        root = os.path.abspath(os.path.expanduser(project_dir))
        gi_path = os.path.join(root, ".gitignore")
        gi_lines = set()
        if os.path.isfile(gi_path):
            with open(gi_path, "r", encoding="utf-8", errors="ignore") as f:
                gi_lines = {ln.strip() for ln in f if ln.strip() and not ln.strip().startswith("#")}
        recommended = [".env", "credentials.json", "token.json", "*.session", "*.key", "*.pem"]
        covered = [r for r in recommended if r in gi_lines]
        missing = [r for r in recommended if r not in gi_lines]
        return {"gitignore_exists": os.path.isfile(gi_path), "covered": covered, "missing_recommended": missing}

    @mcp.tool()
    def sec_audit_requirements_pinning(requirements_path: str = "requirements.txt") -> dict:
        """Kiem tra file requirements.txt phat hien package chua co dinh phien ban chinh xac (==)."""
        target = os.path.abspath(os.path.expanduser(requirements_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay: {target}")
        pinned, unpinned = [], []
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                s = line.strip()
                if not s or s.startswith("#"):
                    continue
                if "==" in s:
                    pinned.append(s)
                else:
                    unpinned.append(s)
        return {"file": target, "pinned_count": len(pinned), "unpinned_count": len(unpinned), "unpinned_packages": unpinned}

    @mcp.tool()
    def sec_inspect_local_pem_cert(cert_path: str) -> dict:
        """Doc thong tin chung chi .pem/.crt cuc bo (fingerprint SHA-256, kich thuoc, so luong block chung chi)."""
        target = os.path.abspath(os.path.expanduser(cert_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file chung chi: {target}")
        with open(target, "rb") as f:
            raw = f.read()
        text = raw.decode("utf-8", errors="ignore")
        cert_blocks = re.findall(r"-----BEGIN CERTIFICATE-----(.*?)-----END CERTIFICATE-----", text, re.DOTALL)
        fingerprints = []
        for blk in cert_blocks:
            der = base64.b64decode("".join(blk.split()))
            fingerprints.append(hashlib.sha256(der).hexdigest())
        return {
            "path": target,
            "certificate_count": len(cert_blocks),
            "sha256_fingerprints": fingerprints,
            "size_bytes": len(raw),
        }

    @mcp.tool()
    def sec_local_windows_security_posture() -> dict:
        """Danh gia nhanh tu the bao mat cuc bo tren Windows (Firewall, Defender Realtime, cong lang nghe 0.0.0.0)."""
        ps = (
            "$fw = @(Get-NetFirewallProfile -ErrorAction SilentlyContinue | Select-Object Name, Enabled); "
            "$def = Get-MpComputerStatus -ErrorAction SilentlyContinue | Select-Object RealTimeProtectionEnabled, AntivirusEnabled; "
            "@{firewall=$fw; defender=$def} | ConvertTo-Json -Compress"
        )
        c = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
        )
        info = json.loads(c.stdout.strip() or "{}") if c.stdout.strip() else {}
        exposed_ports = sorted({
            conn.laddr.port
            for conn in psutil.net_connections(kind="tcp")
            if conn.status == psutil.CONN_LISTEN and conn.laddr and conn.laddr.ip in {"0.0.0.0", "::"}
        })
        info["listening_on_all_interfaces_ports"] = exposed_ports[:40]
        return info
