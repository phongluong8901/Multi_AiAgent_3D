import { appState } from './state';
import type { WinRect } from './types';
import {
  isMicroDuckRlReady,
  setRlCommand,
  setRlPolicy,
} from '../physics/microduckRlEngine';
import { isRlArena3dActive } from './microduckRlArena3d';
import { spawnParticles } from './particles';
import { playHappyChirpSound } from './soundFx';

export type ContextCompanionMode =
  | 'normal'
  | 'quiet_meeting'
  | 'quiet_fullscreen'
  | 'dev_workspace';

export interface ContextClassification {
  mode: ContextCompanionMode;
  label: string;
}

const MEETING_RE =
  /\b(zoom(\s+meeting|\s+workplace)?|google\s+meet|meet\.google|microsoft\s+teams|teams\.exe|discord|webex|obs64|obs\s+studio|skype|zalo\s+call|messenger\s+call|loom)\b/i;

const DEV_WORKSPACE_RE =
  /\b(visual\s+studio\s+code|code\.exe|cursor(\.exe)?|windsurf|antigravity|intellij|pycharm|webstorm|rider|clion|windows\s+terminal|windowsterminal|powershell|pwsh|cmd\.exe|wt\.exe|wezterm|alacritty|neovim)\b/i;

const FULLSCREEN_GAME_RE =
  /\b(valorant|league\s+of\s+legends|counter-strike|cs2|dota\s*2|genshin|honkai|elden\s+ring|cyberpunk|steam|epic\s+games|minecraft|roblox|fc\s*2[456]|fifa|pubg|apex\s+legends|overwatch|wuthering\s+waves|black\s+myth)\b/i;

const PASS_OUTPUT_RE =
  /\b(\d+\s+passed|test\s+result:\s*ok|finished\s+`?(dev|release)`?\s+profile|built\s+in\s+\d|all\s+tests\s+passed|pytest.*passed|cargo\s+check.*exit\s*0)\b/i;

export function classifyActiveWindowContext(
  win: Pick<WinRect, 'title' | 'process_name' | 'x' | 'y' | 'width' | 'height' | 'is_maximized'> | null,
  screenW: number,
  screenH: number
): ContextClassification {
  if (!win) {
    return { mode: 'normal', label: 'Desktop' };
  }
  const combined = `${win.title || ''} ${win.process_name || ''}`.trim();
  if (!combined) {
    return { mode: 'normal', label: 'Desktop' };
  }

  if (MEETING_RE.test(combined)) {
    return { mode: 'quiet_meeting', label: win.title || win.process_name || 'Cuộc họp' };
  }

  const isDev = DEV_WORKSPACE_RE.test(combined);
  if (FULLSCREEN_GAME_RE.test(combined)) {
    return { mode: 'quiet_fullscreen', label: win.title || win.process_name || 'Game' };
  }

  const coversFullScreen =
    screenW > 0 &&
    screenH > 0 &&
    win.x <= 4 &&
    win.y <= 4 &&
    win.width >= screenW - 6 &&
    win.height >= screenH - 6 &&
    !win.is_maximized;

  if (coversFullScreen && !isDev) {
    return { mode: 'quiet_fullscreen', label: win.title || win.process_name || 'Fullscreen' };
  }

  if (isDev) {
    return { mode: 'dev_workspace', label: win.title || win.process_name || 'IDE / Terminal' };
  }

  return { mode: 'normal', label: win.title || 'Desktop' };
}

let pollTimer: number | null = null;
let candidateMode: ContextCompanionMode = 'normal';
let candidateStreak = 0;
let savedAutoRoamBeforeQuiet: boolean | null = null;
let lastCheerAtMs = 0;
let speakCb: ((text: string) => void) | null = null;

export function registerContextCompanionSpeakCallback(cb: (text: string) => void) {
  speakCb = cb;
}

export function setProactiveContextEnabled(enabled: boolean) {
  appState.proactiveContextEnabled = enabled;
  localStorage.setItem('mate_proactive_context_enabled', enabled ? 'true' : 'false');
  if (!enabled && appState.quietCompanionMode) {
    leaveQuietMode();
  }
}

