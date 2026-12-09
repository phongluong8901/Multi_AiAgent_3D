import colorsys
import csv
import html as html_lib
import json
import os
import re
import subprocess
import unicodedata
from code_tools import SKIP_DIRS


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if len(h) != 6:
        raise ValueError(f"Ma mau hex khong hop le: {hex_color}")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def _rgb_to_hex(r: int, g: int, b: int) -> str:
    return f"#{max(0, min(255, r)):02x}{max(0, min(255, g)):02x}{max(0, min(255, b)):02x}"


def _rel_luminance(r: int, g: int, b: int) -> float:
    def ch(c: int) -> float:
        s = c / 255.0
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4

    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def register_frontend_tools(mcp):
    @mcp.tool()
    def web_minify_css(css_path: str, output_path: str = "") -> dict:
        """Nen (minify) file CSS bang cach bo comment va khoang trang thua."""
        src = os.path.abspath(os.path.expanduser(css_path))
        dst = os.path.abspath(os.path.expanduser(output_path)) if output_path else src
        with open(src, "r", encoding="utf-8") as f:
            raw = f.read()
        minified = re.sub(r"/\*[\s\S]*?\*/", "", raw)
        minified = re.sub(r"\s+", " ", minified)
        minified = re.sub(r"\s*([{}:;,>+~])\s*", r"\1", minified).strip()
        with open(dst, "w", encoding="utf-8") as f:
            f.write(minified)
        return {"output_path": dst, "before_bytes": len(raw.encode()), "after_bytes": len(minified.encode())}

    @mcp.tool()
    def web_minify_html(html_path: str, output_path: str = "") -> dict:
        """Nen (minify) file HTML bang cach bo comment va khoang trang giua cac the."""
        src = os.path.abspath(os.path.expanduser(html_path))
        dst = os.path.abspath(os.path.expanduser(output_path)) if output_path else src
        with open(src, "r", encoding="utf-8") as f:
            raw = f.read()
        minified = re.sub(r"<!--[\s\S]*?-->", "", raw)
        minified = re.sub(r">\s+<", "><", minified).strip()
        with open(dst, "w", encoding="utf-8") as f:
            f.write(minified)
        return {"output_path": dst, "before_bytes": len(raw.encode()), "after_bytes": len(minified.encode())}

    @mcp.tool()
    def web_extract_links_from_html(file_path: str) -> dict:
        """Trich xuat toan bo <a href>, <img src>, <script src> va <link href> tu file HTML cuc bo."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            txt = f.read()
        return {
            "anchors": sorted(set(re.findall(r'<a\b[^>]+href=["\']([^"\']+)["\']', txt, re.I)))[:100],
            "images": sorted(set(re.findall(r'<img\b[^>]+src=["\']([^"\']+)["\']', txt, re.I)))[:100],
            "scripts": sorted(set(re.findall(r'<script\b[^>]+src=["\']([^"\']+)["\']', txt, re.I)))[:100],
            "stylesheets": sorted(set(re.findall(r'<link\b[^>]+href=["\']([^"\']+)["\']', txt, re.I)))[:100],
        }

    @mcp.tool()
    def web_extract_headings_from_html(file_path: str) -> list[dict]:
        """Trich xuat cau truc de muc (h1..h6) tu mot file HTML cuc bo."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            txt = f.read()
        out = []
        for m in re.finditer(r"<(h[1-6])\b[^>]*>([\s\S]*?)</\1>", txt, re.IGNORECASE):
            clean = re.sub(r"<[^>]+>", "", m.group(2))
            out.append({"tag": m.group(1).lower(), "text": re.sub(r"\s+", " ", clean).strip()})
        return out[:100]

    @mcp.tool()
    def web_color_convert(hex_color: str) -> dict:
        """Chuyen doi ma mau HEX (VD: '#3b82f6') sang RGB va HSL."""
        r, g, b = _hex_to_rgb(hex_color)
        h, l, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
        return {
            "hex": _rgb_to_hex(r, g, b),
            "rgb": f"rgb({r}, {g}, {b})",
            "hsl": f"hsl({round(h * 360)}, {round(s * 100)}%, {round(l * 100)}%)",
        }

    @mcp.tool()
    def web_check_color_contrast(foreground_hex: str, background_hex: str) -> dict:
        """Tinh ty le tuong phan mau WCAG (AA/AAA) giua mau chu va mau nen."""
        l1 = _rel_luminance(*_hex_to_rgb(foreground_hex))
        l2 = _rel_luminance(*_hex_to_rgb(background_hex))
        hi, lo = max(l1, l2), min(l1, l2)
        ratio = round((hi + 0.05) / (lo + 0.05), 2)
        return {
            "ratio": ratio,
            "wcag_aa_normal": ratio >= 4.5,
            "wcag_aa_large": ratio >= 3.0,
            "wcag_aaa_normal": ratio >= 7.0,
        }

    @mcp.tool()
    def web_generate_color_palette(base_hex: str) -> dict:
        """Sinh bo 5 sac do mau (lighter -> base -> darker) tu mot ma mau HEX goc."""
        r, g, b = _hex_to_rgb(base_hex)
        h, l, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
        steps = {"100": min(0.92, l + 0.35), "300": min(0.80, l + 0.18), "500": l, "700": max(0.18, l - 0.18), "900": max(0.08, l - 0.32)}
        palette = {}
        for k, lv in steps.items():
            nr, ng, nb = colorsys.hls_to_rgb(h, lv, s)
            palette[k] = _rgb_to_hex(round(nr * 255), round(ng * 255), round(nb * 255))
        return palette

    @mcp.tool()
    def web_generate_svg_placeholder(
        output_path: str,
        width: int = 800,
        height: int = 450,
        bg_hex: str = "#1e293b",
        text: str = "800 x 450",
    ) -> str:
        """Tao nhanh file anh SVG placeholder theo kich thuoc, mau nen va nhan chu."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">\n'
            f'  <rect width="100%" height="100%" fill="{bg_hex}"/>\n'
            f'  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" '
            f'fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="28">{html_lib.escape(text)}</text>\n'
            f"</svg>\n"
        )
        with open(dst, "w", encoding="utf-8") as f:
            f.write(svg)
        return f"Da tao SVG placeholder: {dst}"

    @mcp.tool()
    def web_generate_favicon_svg(output_path: str, initials: str = "M", bg_hex: str = "#2563eb") -> str:
        """Tao nhanh file favicon.svg hien dai tu chu viet tat va mau chu dao."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        label = html_lib.escape(initials[:2].upper())
        svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">\n'
            f'  <rect width="64" height="64" rx="14" fill="{bg_hex}"/>\n'
            f'  <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" '
            f'fill="#ffffff" font-family="system-ui,sans-serif" font-weight="700" font-size="30">{label}</text>\n'
            "</svg>\n"
        )
        with open(dst, "w", encoding="utf-8") as f:
            f.write(svg)
        return f"Da tao favicon.svg: {dst}"

    @mcp.tool()
    def web_generate_manifest_json(
        output_path: str,
        name: str,
        short_name: str = "",
        theme_color: str = "#0f172a",
    ) -> str:
        """Tao file manifest.json chuan PWA cho du an web."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        data = {
            "name": name,
            "short_name": short_name or name[:12],
            "start_url": "/",
            "display": "standalone",
            "background_color": theme_color,
            "theme_color": theme_color,
            "icons": [{"src": "/favicon.svg", "sizes": "any", "type": "image/svg+xml"}],
        }
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        return f"Da tao manifest.json: {dst}"

    @mcp.tool()
    def web_generate_robots_txt(output_path: str, sitemap_url: str = "", disallow_paths: list[str] | None = None) -> str:
        """Tao file robots.txt chuan SEO cho du an web."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        lines = ["User-agent: *"]
        for p in (disallow_paths or ["/admin/", "/api/private/"]):
            lines.append(f"Disallow: {p}")
        lines.append("Allow: /")
        if sitemap_url:
            lines.append(f"\nSitemap: {sitemap_url}")
        with open(dst, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
        return f"Da tao robots.txt: {dst}"

    @mcp.tool()
    def web_generate_sitemap_xml(output_path: str, urls: list[str]) -> str:
        """Tao file sitemap.xml chuan SEO tu danh sach URL."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        items = "\n".join(f"  <url><loc>{html_lib.escape(u)}</loc></url>" for u in urls)
        xml = f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{items}\n</urlset>\n'
        with open(dst, "w", encoding="utf-8") as f:
            f.write(xml)
        return f"Da tao sitemap.xml ({len(urls)} URL): {dst}"

    @mcp.tool()
    def web_markdown_to_html(markdown_text: str) -> str:
        """Chuyen doi nhanh van ban Markdown co ban (heading, bold, code, list, link) sang HTML sach."""
        lines = markdown_text.splitlines()
        out = []
        in_ul = False
        for ln in lines:
            s = html_lib.escape(ln)
            s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
            s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
            s = re.sub(r"\[([^\]]+)\]\((https?://[^)]+)\)", r'<a href="\2">\1</a>', s)
            m_h = re.match(r"^(#{1,6})\s+(.*)$", s)
            m_li = re.match(r"^\s*[-*]\s+(.*)$", s)
            if m_h:
                if in_ul:
                    out.append("</ul>")
                    in_ul = False
                lvl = len(m_h.group(1))
                out.append(f"<h{lvl}>{m_h.group(2)}</h{lvl}>")
            elif m_li:
                if not in_ul:
                    out.append("<ul>")
                    in_ul = True
                out.append(f"<li>{m_li.group(1)}</li>")
            else:
                if in_ul:
                    out.append("</ul>")
                    in_ul = False
                if s.strip():
                    out.append(f"<p>{s}</p>")
        if in_ul:
            out.append("</ul>")
        return "\n".join(out)

    @mcp.tool()
    def web_list_ts_js_exports(file_path: str) -> list[str]:
        """Quet danh sach cac ham, class, const duoc export trong file JS/TS."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            txt = f.read()
        return [m.group(0).strip() for m in re.finditer(r"^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|type|interface)\s+\w+", txt, re.M)]

    @mcp.tool()
    def web_find_unused_css_vars(directory: str = ".") -> list[str]:
        """Tim cac bien CSS (--var) duoc khai bao nhung khong thay goi bang var(--...) trong du an."""
        root = os.path.abspath(os.path.expanduser(directory))
        declared: set[str] = set()
        used: set[str] = set()
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith((".css", ".scss", ".html", ".tsx", ".jsx", ".js", ".ts")):
                    continue
                try:
                    with open(os.path.join(curr, name), "r", encoding="utf-8", errors="ignore") as f:
                        txt = f.read()
                    declared.update(re.findall(r"(--[a-zA-Z0-9_-]+)\s*:", txt))
                    used.update(re.findall(r"var\(\s*(--[a-zA-Z0-9_-]+)", txt))
                except OSError:
                    continue
        return sorted(declared - used)[:100]

    @mcp.tool()
    def web_check_package_scripts(project_dir: str = ".") -> dict:
        """Kiem tra su ton tai cua cac npm scripts chuan (dev, build, lint, test, start) trong package.json."""
        pkg = os.path.join(os.path.abspath(os.path.expanduser(project_dir)), "package.json")
        with open(pkg, "r", encoding="utf-8") as f:
            scripts = json.load(f).get("scripts", {})
        expected = ["dev", "build", "lint", "test", "start"]
        return {"present": {k: scripts[k] for k in expected if k in scripts}, "missing": [k for k in expected if k not in scripts]}

    @mcp.tool()
    def web_list_outdated_npm_packages(project_dir: str = ".") -> dict:
        """Chay npm outdated --json kiem tra cac goi npm da loi thoi trong du an."""
        cwd = os.path.abspath(os.path.expanduser(project_dir))
        cmd = ["npm.cmd" if os.name == "nt" else "npm", "outdated", "--json"]
        try:
            c = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=45)
            raw = c.stdout.strip()
            return json.loads(raw) if raw else {"message": "Tat ca goi deu moi hoac chua cai node_modules."}
        except Exception as exc:
            return {"error": str(exc)}

    @mcp.tool()
    def web_generate_tailwind_theme_snippet(primary_hex: str = "#3b82f6", font_sans: str = "Inter") -> str:
        """Sinh doan cau hinh theme.extend cho tailwind.config.js tu mau chu dao va font."""
        pal = web_generate_color_palette(primary_hex)
        return json.dumps(
            {"theme": {"extend": {"colors": {"brand": pal}, "fontFamily": {"sans": [font_sans, "system-ui", "sans-serif"]}}}},
            indent=2,
        )

    @mcp.tool()
    def web_generate_nextjs_component(output_path: str, component_name: str, use_client: bool = False) -> str:
        """Tao nhanh 1 React/Next.js component (.tsx) chuan TypeScript."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        header = '"use client";\n\n' if use_client else ""
        code = (
            f"{header}import React from \"react\";\n\n"
            f"export interface {component_name}Props {{\n  title?: string;\n}}\n\n"
            f"export function {component_name}({{ title = \"{component_name}\" }}: {component_name}Props) {{\n"
            f"  return (\n    <section className=\"p-4 rounded-xl border\">\n      <h2 className=\"text-lg font-semibold\">{{title}}</h2>\n    </section>\n  );\n}}\n"
        )
        with open(dst, "w", encoding="utf-8") as f:
            f.write(code)
        return f"Da tao component {component_name} tai: {dst}"

    @mcp.tool()
    def web_generate_html_table_from_csv(csv_path: str, max_rows: int = 50) -> str:
        """Chuyen doi file CSV cuc bo thanh bang <table> HTML sach."""
        src = os.path.abspath(os.path.expanduser(csv_path))
        with open(src, "r", encoding="utf-8", errors="replace", newline="") as f:
            rows = list(csv.reader(f))[: max_rows + 1]
        if not rows:
            return "<table></table>"
        head = "".join(f"<th>{html_lib.escape(c)}</th>" for c in rows[0])
        body = "\n".join(
            "    <tr>" + "".join(f"<td>{html_lib.escape(c)}</td>" for c in r) + "</tr>"
            for r in rows[1:]
        )
        return f"<table>\n  <thead>\n    <tr>{head}</tr>\n  </thead>\n  <tbody>\n{body}\n  </tbody>\n</table>"

    @mcp.tool()
    def web_check_accessibility_html(file_path: str) -> dict:
        """Quet nhanh cac loi Accessibility co ban trong file HTML (thieu lang, alt, aria-label tren button rong)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            txt = f.read()
        issues = []
        if not re.search(r"<html\b[^>]*\blang=", txt, re.I):
            issues.append("Thieu thuoc tinh lang tren the <html>.")
        imgs = re.findall(r"<img\b[^>]*>", txt, re.I)
        no_alt = sum(1 for i in imgs if not re.search(r'\balt=["\'][^"\']+["\']', i, re.I))
        if no_alt:
            issues.append(f"Co {no_alt} the <img> thieu alt mo ta.")
        inputs = re.findall(r"<input\b[^>]*>", txt, re.I)
        no_label = sum(1 for i in inputs if not re.search(r'\b(aria-label|placeholder|id)=', i, re.I))
        if no_label:
            issues.append(f"Co {no_label} the <input> thieu id/placeholder/aria-label.")
        return {"path": target, "issue_count": len(issues), "issues": issues}

    @mcp.tool()
    def web_slugify_text(text: str) -> str:
        """Chuyen tieu de (ho tro tieng Viet co dau) thanh URL slug chuan SEO."""
        s = text.replace("đ", "d").replace("Đ", "D")
        s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
        s = re.sub(r"[^a-zA-Z0-9]+", "-", s.lower()).strip("-")
        return s

    @mcp.tool()
    def web_count_bundle_assets(directory: str = ".") -> dict:
        """Thong ke dung luong (KB) cac file static (js, css, html, png, jpg, svg, woff2) trong thu muc build/public."""
        root = os.path.abspath(os.path.expanduser(directory))
        exts = {".js", ".css", ".html", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".woff2"}
        by_ext: dict[str, dict] = {}
        total_bytes = 0
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules"}]
            for name in files:
                ext = os.path.splitext(name)[1].lower()
                if ext not in exts:
                    continue
                sz = os.path.getsize(os.path.join(curr, name))
                total_bytes += sz
                entry = by_ext.setdefault(ext, {"count": 0, "kb": 0.0})
                entry["count"] += 1
                entry["kb"] = round(entry["kb"] + sz / 1024, 1)
        return {"directory": root, "total_kb": round(total_bytes / 1024, 1), "assets": by_ext}

    @mcp.tool()
    def web_inspect_tsconfig(project_dir: str = ".") -> dict:
        """Doc va kiem tra cac co quan trong trong tsconfig.json (strict, target, module, paths)."""
        p = os.path.join(os.path.abspath(os.path.expanduser(project_dir)), "tsconfig.json")
        if not os.path.isfile(p):
            raise FileNotFoundError(f"Khong tim thay tsconfig.json tai: {p}")
        with open(p, "r", encoding="utf-8") as f:
            raw = re.sub(r"//.*", "", f.read())
        data = json.loads(raw)
        co = data.get("compilerOptions", {})
        return {
            "strict": co.get("strict"),
            "target": co.get("target"),
            "module": co.get("module"),
            "jsx": co.get("jsx"),
            "paths": co.get("paths", {}),
        }

    @mcp.tool()
    def web_extract_inline_styles(file_path: str, max_results: int = 50) -> list[dict]:
        """Tim tat ca the dung style='...' inline trong file HTML/JSX de de dang refactor sang CSS."""
        target = os.path.abspath(os.path.expanduser(file_path))
        matches = []
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            for lineno, line in enumerate(f, start=1):
                for m in re.finditer(r'style=(["\'])(.*?)\1', line):
                    matches.append({"line": lineno, "style": m.group(2)})
                    if len(matches) >= max_results:
                        return matches
        return matches
