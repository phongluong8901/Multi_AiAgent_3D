import { appState } from '../../core/state';

// Chat và bảng cảnh báo nhận tọa độ nội suy từ updateUiPosition.
const anchored = new Set(['speech-bubble', 'left-telemetry-panel', 'sticky-notes-widget']);
const managed = new Set<HTMLElement>();
let nextDialogZ = 10032;

function centerDialog(el: HTMLElement) {
  if (anchored.has(el.id) || getComputedStyle(el).position !== 'fixed' ||
      el.matches('.dws-maximized,.eng-expanded,.mm-expanded,.bk-expanded,.eng-minimized,.mm-minimized')) return;
  el.classList.remove('dialog-dragged');
  delete el.dataset.userPlaced;
  Object.assign(el.style, {
    left: '50%', top: '50%', right: 'auto', bottom: 'auto',
    transform: 'translate(-50%, -50%)',
  });
}

function trackDialog(el: HTMLElement, sync: (force: boolean) => void) {
  if (anchored.has(el.id)) return;
  managed.add(el);
  let visible = false;
  let lastW = 0;
  let lastH = 0;
  let rafId = 0;
  const scheduleSync = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      sync(true);
    });
  };
  // Theo dõi cả lúc mở, đóng, phóng to, thu nhỏ, hay kéo co giãn để luôn đồng bộ hitbox với Rust.
  const observer = new ResizeObserver(() => {
    const w = Math.round(el.offsetWidth);
    const h = Math.round(el.offsetHeight);
    const open = w > 0 && h > 0;
    if (open && !visible) {
      centerDialog(el);
      bringDialogToFront(el);
      lastW = Math.round(el.offsetWidth);
      lastH = Math.round(el.offsetHeight);
      sync(true);
      scheduleSync();
    } else if (!open && visible) {
      lastW = 0;
      lastH = 0;
      sync(true);
      scheduleSync();
    } else if (open && (Math.abs(w - lastW) >= 2 || Math.abs(h - lastH) >= 2)) {
      lastW = w;
      lastH = h;
      scheduleSync();
    }
    visible = open;
  });
  observer.observe(el);
  window.addEventListener('resize', () => {
    if (!visible || !el.classList.contains('dialog-dragged')) return;
    const box = el.getBoundingClientRect();
    el.style.left = Math.max(0, Math.min(box.left, innerWidth - box.width)) + 'px';
    el.style.top = Math.max(0, Math.min(box.top, innerHeight - box.height)) + 'px';
    sync(true);
  });
}

export function bringDialogToFront(el: HTMLElement | null) {
  if (!el || el.id === 'speech-bubble' || el.id === 'companion-dock') return;
  if (nextDialogZ >= 10085) {
    nextDialogZ = 10032;
    const visible = [...managed].filter(d => d !== el && d.offsetWidth)
      .sort((a,b) => Number(a.style.zIndex) - Number(b.style.zIndex));
    for (const d of visible) d.style.zIndex = String(++nextDialogZ);
  }
  nextDialogZ += 1;
  el.style.zIndex = String(nextDialogZ);
}

export interface DialogInteractOptions {
  resizable?: boolean;
  minWidth?: number;
  minHeight?: number;
  /** Giữ vị trí tự động bám theo nhân vật khi chỉ kéo giãn kích thước (vd: #speech-bubble) */
  keepFollowOnResize?: boolean;
  /** Tùy biến hành vi khi double-click thanh tiêu đề (vd: phóng to/thu nhỏ dialog) */
  onHeaderDblClick?: () => void;
}

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se' | '';

const CURSOR_MAP: Record<Exclude<ResizeDir, ''>, string> = {
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
};

