import csv
import hashlib
import io
import json
import os
import random
import re
from collections import Counter
from pathlib import Path
from typing import Any


def _p(path: str) -> Path:
    return Path(path).expanduser().resolve()


def register_ultra_file_text_tools(mcp):
    @mcp.tool()
    def pc_txt3_head_lines(file_path: str, n: int = 25) -> str:
        """Doc nhanh N dong dau tien cua file van ban."""
        with open(_p(file_path), "r", encoding="utf-8", errors="replace") as f:
            return "".join(next(f, "") for _ in range(max(1, min(n, 300))))

    @mcp.tool()
    def pc_txt3_tail_lines(file_path: str, n: int = 25) -> str:
        """Doc nhanh N dong cuoi cung cua file van ban."""
        lines = _p(file_path).read_text(encoding="utf-8", errors="replace").splitlines()
        return "\n".join(lines[-max(1, min(n, 300)) :])

    @mcp.tool()
    def pc_txt3_sample_random_lines(file_path: str, k: int = 10) -> list[str]:
        """Lay mau ngau nhien K dong tu mot file van ban/log/CSV."""
        lines = _p(file_path).read_text(encoding="utf-8", errors="replace").splitlines()
        return random.sample(lines, min(len(lines), max(1, min(k, 100)))) if lines else []

    @mcp.tool()
    def pc_txt3_reverse_lines(input_path: str, output_path: str) -> dict[str, Any]:
        """Dao nguoc thu tu cac dong trong file van ban."""
        lines = _p(input_path).read_text(encoding="utf-8", errors="replace").splitlines()
        _p(output_path).write_text("\n".join(reversed(lines)) + "\n", encoding="utf-8")
        return {"lines": len(lines), "output": output_path}

    @mcp.tool()
    def pc_txt3_filter_lines_contains(input_path: str, output_path: str, keyword: str, invert: bool = False) -> dict[str, Any]:
        """Loc cac dong chua (hoac khong chua neu invert=True) tu khoa ra file moi."""
        lines = _p(input_path).read_text(encoding="utf-8", errors="replace").splitlines()
        kw = keyword.lower()
        kept = [ln for ln in lines if ((kw not in ln.lower()) if invert else (kw in ln.lower()))]
        _p(output_path).write_text("\n".join(kept) + ("\n" if kept else ""), encoding="utf-8")
        return {"input_lines": len(lines), "kept_lines": len(kept), "output": output_path}

    @mcp.tool()
    def pc_txt3_strip_trailing_whitespace(file_path: str) -> dict[str, Any]:
        """Xoa khoang trang thua o cuoi moi dong trong file van ban."""
        p = _p(file_path)
        lines = p.read_text(encoding="utf-8", errors="replace").splitlines()
        cleaned = [ln.rstrip() for ln in lines]
        p.write_text("\n".join(cleaned) + ("\n" if cleaned else ""), encoding="utf-8")
        return {"file": str(p), "lines_processed": len(cleaned)}

    @mcp.tool()
    def pc_txt3_tabs_to_spaces(file_path: str, spaces: int = 4) -> dict[str, Any]:
        """Chuyen doi tat ca ky tu Tab sang N khoang trang trong file."""
        p = _p(file_path)
        txt = p.read_text(encoding="utf-8", errors="replace")
        cnt = txt.count("\t")
        p.write_text(txt.replace("\t", " " * max(1, min(spaces, 8))), encoding="utf-8")
        return {"file": str(p), "tabs_replaced": cnt}

    @mcp.tool()
    def pc_txt3_remove_utf8_bom(file_path: str) -> dict[str, Any]:
        """Go bo UTF-8 BOM (EF BB BF) khoi dau file neu co."""
        p = _p(file_path)
        raw = p.read_bytes()
        had = raw.startswith(b"\xef\xbb\xbf")
        if had:
            p.write_bytes(raw[3:])
        return {"file": str(p), "had_bom": had}

    @mcp.tool()
    def pc_txt3_line_length_stats(file_path: str) -> dict[str, Any]:
        """Thong ke do dai dong (min, avg, max, so dong > 120 ky tu)."""
        lines = _p(file_path).read_text(encoding="utf-8", errors="replace").splitlines()
        if not lines:
            return {"lines": 0}
        lens = [len(l) for l in lines]
        return {"lines": len(lines), "min": min(lens), "avg": round(sum(lens) / len(lens), 1), "max": max(lens), "over_120": sum(1 for x in lens if x > 120)}

    @mcp.tool()
    def pc_txt3_count_non_empty_lines(file_path: str) -> dict[str, int]:
        """Dem tong so dong, so dong co noi dung va so dong trong."""
        lines = _p(file_path).read_text(encoding="utf-8", errors="replace").splitlines()
        ne = sum(1 for l in lines if l.strip())
        return {"total": len(lines), "non_empty": ne, "empty": len(lines) - ne}

    @mcp.tool()
    def pc_txt3_multi_file_grep(directory: str, pattern: str, glob_filter: str = "*.py", max_hits: int = 50) -> list[dict[str, Any]]:
        """Tim kiem regex xuyen suot nhieu file trong thu muc (bo qua .git/.venv/node_modules)."""
        root = _p(directory)
        rx = re.compile(pattern)
        hits = []
        for p in root.rglob(glob_filter):
            if not p.is_file() or any(x in p.parts for x in (".git", ".venv", "node_modules", "__pycache__")):
                continue
            for idx, ln in enumerate(p.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                if rx.search(ln):
                    hits.append({"file": str(p.relative_to(root)), "line": idx, "text": ln.strip()[:160]})
                    if len(hits) >= max_hits:
                        return hits
        return hits

    @mcp.tool()
    def pc_txt3_multi_file_replace_preview(directory: str, find_text: str, glob_filter: str = "*.txt") -> list[dict[str, Any]]:
        """Xem truoc so lan xuat hien chuoi can thay the tren nhieu file (khong sua file)."""
        root = _p(directory)
        out = []
        for p in root.rglob(glob_filter):
            if p.is_file() and not any(x in p.parts for x in (".git", ".venv", "node_modules")):
                cnt = p.read_text(encoding="utf-8", errors="replace").count(find_text)
                if cnt > 0:
                    out.append({"file": str(p.relative_to(root)), "occurrences": cnt})
        return out[:50]

    @mcp.tool()
    def pc_txt3_parse_python_tracebacks(log_path: str) -> list[str]:
        """Trich xuat cac khoi Python Traceback loi tu file log."""
        txt = _p(log_path).read_text(encoding="utf-8", errors="replace")
        blocks = re.findall(r"Traceback \(most recent call last\):[\s\S]*?(?:\n\S[^\n]*Error[^\n]*|\n\S[^\n]*Exception[^\n]*)", txt)
        return [b[:800] for b in blocks[:20]]

    @mcp.tool()
    def pc_txt3_log_level_counts(log_path: str) -> dict[str, int]:
        """Dem so luong dong log theo cap do (DEBUG, INFO, WARN/WARNING, ERROR, CRITICAL)."""
        txt = _p(log_path).read_text(encoding="utf-8", errors="replace")
        return {lvl: len(re.findall(rf"\b{lvl}\b", txt, flags=re.I)) for lvl in ("DEBUG", "INFO", "WARN", "WARNING", "ERROR", "CRITICAL")}

    @mcp.tool()
    def pc_txt3_extract_timestamps_from_log(log_path: str, limit: int = 30) -> list[str]:
        """Trich xuat cac moc thoi gian ISO/log (YYYY-MM-DD HH:MM:SS) dau tien trong log."""
        txt = _p(log_path).read_text(encoding="utf-8", errors="replace")
        return re.findall(r"\b\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}\b", txt)[:limit]

    @mcp.tool()
    def pc_txt3_jsonl_filter_field(input_jsonl: str, output_jsonl: str, field: str, equals_value: str) -> dict[str, Any]:
        """Loc cac dong JSONL co truong field bang equals_value ra file moi."""
        kept = 0
        with open(_p(input_jsonl), "r", encoding="utf-8") as fin, open(_p(output_jsonl), "w", encoding="utf-8") as fout:
            for ln in fin:
                s = ln.strip()
                if not s:
                    continue
                try:
                    obj = json.loads(s)
                    if str(obj.get(field, "")) == equals_value:
                        fout.write(json.dumps(obj, ensure_ascii=False) + "\n")
                        kept += 1
                except Exception:
                    pass
        return {"kept": kept, "output": output_jsonl}

    @mcp.tool()
    def pc_txt3_jsonl_to_json_array(input_jsonl: str, output_json: str) -> dict[str, Any]:
        """Chuyen file JSON Lines (.jsonl) sang file mang JSON chuan (.json)."""
        items = []
        with open(_p(input_jsonl), "r", encoding="utf-8") as f:
            for ln in f:
                if ln.strip():
                    items.append(json.loads(ln))
        _p(output_json).write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")
        return {"count": len(items), "output": output_json}

    @mcp.tool()
    def pc_txt3_json_array_to_jsonl(input_json: str, output_jsonl: str) -> dict[str, Any]:
        """Chuyen file mang JSON sang dinh dang JSON Lines (.jsonl)."""
        items = json.loads(_p(input_json).read_text(encoding="utf-8"))
        with open(_p(output_jsonl), "w", encoding="utf-8") as f:
            for it in items:
                f.write(json.dumps(it, ensure_ascii=False) + "\n")
        return {"count": len(items), "output": output_jsonl}

    @mcp.tool()
    def pc_txt3_json_sort_keys_file(file_path: str) -> dict[str, str]:
        """Sap xep lai toan bo key theo bang chu cai va format dep file JSON."""
        p = _p(file_path)
        data = json.loads(p.read_text(encoding="utf-8"))
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        return {"file": str(p), "status": "sorted"}

    @mcp.tool()
    def pc_txt3_csv_select_columns(input_csv: str, output_csv: str, columns: list[str]) -> dict[str, Any]:
        """Trich chon chi cac cot chi dinh tu file CSV ra file moi."""
        rows_out = 0
        with open(_p(input_csv), "r", encoding="utf-8-sig", newline="") as fin, open(_p(output_csv), "w", encoding="utf-8", newline="") as fout:
            r = csv.DictReader(fin)
            w = csv.DictWriter(fout, fieldnames=columns, extrasaction="ignore")
            w.writeheader()
            for row in r:
                w.writerow(row)
                rows_out += 1
        return {"rows": rows_out, "columns": columns, "output": output_csv}

    @mcp.tool()
    def pc_txt3_csv_sort_by_column(input_csv: str, output_csv: str, column: str, descending: bool = False) -> dict[str, Any]:
        """Sap xep file CSV theo mot cot chi dinh (ho tro so va chu)."""
        with open(_p(input_csv), "r", encoding="utf-8-sig", newline="") as f:
            r = csv.DictReader(f)
            cols = r.fieldnames or []
            rows = list(r)
        def key_fn(row: dict):
            v = row.get(column, "")
            try:
                return (0, float(v))
            except Exception:
                return (1, str(v).lower())
        rows.sort(key=key_fn, reverse=descending)
        with open(_p(output_csv), "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=cols)
            w.writeheader()
            w.writerows(rows)
        return {"rows": len(rows), "sorted_by": column, "output": output_csv}

    @mcp.tool()
    def pc_txt3_csv_merge_files(csv_paths: list[str], output_csv: str) -> dict[str, Any]:
        """Gop nhieu file CSV cung cau truc cot thanh 1 file duy nhat."""
        total = 0
        header = None
        with open(_p(output_csv), "w", encoding="utf-8", newline="") as fout:
            writer = None
            for cp in csv_paths:
                with open(_p(cp), "r", encoding="utf-8-sig", newline="") as fin:
                    r = csv.reader(fin)
                    hdr = next(r, None)
                    if header is None and hdr:
                        header = hdr
                        writer = csv.writer(fout)
                        writer.writerow(header)
                    if writer:
                        for row in r:
                            writer.writerow(row)
                            total += 1
        return {"merged_files": len(csv_paths), "total_rows": total, "output": output_csv}

    @mcp.tool()
    def pc_txt3_csv_deduplicate_by_column(input_csv: str, output_csv: str, column: str) -> dict[str, Any]:
        """Loai bo cac dong trung lap trong CSV dua tren gia tri cua 1 cot."""
        seen = set()
        kept, dropped = 0, 0
        with open(_p(input_csv), "r", encoding="utf-8-sig", newline="") as fin, open(_p(output_csv), "w", encoding="utf-8", newline="") as fout:
            r = csv.DictReader(fin)
            w = csv.DictWriter(fout, fieldnames=r.fieldnames or [])
            w.writeheader()
            for row in r:
                k = row.get(column, "")
                if k in seen:
                    dropped += 1
                else:
                    seen.add(k)
                    w.writerow(row)
                    kept += 1
        return {"kept": kept, "dropped": dropped, "output": output_csv}

    @mcp.tool()
    def pc_txt3_csv_sample_rows(input_csv: str, output_csv: str, n: int = 20) -> dict[str, Any]:
        """Lay mau ngau nhien N dong tu file CSV lon ra file moi."""
        with open(_p(input_csv), "r", encoding="utf-8-sig", newline="") as fin:
            r = csv.DictReader(fin)
            cols = r.fieldnames or []
            rows = list(r)
        sample = random.sample(rows, min(len(rows), max(1, n))) if rows else []
        with open(_p(output_csv), "w", encoding="utf-8", newline="") as fout:
            w = csv.DictWriter(fout, fieldnames=cols)
            w.writeheader()
            w.writerows(sample)
        return {"sampled": len(sample), "output": output_csv}

    @mcp.tool()
    def pc_txt3_csv_value_counts(input_csv: str, column: str, top_n: int = 20) -> list[dict[str, Any]]:
        """Thong ke tan suat gia tri cua 1 cot trong file CSV."""
        c: Counter[str] = Counter()
        with open(_p(input_csv), "r", encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f):
                c[str(r.get(column, ""))] += 1
        return [{"value": k, "count": v} for k, v in c.most_common(top_n)]

    @mcp.tool()
    def pc_txt3_split_file_by_lines(input_path: str, lines_per_file: int = 500, output_dir: str = "") -> dict[str, Any]:
        """Chia file van ban/log/CSV lon thanh nhieu file nho moi file N dong."""
        src = _p(input_path)
        odir = _p(output_dir) if output_dir else src.parent
        odir.mkdir(parents=True, exist_ok=True)
        lines = src.read_text(encoding="utf-8", errors="replace").splitlines()
        step = max(1, lines_per_file)
        files = []
        for i in range(0, len(lines), step):
            out = odir / f"{src.stem}_part{(i // step) + 1:03d}{src.suffix}"
            out.write_text("\n".join(lines[i : i + step]) + "\n", encoding="utf-8")
            files.append(str(out))
        return {"parts": len(files), "files": files[:30]}

    @mcp.tool()
    def pc_txt3_concat_text_files(file_paths: list[str], output_path: str, separator: str = "\n") -> dict[str, Any]:
        """Ghep nhieu file van ban thanh 1 file duy nhat kem dau phan cach."""
        parts = [_p(fp).read_text(encoding="utf-8", errors="replace") for fp in file_paths]
        _p(output_path).write_text(separator.join(parts), encoding="utf-8")
        return {"merged": len(parts), "output": output_path}

    @mcp.tool()
    def pc_txt3_fast_duplicate_scan(directory: str = ".", max_groups: int = 20) -> list[list[str]]:
        """Quet file trung lap sieu nhanh (nhom theo size -> partial hash 4KB -> full SHA-256)."""
        root = _p(directory)
        by_size: dict[int, list[Path]] = {}
        for p in root.rglob("*"):
            if p.is_file() and not any(x in p.parts for x in (".git", ".venv", "node_modules")):
                try:
                    sz = p.stat().st_size
                    if sz > 0:
                        by_size.setdefault(sz, []).append(p)
                except Exception:
                    pass
        by_hash: dict[str, list[str]] = {}
        for paths in by_size.values():
            if len(paths) < 2:
                continue
            for p in paths:
                try:
                    h = hashlib.sha256(p.read_bytes()).hexdigest()
                    by_hash.setdefault(h, []).append(str(p))
                except Exception:
                    pass
        return [g for g in by_hash.values() if len(g) > 1][:max_groups]

    @mcp.tool()
    def pc_txt3_directory_snapshot_json(directory: str, output_json: str) -> dict[str, Any]:
        """Luu anh chup (snapshot) danh sach file + size + mtime cua thu muc ra JSON."""
        root = _p(directory)
        snap = {}
        for p in root.rglob("*"):
            if p.is_file() and not any(x in p.parts for x in (".git", ".venv", "node_modules")):
                st = p.stat()
                snap[str(p.relative_to(root))] = {"size": st.st_size, "mtime": int(st.st_mtime)}
                if len(snap) >= 2000:
                    break
        _p(output_json).write_text(json.dumps(snap, indent=2), encoding="utf-8")
        return {"files_recorded": len(snap), "output": output_json}

    @mcp.tool()
    def pc_txt3_compare_directory_snapshots(snap_a_json: str, snap_b_json: str) -> dict[str, Any]:
        """So sanh 2 file snapshot thu muc (added, removed, modified)."""
        a = json.loads(_p(snap_a_json).read_text(encoding="utf-8"))
        b = json.loads(_p(snap_b_json).read_text(encoding="utf-8"))
        added = sorted(set(b) - set(a))
        removed = sorted(set(a) - set(b))
        modified = sorted(k for k in set(a) & set(b) if a[k] != b[k])
        return {"added": added[:40], "removed": removed[:40], "modified": modified[:40]}

    @mcp.tool()
    def pc_txt3_find_files_by_regex_name(directory: str = ".", name_regex: str = ".*", limit: int = 40) -> list[str]:
        """Tim file co ten khop voi bieu thuc chinh quy (regex)."""
        root = _p(directory)
        rx = re.compile(name_regex)
        out = []
        for p in root.rglob("*"):
            if p.is_file() and rx.search(p.name):
                out.append(str(p))
                if len(out) >= limit:
                    break
        return out

    @mcp.tool()
    def pc_txt3_find_files_without_extension(directory: str = ".", limit: int = 40) -> list[str]:
        """Tim cac file khong co phan mo rong (VD: Dockerfile, Makefile, LICENSE)."""
        root = _p(directory)
        out = []
        for p in root.rglob("*"):
            if p.is_file() and not p.suffix and not any(x in p.parts for x in (".git", ".venv", "node_modules")):
                out.append(str(p))
                if len(out) >= limit:
                    break
        return out

    @mcp.tool()
    def pc_txt3_count_chars_in_file(file_path: str) -> dict[str, int]:
        """Dem tong ky tu, chu cai, chu so va khoang trang trong file."""
        txt = _p(file_path).read_text(encoding="utf-8", errors="replace")
        return {"total": len(txt), "alpha": sum(c.isalpha() for c in txt), "digits": sum(c.isdigit() for c in txt), "spaces": sum(c.isspace() for c in txt)}

    @mcp.tool()
    def pc_txt3_extract_markdown_tables(md_path: str) -> list[str]:
        """Trich xuat cac bang Markdown (cac nhom dong chua dau '|') tu file .md."""
        lines = _p(md_path).read_text(encoding="utf-8", errors="replace").splitlines()
        tables, cur = [], []
        for ln in lines:
            if "|" in ln and ln.strip().startswith("|"):
                cur.append(ln)
            elif cur:
                if len(cur) >= 2:
                    tables.append("\n".join(cur))
                cur = []
        if len(cur) >= 2:
            tables.append("\n".join(cur))
        return tables[:10]

    @mcp.tool()
    def pc_txt3_extract_hashtags_and_mentions(file_path: str) -> dict[str, list[str]]:
        """Trich xuat cac #hashtag va @mention trong file van ban."""
        txt = _p(file_path).read_text(encoding="utf-8", errors="replace")
        return {"hashtags": sorted(set(re.findall(r"#[A-Za-z0-9_]+", txt)))[:50], "mentions": sorted(set(re.findall(r"@[A-Za-z0-9_]+", txt)))[:50]}

    @mcp.tool()
    def pc_txt3_mask_emails_in_file(input_path: str, output_path: str) -> dict[str, Any]:
        """An (redact) toan bo dia chi email trong file van ban thanh [EMAIL_REDACTED]."""
        txt = _p(input_path).read_text(encoding="utf-8", errors="replace")
        new_txt, cnt = re.subn(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", "[EMAIL_REDACTED]", txt)
        _p(output_path).write_text(new_txt, encoding="utf-8")
        return {"masked_count": cnt, "output": output_path}

    @mcp.tool()
    def pc_txt3_mask_phones_in_file(input_path: str, output_path: str) -> dict[str, Any]:
        """An so dien thoai (9-12 chu so) trong file van ban thanh [PHONE_REDACTED]."""
        txt = _p(input_path).read_text(encoding="utf-8", errors="replace")
        new_txt, cnt = re.subn(r"\b(?:\+84|0)\d{8,10}\b", "[PHONE_REDACTED]", txt)
        _p(output_path).write_text(new_txt, encoding="utf-8")
        return {"masked_count": cnt, "output": output_path}

    @mcp.tool()
    def pc_txt3_normalize_spaces_file(input_path: str, output_path: str) -> dict[str, Any]:
        """Thu gon nhieu khoang trang lien tiep thanh 1 khoang trang tren moi dong."""
        lines = _p(input_path).read_text(encoding="utf-8", errors="replace").splitlines()
        out = [re.sub(r"[ \t]+", " ", l).strip() for l in lines]
        _p(output_path).write_text("\n".join(out) + "\n", encoding="utf-8")
        return {"lines": len(out), "output": output_path}

    @mcp.tool()
    def pc_txt3_prefix_suffix_lines(input_path: str, output_path: str, prefix: str = "", suffix: str = "") -> dict[str, Any]:
        """Them chuoi tien to (prefix) va hau to (suffix) vao moi dong trong file."""
        lines = _p(input_path).read_text(encoding="utf-8", errors="replace").splitlines()
        out = [f"{prefix}{l}{suffix}" for l in lines]
        _p(output_path).write_text("\n".join(out) + "\n", encoding="utf-8")
        return {"lines": len(out), "output": output_path}

    @mcp.tool()
    def pc_txt3_extract_column_text(file_path: str, delimiter: str = ",", col_index: int = 0, limit: int = 50) -> list[str]:
        """Trich nhanh 1 cot theo chi so (0-indexed) tu file phan tach bang delimiter."""
        out = []
        with open(_p(file_path), "r", encoding="utf-8", errors="replace") as f:
            for ln in f:
                parts = ln.rstrip("\n").split(delimiter)
                if 0 <= col_index < len(parts):
                    out.append(parts[col_index].strip())
                if len(out) >= limit:
                    break
        return out

    @mcp.tool()
    def pc_txt3_compare_line_sets(file_a: str, file_b: str) -> dict[str, Any]:
        """So sanh tap hop dong giua 2 file (giao nhau, chi co o A, chi co o B)."""
        sa = set(_p(file_a).read_text(encoding="utf-8", errors="replace").splitlines())
        sb = set(_p(file_b).read_text(encoding="utf-8", errors="replace").splitlines())
        return {"common_count": len(sa & sb), "only_a_count": len(sa - sb), "only_b_count": len(sb - sa), "only_a_sample": sorted(sa - sb)[:20], "only_b_sample": sorted(sb - sa)[:20]}

    @mcp.tool()
    def pc_txt3_find_non_ascii_lines(file_path: str, limit: int = 30) -> list[dict[str, Any]]:
        """Tim cac dong chua ky tu ngoai bang ma ASCII trong file code/config."""
        out = []
        for idx, ln in enumerate(_p(file_path).read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            if any(ord(c) > 127 for c in ln):
                out.append({"line": idx, "text": ln[:140]})
                if len(out) >= limit:
                    break
        return out

    @mcp.tool()
    def pc_txt3_parse_toml_file(file_path: str) -> Any:
        """Doc va chuyen doi file cau hinh TOML (VD: pyproject.toml) sang JSON."""
        import tomllib
        with open(_p(file_path), "rb") as f:
            return tomllib.load(f)

    @mcp.tool()
    def pc_txt3_file_hex_head(file_path: str, num_bytes: int = 64) -> str:
        """Xem N byte dau tien cua file duoi dang ma Hex (kiem tra file binary)."""
        with open(_p(file_path), "rb") as f:
            return f.read(max(1, min(num_bytes, 256))).hex(" ")

    @mcp.tool()
    def pc_txt3_is_binary_file(file_path: str) -> dict[str, Any]:
        """Kiem tra nhanh file la van ban (text) hay nhi phan (binary)."""
        with open(_p(file_path), "rb") as f:
            chunk = f.read(2048)
        is_bin = b"\x00" in chunk
        return {"file": file_path, "is_binary": is_bin, "checked_bytes": len(chunk)}

    @mcp.tool()
    def pc_txt3_create_file_from_lines(output_path: str, lines: list[str]) -> dict[str, Any]:
        """Tao file van ban tu mot mang cac chuoi (moi phan tu 1 dong)."""
        p = _p(output_path)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text("\n".join(lines) + "\n", encoding="utf-8")
        return {"output": str(p), "lines": len(lines)}

    @mcp.tool()
    def pc_txt3_append_timestamped_log(log_path: str, level: str, message: str) -> dict[str, str]:
        """Ghi noi 1 dong log co timestamp chuan [LEVEL] vao file."""
        from datetime import datetime
        p = _p(log_path)
        p.parent.mkdir(parents=True, exist_ok=True)
        line = f"{datetime.now().strftime('%Y-%m-%d %H:%M:%S')} [{level.upper()}] {message}\n"
        with open(p, "a", encoding="utf-8") as f:
            f.write(line)
        return {"log_path": str(p), "written": line.strip()}

    @mcp.tool()
    def pc_txt3_count_files_depth_histogram(directory: str = ".") -> dict[str, int]:
        """Thong ke so luong file theo tung tang do sau thu muc (depth 0, 1, 2...)."""
        root = _p(directory)
        base = len(root.parts)
        hist: dict[str, int] = {}
        for cur, _, fns in os.walk(root):
            if any(x in Path(cur).parts for x in (".git", ".venv", "node_modules")):
                continue
            d = str(len(Path(cur).parts) - base)
            hist[d] = hist.get(d, 0) + len(fns)
        return hist

    @mcp.tool()
    def pc_txt3_extract_quoted_strings(file_path: str, limit: int = 50) -> list[str]:
        """Trich xuat cac chuoi nam trong dau ngoac kep \"...\" tu file."""
        txt = _p(file_path).read_text(encoding="utf-8", errors="replace")
        return re.findall(r'"([^"\n]{1,120})"', txt)[:limit]

    @mcp.tool()
    def pc_txt3_text_file_checksums(file_path: str) -> dict[str, str]:
        """Tinh nhanh MD5, SHA1 va SHA256 cua mot file bat ky."""
        raw = _p(file_path).read_bytes()
        return {"md5": hashlib.md5(raw).hexdigest(), "sha1": hashlib.sha1(raw).hexdigest(), "sha256": hashlib.sha256(raw).hexdigest()}
