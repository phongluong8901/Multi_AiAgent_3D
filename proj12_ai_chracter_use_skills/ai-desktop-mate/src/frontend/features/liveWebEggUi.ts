import { invoke } from '@tauri-apps/api/core';
import { appState } from '../../core/state';
import { LiveWebAppRecord } from '../../core/types';
import {
  ensureWebEgg3D,
  removeWebEgg3D,
  syncWebEgg3DTransform,
  triggerWebEgg3DPop,
} from '../../core/webEggs3d';
import { DialogInteractOptions } from '../dialogs/dragHelper';

interface DuckWebEggItem {
  app: LiveWebAppRecord;
  el: HTMLDivElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hovered: boolean;
  settled: boolean;
  bobPhase: number;
}

export interface LiveWebEggUiDeps {
  syncHitboxToRust: (force: boolean) => void;
  speakMessage: (msg: string) => void;
  makeDialogDraggable: (
    el: HTMLElement | null,
    handleSelector: string,
    onSync: (force: boolean) => void,
    opts?: DialogInteractOptions
  ) => void;
}

const MAX_ACTIVE_EGGS = 4;
const eggs: DuckWebEggItem[] = [];
let savedDeps: LiveWebEggUiDeps | null = null;
let currentOpenApp: LiveWebAppRecord | null = null;
let isModalOpen = false;
let flockSimTime = 0;
let lastCapturedRuntimeErr = '';
let currentCodeText = '';

function getFlockLayer(): HTMLDivElement | null {
  return document.getElementById('duck-egg-flock-layer') as HTMLDivElement | null;
}

function getLiveModal(): HTMLDivElement | null {
  return document.getElementById('live-web-app-modal') as HTMLDivElement | null;
}

function getLiveIframe(): HTMLIFrameElement | null {
  return document.getElementById('live-web-app-iframe') as HTMLIFrameElement | null;
}

