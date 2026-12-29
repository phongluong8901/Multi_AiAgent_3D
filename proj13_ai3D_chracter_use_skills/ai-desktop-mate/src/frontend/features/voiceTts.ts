import { invoke } from '@tauri-apps/api/core';
import { appState } from '../../core/state';
import { getSoundVolume } from '../../core/soundFx';

export type VoiceTtsChannel = 'duck' | 'english';

let duckVoiceMuted = localStorage.getItem('mate_duck_voice_muted') === 'true';
let englishVoiceMuted = localStorage.getItem('mate_english_voice_muted') === 'true';
let duckVoiceSessionId = 0;
let activeDuckTtsAudio: HTMLAudioElement | null = null;
let activeAudioChannel: VoiceTtsChannel | null = null;
let duckTtsActiveSpeaking = false;

function isChannelMuted(channel: VoiceTtsChannel): boolean {
  return channel === 'english' ? englishVoiceMuted : duckVoiceMuted;
}

// 0ms LRU Audio Cache + In-Flight Deduplication for repeated TTS responses & 26 Alphabet letters
const TTS_AUDIO_CACHE_MAX = 220;
const ttsAudioCache = new Map<string, string>();
const inFlightTtsFetches = new Map<string, Promise<string>>();
let lastSpeechSynthCancelAt = 0;

function getCachedTtsSync(cacheKey: string): string | undefined {
  const hit = ttsAudioCache.get(cacheKey);
  if (hit) {
    ttsAudioCache.delete(cacheKey);
    ttsAudioCache.set(cacheKey, hit);
  }
  return hit;
}

async function fetchTtsWithCache(
  cacheKey: string,
  fetcher: () => Promise<string>
): Promise<string> {
  const hit = getCachedTtsSync(cacheKey);
  if (hit) return hit;

  const existing = inFlightTtsFetches.get(cacheKey);
  if (existing) return existing;

  const req = fetcher()
    .then((dataUri) => {
      if (dataUri && cacheKey.length <= 210) {
        if (ttsAudioCache.size >= TTS_AUDIO_CACHE_MAX) {
          const oldestKey = ttsAudioCache.keys().next().value;
          if (oldestKey !== undefined) ttsAudioCache.delete(oldestKey);
        }
        ttsAudioCache.set(cacheKey, dataUri);
      }
      return dataUri;
    })
    .finally(() => {
      inFlightTtsFetches.delete(cacheKey);
    });

  inFlightTtsFetches.set(cacheKey, req);
  return req;
}

export function isDuckVoiceSpeaking(): boolean {
  return duckTtsActiveSpeaking;
}

export function getLiveVoiceAudioLevel(): number {
  return appState.speechAudioLevel || 0;
}

let sharedAudioCtx: AudioContext | null = null;
let sharedAnalyser: AnalyserNode | null = null;
let timeDomainBuf: Uint8Array<ArrayBuffer> | null = null;
let freqDomainBuf: Uint8Array<ArrayBuffer> | null = null;
let connectedAudioSource: MediaElementAudioSourceNode | null = null;
let syntheticSpeechActive = false;
let syntheticBoundaryPulse = 0;
let smoothLipLevel = 0;
let smoothLipSharp = 0;

function ensureVoiceAnalyser(): AnalyserNode | null {
  if (typeof window === 'undefined') return null;
  const AudioCtxCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtxCtor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtxCtor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  if (!sharedAnalyser) {
    sharedAnalyser = sharedAudioCtx.createAnalyser();
    sharedAnalyser.fftSize = 256;
    sharedAnalyser.smoothingTimeConstant = 0.45;
    sharedAnalyser.connect(sharedAudioCtx.destination);
    timeDomainBuf = new Uint8Array(new ArrayBuffer(sharedAnalyser.fftSize));
    freqDomainBuf = new Uint8Array(new ArrayBuffer(sharedAnalyser.frequencyBinCount));
  }
  return sharedAnalyser;
}

function disconnectActiveSource() {
  if (connectedAudioSource) {
    try {
      connectedAudioSource.disconnect();
    } catch { }
    connectedAudioSource = null;
  }
}

function attachAudioToAnalyser(audio: HTMLAudioElement) {
  disconnectActiveSource();
  try {
    const analyser = ensureVoiceAnalyser();
    if (analyser && sharedAudioCtx) {
      const src = sharedAudioCtx.createMediaElementSource(audio);
      src.connect(analyser);
      connectedAudioSource = src;
    }
  } catch {
    // fallback: audio still plays through default element output
  }
}

export function isDuckVoiceMuted(): boolean {
  return duckVoiceMuted;
}

