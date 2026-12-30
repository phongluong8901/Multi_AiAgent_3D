import { invoke } from '@tauri-apps/api/core';
import { approvalTargets, localAgentMessages, localClockReply, mergeToolCalls, planChatTurn, toolTarget, TurnEvidence } from './chatTurn';
import { classifyIssue, routerFailure, toolSource } from '../core/chatDiagnostics';
import { hasPendingTurn, runWorkspaceTurn } from '../core/workspaceSession';
import { listen } from '@tauri-apps/api/event';
import {
  clearSpeechMessage,
  clearStickyNotes,
  openFileAnalyticsDashboard,
  pinStickyNote,
  renderDashboardAiSummary,
  setBubbleThinkingState,
  setFileDragHoverMode,
  setStreamSpeechText,
  speakVietnameseTts,
  startCustomTimer,
  stopCustomTimer,
  toggleBubbleVisibility,
  toggleEdgePeekMode,
  toggleMiniScreenPanel,
  toggleStickyNotesWidget,
  toggleTarotModal,
} from '../frontend/ui';
import { appState } from '../core/state';
import {
  fireAnimationTrigger,
  getClipById,
  playRandomClipFromDeck,
  previewClip,
  stopAllThinkingClips,
} from '../core/animationBinder';
import { syncChatPushToCloud } from './toolForgeBridge';
import {
  broadcastMobileFullText,
  broadcastMobilePhase,
  broadcastMobileStreamDone,
} from './mobileStreamBridge';
import {
  buildContextualDesktopPrompt,
  buildNativeToolDecls,
} from './assistantToolHelpers';
import {
  isParallelSafeTool,
  repairToolArgs,
  ToolCircuitBreaker,
} from './reactGuards';
import {
  buildPinnedFilesPromptContext,
  clearPinnedChatFiles,
  formatPinnedFilesChatTag,
  getPinnedAnalyses,
  getPinnedChatFiles,
  getPrimaryPinnedFile,
  pinFileToChatBar,
} from '../frontend/features/pinnedChatFiles';
type ContextCompactorMod = typeof import('./contextCompactor');
let _contextCompactorMod: ContextCompactorMod | null = null;
let _contextCompactorPromise: Promise<ContextCompactorMod> | null = null;
function loadContextCompactor(): Promise<ContextCompactorMod> {
  if (_contextCompactorMod) return Promise.resolve(_contextCompactorMod);
  if (!_contextCompactorPromise) {
    _contextCompactorPromise = import('./contextCompactor').then((m) => {
      _contextCompactorMod = m;
      return m;
    });
  }
  return _contextCompactorPromise;
}
import type { LiveWebBuilderDeps } from './liveWebBuilder';
type EnglishCoachRunnerModule = typeof import('./englishCoachRunner');
type EnglishCoachRunner = ReturnType<EnglishCoachRunnerModule['createEnglishCoachRunner']>;
type EnglishVocabItemType = ReturnType<EnglishCoachRunner['getCurrentEnglishVocabItem']>;
let _englishCoachInstance: EnglishCoachRunner | null = null;
let _englishCoachPromise: Promise<EnglishCoachRunner> | null = null;
let _pendingEnglishVocabItem: EnglishVocabItemType = null;
let _hasPendingEnglishVocabItem = false;

function getEnglishCoach(): Promise<EnglishCoachRunner> {
  if (_englishCoachInstance) return Promise.resolve(_englishCoachInstance);
  if (!_englishCoachPromise) {
    _englishCoachPromise = import('./englishCoachRunner').then((m) => {
      const inst = m.createEnglishCoachRunner({
        speak,
        pushDashboardAlert,
        scheduleScanIdleReset,
        runWithToolAnim,
        isOllamaOnline: () => isOllamaOnline,
        getGeminiApiKey: () => geminiApiKey,
        askHybridLlm,
      });
      if (_hasPendingEnglishVocabItem) {
        inst.setCurrentEnglishVocabItem(_pendingEnglishVocabItem);
      }
      _englishCoachInstance = inst;
      return inst;
    });
  }
  return _englishCoachPromise;
}
type HeuristicRouterModule = typeof import('./heuristicCommandRouter');
type HeuristicCommandRouter = ReturnType<HeuristicRouterModule['createHeuristicCommandRouter']>;
let _heuristicRouterModulePromise: Promise<HeuristicRouterModule> | null = null;
function loadHeuristicRouterModule(): Promise<HeuristicRouterModule> {
  if (!_heuristicRouterModulePromise) {
    _heuristicRouterModulePromise = import('./heuristicCommandRouter');
  }
  return _heuristicRouterModulePromise;
}
import {
  applyWeatherAccessory,
  checkPostRainRainbowTransition,
  createTelemetryRunner,
  formatBitcoinSummary,
  mapCustomWeatherToEffectMode,
  pushDashboardAlert,
  resolveWeatherModeFromInfo,
  syncWeatherUiAndTriggerEvent,
  updateAppMetricsDashboard,
  updateBitcoinDashboard,
} from './telemetryRunnerBridge';
export {
  mapCustomWeatherToEffectMode,
  pushDashboardAlert,
  updateAppMetricsDashboard,
};
import {
  parseAiToolCalls,
  ToolCallItem,
} from './assistantPrompts';
import {
  isQuestionOrMetaDiscussion,
  parseAccessoryCommand,
  parseClipboardCommand,
  parseDeepSystemCommand,
  parseDesktopIconCommand,
  parseMapCommand,
  parseMapPoiCommand,
  parseProcessCommand,
  parseStickyNoteCommand,
  parseTimerCommand,
  parseWebSearchCommand,
  parseWorkspaceCommand,
} from './commandParsers';

export { parseAiToolCalls };
export type { ToolCallItem };

const approvedHighRiskToolsSession = new Set<string>();

function isHighRiskToolCall(toolName: string, riskLevel?: string): boolean {
  const rk = (riskLevel || '').toLowerCase();
  if (rk === 'high') return true;
  return /(?:^|__|_)(?:delete_file|remove_file|rm_|kill_process|run_command|exec_shell|send_email|gmail_send|shutdown|reboot|format_)/i.test(
    toolName
  );
}

function requestHighRiskToolApproval(
  toolName: string,
  args: Record<string, unknown>,
  riskLevel: string
): Promise<'once' | 'session' | 'deny'> {
  if (approvedHighRiskToolsSession.has(toolName)) {
    return Promise.resolve('session');
  }
  const requestId = `apr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return new Promise<'once' | 'session' | 'deny'>((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener('duck-ws-tool-approval-decision', onDecision);
      resolve('deny');
    }, 60_000);

    const onDecision = (ev: Event) => {
      const det = (ev as CustomEvent<{ requestId?: string; decision?: 'once' | 'session' | 'deny' }>).detail;
      if (!det || det.requestId !== requestId) return;
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener('duck-ws-tool-approval-decision', onDecision);
      const dec = det.decision === 'once' || det.decision === 'session' ? det.decision : 'deny';
      resolve(dec);
    };

    window.addEventListener('duck-ws-tool-approval-decision', onDecision);
    window.dispatchEvent(
      new CustomEvent('duck-ws-tool-approval', {
        detail: {
          requestId,
          toolName,
          args,
          riskLevel: riskLevel || 'high',
        },
      })
    );
  });
}

let activeToolAnimDepth = 0;

async function runWithToolAnim<T>(
  toolKey: string,
  fn: () => Promise<T>,
  isOk?: (res: T) => boolean
): Promise<T> {
  const ownTrigger = activeToolAnimDepth === 0;
  if (ownTrigger) {
    fireAnimationTrigger('tool', toolKey, 'start');
    setBubbleThinkingState(true, `[TOOL: ${toolKey.toUpperCase()}] Đang thực thi...`);
  }
  activeToolAnimDepth++;
  let ok = false;
  try {
    const res = await fn();
    ok = isOk ? isOk(res) : true;
    return res;
  } catch (err) {
    ok = false;
    throw err;
  } finally {
    activeToolAnimDepth = Math.max(0, activeToolAnimDepth - 1);
    if (ownTrigger) {
      if (!isStreamingActive) setBubbleThinkingState(false);
      fireAnimationTrigger('tool', toolKey, ok ? 'success' : 'error');
    }
  }
}

function scheduleScanIdleReset(delayMs = 1800) {
  window.setTimeout(() => {
    if (appState.state === 'SCANNING') {
      appState.setState(appState.attachedWindowHwnd !== null ? 'SITTING_WINDOW' : 'IDLE');
    }
  }, delayMs);
}

const telemetryTtlCache = new Map<string, { ts: number; value: unknown }>();
const TELEMETRY_CACHE_TTL_MS = 15_000;

async function invokeCachedTelemetry<T>(
  cacheKey: string,
  command: string,
  bypassCache = false
): Promise<T> {
  const now = Date.now();
  const cached = telemetryTtlCache.get(cacheKey);
  if (!bypassCache && cached && now - cached.ts < TELEMETRY_CACHE_TTL_MS) {
    return cached.value as T;
  }
  const fresh = await invoke<T>(command);
  telemetryTtlCache.set(cacheKey, { ts: now, value: fresh });
  return fresh;
}
import {
  show3DRadar,
  showFishingRod,
  spawnBlackHole,
  spawnParticles,
  spawnScanEffect,
  spawnShockwave,
  triggerRandomSpecial3DEffect,
} from '../core/particles';
import {
  BitcoinInfo,
  BrowserInsights,
  ChatEntry,
  ClipboardHistoryEntry,
  CognitiveContextBundle,
  HardwareInfo,
  IngestedFileAnalysis,
  LiveWebAppRecord,
  LongMemoryEntry,
  MacroEntry,
  MemoryInsights,
  NewsArticleItem,
  OcrResultInfo,
  OllamaMessage,
  PackExecResult,
  PackRouteResult,
  RichToolTraceItem,
  RichTurnMeta,
  RouterAgentResponse,
  RouterChatResponse,
  RouterToolCall,
  RouterToolDecl,
  ScheduledNoteEntry,
  WeatherEffectMode,
  WeatherInfo,
} from '../core/types';
import {
  getResolvedWeatherSummary,
} from '../core/weather3dBridge';
import {
  playCastRodSound,
  playSuccessChimeSound,
} from '../core/soundFx';
import {
  arrangeDesktopWindows,
  findTargetWindow,
  performWindowAction,
  startPhysicalPush,
  startPhysicalResize,
} from '../physics/windowInteract';
import {
  arrangeDesktopIcons,
  startDragDesktopIcon,
} from '../physics/desktopIconInteract';
import {
  AccessoryType,
  equipAccessory3D,
  getCostumeSignatureByAccessory,
} from '../characters/accessories3d';
import {
  clearTemporaryAccessoryTimer,
  triggerGooseMischiefMode,
  triggerManualBeatDance,
  triggerTerritoryDefenseMode,
} from '../core/rhythmAndGoose';
import {
  triggerBackflip,
  triggerBlackHoleTeleport,
  triggerClimbWindow,
  triggerDuckRadarScan,
  triggerDuckSleepMode,
  triggerDuckWheelRoll,
  triggerExploreInsideWindow,
  triggerInteractInsideWindow,
  triggerJumpToWindow,
  triggerSpawnRandomFood,
  triggerSpin,
  triggerStartSwimming,
  triggerStopSwimming,
  triggerWindowSwing,
  triggerWindowPaperCrash,
  triggerHulkRageMode,
} from '../physics/physics';
import { clearCachedVrm } from '../characters/vrmManager';
import {
  createDetailedAnimeCharacter,
  createMicroDuckCharacter,
} from '../characters/characterRig';
import {
  appendChatMessage,
  hideSuggestionButtons,
  showSuggestionButtons,
  showTelemetrySection,
} from '../frontend/ui';
import { isP2pSessionActive } from '../core/p2pArenaBridge';
import {
  buildCustomSkillsPromptBlock,
  detectToolForgeRequestIntent,
  executeSavedSkillWithSelfHeal,
  extractArgsWithLocalLlmIfAvailable,
  extractChatContactAndMessage,
  forgeNewToolFromRequest,
  getCachedCustomSkills,
  isSendChatSkill,
  matchSavedSkillForUserText,
  refreshCustomSkills,
  registerToolForgeContext,
  validateSendChatSkillArgs,
} from './toolForgeBridge';
import { fetchNotificationHistory } from './notificationService';

let speakCb: ((msg: string) => void) | null = null;
let danceCb: (() => void) | null = null;

export function registerAssistantCallbacks(
  onSpeak: (msg: string) => void,
  onDance: () => void
) {
  speakCb = onSpeak;
  danceCb = onDance;
}

function speak(msg: string) {
  if (speakCb) {
    speakCb(msg);
  }
}

export type LlmRouteMode = 'auto' | 'gemini' | 'local';

export let ollamaModel = localStorage.getItem('mate_ollama_model') || 'qwen2.5:1.5b';
export let geminiApiKey = '';
localStorage.removeItem('mate_gemini_api_key');
const rawGeminiModel = localStorage.getItem('mate_gemini_model') || '';
function normalizeGeminiModel(value: string) {
  const name = value.trim();
  return !name || ['gemini-2.0-flash', 'gemini-3.5-flash'].includes(name)
    ? 'gemini-3.6-flash' : name;
}
export let geminiModel = normalizeGeminiModel(rawGeminiModel);
if (rawGeminiModel !== geminiModel) localStorage.setItem('mate_gemini_model', geminiModel);
const savedLlmRoute = localStorage.getItem('mate_llm_route_mode');
export let llmRouteMode: LlmRouteMode =
  savedLlmRoute === 'gemini' ? 'gemini' : 'auto';
localStorage.removeItem('mate_colab_model');
export let autoCheckEnabled = localStorage.getItem('mate_autocheck') !== 'false';
export let cpuAlertPct = Number(localStorage.getItem('mate_alert_cpu_pct') || '85') || 85;
export let ramAlertGb = Number(localStorage.getItem('mate_alert_ram_gb') || '12') || 12;

let isOllamaOnline = false;
let isBusy = false;
let activeTurnSeq = 0;
let activeTurnAbortReject: ((reason?: unknown) => void) | null = null;
let activeCloudStreamId = 'live';
let webStreamTimerRef: number | null = null;
let skipNextCloudUserPush = false;

function emitTurnStatus(phase: string, detail: string) {
  window.dispatchEvent(
    new CustomEvent('duck-ws-turn-status', { detail: { phase, detail } })
  );
  broadcastMobilePhase(activeCloudStreamId, phase, detail);
}

let lastLlmActivity = 0;

function raceWithTimeoutAndAbort<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
  turnId: number,
  watchStream = false
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (turnId !== activeTurnSeq) {
      reject(new Error('USER_ABORTED'));
      return;
    }
    // The timeout is an inactivity limit for interactive chat. A healthy
    // stream or a fresh API attempt must not be cut off by an earlier one.
    if (watchStream) lastLlmActivity = performance.now();
    const checkTimeout = () => {
      const remaining = timeoutMs - (performance.now() - lastLlmActivity);
      if (watchStream && remaining > 0 && turnId === activeTurnSeq) {
        timer = window.setTimeout(checkTimeout, remaining);
        return;
      }
      if (turnId === activeTurnSeq) void invoke('router_cancel_active_turn').catch(() => { });
      reject(new Error('[TIMEOUT] Quá thời gian chờ khi ' + label + '.'));
    };
    let timer = window.setTimeout(checkTimeout, timeoutMs);

    const prevAbort = activeTurnAbortReject;
    activeTurnAbortReject = (reason?: unknown) => {
      window.clearTimeout(timer);
      prevAbort?.(reason);
      reject(reason instanceof Error ? reason : new Error('USER_ABORTED'));
    };

    promise.then(
      (val) => {
        window.clearTimeout(timer);
        if (turnId !== activeTurnSeq) {
          reject(new Error('USER_ABORTED'));
        } else {
          resolve(val);
        }
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

window.addEventListener('duck-ws-abort-turn', () => {
  void invoke('router_cancel_active_turn').catch(() => { });
  if (!isBusy) return;
  activeTurnSeq += 1;
  const rej = activeTurnAbortReject;
  activeTurnAbortReject = null;
  rej?.(new Error('USER_ABORTED'));
});
export let routerHealthyCount = 0;
export let lastRouterEndpointLabel = '';
const executedToolsThisTurn: string[] = [];
const richTraceThisTurn: RichToolTraceItem[] = [];
const createdImagesThisTurn: string[] = [];

window.addEventListener('duck-9router-updated', (ev: Event) => {
  const custom = ev as CustomEvent<{ healthy?: number }>;
  if (typeof custom.detail?.healthy === 'number') {
    routerHealthyCount = custom.detail.healthy;
    updateLlmBadge(isOllamaOnline);
  }
});

export function isAssistantBusy(): boolean {
  return isBusy;
}
let lastBtcPrice: number | null = null;
let lastHwAlertAt = 0;
let proactiveStep = 0;

const chatHistory: OllamaMessage[] = [];
let sessionRollingSummary = '';
let historyVersion = 0;
let currentWorkspaceId: string | undefined;

window.addEventListener('duck-ws-session-changed', (ev: Event) => {
  const det = (
    ev as CustomEvent<{
      sessionId?: string;
      messages?: Array<{ role?: string; content?: string }>;
    }>
  ).detail;
  historyVersion++;
  if (currentWorkspaceId !== det?.sessionId) approvedHighRiskToolsSession.clear();
  currentWorkspaceId = det?.sessionId;
  chatHistory.length = 0;
  sessionRollingSummary = '';
  if (Array.isArray(det?.messages)) {
    for (const m of det.messages.slice(-30)) {
      if ((m.role === 'user' || m.role === 'assistant') && m.content) {
        chatHistory.push({ role: m.role, content: m.content });
      }
    }
  }
});

window.addEventListener('duck-ws-compact-context', () => {
  const keepRecent = 6;
  if (chatHistory.length > keepRecent) {
    const older = chatHistory.splice(0, chatHistory.length - keepRecent);
    if (_contextCompactorMod) {
      sessionRollingSummary = _contextCompactorMod.compactOverflowTurnsToSummary(
        sessionRollingSummary,
        older
      );
    } else {
      const version = historyVersion;
      void loadContextCompactor().then((m) => {
        if (version !== historyVersion) return;
        sessionRollingSummary = m.compactOverflowTurnsToSummary(sessionRollingSummary, older);
      });
    }
  }
  const chars =
    sessionRollingSummary.length +
    chatHistory.reduce((acc, m) => acc + (m.content?.length || 0), 0);
  window.dispatchEvent(
    new CustomEvent('duck-ws-context-compacted', {
      detail: { chars, msgCount: chatHistory.length },
    })
  );
  speak(
    `[CONTEXT] Đã tóm tắt gọn lịch sử hội thoại, giữ lại ${chatHistory.length} tin gần nhất (~${Math.ceil(chars / 3.8)} tokens).`
  );
});

window.addEventListener('duck-ws-retry-alt-route', (ev: Event) => {
  const { prompt, previousEndpoint } = (ev as CustomEvent<{ prompt?: string; previousEndpoint?: string }>).detail || {};
  if (!prompt?.trim() || isBusy) return;
  void chatWithLocalLlm(prompt.trim(), { avoidEndpoint: previousEndpoint });
});

export function setOllamaModel(model: string) {
  const cleaned = model.trim() || 'qwen2.5:1.5b';
  ollamaModel = cleaned;
  localStorage.setItem('mate_ollama_model', cleaned);
  void refreshLlmStatus();
}

export function setGeminiApiKey(key: string, persistToEnv = false) {
  const cleaned = key.trim();
  geminiApiKey = cleaned;
  localStorage.removeItem('mate_gemini_api_key');
  const el = document.getElementById('input-gemini-key') as HTMLInputElement | null;
  if (el && el.value !== cleaned) el.value = cleaned;
  updateLlmBadge(isOllamaOnline);
  if (persistToEnv) {
    void invoke('save_gemini_api_key_env', { apiKey: cleaned }).catch(() => { });
  }
}

export function setGeminiModel(model: string) {
  const cleaned = normalizeGeminiModel(model);
  geminiModel = cleaned;
  localStorage.setItem('mate_gemini_model', cleaned);
  updateLlmBadge(isOllamaOnline);
}

export function setLlmRouteMode(mode: LlmRouteMode) {
  llmRouteMode = mode === 'gemini' ? 'gemini' : 'auto';
  localStorage.setItem('mate_llm_route_mode', llmRouteMode);
  updateLlmBadge(isOllamaOnline);
}

export function shouldRouteToGemini(_text: string, _heavy = false): boolean {
  // The router owns the authoritative pool, including keys in the vault.
  // A cached health count can be stale after startup or a cooldown.
  return true;
}

async function askHybridLlm(
  localSystemPrompt: string,
  geminiSystemPrompt: string,
  messages: OllamaMessage[],
  _preferGemini: boolean,
  thinkingBudget = 0,
  maxOutputTokens = 2048
): Promise<{ reply: string; engine: 'Gemini' | 'Local' }> {
  const turn = activeTurnSeq;
  try {
    const result = await invoke<RouterChatResponse>('ask_9router', {
      preferred: llmRouteMode === 'gemini' ? geminiModel : null, apiKey: geminiApiKey || null,
      systemPrompt: geminiSystemPrompt, messages, jsonMode: false, maxOutputTokens, thinkingBudget,
    });
    lastRouterEndpointLabel = result.endpoint_id;
    return { reply: result.reply, engine: 'Gemini' };
  } catch (err) {
    if (!isOllamaOnline || activeTurnSeq !== turn || /USER_ABORTED|ROUTER_REJECTED/.test(String(err))) throw err;
    activeStreamEngine = 'Local';
    const reply = await invoke<string>('ask_ollama_stream', {
      model: ollamaModel,
      messages: [{ role: 'system', content: localSystemPrompt }, ...messages.slice(-4)],
    });
    updateLlmBadge(true, 'Local');
    return { reply, engine: 'Local' };
  }
}

async function askHybridAgentLlm(
  localSystemPrompt: string,
  geminiSystemPrompt: string,
  messages: OllamaMessage[],
  _preferGemini: boolean,
  tools: RouterToolDecl[],
  imagePaths: string[],
  thinkingBudget = 0,
  maxOutputTokens = 2048,
  preferredOverride?: string,
  jsonMode = false,
  requestIndex?: number,
  avoidEndpoint?: string
): Promise<{
  reply: string;
  nativeToolCalls: RouterToolCall[];
  attempts?: number;
  endpoint?: string;
  latencyMs?: number;
  engine: 'Gemini' | 'Local';
  transport?: string;
}> {
  const turn = activeTurnSeq;
  try {
    // Auto leaves the default model unpinned so the router can use measured
    // latency and failure history. Respect manual models and explicit retries.
    const preferred = preferredOverride || (llmRouteMode === 'auto' && geminiModel === 'gemini-3.6-flash'
      ? null : geminiModel);
    const rRes = await invoke<RouterAgentResponse>('ask_9router_agent', {
      preferred, apiKey: geminiApiKey || null, systemPrompt: geminiSystemPrompt, messages,
      tools: tools.length ? tools : null, imagePaths: imagePaths.length ? imagePaths : null,
      maxOutputTokens, thinkingBudget: thinkingBudget > 0 ? Math.floor(thinkingBudget) : null,
      streamTokens: true, jsonMode: jsonMode || null, avoidEndpoint: avoidEndpoint || null,
    });
    lastRouterEndpointLabel = rRes.endpoint_id + ' (' + rRes.transport + ')';
    return {
      reply: rRes.reply, nativeToolCalls: rRes.tool_calls || [],
      attempts: (rRes.rotated_attempts || 0) + 1,
      endpoint: rRes.endpoint_id, latencyMs: rRes.latency_ms,
      engine: 'Gemini' as const, transport: rRes.transport,
    };
  } catch (err) {
    const exhausted = /^(?:Error: )?\[ROUTER_EXHAUSTED:(\d+)\]/.exec(String(err));
    if (!exhausted || imagePaths.length || turn !== activeTurnSeq ||
        !isStreamingActive || streamingBuffer) throw err;
    const tried = Number(exhausted[1]);
    if (!isOllamaOnline) {
      // Ollama may have started after the last network check.
      const models = await invoke<string[]>('list_ollama_models').catch(() => null);
      if (turn !== activeTurnSeq || !isStreamingActive) throw new Error('USER_ABORTED');
      if (!Array.isArray(models) || !models.length) throw err;
      isOllamaOnline = true;
      if (!models.includes(ollamaModel)) ollamaModel = models[0];
    }
    activeStreamEngine = 'Local';
    lastLlmActivity = performance.now();
    emitTurnStatus('LLM', 'Đã hết API khả dụng. Đang dùng Ollama dự phòng...');
    const localMessages = localAgentMessages(messages, requestIndex);
    const started = performance.now();
    const endpoint = 'ollama:' + ollamaModel;
    try {
      const reply = await invoke<string>('ask_ollama_stream', {
        model: ollamaModel,
        messages: [{ role: 'system', content: localSystemPrompt }, ...localMessages],
      });
      updateLlmBadge(true, 'Local');
      return { reply, nativeToolCalls: [], attempts: tried + 1, engine: 'Local', transport: 'ollama-stream',
        endpoint, latencyMs: Math.round(performance.now() - started) };
    } catch (localError) {
      streamMetrics?.router_attempts.push({
        endpoint, ms: Math.round(performance.now() - started), error: classifyIssue(String(localError)),
      });
      throw localError;
    }
  }
}

const telemetryRunner = createTelemetryRunner({
  speak,
  pushChatHistory,
  scheduleScanIdleReset,
  runWithToolAnim,
  invokeCachedTelemetry,
  getCpuAlertPct: () => cpuAlertPct,
  setCpuAlertPctVal: (v) => { cpuAlertPct = v; },
  getRamAlertGb: () => ramAlertGb,
  setRamAlertGbVal: (v) => { ramAlertGb = v; },
  setAutoCheckEnabledVal: (v) => { autoCheckEnabled = v; },
  getLastHwAlertAt: () => lastHwAlertAt,
  setLastHwAlertAt: (ts) => { lastHwAlertAt = ts; },
  setLastBtcPrice: (price) => { lastBtcPrice = price; },
  getGeminiApiKey: () => geminiApiKey,
  getGeminiModel: () => geminiModel,
  getOllamaModel: () => ollamaModel,
  setOllamaModelVal: (m) => { ollamaModel = m; },
  getLlmRouteMode: () => llmRouteMode,
  getRouterHealthyCount: () => routerHealthyCount,
  setRouterHealthyCount: (n) => { routerHealthyCount = n; },
  getLastRouterEndpointLabel: () => lastRouterEndpointLabel,
  setIsOllamaOnline: (o) => { isOllamaOnline = o; },
  getDanceCb: () => danceCb,
  updateWeatherDashboard: (w) => updateWeatherDashboard(w),
  updateStudioWeatherPreviewUi: () => updateStudioWeatherPreviewUi(),
  syncLiveWeather3D: (m, i) => syncLiveWeather3D(m, i),
  runMemoryCheck: (i) => runMemoryCheck(i),
  refreshEnglishVocabHistoryUi: () => refreshEnglishVocabHistoryUi(),
});

export const {
  setAutoCheckEnabled,
  setCpuAlertPct,
  setRamAlertGb,
  runCheckAppMetrics,
  refreshLlmStatus,
  runWeatherCheck,
  runHardwareCheck,
  runNetworkCheck,
  runBitcoinCheck,
  runGeminiVisionScreen,
  runFullDashboardScan,
} = telemetryRunner;

const {
  isHardwareOverThreshold,
  checkHardwareAlertNow,
  updateHardwareDashboard,
  updateLlmBadge,
} = telemetryRunner;

function normalizeAppName(title: string, processName?: string): string {
  const lower = title.toLowerCase();
  const proc = (processName ?? '').toLowerCase();

  const isBrowser =
    proc === 'chrome.exe' ||
    proc === 'msedge.exe' ||
    proc === 'brave.exe' ||
    proc === 'browser.exe' ||
    proc === 'firefox.exe' ||
    lower.includes('google chrome') ||
    lower.includes('microsoft edge') ||
    lower.includes('cốc cốc');

  if (isBrowser) {
    const cleaned = title
      .replace(/^\(\d+\)\s*/, '')
      .replace(
        /\s*[-—|]\s*(?:[^-—|]*[-—|]\s*)?(?:Google Chrome|Microsoft[\u200b]?\s*Edge|Brave|Cốc Cốc|Mozilla Firefox).*$/i,
        ''
      )
      .trim();

    if (lower.includes('youtube')) {
      const ytTitle = cleaned.replace(/\s*[-—|]\s*YouTube$/i, '').trim();
      if (ytTitle && ytTitle.toLowerCase() !== 'youtube') {
        return `YT: ${ytTitle.slice(0, 32)}`;
      }
      return 'YouTube';
    }

    if (
      cleaned &&
      !/^(?:new tab|tab mới|start page|trang chủ|extensions|settings)$/i.test(cleaned)
    ) {
      return `Web: ${cleaned.slice(0, 28)}`;
    }
    return proc === 'msedge.exe' ? 'Microsoft Edge' : 'Google Chrome';
  }

  if (lower.includes('youtube')) return 'YouTube';
  if (proc === 'code.exe' || lower.includes('visual studio code') || lower.includes('vs code')) {
    return 'VS Code';
  }
  if (proc === 'antigravity.exe' || lower.includes('antigravity')) return 'Antigravity';
  if (proc === 'explorer.exe' || lower.includes('explorer')) return 'File Explorer';
  if (
    proc === 'windowsterminal.exe' ||
    proc === 'powershell.exe' ||
    proc === 'cmd.exe' ||
    lower.includes('powershell') ||
    lower.includes('terminal')
  ) {
    return 'Terminal';
  }
  if (proc === 'discord.exe' || lower.includes('discord')) return 'Discord';
  if (proc === 'zalo.exe' || lower.includes('zalo')) return 'Zalo';
  if (proc) return proc.replace(/\.exe$/i, '');
  return title.slice(0, 26);
}

function updateMemoryDashboard(ins: MemoryInsights) {
  const chatsEl = document.getElementById('dash-mem-chats');
  const profileEl = document.getElementById('dash-mem-profile');
  const appsEl = document.getElementById('dash-mem-apps');
  const summaryEl = document.getElementById('dash-mem-summary');

  if (chatsEl) {
    chatsEl.textContent = ins.db_ready ? `${ins.total_chat_count} tin lưu` : 'DB lỗi';
  }
  if (profileEl) {
    profileEl.innerHTML = '';
    if (ins.profile_facts.length === 0) {
      profileEl.textContent = 'Chưa học được thông tin cá nhân (hãy thử giới thiệu tên hoặc sở thích!).';
    } else {
      for (const f of ins.profile_facts) {
        const row = document.createElement('div');
        row.style.cssText =
          'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 0;border-bottom:1px solid rgba(148,163,184,0.12);';

        const txt = document.createElement('span');
        txt.style.cssText = 'font-size:11px;color:#e2e8f0;word-break:break-word;';
        txt.textContent = `${f.key}: ${f.value}`;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.title = `Xóa "${f.key}"`;
        delBtn.textContent = 'X';
        delBtn.style.cssText =
          'flex-shrink:0;width:18px;height:18px;border-radius:4px;border:1px solid rgba(248,113,113,0.35);background:rgba(248,113,113,0.12);color:#fca5a5;font-size:10px;cursor:pointer;line-height:1;';
        delBtn.addEventListener('click', () => {
          void invoke('memory_delete_profile', { key: f.key })
            .then(() => {
              if (f.key === 'Quy tắc cửa sổ') {
                appState.windowInteractEnabled = true;
                syncCheckbox('chk-win-interact', true);
              } else if (f.key === 'Quy tắc chủ động') {
                setAutoCheckEnabled(true);
                syncCheckbox('chk-autocheck', true);
              }
              void runMemoryCheck(false);
            })
            .catch(() => { });
        });

        row.appendChild(txt);
        row.appendChild(delBtn);
        profileEl.appendChild(row);
      }
    }
  }
  if (appsEl) {
    if (ins.top_apps_today.length === 0) {
      appsEl.textContent = 'Đang thu thập thói quen sử dụng cửa sổ...';
    } else {
      appsEl.textContent = ins.top_apps_today
        .map((a) => `${a.app_title} (${Math.max(1, Math.round(a.total_sec / 60))}p)`)
        .join(', ');
    }
  }
  if (summaryEl) {
    void invoke<string | null>('memory_get_daily_summary')
      .then((sum) => {
        if (sum && summaryEl) {
          summaryEl.textContent = sum;
        }
      })
      .catch(() => { });
  }
}

export async function runMemoryCheck(interactive = true): Promise<MemoryInsights | null> {
  if (interactive) {
    appState.setState('SCANNING');
    spawnScanEffect(appState.posX, appState.posY);
  }
  try {
    const hour = new Date().getHours();
    const ins = await invoke<MemoryInsights>('memory_get_insights', { currentHour: hour });
    updateMemoryDashboard(ins);
    if (interactive) {
      showTelemetrySection('memory');
      const topStr =
        ins.top_apps_today.length > 0
          ? `Hôm nay bạn dùng nhiều nhất: ${ins.top_apps_today[0].app_title} (${Math.max(1, Math.round(ins.top_apps_today[0].total_sec / 60))} phút).`
          : 'Tớ đang bắt đầu ghi nhớ thói quen dùng máy của bạn.';
      speak(`[TRÍ NHỚ SQLITE] Đã nhớ ${ins.profile_facts.length} sở thích & ${ins.total_chat_count} tin nhắn. ${topStr}`);
    }
    return ins;
  } catch {
    return null;
  }
}

export async function runBrowserHistoryCheck(interactive = true): Promise<BrowserInsights | null> {
  if (interactive) {
    appState.setState('SCANNING');
    spawnScanEffect(appState.posX, appState.posY);
  }
  try {
    const bh = await invoke<BrowserInsights>('memory_scan_browser_history');
    const appsEl = document.getElementById('dash-mem-apps');
    if (appsEl && (bh.top_youtube.length > 0 || bh.top_sites.length > 0)) {
      const ytStr = bh.top_youtube
        .slice(0, 2)
        .map((y) => `${y.title.slice(0, 24)} (${y.visit_count}x)`)
        .join(', ');
      const webStr = bh.top_sites
        .slice(0, 2)
        .map((s) => `${s.title.slice(0, 20)} (${s.visit_count}x)`)
        .join(', ');
      const existing = appsEl.textContent || '';
      const browserNote = `[${bh.browser_name}] YT: ${ytStr || 'trống'} | Web: ${webStr || 'trống'}`;
      if (!existing.includes(`[${bh.browser_name}]`)) {
        appsEl.textContent = existing ? `${existing}\n${browserNote}` : browserNote;
      }
    }

    if (interactive) {
      showTelemetrySection('memory');
      const topYt = bh.top_youtube[0];
      const topSite = bh.top_sites[0];
      if (topYt) {
        const cleanTitle = topYt.title.replace(/\s*[-—|]\s*YouTube$/i, '').trim();
        speak(
          `[${bh.browser_name}] Bạn hay nghe/xem "${cleanTitle}" (${topYt.visit_count} lượt)${topSite ? ` và hay vào "${topSite.title.slice(0, 24)}"` : ''
          }. Bấm "Đồng ý" để mở ngay video/kênh này nhé!`
        );
        showSuggestionButtons(
          () => {
            appState.setExpression('happy', 3.0);
            void runPcOpen(topYt.url, cleanTitle);
          },
          () => {
            if (topSite) {
              void runPcOpen(topSite.url, topSite.title.slice(0, 24));
            } else {
              speak('Okela, khi nào muốn mở hãy bảo tớ nhé!');
            }
          }
        );
      } else if (topSite) {
        speak(
          `[${bh.browser_name}] Trang bạn hay vào nhất là "${topSite.title.slice(0, 28)}" (${topSite.visit_count} lượt). Muốn mở luôn không?`
        );
        showSuggestionButtons(
          () => void runPcOpen(topSite.url, topSite.title.slice(0, 24)),
          () => speak('Okela, khi nào cần hãy gọi tớ nhé!')
        );
      } else {
        speak(`[${bh.browser_name}] Đã quét xong lịch sử web nhưng chưa có lượt truy cập nổi bật.`);
      }
    }
    return bh;
  } catch (err) {
    if (interactive) {
      speak(`[TRÌNH DUYỆT] Không đọc được History (${String(err)}), tớ vẫn đang theo dõi tab Chrome/Edge theo thời gian thực nhé.`);
    }
    return null;
  }
}

export async function refreshLongMemoryUi(): Promise<LongMemoryEntry[]> {
  try {
    const list = await invoke<LongMemoryEntry[]>('long_memory_list');
    const personaInput = document.getElementById('lm-persona-input') as HTMLTextAreaElement | null;
    const activePersona = list.find((e) => e.category === 'persona');
    if (personaInput && activePersona) {
      personaInput.value = activePersona.content;
    }

    const container = document.getElementById('lm-list-container');
    if (container) {
      container.innerHTML = '';
      if (list.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'dash-sub';
        empty.textContent = 'Chưa có Long Memory nào.';
        container.appendChild(empty);
      } else {
        for (const entry of list) {
          const card = document.createElement('div');
          card.style.cssText =
            'display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:8px;background:rgba(15,23,42,0.72);border:1px solid rgba(148,163,184,0.16);';

          const left = document.createElement('label');
          left.style.cssText = 'display:flex;align-items:flex-start;gap:7px;cursor:pointer;flex:1;';

          const chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.checked = entry.enabled;
          chk.style.marginTop = '3px';
          chk.addEventListener('change', async () => {
            chk.disabled = true;
            try {
              await invoke('long_memory_toggle', { id: entry.id, enabled: chk.checked });
              await refreshLongMemoryUi();
            } catch {
              chk.checked = !chk.checked;
            } finally {
              chk.disabled = false;
            }
          });

          const txtWrap = document.createElement('div');
          txtWrap.style.cssText = 'display:flex;flex-direction:column;gap:2px;flex:1;';

          const headerLine = document.createElement('div');
          headerLine.style.cssText = 'display:flex;align-items:center;gap:6px;';
          const catBadge = document.createElement('span');
          catBadge.className = 'badge';
          catBadge.textContent = `[${entry.category.toUpperCase()}]`;
          const titleSpan = document.createElement('span');
          titleSpan.style.cssText = 'font-size:11.5px;font-weight:600;color:#e2e8f0;';
          titleSpan.textContent = entry.title;
          headerLine.appendChild(catBadge);
          headerLine.appendChild(titleSpan);

          const bodySpan = document.createElement('div');
          bodySpan.style.cssText = `font-size:11px;line-height:1.35;color:${entry.enabled ? '#cbd5e1' : '#64748b'
            };word-break:break-word;`;
          bodySpan.textContent = entry.content;

          txtWrap.appendChild(headerLine);
          txtWrap.appendChild(bodySpan);
          left.appendChild(chk);
          left.appendChild(txtWrap);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.textContent = 'X';
          delBtn.title = `Xóa "${entry.title}"`;
          delBtn.style.cssText =
            'flex-shrink:0;width:20px;height:20px;border-radius:5px;border:1px solid rgba(248,113,113,0.35);background:rgba(248,113,113,0.12);color:#fca5a5;font-size:10px;cursor:pointer;';
          delBtn.addEventListener('click', async () => {
            delBtn.disabled = true;
            delBtn.textContent = '...';
            try {
              await invoke('long_memory_delete', { id: entry.id });
              await refreshLongMemoryUi();
            } catch {
              delBtn.disabled = false;
              delBtn.textContent = 'X';
            }
          });

          card.appendChild(left);
          card.appendChild(delBtn);
          container.appendChild(card);
        }
      }
    }
    window.dispatchEvent(new CustomEvent('duck-long-memory-updated'));
    return list;
  } catch {
    return [];
  }
}

export async function saveLongMemoryEntry(category: string, title: string, content: string) {
  const cleaned = content.trim();
  if (!cleaned) {
    speak('[LONG MEMORY] Nội dung không được để trống!');
    return;
  }
  try {
    await invoke('long_memory_upsert', { category, title, content: cleaned });
    await refreshLongMemoryUi();
    appState.setExpression('happy', 2.8);
    speak(`[LONG MEMORY] Đã lưu "${title}" vào bảng long_memory!`);
  } catch (err) {
    speak(`[LỖI LONG MEMORY] ${String(err)}`);
  }
}

async function buildLongMemoryPromptBlock(preferencesOnly = false): Promise<string> {
  try {
    const entries = await invoke<LongMemoryEntry[]>('long_memory_list');
    const active = entries.filter((e) => e.enabled &&
      (!preferencesOnly || e.category === 'persona' || e.category === 'rule'));
    if (active.length === 0) return '';

    const personas = active.filter((e) => e.category === 'persona').map((e) => e.content);
    const rules = active.filter((e) => e.category === 'rule').map((e) => `${e.title}: ${e.content}`);
    const knowledge = active
      .filter((e) => e.category !== 'persona' && e.category !== 'rule')
      .map((e) => `${e.title}: ${e.content}`);

    const lines: string[] = [];
    if (personas.length > 0) lines.push(`Tính cách nhân vật (Persona): ${personas.join(' | ')}`);
    if (rules.length > 0) lines.push(`Quy tắc dài hạn bắt buộc: ${rules.join('; ')}`);
    if (knowledge.length > 0) lines.push(`Ghi nhớ cố định: ${knowledge.join('; ')}`);
    return lines.length > 0 ? `\n${lines.join('\n')}` : '';
  } catch {
    return '';
  }
}

export async function clearLocalMemory() {
  try {
    await invoke('memory_clear_all');
    chatHistory.length = 0;
    sessionRollingSummary = '';
    await runMemoryCheck(true);
    speak('[ĐÃ XÓA] Tớ đã làm mới toàn bộ bộ nhớ SQLite cục bộ.');
  } catch (err) {
    speak(`[LỖI XÓA BỘ NHỚ] ${String(err)}`);
  }
}

function pushChatHistory(role: 'user' | 'assistant', content: string) {
  chatHistory.push({ role, content });
  if (chatHistory.length > 30) {
    const overflowCount = chatHistory.length - 30;
    const dropped = chatHistory.splice(0, overflowCount);
    if (_contextCompactorMod) {
      sessionRollingSummary = _contextCompactorMod.compactOverflowTurnsToSummary(
        sessionRollingSummary,
        dropped
      );
    } else {
      const version = historyVersion;
      void loadContextCompactor().then((m) => {
        if (version !== historyVersion) return;
        sessionRollingSummary = m.compactOverflowTurnsToSummary(sessionRollingSummary, dropped);
      });
    }
  }
  appendChatMessage(role, content);
  void invoke('memory_save_chat', { role, content }).catch(() => { });
  if (role === 'user' && skipNextCloudUserPush) {
    skipNextCloudUserPush = false;
    return;
  }
  if (role === 'assistant') {
    if (webStreamTimerRef !== null) {
      window.clearTimeout(webStreamTimerRef);
      webStreamTimerRef = null;
    }
    broadcastMobileStreamDone(activeCloudStreamId);
  }
  const syncMsgId = `desk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  void syncChatPushToCloud(syncMsgId, role, content, Date.now()).catch(() => { });
}

