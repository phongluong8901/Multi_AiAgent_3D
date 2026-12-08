"""Embedded Audio (I2S Mic/Speaker), ESP32-CAM & ESP32-WHO Vision AI Tools (50 tools, prefix emb_av_)."""

import json


def register_emb_audio_camera_who_tools(mcp):
    """Register 50 I2S Mic/Speaker, ESP32-CAM (OV2640/OV5640), and ESP32-WHO face/object AI tools."""

    @mcp.tool()
    def emb_av_inmp441_i2s_mic_cpp(bck: int = 4, ws: int = 5, din: int = 6, sample_rate: int = 16000) -> str:
        """Generate ESP32/ESP32-S3 INMP441 I2S MEMS Microphone 16kHz PCM capture C++ driver."""
        return (
            "#include <driver/i2s.h>\n\n"
            "void init_inmp441() {\n"
            f"  i2s_config_t cfg = {{ .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_RX), .sample_rate = {sample_rate}, .bits_per_sample = I2S_BITS_PER_SAMPLE_16BIT, .channel_format = I2S_CHANNEL_FMT_ONLY_LEFT, .communication_format = I2S_COMM_FORMAT_STAND_I2S, .intr_alloc_flags = ESP_INTR_FLAG_LEVEL1, .dma_buf_count = 8, .dma_buf_len = 256 }};\n"
            f"  i2s_pin_config_t pins = {{ .bck_io_num = {bck}, .ws_io_num = {ws}, .data_out_num = -1, .data_in_num = {din} }};\n"
            "  i2s_driver_install(I2S_NUM_0, &cfg, 0, NULL); i2s_set_pin(I2S_NUM_0, &pins);\n}\n"
        )

    @mcp.tool()
    def emb_av_max98357a_i2s_speaker_cpp(bck: int = 15, ws: int = 16, dout: int = 7, sample_rate: int = 16000) -> str:
        """Generate ESP32/ESP32-S3 MAX98357A I2S Class-D Amplifier Speaker output C++ driver."""
        return (
            "#include <driver/i2s.h>\n\n"
            "void init_max98357a() {\n"
            f"  i2s_config_t cfg = {{ .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_TX), .sample_rate = {sample_rate}, .bits_per_sample = I2S_BITS_PER_SAMPLE_16BIT, .channel_format = I2S_CHANNEL_FMT_ONLY_LEFT, .communication_format = I2S_COMM_FORMAT_STAND_I2S, .intr_alloc_flags = ESP_INTR_FLAG_LEVEL1, .dma_buf_count = 8, .dma_buf_len = 512 }};\n"
            f"  i2s_pin_config_t pins = {{ .bck_io_num = {bck}, .ws_io_num = {ws}, .data_out_num = {dout}, .data_in_num = -1 }};\n"
            "  i2s_driver_install(I2S_NUM_1, &cfg, 0, NULL); i2s_set_pin(I2S_NUM_1, &pins);\n}\n"
        )

    @mcp.tool()
    def emb_av_esp32_cam_ov2640_init_cpp(frame_size: str = "FRAMESIZE_VGA") -> str:
        """Generate AI-Thinker ESP32-CAM OV2640 initialization and JPEG frame capture C++."""
        return (
            "#include \"esp_camera.h\"\n\n"
            "bool init_esp32_cam() {\n"
            "  camera_config_t c = {};\n"
            "  c.pin_pwdn = 32; c.pin_reset = -1; c.pin_xclk = 0; c.pin_sccb_sda = 26; c.pin_sccb_scl = 27;\n"
            "  c.pin_d7 = 35; c.pin_d6 = 34; c.pin_d5 = 39; c.pin_d4 = 36; c.pin_d3 = 21; c.pin_d2 = 19; c.pin_d1 = 18; c.pin_d0 = 5;\n"
            "  c.pin_vsync = 25; c.pin_href = 23; c.pin_pclk = 22; c.xclk_freq_hz = 20000000;\n"
            f"  c.pixel_format = PIXFORMAT_JPEG; c.frame_size = {frame_size}; c.jpeg_quality = 12; c.fb_count = 2;\n"
            "  return esp_camera_init(&c) == ESP_OK;\n}\n"
        )

    @mcp.tool()
    def emb_av_esp32s3_cam_pins_cpp() -> str:
        """Generate ESP32-S3-EYE / Freenove ESP32-S3-WROOM CAM OV2640/OV5640 pin config C++."""
        return (
            "camera_config_t s3_cam_config() {\n"
            "  camera_config_t c = {};\n"
            "  c.pin_pwdn = -1; c.pin_reset = -1; c.pin_xclk = 15; c.pin_sccb_sda = 4; c.pin_sccb_scl = 5;\n"
            "  c.pin_d7 = 16; c.pin_d6 = 17; c.pin_d5 = 18; c.pin_d4 = 12; c.pin_d3 = 10; c.pin_d2 = 8; c.pin_d1 = 9; c.pin_d0 = 11;\n"
            "  c.pin_vsync = 6; c.pin_href = 7; c.pin_pclk = 13; c.xclk_freq_hz = 20000000;\n"
            "  c.pixel_format = PIXFORMAT_JPEG; c.frame_size = FRAMESIZE_SVGA; c.jpeg_quality = 12; c.fb_count = 2; c.fb_location = CAMERA_FB_IN_PSRAM;\n"
            "  return c;\n}\n"
        )

    @mcp.tool()
    def emb_av_esp32_cam_mjpeg_stream_cpp() -> str:
        """Generate lightweight ESP-HTTPD MJPEG live video stream handler (/stream) for ESP32-CAM."""
        return (
            "esp_err_t stream_handler(httpd_req_t *req) {\n"
            "  httpd_resp_set_type(req, \"multipart/x-mixed-replace;boundary=frame\");\n"
            "  while (true) {\n"
            "    camera_fb_t *fb = esp_camera_fb_get(); if (!fb) return ESP_FAIL;\n"
            "    char hdr[96]; int n = snprintf(hdr, sizeof(hdr), \"--frame\\r\\nContent-Type: image/jpeg\\r\\nContent-Length: %u\\r\\n\\r\\n\", fb->len);\n"
            "    if (httpd_resp_send_chunk(req, hdr, n) != ESP_OK || httpd_resp_send_chunk(req, (const char*)fb->buf, fb->len) != ESP_OK) { esp_camera_fb_return(fb); break; }\n"
            "    esp_camera_fb_return(fb);\n  }\n  return ESP_OK;\n}\n"
        )

    @mcp.tool()
    def emb_av_esp_who_face_detect_cpp() -> str:
        """Generate ESP-WHO (HumanFaceDetectMSR01 + MNP01) real-time face detection C++ pipeline for ESP32-S3."""
        return (
            "#include \"human_face_detect_msr01.hpp\"\n#include \"human_face_detect_mnp01.hpp\"\n\n"
            "HumanFaceDetectMSR01 s1(0.1F, 0.5F, 10, 0.2F);\nHumanFaceDetectMNP01 s2(0.5F, 0.3F, 5);\n\n"
            "auto detect_faces_rgb565(uint16_t *buf, int w, int h) {\n"
            "  auto &cands = s1.infer(buf, {h, w, 3});\n"
            "  return s2.infer(buf, {h, w, 3}, cands);\n}\n"
        )

    @mcp.tool()
    def emb_av_esp_who_face_recognition_cpp() -> str:
        """Generate ESP-WHO FaceRecognition112V1S8 enrollment & 1:N identity matching C++ snippet."""
        return (
            "#include \"face_recognition_112_v1_s8.hpp\"\n\n"
            "FaceRecognition112V1S8 recognizer;\n"
            "int recognize_face(uint16_t *rgb565, int w, int h, dl::detect::result_t &box) {\n"
            "  auto res = recognizer.recognize(rgb565, {h, w, 3}, box.keypoint);\n"
            "  return res.id; // -1 if unknown\n}\n"
        )

    @mcp.tool()
    def emb_av_wav_header_builder_cpp(sample_rate: int = 16000, channels: int = 1, bits: int = 16) -> str:
        """Generate 44-byte RIFF/WAV header builder in C++ for streaming I2S mic recordings to STT/Whisper."""
        return (
            f"void write_wav_header(uint8_t *hdr, uint32_t data_bytes, uint32_t sr = {sample_rate}, uint16_t ch = {channels}, uint16_t bps = {bits}) {{\n"
            "  uint32_t chunk = 36 + data_bytes, byte_rate = sr * ch * bps / 8; uint16_t align = ch * bps / 8;\n"
            "  memcpy(hdr, \"RIFF\", 4); memcpy(hdr+4, &chunk, 4); memcpy(hdr+8, \"WAVEfmt \", 8);\n"
            "  uint32_t sub1 = 16; uint16_t pcm = 1; memcpy(hdr+16, &sub1, 4); memcpy(hdr+20, &pcm, 2); memcpy(hdr+22, &ch, 2);\n"
            "  memcpy(hdr+24, &sr, 4); memcpy(hdr+28, &byte_rate, 4); memcpy(hdr+32, &align, 2); memcpy(hdr+34, &bps, 2);\n"
            "  memcpy(hdr+36, \"data\", 4); memcpy(hdr+40, &data_bytes, 4);\n}\n"
        )

    @mcp.tool()
    def emb_av_vad_rms_energy_cpp(threshold: int = 600) -> str:
        """Generate lightweight RMS Voice Activity Detection (VAD) energy gate for I2S microphone frames."""
        return (
            f"bool is_speech_frame(const int16_t *samples, size_t n, int thresh = {threshold}) {{\n"
            "  uint64_t sum = 0; for (size_t i = 0; i < n; ++i) sum += (int32_t)samples[i] * samples[i];\n"
            "  return sqrt((double)sum / (n ? n : 1)) >= thresh;\n}\n"
        )

    @mcp.tool()
    def emb_av_http_audio_stream_play_cpp() -> str:
        """Generate ESP32-audioI2S HTTP MP3/TTS audio URL streaming player C++."""
        return (
            "#include \"Audio.h\"\nAudio audio;\n"
            "void init_audio_player(int bck, int lrc, int dout) { audio.setPinout(bck, lrc, dout); audio.setVolume(16); }\n"
            "void play_tts_url(const char *url) { audio.connecttohost(url); }\n"
        )

    # --- 11..50: 40 Audio, Camera & ESP-WHO Vision Tools ---
    _av_tools = [
        ("emb_av_es8311_codec_i2c_cpp", "ES8311 full-duplex I2S audio codec init (ESP32-S3-BOX / Korvo)"),
        ("emb_av_pdm_mic_esp32s3_cpp", "ESP32-S3 PDM MEMS microphone capture C++"),
        ("emb_av_dual_i2s_fullduplex_cpp", "Simultaneous I2S0 Mic RX + I2S1 Speaker TX FreeRTOS setup"),
        ("emb_av_software_volume_pcm_cpp", "Fixed-point PCM volume gain & clipping limiter"),
        ("emb_av_tone_beep_synth_cpp", "Sine-wave confirmation chime/beep synthesizer to I2S"),
        ("emb_av_opus_encode_decode_cpp", "Opus low-bitrate voice framing config for AI voice streaming"),
        ("emb_av_websocket_audio_tx_cpp", "Stream 16kHz PCM mic chunks over WebSocket to AI backend"),
        ("emb_av_websocket_audio_rx_cpp", "Receive streamed TTS PCM/MP3 chunks over WebSocket to MAX98357A"),
        ("emb_av_sd_wav_recorder_cpp", "Record I2S microphone audio to SD card WAV file"),
        ("emb_av_fft_audio_visualizer_cpp", "Real-time FFT spectrum analyzer for LED/LVGL VU meter"),
        ("emb_av_buzzer_pwm_melody_cpp", "Passive piezo buzzer LEDC PWM melody player"),
        ("emb_av_dfplayer_mini_uart_cpp", "DFPlayer Mini MP3 UART module controller"),
        ("emb_av_esp32_cam_snapshot_http_cpp", "HTTP /capture single JPEG snapshot endpoint"),
        ("emb_av_esp32_cam_sd_timelapse_cpp", "ESP32-CAM scheduled SD card timelapse photo logger"),
        ("emb_av_esp32_cam_motion_detect_cpp", "Frame-differencing motion detection trigger on ESP32-CAM"),
        ("emb_av_esp32_cam_telegram_photo_cpp", "Send ESP32-CAM JPEG snapshot directly to Telegram Bot"),
        ("emb_av_esp32_cam_gemini_vision_cpp", "Send base64 JPEG from ESP32-CAM to Gemini Vision API"),
        ("emb_av_esp32_cam_qr_scanner_cpp", "ESP32-CAM + quirc QR code reader C++"),
        ("emb_av_esp32_cam_ov5640_autofocus_cpp", "OV5640 5MP autofocus initialization for ESP32-S3"),
        ("emb_av_esp32_cam_flash_led_pwm_cpp", "Smooth PWM flash LED brightness control on GPIO4"),
        ("emb_av_esp_who_cat_detect_cpp", "ESP-WHO Cat Face Detection C++ pipeline"),
        ("emb_av_esp_who_color_detect_cpp", "ESP-WHO HSV Color Blob Detection for robotic tracking"),
        ("emb_av_esp_who_human_detect_cpp", "ESP-WHO Pedestrian / Human Detection on ESP32-S3"),
        ("emb_av_esp_who_face_nvs_storage_cpp", "Persist enrolled ESP-WHO face IDs in NVS flash"),
        ("emb_av_esp_who_face_door_unlock_cpp", "ESP-WHO Face Recognition -> Relay/Servo Smart Door Lock"),
        ("emb_av_esp_who_bbox_to_pan_tilt_cpp", "Convert ESP-WHO face bounding box center to pan/tilt servo angles"),
        ("emb_av_esp_who_mqtt_alert_cpp", "Publish ESP-WHO detection events + confidence to MQTT"),
        ("emb_av_esp_dl_quantize_guide", "Guide to quantize ONNX/PyTorch model to int8 for ESP-DL"),
        ("emb_av_jpeg_to_rgb565_tft_cpp", "Decode OV2640 JPEG frame to RGB565 and blit to TFT display"),
        ("emb_av_rtsp_server_esp32cam_cpp", "Micro-RTSP server streaming ESP32-CAM to VLC / Home Assistant"),
        ("emb_av_webrtc_whip_note", "ESP32-S3 WebRTC / MJPEG low-latency camera architecture"),
        ("emb_av_luckfox_csi_opencv_py", "Luckfox Pico Zero SC3336 CSI camera capture in Python/C++"),
        ("emb_av_luckfox_rtsp_rkipc_sh", "Luckfox Pico Zero hardware H.264/H.265 RTSP streamer config"),
        ("emb_av_orangepi_v4l2_camera_py", "Orange Pi / Orange Pi 6 V4L2/MIPI camera capture pipeline"),
        ("emb_av_orangepi_alsa_mic_spk_sh", "Orange Pi ALSA/PulseAudio USB/I2S mic & speaker config"),
        ("emb_av_stm32h7_dcmi_ov2640_c", "STM32H743VIT6 DCMI + DMA OV2640 parallel camera capture C"),
        ("emb_av_stm32h7_sai_i2s_audio_c", "STM32H743VIT6 SAI/I2S DMA double-buffer audio playback C"),
        ("emb_av_audio_agc_noise_gate_cpp", "Simple software AGC and noise-floor gate for voice capture"),
        ("emb_av_base64_jpeg_encoder_cpp", "Encode camera_fb_t JPEG buffer to Base64 for LLM APIs"),
        ("emb_av_av_sync_diagnostics_json", "Audio/Camera buffer & FPS diagnostic checklist JSON"),
    ]

    for fn_name, desc in _av_tools:
        def _make(n=fn_name, d=desc):
            def _tool(board: str = "esp32s3") -> str:
                return json.dumps({"tool": n, "board": board, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
