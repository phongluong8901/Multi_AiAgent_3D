import { invoke } from '@tauri-apps/api/core';
import {
  buildDesktopInboundSyncPayload,
  computeActivePhysicsSummary,
} from '../../physics/accessoryPhysicsEngine';

export interface RocketSimStatus {
  running: boolean;
  pid: number | null;
  preset: string;
  binary_path: string | null;
  working_dir: string | null;
  message: string;
}

let speakRef: ((msg: string) => void) | null = null;
let pollTimerId: number | null = null;
let launching = false;
let initialized = false;

function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
  );
}

function setRocketSimActiveUi(running: boolean): void {
  const dockBtn = document.getElementById('dock-btn-rocket-sim');
  if (dockBtn) {
    dockBtn.classList.toggle('active', running);
    dockBtn.setAttribute('aria-pressed', String(running));
  }
  const actionBtn = document.getElementById('btn-rl-rocket-sim');
  if (actionBtn) {
    actionBtn.classList.toggle('active', running);
  }
}

function stopStatusPolling(): void {
  if (pollTimerId !== null) {
    window.clearInterval(pollTimerId);
    pollTimerId = null;
  }
}

function startStatusPolling(): void {
  stopStatusPolling();
  pollTimerId = window.setInterval(() => {
    if (!isTauriRuntime()) {
      stopStatusPolling();
      return;
    }
    void invoke<RocketSimStatus>('rocket_sim_status')
      .then((status) => {
        setRocketSimActiveUi(status.running);
        if (!status.running) {
          stopStatusPolling();
        }
      })
      .catch(() => {
        stopStatusPolling();
      });
  }, 4000);
}

export async function launchRocketSim(preset = 'microduck-jetpack'): Promise<void> {
  if (launching) return;
  if (!isTauriRuntime()) {
    speakRef?.(
      '[PHYSICS CORE] Tính năng Mô phỏng tên lửa (Rapier3D + Bevy) cần chạy trong app desktop Tauri.'
    );
    return;
  }

  launching = true;
  try {
    const summary = computeActivePhysicsSummary();
    const resolvedPreset =
      preset === 'microduck-jetpack'
        ? summary.hasCopter && !summary.hasRocket
          ? 'microduck-bamboo'
          : summary.hasWings && !summary.hasRocket
            ? 'microduck-wings'
            : preset
        : preset;
    const syncJson = JSON.stringify(buildDesktopInboundSyncPayload(), null, 2);
    const status = await invoke<RocketSimStatus>('rocket_sim_launch', {
      preset: resolvedPreset,
      syncJson,
    });
    setRocketSimActiveUi(status.running);
    if (status.running) {
      startStatusPolling();
    }
    if (status.message.includes('dua cua so len truoc')) {
      speakRef?.(
        '[PHYSICS CORE] Cửa sổ Mô phỏng tên lửa (Multi-Physics 3D Core) đang mở — đã đưa lên phía trước.'
      );
    } else {
      speakRef?.(
        '[PHYSICS CORE] Đã mở Mô phỏng tên lửa 3D (MicroDuck 4 Tên lửa · Rapier3D + Bevy). Bạn có thể chuyển đủ 16 bài toán vật lý ngay trong studio!'
      );
    }
  } catch (err) {
    setRocketSimActiveUi(false);
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('[PHYSICS CORE] Launch failed:', errMsg);
    speakRef?.(`[PHYSICS CORE] Không thể mở Mô phỏng tên lửa: ${errMsg}`);
  } finally {
    launching = false;
  }
}

export async function stopRocketSim(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke<RocketSimStatus>('rocket_sim_stop');
    setRocketSimActiveUi(false);
    stopStatusPolling();
  } catch (err) {
    console.error('[PHYSICS CORE] Stop failed:', err);
  }
}

export function initRocketSimUi(speakMessage: (msg: string) => void): void {
  speakRef = speakMessage;
  if (initialized) return;
  initialized = true;

  document.getElementById('dock-btn-rocket-sim')?.addEventListener('click', () => {
    void launchRocketSim('microduck-jetpack');
  });

  document.getElementById('btn-rl-rocket-sim')?.addEventListener('click', () => {
    void launchRocketSim('microduck-jetpack');
  });

  const skyDuckButtons = document.querySelectorAll<HTMLButtonElement>('#dock-btn-skyduck, #btn-rl-skyduck');
  const launchSkyDuck = async () => {
    if (!isTauriRuntime()) {
      speakRef?.('SkyDuck cần ứng dụng desktop trên Windows.');
      return;
    }
    skyDuckButtons.forEach(button => { button.disabled = true; });
    try {
      speakRef?.(await invoke<string>('skyduck_launch'));
    } catch (error) {
      speakRef?.('Không thể mở SkyDuck. ' + String(error));
    } finally {
      skyDuckButtons.forEach(button => { button.disabled = false; });
    }
  };
  skyDuckButtons.forEach(button => button.addEventListener('click', launchSkyDuck));

  window.addEventListener('duck-open-rocket-sim', (evt: Event) => {
    const detail = (evt as CustomEvent<{ preset?: string }>).detail;
    void launchRocketSim(detail?.preset || 'microduck-jetpack');
  });

  window.addEventListener('duck-flight-clips-updated', (evt: Event) => {
    const detail = (evt as CustomEvent<{ clips?: unknown[]; syncMessage?: string }>).detail;
    const clipCount = Array.isArray(detail?.clips) ? detail.clips.length : 0;
    if (detail?.syncMessage && detail.syncMessage.startsWith('[SYNC]')) {
      speakRef?.(`${detail.syncMessage} (${clipCount} clip bay thật sẵn sàng)`);
    }
  });

  if (isTauriRuntime()) {
    void invoke<RocketSimStatus>('rocket_sim_status')
      .then((status) => {
        setRocketSimActiveUi(status.running);
        if (status.running) {
          startStatusPolling();
        }
      })
      .catch(() => {
        // ignore startup probe errors
      });
  }
}
