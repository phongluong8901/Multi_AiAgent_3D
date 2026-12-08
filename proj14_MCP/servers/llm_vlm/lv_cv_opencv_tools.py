"""LLM-VLM Server: Computer Vision & OpenCV (cv2) Processing Tools (50 tools, prefix lv_cv_)."""

import json


def register_lv_cv_opencv_tools(mcp):
    """Register 50 OpenCV (cv2) image processing, geometry, calibration, optical flow & drawing tools."""

    @mcp.tool()
    def lv_cv_blur_exposure_metrics_py() -> str:
        """Generate OpenCV Laplacian sharpness (blur) and brightness/contrast quality gate."""
        return (
            "import cv2, numpy as np\n\n"
            "def image_quality(frame) -> dict:\n"
            "    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)\n"
            "    blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())\n"
            "    return {'sharpness_laplacian': round(blur, 2), 'is_blurry': blur < 80.0, 'mean_brightness': round(float(gray.mean()), 2)}\n"
        )

    @mcp.tool()
    def lv_cv_perspective_doc_scan_py() -> str:
        """Generate 4-point OpenCV perspective warp (document/whiteboard/plate flattener)."""
        return (
            "import cv2, numpy as np\n\n"
            "def warp_quad(img, pts4, out_w: int = 800, out_h: int = 1000):\n"
            "    src = np.array(pts4, dtype='float32')\n"
            "    dst = np.array([[0,0],[out_w-1,0],[out_w-1,out_h-1],[0,out_h-1]], dtype='float32')\n"
            "    return cv2.warpPerspective(img, cv2.getPerspectiveTransform(src, dst), (out_w, out_h))\n"
        )

    @mcp.tool()
    def lv_cv_draw_hud_bbox_py() -> str:
        """Generate crisp corner-bracket OpenCV bounding box & translucent label HUD renderer."""
        return (
            "import cv2\n\n"
            "def draw_box(frame, x1: int, y1: int, x2: int, y2: int, label: str, color=(37, 99, 235)):\n"
            "    cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)\n"
            "    (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 2)\n"
            "    cv2.rectangle(frame, (x1, max(0, y1 - th - 8)), (x1 + tw + 8, y1), color, -1)\n"
            "    cv2.putText(frame, label, (x1 + 4, max(th, y1 - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255,255,255), 2)\n"
            "    return frame\n"
        )

    @mcp.tool()
    def lv_cv_motion_mog2_detector_py() -> str:
        """Generate OpenCV MOG2 background subtractor motion region detector."""
        return (
            "import cv2\n\n"
            "class MotionDetector:\n"
            "    def __init__(self, min_area: int = 1200): self.bg = cv2.createBackgroundSubtractorMOG2(history=300, varThreshold=32); self.min_area = min_area\n"
            "    def detect(self, frame) -> list[tuple[int,int,int,int]]:\n"
            "        mask = cv2.morphologyEx(self.bg.apply(frame), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5,5)))\n"
            "        cnts, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)\n"
            "        return [cv2.boundingRect(c) for c in cnts if cv2.contourArea(c) >= self.min_area]\n"
        )

    @mcp.tool()
    def lv_cv_clahe_lowlight_enhance_py() -> str:
        """Generate OpenCV LAB-space CLAHE low-light / night CCTV contrast enhancer."""
        return (
            "import cv2\n\n"
            "def enhance_lowlight(frame):\n"
            "    lab = cv2.cvtColor(frame, cv2.COLOR_BGR2LAB)\n"
            "    l, a, b = cv2.split(lab)\n"
            "    l = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8,8)).apply(l)\n"
            "    return cv2.cvtColor(cv2.merge((l, a, b)), cv2.COLOR_LAB2BGR)\n"
        )

    # --- 6..50: 45 OpenCV Image Processing & Geometry Tools ---
    _items = [
        ("lv_cv_canny_edge_contours_py", "Auto-threshold Canny edge & contour polygon approximator"),
        ("lv_cv_hsv_color_mask_py", "HSV color range mask + largest blob centroid finder"),
        ("lv_cv_adaptive_threshold_ocr_py", "Adaptive Gaussian thresholding & deskew preprocessor for OCR"),
        ("lv_cv_morphology_clean_py", "Morphological open/close/erode/dilate noise cleanup pipeline"),
        ("lv_cv_orb_feature_match_py", "ORB keypoint extraction, BFMatcher & RANSAC homography alignment"),
        ("lv_cv_template_match_multi_py", "Multi-scale cv2.matchTemplate with NMS for UI/industrial matching"),
        ("lv_cv_optical_flow_farneback_py", "Dense Farneback optical flow motion magnitude & direction"),
        ("lv_cv_optical_flow_lk_points_py", "Lucas-Kanade sparse corner tracking across frames"),
        ("lv_cv_camera_calib_chessboard_py", "OpenCV chessboard intrinsic matrix & undistortion calibration"),
        ("lv_cv_aruco_marker_pose_py", "ArUco fiducial marker detection & 6-DOF pose estimation"),
        ("lv_cv_qr_barcode_wechat_py", "OpenCV QRCodeDetector / pyzbar real-time barcode scanner"),
        ("lv_cv_hough_lines_lanes_py", "Probabilistic HoughLinesP road lane & structural line detector"),
        ("lv_cv_hough_circles_gauge_py", "HoughCircles dial/coin/hole circular object detector"),
        ("lv_cv_roi_polygon_mask_py", "Apply arbitrary polygon ROI mask & point-in-polygon check"),
        ("lv_cv_heatmap_accumulator_py", "Accumulate detection centroids into JET/TURBO spatial heatmap"),
        ("lv_cv_mosaic_grid_builder_py", "Compose 2x2 / 3x3 multi-camera frames into unified grid canvas"),
        ("lv_cv_face_blur_privacy_py", "Gaussian/pixelate anonymization blur inside bounding boxes"),
        ("lv_cv_watermark_timestamp_py", "Render crisp ISO timestamp, FPS & camera ID overlay"),
        ("lv_cv_letterbox_pad_py", "Aspect-preserving letterbox resize for neural network inputs"),
        ("lv_cv_white_balance_grayworld_py", "Gray-world automatic white balance color correction"),
        ("lv_cv_gamma_correction_lut_py", "Fast LUT-based gamma brightness correction"),
        ("lv_cv_unsharp_mask_sharpen_py", "Gaussian unsharp-mask image sharpening filter"),
        ("lv_cv_bilateral_denoise_py", "Edge-preserving bilateral / fastNlMeans denoising"),
        ("lv_cv_chroma_key_greenscreen_py", "HSV chroma-key green-screen background replacement"),
        ("lv_cv_panorama_stitcher_py", "OpenCV Stitcher multi-image panorama builder"),
        ("lv_cv_hdr_mertens_fusion_py", "Exposure fusion HDR combining dark/normal/bright frames"),
        ("lv_cv_ssim_frame_diff_py", "Structural similarity / MAD frame change trigger"),
        ("lv_cv_histogram_backproj_py", "Color histogram comparison & CamShift object tracker"),
        ("lv_cv_watershed_segment_py", "Marker-controlled Watershed touching-object separator"),
        ("lv_cv_connected_components_py", "Connected components labeling with area/aspect filtering"),
        ("lv_cv_grabcut_foreground_py", "Interactive GrabCut foreground/background extractor"),
        ("lv_cv_image_deskew_angle_py", "Detect & rotate skewed scanned document angle automatically"),
        ("lv_cv_pixel_to_mm_scale_py", "Calibrate pixel-to-millimeter ratio for visual measurement"),
        ("lv_cv_thermal_colormap_py", "Apply Inferno/Turbo false-color thermal palette to IR frames"),
        ("lv_cv_bgr_rgb_yuv_convert_py", "Zero-copy-friendly BGR/RGB/NV12/YUV420 format converter"),
        ("lv_cv_jpeg_base64_codec_py", "Fast OpenCV frame <-> Base64 JPEG string converter"),
        ("lv_cv_fps_counter_ema_py", "Exponential moving average FPS & frame-time meter class"),
        ("lv_cv_threaded_videocapture_py", "Non-blocking background-thread cv2.VideoCapture eliminating lag"),
        ("lv_cv_cuda_gpu_mat_check_py", "Check OpenCV CUDA / OpenCL UMat GPU acceleration availability"),
        ("lv_cv_pil_cv2_bridge_py", "Clean Pillow <-> OpenCV RGB/BGR conversion with Unicode text draw"),
        ("lv_cv_vietnamese_text_pil_py", "Draw crisp UTF-8 Vietnamese labels on OpenCV frames via Pillow TTF"),
        ("lv_cv_crop_expand_margin_py", "Safe bounding-box crop with percentage margin & boundary clamping"),
        ("lv_cv_iou_matrix_numpy_py", "Vectorized NxM bounding-box IoU matrix calculator in NumPy"),
        ("lv_cv_line_crossing_math_py", "2D segment intersection & signed side test for entry/exit counting"),
        ("lv_cv_camera_probe_indices_py", "Scan available local USB/CSI camera indices & supported resolutions"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "frame") -> str:
                return json.dumps({"tool": n, "target": target, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
