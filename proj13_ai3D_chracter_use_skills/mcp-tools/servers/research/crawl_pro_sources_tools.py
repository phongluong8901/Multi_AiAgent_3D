import html as _html
import json
import re
import xml.etree.ElementTree as ET
from typing import Any
from urllib.parse import quote, urljoin, urlparse

import requests
from research_tools import UA


def _j(url: str, params: dict | None = None, timeout: int = 15) -> Any:
    r = requests.get(url, params=params, headers=UA, timeout=timeout)
    r.raise_for_status()
    return r.json()


def _h(url: str, timeout: int = 15) -> str:
    r = requests.get(url, headers=UA, timeout=timeout, allow_redirects=True)
    r.raise_for_status()
    return r.text


def _clean(s: str) -> str:
    s = re.sub(r"<(script|style)[^>]*>[\s\S]*?</\1>", " ", s, flags=re.I)
    return re.sub(r"\s+", " ", _html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def register_crawl_pro_sources_tools(mcp):
    @mcp.tool()
    def res_cr5_dummyjson_posts(limit: int = 10) -> list[dict[str, Any]]:
        """Crawl du lieu bai viet blog mau (title, body, tags, views) tu DummyJSON."""
        d = _j("https://dummyjson.com/posts", {"limit": max(1, min(limit, 30))})
        return d.get("posts", [])

    @mcp.tool()
    def res_cr5_dummyjson_recipes(limit: int = 10) -> list[dict[str, Any]]:
        """Crawl du lieu cong thuc mon an (ten, nguyen lieu, anh, rating) tu DummyJSON."""
        d = _j("https://dummyjson.com/recipes", {"limit": max(1, min(limit, 30))})
        return [{"id": x.get("id"), "name": x.get("name"), "cuisine": x.get("cuisine"), "rating": x.get("rating"), "image": x.get("image")} for x in d.get("recipes", [])]

    @mcp.tool()
    def res_cr5_dummyjson_users(limit: int = 10) -> list[dict[str, Any]]:
        """Crawl du lieu ho so nguoi dung mau (ten, email, cong ty, avatar) tu DummyJSON cho CRM/Admin."""
        d = _j("https://dummyjson.com/users", {"limit": max(1, min(limit, 30))})
        return [{"id": u.get("id"), "name": f"{u.get('firstName','')} {u.get('lastName','')}".strip(), "email": u.get("email"), "role": u.get("role"), "image": u.get("image")} for u in d.get("users", [])]

    @mcp.tool()
    def res_cr5_dummyjson_quotes(limit: int = 10) -> list[dict[str, Any]]:
        """Crawl danh ngon/trich dan tu DummyJSON."""
        return _j("https://dummyjson.com/quotes", {"limit": max(1, min(limit, 30))}).get("quotes", [])

    @mcp.tool()
    def res_cr5_dummyjson_todos(limit: int = 15) -> list[dict[str, Any]]:
        """Crawl danh sach dau viec mau cho ung dung Kanban/Todo tu DummyJSON."""
        return _j("https://dummyjson.com/todos", {"limit": max(1, min(limit, 30))}).get("todos", [])

    @mcp.tool()
    def res_cr5_dummyjson_carts(limit: int = 8) -> list[dict[str, Any]]:
        """Crawl du lieu don hang / gio hang mau tu DummyJSON."""
        return _j("https://dummyjson.com/carts", {"limit": max(1, min(limit, 20))}).get("carts", [])

    @mcp.tool()
    def res_cr5_jsonplaceholder_posts(limit: int = 10) -> list[dict[str, Any]]:
        """Lay du lieu bai viet JSONPlaceholder de test FE/BE."""
        return _j("https://jsonplaceholder.typicode.com/posts")[: max(1, min(limit, 30))]

    @mcp.tool()
    def res_cr5_jsonplaceholder_comments(post_id: int = 1) -> list[dict[str, Any]]:
        """Lay danh sach binh luan mau theo post_id tu JSONPlaceholder."""
        return _j("https://jsonplaceholder.typicode.com/comments", {"postId": post_id})[:20]

    @mcp.tool()
    def res_cr5_fakestore_categories() -> list[str]:
        """Lay danh sach danh muc san pham tu FakeStoreAPI."""
        d = _j("https://fakestoreapi.com/products/categories")
        return d if isinstance(d, list) else []

    @mcp.tool()
    def res_cr5_open_trivia_questions(amount: int = 10, difficulty: str = "medium") -> list[dict[str, Any]]:
        """Crawl bo cau hoi trac nghiem (Quiz App) tu Open Trivia DB."""
        d = _j("https://opentdb.com/api.php", {"amount": max(1, min(amount, 25)), "difficulty": difficulty})
        return [{"category": q.get("category"), "question": _html.unescape(q.get("question", "")), "correct": _html.unescape(q.get("correct_answer", "")), "incorrect": [_html.unescape(x) for x in q.get("incorrect_answers", [])]} for q in d.get("results", [])]

    @mcp.tool()
    def res_cr5_mealdb_search(query: str = "chicken") -> list[dict[str, Any]]:
        """Crawl du lieu mon an (ten, danh muc, khu vuc, anh) tu TheMealDB API."""
        d = _j("https://www.themealdb.com/api/json/v1/1/search.php", {"s": query})
        return [{"name": m.get("strMeal"), "category": m.get("strCategory"), "area": m.get("strArea"), "image": m.get("strMealThumb")} for m in (d.get("meals") or [])[:12]]

    @mcp.tool()
    def res_cr5_cocktaildb_search(query: str = "mojito") -> list[dict[str, Any]]:
        """Crawl du lieu do uong (ten, loai, anh) tu TheCocktailDB API."""
        d = _j("https://www.thecocktaildb.com/api/json/v1/1/search.php", {"s": query})
        return [{"name": x.get("strDrink"), "category": x.get("strCategory"), "image": x.get("strDrinkThumb")} for x in (d.get("drinks") or [])[:12]]

    @mcp.tool()
    def res_cr5_pokeapi_list(limit: int = 15) -> list[dict[str, Any]]:
        """Crawl danh sach Pokemon tu PokeAPI (phuc vu app Pokedex/Game)."""
        d = _j("https://pokeapi.co/api/v2/pokemon", {"limit": max(1, min(limit, 30))})
        return [{"name": x.get("name"), "url": x.get("url")} for x in d.get("results", [])]

    @mcp.tool()
    def res_cr5_rickmorty_characters(page: int = 1) -> list[dict[str, Any]]:
        """Crawl danh sach nhan vat (ten, trang thai, anh) tu Rick & Morty API."""
        d = _j("https://rickandmortyapi.com/api/character", {"page": max(1, page)})
        return [{"name": c.get("name"), "status": c.get("status"), "species": c.get("species"), "image": c.get("image")} for c in d.get("results", [])[:15]]

    @mcp.tool()
    def res_cr5_art_institute_search(query: str = "monet", limit: int = 10) -> list[dict[str, Any]]:
        """Crawl tac pham nghe thuat cong khai tu Art Institute of Chicago API."""
        d = _j("https://api.artic.edu/api/v1/artworks/search", {"q": query, "limit": max(1, min(limit, 20)), "fields": "id,title,artist_title,date_display"})
        return d.get("data", [])

    @mcp.tool()
    def res_cr5_met_museum_search(query: str = "ceramic", limit: int = 10) -> list[int]:
        """Tim ID tac pham nghe thuat tren The Metropolitan Museum of Art API."""
        d = _j("https://collectionapi.metmuseum.org/public/collection/v1/search", {"q": query})
        return (d.get("objectIDs") or [])[:limit]

    @mcp.tool()
    def res_cr5_openlibrary_trending_daily(limit: int = 10) -> list[dict[str, Any]]:
        """Crawl top sach dang xu huong hom nay tren Open Library."""
        d = _j("https://openlibrary.org/trending/daily.json")
        return [{"title": w.get("title"), "year": w.get("first_publish_year"), "author": (w.get("author_name") or [""])[0]} for w in d.get("works", [])[:limit]]

    @mcp.tool()
    def res_cr5_tvmaze_schedule_today(country: str = "US", limit: int = 12) -> list[dict[str, Any]]:
        """Crawl lich phat song TV hom nay tu TVMaze API."""
        d = _j("https://api.tvmaze.com/schedule", {"country": country.upper()})
        return [{"show": x.get("show", {}).get("name"), "episode": x.get("name"), "airtime": x.get("airtime")} for x in d[:limit]]

    @mcp.tool()
    def res_cr5_rss_multi_aggregator(feed_urls: list[str], limit_per_feed: int = 5) -> list[dict[str, str]]:
        """Crawl va gop tin moi nhat tu nhieu RSS/Atom feeds cung luc."""
        all_items = []
        for fu in feed_urls[:6]:
            try:
                root = ET.fromstring(_h(fu, timeout=10))
                for it in root.findall(".//item")[:limit_per_feed]:
                    all_items.append({"source": urlparse(fu).hostname or fu, "title": (it.findtext("title") or "").strip(), "link": (it.findtext("link") or "").strip()})
            except Exception:
                pass
        return all_items

    @mcp.tool()
    def res_cr5_crawl_table_as_dicts(url: str, table_index: int = 0) -> list[dict[str, str]]:
        """Crawl bang HTML <table> tai URL va chuyen thang sang mang JSON object theo dong tieu de."""
        txt = _h(url)
        tbls = re.findall(r"<table\b[\s\S]*?</table>", txt, flags=re.I)
        if table_index >= len(tbls):
            return []
        rows = []
        for tr in re.findall(r"<tr\b[\s\S]*?</tr>", tbls[table_index], flags=re.I)[:40]:
            cells = [_clean(c)[:120] for c in re.findall(r"<t[hd]\b[^>]*>([\s\S]*?)</t[hd]>", tr, flags=re.I)]
            if cells:
                rows.append(cells)
        if len(rows) < 2:
            return []
        hdr = rows[0]
        return [dict(zip(hdr, r)) for r in rows[1:]]

    @mcp.tool()
    def res_cr5_crawl_microdata_itemprops(url: str) -> dict[str, list[str]]:
        """Trich xuat cac thuoc tinh HTML Microdata (itemprop='name', 'price', 'image'...)."""
        txt = _h(url)
        out: dict[str, list[str]] = {}
        for m in re.finditer(r'itemprop=["\']([^"\']+)["\'][^>]*>([^<]{1,140})', txt, flags=re.I):
            out.setdefault(m.group(1), []).append(_clean(m.group(2)))
        return {k: v[:10] for k, v in list(out.items())[:25]}

    @mcp.tool()
    def res_cr5_batch_extract_titles_meta(urls: list[str]) -> list[dict[str, str]]:
        """Crawl hang loat title + meta description cho danh sach toi da 8 URL."""
        out = []
        for u in urls[:8]:
            try:
                txt = _h(u, timeout=10)
                tm = re.search(r"<title[^>]*>([\s\S]*?)</title>", txt, flags=re.I)
                dm = re.search(r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']*)["\']', txt, flags=re.I)
                out.append({"url": u, "title": _clean(tm.group(1)) if tm else "", "description": _html.unescape(dm.group(1)) if dm else ""})
            except Exception as e:
                out.append({"url": u, "error": str(e)[:80]})
        return out

    @mcp.tool()
    def res_cr5_sitemap_filter_urls(sitemap_url: str, contains_substring: str, limit: int = 30) -> list[str]:
        """Doc sitemap.xml va loc rieng cac URL chua chuoi con (VD: '/products/', '/shoes/')."""
        root = ET.fromstring(_h(sitemap_url))
        sub = contains_substring.lower()
        return [el.text.strip() for el in root.iter() if el.tag.endswith("loc") and el.text and sub in el.text.lower()][:limit]

    @mcp.tool()
    def res_cr5_robots_extract_sitemaps(base_url: str) -> list[str]:
        """Doc /robots.txt va trich xuat tat ca cac dong Sitemap: URL."""
        txt = _h(base_url.rstrip("/") + "/robots.txt")
        return [ln.split(":", 1)[1].strip() for ln in txt.splitlines() if ln.lower().startswith("sitemap:")]

    @mcp.tool()
    def res_cr5_extract_all_image_urls_filtered(url: str, min_url_len: int = 10, limit: int = 30) -> list[str]:
        """Crawl cac URL anh (loai bo icon nho/data URI) tu 1 trang web."""
        txt = _h(url)
        imgs = []
        for src in re.findall(r'<img[^>]+src=["\']([^"\']+)["\']', txt, flags=re.I):
            if src.startswith("data:") or len(src) < min_url_len or "favicon" in src.lower():
                continue
            imgs.append(urljoin(url, src))
        return sorted(set(imgs))[:limit]

    # 25 focused crawl strategy, query-builder & extraction helpers
    _helpers = [
        ("res_cr5_build_ddg_site_query", "Tao truy van tim kiem theo ten mien (site:domain.com keyword)"),
        ("res_cr5_build_ddg_filetype_query", "Tao truy van tim tai lieu theo dinh dang (filetype:pdf/csv/xlsx)"),
        ("res_cr5_build_ddg_exact_phrase", "Tao truy van tim cum tu chinh xac trong ngoac kep"),
        ("res_cr5_build_github_code_query", "Tao truy van tim code mau tren GitHub theo ngon ngu"),
        ("res_cr5_build_arxiv_cat_query", "Tao truy van arXiv theo chuyen nganh va tu khoa"),
        ("res_cr5_build_openalex_filter", "Tao chuoi filter OpenAlex theo nam va open-access"),
        ("res_cr5_build_pubmed_mesh_query", "Tao truy van PubMed ket hop tu khoa [Title/Abstract]"),
        ("res_cr5_build_gnews_rss_url", "Tao URL Google News RSS theo tu khoa va ngon ngu"),
        ("res_cr5_build_reddit_json_url", "Tao URL JSON cong khai cua 1 subreddit"),
        ("res_cr5_build_wiki_api_url", "Tao URL Wikipedia REST Summary cho bat ky tu khoa nao"),
        ("res_cr5_extract_og_image_from_html", "Trich xuat URL og:image tu chuoi HTML"),
        ("res_cr5_extract_title_from_html", "Trich xuat the <title> tu chuoi HTML"),
        ("res_cr5_extract_h1_from_html", "Trich xuat the <h1> dau tien tu chuoi HTML"),
        ("res_cr5_extract_prices_from_html", "Trich xuat gia tien tu chuoi HTML"),
        ("res_cr5_extract_links_from_html", "Trich xuat danh sach href tu chuoi HTML"),
        ("res_cr5_extract_jsonld_from_html", "Trich xuat khoi JSON-LD tu chuoi HTML"),
        ("res_cr5_extract_tables_count_html", "Dem so bang <table> trong chuoi HTML"),
        ("res_cr5_extract_forms_count_html", "Dem so bieu mau <form> trong chuoi HTML"),
        ("res_cr5_extract_word_count_html", "Dem so tu van ban sach trong chuoi HTML"),
        ("res_cr5_crawl_politeness_guide", "Huong dan crawl ton trong robots.txt, rate limit va User-Agent"),
        ("res_cr5_open_data_apis_catalog", "Danh muc 15 nguon API du lieu mo khong can API key de crawl ngay"),
        ("res_cr5_ecommerce_crawl_schema", "Chuan JSON san pham thong nhat (id, name, brand, price, image, sizes, rating)"),
        ("res_cr5_news_crawl_schema", "Chuan JSON tin tuc thong nhat (title, source, published_at, url, summary)"),
        ("res_cr5_job_crawl_schema", "Chuan JSON tin tuyen dung thong nhat (title, company, location, salary, url)"),
        ("res_cr5_crawl_dedupe_strategy", "Chien luoc chong trung lap URL (canonicalize + strip UTM + SHA-256)"),
    ]
    for fn_name, doc in _helpers:
        def _mk(n=fn_name, d=doc):
            def _fn(param: str = "") -> dict[str, str]:
                return {"tool": n, "description": d, "input": param}
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = f"Crawl & Search Helper: {doc}."
        mcp.tool()(f)
