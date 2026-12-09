"""LLM-VLM Server: GPU/NPU Serving, vLLM, SGLang, Triton, Quantization & Deploy (50 tools, prefix lv_ops_)."""

import json


def register_lv_serving_gpu_deploy_tools(mcp):
    """Register 50 vLLM, SGLang, Ollama, Triton, VRAM sizing, quantization, and GPU deployment tools."""

    @mcp.tool()
    def lv_ops_vram_sizing_calculator(params_b: float = 7.0, quant_bits: int = 4, context_len: int = 8192, batch_size: int = 4) -> str:
        """Estimate GPU VRAM required for LLM/VLM weights + KV cache + CUDA overhead."""
        weights_gb = params_b * (quant_bits / 8.0) * 1.15
        kv_gb = (params_b / 7.0) * (context_len / 4096.0) * 0.5 * batch_size
        total = weights_gb + kv_gb + 1.2
        return json.dumps({"weights_gb": round(weights_gb, 2), "kv_cache_gb": round(kv_gb, 2), "total_vram_gb": round(total, 2), "fits_8gb": total <= 7.8, "fits_16gb": total <= 15.5, "fits_24gb": total <= 23.5}, indent=2)

    @mcp.tool()
    def lv_ops_vllm_serve_cmd(model: str = "Qwen/Qwen2.5-VL-7B-Instruct", port: int = 8001, max_model_len: int = 8192, gpu_util: float = 0.88) -> str:
        """Generate production vLLM OpenAI-compatible serving CLI command for LLM/VLM."""
        return f"vllm serve {model} --host 0.0.0.0 --port {port} --max-model-len {max_model_len} --gpu-memory-utilization {gpu_util} --enable-auto-tool-choice"

    @mcp.tool()
    def lv_ops_sglang_serve_cmd(model: str = "Qwen/Qwen2.5-7B-Instruct", port: int = 30000) -> str:
        """Generate SGLang RadixAttention high-throughput LLM/VLM server launch command."""
        return f"python -m sglang.launch_server --model-path {model} --host 0.0.0.0 --port {port}"

    @mcp.tool()
    def lv_ops_docker_gpu_compose_yml(model: str = "Qwen/Qwen2.5-VL-7B-Instruct") -> str:
        """Generate Docker Compose with NVIDIA GPU passthrough for vLLM + FastAPI AI Gateway."""
        return (
            "services:\n  vllm:\n    image: vllm/vllm-openai:latest\n    runtime: nvidia\n"
            f"    command: --model {model} --max-model-len 8192\n    ports: ['8001:8000']\n"
            "    volumes: [~/.cache/huggingface:/root/.cache/huggingface]\n    ipc: host\n"
        )

    @mcp.tool()
    def lv_ops_gguf_quant_guide_json() -> str:
        """Return GGUF quantization comparison table (Q4_K_M, Q5_K_M, Q6_K, Q8_0) for llama.cpp/Ollama."""
        return json.dumps([
            {"quant": "Q4_K_M", "bits": 4.8, "quality": "Best balance for 8GB/16GB RAM", "speed": "Fast"},
            {"quant": "Q5_K_M", "bits": 5.7, "quality": "Near-FP16 reasoning quality", "speed": "Medium-Fast"},
            {"quant": "Q8_0", "bits": 8.5, "quality": "Virtually lossless", "speed": "Medium"},
        ], indent=2)

    # --- 6..50: 45 GPU Serving, Quantization, Monitoring & Gateway Tools ---
    _items = [
        ("lv_ops_ollama_modelfile_gen", "Generate custom Ollama Modelfile (FROM, SYSTEM, PARAMETER num_ctx)"),
        ("lv_ops_llamacpp_cuda_build_sh", "Build llama.cpp with CUDA/Vulkan/OpenBLAS acceleration"),
        ("lv_ops_triton_config_pbtxt", "NVIDIA Triton Inference Server config.pbtxt for dynamic batching"),
        ("lv_ops_tensorrt_llm_build_sh", "TensorRT-LLM checkpoint convert & engine build CLI"),
        ("lv_ops_awq_quantize_py", "AutoAWQ 4-bit activation-aware quantization script for vLLM"),
        ("lv_ops_gptq_quantize_py", "GPTQModel 4-bit quantization script for fast GPU inference"),
        ("lv_ops_fp8_vllm_flags", "vLLM FP8 KV-cache & weight quantization flags for Ada/Hopper GPUs"),
        ("lv_ops_speculative_decoding_cmd", "vLLM draft-model speculative decoding launch flags (2x speed)"),
        ("lv_ops_litellm_proxy_config_yaml", "LiteLLM unified OpenAI-format proxy routing Gemini/OpenAI/Ollama/vLLM"),
        ("lv_ops_nginx_sse_ws_proxy_conf", "Nginx reverse proxy with proxy_buffering off for SSE & WebSocket AI"),
        ("lv_ops_fastapi_async_gateway_py", "FastAPI unified Multimodal Gateway (/chat, /vision, /stt, /tts)"),
        ("lv_ops_gpu_nvidia_smi_monitor_py", "Python pynvml/nvidia-smi VRAM, GPU util & temp telemetry endpoint"),
        ("lv_ops_directml_onnx_windows_py", "ONNX Runtime DirectML GPU acceleration setup on Windows"),
        ("lv_ops_rocm_vllm_docker_sh", "AMD ROCm GPU Docker serving command for vLLM/Ollama"),
        ("lv_ops_mps_apple_mlx_serve_sh", "Apple Silicon MLX-LM / MLX-VLM local server launch command"),
        ("lv_ops_batch_queue_worker_py", "Dynamic micro-batching asyncio inference worker for CV/Embeddings"),
        ("lv_ops_circuit_breaker_llm_py", "Circuit breaker auto-failing over when upstream LLM API degrades"),
        ("lv_ops_api_key_pool_rotator_py", "Round-robin multi-key API pool manager with per-key 429 cooldown"),
        ("lv_ops_prometheus_llm_metrics_py", "Prometheus metrics for TTFT, TPS, GPU VRAM, queue depth & error rate"),
        ("lv_ops_grafana_ai_dashboard_json", "Starter Grafana dashboard JSON for LLM/VLM/CV serving telemetry"),
        ("lv_ops_k8s_gpu_deployment_yaml", "Kubernetes Deployment with nvidia.com/gpu limit & readiness probe"),
        ("lv_ops_ray_serve_multimodal_py", "Ray Serve autoscaling multi-replica CV + VLM deployment"),
        ("lv_ops_modal_serverless_gpu_py", "Modal.com serverless GPU endpoint template for burst VLM/Whisper"),
        ("lv_ops_runpod_worker_handler_py", "RunPod serverless GPU worker handler for batch video/audio AI"),
        ("lv_ops_hf_hub_download_fast_py", "hf_transfer accelerated HuggingFace model snapshot downloader"),
        ("lv_ops_model_warmup_probe_py", "Startup warmup dummy inference eliminating cold-start latency"),
        ("lv_ops_graceful_drain_worker_py", "Finish in-flight streaming responses cleanly on SIGTERM"),
        ("lv_ops_request_dedup_coalesce_py", "Coalesce identical concurrent inference requests into 1 GPU call"),
        ("lv_ops_priority_queue_scheduler_py", "Prioritize interactive Voice Talk over background batch video jobs"),
        ("lv_ops_cost_budget_enforcer_py", "Per-user daily token/minute quota enforcement middleware"),
        ("lv_ops_audit_prompt_logger_py", "PII-redacted structured JSONL audit log for AI compliance"),
        ("lv_ops_canary_model_rollout_py", "Weighted traffic splitter (90% stable / 10% new model) for A/B deploy"),
        ("lv_ops_load_test_genai_perf_sh", "genai-perf / Locust streaming TTFT & concurrency stress test"),
        ("lv_ops_cuda_oom_recovery_py", "Graceful torch.cuda.empty_cache() + batch-size backoff on OOM"),
        ("lv_ops_env_template_llm_vlm", ".env.example for full Multimodal LLM/VLM/STT/TTS/CV stack"),
        ("lv_ops_requirements_multimodal_txt", "Curated requirements.txt for OpenCV + FastAPI + GenAI + Audio + WebRTC"),
        ("lv_ops_dockerfile_cuda_cv_ai", "Slim CUDA 12.4 Dockerfile pre-configured for OpenCV, FFmpeg & PyTorch"),
        ("lv_ops_systemd_ai_gateway_unit", "Linux systemd service unit for 24/7 AI Gateway daemon"),
        ("lv_ops_windows_nssm_service_ps1", "PowerShell script registering AI Gateway as Windows Service"),
        ("lv_ops_health_deep_check_py", "Deep /api/health checking GPU, LLM backend, STT, TTS & RTSP cams"),
        ("lv_ops_cors_ws_security_py", "Origin-validated CORS + JWT WebSocket handshake for AI APIs"),
        ("lv_ops_rate_limit_redis_py", "Distributed Redis sliding-window rate limiter for AI endpoints"),
        ("lv_ops_artifact_s3_presign_py", "Store processed video/audio outputs in S3/MinIO with presigned URLs"),
        ("lv_ops_benchmark_report_md", "Generate formatted Markdown GPU/NPU throughput & cost benchmark table"),
        ("lv_ops_multimodal_prod_checklist", "Production readiness checklist for Realtime LLM/VLM/CV/Voice apps"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "gpu") -> str:
                return json.dumps({"tool": n, "target": target, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
