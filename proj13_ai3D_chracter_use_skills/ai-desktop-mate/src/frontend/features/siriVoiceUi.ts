import { invoke } from '@tauri-apps/api/core';
import { appState } from '../../core/state';
import { playCuriousQuackSound } from '../../core/soundFx';
import {
  getLiveVoiceAudioLevel,
  isDuckVoiceMuted,
  isDuckVoiceSpeaking,
  stopDuckVoiceTts,
} from './voiceTts';

export type SiriVoiceState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface WakeWordParseResult {
  triggered: boolean;
  wakeOnly: boolean;
  command: string;
}

function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (c) => (c === 'Đ' ? 'D' : 'd'));
}

const WAKE_WORD_PATTERNS: RegExp[] = [
  /^(?:hey|hi|ok|okay)?\s*(?:nay\s+vit|vit\s+oi|oi\s+vit|e\s+vit|vit\s+con\s+oi|hey\s+duck|ok\s+duck|okay\s+duck|microduck)\b[\s,.:;!?-]*/i,
  /\b(?:nay\s+vit|vit\s+oi|oi\s+vit|hey\s+duck|ok\s+duck|microduck)\b[\s,.:;!?-]*/i,
];

export function parseWakeWordCommand(transcript: string): WakeWordParseResult {
  const raw = (transcript || '').trim();
  if (!raw) return { triggered: false, wakeOnly: false, command: '' };
  const folded = stripVietnameseDiacritics(raw);

  for (const rx of WAKE_WORD_PATTERNS) {
    const m = rx.exec(folded);
    if (m) {
      const cutEnd = m.index + m[0].length;
      // Map folded end index back to original string (safe because NFD stripping only removes combining marks)
      let origIdx = 0;
      let foldedCount = 0;
      while (origIdx < raw.length && foldedCount < cutEnd) {
        const ch = raw[origIdx];
        const fLen = stripVietnameseDiacritics(ch).length;
        foldedCount += fLen;
        origIdx++;
      }
      const rest = raw.slice(origIdx).replace(/^[\s,.:;!?-]+/, '').trim();
      return {
        triggered: true,
        wakeOnly: rest.length === 0,
        command: rest,
      };
    }
  }
  return { triggered: false, wakeOnly: false, command: raw };
}

export interface SiriVoiceControllerOpts {
  onSendVoiceMessage: (text: string) => void;
  onSyncHitbox: () => void;
  onSyncPosition?: () => void;
}

let overlayOpen = false;
let currentState: SiriVoiceState = 'idle';
let autoLoopEnabled = true;
let wakeWordEnabled = localStorage.getItem('mate_voice_wakeword_enabled') === 'true';
let pttHoldActive = false;
let awaitingTurnReply = false;
let autoResumeTimer: number | null = null;

// Hands-free wake-word standby engine (Web Speech API if available, otherwise lightweight VAD burst -> 9Router STT)
interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
let wakeRecognition: SpeechRecLike | null = null;
let wakeRestartTimer: number | null = null;
let wakeVadStream: MediaStream | null = null;
let wakeVadCtx: AudioContext | null = null;
let wakeVadAnalyser: AnalyserNode | null = null;
let wakeVadFreq: Uint8Array<ArrayBuffer> | null = null;
let wakeVadTimer: number | null = null;
let wakeVadRec: MediaRecorder | null = null;
let wakeVadBusy = false;
let wakeVadSpeechMs = 0;
let lastWakeTriggerAt = 0;

// Native MediaRecorder + Web Audio VAD (works offline-keyless via 9Router Groq/Gemini STT, bypassing broken WebView2 Web Speech)
let micStream: MediaStream | null = null;
let micAudioCtx: AudioContext | null = null;
let micAnalyser: AnalyserNode | null = null;
let micFreqData: Uint8Array<ArrayBuffer> | null = null;
let micTimeData: Uint8Array<ArrayBuffer> | null = null;
let smoothMicLevel = 0;
let lastRawRms = 0;
let noiseFloorRms = 0.01;
let noiseFloorSum = 0;
let noiseFloorSamples = 0;
let peakRms = 0;

let mediaRecorder: MediaRecorder | null = null;
let recordedChunks: Blob[] = [];
let activeMimeType = 'audio/webm';
let listenStartedAt = 0;
let hasDetectedSpeech = false;
let speechFramesMs = 0;
let silenceFramesMs = 0;
let abortRecordingDiscard = false;
let transcribingBusy = false;
let replyWatchdogTimer: number | null = null;

