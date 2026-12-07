"""Football / Soccer Scoreboard, Standings (ESPN), and Team Metadata (TheSportsDB) Client."""

from __future__ import annotations

from typing import Any, Dict, List, Optional
from urllib.parse import quote_plus

import httpx


LEAGUE_ALIASES: Dict[str, str] = {
    "epl": "eng.1",
    "premier_league": "eng.1",
    "premier league": "eng.1",
    "ngoai_hang_anh": "eng.1",
    "laliga": "esp.1",
    "la_liga": "esp.1",
    "seriea": "ita.1",
    "serie_a": "ita.1",
    "bundesliga": "ger.1",
    "ligue1": "fra.1",
    "ligue_1": "fra.1",
    "ucl": "uefa.champions",
    "champions_league": "uefa.champions",
    "uel": "uefa.europa",
    "vleague": "vnm.1",
    "v_league": "vnm.1",
    "world_cup": "fifa.world",
}


class SportsScheduleClient:
    """Fetch live football scoreboards, standings (ESPN public API), and team info (TheSportsDB)."""

    def __init__(self) -> None:
        self.headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/124.0.0.0 Safari/537.36"
            ),
            "Accept": "application/json",
        }

    def _get_json(self, url: str) -> Dict[str, Any]:
        try:
            with httpx.Client(timeout=15.0, follow_redirects=True) as client:
                resp = client.get(url, headers=self.headers)
        except Exception as exc:
            raise RuntimeError(f"Network error requesting {url}: {exc}") from exc
        if resp.status_code != 200:
            raise RuntimeError(f"HTTP {resp.status_code} from {url}: {resp.text[:200]}")
        data = resp.json()
        if not isinstance(data, dict):
            raise RuntimeError(f"Unexpected JSON root type from {url}")
        return data

    @staticmethod
    def _resolve_league(league: Optional[str]) -> str:
        raw = (league or "eng.1").strip().lower()
        return LEAGUE_ALIASES.get(raw, raw or "eng.1")

    def get_football_scoreboard(
        self, league: str = "eng.1", date: Optional[str] = None
    ) -> Dict[str, Any]:
        """Get football fixtures & live scores from ESPN public soccer API."""
        lg = self._resolve_league(league)
        url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{lg}/scoreboard"
        if date and str(date).strip():
            digits = str(date).strip().replace("-", "")
            if len(digits) == 8 and digits.isdigit():
                url += f"?dates={digits}"
        try:
            data = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "ESPN", "league": lg, "error": str(exc), "matches": []}

        leagues_info = data.get("leagues") or []
        league_name = leagues_info[0].get("name", lg) if leagues_info else lg
        matches: List[Dict[str, Any]] = []
        for ev in data.get("events") or []:
            comp = (ev.get("competitions") or [{}])[0]
            competitors = comp.get("competitors") or []
            home = next((c for c in competitors if c.get("homeAway") == "home"), competitors[0] if competitors else {})
            away = next((c for c in competitors if c.get("homeAway") == "away"), competitors[1] if len(competitors) > 1 else {})
            status_obj = (comp.get("status") or ev.get("status") or {})
            status_type = status_obj.get("type") or {}
            matches.append(
                {
                    "id": ev.get("id"),
                    "name": ev.get("shortName") or ev.get("name") or "",
                    "date": ev.get("date") or "",
                    "status": status_type.get("shortDetail") or status_type.get("description") or "",
                    "state": status_type.get("state") or "",
                    "clock": status_obj.get("displayClock") or "",
                    "home_team": (home.get("team") or {}).get("displayName") or (home.get("team") or {}).get("name") or "",
                    "home_logo": (home.get("team") or {}).get("logo") or "",
                    "home_score": home.get("score") or "0",
                    "away_team": (away.get("team") or {}).get("displayName") or (away.get("team") or {}).get("name") or "",
                    "away_logo": (away.get("team") or {}).get("logo") or "",
                    "away_score": away.get("score") or "0",
                    "venue": (comp.get("venue") or {}).get("fullName") or "",
                }
            )
        return {
            "ok": True,
            "source": "ESPN",
            "league": lg,
            "league_name": league_name,
            "count": len(matches),
            "matches": matches,
        }

    def get_league_standings(self, league: str = "eng.1") -> Dict[str, Any]:
        """Get football league standings table from ESPN public API."""
        lg = self._resolve_league(league)
        url = f"https://site.api.espn.com/apis/v2/sports/soccer/{lg}/standings"
        try:
            data = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "ESPN", "league": lg, "error": str(exc), "standings": []}

        children = data.get("children") or [data]
        first_group = children[0] if children else {}
        entries = (first_group.get("standings") or {}).get("entries") or []

        rows: List[Dict[str, Any]] = []
        for idx, ent in enumerate(entries, start=1):
            team = ent.get("team") or {}
            stats = {
                (s.get("name") or s.get("abbreviation")): s.get("displayValue") or s.get("value")
                for s in (ent.get("stats") or [])
                if s.get("name") or s.get("abbreviation")
            }
            logos = team.get("logos") or []
            rows.append(
                {
                    "rank": stats.get("rank") or idx,
                    "team": team.get("displayName") or team.get("name") or "",
                    "abbr": team.get("abbreviation") or "",
                    "logo": logos[0].get("href", "") if logos else "",
                    "played": stats.get("gamesPlayed") or stats.get("GP") or "0",
                    "wins": stats.get("wins") or stats.get("W") or "0",
                    "draws": stats.get("ties") or stats.get("D") or "0",
                    "losses": stats.get("losses") or stats.get("L") or "0",
                    "goal_diff": stats.get("pointDifferential") or stats.get("GD") or "0",
                    "points": stats.get("points") or stats.get("P") or "0",
                }
            )
        return {
            "ok": True,
            "source": "ESPN",
            "league": lg,
            "league_name": data.get("name") or first_group.get("name") or lg,
            "count": len(rows),
            "standings": rows,
        }

    def search_team(self, team_name: str = "Arsenal") -> Dict[str, Any]:
        """Search football/sports club metadata via TheSportsDB free v1 API."""
        name = (team_name or "").strip()
        if not name:
            return {"ok": False, "error": "Team name cannot be empty.", "teams": []}
        url = f"https://www.thesportsdb.com/api/v1/json/3/searchteams.php?t={quote_plus(name)}"
        try:
            data = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "TheSportsDB", "error": str(exc), "teams": []}

        raw_teams = data.get("teams") or []
        teams = [
            {
                "id": t.get("idTeam"),
                "name": t.get("strTeam") or "",
                "sport": t.get("strSport") or "",
                "league": t.get("strLeague") or "",
                "country": t.get("strCountry") or "",
                "stadium": t.get("strStadium") or "",
                "formed_year": t.get("intFormedYear") or "",
                "badge_url": t.get("strBadge") or t.get("strTeamBadge") or "",
                "description": (t.get("strDescriptionEN") or "")[:300],
            }
            for t in raw_teams[:10]
        ]
        return {
            "ok": True,
            "source": "TheSportsDB",
            "query": name,
            "count": len(teams),
            "teams": teams,
        }
