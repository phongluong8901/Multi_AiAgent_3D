import re
import urllib.parse
import httpx


class WikipediaApiClient:
    def __init__(self, language: str = "vi"):
        self.language = (language or "vi").strip().lower()
        self.base_url = f"https://{self.language}.wikipedia.org/w/api.php"
        self.headers = {"User-Agent": "DuckAIManager/2.0"}

    def _endpoint(self, language: str = "") -> tuple[str, str]:
        lang = (language or self.language or "vi").strip().lower()
        return f"https://{lang}.wikipedia.org/w/api.php", lang

    def get_summary(self, topic: str, language: str = "") -> dict:
        endpoint, lang = self._endpoint(language)
        search_params = {
            "action": "query",
            "format": "json",
            "list": "search",
            "srsearch": topic,
            "srlimit": 1,
        }

        try:
            search_response = httpx.get(
                endpoint,
                headers=self.headers,
                params=search_params,
                timeout=15.0,
                follow_redirects=True,
            )
            search_response.raise_for_status()
        except httpx.HTTPStatusError as e:
            raise RuntimeError(f"HTTP error occurred: {e.response.status_code} - {e.response.text}")

        search_data = search_response.json()
        search_results = search_data.get("query", {}).get("search", [])

        if not search_results:
            raise RuntimeError(f"No search results found for topic: {topic}")

        correct_title = search_results[0].get("title", "")

        params = {
            "action": "query",
            "format": "json",
            "prop": "extracts",
            "exintro": 1,
            "explaintext": 1,
            "redirects": 1,
            "titles": correct_title,
        }

        try:
            response = httpx.get(
                endpoint,
                headers=self.headers,
                params=params,
                timeout=15.0,
                follow_redirects=True,
            )
            response.raise_for_status()
        except httpx.HTTPStatusError as e:
            raise RuntimeError(f"HTTP error occurred: {e.response.status_code} - {e.response.text}")

        data = response.json()
        pages = data.get("query", {}).get("pages", {})

        page_id = next(iter(pages), None)
        if page_id and page_id != "-1":
            page_obj = pages[page_id]
            summary = page_obj.get("extract", "N/A")
            resolved_title = page_obj.get("title") or correct_title
            url = f"https://{lang}.wikipedia.org/wiki/{urllib.parse.quote(resolved_title.replace(' ', '_'))}"
            return {
                "summary": summary,
                "title": resolved_title,
                "page_id": str(page_id),
                "language": lang,
                "url": url,
            }

        raise RuntimeError(f"Page not found for title: {correct_title}")

    def search_articles(self, query: str, language: str = "", limit: int = 8) -> list[dict]:
        """Search Wikipedia articles and return clean titles, snippets, and URLs."""
        endpoint, lang = self._endpoint(language)
        lim = max(1, min(int(limit or 8), 20))
        params = {
            "action": "query",
            "format": "json",
            "list": "search",
            "srsearch": (query or "").strip() or "Vietnam",
            "srlimit": lim,
        }
        response = httpx.get(
            endpoint,
            headers=self.headers,
            params=params,
            timeout=15.0,
            follow_redirects=True,
        )
        if response.status_code != 200:
            raise RuntimeError(f"HTTP error occurred: {response.status_code} - {response.text}")
        rows = response.json().get("query", {}).get("search", [])
        out = []
        for r in rows:
            title = r.get("title", "")
            snippet_raw = r.get("snippet", "")
            snippet = re.sub(r"<[^>]+>", "", snippet_raw).strip()
            out.append({
                "title": title,
                "page_id": r.get("pageid"),
                "snippet": snippet,
                "url": f"https://{lang}.wikipedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}",
            })
        return out