// Optional parallel Web Speech API recognizer for live captions + instant STT fallback
let activeSpeechRec: SpeechRecLike | null = null;
let liveWebSpeechCommitted = '';
let liveWebSpeechInterim = '';
let capturedFallbackTranscript = '';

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

function clearReplyWatchdog() {
  if (replyWatchdogTimer !== null) {
    window.clearTimeout(replyWatchdogTimer);
    replyWatchdogTimer = null;
  }
}

function stopActiveSpeechRec() {
  if (activeSpeechRec) {
    try {
      activeSpeechRec.onresult = null;
      activeSpeechRec.onerror = null;
      activeSpeechRec.onend = null;
      activeSpeechRec.stop();
    } catch { }
    activeSpeechRec = null;
  }
}

function getLiveWebSpeechText(): string {
  return `${liveWebSpeechCommitted} ${liveWebSpeechInterim}`.replace(/\s+/g, ' ').trim();
}

function releaseMicHardware() {
  stopActiveSpeechRec();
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
  micTimeData = null;
  smoothMicLevel = 0;
  lastRawRms = 0;
}

function stopRecorderOnly(discardAudio = true) {
  clearAutoResumeTimer();
  stopActiveSpeechRec();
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
    liveWebSpeechCommitted = '';
    liveWebSpeechInterim = '';
    capturedFallbackTranscript = '';
    releaseMicHardware();
  }
}

