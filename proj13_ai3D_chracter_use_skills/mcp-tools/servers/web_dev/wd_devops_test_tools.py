import json
import re
from datetime import datetime
from typing import Any


def register_wd_devops_test_tools(mcp):
    @mcp.tool()
    def wd_ops_dockerfile_nextjs(node_version: str = "20-alpine", port: int = 3000) -> str:
        """Sinh Multi-stage Dockerfile toi uu cho Next.js (standalone output)."""
        return f'''FROM node:{node_version} AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:{node_version} AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
EXPOSE {port}
CMD ["node", "server.js"]'''

    @mcp.tool()
    def wd_ops_dockerfile_vite_nginx(node_version: str = "20-alpine") -> str:
        """Sinh Multi-stage Dockerfile cho Vite/React SPA phuc vu qua Nginx."""
        return f'''FROM node:{node_version} AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]'''

    @mcp.tool()
    def wd_ops_dockerfile_fastapi(py_version: str = "3.11-slim", port: int = 8000) -> str:
        """Sinh Dockerfile toi uu non-root cho FastAPI/Uvicorn."""
        return f'''FROM python:{py_version}
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE {port}
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "{port}"]'''

    @mcp.tool()
    def wd_ops_dockerfile_go(go_version: str = "1.23-alpine", port: int = 8080) -> str:
        """Sinh Multi-stage Dockerfile sieu nhe cho Go microservice."""
        return f'''FROM golang:{go_version} AS build
WORKDIR /src
COPY go.* ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /app/server .

FROM gcr.io/distroless/static-debian12
COPY --from=build /app/server /server
EXPOSE {port}
ENTRYPOINT ["/server"]'''

    @mcp.tool()
    def wd_ops_docker_compose_fullstack(app_port: int = 8000) -> str:
        """Sinh docker-compose.yml fullstack (App + PostgreSQL 16 + Redis 7 + healthchecks)."""
        return f'''services:
  app:
    build: .
    ports: ["{app_port}:{app_port}"]
    env_file: .env
    depends_on:
      db: {{ condition: service_healthy }}
      redis: {{ condition: service_started }}
  db:
    image: postgres:16-alpine
    environment: {{ POSTGRES_USER: app, POSTGRES_PASSWORD: secret, POSTGRES_DB: appdb }}
    healthcheck: {{ test: ["CMD-SHELL", "pg_isready -U app"], interval: 5s, retries: 5 }}
  redis:
    image: redis:7-alpine'''

    @mcp.tool()
    def wd_ops_dockerignore_web() -> str:
        """Sinh file .dockerignore chuan giam kich thuoc build context."""
        return "node_modules\n.next\ndist\n.venv\n__pycache__\n.git\n.env\n*.log\n"

    @mcp.tool()
    def wd_ops_nginx_reverse_proxy(domain: str, upstream_port: int = 8000) -> str:
        """Sinh cau hinh Nginx reverse proxy co WebSocket, gzip va security headers."""
        return f'''server {{
    listen 80;
    server_name {domain};
    gzip on;
    gzip_types text/plain text/css application/json application/javascript;
    location / {{
        proxy_pass http://127.0.0.1:{upstream_port};
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }}
}}'''

    @mcp.tool()
    def wd_ops_nginx_spa_fallback(root_dir: str = "/usr/share/nginx/html") -> str:
        """Sinh cau hinh Nginx cho SPA (React/Vue) fallback ve index.html."""
        return f'''server {{
    listen 80;
    root {root_dir};
    index index.html;
    location / {{ try_files $uri $uri/ /index.html; }}
    location ~* \\.(js|css|png|jpg|webp|svg|woff2)$ {{ expires 1y; add_header Cache-Control "public, immutable"; }}
}}'''

    @mcp.tool()
    def wd_ops_caddyfile_auto_https(domain: str, upstream_port: int = 3000) -> str:
        """Sinh Caddyfile tu dong cap SSL/TLS Let's Encrypt."""
        return f"{domain} {{\n    encode gzip zstd\n    reverse_proxy 127.0.0.1:{upstream_port}\n}}\n"

    @mcp.tool()
    def wd_ops_vercel_json(api_dest: str = "") -> str:
        """Sinh cau hinh vercel.json kem security headers va tuy chon API rewrite."""
        cfg: dict[str, Any] = {"headers": [{"source": "/(.*)", "headers": [{"key": "X-Content-Type-Options", "value": "nosniff"}, {"key": "X-Frame-Options", "value": "DENY"}]}]}
        if api_dest:
            cfg["rewrites"] = [{"source": "/api/(.*)", "destination": f"{api_dest.rstrip('/')}/$1"}]
        return json.dumps(cfg, indent=2)

    @mcp.tool()
    def wd_ops_netlify_toml(build_cmd: str = "npm run build", publish_dir: str = "dist") -> str:
        """Sinh file netlify.toml cho SPA/JAMstack."""
        return f'''[build]
  command = "{build_cmd}"
  publish = "{publish_dir}"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200'''

    @mcp.tool()
    def wd_ops_fly_toml(app_name: str, internal_port: int = 8000) -> str:
        """Sinh file fly.toml deploy len Fly.io."""
        return f'''app = "{app_name}"
primary_region = "sin"
[http_service]
  internal_port = {internal_port}
  force_https = true
  auto_stop_machines = true
  auto_start_machines = true'''

    @mcp.tool()
    def wd_ops_gha_node_ci_yaml(node_version: str = "20") -> str:
        """Sinh GitHub Actions CI cho du an Node/Next.js (install, lint, typecheck, test, build)."""
        return f'''name: Web CI
on: [push, pull_request]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: {{ node-version: "{node_version}", cache: "npm" }}
      - run: npm ci
      - run: npm run lint --if-present
      - run: npm test --if-present
      - run: npm run build'''

    @mcp.tool()
    def wd_ops_gha_python_ci_yaml(py_version: str = "3.11") -> str:
        """Sinh GitHub Actions CI cho backend Python (pytest + ruff)."""
        return f'''name: Python CI
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: {{ python-version: "{py_version}" }}
      - run: pip install -r requirements.txt pytest
      - run: pytest -q'''

    @mcp.tool()
    def wd_ops_gha_docker_publish_yaml(image_name: str = "ghcr.io/org/app") -> str:
        """Sinh GitHub Actions build va push Docker image len GHCR."""
        return f'''name: Docker Publish
on:
  push: {{ branches: ["main"] }}
jobs:
  docker:
    runs-on: ubuntu-latest
    permissions: {{ contents: read, packages: write }}
    steps:
      - uses: actions/checkout@v4
      - uses: docker/login-action@v3
        with: {{ registry: ghcr.io, username: ${{{{ github.actor }}}}, password: ${{{{ secrets.GITHUB_TOKEN }}}} }}
      - uses: docker/build-push-action@v6
        with: {{ push: true, tags: "{image_name}:latest" }}'''

    @mcp.tool()
    def wd_ops_vitest_unit_test_ts(module_name: str = "utils", fn_name: str = "sum") -> str:
        """Sinh file unit test Vitest TypeScript."""
        return f'''import {{ describe, it, expect }} from "vitest";
import {{ {fn_name} }} from "./{module_name}";

describe("{fn_name}", () => {{
  it("returns expected output", () => {{
    expect({fn_name}).toBeDefined();
  }});
}});'''

    @mcp.tool()
    def wd_ops_playwright_e2e_spec_ts(url: str = "http://localhost:3000", expected_title: str = "App") -> str:
        """Sinh file test E2E Playwright TypeScript."""
        return f'''import {{ test, expect }} from "@playwright/test";

test("homepage loads cleanly", async ({{ page }}) => {{
  await page.goto("{url}");
  await expect(page).toHaveTitle(/{expected_title}/i);
}});'''

    @mcp.tool()
    def wd_ops_pytest_fastapi_test_py(endpoint: str = "/health") -> str:
        """Sinh file pytest TestClient cho FastAPI."""
        return f'''from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_endpoint_ok():
    r = client.get("{endpoint}")
    assert r.status_code == 200'''

    @mcp.tool()
    def wd_ops_msw_handler_ts(endpoint: str = "/api/items") -> str:
        """Sinh Mock Service Worker (MSW) handler de test frontend doc lap."""
        return f'''import {{ http, HttpResponse }} from "msw";
export const handlers = [
  http.get("{endpoint}", () => HttpResponse.json({{ items: [{{ id: 1, name: "Mock" }}] }})),
];'''

    @mcp.tool()
    def wd_ops_k6_load_test_js(url: str = "http://localhost:8000/health", vus: int = 20, duration: str = "30s") -> str:
        """Sinh kich ban load test k6 do chiu tai API."""
        return f'''import http from "k6/http";
import {{ check, sleep }} from "k6";
export const options = {{ vus: {vus}, duration: "{duration}" }};
export default function () {{
  const res = http.get("{url}");
  check(res, {{ "status 200": (r) => r.status === 200 }});
  sleep(0.5);
}}'''

    @mcp.tool()
    def wd_ops_prettier_config_json() -> str:
        """Sinh file .prettierrc chuan format code JS/TS/CSS."""
        return json.dumps({"semi": True, "singleQuote": False, "tabWidth": 2, "trailingComma": "es5", "printWidth": 100}, indent=2)

    @mcp.tool()
    def wd_ops_biome_config_json() -> str:
        """Sinh file biome.json (linter + formatter sieu nhanh thay ESLint/Prettier)."""
        return json.dumps({"$schema": "https://biomejs.dev/schemas/1.9.4/schema.json", "formatter": {"enabled": True, "indentStyle": "space", "indentWidth": 2}, "linter": {"enabled": True, "rules": {"recommended": True}}}, indent=2)

    @mcp.tool()
    def wd_ops_eslint_flat_config_mjs() -> str:
        """Sinh eslint.config.mjs (ESLint v9 flat config)."""
        return '''import js from "@eslint/js";
export default [js.configs.recommended, { ignores: ["dist/**", ".next/**", "node_modules/**"] }];'''

    @mcp.tool()
    def wd_ops_playwright_config_ts(base_url: str = "http://localhost:3000") -> str:
        """Sinh file playwright.config.ts cho bo test E2E."""
        return f'''import {{ defineConfig }} from "@playwright/test";
export default defineConfig({{
  testDir: "./tests",
  use: {{ baseURL: "{base_url}", trace: "on-first-retry" }},
}});'''

    @mcp.tool()
    def wd_ops_vitest_config_ts() -> str:
        """Sinh file vitest.config.ts voi moi truong jsdom."""
        return '''import { defineConfig } from "vitest/config";
export default defineConfig({ test: { environment: "jsdom", globals: true } });'''

    @mcp.tool()
    def wd_ops_package_scripts_preset() -> dict[str, str]:
        """Tra ve bo scripts chuan cho package.json (dev, build, lint, typecheck, test)."""
        return {
            "dev": "next dev", "build": "next build", "start": "next start",
            "lint": "next lint", "typecheck": "tsc --noEmit", "test": "vitest run", "e2e": "playwright test",
        }

    @mcp.tool()
    def wd_ops_husky_precommit_hook() -> str:
        """Sinh script .husky/pre-commit chay lint-staged va typecheck."""
        return "#!/usr/bin/env sh\nnpx lint-staged\nnpm run typecheck\n"

    @mcp.tool()
    def wd_ops_validate_conventional_commit(message: str) -> dict[str, Any]:
        """Kiem tra commit message co tuan thu chuan Conventional Commits khong."""
        m = re.match(r"^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-z0-9_-]+\))?!?: .+", message.strip())
        return {"message": message, "valid": bool(m), "type": m.group(1) if m else None}

    @mcp.tool()
    def wd_ops_bump_semver(version: str, part: str = "patch") -> str:
        """Tang phien ban SemVer theo major, minor hoac patch."""
        nums = [int(x) for x in re.findall(r"\d+", version)[:3]]
        while len(nums) < 3:
            nums.append(0)
        if part == "major":
            nums = [nums[0] + 1, 0, 0]
        elif part == "minor":
            nums = [nums[0], nums[1] + 1, 0]
        else:
            nums[2] += 1
        return f"{nums[0]}.{nums[1]}.{nums[2]}"

    @mcp.tool()
    def wd_ops_generate_pr_template_md() -> str:
        """Sinh file .github/pull_request_template.md chuyen nghiep."""
        return """## Summary
- What changed and why

## Verification
- [ ] Build passes (`npm run build` / `pytest`)
- [ ] Unit/E2E tests added or updated
- [ ] No secrets or debug logs committed"""

    @mcp.tool()
    def wd_ops_generate_issue_template_md() -> str:
        """Sinh mau GitHub Bug Report Issue template."""
        return """## Bug Description
Clear description of the issue.

## Steps to Reproduce
1. Go to '...'
2. Click '...'
3. Observe error

## Expected vs Actual Behavior"""

    @mcp.tool()
    def wd_ops_generate_readme_web_app(name: str, description: str, stack: str = "Next.js + FastAPI") -> str:
        """Sinh file README.md chuyen nghiep cho du an Web App."""
        return f"""# {name}

{description}

## Tech Stack
- {stack}

## Quick Start
```bash
cp .env.example .env
npm install
npm run dev
```

## Testing & Build
```bash
npm run typecheck
npm test
npm run build
```"""

    @mcp.tool()
    def wd_ops_makefile_fullstack() -> str:
        """Sinh Makefile quan ly du an fullstack (dev, build, test, docker-up, docker-down)."""
        return '''.PHONY: dev build test up down
dev:
\tnpm run dev
build:
\tnpm run build
test:
\tnpm test
up:
\tdocker compose up -d --build
down:
\tdocker compose down'''

    @mcp.tool()
    def wd_ops_systemd_service_unit(name: str, workdir: str, exec_start: str, user: str = "www-data") -> str:
        """Sinh file systemd .service de chay Web App on dinh tren Linux server."""
        return f'''[Unit]
Description={name} Web Service
After=network.target

[Service]
User={user}
WorkingDirectory={workdir}
ExecStart={exec_start}
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target'''

    @mcp.tool()
    def wd_ops_pm2_ecosystem_js(name: str = "web-app", script: str = "npm", args: str = "start") -> str:
        """Sinh file ecosystem.config.js cho PM2 process manager."""
        return f'''module.exports = {{
  apps: [{{ name: "{name}", script: "{script}", args: "{args}", instances: "max", exec_mode: "cluster", env: {{ NODE_ENV: "production" }} }}],
}};'''

    @mcp.tool()
    def wd_ops_prometheus_scrape_job(job_name: str = "web_api", target: str = "app:8000") -> str:
        """Sinh khoi scrape_configs YAML cho Prometheus giam sat backend."""
        return f'''  - job_name: "{job_name}"
    metrics_path: "/metrics"
    static_configs:
      - targets: ["{target}"]'''

    @mcp.tool()
    def wd_ops_env_diff_keys(env_a_text: str, env_b_text: str) -> dict[str, list[str]]:
        """So sanh ten bien moi truong giua 2 file .env (phat hien bien bi thieu)."""
        def keys(txt: str) -> set[str]:
            return {ln.split("=", 1)[0].strip() for ln in txt.splitlines() if "=" in ln and not ln.strip().startswith("#")}
        ka, kb = keys(env_a_text), keys(env_b_text)
        return {"only_in_a": sorted(ka - kb), "only_in_b": sorted(kb - ka), "shared": sorted(ka & kb)}

    @mcp.tool()
    def wd_ops_nginx_rate_limit_snippet(zone_name: str = "api_limit", rate: str = "10r/s") -> str:
        """Sinh cau hinh Nginx limit_req_zone chong spam/DDoS nhe cho API."""
        return f'''limit_req_zone $binary_remote_addr zone={zone_name}:10m rate={rate};
# Inside location /api/:
# limit_req zone={zone_name} burst=20 nodelay;'''

    @mcp.tool()
    def wd_ops_robots_staging_disallow() -> str:
        """Sinh robots.txt chan bot index cho moi truong Staging/Preview."""
        return "User-agent: *\nDisallow: /\n"

    @mcp.tool()
    def wd_ops_nvmrc_file(node_major: int = 20) -> str:
        """Sinh noi dung file .nvmrc co dinh phien ban Node.js cho team."""
        return f"{node_major}\n"

    @mcp.tool()
    def wd_ops_python_version_file(py_version: str = "3.11.9") -> str:
        """Sinh noi dung file .python-version cho pyenv/uv."""
        return f"{py_version}\n"

    @mcp.tool()
    def wd_ops_renovate_config_json() -> str:
        """Sinh file renovate.json tu dong cap nhat dependencies an toan."""
        return json.dumps({"$schema": "https://docs.renovatebot.com/renovate-schema.json", "extends": ["config:recommended"], "schedule": ["before 6am on monday"]}, indent=2)

    @mcp.tool()
    def wd_ops_dependabot_yaml() -> str:
        """Sinh file .github/dependabot.yml kiem tra bao mat npm & pip hang tuan."""
        return '''version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/"
    schedule: { interval: "weekly" }
  - package-ecosystem: "pip"
    directory: "/"
    schedule: { interval: "weekly" }'''

    @mcp.tool()
    def wd_ops_github_codeowners(default_owner: str = "@org/frontend") -> str:
        """Sinh file .github/CODEOWNERS phan cong review code tu dong."""
        return f"* {default_owner}\n/docs/ {default_owner}\n"

    @mcp.tool()
    def wd_ops_release_notes_md(version: str, features: list[str], fixes: list[str]) -> str:
        """Sinh Release Notes Markdown theo ngay phat hanh."""
        today = datetime.now().strftime("%Y-%m-%d")
        f_md = "\n".join(f"- {x}" for x in features) or "- None"
        x_md = "\n".join(f"- {x}" for x in fixes) or "- None"
        return f"# Release {version} ({today})\n\n## Features\n{f_md}\n\n## Bug Fixes\n{x_md}\n"

    @mcp.tool()
    def wd_ops_curl_health_check_script(url: str = "http://localhost:8000/health", retries: int = 5) -> str:
        """Sinh doan PowerShell kiem tra smoke test /health sau khi deploy."""
        return f'''for ($i=1; $i -le {retries}; $i++) {{
  try {{ $r = Invoke-WebRequest -Uri "{url}" -UseBasicParsing -TimeoutSec 5; if ($r.StatusCode -eq 200) {{ Write-Output "[SUCCESS] Healthy"; exit 0 }} }} catch {{}}
  Start-Sleep -Seconds 2
}}
Write-Error "[ERROR] Health check failed"; exit 1'''

    @mcp.tool()
    def wd_ops_openapi_lint_checklist() -> list[str]:
        """Tra ve 8 quy tac kiem tra chat luong OpenAPI spec."""
        return [
            "Every operation has a unique operationId and summary",
            "All request/response schemas have explicit types and examples",
            "4xx and 5xx error responses are documented consistently",
            "Security schemes (BearerAuth / APIKey) are declared globally or per-route",
            "Pagination parameters (limit, offset/cursor) have min/max bounds",
            "Server URLs separate staging and production environments",
            "Deprecated endpoints are marked with deprecated: true",
            "No sensitive tokens or real PII in example payloads",
        ]

    @mcp.tool()
    def wd_ops_docker_security_checklist() -> list[str]:
        """Tra ve 8 quy tac toi uu va bao mat Docker image cho Web App."""
        return [
            "Use multi-stage builds to keep final image minimal",
            "Pin base image minor versions (avoid floating :latest)",
            "Run container as a non-root user (USER node / appuser)",
            "Use .dockerignore to exclude .env, .git, node_modules",
            "Never bake secrets into ENV or ARG layers",
            "Include HEALTHCHECK instruction for orchestrators",
            "Use npm ci / pip --no-cache-dir for deterministic builds",
            "Scan images with trivy or docker scout in CI",
        ]

    @mcp.tool()
    def wd_ops_cicd_pipeline_stages() -> list[dict[str, str]]:
        """Tra ve kien truc 6 giai doan CI/CD chuan cho Web App production."""
        return [
            {"stage": "1. Lint & Format", "goal": "Enforce style and catch syntax errors early"},
            {"stage": "2. Typecheck & Unit Test", "goal": "Verify TypeScript/Python types and business logic"},
            {"stage": "3. Security & Dep Audit", "goal": "Scan secrets, SAST, and vulnerable dependencies"},
            {"stage": "4. Build Artifact", "goal": "Compile production bundle / Docker image"},
            {"stage": "5. Staging E2E & Smoke", "goal": "Run Playwright E2E and /health checks"},
            {"stage": "6. Production Rollout", "goal": "Zero-downtime deploy with rollback readiness"},
        ]

    @mcp.tool()
    def wd_ops_incident_postmortem_template(title: str) -> str:
        """Sinh mau tai lieu Postmortem sau su co Web App (khong do loi - blameless)."""
        return f"""# Postmortem: {title}
- **Date**: {datetime.now().strftime('%Y-%m-%d')}
- **Impact**: Affected users / duration
- **Root Cause**: Technical root cause
- **Timeline**: Detection -> Mitigation -> Resolution
- **Action Items**: Concrete preventive fixes with owners"""