function escapeAttr(raw: string): string {
  return (raw || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildEggInnerHtml(app: LiveWebAppRecord): string {
  const safeTitle = escapeAttr(app.title || 'Live Web App');
  return `
    <span class="duck-egg-label">${safeTitle}</span>
    <button class="duck-egg-dismiss" type="button" title="Xóa trứng Web App này" aria-label="Xóa trứng">x</button>
  `;
}

function notifyActiveLiveApp(
  source: 'startup' | 'open' | 'hatch' | 'delete' = 'open',
  deletedId?: string
) {
  window.dispatchEvent(
    new CustomEvent('duck-live-app-active-changed', {
      detail: {
        app: currentOpenApp || eggs[0]?.app || null,
        source,
        deletedId,
      },
    })
  );
}

function removeEggLocal(id: string) {
  const idx = eggs.findIndex((item) => item.app.id === id);
  if (idx === -1) return;
  const [removed] = eggs.splice(idx, 1);
  removed.el.remove();
  removeWebEgg3D(id);
  if (currentOpenApp?.id === id) {
    currentOpenApp = null;
  }
  notifyActiveLiveApp('delete', id);
  savedDeps?.syncHitboxToRust(true);
}

export function openLiveWebApp(app: LiveWebAppRecord) {
  const modal = getLiveModal();
  const iframe = getLiveIframe();
  if (!modal || !iframe) return;

  currentOpenApp = app;
  isModalOpen = true;
  notifyActiveLiveApp('open');

  const titleEl = document.getElementById('live-app-title');
  const urlBadge = document.getElementById('live-app-url-badge');
  const summaryEl = document.getElementById('live-app-summary');
  const lanHintEl = document.getElementById('live-app-lan-hint');

  if (titleEl) {
    titleEl.textContent = app.title || 'Duck Live Web App';
    titleEl.title = app.title || '';
  }
  if (urlBadge) {
    if (app.url.startsWith('blob:')) {
      urlBadge.textContent = 'RAM Live';
    } else {
      try {
        urlBadge.textContent = new URL(app.url).host;
      } catch {
        urlBadge.textContent = app.url.replace(/^https?:\/\//, '').slice(0, 26);
      }
    }
    urlBadge.title = app.url;
  }
  if (summaryEl) summaryEl.textContent = app.summary || 'Đang chạy trực tiếp trên máy chủ Duck AI.';
  if (lanHintEl) lanHintEl.textContent = app.lan_url ? `| LAN: ${app.lan_url}` : '';

  modal.style.display = 'flex';
  const errBar = document.getElementById('live-app-error-bar');
  const codeDrawer = document.getElementById('live-app-code-drawer');
  const codeBtn = document.getElementById('btn-live-app-code');
  const refineStat = document.getElementById('live-app-refine-status');
  if (errBar) errBar.style.display = 'none';
  if (codeDrawer) codeDrawer.style.display = 'none';
  if (codeBtn) codeBtn.textContent = 'Xem Code';
  if (refineStat) refineStat.textContent = '';
  lastCapturedRuntimeErr = '';

  if (!modal.style.left || modal.style.left === 'auto') {
    const vw = appState.W || window.innerWidth || 1280;
    const vh = appState.H || window.innerHeight || 720;
    const w = Math.min(980, vw - 40);
    const h = Math.min(680, vh - 56);
    modal.style.width = `${w}px`;
    modal.style.height = `${h}px`;
    modal.style.left = `${Math.max(16, Math.round((vw - w) / 2))}px`;
    modal.style.top = `${Math.max(16, Math.round((vh - h) / 2))}px`;
  }

  const cacheBust = `${app.url}${app.url.includes('?') ? '&' : '?'}t=${Date.now()}`;
  iframe.src = cacheBust;
  savedDeps?.syncHitboxToRust(true);
}

export function closeLiveWebApp(collapseToEgg = true) {
  const modal = getLiveModal();
  const iframe = getLiveIframe();
  isModalOpen = false;
  if (modal) {
    modal.style.display = 'none';
  }
  if (iframe) {
    iframe.src = 'about:blank';
  }
  if (collapseToEgg && currentOpenApp) {
    triggerWebEgg3DPop(currentOpenApp.id);
    window.dispatchEvent(new CustomEvent('duck-wake-loop'));
  }
  savedDeps?.syncHitboxToRust(true);
}

function spawnOrPromoteEgg(app: LiveWebAppRecord, justHatched = false) {
  const layer = getFlockLayer();
  if (!layer) return;

  ensureWebEgg3D(app.id, app.accent_color || '#38bdf8');
  if (justHatched) {
    triggerWebEgg3DPop(app.id);
  }

  const existingIdx = eggs.findIndex((item) => item.app.id === app.id);
  if (existingIdx !== -1) {
    const existing = eggs[existingIdx];
    existing.app = app;
    existing.el.innerHTML = buildEggInnerHtml(app);
    eggs.splice(existingIdx, 1);
    eggs.unshift(existing);
    wireEggDomEvents(existing);
    if (justHatched) {
      existing.el.classList.add('is-fresh-hatch');
      window.setTimeout(() => existing.el.classList.remove('is-fresh-hatch'), 3800);
      notifyActiveLiveApp('hatch');
    }
    return;
  }

  while (eggs.length >= MAX_ACTIVE_EGGS) {
    const dropped = eggs.pop();
    if (dropped) {
      dropped.el.remove();
      removeWebEgg3D(dropped.app.id);
    }
  }

  const el = document.createElement('div');
  el.className = justHatched ? 'duck-web-egg is-fresh-hatch' : 'duck-web-egg';
  el.style.pointerEvents = 'auto';
  el.innerHTML = buildEggInnerHtml(app);
  el.title = `Bấm để mở Web App: ${app.title}`;

  const vw = appState.W || window.innerWidth || 1280;
  const vh = appState.H || window.innerHeight || 720;
  const spawnX = Math.max(30, Math.min(vw - 30, appState.posX));
  const spawnY = Math.max(30, Math.min(vh - 30, appState.posY - 34));
  const side = appState.facingAngle >= 0 ? -1 : 1;

  const item: DuckWebEggItem = {
    app,
    el,
    x: justHatched ? spawnX : Math.max(30, Math.min(vw - 30, spawnX + side * (90 + eggs.length * 42))),
    y: justHatched ? spawnY : Math.max(30, Math.min(vh - 30, spawnY - 22)),
    vx: justHatched ? side * 120 : 0,
    vy: justHatched ? -180 : 0,
    hovered: false,
    settled: !justHatched,
    bobPhase: eggs.length * 1.45,
  };

  if (justHatched) {
    eggs.unshift(item);
    window.setTimeout(() => el.classList.remove('is-fresh-hatch'), 3800);
  } else {
    eggs.push(item);
  }

  layer.appendChild(el);
  wireEggDomEvents(item);
  el.style.left = `${Math.round(item.x - 23)}px`;
  el.style.top = `${Math.round(item.y - 27)}px`;

  if (justHatched) {
    notifyActiveLiveApp('hatch');
  }
  window.dispatchEvent(new CustomEvent('duck-wake-loop'));
  savedDeps?.syncHitboxToRust(true);
}

function wireEggDomEvents(item: DuckWebEggItem) {
  item.el.onmouseenter = () => {
    item.hovered = true;
    window.dispatchEvent(new CustomEvent('duck-wake-loop'));
    savedDeps?.syncHitboxToRust(true);
  };
  item.el.onmouseleave = () => {
    item.hovered = false;
    window.dispatchEvent(new CustomEvent('duck-wake-loop'));
  };
  item.el.onclick = (ev) => {
    const target = ev.target as HTMLElement | null;
    if (target?.closest('.duck-egg-dismiss')) {
      ev.stopPropagation();
      const delId = item.app.id;
      removeEggLocal(delId);
      if (currentOpenApp?.id === delId && isModalOpen) {
        closeLiveWebApp(false);
      }
      void invoke('live_app_delete', { id: delId }).catch(() => { });
      return;
    }
    triggerWebEgg3DPop(item.app.id);
    window.dispatchEvent(new CustomEvent('duck-wake-loop'));
    openLiveWebApp(item.app);
  };
}

export function initLiveWebEggUi(deps: LiveWebEggUiDeps) {
  savedDeps = deps;
  const modal = getLiveModal();
  if (modal) {
    deps.makeDialogDraggable(modal, '.live-app-header', deps.syncHitboxToRust, {
      minWidth: 420,
      minHeight: 320,
    });
  }

  document.getElementById('btn-live-app-close')?.addEventListener('click', () => {
    closeLiveWebApp(true);
  });
  document.getElementById('btn-live-app-to-egg')?.addEventListener('click', () => {
    closeLiveWebApp(true);
  });
  document.getElementById('btn-live-app-reload')?.addEventListener('click', () => {
    if (currentOpenApp) openLiveWebApp(currentOpenApp);
  });
  document.getElementById('btn-live-app-browser')?.addEventListener('click', () => {
    if (!currentOpenApp) return;
    if (currentOpenApp.url.startsWith('blob:')) {
      deps.speakMessage(
        '[LIVE WEB] Đang chạy chế độ RAM (do chưa khởi động lại tauri dev nên chưa có URL localhost). Hãy dùng ngay trong cửa sổ này hoặc khởi động lại tauri dev!'
      );
      return;
    }
    void invoke('open_web_or_app', { target: currentOpenApp.url }).catch(() => { });
  });
  document.getElementById('btn-live-app-pip')?.addEventListener('click', () => {
    if (!currentOpenApp) return;
    if (currentOpenApp.url.startsWith('blob:')) {
      deps.speakMessage(
        '[LIVE WEB] Khởi động lại tauri dev 1 lần để mở bằng Cửa Sổ Riêng localhost; hiện bạn dùng trực tiếp ngay trong khung này nhé!'
      );
      return;
    }
    void invoke('mini_screen_open_web', {
      target: currentOpenApp.url,
      width: 960,
      height: 660,
      alwaysOnTop: true,
    }).catch((err) => {
      deps.speakMessage(`[LIVE WEB] Không mở được cửa sổ riêng: ${String(err)}`);
    });
  });
  document.getElementById('btn-live-app-delete')?.addEventListener('click', () => {
    if (!currentOpenApp) return;
    const delId = currentOpenApp.id;
    closeLiveWebApp(false);
    removeEggLocal(delId);
    void invoke('live_app_delete', { id: delId }).catch(() => { });
  });

  window.addEventListener('duck-hatch-web-egg', (ev: Event) => {
    const det = (ev as CustomEvent<{ app?: LiveWebAppRecord; autoOpen?: boolean }>).detail;
    if (!det?.app) return;
    spawnOrPromoteEgg(det.app, true);
    if (det.autoOpen) {
      openLiveWebApp(det.app);
    }
  });

  window.addEventListener('duck-open-live-web-app', (ev: Event) => {
    const det = (ev as CustomEvent<{ app?: LiveWebAppRecord }>).detail;
    if (det?.app) {
      openLiveWebApp(det.app);
    }
  });

  // Lắng nghe lỗi runtime từ trong iframe Live Web App -> bật 1-Click Self-Heal
  window.addEventListener('message', (ev: MessageEvent) => {
    const d = ev.data as { type?: string; appId?: string; message?: string; line?: number } | null;
    if (!d || d.type !== 'duck-live-app-error' || !isModalOpen || !currentOpenApp) return;
    if (d.appId && d.appId !== currentOpenApp.id && !currentOpenApp.id.startsWith('blob_')) return;
    lastCapturedRuntimeErr = d.line ? `Dòng ${d.line}: ${d.message}` : String(d.message || 'Script error');
    const errBar = document.getElementById('live-app-error-bar');
    const errText = document.getElementById('live-app-error-text');
    if (errText) errText.textContent = lastCapturedRuntimeErr;
    if (errBar) errBar.style.display = 'flex';
  });

  document.getElementById('btn-live-app-err-dismiss')?.addEventListener('click', () => {
    const errBar = document.getElementById('live-app-error-bar');
    if (errBar) errBar.style.display = 'none';
  });

  document.getElementById('btn-live-app-autofix')?.addEventListener('click', () => {
    if (!currentOpenApp) return;
    window.dispatchEvent(
      new CustomEvent('duck-refine-live-web-app', {
        detail: {
          app: currentOpenApp,
          instruction: 'Tự sửa triệt để lỗi JavaScript runtime và đảm bảo mọi nút/tính năng hoạt động hoàn hảo.',
          runtimeError: lastCapturedRuntimeErr || 'Runtime script error inside iframe',
        },
      })
    );
  });

  // Thanh Sửa tiếp App này (Edit-in-Place)
  const triggerRefine = () => {
    if (!currentOpenApp) return;
    const inp = document.getElementById('inp-live-app-refine') as HTMLInputElement | null;
    const instruction = (inp?.value || '').trim();
    if (!instruction) {
      const stat = document.getElementById('live-app-refine-status');
      if (stat) stat.textContent = 'Nhập yêu cầu cần sửa trước.';
      inp?.focus();
      return;
    }
    window.dispatchEvent(
      new CustomEvent('duck-refine-live-web-app', {
        detail: {
          app: currentOpenApp,
          instruction,
          runtimeError: lastCapturedRuntimeErr || undefined,
        },
      })
    );
  };
  document.getElementById('btn-live-app-refine')?.addEventListener('click', triggerRefine);
  document.getElementById('inp-live-app-refine')?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      triggerRefine();
    }
  });
  document.querySelectorAll('#live-web-app-modal .live-app-chip[data-quick-refine]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const prompt = (chip.getAttribute('data-quick-refine') || '').trim();
      const inp = document.getElementById('inp-live-app-refine') as HTMLInputElement | null;
      if (inp && prompt) {
        inp.value = prompt;
        triggerRefine();
      }
    });
  });

  window.addEventListener('duck-live-app-refine-status', (ev: Event) => {
    const det = (
      ev as CustomEvent<{ appId?: string; busy?: boolean; message?: string }>
    ).detail;
    if (!det || !currentOpenApp || det.appId !== currentOpenApp.id) return;
    const stat = document.getElementById('live-app-refine-status');
    const btn = document.getElementById('btn-live-app-refine') as HTMLButtonElement | null;
    const fixBtn = document.getElementById('btn-live-app-autofix') as HTMLButtonElement | null;
    if (stat) stat.textContent = det.message || '';
    if (btn) btn.disabled = Boolean(det.busy);
    if (fixBtn) fixBtn.disabled = Boolean(det.busy);
  });

  window.addEventListener('duck-live-app-updated', (ev: Event) => {
    const det = (
      ev as CustomEvent<{ app?: LiveWebAppRecord; message?: string; autoOpen?: boolean }>
    ).detail;
    if (!det?.app) return;
    const nextApp = det.app;
    const eggIdx = eggs.findIndex((e) => e.app.id === nextApp.id);
    if (eggIdx !== -1) {
      eggs[eggIdx].app = nextApp;
      eggs[eggIdx].el.innerHTML = buildEggInnerHtml(nextApp);
      wireEggDomEvents(eggs[eggIdx]);
    } else {
      spawnOrPromoteEgg(nextApp, false);
    }
    if (det.autoOpen || (currentOpenApp?.id === nextApp.id && isModalOpen)) {
      openLiveWebApp(nextApp);
      const inp = document.getElementById('inp-live-app-refine') as HTMLInputElement | null;
      const stat = document.getElementById('live-app-refine-status');
      const btn = document.getElementById('btn-live-app-refine') as HTMLButtonElement | null;
      const fixBtn = document.getElementById('btn-live-app-autofix') as HTMLButtonElement | null;
      if (inp) inp.value = '';
      if (btn) btn.disabled = false;
      if (fixBtn) fixBtn.disabled = false;
      if (stat) stat.textContent = det.message || '[ĐÃ CẬP NHẬT]';
    } else {
      notifyActiveLiveApp('open');
    }
  });

  // Xem & Tải mã nguồn .html
  const setCodeDrawerOpen = (open: boolean) => {
    const drawer = document.getElementById('live-app-code-drawer');
    const pre = document.getElementById('live-app-code-pre');
    const codeBtn = document.getElementById('btn-live-app-code');
    if (!drawer || !pre) return;
    if (!open) {
      drawer.style.display = 'none';
      if (codeBtn) codeBtn.textContent = 'Xem Code';
      return;
    }
    if (!currentOpenApp) return;
    drawer.style.display = 'flex';
    if (codeBtn) codeBtn.textContent = 'Ẩn Code';
    pre.textContent = 'Đang tải mã nguồn HTML5...';
    window.dispatchEvent(
      new CustomEvent('duck-request-live-app-source', {
        detail: {
          appId: currentOpenApp.id,
          onReady: (html: string) => {
            currentCodeText = html || '';
            pre.textContent = currentCodeText || 'Không đọc được mã nguồn.';
          },
        },
      })
    );
  };
  document.getElementById('btn-live-app-code')?.addEventListener('click', () => {
    const drawer = document.getElementById('live-app-code-drawer');
    setCodeDrawerOpen(!drawer || drawer.style.display === 'none');
  });
  document.getElementById('btn-live-app-close-code')?.addEventListener('click', () => {
    setCodeDrawerOpen(false);
  });
  document.getElementById('btn-live-app-copy-code')?.addEventListener('click', () => {
    if (!currentCodeText) return;
    void navigator.clipboard?.writeText(currentCodeText).catch(() => { });
    const btn = document.getElementById('btn-live-app-copy-code');
    if (btn) {
      btn.textContent = 'Đã Copy!';
      window.setTimeout(() => {
        btn.textContent = 'Copy Code';
      }, 1600);
    }
  });
  document.getElementById('btn-live-app-download-html')?.addEventListener('click', () => {
    if (!currentCodeText || !currentOpenApp) return;
    const safeName = (currentOpenApp.title || 'duck_live_app')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'duck_live_app';
    const blob = new Blob([currentCodeText], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${safeName}.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  });

  window.setTimeout(() => {
    void invoke<LiveWebAppRecord[]>('live_app_list')
      .then((list) => {
        for (const rec of (list || []).slice(0, MAX_ACTIVE_EGGS)) {
          spawnOrPromoteEgg(rec, false);
        }
        if (eggs.length > 0) {
          notifyActiveLiveApp('startup');
        }
      })
      .catch(() => { });
  }, 1200);
}