function sampleLiveAudioLevel(dt: number): number {
  if (currentState === 'listening' && micAnalyser && micTimeData) {
    micAnalyser.getByteTimeDomainData(micTimeData);
    let sqSum = 0;
    for (let i = 0; i < micTimeData.length; i++) {
      const norm = (micTimeData[i] - 128) / 128;
      sqSum += norm * norm;
    }
    const rms = Math.sqrt(sqSum / Math.max(1, micTimeData.length));
    lastRawRms = rms;
    const visual = Math.min(1, rms * 5.2);
    const k = Math.min(1, 1 - Math.exp(-18 * dt));
    smoothMicLevel += (visual - smoothMicLevel) * k;
    return smoothMicLevel;
  }
  if (currentState === 'listening' && micAnalyser && micFreqData) {
    micAnalyser.getByteFrequencyData(micFreqData);
    let sum = 0;
    const count = Math.min(20, micFreqData.length);
    for (let i = 1; i < count; i++) {
      sum += micFreqData[i] / 255;
    }
    const raw = Math.min(1, (sum / Math.max(1, count - 1)) * 2.5);
    lastRawRms = raw * 0.25;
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
  capturedFallbackTranscript = getLiveWebSpeechText();
  stopActiveSpeechRec();
  setSiriState('thinking', 'Đang nhận diện giọng nói...');
  setLiveCaption(
    capturedFallbackTranscript ? `"${capturedFallbackTranscript}"` : 'Đang chuyển giọng nói thành chữ...',
    { muted: !capturedFallbackTranscript, cursor: true }
  );
  try {
    if (mediaRecorder.state === 'recording') {
      try {
        mediaRecorder.requestData();
      } catch { }
    }
    mediaRecorder.stop();
  } catch {
    releaseMicHardware();
    mediaRecorder = null;
    if (capturedFallbackTranscript) {
      const fb = capturedFallbackTranscript;
      capturedFallbackTranscript = '';
      submitSpokenText(fb);
      return;
    }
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

  // Adaptive Time-Domain RMS Voice Activity Detection (VAD): auto-submit after 1.15s silence once user spoke
  if (
    currentState === 'listening' &&
    mediaRecorder &&
    mediaRecorder.state === 'recording' &&
    !transcribingBusy
  ) {
    const dtMs = dt * 1000;
    const elapsed = nowTs - listenStartedAt;

    // Calibrate ambient noise floor over the initial 280ms
    if (elapsed <= 280 && lastRawRms > 0 && lastRawRms < 0.08) {
      noiseFloorSum += lastRawRms;
      noiseFloorSamples++;
      noiseFloorRms = Math.min(0.055, noiseFloorSum / noiseFloorSamples);
    }

    if (lastRawRms > peakRms) peakRms = lastRawRms;

    const speechThresh = Math.max(0.022, noiseFloorRms * 2.1 + 0.012);
    const silenceThresh = Math.max(0.014, noiseFloorRms * 1.4 + 0.006);
    const hasLiveWords = getLiveWebSpeechText().length > 0;

    if (lastRawRms >= speechThresh || (hasLiveWords && !hasDetectedSpeech)) {
      speechFramesMs += dtMs;
      silenceFramesMs = 0;
      if (!hasDetectedSpeech && (speechFramesMs >= 110 || hasLiveWords)) {
        hasDetectedSpeech = true;
        setSiriState('listening', 'Đang thu giọng nói...');
        const liveTxt = getLiveWebSpeechText();
        setLiveCaption(
          liveTxt || 'Đang nghe... (ngừng nói hoặc chạm quả cầu để gửi)',
          { muted: false, cursor: true }
        );
      }
    } else if (hasDetectedSpeech) {
      if (lastRawRms < silenceThresh) {
        silenceFramesMs += dtMs;
        if (silenceFramesMs >= 1150) {
          finishRecordingAndTranscribe();
        }
      } else {
        silenceFramesMs = Math.max(0, silenceFramesMs - dtMs * 0.5);
      }
    }

    if (elapsed >= 18000) {
      if (hasDetectedSpeech || peakRms >= 0.015 || hasLiveWords) {
        finishRecordingAndTranscribe();
      } else {
        stopRecorderOnly(true);
        setSiriState('idle', 'Hết thời gian chờ');
        setLiveCaption('Chạm quả cầu hoặc nhấn Ctrl+Space để nói.', { muted: true });
      }
    } else if (!hasDetectedSpeech && elapsed >= 8500) {
      if (peakRms >= 0.015 || hasLiveWords) {
        finishRecordingAndTranscribe();
      } else {
        stopRecorderOnly(true);
        setSiriState('idle', 'Chưa nghe thấy giọng nói');
        setLiveCaption('Chạm quả cầu hoặc nhấn Ctrl+Space để nói lại.', { muted: true });
      }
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
  const parsed = parseWakeWordCommand(rawText);
  const clean = (parsed.triggered && !parsed.wakeOnly ? parsed.command : rawText).trim();
  if (!clean) {
    setSiriState('idle');
    return;
  }
  awaitingTurnReply = true;
  clearReplyWatchdog();
  replyWatchdogTimer = window.setTimeout(() => {
    replyWatchdogTimer = null;
    if (awaitingTurnReply && overlayOpen && currentState === 'thinking') {
      awaitingTurnReply = false;
      setSiriState('idle', 'Quá thời gian phản hồi — chạm để nói lại');
      setLiveCaption('Không nhận được phản hồi từ trợ lý AI. Hãy kiểm tra API key hoặc thử lại.', { muted: true });
    }
  }, 45000);
  setLiveCaption(`"${clean}"`, { muted: false, cursor: true });
  setSiriState('thinking', 'Đang hỏi Vịt AI...');
  controllerOpts?.onSendVoiceMessage(clean);
}

function handleWakeWordDetected(parsed: WakeWordParseResult) {
  const now = Date.now();
  if (now - lastWakeTriggerAt < 1800) return;
  lastWakeTriggerAt = now;
  stopWakeWordStandby();

  appState.setExpression('happy', 2.4);
  appState.speechLipSyncTimer = Math.max(appState.speechLipSyncTimer, 0.32);
  playCuriousQuackSound(appState.posX);

  if (!parsed.wakeOnly && parsed.command.length >= 2) {
    openSiriVoiceOverlay(false);
    submitSpokenText(parsed.command);
  } else {
    openSiriVoiceOverlay(true);
    setLiveCaption('Vịt nghe đây! Bạn cần gì nào?', { muted: true, cursor: true });
  }
}

function stopWakeWordStandby() {
  if (wakeRestartTimer !== null) {
    window.clearTimeout(wakeRestartTimer);
    wakeRestartTimer = null;
  }
  if (wakeRecognition) {
    try {
      wakeRecognition.onend = null;
      wakeRecognition.onerror = null;
      wakeRecognition.onresult = null;
      wakeRecognition.stop();
    } catch { }
    wakeRecognition = null;
  }
  if (wakeVadTimer !== null) {
    window.clearInterval(wakeVadTimer);
    wakeVadTimer = null;
  }
  if (wakeVadRec && wakeVadRec.state !== 'inactive') {
    try {
      wakeVadRec.ondataavailable = null;
      wakeVadRec.onstop = null;
      wakeVadRec.stop();
    } catch { }
    wakeVadRec = null;
  }
  if (wakeVadStream) {
    try {
      wakeVadStream.getTracks().forEach((t) => t.stop());
    } catch { }
    wakeVadStream = null;
  }
  if (wakeVadCtx) {
    try {
      void wakeVadCtx.close();
    } catch { }
    wakeVadCtx = null;
  }
  wakeVadAnalyser = null;
  wakeVadFreq = null;
  wakeVadSpeechMs = 0;
}

async function startWakeWordVadFallback() {
  if (!wakeWordEnabled || overlayOpen || wakeVadStream) return;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return;
  try {
    wakeVadStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (!wakeWordEnabled || overlayOpen) {
      stopWakeWordStandby();
      return;
    }
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return;
    wakeVadCtx = new AudioCtxCtor();
    const src = wakeVadCtx.createMediaStreamSource(wakeVadStream);
    wakeVadAnalyser = wakeVadCtx.createAnalyser();
    wakeVadAnalyser.fftSize = 128;
    src.connect(wakeVadAnalyser);
    wakeVadFreq = new Uint8Array(new ArrayBuffer(wakeVadAnalyser.frequencyBinCount));

    wakeVadTimer = window.setInterval(() => {
      if (
        !wakeWordEnabled ||
        overlayOpen ||
        wakeVadBusy ||
        appState.quietCompanionMode ||
        isDuckVoiceSpeaking() ||
        !wakeVadAnalyser ||
        !wakeVadFreq ||
        !wakeVadStream
      ) {
        wakeVadSpeechMs = 0;
        return;
      }
      wakeVadAnalyser.getByteFrequencyData(wakeVadFreq);
      let sum = 0;
      const n = Math.min(20, wakeVadFreq.length);
      for (let i = 1; i < n; i++) sum += wakeVadFreq[i] / 255;
      const lvl = (sum / Math.max(1, n - 1)) * 2.4;
      if (lvl >= 0.16) {
        wakeVadSpeechMs += 120;
      } else {
        wakeVadSpeechMs = Math.max(0, wakeVadSpeechMs - 90);
      }
      if (wakeVadSpeechMs >= 220 && !wakeVadRec) {
        wakeVadBusy = true;
        wakeVadSpeechMs = 0;
        const mime = pickBestAudioMimeType() || 'audio/webm';
        const chunks: Blob[] = [];
        try {
          const rec = pickBestAudioMimeType()
            ? new MediaRecorder(wakeVadStream, { mimeType: mime })
            : new MediaRecorder(wakeVadStream);
          wakeVadRec = rec;
          rec.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };
          rec.onstop = () => {
            wakeVadRec = null;
            if (!wakeWordEnabled || overlayOpen || chunks.length === 0) {
              wakeVadBusy = false;
              return;
            }
            const blob = new Blob(chunks, { type: rec.mimeType || mime });
            if (blob.size < 1200) {
              wakeVadBusy = false;
              return;
            }
            void (async () => {
              try {
                const audioBase64 = await blobToBase64(blob);
                const text = (
                  await invoke<string>('transcribe_audio_9router', {
                    audioBase64,
                    mimeType: rec.mimeType || mime,
                    lang: 'vi',
                  })
                ).trim();
                const parsed = parseWakeWordCommand(text);
                if (parsed.triggered) {
                  handleWakeWordDetected(parsed);
                }
              } catch {
                // ignore background wake probe errors
              } finally {
                wakeVadBusy = false;
              }
            })();
          };
          rec.start(250);
          window.setTimeout(() => {
            if (rec.state === 'recording') {
              try {
                rec.stop();
              } catch { }
            }
          }, 2300);
        } catch {
          wakeVadBusy = false;
        }
      }
    }, 120);
  } catch {
    stopWakeWordStandby();
  }
}

function startWakeWordStandby() {
  if (!wakeWordEnabled || overlayOpen) return;
  stopWakeWordStandby();

  const SpeechCtor =
    (window as unknown as { SpeechRecognition?: new () => SpeechRecLike }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecLike }).webkitSpeechRecognition;

  if (SpeechCtor) {
    try {
      const rec = new SpeechCtor();
      rec.lang = 'vi-VN';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (ev) => {
        if (overlayOpen || appState.quietCompanionMode || isDuckVoiceSpeaking()) return;
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const item = ev.results[i];
          const text = item?.[0]?.transcript || '';
          const parsed = parseWakeWordCommand(text);
          if (parsed.triggered && (item.isFinal || !parsed.wakeOnly)) {
            handleWakeWordDetected(parsed);
            return;
          }
        }
      };
      rec.onerror = (ev) => {
        if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
          stopWakeWordStandby();
          void startWakeWordVadFallback();
        }
      };
      rec.onend = () => {
        wakeRecognition = null;
        if (wakeWordEnabled && !overlayOpen) {
          wakeRestartTimer = window.setTimeout(() => startWakeWordStandby(), 600);
        }
      };
      rec.start();
      wakeRecognition = rec;
      return;
    } catch {
      // Fallback to VAD burst
    }
  }
  void startWakeWordVadFallback();
}

