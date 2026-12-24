import { appState } from '../../core/state';

// Các bảng gọn dùng chung tọa độ đã nội suy của vịt. Cửa sổ làm việc lớn vẫn neo tại chỗ.
const sidePanels = new Set(['speech-bubble','left-telemetry-panel','right-action-panel']);
const compact = new Set(['studio-panel','pc-control-modal','long-memory-panel','notification-panel',
  'tarot-modal','ocr-translate-modal','smart-dropzone-modal','tool-forge-modal','p2p-arena-panel']);
const following = new Set<HTMLElement>();
const pinned = (el:HTMLElement) => el.classList.contains('dialog-dragged');
const clamp = (value:number, max:number) => Math.max(10,Math.min(value,max));

export function followDialogs(x:number, y:number, scale:number) {
  if (!following.size) return false;
  const vw = innerWidth, vh = innerHeight;
  const gap = Math.max(58, Math.min(140, 70 * scale));
  const bubble = appState.isBubbleVisible ? document.getElementById('speech-bubble')?.getBoundingClientRect() : null;
  let changed = false;
  for (const el of following) {
    if (pinned(el) || !el.isConnected || el.matches(':hover, :focus-within')) continue;
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) continue;
    const right = x + gap, left = x - gap - w;
    const leftFits = left >= 10, rightFits = right + w <= vw - 10;
    const prev = el.dataset.followSide;
    let side = prev || (bubble && bubble.left > x ? 'left' : 'right');
    // Chỉ đổi bên khi cần. Không nhảy qua lại nếu vịt đi sát ranh giới.
    if (!rightFits && leftFits) side='left';
    if (!leftFits && rightFits) side='right';
    if (leftFits && rightFits && bubble && bubble.width) {
      side = bubble.left > x ? 'left' : 'right';
    }
    el.dataset.followSide = side;
    const bothTight = !leftFits && !rightFits;
    const px = clamp(bothTight ? (vw-w)/2 : side==='left' ? left : right, vw-w-10);
    const py = clamp(y - 90*scale - h*.53,vh-h-10);
    const sig = Math.round(px)+','+Math.round(py);
    if (el.dataset.followPos === sig) continue;
    el.dataset.followPos = sig;
    // Các modal dùng translate(-50%, -50%) cho cả hiệu ứng bật lên.
    el.style.left = Math.round(px+w/2)+'px';
    el.style.top = Math.round(py+h/2)+'px';
    changed=true;
  }
  return changed;
}

let nextDialogZ = 10032;
const managed = new Set<HTMLElement>();
function positionDialog(el: HTMLElement, sync: (force:boolean)=>void, resizeOnly = false) {
  if (!el.isConnected || !el.offsetWidth || !el.offsetHeight || el.id === 'speech-bubble') return;
  const style = getComputedStyle(el);
  if (style.position !== 'fixed' || style.visibility === 'hidden') return;
  // Không dùng kích thước thu nhỏ giữa hoạt ảnh mở cửa sổ để tính vị trí cuối.
  const spring = el.getAnimations().find(a => 'animationName' in a && a.animationName === 'modalSpringIn' && a.playState === 'running');
  if (spring) {
    void spring.finished.then(() => positionDialog(el,sync,resizeOnly), () => {});
    return;
  }
  const box = el.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  if (box.width >= vw - 12 || box.height >= vh - 12) return;
  const maxX = vw - box.width - 8, maxY = vh - box.height - 8;
  const x = Math.max(8, Math.min(maxX, box.left)), y = Math.max(8, Math.min(maxY, box.top));
  let best = { x, y, score: Infinity };
  if (!resizeOnly && !el.dataset.userPlaced) {
    const obstacles = [...managed].filter(o => o !== el && o.isConnected && o.offsetWidth && !o.contains(el) && !el.contains(o))
      .map(o => ({...o.getBoundingClientRect().toJSON(), weight: 5}));
    for (const w of appState.openWindows.slice(0, 16)) {
      if (!w.is_maximized && w.width > 0 && w.height > 0 && w.width*w.height < .94*vw*vh) {
        obstacles.push({left:w.x,top:w.y,right:w.x+w.width,bottom:w.y+w.height,weight:1});
      }
    }
    for (const px of [x,8,maxX,(8+maxX)/2]) for (const py of [y,8,maxY,(8+maxY)/2]) {
      let score = (Math.abs(x-px)+Math.abs(y-py))*12;
      for (const w of obstacles) {
        const overlapW = Math.max(0,Math.min(px+box.width,w.right+6)-Math.max(px,w.left-6));
        const overlapH = Math.max(0,Math.min(py+box.height,w.bottom+6)-Math.max(py,w.top-6));
        score += w.weight * overlapW * overlapH;
      }
      if (score < best.score) best = {x:px,y:py,score};
    }
  }
  if (Math.abs(best.x-box.left) < 1 && Math.abs(best.y-box.top) < 1) return;
  el.classList.remove('ui-pop-in');
  Object.assign(el.style, {left:Math.round(best.x)+'px', top:Math.round(best.y)+'px', transform:'none', right:'auto', bottom:'auto'});
  sync(true);
}

function trackDialog(el:HTMLElement, sync:(force:boolean)=>void) {
  if (sidePanels.has(el.id)) return;
  managed.add(el);
  const floats = compact.has(el.id);
  const resume = () => {
    if (floats && !pinned(el) && following.has(el)) {
      window.dispatchEvent(new Event('duck-resume-follow'));
    }
  };
  if (floats) {
    el.addEventListener('pointerleave',resume);
    el.addEventListener('focusout',()=>requestAnimationFrame(resume));
  }
  let visible = false;
  // Chỉ dàn cửa sổ khi mở. Không di chuyển theo ứng dụng khác lúc người dùng đang thao tác.
  const observer = new ResizeObserver(() => {
    const open = el.offsetWidth > 0 && el.offsetHeight > 0;
    if (floats) {
      if (open) following.add(el); else following.delete(el);
      if (!pinned(el)) {
        delete el.dataset.followPos;
        if (open && !visible) bringDialogToFront(el);
        visible = open;
        if (open) resume();
        return;
      }
    }
    if (open && !visible) {
      bringDialogToFront(el);
      requestAnimationFrame(() => positionDialog(el, sync));
    }
    if (open && visible) requestAnimationFrame(() => positionDialog(el,sync,true));
    visible = open;
  });
  observer.observe(el);
  window.addEventListener('resize', () => {
    if (visible && floats && !pinned(el)) resume();
    else if (visible) positionDialog(el, sync, true);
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

        onSyncHitbox(false);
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
  };

  dialogEl.addEventListener('pointerup', finishResize);
  dialogEl.addEventListener('pointercancel', finishResize);
}

export function resetDialogPositionAndSize(
  dialogEl: HTMLElement | null,
  onSyncHitbox?: (force: boolean) => void
) {
  if (!dialogEl) return;
  dialogEl.classList.remove('dialog-dragged', 'dialog-resized');
  delete dialogEl.dataset.userPlaced;
  delete dialogEl.dataset.followPos;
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
    onSyncHitbox(false);
  });

  const finishDrag = () => {
    origin = null;
    if (!dragging) return;
    dragging = false;
    handle.classList.remove('is-dragging');
    onSyncHitbox(true);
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
