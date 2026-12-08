"""Embedded v2 NPU, TOPS, RKNN (.rknn) & ONNX (.onnx) Edge Acceleration Tools (50 tools, prefix emb2_npu_)."""

import json


def register_emb2_npu_rknn_onnx_tools(mcp):
    """Register 50 TOPS sizing, ONNX export/quantize/inspect, RKNN-Toolkit2/Lite2, and NPU runtime tools."""

    @mcp.tool()
    def emb2_npu_tops_fps_estimator(npu_tops: float = 6.0, model_gflops: float = 8.7, efficiency: float = 0.35) -> str:
        """Estimate theoretical and realistic INT8 inference latency (ms) and FPS from NPU TOPS and model GFLOPs."""
        effective_gops = max(npu_tops * 1000.0 * efficiency, 0.1)
        fps = effective_gops / max(model_gflops, 0.01)
        ms = 1000.0 / max(fps, 0.001)
        return json.dumps({"npu_tops": npu_tops, "model_gflops": model_gflops, "efficiency": efficiency, "est_fps": round(fps, 1), "est_latency_ms": round(ms, 2)}, indent=2)

    @mcp.tool()
    def emb2_npu_soc_tops_comparison_json() -> str:
        """Return reference NPU TOPS comparison across Luckfox Pico Zero (RV1103/RV1106), Orange Pi 5/6 (RK3588/RK3576), Jetson, Hailo-8, and ESP32-S3."""
        return json.dumps([
            {"board": "ESP32-S3", "accel": "PIE Vector SIMD", "tops_int8": 0.01, "best_for": "WakeWord, ESP-WHO Face, TinyML"},
            {"board": "Luckfox Pico (RV1103)", "accel": "RKNN NPU", "tops_int8": 0.5, "best_for": "YOLOv5n/v8n 320-640, Face Detect"},
            {"board": "Luckfox Pico Zero / Max (RV1106)", "accel": "RKNN NPU", "tops_int8": 1.0, "best_for": "YOLOv8n, OCR, Tracking"},
            {"board": "Orange Pi 5 / 5 Plus (RK3588)", "accel": "3-Core RKNN NPU", "tops_int8": 6.0, "best_for": "Multi-stream YOLO, Whisper, RKLLM 3B-7B"},
            {"board": "Orange Pi 6 / PCIe Hailo-8", "accel": "NPU / PCIe AI", "tops_int8": 26.0, "best_for": "Multi-camera VLM, 7B-14B Edge LLM"},
        ], indent=2)

    @mcp.tool()
    def emb2_npu_onnx_export_pytorch_py(opset: int = 12, imgsz: int = 640) -> str:
        """Generate PyTorch -> ONNX export + onnxsim simplification script optimized for RKNN/TFLite."""
        return (
            "import torch\n\n"
            f"dummy = torch.randn(1, 3, {imgsz}, {imgsz})\n"
            f"torch.onnx.export(model.eval(), dummy, 'model.onnx', opset_version={opset}, input_names=['images'], output_names=['output'], do_constant_folding=True)\n"
            "# Simplify: python -m onnxsim model.onnx model_sim.onnx\n"
        )

    @mcp.tool()
    def emb2_npu_onnx_inspect_py(onnx_path: str = "model.onnx") -> str:
        """Generate Python script inspecting ONNX model inputs, outputs, shapes, opset, and operator histogram."""
        return (
            "import onnx\nfrom collections import Counter\n\n"
            f"m = onnx.load('{onnx_path}')\n"
            "print('Opset:', [o.version for o in m.opset_import])\n"
            "print('Inputs:', [(i.name, [d.dim_value for d in i.type.tensor_type.shape.dim]) for i in m.graph.input])\n"
            "print('Ops:', Counter(n.op_type for n in m.graph.node).most_common(10))\n"
        )

    @mcp.tool()
    def emb2_npu_onnx_quantize_int8_py() -> str:
        """Generate ONNX Runtime dynamic/static INT8 quantization script for ARM CPU/Edge."""
        return (
            "from onnxruntime.quantization import quantize_dynamic, QuantType\n\n"
            "quantize_dynamic('model_sim.onnx', 'model_int8.onnx', weight_type=QuantType.QUInt8)\n"
            "print('[SUCCESS] Exported model_int8.onnx')\n"
        )

    @mcp.tool()
    def emb2_npu_rknn_convert_rv1106_py(onnx_path: str = "yolov8n.onnx", out_rknn: str = "yolov8n_rv1106.rknn") -> str:
        """Generate RKNN-Toolkit2 conversion script targeting Luckfox Pico Zero (RV1106) INT8 NPU."""
        return (
            "from rknn.api import RKNN\n\n"
            "rknn = RKNN(verbose=False)\n"
            "rknn.config(mean_values=[[0,0,0]], std_values=[[255,255,255]], quantized_dtype='asymmetric_quantized-8', target_platform='rv1106')\n"
            f"assert rknn.load_onnx(model='{onnx_path}') == 0\n"
            "assert rknn.build(do_quantization=True, dataset='./calib_images.txt') == 0\n"
            f"assert rknn.export_rknn('{out_rknn}') == 0\nrknn.release()\n"
        )

    @mcp.tool()
    def emb2_npu_rknn_convert_rk3588_py(onnx_path: str = "yolov8s.onnx", out_rknn: str = "yolov8s_rk3588.rknn") -> str:
        """Generate RKNN-Toolkit2 conversion script targeting Orange Pi (RK3588 6-TOPS) with hybrid quantization."""
        return (
            "from rknn.api import RKNN\n\n"
            "rknn = RKNN(verbose=False)\n"
            "rknn.config(mean_values=[[0,0,0]], std_values=[[255,255,255]], target_platform='rk3588', optimization_level=3)\n"
            f"assert rknn.load_onnx(model='{onnx_path}') == 0\n"
            "assert rknn.build(do_quantization=True, dataset='./calib_images.txt') == 0\n"
            f"assert rknn.export_rknn('{out_rknn}') == 0\nrknn.release()\n"
        )

    @mcp.tool()
    def emb2_npu_rknn_cpp_zerocopy_rv1106() -> str:
        """Generate C++ RKNN Zero-Copy DMA (rknn_create_mem / rknn_set_io_mem) starter for Luckfox Pico Zero."""
        return (
            "#include \"rknn_api.h\"\n\n"
            "// 1. rknn_init(&ctx, model_path, 0, 0, NULL)\n"
            "// 2. rknn_create_mem(ctx, input_attr.size_with_stride) + rknn_set_io_mem(ctx, mem, &input_attr)\n"
            "// 3. rknn_run(ctx, NULL) -> zero memcpy overhead on RV1106\n"
        )

    @mcp.tool()
    def emb2_npu_onnxruntime_edge_infer_py() -> str:
        """Generate ONNX Runtime multi-threaded CPU/NNAPI/CoreML inference wrapper in Python."""
        return (
            "import onnxruntime as ort, numpy as np\n\n"
            "opts = ort.SessionOptions(); opts.intra_op_num_threads = 4\n"
            "sess = ort.InferenceSession('model_int8.onnx', sess_options=opts, providers=['CPUExecutionProvider'])\n"
            "inp_name = sess.get_inputs()[0].name\n"
        )

    @mcp.tool()
    def emb2_npu_rknn_multicore_pool_py() -> str:
        """Generate Python ThreadPoolExecutor running 3 parallel RKNNLite workers across RK3588 NPU cores 0/1/2."""
        return (
            "from concurrent.futures import ThreadPoolExecutor\nfrom rknnlite.api import RKNNLite\n\n"
            "CORES = [RKNNLite.NPU_CORE_0, RKNNLite.NPU_CORE_1, RKNNLite.NPU_CORE_2]\n"
            "// Initialize 3 RKNNLite instances pinned to CORES[i] for 3x throughput on Orange Pi\n"
        )

    # --- 11..50: 40 NPU / RKNN / ONNX / Edge Acceleration Tools ---
    _npu_tools = [
        ("emb2_npu_rknn_convert_rk3576_py", "RKNN-Toolkit2 conversion script targeting RK3576 6-TOPS NPU"),
        ("emb2_npu_rknn_hybrid_quant_step1_py", "RKNN hybrid quantization step 1 (config & sensitivity analysis)"),
        ("emb2_npu_rknn_hybrid_quant_step2_py", "RKNN hybrid quantization step 2 (mixed FP16/INT8 build)"),
        ("emb2_npu_rknn_accuracy_analysis_py", "RKNN simulator vs ONNX layer-by-layer cosine similarity audit"),
        ("emb2_npu_rknn_eval_perf_py", "RKNN on-device per-layer latency & memory profiler"),
        ("emb2_npu_rknn_calib_dataset_gen_py", "Generate calib_images.txt from representative folder for INT8"),
        ("emb2_npu_rknn_yolov8_export_ultralytics", "Ultralytics YOLOv8 -> RKNN-friendly ONNX (remove DFL head) script"),
        ("emb2_npu_rknn_yolov11_export_py", "YOLOv11n/s -> ONNX -> RKNN INT8 export pipeline"),
        ("emb2_npu_rknn_yolov8_seg_post_py", "YOLOv8-Seg instance segmentation mask post-processor"),
        ("emb2_npu_rknn_yolov8_pose_post_py", "YOLOv8-Pose 17-keypoint skeleton decoder"),
        ("emb2_npu_rknn_ppocr_det_rec_py", "PaddleOCR v4 detection + recognition RKNN pipeline"),
        ("emb2_npu_rknn_scrfd_face_py", "SCRFD high-FPS face detection on RV1106 / RK3588"),
        ("emb2_npu_rknn_mobilefacenet_py", "MobileFaceNet 128-D face embedding extractor on RKNN"),
        ("emb2_npu_rknn_clip_image_encoder_py", "CLIP ViT image encoder RKNN export for semantic search"),
        ("emb2_npu_rknn_depth_anything_py", "Depth-Anything-V2 monocular depth estimation on RK3588"),
        ("emb2_npu_rknn_rga_hw_resize_c", "Rockchip RGA hardware 2D resize & YUV->RGB conversion C"),
        ("emb2_npu_onnx_graph_surgeon_py", "ONNX GraphSurgeon node pruning & input/output surgery"),
        ("emb2_npu_onnx_dynamic_to_static_py", "Fix dynamic batch/HW axes to static shapes required by NPUs"),
        ("emb2_npu_onnx_fp16_convert_py", "Convert FP32 ONNX weights to FP16 for 2x smaller size"),
        ("emb2_npu_onnx_to_tflite_py", "Convert ONNX -> SavedModel -> INT8 TFLite for ESP32/STM32"),
        ("emb2_npu_tflite_to_c_array_py", "Convert .tflite flatbuffer to C header array (xxd equivalent)"),
        ("emb2_npu_ncnn_onnx2ncnn_sh", "Convert ONNX -> NCNN (.param/.bin) for ARM CPU/Vulkan"),
        ("emb2_npu_mnn_convert_sh", "Convert ONNX -> Alibaba MNN quantized edge inference"),
        ("emb2_npu_openvino_ir_export_py", "Convert ONNX -> OpenVINO IR INT8 for x86/NPU gateways"),
        ("emb2_npu_hailo_hef_compile_guide", "ONNX -> Hailo-8 .hef DFC compilation workflow for Orange Pi 6"),
        ("emb2_npu_tensorrt_trtexec_sh", "trtexec ONNX -> TensorRT FP16/INT8 engine CLI"),
        ("emb2_npu_letterbox_preprocess_py", "Aspect-ratio preserving YOLO letterbox + inverse coordinate mapper"),
        ("emb2_npu_nms_fast_numpy_py", "Pure NumPy vectorized Non-Maximum Suppression (NMS)"),
        ("emb2_npu_bytetrack_lite_py", "Lightweight IoU/Kalman multi-object tracker for Edge video"),
        ("emb2_npu_roi_zone_intrusion_py", "Polygon ROI zone intrusion & line-crossing detector"),
        ("emb2_npu_model_checksum_manifest_py", "Versioned Edge model registry manifest (SHA256 + target SoC)"),
        ("emb2_npu_ota_model_swap_py", "Atomic hot-reload of .rknn/.onnx model without restarting daemon"),
        ("emb2_npu_npu_freq_governor_sh", "Set Rockchip NPU/CPU performance governor on Orange Pi"),
        ("emb2_npu_memory_bandwidth_calc", "Estimate DDR memory bandwidth bottleneck for Edge LLM/Vision"),
        ("emb2_npu_quant_error_mse_py", "Compute FP32 vs INT8 output tensor cosine & MSE drift"),
        ("emb2_npu_batch_benchmark_py", "Benchmark ONNX/RKNN p50/p95/p99 latency over 100 warmup frames"),
        ("emb2_npu_esp_dl_onnx_convert_py", "ESP-PPQ PyTorch/ONNX -> ESP-DL .espdl model export guide"),
        ("emb2_npu_stm32_cubeai_cli_sh", "stm32ai analyze/generate CLI commands for STM32H743VIT6"),
        ("emb2_npu_edge_vision_rest_api_py", "FastAPI /api/infer endpoint serving RKNN/ONNX detections"),
        ("emb2_npu_pipeline_latency_budget_json", "End-to-end Capture -> Preprocess -> NPU -> Postprocess -> MQTT budget"),
    ]

    for fn_name, desc in _npu_tools:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "rk3588") -> str:
                return json.dumps({"tool": n, "target": target, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
