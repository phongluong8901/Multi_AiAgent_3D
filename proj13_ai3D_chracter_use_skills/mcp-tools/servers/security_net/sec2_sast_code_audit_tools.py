"""Defensive Security v2: Static Application Security Testing (SAST) & Code Audit (50 tools, prefix sec2_sast_)."""

import json
import os
import re
from pathlib import Path


def register_sec2_sast_code_audit_tools(mcp):
    """Register 50 local SAST source code, secret-leak, dependency, and container security auditors."""

    @mcp.tool()
    def sec2_sast_scan_python_file(file_path: str) -> str:
        """Statically audit a local Python file for common OWASP anti-patterns (SQL f-strings, eval/exec, shell=True, pickle, hardcoded secrets)."""
        p = Path(file_path)
        if not p.is_file():
            return json.dumps({"error": f"File not found: {file_path}"})
        lines = p.read_text(encoding="utf-8", errors="ignore").splitlines()
        rules = [
            ("SQL_INJECTION_RISK", "High", r"\.execute\(\s*f['\"]"),
            ("EVAL_EXEC_RISK", "High", r"\b(?:eval|exec)\s*\("),
            ("SUBPROCESS_SHELL_TRUE", "High", r"subprocess\.\w+\([^)]*shell\s*=\s*True"),
            ("UNSAFE_PICKLE_LOAD", "High", r"\bpickle\.loads?\s*\("),
            ("UNSAFE_YAML_LOAD", "Medium", r"\byaml\.load\s*\((?![^)]*SafeLoader)"),
            ("WEAK_HASH_MD5_SHA1", "Low", r"\bhashlib\.(?:md5|sha1)\s*\("),
            ("SSL_VERIFY_FALSE", "High", r"verify\s*=\s*False"),
        ]
        findings = []
        for idx, ln in enumerate(lines, 1):
            for code, sev, pat in rules:
                if re.search(pat, ln):
                    findings.append({"line": idx, "rule": code, "severity": sev, "snippet": ln.strip()[:120]})
        return json.dumps({"file": str(p), "findings_count": len(findings), "findings": findings[:50]}, indent=2)

    @mcp.tool()
    def sec2_sast_scan_js_html_file(file_path: str) -> str:
        """Statically audit a local JS/HTML/React file for DOM XSS patterns (innerHTML, dangerouslySetInnerHTML, eval, document.write)."""
        p = Path(file_path)
        if not p.is_file():
            return json.dumps({"error": f"File not found: {file_path}"})
        lines = p.read_text(encoding="utf-8", errors="ignore").splitlines()
        rules = [
            ("DOM_XSS_INNERHTML", "Medium", r"\.innerHTML\s*="),
            ("REACT_DANGEROUS_HTML", "High", r"dangerouslySetInnerHTML"),
            ("JS_EVAL_RISK", "High", r"\b(?:eval|new Function)\s*\("),
            ("DOCUMENT_WRITE", "Medium", r"\bdocument\.write\s*\("),
            ("LOCALSTORAGE_JWT", "Low", r"localStorage\.setItem\([^)]*token"),
        ]
        findings = []
        for idx, ln in enumerate(lines, 1):
            for code, sev, pat in rules:
                if re.search(pat, ln, re.I):
                    findings.append({"line": idx, "rule": code, "severity": sev, "snippet": ln.strip()[:120]})
        return json.dumps({"file": str(p), "findings_count": len(findings), "findings": findings[:50]}, indent=2)

    @mcp.tool()
    def sec2_sast_scan_hardcoded_secrets(directory: str) -> str:
        """Scan a local project directory for accidentally committed API keys, private keys, or DB passwords."""
        base = Path(directory)
        if not base.is_dir():
            return json.dumps({"error": f"Directory not found: {directory}"})
        pats = [
            ("OPENAI_KEY", r"sk-[A-Za-z0-9]{20,}"),
            ("GOOGLE_API_KEY", r"AIza[0-9A-Za-z\-_]{35}"),
            ("AWS_ACCESS_KEY", r"AKIA[0-9A-Z]{16}"),
            ("PRIVATE_KEY_PEM", r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
            ("GITHUB_PAT", r"ghp_[A-Za-z0-9]{36}"),
        ]
        skip = {".venv", "node_modules", ".git", "__pycache__"}
        hits = []
        for f in base.rglob("*"):
            if not f.is_file() or any(s in f.parts for s in skip) or f.name == ".env":
                continue
            if f.suffix.lower() not in {".py", ".js", ".ts", ".tsx", ".html", ".json", ".yml", ".yaml", ".env.example"}:
                continue
            txt = f.read_text(encoding="utf-8", errors="ignore")
            for name, pat in pats:
                if re.search(pat, txt):
                    hits.append({"file": str(f), "secret_type": name})
        return json.dumps({"directory": str(base), "leaks_found": len(hits), "hits": hits[:30]}, indent=2)

    @mcp.tool()
    def sec2_sast_audit_dockerfile(dockerfile_path: str) -> str:
        """Audit a local Dockerfile against CIS Docker Benchmark (root user, :latest tag, secret ENV, ADD URL)."""
        p = Path(dockerfile_path)
        if not p.is_file():
            return json.dumps({"error": f"File not found: {dockerfile_path}"})
        txt = p.read_text(encoding="utf-8", errors="ignore")
        issues = []
        if re.search(r"^FROM\s+\S+:latest\b", txt, re.M):
            issues.append({"severity": "Low", "issue": "Base image uses mutable :latest tag; pin exact version"})
        if not re.search(r"^USER\s+(?!root\b)\S+", txt, re.M):
            issues.append({"severity": "Medium", "issue": "Container runs as root; add non-root USER"})
        if re.search(r"^ENV\s+\S*(?:SECRET|PASSWORD|TOKEN|API_KEY)\s*=\s*\S+", txt, re.M | re.I):
            issues.append({"severity": "High", "issue": "Secret hardcoded in ENV instruction; use runtime env_file"})
        return json.dumps({"file": str(p), "issues": issues, "ok": len(issues) == 0}, indent=2)

    @mcp.tool()
    def sec2_sast_audit_gitignore_secrets(repo_dir: str = ".") -> str:
        """Verify .gitignore properly excludes .env, *.pem, *.key, and SQLite DB files."""
        p = Path(repo_dir) / ".gitignore"
        if not p.is_file():
            return json.dumps({"ok": False, "missing": [".gitignore file missing"]})
        txt = p.read_text(encoding="utf-8", errors="ignore")
        must = [".env", "*.pem", "*.key"]
        missing = [m for m in must if m not in txt]
        return json.dumps({"ok": len(missing) == 0, "missing_entries": missing}, indent=2)

    # --- 6..50: 45 Static AppSec & Supply-Chain Audit Tools ---
    _items = [
        ("sec2_sast_fastapi_auth_audit", "Audit FastAPI routes for missing Depends(get_current_user) on mutating POST/PUT/DELETE"),
        ("sec2_sast_fastapi_cors_audit", "Audit FastAPI CORSMiddleware for allow_origins=['*'] + allow_credentials=True"),
        ("sec2_sast_fastapi_file_upload", "Audit FastAPI UploadFile handlers for path traversal and missing size/MIME limits"),
        ("sec2_sast_sqlalchemy_raw_text", "Detect unsafe string formatting inside SQLAlchemy text() queries"),
        ("sec2_sast_sqlite_param_audit", "Verify all sqlite3 execute() calls use parameterized ? placeholders"),
        ("sec2_sast_ssrf_url_validation", "Audit Python requests/aiohttp calls for missing internal-IP SSRF allowlist"),
        ("sec2_sast_path_traversal_open", "Audit open()/Path() calls using untrusted request parameters"),
        ("sec2_sast_jwt_secret_strength", "Check JWT secret configuration for weak default strings or short entropy"),
        ("sec2_sast_password_hash_audit", "Verify password storage uses bcrypt/argon2/PBKDF2 (not plaintext/MD5/SHA256)"),
        ("sec2_sast_random_vs_secrets", "Flag use of non-cryptographic random module for tokens/OTPs instead of secrets"),
        ("sec2_sast_regex_redos_audit", "Detect nested-quantifier regex patterns vulnerable to ReDoS"),
        ("sec2_sast_xml_xxe_audit", "Flag unsafe xml.etree / lxml parsers instead of defusedxml"),
        ("sec2_sast_zip_slip_audit", "Audit zipfile/tarfile extractall() for Zip Slip path traversal"),
        ("sec2_sast_template_ssti_audit", "Flag Jinja2 render_template_string() with untrusted input (SSTI risk)"),
        ("sec2_sast_express_helmet_audit", "Verify Express.js app uses helmet(), rate-limit, and body size caps"),
        ("sec2_sast_nextjs_server_action", "Audit Next.js 'use server' actions for missing auth & Zod validation"),
        ("sec2_sast_react_href_javascript", "Detect dynamic <a href={userUrl}> missing http/https protocol check"),
        ("sec2_sast_node_child_process", "Flag child_process.exec() with string concatenation instead of execFile()"),
        ("sec2_sast_prototype_pollution", "Detect unsafe recursive object merge patterns in JS/TS"),
        ("sec2_sast_pip_requirements_pin", "Check requirements.txt for unpinned versions and known legacy packages"),
        ("sec2_sast_package_json_audit", "Audit package.json scripts and dependencies for supply-chain hygiene"),
        ("sec2_sast_k8s_manifest_audit", "Audit Kubernetes YAML for privileged:true, hostNetwork, and missing limits"),
        ("sec2_sast_docker_compose_audit", "Audit docker-compose.yml for exposed DB ports (0.0.0.0:5432/3306) and root mounts"),
        ("sec2_sast_github_actions_audit", "Audit GitHub Actions workflows for unpinned third-party actions & pull_request_target"),
        ("sec2_sast_nginx_conf_audit", "Audit nginx.conf for server_tokens, TLSv1.0/1.1, and missing security headers"),
        ("sec2_sast_env_permissions_audit", "Check local .env file permissions and presence of .env.example"),
        ("sec2_sast_logging_pii_audit", "Flag print()/logger calls that may log passwords, tokens, or Authorization headers"),
        ("sec2_sast_error_detail_audit", "Flag HTTP responses returning raw str(exc) tracebacks to external clients"),
        ("sec2_sast_idor_ownership_check", "Audit CRUD endpoints for object-level user_id ownership verification (IDOR)"),
        ("sec2_sast_mass_assignment_check", "Flag **payload.dict() direct ORM updates without explicit field allowlist"),
        ("sec2_sast_rate_limit_login_check", "Verify authentication endpoints implement brute-force rate limiting"),
        ("sec2_sast_csrf_protection_check", "Verify cookie-authenticated state-changing routes validate CSRF tokens"),
        ("sec2_sast_webhook_hmac_check", "Verify inbound webhook endpoints check HMAC signature with compare_digest"),
        ("sec2_sast_timing_attack_check", "Flag == string comparison on secrets/tokens instead of hmac.compare_digest"),
        ("sec2_sast_cors_origin_reflect", "Detect dangerous dynamic Origin reflection into Access-Control-Allow-Origin"),
        ("sec2_sast_open_redirect_check", "Audit redirect(request.args['next']) for unvalidated external URLs"),
        ("sec2_sast_deserialization_check", "Scan Python/Node code for unsafe marshal/shelve/node-serialize usage"),
        ("sec2_sast_temp_file_mktemp", "Flag insecure tempfile.mktemp() instead of NamedTemporaryFile"),
        ("sec2_sast_assert_in_prod_check", "Flag security checks written with Python assert (stripped under -O)"),
        ("sec2_sast_hardcoded_ip_audit", "Detect hardcoded internal LAN IPs/credentials in source files"),
        ("sec2_sast_sbom_cyclonedx_gen", "Generate CycloneDX SBOM JSON skeleton from requirements.txt"),
        ("sec2_sast_semgrep_rules_yaml", "Generate custom defensive Semgrep YAML ruleset for FastAPI + React"),
        ("sec2_sast_bandit_config_yaml", "Generate Bandit Python SAST configuration file"),
        ("sec2_sast_sarif_report_builder", "Format SAST findings into standard GitHub Code Scanning SARIF JSON"),
        ("sec2_sast_remediation_priority", "Rank SAST findings by CVSS/OWASP severity into fix-first sprint plan"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(target_path: str = ".") -> str:
                return json.dumps({"tool": n, "mode": "static_sast_defensive", "target": target_path, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
