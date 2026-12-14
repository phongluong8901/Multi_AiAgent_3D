import { invoke } from '@tauri-apps/api/core';
import { syncChatStreamChunkToCloud } from './toolForgeBridge';

let lastPhaseSentAt = 0;

function pushLanStreamChunk(streamId: string, token: string, done: boolean) {
  void invoke('p2p_push_deck_stream_chunk', {
    streamId,
    token,
    done,
  }).catch(() => {});
}

export function broadcastMobilePhase(streamId: string, phase: string, detail: string) {
  const now = Date.now();
  if (now - lastPhaseSentAt < 120) return;
  lastPhaseSentAt = now;
  const payload = `__PHASE__:${JSON.stringify({ phase, detail })}`;
  void syncChatStreamChunkToCloud(streamId, payload, false).catch(() => {});
  pushLanStreamChunk(streamId, payload, false);
}

export function broadcastMobileFullText(streamId: string, cleanFullText: string) {
  if (!cleanFullText) return;
  const payload = `__FULL__:${cleanFullText}`;
  void syncChatStreamChunkToCloud(streamId, payload, false).catch(() => {});
  pushLanStreamChunk(streamId, payload, false);
}

export function broadcastMobileStreamDone(streamId: string) {
  void syncChatStreamChunkToCloud(streamId, '', true).catch(() => {});
  pushLanStreamChunk(streamId, '', true);
}