export function isWakeWordEnabled(): boolean {
  return wakeWordEnabled;
}

export function setWakeWordEnabled(enabled: boolean) {
  wakeWordEnabled = enabled;
  localStorage.setItem('mate_voice_wakeword_enabled', enabled ? 'true' : 'false');
  document.getElementById('btn-siri-wake-word')?.classList.toggle('active', enabled);
  if (enabled && !overlayOpen) {
    startWakeWordStandby();
  } else if (!enabled) {
    stopWakeWordStandby();
  }
  console.info(`[VOICE] Hands-Free Wake-Word ${enabled ? 'ON ("Này Vịt")' : 'OFF'}`);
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
  clearReplyWatchdog();
  abortRecordingDiscard = false;
  hasDetectedSpeech = false;
  speechFramesMs = 0;
  silenceFramesMs = 0;
  noiseFloorRms = 0.01;
  noiseFloorSum = 0;
  noiseFloorSamples = 0;
  peakRms = 0;
  lastRawRms = 0;
  liveWebSpeechCommitted = '';
  liveWebSpeechInterim = '';
  capturedFallbackTranscript = '';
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
      if (micAudioCtx.state === 'suspended') {
        await micAudioCtx.resume().catch(() => {});
      }
      const src = micAudioCtx.createMediaStreamSource(micStream);
      micAnalyser = micAudioCtx.createAnalyser();
      micAnalyser.fftSize = 256;
      micAnalyser.smoothingTimeConstant = 0.5;
      src.connect(micAnalyser);
      micFreqData = new Uint8Array(new ArrayBuffer(micAnalyser.frequencyBinCount));
      micTimeData = new Uint8Array(new ArrayBuffer(micAnalyser.fftSize));
    }

    // Start optional passive Web Speech API alongside MediaRecorder for live captions + STT fallback
    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecLike }).webkitSpeechRecognition;
    if (SpeechCtor) {
      try {
        const srec = new SpeechCtor();
        srec.lang = 'vi-VN';
        srec.continuous = true;
        srec.interimResults = true;
        srec.onresult = (ev) => {
          if (!overlayOpen || currentState !== 'listening') return;
          let fin = '';
          let intr = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const seg = ev.results[i]?.[0]?.transcript || '';
            if (ev.results[i].isFinal) fin += seg + ' ';
            else intr += seg;
          }
          if (fin.trim()) {
            liveWebSpeechCommitted = `${liveWebSpeechCommitted} ${fin}`.replace(/\s+/g, ' ').trim();
          }
          liveWebSpeechInterim = intr.trim();
          const txt = getLiveWebSpeechText();
          if (txt) {
            hasDetectedSpeech = true;
            silenceFramesMs = 0;
            setLiveCaption(txt, { muted: false, cursor: true });
          }
        };
        srec.onerror = () => {
          stopActiveSpeechRec();
        };
        srec.onend = () => {
          activeSpeechRec = null;
        };
        srec.start();
        activeSpeechRec = srec;
      } catch {
        activeSpeechRec = null;
      }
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
      const fallbackText = (capturedFallbackTranscript || getLiveWebSpeechText()).trim();
      recordedChunks = [];
      mediaRecorder = null;
      liveWebSpeechCommitted = '';
      liveWebSpeechInterim = '';
      capturedFallbackTranscript = '';
      releaseMicHardware();

      if (shouldDiscard || !overlayOpen) {
        return;
      }

      const blob = new Blob(chunks, { type: mime });
      if (blob.size < 1000) {
        if (fallbackText) {
          submitSpokenText(fallbackText);
          return;
        }
        setSiriState('idle', 'Chưa nghe rõ — chạm để nói');
        setLiveCaption('Chạm quả cầu hoặc nhấn Ctrl+Space để nói lại.', { muted: true });
        return;
      }

      void (async () => {
        transcribingBusy = true;
        try {
          setSiriState('thinking', 'Đang nhận diện giọng nói...');
          const audioBase64 = await blobToBase64(blob);
          let transcript = '';
          let sttErr: unknown = null;
          try {
            transcript = (
              await invoke<string>('transcribe_audio_9router', {
                audioBase64,
                mimeType: mime,
                lang: 'vi',
              })
            ).trim();
          } catch (err) {
            sttErr = err;
          }

          if (!overlayOpen) return;
          const finalText = transcript || fallbackText;
          if (!finalText) {
            if (sttErr) {
              setSiriState('idle', 'Lỗi nhận diện giọng nói');
              setLiveCaption(`[STT LỖI] ${String(sttErr)}`, { muted: true });
            } else {
              setSiriState('idle', 'Chưa nghe rõ — chạm để nói');
              setLiveCaption('Chưa nghe rõ lời nói. Chạm quả cầu để nói lại.', { muted: true });
            }
            return;
          }
          submitSpokenText(finalText);
        } catch (err) {
          if (!overlayOpen) return;
          if (fallbackText) {
            submitSpokenText(fallbackText);
            return;
          }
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
  stopWakeWordStandby();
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
  if (wakeWordEnabled) {
    window.setTimeout(() => startWakeWordStandby(), 450);
  }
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

import { siriVoiceOverlayHtml } from '../components/siriVoiceOverlay';

export function initSiriVoiceOverlay(opts: SiriVoiceControllerOpts) {
  controllerOpts = opts;
  if (!document.getElementById('siri-voice-overlay')) {
    const host =
      document.getElementById('siri-voice-overlay-host') ||
      document.getElementById('app-ui');
    if (host) host.insertAdjacentHTML('beforeend', siriVoiceOverlayHtml);
  }

  document.getElementById('btn-siri-orb')?.addEventListener('click', () => {
    toggleSiriVoiceOverlay();
  });

  document.getElementById('btn-siri-close')?.addEventListener('click', () => {
    closeSiriVoiceOverlay();
  });

  const wakeBtn = document.getElementById('btn-siri-wake-word');
  if (wakeBtn) {
    wakeBtn.classList.toggle('active', wakeWordEnabled);
    wakeBtn.addEventListener('click', () => {
      setWakeWordEnabled(!wakeWordEnabled);
      setLiveCaption(
        wakeWordEnabled
          ? 'Đã bật gọi rảnh tay: nói "Này Vịt..." hoặc "Vịt ơi..." bất kỳ lúc nào!'
          : 'Đã tắt gọi rảnh tay (dùng Ctrl+Space hoặc giữ Ctrl+Shift+Space).',
        { muted: true }
      );
    });
  }

  document.getElementById('btn-siri-auto-loop')?.addEventListener('click', (ev) => {
    autoLoopEnabled = !autoLoopEnabled;
    (ev.currentTarget as HTMLElement).classList.toggle('active', autoLoopEnabled);
    if (!autoLoopEnabled) clearAutoResumeTimer();
  });

  if (wakeWordEnabled) {
    window.setTimeout(() => startWakeWordStandby(), 1500);
  }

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
    if (e.ctrlKey && e.shiftKey && e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat && !pttHoldActive) {
        pttHoldActive = true;
        if (!overlayOpen) {
          openSiriVoiceOverlay(true);
        } else if (currentState !== 'listening') {
          void startListening();
        }
        setSiriState('listening', 'Push-to-Talk: thả phím để gửi...');
      }
      return;
    }
    if (e.ctrlKey && !e.shiftKey && e.code === 'Space') {
      e.preventDefault();
      toggleSiriVoiceOverlay();
    } else if (e.key === 'Escape' && overlayOpen) {
      pttHoldActive = false;
      closeSiriVoiceOverlay();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (pttHoldActive && (e.code === 'Space' || e.key === 'Shift' || e.key === 'Control')) {
      pttHoldActive = false;
      if (overlayOpen && currentState === 'listening' && mediaRecorder && mediaRecorder.state === 'recording') {
        finishRecordingAndTranscribe();
      }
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
    clearReplyWatchdog();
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
