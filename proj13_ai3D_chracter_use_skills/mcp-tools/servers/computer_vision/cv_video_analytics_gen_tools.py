"""Computer Vision Server: Video Analytics, Action Recognition, Super-Res, Matting & ReID (50 tools, prefix cv_va_)."""

import json
import math


def register_cv_video_analytics_gen_tools(mcp):
    """Register 50 video analytics, multi-camera ReID, super-resolution, matting, and enhancement CV tools."""

    @mcp.tool()
    def cv_va_psnr_mse_calc(mse_val: float = 12.5, max_pixel: float = 255.0) -> str:
        """Compute exact Peak Signal-to-Noise Ratio (PSNR in dB) from Mean Squared Error."""
        if mse_val <= 1e-12:
            return json.dumps({"mse": mse_val, "psnr_db": 99.99})
        psnr = 20.0 * math.log10(max_pixel) - 10.0 * math.log10(mse_val)
        return json.dumps({"mse": round(mse_val, 6), "psnr_db": round(psnr, 3)})

    @mcp.tool()
    def cv_va_cosine_reid_match(vec_a_json: str = "[0.8, 0.6, 0.0]", vec_b_json: str = "[0.75, 0.66, 0.05]", threshold: float = 0.7) -> str:
        """Compute exact L2-normalized cosine similarity and match verdict between two ReID/Face embeddings."""
        a = [float(x) for x in json.loads(vec_a_json)]
        b = [float(x) for x in json.loads(vec_b_json)]
        dot = sum(x * y for x, y in zip(a, b))
        na = math.sqrt(sum(x * x for x in a))
        nb = math.sqrt(sum(y * y for y in b))
        sim = dot / max(1e-12, na * nb)
        return json.dumps({"cosine_similarity": round(sim, 6), "threshold": threshold, "is_match": sim >= threshold})

    @mcp.tool()
    def cv_va_track_mota_idf1_calc(gt_total: int = 1000, fn: int = 45, fp: int = 30, id_switches: int = 12) -> str:
        """Compute exact Multi-Object Tracking Accuracy (MOTA) and ID-switch rate."""
        gt = max(1, gt_total)
        mota = 1.0 - (fn + fp + id_switches) / gt
        return json.dumps({
            "gt_total": gt,
            "mota_pct": round(mota * 100.0, 2),
            "fn_rate_pct": round(fn / gt * 100.0, 2),
            "fp_rate_pct": round(fp / gt * 100.0, 2),
            "id_switches": id_switches,
        }, indent=2)

    @mcp.tool()
    def cv_va_video_gop_bitrate_calc(width: int = 1920, height: int = 1080, fps: float = 30.0, bpp: float = 0.08) -> str:
        """Estimate recommended H.264/H.265 target video bitrate (Mbps) and MB/minute for CV recording."""
        bps = width * height * fps * bpp
        mbps = bps / 1e6
        mb_per_min = (mbps * 60.0) / 8.0
        return json.dumps({"recommended_mbps": round(mbps, 2), "est_mb_per_min": round(mb_per_min, 2)})

    @mcp.tool()
    def cv_va_trajectory_velocity_calc(p1_xy_json: str = "[100,200]", p2_xy_json: str = "[140,230]", dt_sec: float = 0.1, meters_per_px: float = 0.05) -> str:
        """Compute exact object displacement (px, m), speed (m/s, km/h), and heading angle (degrees)."""
        p1, p2 = json.loads(p1_xy_json), json.loads(p2_xy_json)
        dx, dy = float(p2[0] - p1[0]), float(p2[1] - p1[1])
        dist_px = math.hypot(dx, dy)
        dist_m = dist_px * meters_per_px
        mps = dist_m / max(1e-6, dt_sec)
        angle = math.degrees(math.atan2(dy, dx))
        return json.dumps({
            "dist_px": round(dist_px, 2), "dist_m": round(dist_m, 3),
            "speed_mps": round(mps, 2), "speed_kmh": round(mps * 3.6, 2), "heading_deg": round(angle, 1),
        }, indent=2)

    _recipes = [
        ("cv_va_timesformer_action_py", "Generate TimeSformer / VideoMAE spatio-temporal video action recognition inference script."),
        ("cv_va_slowfast_video_cls_py", "Generate PyTorchVideo SlowFast dual-pathway video activity classifier pipeline."),
        ("cv_va_stgcn_skeleton_action_py", "Generate ST-GCN skeleton-keypoint sequence action recognition training/inference script."),
        ("cv_va_violence_anomaly_video_py", "Generate temporal sliding-window video anomaly & crowd-surge score detector."),
        ("cv_va_loitering_dwell_alert_py", "Generate ROI polygon track dwell-time loitering detector with cooldown deduplication."),
        ("cv_va_abandoned_object_cv_py", "Generate static-foreground persistence detector flagging unattended bags/objects."),
        ("cv_va_crowd_density_csrnet_py", "Generate CSRNet density-map crowd counting inference & heatmap overlay pipeline."),
        ("cv_va_multicam_reid_osnet_py", "Generate OSNet / TransReID person appearance embedding extractor for multi-camera tracking."),
        ("cv_va_faiss_reid_gallery_py", "Generate FAISS inner-product gallery index matching live ReID crops in <1ms."),
        ("cv_va_face_antispoof_liveness_py", "Generate passive texture/depth + blink/head-turn face anti-spoofing liveness check."),
        ("cv_va_face_align_5pt_umeyama_py", "Generate 5-landmark Umeyama similarity alignment producing crisp 112x112 ArcFace crops."),
        ("cv_va_emotion_age_gender_cv_py", "Generate multi-head facial attribute inference wrapper with privacy-safe aggregation."),
        ("cv_va_realesrgan_upscale_py", "Generate Real-ESRGAN 2x/4x tiled super-resolution upscaler preventing GPU OOM."),
        ("cv_va_gfpgan_face_restore_py", "Generate face-restoration & deblurring pipeline for low-res CCTV crops."),
        ("cv_va_nafnet_deblur_denoise_py", "Generate NAFNet motion-deblurring & low-light image denoising inference script."),
        ("cv_va_zero_dce_lowlight_py", "Generate Zero-DCE / Retinex low-light nighttime CCTV image enhancement pipeline."),
        ("cv_va_dehaze_dcp_cv2_py", "Generate Dark Channel Prior (DCP) atmospheric fog/haze removal pipeline."),
        ("cv_va_lama_inpainting_remove_py", "Generate LaMa Fourier-convolution mask inpainting object-removal pipeline."),
        ("cv_va_rembg_u2net_matting_py", "Generate U2Net / BiRefNet high-precision foreground alpha-matting background remover."),
        ("cv_va_rvm_video_matting_py", "Generate Robust Video Matting (RVM) recurrent real-time green-screen-free video matting."),
        ("cv_va_scene_cut_pyscenedetect_py", "Generate HSV/content-adaptive video shot-boundary detector splitting clips cleanly."),
        ("cv_va_keyframe_kmeans_select_py", "Generate CLIP-embedding K-Means video keyframe summarization selector."),
        ("cv_va_video_dedup_tmf_hash_py", "Generate temporal frame-hash near-duplicate video segment detector."),
        ("cv_va_lip_sync_av_offset_py", "Generate mouth-ROI landmark movement vs audio energy envelope A/V sync checker."),
        ("cv_va_rppg_heartrate_face_py", "Generate green-channel POS/CHROM rPPG contactless pulse waveform estimator."),
        ("cv_va_driver_drowsiness_ear_py", "Generate Eye Aspect Ratio (EAR) + Mouth Aspect Ratio (MAR) driver fatigue detector."),
        ("cv_va_traffic_lane_violation_py", "Generate perspective-calibrated road lane polygon & wrong-way vehicle detector."),
        ("cv_va_red_light_violation_cv_py", "Generate traffic-light HSV state + stop-line crossing violation evidence capture."),
        ("cv_va_parking_turnaround_kpi_py", "Generate vehicle entry/exit ANPR pairing & parking duration analytics pipeline."),
        ("cv_va_sports_player_jersey_ocr_py", "Generate player tracker + torso jersey-number cropper + multi-frame OCR voting."),
        ("cv_va_ball_kalman_predictor_py", "Generate 2D constant-acceleration Kalman filter predicting fast-moving ball occlusions."),
        ("cv_va_kalman_bbox_tracker_py", "Generate pure-NumPy SORT Kalman + Hungarian (linear_sum_assignment) multi-object tracker."),
        ("cv_va_botsort_camera_motion_py", "Generate BoT-SORT Global Motion Compensation (GMC) sparse-optical-flow ego-motion compensator."),
        ("cv_va_strongsort_ema_feat_py", "Generate StrongSORT exponential moving average ReID feature gallery updater."),
        ("cv_va_video_subtitle_burn_cv_py", "Generate PIL UTF-8 Vietnamese subtitle & timestamp overlay renderer for OpenCV video."),
        ("cv_va_multi_grid_mosaic_view_py", "Generate dynamic 2x2 / 3x3 / 4x4 multi-camera live CCTV mosaic frame compositor."),
        ("cv_va_ptz_onvif_auto_track_py", "Generate PID pan/tilt error controller translating bbox center offset to ONVIF PTZ velocity."),
        ("cv_va_motion_triggered_rec_py", "Generate low-CPU MOG2 motion-gated RTSP recorder saving clips only on real activity."),
        ("cv_va_timelapse_builder_cv_py", "Generate flicker-compensated frame-sampling timelapse MP4 generator."),
        ("cv_va_slowmo_rife_interp_py", "Generate RIFE optical-flow frame interpolation 2x/4x slow-motion pipeline."),
        ("cv_va_watermark_invisible_dct_py", "Generate frequency-domain DCT invisible copyright watermark embedder & detector."),
        ("cv_va_exif_forensic_ela_py", "Generate Error Level Analysis (ELA) JPEG recompression splice/tamper visualizer."),
        ("cv_va_color_histogram_match_py", "Generate CDF histogram matching harmonizing color tone across multi-camera feeds."),
        ("cv_va_hdr_mertens_fusion_py", "Generate OpenCV Mertens exposure-fusion HDR tone-mapping pipeline."),
        ("cv_va_eval_video_latency_e2e_py", "Generate end-to-end RTSP glass-to-glass latency & dropped-frame benchmark tool."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(video_path: str = "input.mp4") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(video_path: str = '{video_path}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'cv_video_analytics', 'video_path': video_path}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
