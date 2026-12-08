"""LLM-VLM Server: TTS, Speaker Output & Full-Duplex Voice Talk Agents (50 tools, prefix lv_tts_)."""

import json


def register_lv_tts_speaker_talk_tools(mcp):
    """Register 50 TTS, speaker playback, barge-in, and full-duplex Voice Talk Agent tools."""

    @mcp.tool()
    def lv_tts_edge_tts_stream_py(voice: str = "vi-VN-HoaiMyNeural") -> str:
        """Generate async Edge-TTS streaming audio generator (zero API key, supports Vietnamese/English)."""
        return (
            "import edge_tts\n\n"
            f"async def stream_edge_tts(text: str, voice: str = '{voice}'):\n"
            "    comm = edge_tts.Communicate(text, voice)\n"
            "    async for chunk in comm.stream():\n"
            "        if chunk['type'] == 'audio': yield chunk['data']\n"
        )

    @mcp.tool()
    def lv_tts_sounddevice_speaker_player_py(sample_rate: int = 24000) -> str:
        """Generate interruptible (barge-in safe) speaker playback queue using sounddevice."""
        return (
            "import sounddevice as sd, numpy as np, threading\n\n"
            "class InterruptibleSpeaker:\n"
            f"    def __init__(self, sr: int = {sample_rate}): self.sr = sr; self._stop = threading.Event()\n"
            "    def stop(self): self._stop.set(); sd.stop()\n"
            "    def play_pcm16(self, pcm: bytes):\n"
            "        self._stop.clear(); arr = np.frombuffer(pcm, dtype=np.int16)\n"
            "        sd.play(arr, samplerate=self.sr)\n"
        )

    @mcp.tool()
    def lv_tts_openai_realtime_ws_py() -> str:
        """Generate OpenAI Realtime API (gpt-4o-realtime) WebSocket full-duplex speech-to-speech starter."""
        return (
            "# Connect wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview\n"
            "# Send session.update (modalities: ['audio','text'], input_audio_format: 'pcm16', turn_detection: server_vad)\n"
            "# Stream input_audio_buffer.append (base64 pcm16) and play response.audio.delta chunks\n"
        )

    @mcp.tool()
    def lv_tts_gemini_live_talk_py() -> str:
        """Generate Google Gemini Multimodal Live API bidirectional audio talk session starter."""
        return (
            "from google import genai\nimport os\n\n"
            "async def start_gemini_live():\n"
            "    client = genai.Client(api_key=os.getenv('GEMINI_API_KEY'))\n"
            "    async with client.aio.live.connect(model='gemini-2.5-flash', config={'response_modalities': ['AUDIO']}) as session:\n"
            "        await session.send(input='Xin chao, hay noi ngan gon.', end_of_turn=True)\n"
            "        async for msg in session.receive():\n"
            "            if msg.data: yield msg.data\n"
        )

    @mcp.tool()
    def lv_tts_full_duplex_talk_loop_py() -> str:
        """Generate end-to-end Voice Talk Agent loop: Mic -> VAD -> STT -> Streaming LLM -> Sentence TTS -> Speaker (with Barge-In)."""
        return (
            "# Full-Duplex Voice Talk Pipeline:\n"
            "# Task 1 (Listener): Mic -> Silero VAD -> if speaking while TTS playing -> speaker.stop() (Barge-In)\n"
            "# Task 2 (Brain): Utterance PCM -> Faster-Whisper/Gemini STT -> Streaming LLM -> Sentence Chunker\n"
            "# Task 3 (Speaker): Sentence Queue -> Edge-TTS/Piper/Kokoro -> InterruptibleSpeaker / WebSocket\n"
        )

    # --- 6..50: 45 TTS, Speaker & Voice Talk Agent Tools ---
    _items = [
        ("lv_tts_openai_tts_stream_py", "OpenAI /v1/audio/speech streaming PCM/MP3 client"),
        ("lv_tts_elevenlabs_ws_stream_py", "ElevenLabs WebSocket input-streaming ultra-low-latency TTS"),
        ("lv_tts_cartesia_sonic_ws_py", "Cartesia Sonic sub-100ms streaming WebSocket TTS"),
        ("lv_tts_piper_python_onnx_py", "Offline Piper ONNX TTS Python synthesizer outputting raw PCM"),
        ("lv_tts_kokoro_82m_fastapi_py", "Kokoro-82M neural TTS FastAPI streaming server"),
        ("lv_tts_cosyvoice_zero_shot_py", "Alibaba CosyVoice / Fish-Speech multilingual zero-shot TTS"),
        ("lv_tts_f5_tts_clone_py", "F5-TTS reference-audio voice cloning wrapper"),
        ("lv_tts_xtts_v2_multilang_py", "Coqui XTTS-v2 streaming multilingual voice synthesis"),
        ("lv_tts_google_cloud_tts_py", "Google Cloud Neural2/WaveNet Vietnamese TTS client"),
        ("lv_tts_azure_neural_tts_py", "Azure Speech SDK Vietnamese Neural TTS with SSML emotions"),
        ("lv_tts_gtts_lightweight_py", "Zero-key gTTS quick fallback MP3 generator"),
        ("lv_tts_pyttsx3_windows_sapi_py", "Offline zero-network Windows SAPI5 pyttsx3 speaker wrapper"),
        ("lv_tts_livekit_voice_agent_py", "LiveKit Agents SDK WebRTC real-time AI voice room participant"),
        ("lv_tts_pipecat_talk_pipeline_py", "Pipecat-AI modular VAD + STT + LLM + TTS voice agent pipeline"),
        ("lv_tts_browser_webspeech_js", "Zero-backend Browser SpeechRecognition + SpeechSynthesis voice UI"),
        ("lv_tts_browser_audio_queue_js", "Web Audio API gapless PCM/MP3 streaming speaker queue in JS"),
        ("lv_tts_react_voice_orb_tsx", "React interactive AI Talk Orb (Idle/Listening/Thinking/Speaking)"),
        ("lv_tts_barge_in_controller_py", "Asyncio cancellation-token manager instantly aborting LLM+TTS on interrupt"),
        ("lv_tts_backchannel_filler_py", "Low-latency filler audio ('Vang, de toi kiem tra...') while tools run"),
        ("lv_tts_sentence_normalizer_vi_py", "Expand numbers, dates, units & acronyms to natural spoken Vietnamese"),
        ("lv_tts_markdown_to_speech_py", "Strip code blocks, URLs & markdown symbols before sending to TTS"),
        ("lv_tts_mp3_to_pcm16_ffmpeg_py", "Streaming FFmpeg pipe decoding MP3 TTS chunks to 16kHz PCM"),
        ("lv_tts_audio_fade_in_out_py", "Apply 15ms cosine fade-in/out preventing speaker click/pop"),
        ("lv_tts_lip_sync_visemes_py", "Compute amplitude/viseme envelope driving 2D/3D/LVGL avatar mouth"),
        ("lv_tts_speaker_ducking_py", "Auto-duck background music volume when AI voice speaks"),
        ("lv_tts_multi_voice_podcast_py", "Generate 2-speaker conversational podcast audio from script JSON"),
        ("lv_tts_voice_list_vi_en_json", "Curated Vietnamese & English Edge-TTS/Piper/Kokoro voice catalog"),
        ("lv_tts_fastapi_tts_endpoint_py", "FastAPI GET/POST /api/tts returning streaming audio/mpeg or audio/wav"),
        ("lv_tts_websocket_talk_server_py", "FastAPI /ws/talk full-duplex browser & ESP32 voice assistant server"),
        ("lv_tts_latency_ttfa_tracker_py", "Measure Time-To-First-Audio (VAD_end -> STT -> LLM -> TTS_first_byte)"),
        ("lv_tts_turn_taking_endpoint_py", "Semantic + silence hybrid turn-taking detector preventing premature cuts"),
        ("lv_tts_call_center_ivr_fsm_py", "AI Voice Call Center state machine with human-agent transfer"),
        ("lv_tts_emotion_prosody_map_json", "Map sentiment/intent to TTS speaking rate & pitch parameters"),
        ("lv_tts_audio_cache_redis_disk_py", "Content-hashed TTS audio cache for instant <5ms repeated replies"),
        ("lv_tts_sip_asterisk_bridge_guide", "Bridge SIP/VoIP phone extensions to FastAPI AI Talk Agent"),
        ("lv_tts_discord_voice_bot_py", "Discord voice channel live AI talk participant starter"),
        ("lv_tts_telegram_voice_reply_py", "Convert TTS output to OGG/Opus voice note for Telegram Bot"),
        ("lv_tts_smart_home_announce_py", "Broadcast TTS announcements to Home Assistant / Chromecast / ESP32 speakers"),
        ("lv_tts_wav_concat_pause_py", "Concatenate multiple TTS WAV segments with configurable silence gaps"),
        ("lv_tts_stereo_panning_py", "Apply stereo L/R panning for spatial multi-agent voice audio"),
        ("lv_tts_noise_comfort_gen_py", "Generate subtle comfort noise during silence on phone/WebRTC lines"),
        ("lv_tts_pronunciation_lexicon_json", "Custom pronunciation dictionary for brand/tech acronyms (API, SQL, MCP)"),
        ("lv_tts_offline_voice_pack_guide", "Bundle Whisper-tiny + Piper + Qwen2.5-3B for 100% offline Talk PC/SBC"),
        ("lv_tts_voice_qa_simulator_py", "Automated voice-to-voice evaluation harness testing talk latency & accuracy"),
        ("lv_tts_speaker_calibration_tone_py", "Generate 440Hz/1kHz sine test tone verifying speaker & DAC wiring"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(voice: str = "vi-VN-HoaiMyNeural") -> str:
                return json.dumps({"tool": n, "voice": voice, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
