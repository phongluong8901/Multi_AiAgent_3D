import pytest
from unittest.mock import patch
from skill_pypi_api_client import PyPIApiClient

@pytest.fixture
def client():
    return PyPIApiClient()

@patch("httpx.get")
def test_get_package_info_happy_path(mock_get, client):
    mock_get.return_value.status_code = 200
    mock_get.return_value.json.return_value = {"info": {"name": "example", "version": "1.0.0"}}
    result = client.get_package_info("example")
    assert isinstance(result, dict)
    assert "info" in result

@patch("httpx.get")
def test_get_package_info_http_error(mock_get, client):
    mock_get.return_value.status_code = 404
    with pytest.raises(Exception):
        client.get_package_info("nonexistent")

@patch("httpx.get")
def test_get_package_info_empty_data(mock_get, client):
    mock_get.return_value.status_code = 200
    mock_get.return_value.json.return_value = {}
    with pytest.raises(Exception):
        client.get_package_info("empty")


@patch("httpx.get")
def test_get_package_summary_compact(mock_get, client):
    mock_get.return_value.status_code = 200
    mock_get.return_value.json.return_value = {
        "info": {
            "name": "fastapi",
            "version": "0.115.0",
            "summary": "FastAPI framework",
            "author": "Sebastián Ramírez",
            "license": "MIT",
            "package_url": "https://pypi.org/project/fastapi/",
            "requires_python": ">=3.8",
        },
        "releases": {"0.114.0": [], "0.115.0": []},
    }
    summary = client.get_package_summary("fastapi")
    assert summary["name"] == "fastapi"
    assert summary["release_count"] == 2
    assert summary["recent_releases"] == ["0.115.0", "0.114.0"]