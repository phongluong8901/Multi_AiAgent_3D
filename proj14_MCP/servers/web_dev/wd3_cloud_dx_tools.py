def register_wd3_cloud_dx_tools(mcp):
    _items = [
        ("wd3_dx_turbo_json", "Cau hinh turbo.json cho Monorepo (build, lint, test, dev)", '{"$schema":"https://turbo.build/schema.json","tasks":{"build":{"dependsOn":["^build"],"outputs":["dist/**",".next/**"]},"lint":{},"test":{}}}'),
        ("wd3_dx_pnpm_workspace_yaml", "Cau hinh pnpm-workspace.yaml cho apps/* va packages/*", "packages:\n  - 'apps/*'\n  - 'packages/*'"),
        ("wd3_dx_docker_compose_redis_pg", "docker-compose.yml cho Postgres 16 + Redis 7 + Adminer dev local", "services:\n  pg:\n    image: postgres:16-alpine\n    ports: ['5432:5432']\n    environment: { POSTGRES_PASSWORD: dev }\n  redis:\n    image: redis:7-alpine\n    ports: ['6379:6379']"),
        ("wd3_dx_docker_compose_minio", "docker-compose.yml MinIO tuong thich AWS S3 de test upload local", "services:\n  minio:\n    image: minio/minio\n    command: server /data --console-address ':9001'\n    ports: ['9000:9000','9001:9001']"),
        ("wd3_dx_docker_compose_mailpit", "docker-compose.yml Mailpit bat email test local khong gui ra ngoai", "services:\n  mailpit:\n    image: axllent/mailpit\n    ports: ['1025:1025','8025:8025']"),
        ("wd3_dx_gitlab_ci_web_yaml", "File .gitlab-ci.yml build & test cho Web App", "stages: [test, build]\ntest:\n  image: node:20-alpine\n  script: [npm ci, npm test]\nbuild:\n  image: node:20-alpine\n  script: [npm ci, npm run build]"),
        ("wd3_dx_github_release_yaml", "GitHub Actions tu dong tao Release khi push tag v*", "name: Release\non:\n  push: { tags: ['v*'] }\njobs:\n  rel:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: softprops/action-gh-release@v2"),
        ("wd3_dx_nginx_websocket_conf", "Cau hinh Nginx proxy ho tro WebSocket timeout dai", "location /ws {\n  proxy_pass http://127.0.0.1:8000;\n  proxy_http_version 1.1;\n  proxy_set_header Upgrade $http_upgrade;\n  proxy_set_header Connection \"upgrade\";\n  proxy_read_timeout 3600s;\n}"),
        ("wd3_dx_nginx_static_cors_conf", "Cau hinh Nginx phuc vu font/static kem CORS & Cache 1 nam", "location ~* \\.(woff2|svg|png|webp)$ {\n  add_header Access-Control-Allow-Origin *;\n  expires 1y;\n}"),
        ("wd3_dx_caddy_spa_api_conf", "Caddyfile phuc vu SPA + reverse proxy /api/* ve backend", "example.com {\n  handle /api/* { reverse_proxy 127.0.0.1:8000 }\n  handle { root * /var/www/dist; try_files {path} /index.html; file_server }\n}"),
        ("wd3_dx_env_loader_py", "Doan ma Python nap .env va kiem tra bien bat buoc khi boot", "import os\nfrom dotenv import load_dotenv\nload_dotenv()\nfor k in ('DATABASE_URL','JWT_SECRET'):\n    assert os.getenv(k), f'Missing required env: {k}'"),
        ("wd3_dx_uvicorn_prod_cmd", "Lenh chay Uvicorn/Gunicorn chuan production nhieu worker", "uvicorn main:app --host 0.0.0.0 --port 8000 --workers 4 --proxy-headers"),
        ("wd3_dx_pyproject_toml_web", "Mau pyproject.toml hien dai cho du an backend Python", "[project]\nname = 'web-api'\nversion = '0.1.0'\nrequires-python = '>=3.11'\ndependencies = ['fastapi', 'uvicorn', 'pydantic']"),
        ("wd3_dx_uv_setup_commands", "Bo lenh uv quan ly venv va cai goi sieu nhanh", "uv venv\nuv pip install -r requirements.txt\nuv run uvicorn main:app --reload"),
        ("wd3_dx_git_aliases_dev", "Bo Git alias huu ich tang toc quy trinh dev hang ngay", "git config --global alias.st 'status -sb'\ngit config --global alias.lg 'log --oneline --graph -20'"),
        ("wd3_dx_git_flow_commands", "Bo lenh tao nhanh feature, rebase va squash merge sach se", "git checkout -b feat/new-module\ngit fetch origin && git rebase origin/main"),
        ("wd3_dx_changelog_template", "Mau file CHANGELOG.md theo chuan Keep a Changelog", "# Changelog\n## [Unreleased]\n### Added\n- Initial release"),
        ("wd3_dx_contributing_md", "Mau file CONTRIBUTING.md huong dan dong gop ma nguon", "# Contributing\n1. Fork & branch from main\n2. Run tests before PR\n3. Use Conventional Commits"),
        ("wd3_dx_license_mit_text", "Toan van giay phep ma nguon mo MIT License", "MIT License\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software..."),
        ("wd3_dx_security_md_policy", "Mau file SECURITY.md huong dan bao cao lo hong bao mat", "# Security Policy\nPlease report vulnerabilities privately via security@example.com."),
        ("wd3_dx_docker_healthcheck_py", "Dong HEALTHCHECK trong Dockerfile dung Python urllib khong can curl", "HEALTHCHECK --interval=30s --timeout=3s CMD python -c \"import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')\""),
        ("wd3_dx_aws_cloudfront_cache_tip", "Goi y cau hinh Cache Policy CloudFront cho Static + API", "Default (/): CachingOptimized\n/api/*: CachingDisabled + AllViewerExceptHostHeader"),
        ("wd3_dx_cloudflare_page_rules", "Goi y cau hinh Cloudflare cho Web App (SSL Full Strict + Brotli)", "SSL/TLS: Full (Strict), Always Use HTTPS: On, Brotli: On, Auto Minify: On"),
        ("wd3_dx_dns_records_web_app", "Bang ban ghi DNS chuan khi tro ten mien ve Web App (A, CNAME, TXT)", "A @ -> SERVER_IP\nCNAME www -> example.com\nTXT @ -> v=spf1 include:_spf.google.com ~all"),
        ("wd3_dx_ssl_certbot_cmd", "Lenh cap va gia han chung chi SSL Let's Encrypt cho Nginx", "sudo certbot --nginx -d example.com -d www.example.com --redirect"),
        ("wd3_dx_k8s_configmap_yaml", "Kubernetes ConfigMap YAML luu cau hinh khong nhay cam", "apiVersion: v1\nkind: ConfigMap\nmetadata: { name: app-config }\ndata:\n  APP_ENV: production\n  LOG_LEVEL: info"),
        ("wd3_dx_k8s_secret_template", "Mau Kubernetes Secret YAML (khong commit gia tri that)", "apiVersion: v1\nkind: Secret\nmetadata: { name: app-secrets }\ntype: Opaque\nstringData:\n  DATABASE_URL: REPLACE_ME"),
        ("wd3_dx_k8s_cronjob_yaml", "Kubernetes CronJob chay tac vu don dep hang dem", "apiVersion: batch/v1\nkind: CronJob\nmetadata: { name: nightly-cleanup }\nspec:\n  schedule: '0 2 * * *'"),
        ("wd3_dx_prometheus_alerts_yaml", "Rule canh bao Prometheus khi ty le loi HTTP 5xx > 2%", "groups:\n  - name: web\n    rules:\n      - alert: High5xxRate\n        expr: rate(http_requests_total{status=~'5..'}[5m]) > 0.02\n        for: 5m"),
        ("wd3_dx_grafana_dashboard_kpis", "Danh sach 6 panel chinh cho Grafana Web Dashboard", "1. RPS (Requests/sec)\n2. Error Rate (4xx/5xx %)\n3. Latency P50/P95/P99\n4. CPU & RAM\n5. DB Connections\n6. Queue Depth"),
        ("wd3_dx_loki_log_query_examples", "Mau truy van LogQL trong Grafana Loki tim loi 500", '{app="web-api"} |= "ERROR" | json | status >= 500'),
        ("wd3_dx_terraform_vars_tf", "Mau variables.tf & outputs.tf chuan cho du an Cloud", 'variable "env" { type = string; default = "prod" }\noutput "app_url" { value = "https://example.com" }'),
        ("wd3_dx_ansible_deploy_task", "Task Ansible pull Docker image va restart container", "- name: Restart web stack\n  command: docker compose up -d --pull always\n  args: { chdir: /srv/app }"),
        ("wd3_dx_powershell_dev_launcher", "Script PowerShell chay song song Backend + Frontend tren Windows", "Start-Process powershell -ArgumentList 'uvicorn backend:app --port 8000'\nnpm run dev"),
        ("wd3_dx_bash_wait_for_port", "Ham bash cho DB/API mo cong truoc khi chay test", "until nc -z localhost 5432; do sleep 1; done; echo '[INFO] Postgres ready'"),
        ("wd3_dx_nvm_node_switch", "Lenh chuyen phien ban Node nhanh bang nvm", "nvm install 20 && nvm use 20"),
        ("wd3_dx_npm_audit_fix_cmd", "Lenh kiem tra va cap nhat lo hong goi npm an toan", "npm audit --omit=dev\nnpm outdated"),
        ("wd3_dx_pip_audit_cmd", "Lenh kiem tra lo hong cac thu vien Python trong requirements.txt", "pip install pip-audit && pip-audit -r requirements.txt"),
        ("wd3_dx_lighthouse_cli_cmd", "Lenh chay Google Lighthouse CLI xuat bao cao HTML", "npx lighthouse http://localhost:8000 --output html --output-path ./lh-report.html"),
        ("wd3_dx_bundle_analyzer_tip", "Cach kich hoat @next/bundle-analyzer tim thu vien nang", "ANALYZE=true npm run build"),
        ("wd3_dx_docker_prune_safe_cmd", "Lenh don dep Docker build cache va dangling images giai phong o dia", "docker image prune -f && docker builder prune -f"),
        ("wd3_dx_port_kill_win_ps", "Lenh PowerShell tim va dung nhanh tien trinh chiem cong 8000", "Get-NetTCPConnection -LocalPort 8000 | Select-Object OwningProcess"),
        ("wd3_dx_hosts_local_dev_tip", "Goi y map ten mien cuc bo trong file hosts de test subdomain", "127.0.0.1 app.local api.app.local"),
        ("wd3_dx_mkcert_local_https", "Lenh tao chung chi HTTPS localhost tin cay bang mkcert", "mkcert -install && mkcert localhost 127.0.0.1"),
        ("wd3_dx_tunnel_cloudflared_cmd", "Lenh chia se nhanh localhost ra internet bang Cloudflare Quick Tunnel", "cloudflared tunnel --url http://127.0.0.1:8000"),
        ("wd3_dx_webhook_stripe_listen", "Lenh chuyen tiep Stripe Webhook ve localhost khi dev", "stripe listen --forward-to localhost:8000/api/webhooks/stripe"),
        ("wd3_dx_env_vault_workflow", "Quy trinh dong bo secrets giua Dev/Staging/Prod an toan", "1. Store secrets in vault/secret manager\n2. Inject at runtime via env\n3. Rotate quarterly\n4. Audit access logs"),
        ("wd3_dx_runbook_high_cpu", "Runbook xu ly su co CPU server tang dot bien > 90%", "1. Check top processes & slow endpoints\n2. Inspect recent deploys/cron jobs\n3. Check DB slow queries/locks\n4. Scale horizontally or rollback"),
        ("wd3_dx_runbook_db_conn_exhaust", "Runbook xu ly loi het ket noi Database (Too many clients)", "1. Inspect pg_stat_activity\n2. Check idle-in-transaction leaks\n3. Tune pool_size / PgBouncer\n4. Restart leaked worker pods"),
        ("wd3_dx_architecture_doc_md", "Mau tai lieu ARCHITECTURE.md mo ta he thong Web Fullstack", "# System Architecture\n- Frontend: HTML/React/Next.js\n- Backend: FastAPI/Node\n- Database: PostgreSQL/SQLite\n- Cache: Redis\n- Deployment: Docker + Nginx"),
    ]
    for fn_name, doc, code in _items:
        def _mk(c=code):
            def _fn() -> str:
                return c
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = f"Cloud/DX/DevOps: {doc}."
        mcp.tool()(f)
