import base64
import configparser
import csv
import hashlib
import hmac
import json
import os
import py_compile
import secrets
import sqlite3
import subprocess
import time
from typing import Any
import requests
from code_tools import SKIP_DIRS


def _b64u_enc(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64u_dec(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def register_backend_devops_tools(mcp):
    @mcp.tool()
    def web_generate_openapi_stub(output_path: str, title: str = "My API", paths: list[str] | None = None) -> str:
        """Sinh nhanh file openapi.json (OpenAPI 3.0) tu danh sach endpoint."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        path_dict = {}
        for p in (paths or ["/health", "/api/items"]):
            path_dict[p] = {"get": {"summary": f"GET {p}", "responses": {"200": {"description": "OK"}}}}
        spec = {"openapi": "3.0.3", "info": {"title": title, "version": "1.0.0"}, "paths": path_dict}
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(spec, f, ensure_ascii=False, indent=2)
        return f"Da tao OpenAPI spec tai: {dst}"

    @mcp.tool()
    def web_parse_openapi_spec(file_path: str) -> dict:
        """Doc file openapi.json va liet ke toan bo paths, HTTP methods va summary."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8") as f:
            spec = json.load(f)
        endpoints = []
        for path, methods in spec.get("paths", {}).items():
            if not isinstance(methods, dict):
                continue
            for method, detail in methods.items():
                endpoints.append({
                    "method": method.upper(),
                    "path": path,
                    "summary": detail.get("summary", "") if isinstance(detail, dict) else "",
                })
        return {"title": spec.get("info", {}).get("title", ""), "version": spec.get("info", {}).get("version", ""), "endpoints": endpoints}

    @mcp.tool()
    def web_generate_curl_command(
        url: str,
        method: str = "GET",
        headers: dict[str, str] | None = None,
        json_body: dict[str, Any] | None = None,
    ) -> str:
        """Tao nhanh lenh curl chuan tu URL, method, headers va JSON body."""
        parts = [f"curl -X {method.upper()}"]
        for k, v in (headers or {}).items():
            parts.append(f'-H "{k}: {v}"')
        if json_body is not None:
            parts.append('-H "Content-Type: application/json"')
            parts.append(f"-d '{json.dumps(json_body, ensure_ascii=False)}'")
        parts.append(f'"{url}"')
        return " ".join(parts)

    @mcp.tool()
    def web_test_cors_preflight(url: str, origin: str = "http://localhost:3000", method: str = "POST") -> dict:
        """Gui request OPTIONS kiem tra cau hinh CORS cua mot API endpoint."""
        resp = requests.options(
            url,
            headers={"Origin": origin, "Access-Control-Request-Method": method.upper()},
            timeout=15,
        )
        return {
            "status_code": resp.status_code,
            "allow_origin": resp.headers.get("Access-Control-Allow-Origin", "(MISSING)"),
            "allow_methods": resp.headers.get("Access-Control-Allow-Methods", "(MISSING)"),
            "allow_headers": resp.headers.get("Access-Control-Allow-Headers", "(MISSING)"),
        }

    @mcp.tool()
    def web_benchmark_post_api(url: str, json_body: dict[str, Any], runs: int = 3) -> dict:
        """Do latency (min/avg/max ms) cho mot POST API voi JSON payload mau."""
        n = max(1, min(runs, 10))
        times = []
        statuses = []
        for _ in range(n):
            t0 = time.perf_counter()
            r = requests.post(url, json=json_body, timeout=20)
            times.append(round((time.perf_counter() - t0) * 1000, 1))
            statuses.append(r.status_code)
        return {"url": url, "runs": n, "statuses": statuses, "min_ms": min(times), "avg_ms": round(sum(times) / len(times), 1), "max_ms": max(times)}

    @mcp.tool()
    def web_diff_json_files(file_a: str, file_b: str) -> dict:
        """So sanh 2 file JSON object theo key/value (tim key them, xoa, hoac doi gia tri)."""
        with open(os.path.abspath(os.path.expanduser(file_a)), "r", encoding="utf-8") as fa:
            a = json.load(fa)
        with open(os.path.abspath(os.path.expanduser(file_b)), "r", encoding="utf-8") as fb:
            b = json.load(fb)
        if not isinstance(a, dict) or not isinstance(b, dict):
            return {"equal": a == b}
        ka, kb = set(a.keys()), set(b.keys())
        return {
            "added": sorted(kb - ka),
            "removed": sorted(ka - kb),
            "changed": sorted(k for k in (ka & kb) if a[k] != b[k]),
        }

    @mcp.tool()
    def web_merge_json_files(file_a: str, file_b: str, output_path: str) -> str:
        """Gop 2 file JSON object (file_b ghi de key trung cua file_a) ra file moi."""
        with open(os.path.abspath(os.path.expanduser(file_a)), "r", encoding="utf-8") as fa:
            a = json.load(fa)
        with open(os.path.abspath(os.path.expanduser(file_b)), "r", encoding="utf-8") as fb:
            b = json.load(fb)
        if not isinstance(a, dict) or not isinstance(b, dict):
            raise ValueError("Ca 2 file JSON phai la object.")
        merged = {**a, **b}
        dst = os.path.abspath(os.path.expanduser(output_path))
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(merged, f, ensure_ascii=False, indent=2)
        return f"Da gop JSON ({len(merged)} keys) vao: {dst}"

    @mcp.tool()
    def web_query_json_path(file_path: str, dot_path: str) -> Any:
        """Trich xuat gia tri trong file JSON theo duong dan cham (VD: 'servers.pc.command')."""
        with open(os.path.abspath(os.path.expanduser(file_path)), "r", encoding="utf-8") as f:
            curr: Any = json.load(f)
        for part in dot_path.split("."):
            if isinstance(curr, dict) and part in curr:
                curr = curr[part]
            elif isinstance(curr, list) and part.isdigit():
                curr = curr[int(part)]
            else:
                raise KeyError(f"Khong tim thay key '{part}' trong duong dan '{dot_path}'.")
        return curr

    @mcp.tool()
    def web_validate_env_file(env_path: str = ".env") -> dict:
        """Kiem tra cu phap file .env (phat hien dong sai cu phap, trung key, key de trong gia tri)."""
        target = os.path.abspath(os.path.expanduser(env_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        seen: set[str] = set()
        duplicates = []
        empty_values = []
        invalid_lines = []
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            for lineno, raw in enumerate(f, start=1):
                s = raw.strip()
                if not s or s.startswith("#"):
                    continue
                if "=" not in s:
                    invalid_lines.append(lineno)
                    continue
                k, v = s.split("=", 1)
                k = k.strip()
                if k in seen:
                    duplicates.append(k)
                seen.add(k)
                if not v.strip():
                    empty_values.append(k)
        return {"total_keys": len(seen), "duplicates": duplicates, "empty_values": empty_values, "invalid_lines": invalid_lines}

    @mcp.tool()
    def web_generate_jwt_hs256(payload: dict[str, Any], secret: str, expires_in_seconds: int = 3600) -> str:
        """Tao nhanh JWT token ky bang HS256 (tien test API xac thuc cuc bo)."""
        header = {"alg": "HS256", "typ": "JWT"}
        body = dict(payload)
        now = int(time.time())
        body.setdefault("iat", now)
        body.setdefault("exp", now + expires_in_seconds)
        signing_input = f"{_b64u_enc(json.dumps(header).encode())}.{_b64u_enc(json.dumps(body).encode())}"
        sig = hmac.new(secret.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256).digest()
        return f"{signing_input}.{_b64u_enc(sig)}"

    @mcp.tool()
    def web_verify_jwt_hs256(token: str, secret: str) -> dict:
        """Xac thuc chu ky va kiem tra han exp cua JWT HS256."""
        parts = token.strip().split(".")
        if len(parts) != 3:
            return {"valid": False, "error": "JWT khong dung 3 phan."}
        signing_input = f"{parts[0]}.{parts[1]}"
        expected = _b64u_enc(hmac.new(secret.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256).digest())
        sig_ok = hmac.compare_digest(expected, parts[2])
        payload = json.loads(_b64u_dec(parts[1]).decode("utf-8"))
        exp = payload.get("exp")
        expired = isinstance(exp, (int, float)) and time.time() > exp
        return {"valid": sig_ok and not expired, "signature_valid": sig_ok, "expired": expired, "payload": payload}

    @mcp.tool()
    def web_generate_password_hash(password: str, iterations: int = 100000) -> dict:
        """Tao hash mat khau an toan bang PBKDF2-HMAC-SHA256 kem salt ngau nhien."""
        salt = secrets.token_hex(16)
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations)
        return {"algorithm": "pbkdf2_hmac_sha256", "iterations": iterations, "salt": salt, "hash": dk.hex()}

    @mcp.tool()
    def web_sqlite_list_tables(db_path: str) -> list[dict]:
        """Liet ke toan bo bang, so dong va schema trong file SQLite."""
        target = os.path.abspath(os.path.expanduser(db_path))
        conn = sqlite3.connect(f"file:{target}?mode=ro", uri=True)
        try:
            tables = conn.execute("SELECT name, sql FROM sqlite_master WHERE type='table' ORDER BY name").fetchall()
            out = []
            for name, sql in tables:
                cnt = conn.execute(f'SELECT COUNT(*) FROM "{name}"').fetchone()[0]
                out.append({"table": name, "row_count": cnt, "schema": sql})
            return out
        finally:
            conn.close()

    @mcp.tool()
    def web_sqlite_export_table_csv(db_path: str, table_name: str, csv_path: str, max_rows: int = 5000) -> str:
        """Xuat mot bang trong co so du lieu SQLite ra file CSV."""
        src = os.path.abspath(os.path.expanduser(db_path))
        dst = os.path.abspath(os.path.expanduser(csv_path))
        conn = sqlite3.connect(f"file:{src}?mode=ro", uri=True)
        try:
            cur = conn.execute(f'SELECT * FROM "{table_name}" LIMIT ?', (max_rows,))
            cols = [d[0] for d in cur.description]
            rows = cur.fetchall()
        finally:
            conn.close()
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(dst, "w", encoding="utf-8", newline="") as f:
            w = csv.writer(f)
            w.writerow(cols)
            w.writerows(rows)
        return f"Da xuat {len(rows)} dong tu bang '{table_name}' sang {dst}."

    @mcp.tool()
    def web_git_recent_commits(project_dir: str = ".", limit: int = 15) -> list[dict]:
        """Xem danh sach N commit gan nhat trong repo Git kem hash, tac gia, ngay va tieu de."""
        cwd = os.path.abspath(os.path.expanduser(project_dir))
        c = subprocess.run(
            ["git", "log", f"-n{max(1, min(limit, 50))}", "--pretty=format:%h|%an|%ad|%s", "--date=short"],
            cwd=cwd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
        )
        out = []
        for line in c.stdout.splitlines():
            parts = line.split("|", 3)
            if len(parts) == 4:
                out.append({"hash": parts[0], "author": parts[1], "date": parts[2], "subject": parts[3]})
        return out

    @mcp.tool()
    def web_git_file_history(project_dir: str, file_path: str, limit: int = 15) -> list[str]:
        """Xem lich su commit chinh sua cua 1 file cu the trong repo Git."""
        cwd = os.path.abspath(os.path.expanduser(project_dir))
        c = subprocess.run(
            ["git", "log", f"-n{max(1, min(limit, 50))}", "--oneline", "--", file_path],
            cwd=cwd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
        )
        return [ln.strip() for ln in c.stdout.splitlines() if ln.strip()]

    @mcp.tool()
    def web_git_changed_files(project_dir: str = ".") -> dict:
        """Liet ke danh sach file dang thay doi (staged, unstaged, untracked) trong repo Git."""
        cwd = os.path.abspath(os.path.expanduser(project_dir))
        c = subprocess.run(["git", "status", "--porcelain"], cwd=cwd, capture_output=True, text=True, timeout=15)
        staged, unstaged, untracked = [], [], []
        for line in c.stdout.splitlines():
            if len(line) < 4:
                continue
            code, path = line[:2], line[3:]
            if code == "??":
                untracked.append(path)
            else:
                if code[0] != " ":
                    staged.append(path)
                if code[1] != " ":
                    unstaged.append(path)
        return {"staged": staged, "unstaged": unstaged, "untracked": untracked}

    @mcp.tool()
    def web_check_python_syntax_dir(directory: str = ".") -> dict:
        """Kiem tra loi cu phap (py_compile) cho toan bo file .py trong mot thu muc."""
        root = os.path.abspath(os.path.expanduser(directory))
        checked = 0
        errors = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith(".py"):
                    continue
                full = os.path.join(curr, name)
                checked += 1
                try:
                    py_compile.compile(full, doraise=True)
                except py_compile.PyCompileError as exc:
                    errors.append({"file": os.path.relpath(full, root), "error": str(exc)})
        return {"checked_files": checked, "error_count": len(errors), "errors": errors}

    @mcp.tool()
    def web_list_python_packages(project_dir: str = ".", filter_name: str = "") -> list[str]:
        """Liet ke danh sach thu vien Python da cai trong .venv cua du an."""
        cwd = os.path.abspath(os.path.expanduser(project_dir))
        pip_bin = os.path.join(cwd, ".venv", "Scripts", "pip.exe")
        cmd = [pip_bin if os.path.isfile(pip_bin) else "pip", "freeze"]
        c = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=20)
        pkgs = [ln.strip() for ln in c.stdout.splitlines() if ln.strip()]
        if filter_name.strip():
            flt = filter_name.strip().lower()
            pkgs = [p for p in pkgs if flt in p.lower()]
        return pkgs[:200]

    @mcp.tool()
    def web_generate_docker_compose(target_dir: str, app_port: int = 8000, include_postgres: bool = False) -> str:
        """Sinh nhanh file docker-compose.yml chuan cho ung dung web (tuy chon kem PostgreSQL)."""
        root = os.path.abspath(os.path.expanduser(target_dir))
        os.makedirs(root, exist_ok=True)
        yml = (
            "services:\n"
            "  app:\n"
            "    build: .\n"
            f'    ports:\n      - "{app_port}:{app_port}"\n'
            "    env_file:\n      - .env\n"
            "    restart: unless-stopped\n"
        )
        if include_postgres:
            yml += (
                "  db:\n"
                "    image: postgres:16-alpine\n"
                "    environment:\n"
                "      POSTGRES_USER: app\n"
                "      POSTGRES_PASSWORD: changeme\n"
                "      POSTGRES_DB: appdb\n"
                '    ports:\n      - "5432:5432"\n'
            )
        out = os.path.join(root, "docker-compose.yml")
        with open(out, "w", encoding="utf-8") as f:
            f.write(yml)
        return f"Da tao docker-compose.yml tai: {out}"

    @mcp.tool()
    def web_generate_github_actions_ci(target_dir: str, stack: str = "python") -> str:
        """Sinh nhanh workflow GitHub Actions (.github/workflows/ci.yml) cho Python hoac Node."""
        wf_dir = os.path.join(os.path.abspath(os.path.expanduser(target_dir)), ".github", "workflows")
        os.makedirs(wf_dir, exist_ok=True)
        if stack.strip().lower() == "node":
            yml = (
                "name: CI\non: [push, pull_request]\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n"
                "      - uses: actions/checkout@v4\n"
                "      - uses: actions/setup-node@v4\n        with:\n          node-version: '20'\n"
                "      - run: npm ci\n      - run: npm run build\n"
            )
        else:
            yml = (
                "name: CI\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n"
                "      - uses: actions/checkout@v4\n"
                "      - uses: actions/setup-python@v5\n        with:\n          python-version: '3.11'\n"
                "      - run: pip install -r requirements.txt\n      - run: python -m compileall .\n"
            )
        out = os.path.join(wf_dir, "ci.yml")
        with open(out, "w", encoding="utf-8") as f:
            f.write(yml)
        return f"Da tao GitHub Actions CI tai: {out}"

    @mcp.tool()
    def web_parse_crontab(expression: str) -> dict:
        """Giai thich bieu thuc cron 5 truong (phut gio ngay thang thu) sang dang de hieu."""
        fields = expression.strip().split()
        if len(fields) != 5:
            raise ValueError("Bieu thuc cron phai gom dung 5 truong: 'phut gio ngay thang thu'.")
        labels = ["minute", "hour", "day_of_month", "month", "day_of_week"]
        return {"expression": expression, "fields": dict(zip(labels, fields))}

    @mcp.tool()
    def web_ini_to_json(ini_path: str, output_json: str = "") -> dict:
        """Chuyen doi file cau hinh .ini/.cfg sang JSON."""
        src = os.path.abspath(os.path.expanduser(ini_path))
        cp = configparser.ConfigParser()
        cp.read(src, encoding="utf-8")
        data = {sec: dict(cp[sec]) for sec in cp.sections()}
        if output_json:
            dst = os.path.abspath(os.path.expanduser(output_json))
            with open(dst, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
        return data

    @mcp.tool()
    def web_check_http_redirect_chain(url: str) -> list[dict]:
        """Theo doi toan bo chuoi chuyen huong (301/302/307) cua mot URL den dich cuoi cung."""
        resp = requests.get(url, allow_redirects=True, timeout=15)
        chain = [{"url": r.url, "status": r.status_code, "location": r.headers.get("Location", "")} for r in resp.history]
        chain.append({"url": resp.url, "status": resp.status_code, "location": ""})
        return chain

    @mcp.tool()
    def web_generate_users_schema_json(output_path: str) -> str:
        """Tao file JSON Schema (Draft-07) chuan de validate du lieu nguoi dung that (Zero Mock Data)."""
        from output_path_helper import resolve_web_output_path
        dst = resolve_web_output_path(output_path, is_dir=False)
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        schema = {
            "$schema": "http://json-schema.org/draft-07/schema#",
            "title": "UserRecord",
            "type": "object",
            "required": ["id", "name", "email", "role", "active"],
            "properties": {
                "id": {"type": "string", "minLength": 1},
                "name": {"type": "string", "minLength": 1},
                "email": {"type": "string", "format": "email"},
                "role": {"type": "string", "enum": ["admin", "editor", "viewer"]},
                "active": {"type": "boolean"},
            },
            "additionalProperties": False,
        }
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(schema, f, ensure_ascii=False, indent=2)
        return f"Da tao User JSON Schema chuan tai: {dst}"
