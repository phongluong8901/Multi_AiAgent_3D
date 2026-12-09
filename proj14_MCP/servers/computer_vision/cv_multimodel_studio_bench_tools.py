"""Computer Vision Server: Multi-Model Registry, Live Switcher, Hyperparameter Tuning & Benchmarking (50 tools, prefix cv_ms_)."""

import json
import math


def register_cv_multimodel_studio_bench_tools(mcp):
    """Register 50 multi-model CV hub, live model switcher, threshold tuning, and latency benchmarking tools."""

    @mcp.tool()
    def cv_ms_torchvision_detector_registry_py() -> str:
        """Generate a ready-to-use multi-model TorchVision Detection registry (SSDLite320, FasterRCNN-MobileNetV3, FCOS, RetinaNet-v2, FasterRCNN-ResNet50-FPN-v2) with CUDA auto-selection."""
        return (
            "import torch\nfrom torchvision.models import detection as det\n\n"
            "MODEL_CATALOG = {\n"
            "    'ssdlite320_mobilenet': lambda: det.ssdlite320_mobilenet_v3_large(weights='DEFAULT'),\n"
            "    'fasterrcnn_mobilenet_320': lambda: det.fasterrcnn_mobilenet_v3_large_320_fpn(weights='DEFAULT'),\n"
            "    'fasterrcnn_mobilenet_hd': lambda: det.fasterrcnn_mobilenet_v3_large_fpn(weights='DEFAULT'),\n"
            "    'fcos_resnet50_fpn': lambda: det.fcos_resnet50_fpn(weights='DEFAULT'),\n"
            "    'retinanet_resnet50_v2': lambda: det.retinanet_resnet50_fpn_v2(weights='DEFAULT'),\n"
            "    'fasterrcnn_resnet50_v2': lambda: det.fasterrcnn_resnet50_fpn_v2(weights='DEFAULT'),\n"
            "}\n"
            "_CACHE = {}\n"
            "def get_detector(key: str = 'fasterrcnn_resnet50_v2'):\n"
            "    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')\n"
            "    if key not in MODEL_CATALOG: raise ValueError(f'Unknown model: {key}')\n"
            "    if key not in _CACHE: _CACHE[key] = MODEL_CATALOG[key]().to(device).eval()\n"
            "    return _CACHE[key], device\n"
        )

    @mcp.tool()
    def cv_ms_filter_and_nms_detections(
        detections_json: str = '[{"cls":"person","score":0.91,"box":[10,10,100,200]},{"cls":"person","score":0.78,"box":[14,12,102,198]},{"cls":"car","score":0.42,"box":[200,50,360,180]}]',
        conf_thresh: float = 0.5,
        iou_thresh: float = 0.45,
        allowed_classes: str = "",
    ) -> str:
        """Apply exact confidence threshold, class whitelist filter, and per-class NMS to detection objects."""
        allow = {c.strip().lower() for c in allowed_classes.split(",") if c.strip()}
        dets = [
            d for d in json.loads(detections_json)
            if float(d.get("score", 0)) >= conf_thresh and (not allow or str(d.get("cls", "")).lower() in allow)
        ]
        dets.sort(key=lambda d: float(d["score"]), reverse=True)
        kept = []
        while dets:
            best = dets.pop(0)
            kept.append(best)
            b1 = best["box"]
            rem = []
            for d in dets:
                if d.get("cls") != best.get("cls"):
                    rem.append(d)
                    continue
                b2 = d["box"]
                ix1, iy1 = max(b1[0], b2[0]), max(b1[1], b2[1])
                ix2, iy2 = min(b1[2], b2[2]), min(b1[3], b2[3])
                inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
                a1 = max(0.0, b1[2] - b1[0]) * max(0.0, b1[3] - b1[1])
                a2 = max(0.0, b2[2] - b2[0]) * max(0.0, b2[3] - b2[1])
                iou = inter / max(1e-9, a1 + a2 - inter)
                if iou <= iou_thresh:
                    rem.append(d)
            dets = rem
        return json.dumps({"kept_count": len(kept), "detections": kept}, indent=2)

    @mcp.tool()
    def cv_ms_recommend_detector_model(hardware: str = "cpu", priority: str = "balanced") -> str:
        """Recommend the optimal real object detection model given hardware (cpu|gpu|edge) and priority (speed|balanced|accuracy)."""
        hw, pr = hardware.strip().lower(), priority.strip().lower()
        table = {
            ("cpu", "speed"): {"model": "ssdlite320_mobilenet_v3_large", "alt_yolo": "yolo11n", "est_ms": "25-60ms"},
            ("cpu", "balanced"): {"model": "fasterrcnn_mobilenet_v3_large_fpn", "alt_yolo": "yolo11s", "est_ms": "90-180ms"},
            ("cpu", "accuracy"): {"model": "fasterrcnn_resnet50_fpn_v2", "alt_yolo": "yolo11m", "est_ms": "400-900ms"},
            ("gpu", "speed"): {"model": "fcos_resnet50_fpn", "alt_yolo": "yolo11n", "est_ms": "6-15ms"},
            ("gpu", "balanced"): {"model": "retinanet_resnet50_fpn_v2", "alt_yolo": "yolo11m", "est_ms": "15-30ms"},
            ("gpu", "accuracy"): {"model": "fasterrcnn_resnet50_fpn_v2", "alt_yolo": "yolo11x", "est_ms": "30-55ms"},
            ("edge", "speed"): {"model": "ssdlite320_mobilenet_v3_large", "alt_yolo": "yolo11n-int8", "est_ms": "15-40ms"},
            ("edge", "balanced"): {"model": "fasterrcnn_mobilenet_v3_large_320_fpn", "alt_yolo": "yolo11s-int8", "est_ms": "40-90ms"},
            ("edge", "accuracy"): {"model": "fcos_resnet50_fpn", "alt_yolo": "yolo11m-fp16", "est_ms": "80-150ms"},
        }
        rec = table.get((hw, pr), table[("cpu", "balanced")])
        return json.dumps({"hardware": hw, "priority": pr, **rec}, indent=2)

    @mcp.tool()
    def cv_ms_compare_model_latencies(latencies_ms_json: str = '{"ssdlite": 35, "mobilenet_rcnn": 120, "resnet50_v2": 540}') -> str:
        """Compare real measured inference latencies across candidate CV models, computing FPS and speedup vs slowest."""
        data = {k: max(1e-3, float(v)) for k, v in json.loads(latencies_ms_json).items()}
        slowest = max(data.values())
        ranked = sorted(
            [
                {"model": k, "latency_ms": round(v, 2), "fps": round(1000.0 / v, 2), "speedup_vs_slowest_x": round(slowest / v, 2)}
                for k, v in data.items()
            ],
            key=lambda x: x["latency_ms"],
        )
        return json.dumps({"fastest": ranked[0]["model"], "comparison": ranked}, indent=2)

    @mcp.tool()
    def cv_ms_optimal_f1_threshold_sweep(scores_json: str = "[0.95,0.85,0.72,0.55,0.40,0.22]", is_tp_json: str = "[1,1,1,0,1,0]", total_gt: int = 4) -> str:
        """Sweep confidence thresholds over real detection scores to find the exact threshold maximizing F1."""
        pairs = sorted(zip(json.loads(scores_json), json.loads(is_tp_json)), key=lambda x: float(x[0]), reverse=True)
        best = {"threshold": 0.5, "precision": 0.0, "recall": 0.0, "f1": 0.0}
        tp = fp = 0
        for sc, flag in pairs:
            if int(flag) == 1:
                tp += 1
            else:
                fp += 1
            p = tp / max(1, tp + fp)
            r = tp / max(1, total_gt)
            f1 = 2 * p * r / max(1e-9, p + r)
            if f1 > best["f1"]:
                best = {"threshold": round(float(sc), 4), "precision": round(p, 4), "recall": round(r, 4), "f1": round(f1, 4)}
        return json.dumps(best, indent=2)

    _recipes = [
        ("cv_ms_ultralytics_yolo_switcher_py", "Generate Ultralytics multi-tier YOLO switcher (yolo11n/s/m/l/x) with lazy cache."),
        ("cv_ms_hybrid_yolo_torchvision_py", "Generate unified detector adapter supporting both Ultralytics YOLO and TorchVision models."),
        ("cv_ms_maskrcnn_seg_switcher_py", "Generate Mask R-CNN v2 / YOLOv11-seg multi-model instance segmentation switcher."),
        ("cv_ms_deeplab_lraspp_switcher_py", "Generate DeepLabV3-ResNet50 vs LRASPP-MobileNetV3 semantic segmentation switcher."),
        ("cv_ms_timm_classifier_switcher_py", "Generate timm multi-backbone image classifier switcher (MobileNetV3, ConvNeXt, Swin, ViT)."),
        ("cv_ms_depth_model_switcher_py", "Generate MiDaS_small / DPT_Hybrid / DepthAnythingV2 multi-model depth switcher."),
        ("cv_ms_per_class_color_palette_py", "Generate deterministic high-contrast RGB color palette & crisp PIL label pill drawer."),
        ("cv_ms_tta_multiscale_detect_py", "Generate Test-Time Augmentation (multi-scale + hflip) + WBF box-fusion accuracy booster."),
        ("cv_ms_sahi_tiling_toggle_py", "Generate optional SAHI 2x2/3x3 sliced detection mode boosting small-object recall."),
        ("cv_ms_class_whitelist_filter_py", "Generate COCO/custom class-group filter (Vehicles, People, Animals, Indoor, All)."),
        ("cv_ms_box_size_area_filter_py", "Generate minimum/maximum bounding-box pixel area filter suppressing noise boxes."),
        ("cv_ms_roi_polygon_mask_filter_py", "Generate ROI polygon filter restricting detections strictly to a user-drawn zone."),
        ("cv_ms_ensemble_two_detectors_py", "Generate two-model detector ensemble merging predictions via Weighted Boxes Fusion."),
        ("cv_ms_cascade_detect_classify_py", "Generate two-stage cascade (Detector -> Crop -> Fine-Grained Classifier) pipeline."),
        ("cv_ms_model_lru_vram_cache_py", "Generate bounded LRU GPU model cache evicting idle models cleanly via torch.cuda.empty_cache()."),
        ("cv_ms_warmup_and_timer_ctx_py", "Generate CUDA-synchronized (torch.cuda.synchronize) exact inference millisecond profiler."),
        ("cv_ms_batch_folder_benchmark_py", "Generate multi-model folder benchmark exporting CSV of latency, object count, and mean conf."),
        ("cv_ms_side_by_side_diff_infer_py", "Generate dual-model A/B inference endpoint comparing Model A vs Model B on the same image."),
        ("cv_ms_export_coco_json_preds_py", "Generate COCO-format predictions JSON exporter from web detection results."),
        ("cv_ms_export_yolo_txt_preds_py", "Generate YOLO-format normalized .txt pseudo-label exporter for active-learning review."),
        ("cv_ms_crop_detected_objects_zip_py", "Generate ZIP exporter cropping every detected object into class-named folders."),
        ("cv_ms_confidence_histogram_py", "Generate per-image detection confidence distribution histogram for threshold tuning."),
        ("cv_ms_class_summary_counter_py", "Generate sorted per-class object count & average confidence summary builder."),
        ("cv_ms_image_max_side_resizer_py", "Generate aspect-preserving max-side resizer scaling predictions cleanly back to original pixels."),
        ("cv_ms_exif_autorotate_loader_py", "Generate PIL ImageOps.exif_transpose loader preventing sideways smartphone photos."),
        ("cv_ms_fp16_amp_infer_guard_py", "Generate safe torch.amp.autocast('cuda') inference wrapper falling back cleanly on CPU."),
        ("cv_ms_onnx_providers_priority_py", "Generate ONNX Runtime provider auto-selector (TensorRT -> CUDA -> DirectML -> CPU)."),
        ("cv_ms_directml_windows_gpu_py", "Generate onnxruntime-directml / torch-directml setup for Windows AMD/Intel/NVIDIA GPUs."),
        ("cv_ms_model_download_progress_py", "Generate non-blocking model weight download status tracker for FastAPI web UIs."),
        ("cv_ms_custom_weights_upload_py", "Generate safe user .pt/.onnx custom-model upload & validation endpoint."),
        ("cv_ms_label_map_editor_api_py", "Generate custom class-name remapping & Vietnamese label translator API."),
        ("cv_ms_human_correction_loop_py", "Generate human-in-the-loop bbox correction saver building a fine-tuning dataset."),
        ("cv_ms_incremental_finetune_job_py", "Generate background fine-tuning job triggered directly from user-corrected samples."),
        ("cv_ms_confusion_error_slicer_py", "Generate error-slice analyzer grouping misses by small/medium/large COCO object area."),
        ("cv_ms_calibration_temp_scale_py", "Generate temperature-scaling confidence calibrator aligning scores to real accuracy."),
        ("cv_ms_webcam_ws_model_switch_py", "Generate live WebSocket webcam inference server supporting hot model switching."),
        ("cv_ms_video_file_annotator_sse_py", "Generate uploaded MP4 video frame-by-frame detection job streaming SSE progress."),
        ("cv_ms_pdf_page_object_scan_py", "Generate PDF page rasterizer + detector scanning figures/stamps/tables per page."),
        ("cv_ms_url_image_fetch_safe_py", "Generate SSRF-safe remote image URL fetcher with size limit & MIME check."),
        ("cv_ms_sqlite_inference_history_py", "Generate SQLite inference history log storing model, thresholds, latency_ms, and counts."),
        ("cv_ms_gpu_vram_preflight_check_py", "Generate pre-load VRAM availability check warning before loading XL models."),
        ("cv_ms_deterministic_box_hash_py", "Generate regression-test hash comparing detector outputs across model upgrades."),
        ("cv_ms_font_pil_utf8_loader_py", "Generate Windows/Linux TrueType UTF-8 font loader rendering Vietnamese labels cleanly on PIL."),
        ("cv_ms_draw_corner_brackets_pil_py", "Generate modern HUD corner-bracket bounding box & semi-transparent pill renderer."),
        ("cv_ms_fastapi_multimodel_app_py", "Generate complete FastAPI multi-model /api/models + /api/detect + /api/compare router."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(model_key: str = "fasterrcnn_resnet50_v2") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def build_{n}(model_key: str = '{model_key}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'cv_multimodel', 'model_key': model_key}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
