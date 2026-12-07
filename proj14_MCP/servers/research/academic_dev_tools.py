import base64
from datetime import datetime, timedelta, timezone
from urllib.parse import quote_plus
import requests

UA = {"User-Agent": "Mozilla/5.0 (compatible; MCP-Research/1.0)"}


def register_academic_dev_tools(mcp):
    @mcp.tool()
    def res_openalex_search_works(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem bai bao khoa hoc tren OpenAlex (tieu de, nam, so trich dan, DOI)."""
        r = requests.get(
            "https://api.openalex.org/works",
            params={"search": query, "per-page": max(1, min(limit, 20))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [
            {
                "title": w.get("title", ""),
                "year": w.get("publication_year"),
                "cited_by_count": w.get("cited_by_count", 0),
                "doi": w.get("doi", ""),
            }
            for w in r.json().get("results", [])
        ]

    @mcp.tool()
    def res_openalex_author_search(name: str, limit: int = 6) -> list[dict]:
        """Tim kiem tac gia nghien cuu tren OpenAlex (so bai, so trich dan, h-index)."""
        r = requests.get(
            "https://api.openalex.org/authors",
            params={"search": name, "per-page": max(1, min(limit, 15))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [
            {
                "name": a.get("display_name", ""),
                "works_count": a.get("works_count", 0),
                "cited_by_count": a.get("cited_by_count", 0),
                "h_index": a.get("summary_stats", {}).get("h_index"),
            }
            for a in r.json().get("results", [])
        ]

    @mcp.tool()
    def res_crossref_doi_lookup(doi: str) -> dict:
        """Tra cuu metadata bai bao chinh thuc tu ma DOI qua CrossRef API."""
        clean = doi.strip().replace("https://doi.org/", "")
        r = requests.get(f"https://api.crossref.org/works/{quote_plus(clean)}", headers=UA, timeout=15)
        r.raise_for_status()
        msg = r.json().get("message", {})
        authors = [f"{a.get('given', '')} {a.get('family', '')}".strip() for a in msg.get("author", [])[:10]]
        return {
            "doi": msg.get("DOI", clean),
            "title": (msg.get("title") or [""])[0],
            "authors": authors,
            "publisher": msg.get("publisher", ""),
            "is_referenced_by_count": msg.get("is-referenced-by-count", 0),
            "url": msg.get("URL", ""),
        }

    @mcp.tool()
    def res_pubmed_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem bai bao y sinh tren NCBI PubMed (PMID, tieu de, tap chi, nam)."""
        n = max(1, min(limit, 20))
        sr = requests.get(
            "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi",
            params={"db": "pubmed", "term": query, "retmax": n, "retmode": "json"},
            timeout=15,
        )
        sr.raise_for_status()
        ids = sr.json().get("esearchresult", {}).get("idlist", [])
        if not ids:
            return []
        sm = requests.get(
            "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi",
            params={"db": "pubmed", "id": ",".join(ids), "retmode": "json"},
            timeout=15,
        )
        sm.raise_for_status()
        res = sm.json().get("result", {})
        return [
            {
                "pmid": pid,
                "title": res.get(pid, {}).get("title", ""),
                "journal": res.get(pid, {}).get("fulljournalname", ""),
                "pubdate": res.get(pid, {}).get("pubdate", ""),
                "url": f"https://pubmed.ncbi.nlm.nih.gov/{pid}/",
            }
            for pid in ids
        ]

    @mcp.tool()
    def res_europepmc_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem bai bao open-access tren Europe PMC."""
        r = requests.get(
            "https://www.ebi.ac.uk/europepmc/webservices/rest/search",
            params={"query": query, "format": "json", "pageSize": max(1, min(limit, 20))},
            timeout=15,
        )
        r.raise_for_status()
        return [
            {
                "title": x.get("title", ""),
                "year": x.get("pubYear", ""),
                "journal": x.get("journalTitle", ""),
                "cited_by": x.get("citedByCount", 0),
                "doi": x.get("doi", ""),
            }
            for x in r.json().get("resultList", {}).get("result", [])
        ]

    @mcp.tool()
    def res_semantic_scholar_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem bai bao AI/CS tren Semantic Scholar API."""
        r = requests.get(
            "https://api.semanticscholar.org/graph/v1/paper/search",
            params={"query": query, "limit": max(1, min(limit, 15)), "fields": "title,year,citationCount,url"},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return r.json().get("data", [])

    @mcp.tool()
    def res_github_search_users(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem lap trinh vien hoac to chuc tren GitHub theo tu khoa."""
        r = requests.get(
            "https://api.github.com/search/users",
            params={"q": query, "per_page": max(1, min(limit, 20))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [{"login": u.get("login", ""), "type": u.get("type", ""), "url": u.get("html_url", "")} for u in r.json().get("items", [])]

    @mcp.tool()
    def res_github_repo_issues(owner: str, repo: str, state: str = "open", limit: int = 10) -> list[dict]:
        """Xem cac issue moi nhat cua mot repository GitHub cong khai."""
        r = requests.get(
            f"https://api.github.com/repos/{owner}/{repo}/issues",
            params={"state": state, "per_page": max(1, min(limit, 25))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [
            {
                "number": it.get("number"),
                "title": it.get("title", ""),
                "state": it.get("state", ""),
                "created_at": it.get("created_at", ""),
                "url": it.get("html_url", ""),
            }
            for it in r.json()
            if "pull_request" not in it
        ]

    @mcp.tool()
    def res_github_repo_commits(owner: str, repo: str, limit: int = 10) -> list[dict]:
        """Xem danh sach commit gan nhat cua mot repository GitHub cong khai."""
        r = requests.get(
            f"https://api.github.com/repos/{owner}/{repo}/commits",
            params={"per_page": max(1, min(limit, 25))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [
            {
                "sha": c.get("sha", "")[:8],
                "author": c.get("commit", {}).get("author", {}).get("name", ""),
                "date": c.get("commit", {}).get("author", {}).get("date", ""),
                "message": c.get("commit", {}).get("message", "").splitlines()[0],
            }
            for c in r.json()
        ]

    @mcp.tool()
    def res_github_repo_readme(owner: str, repo: str, max_chars: int = 10000) -> str:
        """Doc truc tiep noi dung README.md cua mot repository GitHub cong khai."""
        r = requests.get(f"https://api.github.com/repos/{owner}/{repo}/readme", headers=UA, timeout=15)
        r.raise_for_status()
        content = r.json().get("content", "")
        return base64.b64decode(content).decode("utf-8", errors="replace")[:max_chars]

    @mcp.tool()
    def res_github_repo_languages(owner: str, repo: str) -> dict:
        """Xem ty le phan tram cac ngon ngu lap trinh trong mot repository GitHub."""
        r = requests.get(f"https://api.github.com/repos/{owner}/{repo}/languages", headers=UA, timeout=15)
        r.raise_for_status()
        langs = r.json()
        total = sum(langs.values()) or 1
        return {k: {"bytes": v, "percent": round(v * 100.0 / total, 2)} for k, v in langs.items()}

    @mcp.tool()
    def res_github_trending_search(language: str = "python", days: int = 30, limit: int = 8) -> list[dict]:
        """Tim cac repo GitHub noi bat moi tao trong N ngay gan nhat theo ngon ngu."""
        since = (datetime.now(timezone.utc) - timedelta(days=max(1, min(days, 365)))).strftime("%Y-%m-%d")
        q = f"created:>{since}" + (f" language:{language}" if language.strip() else "")
        r = requests.get(
            "https://api.github.com/search/repositories",
            params={"q": q, "sort": "stars", "order": "desc", "per_page": max(1, min(limit, 20))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [
            {"full_name": x.get("full_name", ""), "stars": x.get("stargazers_count", 0), "description": (x.get("description") or "")[:180], "url": x.get("html_url", "")}
            for x in r.json().get("items", [])
        ]

    @mcp.tool()
    def res_pypi_package_releases(package_name: str, limit: int = 15) -> list[str]:
        """Xem danh sach cac phien ban release gan nhat cua mot thu vien Python tren PyPI."""
        r = requests.get(f"https://pypi.org/pypi/{package_name.strip()}/json", headers=UA, timeout=15)
        r.raise_for_status()
        versions = list(r.json().get("releases", {}).keys())
        return versions[-max(1, min(limit, 50)) :][::-1]

    @mcp.tool()
    def res_npm_search_packages(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem goi JavaScript/TypeScript tren npm registry theo tu khoa."""
        r = requests.get(
            "https://registry.npmjs.org/-/v1/search",
            params={"text": query, "size": max(1, min(limit, 20))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [
            {
                "name": o.get("package", {}).get("name", ""),
                "version": o.get("package", {}).get("version", ""),
                "description": (o.get("package", {}).get("description") or "")[:180],
            }
            for o in r.json().get("objects", [])
        ]

    @mcp.tool()
    def res_crates_io_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem thu vien Rust (crates) tren Crates.io."""
        r = requests.get(
            "https://crates.io/api/v1/crates",
            params={"q": query, "per_page": max(1, min(limit, 20))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [
            {"name": c.get("name", ""), "version": c.get("max_version", ""), "downloads": c.get("downloads", 0), "description": (c.get("description") or "")[:180]}
            for c in r.json().get("crates", [])
        ]

    @mcp.tool()
    def res_dockerhub_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem Docker images cong khai tren Docker Hub."""
        r = requests.get(
            "https://hub.docker.com/v2/search/repositories/",
            params={"query": query, "page_size": max(1, min(limit, 20))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [
            {"name": x.get("repo_name", ""), "stars": x.get("star_count", 0), "official": x.get("is_official", False), "description": (x.get("short_description") or "")[:160]}
            for x in r.json().get("results", [])
        ]

    @mcp.tool()
    def res_dockerhub_image_tags(image_name: str, limit: int = 12) -> list[str]:
        """Xem danh sach tags moi nhat cua mot Docker image tren Docker Hub (VD: 'library/python')."""
        repo = image_name.strip() if "/" in image_name else f"library/{image_name.strip()}"
        r = requests.get(
            f"https://hub.docker.com/v2/repositories/{repo}/tags/",
            params={"page_size": max(1, min(limit, 30))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [t.get("name", "") for t in r.json().get("results", [])]

    @mcp.tool()
    def res_huggingface_search_models(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem mo hinh AI tren Hugging Face Hub theo tu khoa."""
        r = requests.get(
            "https://huggingface.co/api/models",
            params={"search": query, "sort": "downloads", "direction": -1, "limit": max(1, min(limit, 20))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [
            {"id": m.get("id", ""), "downloads": m.get("downloads", 0), "likes": m.get("likes", 0), "pipeline_tag": m.get("pipeline_tag", "")}
            for m in r.json()
        ]

    @mcp.tool()
    def res_huggingface_search_datasets(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem bo du lieu AI (datasets) tren Hugging Face Hub."""
        r = requests.get(
            "https://huggingface.co/api/datasets",
            params={"search": query, "sort": "downloads", "direction": -1, "limit": max(1, min(limit, 20))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [{"id": d.get("id", ""), "downloads": d.get("downloads", 0), "likes": d.get("likes", 0)} for d in r.json()]

    @mcp.tool()
    def res_mdn_search_docs(query: str, limit: int = 8) -> list[dict]:
        """Tim tai lieu web (HTML/CSS/JS/Web API) tren MDN Web Docs."""
        r = requests.get("https://developer.mozilla.org/api/v1/search", params={"q": query, "size": max(1, min(limit, 15))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [
            {"title": d.get("title", ""), "summary": d.get("summary", ""), "url": f"https://developer.mozilla.org{d.get('mdn_url', '')}"}
            for d in r.json().get("documents", [])
        ]

    @mcp.tool()
    def res_devto_articles(tag: str = "python", limit: int = 8) -> list[dict]:
        """Lay bai viet lap trinh noi bat tren DEV.to theo tag (python, javascript, ai, webdev...)."""
        r = requests.get("https://dev.to/api/articles", params={"tag": tag, "per_page": max(1, min(limit, 20))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"title": a.get("title", ""), "reactions": a.get("public_reactions_count", 0), "url": a.get("url", "")} for a in r.json()]

    @mcp.tool()
    def res_reddit_subreddit_top(subreddit: str = "programming", limit: int = 8) -> list[dict]:
        """Doc cac bai viet noi bat trong mot subreddit cong khai (VD: programming, MachineLearning)."""
        r = requests.get(
            f"https://www.reddit.com/r/{subreddit.strip()}/top.json",
            params={"limit": max(1, min(limit, 20)), "t": "week"},
            headers={"User-Agent": "MCP-Research-Bot/1.0"},
            timeout=15,
        )
        r.raise_for_status()
        return [
            {"title": p["data"].get("title", ""), "score": p["data"].get("score", 0), "url": p["data"].get("url", "")}
            for p in r.json().get("data", {}).get("children", [])
        ]

    @mcp.tool()
    def res_hackernews_ask_show(kind: str = "show", limit: int = 10) -> list[dict]:
        """Lay danh sach bai Show HN ('show') hoac Ask HN ('ask') moi nhat tren Hacker News."""
        endpoint = "askstories" if kind.strip().lower() == "ask" else "showstories"
        ids = requests.get(f"https://hacker-news.firebaseio.com/v0/{endpoint}.json", timeout=15).json()[: max(1, min(limit, 20))]
        out = []
        for sid in ids:
            it = requests.get(f"https://hacker-news.firebaseio.com/v0/item/{sid}.json", timeout=10).json() or {}
            out.append({"title": it.get("title", ""), "score": it.get("score", 0), "url": it.get("url", f"https://news.ycombinator.com/item?id={sid}")})
        return out

    @mcp.tool()
    def res_lobsters_hottest(limit: int = 10) -> list[dict]:
        """Lay cac bai viet ky thuat noi bat tren Lobste.rs."""
        r = requests.get("https://lobste.rs/hottest.json", headers=UA, timeout=15)
        r.raise_for_status()
        return [{"title": x.get("title", ""), "score": x.get("score", 0), "tags": x.get("tags", []), "url": x.get("url") or x.get("comments_url", "")} for x in r.json()[: max(1, min(limit, 25))]]

    @mcp.tool()
    def res_osv_vulnerability_query(package_name: str, version: str, ecosystem: str = "PyPI") -> dict:
        """Tra cuu lo hong cong khai (OSV.dev) cho mot thu vien cu the (PyPI, npm, Go, crates.io) theo ten va phien ban."""
        r = requests.post(
            "https://api.osv.dev/v1/query",
            json={"version": version, "package": {"name": package_name, "ecosystem": ecosystem}},
            timeout=15,
        )
        r.raise_for_status()
        vulns = r.json().get("vulns", [])
        return {
            "package": package_name,
            "version": version,
            "ecosystem": ecosystem,
            "vulnerability_count": len(vulns),
            "vulnerabilities": [{"id": v.get("id", ""), "summary": v.get("summary", "")[:200]} for v in vulns[:20]],
        }
