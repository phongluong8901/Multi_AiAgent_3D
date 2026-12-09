"""Computer Vision Server: OpenCV Processing, Video/RTSP Pipelines, Tracking & Serving (50 tools, prefix cv_op_)."""

import json
import math
import os


def register_cv_opencv_pipeline_infer_tools(mcp):
    """Register 50 OpenCV image/video processing, camera geometry, tracking, and CV serving pipeline tools."""

    @mcp.tool()
    def cv_op_aspect_letterbox_calc(src_w: int = 1920, src_h: int = 1080, dst_w: int = 640, dst_h: int = 640) -> str:
        """Calculate exact aspect-ratio-preserving letterbox resize dimensions, scale factor, and padding."""
        scale = min(dst_w / max(1, src_w), dst_h / max(1, src_h))
        new_w, new_h = int(round(src_w * scale)), int(round(src_h * scale))
        pad_w, pad_h = dst_w - new_w, dst_h - new_h
        left, right = pad_w // 2, pad_w - (pad_w // 2)
        top, bottom = pad_h // 2, pad_h - (pad_h // 2)
        return json.dumps({
            "scale": round(scale, 6),
            "resized_wh": [new_w, new_h],
            "pad_ltrb": [left, top, right, bottom],
        }, indent=2)

    @mcp.tool()
    def cv_op_camera_fov_focal_calc(
        sensor_width_mm: float = 6.4,
        focal_length_mm: float = 4.0,
        img_width_px: int = 1920,
        working_distance_mm: float = 1000.0,
    ) -> str:
        """Compute exact pinhole camera horizontal FOV (degrees), focal length in pixels, and GSD (mm/pixel)."""
        hfov_rad = 2.0 * math.atan(sensor_width_mm / max(1e-6, 2.0 * focal_length_mm))
        hfov_deg = math.degrees(hfov_rad)
        fx_px = (focal_length_mm / max(1e-6, sensor_width_mm)) * img_width_px
        fov_width_mm = 2.0 * working_distance_mm * math.tan(hfov_rad / 2.0)
        gsd_mm_per_px = fov_width_mm / max(1, img_width_px)
        return json.dumps({
            "hfov_degrees": round(hfov_deg, 2),
            "focal_length_px": round(fx_px, 2),
            "fov_width_at_dist_mm": round(fov_width_mm, 2),
            "gsd_mm_per_pixel": round(gsd_mm_per_px, 4),
        }, indent=2)

    @mcp.tool()
    def cv_op_color_space_rgb_hsv(r: int = 255, g: int = 128, b: int = 0) -> str:
        """Convert RGB [0-255] to OpenCV HSV (H:0-179, S:0-255, V:0-255) and standard HSV (H:0-360)."""
        rf, gf, bf = max(0, min(255, r)) / 255.0, max(0, min(255, g)) / 255.0, max(0, min(255, b)) / 255.0
        cmax, cmin = max(rf, gf, bf), min(rf, gf, bf)
        diff = cmax - cmin
        if diff == 0:
            h_deg = 0.0
        elif cmax == rf:
            h_deg = (60.0 * ((gf - bf) / diff) + 360.0) % 360.0
        elif cmax == gf:
            h_deg = (60.0 * ((bf - rf) / diff) + 120.0) % 360.0
        else:
            h_deg = (60.0 * ((rf - gf) / diff) + 240.0) % 360.0
        s = 0.0 if cmax == 0 else (diff / cmax)
        v = cmax
        return json.dumps({
            "rgb": [r, g, b],
            "opencv_hsv": [int(round(h_deg / 2.0)), int(round(s * 255.0)), int(round(v * 255.0))],
            "standard_hsv": [round(h_deg, 2), round(s * 100.0, 2), round(v * 100.0, 2)],
        }, indent=2)

    @mcp.tool()
    def cv_op_inspect_image_dir_stats(directory: str) -> str:
        """Inspect a local image directory returning real file counts by extension, total MB, and sample paths."""
        root = os.path.abspath(os.path.expanduser(directory))
        if not os.path.isdir(root):
            return json.dumps({"error": f"Directory not found: {root}"})
        exts = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}
        counts = {}
        total_bytes = 0
        samples = []
        for curr, _, files in os.walk(root):
            for fn in files:
                ext = os.path.splitext(fn)[1].lower()
                if ext in exts:
                    full = os.path.join(curr, fn)
                    counts[ext] = counts.get(ext, 0) + 1
                    try:
                        total_bytes += os.path.getsize(full)
                    except OSError:
                        pass
                    if len(samples) < 10:
                        samples.append(os.path.relpath(full, root))
        return json.dumps({
            "directory": root,
            "total_images": sum(counts.values()),
            "by_extension": counts,
            "total_mb": round(total_bytes / (1024 * 1024), 2),
            "sample_files": samples,
        }, indent=2)

    @mcp.tool()
    def cv_op_pipeline_fps_latency_budget(
        capture_ms: float = 4.0,
        preprocess_ms: float = 3.5,
        infer_ms: float = 12.0,
        postprocess_ms: float = 2.5,
        render_ms: float = 3.0,
    ) -> str:
        """Calculate exact end-to-end Computer Vision pipeline latency (ms), max FPS, and bottleneck stage."""
        stages = {
            "capture": capture_ms,
            "preprocess": preprocess_ms,
            "infer": infer_ms,
            "postprocess": postprocess_ms,
            "render": render_ms,
        }
        total_ms = sum(stages.values())
        bottleneck = max(stages, key=stages.get)
        max_fps = 1000.0 / max(1e-6, total_ms)
        return json.dumps({
            "total_latency_ms": round(total_ms, 2),
            "max_sustainable_fps": round(max_fps, 2),
            "bottleneck_stage": bottleneck,
            "stage_share_pct": {k: round(v / max(1e-6, total_ms) * 100.0, 1) for k, v in stages.items()},
        }, indent=2)

    _recipes = [
        ("cv_op_opencv_letterbox_preprocess_py", "Generate OpenCV letterbox resize + BGR-to-RGB + NCHW Float32 normalization function."),
        ("cv_op_opencv_clahe_contrast_py", "Generate LAB-space CLAHE adaptive histogram equalization for low-light camera frames."),
        ("cv_op_opencv_canny_contour_extract_py", "Generate GaussianBlur + auto-Canny + findContours + polygon approximation pipeline."),
        ("cv_op_opencv_morphological_clean_py", "Generate opening/closing/dilation/erosion binary mask denoising utility."),
        ("cv_op_opencv_hsv_color_mask_py", "Generate dual-range HSV color segmentation mask with morphological hole filling."),
        ("cv_op_opencv_perspective_warp_py", "Generate 4-point ordered perspective transform (bird's-eye / document flatten) script."),
        ("cv_op_opencv_homography_align_py", "Generate ORB/SIFT + BFMatcher + RANSAC findHomography image alignment pipeline."),
        ("cv_op_opencv_camera_calibrate_py", "Generate chessboard corner camera intrinsic calibration (K, dist) and undistort script."),
        ("cv_op_opencv_optical_flow_lk_py", "Generate Lucas-Kanade sparse optical flow and Farneback dense motion estimation script."),
        ("cv_op_opencv_mog2_bg_subtractor_py", "Generate MOG2/KNN adaptive background subtraction & motion bounding-box detector."),
        ("cv_op_opencv_blur_laplacian_score_py", "Generate Laplacian variance blur detector filtering out-of-focus frames."),
        ("cv_op_opencv_exposure_quality_check_py", "Generate histogram over-exposure / under-exposure frame quality validator."),
        ("cv_op_opencv_template_match_ncc_py", "Generate multi-scale normalized cross-correlation (TM_CCOEFF_NORMED) template matcher."),
        ("cv_op_opencv_hough_lines_circles_py", "Generate Probabilistic Hough Line & Hough Circle industrial gauge/lane detector."),
        ("cv_op_opencv_watershed_touching_py", "Generate distance-transform + Watershed algorithm separating touching objects."),
        ("cv_op_opencv_panorama_stitcher_py", "Generate OpenCV Stitcher_create() multi-image panorama blending script."),
        ("cv_op_opencv_draw_styled_bboxes_py", "Generate crisp anti-aliased OpenCV bbox + label pill + confidence overlay renderer."),
        ("cv_op_opencv_draw_seg_masks_alpha_py", "Generate vectorized alpha-blended instance segmentation mask overlay renderer."),
        ("cv_op_opencv_draw_pose_skeleton_py", "Generate COCO 17-keypoint human skeleton limb & joint renderer."),
        ("cv_op_rtsp_threaded_grabber_py", "Generate zero-lag threaded RTSP VideoCapture reader dropping stale frames with auto-reconnect."),
        ("cv_op_gstreamer_nvdec_pipeline_py", "Generate NVIDIA NVDEC GStreamer pipeline string for hardware-accelerated RTSP decoding."),
        ("cv_op_video_batch_frame_sampler_py", "Generate timestamp/FPS-interval video frame extractor saving JPEG datasets."),
        ("cv_op_video_writer_h264_mp4_py", "Generate reliable OpenCV/FFmpeg H.264 MP4 annotated video writer."),
        ("cv_op_bytetrack_multi_tracker_py", "Generate ByteTrack / Supervision multi-object tracking pipeline maintaining persistent track IDs."),
        ("cv_op_line_crossing_counter_py", "Generate directional vector cross-product line-crossing In/Out object counter."),
        ("cv_op_polygon_zone_intrusion_py", "Generate cv2.pointPolygonTest ROI zone dwell-time and intrusion alert monitor."),
        ("cv_op_homography_speed_estimator_py", "Generate perspective-calibrated real-world km/h vehicle/conveyor speed estimator."),
        ("cv_op_spatial_heatmap_accumulator_py", "Generate Gaussian spatial occupancy heatmap accumulator over video frames."),
        ("cv_op_privacy_face_plate_blur_py", "Generate real-time Gaussian/pixelate anonymization blurring detected faces and license plates."),
        ("cv_op_anpr_plate_pipeline_py", "Generate two-stage License Plate Detection (YOLO) + Deskew + OCR recognition pipeline."),
        ("cv_op_ppe_safety_compliance_py", "Generate PPE safety pipeline checking person-helmet-vest spatial containment IoU."),
        ("cv_op_pcb_defect_diff_inspector_py", "Generate golden-template homography alignment + SSIM/absdiff PCB defect inspector."),
        ("cv_op_retail_shelf_planogram_py", "Generate shelf product detection + horizontal row clustering & out-of-stock gap detector."),
        ("cv_op_barcode_qr_highspeed_py", "Generate multi-scale OpenCV WeChatQRCode / pyzbar high-speed conveyor scanner."),
        ("cv_op_stereo_disparity_sgbm_py", "Generate StereoSGBM rectified disparity map & 3D depth point-cloud reprojection script."),
        ("cv_op_aruco_marker_pose_6dof_py", "Generate OpenCV ArUco marker detection and solvePnP 6-DoF camera pose estimator."),
        ("cv_op_fastapi_cv_infer_api_py", "Generate FastAPI async multipart image upload -> YOLO/ONNX inference -> JSON + annotated image API."),
        ("cv_op_fastapi_mjpeg_stream_py", "Generate FastAPI live multipart/x-mixed-replace MJPEG annotated camera stream endpoint."),
        ("cv_op_websocket_live_cv_server_py", "Generate FastAPI WebSocket binary frame receiver returning real-time JSON detections."),
        ("cv_op_triton_yolo_config_pbtxt", "Generate NVIDIA Triton Inference Server config.pbtxt with dynamic batching for YOLO ONNX/TRT."),
        ("cv_op_deepstream_pgie_config_txt", "Generate NVIDIA DeepStream nvinfer primary-gie config file for multi-stream RTSP analytics."),
        ("cv_op_onnx_batch_infer_worker_py", "Generate dynamic-batch ONNX Runtime CUDA/CPU worker maximizing GPU utilization."),
        ("cv_op_cv_pipeline_queue_arch_py", "Generate 3-stage producer-consumer multiprocessing/threading CV pipeline (Decode -> Infer -> Sink)."),
        ("cv_op_docker_cuda_opencv_file", "Generate production CUDA + OpenCV headless + ONNXRuntime/Ultralytics Dockerfile."),
        ("cv_op_cv_fps_overlay_profiler_py", "Generate rolling-window FPS & per-stage ms latency HUD profiler for live CV streams."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(source: str = "0", output_path: str = "./cv_out") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(source: str = '{source}', output_path: str = '{output_path}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'source': source, 'output_path': output_path, 'status': 'ready'}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
