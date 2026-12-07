import json
import os
import re
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps


def _p(path: str) -> Path:
    return Path(path).expanduser().resolve()


def register_pro_media_doc_tools(mcp):
    @mcp.tool()
    def pc_doc2_image_thumbnail(input_path: str, output_path: str, max_size: int = 256) -> dict[str, Any]:
        """Tao anh thumbnail giu dung ty le khung hinh."""
        with Image.open(_p(input_path)) as im:
            im.thumbnail((max_size, max_size))
            im.save(_p(output_path))
            return {"output": output_path, "size": list(im.size)}

    @mcp.tool()
    def pc_doc2_image_brightness(input_path: str, output_path: str, factor: float = 1.2) -> dict[str, Any]:
        """Dieu chinh do sang anh (factor > 1 sang hon, < 1 toi hon)."""
        with Image.open(_p(input_path)) as im:
            out = ImageEnhance.Brightness(im).enhance(factor)
            out.save(_p(output_path))
        return {"output": output_path, "factor": factor}

    @mcp.tool()
    def pc_doc2_image_contrast(input_path: str, output_path: str, factor: float = 1.25) -> dict[str, Any]:
        """Dieu chinh do tuong phan anh."""
        with Image.open(_p(input_path)) as im:
            out = ImageEnhance.Contrast(im).enhance(factor)
            out.save(_p(output_path))
        return {"output": output_path, "factor": factor}

    @mcp.tool()
    def pc_doc2_image_saturation(input_path: str, output_path: str, factor: float = 1.3) -> dict[str, Any]:
        """Dieu chinh do bao hoa mau sac (Color) cua anh."""
        with Image.open(_p(input_path)) as im:
            out = ImageEnhance.Color(im).enhance(factor)
            out.save(_p(output_path))
        return {"output": output_path, "factor": factor}

    @mcp.tool()
    def pc_doc2_image_sharpness(input_path: str, output_path: str, factor: float = 1.5) -> dict[str, Any]:
        """Tang hoac giam do sac net cua anh."""
        with Image.open(_p(input_path)) as im:
            out = ImageEnhance.Sharpness(im).enhance(factor)
            out.save(_p(output_path))
        return {"output": output_path, "factor": factor}

    @mcp.tool()
    def pc_doc2_image_gaussian_blur(input_path: str, output_path: str, radius: float = 2.0) -> dict[str, Any]:
        """Lam mo anh bang Gaussian Blur."""
        with Image.open(_p(input_path)) as im:
            im.filter(ImageFilter.GaussianBlur(radius=radius)).save(_p(output_path))
        return {"output": output_path, "radius": radius}

    @mcp.tool()
    def pc_doc2_image_edge_detect(input_path: str, output_path: str) -> dict[str, str]:
        """Ap dung bo loc tim bien (FIND_EDGES) len anh."""
        with Image.open(_p(input_path)) as im:
            im.filter(ImageFilter.FIND_EDGES).save(_p(output_path))
        return {"output": output_path, "filter": "FIND_EDGES"}

    @mcp.tool()
    def pc_doc2_image_invert_colors(input_path: str, output_path: str) -> dict[str, str]:
        """Dao nguoc mau sac anh (Negative)."""
        with Image.open(_p(input_path)) as im:
            ImageOps.invert(im.convert("RGB")).save(_p(output_path))
        return {"output": output_path, "status": "inverted"}

    @mcp.tool()
    def pc_doc2_image_autocontrast(input_path: str, output_path: str, cutoff: int = 1) -> dict[str, Any]:
        """Can bang tuong phan tu dong cho anh."""
        with Image.open(_p(input_path)) as im:
            ImageOps.autocontrast(im.convert("RGB"), cutoff=cutoff).save(_p(output_path))
        return {"output": output_path, "cutoff": cutoff}

    @mcp.tool()
    def pc_doc2_image_add_border(input_path: str, output_path: str, border_px: int = 20, color: str = "#ffffff") -> dict[str, Any]:
        """Them khung vien mau quanh anh."""
        with Image.open(_p(input_path)) as im:
            out = ImageOps.expand(im, border=border_px, fill=color)
            out.save(_p(output_path))
            return {"output": output_path, "new_size": list(out.size)}

    @mcp.tool()
    def pc_doc2_image_add_text_watermark(input_path: str, output_path: str, text: str, x: int = 20, y: int = 20, color: str = "#ffffff") -> dict[str, Any]:
        """Chen chu watermark don gian len anh tai toa do (x, y)."""
        with Image.open(_p(input_path)) as im:
            out = im.convert("RGB")
            draw = ImageDraw.Draw(out)
            draw.text((x, y), text, fill=color)
            out.save(_p(output_path))
        return {"output": output_path, "text": text}

    @mcp.tool()
    def pc_doc2_image_dominant_colors(input_path: str, num_colors: int = 5) -> list[dict[str, Any]]:
        """Trich xuat top mau chu dao (hex va so pixel) cua anh."""
        with Image.open(_p(input_path)) as im:
            small = im.convert("RGB").resize((100, 100))
            pal = small.quantize(colors=max(1, min(num_colors, 16))).convert("RGB")
            colors = pal.getcolors(10000) or []
            colors.sort(reverse=True)
            return [{"hex": f"#{r:02x}{g:02x}{b:02x}", "pixels": cnt} for cnt, (r, g, b) in colors[:num_colors]]

    @mcp.tool()
    def pc_doc2_image_exif_read(input_path: str) -> dict[str, Any]:
        """Doc metadata EXIF cua anh (neu co)."""
        with Image.open(_p(input_path)) as im:
            exif = im.getexif()
            return {str(k): str(v)[:200] for k, v in list(exif.items())[:40]}

    @mcp.tool()
    def pc_doc2_image_strip_metadata(input_path: str, output_path: str) -> dict[str, str]:
        """Xoa toan bo metadata/EXIF khoi anh va luu ban sach."""
        with Image.open(_p(input_path)) as im:
            clean = Image.new(im.mode, im.size)
            clean.putdata(list(im.getdata()))
            clean.save(_p(output_path))
        return {"output": output_path, "status": "metadata_stripped"}

    @mcp.tool()
    def pc_doc2_image_center_square_crop(input_path: str, output_path: str) -> dict[str, Any]:
        """Cat anh thanh hinh vuong can giua."""
        with Image.open(_p(input_path)) as im:
            w, h = im.size
            side = min(w, h)
            left, top = (w - side) // 2, (h - side) // 2
            out = im.crop((left, top, left + side, top + side))
            out.save(_p(output_path))
            return {"output": output_path, "size": [side, side]}

    @mcp.tool()
    def pc_doc2_image_concat_horizontal(image_paths: list[str], output_path: str) -> dict[str, Any]:
        """Ghep nhieu anh theo chieu ngang thanh 1 anh duy nhat."""
        imgs = [Image.open(_p(p)).convert("RGB") for p in image_paths[:10]]
        total_w = sum(i.width for i in imgs)
        max_h = max(i.height for i in imgs)
        canvas = Image.new("RGB", (total_w, max_h), (255, 255, 255))
        x = 0
        for i in imgs:
            canvas.paste(i, (x, 0))
            x += i.width
            i.close()
        canvas.save(_p(output_path))
        return {"output": output_path, "size": [total_w, max_h]}

    @mcp.tool()
    def pc_doc2_image_concat_vertical(image_paths: list[str], output_path: str) -> dict[str, Any]:
        """Ghep nhieu anh theo chieu doc thanh 1 anh duy nhat."""
        imgs = [Image.open(_p(p)).convert("RGB") for p in image_paths[:10]]
        max_w = max(i.width for i in imgs)
        total_h = sum(i.height for i in imgs)
        canvas = Image.new("RGB", (max_w, total_h), (255, 255, 255))
        y = 0
        for i in imgs:
            canvas.paste(i, (0, y))
            y += i.height
            i.close()
        canvas.save(_p(output_path))
        return {"output": output_path, "size": [max_w, total_h]}

    @mcp.tool()
    def pc_doc2_image_create_solid(output_path: str, width: int = 800, height: int = 600, color: str = "#1e293b") -> dict[str, Any]:
        """Tao anh nen mau don sac voi kich thuoc chi dinh."""
        im = Image.new("RGB", (max(1, width), max(1, height)), color)
        im.save(_p(output_path))
        return {"output": output_path, "size": [width, height], "color": color}

    @mcp.tool()
    def pc_doc2_image_batch_resize(input_dir: str, output_dir: str, max_width: int = 1280) -> dict[str, Any]:
        """Doi kich thuoc hang loat tat ca anh trong thu muc theo chieu rong toi da."""
        src, dst = _p(input_dir), _p(output_dir)
        dst.mkdir(parents=True, exist_ok=True)
        count = 0
        for f in src.iterdir():
            if f.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
                with Image.open(f) as im:
                    if im.width > max_width:
                        h = int(im.height * (max_width / im.width))
                        im = im.resize((max_width, max(1, h)))
                    im.save(dst / f.name)
                    count += 1
        return {"processed": count, "output_dir": str(dst)}

    @mcp.tool()
    def pc_doc2_image_histogram_summary(input_path: str) -> dict[str, Any]:
        """Tinh gia tri do sang trung binh RGB cua anh."""
        with Image.open(_p(input_path)) as im:
            rgb = im.convert("RGB")
            pixels = list(rgb.getdata())
            n = max(1, len(pixels))
            return {
                "mean_r": round(sum(p[0] for p in pixels) / n, 1),
                "mean_g": round(sum(p[1] for p in pixels) / n, 1),
                "mean_b": round(sum(p[2] for p in pixels) / n, 1),
            }

    @mcp.tool()
    def pc_doc2_pdf_page_count(pdf_path: str) -> dict[str, Any]:
        """Dem tong so trang va kiem tra trang thai ma hoa cua file PDF."""
        from pypdf import PdfReader
        r = PdfReader(str(_p(pdf_path)))
        return {"pdf_path": pdf_path, "pages": len(r.pages), "is_encrypted": r.is_encrypted}

    @mcp.tool()
    def pc_doc2_pdf_extract_page_range(pdf_path: str, start_page: int = 1, end_page: int = 3, max_chars: int = 12000) -> str:
        """Trich xuat van ban tu khoang trang [start_page, end_page] (1-indexed) cua PDF."""
        from pypdf import PdfReader
        r = PdfReader(str(_p(pdf_path)))
        s = max(1, start_page) - 1
        e = min(len(r.pages), end_page)
        parts = [f"--- Page {i+1} ---\n{(r.pages[i].extract_text() or '')}" for i in range(s, e)]
        return "\n".join(parts)[:max_chars]

    @mcp.tool()
    def pc_doc2_pdf_search_text(pdf_path: str, keyword: str, max_hits: int = 20) -> list[dict[str, Any]]:
        """Tim tu khoa trong toan bo file PDF va tra ve so trang kem trich doan."""
        from pypdf import PdfReader
        r = PdfReader(str(_p(pdf_path)))
        kw = keyword.lower()
        hits = []
        for idx, page in enumerate(r.pages, 1):
            txt = page.extract_text() or ""
            pos = txt.lower().find(kw)
            if pos != -1:
                snippet = txt[max(0, pos - 60) : pos + len(kw) + 100].replace("\n", " ")
                hits.append({"page": idx, "snippet": snippet})
                if len(hits) >= max_hits:
                    break
        return hits

    @mcp.tool()
    def pc_doc2_pdf_rotate_pages(pdf_path: str, output_pdf: str, angle: int = 90) -> dict[str, Any]:
        """Xoay toan bo cac trang PDF theo goc (90, 180, 270)."""
        from pypdf import PdfReader, PdfWriter
        r = PdfReader(str(_p(pdf_path)))
        w = PdfWriter()
        for page in r.pages:
            page.rotate(angle)
            w.add_page(page)
        with open(_p(output_pdf), "wb") as f:
            w.write(f)
        return {"output_pdf": output_pdf, "pages": len(r.pages), "angle": angle}

    @mcp.tool()
    def pc_doc2_pdf_reverse_pages(pdf_path: str, output_pdf: str) -> dict[str, Any]:
        """Dao nguoc thu tu trang cua file PDF."""
        from pypdf import PdfReader, PdfWriter
        r = PdfReader(str(_p(pdf_path)))
        w = PdfWriter()
        for page in reversed(r.pages):
            w.add_page(page)
        with open(_p(output_pdf), "wb") as f:
            w.write(f)
        return {"output_pdf": output_pdf, "pages": len(r.pages)}

    @mcp.tool()
    def pc_doc2_pdf_remove_pages(pdf_path: str, output_pdf: str, pages_to_remove: list[int]) -> dict[str, Any]:
        """Xoa cac trang chi dinh (1-indexed) khoi file PDF."""
        from pypdf import PdfReader, PdfWriter
        rem = set(pages_to_remove)
        r = PdfReader(str(_p(pdf_path)))
        w = PdfWriter()
        kept = 0
        for idx, page in enumerate(r.pages, 1):
            if idx not in rem:
                w.add_page(page)
                kept += 1
        with open(_p(output_pdf), "wb") as f:
            w.write(f)
        return {"output_pdf": output_pdf, "original_pages": len(r.pages), "kept_pages": kept}

    @mcp.tool()
    def pc_doc2_pdf_encrypt(pdf_path: str, output_pdf: str, user_password: str) -> dict[str, str]:
        """Dat mat khau bao ve cho file PDF."""
        from pypdf import PdfReader, PdfWriter
        r = PdfReader(str(_p(pdf_path)))
        w = PdfWriter()
        for page in r.pages:
            w.add_page(page)
        w.encrypt(user_password)
        with open(_p(output_pdf), "wb") as f:
            w.write(f)
        return {"output_pdf": output_pdf, "status": "encrypted"}

    @mcp.tool()
    def pc_doc2_pdf_page_dimensions(pdf_path: str, limit: int = 20) -> list[dict[str, Any]]:
        """Xem kich thuoc (width, height tinh theo point) cua tung trang PDF."""
        from pypdf import PdfReader
        r = PdfReader(str(_p(pdf_path)))
        out = []
        for idx, p in enumerate(r.pages[:limit], 1):
            box = p.mediabox
            out.append({"page": idx, "width_pt": round(float(box.width), 1), "height_pt": round(float(box.height), 1)})
        return out

    @mcp.tool()
    def pc_doc2_pdf_extract_links(pdf_path: str) -> list[str]:
        """Trich xuat danh sach URL/hyperlink tu cac annotation trong file PDF."""
        from pypdf import PdfReader
        r = PdfReader(str(_p(pdf_path)))
        urls = []
        for p in r.pages:
            for ann in p.get("/Annots") or []:
                obj = ann.get_object()
                a = obj.get("/A")
                if a and "/URI" in a:
                    urls.append(str(a["/URI"]))
        return sorted(set(urls))[:200]

    @mcp.tool()
    def pc_doc2_pdf_to_txt_file(pdf_path: str, output_txt: str) -> dict[str, Any]:
        """Chuyen toan bo noi dung chu cua PDF sang file .txt."""
        from pypdf import PdfReader
        r = PdfReader(str(_p(pdf_path)))
        txt = "\n\n".join((p.extract_text() or "") for p in r.pages)
        _p(output_txt).write_text(txt, encoding="utf-8")
        return {"output_txt": output_txt, "pages": len(r.pages), "chars": len(txt)}

    @mcp.tool()
    def pc_doc2_docx_stats(docx_path: str) -> dict[str, Any]:
        """Thong ke so doan van, so bang, so tu trong file Word (.docx)."""
        from docx import Document
        doc = Document(str(_p(docx_path)))
        words = sum(len(p.text.split()) for p in doc.paragraphs)
        return {"paragraphs": len(doc.paragraphs), "tables": len(doc.tables), "words": words}

    @mcp.tool()
    def pc_doc2_docx_extract_headings(docx_path: str) -> list[dict[str, str]]:
        """Trich xuat danh sach tieu de (Heading 1..4) trong file Word (.docx)."""
        from docx import Document
        doc = Document(str(_p(docx_path)))
        return [{"style": p.style.name, "text": p.text} for p in doc.paragraphs if p.style and "Heading" in p.style.name and p.text.strip()]

    @mcp.tool()
    def pc_doc2_docx_extract_tables(docx_path: str, max_tables: int = 5) -> list[list[list[str]]]:
        """Trich xuat du lieu cac bang (tables) trong file Word (.docx)."""
        from docx import Document
        doc = Document(str(_p(docx_path)))
        out = []
        for tbl in doc.tables[:max_tables]:
            out.append([[cell.text.strip() for cell in row.cells] for row in tbl.rows])
        return out

    @mcp.tool()
    def pc_doc2_docx_search_replace(input_docx: str, output_docx: str, find_text: str, replace_text: str) -> dict[str, Any]:
        """Tim va thay the van ban trong file Word (.docx) va luu ra file moi."""
        from docx import Document
        doc = Document(str(_p(input_docx)))
        cnt = 0
        for p in doc.paragraphs:
            if find_text in p.text:
                p.text = p.text.replace(find_text, replace_text)
                cnt += 1
        doc.save(str(_p(output_docx)))
        return {"output_docx": output_docx, "paragraphs_modified": cnt}

    @mcp.tool()
    def pc_doc2_docx_append_paragraph(docx_path: str, text: str, style: str = "") -> dict[str, str]:
        """Chen them 1 doan van ban vao cuoi file Word (.docx)."""
        from docx import Document
        doc = Document(str(_p(docx_path)))
        if style:
            doc.add_paragraph(text, style=style)
        else:
            doc.add_paragraph(text)
        doc.save(str(_p(docx_path)))
        return {"docx_path": docx_path, "status": "appended"}

    @mcp.tool()
    def pc_doc2_docx_to_markdown(docx_path: str, output_md: str = "") -> str:
        """Chuyen doi noi dung file Word (.docx) sang dinh dang Markdown."""
        from docx import Document
        doc = Document(str(_p(docx_path)))
        lines = []
        for p in doc.paragraphs:
            t = p.text.strip()
            if not t:
                continue
            st = p.style.name if p.style else ""
            if st.startswith("Heading 1"):
                lines.append(f"# {t}")
            elif st.startswith("Heading 2"):
                lines.append(f"## {t}")
            elif st.startswith("Heading 3"):
                lines.append(f"### {t}")
            else:
                lines.append(t)
        md = "\n\n".join(lines)
        if output_md:
            _p(output_md).write_text(md, encoding="utf-8")
        return md[:12000]

    @mcp.tool()
    def pc_doc2_docx_add_table(docx_path: str, rows: list[list[str]]) -> dict[str, Any]:
        """Them mot bang moi vao cuoi file Word (.docx)."""
        from docx import Document
        doc = Document(str(_p(docx_path)))
        if not rows:
            return {"error": "empty_rows"}
        tbl = doc.add_table(rows=len(rows), cols=len(rows[0]))
        for r_i, row in enumerate(rows):
            for c_i, val in enumerate(row):
                tbl.cell(r_i, c_i).text = str(val)
        doc.save(str(_p(docx_path)))
        return {"docx_path": docx_path, "rows": len(rows), "cols": len(rows[0])}

    @mcp.tool()
    def pc_doc2_xlsx_sheet_summary(xlsx_path: str) -> list[dict[str, Any]]:
        """Thong ke tung sheet trong file Excel (.xlsx): so dong, so cot, tieu de."""
        import openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)), read_only=True, data_only=True)
        out = []
        for name in wb.sheetnames:
            ws = wb[name]
            first_row = next(ws.iter_rows(min_row=1, max_row=1, values_only=True), ())
            out.append({"sheet": name, "max_row": ws.max_row, "max_col": ws.max_column, "headers": [str(x) if x is not None else "" for x in first_row[:20]]})
        wb.close()
        return out

    @mcp.tool()
    def pc_doc2_xlsx_audit_formulas(xlsx_path: str, sheet_name: str = "", limit: int = 50) -> list[dict[str, str]]:
        """Liet ke tat ca cac o chua cong thuc Excel (=SUM, =VLOOKUP...) trong sheet."""
        import openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)), data_only=False)
        ws = wb[sheet_name] if sheet_name else wb.active
        formulas = []
        for row in ws.iter_rows():
            for cell in row:
                if isinstance(cell.value, str) and cell.value.startswith("="):
                    formulas.append({"cell": cell.coordinate, "formula": cell.value})
                    if len(formulas) >= limit:
                        wb.close()
                        return formulas
        wb.close()
        return formulas

    @mcp.tool()
    def pc_doc2_xlsx_to_json_file(xlsx_path: str, output_json: str, sheet_name: str = "") -> dict[str, Any]:
        """Xuat mot sheet Excel (.xlsx) sang file JSON (mang object theo tieu de dong 1)."""
        import openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)), data_only=True)
        ws = wb[sheet_name] if sheet_name else wb.active
        rows = list(ws.iter_rows(values_only=True))
        wb.close()
        if not rows:
            return {"records": 0}
        headers = [str(h) if h is not None else f"col_{i}" for i, h in enumerate(rows[0])]
        records = [dict(zip(headers, [v if isinstance(v, (int, float, str, bool, type(None))) else str(v) for v in r])) for r in rows[1:]]
        _p(output_json).write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")
        return {"output_json": output_json, "records": len(records)}

    @mcp.tool()
    def pc_doc2_xlsx_to_markdown(xlsx_path: str, sheet_name: str = "", max_rows: int = 25) -> str:
        """Chuyen N dong dau cua mot sheet Excel sang bang Markdown."""
        import openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)), read_only=True, data_only=True)
        ws = wb[sheet_name] if sheet_name else wb.active
        rows = [list(r) for _, r in zip(range(max_rows + 1), ws.iter_rows(values_only=True))]
        wb.close()
        if not rows:
            return ""
        hdr = [str(x or "") for x in rows[0]]
        lines = ["| " + " | ".join(hdr) + " |", "| " + " | ".join(["---"] * len(hdr)) + " |"]
        for r in rows[1:]:
            lines.append("| " + " | ".join(str(x if x is not None else "") for x in r[: len(hdr)]) + " |")
        return "\n".join(lines)

    @mcp.tool()
    def pc_doc2_xlsx_search_keyword(xlsx_path: str, keyword: str, limit: int = 30) -> list[dict[str, Any]]:
        """Tim tu khoa tren toan bo cac sheet cua file Excel (.xlsx)."""
        import openpyxl
        wb = openpyxl.load_workbook(str(_p(xlsx_path)), read_only=True, data_only=True)
        kw = keyword.lower()
        hits = []
        for sname in wb.sheetnames:
            ws = wb[sname]
            for r_i, row in enumerate(ws.iter_rows(values_only=True), 1):
                for c_i, val in enumerate(row, 1):
                    if val is not None and kw in str(val).lower():
                        hits.append({"sheet": sname, "row": r_i, "col": c_i, "value": str(val)[:150]})
                        if len(hits) >= limit:
                            wb.close()
                            return hits
        wb.close()
        return hits

    @mcp.tool()
    def pc_doc2_markdown_toc_generator(md_path: str) -> str:
        """Tu dong tao muc luc (Table of Contents) tu cac heading trong file Markdown."""
        lines = _p(md_path).read_text(encoding="utf-8", errors="replace").splitlines()
        toc = []
        for ln in lines:
            m = re.match(r"^(#{1,4})\s+(.+)$", ln.strip())
            if m:
                level = len(m.group(1))
                title = m.group(2).strip()
                slug = re.sub(r"[^a-z0-9\- ]", "", title.lower()).replace(" ", "-")
                toc.append(f"{'  ' * (level - 1)}- [{title}](#{slug})")
        return "\n".join(toc)

    @mcp.tool()
    def pc_doc2_markdown_extract_code_blocks(md_path: str) -> list[dict[str, str]]:
        """Trich xuat tat ca cac khoi code (fenced code blocks) trong file Markdown."""
        txt = _p(md_path).read_text(encoding="utf-8", errors="replace")
        blocks = re.findall(r"```([a-zA-Z0-9_\-]*)\n([\s\S]*?)```", txt)
        return [{"lang": lang or "text", "code": code[:1000]} for lang, code in blocks[:30]]

    @mcp.tool()
    def pc_doc2_markdown_extract_links(md_path: str) -> list[dict[str, str]]:
        """Trich xuat tat ca lien ket [text](url) trong file Markdown."""
        txt = _p(md_path).read_text(encoding="utf-8", errors="replace")
        return [{"text": t, "url": u} for t, u in re.findall(r"\[([^\]]+)\]\(([^)]+)\)", txt)[:100]]

    @mcp.tool()
    def pc_doc2_html_strip_tags_file(html_path: str, max_chars: int = 12000) -> str:
        """Doc file HTML cuc bo va loc lay van ban sach (bo script/style/tags)."""
        txt = _p(html_path).read_text(encoding="utf-8", errors="replace")
        txt = re.sub(r"<(script|style)[^>]*>[\s\S]*?</\1>", " ", txt, flags=re.I)
        txt = re.sub(r"<[^>]+>", " ", txt)
        return re.sub(r"\s+", " ", txt).strip()[:max_chars]

    @mcp.tool()
    def pc_doc2_svg_dimensions_check(svg_path: str) -> dict[str, Any]:
        """Kiem tra width, height, viewBox cua file anh vector SVG."""
        txt = _p(svg_path).read_text(encoding="utf-8", errors="replace")
        w = re.search(r'width="([^"]+)"', txt)
        h = re.search(r'height="([^"]+)"', txt)
        vb = re.search(r'viewBox="([^"]+)"', txt)
        return {"width": w.group(1) if w else None, "height": h.group(1) if h else None, "viewBox": vb.group(1) if vb else None}

    @mcp.tool()
    def pc_doc2_text_to_html_simple(input_txt: str, output_html: str, title: str = "Document") -> dict[str, str]:
        """Chuyen file van ban thuan (.txt) sang trang HTML sach de xem/in."""
        import html
        body = html.escape(_p(input_txt).read_text(encoding="utf-8", errors="replace"))
        doc = f"<!doctype html><html><head><meta charset='utf-8'><title>{html.escape(title)}</title><style>body{{font-family:sans-serif;max-width:860px;margin:2rem auto;line-height:1.6}}pre{{white-space:pre-wrap}}</style></head><body><h1>{html.escape(title)}</h1><pre>{body}</pre></body></html>"
        _p(output_html).write_text(doc, encoding="utf-8")
        return {"output_html": output_html, "status": "created"}

    @mcp.tool()
    def pc_doc2_count_media_files(directory: str = ".") -> dict[str, int]:
        """Dem so luong file media theo nhom (image, audio, video, pdf, office) trong thu muc."""
        groups = {
            "image": {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"},
            "audio": {".mp3", ".wav", ".flac", ".m4a", ".ogg"},
            "video": {".mp4", ".mkv", ".avi", ".mov", ".webm"},
            "pdf": {".pdf"},
            "office": {".docx", ".xlsx", ".pptx", ".doc", ".xls", ".ppt"},
        }
        counts = {k: 0 for k in groups}
        for p in _p(directory).rglob("*"):
            if p.is_file():
                ext = p.suffix.lower()
                for k, exts in groups.items():
                    if ext in exts:
                        counts[k] += 1
        return counts

    @mcp.tool()
    def pc_doc2_generate_contact_sheet(image_paths: list[str], output_path: str, cols: int = 3, thumb_size: int = 200) -> dict[str, Any]:
        """Tao anh luoi (contact sheet) tu danh sach nhieu file anh."""
        paths = image_paths[:16]
        if not paths:
            return {"error": "no_images"}
        cols = max(1, min(cols, 6))
        rows = (len(paths) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * thumb_size, rows * thumb_size), (245, 245, 245))
        for idx, p in enumerate(paths):
            with Image.open(_p(p)) as im:
                im = im.convert("RGB")
                im.thumbnail((thumb_size, thumb_size))
                r, c = divmod(idx, cols)
                sheet.paste(im, (c * thumb_size, r * thumb_size))
        sheet.save(_p(output_path))
        return {"output": output_path, "grid": [rows, cols], "images": len(paths)}
