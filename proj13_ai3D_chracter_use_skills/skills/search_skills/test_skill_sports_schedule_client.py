from skill_sports_schedule_client import SportsScheduleClient


def test_get_football_scoreboard_and_aliases(monkeypatch):
    c = SportsScheduleClient()

    def fake_json(url: str):
        assert "/soccer/eng.1/scoreboard" in url
        assert "dates=20261207" in url
        return {
            "leagues": [{"name": "English Premier League"}],
            "events": [
                {
                    "id": "101",
                    "shortName": "ARS v CHE",
                    "date": "2026-12-07T15:00Z",
                    "competitions": [
                        {
                            "venue": {"fullName": "Emirates Stadium"},
                            "status": {
                                "displayClock": "90'",
                                "type": {"shortDetail": "FT", "state": "post"},
                            },
                            "competitors": [
                                {"homeAway": "home", "score": "2", "team": {"displayName": "Arsenal", "logo": "https://a.png"}},
                                {"homeAway": "away", "score": "1", "team": {"displayName": "Chelsea", "logo": "https://c.png"}},
                            ],
                        }
                    ],
                }
            ],
        }

    monkeypatch.setattr(c, "_get_json", fake_json)
    res = c.get_football_scoreboard("epl", "2026-12-07")
    assert res["ok"] is True
    assert res["league"] == "eng.1"
    assert res["matches"][0]["home_team"] == "Arsenal"
    assert res["matches"][0]["home_score"] == "2"


def test_get_league_standings_success(monkeypatch):
    c = SportsScheduleClient()
    monkeypatch.setattr(
        c,
        "_get_json",
        lambda url: {
            "name": "Premier League",
            "children": [
                {
                    "standings": {
                        "entries": [
                            {
                                "team": {"displayName": "Arsenal", "abbreviation": "ARS", "logos": [{"href": "https://a.png"}]},
                                "stats": [
                                    {"name": "rank", "displayValue": "1"},
                                    {"name": "gamesPlayed", "displayValue": "15"},
                                    {"name": "wins", "displayValue": "11"},
                                    {"name": "ties", "displayValue": "3"},
                                    {"name": "losses", "displayValue": "1"},
                                    {"name": "pointDifferential", "displayValue": "+22"},
                                    {"name": "points", "displayValue": "36"},
                                ],
                            }
                        ]
                    }
                }
            ],
        },
    )
    st = c.get_league_standings("premier_league")
    assert st["ok"] is True
    assert st["standings"][0]["team"] == "Arsenal"
    assert st["standings"][0]["points"] == "36"


def test_search_team_and_errors(monkeypatch):
    c = SportsScheduleClient()
    assert c.search_team("")["ok"] is False

    monkeypatch.setattr(
        c,
        "_get_json",
        lambda url: {
            "teams": [
                {
                    "idTeam": "133604",
                    "strTeam": "Arsenal",
                    "strSport": "Soccer",
                    "strLeague": "English Premier League",
                    "strCountry": "England",
                    "strStadium": "Emirates Stadium",
                    "intFormedYear": "1886",
                    "strBadge": "https://badge.png",
                }
            ]
        },
    )
    t = c.search_team("Arsenal")
    assert t["ok"] is True
    assert t["teams"][0]["stadium"] == "Emirates Stadium"

    monkeypatch.setattr(c, "_get_json", lambda url: (_ for _ in ()).throw(RuntimeError("HTTP 503")))
    err = c.get_football_scoreboard("eng.1")
    assert err["ok"] is False and "503" in err["error"]