export function isWebEggSettling(): boolean {
  return eggs.some((e) => !e.settled || e.hovered);
}

export function needsFullScreenForWebEggs(): boolean {
  if (eggs.length === 0) return false;
  const s = appState.modelScale || 1.0;
  return eggs.some(
    (e) =>
      Math.abs(e.x - appState.posX) > 185 * s ||
      Math.abs(e.y - appState.posY) > 165 * s
  );
}

export function getWebEggHitboxSig(): string {
  if (eggs.length === 0 && !isModalOpen) return 'noegg';
  const eggSig = eggs.map((e) => `${Math.round(e.x / 8)},${Math.round(e.y / 8)}`).join(';');
  return `${eggSig}|m:${isModalOpen ? 1 : 0}`;
}

export function getWebEggHitboxRects(): Array<{ x: number; y: number; w: number; h: number }> {
  const rects: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (const egg of eggs) {
    const r = egg.el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const pad = 8;
    rects.push({
      x: Math.round(r.left - pad),
      y: Math.round(r.top - pad),
      w: Math.round(r.width + pad * 2),
      h: Math.round(r.height + pad * 2),
    });
  }
  if (isModalOpen) {
    const modal = getLiveModal();
    if (modal && modal.style.display !== 'none') {
      const mr = modal.getBoundingClientRect();
      if (mr.width > 0 && mr.height > 0) {
        rects.push({
          x: Math.round(mr.left),
          y: Math.round(mr.top),
          w: Math.round(mr.width),
          h: Math.round(mr.height),
        });
      }
    }
  }
  return rects;
}

