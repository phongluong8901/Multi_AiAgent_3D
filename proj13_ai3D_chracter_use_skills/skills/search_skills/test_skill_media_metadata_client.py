from skill_media_metadata_client import MediaMetadataClient


def test_search_books_success(monkeypatch):
    c = MediaMetadataClient()
    monkeypatch.setattr(
        c,
        "_get_json",
        lambda url: {
            "numFound": 42,
            "docs": [
                {
                    "key": "/works/OL1W",
                    "title": "AI Engineering",
                    "author_name": ["Chip Huyen"],
                    "first_publish_year": 2025,
                    "edition_count": 3,
                    "cover_i": 12345,
                    "ratings_average": 4.75,
                    "subject": ["AI", "ML"],
                }
            ],
        },
    )
    res = c.search_books("AI", 5)
    assert res["ok"] is True
    assert res["total_found"] == 42
    assert res["items"][0]["title"] == "AI Engineering"
    assert res["items"][0]["cover_url"].endswith("/12345-M.jpg")


def test_search_tv_and_schedule(monkeypatch):
    c = MediaMetadataClient()
    monkeypatch.setattr(
        c,
        "_get_json",
        lambda url: [
            {
                "score": 0.9,
                "show": {
                    "id": 7,
                    "name": "Planet Earth",
                    "type": "Documentary",
                    "language": "English",
                    "genres": ["Nature"],
                    "status": "Ended",
                    "premiered": "2006-03-05",
                    "rating": {"average": 9.1},
                    "network": {"name": "BBC"},
                    "image": {"medium": "https://img/pe.jpg"},
                    "url": "https://tvmaze.com/shows/7",
                },
            }
        ],
    )
    res = c.search_tv_shows("planet", 5)
    assert res["ok"] is True
    assert res["items"][0]["title"] == "Planet Earth"
    assert res["items"][0]["rating"] == 9.1

    monkeypatch.setattr(
        c,
        "_get_json",
        lambda url: [
            {
                "name": "Pilot",
                "season": 1,
                "number": 1,
                "airtime": "20:00",
                "runtime": 60,
                "url": "https://tvmaze.com/ep/1",
                "show": {"name": "Test Show", "genres": ["Drama"], "network": {"name": "CBS"}},
            }
        ],
    )
    sched = c.get_tv_schedule("US", "2026-12-07")
    assert sched["ok"] is True
    assert sched["items"][0]["show_name"] == "Test Show"


def test_search_podcasts_and_empty_error(monkeypatch):
    c = MediaMetadataClient()
    assert c.search_books("")["ok"] is False
    assert c.search_tv_shows("   ")["ok"] is False
    assert c.search_podcasts("")["ok"] is False

    monkeypatch.setattr(
        c,
        "_get_json",
        lambda url: {
            "results": [
                {
                    "collectionName": "Syntax FM",
                    "artistName": "Wes Bos & Scott Tolinski",
                    "primaryGenreName": "Technology",
                    "trackCount": 700,
                    "country": "USA",
                    "artworkUrl100": "https://img/syntax.jpg",
                    "feedUrl": "https://feed.syntax.fm/rss",
                    "collectionViewUrl": "https://podcasts.apple.com/1",
                }
            ]
        },
    )
    pod = c.search_podcasts("web", 5)
    assert pod["ok"] is True
    assert pod["items"][0]["title"] == "Syntax FM"
