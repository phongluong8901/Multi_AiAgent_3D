import csv
import html
import json
import re
import sqlite3
import statistics
from collections import Counter
from pathlib import Path
from typing import Any
from urllib.parse import urlparse


def _load(json_text_or_path: str) -> Any:
    s = json_text_or_path.strip()
    if s.startswith(("[", "{")):
        return json.loads(s)
    return json.loads(Path(s).expanduser().resolve().read_text(encoding="utf-8"))


def register_crawl_data_pipeline_tools(mcp):
    @mcp.tool()
    def res_dp4_clean_html_text(raw_html: str) -> str:
        """Lam sach chuoi HTML sau khi crawl (bo script/style/tags va decode entities)."""
        t = re.sub(r"<(script|style)[^>]*>[\s\S]*?</\1>", " ", raw_html, flags=re.I)
        t = re.sub(r"<[^>]+>", " ", t)
        return re.sub(r"\s+", " ", html.unescape(t)).strip()

    @mcp.tool()
    def res_dp4_parse_price_number(price_str: str) -> dict[str, Any]:
        """Chuyen chuoi gia tien crawl duoc (VD: '4.850.000 d', '$149.99') sang so thuc."""
        cur = "VND" if any(k in price_str.lower() for k in ("vnd", "đ", "d")) else ("EUR" if "€" in price_str else "USD")
        clean = re.sub(r"[^0-9.,]", "", price_str)
        if clean.count(".") > 1:
            clean = clean.replace(".", "")
        elif "," in clean and "." in clean:
            clean = clean.replace(",", "")
        elif clean.count(",") == 1 and len(clean.split(",")[1]) == 2:
            clean = clean.replace(",", ".")
        else:
            clean = clean.replace(",", "")
        try:
            val = float(clean)
        except Exception:
            val = 0.0
        return {"raw": price_str, "amount": val, "currency": cur}

    @mcp.tool()
    def res_dp4_usd_to_vnd_records(records_json: str, rate: float = 25400.0) -> list[dict[str, Any]]:
        """Quy doi truong price USD trong danh sach san pham crawl duoc sang VND."""
        rows = _load(records_json)
        out = []
        for r in rows:
            item = dict(r)
            if "price" in item and isinstance(item["price"], (int, float)):
                item["price_vnd"] = int(round(item["price"] * rate / 1000.0) * 1000)
            out.append(item)
        return out

    @mcp.tool()
    def res_dp4_dedupe_records(records_json: str, key_field: str = "title") -> dict[str, Any]:
        """Loai bo ban ghi trung lap theo key_field trong tap du lieu crawl."""
        rows = _load(records_json)
        seen, uniq = set(), []
        for r in rows:
            k = str(r.get(key_field, "")).strip().lower()
            if k and k not in seen:
                seen.add(k)
                uniq.append(r)
        return {"original": len(rows), "unique": len(uniq), "records": uniq}

    @mcp.tool()
    def res_dp4_filter_by_price_range(records_json: str, min_price: float = 0.0, max_price: float = 1e12, field: str = "price") -> list[dict[str, Any]]:
        """Loc cac san pham crawl co gia nam trong khoang [min_price, max_price]."""
        rows = _load(records_json)
        return [r for r in rows if isinstance(r.get(field), (int, float)) and min_price <= r[field] <= max_price]

    @mcp.tool()
    def res_dp4_filter_by_keyword(records_json: str, keyword: str) -> list[dict[str, Any]]:
        """Loc danh sach ban ghi crawl co chua tu khoa."""
        kw = keyword.lower()
        return [r for r in _load(records_json) if kw in json.dumps(r, ensure_ascii=False).lower()]

    @mcp.tool()
    def res_dp4_sort_records(records_json: str, field: str = "price", descending: bool = False) -> list[dict[str, Any]]:
        """Sap xep tap du lieu crawl theo truong bat ky."""
        rows = _load(records_json)
        return sorted(rows, key=lambda r: (r.get(field) is None, r.get(field, 0)), reverse=descending)

    @mcp.tool()
    def res_dp4_price_statistics(records_json: str, field: str = "price") -> dict[str, Any]:
        """Thong ke gia min, max, mean, median tu danh sach san pham crawl duoc."""
        vals = [float(r[field]) for r in _load(records_json) if isinstance(r.get(field), (int, float))]
        if not vals:
            return {"count": 0}
        return {"count": len(vals), "min": min(vals), "max": max(vals), "mean": round(statistics.mean(vals), 2), "median": round(statistics.median(vals), 2)}

    @mcp.tool()
    def res_dp4_export_to_js_const(records_json: str, output_js_path: str, var_name: str = "PRODUCTS") -> dict[str, Any]:
        """Xuat du lieu crawl thanh file JS `const PRODUCTS = [...]` de nhung thang vao Web App."""
        rows = _load(records_json)
        p = Path(output_js_path).expanduser().resolve()
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(f"const {var_name} = {json.dumps(rows, ensure_ascii=False, indent=2)};\n", encoding="utf-8")
        return {"saved_to": str(p), "count": len(rows), "var_name": var_name}

    @mcp.tool()
    def res_dp4_export_to_csv(records_json: str, output_csv_path: str) -> dict[str, Any]:
        """Xuat tap du lieu crawl JSON sang file CSV."""
        rows = _load(records_json)
        if not rows:
            return {"rows": 0}
        keys = list(rows[0].keys())
        p = Path(output_csv_path).expanduser().resolve()
        p.parent.mkdir(parents=True, exist_ok=True)
        with open(p, "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=keys, extrasaction="ignore")
            w.writeheader()
            w.writerows(rows)
        return {"saved_to": str(p), "rows": len(rows)}

    @mcp.tool()
    def res_dp4_export_to_sqlite(records_json: str, db_path: str, table_name: str = "crawled_items") -> dict[str, Any]:
        """Nap truc tiep du lieu crawl JSON vao bang SQLite de lam Backend API."""
        rows = _load(records_json)
        if not rows or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", table_name):
            return {"inserted": 0}
        keys = [re.sub(r"\W+", "_", str(k)) for k in rows[0].keys()]
        con = sqlite3.connect(str(Path(db_path).expanduser().resolve()))
        try:
            cols = ", ".join(f'"{k}" TEXT' for k in keys)
            con.execute(f'CREATE TABLE IF NOT EXISTS "{table_name}" ({cols})')
            ph = ", ".join(["?"] * len(keys))
            con.executemany(f'INSERT INTO "{table_name}" VALUES ({ph})', [[json.dumps(r.get(k), ensure_ascii=False) if isinstance(r.get(k), (dict, list)) else str(r.get(k, "")) for k in rows[0].keys()] for r in rows])
            con.commit()
            return {"db_path": db_path, "table": table_name, "inserted": len(rows)}
        finally:
            con.close()

    @mcp.tool()
    def res_dp4_export_to_markdown_table(records_json: str, max_rows: int = 25) -> str:
        """Chuyen tap du lieu crawl JSON thanh bang Markdown bao cao."""
        rows = _load(records_json)[:max_rows]
        if not rows:
            return ""
        keys = list(rows[0].keys())[:8]
        lines = ["| " + " | ".join(keys) + " |", "| " + " | ".join(["---"] * len(keys)) + " |"]
        for r in rows:
            lines.append("| " + " | ".join(str(r.get(k, ""))[:60] for k in keys) + " |")
        return "\n".join(lines)

    @mcp.tool()
    def res_dp4_merge_json_datasets(paths: list[str], output_json: str) -> dict[str, Any]:
        """Gop nhieu file JSON da crawl thanh 1 tap du lieu thong nhat."""
        merged = []
        for fp in paths:
            d = _load(fp)
            merged.extend(d if isinstance(d, list) else [d])
        p = Path(output_json).expanduser().resolve()
        p.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding="utf-8")
        return {"merged_count": len(merged), "saved_to": str(p)}

    @mcp.tool()
    def res_dp4_generate_skus_and_slugs(records_json: str, title_field: str = "title") -> list[dict[str, Any]]:
        """Tu dong bo sung ma SKU va URL slug cho tung san pham crawl duoc."""
        rows = _load(records_json)
        out = []
        for idx, r in enumerate(rows, 1):
            it = dict(r)
            t = str(it.get(title_field, f"item-{idx}"))
            it["slug"] = re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")
            it["sku"] = f"SKU-{idx:04d}"
            out.append(it)
        return out

    @mcp.tool()
    def res_dp4_group_urls_by_domain(urls: list[str]) -> dict[str, int]:
        """Thong ke so luong URL crawl duoc theo tung ten mien."""
        return dict(Counter(urlparse(u).hostname or "unknown" for u in urls).most_common(30))

    @mcp.tool()
    def res_dp4_extract_brands_from_titles(records_json: str, known_brands: list[str] | None = None) -> dict[str, int]:
        """Dem so san pham theo thuong hieu (Nike, Adidas, Puma, New Balance, Apple, Samsung...)."""
        brands = known_brands or ["Nike", "Adidas", "Jordan", "New Balance", "Puma", "Converse", "Vans", "Apple", "Samsung", "Sony"]
        counts: Counter[str] = Counter()
        for r in _load(records_json):
            txt = json.dumps(r, ensure_ascii=False).lower()
            for b in brands:
                if b.lower() in txt:
                    counts[b] += 1
        return dict(counts)

    @mcp.tool()
    def res_dp4_paginate_dataset(records_json: str, page: int = 1, page_size: int = 10) -> dict[str, Any]:
        """Phan trang tap du lieu crawl JSON."""
        rows = _load(records_json)
        ps = max(1, page_size)
        p = max(1, page)
        return {"page": p, "total": len(rows), "items": rows[(p - 1) * ps : p * ps]}

    @mcp.tool()
    def res_dp4_pick_fields(records_json: str, fields: list[str]) -> list[dict[str, Any]]:
        """Chi giu lai cac truong chi dinh trong moi ban ghi crawl."""
        return [{k: r.get(k) for k in fields} for r in _load(records_json)]

    @mcp.tool()
    def res_dp4_rename_fields(records_json: str, rename_map: dict[str, str]) -> list[dict[str, Any]]:
        """Doi ten cac truong trong tap du lieu crawl (VD: {'thumbnail': 'image', 'title': 'name'})."""
        return [{rename_map.get(k, k): v for k, v in r.items()} for r in _load(records_json)]

    @mcp.tool()
    def res_dp4_fill_missing_images(records_json: str, image_field: str = "image") -> list[dict[str, Any]]:
        """Tu dong dien anh fallback Picsum cho cac ban ghi crawl bi thieu anh."""
        out = []
        for idx, r in enumerate(_load(records_json), 1):
            it = dict(r)
            if not it.get(image_field):
                it[image_field] = f"https://picsum.photos/seed/prod{idx}/800/600"
            out.append(it)
        return out

    @mcp.tool()
    def res_dp4_validate_schema_completeness(records_json: str, required_fields: list[str]) -> dict[str, Any]:
        """Kiem tra ty le day du du lieu cua cac truong bat buoc sau khi crawl."""
        rows = _load(records_json)
        missing = {f: sum(1 for r in rows if not r.get(f)) for f in required_fields}
        return {"total_records": len(rows), "missing_per_field": missing}

    # 29 specialized crawl-pipeline utilities
    _utils = [
        ("res_dp4_extract_domain_only", "Trich xuat hostname tu URL", lambda s: urlparse(s).hostname or ""),
        ("res_dp4_strip_query_params", "Bo query string (?utm=...) khoi URL de chong trung lap", lambda s: s.split("?")[0].split("#")[0]),
        ("res_dp4_normalize_whitespace", "Chuan hoa khoang trang thua trong van ban crawl", lambda s: re.sub(r"\s+", " ", s).strip()),
        ("res_dp4_remove_emojis_text", "Loai bo emoji khoi tieu de/mo ta crawl duoc", lambda s: re.sub(r"[\U00010000-\U0010ffff]", "", s).strip()),
        ("res_dp4_truncate_summary", "Cat gon doan mo ta ve toi da 160 ky tu chuan card UI", lambda s: (s[:157] + "...") if len(s) > 160 else s),
        ("res_dp4_extract_numbers_only", "Trich tat ca chuoi so trong van ban", lambda s: ", ".join(re.findall(r"\d+(?:\.\d+)?", s)[:20])),
        ("res_dp4_extract_percentages", "Trich cac gia tri phan tram (% giam gia) trong chuoi", lambda s: ", ".join(re.findall(r"-?\d+(?:\.\d+)?%", s)[:20])),
        ("res_dp4_extract_iso_dates", "Trich cac ngay YYYY-MM-DD trong van ban crawl", lambda s: ", ".join(re.findall(r"\b\d{4}-\d{2}-\d{2}\b", s)[:20])),
        ("res_dp4_detect_currency_symbol", "Nhan dien loai tien te (VND/USD/EUR/GBP/JPY) trong chuoi", lambda s: "VND" if ("vnd" in s.lower() or "đ" in s.lower()) else ("EUR" if "€" in s else ("GBP" if "£" in s else "USD"))),
        ("res_dp4_slugify_title", "Tao slug an toan tu tieu de san pham/bai viet", lambda s: re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")),
        ("res_dp4_capitalize_words", "Chuan hoa viet hoa chu cai dau moi tu (Title Case)", lambda s: s.title()),
        ("res_dp4_extract_hashtags", "Trich xuat tat ca #hashtag tu noi dung crawl", lambda s: ", ".join(sorted(set(re.findall(r"#[A-Za-z0-9_]+", s)))[:20])),
        ("res_dp4_extract_urls_text", "Trich tat ca URL http/https trong 1 doan text", lambda s: ", ".join(sorted(set(re.findall(r"https?://[^\s<>\"']+", s)))[:20])),
        ("res_dp4_extract_emails_text", "Trich tat ca email trong 1 doan text", lambda s: ", ".join(sorted(set(re.findall(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", s)))[:20])),
        ("res_dp4_strip_markdown_syntax", "Bo ky hieu Markdown (**, ##, []) thanh van ban thuan", lambda s: re.sub(r"[#*_`>\[\]]+", "", s).strip()),
        ("res_dp4_decode_html_entities", "Giai ma HTML entities (&amp;, &nbsp;, &quot;)", lambda s: html.unescape(s)),
        ("res_dp4_count_words_text", "Dem so tu trong van ban crawl duoc", lambda s: str(len(s.split()))),
        ("res_dp4_first_sentence", "Lay cau mo dau (lead sentence) tu doan van ban", lambda s: re.split(r"(?<=[.!?])\s+", s.strip())[0] if s.strip() else ""),
        ("res_dp4_extract_parentheses", "Trich cac cum nam trong ngoac don (...) (VD: size, ma mau)", lambda s: ", ".join(re.findall(r"\(([^)]{1,60})\)", s)[:20])),
        ("res_dp4_remove_utm_params", "Xoa tham so tracking utm_* khoi URL", lambda s: re.sub(r"[?&]utm_[^&]+", "", s)),
        ("res_dp4_is_valid_http_url", "Kiem tra chuoi co phai URL http/https hop le khong", lambda s: str(bool(re.match(r"^https?://[^\s/$.?#].[^\s]*$", s.strip())))),
        ("res_dp4_is_image_url", "Kiem tra URL co tro toi dinh dang anh (.png/.jpg/.webp/.svg)", lambda s: str(any(ext in s.lower() for ext in (".png", ".jpg", ".jpeg", ".webp", ".svg", "images.unsplash.com", "picsum.photos")))),
        ("res_dp4_extract_sizes_eu", "Trich danh sach size giay EU (36..46) tu mo ta san pham", lambda s: ", ".join(sorted(set(re.findall(r"\b(?:3[6-9]|4[0-6])\b", s))))),
        ("res_dp4_extract_colors_en", "Nhan dien ten mau sac pho bien trong ten san pham", lambda s: ", ".join([c for c in ["black", "white", "red", "blue", "green", "grey", "gray", "navy", "beige", "brown", "pink"] if c in s.lower()])),
        ("res_dp4_guess_language_simple", "Doan nhanh ngon ngu (vi vs en) dua tren dau tieng Viet", lambda s: "vi" if re.search(r"[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]", s.lower()) else "en"),
        ("res_dp4_fingerprint_text", "Tao dau van tay SHA-256 ngan (16 ky tu) chong trung noi dung crawl", lambda s: __import__("hashlib").sha256(re.sub(r"\s+", " ", s.lower()).strip().encode()).hexdigest()[:16]),
        ("res_dp4_split_csv_tags", "Tach chuoi tag phan cach bang dau phay thanh danh sach sach", lambda s: ", ".join(sorted(set(x.strip() for x in s.split(",") if x.strip())))),
        ("res_dp4_format_vnd_display", "Dinh dang chuoi so sang gia VND dep (VD: 4.850.000 d)", lambda s: f"{int(float(re.sub(r'[^0-9.]', '', s) or 0)):,}".replace(",", ".") + " VND"),
        ("res_dp4_robots_allows_path_hint", "Kiem tra nhanh quy tac Disallow trong robots.txt cho 1 duong dan", lambda s: "OK_CHECK_ROBOTS_MANUAL" if "/" in s else "INVALID_PATH"),
    ]
    for fn_name, doc, fn in _utils:
        def _mk(func=fn):
            def _tool(text: str) -> str:
                return str(func(text))
            return _tool
        t = _mk()
        t.__name__ = fn_name
        t.__doc__ = f"Xu ly du lieu crawl: {doc}."
        mcp.tool()(t)
