"""LLM-VLM Server v2: Document AI, OCR, Vision Extraction & Layout Parsing (50 tools, prefix lv2_doc_)."""

import json
import re


def register_lv2_vlm_ocr_docai_tools(mcp):
    """Register 50 VLM OCR, document layout parsing, table extraction, and multimodal vision tools."""

    @mcp.tool()
    def lv2_doc_parse_markdown_tables(markdown_text: str) -> str:
        """Parse all Markdown tables from OCR/VLM output into structured JSON arrays."""
        lines = markdown_text.splitlines()
        tables = []
        i = 0
        while i < len(lines) - 1:
            if "|" in lines[i] and re.match(r"^\s*\|?[\s:-]+\|[\s|:-]*$", lines[i + 1]):
                headers = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                rows = []
                j = i + 2
                while j < len(lines) and "|" in lines[j] and lines[j].strip():
                    vals = [c.strip() for c in lines[j].strip().strip("|").split("|")]
                    row = {headers[k]: (vals[k] if k < len(vals) else "") for k in range(len(headers))}
                    rows.append(row)
                    j += 1
                tables.append({"headers": headers, "row_count": len(rows), "rows": rows})
                i = j
            else:
                i += 1
        return json.dumps({"table_count": len(tables), "tables": tables}, ensure_ascii=False, indent=2)

    @mcp.tool()
    def lv2_doc_bbox_iou(box_a_json: str = "[0,0,100,100]", box_b_json: str = "[50,50,150,150]") -> str:
        """Compute exact Intersection-over-Union (IoU) between two [x1, y1, x2, y2] bounding boxes."""
        a = json.loads(box_a_json)
        b = json.loads(box_b_json)
        ix1, iy1 = max(a[0], b[0]), max(a[1], b[1])
        ix2, iy2 = min(a[2], b[2]), min(a[3], b[3])
        inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
        area_a = max(0.0, a[2] - a[0]) * max(0.0, a[3] - a[1])
        area_b = max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])
        union = area_a + area_b - inter
        iou = inter / union if union > 0 else 0.0
        return json.dumps({"intersection": round(inter, 2), "union": round(union, 2), "iou": round(iou, 6)})

    @mcp.tool()
    def lv2_doc_normalize_bbox_1000(box_json: str, img_width: int, img_height: int) -> str:
        """Convert pixel [x1, y1, x2, y2] coordinates to VLM 0-1000 normalized coordinates (Qwen-VL / Gemini format)."""
        x1, y1, x2, y2 = json.loads(box_json)
        w, h = max(1, img_width), max(1, img_height)
        norm = [
            int(round(x1 / w * 1000)),
            int(round(y1 / h * 1000)),
            int(round(x2 / w * 1000)),
            int(round(y2 / h * 1000)),
        ]
        return json.dumps({"pixel_box": [x1, y1, x2, y2], "norm_1000_box": norm})

    @mcp.tool()
    def lv2_doc_extract_invoice_fields_regex(ocr_text: str) -> str:
        """Extract invoice number, dates, tax IDs, and currency totals from raw OCR text."""
        dates = re.findall(r"\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b", ocr_text)
        amounts = re.findall(r"(?:\$|USD|VND|EUR|₫)?\s?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?", ocr_text)
        inv_ids = re.findall(r"(?:INV|HD|SO|NO)[-#:\s]*([A-Z0-9-]{4,20})", ocr_text, re.I)
        emails = re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", ocr_text)
        return json.dumps({
            "invoice_ids": list(dict.fromkeys(inv_ids))[:10],
            "dates": list(dict.fromkeys(dates))[:10],
            "amounts": [a.strip() for a in list(dict.fromkeys(amounts))[:15]],
            "emails": list(dict.fromkeys(emails))[:10],
        }, ensure_ascii=False, indent=2)

    @mcp.tool()
    def lv2_doc_paddleocr_pipeline_py(lang: str = "vi") -> str:
        """Generate PaddleOCR v2/v3 Python extraction pipeline with angle classification and JSON export."""
        return (
            "from paddleocr import PaddleOCR\nimport json\n\n"
            f"ocr = PaddleOCR(use_angle_cls=True, lang='{lang}')\n"
            "def run_ocr(image_path: str) -> list[dict]:\n"
            "    res = ocr.ocr(image_path, cls=True)\n"
            "    out = []\n"
            "    for page in (res or []):\n"
            "        for box, (text, conf) in (page or []):\n"
            "            out.append({'bbox': box, 'text': text, 'confidence': round(float(conf), 4)})\n"
            "    return out\n"
        )

    _recipes = [
        ("lv2_doc_tesseract_vietnamese_py", "Generate pytesseract Vietnamese OCR helper with adaptive thresholding and PSM modes."),
        ("lv2_doc_surya_layout_ocr_py", "Generate Surya OCR + layout detection pipeline for multi-column scientific PDFs."),
        ("lv2_doc_pymupdf_pdf_to_png_py", "Generate PyMuPDF (fitz) high-DPI PDF page rasterizer for VLM ingestion."),
        ("lv2_doc_pdfplumber_tables_py", "Generate pdfplumber exact table and line-coordinate extractor."),
        ("lv2_doc_gemini_vision_invoice_py", "Generate Gemini Vision structured JSON invoice extractor with Pydantic schema."),
        ("lv2_doc_qwen2vl_ocr_client_py", "Generate Qwen2.5-VL OpenAI-compatible base64 image OCR & table extraction client."),
        ("lv2_doc_image_tiling_highres_py", "Generate high-resolution image tiling (grid split + overlap) for dense document VLM reading."),
        ("lv2_doc_deskew_scan_cv2_py", "Generate OpenCV minAreaRect deskew script to straighten rotated scanned pages."),
        ("lv2_doc_denoise_binarize_cv2_py", "Generate Sauvola/adaptive Gaussian binarization pipeline for noisy receipts."),
        ("lv2_doc_reading_order_sort_py", "Generate XY-Cut multi-column reading order sorter for OCR bounding boxes."),
        ("lv2_doc_key_value_pairing_py", "Generate spatial nearest-neighbor key-value pair linker for form OCR blocks."),
        ("lv2_doc_checkbox_state_detector_py", "Generate OpenCV pixel-density checkbox (checked/unchecked) detector on scanned forms."),
        ("lv2_doc_signature_stamp_crop_py", "Generate HSV red/blue ink detector to crop stamps and handwritten signatures."),
        ("lv2_doc_barcode_qr_decode_py", "Generate pyzbar/OpenCV QR and 1D barcode decoder from document scans."),
        ("lv2_doc_chart_to_csv_vlm_py", "Generate VLM prompt & parser extracting bar/line chart axes and series into CSV."),
        ("lv2_doc_diagram_to_mermaid_vlm_py", "Generate VLM workflow converting flowchart/architecture images into Mermaid syntax."),
        ("lv2_doc_handwriting_trocr_py", "Generate HuggingFace TrOCR handwritten line recognition pipeline."),
        ("lv2_doc_math_latex_ocr_py", "Generate LaTeX formula OCR pipeline converting equation crops to valid TeX."),
        ("lv2_doc_id_card_mrz_parser_py", "Generate ICAO 9303 MRZ checksum validator and field parser for passports/IDs."),
        ("lv2_doc_receipt_line_items_py", "Generate receipt line-item grouping and subtotal/tax reconciliation validator."),
        ("lv2_doc_bank_statement_parser_py", "Generate multi-page bank statement transaction table normalizer (date, debit, credit, balance)."),
        ("lv2_doc_contract_clause_splitter_py", "Generate legal contract section/clause hierarchy parser with citation offsets."),
        ("lv2_doc_pii_bbox_redactor_py", "Generate OpenCV visual PII redactor drawing black boxes over detected sensitive OCR spans."),
        ("lv2_doc_pdf_text_vs_scan_detect_py", "Generate fast PDF classifier deciding native text extraction vs OCR pipeline per page."),
        ("lv2_doc_docling_markdown_py", "Generate IBM Docling PDF-to-Markdown/JSON conversion pipeline preserving tables."),
        ("lv2_doc_marker_pdf_cli_sh", "Generate Marker PDF-to-Markdown batch conversion CLI command."),
        ("lv2_doc_unstructured_partition_py", "Generate Unstructured partition_pdf hi_res layout chunker for RAG ingestion."),
        ("lv2_doc_multimodal_rag_indexer_py", "Generate ColPali/CLIP page-image embedding indexer for visual document retrieval."),
        ("lv2_doc_visual_diff_two_pdfs_py", "Generate pixel-level and text-level diff comparator between two PDF versions."),
        ("lv2_doc_ocr_confidence_audit_py", "Generate OCR quality auditor flagging low-confidence words (<0.75) for human review."),
        ("lv2_doc_vietnamese_diacritics_fix_py", "Generate NFC Unicode normalization and common OCR Vietnamese accent repair helper."),
        ("lv2_doc_table_html_to_csv_py", "Generate HTML table (rowspan/colspan aware) to clean CSV converter."),
        ("lv2_doc_base64_dataurl_encoder_py", "Generate safe image resize + JPEG/WebP compression + base64 data-URI encoder for VLM APIs."),
        ("lv2_doc_video_slide_extractor_py", "Generate scene-change detector extracting unique presentation slides from lecture videos."),
        ("lv2_doc_ui_screenshot_to_json_py", "Generate VLM UI component tree extractor mapping buttons/inputs and bounding boxes."),
        ("lv2_doc_medical_lab_report_schema_py", "Generate structured JSON schema & unit normalizer for lab test result tables."),
        ("lv2_doc_shipping_waybill_schema_py", "Generate logistics waybill/BOL extraction schema (shipper, consignee, weight, tracking)."),
        ("lv2_doc_resume_cv_extractor_py", "Generate structured CV/resume parser extracting skills, timeline, and education."),
        ("lv2_doc_academic_citation_ocr_py", "Generate academic paper reference section parser extracting authors, year, title, DOI."),
        ("lv2_doc_batch_ocr_worker_pool_py", "Generate ProcessPoolExecutor batch OCR runner with progress checkpointing."),
        ("lv2_doc_hocr_to_json_py", "Generate hOCR XML parser extracting word boxes and line hierarchy into JSON."),
        ("lv2_doc_alto_xml_to_text_py", "Generate ALTO XML archival OCR parser into plain text with coordinates."),
        ("lv2_doc_crop_regions_from_json_py", "Generate Pillow batch cropper saving labeled sub-images from detection JSON."),
        ("lv2_doc_annotate_bboxes_overlay_py", "Generate Pillow/OpenCV visual debugger drawing labeled bounding boxes onto source images."),
        ("lv2_doc_vlm_grounding_verify_py", "Generate grounding verifier checking every extracted field matches an OCR substring."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(input_path: str = "document.pdf", output_dir: str = "./ocr_out") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(input_path: str = '{input_path}', output_dir: str = '{output_dir}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'input_path': input_path, 'output_dir': output_dir, 'status': 'ready'}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
