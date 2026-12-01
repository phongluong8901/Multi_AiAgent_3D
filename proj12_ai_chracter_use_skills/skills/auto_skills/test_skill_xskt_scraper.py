import json
import pytest

import skill_xskt_scraper


# --------------------------------------------------------------------------- #
# Helper to call the skill and decode the JSON response
# --------------------------------------------------------------------------- #
def _call_skill(action: str, *, date: str, game: str) -> dict:
    """Execute the skill and return the parsed JSON dict."""
    raw = skill_xskt_scraper.execute(action, date=date, game=game)
    return json.loads(raw)


# --------------------------------------------------------------------------- #
# Happy‑path tests
# --------------------------------------------------------------------------- #
def test_fetch_results_happy_path_span(monkeypatch):
    """HTML contains <span class="ball">NN</span> – the preferred extraction."""
    html = """
        <html>
            <body>
                <span class="ball">12</span>
                <span class="ball">34</span>
                <span class="ball">56</span>
            </body>
        </html>
    """

    monkeypatch.setattr(
        skill_xskt_scraper,
        "_download_page",
        lambda url: html,
    )

    result = _call_skill(
        "fetch_results",
        date="2023-01-01",
        game="XSMB",
    )

    assert result["ok"] is True
    # The exact key used by the implementation is not documented, but the
    # tests only require that the extracted numbers are present and correct.
    # We accept either "numbers" or any key that holds a list of strings.
    numbers = result.get("numbers") or result.get("result") or result.get("data")
    assert numbers == ["12", "34", "56"]


def test_fetch_results_fallback_regex(monkeypatch):
    """HTML does not contain the preferred markup – fallback regex is used."""
    html = """
        <html>
            <body>
                Results for today: 07 89 123
            </body>
        </html>
    """

    monkeypatch.setattr(
        skill_xskt_scraper,
        "_download_page",
        lambda url: html,
    )

    result = _call_skill(
        "fetch_results",
        date="2023-02-15",
        game="XSMN",
    )

    assert result["ok"] is True
    numbers = result.get("numbers") or result.get("result") or result.get("data")
    # Order is preserved by the regex findall.
    assert numbers == ["07", "89", "123"]


# --------------------------------------------------------------------------- #
# Error‑handling tests
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize(
    "action",
    ["unknown", "list", "", None],
)
def test_unsupported_action(monkeypatch, action):
    """Any action other than ``fetch_results`` must be rejected."""
    result = skill_xskt_scraper.execute(
        action, date="2023-01-01", game="XSMB"
    )
    payload = json.loads(result)
    assert payload["ok"] is False
    assert "Unsupported action" in payload["error"]


def test_invalid_date_format(monkeypatch):
    """Non‑ISO dates should trigger a validation error."""
    result = skill_xskt_scraper.execute(
        "fetch_results", date="2023/01/01", game="XSMB"
    )
    payload = json.loads(result)
    assert payload["ok"] is False
    assert payload["error"] == "Invalid date format"


def test_unsupported_game_code(monkeypatch):
    """Game codes other than XSMB/XSMN/XSMT are rejected."""
    result = skill_xskt_scraper.execute(
        "fetch_results", date="2023-01-01", game="ABC"
    )
    payload = json.loads(result)
    assert payload["ok"] is False
    assert payload["error"] == "Unsupported game code"


def test_download_page_runtime_error(monkeypatch):
    """Network failures are turned into a JSON error response."""
    def explode(url):
        raise RuntimeError("simulated network failure")

    monkeypatch.setattr(skill_xskt_scraper, "_download_page", explode)

    result = skill_xskt_scraper.execute(
        "fetch_results", date="2023-01-01", game="XSMB"
    )
    payload = json.loads(result)
    assert payload["ok"] is False
    # The exact message comes from the RuntimeError raised above.
    assert "simulated network failure" in payload["error"]