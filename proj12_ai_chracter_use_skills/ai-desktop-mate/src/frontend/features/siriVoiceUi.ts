import { invoke } from '@tauri-apps/api/core';
import {
  getLiveVoiceAudioLevel,
  isDuckVoiceMuted,
  isDuckVoiceSpeaking,
  stopDuckVoiceTts,
} from './voiceTts';

export type SiriVoiceState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface SiriVoiceControllerOpts {
  onSendVoiceMessage: (text: string) => void;
  onSyncHitbox: () => void;
  onSyncPosition?: () => void;
}

let overlayOpen = false;
let currentState: SiriVoiceState = 'idle';
let autoLoopEnabled = true;
let awaitingTurnReply = false;
let autoResumeTimer: number | null = null;

// Native MediaRecorder + Web Audio VAD (works offline-keyless via 9Router Groq/Gemini STT, bypassing broken WebView2 Web Speech)
let micStream: MediaStream | null = null;
let micAudioCtx: AudioContext | null = null;
let micAnalyser: AnalyserNode | null = null;
let micFreqData: Uint8Array<ArrayBuffer> | null = null;
let smoothMicLevel = 0;

let mediaRecorder: MediaRecorder | null = null;
let recordedChunks: Blob[] = [];
let activeMimeType = 'audio/webm';
let listenStartedAt = 0;
let hasDetectedSpeech = false;
let speechFramesMs = 0;
let silenceFramesMs = 0;
let abortRecordingDiscard = false;
let transcribingBusy = false;

let orbRafId: number | null = null;
let orbTime = 0;
let lastFrameTs = 0;

let controllerOpts: SiriVoiceControllerOpts | null = null;

export function isSiriVoiceOverlayOpen(): boolean {
  return overlayOpen;
}

function clearAutoResumeTimer() {
  if (autoResumeTimer !== null) {
    window.clearTimeout(autoResumeTimer);
    autoResumeTimer = null;
  }
}

function releaseMicHardware() {
  if (micStream) {
    try {
      micStream.getTracks().forEach((t) => t.stop());
    } catch { }
    micStream = null;
  }
  if (micAudioCtx) {
    try {
      void micAudioCtx.close();
    } catch { }
    micAudioCtx = null;
  }
  micAnalyser = null;
  micFreqData = null;
  smoothMicLevel = 0;
}

function stopRecorderOnly(discardAudio = true) {
  clearAutoResumeTimer();
  abortRecordingDiscard = discardAudio;
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    try {
      if (discardAudio) {
        mediaRecorder.ondataavailable = null;
        mediaRecorder.onstop = null;
      }
      mediaRecorder.stop();
    } catch { }
  }
  if (discardAudio) {
    mediaRecorder = null;
    recordedChunks = [];
    releaseMicHardware();
  }
}

function sampleLiveAudioLevel(dt: number): number {
  if (currentState === 'listening' && micAnalyser && micFreqData) {
    micAnalyser.getByteFrequencyData(micFreqData);
    let sum = 0;
    const count = Math.min(20, micFreqData.length);
    for (let i = 1; i < count; i++) {
      sum += micFreqData[i] / 255;
    }
    const raw = Math.min(1, (sum / Math.max(1, count - 1)) * 2.5);
    const k = Math.min(1, 1 - Math.exp(-18 * dt));
    smoothMicLevel += (raw - smoothMicLevel) * k;
    return smoothMicLevel;
  }
  if (currentState === 'speaking') {
    return Math.max(0.16, getLiveVoiceAudioLevel());
  }
  if (currentState === 'thinking') {
    return 0.36;
  }
  if (currentState === 'listening') {
    return 0.24 + 0.08 * Math.sin(orbTime * 5.2);
  }
  return 0.08;
}

function pickBestAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu ghi âm.'));
    reader.readAsDataURL(blob);
  });
}

function finishRecordingAndTranscribe() {
  if (!mediaRecorder || mediaRecorder.state === 'inactive' || transcribingBusy) {
    return;
  }
  abortRecordingDiscard = false;
  setSiriState('thinking', 'Đang nhận diện giọng nói...');
  setLiveCaption('Đang chuyển giọng nói thành chữ...', { muted: true, cursor: true });
  try {
    mediaRecorder.stop();
  } catch {
    releaseMicHardware();
    mediaRecorder = null;
    setSiriState('idle', 'Lỗi dừng ghi âm');
  }
}

