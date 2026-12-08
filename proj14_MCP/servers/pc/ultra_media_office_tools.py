import csv
import math
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFilter, ImageOps


def _p(path: str) -> Path:
    return Path(path).expanduser().resolve()


def register_ultra_media_office_tools(mcp):
    @mcp.tool()
    def pc_med3_img_aspect_crop(input_path: str, output_path: str, ratio_w: int = 16, ratio_h: int = 9) -> dict[str, Any]:
        """Cat anh giua trung tam theo ty le khung hinh (VD: 16:9, 4:3, 1:1)."""
        with Image.open(_p(input_path)) as im:
            w, h = im.size
            target = ratio_w / max(1, ratio_h)
            cur = w / max(1, h)
            if cur > target:
                nw = int(h * target)
                box = ((w - nw) // 2, 0, (w + nw) // 2, h)
            else:
                nh = int(w / target)
                box = (0, (h - nh) // 2, w, (h + nh) // 2)
            out = im.crop(box)
            out.save(_p(output_path))
            return {"output": output_path, "size": list(out.size)}

    @mcp.tool()
    def pc_med3_img_rounded_corners(input_path: str, output_png: str, radius: int = 24) -> dict[str, Any]:
        """Bo tron 4 goc cua anh va luu ra PNG nen trong suot."""
        with Image.open(_p(input_path)) as im:
            rgba = im.convert("RGBA")
            mask = Image.new("L", rgba.size, 0)
            ImageDraw.Draw(mask).rounded_rectangle([(0, 0), rgba.size], radius=radius, fill=255)
            rgba.putalpha(mask)
            rgba.save(_p(output_png))
            return {"output": output_png, "radius": radius}

    @mcp.tool()
    def pc_med3_img_circle_avatar(input_path: str, output_png: str, size: int = 256) -> dict[str, Any]:
        """Cat anh thanh avatar hinh tron PNG kich thuoc size x size."""
        with Image.open(_p(input_path)) as im:
            sq = ImageOps.fit(im.convert("RGBA"), (size, size))
            mask = Image.new("L", (size, size), 0)
            ImageDraw.Draw(mask).ellipse((0, 0, size, size), fill=255)
            sq.putalpha(mask)
            sq.save(_p(output_png))
            return {"output": output_png, "size": [size, size]}

    @mcp.tool()
    def pc_med3_img_to_ico_favicon(input_path: str, output_ico: str) -> dict[str, Any]:
        """Chuyen anh sang file favicon .ico da kich thuoc (16, 32, 48, 64)."""
        with Image.open(_p(input_path)) as im:
            im.convert("RGBA").save(_p(output_ico), format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
        return {"output": output_ico, "sizes": [16, 32, 48, 64]}

    @mcp.tool()
    def pc_med3_img_to_webp(input_path: str, output_webp: str, quality: int = 82) -> dict[str, Any]:
        """Chuyen doi va nen anh sang dinh dang WebP toi uu dung luong web."""
        src, dst = _p(input_path), _p(output_webp)
        with Image.open(src) as im:
            im.save(dst, format="WEBP", quality=max(10, min(quality, 100)))
        return {"output": str(dst), "orig_kb": round(src.stat().st_size / 1024, 1), "webp_kb": round(dst.stat().st_size / 1024, 1)}

    @mcp.tool()
    def pc_med3_img_batch_to_webp(input_dir: str, output_dir: str, quality: int = 80) -> dict[str, Any]:
        """Chuyen doi hang loat anh PNG/JPG trong thu muc sang WebP."""
        src, dst = _p(input_dir), _p(output_dir)
        dst.mkdir(parents=True, exist_ok=True)
        cnt = 0
        for f in src.iterdir():
            if f.suffix.lower() in {".png", ".jpg", ".jpeg"}:
                with Image.open(f) as im:
                    im.save(dst / f"{f.stem}.webp", format="WEBP", quality=quality)
                    cnt += 1
        return {"converted": cnt, "output_dir": str(dst)}

    @mcp.tool()
    def pc_med3_img_sepia(input_path: str, output_path: str) -> dict[str, str]:
        """Ap dung bo loc mau Sepia co dien cho anh."""
        with Image.open(_p(input_path)) as im:
            rgb = im.convert("RGB")
            px = [(min(255, int(r * 0.393 + g * 0.769 + b * 0.189)), min(255, int(r * 0.349 + g * 0.686 + b * 0.168)), min(255, int(r * 0.272 + g * 0.534 + b * 0.131))) for r, g, b in rgb.getdata()]
            rgb.putdata(px)
            rgb.save(_p(output_path))
        return {"output": output_path, "filter": "sepia"}

    @mcp.tool()
    def pc_med3_img_emboss(input_path: str, output_path: str) -> dict[str, str]:
        """Ap dung hieu ung dap noi (EMBOSS) cho anh."""
        with Image.open(_p(input_path)) as im:
            im.filter(ImageFilter.EMBOSS).save(_p(output_path))
        return {"output": output_path, "filter": "emboss"}

    @mcp.tool()
    def pc_med3_img_contour(input_path: str, output_path: str) -> dict[str, str]:
        """Ap dung bo loc ve net vien (CONTOUR) cho anh."""
        with Image.open(_p(input_path)) as im:
            im.filter(ImageFilter.CONTOUR).save(_p(output_path))
        return {"output": output_path, "filter": "contour"}

    @mcp.tool()
    def pc_med3_img_posterize(input_path: str, output_path: str, bits: int = 4) -> dict[str, Any]:
        """Giam so bit mau (Posterize) tao phong cach do hoa nghe thuat."""
        with Image.open(_p(input_path)) as im:
            ImageOps.posterize(im.convert("RGB"), max(1, min(bits, 8))).save(_p(output_path))
        return {"output": output_path, "bits": bits}

    @mcp.tool()
    def pc_med3_img_solarize(input_path: str, output_path: str, threshold: int = 128) -> dict[str, Any]:
        """Ap dung hieu ung Solarize len anh."""
        with Image.open(_p(input_path)) as im:
            ImageOps.solarize(im.convert("RGB"), threshold=threshold).save(_p(output_path))
        return {"output": output_path, "threshold": threshold}

    @mcp.tool()
    def pc_med3_img_equalize_hist(input_path: str, output_path: str) -> dict[str, str]:
        """Can bang luoc do mau (Histogram Equalization) cho anh thieu sang."""
        with Image.open(_p(input_path)) as im:
            ImageOps.equalize(im.convert("RGB")).save(_p(output_path))
        return {"output": output_path, "status": "equalized"}

    @mcp.tool()
    def pc_med3_img_pad_to_size(input_path: str, output_path: str, width: int = 1200, height: int = 630, bg_color: str = "#ffffff") -> dict[str, Any]:
        """Dat anh vao giua khung kich thuoc co dinh (VD: 1200x630 OpenGraph) khong bi cat."""
        with Image.open(_p(input_path)) as im:
            out = ImageOps.pad(im.convert("RGB"), (width, height), color=bg_color)
            out.save(_p(output_path))
        return {"output": output_path, "size": [width, height]}

    @mcp.tool()
    def pc_med3_img_fit_cover(input_path: str, output_path: str, width: int = 1200, height: int = 630) -> dict[str, Any]:
        """Resize & crop anh phu kin dung kich thuoc width x height (object-fit: cover)."""
        with Image.open(_p(input_path)) as im:
            ImageOps.fit(im.convert("RGB"), (width, height)).save(_p(output_path))
        return {"output": output_path, "size": [width, height]}

    @mcp.tool()
    def pc_med3_img_check_alpha_transparency(input_path: str) -> dict[str, Any]:
        """Kiem tra xem file anh co kenh trong suot (Alpha) hay khong."""
        with Image.open(_p(input_path)) as im:
            return {"mode": im.mode, "has_alpha": "A" in im.getbands(), "size": list(im.size), "format": im.format}

    @mcp.tool()
    def pc_med3_img_mirror_horizontal(input_path: str, output_path: str) -> dict[str, str]:
        """Lat guong anh theo chieu ngang."""
        with Image.open(_p(input_path)) as im:
            ImageOps.mirror(im).save(_p(output_path))
        return {"output": output_path, "status": "mirrored"}

    @mcp.tool()
    def pc_med3_img_flip_vertical(input_path: str, output_path: str) -> dict[str, str]:
        """Lat anh theo chieu doc."""
        with Image.open(_p(input_path)) as im:
            ImageOps.flip(im).save(_p(output_path))
        return {"output": output_path, "status": "flipped"}

    @mcp.tool()
    def pc_med3_img_generate_og_banner(output_path: str, title: str, subtitle: str = "", bg_color: str = "#0f172a") -> dict[str, Any]:
        """Tao anh bia OpenGraph 1200x630 don gian kem tieu de cho chia se mang xa hoi."""
        im = Image.new("RGB", (1200, 630), bg_color)
        d = ImageDraw.Draw(im)
        d.rectangle([(48, 48), (1152, 582)], outline="#334155", width=3)
        d.text((90, 220), title[:60], fill="#f8fafc")
        if subtitle:
            d.text((90, 290), subtitle[:90], fill="#94a3b8")
        im.save(_p(output_path))
        return {"output": output_path, "size": [1200, 630]}

    @mcp.tool()
    def pc_med3_img_compare_dimensions_dir(directory: str) -> list[dict[str, Any]]:
        """Liet ke kich thuoc va ty le cua tat ca anh trong 1 thu muc."""
        out = []
        for f in sorted(_p(directory).iterdir()):
            if f.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".gif"}:
                try:
                    with Image.open(f) as im:
                        out.append({"name": f.name, "w": im.width, "h": im.height, "ratio": round(im.width / max(1, im.height), 2)})
                except Exception:
                    pass
        return out[:50]

    @mcp.tool()
    def pc_med3_img_pixel_color_at(input_path: str, x: int, y: int) -> dict[str, Any]:
        """Lay ma mau RGB va HEX tai toa do pixel (x, y) cua anh."""
        with Image.open(_p(input_path)) as im:
            rgb = im.convert("RGB")
            r, g, b = rgb.getpixel((max(0, min(x, rgb.width - 1)), max(0, min(y, rgb.height - 1))))
            return {"x": x, "y": y, "rgb": [r, g, b], "hex": f"#{r:02x}{g:02x}{b:02x}"}

    @mcp.tool()
    def pc_med3_pdf_extract_range_to_pdf(pdf_path: str, output_pdf: str, start_page: int, end_page: int) -> dict[str, Any]:
        """Tach khoang trang [start_page, end_page] (1-indexed) thanh file PDF moi."""
        from pypdf import PdfReader, PdfWriter
        r = PdfReader(str(_p(pdf_path)))
        w = PdfWriter()
        s, e = max(1, start_page) - 1, min(len(r.pages), end_page)
        for i in range(s, e):
            w.add_page(r.pages[i])
        with open(_p(output_pdf), "wb") as f:
            w.write(f)
        return {"output_pdf": output_pdf, "pages_exported": max(0, e - s)}

    @mcp.tool()
    def pc_med3_pdf_split_every_n_pages(pdf_path: str, n_pages: int = 5, output_dir: str = "") -> dict[str, Any]:
        """Chia file PDF lon thanh nhieu file nho moi file N trang."""
        from pypdf import PdfReader, PdfWriter
        src = _p(pdf_path)
        odir = _p(output_dir) if output_dir else src.parent
        odir.mkdir(parents=True, exist_ok=True)
        r = PdfReader(str(src))
        step = max(1, n_pages)
        files = []
        for i in range(0, len(r.pages), step):
            w = PdfWriter()
            for p in r.pages[i : i + step]:
                w.add_page(p)
            out = odir / f"{src.stem}_p{i+1}_to_{min(len(r.pages), i+step)}.pdf"
            with open(out, "wb") as f:
                w.write(f)
            files.append(str(out))
        return {"created_files": len(files), "files": files[:30]}

    @mcp.tool()
    def pc_med3_pdf_reorder_pages(pdf_path: str, output_pdf: str, page_order: list[int]) -> dict[str, Any]:
        """Sap xep lai thu tu trang PDF theo danh sach so trang 1-indexed (VD: [3, 1, 2])."""
        from pypdf import PdfReader, PdfWriter
        r = PdfReader(str(_p(pdf_path)))
        w = PdfWriter()
        for pno in page_order:
            if 1 <= pno <= len(r.pages):
                w.add_page(r.pages[pno - 1])
        with open(_p(output_pdf), "wb") as f:
            w.write(f)
        return {"output_pdf": output_pdf, "pages": len(w.pages)}

    @mcp.tool()
    def pc_med3_pdf_detect_blank_text_pages(pdf_path: str) -> list[int]:
        """Phat hien cac trang PDF khong co van ban (trang trong hoac trang scan anh)."""
        from pypdf import PdfReader
        r = PdfReader(str(_p(pdf_path)))
        return [i for i, p in enumerate(r.pages, 1) if not (p.extract_text() or "").strip()]

    @mcp.tool()
    def pc_med3_pdf_list_bookmarks(pdf_path: str) -> list[str]:
        """Liet ke muc luc (outline/bookmarks) cua file PDF."""
        from pypdf import PdfReader
        r = PdfReader(str(_p(pdf_path)))
        titles = []
        def walk(items):
            for it in items:
                if isinstance(it, list):
                    walk(it)
                elif hasattr(it, "title"):
                    titles.append(str(it.title))
        try:
            walk(r.outline)
        except Exception:
            pass
        return titles[:80]

    @mcp.tool()
    def pc_med3_pdf_set_metadata(pdf_path: str, output_pdf: str, title: str = "", author: str = "") -> dict[str, str]:
        """Cap nhat metadata (Title, Author) cua file PDF va luu ra file moi."""
        from pypdf import PdfReader, PdfWriter
        r = PdfReader(str(_p(pdf_path)))
        w = PdfWriter()
        for p in r.pages:
            w.add_page(p)
        meta = {}
        if title:
            meta["/Title"] = title
        if author:
            meta["/Author"] = author
        w.add_metadata(meta)
        with open(_p(output_pdf), "wb") as f:
            w.write(f)
        return {"output_pdf": output_pdf, "status": "metadata_updated"}

    @mcp.tool()
    def pc_med3_pdf_word_count_per_page(pdf_path: str, limit: int = 30) -> list[dict[str, int]]:
        """Dem so tu cua tung trang trong file PDF."""
        from pypdf import PdfReader
        r = PdfReader(str(_p(pdf_path)))
        return [{"page": i, "words": len((p.extract_text() or "").split())} for i, p in enumerate(r.pages[:limit], 1)]

    @mcp.tool()
    def pc_med3_pdf_merge_directory(input_dir: str, output_pdf: str) -> dict[str, Any]:
        """Gop tat ca file .pdf trong 1 thu muc (theo thu tu ten) thanh 1 file PDF."""
        from pypdf import PdfReader, PdfWriter
        w = PdfWriter()
        pdfs = sorted(_p(input_dir).glob("*.pdf"))
        for fp in pdfs:
            for p in PdfReader(str(fp)).pages:
                w.add_page(p)
        with open(_p(output_pdf), "wb") as f:
            w.write(f)
        return {"merged_pdfs": len(pdfs), "total_pages": len(w.pages), "output_pdf": output_pdf}

    @mcp.tool()
    def pc_med3_pdf_decrypt_copy(pdf_path: str, output_pdf: str, password: str) -> dict[str, Any]:
        """Mo khoa va luu ban sao PDF khong con mat khau."""
        from pypdf import PdfReader, PdfWriter
        r = PdfReader(str(_p(pdf_path)))
        if r.is_encrypted:
            r.decrypt(password)
        w = PdfWriter()
        for p in r.pages:
            w.add_page(p)
        with open(_p(output_pdf), "wb") as f:
            w.write(f)
        return {"output_pdf": output_pdf, "pages": len(w.pages)}

    @mcp.tool()
    def pc_med3_pdf_interleave_two(pdf_a: str, pdf_b: str, output_pdf: str) -> dict[str, Any]:
        """Dan xen trang tu 2 file PDF (A1, B1, A2, B2...) cho tai lieu scan 2 mat."""
        from pypdf import PdfReader, PdfWriter
        ra, rb = PdfReader(str(_p(pdf_a))), PdfReader(str(_p(pdf_b)))
        w = PdfWriter()
        for i in range(max(len(ra.pages), len(rb.pages))):
            if i < len(ra.pages):
                w.add_page(ra.pages[i])
            if i < len(rb.pages):
                w.add_page(rb.pages[i])
        with open(_p(output_pdf), "wb") as f:
            w.write(f)
        return {"output_pdf": output_pdf, "total_pages": len(w.pages)}

    @mcp.tool()
    def pc_med3_docx_create_structured_report(output_docx: str, title: str, sections: list[dict[str, str]]) -> dict[str, Any]:
        """Tao file Word (.docx) bao cao co tieu de va cac muc {heading, body}."""
        from docx import Document
        doc = Document()
        doc.add_heading(title, level=0)
        for sec in sections:
            doc.add_heading(sec.get("heading", "Section"), level=1)
            doc.add_paragraph(sec.get("body", ""))
        doc.save(str(_p(output_docx)))
        return {"output_docx": output_docx, "sections": len(sections)}

    @mcp.tool()
    def pc_med3_docx_add_bullet_list(docx_path: str, items: list[str]) -> dict[str, Any]:
        """Them danh sach gach dau dong (List Bullet) vao cuoi file Word (.docx)."""
        from docx import Document
        doc = Document(str(_p(docx_path)))
        for it in items:
            doc.add_paragraph(it, style="List Bullet")
        doc.save(str(_p(docx_path)))
        return {"docx_path": docx_path, "added_items": len(items)}

    @mcp.tool()
    def pc_med3_docx_add_page_break(docx_path: str) -> dict[str, str]:
        """Chen ngat trang (Page Break) vao cuoi file Word (.docx)."""
        from docx import Document
        doc = Document(str(_p(docx_path)))
        doc.add_page_break()
        doc.save(str(_p(docx_path)))
        return {"docx_path": docx_path, "status": "page_break_added"}

    @mcp.tool()
    def pc_med3_docx_merge_files(docx_paths: list[str], output_docx: str) -> dict[str, Any]:
        """Gop van ban tu nhieu file Word (.docx) thanh 1 file duy nhat."""
        from docx import Document
        out = Document()
        for idx, dp in enumerate(docx_paths):
            if idx > 0:
                out.add_page_break()
            src = Document(str(_p(dp)))
            for p in src.paragraphs:
                if p.text.strip():
                    out.add_paragraph(p.text)
        out.save(str(_p(output_docx)))
        return {"merged_files": len(docx_paths), "output_docx": output_docx}

    @mcp.tool()
    def pc_med3_docx_extract_emails(docx_path: str) -> list[str]:
        """Trich xuat danh sach email duy nhat trong file Word (.docx)."""
        import re
        from docx import Document
        doc = Document(str(_p(docx_path)))
        txt = "\n".join(p.text for p in doc.paragraphs)
        return sorted(set(re.findall(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", txt)))

    @mcp.tool()
    def pc_med3_docx_to_txt_file(docx_path: str, output_txt: str) -> dict[str, Any]:
        """Xuat toan bo van ban cua file Word (.docx) sang .txt."""
        from docx import Document
        doc = Document(str(_p(docx_path)))
        txt = "\n".join(p.text for p in doc.paragraphs)
        _p(output_txt).write_text(txt, encoding="utf-8")
        return {"output_txt": output_txt, "chars": len(txt)}

    @mcp.tool()
    def pc_med3_docx_properties_read(docx_path: str) -> dict[str, Any]:
        """Doc thuoc tinh core properties (author, title, created, modified) cua file Word."""
        from docx import Document
        cp = Document(str(_p(docx_path))).core_properties
        return {"author": cp.author, "title": cp.title, "subject": cp.subject, "created": str(cp.created), "modified": str(cp.modified)}

    @mcp.tool()
    def pc_med3_xlsx_csv_to_styled_xlsx(csv_path: str, output_xlsx: str, sheet_name: str = "Data") -> dict[str, Any]:
        """Chuyen file CSV sang Excel (.xlsx) co to mau header, in dam va tu dong can do rong cot."""
        import openpyxl
        from openpyxl.styles import Font, PatternFill
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = sheet_name
        with open(_p(csv_path), "r", encoding="utf-8-sig", newline="") as f:
            rows = list(csv.reader(f))
        for r_i, row in enumerate(rows, 1):
            ws.append(row)
            if r_i == 1:
                for c_i in range(1, len(row) + 1):
                    cell = ws.cell(row=1, column=c_i)
                    cell.font = Font(bold=True, color="FFFFFF")
                    cell.fill = PatternFill("solid", fgColor="1E293B")
        ws.freeze_panes = "A2"
        wb.save(str(_p(output_xlsx)))
        return {"output_xlsx": output_xlsx, "rows": len(rows)}

    @mcp.tool()
    def pc_med3_xlsx_compare_two_sheets(xlsx_a: str, xlsx_b: str, sheet_name: str = "") -> dict[str, Any]:
        """So sanh tung o giua 2 file Excel (.xlsx) va liet ke cac o khac nhau."""
        import openpyxl
        wba = openpyxl.load_workbook(str(_p(xlsx_a)), data_only=True)
        wbb = openpyxl.load_workbook(str(_p(xlsx_b)), data_only=True)
        sa = wba[sheet_name] if sheet_name else wba.active
        sb = wbb[sheet_name] if sheet_name else wbb.active
        diffs = []
        for r in range(1, max(sa.max_row, sb.max_row) + 1):
            for c in range(1, max(sa.max_column, sb.max_column) + 1):
                va, vb = sa.cell(r, c).value, sb.cell(r, c).value
                if va != vb:
                    diffs.append({"row": r, "col": c, "a": str(va), "b": str(vb)})
                    if len(diffs) >= 50:
                        wba.close(); wbb.close()
                        return {"diff_count_capped": len(diffs), "diffs": diffs}
        wba.close(); wbb.close()
        return {"diff_count": len(diffs), "diffs": diffs}

    @mcp.tool()
    def pc_med3_xlsx_column_sum_avg(xlsx_path: str, col_index: int = 1, sheet_name: str = "") -> dict[str, Any]:
        """Tinh tong, trung binh, min, max cho 1 cot so (1-indexed) trong file Excel."""
        import openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)), read_only=True, data_only=True)
        ws = wb[sheet_name] if sheet_name else wb.active
        nums = []
        for row in ws.iter_rows(min_row=2, min_col=col_index, max_col=col_index, values_only=True):
            if isinstance(row[0], (int, float)):
                nums.append(float(row[0]))
        wb.close()
        if not nums:
            return {"count": 0}
        return {"count": len(nums), "sum": round(sum(nums), 4), "avg": round(sum(nums) / len(nums), 4), "min": min(nums), "max": max(nums)}

    @mcp.tool()
    def pc_med3_xlsx_find_replace_all(xlsx_path: str, output_xlsx: str, find_text: str, replace_text: str) -> dict[str, Any]:
        """Tim va thay the chuoi tren toan bo cac sheet cua file Excel."""
        import openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)))
        cnt = 0
        for ws in wb.worksheets:
            for row in ws.iter_rows():
                for cell in row:
                    if isinstance(cell.value, str) and find_text in cell.value:
                        cell.value = cell.value.replace(find_text, replace_text)
                        cnt += 1
        wb.save(str(_p(output_xlsx)))
        return {"output_xlsx": output_xlsx, "cells_modified": cnt}

    @mcp.tool()
    def pc_med3_xlsx_export_all_sheets_csv(xlsx_path: str, output_dir: str) -> dict[str, Any]:
        """Xuat tat ca cac sheet trong 1 file Excel thanh cac file .csv rieng biet."""
        import openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)), read_only=True, data_only=True)
        odir = _p(output_dir)
        odir.mkdir(parents=True, exist_ok=True)
        files = []
        for sname in wb.sheetnames:
            ws = wb[sname]
            out = odir / f"{sname}.csv"
            with open(out, "w", encoding="utf-8", newline="") as f:
                w = csv.writer(f)
                for row in ws.iter_rows(values_only=True):
                    w.writerow(["" if v is None else v for v in row])
            files.append(str(out))
        wb.close()
        return {"exported": len(files), "files": files}

    @mcp.tool()
    def pc_med3_xlsx_sheet_to_html_table(xlsx_path: str, sheet_name: str = "", max_rows: int = 30) -> str:
        """Chuyen N dong dau cua mot sheet Excel sang ma HTML <table>."""
        import html, openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)), read_only=True, data_only=True)
        ws = wb[sheet_name] if sheet_name else wb.active
        rows = [list(r) for _, r in zip(range(max_rows), ws.iter_rows(values_only=True))]
        wb.close()
        if not rows:
            return "<table></table>"
        trs = []
        for i, r in enumerate(rows):
            tag = "th" if i == 0 else "td"
            trs.append("<tr>" + "".join(f"<{tag}>{html.escape(str(c if c is not None else ''))}</{tag}>" for c in r) + "</tr>")
        return "<table>" + "".join(trs) + "</table>"

    @mcp.tool()
    def pc_med3_xlsx_count_empty_cells(xlsx_path: str, sheet_name: str = "") -> dict[str, int]:
        """Dem so o trong so voi so o co du lieu trong sheet Excel."""
        import openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)), read_only=True, data_only=True)
        ws = wb[sheet_name] if sheet_name else wb.active
        empty, filled = 0, 0
        for row in ws.iter_rows(values_only=True):
            for v in row:
                if v is None or str(v).strip() == "":
                    empty += 1
                else:
                    filled += 1
        wb.close()
        return {"filled": filled, "empty": empty}

    @mcp.tool()
    def pc_med3_xlsx_list_named_ranges(xlsx_path: str) -> list[str]:
        """Liet ke cac Named Ranges (defined_names) trong file Excel."""
        import openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)), read_only=True)
        names = list(wb.defined_names.keys())
        wb.close()
        return names[:50]

    @mcp.tool()
    def pc_med3_xlsx_add_summary_sheet(xlsx_path: str, output_xlsx: str) -> dict[str, Any]:
        """Them 1 sheet 'Summary' thong ke so dong/cot cua moi sheet khac trong workbook."""
        import openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)))
        if "Summary" in wb.sheetnames:
            del wb["Summary"]
        ws = wb.create_sheet("Summary", 0)
        ws.append(["Sheet", "Rows", "Columns"])
        for name in wb.sheetnames[1:]:
            s = wb[name]
            ws.append([name, s.max_row, s.max_column])
        wb.save(str(_p(output_xlsx)))
        return {"output_xlsx": output_xlsx, "sheets_summarized": len(wb.sheetnames) - 1}

    @mcp.tool()
    def pc_med3_svg_to_html_preview(svg_path: str, output_html: str) -> dict[str, str]:
        """Boi 1 file SVG vao trang HTML can giua de xem truoc trong trinh duyet."""
        svg = _p(svg_path).read_text(encoding="utf-8", errors="replace")
        _p(output_html).write_text(f"<!doctype html><html><body style='display:grid;place-items:center;min-height:100vh;margin:0;background:#f8fafc'>{svg}</body></html>", encoding="utf-8")
        return {"output_html": output_html}

    @mcp.tool()
    def pc_med3_calc_image_aspect_and_megapixels(width: int, height: int) -> dict[str, Any]:
        """Tinh so Megapixel va ty le toi gian cua anh."""
        g = math.gcd(max(1, width), max(1, height))
        return {"megapixels": round((width * height) / 1_000_000, 2), "aspect_ratio": f"{width // g}:{height // g}"}

    @mcp.tool()
    def pc_med3_markdown_to_basic_html_file(md_path: str, output_html: str) -> dict[str, str]:
        """Chuyen doi file Markdown sang HTML co ban (heading, list, paragraph)."""
        import html, re
        lines = _p(md_path).read_text(encoding="utf-8", errors="replace").splitlines()
        body = []
        for ln in lines:
            s = ln.strip()
            if s.startswith("### "):
                body.append(f"<h3>{html.escape(s[4:])}</h3>")
            elif s.startswith("## "):
                body.append(f"<h2>{html.escape(s[3:])}</h2>")
            elif s.startswith("# "):
                body.append(f"<h1>{html.escape(s[2:])}</h1>")
            elif s.startswith("- "):
                body.append(f"<li>{html.escape(s[2:])}</li>")
            elif s:
                body.append(f"<p>{html.escape(s)}</p>")
        _p(output_html).write_text("<!doctype html><html><head><meta charset='utf-8'></head><body style='max-width:800px;margin:2rem auto;font-family:sans-serif;line-height:1.6'>" + "\n".join(body) + "</body></html>", encoding="utf-8")
        return {"output_html": output_html}

    @mcp.tool()
    def pc_med3_batch_count_pdf_pages_dir(directory: str) -> dict[str, Any]:
        """Dem tong so trang cua tat ca file PDF trong mot thu muc."""
        from pypdf import PdfReader
        details = []
        total = 0
        for fp in sorted(_p(directory).glob("*.pdf")):
            try:
                n = len(PdfReader(str(fp)).pages)
                details.append({"file": fp.name, "pages": n})
                total += n
            except Exception:
                pass
        return {"pdf_count": len(details), "total_pages": total, "files": details[:40]}
