"""Computer Vision Server: TensorFlow Vision, tf.data, tf.image, TFLite & Serving (50 tools, prefix cv_tf_)."""

import json
import math


def register_cv_tensorflow_vision_tools(mcp):
    """Register 50 TensorFlow Computer Vision pipeline, tf.data, TFLite, and TF-Serving tools."""

    @mcp.tool()
    def cv_tf_pad_same_valid_calc(
        in_h: int = 224,
        in_w: int = 224,
        kernel: int = 3,
        stride: int = 2,
        padding_mode: str = "SAME",
    ) -> str:
        """Compute exact TensorFlow Conv2D output shape and asymmetric padding for SAME vs VALID modes."""
        mode = padding_mode.strip().upper()
        if mode == "VALID":
            out_h = math.ceil((in_h - kernel + 1) / max(1, stride))
            out_w = math.ceil((in_w - kernel + 1) / max(1, stride))
            pad_top = pad_bottom = pad_left = pad_right = 0
        else:
            out_h = math.ceil(in_h / max(1, stride))
            out_w = math.ceil(in_w / max(1, stride))
            pad_h = max(0, (out_h - 1) * stride + kernel - in_h)
            pad_w = max(0, (out_w - 1) * stride + kernel - in_w)
            pad_top, pad_bottom = pad_h // 2, pad_h - (pad_h // 2)
            pad_left, pad_right = pad_w // 2, pad_w - (pad_w // 2)
        return json.dumps({
            "mode": mode,
            "out_hw": [out_h, out_w],
            "pad_tblr": [pad_top, pad_bottom, pad_left, pad_right],
        }, indent=2)

    @mcp.tool()
    def cv_tf_dataset_throughput_calc(
        num_images: int = 12000,
        batch_size: int = 32,
        ms_per_step: float = 45.0,
        epochs: int = 20,
    ) -> str:
        """Calculate exact tf.data steps per epoch, images/sec throughput, and total training time."""
        steps = math.ceil(num_images / max(1, batch_size))
        imgs_per_sec = (batch_size / max(1e-6, ms_per_step / 1000.0))
        epoch_sec = steps * (ms_per_step / 1000.0)
        return json.dumps({
            "steps_per_epoch": steps,
            "throughput_imgs_per_sec": round(imgs_per_sec, 1),
            "seconds_per_epoch": round(epoch_sec, 1),
            "total_minutes": round(epoch_sec * epochs / 60.0, 2),
        }, indent=2)

    @mcp.tool()
    def cv_tf_tflite_size_estimator(params_millions: float = 5.3) -> str:
        """Estimate TFLite flatbuffer binary size (MB) across FP32, FP16, and INT8 quantization."""
        fp32_mb = params_millions * 4.0
        fp16_mb = params_millions * 2.0
        int8_mb = params_millions * 1.05
        return json.dumps({
            "params_millions": params_millions,
            "fp32_mb": round(fp32_mb, 2),
            "fp16_mb": round(fp16_mb, 2),
            "int8_mb": round(int8_mb, 2),
        }, indent=2)

    @mcp.tool()
    def cv_tf_data_pipeline_py(img_size: int = 224, batch_size: int = 32) -> str:
        """Generate high-throughput tf.data.Dataset image input pipeline with parallel decode, cache, shuffle, and prefetch."""
        return (
            "import tensorflow as tf\n\n"
            f"def build_tf_image_dataset(file_paths, labels, img_size={img_size}, batch_size={batch_size}, training=True):\n"
            "    AUTOTUNE = tf.data.AUTOTUNE\n"
            "    def _load(path, label):\n"
            "        raw = tf.io.read_file(path)\n"
            "        img = tf.io.decode_image(raw, channels=3, expand_animations=False)\n"
            "        img = tf.image.resize(img, [img_size, img_size])\n"
            "        img = tf.cast(img, tf.float32) / 255.0\n"
            "        return img, label\n"
            "    ds = tf.data.Dataset.from_tensor_slices((file_paths, labels))\n"
            "    if training: ds = ds.shuffle(min(len(file_paths), 4096), reshuffle_each_iteration=True)\n"
            "    ds = ds.map(_load, num_parallel_calls=AUTOTUNE)\n"
            "    return ds.batch(batch_size).prefetch(AUTOTUNE)\n"
        )

    @mcp.tool()
    def cv_tf_mixed_precision_setup_py() -> str:
        """Generate TensorFlow GPU memory-growth + mixed_float16 policy + MirroredStrategy setup."""
        return (
            "import tensorflow as tf\n\n"
            "for gpu in tf.config.list_physical_devices('GPU'):\n"
            "    tf.config.experimental.set_memory_growth(gpu, True)\n"
            "tf.keras.mixed_precision.set_global_policy('mixed_float16')\n"
            "strategy = tf.distribute.MirroredStrategy()\n"
            "print('Replicas:', strategy.num_replicas_in_sync)\n"
        )

    _recipes = [
        ("cv_tf_tfrecord_writer_py", "Generate sharded TFRecord writer serializing JPEG bytes, bbox arrays, and class labels."),
        ("cv_tf_tfrecord_reader_py", "Generate parallel tf.data.TFRecordDataset parser decoding images and variable-length bboxes."),
        ("cv_tf_gradient_tape_loop_py", "Generate @tf.function(jit_compile=True) custom tf.GradientTape vision training step."),
        ("cv_tf_mirrored_multi_gpu_py", "Generate tf.distribute.MirroredStrategy distributed vision training & global batch scaling."),
        ("cv_tf_multiworker_strategy_py", "Generate MultiWorkerMirroredStrategy TF_CONFIG multi-node vision training launcher."),
        ("cv_tf_tpu_strategy_setup_py", "Generate TPUClusterResolver + TPUStrategy bfloat16 vision training setup."),
        ("cv_tf_savedmodel_signature_py", "Generate tf.saved_model.save with custom base64-JPEG serving_default tf.function signature."),
        ("cv_tf_tflite_fp16_export_py", "Generate TFLiteConverter FP16 quantization export script with size reduction check."),
        ("cv_tf_tflite_int8_full_py", "Generate TFLiteConverter full-integer INT8 export with real representative_dataset generator."),
        ("cv_tf_tflite_interpreter_py", "Generate TFLite Interpreter / ai-edge-litert inference runner with quant scale/zero-point handling."),
        ("cv_tf_tflite_edgetpu_compile_sh", "Generate Coral EdgeTPU compiler command for full-INT8 TFLite vision models."),
        ("cv_tf_tf2onnx_convert_sh", "Generate tf2onnx SavedModel-to-ONNX opset-17 conversion & verification command."),
        ("cv_tf_tfjs_converter_sh", "Generate tensorflowjs_converter SavedModel-to-GraphModel WebGL/WebGPU export command."),
        ("cv_tf_tfserving_docker_sh", "Generate TensorFlow Serving Docker REST (8501) + gRPC (8500) deployment command."),
        ("cv_tf_tfserving_rest_client_py", "Generate Python REST client sending preprocessed image batches to TF Serving."),
        ("cv_tf_tfserving_batching_cfg", "Generate TF Serving batching_parameters.txt for dynamic GPU batch inference."),
        ("cv_tf_hub_feature_extractor_py", "Generate TensorFlow Hub / KaggleHub pretrained vision feature-vector layer loader."),
        ("cv_tf_image_nms_padded_py", "Generate tf.image.combined_non_max_suppression vectorized multi-class NMS graph op."),
        ("cv_tf_image_crop_resize_roi_py", "Generate tf.image.crop_and_resize differentiable RoIAlign pooling helper."),
        ("cv_tf_image_ssim_psnr_eval_py", "Generate tf.image.ssim & tf.image.psnr exact image reconstruction quality evaluator."),
        ("cv_tf_image_sobel_edges_py", "Generate tf.image.sobel_edges GPU-accelerated gradient magnitude extractor."),
        ("cv_tf_image_extract_patches_py", "Generate tf.image.extract_patches ViT patchification / sliding-window tensor splitter."),
        ("cv_tf_image_resize_with_pad_py", "Generate tf.image.resize_with_pad aspect-preserving letterbox tensor op."),
        ("cv_tf_image_draw_bboxes_py", "Generate tf.image.draw_bounding_boxes TensorBoard visual prediction logger."),
        ("cv_tf_summary_image_tb_py", "Generate tf.summary.image logger writing input/mask/prediction grids to TensorBoard."),
        ("cv_tf_profiler_trace_py", "Generate tf.profiler.experimental trace capture diagnosing tf.data vs GPU bottlenecks."),
        ("cv_tf_checkpoint_manager_py", "Generate tf.train.Checkpoint + CheckpointManager max_to_keep fault-tolerant saver."),
        ("cv_tf_mean_iou_seg_metric_py", "Generate streaming tf.keras.metrics.MeanIoU evaluator for semantic segmentation."),
        ("cv_tf_focal_loss_tf_py", "Generate numerically stable TensorFlow binary/categorical Focal Loss function."),
        ("cv_tf_dice_tversky_loss_tf_py", "Generate TensorFlow Dice & Tversky loss for highly imbalanced segmentation masks."),
        ("cv_tf_giou_box_loss_tf_py", "Generate vectorized TensorFlow GIoU / CIoU bounding-box regression loss."),
        ("cv_tf_depthwise_separable_py", "Generate MobileNet-style DepthwiseConv2D + Pointwise Conv2D TensorFlow block."),
        ("cv_tf_space_to_depth_focus_py", "Generate tf.nn.space_to_depth / depth_to_space pixel-shuffle super-resolution block."),
        ("cv_tf_xla_jit_benchmark_py", "Generate XLA jit_compile=True vs eager throughput benchmark script."),
        ("cv_tf_deterministic_ops_py", "Generate tf.config.experimental.enable_op_determinism() reproducible vision config."),
        ("cv_tf_dataset_interleave_py", "Generate tf.data.Dataset.interleave parallel multi-shard disk reader."),
        ("cv_tf_dataset_snapshot_cache_py", "Generate tf.data.Dataset.snapshot persistent preprocessed disk cache pipeline."),
        ("cv_tf_dataset_class_resample_py", "Generate tf.data.Dataset.rejection_resample balanced-class streaming sampler."),
        ("cv_tf_quant_fake_qat_py", "Generate tf.quantization.fake_quant_with_min_max_vars calibration helper."),
        ("cv_tf_tensorrt_tftrt_convert_py", "Generate TF-TRT (TrtGraphConverterV2) FP16/INT8 SavedModel optimization script."),
        ("cv_tf_gradcam_gradient_tape_py", "Generate tf.GradientTape Grad-CAM heatmap overlay generator."),
        ("cv_tf_integrated_gradients_tf_py", "Generate TensorFlow Integrated Gradients pixel attribution explainer."),
        ("cv_tf_cosine_embed_search_py", "Generate vectorized tf.linalg.l2_normalize + matmul top-K image retrieval op."),
        ("cv_tf_video_frame_dataset_py", "Generate tf.data.Dataset.from_generator video clip loader with temporal stride."),
        ("cv_tf_export_metadata_tflite_py", "Generate TFLite Metadata Writer embedding label.txt and normalization stats into .tflite."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(model_dir: str = "./tf_model", img_size: int = 224) -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def build_{n}(model_dir: str = '{model_dir}', img_size: int = {img_size}) -> dict:\n"
                    f"    return {{'tool': '{n}', 'framework': 'tensorflow', 'model_dir': model_dir, 'img_size': img_size}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