export function setDuckVoiceMuted(muted: boolean) {
  duckVoiceMuted = muted;
  localStorage.setItem('mate_duck_voice_muted', muted ? 'true' : 'false');
  if (muted && activeAudioChannel === 'duck') {
    stopDuckVoiceTts();
  }
}

export function isEnglishVoiceMuted(): boolean {
  return englishVoiceMuted;
}

export function setEnglishVoiceMuted(muted: boolean) {
  englishVoiceMuted = muted;
  localStorage.setItem('mate_english_voice_muted', muted ? 'true' : 'false');
  if (muted && activeAudioChannel === 'english') {
    stopDuckVoiceTts();
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('english-voice-mute-changed', { detail: { muted } }));
  }
}

export function stopDuckVoiceTts() {
  const wasSpeaking = duckTtsActiveSpeaking;
  duckTtsActiveSpeaking = false;
  activeAudioChannel = null;
  duckVoiceSessionId++;
  syntheticSpeechActive = false;
  syntheticBoundaryPulse = 0;
  disconnectActiveSource();
  if (activeDuckTtsAudio) {
    try {
      activeDuckTtsAudio.pause();
      activeDuckTtsAudio.src = '';
    } catch { }
    activeDuckTtsAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
        lastSpeechSynthCancelAt = performance.now();
      }
    } catch { }
  }
  appState.isRealAudioLipSync = false;
  appState.speechAudioLevel = 0;
  appState.speechFormantSharpness = 0;
  if (wasSpeaking && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('duck-tts-ended', { detail: { aborted: true } }));
  }
}

export function sampleActiveVoiceLipSync(delta: number) {
  const safeDt = Math.max(0.001, Math.min(0.05, delta));

  if (
    activeDuckTtsAudio &&
    !activeDuckTtsAudio.paused &&
    !activeDuckTtsAudio.ended &&
    connectedAudioSource &&
    sharedAnalyser &&
    timeDomainBuf &&
    freqDomainBuf
  ) {
    sharedAnalyser.getByteTimeDomainData(timeDomainBuf);
    sharedAnalyser.getByteFrequencyData(freqDomainBuf);

    let sumSq = 0;
    for (let i = 0; i < timeDomainBuf.length; i++) {
      const n = (timeDomainBuf[i] - 128) / 128;
      sumSq += n * n;
    }
    const rms = Math.sqrt(sumSq / timeDomainBuf.length);
    const gated = rms < 0.014 ? 0 : Math.min(1, (rms - 0.014) * 5.6);

    let lowEnergy = 0;
    for (let i = 1; i <= 5 && i < freqDomainBuf.length; i++) {
      lowEnergy += freqDomainBuf[i];
    }
    let highEnergy = 0;
    for (let i = 6; i <= 26 && i < freqDomainBuf.length; i++) {
      highEnergy += freqDomainBuf[i];
    }
    const totalEnergy = lowEnergy + highEnergy + 1;
    const targetSharp = Math.min(1, highEnergy / totalEnergy);

    const rate = gated > smoothLipLevel ? 28 : 15;
    const k = Math.min(1, 1 - Math.exp(-rate * safeDt));
    smoothLipLevel += (gated - smoothLipLevel) * k;
    smoothLipSharp += (targetSharp - smoothLipSharp) * k;

    appState.isRealAudioLipSync = true;
    appState.speechAudioLevel = smoothLipLevel;
    appState.speechFormantSharpness = smoothLipSharp;
    appState.speechLipSyncTimer = Math.max(appState.speechLipSyncTimer, 0.14);
    return;
  }

  if (syntheticSpeechActive && appState.speechLipSyncTimer > 0) {
    syntheticBoundaryPulse = Math.max(0, syntheticBoundaryPulse - safeDt * 5.8);
    const target = Math.min(1, 0.22 + syntheticBoundaryPulse * 0.72);
    const k = Math.min(1, 1 - Math.exp(-22 * safeDt));
    smoothLipLevel += (target - smoothLipLevel) * k;
    smoothLipSharp += (0.45 - smoothLipSharp) * k;
    appState.isRealAudioLipSync = true;
    appState.speechAudioLevel = smoothLipLevel;
    appState.speechFormantSharpness = smoothLipSharp;
    return;
  }

  if (smoothLipLevel > 0.01 || appState.isRealAudioLipSync) {
    const k = Math.min(1, 1 - Math.exp(-18 * safeDt));
    smoothLipLevel += (0 - smoothLipLevel) * k;
    smoothLipSharp += (0 - smoothLipSharp) * k;
    if (smoothLipLevel <= 0.015) {
      smoothLipLevel = 0;
      smoothLipSharp = 0;
      appState.isRealAudioLipSync = false;
    }
    appState.speechAudioLevel = smoothLipLevel;
    appState.speechFormantSharpness = smoothLipSharp;
  }
}

