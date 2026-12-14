/**
 * Global Heartbeat Scheduler (1 single 1Hz timer instead of scattered setInterval loops).
 * Automatically skips non-essential tasks when document.hidden or Zero-Render Hibernate is active.
 */
export interface HeartbeatTaskOptions {
  skipWhenHidden?: boolean;
  skipWhenHibernated?: boolean;
}

interface HeartbeatEntry {
  id: string;
  intervalSec: number;
  lastRunMs: number;
  fn: () => void;
  skipWhenHidden: boolean;
  skipWhenHibernated: boolean;
}

const tasks = new Map<string, HeartbeatEntry>();
let timerId: number | null = null;
let hibernated = false;

export function setHeartbeatHibernated(val: boolean) {
  hibernated = val;
}

export function isHeartbeatHibernated(): boolean {
  return hibernated;
}

function tickHeartbeat() {
  const now = performance.now();
  const isHidden = typeof document !== 'undefined' && document.hidden;
  for (const entry of tasks.values()) {
    if (entry.skipWhenHidden && isHidden) continue;
    if (entry.skipWhenHibernated && hibernated) continue;
    if (now - entry.lastRunMs >= entry.intervalSec * 1000) {
      entry.lastRunMs = now;
      try {
        entry.fn();
      } catch (err) {
        console.warn(`[HEARTBEAT] Task "${entry.id}" error:`, err);
      }
    }
  }
}

function ensureStarted() {
  if (timerId !== null) return;
  timerId = window.setInterval(tickHeartbeat, 1000);
}

export function registerHeartbeatTask(
  id: string,
  intervalSec: number,
  fn: () => void,
  opts?: HeartbeatTaskOptions
) {
  tasks.set(id, {
    id,
    intervalSec: Math.max(1, intervalSec),
    lastRunMs: performance.now(),
    fn,
    skipWhenHidden: opts?.skipWhenHidden ?? true,
    skipWhenHibernated: opts?.skipWhenHibernated ?? true,
  });
  ensureStarted();
}

export function unregisterHeartbeatTask(id: string) {
  tasks.delete(id);
  if (tasks.size === 0 && timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
}
