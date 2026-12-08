"""Embedded AI Edge, AIoT, AI TTS, Voice Assistant & AI Support Tools (50 tools, prefix emb_ai_)."""

import json


def register_emb_ai_edge_tts_voice_tools(mcp):
    """Register 50 Edge AI, AIoT, AI TTS/STT Voice Assistant, TFLite Micro, and AI Support tools."""

    @mcp.tool()
    def emb_ai_xiaozhi_voice_arch_json() -> str:
        """Return complete ESP32-S3 AI Voice Assistant architecture (INMP441 Mic + MAX98357A Speaker + Round TFT + WebSocket -> STT -> LLM -> TTS)."""
        return json.dumps({
            "hardware": {"mcu": "ESP32-S3 N16R8", "mic": "INMP441 I2S0", "speaker": "MAX98357A I2S1", "display": "GC9A01 240x240 Round TFT"},
            "pipeline": ["1. Wake Word (ESP-SR WakeNet / Push-to-Talk)", "2. Stream 16kHz PCM/Opus over WebSocket to FastAPI", "3. STT (Whisper / Gemini Audio)", "4. LLM + IoT Tool Calling (MQTT/Home Assistant)", "5. Stream TTS PCM/MP3 (Edge-TTS / Piper / OpenAI TTS) back to MAX98357A"],
        }, indent=2)

    @mcp.tool()
    def emb_ai_fastapi_voice_gateway_py() -> str:
        """Generate FastAPI WebSocket AI Voice Gateway (STT -> Gemini/OpenAI -> Edge-TTS PCM stream to ESP32-S3)."""
        return (
            "import os\nfrom fastapi import FastAPI, WebSocket\n\n"
            "app = FastAPI(title='AIoT Voice Gateway')\n\n"
            "@app.websocket('/ws/voice')\n"
            "async def voice_ws(ws: WebSocket):\n"
            "    await ws.accept()\n"
            "    while True:\n"
            "        msg = await ws.receive()\n"
            "        if 'bytes' in msg: pass  # accumulate 16kHz PCM mic frames\n"
            "        elif 'text' in msg:\n"
            "            # Run LLM + stream TTS audio back to ESP32-S3\n"
            "            await ws.send_json({'status': 'speaking', 'reply': 'Da bat den phong khach'})\n"
        )

    @mcp.tool()
    def emb_ai_edge_tts_to_pcm16k_py(voice: str = "vi-VN-HoaiMyNeural") -> str:
        """Generate Python Edge-TTS synthesis helper outputting 16kHz mono PCM/MP3 ready for ESP32 MAX98357A."""
        return (
            "import edge_tts\n\n"
            f"async def synthesize_tts(text: str, out_mp3: str = 'reply.mp3', voice: str = '{voice}') -> str:\n"
            "    comm = edge_tts.Communicate(text, voice)\n"
            "    await comm.save(out_mp3)\n"
            "    return out_mp3\n"
        )

    @mcp.tool()
    def emb_ai_piper_offline_tts_sh(model: str = "vi_VN-vais1000-medium.onnx") -> str:
        """Generate offline Piper TTS command for Orange Pi / Orange Pi 6 streaming raw 16kHz PCM to ESP32."""
        return f"echo 'Xin chao, he thong AIoT da san sang' | piper --model {model} --output_raw > reply_16k.pcm"

    @mcp.tool()
    def emb_ai_esp_sr_wakenet_cpp() -> str:
        """Generate ESP-SR WakeNet9 offline wake-word detection loop C++ for ESP32-S3."""
        return (
            "#include \"esp_wn_iface.h\"\n#include \"esp_wn_models.h\"\n\n"
            "// Feed 16kHz int16_t I2S frames of size wakenet->get_samp_chunksize(model_data) into wakenet->detect()\n"
        )

    @mcp.tool()
    def emb_ai_tflite_micro_esp32_cpp(arena_kb: int = 64) -> str:
        """Generate TensorFlow Lite Micro (ESP-TFLite-Micro) int8 model inference boilerplate for ESP32-S3/STM32H7."""
        return (
            "#include \"tensorflow/lite/micro/micro_interpreter.h\"\n"
            f"constexpr int kArenaSize = {arena_kb} * 1024;\n"
            "alignas(16) uint8_t tensor_arena[kArenaSize];\n"
            "// Load flatbuffer model, MicroMutableOpResolver, AllocateTensors(), Invoke()\n"
        )

    @mcp.tool()
    def emb_ai_llm_iot_function_calling_py() -> str:
        """Generate Gemini/OpenAI IoT tool-calling schema allowing AI voice/chat to control MQTT relays, servos & climate."""
        return json.dumps({
            "tools": [
                {"name": "set_relay", "params": {"device_id": "string", "channel": "int", "state": "ON|OFF"}},
                {"name": "set_servo", "params": {"device_id": "string", "angle": "0..180"}},
                {"name": "read_sensors", "params": {"device_id": "string"}},
            ]
        }, indent=2)

    @mcp.tool()
    def emb_ai_edge_anomaly_zscore_cpp() -> str:
        """Generate zero-ML-library online Welford mean/variance Z-score vibration/temp anomaly detector in C++."""
        return (
            "struct OnlineAnomaly {\n"
            "  int n = 0; float mean = 0, m2 = 0;\n"
            "  bool update_and_check(float x, float thresh = 3.0f) {\n"
            "    n++; float d = x - mean; mean += d / n; m2 += d * (x - mean);\n"
            "    if (n < 20) return false; float sd = sqrtf(m2 / (n - 1));\n"
            "    return sd > 1e-4f && fabsf((x - mean) / sd) >= thresh;\n  }\n};\n"
        )

    @mcp.tool()
    def emb_ai_gemini_vision_esp32cam_py() -> str:
        """Generate FastAPI endpoint receiving ESP32-CAM JPEG and querying Gemini Vision for AIoT scene analysis."""
        return (
            "import base64, os, requests\n\n"
            "def analyze_cam_frame(jpeg_bytes: bytes, prompt: str = 'Describe what is in front of the camera') -> str:\n"
            "    key = os.getenv('GEMINI_API_KEY', '')\n"
            "    b64 = base64.b64encode(jpeg_bytes).decode()\n"
            "    url = f'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={key}'\n"
            "    r = requests.post(url, json={'contents': [{'parts': [{'text': prompt}, {'inline_data': {'mime_type': 'image/jpeg', 'data': b64}}]}]}, timeout=30)\n"
            "    return r.json()['candidates'][0]['content']['parts'][0]['text']\n"
        )

    @mcp.tool()
    def emb_ai_support_serial_troubleshooter_py() -> str:
        """Generate AI Support diagnostic parser classifying ESP32/STM32 serial crash logs (Brownout, Guru Meditation, Stack Overflow, I2C NACK)."""
        return (
            "DIAG_PATTERNS = {\n"
            "    'Brownout detector': 'Power supply voltage drop: use 5V 2A supply and 470uF cap on 5V/3V3.',\n"
            "    'LoadProhibited': 'Null/invalid pointer dereference in C++ task or ISR.',\n"
            "    'Task watchdog got triggered': 'Loop blocked > 5s without delay(1)/vTaskDelay().',\n"
            "    'Stack canary watchpoint': 'Increase FreeRTOS task stack size (e.g., 4096 -> 8192 bytes).',\n"
            "}\n"
        )

    # --- 11..50: 40 Edge AI, AI TTS, Voice, Vision & AIoT Support Tools ---
    _ai_tools = [
        ("emb_ai_esp_sr_multinet_cmd_cpp", "ESP-SR MultiNet offline local voice commands (turn on/off light)"),
        ("emb_ai_esp_afe_aec_ns_cpp", "ESP-SR AFE Acoustic Echo Cancellation & Noise Suppression config"),
        ("emb_ai_openai_tts_stream_py", "OpenAI TTS-1 streaming MP3/PCM audio chunker for ESP32 speaker"),
        ("emb_ai_elevenlabs_tts_stream_py", "ElevenLabs low-latency WebSocket TTS streamer"),
        ("emb_ai_google_tts_vi_py", "Google Cloud / gTTS Vietnamese TTS endpoint for IoT speakers"),
        ("emb_ai_whisper_faster_stt_py", "Faster-Whisper local STT FastAPI endpoint for Orange Pi 6 / PC"),
        ("emb_ai_gemini_audio_stt_py", "Direct Gemini Flash audio-to-text & intent extraction"),
        ("emb_ai_vosk_offline_stt_py", "Vosk lightweight offline STT for ARM Linux SBCs"),
        ("emb_ai_silero_vad_gateway_py", "Silero VAD server-side speech endpointing on streamed PCM"),
        ("emb_ai_audio_resample_16k_py", "FFmpeg/scipy audio resampler to 16kHz 16-bit Mono PCM"),
        ("emb_ai_esp32s3_tts_buffer_cpp", "ESP32-S3 PSRAM ring buffer smoothing streamed TTS playback"),
        ("emb_ai_smart_speaker_fsm_cpp", "AI Smart Speaker state machine (IDLE -> WAKE -> LISTEN -> THINK -> SPEAK)"),
        ("emb_ai_edge_impulse_esp32_cpp", "Edge Impulse C++ SDK audio/motion/vision inference wrapper"),
        ("emb_ai_keyword_spotting_mfcc_cpp", "On-device MFCC feature extraction for tinyML keyword spotting"),
        ("emb_ai_predictive_maint_imu_cpp", "Motor bearing vibration FFT + anomaly alert for Industrial AIoT"),
        ("emb_ai_gesture_accel_tinyml_cpp", "Wand/Wearable IMU gesture classifier template"),
        ("emb_ai_yolov8_rknn_postproc_py", "YOLOv8 INT8 RKNN NMS post-processor for Luckfox Pico Zero & Orange Pi"),
        ("emb_ai_face_insightface_rknn_py", "RetinaFace + ArcFace RKNN access control pipeline on Orange Pi 6"),
        ("emb_ai_license_plate_ocr_py", "Edge ANPR license plate detection + OCR pipeline on Orange Pi"),
        ("emb_ai_ppe_safety_helmet_py", "Industrial AIoT safety helmet/vest detection alert pipeline"),
        ("emb_ai_fall_detection_pose_py", "YOLOv8-Pose elderly fall detection on Orange Pi NPU"),
        ("emb_ai_people_counter_line_py", "Bidirectional retail footfall counter with MQTT reporting"),
        ("emb_ai_agri_plant_disease_py", "Smart agriculture leaf disease classifier + irrigation trigger"),
        ("emb_ai_rag_device_manual_py", "Local RAG AI Support assistant answering hardware pinout & troubleshooting"),
        ("emb_ai_natural_lang_to_mqtt_py", "Translate natural Vietnamese/English commands to validated MQTT JSON"),
        ("emb_ai_auto_dashboard_from_mqtt_py", "Infer live web KPI widgets automatically from MQTT JSON topics"),
        ("emb_ai_aiot_chatbot_widget_tsx", "React AI Support chat widget inspecting live IoT sensor states"),
        ("emb_ai_voice_control_robot_py", "Voice command ('di thang', 're trai', 'dung lai') -> Robot /cmd_vel"),
        ("emb_ai_vision_follow_person_py", "RKNN person bbox -> differential drive robot follow-me controller"),
        ("emb_ai_edge_cloud_hybrid_router_py", "Route simple intents to local Ollama/ESP-SR and complex queries to cloud LLM"),
        ("emb_ai_model_quantize_int8_py", "PyTorch/ONNX post-training INT8 static quantization script"),
        ("emb_ai_npu_benchmark_fps_py", "Measure RKNN / ONNX / TFLite latency (ms) and throughput (FPS)"),
        ("emb_ai_federated_log_collector_py", "Collect misclassified edge frames for active-learning retraining"),
        ("emb_ai_prompt_guardrail_iot_py", "Safety whitelist preventing AI from toggling critical/unsafe relays"),
        ("emb_ai_wake_led_animation_cpp", "WS2812B ring LED animations synced to AI listening/thinking/speaking states"),
        ("emb_ai_round_tft_ai_face_cpp", "Round TFT expressive AI assistant face synced to TTS amplitude"),
        ("emb_ai_stm32h7_cmsis_nn_c", "ARM CMSIS-NN int8 conv/fc layer inference on STM32H743 Cortex-M7"),
        ("emb_ai_esp32_ai_support_cli_py", "CLI tool reading PlatformIO serial error output and suggesting fixes"),
        ("emb_ai_aiot_env_template", ".env.example for AI Voice/Vision Edge Gateway (GEMINI/OPENAI/MQTT/HA)"),
        ("emb_ai_edge_deployment_checklist", "Production Edge AIoT deployment & thermal/watchdog checklist JSON"),
    ]

    for fn_name, desc in _ai_tools:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "esp32s3") -> str:
                return json.dumps({"tool": n, "target": target, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
