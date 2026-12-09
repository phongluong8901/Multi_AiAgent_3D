import base64
import csv
import hashlib
import html
import ipaddress
import json
import math
import os
import re
import secrets
import sqlite3
import struct
import time
import urllib.parse
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any


def register_ultra_dev_productivity_tools(mcp):
    @mcp.tool()
    def pc_dev3_base32_encode(text: str) -> str:
        """Ma hoa chuoi UTF-8 sang Base32."""
        return base64.b32encode(text.encode("utf-8")).decode("ascii")

    @mcp.tool()
    def pc_dev3_base32_decode(b32_text: str) -> str:
        """Giai ma chuoi Base32 sang UTF-8."""
        return base64.b32decode(b32_text.encode("ascii")).decode("utf-8", errors="replace")

    @mcp.tool()
    def pc_dev3_hex_encode_text(text: str) -> str:
        """Chuyen chuoi UTF-8 sang bieu dien Hex."""
        return text.encode("utf-8").hex()

    @mcp.tool()
    def pc_dev3_hex_decode_text(hex_str: str) -> str:
        """Chuyen chuoi Hex ve van ban UTF-8."""
        return bytes.fromhex(hex_str.replace(" ", "")).decode("utf-8", errors="replace")

    @mcp.tool()
    def pc_dev3_html_escape(text: str) -> str:
        """Ma hoa cac ky tu dac biet HTML (&, <, >, \", ')."""
        return html.escape(text, quote=True)

    @mcp.tool()
    def pc_dev3_html_unescape(text: str) -> str:
        """Giai ma cac HTML entities (&amp;, &lt;, &quot;...)."""
        return html.unescape(text)

    @mcp.tool()
    def pc_dev3_hash_blake2b_sha3(text: str) -> dict[str, str]:
        """Tinh ma bam hien dai BLAKE2b va SHA3-256 cho chuoi."""
        b = text.encode("utf-8")
        return {"blake2b": hashlib.blake2b(b).hexdigest(), "sha3_256": hashlib.sha3_256(b).hexdigest()}

    @mcp.tool()
    def pc_dev3_pbkdf2_derive_hex(password: str, salt: str, iterations: int = 100000) -> str:
        """Dan xuat khoa PBKDF2-HMAC-SHA256 dang hex."""
        dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), max(1000, min(iterations, 500000)))
        return dk.hex()

    @mcp.tool()
    def pc_dev3_uuid5_deterministic(namespace_url: str, name: str) -> str:
        """Sinh UUIDv5 co dinh (deterministic) tu namespace URL va ten."""
        return str(uuid.uuid5(uuid.NAMESPACE_URL, f"{namespace_url}:{name}"))

    @mcp.tool()
    def pc_dev3_totp_verify_window(secret_b32: str, step_seconds: int = 30) -> dict[str, Any]:
        """Tao ma TOTP 6 so (RFC 6238) tu khoa bi mat Base32 de test 2FA cuc bo."""
        import hmac
        key = base64.b32decode(secret_b32.upper().replace(" ", ""), casefold=True)
        counter = int(time.time() // max(1, step_seconds))
        msg = struct.pack(">Q", counter)
        digest = hmac.new(key, msg, hashlib.sha1).digest()
        off = digest[-1] & 0x0F
        code = (struct.unpack(">I", digest[off : off + 4])[0] & 0x7FFFFFFF) % 1_000_000
        return {"code": f"{code:06d}", "valid_for_seconds": step_seconds - int(time.time() % step_seconds)}

    @mcp.tool()
    def pc_dev3_cidr_details(cidr: str) -> dict[str, Any]:
        """Phan tich mang CIDR (network, broadcast, netmask, so host kha dung)."""
        net = ipaddress.ip_network(cidr, strict=False)
        return {"network": str(net.network_address), "broadcast": str(net.broadcast_address), "netmask": str(net.netmask), "num_addresses": net.num_addresses, "prefixlen": net.prefixlen}

    @mcp.tool()
    def pc_dev3_ip_in_cidr_check(ip: str, cidr: str) -> dict[str, Any]:
        """Kiem tra 1 dia chi IP co nam trong dai mang CIDR hay khong."""
        return {"ip": ip, "cidr": cidr, "in_network": ipaddress.ip_address(ip) in ipaddress.ip_network(cidr, strict=False)}

    @mcp.tool()
    def pc_dev3_mac_normalize(mac: str) -> dict[str, str]:
        """Chuan hoa dia chi MAC sang cac dinh dang colon, hyphen va bare."""
        clean = re.sub(r"[^0-9a-fA-F]", "", mac).upper()
        if len(clean) != 12:
            return {"error": "invalid_mac"}
        pairs = [clean[i : i + 2] for i in range(0, 12, 2)]
        return {"colon": ":".join(pairs), "hyphen": "-".join(pairs), "bare": clean}

    @mcp.tool()
    def pc_dev3_seconds_to_human_duration(seconds: int) -> str:
        """Doi so giay sang chuoi thoi luong de doc (VD: 2d 3h 15m 10s)."""
        s = max(0, int(seconds))
        d, s = divmod(s, 86400)
        h, s = divmod(s, 3600)
        m, s = divmod(s, 60)
        return f"{d}d {h}h {m}m {s}s"

    @mcp.tool()
    def pc_dev3_utc_offset_convert(iso_utc: str, offset_hours: float = 7.0) -> str:
        """Chuyen moc thoi gian ISO UTC sang mui gio offset_hours (mac dinh UTC+7 VN)."""
        dt = datetime.fromisoformat(iso_utc.replace("Z", "+00:00"))
        tz = timezone(timedelta(hours=offset_hours))
        return dt.astimezone(tz).isoformat()

    @mcp.tool()
    def pc_dev3_weekday_calendar_month(year: int, month: int) -> str:
        """In lich thang dang van ban sach se cho nam/thang chi dinh."""
        import calendar
        return calendar.month(year, max(1, min(month, 12)))

    @mcp.tool()
    def pc_dev3_business_days_between(start_ymd: str, end_ymd: str) -> dict[str, int]:
        """Dem so ngay lam viec (Thu 2 - Thu 6) giua 2 moc ngay YYYY-MM-DD."""
        d1, d2 = datetime.fromisoformat(start_ymd).date(), datetime.fromisoformat(end_ymd).date()
        if d2 < d1:
            d1, d2 = d2, d1
        total = (d2 - d1).days + 1
        work = sum(1 for i in range(total) if (d1 + timedelta(days=i)).weekday() < 5)
        return {"total_days": total, "business_days": work, "weekend_days": total - work}

    @mcp.tool()
    def pc_dev3_sqlite_quick_select(db_path: str, sql_select: str, limit: int = 30) -> dict[str, Any]:
        """Chay truy van SQL SELECT an toan (chi doc) tren file SQLite."""
        q = sql_select.strip()
        if not q.lower().startswith(("select", "pragma", "with")):
            return {"error": "only_readonly_select_allowed"}
        con = sqlite3.connect(str(Path(db_path).expanduser().resolve()))
        try:
            cur = con.execute(q)
            cols = [d[0] for d in cur.description] if cur.description else []
            rows = cur.fetchmany(max(1, min(limit, 200)))
            return {"columns": cols, "rows": [list(r) for r in rows]}
        finally:
            con.close()

    @mcp.tool()
    def pc_dev3_sqlite_import_csv(db_path: str, table_name: str, csv_path: str) -> dict[str, Any]:
        """Nap nhanh file CSV vao 1 bang moi trong file SQLite."""
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", table_name):
            return {"error": "invalid_table_name"}
        with open(Path(csv_path).expanduser().resolve(), "r", encoding="utf-8-sig", newline="") as f:
            r = csv.reader(f)
            headers = [re.sub(r"\W+", "_", h.strip()) or f"col_{i}" for i, h in enumerate(next(r, []))]
            rows = list(r)
        con = sqlite3.connect(str(Path(db_path).expanduser().resolve()))
        try:
            cols_ddl = ", ".join(f'"{c}" TEXT' for c in headers)
            con.execute(f'CREATE TABLE IF NOT EXISTS "{table_name}" ({cols_ddl})')
            ph = ", ".join(["?"] * len(headers))
            con.executemany(f'INSERT INTO "{table_name}" VALUES ({ph})', [row[: len(headers)] for row in rows])
            con.commit()
            return {"table": table_name, "inserted_rows": len(rows)}
        finally:
            con.close()

    @mcp.tool()
    def pc_dev3_sqlite_vacuum_db(db_path: str) -> dict[str, Any]:
        """Toi uu va nen dung luong file SQLite bang lenh VACUUM."""
        p = Path(db_path).expanduser().resolve()
        before = p.stat().st_size
        con = sqlite3.connect(str(p))
        try:
            con.execute("VACUUM")
        finally:
            con.close()
        return {"before_kb": round(before / 1024, 1), "after_kb": round(p.stat().st_size / 1024, 1)}

    @mcp.tool()
    def pc_dev3_json_deep_merge(json_a: str, json_b: str) -> dict[str, Any]:
        """Gop sau (deep merge) 2 chuoi JSON object (B ghi de A)."""
        def merge(a: Any, b: Any) -> Any:
            if isinstance(a, dict) and isinstance(b, dict):
                out = dict(a)
                for k, v in b.items():
                    out[k] = merge(out[k], v) if k in out else v
                return out
            return b
        return merge(json.loads(json_a), json.loads(json_b))

    @mcp.tool()
    def pc_dev3_json_schema_infer_simple(json_text: str) -> Any:
        """Suy luan nhanh luoc do kieu du lieu tu 1 mau JSON."""
        def infer(x: Any) -> Any:
            if isinstance(x, dict):
                return {k: infer(v) for k, v in list(x.items())[:40]}
            if isinstance(x, list):
                return [infer(x[0])] if x else []
            return type(x).__name__
        return infer(json.loads(json_text))

    @mcp.tool()
    def pc_dev3_regex_escape_literal(text: str) -> str:
        """Escape chuoi van ban thanh mau regex khop chinh xac."""
        return re.escape(text)

    @mcp.tool()
    def pc_dev3_regex_split_text(pattern: str, text: str) -> list[str]:
        """Tach chuoi van ban theo bieu thuc chinh quy."""
        return re.split(pattern, text)[:100]

    @mcp.tool()
    def pc_dev3_unicode_codepoints(text: str) -> list[dict[str, str]]:
        """Xem ma Unicode (U+XXXX) va ten ky tu cho tung ky tu trong chuoi."""
        import unicodedata
        return [{"char": c, "codepoint": f"U+{ord(c):04X}", "name": unicodedata.name(c, "UNKNOWN")} for c in text[:40]]

    @mcp.tool()
    def pc_dev3_remove_vietnamese_diacritics(text: str) -> str:
        """Bo dau tieng Viet chuan Unicode (bao gom d/D)."""
        import unicodedata
        s = text.replace("đ", "d").replace("Đ", "D")
        return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")

    @mcp.tool()
    def pc_dev3_password_entropy_bits(password: str) -> dict[str, Any]:
        """Tinh so bit entropy uoc luong cua 1 mat khau."""
        pool = 0
        if any(c.islower() for c in password): pool += 26
        if any(c.isupper() for c in password): pool += 26
        if any(c.isdigit() for c in password): pool += 10
        if any(not c.isalnum() for c in password): pool += 32
        bits = len(password) * math.log2(max(1, pool))
        return {"length": len(password), "charset_size": pool, "entropy_bits": round(bits, 2)}

    @mcp.tool()
    def pc_dev3_generate_passphrase_words(word_count: int = 5, sep: str = "-") -> str:
        """Tao passphrase de nho nhung manh tu danh sach tu chuan."""
        words = ["amber", "beacon", "cedar", "delta", "ember", "falcon", "granite", "harbor", "ivory", "jasper", "kernel", "lantern", "meadow", "nebula", "onyx", "prism", "quartz", "river", "summit", "timber", "ultra", "velvet", "willow", "zenith"]
        return sep.join(secrets.choice(words) for _ in range(max(3, min(word_count, 10))))

    @mcp.tool()
    def pc_dev3_lorem_ipsum_generator(paragraphs: int = 2) -> str:
        """Sinh van ban gia Lorem Ipsum de test giao dien web/tai lieu."""
        p = "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris."
        return "\n\n".join([p] * max(1, min(paragraphs, 10)))

    @mcp.tool()
    def pc_dev3_sql_format_basic(sql: str) -> str:
        """Dinh dang xuong dong co ban cho cau lenh SQL de de doc."""
        kws = ["SELECT", "FROM", "WHERE", "JOIN", "LEFT JOIN", "INNER JOIN", "GROUP BY", "ORDER BY", "HAVING", "LIMIT"]
        out = re.sub(r"\s+", " ", sql.strip())
        for kw in kws:
            out = re.sub(rf"\b{kw}\b", f"\n{kw}", out, flags=re.I)
        return out.strip()

    @mcp.tool()
    def pc_dev3_url_normalize(url: str) -> str:
        """Chuan hoa URL (lowercase scheme/host, sap xep query params)."""
        u = urllib.parse.urlparse(url.strip())
        qs = urllib.parse.urlencode(sorted(urllib.parse.parse_qsl(u.query)))
        return urllib.parse.urlunparse((u.scheme.lower(), u.netloc.lower(), u.path or "/", u.params, qs, ""))

    @mcp.tool()
    def pc_dev3_extract_domain_parts(url: str) -> dict[str, Any]:
        """Tach domain, port, path segments va extension tu URL."""
        u = urllib.parse.urlparse(url)
        segs = [s for s in u.path.split("/") if s]
        return {"host": u.hostname, "port": u.port, "segments": segs, "has_query": bool(u.query)}

    @mcp.tool()
    def pc_dev3_math_eval_safe(expression: str) -> dict[str, Any]:
        """Tinh bieu thuc toan hoc co ban an toan (+, -, *, /, **, %, ngoac don)."""
        if not re.fullmatch(r"[0-9\s+\-*/().%]+", expression):
            return {"error": "unsafe_or_invalid_expression"}
        try:
            return {"expression": expression, "result": eval(expression, {"__builtins__": {}}, {})}
        except Exception as e:
            return {"error": str(e)}

    @mcp.tool()
    def pc_dev3_percent_change(old_value: float, new_value: float) -> dict[str, Any]:
        """Tinh muc thay doi tuyet doi va % tang/giam giua 2 gia tri."""
        diff = new_value - old_value
        pct = (diff / old_value) * 100 if old_value != 0 else None
        return {"diff": round(diff, 4), "percent_change": round(pct, 2) if pct is not None else None}

    @mcp.tool()
    def pc_dev3_storage_transfer_time_est(size_gb: float, speed_mbps: float) -> dict[str, Any]:
        """Uoc tinh thoi gian tai/chuyen file dung luong size_gb o toc do speed_mbps."""
        secs = (size_gb * 8192.0) / max(0.01, speed_mbps)
        return {"size_gb": size_gb, "speed_mbps": speed_mbps, "seconds": round(secs, 1), "minutes": round(secs / 60, 2)}

    @mcp.tool()
    def pc_dev3_markdown_table_from_dicts(records: list[dict[str, Any]]) -> str:
        """Chuyen danh sach dictionary JSON sang bang Markdown."""
        if not records:
            return ""
        keys = list(records[0].keys())
        lines = ["| " + " | ".join(keys) + " |", "| " + " | ".join(["---"] * len(keys)) + " |"]
        for r in records[:50]:
            lines.append("| " + " | ".join(str(r.get(k, "")) for k in keys) + " |")
        return "\n".join(lines)

    @mcp.tool()
    def pc_dev3_markdown_callout_box(kind: str, text: str) -> str:
        """Tao khung GitHub Alert Markdown (NOTE, TIP, IMPORTANT, WARNING, CAUTION)."""
        k = kind.upper() if kind.upper() in {"NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"} else "NOTE"
        return f"> [!{k}]\n> {text}"

    @mcp.tool()
    def pc_dev3_generate_meeting_notes_md(title: str, attendees: list[str]) -> str:
        """Tao mau ghi chu cuoc hop (Meeting Notes) Markdown gon sach."""
        today = datetime.now().strftime("%Y-%m-%d")
        att = ", ".join(attendees)
        return f"# Meeting: {title}\n- **Date**: {today}\n- **Attendees**: {att}\n\n## Agenda\n- \n\n## Decisions\n- \n\n## Action Items\n- [ ] Owner: Task (Due)\n"

    @mcp.tool()
    def pc_dev3_generate_adr_template_md(number: int, title: str) -> str:
        """Tao mau Architecture Decision Record (ADR) cho du an phan mem."""
        return f"# ADR-{number:03d}: {title}\n- **Date**: {datetime.now().strftime('%Y-%m-%d')}\n- **Status**: Proposed\n\n## Context\n\n## Decision\n\n## Consequences\n"

    @mcp.tool()
    def pc_dev3_generate_daily_standup_md(yesterday: list[str], today: list[str], blockers: list[str] | None = None) -> str:
        """Tao bao cao Daily Standup Markdown (Yesterday, Today, Blockers)."""
        y = "\n".join(f"- {x}" for x in yesterday) or "- None"
        t = "\n".join(f"- {x}" for x in today) or "- None"
        b = "\n".join(f"- {x}" for x in (blockers or [])) or "- None"
        return f"### Yesterday\n{y}\n\n### Today\n{t}\n\n### Blockers\n{b}\n"

    @mcp.tool()
    def pc_dev3_parse_key_value_lines(text: str, sep: str = ":") -> dict[str, str]:
        """Phan tich danh sach dong dang 'Key: Value' thanh JSON object."""
        out = {}
        for ln in text.splitlines():
            if sep in ln:
                k, v = ln.split(sep, 1)
                out[k.strip()] = v.strip()
        return out

    @mcp.tool()
    def pc_dev3_chunk_list_items(items: list[Any], chunk_size: int = 5) -> list[list[Any]]:
        """Chia 1 danh sach thanh cac nhom nho co kich thuoc chunk_size."""
        n = max(1, chunk_size)
        return [items[i : i + n] for i in range(0, len(items), n)]

    @mcp.tool()
    def pc_dev3_frequency_counter(items: list[str]) -> list[dict[str, Any]]:
        """Dem tan suat xuat hien cua tung phan tu trong danh sach."""
        from collections import Counter
        return [{"item": k, "count": v} for k, v in Counter(items).most_common(50)]

    @mcp.tool()
    def pc_dev3_dedupe_preserve_order(items: list[str]) -> list[str]:
        """Loai bo phan tu trung lap trong danh sach ma van giu nguyen thu tu."""
        seen = set()
        return [x for x in items if not (x in seen or seen.add(x))]

    @mcp.tool()
    def pc_dev3_sort_natural_strings(items: list[str]) -> list[str]:
        """Sap xep tu nhien (file2 dung truoc file10)."""
        return sorted(items, key=lambda s: [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", s)])

    @mcp.tool()
    def pc_dev3_check_balanced_brackets(code_text: str) -> dict[str, Any]:
        """Kiem tra tinh can bang ngoac (), [], {} trong doan code/JSON."""
        stack, pairs = [], {")": "(", "]": "[", "}": "{"}
        for i, c in enumerate(code_text):
            if c in "([{":
                stack.append((c, i))
            elif c in ")]}":
                if not stack or stack[-1][0] != pairs[c]:
                    return {"balanced": False, "mismatch_at_index": i, "char": c}
                stack.pop()
        return {"balanced": len(stack) == 0, "unclosed_count": len(stack)}

    @mcp.tool()
    def pc_dev3_extract_semver_versions(text: str) -> list[str]:
        """Trich xuat tat ca chuoi phien ban SemVer (x.y.z) tu van ban/log."""
        return sorted(set(re.findall(r"\bv?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\b", text)))[:60]

    @mcp.tool()
    def pc_dev3_generate_env_secret_pair(prefix: str = "APP") -> dict[str, str]:
        """Sinh cap bien SECRET_KEY va API_TOKEN ngau nhien an toan de dan vao .env."""
        return {f"{prefix}_SECRET_KEY": secrets.token_hex(32), f"{prefix}_API_TOKEN": secrets.token_urlsafe(32)}

    @mcp.tool()
    def pc_dev3_benchmark_json_parse(iterations: int = 5000) -> dict[str, Any]:
        """Do nhanh toc do serialize/deserialize JSON cua Python tren may hien tai."""
        n = max(100, min(iterations, 50000))
        payload = {"id": 123, "tags": ["mcp", "pc", "bench"], "metrics": {"cpu": 12.5, "ok": True}}
        t0 = time.perf_counter()
        for _ in range(n):
            json.loads(json.dumps(payload))
        ms = (time.perf_counter() - t0) * 1000
        return {"iterations": n, "elapsed_ms": round(ms, 2), "ops_per_sec": int(n / max(ms / 1000, 1e-6))}

    @mcp.tool()
    def pc_dev3_generate_cron_presets() -> dict[str, str]:
        """Tra ve bang cac bieu thuc Cron pho bien nhat cho automation."""
        return {
            "every_5_min": "*/5 * * * *", "hourly": "0 * * * *", "daily_midnight": "0 0 * * *",
            "daily_8am": "0 8 * * *", "weekdays_9am": "0 9 * * 1-5", "weekly_monday_8am": "0 8 * * 1", "monthly_1st": "0 0 1 * *",
        }
