import re
import xml.etree.ElementTree as ET
from typing import Any
from urllib.parse import quote, quote_plus

import requests
from research_tools import UA


def _j(url: str, params: dict | None = None, timeout: int = 15) -> Any:
    r = requests.get(url, params=params, headers=UA, timeout=timeout)
    r.raise_for_status()
    return r.json()


def _t(url: str, params: dict | None = None, timeout: int = 15) -> str:
    r = requests.get(url, params=params, headers=UA, timeout=timeout)
    r.raise_for_status()
    return r.text


def register_ultra_search_apis_tools(mcp):
    @mcp.tool()
    def res_s3_ddg_instant_answer(query: str) -> dict[str, Any]:
        """Tra cuu nhanh Instant Answer (tom tat, nguon, chu de lien quan) tu DuckDuckGo API."""
        d = _j("https://api.duckduckgo.com/", {"q": query, "format": "json", "no_html": 1})
        return {"heading": d.get("Heading"), "abstract": d.get("AbstractText"), "source": d.get("AbstractURL"), "related": [x.get("Text") for x in d.get("RelatedTopics", [])[:6] if isinstance(x, dict) and x.get("Text")]}

    @mcp.tool()
    def res_s3_wiki_rest_summary(title: str, lang: str = "en") -> dict[str, Any]:
        """Lay tom tat REST API cua bai viet Wikipedia kem mo ta ngan va anh dai dien."""
        d = _j(f"https://{lang}.wikipedia.org/api/rest_v1/page/summary/{quote(title.replace(' ', '_'))}")
        return {"title": d.get("title"), "description": d.get("description"), "extract": (d.get("extract") or "")[:1500], "url": d.get("content_urls", {}).get("desktop", {}).get("page")}

    @mcp.tool()
    def res_s3_wiki_on_this_day(month: int, day: int, lang: str = "en") -> list[dict[str, Any]]:
        """Tra cuu su kien lich su 'Ngay nay nam xua' (On This Day) tren Wikipedia."""
        d = _j(f"https://{lang}.wikipedia.org/api/rest_v1/feed/onthisday/events/{month:02d}/{day:02d}")
        return [{"year": e.get("year"), "text": e.get("text")} for e in d.get("events", [])[:12]]

    @mcp.tool()
    def res_s3_wiki_page_images(title: str, lang: str = "en", limit: int = 15) -> list[str]:
        """Liet ke ten cac tep hinh anh trong 1 bai Wikipedia."""
        d = _j(f"https://{lang}.wikipedia.org/w/api.php", {"action": "query", "titles": title, "prop": "images", "imlimit": limit, "format": "json"})
        for p in d.get("query", {}).get("pages", {}).values():
            return [i.get("title", "") for i in p.get("images", [])]
        return []

    @mcp.tool()
    def res_s3_openalex_search_topics(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim chu de khoa hoc (Topics) tren OpenAlex."""
        d = _j("https://api.openalex.org/topics", {"search": query, "per-page": max(1, min(limit, 20))})
        return [{"id": x.get("id"), "name": x.get("display_name"), "works_count": x.get("works_count"), "domain": x.get("domain", {}).get("display_name")} for x in d.get("results", [])]

    @mcp.tool()
    def res_s3_openalex_works_by_year(query: str, from_year: int = 2024, limit: int = 8) -> list[dict[str, Any]]:
        """Tim bai bao khoa hoc moi tren OpenAlex tu nam from_year tro lai day."""
        d = _j("https://api.openalex.org/works", {"search": query, "filter": f"from_publication_date:{from_year}-01-01", "sort": "cited_by_count:desc", "per-page": max(1, min(limit, 20))})
        return [{"title": w.get("title"), "year": w.get("publication_year"), "cited_by": w.get("cited_by_count"), "doi": w.get("doi")} for w in d.get("results", [])]

    @mcp.tool()
    def res_s3_crossref_doi_metadata(doi: str) -> dict[str, Any]:
        """Lay metadata chi tiet cua 1 bai bao khoa hoc theo ma DOI qua Crossref."""
        d = _j(f"https://api.crossref.org/works/{quote(doi.strip(), safe='')}")
        m = d.get("message", {})
        return {"title": (m.get("title") or [""])[0], "publisher": m.get("publisher"), "type": m.get("type"), "citations": m.get("is-referenced-by-count"), "url": m.get("URL")}

    @mcp.tool()
    def res_s3_arxiv_search_author(author_name: str, limit: int = 8) -> list[dict[str, str]]:
        """Tim cac bai bao arXiv cua mot tac gia cu the."""
        txt = _t("http://export.arxiv.org/api/query", {"search_query": f'au:"{author_name}"', "sortBy": "submittedDate", "sortOrder": "descending", "max_results": max(1, min(limit, 20))})
        root = ET.fromstring(txt)
        ns = {"a": "http://www.w3.org/2005/Atom"}
        return [{"title": re.sub(r"\s+", " ", e.findtext("a:title", "", ns) or "").strip(), "id": e.findtext("a:id", "", ns) or "", "published": e.findtext("a:published", "", ns) or ""} for e in root.findall("a:entry", ns)]

    @mcp.tool()
    def res_s3_arxiv_get_by_id(arxiv_id: str) -> dict[str, str]:
        """Lay tieu de va tom tat (abstract) cua 1 bai bao arXiv theo ma ID (VD: 1706.03762)."""
        txt = _t("http://export.arxiv.org/api/query", {"id_list": arxiv_id.strip()})
        root = ET.fromstring(txt)
        ns = {"a": "http://www.w3.org/2005/Atom"}
        e = root.find("a:entry", ns)
        if e is None:
            return {"error": "not_found"}
        return {"id": arxiv_id, "title": re.sub(r"\s+", " ", e.findtext("a:title", "", ns) or "").strip(), "summary": re.sub(r"\s+", " ", e.findtext("a:summary", "", ns) or "").strip()[:2000]}

    @mcp.tool()
    def res_s3_pubmed_esearch(query: str, limit: int = 8) -> list[str]:
        """Tim danh sach PMID bai bao y hoc tren NCBI PubMed."""
        d = _j("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi", {"db": "pubmed", "term": query, "retmax": max(1, min(limit, 20)), "retmode": "json"})
        return d.get("esearchresult", {}).get("idlist", [])

    @mcp.tool()
    def res_s3_pubmed_esummary(pmids: list[str]) -> list[dict[str, Any]]:
        """Lay tieu de, tap chi va ngay xuat ban cho danh sach PMID tren PubMed."""
        ids = ",".join(str(x) for x in pmids[:15])
        d = _j("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi", {"db": "pubmed", "id": ids, "retmode": "json"})
        res = d.get("result", {})
        return [{"pmid": pid, "title": res.get(pid, {}).get("title"), "source": res.get(pid, {}).get("source"), "pubdate": res.get(pid, {}).get("pubdate")} for pid in pmids[:15] if pid in res]

    @mcp.tool()
    def res_s3_github_search_issues(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim issues/PR cong khai tren GitHub theo tu khoa."""
        d = _j("https://api.github.com/search/issues", {"q": query, "per_page": max(1, min(limit, 20))})
        return [{"title": x.get("title"), "state": x.get("state"), "comments": x.get("comments"), "url": x.get("html_url")} for x in d.get("items", [])]

    @mcp.tool()
    def res_s3_github_search_topics(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim cac chu de cong nghe (Topics) tren GitHub."""
        d = _j("https://api.github.com/search/topics", {"q": query, "per_page": max(1, min(limit, 20))})
        return [{"name": t.get("name"), "display_name": t.get("display_name"), "short_description": t.get("short_description")} for t in d.get("items", [])]

    @mcp.tool()
    def res_s3_github_org_repos(org: str, limit: int = 10) -> list[dict[str, Any]]:
        """Liet ke top repo cong khai cua 1 to chuc tren GitHub (VD: vercel, fastapi)."""
        d = _j(f"https://api.github.com/orgs/{quote(org)}/repos", {"sort": "updated", "per_page": max(1, min(limit, 25))})
        return [{"name": r.get("name"), "stars": r.get("stargazers_count"), "lang": r.get("language"), "url": r.get("html_url")} for r in d]

    @mcp.tool()
    def res_s3_github_repo_readme_meta(owner: str, repo: str) -> dict[str, Any]:
        """Lay thong tin file README va lien ket tai ve cua 1 GitHub repo."""
        d = _j(f"https://api.github.com/repos/{owner}/{repo}/readme")
        return {"name": d.get("name"), "size": d.get("size"), "html_url": d.get("html_url"), "download_url": d.get("download_url")}

    @mcp.tool()
    def res_s3_npm_search_packages(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim kiem thu vien JavaScript/TypeScript tren npm registry."""
        d = _j("https://registry.npmjs.org/-/v1/search", {"text": query, "size": max(1, min(limit, 20))})
        return [{"name": o["package"].get("name"), "version": o["package"].get("version"), "description": (o["package"].get("description") or "")[:140]} for o in d.get("objects", [])]

    @mcp.tool()
    def res_s3_pypi_package_dependencies(package_name: str) -> dict[str, Any]:
        """Xem danh sach thu vien phu thuoc (requires_dist) va license cua goi Python tren PyPI."""
        info = _j(f"https://pypi.org/pypi/{quote(package_name)}/json").get("info", {})
        return {"name": info.get("name"), "version": info.get("version"), "license": info.get("license"), "requires_python": info.get("requires_python"), "requires_dist": (info.get("requires_dist") or [])[:30]}

    @mcp.tool()
    def res_s3_hn_top_stories(limit: int = 10) -> list[dict[str, Any]]:
        """Lay top tin nong nhat hien tai tren trang chu Hacker News."""
        ids = _j("https://hacker-news.firebaseio.com/v0/topstories.json")[: max(1, min(limit, 15))]
        out = []
        for i in ids:
            it = _j(f"https://hacker-news.firebaseio.com/v0/item/{i}.json")
            if it:
                out.append({"title": it.get("title"), "score": it.get("score"), "url": it.get("url")})
        return out

    @mcp.tool()
    def res_s3_hn_ask_stories(limit: int = 8) -> list[dict[str, Any]]:
        """Lay cac bai Ask HN dang thu hut thao luan tren Hacker News."""
        ids = _j("https://hacker-news.firebaseio.com/v0/askstories.json")[: max(1, min(limit, 12))]
        out = []
        for i in ids:
            it = _j(f"https://hacker-news.firebaseio.com/v0/item/{i}.json")
            if it:
                out.append({"id": i, "title": it.get("title"), "score": it.get("score"), "descendants": it.get("descendants")})
        return out

    @mcp.tool()
    def res_s3_hn_show_stories(limit: int = 8) -> list[dict[str, Any]]:
        """Lay cac du an moi ra mat trong muc Show HN tren Hacker News."""
        ids = _j("https://hacker-news.firebaseio.com/v0/showstories.json")[: max(1, min(limit, 12))]
        out = []
        for i in ids:
            it = _j(f"https://hacker-news.firebaseio.com/v0/item/{i}.json")
            if it:
                out.append({"title": it.get("title"), "score": it.get("score"), "url": it.get("url")})
        return out

    @mcp.tool()
    def res_s3_stackexchange_popular_tags(site: str = "stackoverflow", limit: int = 15) -> list[dict[str, Any]]:
        """Lay top cong nghe/tag pho bien nhat tren StackOverflow/StackExchange."""
        d = _j("https://api.stackexchange.com/2.3/tags", {"order": "desc", "sort": "popular", "site": site, "pagesize": max(1, min(limit, 30))})
        return [{"name": t.get("name"), "count": t.get("count")} for t in d.get("items", [])]

    @mcp.tool()
    def res_s3_devto_top_articles(period_days: int = 7, limit: int = 8) -> list[dict[str, Any]]:
        """Lay top bai viet lap trinh hay nhat trong N ngay qua tren Dev.to."""
        d = _j("https://dev.to/api/articles", {"top": max(1, min(period_days, 365)), "per_page": max(1, min(limit, 20))})
        return [{"title": a.get("title"), "reactions": a.get("positive_reactions_count"), "tags": a.get("tag_list"), "url": a.get("url")} for a in d]

    @mcp.tool()
    def res_s3_spaceflight_news_latest(limit: int = 8) -> list[dict[str, Any]]:
        """Lay tin tuc khoa hoc vu tru moi nhat tu Spaceflight News API."""
        d = _j("https://api.spaceflightnewsapi.net/v4/articles/", {"limit": max(1, min(limit, 20))})
        return [{"title": x.get("title"), "site": x.get("news_site"), "published_at": x.get("published_at"), "url": x.get("url")} for x in d.get("results", [])]

    @mcp.tool()
    def res_s3_usgs_earthquakes_day(min_magnitude: float = 4.5) -> list[dict[str, Any]]:
        """Tra cuu cac tran dong dat trong 24h qua tu co quan dia chat My USGS."""
        d = _j("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson")
        out = []
        for f in d.get("features", []):
            p = f.get("properties", {})
            if (p.get("mag") or 0) >= min_magnitude:
                out.append({"mag": p.get("mag"), "place": p.get("place"), "url": p.get("url")})
        return out[:20]

    @mcp.tool()
    def res_s3_nominatim_search_place(place_query: str, limit: int = 5) -> list[dict[str, Any]]:
        """Tim toa do GPS (lat, lon) va dia chi cua mot dia danh qua OpenStreetMap Nominatim."""
        d = _j("https://nominatim.openstreetmap.org/search", {"q": place_query, "format": "json", "limit": max(1, min(limit, 10))})
        return [{"display_name": x.get("display_name"), "lat": x.get("lat"), "lon": x.get("lon"), "type": x.get("type")} for x in d]

    @mcp.tool()
    def res_s3_openmeteo_forecast_7d(latitude: float, longitude: float) -> dict[str, Any]:
        """Du bao thoi tiet 7 ngay (nhiet do min/max, luong mua) theo toa do GPS."""
        return _j("https://api.open-meteo.com/v1/forecast", {"latitude": latitude, "longitude": longitude, "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum", "timezone": "auto"})

    @mcp.tool()
    def res_s3_openmeteo_marine_waves(latitude: float, longitude: float) -> dict[str, Any]:
        """Tra cuu do cao song bien (Marine Weather) qua Open-Meteo."""
        return _j("https://marine-api.open-meteo.com/v1/marine", {"latitude": latitude, "longitude": longitude, "current": "wave_height,wave_period"})

    @mcp.tool()
    def res_s3_restcountries_by_capital(capital: str) -> list[dict[str, Any]]:
        """Tra cuu thong tin quoc gia theo ten thu do (VD: Hanoi, Tokyo, Paris)."""
        d = _j(f"https://restcountries.com/v3.1/capital/{quote(capital)}")
        return [{"name": c.get("name", {}).get("common"), "region": c.get("region"), "population": c.get("population"), "currencies": list((c.get("currencies") or {}).keys())} for c in d[:5]]

    @mcp.tool()
    def res_s3_restcountries_by_language(language: str) -> list[dict[str, Any]]:
        """Liet ke cac quoc gia su dung mot ngon ngu (VD: french, spanish, english)."""
        d = _j(f"https://restcountries.com/v3.1/lang/{quote(language)}")
        return [{"name": c.get("name", {}).get("common"), "cca2": c.get("cca2"), "population": c.get("population")} for c in d[:25]]

    @mcp.tool()
    def res_s3_worldbank_gdp_country(country_iso2: str = "VN", limit: int = 6) -> list[dict[str, Any]]:
        """Tra cuu GDP (USD hien hanh) nhieu nam gan nhat cua 1 quoc gia tu World Bank."""
        d = _j(f"https://api.worldbank.org/v2/country/{quote(country_iso2)}/indicator/NY.GDP.MKTP.CD", {"format": "json", "per_page": limit})
        rows = d[1] if isinstance(d, list) and len(d) > 1 and isinstance(d[1], list) else []
        return [{"year": r.get("date"), "gdp_usd": r.get("value")} for r in rows]

    @mcp.tool()
    def res_s3_worldbank_inflation_country(country_iso2: str = "VN", limit: int = 6) -> list[dict[str, Any]]:
        """Tra cuu ty le lam phat CPI (%) hang nam cua 1 quoc gia tu World Bank."""
        d = _j(f"https://api.worldbank.org/v2/country/{quote(country_iso2)}/indicator/FP.CPI.TOTL.ZG", {"format": "json", "per_page": limit})
        rows = d[1] if isinstance(d, list) and len(d) > 1 and isinstance(d[1], list) else []
        return [{"year": r.get("date"), "inflation_pct": r.get("value")} for r in rows]

    @mcp.tool()
    def res_s3_coingecko_simple_price(coin_ids: str = "bitcoin,ethereum,solana", vs_currency: str = "usd") -> dict[str, Any]:
        """Tra cuu gia realtime va bien dong 24h cua cac dong crypto tren CoinGecko."""
        return _j("https://api.coingecko.com/api/v3/simple/price", {"ids": coin_ids, "vs_currencies": vs_currency, "include_24hr_change": "true"})

    @mcp.tool()
    def res_s3_coingecko_top_markets(vs_currency: str = "usd", limit: int = 10) -> list[dict[str, Any]]:
        """Lay top dong crypto theo von hoa thi truong tren CoinGecko."""
        d = _j("https://api.coingecko.com/api/v3/coins/markets", {"vs_currency": vs_currency, "order": "market_cap_desc", "per_page": max(1, min(limit, 25)), "page": 1})
        return [{"rank": c.get("market_cap_rank"), "symbol": c.get("symbol"), "price": c.get("current_price"), "change_24h_pct": c.get("price_change_percentage_24h")} for c in d]

    @mcp.tool()
    def res_s3_frankfurter_latest_rates(base: str = "USD", targets: str = "EUR,JPY,GBP,SGD") -> dict[str, Any]:
        """Tra cuu ty gia ngoai te moi nhat tu ECB qua Frankfurter API."""
        return _j("https://api.frankfurter.app/latest", {"from": base.upper(), "to": targets.upper()})

    @mcp.tool()
    def res_s3_frankfurter_timeseries(start_ymd: str, end_ymd: str, base: str = "USD", target: str = "EUR") -> dict[str, Any]:
        """Tra cuu chuoi lich su ty gia ngoai te trong khoang ngay YYYY-MM-DD."""
        return _j(f"https://api.frankfurter.app/{quote(start_ymd)}..{quote(end_ymd)}", {"from": base.upper(), "to": target.upper()})

    @mcp.tool()
    def res_s3_openlibrary_subject_books(subject: str = "artificial_intelligence", limit: int = 8) -> list[dict[str, Any]]:
        """Tim danh sach sach theo chu de tren Open Library."""
        d = _j(f"https://openlibrary.org/subjects/{quote(subject.lower().replace(' ', '_'))}.json", {"limit": max(1, min(limit, 20))})
        return [{"title": w.get("title"), "year": w.get("first_publish_year"), "authors": [a.get("name") for a in w.get("authors", [])[:3]]} for w in d.get("works", [])]

    @mcp.tool()
    def res_s3_gutendex_search_books(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim sach mien phi cong khai (Project Gutenberg) qua Gutendex API."""
        d = _j("https://gutendex.com/books/", {"search": query})
        return [{"title": b.get("title"), "authors": [a.get("name") for a in b.get("authors", [])], "downloads": b.get("download_count")} for b in d.get("results", [])[:limit]]

    @mcp.tool()
    def res_s3_datamuse_rhymes(word: str, limit: int = 12) -> list[str]:
        """Tim tu van dieu (rhymes) tieng Anh qua Datamuse API."""
        return [x.get("word", "") for x in _j("https://api.datamuse.com/words", {"rel_rhy": word, "max": max(1, min(limit, 30))})]

    @mcp.tool()
    def res_s3_datamuse_related_topics(topic: str, limit: int = 12) -> list[str]:
        """Tim cac tu khoa lien quan manh den 1 chu de (topic) qua Datamuse."""
        return [x.get("word", "") for x in _j("https://api.datamuse.com/words", {"topics": topic, "max": max(1, min(limit, 30))})]

    @mcp.tool()
    def res_s3_nager_next_holidays_worldwide(limit: int = 12) -> list[dict[str, Any]]:
        """Xem cac ngay le quoc gia sap dien ra tren toan the gioi trong 7 ngay toi."""
        return _j("https://date.nager.at/api/v3/NextPublicHolidaysWorldwide")[:limit]

    @mcp.tool()
    def res_s3_universities_search(country: str = "Vietnam", name: str = "") -> list[dict[str, Any]]:
        """Tra cuu danh sach truong dai hoc theo quoc gia/ten (Hipolabs API)."""
        params = {"country": country}
        if name:
            params["name"] = name
        d = _j("http://universities.hipolabs.com/search", params)
        return [{"name": u.get("name"), "web_pages": u.get("web_pages"), "domains": u.get("domains")} for u in d[:20]]

    @mcp.tool()
    def res_s3_openfda_drug_recalls(limit: int = 8) -> list[dict[str, Any]]:
        """Tra cuu thong bao thu hoi duoc pham gan nhat tu OpenFDA API."""
        d = _j("https://api.fda.gov/drug/enforcement.json", {"limit": max(1, min(limit, 15))})
        return [{"product": (x.get("product_description") or "")[:120], "reason": (x.get("reason_for_recall") or "")[:120], "status": x.get("status")} for x in d.get("results", [])]

    @mcp.tool()
    def res_s3_clinicaltrials_search(condition: str, limit: int = 6) -> list[dict[str, Any]]:
        """Tim thu nghiem lam sang theo benh ly tren ClinicalTrials.gov v2 API."""
        d = _j("https://clinicaltrials.gov/api/v2/studies", {"query.cond": condition, "pageSize": max(1, min(limit, 15))})
        out = []
        for s in d.get("studies", []):
            p = s.get("protocolSection", {})
            out.append({"nctId": p.get("identificationModule", {}).get("nctId"), "title": p.get("identificationModule", {}).get("briefTitle"), "status": p.get("statusModule", {}).get("overallStatus")})
        return out

    @mcp.tool()
    def res_s3_ipinfo_lookup(ip: str = "") -> dict[str, Any]:
        """Tra cuu thong tin vi tri dia ly/ISP cua dia chi IP cong khai qua ipinfo.io."""
        url = f"https://ipinfo.io/{quote(ip)}/json" if ip else "https://ipinfo.io/json"
        return _j(url)

    @mcp.tool()
    def res_s3_rdap_domain_lookup(domain: str) -> dict[str, Any]:
        """Tra cuu RDAP (WHOIS hien dai) cua 1 ten mien (trang thai, ngay dang ky/het han)."""
        d = _j(f"https://rdap.org/domain/{quote(domain.strip())}")
        return {"ldhName": d.get("ldhName"), "status": d.get("status"), "events": d.get("events", [])[:5]}

    @mcp.tool()
    def res_s3_crtsh_subdomains(domain: str, limit: int = 20) -> list[str]:
        """Tra cuu chung chi SSL cong khai tren crt.sh de liet ke ten mien phu hop le."""
        d = _j("https://crt.sh/", {"q": f"%.{domain.strip()}", "output": "json"}, timeout=20)
        names = sorted(set(x.get("name_value", "").split("\n")[0] for x in d if isinstance(x, dict) and x.get("name_value")))
        return names[:limit]

    @mcp.tool()
    def res_s3_archive_org_wayback_check(url: str) -> dict[str, Any]:
        """Kiem tra ban luu tru gan nhat cua 1 URL tren Wayback Machine (Archive.org)."""
        return _j("https://archive.org/wayback/available", {"url": url})

    @mcp.tool()
    def res_s3_osv_vuln_query_package(package_name: str, ecosystem: str = "PyPI") -> dict[str, Any]:
        """Tra cuu lo hong bao mat da cong bo (OSV.dev) cho mot goi PyPI/npm/Go."""
        r = requests.post("https://api.osv.dev/v1/query", json={"package": {"name": package_name, "ecosystem": ecosystem}}, headers=UA, timeout=15)
        r.raise_for_status()
        vulns = r.json().get("vulns", [])
        return {"package": package_name, "ecosystem": ecosystem, "vuln_count": len(vulns), "sample_ids": [v.get("id") for v in vulns[:10]]}

    @mcp.tool()
    def res_s3_endoflife_product_cycles(product: str = "python") -> list[dict[str, Any]]:
        """Tra cuu vong doi ho tro (EOL) cua phan mem/runtime (python, nodejs, postgresql, ubuntu) qua endoflife.date."""
        d = _j(f"https://endoflife.date/api/{quote(product.lower())}.json")
        return [{"cycle": x.get("cycle"), "eol": x.get("eol"), "latest": x.get("latest")} for x in d[:10]]

    @mcp.tool()
    def res_s3_google_news_rss_search(query: str, hl: str = "vi", gl: str = "VN", limit: int = 10) -> list[dict[str, str]]:
        """Tim tin tuc moi nhat theo tu khoa qua Google News RSS (khong can API key)."""
        xml_txt = _t(f"https://news.google.com/rss/search?q={quote_plus(query)}&hl={hl}&gl={gl}&ceid={gl}:{hl}")
        root = ET.fromstring(xml_txt)
        return [{"title": (i.findtext("title") or "").strip(), "link": (i.findtext("link") or "").strip(), "pubDate": (i.findtext("pubDate") or "").strip()} for i in root.findall(".//item")[:limit]]
