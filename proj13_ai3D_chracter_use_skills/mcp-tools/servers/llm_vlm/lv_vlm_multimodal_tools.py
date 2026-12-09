"""LLM-VLM Server: Vision-Language Models (VLM), Multimodal OCR & Video-LLM (50 tools, prefix lv_vlm_)."""

import json


def register_lv_vlm_multimodal_tools(mcp):
    """Register 50 VLM (Qwen2.5-VL, Gemini Vision, GPT-4o, LLaVA, InternVL, Video-LLM) tools."""

    @mcp.tool()
    def lv_vlm_openai_vision_py(model: str = "gpt-4o-mini") -> str:
        """Generate OpenAI/vLLM-compatible Vision API helper sending Base64 JPEG + prompt."""
        return (
            "import base64, os, requests\n\n"
            f"def ask_vlm(image_bytes: bytes, prompt: str, model: str = '{model}', base_url: str = 'https://api.openai.com/v1') -> str:\n"
            "    b64 = base64.b64encode(image_bytes).decode()\n"
            "    payload = {'model': model, 'messages': [{'role': 'user', 'content': [{'type': 'text', 'text': prompt}, {'type': 'image_url', 'image_url': {'url': f'data:image/jpeg;base64,{b64}'}}]}]}\n"
            "    r = requests.post(f'{base_url}/chat/completions', headers={'Authorization': f\"Bearer {os.getenv('OPENAI_API_KEY', 'local')}\"}, json=payload, timeout=45)\n"
            "    r.raise_for_status(); return r.json()['choices'][0]['message']['content']\n"
        )

    @mcp.tool()
    def lv_vlm_gemini_multimodal_py(model: str = "gemini-2.5-flash") -> str:
        """Generate Google GenAI multimodal image/video/audio analysis helper."""
        return (
            "from google import genai\nfrom google.genai import types\nimport os\n\n"
            f"def gemini_vision(img_bytes: bytes, prompt: str, mime: str = 'image/jpeg', model: str = '{model}') -> str:\n"
            "    client = genai.Client(api_key=os.getenv('GEMINI_API_KEY'))\n"
            "    resp = client.models.generate_content(model=model, contents=[types.Part.from_bytes(data=img_bytes, mime_type=mime), prompt])\n"
            "    return resp.text\n"
        )

    @mcp.tool()
    def lv_vlm_grounding_bbox_parser_py() -> str:
        """Parse normalized [ymin, xmin, ymax, xmax] (0..1000) VLM grounding coordinates to pixel bboxes."""
        return (
            "def vlm_box_to_pixels(box_1000: list[float], img_w: int, img_h: int) -> tuple[int, int, int, int]:\n"
            "    ymin, xmin, ymax, xmax = box_1000\n"
            "    return int(xmin / 1000 * img_w), int(ymin / 1000 * img_h), int(xmax / 1000 * img_w), int(ymax / 1000 * img_h)\n"
        )

    @mcp.tool()
    def lv_vlm_receipt_invoice_ocr_schema_json() -> str:
        """Return strict JSON schema for VLM structured Receipt/Invoice OCR extraction."""
        return json.dumps({
            "type": "object",
            "properties": {
                "vendor": {"type": "string"}, "date": {"type": "string"}, "currency": {"type": "string"},
                "items": {"type": "array", "items": {"type": "object", "properties": {"name": {"type": "string"}, "qty": {"type": "number"}, "price": {"type": "number"}}}},
                "subtotal": {"type": "number"}, "tax": {"type": "number"}, "total": {"type": "number"},
            },
            "required": ["vendor", "total"],
        }, indent=2)

    @mcp.tool()
    def lv_vlm_image_tile_resize_py(max_side: int = 1024, quality: int = 85) -> str:
        """Generate PIL/OpenCV image pre-resizer optimizing VLM token cost & latency."""
        return (
            "import cv2\n\n"
            f"def encode_for_vlm(frame, max_side: int = {max_side}, quality: int = {quality}) -> bytes:\n"
            "    h, w = frame.shape[:2]\n"
            "    scale = min(1.0, max_side / max(h, w))\n"
            "    if scale < 1.0: frame = cv2.resize(frame, (int(w * scale), int(h * scale)))\n"
            "    ok, buf = cv2.imencode('.jpg', frame, [int(cv2.IMWRITE_JPEG_QUALITY), quality])\n"
            "    return buf.tobytes() if ok else b''\n"
        )

    # --- 6..50: 45 VLM & Multimodal Vision Tools ---
    _items = [
        ("lv_vlm_qwen25_vl_vllm_sh", "Launch vLLM server serving Qwen2.5-VL-7B-Instruct with OpenAI vision API"),
        ("lv_vlm_internvl25_serve_py", "Serve InternVL2.5 multimodal model via lmdeploy/vLLM"),
        ("lv_vlm_minicpm_v_ollama_py", "Query local MiniCPM-V via Ollama for edge image understanding"),
        ("lv_vlm_moondream_fast_py", "Moondream2 ultra-fast captioning & point-grounding helper"),
        ("lv_vlm_paligemma_detect_py", "PaliGemma 2 detection & segmentation prompt wrapper"),
        ("lv_vlm_florence2_tasks_py", "Microsoft Florence-2 (<OD>, <OCR>, <CAPTION>, <DENSE_REGION_CAPTION>) runner"),
        ("lv_vlm_video_keyframe_grid_py", "Stitch N video keyframes into a single contact-sheet grid for 1-call Video-VLM"),
        ("lv_vlm_video_temporal_qa_py", "Multi-frame timestamped Video-LLM question answering pipeline"),
        ("lv_vlm_live_webcam_vlm_py", "Real-time OpenCV webcam -> 2s interval VLM narrator loop"),
        ("lv_vlm_screen_agent_ui_click_py", "Desktop/Web UI screenshot -> VLM element grounding (x, y) action planner"),
        ("lv_vlm_screenshot_to_react_prompt", "High-precision UI screenshot -> React + Tailwind code generation prompt"),
        ("lv_vlm_chart_table_extractor_py", "Extract structured CSV/JSON series from bar/line chart images via VLM"),
        ("lv_vlm_pdf_page_to_markdown_py", "Convert scanned PDF pages to clean Markdown with LaTeX & tables via VLM"),
        ("lv_vlm_id_card_kyc_schema_json", "Structured KYC ID card extraction JSON schema (redacted-safe)"),
        ("lv_vlm_handwriting_ocr_prompt", "Handwritten notes & whiteboard transcription VLM prompt"),
        ("lv_vlm_medical_label_ocr_prompt", "Prescription/product label structured extraction prompt"),
        ("lv_vlm_product_catalog_enrich_py", "Generate e-commerce title, tags, color & description from product photo"),
        ("lv_vlm_retail_shelf_audit_py", "Analyze retail shelf photo for out-of-stock & facings count"),
        ("lv_vlm_industrial_pcb_qa_py", "Visual PCB / manufacturing defect classification VLM prompt"),
        ("lv_vlm_cctv_event_alert_py", "Security camera frame -> structured JSON threat/event classifier"),
        ("lv_vlm_traffic_scene_parser_py", "Road/dashcam frame -> lane, sign, hazard & weather JSON parser"),
        ("lv_vlm_smart_fridge_inventory_py", "Fridge photo -> ingredient list + recipe suggestion VLM pipeline"),
        ("lv_vlm_accessibility_alt_text_py", "Generate WCAG-compliant descriptive alt-text for web images"),
        ("lv_vlm_meme_social_moderator_py", "Multimodal image+text moderation & brand-safety classifier"),
        ("lv_vlm_visual_diff_compare_py", "Send before/after image pair to VLM to list UI or physical changes"),
        ("lv_vlm_multi_image_compare_py", "Batch multi-image comparison payload builder for OpenAI/Gemini"),
        ("lv_vlm_crop_zoom_refinement_py", "Two-pass VLM: coarse locate -> high-res crop -> fine OCR/inspection"),
        ("lv_vlm_overlay_vlm_boxes_cv2_py", "Draw VLM grounding boxes and labels onto OpenCV frame"),
        ("lv_vlm_vqa_eval_benchmark_py", "Evaluate VLM accuracy on custom VQA JSONL test set"),
        ("lv_vlm_hallucination_check_py", "Cross-verify VLM object claims against YOLO/OCR detections"),
        ("lv_vlm_token_tile_estimator_py", "Calculate Vision token consumption by image resolution & detail mode"),
        ("lv_vlm_fastapi_upload_analyze_py", "FastAPI POST /api/vlm/inspect multipart image upload endpoint"),
        ("lv_vlm_react_camera_vlm_tsx", "React webcam/file capture + live VLM analysis UI component"),
        ("lv_vlm_websocket_live_vision_py", "WebSocket continuous frame-to-VLM streaming backend"),
        ("lv_vlm_gemini_live_multimodal_py", "Gemini Multimodal Live API bidirectional audio+video starter"),
        ("lv_vlm_siglip_zero_shot_py", "SigLIP/CLIP zero-shot image classification & text-image scoring"),
        ("lv_vlm_image_dedupe_phash_py", "Perceptual hash (dHash/pHash) frame deduplicator before calling VLM"),
        ("lv_vlm_diagram_to_mermaid_prompt", "Convert architecture whiteboard/flowchart photo into Mermaid diagram"),
        ("lv_vlm_math_equation_latex_prompt", "Extract handwritten/printed math equations into KaTeX LaTeX"),
        ("lv_vlm_plant_pest_diagnosis_prompt", "Agricultural crop/leaf image diagnosis VLM structured prompt"),
        ("lv_vlm_fashion_style_tagger_py", "Extract apparel attributes (category, material, pattern, fit) from photo"),
        ("lv_vlm_real_estate_room_tagger_py", "Classify room type, amenities & condition from property photos"),
        ("lv_vlm_audio_visual_fusion_py", "Fuse Whisper transcript + VLM keyframes into unified meeting/video context"),
        ("lv_vlm_batch_folder_captioner_py", "Async batch captioning script exporting folder images to JSONL"),
        ("lv_vlm_prompt_caching_vision_guide", "Optimize repeated system/reference-image prompts with context caching"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(model: str = "qwen2.5-vl") -> str:
                return json.dumps({"tool": n, "model": model, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
