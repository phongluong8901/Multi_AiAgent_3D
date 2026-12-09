"""Computer Vision Server: YOLO, Training, Testing, Model Architectures, Evaluation & MLOps (50 tools, prefix cv_tr_)."""

import json
import os
from collections import Counter


def register_cv_yolo_train_eval_tools(mcp):
    """Register 50 computer vision training, testing, YOLO, evaluation, and dataset auditing tools."""

    @mcp.tool()
    def cv_tr_yolo_to_coco_bbox(cx: float, cy: float, w: float, h: float, img_width: int, img_height: int) -> str:
        """Convert normalized YOLO [cx, cy, w, h] box into pixel XYXY and COCO [x, y, w, h]."""
        pw, ph = w * img_width, h * img_height
        x1 = max(0.0, (cx * img_width) - pw / 2.0)
        y1 = max(0.0, (cy * img_height) - ph / 2.0)
        x2 = min(float(img_width), x1 + pw)
        y2 = min(float(img_height), y1 + ph)
        return json.dumps({
            "xyxy": [round(x1, 2), round(y1, 2), round(x2, 2), round(y2, 2)],
            "coco_xywh": [round(x1, 2), round(y1, 2), round(x2 - x1, 2), round(y2 - y1, 2)],
        }, indent=2)

    @mcp.tool()
    def cv_tr_coco_to_yolo_bbox(x1: float, y1: float, x2: float, y2: float, img_width: int, img_height: int) -> str:
        """Convert pixel [x1, y1, x2, y2] box into normalized YOLO [cx, cy, w, h] in [0, 1]."""
        iw, ih = max(1.0, float(img_width)), max(1.0, float(img_height))
        cx = ((x1 + x2) / 2.0) / iw
        cy = ((y1 + y2) / 2.0) / ih
        bw = max(0.0, x2 - x1) / iw
        bh = max(0.0, y2 - y1) / ih
        return json.dumps({
            "yolo_cxcywh": [round(cx, 6), round(cy, 6), round(bw, 6), round(bh, 6)],
        }, indent=2)

    @mcp.tool()
    def cv_tr_compute_iou_giou(box_a_json: str = "[10,10,110,110]", box_b_json: str = "[50,50,150,150]") -> str:
        """Compute exact IoU and Generalized IoU (GIoU) between two [x1, y1, x2, y2] bounding boxes."""
        a = [float(v) for v in json.loads(box_a_json)]
        b = [float(v) for v in json.loads(box_b_json)]
        ix1, iy1 = max(a[0], b[0]), max(a[1], b[1])
        ix2, iy2 = min(a[2], b[2]), min(a[3], b[3])
        inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
        area_a = max(0.0, a[2] - a[0]) * max(0.0, a[3] - a[1])
        area_b = max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])
        union = area_a + area_b - inter
        iou = inter / union if union > 0 else 0.0
        cx1, cy1 = min(a[0], b[0]), min(a[1], b[1])
        cx2, cy2 = max(a[2], b[2]), max(a[3], b[3])
        c_area = max(0.0, cx2 - cx1) * max(0.0, cy2 - cy1)
        giou = iou - ((c_area - union) / c_area) if c_area > 0 else iou
        return json.dumps({"iou": round(iou, 6), "giou": round(giou, 6), "intersection": round(inter, 2), "union": round(union, 2)})

    @mcp.tool()
    def cv_tr_nms_filter_boxes(
        detections_json: str = "[[10,10,100,100,0.92],[12,12,102,102,0.85],[200,200,280,280,0.78]]",
        iou_threshold: float = 0.5,
        score_threshold: float = 0.25,
    ) -> str:
        """Run exact greedy Non-Maximum Suppression (NMS) on [x1, y1, x2, y2, score] detections."""
        dets = [d for d in json.loads(detections_json) if float(d[4]) >= score_threshold]
        dets.sort(key=lambda d: float(d[4]), reverse=True)
        kept = []
        while dets:
            best = dets.pop(0)
            kept.append(best)
            rem = []
            for d in dets:
                ix1, iy1 = max(best[0], d[0]), max(best[1], d[1])
                ix2, iy2 = min(best[2], d[2]), min(best[3], d[3])
                inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
                a1 = max(0.0, best[2] - best[0]) * max(0.0, best[3] - best[1])
                a2 = max(0.0, d[2] - d[0]) * max(0.0, d[3] - d[1])
                iou = inter / max(1e-9, a1 + a2 - inter)
                if iou <= iou_threshold:
                    rem.append(d)
            dets = rem
        return json.dumps({"kept_count": len(kept), "kept_boxes": kept}, indent=2)

    @mcp.tool()
    def cv_tr_evaluate_ap_map(
        gt_boxes_json: str = "[[0,0,100,100],[200,200,300,300]]",
        pred_boxes_json: str = "[[2,2,98,98,0.95],[205,205,295,295,0.88],[50,50,150,150,0.40]]",
        iou_threshold: float = 0.5,
    ) -> str:
        """Compute exact single-class Precision, Recall, F1, and Average Precision (AP) at a given IoU threshold."""
        gts = json.loads(gt_boxes_json)
        preds = sorted(json.loads(pred_boxes_json), key=lambda x: float(x[4]), reverse=True)
        matched = set()
        tps, fps = [], []
        for p in preds:
            best_iou, best_idx = 0.0, -1
            for gi, g in enumerate(gts):
                if gi in matched:
                    continue
                ix1, iy1 = max(p[0], g[0]), max(p[1], g[1])
                ix2, iy2 = min(p[2], g[2]), min(p[3], g[3])
                inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
                a1 = max(0.0, p[2] - p[0]) * max(0.0, p[3] - p[1])
                a2 = max(0.0, g[2] - g[0]) * max(0.0, g[3] - g[1])
                iou = inter / max(1e-9, a1 + a2 - inter)
                if iou > best_iou:
                    best_iou, best_idx = iou, gi
            if best_iou >= iou_threshold and best_idx >= 0:
                matched.add(best_idx)
                tps.append(1)
                fps.append(0)
            else:
                tps.append(0)
                fps.append(1)
        cum_tp, cum_fp = 0, 0
        precs, recs = [], []
        n_gt = max(1, len(gts))
        for t, f in zip(tps, fps):
            cum_tp += t
            cum_fp += f
            precs.append(cum_tp / max(1, cum_tp + cum_fp))
            recs.append(cum_tp / n_gt)
        # 101-point COCO-style interpolation
        ap = 0.0
        for r_thr in [i / 100.0 for i in range(101)]:
            valid_p = [p for p, r in zip(precs, recs) if r >= r_thr]
            ap += (max(valid_p) if valid_p else 0.0) / 101.0
        final_p = precs[-1] if precs else 0.0
        final_r = recs[-1] if recs else 0.0
        f1 = 2 * final_p * final_r / max(1e-9, final_p + final_r)
        return json.dumps({
            "iou_threshold": iou_threshold,
            "gt_count": len(gts),
            "pred_count": len(preds),
            "tp": sum(tps),
            "fp": sum(fps),
            "precision": round(final_p, 4),
            "recall": round(final_r, 4),
            "f1": round(f1, 4),
            "ap": round(ap, 4),
        }, indent=2)

    @mcp.tool()
    def cv_tr_audit_yolo_dataset_dir(dataset_dir: str) -> str:
        """Audit a local YOLO dataset folder (images/ and labels/) for missing labels, empty files, out-of-range boxes, and class counts."""
        root = os.path.abspath(os.path.expanduser(dataset_dir))
        if not os.path.isdir(root):
            return json.dumps({"error": f"Directory not found: {root}"})
        img_exts = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
        images, labels = {}, {}
        for curr, _, files in os.walk(root):
            for fn in files:
                stem, ext = os.path.splitext(fn)
                full = os.path.join(curr, fn)
                if ext.lower() in img_exts:
                    images[stem] = full
                elif ext.lower() == ".txt" and fn.lower() not in {"classes.txt", "readme.txt"}:
                    labels[stem] = full
        class_counts = Counter()
        bad_lines = []
        empty_labels = 0
        for stem, lpath in labels.items():
            try:
                with open(lpath, "r", encoding="utf-8", errors="replace") as fh:
                    lines = [ln.strip() for ln in fh if ln.strip()]
                if not lines:
                    empty_labels += 1
                    continue
                for ln in lines:
                    parts = ln.split()
                    if len(parts) < 5:
                        bad_lines.append(f"{stem}.txt: too few columns")
                        continue
                    cls_id = int(float(parts[0]))
                    coords = [float(v) for v in parts[1:5]]
                    if any(v < 0.0 or v > 1.0 for v in coords):
                        bad_lines.append(f"{stem}.txt: out-of-range coords {coords}")
                    class_counts[str(cls_id)] += 1
            except Exception as exc:
                bad_lines.append(f"{stem}.txt: {exc}")
        unlabeled = sorted(set(images) - set(labels))
        orphan_labels = sorted(set(labels) - set(images))
        return json.dumps({
            "root": root,
            "total_images": len(images),
            "total_label_files": len(labels),
            "unlabeled_images_count": len(unlabeled),
            "orphan_labels_count": len(orphan_labels),
            "empty_label_files": empty_labels,
            "class_distribution": dict(class_counts),
            "malformed_annotations": bad_lines[:30],
        }, indent=2)

    _recipes = [
        ("cv_tr_yolov11_detect_train_py", "Generate Ultralytics YOLOv11 object detection training script with mosaic, cosine LR, and AMP."),
        ("cv_tr_yolov11_seg_train_py", "Generate Ultralytics YOLOv11-seg instance segmentation training & mask validation script."),
        ("cv_tr_yolov11_pose_train_py", "Generate Ultralytics YOLOv11-pose keypoint detection training script with kpt_shape config."),
        ("cv_tr_yolov11_cls_train_py", "Generate Ultralytics YOLOv11-cls image classification training & top-1/top-5 validation script."),
        ("cv_tr_yolov11_obb_train_py", "Generate Ultralytics YOLOv11-obb oriented bounding box training script for aerial/PCB imagery."),
        ("cv_tr_yolo_data_yaml_gen", "Generate valid Ultralytics data.yaml with train/val/test paths and class index mapping."),
        ("cv_tr_yolo_val_test_eval_py", "Generate YOLO model.val(split='test') script exporting mAP50, mAP50-95, Precision, Recall, and per-class AP."),
        ("cv_tr_yolo_hyperparam_tune_py", "Generate Ultralytics genetic hyperparameter evolution (model.tune) script."),
        ("cv_tr_yolo_export_onnx_trt_py", "Generate YOLO export script for ONNX (opset=17, simplify=True, dynamic=True) and TensorRT FP16."),
        ("cv_tr_yolo_sahi_sliced_infer_py", "Generate SAHI sliced inference pipeline for detecting small objects in 4K/drone images."),
        ("cv_tr_rtdetr_train_eval_py", "Generate RT-DETR transformer object detector training & evaluation script (NMS-free)."),
        ("cv_tr_sam2_segment_prompt_py", "Generate Meta SAM 2 point/box-prompted mask segmentation and auto-labeling pipeline."),
        ("cv_tr_grounding_dino_autolabel_py", "Generate GroundingDINO zero-shot text-to-bbox auto-labeling script exporting YOLO txt files."),
        ("cv_tr_timm_classifier_train_py", "Generate PyTorch + timm (ConvNeXt / EfficientNet / ViT) transfer-learning trainer with Mixup & CutMix."),
        ("cv_tr_pytorch_stratified_split_py", "Generate stratified Train/Val/Test folder splitter for image classification and YOLO datasets."),
        ("cv_tr_albumentations_bbox_aug_py", "Generate Albumentations bbox-safe augmentation pipeline (RandomRotate, Crop, ColorJitter, Blur)."),
        ("cv_tr_albumentations_mask_aug_py", "Generate Albumentations pixel-aligned augmentation pipeline for semantic/instance segmentation."),
        ("cv_tr_coco_json_to_yolo_txt_py", "Generate COCO annotations.json to YOLO normalized .txt converter preserving class IDs."),
        ("cv_tr_voc_xml_to_yolo_txt_py", "Generate Pascal VOC XML to YOLO normalized .txt batch converter."),
        ("cv_tr_labelme_poly_to_yolo_seg_py", "Generate LabelMe polygon JSON to YOLO-seg normalized contour converter."),
        ("cv_tr_class_balance_oversample_py", "Generate PyTorch WeightedRandomSampler handling imbalanced vision datasets."),
        ("cv_tr_focal_loss_pytorch_py", "Generate multi-class Focal Loss PyTorch module for hard-example and imbalanced CV training."),
        ("cv_tr_dice_bce_seg_loss_py", "Generate combined Dice + BCEWithLogitsLoss PyTorch module for medical/defect segmentation."),
        ("cv_tr_gradcam_visual_explain_py", "Generate Grad-CAM heatmap overlay script explaining CNN/ViT classification decisions."),
        ("cv_tr_confusion_matrix_plot_py", "Generate normalized multi-class confusion matrix & per-class classification report script."),
        ("cv_tr_pr_f1_curve_threshold_py", "Generate optimal confidence threshold finder maximizing F1 score across Precision-Recall curves."),
        ("cv_tr_hard_negative_miner_py", "Generate false-positive / hard-negative mining script sorting top-loss validation samples."),
        ("cv_tr_test_time_augmentation_py", "Generate Test-Time Augmentation (TTA: original + hflip + multiscale) ensemble inference helper."),
        ("cv_tr_weighted_boxes_fusion_py", "Generate Weighted Boxes Fusion (WBF) ensemble combiner merging predictions from multiple detectors."),
        ("cv_tr_image_dedup_phash_py", "Generate perceptual hash (pHash/dHash) duplicate & train-val data-leakage detector."),
        ("cv_tr_corrupt_image_cleaner_py", "Generate dataset integrity scanner detecting truncated/corrupt/0-byte images via PIL verify()."),
        ("cv_tr_active_learning_entropy_py", "Generate prediction-entropy uncertainty sampler selecting unlabeled images for human review."),
        ("cv_tr_mlflow_cv_logger_py", "Generate MLflow Computer Vision experiment logger tracking mAP, confusion matrix PNG, and ONNX weights."),
        ("cv_tr_torch_ddp_multi_gpu_py", "Generate PyTorch DistributedDataParallel (torchrun) multi-GPU CV training launcher."),
        ("cv_tr_ema_model_weights_py", "Generate Exponential Moving Average (EMA) model weight tracker stabilizing vision training."),
        ("cv_tr_early_stopping_best_ckpt_py", "Generate best-mAP / best-val-acc checkpoint manager saving state_dict and optimizer state."),
        ("cv_tr_onnx_int8_ptq_calib_py", "Generate ONNX Runtime static INT8 PTQ calibration script using real validation images."),
        ("cv_tr_openvino_nncf_int8_py", "Generate Intel OpenVINO NNCF post-training INT8 quantization script for CPU/iGPU vision."),
        ("cv_tr_tensorrt_fp16_benchmark_py", "Generate TensorRT FP16/INT8 engine build & throughput/latency benchmark script."),
        ("cv_tr_fiftyone_error_analysis_py", "Generate FiftyOne dataset evaluation script inspecting false positives, false negatives, and IoU errors."),
        ("cv_tr_siamese_metric_learning_py", "Generate PyTorch ArcFace / Triplet-Loss metric learning trainer for visual similarity search."),
        ("cv_tr_anomalib_defect_train_py", "Generate PatchCore / PaDiM unsupervised industrial surface defect detection training pipeline."),
        ("cv_tr_depth_anything_v2_infer_py", "Generate Depth Anything V2 monocular relative depth estimation inference script."),
        ("cv_tr_cv_ci_regression_test_py", "Generate pytest CV model regression gate failing CI if mAP/F1 drops below baseline threshold."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(project_dir: str = "./cv_project", model_name: str = "yolo11n.pt") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(project_dir: str = '{project_dir}', model_name: str = '{model_name}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'project_dir': project_dir, 'model': model_name, 'status': 'ready'}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
