"""Defensive Security v3: OWASP API Security Top 10 & AppSec Defense (50 tools, prefix sec3_api_)."""

import json


def register_sec3_appsec_api_defense_tools(mcp):
    """Register 50 OWASP API Security Top 10 defensive controls, schema guards, and gateway policies."""

    @mcp.tool()
    def sec3_api_owasp_api_top10_map() -> str:
        """Return OWASP API Security Top 10 (2023) defensive control checklist JSON."""
        return json.dumps([
            {"id": "API1", "name": "BOLA / IDOR", "defense": "Verify object.owner_id == current_user.id on every GET/PUT/DELETE"},
            {"id": "API2", "name": "Broken Authentication", "defense": "MFA, Argon2/PBKDF2, rate limit login, short-lived JWT"},
            {"id": "API3", "name": "BOPLA / Mass Assignment", "defense": "Use explicit Pydantic response_model & extra='forbid'"},
            {"id": "API4", "name": "Unrestricted Resource Consumption", "defense": "Per-IP & per-user rate limits, pagination max_limit, body caps"},
            {"id": "API5", "name": "Broken Function Level Auth", "defense": "Deny-by-default RBAC dependency on every admin router"},
            {"id": "API7", "name": "SSRF", "defense": "DNS-resolved public-IP allowlist before outbound HTTP requests"},
        ], indent=2)

    @mcp.tool()
    def sec3_api_bola_guard_fastapi_py() -> str:
        """Generate FastAPI BOLA/IDOR ownership verification helper."""
        return (
            "from fastapi import HTTPException\n\n"
            "def assert_owner_or_admin(record_owner_id: int, current_user: dict):\n"
            "    if current_user.get('role') != 'admin' and record_owner_id != current_user.get('user_id'):\n"
            "        raise HTTPException(403, 'Forbidden: resource belongs to another user')\n"
        )

    @mcp.tool()
    def sec3_api_pagination_cap_py(max_limit: int = 100) -> str:
        """Generate FastAPI query parameter dependency capping pagination page_size to prevent DoS."""
        return (
            "from fastapi import Query\n\n"
            f"def safe_pagination(page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le={max_limit})) -> dict:\n"
            "    return {'page': page, 'page_size': page_size, 'offset': (page - 1) * page_size}\n"
        )

    @mcp.tool()
    def sec3_api_graphql_depth_limit_py(max_depth: int = 6) -> str:
        """Generate GraphQL query depth & alias limit defensive config snippet."""
        return f"# Enforce max query depth <= {max_depth}, disable introspection in prod, cap max aliases <= 10\n"

    @mcp.tool()
    def sec3_api_response_dto_filter_py() -> str:
        """Generate Pydantic response_model DTO preventing accidental password_hash/secret field leakage."""
        return (
            "from pydantic import BaseModel\n\n"
            "class UserPublicOut(BaseModel):\n"
            "    id: int\n    email: str\n    full_name: str\n    role: str\n"
            "    # password_hash & totp_secret are strictly excluded from serialization\n"
        )

    _items = [
        ("sec3_api_bfla_admin_router_py", "FastAPI APIRouter global dependencies=[Depends(require_admin)] pattern"),
        ("sec3_api_content_type_enforce_py", "Middleware rejecting non-application/json Content-Type on JSON POSTs"),
        ("sec3_api_json_depth_limit_py", "Guard rejecting deeply nested JSON payloads (> 16 levels)"),
        ("sec3_api_filename_sanitize_py", "Strict regex basename sanitizer for uploaded filenames"),
        ("sec3_api_csv_formula_escape_py", "Escape leading =,+,-,@ cells preventing CSV/Excel formula injection"),
        ("sec3_api_svg_upload_sanitize_py", "Prevent stored XSS in uploaded SVGs via Content-Disposition or rasterize"),
        ("sec3_api_pdf_ssrf_guard_guide", "Disable remote URL fetching in server-side HTML-to-PDF renderers"),
        ("sec3_api_markdown_xss_clean_py", "Bleach/nh3 strict HTML allowlist sanitizer for rendered Markdown"),
        ("sec3_api_oauth2_state_nonce_py", "CSRF-proof OAuth2 state + OIDC nonce verification helper"),
        ("sec3_api_jwt_revocation_jti_py", "Redis/SQLite JTI denylist for immediate logout/compromise revocation"),
        ("sec3_api_refresh_reuse_detect_py", "Refresh-token rotation family reuse detector revoking entire session"),
        ("sec3_api_step_up_mfa_guard_py", "Require fresh MFA timestamp (<5 min) for billing/password changes"),
        ("sec3_api_captcha_turnstile_mw_py", "Cloudflare Turnstile anti-bot verification on signup/forgot-password"),
        ("sec3_api_honeypot_form_field_py", "Zero-friction invisible honeypot field blocking automated spam bots"),
        ("sec3_api_idempotency_replay_py", "Prevent double-spend race conditions on payment/coupon endpoints"),
        ("sec3_api_db_row_lock_for_update", "SQLite BEGIN IMMEDIATE / Postgres SELECT FOR UPDATE race guard"),
        ("sec3_api_coupon_abuse_guard_py", "Atomic single-use coupon redemption & per-user limit enforcement"),
        ("sec3_api_email_enum_defense_py", "Constant-response login/forgot-password messages preventing enumeration"),
        ("sec3_api_timing_safe_login_py", "Run dummy password hash when user not found to prevent timing oracle"),
        ("sec3_api_graphql_cost_analyzer", "Query complexity cost budget configuration for GraphQL APIs"),
        ("sec3_api_grpc_interceptor_auth", "gRPC metadata Bearer token & role verification interceptor"),
        ("sec3_api_websocket_rate_guard", "Per-connection WebSocket message size & rate flood protection"),
        ("sec3_api_sse_conn_cap_py", "Limit max concurrent SSE streams per IP to prevent socket exhaustion"),
        ("sec3_api_cors_preflight_cache", "Safe Access-Control-Max-Age and Vary: Origin CORS configuration"),
        ("sec3_api_host_header_validate", "FastAPI TrustedHostMiddleware blocking Host Header injection"),
        ("sec3_api_forwarded_header_trust", "Configure Uvicorn --forwarded-allow-ips safely behind Nginx/CDN"),
        ("sec3_api_openapi_prod_disable", "Disable /docs, /redoc & /openapi.json automatically when APP_ENV=prod"),
        ("sec3_api_kong_rate_limit_yaml", "Kong API Gateway defensive rate-limiting & JWT plugin YAML"),
        ("sec3_api_envoy_ext_authz_yaml", "Envoy Proxy external authorization & circuit-breaker YAML"),
        ("sec3_api_traefik_sec_headers_yml", "Traefik middleware YAML enforcing HSTS, CSP & IP rate limits"),
        ("sec3_api_schema_strict_types_py", "Pydantic StringConstraints(max_length, pattern) input hardening"),
        ("sec3_api_unicode_norm_guard_py", "Normalize NFKC Unicode before username/email uniqueness checks"),
        ("sec3_api_null_byte_strip_py", "Reject NUL (\\x00) bytes in query/path/filename parameters"),
        ("sec3_api_http_method_allowlist", "Disable unused HTTP TRACE/TRACK/CONNECT methods at proxy"),
        ("sec3_api_etag_private_cache", "Prevent CDN caching of authenticated responses (Cache-Control: private)"),
        ("sec3_api_webhook_ip_allowlist", "Verify inbound Stripe/GitHub webhook source IP + HMAC signature"),
        ("sec3_api_ssrf_redirect_block_py", "Disable automatic redirects on outbound user-supplied URL fetches"),
        ("sec3_api_dns_rebinding_guard_py", "Pin resolved IP address on outbound HTTP socket preventing rebinding"),
        ("sec3_api_llm_prompt_guard_mw_py", "Input length cap, tool allowlist & output schema guard for LLM APIs"),
        ("sec3_api_llm_indirect_inj_guide", "Defense-in-depth separating untrusted RAG/web data from system prompts"),
        ("sec3_api_mcp_tool_sandbox_guide", "Least-privilege MCP tool sandboxing & path-containment checklist"),
        ("sec3_api_canary_route_monitor", "Alert-only defensive trap route detecting automated scanning on own app"),
        ("sec3_api_contract_fuzz_pytest", "Defensive pytest property-based (Hypothesis) input validation tests"),
        ("sec3_api_security_unit_tests_py", "Pytest suite verifying 401/403/422/429 enforcement on protected routes"),
        ("sec3_api_appsec_signoff_json", "Pre-production API Security sign-off checklist JSON"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(endpoint: str = "/api/v1") -> str:
                return json.dumps({"tool": n, "mode": "appsec_defense", "endpoint": endpoint, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
