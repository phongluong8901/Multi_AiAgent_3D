import re
import xml.etree.ElementTree as ET
from urllib.parse import quote_plus
import requests

UA = {"User-Agent": "Mozilla/5.0 (compatible; MCP-Research/1.0)"}


def register_research_tools(mcp):
    @mcp.tool()
    def res_web_search_ddg(query: str, max_results: int = 8) -> list[dict]:
        """Tim kiem web thoi gian thuc bang DuckDuckGo HTML (khong can API key)."""
        url = f"https://html.duckduckgo.com/html/?q={quote_plus(query)}"
        resp = requests.get(url, headers=UA, timeout=15)
        resp.raise_for_status()
        results = []
        for m in re.finditer(r'<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)</a>', resp.text):
            href, raw_title = m.group(1), m.group(2)
            title = re.sub(r"<[^>]+>", "", raw_title).strip()
            results.append({"title": title, "url": href})
            if len(results) >= max(1, min(max_results, 20)):
                break
        return results

    @mcp.tool()
    def res_wikipedia_search(query: str, lang: str = "vi", limit: int = 8) -> list[dict]:
        """Tim kiem bai viet tren Wikipedia (mac dinh tieng Viet 'vi' hoac 'en')."""
        url = f"https://{lang}.wikipedia.org/w/api.php"
        r = requests.get(
            url,
            params={"action": "query", "list": "search", "srsearch": query, "srlimit": limit, "format": "json"},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        items = r.json().get("query", {}).get("search", [])
        return [
            {
                "title": it.get("title", ""),
                "snippet": re.sub(r"<[^>]+>", "", it.get("snippet", "")),
                "url": f"https://{lang}.wikipedia.org/wiki/{quote_plus(it.get('title', '').replace(' ', '_'))}",
            }
            for it in items
        ]

    @mcp.tool()
    def res_wikipedia_summary(title: str, lang: str = "vi") -> dict:
        """Lay tom tat chi tiet mot bai viet Wikipedia theo tieu de."""
        slug = quote_plus(title.strip().replace(" ", "_"))
        r = requests.get(f"https://{lang}.wikipedia.org/api/rest_v1/page/summary/{slug}", headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {
            "title": d.get("title", ""),
            "description": d.get("description", ""),
            "extract": d.get("extract", ""),
            "url": d.get("content_urls", {}).get("desktop", {}).get("page", ""),
        }

    @mcp.tool()
    def res_arxiv_search(query: str, max_results: int = 8) -> list[dict]:
        """Tim kiem bai bao khoa hoc va preprint tren arXiv theo tu khoa."""
        r = requests.get(
            "http://export.arxiv.org/api/query",
            params={"search_query": f"all:{query}", "start": 0, "max_results": max(1, min(max_results, 20))},
            headers=UA,
            timeout=20,
        )
        r.raise_for_status()
        root = ET.fromstring(r.text)
        ns = {"a": "http://www.w3.org/2005/Atom"}
        papers = []
        for entry in root.findall("a:entry", ns):
            papers.append({
                "title": (entry.findtext("a:title", "", ns) or "").strip().replace("\n", " "),
                "published": (entry.findtext("a:published", "", ns) or "")[:10],
                "summary": (entry.findtext("a:summary", "", ns) or "").strip().replace("\n", " ")[:400],
                "url": (entry.findtext("a:id", "", ns) or "").strip(),
            })
        return papers

    @mcp.tool()
    def res_hackernews_top(limit: int = 10) -> list[dict]:
        """Lay danh sach tin tuc cong nghe noi bat nhat tren Hacker News."""
        ids = requests.get("https://hacker-news.firebaseio.com/v0/topstories.json", timeout=15).json()[: max(1, min(limit, 25))]
        out = []
        for sid in ids:
            it = requests.get(f"https://hacker-news.firebaseio.com/v0/item/{sid}.json", timeout=10).json() or {}
            out.append({
                "title": it.get("title", ""),
                "score": it.get("score", 0),
                "by": it.get("by", ""),
                "url": it.get("url", f"https://news.ycombinator.com/item?id={sid}"),
            })
        return out

    @mcp.tool()
    def res_read_rss_feed(feed_url: str, limit: int = 12) -> list[dict]:
        """Doc danh sach bai viet moi nhat tu bat ky nguon RSS/Atom feed nao."""
        r = requests.get(feed_url, headers=UA, timeout=15)
        r.raise_for_status()
        root = ET.fromstring(r.text)
        items = []
        for item in root.findall(".//item")[: max(1, min(limit, 30))]:
            items.append({
                "title": (item.findtext("title") or "").strip(),
                "link": (item.findtext("link") or "").strip(),
                "pubDate": (item.findtext("pubDate") or "").strip(),
            })
        if not items:
            ns = {"a": "http://www.w3.org/2005/Atom"}
            for entry in root.findall(".//a:entry", ns)[: max(1, min(limit, 30))]:
                link_el = entry.find("a:link", ns)
                items.append({
                    "title": (entry.findtext("a:title", "", ns) or "").strip(),
                    "link": link_el.attrib.get("href", "") if link_el is not None else "",
                    "pubDate": (entry.findtext("a:updated", "", ns) or "").strip(),
                })
        return items

    @mcp.tool()
    def res_vn_tech_news(limit: int = 10) -> list[dict]:
        """Lay tin tuc cong nghe moi nhat tu VnExpress So Hoa (RSS)."""
        return res_read_rss_feed("https://vnexpress.net/rss/so-hoa.rss", limit=limit)

    @mcp.tool()
    def res_github_search_repos(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem repository ma nguon mo tren GitHub theo tu khoa (khong can token)."""
        r = requests.get(
            "https://api.github.com/search/repositories",
            params={"q": query, "sort": "stars", "order": "desc", "per_page": max(1, min(limit, 20))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [
            {
                "full_name": it.get("full_name", ""),
                "stars": it.get("stargazers_count", 0),
                "language": it.get("language", ""),
                "description": (it.get("description") or "")[:200],
                "url": it.get("html_url", ""),
            }
            for it in r.json().get("items", [])
        ]

    @mcp.tool()
    def res_github_repo_info(owner: str, repo: str) -> dict:
        """Xem thong tin chi tiet cua mot repository GitHub (stars, forks, license, release, mo ta)."""
        r = requests.get(f"https://api.github.com/repos/{owner}/{repo}", headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {
            "full_name": d.get("full_name", ""),
            "stars": d.get("stargazers_count", 0),
            "forks": d.get("forks_count", 0),
            "open_issues": d.get("open_issues_count", 0),
            "language": d.get("language", ""),
            "license": (d.get("license") or {}).get("spdx_id", ""),
            "updated_at": d.get("updated_at", ""),
            "description": d.get("description", ""),
            "url": d.get("html_url", ""),
        }

    @mcp.tool()
    def res_github_latest_release(owner: str, repo: str) -> dict:
        """Xem phien ban release moi nhat cua mot repository GitHub."""
        r = requests.get(f"https://api.github.com/repos/{owner}/{repo}/releases/latest", headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {
            "tag_name": d.get("tag_name", ""),
            "name": d.get("name", ""),
            "published_at": d.get("published_at", ""),
            "url": d.get("html_url", ""),
            "notes_preview": (d.get("body") or "")[:1000],
        }

    @mcp.tool()
    def res_pypi_package_info(package_name: str) -> dict:
        """Tra cuu thong tin phien ban moi nhat va mo ta cua mot thu vien Python tren PyPI."""
        r = requests.get(f"https://pypi.org/pypi/{package_name.strip()}/json", headers=UA, timeout=15)
        r.raise_for_status()
        info = r.json().get("info", {})
        return {
            "name": info.get("name", ""),
            "version": info.get("version", ""),
            "summary": info.get("summary", ""),
            "requires_python": info.get("requires_python", ""),
            "home_page": info.get("home_page") or info.get("project_url", ""),
        }

    @mcp.tool()
    def res_npm_package_info(package_name: str) -> dict:
        """Tra cuu thong tin phien ban moi nhat va mo ta cua mot goi JavaScript/Node tren npm registry."""
        r = requests.get(f"https://registry.npmjs.org/{package_name.strip()}", headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json()
        latest = d.get("dist-tags", {}).get("latest", "")
        return {
            "name": d.get("name", ""),
            "latest_version": latest,
            "description": d.get("description", ""),
            "license": d.get("license", ""),
            "homepage": d.get("homepage", ""),
        }

    @mcp.tool()
    def res_geocode_city(city_name: str) -> list[dict]:
        """Tim toa do (vi do, kinh do, quoc gia, mui gio) cua mot thanh pho qua Open-Meteo Geocoding."""
        r = requests.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={"name": city_name, "count": 5, "language": "vi", "format": "json"},
            timeout=15,
        )
        r.raise_for_status()
        return [
            {
                "name": x.get("name", ""),
                "country": x.get("country", ""),
                "latitude": x.get("latitude"),
                "longitude": x.get("longitude"),
                "timezone": x.get("timezone", ""),
            }
            for x in r.json().get("results", [])
        ]

    @mcp.tool()
    def res_weather_current(city_name: str = "Hanoi") -> dict:
        """Xem thoi tiet hien tai (nhiet do, do am, toc do gio) cua bat ky thanh pho nao qua Open-Meteo."""
        geo = res_geocode_city(city_name)
        if not geo:
            raise ValueError(f"Khong tim thay thanh pho: {city_name}")
        loc = geo[0]
        r = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": loc["latitude"],
                "longitude": loc["longitude"],
                "current": "temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,precipitation",
                "timezone": "auto",
            },
            timeout=15,
        )
        r.raise_for_status()
        return {"location": loc, "current": r.json().get("current", {})}

    @mcp.tool()
    def res_weather_forecast_7days(city_name: str = "Hanoi") -> dict:
        """Xem du bao thoi tiet 7 ngay toi (nhiet do min/max, luong mua) cua mot thanh pho."""
        geo = res_geocode_city(city_name)
        if not geo:
            raise ValueError(f"Khong tim thay thanh pho: {city_name}")
        loc = geo[0]
        r = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": loc["latitude"],
                "longitude": loc["longitude"],
                "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum",
                "timezone": "auto",
            },
            timeout=15,
        )
        r.raise_for_status()
        return {"location": loc, "daily": r.json().get("daily", {})}

    @mcp.tool()
    def res_exchange_rates(base_currency: str = "USD", targets: list[str] | None = None) -> dict:
        """Tra cuu ty gia ngoai te thoi gian thuc (VD: USD -> VND, EUR, JPY) khong can API key."""
        base = base_currency.strip().upper()
        r = requests.get(f"https://open.er-api.com/v6/latest/{base}", timeout=15)
        r.raise_for_status()
        data = r.json()
        rates = data.get("rates", {})
        want = [c.upper() for c in (targets or ["VND", "EUR", "JPY", "GBP", "CNY", "SGD"])]
        return {
            "base": base,
            "updated_utc": data.get("time_last_update_utc", ""),
            "rates": {k: rates.get(k) for k in want if k in rates},
        }

    @mcp.tool()
    def res_crypto_prices(coin_ids: list[str] | None = None, vs_currency: str = "usd") -> dict:
        """Tra cuu gia va bien dong 24h cua cac dong Crypto (bitcoin, ethereum, solana...) qua CoinGecko."""
        ids = ",".join(coin_ids or ["bitcoin", "ethereum", "solana", "binancecoin"])
        vs = vs_currency.strip().lower()
        r = requests.get(
            "https://api.coingecko.com/api/v3/simple/price",
            params={"ids": ids, "vs_currencies": vs, "include_24hr_change": "true"},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_country_info(country_name: str = "Vietnam") -> dict:
        """Tra cuu thong tin quoc gia (thu do, dan so, dien tich, tien te, ngon ngu) qua REST Countries."""
        r = requests.get(f"https://restcountries.com/v3.1/name/{quote_plus(country_name)}", timeout=15)
        r.raise_for_status()
        c = r.json()[0]
        return {
            "name": c.get("name", {}).get("common", ""),
            "official_name": c.get("name", {}).get("official", ""),
            "capital": c.get("capital", []),
            "region": c.get("region", ""),
            "population": c.get("population", 0),
            "area_km2": c.get("area", 0),
            "currencies": list((c.get("currencies") or {}).keys()),
            "timezones": c.get("timezones", []),
        }

    @mcp.tool()
    def res_public_holidays(year: int = 2026, country_code: str = "VN") -> list[dict]:
        """Tra cuu danh sach ngay nghi le chinh thuc cua mot quoc gia trong nam (VD: VN, US, JP)."""
        r = requests.get(f"https://date.nager.at/api/v3/PublicHolidays/{year}/{country_code.upper()}", timeout=15)
        r.raise_for_status()
        return [{"date": h.get("date", ""), "localName": h.get("localName", ""), "name": h.get("name", "")} for h in r.json()]

    @mcp.tool()
    def res_ip_geolocation(ip_address: str = "") -> dict:
        """Tra cuu vi tri dia ly va nha mang ISP cua mot dia chi IP cong khai (de trong de xem IP hien tai)."""
        target = ip_address.strip()
        url = f"http://ip-api.com/json/{target}" if target else "http://ip-api.com/json/"
        r = requests.get(url, timeout=12)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_dictionary_define(word: str) -> dict:
        """Tra tu dien tieng Anh (phien am, tu loai, dinh nghia, vi du) qua Free Dictionary API."""
        r = requests.get(f"https://api.dictionaryapi.dev/api/v2/entries/en/{quote_plus(word.strip())}", timeout=12)
        r.raise_for_status()
        entry = r.json()[0]
        meanings = []
        for m in entry.get("meanings", []):
            defs = [d.get("definition", "") for d in m.get("definitions", [])[:3]]
            meanings.append({"part_of_speech": m.get("partOfSpeech", ""), "definitions": defs})
        return {"word": entry.get("word", word), "phonetic": entry.get("phonetic", ""), "meanings": meanings}

    @mcp.tool()
    def res_stackoverflow_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem cau hoi va giai phap lap trinh tren StackOverflow theo tu khoa."""
        r = requests.get(
            "https://api.stackexchange.com/2.3/search/advanced",
            params={"order": "desc", "sort": "votes", "q": query, "site": "stackoverflow", "pagesize": max(1, min(limit, 15))},
            timeout=15,
        )
        r.raise_for_status()
        return [
            {
                "title": it.get("title", ""),
                "score": it.get("score", 0),
                "is_answered": it.get("is_answered", False),
                "link": it.get("link", ""),
            }
            for it in r.json().get("items", [])
        ]

    @mcp.tool()
    def res_cve_lookup(cve_id: str) -> dict:
        """Tra cuu thong tin cong khai mot ma lo hong bao mat CVE (VD: CVE-2021-44228) tu NVD API."""
        cid = cve_id.strip().upper()
        r = requests.get("https://services.nvd.nist.gov/rest/json/cves/2.0", params={"cveId": cid}, headers=UA, timeout=20)
        r.raise_for_status()
        vulns = r.json().get("vulnerabilities", [])
        if not vulns:
            return {"cve_id": cid, "found": False}
        cve = vulns[0].get("cve", {})
        descs = [d.get("value", "") for d in cve.get("descriptions", []) if d.get("lang") == "en"]
        return {
            "cve_id": cid,
            "found": True,
            "published": cve.get("published", ""),
            "vuln_status": cve.get("vulnStatus", ""),
            "description": descs[0][:1000] if descs else "",
        }

    @mcp.tool()
    def res_world_time(timezone_name: str = "Asia/Ho_Chi_Minh") -> dict:
        """Xem gio hien tai tai bat ky mui gio quoc te nao (VD: Asia/Ho_Chi_Minh, America/New_York, Asia/Tokyo)."""
        from datetime import datetime, timedelta, timezone

        tz_name = timezone_name.strip()
        try:
            from zoneinfo import ZoneInfo

            dt = datetime.now(ZoneInfo(tz_name))
            return {"timezone": tz_name, "datetime_iso": dt.isoformat(timespec="seconds"), "utc_offset": dt.strftime("%z")}
        except Exception:
            common_offsets = {
                "Asia/Ho_Chi_Minh": 7, "Asia/Bangkok": 7, "Asia/Singapore": 8,
                "Asia/Tokyo": 9, "Asia/Seoul": 9, "UTC": 0, "Europe/London": 0,
                "Europe/Paris": 1, "America/New_York": -5, "America/Los_Angeles": -8,
            }
            if tz_name in common_offsets:
                tz = timezone(timedelta(hours=common_offsets[tz_name]))
                dt = datetime.now(tz)
                return {"timezone": tz_name, "datetime_iso": dt.isoformat(timespec="seconds"), "utc_offset": dt.strftime("%z")}
            r = requests.get("https://timeapi.io/api/Time/current/zone", params={"timeZone": tz_name}, timeout=12)
            r.raise_for_status()
            return r.json()

    @mcp.tool()
    def res_fetch_article_markdown(url: str, max_chars: int = 12000) -> dict:
        """Tai va chuyen noi dung chinh cua mot bai bao/trang tai lieu web sang van ban sach de tom tat."""
        r = requests.get(url, headers=UA, timeout=20)
        r.raise_for_status()
        html = r.text
        title_m = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
        title = re.sub(r"\s+", " ", title_m.group(1)).strip() if title_m else ""
        cleaned = re.sub(r"<(script|style|noscript|nav|footer)[^>]*>.*?</\1>", " ", html, flags=re.I | re.S)
        cleaned = re.sub(r"<[^>]+>", " ", cleaned)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        return {"url": r.url, "title": title, "content": cleaned[:max_chars]}