function drawSiriOrbFrame(nowTs: number) {
  orbRafId = null;
  if (!overlayOpen) return;

  const dt = lastFrameTs > 0 ? Math.min(0.05, Math.max(0.008, (nowTs - lastFrameTs) / 1000)) : 0.016;
  lastFrameTs = nowTs;
  orbTime += dt;

  const level = sampleLiveAudioLevel(dt);

  // Real-time Voice Activity Detection (VAD): auto-submit after 1.25s silence once user spoke
  if (
    currentState === 'listening' &&
    mediaRecorder &&
    mediaRecorder.state === 'recording' &&
    !transcribingBusy
  ) {
    const dtMs = dt * 1000;
    const elapsed = nowTs - listenStartedAt;

    if (level >= 0.13) {
      speechFramesMs += dtMs;
      silenceFramesMs = 0;
      if (!hasDetectedSpeech && speechFramesMs >= 130) {
        hasDetectedSpeech = true;
        setSiriState('listening', 'Đang thu giọng nói...');
        setLiveCaption('Đang nghe... (ngừng nói hoặc chạm quả cầu để gửi)', {
          muted: false,
          cursor: true,
        });
      }
    } else if (hasDetectedSpeech) {
      if (level < 0.085) {
        silenceFramesMs += dtMs;
        if (silenceFramesMs >= 1250) {
          finishRecordingAndTranscribe();
        }
      }
    }

    if (elapsed >= 18000) {
      if (hasDetectedSpeech) {
        finishRecordingAndTranscribe();
      } else {
        stopRecorderOnly(true);
        setSiriState('idle', 'Hết thời gian chờ');
        setLiveCaption('Chạm quả cầu hoặc nhấn Ctrl+Space để nói.', { muted: true });
      }
    } else if (!hasDetectedSpeech && elapsed >= 8500) {
      stopRecorderOnly(true);
      setSiriState('idle', 'Chưa nghe thấy giọng nói');
      setLiveCaption('Chạm quả cầu hoặc nhấn Ctrl+Space để nói lại.', { muted: true });
    }
  }

  const canvas = document.getElementById('siri-orb-canvas') as HTMLCanvasElement | null;
  if (canvas) {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const baseR = w * 0.35;

      ctx.clearRect(0, 0, w, h);

      const bgGrad = ctx.createRadialGradient(cx, cy, baseR * 0.1, cx, cy, baseR * 1.24);
      if (currentState === 'speaking') {
        bgGrad.addColorStop(0, 'rgba(16, 185, 129, 0.42)');
        bgGrad.addColorStop(0.65, 'rgba(14, 116, 144, 0.35)');
        bgGrad.addColorStop(1, 'rgba(15, 23, 42, 0.94)');
      } else if (currentState === 'thinking') {
        bgGrad.addColorStop(0, 'rgba(99, 102, 241, 0.46)');
        bgGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.28)');
        bgGrad.addColorStop(1, 'rgba(15, 23, 42, 0.94)');
      } else if (currentState === 'listening') {
        bgGrad.addColorStop(0, 'rgba(236, 72, 153, 0.48)');
        bgGrad.addColorStop(0.6, 'rgba(139, 92, 246, 0.38)');
        bgGrad.addColorStop(1, 'rgba(15, 23, 42, 0.94)');
      } else {
        bgGrad.addColorStop(0, 'rgba(56, 189, 248, 0.26)');
        bgGrad.addColorStop(0.7, 'rgba(30, 41, 59, 0.7)');
        bgGrad.addColorStop(1, 'rgba(15, 23, 42, 0.94)');
      }

      ctx.beginPath();
      ctx.arc(cx, cy, baseR * (1.06 + level * 0.17), 0, Math.PI * 2);
      ctx.fillStyle = bgGrad;
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * (1.03 + level * 0.15), 0, Math.PI * 2);
      ctx.clip();

      ctx.globalCompositeOperation = 'lighter';

      const palettes: Record<SiriVoiceState, string[]> = {
        listening: ['#ec4899', '#a855f7', '#38bdf8', '#fb7185'],
        thinking: ['#6366f1', '#38bdf8', '#c084fc', '#22d3ee'],
        speaking: ['#34d399', '#22d3ee', '#38bdf8', '#2dd4bf'],
        idle: ['#38bdf8', '#818cf8', '#a855f7', '#22d3ee'],
      };
      const colors = palettes[currentState];
      const speedMult =
        currentState === 'thinking'
          ? 2.9
          : currentState === 'listening'
            ? 2.0 + level * 2.3
            : currentState === 'speaking'
              ? 1.8 + level * 2.0
              : 0.9;

      for (let i = 0; i < 4; i++) {
        const ang = orbTime * speedMult * (i % 2 === 0 ? 1 : -0.82) + i * 1.57;
        const orbitR = baseR * (0.28 + level * 0.25);
        const bx = cx + Math.cos(ang) * orbitR;
        const by = cy + Math.sin(ang * 1.25) * orbitR;
        const blobR = baseR * (0.7 + level * 0.38 + 0.08 * Math.sin(orbTime * 3.5 + i));

        const g = ctx.createRadialGradient(bx, by, 2, bx, by, blobR);
        g.addColorStop(0, colors[i]);
        g.addColorStop(0.55, colors[i] + '88');
        g.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.beginPath();
        ctx.arc(bx, by, blobR, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
      }

      ctx.beginPath();
      const segs = 48;
      for (let s = 0; s <= segs; s++) {
        const theta = (s / segs) * Math.PI * 2;
        const ripple =
          Math.sin(theta * 3 + orbTime * 4.4) * (3 + level * 9.5) +
          Math.cos(theta * 5 - orbTime * 3.2) * (2 + level * 6.5);
        const r = baseR * 0.66 + ripple;
        const px = cx + Math.cos(theta) * r;
        const py = cy + Math.sin(theta) * r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, baseR * (1.03 + level * 0.15), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  orbRafId = requestAnimationFrame(drawSiriOrbFrame);
}

function startOrbAnimation() {
  if (orbRafId === null) {
    lastFrameTs = performance.now();
    orbRafId = requestAnimationFrame(drawSiriOrbFrame);
  }
}

function stopOrbAnimation() {
  if (orbRafId !== null) {
    cancelAnimationFrame(orbRafId);
    orbRafId = null;
  }
}

function setSiriState(next: SiriVoiceState, customLabel?: string) {
  currentState = next;
  const overlay = document.getElementById('siri-voice-overlay');
  const statusLabel = document.getElementById('siri-status-label');
  const micIcon = document.getElementById('siri-orb-icon-mic');
  const stopIcon = document.getElementById('siri-orb-icon-stop');

  if (overlay) overlay.setAttribute('data-state', next);

  const labels: Record<SiriVoiceState, string> = {
    idle: 'Chạm quả cầu để nói',
    listening: 'Đang lắng nghe...',
    thinking: 'Đang suy nghĩ...',
    speaking: 'Đang trả lời...',
  };
  if (statusLabel) statusLabel.textContent = customLabel || labels[next];

  if (micIcon) micIcon.style.display = next === 'thinking' ? 'none' : '';
  if (stopIcon) stopIcon.style.display = next === 'thinking' ? '' : 'none';

  document.getElementById('dock-btn-voice-siri')?.classList.toggle('siri-active', overlayOpen);
  document.getElementById('btn-voice-ptt')?.classList.toggle('ptt-listening', next === 'listening');
  document.getElementById('btn-dws-voice-ptt')?.classList.toggle('ptt-listening', next === 'listening');
}

function setLiveCaption(
  text: string,
  options: { muted?: boolean; cursor?: boolean } = {}
) {
  const pill = document.getElementById('siri-caption-pill');
  const el = document.getElementById('siri-live-text');
  if (!el || !pill) return;

  const cleaned = text.replace(/^\[(Gemini|Local|FAST-PATH)\]\s+/i, '').trim();
  pill.style.display = cleaned ? 'block' : 'none';
  el.classList.toggle('muted', Boolean(options.muted));
  el.textContent = cleaned;

  if (options.cursor && cleaned) {
    const cur = document.createElement('span');
    cur.className = 'siri-live-cursor';
    el.appendChild(cur);
  }
  el.scrollTop = el.scrollHeight;
  controllerOpts?.onSyncPosition?.();
  controllerOpts?.onSyncHitbox();
}

function submitSpokenText(rawText: string) {
  const clean = rawText.trim();
  if (!clean) {
    setSiriState('idle');
    return;
  }
  awaitingTurnReply = true;
  setLiveCaption(`"${clean}"`, { muted: false, cursor: true });
  setSiriState('thinking', 'Đang hỏi Vịt AI...');
  controllerOpts?.onSendVoiceMessage(clean);
}

async function startListening() {
  if (!overlayOpen) return;
  clearAutoResumeTimer();
  stopDuckVoiceTts();
  stopRecorderOnly(true);

  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    setSiriState('idle', 'Micro chưa khả dụng');
    setLiveCaption('Thiết bị hoặc WebView chưa hỗ trợ ghi âm MediaRecorder.', { muted: true });
    return;
  }

  awaitingTurnReply = false;
  abortRecordingDiscard = false;
  hasDetectedSpeech = false;
  speechFramesMs = 0;
  silenceFramesMs = 0;
  recordedChunks = [];

  setSiriState('listening');
  setLiveCaption('Tôi đang nghe đây...', { muted: true, cursor: true });

  try {
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    if (!overlayOpen) {
      releaseMicHardware();
      return;
    }

    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtxCtor) {
      micAudioCtx = new AudioCtxCtor();
      const src = micAudioCtx.createMediaStreamSource(micStream);
      micAnalyser = micAudioCtx.createAnalyser();
      micAnalyser.fftSize = 128;
      micAnalyser.smoothingTimeConstant = 0.55;
      src.connect(micAnalyser);
      micFreqData = new Uint8Array(new ArrayBuffer(micAnalyser.frequencyBinCount));
    }

    const chosenMime = pickBestAudioMimeType();
    activeMimeType = chosenMime || 'audio/webm';
    const rec = chosenMime
      ? new MediaRecorder(micStream, { mimeType: chosenMime })
      : new MediaRecorder(micStream);

    mediaRecorder = rec;
    listenStartedAt = performance.now();

    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordedChunks.push(ev.data);
      }
    };

    rec.onstop = () => {
      const shouldDiscard = abortRecordingDiscard;
      const chunks = recordedChunks;
      const mime = rec.mimeType || activeMimeType;
      recordedChunks = [];
      mediaRecorder = null;
      releaseMicHardware();

      if (shouldDiscard || !overlayOpen || chunks.length === 0) {
        return;
      }

      const blob = new Blob(chunks, { type: mime });
      if (blob.size < 1200) {
        setSiriState('idle', 'Chưa nghe rõ — chạm để nói');
        setLiveCaption('Chạm quả cầu hoặc nhấn Ctrl+Space để nói lại.', { muted: true });
        return;
      }

      void (async () => {
        transcribingBusy = true;
        try {
          setSiriState('thinking', 'Đang nhận diện giọng nói...');
          const audioBase64 = await blobToBase64(blob);
          const transcript = (
            await invoke<string>('transcribe_audio_9router', {
              audioBase64,
              mimeType: mime,
              lang: 'vi',
            })
          ).trim();

          if (!overlayOpen) return;
          if (!transcript) {
            setSiriState('idle', 'Chưa nghe rõ — chạm để nói');
            setLiveCaption('Chưa nghe rõ lời nói. Chạm quả cầu để nói lại.', { muted: true });
            return;
          }
          submitSpokenText(transcript);
        } catch (err) {
          if (!overlayOpen) return;
          setSiriState('idle', 'Lỗi nhận diện giọng nói');
          setLiveCaption(`[STT LỖI] ${String(err)}`, { muted: true });
        } finally {
          transcribingBusy = false;
        }
      })();
    };

    rec.start(250);
  } catch (err) {
    releaseMicHardware();
    mediaRecorder = null;
    const msg = String(err);
    const isPerm = /NotAllowedError|PermissionDenied/i.test(msg);
    setSiriState('idle', isPerm ? 'Cần cấp quyền Micro' : 'Không mở được Micro');
    setLiveCaption(
      isPerm
        ? 'Hãy bật quyền Micro trong Windows Settings -> Privacy -> Microphone.'
        : `Không thể truy cập micro (${msg}).`,
      { muted: true }
    );
  }
}

