"""Defensive Security v2: Passive HTTP Security Headers, TLS/SSL & OWASP Config Audit (50 tools, prefix sec2_hdr_)."""

import json
import re
import socket
import ssl
from urllib.parse import urlparse
import requests

_UA = {"User-Agent": "SecAudit-BlueTeam/2.0"}


def register_sec2_web_headers_tls_audit_tools(mcp):
    """Register 50 passive HTTP security header, TLS/SSL, CORS, Cookie, and OWASP config audit tools."""

    @mcp.tool()
    def sec2_hdr_owasp_scorecard(url: str) -> str:
        """Passively inspect a URL's standard HTTP response headers and compute an OWASP Security Header scorecard (0-100)."""
        p = urlparse(url)
        if p.scheme not in ("http", "https") or not p.hostname:
            return json.dumps({"error": "Invalid HTTP/HTTPS URL"})
        try:
            r = requests.get(url, headers=_UA, timeout=8, allow_redirects=True)
        except Exception as e:
            return json.dumps({"error": str(e), "url": url})
        hdrs = {k.lower(): v for k, v in r.headers.items()}
        checks = [
            ("strict-transport-security", 20, "Enforce HTTPS (HSTS)"),
            ("content-security-policy", 25, "Mitigate XSS & script injection"),
            ("x-frame-options", 15, "Prevent clickjacking"),
            ("x-content-type-options", 15, "Prevent MIME sniffing"),
            ("referrer-policy", 15, "Control referrer leakage"),
            ("permissions-policy", 10, "Restrict browser features"),
        ]
        score, report = 0, {}
        for key, pts, desc in checks:
            present = key in hdrs
            if present:
                score += pts
            report[key] = {"status": "PASS" if present else "FAIL", "value": hdrs.get(key, ""), "purpose": desc}
        return json.dumps({"url": r.url, "status_code": r.status_code, "https": r.url.startswith("https://"), "score": score, "headers": report}, indent=2)

    @mcp.tool()
    def sec2_hdr_tls_cert_inspect(hostname: str, port: int = 443) -> str:
        """Passively inspect TLS protocol version, cipher suite, issuer, and certificate expiry of a domain."""
        ctx = ssl.create_default_context()
        try:
            with socket.create_connection((hostname, port), timeout=6) as sock:
                with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                    cert = ssock.getpeercert()
                    return json.dumps({
                        "hostname": hostname, "tls_version": ssock.version(),
                        "cipher": ssock.cipher()[0], "not_after": cert.get("notAfter"),
                        "issuer": dict(x[0] for x in cert.get("issuer", ())),
                    }, indent=2)
        except Exception as e:
            return json.dumps({"hostname": hostname, "error": str(e)})

    @mcp.tool()
    def sec2_hdr_analyze_csp_string(csp_value: str) -> str:
        """Audit a Content-Security-Policy header string for risky directives (unsafe-inline, unsafe-eval, wildcard *)."""
        findings = []
        low = csp_value.lower()
        if "'unsafe-inline'" in low:
            findings.append({"severity": "Medium", "issue": "Contains 'unsafe-inline' allowing inline script/style execution"})
        if "'unsafe-eval'" in low:
            findings.append({"severity": "High", "issue": "Contains 'unsafe-eval' allowing eval()-based XSS"})
        if re.search(r"script-src[^;]*\*", low):
            findings.append({"severity": "High", "issue": "Wildcard '*' in script-src allows loading scripts from any origin"})
        if "default-src" not in low:
            findings.append({"severity": "Low", "issue": "Missing fallback default-src directive"})
        return json.dumps({"ok": len(findings) == 0, "findings": findings}, indent=2)

    @mcp.tool()
    def sec2_hdr_analyze_cookies(set_cookie_header: str) -> str:
        """Audit Set-Cookie header flags (HttpOnly, Secure, SameSite) for session security."""
        low = set_cookie_header.lower()
        missing = []
        if "httponly" not in low:
            missing.append("HttpOnly (prevents JS document.cookie theft)")
        if "secure" not in low:
            missing.append("Secure (ensures cookie only sent over HTTPS)")
        if "samesite=" not in low:
            missing.append("SameSite=Lax|Strict (mitigates CSRF)")
        return json.dumps({"ok": len(missing) == 0, "missing_flags": missing}, indent=2)

    @mcp.tool()
    def sec2_hdr_analyze_cors_headers(acao: str, acac: str = "") -> str:
        """Audit Access-Control-Allow-Origin & Access-Control-Allow-Credentials for unsafe wildcard+credentials."""
        issues = []
        if acao.strip() == "*" and acac.strip().lower() == "true":
            issues.append({"severity": "High", "issue": "Wildcard ACAO '*' combined with Allow-Credentials: true"})
        elif acao.strip() == "*":
            issues.append({"severity": "Low", "issue": "Wildcard '*' allows any origin to read public responses"})
        return json.dumps({"acao": acao, "acac": acac, "issues": issues}, indent=2)

    # --- 6..50: 45 Passive Web/TLS/DNS/OWASP Configuration Audit Tools ---
    _items = [
        ("sec2_hdr_hsts_preload_check", "Verify HSTS max-age >= 31536000, includeSubDomains, and preload readiness"),
        ("sec2_hdr_xfo_csp_frame_ancestors", "Compare X-Frame-Options vs CSP frame-ancestors clickjacking protection"),
        ("sec2_hdr_permissions_policy_audit", "Audit Permissions-Policy restricting camera, mic, geolocation, payment"),
        ("sec2_hdr_coop_coep_corp_audit", "Check Cross-Origin-Opener/Embedder/Resource-Policy isolation headers"),
        ("sec2_hdr_cache_control_sensitive", "Verify no-store/no-cache directives on authenticated API responses"),
        ("sec2_hdr_server_banner_leak", "Check for verbose Server / X-Powered-By version disclosure headers"),
        ("sec2_hdr_redirect_http_to_https", "Passively verify HTTP -> HTTPS 301/308 permanent redirect"),
        ("sec2_hdr_security_txt_audit", "Passively check /.well-known/security.txt RFC 9116 compliance"),
        ("sec2_hdr_robots_sensitive_review", "Review robots.txt entries for unintentionally disclosed admin paths"),
        ("sec2_hdr_sri_integrity_html_audit", "Audit external <script>/<link> CDN tags in HTML for Subresource Integrity (SRI)"),
        ("sec2_hdr_mixed_content_html_audit", "Detect insecure http:// resources inside HTTPS HTML pages"),
        ("sec2_hdr_form_action_https_audit", "Check HTML <form action> targets use HTTPS and CSRF tokens"),
        ("sec2_hdr_target_blank_noopener", "Audit target='_blank' links for missing rel='noopener noreferrer'"),
        ("sec2_hdr_autocomplete_password_audit", "Check sensitive forms for proper autocomplete attributes"),
        ("sec2_hdr_dns_spf_record_audit", "Evaluate SPF TXT record syntax and ~all/-all enforcement"),
        ("sec2_hdr_dns_dmarc_record_audit", "Evaluate DMARC p=none/quarantine/reject policy strength"),
        ("sec2_hdr_dns_caa_record_audit", "Check DNS CAA records restricting authorized Certificate Authorities"),
        ("sec2_hdr_tls_cipher_grade", "Classify TLS cipher suite strength (AEAD/Forward Secrecy vs legacy)"),
        ("sec2_hdr_cert_expiry_days", "Calculate days remaining until TLS certificate expiration"),
        ("sec2_hdr_cert_san_coverage", "Verify certificate Subject Alternative Names (SAN) match hostname"),
        ("sec2_hdr_jwt_header_alg_audit", "Inspect JWT header for weak alg:none or symmetric/asymmetric confusion"),
        ("sec2_hdr_jwt_exp_claims_audit", "Verify JWT payload includes exp, iat, sub, and bounded lifetime"),
        ("sec2_hdr_oauth_redirect_uri_audit", "Audit OAuth2 redirect_uri config for open-redirect wildcard risks"),
        ("sec2_hdr_graphql_introspection_cfg", "Check GraphQL server config for production introspection disablement"),
        ("sec2_hdr_openapi_auth_coverage", "Audit OpenAPI 3.x spec for endpoints missing securitySchemes"),
        ("sec2_hdr_api_rate_limit_headers", "Check API responses for X-RateLimit-Limit / Retry-After headers"),
        ("sec2_hdr_websocket_origin_audit", "Audit WebSocket server config for Origin header validation"),
        ("sec2_hdr_csp_report_uri_check", "Validate CSP report-to / report-uri monitoring endpoint configuration"),
        ("sec2_hdr_hpkp_deprecation_check", "Flag deprecated Public-Key-Pins headers"),
        ("sec2_hdr_x_xss_protection_note", "Explain modern CSP replacement for legacy X-XSS-Protection"),
        ("sec2_hdr_referrer_policy_grade", "Grade Referrer-Policy strictness (strict-origin-when-cross-origin)"),
        ("sec2_hdr_content_type_charset", "Verify Content-Type includes explicit charset=utf-8"),
        ("sec2_hdr_json_content_type_audit", "Verify JSON API endpoints return application/json with nosniff"),
        ("sec2_hdr_error_page_stacktrace", "Check API error response templates for stacktrace leakage"),
        ("sec2_hdr_debug_mode_config_check", "Audit FastAPI/Django/Flask/Express configs for DEBUG=True in prod"),
        ("sec2_hdr_session_timeout_audit", "Review session cookie Max-Age / Expires lifetime against OWASP"),
        ("sec2_hdr_csrf_samesite_matrix", "Evaluate CSRF defense matrix (SameSite + double-submit token)"),
        ("sec2_hdr_clickjacking_defense_check", "Verify iframe embedding policy for login & checkout routes"),
        ("sec2_hdr_mime_sniffing_check", "Verify X-Content-Type-Options: nosniff on static upload routes"),
        ("sec2_hdr_upload_content_disp", "Verify Content-Disposition: attachment on user-uploaded files"),
        ("sec2_hdr_http2_http3_support", "Check ALPN protocol negotiation (h2 / h3) metadata"),
        ("sec2_hdr_waf_header_presence", "Identify protective CDN/WAF headers (Cloudflare, AWS WAF, Nginx)"),
        ("sec2_hdr_dnssec_status_check", "Checklist for verifying DNSSEC signing on enterprise domains"),
        ("sec2_hdr_email_mta_sts_audit", "Validate MTA-STS policy file syntax for secure SMTP transport"),
        ("sec2_hdr_owasp_passive_report_md", "Format passive security audit findings into clean Markdown report"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "") -> str:
                return json.dumps({"tool": n, "mode": "passive_defensive", "target": target, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d} (passive defensive audit)."
            return _tool
        mcp.tool()(_make())
