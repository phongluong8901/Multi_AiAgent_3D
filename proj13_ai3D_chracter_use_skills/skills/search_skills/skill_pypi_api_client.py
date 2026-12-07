import httpx


class PyPIApiClient:
    def get_package_info(self, package_name: str) -> dict:
        """Tra ve JSON tu PyPI API cho package_name"""
        pkg = (package_name or "").strip()
        url = f"https://pypi.org/pypi/{pkg}/json"
        response = httpx.get(
            url,
            timeout=15.0,
            follow_redirects=True,
            headers={"User-Agent": "DuckAIManager/2.0"},
        )
        if response.status_code != 200:
            raise RuntimeError(f"Failed to fetch package info for {package_name}: Status code {response.status_code}, Response: {response.text}")
        try:
            data = response.json()
            if not data or "info" not in data:
                raise RuntimeError(f"Invalid or missing JSON response for {package_name}: {data}")
            return data
        except ValueError as e:
            raise RuntimeError(f"Invalid JSON response for {package_name}: {str(e)}")

    def get_package_summary(self, package_name: str) -> dict:
        """Fetch compact PyPI package metadata and recent releases for Live Web apps."""
        raw = self.get_package_info(package_name)
        info = raw.get("info") or {}
        releases = raw.get("releases") or {}
        version_keys = list(releases.keys())
        return {
            "name": info.get("name") or package_name,
            "version": info.get("version") or "",
            "summary": info.get("summary") or "",
            "author": info.get("author") or info.get("maintainer") or "",
            "license": info.get("license") or "",
            "home_page": info.get("home_page") or "",
            "project_url": info.get("package_url") or info.get("project_url") or "",
            "requires_python": info.get("requires_python") or "",
            "release_count": len(version_keys),
            "recent_releases": version_keys[-8:][::-1],
        }
