import gzip
import json
import os
import re
from pathlib import Path
from typing import Any


def register_wd_perf_seo_a11y_tools(mcp):
    @mcp.tool()
    def wd_opt_meta_tags_head(title: str, description: str, url: str = "https://example.com", image: str = "") -> str:
        """Sinh bo the <head> SEO + OpenGraph + Twitter Card hoan chinh."""
        img = f'\n<meta property="og:image" content="{image}">\n<meta name="twitter:image" content="{image}">' if image else ""
        return f'''<title>{title}</title>
<meta name="description" content="{description}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{description}">
<meta property="og:url" content="{url}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{description}">{img}'''

    @mcp.tool()
    def wd_opt_jsonld_organization(name: str, url: str, logo: str = "") -> str:
        """Sinh khoi JSON-LD schema.org Organization."""
        obj = {"@context": "https://schema.org", "@type": "Organization", "name": name, "url": url}
        if logo:
            obj["logo"] = logo
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2)}\n</script>'

    @mcp.tool()
    def wd_opt_jsonld_article(headline: str, author: str, date_published: str, url: str = "") -> str:
        """Sinh khoi JSON-LD schema.org Article cho bai viet/blog."""
        obj = {"@context": "https://schema.org", "@type": "Article", "headline": headline, "author": {"@type": "Person", "name": author}, "datePublished": date_published}
        if url:
            obj["mainEntityOfPage"] = url
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2)}\n</script>'

    @mcp.tool()
    def wd_opt_jsonld_product(name: str, price: float, currency: str = "USD", availability: str = "InStock") -> str:
        """Sinh khoi JSON-LD schema.org Product cho trang thuong mai dien tu."""
        obj = {"@context": "https://schema.org", "@type": "Product", "name": name, "offers": {"@type": "Offer", "price": price, "priceCurrency": currency, "availability": f"https://schema.org/{availability}"}}
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2)}\n</script>'

    @mcp.tool()
    def wd_opt_jsonld_faq(qa_pairs: list[dict[str, str]]) -> str:
        """Sinh khoi JSON-LD FAQPage tu danh sach {q, a}."""
        entities = [{"@type": "Question", "name": x.get("q", ""), "acceptedAnswer": {"@type": "Answer", "text": x.get("a", "")}} for x in qa_pairs]
        return f'<script type="application/ld+json">\n{json.dumps({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": entities}, indent=2)}\n</script>'

    @mcp.tool()
    def wd_opt_jsonld_breadcrumb(items: list[dict[str, str]]) -> str:
        """Sinh khoi JSON-LD BreadcrumbList tu danh sach {name, url}."""
        els = [{"@type": "ListItem", "position": i + 1, "name": x.get("name", ""), "item": x.get("url", "")} for i, x in enumerate(items)]
        return f'<script type="application/ld+json">\n{json.dumps({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": els}, indent=2)}\n</script>'

    @mcp.tool()
    def wd_opt_pwa_manifest_json(name: str, short_name: str, theme_color: str = "#4f46e5", bg_color: str = "#ffffff") -> str:
        """Sinh file manifest.webmanifest chuan PWA."""
        return json.dumps({
            "name": name, "short_name": short_name, "start_url": "/", "display": "standalone",
            "background_color": bg_color, "theme_color": theme_color,
            "icons": [{"src": "/icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png"}],
        }, indent=2)

    @mcp.tool()
    def wd_opt_service_worker_stub(cache_name: str = "app-cache-v1") -> str:
        """Sinh Service Worker (sw.js) cache-first cho static assets."""
        return f'''const CACHE = "{cache_name}";
self.addEventListener("install", (e) => {{ e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/"]))); }});
self.addEventListener("fetch", (e) => {{ e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request))); }});'''

    @mcp.tool()
    def wd_opt_responsive_picture_tag(base_name: str, alt: str, widths: list[int] | None = None) -> str:
        """Sinh the <picture> + srcset (AVIF/WEBP/JPG) kem lazy loading toi uu LCP/CLS."""
        ws = widths or [480, 960, 1440]
        webp = ", ".join(f"{base_name}-{w}.webp {w}w" for w in ws)
        jpg = ", ".join(f"{base_name}-{w}.jpg {w}w" for w in ws)
        return f'''<picture>
  <source type="image/webp" srcset="{webp}" sizes="(max-width: 768px) 100vw, 50vw">
  <img src="{base_name}-{ws[1]}.jpg" srcset="{jpg}" alt="{alt}" loading="lazy" decoding="async" width="{ws[1]}" height="{int(ws[1]*0.6)}">
</picture>'''

    @mcp.tool()
    def wd_opt_preload_hints_html(font_url: str = "", hero_img: str = "") -> str:
        """Sinh the <link rel='preload'> cho font va anh Hero (toi uu LCP)."""
        lines = []
        if font_url:
            lines.append(f'<link rel="preload" href="{font_url}" as="font" type="font/woff2" crossorigin>')
        if hero_img:
            lines.append(f'<link rel="preload" href="{hero_img}" as="image" fetchpriority="high">')
        return "\n".join(lines) or "<!-- Provide font_url or hero_img -->"

    @mcp.tool()
    def wd_opt_estimate_gzip_size(file_path: str) -> dict[str, Any]:
        """Do kich thuoc goc va kich thuoc sau khi nen Gzip cua 1 file JS/CSS/HTML."""
        raw = Path(file_path).expanduser().resolve().read_bytes()
        gz = gzip.compress(raw)
        return {"file": file_path, "raw_kb": round(len(raw) / 1024, 2), "gzip_kb": round(len(gz) / 1024, 2), "ratio_pct": round((len(gz) / max(1, len(raw))) * 100, 1)}

    @mcp.tool()
    def wd_opt_scan_large_web_assets(directory: str = ".", min_kb: float = 200.0) -> list[dict[str, Any]]:
        """Tim cac tai nguyen web (JS, CSS, anh, font) nang hon min_kb de toi uu tai trang."""
        root = Path(directory).expanduser().resolve()
        exts = {".js", ".css", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".woff2", ".mp4"}
        hits = []
        for p in root.rglob("*"):
            if p.is_file() and p.suffix.lower() in exts and "node_modules" not in p.parts:
                kb = p.stat().st_size / 1024.0
                if kb >= min_kb:
                    hits.append({"path": str(p.relative_to(root)), "size_kb": round(kb, 1)})
        hits.sort(key=lambda x: x["size_kb"], reverse=True)
        return hits[:40]

    @mcp.tool()
    def wd_opt_audit_html_seo_local(html_path: str) -> dict[str, Any]:
        """Kiem toan SEO nhanh cho file HTML cuc bo (title, description, h1, viewport, lang, alt)."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        title_m = re.search(r"<title[^>]*>(.*?)</title>", txt, flags=re.I | re.S)
        desc_m = re.search(r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']*)["\']', txt, flags=re.I)
        h1s = re.findall(r"<h1\b", txt, flags=re.I)
        imgs = re.findall(r"<img\b[^>]*>", txt, flags=re.I)
        no_alt = [i for i in imgs if "alt=" not in i.lower()]
        return {
            "has_lang": bool(re.search(r"<html[^>]+lang=", txt, flags=re.I)),
            "has_viewport": "viewport" in txt.lower(),
            "title_len": len(title_m.group(1).strip()) if title_m else 0,
            "desc_len": len(desc_m.group(1).strip()) if desc_m else 0,
            "h1_count": len(h1s),
            "img_count": len(imgs),
            "imgs_missing_alt": len(no_alt),
        }

    @mcp.tool()
    def wd_opt_audit_script_loading_html(html_path: str) -> dict[str, Any]:
        """Kiem tra cac the <script src=...> thieu defer hoac async (gay render-blocking)."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        scripts = re.findall(r"<script\b[^>]*src=[^>]*>", txt, flags=re.I)
        blocking = [s for s in scripts if "defer" not in s.lower() and "async" not in s.lower() and 'type="module"' not in s.lower()]
        return {"total_external_scripts": len(scripts), "render_blocking_count": len(blocking), "samples": blocking[:15]}

    @mcp.tool()
    def wd_opt_audit_inline_event_handlers(html_path: str) -> list[str]:
        """Phat hien cac inline JS handler (onclick=, onload=...) vi pham strict CSP."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        return re.findall(r"\bon[a-z]+\s*=", txt, flags=re.I)[:40]

    @mcp.tool()
    def wd_opt_audit_html_a11y_forms(html_path: str) -> dict[str, int]:
        """Kiem tra so input so voi so label va aria-label trong file HTML."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        inputs = len(re.findall(r"<input\b(?![^>]*type=[\"']hidden[\"'])", txt, flags=re.I))
        labels = len(re.findall(r"<label\b", txt, flags=re.I))
        aria_labels = len(re.findall(r"aria-label=", txt, flags=re.I))
        return {"visible_inputs": inputs, "labels": labels, "aria_labels": aria_labels}

    @mcp.tool()
    def wd_opt_audit_target_blank_html(html_path: str) -> dict[str, Any]:
        """Tim cac the <a target='_blank'> thieu rel='noopener' trong file HTML."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        tags = re.findall(r"<a\b[^>]*target=[\"']_blank[\"'][^>]*>", txt, flags=re.I)
        unsafe = [t for t in tags if "noopener" not in t.lower() and "noreferrer" not in t.lower()]
        return {"total_blank": len(tags), "unsafe_count": len(unsafe), "samples": unsafe[:15]}

    @mcp.tool()
    def wd_opt_scan_console_logs(project_dir: str = ".") -> list[dict[str, Any]]:
        """Quet console.log va debugger con sot lai trong ma nguon JS/TS."""
        root = Path(project_dir).expanduser().resolve()
        hits = []
        for ext in ("*.js", "*.ts", "*.jsx", "*.tsx"):
            for p in root.rglob(ext):
                if any(x in p.parts for x in ("node_modules", ".next", "dist")):
                    continue
                for idx, ln in enumerate(p.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                    if "console.log(" in ln or re.search(r"\bdebugger\b", ln):
                        hits.append({"file": str(p.relative_to(root)), "line": idx, "code": ln.strip()[:100]})
                        if len(hits) >= 50:
                            return hits
        return hits

    @mcp.tool()
    def wd_opt_scan_hardcoded_localhost(project_dir: str = ".") -> list[dict[str, Any]]:
        """Phat hien cac URL localhost/127.0.0.1 bi hardcode trong ma nguon frontend/backend."""
        root = Path(project_dir).expanduser().resolve()
        hits = []
        for ext in ("*.ts", "*.tsx", "*.js", "*.jsx", "*.py"):
            for p in root.rglob(ext):
                if any(x in p.parts for x in ("node_modules", ".next", "dist", ".venv")):
                    continue
                for idx, ln in enumerate(p.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                    if "http://localhost" in ln or "http://127.0.0.1" in ln:
                        hits.append({"file": str(p.relative_to(root)), "line": idx, "code": ln.strip()[:100]})
                        if len(hits) >= 40:
                            return hits
        return hits

    @mcp.tool()
    def wd_opt_validate_robots_txt(robots_content: str) -> dict[str, Any]:
        """Kiem tra cu phap co ban cua file robots.txt (User-agent, Allow/Disallow, Sitemap)."""
        lines = [l.strip() for l in robots_content.splitlines() if l.strip() and not l.strip().startswith("#")]
        has_ua = any(l.lower().startswith("user-agent:") for l in lines)
        has_sm = any(l.lower().startswith("sitemap:") for l in lines)
        blocks_all = any(l.lower() == "disallow: /" for l in lines)
        return {"lines": len(lines), "has_user_agent": has_ua, "has_sitemap": has_sm, "blocks_entire_site": blocks_all}

    @mcp.tool()
    def wd_opt_validate_sitemap_xml(xml_content: str) -> dict[str, Any]:
        """Kiem tra cu phap va dem so URL trong file sitemap.xml."""
        import xml.etree.ElementTree as ET
        try:
            root = ET.fromstring(xml_content)
            locs = [el.text for el in root.iter() if el.tag.endswith("loc") and el.text]
            return {"valid_xml": True, "url_count": len(locs), "sample": locs[:10]}
        except Exception as e:
            return {"valid_xml": False, "error": str(e)}

    @mcp.tool()
    def wd_opt_build_csp_header(allow_scripts: list[str] | None = None, allow_images: list[str] | None = None) -> str:
        """Tao Content-Security-Policy header an toan cho Web App hien dai."""
        sc = " ".join(["'self'"] + (allow_scripts or []))
        im = " ".join(["'self'", "data:", "https:"] + (allow_images or []))
        return f"default-src 'self'; script-src {sc}; style-src 'self' 'unsafe-inline'; img-src {im}; object-src 'none'; frame-ancestors 'none'; base-uri 'self';"

    @mcp.tool()
    def wd_opt_build_cache_control(preset: str = "immutable") -> dict[str, str]:
        """Tra ve HTTP Cache-Control header toi uu (immutable, html_revalidate, api_no_store, cdn_short)."""
        presets = {
            "immutable": "public, max-age=31536000, immutable",
            "html_revalidate": "public, max-age=0, must-revalidate",
            "api_no_store": "no-store, max-age=0",
            "cdn_short": "public, s-maxage=60, stale-while-revalidate=300",
        }
        return {"preset": preset, "Cache-Control": presets.get(preset, presets["html_revalidate"])}

    @mcp.tool()
    def wd_opt_check_slug_seo(slug: str) -> dict[str, Any]:
        """Danh gia do than thien SEO cua mot URL slug."""
        ok = bool(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug))
        return {"slug": slug, "valid_seo_slug": ok, "length": len(slug), "ideal_length": 3 <= len(slug) <= 60}

    @mcp.tool()
    def wd_opt_check_title_meta_length(title: str, description: str) -> dict[str, Any]:
        """Kiem tra do dai tieu chuan Google SERP cho Title (50-60) va Meta Description (120-160)."""
        return {
            "title_chars": len(title), "title_status": "OK" if 30 <= len(title) <= 60 else "ADJUST",
            "desc_chars": len(description), "desc_status": "OK" if 110 <= len(description) <= 160 else "ADJUST",
        }

    @mcp.tool()
    def wd_opt_find_duplicate_css_selectors(css_path: str) -> list[dict[str, Any]]:
        """Tim cac CSS selector bi khai bao trung lap trong 1 file stylesheet."""
        txt = Path(css_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        txt = re.sub(r"/\*[\s\S]*?\*/", "", txt)
        sels = [m.group(1).strip() for m in re.finditer(r"([^{}@]+)\{", txt)]
        counts: dict[str, int] = {}
        for s in sels:
            if s:
                counts[s] = counts.get(s, 0) + 1
        return [{"selector": k, "count": v} for k, v in counts.items() if v > 1][:30]

    @mcp.tool()
    def wd_opt_extract_html_headings_tree(html_path: str) -> list[dict[str, str]]:
        """Trich xuat danh sach H1..H6 trong file HTML cuc bo de kiem tra cau truc."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        return [{"tag": f"h{m.group(1)}", "text": re.sub(r"<[^>]+>", "", m.group(2)).strip()[:120]} for m in re.finditer(r"<h([1-6])[^>]*>([\s\S]*?)</h\1>", txt, flags=re.I)]

    @mcp.tool()
    def wd_opt_check_heading_skips_html(html_path: str) -> dict[str, Any]:
        """Kiem tra xem file HTML co bi nhay coc cap do tieu de (VD: H1 -> H3) khong."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        levels = [int(x) for x in re.findall(r"<h([1-6])\b", txt, flags=re.I)]
        skips = [f"H{levels[i-1]}->H{levels[i]}" for i in range(1, len(levels)) if levels[i] - levels[i - 1] > 1]
        return {"headings": len(levels), "h1_count": levels.count(1), "skips": skips}

    @mcp.tool()
    def wd_opt_audit_local_broken_assets(html_path: str) -> list[str]:
        """Kiem tra cac link file cuc bo (src/href tuong doi) trong file HTML co bi thieu tren o dia khong."""
        p = Path(html_path).expanduser().resolve()
        txt = p.read_text(encoding="utf-8", errors="replace")
        missing = []
        for ref in re.findall(r'(?:src|href)=["\']([^"\']+)["\']', txt):
            if ref.startswith(("http://", "https://", "//", "#", "mailto:", "tel:", "data:", "javascript:")):
                continue
            clean = ref.split("?")[0].split("#")[0].lstrip("/")
            if clean and not (p.parent / clean).exists():
                missing.append(ref)
        return sorted(set(missing))[:40]

    @mcp.tool()
    def wd_opt_count_html_dom_tags(html_path: str) -> dict[str, Any]:
        """Thong ke tong so the HTML va top 10 the xuat hien nhieu nhat trong file."""
        from collections import Counter
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        tags = [t.lower() for t in re.findall(r"<([a-zA-Z][a-zA-Z0-9]*)\b", txt)]
        return {"total_tags": len(tags), "top_tags": Counter(tags).most_common(10)}

    @mcp.tool()
    def wd_opt_minify_js_basic(js_code: str) -> str:
        """Rut gon co ban doan ma JS (bo comment // va khoang trang thua)."""
        no_cmt = re.sub(r"//.*", "", js_code)
        no_blk = re.sub(r"/\*[\s\S]*?\*/", "", no_cmt)
        return re.sub(r"\s+", " ", no_blk).strip()

    @mcp.tool()
    def wd_opt_core_web_vitals_thresholds() -> dict[str, dict[str, str]]:
        """Tra cuu nguong chuan Google Core Web Vitals (LCP, INP, CLS, FCP, TTFB)."""
        return {
            "LCP": {"good": "<= 2.5s", "poor": "> 4.0s"},
            "INP": {"good": "<= 200ms", "poor": "> 500ms"},
            "CLS": {"good": "<= 0.1", "poor": "> 0.25"},
            "FCP": {"good": "<= 1.8s", "poor": "> 3.0s"},
            "TTFB": {"good": "<= 800ms", "poor": "> 1800ms"},
        }

    @mcp.tool()
    def wd_opt_aria_roles_quick_ref() -> dict[str, str]:
        """Bang tra cuu nhanh cac ARIA roles va thuoc tinh quan trong cho Web App."""
        return {
            "dialog": "Modal popup (kem aria-modal='true' va aria-labelledby)",
            "alert": "Thong bao loi/canh bao quan trong doc ngay boi screen reader",
            "status": "Thong bao trang thai nhe (toast, live counter)",
            "tablist/tab/tabpanel": "Thanh chuyen tab accessible",
            "switch": "Nut gat bat/tat (kem aria-checked)",
            "navigation": "Khu vuc menu dieu huong (kem aria-label)",
        }

    @mcp.tool()
    def wd_opt_generate_security_headers_nextjs() -> str:
        """Sinh mang headers() bao mat cho next.config.mjs."""
        return '''async headers() {
  return [{ source: "/(.*)", headers: [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ]}];
}'''

    @mcp.tool()
    def wd_opt_generate_humans_txt(team_name: str = "Engineering Team") -> str:
        """Tao file humans.txt gioi thieu doi ngu phat trien web."""
        return f"/* TEAM */\nTeam: {team_name}\n\n/* SITE */\nStandards: HTML5, CSS3, TypeScript\n"

    @mcp.tool()
    def wd_opt_generate_well_known_security_txt(contact_email: str, expires_iso: str = "2027-12-31T23:59:59.000Z") -> str:
        """Tao file /.well-known/security.txt theo chuan RFC 9116."""
        return f"Contact: mailto:{contact_email}\nExpires: {expires_iso}\nPreferred-Languages: en, vi\n"

    @mcp.tool()
    def wd_opt_audit_env_leaks_in_frontend(project_dir: str = ".") -> list[dict[str, Any]]:
        """Quet cac bien NEXT_PUBLIC_* hoac VITE_* chua tu khoa SECRET/PRIVATE/PASSWORD."""
        root = Path(project_dir).expanduser().resolve()
        hits = []
        for p in root.rglob("*"):
            if p.is_file() and p.suffix in {".env", ".ts", ".tsx", ".js", ".jsx"} and "node_modules" not in p.parts:
                txt = p.read_text(encoding="utf-8", errors="replace")
                for m in re.finditer(r"(?:NEXT_PUBLIC_|VITE_)[A-Z0-9_]*(?:SECRET|PRIVATE|PASSWORD|TOKEN)[A-Z0-9_]*", txt):
                    hits.append({"file": str(p.relative_to(root)), "var": m.group(0)})
        return hits[:30]

    @mcp.tool()
    def wd_opt_check_image_dimensions_missing(html_path: str) -> dict[str, int]:
        """Dem so the <img> thieu width hoac height (nguyen nhan chinh gay CLS)."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        imgs = re.findall(r"<img\b[^>]*>", txt, flags=re.I)
        missing = [i for i in imgs if "width=" not in i.lower() or "height=" not in i.lower()]
        return {"total_imgs": len(imgs), "missing_width_or_height": len(missing)}

    @mcp.tool()
    def wd_opt_check_lazy_loading_coverage(html_path: str) -> dict[str, int]:
        """Kiem tra ty le anh su dung loading='lazy' trong file HTML."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        imgs = re.findall(r"<img\b[^>]*>", txt, flags=re.I)
        lazy = [i for i in imgs if 'loading="lazy"' in i.lower() or "loading='lazy'" in i.lower()]
        return {"total_imgs": len(imgs), "lazy_imgs": len(lazy)}

    @mcp.tool()
    def wd_opt_extract_all_urls_from_project(project_dir: str = ".") -> list[str]:
        """Trich xuat danh sach URL https:// duy nhat trong ma nguon web."""
        root = Path(project_dir).expanduser().resolve()
        urls = set()
        for ext in ("*.html", "*.ts", "*.tsx", "*.js", "*.css"):
            for p in root.rglob(ext):
                if any(x in p.parts for x in ("node_modules", ".next", "dist")):
                    continue
                for u in re.findall(r"https?://[^\s\"'<>)]+", p.read_text(encoding="utf-8", errors="replace")):
                    urls.add(u)
                    if len(urls) >= 150:
                        return sorted(urls)
        return sorted(urls)

    @mcp.tool()
    def wd_opt_check_canonical_tag_html(html_path: str) -> dict[str, Any]:
        """Kiem tra khai bao <link rel='canonical'> trong file HTML."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        m = re.search(r'<link[^>]+rel=["\']canonical["\'][^>]+href=["\']([^"\']+)["\']', txt, flags=re.I)
        return {"has_canonical": bool(m), "href": m.group(1) if m else None}

    @mcp.tool()
    def wd_opt_check_favicon_html(html_path: str) -> dict[str, Any]:
        """Kiem tra khai bao favicon/apple-touch-icon trong file HTML."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        icons = re.findall(r'<link[^>]+rel=["\'][^"\']*icon[^"\']*["\'][^>]*>', txt, flags=re.I)
        return {"has_favicon": len(icons) > 0, "count": len(icons)}

    @mcp.tool()
    def wd_opt_estimate_js_bundle_budget(dir_path: str) -> dict[str, Any]:
        """Tinh tong dung luong JS/CSS trong thu muc build (dist/out/static) so voi ngan sach 250KB."""
        root = Path(dir_path).expanduser().resolve()
        js_b = sum(p.stat().st_size for p in root.rglob("*.js") if p.is_file())
        css_b = sum(p.stat().st_size for p in root.rglob("*.css") if p.is_file())
        js_kb, css_kb = round(js_b / 1024, 1), round(css_b / 1024, 1)
        return {"js_kb": js_kb, "css_kb": css_kb, "within_250kb_js_budget": js_kb <= 250}

    @mcp.tool()
    def wd_opt_check_font_display_swap(css_path: str) -> dict[str, Any]:
        """Kiem tra cac khoi @font-face co khai bao font-display: swap khong."""
        txt = Path(css_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        blocks = re.findall(r"@font-face\s*\{[^}]*\}", txt, flags=re.I)
        with_swap = [b for b in blocks if "font-display" in b.lower()]
        return {"font_face_blocks": len(blocks), "with_font_display": len(with_swap)}

    @mcp.tool()
    def wd_opt_generate_hreflang_tags(base_url: str, locales: list[str] | None = None) -> str:
        """Sinh bo the <link rel='alternate' hreflang=...> cho web da ngon ngu."""
        locs = locales or ["en", "vi"]
        b = base_url.rstrip("/")
        lines = [f'<link rel="alternate" hreflang="{loc}" href="{b}/{loc}/">' for loc in locs]
        lines.append(f'<link rel="alternate" hreflang="x-default" href="{b}/">')
        return "\n".join(lines)

    @mcp.tool()
    def wd_opt_generate_rss_feed_xml(title: str, link: str, items: list[dict[str, str]]) -> str:
        """Sinh file RSS 2.0 XML tu danh sach bai viet {title, link, description}."""
        body = "\n".join(f"  <item><title>{x.get('title','')}</title><link>{x.get('link','')}</link><description>{x.get('description','')}</description></item>" for x in items)
        return f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>\n  <title>{title}</title><link>{link}</link>\n{body}\n</channel></rss>'

    @mcp.tool()
    def wd_opt_audit_external_links_html(html_path: str) -> list[str]:
        """Trich xuat danh sach external links (http/https) trong file HTML cuc bo."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        return sorted(set(re.findall(r'href=["\'](https?://[^"\']+)["\']', txt)))[:80]

    @mcp.tool()
    def wd_opt_check_utf8_and_doctype(html_path: str) -> dict[str, bool]:
        """Kiem tra <!DOCTYPE html> va <meta charset='utf-8'> trong file HTML."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")[:800].lower()
        return {"has_doctype": "<!doctype html>" in txt, "has_utf8_charset": "utf-8" in txt}

    @mcp.tool()
    def wd_opt_static_lighthouse_scorecard(html_path: str) -> dict[str, Any]:
        """Cham diem nhanh 0..100 cho file HTML cuc bo theo tieu chi SEO + Perf + A11y co ban."""
        txt = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        low = txt.lower()
        score = 100
        issues = []
        if "<!doctype html>" not in low:
            score -= 10; issues.append("Missing DOCTYPE")
        if "<title>" not in low:
            score -= 15; issues.append("Missing <title>")
        if 'name="description"' not in low and "name='description'" not in low:
            score -= 15; issues.append("Missing meta description")
        if "viewport" not in low:
            score -= 15; issues.append("Missing viewport meta")
        if "<h1" not in low:
            score -= 10; issues.append("Missing <h1>")
        imgs = re.findall(r"<img\b[^>]*>", txt, flags=re.I)
        if any("alt=" not in i.lower() for i in imgs):
            score -= 15; issues.append("Images missing alt attribute")
        return {"file": html_path, "score": max(0, score), "issues": issues}

    @mcp.tool()
    def wd_opt_web_launch_checklist_md() -> str:
        """Tao checklist Markdown day du truoc khi release Web App ra nguoi dung."""
        return """# Web App Launch Checklist
- [ ] Zero TypeScript / ESLint / Build errors
- [ ] SEO meta, OpenGraph, canonical, sitemap.xml, robots.txt verified
- [ ] Core Web Vitals (LCP, CLS, INP) checked on mobile & desktop
- [ ] Accessibility: alt text, form labels, focus ring, WCAG AA contrast
- [ ] Security headers (CSP, HSTS, X-Frame-Options) and HTTPS enabled
- [ ] Error tracking, logging, and /health monitoring active"""
