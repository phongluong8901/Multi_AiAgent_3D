from typing import Dict, List
import httpx


class HackerNewsApiClient:
    BASE_URL = "https://hacker-news.firebaseio.com/v0"
    ALGOLIA_URL = "https://hn.algolia.com/api/v1"

    def get_top_stories(self) -> List[int]:
        response = httpx.get(
            f"{self.BASE_URL}/topstories.json",
            timeout=15.0,
            follow_redirects=True,
            headers={"User-Agent": "DuckAIManager/2.0"},
        )
        if response.status_code != 200:
            raise RuntimeError(f"Failed to fetch top stories: {response.status_code} - {response.text}")
        try:
            return response.json()
        except ValueError as e:
            raise RuntimeError(f"Invalid JSON response: {e}")

    def get_story(self, story_id: int) -> dict:
        response = httpx.get(
            f"{self.BASE_URL}/item/{story_id}.json",
            timeout=15.0,
            follow_redirects=True,
            headers={"User-Agent": "DuckAIManager/2.0"},
        )
        if response.status_code != 200:
            raise RuntimeError(f"Failed to fetch story {story_id}: {response.status_code} - {response.text}")
        try:
            return response.json()
        except ValueError as e:
            raise RuntimeError(f"Invalid JSON response: {e}")

    def get_top_stories_detail(
        self,
        limit: int = 15,
        story_type: str = "top",
        query: str = "",
    ) -> List[Dict]:
        """Fetch top/new/ask/show Hacker News stories with titles, URLs, points, comments in a single fast request."""
        lim = max(1, min(int(limit or 15), 40))
        st = (story_type or "top").strip().lower()
        q_clean = (query or "").strip()

        endpoint = "search_by_date" if st == "new" else "search"
        tags = "story"
        if not q_clean:
            if st == "top":
                tags = "front_page"
            elif st == "ask":
                tags = "ask_hn"
            elif st == "show":
                tags = "show_hn"

        params = {"tags": tags, "hitsPerPage": lim}
        if q_clean:
            params["query"] = q_clean

        try:
            resp = httpx.get(
                f"{self.ALGOLIA_URL}/{endpoint}",
                params=params,
                timeout=12.0,
                follow_redirects=True,
                headers={"User-Agent": "DuckAIManager/2.0"},
            )
            if resp.status_code == 200:
                payload = resp.json()
                hits = payload.get("hits") or []
                out: List[Dict] = []
                for h in hits[:lim]:
                    oid = str(h.get("objectID") or "")
                    hn_url = f"https://news.ycombinator.com/item?id={oid}" if oid else ""
                    out.append({
                        "id": int(oid) if oid.isdigit() else oid,
                        "title": h.get("title") or h.get("story_title") or "",
                        "url": h.get("url") or hn_url,
                        "hn_url": hn_url,
                        "points": int(h.get("points") or 0),
                        "comments": int(h.get("num_comments") or 0),
                        "author": h.get("author") or "",
                        "created_at": h.get("created_at") or "",
                    })
                if out:
                    return out
        except Exception:
            pass

        # Fallback to Firebase endpoints
        ids = self.get_top_stories()[: min(lim, 10)]
        stories: List[Dict] = []
        for sid in ids:
            try:
                it = self.get_story(sid)
                if isinstance(it, dict) and it.get("title"):
                    stories.append({
                        "id": it.get("id", sid),
                        "title": it.get("title", ""),
                        "url": it.get("url") or f"https://news.ycombinator.com/item?id={sid}",
                        "hn_url": f"https://news.ycombinator.com/item?id={sid}",
                        "points": int(it.get("score") or 0),
                        "comments": int(it.get("descendants") or 0),
                        "author": it.get("by") or "",
                        "created_at": "",
                    })
            except Exception:
                continue
        return stories
