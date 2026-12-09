import os
import re
import socket
import time
from typing import Any
import psutil
import requests
from output_path_helper import resolve_web_output_path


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
    def web_scaffold_static_site(
        target_dir: str,
        title: str = "My Web App",
        primary_color: str = "#4f46e5",
        include_dashboard: bool = True,
    ) -> dict:
        """Tao bo khung Web App hien dai, chuyen nghiep (index.html, dashboard.html, styles.css Design Tokens, app.js tuong tac thuc te)."""
        import html as _html
        root = resolve_web_output_path(target_dir, is_dir=True)
        os.makedirs(root, exist_ok=True)
        esc_title = _html.escape(title)
        accent = primary_color if primary_color.startswith("#") and len(primary_color) in (4, 7) else "#4f46e5"

        styles_css = f""":root {{
  --primary: {accent};
  --primary-hover: #4338ca;
  --bg: #f8fafc;
  --surface: #ffffff;
  --surface-2: #f1f5f9;
  --ink: #0f172a;
  --muted: #475569;
  --border: #e2e8f0;
  --success: #059669;
  --warn: #d97706;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 18px;
  --shadow-sm: 0 1px 3px rgba(15, 23, 42, 0.06);
  --shadow-md: 0 10px 30px rgba(15, 23, 42, 0.08);
}}
[data-theme="dark"] {{
  --bg: #0b1120;
  --surface: #111827;
  --surface-2: #1e293b;
  --ink: #f8fafc;
  --muted: #94a3b8;
  --border: #1e293b;
  --shadow-sm: 0 1px 3px rgba(0, 0, 0, 0.35);
  --shadow-md: 0 12px 32px rgba(0, 0, 0, 0.45);
}}
*, *::before, *::after {{ box-sizing: border-box; margin: 0; padding: 0; }}
body {{
  font-family: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
  background: var(--bg);
  color: var(--ink);
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}}
a {{ color: inherit; text-decoration: none; }}
.container {{ max-width: 1140px; margin: 0 auto; padding: 0 24px; }}
.navbar {{
  position: sticky; top: 0; z-index: 40;
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
}}
.nav-inner {{ height: 68px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }}
.brand {{ display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 1.05rem; letter-spacing: -0.02em; }}
.brand-mark {{
  width: 34px; height: 34px; border-radius: 10px; background: var(--primary); color: #fff;
  display: grid; place-items: center;
}}
.nav-links {{ display: flex; align-items: center; gap: 24px; font-size: 0.92rem; color: var(--muted); }}
.nav-links a:hover {{ color: var(--ink); }}
.nav-actions {{ display: flex; align-items: center; gap: 10px; }}
.btn {{
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 10px 18px; border-radius: var(--radius-sm); font-size: 0.9rem; font-weight: 600;
  border: 1px solid var(--border); background: var(--surface); color: var(--ink); cursor: pointer;
  transition: transform 0.12s ease, background 0.15s ease, border-color 0.15s ease;
}}
.btn:hover {{ background: var(--surface-2); }}
.btn-primary {{ background: var(--primary); border-color: var(--primary); color: #fff; }}
.btn-primary:hover {{ background: var(--primary-hover); border-color: var(--primary-hover); }}
.hero {{
  padding: 88px 0 72px; text-align: center;
  background: radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--primary) 16%, transparent), transparent 60%);
}}
.eyebrow {{
  display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 999px;
  background: color-mix(in srgb, var(--primary) 12%, transparent); color: var(--primary);
  font-size: 0.8rem; font-weight: 600; margin-bottom: 20px;
}}
.hero h1 {{ font-size: clamp(2.1rem, 4.8vw, 3.6rem); line-height: 1.12; letter-spacing: -0.03em; max-width: 820px; margin: 0 auto 18px; }}
.hero p {{ color: var(--muted); font-size: 1.08rem; max-width: 640px; margin: 0 auto 32px; }}
.hero-cta {{ display: flex; justify-content: center; flex-wrap: wrap; gap: 12px; }}
.stats-strip {{
  display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px;
  margin-top: 56px;
}}
.stat-card, .card {{
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-md);
  padding: 22px; box-shadow: var(--shadow-sm);
}}
.stat-card strong {{ display: block; font-size: 1.75rem; letter-spacing: -0.02em; margin-top: 4px; }}
.stat-card span {{ font-size: 0.84rem; color: var(--muted); }}
.section {{ padding: 68px 0; }}
.section-head {{ text-align: center; max-width: 620px; margin: 0 auto 40px; }}
.section-head h2 {{ font-size: 1.9rem; letter-spacing: -0.02em; margin-bottom: 10px; }}
.section-head p {{ color: var(--muted); }}
.grid-3 {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 20px; }}
.feature-icon {{
  width: 40px; height: 40px; border-radius: 10px; display: grid; place-items: center; margin-bottom: 14px;
  background: color-mix(in srgb, var(--primary) 12%, transparent); color: var(--primary);
}}
.card h3 {{ font-size: 1.05rem; margin-bottom: 8px; }}
.card p {{ font-size: 0.92rem; color: var(--muted); }}
.pricing-card.featured {{ border-color: var(--primary); box-shadow: var(--shadow-md); position: relative; }}
.price {{ font-size: 2.1rem; font-weight: 800; margin: 12px 0; }}
.price small {{ font-size: 0.85rem; font-weight: 500; color: var(--muted); }}
.check-list {{ list-style: none; display: grid; gap: 8px; margin: 16px 0 22px; font-size: 0.9rem; color: var(--muted); }}
.footer {{ border-top: 1px solid var(--border); padding: 36px 0; color: var(--muted); font-size: 0.86rem; }}
.footer-inner {{ display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px; }}
/* Dashboard layout */
.dash-shell {{ display: grid; grid-template-columns: 240px 1fr; min-height: 100vh; }}
.dash-sidebar {{
  background: var(--surface); border-right: 1px solid var(--border); padding: 20px;
  display: flex; flex-direction: column; gap: 24px;
}}
.dash-nav {{ display: grid; gap: 6px; }}
.dash-nav a {{
  padding: 10px 12px; border-radius: var(--radius-sm); font-size: 0.9rem; font-weight: 500; color: var(--muted);
}}
.dash-nav a.active, .dash-nav a:hover {{
  background: color-mix(in srgb, var(--primary) 12%, transparent); color: var(--primary);
}}
.dash-main {{ padding: 28px; max-width: 1200px; width: 100%; margin: 0 auto; display: grid; gap: 24px; align-content: start; }}
.dash-header {{ display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }}
.kpi-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 16px; }}
.delta-up {{ color: var(--success); font-size: 0.8rem; font-weight: 600; }}
.toolbar {{ display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }}
.input {{
  padding: 9px 12px; border-radius: var(--radius-sm); border: 1px solid var(--border);
  background: var(--surface); color: var(--ink); font-size: 0.9rem; outline: none;
}}
.input:focus {{ border-color: var(--primary); }}
.table-wrap {{ overflow-x: auto; border-radius: var(--radius-md); border: 1px solid var(--border); background: var(--surface); }}
table {{ width: 100%; border-collapse: collapse; font-size: 0.9rem; }}
th, td {{ padding: 13px 16px; text-align: left; border-bottom: 1px solid var(--border); }}
th {{ background: var(--surface-2); font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }}
.badge {{ display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 0.76rem; font-weight: 600; }}
.badge-ok {{ background: rgba(5, 150, 105, 0.14); color: var(--success); }}
.badge-warn {{ background: rgba(217, 119, 6, 0.14); color: var(--warn); }}
.chart-box {{ width: 100%; overflow: hidden; }}
@media (max-width: 860px) {{
  .nav-links {{ display: none; }}
  .dash-shell {{ grid-template-columns: 1fr; }}
  .dash-sidebar {{ border-right: none; border-bottom: 1px solid var(--border); }}
}}
"""

        index_html = f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="{esc_title} - Nen tang phan tich du lieu thong minh theo thoi gian thuc, toi uu quyet dinh kinh doanh." />
  <title>{esc_title} | Nen tang Phan tich Thong minh</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <header class="navbar">
    <div class="container nav-inner">
      <a href="index.html" class="brand">
        <span class="brand-mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 3v18h18"/><path d="M7 15l4-4 4 3 5-7"/></svg>
        </span>
        <span>{esc_title}</span>
      </a>
      <nav class="nav-links" aria-label="Main navigation">
        <a href="#features">Tinh nang</a>
        <a href="#pricing">Bang gia</a>
        <a href="dashboard.html">Live Dashboard</a>
      </nav>
      <div class="nav-actions">
        <button type="button" class="btn" id="themeToggle">Dark Mode</button>
        <a href="dashboard.html" class="btn btn-primary">Mo Dashboard</a>
      </div>
    </div>
  </header>

  <main>
    <section class="hero">
      <div class="container">
        <div class="eyebrow">Real-time Intelligence Platform</div>
        <h1>Bien du lieu tho thanh quyet dinh tang truong tuc thi</h1>
        <p>{esc_title} hop nhat luong du lieu, phat hien bat thuong tu dong va truc quan hoa KPI trong mot giao dien duy nhat voi do tre mili-giay.</p>
        <div class="hero-cta">
          <a href="dashboard.html" class="btn btn-primary">Trai nghiem Dashboard</a>
          <a href="#features" class="btn">Xem kien truc</a>
        </div>
        <div class="stats-strip">
          <div class="stat-card"><span>Do tre truy van trung binh</span><strong>42 ms</strong></div>
          <div class="stat-card"><span>Su kien xu ly / ngay</span><strong>18.4M+</strong></div>
          <div class="stat-card"><span>Do chinh xac du bao</span><strong>99.2%</strong></div>
          <div class="stat-card"><span>Thoi gian hoat dong SLA</span><strong>99.99%</strong></div>
        </div>
      </div>
    </section>

    <section id="features" class="section">
      <div class="container">
        <div class="section-head">
          <h2>Thiet ke cho doi ngu san pham va du lieu hien dai</h2>
          <p>Moi chi so kinh doanh, canh bao bat thuong va bao cao dieu hanh deu cap nhat tu dong.</p>
        </div>
        <div class="grid-3">
          <article class="card">
            <div class="feature-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            </div>
            <h3>Canh bao bat thuong AI</h3>
            <p>Tu dong phat hien bien dong doanh thu, luu luong va ty le loi truoc khi anh huong khach hang.</p>
          </article>
          <article class="card">
            <div class="feature-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>
            </div>
            <h3>Dashboard tuong tac</h3>
            <p>Loc du lieu da chieu theo thoi gian, phan khuc khach hang va xuat bao cao chi voi 1 cu click.</p>
          </article>
          <article class="card">
            <div class="feature-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            </div>
            <h3>Bao mat cap doanh nghiep</h3>
            <p>Phan quyen RBAC chi tiet, ma hoa dau cuoi va nhat ky kiem toan toan bo truy van du lieu.</p>
          </article>
        </div>
      </div>
    </section>

    <section id="pricing" class="section">
      <div class="container">
        <div class="section-head">
          <h2>Bang gia minh bach, linh hoat theo quy mo</h2>
          <p>Bat dau mien phi va mo rong ha tang ngay khi luong du lieu tang truong.</p>
        </div>
        <div class="grid-3">
          <div class="card pricing-card">
            <h3>Starter</h3>
            <div class="price">$0 <small>/thang</small></div>
            <ul class="check-list"><li>- 100,000 su kien / thang</li><li>- 3 bang dieu khien KPI</li><li>- Ho tro cong dong</li></ul>
            <a href="dashboard.html" class="btn" style="width:100%">Bat dau ngay</a>
          </div>
          <div class="card pricing-card featured">
            <h3>Pro Growth</h3>
            <div class="price">$49 <small>/thang</small></div>
            <ul class="check-list"><li>- 5,000,000 su kien / thang</li><li>- Canh bao bat thuong AI</li><li>- Xuat bao cao tu dong &amp; API</li></ul>
            <a href="dashboard.html" class="btn btn-primary" style="width:100%">Dung thu 14 ngay</a>
          </div>
          <div class="card pricing-card">
            <h3>Enterprise</h3>
            <div class="price">Lien he</div>
            <ul class="check-list"><li>- Khong gioi han su kien</li><li>- Trien khai VPC / On-Premise</li><li>- Cam ket SLA 99.99%</li></ul>
            <a href="dashboard.html" class="btn" style="width:100%">Dat lich demo</a>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer class="footer">
    <div class="container footer-inner">
      <span>&copy; 2026 {esc_title}. Built with semantic HTML5 &amp; CSS Design Tokens.</span>
      <a href="dashboard.html">Mo bang dieu khien &rarr;</a>
    </div>
  </footer>
  <script src="app.js" defer></script>
