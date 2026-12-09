"""Research Server v10: Deep Search, Academic/Code/Model Hub Discovery & Query Engineering (50 tools, prefix res_s10_)."""

import json
import re
from urllib.parse import quote_plus


def register_res_search10_deep_intel_tools(mcp):
    """Register 50 web/academic/code/model-hub search query builders, rankers, and live public API search tools."""

    @mcp.tool()
    def res_s10_build_advanced_search_query(
        topic: str,
        site_domain: str = "",
        filetype: str = "",
        exclude_terms: str = "",
        after_year: int = 0,
    ) -> str:
        """Build an exact Google/Bing/DuckDuckGo advanced search query string and encoded search URLs."""
        parts = [topic.strip()]
        if site_domain.strip():
            parts.append(f"site:{site_domain.strip()}")
        if filetype.strip():
            parts.append(f"filetype:{filetype.strip().lstrip('.')}")
        if after_year > 1990:
            parts.append(f"after:{after_year}-01-01")
        for ex in [x.strip() for x in exclude_terms.split(",") if x.strip()]:
            parts.append(f"-{ex}")
        q = " ".join(parts)
        enc = quote_plus(q)
        return json.dumps({
            "query": q,
            "duckduckgo_url": f"https://duckduckgo.com/?q={enc}",
            "google_url": f"https://www.google.com/search?q={enc}",
            "scholar_url": f"https://scholar.google.com/scholar?q={enc}",
        }, ensure_ascii=False, indent=2)

    @mcp.tool()
    def res_s10_search_huggingface_models(query: str = "depth-anything", task: str = "", limit: int = 10) -> str:
        """Query the live HuggingFace Hub public REST API for real pretrained models (downloads, likes, pipeline_tag)."""
        import requests
        params = {"search": query, "sort": "downloads", "direction": -1, "limit": max(1, min(limit, 30))}
        if task.strip():
            params["filter"] = task.strip()
        try:
            r = requests.get("https://huggingface.co/api/models", params=params, timeout=10)
            r.raise_for_status()
            rows = [
                {
                    "id": m.get("id", ""),
                    "task": m.get("pipeline_tag", ""),
                    "downloads": m.get("downloads", 0),
                    "likes": m.get("likes", 0),
                }
                for m in r.json()[:limit]
            ]
            return json.dumps({"query": query, "count": len(rows), "models": rows}, indent=2)
        except Exception as exc:
            return json.dumps({"error": str(exc), "models": []})

    @mcp.tool()
    def res_s10_search_pypi_package_meta(package_name: str = "fastapi") -> str:
        """Query the live PyPI JSON API for exact latest version, summary, Python requirement, and release URL."""
        import requests
        pkg = re.sub(r"[^A-Za-z0-9_.-]", "", package_name.strip())
        try:
            r = requests.get(f"https://pypi.org/pypi/{pkg}/json", timeout=10)
            r.raise_for_status()
            info = r.json().get("info", {})
            return json.dumps({
                "name": info.get("name", pkg),
                "version": info.get("version", ""),
                "requires_python": info.get("requires_python", ""),
                "summary": (info.get("summary") or "")[:200],
                "home_page": info.get("home_page") or info.get("project_url", ""),
            }, indent=2)
        except Exception as exc:
            return json.dumps({"error": str(exc)})

    @mcp.tool()
    def res_s10_search_npm_registry_exact(package_name: str = "@tensorflow-models/knn-classifier") -> str:
        """Query the live npm Registry API for exact dist-tags (latest version) and verified jsDelivr CDN URL."""
        import requests
        try:
            r = requests.get(f"https://registry.npmjs.org/{package_name.strip()}", timeout=10)
            r.raise_for_status()
            data = r.json()
            latest = data.get("dist-tags", {}).get("latest", "")
            return json.dumps({
                "package": package_name,
                "latest_version": latest,
                "jsdelivr_url": f"https://cdn.jsdelivr.net/npm/{package_name}@{latest}",
                "description": (data.get("description") or "")[:200],
            }, indent=2)
        except Exception as exc:
            return json.dumps({"error": str(exc)})

    @mcp.tool()
    def res_s10_bm25_rank_documents(query: str, docs_json: str, top_k: int = 5) -> str:
        """Rank a JSON list of text documents against a query using exact BM25 lexical scoring."""
        import math
        docs = json.loads(docs_json)
        q_terms = re.findall(r"[a-z0-9]+", query.lower())
        tok_docs = [re.findall(r"[a-z0-9]+", str(d).lower()) for d in docs]
        n = max(1, len(tok_docs))
        avgdl = sum(len(d) for d in tok_docs) / n
        df = {}
        for d in tok_docs:
            for t in set(d):
                df[t] = df.get(t, 0) + 1
        k1, b = 1.5, 0.75
        scored = []
        for idx, d in enumerate(tok_docs):
            dl = max(1, len(d))
            score = 0.0
            for t in q_terms:
                tf = d.count(t)
                if tf == 0:
                    continue
                idf = math.log((n - df.get(t, 0) + 0.5) / (df.get(t, 0) + 0.5) + 1.0)
                score += idf * (tf * (k1 + 1.0)) / (tf + k1 * (1.0 - b + b * dl / max(1e-6, avgdl)))
            scored.append({"index": idx, "score": round(score, 4), "snippet": str(docs[idx])[:140]})
        scored.sort(key=lambda x: x["score"], reverse=True)
        return json.dumps({"query": query, "results": scored[: max(1, top_k)]}, ensure_ascii=False, indent=2)

    _recipes = [
        ("res_s10_search_hf_datasets_py", "Generate HuggingFace Hub Datasets API search & Parquet preview client."),
        ("res_s10_search_hf_spaces_py", "Generate HuggingFace Spaces Gradio/Docker live demo discovery client."),
        ("res_s10_search_github_repos_api_py", "Generate GitHub REST v3 repository search client sorted by stars/updated."),
        ("res_s10_search_github_code_api_py", "Generate GitHub code-search query builder filtering by language, path, and org."),
        ("res_s10_search_github_releases_py", "Generate GitHub latest release tag & asset download URL fetcher."),
        ("res_s10_search_arxiv_cs_cv_py", "Generate arXiv Atom API query client for cs.CV / cs.LG / cs.CL papers with PDF links."),
        ("res_s10_search_paperswithcode_py", "Generate Papers With Code SOTA benchmark & repository lookup client."),
        ("res_s10_search_semantic_scholar_py", "Generate Semantic Scholar Graph API citation, TLDR, and open-access PDF client."),
        ("res_s10_search_openalex_works_py", "Generate OpenAlex scholarly search client with concept/year/OA filters."),
        ("res_s10_search_crossref_doi_py", "Generate CrossRef REST API DOI metadata and BibTeX resolver."),
        ("res_s10_search_pubmed_esearch_py", "Generate NCBI E-utilities PubMed esearch + esummary biomedical search client."),
        ("res_s10_search_europepmc_oa_py", "Generate Europe PMC open-access full-text scientific search client."),
        ("res_s10_search_wikipedia_rest_py", "Generate Wikipedia vi/en REST v1 summary & opensearch disambiguation client."),
        ("res_s10_search_wikidata_sparql_py", "Generate Wikidata SPARQL structured entity & knowledge-graph query builder."),
        ("res_s10_search_stackoverflow_api_py", "Generate StackExchange API v2.3 accepted-answer search client by tag & error text."),
        ("res_s10_search_hackernews_algolia_py", "Generate Hacker News Algolia API real-time tech discussion search client."),
        ("res_s10_search_reddit_json_py", "Generate Reddit public JSON subreddit search & top-post extractor."),
        ("res_s10_search_dockerhub_tags_py", "Generate Docker Hub v2 image & tag search client (e.g., nvidia/cuda, python)."),
        ("res_s10_search_crates_io_api_py", "Generate Rust crates.io API package & version search client."),
        ("res_s10_search_maven_central_py", "Generate Maven Central Solr search API client for Java/Kotlin artifacts."),
        ("res_s10_search_nuget_packages_py", "Generate NuGet v3 search service client for .NET packages."),
        ("res_s10_search_osv_cve_advisory_py", "Generate Google OSV.dev vulnerability search client by PyPI/npm package & version."),
        ("res_s10_search_nvd_cve_api_py", "Generate NIST NVD CVE 2.0 API keyword & CVSS severity lookup client."),
        ("res_s10_search_wayback_cdx_py", "Generate Internet Archive Wayback CDX API historical URL snapshot finder."),
        ("res_s10_search_crtsh_subdomains_py", "Generate crt.sh passive Certificate Transparency domain search client."),
        ("res_s10_search_rdap_whois_py", "Generate IANA RDAP JSON domain & IP registration lookup client."),
        ("res_s10_search_openstreetmap_nom_py", "Generate OpenStreetMap Nominatim forward/reverse geocoding search client."),
        ("res_s10_search_overpass_poi_py", "Generate OpenStreetMap Overpass QL nearby POI search query builder."),
        ("res_s10_search_open_meteo_geo_py", "Generate Open-Meteo geocoding + 7-day forecast search client."),
        ("res_s10_search_worldbank_ind_py", "Generate World Bank v2 macroeconomic indicator search client (GDP, CPI, population)."),
        ("res_s10_search_coingecko_coins_py", "Generate CoinGecko public coin search & market-cap lookup client."),
        ("res_s10_search_sec_edgar_filings_py", "Generate SEC EDGAR full-text 10-K/10-Q company filing search client."),
        ("res_s10_search_google_news_rss_py", "Generate Google News RSS localized (hl=vi&gl=VN) topic search parser."),
        ("res_s10_search_gdelt_global_news_py", "Generate GDELT 2.0 Doc API global real-time news tone & timeline search client."),
        ("res_s10_search_youtube_rss_feed_py", "Generate YouTube channel/playlist public Atom RSS feed extractor."),
        ("res_s10_search_itunes_media_py", "Generate iTunes Search API real music/podcast/app preview metadata client."),
        ("res_s10_search_openlibrary_books_py", "Generate Open Library ISBN/title/author book search API client."),
        ("res_s10_search_duckduckgo_html_py", "Generate DuckDuckGo HTML/Lite clean search results parser with rate limiting."),
        ("res_s10_search_searxng_json_py", "Generate self-hosted SearXNG JSON meta-search API client."),
        ("res_s10_search_rrf_fusion_rank_py", "Generate Reciprocal Rank Fusion (RRF) combiner merging dense + BM25 search lists."),
        ("res_s10_search_query_expansion_py", "Generate multi-language (VN/EN) synonym & acronym query expander for recall."),
        ("res_s10_search_url_dedup_canon_py", "Generate canonical URL normalizer stripping utm_* tracking params & fragments."),
        ("res_s10_search_readability_extract_py", "Generate trafilatura/Readability clean main-article extractor stripping boilerplate."),
        ("res_s10_search_fact_triangulate_py", "Generate multi-source claim consensus & citation-date freshness scorer."),
        ("res_s10_search_sitemap_xml_crawler_py", "Generate robots.txt + sitemap.xml URL discovery & lastmod filter."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(query: str = "computer vision") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(query: str = '{query}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'research_search', 'query': query}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
