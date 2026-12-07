import re
import xml.etree.ElementTree as ET
from typing import Any
from urllib.parse import quote, quote_plus

import requests
from research_tools import UA


def _get_json(url: str, params: dict | None = None, timeout: int = 15) -> Any:
    r = requests.get(url, params=params, headers=UA, timeout=timeout)
    r.raise_for_status()
    return r.json()


def _get_text(url: str, params: dict | None = None, timeout: int = 15) -> str:
    r = requests.get(url, params=params, headers=UA, timeout=timeout)
    r.raise_for_status()
    return r.text


def register_pro_web_intel_tools(mcp):
    @mcp.tool()
    def res_web2_wiki_random_articles(lang: str = "en", count: int = 5) -> list[dict[str, Any]]:
        """Lay danh sach bai viet ngau nhien tu Wikipedia."""
        data = _get_json(f"https://{lang}.wikipedia.org/w/api.php", {"action": "query", "list": "random", "rnnamespace": 0, "rnlimit": max(1, min(count, 20)), "format": "json"})
        return data.get("query", {}).get("random", [])

    @mcp.tool()
    def res_web2_wiki_page_categories(title: str, lang: str = "en", limit: int = 20) -> list[str]:
        """Lay danh sach chuyen muc (categories) cua 1 bai Wikipedia."""
        data = _get_json(f"https://{lang}.wikipedia.org/w/api.php", {"action": "query", "titles": title, "prop": "categories", "cllimit": limit, "format": "json"})
        pages = data.get("query", {}).get("pages", {})
        for p in pages.values():
            return [c.get("title", "") for c in p.get("categories", [])]
        return []

    @mcp.tool()
    def res_web2_wiki_page_links(title: str, lang: str = "en", limit: int = 25) -> list[str]:
        """Lay danh sach lien ket noi bo trong 1 bai Wikipedia."""
        data = _get_json(f"https://{lang}.wikipedia.org/w/api.php", {"action": "query", "titles": title, "prop": "links", "pllimit": limit, "format": "json"})
        pages = data.get("query", {}).get("pages", {})
        for p in pages.values():
            return [l.get("title", "") for l in p.get("links", [])]
        return []

    @mcp.tool()
    def res_web2_wiki_languages(title: str, lang: str = "en", limit: int = 20) -> list[dict[str, str]]:
        """Lay danh sach phien ban ngon ngu khac cua 1 bai Wikipedia."""
        data = _get_json(f"https://{lang}.wikipedia.org/w/api.php", {"action": "query", "titles": title, "prop": "langlinks", "lllimit": limit, "format": "json"})
        pages = data.get("query", {}).get("pages", {})
        for p in pages.values():
            return [{"lang": x.get("lang", ""), "title": x.get("*", "")} for x in p.get("langlinks", [])]
        return []

    @mcp.tool()
    def res_web2_wiktionary_search(term: str, lang: str = "en", limit: int = 8) -> list[dict[str, Any]]:
        """Tra cuu muc tu dien tren Wiktionary."""
        data = _get_json(f"https://{lang}.wiktionary.org/w/api.php", {"action": "query", "list": "search", "srsearch": term, "srlimit": limit, "format": "json"})
        return [{"title": x["title"], "snippet": re.sub(r"<[^>]+>", "", x.get("snippet", ""))} for x in data.get("query", {}).get("search", [])]

    @mcp.tool()
    def res_web2_wikibooks_search(query: str, lang: str = "en", limit: int = 8) -> list[dict[str, Any]]:
        """Tim sach giao trinh mo tren Wikibooks."""
        data = _get_json(f"https://{lang}.wikibooks.org/w/api.php", {"action": "query", "list": "search", "srsearch": query, "srlimit": limit, "format": "json"})
        return [{"title": x["title"], "snippet": re.sub(r"<[^>]+>", "", x.get("snippet", ""))} for x in data.get("query", {}).get("search", [])]

    @mcp.tool()
    def res_web2_wikiquote_search(query: str, lang: str = "en", limit: int = 8) -> list[dict[str, Any]]:
        """Tim trich dan noi tieng tren Wikiquote."""
        data = _get_json(f"https://{lang}.wikiquote.org/w/api.php", {"action": "query", "list": "search", "srsearch": query, "srlimit": limit, "format": "json"})
        return [{"title": x["title"], "snippet": re.sub(r"<[^>]+>", "", x.get("snippet", ""))} for x in data.get("query", {}).get("search", [])]

    @mcp.tool()
    def res_web2_wikidata_search_entities(query: str, lang: str = "en", limit: int = 8) -> list[dict[str, Any]]:
        """Tim kiem thuc the tri thuc (QID) tren Wikidata."""
        data = _get_json("https://www.wikidata.org/w/api.php", {"action": "wbsearchentities", "search": query, "language": lang, "limit": limit, "format": "json"})
        return [{"id": x.get("id"), "label": x.get("label"), "description": x.get("description")} for x in data.get("search", [])]

    @mcp.tool()
    def res_web2_openalex_search_authors(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim tac gia khoa hoc tren OpenAlex (so cong bo, so trich dan, h-index)."""
        data = _get_json("https://api.openalex.org/authors", {"search": query, "per-page": max(1, min(limit, 20))})
        return [
            {"id": a.get("id"), "name": a.get("display_name"), "works_count": a.get("works_count"), "cited_by_count": a.get("cited_by_count")}
            for a in data.get("results", [])
        ]

    @mcp.tool()
    def res_web2_openalex_search_institutions(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim truong dai hoc / vien nghien cuu tren OpenAlex."""
        data = _get_json("https://api.openalex.org/institutions", {"search": query, "per-page": max(1, min(limit, 20))})
        return [
            {"id": i.get("id"), "name": i.get("display_name"), "country": i.get("country_code"), "works_count": i.get("works_count")}
            for i in data.get("results", [])
        ]

    @mcp.tool()
    def res_web2_openalex_search_venues(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim tap chi / hoi nghi khoa hoc (sources) tren OpenAlex."""
        data = _get_json("https://api.openalex.org/sources", {"search": query, "per-page": max(1, min(limit, 20))})
        return [
            {"id": s.get("id"), "name": s.get("display_name"), "type": s.get("type"), "is_oa": s.get("is_oa"), "works_count": s.get("works_count")}
            for s in data.get("results", [])
        ]

    @mcp.tool()
    def res_web2_crossref_search_journals(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim tap chi hoc thuat tren Crossref API."""
        data = _get_json("https://api.crossref.org/journals", {"query": query, "rows": max(1, min(limit, 20))})
        return [{"title": j.get("title"), "publisher": j.get("publisher"), "issn": j.get("ISSN")} for j in data.get("message", {}).get("items", [])]

    @mcp.tool()
    def res_web2_crossref_funder_search(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim to chuc tai tro nghien cuu (Funders) tren Crossref."""
        data = _get_json("https://api.crossref.org/funders", {"query": query, "rows": max(1, min(limit, 20))})
        return [{"id": f.get("id"), "name": f.get("name"), "location": f.get("location")} for f in data.get("message", {}).get("items", [])]

    @mcp.tool()
    def res_web2_arxiv_by_category(category: str = "cs.AI", limit: int = 8) -> list[dict[str, str]]:
        """Lay cac bai bao moi nhat tren arXiv theo ma linh vuc (cs.AI, cs.LG, cs.SE...)."""
        txt = _get_text("http://export.arxiv.org/api/query", {"search_query": f"cat:{category}", "sortBy": "submittedDate", "sortOrder": "descending", "max_results": max(1, min(limit, 20))})
        root = ET.fromstring(txt)
        ns = {"a": "http://www.w3.org/2005/Atom"}
        out = []
        for entry in root.findall("a:entry", ns):
            out.append({
                "id": (entry.findtext("a:id", "", ns) or "").strip(),
                "title": re.sub(r"\s+", " ", entry.findtext("a:title", "", ns) or "").strip(),
                "published": entry.findtext("a:published", "", ns) or "",
            })
        return out

    @mcp.tool()
    def res_web2_europepmc_search(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim bai bao y sinh tren Europe PMC."""
        data = _get_json("https://www.ebi.ac.uk/europepmc/webservices/rest/search", {"query": query, "format": "json", "pageSize": max(1, min(limit, 20))})
        return [
            {"pmid": x.get("pmid"), "title": x.get("title"), "journal": x.get("journalTitle"), "year": x.get("pubYear"), "citedByCount": x.get("citedByCount")}
            for x in data.get("resultList", {}).get("result", [])
        ]

    @mcp.tool()
    def res_web2_github_search_users(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim tai khoan / to chuc tren GitHub."""
        data = _get_json("https://api.github.com/search/users", {"q": query, "per_page": max(1, min(limit, 20))})
        return [{"login": u.get("login"), "type": u.get("type"), "url": u.get("html_url")} for u in data.get("items", [])]

    @mcp.tool()
    def res_web2_github_repo_releases(owner: str, repo: str, limit: int = 5) -> list[dict[str, Any]]:
        """Xem cac phien ban phat hanh (releases) moi nhat cua mot GitHub repo."""
        data = _get_json(f"https://api.github.com/repos/{owner}/{repo}/releases", {"per_page": max(1, min(limit, 15))})
        return [{"tag": r.get("tag_name"), "name": r.get("name"), "published_at": r.get("published_at"), "url": r.get("html_url")} for r in data]

    @mcp.tool()
    def res_web2_github_repo_languages(owner: str, repo: str) -> dict[str, int]:
        """Xem ty le ngon ngu lap trinh (bytes) cua mot GitHub repo."""
        return _get_json(f"https://api.github.com/repos/{owner}/{repo}/languages")

    @mcp.tool()
    def res_web2_github_repo_contributors(owner: str, repo: str, limit: int = 10) -> list[dict[str, Any]]:
        """Lay danh sach top contributors cua mot GitHub repo."""
        data = _get_json(f"https://api.github.com/repos/{owner}/{repo}/contributors", {"per_page": max(1, min(limit, 25))})
        return [{"login": c.get("login"), "contributions": c.get("contributions")} for c in data]

    @mcp.tool()
    def res_web2_gitlab_search_projects(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim du an cong khai tren GitLab.com."""
        data = _get_json("https://gitlab.com/api/v4/projects", {"search": query, "per_page": max(1, min(limit, 20))})
        return [{"name": p.get("name_with_namespace"), "stars": p.get("star_count"), "url": p.get("web_url")} for p in data]

    @mcp.tool()
    def res_web2_pypi_package_releases(package_name: str, limit: int = 10) -> dict[str, Any]:
        """Lay danh sach phien ban va metadata co ban cua goi Python tren PyPI."""
        data = _get_json(f"https://pypi.org/pypi/{quote(package_name)}/json")
        info = data.get("info", {})
        rels = list(data.get("releases", {}).keys())[-limit:]
        return {"name": info.get("name"), "latest": info.get("version"), "summary": info.get("summary"), "recent_versions": rels}

    @mcp.tool()
    def res_web2_npm_package_downloads_week(package_name: str) -> dict[str, Any]:
        """Xem luot tai trong 7 ngay qua cua goi JavaScript tren npm."""
        return _get_json(f"https://api.npmjs.org/downloads/point/last-week/{quote(package_name, safe='@/')}")

    @mcp.tool()
    def res_web2_crates_search(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim thu vien Rust tren crates.io."""
        data = _get_json("https://crates.io/api/v1/crates", {"q": query, "per_page": max(1, min(limit, 20))})
        return [{"name": c.get("name"), "version": c.get("max_version"), "downloads": c.get("downloads"), "description": c.get("description")} for c in data.get("crates", [])]

    @mcp.tool()
    def res_web2_rubygems_search(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim thu vien Ruby tren RubyGems.org."""
        data = _get_json("https://rubygems.org/api/v1/search.json", {"query": query})
        return [{"name": g.get("name"), "version": g.get("version"), "downloads": g.get("downloads"), "info": (g.get("info") or "")[:150]} for g in data[: max(1, min(limit, 20))]]

    @mcp.tool()
    def res_web2_packagist_search(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim goi PHP Composer tren Packagist.org."""
        data = _get_json("https://packagist.org/search.json", {"q": query, "per_page": max(1, min(limit, 20))})
        return [{"name": p.get("name"), "downloads": p.get("downloads"), "description": p.get("description"), "url": p.get("url")} for p in data.get("results", [])]

    @mcp.tool()
    def res_web2_maven_central_search(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim artifact Java/Kotlin tren Maven Central."""
        data = _get_json("https://search.maven.org/solrsearch/select", {"q": query, "rows": max(1, min(limit, 20)), "wt": "json"})
        return [{"group": d.get("g"), "artifact": d.get("a"), "latestVersion": d.get("latestVersion")} for d in data.get("response", {}).get("docs", [])]

    @mcp.tool()
    def res_web2_dockerhub_search(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim Docker image cong khai tren Docker Hub."""
        data = _get_json("https://hub.docker.com/v2/search/repositories/", {"query": query, "page_size": max(1, min(limit, 20))})
        return [{"name": r.get("repo_name"), "stars": r.get("star_count"), "official": r.get("is_official"), "description": (r.get("short_description") or "")[:150]} for r in data.get("results", [])]

    @mcp.tool()
    def res_web2_hn_algolia_search(query: str, limit: int = 10) -> list[dict[str, Any]]:
        """Tim bai viet/thao luan tren Hacker News qua Algolia API."""
        data = _get_json("https://hn.algolia.com/api/v1/search", {"query": query, "hitsPerPage": max(1, min(limit, 20))})
        return [{"title": h.get("title"), "url": h.get("url"), "points": h.get("points"), "author": h.get("author"), "created_at": h.get("created_at")} for h in data.get("hits", [])]

    @mcp.tool()
    def res_web2_devto_articles_by_tag(tag: str = "python", limit: int = 8) -> list[dict[str, Any]]:
        """Lay bai viet cong nghe moi tren Dev.to theo tag."""
        data = _get_json("https://dev.to/api/articles", {"tag": tag, "per_page": max(1, min(limit, 20))})
        return [{"title": a.get("title"), "url": a.get("url"), "reactions": a.get("positive_reactions_count"), "published_at": a.get("published_at")} for a in data]

    @mcp.tool()
    def res_web2_stackexchange_search(query: str, site: str = "stackoverflow", limit: int = 8) -> list[dict[str, Any]]:
        """Tim cau hoi lap trinh/chuyen mon tren StackExchange (mac dinh StackOverflow)."""
        data = _get_json("https://api.stackexchange.com/2.3/search/advanced", {"q": query, "site": site, "pagesize": max(1, min(limit, 20)), "sort": "relevance"})
        return [{"title": q.get("title"), "score": q.get("score"), "answered": q.get("is_answered"), "link": q.get("link")} for q in data.get("items", [])]

    @mcp.tool()
    def res_web2_lobsters_hottest(limit: int = 10) -> list[dict[str, Any]]:
        """Lay danh sach bai viet dang hot tren Lobste.rs (cong dong ky su phan mem)."""
        data = _get_json("https://lobste.rs/hottest.json")
        return [{"title": x.get("title"), "url": x.get("url") or x.get("comments_url"), "score": x.get("score"), "tags": x.get("tags")} for x in data[: max(1, min(limit, 20))]]

    @mcp.tool()
    def res_web2_reddit_subreddit_top(subreddit: str = "technology", time_filter: str = "week", limit: int = 8) -> list[dict[str, Any]]:
        """Lay top bai viet cua mot subreddit cong khai (day, week, month)."""
        data = _get_json(f"https://www.reddit.com/r/{quote(subreddit)}/top.json", {"t": time_filter, "limit": max(1, min(limit, 20))})
        return [{"title": c["data"].get("title"), "score": c["data"].get("score"), "url": c["data"].get("url")} for c in data.get("data", {}).get("children", [])]

    @mcp.tool()
    def res_web2_openlibrary_search_authors(name: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim tac gia sach tren Open Library."""
        data = _get_json("https://openlibrary.org/search/authors.json", {"q": name, "limit": max(1, min(limit, 20))})
        return [{"key": a.get("key"), "name": a.get("name"), "top_work": a.get("top_work"), "work_count": a.get("work_count")} for a in data.get("docs", [])]

    @mcp.tool()
    def res_web2_openlibrary_book_by_isbn(isbn: str) -> dict[str, Any]:
        """Tra cuu thong tin sach theo ma ISBN tren Open Library."""
        return _get_json(f"https://openlibrary.org/isbn/{quote(isbn.strip())}.json")

    @mcp.tool()
    def res_web2_tvmaze_search_shows(query: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim phim bo / chuong trinh truyen hinh tren TVMaze."""
        data = _get_json("https://api.tvmaze.com/search/shows", {"q": query})
        return [{"name": x["show"].get("name"), "premiered": x["show"].get("premiered"), "rating": x["show"].get("rating", {}).get("average"), "url": x["show"].get("url")} for x in data[:limit]]

    @mcp.tool()
    def res_web2_itunes_search(term: str, media: str = "podcast", limit: int = 8) -> list[dict[str, Any]]:
        """Tim podcast, nhac, sach noi, ung dung tren iTunes Search API."""
        data = _get_json("https://itunes.apple.com/search", {"term": term, "media": media, "limit": max(1, min(limit, 20))})
        return [{"name": x.get("trackName") or x.get("collectionName"), "artist": x.get("artistName"), "genre": x.get("primaryGenreName"), "url": x.get("trackViewUrl") or x.get("collectionViewUrl")} for x in data.get("results", [])]

    @mcp.tool()
    def res_web2_musicbrainz_artist_search(name: str, limit: int = 8) -> list[dict[str, Any]]:
        """Tim nghe si am nhac tren MusicBrainz API."""
        data = _get_json("https://musicbrainz.org/ws/2/artist/", {"query": name, "fmt": "json", "limit": max(1, min(limit, 20))})
        return [{"id": a.get("id"), "name": a.get("name"), "country": a.get("country"), "type": a.get("type")} for a in data.get("artists", [])]

    @mcp.tool()
    def res_web2_restcountries_by_region(region: str = "asia", limit: int = 20) -> list[dict[str, Any]]:
        """Liet ke quoc gia theo khu vuc (asia, europe, americas, africa, oceania)."""
        data = _get_json(f"https://restcountries.com/v3.1/region/{quote(region)}")
        return [{"name": c.get("name", {}).get("common"), "capital": c.get("capital"), "population": c.get("population")} for c in data[:limit]]

    @mcp.tool()
    def res_web2_restcountries_by_currency(currency_code: str = "USD") -> list[dict[str, Any]]:
        """Tim cac quoc gia su dung mot ma tien te (VD: EUR, USD, VND)."""
        data = _get_json(f"https://restcountries.com/v3.1/currency/{quote(currency_code)}")
        return [{"name": c.get("name", {}).get("common"), "cca2": c.get("cca2"), "region": c.get("region")} for c in data[:30]]

    @mcp.tool()
    def res_web2_frankfurter_historical_rate(date_ymd: str, base: str = "USD", target: str = "VND") -> dict[str, Any]:
        """Tra cuu ty gia ngoai te lich su theo ngay (YYYY-MM-DD) qua Frankfurter API."""
        return _get_json(f"https://api.frankfurter.app/{quote(date_ymd)}", {"from": base.upper(), "to": target.upper()})

    @mcp.tool()
    def res_web2_frankfurter_supported_currencies() -> dict[str, str]:
        """Liet ke tat ca ma tien te duoc ho tro boi Frankfurter API."""
        return _get_json("https://api.frankfurter.app/currencies")

    @mcp.tool()
    def res_web2_coingecko_trending() -> list[dict[str, Any]]:
        """Lay danh sach dong crypto dang xu huong (trending) tren CoinGecko."""
        data = _get_json("https://api.coingecko.com/api/v3/search/trending")
        return [{"id": c["item"].get("id"), "name": c["item"].get("name"), "symbol": c["item"].get("symbol"), "rank": c["item"].get("market_cap_rank")} for c in data.get("coins", [])]

    @mcp.tool()
    def res_web2_openmeteo_air_quality(latitude: float, longitude: float) -> dict[str, Any]:
        """Tra cuu chi so chat luong khong khi (PM2.5, PM10, US AQI) qua Open-Meteo."""
        return _get_json("https://air-quality-api.open-meteo.com/v1/air-quality", {"latitude": latitude, "longitude": longitude, "current": "us_aqi,pm10,pm2_5,carbon_monoxide"})

    @mcp.tool()
    def res_web2_openmeteo_elevation(latitude: float, longitude: float) -> dict[str, Any]:
        """Tra cuu do cao dia hinh (met) theo toa do kinh do/vi do."""
        return _get_json("https://api.open-meteo.com/v1/elevation", {"latitude": latitude, "longitude": longitude})

    @mcp.tool()
    def res_web2_worldbank_indicator_search(country_iso2: str = "VN", indicator: str = "SP.POP.TOTL", limit: int = 5) -> list[dict[str, Any]]:
        """Tra cuu chi so kinh te/xa hoi World Bank (VD: SP.POP.TOTL, NY.GDP.MKTP.CD)."""
        data = _get_json(f"https://api.worldbank.org/v2/country/{quote(country_iso2)}/indicator/{quote(indicator)}", {"format": "json", "per_page": limit})
        rows = data[1] if isinstance(data, list) and len(data) > 1 and isinstance(data[1], list) else []
        return [{"year": r.get("date"), "value": r.get("value"), "indicator": r.get("indicator", {}).get("value")} for r in rows]

    @mcp.tool()
    def res_web2_nager_public_holidays(year: int = 2026, country_code: str = "VN") -> list[dict[str, Any]]:
        """Tra cuu lich ngay le quoc gia theo nam va ma nuoc (ISO-2)."""
        data = _get_json(f"https://date.nager.at/api/v3/PublicHolidays/{year}/{quote(country_code.upper())}")
        return [{"date": x.get("date"), "localName": x.get("localName"), "name": x.get("name")} for x in data[:30]]

    @mcp.tool()
    def res_web2_nominatim_reverse_geocode(lat: float, lon: float) -> dict[str, Any]:
        """Chuyen doi toa do GPS (lat, lon) sang dia chi hanh chinh qua OpenStreetMap Nominatim."""
        data = _get_json("https://nominatim.openstreetmap.org/reverse", {"lat": lat, "lon": lon, "format": "json"})
        return {"display_name": data.get("display_name"), "address": data.get("address")}

    @mcp.tool()
    def res_web2_dictionary_en_define(word: str) -> dict[str, Any]:
        """Tra nghia, phien am va vi du tu tieng Anh qua Free Dictionary API."""
        data = _get_json(f"https://api.dictionaryapi.dev/api/v2/entries/en/{quote(word)}")
        item = data[0] if isinstance(data, list) and data else {}
        meanings = [{"partOfSpeech": m.get("partOfSpeech"), "definitions": [d.get("definition") for d in m.get("definitions", [])[:3]]} for m in item.get("meanings", [])[:3]]
        return {"word": item.get("word"), "phonetic": item.get("phonetic"), "meanings": meanings}

    @mcp.tool()
    def res_web2_datamuse_similar_words(word: str, limit: int = 12) -> list[str]:
        """Tim tu dong nghia / gan nghia tieng Anh qua Datamuse API."""
        data = _get_json("https://api.datamuse.com/words", {"ml": word, "max": max(1, min(limit, 30))})
        return [x.get("word", "") for x in data]

    @mcp.tool()
    def res_web2_rss_feed_parse_url(feed_url: str, limit: int = 10) -> list[dict[str, str]]:
        """Doc va phan tich bat ky RSS/Atom feed cong khai nao thanh danh sach tin."""
        xml_txt = _get_text(feed_url)
        root = ET.fromstring(xml_txt)
        items = []
        for item in root.findall(".//item")[:limit]:
            items.append({
                "title": (item.findtext("title") or "").strip(),
                "link": (item.findtext("link") or "").strip(),
                "pubDate": (item.findtext("pubDate") or "").strip(),
            })
        if not items:
            ns = {"a": "http://www.w3.org/2005/Atom"}
            for entry in root.findall(".//a:entry", ns)[:limit]:
                link_el = entry.find("a:link", ns)
                items.append({
                    "title": (entry.findtext("a:title", "", ns) or "").strip(),
                    "link": link_el.attrib.get("href", "") if link_el is not None else "",
                    "pubDate": (entry.findtext("a:updated", "", ns) or "").strip(),
                })
        return items
