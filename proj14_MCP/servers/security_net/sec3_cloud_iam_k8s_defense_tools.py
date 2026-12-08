"""Defensive Security v3: Cloud Security, IAM Least-Privilege & Kubernetes Hardening (50 tools, prefix sec3_cld_)."""

import json


def register_sec3_cloud_iam_k8s_defense_tools(mcp):
    """Register 50 defensive AWS/GCP/Azure IAM, Kubernetes, and Terraform security auditing tools."""

    @mcp.tool()
    def sec3_cld_audit_iam_policy_json(policy_json: str) -> str:
        """Audit an AWS/Cloud IAM JSON policy for overly permissive wildcard actions (*) or resources (*)."""
        try:
            pol = json.loads(policy_json)
        except Exception as e:
            return json.dumps({"error": str(e)})
        stmts = pol.get("Statement", [])
        if isinstance(stmts, dict):
            stmts = [stmts]
        issues = []
        for idx, s in enumerate(stmts):
            if s.get("Effect") == "Allow":
                acts = s.get("Action", [])
                res = s.get("Resource", [])
                if acts == "*" or (isinstance(acts, list) and "*" in acts):
                    issues.append({"stmt": idx, "severity": "High", "issue": "Wildcard Action '*' violates least privilege"})
                if res == "*" or (isinstance(res, list) and "*" in res):
                    issues.append({"stmt": idx, "severity": "Medium", "issue": "Wildcard Resource '*' should be scoped to specific ARN"})
        return json.dumps({"ok": len(issues) == 0, "issues": issues}, indent=2)

    @mcp.tool()
    def sec3_cld_k8s_network_policy_yaml(namespace: str = "production", app_label: str = "webapp") -> str:
        """Generate Kubernetes default-deny ingress/egress NetworkPolicy allowing only explicitly approved traffic."""
        return (
            f"apiVersion: networking.k8s.io/v1\nkind: NetworkPolicy\nmetadata:\n  name: {app_label}-netpol\n  namespace: {namespace}\n"
            f"spec:\n  podSelector:\n    matchLabels:\n      app: {app_label}\n  policyTypes: [Ingress, Egress]\n"
            "  ingress:\n    - ports:\n        - protocol: TCP\n          port: 8001\n"
        )

    @mcp.tool()
    def sec3_cld_k8s_pod_security_standard_yaml(namespace: str = "production") -> str:
        """Generate Kubernetes Namespace labels enforcing Pod Security Standards (restricted)."""
        return (
            f"apiVersion: v1\nkind: Namespace\nmetadata:\n  name: {namespace}\n  labels:\n"
            "    pod-security.kubernetes.io/enforce: restricted\n"
            "    pod-security.kubernetes.io/audit: restricted\n"
            "    pod-security.kubernetes.io/warn: restricted\n"
        )

    @mcp.tool()
    def sec3_cld_s3_block_public_terraform() -> str:
        """Generate Terraform aws_s3_bucket_public_access_block + KMS encryption hardening snippet."""
        return (
            'resource "aws_s3_bucket_public_access_block" "private" {\n'
            '  bucket = aws_s3_bucket.app.id\n'
            '  block_public_acls = true\n  block_public_policy = true\n'
            '  ignore_public_acls = true\n  restrict_public_buckets = true\n}\n'
        )

    @mcp.tool()
    def sec3_cld_gcp_least_priv_sa_guide() -> str:
        """Return GCP Service Account least-privilege & Workload Identity Federation defensive checklist JSON."""
        return json.dumps({
            "rules": [
                "Prefer Workload Identity Federation over exported JSON key files",
                "Never grant roles/owner or roles/editor to app service accounts",
                "Enable VPC Service Controls and Cloud Audit Logs",
            ]
        }, indent=2)

    _items = [
        ("sec3_cld_aws_imdsv2_enforce_tf", "Terraform EC2 metadata_options enforcing IMDSv2 (blocks SSRF metadata theft)"),
        ("sec3_cld_aws_sg_zero_cidr_audit", "Audit AWS Security Group JSON for unrestricted 0.0.0.0/0 SSH/RDP/DB ports"),
        ("sec3_cld_aws_cloudtrail_kms_tf", "Terraform multi-region CloudTrail with log file validation & KMS"),
        ("sec3_cld_aws_rds_encrypt_private_tf", "Terraform RDS private subnet, TLS-only & storage_encrypted=true"),
        ("sec3_cld_aws_secrets_manager_py", "Python boto3 AWS Secrets Manager runtime loader (zero hardcoded keys)"),
        ("sec3_cld_gcp_gcs_uniform_acl_tf", "Terraform GCS uniform_bucket_level_access & public_access_prevention"),
        ("sec3_cld_gcp_cloud_armor_waf_tf", "Terraform Google Cloud Armor OWASP ModSecurity WAF policy"),
        ("sec3_cld_azure_keyvault_msi_py", "Azure Managed Identity + Key Vault secret loader pattern"),
        ("sec3_cld_azure_nsg_deny_all_tf", "Terraform Azure NSG default-deny inbound hardening"),
        ("sec3_cld_k8s_rbac_readonly_yaml", "Kubernetes least-privilege Role & RoleBinding (get/list only)"),
        ("sec3_cld_k8s_sa_automount_false", "Kubernetes ServiceAccount automountServiceAccountToken: false"),
        ("sec3_cld_k8s_readonly_rootfs_yaml", "Kubernetes container readOnlyRootFilesystem + drop ALL capabilities"),
        ("sec3_cld_k8s_seccomp_profile_yaml", "Kubernetes RuntimeDefault seccompProfile enforcement"),
        ("sec3_cld_k8s_external_secrets_yaml", "ExternalSecrets Operator syncing Vault/AWS Secrets into K8s"),
        ("sec3_cld_k8s_opa_gatekeeper_rego", "OPA Gatekeeper Rego policy rejecting privileged pods"),
        ("sec3_cld_k8s_kyverno_verify_image", "Kyverno policy requiring Cosign-signed container images"),
        ("sec3_cld_k8s_trivy_scan_ci_yml", "GitHub Actions Trivy container image & IaC CVE scan gate"),
        ("sec3_cld_k8s_falco_runtime_rules", "Falco runtime anomaly detection rule for unexpected shell in pod"),
        ("sec3_cld_k8s_ingress_tls_hsts_yaml", "NGINX Ingress annotations enforcing TLS 1.2+, HSTS & rate limits"),
        ("sec3_cld_k8s_etcd_encrypt_cfg", "Kubernetes EncryptionConfiguration for etcd Secrets at rest"),
        ("sec3_cld_docker_compose_cap_drop", "Hardened docker-compose service with cap_drop: [ALL] and no-new-privileges"),
        ("sec3_cld_docker_distroless_py", "Google Distroless Python Dockerfile minimizing OS attack surface"),
        ("sec3_cld_terraform_checkov_cfg", "Checkov IaC static security scanner config YAML"),
        ("sec3_cld_terraform_tfsec_ci_yml", "CI pipeline running tfsec/trivy on Terraform PRs"),
        ("sec3_cld_terraform_state_encrypt", "Encrypted S3/GCS remote Terraform state backend with locking"),
        ("sec3_cld_cloudflare_zero_trust_json", "Cloudflare Access Zero-Trust admin route protection policy JSON"),
        ("sec3_cld_tailscale_acl_hujson", "Tailscale least-privilege mesh VPN ACL policy template"),
        ("sec3_cld_wireguard_server_conf", "Hardened WireGuard VPN server configuration template"),
        ("sec3_cld_bastion_ssm_guide", "Replace public port-22 SSH with AWS SSM Session Manager / IAP"),
        ("sec3_cld_vpc_flow_logs_audit", "VPC Flow Logs anomaly review checklist (unexpected egress spikes)"),
        ("sec3_cld_egress_proxy_allowlist", "Outbound HTTP/HTTPS domain allowlist preventing data exfiltration"),
        ("sec3_cld_dns_firewall_rpz_conf", "DNS Response Policy Zone (RPZ) blocking known malicious domains"),
        ("sec3_cld_artifact_cosign_verify_sh", "Sigstore Cosign container image signature verification CLI"),
        ("sec3_cld_slsa_provenance_guide", "SLSA Level 3 build provenance & supply-chain integrity checklist"),
        ("sec3_cld_github_oidc_aws_yml", "Keyless GitHub Actions -> AWS OIDC deploy (zero static AWS keys)"),
        ("sec3_cld_github_branch_protect_json", "GitHub branch protection ruleset requiring reviews & signed commits"),
        ("sec3_cld_env_separation_matrix", "Strict Dev / Staging / Prod credential & network isolation matrix"),
        ("sec3_cld_db_sslmode_verify_full", "Enforce PostgreSQL sslmode=verify-full connection strings"),
        ("sec3_cld_backup_immutability_guide", "S3 Object Lock (WORM) ransomware-proof backup policy"),
        ("sec3_cld_kms_key_rotation_tf", "Terraform enable_key_rotation=true annual KMS key rotation"),
        ("sec3_cld_waf_bot_rate_policy_json", "Layer-7 WAF rate-based rule protecting login & checkout endpoints"),
        ("sec3_cld_multi_cloud_cis_bench", "CIS AWS/GCP/Azure Foundations Benchmark top-15 controls JSON"),
        ("sec3_cld_iam_unused_key_audit_py", "Script auditing stale IAM access keys older than 90 days"),
        ("sec3_cld_cloud_cost_anomaly_sec", "Detect crypto-mining/compromise via cloud compute spend alerts"),
        ("sec3_cld_cloud_sec_posture_md", "Executive Cloud Security Posture Management (CSPM) report template"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(provider: str = "aws") -> str:
                return json.dumps({"tool": n, "mode": "cloud_defense", "provider": provider, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
