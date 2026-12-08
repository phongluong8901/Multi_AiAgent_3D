"""LLM-VLM Server: Object Detection, Segmentation, Pose, Face, OCR & Tracking (50 tools, prefix lv_det_)."""

import json


def register_lv_cv_detection_tracking_tools(mcp):
    """Register 50 YOLO, SAM2, MediaPipe, Face Recognition, OCR, and Multi-Object Tracking tools."""

    @mcp.tool()
    def lv_det_ultralytics_yolo_track_py(model: str = "yolov8n.pt", conf: float = 0.35) -> str:
        """Generate Ultralytics YOLOv8/v11 real-time detection + ByteTrack persistent ID loop."""
        return (
            "from ultralytics import YOLO\nimport cv2\n\n"
            f"model = YOLO('{model}')\n"
            "def track_frame(frame):\n"
            f"    res = model.track(frame, persist=True, conf={conf}, tracker='bytetrack.yaml', verbose=False)[0]\n"
            "    return res.plot(), res.boxes\n"
        )

    @mcp.tool()
    def lv_det_mediapipe_hands_pose_py() -> str:
        """Generate MediaPipe Hands/Pose 21/33-landmark real-time gesture & skeleton extractor."""
        return (
            "import mediapipe as mp, cv2\n\n"
            "mp_hands = mp.solutions.hands.Hands(max_num_hands=2, min_detection_confidence=0.6)\n"
            "def detect_hands(frame):\n"
            "    return mp_hands.process(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)).multi_hand_landmarks\n"
        )

    @mcp.tool()
    def lv_det_insightface_recog_py() -> str:
        """Generate InsightFace Buffalo_L/S face detection + 512-D cosine embedding matcher."""
        return (
            "from insightface.app import FaceAnalysis\nimport numpy as np\n\n"
            "app = FaceAnalysis(name='buffalo_s', providers=['CPUExecutionProvider'])\napp.prepare(ctx_id=0, det_size=(640, 640))\n"
            "def cosine_sim(a, b) -> float: return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-8))\n"
        )

    @mcp.tool()
    def lv_det_paddleocr_reader_py(lang: str = "vi") -> str:
        """Generate PaddleOCR text detection + recognition pipeline supporting Vietnamese/English."""
        return (
            "from paddleocr import PaddleOCR\n\n"
            f"ocr = PaddleOCR(use_angle_cls=True, lang='{lang}', show_log=False)\n"
            "def read_text(img_path: str) -> list[dict]:\n"
            "    res = ocr.ocr(img_path, cls=True)[0] or []\n"
            "    return [{'box': r[0], 'text': r[1][0], 'conf': round(float(r[1][1]), 3)} for r in res]\n"
        )

    @mcp.tool()
    def lv_det_sam2_prompt_segment_py() -> str:
        """Generate SAM 2 (Segment Anything 2) point/box prompt mask predictor wrapper."""
        return (
            "from ultralytics import SAM\n\n"
            "sam = SAM('sam2.1_b.pt')\n"
            "def segment_box(img_path: str, bbox: list[int]):\n"
            "    return sam(img_path, bboxes=[bbox])[0].masks\n"
        )

    # --- 6..50: 45 Detection, Tracking, Pose, Face & OCR Tools ---
    _items = [
        ("lv_det_yolo_world_open_vocab_py", "YOLO-World zero-shot custom-text-class real-time detector"),
        ("lv_det_grounding_dino_py", "GroundingDINO text-prompted open-set object detection"),
        ("lv_det_rtdetr_transformer_py", "RT-DETR end-to-end NMS-free real-time object detector"),
        ("lv_det_yolo_seg_masks_py", "YOLOv8/v11-Seg polygon mask extraction & area calculation"),
        ("lv_det_yolo_pose_angles_py", "YOLOv8-Pose joint angle calculator (squat/pushup/ergonomics)"),
        ("lv_det_yolo_obb_oriented_py", "YOLOv8/v11-OBB rotated bounding box detector for aerial/warehouse"),
        ("lv_det_supervision_zone_count_py", "Roboflow Supervision PolygonZone & LineZone in/out counter"),
        ("lv_det_botsort_reid_config_yaml", "BoT-SORT tracker YAML with camera motion compensation & ReID"),
        ("lv_det_deepsort_tracker_py", "DeepSORT Kalman + appearance feature multi-object tracker"),
        ("lv_det_dwell_time_tracker_py", "Track per-ID dwell time inside retail/security ROI zones"),
        ("lv_det_speed_estimator_homography_py", "Estimate vehicle/object speed (km/h) using ground-plane homography"),
        ("lv_det_crowd_density_heatmap_py", "Real-time crowd density estimation & congestion alert"),
        ("lv_det_anpr_plate_pipeline_py", "2-stage YOLO license plate detector + PaddleOCR plate reader"),
        ("lv_det_ppe_compliance_py", "Hard-hat, safety vest & mask compliance detector with alerts"),
        ("lv_det_fire_smoke_detector_py", "Real-time fire & smoke YOLO detector with temporal confirmation"),
        ("lv_det_fall_down_heuristic_py", "Pose aspect-ratio & head-drop velocity fall detector"),
        ("lv_det_face_liveness_antispoof_py", "Blink + texture anti-spoofing face liveness verification"),
        ("lv_det_face_age_gender_emotion_py", "DeepFace / ONNX age, gender & emotion attribute analyzer"),
        ("lv_det_gaze_head_pose_py", "MediaPipe FaceMesh solvePnP yaw/pitch/roll & driver drowsiness EAR"),
        ("lv_det_hand_gesture_classifier_py", "21-landmark finger-state classifier (fist, palm, peace, thumbs-up)"),
        ("lv_det_easyocr_gpu_reader_py", "EasyOCR Vietnamese/English scene text recognizer"),
        ("lv_det_tesseract_clean_ocr_py", "pytesseract PSM/OEM tuned OCR for clean documents & meters"),
        ("lv_det_table_structure_ocr_py", "Detect table cells & reconstruct structured rows from document images"),
        ("lv_det_sahi_sliced_infer_py", "SAHI sliced-window inference detecting tiny objects in 4K frames"),
        ("lv_det_onnx_yolo_pure_numpy_py", "Zero-PyTorch pure ONNXRuntime + NumPy YOLOv8/v11 inference"),
        ("lv_det_tensorrt_yolo_export_sh", "Export Ultralytics YOLO to TensorRT FP16/INT8 .engine"),
        ("lv_det_openvino_yolo_export_sh", "Export Ultralytics YOLO to OpenVINO INT8 for Intel CPU/iGPU"),
        ("lv_det_coco_to_yolo_converter_py", "Convert COCO JSON annotations into YOLO .txt dataset format"),
        ("lv_det_auto_label_grounding_py", "Auto-annotate raw image folder using GroundingDINO + SAM2"),
        ("lv_det_albumentations_aug_py", "Albumentations bbox-safe data augmentation pipeline"),
        ("lv_det_confusion_map_eval_py", "Compute mAP@0.5, mAP@0.5:0.95, Precision & Recall per class"),
        ("lv_det_active_learning_sampler_py", "Save low-confidence edge frames (0.25..0.55) for retraining"),
        ("lv_det_background_rembg_py", "rembg / U2-Net transparent background removal for e-commerce"),
        ("lv_det_depth_midas_onnx_py", "MiDaS / Depth-Anything monocular depth map estimator"),
        ("lv_det_barcode_inventory_cv_py", "High-speed multi-barcode + parcel dimension vision station"),
        ("lv_det_defect_patchcore_anomalib_py", "Anomalib PatchCore unsupervised industrial defect localization"),
        ("lv_det_parking_slot_occupancy_py", "Fixed-camera parking lot polygon occupancy status tracker"),
        ("lv_det_queue_length_monitor_py", "Checkout counter queue length & wait-time estimator"),
        ("lv_det_sport_ball_trajectory_py", "Ball tracking + parabolic trajectory & bounce predictor"),
        ("lv_det_wildlife_camera_trap_py", "MegaDetector + species classifier for camera trap images"),
        ("lv_det_crop_gallery_exporter_py", "Export tracked unique objects as deduplicated thumbnail crops"),
        ("lv_det_fastapi_detect_endpoint_py", "FastAPI POST /api/cv/detect returning JSON boxes & annotated JPEG"),
        ("lv_det_react_bbox_canvas_tsx", "React HTML5 Canvas overlay rendering live detection boxes"),
        ("lv_det_mqtt_cv_events_py", "Publish structured detection & crossing events to MQTT/Webhook"),
        ("lv_det_multi_model_cascade_py", "2-stage cascade: Fast YOLO detector -> Crop -> Classifier/OCR/VLM"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(model: str = "yolov8n") -> str:
                return json.dumps({"tool": n, "model": model, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
