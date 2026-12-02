import json
import sqlite3
import skill_chrome_bookmarks_history_query as mod


def test_tool_schema_contract():
    sc = mod.TOOL_SCHEMA
    assert sc["name"] == "skill_chrome_bookmarks_history_query"
    assert sc["parameters"]["type"] == "object"
    assert "action" in sc["parameters"]["required"]
    enum = sc["parameters"]["properties"]["action"]["enum"]
    for act in ("search_bookmarks_json", "query_history_sqlite", "top_visited_domains", "export_links_markdown"):
        assert act in enum


def test_unknown_action():
    res = mod.execute(action="unknown_action")
    assert res["ok"] is False


def test_search_bookmarks_json(tmp_path):
    bm = {
        "roots": {
            "bookmark_bar": {
                "type": "folder",
                "name": "Bookmarks Bar",
                "children": [
                    {"type": "url", "name": "Rust Docs", "url": "https://doc.rust-lang.org/"},
                    {
                        "type": "folder",
                        "name": "AI",
                        "children": [{"type": "url", "name": "FastAPI", "url": "https://fastapi.tiangolo.com/"}],
                    },
                ],
            }
        }
    }
    p = tmp_path / "Bookmarks"
    p.write_text(json.dumps(bm), encoding="utf-8")
    res = mod.execute(action="search_bookmarks_json", bookmarks_path=str(p), query="rust")
    assert res["ok"] is True
    assert res["count"] == 1
    assert "rust-lang.org" in res["results"][0]["url"]

    res_folder = mod.execute(action="search_bookmarks_json", bookmarks_data=bm, folder="AI")
    assert res_folder["ok"] is True
    assert res_folder["count"] == 1


def test_query_history_sqlite_and_top_domains(tmp_path):
    db = tmp_path / "History"
    conn = sqlite3.connect(db)
    conn.execute("CREATE TABLE urls (id INTEGER, url TEXT, title TEXT, visit_count INTEGER, last_visit_time INTEGER)")
    conn.executemany(
        "INSERT INTO urls VALUES (?, ?, ?, ?, ?)",
        [
            (1, "https://github.com/org/repo", "GitHub Repo", 12, 13370000000000000),
            (2, "https://github.com/explore", "Explore", 5, 13370000000000010),
            (3, "https://docs.python.org/3/", "Python Docs", 8, 13370000000000020),
        ],
    )
    conn.commit()
    conn.close()

    q = mod.execute(action="query_history_sqlite", history_path=str(db), keyword="github")
    assert q["ok"] is True
    assert q["count"] == 2

    top = mod.execute(action="top_visited_domains", history_path=str(db), top_n=2)
    assert top["ok"] is True
    assert top["domains"][0]["domain"] == "github.com"
    assert top["domains"][0]["visits"] == 17


def test_export_links_markdown():
    res = mod.execute(
        action="export_links_markdown",
        title="Dev Links",
        links=[{"title": "Python", "url": "https://python.org"}],
    )
    assert res["ok"] is True
    assert res["count"] == 1
    assert "- [Python](https://python.org)" in res["markdown"]
