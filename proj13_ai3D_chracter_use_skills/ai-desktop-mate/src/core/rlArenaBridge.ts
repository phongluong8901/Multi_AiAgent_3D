/**
 * Lightweight lazy-loading bridge for microduckRlArena3d.ts (107 KB) & microduckSlamNav.ts (70 KB).
 * Keeps 3D RL Arena / SLAM out of the initial index-*.js boot chunk while preserving
 * identical synchronous hot-path checks.
 */
type RlArenaMod = typeof import('./microduckRlArena3d');

let rlArenaMod: RlArenaMod | null = null;
let rlArenaLoadPromise: Promise<RlArenaMod> | null = null;
let pendingSpeakCb: Parameters<RlArenaMod['registerRlArenaSpeakCallback']>[0] | null = null;

export function ensureRlArenaModule(): Promise<RlArenaMod> {
  if (rlArenaMod) return Promise.resolve(rlArenaMod);
  if (!rlArenaLoadPromise) {
    rlArenaLoadPromise = import('./microduckRlArena3d').then((m) => {
      rlArenaMod = m;
      if (pendingSpeakCb) {
        m.registerRlArenaSpeakCallback(pendingSpeakCb);
      }
      return m;
    });
  }
  return rlArenaLoadPromise;
}

export function isRlArena3dActive(): boolean {
  return rlArenaMod ? rlArenaMod.isRlArena3dActive() : false;
}

export function getRlArena3dMode(): ReturnType<RlArenaMod['getRlArena3dMode']> | null {
  return rlArenaMod ? rlArenaMod.getRlArena3dMode() : null;
}

export function getRlArenaPose3d(): ReturnType<RlArenaMod['getRlArenaPose3d']> {
  return rlArenaMod
    ? rlArenaMod.getRlArenaPose3d()
    : { tiltX: 0, worldScale: 1, centerX: 0, centerY: 0 };
}

export function getRlArenaHudElement(): ReturnType<RlArenaMod['getRlArenaHudElement']> {
  return rlArenaMod ? rlArenaMod.getRlArenaHudElement() : null;
}

export function updateRlArena3d(
  ...args: Parameters<RlArenaMod['updateRlArena3d']>
) {
  if (rlArenaMod) rlArenaMod.updateRlArena3d(...args);
}

export function stopRlArena3d(silent?: boolean) {
  if (rlArenaMod) rlArenaMod.stopRlArena3d(silent);
}

export function registerRlArenaSpeakCallback(
  cb: Parameters<RlArenaMod['registerRlArenaSpeakCallback']>[0]
) {
  pendingSpeakCb = cb;
  if (rlArenaMod) rlArenaMod.registerRlArenaSpeakCallback(cb);
}

export function startRlArena3d(
  ...args: Parameters<RlArenaMod['startRlArena3d']>
): boolean {
  if (rlArenaMod) return rlArenaMod.startRlArena3d(...args);
  void ensureRlArenaModule().then((m) => m.startRlArena3d(...args));
  return true;
}

if (import.meta.hot) {
  import.meta.hot.accept('./microduckRlArena3d', (newMod) => {
    if (newMod) {
      rlArenaMod = newMod as unknown as RlArenaMod;
      if (pendingSpeakCb) {
        rlArenaMod.registerRlArenaSpeakCallback(pendingSpeakCb);
      }
    }
  });
}
