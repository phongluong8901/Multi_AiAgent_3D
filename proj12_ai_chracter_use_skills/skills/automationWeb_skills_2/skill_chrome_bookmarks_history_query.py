import json
import os
import shutil
import sqlite3
import tempfile
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlparse

TOOL_SCHEMA = {
    "name": "skill_chrome_bookmarks_history_query",
    "description": (
        "Read Chrome Bookmarks JSON tree recursively, safely copy and query Chrome History SQLite "
        "without locking the live DB, aggregate top visited domains, and export links to Markdown."
    ),
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "search_bookmarks_json",
                    "query_history_sqlite",
                    "top_visited_domains",
                    "export_links_markdown",
                ],
                "description": "Action to execute.",
            },
            "bookmarks_path": {"type": "string", "description": "Path to Chrome Bookmarks JSON file."},
            "bookmarks_data": {"type": "object", "description": "Parsed Chrome Bookmarks JSON dict or JSON string."},
            "query": {"type": "string", "description": "Case-insensitive keyword filter."},
            "folder": {"type": "string", "description": "Optional folder name substring filter."},
            "history_path": {"type": "string", "description": "Path to Chrome History SQLite file."},
            "keyword": {"type": "string", "description": "Keyword to filter History URL or title."},
            "limit": {"type": "integer", "description": "Maximum number of history rows."},
            "entries": {"type": "array", "description": "Optional list of history entry dicts."},
            "top_n": {"type": "integer", "description": "Number of top domains to return."},
            "links": {"type": "array", "description": "List of link dicts with title/name and url."},
            "title": {"type": "string", "description": "Markdown heading title."},
        },
        "required": ["action"],
    },
}


def _webkit_to_iso(webkit_us: int | None) -> str:
    if not webkit_us or not isinstance(webkit_us, (int, float)) or webkit_us <= 0:
        return ""
    try:
        epoch = datetime(1601, 1, 1, tzinfo=timezone.utc)
        return (epoch + timedelta(microseconds=int(webkit_us))).isoformat()
    except Exception:
        return ""


def _walk_bookmark_node(node: dict[str, Any], folder_path: str, out: list[dict[str, str]]) -> None:
    ntype = node.get("type", "")
    name = str(node.get("name", ""))
    if ntype == "url" and node.get("url"):
        out.append({"name": name, "url": str(node["url"]), "folder": folder_path})
        return
    next_folder = f"{folder_path}/{name}".strip("/") if name else folder_path
    for child in node.get("children", []) or []:
        if isinstance(child, dict):
            _walk_bookmark_node(child, next_folder, out)


