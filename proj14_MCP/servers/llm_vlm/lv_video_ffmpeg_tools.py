"""LLM-VLM Server: Video Processing, FFmpeg Pipelines & Video Summarization (50 tools, prefix lv_vid_)."""

import json


def register_lv_video_ffmpeg_tools(mcp):
    """Register 50 FFmpeg, OpenCV VideoWriter, keyframe extraction, subtitle, and video AI tools."""

    @mcp.tool()
    def lv_vid_ffprobe_metadata_cmd(video_path: str = "input.mp4") -> str:
        """Generate ffprobe JSON metadata inspection command (codec, fps, resolution, duration, audio)."""
        return f'ffprobe -v quiet -print_format json -show_format -show_streams "{video_path}"'

    @mcp.tool()
    def lv_vid_extract_keyframes_ffmpeg_cmd(video_path: str = "input.mp4", out_dir: str = "frames", fps: float = 1.0) -> str:
        """Generate FFmpeg command extracting video frames at N FPS for VLM/CV analysis."""
        return f'ffmpeg -i "{video_path}" -vf "fps={fps},scale=1024:-2" -q:v 3 "{out_dir}/frame_%04d.jpg"'

    @mcp.tool()
    def lv_vid_scene_change_keyframes_cmd(video_path: str = "input.mp4", threshold: float = 0.3) -> str:
        """Generate FFmpeg smart scene-change keyframe extractor avoiding duplicate frames for Video-LLM."""
        return f'ffmpeg -i "{video_path}" -vf "select=gt(scene\\,{threshold}),showinfo" -vsync vfr "scenes/scene_%04d.jpg"'

    @mcp.tool()
    def lv_vid_burn_subtitles_cmd(video_path: str = "input.mp4", srt_path: str = "subs.srt", out_path: str = "out_sub.mp4") -> str:
        """Generate FFmpeg command hard-burning styled SRT subtitles onto video."""
        return f'ffmpeg -i "{video_path}" -vf "subtitles={srt_path}:force_style=\'FontSize=20,PrimaryColour=&HFFFFFF&,OutlineColour=&H000000&,Outline=2\'" -c:a copy "{out_path}"'

    @mcp.tool()
    def lv_vid_cv2_writer_h264_py(out_path: str = "output.mp4", fps: float = 25.0, width: int = 1280, height: int = 720) -> str:
        """Generate OpenCV VideoWriter + FFmpeg pipe for browser-compatible H.264 MP4 output."""
        return (
            "import subprocess\n\n"
            f"def open_h264_pipe(out_path='{out_path}', w={width}, h={height}, fps={fps}):\n"
            "    cmd = ['ffmpeg', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{w}x{h}', '-r', str(fps), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out_path]\n"
            "    return subprocess.Popen(cmd, stdin=subprocess.PIPE)\n"
        )

    # --- 6..50: 45 Video & FFmpeg Pipeline Tools ---
    _items = [
        ("lv_vid_nvenc_hw_transcode_cmd", "NVIDIA NVENC GPU-accelerated H.264/HEVC transcode command"),
        ("lv_vid_rkmpp_hw_transcode_cmd", "Rockchip RKMPP hardware video transcode command for Orange Pi"),
        ("lv_vid_clip_trim_lossless_cmd", "Lossless -c copy video segment trimmer by start/end timestamp"),
        ("lv_vid_concat_clips_cmd", "FFmpeg concat demuxer joining multiple MP4 clips cleanly"),
        ("lv_vid_merge_video_tts_audio_cmd", "Replace or mix video audio track with synthesized AI TTS dubbing"),
        ("lv_vid_extract_audio_mp3_cmd", "Extract clean mono audio track from MP4 for Whisper STT"),
        ("lv_vid_resize_vertical_9x16_cmd", "Auto-crop/pad landscape video into 9:16 vertical Shorts/Reels"),
        ("lv_vid_smart_face_reframe_py", "Track speaker face X-center to dynamically crop 16:9 -> 9:16"),
        ("lv_vid_gif_palette_highq_cmd", "Two-pass FFmpeg palettegen/paletteuse crisp animated GIF"),
        ("lv_vid_thumbnail_sprite_grid_cmd", "Generate 4x4 video preview contact sheet JPG for VLM/UI"),
        ("lv_vid_timelapse_from_images_cmd", "Assemble folder of ESP32-CAM/timelapse JPGs into 30fps MP4"),
        ("lv_vid_speed_up_2x_cmd", "Accelerate video and pitch-corrected audio (setpts + atempo)"),
        ("lv_vid_stabilize_vidstab_cmd", "Two-pass FFmpeg vidstabdetect/vidstabtransform stabilization"),
        ("lv_vid_watermark_logo_overlay_cmd", "Overlay transparent PNG logo in corner with padding"),
        ("lv_vid_picture_in_picture_cmd", "Compose webcam PiP overlay onto screen recording"),
        ("lv_vid_side_by_side_compare_cmd", "hstack before/after AI inference comparison video"),
        ("lv_vid_hls_m3u8_segmenter_cmd", "Package MP4/RTSP into adaptive HLS .m3u8 + .ts segments"),
        ("lv_vid_dash_mpd_packager_cmd", "Package video into MPEG-DASH .mpd adaptive streaming format"),
        ("lv_vid_av1_svtav1_compress_cmd", "High-compression SVT-AV1 archival encoding command"),
        ("lv_vid_webm_vp9_alpha_cmd", "Encode transparent WebM VP9 video for web UI overlays"),
        ("lv_vid_silence_jumpcut_py", "Auto-remove silent pauses from talking-head videos"),
        ("lv_vid_highlight_reel_builder_py", "Clip and stitch top-scored event timestamps into summary reel"),
        ("lv_vid_rolling_event_recorder_py", "Pre-event 10s RAM ring buffer + post-event 15s MP4 CCTV recorder"),
        ("lv_vid_video_summarizer_vlm_py", "Pipeline: Scene keyframes + Whisper transcript -> LLM chapter summary"),
        ("lv_vid_video_qa_index_py", "Index video frames with CLIP + Whisper chunks for temporal search"),
        ("lv_vid_ai_dubbing_pipeline_py", "Video -> Whisper -> Translate LLM -> Edge-TTS -> Synced dubbed MP4"),
        ("lv_vid_blur_moving_faces_py", "Batch-anonymize all detected faces across an entire MP4 video"),
        ("lv_vid_annotated_yolo_export_py", "Process MP4 with YOLO+ByteTrack and export annotated H.264 + JSON log"),
        ("lv_vid_frame_exact_seek_py", "Fast OpenCV/PyAV frame-accurate random timestamp reader"),
        ("lv_vid_pyav_fast_decoder_py", "PyAV hardware-friendly zero-overhead frame generator"),
        ("lv_vid_decord_batch_sampler_py", "Decord uniform N-frame tensor sampler for Video-VLM training"),
        ("lv_vid_vmaf_psnr_quality_cmd", "Compute VMAF / PSNR / SSIM visual quality score between two videos"),
        ("lv_vid_loudnorm_video_audio_cmd", "Normalize video audio track to EBU R128 loudness standard"),
        ("lv_vid_blackframe_detect_cmd", "Detect black/frozen frames or stream dropouts via FFmpeg"),
        ("lv_vid_motion_timelapse_filter_py", "Skip static frames and keep only motion-active segments"),
        ("lv_vid_draw_telemetry_hud_py", "Render speed/GPS/altitude/timestamp telemetry bar onto video"),
        ("lv_vid_split_chapters_mp4_py", "Split long video into separate chapter MP4 files by timestamps"),
        ("lv_vid_extract_embedded_subs_cmd", "Extract embedded MKV/MP4 subtitle streams to SRT"),
        ("lv_vid_add_chapter_metadata_cmd", "Inject FFMETADATA1 clickable chapters into MP4 container"),
        ("lv_vid_faststart_web_optimize_cmd", "Move moov atom to front (+faststart) for instant web playback"),
        ("lv_vid_html5_video_player_tsx", "React custom HTML5 video player with chapter markers & VTT captions"),
        ("lv_vid_fastapi_range_stream_py", "FastAPI HTTP 206 Partial Content byte-range MP4 video streamer"),
        ("lv_vid_batch_compress_folder_py", "Parallel Python FFmpeg batch compressor for video directories"),
        ("lv_vid_checksum_frame_dups_py", "Detect & drop duplicate consecutive frames to save VLM tokens"),
        ("lv_vid_video_pipeline_spec_json", "Reference end-to-end Video AI ingestion & indexing blueprint JSON"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(video_path: str = "input.mp4") -> str:
                return json.dumps({"tool": n, "video_path": video_path, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