export function updateWebEggFollowers(
  fromAnimLoop: boolean,
  delta: number,
  duckX: number,
  duckY: number,
  trailDir: number,
  modelScale: number,
  viewportW: number,
  viewportH: number
) {
  if (eggs.length === 0) return;
  const dt = Math.min(0.05, Math.max(0.001, delta));
  if (fromAnimLoop) flockSimTime += dt;

  const s = modelScale || 1.0;
  const sideSign = trailDir >= 0 ? -1 : 1;

  for (let i = 0; i < eggs.length; i++) {
    const egg = eggs[i];
    if (!egg.hovered) {
      const bobY = Math.sin(flockSimTime * 2.7 + egg.bobPhase) * 4.5;
      let targetX: number;
      let targetY: number;

      if (i === 0) {
        targetX = duckX + sideSign * Math.round(78 * s);
        targetY = duckY - Math.round(52 * s) + bobY;
      } else {
        const prev = eggs[i - 1];
        targetX = prev.x + sideSign * Math.round(42 * s);
        targetY = prev.y + (i % 2 === 0 ? -6 : 6) + bobY * 0.65;
      }

      targetX = Math.max(26, Math.min(viewportW - 26, targetX));
      targetY = Math.max(28, Math.min(viewportH - 30, targetY));

      const dx = targetX - egg.x;
      const dy = targetY - egg.y;
      const dist = Math.hypot(dx, dy);

      if (!fromAnimLoop && dist > 420) {
        egg.x = targetX;
        egg.y = targetY;
        egg.vx = 0;
        egg.vy = 0;
        egg.settled = true;
      } else {
        const stiffness = 24;
        const damping = 5.4;
        egg.vx += (dx * stiffness - egg.vx * damping) * dt;
        egg.vy += (dy * stiffness - egg.vy * damping) * dt;

        const spd = Math.hypot(egg.vx, egg.vy);
        if (spd > 1350) {
          const k = 1350 / spd;
          egg.vx *= k;
          egg.vy *= k;
        }

        egg.x += egg.vx * dt;
        egg.y += egg.vy * dt;

        const rem = Math.hypot(targetX - egg.x, targetY - egg.y);
        const newSpd = Math.hypot(egg.vx, egg.vy);
        if (rem < 0.6 && newSpd < 6) {
          egg.x = targetX;
          egg.y = targetY;
          egg.vx = 0;
          egg.vy = 0;
          if (!egg.settled) {
            egg.settled = true;
            savedDeps?.syncHitboxToRust(true);
          }
        } else {
          const wasSettled = egg.settled;
          egg.settled = false;
          if (wasSettled && !fromAnimLoop) {
            window.dispatchEvent(new CustomEvent('duck-wake-loop'));
          }
        }
      }
    }

    syncWebEgg3DTransform(egg.app.id, {
      x: egg.x,
      y: egg.y,
      vx: egg.vx,
      vy: egg.vy,
      index: i,
      trailDir,
      modelScale: s,
      hovered: egg.hovered,
      simTime: flockSimTime,
      delta: dt,
    });

    const leftPx = Math.round(egg.x - 23);
    const topPx = Math.round(egg.y - 27);
    const sig = `${leftPx},${topPx}`;
    if (egg.el.dataset.lastPos !== sig) {
      egg.el.dataset.lastPos = sig;
      egg.el.style.left = `${leftPx}px`;
      egg.el.style.top = `${topPx}px`;
    }
  }
}
