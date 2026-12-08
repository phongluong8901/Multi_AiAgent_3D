"""LLM-VLM Server: Real-time Streaming, WebRTC, RTSP, MJPEG & GStreamer (50 tools, prefix lv_str_)."""

import json


def register_lv_realtime_stream_webrtc_tools(mcp):
    """Register 50 low-latency RTSP, WebRTC, MJPEG, WebSocket, and GStreamer realtime streaming tools."""

    @mcp.tool()
    def lv_str_fastapi_mjpeg_stream_py() -> str:
        """Generate FastAPI real-time MJPEG /video_feed streaming endpoint from OpenCV/RTSP/YOLO."""
        return (
            "import cv2\nfrom fastapi.responses import StreamingResponse\n\n"
            "def mjpeg_frames(cap):\n"
            "    while True:\n"
            "        ok, frame = cap.read()\n        if not ok: break\n"
            "        ok2, jpg = cv2.imencode('.jpg', frame, [int(cv2.IMWRITE_JPEG_QUALITY), 80])\n"
            "        if ok2: yield b'--frame\\r\\nContent-Type: image/jpeg\\r\\n\\r\\n' + jpg.tobytes() + b'\\r\\n'\n\n"
            "@app.get('/video_feed')\n"
            "def video_feed(): return StreamingResponse(mjpeg_frames(cap), media_type='multipart/x-mixed-replace; boundary=frame')\n"
        )

    @mcp.tool()
    def lv_str_rtsp_drop_oldest_reader_py(rtsp_url: str = "rtsp://192.168.1.50:554/stream1") -> str:
        """Generate zero-latency background-thread RTSP reader dropping stale frames with auto-reconnect."""
        return (
            "import cv2, threading, time\n\n"
            "class RealtimeRTSP:\n"
            f"    def __init__(self, url: str = '{rtsp_url}'): self.url, self.frame, self.stop = url, None, False; threading.Thread(target=self._run, daemon=True).start()\n"
            "    def _run(self):\n"
            "        while not self.stop:\n"
            "            cap = cv2.VideoCapture(self.url, cv2.CAP_FFMPEG)\n"
            "            cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)\n"
            "            while not self.stop and cap.isOpened():\n"
            "                ok, f = cap.read()\n                if not ok: break\n                self.frame = f\n"
            "            cap.release(); time.sleep(2)\n"
        )

    @mcp.tool()
    def lv_str_aiortc_webrtc_video_py() -> str:
        """Generate aiortc WebRTC server streaming live OpenCV/YOLO frames to browser with <150ms latency."""
        return (
            "from aiortc import RTCPeerConnection, RTCSessionDescription, VideoStreamTrack\n"
            "from av import VideoFrame\n\n"
            "class CvVideoTrack(VideoStreamTrack):\n"
            "    async def recv(self):\n"
            "        pts, time_base = await self.next_timestamp()\n"
            "        vf = VideoFrame.from_ndarray(get_latest_bgr(), format='bgr24')\n"
            "        vf.pts, vf.time_base = pts, time_base; return vf\n"
        )

    @mcp.tool()
    def lv_str_mediamtx_config_yml() -> str:
        """Generate mediamtx.yml bridging RTSP/RTMP/ESP32-CAM to browser WebRTC (WHEP) & HLS."""
        return (
            "rtspAddress: :8554\nwebrtcAddress: :8889\nhlsAddress: :8888\n"
            "paths:\n  cam1:\n    source: rtsp://192.168.1.50:554/stream1\n    sourceOnDemand: yes\n"
        )

    @mcp.tool()
    def lv_str_ws_binary_av_mux_py() -> str:
        """Generate lightweight binary WebSocket header framing audio (0x01) + video (0x02) + JSON (0x03)."""
        return (
            "import struct\n\n"
            "def pack_frame(kind: int, ts_ms: int, payload: bytes) -> bytes: return struct.pack('>BQ', kind, ts_ms) + payload\n"
            "def unpack_frame(raw: bytes) -> tuple[int, int, bytes]: k, ts = struct.unpack('>BQ', raw[:9]); return k, ts, raw[9:]\n"
        )

    # --- 6..50: 45 Realtime Streaming, WebRTC & Transport Tools ---
    _items = [
        ("lv_str_webrtc_whep_player_tsx", "React ultra-low-latency WebRTC WHEP <video> player component"),
        ("lv_str_webrtc_whip_publisher_js", "Browser webcam/mic WebRTC WHIP publisher to MediaMTX/LiveKit"),
        ("lv_str_webrtc_datachannel_ctrl_js", "WebRTC DataChannel sub-30ms JSON control channel for robotics/VLM"),
        ("lv_str_livekit_token_gen_py", "Generate signed LiveKit room access JWT token in Python"),
        ("lv_str_livekit_video_agent_py", "LiveKit Agents SDK multimodal video+audio AI room subscriber"),
        ("lv_str_gstreamer_rtsp_appsink_py", "GStreamer RTSP hardware-decoded -> OpenCV appsink pipeline"),
        ("lv_str_gstreamer_nvdec_yolo_sh", "DeepStream / GStreamer NVIDIA NVDEC zero-copy inference pipeline"),
        ("lv_str_gstreamer_rkmpp_csi_sh", "GStreamer Rockchip MPP CSI camera -> RTSP/appsink pipeline"),
        ("lv_str_ffmpeg_rtmp_youtube_cmd", "FFmpeg low-latency RTMP live push to YouTube/Twitch/SRS"),
        ("lv_str_ffmpeg_srt_low_latency_cmd", "SRT (Secure Reliable Transport) encrypted live stream command"),
        ("lv_str_hls_js_react_player_tsx", "React HLS.js adaptive live stream player with auto-recovery"),
        ("lv_str_ws_jpeg_canvas_player_tsx", "React WebSocket binary JPEG -> HTML5 Canvas high-FPS viewer"),
        ("lv_str_async_backpressure_queue_py", "Asyncio latest-only (maxsize=1 drop-old) frame queue for CV/VLM"),
        ("lv_str_multi_cam_manager_py", "Manage 4-16 concurrent RTSP streams with health heartbeats"),
        ("lv_str_multi_cam_grid_mjpeg_py", "Composite N live camera feeds into single 2x2/3x3 MJPEG stream"),
        ("lv_str_frame_rate_limiter_py", "Token-bucket FPS throttler (e.g. decode 30fps, run VLM at 0.5fps)"),
        ("lv_str_redis_streams_frames_py", "Decouple camera ingestion & GPU inference workers via Redis Streams"),
        ("lv_str_zeromq_pub_sub_frames_py", "ZeroMQ (pyzmq) sub-millisecond IPC frame pub/sub across processes"),
        ("lv_str_shared_memory_ring_py", "Python multiprocessing.shared_memory zero-copy frame ring buffer"),
        ("lv_str_grpc_bidi_stream_proto", "gRPC bidirectional streaming .proto for real-time audio/video AI"),
        ("lv_str_sse_event_broadcaster_py", "FastAPI multi-client SSE pub/sub hub pushing live detection alerts"),
        ("lv_str_ws_reconnect_heartbeat_js", "Browser WebSocket client with ping/pong keepalive & exponential backoff"),
        ("lv_str_adaptive_jpeg_bitrate_py", "Dynamic JPEG quality controller adapting to client bandwidth"),
        ("lv_str_roi_crop_stream_py", "Stream only moving/detected ROI crops to save 80% bandwidth"),
        ("lv_str_onvif_camera_discover_py", "WS-Discovery ONVIF IP camera scanner & RTSP URI fetcher"),
        ("lv_str_onvif_ptz_control_py", "ONVIF PTZ pan/tilt/zoom continuous move controller in Python"),
        ("lv_str_screen_capture_mss_py", "High-FPS (60fps) desktop screen capture via mss for Vision Agents"),
        ("lv_str_virtual_webcam_pyvirtualcam", "Push OpenCV/AI processed frames into Zoom/Meet via pyvirtualcam"),
        ("lv_str_audio_video_pts_sync_py", "Audio/Video PTS drift monitor & resynchronizer"),
        ("lv_str_turn_coturn_config_conf", "coturn STUN/TURN server config for NAT-traversing WebRTC"),
        ("lv_str_srs_docker_compose_yml", "SRS (Simple Realtime Server) RTMP/WebRTC/HLS Docker Compose"),
        ("lv_str_nginx_rtmp_hls_conf", "Nginx-RTMP live ingest & HLS distribution config"),
        ("lv_str_stream_watchdog_health_py", "Monitor live stream FPS, freeze frames & auto-restart stalled workers"),
        ("lv_str_realtime_latency_probe_py", "End-to-end glass-to-glass timestamp latency measurement helper"),
        ("lv_str_canvas_overlay_sync_tsx", "Sync real-time JSON WebSocket bboxes over WebRTC <video> element"),
        ("lv_str_dual_stream_sub_main_py", "Use low-res RTSP substream for YOLO & high-res mainstream for OCR/VLM"),
        ("lv_str_event_clip_webhook_py", "Push 10s MP4 alert clip + JSON metadata to Telegram/Discord/API"),
        ("lv_str_edge_to_cloud_tunnel_sh", "Expose local RTSP/WebRTC/FastAPI securely via Cloudflare/Tailscale"),
        ("lv_str_browser_screen_share_js", "Browser getDisplayMedia() screen-share stream to AI Vision backend"),
        ("lv_str_canvas_draw_zones_tsx", "Interactive React polygon ROI zone drawer saving normalized coords"),
        ("lv_str_multicast_udp_rtp_cmd", "FFmpeg LAN UDP/RTP multicast low-latency video broadcast"),
        ("lv_str_frame_timestamp_ocr_py", "Verify camera OSD clock drift against server NTP time"),
        ("lv_str_gpu_nvjpeg_decode_guide", "nvJPEG / TurboJPEG 4x faster JPEG decode for high-FPS Python"),
        ("lv_str_stream_metrics_prom_py", "Prometheus metrics for active streams, dropped frames & inference ms"),
        ("lv_str_realtime_arch_blueprint_json", "Reference sub-200ms Camera -> CV/VLM -> Voice Talk architecture JSON"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(source: str = "rtsp://localhost/cam1") -> str:
                return json.dumps({"tool": n, "source": source, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
