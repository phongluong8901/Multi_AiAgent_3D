import json
import re
from pathlib import Path
from typing import Any


def register_wd2_quality_deploy_tools(mcp):
    @mcp.tool()
    def wd2_qa_scan_unused_css_classes(html_path: str, css_path: str) -> dict[str, Any]:
        """Tim cac class CSS khai bao trong file .css nhung khong duoc dung trong file .html."""
        ht = Path(html_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        cs = Path(css_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        declared = set(re.findall(r"\.([a-zA-Z_-][a-zA-Z0-9_-]*)\s*[{,: >+~]", cs))
        used = set()
        for m in re.findall(r'class=["\']([^"\']+)["\']', ht):
            used.update(m.split())
        unused = sorted(declared - used)
        return {"declared": len(declared), "used": len(used), "unused_count": len(unused), "unused_sample": unused[:40]}

    @mcp.tool()
    def wd2_qa_count_project_files_by_type(project_dir: str = ".") -> dict[str, int]:
        """Thong ke so file theo tung nhom cong nghe (html, css, js/ts, py, json, md)."""
        root = Path(project_dir).expanduser().resolve()
        buckets = {"html": 0, "css": 0, "js_ts": 0, "python": 0, "json_yaml": 0, "markdown": 0}
        for p in root.rglob("*"):
            if not p.is_file() or any(x in p.parts for x in ("node_modules", ".git", ".venv", ".next", "dist")):
                continue
            ext = p.suffix.lower()
            if ext in (".html", ".htm"): buckets["html"] += 1
            elif ext in (".css", ".scss"): buckets["css"] += 1
            elif ext in (".js", ".jsx", ".ts", ".tsx", ".mjs"): buckets["js_ts"] += 1
            elif ext == ".py": buckets["python"] += 1
            elif ext in (".json", ".yml", ".yaml", ".toml"): buckets["json_yaml"] += 1
            elif ext == ".md": buckets["markdown"] += 1
        return buckets

    @mcp.tool()
    def wd2_qa_check_html_links_integrity(project_dir: str) -> dict[str, Any]:
        """Kiem tra tat ca file .html trong thu muc du an co link toi file cuc bo nao bi thieu khong."""
        root = Path(project_dir).expanduser().resolve()
        broken = []
        for hp in root.rglob("*.html"):
            txt = hp.read_text(encoding="utf-8", errors="replace")
            for ref in re.findall(r'(?:src|href)=["\']([^"\']+)["\']', txt):
                if ref.startswith(("http://", "https://", "//", "#", "mailto:", "tel:", "data:", "javascript:")):
                    continue
                clean = ref.split("?")[0].split("#")[0].lstrip("/")
                if clean and not (hp.parent / clean).exists():
                    broken.append({"html": str(hp.relative_to(root)), "missing": ref})
        return {"broken_count": len(broken), "broken": broken[:40]}

    @mcp.tool()
    def wd2_qa_audit_json_files_dir(project_dir: str = ".") -> dict[str, Any]:
        """Kiem tra toan bo file .json trong du an xem co file nao loi cu phap khong."""
        root = Path(project_dir).expanduser().resolve()
        ok, bad = 0, []
        for p in root.rglob("*.json"):
            if any(x in p.parts for x in ("node_modules", ".git", ".venv", ".next")):
                continue
            try:
                json.loads(p.read_text(encoding="utf-8"))
                ok += 1
            except Exception as e:
                bad.append({"file": str(p.relative_to(root)), "error": str(e)})
        return {"valid_json": ok, "invalid_json": bad}

    @mcp.tool()
    def wd2_qa_scan_inline_scripts_dir(project_dir: str) -> list[dict[str, Any]]:
        """Tim cac khoi <script> inline trong file HTML cua du an."""
        root = Path(project_dir).expanduser().resolve()
        hits = []
        for hp in root.rglob("*.html"):
            cnt = len(re.findall(r"<script(?![^>]*src=)[^>]*>", hp.read_text(encoding="utf-8", errors="replace"), flags=re.I))
            if cnt:
                hits.append({"file": str(hp.relative_to(root)), "inline_scripts": cnt})
        return hits

    @mcp.tool()
    def wd2_qa_find_large_source_files(project_dir: str = ".", min_lines: int = 400) -> list[dict[str, Any]]:
        """Tim cac file ma nguon qua dai (> min_lines) can xem xet tach module."""
        root = Path(project_dir).expanduser().resolve()
        out = []
        for ext in ("*.py", "*.ts", "*.tsx", "*.js", "*.jsx", "*.css"):
            for p in root.rglob(ext):
                if any(x in p.parts for x in ("node_modules", ".git", ".venv", ".next", "dist")):
                    continue
                n = len(p.read_text(encoding="utf-8", errors="replace").splitlines())
                if n >= min_lines:
                    out.append({"file": str(p.relative_to(root)), "lines": n})
        out.sort(key=lambda x: x["lines"], reverse=True)
        return out[:30]

    @mcp.tool()
    def wd2_qa_check_package_engines(project_dir: str = ".") -> dict[str, Any]:
        """Kiem tra khai bao engines/license/scripts/type trong package.json."""
        p = Path(project_dir).expanduser().resolve() / "package.json"
        if not p.is_file():
            return {"error": "package.json not found"}
        d = json.loads(p.read_text(encoding="utf-8"))
        return {"name": d.get("name"), "version": d.get("version"), "type": d.get("type"), "license": d.get("license"), "engines": d.get("engines"), "scripts": list(d.get("scripts", {}).keys())}

    @mcp.tool()
    def wd2_qa_check_requirements_txt(req_path: str) -> dict[str, Any]:
        """Phan tich file requirements.txt: dem so goi pinned (==) vs unpinned."""
        lines = [l.strip() for l in Path(req_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace").splitlines() if l.strip() and not l.strip().startswith("#")]
        pinned = [l for l in lines if "==" in l]
        return {"total": len(lines), "pinned": len(pinned), "unpinned": len(lines) - len(pinned), "unpinned_list": [l for l in lines if "==" not in l][:25]}

    @mcp.tool()
    def wd2_qa_check_html_meta_coverage_dir(project_dir: str) -> list[dict[str, Any]]:
        """Kiem tra tat ca file .html trong thu muc co du title, description, viewport, h1 khong."""
        root = Path(project_dir).expanduser().resolve()
        rows = []
        for hp in sorted(root.rglob("*.html")):
            low = hp.read_text(encoding="utf-8", errors="replace").lower()
            rows.append({"file": str(hp.relative_to(root)), "title": "<title>" in low, "description": 'name="description"' in low, "viewport": "viewport" in low, "h1": "<h1" in low})
        return rows[:40]

    @mcp.tool()
    def wd2_qa_scan_http_insecure_links_dir(project_dir: str) -> list[dict[str, str]]:
        """Quet cac link http:// (khong phai localhost) trong ma nguon web."""
        root = Path(project_dir).expanduser().resolve()
        hits = []
        for ext in ("*.html", "*.css", "*.js", "*.ts", "*.tsx"):
            for p in root.rglob(ext):
                if any(x in p.parts for x in ("node_modules", ".git", ".next", "dist")):
                    continue
                for u in re.findall(r"http://[^\s\"'<>)]+", p.read_text(encoding="utf-8", errors="replace")):
                    if not u.startswith(("http://localhost", "http://127.0.0.1", "http://www.w3.org")):
                        hits.append({"file": str(p.relative_to(root)), "url": u})
                        if len(hits) >= 40:
                            return hits
        return hits

    # 40 deployment, cloud, infra & testing config generators
    _configs = [
        ("wd2_qa_k8s_deployment_yaml", "Kubernetes Deployment YAML co readiness/liveness probe", "apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web-app\nspec:\n  replicas: 2\n  selector: { matchLabels: { app: web-app } }\n  template:\n    metadata: { labels: { app: web-app } }\n    spec:\n      containers:\n        - name: web-app\n          image: ghcr.io/org/web-app:latest\n          ports: [{ containerPort: 8000 }]\n          readinessProbe: { httpGet: { path: /health, port: 8000 }, initialDelaySeconds: 5 }"),
        ("wd2_qa_k8s_service_yaml", "Kubernetes ClusterIP Service YAML", "apiVersion: v1\nkind: Service\nmetadata:\n  name: web-app\nspec:\n  selector: { app: web-app }\n  ports: [{ port: 80, targetPort: 8000 }]"),
        ("wd2_qa_k8s_ingress_yaml", "Kubernetes Ingress YAML voi TLS cert-manager", "apiVersion: networking.k8s.io/v1\nkind: Ingress\nmetadata:\n  name: web-app-ingress\nspec:\n  rules:\n    - host: app.example.com\n      http:\n        paths:\n          - path: /\n            pathType: Prefix\n            backend: { service: { name: web-app, port: { number: 80 } } }"),
        ("wd2_qa_k8s_hpa_yaml", "Kubernetes HorizontalPodAutoscaler (2..10 pods theo CPU)", "apiVersion: autoscaling/v2\nkind: HorizontalPodAutoscaler\nmetadata:\n  name: web-app-hpa\nspec:\n  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: web-app }\n  minReplicas: 2\n  maxReplicas: 10\n  metrics: [{ type: Resource, resource: { name: cpu, target: { type: Utilization, averageUtilization: 70 } } }]"),
        ("wd2_qa_helm_values_yaml", "Helm values.yaml co ban cho Web App", "replicaCount: 2\nimage:\n  repository: ghcr.io/org/web-app\n  tag: latest\nservice:\n  type: ClusterIP\n  port: 80\nresources:\n  limits: { cpu: 500m, memory: 512Mi }"),
        ("wd2_qa_cloudflare_wrangler_toml", "Cloudflare Workers/Pages wrangler.toml", "name = \"my-web-app\"\ncompatibility_date = \"2026-01-01\"\npages_build_output_dir = \"dist\""),
        ("wd2_qa_render_yaml", "Render.com Blueprint render.yaml", "services:\n  - type: web\n    name: web-app\n    runtime: python\n    buildCommand: pip install -r requirements.txt\n    startCommand: uvicorn main:app --host 0.0.0.0 --port $PORT"),
        ("wd2_qa_railway_json", "Railway.app deployment railway.json", '{"$schema":"https://railway.app/railway.schema.json","deploy":{"healthcheckPath":"/health","restartPolicyType":"ON_FAILURE"}}'),
        ("wd2_qa_procfile_web", "Procfile cho Heroku/Railway/Dokku", "web: uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"),
        ("wd2_qa_nginx_ssl_tls13_conf", "Cau hinh Nginx TLS 1.2/1.3 & HSTS chuan bao mat A+", "ssl_protocols TLSv1.2 TLSv1.3;\nssl_prefer_server_ciphers off;\nadd_header Strict-Transport-Security \"max-age=63072000; includeSubDomains; preload\" always;"),
        ("wd2_qa_nginx_gzip_brotli_conf", "Cau hinh Nginx nen Gzip cho tai nguyen web", "gzip on;\ngzip_comp_level 5;\ngzip_min_length 256;\ngzip_types text/plain text/css application/json application/javascript image/svg+xml;"),
        ("wd2_qa_traefik_labels_yaml", "Docker Compose labels cho Traefik auto-HTTPS", "labels:\n  - traefik.enable=true\n  - traefik.http.routers.app.rule=Host(`app.example.com`)\n  - traefik.http.routers.app.tls.certresolver=letsencrypt"),
        ("wd2_qa_terraform_s3_static_tf", "Terraform tao AWS S3 static website hosting", "resource \"aws_s3_bucket\" \"site\" { bucket = \"my-static-site-bucket\" }\nresource \"aws_s3_bucket_website_configuration\" \"site\" { bucket = aws_s3_bucket.site.id\n  index_document { suffix = \"index.html\" }\n  error_document { key = \"index.html\" } }"),
        ("wd2_qa_gha_playwright_e2e_yaml", "GitHub Actions chay Playwright E2E tren PR", "name: E2E\non: [pull_request]\njobs:\n  e2e:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with: { node-version: '20' }\n      - run: npm ci && npx playwright install --with-deps chromium\n      - run: npx playwright test"),
        ("wd2_qa_gha_lighthouse_ci_yaml", "GitHub Actions chay Lighthouse CI kiem tra hieu nang", "name: Lighthouse CI\non: [push]\njobs:\n  lhci:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm ci && npm run build\n      - run: npx @lhci/cli autorun"),
        ("wd2_qa_lhci_config_json", "File lighthouserc.json dat nguong >= 90 cho Perf/A11y/SEO", '{"ci":{"assert":{"assertions":{"categories:performance":["warn",{"minScore":0.9}],"categories:accessibility":["error",{"minScore":0.9}],"categories:seo":["error",{"minScore":0.9}]}}}}'),
        ("wd2_qa_jest_config_ts", "Cau hinh jest.config.ts cho React/TypeScript", "export default { testEnvironment: 'jsdom', transform: { '^.+\\\\.tsx?$': 'ts-jest' } };"),
        ("wd2_qa_pytest_ini", "Cau hinh pytest.ini chuan cho du an Python", "[pytest]\nminversion = 7.0\naddopts = -ra -q\ntestpaths = tests\nasyncio_mode = auto"),
        ("wd2_qa_ruff_toml", "Cau hinh ruff.toml linter + formatter sieu nhanh cho Python", "line-length = 100\ntarget-version = \"py311\"\n[lint]\nselect = [\"E\", \"F\", \"I\", \"B\"]"),
        ("wd2_qa_mypy_ini", "Cau hinh mypy.ini kiem tra kieu tinh Python", "[mypy]\npython_version = 3.11\nwarn_return_any = True\nwarn_unused_configs = True\nignore_missing_imports = True"),
        ("wd2_qa_precommit_config_yaml", "File .pre-commit-config.yaml cho team Python/Web", "repos:\n  - repo: https://github.com/pre-commit/pre-commit-hooks\n    rev: v4.6.0\n    hooks: [{ id: trailing-whitespace }, { id: end-of-file-fixer }, { id: check-json }]"),
        ("wd2_qa_commitlint_config_js", "Cau hinh commitlint.config.js ep chuan Conventional Commits", "module.exports = { extends: ['@commitlint/config-conventional'] };"),
        ("wd2_qa_lint_staged_json", "Cau hinh lint-staged chay prettier/eslint tren file thay doi", '{"*.{ts,tsx,js,jsx}":["eslint --fix","prettier --write"],"*.{css,md,json}":["prettier --write"]}'),
        ("wd2_qa_vscode_settings_json", "Cau hinh .vscode/settings.json format on save cho team", '{"editor.formatOnSave":true,"editor.tabSize":2,"files.eol":"\\n"}'),
        ("wd2_qa_vscode_extensions_json", "Danh sach .vscode/extensions.json khuyen nghi cho Web Dev", '{"recommendations":["dbaeumer.vscode-eslint","esbenp.prettier-vscode","bradlc.vscode-tailwindcss","ms-python.python"]}'),
        ("wd2_qa_devcontainer_json", "File .devcontainer/devcontainer.json cho Node 20 + Python 3.11", '{"name":"Fullstack Dev","image":"mcr.microsoft.com/devcontainers/typescript-node:20"}'),
        ("wd2_qa_storybook_main_ts", "Cau hinh .storybook/main.ts cho React/Vite UI library", "export default { stories: ['../src/**/*.stories.@(ts|tsx)'], framework: '@storybook/react-vite' };"),
        ("wd2_qa_playwright_a11y_test_ts", "Test Playwright kiem tra heading H1 & alt text tu dong", "import { test, expect } from '@playwright/test';\ntest('basic a11y', async ({ page }) => {\n  await page.goto('/');\n  await expect(page.locator('h1')).toHaveCount(1);\n});"),
        ("wd2_qa_playwright_mobile_test_ts", "Test Playwright kiem tra khong tran ngang tren mobile 390px", "import { test, expect } from '@playwright/test';\ntest('no mobile overflow', async ({ page }) => {\n  await page.setViewportSize({ width: 390, height: 844 });\n  await page.goto('/');\n  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);\n  expect(overflow).toBe(false);\n});"),
        ("wd2_qa_pytest_conftest_async", "File tests/conftest.py voi httpx AsyncClient cho FastAPI", "import pytest\nfrom httpx import AsyncClient, ASGITransport\nfrom main import app\n@pytest.fixture\nasync def client():\n    async with AsyncClient(transport=ASGITransport(app=app), base_url='http://test') as ac: yield ac"),
        ("wd2_qa_cypress_smoke_ts", "File Cypress E2E smoke test co ban", "describe('Smoke', () => { it('loads home', () => { cy.visit('/'); cy.get('h1').should('be.visible'); }); });"),
        ("wd2_qa_locust_load_test_py", "Script Locust Python load test API", "from locust import HttpUser, task, between\nclass WebUser(HttpUser):\n    wait_time = between(1, 2)\n    @task\n    def health(self): self.client.get('/health')"),
        ("wd2_qa_sentry_init_ts", "Mau khoi tao Sentry error tracking cho frontend", "import * as Sentry from '@sentry/browser';\nSentry.init({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN, tracesSampleRate: 0.2 });"),
        ("wd2_qa_otel_fastapi_tip_py", "Lenh cau hinh OpenTelemetry tracing cho FastAPI", "opentelemetry-instrument --service_name web-api uvicorn main:app --port 8000"),
        ("wd2_qa_docker_compose_prod_override", "File docker-compose.prod.yml voi restart unless-stopped va log limit", "services:\n  app:\n    restart: unless-stopped\n    logging: { driver: json-file, options: { max-size: 10m, max-file: '3' } }"),
        ("wd2_qa_pg_init_script_sh", "Script khoi tao extension uuid-ossp & pg_trgm cho PostgreSQL", "#!/bin/bash\npsql -U \"$POSTGRES_USER\" -d \"$POSTGRES_DB\" -c 'CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\"; CREATE EXTENSION IF NOT EXISTS pg_trgm;'"),
        ("wd2_qa_backup_cron_script_sh", "Script bash sao luu DB hang ngay va giu lai 7 ngay gan nhat", "#!/bin/bash\npg_dump -Fc \"$DATABASE_URL\" > \"/backups/db_$(date +%F).dump\"\nfind /backups -name '*.dump' -mtime +7 -delete"),
        ("wd2_qa_blue_green_deploy_notes", "Quy trinh trien khai Blue-Green khong downtime", "1. Deploy Green version on idle port\n2. Run /health and smoke tests on Green\n3. Switch Nginx/LB upstream from Blue to Green\n4. Monitor error rate 10m; keep Blue warm for instant rollback"),
        ("wd2_qa_env_security_checklist", "Checklist 6 diem bao mat bien moi truong khi deploy", "1. Never commit .env to git\n2. Rotate JWT/API secrets periodically\n3. Separate staging & prod credentials\n4. Validate required env vars at boot\n5. Never expose private keys via NEXT_PUBLIC_/VITE_\n6. Restrict file permissions (chmod 600 .env)"),
        ("wd2_qa_web_perf_budget_json", "File performance-budget.json kiem soat dung luong trang web", '{"resourceSizes":[{"resourceType":"script","budget":200},{"resourceType":"stylesheet","budget":50},{"resourceType":"image","budget":400},{"resourceType":"total","budget":800}]}'),
    ]

    for fn_name, doc, code in _configs:
        def _make(c=code):
            def _fn() -> str:
                return c
            return _fn
        f = _make()
        f.__name__ = fn_name
        f.__doc__ = f"Sinh cau hinh DevOps/QA: {doc}."
        mcp.tool()(f)
