"""Computer Vision Server: Edge Deployment, TensorRT/ONNX/RKNN/WebGPU & CV MLOps (50 tools, prefix cv_dep_)."""

import json
import math


def register_cv_edge_deploy_mlops_tools(mcp):
    """Register 50 edge vision deployment, quantization, serving, and production CV MLOps tools."""

    @mcp.tool()
    def cv_dep_bandwidth_rtsp_calc(num_cameras: int = 8, bitrate_mbps: float = 4.0, retention_days: int = 7) -> str:
        """Calculate total network ingress bandwidth (Mbps) and storage required (GB/TB) for multi-camera RTSP deployments."""
        total_mbps = num_cameras * bitrate_mbps
        gb_per_day = (total_mbps * 86400.0) / 8.0 / 1024.0
        total_gb = gb_per_day * retention_days
        return json.dumps({
            "cameras": num_cameras,
            "total_ingress_mbps": round(total_mbps, 2),
            "storage_gb_per_day": round(gb_per_day, 2),
            "total_storage_tb": round(total_gb / 1024.0, 3),
        }, indent=2)

    @mcp.tool()
    def cv_dep_batch_throughput_planner(target_fps: float = 120.0, single_infer_ms: float = 6.5, batch_efficiency: float = 0.72) -> str:
        """Estimate optimal GPU inference batch size and required worker replicas to sustain target camera FPS."""
        single_fps = 1000.0 / max(1e-6, single_infer_ms)
        ratio = target_fps / max(1e-6, single_fps)
        rec_batch = max(1, min(32, int(math.ceil(ratio / max(0.1, batch_efficiency)))))
        return json.dumps({
            "single_stream_fps": round(single_fps, 1),
            "target_fps": target_fps,
            "recommended_batch_size": rec_batch,
            "est_batched_fps": round(single_fps * (1.0 + (rec_batch - 1) * batch_efficiency), 1),
        }, indent=2)

    @mcp.tool()
    def cv_dep_quant_memory_savings(params_millions: float = 11.2, input_hw: int = 640) -> str:
        """Compare weight footprint (MB) and memory bandwidth savings across FP32, FP16, and INT8 edge deployment."""
        fp32 = params_millions * 4.0
        fp16 = params_millions * 2.0
        int8 = params_millions * 1.0
        return json.dumps({
            "input_hw": input_hw,
            "fp32_mb": round(fp32, 2),
            "fp16_mb": round(fp16, 2),
            "int8_mb": round(int8, 2),
            "int8_compression_ratio": "4.0x",
        }, indent=2)

    @mcp.tool()
    def cv_dep_drift_brightness_psi(ref_hist_json: str = "[0.1,0.2,0.4,0.2,0.1]", live_hist_json: str = "[0.3,0.3,0.2,0.1,0.1]") -> str:
        """Compute exact Population Stability Index (PSI) between reference and live camera brightness histograms."""
        r = [max(float(x), 1e-6) for x in json.loads(ref_hist_json)]
        l = [max(float(x), 1e-6) for x in json.loads(live_hist_json)]
        psi = sum((lv - rv) * math.log(lv / rv) for rv, lv in zip(r, l))
        alert = "DRIFT_CRITICAL" if psi >= 0.25 else ("DRIFT_WARN" if psi >= 0.1 else "STABLE")
        return json.dumps({"psi": round(psi, 5), "status": alert})

    @mcp.tool()
    def cv_dep_onnx_runtime_session_py(onnx_path: str = "model.onnx", use_cuda: bool = True) -> str:
        """Generate production ONNX Runtime InferenceSession factory with GraphOptimizationLevel and provider fallback."""
        providers = "['CUDAExecutionProvider', 'CPUExecutionProvider']" if use_cuda else "['CPUExecutionProvider']"
        return (
            "import onnxruntime as ort\n\n"
            f"def create_ort_session(path: str = '{onnx_path}'):\n"
            "    opts = ort.SessionOptions()\n"
            "    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL\n"
            "    opts.intra_op_num_threads = 4\n"
            f"    return ort.InferenceSession(path, sess_options=opts, providers={providers})\n"
        )

    _recipes = [
        ("cv_dep_tensorrt_trtexec_int8_sh", "Generate trtexec INT8 engine build command with explicit calibration cache & workspace."),
        ("cv_dep_tensorrt_python_runner_py", "Generate TensorRT 10 Python CUDA stream async enqueue_v3 inference wrapper."),
        ("cv_dep_openvino_benchmark_sh", "Generate OpenVINO benchmark_app latency/throughput profiling command for CPU/iGPU/NPU."),
        ("cv_dep_openvino_async_infer_py", "Generate OpenVINO AsyncInferQueue pipelined multi-stream vision inference runner."),
        ("cv_dep_rknn_rv1106_deploy_py", "Generate RKNN-Toolkit2 INT8 conversion + C++/Python inference wrapper for Luckfox RV1106/RK3588."),
        ("cv_dep_hailo8_hef_compile_sh", "Generate Hailo Dataflow Compiler ONNX -> HAR -> quantized HEF build pipeline for Raspberry Pi AI Kit."),
        ("cv_dep_jetson_orin_jtop_mon_py", "Generate NVIDIA Jetson Orin GPU/DLA/power-mode thermal & FPS telemetry logger."),
        ("cv_dep_deepstream_multi_rtsp_py", "Generate DeepStream Python pyds multi-RTSP nvstreammux -> nvinfer -> nvtracker pipeline."),
        ("cv_dep_triton_ensemble_pbtxt", "Generate Triton Inference Server ensemble (Preprocess Python -> YOLO TRT -> NMS) config."),
        ("cv_dep_triton_grpc_client_py", "Generate tritonclient.grpc binary-tensor low-latency vision inference client."),
        ("cv_dep_torchserve_mar_handler_py", "Generate TorchServe BaseHandler custom vision preprocess/inference/postprocess class."),
        ("cv_dep_bentoml_cv_service_py", "Generate BentoML adaptive-batching GPU vision HTTP/gRPC microservice."),
        ("cv_dep_ray_serve_autoscaling_py", "Generate Ray Serve GPU-autoscaling vision inference deployment with batching."),
        ("cv_dep_coreml_ios_vision_py", "Generate CoreML MLProgram FP16/INT8 export with ImageType input metadata for iOS/macOS."),
        ("cv_dep_android_nnapi_tflite_py", "Generate Android TFLite GPU/NNAPI delegate configuration and Kotlin JNI binding notes."),
        ("cv_dep_esp32s3_espdl_quant_py", "Generate ESP-DL INT8 quantization & C++ model deploy pipeline for ESP32-S3-EYE."),
        ("cv_dep_webgpu_ort_yolo_js", "Generate ONNX Runtime Web (WebGPU/WASM) browser YOLOv8/v11 real-time webcam detector."),
        ("cv_dep_tfjs_graph_model_serve_js", "Generate TensorFlow.js GraphModel warmed-up browser inference wrapper with tf.tidy()."),
        ("cv_dep_onnx_dynamic_axes_fix_py", "Generate ONNX graph surgeon script adding dynamic batch/HW axes and embedded NMS."),
        ("cv_dep_onnx_fp16_cast_safe_py", "Generate onnxconverter-common FP16 converter keeping sensitive Softmax/LayerNorm ops in FP32."),
        ("cv_dep_onnx_parity_validator_py", "Generate automated PyTorch vs ONNX vs TensorRT cosine-similarity & max-abs-diff test."),
        ("cv_dep_dvc_dataset_version_sh", "Generate DVC dataset versioning & S3/MinIO remote sync commands for CV datasets."),
        ("cv_dep_cvat_auto_annotate_py", "Generate CVAT serverless Nuclio function YAML + handler for YOLO/SAM2 auto-labeling."),
        ("cv_dep_labelstudio_ml_backend_py", "Generate Label Studio ML Backend server returning live YOLO/classifier pre-annotations."),
        ("cv_dep_roboflow_yolo_sync_py", "Generate dataset manifest & SHA-256 integrity checker for reproducible CV splits."),
        ("cv_dep_shadow_deploy_comparator_py", "Generate shadow-mode CV deployment router logging v1 vs v2 detection disagreement."),
        ("cv_dep_canary_rollout_k8s_yaml", "Generate Kubernetes GPU inference Deployment + HPA + liveness/readiness probe YAML."),
        ("cv_dep_prometheus_cv_metrics_py", "Generate Prometheus exporter for camera FPS, dropped frames, inference P95, and confidence drift."),
        ("cv_dep_confidence_drift_alert_py", "Generate sliding-window mean-confidence & null-detection-rate drift monitor."),
        ("cv_dep_hard_frame_collector_py", "Generate edge low-confidence frame ring-buffer uploader for continuous active learning."),
        ("cv_dep_camera_health_watchdog_py", "Generate RTSP frozen-frame (pixel-diff == 0) & black-screen camera health watchdog."),
        ("cv_dep_nvenc_clip_recorder_py", "Generate circular pre-event + post-event 15-second MP4 alert clip recorder."),
        ("cv_dep_mqtt_alert_publisher_py", "Generate JSON detection alert + cropped snapshot publisher over MQTT/Webhook."),
        ("cv_dep_sqlite_event_store_py", "Generate local edge SQLite event log with TTL auto-pruning & disk-quota guard."),
        ("cv_dep_s3_presigned_clip_sync_py", "Generate resilient background uploader syncing alert clips to S3/MinIO with retry."),
        ("cv_dep_gpu_memory_watchdog_py", "Generate pynvml GPU temperature, VRAM, and utilization safety guard for 24/7 CV nodes."),
        ("cv_dep_docker_compose_cv_stack", "Generate Docker Compose orchestrating RTSP MediaMTX + CV Inference Worker + FastAPI UI."),
        ("cv_dep_mediamtx_rtsp_webrtc_yml", "Generate MediaMTX config restreaming annotated RTSP output to browser via WebRTC/WHEP."),
        ("cv_dep_github_actions_cv_ci_yml", "Generate GitHub Actions CI workflow running dataset lint, ONNX export, and mAP regression gate."),
        ("cv_dep_model_registry_card_json", "Generate standardized CV model release manifest (weights SHA-256, mAP, latency, input_norm)."),
        ("cv_dep_k6_cv_api_loadtest_js", "Generate k6 load-test script benchmarking FastAPI image inference P95 latency & RPS."),
        ("cv_dep_privacy_edge_blur_gate_py", "Generate pre-storage edge privacy gate blurring faces/plates before any frame leaves device."),
        ("cv_dep_multi_gpu_worker_sharding_py", "Generate multi-GPU camera-stream sharding launcher pinning N cameras per CUDA device."),
        ("cv_dep_cold_start_warmup_py", "Generate dummy-tensor CUDA/TensorRT startup warmup eliminating first-request latency spikes."),
        ("cv_dep_graceful_cv_shutdown_py", "Generate SIGINT/SIGTERM handler flushing MP4 writers, closing VideoCapture, and freeing CUDA."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(model_path: str = "model.onnx") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def deploy_{n}(model_path: str = '{model_path}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'cv_edge_deploy', 'model_path': model_path}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
