import httpx


class GitHubApiClient:
    def search_repositories(self, q: str, sort: str = "stars", order: str = "desc", per_page: int = 10) -> dict:
        url = "https://api.github.com/search/repositories"
        params = {
            "q": q,
            "sort": sort,
            "order": order,
            "per_page": per_page,
        }
        headers = {"User-Agent": "DuckAIManager/2.0"}

        response = httpx.get(url, params=params, timeout=15.0, follow_redirects=True, headers=headers)

        if response.status_code != 200:
            raise RuntimeError(f"GitHub API request failed with status code {response.status_code}: {response.text}")

        try:
            data = response.json()
        except ValueError as e:
            raise RuntimeError(f"Failed to decode JSON response: {e}")

        return data

    def search_repositories_compact(
        self,
        q: str = "stars:>5000",
        sort: str = "stars",
        order: str = "desc",
        per_page: int = 12,
    ) -> dict:
        """Search GitHub repositories and return compact normalized metadata for Live Web dashboards."""
        clean_q = (q or "stars:>5000").strip()
        lim = max(1, min(int(per_page or 12), 30))
        raw = self.search_repositories(q=clean_q, sort=sort or "stars", order=order or "desc", per_page=lim)
        items = []
        for r in (raw.get("items") or [])[:lim]:
            owner_obj = r.get("owner") or {}
            lic_obj = r.get("license") or {}
            items.append({
                "full_name": r.get("full_name", ""),
                "name": r.get("name", ""),
                "owner": owner_obj.get("login", ""),
                "owner_avatar": owner_obj.get("avatar_url", ""),
                "description": r.get("description") or "",
                "html_url": r.get("html_url", ""),
                "stars": int(r.get("stargazers_count") or 0),
                "forks": int(r.get("forks_count") or 0),
                "open_issues": int(r.get("open_issues_count") or 0),
                "language": r.get("language") or "Other",
                "topics": (r.get("topics") or [])[:5],
                "updated_at": r.get("updated_at") or "",
                "license": lic_obj.get("spdx_id") or lic_obj.get("name") or "",
            })
        return {
            "total_count": int(raw.get("total_count") or len(items)),
            "query": clean_q,
            "items": items,
        }

    def get_repository_info(self, repo: str) -> dict:
        """Fetch detailed metadata for a single GitHub repository (owner/name)."""
        clean_repo = (repo or "").strip().strip("/")
        if "/" not in clean_repo:
            raise ValueError("Repository must be in 'owner/name' format")
        url = f"https://api.github.com/repos/{clean_repo}"
        headers = {"User-Agent": "DuckAIManager/2.0"}
        response = httpx.get(url, timeout=15.0, follow_redirects=True, headers=headers)
        if response.status_code != 200:
            raise RuntimeError(f"GitHub API error {response.status_code}: {response.text[:200]}")
        r = response.json()
        owner_obj = r.get("owner") or {}
        lic_obj = r.get("license") or {}
        return {
            "full_name": r.get("full_name", clean_repo),
            "description": r.get("description") or "",
            "html_url": r.get("html_url", ""),
            "homepage": r.get("homepage") or "",
            "owner": owner_obj.get("login", ""),
            "stars": int(r.get("stargazers_count") or 0),
            "forks": int(r.get("forks_count") or 0),
            "watchers": int(r.get("subscribers_count") or 0),
            "open_issues": int(r.get("open_issues_count") or 0),
            "language": r.get("language") or "Other",
            "topics": (r.get("topics") or [])[:8],
            "default_branch": r.get("default_branch") or "main",
            "updated_at": r.get("updated_at") or "",
            "license": lic_obj.get("spdx_id") or lic_obj.get("name") or "",
        }
