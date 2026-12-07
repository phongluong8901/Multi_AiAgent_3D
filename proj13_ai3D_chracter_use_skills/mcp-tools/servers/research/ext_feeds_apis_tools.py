import xml.etree.ElementTree as ET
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


def register_ext_feeds_apis_tools(mcp):
    # 1-20: Curated global & tech RSS feeds
    @mcp.tool()
    def res_feed_vnexpress_economy(limit: int = 10) -> list[dict]:
        """Doc tin Kinh doanh VnExpress (RSS)."""
        return _rss("https://vnexpress.net/rss/kinh-doanh.rss", limit)

    @mcp.tool()
    def res_feed_vnexpress_education(limit: int = 10) -> list[dict]:
        """Doc tin Giao duc VnExpress (RSS)."""
        return _rss("https://vnexpress.net/rss/giao-duc.rss", limit)

    @mcp.tool()
    def res_feed_vnexpress_health(limit: int = 10) -> list[dict]:
        """Doc tin Suc khoe VnExpress (RSS)."""
        return _rss("https://vnexpress.net/rss/suc-khoe.rss", limit)

    @mcp.tool()
    def res_feed_vnexpress_startup(limit: int = 10) -> list[dict]:
        """Doc tin Startup VnExpress (RSS)."""
        return _rss("https://vnexpress.net/rss/startup.rss", limit)

    @mcp.tool()
    def res_feed_vnexpress_travel(limit: int = 10) -> list[dict]:
        """Doc tin Du lich VnExpress (RSS)."""
        return _rss("https://vnexpress.net/rss/du-lich.rss", limit)

    @mcp.tool()
    def res_feed_bbc_business(limit: int = 10) -> list[dict]:
        """Doc tin Kinh te quoc te BBC Business RSS."""
        return _rss("https://feeds.bbci.co.uk/news/business/rss.xml", limit)

    @mcp.tool()
    def res_feed_bbc_science(limit: int = 10) -> list[dict]:
        """Doc tin Khoa hoc moi truong BBC Science RSS."""
        return _rss("https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", limit)

    @mcp.tool()
    def res_feed_cnn_tech(limit: int = 10) -> list[dict]:
        """Doc tin cong nghe CNN Technology RSS."""
        return _rss("http://rss.cnn.com/rss/edition_technology.rss", limit)

    @mcp.tool()
    def res_feed_nytimes_tech(limit: int = 10) -> list[dict]:
        """Doc tin cong nghe New York Times Technology RSS."""
        return _rss("https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml", limit)

    @mcp.tool()
    def res_feed_nytimes_science(limit: int = 10) -> list[dict]:
        """Doc tin khoa hoc New York Times Science RSS."""
        return _rss("https://rss.nytimes.com/services/xml/rss/nyt/Science.xml", limit)

    @mcp.tool()
    def res_feed_cnbc_tech(limit: int = 10) -> list[dict]:
        """Doc tin cong nghe & thi truong CNBC Tech RSS."""
        return _rss("https://www.cnbc.com/id/19854910/device/rss/rss.html", limit)

    @mcp.tool()
    def res_feed_cnbc_finance(limit: int = 10) -> list[dict]:
        """Doc tin tai chinh quoc te CNBC Finance RSS."""
        return _rss("https://www.cnbc.com/id/10000664/device/rss/rss.html", limit)

    @mcp.tool()
    def res_feed_aws_news_blog(limit: int = 10) -> list[dict]:
        """Doc thong bao tinh nang moi tu AWS News Blog RSS."""
        return _rss("https://aws.amazon.com/blogs/aws/feed/", limit)

    @mcp.tool()
    def res_feed_cloudflare_blog(limit: int = 10) -> list[dict]:
        """Doc bai viet ky thuat mang & bao mat tu Cloudflare Blog RSS."""
        return _rss("https://blog.cloudflare.com/rss/", limit)

    @mcp.tool()
    def res_feed_github_blog(limit: int = 10) -> list[dict]:
        """Doc bai viet moi nhat tu GitHub Blog RSS."""
        return _rss("https://github.blog/feed/", limit)

    @mcp.tool()
    def res_feed_netflix_techblog(limit: int = 10) -> list[dict]:
        """Doc bai viet kien truc he thong tu Netflix TechBlog RSS."""
        return _rss("https://netflixtechblog.com/feed", limit)

    @mcp.tool()
    def res_feed_kubernetes_blog(limit: int = 10) -> list[dict]:
        """Doc bai viet moi nhat tu Kubernetes Blog RSS."""
        return _rss("https://kubernetes.io/feed.xml", limit)

    @mcp.tool()
    def res_feed_nodejs_blog(limit: int = 10) -> list[dict]:
        """Doc thong bao phien ban tu Node.js Blog RSS."""
        return _rss("https://nodejs.org/en/feed/blog.xml", limit)

    @mcp.tool()
    def res_feed_nextjs_blog(limit: int = 10) -> list[dict]:
        """Doc bai viet moi nhat tu Next.js Blog RSS."""
        return _rss("https://nextjs.org/feed.xml", limit)

    @mcp.tool()
    def res_feed_deepmind_blog(limit: int = 10) -> list[dict]:
        """Doc nghien cuu AI moi nhat tu Google DeepMind Blog RSS."""
        return _rss("https://deepmind.google/blog/rss.xml", limit)

    # 21-35: Public Open Data & Science APIs
    @mcp.tool()
    def res_openmeteo_snow_forecast(latitude: float, longitude: float) -> dict:
        """Xem du bao tuyet roi va do day tuyet qua Open-Meteo."""
        r = requests.get("https://api.open-meteo.com/v1/forecast", params={"latitude": latitude, "longitude": longitude, "daily": "snowfall_sum", "forecast_days": 5, "timezone": "auto"}, timeout=15)
        r.raise_for_status()
        return r.json().get("daily", {})

    @mcp.tool()
    def res_openmeteo_flood_river(latitude: float, longitude: float) -> dict:
        """Xem luu luong nuoc song du bao (Flood API) theo toa do qua Open-Meteo."""
        r = requests.get("https://flood-api.open-meteo.com/v1/flood", params={"latitude": latitude, "longitude": longitude, "daily": "river_discharge", "forecast_days": 5}, timeout=15)
        r.raise_for_status()
        return r.json().get("daily", {})

    @mcp.tool()
    def res_coingecko_search(query: str) -> dict:
        """Tim kiem dong coin, san va danh muc Crypto tren CoinGecko."""
        r = requests.get("https://api.coingecko.com/api/v3/search", params={"query": query}, headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"coins": d.get("coins", [])[:10], "exchanges": d.get("exchanges", [])[:5]}

    @mcp.tool()
    def res_binance_exchange_symbols(quote_asset: str = "USDT", limit: int = 30) -> list[str]:
        """Liet ke cac cap giao dich dang mo tren Binance theo dong yeu cau (VD: USDT, BTC)."""
        r = requests.get("https://api.binance.com/api/v3/exchangeInfo", timeout=15)
        r.raise_for_status()
        q = quote_asset.strip().upper()
        return [s["symbol"] for s in r.json().get("symbols", []) if s.get("quoteAsset") == q and s.get("status") == "TRADING"][: max(1, min(limit, 100))]

    @mcp.tool()
    def res_binance_orderbook_top(symbol: str = "BTCUSDT", limit: int = 10) -> dict:
        """Xem top gia mua/ban (Order Book) hien tai tren Binance Public API."""
        r = requests.get("https://api.binance.com/api/v3/depth", params={"symbol": symbol.strip().upper(), "limit": max(5, min(limit, 20))}, timeout=12)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_kraken_ticker(pair: str = "XBTUSD") -> dict:
        """Xem gia giao dich thoi gian thuc tren san Kraken Public API."""
        r = requests.get("https://api.kraken.com/0/public/Ticker", params={"pair": pair.strip().upper()}, timeout=12)
        r.raise_for_status()
        return r.json().get("result", {})

    @mcp.tool()
    def res_coinbase_spot_price(pair: str = "BTC-USD") -> dict:
        """Xem gia giao ngay (Spot Price) tren Coinbase Public API (VD: BTC-USD, ETH-USD)."""
        r = requests.get(f"https://api.coinbase.com/v2/prices/{pair.strip().upper()}/spot", timeout=12)
        r.raise_for_status()
        return r.json().get("data", {})

    @mcp.tool()
    def res_fear_greed_crypto_index(limit: int = 5) -> list[dict]:
        """Xem chi so Tam ly thi truong Crypto (Fear & Greed Index) tu alternative.me."""
        r = requests.get("https://api.alternative.me/fng/", params={"limit": max(1, min(limit, 30))}, timeout=12)
        r.raise_for_status()
        return r.json().get("data", [])

    @mcp.tool()
    def res_openalex_sources_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem tap chi/hoi nghi khoa hoc tren OpenAlex Sources."""
        r = requests.get("https://api.openalex.org/sources", params={"search": query, "per-page": max(1, min(limit, 20))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"name": s.get("display_name"), "type": s.get("type"), "works_count": s.get("works_count"), "cited_by_count": s.get("cited_by_count")} for s in r.json().get("results", [])]

    @mcp.tool()
    def res_openalex_topics_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem chu de nghien cuu khoa hoc tren OpenAlex Topics."""
        r = requests.get("https://api.openalex.org/topics", params={"search": query, "per-page": max(1, min(limit, 20))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"name": t.get("display_name"), "works_count": t.get("works_count"), "description": (t.get("description") or "")[:180]} for t in r.json().get("results", [])]

    @mcp.tool()
    def res_uniprot_entry_detail(accession: str) -> dict:
        """Lay thong tin chi tiet mot protein tu UniProtKB theo ma accession (VD: P04637)."""
        r = requests.get(f"https://rest.uniprot.org/uniprotkb/{accession.strip()}.json", timeout=15)
        r.raise_for_status()
        d = r.json()
        return {
            "accession": d.get("primaryAccession"),
            "id": d.get("uniProtkbId"),
            "organism": d.get("organism", {}).get("scientificName"),
            "length": d.get("sequence", {}).get("length"),
        }

    @mcp.tool()
    def res_pdb_entry_metadata(pdb_id: str) -> dict:
        """Lay thong tin thuc nghiem cua mot cau truc 3D tren RCSB PDB (VD: 4HHB)."""
        r = requests.get(f"https://data.rcsb.org/rest/v1/core/entry/{pdb_id.strip().upper()}", timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"id": d.get("rcsb_id"), "title": d.get("struct", {}).get("title"), "method": [m.get("method") for m in d.get("exptl", [])]}

    @mcp.tool()
    def res_ensembl_gene_lookup(symbol: str, species: str = "homo_sapiens") -> dict:
        """Tra cuu thong tin gene theo ky hieu (VD: BRCA1, TP53) tren Ensembl REST API."""
        r = requests.get(f"https://rest.ensembl.org/lookup/symbol/{species}/{symbol.strip()}", headers={"Accept": "application/json"}, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"id": d.get("id"), "display_name": d.get("display_name"), "biotype": d.get("biotype"), "seq_region_name": d.get("seq_region_name"), "start": d.get("start"), "end": d.get("end"), "description": d.get("description")}

    @mcp.tool()
    def res_mygene_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem thong tin gene sinh hoc tren MyGene.info API."""
        r = requests.get("https://mygene.info/v3/query", params={"q": query, "size": max(1, min(limit, 20))}, timeout=15)
        r.raise_for_status()
        return [{"symbol": h.get("symbol"), "name": h.get("name"), "entrezgene": h.get("entrezgene"), "taxid": h.get("taxid")} for h in r.json().get("hits", [])]

    @mcp.tool()
    def res_reactome_pathway_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem con duong sinh hoc (pathways) tren Reactome API."""
        r = requests.get("https://reactome.org/ContentService/search/query", params={"query": query, "types": "Pathway"}, timeout=15)
        r.raise_for_status()
        out = []
        for grp in r.json().get("results", []):
            for ent in grp.get("entries", [])[:limit]:
                out.append({"stId": ent.get("stId"), "name": ent.get("name"), "species": ent.get("species")})
        return out[:limit]

    # 36-50: Developer, Cloud, Reference & Knowledge Lookup APIs
    @mcp.tool()
    def res_pypi_search_exact_json(package_name: str) -> dict:
        """Xem thong tin tac gia, license va project_urls cua mot goi PyPI."""
        r = requests.get(f"https://pypi.org/pypi/{package_name.strip()}/json", headers=UA, timeout=15)
        r.raise_for_status()
        info = r.json().get("info", {})
        return {"name": info.get("name"), "version": info.get("version"), "author": info.get("author"), "license": info.get("license"), "project_urls": info.get("project_urls")}

    @mcp.tool()
    def res_npm_package_versions(package_name: str, limit: int = 15) -> list[str]:
        """Xem danh sach cac phien ban gan nhat cua mot goi npm."""
        r = requests.get(f"https://registry.npmjs.org/{package_name.strip()}", headers=UA, timeout=15)
        r.raise_for_status()
        vers = list(r.json().get("versions", {}).keys())
        return vers[-max(1, min(limit, 40)) :][::-1]

    @mcp.tool()
    def res_github_gist_public_list(limit: int = 8) -> list[dict]:
        """Xem danh sach GitHub Gists cong khai moi nhat."""
        r = requests.get("https://api.github.com/gists/public", params={"per_page": max(1, min(limit, 20))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"id": g.get("id"), "description": (g.get("description") or "")[:120], "files": list((g.get("files") or {}).keys()), "url": g.get("html_url")} for g in r.json()]

    @mcp.tool()
    def res_github_repo_workflows_hint(owner: str, repo: str) -> list[dict]:
        """Liet ke cac file workflow CI/CD (.github/workflows) cua mot repo GitHub cong khai."""
        r = requests.get(f"https://api.github.com/repos/{owner}/{repo}/contents/.github/workflows", headers=UA, timeout=15)
        if r.status_code == 404:
            return []
        r.raise_for_status()
        return [{"name": x.get("name"), "path": x.get("path"), "url": x.get("html_url")} for x in r.json()]

    @mcp.tool()
    def res_endoflife_product_cycles(product: str = "python") -> list[dict]:
        """Tra cuu vong doi ho tro (End-of-Life / LTS) cua cong nghe (python, nodejs, ubuntu, postgres, docker) qua endoflife.date."""
        r = requests.get(f"https://endoflife.date/api/{quote_plus(product.strip().lower())}.json", timeout=15)
        r.raise_for_status()
        return r.json()[:10]

    @mcp.tool()
    def res_endoflife_all_products(filter_name: str = "") -> list[str]:
        """Liet ke ten cac san pham co san du lieu vong doi tren endoflife.date."""
        r = requests.get("https://endoflife.date/api/all.json", timeout=15)
        r.raise_for_status()
        items = r.json()
        if filter_name.strip():
            f = filter_name.strip().lower()
            items = [x for x in items if f in x.lower()]
        return items[:50]

    @mcp.tool()
    def res_ipinfo_public_lookup(ip_address: str = "") -> dict:
        """Tra cuu thong tin ASN, to chuc, thanh pho cua IP cong khai qua ipinfo.io."""
        url = f"https://ipinfo.io/{ip_address.strip()}/json" if ip_address.strip() else "https://ipinfo.io/json"
        r = requests.get(url, timeout=12)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_bgpview_asn_info(asn: str) -> dict:
        """Tra cuu thong tin he thong tu tri mang (ASN, VD: AS13335 cho Cloudflare) qua BGPView API."""
        num = asn.strip().upper().replace("AS", "")
        r = requests.get(f"https://api.bgpview.io/asn/{num}", timeout=15)
        r.raise_for_status()
        d = r.json().get("data", {})
        return {"asn": d.get("asn"), "name": d.get("name"), "description": d.get("description_short"), "country_code": d.get("country_code")}

    @mcp.tool()
    def res_wikipedia_languages_count(title: str, lang: str = "en") -> dict:
        """Dem so ngon ngu hien co cua mot bai viet Wikipedia (danh gia muc do pho bien toan cau)."""
        r = requests.get(f"https://{lang}.wikipedia.org/w/api.php", params={"action": "query", "titles": title, "prop": "langlinks", "lllimit": 500, "format": "json"}, headers=UA, timeout=15)
        r.raise_for_status()
        for p in r.json().get("query", {}).get("pages", {}).values():
            lls = p.get("langlinks", [])
            return {"title": title, "language_count": len(lls), "sample_langs": [x.get("lang") for x in lls[:20]]}
        return {"title": title, "language_count": 0}

    @mcp.tool()
    def res_wikimedia_pageviews_30d(article_title: str, lang: str = "en") -> dict:
        """Xem luot xem (pageviews) trong 7 ngay gan nhat cua mot bai viet Wikipedia."""
        from datetime import datetime, timedelta, timezone

        end = datetime.now(timezone.utc) - timedelta(days=1)
        start = end - timedelta(days=7)
        slug = quote_plus(article_title.strip().replace(" ", "_"))
        url = f"https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/{lang}.wikipedia/all-access/user/{slug}/daily/{start.strftime('%Y%m%d')}/{end.strftime('%Y%m%d')}"
        r = requests.get(url, headers=UA, timeout=15)
        r.raise_for_status()
        items = r.json().get("items", [])
        return {"article": article_title, "total_views": sum(x.get("views", 0) for x in items), "daily": [{"date": x.get("timestamp", "")[:8], "views": x.get("views")} for x in items]}

    @mcp.tool()
    def res_hackernews_newstories(limit: int = 10) -> list[dict]:
        """Lay danh sach bai viet moi dang nhat tren Hacker News."""
        ids = requests.get("https://hacker-news.firebaseio.com/v0/newstories.json", timeout=15).json()[: max(1, min(limit, 20))]
        out = []
        for sid in ids:
            it = requests.get(f"https://hacker-news.firebaseio.com/v0/item/{sid}.json", timeout=10).json() or {}
            out.append({"title": it.get("title", ""), "score": it.get("score", 0), "url": it.get("url", f"https://news.ycombinator.com/item?id={sid}")})
        return out

    @mcp.tool()
    def res_hackernews_beststories(limit: int = 10) -> list[dict]:
        """Lay danh sach bai viet diem cao nhat (Best) tren Hacker News."""
        ids = requests.get("https://hacker-news.firebaseio.com/v0/beststories.json", timeout=15).json()[: max(1, min(limit, 20))]
        out = []
        for sid in ids:
            it = requests.get(f"https://hacker-news.firebaseio.com/v0/item/{sid}.json", timeout=10).json() or {}
            out.append({"title": it.get("title", ""), "score": it.get("score", 0), "url": it.get("url", f"https://news.ycombinator.com/item?id={sid}")})
        return out

    @mcp.tool()
    def res_devto_top_week(limit: int = 10) -> list[dict]:
        """Lay top bai viet lap trinh duoc yeu thich nhat tuan qua tren DEV.to."""
        r = requests.get("https://dev.to/api/articles", params={"top": 7, "per_page": max(1, min(limit, 20))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"title": a.get("title"), "reactions": a.get("public_reactions_count"), "tags": a.get("tag_list"), "url": a.get("url")} for a in r.json()]

    @mcp.tool()
    def res_producthunt_rss(limit: int = 10) -> list[dict]:
        """Xem cac san pham cong nghe moi ra mat tren Product Hunt RSS."""
        return _rss("https://www.producthunt.com/feed", limit)

    @mcp.tool()
    def res_indiehackers_rss(limit: int = 10) -> list[dict]:
        """Doc bai viet kinh nghiem xay dung san pham tu Indie Hackers / YCombinator Blog RSS."""
        return _rss("https://www.ycombinator.com/blog/rss/", limit)
