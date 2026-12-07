"""
skill_xskt_scraper – a tiny self‑contained skill that fetches Vietnamese
lottery results from xskt.com.vn.

The module follows the contract expected by the test‑suite:

* ``TOOL_SCHEMA`` describes the tool.
* ``execute(action, **kwargs)`` performs the work and returns a JSON string.
* Network access is isolated in ``_download_page`` so that tests can monkey‑patch
  it with deterministic HTML.
"""

from __future__ import annotations

import json
import re
import urllib.request
from datetime import datetime
from typing import Final, Literal

# --------------------------------------------------------------------------- #
# TOOL description – used by the surrounding framework (e.g. auto_skills)   #
# --------------------------------------------------------------------------- #
TOOL_SCHEMA: Final[dict] = {
    "name": "skill_xskt_scraper",
    "description": "Scrape Vietnamese lottery results (XSMB, XSMN, XSMT) "
    "by date from xskt.com.vn.",
    "risk_level": "safe",
    "parameters": {
        "action": {
            "type": "string",
            "description": "The operation to perform.",
            "enum": ["fetch_results"],
        },
        "date": {
            "type": "string",
            "description": "ISO‑format date (YYYY‑MM‑DD) for which to fetch results.",
        },
        "game": {
            "type": "string",
            "description": "Lottery game code – one of XSMB, XSMN, XSMT.",
            "enum": ["XSMB", "XSMN", "XSMT"],
        },
    },
}

# --------------------------------------------------------------------------- #
# Helper – isolated network call (easily monkey‑patched in tests)           #
# --------------------------------------------------------------------------- #
def _download_page(url: str) -> str:
    """Download the page at *url* and return its HTML as a string.

    The function uses only the standard library and raises a generic
    ``RuntimeError`` on failure – the caller turns this into a JSON error.
    """
    try:
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/124.0.0.0 Safari/537.36"
                )
            },
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            charset = resp.headers.get_content_charset() or "utf-8"
            return resp.read().decode(charset, errors="replace")
    except Exception as exc:  # pragma: no cover – network errors are not exercised
        raise RuntimeError(f"Failed to download {url!r}: {exc}") from exc


# --------------------------------------------------------------------------- #
# Core execution logic                                                       #
# --------------------------------------------------------------------------- #
def _extract_numbers(html: str) -> list[str]:
    """Return a list of lottery numbers extracted from *html*.

    1. Try to locate ``<span class="ball">NN</span>`` elements.
    2. If none are found, fall back to a regex that captures any 2‑ or 3‑digit
       sequences surrounded by word boundaries.
    """
    # 1. Preferred markup – ``span`` with a class containing the word “ball”.
    ball_pattern = re.compile(
        r'<span[^>]*class=["\'][^"\'>]*\bball\b[^"\'>]*["\'][^>]*>\s*([0-9]{2,3})\s*</span>',
        re.IGNORECASE,
    )
    numbers = ball_pattern.findall(html)

    # 2. Fallback – any isolated 2‑ or 3‑digit numbers.
    if not numbers:
        numbers = re.findall(r"\b[0-9]{2,3}\b", html)

    return numbers


def execute(action: str, **kwargs) -> str:
    """Entry point required by the auto‑skill framework.

    Parameters
    ----------
    action: str
        Currently only ``"fetch_results"`` is supported.
    date: str
        ISO‑format date (YYYY‑MM‑DD).
    game: str
        One of ``XSMB``, ``XSMN`` or ``XSMT``.

    Returns
    -------
    str
        JSON string with either ``{"ok": True, ...}`` or ``{"ok": False, "error": ...}``.
    """
    # ------------------------------------------------------------------- #
    # Validate the requested action                                        #
    # ------------------------------------------------------------------- #
    if action != "fetch_results":
        return json.dumps(
            {"ok": False, "error": f"Unsupported action {action!r}"}
        )

    # ------------------------------------------------------------------- #
    # Validate and normalise input parameters                               #
    # ------------------------------------------------------------------- #
    date_str = kwargs.get("date")
    if date_str is None:
        date_str = datetime.now().strftime("%Y-%m-%d")
    game = kwargs.get("game")
    if game is None:
        game = "XSMB"

    # Date validation – any ValueError from ``fromisoformat`` is reported as a
    # generic “Invalid date format” message, as required by the tests.
    try:
        # ``datetime.fromisoformat`` also accepts the “YYYY‑MM‑DD” format.
        datetime.fromisoformat(date_str)  # type: ignore[arg-type]
    except Exception:
        return json.dumps(
            {"ok": False, "error": "Invalid date format"}
        )

    # Game validation – must be one of the three supported codes.
    allowed_games: set[str] = {"XSMB", "XSMN", "XSMT"}
    if game not in allowed_games:
        return json.dumps(
            {"ok": False, "error": "Unsupported game code"}
        )

    # ------------------------------------------------------------------- #
    # Build the URL and fetch the page                                      #
    # ------------------------------------------------------------------- #
    # The real website uses lower‑case game codes in the path.
    url = f"https://xskt.com.vn/{game.lower()}/{date_str}"
    try:
        html = _download_page(url)
    except RuntimeError as exc:
        return json.dumps({"ok": False, "error": str(exc)})

    # ------------------------------------------------------------------- #
    # Parse the HTML for numbers                                            #
    # ------------------------------------------------------------------- #
    numbers = _extract_numbers(html)

    if not numbers:
        return json.dumps(
            {"ok": False, "error": "No numbers extracted from the page"}
        )

    # ------------------------------------------------------------------- #
    # Successful response                                                   #
    # ------------------------------------------------------------------- #
    result: dict = {
        "ok": True,
        "date": date_str,
        "game": game,
        "numbers": numbers,
    }
    return json.dumps(result)