"""Client for Books (OpenLibrary), TV Shows (TVMaze), and Podcasts (iTunes Search)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import quote_plus

import httpx


class MediaMetadataClient:
    """Query public OpenLibrary Books, TVMaze TV Shows/Schedule, and iTunes Podcasts APIs."""

    def __init__(self) -> None:
        self.headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/124.0.0.0 Safari/537.36"
            ),
            "Accept": "application/json",
        }

    def _get_json(self, url: str) -> Any:
        try:
            with httpx.Client(timeout=15.0, follow_redirects=True) as client:
                resp = client.get(url, headers=self.headers)
        except Exception as exc:
            raise RuntimeError(f"Network error requesting {url}: {exc}") from exc
        if resp.status_code != 200:
            raise RuntimeError(f"HTTP {resp.status_code} from {url}: {resp.text[:200]}")
        return resp.json()

    def search_books(self, query: str = "artificial intelligence", limit: int = 10) -> Dict[str, Any]:
        """Search books via OpenLibrary public API."""
        q = (query or "").strip()
        if not q:
            return {"ok": False, "error": "Query cannot be empty.", "items": []}
        lim = max(1, min(int(limit or 10), 25))
        url = (
            f"https://openlibrary.org/search.json?q={quote_plus(q)}"
            f"&limit={lim}&fields=key,title,author_name,first_publish_year,edition_count,cover_i,subject,ratings_average"
        )
        try:
            data = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "OpenLibrary", "error": str(exc), "items": []}

        docs = data.get("docs") or []
        items: List[Dict[str, Any]] = []
        for doc in docs[:lim]:
            cover_id = doc.get("cover_i")
            cover_url = f"https://covers.openlibrary.org/b/id/{cover_id}-M.jpg" if cover_id else ""
            key = doc.get("key") or ""
            items.append(
                {
                    "title": doc.get("title") or "",
                    "authors": doc.get("author_name") or [],
                    "first_publish_year": doc.get("first_publish_year"),
                    "edition_count": doc.get("edition_count") or 0,
                    "rating": round(float(doc["ratings_average"]), 2)
                    if isinstance(doc.get("ratings_average"), (int, float))
                    else None,
                    "subjects": (doc.get("subject") or [])[:5],
                    "cover_url": cover_url,
                    "url": f"https://openlibrary.org{key}" if key else "",
                }
            )
        return {
            "ok": True,
            "source": "OpenLibrary",
            "query": q,
            "total_found": data.get("numFound", len(items)),
            "count": len(items),
            "items": items,
        }

    def search_tv_shows(self, query: str = "planet", limit: int = 10) -> Dict[str, Any]:
        """Search TV series and movies metadata via TVMaze API."""
        q = (query or "").strip()
        if not q:
            return {"ok": False, "error": "Query cannot be empty.", "items": []}
        lim = max(1, min(int(limit or 10), 25))
        url = f"https://api.tvmaze.com/search/shows?q={quote_plus(q)}"
        try:
            rows = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "TVMaze", "error": str(exc), "items": []}

        items: List[Dict[str, Any]] = []
        for row in (rows if isinstance(rows, list) else [])[:lim]:
            show = row.get("show") or {}
            img = show.get("image") or {}
            rating = (show.get("rating") or {}).get("average")
            net = show.get("network") or show.get("webChannel") or {}
            items.append(
                {
                    "id": show.get("id"),
                    "title": show.get("name") or "",
                    "type": show.get("type") or "",
                    "language": show.get("language") or "",
                    "genres": show.get("genres") or [],
                    "status": show.get("status") or "",
                    "premiered": show.get("premiered") or "",
                    "rating": rating,
                    "network": net.get("name") or "",
                    "image_url": img.get("medium") or img.get("original") or "",
                    "url": show.get("url") or "",
                }
            )
        return {
            "ok": True,
            "source": "TVMaze",
            "query": q,
            "count": len(items),
            "items": items,
        }

    def get_tv_schedule(
        self, country: str = "US", date: Optional[str] = None, limit: int = 15
    ) -> Dict[str, Any]:
        """Get daily TV broadcast schedule from TVMaze."""
        ctry = (country or "US").strip().upper()
        dt_str = (
            date.strip()
            if date and str(date).strip()
            else datetime.now(timezone(timedelta(hours=7))).strftime("%Y-%m-%d")
        )
        lim = max(1, min(int(limit or 15), 30))
        url = f"https://api.tvmaze.com/schedule?country={quote_plus(ctry)}&date={quote_plus(dt_str)}"
        try:
            rows = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "TVMaze", "error": str(exc), "items": []}

        items: List[Dict[str, Any]] = []
        for ep in (rows if isinstance(rows, list) else [])[:lim]:
            show = ep.get("show") or {}
            net = show.get("network") or show.get("webChannel") or {}
            items.append(
                {
                    "episode_name": ep.get("name") or "",
                    "season": ep.get("season"),
                    "number": ep.get("number"),
                    "airtime": ep.get("airtime") or "",
                    "runtime": ep.get("runtime"),
                    "show_name": show.get("name") or "",
                    "genres": show.get("genres") or [],
                    "network": net.get("name") or "",
                    "url": ep.get("url") or show.get("url") or "",
                }
            )
        return {
            "ok": True,
            "source": "TVMaze",
            "country": ctry,
            "date": dt_str,
            "count": len(items),
            "items": items,
        }

    def search_podcasts(self, query: str = "technology", limit: int = 10) -> Dict[str, Any]:
        """Search podcasts via iTunes public Search API."""
        q = (query or "").strip()
        if not q:
            return {"ok": False, "error": "Query cannot be empty.", "items": []}
        lim = max(1, min(int(limit or 10), 25))
        url = f"https://itunes.apple.com/search?term={quote_plus(q)}&media=podcast&limit={lim}"
        try:
            data = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "iTunes Podcasts", "error": str(exc), "items": []}

        results = (data.get("results") if isinstance(data, dict) else []) or []
        items: List[Dict[str, Any]] = []
        for pod in results[:lim]:
            items.append(
                {
                    "title": pod.get("collectionName") or pod.get("trackName") or "",
                    "artist": pod.get("artistName") or "",
                    "genre": pod.get("primaryGenreName") or "",
                    "track_count": pod.get("trackCount") or 0,
                    "country": pod.get("country") or "",
                    "artwork_url": pod.get("artworkUrl100") or pod.get("artworkUrl60") or "",
                    "feed_url": pod.get("feedUrl") or "",
                    "url": pod.get("collectionViewUrl") or "",
                }
            )
        return {
            "ok": True,
            "source": "iTunes Podcasts",
            "query": q,
            "count": len(items),
            "items": items,
        }
