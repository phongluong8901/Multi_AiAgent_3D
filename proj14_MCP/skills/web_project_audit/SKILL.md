---
name: web_project_audit
description: Kiem toan toan dien mot du an web cuc bo (cau truc thu muc, so dong code, routes API, SAST OWASP, secret scan, hardening scorecard).
servers: web_dev, security_net
---

# Quy trinh Kiem toan du an Web

1. Goi `web_get_project_tree` (max_depth=2) va `web_count_code_lines`.
2. Goi `web_list_routes_and_endpoints` va `web_parse_env_keys`.
3. Goi `sec_blue_team_hardening_scorecard`, `sec_scan_local_secrets`, va `sec_static_code_audit`.
4. Tong hop diem so, danh sach rui ro uu tien va goi y khac phuc cu the theo tung file.