function detectResizeDir(
  el: HTMLElement,
  clientX: number,
  clientY: number
): ResizeDir {
  if (
    el.classList.contains('dws-maximized') ||
    el.classList.contains('eng-expanded') ||
    el.classList.contains('mm-expanded') ||
    el.classList.contains('bk-expanded') ||
    el.classList.contains('eng-minimized') ||
    el.classList.contains('mm-minimized')
  ) {
    return '';
  }
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return '';

  const edge = 7;
  const corner = 15;
  const dxLeft = clientX - r.left;
  const dxRight = r.right - clientX;
  const dyTop = clientY - r.top;
  const dyBottom = r.bottom - clientY;

  if (dxLeft < -2 || dxRight < -2 || dyTop < -2 || dyBottom < -2) {
    return '';
  }

  // Góc ưu tiên cao hơn để kéo chéo 2 chiều dễ dàng (kể cả góc dưới-phải có grip)
  if (dyBottom <= corner && dxRight <= corner) return 'se';
  if (dyBottom <= corner && dxLeft <= corner) return 'sw';
  if (dyTop <= corner && dxRight <= corner) return 'ne';
  if (dyTop <= corner && dxLeft <= corner) return 'nw';

  // Tránh đè lên thanh cuộn dọc của hộp thoại có scrollbar ở giữa cạnh phải
  const hasVertScroll = el.scrollHeight > el.clientHeight + 4;
  const rightEdgeZone = hasVertScroll ? 4 : edge;

  if (dxLeft <= edge) return 'w';
  if (dxRight <= rightEdgeZone) return 'e';
  if (dyTop <= edge) return 'n';
  if (dyBottom <= edge) return 's';
  return '';
}

