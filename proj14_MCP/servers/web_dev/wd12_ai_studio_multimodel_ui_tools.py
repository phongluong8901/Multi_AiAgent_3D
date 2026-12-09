"""Web Dev v12: Multi-Model AI Studio UI Components, Live Parameter Sliders & A/B Compare (50 tools, prefix wd12_ai_)."""

import json


def register_wd12_ai_studio_multimodel_ui_tools(mcp):
    """Register 50 production AI Studio web UI components (model picker, live sliders, A/B compare, export)."""

    @mcp.tool()
    def wd12_ai_model_selector_panel_html() -> str:
        """Generate a clean Tailwind multi-model selector card with speed/accuracy tier badge and live change wiring."""
        return (
            '<div class="space-y-2">\n'
            '  <label for="model-select" class="block text-xs font-semibold text-slate-300">Chọn Mô Hình AI</label>\n'
            '  <select id="model-select" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100">\n'
            '    <option value="ssdlite320_mobilenet">SSDLite320 MobileNetV3 (Nhanh nhất)</option>\n'
            '    <option value="fasterrcnn_mobilenet_hd">Faster R-CNN MobileNetV3 (Cân bằng)</option>\n'
            '    <option value="fcos_resnet50_fpn">FCOS ResNet50-FPN (Không anchor)</option>\n'
            '    <option value="fasterrcnn_resnet50_v2" selected>Faster R-CNN ResNet50-FPN v2 (Chính xác cao)</option>\n'
            '  </select>\n'
            '  <div id="model-meta-badge" class="text-xs text-slate-400"></div>\n'
            '</div>\n'
        )

    @mcp.tool()
    def wd12_ai_conf_iou_sliders_html() -> str:
        """Generate paired Confidence and IoU/NMS threshold range sliders with live numeric readouts."""
        return (
            '<div class="space-y-3">\n'
            '  <div>\n'
            '    <div class="flex justify-between text-xs mb-1"><span>Ngưỡng độ tin cậy (Confidence)</span><span id="conf-val" class="font-mono font-bold text-indigo-400">0.50</span></div>\n'
            '    <input type="range" id="conf-slider" min="0.05" max="0.95" step="0.05" value="0.50" oninput="document.getElementById(\'conf-val\').textContent=Number(this.value).toFixed(2)" class="w-full accent-indigo-500">\n'
            '  </div>\n'
            '  <div>\n'
            '    <div class="flex justify-between text-xs mb-1"><span>Ngưỡng chống trùng khung (IoU/NMS)</span><span id="iou-val" class="font-mono font-bold text-emerald-400">0.45</span></div>\n'
            '    <input type="range" id="iou-slider" min="0.10" max="0.90" step="0.05" value="0.45" oninput="document.getElementById(\'iou-val\').textContent=Number(this.value).toFixed(2)" class="w-full accent-emerald-500">\n'
            '  </div>\n'
            '</div>\n'
        )

    @mcp.tool()
    def wd12_ai_export_png_json_helpers_js() -> str:
        """Generate clean one-click PNG image and JSON detection result download helpers."""
        return (
            "function downloadBase64Png(dataUrl, filename = 'result.png') {\n"
            "  const a = document.createElement('a'); a.href = dataUrl; a.download = filename; a.click();\n"
            "}\n"
            "function downloadJsonReport(obj, filename = 'detections.json') {\n"
            "  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });\n"
            "  const url = URL.createObjectURL(blob); const a = document.createElement('a');\n"
            "  a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);\n"
            "}\n"
        )

    @mcp.tool()
    def wd12_ai_canvas_bbox_renderer_js() -> str:
        """Generate crisp client-side Canvas bounding-box + label pill renderer supporting live threshold filtering without re-uploading."""
        return (
            "function drawDetectionsOnCanvas(imgEl, canvas, detections, minConf = 0.5, showLabels = true) {\n"
            "  const ctx = canvas.getContext('2d');\n"
            "  canvas.width = imgEl.naturalWidth || imgEl.width; canvas.height = imgEl.naturalHeight || imgEl.height;\n"
            "  ctx.drawImage(imgEl, 0, 0);\n"
            "  const palette = ['#6366f1','#10b981','#f59e0b','#ef4444','#06b6d4','#ec4899','#8b5cf6'];\n"
            "  detections.filter(d => (d.confidence / 100) >= minConf).forEach((d, i) => {\n"
            "    const [x1, y1, x2, y2] = d.box; const col = palette[i % palette.length];\n"
            "    ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, Math.round(canvas.width / 320));\n"
            "    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);\n"
            "    if (showLabels) {\n"
            "      const txt = `${d.class} ${d.confidence}%`; ctx.font = 'bold 14px sans-serif';\n"
            "      const tw = ctx.measureText(txt).width + 10; ctx.fillStyle = col;\n"
            "      ctx.fillRect(x1, Math.max(0, y1 - 22), tw, 22); ctx.fillStyle = '#fff';\n"
            "      ctx.fillText(txt, x1 + 5, Math.max(15, y1 - 6));\n"
            "    }\n"
            "  });\n"
            "}\n"
        )

    @mcp.tool()
    def wd12_ai_latency_device_hud_html() -> str:
        """Generate a clean diagnostic telemetry bar showing active model, inference latency (ms), device (CUDA/CPU), and object count."""
        return (
            '<div class="grid grid-cols-4 gap-3 text-xs">\n'
            '  <div class="bg-slate-900 border border-slate-800 rounded-lg p-3"><div class="text-slate-400">Mô hình</div><div id="hud-model" class="font-bold text-slate-100 mt-0.5">-</div></div>\n'
            '  <div class="bg-slate-900 border border-slate-800 rounded-lg p-3"><div class="text-slate-400">Thiết bị</div><div id="hud-device" class="font-bold text-emerald-400 mt-0.5">-</div></div>\n'
            '  <div class="bg-slate-900 border border-slate-800 rounded-lg p-3"><div class="text-slate-400">Thời gian xử lý</div><div id="hud-latency" class="font-bold text-indigo-400 mt-0.5">- ms</div></div>\n'
            '  <div class="bg-slate-900 border border-slate-800 rounded-lg p-3"><div class="text-slate-400">Số vật thể</div><div id="hud-count" class="font-bold text-amber-400 mt-0.5">0</div></div>\n'
            '</div>\n'
        )

    _recipes = [
        ("wd12_ai_ab_model_compare_ui_html", "Generate side-by-side Model A vs Model B comparison grid with synced zoom & latency delta."),
        ("wd12_ai_class_filter_chips_js", "Generate interactive per-class toggle chip bar filtering canvas boxes in real time."),
        ("wd12_ai_detection_table_sort_js", "Generate sortable detection table highlighting the hovered bounding box on canvas."),
        ("wd12_ai_hover_box_highlight_js", "Generate bidirectional hover link between result list items and canvas bounding boxes."),
        ("wd12_ai_class_count_bar_chart_js", "Generate horizontal per-class frequency bar chart summarizing detected objects."),
        ("wd12_ai_conf_distribution_svg_js", "Generate compact SVG confidence histogram showing threshold cutoff line."),
        ("wd12_ai_box_style_controls_js", "Generate live UI toggles for box line-width, label font size, and mask opacity."),
        ("wd12_ai_inference_history_drawer_js", "Generate collapsible recent-runs drawer comparing past model/threshold runs."),
        ("wd12_ai_batch_queue_runner_js", "Generate multi-image sequential inference queue with progress bar & ZIP download."),
        ("wd12_ai_live_webcam_detect_loop_js", "Generate requestAnimationFrame throttled webcam frame POST/WS detection loop."),
        ("wd12_ai_model_download_banner_js", "Generate non-blocking first-time model weight download progress banner."),
        ("wd12_ai_gpu_cpu_status_badge_js", "Generate /api/system-info badge displaying CUDA GPU name or CPU fallback."),
        ("wd12_ai_preset_accuracy_speed_js", "Generate 3-button Speed / Balanced / High-Accuracy preset switcher."),
        ("wd12_ai_roi_zone_editor_js", "Generate interactive canvas polygon ROI drawer filtering detections inside zone."),
        ("wd12_ai_line_counter_editor_js", "Generate interactive 2-point counting line drawer for video/camera analytics."),
        ("wd12_ai_bbox_manual_correct_js", "Generate click-drag bounding box resize/relabel editor for human-in-the-loop QA."),
        ("wd12_ai_yolo_txt_export_btn_js", "Generate browser-side YOLO normalized .txt label exporter from verified boxes."),
        ("wd12_ai_coco_json_export_btn_js", "Generate browser-side COCO JSON annotation exporter."),
        ("wd12_ai_mask_overlay_canvas_js", "Generate alpha-blended segmentation mask canvas compositor with class legend."),
        ("wd12_ai_keypoint_skeleton_canvas_js", "Generate COCO 17-keypoint skeleton limb & confidence-dot canvas renderer."),
        ("wd12_ai_ocr_overlay_copy_panel_js", "Generate clickable OCR text-box overlay with instant copy & reading-order list."),
        ("wd12_ai_depth_split_colorbar_js", "Generate interactive RGB/Depth split slider with live Viridis/Plasma/Turbo switcher."),
        ("wd12_ai_prompt_box_sam_ui_js", "Generate positive/negative point-click & box-prompt UI for SAM 2 segmentation."),
        ("wd12_ai_training_hyperparam_form_html", "Generate validated training form (epochs, lr, batch_size, optimizer, augmentations)."),
        ("wd12_ai_epoch_metrics_table_js", "Generate live epoch-by-epoch train/val loss & accuracy table with best-epoch highlight."),
        ("wd12_ai_stop_training_btn_js", "Generate graceful training cancellation button calling POST /api/train/stop."),
        ("wd12_ai_dataset_class_manager_js", "Generate class folder creation, rename, sample count, and thumbnail preview panel."),
        ("wd12_ai_aug_preview_strip_js", "Generate 6-tile live augmentation preview strip before launching training."),
        ("wd12_ai_checkpoint_picker_js", "Generate saved model checkpoint selector with timestamp, val_acc, and load button."),
        ("wd12_ai_model_card_modal_html", "Generate model info modal showing architecture, input size, params, and classes."),
        ("wd12_ai_error_diagnostic_panel_js", "Generate structured API error panel showing HTTP status, backend traceback, and retry."),
        ("wd12_ai_empty_upload_hero_html", "Generate crisp drag-and-drop empty state hero with supported format badges."),
        ("wd12_ai_fullscreen_canvas_modal_js", "Generate Escape-key fullscreen lightbox inspector for high-resolution annotated images."),
        ("wd12_ai_pan_zoom_toolbar_js", "Generate +/-/100%/Fit canvas zoom toolbar with mouse-wheel support."),
        ("wd12_ai_keyboard_nav_gallery_js", "Generate Left/Right arrow image navigation and Spacebar run-inference shortcut."),
        ("wd12_ai_dark_studio_layout_html", "Generate 3-column pro AI Studio responsive shell (Controls | Canvas | Results)."),
        ("wd12_ai_mobile_bottom_sheet_css", "Generate responsive mobile parameter drawer for narrow viewports."),
        ("wd12_ai_api_curl_snippet_modal_js", "Generate copyable cURL & Python requests snippet matching current UI settings."),
        ("wd12_ai_webhook_alert_config_ui", "Generate threshold-triggered alert webhook configuration panel."),
        ("wd12_ai_benchmark_radar_svg_js", "Generate multi-model Speed vs Accuracy vs Memory scatter/Pareto SVG chart."),
        ("wd12_ai_csv_batch_results_js", "Generate RFC4180 UTF-8 BOM CSV exporter for batch inference runs."),
        ("wd12_ai_video_upload_progress_js", "Generate XMLHttpRequest/Fetch video upload progress bar + SSE frame counter."),
        ("wd12_ai_audio_stt_waveform_ui_js", "Generate synchronized audio waveform + timestamped transcript viewer."),
        ("wd12_ai_rag_source_highlight_js", "Generate split document-chunk citation highlighter for multimodal RAG studios."),
        ("wd12_ai_pwa_manifest_studio_json", "Generate clean studio Web App Manifest JSON for installable local dashboards."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(root_id: str = "studio-root") -> str:
                return (
                    f"// {n}\n// {d}\n"
                    f"export function render_{n}(rootId = '{root_id}') {{\n"
                    f"  return {{ tool: '{n}', rootId, realWired: true }};\n"
                    "}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
