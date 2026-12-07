import ast
import csv
import json
import os
import re
import shlex
import subprocess
import time
from typing import Any
import requests

SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__", ".next", "dist", "build"}


def register_qa_tools(mcp):
    @mcp.tool()
    def qa_http_assert_status(
        url: str,
        expected_status: int = 200,
        method: str = "GET",
        json_body: dict[str, Any] | None = None,
    ) -> dict:
        """Kiem thu HTTP status code cua endpoint voi ket qua PASS/FAIL."""
        t0 = time.perf_counter()
        resp = requests.request(method.upper(), url, json=json_body, timeout=15)
        ms = round((time.perf_counter() - t0) * 1000, 1)
        passed = resp.status_code == expected_status
        return {
            "passed": passed,
            "url": resp.url,
            "expected_status": expected_status,
            "actual_status": resp.status_code,
            "elapsed_ms": ms,
        }

    @mcp.tool()
    def qa_http_assert_json_schema(
        url: str,
        required_keys: list[str],
        method: str = "GET",
        json_body: dict[str, Any] | None = None,
    ) -> dict:
        """Kiem thu hop dong API (Contract Test): xac minh JSON tra ve co du cac khoa bat buoc."""
        resp = requests.request(method.upper(), url, json=json_body, timeout=15)
        try:
            data = resp.json()
        except Exception as exc:
            return {"passed": False, "error": f"Response khong phai JSON hop le: {exc}", "status_code": resp.status_code}
        if not isinstance(data, dict):
            return {"passed": False, "error": "Root JSON khong phai object.", "status_code": resp.status_code}
        missing = [k for k in required_keys if k not in data]
        return {
            "passed": len(missing) == 0 and resp.ok,
            "status_code": resp.status_code,
            "missing_keys": missing,
            "present_keys": list(data.keys()),
        }

    @mcp.tool()
    def qa_http_assert_response_time(url: str, max_ms: float = 500.0, method: str = "GET") -> dict:
        """Kiem thu SLA thoi gian phan hoi cua endpoint (PASS neu elapsed_ms <= max_ms)."""
        t0 = time.perf_counter()
        resp = requests.request(method.upper(), url, timeout=20)
        ms = round((time.perf_counter() - t0) * 1000, 1)
        return {"passed": ms <= max_ms and resp.ok, "status_code": resp.status_code, "elapsed_ms": ms, "max_ms": max_ms}

    @mcp.tool()
    def qa_http_assert_content_contains(url: str, expected_substrings: list[str]) -> dict:
        """Kiem thu noi dung tra ve (HTML/JSON) co chua du cac chuoi ky vong khong."""
        resp = requests.get(url, timeout=15)
        body = resp.text
        missing = [s for s in expected_substrings if s not in body]
        return {"passed": len(missing) == 0 and resp.ok, "status_code": resp.status_code, "missing_substrings": missing}

    @mcp.tool()
    def qa_run_api_test_suite(suite_json_path: str) -> dict:
        """Chay toan bo bo test case API trong file JSON (status, required_keys, max_ms) va tra ve bao cao PASS/FAIL."""
        target = os.path.abspath(os.path.expanduser(suite_json_path))
        with open(target, "r", encoding="utf-8") as f:
            suite = json.load(f)
        base_url = suite.get("base_url", "").rstrip("/")
        tests = suite.get("tests", [])
        results = []
        passed_cnt = 0
        for tc in tests:
            name = tc.get("name", tc.get("path", "unnamed"))
            url = tc.get("url") or f"{base_url}{tc.get('path', '/')}"
            method = tc.get("method", "GET").upper()
            exp_status = int(tc.get("expected_status", 200))
            max_ms = float(tc.get("max_ms", 5000))
            req_keys = tc.get("required_keys", [])
            t0 = time.perf_counter()
            try:
                r = requests.request(method, url, json=tc.get("json_body"), timeout=15)
                ms = round((time.perf_counter() - t0) * 1000, 1)
                errors = []
                if r.status_code != exp_status:
                    errors.append(f"status {r.status_code} != {exp_status}")
                if ms > max_ms:
                    errors.append(f"latency {ms}ms > {max_ms}ms")
                if req_keys:
                    data = r.json()
                    miss = [k for k in req_keys if k not in data]
                    if miss:
                        errors.append(f"missing keys: {miss}")
                ok = len(errors) == 0
                if ok:
                    passed_cnt += 1
                results.append({"name": name, "passed": ok, "status": r.status_code, "ms": ms, "errors": errors})
            except Exception as exc:
                results.append({"name": name, "passed": False, "errors": [str(exc)]})
        return {"total": len(tests), "passed": passed_cnt, "failed": len(tests) - passed_cnt, "results": results}

    @mcp.tool()
    def qa_create_api_test_suite_template(output_path: str, base_url: str = "http://127.0.0.1:8500") -> str:
        """Sinh file JSON mau bo test API Regression san sang chay bang qa_run_api_test_suite."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        template = {
            "base_url": base_url,
            "tests": [
                {"name": "Homepage loads", "method": "GET", "path": "/", "expected_status": 200, "max_ms": 1000},
                {"name": "API status schema", "method": "GET", "path": "/api/status", "expected_status": 200, "required_keys": ["ready", "total_tools"]},
                {"name": "Empty chat returns 400", "method": "POST", "path": "/api/chat", "json_body": {"message": ""}, "expected_status": 400},
            ],
        }
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(template, f, ensure_ascii=False, indent=2)
        return f"Da tao API test suite mau tai: {dst}"

    @mcp.tool()
    def qa_compare_api_responses(url_a: str, url_b: str) -> dict:
        """So sanh phan hoi giua 2 moi truong (VD: staging vs local) phat hien sai lech status hoac JSON keys."""
        ra = requests.get(url_a, timeout=15)
        rb = requests.get(url_b, timeout=15)
        out: dict[str, Any] = {
            "status_a": ra.status_code,
            "status_b": rb.status_code,
            "same_status": ra.status_code == rb.status_code,
        }
        try:
            ja, jb = ra.json(), rb.json()
            if isinstance(ja, dict) and isinstance(jb, dict):
                ka, kb = set(ja.keys()), set(jb.keys())
                out["only_in_a"] = sorted(ka - kb)
                out["only_in_b"] = sorted(kb - ka)
                out["equal_json"] = ja == jb
        except Exception:
            out["equal_text"] = ra.text == rb.text
        return out

    @mcp.tool()
    def qa_test_pagination_api(url: str, page_param: str = "page", limit_param: str = "limit", pages_to_check: int = 3) -> list[dict]:
        """Kiem thu phan trang API qua nhieu trang lien tiep."""
        results = []
        for p in range(1, max(1, min(pages_to_check, 10)) + 1):
            r = requests.get(url, params={page_param: p, limit_param: 10}, timeout=15)
            results.append({"page": p, "status_code": r.status_code, "bytes": len(r.content)})
        return results

    @mcp.tool()
    def qa_check_api_error_handling(url: str, method: str = "POST") -> dict:
        """Gui payload JSON rong {} de kiem tra API co xu ly loi sach (400/422) thay vi crash 500 khong."""
        resp = requests.request(method.upper(), url, json={}, timeout=15)
        graceful = resp.status_code in {400, 401, 403, 405, 422}
        return {
            "url": resp.url,
            "status_code": resp.status_code,
            "handled_gracefully": graceful,
            "server_error_5xx": resp.status_code >= 500,
            "body_preview": resp.text[:400],
        }

    @mcp.tool()
    def qa_run_unittest_discover(project_dir: str = ".", pattern: str = "test_*.py") -> dict:
        """Chay toan bo bo unittest trong du an bang .venv (neu co) va tra ve bao cao."""
        cwd = os.path.abspath(os.path.expanduser(project_dir))
        venv_py = os.path.join(cwd, ".venv", "Scripts", "python.exe")
        py_bin = venv_py if os.path.isfile(venv_py) else "python"
        c = subprocess.run(
            [py_bin, "-m", "unittest", "discover", "-p", pattern, "-v"],
            cwd=cwd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=60,
        )
        return {"exit_code": c.returncode, "passed": c.returncode == 0, "output": (c.stdout + "\n" + c.stderr)[-8000:]}

    @mcp.tool()
    def qa_run_pytest(project_dir: str = ".", args: str = "-q") -> dict:
        """Chay pytest trong du an (neu da cai) va tra ve ket qua tom tat."""
        cwd = os.path.abspath(os.path.expanduser(project_dir))
        venv_py = os.path.join(cwd, ".venv", "Scripts", "python.exe")
        py_bin = venv_py if os.path.isfile(venv_py) else "python"
        c = subprocess.run(
            [py_bin, "-m", "pytest", *shlex.split(args)],
            cwd=cwd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=90,
        )
        return {"exit_code": c.returncode, "passed": c.returncode == 0, "output": (c.stdout + "\n" + c.stderr)[-8000:]}

    @mcp.tool()
    def qa_generate_pytest_stub(source_py_path: str, output_test_path: str) -> dict:
        """Phan tich cac ham def trong file Python va tu dong sinh khung file test_*.py san sang viet unit test."""
        src = os.path.abspath(os.path.expanduser(source_py_path))
        with open(src, "r", encoding="utf-8") as f:
            tree = ast.parse(f.read(), filename=src)
        funcs = [node.name for node in ast.walk(tree) if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and not node.name.startswith("_")]
        lines = [f"# Auto-generated test stub for {os.path.basename(src)}", "import unittest", ""]
        lines.append("class TestGenerated(unittest.TestCase):")
        for fn in funcs[:50]:
            lines.append(f"    def test_{fn}(self):")
            lines.append(f"        # TODO: verify behavior of {fn}")
            lines.append("        self.assertTrue(True)")
            lines.append("")
        if not funcs:
            lines.append("    def test_placeholder(self):")
            lines.append("        self.assertTrue(True)")
        dst = os.path.abspath(os.path.expanduser(output_test_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(dst, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
        return {"output_test_path": dst, "functions_found": len(funcs)}

    @mcp.tool()
    def qa_list_test_files(project_dir: str = ".") -> dict:
        """Liet ke tat ca file test (test_*.py, *_test.py, *.test.ts, *.spec.ts) trong du an."""
        root = os.path.abspath(os.path.expanduser(project_dir))
        pat = re.compile(r"(?:^test_.*\.py$|_test\.py$|\.(?:test|spec)\.(?:js|ts|jsx|tsx)$)", re.I)
        found = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if pat.search(name):
                    found.append(os.path.relpath(os.path.join(curr, name), root))
        return {"project_dir": root, "test_file_count": len(found), "files": sorted(found)}

    @mcp.tool()
    def qa_check_docstrings_coverage(directory: str = ".") -> dict:
        """Kiem tra ty le ham Python co docstring ro rang trong du an."""
        root = os.path.abspath(os.path.expanduser(directory))
        total, with_doc = 0, 0
        missing = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith(".py"):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        tree = ast.parse(f.read())
                    for node in ast.walk(tree):
                        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and not node.name.startswith("_"):
                            total += 1
                            if ast.get_docstring(node):
                                with_doc += 1
                            elif len(missing) < 30:
                                missing.append(f"{os.path.relpath(full, root)}:{node.lineno} {node.name}")
                except Exception:
                    continue
        pct = round(with_doc * 100.0 / total, 1) if total else 100.0
        return {"total_functions": total, "with_docstring": with_doc, "coverage_percent": pct, "sample_missing": missing}

    @mcp.tool()
    def qa_check_long_functions(directory: str = ".", max_lines: int = 80) -> list[dict]:
        """Phat hien cac ham Python qua dai (> max_lines dong) can tach nho de de test va bao tri."""
        root = os.path.abspath(os.path.expanduser(directory))
        long_fns = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith(".py"):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        tree = ast.parse(f.read())
                    for node in ast.walk(tree):
                        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and hasattr(node, "end_lineno"):
                            length = (node.end_lineno or node.lineno) - node.lineno + 1
                            if length > max_lines:
                                long_fns.append({
                                    "file": os.path.relpath(full, root),
                                    "function": node.name,
                                    "line": node.lineno,
                                    "length": length,
                                })
                except Exception:
                    continue
        long_fns.sort(key=lambda x: x["length"], reverse=True)
        return long_fns[:40]

    @mcp.tool()
    def qa_validate_json_against_rules(json_path: str, required_keys: list[str]) -> dict:
        """Kiem thu file JSON cuc bo co dap ung du danh sach khoa bat buoc khong."""
        target = os.path.abspath(os.path.expanduser(json_path))
        with open(target, "r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict):
            return {"passed": False, "error": "Root JSON khong phai object."}
        missing = [k for k in required_keys if k not in data]
        return {"passed": len(missing) == 0, "missing_keys": missing}

    @mcp.tool()
    def qa_validate_csv_integrity(csv_path: str) -> dict:
        """Kiem thu toan ven cau truc file CSV (phat hien dong thua/thieu cot so voi header)."""
        target = os.path.abspath(os.path.expanduser(csv_path))
        bad_rows = []
        total_rows = 0
        expected_cols = 0
        with open(target, "r", encoding="utf-8", errors="replace", newline="") as f:
            reader = csv.reader(f)
            for idx, row in enumerate(reader, start=1):
                if idx == 1:
                    expected_cols = len(row)
                    continue
                total_rows += 1
                if len(row) != expected_cols and len(bad_rows) < 30:
                    bad_rows.append({"row": idx, "expected": expected_cols, "actual": len(row)})
        return {"passed": len(bad_rows) == 0, "expected_cols": expected_cols, "total_rows": total_rows, "bad_rows": bad_rows}

    @mcp.tool()
    def qa_generate_stride_threat_model(
        app_name: str,
        components: list[str],
        output_md: str = "",
    ) -> dict:
        """Sinh bang phan tich mo hinh de doa STRIDE (Spoofing, Tampering, Repudiation, Info Disclosure, DoS, EoP) cho tung thanh phan."""
        stride = [
            ("Spoofing", "Xac thuc danh tinh (OAuth2, JWT co verify + exp, MFA)"),
            ("Tampering", "Kiem tra toan ven (HTTPS/TLS, HMAC, checksum, validate input)"),
            ("Repudiation", "Ghi audit log day du kem timestamp va user_id, khong cho sua log"),
            ("Information Disclosure", "Ma hoa du lieu, che PII, chan secret trong .gitignore, an Server header"),
            ("Denial of Service", "Rate limiting, timeout, gioi han kich thuoc payload va max_steps"),
            ("Elevation of Privilege", "Nguyen tac toi thieu quyen (least privilege), kiem tra phan quyen server-side"),
        ]
        lines = [f"# STRIDE Threat Model - {app_name}", ""]
        for comp in components:
            lines.extend([
                f"## Component: {comp}",
                "| STRIDE Category | Defensive Mitigation |",
                "|---|---|",
            ])
            for cat, mit in stride:
                lines.append(f"| {cat} | {mit} |")
            lines.append("")
        md = "\n".join(lines)
        saved = ""
        if output_md.strip():
            dst = os.path.abspath(os.path.expanduser(output_md))
            parent = os.path.dirname(dst)
            if parent:
                os.makedirs(parent, exist_ok=True)
            with open(dst, "w", encoding="utf-8") as f:
                f.write(md)
            saved = dst
        return {"app_name": app_name, "components": len(components), "saved_md": saved, "markdown_preview": md[:3000]}

    @mcp.tool()
    def qa_generate_security_test_plan(app_type: str = "web_api", output_md: str = "") -> dict:
        """Sinh ke hoach kiem thu bao mat phong thu (Security QA Test Plan theo OWASP ASVS) cho web_api, spa_frontend, hoac mcp_server."""
        plans = {
            "web_api": [
                "Xac minh moi endpoint nhay cam deu tu choi (401/403) khi thieu/sai token.",
                "Kiem tra payload khong hop le tra ve 400/422, khong lo stack trace 500.",
                "Xac minh CORS chi cho phep domain trong whitelist.",
                "Kiem tra rate limiting tra ve 429 khi vuot nguong.",
                "Xac minh OWASP security headers (HSTS, nosniff, X-Frame-Options, CSP).",
            ],
            "spa_frontend": [
                "Xac minh khong dung innerHTML / dangerouslySetInnerHTML voi du lieu chua escape.",
                "Kiem tra CSP chan inline script va nguon ngoai khong tin cay.",
                "Xac minh token/session khong luu trong localStorage neu co the dung HttpOnly cookie.",
                "Kiem tra SRI hash cho script/CSS tu CDN ben ngoai.",
            ],
            "mcp_server": [
                "Xac minh tat ca file secret (.env, credentials.json, token.json, *.session) nam trong .gitignore.",
                "Kiem tra gioi han timeout va kich thuoc output cua moi tool.",
                "Xac minh cac tool ghi/xoa file chan Path Traversal va thu muc goc o dia.",
                "Kiem tra phan quyen OAuth scopes theo nguyen tac toi thieu quyen.",
            ],
        }
        items = plans.get(app_type.strip().lower(), plans["web_api"])
        md = f"# Security QA Test Plan ({app_type})\n\n" + "\n".join(f"- [ ] {it}" for it in items) + "\n"
        saved = ""
        if output_md.strip():
            dst = os.path.abspath(os.path.expanduser(output_md))
            with open(dst, "w", encoding="utf-8") as f:
                f.write(md)
            saved = dst
        return {"app_type": app_type, "saved_md": saved, "checklist": items}

    @mcp.tool()
    def qa_generate_pre_release_checklist(output_md: str = "") -> dict:
        """Sinh danh sach kiem tra truoc khi deploy production (tests, env, headers, backup, monitoring)."""
        items = [
            "Toan bo unit test va API regression test deu PASS.",
            "Khong con secret/API key bi hardcode trong ma nguon.",
            "Da tat DEBUG mode va an stack trace chi tiet o production.",
            "Da bat HTTPS/TLS 1.2+ va OWASP Security Headers.",
            "Da cau hinh sao luu (backup) co so du lieu va kiem thu khoi phuc.",
            "Da thiet lap logging, canh bao loi 5xx va giam sat tai nguyen.",
        ]
        md = "# Pre-Release QA & Security Checklist\n\n" + "\n".join(f"- [ ] {i}" for i in items) + "\n"
        saved = ""
        if output_md.strip():
            dst = os.path.abspath(os.path.expanduser(output_md))
            with open(dst, "w", encoding="utf-8") as f:
                f.write(md)
            saved = dst
        return {"saved_md": saved, "items": items}

    @mcp.tool()
    def qa_check_rate_limit_headers(url: str) -> dict:
        """Kiem tra API co tra ve cac header chuan ve rate limit (X-RateLimit-*, RateLimit-*, Retry-After) khong."""
        resp = requests.get(url, timeout=15)
        rl_headers = {k: v for k, v in resp.headers.items() if "ratelimit" in k.lower() or k.lower() == "retry-after"}
        return {"url": resp.url, "status_code": resp.status_code, "has_rate_limit_headers": bool(rl_headers), "headers": rl_headers}

    @mcp.tool()
    def qa_test_input_validation_boundaries(
        value: str,
        min_len: int = 1,
        max_len: int = 255,
        allow_special: bool = False,
    ) -> dict:
        """Kiem thu ngoai tuyen cac quy tac validate do dai va ky tu hop le cho du lieu dau vao."""
        errors = []
        if len(value) < min_len:
            errors.append(f"Do dai {len(value)} < min_len ({min_len}).")
        if len(value) > max_len:
            errors.append(f"Do dai {len(value)} > max_len ({max_len}).")
        if not allow_special and not re.match(r"^[a-zA-Z0-9 _.-]*$", value):
            errors.append("Chua ky tu dac biet khong duoc phep.")
        return {"valid": len(errors) == 0, "length": len(value), "errors": errors}

    @mcp.tool()
    def qa_generate_bug_report_md(
        title: str,
        steps_to_reproduce: list[str],
        expected: str,
        actual: str,
        severity: str = "Medium",
        output_md: str = "",
    ) -> dict:
        """Sinh bao cao loi (Bug Report) chuan ky thuat dang Markdown."""
        steps_md = "\n".join(f"{i}. {s}" for i, s in enumerate(steps_to_reproduce, start=1))
        md = (
            f"# Bug Report: {title}\n\n"
            f"- **Severity**: {severity}\n\n"
            f"## Steps to Reproduce\n{steps_md}\n\n"
            f"## Expected Behavior\n{expected}\n\n"
            f"## Actual Behavior\n{actual}\n"
        )
        saved = ""
        if output_md.strip():
            dst = os.path.abspath(os.path.expanduser(output_md))
            with open(dst, "w", encoding="utf-8") as f:
                f.write(md)
            saved = dst
        return {"saved_md": saved, "markdown": md}

    @mcp.tool()
    def qa_analyze_test_log_summary(log_path: str) -> dict:
        """Doc file log chay test va dem so test PASSED, FAILED, ERROR, SKIPPED."""
        target = os.path.abspath(os.path.expanduser(log_path))
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            txt = f.read()
        return {
            "file": target,
            "passed_mentions": len(re.findall(r"\b(?:PASSED|OK)\b", txt)),
            "failed_mentions": len(re.findall(r"\b(?:FAILED|FAIL)\b", txt)),
            "error_mentions": len(re.findall(r"\bERROR\b", txt)),
            "skipped_mentions": len(re.findall(r"\bSKIPPED\b", txt)),
        }

    @mcp.tool()
    def qa_diff_expected_vs_actual_json(expected_json: str, actual_json: str) -> dict:
        """So sanh chi tiet chuoi JSON ky vong va thuc te cho assertion khi kiem thu API."""
        exp = json.loads(expected_json)
        act = json.loads(actual_json)
        if exp == act:
            return {"equal": True, "differences": []}
        diffs = []
        if isinstance(exp, dict) and isinstance(act, dict):
            for k in sorted(set(exp.keys()) | set(act.keys())):
                if k not in act:
                    diffs.append({"key": k, "issue": "missing_in_actual", "expected": exp[k]})
                elif k not in exp:
                    diffs.append({"key": k, "issue": "extra_in_actual", "actual": act[k]})
                elif exp[k] != act[k]:
                    diffs.append({"key": k, "issue": "value_mismatch", "expected": exp[k], "actual": act[k]})
        else:
            diffs.append({"issue": "value_mismatch", "expected": exp, "actual": act})
        return {"equal": False, "differences": diffs}
