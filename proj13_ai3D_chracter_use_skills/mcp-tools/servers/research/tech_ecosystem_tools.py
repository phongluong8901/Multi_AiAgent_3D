from urllib.parse import quote_plus
import requests
from research_tools import UA


def register_tech_ecosystem_tools(mcp):
    @mcp.tool()
    def res_github_repo_contributors(owner: str, repo: str, limit: int = 10) -> list[dict]:
        """Xem danh sach nguoi dong gop (contributors) hang dau cua repo GitHub cong khai."""
        r = requests.get(f"https://api.github.com/repos/{owner}/{repo}/contributors", params={"per_page": max(1, min(limit, 25))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"login": c.get("login"), "contributions": c.get("contributions"), "url": c.get("html_url")} for c in r.json()]

    @mcp.tool()
    def res_github_repo_branches(owner: str, repo: str, limit: int = 15) -> list[str]:
        """Liet ke cac branch cua mot repo GitHub cong khai."""
        r = requests.get(f"https://api.github.com/repos/{owner}/{repo}/branches", params={"per_page": max(1, min(limit, 30))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [b.get("name", "") for b in r.json()]

    @mcp.tool()
    def res_github_repo_releases_list(owner: str, repo: str, limit: int = 10) -> list[dict]:
        """Liet ke lich su cac ban release gan nhat cua repo GitHub."""
        r = requests.get(f"https://api.github.com/repos/{owner}/{repo}/releases", params={"per_page": max(1, min(limit, 20))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"tag": x.get("tag_name"), "name": x.get("name"), "published_at": x.get("published_at"), "url": x.get("html_url")} for x in r.json()]

    @mcp.tool()
    def res_github_search_topics(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem chu de cong nghe (topics) tren GitHub."""
        r = requests.get("https://api.github.com/search/topics", params={"q": query, "per_page": max(1, min(limit, 20))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"name": x.get("name"), "display_name": x.get("display_name"), "short_description": x.get("short_description")} for x in r.json().get("items", [])]

    @mcp.tool()
    def res_gitlab_search_projects(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem du an cong khai tren GitLab.com."""
        r = requests.get("https://gitlab.com/api/v4/projects", params={"search": query, "per_page": max(1, min(limit, 20))}, timeout=15)
        r.raise_for_status()
        return [{"name": p.get("path_with_namespace"), "stars": p.get("star_count"), "url": p.get("web_url")} for p in r.json()]

    @mcp.tool()
    def res_packagist_php_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem thu vien PHP Composer tren Packagist."""
        r = requests.get("https://packagist.org/search.json", params={"q": query, "per_page": max(1, min(limit, 20))}, timeout=15)
        r.raise_for_status()
        return [{"name": p.get("name"), "downloads": p.get("downloads"), "description": p.get("description")} for p in r.json().get("results", [])]

    @mcp.tool()
    def res_rubygems_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem thu vien Ruby tren RubyGems.org."""
        r = requests.get("https://rubygems.org/api/v1/search.json", params={"query": query}, timeout=15)
        r.raise_for_status()
        return [{"name": g.get("name"), "version": g.get("version"), "downloads": g.get("downloads")} for g in r.json()[: max(1, min(limit, 20))]]

    @mcp.tool()
    def res_nuget_search_packages(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem goi .NET / C# tren NuGet."""
        r = requests.get("https://azuresearch-usnc.nuget.org/query", params={"q": query, "take": max(1, min(limit, 20))}, timeout=15)
        r.raise_for_status()
        return [{"id": x.get("id"), "version": x.get("version"), "totalDownloads": x.get("totalDownloads")} for x in r.json().get("data", [])]

    @mcp.tool()
    def res_maven_central_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem thu vien Java/Kotlin tren Maven Central."""
        r = requests.get("https://search.maven.org/solrsearch/select", params={"q": query, "rows": max(1, min(limit, 20)), "wt": "json"}, timeout=15)
        r.raise_for_status()
        return [{"group": d.get("g"), "artifact": d.get("a"), "latestVersion": d.get("latestVersion")} for d in r.json().get("response", {}).get("docs", [])]

    @mcp.tool()
    def res_go_pkg_proxy_versions(module_path: str, limit: int = 15) -> list[str]:
        """Xem danh sach phien ban cua mot Go module tren proxy.golang.org (VD: github.com/gin-gonic/gin)."""
        r = requests.get(f"https://proxy.golang.org/{module_path.strip()}/@v/list", timeout=15)
        r.raise_for_status()
        vers = [v.strip() for v in r.text.splitlines() if v.strip()]
        return vers[-max(1, min(limit, 40)) :][::-1]

    @mcp.tool()
    def res_homebrew_formula_info(formula_name: str) -> dict:
        """Tra cuu thong tin goi phan mem tren Homebrew (macOS/Linux)."""
        r = requests.get(f"https://formulae.brew.sh/api/formula/{quote_plus(formula_name.strip())}.json", timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"name": d.get("name"), "desc": d.get("desc"), "version": d.get("versions", {}).get("stable"), "homepage": d.get("homepage")}

    @mcp.tool()
    def res_cdnjs_search_libs(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem thu vien Frontend CDN tren cdnjs.com."""
        r = requests.get("https://api.cdnjs.com/libraries", params={"search": query, "limit": max(1, min(limit, 20))}, timeout=15)
        r.raise_for_status()
        return [{"name": x.get("name"), "latest": x.get("latest")} for x in r.json().get("results", [])]

    @mcp.tool()
    def res_jsdelivr_npm_versions(package_name: str, limit: int = 15) -> list[str]:
        """Xem danh sach phien ban cua goi npm tren jsDelivr CDN."""
        r = requests.get(f"https://data.jsdelivr.com/v1/package/npm/{package_name.strip()}", timeout=15)
        r.raise_for_status()
        return r.json().get("versions", [])[: max(1, min(limit, 40))]

    @mcp.tool()
    def res_huggingface_search_spaces(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem ung dung demo AI (Spaces) tren Hugging Face Hub."""
        r = requests.get("https://huggingface.co/api/spaces", params={"search": query, "sort": "likes", "direction": -1, "limit": max(1, min(limit, 20))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"id": s.get("id"), "sdk": s.get("sdk"), "likes": s.get("likes")} for s in r.json()]

    @mcp.tool()
    def res_paperswithcode_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem bai bao AI kem ma nguon tren Papers With Code."""
        r = requests.get("https://paperswithcode.com/api/v1/papers/", params={"q": query, "items_per_page": max(1, min(limit, 15))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"title": p.get("title"), "published": p.get("published"), "url_abs": p.get("url_abs")} for p in r.json().get("results", [])]

    @mcp.tool()
    def res_rfc_document_fetch(rfc_number: int, max_chars: int = 8000) -> str:
        """Tai noi dung tieu chuan Internet RFC theo so (VD: 9110 cho HTTP, 7519 cho JWT)."""
        r = requests.get(f"https://www.rfc-editor.org/rfc/rfc{rfc_number}.txt", timeout=15)
        r.raise_for_status()
        return r.text[:max_chars]

    @mcp.tool()
    def res_ietf_datatracker_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem tai lieu tieu chuan IETF RFC/Draft theo tu khoa."""
        r = requests.get("https://datatracker.ietf.org/api/v1/doc/document/", params={"title__icontains": query, "limit": max(1, min(limit, 15)), "format": "json"}, timeout=15)
        r.raise_for_status()
        return [{"name": d.get("name"), "title": d.get("title"), "time": d.get("time")} for d in r.json().get("objects", [])]

    @mcp.tool()
    def res_w3c_specs_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem tieu chuan Web W3C (HTML, CSS, ARIA, WebAuthn...) theo tu khoa."""
        r = requests.get("https://api.w3.org/specifications", params={"items": 100}, timeout=15)
        r.raise_for_status()
        q = query.lower()
        specs = r.json().get("_links", {}).get("specifications", [])
        return [{"title": s.get("title"), "href": s.get("href")} for s in specs if q in (s.get("title") or "").lower()][: max(1, min(limit, 20))]

    @mcp.tool()
    def res_github_status_check() -> dict:
        """Kiem tra trang thai hoat dong hien tai cua he thong GitHub."""
        r = requests.get("https://www.githubstatus.com/api/v2/status.json", timeout=12)
        r.raise_for_status()
        return r.json().get("status", {})

    @mcp.tool()
    def res_cloudflare_status_check() -> dict:
        """Kiem tra trang thai hoat dong hien tai cua mang Cloudflare."""
        r = requests.get("https://www.cloudflarestatus.com/api/v2/status.json", timeout=12)
        r.raise_for_status()
        return r.json().get("status", {})

    @mcp.tool()
    def res_openai_status_check() -> dict:
        """Kiem tra trang thai hoat dong hien tai cua dich vu OpenAI."""
        r = requests.get("https://status.openai.com/api/v2/status.json", timeout=12)
        r.raise_for_status()
        return r.json().get("status", {})

    @mcp.tool()
    def res_npm_downloads_last_week(package_name: str) -> dict:
        """Xem luot tai trong 7 ngay gan nhat cua mot goi npm."""
        r = requests.get(f"https://api.npmjs.org/downloads/point/last-week/{quote_plus(package_name.strip())}", timeout=12)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_pypi_download_stats(package_name: str) -> dict:
        """Xem thong ke luot tai gan day cua mot goi Python qua PyPIStats API."""
        r = requests.get(f"https://pypistats.org/api/packages/{package_name.strip().lower()}/recent", headers=UA, timeout=15)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_spdx_license_info(license_id: str = "MIT") -> dict:
        """Tra cuu thong tin giay phep ma nguon mo chuan SPDX (MIT, Apache-2.0, GPL-3.0-only...)."""
        r = requests.get(f"https://spdx.org/licenses/{license_id.strip()}.json", timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"licenseId": d.get("licenseId"), "name": d.get("name"), "isOsiApproved": d.get("isOsiApproved"), "seeAlso": d.get("seeAlso", [])[:3]}

    @mcp.tool()
    def res_caniuse_feature_hint(feature: str) -> dict:
        """Tra cuu nhanh link va thong tin tuong thich trinh duyet (CanIUse / MDN) cho mot tinh nang CSS/JS."""
        slug = feature.strip().lower().replace(" ", "-")
        return {"feature": feature, "caniuse_url": f"https://caniuse.com/?search={quote_plus(feature)}", "mdn_search_url": f"https://developer.mozilla.org/en-US/search?q={quote_plus(slug)}"}
