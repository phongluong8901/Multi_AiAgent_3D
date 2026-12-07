import pytest
from unittest.mock import patch
from skill_github_api_client import GitHubApiClient

@patch("httpx.get")
def test_search_repositories_happy_path(mock_get):
    mock_get.return_value.status_code = 200
    mock_get.return_value.json.return_value = {"items": [{"name": "repo1"}, {"name": "repo2"}]}
    client = GitHubApiClient()
    result = client.search_repositories("test")
    assert result == {"items": [{"name": "repo1"}, {"name": "repo2"}]}

@patch("httpx.get")
def test_search_repositories_http_error(mock_get):
    mock_get.return_value.status_code = 404
    client = GitHubApiClient()
    with pytest.raises(Exception):
        client.search_repositories("test")

@patch("httpx.get")
def test_search_repositories_empty_data(mock_get):
    mock_get.return_value.status_code = 200
    mock_get.return_value.json.return_value = {"items": []}
    client = GitHubApiClient()
    result = client.search_repositories("test")
    assert result == {"items": []}


@patch("httpx.get")
def test_search_repositories_compact_and_repo_info(mock_get):
    mock_get.return_value.status_code = 200
    mock_get.return_value.json.return_value = {
        "total_count": 1,
        "items": [
            {
                "full_name": "tauri-apps/tauri",
                "name": "tauri",
                "owner": {"login": "tauri-apps", "avatar_url": "https://avatars/t.png"},
                "description": "Desktop framework",
                "html_url": "https://github.com/tauri-apps/tauri",
                "stargazers_count": 90000,
                "forks_count": 2800,
                "open_issues_count": 120,
                "language": "Rust",
                "topics": ["rust", "webview"],
                "updated_at": "2026-12-01T00:00:00Z",
                "license": {"spdx_id": "MIT"},
            }
        ],
    }
    client = GitHubApiClient()
    compact = client.search_repositories_compact("tauri", per_page=5)
    assert compact["total_count"] == 1
    assert compact["items"][0]["stars"] == 90000
    assert compact["items"][0]["license"] == "MIT"

    mock_get.return_value.json.return_value = {
        "full_name": "tauri-apps/tauri",
        "description": "Desktop framework",
        "html_url": "https://github.com/tauri-apps/tauri",
        "owner": {"login": "tauri-apps"},
        "stargazers_count": 90000,
        "forks_count": 2800,
        "subscribers_count": 1100,
        "open_issues_count": 120,
        "language": "Rust",
        "default_branch": "dev",
        "license": {"spdx_id": "MIT"},
    }
    info = client.get_repository_info("tauri-apps/tauri")
    assert info["default_branch"] == "dev"
    assert info["watchers"] == 1100