import base64
import json
import os
import re
import secrets
import shlex
import socket
import ssl
import subprocess
import uuid
from datetime import datetime, timezone
from urllib.parse import quote, unquote, urljoin
import requests
from code_tools import SKIP_DIRS


def register_dev_utils_tools(mcp):
    @mcp.tool()
    def web_read_file_lines(file_path: str, start_line: int = 1, end_line: int = 120) -> str:
        """Doc chinh xac mot khoang dong kem so dong cua file ma nguon (tien review/debug code)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        s = max(1, start_line)
        e = max(s, min(end_line, s + 400))
        out = []
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            for idx, line in enumerate(f, start=1):
                if idx < s:
                    continue
                if idx > e:
                    break
                out.append(f"{idx}: {line.rstrip()}")
        return "\n".join(out)

    @mcp.tool()
    def web_count_code_lines(directory: str = ".") -> dict:
        """Thong ke so file va so dong code (LOC) theo tung loai file (.ts, .tsx, .js, .css, .html, .py...) trong du an."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        code_exts = {
            ".py", ".js", ".jsx", ".ts", ".tsx", ".html", ".css", ".scss",
            ".json", ".md", ".sql", ".yaml", ".yml", ".go", ".rs", ".java",
        }
        stats: dict[str, dict[str, int]] = {}
        total_files = 0
        total_lines = 0
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                ext = os.path.splitext(name)[1].lower()
                if ext not in code_exts:
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        line_count = sum(1 for _ in f)
                    entry = stats.setdefault(ext, {"files": 0, "lines": 0})
                    entry["files"] += 1
                    entry["lines"] += line_count
                    total_files += 1
                    total_lines += line_count
                except OSError:
                    continue
        return {
            "directory": root,
            "total_files": total_files,
            "total_lines": total_lines,
            "by_extension": dict(sorted(stats.items(), key=lambda kv: kv[1]["lines"], reverse=True)),
        }

    @mcp.tool()
    def web_find_todos(directory: str = ".", max_results: int = 50) -> list[dict]:
        """Quet tim toan bo comment TODO, FIXME, HACK, BUG trong ma nguon du an."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        pattern = re.compile(r"\b(TODO|FIXME|HACK|BUG)\b[:\s-]*(.*)", re.IGNORECASE)
        matches = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                full = os.path.join(curr, name)
                try:
                    if os.path.getsize(full) > 1_000_000:
                        continue
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            m = pattern.search(line)
                            if m:
                                matches.append({
                                    "file": os.path.relpath(full, root),
                                    "line": lineno,
                                    "tag": m.group(1).upper(),
                                    "text": line.strip()[:200],
                                })
                                if len(matches) >= max_results:
                                    return matches
                except OSError:
                    continue
        return matches

    @mcp.tool()
    def web_validate_json_file(file_path: str) -> dict:
        """Kiem tra cu phap file JSON (bao chinh xac dong/cot loi neu sai) va thong ke cau truc."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        with open(target, "r", encoding="utf-8") as f:
            raw = f.read()
        try:
            data = json.loads(raw)
        except json.JSONDecodeError as exc:
            return {
                "valid": False,
                "error": exc.msg,
                "line": exc.lineno,
                "column": exc.colno,
            }
        summary: dict = {"valid": True, "root_type": type(data).__name__}
        if isinstance(data, dict):
            summary["top_keys"] = list(data.keys())[:50]
        elif isinstance(data, list):
            summary["item_count"] = len(data)
        return summary

    @mcp.tool()
    def web_format_json_file(file_path: str, indent: int = 2) -> str:
        """Format dep (prettify) mot file JSON theo so khoang trang indent."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        with open(target, "r", encoding="utf-8") as f:
            data = json.load(f)
        with open(target, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=indent)
            f.write("\n")
        return f"Da format file JSON thanh cong: {target}"

    @mcp.tool()
    def web_parse_env_keys(project_dir: str = ".") -> dict:
        """So sanh ten bien trong .env va .env.example (khong lo gia tri) de phat hien bien bi thieu."""
        root = os.path.abspath(os.path.expanduser(project_dir))

        def read_keys(filename: str) -> set[str]:
            p = os.path.join(root, filename)
            if not os.path.isfile(p):
                return set()
            keys = set()
            with open(p, "r", encoding="utf-8", errors="ignore") as f:
                for line in f:
                    s = line.strip()
                    if not s or s.startswith("#") or "=" not in s:
                        continue
                    keys.add(s.split("=", 1)[0].strip())
            return keys

        env_keys = read_keys(".env")
        example_keys = read_keys(".env.example")
        return {
            "env_keys": sorted(env_keys),
            "example_keys": sorted(example_keys),
            "missing_in_env": sorted(example_keys - env_keys),
            "extra_in_env": sorted(env_keys - example_keys),
        }

    @mcp.tool()
    def web_check_seo_meta(url: str) -> dict:
        """Phan tich nhanh SEO & Meta tags cua trang web (title, description, og tags, H1, anh thieu alt)."""
        resp = requests.get(url, headers={"User-Agent": "Mozilla/5.0 (compatible; MCP-SEO/1.0)"}, timeout=20)
        resp.raise_for_status()
        html = resp.text

        def find_one(pat: str) -> str:
            m = re.search(pat, html, re.IGNORECASE | re.DOTALL)
            return re.sub(r"\s+", " ", m.group(1)).strip() if m else ""

        title = find_one(r"<title[^>]*>(.*?)</title>")
        description = find_one(r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']*)["\']')
        og_title = find_one(r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']*)["\']')
        og_image = find_one(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']*)["\']')
        canonical = find_one(r'<link[^>]+rel=["\']canonical["\'][^>]+href=["\']([^"\']*)["\']')
        h1_count = len(re.findall(r"<h1\b", html, re.IGNORECASE))
        imgs = re.findall(r"<img\b[^>]*>", html, re.IGNORECASE)
        imgs_missing_alt = sum(1 for tag in imgs if not re.search(r'\balt=["\'][^"\']+["\']', tag, re.IGNORECASE))
        return {
            "url": resp.url,
            "status_code": resp.status_code,
            "title": title,
            "title_length": len(title),
            "description": description,
            "description_length": len(description),
            "og_title": og_title,
            "og_image": og_image,
            "canonical": canonical,
            "h1_count": h1_count,
            "total_images": len(imgs),
            "images_missing_alt": imgs_missing_alt,
        }

    @mcp.tool()
    def web_check_ssl_cert(hostname: str, port: int = 443) -> dict:
        """Kiem tra chung chi SSL/TLS cua ten mien (ngay het han, so ngay con lai, nha cap phat)."""
        ctx = ssl.create_default_context()
        with socket.create_connection((hostname, port), timeout=10) as sock:
            with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                cert = ssock.getpeercert()
        not_after_str = cert.get("notAfter", "")
        days_left = None
        if not_after_str:
            exp = datetime.strptime(not_after_str, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
            days_left = (exp - datetime.now(timezone.utc)).days
        issuer = dict(x[0] for x in cert.get("issuer", []))
        subject = dict(x[0] for x in cert.get("subject", []))
        return {
            "hostname": hostname,
            "common_name": subject.get("commonName", ""),
            "issuer": issuer.get("organizationName") or issuer.get("commonName", ""),
            "not_before": cert.get("notBefore", ""),
            "not_after": not_after_str,
            "days_remaining": days_left,
        }

    @mcp.tool()
    def web_dns_lookup(hostname: str) -> dict:
        """Tra cuu dia chi IPv4/IPv6 (DNS lookup) cua mot ten mien."""
        infos = socket.getaddrinfo(hostname, None)
        ipv4 = sorted({i[4][0] for i in infos if i[0] == socket.AF_INET})
        ipv6 = sorted({i[4][0] for i in infos if i[0] == socket.AF_INET6})
        return {"hostname": hostname, "ipv4": ipv4, "ipv6": ipv6}

    @mcp.tool()
    def web_encode_decode(action: str, text: str) -> str:
        """Ma hoa/giai ma nhanh khi debug web: base64_encode, base64_decode, url_encode, url_decode, jwt_decode."""
        act = action.strip().lower()
        if act == "base64_encode":
            return base64.b64encode(text.encode("utf-8")).decode("utf-8")
        if act == "base64_decode":
            padded = text + "=" * (-len(text) % 4)
            return base64.b64decode(padded.encode("utf-8")).decode("utf-8", errors="replace")
        if act == "url_encode":
            return quote(text, safe="")
        if act == "url_decode":
            return unquote(text)
        if act == "jwt_decode":
            parts = text.strip().split(".")
            if len(parts) < 2:
                raise ValueError("Chuoi JWT khong hop le.")
            decoded = []
            for p in parts[:2]:
                padded = p + "=" * (-len(p) % 4)
                decoded.append(json.loads(base64.urlsafe_b64decode(padded).decode("utf-8")))
            return json.dumps({"header": decoded[0], "payload": decoded[1]}, ensure_ascii=False, indent=2)
        raise ValueError("action chi chap nhan: base64_encode, base64_decode, url_encode, url_decode, jwt_decode.")

    @mcp.tool()
    def web_generate_uuid_and_secret(kind: str = "uuid4", length: int = 32) -> str:
        """Sinh nhanh uuid4, hex token, hoac urlsafe secret key cho .env va test API."""
        k = kind.strip().lower()
        n = max(8, min(length, 128))
        if k == "uuid4":
            return str(uuid.uuid4())
        if k == "hex":
            return secrets.token_hex(n // 2)
        if k == "urlsafe":
            return secrets.token_urlsafe(n)
        raise ValueError("kind chi chap nhan: 'uuid4', 'hex', hoac 'urlsafe'.")

    @mcp.tool()
    def web_check_http_headers(url: str) -> dict:
        """Kiem tra HTTP response headers va cac security headers quan trong (HSTS, CSP, X-Frame-Options, CORS)."""
        resp = requests.get(url, timeout=15)
        security_keys = [
            "Strict-Transport-Security",
            "Content-Security-Policy",
            "X-Frame-Options",
            "X-Content-Type-Options",
            "Referrer-Policy",
            "Permissions-Policy",
            "Access-Control-Allow-Origin",
        ]
        security = {k: resp.headers.get(k, "(MISSING)") for k in security_keys}
        return {
            "url": resp.url,
            "status_code": resp.status_code,
            "server": resp.headers.get("Server", ""),
            "security_headers": security,
        }

    @mcp.tool()
    def web_run_python_script(project_dir: str = ".", args: str = "--version", timeout_seconds: int = 60) -> dict:
        """Chay lenh Python (VD: '-m pytest', '-m py_compile app.py') trong thu muc du an (tu dung .venv neu co)."""
        cwd = os.path.abspath(os.path.expanduser(project_dir))
        if not os.path.isdir(cwd):
            raise FileNotFoundError(f"Khong tim thay thu muc: {cwd}")
        venv_py = os.path.join(cwd, ".venv", "Scripts", "python.exe")
        py_bin = venv_py if os.path.isfile(venv_py) else "python"
        cmd = [py_bin, *shlex.split(args)]
        completed = subprocess.run(
            cmd,
            cwd=cwd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=max(5, min(timeout_seconds, 300)),
        )
        return {
            "command": " ".join(cmd),
            "exit_code": completed.returncode,
            "stdout": completed.stdout[-10000:],
            "stderr": completed.stderr[-4000:],
        }

    @mcp.tool()
    def web_check_broken_links(url: str, max_links: int = 25) -> dict:
        """Quet cac duong link <a href> tren mot trang web va kiem tra ma HTTP status de phat hien link chet (404/500)."""
        resp = requests.get(url, headers={"User-Agent": "Mozilla/5.0 (compatible; MCP-LinkCheck/1.0)"}, timeout=20)
        resp.raise_for_status()
        hrefs = re.findall(r'<a\b[^>]+href=["\']([^"\']+)["\']', resp.text, re.IGNORECASE)
        targets = []
        seen = set()
        for h in hrefs:
            if h.startswith(("#", "mailto:", "tel:", "javascript:")):
                continue
            full = urljoin(resp.url, h)
            if full.startswith(("http://", "https://")) and full not in seen:
                seen.add(full)
                targets.append(full)
            if len(targets) >= max(1, min(max_links, 50)):
                break

        checked = []
        broken = []
        for link in targets:
            try:
                r = requests.head(link, allow_redirects=True, timeout=8)
                status = r.status_code
                if status == 405:
                    r = requests.get(link, allow_redirects=True, timeout=8)
                    status = r.status_code
                item = {"url": link, "status": status}
            except Exception as exc:
                item = {"url": link, "status": 0, "error": str(exc)[:120]}
            checked.append(item)
            if item["status"] == 0 or item["status"] >= 400:
                broken.append(item)

        return {
            "page_url": resp.url,
            "checked_count": len(checked),
            "broken_count": len(broken),
            "broken_links": broken,
        }