function enterQuietMode(mode: 'quiet_meeting' | 'quiet_fullscreen', label: string) {
  appState.activeContextMode = mode;
  appState.quietCompanionMode = true;
  if (savedAutoRoamBeforeQuiet === null) {
    savedAutoRoamBeforeQuiet = appState.autoRoamEnabled;
  }
  appState.autoRoamEnabled = false;
  appState.velX = 0;

  // Sit neatly & quietly if not currently dragged or inside an interactive arena
  if (!isRlArena3dActive() && (appState.state === 'IDLE' || appState.state === 'WALKING')) {
    if (appState.builtinModelType === 'microduck' && appState.microduckRlMode && isMicroDuckRlReady()) {
      setRlPolicy('sitstand', { sitFlag: 1, autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({ vx: 0, vy: 0, wz: 0 });
    } else {
      appState.setState('SITTING_WINDOW');
    }
  }

  window.dispatchEvent(
    new CustomEvent('duck-context-mode-changed', {
      detail: { mode, quiet: true, label },
    })
  );
  console.info(`[CONTEXT] Quiet Companion Mode ON (${mode}: ${label})`);
}

function leaveQuietMode() {
  appState.quietCompanionMode = false;
  if (savedAutoRoamBeforeQuiet !== null) {
    appState.autoRoamEnabled = savedAutoRoamBeforeQuiet;
    savedAutoRoamBeforeQuiet = null;
  }
  if (!isRlArena3dActive() && appState.builtinModelType === 'microduck' && appState.microduckRlMode && isMicroDuckRlReady()) {
    setRlPolicy('sitstand', { sitFlag: 0, autoReturnPolicy: 'stand', durationSec: 2.2 });
  } else if (appState.state === 'SITTING_WINDOW' && appState.attachedWindowHwnd === null) {
    appState.setState('IDLE');
  }
}

export function celebrateDevSuccess(summary?: string) {
  if (!appState.proactiveContextEnabled || appState.quietCompanionMode) return;
  const now = Date.now();
  if (now - lastCheerAtMs < 12000) return;
  lastCheerAtMs = now;

  appState.setExpression('happy', 3.2);
  appState.changeMood(4);
  spawnParticles(appState.posX, appState.posY - 58, 12, 0x34d399);
  playHappyChirpSound(appState.posX);

  window.dispatchEvent(
    new CustomEvent('duck-play-clip-request', {
      detail: { clip: 'happy_wiggle', reason: 'dev_pass' },
    })
  );

  if (summary && speakCb && !appState.isBubbleVisible) {
    speakCb(`[CONTEXT] ${summary}`);
  }
}

export function evaluateProactiveContextTick() {
  if (!appState.proactiveContextEnabled) return;

  const activeWin =
    appState.activeWindowHwnd !== null
      ? appState.openWindows.find((w) => w.hwnd === appState.activeWindowHwnd) || null
      : null;

  const screenW = window.screen?.width || appState.W || 1920;
  const screenH = window.screen?.height || appState.H || 1080;
  const result = classifyActiveWindowContext(activeWin, screenW, screenH);

  if (result.mode === candidateMode) {
    candidateStreak++;
  } else {
    candidateMode = result.mode;
    candidateStreak = 1;
  }

  // Require 2 consecutive ticks (~5s) to avoid Alt-Tab flicker
  if (candidateStreak < 2 || result.mode === appState.activeContextMode) {
    return;
  }

  const prevMode = appState.activeContextMode;
  const wasQuiet = prevMode === 'quiet_meeting' || prevMode === 'quiet_fullscreen';
  const nextQuiet = result.mode === 'quiet_meeting' || result.mode === 'quiet_fullscreen';

  if (nextQuiet) {
    enterQuietMode(result.mode as 'quiet_meeting' | 'quiet_fullscreen', result.label);
    return;
  }

  if (wasQuiet) {
    leaveQuietMode();
  }

  appState.activeContextMode = result.mode;
  window.dispatchEvent(
    new CustomEvent('duck-context-mode-changed', {
      detail: { mode: result.mode, quiet: false, label: result.label },
    })
  );
  console.info(`[CONTEXT] Active mode -> ${result.mode} (${result.label})`);
}

export function initProactiveContextCompanion() {
  if (pollTimer !== null) return;
  pollTimer = window.setInterval(() => {
    if (!document.hidden) {
      evaluateProactiveContextTick();
    }
  }, 2500);

  // Listen to explicit dev/build celebration events or tool output events
  window.addEventListener('duck-dev-celebrate', (ev: Event) => {
    const detail = (ev as CustomEvent<{ summary?: string }>).detail;
    celebrateDevSuccess(detail?.summary);
  });

  window.addEventListener('duck-ws-tool-result', (ev: Event) => {
    const detail = (ev as CustomEvent<{ output?: string; ok?: boolean }>).detail;
    if (detail?.ok && detail.output && PASS_OUTPUT_RE.test(detail.output)) {
      celebrateDevSuccess('Build / Test pass rồi, tuyệt vời!');
    }
  });
}
