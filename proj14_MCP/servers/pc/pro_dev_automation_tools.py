import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import string
import time
import urllib.parse
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any


def register_pro_dev_automation_tools(mcp):
    @mcp.tool()
    def pc_auto2_uuid_batch(count: int = 5) -> list[str]:
        """Sinh hang loat UUIDv4 ngau nhien."""
        return [str(uuid.uuid4()) for _ in range(max(1, min(count, 100)))]

    @mcp.tool()
    def pc_auto2_random_token(length: int = 32, mode: str = "urlsafe") -> str:
        """Sinh chuoi token bao mat (hex, urlsafe, alphanumeric)."""
        n = max(8, min(length, 256))
        if mode == "hex":
            return secrets.token_hex(n // 2)
        if mode == "alphanumeric":
            alpha = string.ascii_letters + string.digits
            return "".join(secrets.choice(alpha) for _ in range(n))
        return secrets.token_urlsafe(n)[:n]

    @mcp.tool()
    def pc_auto2_base64_encode(text: str) -> str:
        """Ma hoa chuoi UTF-8 sang Base64."""
        return base64.b64encode(text.encode("utf-8")).decode("ascii")

    @mcp.tool()
    def pc_auto2_base64_decode(b64_text: str) -> str:
        """Giai ma chuoi Base64 sang UTF-8."""
        return base64.b64decode(b64_text.encode("ascii")).decode("utf-8", errors="replace")

    @mcp.tool()
    def pc_auto2_url_encode(text: str) -> str:
        """Ma hoa chuoi theo chuan URL percent-encoding."""
        return urllib.parse.quote(text, safe="")

    @mcp.tool()
    def pc_auto2_url_decode(text: str) -> str:
        """Giai ma chuoi URL percent-encoding."""
        return urllib.parse.unquote(text)

    @mcp.tool()
    def pc_auto2_hash_multi(text: str) -> dict[str, str]:
        """Tinh dong thoi MD5, SHA1, SHA256, SHA512 cua mot chuoi."""
        b = text.encode("utf-8")
        return {
            "md5": hashlib.md5(b).hexdigest(),
            "sha1": hashlib.sha1(b).hexdigest(),
            "sha256": hashlib.sha256(b).hexdigest(),
            "sha512": hashlib.sha512(b).hexdigest(),
        }

    @mcp.tool()
    def pc_auto2_hmac_sha256(message: str, secret_key: str) -> str:
        """Tinh chu ky HMAC-SHA256 hex cho chuoi message."""
        return hmac.new(secret_key.encode("utf-8"), message.encode("utf-8"), hashlib.sha256).hexdigest()

    @mcp.tool()
    def pc_auto2_unix_now_formats() -> dict[str, Any]:
        """Lay thoi gian hien tai theo Unix timestamp (s, ms), UTC ISO va Local ISO."""
        now_utc = datetime.now(timezone.utc)
        return {
            "unix_seconds": int(now_utc.timestamp()),
            "unix_ms": int(now_utc.timestamp() * 1000),
            "utc_iso": now_utc.isoformat(),
            "local_iso": datetime.now().astimezone().isoformat(),
        }

    @mcp.tool()
    def pc_auto2_timestamp_to_iso(unix_timestamp: float) -> dict[str, str]:
        """Chuyen doi Unix timestamp (giay hoac mili-giay) sang ISO 8601."""
        ts = unix_timestamp / 1000.0 if unix_timestamp > 1e12 else unix_timestamp
        dt = datetime.fromtimestamp(ts, tz=timezone.utc)
        return {"utc_iso": dt.isoformat(), "local_iso": dt.astimezone().isoformat()}

    @mcp.tool()
    def pc_auto2_date_add_days(iso_date: str, days: int) -> dict[str, str]:
        """Cong hoac tru N ngay tu mot ngay ISO (YYYY-MM-DD)."""
        dt = datetime.fromisoformat(iso_date)
        res = dt + timedelta(days=days)
        return {"input": iso_date, "days": days, "result": res.isoformat(), "weekday": res.strftime("%A")}

    @mcp.tool()
    def pc_auto2_date_diff_days(date_a: str, date_b: str) -> dict[str, Any]:
        """Tinh khoang cach ngay, gio va giay giua 2 moc thoi gian ISO."""
        da, db = datetime.fromisoformat(date_a), datetime.fromisoformat(date_b)
        diff = db - da
        return {"days": diff.days, "total_seconds": diff.total_seconds(), "hours": round(diff.total_seconds() / 3600, 2)}

    @mcp.tool()
    def pc_auto2_json_prettify(json_text: str, indent: int = 2) -> str:
        """Dinh dang dep chuoi JSON."""
        return json.dumps(json.loads(json_text), ensure_ascii=False, indent=indent)

    @mcp.tool()
    def pc_auto2_json_minify(json_text: str) -> str:
        """Nen chuoi JSON thanh 1 dong gon nhe."""
        return json.dumps(json.loads(json_text), ensure_ascii=False, separators=(",", ":"))

    @mcp.tool()
    def pc_auto2_json_flatten(json_text: str, sep: str = ".") -> dict[str, Any]:
        """Lam phang (flatten) doi tuong JSON long nhau thanh 1 cap key."""
        obj = json.loads(json_text)
        out: dict[str, Any] = {}
        def _flat(x: Any, prefix: str = ""):
            if isinstance(x, dict):
                for k, v in x.items():
                    _flat(v, f"{prefix}{sep}{k}" if prefix else str(k))
            elif isinstance(x, list):
                for i, v in enumerate(x):
                    _flat(v, f"{prefix}[{i}]")
            else:
                out[prefix] = x
        _flat(obj)
        return out

    @mcp.tool()
    def pc_auto2_json_pick_keys(json_text: str, keys: list[str]) -> dict[str, Any]:
        """Trich xuat chi cac key chi dinh tu mot JSON object."""
        obj = json.loads(json_text)
        return {k: obj[k] for k in keys if isinstance(obj, dict) and k in obj}

    @mcp.tool()
    def pc_auto2_regex_extract_all(pattern: str, text: str) -> list[Any]:
        """Trich xuat tat ca ket qua khop regex tu van ban."""
        return re.findall(pattern, text)[:200]

    @mcp.tool()
    def pc_auto2_text_case_convert(text: str) -> dict[str, str]:
        """Chuyen doi chuoi sang snake_case, camelCase, PascalCase, kebab-case, UPPER."""
        words = re.findall(r"[A-Za-z0-9]+", text)
        low = [w.lower() for w in words]
        return {
            "snake_case": "_".join(low),
            "kebab_case": "-".join(low),
            "camelCase": low[0] + "".join(w.capitalize() for w in low[1:]) if low else "",
            "PascalCase": "".join(w.capitalize() for w in low),
            "CONSTANT_CASE": "_".join(w.upper() for w in low),
        }

    @mcp.tool()
    def pc_auto2_slugify(text: str) -> str:
        """Tao slug URL an toan tu tieu de."""
        s = re.sub(r"[^a-zA-Z0-9\s-]", "", text).strip().lower()
        return re.sub(r"[\s_-]+", "-", s)

    @mcp.tool()
    def pc_auto2_template_render(template_text: str, variables: dict[str, Any]) -> str:
        """Dien bien {{key}} vao chuoi mau (template)."""
        out = template_text
        for k, v in variables.items():
            out = out.replace("{{" + str(k) + "}}", str(v))
        return out

    @mcp.tool()
    def pc_auto2_kv_env_parse(env_text: str) -> dict[str, str]:
        """Phan tich chuoi dinh dang .env (KEY=VALUE) thanh dictionary (an gia tri secret)."""
        res: dict[str, str] = {}
        for ln in env_text.splitlines():
            s = ln.strip()
            if not s or s.startswith("#") or "=" not in s:
                continue
            k, v = s.split("=", 1)
            k = k.strip()
            if any(w in k.upper() for w in ("KEY", "SECRET", "TOKEN", "PASS")):
                res[k] = "***REDACTED***"
            else:
                res[k] = v.strip().strip('"').strip("'")
        return res

    @mcp.tool()
    def pc_auto2_sqlite_schema_dump(db_path: str) -> list[dict[str, str]]:
        """Lay toan bo cau lenh CREATE TABLE/INDEX cua file SQLite."""
        con = sqlite3.connect(str(Path(db_path).expanduser().resolve()))
        try:
            rows = con.execute("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL").fetchall()
            return [{"type": r[0], "name": r[1], "sql": r[2]} for r in rows]
        finally:
            con.close()

    @mcp.tool()
    def pc_auto2_sqlite_table_row_counts(db_path: str) -> dict[str, int]:
        """Dem so dong cua tat ca cac bang trong file SQLite."""
        con = sqlite3.connect(str(Path(db_path).expanduser().resolve()))
        try:
            tables = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
            return {t: con.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0] for t in tables}
        finally:
            con.close()

    @mcp.tool()
    def pc_auto2_sqlite_integrity_check(db_path: str) -> list[str]:
        """Chay PRAGMA integrity_check kiem tra loi file SQLite."""
        con = sqlite3.connect(str(Path(db_path).expanduser().resolve()))
        try:
            return [r[0] for r in con.execute("PRAGMA integrity_check").fetchall()]
        finally:
            con.close()

    @mcp.tool()
    def pc_auto2_bytes_human_format(num_bytes: int) -> dict[str, Any]:
        """Quy doi so byte sang KB, MB, GB, TB de doc."""
        return {
            "bytes": num_bytes,
            "kb": round(num_bytes / 1024, 3),
            "mb": round(num_bytes / (1024 ** 2), 4),
            "gb": round(num_bytes / (1024 ** 3), 6),
        }

    @mcp.tool()
    def pc_auto2_number_base_convert(value_str: str, from_base: int = 10) -> dict[str, str]:
        """Chuyen doi so nguyen giua he thap phan (dec), nhi phan (bin), bat phan (oct), thap luc phan (hex)."""
        n = int(value_str, from_base)
        return {"dec": str(n), "bin": bin(n), "oct": oct(n), "hex": hex(n)}

    @mcp.tool()
    def pc_auto2_color_hex_to_rgb_hsl(hex_color: str) -> dict[str, Any]:
        """Chuyen doi ma mau HEX (#RRGGBB) sang RGB va HSL."""
        import colorsys
        h = hex_color.lstrip("#")
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
        hue, lit, sat = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
        return {"hex": f"#{h.lower()}", "rgb": [r, g, b], "hsl": [round(hue * 360, 1), round(sat * 100, 1), round(lit * 100, 1)]}

    @mcp.tool()
    def pc_auto2_cron_explain_simple(expr: str) -> dict[str, str]:
        """Phan tich 5 truong cua bieu thuc cron (minute hour dom month dow)."""
        parts = expr.strip().split()
        if len(parts) != 5:
            return {"error": "Expected 5-field cron expression"}
        return {"minute": parts[0], "hour": parts[1], "day_of_month": parts[2], "month": parts[3], "day_of_week": parts[4]}

    @mcp.tool()
    def pc_auto2_semver_compare(v1: str, v2: str) -> dict[str, Any]:
        """So sanh 2 phien ban Semantic Versioning (VD: 1.10.2 vs 1.9.9)."""
        def parse(v: str):
            return tuple(int(x) for x in re.findall(r"\d+", v)[:3])
        p1, p2 = parse(v1), parse(v2)
        cmp = -1 if p1 < p2 else (1 if p1 > p2 else 0)
        return {"v1": v1, "v2": v2, "cmp": cmp, "relation": "<" if cmp < 0 else (">" if cmp > 0 else "==")}

    @mcp.tool()
    def pc_auto2_jwt_inspect_unverified(jwt_token: str) -> dict[str, Any]:
        """Giai ma header va payload cua JWT (khong xac minh chu ky) de debug."""
        parts = jwt_token.split(".")
        if len(parts) < 2:
            return {"error": "invalid_jwt"}
        def dec(s: str):
            pad = "=" * (-len(s) % 4)
            return json.loads(base64.urlsafe_b64decode(s + pad).decode("utf-8", errors="replace"))
        return {"header": dec(parts[0]), "payload": dec(parts[1])}

    @mcp.tool()
    def pc_auto2_url_query_params(url: str) -> dict[str, Any]:
        """Phan tach URL thanh scheme, netloc, path va dictionary query params."""
        u = urllib.parse.urlparse(url)
        return {"scheme": u.scheme, "netloc": u.netloc, "path": u.path, "params": urllib.parse.parse_qs(u.query)}

    @mcp.tool()
    def pc_auto2_build_url(base_url: str, params: dict[str, Any]) -> str:
        """Ghep base URL va dictionary query params thanh URL hoan chinh."""
        q = urllib.parse.urlencode(params)
        sep = "&" if "?" in base_url else "?"
        return f"{base_url}{sep}{q}" if q else base_url

    @mcp.tool()
    def pc_auto2_csv_string_to_json(csv_text: str) -> list[dict[str, str]]:
        """Chuyen chuoi CSV truc tiep sang mang JSON object."""
        import csv, io
        return list(csv.DictReader(io.StringIO(csv_text)))

    @mcp.tool()
    def pc_auto2_json_to_csv_string(json_array_text: str) -> str:
        """Chuyen chuoi JSON mang object sang chuoi CSV."""
        import csv, io
        rows = json.loads(json_array_text)
        if not rows or not isinstance(rows, list):
            return ""
        buf = io.StringIO()
        keys = list(rows[0].keys())
        w = csv.DictWriter(buf, fieldnames=keys)
        w.writeheader()
        w.writerows(rows)
        return buf.getvalue()

    @mcp.tool()
    def pc_auto2_list_set_operations(list_a: list[str], list_b: list[str]) -> dict[str, list[str]]:
        """Thuc hien phep toan tap hop (union, intersection, only_a, only_b) tren 2 danh sach."""
        sa, sb = set(list_a), set(list_b)
        return {"union": sorted(sa | sb), "intersection": sorted(sa & sb), "only_a": sorted(sa - sb), "only_b": sorted(sb - sa)}

    @mcp.tool()
    def pc_auto2_text_word_and_char_stats(text: str) -> dict[str, int]:
        """Thong ke ky tu, tu, dong va cau trong mot doan van ban."""
        return {
            "chars": len(text),
            "chars_no_spaces": len(re.sub(r"\s+", "", text)),
            "words": len(text.split()),
            "lines": len(text.splitlines()),
            "sentences": len([s for s in re.split(r"[.!?]+", text) if s.strip()]),
        }

    @mcp.tool()
    def pc_auto2_text_wrap_lines(text: str, width: int = 80) -> str:
        """Ngat dong van ban theo chieu rong ky tu co dinh."""
        import textwrap
        return textwrap.fill(text, width=max(20, min(width, 200)))

    @mcp.tool()
    def pc_auto2_text_indent(text: str, spaces: int = 4) -> str:
        """Thut le toan bo cac dong van ban them N khoang trang."""
        pad = " " * max(0, min(spaces, 20))
        return "\n".join(pad + ln for ln in text.splitlines())

    @mcp.tool()
    def pc_auto2_generate_gitignore_snippet(stack: str = "python") -> str:
        """Tao mau .gitignore nhanh cho python, node, go hoac java."""
        presets = {
            "python": "__pycache__/\n*.py[cod]\n.venv/\n.env\n.pytest_cache/\ndist/\nbuild/\n",
            "node": "node_modules/\n.next/\ndist/\n.env\n.env.local\nnpm-debug.log*\n",
            "go": "bin/\n*.exe\n*.test\n.env\nvendor/\n",
            "java": "target/\n*.class\n*.jar\n.idea/\n.gradle/\n",
        }
        return presets.get(stack.lower(), presets["python"])

    @mcp.tool()
    def pc_auto2_generate_editorconfig() -> str:
        """Tao noi dung file .editorconfig chuan cho du an da ngon ngu."""
        return "root = true\n\n[*]\ncharset = utf-8\nend_of_line = lf\ninsert_final_newline = true\nindent_style = space\nindent_size = 4\n\n[*.{js,ts,tsx,json,yml,yaml}]\nindent_size = 2\n"

    @mcp.tool()
    def pc_auto2_generate_makefile_python() -> str:
        """Tao mau Makefile co ban cho du an Python (install, test, lint, clean)."""
        return ".PHONY: install test clean\ninstall:\n\tpip install -r requirements.txt\ntest:\n\tpytest -q\nclean:\n\trm -rf __pycache__ .pytest_cache\n"

    @mcp.tool()
    def pc_auto2_benchmark_cpu_loop(iterations: int = 200000) -> dict[str, Any]:
        """Do nhanh hieu nang don luong Python CPU micro-benchmark."""
        n = max(1000, min(iterations, 2000000))
        t0 = time.perf_counter()
        s = sum(i * i for i in range(n))
        dt = (time.perf_counter() - t0) * 1000
        return {"iterations": n, "elapsed_ms": round(dt, 2), "checksum": s % 1000000}

    @mcp.tool()
    def pc_auto2_benchmark_disk_write_temp(size_mb: int = 5) -> dict[str, Any]:
        """Do nhanh toc do ghi/doc file tam (MB/s) tren thu muc TEMP."""
        import tempfile
        mb = max(1, min(size_mb, 20))
        data = b"\x00" * (mb * 1024 * 1024)
        with tempfile.NamedTemporaryFile(delete=False) as tf:
            path = tf.name
        try:
            t0 = time.perf_counter()
            Path(path).write_bytes(data)
            w_s = time.perf_counter() - t0
            t1 = time.perf_counter()
            _ = Path(path).read_bytes()
            r_s = time.perf_counter() - t1
            return {"size_mb": mb, "write_mb_s": round(mb / max(w_s, 1e-6), 1), "read_mb_s": round(mb / max(r_s, 1e-6), 1)}
        finally:
            try:
                os.remove(path)
            except Exception:
                pass

    @mcp.tool()
    def pc_auto2_check_localhost_ports_batch(ports: list[int]) -> dict[str, bool]:
        """Kiem tra hang loat cac cong TCP tren 127.0.0.1 xem cong nao dang mo."""
        import socket
        res: dict[str, bool] = {}
        for p in ports[:40]:
            s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            s.settimeout(0.3)
            res[str(p)] = s.connect_ex(("127.0.0.1", int(p))) == 0
            s.close()
        return res

    @mcp.tool()
    def pc_auto2_workspace_quick_inventory(directory: str = ".") -> dict[str, Any]:
        """Kiem ke nhanh dau hieu cong nghe cua thu muc du an (Python, Node, Go, Docker, Git)."""
        root = Path(directory).expanduser().resolve()
        markers = ["pyproject.toml", "requirements.txt", "package.json", "go.mod", "Cargo.toml", "Dockerfile", "docker-compose.yml", ".git", ".env"]
        found = {m: (root / m).exists() for m in markers}
        return {"directory": str(root), "markers": found}

    @mcp.tool()
    def pc_auto2_find_config_files(directory: str = ".") -> list[str]:
        """Tim cac file cau hinh pho bien (.json, .yaml, .yml, .toml, .ini, .cfg) o cap 1-2."""
        root = Path(directory).expanduser().resolve()
        exts = {".json", ".yaml", ".yml", ".toml", ".ini", ".cfg"}
        out = []
        for p in root.glob("*"):
            if p.is_file() and p.suffix.lower() in exts:
                out.append(str(p))
            elif p.is_dir() and p.name not in {".git", "node_modules", ".venv"}:
                for sub in p.glob("*"):
                    if sub.is_file() and sub.suffix.lower() in exts:
                        out.append(str(sub))
        return out[:60]

    @mcp.tool()
    def pc_auto2_generate_todo_markdown(title: str, tasks: list[str]) -> str:
        """Tao danh sach checklist Markdown tu danh sach dau viec."""
        lines = [f"# {title}", ""] + [f"- [ ] {t}" for t in tasks]
        return "\n".join(lines)

    @mcp.tool()
    def pc_auto2_parse_markdown_todos(md_path: str) -> dict[str, list[str]]:
        """Doc file Markdown va phan loai cac muc checklist da xong [x] va chua xong [ ]."""
        txt = Path(md_path).expanduser().resolve().read_text(encoding="utf-8", errors="replace")
        done = re.findall(r"-\s*\[[xX]\]\s*(.+)", txt)
        pending = re.findall(r"-\s*\[\s\]\s*(.+)", txt)
        return {"done": done, "pending": pending}

    @mcp.tool()
    def pc_auto2_ascii_bar_chart(items: dict[str, float], width: int = 30) -> str:
        """Ve bieu do cot ASCII nhanh trong terminal tu dictionary {label: value}."""
        if not items:
            return ""
        mx = max(abs(v) for v in items.values()) or 1.0
        lines = []
        for k, v in items.items():
            bar = "#" * int((abs(v) / mx) * width)
            lines.append(f"{k[:18]:18s} | {bar} {v}")
        return "\n".join(lines)

    @mcp.tool()
    def pc_auto2_generate_changelog_entry(version: str, changes: list[str]) -> str:
        """Tao 1 muc Changelog theo chuan Keep a Changelog cho ngay hom nay."""
        today = datetime.now().strftime("%Y-%m-%d")
        body = "\n".join(f"- {c}" for c in changes)
        return f"## [{version}] - {today}\n{body}\n"
