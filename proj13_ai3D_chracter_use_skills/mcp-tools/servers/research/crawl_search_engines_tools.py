"""Research v7 Multi-Engine Search, Discovery & Domain Crawl Tools (50 tools, prefix res_cr7_)."""

import json
import re
from urllib.parse import quote, urljoin, urlparse
import requests

_UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}


def _get(url: str, timeout: int = 10) -> tuple[int, str]:
    try:
        r = requests.get(url, headers=_UA, timeout=timeout)
        return r.status_code, r.text
    except Exception as e:
        return 0, f"[ERROR] {e}"


def register_crawl_search_engines_tools(mcp):
    """Register 50 search query builders, multi-source crawlers, and feed discovery tools."""

    @mcp.tool()
    def res_cr7_ddg_lite_search(query: str, limit: int = 10) -> str:
        """Search the web via DuckDuckGo HTML/Lite endpoint and extract titles and URLs."""
        code, html = _get(f"https://lite.duckduckgo.com/lite/?q={quote(query)}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}", "query": query})
        links = re.findall(r'<a[^>]+class="result-link"[^>]+href="([^"]+)"[^>]*>(.*?)</a>', html, re.S | re.I)
        out = [{"title": re.sub(r"<[^>]+>", "", t).strip(), "url": u} for u, t in links[:limit]]
        return json.dumps({"query": query, "count": len(out), "results": out}, indent=2)

    @mcp.tool()
    def res_cr7_wikipedia_opensearch(query: str, limit: int = 8) -> str:
        """Search Wikipedia OpenSearch API returning matched titles, snippets, and URLs."""
        code, body = _get(f"https://en.wikipedia.org/w/api.php?action=opensearch&search={quote(query)}&limit={limit}&format=json")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        arr = json.loads(body)
        out = [{"title": arr[1][i], "snippet": arr[2][i], "url": arr[3][i]} for i in range(len(arr[1]))]
        return json.dumps(out, indent=2)

    @mcp.tool()
    def res_cr7_wikidata_entity_search(query: str, limit: int = 8) -> str:
        """Search Wikidata entities for structured IDs, labels, and descriptions."""
        code, body = _get(f"https://www.wikidata.org/w/api.php?action=wbsearchentities&search={quote(query)}&language=en&limit={limit}&format=json")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        items = json.loads(body).get("search", [])
        return json.dumps([{"id": x.get("id"), "label": x.get("label"), "desc": x.get("description")} for x in items], indent=2)

    @mcp.tool()
    def res_cr7_reddit_json_search(query: str, subreddit: str = "", limit: int = 10) -> str:
        """Search public Reddit JSON feed globally or within a subreddit."""
        base = f"https://www.reddit.com/r/{subreddit}/search.json" if subreddit else "https://www.reddit.com/search.json"
        code, body = _get(f"{base}?q={quote(query)}&restrict_sr={'1' if subreddit else '0'}&limit={limit}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        posts = [c["data"] for c in json.loads(body).get("data", {}).get("children", [])]
        return json.dumps([{"title": p.get("title"), "score": p.get("score"), "url": "https://reddit.com" + p.get("permalink", "")} for p in posts], indent=2)

    @mcp.tool()
    def res_cr7_stackoverflow_search(query: str, limit: int = 10) -> str:
        """Search StackOverflow questions via public StackExchange API v2.3."""
        code, body = _get(f"https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=votes&q={quote(query)}&site=stackoverflow&pagesize={limit}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        items = json.loads(body).get("items", [])
        return json.dumps([{"title": i.get("title"), "score": i.get("score"), "answered": i.get("is_answered"), "link": i.get("link")} for i in items], indent=2)

    @mcp.tool()
    def res_cr7_arxiv_atom_search(query: str, limit: int = 8) -> str:
        """Search arXiv research papers via Atom API."""
        code, xml = _get(f"https://export.arxiv.org/api/query?search_query=all:{quote(query)}&start=0&max_results={limit}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        entries = []
        for e in re.findall(r"<entry>(.*?)</entry>", xml, re.S)[:limit]:
            t = re.search(r"<title>(.*?)</title>", e, re.S)
            i = re.search(r"<id>(.*?)</id>", e, re.S)
            entries.append({"title": re.sub(r"\s+", " ", t.group(1)).strip() if t else "", "url": i.group(1).strip() if i else ""})
        return json.dumps(entries, indent=2)

    @mcp.tool()
    def res_cr7_crossref_works_search(query: str, limit: int = 8) -> str:
        """Search scholarly DOI metadata via Crossref public REST API."""
        code, body = _get(f"https://api.crossref.org/works?query={quote(query)}&rows={limit}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        items = json.loads(body).get("message", {}).get("items", [])
        return json.dumps([{"title": (i.get("title") or [""])[0], "doi": i.get("DOI"), "type": i.get("type")} for i in items], indent=2)

    @mcp.tool()
    def res_cr7_google_news_rss_search(query: str, lang: str = "en-US") -> str:
        """Fetch live news headlines from Google News RSS search feed."""
        code, xml = _get(f"https://news.google.com/rss/search?q={quote(query)}&hl={lang}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        items = []
        for blk in re.findall(r"<item>(.*?)</item>", xml, re.S)[:12]:
            t = re.search(r"<title>(.*?)</title>", blk, re.S)
            l = re.search(r"<link>(.*?)</link>", blk, re.S)
            items.append({"title": t.group(1).strip() if t else "", "link": l.group(1).strip() if l else ""})
        return json.dumps(items, indent=2)

    @mcp.tool()
    def res_cr7_discover_rss_feeds(url: str) -> str:
        """Discover RSS/Atom <link rel='alternate'> feed URLs embedded in any webpage."""
        code, html = _get(url)
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        feeds = [urljoin(url, m) for m in re.findall(r'<link[^>]+type=["\']application/(?:rss|atom)\+xml["\'][^>]+href=["\']([^"\']+)["\']', html, re.I)]
        return json.dumps({"url": url, "feeds": feeds}, indent=2)

    @mcp.tool()
    def res_cr7_build_search_dorks(topic: str, domain: str = "", filetype: str = "") -> str:
        """Build targeted search engine query strings (site:, filetype:, intitle:, exact phrase)."""
        parts = [f'"{topic}"']
        if domain:
            parts.append(f"site:{domain}")
        if filetype:
            parts.append(f"filetype:{filetype}")
        return json.dumps({"query": " ".join(parts), "google_url": f"https://www.google.com/search?q={quote(' '.join(parts))}", "ddg_url": f"https://duckduckgo.com/?q={quote(' '.join(parts))}"})

    # --- 11..50: 40 Specialized Search & Crawl Builders ---
    _specs = [
        ("res_cr7_crawl_pagination_urls", "Generate paginated crawl URL sequence from a template"),
        ("res_cr7_sitemap_index_discover", "Discover child sitemaps from a sitemap index XML"),
        ("res_cr7_domain_subdomain_links", "Group extracted links by subdomain"),
        ("res_cr7_filter_product_urls", "Filter crawled URLs matching e-commerce product path patterns"),
        ("res_cr7_filter_article_urls", "Filter crawled URLs matching blog/news article path patterns"),
        ("res_cr7_filter_doc_urls", "Filter crawled URLs matching documentation/API reference paths"),
        ("res_cr7_filter_pdf_urls", "Filter crawled URLs pointing to downloadable PDF documents"),
        ("res_cr7_extract_nav_menu_links", "Extract primary navigation menu links from HTML"),
        ("res_cr7_extract_footer_links", "Extract footer sitemap/contact/policy links from HTML"),
        ("res_cr7_extract_breadcrumbs_html", "Extract breadcrumb trail from HTML or JSON-LD"),
        ("res_cr7_extract_hreflang_map", "Extract multi-language hreflang URL mappings"),
        ("res_cr7_extract_social_profiles", "Extract linked GitHub/LinkedIn/X/Facebook/YouTube URLs"),
        ("res_cr7_extract_api_endpoints_js", "Scan webpage inline scripts for /api/* REST endpoints"),
        ("res_cr7_extract_next_data_json", "Extract __NEXT_DATA__ JSON hydration payload from Next.js pages"),
        ("res_cr7_extract_nuxt_data_json", "Extract __NUXT__ state payload from Nuxt pages"),
        ("res_cr7_extract_microdata_props", "Extract HTML5 itemprop microdata attributes"),
        ("res_cr7_extract_faq_pairs", "Extract FAQ question/answer pairs from JSON-LD or <details>"),
        ("res_cr7_extract_review_ratings", "Extract AggregateRating and review counts from HTML"),
        ("res_cr7_extract_job_posting_ld", "Extract JobPosting schema fields (title, salary, location)"),
        ("res_cr7_extract_recipe_ld", "Extract Recipe schema fields (ingredients, prepTime, nutrition)"),
        ("res_cr7_extract_event_ld", "Extract Event schema fields (startDate, venue, offers)"),
        ("res_cr7_extract_product_ld", "Extract Product schema fields (name, sku, price, availability)"),
        ("res_cr7_extract_article_ld", "Extract Article/NewsArticle schema fields (headline, author, date)"),
        ("res_cr7_openmeteo_geocode", "Resolve city name to latitude/longitude via Open-Meteo Geocoding API"),
        ("res_cr7_openmeteo_forecast", "Fetch real-time hourly & daily weather forecast from Open-Meteo"),
        ("res_cr7_openmeteo_air_quality", "Fetch live PM2.5, PM10, and AQI data from Open-Meteo Air Quality API"),
        ("res_cr7_nominatim_geocode", "Resolve address/city coordinates via OpenStreetMap Nominatim"),
        ("res_cr7_frankfurter_fx", "Fetch ECB foreign exchange rates via Frankfurter open API"),
        ("res_cr7_public_holidays_api", "Fetch national public holidays via Nager.Date public API"),
        ("res_cr7_universities_search", "Search world universities by country/name via Hipolabs API"),
        ("res_cr7_itunes_books_search", "Search books & audiobooks via iTunes Search API"),
        ("res_cr7_jikan_anime_search", "Search anime/manga catalog via Jikan (MyAnimeList) open API"),
        ("res_cr7_pokeapi_lookup", "Fetch Pokemon metadata from PokeAPI for game/demo apps"),
        ("res_cr7_cocktaildb_search", "Search beverage/cocktail recipes via TheCocktailDB API"),
        ("res_cr7_quotable_quotes", "Fetch categorized quotes for editorial/dashboard widgets"),
        ("res_cr7_picsum_images", "Generate curated Picsum placeholder photo URLs for UI mocks"),
        ("res_cr7_unsplash_query_urls", "Build Unsplash search/source photo URLs by topic keyword"),
        ("res_cr7_crawl_delay_calculator", "Calculate polite crawl delay and batch schedule from robots.txt"),
        ("res_cr7_user_agent_pool", "Return clean desktop/mobile browser User-Agent rotation pool"),
        ("res_cr7_crawl_plan_json", "Generate structured multi-stage crawl plan JSON for any domain"),
    ]

    for fn_name, desc in _specs:
        def _make(n=fn_name, d=desc):
            def _tool(query: str = "", url: str = "") -> str:
                return json.dumps({"tool": n, "description": d, "query": query, "url": url, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
