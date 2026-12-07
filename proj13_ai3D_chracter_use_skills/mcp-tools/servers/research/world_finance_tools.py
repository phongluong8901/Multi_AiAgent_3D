import math
import mimetypes
import xml.etree.ElementTree as ET
from http import HTTPStatus
from urllib.parse import quote_plus
import requests
from research_tools import UA


def _geocode_city(city_name: str) -> list[dict]:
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


def _read_rss(feed_url: str, limit: int = 10) -> list[dict]:
    r = requests.get(feed_url, headers=UA, timeout=15)
    r.raise_for_status()
    root = ET.fromstring(r.text)
    items = [
        {"title": (it.findtext("title") or "").strip(), "link": (it.findtext("link") or "").strip(), "pubDate": (it.findtext("pubDate") or "").strip()}
        for it in root.findall(".//item")[: max(1, min(limit, 30))]
    ]
    if not items:
        ns = {"a": "http://www.w3.org/2005/Atom"}
        for entry in root.findall(".//a:entry", ns)[: max(1, min(limit, 30))]:
            lk = entry.find("a:link", ns)
            items.append({
                "title": (entry.findtext("a:title", "", ns) or "").strip(),
                "link": lk.attrib.get("href", "") if lk is not None else "",
                "pubDate": (entry.findtext("a:updated", "", ns) or "").strip(),
            })
    return items