export function openSiriVoiceOverlay(autoStartListen = true) {
  const overlay = document.getElementById('siri-voice-overlay');
  if (!overlay) return;
  overlayOpen = true;
  overlay.style.display = 'flex';
  startOrbAnimation();
  controllerOpts?.onSyncPosition?.();
  controllerOpts?.onSyncHitbox();

  if (autoStartListen) {
    void startListening();
  } else {
    setSiriState('idle');
  }
}

export function closeSiriVoiceOverlay() {
  const overlay = document.getElementById('siri-voice-overlay');
  overlayOpen = false;
  awaitingTurnReply = false;
  clearAutoResumeTimer();
  stopRecorderOnly(true);
  stopOrbAnimation();
  if (isDuckVoiceSpeaking()) {
    stopDuckVoiceTts();
  }
  if (overlay) {
    overlay.style.display = 'none';
  }
  setSiriState('idle');
  controllerOpts?.onSyncPosition?.();
  controllerOpts?.onSyncHitbox();
}

export function toggleSiriVoiceOverlay() {
  if (!overlayOpen) {
    openSiriVoiceOverlay(true);
    return;
  }
  if (currentState === 'listening' && mediaRecorder && mediaRecorder.state === 'recording') {
    if (hasDetectedSpeech || performance.now() - listenStartedAt > 700) {
      finishRecordingAndTranscribe();
    } else {
      stopRecorderOnly(true);
      setSiriState('idle');
    }
  } else if (currentState === 'thinking') {
    window.dispatchEvent(new CustomEvent('duck-ws-abort-turn'));
    awaitingTurnReply = false;
    setSiriState('idle', 'Đã hủy — chạm để nói');
  } else if (currentState === 'speaking') {
    stopDuckVoiceTts();
    void startListening();
  } else {
    void startListening();
  }
}

