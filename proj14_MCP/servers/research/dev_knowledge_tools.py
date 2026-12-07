import socket
import unicodedata
from urllib.parse import quote_plus
import requests
from research_tools import UA


def register_dev_knowledge_tools(mcp):
    @mcp.tool()
    def res_github_user_repos(username: str, limit: int = 12) -> list[dict]:
        """Liet ke cac repository cong khai noi bat cua mot tai khoan GitHub."""
        r = requests.get(f"https://api.github.com/users/{username.strip()}/repos", params={"sort": "updated", "per_page": max(1, min(limit, 30))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"name": x.get("name"), "stars": x.get("stargazers_count"), "language": x.get("language"), "url": x.get("html_url")} for x in r.json()]

    @mcp.tool()
    def res_github_user_profile(username: str) -> dict:
        """Xem ho so cong khai cua mot lap trinh vien tren GitHub."""
        r = requests.get(f"https://api.github.com/users/{username.strip()}", headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"login": d.get("login"), "name": d.get("name"), "bio": d.get("bio"), "public_repos": d.get("public_repos"), "followers": d.get("followers"), "company": d.get("company")}

    @mcp.tool()
    def res_github_repo_pulls(owner: str, repo: str, state: str = "open", limit: int = 10) -> list[dict]:
        """Xem danh sach Pull Requests cua mot repository GitHub cong khai."""
        r = requests.get(f"https://api.github.com/repos/{owner}/{repo}/pulls", params={"state": state, "per_page": max(1, min(limit, 25))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"number": p.get("number"), "title": p.get("title"), "user": p.get("user", {}).get("login"), "url": p.get("html_url")} for p in r.json()]

    @mcp.tool()
    def res_github_repo_tags(owner: str, repo: str, limit: int = 15) -> list[str]:
        """Liet ke cac git tags moi nhat cua mot repository GitHub."""
        r = requests.get(f"https://api.github.com/repos/{owner}/{repo}/tags", params={"per_page": max(1, min(limit, 30))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [t.get("name", "") for t in r.json()]

    @mcp.tool()
    def res_github_repo_contents(owner: str, repo: str, path: str = "") -> list[dict]:
        """Xem danh sach file/thu muc tai mot duong dan trong repository GitHub cong khai."""
        r = requests.get(f"https://api.github.com/repos/{owner}/{repo}/contents/{path.strip('/')}", headers=UA, timeout=15)
        r.raise_for_status()
        data = r.json()
        items = data if isinstance(data, list) else [data]
        return [{"name": x.get("name"), "type": x.get("type"), "size": x.get("size"), "path": x.get("path")} for x in items[:60]]

    @mcp.tool()
    def res_github_org_repos(org: str, limit: int = 12) -> list[dict]:
        """Liet ke cac repo cong khai cua mot to chuc (organization) tren GitHub."""
        r = requests.get(f"https://api.github.com/orgs/{org.strip()}/repos", params={"sort": "updated", "per_page": max(1, min(limit, 30))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"name": x.get("name"), "stars": x.get("stargazers_count"), "language": x.get("language"), "url": x.get("html_url")} for x in r.json()]

    @mcp.tool()
    def res_npm_package_downloads_month(package_name: str) -> dict:
        """Xem tong luot tai trong 30 ngay gan nhat cua mot goi npm."""
        r = requests.get(f"https://api.npmjs.org/downloads/point/last-month/{quote_plus(package_name.strip())}", timeout=12)
        r.raise_for_status()
        return r.json()

    @mcp.tool()
    def res_pypi_package_dependencies(package_name: str) -> dict:
        """Xem danh sach thu vien phu thuoc (requires_dist) cua mot goi Python tren PyPI."""
        r = requests.get(f"https://pypi.org/pypi/{package_name.strip()}/json", headers=UA, timeout=15)
        r.raise_for_status()
        info = r.json().get("info", {})
        return {"name": info.get("name"), "version": info.get("version"), "requires_dist": (info.get("requires_dist") or [])[:40]}

    @mcp.tool()
    def res_conda_forge_package_info(package_name: str) -> dict:
        """Tra cuu thong tin goi tren kenh conda-forge (Anaconda API)."""
        r = requests.get(f"https://api.anaconda.org/package/conda-forge/{quote_plus(package_name.strip())}", timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"name": d.get("name"), "latest_version": d.get("latest_version"), "summary": d.get("summary"), "license": d.get("license")}

    @mcp.tool()
    def res_homebrew_cask_info(cask_name: str) -> dict:
        """Tra cuu thong tin ung dung macOS tren Homebrew Cask."""
        r = requests.get(f"https://formulae.brew.sh/api/cask/{quote_plus(cask_name.strip())}.json", timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"token": d.get("token"), "name": d.get("name"), "version": d.get("version"), "homepage": d.get("homepage")}

    @mcp.tool()
    def res_jsr_package_info(scope: str, name: str) -> dict:
        """Tra cuu thong tin goi TypeScript/Deno tren JSR registry (VD: scope='std', name='path')."""
        r = requests.get(f"https://jsr.io/@{scope.strip().lstrip('@')}/{name.strip()}/meta.json", timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"scope": d.get("scope"), "name": d.get("name"), "latest": d.get("latest"), "version_count": len(d.get("versions", {}))}

    @mcp.tool()
    def res_huggingface_model_info(model_id: str) -> dict:
        """Xem thong tin chi tiet mot mo hinh AI tren Hugging Face Hub (VD: 'Qwen/Qwen2.5-7B-Instruct')."""
        r = requests.get(f"https://huggingface.co/api/models/{model_id.strip()}", headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"id": d.get("id"), "pipeline_tag": d.get("pipeline_tag"), "downloads": d.get("downloads"), "likes": d.get("likes"), "tags": d.get("tags", [])[:15]}

    @mcp.tool()
    def res_huggingface_dataset_info(dataset_id: str) -> dict:
        """Xem thong tin chi tiet mot bo du lieu AI tren Hugging Face Hub."""
        r = requests.get(f"https://huggingface.co/api/datasets/{dataset_id.strip()}", headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"id": d.get("id"), "downloads": d.get("downloads"), "likes": d.get("likes"), "tags": d.get("tags", [])[:15]}

    @mcp.tool()
    def res_ollama_local_models() -> dict:
        """Kiem tra danh sach model AI local dang co tren Ollama (http://127.0.0.1:11434)."""
        try:
            r = requests.get("http://127.0.0.1:11434/api/tags", timeout=5)
            r.raise_for_status()
            models = [{"name": m.get("name"), "size_gb": round((m.get("size") or 0) / (1024**3), 2)} for m in r.json().get("models", [])]
            return {"running": True, "model_count": len(models), "models": models}
        except Exception as exc:
            return {"running": False, "error": str(exc)}

    @mcp.tool()
    def res_cve_search_keyword(keyword: str, limit: int = 8) -> list[dict]:
        """Tim kiem danh sach CVE cong khai theo tu khoa san pham/thu vien tren NVD API."""
        r = requests.get("https://services.nvd.nist.gov/rest/json/cves/2.0", params={"keywordSearch": keyword, "resultsPerPage": max(1, min(limit, 15))}, headers=UA, timeout=20)
        r.raise_for_status()
        out = []
        for item in r.json().get("vulnerabilities", []):
            cve = item.get("cve", {})
            descs = [d.get("value", "") for d in cve.get("descriptions", []) if d.get("lang") == "en"]
            out.append({"id": cve.get("id"), "published": cve.get("published", "")[:10], "description": (descs[0] if descs else "")[:200]})
        return out

    @mcp.tool()
    def res_epss_score_lookup(cve_id: str) -> dict:
        """Tra cuu diem xac suat khai thac EPSS (FIRST.org) cho mot ma CVE."""
        r = requests.get("https://api.first.org/data/v1/epss", params={"cve": cve_id.strip().upper()}, timeout=15)
        r.raise_for_status()
        data = r.json().get("data", [])
        return data[0] if data else {"cve": cve_id, "found": False}

    @mcp.tool()
    def res_cisa_kev_recent(limit: int = 10) -> list[dict]:
        """Xem danh sach lo hong bao mat moi duoc CISA KEV cap nhat gan day (phuc vu uu tien va loi)."""
        r = requests.get("https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json", timeout=20)
        r.raise_for_status()
        vulns = r.json().get("vulnerabilities", [])
        vulns.sort(key=lambda x: x.get("dateAdded", ""), reverse=True)
        return [{"cveID": v.get("cveID"), "vendorProject": v.get("vendorProject"), "product": v.get("product"), "dateAdded": v.get("dateAdded")} for v in vulns[: max(1, min(limit, 25))]]

    @mcp.tool()
    def res_aws_ip_ranges_summary(service: str = "S3", region: str = "ap-southeast-1") -> dict:
        """Tra cuu so luong va mau dai IP cong khai cua AWS theo dich vu va region."""
        r = requests.get("https://ip-ranges.amazonaws.com/ip-ranges.json", timeout=15)
        r.raise_for_status()
        prefixes = [p["ip_prefix"] for p in r.json().get("prefixes", []) if p.get("service") == service.upper() and (not region or p.get("region") == region)]
        return {"service": service.upper(), "region": region, "count": len(prefixes), "sample_prefixes": prefixes[:20]}

    @mcp.tool()
    def res_gcp_ip_ranges_summary() -> dict:
        """Tra cuu tom tat cac dai IP cong khai cua Google Cloud Platform."""
        r = requests.get("https://www.gstatic.com/ipranges/cloud.json", timeout=15)
        r.raise_for_status()
        d = r.json()
        prefixes = d.get("prefixes", [])
        return {"syncToken": d.get("syncToken"), "total_prefixes": len(prefixes), "sample": prefixes[:15]}

    @mcp.tool()
    def res_cloudflare_ips_list() -> dict:
        """Lay danh sach dai IPv4/IPv6 chinh thuc cua Cloudflare (dung de cau hinh Firewall/real_ip)."""
        v4 = requests.get("https://www.cloudflare.com/ips-v4", timeout=12).text.splitlines()
        v6 = requests.get("https://www.cloudflare.com/ips-v6", timeout=12).text.splitlines()
        return {"ipv4": [x for x in v4 if x.strip()], "ipv6": [x for x in v6 if x.strip()]}

    @mcp.tool()
    def res_iana_port_service_lookup(port: int, protocol: str = "tcp") -> dict:
        """Tra cuu ten dich vu chuan cho mot so cong mang (VD: 443 -> https, 5432 -> postgresql)."""
        try:
            svc = socket.getservbyport(port, protocol.lower())
        except OSError:
            svc = "unknown"
        return {"port": port, "protocol": protocol.lower(), "service": svc}

    @mcp.tool()
    def res_unicode_char_info(character: str) -> dict:
        """Tra cuu ten Unicode, ma codepoint va nhom ky tu cua mot ky tu."""
        ch = character[0]
        return {"char": ch, "codepoint": f"U+{ord(ch):04X}", "name": unicodedata.name(ch, "UNKNOWN"), "category": unicodedata.category(ch)}

    @mcp.tool()
    def res_ascii_code_lookup(text: str) -> list[dict]:
        """Chuyen doi tung ky tu trong chuoi sang ma thap phan, hex va nhi phan ASCII/Unicode."""
        return [{"char": ch, "dec": ord(ch), "hex": hex(ord(ch)), "bin": bin(ord(ch))} for ch in text[:50]]

    @mcp.tool()
    def res_regex_cheatsheet() -> dict:
        """Tra cuu nhanh cac mau bieu thuc chinh quy (Regex) pho bien (email, URL, IPv4, date, phone)."""
        return {
            "email": r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}",
            "url": r"https?://[^\s<>\"')]+",
            "ipv4": r"\b(?:\d{1,3}\.){3}\d{1,3}\b",
            "iso_date": r"\b\d{4}-\d{2}-\d{2}\b",
            "uuid4": r"\b[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b",
            "slug": r"^[a-z0-9]+(?:-[a-z0-9]+)*$",
        }

    @mcp.tool()
    def res_github_api_rate_limit() -> dict:
        """Kiem tra so luot goi GitHub API cong khai con lai trong gio hien tai."""
        r = requests.get("https://api.github.com/rate_limit", headers=UA, timeout=12)
        r.raise_for_status()
        core = r.json().get("resources", {}).get("core", {})
        return {"limit": core.get("limit"), "remaining": core.get("remaining"), "reset": core.get("reset")}
