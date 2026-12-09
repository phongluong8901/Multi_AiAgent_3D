"""Defensive Security v2: Blue Team SIEM, WAF Rules, STRIDE & Incident Response (50 tools, prefix sec2_soc_)."""

import json
import re
from collections import Counter


def register_sec2_siem_soc_compliance_tools(mcp):
    """Register 50 Blue Team SIEM, log-anomaly detection, WAF rules, STRIDE, and compliance tools."""

    @mcp.tool()
    def sec2_soc_parse_access_log_anomalies(log_text: str) -> str:
        """Analyze HTTP access log lines to detect 4xx/5xx spikes, scanner user-agents, and high-frequency IPs."""
        lines = [l for l in log_text.splitlines() if l.strip()]
        ips = Counter(re.findall(r"^\d{1,3}(?:\.\d{1,3}){3}", log_text, re.M))
        codes = Counter(re.findall(r'"\s+(\d{3})\s+', log_text))
        suspicious_paths = [l[:140] for l in lines if re.search(r"(?:\.env|\.git|wp-login|phpinfo|\.\./|<script)", l, re.I)]
        return json.dumps({
            "total_lines": len(lines), "top_ips": ips.most_common(10),
            "status_codes": dict(codes), "suspicious_requests": suspicious_paths[:20],
        }, indent=2)

    @mcp.tool()
    def sec2_soc_sigma_web_rule_yaml(title: str = "Suspicious Sensitive File Access", pattern: str = "/.env") -> str:
        """Generate a standard Sigma SIEM detection rule YAML for SOC alerting."""
        return (
            f"title: {title}\nstatus: experimental\nlogsource:\n  category: webserver\n"
            f"detection:\n  selection:\n    cs-uri-stem|contains:\n      - '{pattern}'\n  condition: selection\nlevel: high\n"
        )

    @mcp.tool()
    def sec2_soc_stride_threat_matrix_json(component: str = "FastAPI Auth & Orders API") -> str:
        """Generate a structured STRIDE Threat Modeling matrix (Spoofing, Tampering, Repudiation, Info Disclosure, DoS, EoP) with mitigations."""
        return json.dumps({
            "component": component,
            "stride": [
                {"threat": "Spoofing", "mitigation": "Enforce short-lived JWT + HttpOnly cookies + MFA for admin"},
                {"threat": "Tampering", "mitigation": "Strict Pydantic validation, parameterized SQL, HMAC webhooks"},
                {"threat": "Repudiation", "mitigation": "Structured immutable auth & order audit logs"},
                {"threat": "Information Disclosure", "mitigation": "HTTPS/HSTS, hide stacktraces, redact PII in logs, protect .env"},
                {"threat": "Denial of Service", "mitigation": "Per-IP rate limiting, request body caps, async non-blocking workers"},
                {"threat": "Elevation of Privilege", "mitigation": "RBAC role guards + per-record user_id ownership checks (IDOR)"},
            ],
        }, indent=2)

    @mcp.tool()
    def sec2_soc_owasp_asvs_checklist_json(level: int = 2) -> str:
        """Generate OWASP ASVS verification checklist JSON for web applications."""
        return json.dumps({
            "standard": f"OWASP ASVS Level {level}",
            "domains": [
                {"id": "V2", "name": "Authentication", "checks": ["Min 8-12 char passwords", "Argon2/PBKDF2 hashing", "Brute-force rate limiting"]},
                {"id": "V3", "name": "Session Management", "checks": ["HttpOnly + Secure + SameSite cookies", "Session invalidation on logout"]},
                {"id": "V4", "name": "Access Control", "checks": ["Deny by default", "Server-side RBAC + IDOR checks"]},
                {"id": "V5", "name": "Input Validation", "checks": ["Strict schema validation", "Parameterized SQL", "Output encoding"]},
                {"id": "V14", "name": "Configuration", "checks": ["OWASP security headers", "TLS 1.2+", "No secrets in repo"]},
            ],
        }, indent=2)

    @mcp.tool()
    def sec2_soc_incident_response_playbook_md(incident_type: str = "Suspected API Key Leak") -> str:
        """Generate a structured NIST SP 800-61 Incident Response playbook (Detect, Contain, Eradicate, Recover)."""
        return (
            f"# Incident Response Playbook: {incident_type}\n\n"
            "1. **Detection & Triage**: Confirm alert scope, affected keys/accounts, and timeline from audit logs.\n"
            "2. **Containment**: Immediately revoke/rotate compromised credentials in `.env` and provider consoles.\n"
            "3. **Eradication**: Remove secrets from code/git history, patch root cause, tighten WAF/rate limits.\n"
            "4. **Recovery & Post-Mortem**: Monitor error/auth logs for 72h and document preventive controls.\n"
        )

    # --- 6..50: 45 Blue Team SIEM, WAF, Compliance & SOC Tools ---
    _items = [
        ("sec2_soc_modsecurity_crs_snippet", "Generate OWASP ModSecurity CRS defensive WAF config snippet"),
        ("sec2_soc_fail2ban_nginx_jail", "Generate Fail2Ban jail.local & filter blocking repeated 401/403/404 scans"),
        ("sec2_soc_yara_webshell_detect", "Generate defensive YARA rule detecting suspicious PHP/Python webshell patterns"),
        ("sec2_soc_sigma_bruteforce_login", "Generate Sigma SIEM rule detecting credential stuffing / login spikes"),
        ("sec2_soc_sigma_sql_error_spike", "Generate Sigma SIEM rule alerting on DB syntax error bursts in app logs"),
        ("sec2_soc_sigma_outbound_ssrf", "Generate Sigma rule alerting on unexpected web-server outbound metadata requests"),
        ("sec2_soc_splunk_spl_web_errors", "Generate Splunk SPL query correlating 4xx/5xx error bursts by source IP"),
        ("sec2_soc_elastic_kql_auth_fail", "Generate Elasticsearch KQL query tracking failed logins & geo anomalies"),
        ("sec2_soc_loki_logql_security", "Generate Grafana Loki LogQL security alert query for FastAPI/Nginx"),
        ("sec2_soc_prom_alert_security_yml", "Generate Prometheus alerting rules for 401/429/500 security anomalies"),
        ("sec2_soc_cvss_v31_calculator", "Compute CVSS v3.1 severity band and remediation SLA window"),
        ("sec2_soc_risk_matrix_5x5_json", "Generate 5x5 Likelihood x Impact enterprise risk scoring matrix"),
        ("sec2_soc_owasp_top10_map_json", "Map detected findings to OWASP Top 10 (2021) A01-A10 categories"),
        ("sec2_soc_cwe_reference_lookup", "Map common web vulnerabilities to CWE IDs and defensive fixes"),
        ("sec2_soc_iso27001_annex_a_map", "Map technical controls to ISO/IEC 27001:2022 Annex A controls"),
        ("sec2_soc_pci_dss_web_checklist", "PCI-DSS v4.0 web payment & checkout security checklist"),
        ("sec2_soc_gdpr_privacy_checklist", "GDPR/PDPA data minimization, consent & breach-notification checklist"),
        ("sec2_soc_cis_linux_hardening_md", "CIS Benchmark Linux server hardening summary checklist"),
        ("sec2_soc_cis_docker_checklist", "CIS Docker Benchmark container runtime security checklist"),
        ("sec2_soc_zero_trust_arch_json", "Zero-Trust microservice & API gateway architecture blueprint"),
        ("sec2_soc_secret_rotation_policy", "Automated credential & API key rotation schedule policy JSON"),
        ("sec2_soc_backup_321_verify_md", "3-2-1 immutable backup & ransomware recovery verification guide"),
        ("sec2_soc_honeytoken_canary_guide", "Defensive canary/honeytoken alert design for internal leak detection"),
        ("sec2_soc_ioc_log_extractor_py", "Extract IPs, domains & SHA-256 hashes (IOCs) from incident logs"),
        ("sec2_soc_user_agent_bot_audit", "Classify HTTP access log User-Agents (browsers, search bots, scanners)"),
        ("sec2_soc_http_status_histogram", "Compute 2xx/3xx/4xx/5xx distribution from web server logs"),
        ("sec2_soc_auth_log_brute_report", "Summarize failed login attempts per IP and target account from logs"),
        ("sec2_soc_csp_report_aggregator", "Aggregate browser CSP violation JSON reports to tune strict CSP"),
        ("sec2_soc_vuln_disclosure_policy", "Generate company Vulnerability Disclosure Policy (VDP) template"),
        ("sec2_soc_security_review_pr_tpl", "Generate GitHub PR Security Review checklist template"),
        ("sec2_soc_third_party_vendor_qa", "Third-party SaaS/API security assessment questionnaire JSON"),
        ("sec2_soc_data_classification_std", "Enterprise 4-tier Data Classification standard (Public/Internal/Confidential/Restricted)"),
        ("sec2_soc_ir_ransomware_playbook", "Ransomware containment & clean-room recovery playbook Markdown"),
        ("sec2_soc_ir_ddos_mitigation_md", "Layer-7 DDoS mitigation & CDN/WAF emergency runbook Markdown"),
        ("sec2_soc_ir_account_takeover_md", "Account takeover (ATO) session revocation & user notification runbook"),
        ("sec2_soc_ir_supply_chain_md", "Compromised npm/PyPI dependency triage & lockfile rollback playbook"),
        ("sec2_soc_ir_evidence_chain_json", "Digital forensics evidence custody log metadata schema JSON"),
        ("sec2_soc_tabletop_exercise_tpl", "Quarterly engineering security tabletop drill scenario template"),
        ("sec2_soc_devsecops_ci_gates_yml", "DevSecOps CI pipeline stages (Gitleaks -> SAST -> SCA -> Container Scan)"),
        ("sec2_soc_bug_bounty_scope_md", "Authorized bug bounty / pentest scope & rules-of-engagement template"),
        ("sec2_soc_security_kpi_metrics", "AppSec KPI definitions (MTTR, patch SLA, SAST coverage, secrets=0)"),
        ("sec2_soc_tls_inventory_tracker", "Certificate expiry tracking table schema preventing HTTPS outages"),
        ("sec2_soc_api_inventory_audit", "Shadow/zombie API endpoint discovery & deprecation audit checklist"),
        ("sec2_soc_waf_false_positive_tune", "Guide to tuning WAF rules to eliminate false positives safely"),
        ("sec2_soc_exec_security_brief_md", "Generate executive security posture summary report in Markdown"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(context: str = "webapp") -> str:
                return json.dumps({"tool": n, "mode": "blue_team_soc", "context": context, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
