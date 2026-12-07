import configparser
import csv
import difflib
import fnmatch
import gzip
import hashlib
import io
import json
import mimetypes
import os
import re
import shutil
import stat
import tarfile
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def _safe_path(p: str) -> Path:
    return Path(p).expanduser().resolve()


def register_pro_file_ops_tools(mcp):
    @mcp.tool()
    def pc_fs2_walk_summary(directory: str = ".", max_depth: int = 3) -> dict[str, Any]:
        """Tom tat so file, thu muc va tong dung luong theo do sau toi da."""
        root = _safe_path(directory)
        files, dirs, total_bytes = 0, 0, 0
        base_depth = len(root.parts)
        for cur, dnames, fnames in os.walk(root):
            depth = len(Path(cur).parts) - base_depth
            if depth >= max_depth:
                dnames[:] = []
            dirs += len(dnames)
            files += len(fnames)
            for f in fnames:
                try:
                    total_bytes += os.path.getsize(os.path.join(cur, f))
                except Exception:
                    pass
        return {"directory": str(root), "files": files, "dirs": dirs, "total_mb": round(total_bytes / (1024 * 1024), 2)}

    @mcp.tool()
    def pc_fs2_largest_subdirs(directory: str = ".", top_n: int = 10) -> list[dict[str, Any]]:
        """Tim top thu muc con cap 1 chiem nhieu dung luong nhat."""
        root = _safe_path(directory)
        rows = []
        for entry in root.iterdir():
            if entry.is_dir():
                size = 0
                for cur, _, fnames in os.walk(entry):
                    for f in fnames:
                        try:
                            size += os.path.getsize(os.path.join(cur, f))
                        except Exception:
                            pass
                rows.append({"name": entry.name, "size_mb": round(size / (1024 * 1024), 2)})
        rows.sort(key=lambda x: x["size_mb"], reverse=True)
        return rows[: max(1, min(top_n, 50))]

    @mcp.tool()
    def pc_fs2_extension_size_breakdown(directory: str = ".", top_n: int = 15) -> list[dict[str, Any]]:
        """Thong ke so luong va dung luong theo tung phan mo rong file (.py, .log, .jpg...)."""
        root = _safe_path(directory)
        counts: Counter[str] = Counter()
        sizes: Counter[str] = Counter()
        for cur, _, fnames in os.walk(root):
            for f in fnames:
                ext = Path(f).suffix.lower() or "(no_ext)"
                counts[ext] += 1
                try:
                    sizes[ext] += os.path.getsize(os.path.join(cur, f))
                except Exception:
                    pass
        rows = [{"ext": k, "count": counts[k], "size_mb": round(sizes[k] / (1024 * 1024), 3)} for k in counts]
        rows.sort(key=lambda x: x["size_mb"], reverse=True)
        return rows[: max(1, min(top_n, 50))]

    @mcp.tool()
    def pc_fs2_find_by_size_range(directory: str = ".", min_kb: float = 0.0, max_kb: float = 1024.0, limit: int = 30) -> list[dict[str, Any]]:
        """Tim file co dung luong nam trong khoang [min_kb, max_kb]."""
        root = _safe_path(directory)
        out = []
        for cur, _, fnames in os.walk(root):
            for f in fnames:
                fp = os.path.join(cur, f)
                try:
                    sz = os.path.getsize(fp) / 1024.0
                    if min_kb <= sz <= max_kb:
                        out.append({"path": fp, "size_kb": round(sz, 2)})
                        if len(out) >= max(1, min(limit, 100)):
                            return out
                except Exception:
                    pass
        return out

    @mcp.tool()
    def pc_fs2_find_older_than_days(directory: str = ".", days: int = 30, limit: int = 30) -> list[dict[str, Any]]:
        """Tim file khong duoc chinh sua trong hon N ngay."""
        root = _safe_path(directory)
        cutoff = datetime.now(timezone.utc).timestamp() - days * 86400
        out = []
        for cur, _, fnames in os.walk(root):
            for f in fnames:
                fp = os.path.join(cur, f)
                try:
                    mt = os.path.getmtime(fp)
                    if mt < cutoff:
                        out.append({"path": fp, "mtime_utc": datetime.fromtimestamp(mt, tz=timezone.utc).isoformat()})
                        if len(out) >= max(1, min(limit, 100)):
                            return out
                except Exception:
                    pass
        return out

    @mcp.tool()
    def pc_fs2_find_hidden_files(directory: str = ".", limit: int = 40) -> list[str]:
        """Tim file/thu muc an (bat dau bang dau cham hoac co thuoc tinh Hidden tren Windows)."""
        root = _safe_path(directory)
        out = []
        for entry in root.rglob("*"):
            try:
                is_dot = entry.name.startswith(".")
                st = entry.stat()
                is_win_hidden = bool(getattr(st, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_HIDDEN", 2))
                if is_dot or is_win_hidden:
                    out.append(str(entry))
                    if len(out) >= max(1, min(limit, 100)):
                        break
            except Exception:
                pass
        return out

    @mcp.tool()
    def pc_fs2_find_symlinks(directory: str = ".", limit: int = 40) -> list[dict[str, str]]:
        """Tim tat ca symbolic links / junctions trong thu muc."""
        root = _safe_path(directory)
        out = []
        for cur, dnames, fnames in os.walk(root):
            for name in dnames + fnames:
                fp = os.path.join(cur, name)
                if os.path.islink(fp):
                    out.append({"link": fp, "target": os.readlink(fp)})
                    if len(out) >= max(1, min(limit, 100)):
                        return out
        return out

    @mcp.tool()
    def pc_fs2_detect_mime_type(file_path: str) -> dict[str, Any]:
        """Doan MIME type va encoding cua file theo phan mo rong va header."""
        p = _safe_path(file_path)
        mime, enc = mimetypes.guess_type(str(p))
        head = b""
        if p.is_file():
            with open(p, "rb") as f:
                head = f.read(16)
        return {"path": str(p), "mime": mime or "application/octet-stream", "encoding": enc, "magic_hex": head.hex()}

    @mcp.tool()
    def pc_fs2_file_permissions_detail(file_path: str) -> dict[str, Any]:
        """Xem thong tin quyen truy cap, che do octal va timestamps cua file."""
        p = _safe_path(file_path)
        st = p.stat()
        return {
            "path": str(p),
            "mode_octal": oct(st.st_mode),
            "readable": os.access(p, os.R_OK),
            "writable": os.access(p, os.W_OK),
            "executable": os.access(p, os.X_OK),
            "size_bytes": st.st_size,
            "mtime_utc": datetime.fromtimestamp(st.st_mtime, tz=timezone.utc).isoformat(),
        }

    @mcp.tool()
    def pc_fs2_create_checksum_manifest(directory: str = ".", pattern: str = "*", output_json: str = "") -> dict[str, Any]:
        """Tao bang ma bam SHA-256 (manifest) cho cac file khop pattern trong thu muc."""
        root = _safe_path(directory)
        manifest: dict[str, str] = {}
        for p in sorted(root.rglob(pattern)):
            if p.is_file():
                h = hashlib.sha256()
                with open(p, "rb") as f:
                    for chunk in iter(lambda: f.read(65536), b""):
                        h.update(chunk)
                manifest[str(p.relative_to(root))] = h.hexdigest()
                if len(manifest) >= 200:
                    break
        if output_json:
            Path(output_json).write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        return {"count": len(manifest), "saved_to": output_json or None, "sample": dict(list(manifest.items())[:10])}

    @mcp.tool()
    def pc_fs2_verify_checksum_manifest(directory: str, manifest_json_path: str) -> dict[str, Any]:
        """Kiem tra tinh toan ven thu muc dua tren file manifest SHA-256."""
        root = _safe_path(directory)
        manifest = json.loads(_safe_path(manifest_json_path).read_text(encoding="utf-8"))
        ok, changed, missing = 0, [], []
        for rel, expected in manifest.items():
            fp = root / rel
            if not fp.is_file():
                missing.append(rel)
                continue
            h = hashlib.sha256(fp.read_bytes()).hexdigest()
            if h == expected:
                ok += 1
            else:
                changed.append(rel)
        return {"ok": ok, "changed": changed, "missing": missing}

    @mcp.tool()
    def pc_fs2_compare_two_files_hash(file_a: str, file_b: str) -> dict[str, Any]:
        """So sanh 2 file xem noi dung co giong nhau tuyet doi khong (SHA-256)."""
        pa, pb = _safe_path(file_a), _safe_path(file_b)
        ha = hashlib.sha256(pa.read_bytes()).hexdigest()
        hb = hashlib.sha256(pb.read_bytes()).hexdigest()
        return {"identical": ha == hb, "sha256_a": ha, "sha256_b": hb, "size_a": pa.stat().st_size, "size_b": pb.stat().st_size}

    @mcp.tool()
    def pc_fs2_gzip_compress_file(source_path: str, target_gz_path: str = "") -> dict[str, Any]:
        """Nen mot file sang dinh dang .gz (gzip)."""
        src = _safe_path(source_path)
        dst = _safe_path(target_gz_path) if target_gz_path else Path(str(src) + ".gz")
        with open(src, "rb") as f_in, gzip.open(dst, "wb") as f_out:
            shutil.copyfileobj(f_in, f_out)
        return {"source": str(src), "target": str(dst), "original_bytes": src.stat().st_size, "compressed_bytes": dst.stat().st_size}

    @mcp.tool()
    def pc_fs2_gzip_decompress_file(gz_path: str, output_path: str) -> dict[str, Any]:
        """Giai nen file .gz ra file goc."""
        src, dst = _safe_path(gz_path), _safe_path(output_path)
        with gzip.open(src, "rb") as f_in, open(dst, "wb") as f_out:
            shutil.copyfileobj(f_in, f_out)
        return {"source": str(src), "output": str(dst), "size_bytes": dst.stat().st_size}

    @mcp.tool()
    def pc_fs2_zip_inspect_details(zip_path: str, limit: int = 50) -> dict[str, Any]:
        """Xem chi tiet cac file ben trong file .zip (kich thuoc goc, kich thuoc nen, ty le)."""
        zp = _safe_path(zip_path)
        items = []
        with zipfile.ZipFile(zp, "r") as zf:
            for info in zf.infolist()[: max(1, min(limit, 200))]:
                items.append({"filename": info.filename, "file_size": info.file_size, "compress_size": info.compress_size})
            return {"zip_path": str(zp), "total_entries": len(zf.infolist()), "entries": items}

    @mcp.tool()
    def pc_fs2_zip_read_text_member(zip_path: str, member_name: str, max_chars: int = 8000) -> str:
        """Doc truc tiep noi dung 1 file van ban nam trong file .zip ma khong can giai nen."""
        with zipfile.ZipFile(_safe_path(zip_path), "r") as zf:
            return zf.read(member_name).decode("utf-8", errors="replace")[:max_chars]

    @mcp.tool()
    def pc_fs2_tar_list_contents(tar_path: str, limit: int = 50) -> list[dict[str, Any]]:
        """Liet ke noi dung ben trong file .tar / .tar.gz."""
        out = []
        with tarfile.open(_safe_path(tar_path), "r:*") as tf:
            for m in tf.getmembers()[: max(1, min(limit, 200))]:
                out.append({"name": m.name, "size": m.size, "is_file": m.isfile()})
        return out

    @mcp.tool()
    def pc_fs2_read_line_range(file_path: str, start_line: int = 1, end_line: int = 50) -> str:
        """Doc chinh xac khoang dong [start_line, end_line] cua file van ban."""
        lines = _safe_path(file_path).read_text(encoding="utf-8", errors="replace").splitlines()
        s = max(1, start_line) - 1
        e = min(len(lines), end_line)
        return "\n".join(f"{i+1}: {lines[i]}" for i in range(s, e))

    @mcp.tool()
    def pc_fs2_count_regex_matches(file_path: str, pattern: str) -> dict[str, Any]:
        """Dem so lan xuat hien cua regex trong 1 file van ban."""
        txt = _safe_path(file_path).read_text(encoding="utf-8", errors="replace")
        matches = re.findall(pattern, txt)
        return {"file": file_path, "pattern": pattern, "match_count": len(matches), "sample": matches[:10]}

    @mcp.tool()
    def pc_fs2_grep_lines_in_file(file_path: str, pattern: str, max_matches: int = 40) -> list[dict[str, Any]]:
        """Loc cac dong khop regex trong 1 file kem so dong."""
        rx = re.compile(pattern)
        out = []
        with open(_safe_path(file_path), "r", encoding="utf-8", errors="replace") as f:
            for idx, line in enumerate(f, 1):
                if rx.search(line):
                    out.append({"line": idx, "text": line.rstrip("\n")[:300]})
                    if len(out) >= max(1, min(max_matches, 200)):
                        break
        return out

    @mcp.tool()
    def pc_fs2_deduplicate_lines(input_path: str, output_path: str, preserve_order: bool = True) -> dict[str, Any]:
        """Loai bo cac dong trung lap trong file van ban."""
        lines = _safe_path(input_path).read_text(encoding="utf-8", errors="replace").splitlines()
        if preserve_order:
            seen = set()
            uniq = [x for x in lines if not (x in seen or seen.add(x))]
        else:
            uniq = sorted(set(lines))
        _safe_path(output_path).write_text("\n".join(uniq) + ("\n" if uniq else ""), encoding="utf-8")
        return {"original_lines": len(lines), "unique_lines": len(uniq), "removed": len(lines) - len(uniq)}

    @mcp.tool()
    def pc_fs2_remove_blank_lines(input_path: str, output_path: str) -> dict[str, Any]:
        """Xoa tat ca cac dong trong trong file van ban."""
        lines = _safe_path(input_path).read_text(encoding="utf-8", errors="replace").splitlines()
        kept = [x for x in lines if x.strip()]
        _safe_path(output_path).write_text("\n".join(kept) + "\n", encoding="utf-8")
        return {"original": len(lines), "kept": len(kept), "removed": len(lines) - len(kept)}

    @mcp.tool()
    def pc_fs2_add_line_numbers(input_path: str, output_path: str) -> dict[str, Any]:
        """Danh so thu tu dong cho file van ban va xuat ra file moi."""
        lines = _safe_path(input_path).read_text(encoding="utf-8", errors="replace").splitlines()
        numbered = [f"{i:4d} | {ln}" for i, ln in enumerate(lines, 1)]
        _safe_path(output_path).write_text("\n".join(numbered) + "\n", encoding="utf-8")
        return {"lines": len(lines), "output": output_path}

    @mcp.tool()
    def pc_fs2_convert_line_endings(file_path: str, style: str = "lf") -> dict[str, Any]:
        """Chuyen doi ky tu xuong dong cua file sang LF ('lf') hoac CRLF ('crlf')."""
        p = _safe_path(file_path)
        raw = p.read_bytes().replace(b"\r\n", b"\n").replace(b"\r", b"\n")
        if style.lower() == "crlf":
            raw = raw.replace(b"\n", b"\r\n")
        p.write_bytes(raw)
        return {"file": str(p), "style": style.lower(), "size_bytes": len(raw)}

    @mcp.tool()
    def pc_fs2_detect_file_encoding_bom(file_path: str) -> dict[str, Any]:
        """Kiem tra BOM (UTF-8-SIG, UTF-16LE/BE) va thong tin line endings cua file."""
        raw = _safe_path(file_path).read_bytes()
        bom = "none"
        if raw.startswith(b"\xef\xbb\xbf"):
            bom = "utf-8-sig"
        elif raw.startswith(b"\xff\xfe"):
            bom = "utf-16-le"
        elif raw.startswith(b"\xfe\xff"):
            bom = "utf-16-be"
        return {"bom": bom, "crlf_count": raw.count(b"\r\n"), "lf_only_count": raw.count(b"\n") - raw.count(b"\r\n"), "size_bytes": len(raw)}

    @mcp.tool()
    def pc_fs2_diff_text_files(file_a: str, file_b: str, max_lines: int = 80) -> str:
        """So sanh unified diff giua 2 file van ban."""
        a = _safe_path(file_a).read_text(encoding="utf-8", errors="replace").splitlines()
        b = _safe_path(file_b).read_text(encoding="utf-8", errors="replace").splitlines()
        diff = list(difflib.unified_diff(a, b, fromfile=file_a, tofile=file_b, lineterm=""))
        return "\n".join(diff[:max_lines]) if diff else "No differences."

    @mcp.tool()
    def pc_fs2_word_frequency_file(file_path: str, top_n: int = 20) -> list[dict[str, Any]]:
        """Thong ke tan suat xuat hien cua cac tu trong file van ban."""
        txt = _safe_path(file_path).read_text(encoding="utf-8", errors="replace").lower()
        words = re.findall(r"[a-zA-Z0-9_]+", txt)
        return [{"word": w, "count": c} for w, c in Counter(words).most_common(max(1, min(top_n, 100)))]

    @mcp.tool()
    def pc_fs2_parse_ini_file(file_path: str) -> dict[str, dict[str, str]]:
        """Doc va chuyen doi file cau hinh .ini/.cfg sang JSON."""
        cp = configparser.ConfigParser()
        cp.read(_safe_path(file_path), encoding="utf-8")
        return {sec: dict(cp.items(sec)) for sec in cp.sections()}

    @mcp.tool()
    def pc_fs2_parse_xml_summary(file_path: str) -> dict[str, Any]:
        """Phan tich cau truc file XML (root tag, child tags, attributes)."""
        tree = ET.parse(_safe_path(file_path))
        root = tree.getroot()
        child_tags = Counter(c.tag for c in root)
        return {"root_tag": root.tag, "root_attrib": root.attrib, "child_count": len(list(root)), "child_tag_counts": dict(child_tags)}

    @mcp.tool()
    def pc_fs2_json_keys_inventory(file_path: str) -> dict[str, Any]:
        """Kiem ke cac key, kieu du lieu va do sau cua file JSON."""
        data = json.loads(_safe_path(file_path).read_text(encoding="utf-8"))
        if isinstance(data, dict):
            return {"type": "object", "key_count": len(data), "keys": {k: type(v).__name__ for k, v in list(data.items())[:50]}}
        if isinstance(data, list):
            sample_keys = list(data[0].keys()) if data and isinstance(data[0], dict) else []
            return {"type": "array", "length": len(data), "first_item_keys": sample_keys}
        return {"type": type(data).__name__}

    @mcp.tool()
    def pc_fs2_jsonl_inspect(file_path: str, preview_rows: int = 5) -> dict[str, Any]:
        """Kiem tra file JSON Lines (.jsonl/.ndjson): dem so dong hop le va xem mau."""
        valid, invalid, sample = 0, 0, []
        with open(_safe_path(file_path), "r", encoding="utf-8", errors="replace") as f:
            for ln in f:
                s = ln.strip()
                if not s:
                    continue
                try:
                    obj = json.loads(s)
                    valid += 1
                    if len(sample) < preview_rows:
                        sample.append(obj)
                except Exception:
                    invalid += 1
        return {"valid_lines": valid, "invalid_lines": invalid, "sample": sample}

    @mcp.tool()
    def pc_fs2_csv_column_stats(file_path: str) -> dict[str, Any]:
        """Thong ke so dong, ten cot va so o rong cua file CSV."""
        with open(_safe_path(file_path), "r", encoding="utf-8-sig", errors="replace", newline="") as f:
            reader = csv.DictReader(f)
            cols = reader.fieldnames or []
            empty_counts = {c: 0 for c in cols}
            rows = 0
            for r in reader:
                rows += 1
                for c in cols:
                    if not (r.get(c) or "").strip():
                        empty_counts[c] += 1
        return {"rows": rows, "columns": cols, "empty_counts": empty_counts}

    @mcp.tool()
    def pc_fs2_csv_filter_to_file(input_csv: str, output_csv: str, column: str, contains_text: str) -> dict[str, Any]:
        """Loc cac dong trong CSV co cot chua chuoi chi dinh va luu ra file moi."""
        matched = 0
        with open(_safe_path(input_csv), "r", encoding="utf-8-sig", newline="") as fin:
            reader = csv.DictReader(fin)
            cols = reader.fieldnames or []
            with open(_safe_path(output_csv), "w", encoding="utf-8", newline="") as fout:
                writer = csv.DictWriter(fout, fieldnames=cols)
                writer.writeheader()
                for r in reader:
                    if contains_text.lower() in str(r.get(column, "")).lower():
                        writer.writerow(r)
                        matched += 1
        return {"matched_rows": matched, "output_csv": output_csv}

    @mcp.tool()
    def pc_fs2_csv_to_markdown_table(file_path: str, max_rows: int = 20) -> str:
        """Chuyen N dong dau cua file CSV sang bang Markdown."""
        with open(_safe_path(file_path), "r", encoding="utf-8-sig", newline="") as f:
            rows = list(csv.reader(f))[: max_rows + 1]
        if not rows:
            return ""
        header = rows[0]
        lines = ["| " + " | ".join(header) + " |", "| " + " | ".join(["---"] * len(header)) + " |"]
        for r in rows[1:]:
            lines.append("| " + " | ".join(r[: len(header)]) + " |")
        return "\n".join(lines)

    @mcp.tool()
    def pc_fs2_tsv_to_csv(tsv_path: str, csv_path: str) -> dict[str, Any]:
        """Chuyen doi file TSV (tab-separated) sang CSV."""
        count = 0
        with open(_safe_path(tsv_path), "r", encoding="utf-8", newline="") as fin, open(_safe_path(csv_path), "w", encoding="utf-8", newline="") as fout:
            r = csv.reader(fin, delimiter="\t")
            w = csv.writer(fout)
            for row in r:
                w.writerow(row)
                count += 1
        return {"rows_converted": count, "csv_path": csv_path}

    @mcp.tool()
    def pc_fs2_tree_text_view(directory: str = ".", max_depth: int = 3, max_lines: int = 120) -> str:
        """Xuat cay thu muc dang van ban truc quan."""
        root = _safe_path(directory)
        lines = [root.name + "/"]
        def walk(p: Path, prefix: str, depth: int):
            if depth > max_depth or len(lines) >= max_lines:
                return
            try:
                entries = sorted(p.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower()))
            except Exception:
                return
            for i, e in enumerate(entries):
                if len(lines) >= max_lines:
                    break
                branch = "`-- " if i == len(entries) - 1 else "|-- "
                lines.append(f"{prefix}{branch}{e.name}{'/' if e.is_dir() else ''}")
                if e.is_dir():
                    walk(e, prefix + ("    " if i == len(entries) - 1 else "|   "), depth + 1)
        walk(root, "", 1)
        return "\n".join(lines)

    @mcp.tool()
    def pc_fs2_batch_organize_preview(directory: str = ".") -> dict[str, list[str]]:
        """Xem truoc ke hoach gom file cap 1 theo nhom (Images, Docs, Code, Archives, Other)."""
        root = _safe_path(directory)
        groups: dict[str, list[str]] = {"Images": [], "Docs": [], "Code": [], "Archives": [], "Other": []}
        ext_map = {
            "Images": {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"},
            "Docs": {".pdf", ".docx", ".doc", ".xlsx", ".xls", ".pptx", ".txt", ".md", ".csv"},
            "Code": {".py", ".js", ".ts", ".tsx", ".html", ".css", ".json", ".yaml", ".yml", ".sql"},
            "Archives": {".zip", ".tar", ".gz", ".7z", ".rar"},
        }
        for e in root.iterdir():
            if e.is_file():
                ext = e.suffix.lower()
                placed = False
                for g, exts in ext_map.items():
                    if ext in exts:
                        groups[g].append(e.name)
                        placed = True
                        break
                if not placed:
                    groups["Other"].append(e.name)
        return groups

    @mcp.tool()
    def pc_fs2_sync_dir_preview(src_dir: str, dst_dir: str) -> dict[str, Any]:
        """Xem truoc sai khac de dong bo 2 thu muc (chi xem truoc, khong ghi de)."""
        src, dst = _safe_path(src_dir), _safe_path(dst_dir)
        src_files = {str(p.relative_to(src)): p.stat().st_size for p in src.rglob("*") if p.is_file()}
        dst_files = {str(p.relative_to(dst)): p.stat().st_size for p in dst.rglob("*") if p.is_file()} if dst.exists() else {}
        to_copy = [k for k in src_files if k not in dst_files]
        to_update = [k for k in src_files if k in dst_files and src_files[k] != dst_files[k]]
        only_in_dst = [k for k in dst_files if k not in src_files]
        return {"to_copy": to_copy[:50], "to_update": to_update[:50], "only_in_dst": only_in_dst[:50]}

    @mcp.tool()
    def pc_fs2_copy_filtered_files(src_dir: str, dst_dir: str, glob_pattern: str = "*.txt") -> dict[str, Any]:
        """Sao chep cac file khop glob_pattern tu thu muc nguon sang thu muc dich."""
        src, dst = _safe_path(src_dir), _safe_path(dst_dir)
        dst.mkdir(parents=True, exist_ok=True)
        copied = 0
        for p in src.rglob("*"):
            if p.is_file() and fnmatch.fnmatch(p.name, glob_pattern):
                rel = p.relative_to(src)
                target = dst / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(p, target)
                copied += 1
        return {"copied_files": copied, "dst_dir": str(dst)}

    @mcp.tool()
    def pc_fs2_touch_file(file_path: str) -> dict[str, str]:
        """Tao file rong neu chua ton tai hoac cap nhat thoi gian sua doi (touch)."""
        p = _safe_path(file_path)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.touch()
        return {"path": str(p), "status": "touched"}

    @mcp.tool()
    def pc_fs2_backup_file_timestamped(file_path: str) -> dict[str, str]:
        """Tao ban sao luu co gan nhan thoi gian cho mot file."""
        src = _safe_path(file_path)
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        dst = src.with_name(f"{src.stem}.bak_{ts}{src.suffix}")
        shutil.copy2(src, dst)
        return {"source": str(src), "backup": str(dst)}

    @mcp.tool()
    def pc_fs2_split_binary_chunks(file_path: str, chunk_size_mb: float = 5.0, output_dir: str = "") -> dict[str, Any]:
        """Chia mot file lon thanh nhieu manh nho (.part001, .part002...)."""
        src = _safe_path(file_path)
        out_dir = _safe_path(output_dir) if output_dir else src.parent
        out_dir.mkdir(parents=True, exist_ok=True)
        chunk_bytes = max(1024, int(chunk_size_mb * 1024 * 1024))
        parts = []
        with open(src, "rb") as f:
            idx = 1
            while True:
                data = f.read(chunk_bytes)
                if not data:
                    break
                part_path = out_dir / f"{src.name}.part{idx:03d}"
                part_path.write_bytes(data)
                parts.append(str(part_path))
                idx += 1
        return {"parts_count": len(parts), "parts": parts}

    @mcp.tool()
    def pc_fs2_join_binary_chunks(part_paths: list[str], output_path: str) -> dict[str, Any]:
        """Ghep cac file manh (.part001...) thanh file hoan chinh."""
        dst = _safe_path(output_path)
        total = 0
        with open(dst, "wb") as out:
            for pp in part_paths:
                data = _safe_path(pp).read_bytes()
                out.write(data)
                total += len(data)
        return {"output": str(dst), "total_bytes": total}

    @mcp.tool()
    def pc_fs2_extract_ips_from_file(file_path: str) -> list[str]:
        """Trich xuat danh sach dia chi IPv4 duy nhat tu file log/van ban."""
        txt = _safe_path(file_path).read_text(encoding="utf-8", errors="replace")
        ips = sorted(set(re.findall(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", txt)))
        return ips[:200]

    @mcp.tool()
    def pc_fs2_extract_numbers_from_file(file_path: str, limit: int = 100) -> list[str]:
        """Trich xuat cac gia tri so (nguyen/thap phan) tu file van ban."""
        txt = _safe_path(file_path).read_text(encoding="utf-8", errors="replace")
        return re.findall(r"-?\d+(?:\.\d+)?", txt)[: max(1, min(limit, 500))]

    @mcp.tool()
    def pc_fs2_replace_regex_in_file(file_path: str, pattern: str, replacement: str) -> dict[str, Any]:
        """Thay the chuoi theo bieu thuc chinh quy (regex) trong 1 file."""
        p = _safe_path(file_path)
        txt = p.read_text(encoding="utf-8", errors="replace")
        new_txt, count = re.subn(pattern, replacement, txt)
        p.write_text(new_txt, encoding="utf-8")
        return {"file": str(p), "replacements": count}

    @mcp.tool()
    def pc_fs2_find_long_paths(directory: str = ".", min_length: int = 180, limit: int = 30) -> list[dict[str, Any]]:
        """Phat hien cac duong dan file qua dai (de gay loi MAX_PATH tren Windows)."""
        root = _safe_path(directory)
        out = []
        for cur, _, fnames in os.walk(root):
            for f in fnames:
                fp = os.path.join(cur, f)
                if len(fp) >= min_length:
                    out.append({"length": len(fp), "path": fp})
                    if len(out) >= max(1, min(limit, 100)):
                        return out
        return out

    @mcp.tool()
    def pc_fs2_clean_empty_subdirs_preview(directory: str = ".") -> list[str]:
        """Liet ke tat ca thu muc con rong co the don dep (chi xem truoc)."""
        root = _safe_path(directory)
        empty = []
        for cur, dnames, fnames in os.walk(root, topdown=False):
            if not dnames and not fnames and Path(cur) != root:
                empty.append(cur)
        return empty[:100]

    @mcp.tool()
    def pc_fs2_newest_files(directory: str = ".", top_n: int = 15) -> list[dict[str, Any]]:
        """Tim top N file duoc chinh sua gan day nhat trong thu muc."""
        root = _safe_path(directory)
        rows = []
        for cur, _, fnames in os.walk(root):
            for f in fnames:
                fp = os.path.join(cur, f)
                try:
                    rows.append((os.path.getmtime(fp), fp))
                except Exception:
                    pass
        rows.sort(reverse=True)
        return [{"path": fp, "mtime_utc": datetime.fromtimestamp(mt, tz=timezone.utc).isoformat()} for mt, fp in rows[: max(1, min(top_n, 50))]]

    @mcp.tool()
    def pc_fs2_directory_report_markdown(directory: str = ".") -> str:
        """Tao bao cao Markdown tong quan ve mot thu muc (file, dung luong, extension)."""
        root = _safe_path(directory)
        counts: Counter[str] = Counter()
        total_b = 0
        total_f = 0
        for cur, _, fnames in os.walk(root):
            for f in fnames:
                total_f += 1
                counts[Path(f).suffix.lower() or "(none)"] += 1
                try:
                    total_b += os.path.getsize(os.path.join(cur, f))
                except Exception:
                    pass
        lines = [f"# Directory Report: `{root}`", f"- Total files: **{total_f}**", f"- Total size: **{round(total_b / (1024*1024), 2)} MB**", "", "## Top Extensions"]
        for ext, c in counts.most_common(10):
            lines.append(f"- `{ext}`: {c} files")
        return "\n".join(lines)
