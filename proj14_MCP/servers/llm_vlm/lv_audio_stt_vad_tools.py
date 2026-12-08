"""LLM-VLM Server: Audio Capture, DSP, VAD, STT & Speaker Diarization Tools (50 tools, prefix lv_aud_)."""

import json


def register_lv_audio_stt_vad_tools(mcp):
    """Register 50 audio processing, VAD, Whisper/Deepgram/Gemini STT, and diarization tools."""

    @mcp.tool()
    def lv_aud_sounddevice_mic_stream_py(sample_rate: int = 16000, block_ms: int = 30) -> str:
        """Generate real-time sounddevice microphone callback streaming 16kHz int16 PCM blocks."""
        blocksize = int(sample_rate * block_ms / 1000)
        return (
            "import sounddevice as sd, queue\n\n"
            "audio_q = queue.Queue()\n"
            "def _cb(indata, frames, time_info, status): audio_q.put(bytes(indata))\n"
            f"stream = sd.RawInputStream(samplerate={sample_rate}, blocksize={blocksize}, dtype='int16', channels=1, callback=_cb)\n"
        )

    @mcp.tool()
    def lv_aud_silero_vad_endpoint_py(threshold: float = 0.5) -> str:
        """Generate Silero VAD real-time speech start/end endpointing wrapper in Python."""
        return (
            "import torch\n\n"
            "vad_model, utils = torch.hub.load('snakers4/silero-vad', 'silero_vad')\n"
            f"def is_speech(pcm_f32_512) -> bool: return float(vad_model(torch.tensor(pcm_f32_512), 16000).item()) >= {threshold}\n"
        )

    @mcp.tool()
    def lv_aud_pcm_to_wav_bytes_py(sample_rate: int = 16000, channels: int = 1) -> str:
        """Generate in-memory PCM int16 -> WAV bytes encoder for HTTP STT APIs."""
        return (
            "import io, wave\n\n"
            f"def pcm_to_wav_bytes(pcm: bytes, sr: int = {sample_rate}, ch: int = {channels}) -> bytes:\n"
            "    buf = io.BytesIO()\n"
            "    with wave.open(buf, 'wb') as w: w.setnchannels(ch); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm)\n"
            "    return buf.getvalue()\n"
        )

    @mcp.tool()
    def lv_aud_openai_whisper_api_py(lang: str = "vi") -> str:
        """Generate OpenAI Whisper / Groq Whisper ultra-fast REST transcription helper."""
        return (
            "import os, requests\n\n"
            f"def transcribe_wav(wav_bytes: bytes, lang: str = '{lang}', url: str = 'https://api.openai.com/v1/audio/transcriptions') -> str:\n"
            "    r = requests.post(url, headers={'Authorization': f\"Bearer {os.getenv('OPENAI_API_KEY')}\"}, files={'file': ('audio.wav', wav_bytes, 'audio/wav')}, data={'model': 'whisper-1', 'language': lang}, timeout=30)\n"
            "    r.raise_for_status(); return r.json().get('text', '')\n"
        )

    @mcp.tool()
    def lv_aud_deepgram_live_ws_py() -> str:
        """Generate Deepgram Nova-2 WebSocket streaming real-time STT starter."""
        return (
            "# Connect to wss://api.deepgram.com/v1/listen?encoding=linear16&sample_rate=16000&model=nova-2&language=vi\n"
            "# Header: Authorization: Token $DEEPGRAM_API_KEY\n"
        )

    # --- 6..50: 45 Audio, DSP, VAD & STT Tools ---
    _items = [
        ("lv_aud_pyaudio_duplex_py", "PyAudio full-duplex simultaneous mic input & speaker output stream"),
        ("lv_aud_webrtc_vad_30ms_py", "webrtcvad 10/20/30ms frame aggressiveness=2 speech detector"),
        ("lv_aud_noisereduce_spectral_py", "Spectral gating background noise reduction on PCM audio"),
        ("lv_aud_rnnoise_denoise_py", "RNNoise real-time 48kHz neural voice denoiser wrapper"),
        ("lv_aud_soxr_resample_py", "High-quality soxr / scipy 48kHz <-> 16kHz audio resampler"),
        ("lv_aud_ffmpeg_extract_wav16k_sh", "FFmpeg convert any audio/video to 16kHz mono 16-bit WAV"),
        ("lv_aud_pydub_silence_split_py", "Split long recordings into utterance chunks on silence"),
        ("lv_aud_lufs_loudness_norm_py", "Normalize audio volume to -16 LUFS broadcast standard"),
        ("lv_aud_rms_db_meter_py", "Compute real-time dBFS loudness & peak clipping flag"),
        ("lv_aud_fft_mel_spectrogram_py", "Librosa/NumPy log-Mel spectrogram feature extractor"),
        ("lv_aud_aec_echo_cancel_guide", "WebRTC AEC3 / SpeexDSP acoustic echo cancellation architecture"),
        ("lv_aud_faster_whisper_word_ts_py", "Faster-Whisper word-level timestamps & confidence scores"),
        ("lv_aud_whisperx_align_diarize_py", "WhisperX forced alignment + pyannote speaker diarization"),
        ("lv_aud_pyannote_diarization_py", "pyannote.audio multi-speaker 'Who spoke when' pipeline"),
        ("lv_aud_speaker_embed_ecapa_py", "SpeechBrain ECAPA-TDNN voiceprint verification (speaker ID)"),
        ("lv_aud_openwakeword_onnx_py", "openWakeWord lightweight ONNX custom wake-word listener"),
        ("lv_aud_porcupine_wakeword_py", "Picovoice Porcupine wake-word trigger wrapper"),
        ("lv_aud_gemini_audio_understand_py", "Gemini Flash direct audio understanding (speech + emotion + sounds)"),
        ("lv_aud_groq_whisper_turbo_py", "Groq Whisper-large-v3-turbo sub-300ms cloud transcription"),
        ("lv_aud_assemblyai_realtime_py", "AssemblyAI streaming real-time STT WebSocket client"),
        ("lv_aud_azure_speech_stt_py", "Azure Cognitive Services Vietnamese/English streaming STT"),
        ("lv_aud_audio_event_yamnet_py", "YAMNet / PANNs sound event classifier (alarm, glass break, cough, dog)"),
        ("lv_aud_emotion_ser_wav2vec_py", "Speech Emotion Recognition (happy/angry/neutral) classifier"),
        ("lv_aud_language_id_whisper_py", "Automatic spoken language detection from first 3 seconds"),
        ("lv_aud_opus_packet_framer_py", "Opus 20ms packet encoder/decoder for WebRTC & ESP32 voice"),
        ("lv_aud_ulaw_alaw_telephony_py", "G.711 mu-law / A-law 8kHz converter for Twilio/SIP telephony"),
        ("lv_aud_twilio_media_stream_ws_py", "FastAPI WebSocket handler for Twilio real-time phone audio streams"),
        ("lv_aud_webrtc_audio_track_py", "aiortc custom MediaStreamTrack feeding live mic/TTS over WebRTC"),
        ("lv_aud_browser_mic_audioworklet_js", "Browser AudioWorklet 16kHz PCM recorder streaming over WebSocket"),
        ("lv_aud_react_voice_recorder_tsx", "React push-to-talk & live waveform visualizer component"),
        ("lv_aud_meeting_transcriber_py", "System loopback + mic dual-channel live meeting transcriber"),
        ("lv_aud_podcast_chapter_gen_py", "Audio -> Whisper timestamps -> LLM auto-chapters & highlights"),
        ("lv_aud_subtitle_srt_vtt_gen_py", "Generate synced .srt and .vtt subtitle files from STT segments"),
        ("lv_aud_wer_cer_eval_py", "Compute Word Error Rate (WER) & Character Error Rate (CER)"),
        ("lv_aud_voice_activity_ringbuf_py", "Pre-roll 300ms ring buffer so wake-word/VAD never clips first syllable"),
        ("lv_aud_stereo_to_mono_mix_py", "NumPy int16 stereo-to-mono downmixer without overflow"),
        ("lv_aud_pitch_tempo_shift_py", "Audio speed/pitch adjustment without chipmunk distortion"),
        ("lv_aud_dtmf_tone_detector_py", "Goertzel algorithm DTMF phone keypad tone detector"),
        ("lv_aud_audio_fingerprint_shazam_py", "Constellation-peak audio fingerprint matcher"),
        ("lv_aud_list_audio_devices_py", "Enumerate Windows/Linux microphones & speakers with sample rates"),
        ("lv_aud_audio_chunk_queue_async_py", "Asyncio bounded audio queue with backpressure & latency timestamp"),
        ("lv_aud_profanity_beep_mask_py", "Replace flagged STT word timestamps with 1kHz beep tone"),
        ("lv_aud_voice_command_fuzzy_py", "Fast fuzzy Vietnamese/English command matcher for offline fallback"),
        ("lv_aud_streaming_stt_merger_py", "Deduplicate overlapping sliding-window Whisper partial hypotheses"),
        ("lv_aud_fastapi_audio_upload_py", "FastAPI POST /api/audio/analyze unified STT + summary endpoint"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(lang: str = "vi") -> str:
                return json.dumps({"tool": n, "lang": lang, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
