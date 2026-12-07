import ipaddress
import os
import re
import socket
import ssl
import subprocess
from datetime import datetime, timezone
import psutil
import requests


def _nslookup(qtype: str, target: str) -> str:
    c = subprocess.run(
        ["nslookup", f"-type={qtype}", target],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=12,
    )
    return (c.stdout or c.stderr)[:3000]


def register_network_audit_tools(mcp):
    @mcp.tool()
    def sec_cidr_split_subnets(cidr: str, new_prefix: int, limit: int = 32) -> list[str]:
        """Chia mot mang CIDR thanh cac mang con nho hon theo new_prefix."""
        net = ipaddress.ip_network(cidr.strip(), strict=False)
        if new_prefix <= net.prefixlen or new_prefix > net.max_prefixlen:
            raise ValueError(f"new_prefix phai nam trong ({net.prefixlen}, {net.max_prefixlen}].")
        out = []
        for idx, sub in enumerate(net.subnets(new_prefix=new_prefix)):
            if idx >= max(1, min(limit, 128)):
                break
            out.append(str(sub))
        return out

    @mcp.tool()
    def sec_cidr_overlap_check(cidr_a: str, cidr_b: str) -> dict:
        """Kiem tra 2 dai mang CIDR co chong lan (overlaps) nhau khong."""
        a = ipaddress.ip_network(cidr_a.strip(), strict=False)
        b = ipaddress.ip_network(cidr_b.strip(), strict=False)
        return {"cidr_a": str(a), "cidr_b": str(b), "overlaps": a.overlaps(b)}

    @mcp.tool()
    def sec_summarize_ip_range(start_ip: str, end_ip: str) -> list[str]:
        """Chuyen doi dai start_ip -> end_ip thanh danh sach mang CIDR toi gon."""
        a = ipaddress.ip_address(start_ip.strip())
        b = ipaddress.ip_address(end_ip.strip())
        return [str(n) for n in ipaddress.summarize_address_range(a, b)]

    @mcp.tool()
    def sec_ip_to_binary_and_int(ip_address: str) -> dict:
        """Chuyen dia chi IPv4/IPv6 sang dang nhi phan, so nguyen va hex."""
        ip = ipaddress.ip_address(ip_address.strip())
        bits = 32 if ip.version == 4 else 128
        bin_str = format(int(ip), f"0{bits}b")
        grouped = ".".join(bin_str[i : i + 8] for i in range(0, 32, 8)) if ip.version == 4 else bin_str
        return {"ip": str(ip), "version": ip.version, "integer": int(ip), "hex": hex(int(ip)), "binary": grouped}

    @mcp.tool()
    def sec_mac_vendor_and_format(mac_address: str) -> dict:
        """Chuan hoa dia chi MAC va phan loai unicast/multicast, global/local."""
        cleaned = re.sub(r"[^0-9a-fA-F]", "", mac_address)
        if len(cleaned) != 12:
            raise ValueError("Dia chi MAC phai gom dung 12 ky tu hex.")
        first_byte = int(cleaned[:2], 16)
        colon = ":".join(cleaned[i : i + 2].upper() for i in range(0, 12, 2))
        dash = "-".join(cleaned[i : i + 2].upper() for i in range(0, 12, 2))
        return {
            "colon_format": colon,
            "dash_format": dash,
            "oui_prefix": colon[:8],
            "is_multicast": bool(first_byte & 1),
            "is_locally_administered": bool(first_byte & 2),
        }

    @mcp.tool()
    def sec_dns_lookup_record(domain: str, record_type: str = "A") -> dict:
        """Tra cuu ban ghi DNS (A, AAAA, CNAME, MX, NS, TXT, SOA) cua ten mien qua nslookup."""
        rt = record_type.strip().upper()
        if rt not in {"A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA"}:
            raise ValueError("record_type chi ho tro: A, AAAA, CNAME, MX, NS, TXT, SOA.")
        return {"domain": domain.strip(), "record_type": rt, "output": _nslookup(rt, domain.strip())}

    @mcp.tool()
    def sec_check_dkim_dns(domain: str, selector: str = "default") -> dict:
        """Kiem tra ban ghi DNS DKIM (selector._domainkey.domain) cho bao mat email."""
        target = f"{selector.strip()}._domainkey.{domain.strip()}"
        out = _nslookup("TXT", target)
        return {"target": target, "has_dkim": "v=dkim1" in out.lower(), "raw": out}

    @mcp.tool()
    def sec_check_caa_dns(domain: str) -> dict:
        """Kiem tra ban ghi DNS CAA (Certification Authority Authorization) cua ten mien."""
        out = _nslookup("CAA", domain.strip())
        return {"domain": domain.strip(), "raw": out}

    @mcp.tool()
    def sec_check_dnssec_hint(domain: str) -> dict:
        """Kiem tra ban ghi DNSKEY/DS co ban cua ten mien de danh gia trien khai DNSSEC."""
        out = _nslookup("DNSKEY", domain.strip())
        return {"domain": domain.strip(), "has_dnskey_hint": "dnskey" in out.lower(), "raw": out}

    @mcp.tool()
    def sec_check_hsts_header(url: str) -> dict:
        """Phan tich chi tiet cau hinh Strict-Transport-Security (max-age, includeSubDomains, preload)."""
        resp = requests.get(url, timeout=15)
        hsts = resp.headers.get("Strict-Transport-Security", "")
        low = hsts.lower()
        m = re.search(r"max-age=(\d+)", low)
        max_age = int(m.group(1)) if m else 0
        return {
            "url": resp.url,
            "present": bool(hsts),
            "header": hsts,
            "max_age_seconds": max_age,
            "include_subdomains": "includesubdomains" in low,
            "preload": "preload" in low,
            "strong": max_age >= 31536000 and "includesubdomains" in low,
        }

    @mcp.tool()
    def sec_check_cors_policy(url: str, origin: str = "https://example.com") -> dict:
        """Danh gia chinh sach CORS cua URL (canh bao wildcard '*' ket hop credentials=true)."""
        resp = requests.get(url, headers={"Origin": origin}, timeout=15)
        acao = resp.headers.get("Access-Control-Allow-Origin", "")
        acac = resp.headers.get("Access-Control-Allow-Credentials", "")
        warnings = []
        if acao == "*" and acac.lower() == "true":
            warnings.append("Cau hinh nguy hiem: Allow-Origin='*' ket hop Allow-Credentials='true'.")
        if acao == origin and acac.lower() == "true":
            warnings.append("Can ra soat: server phan chieu origin tuy y kem Allow-Credentials='true'.")
        return {"url": resp.url, "allow_origin": acao, "allow_credentials": acac, "warnings": warnings}

    @mcp.tool()
    def sec_check_x_powered_by_leak(url: str) -> dict:
        """Kiem tra ro ri thong tin phien ban may chu/framework qua HTTP headers (Server, X-Powered-By)."""
        resp = requests.get(url, timeout=15)
        leak_keys = ["Server", "X-Powered-By", "X-AspNet-Version", "X-AspNetMvc-Version", "X-Generator"]
        found = {k: resp.headers[k] for k in leak_keys if k in resp.headers}
        return {"url": resp.url, "disclosed_headers": found, "recommendation": "Nen an bot phien ban chi tiet cua Server/Framework."}

    @mcp.tool()
    def sec_check_clickjacking_defense(url: str) -> dict:
        """Danh gia kha nang chong Clickjacking qua X-Frame-Options va CSP frame-ancestors."""
        resp = requests.get(url, timeout=15)
        xfo = resp.headers.get("X-Frame-Options", "")
        csp = resp.headers.get("Content-Security-Policy", "")
        has_fa = "frame-ancestors" in csp.lower()
        return {
            "url": resp.url,
            "x_frame_options": xfo,
            "has_csp_frame_ancestors": has_fa,
            "protected": bool(xfo) or has_fa,
        }

    @mcp.tool()
    def sec_check_mixed_content_html(file_path: str) -> dict:
        """Quet file HTML cuc bo phat hien tai nguyen tai qua http:// khong ma hoa (Mixed Content)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            txt = f.read()
        refs = sorted(set(re.findall(r'(?:src|href)=["\'](http://[^"\']+)["\']', txt, re.I)))
        refs = [r for r in refs if not r.startswith(("http://localhost", "http://127.0.0.1"))]
        return {"file": target, "mixed_content_count": len(refs), "urls": refs[:50]}

    @mcp.tool()
    def sec_check_sri_in_html(file_path: str) -> dict:
        """Quet file HTML cuc bo kiem tra cac the <script>/<link> ben ngoai co thieu thuoc tinh integrity (SRI) khong."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            txt = f.read()
        missing = []
        for tag in re.findall(r"<(?:script|link)\b[^>]+(?:src|href)=[\"']https?://[^\"']+[\"'][^>]*>", txt, re.I):
            if "integrity=" not in tag.lower():
                missing.append(tag[:160])
        return {"file": target, "missing_sri_count": len(missing), "tags": missing[:40]}

    @mcp.tool()
    def sec_check_tls_cert_san(hostname: str, port: int = 443) -> dict:
        """Liet ke Subject Alternative Names (SANs), subject va issuer cua chung chi TLS."""
        ctx = ssl.create_default_context()
        with socket.create_connection((hostname.strip(), port), timeout=10) as sock:
            with ctx.wrap_socket(sock, server_hostname=hostname.strip()) as ssock:
                cert = ssock.getpeercert()
        sans = [v for _, v in cert.get("subjectAltName", [])]
        return {
            "hostname": hostname,
            "subject": dict(x[0] for x in cert.get("subject", [])),
            "issuer": dict(x[0] for x in cert.get("issuer", [])),
            "san_count": len(sans),
            "sans": sans[:50],
        }

    @mcp.tool()
    def sec_check_http_to_https_redirect(domain: str) -> dict:
        """Kiem tra http://domain co tu dong chuyen huong an toan sang https:// khong."""
        d = domain.strip().replace("https://", "").replace("http://", "").split("/")[0]
        resp = requests.get(f"http://{d}", allow_redirects=True, timeout=15)
        chain = [{"url": r.url, "status": r.status_code} for r in resp.history]
        chain.append({"url": resp.url, "status": resp.status_code})
        return {"domain": d, "redirects_to_https": resp.url.startswith("https://"), "chain": chain}

    @mcp.tool()
    def sec_check_cache_control_headers(url: str) -> dict:
        """Danh gia header Cache-Control / Pragma cho endpoint."""
        resp = requests.get(url, timeout=15)
        cc = resp.headers.get("Cache-Control", "")
        return {
            "url": resp.url,
            "cache_control": cc,
            "pragma": resp.headers.get("Pragma", ""),
            "has_no_store": "no-store" in cc.lower(),
            "has_private": "private" in cc.lower(),
        }

    @mcp.tool()
    def sec_check_referrer_policy(url: str) -> dict:
        """Danh gia muc do bao ve quyen rieng tu cua header Referrer-Policy."""
        resp = requests.get(url, timeout=15)
        val = resp.headers.get("Referrer-Policy", "")
        safe = val.lower() in {"no-referrer", "same-origin", "strict-origin", "strict-origin-when-cross-origin"}
        return {"url": resp.url, "referrer_policy": val or "(MISSING)", "recommended_safe": safe}

    @mcp.tool()
    def sec_check_permissions_policy(url: str) -> dict:
        """Phan tich header Permissions-Policy gioi han quyen trinh duyet (camera, mic, geolocation)."""
        resp = requests.get(url, timeout=15)
        val = resp.headers.get("Permissions-Policy", "")
        return {"url": resp.url, "present": bool(val), "permissions_policy": val or "(MISSING)"}

    @mcp.tool()
    def sec_parse_http_raw_headers(raw_headers: str) -> dict:
        """Phan tich khoi HTTP headers dang raw text thanh JSON co cau truc."""
        parsed = {}
        for line in raw_headers.splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                parsed[k.strip()] = v.strip()
        return parsed

    @mcp.tool()
    def sec_validate_ipv4_ipv6(ip_text: str) -> dict:
        """Kiem tra tinh hop le va chuan hoa dang rut gon/day du cua dia chi IPv4/IPv6."""
        try:
            ip = ipaddress.ip_address(ip_text.strip())
            return {"valid": True, "version": ip.version, "compressed": ip.compressed, "exploded": ip.exploded}
        except ValueError as exc:
            return {"valid": False, "error": str(exc)}

    @mcp.tool()
    def sec_check_local_port_owner(port: int) -> list[dict]:
        """Kiem tra mot cong cuc bo tren Windows dang thuoc tien trinh (PID, ten, duong dan) nao."""
        owners = []
        for c in psutil.net_connections(kind="tcp"):
            if c.laddr and c.laddr.port == port and c.status == psutil.CONN_LISTEN:
                name, exe = "", ""
                if c.pid:
                    try:
                        p = psutil.Process(c.pid)
                        name = p.name()
                        exe = p.exe()
                    except (psutil.NoSuchProcess, psutil.AccessDenied):
                        pass
                owners.append({"ip": c.laddr.ip, "port": port, "pid": c.pid, "process": name, "exe": exe})
        return owners

    @mcp.tool()
    def sec_check_hosts_file() -> dict:
        """Doc file hosts cua Windows (C:\\Windows\\System32\\drivers\\etc\\hosts) xem cac anh xa ten mien tuy chinh."""
        hosts_path = r"C:\Windows\System32\drivers\etc\hosts"
        entries = []
        with open(hosts_path, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                s = line.strip()
                if s and not s.startswith("#"):
                    entries.append(s)
        return {"path": hosts_path, "custom_entry_count": len(entries), "entries": entries[:100]}

    @mcp.tool()
    def sec_compare_tls_endpoints(host_a: str, host_b: str, port: int = 443) -> dict:
        """So sanh phien ban TLS va ngay het han chung chi giua 2 hostname."""
        def inspect_one(h: str) -> dict:
            ctx = ssl.create_default_context()
            with socket.create_connection((h.strip(), port), timeout=10) as sock:
                with ctx.wrap_socket(sock, server_hostname=h.strip()) as ssock:
                    cert = ssock.getpeercert()
                    not_after = cert.get("notAfter", "")
                    days = None
                    if not_after:
                        exp = datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
                        days = (exp - datetime.now(timezone.utc)).days
                    return {"tls_version": ssock.version(), "cipher": ssock.cipher()[0], "days_remaining": days}

        return {"host_a": {host_a: inspect_one(host_a)}, "host_b": {host_b: inspect_one(host_b)}}
