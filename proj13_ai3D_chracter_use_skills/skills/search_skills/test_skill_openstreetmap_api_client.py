import pytest
from unittest.mock import patch
from skill_openstreetmap_api_client import OpenStreetMapApiClient

def test_get_coordinates_happy_path():
    mock_response = [{
        "lat": "37.7749",
        "lon": "-122.4194"
    }]
    with patch("httpx.get") as mock_get:
        mock_instance = mock_get.return_value
        mock_instance.status_code = 200
        mock_instance.json.return_value = mock_response
        client = OpenStreetMapApiClient()
        result = client.get_coordinates("San Francisco")
        expected = {
            "latitude": 37.7749,
            "longitude": -122.4194
        }
        assert result == expected

def test_get_coordinates_http_error():
    with patch("httpx.get") as mock_get:
        mock_instance = mock_get.return_value
        mock_instance.status_code = 404
        client = OpenStreetMapApiClient()
        with pytest.raises(RuntimeError, match="HTTP error 404"):
            client.get_coordinates("Invalid Location")

def test_get_coordinates_empty_data():
    mock_response = []
    with patch("httpx.get") as mock_get:
        mock_instance = mock_get.return_value
        mock_instance.status_code = 200
        mock_instance.json.return_value = mock_response
        client = OpenStreetMapApiClient()
        with pytest.raises(RuntimeError, match="No data found"):
            client.get_coordinates("Empty Location")


def test_search_places_returns_metadata():
    mock_response = [
        {
            "lat": "21.0285",
            "lon": "105.8542",
            "name": "Hanoi",
            "display_name": "Hanoi, Vietnam",
            "type": "administrative",
            "class": "boundary",
            "importance": 0.9,
        }
    ]
    with patch("httpx.get") as mock_get:
        mock_get.return_value.status_code = 200
        mock_get.return_value.json.return_value = mock_response
        client = OpenStreetMapApiClient()
        rows = client.search_places("Hanoi", limit=3)
        assert len(rows) == 1
        assert rows[0]["latitude"] == 21.0285
        assert "openstreetmap.org" in rows[0]["osm_url"]