import re
import uuid
from collections import defaultdict
from typing import Any, Dict, List, Union
from urllib.parse import urlparse

TOOL_SCHEMA = {
    "name": "skill_web_api_endpoint_extractor",
    "description": "Extract hidden XHR/Fetch JSON API endpoints from network logs/HAR entries on SPA sites, normalize numeric/UUID path IDs into route patterns (/users/{id}), infer lightweight JSON response schema, and generate a clean Python httpx client snippet.",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "extract_xhr_endpoints",
                    "infer_json_schema",
                    "group_endpoints_by_pattern",
                    "build_httpx_snippet",
                ],
            },
            "har_data": {"type": "object"},
            "json_data": {"type": "object"},
            "endpoints": {"type": "array", "items": {"type": "object"}},
            "endpoint": {"type": "object"},
        },
        "required": ["action"],
    },
}

def execute(action: str = '', **kwargs) -> dict:
    if action == "extract_xhr_endpoints":
        return extract_xhr_endpoints(kwargs.get("har_data", {}))
    elif action == "infer_json_schema":
        return infer_json_schema(kwargs.get("json_data", {}))
    elif action == "group_endpoints_by_pattern":
        return group_endpoints_by_pattern(kwargs.get("endpoints", []))
    elif action == "build_httpx_snippet":
        return build_httpx_snippet(kwargs.get("endpoint", {}))
    else:
        return {'ok': False, 'error': f'Unknown action: {action}'}

def extract_xhr_endpoints(har_data: Dict) -> dict:
    endpoints = []
    for entry in har_data.get("log", {}).get("entries", []):
        request = entry.get("request", {})
        response = entry.get("response", {})
        if request.get("method") in ["GET", "POST", "PUT", "DELETE"] and response.get("status") in [200, 201]:
            url = request.get("url", "")
            mime_type = response.get("content", {}).get("mimeType", "")
            if "application/json" in mime_type:
                normalized_path = normalize_path(url)
                endpoints.append({
                    "method": request.get("method"),
                    "normalized_path": normalized_path,
                    "url": url
                })
    return {'ok': True, 'endpoints': endpoints}

def normalize_path(url: str) -> str:
    parsed = urlparse(url)
    path = parsed.path
    if not path:
        return "/"
    parts = path.split("/")
    for i, part in enumerate(parts):
        if part.isdigit() or is_uuid(part):
            parts[i] = "{id}"
    normalized = "/".join(parts)
    if not normalized.startswith("/"):
        normalized = "/" + normalized
    return normalized

def is_uuid(s: str) -> bool:
    try:
        uuid.UUID(s)
        return True
    except ValueError:
        return False

def infer_json_schema(json_data: Dict) -> dict:
    schema = {"type": "object", "properties": {}}
    for key, value in json_data.items():
        schema["properties"][key] = infer_type(value)
    return {'ok': True, 'schema': schema}

def infer_type(value: Any) -> Union[str, Dict[str, Any]]:
    if isinstance(value, bool):
        return "boolean"
    elif isinstance(value, int):
        return "integer"
    elif isinstance(value, float):
        return "number"
    elif isinstance(value, str):
        return "string"
    elif isinstance(value, list):
        return "array"
    elif isinstance(value, dict):
        sub_schema = {"type": "object", "properties": {}}
        for k, v in value.items():
            sub_schema["properties"][k] = infer_type(v)
        return sub_schema
    else:
        return "unknown"

def group_endpoints_by_pattern(endpoints: List[Dict]) -> dict:
    groups = defaultdict(list)
    for endpoint in endpoints:
        pattern = endpoint.get("normalized_path", "")
        groups[pattern].append(endpoint)
    return {'ok': True, 'groups': dict(groups)}

def build_httpx_snippet(endpoint: Dict) -> dict:
    method = endpoint.get("method", "GET").lower()
    url = endpoint.get("url", "")
    headers = endpoint.get("headers", {})
    json_body = endpoint.get("json_body", {})
    snippet = f"import httpx\n\nwith httpx.Client() as client:\n"
    snippet += f"    response = client.{method}('{url}', headers={headers}, json={json_body})\n"
    snippet += f"    print(response.status_code)\n    print(response.json())\n"
    return {'ok': True, 'snippet': snippet}