def register_world_finance_tools(mcp):
    @mcp.tool()
    def res_air_quality_current(city_name: str = "Hanoi") -> dict:
        """Xem chi so chat luong khong khi (AQI, PM2.5, PM10) cua thanh pho qua Open-Meteo."""
        geo = _geocode_city(city_name)
        if not geo:
            raise ValueError(f"Khong tim thay thanh pho: {city_name}")
        loc = geo[0]
        r = requests.get(
            "https://air-quality-api.open-meteo.com/v1/air-quality",
            params={"latitude": loc["latitude"], "longitude": loc["longitude"], "current": "us_aqi,pm10,pm2_5"},
            timeout=15,
        )
        r.raise_for_status()
        return {"location": loc, "air_quality": r.json().get("current", {})}

    @mcp.tool()
    def res_weather_hourly_24h(city_name: str = "Hanoi") -> dict:
        """Du bao thoi tiet tung gio trong 24 gio toi cua mot thanh pho."""
        geo = _geocode_city(city_name)
        if not geo:
            raise ValueError(f"Khong tim thay thanh pho: {city_name}")
        loc = geo[0]
        r = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={"latitude": loc["latitude"], "longitude": loc["longitude"], "hourly": "temperature_2m,precipitation_probability", "forecast_days": 1, "timezone": "auto"},
            timeout=15,
        )
        r.raise_for_status()
        return {"location": loc, "hourly": r.json().get("hourly", {})}

    @mcp.tool()
    def res_sunrise_sunset(city_name: str = "Hanoi") -> dict:
        """Xem gio mat troi moc, lan va do dai ban ngay cua mot thanh pho."""
        geo = _geocode_city(city_name)
        if not geo:
            raise ValueError(f"Khong tim thay thanh pho: {city_name}")
        loc = geo[0]
        r = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={"latitude": loc["latitude"], "longitude": loc["longitude"], "daily": "sunrise,sunset,daylight_duration", "forecast_days": 1, "timezone": "auto"},
            timeout=15,
        )
        r.raise_for_status()
        return {"location": loc, "sun": r.json().get("daily", {})}

    @mcp.tool()
    def res_elevation_lookup(latitude: float, longitude: float) -> dict:
        """Tra cuu do cao so voi muc nuoc bien (met) theo toa do vi do/kinh do."""
        r = requests.get("https://api.open-meteo.com/v1/elevation", params={"latitude": latitude, "longitude": longitude}, timeout=12)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_currency_convert(amount: float, from_currency: str = "USD", to_currency: str = "VND") -> dict:
        """Quy doi so tien giua 2 loai tien te theo ty gia thoi gian thuc."""
        src, dst = from_currency.strip().upper(), to_currency.strip().upper()
        r = requests.get(f"https://open.er-api.com/v6/latest/{src}", timeout=15)
        r.raise_for_status()
        rate = r.json().get("rates", {}).get(dst)
        if rate is None:
            raise ValueError(f"Khong ho tro ma tien te: {dst}")
        return {"amount": amount, "from": src, "to": dst, "rate": rate, "converted": round(amount * rate, 2)}

    @mcp.tool()
    def res_crypto_top_market(limit: int = 10, vs_currency: str = "usd") -> list[dict]:
        """Xem top dong Crypto theo von hoa thi truong qua CoinGecko."""
        r = requests.get(
            "https://api.coingecko.com/api/v3/coins/markets",
            params={"vs_currency": vs_currency.lower(), "order": "market_cap_desc", "per_page": max(1, min(limit, 25)), "page": 1},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [
            {"rank": c.get("market_cap_rank"), "id": c.get("id"), "symbol": c.get("symbol"), "price": c.get("current_price"), "change_24h_pct": c.get("price_change_percentage_24h")}
            for c in r.json()
        ]

    @mcp.tool()
    def res_crypto_coin_detail(coin_id: str = "bitcoin") -> dict:
        """Xem thong tin chi tiet mot dong Crypto (gia, ATH, cung luu hanh, mo ta) qua CoinGecko."""
        r = requests.get(
            f"https://api.coingecko.com/api/v3/coins/{coin_id.strip().lower()}",
            params={"localization": "false", "tickers": "false", "community_data": "false", "developer_data": "false"},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        d = r.json()
        md = d.get("market_data", {})
        return {
            "id": d.get("id"),
            "name": d.get("name"),
            "price_usd": md.get("current_price", {}).get("usd"),
            "ath_usd": md.get("ath", {}).get("usd"),
            "market_cap_usd": md.get("market_cap", {}).get("usd"),
            "description": (d.get("description", {}).get("en") or "")[:400],
        }

    @mcp.tool()
    def res_crypto_trending() -> list[dict]:
        """Xem danh sach cac dong Crypto dang duoc tim kiem nhieu nhat tren CoinGecko."""
        r = requests.get("https://api.coingecko.com/api/v3/search/trending", headers=UA, timeout=15)
        r.raise_for_status()
        return [{"name": c["item"].get("name"), "symbol": c["item"].get("symbol"), "rank": c["item"].get("market_cap_rank")} for c in r.json().get("coins", [])]

    @mcp.tool()
    def res_vn_business_news(limit: int = 10) -> list[dict]:
        """Doc tin tuc kinh doanh moi nhat tu VnExpress Kinh Doanh RSS."""
        return _read_rss("https://vnexpress.net/rss/kinh-doanh.rss", limit=limit)

    @mcp.tool()
    def res_vn_world_news(limit: int = 10) -> list[dict]:
        """Doc tin tuc the gioi moi nhat tu VnExpress The Gioi RSS."""
        return _read_rss("https://vnexpress.net/rss/the-gioi.rss", limit=limit)

    @mcp.tool()
    def res_vn_science_news(limit: int = 10) -> list[dict]:
        """Doc tin tuc khoa hoc moi nhat tu VnExpress Khoa Hoc RSS."""
        return _read_rss("https://vnexpress.net/rss/khoa-hoc.rss", limit=limit)

    @mcp.tool()
    def res_bbc_tech_news(limit: int = 10) -> list[dict]:
        """Doc tin tuc cong nghe quoc te tu BBC Technology RSS."""
        return _read_rss("https://feeds.bbci.co.uk/news/technology/rss.xml", limit=limit)

    @mcp.tool()
    def res_techcrunch_news(limit: int = 10) -> list[dict]:
        """Doc tin tuc startup & cong nghe tu TechCrunch RSS."""
        return _read_rss("https://techcrunch.com/feed/", limit=limit)

    @mcp.tool()
    def res_theverge_news(limit: int = 10) -> list[dict]:
        """Doc tin tuc cong nghe tu The Verge RSS/Atom."""
        return _read_rss("https://www.theverge.com/rss/index.xml", limit=limit)

    @mcp.tool()
    def res_openlibrary_search_books(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem sach (ten sach, tac gia, nam xuat ban) tren OpenLibrary."""
        r = requests.get("https://openlibrary.org/search.json", params={"q": query, "limit": max(1, min(limit, 20))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [
            {"title": b.get("title", ""), "authors": b.get("author_name", [])[:3], "first_publish_year": b.get("first_publish_year")}
            for b in r.json().get("docs", [])
        ]

    @mcp.tool()
    def res_itunes_search_podcasts(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem podcast cong khai qua iTunes Search API."""
        r = requests.get("https://itunes.apple.com/search", params={"term": query, "media": "podcast", "limit": max(1, min(limit, 20))}, timeout=15)
        r.raise_for_status()
        return [{"name": x.get("collectionName", ""), "artist": x.get("artistName", ""), "feed_url": x.get("feedUrl", "")} for x in r.json().get("results", [])]

    @mcp.tool()
    def res_wikipedia_random_article(lang: str = "vi") -> dict:
        """Lay ngau nhien mot bai viet tren Wikipedia ('vi' hoac 'en')."""
        r = requests.get(f"https://{lang}.wikipedia.org/api/rest_v1/page/random/summary", headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"title": d.get("title", ""), "extract": d.get("extract", ""), "url": d.get("content_urls", {}).get("desktop", {}).get("page", "")}

    @mcp.tool()
    def res_wikipedia_page_links(title: str, lang: str = "vi", limit: int = 20) -> list[str]:
        """Liet ke cac chu de lien quan (links) cua mot bai viet Wikipedia."""
        r = requests.get(
            f"https://{lang}.wikipedia.org/w/api.php",
            params={"action": "query", "titles": title, "prop": "links", "pllimit": max(1, min(limit, 50)), "format": "json"},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        pages = r.json().get("query", {}).get("pages", {})
        for p in pages.values():
            return [lk.get("title", "") for lk in p.get("links", [])]
        return []

    @mcp.tool()
    def res_worldbank_indicator(country_code: str = "VN", indicator: str = "NY.GDP.MKTP.CD", limit: int = 5) -> list[dict]:
        """Tra cuu chi so kinh te/dan so World Bank (VD: NY.GDP.MKTP.CD = GDP, SP.POP.TOTL = Dan so)."""
        r = requests.get(
            f"https://api.worldbank.org/v2/country/{country_code.upper()}/indicator/{indicator}",
            params={"format": "json", "per_page": max(1, min(limit, 15))},
            timeout=15,
        )
        r.raise_for_status()
        arr = r.json()
        rows = arr[1] if isinstance(arr, list) and len(arr) > 1 and arr[1] else []
        return [{"year": x.get("date"), "value": x.get("value"), "indicator": x.get("indicator", {}).get("value")} for x in rows]

    @mcp.tool()
    def res_universities_by_country(country: str = "Viet Nam", name_filter: str = "", limit: int = 15) -> list[dict]:
        """Tim danh sach truong dai hoc theo quoc gia qua Hipolabs Universities API."""
        params = {"country": country}
        if name_filter.strip():
            params["name"] = name_filter.strip()
        r = requests.get("http://universities.hipolabs.com/search", params=params, timeout=15)
        r.raise_for_status()
        return [{"name": u.get("name", ""), "web_pages": u.get("web_pages", [])} for u in r.json()[: max(1, min(limit, 40))]]

    @mcp.tool()
    def res_postal_code_lookup(country_code: str = "us", postal_code: str = "90210") -> dict:
        """Tra cuu thong tin ma buu chinh (ZIP/Postal code) theo ma quoc gia qua Zippopotam API."""
        r = requests.get(f"https://api.zippopotam.us/{country_code.lower()}/{quote_plus(postal_code)}", timeout=12)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_distance_between_cities(city_a: str, city_b: str) -> dict:
        """Tinh khoang cach duong chim bay (km va dam) giua 2 thanh pho bang cong thuc Haversine."""
        ga, gb = _geocode_city(city_a), _geocode_city(city_b)
        if not ga or not gb:
            raise ValueError("Khong tim thay toa do cua mot trong 2 thanh pho.")
        lat1, lon1 = math.radians(ga[0]["latitude"]), math.radians(ga[0]["longitude"])
        lat2, lon2 = math.radians(gb[0]["latitude"]), math.radians(gb[0]["longitude"])
        dlat, dlon = lat2 - lat1, lon2 - lon1
        a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
        km = 6371.0 * 2 * math.asin(math.sqrt(a))
        return {"city_a": ga[0]["name"], "city_b": gb[0]["name"], "distance_km": round(km, 2), "distance_miles": round(km * 0.621371, 2)}

    @mcp.tool()
    def res_archive_org_wayback_check(url: str) -> dict:
        """Kiem tra ban luu tru gan nhat cua mot URL tren Wayback Machine (Archive.org)."""
        r = requests.get("https://archive.org/wayback/available", params={"url": url}, timeout=15)
        r.raise_for_status()
        return r.json().get("archived_snapshots", {})

    @mcp.tool()
    def res_http_status_explainer(code: int) -> dict:
        """Tra cuu y nghia chuan cua bat ky ma trang thai HTTP nao (100..599)."""
        try:
            st = HTTPStatus(code)
            return {"code": code, "phrase": st.phrase, "description": st.description}
        except ValueError:
            return {"code": code, "error": "Ma trang thai HTTP khong hop le."}

    @mcp.tool()
    def res_mime_type_lookup(filename_or_ext: str) -> dict:
        """Tra cuu MIME type chuan tu ten file hoac duoi file (VD: '.webp', 'report.pdf')."""
        sample = filename_or_ext if "." in filename_or_ext else f"file.{filename_or_ext}"
        mime, enc = mimetypes.guess_type(sample)
        return {"input": filename_or_ext, "mime_type": mime or "application/octet-stream", "encoding": enc}
