import { invoke } from '@tauri-apps/api/core';
import { AutomationRuleRecord, SyncedChatMessage } from '../../core/types';
import { appState } from '../../core/state';
import {
  getCloudAuthStatus,
  getCloudChatSseUrl,
  syncChatPullFromCloud,
  syncChatPushToCloud,
  syncChatStreamChunkToCloud,
} from '../../backend/toolForgeBridge';
import { chatWithLocalLlm, runDesktopAgentGoal } from '../../backend/assistant';
import {
  AutomationUiDeps,
  refreshAutomationRulesUi,
  runRuleTarget,
} from './automationRulesUi';

export interface WebRemoteSyncDeps {
  getBubbleInput: () => HTMLInputElement | null;
  getBtnSendMsg: () => HTMLButtonElement | null;
  toggleBubbleVisibility: (forceState?: boolean) => void;
  appendChatMessage: (role: 'user' | 'assistant', text: string) => void;
  speakMessage: (msg: string) => void;
  autoDeps: AutomationUiDeps;
  onAuthRefreshed?: (loggedIn: boolean, email: string) => void;
}

export function initWebRemoteSyncLoop(deps: WebRemoteSyncDeps) {
  let lastSyncedChatMs = Date.now() - 60_000;
  const seenSyncedMsgIds = new Set<string>();
  let isLoggedIn = false;

  const pushAssistantToWeb = async (content: string) => {
    deps.appendChatMessage('assistant', content);
    const msgId = `remote_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await syncChatPushToCloud(msgId, 'assistant', content, Date.now()).catch(() => {});
  };

  const handleRemoteSlashCommand = async (content: string): Promise<boolean> => {
    const trimmed = content.trim();
    if (!trimmed.startsWith('/')) return false;

    if (trimmed.toLowerCase().startsWith('/pc_deck ')) {
      const rest = trimmed.slice(9).trim();
      if (rest.startsWith('clip:')) {
        const clipTxt = rest.slice(5).trim();
        await invoke('set_clipboard_text', { text: clipTxt }).catch(() => {});
        await pushAssistantToWeb(`[REMOTE DECK] Đã chép vào Clipboard PC: "${clipTxt.slice(0, 60)}"`);
        return true;
      }
      if (rest.startsWith('open:')) {
        const target = rest.slice(5).trim();
        const out = await invoke<string>('open_web_or_app', { target }).catch((e) => String(e));
        await pushAssistantToWeb(`[REMOTE DECK] ${out}`);
        return true;
      }
      if (['vol_up', 'vol_down', 'mute', 'play_pause', 'next', 'prev'].includes(rest)) {
        const out = await invoke<string>('control_media', { action: rest }).catch((e) => String(e));
        await pushAssistantToWeb(`[REMOTE DECK] ${out}`);
        return true;
      }
      if (rest === 'lock_pc') {
        await invoke('lock_pc_screen').catch(() => {});
        await pushAssistantToWeb('[REMOTE DECK] Đã khóa màn hình máy tính.');
        return true;
      }
      if (rest === 'clean_ram') {
        const out = await invoke<string>('hardware_action', { action: 'clean_ram' }).catch((e) => String(e));
        await pushAssistantToWeb(`[REMOTE DECK] ${out}`);
        return true;
      }
      if (rest === 'brightness_up' || rest === 'brightness_down') {
        const out = await invoke<string>('hardware_action', { action: rest }).catch((e) => String(e));
        await pushAssistantToWeb(`[REMOTE DECK] ${out}`);
        return true;
      }
      if (rest === 'pull_clip') {
        const txt = await invoke<string>('get_clipboard_text').catch(() => '');
        await pushAssistantToWeb(
          txt
            ? `[CLIPBOARD PC]\n${txt.slice(0, 800)}`
            : '[CLIPBOARD PC] Clipboard trên máy tính hiện đang trống.'
        );
        return true;
      }
      if (rest === 'show_desktop') {
        const out = await invoke<string>('deep_system_control', { action: 'show_desktop' }).catch((e) => String(e));
        await pushAssistantToWeb(`[REMOTE DECK] ${out || 'Đã thu gọn cửa sổ hiện Desktop.'}`);
        return true;
      }
    }

    if (trimmed.toLowerCase().startsWith('/agent ')) {
      const goal = trimmed.slice(7).trim();
      if (!goal) {
        await pushAssistantToWeb('[REMOTE AGENT ERR] Thiếu mục tiêu sau lệnh /agent.');
        return true;
      }
      deps.toggleBubbleVisibility(true);
      deps.appendChatMessage('user', `[WEB AGENT] ${goal}`);
      try {
        const result = await runDesktopAgentGoal(goal, (line) => {
          deps.speakMessage(line);
        });
        await pushAssistantToWeb(result);
      } catch (err) {
        await pushAssistantToWeb(`[REMOTE AGENT ERR] ${String(err)}`);
      }
      return true;
    }

    if (trimmed.toLowerCase() === '/rules') {
      const rules = await invoke<AutomationRuleRecord[]>('auto_rule_list').catch(
        () => [] as AutomationRuleRecord[]
      );
      await syncChatPushToCloud(
        `rules_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        'assistant',
        `[REMOTE_RULES_JSON:${JSON.stringify(rules)}]`,
        Date.now()
      ).catch(() => {});
      return true;
    }

    const toggleMatch = trimmed.match(/^\/rule_toggle\s+(\S+)\s+(on|off|true|false)$/i);
    if (toggleMatch?.[1]) {
      const id = toggleMatch[1].trim();
      const enabled = toggleMatch[2].toLowerCase() === 'on' || toggleMatch[2].toLowerCase() === 'true';
      await invoke('auto_rule_toggle', { id, enabled }).catch(() => {});
      await refreshAutomationRulesUi(deps.autoDeps);
      const rules = await invoke<AutomationRuleRecord[]>('auto_rule_list').catch(
        () => [] as AutomationRuleRecord[]
      );
      await pushAssistantToWeb(
        `[REMOTE RULE] Đã ${enabled ? 'BẬT' : 'TẮT'} rule "${id}".\n[REMOTE_RULES_JSON:${JSON.stringify(rules)}]`
      );
      return true;
    }

    const runMatch = trimmed.match(/^\/rule_run\s+(\S+)$/i);
    if (runMatch?.[1]) {
      const id = runMatch[1].trim();
      const rules = await invoke<AutomationRuleRecord[]>('auto_rule_list').catch(
        () => [] as AutomationRuleRecord[]
      );
      const found = rules.find((r) => r.id === id);
      if (!found) {
        await pushAssistantToWeb(`[REMOTE RULE ERR] Không tìm thấy rule "${id}".`);
        return true;
      }
      deps.appendChatMessage('user', `[WEB RULE RUN] ${found.name}`);
      try {
        const out = await runRuleTarget(found, deps.autoDeps);
        await refreshAutomationRulesUi(deps.autoDeps);
        await pushAssistantToWeb(`[REMOTE RULE OK: ${found.name}]\n${out}`);
      } catch (err) {
        await pushAssistantToWeb(`[REMOTE RULE ERR] ${String(err)}`);
      }
      return true;
    }

    return false;
  };

  const pendingWebQueue: string[] = [];
  let drainingWebQueue = false;
  let sseSource: EventSource | null = null;
  let sseConnected = false;
  let sseReconnectTimer: number | null = null;
  let lastSafetyPollAt = 0;

  const drainPendingWebQueue = async () => {
    if (drainingWebQueue) return;
    drainingWebQueue = true;
    try {
      while (pendingWebQueue.length > 0) {
        if (appState.isChatting) {
          await new Promise((r) => window.setTimeout(r, 250));
          continue;
        }
        const nextMsg = pendingWebQueue.shift();
        if (!nextMsg) continue;
        await chatWithLocalLlm(nextMsg, { fromWeb: true });
      }
    } finally {
      drainingWebQueue = false;
    }
  };

  const processIncomingWebMessage = async (m: SyncedChatMessage | null | undefined) => {
    if (!m || !m.msg_id) return;
    if (typeof m.created_at_ms === 'number' && m.created_at_ms > lastSyncedChatMs) {
      lastSyncedChatMs = m.created_at_ms;
    }
    if (seenSyncedMsgIds.has(m.msg_id)) return;
    seenSyncedMsgIds.add(m.msg_id);
    if (seenSyncedMsgIds.size > 400) {
      const oldest = seenSyncedMsgIds.values().next().value;
      if (oldest) seenSyncedMsgIds.delete(oldest);
    }
    if (m.source === 'web' && m.role === 'user') {
      const handledCmd = await handleRemoteSlashCommand(m.content);
      if (handledCmd) return;

      pendingWebQueue.push(m.content);
      void drainPendingWebQueue();
    }
  };

  const pullSyncedWebChatMessages = async () => {
    if (!isLoggedIn) return;
    lastSafetyPollAt = Date.now();
    try {
      const items = await syncChatPullFromCloud(lastSyncedChatMs);
      for (const m of items) {
        await processIncomingWebMessage(m);
      }
    } catch {
      // silent when backend online is not running
    }
  };

  const closeCloudSse = () => {
    if (sseReconnectTimer !== null) {
      window.clearTimeout(sseReconnectTimer);
      sseReconnectTimer = null;
    }
    if (sseSource) {
      try {
        sseSource.close();
      } catch {
        // ignore close error
      }
      sseSource = null;
    }
    sseConnected = false;
  };

  const connectCloudSse = async () => {
    if (!isLoggedIn) {
      closeCloudSse();
      return;
    }
    if (sseSource) return;
    try {
      const sseUrl = await getCloudChatSseUrl();
      if (!isLoggedIn || !sseUrl) return;
      const es = new EventSource(sseUrl);
      sseSource = es;

      const markOpen = () => {
        sseConnected = true;
        void pullSyncedWebChatMessages();
      };
      es.onopen = markOpen;
      es.addEventListener('ready', markOpen);

      es.onmessage = (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(String(ev.data || '{}')) as SyncedChatMessage;
          void processIncomingWebMessage(parsed);
        } catch {
          // ignore malformed SSE packet
        }
      };

      es.onerror = () => {
        if (sseSource === es) {
          closeCloudSse();
        }
        if (isLoggedIn && sseReconnectTimer === null) {
          sseReconnectTimer = window.setTimeout(() => {
            sseReconnectTimer = null;
            void connectCloudSse();
          }, 4500);
        }
      };
    } catch {
      sseConnected = false;
    }
  };

  const refreshAuth = async () => {
    try {
      const auth = await getCloudAuthStatus();
      isLoggedIn = Boolean(auth.logged_in);
      deps.onAuthRefreshed?.(isLoggedIn, auth.email || '');
      if (isLoggedIn) {
        void connectCloudSse();
        void pullSyncedWebChatMessages();
      } else {
        closeCloudSse();
      }
    } catch {
      // ignore offline
    }
  };

  void refreshAuth();
  window.setInterval(() => {
    if (!isLoggedIn) return;
    const intervalMs = sseConnected ? 25_000 : 5_000;
    if (Date.now() - lastSafetyPollAt >= intervalMs) {
      void pullSyncedWebChatMessages();
    }
  }, 5000);

  window.addEventListener('duck-cloud-auth-changed', (ev: Event) => {
    const det = (ev as CustomEvent).detail as { logged_in?: boolean } | undefined;
    if (typeof det?.logged_in === 'boolean') {
      isLoggedIn = det.logged_in;
      if (isLoggedIn) {
        void connectCloudSse();
        void pullSyncedWebChatMessages();
      } else {
        closeCloudSse();
      }
    }
  });

  // Expose helper for done stream chunks when needed
  void syncChatStreamChunkToCloud;
  return {
    setLoggedIn: (v: boolean) => {
      isLoggedIn = v;
      if (v) {
        void connectCloudSse();
      } else {
        closeCloudSse();
      }
    },
    pullNow: pullSyncedWebChatMessages,
  };
}
