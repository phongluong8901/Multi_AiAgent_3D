import time
from typing import Any, Dict, List, Optional, Union

TOOL_SCHEMA = {
    "name": "skill_http_api_tester",
    "risk_level": "safe",
    "description": "Send HTTP GET/POST/PUT/PATCH/DELETE/HEAD requests (httpx) to test local or remote endpoints, measuring latency, headers, and JSON/text response preview.",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["request", "health_check"]
            },
            "url": {
                "type": "string"
            },
            "urls": {
                "type": "array",
                "items": {
                    "type": "string"
                }
            },
            "method": {
                "type": "string",
                "enum": ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"],
                "default": "GET"
            },
            "headers": {
                "type": "object",
                "additionalProperties": {
                    "type": "string"
                },
                "default": {}
            },
            "body": {
                "type": ["object", "string"],
                "default": {}
            },
            "timeout": {
                "type": "integer",
                "default": 10
            }
        },
        "required": ["action"],
        "oneOf": [
            {"required": ["url"]},
            {"required": ["urls"]}
        ]
    }
}


def execute(action: str = "request", **kwargs) -> Dict[str, Any]:
    if action == "request":
        return _safe_call(_request, kwargs)
    elif action == "health_check":
        return _safe_call(_health_check, kwargs)
    else:
        return {"ok": False, "error": f"Unknown action: {action}"}


def _request(
    url: str,
    method: str = "GET",
    headers: Optional[Dict[str, str]] = None,
    body: Optional[Union[Dict[str, Any], str]] = None,
    timeout: int = 10,
) -> Dict[str, Any]:
    try:
        import httpx
    except ImportError:
        return {"ok": False, "error": "Missing package httpx"}

    headers = headers or {}
    method_up = (method or "GET").strip().upper()
    if method_up not in {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"}:
        return {"ok": False, "error": f"Unsupported method: {method}"}

    try:
        start_time = time.time()
        if method_up in {"GET", "HEAD"}:
            response = httpx.request(method_up, url, headers=headers, timeout=timeout)
        elif isinstance(body, str):
            response = httpx.request(method_up, url, headers=headers, content=body, timeout=timeout)
        else:
            payload = body if body is not None else {}
            response = httpx.request(method_up, url, headers=headers, json=payload, timeout=timeout)

        latency = time.time() - start_time
        response_data: Dict[str, Any] = {
            "ok": True,
            "status_code": response.status_code,
            "headers": dict(response.headers),
            "latency": latency,
            "latency_ms": round(latency * 1000, 1),
        }

        try:
            response_data["json"] = response.json()
        except ValueError:
            raw_text = response.text or ""
            response_data["text"] = raw_text[:65536]

        return response_data

    except Exception as e:
        return {"ok": False, "error": str(e)}


def _health_check(urls: List[str], timeout: int = 10) -> Dict[str, Any]:
    results = {}
    for url in urls:
        results[url] = _request(url, method="HEAD", timeout=timeout)
    return {"ok": True, "results": results}


def _safe_call(fn, kw):
    import inspect as _insp
    sig = _insp.signature(fn)
    if any(p.kind == _insp.Parameter.VAR_KEYWORD for p in sig.parameters.values()):
        return fn(**kw)
    valid = {k: v for k, v in kw.items() if k in sig.parameters}
    return fn(**valid)