def search_bookmarks_json(
    bookmarks_path: str = "",
    bookmarks_data: Any = None,
    query: str = "",
    folder: str = "",
) -> dict[str, Any]:
    data = bookmarks_data
    if data is None:
        if not bookmarks_path or not os.path.isfile(bookmarks_path):
            return {"ok": False, "error": "Provide a valid bookmarks_path or bookmarks_data"}
        try:
            with open(bookmarks_path, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception as exc:
            return {"ok": False, "error": f"Failed to read bookmarks JSON: {exc}"}
    elif isinstance(data, str):
        try:
            data = json.loads(data)
        except json.JSONDecodeError as exc:
            return {"ok": False, "error": f"Invalid bookmarks JSON string: {exc}"}

    if not isinstance(data, dict):
        return {"ok": False, "error": "Bookmarks payload must be a JSON object"}

    roots = data.get("roots", data)
    items: list[dict[str, str]] = []
    if isinstance(roots, dict):
        for root_name, node in roots.items():
            if isinstance(node, dict):
                _walk_bookmark_node(node, root_name, items)

    q = (query or "").strip().lower()
    f_kw = (folder or "").strip().lower()
    matched = []
    for item in items:
        if q and q not in item["name"].lower() and q not in item["url"].lower():
            continue
        if f_kw and f_kw not in item["folder"].lower():
            continue
        matched.append(item)

    return {"ok": True, "count": len(matched), "results": matched}


def query_history_sqlite(
    history_path: str = "",
    keyword: str = "",
    limit: int = 20,
) -> dict[str, Any]:
    if not history_path or not os.path.isfile(history_path):
        return {"ok": False, "error": f"History SQLite file not found: {history_path}"}
    limit = max(1, min(int(limit or 20), 500))
    kw = (keyword or "").strip()

    with tempfile.TemporaryDirectory(prefix="chrome_hist_") as td:
        copied = os.path.join(td, "History_copy.sqlite")
        try:
            shutil.copy2(history_path, copied)
            conn = sqlite3.connect(copied)
            try:
                cur = conn.cursor()
                if kw:
                    like = f"%{kw}%"
                    cur.execute(
                        "SELECT url, title, visit_count, last_visit_time FROM urls "
                        "WHERE url LIKE ? OR title LIKE ? "
                        "ORDER BY last_visit_time DESC LIMIT ?",
                        (like, like, limit),
                    )
                else:
                    cur.execute(
                        "SELECT url, title, visit_count, last_visit_time FROM urls "
                        "ORDER BY last_visit_time DESC LIMIT ?",
                        (limit,),
                    )
                rows = cur.fetchall()
            finally:
                conn.close()
        except Exception as exc:
            return {"ok": False, "error": f"SQLite query failed: {exc}"}

    entries = [
        {
            "url": r[0] or "",
            "title": r[1] or "",
            "visit_count": int(r[2] or 0),
            "last_visit_time": r[3],
            "last_visit_iso": _webkit_to_iso(r[3]),
        }
        for r in rows
    ]
    return {"ok": True, "count": len(entries), "entries": entries}


def top_visited_domains(
    history_path: str = "",
    entries: list[dict[str, Any]] | None = None,
    top_n: int = 10,
) -> dict[str, Any]:
    if entries is None:
        res = query_history_sqlite(history_path=history_path, limit=500)
        if not res.get("ok"):
            return res
        entries = res["entries"]

    if not isinstance(entries, list):
        return {"ok": False, "error": "entries must be a list"}

    visits_by_domain: dict[str, int] = defaultdict(int)
    urls_by_domain: dict[str, int] = defaultdict(int)
    for e in entries:
        if not isinstance(e, dict) or not e.get("url"):
            continue
        domain = urlparse(str(e["url"])).netloc.lower()
        if not domain:
            continue
        visits_by_domain[domain] += int(e.get("visit_count", 1) or 1)
        urls_by_domain[domain] += 1

    ranked = sorted(
        (
            {"domain": d, "visits": v, "url_count": urls_by_domain[d]}
            for d, v in visits_by_domain.items()
        ),
        key=lambda x: (-x["visits"], x["domain"]),
    )[: max(1, int(top_n or 10))]
    return {"ok": True, "count": len(ranked), "domains": ranked}


def export_links_markdown(
    links: list[dict[str, Any]] | None = None,
    title: str = "Chrome Links",
) -> dict[str, Any]:
    if not isinstance(links, list):
        return {"ok": False, "error": "links must be a list of dicts"}
    lines = [f"# {title.strip() or 'Chrome Links'}", ""]
    valid = 0
    for item in links:
        if not isinstance(item, dict) or not item.get("url"):
            continue
        url = str(item["url"]).strip()
        label = str(item.get("title") or item.get("name") or url).replace("[", "(").replace("]", ")")
        lines.append(f"- [{label}]({url})")
        valid += 1
    return {"ok": True, "count": valid, "markdown": "\n".join(lines) + "\n"}


def execute(action: str = "", **kwargs: Any) -> dict[str, Any]:
    if not action or not isinstance(action, str):
        return {"ok": False, "error": "Missing action"}
    if action == "search_bookmarks_json":
        return search_bookmarks_json(
            bookmarks_path=kwargs.get("bookmarks_path", ""),
            bookmarks_data=kwargs.get("bookmarks_data"),
            query=kwargs.get("query", ""),
            folder=kwargs.get("folder", ""),
        )
    if action == "query_history_sqlite":
        return query_history_sqlite(
            history_path=kwargs.get("history_path", ""),
            keyword=kwargs.get("keyword", ""),
            limit=kwargs.get("limit", 20),
        )
    if action == "top_visited_domains":
        return top_visited_domains(
            history_path=kwargs.get("history_path", ""),
            entries=kwargs.get("entries"),
            top_n=kwargs.get("top_n", 10),
        )
    if action == "export_links_markdown":
        return export_links_markdown(
            links=kwargs.get("links"),
            title=kwargs.get("title", "Chrome Links"),
        )
    return {"ok": False, "error": f"Unknown action: {action}"}