</body>
</html>
"""

        dashboard_html = f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="Bang dieu khien phan tich thoi gian thuc {esc_title} voi KPI, bieu do doanh thu va bo loc du lieu." />
  <title>Dashboard | {esc_title}</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <div class="dash-shell">
    <aside class="dash-sidebar">
      <a href="index.html" class="brand">
        <span class="brand-mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 3v18h18"/><path d="M7 15l4-4 4 3 5-7"/></svg>
        </span>
        <span>{esc_title}</span>
      </a>
      <nav class="dash-nav" aria-label="Dashboard menu">
        <a href="dashboard.html" class="active">Tong quan KPI</a>
        <a href="#revenue-chart">Bieu do tang truong</a>
        <a href="#models-table">Hieu nang Pipeline</a>
        <a href="index.html">Ve trang chu</a>
      </nav>
    </aside>

    <main class="dash-main">
      <div class="dash-header">
        <div>
          <h1 style="font-size:1.65rem;letter-spacing:-0.02em;">Analytics Overview</h1>
          <p style="color:var(--muted);font-size:0.9rem;">Giam sat chi so doanh thu, nguoi dung va do tre he thong theo thoi gian thuc.</p>
        </div>
        <div class="toolbar">
          <select id="rangeSelect" class="input" aria-label="Chon khoang thoi gian">
            <option value="7d">7 ngay qua</option>
            <option value="30d" selected>30 ngay qua</option>
            <option value="90d">90 ngay qua</option>
          </select>
          <button type="button" class="btn" id="themeToggle">Dark Mode</button>
        </div>
      </div>

      <section class="kpi-grid" aria-label="Key metrics">
        <div class="stat-card"><span>Doanh thu (MRR)</span><strong id="kpiRevenue">$128,450</strong><span class="delta-up">+18.4% so voi ky truoc</span></div>
        <div class="stat-card"><span>Nguoi dung hoat dong</span><strong id="kpiUsers">24,910</strong><span class="delta-up">+12.1% so voi ky truoc</span></div>
        <div class="stat-card"><span>Ty le chuyen doi</span><strong id="kpiConv">4.82%</strong><span class="delta-up">+0.65% so voi ky truoc</span></div>
        <div class="stat-card"><span>Do tre API P95</span><strong id="kpiLatency">41 ms</strong><span class="delta-up">On dinh trong SLA</span></div>
      </section>

      <section id="revenue-chart" class="card">
        <div class="dash-header" style="margin-bottom:14px;">
          <h3>Xu huong doanh thu &amp; luu luong truy van</h3>
          <span id="chartRangeLabel" style="font-size:0.82rem;color:var(--muted);">30 ngay qua</span>
        </div>
        <div class="chart-box" id="svgChartHost"></div>
      </section>

      <section id="models-table" class="card" style="padding:0;overflow:hidden;">
        <div style="padding:18px 20px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid var(--border);">
          <h3 style="margin:0;">Danh sach Data Pipelines</h3>
          <div class="toolbar">
            <input id="searchInput" class="input" type="search" placeholder="Tim ten pipeline..." aria-label="Tim ten pipeline" />
            <select id="statusFilter" class="input" aria-label="Loc trang thai">
              <option value="all">Tat ca trang thai</option>
              <option value="Active">Active</option>
              <option value="Warning">Warning</option>
            </select>
          </div>
        </div>
        <div class="table-wrap" style="border:none;border-radius:0;">
          <table>
            <thead>
              <tr><th>Pipeline</th><th>Nguon du lieu</th><th>Toc do (events/s)</th><th>Do tre</th><th>Trang thai</th></tr>
            </thead>
            <tbody id="pipelineTbody"></tbody>
          </table>
        </div>
      </section>
    </main>
  </div>
  <script src="app.js" defer></script>
</body>
</html>
"""

        app_js = """(function () {
  const root = document.documentElement;
  const savedTheme = localStorage.getItem("demo_theme") || "light";
  root.setAttribute("data-theme", savedTheme);

  const toggleBtn = document.getElementById("themeToggle");
  function syncToggleLabel() {
    if (!toggleBtn) return;
    const isDark = root.getAttribute("data-theme") === "dark";
    toggleBtn.textContent = isDark ? "Light Mode" : "Dark Mode";
  }
  syncToggleLabel();
  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      localStorage.setItem("demo_theme", next);
      syncToggleLabel();
    });
  }

  const DATASETS = {
    "7d": { rev: "$34,200", users: "8,420", conv: "4.65%", lat: "38 ms", label: "7 ngay qua", pts: [22, 28, 26, 35, 42, 48, 56] },
    "30d": { rev: "$128,450", users: "24,910", conv: "4.82%", lat: "41 ms", label: "30 ngay qua", pts: [30, 38, 35, 46, 52, 61, 58, 70, 78, 86] },
    "90d": { rev: "$389,100", users: "68,300", conv: "5.14%", lat: "44 ms", label: "90 ngay qua", pts: [18, 25, 34, 41, 49, 55, 67, 74, 83, 95] }
  };

  const PIPELINES = [
    { name: "Realtime Clickstream", source: "Kafka / Web SDK", rate: "12,400", latency: "32 ms", status: "Active" },
    { name: "Revenue Attribution", source: "PostgreSQL CDC", rate: "4,850", latency: "45 ms", status: "Active" },
    { name: "Churn Risk Scorer", source: "ML Feature Store", rate: "1,920", latency: "64 ms", status: "Active" },
    { name: "Ad Spend Sync", source: "External REST API", rate: "640", latency: "148 ms", status: "Warning" },
    { name: "Billing Warehouse", source: "Stripe Webhooks", rate: "2,110", latency: "39 ms", status: "Active" }
  ];

  function renderChart(pts) {
    const host = document.getElementById("svgChartHost");
    if (!host) return;
    const w = 880, h = 220, pad = 24;
    const maxV = Math.max(...pts, 1);
    const coords = pts.map((v, i) => {
      const x = pad + (i * (w - pad * 2)) / Math.max(1, pts.length - 1);
      const y = h - pad - (v / maxV) * (h - pad * 2);
      return [Math.round(x), Math.round(y)];
    });
    const linePts = coords.map((p) => p.join(",")).join(" ");
    const areaPts = `${pad},${h - pad} ${linePts} ${w - pad},${h - pad}`;
    const dots = coords.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="var(--primary)" />`).join("");
    host.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="220" role="img" aria-label="Revenue trend chart">
      <defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--primary)" stop-opacity="0.28"/><stop offset="100%" stop-color="var(--primary)" stop-opacity="0.01"/></linearGradient></defs>
      <polygon points="${areaPts}" fill="url(#areaGrad)" />
      <polyline fill="none" stroke="var(--primary)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${linePts}" />
      ${dots}
    </svg>`;
  }

  function renderTable() {
    const tbody = document.getElementById("pipelineTbody");
    if (!tbody) return;
    const q = (document.getElementById("searchInput")?.value || "").toLowerCase();
    const st = document.getElementById("statusFilter")?.value || "all";
    const rows = PIPELINES.filter((p) =>
      (st === "all" || p.status === st) &&
      (p.name.toLowerCase().includes(q) || p.source.toLowerCase().includes(q))
    );
    tbody.innerHTML = rows.map((p) => `<tr>
      <td><strong>${p.name}</strong></td>
      <td>${p.source}</td>
      <td>${p.rate}</td>
      <td>${p.latency}</td>
      <td><span class="badge ${p.status === "Active" ? "badge-ok" : "badge-warn"}">${p.status}</span></td>
    </tr>`).join("");
  }

  const rangeSel = document.getElementById("rangeSelect");
  function syncRange() {
    if (!rangeSel) return;
    const ds = DATASETS[rangeSel.value] || DATASETS["30d"];
    document.getElementById("kpiRevenue").textContent = ds.rev;
    document.getElementById("kpiUsers").textContent = ds.users;
    document.getElementById("kpiConv").textContent = ds.conv;
    document.getElementById("kpiLatency").textContent = ds.lat;
    document.getElementById("chartRangeLabel").textContent = ds.label;
    renderChart(ds.pts);
  }

  if (rangeSel) {
    rangeSel.addEventListener("change", syncRange);
    syncRange();
  }
  document.getElementById("searchInput")?.addEventListener("input", renderTable);
  document.getElementById("statusFilter")?.addEventListener("change", renderTable);
  renderTable();
})();
"""

        files = {
            os.path.join(root, "index.html"): index_html,
            os.path.join(root, "styles.css"): styles_css,
            os.path.join(root, "app.js"): app_js,
        }
        if include_dashboard:
            files[os.path.join(root, "dashboard.html")] = dashboard_html
        for path, content in files.items():
            with open(path, "w", encoding="utf-8") as f:
                f.write(content)
        return {"directory": root, "files": list(files.keys()), "primary_color": accent}
