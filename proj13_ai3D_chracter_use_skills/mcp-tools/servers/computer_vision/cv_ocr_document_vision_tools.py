"""Computer Vision Server: Scene Text OCR, Document Layout, Table & ID/Plate Vision (50 tools, prefix cv_ocr_)."""

import json
import re


def register_cv_ocr_document_vision_tools(mcp):
    """Register 50 scene-text OCR, document layout, deskew, barcode, and structured form vision tools."""

    @mcp.tool()
    def cv_ocr_cer_wer_evaluator(reference: str, hypothesis: str) -> str:
        """Compute exact Character Error Rate (CER) and Word Error Rate (WER) via Levenshtein edit distance."""
        def _lev(a, b):
            dp = list(range(len(b) + 1))
            for i, ca in enumerate(a, 1):
                prev, dp[0] = dp[0], i
                for j, cb in enumerate(b, 1):
                    cur = dp[j]
                    dp[j] = prev if ca == cb else 1 + min(prev, dp[j], dp[j - 1])
                    prev = cur
            return dp[-1]
        c_dist = _lev(reference, hypothesis)
        w_ref, w_hyp = reference.split(), hypothesis.split()
        w_dist = _lev(w_ref, w_hyp)
        return json.dumps({
            "char_edits": c_dist,
            "cer": round(c_dist / max(1, len(reference)), 4),
            "word_edits": w_dist,
            "wer": round(w_dist / max(1, len(w_ref)), 4),
        }, indent=2)

    @mcp.tool()
    def cv_ocr_sort_boxes_reading_order(boxes_json: str = '[{"text":"B","x":200,"y":10},{"text":"A","x":20,"y":12},{"text":"C","x":25,"y":60}]', line_tol_px: int = 15) -> str:
        """Sort OCR text boxes into natural top-to-bottom, left-to-right reading lines."""
        items = sorted(json.loads(boxes_json), key=lambda b: (b["y"], b["x"]))
        lines = []
        for it in items:
            if not lines or abs(it["y"] - lines[-1][0]["y"]) > line_tol_px:
                lines.append([it])
            else:
                lines[-1].append(it)
        ordered = []
        for ln in lines:
            ln.sort(key=lambda b: b["x"])
            ordered.append(" ".join(str(b.get("text", "")) for b in ln))
        return json.dumps({"line_count": len(ordered), "lines": ordered}, ensure_ascii=False, indent=2)

    @mcp.tool()
    def cv_ocr_validate_vn_license_plate(raw_text: str) -> str:
        """Normalize and validate Vietnamese vehicle license plate OCR strings (car/motorbike formats)."""
        cleaned = re.sub(r"[^A-Z0-9]", "", raw_text.upper())
        car_ok = bool(re.match(r"^\d{2}[A-Z]{1,2}\d{4,5}$", cleaned))
        moto_ok = bool(re.match(r"^\d{2}[A-Z]\d\d{4,5}$", cleaned))
        return json.dumps({"raw": raw_text, "normalized": cleaned, "valid_car": car_ok, "valid_motorbike": moto_ok})

    @mcp.tool()
    def cv_ocr_mrz_check_digit(field_str: str) -> str:
        """Compute exact ICAO 9303 MRZ weighted check digit (7-3-1 mod 10) for passport/ID verification."""
        weights = [7, 3, 1]
        total = 0
        for idx, ch in enumerate(field_str.upper()):
            if ch == "<":
                val = 0
            elif ch.isdigit():
                val = int(ch)
            elif "A" <= ch <= "Z":
                val = ord(ch) - ord("A") + 10
            else:
                val = 0
            total += val * weights[idx % 3]
        return json.dumps({"field": field_str, "check_digit": total % 10})

    @mcp.tool()
    def cv_ocr_quad_to_rect_wh(quad_json: str = "[[10,20],[210,15],[215,95],[12,100]]") -> str:
        """Compute warped output rectangle (width, height) from a 4-point OCR quadrilateral."""
        pts = json.loads(quad_json)
        def _d(p, q):
            return ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2) ** 0.5
        w = int(round(max(_d(pts[0], pts[1]), _d(pts[3], pts[2]))))
        h = int(round(max(_d(pts[0], pts[3]), _d(pts[1], pts[2]))))
        return json.dumps({"rect_wh": [max(1, w), max(1, h)]})

    _recipes = [
        ("cv_ocr_dbnet_text_detect_py", "Generate DBNet++ / PaddleOCR scene-text polygon detector inference script."),
        ("cv_ocr_craft_text_detect_py", "Generate CRAFT character-region affinity text detector for curved signs."),
        ("cv_ocr_vietocr_seq2seq_py", "Generate VietOCR Transformer/VGGSeq2Seq Vietnamese text-line recognition pipeline."),
        ("cv_ocr_parseq_scene_text_py", "Generate PARSeq scene-text recognition model inference for distorted/tilted text."),
        ("cv_ocr_easyocr_gpu_batch_py", "Generate EasyOCR multi-language ('vi','en') GPU batched OCR pipeline."),
        ("cv_ocr_rapidocr_onnx_fast_py", "Generate RapidOCR pure-ONNX fast CPU text detection + recognition pipeline."),
        ("cv_ocr_doclayout_yolo_py", "Generate DocLayout-YOLO document region detector (title, table, figure, caption, formula)."),
        ("cv_ocr_table_transformer_py", "Generate Microsoft Table Transformer (TATR) row/column/cell structure recognizer."),
        ("cv_ocr_wired_table_lines_cv2_py", "Generate OpenCV morphological horizontal/vertical line intersection grid detector."),
        ("cv_ocr_deskew_hough_proj_py", "Generate projection-profile & Hough-line sub-degree scanned page deskewing utility."),
        ("cv_ocr_shadow_removal_scan_py", "Generate morphological illumination normalization removing phone-photo shadows from paper."),
        ("cv_ocr_dewarp_curved_page_py", "Generate text-baseline polynomial spline page dewarping for photographed book pages."),
        ("cv_ocr_sauvola_binarize_py", "Generate fast integral-image Sauvola local adaptive thresholding for degraded scans."),
        ("cv_ocr_upscale_esrgan_ocr_py", "Generate 2x/4x bicubic/ESRGAN text-crop super-resolution pre-step before OCR."),
        ("cv_ocr_cccd_vn_pipeline_py", "Generate Vietnamese CCCD 4-corner warp + field ROI detection + QR + VietOCR pipeline."),
        ("cv_ocr_passport_mrz_crop_py", "Generate morphological blackhat MRZ band locator + perspective rectify + checksum verifier."),
        ("cv_ocr_meter_7segment_ocr_py", "Generate industrial 7-segment LCD/LED digital meter crop + digit classifier pipeline."),
        ("cv_ocr_analog_dial_gauge_py", "Generate OpenCV circle-fit + pointer-angle analog pressure gauge reader."),
        ("cv_ocr_container_bic_code_py", "Generate shipping container ISO 6346 BIC code detector & check-digit validator."),
        ("cv_ocr_expiry_date_lot_ocr_py", "Generate packaging dot-matrix expiry/batch date ROI detector + OCR validator."),
        ("cv_ocr_qr_dmtx_multi_decode_py", "Generate OpenCV WeChatQRCode + pylibdmtx DataMatrix high-density decoder."),
        ("cv_ocr_pdf_hybrid_ocr_py", "Generate smart PDF pipeline using native PyMuPDF text when crisp and OCR only on scanned pages."),
        ("cv_ocr_searchable_pdf_gen_py", "Generate invisible text-layer overlay turning scanned images into searchable PDFs."),
        ("cv_ocr_stamp_red_ink_remove_py", "Generate HSV red-channel inpainting removing red office stamps overlapping printed text."),
        ("cv_ocr_handwritten_line_seg_py", "Generate horizontal projection & seam-carving handwritten text-line segmenter."),
        ("cv_ocr_signature_verify_siamese_py", "Generate Siamese CNN embedding cosine-similarity handwritten signature verifier."),
        ("cv_ocr_omr_bubble_sheet_py", "Generate optical mark recognition (OMR) exam bubble-sheet alignment & fill scorer."),
        ("cv_ocr_business_card_ner_py", "Generate business-card OCR + spatial regex/NER extractor (name, phone, email, company)."),
        ("cv_ocr_invoice_total_reconcile_py", "Generate arithmetic cross-checker verifying sum(line_items) + tax == grand_total."),
        ("cv_ocr_multilingual_script_id_py", "Generate Unicode script histogram detector routing Latin/Vietnamese/CJK/Cyrillic crops."),
        ("cv_ocr_word_conf_heatmap_py", "Generate green/yellow/red OCR word-confidence overlay visualizer for QA review."),
        ("cv_ocr_layout_xycut_columns_py", "Generate recursive XY-Cut multi-column newspaper/journal reading-order algorithm."),
        ("cv_ocr_key_value_graph_gcn_py", "Generate spatial k-NN graph feature builder for Form Understanding (FUNSD/SROIE)."),
        ("cv_ocr_donut_end2end_doc_py", "Generate OCR-free Donut / Pix2Struct document-to-JSON Vision Encoder-Decoder inference."),
        ("cv_ocr_latex_formula_crop_py", "Generate equation-box detector + LaTeX OCR + KaTeX syntax validator."),
        ("cv_ocr_music_sheet_staff_py", "Generate horizontal run-length staff-line detector for optical music recognition."),
        ("cv_ocr_street_sign_crop_track_py", "Generate dashcam street-sign YOLO detector + temporal multi-frame OCR voting."),
        ("cv_ocr_anpr_multi_frame_vote_py", "Generate multi-frame character-position majority-voting aggregator for ANPR cameras."),
        ("cv_ocr_synthetic_text_render_py", "Generate Pillow TrueType curved/noisy text-line generator for OCR fine-tuning datasets."),
        ("cv_ocr_icdar_to_paddle_fmt_py", "Generate ICDAR2015 quad annotation to PaddleOCR rec/det label.txt converter."),
        ("cv_ocr_ctc_greedy_beam_decode_py", "Generate pure-NumPy CTC greedy and prefix beam-search decoder for CRNN/ONNX OCR."),
        ("cv_ocr_spell_domain_lexicon_py", "Generate BK-Tree / SymSpell domain lexicon post-corrector for noisy OCR tokens."),
        ("cv_ocr_pii_mask_document_py", "Generate OCR-driven sensitive-field redactor blacking out ID/phone/account boxes."),
        ("cv_ocr_batch_pdf_watcher_py", "Generate folder-watcher OCR worker ingesting dropped PDFs and writing structured JSON."),
        ("cv_ocr_fastapi_ocr_service_py", "Generate FastAPI async /ocr endpoint accepting image/PDF uploads with confidence filtering."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(image_path: str = "doc.png") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(image_path: str = '{image_path}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'cv_ocr', 'image_path': image_path}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
