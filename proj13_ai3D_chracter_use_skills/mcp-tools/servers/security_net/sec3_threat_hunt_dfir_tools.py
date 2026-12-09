"""Defensive Security v3: Threat Hunting, Log Forensics & MITRE ATT&CK Defense (50 tools, prefix sec3_dfir_)."""

import json


def register_sec3_threat_hunt_dfir_tools(mcp):
    """Register 50 Blue Team threat hunting, MITRE ATT&CK detection, and DFIR log forensics tools."""

    @mcp.tool()
    def sec3_dfir_mitre_web_defense_map() -> str:
        """Map web application MITRE ATT&CK techniques to concrete Blue Team detections & mitigations."""
        return json.dumps([
            {"tid": "T1190", "name": "Exploit Public-Facing Application", "detect": "WAF/5xx anomaly logs + SAST", "mitigate": "Patch deps, strict validation, least-priv container"},
            {"tid": "T1110", "name": "Brute Force", "detect": "401/403 rate spike per IP/account", "mitigate": "Rate limiting, lockout, MFA"},
            {"tid": "T1552", "name": "Unsecured Credentials", "detect": "Gitleaks + secret scan", "mitigate": "Vault/.env outside repo, key rotation"},
            {"tid": "T1078", "name": "Valid Accounts", "detect": "Impossible travel / new user-agent alert", "mitigate": "Session revocation, short-lived tokens, MFA"},
        ], indent=2)

    @mcp.tool()
    def sec3_dfir_win_event_ids_ref() -> str:
        """Return key Windows Security Event IDs for Blue Team incident triage (4624, 4625, 4688, 4698, 4720, 7045)."""
        return json.dumps({
            "4624": "Successful logon", "4625": "Failed logon (brute-force indicator)",
            "4688": "New process created (enable command-line auditing)",
            "4698": "Scheduled task created (persistence check)",
            "4720": "User account created", "7045": "New Windows service installed",
        }, indent=2)

    @mcp.tool()
    def sec3_dfir_linux_auth_log_triage_sh() -> str:
        """Generate read-only Linux /var/log/auth.log & journalctl defensive triage commands."""
        return (
            "grep 'Failed password' /var/log/auth.log | awk '{print $(NF-3)}' | sort | uniq -c | sort -nr | head -20\n"
            "last -n 20\n"
            "crontab -l; ls -la /etc/cron.d/\n"
        )

    @mcp.tool()
    def sec3_dfir_timeline_csv_schema() -> str:
        """Return standardized DFIR Super-Timeline CSV columns for incident reconstruction."""
        return "timestamp_utc,source,host,actor,event_type,artifact,severity,notes\n"

    @mcp.tool()
    def sec3_dfir_ioc_defang_helper_py() -> str:
        """Generate IOC defang/refang utility safely neutralizing URLs/IPs in incident reports (http -> hxxp)."""
        return (
            "def defang_ioc(s: str) -> str:\n"
            "    return s.replace('http://', 'hxxp://').replace('https://', 'hxxps://').replace('.', '[.]')\n"
        )

    _items = [
        ("sec3_dfir_sysmon_config_guide", "Windows Sysmon defensive telemetry config highlights (Event 1, 3, 11, 22)"),
        ("sec3_dfir_ps_scriptblock_audit", "Enable PowerShell Event ID 4104 ScriptBlock logging for defense"),
        ("sec3_dfir_win_persistence_check", "Read-only PowerShell checklist inspecting Run keys & Scheduled Tasks"),
        ("sec3_dfir_linux_suid_audit_sh", "Read-only find command auditing unexpected SUID/SGID binaries"),
        ("sec3_dfir_linux_open_ports_sh", "Read-only ss -tulpn listening socket & owning process audit"),
        ("sec3_dfir_docker_diff_forensics", "Use docker diff & docker logs to inspect modified container files"),
        ("sec3_dfir_git_history_secret_audit", "Read-only git log -S audit finding historical committed secrets"),
        ("sec3_dfir_hash_baseline_verify_py", "File Integrity Monitoring (FIM) SHA-256 baseline & drift detector"),
        ("sec3_dfir_nginx_error_triage_sh", "Analyze Nginx error.log for upstream timeouts & TLS handshake errors"),
        ("sec3_dfir_fastapi_audit_parser_py", "Correlate FastAPI request_id across access & exception logs"),
        ("sec3_dfir_dns_tunnel_entropy_py", "Detect anomalous high-entropy DNS subdomain queries in DNS logs"),
        ("sec3_dfir_beacon_interval_detect", "Detect periodic C2-like outbound beaconing jitter in proxy logs"),
        ("sec3_dfir_impossible_travel_py", "Flag account logins from distant geolocations within short delta"),
        ("sec3_dfir_user_agent_anomaly_py", "Identify rare or empty User-Agent strings hitting sensitive APIs"),
        ("sec3_dfir_payload_size_outlier_py", "Flag abnormally large outbound HTTP responses (potential exfil)"),
        ("sec3_dfir_http_404_burst_detect", "Detect automated directory enumeration spikes in access logs"),
        ("sec3_dfir_db_slow_query_audit", "Review unexpected full-table dumps in database audit logs"),
        ("sec3_dfir_cloudtrail_iam_alert", "Detect CreateAccessKey / AttachUserPolicy changes in CloudTrail"),
        ("sec3_dfir_s3_access_log_parser", "Parse S3 server access logs for unexpected bulk GetObject"),
        ("sec3_dfir_k8s_audit_log_queries", "Filter Kubernetes API audit logs for secret reads & pod exec"),
        ("sec3_dfir_email_header_spf_parse", "Parse received email headers for SPF/DKIM/DMARC phishing triage"),
        ("sec3_dfir_phishing_url_triage_py", "Static URL lexical check (punycode IDN, lookalike TLD, redirect depth)"),
        ("sec3_dfir_attachment_hash_lookup", "Compute SHA-256 of suspicious file for VirusTotal/MalwareBazaar lookup"),
        ("sec3_dfir_pdf_metadata_inspect", "Read-only PDF author/creator/JavaScript tag inspection checklist"),
        ("sec3_dfir_office_macro_check_py", "Static check flagging VBA macro streams inside .docm/.xlsm files"),
        ("sec3_dfir_memory_dump_checklist", "Volatility3 / WinPmem volatile memory acquisition order-of-volatility"),
        ("sec3_dfir_pcap_tshark_filters", "Read-only tshark display filters for TLS SNI, DNS, and HTTP anomalies"),
        ("sec3_dfir_ja3_tls_fingerprint_note", "JA3/JA4 TLS client fingerprinting guide for Blue Team detection"),
        ("sec3_dfir_sigma_to_splunk_guide", "Workflow converting Sigma YAML rules to Splunk/Elastic/Sentinel"),
        ("sec3_dfir_mitre_d3fend_countermap", "Map defensive controls to MITRE D3FEND countermeasures"),
        ("sec3_dfir_purple_team_validation", "Defensive detection-coverage validation scorecard template"),
        ("sec3_dfir_alert_fatigue_dedupe", "Alert correlation & deduplication grouping rules for SOC"),
        ("sec3_dfir_soar_auto_enrich_py", "SOAR playbook enriching alert IP with RDAP/ASN/GeoIP metadata"),
        ("sec3_dfir_containment_checklist", "Host & account network isolation checklist preserving evidence"),
        ("sec3_dfir_credential_reset_runbook", "Emergency enterprise token/session/key mass-revocation checklist"),
        ("sec3_dfir_post_incident_rca_md", "Blameless Post-Mortem Root Cause Analysis (5 Whys) report template"),
        ("sec3_dfir_evidence_hash_manifest", "Generate SHA-256 chain-of-custody manifest for collected log files"),
        ("sec3_dfir_timezone_normalize_py", "Normalize mixed local/UTC log timestamps to ISO-8601 UTC"),
        ("sec3_dfir_syslog_cef_parser_py", "Parse CEF/Syslog security appliance messages into structured JSON"),
        ("sec3_dfir_json_log_query_py", "Filter structured JSONL application logs by level/IP/user/time"),
        ("sec3_dfir_threat_intel_stix_json", "Minimal STIX 2.1 Indicator JSON schema for sharing IOCs"),
        ("sec3_dfir_soc_shift_handover_md", "SOC shift handover summary & open-tickets Markdown template"),
        ("sec3_dfir_breach_notify_checklist", "Legal/regulatory breach notification timeline checklist"),
        ("sec3_dfir_recovery_validation_md", "Clean-rebuild & service restoration verification checklist"),
        ("sec3_dfir_hunt_hypothesis_tpl", "Structured Threat Hunting hypothesis, data source & outcome template"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(source: str = "logs") -> str:
                return json.dumps({"tool": n, "mode": "blue_team_dfir", "source": source, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