function recordLearnedCommand(cmdLabel: string) {
  const hour = new Date().getHours();
  const patternKey = `hour_${hour}_${cmdLabel}`;
  void invoke('memory_log_activity', {
    appTitle: cmdLabel,
    hourOfDay: hour,
    durationSec: 60,
  }).catch(() => { });
  void invoke('memory_record_feedback', { patternKey, accepted: true }).catch(() => { });
}

function syncCheckbox(id: string, checked: boolean) {
  const el = document.getElementById(id) as HTMLInputElement | null;
  if (el) el.checked = checked;
}

async function extractAndSaveUserFacts(userText: string): Promise<string | null> {
  const lower = userText.toLowerCase();
  let ruleConfirmation: string | null = null;

  // 1. Tự học quy tắc hành vi cửa sổ (ví dụ: "đừng tự ý kéo cửa sổ" hoặc "đừng tự ý đẩy cửa sổ vậy chứ")
  if (
    /(?:đừng|dung|không|khong)[^.!?]{0,25}(?:kéo|keo|đẩy|day)[^.!?]{0,20}cửa sổ/i.test(lower) ||
    lower.includes('tắt tương tác cửa sổ') ||
    lower.includes('tắt kéo cửa sổ')
  ) {
    appState.windowInteractEnabled = false;
    syncCheckbox('chk-win-interact', false);
    await invoke('memory_save_profile', {
      key: 'Quy tắc cửa sổ',
      value: 'Không tự ý kéo/đẩy cửa sổ',
    }).catch(() => { });
    ruleConfirmation = 'Đã ghi nhớ vào SQLite: Tớ sẽ không tự ý kéo hay đẩy cửa sổ của bạn nữa!';
  } else if (
    lower.includes('cho phép kéo cửa sổ') ||
    lower.includes('bật tương tác cửa sổ') ||
    lower.includes('tự do đẩy cửa sổ')
  ) {
    appState.windowInteractEnabled = true;
    syncCheckbox('chk-win-interact', true);
    await invoke('memory_save_profile', {
      key: 'Quy tắc cửa sổ',
      value: 'Cho phép tương tác cửa sổ',
    }).catch(() => { });
    ruleConfirmation = 'Đã ghi nhớ: Tớ có thể tương tác kéo/đẩy cửa sổ giúp bạn!';
  }

  // 2. Tự học quy tắc chủ động kiểm tra / nhắc nhở
  if (
    lower.includes('đừng tự kiểm tra') ||
    lower.includes('đừng làm phiền') ||
    lower.includes('đừng tự nhắc') ||
    lower.includes('tắt tự động kiểm tra')
  ) {
    setAutoCheckEnabled(false);
    syncCheckbox('chk-autocheck', false);
    await invoke('memory_save_profile', {
      key: 'Quy tắc chủ động',
      value: 'Tắt tự động nhắc/kiểm tra',
    }).catch(() => { });
    ruleConfirmation = 'Đã ghi nhớ: Tớ sẽ giữ yên lặng, chỉ kiểm tra khi bạn hỏi!';
  } else if (lower.includes('bật tự động kiểm tra') || lower.includes('tự nhắc tớ')) {
    setAutoCheckEnabled(true);
    syncCheckbox('chk-autocheck', true);
    await invoke('memory_save_profile', {
      key: 'Quy tắc chủ động',
      value: 'Bật tự động nhắc/kiểm tra',
    }).catch(() => { });
    ruleConfirmation = 'Đã ghi nhớ: Tớ sẽ chủ động theo dõi và nhắc bạn định kỳ!';
  }

  // 2b. Tự học cấu hình ngưỡng cảnh báo CPU (%) & RAM (GB)
  const cpuMatch = lower.match(/cpu\s*(?:trên|tren|vượt|vuot|quá|qua|>|>=)\s*(\d+(?:[.,]\d+)?)\s*%?/i);
  const ramMatch = lower.match(/ram\s*(?:trên|tren|vượt|vuot|quá|qua|>|>=)\s*(\d+(?:[.,]\d+)?)\s*(?:gb|g)?/i);
  if (cpuMatch?.[1] || ramMatch?.[1]) {
    const parts: string[] = [];
    if (cpuMatch?.[1]) {
      const val = parseFloat(cpuMatch[1].replace(',', '.'));
      if (!Number.isNaN(val)) {
        setCpuAlertPct(val, true);
        parts.push(`CPU > ${cpuAlertPct}%`);
      }
    }
    if (ramMatch?.[1]) {
      const val = parseFloat(ramMatch[1].replace(',', '.'));
      if (!Number.isNaN(val)) {
        setRamAlertGb(val, true);
        parts.push(`RAM > ${ramAlertGb} GB`);
      }
    }
    if (parts.length > 0) {
      ruleConfirmation = `Đã lưu cấu hình cảnh báo vào SQLite: ${parts.join(' và ')}!`;
    }
  }

  // 2c. Nhận diện nhanh Gemini API Key nếu người dùng dán trực tiếp vào chat
  const keyMatch = userText.match(/\b(AIza[0-9A-Za-z_-]{30,45}|AQ\.[0-9A-Za-z_-]{20,})\b/);
  if (keyMatch?.[1]) {
    setGeminiApiKey(keyMatch[1], true);
    ruleConfirmation = `Đã lưu GEMINI_API_KEY vào file .env (${geminiModel}, không lưu vào SQLite/Git)! Bây giờ bạn có thể hỏi mọi kiến thức phức tạp với 9Router, sau đó mới đến Ollama dự phòng.`;
  }

  // 2d. Thêm rule dài hạn / đổi tính cách trực tiếp qua chat
  const longRuleMatch = userText.match(/(?:thêm rule dài hạn|them rule dai han|thêm quy tắc dài hạn)\s*[:\-]?\s*(.+)/i);
  if (longRuleMatch?.[1]) {
    const val = longRuleMatch[1].trim();
    await invoke('long_memory_upsert', {
      category: 'rule',
      title: 'Rule qua chat',
      content: val,
    }).catch(() => { });
    void refreshLongMemoryUi();
    ruleConfirmation = `Đã thêm vào Long Memory (Rule dài hạn): "${val}"`;
  }
  const personaChatMatch = userText.match(/(?:đổi tính cách|doi tinh cach|setup tính cách)\s*[:\-]?\s*(.+)/i);
  if (personaChatMatch?.[1]) {
    const val = personaChatMatch[1].trim();
    await invoke('long_memory_upsert', {
      category: 'persona',
      title: 'Tính cách nhân vật',
      content: val,
    }).catch(() => { });
    void refreshLongMemoryUi();
    ruleConfirmation = `Đã cập nhật Prompt Tính cách trong Long Memory: "${val}"`;
  }

  // 3. Thông tin cá nhân & sở thích
  const nameMatch = userText.match(
    /(?:tên tớ là|tên tôi là|tớ tên|tôi tên|gọi tớ là|gọi tôi là|gọi t là|mình tên|tên tao là)\s+([^,.!?]{2,24})/i
  );
  if (nameMatch?.[1]) {
    await invoke('memory_save_profile', {
      key: 'Tên chủ nhân',
      value: nameMatch[1].trim(),
    }).catch(() => { });
  }

  const likeMatch = userText.match(
    /(?:tớ thích|tôi thích|mình thích|tao thích|t thích|hay nghe|hay dùng|hay xem)\s+([^,.!?]{3,40})/i
  );
  if (likeMatch?.[1]) {
    await invoke('memory_save_profile', {
      key: 'Sở thích',
      value: likeMatch[1].trim(),
    }).catch(() => { });
  }

  const roleMatch = userText.match(
    /(?:tớ làm|tôi làm|mình làm|công việc của tớ là|công việc của tôi là)\s+([^,.!?]{3,36})/i
  );
  if (roleMatch?.[1]) {
    await invoke('memory_save_profile', {
      key: 'Công việc',
      value: roleMatch[1].trim(),
    }).catch(() => { });
  }

  // 4. Lưu ý / mệnh lệnh ghi nhớ chung ("nhớ là...", "lưu ý...", "từ giờ...")
  const noteMatch = userText.match(/(?:nhớ là|lưu ý|từ giờ|từ nay)\s+([^.!?]{4,60})/i);
  if (!ruleConfirmation && noteMatch?.[1]) {
    await invoke('memory_save_profile', {
      key: 'Lưu ý cá nhân',
      value: noteMatch[1].trim(),
    }).catch(() => { });
  }

  return ruleConfirmation;
}

// Execute independently of the animation. A paused render loop must never
// postpone the command or report its completion before the OS replies.
async function openDesktopTarget(target: string, label: string, file = false) {
  const tool = file ? 'open_file' : 'open_app';
  return runWithToolAnim(tool, async () => {
    try {
      appState.setState('FISHING');
      appState.setExpression('happy', 3.0);
      playCastRodSound(appState.posX);
      showFishingRod(true, label);
      const result = file
        ? await invoke<string>('open_local_file_or_search', { query: target })
        : await invoke<string>('open_web_or_app', { target });
      appState.squashX = 0.88;
      appState.squashY = 1.15;
      appState.velY = -10;
      appState.setState('JUMPING');
      spawnParticles(appState.posX, appState.posY - 90, 14, 0x38bdf8);
      spawnShockwave(appState.posX, appState.posY, 0x38bdf8);
      playSuccessChimeSound(appState.posX);
      appState.changeMood(file ? 5 : 3);
      const summary = file ? `Đã mở tệp "${label}" (${result}).` : `Đã gửi lệnh mở "${label}" tới Windows.`;
      return { ok: true, summary };
    } catch (err) {
      return { ok: false, summary: `[LỖI] Không mở được "${label}". ${String(err)}` };
    }
  }, result => result.ok);
}

export async function runPcOpen(target: string, label: string) {
  speak((await openDesktopTarget(target, label)).summary);
}

export async function runPcOpenFile(fileTarget: string) {
  speak((await openDesktopTarget(fileTarget, fileTarget, true)).summary);
}

export async function runPcMedia(
  action: 'vol_up' | 'vol_down' | 'mute' | 'play_pause' | 'next' | 'prev'
) {
  await runWithToolAnim('media', async () => {
    try {
      const msg = await invoke<string>('control_media', { action });
      spawnParticles(appState.posX, appState.posY - 100, 6, 0xa78bfa);
      speak(`[MEDIA] ${msg}!`);
      return true;
    } catch (err) {
      speak(`[LỖI MEDIA] ${String(err)}`);
      return false;
    }
  }, (ok) => ok);
}

export async function runOpenLatestScreenshot(openFolder = false) {
  await runWithToolAnim('screenshot', async () => {
    try {
      const path = await invoke<string>('open_latest_screenshot', { openFolder });
      appState.setExpression('happy', 2.5);
      speak(openFolder ? `[MỞ THƯ MỤC ẢNH] ${path}` : `[ĐÃ MỞ ẢNH] ${path}`);
      return true;
    } catch (err) {
      speak(`[LỖI MỞ ẢNH] ${String(err)}`);
      return false;
    }
  }, (ok) => ok);
}

export async function runHardwareAction(
  action: 'brightness_up' | 'brightness_down' | 'clean_ram' | 'taskmgr',
  interactive = true
): Promise<string> {
  return runWithToolAnim('hardware', async () => {
    if (interactive) {
      appState.setState('SCANNING');
      spawnScanEffect(appState.posX, appState.posY);
    }
    try {
      const msg = await invoke<string>('hardware_action', { action });
      let finalMsg = msg;
      if (action === 'clean_ram') {
        const [onnxReleased, cacheCleared, , particlesFreed, mapFreed] = await Promise.all([
          import('../physics/microduckRlEngine')
            .then((m) => m.releaseMicroDuckRlSessions(appState.microduckRlMode))
            .catch(() => 0),
          invoke<number>('router_clear_prompt_cache').catch(() => 0),
          invoke('pack_restart_mcp_pool').catch(() => null),
          import('../core/particles')
            .then((m) => m.releasePooledParticleResources())
            .catch(() => 0),
          document.getElementById('map-world-root')
            ? import('../frontend/features/mapWorld/MapWorldManager')
                .then((m) => m.unmountMapWorldReactRoot())
                .catch(() => false)
            : Promise.resolve(false),
        ]);
        const extra = [
          'Python/MCP Pool',
          `${onnxReleased} ONNX`,
          `${cacheCleared} Cache`,
          particlesFreed > 0 ? `${particlesFreed} 3D pool` : '',
          mapFreed ? 'MapLibre WebGL' : '',
        ]
          .filter(Boolean)
          .join(', ');
        finalMsg = `${msg} | [DỌN RAM SÂU] Đã giải phóng: ${extra}.`;
        void runHardwareCheck(false);
      }
      appState.setExpression('happy', 3.0);
      pushDashboardAlert(finalMsg);
      if (interactive) {
        speak(`[PHẦN CỨNG] ${finalMsg}`);
      }
      return finalMsg;
    } catch (err) {
      const errMsg = `[LỖI PHẦN CỨNG] ${String(err)}`;
      if (interactive) speak(errMsg);
      return errMsg;
    } finally {
      if (interactive) scheduleScanIdleReset();
    }
  }, (s) => !s.startsWith('[LỖI'));
}

export async function translateTextWithAi(
  text: string,
  targetLangLabel: string
): Promise<{ translated: string; engine: string }> {
  const cleaned = text.trim().slice(0, 3000);
  if (!cleaned) {
    throw new Error('Nội dung cần dịch đang trống');
  }
  const sys = `Bạn là chuyên gia dịch thuật đa ngôn ngữ. Hãy dịch chính xác văn bản sang ${targetLangLabel}. Chỉ trả về bản dịch tự nhiên, giữ cấu trúc dòng hợp lý, không giải thích thêm và không dùng emoji.`;
  const res = await askHybridLlm(
    sys,
    sys,
    [{ role: 'user', content: cleaned }],
    shouldRouteToGemini(cleaned, true)
  );
  if (!res.reply?.trim()) {
    throw new Error('AI không trả về bản dịch');
  }
  return { translated: res.reply.trim(), engine: `${res.engine} AI` };
}

export async function runOcrAndSummarize(takeNew = true): Promise<string> {
  return runWithToolAnim('ocr', async () => {
    appState.setState('SCANNING');
    spawnScanEffect(appState.posX, appState.posY);
    speak('[OCR MÀN HÌNH] Đang chụp và đọc chữ trên màn hình...');
    try {
      const ocr = await invoke<OcrResultInfo>('ocr_latest_screenshot', { takeNew });
      const cleaned = ocr.raw_text.replace(/\s+/g, ' ').trim();
      if (!cleaned) {
        const emptyMsg = '[OCR] Đã quét ảnh nhưng chưa thấy văn bản nào rõ ràng trên màn hình!';
        speak(emptyMsg);
        return emptyMsg;
      }

      let summary = `Nội dung quét được trên màn hình: "${cleaned.slice(0, 180)}${cleaned.length > 180 ? '...' : ''}"`;
      if (!isStreamingActive && (routerHealthyCount > 0 || isOllamaOnline || geminiApiKey.trim())) {
        try {
          const ocrSys =
            'Bạn là trợ lý phân tích màn hình. Hãy tóm tắt thật súc tích trong tối đa 2 câu tiếng Việt có dấu (không dùng emoji) cho biết ảnh chụp màn hình này đang hiển thị nội dung gì.';
          const res = await askHybridLlm(
            ocrSys,
            ocrSys,
            [
              {
                role: 'user',
                content: `Văn bản OCR quét được từ ảnh chụp màn hình:\n${cleaned.slice(0, 1200)}`,
              },
            ],
            shouldRouteToGemini(cleaned, true)
          );
          if (res.reply) {
            summary = `[${res.engine}] ${res.reply}`;
          }
        } catch {
          // Giữ fallback summary nếu cả Local & Gemini bận/offline
        }
      }

      appState.setExpression('happy', 3.2);
      pushDashboardAlert(`[OCR] ${summary}`);
      pushChatHistory('assistant', summary);
      speak(`[TÓM TẮT OCR] ${summary} (Bấm "Đồng ý" để mở ảnh vừa chụp)`);
      showSuggestionButtons(
        () => void runOpenLatestScreenshot(false),
        () => void runOpenLatestScreenshot(true)
      );
      return summary;
    } catch (err) {
      const errMsg = `[LỖI OCR] ${String(err)}`;
      speak(errMsg);
      return errMsg;
    } finally {
      scheduleScanIdleReset();
    }
  }, (s) => !s.startsWith('[LỖI'));
}

export async function runPcScreenshot(): Promise<string> {
  return runWithToolAnim('screenshot', async () => {
    speak('[CHỤP MÀN HÌNH] Đang chụp lại màn hình cho bạn...');
    try {
      const savedPath = await invoke<string>('take_screenshot');
      spawnParticles(appState.posX, appState.posY - 110, 12, 0x34d399);
      spawnShockwave(appState.posX, appState.posY, 0x34d399);
      appState.setExpression('happy', 3.0);
      const msg = `[ĐÃ LƯU ẢNH] Đã chụp màn hình (${savedPath})! Bấm "Đồng ý" để mở xem ảnh ngay, hoặc "Để sau" để mở thư mục chứa ảnh.`;
      speak(msg);
      showSuggestionButtons(
        () => void runOpenLatestScreenshot(false),
        () => void runOpenLatestScreenshot(true)
      );
      return `Đã chụp màn hình và lưu tại ${savedPath}`;
    } catch (err) {
      const errMsg = `[LỖI CHỤP MÀN HÌNH] ${String(err)}`;
      speak(errMsg);
      return errMsg;
    }
  }, (s) => !s.startsWith('[LỖI'));
}

export async function runProcessManager(
  action: 'top' | 'kill' = 'top',
  target = '',
  interactive = true
): Promise<string> {
  return runWithToolAnim('process_manager', async () => {
    if (interactive) {
      appState.setState('SCANNING');
      spawnScanEffect(appState.posX, appState.posY);
    }
    try {
      const res = await invoke<string>('manage_processes', {
        action,
        target: target.trim() || null,
      });
      appState.setExpression(action === 'kill' ? 'happy' : 'neutral', 2.8);
      if (action === 'kill') {
        spawnParticles(appState.posX, appState.posY - 90, 10, 0x34d399);
        void runHardwareCheck(false);
      }
      pushDashboardAlert(`[TIẾN TRÌNH] ${res}`);
      if (interactive) {
        speak(`[TIẾN TRÌNH] ${res}`);
      }
      return res;
    } catch (err) {
      const errMsg = `[LỖI TIẾN TRÌNH] ${String(err)}`;
      appState.setExpression('sad', 2.5);
      if (interactive) speak(errMsg);
      return errMsg;
    } finally {
      if (interactive) scheduleScanIdleReset();
    }
  }, (s) => !s.startsWith('[LỖI'));
}