function splitVietnameseTtsChunks(text: string): string[] {
  const cleaned = text
    .replace(/\[TOOL:[^\]]*\]/gi, ' ')
    .replace(/^(\[[^\]]+\]\s*)+/g, '')
    .replace(/https?:\/\/\S+/gi, ' liên kết web ')
    .replace(/[`*_#>~|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];

  const sentences = cleaned
    .split(/(?<=[.!?;:\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const s of sentences) {
    if (s.length <= 175) {
      chunks.push(s);
    } else {
      const words = s.split(' ');
      let buf = '';
      for (const w of words) {
        if ((buf + ' ' + w).trim().length > 175) {
          if (buf.trim()) chunks.push(buf.trim());
          buf = w;
        } else {
          buf = (buf + ' ' + w).trim();
        }
      }
      if (buf.trim()) chunks.push(buf.trim());
    }
  }
  return chunks.slice(0, 14);
}

function speakBrowserFallback(
  text: string,
  lang: 'vi-VN' | 'en-US' | 'en-GB' | 'en-AU',
  rate: number,
  sessionId: number,
  channel: VoiceTtsChannel = 'duck'
): Promise<void> {
  return new Promise((resolve) => {
    if (
      isChannelMuted(channel) ||
      sessionId !== duckVoiceSessionId ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      resolve();
      return;
    }

    const runSpeak = () => {
      if (isChannelMuted(channel) || sessionId !== duckVoiceSessionId) {
        resolve();
        return;
      }
      try {
        activeAudioChannel = channel;
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang;
        utter.rate = rate;
        const voices = window.speechSynthesis.getVoices();
        const exactLang = lang.toLowerCase();
        const langPrefix = exactLang.slice(0, 2);
        const matched =
          voices.find((v) => v.lang.toLowerCase() === exactLang) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(exactLang)) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
        if (matched) utter.voice = matched;
        const vol = getSoundVolume();
        utter.volume = vol > 0 ? Math.max(0.45, vol) : 0.85;
        appState.speechLipSyncTimer = Math.max(
          appState.speechLipSyncTimer,
          Math.min(4.2, Math.max(0.45, text.length * 0.065))
        );
        syntheticSpeechActive = true;
        syntheticBoundaryPulse = 0.8;
        utter.onboundary = () => {
          if (sessionId === duckVoiceSessionId) {
            syntheticBoundaryPulse = 0.95;
          }
        };
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          if (sessionId === duckVoiceSessionId) {
            syntheticSpeechActive = false;
            if (activeAudioChannel === channel) activeAudioChannel = null;
          }
          resolve();
        };
        utter.onend = finish;
        utter.onerror = finish;
        // Safety guard in case WebView2 fails to fire onend for ultra-short utterances
        window.setTimeout(finish, Math.max(2200, text.length * 180));
        window.speechSynthesis.speak(utter);
      } catch {
        syntheticSpeechActive = false;
        resolve();
      }
    };

    // Chromium/Edge WebView2 drops utterances spoken on the exact same tick right after cancel()
    const sinceCancel = performance.now() - lastSpeechSynthCancelAt;
    if (sinceCancel < 28) {
      window.setTimeout(runSpeak, Math.ceil(28 - sinceCancel));
    } else {
      runSpeak();
    }
  });
}

function playEncodedAudioChunk(
  src: string,
  mySession: number,
  playbackRate = 1.0,
  channel: VoiceTtsChannel = 'duck'
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (isChannelMuted(channel) || mySession !== duckVoiceSessionId) {
      resolve(false);
      return;
    }
    const audio = new Audio(src);
    if (!src.startsWith('data:')) {
      audio.crossOrigin = 'anonymous';
    }
    const vol = getSoundVolume();
    audio.volume = vol > 0 ? Math.max(0.45, vol) : 0.88;
    audio.playbackRate = playbackRate;
    activeDuckTtsAudio = audio;
    activeAudioChannel = channel;
    attachAudioToAnalyser(audio);
    appState.speechLipSyncTimer = Math.max(appState.speechLipSyncTimer, 1.4);

    let settled = false;
    const cleanup = (ok: boolean) => {
      if (settled) return;
      settled = true;
      disconnectActiveSource();
      if (activeDuckTtsAudio === audio) {
        activeDuckTtsAudio = null;
        if (activeAudioChannel === channel) activeAudioChannel = null;
      }
      resolve(ok);
    };
    audio.onended = () => cleanup(true);
    audio.onerror = () => cleanup(false);

    const startPlay = () => {
      if (settled || isChannelMuted(channel) || mySession !== duckVoiceSessionId) {
        cleanup(false);
        return;
      }
      void audio.play().catch(() => cleanup(false));
    };

    if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().then(startPlay).catch(startPlay);
    } else {
      startPlay();
    }
  });
}

export async function speakVietnameseTts(
  rawText: string,
  options?: { channel?: VoiceTtsChannel }
) {
  const channel: VoiceTtsChannel = options?.channel || 'duck';
  if (isChannelMuted(channel)) {
    if (channel === 'duck' && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('duck-tts-ended', { detail: { aborted: false, muted: true } })
      );
    }
    return;
  }
  const chunks = splitVietnameseTtsChunks(rawText);
  if (chunks.length === 0) {
    if (channel === 'duck' && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('duck-tts-ended', { detail: { aborted: false, muted: false } })
      );
    }
    return;
  }

  stopDuckVoiceTts();
  const mySession = duckVoiceSessionId;
  activeAudioChannel = channel;
  if (channel === 'duck') {
    duckTtsActiveSpeaking = true;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('duck-tts-started', { detail: { lang: 'vi-VN' } }));
    }
  }

  try {
    for (const chunk of chunks) {
      if (isChannelMuted(channel) || mySession !== duckVoiceSessionId) return;
      let played = false;
      try {
        const dataUri = await fetchTtsWithCache(`vi:${chunk.toLowerCase()}`, () =>
          invoke<string>('fetch_vietnamese_tts_audio', { text: chunk })
        );
        if (isChannelMuted(channel) || mySession !== duckVoiceSessionId) return;
        appState.speechLipSyncTimer = Math.max(
          appState.speechLipSyncTimer,
          Math.min(4.0, chunk.length * 0.075)
        );
        played = await playEncodedAudioChunk(dataUri, mySession, 1.0, channel);
      } catch {
        played = false;
      }
      if (!played && !isChannelMuted(channel) && mySession === duckVoiceSessionId) {
        await speakBrowserFallback(chunk, 'vi-VN', 1.02, mySession, channel);
      }
    }
  } finally {
    if (mySession === duckVoiceSessionId) {
      if (activeAudioChannel === channel) activeAudioChannel = null;
      if (channel === 'duck') {
        duckTtsActiveSpeaking = false;
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('duck-tts-ended', { detail: { aborted: false } })
          );
        }
      }
    }
  }
}

export async function speakEnglishTts(
  rawText: string,
  slow = false,
  directAudioUrl = ''
): Promise<void> {
  const clean = rawText
    .replace(/[`*_#>~|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean || englishVoiceMuted) return;

  stopDuckVoiceTts();
  const mySession = duckVoiceSessionId;
  activeAudioChannel = 'english';

  let accent='',speed=1;
  try{
    accent=localStorage.getItem('english.workshop.accent')||'auto';
    const rate=Number(localStorage.getItem('english.workshop.rate'));
    if(rate>=0.6&&rate<=1.5)speed=rate;
  }catch{/* Giữ giọng mặc định khi bộ nhớ bị khóa. */}
  if((speed!==1||accent!=='auto') && window.speechSynthesis){
    const lang=accent==='en-GB'||accent==='en-AU'?accent:'en-US';
    for(const chunk of clean.match(/.{1,180}(?:\s|$)|.{1,180}/g)||[]){
      if(mySession!==duckVoiceSessionId)return;
      await speakBrowserFallback(chunk,lang,(slow?0.68:0.94)*speed,mySession,'english');
    }
    return;
  }
  if (!slow && directAudioUrl.trim()) {
    const ok = await playEncodedAudioChunk(directAudioUrl.trim(), mySession, 1.0, 'english');
    if (ok || mySession !== duckVoiceSessionId) return;
  }

  const slices: string[] = [];
  if (clean.length <= 185) {
    slices.push(clean);
  } else {
    const parts = clean.split(/(?<=[.!?;])\s+/);
    let buf = '';
    for (const p of parts) {
      if ((buf + ' ' + p).trim().length > 185) {
        if (buf.trim()) slices.push(buf.trim());
        buf = p;
      } else {
        buf = (buf + ' ' + p).trim();
      }
    }
    if (buf.trim()) slices.push(buf.trim());
  }

  for (const seg of slices.slice(0, 6)) {
    if (englishVoiceMuted || mySession !== duckVoiceSessionId) return;
    let played = false;
    const normKey = `en:norm:${seg.toLowerCase()}`;
    const slowKey = `en:slow:${seg.toLowerCase()}`;
    const cachedNorm = getCachedTtsSync(normKey);
    const cachedSlow = slow ? getCachedTtsSync(slowKey) : undefined;
    try {
      const dataUri =
        (slow ? cachedSlow || cachedNorm : cachedNorm) ||
        (await fetchTtsWithCache(slow ? slowKey : normKey, () =>
          invoke<string>('fetch_english_tts_audio', { text: seg, slow })
        ));
      if (englishVoiceMuted || mySession !== duckVoiceSessionId) return;
      appState.speechLipSyncTimer = Math.max(
        appState.speechLipSyncTimer,
        Math.min(4.5, seg.length * (slow ? 0.11 : 0.08))
      );
      const rate = slow ? (cachedSlow ? 0.88 : 0.72) : 1.0;
      played = await playEncodedAudioChunk(dataUri, mySession, rate, 'english');
    } catch {
      played = false;
    }
    if (!played && !englishVoiceMuted && mySession === duckVoiceSessionId) {
      await speakBrowserFallback(seg, 'en-US', slow ? 0.68 : 0.94, mySession, 'english');
    }
  }
}

/**
 * Zero-latency English speech for rapid interactive UI clicks (Alphabet A-Z, Phonics, Speller):
 * - Uses independent English Study audio channel (never muted by Duck Voice mute!).
 * - If MP3 audio is already warm in RAM cache -> plays instantly (0ms) with duck lip-sync.
 * - Otherwise -> speaks immediately via local WebSpeech (< 20ms, zero network stall)
 *   AND silently warms the MP3 into RAM cache in the background for next click!
 */
export async function speakEnglishInstant(
  rawText: string,
  slow = false,
  accent: 'us' | 'uk' = 'us'
): Promise<void> {
  const clean = rawText
    .replace(/[`*_#>~|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean || englishVoiceMuted) return;

  stopDuckVoiceTts();
  const mySession = duckVoiceSessionId;
  activeAudioChannel = 'english';
  const cacheKey = `en:norm:${clean.toLowerCase()}`;
  const cachedUri = getCachedTtsSync(cacheKey);

  if (cachedUri && accent === 'us') {
    appState.speechLipSyncTimer = Math.max(
      appState.speechLipSyncTimer,
      Math.max(0.5, clean.length * (slow ? 0.1 : 0.075))
    );
    const ok = await playEncodedAudioChunk(cachedUri, mySession, slow ? 0.72 : 1.0, 'english');
    if (ok || mySession !== duckVoiceSessionId) return;
  }

  // Warm network MP3 in background without blocking this click!
  if (!cachedUri && accent === 'us') {
    void fetchTtsWithCache(cacheKey, () =>
      invoke<string>('fetch_english_tts_audio', { text: clean, slow: false })
    ).catch(() => {});
  }

  const lang: 'en-US' | 'en-GB' = accent === 'uk' ? 'en-GB' : 'en-US';
  await speakBrowserFallback(clean, lang, slow ? 0.66 : 0.95, mySession, 'english');
}

/**
 * Silently pre-warms short English TTS clips into RAM cache in small concurrent batches
 * so clicking any of the 26 alphabet letters plays studio MP3 audio in 0ms.
 */
export function prefetchEnglishTtsBatch(texts: string[], concurrency = 3): void {
  if (typeof window === 'undefined') return;
  // Also pre-warm browser speechSynthesis voice list once
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.getVoices();
    } catch { }
  }
  const queue = Array.from(
    new Set(
      texts
        .map((t) => t.trim())
        .filter((t) => t.length > 0 && !getCachedTtsSync(`en:norm:${t.toLowerCase()}`))
    )
  );
  if (queue.length === 0) return;

  let cursor = 0;
  const worker = async () => {
    while (cursor < queue.length) {
      const seg = queue[cursor++];
      const key = `en:norm:${seg.toLowerCase()}`;
      if (getCachedTtsSync(key)) continue;
      try {
        await fetchTtsWithCache(key, () =>
          invoke<string>('fetch_english_tts_audio', { text: seg, slow: false })
        );
      } catch {
        // ignore network hiccup; instant WebSpeech fallback handles it seamlessly
      }
    }
  };

  const workerCount = Math.min(concurrency, queue.length);
  for (let i = 0; i < workerCount; i++) {
    void worker();
  }
}