export function makeDialogResizable(
  dialogEl: HTMLElement | null,
  onSyncHitbox: (force: boolean) => void,
  opts?: DialogInteractOptions
) {
  if (!dialogEl || dialogEl.dataset.resizableBound === '1') return;
  dialogEl.dataset.resizableBound = '1';
  dialogEl.classList.add('dialog-resizable');

  const minW = opts?.minWidth ?? 280;
  const minH = opts?.minHeight ?? 150;
  const keepFollow = Boolean(opts?.keepFollowOnResize);

  let resizingDir: ResizeDir = '';
  let startX = 0;
  let startY = 0;
  let startRect = { left: 0, top: 0, width: 0, height: 0 };
  let lastLiveSyncAt = 0;

  dialogEl.addEventListener(
    'pointermove',
    (e) => {
      if (resizingDir) {
        const vw = appState.W || window.innerWidth || 1920;
        const vh = appState.H || window.innerHeight || 1080;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        let newLeft = startRect.left;
        let newTop = startRect.top;
        let newW = startRect.width;
        let newH = startRect.height;

        if (resizingDir.includes('e')) {
          newW = Math.min(vw - newLeft - 8, Math.max(minW, startRect.width + dx));
        }
        if (resizingDir.includes('s')) {
          newH = Math.min(vh - newTop - 8, Math.max(minH, startRect.height + dy));
        }
        if (resizingDir.includes('w')) {
          const maxDeltaLeft = startRect.width - minW;
          const clampedDx = Math.max(8 - startRect.left, Math.min(maxDeltaLeft, dx));
          newLeft = startRect.left + clampedDx;
          newW = startRect.width - clampedDx;
        }
        if (resizingDir.includes('n')) {
          const maxDeltaTop = startRect.height - minH;
          const clampedDy = Math.max(8 - startRect.top, Math.min(maxDeltaTop, dy));
          newTop = startRect.top + clampedDy;
          newH = startRect.height - clampedDy;
        }

        dialogEl.style.width = `${Math.round(newW)}px`;
        dialogEl.style.height = `${Math.round(newH)}px`;
        dialogEl.style.maxWidth = 'calc(100vw - 16px)';
        dialogEl.style.maxHeight = 'calc(100vh - 16px)';

        if (!keepFollow || dialogEl.classList.contains('dialog-dragged')) {
          dialogEl.style.left = `${Math.round(newLeft)}px`;
          dialogEl.style.top = `${Math.round(newTop)}px`;
          delete dialogEl.dataset.lastPos;
        }

        const now = performance.now();
        if (now - lastLiveSyncAt >= 65) {
          lastLiveSyncAt = now;
          onSyncHitbox(true);
        }
        return;
      }

      const dir = detectResizeDir(dialogEl, e.clientX, e.clientY);
      dialogEl.style.cursor = dir ? CURSOR_MAP[dir] : '';
    },
    { passive: true }
  );

  dialogEl.addEventListener('pointerleave', () => {
    if (!resizingDir) {
      dialogEl.style.cursor = '';
    }
  });

  dialogEl.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return;
      const dir = detectResizeDir(dialogEl, e.clientX, e.clientY);
      if (!dir) return;

      e.preventDefault();
      e.stopPropagation();

      const r = dialogEl.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;

      resizingDir = dir;
      startX = e.clientX;
      startY = e.clientY;
      startRect = {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      };

      dialogEl.classList.remove('ui-pop-in');
      dialogEl.classList.add('dialog-resized');

      if (!keepFollow || dialogEl.classList.contains('dialog-dragged')) {
        dialogEl.classList.add('dialog-dragged');
        dialogEl.style.left = `${Math.round(r.left)}px`;
        dialogEl.style.top = `${Math.round(r.top)}px`;
        dialogEl.style.right = 'auto';
        dialogEl.style.bottom = 'auto';
        dialogEl.style.transform = 'none';
      }

      dialogEl.style.width = `${Math.round(r.width)}px`;
      dialogEl.style.height = `${Math.round(r.height)}px`;
      dialogEl.style.maxWidth = 'calc(100vw - 16px)';
      dialogEl.style.maxHeight = 'calc(100vh - 16px)';
      dialogEl.style.cursor = CURSOR_MAP[dir];

      try {
        dialogEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    },
    true
  );

  const finishResize = (e: PointerEvent) => {
    if (!resizingDir) return;
    resizingDir = '';
    dialogEl.style.cursor = '';
    try {
      if (dialogEl.hasPointerCapture(e.pointerId)) {
        dialogEl.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    onSyncHitbox(true);
    requestAnimationFrame(() => onSyncHitbox(true));
  };

  dialogEl.addEventListener('pointerup', finishResize);
  dialogEl.addEventListener('pointercancel', finishResize);
  dialogEl.addEventListener('lostpointercapture', finishResize);
}

export function resetDialogPositionAndSize(
  dialogEl: HTMLElement | null,
  onSyncHitbox?: (force: boolean) => void
) {
  if (!dialogEl) return;
  dialogEl.classList.remove('dialog-dragged', 'dialog-resized');
  delete dialogEl.dataset.userPlaced;
  dialogEl.style.left = '';
  dialogEl.style.top = '';
  dialogEl.style.right = '';
  dialogEl.style.bottom = '';
  dialogEl.style.width = '';
  dialogEl.style.height = '';
  dialogEl.style.maxWidth = '';
  dialogEl.style.maxHeight = '';
  dialogEl.style.transform = '';
  delete dialogEl.dataset.lastPos;
  centerDialog(dialogEl);
  window.dispatchEvent(new Event('duck-resume-follow'));
  onSyncHitbox?.(true);
}

export function makeDialogDraggable(
  dialogEl: HTMLElement | null,
  handleSelector: string,
  onSyncHitbox: (force: boolean) => void,
  opts?: DialogInteractOptions
) {
  if (!dialogEl) return;

  if (dialogEl.dataset.zFrontBound !== '1') {
    dialogEl.dataset.zFrontBound = '1';
    trackDialog(dialogEl, onSyncHitbox);
    dialogEl.addEventListener(
      'pointerdown',
      () => {
        bringDialogToFront(dialogEl);
      },
      true
    );
  }

  if (opts?.resizable !== false) {
    makeDialogResizable(dialogEl, onSyncHitbox, opts);
  }

  const handle = dialogEl.querySelector(handleSelector) as HTMLElement | null;
  if (!handle || handle.dataset.dragBound === '1') return;
  handle.dataset.dragBound = '1';
  handle.classList.add('dialog-drag-handle');
  if (!handle.title) {
    handle.title = opts?.onHeaderDblClick
      ? 'Kéo tiêu đề để di chuyển | Kéo viền/góc để co giãn | Double-click để phóng to / thu nhỏ'
      : 'Kéo tiêu đề để di chuyển | Kéo viền/góc để co giãn | Double-click để đặt lại mặc định';
  }

  let dragging = false;
  let origin: DOMRect | null = null;
  let offX = 0;
  let offY = 0;

  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (
      dialogEl.classList.contains('eng-expanded') ||
      dialogEl.classList.contains('mm-expanded') ||
      dialogEl.classList.contains('bk-expanded') ||
      dialogEl.classList.contains('dws-maximized')
    ) {
      return;
    }
    if (opts?.resizable !== false && detectResizeDir(dialogEl, e.clientX, e.clientY)) return;
    if (
      (e.target as Element | null)?.closest(
        'button, input, select, textarea, a, label, option'
      )
    ) {
      return;
    }
    const r = dialogEl.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    // Chạm vào tiêu đề chưa phải là ghim cửa sổ. Chờ thao tác kéo thực sự.
    origin = r;
    offX = e.clientX - r.left;
    offY = e.clientY - r.top;
    try {
      handle.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  });

  let lastDragSyncAt = 0;

  handle.addEventListener('pointermove', (e) => {
    if (!origin) return;
    if (!dragging) {
      if (Math.hypot(e.clientX-offX-origin.left,e.clientY-offY-origin.top) < 5) return;
      dragging = true;
      handle.classList.add('is-dragging');
      dialogEl.classList.remove('ui-pop-in');
      dialogEl.classList.add('dialog-dragged');
      dialogEl.style.right = 'auto';
      dialogEl.style.bottom = 'auto';
      dialogEl.style.transform = 'none';
    }
    const vw = appState.W || window.innerWidth || 1920;
    const vh = appState.H || window.innerHeight || 1080;
    const w = dialogEl.offsetWidth || 440;
    const maxX = Math.max(8, vw - Math.min(w, vw - 16) - 8);
    const maxY = Math.max(8, vh - Math.min(dialogEl.offsetHeight || 48, vh - 16) - 8);
    dialogEl.dataset.userPlaced = '1';
    const nx = Math.max(8, Math.min(maxX, e.clientX - offX));
    const ny = Math.max(8, Math.min(maxY, e.clientY - offY));
    dialogEl.style.left = `${Math.round(nx)}px`;
    dialogEl.style.top = `${Math.round(ny)}px`;
    delete dialogEl.dataset.lastPos;
    const now = performance.now();
    if (now - lastDragSyncAt >= 65) {
      lastDragSyncAt = now;
      onSyncHitbox(true);
    }
  });

  const finishDrag = () => {
    origin = null;
    if (!dragging) return;
    dragging = false;
    handle.classList.remove('is-dragging');
    onSyncHitbox(true);
    requestAnimationFrame(() => onSyncHitbox(true));
  };
  handle.addEventListener('pointerup', finishDrag);
  handle.addEventListener('pointercancel', finishDrag);
  handle.addEventListener('lostpointercapture', finishDrag);

  handle.addEventListener('dblclick', (e) => {
    if (
      (e.target as Element | null)?.closest(
        'button, input, select, textarea, a, label, option'
      )
    ) {
      return;
    }
    if (opts?.onHeaderDblClick) {
      opts.onHeaderDblClick();
      return;
    }
    resetDialogPositionAndSize(dialogEl, onSyncHitbox);
  });
}