export async function runSmartWebSearch(
  engine: string,
  query: string,
  interactive = true
): Promise<string> {
  return runWithToolAnim('web_search', async () => {
    const cleanEngine = engine.trim().toLowerCase() || 'google';
    const cleanQuery = query.trim();
    const encoded = encodeURIComponent(cleanQuery);

    let url = 'https://www.google.com';
    let engineLabel = 'Google';

    if (cleanEngine.includes('youtube') || cleanEngine === 'yt') {
      engineLabel = 'YouTube';
      url = cleanQuery ? `https://www.youtube.com/results?search_query=${encoded}` : 'https://www.youtube.com';
    } else if (cleanEngine.includes('github') || cleanEngine === 'gh') {
      engineLabel = 'GitHub';
      url = cleanQuery ? `https://github.com/search?q=${encoded}` : 'https://github.com';
    } else if (cleanEngine.includes('stackoverflow') || cleanEngine === 'so') {
      engineLabel = 'StackOverflow';
      url = cleanQuery ? `https://stackoverflow.com/search?q=${encoded}` : 'https://stackoverflow.com';
    } else if (cleanEngine.includes('duckduckgo') || cleanEngine === 'ddg') {
      engineLabel = 'DuckDuckGo';
      url = cleanQuery ? `https://duckduckgo.com/?q=${encoded}` : 'https://duckduckgo.com';
    } else {
      engineLabel = 'Google';
      url = cleanQuery ? `https://www.google.com/search?q=${encoded}` : 'https://www.google.com';
    }

    const label = cleanQuery ? `${engineLabel} (${cleanQuery})` : engineLabel;
    if (interactive) {
      await runPcOpen(url, label);
    } else {
      await invoke<string>('open_web_or_app', { target: url }).catch(() => { });
    }
    return cleanQuery
      ? `Đã mở tìm kiếm ${engineLabel} cho "${cleanQuery}".`
      : `Đã mở trang ${engineLabel}.`;
  });
}

export async function runClipboardTool(
  action: 'read' | 'summarize' | 'translate' | 'copy' = 'read',
  text = '',
  interactive = true
): Promise<string> {
  return runWithToolAnim('clipboard', async () => {
    try {
      if (action === 'copy') {
        const content = text.trim();
        if (!content) {
          const emptyErr = '[CLIPBOARD] Không có nội dung để chép vào Clipboard.';
          if (interactive) speak(emptyErr);
          return emptyErr;
        }
        const res = await invoke<string>('set_clipboard_text', { text: content });
        spawnParticles(appState.posX, appState.posY - 90, 8, 0x38bdf8);
        if (interactive) speak(`[CLIPBOARD] ${res}`);
        return res;
      }

      const clipRaw = await invoke<string>('get_clipboard_text');
      const clean = clipRaw.trim();
      if (!clean) {
        const emptyMsg = '[CLIPBOARD] Clipboard hiện đang trống!';
        if (interactive) speak(emptyMsg);
        return emptyMsg;
      }

      if (action === 'read') {
        const preview = `${clean.slice(0, 220)}${clean.length > 220 ? '...' : ''}`;
        const msg = `[CLIPBOARD] Nội dung đang copy: "${preview}"`;
        if (interactive) {
          speak(msg);
        }
        return msg;
      }

      if (!isStreamingActive && (routerHealthyCount > 0 || isOllamaOnline || geminiApiKey.trim())) {
        const taskPrompt =
          action === 'translate'
            ? 'Dịch nội dung sau sang tiếng Việt tự nhiên, súc tích (tối đa 3 câu, không dùng emoji):'
            : 'Tóm tắt hoặc giải thích nhanh nội dung sau bằng tiếng Việt súc tích (tối đa 2-3 câu, không dùng emoji):';
        const llmRes = await askHybridLlm(
          taskPrompt,
          taskPrompt,
          [{ role: 'user', content: clean.slice(0, 1500) }],
          shouldRouteToGemini(clean, true)
        );
        const resultText = llmRes.reply?.trim() || clean.slice(0, 200);
        if (interactive) {
          speak(`[CLIPBOARD - ${action === 'translate' ? 'DỊCH' : 'TÓM TẮT'}] ${resultText} (Bấm "Đồng ý" để chép kết quả vào Clipboard)`);
          showSuggestionButtons(
            () => {
              void invoke<string>('set_clipboard_text', { text: resultText })
                .then((m) => speak(`[CLIPBOARD] ${m}`))
                .catch(() => { });
            },
            () => { }
          );
        }
        return resultText;
      }

      return `[CLIPBOARD] Đã đọc (${clean.length} ký tự): "${clean.slice(0, 180)}"`;
    } catch (err) {
      const errMsg = `[LỖI CLIPBOARD] ${String(err)}`;
      if (interactive) speak(errMsg);
      return errMsg;
    }
  }, (s) => !s.startsWith('[LỖI'));
}

export async function runDeepSystemControl(
  action: string,
  param = '',
  interactive = true
): Promise<string> {
  return runWithToolAnim('system_control', async () => {
    if (interactive) {
      appState.setState('SCANNING');
      spawnScanEffect(appState.posX, appState.posY);
    }
    try {
      const res = await invoke<string>('deep_system_control', {
        action,
        param: param.trim() || null,
      });
      appState.setExpression('happy', 3.0);
      spawnParticles(appState.posX, appState.posY - 90, 10, 0x38bdf8);
      pushDashboardAlert(`[HỆ THỐNG] ${res}`);
      if (interactive) {
        speak(`[HỆ THỐNG] ${res}`);
      }
      return res;
    } catch (err) {
      const errMsg = `[LỖI HỆ THỐNG] ${String(err)}`;
      appState.setExpression('sad', 2.8);
      if (interactive) speak(errMsg);
      return errMsg;
    } finally {
      if (interactive) scheduleScanIdleReset();
    }
  }, (s) => !s.startsWith('[LỖI'));
}

function launchHabitAppTitle(appTitle: string) {
  if (appTitle.startsWith('YT: ')) {
    const topic = appTitle.slice(4).trim();
    void runPcOpen(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(topic)}`,
      topic
    );
    return;
  }
  if (appTitle.startsWith('Web: ')) {
    const site = appTitle.slice(5).trim();
    void runPcOpen(`https://www.google.com/search?q=${encodeURIComponent(site)}`, site);
    return;
  }
  void loadHeuristicRouterModule().then((m) => {
    const resolved = m.resolveToolTarget(appTitle);
    return runPcOpen(resolved.target, resolved.label);
  });
}

