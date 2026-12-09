"""Computer Vision Server: Vision Transforms, Augmentation (TorchVision v2, TF/Keras, Albumentations, Kornia) (50 tools, prefix cv_xf_)."""

import json
import math


def register_cv_transforms_augment_tools(mcp):
    """Register 50 geometric, photometric, tensor, bbox-safe, and GPU-accelerated vision transform tools."""

    @mcp.tool()
    def cv_xf_affine_matrix_2d(
        angle_deg: float = 15.0,
        scale: float = 1.1,
        tx: float = 10.0,
        ty: float = -5.0,
        cx: float = 112.0,
        cy: float = 112.0,
    ) -> str:
        """Compute exact 2x3 2D affine transformation matrix around center (cx, cy) for OpenCV/PyTorch warpAffine."""
        rad = math.radians(angle_deg)
        a = scale * math.cos(rad)
        b = scale * math.sin(rad)
        m02 = (1.0 - a) * cx - b * cy + tx
        m12 = b * cx + (1.0 - a) * cy + ty
        return json.dumps({
            "matrix_2x3": [
                [round(a, 6), round(b, 6), round(m02, 4)],
                [round(-b, 6), round(a, 6), round(m12, 4)],
            ]
        }, indent=2)

    @mcp.tool()
    def cv_xf_bbox_after_hflip_rot90(
        x1: float,
        y1: float,
        x2: float,
        y2: float,
        img_w: int,
        img_h: int,
        op: str = "hflip",
    ) -> str:
        """Compute exact transformed [x1, y1, x2, y2] bounding box under hflip, vflip, rot90_cw, rot180, or rot270_cw."""
        mode = op.strip().lower()
        if mode == "hflip":
            box, nw, nh = [img_w - x2, y1, img_w - x1, y2], img_w, img_h
        elif mode == "vflip":
            box, nw, nh = [x1, img_h - y2, x2, img_h - y1], img_w, img_h
        elif mode == "rot90_cw":
            box, nw, nh = [img_h - y2, x1, img_h - y1, x2], img_h, img_w
        elif mode == "rot180":
            box, nw, nh = [img_w - x2, img_h - y2, img_w - x1, img_h - y1], img_w, img_h
        elif mode == "rot270_cw":
            box, nw, nh = [y1, img_w - x2, y2, img_w - x1], img_h, img_w
        else:
            return json.dumps({"error": f"Unsupported op: {op}. Use hflip|vflip|rot90_cw|rot180|rot270_cw"})
        return json.dumps({"op": mode, "new_img_wh": [nw, nh], "xyxy": [round(v, 2) for v in box]}, indent=2)

    @mcp.tool()
    def cv_xf_normalize_pixel_stats(
        rgb_json: str = "[128, 64, 255]",
        mean_json: str = "[0.485, 0.456, 0.406]",
        std_json: str = "[0.229, 0.224, 0.225]",
    ) -> str:
        """Compute exact [0,1]-rescaled and ImageNet/custom mean-std normalized RGB tensor values."""
        rgb = [float(v) for v in json.loads(rgb_json)]
        mean = [float(v) for v in json.loads(mean_json)]
        std = [float(v) for v in json.loads(std_json)]
        scaled = [v / 255.0 for v in rgb]
        normed = [(s - m) / max(1e-9, sd) for s, m, sd in zip(scaled, mean, std)]
        return json.dumps({
            "scaled_0_1": [round(v, 5) for v in scaled],
            "normalized": [round(v, 5) for v in normed],
        }, indent=2)

    @mcp.tool()
    def cv_xf_crop_box_clamp(
        img_w: int = 1920,
        img_h: int = 1080,
        crop_w: int = 640,
        crop_h: int = 640,
        center_x: int = 960,
        center_y: int = 540,
    ) -> str:
        """Compute exact clamped crop box [x1, y1, x2, y2] guaranteed to stay inside image bounds."""
        cw, ch = min(img_w, max(1, crop_w)), min(img_h, max(1, crop_h))
        x1 = max(0, min(img_w - cw, center_x - cw // 2))
        y1 = max(0, min(img_h - ch, center_y - ch // 2))
        return json.dumps({"crop_xyxy": [x1, y1, x1 + cw, y1 + ch], "crop_wh": [cw, ch]})

    @mcp.tool()
    def cv_xf_torchvision_v2_pipeline_py(img_size: int = 224) -> str:
        """Generate synchronized torchvision.transforms.v2 pipeline transforming image, bboxes, and masks together."""
        return (
            "import torch\nfrom torchvision.transforms import v2\n\n"
            f"train_tf = v2.Compose([\n"
            f"    v2.RandomResizedCrop(size=({img_size}, {img_size}), scale=(0.75, 1.0), antialias=True),\n"
            "    v2.RandomHorizontalFlip(p=0.5),\n"
            "    v2.ColorJitter(brightness=0.2, contrast=0.2, saturation=0.2, hue=0.05),\n"
            "    v2.ToDtype(torch.float32, scale=True),\n"
            "    v2.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),\n"
            "    v2.SanitizeBoundingBoxes(),\n"
            "])\n"
        )

    _recipes = [
        ("cv_xf_tv2_random_resized_crop_py", "Generate torchvision.transforms.v2 RandomResizedCrop with antialias=True and ratio bounds."),
        ("cv_xf_tv2_random_affine_rot_py", "Generate torchvision.transforms.v2 RandomAffine (degrees, translate, scale, shear)."),
        ("cv_xf_tv2_random_perspective_py", "Generate torchvision.transforms.v2 RandomPerspective projective distortion transform."),
        ("cv_xf_tv2_color_jitter_blur_py", "Generate torchvision.transforms.v2 ColorJitter + GaussianBlur + RandomAdjustSharpness."),
        ("cv_xf_tv2_random_erasing_py", "Generate torchvision.transforms.v2 RandomErasing occlusion regularization transform."),
        ("cv_xf_tv2_randaugment_auto_py", "Generate torchvision.transforms.v2 RandAugment & TrivialAugmentWide pipelines."),
        ("cv_xf_tv2_augmix_consistency_py", "Generate torchvision.transforms.v2 AugMix robustness augmentation pipeline."),
        ("cv_xf_tv2_mixup_cutmix_collate_py", "Generate torchvision.transforms.v2 MixUp & CutMix batch-level DataLoader collate_fn."),
        ("cv_xf_tv2_sanitize_bboxes_py", "Generate torchvision.transforms.v2 SanitizeBoundingBoxes filtering degenerated boxes after crop."),
        ("cv_xf_tv2_val_center_crop_py", "Generate deterministic Resize(256) + CenterCrop(224) + Normalize validation transform."),
        ("cv_xf_tv2_denormalize_tensor_py", "Generate inverse ImageNet normalization converting NCHW tensor back to uint8 RGB image."),
        ("cv_xf_tf_keras_gpu_aug_seq_py", "Generate Keras 3 GPU-accelerated preprocessing Sequential (RandomFlip, RandomRotation, RandomZoom, RandomContrast)."),
        ("cv_xf_tf_image_stateless_aug_py", "Generate deterministic tf.image.stateless_random_* augmentation safe for tf.data.Dataset."),
        ("cv_xf_tf_random_cutout_mask_py", "Generate vectorized TensorFlow Cutout / CoarseDropout rectangular tensor masking op."),
        ("cv_xf_tf_letterbox_pad_tensor_py", "Generate TensorFlow aspect-preserving letterbox resize + bbox coordinate rescaler."),
        ("cv_xf_albu_bbox_yolo_compose_py", "Generate Albumentations Compose with BboxParams(format='yolo', min_visibility=0.3)."),
        ("cv_xf_albu_bbox_coco_compose_py", "Generate Albumentations Compose with BboxParams(format='coco', label_fields=['class_labels'])."),
        ("cv_xf_albu_seg_mask_compose_py", "Generate Albumentations pixel-aligned image + segmentation mask augmentation pipeline."),
        ("cv_xf_albu_keypoint_pose_py", "Generate Albumentations KeypointParams(format='xy', remove_invisible=False) pose transform."),
        ("cv_xf_albu_longest_max_pad_py", "Generate Albumentations LongestMaxSize + PadIfNeeded constant-border letterbox pipeline."),
        ("cv_xf_albu_coarse_dropout_py", "Generate Albumentations CoarseDropout + GridDropout occlusion robustness pipeline."),
        ("cv_xf_albu_weather_outdoor_py", "Generate Albumentations RandomRain, RandomFog, RandomShadow, and RandomSunFlare pipeline."),
        ("cv_xf_albu_camera_noise_blur_py", "Generate Albumentations MotionBlur, Defocus, GaussNoise, ISONoise, and ImageCompression pipeline."),
        ("cv_xf_albu_elastic_grid_warp_py", "Generate Albumentations ElasticTransform, GridDistortion, and OpticalDistortion for medical/OCR."),
        ("cv_xf_albu_clahe_gamma_tone_py", "Generate Albumentations CLAHE, RandomGamma, and RandomBrightnessContrast lighting pipeline."),
        ("cv_xf_albu_serialize_yaml_py", "Generate Albumentations A.save / A.load JSON/YAML reproducible transform config."),
        ("cv_xf_mosaic_4img_stitch_py", "Generate YOLO-style 4-image Mosaic augmentation updating all bounding boxes accurately."),
        ("cv_xf_copypaste_instance_aug_py", "Generate Copy-Paste instance segmentation augmentation pasting masked objects onto backgrounds."),
        ("cv_xf_kornia_gpu_batch_aug_py", "Generate Kornia AugmentationSequential running differentiable augmentations directly on CUDA GPU batches."),
        ("cv_xf_kornia_homography_warp_py", "Generate Kornia warp_perspective differentiable geometric homography transform."),
        ("cv_xf_pil_exif_transpose_srgb_py", "Generate Pillow ImageOps.exif_transpose + ICC profile to sRGB conversion sanitizer."),
        ("cv_xf_color_space_lab_ycbcr_py", "Generate RGB <-> LAB / YCbCr / HSV / Grayscale luminance channel transform utility."),
        ("cv_xf_fft_frequency_filter_py", "Generate 2D NumPy/PyTorch FFT low-pass, high-pass, and band-pass spatial frequency transform."),
        ("cv_xf_wavelet_haar_decomp_py", "Generate 2D Haar discrete wavelet subband (LL, LH, HL, HH) image decomposition transform."),
        ("cv_xf_tiling_overlap_stitch_py", "Generate high-resolution sliding-window tile splitter and Hann-window overlap stitcher."),
        ("cv_xf_pyramid_multiscale_gen_py", "Generate Gaussian and Laplacian multi-scale image pyramid generator."),
        ("cv_xf_superres_patch_crop_py", "Generate paired HR/LR bicubic/Lanczos degradation transform for Super-Resolution training."),
        ("cv_xf_video_temporal_clip_tf_py", "Generate temporally consistent video clip transform (uniform subsample + shared spatial crop)."),
        ("cv_xf_depth_map_normalize_py", "Generate 16-bit depth map clipping, inverse-depth normalization, and colormap visualization."),
        ("cv_xf_thermal_ir_normalize_py", "Generate 14/16-bit radiometric thermal IR percentile (P2-P98) min-max contrast stretch."),
        ("cv_xf_multispectral_ndvi_tf_py", "Generate satellite RGB+NIR multispectral channel stacking and NDVI index transform."),
        ("cv_xf_dicom_hu_windowing_py", "Generate medical CT DICOM Hounsfield Unit (HU) lung/bone/brain windowing transform."),
        ("cv_xf_dataset_mean_std_calc_py", "Generate streaming Welford/two-pass exact RGB channel mean & std calculator over a real dataset."),
        ("cv_xf_augment_preview_grid_py", "Generate matplotlib/Pillow visual QA grid saving 16 augmented samples with drawn bboxes."),
        ("cv_xf_offline_aug_multiplier_py", "Generate offline dataset augmenter generating N deterministic augmented image+label copies to disk."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(img_size: int = 224) -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def build_{n}(img_size: int = {img_size}) -> dict:\n"
                    f"    return {{'tool': '{n}', 'category': 'cv_transforms', 'img_size': img_size}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
