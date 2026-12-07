import os
import re
import socket
import time
from typing import Any
import psutil
import requests


def register_http_tools(mcp):
    @mcp.tool()
    def web_http_request(
        url: str,
        method: str = "GET",
        headers: dict[str, str] | None = None,
        json_body: dict[str, Any] | None = None,
        timeout_seconds: int = 15,
    ) -> dict:
        """Test API endpoint (localhost hoac internet) bang GET/POST/PUT/PATCH/DELETE, tra ve status, thoi gian va body."""
        start = time.perf_counter()
        resp = requests.request(
            method=method.upper(),
            url=url,
            headers=headers or {},
            json=json_body,
            timeout=max(1, min(timeout_seconds, 60)),
        )
        elapsed_ms = round((time.perf_counter() - start) * 1000, 1)
        return {
            "url": resp.url,
            "status_code": resp.status_code,
            "elapsed_ms": elapsed_ms,
            "content_type": resp.headers.get("Content-Type", ""),
            "body": resp.text[:10000],
        }

    @mcp.tool()
    def web_fetch_webpage(url: str, max_chars: int = 15000) -> dict:
        """Tai va trich xuat tieu de + noi dung van ban sach tu mot trang web (dung de doc tai lieu ky thuat/API docs)."""
        resp = requests.get(
            url,
            headers={"User-Agent": "Mozilla/5.0 (compatible; MCP-WebDev/1.0)"},
            timeout=20,
        )
        resp.raise_for_status()
        html = resp.text
        title_match = re.search(r"<title[^>]*>(.*?)</title>", html, re.IGNORECASE | re.DOTALL)
        title = re.sub(r"\s+", " ", title_match.group(1)).strip() if title_match else ""
        cleaned = re.sub(r"<(script|style|noscript)[^>]*>.*?</\1>", " ", html, flags=re.IGNORECASE | re.DOTALL)
        cleaned = re.sub(r"<[^>]+>", " ", cleaned)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        return {
            "url": resp.url,
            "title": title,
            "text": cleaned[:max_chars],
        }

    @mcp.tool()
    def web_check_port(port: int, host: str = "127.0.0.1") -> dict:
        """Kiem tra xem mot cong (VD: 3000, 5173, 8000, 8500) co dang mo/lang nghe hay khong."""
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(1.5)
            is_open = s.connect_ex((host, port)) == 0
        return {"host": host, "port": port, "is_open": is_open}

    @mcp.tool()
    def web_list_listening_ports(limit: int = 30) -> list[dict]:
        """Liet ke cac cong TCP dang lang nghe (LISTEN) tren may kem PID va ten tien trinh (tien debug loi trung cong)."""
        results = []
        seen = set()
        for conn in psutil.net_connections(kind="tcp"):
            if conn.status != psutil.CONN_LISTEN or not conn.laddr:
                continue
            key = (conn.laddr.ip, conn.laddr.port, conn.pid)
            if key in seen:
                continue
            seen.add(key)
            proc_name = ""
            if conn.pid:
                try:
                    proc_name = psutil.Process(conn.pid).name()
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    proc_name = ""
            results.append({
                "ip": conn.laddr.ip,
                "port": conn.laddr.port,
                "pid": conn.pid,
                "process": proc_name,
            })
        results.sort(key=lambda x: x["port"])
        return results[: max(1, min(limit, 100))]

    @mcp.tool()
    def web_scaffold_static_site(target_dir: str, title: str = "My Web App") -> dict:
        """Tao nhanh bo khung du an web tinh (index.html, styles.css, app.js) de dung prototype/demo ngay."""
        root = os.path.abspath(os.path.expanduser(target_dir))
        os.makedirs(root, exist_ok=True)

        index_html = f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{title}</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <main class="container">
    <h1>{title}</h1>
    <p id="status">Khoi tao thanh cong. San sang phat trien.</p>
  </main>
  <script src="app.js"></script>
</body>
</html>
"""
        styles_css = """:root {
  --bg: #0f172a;
  --fg: #e2e8f0;
  --accent: #38bdf8;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: system-ui, -apple-system, sans-serif;
  background: var(--bg);
  color: var(--fg);
  min-height: 100vh;
  display: grid;
  place-items: center;
}
.container {
  max-width: 720px;
  padding: 32px;
  border-radius: 14px;
  background: rgba(30, 41, 59, 0.8);
  border: 1px solid rgba(148, 163, 184, 0.2);
}
h1 { margin-bottom: 12px; color: var(--accent); }
"""
        app_js = """console.log("[INFO] App initialized.");
"""
        files = {
            os.path.join(root, "index.html"): index_html,
            os.path.join(root, "styles.css"): styles_css,
            os.path.join(root, "app.js"): app_js,
        }
        for path, content in files.items():
            with open(path, "w", encoding="utf-8") as f:
                f.write(content)
        return {"directory": root, "files": list(files.keys())}
