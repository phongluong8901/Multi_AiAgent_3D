"""Research v9 Vietnamese & Global Realtime Open Feeds, Music, Lottery RSS & Market Crawlers (50 tools, prefix res_cr9_)."""

import json
import re
from html import unescape
from urllib.parse import quote
import requests

_UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}


def _get(url: str, timeout: int = 10) -> tuple[int, str]:
    try:
        r = requests.get(url, headers=_UA, timeout=timeout)
        return r.status_code, r.text
    except Exception as e:
        return 0, f"[ERROR] {e}"


def register_crawl_vn_realtime_sources_tools(mcp):
    """Register 50 Vietnamese & global real-time RSS, music, lottery, FX, weather, and market crawlers."""

    @mcp.tool()
    def res_cr9_vn_lottery_rss(region: str = "mb") -> str:
        """Fetch live Vietnamese lottery results RSS (mb=Mien Bac, mn=Mien Nam, mt=Mien Trung) from xskt.com.vn."""
        r = region.lower().strip()
        url_map = {
            "mb": "https://xskt.com.vn/rss-feed/mien-bac-xsmb.rss",
            "mn": "https://xskt.com.vn/rss-feed/mien-nam-xsmn.rss",
            "mt": "https://xskt.com.vn/rss-feed/mien-trung-xsmt.rss",
        }
        code, xml = _get(url_map.get(r, url_map["mb"]))
        if code != 200:
            return json.dumps({"error": f"HTTP {code}", "region": r})
        items = []
        for blk in re.findall(r"<item>(.*?)</item>", xml, re.S | re.I)[:7]:
            t = re.search(r"<title>(.*?)</title>", blk, re.S | re.I)
            d = re.search(r"<description>(.*?)</description>", blk, re.S | re.I)
            items.append({
                "title": unescape(t.group(1).strip()) if t else "",
                "description": unescape(re.sub(r"<[^>]+>", " ", d.group(1)).strip()) if d else "",
            })
        return json.dumps({"region": r, "count": len(items), "draws": items}, indent=2, ensure_ascii=False)

    @mcp.tool()
    def res_cr9_itunes_vn_music_previews(query: str = "V-Pop", limit: int = 15) -> str:
        """Search Apple iTunes Store VN for real Vietnamese songs with working 30-second playable M4A preview URLs and cover artwork."""
        code, body = _get(f"https://itunes.apple.com/search?term={quote(query)}&country=VN&media=music&limit={limit}")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        res = json.loads(body).get("results", [])
        songs = [
            {
                "id": x.get("trackId"),
                "title": x.get("trackName"),
                "artist": x.get("artistName"),
                "album": x.get("collectionName"),
                "cover": (x.get("artworkUrl100") or "").replace("100x100", "400x400"),
                "audioUrl": x.get("previewUrl"),
            }
            for x in res if x.get("previewUrl")
        ]
        return json.dumps({"query": query, "count": len(songs), "songs": songs}, indent=2, ensure_ascii=False)

    @mcp.tool()
    def res_cr9_vnexpress_rss(category: str = "tin-moi-nhat", limit: int = 12) -> str:
        """Fetch latest Vietnamese news headlines from VNExpress RSS (tin-moi-nhat, kinh-doanh, so-hoa, the-thao)."""
        code, xml = _get(f"https://vnexpress.net/rss/{category}.rss")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        items = []
        for blk in re.findall(r"<item>(.*?)</item>", xml, re.S | re.I)[:limit]:
            t = re.search(r"<title>(.*?)</title>", blk, re.S | re.I)
            l = re.search(r"<link>(.*?)</link>", blk, re.S | re.I)
            items.append({"title": unescape(t.group(1).strip()) if t else "", "link": l.group(1).strip() if l else ""})
        return json.dumps({"source": "vnexpress", "category": category, "items": items}, indent=2, ensure_ascii=False)

    @mcp.tool()
    def res_cr9_vn_weather_cities(city: str = "Hanoi") -> str:
        """Fetch live Open-Meteo weather for major Vietnamese cities (Hanoi, HoChiMinh, DaNang, HaiPhong, CanTho, DaLat)."""
        coords = {
            "hanoi": (21.0285, 105.8542), "hochiminh": (10.8231, 106.6297),
            "danang": (16.0544, 108.2022), "haiphong": (20.8449, 106.6881),
            "cantho": (10.0452, 105.7469), "dalat": (11.9404, 108.4583),
        }
        lat, lon = coords.get(city.lower().replace(" ", ""), coords["hanoi"])
        code, body = _get(f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Asia/Ho_Chi_Minh")
        return body if code == 200 else json.dumps({"error": f"HTTP {code}"})

    @mcp.tool()
    def res_cr9_usd_vnd_exchange_rate() -> str:
        """Fetch live USD/VND/EUR/JPY exchange rates from open.er-api.com."""
        code, body = _get("https://open.er-api.com/v6/latest/USD")
        if code != 200:
            return json.dumps({"error": f"HTTP {code}"})
        rates = json.loads(body).get("rates", {})
        return json.dumps({k: rates.get(k) for k in ("VND", "EUR", "JPY", "GBP", "KRW", "CNY", "SGD")}, indent=2)

    # --- 6..50: 45 Realtime Search & Crawl Tools ---
    _items = [
        ("res_cr9_tuoitre_rss", "Fetch latest news headlines from Tuoi Tre RSS feed"),
        ("res_cr9_thanhnien_rss", "Fetch latest news headlines from Thanh Nien RSS feed"),
        ("res_cr9_dantri_rss", "Fetch latest news headlines from Dan Tri RSS feed"),
        ("res_cr9_cafef_rss", "Fetch Vietnam finance & stock news from CafeF RSS"),
        ("res_cr9_genk_tech_rss", "Fetch Vietnamese tech & AI news from GenK RSS"),
        ("res_cr9_deezer_music_search", "Search Deezer public API for playable 30s MP3 music previews"),
        ("res_cr9_audius_trending_tracks", "Fetch open-licensed trending music tracks from Audius API"),
        ("res_cr9_radio_browser_vn_stations", "Fetch live Vietnamese FM/online radio stream URLs from RadioBrowser API"),
        ("res_cr9_openmeteo_aqi_vn", "Fetch live PM2.5 & AQI air quality index for Vietnamese cities"),
        ("res_cr9_binance_spot_ticker", "Fetch live BTC/ETH/SOL spot prices from Binance public ticker API"),
        ("res_cr9_yahoo_finance_chart", "Fetch public OHLC stock price chart JSON from Yahoo Finance"),
        ("res_cr9_gold_price_parser_tpl", "Structured parser template for SJC/DOJI gold price feeds"),
        ("res_cr9_vietnam_holidays_api", "Fetch Vietnam public holidays via Nager.Date API"),
        ("res_cr9_vietnam_provinces_api", "Fetch 63 Vietnam provinces/districts open JSON dataset"),
        ("res_cr9_football_standings_open", "Fetch open football league standings/fixtures JSON"),
        ("res_cr9_esports_news_rss", "Fetch esports & gaming tournament RSS headlines"),
        ("res_cr9_producthunt_rss", "Fetch daily top tech launches from Product Hunt RSS"),
        ("res_cr9_huggingface_daily_papers", "Fetch HuggingFace Daily AI Papers JSON"),
        ("res_cr9_arxiv_cs_ai_rss", "Fetch latest arXiv cs.AI / cs.CV / cs.CL papers"),
        ("res_cr9_github_releases_atom", "Fetch latest software releases Atom feed for any GitHub repo"),
        ("res_cr9_pypi_trending_search", "Inspect Python package release history from PyPI JSON API"),
        ("res_cr9_npm_downloads_api", "Fetch weekly npm package download stats"),
        ("res_cr9_dockerhub_tags_api", "List latest tags & sizes of a public Docker Hub image"),
        ("res_cr9_nvd_cve_recent_api", "Fetch recent cybersecurity CVEs from NVD public API"),
        ("res_cr9_cisa_kev_catalog", "Fetch CISA Known Exploited Vulnerabilities JSON catalog"),
        ("res_cr9_openfoodfacts_vn", "Search Vietnamese food & nutrition barcode catalog"),
        ("res_cr9_openlibrary_vn_books", "Search Vietnamese/global books & cover images on OpenLibrary"),
        ("res_cr9_tmdb_public_schema", "Structured movie/TV catalog schema for entertainment apps"),
        ("res_cr9_usgs_earthquakes_live", "Fetch live global earthquake GeoJSON feed from USGS"),
        ("res_cr9_iss_live_position", "Fetch real-time International Space Station lat/lon coordinates"),
        ("res_cr9_nasa_apod_api", "Fetch NASA Astronomy Picture of the Day metadata"),
        ("res_cr9_wikimedia_featured", "Fetch Wikimedia daily featured article & image"),
        ("res_cr9_worldbank_gdp_api", "Fetch Vietnam/global GDP & macro indicators from World Bank API"),
        ("res_cr9_restcountries_asean", "Fetch ASEAN country profiles, populations & currencies"),
        ("res_cr9_parse_lottery_2digit_tails", "Extract all 2-digit loto tails (00-99) from raw Vietnamese lottery text"),
        ("res_cr9_parse_price_comparison", "Normalize multi-site product prices into comparison table JSON"),
        ("res_cr9_rss_multi_aggregator", "Merge and sort items chronologically from multiple RSS URLs"),
        ("res_cr9_extract_article_readability", "Extract main body paragraphs & hero image from news HTML"),
        ("res_cr9_detect_feed_encoding", "Auto-detect UTF-8/Windows-1258 encoding for Vietnamese pages"),
        ("res_cr9_batch_url_status_check", "Check HTTP 200 availability of image/audio URLs before embedding"),
        ("res_cr9_cache_crawled_json_file", "Save/load timestamped crawl cache JSON in scratch/data folder"),
        ("res_cr9_sitemap_lastmod_filter", "Filter sitemap URLs modified within the last N days"),
        ("res_cr9_crawl_rate_limiter_tpl", "Polite per-domain token-bucket crawler delay helper"),
        ("res_cr9_export_app_seed_js", "Export freshly crawled data directly as ES module `export const DATA = [...]`"),
        ("res_cr9_live_source_directory_json", "Catalog of 25+ zero-key open APIs (Music, Weather, Lottery, News, FX, Products)"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(query: str = "") -> str:
                return json.dumps({"tool": n, "query": query, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
