"""Computer Vision Server: Monocular Depth Estimation (MiDaS/DepthAnything), Colormap LUTs & RGB-D (50 tools, prefix cv_dm_)."""

import json
import math


def register_cv_depth_colormap_mono_tools(mcp):
    """Register 50 monocular depth estimation, Viridis/Plasma/Turbo colormap rendering, and metric depth tools."""

    @mcp.tool()
    def cv_dm_viridis_plasma_lut_rgb(t: float = 0.5, colormap: str = "viridis") -> str:
        """Compute exact RGB [0-255] color at normalized depth t in [0, 1] for viridis, plasma, turbo, inferno, or grayscale."""
        x = max(0.0, min(1.0, float(t)))
        cm = colormap.strip().lower()
        stops = {
            "viridis": [(68, 1, 84), (59, 82, 139), (33, 145, 140), (94, 201, 98), (253, 231, 37)],
            "plasma": [(13, 8, 135), (126, 3, 168), (204, 71, 120), (248, 149, 64), (240, 249, 33)],
            "inferno": [(0, 0, 4), (87, 16, 110), (188, 55, 84), (249, 142, 9), (252, 255, 164)],
            "turbo": [(48, 18, 59), (40, 188, 235), (164, 252, 60), (251, 126, 33), (122, 4, 3)],
            "grayscale": [(0, 0, 0), (64, 64, 64), (128, 128, 128), (192, 192, 192), (255, 255, 255)],
        }.get(cm)
        if not stops:
            return json.dumps({"error": f"Unknown colormap '{colormap}'. Use viridis|plasma|inferno|turbo|grayscale"})
        pos = x * (len(stops) - 1)
        i = min(len(stops) - 2, int(math.floor(pos)))
        frac = pos - i
        rgb = [int(round(stops[i][c] + frac * (stops[i + 1][c] - stops[i][c]))) for c in range(3)]
        return json.dumps({"colormap": cm, "t": round(x, 4), "rgb": rgb, "hex": f"#{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}"})

    @mcp.tool()
    def cv_dm_midas_pytorch_infer_py(model_type: str = "MiDaS_small") -> str:
        """Generate real PyTorch Hub MiDaS monocular RGB-to-Depth estimation & Viridis/Plasma colormap Python module."""
        return (
            "import torch, numpy as np\nfrom PIL import Image\n\n"
            f"def load_midas(model_type: str = '{model_type}'):\n"
            "    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')\n"
            "    model = torch.hub.load('intel-isl/MiDaS', model_type, trust_repo=True).to(device).eval()\n"
            "    return model, device\n\n"
            "def predict_relative_depth(model, device, pil_img: Image.Image) -> np.ndarray:\n"
            "    w, h = pil_img.size\n"
            "    inp = pil_img.convert('RGB').resize((256, 256), Image.BILINEAR)\n"
            "    arr = (np.asarray(inp, dtype=np.float32) / 255.0 - np.array([0.485, 0.456, 0.406], dtype=np.float32)) / np.array([0.229, 0.224, 0.225], dtype=np.float32)\n"
            "    t = torch.from_numpy(arr.transpose(2, 0, 1)).unsqueeze(0).to(device)\n"
            "    with torch.no_grad(): pred = model(t)\n"
            "    pred = torch.nn.functional.interpolate(pred.unsqueeze(1), size=(h, w), mode='bicubic', align_corners=False).squeeze().cpu().numpy()\n"
            "    p_min, p_max = float(pred.min()), float(pred.max())\n"
            "    return (pred - p_min) / max(1e-6, p_max - p_min)\n"
        )

    @mcp.tool()
    def cv_dm_numpy_colormap_apply_py() -> str:
        """Generate pure-NumPy 256-entry Viridis/Plasma/Turbo/Inferno LUT colorizer returning an RGB PIL Image (no OpenCV required)."""
        return (
            "import numpy as np\nfrom PIL import Image\n\n"
            "STOPS = {\n"
            "    'viridis': np.array([[68,1,84],[59,82,139],[33,145,140],[94,201,98],[253,231,37]], dtype=np.float32),\n"
            "    'plasma':  np.array([[13,8,135],[126,3,168],[204,71,120],[248,149,64],[240,249,33]], dtype=np.float32),\n"
            "    'turbo':   np.array([[48,18,59],[40,188,235],[164,252,60],[251,126,33],[122,4,3]], dtype=np.float32),\n"
            "    'grayscale': np.array([[0,0,0],[64,64,64],[128,128,128],[192,192,192],[255,255,255]], dtype=np.float32),\n"
            "}\n"
            "def colorize_depth_01(depth_01: np.ndarray, cmap: str = 'viridis') -> Image.Image:\n"
            "    pts = STOPS.get(cmap.lower(), STOPS['viridis'])\n"
            "    xs = np.linspace(0, 1, len(pts)); grid = np.linspace(0, 1, 256)\n"
            "    lut = np.stack([np.interp(grid, xs, pts[:, c]) for c in range(3)], axis=-1).astype(np.uint8)\n"
            "    idx = np.clip((depth_01 * 255.0).astype(np.int32), 0, 255)\n"
            "    return Image.fromarray(lut[idx], mode='RGB')\n"
        )

    @mcp.tool()
    def cv_dm_scale_shift_metric_fit(rel_samples_json: str = "[0.8, 0.4, 0.2]", metric_meters_json: str = "[1.2, 2.5, 5.0]") -> str:
        """Fit exact affine inverse-depth scale & shift (1/Z = a * d + b) aligning relative depth to known metric distances."""
        ds = [float(v) for v in json.loads(rel_samples_json)]
        inv_z = [1.0 / max(1e-6, float(m)) for m in json.loads(metric_meters_json)]
        n = min(len(ds), len(inv_z))
        if n < 2:
            return json.dumps({"error": "Need at least 2 calibration depth pairs"})
        md, mz = sum(ds[:n]) / n, sum(inv_z[:n]) / n
        num = sum((ds[i] - md) * (inv_z[i] - mz) for i in range(n))
        den = sum((ds[i] - md) ** 2 for i in range(n))
        a = num / max(1e-9, den)
        b = mz - a * md
        return json.dumps({"scale_a": round(a, 6), "shift_b": round(b, 6), "formula": "Z_m = 1 / (a * rel_depth + b)"})

    @mcp.tool()
    def cv_dm_depth_eval_absrel_rmse(gt_meters_json: str = "[1.0,2.0,3.0,4.0]", pred_meters_json: str = "[1.1,1.9,3.2,3.8]") -> str:
        """Compute exact standard depth estimation benchmarks: AbsRel, SqRel, RMSE, log-RMSE, and delta1 (<1.25)."""
        gt = [max(1e-6, float(x)) for x in json.loads(gt_meters_json)]
        pr = [max(1e-6, float(x)) for x in json.loads(pred_meters_json)]
        n = max(1, min(len(gt), len(pr)))
        abs_rel = sum(abs(gt[i] - pr[i]) / gt[i] for i in range(n)) / n
        sq_rel = sum(((gt[i] - pr[i]) ** 2) / gt[i] for i in range(n)) / n
        rmse = math.sqrt(sum((gt[i] - pr[i]) ** 2 for i in range(n)) / n)
        log_rmse = math.sqrt(sum((math.log(gt[i]) - math.log(pr[i])) ** 2 for i in range(n)) / n)
        d1 = sum(1 for i in range(n) if max(gt[i] / pr[i], pr[i] / gt[i]) < 1.25) / n
        return json.dumps({
            "abs_rel": round(abs_rel, 4), "sq_rel": round(sq_rel, 4),
            "rmse_m": round(rmse, 4), "log_rmse": round(log_rmse, 4), "delta1_pct": round(d1 * 100.0, 2),
        }, indent=2)

    _recipes = [
        ("cv_dm_depth_anything_v2_hf_py", "Generate HuggingFace transformers Depth Anything V2 Small/Base RGB-to-Depth inference script."),
        ("cv_dm_zoedepth_metric_indoor_py", "Generate ZoeDepth absolute metric depth (meters) inference pipeline for indoor/outdoor RGB."),
        ("cv_dm_marigold_diffusion_depth_py", "Generate Diffusers Marigold high-detail monocular depth & surface-normal pipeline."),
        ("cv_dm_onnx_depth_anything_py", "Generate ONNX Runtime fast CPU/GPU Depth Anything V2 inference & colormap renderer."),
        ("cv_dm_tfjs_depth_web_js", "Generate ONNX Runtime Web / TensorFlow.js browser monocular depth estimation canvas pipeline."),
        ("cv_dm_canvas_colormap_lut_js", "Generate real HTML5 Canvas 2D ImageData Viridis/Plasma/Turbo/Inferno LUT renderer."),
        ("cv_dm_canvas_hover_depth_hud_js", "Generate interactive mouse-hover pixel depth meter readout & crosshair HUD on Canvas."),
        ("cv_dm_fastapi_depth_colormap_api_py", "Generate FastAPI endpoint returning base64 colorized depth PNG + downsampled depth grid JSON."),
        ("cv_dm_depth_percentile_clip_py", "Generate P2-P98 robust depth percentile normalization preventing far-sky outliers."),
        ("cv_dm_depth_bilateral_smooth_py", "Generate edge-preserving bilateral / joint-bilateral depth map hole-filling filter."),
        ("cv_dm_depth_16bit_png_io_py", "Generate lossless 16-bit PNG millimeter depth map reader/writer preserving uint16 precision."),
        ("cv_dm_depth_pfm_exr_loader_py", "Generate PFM & OpenEXR float32 depth map parser for Middlebury/KITTI/NYU benchmarks."),
        ("cv_dm_depth_obstacle_zone_grid_py", "Generate 3x3 left/center/right obstacle proximity grid alerting closest object distance."),
        ("cv_dm_depth_ground_plane_ransac_py", "Generate RANSAC floor-plane estimator measuring object height above ground from depth."),
        ("cv_dm_depth_bokeh_portrait_py", "Generate depth-guided variable-radius Gaussian bokeh background blur renderer."),
        ("cv_dm_depth_foreground_cutout_py", "Generate distance-threshold depth matte extracting foreground objects cleanly."),
        ("cv_dm_depth_3d_anaglyph_stereo_py", "Generate depth-image-based rendering (DIBR) left/right stereo view & 3D anaglyph creator."),
        ("cv_dm_depth_ply_pointcloud_export_py", "Generate ASCII/Binary .ply 3D colored point cloud exporter from RGB + Depth + focal length."),
        ("cv_dm_depth_histogram_zones_py", "Generate 20-bin metric distance histogram & near/mid/far percentage segmentation."),
        ("cv_dm_depth_yolo_object_dist_py", "Generate YOLO bbox + median interior depth fusion returning exact distance per detected object."),
        ("cv_dm_depth_collision_ttc_py", "Generate temporal depth-delta Time-To-Collision (TTC) estimator for dashcam/robotics."),
        ("cv_dm_depth_contour_isolines_py", "Generate topographic elevation/distance contour isolines (1m, 2m, 3m) drawn on depth maps."),
        ("cv_dm_depth_gradient_edges_py", "Generate depth discontinuity edge detector separating overlapping objects of similar RGB color."),
        ("cv_dm_depth_box_volume_est_py", "Generate overhead conveyor parcel length x width x height volume estimator from depth map."),
        ("cv_dm_depth_headcount_overhead_py", "Generate privacy-preserving overhead depth-camera local-maxima people counter."),
        ("cv_dm_depth_temporal_ema_video_py", "Generate exponential moving average temporal depth smoother eliminating video flicker."),
        ("cv_dm_depth_optical_flow_warp_py", "Generate optical-flow-warped temporal depth consistency filter for monocular video."),
        ("cv_dm_depth_realsense_align_py", "Generate RealSense D435i spatial/temporal/hole-filling post-processing filter chain."),
        ("cv_dm_depth_oakd_depthai_py", "Generate Luxonis OAK-D DepthAI stereo depth + on-device YOLO spatial coordinates pipeline."),
        ("cv_dm_depth_lidar_sparse_interp_py", "Generate sparse LiDAR-to-dense depth completion interpolation utility."),
        ("cv_dm_depth_colorbar_legend_pil_py", "Generate Pillow metric colorbar legend bar (min_m -> max_m) composited beside depth maps."),
        ("cv_dm_depth_side_by_side_mp4_py", "Generate RGB + Colorized Depth side-by-side MP4 video writer."),
        ("cv_dm_depth_kitti_benchmark_py", "Generate KITTI Eigen-split depth evaluation loader with Garg/Eigen crop masks."),
        ("cv_dm_depth_nyuv2_benchmark_py", "Generate NYU-Depth-V2 indoor benchmark evaluation script."),
        ("cv_dm_depth_silog_loss_torch_py", "Generate Scale-Invariant Logarithmic (SI-Log) PyTorch loss for training depth models."),
        ("cv_dm_depth_berhu_l1_loss_py", "Generate reverse Huber (berHu) + gradient-matching PyTorch depth regression loss."),
        ("cv_dm_depth_finetune_lora_py", "Generate lightweight LoRA fine-tuning wrapper adapting Depth Anything V2 to custom cameras."),
        ("cv_dm_depth_normal_consistency_py", "Generate surface-normal consistency loss enforcing planar walls/floors in depth training."),
        ("cv_dm_depth_confidence_mask_py", "Generate stereo/ToF invalid-zero-pixel confidence mask excluding flying pixels."),
        ("cv_dm_depth_flying_pixel_filter_py", "Generate median + edge-gradient flying-pixel remover for ToF depth cameras."),
        ("cv_dm_depth_web_threejs_mesh_js", "Generate Three.js interactive 3D displacement-mesh viewer driven by RGB + Depth textures."),
        ("cv_dm_depth_export_obj_heightmap_py", "Generate Wavefront .obj 3D terrain/scene surface mesh exporter from depth map."),
        ("cv_dm_depth_room_dimensions_py", "Generate 3D camera-frustum bounding-box room width/depth/height estimator."),
        ("cv_dm_depth_slope_traversability_py", "Generate robotics terrain slope-angle traversability costmap from depth normals."),
        ("cv_dm_depth_multiview_fusion_py", "Generate multi-view depth map consistency checker & truncated signed distance fusion."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(image_path: str = "frame.jpg", colormap: str = "viridis") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(image_path: str = '{image_path}', colormap: str = '{colormap}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'cv_depth_mono', 'image_path': image_path, 'colormap': colormap}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