export async function runSmartDbSupportBriefing(
  autoLaunchWorkspace = false
): Promise<string> {
  return runWithToolAnim('workspace', async () => {
    const hour = new Date().getHours();
    const [insights, schedules, longList, browser] = await Promise.all([
      runMemoryCheck(false),
      invoke<ScheduledNoteEntry[]>('schedule_note_list').catch(() => [] as ScheduledNoteEntry[]),
      invoke<LongMemoryEntry[]>('long_memory_list').catch(() => [] as LongMemoryEntry[]),
      invoke<BrowserInsights | null>('memory_scan_browser_history').catch(() => null),
    ]);

    const pendingNotes = schedules.filter((n) => !n.is_done);
    const timedNotes = pendingNotes.filter((n) => n.schedule_time);
    const topApps = insights?.top_apps_today?.slice(0, 3) || [];
    const habit = insights?.habit_for_hour;
    const activeLong = longList.filter((l) => l.enabled);
    const topYt = browser?.top_youtube?.[0];

    if (autoLaunchWorkspace) {
      if (habit) {
        launchHabitAppTitle(habit.app_title);
      } else if (topApps[0]) {
        launchHabitAppTitle(topApps[0].app_title);
      } else if (topYt) {
        void runPcOpen(topYt.url, topYt.title.slice(0, 28));
      }
      if (pendingNotes.length > 0) {
        toggleStickyNotesWidget(true);
      }
    }

    const parts: string[] = [];
    if (pendingNotes.length > 0) {
      const sample = timedNotes[0] || pendingNotes[0];
      parts.push(
        `Có ${pendingNotes.length} lịch/note chưa xong (gần nhất: "${sample.content.slice(0, 30)}"${sample.schedule_time ? ` lúc ${sample.schedule_time}` : ''})`
      );
    } else {
      parts.push('Không còn lịch hẹn tồn đọng');
    }

    if (habit) {
      parts.push(`Khung ${hour}h bạn hay dùng "${habit.app_title}"`);
    } else if (topApps.length > 0) {
      parts.push(
        `Hôm nay dùng nhiều: ${topApps.map((a) => `${a.app_title} (${Math.max(1, Math.round(a.total_sec / 60))}p)`).join(', ')}`
      );
    }

    const factCount = (insights?.profile_facts?.length || 0) + activeLong.length;
    parts.push(`DB đang áp dụng ${factCount} quy tắc & sở thích cá nhân`);

    const summary = `[TRỢ LÝ DB & WORKSPACE] ${parts.join(' | ')}.`;
    showTelemetrySection('memory');
    pushDashboardAlert(summary);
    appState.setState('WAVING');
    appState.setExpression('happy', 3.5);

    if (habit || topYt || pendingNotes.length > 0) {
      speak(`${summary} Bấm "Đồng ý" để mở nhanh Workspace thói quen & xem Lịch hẹn nhé!`);
      showSuggestionButtons(
        () => {
          if (habit) {
            launchHabitAppTitle(habit.app_title);
          } else if (topYt) {
            void runPcOpen(topYt.url, topYt.title.slice(0, 28));
          }
          if (pendingNotes.length > 0) {
            toggleStickyNotesWidget(true);
          }
        },
        () => {
          if (pendingNotes.length > 0) toggleStickyNotesWidget(true);
        }
      );
    } else {
      speak(summary);
    }
    return summary;
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

let lastIngestedAnalysis: IngestedFileAnalysis | null = null;

function buildCompleteOfflineSummary(analysis: IngestedFileAnalysis): string {
  const statsLines = analysis.numeric_stats
    .slice(0, 5)
    .map((s) => `- Cột "${s.column}": nhỏ nhất ${s.min}, trung bình ${s.avg}, lớn nhất ${s.max}, tổng ${s.sum}.`)
    .join('\n');

  const rawNorm = (analysis.raw_excerpt || '').replace(/\r\n/g, '\n').trim();
  let excerptPart = '';
  if (rawNorm) {
    if (rawNorm.length <= 750) {
      excerptPart = rawNorm;
    } else {
      const slice = rawNorm.slice(0, 750);
      const lastBreak = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('\n'));
      excerptPart = (lastBreak > 240 ? slice.slice(0, lastBreak + 1) : slice).trim();
    }
  }

  return [
    `[TÓM TẮT ${analysis.file_type}] ${analysis.quick_overview}`,
    statsLines ? `Số liệu chính:\n${statsLines}` : '',
    excerptPart ? `Nội dung chính:\n${excerptPart}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function summarizeLastIngestedFile(
  overrideAnalysis?: IngestedFileAnalysis
): Promise<string> {
  const analysis = overrideAnalysis || lastIngestedAnalysis;
  if (!analysis) {
    const empty = '[TÓM TẮT FILE] Chưa có tệp nào được nạp vào miệng Vịt gần đây.';
    speak(empty);
    return empty;
  }

  appState.setState('SCANNING');
  spawnScanEffect(appState.posX, appState.posY);
  fireAnimationTrigger('tool', 'file_cleanup', 'start');
  speak(`[ĐANG TÓM TẮT ${analysis.file_type}] Vịt đang đọc toàn bộ "${analysis.file_name}" cho bạn...`);

  let finalSummary = '';
  const statsSnippet = analysis.numeric_stats
    .slice(0, 5)
    .map((s) => `${s.column}: min ${s.min}, avg ${s.avg}, max ${s.max}, sum ${s.sum}`)
    .join(' | ');
  const aiContext = [
    `Tên file: ${analysis.file_name} (${analysis.file_type}, ${analysis.file_size_kb} KB)`,
    `Tổng quan cấu trúc: ${analysis.quick_overview}`,
    analysis.columns.length > 0 ? `Danh sách cột: ${analysis.columns.join(', ')}` : '',
    statsSnippet ? `Thống kê số liệu: ${statsSnippet}` : '',
    analysis.raw_excerpt ? `Nội dung chi tiết:\n${analysis.raw_excerpt.slice(0, 3200)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  if (!isStreamingActive && (routerHealthyCount > 0 || isOllamaOnline || geminiApiKey.trim())) {
    try {
      const prompt = `Bạn là trợ lý Duck AI Manager. Hãy đọc kỹ dữ liệu của tệp "${analysis.file_name}" và viết bản tóm tắt ĐẦY ĐỦ, MẠCH LẠC bằng tiếng Việt (3 đến 5 câu hoàn chỉnh kết thúc trọn vẹn bằng dấu chấm, KHÔNG bỏ lửng giữa chừng, KHÔNG dùng emoji): nêu rõ chủ đề chính, các số liệu/thông tin quan trọng và kết luận rút ra.`;
      const llmRes = await askHybridLlm(
        prompt,
        prompt,
        [{ role: 'user', content: aiContext }],
        shouldRouteToGemini(aiContext, true)
      );
      if (llmRes.reply?.trim()) {
        finalSummary = `[TÓM TẮT ${analysis.file_type} - ${llmRes.engine}]\n${llmRes.reply.trim()}`;
      }
    } catch {
      // Fallback sang bộ tổng hợp hoàn chỉnh không ngắt chữ
    }
  }

  if (!finalSummary) {
    finalSummary = buildCompleteOfflineSummary(analysis);
  }

  appState.setState('WAVING');
  appState.setExpression('happy', 3.4);
  fireAnimationTrigger('tool', 'file_cleanup', 'success');
  renderDashboardAiSummary(analysis, finalSummary);
  pushChatHistory('assistant', finalSummary);
  pushDashboardAlert(`[TÓM TẮT] ${analysis.file_name}: ${finalSummary.slice(0, 120)}...`);
  speak(finalSummary);
  showSuggestionButtons(
    () => {
      openFileAnalyticsDashboard(analysis);
    },
    () => {
      void invoke<string>('set_clipboard_text', { text: finalSummary })
        .then((m) => speak(`[CLIPBOARD] ${m}`))
        .catch(() => { });
    },
    'Show Dashboard',
    'Copy Tóm Tắt'
  );
  return finalSummary;
}

export async function handleDroppedAnyFile(
  fileOrPath: File | string
): Promise<IngestedFileAnalysis | null> {
  setFileDragHoverMode(false);
  fireAnimationTrigger('event', 'file_drop', 'enter');
  const isPathStr = typeof fileOrPath === 'string';
  const fileName = isPathStr
    ? fileOrPath.split(/[\\/]/).pop() || 'dropped_file'
    : fileOrPath.name;
  const lower = fileName.toLowerCase();

  const isBinaryDoc =
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.bmp') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.gif') ||
    lower.endsWith('.docx') ||
    lower.endsWith('.pdf') ||
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls');

  if (!appState.isBubbleVisible) {
    toggleBubbleVisibility(true);
  }
  appState.setState('EATING');
  appState.setExpression('happy', 3.5);
  appState.changeHunger(12);
  appState.changeMood(6);
  spawnBlackHole(appState.posX, appState.posY - 120, 0.9, 'suction');
  spawnParticles(appState.posX, appState.posY - 105, 18, 0xa855f7);
  playSuccessChimeSound(appState.posX);
  speak(`[ĐANG NUỐT FILE] Ực! Vịt vừa há mồm đớp trọn tệp "${fileName}"! Đang giải mã dữ liệu...`);

  try {
    let analysis: IngestedFileAnalysis;
    if (isPathStr) {
      analysis = await invoke<IngestedFileAnalysis>('analyze_ingested_file', {
        filePath: fileOrPath,
        fileName,
        contentBase64: null,
        textPreview: null,
      });
    } else if (isBinaryDoc) {
      if (fileOrPath.size > 32 * 1024 * 1024) throw new Error('Tệp trên 32 MB. Mở từ đường dẫn gốc để tránh cắt dữ liệu.');
      const buf = await fileOrPath.arrayBuffer();
      const b64 = arrayBufferToBase64(buf);
      analysis = await invoke<IngestedFileAnalysis>('analyze_ingested_file', {
        filePath: null,
        fileName,
        contentBase64: b64,
        textPreview: null,
      });
    } else {
      if (fileOrPath.size > 32 * 1024 * 1024) throw new Error('Tệp trên 32 MB. Mở từ đường dẫn gốc để tránh cắt dữ liệu.');
      const previewText = await fileOrPath.text();
      analysis = await invoke<IngestedFileAnalysis>('analyze_ingested_file', {
        filePath: null,
        fileName,
        contentBase64: null,
        textPreview: previewText,
      });
    }

    lastIngestedAnalysis = analysis;
    pinFileToChatBar(analysis);
    window.dispatchEvent(new CustomEvent('duck-focus-chat-input'));
    const promptMsg = `[ĐÃ GHIM ${analysis.file_type}] Đã hấp thụ và ghim "${analysis.file_name}" (${analysis.file_size_kb} KB) vào thanh chat! ${analysis.quick_overview} — Hãy gõ yêu cầu xử lý file ngay bên dưới (tóm tắt, phân tích, chỉnh sửa, lọc dữ liệu...) hoặc bấm Tóm tắt / Dashboard ở thanh ghim.`;
    pushChatHistory('assistant', promptMsg);
    pushDashboardAlert(analysis.quick_overview);
    appState.setState('WAVING');
    appState.setExpression('happy', 3.5);
    speak(promptMsg);
    hideSuggestionButtons();
    return analysis;
  } catch (err) {
    const errMsg = `[LỖI HẤP THỤ FILE] ${String(err)}`;
    appState.setExpression('sad', 2.5);
    speak(errMsg);
    return null;
  }
}

export async function runPortManager(
  action: 'list' | 'kill' = 'list',
  port?: number,
  interactive = true
): Promise<string> {
  return runWithToolAnim('port_manager', async () => {
    if (interactive) {
      appState.setState('SCANNING');
      spawnScanEffect(appState.posX, appState.posY);
    }
    try {
      const res = await invoke<string>('manage_ports', {
        action,
        port: port && port > 0 ? port : null,
      });
      appState.setExpression('happy', 2.8);
      if (action === 'kill') {
        spawnParticles(appState.posX, appState.posY - 90, 12, 0x34d399);
      }
      pushDashboardAlert(`[PORT DEV] ${res}`);
      if (interactive) {
        speak(`[PORT DEV] ${res}`);
      }
      return res;
    } catch (err) {
      const errMsg = `[LỖI PORT DEV] ${String(err)}`;
      appState.setExpression('sad', 2.5);
      if (interactive) speak(errMsg);
      return errMsg;
    } finally {
      if (interactive) scheduleScanIdleReset();
    }
  }, (s) => !s.startsWith('[LỖI'));
}

export async function runGitStatusCheck(path = '', interactive = true): Promise<string> {
  return runWithToolAnim('git_status', async () => {
    if (interactive) {
      appState.setState('SCANNING');
      spawnScanEffect(appState.posX, appState.posY);
    }
    try {
      const res = await invoke<string>('check_git_status', {
        path: path.trim() || null,
      });
      appState.setExpression('happy', 3.0);
      pushDashboardAlert(res);
      if (interactive) {
        speak(res);
      }
      return res;
    } catch (err) {
      const errMsg = `[LỖI GIT] ${String(err)}`;
      appState.setExpression('sad', 2.5);
      if (interactive) speak(errMsg);
      return errMsg;
    } finally {
      if (interactive) scheduleScanIdleReset();
    }
  }, (s) => !s.startsWith('[LỖI'));
}

export async function runClipboardHistoryCheck(interactive = true): Promise<string> {
  return runWithToolAnim('clipboard_history', async () => {
    try {
      const items = await invoke<ClipboardHistoryEntry[]>('clipboard_history_list');
      if (!items || items.length === 0) {
        const empty = '[CLIPBOARD HISTORY] Chưa lưu lịch sử copy nào trong phiên hôm nay.';
        if (interactive) speak(empty);
        return empty;
      }
      const previewList = items
        .slice(0, 3)
        .map((it, idx) => `#${idx + 1}: "${it.content.slice(0, 38)}${it.content.length > 38 ? '...' : ''}"`)
        .join(' | ');
      const msg = `[LỊCH SỬ CLIPBOARD (${items.length} mục)] ${previewList}`;
      if (interactive) {
        const pick = items[Math.min(1, items.length - 1)];
        speak(`${msg} — Bấm "Đồng ý" để copy lại mục "${pick.content.slice(0, 26)}"!`);
        showSuggestionButtons(
          () => {
            void invoke<string>('set_clipboard_text', { text: pick.content })
              .then((m) => speak(`[CLIPBOARD] ${m}`))
              .catch(() => { });
          },
          () => { }
        );
      }
      return msg;
    } catch (err) {
      const errMsg = `[LỖI CLIPBOARD HISTORY] ${String(err)}`;
      if (interactive) speak(errMsg);
      return errMsg;
    }
  }, (s) => !s.startsWith('[LỖI'));
}

export async function createCustomMacroFromText(
  triggerName: string,
  rawCommands: string
): Promise<string> {
  const cleanName = triggerName.trim().toLowerCase();
  const cleanCmds = rawCommands.trim();
  if (!cleanName || !cleanCmds) {
    return '[MACRO] Thiếu tên macro hoặc chuỗi hành động.';
  }
  await invoke('macro_upsert', {
    triggerName: cleanName,
    actionsJson: cleanCmds,
  });
  return `[MACRO SQLITE] Đã lưu Macro "${cleanName}": ${cleanCmds}`;
}

export async function runMacroRoutine(name: string, interactive = true): Promise<string> {
  return runWithToolAnim('macro', async () => {
    const query = name.trim().toLowerCase();
    try {
      const list = await invoke<MacroEntry[]>('macro_list');
      if (list.length === 0) {
        const msg = '[MACRO] Chưa có Macro nào trong SQLite.';
        if (interactive) speak(msg);
        return msg;
      }
      if (!query || query === 'list') {
        const summary = `[MACRO ĐÃ LƯU (${list.length})] ${list.map((m) => `"${m.trigger_name}"`).join(', ')}.`;
        if (interactive) speak(summary);
        return summary;
      }

      const found =
        list.find((m) => m.trigger_name.toLowerCase() === query) ||
        list.find((m) => m.trigger_name.toLowerCase().includes(query) || query.includes(m.trigger_name.toLowerCase()));

      if (!found) {
        const msg = `[MACRO] Không tìm thấy Macro "${name}". Hiện có: ${list.map((m) => m.trigger_name).join(', ')}.`;
        if (interactive) speak(msg);
        return msg;
      }

      appState.setState('WAVING');
      appState.setExpression('happy', 3.5);
      spawnParticles(appState.posX, appState.posY - 90, 14, 0x38bdf8);

      const parsed = parseAiToolCalls(found.actions_json);
      if (parsed.toolCalls.length > 0) {
        for (let i = 0; i < parsed.toolCalls.length; i++) {
          await dispatchAiToolCall(parsed.toolCalls[i]);
          if (i < parsed.toolCalls.length - 1) {
            await new Promise((r) => setTimeout(r, 700));
          }
        }
      } else {
        await executeChainedHeuristicCommands(found.actions_json);
      }

      const msg = `[MACRO "${found.trigger_name.toUpperCase()}"] Đã kích hoạt xong ${Math.max(1, parsed.toolCalls.length)} hành động tự động!`;
      if (interactive) speak(msg);
      return msg;
    } catch (err) {
      const errMsg = `[LỖI MACRO] ${String(err)}`;
      if (interactive) speak(errMsg);
      return errMsg;
    }
  }, (s) => !s.startsWith('[LỖI'));
}

export function updateWeatherDashboard(w: WeatherInfo) {
  appState.weatherTempC = w.temp_c;
  appState.weatherFeelsLikeC = w.feels_like_c;
  appState.weatherHumidity = w.humidity_pct;
  appState.weatherWindKmh = w.wind_kmh;
  if (typeof w.wind_dir_deg === 'number' && Number.isFinite(w.wind_dir_deg)) {
    appState.weatherWindDirDeg = ((w.wind_dir_deg % 360) + 360) % 360;
  }
  appState.weatherDesc = w.description;
  appState.weatherLocation = w.location;

  const setTxt = (id: string, val: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt('val-weather-temp', `${w.temp_c.toFixed(1)} °C`);
  setTxt('val-weather-loc', `Khu vực: ${w.location}`);
  setTxt('val-weather-feels', `${w.feels_like_c.toFixed(1)} °C`);
  setTxt('val-weather-hum', `${w.humidity_pct}%`);
  setTxt('val-weather-wind', `${w.wind_kmh.toFixed(1)} km/h`);
  setTxt('val-weather-desc', w.description);
  const summary = getResolvedWeatherSummary();
  const fxTag = summary.precip !== 'none' ? summary.precipLabelVi : summary.skyLabelVi;
  setTxt(
    'val-weather-season-time',
    `${summary.seasonLabelVi} | ${summary.timeLabelVi} | ${fxTag}`
  );
}

export function updateStudioWeatherPreviewUi() {
  const preview = document.getElementById('studio-weather-live-preview');
  const summary = getResolvedWeatherSummary();
  const fxTag = summary.precip !== 'none' ? summary.precipLabelVi : summary.skyLabelVi;
  const extraFlags = [
    summary.isHumidMist ? 'Nồm ẩm' : '',
    summary.isMonsoonWind ? 'Gió mùa' : '',
    summary.isBlazingHot ? 'Sóng nhiệt' : '',
    summary.hasRainbow ? 'Cầu vồng 3D' : '',
  ]
    .filter(Boolean)
    .join(', ');
  const extraTxt = extraFlags ? ` [${extraFlags}]` : '';
  const seasonTxt = `${summary.seasonLabelVi} | ${summary.timeLabelVi} | ${fxTag}${extraTxt}`;
  const seasonSub = document.getElementById('val-weather-season-time');
  if (seasonSub) seasonSub.textContent = seasonTxt;

  if (!preview) return;
  if (appState.weatherSourceMode === 'custom') {
    preview.textContent = `[CUSTOM] ${appState.weatherCustomLocation}: ${appState.weatherCustomTempC.toFixed(1)}°C | Ẩm ${appState.weatherCustomHumidityPct}% | Gió ${appState.weatherCustomWindKmh.toFixed(0)} km/h -> ${seasonTxt}`;
  } else {
    preview.textContent = `[API LIVE] ${appState.weatherLocation}: ${appState.weatherTempC.toFixed(1)}°C | Ẩm ${appState.weatherHumidity}% | Gió ${appState.weatherWindKmh.toFixed(0)} km/h -> ${seasonTxt}`;
  }
}

export async function syncLiveWeather3D(
  overrideMode: WeatherEffectMode | 'auto' = 'auto',
  interactive = true,
  cityOverride?: string
): Promise<string> {
  const exec = async (): Promise<string> => {
    const prevMode = appState.weatherMode;
    if (cityOverride !== undefined) {
      const cleanCity = cityOverride.trim() || 'auto';
      appState.weatherCityQuery = cleanCity;
      localStorage.setItem('mate_weather_city', cleanCity);
    } else {
      appState.weatherCityQuery = localStorage.getItem('mate_weather_city') || 'auto';
    }

    if (overrideMode === 'auto' && appState.weatherSourceMode === 'custom' && cityOverride === undefined) {
      const customMode = mapCustomWeatherToEffectMode(
        appState.weatherCustomSky,
        appState.weatherCustomTempC,
        appState.weatherTimeOverride
      );
      appState.weatherCustomMode = customMode;
      const customInfo: WeatherInfo = {
        location: appState.weatherCustomLocation || 'Tùy chỉnh',
        temp_c: appState.weatherCustomTempC,
        feels_like_c: appState.weatherCustomTempC,
        humidity_pct: appState.weatherCustomHumidityPct,
        wind_kmh: appState.weatherCustomWindKmh,
        description: appState.weatherCustomDesc || 'Thời tiết tùy chỉnh',
      };
      updateWeatherDashboard(customInfo);
      appState.weatherMode = customMode;
      applyWeatherAccessory(customMode);
      checkPostRainRainbowTransition();
      updateStudioWeatherPreviewUi();
      syncWeatherUiAndTriggerEvent(customMode, 'auto', interactive || customMode !== prevMode);
      const summary = getResolvedWeatherSummary();
      const fxTag = summary.precip !== 'none' ? summary.precipLabelVi : summary.skyLabelVi;
      const msg = `[THỜI TIẾT CUSTOM] ${customInfo.location}: ${customInfo.temp_c.toFixed(1)}°C, Ẩm ${customInfo.humidity_pct}%, Gió ${customInfo.wind_kmh.toFixed(0)} km/h | ${summary.seasonLabelVi} - ${summary.timeLabelVi} - ${fxTag}.`;
      if (interactive) {
        showTelemetrySection('weather');
        pushDashboardAlert(msg);
        speak(msg);
      }
      return msg;
    }

    if (overrideMode !== 'auto') {
      appState.weatherMode = overrideMode;
      applyWeatherAccessory(overrideMode);
      checkPostRainRainbowTransition();
      updateStudioWeatherPreviewUi();
      syncWeatherUiAndTriggerEvent(overrideMode, overrideMode, interactive || overrideMode !== prevMode);
      const labels: Record<WeatherEffectMode, string> = {
        clear: 'Trời quang đãng (Mây trắng + Mặt trời nhẹ)',
        rain: 'Mưa rơi 3D + Mây Sấm Sét + Ô che mưa',
        hot: 'Nắng nóng 3D + Mặt Trời rực rỡ + Nón rơm & Kính râm',
        cold: 'Tuyết rơi 3D + Người Tuyết + Mũ Len ấm áp',
        wind: 'Gió xoáy 3D + Lốc xoáy & Mũ chong chóng',
        night: 'Ban đêm 3D + Trăng Sao + Vòng hào quang',
      };
      const msg = `[THỜI TIẾT 3D] Đã chuyển môi trường & phụ kiện sang: ${labels[overrideMode]}.`;
      if (interactive) {
        showTelemetrySection('weather');
        speak(msg);
      }
      return msg;
    }

    try {
      const cityParam = appState.weatherCityQuery || 'auto';
      const w = await invoke<WeatherInfo>('check_weather', { city: cityParam });
      updateWeatherDashboard(w);
      const mode = resolveWeatherModeFromInfo(w);
      appState.weatherMode = mode;
      applyWeatherAccessory(mode);
      checkPostRainRainbowTransition();
      updateStudioWeatherPreviewUi();
      syncWeatherUiAndTriggerEvent(mode, 'auto', interactive || mode !== prevMode);
      const summary = getResolvedWeatherSummary();
      const fxTag = summary.precip !== 'none' ? summary.precipLabelVi : summary.skyLabelVi;
      const msg = `[THỜI TIẾT LIVE] ${w.location}: ${w.temp_c.toFixed(1)}°C (cảm giác ${w.feels_like_c.toFixed(1)}°C), Độ ẩm ${w.humidity_pct}%, Gió ${w.wind_kmh.toFixed(1)} km/h - ${w.description} | ${summary.seasonLabelVi} - ${summary.timeLabelVi} - ${fxTag}.`;
      if (interactive) {
        showTelemetrySection('weather');
        pushDashboardAlert(msg);
        speak(msg);
      }
      return msg;
    } catch {
      const hour = new Date().getHours();
      const fallbackMode: WeatherEffectMode = hour >= 19 || hour < 5 ? 'night' : 'clear';
      appState.weatherMode = fallbackMode;
      applyWeatherAccessory(fallbackMode);
      checkPostRainRainbowTransition();
      updateStudioWeatherPreviewUi();
      syncWeatherUiAndTriggerEvent(fallbackMode, 'auto', interactive || fallbackMode !== prevMode);
      const msg = `[THỜI TIẾT 3D] Offline -> tự động đặt chế độ "${fallbackMode}".`;
      if (interactive) speak(msg);
      return msg;
    }
  };
  return interactive ? runWithToolAnim('weather_3d', exec) : exec();
}

let cachedNewsArticles: NewsArticleItem[] = [];

export function getCachedNewsArticles(): NewsArticleItem[] {
  return cachedNewsArticles;
}

export function getConfiguredNewsSource(): { mode: string; customUrl: string } {
  const mode = localStorage.getItem('mate_news_source') || 'multi_random';
  const customUrl = localStorage.getItem('mate_news_custom_url') || '';
  return { mode, customUrl };
}

export async function loadAndSpeakLiveNews(
  sourceOverride?: string,
  interactive = true
): Promise<string> {
  const exec = async () => {
    if (interactive) {
      appState.setState('SCANNING');
      spawnScanEffect(appState.posX, appState.posY);
    }
    const { mode, customUrl } = getConfiguredNewsSource();
    const requested = (sourceOverride || mode || 'multi_random').trim();

    const pool = ['znews', 'cafef', 'money', 'vnexpress'];
    let targetSource = requested;
    if (requested === 'multi_random') {
      targetSource = pool[Math.floor(Math.random() * pool.length)];
    } else if (requested === 'custom') {
      targetSource = customUrl.trim() || 'https://znews.vn';
    }

    try {
      let articles = await invoke<NewsArticleItem[]>('fetch_live_news', { source: targetSource }).catch(
        () => [] as NewsArticleItem[]
      );
      // Nếu chế độ ngẫu nhiên gặp nguồn lỗi tạm thời, thử các nguồn dự phòng trong danh sách
      if (articles.length === 0 && requested === 'multi_random') {
        for (const alt of pool) {
          if (alt === targetSource) continue;
          articles = await invoke<NewsArticleItem[]>('fetch_live_news', { source: alt }).catch(
            () => [] as NewsArticleItem[]
          );
          if (articles.length > 0) {
            targetSource = alt;
            break;
          }
        }
      }

      if (articles.length === 0) {
        const errMsg = `[TIN TỨC] Không tải được tin mới từ nguồn "${targetSource}". Kiểm tra lại mạng hoặc URL RSS.`;
        if (interactive) speak(errMsg);
        return errMsg;
      }

      cachedNewsArticles = articles;
      const badgeEl = document.getElementById('val-news-badge');
      if (badgeEl) badgeEl.textContent = articles[0].source.toUpperCase();

      const listEl = document.getElementById('news-feed-list');
      if (listEl) {
        listEl.innerHTML = '';
        articles.slice(0, 8).forEach((art, idx) => {
          const row = document.createElement('div');
          row.className = 'news-item-row';
          row.title = 'Click để mở bài báo gốc trong trình duyệt';

          const titleDiv = document.createElement('div');
          titleDiv.className = 'news-item-title';
          titleDiv.textContent = `${idx + 1}. ${art.title}`;

          const metaDiv = document.createElement('div');
          metaDiv.className = 'news-item-meta';
          metaDiv.textContent = `[${art.source}] ${art.pub_date || 'Mới nhất'}`;

          row.appendChild(titleDiv);
          row.appendChild(metaDiv);
          row.addEventListener('click', () => {
            if (art.link) {
              void runPcOpen(art.link, art.source);
            }
          });
          listEl.appendChild(row);
        });
      }

      const pickIdx = Math.min(articles.length - 1, Math.floor(Math.random() * Math.min(3, articles.length)));
      const top = articles[pickIdx];
      const second = articles[(pickIdx + 1) % articles.length];
      const spoken =
        articles.length > 1 && second.title !== top.title
          ? `[TIN MỚI - ${top.source.toUpperCase()}] 1) ${top.title} | 2) ${second.title}`
          : `[TIN MỚI - ${top.source.toUpperCase()}] ${top.title}`;

      if (interactive) {
        showTelemetrySection('news');
        appState.setState('WAVING');
        appState.setExpression('happy', 3.0);
        speak(spoken);
        pushDashboardAlert(`[NEWS ${top.source}] ${top.title}`);
        if (top.link) {
          showSuggestionButtons(
            () => void runPcOpen(top.link, top.source),
            () => { }
          );
        }
      }
      return spoken;
    } catch (err) {
      const errMsg = `[LỖI TIN TỨC] ${String(err)}`;
      if (interactive) speak(errMsg);
      return errMsg;
    } finally {
      if (interactive) scheduleScanIdleReset();
    }
  };
  return interactive
    ? runWithToolAnim('news', exec, (s) => !s.startsWith('[TIN TỨC] Không') && !s.startsWith('[LỖI'))
    : exec();
}

export function playEnglishVocabAudio(
  ...args: Parameters<EnglishCoachRunner['playEnglishVocabAudio']>
) {
  void getEnglishCoach().then((c) => c.playEnglishVocabAudio(...args));
}

export async function translateEnglishItemToVi(
  ...args: Parameters<EnglishCoachRunner['translateEnglishItemToVi']>
) {
  const c = await getEnglishCoach();
  return c.translateEnglishItemToVi(...args);
}

export async function translateCurrentEnglishLesson() {
  const c = await getEnglishCoach();
  return c.translateCurrentEnglishLesson();
}

export async function refreshEnglishVocabHistoryUi() {
  const c = await getEnglishCoach();
  return c.refreshEnglishVocabHistoryUi();
}

export async function loadNextEnglishLesson(
  ...args: Parameters<EnglishCoachRunner['loadNextEnglishLesson']>
) {
  const c = await getEnglishCoach();
  return c.loadNextEnglishLesson(...args);
}

export async function runEnglishMiniQuiz() {
  const c = await getEnglishCoach();
  return c.runEnglishMiniQuiz();
}

export function getCurrentEnglishVocabItem(): EnglishVocabItemType {
  return _englishCoachInstance
    ? _englishCoachInstance.getCurrentEnglishVocabItem()
    : _pendingEnglishVocabItem;
}

export function setCurrentEnglishVocabItem(item: EnglishVocabItemType) {
  _pendingEnglishVocabItem = item;
  _hasPendingEnglishVocabItem = true;
  if (_englishCoachInstance) {
    _englishCoachInstance.setCurrentEnglishVocabItem(item);
  }
}

export async function askEnglishCoachAi(
  ...args: Parameters<EnglishCoachRunner['askEnglishCoachAi']>
) {
  const c = await getEnglishCoach();
  return c.askEnglishCoachAi(...args);
}

export async function triggerRandomFeatureOrEffect(interactive = true): Promise<string> {
  const fxName = triggerRandomSpecial3DEffect(appState.posX, appState.posY);
  const fxLabels: Record<string, string> = {
    meteor_shower: 'Mưa Sao Băng 3D',
    aurora_ring: 'Vòng Cực Quang Đa Sắc',
    cyber_fireworks: 'Pháo Hoa 3D Cyber',
    starlight_fountain: 'Đài Phun Ánh Sao',
    matrix_pulse: 'Sóng Dữ Liệu Matrix',
    plasma_nova: 'Vụ Nổ Plasma Nova 3D',
    sakura_vortex: 'Lốc Xoáy Hoa Anh Đào',
    cyber_dna_helix: 'Chuỗi Xoắn Kép Cyber DNA',
    golden_jackpot: 'Suối Vàng Thần Tài',
  };
  const roll = Math.random();
  if (roll < 0.42) {
    const picked = playRandomClipFromDeck();
    appState.setExpression('happy', picked.defaultDuration + 0.4);
    const msg = `[HIỆU ỨNG & HOẠT ẢNH 3D] ${fxLabels[fxName] || fxName} + diễn "${picked.label}"!`;
    if (interactive) speak(msg);
    return msg;
  }
  if (roll < 0.56) {
    const heroSig = getCostumeSignatureByAccessory(appState.activeAccessory);
    if (heroSig) {
      previewClip(heroSig.clipId);
      appState.setExpression(heroSig.expression, 4.8);
      const msg = heroSig.catchphrase;
      if (interactive) speak(msg);
      return msg;
    }
    const hats: AccessoryType[] = ['crown', 'cyber_visor', 'headset', 'bamboo_copter', 'halo'];
    const randomHat = hats[Math.floor(Math.random() * hats.length)];
    clearTemporaryAccessoryTimer();
    equipAccessory3D(randomHat, false);
    appState.setState('DANCING');
    appState.setExpression('happy', 3.2);
    const msg = `[HIỆU ỨNG RANDOM] Bùng nổ ${fxLabels[fxName] || fxName} + đội phụ kiện "${randomHat}"!`;
    if (interactive) speak(msg);
    return msg;
  }
  if (roll < 0.68) {
    triggerTerritoryDefenseMode(true);
    return `[HIỆU ỨNG RANDOM] ${fxLabels[fxName] || fxName} + Bảo Vệ Lãnh Thổ (Random Vũ Khí 3D)!`;
  }
  if (roll < 0.78) {
    return triggerWindowSwing();
  }
  if (roll < 0.87) {
    return syncLiveWeather3D('auto', interactive);
  }
  if (roll < 0.94) {
    return loadAndSpeakLiveNews(undefined, interactive);
  }
  return loadNextEnglishLesson('random', interactive);
}

let _heuristicRouterInstance: HeuristicCommandRouter | null = null;
async function getHeuristicRouter(): Promise<HeuristicCommandRouter> {
  if (_heuristicRouterInstance) return _heuristicRouterInstance;
  const { createHeuristicCommandRouter } = await loadHeuristicRouterModule();
  _heuristicRouterInstance = createHeuristicCommandRouter({
    speak: (msg) => speak(msg),
    pushChatHistory: (role, content) => pushChatHistory(role, content),
    recordLearnedCommand: (cmd) => recordLearnedCommand(cmd),
    executeChainedHeuristicCommands: (txt) => executeChainedHeuristicCommands(txt),
    generateDailySummary: (ins) => generateDailySummary(ins),
    runMemoryCheck: (interactive) => runMemoryCheck(interactive),
    runBrowserHistoryCheck: (interactive) => runBrowserHistoryCheck(interactive),
    runGeminiVisionScreen: (q) => runGeminiVisionScreen(q),
    runProcessManager: (action, target, interactive) => runProcessManager(action, target, interactive),
    runDeepSystemControl: (action, param, interactive) => runDeepSystemControl(action, param, interactive),
    runSmartDbSupportBriefing: (autoRestore) => runSmartDbSupportBriefing(autoRestore),
    syncLiveWeather3D: (mode, interactive, city) => syncLiveWeather3D(mode, interactive, city),
    loadAndSpeakLiveNews: (sourceOverride, interactive) => loadAndSpeakLiveNews(sourceOverride, interactive),
    runEnglishMiniQuiz: () => runEnglishMiniQuiz(),
    loadNextEnglishLesson: (topicOverride, interactive) => loadNextEnglishLesson(topicOverride, interactive),
    triggerRandomFeatureOrEffect: (interactive) => triggerRandomFeatureOrEffect(interactive),
    runPortManager: (action, port, interactive) => runPortManager(action, port, interactive),
    runGitStatusCheck: (repoPath, interactive) => runGitStatusCheck(repoPath, interactive),
    runClipboardHistoryCheck: (interactive) => runClipboardHistoryCheck(interactive),
    createCustomMacroFromText: (name, cmdText) => createCustomMacroFromText(name, cmdText),
    runMacroRoutine: (name, interactive) => runMacroRoutine(name, interactive),
    runClipboardTool: (action, text, interactive) => runClipboardTool(action, text, interactive),
    runSmartWebSearch: (engine, query, interactive) => runSmartWebSearch(engine, query, interactive),
    runOcrAndSummarize: (interactive) => runOcrAndSummarize(interactive),
    runOpenLatestScreenshot: (openFolder) => runOpenLatestScreenshot(openFolder),
    runHardwareAction: (action) => runHardwareAction(action),
    runPcMedia: (action) => runPcMedia(action),
    runPcOpen: (target, label) => runPcOpen(target, label),
    runPcOpenFile: (pathQuery) => runPcOpenFile(pathQuery),
    runPcScreenshot: () => runPcScreenshot(),
  });
  return _heuristicRouterInstance;
}

export async function tryRunDevMacroWeatherEdgeCommand(
  ...args: Parameters<HeuristicCommandRouter['tryRunDevMacroWeatherEdgeCommand']>
) {
  const router = await getHeuristicRouter();
  return router.tryRunDevMacroWeatherEdgeCommand(...args);
}

export async function fallbackHeuristicCommandHandler(
  ...args: Parameters<HeuristicCommandRouter['fallbackHeuristicCommandHandler']>
) {
  const router = await getHeuristicRouter();
  return router.fallbackHeuristicCommandHandler(...args);
}

async function saveSemanticMemory(text: string) {
  if (!isOllamaOnline || text.trim().length < 6) return;
  try {
    const emb = await invoke<number[]>('embed_ollama', {
      model: ollamaModel,
      text: text.trim(),
    });
    if (emb.length > 0) {
      await invoke('memory_save_embedding', { content: text.trim(), embedding: emb });
    }
  } catch {
    // Bỏ qua nếu model không hỗ trợ embeddings
  }
}

async function searchSemanticMemory(query: string): Promise<string[]> {
  if (!isOllamaOnline || query.trim().length < 4) return [];
  try {
    const task = (async () => {
      const emb = await invoke<number[]>('embed_ollama', {
        model: ollamaModel,
        text: query.trim(),
      });
      if (!emb || emb.length === 0) return [] as string[];
      return await invoke<string[]>('memory_search_similar', {
        queryEmbedding: emb,
        topK: 2,
      });
    })();
    const timeout = new Promise<string[]>((resolve) => setTimeout(() => resolve([]), 900));
    return await Promise.race([task, timeout]);
  } catch {
    return [];
  }
}

async function generateDailySummary(ins: MemoryInsights): Promise<string> {
  const appsText =
    ins.top_apps_today.length > 0
      ? ins.top_apps_today
        .map((a) => `${a.app_title} (${Math.max(1, Math.round(a.total_sec / 60))} phút)`)
        .join(', ')
      : 'Chưa có dữ liệu ứng dụng';
  const rulesText =
    ins.profile_facts.length > 0
      ? ins.profile_facts.map((f) => `${f.key}: ${f.value}`).join('; ')
      : 'Chưa có quy tắc';

  let summary = `Hôm nay bạn dùng nhiều nhất: ${appsText}. Đã ghi nhớ ${ins.profile_facts.length} thông tin/quy tắc và ${ins.total_chat_count} lượt tương tác.`;
  if (routerHealthyCount > 0 || isOllamaOnline || geminiApiKey.trim()) {
    try {
      const sumSys =
        'Tóm tắt ngắn gọn trong 1-2 câu bằng tiếng Việt có dấu (không emoji) về hoạt động hôm nay của chủ nhân.';
      const res = await askHybridLlm(
        sumSys,
        sumSys,
        [
          {
            role: 'user',
            content: `Ứng dụng hôm nay: ${appsText}. Quy tắc/thông tin: ${rulesText}. Tổng chat: ${ins.total_chat_count}.`,
          },
        ],
        shouldRouteToGemini('', true)
      );
      if (res.reply) summary = res.reply;
    } catch {
      // Dùng summary mặc định
    }
  }
  await invoke('memory_save_daily_summary', { summary }).catch(() => { });
  const summaryEl = document.getElementById('dash-mem-summary');
  if (summaryEl) summaryEl.textContent = summary;
  return summary;
}

let lastToolOutputSummary = '';

interface ToolCallCapture {
  summary: string;
  okOverride?: boolean;
  images: string[];
}

/**
 * Điều phối Tool kèm kết quả & tóm tắt cô lập theo từng lời gọi
 * (an toàn khi chạy song song Promise.all, không ghi đè summary lẫn nhau).
 */
export async function dispatchAiToolCallWithSummary(
  toolCall: ToolCallItem
): Promise<{ executed: boolean; ok: boolean; summary: string; images: string[] }> {
  const toolName = String(toolCall.tool || '').toLowerCase().trim();
  fireAnimationTrigger('tool', toolName, 'start');
  activeToolAnimDepth++;
  const capture: ToolCallCapture = { summary: '', images: [] };
  let executed = false;
  let ok = false;
  try {
    executed = await dispatchAiToolCallInner(toolCall, capture);
    ok = executed && (capture.okOverride ?? !/^\[[^\]]*(?:LỖI|ERROR|FAILED|STOPPED)\b/i.test(capture.summary));
  } finally {
    activeToolAnimDepth = Math.max(0, activeToolAnimDepth - 1);
    fireAnimationTrigger('tool', toolName, ok ? 'success' : 'error');
  }
  const summary = capture.summary || (ok ? 'Thực thi thành công.' : 'Thực thi thất bại.');
  return { executed, ok, summary, images: capture.images };
}

/**
 * Bọc lớp điều phối Tool để phát trigger hoạt ảnh (start / success / error)
 * cho Animation Binder mà không chạm vào logic từng tool.
 */
export async function dispatchAiToolCall(toolCall: ToolCallItem): Promise<boolean> {
  const res = await dispatchAiToolCallWithSummary(toolCall);
  lastToolOutputSummary = res.summary;
  return res.executed;
}

async function dispatchAiToolCallInner(
  toolCall: ToolCallItem,
  capture: ToolCallCapture
): Promise<boolean> {
  const { tool, params } = toolCall;
  const toolName = tool.toLowerCase().trim();
  const setSummary = (s: string, okOverride?: boolean) => {
    capture.summary = s;
    capture.okOverride = okOverride;
  };

  try {
    switch (toolName) {
      case 'open_file': {
        const filePath = String(params.path || params.file || params.target || '').trim();
        if (filePath) {
          const result = await openDesktopTarget(filePath, filePath, true);
          setSummary(result.summary, result.ok);
          return true;
        }
        break;
      }
      case 'open_app': {
        const rawTarget = String(params.target || params.app || params.url || '').trim();
        if (rawTarget) {
          const { resolveToolTarget } = await loadHeuristicRouterModule();
          const resolved = resolveToolTarget(rawTarget);
          const label = params.label || resolved.label;
          const result = await openDesktopTarget(resolved.target, label);
          setSummary(result.summary, result.ok);
          return true;
        }
        break;
      }
      case 'open_folder': {
        const rawFolder = String(params.path || params.folder || '').trim().toLowerCase();
        let target = params.path || '.';
        let label = 'Thư mục';
        if (['desktop', 'màn hình'].includes(rawFolder)) {
          target = '%USERPROFILE%\\Desktop';
          label = 'Desktop';
        } else if (['download', 'downloads', 'tải về'].includes(rawFolder)) {
          target = '%USERPROFILE%\\Downloads';
          label = 'Downloads';
        } else if (['document', 'documents', 'tài liệu'].includes(rawFolder)) {
          target = '%USERPROFILE%\\Documents';
          label = 'Documents';
        }
        const result = await openDesktopTarget(target, label);
        setSummary(result.summary, result.ok);
        return true;
      }
      case 'control_window': {
        const action = String(params.action || '').toLowerCase().trim();
        if (action === 'shrink') startPhysicalResize('shrink');
        else if (action === 'expand') startPhysicalResize('expand');
        else if (action === 'push_left') startPhysicalPush(-1);
        else if (action === 'push_right') startPhysicalPush(1);
        else if (action === 'minimize') await performWindowAction('minimize');
        else if (action === 'maximize') await performWindowAction('maximize');
        else if (action === 'center') await arrangeDesktopWindows('center');
        else if (action === 'split_2') await arrangeDesktopWindows('split_2');
        else if (action === 'grid') await arrangeDesktopWindows('grid');
        else if (action === 'cascade') await arrangeDesktopWindows('cascade');
        else if (action === 'climb') triggerClimbWindow();
        else if (action === 'swing' || action === 'window_swing') triggerWindowSwing();
        else if (action === 'explore') await triggerExploreInsideWindow();
        else if (action === 'interact') await triggerInteractInsideWindow();
        return true;
      }
      case 'swim': {
        const action = String(params.action || 'start').toLowerCase().trim();
        if (action === 'stop' || action === 'end' || action === 'shore') {
          triggerStopSwimming(true);
        } else {
          triggerStartSwimming(true);
        }
        return true;
      }
      case 'character_action': {
        const action = String(
          params.action ||
          params.target ||
          params.type ||
          (params.raw && params.raw.match(/action["':\s]+([a-zA-Z0-9_]+)/i)?.[1]) ||
          ''
        ).toLowerCase().trim();
        if (action === 'dance') {
          if (danceCb) danceCb();
          else triggerBackflip();
        } else if (action === 'backflip' || action === 'flip') {
          triggerBackflip();
        } else if (action === 'spin') {
          triggerSpin();
        } else if (action === 'wheel_roll' || action === 'roll') {
          await triggerDuckWheelRoll();
        } else if (action === 'radar' || action === 'scan') {
          await triggerDuckRadarScan();
        } else if (action === 'sleep') {
          await triggerDuckSleepMode();
        } else if (action === 'blackhole' || action === 'teleport' || action === 'warp') {
          triggerBlackHoleTeleport();
        } else if (action === 'feed' || action === 'eat') {
          triggerSpawnRandomFood(true);
        } else if (action === 'jump_window' || action === 'jump') {
          triggerJumpToWindow();
        } else if (action === 'climb') {
          triggerClimbWindow();
        } else if (action === 'swing' || action === 'window_swing') {
          triggerWindowSwing();
        } else if (action === 'paper_crash' || action === 'crash_window') {
          triggerWindowPaperCrash();
        } else if (action === 'hulk' || action === 'hulk_rage') {
          triggerHulkRageMode();
        } else if (action === 'switch_duck') {
          await clearCachedVrm();
          createMicroDuckCharacter();
          spawnParticles(appState.posX, appState.posY - 90, 14, 0x76b900);
        } else if (action === 'switch_idol') {
          await clearCachedVrm();
          createDetailedAnimeCharacter();
          spawnParticles(appState.posX, appState.posY - 90, 10, 0x38bdf8);
        } else if (action === 'random' || action === 'ngau_nhien' || action === 'random_clip') {
          const picked = playRandomClipFromDeck();
          appState.setExpression('happy', picked.defaultDuration + 0.4);
        } else {
          const clipAliases: Record<string, string> = {
            salute: 'cyber_salute',
            cyber_salute: 'cyber_salute',
            gym: 'gym_pump',
            gym_pump: 'gym_pump',
            saiyan: 'super_saiyan_charge',
            super_saiyan_charge: 'super_saiyan_charge',
            photo: 'paparazzi_pose',
            paparazzi_pose: 'paparazzi_pose',
            hologram: 'hologram_code',
            hologram_code: 'hologram_code',
            love: 'love_serenade',
            love_serenade: 'love_serenade',
            celebrate: 'celebrate_backhop',
            celebrate_backhop: 'celebrate_backhop',
            flop: 'dramatic_flop',
            dramatic_flop: 'dramatic_flop',
            read: 'reading_study',
            books: 'reading_study',
            reading_study: 'reading_study',
            pipe: 'pipe_ponder',
            pipe_ponder: 'pipe_ponder',
            coffee: 'coffee_sip',
            coffee_sip: 'coffee_sip',
            royal: 'royal_parade',
            parade: 'royal_parade',
            royal_parade: 'royal_parade',
            thinking: 'ai_thinking_orbit',
            ai_thinking_orbit: 'ai_thinking_orbit',
            flutter: 'wing_flutter_joy',
            wing_flutter_joy: 'wing_flutter_joy',
            bow: 'polite_bow',
            nod: 'nod',
            shake: 'head_shake',
            think: 'think',
            typing: 'typing',
            idea: 'eureka_idea',
            eureka: 'eureka_idea',
            detective: 'detective_scan',
            guard: 'focus_guard',
            focus: 'focus_guard',
            dizzy: 'dizzy_spin',
            poke: 'poke_giggle',
            explain: 'chat_explain',
            groove: 'groove',
            cheer: 'cheer',
            victory: 'victory',
            stalk: 'stalking_crouch',
            wake: 'wake_stretch',
            stretch: 'stretch',
            levitate: 'levitate',
            chomp: 'chomp',
            sneeze: 'sneeze',
            shiver: 'shiver',
            facepalm: 'facepalm',
            jelly: 'jelly',
            twirl: 'twirl',
            hop: 'hop',
          };
          const resolvedClip = clipAliases[action] || (getClipById(action) ? action : '');
          if (resolvedClip) {
            previewClip(resolvedClip);
          } else {
            playRandomClipFromDeck();
          }
        }
        return true;
      }
      case 'telemetry': {
        const type = String(
          params.type ||
          params.target ||
          params.action ||
          (params.raw && params.raw.match(/type["':\s]+([a-zA-Z0-9_]+)/i)?.[1]) ||
          ''
        ).toLowerCase().trim();
        if (type === 'hardware' || type === 'cpu' || type === 'ram') {
          const hw = await runHardwareCheck(false);
          showTelemetrySection('hw');
          pushDashboardAlert(hw);
          setSummary(hw);
        } else if (type === 'network' || type === 'ping' || type === 'wifi') {
          const net = await runNetworkCheck(false);
          showTelemetrySection('net');
          pushDashboardAlert(net);
          setSummary(net);
        } else if (type === 'app_metrics' || type === 'metrics' || type === 'app') {
          const am = await runCheckAppMetrics(false);
          showTelemetrySection('app_metrics');
          pushDashboardAlert(am);
          setSummary(am);
        } else if (type === 'bitcoin' || type === 'btc' || type === 'coin') {
          const btc = await runBitcoinCheck(false);
          showTelemetrySection('btc');
          pushDashboardAlert(btc);
          setSummary(btc);
        } else if (type === 'weather') {
          const wt = await runWeatherCheck(params.city, false);
          pushDashboardAlert(wt);
          setSummary(wt);
        }
        return true;
      }
      case 'hardware': {
        const action = String(
          params.action ||
          params.target ||
          params.type ||
          (params.raw && params.raw.match(/action["':\s]+([a-zA-Z0-9_]+)/i)?.[1]) ||
          ''
        ).toLowerCase().trim();
        if (action === 'clean_ram') {
          setSummary(await runHardwareAction('clean_ram', false));
        } else if (action === 'brightness_up') {
          setSummary(await runHardwareAction('brightness_up', false));
        } else if (action === 'brightness_down') {
          setSummary(await runHardwareAction('brightness_down', false));
        } else if (action === 'taskmgr') {
          setSummary(await runHardwareAction('taskmgr', false));
        } else if (action === 'lock_screen' || action === 'lock') {
          await invoke('lock_pc_screen').catch(() => { });
          setSummary('Đã khóa màn hình Windows.');
        }
        return true;
      }
      case 'media': {
        const rawAct = String(
          params.action ||
          params.target ||
          params.type ||
          (params.raw && params.raw.match(/action["':\s]+([a-zA-Z0-9_]+)/i)?.[1]) ||
          ''
        ).toLowerCase().trim();
        const mediaAlias: Record<string, 'vol_up' | 'vol_down' | 'mute' | 'play_pause' | 'next' | 'prev'> = {
          vol_up: 'vol_up',
          up: 'vol_up',
          volume_up: 'vol_up',
          vol_down: 'vol_down',
          down: 'vol_down',
          volume_down: 'vol_down',
          mute: 'mute',
          play_pause: 'play_pause',
          play: 'play_pause',
          pause: 'play_pause',
          next: 'next',
          prev: 'prev',
          previous: 'prev',
        };
        const mapped = mediaAlias[rawAct];
        if (mapped) {
          await runPcMedia(mapped);
          return true;
        }
        break;
      }
      case 'vision': {
        await runGeminiVisionScreen(String(params.query || ''));
        return true;
      }
      case 'screenshot':
      case 'ocr': {
        const mode = String(
          params.mode ||
          params.action ||
          params.type ||
          (toolName === 'ocr' ? 'ocr' : 'capture')
        ).toLowerCase().trim();
        if (mode === 'ocr' || mode === 'read') {
          capture.summary = await runOcrAndSummarize(true);
        } else if (mode === 'open') {
          await runOpenLatestScreenshot(false);
          capture.summary = 'Đã mở ảnh chụp màn hình gần nhất.';
        } else {
          capture.summary = await runPcScreenshot();
        }
        return true;
      }
      case 'timer':
      case 'reminder': {
        const act = String(params.action || '').toLowerCase().trim();
        if (act === 'stop' || act === 'cancel' || act === 'off') {
          capture.summary = stopCustomTimer();
          return true;
        }
        let mins = Number(params.minutes ?? params.mins ?? params.duration ?? params.time ?? 0);
        if (!Number.isFinite(mins) || mins <= 0) {
          const secs = Number(params.seconds ?? params.sec ?? 0);
          mins = secs > 0 ? secs / 60 : 5;
        }
        const taskNote = String(params.task || params.note || params.label || params.message || 'Hẹn giờ').trim();
        capture.summary = startCustomTimer(mins, taskNote);
        return true;
      }
      case 'process':
      case 'process_manager': {
        const rawAct = String(
          params.action ||
          params.type ||
          (params.raw && params.raw.match(/action["':\s]+([a-zA-Z0-9_]+)/i)?.[1]) ||
          'top'
        ).toLowerCase().trim();
        const act: 'top' | 'kill' =
          rawAct === 'kill' || rawAct === 'close' || rawAct === 'stop' ? 'kill' : 'top';
        const target = String(params.target || params.name || params.app || '').trim();
        capture.summary = await runProcessManager(act, target, false);
        return true;
      }
      case 'web_search':
      case 'search': {
        const engine = String(params.engine || params.site || 'google').trim();
        const query = String(params.query || params.q || params.keyword || params.target || '').trim();
        capture.summary = await runSmartWebSearch(engine, query, true);
        return true;
      }
      case 'sticky_note':
      case 'note': {
        const act = String(params.action || params.type || 'pin').toLowerCase().trim();
        if (act === 'clear' || act === 'delete' || act === 'reset') {
          capture.summary = await clearStickyNotes();
          return true;
        }
        const noteText = String(params.text || params.content || params.note || params.target || '').trim();
        const saveDesktop =
          act === 'save_desktop' || act === 'save' || act === 'desktop' || Boolean(params.save_desktop);
        const scheduleTime = String(params.time || params.schedule_time || '').trim();
        const repeatDaily = Boolean(params.daily ?? params.repeat_daily);
        if (noteText) {
          capture.summary = await pinStickyNote(noteText, saveDesktop, scheduleTime, repeatDaily);
          return true;
        }
        toggleStickyNotesWidget(true);
        capture.summary = 'Đã mở bảng Ghi chú & Lịch hẹn trên màn hình.';
        return true;
      }
      case 'clipboard': {
        const actRaw = String(params.action || params.type || 'read').toLowerCase().trim();
        const clipAction: 'read' | 'summarize' | 'translate' | 'copy' =
          actRaw === 'copy' || actRaw === 'write' || actRaw === 'set'
            ? 'copy'
            : actRaw === 'summarize' || actRaw === 'summary'
              ? 'summarize'
              : actRaw === 'translate'
                ? 'translate'
                : 'read';
        const clipText = String(params.text || params.content || '').trim();
        capture.summary = await runClipboardTool(clipAction, clipText, false);
        return true;
      }
      case 'system_control':
      case 'system': {
        const act = String(
          params.action ||
          params.type ||
          (params.raw && params.raw.match(/action["':\s]+([a-zA-Z0-9_]+)/i)?.[1]) ||
          ''
        ).toLowerCase().trim();
        const param = String(params.param || params.target || params.minutes || '').trim();
        if (act) {
          capture.summary = await runDeepSystemControl(act, param, false);
          return true;
        }
        break;
      }
      case 'workspace':
      case 'briefing':
      case 'db_support': {
        const act = String(params.action || 'briefing').toLowerCase().trim();
        capture.summary = await runSmartDbSupportBriefing(
          act === 'restore' || act === 'launch' || act === 'open'
        );
        return true;
      }
      case 'desktop_icon': {
        const action = String(
          params.action ||
          (params.raw && params.raw.match(/action["':\s]+([a-zA-Z0-9_]+)/i)?.[1]) ||
          'drag'
        ).toLowerCase().trim();
        if (action === 'circle' || action === 'grid' || action === 'restore') {
          return await arrangeDesktopIcons(action);
        }
        const iconName = String(
          params.name ||
          params.target ||
          (params.raw && params.raw.match(/name["':\s]+([^,}]+)/i)?.[1]) ||
          ''
        ).trim();
        return await startDragDesktopIcon(iconName);
      }
      case 'accessory': {
        const accType = String(
          params.type ||
          params.target ||
          params.action ||
          (params.raw && params.raw.match(/type["':\s]+([a-zA-Z0-9_]+)/i)?.[1]) ||
          'random'
        ).toLowerCase().trim() as AccessoryType | 'random';
        clearTemporaryAccessoryTimer();
        equipAccessory3D(accType, true);
        return true;
      }
      case 'goose_mode': {
        triggerGooseMischiefMode(true);
        return true;
      }
      case 'beat_dance': {
        triggerManualBeatDance();
        return true;
      }
      case 'port_manager':
      case 'port': {
        const actRaw = String(params.action || 'list').toLowerCase().trim();
        const act: 'list' | 'kill' = actRaw === 'kill' || actRaw === 'close' ? 'kill' : 'list';
        const portNum = Number(params.port ?? params.target ?? 0) || undefined;
        capture.summary = await runPortManager(act, portNum, false);
        return true;
      }
      case 'git_status':
      case 'git': {
        const dirPath = String(params.path || '').trim();
        setSummary(await runGitStatusCheck(dirPath, false));
        return true;
      }
      case 'clipboard_history': {
        const act = String(params.action || 'list').toLowerCase().trim();
        if (act === 'clear') {
          await invoke('clipboard_history_clear').catch(() => { });
          capture.summary = 'Đã xóa lịch sử Clipboard trong SQLite.';
        } else {
          capture.summary = await runClipboardHistoryCheck(false);
        }
        return true;
      }
      case 'macro':
      case 'routine': {
        const act = String(params.action || 'run').toLowerCase().trim();
        const name = String(params.name || params.target || '').trim();
        if (act === 'create' || act === 'add') {
          const cmds = String(params.commands || params.actions || '').trim();
          capture.summary = await createCustomMacroFromText(name, cmds);
        } else if (act === 'list') {
          capture.summary = await runMacroRoutine('list', false);
        } else {
          capture.summary = await runMacroRoutine(name || 'list', false);
        }
        return true;
      }
      case 'weather_3d':
      case 'weather': {
        const rawMode = String(params.mode || params.type || 'auto').toLowerCase().trim();
        const city = params.city ? String(params.city).trim() : undefined;
        const validModes = ['auto', 'clear', 'rain', 'hot', 'cold', 'wind', 'night'];
        const mode = (validModes.includes(rawMode) ? rawMode : 'auto') as WeatherEffectMode | 'auto';
        setSummary(await syncLiveWeather3D(mode, true, city));
        return true;
      }
      case 'tarot': {
        toggleTarotModal(true);
        capture.summary = 'Đã mở bàn trải bài Tarot & Tử Vi 6H.';
        return true;
      }
      case 'mini_screen': {
        toggleMiniScreenPanel(true, 'web');
        capture.summary = 'Đã mở Màn Hình Mini (PiP).';
        return true;
      }
      case 'news':
      case 'read_news': {
        const src = String(params.source || params.url || '').trim();
        setSummary(await loadAndSpeakLiveNews(src || undefined, true));
        return true;
      }
      case 'english':
      case 'learn_english': {
        const act = String(params.action || 'learn').toLowerCase().trim();
        const topic = params.topic ? String(params.topic).trim() : undefined;
        const word = params.word || params.query || params.target ? String(params.word || params.query || params.target).trim() : undefined;
        if (act === 'open_coach' || act === 'coach' || act === 'flashcard' || act === 'lookup' || act === 'search' || act === 'speak' || act === 'srs') {
          window.dispatchEvent(
            new CustomEvent('duck-open-english-coach', {
              detail: {
                tab: act === 'speak' ? 'speak' : act === 'srs' ? 'srs' : 'learn',
                wordQuery: word,
              },
            })
          );
          capture.summary = word
            ? `Đã mở Duck English Coach và tra từ "${word}".`
            : 'Đã mở Duck English Coach Studio 4 Tab.';
        } else if (act === 'quiz' || act === 'test') {
          capture.summary = await runEnglishMiniQuiz();
        } else {
          capture.summary = await loadNextEnglishLesson(topic, true);
        }
        return true;
      }
      case 'random_fx':
      case 'random_effect': {
        capture.summary = await triggerRandomFeatureOrEffect(true);
        return true;
      }
      case 'edge_peek':
      case 'focus_mode': {
        const act = String(params.action || 'toggle').toLowerCase().trim();
        const force = act === 'on' || act === 'start' || act === 'enable'
          ? true
          : act === 'off' || act === 'stop' || act === 'disable'
            ? false
            : undefined;
        capture.summary = toggleEdgePeekMode(force);
        return true;
      }
      case 'custom_skill': {
        const skillId = String(params.id || params.skill_id || '').trim();
        const rawArgs: Record<string, unknown> =
          params.args && typeof params.args === 'object'
            ? { ...(params.args as Record<string, unknown>) }
            : {};
        const primaryPinned = getPrimaryPinnedFile();
        if (primaryPinned?.filePath) {
          for (const key of Object.keys(rawArgs)) {
            const kLow = key.toLowerCase();
            if (
              (kLow.includes('path') || kLow.includes('file')) &&
              typeof rawArgs[key] === 'string' &&
              !String(rawArgs[key]).trim()
            ) {
              rawArgs[key] = primaryPinned.filePath;
            }
          }
        }
        if (skillId) {
          const skillDef = getCachedCustomSkills().find((s) => s.id === skillId);
          if (skillDef && isSendChatSkill(skillDef)) {
            const lastUserMsg =
              [...chatHistory].reverse().find((m) => m.role === 'user')?.content || '';
            const unsafeReason = validateSendChatSkillArgs(lastUserMsg, rawArgs);
            if (unsafeReason) {
              setSummary(`[AN TOÀN] ${unsafeReason}`, false);
              return true;
            }
          }
          capture.summary = await executeSavedSkillWithSelfHeal(
            skillId,
            rawArgs,
            (msg) => setStreamSpeechText(msg)
          );
          if (/^\[SKILL (?:LỖI|ERROR)/.test(capture.summary)) capture.okOverride = false;
          return true;
        }
        break;
      }
      case 'pack_skill': {
        const targetTool = String(params.tool || params.name || params.id || '').trim();
        const rawArgsObj =
          params.args && typeof params.args === 'object'
            ? (params.args as Record<string, unknown>)
            : {};
        if (targetTool) {
          const lastUserMsg =
            [...chatHistory].reverse().find((m) => m.role === 'user')?.content || '';
          const needsClearScreen =
            /zalo|screen|capture|screenshot|mouse|keyboard|uia|window|ocr|click|desktop|vision|snip/i.test(
              targetTool
            );
          setStreamSpeechText(`[PACK SKILL] Đang thực thi ${targetTool}...`);
          emitTurnStatus('TOOL', `${toolSource(targetTool)} · ${targetTool}...`);
          if (needsClearScreen) {
            window.dispatchEvent(new CustomEvent('duck-overlay-temp-hide', { detail: { hide: true } }));
            await new Promise((r) => setTimeout(r, 120));
          }
          let res: PackExecResult;
          try {
            res = await raceWithTimeoutAndAbort(
              invoke<PackExecResult>('pack_execute_skill', {
                toolName: targetTool,
                argsJson: JSON.stringify(rawArgsObj),
                userQuery: lastUserMsg || null,
              }),
              40000,
              `chạy skill ${targetTool}`,
              activeTurnSeq
            );
          } finally {
            if (needsClearScreen) {
              window.dispatchEvent(new CustomEvent('duck-overlay-temp-hide', { detail: { hide: false } }));
            }
          }
          emitTurnStatus(
            'TOOL_DONE',
            `${res.ok ? 'Xong' : 'Lỗi'} ${res.tool_name} (${res.duration_ms}ms)`
          );
          if (res.ok) executedToolsThisTurn.push(res.tool_name);
          const basePrefix = res.tool_name.split('__')[0] || res.tool_name;
          richTraceThisTurn.push({
            tool: res.tool_name,
            pack: res.pack || 'auto_skills',
            module_name: res.module_name ? res.module_name : basePrefix.startsWith('skill_') ? basePrefix : `skill_${basePrefix}`,
            args: rawArgsObj,
            ok: res.ok,
            elapsed_ms: res.duration_ms,
            mem_ref: res.mem_ref || undefined,
            error: res.ok ? undefined : res.error,
            created_files: res.created_files,
          });
          for (const fp of res.created_files || []) {
            if (/\.(png|jpg|jpeg|webp|gif|svg)$/i.test(fp) && !capture.images.includes(fp)) {
              capture.images.push(fp);
            }
          }
          setSummary(res.ok ? res.summary_text : res.error || res.summary_text, res.ok);
          return true;
        }
        break;
      }
      case 'pack_pipeline': {
        const rawSteps = Array.isArray(params.steps) ? params.steps : [];
        if (rawSteps.length > 0) {
          const lastUserMsg =
            [...chatHistory].reverse().find((m) => m.role === 'user')?.content || '';
          const mappedSteps = rawSteps.map((st: Record<string, unknown>) => ({
            tool: String(st.tool || st.name || ''),
            args_json:
              typeof st.args_json === 'string'
                ? st.args_json
                : JSON.stringify(st.args || {}),
            save_as: String(st.save_as || ''),
          }));
          const needsClearScreen = mappedSteps.some((st) =>
            /zalo|screen|capture|screenshot|mouse|keyboard|uia|window|ocr|click|desktop|vision|snip/i.test(
              st.tool
            )
          );
          setStreamSpeechText(`[PACK PIPELINE] Đang chạy chuỗi ${mappedSteps.length} bước ($mem_N)...`);
          if (needsClearScreen) {
            window.dispatchEvent(new CustomEvent('duck-overlay-temp-hide', { detail: { hide: true } }));
            await new Promise((r) => setTimeout(r, 120));
          }
          let results: PackExecResult[];
          try {
            results = await invoke<PackExecResult[]>('pack_execute_pipeline', {
              steps: mappedSteps,
              userQuery: lastUserMsg || null,
            });
          } finally {
            if (needsClearScreen) {
              window.dispatchEvent(new CustomEvent('duck-overlay-temp-hide', { detail: { hide: false } }));
            }
          }
          for (const r of results) {
            if (r.ok) executedToolsThisTurn.push(r.tool_name);
            const basePrefix = r.tool_name.split('__')[0] || r.tool_name;
            richTraceThisTurn.push({
              tool: r.tool_name,
              pack: r.pack || 'auto_skills',
              module_name: r.module_name ? r.module_name : basePrefix.startsWith('skill_') ? basePrefix : `skill_${basePrefix}`,
              args: {},
              ok: r.ok,
              elapsed_ms: r.duration_ms,
              mem_ref: r.mem_ref || undefined,
              error: r.ok ? undefined : r.error,
              created_files: r.created_files,
            });
            for (const fp of r.created_files || []) {
              if (/\.(png|jpg|jpeg|webp|gif|svg)$/i.test(fp) && !capture.images.includes(fp)) {
                capture.images.push(fp);
              }
            }
          }
          const allOk = results.length === mappedSteps.length && results.every((r) => r.ok);
          setSummary(results.map(r => r.ok ? r.summary_text : r.error || r.summary_text).join('\n'), allOk);
          return true;
        }
        break;
      }
      case 'discover_tools': {
        const q = String(params.query || params.q || '').trim();
        if (q) {
          const routed = await invoke<PackRouteResult>('pack_route_skills', {
            query: q,
            topK: Number(params.top_k || 5) || 5,
          });
          setSummary(
            `[DISCOVER TOOLS] Đã mở khóa ${routed.routed.length} tools: ${routed.routed
              .map((t) => `${t.tool_name} (${t.pack})`)
              .join(', ')}`,
            true
          );
          return true;
        }
        break;
      }
      case 'forge_tool': {
        const reqText = String(params.request || params.description || params.prompt || '').trim();
        if (reqText) {
          // Guard: check if an existing skill in the active catalog already handles this request
          try {
            const routed = await invoke<PackRouteResult>('pack_route_skills', {
              query: reqText,
              topK: 4,
            });
            const strongMatches = (routed?.routed || []).filter((t) => Number(t.score || 0) >= 2.8);
            if (strongMatches.length > 0) {
              capture.summary = `[SKILL DA CO SAN - KHONG CAN TAO MOI] He thong da co san skill phu hop: ${strongMatches
                .map((t) => `${t.tool_name} (${t.pack}) — ${t.description}`)
                .join('; ')}. Hay goi truc tiep tool nay bang [TOOL:pack_skill:{"tool":"${strongMatches[0].tool_name}","args":{...}}] ngay bay gio thay vi goi forge_tool!\n${routed.prompt_block || ''}`;
              return true;
            }
          } catch {
            // ignore route check error and fall back to opening Xưởng Skill
          }

          window.dispatchEvent(
            new CustomEvent('duck-open-tool-forge', { detail: { requestText: reqText } })
          );
          capture.summary = `[XUONG SKILL] Da mo Xuong Skill Python va dien san mo ta yeu cau: "${reqText}". Chua tao code tu dong — hay thong bao nguoi dung bam nut "AI Tu De Code + Pytest + Hot-Reload" trong Xuong Skill neu muon tao skill moi.`;
          return true;
        }
        break;
      }
      case 'agent_task':
      case 'automate': {
        const goalText = String(params.goal || params.task || params.request || '').trim();
        if (goalText) {
          capture.summary = await runDesktopAgentGoal(goalText);
          capture.okOverride = capture.summary.startsWith('[AGENT DONE');
          speak(capture.summary);
          return true;
        }
        break;
      }
      case 'create_live_web_app': {
        const rawHtml = String(
          params.html || params.html_content || params.code || params.raw || ''
        ).trim();
        const title = String(params.title || params.name || 'Duck Live Web App').trim();
        const summary = String(params.summary || params.description || 'Ứng dụng Web tương tác chạy cục bộ').trim();
        const accentColor = params.accent_color ? String(params.accent_color).trim() : '#38bdf8';
        if (!rawHtml) {
          setSummary('[LIVE WEB ERR] Thiếu mã HTML để khởi chạy Web App.', false);
          return true;
        }
        try {
          const gate = await import('./liveWebQualityGate');
          const clean = gate.sanitizeGeneratedWebAppHtml(gate.stripDuckRuntimeShim(rawHtml));
          const check = gate.validateGeneratedWebAppHtml(clean);
          if (!check.ok) throw new Error(check.issues.join(' '));
          const smoke = await gate.smokeTestWebAppInHiddenIframe(clean);
          if (!smoke.ok) throw new Error(smoke.errors.join(' '));
          const rec = await invoke<LiveWebAppRecord>('live_app_publish', {
            title,
            summary,
            htmlContent: gate.injectDuckAppRuntimeShim(clean, 'app_' + Date.now(), accentColor),
            accentColor,
          });
          appState.velY = -7;
          appState.triggerSquash(0.84, 1.18);
          appState.setState('JUMPING');
          appState.setExpression('happy', 3.2);
          spawnParticles(appState.posX, appState.posY - 45, 16, 0x38bdf8);
          playSuccessChimeSound();
          window.dispatchEvent(
            new CustomEvent('duck-hatch-web-egg', {
              detail: { app: rec, autoOpen: true },
            })
          );
          setSummary(
            `[LIVE WEB APP] Đã tạo và chạy thật "${rec.title}" tại ${rec.url} (LAN: ${rec.lan_url}). Vịt đã đẻ quả trứng đi theo sau — bấm vào trứng để mở lại bất cứ lúc nào!`,
            true
          );
          return true;
        } catch (pubErr) {
          setSummary(`[LIVE WEB ERR] ${String(pubErr)}`, false);
          return true;
        }
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'USER_ABORTED') throw err;
    setSummary(String(err), false);
    console.error('[DISPATCH_TOOL_ERROR]', toolName, err);
  }
  return false;
}

export async function runDesktopAgentGoal(
  goalText: string,
  onProgress?: (txt: string) => void
): Promise<string> {
  const { runMultiStepDesktopAgent } = await import('./agentLoop');
  const res = await runMultiStepDesktopAgent(goalText, {
    getGeminiKey: () => geminiApiKey,
    getGeminiModel: () => geminiModel,
    getOllamaModel: () => ollamaModel,
    isOllamaOnline: () => isOllamaOnline,
    onProgress: (txt) => {
      setStreamSpeechText(txt);
      onProgress?.(txt);
    },
  });
  lastToolOutputSummary = res;
  return res;
}

export async function executeChainedHeuristicCommands(userText: string): Promise<boolean> {
  const clauseDelimiters = /(?:\s+(?:rồi|sau đó|tiếp theo|đồng thời|với lại|và rồi|then|and then)\s+|\s*;\s*)/i;
  if (!clauseDelimiters.test(userText)) {
    return false;
  }
  const rawClauses = userText.split(clauseDelimiters).map((s) => s.trim()).filter((s) => s.length > 1);
  if (rawClauses.length <= 1) {
    return false;
  }

  let anyHandled = false;
  for (let i = 0; i < rawClauses.length; i++) {
    const clause = rawClauses[i];
    const handled = await fallbackHeuristicCommandHandler(clause, false);
    if (handled) {
      anyHandled = true;
      if (i < rawClauses.length - 1) {
        await new Promise((r) => setTimeout(r, 1350));
      }
    }
  }
  return anyHandled;
}

let isStreamingActive = false;
let streamingBuffer = '';
let streamMetrics: { started: number; first_token_ms?: number; stream_chunks: number; attempts: number; transport?: string;
  router_attempts: NonNullable<RichTurnMeta['router_attempts']>;
} | undefined;

function turnDiagnostics() {
  if (!streamMetrics) return {};
  const { first_token_ms, stream_chunks, attempts, transport, router_attempts } = streamMetrics;
  return { first_token_ms, stream_chunks, attempts: Math.max(attempts, router_attempts.length), transport,
    router_attempts: router_attempts.length ? [...router_attempts] : undefined };
}
let activeStreamEngine = 'Local';
let streamEmotionApplied = false;

export function applyAutoEmotionFromText(rawText: string): string {
  let clean = rawText;
  let explicitEmotion = '';
  const tagRegex = /\[EMOTION:([a-zA-Z0-9_]+)\]/gi;
  let m: RegExpExecArray | null;
  while ((m = tagRegex.exec(rawText)) !== null) {
    explicitEmotion = m[1].trim().toLowerCase();
  }
  clean = clean.replace(tagRegex, '').trim();

  const lower = clean.toLowerCase();
  if (
    explicitEmotion === 'surprised' ||
    /cảnh báo|quá tải|ngạc nhiên|bất ngờ|wow|ối|chú ý|\?!/.test(lower)
  ) {
    appState.setExpression('surprised', 4.2);
    spawnShockwave(appState.posX, appState.posY - 70 * appState.modelScale, 0x38bdf8);
  } else if (
    explicitEmotion === 'sad' ||
    /xin lỗi|tiếc|buồn|mệt|lỗi|không thể|thất bại/.test(lower)
  ) {
    appState.setExpression('sad', 4.0);
    spawnParticles(appState.posX, appState.posY - 80 * appState.modelScale, 8, 0x60a5fa);
  } else if (
    explicitEmotion === 'happy' ||
    explicitEmotion === 'excited' ||
    explicitEmotion === 'proud' ||
    /tuyệt vời|xuất sắc|hoàn tất|thành công|quạc|ngay đây|sẵn sàng|vui|haha|hihi|!/.test(lower)
  ) {
    appState.setExpression('happy', 4.5);
    spawnParticles(appState.posX, appState.posY - 90 * appState.modelScale, 12, 0xf472b6);
  }

  return clean;
}

function sanitizeStreamingText(raw: string): string {
  let clean = parseAiToolCalls(raw).cleanText;
  // Loại bỏ thẻ cảm xúc & đoạn thẻ tool/code đang dở dang ở cuối luồng stream
  clean = clean
    .replace(/\[EMOTION:[^\]]*\]/gi, '')
    .replace(/(?:\[|\*\*)\s*(?:T(?:O(?:O(?:L(?:_CALL)?)?)?)?|A(?:C(?:T(?:I(?:O(?:N)?)?)?)?)?|E(?:M(?:O(?:T(?:I(?:O(?:N)?)?)?)?)?)?)(?::[\s\S]*)?$/i, '')
    .replace(/\b(?:TOOL|TOOL_CALL|EMOTION):[\s\S]*$/i, '')
    .replace(/(?:Hãy|Bạn hãy|Vui lòng)?\s*(?:chèn|nhập|gửi|cung cấp)\s*thẻ[\s\S]*$/i, '')
    .trim();
  return clean;
}

export { extractChatContactAndMessage as parseChatAppMessageCommand };

function parseReadOnlyCheckChatAppCommand(text: string): { app: string } | null {
  if (extractChatContactAndMessage(text)) return null;
  const norm = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

  if (
    /\b(?:gui|send|nhan cho|nhan tin cho|tra loi|reply|ib cho|inbox cho)\b/.test(norm)
  ) {
    return null;
  }

  const appMatch = norm.match(/\b(zalo|telegram|discord|messenger)\b/);
  if (!appMatch?.[1]) return null;

  const hasCheckIntent =
    /\b(?:check|kiem tra|xem|doc|co tin nhan|tin nhan moi|thong bao|notification|unread|chua doc|new message)\b/.test(
      norm
    );
  if (!hasCheckIntent) return null;

  const rawApp = appMatch[1].toLowerCase();
  const app = rawApp.charAt(0).toUpperCase() + rawApp.slice(1);
  return { app };
}

function formatRelativeTimeVi(rawTs: number): string {
  const tsMs = rawTs > 1e12 ? rawTs : rawTs * 1000;
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 60) return 'vừa xong';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  return new Date(tsMs).toLocaleDateString('vi-VN');
}

async function tryZeroLatencyFastPath(userText: string): Promise<boolean> {
  const text = userText.trim();
  const lower = text.toLowerCase();

  // 0. Mở bảng Tarot & Tử Vi Vận Mệnh 6 Giờ
  const normTarotCheck = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

  const pinnedAnalyses = getPinnedAnalyses();
  const primaryPinned = getPrimaryPinnedFile();
  const historyTag = formatPinnedFilesChatTag();

  // 0-pin. Thao tác nhanh trực tiếp trên File đang ghim (bỏ ghim / mở / dashboard / tóm tắt)
  if (primaryPinned) {
    if (
      /^(?:bỏ ghim|bo ghim|gỡ ghim|go ghim|xóa file ghim|xoa file ghim|xóa đính kèm|xoa dinh kem|clear pinned|unpin)(?:\s+(?:file|tệp|hết|all|này|nay))?[?!.\s]*$/i.test(
        text
      )
    ) {
      pushChatHistory('user', `${historyTag}${text}`);
      clearPinnedChatFiles();
      const reply = '[GHIM FILE] Đã bỏ ghim tất cả file khỏi thanh chat.';
      speak(reply);
      pushChatHistory('assistant', reply);
      return true;
    }

    if (
      /(?:mở|mo|open)\s+(?:giúp\s+|hộ\s+)?(?:file|tệp|tep)\s+(?:này|nay|đang ghim|dang ghim|vừa kéo|vua keo|vừa thả|vua tha)/i.test(
        lower
      ) &&
      primaryPinned.filePath
    ) {
      pushChatHistory('user', `${historyTag}${text}`);
      const { summary: reply } = await openDesktopTarget(primaryPinned.filePath, primaryPinned.fileName, true);
      speak(reply);
      pushChatHistory('assistant', reply);
      return true;
    }

    if (
      /(?:mở|mo|xem|show|hiện|hien)\s+(?:bảng\s+)?(?:dashboard|biểu đồ|bieu do)(?:\s+(?:của\s+)?(?:file|tệp|này|nay|đang ghim))?/i.test(
        lower
      )
    ) {
      pushChatHistory('user', `${historyTag}${text}`);
      openFileAnalyticsDashboard(primaryPinned.analysis);
      const reply = `[DASHBOARD] Đã mở bảng phân tích cho "${primaryPinned.fileName}"!`;
      speak(reply);
      pushChatHistory('assistant', reply);
      return true;
    }

    if (
      /^(?:hãy\s+|hay\s+|giúp\s+tớ\s+|giup\s+to\s+)?(?:tóm tắt|tom tat|summarize)(?:\s+(?:nhanh|lại|lai|giúp|giup|hộ|ho|cho tớ|cho to|cho tôi|cho toi))?(?:\s+(?:file|tệp|tep|tài liệu|tai lieu)(?:\s+(?:này|nay|đang ghim|dang ghim|vừa kéo|vua keo))?)?[?!.\s]*$/i.test(
        text
      )
    ) {
      pushChatHistory('user', `${historyTag}${text}`);
      await summarizeLastIngestedFile(primaryPinned.analysis);
      return true;
    }
  }

  // 0a3. Kiểm tra tin nhắn/thông báo mới CHỈ ĐỌC (không bao giờ tự gửi tin nhắn)
  const checkChatCmd = parseReadOnlyCheckChatAppCommand(text);
  if (checkChatCmd) {
    pushChatHistory('user', `${historyTag}${text}`);
    const appLow = checkChatCmd.app.toLowerCase();
    const history = await fetchNotificationHistory();
    const matchedNotifs = history
      .filter(
        (n) =>
          n.app_or_origin.toLowerCase().includes(appLow) ||
          n.title.toLowerCase().includes(appLow) ||
          n.body.toLowerCase().includes(appLow)
      )
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 5);

    const openAppWin = appState.openWindows.find(
      (w) =>
        (w.process_name || '').toLowerCase().includes(appLow) ||
        w.title.toLowerCase().includes(appLow)
    );
    const unreadMatch = openAppWin?.title.match(/\((\d+)\)/);
    const winStatus = openAppWin
      ? `Cửa sổ ${checkChatCmd.app} đang mở ("${openAppWin.title}")${unreadMatch?.[1] ? ` - có dấu hiệu ${unreadMatch[1]} mục chưa đọc trên tiêu đề.` : '.'
      }`
      : `Không thấy cửa sổ ${checkChatCmd.app} đang mở trên Desktop.`;

    let reply: string;
    if (matchedNotifs.length > 0) {
      const lines = matchedNotifs.map(
        (n, i) =>
          `${i + 1}. [${formatRelativeTimeVi(n.timestamp)}] ${n.title}: "${n.body.slice(0, 120)}"`
      );
      reply = `[KIỂM TRA ${checkChatCmd.app.toUpperCase()} - CHỈ ĐỌC]\n${winStatus}\nCó ${matchedNotifs.length} thông báo ${checkChatCmd.app} gần đây:\n${lines.join('\n')}`;
    } else {
      reply = `[KIỂM TRA ${checkChatCmd.app.toUpperCase()} - CHỈ ĐỌC]\n${winStatus}\nChưa ghi nhận thông báo ${checkChatCmd.app} mới nào trong Lịch sử Thông báo hệ thống. Nếu bạn muốn Vịt nhìn trực tiếp màn hình ${checkChatCmd.app}, hãy nói "xem màn hình".`;
    }
    speak(reply);
    pushChatHistory('assistant', reply);
    return true;
  }

  // Bỏ qua toàn bộ fast-path còn lại nếu câu nói là câu hỏi kiến thức, giải thích, hoặc phản hồi/than phiền lỗi
  if (isQuestionOrMetaDiscussion(text)) {
    return false;
  }

  // 0-mini. Màn Hình Mini (Mini Screen PiP - YouTube/Web Always-on-Top hoặc Chiếu App/Tab Live)
  if (
    /(?:man hinh mini|mini screen|mini youtube|youtube mini|mini web|trong mini)|(?:chieu|mirror)\s+(?:tab|app|cua so|trinh duyet)/.test(
      normTarotCheck
    )
  ) {
    pushChatHistory('user', text);
    const wantsMirror =
      /(?:chieu|mirror)\s+(?:tab|app|cua so|trinh duyet)|capture app|live app/.test(
        normTarotCheck
      ) && !/youtube|web|tiktok|google|http/.test(normTarotCheck);

    if (wantsMirror) {
      toggleMiniScreenPanel(true, 'mirror');
      const msg =
        '[MINI SCREEN] Đã mở bảng Màn Hình Mini ở chế độ Chiếu App / Tab Live! Chọn cửa sổ hoặc nhấn "Bắt Tab / Màn 60 FPS" để xem ngay.';
      speak(msg);
      pushChatHistory('assistant', msg);
      return true;
    }

    let target = '';
    const urlMatch = text.match(/https?:\/\/\S+/i);
    if (urlMatch?.[0]) {
      target = urlMatch[0];
    } else if (/yt music|youtube music/.test(normTarotCheck)) {
      target = 'ytmusic';
    } else if (/lofi/.test(normTarotCheck)) {
      target = 'lofi';
    } else if (/youtube/.test(normTarotCheck)) {
      target = 'youtube';
    } else if (/tiktok/.test(normTarotCheck)) {
      target = 'tiktok';
    } else if (/google/.test(normTarotCheck)) {
      target = 'google';
    } else if (/chatgpt/.test(normTarotCheck)) {
      target = 'chatgpt';
    }

    toggleMiniScreenPanel(true, 'web');
    if (target) {
      try {
        await invoke('mini_screen_open_web', { target });
        const inp = document.getElementById('mini-web-url-input') as HTMLInputElement | null;
        if (inp) inp.value = target;
        const msg = `[MINI SCREEN] Đã mở "${target}" trong cửa sổ Mini Screen ghim nổi (Always-on-Top)!`;
        speak(msg);
        pushChatHistory('assistant', msg);
      } catch (err) {
        const errMsg = `[MINI SCREEN LỖI] ${String(err)}`;
        speak(errMsg);
        pushChatHistory('assistant', errMsg);
      }
    } else {
      const msg =
        '[MINI SCREEN] Đã mở Màn Hình Mini (PiP)! Bạn có thể bấm YouTube, dán link web hoặc chuyển sang tab "Chiếu App / Tab Live".';
      speak(msg);
      pushChatHistory('assistant', msg);
    }
    return true;
  }

  if (
    /(?:boc|lat|xem|rut)\s+(?:the\s+|bai\s+|que\s+)?(?:tarot|boi|tu vi|van menh|van may)|(?:hom nay|nay)\s+(?:co\s+)?(?:may man|xui xeo).*(?:tarot|boi|tu vi|van menh|van may|que)|\bxem boi\b/.test(
      normTarotCheck
    )
  ) {
    pushChatHistory('user', text);
    toggleTarotModal(true);
    const msg =
      '[TAROT & TỬ VI 6H] Vịt đang làm phép lật thẻ 3D định vận Cát/Hung, kết thúc sẽ hiện thẻ bài kết quả ngay!';
    speak(msg);
    pushChatHistory('assistant', msg);
    return true;
  }

  // 0a. Duck Skill Forge: Phát hiện yêu cầu mở Xưởng Skill hoặc nhờ Gemini tạo + kiểm nghiệm Sandbox tool mới
  const forgeIntent = detectToolForgeRequestIntent(text);
  if (forgeIntent) {
    pushChatHistory('user', text);
    if (forgeIntent.mode === 'open') {
      window.dispatchEvent(new CustomEvent('duck-open-tool-forge'));
      const msg = 'Đã mở Xưởng Skill AI & Sandbox Kiểm Nghiệm.';
      speak(msg);
      pushChatHistory('assistant', msg);
      return true;
    }

    isBusy = true;
    try {
      const handoffMsg =
        '[TOOL FORGE] Local LLM chưa có tool này & không tự viết code -> Chuyển sang Gemini Architect + Sandbox máy để viết và kiểm nghiệm...';
      speak(handoffMsg);
      window.dispatchEvent(
        new CustomEvent('duck-open-tool-forge', { detail: { generatingRequest: forgeIntent.request } })
      );
      const draft = await forgeNewToolFromRequest(forgeIntent.request, 'auto', (line) => {
        setStreamSpeechText(line);
      });
      window.dispatchEvent(new CustomEvent('duck-open-tool-forge', { detail: { draft } }));

      const summary = draft.sandbox?.verified
        ? `[SANDBOX PASS] Gemini đã viết xong skill "${draft.name}" và kiểm nghiệm đạt trên Sandbox (${draft.sandbox.duration_ms}ms). Hãy bấm "Xác Nhận & Đóng Gói Skill" để lưu cho Local LLM dùng sau này!`
        : `[SANDBOX CHƯA ĐẠT] Gemini đã viết nháp "${draft.name}" nhưng chưa pass kiểm chứng (${draft.sandbox?.failure_reason || 'Lỗi'}). Tool chưa được đóng gói; bạn có thể bấm "Tự Vá" hoặc sửa trên Xưởng Skill.`;
      speak(summary);
      pushChatHistory('assistant', summary);
    } catch (err) {
      const failMsg = `[TOOL FORGE LỖI] ${String(err)}`;
      speak(failMsg);
      pushChatHistory('assistant', failMsg);
    } finally {
      isBusy = false;
    }
    return true;
  }

  // 0a2. Fast-path OCR & Chụp màn hình tức thì
  if (
    /(?:cắt vùng ocr|cat vung ocr|ocr vùng|ocr vung|cắt màn hình dịch|cat man hinh dich|dịch vùng|dich vung|ocr dịch|ocr dich)/i.test(
      lower
    )
  ) {
    pushChatHistory('user', text);
    fireAnimationTrigger('tool', 'ocr', 'start');
    window.dispatchEvent(new CustomEvent('duck-start-ocr-snip'));
    const reply = '[OCR VÙNG] Đang mở chế độ kéo cắt vùng màn hình để nhận diện chữ & dịch thuật!';
    speak(reply);
    pushChatHistory('assistant', reply);
    return true;
  }
  if (
    /(?:chạy|chay|quét|quet|đọc|doc|bật|bat|cắt|cat|dùng|dung|run|scan)\s+(?:vùng\s+|vung\s+|màn hình\s+|man hinh\s+)?ocr\b|\bocr\s+(?:màn hình|man hinh|ảnh|anh|vùng|vung)|đọc chữ màn hình|doc chu man hinh|quét chữ màn hình|quet chu man hinh|đọc ảnh chụp|doc anh chup/i.test(
      lower
    ) ||
    lower === 'ocr'
  ) {
    pushChatHistory('user', text);
    const summary = await runOcrAndSummarize(true);
    if (chatHistory[chatHistory.length - 1]?.role === 'user') pushChatHistory('assistant', summary);
    return true;
  }
  if (
    /(?:chụp màn hình|chup man hinh|chụp ảnh màn hình|chup anh man hinh|take screenshot)/i.test(
      lower
    )
  ) {
    pushChatHistory('user', text);
    const out = await runPcScreenshot();
    pushChatHistory('assistant', out);
    return true;
  }

  const matchedSkill = matchSavedSkillForUserText(text, pinnedAnalyses);
  if (matchedSkill) {
    const started = performance.now();
    let failure: string | undefined;
    isBusy = true;
    let pushedUserMsg = false;
    try {
      const finalArgs = await extractArgsWithLocalLlmIfAvailable(
        matchedSkill.skill,
        text,
        matchedSkill.args,
        pinnedAnalyses
      );
      if (finalArgs && finalArgs._should_execute === false) {
        return false;
      }

      const cleanArgs: Record<string, unknown> = { ...finalArgs };
      delete cleanArgs._should_execute;
      delete cleanArgs._reason;

      if (isSendChatSkill(matchedSkill.skill)) {
        const unsafeReason = validateSendChatSkillArgs(text, cleanArgs);
        if (unsafeReason) {
          pushChatHistory('user', `${historyTag}${text}`);
          pushedUserMsg = true;
          const blockedMsg = `[AN TOÀN] ${unsafeReason}`;
          failure = '[DENIED] ' + unsafeReason;
          speak(blockedMsg);
          pushChatHistory('assistant', blockedMsg);
          return true;
        }
      }

      pushChatHistory('user', `${historyTag}${text}`);
      pushedUserMsg = true;
      speak(`[SKILL: ${matchedSkill.skill.name}] Đang phân tích yêu cầu, chuẩn bị dữ liệu & thực thi tool đã lưu...`);
      const outMsg = await executeSavedSkillWithSelfHeal(
        matchedSkill.skill.id,
        cleanArgs,
        (line) => setStreamSpeechText(line)
      );
      if (/^\[[^\]]*(?:LỖI|ERROR|FAILED|STOPPED)/i.test(outMsg)) failure = outMsg;
      speak(outMsg);
      pushChatHistory('assistant', outMsg);
    } catch (err) {
      failure = String(err);
      if (!pushedUserMsg) {
        pushChatHistory('user', `${historyTag}${text}`);
      }
      const errMsg = `[SKILL LỖI] ${String(err)}`;
      speak(errMsg);
      pushChatHistory('assistant', errMsg);
    } finally {
      if (pushedUserMsg || failure !== undefined) {
        richTraceThisTurn.push({
          tool: matchedSkill.skill.id, pack: 'custom', module_name: '', args: {},
          ok: failure === undefined, error: failure, elapsed_ms: Math.round(performance.now() - started),
        });
      }
      isBusy = false;
    }
    return true;
  }

  // Nếu đang ghim file mà không khớp thao tác nhanh / skill sửa file -> chuyển thẳng cho LLM xử lý theo dữ liệu đang ghim
  if (pinnedAnalyses.length > 0) {
    return false;
  }

  // Nếu là chuỗi đa lệnh ("... rồi ...", "... sau đó ..."), bỏ qua fast-path đơn lẻ để LLM/chained handler thực thi trọn vẹn tất cả mệnh đề
  if (/(?:\s+(?:rồi|sau đó|tiếp theo|đồng thời|và rồi|then|and then)\s+|\s*;\s*)/i.test(text)) {
    return false;
  }

  // 0. Fast-Path điều khiển trực tiếp App Chat (Zalo / Telegram / Discord / Messenger)
  const chatAppCmd = extractChatContactAndMessage(text);
  if (chatAppCmd) {
    pushChatHistory('user', text);
    isBusy = true;
    setStreamSpeechText(
      `[AUTO CHAT] Đang mở ${chatAppCmd.app}, tìm "${chatAppCmd.contact}" và gửi "${chatAppCmd.message}"...`
    );
    try {
      const out = await invoke<string>('auto_chat_app_send_message', chatAppCmd);
      window.dispatchEvent(
        new CustomEvent('duck-agent-suggest-tool', {
          detail: {
            goal: text,
            summary: out,
            steps: [
              {
                step: 1,
                action: 'chat_app_send',
                params: chatAppCmd,
                obs: out,
              },
            ],
            createdAt: Date.now(),
          },
        })
      );
      speak(out);
      pushChatHistory('assistant', out);
    } catch (err) {
      const failMsg = `[AUTO CHAT LỖI] ${String(err)}`;
      speak(failMsg);
      pushChatHistory('assistant', failMsg);
    } finally {
      isBusy = false;
    }
    return true;
  }

  // 0a. Kéo thả & Sắp xếp Icon ngoài Desktop
  const iconCmd = parseDesktopIconCommand(text);
  if (iconCmd) {
    pushChatHistory('user', text);
    if (iconCmd.mode === 'drag') {
      await startDragDesktopIcon(iconCmd.name);
      pushChatHistory(
        'assistant',
        `Tớ đang chạy tới ngoạm và kéo icon "${iconCmd.name || 'ngẫu nhiên'}" ngoài Desktop đây!`
      );
    } else {
      await arrangeDesktopIcons(iconCmd.mode);
      pushChatHistory('assistant', `Đã sắp xếp lại toàn bộ icon Desktop (${iconCmd.mode}).`);
    }
    return true;
  }

  // 0b. Phụ kiện 3D, Vịt Tinh Nghịch, Nhảy Theo Nhạc & Bản Đồ 2D/3D/Globe + Tìm POI quanh đây
  const poiCmd = parseMapPoiCommand(text);
  if (poiCmd !== null) {
    pushChatHistory('user', text);
    window.dispatchEvent(new CustomEvent('duck-map-poi-search', { detail: { category: poiCmd } }));
    const poiLabels = {
      cafe: 'Quán Cafe',
      restaurant: 'Quán Ăn',
      fuel: 'Cây Xăng',
      atm: 'ATM / Ngân Hàng',
    };
    const reply = `[MAP POI] Đang mở bản đồ và quét ${poiLabels[poiCmd]} gần vị trí hiện tại!`;
    pushChatHistory('assistant', reply);
    speak(reply);
    return true;
  }

  const mapCmd = parseMapCommand(text);
  if (mapCmd !== null) {
    pushChatHistory('user', text);
    window.dispatchEvent(new CustomEvent('duck-open-map-world', { detail: { action: mapCmd } }));
    const reply =
      mapCmd === 'close'
        ? '[MAP WORLD] Đã đóng toàn bộ cửa sổ bản đồ!'
        : `[MAP WORLD] Đang mở chế độ bản đồ (${mapCmd === 'all' ? '2D + 3D Buildings + Globe' : mapCmd})!`;
    pushChatHistory('assistant', reply);
    speak(reply);
    return true;
  }

  const accCmd = parseAccessoryCommand(text);
  if (accCmd !== null) {
    pushChatHistory('user', text);
    clearTemporaryAccessoryTimer();
    const resType = equipAccessory3D(accCmd, true);
    pushChatHistory('assistant', `[FAST-PATH] Đã cập nhật phụ kiện 3D: ${resType}`);
    return true;
  }
  if (
    lower.includes('vịt tinh nghịch') ||
    lower.includes('vit tinh nghich') ||
    lower.includes('goose mode') ||
    lower.includes('trêu chuột') ||
    lower.includes('kéo chuột')
  ) {
    pushChatHistory('user', text);
    triggerGooseMischiefMode(true);
    pushChatHistory('assistant', '[FAST-PATH] Đã bật chế độ Vịt Tinh Nghịch!');
    return true;
  }
  if (
    lower.includes('nhảy theo nhạc') ||
    lower.includes('nhay theo nhac') ||
    lower.includes('beat dance') ||
    lower.includes('cảm nhận nhạc')
  ) {
    pushChatHistory('user', text);
    triggerManualBeatDance();
    pushChatHistory('assistant', '[FAST-PATH] Đang nhảy theo nhịp nhạc hệ thống!');
    return true;
  }

  // 0c. 5 Tool Mới (Timer, Process Manager, Sticky Note, Clipboard, Web Search)
  const timerCmd = parseTimerCommand(text);
  if (timerCmd) {
    pushChatHistory('user', text);
    const msg =
      timerCmd.mode === 'stop'
        ? stopCustomTimer()
        : startCustomTimer(timerCmd.minutes, timerCmd.task);
    pushChatHistory('assistant', msg);
    speak(msg);
    return true;
  }

  const procCmd = parseProcessCommand(text);
  if (procCmd) {
    pushChatHistory('user', text);
    const msg = await runProcessManager(procCmd.action, procCmd.target, true);
    pushChatHistory('assistant', msg);
    return true;
  }

  const stickyCmd = parseStickyNoteCommand(text);
  if (stickyCmd) {
    pushChatHistory('user', text);
    const msg =
      stickyCmd.mode === 'clear'
        ? await clearStickyNotes()
        : stickyCmd.mode === 'open'
          ? (toggleStickyNotesWidget(true), 'Đã mở bảng Ghi chú & Lịch hẹn trên màn hình.')
          : await pinStickyNote(
            stickyCmd.text,
            stickyCmd.saveDesktop,
            stickyCmd.scheduleTime,
            stickyCmd.repeatDaily
          );
    pushChatHistory('assistant', msg);
    speak(msg);
    return true;
  }

  const sysCmd = parseDeepSystemCommand(text);
  if (sysCmd) {
    pushChatHistory('user', text);
    const msg = await runDeepSystemControl(sysCmd.action, sysCmd.param, true);
    pushChatHistory('assistant', msg);
    return true;
  }

  const wsCmd = parseWorkspaceCommand(text);
  if (wsCmd) {
    pushChatHistory('user', text);
    const msg = await runSmartDbSupportBriefing(wsCmd.autoRestore);
    pushChatHistory('assistant', msg);
    return true;
  }

  const devMacroRes = await tryRunDevMacroWeatherEdgeCommand(text);
  if (devMacroRes !== null) {
    pushChatHistory('user', text);
    pushChatHistory('assistant', devMacroRes.msg);
    return true;
  }

  const clipCmd = parseClipboardCommand(text);
  if (clipCmd) {
    pushChatHistory('user', text);
    const msg = await runClipboardTool(clipCmd.action, clipCmd.text, true);
    pushChatHistory('assistant', msg);
    return true;
  }

  const webSearchCmd = parseWebSearchCommand(text);
  if (webSearchCmd) {
    pushChatHistory('user', text);
    const msg = await runSmartWebSearch(webSearchCmd.engine, webSearchCmd.query, true);
    pushChatHistory('assistant', msg);
    return true;
  }

  // 1. Mở file: "mo t file a.csv", "mở file data.xlsx", "open file config.json"
  const fileMatch = text.match(
    /^(?:hãy\s+|hay\s+|giúp\s+tớ\s+|giup\s+to\s+|nhờ\s+|nho\s+)?(?:mở|mo|bật|bat|chạy|chay|open)\s+(?:t\s+|tớ\s+|cho tớ\s+|cho t\s+|giúp\s+|hộ\s+)?(?:file|tệp|tep|tập tin|tap tin)?\s*["']?([a-zA-Z0-9_.\-\\/: ]+\.[a-zA-Z0-9]{1,8})["']?$/i
  );
  if (fileMatch?.[1]) {
    const filename = fileMatch[1].trim();
    pushChatHistory('user', text);
    const { summary: reply } = await openDesktopTarget(filename, filename, true);
    pushChatHistory('assistant', reply);
    speak(reply);
    return true;
  }

  // 2. Đi bơi / lên bờ
  if (
    lower.includes('đi bơi') ||
    lower.includes('bơi đi') ||
    lower.includes('xuống hồ') ||
    lower === 'swim'
  ) {
    triggerStartSwimming(true);
    pushChatHistory('user', text);
    const reply = 'Nóng quá, tớ nhảy xuống hồ bơi giải nhiệt ngay đây!';
    pushChatHistory('assistant', reply);
    speak(`[FAST-PATH] ${reply}`);
    return true;
  }
  if (lower.includes('lên bờ') || lower.includes('dừng bơi') || lower.includes('vào bờ')) {
    triggerStopSwimming(true);
    pushChatHistory('user', text);
    const reply = 'Tớ bơi xong rồi, đã lên bờ lại cùng bạn nhé!';
    pushChatHistory('assistant', reply);
    speak(`[FAST-PATH] ${reply}`);
    return true;
  }

  // 3. Động tác 3D
  if (
    lower.includes('đâm thủng cửa sổ') ||
    lower.includes('dam thung cua so') ||
    lower.includes('đâm xuyên cửa sổ') ||
    lower.includes('dam xuyen cua so') ||
    lower.includes('thủng trang giấy') ||
    lower.includes('thung trang giay')
  ) {
    const crashMsg = triggerWindowPaperCrash();
    pushChatHistory('user', text);
    pushChatHistory('assistant', crashMsg);
    return true;
  }
  if (
    lower.includes('hóa hulk') ||
    lower.includes('hoa hulk') ||
    lower.includes('hulk xanh') ||
    lower.includes('khổng lồ xanh') ||
    lower.includes('khong lo xanh')
  ) {
    const hulkMsg = triggerHulkRageMode();
    pushChatHistory('user', text);
    pushChatHistory('assistant', hulkMsg);
    return true;
  }
  if (lower.includes('lộn nhào') || lower === 'backflip' || lower.includes('nhào lộn')) {
    triggerBackflip();
    pushChatHistory('user', text);
    const reply = 'Xem cú lộn nhào ngoạn mục của tớ này!';
    pushChatHistory('assistant', reply);
    speak(`[FAST-PATH] ${reply}`);
    return true;
  }
  if (lower.includes('nhảy múa') || lower.includes('múa đi') || lower === 'dance') {
    if (danceCb) danceCb();
    pushChatHistory('user', text);
    const reply = 'Cùng nhảy theo điệu nhạc sôi động nào!';
    pushChatHistory('assistant', reply);
    speak(`[FAST-PATH] ${reply}`);
    return true;
  }
  if (lower.includes('quét radar') || lower.includes('radar scan')) {
    triggerDuckRadarScan();
    pushChatHistory('user', text);
    const reply = 'Đang bật radar quét 360 độ toàn bộ desktop!';
    pushChatHistory('assistant', reply);
    speak(`[FAST-PATH] ${reply}`);
    return true;
  }
  if (
    lower.includes('bảo vệ lãnh thổ') ||
    lower.includes('đấu kiếm') ||
    lower.includes('cầm kiếm') ||
    lower.includes('đuổi vịt') ||
    lower.includes('kẻ xâm phạm') ||
    lower.includes('đĩa bay') ||
    lower.includes('ufo') ||
    lower.includes('bắn súng')
  ) {
    const isUfoCmd =
      lower.includes('đĩa bay') || lower.includes('ufo') || lower.includes('bắn súng');
    triggerTerritoryDefenseMode(true, isUfoCmd ? 'ufo' : undefined);
    pushChatHistory('user', text);
    const reply = isUfoCmd
      ? 'Báo động đĩa bay xâm nhập! Kích hoạt Bảo Vệ Lãnh Thổ, rút ngẫu nhiên vũ khí 3D bắn hạ UFO ngay!'
      : 'Kích hoạt chế độ Bảo Vệ Lãnh Thổ! Rút ngẫu nhiên vũ khí 3D đánh đuổi kẻ xâm phạm ngay!';
    pushChatHistory('assistant', reply);
    return true;
  }

  // 4. Quản lý cửa sổ
  const hasWinCtx = /(?:màn hình|man hinh|cửa sổ|cua so|window|app)/i.test(lower);
  if (
    (lower.includes('chia đôi') || lower.includes('chia 2') || (lower.includes('split') && hasWinCtx)) &&
    (hasWinCtx || text.length <= 16)
  ) {
    void arrangeDesktopWindows('split_2');
    pushChatHistory('user', text);
    const reply = 'Tớ chia đôi màn hình 50/50 cho bạn ngay đây!';
    pushChatHistory('assistant', reply);
    speak(`[FAST-PATH] ${reply}`);
    return true;
  }
  if (
    (lower.includes('xếp lưới') || lower.includes('dọn màn hình') || (lower.includes('grid') && hasWinCtx)) &&
    (hasWinCtx || text.length <= 16)
  ) {
    void arrangeDesktopWindows('grid');
    pushChatHistory('user', text);
    const reply = 'Đã sắp xếp toàn bộ cửa sổ thành lưới gọn gàng cho bạn!';
    pushChatHistory('assistant', reply);
    speak(`[FAST-PATH] ${reply}`);
    return true;
  }
  if (
    (lower.includes('thu nhỏ') || (lower.includes('shrink') && hasWinCtx)) &&
    (hasWinCtx || text.length <= 16)
  ) {
    startPhysicalResize('shrink');
    pushChatHistory('user', text);
    const reply = 'Đã thu nhỏ kích thước cửa sổ cho bạn!';
    pushChatHistory('assistant', reply);
    speak(`[FAST-PATH] ${reply}`);
    return true;
  }

  // 5. Phần cứng
  if (lower.includes('dọn ram') || lower.includes('clean ram') || lower.includes('giải phóng ram')) {
    void runHardwareAction('clean_ram');
    pushChatHistory('user', text);
    const reply = 'Đang giải phóng và tối ưu bộ nhớ RAM cho hệ thống!';
    pushChatHistory('assistant', reply);
    speak(`[FAST-PATH] ${reply}`);
    return true;
  }
  if (lower.includes('kiểm tra cpu') || lower.includes('kiểm tra phần cứng') || lower.includes('check cpu') || lower.includes('thông số máy')) {
    void runHardwareCheck(true);
    pushChatHistory('user', text);
    const reply = 'Đây là toàn bộ thông số phần cứng hiện tại của máy tính bạn nhé!';
    pushChatHistory('assistant', reply);
    speak(`[FAST-PATH] ${reply}`);
    return true;
  }

  // 6. Mở app nhanh (chỉ khớp khi người dùng chỉ yêu cầu mở đúng app đó, không kèm tác vụ phụ)
  const appMatch = lower.match(
    /^(?:mở|bật|chạy|open)\s+(?:ứng dụng\s+|app\s+)?(zalo|chrome|edge|notepad|calculator|calc|vscode|code|cmd|terminal|youtube|discord|telegram|spotify|explorer|word|excel)(?:\s+(?:app|pc|desktop|lên|giúp|nhé|đi))?$/i
  );
  if (appMatch?.[1]) {
    const app = appMatch[1].toLowerCase();
    const target = app === 'calc' || app === 'calculator' ? 'calc'
      : app === 'vscode' || app === 'code' ? 'code'
        : app === 'youtube' ? 'https://www.youtube.com'
          : app === 'edge' ? 'msedge'
            : app === 'word' ? 'winword'
              : app;
    pushChatHistory('user', text);
    const { summary: reply } = await openDesktopTarget(target, app);
    pushChatHistory('assistant', reply);
    speak(reply);
    return true;
  }

  // 7. Hiệu năng ứng dụng Duck AI Manager
  if (
    lower.includes('hiệu năng app') ||
    lower.includes('hiệu năng của app') ||
    lower.includes('hiệu năng vịt') ||
    lower.includes('app metrics') ||
    lower.includes('thông số app')
  ) {
    const res = await runCheckAppMetrics(true);
    pushChatHistory('user', text);
    pushChatHistory('assistant', res);
    speak(res);
    return true;
  }

  // 8. Kiểm tra mạng / Ping
  if (lower.includes('kiểm tra mạng') || lower.includes('check mạng') || lower.includes('check ping') || lower.includes('check network') || lower.includes('kiểm tra wifi') || lower.includes('ping mạng')) {
    const res = await runNetworkCheck(true);
    pushChatHistory('user', text);
    pushChatHistory('assistant', res);
    speak(res);
    return true;
  }

  // 9. Trí nhớ & Thói quen
  if (
    /(?:xem|kiểm tra|check|phân tích|phan tich|mở|mo|hiện|hien)\s+.*(?:trí nhớ|tri nho|thói quen|thoi quen)/i.test(
      lower
    ) ||
    (text.length <= 18 && (lower.includes('trí nhớ') || lower.includes('thói quen')))
  ) {
    pushChatHistory('user', text);
    const ins = await runMemoryCheck(true);
    const topApps = ins?.top_apps_today?.slice(0, 3).map((a) => a.app_title).join(', ') || 'Chưa có';
    const factCount = ins?.profile_facts?.length || 0;
    const reply = `Đã phân tích trí nhớ: ${factCount} sự kiện/thói quen, ứng dụng dùng nhiều: ${topApps}.`;
    pushChatHistory('assistant', reply);
    speak(reply);
    return true;
  }

  // 10. Tổng kết ngày
  if (lower.includes('tổng kết ngày') || lower.includes('tổng kết hôm nay')) {
    pushChatHistory('user', text);
    const ins = await runMemoryCheck(false);
    let summary = 'Hôm nay bạn chưa có nhiều hoạt động ghi nhận trong hệ thống.';
    if (ins) {
      summary = await generateDailySummary(ins);
    }
    pushChatHistory('assistant', summary);
    speak(summary);
    return true;
  }

  // 11. Đổi nhân vật
  if (lower.includes('đổi sang nvidia') || lower.includes('vịt microduck') || lower.includes('robot vịt')) {
    pushChatHistory('user', text);
    await clearCachedVrm();
    createMicroDuckCharacter();
    spawnParticles(appState.posX, appState.posY - 90, 14, 0x76b900);
    const reply = 'Đã biến hình thành Robot Vịt MicroDuck NVIDIA!';
    pushChatHistory('assistant', reply);
    speak(reply);
    return true;
  }
  if (lower.includes('đổi sang idol') || lower.includes('cyber idol') || lower.includes('nữ idol')) {
    pushChatHistory('user', text);
    await clearCachedVrm();
    createDetailedAnimeCharacter();
    spawnParticles(appState.posX, appState.posY - 90, 10, 0x38bdf8);
    const reply = 'Đã biến hình thành Nữ Cyber Idol 3D!';
    pushChatHistory('assistant', reply);
    speak(reply);
    return true;
  }

  // 12. Giá Bitcoin
  if (lower.includes('giá bitcoin') || lower.includes('giá btc') || lower.includes('check btc') || lower.includes('kiểm tra coin') || lower.includes('giá coin')) {
    const res = await runBitcoinCheck(true);
    pushChatHistory('user', text);
    pushChatHistory('assistant', res);
    speak(res);
    return true;
  }

  return false;
}

const liveWebBuilderDeps: LiveWebBuilderDeps = {
  isBusy: () => isBusy,
  setBusy: (v) => { isBusy = v; },
  nextTurnId: () => ++activeTurnSeq,
  isTurnCurrent: (id) => id === activeTurnSeq,
  clearTurnAbortReject: () => { activeTurnAbortReject = null; },
  startCloudStreamSession: (fromWeb) => {
    activeCloudStreamId = 's_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    skipNextCloudUserPush = Boolean(fromWeb);
    return activeCloudStreamId;
  },
  getActiveCloudStreamId: () => activeCloudStreamId,
  setSkipNextCloudUserPush: (v) => { skipNextCloudUserPush = v; },
  clearWebStreamTimer: () => {
    if (webStreamTimerRef !== null) {
      window.clearTimeout(webStreamTimerRef);
      webStreamTimerRef = null;
    }
  },
  beginStreamAttempt: () => {
    isStreamingActive = true;
    streamingBuffer = '';
    streamEmotionApplied = false;
  },
  endStreamAttempt: () => { isStreamingActive = false; },
  shouldRouteToGemini,
  getGeminiModel: () => geminiModel,
  getOllamaModel: () => ollamaModel,
  getLastRouterEndpointLabel: () => lastRouterEndpointLabel,
  setActiveStreamEngine: (engine) => { activeStreamEngine = engine; },
  emitTurnStatus,
  speak,
  pushChatHistory,
  raceWithTimeoutAndAbort,
  askHybridAgentLlm: (
    geminiSys,
    localSys,
    messages,
    preferGemini,
    tools,
    imagePaths,
    thinkingBudget,
    maxTokens,
    jsonMode
  ) =>
    askHybridAgentLlm(
      localSys,
      geminiSys,
      messages,
      preferGemini,
      tools,
      imagePaths,
      thinkingBudget,
      maxTokens,
      undefined,
      Boolean(jsonMode)
    ),
};

type LiveWebBuilderInstance = ReturnType<typeof import('./liveWebBuilder')['createLiveWebBuilder']>;
let liveWebBuilderInstance: LiveWebBuilderInstance | null = null;
let liveWebBuilderPromise: Promise<LiveWebBuilderInstance> | null = null;

function getLiveWebBuilder(): Promise<LiveWebBuilderInstance> {
  if (liveWebBuilderInstance) return Promise.resolve(liveWebBuilderInstance);
  if (!liveWebBuilderPromise) {
    liveWebBuilderPromise = import('./liveWebBuilder').then((mod) => {
      liveWebBuilderInstance = mod.createLiveWebBuilder(liveWebBuilderDeps);
      return liveWebBuilderInstance;
    });
  }
  return liveWebBuilderPromise;
}

export async function chatWithLocalLlm(
  userText: string,
  opts?: { fromWeb?: boolean; confirmedLiveWebApp?: boolean; imagePaths?: string[]; avoidEndpoint?: string }
) {
  if (hasPendingTurn()) {
    speak('[CHỜ CHÚT] Tớ đang xử lý câu trước.');
    return;
  }
  await runWorkspaceTurn(() => processChatTurn(userText, opts));
}

async function processChatTurn(
    userText: string,
    opts?: { fromWeb?: boolean; confirmedLiveWebApp?: boolean; imagePaths?: string[]; avoidEndpoint?: string }
  ) {
      if (isBusy) {
        speak('[CHỜ CHÚT] Tớ đang suy nghĩ câu trước, đợi xíu nhé...');
        return;
      }
      appState.isChatting = true;
      const turnStartMs = performance.now();
      lastToolOutputSummary = '';
      activeCloudStreamId = `s_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      skipNextCloudUserPush = Boolean(opts?.fromWeb);
      hideSuggestionButtons();

      const initialImagePaths = Array.isArray(opts?.imagePaths)
        ? opts!.imagePaths.filter((p) => typeof p === 'string' && p.trim().length > 0)
        : [];
      const hasUserImages = initialImagePaths.length > 0;

      richTraceThisTurn.length = 0;
      executedToolsThisTurn.length = 0;
      createdImagesThisTurn.length = 0;
      const inputs = {
        hasPinnedFiles: getPinnedChatFiles().length > 0, hasUserImages,
        wantLiveWebApp: Boolean(opts?.confirmedLiveWebApp),
      };
      const clockReply = localClockReply(userText, inputs);
      const plan = planChatTurn(userText, inputs);
      const directAnswer = plan.answerOnly;
      if (!clockReply && !hasUserImages && !directAnswer) {
        const lwb = await getLiveWebBuilder();
        if (await lwb.tryHandleChatTurn(userText, opts)) {
          return;
        }
      }

      // All direct commands share one Workspace completion path, including
      // helpers that write their own assistant message (OCR and pinned files).
      const previousMessage = chatHistory[chatHistory.length - 1];
      if (clockReply) {
        pushChatHistory('user', userText);
        speak(clockReply);
        pushChatHistory('assistant', clockReply);
      }
      const fastHandled = clockReply || (!hasUserImages && !directAnswer && await tryZeroLatencyFastPath(userText));
      if (fastHandled) {
        const [request, reply] = chatHistory.slice(-2);
        if (request && request !== previousMessage && request.role === 'user' && reply?.role === 'assistant') {
          window.dispatchEvent(new CustomEvent('duck-ws-user-message', { detail: { text: request.content } }));
          window.dispatchEvent(new CustomEvent('duck-ws-assistant-message', {
            detail: {
              content: reply.content,
              meta: {
                engine: clockReply ? 'Local clock' : 'Fast-Path',
                elapsed_ms: Math.round(performance.now() - turnStartMs),
                ...(clockReply ? { route_mode: 'clock' as const, model_steps: 0, attempts: 0, transport: 'local' } : {}),
                routed_tools: [], trace: [...richTraceThisTurn], image_paths: [], suggested_skill: null, user_prompt: userText,
              } satisfies RichTurnMeta,
            },
          }));
        }
        skipNextCloudUserPush = false;
        appState.isChatting = false;
        return;
      }

      const prevUserTurn =
        [...chatHistory].reverse().find((m) => m.role === 'user')?.content || '';
      const pinnedFiles = getPinnedChatFiles();
      const hasPinnedFiles = pinnedFiles.length > 0;
      const historyTag = formatPinnedFilesChatTag();
      pushChatHistory('user', `${historyTag}${userText}`);
      window.dispatchEvent(
        new CustomEvent('duck-ws-user-message', {
          detail: { text: `${historyTag}${userText}`, imagePaths: initialImagePaths },
        })
      );

      // Background học quy tắc & sự kiện cá nhân từ người dùng
      void extractAndSaveUserFacts(userText).catch(() => { });

      if (!routerHealthyCount && !geminiApiKey.trim() && !isOllamaOnline) {
        const status = await invoke<{ healthy_endpoints: number }>('router_get_status').catch(() => null);
        routerHealthyCount = status?.healthy_endpoints ?? 0;
      }
      const isLlmAvailable =
        isOllamaOnline || Boolean(geminiApiKey.trim()) || routerHealthyCount > 0;

      // Nếu người dùng không bật Ollama và chưa nhập Gemini API Key -> dùng bộ heuristic xử lý offline
      if (!isLlmAvailable) {
        const handled = await fallbackHeuristicCommandHandler(userText);
        if (handled) {
          window.dispatchEvent(
            new CustomEvent('duck-ws-assistant-message', {
              detail: {
                content: lastToolOutputSummary || 'Đã thực thi lệnh offline.',
                meta: {
                  engine: 'Offline',
                  elapsed_ms: Math.round(performance.now() - turnStartMs),
                  routed_tools: [],
                  trace: [],
                  image_paths: [],
                  user_prompt: userText,
                },
              },
            })
          );
          appState.isChatting = false;
          return;
        }
        if (hasPinnedFiles) {
          const content = await summarizeLastIngestedFile(pinnedFiles[pinnedFiles.length - 1].analysis);
          window.dispatchEvent(new CustomEvent('duck-ws-assistant-message', {
            detail: {
              content,
              meta: {
                engine: 'Offline', elapsed_ms: Math.round(performance.now() - turnStartMs),
                routed_tools: [], trace: [], image_paths: [], suggested_skill: null, user_prompt: userText,
              } satisfies RichTurnMeta,
            },
          }));
          appState.isChatting = false;
          return;
        }
        const offlineMsg =
          '[LLM OFFLINE] Chưa có API khả dụng. Kiểm tra 9Router trong Studio hoặc bật Ollama để dùng dự phòng.';
        appState.isChatting = false;
        speak(offlineMsg);
        window.dispatchEvent(
          new CustomEvent('duck-ws-assistant-message', {
            detail: {
              content: offlineMsg,
              meta: {
                engine: 'Offline',
                elapsed_ms: Math.round(performance.now() - turnStartMs),
                routed_tools: [],
                trace: [],
                image_paths: [],
                user_prompt: userText,
              },
            },
          })
        );
        return;
      }

      isBusy = true;
      const myTurnId = ++activeTurnSeq;
      streamMetrics = { started: turnStartMs, stream_chunks: 0, attempts: 0, router_attempts: [] };
      activeTurnAbortReject = null;
      const useGemini = shouldRouteToGemini(userText, hasPinnedFiles) || hasUserImages;
      emitTurnStatus('ROUTE', plan.answerOnly ? 'Đang chuẩn bị trả lời...' : 'Đang chuẩn bị ngữ cảnh & định tuyến công cụ...');

      // Bật chế độ nhận Token Stream thời gian thực
      activeStreamEngine = useGemini ? geminiModel : ollamaModel;
      isStreamingActive = false;
      streamingBuffer = '';
      streamEmotionApplied = false;
      clearSpeechMessage();
      setBubbleThinkingState(true, `[${activeStreamEngine}] Duck AI đang suy luận...`);
      fireAnimationTrigger('event', 'ai_thinking', 'enter');

      // Tạo ngữ cảnh thời gian thực rút gọn
      const now = new Date();
      const daysVi = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
      const dayOfWeek = daysVi[now.getDay()];
      const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const temporalStr = `Hôm nay là ${dayOfWeek}, ${now.toLocaleDateString('vi-VN')}, ${timeStr}.`;

      const evidence = new TurnEvidence();
      try {
        const contextStart = performance.now();
        const withTimeout = async <T>(p: Promise<T>, ms: number, fallback: T): Promise<T> => {
          let timer: number | undefined;
          try {
            return await Promise.race([p, new Promise<T>(resolve => {
              timer = window.setTimeout(() => resolve(fallback), ms);
            })]);
          } catch {
            return fallback;
          } finally {
            window.clearTimeout(timer);
          }
        };

        const wantLiveWebApp = Boolean(opts?.confirmedLiveWebApp);
        const { casual, answerOnly, topK, deep: isComplexPrompt, maxSteps: MAX_REACT_STEPS } = plan;
        // For unclear intent keep discovery available, but don't start the pack
        // worker until the model actually requests a lookup.
        const lazyDiscovery = useGemini && plan.mode === 'standard';
        const [insights, longMemoryBlock, schedules, ollamaSemHits, hybridHits, cogContext, packRoute,
          contextualDesktopPrompt, ctxCompactor, { COMPACT_LOCAL_TOOLSET_PROMPT }] =
          await Promise.all([
            answerOnly ? null : withTimeout(runMemoryCheck(false), 500, null),
            withTimeout(buildLongMemoryPromptBlock(answerOnly), answerOnly ? 200 : 500, ''),
            answerOnly ? [] : withTimeout(invoke<ScheduledNoteEntry[]>('schedule_note_list'), 500, []),
            !answerOnly && !useGemini && isOllamaOnline
              ? withTimeout(searchSemanticMemory(userText), 600, []) : [],
            answerOnly ? [] : withTimeout(invoke<string[]>('memory_search_hybrid', { query: userText, topK: 4 }), 500, []),
            answerOnly ? null : withTimeout(invoke<CognitiveContextBundle>('cog_build_context', { query: userText }), 700, null),
            topK && !lazyDiscovery
              ? withTimeout(invoke<PackRouteResult>('pack_route_skills', { query: userText, topK }), 1000, null)
              : null,
            answerOnly ? '' : buildContextualDesktopPrompt(userText),
            loadContextCompactor(),
            answerOnly ? { COMPACT_LOCAL_TOOLSET_PROMPT: '' } : import('./assistantPromptTexts'),
          ]);
        const semanticHits = Array.from(new Set([...hybridHits, ...ollamaSemHits])).slice(0, 5);

        const memoryLines: string[] = [];
        if (insights && insights.profile_facts.length > 0) {
          memoryLines.push(
            `Hồ sơ/Quy tắc: ${insights.profile_facts.slice(0, 6).map((f) => `${f.key}=${f.value}`).join(', ')}`
          );
        }
        const pendingSchedules = schedules.filter((s) => !s.is_done).slice(0, 4);
        if (pendingSchedules.length > 0) {
          memoryLines.push(
            `Lịch hẹn & Ghi chú đang có: ${pendingSchedules
              .map((s) => `${s.schedule_time ? `[${s.schedule_time}${s.repeat_daily ? ' hằng ngày' : ''}] ` : ''}${s.content.slice(0, 40)}`)
              .join(' | ')}`
          );
        }
        if (insights?.habit_for_hour) {
          memoryLines.push(
            `Thói quen giờ ${now.getHours()}h: hay dùng ${insights.habit_for_hour.app_title}`
          );
        } else if (insights?.top_apps_today && insights.top_apps_today.length > 0) {
          memoryLines.push(
            `App dùng nhiều hôm nay: ${insights.top_apps_today.slice(0, 3).map((a) => a.app_title).join(', ')}`
          );
        }
        if (!answerOnly && appState.openWindows.length > 0) {
          memoryLines.push(
            `Cửa sổ đang mở: ${appState.openWindows.slice(0, 3).map((w) => w.process_name || w.title.slice(0, 20)).join(', ')}`
          );
        }
        if (semanticHits.length > 0) {
          memoryLines.push(`Ký ức liên quan: ${semanticHits.join(' ; ').slice(0, 260)}`);
        }
        if (cogContext?.prompt_block) {
          memoryLines.push(cogContext.prompt_block);
        }

        const memoryBlock = memoryLines.length > 0 ? `\n${memoryLines.join('\n')}` : '';
        const compactLongBlock = longMemoryBlock ? `\n${longMemoryBlock.trim().slice(0, 420)}` : '';
        const packSkillsBlock = packRoute?.prompt_block || '';
        const customSkillsBlock = answerOnly ? '' : buildCustomSkillsPromptBlock() + packSkillsBlock;
        const pinnedLocalBlock = hasPinnedFiles ? buildPinnedFilesPromptContext(false) : '';
        const pinnedRichBlock = hasPinnedFiles ? buildPinnedFilesPromptContext(true) : '';
        const answerPrompt = [
          'Bạn là Duck AI Manager. Trả lời trực tiếp bằng ngôn ngữ người dùng yêu cầu, mặc định tiếng Việt.',
          'Dựa trên hội thoại, trả lời đủ ý, không dùng emoji hay thẻ công cụ. Nêu rõ khi thiếu dữ liệu thực tế.',
          temporalStr, longMemoryBlock,
        ].join('\n');
        const lengthRule = hasPinnedFiles
          ? 'trả lời đầy đủ, rõ ràng, có cấu trúc dựa trên dữ liệu file đang ghim'
          : '2-4 câu ngắn gọn, trọn vẹn ý, tiếng Việt';

        const localSystemPrompt = answerOnly ? answerPrompt : `Bạn là Duck AI Manager - trợ lý 3D đồng hành trên Windows.
${COMPACT_LOCAL_TOOLSET_PROMPT}${customSkillsBlock}${compactLongBlock}
${temporalStr}${memoryBlock}${pinnedLocalBlock}
YÊU CẦU:
- Tận dụng lịch hẹn, thói quen, hồ sơ chủ nhân, các CUSTOM SKILLS và FILE ĐANG GHIM ở trên để trả lời hữu ích, đúng ngữ cảnh (${lengthRule}).
- TUYỆT ĐỐI KHÔNG dùng emoji.
- Khi cần thực hiện thao tác máy tính, xử lý file hoặc dùng công cụ trong danh mục, CHÍNH BẠN gắn thẻ [TOOL:tên_tool:{...}] ở cuối câu.
- Nếu người dùng yêu cầu một tác vụ chuyên biệt mà kho công cụ hiện tại CHƯA CÓ skill phù hợp (ví dụ lấy dữ liệu API đặc thù mới), hãy giải thích ngắn gọn và gắn thẻ [[SUGGEST_SKILL: skill_<ten_tieng_anh> | <mô tả chi tiết yêu cầu kỹ thuật để SkillEvolver tự đẻ code Python + Pytest>]] ở cuối câu.`;

        const geminiSystemPrompt = answerOnly ? answerPrompt : `Bạn là Duck AI Manager - trợ lý AI đồng hành thông minh trên Windows (hỗ trợ Multi-Step ReAct Tool Calling).
${contextualDesktopPrompt}${customSkillsBlock}${longMemoryBlock}
${temporalStr}${memoryBlock}${pinnedRichBlock}
YÊU CẦU:
- CHỈ thực thi ĐÚNG yêu cầu trong tin nhắn MỚI NHẤT của người dùng. TUYỆT ĐỐI KHÔNG tự ý chạy lại tác vụ hoặc gọi thêm công cụ từ các lượt trò chuyện cũ (ví dụ người dùng chỉ yêu cầu "mở app X" thì chỉ mở app X, không tự gọi thêm tool kiểm tra/đếm dữ liệu cũ) trừ khi người dùng yêu cầu rõ ràng.
- Chủ động tận dụng lịch hẹn, thói quen, quy tắc, CUSTOM SKILLS, FILE ĐANG GHIM và ngữ cảnh Cognitive Memory để hỗ trợ thông minh (${lengthRule}).
- TUYỆT ĐỐI KHÔNG dùng emoji.
- Khi cần lấy dữ liệu thật, xử lý file, vẽ biểu đồ, tra cứu web hay thao tác hệ thống: hãy gọi trực tiếp công cụ (Native Function Calling) hoặc gắn thẻ [TOOL:tên_tool:{...}]. Sau khi nhận kết quả tool, hãy phân tích dữ liệu thật đó và trình bày rõ ràng (dùng bảng Markdown khi có nhiều dòng số liệu).${wantLiveWebApp
          ? '\n- Yêu cầu tạo Web App đã được người dùng XÁC NHẬN: hãy gọi trực tiếp tool `create_live_web_app` với mã HTML5+CSS+JS hoàn chỉnh, tự chạy 100%, giao diện đẹp (KHÔNG dùng emoji, dùng SVG) để hệ thống hiển thị chạy thật ngay và Vịt đẻ quả trứng bay theo sau.'
          : ''
        }
- Nếu chưa thấy tool phù hợp trong danh sách hiện tại, hãy gọi \`discover_tools\` trước để tìm trong danh mục hiện tại.
- Nếu kho công cụ thực sự CHƯA CÓ skill chuyên biệt phù hợp, giải thích ngắn gọn và gắn thẻ [[SUGGEST_SKILL: skill_<ten_tieng_anh> | <mô tả chi tiết yêu cầu kỹ thuật để SkillEvolver tự đẻ code Python + Pytest>]] ở cuối câu.`;

        const messagesToSend = casual ? chatHistory.slice(-1) : ctxCompactor.buildCompactedHistoryWindow(
          chatHistory,
          userText,
          answerOnly ? 6 : useGemini ? 14 : 6,
          answerOnly ? 2 : useGemini ? 5 : 2,
          sessionRollingSummary
        );
        const contextMs = Math.round(performance.now() - contextStart);
        let modelSteps = 0;
        const loopMessages: OllamaMessage[] = [...messagesToSend];
        const activeToolDecls: RouterToolDecl[] = useGemini && !answerOnly
          ? buildNativeToolDecls(packRoute?.routed, wantLiveWebApp)
              .filter(t => !lazyDiscovery || t.name === 'discover_tools')
          : [];
        const activeToolNames = new Set(activeToolDecls.map((t) => t.name));
        const packToolNameSet = new Set((packRoute?.routed || []).map((r) => r.tool_name));
        const routedRiskMap = new Map<string, string>();
        for (const r of packRoute?.routed || []) {
          if (r.risk_level) routedRiskMap.set(r.tool_name, r.risk_level);
        }

        let engine: 'Gemini' | 'Local' = useGemini ? 'Gemini' : 'Local';
        let finalCleanText = '';
        let consecutiveToolFailures = 0;
        let didSelfVerifyRetry = false;
        let escalatedModelOverride: string | undefined;
        let pendingVisionPaths: string[] = [...initialImagePaths];
        const seenVisionPaths = new Set<string>(initialImagePaths);
        const circuitBreaker = new ToolCircuitBreaker();
        lastToolOutputSummary = '';

        const checkTurn = () => {
          if (myTurnId !== activeTurnSeq) throw new Error('USER_ABORTED');
        };
        for (let step = 1; step <= MAX_REACT_STEPS; step++) {
          checkTurn();
          modelSteps = step;
          isStreamingActive = true;
          streamingBuffer = '';
          if (step > 1) {
            setBubbleThinkingState(
              true,
              `[${escalatedModelOverride || activeStreamEngine}] Bước ${step}/${MAX_REACT_STEPS} đang tổng hợp...`
            );
          }

          emitTurnStatus(
            'LLM',
            `Đang gọi ${escalatedModelOverride || activeStreamEngine} (Bước ${step}/${MAX_REACT_STEPS})...`
          );
          const stepRes = await raceWithTimeoutAndAbort(
            askHybridAgentLlm(
              localSystemPrompt,
              geminiSystemPrompt,
              loopMessages,
              useGemini,
              activeToolDecls,
              pendingVisionPaths,
              isComplexPrompt && step === 1 ? 512 : 0,
              plan.maxTokens,
              escalatedModelOverride,
              false,
              messagesToSend.length - 1,
              opts?.avoidEndpoint
            ),
            55000,
            `gọi LLM ${escalatedModelOverride || activeStreamEngine} (Bước ${step})`,
            myTurnId,
            true
          );
          engine = stepRes.engine;
          if (stepRes.endpoint && stepRes.latencyMs !== undefined) {
            streamMetrics.router_attempts.push({ endpoint: stepRes.endpoint, ms: stepRes.latencyMs });
          }
          streamMetrics.transport = stepRes.transport;
          streamMetrics.attempts += stepRes.attempts ?? 1;
          updateLlmBadge(isOllamaOnline, engine);
          isStreamingActive = false;
          pendingVisionPaths = [];

          const parsed = parseAiToolCalls(stepRes.reply || '');
          const stepCleanText = parsed.cleanText ? applyAutoEmotionFromText(parsed.cleanText) : '';

          const stepToolCalls = answerOnly ? [] : mergeToolCalls(
            stepRes.nativeToolCalls || [], parsed.toolCalls, packToolNameSet
          );

          // Không có tool call -> kiểm tra Self-Verification Retry (A3) trước khi kết thúc
          if (stepToolCalls.length === 0) {
            const honestyCheck = ctxCompactor.verifyActionHonesty(userText, stepCleanText, evidence.canConfirm);
            if (
              honestyCheck.spoofDetected &&
              evidence.canRetryMissingAction &&
              !isQuestionOrMetaDiscussion(userText) &&
              !/\b(?:khong|dung|chua|huy|cach)\s/.test(ctxCompactor.stripViAccents(userText)) &&
              !didSelfVerifyRetry &&
              step < MAX_REACT_STEPS &&
              packToolNameSet.size > 0
            ) {
              didSelfVerifyRetry = true;
              loopMessages.push({ role: 'assistant', content: stepRes.reply || stepCleanText });
              loopMessages.push({
                role: 'user',
                content: `[SYSTEM SELF-VERIFY] Bạn vừa trả lời như thể đã thực hiện tác vụ nhưng CHƯA gọi bất kỳ công cụ nào. Hãy thực sự gọi công cụ phù hợp (gợi ý: ${[...packToolNameSet].slice(0, 3).join(', ')}) để lấy dữ liệu thật ngay bây giờ.`,
              });
              continue;
            }
            finalCleanText = stepCleanText;
            break;
          }

          // Even a failed/denied call must prevent replay by the offline fallback.
          evidence.started = true;
          const stepObservations: string[] = [];
          const outcomes: string[] = [];
          let stepHadFailure = false;
          let stepHadSuccess = false;

          const runOneToolAndCapture = async (tc: ToolCallItem, index: number): Promise<void> => {
            checkTurn();
            // Đặc biệt: xử lý discover_tools trực tiếp để mở khóa schema cho bước kế tiếp!
            if (tc.tool === 'discover_tools') {
              const q = String(tc.params.query || tc.params.q || userText).trim();
              try {
                const disc = await invoke<PackRouteResult>('pack_route_skills', { query: q, topK: 6 });
                const unlockedNames: string[] = [];
                if (disc.routed.length && !activeToolNames.has('pack_pipeline')) {
                  const pipeline = buildNativeToolDecls([]).find(t => t.name === 'pack_pipeline');
                  if (pipeline) {
                    activeToolNames.add(pipeline.name);
                    activeToolDecls.push(pipeline);
                  }
                }
                for (const sk of disc.routed || []) {
                  packToolNameSet.add(sk.tool_name);
                  if (sk.risk_level) routedRiskMap.set(sk.tool_name, sk.risk_level);
                  if (!activeToolNames.has(sk.tool_name)) {
                    activeToolNames.add(sk.tool_name);
                    const extra = buildNativeToolDecls([sk]).find((d) => d.name === sk.tool_name);
                    if (extra) activeToolDecls.push(extra);
                    unlockedNames.push(sk.tool_name);
                  }
                }
                stepHadSuccess ||= disc.routed.length > 0;
                stepHadFailure ||= disc.routed.length === 0;
                stepObservations[index] = (
                  `[TOOL_RESULT discover_tools ok=${disc.routed.length > 0}] Đã mở khóa thêm ${unlockedNames.length} tools mới vào danh sách gọi trực tiếp: ${(disc.routed || []).map((r) => `${r.tool_name} (${r.description.slice(0, 80)})`).join(' ; ') || 'không tìm thấy thêm'
                  }`
                );
              } catch (e) {
                stepHadFailure = true;
                stepObservations[index] = (`[TOOL_RESULT discover_tools ok=false] Lỗi: ${String(e)}`);
              }
              return;
            }

            const targetToolName = toolTarget(tc);
            const decl = activeToolDecls.find((d) => d.name === targetToolName);
            const rawInnerArgs =
              tc.tool === 'pack_skill'
                ? ((tc.params.args && typeof tc.params.args === 'object'
                  ? tc.params.args
                  : {}) as Record<string, unknown>)
                : (tc.params || {});
            const repairedArgs = repairToolArgs(rawInnerArgs, decl);
            const repairedTc: ToolCallItem =
              tc.tool === 'pack_skill'
                ? { tool: 'pack_skill', params: { ...tc.params, args: repairedArgs } }
                : { tool: tc.tool, params: repairedArgs };

            const guardCheck = circuitBreaker.checkBeforeRun(
              targetToolName || tc.tool,
              repairedArgs,
              decl
            );
            if (guardCheck.blocked) {
              evidence.record(targetToolName, false, step);
              stepHadFailure = true;
              stepObservations[index] = (
                `[TOOL_RESULT ${targetToolName || tc.tool} ok=false] ${guardCheck.reason}`
              );
              return;
            }

            for (const target of approvalTargets(targetToolName || tc.tool, repairedArgs)) {
              const toolLabelForGate = target.name;
              const resolvedRisk = routedRiskMap.get(toolLabelForGate) || '';
              if (!isHighRiskToolCall(toolLabelForGate, resolvedRisk)) continue;
              emitTurnStatus('APPROVAL', `Đang chờ xác nhận quyền thực thi ${toolLabelForGate}...`);
              const decision = await requestHighRiskToolApproval(
                toolLabelForGate,
                target.args,
                resolvedRisk || 'high'
              );
              checkTurn();
              if (decision === 'session') {
                approvedHighRiskToolsSession.add(toolLabelForGate);
              } else if (decision === 'deny') {
                evidence.denied = true;
                stepHadFailure = true;
                richTraceThisTurn.push({
                  tool: toolLabelForGate,
                  pack: '',
                  module_name: '',
                  args: target.args,
                  ok: false,
                  elapsed_ms: 0,
                  error: '[DENIED] Người dùng từ chối cấp quyền thực thi công cụ rủi ro cao.',
                });
                stepObservations[index] = (
                  `[TOOL_RESULT ${toolLabelForGate} ok=false] Người dùng đã từ chối cấp quyền thực thi công cụ rủi ro cao này.`
                );
                return;
              }
            }

            checkTurn();
            const toolStart = performance.now();
            const callRes = await dispatchAiToolCallWithSummary(repairedTc);
            const packed = tc.tool === 'pack_skill' || tc.tool === 'pack_pipeline';
            if (!packed || !callRes.executed) {
              const custom = tc.tool === 'custom_skill';
              richTraceThisTurn.push({
                tool: custom ? String(repairedArgs.id || repairedArgs.skill_id || tc.tool) : targetToolName || tc.tool,
                pack: packed ? 'unresolved' : custom ? 'custom' : 'desktop', module_name: '', args: {}, ok: callRes.ok,
                elapsed_ms: Math.round(performance.now() - toolStart),
                error: callRes.ok ? undefined : callRes.summary,
              });
            }
            evidence.record(targetToolName, callRes.executed && callRes.ok, step);

            checkTurn();
            outcomes[index] = callRes.summary;
            for (const imgPath of callRes.images) {
              if (!createdImagesThisTurn.includes(imgPath)) createdImagesThisTurn.push(imgPath);
              if (!seenVisionPaths.has(imgPath)) {
                seenVisionPaths.add(imgPath);
                pendingVisionPaths.push(imgPath);
              }
            }

            if (callRes.ok) {
              stepHadSuccess = true;
            } else {
              stepHadFailure = true;
            }

            const toolLabel = targetToolName || tc.tool;
            const snippet = callRes.summary.slice(0, 1800);
            circuitBreaker.recordOutcome(toolLabel, repairedArgs, callRes.ok, snippet);
            stepObservations[index] = (`[TOOL_RESULT ${toolLabel} ok=${callRes.ok}] ${snippet}`);
          };

          // Preserve dependencies across mutations. Only adjacent reads may run together.
          const reads: Promise<void>[] = [];
          for (const [index, call] of stepToolCalls.entries()) {
            if (evidence.denied) break;
            const name = toolTarget(call);
            const risk = routedRiskMap.get(name);
            const parallel = isParallelSafeTool(name, risk) && !isHighRiskToolCall(name, risk)
              && !JSON.stringify(call.params).includes('$mem_');
            if (!parallel || reads.length >= 4) {
              await Promise.all(reads);
              reads.length = 0;
            }
            if (parallel) reads.push(runOneToolAndCapture(call, index));
            else await runOneToolAndCapture(call, index);
          }
          await Promise.all(reads);
          checkTurn();
          lastToolOutputSummary = outcomes.filter(Boolean).join('\n');
          if (evidence.denied) {
            finalCleanText = 'Đã dừng theo yêu cầu. Công cụ bị từ chối chưa được chạy.';
            if (lastToolOutputSummary) finalCleanText += '\n' + lastToolOutputSummary;
            break;
          }

          if (stepHadFailure && !stepHadSuccess) {
            consecutiveToolFailures += 1;
          } else if (stepHadSuccess) {
            consecutiveToolFailures = 0;
          }

          // Mid-Turn Escalation & Fail-to-Backup (A4): lỗi liên tiếp >= 2 -> nâng model + tìm tool dự phòng
          let escalationHint = '';
          if (consecutiveToolFailures >= 2 && step < MAX_REACT_STEPS) {
            escalatedModelOverride = useGemini ? geminiModel : undefined;
            try {
              const backupRoute = await invoke<PackRouteResult>('pack_route_skills', {
                query: `${userText} backup alternative`,
                topK: 6,
              });
              const backupAdded: string[] = [];
              for (const sk of backupRoute.routed || []) {
                packToolNameSet.add(sk.tool_name);
                if (sk.risk_level) routedRiskMap.set(sk.tool_name, sk.risk_level);
                if (!activeToolNames.has(sk.tool_name)) {
                  activeToolNames.add(sk.tool_name);
                  const extra = buildNativeToolDecls([sk]).find((d) => d.name === sk.tool_name);
                  if (extra) activeToolDecls.push(extra);
                  backupAdded.push(sk.tool_name);
                }
              }
              if (backupAdded.length > 0) {
                escalationHint = `\n[AUTO-ESCALATION] Đã nạp thêm công cụ dự phòng: ${backupAdded.join(', ')}. Hãy thử cách tiếp cận khác.`;
              }
            } catch {
              // ignore backup routing error
            }
          }

          // Nếu chỉ chạy tool 3D / thao tác cửa sổ thuần túy (không phải tool lấy dữ liệu / pack_skill) và LLM đã viết câu trả lời gọn -> không cần tốn thêm 1 vòng LLM
          const onlyPureDesktopAction =
            !stepHadFailure && stepHadSuccess &&
            stepToolCalls.every(t => ['control_window', 'open_app', 'open_folder', 'open_file', 'desktop_icon'].includes(t.tool)) &&
            stepCleanText.length >= 12 && pendingVisionPaths.length === 0;
          if (onlyPureDesktopAction) {
            finalCleanText = stepCleanText;
            break;
          }

          // Đưa kết quả tool thực tế (và ảnh Vision nếu có) quay lại cho LLM phân tích ở bước tiếp theo!
          loopMessages.push({
            role: 'assistant',
            content:
              stepCleanText ||
              `Đã gọi công cụ: ${stepToolCalls
                .map((t) => (t.tool === 'pack_skill' ? String(t.params.tool || 'pack_skill') : t.tool))
                .join(', ')}`,
          });
          const visionNote =
            pendingVisionPaths.length > 0
              ? `\n[VISION FEEDBACK] Đã đính kèm ${pendingVisionPaths.length} ảnh kết quả vừa tạo; hãy quan sát trực tiếp hình ảnh/biểu đồ để nhận xét chính xác.`
              : '';
          loopMessages.push({
            role: 'user',
            content: `${stepObservations.join('\n')}${visionNote}${escalationHint}\n\nHãy dựa trên kết quả thực tế ở trên để trả lời hoàn chỉnh cho người dùng (hoặc gọi bước công cụ tiếp theo nếu vẫn còn thiếu dữ liệu).`,
          });

          if (step === MAX_REACT_STEPS) {
            finalCleanText = stepHadFailure
              ? 'Một số thao tác chưa hoàn tất.\n' + stepObservations.join('\n')
              : lastToolOutputSummary || stepCleanText || 'Chưa có kết quả để xác nhận.';
          }
        }

        if (!finalCleanText) {
          finalCleanText = lastToolOutputSummary || 'Chưa có kết quả để xác nhận.';
          applyAutoEmotionFromText(finalCleanText);
        }

        // Auto-Detect HTML Fallback: nếu model trả nguyên code HTML thay vì gọi create_live_web_app -> tự publish & đẻ trứng chạy thật
        if (!evidence.started && wantLiveWebApp) {
          const { extractHtmlBlockFromReply } = await import('./liveWebBuilder');
          const detectedHtml = extractHtmlBlockFromReply(finalCleanText);
          if (detectedHtml) {
            const autoTitle =
              userText
                .replace(/^(?:hãy|giúp tớ|tạo|làm|viết|build|create)\s+/i, '')
                .trim()
                .slice(0, 46) || 'Duck Live Web App';
            evidence.started = true;
            const autoRes = await dispatchAiToolCallWithSummary({
              tool: 'create_live_web_app',
              params: {
                title: autoTitle,
                summary: `Tự động dựng chạy từ yêu cầu: ${userText.slice(0, 120)}`,
                html: detectedHtml,
              },
            });
            evidence.record('create_live_web_app', autoRes.ok, modelSteps);
            finalCleanText = autoRes.summary;
          }
        }

        // Safety fallback: Chỉ kích hoạt nếu không phải câu hỏi/than phiền và có mục đích gửi tin rõ ràng hoặc không ghim file
        if (!answerOnly && !evidence.started && !isQuestionOrMetaDiscussion(userText) && extractChatContactAndMessage(userText)) {
          evidence.started = true;
          const result = await dispatchAiToolCallWithSummary({ tool: 'agent_task', params: { goal: userText } });
          evidence.record('agent_task', result.ok, modelSteps);
          finalCleanText = result.summary;
        }
        if (!answerOnly && !evidence.started && !isQuestionOrMetaDiscussion(userText) && !hasPinnedFiles) {
          const chainedHandled = await executeChainedHeuristicCommands(userText);
          if (chainedHandled) {
            evidence.started = true;
          } else {
            const lower = userText.toLowerCase().trim();
            const explicitFileMatch = userText.match(
              /^(?:hãy\s+|hay\s+|giúp\s+tớ\s+|giup\s+to\s+|nhờ\s+|nho\s+)?(?:mở|mo|bật|bat|chạy|chay|open)\s+(?:t\s+|tớ\s+|cho tớ\s+|cho t\s+|giúp\s+|hộ\s+)?(?:file|tệp|tep|tập tin|tap tin)?\s*["']?([a-zA-Z0-9_.\-\\/: ]+\.[a-zA-Z0-9]{1,8})["']?$/i
            );
            if (explicitFileMatch?.[1]) {
              evidence.started = true;
              const file = explicitFileMatch[1].trim();
              const result = await openDesktopTarget(file, file, true);
              evidence.record('open_file', result.ok, modelSteps);
              finalCleanText = result.summary;
            } else if (/\b(?:đi bơi|bơi đi|xuống hồ)\b/.test(lower) || lower === 'swim') {
              triggerStartSwimming(true);
              evidence.record('swim', true, modelSteps);
            } else if (lower.includes('lên bờ') || lower.includes('dừng bơi')) {
              triggerStopSwimming(true);
              evidence.record('swim', true, modelSteps);
            }
          }
        }

        const honesty = ctxCompactor.verifyActionHonesty(userText, finalCleanText, evidence.canConfirm);
        finalCleanText = honesty.spoofDetected
          ? 'Chưa có kết quả xác nhận tác vụ đã hoàn tất.' +
            (lastToolOutputSummary ? '\n' + lastToolOutputSummary : '')
          : honesty.cleanedReply;

        const sugParsed = ctxCompactor.extractSuggestedSkillFromTurn(finalCleanText, userText, evidence.hasSuccess);
        finalCleanText = sugParsed.cleanedAnswer;

        // Detect any image paths mentioned directly in text as well
        const pathMatches = finalCleanText.match(/[a-zA-Z]:[\\/][^\s"'`<>|?*]+\.(?:png|jpg|jpeg|webp)/gi) || [];
        for (const pm of pathMatches) {
          if (!createdImagesThisTurn.includes(pm)) createdImagesThisTurn.push(pm);
        }

        const richMeta: RichTurnMeta = {
          engine: engine === 'Gemini' ? (lastRouterEndpointLabel || geminiModel) : engine,
          elapsed_ms: Math.round(performance.now() - turnStartMs),
          ...turnDiagnostics(),
          route_mode: plan.mode,
          context_ms: contextMs,
          model_steps: modelSteps,
          routed_tools: [...packToolNameSet],
          trace: [...richTraceThisTurn],
          image_paths: [...createdImagesThisTurn],
          suggested_skill: sugParsed.suggested,
          user_prompt: userText,
        };

        pushChatHistory('assistant', finalCleanText);
        window.dispatchEvent(
          new CustomEvent('duck-ws-assistant-message', {
            detail: { content: finalCleanText, meta: richMeta },
          })
        );
        const sensitive = /mật khẩu|password|passcode|api[_ ]?key|bearer |access_token|mã otp|private key/i;
        if (!casual && !sensitive.test(userText + ' ' + finalCleanText)) void saveSemanticMemory(`Chủ nhân: ${userText} -> Trợ lý: ${finalCleanText}`);
        if (!casual) void invoke('cog_learn_from_turn', {
          userPrompt: userText,
          prevUserPrompt: prevUserTurn,
          assistantReply: finalCleanText,
          executedTools: [...executedToolsThisTurn],
        }).catch(() => { });

        appState.velY = -6;
        appState.triggerSquash(0.88, 1.15);
        appState.setState('JUMPING');
        if (appState.expressionMood === 'neutral') {
          appState.setExpression('happy', 3.0);
        }
        appState.changeMood(3);
        stopAllThinkingClips();
        setBubbleThinkingState(false);
        fireAnimationTrigger('event', 'chat_reply', 'enter');
        setStreamSpeechText(`[${engine}] ${finalCleanText}`, finalCleanText);
        void speakVietnameseTts(finalCleanText);
      } catch (err) {
        stopAllThinkingClips();
        setBubbleThinkingState(false);
        const isUserAbort = String(err).includes('USER_ABORTED');
        let errReply: string;
        if (isUserAbort) {
          errReply = '[ĐÃ HỦY] Bạn đã dừng lệnh đang chạy.';
          speak(errReply);
        } else if (streamingBuffer && isStreamingActive) {
          const partial = sanitizeStreamingText(streamingBuffer);
          errReply = [partial, '[Gián đoạn] Phản hồi chưa hoàn tất.'].filter(Boolean).join('\n\n');
          pushChatHistory('assistant', errReply);
          speak(errReply);
        } else {
          updateLlmBadge(isOllamaOnline);
          // Never replay work after a tool, denial, or a partial pipeline.
          const handled = !evidence.started && !String(err).includes('ROUTER_REJECTED') &&
            await fallbackHeuristicCommandHandler(userText);
          errReply = handled
            ? lastToolOutputSummary || 'Đã xử lý bằng chế độ dự phòng offline.'
            : [`[LLM LỖI] ${err instanceof Error ? err.message : String(err)}`,
              evidence.started ? lastToolOutputSummary : ''].filter(Boolean).join('\n');
          if (!handled) {
            speak(errReply);
          }
        }
        window.dispatchEvent(
          new CustomEvent('duck-ws-assistant-message', {
            detail: {
              content: errReply,
              meta: {
                ...turnDiagnostics(),
                failure_kind: classifyIssue(String(err)), route_mode: plan.mode,
                engine: isUserAbort ? 'Cancelled' : 'Error',
                elapsed_ms: Math.round(performance.now() - turnStartMs),
                routed_tools: [],
                trace: [...richTraceThisTurn],
                image_paths: [],
                user_prompt: userText,
              },
            },
          })
        );
      } finally {
        streamMetrics = undefined;
        activeTurnAbortReject = null;
        skipNextCloudUserPush = false;
        if (webStreamTimerRef !== null) {
          window.clearTimeout(webStreamTimerRef);
          webStreamTimerRef = null;
        }
        broadcastMobileStreamDone(activeCloudStreamId);
        stopAllThinkingClips();
        setBubbleThinkingState(false);
        isStreamingActive = false;
        isBusy = false;
        appState.isChatting = false;
      }
    }

    function presentHabitSuggestion(appTitle: string, hour: number, totalSec: number) {
      const patternKey = `hour_${hour}_${appTitle}`;
      const mins = Math.max(1, Math.round(totalSec / 60));
      appState.setState('WAVING');

      if (appTitle.startsWith('YT: ')) {
        const topic = appTitle.slice(4).trim();
        speak(
          `[GỢI Ý YOUTUBE] Khoảng ${hour}h bạn hay nghe/xem "${topic}" (tổng ${mins} phút). Bạn có muốn tớ mở lại trên YouTube không?`
        );
        showSuggestionButtons(
          () => {
            appState.setExpression('happy', 3.0);
            void invoke('memory_record_feedback', { patternKey, accepted: true }).catch(() => { });
            void runPcOpen(
              `https://www.youtube.com/results?search_query=${encodeURIComponent(topic)}`,
              topic
            );
          },
          () => {
            appState.setExpression('sad', 2.4);
            void invoke('memory_record_feedback', { patternKey, accepted: false }).catch(() => { });
            speak('Okela, khi nào cần tớ sẽ nhắc sau nhé!');
          }
        );
        return;
      }

      if (appTitle.startsWith('Web: ')) {
        const site = appTitle.slice(5).trim();
        speak(
          `[GỢI Ý WEB] Khoảng ${hour}h bạn hay mở "${site}" (tổng ${mins} phút). Bạn có muốn tớ tìm mở lại trang này không?`
        );
        showSuggestionButtons(
          () => {
            appState.setExpression('happy', 3.0);
            void invoke('memory_record_feedback', { patternKey, accepted: true }).catch(() => { });
            void runPcOpen(
              `https://www.google.com/search?q=${encodeURIComponent(site)}`,
              site
            );
          },
          () => {
            appState.setExpression('sad', 2.4);
            void invoke('memory_record_feedback', { patternKey, accepted: false }).catch(() => { });
            speak('Okela, khi nào cần tớ sẽ nhắc sau nhé!');
          }
        );
        return;
      }

      speak(
        `[GỢI Ý CÁ NHÂN] Khoảng ${hour}h bạn hay dùng ${appTitle} (tổng ${mins} phút). Bạn có muốn tớ mở ${appTitle} hoặc bật nhạc nhẹ không?`
      );
      showSuggestionButtons(
        () => {
          appState.setExpression('happy', 3.0);
          void invoke('memory_record_feedback', { patternKey, accepted: true }).catch(() => { });
          if (appTitle === 'YouTube') {
            void runPcOpen('https://www.youtube.com', 'YouTube');
          } else if (appTitle === 'VS Code') {
            void runPcOpen('code', 'VS Code');
          } else {
            void runPcOpen('https://www.youtube.com/results?search_query=lofi+chill', 'Nhạc Lofi');
          }
        },
        () => {
          appState.setExpression('sad', 2.4);
          void invoke('memory_record_feedback', { patternKey, accepted: false }).catch(() => { });
          speak('Okela, khi nào cần tớ sẽ nhắc sau nhé!');
        }
      );
    }

    export async function runShowSuggestion() {
      const hour = new Date().getHours();
      const [ins, bh] = await Promise.all([
        runMemoryCheck(false),
        runBrowserHistoryCheck(false),
      ]);
      const habit = ins?.habit_for_hour;
      const fallbackApp = ins?.top_apps_today[0];
      const topYt = bh?.top_youtube[0];
      const topSite = bh?.top_sites[0];

      if (habit && (habit.app_title.startsWith('YT: ') || habit.app_title.startsWith('Web: '))) {
        presentHabitSuggestion(habit.app_title, hour, habit.total_sec);
        return;
      }

      if (topYt) {
        const cleanTitle = topYt.title.replace(/\s*[-—|]\s*YouTube$/i, '').trim();
        appState.setState('WAVING');
        speak(
          `[GỢI Ý TỪ ${bh.browser_name.toUpperCase()}] Thấy bạn hay nghe/xem "${cleanTitle}" (${topYt.visit_count} lượt). Muốn tớ mở ngay video/kênh này cho bạn không?`
        );
        showSuggestionButtons(
          () => {
            appState.setExpression('happy', 3.0);
            void runPcOpen(topYt.url, cleanTitle);
          },
          () => {
            appState.setExpression('sad', 2.4);
            speak('Okela, để sau nhé!');
          }
        );
        return;
      }

      if (habit) {
        presentHabitSuggestion(habit.app_title, hour, habit.total_sec);
        return;
      }

      if (topSite) {
        appState.setState('WAVING');
        speak(
          `[GỢI Ý WEB] Bạn hay vào trang "${topSite.title.slice(0, 28)}" (${topSite.visit_count} lượt). Có muốn tớ mở lại luôn không?`
        );
        showSuggestionButtons(
          () => {
            appState.setExpression('happy', 3.0);
            void runPcOpen(topSite.url, topSite.title.slice(0, 24));
          },
          () => speak('Okela, để lúc khác nhé!')
        );
        return;
      }

      if (fallbackApp) {
        presentHabitSuggestion(fallbackApp.app_title, hour, fallbackApp.total_sec);
        return;
      }

      appState.setState('WAVING');
      speak(
        '[GỢI Ý CÁ NHÂN] Tớ chưa có đủ dữ liệu thói quen giờ này. Bạn có muốn bật nhạc Lofi chill trong lúc làm việc không?'
      );
      showSuggestionButtons(
        () => {
          void runPcOpen('https://www.youtube.com/results?search_query=lofi+chill', 'Nhạc Lofi');
        },
        () => {
          speak('Okela, cứ làm việc thoải mái nhé!');
        }
      );
    }

    async function runProactiveCheckIn() {
      if (
        !autoCheckEnabled ||
        isBusy ||
        isP2pSessionActive() ||
        appState.state === 'DRAGGING' ||
        appState.state === 'PUSHING' ||
        appState.state === 'PULLING' ||
        appState.isStudioOpen
      ) {
        return;
      }

      proactiveStep = (proactiveStep + 1) % 4;

      if (proactiveStep === 0) {
        try {
          const hw = await invokeCachedTelemetry<HardwareInfo>('hw', 'check_hardware', false);
          updateHardwareDashboard(hw);
          const { cpuHigh, ramHigh } = isHardwareOverThreshold(hw);
          if (cpuHigh || ramHigh) {
            const alertText = `CPU ${hw.cpu_load_pct.toFixed(0)}% (>${cpuAlertPct}%), RAM ${hw.ram_used_gb.toFixed(1)} GB (>${ramAlertGb} GB) đang vượt ngưỡng!`;
            appState.setExpression('surprised', 3.5);
            showTelemetrySection('alert');
            pushDashboardAlert(`CẢNH BÁO: ${alertText}`);
            speak(`[CẢNH BÁO] ${alertText} Bạn có muốn tắt bớt ứng dụng nền không?`);
          }
        } catch {
          // Bỏ qua lỗi nền
        }
      } else if (proactiveStep === 1) {
        const net = await refreshLlmStatus();
        if (net && !net.internet_ok) {
          showTelemetrySection('alert');
          pushDashboardAlert('CẢNH BÁO MẠNG: Mất kết nối Internet!');
          speak('[CẢNH BÁO MẠNG] Hình như máy tính vừa mất kết nối Internet!');
        }
      } else if (proactiveStep === 2) {
        try {
          const btc = await invokeCachedTelemetry<BitcoinInfo>('btc', 'check_bitcoin', false);
          updateBitcoinDashboard(btc);
          if (lastBtcPrice !== null) {
            const diffPct = Math.abs(((btc.price_usd - lastBtcPrice) / lastBtcPrice) * 100);
            if (diffPct >= 0.8) {
              const sum = formatBitcoinSummary(btc);
              showTelemetrySection('btc');
              pushDashboardAlert(`BIẾN ĐỘNG: ${sum}`);
              speak(`[BIẾN ĐỘNG BTC] ${sum}`);
            }
          }
          lastBtcPrice = btc.price_usd;
        } catch {
          // Bỏ qua lỗi mạng
        }
      } else if (proactiveStep === 3) {
        // Tổng hợp thói quen từ SQLite & đưa gợi ý hành động có nút Đồng ý / Để sau
        const hour = new Date().getHours();
        const ins = await runMemoryCheck(false);
        const habit = ins?.habit_for_hour;
        const nowSec = Math.floor(Date.now() / 1000);

        if (
          habit &&
          habit.total_sec >= 120 &&
          habit.dismissed_count <= habit.accepted_count + 2 &&
          nowSec - habit.last_shown_at >= 1200
        ) {
          presentHabitSuggestion(habit.app_title, hour, habit.total_sec);
          return;
        }

        if (isOllamaOnline && !routerHealthyCount && !geminiApiKey.trim()) {
          isBusy = true;
          try {
            const hw = await invoke<HardwareInfo>('check_hardware').catch(() => null);
            if (hw) updateHardwareDashboard(hw);
            const hwSnippet = hw
              ? `CPU ${hw.cpu_load_pct.toFixed(0)}%, RAM ${hw.ram_used_pct.toFixed(0)}%.`
              : '';
            const topApp = ins?.top_apps_today[0]
              ? `Hôm nay dùng nhiều nhất: ${ins.top_apps_today[0].app_title}.`
              : '';
            const timeStr = new Date().toLocaleTimeString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
            });
            const longMemoryBlock = await buildLongMemoryPromptBlock();
            const prompt = `Bây giờ là ${timeStr}. ${hwSnippet} ${topApp} Hãy chủ động hỏi thăm chủ nhân 1 câu thật ngắn gọn (1 câu, tiếng Việt có dấu, không emoji) về công việc hoặc nhắc uống nước / nghỉ mắt.`;

            const reply = await invoke<string>('ask_ollama', {
              model: ollamaModel,
              messages: [
                {
                  role: 'system',
                  content:
                    `Bạn là Duck AI Manager.${longMemoryBlock} Chỉ trả lời đúng 1 câu ngắn bằng tiếng Việt có dấu, không emoji.`,
                },
                { role: 'user', content: prompt },
              ],
            });
            if (reply) {
              appState.setState('WAVING');
              speak(reply);
            }
          } catch {
            updateLlmBadge(false);
          } finally {
            isBusy = false;
          }
        }
      }
    }

    export type ScheduledContentKind = 'english' | 'news' | 'weather' | 'app_metrics' | 'btc';

    let lastEnglishAutoAt = Date.now();
    let lastNewsAutoAt = Date.now();
    let lastWeatherAutoAt = Date.now();
    let lastAppMetricsAutoAt = Date.now();
    let lastBtcAutoAt = Date.now();
    let lastAutoContentAnnouncementAt = 0;

    export function resetContentScheduleTimer(kind?: ScheduledContentKind) {
      const now = Date.now();
      if (!kind || kind === 'english') lastEnglishAutoAt = now;
      if (!kind || kind === 'news') lastNewsAutoAt = now;
      if (!kind || kind === 'weather') lastWeatherAutoAt = now;
      if (!kind || kind === 'app_metrics') lastAppMetricsAutoAt = now;
      if (!kind || kind === 'btc') lastBtcAutoAt = now;
    }

    export function getEnglishScheduleCountdownSec(): number {
      if (appState.englishIntervalMin <= 0) return -1;
      const elapsedMs = Date.now() - lastEnglishAutoAt;
      const totalMs = appState.englishIntervalMin * 60_000;
      return Math.max(0, Math.ceil((totalMs - elapsedMs) / 1000));
    }

    async function runScheduledWithRadarEffect(label: string, task: () => Promise<unknown>) {
      if (
        !isP2pSessionActive() &&
        appState.state !== 'SWIMMING' &&
        appState.state !== 'DRAGGING' &&
        appState.state !== 'SWINGING_WINDOW' &&
        appState.state !== 'BUTT_PLANT'
      ) {
        appState.setState('RADAR');
        show3DRadar(true);
        spawnScanEffect(appState.posX, appState.posY);
        speak(`[QUÉT RADAR TỰ ĐỘNG] Đang quét dữ liệu ${label}...`);
        await new Promise((r) => setTimeout(r, 1100));
      }
      await task();
    }

    export async function triggerScheduledContentNow(kind: ScheduledContentKind) {
      if (kind === 'english') {
        lastEnglishAutoAt = Date.now();
        if (!appState.isBubbleVisible) {
          toggleBubbleVisibility(true);
        }
        await runScheduledWithRadarEffect('Từ vựng Tiếng Anh', () => loadNextEnglishLesson(undefined, true));
      } else if (kind === 'news') {
        await runScheduledWithRadarEffect('Tin Tức Mới', () => loadAndSpeakLiveNews(undefined, true));
      } else if (kind === 'weather') {
        await runScheduledWithRadarEffect('Thời Tiết & Độ Ẩm', () => syncLiveWeather3D('auto', true));
      } else if (kind === 'app_metrics') {
        await runScheduledWithRadarEffect('Hiệu Năng App', () => runCheckAppMetrics(true));
      } else if (kind === 'btc') {
        await runScheduledWithRadarEffect('Giá Bitcoin (BTC)', () => runBitcoinCheck(true));
      }
    }

    async function checkScheduledContentIntervals() {
      if (
        isBusy ||
        isP2pSessionActive() ||
        appState.state === 'DRAGGING' ||
        appState.state === 'PUSHING' ||
        appState.state === 'PULLING' ||
        appState.state === 'SWIMMING' ||
        appState.state === 'SWINGING_WINDOW' ||
        appState.state === 'BUTT_PLANT' ||
        appState.isEdgePeekMode
      ) {
        return;
      }

      const now = Date.now();
      if (now - lastAutoContentAnnouncementAt < 20_000) {
        return;
      }

      if (
        appState.englishIntervalMin > 0 &&
        now - lastEnglishAutoAt >= appState.englishIntervalMin * 60_000
      ) {
        lastEnglishAutoAt = now;
        lastAutoContentAnnouncementAt = now;
        await triggerScheduledContentNow('english');
        return;
      }

      if (appState.isStudioOpen) {
        return;
      }

      if (
        appState.newsIntervalMin > 0 &&
        now - lastNewsAutoAt >= appState.newsIntervalMin * 60_000
      ) {
        lastNewsAutoAt = now;
        lastAutoContentAnnouncementAt = now;
        await triggerScheduledContentNow('news');
        return;
      }

      if (
        appState.weatherIntervalMin > 0 &&
        now - lastWeatherAutoAt >= appState.weatherIntervalMin * 60_000
      ) {
        lastWeatherAutoAt = now;
        lastAutoContentAnnouncementAt = now;
        await triggerScheduledContentNow('weather');
        return;
      }

      if (
        appState.appMetricsIntervalMin > 0 &&
        now - lastAppMetricsAutoAt >= appState.appMetricsIntervalMin * 60_000
      ) {
        lastAppMetricsAutoAt = now;
        lastAutoContentAnnouncementAt = now;
        await triggerScheduledContentNow('app_metrics');
        return;
      }

      if (
        appState.btcIntervalMin > 0 &&
        now - lastBtcAutoAt >= appState.btcIntervalMin * 60_000
      ) {
        lastBtcAutoAt = now;
        lastAutoContentAnnouncementAt = now;
        await triggerScheduledContentNow('btc');
        return;
      }
    }

    let lastClipboardContent = '';
    let continuousWorkMinutes = 0;

    export function checkClipboardAndBreakInterval() {
      if (isP2pSessionActive()) return;
      continuousWorkMinutes += 2;
      if (continuousWorkMinutes >= 50) {
        continuousWorkMinutes = 0;
        appState.setState('WAVING');
        speak('[NHẮC NGHỈ NGƠI] Bạn đã làm việc liên tục gần 1 tiếng rồi đấy! Hãy đứng dậy uống ngụm nước và cho mắt nghỉ ngơi 3-5 phút nhé.');
        return;
      }

      void invoke<string>('get_clipboard_text').then((text) => {
        if (!text || text.length < 5 || text.length > 500) return;
        const clean = text.trim();
        if (clean === lastClipboardContent) return;
        lastClipboardContent = clean;
        void invoke('clipboard_history_add', { content: clean }).catch(() => { });

        const isUrl = /^https?:\/\/[^\s]+$/i.test(clean);
        const isCode = clean.includes('{') && clean.includes('}') || clean.includes('function') || clean.includes('const ') || clean.includes('def ') || clean.includes('import ');
        const hasEnFunctionWord = /\b(the|and|for|with|that|this|from|have|will|your|about|which|when|what|where|would|could|should)\b/i.test(clean);
        const hasViNoAccentWord = /\b(hoi|xem|chua|com|anh|em|ban|minh|giup|zalo|nhan|gui|khong|duoc|nho|vao|tren|cho|voi|lam|ngu)\b/i.test(clean);
        const isEnglishParagraph =
          /^[a-zA-Z0-9\s.,'"`?!:;()\-]+$/.test(clean) &&
          clean.split(/\s+/).length > 4 &&
          hasEnFunctionWord &&
          !hasViNoAccentWord;

        if (isUrl && clean.includes('youtube.com')) {
          speak('Thấy bạn vừa copy link YouTube! Bạn có muốn tớ mở video này không?');
          showSuggestionButtons(
            () => {
              void runPcOpen(clean, 'YouTube Video');
            },
            () => { }
          );
        } else if (isCode && clean.length > 15) {
          speak(`Bạn vừa copy 1 đoạn code (${clean.slice(0, 28)}...). Cần tớ giải thích hoặc tối ưu không?`);
          showSuggestionButtons(
            () => {
              void chatWithLocalLlm(`Hãy giải thích hoặc kiểm tra lỗi đoạn code này giúp tôi: ${clean}`);
            },
            () => { }
          );
        } else if (isEnglishParagraph) {
          speak(`Bạn vừa copy đoạn tiếng Anh: "${clean.slice(0, 32)}...". Cần tớ dịch sang tiếng Việt không?`);
          showSuggestionButtons(
            () => {
              void chatWithLocalLlm(`Dịch đoạn tiếng Anh này sang tiếng Việt ngắn gọn: ${clean}`);
            },
            () => { }
          );
        }
      }).catch(() => { });
    }

    export function initAssistant() {
      registerToolForgeContext({
        getGeminiModel: () => geminiModel,
        getGeminiApiKey: () => geminiApiKey,
        getOllamaModel: () => ollamaModel,
        isOllamaOnline: () => isOllamaOnline,
        hasGeminiKey: () => Boolean(geminiApiKey.trim()),
      });
      void refreshCustomSkills();

      void refreshLlmStatus();

        // Lắng nghe Token Stream thời gian thực từ Local LLM / Rust và lọc sạch thẻ [TOOL:...] + đồng bộ cảm xúc câu đầu
        let lastWebFullSent = '';
        const flushWebStreamChunk = () => {
          webStreamTimerRef = null;
          if (!isStreamingActive) return;
          const cleanFull = sanitizeStreamingText(streamingBuffer);
          if (cleanFull && cleanFull !== lastWebFullSent) {
            lastWebFullSent = cleanFull;
            broadcastMobileFullText(activeCloudStreamId, cleanFull);
          }
        };

        void listen<string>('llm_router_status', (event) => {
          if (!isBusy) return;
          const msg = (event.payload || '').trim();
          if (msg) {
            if (/^Thử \d+\//.test(msg)) {
              lastLlmActivity = performance.now();
              streamingBuffer = '';
            }
            const failure = routerFailure(msg);
            if (failure && isStreamingActive) streamMetrics?.router_attempts.push(failure);
            emitTurnStatus('9ROUTER', msg);
            liveWebBuilderInstance?.handleRouterStatus(msg);
          }
        });

        // A burst of tokens needs one parse and layout, not one per token.
        let pendingPaint: number | undefined;
        void listen<string>('llm_stream_token', (event) => {
          if (!isStreamingActive) return;
          lastLlmActivity = performance.now();
          if (streamMetrics && event.payload) {
            streamMetrics.first_token_ms ??= Math.round(performance.now() - streamMetrics.started);
            streamMetrics.stream_chunks++;
          }
          if (!streamingBuffer && pendingPaint !== undefined) {
            window.clearTimeout(pendingPaint);
            pendingPaint = undefined;
          }
          streamingBuffer += event.payload;
          if (liveWebBuilderInstance?.handleRawHtmlStreamChunk(streamingBuffer.length)) {
            window.clearTimeout(pendingPaint);
            pendingPaint = undefined;
            return;
          }
          if (pendingPaint !== undefined) return;
          const paint = () => {
            pendingPaint = undefined;
            if (!isStreamingActive || !streamingBuffer) return;
            const cleanPartial = sanitizeStreamingText(streamingBuffer);
            if (cleanPartial) {
              stopAllThinkingClips();
              setBubbleThinkingState(true, `[${activeStreamEngine}] Đang phản hồi trực tiếp...`);
              if (!streamEmotionApplied && (cleanPartial.length >= 28 || /[.!?]/.test(cleanPartial))) {
                streamEmotionApplied = true;
                applyAutoEmotionFromText(cleanPartial);
              }
              setStreamSpeechText(`[${activeStreamEngine}] ${cleanPartial}`, cleanPartial);
              if (webStreamTimerRef === null) {
                webStreamTimerRef = window.setTimeout(flushWebStreamChunk, 140);
              }
            }
          };
          if (streamingBuffer.length === event.payload.length) paint();
          else pendingPaint = window.setTimeout(paint, 32);
        });

      setTimeout(() => {
        // Khởi tạo lười liveWebBuilder sau khi UI chính đã lên để nhận sự kiện từ Live Web Studio
        window.setTimeout(() => {
          void getLiveWebBuilder();
        }, 700);

        // Khôi phục lịch sử hội thoại gần nhất từ SQLite (kết hợp Topic-Clustered Compactor giữ ngữ cảnh dài)
        void invoke<ChatEntry[]>('memory_get_recent_chats', { limit: 16 })
          .then((entries) => {
            if (historyVersion || chatHistory.length || hasPendingTurn()) return;
            for (const e of entries) {
              if (e.role === 'user' || e.role === 'assistant') {
                chatHistory.push({ role: e.role, content: e.content });
              }
            }
          })
          .catch(() => { });

        // Tự động áp dụng các quy tắc hành vi đã học từ SQLite khi khởi động
        void runMemoryCheck(false).then((ins) => {
          if (!ins) return;
          for (const fact of ins.profile_facts) {
            if (fact.key === 'Quy tắc cửa sổ') {
              const allow = !fact.value.toLowerCase().includes('không');
              appState.windowInteractEnabled = allow;
              syncCheckbox('chk-win-interact', allow);
            } else if (fact.key === 'Quy tắc chủ động') {
              const allow = !fact.value.toLowerCase().includes('tắt');
              setAutoCheckEnabled(allow);
              syncCheckbox('chk-autocheck', allow);
            } else if (fact.key === 'Ngưỡng CPU') {
              const val = parseFloat(fact.value);
              if (!Number.isNaN(val)) setCpuAlertPct(val, false);
            } else if (fact.key === 'Ngưỡng RAM') {
              const val = parseFloat(fact.value);
              if (!Number.isNaN(val)) setRamAlertGb(val, false);
            }
          }
        });

        // Đồng bộ hiệu ứng thời tiết 3D Live Aura & nạp lịch sử từ vựng Tiếng Anh SQLite sau khởi động
        setTimeout(() => {
          void syncLiveWeather3D('auto', false);
          void refreshEnglishVocabHistoryUi();
        }, 5000);
      }, 1200);

      // Tự động thu thập thói quen sử dụng cửa sổ mỗi 15 giây vào SQLite
      window.setInterval(() => {
        if (document.hidden) return;
        const activeWin = findTargetWindow();
        if (activeWin) {
          const appName = normalizeAppName(activeWin.title, activeWin.process_name);
          const hour = new Date().getHours();
          void invoke('memory_log_activity', {
            appTitle: appName,
            hourOfDay: hour,
            durationSec: 15,
          }).catch(() => { });
        }
      }, 15_000);

      // Theo dõi ngưỡng cảnh báo CPU/RAM mỗi 90 giây (tránh spawn PowerShell WMI quá dày gây hao CPU nền)
      window.setInterval(() => {
        if (!document.hidden && autoCheckEnabled && !appState.isStudioOpen) {
          void checkHardwareAlertNow();
        }
      }, 90_000);

      window.setInterval(() => {
        if (document.hidden || appState.ecoMode) return;
        void runProactiveCheckIn();
      }, 120_000);

      window.setInterval(() => {
        void checkScheduledContentIntervals();
      }, 15_000);

      window.setInterval(() => {
        if (document.hidden) return;
        checkClipboardAndBreakInterval();
      }, 120_000);
    }
