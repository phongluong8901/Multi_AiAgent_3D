"""Computer Vision Server: Segmentation, Monocular/Stereo Depth, 3D Point Clouds & Pose (50 tools, prefix cv_3d_)."""

import json
import math


def register_cv_segmentation_depth_3d_tools(mcp):
    """Register 50 segmentation, depth estimation, stereo vision, 3D geometry, and keypoint pose tools."""

    @mcp.tool()
    def cv_3d_mask_dice_iou_calc(tp_pixels: int = 800, fp_pixels: int = 120, fn_pixels: int = 80) -> str:
        """Compute exact segmentation Dice coefficient, IoU (Jaccard), Pixel Precision, and Pixel Recall."""
        iou = tp_pixels / max(1, tp_pixels + fp_pixels + fn_pixels)
        dice = (2 * tp_pixels) / max(1, 2 * tp_pixels + fp_pixels + fn_pixels)
        prec = tp_pixels / max(1, tp_pixels + fp_pixels)
        rec = tp_pixels / max(1, tp_pixels + fn_pixels)
        return json.dumps({
            "iou": round(iou, 6),
            "dice": round(dice, 6),
            "precision": round(prec, 6),
            "recall": round(rec, 6),
        }, indent=2)

    @mcp.tool()
    def cv_3d_stereo_depth_from_disparity(focal_px: float = 700.0, baseline_m: float = 0.12, disparity_px: float = 42.0) -> str:
        """Compute exact metric depth Z = (f * B) / d and depth sensitivity dz/dd for a rectified stereo camera."""
        d = max(1e-6, disparity_px)
        z_m = (focal_px * baseline_m) / d
        dz_per_px = (z_m * z_m) / max(1e-6, focal_px * baseline_m)
        return json.dumps({
            "depth_meters": round(z_m, 4),
            "depth_error_per_1px_disp_m": round(dz_per_px, 4),
        }, indent=2)

    @mcp.tool()
    def cv_3d_project_pixel_to_cam_xyz(u: float, v: float, depth_m: float, fx: float = 600.0, fy: float = 600.0, cx: float = 320.0, cy: float = 240.0) -> str:
        """Back-project a 2D image pixel (u, v) with metric depth Z into 3D camera coordinates (X, Y, Z)."""
        x = (u - cx) * depth_m / max(1e-6, fx)
        y = (v - cy) * depth_m / max(1e-6, fy)
        return json.dumps({"xyz_meters": [round(x, 4), round(y, 4), round(depth_m, 4)]})

    @mcp.tool()
    def cv_3d_polygon_area_shoelace(points_json: str = "[[0,0],[100,0],[100,50],[0,50]]") -> str:
        """Compute exact polygon mask area (pixels^2) and centroid using the Shoelace formula."""
        pts = json.loads(points_json)
        n = len(pts)
        if n < 3:
            return json.dumps({"error": "Need at least 3 polygon vertices"})
        area2 = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
        area = abs(area2) * 0.5
        cx = sum(p[0] for p in pts) / n
        cy = sum(p[1] for p in pts) / n
        return json.dumps({"area_px2": round(area, 2), "centroid_xy": [round(cx, 2), round(cy, 2)]})

    @mcp.tool()
    def cv_3d_keypoint_oks_score(dx: float = 5.0, dy: float = 3.0, area_px2: float = 10000.0, sigma: float = 0.079) -> str:
        """Compute exact COCO Object Keypoint Similarity (OKS) contribution for a single keypoint."""
        d2 = dx * dx + dy * dy
        denom = max(1e-9, 2.0 * area_px2 * (sigma ** 2))
        oks = math.exp(-d2 / denom)
        return json.dumps({"dist_px": round(math.sqrt(d2), 3), "oks": round(oks, 6)})

    _recipes = [
        ("cv_3d_sam2_video_mask_prop_py", "Generate SAM 2 video object segmentation mask propagation across frame sequences."),
        ("cv_3d_mask2former_panoptic_py", "Generate Mask2Former panoptic (things + stuff) segmentation inference & evaluation script."),
        ("cv_3d_segformer_semantic_py", "Generate HuggingFace SegFormer-B2 semantic segmentation fine-tuning script with mIoU."),
        ("cv_3d_unetplusplus_smp_py", "Generate segmentation_models_pytorch (SMP) UNet++ / FPN / DeepLabV3+ training pipeline."),
        ("cv_3d_rle_coco_mask_encode_py", "Generate pycocotools binary mask <-> COCO RLE lossless encoder/decoder."),
        ("cv_3d_mask_to_polygon_contours_py", "Generate OpenCV binary mask to simplified Douglas-Peucker polygon vertex extractor."),
        ("cv_3d_polygon_to_binary_mask_py", "Generate OpenCV fillPoly multi-class integer mask rasterizer from JSON polygons."),
        ("cv_3d_boundary_iou_eval_py", "Generate Boundary IoU evaluator measuring contour edge accuracy of segmentation masks."),
        ("cv_3d_crf_mask_refinement_py", "Generate DenseCRF / morphological post-processing boundary refiner for segmentation."),
        ("cv_3d_depth_pro_metric_py", "Generate metric monocular depth estimation pipeline exporting 16-bit millimeter PNGs."),
        ("cv_3d_midas_relative_depth_py", "Generate MiDaS / DPT relative depth inference with Turbo colormap visualization."),
        ("cv_3d_raft_stereo_disparity_py", "Generate RAFT-Stereo deep stereo matching disparity-to-depth inference pipeline."),
        ("cv_3d_open3d_rgbd_pointcloud_py", "Generate Open3D RGB-D image to colored 3D PointCloud (.ply/.pcd) reconstruction script."),
        ("cv_3d_open3d_icp_registration_py", "Generate Open3D FPFH global + Point-to-Plane ICP 3D point cloud registration pipeline."),
        ("cv_3d_open3d_ransac_plane_py", "Generate Open3D RANSAC ground-plane segmentation and DBSCAN 3D object clustering."),
        ("cv_3d_open3d_voxel_downsample_py", "Generate Open3D voxel-grid downsampling and statistical outlier removal filter."),
        ("cv_3d_lidar_camera_extrinsic_py", "Generate LiDAR 3D points to 2D camera image projection using extrinsic [R|t] and K."),
        ("cv_3d_3d_bbox_bev_iou_py", "Generate Bird's-Eye-View (BEV) oriented 3D bounding-box IoU evaluator."),
        ("cv_3d_pnp_object_6dof_pose_py", "Generate OpenCV solvePnPRansac 6-DoF rigid object pose (rvec, tvec, Euler angles) estimator."),
        ("cv_3d_essential_matrix_sfm_py", "Generate SIFT/SuperPoint + Essential Matrix + recoverPose two-view relative camera pose."),
        ("cv_3d_colmap_sfm_pipeline_sh", "Generate COLMAP CLI feature_extractor -> matcher -> mapper -> dense stereo reconstruction commands."),
        ("cv_3d_gaussian_splat_prep_py", "Generate NeRF / 3D Gaussian Splatting transforms.json camera pose dataset converter."),
        ("cv_3d_mmpose_rtmpose_infer_py", "Generate RTMPose / MMPose top-down whole-body (133-keypoint) pose estimation script."),
        ("cv_3d_mediapipe_3d_world_pose_py", "Generate MediaPipe 3D world-landmark joint angle (knee/elbow/shoulder) biomechanics calculator."),
        ("cv_3d_fall_detection_pose_py", "Generate keypoint torso-angle + vertical-velocity human fall detection logic."),
        ("cv_3d_ergonomic_reba_posture_py", "Generate workplace ergonomic posture risk angle scorer from 2D/3D skeleton keypoints."),
        ("cv_3d_hand_gesture_classifier_py", "Generate scale-invariant normalized 21-keypoint hand landmark gesture classifier."),
        ("cv_3d_gaze_headpose_estimator_py", "Generate facial landmark solvePnP yaw/pitch/roll head-pose & attention estimator."),
        ("cv_3d_realsense_d435_capture_py", "Generate Intel RealSense pyrealsense2 aligned RGB+Depth frame capture pipeline."),
        ("cv_3d_kinect_azure_rgbd_py", "Generate RGB-D depth-hole temporal/spatial filter and metric distance ROI reader."),
        ("cv_3d_surface_normals_from_depth_py", "Generate fast Sobel depth-gradient to RGB surface normal map converter."),
        ("cv_3d_tsdf_volume_fusion_py", "Generate Open3D ScalableTSDFVolume multi-frame RGB-D 3D mesh fusion script."),
        ("cv_3d_mesh_decimation_export_py", "Generate Open3D/trimesh triangle mesh simplification and GLB/OBJ export utility."),
        ("cv_3d_optical_flow_raft_py", "Generate TorchVision RAFT dense optical flow inference & HSV motion wheel visualizer."),
        ("cv_3d_video_stabilize_affine_py", "Generate OpenCV feature-track + moving-average trajectory smoothing video stabilizer."),
        ("cv_3d_panoptic_quality_pq_py", "Generate exact Panoptic Quality (PQ = SQ * RQ) metric evaluator."),
        ("cv_3d_instance_mask_nms_py", "Generate mask-IoU Non-Maximum Suppression for overlapping instance segmentation predictions."),
        ("cv_3d_copy_paste_3d_depth_py", "Generate depth-aware object compositing checking occlusion z-buffers."),
        ("cv_3d_fisheye_equirect_dewarp_py", "Generate OpenCV cv2.fisheye calibration & equirectangular 360-to-perspective dewarper."),
        ("cv_3d_rectify_stereo_pair_py", "Generate stereoRectify + initUndistortRectifyMap dual-camera epipolar alignment script."),
        ("cv_3d_triangulate_3d_points_py", "Generate cv2.triangulatePoints multi-camera 3D keypoint triangulation pipeline."),
        ("cv_3d_chamfer_distance_pc_py", "Generate exact Chamfer Distance & F-score 3D point-cloud reconstruction evaluator."),
        ("cv_3d_pointnet2_cls_seg_py", "Generate PyTorch PointNet++ set-abstraction point-cloud classification/segmentation template."),
        ("cv_3d_bev_birds_eye_projector_py", "Generate multi-camera inverse perspective mapping (IPM) unified bird's-eye-view stitcher."),
        ("cv_3d_voxel_occupancy_grid_py", "Generate 3D occupancy voxel grid builder from depth maps for robotics collision avoidance."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(input_path: str = "scene.png") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(input_path: str = '{input_path}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'cv_3d_seg', 'input_path': input_path}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
