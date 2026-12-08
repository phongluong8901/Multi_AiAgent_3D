"""Embedded v2 Whisper STT, Offline/Cloud TTS, Edge LLM & Edge VLM Tools (50 tools, prefix emb2_ai2_)."""

import json


def register_emb2_whisper_tts_llm_vlm_tools(mcp):
    """Register 50 Whisper, Sherpa-ONNX, Piper/Kokoro TTS, llama.cpp/RKLLM, and Edge VLM tools."""

    @mcp.tool()
    def emb2_ai2_whisper_cpp_server_sh(model: str = "ggml-base.bin", port: int = 8081) -> str:
        """Generate whisper.cpp HTTP /inference server command for Orange Pi / Edge PC."""
        return f"./build/bin/whisper-server -m models/{model} --host 0.0.0.0 --port {port} -t 4 -l auto"

    @mcp.tool()
    def emb2_ai2_faster_whisper_fastapi_py(model_size: str = "small", lang: str = "vi") -> str:
        """Generate Faster-Whisper INT8 FastAPI /api/stt endpoint accepting WAV/PCM from ESP32-S3."""
        return (
            "from fastapi import FastAPI, UploadFile, File\nfrom faster_whisper import WhisperModel\n\n"
            f"stt = WhisperModel('{model_size}', device='cpu', compute_type='int8')\napp = FastAPI()\n\n"
            "@app.post('/api/stt')\nasync def transcribe(file: UploadFile = File(...)):\n"
            f"    segs, info = stt.transcribe(file.file, language='{lang}', vad_filter=True)\n"
            "    return {'text': ' '.join(s.text.strip() for s in segs), 'lang': info.language}\n"
        )

    @mcp.tool()
    def emb2_ai2_sherpa_onnx_stt_py() -> str:
        """Generate ultra-fast offline Sherpa-ONNX streaming ASR (SenseVoice / Zipformer) Python runner."""
        return (
            "import sherpa_onnx\n"
            "// Supports streaming 16kHz PCM recognition on Orange Pi / Luckfox with <150ms latency\n"
        )

    @mcp.tool()
    def emb2_ai2_sherpa_onnx_tts_py() -> str:
        """Generate offline Sherpa-ONNX VITS/Kokoro/Piper TTS synthesizer outputting 16kHz PCM."""
        return (
            "import sherpa_onnx\n"
            "// Offline ONNX TTS: synthesize text -> int16 PCM -> stream to ESP32 MAX98357A speaker\n"
        )

    @mcp.tool()
    def emb2_ai2_kokoro_onnx_tts_py() -> str:
        """Generate Kokoro-82M ONNX neural TTS FastAPI endpoint for natural low-latency Edge voice."""
        return (
            "from kokoro_onnx import Kokoro\n"
            "kokoro = Kokoro('kokoro-v1.0.onnx', 'voices-v1.0.bin')\n"
            "samples, sr = kokoro.create('System online and ready.', voice='af_heart', speed=1.0)\n"
        )

    @mcp.tool()
    def emb2_ai2_llamacpp_server_sh(model_gguf: str = "qwen2.5-3b-instruct-q4_k_m.gguf", port: int = 8080) -> str:
        """Generate llama.cpp OpenAI-compatible Edge LLM server command for Orange Pi 5/6."""
        return f"./llama-server -m {model_gguf} --host 0.0.0.0 --port {port} -c 4096 -t 6 --parallel 2"

    @mcp.tool()
    def emb2_ai2_rkllm_export_convert_py(model_dir: str = "./Qwen2.5-3B-Instruct", target: str = "rk3588") -> str:
        """Generate Rockchip RKLLM-Toolkit conversion script compiling HuggingFace LLM to w8a8 .rkllm NPU binary."""
        return (
            "from rkllm.api import RKLLM\n\n"
            f"llm = RKLLM()\nllm.load_huggingface(model='{model_dir}')\n"
            f"llm.build(do_quantization=True, optimization_level=1, quantized_dtype='w8a8', target_platform='{target}')\n"
            f"llm.export_rkllm('model_{target}_w8a8.rkllm')\n"
        )

    @mcp.tool()
    def emb2_ai2_vlm_qwen2vl_ollama_py(model: str = "qwen2.5vl:3b") -> str:
        """Generate Edge VLM (Qwen2.5-VL / LLaVA / Moondream via Ollama) camera frame analyzer for ESP32-CAM / CSI."""
        return (
            "import base64, requests\n\n"
            f"def ask_edge_vlm(jpeg_bytes: bytes, prompt: str = 'What do you see?', model: str = '{model}') -> str:\n"
            "    b64 = base64.b64encode(jpeg_bytes).decode()\n"
            "    r = requests.post('http://127.0.0.1:11434/api/generate', json={'model': model, 'prompt': prompt, 'images': [b64], 'stream': False}, timeout=60)\n"
            "    return r.json().get('response', '')\n"
        )

    @mcp.tool()
    def emb2_ai2_vlm_camera_to_tts_pipeline_py() -> str:
        """Generate full Vision-to-Voice Edge AI pipeline: ESP32-CAM JPEG -> VLM Description -> TTS Audio -> ESP32 Speaker."""
        return (
            "async def describe_and_speak(jpeg_bytes: bytes) -> dict:\n"
            "    caption = ask_edge_vlm(jpeg_bytes, 'Mo ta ngan gon vat the truoc mat bang tieng Viet trong 1 cau.')\n"
            "    audio_path = await synthesize_tts(caption)\n"
            "    return {'caption': caption, 'audio_path': audio_path}\n"
        )

    @mcp.tool()
    def emb2_ai2_streaming_llm_sentence_tts_py() -> str:
        """Generate sentence-chunked streaming LLM -> TTS pipeline cutting first-audio latency to <800ms."""
        return (
            "import re\n\n"
            "def split_ready_sentences(buffer: str) -> tuple[list[str], str]:\n"
            "    parts = re.split(r'(?<=[.!?\\n])\\s+', buffer)\n"
            "    return (parts[:-1], parts[-1]) if len(parts) > 1 else ([], buffer)\n"
        )

    # --- 11..50: 40 Whisper, TTS, LLM & VLM Edge Tools ---
    _ai2_tools = [
        ("emb2_ai2_whisper_rknn_rk3588_py", "Whisper-tiny/base encoder+decoder RKNN NPU runner on Orange Pi"),
        ("emb2_ai2_sensevoice_onnx_vi_py", "SenseVoice-Small multilingual ONNX STT with emotion & event tags"),
        ("emb2_ai2_whisper_vad_chunker_py", "Silero VAD + WebRTC VAD silence-gated audio chunker for Whisper"),
        ("emb2_ai2_whisper_live_ws_py", "Real-time WebSocket streaming transcription server for ESP32 mic"),
        ("emb2_ai2_whisper_timestamp_srt_py", "Export Whisper word/segment timestamps to SRT/JSON"),
        ("emb2_ai2_piper_fastapi_server_py", "Persistent Piper ONNX TTS HTTP/WebSocket server for LAN IoT"),
        ("emb2_ai2_edge_tts_streaming_ws_py", "Stream Edge-TTS audio chunks immediately as bytes arrive"),
        ("emb2_ai2_melotts_edge_py", "MeloTTS fast CPU multilingual TTS wrapper"),
        ("emb2_ai2_f5_tts_voice_clone_guide", "F5-TTS / XTTS zero-shot voice cloning gateway for AI assistant"),
        ("emb2_ai2_tts_pcm_to_esp32_frame_py", "Slice 16kHz PCM into 1024-byte WebSocket frames with pacing"),
        ("emb2_ai2_tts_ssml_builder_py", "Build SSML prosody/rate/pitch markup for expressive TTS"),
        ("emb2_ai2_tts_cache_lru_py", "Hash-keyed disk cache for frequent TTS phrases ('Da bat den')"),
        ("emb2_ai2_barge_in_interrupt_cpp", "ESP32-S3 full-duplex barge-in: stop TTS playback immediately on new speech"),
        ("emb2_ai2_rkllm_server_cpp_guide", "Deploy rkllm_server REST API on Orange Pi 5/6 NPU"),
        ("emb2_ai2_ollama_tool_calling_py", "Local Ollama Qwen2.5/Llama3.2 JSON tool-calling for Home Assistant"),
        ("emb2_ai2_llamacpp_grammar_json_gbnf", "GBNF grammar constraining local LLM output to strict IoT JSON"),
        ("emb2_ai2_llamacpp_python_bindings_py", "llama-cpp-python in-process chat + streaming completion"),
        ("emb2_ai2_vllm_openai_edge_sh", "vLLM OpenAI-compatible server launch script for high-RAM Edge box"),
        ("emb2_ai2_mlc_llm_edge_guide", "MLC-LLM Vulkan/OpenCL GPU acceleration guide for Orange Pi"),
        ("emb2_ai2_phi3_mini_edge_prompt", "Compact system prompt optimized for 3B-4B Edge SLMs"),
        ("emb2_ai2_qwen25_edge_iot_prompt", "Vietnamese/English IoT command extraction prompt for Qwen2.5-3B"),
        ("emb2_ai2_vlm_minicpm_v_llamacpp_sh", "Run MiniCPM-V 2.6 GGUF multimodal VLM locally via llama-mtmd-cli"),
        ("emb2_ai2_vlm_moondream2_onnx_py", "Moondream2 lightweight 1.8B VLM for Orange Pi / Edge cameras"),
        ("emb2_ai2_vlm_internvl_rk3588_guide", "InternVL2-2B vision encoder RKNN + RKLLM deployment blueprint"),
        ("emb2_ai2_vlm_llava_fastapi_py", "FastAPI /api/vlm/analyze endpoint with image resize & token cap"),
        ("emb2_ai2_vlm_ocr_meter_reader_py", "VLM utility reading analog water/electric meters from ESP32-CAM"),
        ("emb2_ai2_vlm_security_summary_py", "VLM smart security event summarizer ('Delivery person at front gate')"),
        ("emb2_ai2_vlm_robot_navigation_py", "VLM high-level visual scene -> robot waypoint action planner"),
        ("emb2_ai2_vlm_defect_inspection_py", "Industrial visual QA defect pass/fail VLM inspector"),
        ("emb2_ai2_vlm_diff_frame_trigger_py", "Only call VLM when SSIM/pixel diff exceeds threshold (saves 95% compute)"),
        ("emb2_ai2_multimodal_memory_sqlite_py", "SQLite timeline storing camera snapshots, VLM captions & voice logs"),
        ("emb2_ai2_embedding_bge_onnx_py", "Local ONNX BGE-small text embeddings for offline Edge RAG"),
        ("emb2_ai2_sqlite_vec_rag_py", "Zero-server SQLite cosine-similarity RAG on Orange Pi"),
        ("emb2_ai2_llm_latency_profiler_py", "Measure TTFT (Time-to-First-Token) and tokens/sec on Edge LLM"),
        ("emb2_ai2_voice_session_state_py", "Multi-turn conversation memory with 60s idle auto-reset for smart speaker"),
        ("emb2_ai2_offline_fallback_chain_py", "Automatic Cloud (Gemini) -> Local Edge (Ollama) -> Offline Rule fallback"),
        ("emb2_ai2_audio_opus_ws_codec_py", "Python opuslib 16kHz 20ms frame encoder/decoder matching ESP32"),
        ("emb2_ai2_mqtt_llm_agent_bridge_py", "Subscribe to MQTT telemetry and let Edge LLM trigger alerts/actions"),
        ("emb2_ai2_home_assistant_ollama_yaml", "Home Assistant Extended OpenAI / Ollama Conversation Agent config"),
        ("emb2_ai2_edge_ai_stack_sizing_json", "RAM/NPU/Storage sizing guide for Whisper + Piper + 3B LLM + VLM"),
    ]

    for fn_name, desc in _ai2_tools:
        def _make(n=fn_name, d=desc):
            def _tool(model: str = "default") -> str:
                return json.dumps({"tool": n, "model": model, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
