import csv
import os
import re
import tarfile
import tempfile
import zipfile
from docx import Document
from openpyxl import Workbook, load_workbook
from PIL import Image
from pypdf import PdfReader, PdfWriter


def register_file_media_tools(mcp):
    @mcp.tool()
    def pc_count_files_by_extension(directory: str = ".") -> dict:
        """Thong ke so luong file va tong dung luong (MB) theo tung duoi file trong thu muc."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        stats: dict[str, dict] = {}
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules", "__pycache__"}]
            for name in files:
                ext = os.path.splitext(name)[1].lower() or "(no_ext)"
                full = os.path.join(curr, name)
                try:
                    sz = os.path.getsize(full)
                except OSError:
                    sz = 0
                entry = stats.setdefault(ext, {"count": 0, "size_bytes": 0})
                entry["count"] += 1
                entry["size_bytes"] += sz
        formatted = {
            k: {"count": v["count"], "size_mb": round(v["size_bytes"] / (1024**2), 2)}
            for k, v in sorted(stats.items(), key=lambda kv: kv[1]["count"], reverse=True)
        }
        return {"directory": root, "extensions": formatted}

    @mcp.tool()
    def pc_find_empty_dirs(directory: str = ".", max_results: int = 50) -> list[str]:
        """Tim tat ca cac thu muc rong ben trong mot thu muc."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        empty = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules"}]
            if not dirs and not files:
                empty.append(curr)
                if len(empty) >= max_results:
                    break
        return empty

    @mcp.tool()
    def pc_find_empty_files(directory: str = ".", max_results: int = 50) -> list[str]:
        """Tim tat ca cac file 0 bytes ben trong mot thu muc."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        empty = []
        for curr, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules", "__pycache__"}]
            for name in files:
                full = os.path.join(curr, name)
                try:
                    if os.path.getsize(full) == 0:
                        empty.append(full)
                        if len(empty) >= max_results:
                            return empty
                except OSError:
                    continue
        return empty

    @mcp.tool()
    def pc_compare_directories(dir_a: str, dir_b: str) -> dict:
        """So sanh 2 thu muc: file chi co o A, chi co o B, hoac khac kich thuoc."""
        ra = os.path.abspath(os.path.expanduser(dir_a))
        rb = os.path.abspath(os.path.expanduser(dir_b))

        def scan(root: str) -> dict[str, int]:
            out = {}
            for curr, dirs, files in os.walk(root):
                dirs[:] = [d for d in dirs if d not in {".git", ".venv", "node_modules", "__pycache__"}]
                for name in files:
                    full = os.path.join(curr, name)
                    rel = os.path.relpath(full, root)
                    try:
                        out[rel] = os.path.getsize(full)
                    except OSError:
                        continue
            return out

        fa, fb = scan(ra), scan(rb)
        ka, kb = set(fa.keys()), set(fb.keys())
        diff_size = sorted(k for k in (ka & kb) if fa[k] != fb[k])
        return {
            "only_in_a": sorted(ka - kb)[:50],
            "only_in_b": sorted(kb - ka)[:50],
            "different_size": diff_size[:50],
        }

    @mcp.tool()
    def pc_bulk_rename_preview(directory: str, find_text: str, replace_text: str) -> list[dict]:
        """Xem truoc ket qua doi ten hang loat file trong thu muc (chi preview, chua doi ten that)."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            raise FileNotFoundError(f"Khong tim thay thu muc: {root}")
        preview = []
        for name in sorted(os.listdir(root)):
            if find_text in name:
                preview.append({"old_name": name, "new_name": name.replace(find_text, replace_text)})
        return preview[:100]

    @mcp.tool()
    def pc_replace_text_in_file(file_path: str, old_text: str, new_text: str) -> str:
        """Tim va thay the tat ca chuoi van ban khop trong mot file cuc bo."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
        count = content.count(old_text)
        if count == 0:
            return "Khong tim thay chuoi can thay the."
        with open(target, "w", encoding="utf-8") as f:
            f.write(content.replace(old_text, new_text))
        return f"Da thay the {count} vi tri trong {target}."

    @mcp.tool()
    def pc_merge_text_files(input_paths: list[str], output_path: str, separator: str = "\n\n") -> str:
        """Gop nhieu file van ban thanh 1 file duy nhat."""
        dst = os.path.abspath(os.path.expanduser(output_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        chunks = []
        for p in input_paths:
            full = os.path.abspath(os.path.expanduser(p))
            with open(full, "r", encoding="utf-8", errors="replace") as f:
                chunks.append(f.read())
        with open(dst, "w", encoding="utf-8") as f:
            f.write(separator.join(chunks))
        return f"Da gop {len(input_paths)} file thanh {dst}."

    @mcp.tool()
    def pc_split_text_file(file_path: str, lines_per_file: int = 500, output_dir: str = "") -> list[str]:
        """Tach 1 file van ban lon thanh nhieu file nho theo so dong."""
        src = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(src):
            raise FileNotFoundError(f"Khong tim thay file: {src}")
        out_dir = os.path.abspath(os.path.expanduser(output_dir)) if output_dir else os.path.dirname(src)
        os.makedirs(out_dir, exist_ok=True)
        base, ext = os.path.splitext(os.path.basename(src))
        chunk_size = max(10, lines_per_file)
        created = []
        with open(src, "r", encoding="utf-8", errors="replace") as f:
            part = 1
            buf = []
            for line in f:
                buf.append(line)
                if len(buf) >= chunk_size:
                    out_file = os.path.join(out_dir, f"{base}_part{part}{ext}")
                    with open(out_file, "w", encoding="utf-8") as wf:
                        wf.writelines(buf)
                    created.append(out_file)
                    buf = []
                    part += 1
            if buf:
                out_file = os.path.join(out_dir, f"{base}_part{part}{ext}")
                with open(out_file, "w", encoding="utf-8") as wf:
                    wf.writelines(buf)
                created.append(out_file)
        return created

    @mcp.tool()
    def pc_sort_file_lines(file_path: str, reverse: bool = False, unique_only: bool = False) -> str:
        """Sap xep cac dong trong file van ban (tuy chon dao nguoc va loai bo dong trung lap)."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            lines = [ln.rstrip("\r\n") for ln in f]
        if unique_only:
            lines = list(dict.fromkeys(lines))
        lines.sort(reverse=reverse)
        with open(target, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
        return f"Da sap xep {len(lines)} dong trong {target}."

    @mcp.tool()
    def pc_extract_emails_from_file(file_path: str) -> list[str]:
        """Trich xuat tat ca dia chi email co trong mot file van ban."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            txt = f.read()
        emails = sorted(set(re.findall(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", txt)))
        return emails[:200]

    @mcp.tool()
    def pc_extract_urls_from_file(file_path: str) -> list[str]:
        """Trich xuat tat ca duong link URL (http/https) co trong mot file van ban."""
        target = os.path.abspath(os.path.expanduser(file_path))
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            txt = f.read()
        urls = sorted(set(re.findall(r"https?://[^\s<>\"')]+", txt)))
        return urls[:200]

    @mcp.tool()
    def pc_list_zip_contents(zip_path: str, limit: int = 100) -> list[dict]:
        """Xem danh sach file va kich thuoc ben trong file .zip ma khong can giai nen."""
        target = os.path.abspath(os.path.expanduser(zip_path))
        with zipfile.ZipFile(target, "r") as zf:
            return [
                {"name": info.filename, "size_bytes": info.file_size, "compressed_bytes": info.compress_size}
                for info in zf.infolist()[: max(1, min(limit, 300))]
            ]

    @mcp.tool()
    def pc_create_tar_gz(source_path: str, output_tar_gz: str) -> str:
        """Nen file hoac thu muc thanh file .tar.gz."""
        src = os.path.abspath(os.path.expanduser(source_path))
        dst = os.path.abspath(os.path.expanduser(output_tar_gz))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with tarfile.open(dst, "w:gz") as tf:
            tf.add(src, arcname=os.path.basename(src))
        return f"Da nen {src} thanh {dst}."

    @mcp.tool()
    def pc_extract_tar_gz(tar_gz_path: str, target_dir: str) -> str:
        """Giai nen file .tar.gz vao thu muc dich."""
        src = os.path.abspath(os.path.expanduser(tar_gz_path))
        dst = os.path.abspath(os.path.expanduser(target_dir))
        os.makedirs(dst, exist_ok=True)
        with tarfile.open(src, "r:gz") as tf:
            tf.extractall(dst)
        return f"Da giai nen {src} vao {dst}."

    @mcp.tool()
    def pc_rotate_image(input_path: str, output_path: str, angle: int = 90) -> dict:
        """Xoay anh theo goc (VD: 90, 180, 270 do) va luu ra output_path."""
        src = os.path.abspath(os.path.expanduser(input_path))
        dst = os.path.abspath(os.path.expanduser(output_path))
        with Image.open(src) as img:
            rotated = img.rotate(-angle, expand=True)
            rotated.save(dst)
            return {"output_path": dst, "width": rotated.width, "height": rotated.height}

    @mcp.tool()
    def pc_grayscale_image(input_path: str, output_path: str) -> str:
        """Chuyen doi anh sang anh den trang (grayscale)."""
        src = os.path.abspath(os.path.expanduser(input_path))
        dst = os.path.abspath(os.path.expanduser(output_path))
        with Image.open(src) as img:
            img.convert("L").save(dst)
        return f"Da chuyen anh den trang: {dst}"

    @mcp.tool()
    def pc_flip_image(input_path: str, output_path: str, direction: str = "horizontal") -> str:
        """Lat anh theo chieu ngang ('horizontal') hoac doc ('vertical')."""
        src = os.path.abspath(os.path.expanduser(input_path))
        dst = os.path.abspath(os.path.expanduser(output_path))
        with Image.open(src) as img:
            mode = Image.Transpose.FLIP_TOP_BOTTOM if direction.lower() == "vertical" else Image.Transpose.FLIP_LEFT_RIGHT
            img.transpose(mode).save(dst)
        return f"Da lat anh ({direction}): {dst}"

    @mcp.tool()
    def pc_merge_pdfs(pdf_paths: list[str], output_pdf: str) -> dict:
        """Gop nhieu file PDF thanh 1 file PDF duy nhat."""
        if not pdf_paths:
            raise ValueError("Danh sach pdf_paths khong duoc de trong.")
        dst = os.path.abspath(os.path.expanduser(output_pdf))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        writer = PdfWriter()
        total_pages = 0
        for p in pdf_paths:
            full = os.path.abspath(os.path.expanduser(p))
            reader = PdfReader(full)
            for page in reader.pages:
                writer.add_page(page)
                total_pages += 1
        with open(dst, "wb") as f:
            writer.write(f)
        return {"output_pdf": dst, "merged_files": len(pdf_paths), "total_pages": total_pages}

    @mcp.tool()
    def pc_get_pdf_metadata(pdf_path: str) -> dict:
        """Xem so trang, tieu de, tac gia va metadata cua file PDF."""
        target = os.path.abspath(os.path.expanduser(pdf_path))
        reader = PdfReader(target)
        meta = reader.metadata or {}
        return {
            "path": target,
            "page_count": len(reader.pages),
            "title": str(meta.get("/Title", "")),
            "author": str(meta.get("/Author", "")),
            "creator": str(meta.get("/Creator", "")),
        }

    @mcp.tool()
    def pc_split_pdf_pages(pdf_path: str, start_page: int, end_page: int, output_pdf: str) -> dict:
        """Tach mot khoang trang (1-based) tu file PDF ra mot file PDF moi."""
        src = os.path.abspath(os.path.expanduser(pdf_path))
        dst = os.path.abspath(os.path.expanduser(output_pdf))
        reader = PdfReader(src)
        s = max(1, start_page)
        e = min(len(reader.pages), end_page)
        if s > e:
            raise ValueError("Khoang trang khong hop le.")
        writer = PdfWriter()
        for idx in range(s - 1, e):
            writer.add_page(reader.pages[idx])
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(dst, "wb") as f:
            writer.write(f)
        return {"output_pdf": dst, "pages_extracted": e - s + 1}

    @mcp.tool()
    def pc_list_excel_sheets(xlsx_path: str) -> list[dict]:
        """Liet ke ten tat ca sheet, so dong va so cot cua file Excel (.xlsx)."""
        target = os.path.abspath(os.path.expanduser(xlsx_path))
        wb = load_workbook(target, read_only=True, data_only=True)
        try:
            return [
                {"sheet": name, "max_row": wb[name].max_row, "max_column": wb[name].max_column}
                for name in wb.sheetnames
            ]
        finally:
            wb.close()

    @mcp.tool()
    def pc_excel_to_csv(xlsx_path: str, csv_path: str, sheet_name: str = "") -> str:
        """Chuyen 1 sheet trong file Excel (.xlsx) sang file CSV."""
        src = os.path.abspath(os.path.expanduser(xlsx_path))
        dst = os.path.abspath(os.path.expanduser(csv_path))
        wb = load_workbook(src, read_only=True, data_only=True)
        try:
            ws = wb[sheet_name] if sheet_name and sheet_name in wb.sheetnames else wb.active
            parent = os.path.dirname(dst)
            if parent:
                os.makedirs(parent, exist_ok=True)
            row_count = 0
            with open(dst, "w", encoding="utf-8", newline="") as f:
                writer = csv.writer(f)
                for row in ws.iter_rows(values_only=True):
                    writer.writerow(["" if v is None else v for v in row])
                    row_count += 1
        finally:
            wb.close()
        return f"Da xuat {row_count} dong tu Excel sang CSV: {dst}"

    @mcp.tool()
    def pc_csv_to_excel(csv_path: str, xlsx_path: str, sheet_name: str = "Sheet1") -> str:
        """Chuyen file CSV sang file Excel (.xlsx)."""
        src = os.path.abspath(os.path.expanduser(csv_path))
        dst = os.path.abspath(os.path.expanduser(xlsx_path))
        wb = Workbook()
        ws = wb.active
        ws.title = sheet_name[:31] or "Sheet1"
        row_count = 0
        with open(src, "r", encoding="utf-8", errors="replace", newline="") as f:
            for row in csv.reader(f):
                ws.append(row)
                row_count += 1
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        wb.save(dst)
        return f"Da chuyen {row_count} dong tu CSV sang Excel: {dst}"

    @mcp.tool()
    def pc_create_word_doc(output_docx: str, title: str, paragraphs: list[str]) -> str:
        """Tao file Word (.docx) moi tu tieu de va danh sach cac doan van ban."""
        dst = os.path.abspath(os.path.expanduser(output_docx))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        doc = Document()
        if title:
            doc.add_heading(title, level=1)
        for p in paragraphs:
            doc.add_paragraph(p)
        doc.save(dst)
        return f"Da tao file Word: {dst} ({len(paragraphs)} doan van)."

    @mcp.tool()
    def pc_get_temp_dir_size() -> dict:
        """Kiem tra dung luong thu muc tam (%TEMP%) hien tai tren Windows."""
        tmp = tempfile.gettempdir()
        total = 0
        files = 0
        for curr, _, fnames in os.walk(tmp):
            for name in fnames:
                files += 1
                try:
                    total += os.path.getsize(os.path.join(curr, name))
                except OSError:
                    continue
        return {
            "temp_dir": tmp,
            "file_count": files,
            "size_mb": round(total / (1024**2), 2),
        }
