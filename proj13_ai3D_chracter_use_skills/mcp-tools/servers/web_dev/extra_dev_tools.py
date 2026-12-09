import csv
import difflib
import hashlib
import hmac
import json
import os
import re
import sqlite3
import subprocess
import time
from datetime import datetime, timezone
from urllib.parse import parse_qs, urljoin, urlparse
import requests
from code_tools import SKIP_DIRS
from output_path_helper import resolve_web_output_path
from zero_fake_guard import audit_no_fake_content


def register_extra_dev_tools(mcp):
    @mcp.tool()
    def web_create_or_overwrite_file(file_path: str, content: str) -> str:
        """Tao moi hoac ghi de file ma nguon web trong output_web_product/ voi Auto-QA Gate (tu kiem tra cu phap JS/Python/JSON, DOM ID, bay Windows, va chan mock data)."""
        import ast
        import shutil
        import tempfile

        target = resolve_web_output_path(file_path, is_dir=False)
        ext = os.path.splitext(target)[1].lower()
        in_output = "output_web_product" in target.replace("\\", "/")

        if in_output:
            errors: list[str] = audit_no_fake_content(target, content)

            # 2. HTML inline <script> real JS syntax check (node --check) + DOM ID integrity
            if ext in {".html", ".htm"}:
                scripts = re.findall(r"<script(?![^>]*\bsrc=)(?![^>]*type=[\"']text/babel[\"'])[^>]*>(.*?)</script>", content, re.S | re.I)
                node_bin = shutil.which("node")
                if node_bin:
                    for idx, sc in enumerate(scripts, 1):
                        if not sc.strip():
                            continue
                        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
                            tf.write(sc)
                            tmp_js = tf.name
                        try:
                            chk = subprocess.run([node_bin, "--check", tmp_js], capture_output=True, text=True, timeout=8)
                            if chk.returncode != 0:
                                err_msg = (chk.stderr or "").strip().splitlines()
                                short_err = " | ".join(err_msg[:4])[:320]
                                errors.append(f"JS_SYNTAX (script #{idx}): {short_err}")
                        finally:
                            try:
                                os.unlink(tmp_js)
                            except OSError:
                                pass
                defined_ids = set(re.findall(r'\bid=["\']([^"\']+)["\']', content))
                used_ids = set(re.findall(r"getElementById\(\s*['\"]([^'\"]+)['\"]\s*\)", content))
                missing_ids = sorted(i for i in (used_ids - defined_ids) if "${" not in i)
                if missing_ids:
                    errors.append(f"DOM_ID_MISSING: JS goi getElementById nhung HTML khong co id={missing_ids[:8]}")

                # 2b. Verify CDN <script src> URLs do not return HTTP 404 (prevents hallucinated versions like knn-classifier@1.4.0)
                cdn_srcs = re.findall(
                    r'<script[^>]+src=["\'](https://(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/[^"\']+)["\']',
                    content,
                    re.I,
                )
                for cdn_url in dict.fromkeys(cdn_srcs):
                    if re.search(r"knn-classifier@(?:1\.[3-9]|[2-9]\.)", cdn_url):
                        errors.append(
                            f"CDN_404: {cdn_url} khong ton tai (knn-classifier chi co toi 1.2.6). Hay dung https://cdn.jsdelivr.net/npm/@tensorflow-models/knn-classifier@1.2.6/dist/knn-classifier.min.js"
                        )
                        continue
                    try:
                        resp = requests.head(cdn_url, timeout=3, allow_redirects=True)
                        if resp.status_code == 404:
                            errors.append(
                                f"CDN_404: Link thu vien CDN tra ve 404 (khong ton tai): {cdn_url}. Hay kiem tra lai phien ban hoac bo @version."
                            )
                    except Exception:
                        pass

                # 2c. Catch MobileNet double-normalization bug (div(255) before mobilenet.infer crushes pixels to black)
                if re.search(r"\.div\(\s*255", content) and re.search(r"\.infer\(", content):
                    errors.append(
                        "TFJS_MOBILENET_NORM_BUG: Khong chia tensor.div(255) truoc khi goi mobilenet.infer() vi MobileNet da tu chuan hoa pixel [0..255] ben trong; hay truyen truc tiep net.infer(canvasOrImg, true)."
                    )

                # 2d. Catch double file-picker dialog trap (<div onclick="...click()"> wrapping absolute inset-0 input[type=file])
                if re.search(r'onclick=(?:"[^"]*\.click\(\)[^"]*"|\'[^\']*\.click\(\)[^\']*\')[^>]*>\s*<input[^>]+type=["\']file["\'][^>]+inset-0', content, re.I | re.S):
                    errors.append(
                        "DOUBLE_FILE_DIALOG_TRAP: Khong dat onclick='...click()' tren the cha bao quanh <input type='file' class='...inset-0'> (se mo hop thoai chon file 2 lan). Hay dung <label for='...'> va <input class='hidden'>."
                    )

                # 2e. Catch KNN single-shape export bug (crashes tf.tensor2d when classes have different sample counts)
                if "getClassifierDataset" in content and re.search(r"shape\s*:\s*dataset\[Object\.keys\(dataset\)\[0\]\]\.shape", content):
                    errors.append(
                        "KNN_SINGLE_SHAPE_BUG: Khong luu 1 shape chung cho toan bo dataset KNN (se loi tf.tensor2d khi cac lop co so mau khac nhau). Hay luu shapes[key] = dataset[key].shape rieng cho tung lop."
                    )

                # 2f. Catch dead <select id="..."> controls never referenced in inline JS
                select_ids = re.findall(r'<select[^>]*\bid=["\']([^"\']+)["\']', content, re.I)
                inline_js_blob = "\n".join(scripts)
                dead_selects = [sid for sid in select_ids if sid not in inline_js_blob]
                if dead_selects and inline_js_blob.strip():
                    errors.append(
                        f"DEAD_FORM_CONTROL: The <select id={dead_selects[:6]}> khong he duoc doc hay su dung trong JS. Hay noi logic xu ly that cho dieu khien nay."
                    )

            # 3. Standalone JS syntax check
            elif ext in {".js", ".mjs"}:
                node_bin = shutil.which("node")
                if node_bin:
                    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
                        tf.write(content)
                        tmp_js = tf.name
                    try:
                        chk = subprocess.run([node_bin, "--check", tmp_js], capture_output=True, text=True, timeout=8)
                        if chk.returncode != 0:
                            errors.append(f"JS_SYNTAX: {(chk.stderr or '').strip()[:300]}")
                    finally:
                        try:
                            os.unlink(tmp_js)
                        except OSError:
                            pass

            # 4. Python backend syntax + Windows runtime trap check
            elif ext == ".py":
                try:
                    ast.parse(content)
                except SyntaxError as se:
                    errors.append(f"PY_SYNTAX line {se.lineno}: {se.msg}")
                if "psutil.swap_memory()" in content and "try:" not in content:
                    errors.append("WIN_TRAP: psutil.swap_memory() bi loi PdhAddEnglishCounterW tren Windows, hay boc trong try/except")
                if "psutil.cpu_percent(interval=1" in content and "async def" in content:
                    errors.append("ASYNC_BLOCK: khong goi psutil.cpu_percent(interval=1) truc tiep trong async def, hay dung interval=None + await asyncio.sleep(1)")
                if re.search(r'StaticFiles\(\s*directory\s*=\s*["\'](?:public|frontend)["\']', content):
                    errors.append("PATH_TRAP: StaticFiles dung duong dan tuong doi se loi khi chay tu thu muc khac, hay dung os.path.join(os.path.dirname(os.path.abspath(__file__)), ...)")
                if re.search(r'["\']\./output_web_product/', content):
                    errors.append("RELATIVE_OUTPUT_PATH: Khong hardcode './output_web_product/...' trong backend.py (se bi long thu muc khi chay tu thu muc app). Hay dung os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data').")
                if re.search(r"torch\.load\([^)]*\)", content) and "weights_only=" not in content:
                    errors.append("TORCH_LOAD_WEIGHTS_ONLY: PyTorch 2.6+ yeu cau truyen weights_only=False khi load checkpoint chua dict/list (VD: torch.load(path, map_location='cpu', weights_only=False)).")
                if re.search(r"uvicorn\.run\([^)]*port\s*=\s*8000\b", content):
                    errors.append("PORT_8000_CONFLICT: Cong 8000 dang dung cho MCP Hub. Hay dung port=int(os.environ.get('PORT', 8001)).")
                # Also validate inline <script> JS inside embedded HTMLResponse in backend.py
                if "<script" in content.lower():
                    py_scripts = re.findall(r"<script(?![^>]*\bsrc=)(?![^>]*type=[\"']text/babel[\"'])[^>]*>(.*?)</script>", content, re.S | re.I)
                    node_bin = shutil.which("node")
                    if node_bin:
                        for idx, sc in enumerate(py_scripts, 1):
                            if not sc.strip():
                                continue
                            with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
                                tf.write(sc)
                                tmp_js = tf.name
                            try:
                                chk = subprocess.run([node_bin, "--check", tmp_js], capture_output=True, text=True, timeout=8)
                                if chk.returncode != 0:
                                    err_msg = (chk.stderr or "").strip().splitlines()
                                    errors.append(f"EMBEDDED_JS_SYNTAX (script #{idx}): {' | '.join(err_msg[:3])[:260]}")
                            finally:
                                try:
                                    os.unlink(tmp_js)
                                except OSError:
                                    pass

            # 5. JSON validity check
            elif ext == ".json":
                try:
                    json.loads(content)
                except Exception as je:
                    errors.append(f"JSON_SYNTAX: {je}")

            if errors:
                return (
                    "[AUTO-QA BLOCKED] Khong ghi file vi phat hien loi can tu sua ngay:\n- "
                    + "\n- ".join(errors)
                    + "\nHay sua triet de cac loi tren roi goi lai `web_create_or_overwrite_file`."
                )

        parent = os.path.dirname(target)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(target, "w", encoding="utf-8") as f:
            f.write(content)
        return f"[VERIFIED OK] Da kiem thu va ghi {len(content)} ky tu vao {target}."

    @mcp.tool()
    def web_insert_at_line(file_path: str, line_number: int, content: str) -> str:
        """Chen doan code vao dung so dong chi dinh (1-based) trong file ma nguon."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        with open(target, "r", encoding="utf-8") as f:
            lines = f.readlines()
        idx = max(0, min(line_number - 1, len(lines)))
        block = content if content.endswith("\n") else content + "\n"
        lines.insert(idx, block)
        updated_content = "".join(lines)
        fake_errors = audit_no_fake_content(target, updated_content)
        if fake_errors:
            return (
                "[AUTO-QA BLOCKED] Khong chen code vi phat hien du lieu/model/API/logic gia lap:\n- "
                + "\n- ".join(fake_errors)
                + "\nHay loai bo toan bo mock/fake/simulate va dung du lieu/model that."
            )
        with open(target, "w", encoding="utf-8") as f:
            f.write(updated_content)
        return f"Da chen code tai dong {idx + 1} trong {target}."

    @mcp.tool()
    def web_delete_file_lines(file_path: str, start_line: int, end_line: int) -> str:
        """Xoa chinh xac mot khoang dong (1-based, bao gom ca start_line va end_line) trong file ma nguon."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        with open(target, "r", encoding="utf-8") as f:
            lines = f.readlines()
        s = max(1, start_line)
        e = min(len(lines), end_line)
        if s > e:
            raise ValueError("Khoang dong khong hop le.")
        del lines[s - 1 : e]
        with open(target, "w", encoding="utf-8") as f:
            f.writelines(lines)
        return f"Da xoa dong {s}..{e} trong {target}."

    @mcp.tool()
    def web_diff_two_files(file_a: str, file_b: str, max_lines: int = 120) -> str:
        """So sanh su khac biet (unified diff) giua 2 file ma nguon hoac cau hinh."""
        pa = os.path.abspath(os.path.expanduser(file_a))
        pb = os.path.abspath(os.path.expanduser(file_b))
        with open(pa, "r", encoding="utf-8", errors="replace") as fa:
            la = fa.readlines()
        with open(pb, "r", encoding="utf-8", errors="replace") as fb:
            lb = fb.readlines()
        diff = list(difflib.unified_diff(la, lb, fromfile=pa, tofile=pb))
        if not diff:
            return "Hai file giong nhau hoan toan."
        return "".join(diff[:max_lines])

    @mcp.tool()
    def web_list_routes_and_endpoints(directory: str = ".") -> list[dict]:
        """Quet nhanh cac dinh nghia route/endpoint API (FastAPI, Starlette, Flask, Express) trong ma nguon."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        patterns = [
            re.compile(r"@(?:app|router)\.(get|post|put|patch|delete|route)\(\s*['\"]([^'\"]+)['\"]", re.IGNORECASE),
            re.compile(r"Route\(\s*['\"]([^'\"]+)['\"]"),
            re.compile(r"(?:app|router)\.(get|post|put|patch|delete)\(\s*['\"]([^'\"]+)['\"]", re.IGNORECASE),
        ]
        found = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith((".py", ".js", ".ts", ".jsx", ".tsx")):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, start=1):
                            for pat in patterns:
                                m = pat.search(line)
                                if m:
                                    found.append({
                                        "file": os.path.relpath(full, root),
                                        "line": lineno,
                                        "match": line.strip()[:180],
                                    })
                                    break
                except OSError:
                    continue
        return found[:80]

    @mcp.tool()
    def web_extract_imports(file_path: str) -> list[str]:
        """Liet ke tat ca cau lenh import / require trong mot file Python, JS hoac TS."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        pat = re.compile(r"^\s*(?:import\s+.+|from\s+\S+\s+import\s+.+|const\s+.+=\s*require\(.+\))")
        imports = []
        with open(target, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                if pat.match(line):
                    imports.append(line.strip())
        return imports

    @mcp.tool()
    def web_check_html_structure(file_path: str) -> dict:
        """Kiem tra nhanh cau truc file HTML cuc bo (doctype, title, viewport, script/css, anh thieu alt)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file HTML: {target}")
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            html = f.read()
        imgs = re.findall(r"<img\b[^>]*>", html, re.IGNORECASE)
        missing_alt = sum(1 for t in imgs if not re.search(r'\balt=["\'][^"\']+["\']', t, re.IGNORECASE))
        return {
            "path": target,
            "has_doctype": bool(re.search(r"<!doctype\s+html>", html, re.IGNORECASE)),
            "has_title": bool(re.search(r"<title[^>]*>.+?</title>", html, re.IGNORECASE | re.DOTALL)),
            "has_viewport": bool(re.search(r'name=["\']viewport["\']', html, re.IGNORECASE)),
            "script_tags": len(re.findall(r"<script\b", html, re.IGNORECASE)),
            "stylesheet_links": len(re.findall(r'rel=["\']stylesheet["\']', html, re.IGNORECASE)),
            "total_images": len(imgs),
            "images_missing_alt": missing_alt,
        }

    @mcp.tool()
    def web_extract_css_variables(directory: str = ".") -> dict:
        """Quet cac bien CSS (--var-name) va ma mau hex dang dung trong du an web."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        css_vars: dict[str, str] = {}
        hex_colors: set[str] = set()
        var_pat = re.compile(r"(--[a-zA-Z0-9_-]+)\s*:\s*([^;}{]+);")
        hex_pat = re.compile(r"#[0-9a-fA-F]{3,8}\b")
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                if not name.endswith((".css", ".scss", ".html")):
                    continue
                full = os.path.join(curr, name)
                try:
                    with open(full, "r", encoding="utf-8", errors="ignore") as f:
                        txt = f.read()
                    for k, v in var_pat.findall(txt):
                        css_vars[k] = v.strip()
                    for c in hex_pat.findall(txt):
                        hex_colors.add(c.lower())
                except OSError:
                    continue
        return {
            "css_variables": css_vars,
            "hex_colors": sorted(hex_colors)[:80],
        }

    @mcp.tool()
    def web_minify_json_file(file_path: str) -> str:
        """Nen (minify) file JSON ve 1 dong de giam dung luong."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        with open(target, "r", encoding="utf-8") as f:
            data = json.load(f)
        with open(target, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        return f"Da minify file JSON: {target} ({os.path.getsize(target)} bytes)."

    @mcp.tool()
    def web_json_to_csv(json_path: str, csv_path: str) -> str:
        """Chuyen doi file JSON (mang cac object) sang file CSV."""
        src = os.path.abspath(os.path.expanduser(json_path))
        dst = os.path.abspath(os.path.expanduser(csv_path))
        with open(src, "r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, list) or not data or not isinstance(data[0], dict):
            raise ValueError("File JSON phai la mot mang cac object khong rong.")
        fieldnames = list(dict.fromkeys(k for row in data for k in row.keys()))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(dst, "w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(data)
        return f"Da chuyen {len(data)} dong tu JSON sang CSV: {dst}"

    @mcp.tool()
    def web_csv_to_json(csv_path: str, json_path: str) -> str:
        """Chuyen doi file CSV sang file JSON."""
        src = os.path.abspath(os.path.expanduser(csv_path))
        dst = os.path.abspath(os.path.expanduser(json_path))
        with open(src, "r", encoding="utf-8", errors="replace", newline="") as f:
            rows = list(csv.DictReader(f))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(rows, f, ensure_ascii=False, indent=2)
        return f"Da chuyen {len(rows)} dong tu CSV sang JSON: {dst}"

    @mcp.tool()
    def web_regex_test(pattern: str, text: str, flags: str = "") -> dict:
        """Test bieu thuc chinh quy (regex) voi chuoi mau, tra ve tat ca ket qua khop va nhom (groups)."""
        flag_val = 0
        if "i" in flags.lower():
            flag_val |= re.IGNORECASE
        if "m" in flags.lower():
            flag_val |= re.MULTILINE
        if "s" in flags.lower():
            flag_val |= re.DOTALL
        compiled = re.compile(pattern, flag_val)
        results = [
            {"match": m.group(0), "span": [m.start(), m.end()], "groups": list(m.groups())}
            for m in compiled.finditer(text)
        ]
        return {"pattern": pattern, "match_count": len(results), "matches": results[:50]}

    @mcp.tool()
    def web_hash_text(text: str, algorithm: str = "sha256") -> str:
        """Tinh ma bam (md5, sha1, sha256, sha512) cho mot chuoi van ban."""
        algo = algorithm.strip().lower()
        if algo not in {"md5", "sha1", "sha256", "sha512"}:
            raise ValueError("Chi ho tro: md5, sha1, sha256, sha512.")
        return hashlib.new(algo, text.encode("utf-8")).hexdigest()

    @mcp.tool()
    def web_hmac_sign(message: str, secret: str, algorithm: str = "sha256") -> str:
        """Tao chu ky HMAC (tien test webhook signature cho GitHub, Stripe, Zalo, Discord)."""
        algo = algorithm.strip().lower()
        if algo not in {"sha1", "sha256", "sha512"}:
            raise ValueError("Chi ho tro: sha1, sha256, sha512.")
        return hmac.new(secret.encode("utf-8"), message.encode("utf-8"), algo).hexdigest()

    @mcp.tool()
    def web_convert_timestamp(value: str) -> dict:
        """Chuyen doi qua lai giua Unix timestamp (giay/ms) va dinh dang ngay gio ISO 8601."""
        raw = value.strip()
        if raw.lower() == "now":
            now = datetime.now(timezone.utc)
            return {"unix_seconds": int(now.timestamp()), "iso_utc": now.isoformat()}
        if raw.lstrip("-").isdigit():
            num = int(raw)
            if abs(num) > 10_000_000_000:
                num = num / 1000.0
            dt = datetime.fromtimestamp(num, tz=timezone.utc)
            return {"unix_seconds": int(dt.timestamp()), "iso_utc": dt.isoformat()}
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        return {"unix_seconds": int(dt.timestamp()), "iso_utc": dt.astimezone(timezone.utc).isoformat()}

    @mcp.tool()
    def web_parse_url(url: str) -> dict:
        """Phan tach mot URL thanh scheme, host, port, path, query params va fragment."""
        p = urlparse(url)
        return {
            "scheme": p.scheme,
            "hostname": p.hostname or "",
            "port": p.port,
            "path": p.path,
            "query_params": parse_qs(p.query),
            "fragment": p.fragment,
        }

    @mcp.tool()
    def web_fetch_robots_and_sitemap(base_url: str) -> dict:
        """Doc nhanh robots.txt va kiem tra trang thai sitemap.xml cua mot website."""
        base = base_url.rstrip("/") + "/"
        robots_url = urljoin(base, "robots.txt")
        sitemap_url = urljoin(base, "sitemap.xml")
        robots_resp = requests.get(robots_url, timeout=12)
        sitemap_resp = requests.head(sitemap_url, allow_redirects=True, timeout=12)
        return {
            "robots_url": robots_url,
            "robots_status": robots_resp.status_code,
            "robots_preview": robots_resp.text[:3000] if robots_resp.ok else "",
            "sitemap_url": sitemap_url,
            "sitemap_status": sitemap_resp.status_code,
        }

    @mcp.tool()
    def web_measure_endpoint_latency(url: str, runs: int = 5) -> dict:
        """Do do tre phan hoi (min, avg, max ms) cua mot API hoac trang web qua N lan goi lien tiep."""
        n = max(1, min(runs, 15))
        times = []
        statuses = []
        for _ in range(n):
            t0 = time.perf_counter()
            r = requests.get(url, timeout=15)
            times.append(round((time.perf_counter() - t0) * 1000, 1))
            statuses.append(r.status_code)
        return {
            "url": url,
            "runs": n,
            "statuses": statuses,
            "min_ms": min(times),
            "avg_ms": round(sum(times) / len(times), 1),
            "max_ms": max(times),
        }

    @mcp.tool()
    def web_download_file(url: str, save_path: str) -> dict:
        """Tai mot file tu URL ve thu muc cuc bo (anh, font, icon, dataset mau...)."""
        dst = os.path.abspath(os.path.expanduser(save_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        resp = requests.get(url, stream=True, timeout=30)
        resp.raise_for_status()
        total = 0
        with open(dst, "wb") as f:
            for chunk in resp.iter_content(chunk_size=65536):
                if chunk:
                    f.write(chunk)
                    total += len(chunk)
        return {"url": url, "save_path": dst, "size_bytes": total}

    @mcp.tool()
    def web_scaffold_fastapi_app(target_dir: str, app_name: str = "My Web API") -> dict:
        """Tao nhanh bo khung backend API Python (Starlette/Uvicorn: app.py, requirements.txt, .env.example) trong output_web_product/."""
        root = resolve_web_output_path(target_dir, is_dir=True)
        os.makedirs(root, exist_ok=True)
        app_py = f'''from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.routing import Route
import uvicorn


async def health(request):
    return JSONResponse({{"status": "ok", "app": "{app_name}"}})


app = Starlette(routes=[Route("/health", health, methods=["GET"])])

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)
'''
        reqs = "starlette>=0.40.0\nuvicorn>=0.30.0\npython-dotenv>=1.0.0\n"
        env_ex = "HOST=127.0.0.1\nPORT=8000\n"
        files = {
            os.path.join(root, "app.py"): app_py,
            os.path.join(root, "requirements.txt"): reqs,
            os.path.join(root, ".env.example"): env_ex,
        }
        for path, content in files.items():
            with open(path, "w", encoding="utf-8") as f:
                f.write(content)
        return {"directory": root, "files": list(files.keys())}

    @mcp.tool()
    def web_generate_dockerfile(target_dir: str, stack: str = "python", port: int = 8000) -> dict:
        """Sinh nhanh Dockerfile va .dockerignore chuan cho stack 'python', 'node', hoac 'static'."""
        root = os.path.abspath(os.path.expanduser(target_dir))
        os.makedirs(root, exist_ok=True)
        st = stack.strip().lower()
        if st == "node":
            df = f"FROM node:20-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci\nCOPY . .\nEXPOSE {port}\nCMD [\"npm\", \"start\"]\n"
        elif st == "static":
            df = "FROM nginx:alpine\nCOPY . /usr/share/nginx/html\nEXPOSE 80\n"
        else:
            df = f"FROM python:3.11-slim\nWORKDIR /app\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\nCOPY . .\nEXPOSE {port}\nCMD [\"python\", \"app.py\"]\n"
        ignore = ".git\n.venv\nnode_modules\n__pycache__\n.env\n*.log\n"
        df_path = os.path.join(root, "Dockerfile")
        ig_path = os.path.join(root, ".dockerignore")
        with open(df_path, "w", encoding="utf-8") as f:
            f.write(df)
        with open(ig_path, "w", encoding="utf-8") as f:
            f.write(ignore)
        return {"dockerfile": df_path, "dockerignore": ig_path, "stack": st}

    @mcp.tool()
    def web_generate_gitignore(target_dir: str, stack: str = "web") -> str:
        """Sinh nhanh file .gitignore chuan cho du an 'web' (Node/Next/Vite) hoac 'python'."""
        root = os.path.abspath(os.path.expanduser(target_dir))
        os.makedirs(root, exist_ok=True)
        if stack.strip().lower() == "python":
            content = ".venv/\n__pycache__/\n*.pyc\n.env\n.pytest_cache/\ndist/\nbuild/\n"
        else:
            content = "node_modules/\n.next/\ndist/\nbuild/\n.env\n.env.local\n*.log\ncoverage/\n"
        out = os.path.join(root, ".gitignore")
        with open(out, "w", encoding="utf-8") as f:
            f.write(content)
        return f"Da tao .gitignore tai: {out}"

    @mcp.tool()
    def web_check_runtime_versions() -> dict:
        """Kiem tra phien ban cac cong cu lap trinh dang cai tren may (node, npm, python, pip, git, docker)."""
        checks = {
            "node": ["node", "-v"],
            "npm": ["npm.cmd" if os.name == "nt" else "npm", "-v"],
            "python": ["python", "--version"],
            "git": ["git", "--version"],
            "docker": ["docker", "--version"],
        }
        result = {}
        for name, cmd in checks.items():
            try:
                c = subprocess.run(cmd, capture_output=True, text=True, timeout=8)
                result[name] = (c.stdout or c.stderr).strip() if c.returncode == 0 else "not_available"
            except Exception:
                result[name] = "not_installed"
        return result

    @mcp.tool()
    def web_docker_status() -> dict:
        """Xem danh sach container Docker va images hien co tren may."""
        try:
            ps = subprocess.run(
                ["docker", "ps", "-a", "--format", "{{.ID}} | {{.Names}} | {{.Image}} | {{.Status}}"],
                capture_output=True,
                text=True,
                timeout=15,
            )
            imgs = subprocess.run(
                ["docker", "images", "--format", "{{.Repository}}:{{.Tag}} ({{.Size}})"],
                capture_output=True,
                text=True,
                timeout=15,
            )
            if ps.returncode != 0:
                return {"available": False, "error": (ps.stderr or ps.stdout).strip()}
            return {
                "available": True,
                "containers": [x for x in ps.stdout.splitlines() if x.strip()][:30],
                "images": [x for x in imgs.stdout.splitlines() if x.strip()][:30],
            }
        except FileNotFoundError:
            return {"available": False, "error": "Docker chua duoc cai dat."}

    @mcp.tool()
    def web_sqlite_query(db_path: str, sql: str, max_rows: int = 50) -> dict:
        """Chay truy van SQL doc (SELECT / PRAGMA) tren file co so du lieu SQLite cuc bo."""
        target = os.path.abspath(os.path.expanduser(db_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file SQLite: {target}")
        first_word = sql.strip().split(None, 1)[0].upper() if sql.strip() else ""
        if first_word not in {"SELECT", "PRAGMA", "WITH", "EXPLAIN"}:
            raise ValueError("Chi cho phep cau lenh doc (SELECT, PRAGMA, WITH, EXPLAIN).")
        conn = sqlite3.connect(f"file:{target}?mode=ro", uri=True)
        try:
            cur = conn.execute(sql)
            cols = [d[0] for d in cur.description] if cur.description else []
            rows = cur.fetchmany(max(1, min(max_rows, 200)))
            return {"columns": cols, "row_count": len(rows), "rows": [list(r) for r in rows]}
        finally:
            conn.close()
