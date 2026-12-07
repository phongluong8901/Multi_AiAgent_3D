import base64
import csv
import gzip
import json
import os
import re
import shutil
import xml.etree.ElementTree as ET
from collections import Counter
from datetime import datetime
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
from pypdf import PdfReader


def register_ext_files_media_tools(mcp):
    # 1-20: File & Text Manipulation
    @mcp.tool()
    def pc_ext_count_lines_in_dir(directory: str = ".", ext: str = ".py") -> dict:
        """Dem tong so file va so dong cua mot duoi file cu the trong thu muc."""
        root = os.path.abspath(os.path.expanduser(directory))
        files_cnt, lines_cnt = 0, 0
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules", "__pycache__"}]
            for n in files:
                if n.lower().endswith(ext.lower()):
                    files_cnt += 1
                    try:
                        with open(os.path.join(curr, n), "r", encoding="utf-8", errors="ignore") as f:
                            lines_cnt += sum(1 for _ in f)
                    except OSError:
                        pass
        return {"directory": root, "extension": ext, "files": files_cnt, "lines": lines_cnt}

    @mcp.tool()
    def pc_ext_find_files_by_size_range(directory: str = ".", min_kb: float = 0.0, max_kb: float = 1024.0, limit: int = 30) -> list[dict]:
        """Tim cac file co kich thuoc nam trong khoang [min_kb, max_kb]."""
        root = os.path.abspath(os.path.expanduser(directory))
        found = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules", "__pycache__"}]
            for n in files:
                full = os.path.join(curr, n)
                try:
                    kb = os.path.getsize(full) / 1024.0
                    if min_kb <= kb <= max_kb:
                        found.append({"path": full, "kb": round(kb, 2)})
                        if len(found) >= limit:
                            return found
                except OSError:
                    continue
        return found

    @mcp.tool()
    def pc_ext_find_oldest_files(directory: str = ".", limit: int = 20) -> list[dict]:
        """Tim cac file cu nhat (thoi gian sua cu nhat) trong mot thu muc."""
        root = os.path.abspath(os.path.expanduser(directory))
        items = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules", "__pycache__"}]
            for n in files:
                full = os.path.join(curr, n)
                try:
                    mt = os.path.getmtime(full)
                    items.append((mt, full))
                except OSError:
                    continue
        items.sort(key=lambda x: x[0])
        return [{"path": p, "modified": datetime.fromtimestamp(t).isoformat(timespec="seconds")} for t, p in items[:limit]]

    @mcp.tool()
    def pc_ext_find_newest_files(directory: str = ".", limit: int = 20) -> list[dict]:
        """Tim cac file moi nhat (vua chinh sua gan day nhat) trong mot thu muc."""
        root = os.path.abspath(os.path.expanduser(directory))
        items = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules", "__pycache__"}]
            for n in files:
                full = os.path.join(curr, n)
                try:
                    mt = os.path.getmtime(full)
                    items.append((mt, full))
                except OSError:
                    continue
        items.sort(key=lambda x: x[0], reverse=True)
        return [{"path": p, "modified": datetime.fromtimestamp(t).isoformat(timespec="seconds")} for t, p in items[:limit]]

    @mcp.tool()
    def pc_ext_read_specific_lines(file_path: str, start_line: int = 1, end_line: int = 50) -> str:
        """Doc chinh xac mot khoang dong (1-based) cua bat ky file van ban nao."""
        target = os.path.abspath(os.path.expanduser(file_path))
        out = []
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            for idx, ln in enumerate(f, start=1):
                if start_line <= idx <= end_line:
                    out.append(f"{idx}: {ln.rstrip()}")
                elif idx > end_line:
                    break
        return "\n".join(out)

    @mcp.tool()
    def pc_ext_grep_regex_file(file_path: str, pattern: str, max_matches: int = 50) -> list[dict]:
        """Tim tat ca cac dong khop bieu thuc regex trong mot file cuc bo."""
        target = os.path.abspath(os.path.expanduser(file_path))
        reg = re.compile(pattern, re.I)
        hits = []
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            for idx, ln in enumerate(f, start=1):
                if reg.search(ln):
                    hits.append({"line": idx, "text": ln.strip()[:220]})
                    if len(hits) >= max_matches:
                        break
        return hits

    @mcp.tool()
    def pc_ext_remove_blank_lines(file_path: str) -> str:
        """Xoa tat ca cac dong trong (blank lines) trong mot file van ban."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            lines = [ln for ln in f if ln.strip()]
        with open(target, "w", encoding="utf-8") as f:
            f.writelines(lines)
        return f"Da giu lai {len(lines)} dong co noi dung trong {target}."

    @mcp.tool()
    def pc_ext_deduplicate_file_lines(file_path: str) -> str:
        """Loai bo cac dong trung lap (giu nguyen thu tu xuat hien dau tien) trong file van ban."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            lines = list(dict.fromkeys(f.readlines()))
        with open(target, "w", encoding="utf-8") as f:
            f.writelines(lines)
        return f"Con lai {len(lines)} dong duy nhat trong {target}."

    @mcp.tool()
    def pc_ext_reverse_file_lines(file_path: str, output_path: str = "") -> str:
        """Dao nguoc thu tu cac dong trong file van ban (tien xem log moi nhat len tren)."""
        src = os.path.abspath(os.path.expanduser(file_path))
        dst = os.path.abspath(os.path.expanduser(output_path)) if output_path else src
        with open(src, "r", encoding="utf-8", errors="replace") as f:
            lines = f.readlines()[::-1]
        with open(dst, "w", encoding="utf-8") as f:
            f.writelines(lines)
        return f"Da dao nguoc {len(lines)} dong -> {dst}."

    @mcp.tool()
    def pc_ext_count_word_frequency_file(file_path: str, top_n: int = 20) -> list[dict]:
        """Thong ke top tu xuat hien nhieu nhat trong mot file van ban."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            words = re.findall(r"[a-zA-Z0-9\u00C0-\u1EF9]{3,}", f.read().lower())
        return [{"word": w, "count": c} for w, c in Counter(words).most_common(max(1, min(top_n, 60)))]

    @mcp.tool()
    def pc_ext_convert_crlf_to_lf(file_path: str) -> str:
        """Chuyen doi ky tu xuong dong Windows (CRLF) sang Unix (LF) cho mot file."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "rb") as f:
            data = f.read().replace(b"\r\n", b"\n")
        with open(target, "wb") as f:
            f.write(data)
        return f"Da chuyen sang LF: {target}"

    @mcp.tool()
    def pc_ext_detect_file_encoding_hint(file_path: str) -> dict:
        """Kiem tra nhanh BOM/UTF-8/binary cua mot file cuc bo."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "rb") as f:
            sample = f.read(4096)
        has_null = b"\x00" in sample
        utf8_ok = False
        try:
            sample.decode("utf-8")
            utf8_ok = True
        except UnicodeDecodeError:
            pass
        return {"file": target, "is_likely_binary": has_null, "valid_utf8": utf8_ok, "has_utf8_bom": sample.startswith(b"\xef\xbb\xbf")}

    @mcp.tool()
    def pc_ext_file_to_base64(file_path: str, max_chars: int = 8000) -> str:
        """Ma hoa noi dung mot file nho sang chuoi Base64."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "rb") as f:
            b64 = base64.b64encode(f.read()).decode("ascii")
        return b64[:max_chars]

    @mcp.tool()
    def pc_ext_base64_to_file(b64_text: str, output_path: str) -> str:
        """Giai ma chuoi Base64 va luu thanh file cuc bo."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        raw = base64.b64decode(b64_text)
        with open(dst, "wb") as f:
            f.write(raw)
        return f"Da ghi {len(raw)} bytes vao {dst}."

    @mcp.tool()
    def pc_ext_gzip_compress_file(input_path: str, output_gz: str = "") -> dict:
        """Nen 1 file thanh dinh dang .gz (gzip)."""
        src = os.path.abspath(os.path.expanduser(input_path))
        dst = os.path.abspath(os.path.expanduser(output_gz)) if output_gz else src + ".gz"
        with open(src, "rb") as fin, gzip.open(dst, "wb") as fout:
            shutil.copyfileobj(fin, fout)
        return {"output_gz": dst, "before_bytes": os.path.getsize(src), "after_bytes": os.path.getsize(dst)}

    @mcp.tool()
    def pc_ext_gzip_decompress_file(input_gz: str, output_path: str) -> dict:
        """Giai nen 1 file .gz ra file goc."""
        src = os.path.abspath(os.path.expanduser(input_gz))
        dst = os.path.abspath(os.path.expanduser(output_path))
        with gzip.open(src, "rb") as fin, open(dst, "wb") as fout:
            shutil.copyfileobj(fin, fout)
        return {"output_path": dst, "size_bytes": os.path.getsize(dst)}

    @mcp.tool()
    def pc_ext_touch_file(file_path: str) -> str:
        """Tao file rong moi hoac cap nhat thoi gian sua doi (touch) cho file hien co."""
        target = os.path.abspath(os.path.expanduser(file_path))
        parent = os.path.dirname(target)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(target, "a", encoding="utf-8"):
            os.utime(target, None)
        return f"Da touch file: {target}"

    @mcp.tool()
    def pc_ext_list_subdirectories(directory: str = ".", max_items: int = 50) -> list[str]:
        """Liet ke chi rieng cac thu muc con truc tiep ben trong mot thu muc."""
        root = os.path.abspath(os.path.expanduser(directory))
        return sorted(e.name for e in os.scandir(root) if e.is_dir())[:max_items]

    @mcp.tool()
    def pc_ext_count_files_recursive(directory: str = ".") -> dict:
        """Dem tong so file va thu muc con (de quy) trong mot thu muc."""
        root = os.path.abspath(os.path.expanduser(directory))
        f_cnt, d_cnt = 0, 0
        for _, dirs, files in os.walk(root):
            d_cnt += len(dirs)
            f_cnt += len(files)
        return {"directory": root, "total_dirs": d_cnt, "total_files": f_cnt}

    @mcp.tool()
    def pc_ext_backup_file_timestamped(file_path: str) -> str:
        """Tao ban sao luu cua mot file co gan ngay gio (VD: config.json.20261207_143000.bak)."""
        src = os.path.abspath(os.path.expanduser(file_path))
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        dst = f"{src}.{ts}.bak"
        shutil.copy2(src, dst)
        return f"Da sao luu file tai: {dst}"

    # 21-35: Structured Data (CSV, JSON, XML, JSONL, Log)
    @mcp.tool()
    def pc_ext_csv_column_values(csv_path: str, column_name: str, limit: int = 50) -> list[str]:
        """Lay danh sach gia tri cua mot cot cu the trong file CSV."""
        with open(os.path.abspath(os.path.expanduser(csv_path)), "r", encoding="utf-8", errors="replace", newline="") as f:
            return [r.get(column_name, "") for _, r in zip(range(limit), csv.DictReader(f))]

    @mcp.tool()
    def pc_ext_csv_count_rows(csv_path: str) -> dict:
        """Dem chinh xac so dong va so cot cua file CSV."""
        with open(os.path.abspath(os.path.expanduser(csv_path)), "r", encoding="utf-8", errors="replace", newline="") as f:
            reader = csv.reader(f)
            headers = next(reader, [])
            rows = sum(1 for _ in reader)
        return {"columns": headers, "column_count": len(headers), "row_count": rows}

    @mcp.tool()
    def pc_ext_csv_merge_files(csv_paths: list[str], output_csv: str) -> dict:
        """Gop nhieu file CSV cung cau truc cot thanh 1 file CSV duy nhat."""
        dst = os.path.abspath(os.path.expanduser(output_csv))
        total_rows = 0
        header = None
        with open(dst, "w", encoding="utf-8", newline="") as out_f:
            writer = csv.writer(out_f)
            for p in csv_paths:
                with open(os.path.abspath(os.path.expanduser(p)), "r", encoding="utf-8", errors="replace", newline="") as in_f:
                    r = csv.reader(in_f)
                    h = next(r, None)
                    if header is None and h is not None:
                        header = h
                        writer.writerow(header)
                    for row in r:
                        writer.writerow(row)
                        total_rows += 1
        return {"output_csv": dst, "merged_files": len(csv_paths), "total_rows": total_rows}

    @mcp.tool()
    def pc_ext_jsonl_preview(jsonl_path: str, limit: int = 15) -> list[dict]:
        """Doc nhanh N ban ghi dau tien cua file JSON Lines (.jsonl)."""
        out = []
        with open(os.path.abspath(os.path.expanduser(jsonl_path)), "r", encoding="utf-8", errors="replace") as f:
            for line in f:
                if line.strip():
                    out.append(json.loads(line))
                    if len(out) >= limit:
                        break
        return out

    @mcp.tool()
    def pc_ext_json_to_jsonl(json_path: str, jsonl_path: str) -> str:
        """Chuyen doi file JSON (mang) sang dinh dang JSON Lines (.jsonl)."""
        with open(os.path.abspath(os.path.expanduser(json_path)), "r", encoding="utf-8") as f:
            arr = json.load(f)
        dst = os.path.abspath(os.path.expanduser(jsonl_path))
        with open(dst, "w", encoding="utf-8") as f:
            for item in arr:
                f.write(json.dumps(item, ensure_ascii=False) + "\n")
        return f"Da ghi {len(arr)} dong JSONL vao {dst}."

    @mcp.tool()
    def pc_ext_jsonl_to_json(jsonl_path: str, json_path: str) -> str:
        """Chuyen doi file JSON Lines (.jsonl) sang file JSON mang chuan."""
        items = []
        with open(os.path.abspath(os.path.expanduser(jsonl_path)), "r", encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    items.append(json.loads(line))
        dst = os.path.abspath(os.path.expanduser(json_path))
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(items, f, ensure_ascii=False, indent=2)
        return f"Da ghi {len(items)} phan tu JSON vao {dst}."

    @mcp.tool()
    def pc_ext_xml_validate_and_root(xml_path: str) -> dict:
        """Kiem tra cu phap file XML va xem the goc + so phan tu con."""
        target = os.path.abspath(os.path.expanduser(xml_path))
        try:
            root = ET.parse(target).getroot()
            return {"valid": True, "root_tag": root.tag, "child_count": len(list(root))}
        except ET.ParseError as exc:
            return {"valid": False, "error": str(exc)}

    @mcp.tool()
    def pc_ext_xml_extract_tag_texts(xml_path: str, tag_name: str, limit: int = 50) -> list[str]:
        """Trich xuat noi dung van ban cua tat ca the <tag_name> trong file XML."""
        root = ET.parse(os.path.abspath(os.path.expanduser(xml_path))).getroot()
        return [(el.text or "").strip() for el in root.iter(tag_name)][:limit]

    @mcp.tool()
    def pc_ext_log_level_summary(log_path: str) -> dict:
        """Thong ke so dong INFO, WARN/WARNING, ERROR, CRITICAL, DEBUG trong file log."""
        counts = Counter()
        pat = re.compile(r"\b(DEBUG|INFO|WARN|WARNING|ERROR|CRITICAL|FATAL)\b", re.I)
        with open(os.path.abspath(os.path.expanduser(log_path)), "r", encoding="utf-8", errors="ignore") as f:
            for ln in f:
                m = pat.search(ln)
                if m:
                    counts[m.group(1).upper()] += 1
        return dict(counts)

    @mcp.tool()
    def pc_ext_log_filter_keyword(log_path: str, keyword: str, limit: int = 50) -> list[str]:
        """Loc cac dong log chua tu khoa keyword."""
        kw = keyword.lower()
        out = []
        with open(os.path.abspath(os.path.expanduser(log_path)), "r", encoding="utf-8", errors="ignore") as f:
            for ln in f:
                if kw in ln.lower():
                    out.append(ln.strip()[:220])
                    if len(out) >= limit:
                        break
        return out

    @mcp.tool()
    def pc_ext_list_markdown_headings_file(md_path: str) -> list[str]:
        """Liet ke toan bo tieu de (#..####) cua mot file Markdown cuc bo."""
        with open(os.path.abspath(os.path.expanduser(md_path)), "r", encoding="utf-8", errors="replace") as f:
            return [ln.strip() for ln in f if re.match(r"^#{1,4}\s+", ln)][:100]

    @mcp.tool()
    def pc_ext_pdf_search_text(pdf_path: str, keyword: str) -> list[dict]:
        """Tim kiem tu khoa trong file PDF va tra ve so trang khop."""
        reader = PdfReader(os.path.abspath(os.path.expanduser(pdf_path)))
        kw = keyword.lower()
        hits = []
        for idx, page in enumerate(reader.pages, start=1):
            txt = page.extract_text() or ""
            if kw in txt.lower():
                hits.append({"page": idx, "count": txt.lower().count(kw)})
        return hits

    @mcp.tool()
    def pc_ext_pdf_extract_single_page(pdf_path: str, page_number: int) -> str:
        """Doc noi dung van ban cua dung 1 trang cu the (1-based) trong file PDF."""
        reader = PdfReader(os.path.abspath(os.path.expanduser(pdf_path)))
        if page_number < 1 or page_number > len(reader.pages):
            raise ValueError(f"page_number phai nam trong 1..{len(reader.pages)}.")
        return (reader.pages[page_number - 1].extract_text() or "")[:12000]

    @mcp.tool()
    def pc_ext_pdf_count_pages_dir(directory: str = ".") -> list[dict]:
        """Quet tat ca file PDF trong thu muc va dem so trang cua tung file."""
        root = os.path.abspath(os.path.expanduser(directory))
        out = []
        for n in sorted(os.listdir(root)):
            if n.lower().endswith(".pdf"):
                try:
                    out.append({"file": n, "pages": len(PdfReader(os.path.join(root, n)).pages)})
                except Exception:
                    out.append({"file": n, "pages": -1})
        return out[:50]

    @mcp.tool()
    def pc_ext_word_count_paragraphs(docx_path: str) -> dict:
        """Dem so doan van, so bang va tong so tu trong file Word (.docx)."""
        from docx import Document

        doc = Document(os.path.abspath(os.path.expanduser(docx_path)))
        words = sum(len(p.text.split()) for p in doc.paragraphs)
        return {"paragraphs": len(doc.paragraphs), "tables": len(doc.tables), "words": words}

    # 36-50: Image Processing (Pillow)
    @mcp.tool()
    def pc_ext_image_blur(input_path: str, output_path: str, radius: float = 2.0) -> str:
        """Lam mo (Gaussian Blur) mot file anh bang Pillow."""
        with Image.open(os.path.abspath(os.path.expanduser(input_path))) as img:
            img.filter(ImageFilter.GaussianBlur(radius=radius)).save(os.path.abspath(os.path.expanduser(output_path)))
        return f"Da lam mo anh -> {output_path}"

    @mcp.tool()
    def pc_ext_image_sharpen(input_path: str, output_path: str) -> str:
        """Tang do sac net (Sharpen) cho mot file anh."""
        with Image.open(os.path.abspath(os.path.expanduser(input_path))) as img:
            img.filter(ImageFilter.SHARPEN).save(os.path.abspath(os.path.expanduser(output_path)))
        return f"Da lam net anh -> {output_path}"

    @mcp.tool()
    def pc_ext_image_adjust_brightness(input_path: str, output_path: str, factor: float = 1.2) -> str:
        """Dieu chinh do sang anh (factor > 1 sang hon, < 1 toi hon)."""
        with Image.open(os.path.abspath(os.path.expanduser(input_path))) as img:
            ImageEnhance.Brightness(img).enhance(factor).save(os.path.abspath(os.path.expanduser(output_path)))
        return f"Da chinh do sang ({factor}) -> {output_path}"

    @mcp.tool()
    def pc_ext_image_adjust_contrast(input_path: str, output_path: str, factor: float = 1.2) -> str:
        """Dieu chinh do tuong phan (contrast) cho anh."""
        with Image.open(os.path.abspath(os.path.expanduser(input_path))) as img:
            ImageEnhance.Contrast(img).enhance(factor).save(os.path.abspath(os.path.expanduser(output_path)))
        return f"Da chinh do tuong phan ({factor}) -> {output_path}"

    @mcp.tool()
    def pc_ext_image_invert_colors(input_path: str, output_path: str) -> str:
        """Dao nguoc mau sac (Negative/Invert) cua mot file anh."""
        with Image.open(os.path.abspath(os.path.expanduser(input_path))) as img:
            ImageOps.invert(img.convert("RGB")).save(os.path.abspath(os.path.expanduser(output_path)))
        return f"Da dao mau anh -> {output_path}"

    @mcp.tool()
    def pc_ext_image_add_border(input_path: str, output_path: str, border_px: int = 20, color: str = "#ffffff") -> str:
        """Them khung vien mau xung quanh mot file anh."""
        with Image.open(os.path.abspath(os.path.expanduser(input_path))) as img:
            ImageOps.expand(img, border=border_px, fill=color).save(os.path.abspath(os.path.expanduser(output_path)))
        return f"Da them vien {border_px}px -> {output_path}"

    @mcp.tool()
    def pc_ext_image_create_thumbnail(input_path: str, output_path: str, size: int = 320) -> dict:
        """Tao anh thu nho (thumbnail) vuong/ty le gon nhe."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        with Image.open(os.path.abspath(os.path.expanduser(input_path))) as img:
            img.thumbnail((size, size))
            img.save(dst)
            return {"output_path": dst, "width": img.width, "height": img.height}

    @mcp.tool()
    def pc_ext_image_dominant_color(input_path: str) -> dict:
        """Lay ma mau chu dao (HEX/RGB) cua mot file anh."""
        with Image.open(os.path.abspath(os.path.expanduser(input_path))) as img:
            small = img.convert("RGB").resize((1, 1))
            r, g, b = small.getpixel((0, 0))
            return {"rgb": [r, g, b], "hex": f"#{r:02x}{g:02x}{b:02x}"}

    @mcp.tool()
    def pc_ext_image_batch_resize_dir(input_dir: str, output_dir: str, max_width: int = 1280) -> dict:
        """Resize hang loat tat ca anh (.png/.jpg/.webp) trong mot thu muc sang thu muc moi."""
        src_d = os.path.abspath(os.path.expanduser(input_dir))
        dst_d = os.path.abspath(os.path.expanduser(output_dir))
        os.makedirs(dst_d, exist_ok=True)
        count = 0
        for name in os.listdir(src_d):
            if name.lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
                with Image.open(os.path.join(src_d, name)) as img:
                    img.thumbnail((max_width, max_width * 4))
                    img.save(os.path.join(dst_d, name))
                    count += 1
        return {"processed_images": count, "output_dir": dst_d}

    @mcp.tool()
    def pc_ext_image_convert_to_webp(input_path: str, output_webp: str, quality: int = 82) -> dict:
        """Chuyen anh sang dinh dang WEBP sieu nhe toi uu cho web."""
        src = os.path.abspath(os.path.expanduser(input_path))
        dst = os.path.abspath(os.path.expanduser(output_webp))
        with Image.open(src) as img:
            img.save(dst, format="WEBP", quality=max(10, min(quality, 100)))
        return {"output_webp": dst, "before_kb": round(os.path.getsize(src) / 1024, 1), "after_kb": round(os.path.getsize(dst) / 1024, 1)}

    @mcp.tool()
    def pc_ext_image_concat_horizontal(image_a: str, image_b: str, output_path: str) -> dict:
        """Ghep 2 file anh nam canh nhau theo chieu ngang (before/after comparison)."""
        with Image.open(os.path.abspath(os.path.expanduser(image_a))) as ia, Image.open(os.path.abspath(os.path.expanduser(image_b))) as ib:
            h = max(ia.height, ib.height)
            out = Image.new("RGB", (ia.width + ib.width, h), (255, 255, 255))
            out.paste(ia.convert("RGB"), (0, 0))
            out.paste(ib.convert("RGB"), (ia.width, 0))
            dst = os.path.abspath(os.path.expanduser(output_path))
            out.save(dst)
            return {"output_path": dst, "width": out.width, "height": out.height}

    @mcp.tool()
    def pc_ext_image_concat_vertical(image_a: str, image_b: str, output_path: str) -> dict:
        """Ghep 2 file anh chong len nhau theo chieu doc."""
        with Image.open(os.path.abspath(os.path.expanduser(image_a))) as ia, Image.open(os.path.abspath(os.path.expanduser(image_b))) as ib:
            w = max(ia.width, ib.width)
            out = Image.new("RGB", (w, ia.height + ib.height), (255, 255, 255))
            out.paste(ia.convert("RGB"), (0, 0))
            out.paste(ib.convert("RGB"), (0, ia.height))
            dst = os.path.abspath(os.path.expanduser(output_path))
            out.save(dst)
            return {"output_path": dst, "width": out.width, "height": out.height}

    @mcp.tool()
    def pc_ext_image_strip_exif(input_path: str, output_path: str) -> str:
        """Xoa toan bo metadata EXIF (vi tri GPS, thong tin may anh) khoi file anh de bao ve rieng tu."""
        src = os.path.abspath(os.path.expanduser(input_path))
        dst = os.path.abspath(os.path.expanduser(output_path))
        with Image.open(src) as img:
            clean = Image.new(img.mode, img.size)
            clean.putdata(list(img.getdata()))
            clean.save(dst)
        return f"Da xoa EXIF va luu anh sach tai: {dst}"

    @mcp.tool()
    def pc_ext_image_create_solid_banner(output_path: str, width: int = 1200, height: int = 630, bg_hex: str = "#0f172a") -> str:
        """Tao anh nen mau don sac (VD: 1200x630 cho anh bia/OG banner)."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        Image.new("RGB", (width, height), bg_hex).save(dst)
        return f"Da tao banner {width}x{height} tai: {dst}"

    @mcp.tool()
    def pc_ext_list_images_in_dir(directory: str = ".", limit: int = 50) -> list[dict]:
        """Liet ke tat ca file anh trong thu muc kem kich thuoc pixel va dung luong KB."""
        root = os.path.abspath(os.path.expanduser(directory))
        out = []
        for n in sorted(os.listdir(root)):
            if n.lower().endswith((".png", ".jpg", ".jpeg", ".webp", ".gif")):
                full = os.path.join(root, n)
                try:
                    with Image.open(full) as im:
                        out.append({"name": n, "width": im.width, "height": im.height, "kb": round(os.path.getsize(full) / 1024, 1)})
                except Exception:
                    continue
                if len(out) >= limit:
                    break
        return out
