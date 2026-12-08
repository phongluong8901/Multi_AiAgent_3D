import html as _html
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any
from urllib.parse import quote, quote_plus, urljoin, urlparse

import requests
from research_tools import UA


def _fetch_html(url: str, timeout: int = 15) -> tuple[str, int, dict]:
    r = requests.get(url, headers=UA, timeout=timeout, allow_redirects=True)
    return r.text, r.status_code, dict(r.headers)


def _fetch_json(url: str, params: dict | None = None, timeout: int = 15) -> Any:
    r = requests.get(url, params=params, headers=UA, timeout=timeout)
    r.raise_for_status()
    return r.json()


def _strip_tags(s: str) -> str:
    s = re.sub(r"<(script|style|noscript)[^>]*>[\s\S]*?</\1>", " ", s, flags=re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", _html.unescape(s)).strip()


def _ddg_urls(query: str, max_results: int = 5) -> list[dict[str, str]]:
    r = requests.get(f"https://html.duckduckgo.com/html/?q={quote_plus(query)}", headers=UA, timeout=15)
    r.raise_for_status()
    out = []
    for m in re.finditer(r'<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)</a>', r.text):
        href, raw_t = m.group(1), m.group(2)
        if href.startswith("//"):
            href = "https:" + href
        out.append({"title": _strip_tags(raw_t), "url": href})
        if len(out) >= max_results:
            break
    return out


def register_crawl_extract_tools(mcp):
    @mcp.tool()
    def res_cr4_auto_search_and_crawl(query: str, max_pages: int = 3) -> list[dict[str, Any]]:
        """Tu dong tim kiem tu khoa qua DuckDuckGo roi CRAWL truc tiep cac trang cong khai tim duoc (khong can user dua URL)."""
        hits = _ddg_urls(query, max_results=max(1, min(max_pages, 6)))
        results = []
        for h in hits:
            u = h["url"]
            try:
                txt, code, _ = _fetch_html(u, timeout=12)
                tm = re.search(r"<title[^>]*>([\s\S]*?)</title>", txt, flags=re.I)
                dm = re.search(r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']*)["\']', txt, flags=re.I)
                prices = sorted(set(re.findall(r"(?:\$|€|£|¥)\s?\d[\d,.]*|\d[\d,.]*\s?(?:VND|VNĐ|USD|EUR|đ)", _strip_tags(txt))))[:10]
                imgs = [urljoin(u, m) for m in re.findall(r'<img[^>]+src=["\']([^"\']+)["\']', txt, flags=re.I) if not m.startswith("data:")][:8]
                results.append({
                    "url": u, "status": code,
                    "title": _strip_tags(tm.group(1)) if tm else h["title"],
                    "description": _html.unescape(dm.group(1)) if dm else "",
                    "prices_found": prices, "images_found": imgs,
                    "text_preview": _strip_tags(txt)[:1000],
                })
            except Exception as e:
                results.append({"url": u, "title": h["title"], "error": str(e)[:120]})
        return results

    @mcp.tool()
    def res_cr4_fetch_page_full(url: str, max_chars: int = 12000) -> dict[str, Any]:
        """Tai trang web va trich xuat tieu de, status, noi dung sach."""
        txt, code, hdrs = _fetch_html(url)
        tm = re.search(r"<title[^>]*>([\s\S]*?)</title>", txt, flags=re.I)
        return {"url": url, "status": code, "content_type": hdrs.get("Content-Type", ""), "title": _strip_tags(tm.group(1)) if tm else "", "text": _strip_tags(txt)[:max_chars]}

    @mcp.tool()
    def res_cr4_extract_meta_og(url: str) -> dict[str, str]:
        """Crawl tat ca the Meta & OpenGraph (og:title, og:description, og:image, price) tu URL."""
        txt, _, _ = _fetch_html(url)
        out = {}
        for m in re.finditer(r'<meta[^>]+(?:name|property)=["\']([^"\']+)["\'][^>]+content=["\']([^"\']*)["\']', txt, flags=re.I):
            out[m.group(1)] = _html.unescape(m.group(2))[:300]
        return out

    @mcp.tool()
    def res_cr4_extract_jsonld(url: str) -> list[Any]:
        """Crawl du lieu co cau truc JSON-LD (Product, Offer, Article, FAQ) tu URL."""
        txt, _, _ = _fetch_html(url)
        blocks = []
        for m in re.findall(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>([\s\S]*?)</script>', txt, flags=re.I):
            try:
                blocks.append(json.loads(m.strip()))
            except Exception:
                pass
        return blocks[:10]

    @mcp.tool()
    def res_cr4_extract_prices(url: str) -> list[str]:
        """Quet va trich xuat tat ca gia tien ($, VND, USD, EUR) tu 1 trang web."""
        txt, _, _ = _fetch_html(url)
        plain = _strip_tags(txt)
        return sorted(set(re.findall(r"(?:\$|€|£|¥)\s?\d[\d,.]*|\d[\d,.]*\s?(?:VND|VNĐ|USD|EUR|đ)", plain, flags=re.I)))[:60]

    @mcp.tool()
    def res_cr4_extract_images(url: str, limit: int = 30) -> list[dict[str, str]]:
        """Crawl danh sach anh (src tuyet doi + alt) tu URL."""
        txt, _, _ = _fetch_html(url)
        out = []
        for tag in re.findall(r"<img\b[^>]*>", txt, flags=re.I):
            sm = re.search(r'src=["\']([^"\']+)["\']', tag, flags=re.I)
            am = re.search(r'alt=["\']([^"\']*)["\']', tag, flags=re.I)
            if sm and not sm.group(1).startswith("data:"):
                out.append({"src": urljoin(url, sm.group(1)), "alt": _html.unescape(am.group(1)) if am else ""})
                if len(out) >= limit:
                    break
        return out

    @mcp.tool()
    def res_cr4_extract_tables(url: str, max_tables: int = 5) -> list[list[list[str]]]:
        """Crawl cac bang HTML <table> thanh mang 2 chieu tu URL."""
        txt, _, _ = _fetch_html(url)
        tables = []
        for tbl in re.findall(r"<table\b[\s\S]*?</table>", txt, flags=re.I)[:max_tables]:
            rows = []
            for tr in re.findall(r"<tr\b[\s\S]*?</tr>", tbl, flags=re.I)[:50]:
                cells = [_strip_tags(c)[:150] for c in re.findall(r"<t[hd]\b[^>]*>([\s\S]*?)</t[hd]>", tr, flags=re.I)]
                if cells:
                    rows.append(cells)
            if rows:
                tables.append(rows)
        return tables

    @mcp.tool()
    def res_cr4_extract_links(url: str, limit: int = 50) -> list[dict[str, str]]:
        """Crawl danh sach lien ket (href tuyet doi + text) tu URL."""
        txt, _, _ = _fetch_html(url)
        out = []
        for m in re.finditer(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>([\s\S]*?)</a>', txt, flags=re.I):
            href = m.group(1).strip()
            if href and not href.startswith(("#", "javascript:", "mailto:")):
                out.append({"url": urljoin(url, href), "text": _strip_tags(m.group(2))[:100]})
                if len(out) >= limit:
                    break
        return out

    @mcp.tool()
    def res_cr4_extract_headings(url: str) -> list[dict[str, str]]:
        """Crawl cau truc tieu de H1..H4 cua 1 trang web."""
        txt, _, _ = _fetch_html(url)
        return [{"tag": f"h{m.group(1)}", "text": _strip_tags(m.group(2))[:150]} for m in re.finditer(r"<h([1-4])[^>]*>([\s\S]*?)</h\1>", txt, flags=re.I)][:50]

    @mcp.tool()
    def res_cr4_extract_emails(url: str) -> list[str]:
        """Trich xuat cac dia chi email cong khai tren 1 trang web."""
        txt, _, _ = _fetch_html(url)
        return sorted(set(re.findall(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", _strip_tags(txt))))[:40]

    @mcp.tool()
    def res_cr4_extract_phones(url: str) -> list[str]:
        """Trich xuat cac so dien thoai cong khai tren 1 trang web."""
        txt, _, _ = _fetch_html(url)
        return sorted(set(re.findall(r"(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{3,4}", _strip_tags(txt))))[:30]

    @mcp.tool()
    def res_cr4_extract_article_text(url: str, max_chars: int = 10000) -> str:
        """Trich xuat van ban chinh tu cac the <p> cua bai bao/blog."""
        txt, _, _ = _fetch_html(url)
        paras = [_strip_tags(p) for p in re.findall(r"<p\b[^>]*>([\s\S]*?)</p>", txt, flags=re.I)]
        return "\n\n".join(p for p in paras if len(p) >= 35)[:max_chars]

    @mcp.tool()
    def res_cr4_extract_code_blocks(url: str) -> list[str]:
        """Crawl cac khoi ma nguon <pre>/<code> tu trang tai lieu ky thuat."""
        txt, _, _ = _fetch_html(url)
        return [_strip_tags(c)[:1000] for c in re.findall(r"<pre\b[^>]*>([\s\S]*?)</pre>", txt, flags=re.I)][:20]

    @mcp.tool()
    def res_cr4_extract_lists(url: str, limit: int = 10) -> list[list[str]]:
        """Crawl cac danh sach <ul>/<ol> tren trang web."""
        txt, _, _ = _fetch_html(url)
        out = []
        for ul in re.findall(r"<[uo]l\b[^>]*>([\s\S]*?)</[uo]l>", txt, flags=re.I)[:limit]:
            items = [_strip_tags(li)[:150] for li in re.findall(r"<li\b[^>]*>([\s\S]*?)</li>", ul, flags=re.I)]
            if items:
                out.append(items[:25])
        return out

    @mcp.tool()
    def res_cr4_extract_products_heuristic(url: str) -> dict[str, Any]:
        """Trich xuat nhanh thong tin san pham tu JSON-LD Product hoac Meta/Gia/Anh tren 1 trang web."""
        txt, code, _ = _fetch_html(url)
        ld_products = []
        for m in re.findall(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>([\s\S]*?)</script>', txt, flags=re.I):
            try:
                obj = json.loads(m.strip())
                items = obj if isinstance(obj, list) else [obj]
                for it in items:
                    if isinstance(it, dict) and str(it.get("@type", "")).lower() == "product":
                        ld_products.append({"name": it.get("name"), "image": it.get("image"), "offers": it.get("offers")})
            except Exception:
                pass
        prices = sorted(set(re.findall(r"(?:\$|€|£|¥)\s?\d[\d,.]*|\d[\d,.]*\s?(?:VND|VNĐ|USD|EUR|đ)", _strip_tags(txt))))[:15]
        imgs = [urljoin(url, m) for m in re.findall(r'<img[^>]+src=["\']([^"\']+)["\']', txt, flags=re.I) if not m.startswith("data:")][:15]
        return {"url": url, "status": code, "jsonld_products": ld_products[:15], "prices": prices, "images": imgs}

    @mcp.tool()
    def res_cr4_fetch_sitemap_urls(base_url: str, limit: int = 50) -> list[str]:
        """Doc /sitemap.xml cua website de liet ke danh sach URL trang con."""
        u = base_url.rstrip("/") + "/sitemap.xml" if not base_url.endswith(".xml") else base_url
        txt, _, _ = _fetch_html(u)
        root = ET.fromstring(txt)
        return [el.text.strip() for el in root.iter() if el.tag.endswith("loc") and el.text][:limit]

    @mcp.tool()
    def res_cr4_fetch_robots_txt(base_url: str) -> str:
        """Doc file /robots.txt cua website."""
        u = base_url.rstrip("/") + "/robots.txt"
        txt, _, _ = _fetch_html(u)
        return txt[:5000]

    @mcp.tool()
    def res_cr4_check_url_status(url: str) -> dict[str, Any]:
        """Kiem tra ma trang thai HTTP, URL dich va Content-Type cua 1 link."""
        r = requests.head(url, headers=UA, timeout=10, allow_redirects=True)
        return {"url": url, "final_url": r.url, "status": r.status_code, "content_type": r.headers.get("Content-Type", "")}

    @mcp.tool()
    def res_cr4_batch_check_urls(urls: list[str]) -> list[dict[str, Any]]:
        """Kiem tra trang thai HTTP hang loat cho toi da 15 URL."""
        out = []
        for u in urls[:15]:
            try:
                r = requests.head(u, headers=UA, timeout=8, allow_redirects=True)
                out.append({"url": u, "status": r.status_code, "ok": 200 <= r.status_code < 400})
            except Exception as e:
                out.append({"url": u, "ok": False, "error": str(e)[:80]})
        return out

    @mcp.tool()
    def res_cr4_follow_redirects(url: str) -> list[dict[str, Any]]:
        """Theo doi chuoi chuyen huong HTTP (301/302) tu URL goc den URL cuoi."""
        r = requests.get(url, headers=UA, timeout=12, allow_redirects=True)
        chain = [{"url": h.url, "status": h.status_code} for h in r.history]
        chain.append({"url": r.url, "status": r.status_code})
        return chain

    @mcp.tool()
    def res_cr4_extract_rss_links(url: str) -> list[str]:
        """Tim cac duong dan RSS/Atom feed khai bao tren trang web."""
        txt, _, _ = _fetch_html(url)
        feeds = re.findall(r'<link[^>]+type=["\']application/(?:rss|atom)\+xml["\'][^>]+href=["\']([^"\']+)["\']', txt, flags=re.I)
        return [urljoin(url, f) for f in feeds]

    @mcp.tool()
    def res_cr4_extract_social_handles(url: str) -> dict[str, list[str]]:
        """Trich xuat lien ket mang xa hoi (GitHub, X, Facebook, YouTube, LinkedIn, Instagram) tu URL."""
        txt, _, _ = _fetch_html(url)
        nets = ["github.com", "twitter.com", "x.com", "facebook.com", "youtube.com", "linkedin.com", "instagram.com", "tiktok.com"]
        out: dict[str, list[str]] = {}
        for h in re.findall(r'href=["\'](https?://[^"\']+)["\']', txt, flags=re.I):
            for n in nets:
                if n in h.lower():
                    out.setdefault(n, []).append(h)
        return {k: sorted(set(v))[:8] for k, v in out.items()}

    @mcp.tool()
    def res_cr4_extract_canonical(url: str) -> dict[str, Any]:
        """Lay URL canonical khai bao trong <head> cua trang."""
        txt, _, _ = _fetch_html(url)
        m = re.search(r'<link[^>]+rel=["\']canonical["\'][^>]+href=["\']([^"\']+)["\']', txt, flags=re.I)
        return {"url": url, "canonical": urljoin(url, m.group(1)) if m else None}

    @mcp.tool()
    def res_cr4_extract_videos(url: str) -> list[str]:
        """Tim lien ket video (<video>, <source>, YouTube/Vimeo iframe) tren trang."""
        txt, _, _ = _fetch_html(url)
        vids = re.findall(r'(?:src)=["\']([^"\']+(?:\.mp4|\.webm|youtube\.com/embed|vimeo\.com)[^"\']*)["\']', txt, flags=re.I)
        return [urljoin(url, v) for v in sorted(set(vids))][:20]

    @mcp.tool()
    def res_cr4_extract_pdfs(url: str) -> list[str]:
        """Tim tat ca lien ket file .pdf tren 1 trang web."""
        txt, _, _ = _fetch_html(url)
        pdfs = re.findall(r'href=["\']([^"\']+\.pdf(?:\?[^"\']*)?)["\']', txt, flags=re.I)
        return [urljoin(url, p) for p in sorted(set(pdfs))][:30]

    @mcp.tool()
    def res_cr4_extract_nav_menu(url: str) -> list[dict[str, str]]:
        """Crawl cac muc menu dieu huong trong <nav> / <header> cua trang."""
        txt, _, _ = _fetch_html(url)
        nav = re.search(r"<nav\b[^>]*>([\s\S]*?)</nav>", txt, flags=re.I)
        src = nav.group(1) if nav else txt[:8000]
        return [{"text": _strip_tags(m.group(2))[:60], "url": urljoin(url, m.group(1))} for m in re.finditer(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>([\s\S]*?)</a>', src, flags=re.I)][:25]

    @mcp.tool()
    def res_cr4_extract_footer_links(url: str) -> list[dict[str, str]]:
        """Crawl cac lien ket trong khu vuc <footer> cua trang."""
        txt, _, _ = _fetch_html(url)
        ft = re.search(r"<footer\b[^>]*>([\s\S]*?)</footer>", txt, flags=re.I)
        if not ft:
            return []
        return [{"text": _strip_tags(m.group(2))[:60], "url": urljoin(url, m.group(1))} for m in re.finditer(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>([\s\S]*?)</a>', ft.group(1), flags=re.I)][:30]

    @mcp.tool()
    def res_cr4_extract_faq_pairs(url: str) -> list[dict[str, str]]:
        """Trich xuat cap cau hoi/tra loi FAQ tu the <details><summary> tren trang."""
        txt, _, _ = _fetch_html(url)
        out = []
        for det in re.findall(r"<details\b[^>]*>([\s\S]*?)</details>", txt, flags=re.I)[:20]:
            sm = re.search(r"<summary\b[^>]*>([\s\S]*?)</summary>", det, flags=re.I)
            if sm:
                q = _strip_tags(sm.group(1))
                a = _strip_tags(det.replace(sm.group(0), ""))
                out.append({"q": q[:150], "a": a[:300]})
        return out

    @mcp.tool()
    def res_cr4_extract_schema_types(url: str) -> list[str]:
        """Liet ke cac loai schema.org (@type) duoc trang web su dung."""
        txt, _, _ = _fetch_html(url)
        return sorted(set(re.findall(r'"@type"\s*:\s*"([^"]+)"', txt)))[:30]

    @mcp.tool()
    def res_cr4_crawl_internal_shallow(start_url: str, max_pages: int = 4) -> list[dict[str, Any]]:
        """Crawl nong (1 tang) toi da max_pages trang con cung ten mien tu start_url."""
        host = urlparse(start_url).hostname
        txt, code, _ = _fetch_html(start_url)
        links = [urljoin(start_url, h) for h in re.findall(r'href=["\']([^"\']+)["\']', txt, flags=re.I)]
        same = []
        seen = {start_url}
        for l in links:
            if urlparse(l).hostname == host and l not in seen and not l.endswith((".png", ".jpg", ".css", ".js", ".pdf")):
                seen.add(l)
                same.append(l)
                if len(same) >= max(1, min(max_pages - 1, 5)):
                    break
        pages = [{"url": start_url, "status": code, "chars": len(_strip_tags(txt))}]
        for u in same:
            try:
                t2, c2, _ = _fetch_html(u, timeout=10)
                pages.append({"url": u, "status": c2, "chars": len(_strip_tags(t2))})
            except Exception as e:
                pages.append({"url": u, "error": str(e)[:80]})
        return pages

    @mcp.tool()
    def res_cr4_search_keyword_in_url(url: str, keyword: str) -> dict[str, Any]:
        """Tim tu khoa trong noi dung trang web va tra ve so lan xuat hien + trich doan."""
        txt, _, _ = _fetch_html(url)
        plain = _strip_tags(txt)
        matches = [m.start() for m in re.finditer(re.escape(keyword), plain, flags=re.I)]
        snippets = [plain[max(0, i - 60) : i + len(keyword) + 100] for i in matches[:8]]
        return {"url": url, "keyword": keyword, "hits": len(matches), "snippets": snippets}

    @mcp.tool()
    def res_cr4_compare_two_pages(url_a: str, url_b: str) -> dict[str, Any]:
        """So sanh nhanh 2 trang web (title, do dai van ban, so link, so anh)."""
        ta, ca, _ = _fetch_html(url_a)
        tb, cb, _ = _fetch_html(url_b)
        return {
            "a": {"url": url_a, "status": ca, "words": len(_strip_tags(ta).split()), "imgs": len(re.findall(r"<img\b", ta, flags=re.I))},
            "b": {"url": url_b, "status": cb, "words": len(_strip_tags(tb).split()), "imgs": len(re.findall(r"<img\b", tb, flags=re.I))},
        }

    @mcp.tool()
    def res_cr4_page_word_stats(url: str) -> dict[str, Any]:
        """Thong ke so tu, so ky tu va top 10 tu khoa xuat hien nhieu nhat tren trang web."""
        from collections import Counter
        txt, _, _ = _fetch_html(url)
        plain = _strip_tags(txt)
        words = re.findall(r"[a-zA-Z0-9]{4,}", plain.lower())
        return {"url": url, "total_words": len(plain.split()), "top_words": Counter(words).most_common(10)}

    @mcp.tool()
    def res_cr4_detect_tech_headers(url: str) -> dict[str, str]:
        """Kiem tra HTTP Response Headers (server, x-powered-by, cache-control, content-type) cua 1 trang web."""
        r = requests.head(url, headers=UA, timeout=10, allow_redirects=True)
        keys = ["Server", "X-Powered-By", "Content-Type", "Cache-Control", "CF-RAY", "X-Vercel-Id"]
        return {k: r.headers.get(k, "") for k in keys if r.headers.get(k)}

    @mcp.tool()
    def res_cr4_dummyjson_products_search(query: str = "shoes", limit: int = 12) -> list[dict[str, Any]]:
        """Lay du lieu san pham THAT (ten, gia, mo ta, rating, anh thumbnail) tu API cong khai DummyJSON (khong can API key)."""
        d = _fetch_json("https://dummyjson.com/products/search", {"q": query, "limit": max(1, min(limit, 30))})
        return [{"id": p.get("id"), "title": p.get("title"), "brand": p.get("brand"), "category": p.get("category"), "price": p.get("price"), "rating": p.get("rating"), "thumbnail": p.get("thumbnail"), "description": (p.get("description") or "")[:160]} for p in d.get("products", [])]

    @mcp.tool()
    def res_cr4_dummyjson_products_category(category: str = "mens-shoes", limit: int = 12) -> list[dict[str, Any]]:
        """Lay danh sach san pham theo danh muc (VD: mens-shoes, womens-shoes, smartphones, laptops) tu DummyJSON."""
        d = _fetch_json(f"https://dummyjson.com/products/category/{quote(category)}", {"limit": max(1, min(limit, 30))})
        return [{"id": p.get("id"), "title": p.get("title"), "brand": p.get("brand"), "price": p.get("price"), "rating": p.get("rating"), "thumbnail": p.get("thumbnail"), "images": (p.get("images") or [])[:3]} for p in d.get("products", [])]

    @mcp.tool()
    def res_cr4_dummyjson_categories() -> list[str]:
        """Liet ke tat ca danh muc san pham co san tren DummyJSON (giay, dien thoai, laptop, thoi trang...)."""
        d = _fetch_json("https://dummyjson.com/products/category-list")
        return d[:60] if isinstance(d, list) else []

    @mcp.tool()
    def res_cr4_fakestore_products(category: str = "", limit: int = 12) -> list[dict[str, Any]]:
        """Lay du lieu san pham (ten, gia, anh, danh gia) tu FakeStoreAPI cong khai."""
        url = f"https://fakestoreapi.com/products/category/{quote(category)}" if category else "https://fakestoreapi.com/products"
        d = _fetch_json(url)
        return [{"id": p.get("id"), "title": p.get("title"), "price": p.get("price"), "category": p.get("category"), "image": p.get("image"), "rating": p.get("rating")} for p in (d if isinstance(d, list) else [])[:limit]]

    @mcp.tool()
    def res_cr4_openfoodfacts_search(query: str, limit: int = 10) -> list[dict[str, Any]]:
        """Crawl du lieu thuc pham/do uong that (ten, hang, anh, dinh duong) tu OpenFoodFacts API."""
        d = _fetch_json("https://world.openfoodfacts.org/cgi/search.pl", {"search_terms": query, "search_simple": 1, "action": "process", "json": 1, "page_size": max(1, min(limit, 20))})
        return [{"name": p.get("product_name"), "brands": p.get("brands"), "image": p.get("image_front_small_url"), "nutriscore": p.get("nutriscore_grade")} for p in d.get("products", [])]

    @mcp.tool()
    def res_cr4_picsum_image_urls(count: int = 8, width: int = 800, height: int = 600) -> list[str]:
        """Sinh danh sach URL anh chat luong cao mien phi tu Picsum Photos cho giao dien web."""
        return [f"https://picsum.photos/seed/item{i}/{width}/{height}" for i in range(1, max(1, min(count, 30)) + 1)]

    @mcp.tool()
    def res_cr4_wikipedia_crawl_infobox_text(title: str, lang: str = "en") -> dict[str, Any]:
        """Crawl phan tom tat & trich doan dau bai Wikipedia cho 1 chu de."""
        d = _fetch_json(f"https://{lang}.wikipedia.org/api/rest_v1/page/summary/{quote(title.replace(' ', '_'))}")
        return {"title": d.get("title"), "extract": d.get("extract"), "thumbnail": d.get("thumbnail", {}).get("source")}

    @mcp.tool()
    def res_cr4_github_raw_file_fetch(owner: str, repo: str, path: str, branch: str = "main") -> str:
        """Tai truc tiep noi dung 1 file raw (JSON/MD/code) tu GitHub repository cong khai."""
        txt, _, _ = _fetch_html(f"https://raw.githubusercontent.com/{owner}/{repo}/{branch}/{path.lstrip('/')}")
        return txt[:12000]

    @mcp.tool()
    def res_cr4_hn_crawl_top_with_domains(limit: int = 10) -> list[dict[str, Any]]:
        """Crawl top bai Hacker News kem ten mien goc va diem so."""
        ids = _fetch_json("https://hacker-news.firebaseio.com/v0/topstories.json")[: max(1, min(limit, 15))]
        out = []
        for i in ids:
            it = _fetch_json(f"https://hacker-news.firebaseio.com/v0/item/{i}.json")
            if it:
                u = it.get("url") or ""
                out.append({"title": it.get("title"), "domain": urlparse(u).hostname or "news.ycombinator.com", "score": it.get("score"), "url": u})
        return out

    @mcp.tool()
    def res_cr4_reddit_crawl_posts_with_images(subreddit: str = "sneakers", limit: int = 10) -> list[dict[str, Any]]:
        """Crawl cac bai dang moi nhat co anh/link tu 1 subreddit cong khai (VD: sneakers, webdev, technology)."""
        d = _fetch_json(f"https://www.reddit.com/r/{quote(subreddit)}/hot.json", {"limit": max(1, min(limit, 20))})
        return [{"title": c["data"].get("title"), "score": c["data"].get("score"), "url": c["data"].get("url"), "thumbnail": c["data"].get("thumbnail")} for c in d.get("data", {}).get("children", [])]

    @mcp.tool()
    def res_cr4_devto_crawl_by_keyword(tag: str = "webdev", limit: int = 10) -> list[dict[str, Any]]:
        """Crawl bai viet cong nghe moi kem anh bia va tac gia tu Dev.to."""
        d = _fetch_json("https://dev.to/api/articles", {"tag": tag, "per_page": max(1, min(limit, 20))})
        return [{"title": a.get("title"), "author": a.get("user", {}).get("name"), "cover": a.get("cover_image"), "url": a.get("url")} for a in d]

    @mcp.tool()
    def res_cr4_arxiv_crawl_abstracts(query: str, limit: int = 6) -> list[dict[str, str]]:
        """Crawl tieu de, tac gia va tom tat (abstract) bai bao arXiv theo tu khoa."""
        txt, _, _ = _fetch_html(f"http://export.arxiv.org/api/query?search_query=all:{quote_plus(query)}&max_results={max(1, min(limit, 15))}")
        root = ET.fromstring(txt)
        ns = {"a": "http://www.w3.org/2005/Atom"}
        return [{"title": _strip_tags(e.findtext("a:title", "", ns) or ""), "summary": _strip_tags(e.findtext("a:summary", "", ns) or "")[:500], "id": e.findtext("a:id", "", ns) or ""} for e in root.findall("a:entry", ns)]

    @mcp.tool()
    def res_cr4_openmeteo_cities_weather_batch(cities: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Crawl thoi tiet hien tai cho nhieu thanh pho [{name, lat, lon}] cung luc."""
        out = []
        for c in cities[:8]:
            d = _fetch_json("https://api.open-meteo.com/v1/forecast", {"latitude": c["lat"], "longitude": c["lon"], "current_weather": "true"})
            out.append({"name": c.get("name"), "weather": d.get("current_weather")})
        return out

    @mcp.tool()
    def res_cr4_save_crawled_json(data_json: str, output_path: str) -> dict[str, Any]:
        """Luu du lieu JSON da crawl xuong file cuc bo de frontend/backend su dung."""
        obj = json.loads(data_json)
        p = Path(output_path).expanduser().resolve()
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")
        return {"saved_to": str(p), "type": type(obj).__name__}

    @mcp.tool()
    def res_cr4_crawl_and_save_dataset(query: str, output_json: str, max_pages: int = 3) -> dict[str, Any]:
        """Tu dong tim kiem, crawl trang cong khai theo query va luu ket qua ra file JSON."""
        rows = res_cr4_auto_search_and_crawl(query, max_pages=max_pages)
        p = Path(output_json).expanduser().resolve()
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
        return {"query": query, "pages_crawled": len(rows), "saved_to": str(p)}

    @mcp.tool()
    def res_cr4_extract_breadcrumbs(url: str) -> list[str]:
        """Crawl thanh dieu huong Breadcrumb (JSON-LD BreadcrumbList hoac nav) tu URL."""
        txt, _, _ = _fetch_html(url)
        names = re.findall(r'"@type"\s*:\s*"ListItem"[\s\S]*?"name"\s*:\s*"([^"]+)"', txt)
        return names[:15]