export function initSiriVoiceOverlay(opts: SiriVoiceControllerOpts) {
  controllerOpts = opts;

  document.getElementById('btn-siri-orb')?.addEventListener('click', () => {
    toggleSiriVoiceOverlay();
  });

  document.getElementById('btn-siri-close')?.addEventListener('click', () => {
    closeSiriVoiceOverlay();
  });

  document.getElementById('btn-siri-auto-loop')?.addEventListener('click', (ev) => {
    autoLoopEnabled = !autoLoopEnabled;
    (ev.currentTarget as HTMLElement).classList.toggle('active', autoLoopEnabled);
    if (!autoLoopEnabled) clearAutoResumeTimer();
  });

  document.getElementById('dock-btn-voice-siri')?.addEventListener('click', () => {
    toggleSiriVoiceOverlay();
  });
  document.getElementById('btn-voice-ptt')?.addEventListener('click', () => {
    toggleSiriVoiceOverlay();
  });
  document.getElementById('btn-dws-voice-ptt')?.addEventListener('click', () => {
    toggleSiriVoiceOverlay();
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.code === 'Space') {
      e.preventDefault();
      toggleSiriVoiceOverlay();
    } else if (e.key === 'Escape' && overlayOpen) {
      closeSiriVoiceOverlay();
    }
  });

  window.addEventListener('duck-ws-turn-status', (ev: Event) => {
    if (!overlayOpen || !awaitingTurnReply) return;
    const detail = (ev as CustomEvent<{ phase?: string; detail?: string }>).detail;
    if (detail?.detail) {
      setSiriState('thinking', detail.detail);
    }
  });

  window.addEventListener('duck-ws-stream-chunk', (ev: Event) => {
    if (!overlayOpen || !awaitingTurnReply) return;
    const detail = (ev as CustomEvent<{ text?: string }>).detail;
    const txt = detail?.text || '';
    if (txt.trim()) {
      if (currentState === 'thinking') {
        setSiriState('speaking');
      }
      setLiveCaption(txt, { muted: false, cursor: true });
    }
  });

  window.addEventListener('duck-ws-assistant-message', (ev: Event) => {
    if (!overlayOpen || !awaitingTurnReply) return;
    awaitingTurnReply = false;
    const detail = (ev as CustomEvent<{ content?: string }>).detail;
    const content = detail?.content || '';
    if (content.trim()) {
      setLiveCaption(content, { muted: false, cursor: false });
    }
    if (isDuckVoiceMuted()) {
      setSiriState('idle', 'Chạm quả cầu để nói tiếp');
      if (autoLoopEnabled && overlayOpen) {
        clearAutoResumeTimer();
        autoResumeTimer = window.setTimeout(() => {
          if (overlayOpen && currentState === 'idle') void startListening();
        }, 1200);
      }
    } else {
      setSiriState('speaking');
    }
  });

  window.addEventListener('duck-tts-started', () => {
    if (!overlayOpen) return;
    if (currentState !== 'listening') {
      setSiriState('speaking');
    }
  });

  window.addEventListener('duck-tts-ended', (ev: Event) => {
    if (!overlayOpen) return;
    const detail = (ev as CustomEvent<{ aborted?: boolean }>).detail;
    if (detail?.aborted) return;
    if (currentState === 'speaking' && !awaitingTurnReply) {
      setSiriState('idle');
      if (autoLoopEnabled) {
        clearAutoResumeTimer();
        autoResumeTimer = window.setTimeout(() => {
          if (overlayOpen && currentState === 'idle' && !awaitingTurnReply) {
            void startListening();
          }
        }, 550);
      }
    }
  });
}
