import io
import json
from pathlib import Path
import skill_code_template_library as m


def test_list_search_get_and_scaffold(tmp_path: Path):
    lst = m.execute("list_templates")
    assert lst["ok"] is True
    assert lst["count"] == 7

    sr = m.execute("search_templates", query="weather chart")
    assert sr["ok"] is True
    assert sr["matches"][0]["id"] == "duckui_weather"

    tpl = m.execute("get_template", template_id="duckui_weather", app_name="Weather Pro")
    assert tpl["ok"] is True
    html = tpl["files"]["index.html"]
    assert "Weather Pro" in html
    assert "DuckUI" in html
    assert "DuckAppDB" in html

    scaf = m.execute(
        "scaffold_to_dir",
        template_id="react_vite_ts",
        target_dir=str(tmp_path / "my_react"),
        app_name="StudioUI",
        accent="#22c55e",
        dry_run=False,
    )
    assert scaf["ok"] is True
    assert (tmp_path / "my_react" / "src" / "App.tsx").is_file()
    assert "#22c55e" in (tmp_path / "my_react" / "src" / "tokens.css").read_text(encoding="utf-8")


def test_search_online_templates_mocked(monkeypatch):
    class FakeResp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    fake_payload = {
        "items": [
            {
                "full_name": "duck/starter-dashboard",
                "stargazers_count": 420,
                "language": "TypeScript",
                "description": "Clean dashboard starter",
                "html_url": "https://github.com/duck/starter-dashboard",
            }
        ]
    }
    monkeypatch.setattr(
        m.urllib.request,
        "urlopen",
        lambda req, timeout=6.0: FakeResp(json.dumps(fake_payload).encode("utf-8")),
    )
    res = m.execute("search_online_templates", query="dashboard", language="TypeScript", max_results=3)
    assert res["ok"] is True
    assert res["repos"][0]["name"] == "duck/starter-dashboard"
    assert res["repos"][0]["stars"] == 420
