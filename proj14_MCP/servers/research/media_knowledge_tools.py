import xml.etree.ElementTree as ET
from datetime import datetime
from urllib.parse import quote_plus
import requests
from research_tools import UA


def _rss(url: str, limit: int = 10) -> list[dict]:
    r = requests.get(url, headers=UA, timeout=15)
    r.raise_for_status()
    root = ET.fromstring(r.text)
    out = [
        {"title": (it.findtext("title") or "").strip(), "link": (it.findtext("link") or "").strip(), "pubDate": (it.findtext("pubDate") or "").strip()}
        for it in root.findall(".//item")[: max(1, min(limit, 25))]
    ]
    if not out:
        ns = {"a": "http://www.w3.org/2005/Atom"}
        for e in root.findall(".//a:entry", ns)[: max(1, min(limit, 25))]:
            lk = e.find("a:link", ns)
            out.append({"title": (e.findtext("a:title", "", ns) or "").strip(), "link": lk.attrib.get("href", "") if lk is not None else "", "pubDate": (e.findtext("a:updated", "", ns) or "").strip()})
    return out


def register_media_knowledge_tools(mcp):
    @mcp.tool()
    def res_vn_tuoitre_news(limit: int = 10) -> list[dict]:
        """Doc tin tuc moi nhat tu Bao Tuoi Tre RSS."""
        return _rss("https://tuoitre.vn/rss/tin-moi-nhat.rss", limit)

    @mcp.tool()
    def res_vn_thanhnien_news(limit: int = 10) -> list[dict]:
        """Doc tin tuc moi nhat tu Bao Thanh Nien RSS."""
        return _rss("https://thanhnien.vn/rss/home.rss", limit)

    @mcp.tool()
    def res_vn_dantri_news(limit: int = 10) -> list[dict]:
        """Doc tin tuc moi nhat tu Bao Dan Tri RSS."""
        return _rss("https://dantri.com.vn/rss/home.rss", limit)

    @mcp.tool()
    def res_wired_tech_rss(limit: int = 10) -> list[dict]:
        """Doc tin tuc cong nghe quoc te tu Wired RSS."""
        return _rss("https://www.wired.com/feed/rss", limit)

    @mcp.tool()
    def res_arstechnica_rss(limit: int = 10) -> list[dict]:
        """Doc tin tuc cong nghe chuyen sau tu Ars Technica RSS."""
        return _rss("https://feeds.arstechnica.com/arstechnica/index", limit)

    @mcp.tool()
    def res_mit_tech_review_rss(limit: int = 10) -> list[dict]:
        """Doc bai viet cong nghe & AI tu MIT Technology Review RSS."""
        return _rss("https://www.technologyreview.com/feed/", limit)

    @mcp.tool()
    def res_nature_news_rss(limit: int = 10) -> list[dict]:
        """Doc tin tuc khoa hoc moi nhat tu tap chi Nature RSS."""
        return _rss("https://www.nature.com/nature.rss", limit)

    @mcp.tool()
    def res_science_daily_rss(limit: int = 10) -> list[dict]:
        """Doc tin tuc khoa hoc tong hop tu ScienceDaily RSS."""
        return _rss("https://www.sciencedaily.com/rss/top/science.xml", limit)

    @mcp.tool()
    def res_google_news_rss_search(query: str, lang: str = "vi", limit: int = 10) -> list[dict]:
        """Tim kiem tin tuc moi nhat theo tu khoa qua Google News RSS (khong can API key)."""
        hl = "vi" if lang == "vi" else "en-US"
        gl = "VN" if lang == "vi" else "US"
        ceid = "VN:vi" if lang == "vi" else "US:en"
        url = f"https://news.google.com/rss/search?q={quote_plus(query)}&hl={hl}&gl={gl}&ceid={ceid}"
        return _rss(url, limit)

    @mcp.tool()
    def res_openlibrary_author_works(author_name: str, limit: int = 10) -> list[dict]:
        """Tim tac pham cua mot tac gia tren OpenLibrary."""
        r = requests.get("https://openlibrary.org/search.json", params={"author": author_name, "limit": max(1, min(limit, 20))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"title": b.get("title"), "year": b.get("first_publish_year")} for b in r.json().get("docs", [])]

    @mcp.tool()
    def res_gutenberg_search_books(query: str, limit: int = 8) -> list[dict]:
        """Tim sach dien tu mien phi (Public Domain) tren Project Gutenberg qua Gutendex."""
        r = requests.get("https://gutendex.com/books", params={"search": query}, timeout=15)
        r.raise_for_status()
        return [{"id": b.get("id"), "title": b.get("title"), "authors": [a.get("name") for a in b.get("authors", [])], "downloads": b.get("download_count")} for b in r.json().get("results", [])[: max(1, min(limit, 20))]]

    @mcp.tool()
    def res_wikibooks_search(query: str, lang: str = "en", limit: int = 8) -> list[dict]:
        """Tim sach giao trinh mo tren Wikibooks."""
        r = requests.get(f"https://{lang}.wikibooks.org/w/api.php", params={"action": "query", "list": "search", "srsearch": query, "srlimit": limit, "format": "json"}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"title": x.get("title"), "url": f"https://{lang}.wikibooks.org/wiki/{quote_plus(x.get('title', '').replace(' ', '_'))}"} for x in r.json().get("query", {}).get("search", [])]

    @mcp.tool()
    def res_wiktionary_define(word: str, lang: str = "en") -> dict:
        """Tra dinh nghia tu vung tren Wiktionary REST API."""
        r = requests.get(f"https://{lang}.wiktionary.org/api/rest_v1/page/definition/{quote_plus(word.strip())}", headers=UA, timeout=15)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_wikiquote_search(query: str, lang: str = "en", limit: int = 6) -> list[str]:
        """Tim trang trich dan danh ngon tren Wikiquote."""
        r = requests.get(f"https://{lang}.wikiquote.org/w/api.php", params={"action": "query", "list": "search", "srsearch": query, "srlimit": limit, "format": "json"}, headers=UA, timeout=15)
        r.raise_for_status()
        return [x.get("title", "") for x in r.json().get("query", {}).get("search", [])]

    @mcp.tool()
    def res_datamuse_synonyms(word: str, limit: int = 12) -> list[str]:
        """Tim tu dong nghia tieng Anh qua Datamuse API."""
        r = requests.get("https://api.datamuse.com/words", params={"ml": word.strip(), "max": max(1, min(limit, 30))}, timeout=12)
        r.raise_for_status()
        return [x.get("word", "") for x in r.json()]

    @mcp.tool()
    def res_datamuse_related_topics(word: str, limit: int = 12) -> list[str]:
        """Tim cac tu lien quan theo ngu canh tieng Anh qua Datamuse API."""
        r = requests.get("https://api.datamuse.com/words", params={"rel_trg": word.strip(), "max": max(1, min(limit, 30))}, timeout=12)
        r.raise_for_status()
        return [x.get("word", "") for x in r.json()]

    @mcp.tool()
    def res_tvmaze_search_shows(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem phim bo / chuong trinh truyen hinh tren TVMaze."""
        r = requests.get("https://api.tvmaze.com/search/shows", params={"q": query}, timeout=12)
        r.raise_for_status()
        return [{"name": x["show"].get("name"), "premiered": x["show"].get("premiered"), "rating": x["show"].get("rating", {}).get("average"), "url": x["show"].get("url")} for x in r.json()[: max(1, min(limit, 15))]]

    @mcp.tool()
    def res_musicbrainz_artist_search(artist_name: str, limit: int = 8) -> list[dict]:
        """Tim kiem thong tin nghe si / ban nhac tren MusicBrainz."""
        r = requests.get("https://musicbrainz.org/ws/2/artist/", params={"query": artist_name, "fmt": "json", "limit": max(1, min(limit, 15))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"name": a.get("name"), "country": a.get("country"), "type": a.get("type")} for a in r.json().get("artists", [])]

    @mcp.tool()
    def res_met_museum_art_search(query: str, limit: int = 8) -> dict:
        """Tim kiem tac pham nghe thuat trong bo suu tap Bao tang Metropolitan (The Met)."""
        r = requests.get("https://collectionapi.metmuseum.org/public/collection/v1/search", params={"q": query}, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"total": d.get("total", 0), "object_ids": (d.get("objectIDs") or [])[: max(1, min(limit, 20))]}

    @mcp.tool()
    def res_restcountries_by_region(region: str = "Asia", limit: int = 20) -> list[dict]:
        """Liet ke cac quoc gia theo chau luc (Asia, Europe, Americas, Africa, Oceania)."""
        r = requests.get(f"https://restcountries.com/v3.1/region/{quote_plus(region.strip())}", timeout=15)
        r.raise_for_status()
        return [{"name": c.get("name", {}).get("common"), "capital": c.get("capital", []), "population": c.get("population")} for c in r.json()[: max(1, min(limit, 50))]]

    @mcp.tool()
    def res_restcountries_by_currency(currency_code: str = "EUR") -> list[str]:
        """Tim cac quoc gia dang su dung mot ma tien te (VD: EUR, USD, VND)."""
        r = requests.get(f"https://restcountries.com/v3.1/currency/{quote_plus(currency_code.strip())}", timeout=15)
        r.raise_for_status()
        return [c.get("name", {}).get("common", "") for c in r.json()]

    @mcp.tool()
    def res_nager_next_holidays(country_code: str = "VN") -> list[dict]:
        """Xem cac ngay nghi le sap toi trong 365 ngay toi cua mot quoc gia."""
        r = requests.get(f"https://date.nager.at/api/v3/NextPublicHolidays/{country_code.upper()}", timeout=15)
        r.raise_for_status()
        return [{"date": h.get("date"), "localName": h.get("localName"), "name": h.get("name")} for h in r.json()]

    @mcp.tool()
    def res_wikipedia_on_this_day(month: int = 0, day: int = 0, lang: str = "en", limit: int = 8) -> list[dict]:
        """Xem cac su kien lich su dien ra vao ngay nay trong lich su tren Wikipedia."""
        now = datetime.now()
        m = month or now.month
        d = day or now.day
        r = requests.get(f"https://{lang}.wikipedia.org/api/rest_v1/feed/onthisday/events/{m:02d}/{d:02d}", headers=UA, timeout=15)
        r.raise_for_status()
        return [{"year": e.get("year"), "text": e.get("text", "")[:220]} for e in r.json().get("events", [])[: max(1, min(limit, 20))]]

    @mcp.tool()
    def res_daily_quote() -> dict:
        """Lay mot cau danh ngon truyen cam hung ngau nhien tu ZenQuotes API."""
        r = requests.get("https://zenquotes.io/api/random", timeout=12)
        r.raise_for_status()
        item = r.json()[0]
        return {"quote": item.get("q", ""), "author": item.get("a", "")}

    @mcp.tool()
    def res_reuters_world_rss(limit: int = 10) -> list[dict]:
        """Doc tin tuc the gioi tong hop tu BBC World News RSS."""
        return _rss("https://feeds.bbci.co.uk/news/world/rss.xml", limit)
