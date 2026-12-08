"""Research v6 Deep Web Crawl, Structured Extraction & Dataset Builder Tools (50 tools, prefix res_cr6_)."""

import json
import re
from html import unescape
from urllib.parse import urljoin, urlparse
import requests

_UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}


def _safe_get(url: str, timeout: int = 12) -> tuple[int, str]:
    try:
        r = requests.get(url, headers=_UA, timeout=timeout)
        return r.status_code, r.text
    except Exception as e:
        return 0, f"[ERROR] {e}"


def register_crawl_deep_extract_tools(mcp):
    """Register 50 deep crawling, structured HTML/JSON-LD extraction, and dataset normalization tools."""

    # --- 1..15: Structured HTML & Metadata Extractors ---
    @mcp.tool()
    def res_cr6_extract_jsonld(url: str) -> str:
        """Fetch a webpage and extract all embedded Schema.org JSON-LD blocks (Product, Article, FAQ)."""
        code, html = _safe_get(url)
        if code == 0:
            return html
        blocks = re.findall(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', html, re.S | re.I)
        parsed = []
        for b in blocks[:10]:
            try:
                parsed.append(json.loads(b.strip()))
            except Exception:
                pass
        return json.dumps({"url": url, "status": code, "count": len(parsed), "jsonld": parsed}, indent=2)

    @mcp.tool()
    def res_cr6_extract_opengraph(url: str) -> str:
        """Extract OpenGraph (og:*) and Twitter Card meta tags from a URL."""
        code, html = _safe_get(url)
        if code == 0:
            return html
        meta = {}
        for m in re.finditer(r'<meta[^>]+(?:property|name)=["\']((?:og|twitter):[^"\']+)["\'][^>]+content=["\']([^"\']*)["\']', html, re.I):
            meta[m.group(1)] = unescape(m.group(2))
        return json.dumps({"url": url, "meta": meta}, indent=2)

    @mcp.tool()
    def res_cr6_extract_images(url: str, limit: int = 30) -> str:
        """Extract resolved absolute image URLs and alt texts from a webpage."""
        code, html = _safe_get(url)
        if code == 0:
            return html
        imgs = []
        for m in re.finditer(r'<img[^>]+src=["\']([^"\']+)["\'][^>]*>', html, re.I):
            src = urljoin(url, m.group(1))
            alt_m = re.search(r'alt=["\']([^"\']*)["\']', m.group(0), re.I)
            imgs.append({"src": src, "alt": unescape(alt_m.group(1)) if alt_m else ""})
            if len(imgs) >= limit:
                break
        return json.dumps({"url": url, "count": len(imgs), "images": imgs}, indent=2)

    @mcp.tool()
    def res_cr6_extract_prices(html_or_text: str) -> str:
        """Extract USD, EUR, and VND currency prices from raw text or HTML."""
        patterns = [
            r"\$\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})?",
            r"€\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})?",
            r"\d{1,3}(?:[.,]\d{3})+\s?(?:₫|đ|VND|vnd)",
        ]
        found = []
        for p in patterns:
            found.extend(re.findall(p, html_or_text))
        return json.dumps({"count": len(found), "prices": found[:50]})

    @mcp.tool()
    def res_cr6_extract_links_by_domain(url: str, same_domain_only: bool = True, limit: int = 50) -> str:
        """Extract hyperlinks from a URL with optional same-domain filtering."""
        code, html = _safe_get(url)
        if code == 0:
            return html
        host = urlparse(url).netloc
        links = []
        for href in re.findall(r'href=["\']([^"\'#]+)["\']', html, re.I):
            full = urljoin(url, href)
            if not full.startswith(("http://", "https://")):
                continue
            if same_domain_only and urlparse(full).netloc != host:
                continue
            if full not in links:
                links.append(full)
            if len(links) >= limit:
                break
        return json.dumps({"url": url, "count": len(links), "links": links}, indent=2)

    @mcp.tool()
    def res_cr6_extract_headings(url: str) -> str:
        """Extract H1-H3 heading outline from a webpage."""
        code, html = _safe_get(url)
        if code == 0:
            return html
        out = []
        for m in re.finditer(r'<(h[1-3])[^>]*>(.*?)</\1>', html, re.S | re.I):
            txt = re.sub(r'<[^>]+>', '', m.group(2)).strip()
            if txt:
                out.append({"tag": m.group(1).lower(), "text": unescape(txt)})
        return json.dumps({"url": url, "headings": out[:40]}, indent=2)

    @mcp.tool()
    def res_cr6_extract_tables_html(html: str) -> str:
        """Parse HTML <table> elements into JSON lists of row arrays."""
        tables = []
        for tbl in re.findall(r'<table[^>]*>(.*?)</table>', html, re.S | re.I)[:5]:
            rows = []
            for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', tbl, re.S | re.I):
                cells = [unescape(re.sub(r'<[^>]+>', '', c).strip()) for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, re.S | re.I)]
                if cells:
                    rows.append(cells)
            if rows:
                tables.append(rows)
        return json.dumps({"tables_found": len(tables), "tables": tables}, indent=2)

    @mcp.tool()
    def res_cr6_extract_emails_phones(text: str) -> str:
        """Extract unique email addresses and phone numbers from crawled text."""
        emails = sorted(set(re.findall(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', text)))
        phones = sorted(set(re.findall(r'(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,4}\)?[\s.-]?)\d{3}[\s.-]?\d{3,4}', text)))
        return json.dumps({"emails": emails[:30], "phones": phones[:30]}, indent=2)

    @mcp.tool()
    def res_cr6_extract_rss_items(feed_url: str, limit: int = 15) -> str:
        """Fetch and parse an RSS/Atom XML feed into structured title/link/date records."""
        code, xml = _safe_get(feed_url)
        if code == 0:
            return xml
        items = []
        for blk in re.findall(r'<item>(.*?)</item>', xml, re.S | re.I)[:limit]:
            t = re.search(r'<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</title>', blk, re.S | re.I)
            l = re.search(r'<link>(.*?)</link>', blk, re.S | re.I)
            d = re.search(r'<pubDate>(.*?)</pubDate>', blk, re.S | re.I)
            items.append({"title": unescape(t.group(1).strip()) if t else "", "link": l.group(1).strip() if l else "", "date": d.group(1).strip() if d else ""})
        return json.dumps({"feed": feed_url, "count": len(items), "items": items}, indent=2)

    @mcp.tool()
    def res_cr6_parse_sitemap_urls(sitemap_url: str, limit: int = 50) -> str:
        """Fetch a sitemap.xml URL and return discovered page URLs."""
        code, xml = _safe_get(sitemap_url)
        if code == 0:
            return xml
        locs = re.findall(r'<loc>(.*?)</loc>', xml, re.I)[:limit]
        return json.dumps({"sitemap": sitemap_url, "count": len(locs), "urls": locs}, indent=2)

    @mcp.tool()
    def res_cr6_check_robots_txt(base_url: str) -> str:
        """Fetch and parse robots.txt disallow rules and sitemap directives for a domain."""
        p = urlparse(base_url)
        rurl = f"{p.scheme or 'https'}://{p.netloc}/robots.txt"
        code, txt = _safe_get(rurl)
        if code != 200:
            return json.dumps({"url": rurl, "status": code, "disallows": [], "sitemaps": []})
        dis = [l.split(":", 1)[1].strip() for l in txt.splitlines() if l.lower().startswith("disallow:")]
        smaps = [l.split(":", 1)[1].strip() for l in txt.splitlines() if l.lower().startswith("sitemap:")]
        return json.dumps({"url": rurl, "disallows": dis[:30], "sitemaps": smaps[:10]}, indent=2)

    @mcp.tool()
    def res_cr6_strip_html_clean(html: str, max_chars: int = 4000) -> str:
        """Strip scripts, styles, and tags from HTML to produce clean readable plain text."""
        cleaned = re.sub(r'<(script|style|noscript)[^>]*>.*?</\1>', ' ', html, flags=re.S | re.I)
        cleaned = re.sub(r'<[^>]+>', ' ', cleaned)
        cleaned = re.sub(r'\s+', ' ', unescape(cleaned)).strip()
        return cleaned[:max_chars]

    @mcp.tool()
    def res_cr6_detect_tech_stack(url: str) -> str:
        """Fingerprint frontend frameworks/CDNs (React, Next.js, Vue, Tailwind, Shopify, WordPress) from HTML."""
        code, html = _safe_get(url)
        if code == 0:
            return html
        low = html.lower()
        sigs = {
            "nextjs": "__next" in low,
            "react": "react" in low or "data-reactroot" in low,
            "vue": "__nuxt" in low or "data-v-" in low,
            "tailwind": "tailwindcss" in low,
            "shopify": "cdn.shopify.com" in low,
            "wordpress": "wp-content" in low,
            "bootstrap": "bootstrap" in low,
        }
        return json.dumps({"url": url, "detected": [k for k, v in sigs.items() if v]}, indent=2)

    @mcp.tool()
    def res_cr6_extract_canonical_url(url: str) -> str:
        """Extract canonical link and page title from a URL."""
        code, html = _safe_get(url)
        if code == 0:
            return html
        t = re.search(r'<title[^>]*>(.*?)</title>', html, re.S | re.I)
        c = re.search(r'<link[^>]+rel=["\']canonical["\'][^>]+href=["\']([^"\']+)["\']', html, re.I)
        return json.dumps({"url": url, "title": unescape(t.group(1).strip()) if t else "", "canonical": c.group(1) if c else url})

    @mcp.tool()
    def res_cr6_http_head_probe(url: str) -> str:
        """Perform an HTTP HEAD probe to inspect status code, content-type, and content-length."""
        try:
            r = requests.head(url, headers=_UA, allow_redirects=True, timeout=8)
            return json.dumps({"url": r.url, "status": r.status_code, "content_type": r.headers.get("Content-Type", ""), "content_length": r.headers.get("Content-Length", "")})
        except Exception as e:
            return json.dumps({"url": url, "error": str(e)})

    # --- 16..35: Open Public Data APIs (E-Commerce, Books, Recipes, Jobs, Crypto, News, Movies) ---
    @mcp.tool()
    def res_cr6_fetch_dummyjson_category(category: str = "mens-shoes", limit: int = 15) -> str:
        """Fetch real structured product data (title, price, brand, rating, images) from DummyJSON open catalog."""
        code, body = _safe_get(f"https://dummyjson.com/products/category/{category}?limit={limit}")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}", "category": category})

    @mcp.tool()
    def res_cr6_fetch_dummyjson_search(query: str = "shoes", limit: int = 15) -> str:
        """Search DummyJSON open product catalog by keyword."""
        from urllib.parse import quote
        code, body = _safe_get(f"https://dummyjson.com/products/search?q={quote(query)}&limit={limit}")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr6_fetch_fakestore_products(category: str = "") -> str:
        """Fetch structured e-commerce catalog items from FakeStoreAPI."""
        url = f"https://fakestoreapi.com/products/category/{category}" if category else "https://fakestoreapi.com/products"
        code, body = _safe_get(url)
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr6_fetch_platzi_products(offset: int = 0, limit: int = 15) -> str:
        """Fetch structured fashion/electronics products from Platzi Fake Store API."""
        code, body = _safe_get(f"https://api.escuelajs.co/api/v1/products?offset={offset}&limit={limit}")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr6_fetch_openlibrary_books(query: str = "python", limit: int = 10) -> str:
        """Fetch real book metadata (title, author, year, cover) from OpenLibrary Search API."""
        from urllib.parse import quote
        code, body = _safe_get(f"https://openlibrary.org/search.json?q={quote(query)}&limit={limit}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        docs = json.loads(body).get("docs", [])
        out = [{"title": d.get("title"), "author": (d.get("author_name") or [""])[0], "year": d.get("first_publish_year"), "cover_id": d.get("cover_i")} for d in docs]
        return json.dumps(out, indent=2)

    @mcp.tool()
    def res_cr6_fetch_mealdb_recipes(query: str = "chicken") -> str:
        """Fetch real recipe & food catalog items from TheMealDB open API."""
        from urllib.parse import quote
        code, body = _safe_get(f"https://www.themealdb.com/api/json/v1/1/search.php?s={quote(query)}")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr6_fetch_remotive_jobs(category: str = "software-dev", limit: int = 15) -> str:
        """Fetch live remote job listings from Remotive public API."""
        code, body = _safe_get(f"https://remotive.com/api/remote-jobs?category={category}&limit={limit}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        jobs = json.loads(body).get("jobs", [])[:limit]
        return json.dumps([{"title": j.get("title"), "company": j.get("company_name"), "location": j.get("candidate_required_location"), "salary": j.get("salary"), "url": j.get("url")} for j in jobs], indent=2)

    @mcp.tool()
    def res_cr6_fetch_hn_top_stories(limit: int = 10) -> str:
        """Fetch top tech news stories from Hacker News Firebase API."""
        code, body = _safe_get("https://hacker-news.firebaseio.com/v0/topstories.json")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        ids = json.loads(body)[:limit]
        stories = []
        for sid in ids:
            c, b = _safe_get(f"https://hacker-news.firebaseio.com/v0/item/{sid}.json", timeout=6)
            if c == 200:
                it = json.loads(b)
                stories.append({"id": sid, "title": it.get("title"), "score": it.get("score"), "url": it.get("url")})
        return json.dumps(stories, indent=2)

    @mcp.tool()
    def res_cr6_fetch_coingecko_markets(limit: int = 15) -> str:
        """Fetch live top cryptocurrency market prices & 24h changes from CoinGecko public API."""
        code, body = _safe_get(f"https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page={limit}&page=1")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr6_fetch_restcountries(region: str = "asia") -> str:
        """Fetch country profiles (name, capital, population, currency, flag) from REST Countries API."""
        code, body = _safe_get(f"https://restcountries.com/v3.1/region/{region}?fields=name,capital,population,flags")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr6_fetch_devto_articles(tag: str = "webdev", limit: int = 10) -> str:
        """Fetch latest developer blog articles by tag from DEV.to public API."""
        code, body = _safe_get(f"https://dev.to/api/articles?tag={tag}&per_page={limit}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        arts = json.loads(body)
        return json.dumps([{"title": a.get("title"), "url": a.get("url"), "reactions": a.get("positive_reactions_count"), "cover": a.get("cover_image")} for a in arts], indent=2)

    @mcp.tool()
    def res_cr6_fetch_tvmaze_shows(query: str = "tech") -> str:
        """Fetch TV/movie metadata from TVMaze public API."""
        from urllib.parse import quote
        code, body = _safe_get(f"https://api.tvmaze.com/search/shows?q={quote(query)}")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr6_fetch_wikipedia_summary(topic: str) -> str:
        """Fetch clean Wikipedia REST summary and thumbnail for any topic."""
        from urllib.parse import quote
        code, body = _safe_get(f"https://en.wikipedia.org/api/rest_v1/page/summary/{quote(topic.replace(' ', '_'))}")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr6_fetch_github_trending_repos(query: str = "fastapi", limit: int = 10) -> str:
        """Search top-starred GitHub repositories via public GitHub Search API."""
        from urllib.parse import quote
        code, body = _safe_get(f"https://api.github.com/search/repositories?q={quote(query)}&sort=stars&per_page={limit}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        items = json.loads(body).get("items", [])
        return json.dumps([{"name": r["full_name"], "stars": r["stargazers_count"], "desc": r.get("description"), "url": r["html_url"]} for r in items], indent=2)

    @mcp.tool()
    def res_cr6_fetch_spaceflight_news(limit: int = 10) -> str:
        """Fetch latest space & science news articles from Spaceflight News API."""
        code, body = _safe_get(f"https://api.spaceflightnewsapi.net/v4/articles/?limit={limit}")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr6_fetch_openfoodfacts_search(query: str = "coffee", limit: int = 10) -> str:
        """Search food & beverage product catalog from OpenFoodFacts public API."""
        from urllib.parse import quote
        code, body = _safe_get(f"https://world.openfoodfacts.org/cgi/search.pl?search_terms={quote(query)}&search_simple=1&action=process&json=1&page_size={limit}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        prods = json.loads(body).get("products", [])
        return json.dumps([{"name": p.get("product_name"), "brand": p.get("brands"), "image": p.get("image_url")} for p in prods], indent=2)

    @mcp.tool()
    def res_cr6_fetch_itunes_media(term: str = "podcast", limit: int = 10) -> str:
        """Search music, podcasts, or apps via Apple iTunes Search public API."""
        from urllib.parse import quote
        code, body = _safe_get(f"https://itunes.apple.com/search?term={quote(term)}&limit={limit}")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr6_fetch_npm_package_info(package_name: str = "tailwindcss") -> str:
        """Fetch latest version, description, and repo metadata from npm registry."""
        code, body = _safe_get(f"https://registry.npmjs.org/{package_name}/latest")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr6_fetch_pypi_package_info(package_name: str = "fastapi") -> str:
        """Fetch latest release version and summary of a Python package from PyPI JSON API."""
        code, body = _safe_get(f"https://pypi.org/pypi/{package_name}/json")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        info = json.loads(body).get("info", {})
        return json.dumps({"name": info.get("name"), "version": info.get("version"), "summary": info.get("summary"), "home_page": info.get("home_page")}, indent=2)

    @mcp.tool()
    def res_cr6_fetch_random_users(count: int = 10) -> str:
        """Fetch realistic demo user profiles (name, email, avatar) from RandomUser API."""
        code, body = _safe_get(f"https://randomuser.me/api/?results={count}")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    # --- 36..50: Dataset Normalization, Deduplication & Seeding Builders ---
    @mcp.tool()
    def res_cr6_normalize_product_catalog(raw_json: str) -> str:
        """Normalize heterogeneous crawled product JSON into uniform {name, brand, category, price, rating, image_url, description} records."""
        data = json.loads(raw_json)
        items = data.get("products", data) if isinstance(data, dict) else data
        norm = []
        for x in items:
            imgs = x.get("images") or []
            img = x.get("thumbnail") or x.get("image") or x.get("image_url") or (imgs[0] if imgs else "")
            norm.append({
                "name": x.get("title") or x.get("name") or "Product",
                "brand": x.get("brand") or "Studio",
                "category": x.get("category") if isinstance(x.get("category"), str) else (x.get("category", {}).get("name", "General") if isinstance(x.get("category"), dict) else "General"),
                "price": float(x.get("price") or 0),
                "rating": float(x.get("rating", {}).get("rate", 4.7) if isinstance(x.get("rating"), dict) else (x.get("rating") or 4.7)),
                "image_url": img,
                "description": x.get("description") or "",
            })
        return json.dumps(norm, indent=2)

    @mcp.tool()
    def res_cr6_dedupe_records_by_key(records_json: str, key: str = "name") -> str:
        """Deduplicate a JSON array of crawled records by a specified field."""
        rows = json.loads(records_json)
        seen, out = set(), []
        for r in rows:
            val = str(r.get(key, "")).strip().lower()
            if val and val not in seen:
                seen.add(val)
                out.append(r)
        return json.dumps({"before": len(rows), "after": len(out), "items": out}, indent=2)

    @mcp.tool()
    def res_cr6_filter_valid_image_urls(records_json: str, img_key: str = "image_url") -> str:
        """Keep only crawled records with valid http(s) image URLs."""
        rows = json.loads(records_json)
        valid = [r for r in rows if str(r.get(img_key, "")).startswith(("http://", "https://"))]
        return json.dumps({"kept": len(valid), "dropped": len(rows) - len(valid), "items": valid}, indent=2)

    @mcp.tool()
    def res_cr6_convert_prices_currency(records_json: str, rate: float = 25400.0, price_key: str = "price") -> str:
        """Multiply crawled product prices by an exchange rate (e.g., USD -> VND)."""
        rows = json.loads(records_json)
        for r in rows:
            if price_key in r:
                r[price_key] = round(float(r[price_key]) * rate, 2)
        return json.dumps(rows, indent=2)

    @mcp.tool()
    def res_cr6_generate_seed_py_from_json(records_json: str, table: str = "products") -> str:
        """Generate a ready-to-run seed.py script from normalized JSON records."""
        rows = json.loads(records_json)
        return (
            "import json, sqlite3\n\n"
            f"DATA = {json.dumps(rows, indent=2)}\n\n"
            "def init_db(db_path: str = 'store.db'):\n"
            "    conn = sqlite3.connect(db_path)\n"
            f"    conn.execute('CREATE TABLE IF NOT EXISTS {table} (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, brand TEXT, category TEXT, price REAL, rating REAL, image_url TEXT, description TEXT)')\n"
            f"    if conn.execute('SELECT COUNT(*) FROM {table}').fetchone()[0] == 0:\n"
            f"        for x in DATA:\n"
            f"            conn.execute('INSERT INTO {table} (name, brand, category, price, rating, image_url, description) VALUES (?,?,?,?,?,?,?)', (x['name'], x.get('brand',''), x.get('category','General'), x['price'], x.get('rating',4.8), x.get('image_url',''), x.get('description','')))\n"
            "        conn.commit()\n"
            "    conn.close()\n\n"
            "if __name__ == '__main__': init_db()\n"
        )

    @mcp.tool()
    def res_cr6_records_to_csv(records_json: str) -> str:
        """Convert a JSON array of crawled records into CSV text."""
        import csv, io
        rows = json.loads(records_json)
        if not rows:
            return ""
        buf = io.StringIO()
        w = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
        return buf.getvalue()

    @mcp.tool()
    def res_cr6_records_to_markdown_table(records_json: str, columns: str = "") -> str:
        """Render crawled JSON records as a clean GitHub-flavored Markdown table."""
        rows = json.loads(records_json)
        if not rows:
            return "(empty)"
        cols = [c.strip() for c in columns.split(",") if c.strip()] if columns else list(rows[0].keys())[:6]
        hdr = "| " + " | ".join(cols) + " |\n| " + " | ".join(["---"] * len(cols)) + " |"
        body = "\n".join("| " + " | ".join(str(r.get(c, "")).replace("\n", " ")[:60] for c in cols) + " |" for r in rows[:30])
        return hdr + "\n" + body

    @mcp.tool()
    def res_cr6_price_stats_summary(records_json: str, price_key: str = "price") -> str:
        """Compute min, max, median, and mean price statistics on crawled product data."""
        import statistics
        vals = [float(r[price_key]) for r in json.loads(records_json) if price_key in r]
        if not vals:
            return json.dumps({"count": 0})
        return json.dumps({"count": len(vals), "min": min(vals), "max": max(vals), "mean": round(statistics.mean(vals), 2), "median": round(statistics.median(vals), 2)})

    @mcp.tool()
    def res_cr6_category_distribution(records_json: str, cat_key: str = "category") -> str:
        """Count crawled items per category."""
        from collections import Counter
        cnt = Counter(str(r.get(cat_key, "Uncategorized")) for r in json.loads(records_json))
        return json.dumps(dict(cnt.most_common()), indent=2)

    @mcp.tool()
    def res_cr6_keyword_frequency(text: str, top_n: int = 15) -> str:
        """Extract top N meaningful keywords from crawled text."""
        from collections import Counter
        stop = {"the", "and", "for", "with", "that", "this", "from", "are", "was", "have", "your", "you", "not"}
        words = [w for w in re.findall(r'[a-zA-Z]{3,}', text.lower()) if w not in stop]
        return json.dumps(dict(Counter(words).most_common(top_n)), indent=2)

    @mcp.tool()
    def res_cr6_build_crawl_scraper_py(target_url: str, css_selector: str = "article") -> str:
        """Generate a clean BeautifulSoup4 Python scraper script template for any target URL."""
        return (
            "import requests\nfrom bs4 import BeautifulSoup\n\n"
            f"URL = '{target_url}'\n"
            "r = requests.get(URL, headers={'User-Agent': 'Mozilla/5.0'}, timeout=15)\n"
            "soup = BeautifulSoup(r.text, 'html.parser')\n"
            f"items = [el.get_text(' ', strip=True) for el in soup.select('{css_selector}')]\n"
            "print(f'[INFO] Extracted {len(items)} items')\n"
        )

    @mcp.tool()
    def res_cr6_build_async_crawler_py() -> str:
        """Generate an asyncio + httpx concurrent multi-URL crawler template with rate limiting."""
        return (
            "import asyncio, httpx\n\n"
            "async def crawl_many(urls: list[str], concurrency: int = 5) -> list[dict]:\n"
            "    sem = asyncio.Semaphore(concurrency)\n"
            "    async with httpx.AsyncClient(timeout=12, follow_redirects=True) as client:\n"
            "        async def fetch(u):\n"
            "            async with sem:\n"
            "                r = await client.get(u)\n"
            "                return {'url': u, 'status': r.status_code, 'len': len(r.text)}\n"
            "        return await asyncio.gather(*(fetch(u) for u in urls))\n"
        )

    @mcp.tool()
    def res_cr6_url_normalize_batch(urls_json: str) -> str:
        """Normalize and deduplicate a JSON list of URLs (stripping fragments and trailing slashes)."""
        urls = json.loads(urls_json)
        out = []
        for u in urls:
            p = urlparse(u.strip())
            clean = f"{p.scheme}://{p.netloc}{p.path.rstrip('/')}" + (f"?{p.query}" if p.query else "")
            if clean not in out:
                out.append(clean)
        return json.dumps(out, indent=2)

    @mcp.tool()
    def res_cr6_compare_json_datasets(old_json: str, new_json: str, id_key: str = "name") -> str:
        """Diff two crawled JSON snapshots to find added, removed, and unchanged items."""
        old_set = {str(x.get(id_key)) for x in json.loads(old_json)}
        new_set = {str(x.get(id_key)) for x in json.loads(new_json)}
        return json.dumps({"added": sorted(new_set - old_set), "removed": sorted(old_set - new_set), "unchanged": len(old_set & new_set)}, indent=2)

    @mcp.tool()
    def res_cr6_validate_dataset_schema(records_json: str, required_fields: str = "name,price,image_url") -> str:
        """Validate crawled dataset records against a comma-separated list of required fields."""
        req = [f.strip() for f in required_fields.split(",") if f.strip()]
        rows = json.loads(records_json)
        bad = [i for i, r in enumerate(rows) if any(not r.get(f) for f in req)]
        return json.dumps({"total": len(rows), "valid": len(rows) - len(bad), "invalid_indices": bad[:20]})
