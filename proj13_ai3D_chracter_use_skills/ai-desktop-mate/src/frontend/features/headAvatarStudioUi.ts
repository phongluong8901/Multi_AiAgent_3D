/**
 * headAvatarStudioUi.ts - Circular 3D Head Avatar Studio, Smart Floating Button & App Asset Exporter
 *
 * Features:
 * - Orbit drag rotation + zoom slider + reset camera directly on the live 3D circular preview
 * - Live sync of desktop 3D accessories (hats, crowns, masks, glasses) onto the circular head
 * - Real-time Lip-Sync (text phrase, TTS voice sync, live Mic RMS, manual jaw slider) + 10 expressions
 * - Smart persistent floating circular button (56/74/96px, saved position, hover quick-close button)
 * - 1-click export: Transparent PNG (256px), 8-frame Lip-Sync / Expression Sprite Sheet + JSON,
 *   3s 30fps WebM animated clip, and copyable CSS/React circular button snippet
 */
import { invoke } from '@tauri-apps/api/core';
import {
  CircularHeadAvatarController,
  createCircularHeadAvatar,
  HEAD_ACTIONS,
  HEAD_AI_PRESETS,
  HEAD_BG_STYLES,
  HEAD_CHARACTERS,
  HEAD_EXPRESSIONS,
  HeadActionId,
  HeadAiPresetId,
  HeadCharacterId,
  HeadCircleBgStyle,
  HeadExpressionId,
} from '../../core/headAvatar3d';
import { makeDialogDraggable } from '../dialogs/dragHelper';
import { buildStandaloneDemoHtml } from './headAvatarEmbed';
import '../styles/head-avatar-studio.css';

export interface HeadAvatarStudioDeps {
  syncHitboxToRust: (force?: boolean) => void;
  speakMessage: (msg: string) => void;
  onBeforeOpen?: () => void;
}

interface FloatingHeadCfg {
  left: number | null;
  top: number | null;
  size: 56 | 74 | 96;
  bg: HeadCircleBgStyle;
  syncAcc: boolean;
  character: HeadCharacterId;
  idleLife: boolean;
}

const FLOAT_CFG_KEY = 'mate_head_float_cfg_v1';

function loadFloatingCfg(): FloatingHeadCfg {
  try {
    const raw = localStorage.getItem(FLOAT_CFG_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<FloatingHeadCfg>;
      const size: 56 | 74 | 96 = p.size === 56 || p.size === 96 ? p.size : 74;
      const bg: HeadCircleBgStyle =
        p.bg && p.bg in HEAD_BG_STYLES ? (p.bg as HeadCircleBgStyle) : 'cyber';
      const character: HeadCharacterId =
        p.character === 'microduck' || p.character === 'orion' || p.character === 'jumper'
          ? p.character
          : 'auto';
      return {
        left: typeof p.left === 'number' && Number.isFinite(p.left) ? p.left : null,
        top: typeof p.top === 'number' && Number.isFinite(p.top) ? p.top : null,
        size,
        bg,
        syncAcc: p.syncAcc !== false,
        character,
        idleLife: p.idleLife !== false,
      };
    }
  } catch {
    // ignore
  }
  return { left: null, top: null, size: 74, bg: 'cyber', syncAcc: true, character: 'auto', idleLife: true };
}

function saveFloatingCfg(cfg: FloatingHeadCfg): void {
  try {
    localStorage.setItem(FLOAT_CFG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

const HEAD_STUDIO_HTML = `
  <div id="head-avatar-studio-modal" class="glass-panel has-modal" style="display: none;">
    <div class="panel-header has-header">
      <div class="panel-title">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5"></circle>
          <circle cx="11" cy="10" r="2.2"></circle>
          <path d="M7.5 15.2h9"></path>
        </svg>
        <span>Đầu Nhân Vật Tròn 3D · Lip-Sync, Hành Động &amp; AI Widget</span>
      </div>
      <div class="has-head-actions">
        <button id="btn-has-pin-float" class="btn-tiny" type="button" title="Ghim button tròn đầu sống lên màn hình (nhớ vị trí &amp; cỡ nút)">Ghim Nút Tròn</button>
        <button id="btn-has-close" class="icon-btn-tiny" type="button" title="Đóng (Esc)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
    </div>

    <div class="has-body">
      <div class="has-stage-card">
        <div class="has-preview-col">
          <div id="has-main-circle" class="has-circle-frame has-circle-lg" title="Click: gõ kính/phản ứng · Xoa đỉnh đầu: ửng má cười · Kéo: xoay 3D">
            <canvas id="has-main-canvas" width="256" height="256"></canvas>
          </div>
          <div class="has-orbit-bar">
            <span class="has-orbit-hint">Kéo xoay · Click chọc</span>
            <input id="range-has-zoom" type="range" min="75" max="145" step="5" value="100" title="Phóng to / thu nhỏ khung đầu 3D" />
            <button id="btn-has-reset-orbit" class="btn-mini-action" type="button" title="Đặt lại góc quay &amp; zoom mặc định">Reset</button>
          </div>
          <div class="has-size-samples">
            <span class="has-sample-label">Xem trước cỡ Button App:</span>
            <div class="has-sample-row">
              <div class="has-mini-btn-demo size-44" title="38px Compact Button"><img id="has-mirror-44" alt="" /></div>
              <div class="has-mini-btn-demo size-56" title="48px FAB Button"><img id="has-mirror-56" alt="" /></div>
              <div class="has-mini-btn-demo size-72" title="60px Voice Avatar Button"><img id="has-mirror-72" alt="" /></div>
            </div>
          </div>
        </div>

        <div class="has-stage-side">
          <div class="has-sec-lbl">Đầu Nhân Vật &amp; Nền Button Tròn</div>
          <div id="has-char-pills" class="has-bg-pills" style="margin-bottom: 5px;"></div>
          <div id="has-bg-pills" class="has-bg-pills"></div>

          <div class="has-float-opts-row">
            <button id="btn-has-sync-acc" class="btn-mini-action active" type="button" title="Đồng bộ mũ, kính, vương miện, mặt nạ đang mặc lên đầu tròn">Mũ/Phụ kiện: BẬT</button>
            <button id="btn-has-idle-life" class="btn-mini-action active" type="button" title="Tự động chớp mắt đôi, đảo mắt, nghiêng đầu tò mò khi đứng yên">Sống động: BẬT</button>
            <div class="has-float-size-seg" role="group" aria-label="Cỡ nút tròn nổi">
              <span class="has-sample-label">Cỡ ghim:</span>
              <button type="button" class="btn-mini-action" data-has-float-size="56">56px</button>
              <button type="button" class="btn-mini-action active" data-has-float-size="74">74px</button>
              <button type="button" class="btn-mini-action" data-has-float-size="96">96px</button>
            </div>
          </div>

          <div class="has-sec-lbl" style="margin-top: 8px;">Thử Lip-Sync Theo Lời Nói (Khớp Âm Thực)</div>
          <div class="has-lip-row">
            <input id="input-has-phrase" class="studio-input" type="text" value="Xin chào! Tớ là MicroDuck, rất vui được trò chuyện cùng bạn!" placeholder="Nhập câu để thử nhép mỏ..." />
            <button id="btn-has-speak" class="studio-btn-primary" type="button">Nhép Mỏ</button>
          </div>
          <div class="has-lip-tools">
            <button id="btn-has-speak-tts" class="action-btn" type="button" title="Vừa nhép mỏ vừa phát giọng thật">Nhép + Giọng Nói</button>
            <button id="btn-has-mic" class="action-btn" type="button" title="Bật Micro để đầu nhép môi theo giọng bạn nói trực tiếp">Mic Lip-Sync: TẮT</button>
          </div>

          <div class="has-slider-wrap">
            <div class="has-slider-head">
              <span>Độ mở mỏ thủ công (kéo để kiểm tra khung hình)</span>
              <span id="val-has-mouth">Tự động</span>
            </div>
            <input id="range-has-mouth" type="range" min="-1" max="100" step="1" value="-1" />
          </div>
        </div>
      </div>

      <div class="has-section">
        <div class="has-sec-lbl">Hoạt Ảnh Đầu Một Nhịp (10 Hành Động Có Cao Trào)</div>
        <div id="has-action-grid" class="has-action-grid"></div>
      </div>

      <div class="has-section">
        <div class="has-sec-lbl">Trạng Thái Chuẩn Nút Trợ Lý AI (6 Preset)</div>
        <div id="has-ai-grid" class="has-ai-grid"></div>
      </div>

      <div class="has-section">
        <div class="has-sec-lbl">Biểu Cảm Mặt Liên Tục (10 Chế Độ)</div>
        <div id="has-expr-grid" class="has-expr-grid"></div>
      </div>

      <div class="has-section">
        <div class="has-sec-lbl">Xuất Tài Nguyên Cho App Ngoài (Button Tròn)</div>
        <div class="has-export-grid">
          <button id="btn-has-exp-png" class="action-btn" type="button">Tải PNG Tròn</button>
          <button id="btn-has-exp-lipsync" class="studio-btn-primary" type="button">Sprite Lip-Sync (8 khung)</button>
          <button id="btn-has-exp-expr" class="action-btn" type="button">Sprite 8 Biểu Cảm</button>
          <button id="btn-has-exp-webm" class="action-btn" type="button" title="Ghi clip WebM 3 giây (30fps) dùng thẳng cho app/sticker">Xuất Video WebM (3s)</button>
          <button id="btn-has-exp-widget" class="studio-btn-primary" type="button" title="Xuất file .html Web Component độc lập (<microduck-avatar>) có sẵn API nhúng app khác">Xuất Web Component (.html)</button>
          <button id="btn-has-copy-code" class="action-btn" type="button" title="Copy sẵn snippet CSS + HTML dùng Sprite Lip-Sync 8 khung cho button tròn">Copy Code CSS/HTML</button>
        </div>
        <div id="has-status-line" class="has-status-line">
          Kéo trên hình tròn để xoay góc 3D theo ý muốn rồi xuất PNG, Sprite 8 khung, Video WebM hoặc copy code gắn thẳng vào app ngoài.
        </div>
      </div>
    </div>
  </div>

  <!-- NÚT TRÒN ĐẦU VỊT NỔI TRỰC TIẾP TRÊN MÀN HÌNH (NHỚ VỊ TRÍ & CỠ NÚT) -->
  <div id="floating-head-avatar-wrap" class="has-floating-wrap" style="display: none;">
    <button id="floating-head-avatar-btn" class="has-floating-btn" type="button" title="Đầu Vịt Tròn Live (Kéo di chuyển · Click: đổi biểu cảm · Double-click: mở Studio)">
      <canvas id="floating-head-avatar-canvas" width="192" height="192"></canvas>
    </button>
    <button id="btn-float-head-close" class="has-floating-close" type="button" title="Ẩn nút đầu vịt nổi">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
    </button>
  </div>
`;

let initialized = false;
let isOpen = false;
let isFloatingPinned = false;
let floatCfg: FloatingHeadCfg = loadFloatingCfg();
let depsRef: HeadAvatarStudioDeps | null = null;
let studioCtrl: CircularHeadAvatarController | null = null;
let floatCtrl: CircularHeadAvatarController | null = null;
let mirrorTimer: number | null = null;

function $(id: string): HTMLElement | null {
  return document.getElementById(id);
}

function setStatus(msg: string): void {
  const el = $('has-status-line');
  if (el) el.textContent = msg;
}

function triggerDownload(filename: string, href: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function downloadJson(filename: string, jsonText: string): void {
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownload(filename, url);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function applyBgStyle(style: HeadCircleBgStyle): void {
  floatCfg.bg = style;
  saveFloatingCfg(floatCfg);
  const bg = HEAD_BG_STYLES[style];
  const mainCircle = $('has-main-circle');
  if (mainCircle) mainCircle.style.background = bg.css;

  const floatBtn = $('floating-head-avatar-btn');
  if (floatBtn) {
    floatBtn.style.background = bg.stops ? bg.css : 'rgba(15, 23, 42, 0.72)';
  }

  document.querySelectorAll<HTMLElement>('.has-mini-btn-demo').forEach((el) => {
    el.style.background = bg.css;
  });
  document.querySelectorAll<HTMLButtonElement>('#has-bg-pills [data-has-bg]').forEach((b) => {
    b.classList.toggle('active', b.dataset.hasBg === style);
  });
}

function applyFloatingSizeAndPos(): void {
  const wrap = $('floating-head-avatar-wrap');
  const btn = $('floating-head-avatar-btn');
  if (btn) {
    btn.style.width = `${floatCfg.size}px`;
    btn.style.height = `${floatCfg.size}px`;
  }
  if (wrap && floatCfg.left !== null && floatCfg.top !== null) {
    const vw = window.innerWidth || 1920;
    const vh = window.innerHeight || 1080;
    const nx = Math.max(8, Math.min(vw - floatCfg.size - 10, floatCfg.left));
    const ny = Math.max(8, Math.min(vh - floatCfg.size - 10, floatCfg.top));
    wrap.style.left = `${nx}px`;
    wrap.style.top = `${ny}px`;
    wrap.style.right = 'auto';
    wrap.style.bottom = 'auto';
  }
  document.querySelectorAll<HTMLButtonElement>('[data-has-float-size]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.hasFloatSize) === floatCfg.size);
  });
}

function syncExprButtons(activeId: HeadExpressionId): void {
  document.querySelectorAll<HTMLButtonElement>('#has-expr-grid [data-has-expr]').forEach((b) => {
    b.classList.toggle('active', b.dataset.hasExpr === activeId);
  });
}

function syncAiPresetButtons(activeId: HeadAiPresetId | null): void {
  document.querySelectorAll<HTMLButtonElement>('#has-ai-grid [data-has-ai]').forEach((b) => {
    b.classList.toggle('active', activeId !== null && b.dataset.hasAi === activeId);
  });
}

function syncCharacterButtons(activeId: HeadCharacterId): void {
  document.querySelectorAll<HTMLButtonElement>('#has-char-pills [data-has-char]').forEach((b) => {
    b.classList.toggle('active', b.dataset.hasChar === activeId);
  });
}

function syncAccessoryToggleUi(): void {
  const btn = $('btn-has-sync-acc');
  if (btn) {
    btn.textContent = floatCfg.syncAcc ? 'Mũ/Phụ kiện: BẬT' : 'Mũ/Phụ kiện: TẮT';
    btn.classList.toggle('active', floatCfg.syncAcc);
  }
  const idleBtn = $('btn-has-idle-life');
  if (idleBtn) {
    idleBtn.textContent = floatCfg.idleLife ? 'Sống động: BẬT' : 'Sống động: TẮT';
    idleBtn.classList.toggle('active', floatCfg.idleLife);
  }
  studioCtrl?.setSyncAccessory(floatCfg.syncAcc);
  floatCtrl?.setSyncAccessory(floatCfg.syncAcc);
  studioCtrl?.setIdleMicroLife(floatCfg.idleLife);
  floatCtrl?.setIdleMicroLife(floatCfg.idleLife);
}

function startMiniMirrorLoop(): void {
  if (mirrorTimer !== null) return;
  const m44 = $('has-mirror-44') as HTMLImageElement | null;
  const m56 = $('has-mirror-56') as HTMLImageElement | null;
  const m72 = $('has-mirror-72') as HTMLImageElement | null;
  const srcCanvas = $('has-main-canvas') as HTMLCanvasElement | null;
  mirrorTimer = window.setInterval(() => {
    if (!isOpen || !srcCanvas) return;
    try {
      const url = srcCanvas.toDataURL('image/png');
      if (m44) m44.src = url;
      if (m56) m56.src = url;
      if (m72) m72.src = url;
    } catch {
      // ignore
    }
  }, 180);
}

function stopMiniMirrorLoop(): void {
  if (mirrorTimer !== null) {
    window.clearInterval(mirrorTimer);
    mirrorTimer = null;
  }
}

export function isHeadAvatarStudioOpen(): boolean {
  return isOpen;
}

export function isFloatingHeadButtonVisible(): boolean {
  return isFloatingPinned;
}

export function toggleFloatingHeadButton(force?: boolean): void {
  const wrap = $('floating-head-avatar-wrap');
  const canvas = $('floating-head-avatar-canvas') as HTMLCanvasElement | null;
  if (!wrap || !canvas) return;

  const next = force !== undefined ? force : !isFloatingPinned;
  isFloatingPinned = next;
  wrap.style.display = next ? 'block' : 'none';

  const pinBtn = $('btn-has-pin-float');
  if (pinBtn) {
    pinBtn.textContent = next ? 'Bỏ Ghim Nút Tròn' : 'Ghim Nút Tròn';
    pinBtn.classList.toggle('active', next);
  }

  if (next) {
    if (!floatCtrl) {
      floatCtrl = createCircularHeadAvatar(canvas, {
        resolution: 192,
        initialExpression: studioCtrl?.getExpression() || 'auto',
        initialCharacter: floatCfg.character,
        followCursor: true,
      });
    } else {
      floatCtrl.setPaused(false);
    }
    floatCtrl.setCharacter(floatCfg.character);
    floatCtrl.setSyncAccessory(floatCfg.syncAcc);
    floatCtrl.setIdleMicroLife(floatCfg.idleLife);
    applyFloatingSizeAndPos();
    applyBgStyle(floatCfg.bg);
  } else if (floatCtrl) {
    floatCtrl.setPaused(true);
  }
  window.setTimeout(() => depsRef?.syncHitboxToRust(true), 30);
}

export function toggleHeadAvatarStudio(force?: boolean): void {
  const modal = $('head-avatar-studio-modal');
  const canvas = $('has-main-canvas') as HTMLCanvasElement | null;
  if (!modal || !canvas) return;

  const next = force !== undefined ? force : !isOpen;
  if (next) {
    depsRef?.onBeforeOpen?.();
    window.dispatchEvent(new CustomEvent('duck-close-other-modals', { detail: { except: 'head_avatar' } }));
  }

  isOpen = next;
  modal.style.display = isOpen ? 'flex' : 'none';
  $('dock-btn-head-avatar')?.classList.toggle('active', isOpen);

  if (isOpen) {
    if (!studioCtrl) {
      studioCtrl = createCircularHeadAvatar(canvas, {
        resolution: 256,
        initialExpression: 'auto',
        initialCharacter: floatCfg.character,
        followCursor: true,
      });
    } else {
      studioCtrl.setPaused(false);
    }
    studioCtrl.setCharacter(floatCfg.character);
    syncAccessoryToggleUi();
    syncCharacterButtons(floatCfg.character);
    applyFloatingSizeAndPos();
    applyBgStyle(floatCfg.bg);
    syncExprButtons(studioCtrl.getExpression());
    syncAiPresetButtons(studioCtrl.getAiPreset());
    startMiniMirrorLoop();
  } else {
    studioCtrl?.setPaused(true);
    stopMiniMirrorLoop();
  }
  window.setTimeout(() => depsRef?.syncHitboxToRust(true), 30);
}

export function initHeadAvatarStudioUi(deps: HeadAvatarStudioDeps): void {
  depsRef = deps;
  if (initialized) return;
  initialized = true;

  if (!$('head-avatar-studio-modal')) {
    const host = $('head-avatar-studio-host') || $('app-ui');
    if (host) {
      host.insertAdjacentHTML('beforeend', HEAD_STUDIO_HTML);
    }
  }

  const modal = $('head-avatar-studio-modal');
  if (!modal) return;

  makeDialogDraggable(modal, '.has-header', deps.syncHitboxToRust, {
    minWidth: 460,
    minHeight: 430,
  });

  // Render character head pills
  const charPillsWrap = $('has-char-pills');
  if (charPillsWrap) {
    charPillsWrap.innerHTML = '';
    HEAD_CHARACTERS.forEach((ch) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn-mini-action${ch.id === floatCfg.character ? ' active' : ''}`;
      btn.dataset.hasChar = ch.id;
      btn.textContent = ch.label;
      btn.addEventListener('click', () => {
        floatCfg.character = ch.id;
        saveFloatingCfg(floatCfg);
        studioCtrl?.setCharacter(ch.id);
        floatCtrl?.setCharacter(ch.id);
        syncCharacterButtons(ch.id);
        setStatus(`Đã chuyển đầu 3D sang chế độ: ${ch.label}`);
      });
      charPillsWrap.appendChild(btn);
    });
  }

  // Render background pills
  const bgPillsWrap = $('has-bg-pills');
  if (bgPillsWrap) {
    bgPillsWrap.innerHTML = '';
    (Object.keys(HEAD_BG_STYLES) as HeadCircleBgStyle[]).forEach((key) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn-mini-action${key === floatCfg.bg ? ' active' : ''}`;
      btn.dataset.hasBg = key;
      btn.textContent = HEAD_BG_STYLES[key].label;
      btn.addEventListener('click', () => applyBgStyle(key));
      bgPillsWrap.appendChild(btn);
    });
  }

  // Render 10 One-Shot Head Actions
  const actionGrid = $('has-action-grid');
  if (actionGrid) {
    actionGrid.innerHTML = '';
    HEAD_ACTIONS.forEach((act) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'action-btn has-action-btn';
      btn.dataset.hasAction = act.id;
      btn.title = act.desc;
      btn.textContent = act.label;
      btn.addEventListener('click', () => {
        studioCtrl?.playAction(act.id);
        floatCtrl?.playAction(act.id);
        btn.classList.add('is-firing');
        window.setTimeout(() => btn.classList.remove('is-firing'), 420);
        setStatus(`Đang diễn hành động: ${act.label} — ${act.desc}`);
      });
      actionGrid.appendChild(btn);
    });
  }

  // Render 6 AI Widget State Presets
  const aiGrid = $('has-ai-grid');
  if (aiGrid) {
    aiGrid.innerHTML = '';
    HEAD_AI_PRESETS.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `action-btn has-ai-btn ai-tone-${preset.id}`;
      btn.dataset.hasAi = preset.id;
      btn.title = preset.desc;
      btn.textContent = preset.label;
      btn.addEventListener('click', () => {
        studioCtrl?.setAiPreset(preset.id);
        floatCtrl?.setAiPreset(preset.id);
        syncAiPresetButtons(preset.id);
        if (studioCtrl) syncExprButtons(studioCtrl.getExpression());
        setStatus(`Trạng thái AI: ${preset.label} — ${preset.desc}`);
      });
      aiGrid.appendChild(btn);
    });
  }

  // Render 10 expression buttons
  const exprGrid = $('has-expr-grid');
  if (exprGrid) {
    exprGrid.innerHTML = '';
    HEAD_EXPRESSIONS.forEach((expr) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `action-btn has-expr-btn${expr.id === 'auto' ? ' active' : ''}`;
      btn.dataset.hasExpr = expr.id;
      btn.title = expr.desc;
      btn.textContent = expr.label;
      btn.addEventListener('click', () => {
        studioCtrl?.setExpression(expr.id);
        floatCtrl?.setExpression(expr.id);
        syncExprButtons(expr.id);
        syncAiPresetButtons(null);
        setStatus(`Biểu cảm: ${expr.label} — ${expr.desc}`);
      });
      exprGrid.appendChild(btn);
    });
  }

  // Orbit Drag + Tap Reaction + Head Petting directly on #has-main-circle
  const mainCircle = $('has-main-circle');
  if (mainCircle) {
    let orbitDrag = false;
    let movedDist = 0;
    let lastX = 0;
    let lastY = 0;
    let tapIdx = 0;
    let petLastX = 0;
    let petLastDir = 0;
    let petStrokes = 0;
    let petLastAt = 0;
    const tapCycle: HeadActionId[] = ['tap_glass', 'curious_peek', 'laugh', 'nod_yes'];

    mainCircle.addEventListener('pointerdown', (ev) => {
      orbitDrag = true;
      movedDist = 0;
      lastX = ev.clientX;
      lastY = ev.clientY;
      mainCircle.classList.add('is-orbiting');
      mainCircle.setPointerCapture(ev.pointerId);
    });
    mainCircle.addEventListener('pointermove', (ev) => {
      if (orbitDrag && studioCtrl) {
        const dx = ev.clientX - lastX;
        const dy = ev.clientY - lastY;
        movedDist += Math.hypot(dx, dy);
        lastX = ev.clientX;
        lastY = ev.clientY;
        studioCtrl.adjustUserOrbit(dx * 0.012, dy * 0.01);
        floatCtrl?.adjustUserOrbit(dx * 0.012, dy * 0.01);
        return;
      }
      // Petting gesture when hovering & rubbing across the upper half of the head
      const rect = mainCircle.getBoundingClientRect();
      if (ev.clientY - rect.top < rect.height * 0.48) {
        const dx = ev.clientX - petLastX;
        if (Math.abs(dx) > 9) {
          const dir = dx > 0 ? 1 : -1;
          const now = performance.now();
          if (dir !== petLastDir) {
            petStrokes = now - petLastAt < 850 ? petStrokes + 1 : 1;
            petLastDir = dir;
            petLastAt = now;
            if (petStrokes >= 3) {
              petStrokes = 0;
              studioCtrl?.playAction('blush_love');
              floatCtrl?.playAction('blush_love');
              setStatus('Bạn vừa xoa đầu nhân vật — ửng má hồng và tỏ ra rất thích!');
            }
          }
          petLastX = ev.clientX;
        }
      }
    });
    const endOrbit = (ev: PointerEvent) => {
      if (!orbitDrag) return;
      orbitDrag = false;
      mainCircle.classList.remove('is-orbiting');
      try {
        mainCircle.releasePointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
      // Short click without drag triggers a playful one-shot reaction!
      if (movedDist < 5 && studioCtrl) {
        const nextAct = tapCycle[tapIdx++ % tapCycle.length];
        studioCtrl.playAction(nextAct);
        floatCtrl?.playAction(nextAct);
        const meta = HEAD_ACTIONS.find((a) => a.id === nextAct);
        if (meta) setStatus(`Phản ứng chạm: ${meta.label} — ${meta.desc}`);
      }
    };
    mainCircle.addEventListener('pointerup', endOrbit);
    mainCircle.addEventListener('pointercancel', endOrbit);
  }

  // Zoom & Reset Orbit
  const zoomSlider = $('range-has-zoom') as HTMLInputElement | null;
  zoomSlider?.addEventListener('input', () => {
    const z = parseInt(zoomSlider.value, 10) / 100;
    studioCtrl?.setZoom(z);
    floatCtrl?.setZoom(z);
  });
  $('btn-has-reset-orbit')?.addEventListener('click', () => {
    studioCtrl?.resetUserOrbit();
    floatCtrl?.resetUserOrbit();
    if (zoomSlider) zoomSlider.value = '100';
    setStatus('Đã đặt lại góc quay 3D và mức zoom mặc định.');
  });

  // Accessory sync & Idle Micro-Life toggles & floating button size buttons
  $('btn-has-sync-acc')?.addEventListener('click', () => {
    floatCfg.syncAcc = !floatCfg.syncAcc;
    saveFloatingCfg(floatCfg);
    syncAccessoryToggleUi();
    setStatus(floatCfg.syncAcc ? 'Đã bật đồng bộ mũ & phụ kiện 3D lên đầu tròn.' : 'Đã tắt phụ kiện trên đầu tròn (đầu nguyên bản).');
  });

  $('btn-has-idle-life')?.addEventListener('click', () => {
    floatCfg.idleLife = !floatCfg.idleLife;
    saveFloatingCfg(floatCfg);
    syncAccessoryToggleUi();
    setStatus(
      floatCfg.idleLife
        ? 'Đã bật Sống động tự nhiên: đầu sẽ thỉnh thoảng đảo mắt, chớp đôi, nghiêng đầu tò mò hoặc ngáp.'
        : 'Đã tắt chế độ tự diễn khi đứng yên.'
    );
  });

  document.querySelectorAll<HTMLButtonElement>('[data-has-float-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sz = Number(btn.dataset.hasFloatSize);
      if (sz === 56 || sz === 74 || sz === 96) {
        floatCfg.size = sz;
        saveFloatingCfg(floatCfg);
        applyFloatingSizeAndPos();
        depsRef?.syncHitboxToRust(true);
      }
    });
  });

  $('btn-has-close')?.addEventListener('click', () => toggleHeadAvatarStudio(false));
  $('btn-has-pin-float')?.addEventListener('click', () => toggleFloatingHeadButton());
  $('btn-float-head-close')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    toggleFloatingHeadButton(false);
  });

  const phraseInput = $('input-has-phrase') as HTMLInputElement | null;
  $('btn-has-speak')?.addEventListener('click', () => {
    const phrase = phraseInput?.value.trim() || 'Xin chào bạn nhé!';
    studioCtrl?.setManualMouth(null);
    const slider = $('range-has-mouth') as HTMLInputElement | null;
    if (slider) slider.value = '-1';
    const valLbl = $('val-has-mouth');
    if (valLbl) valLbl.textContent = 'Tự động';
    studioCtrl?.playLipSyncPhrase(phrase);
    floatCtrl?.playLipSyncPhrase(phrase);
    setStatus(`Đang chạy Lip-Sync câu: "${phrase.slice(0, 48)}"`);
  });

  $('btn-has-speak-tts')?.addEventListener('click', () => {
    const phrase = phraseInput?.value.trim() || 'Xin chào bạn nhé!';
    studioCtrl?.playLipSyncPhrase(phrase);
    floatCtrl?.playLipSyncPhrase(phrase);
    depsRef?.speakMessage(phrase);
    setStatus(`Đang phát giọng Vịt + Lip-Sync: "${phrase.slice(0, 48)}"`);
  });

  $('btn-has-mic')?.addEventListener('click', async () => {
    if (!studioCtrl) return;
    const btn = $('btn-has-mic');
    const res = await studioCtrl.toggleMicLipSync();
    if (btn) {
      btn.textContent = res.active ? 'Mic Lip-Sync: BẬT' : 'Mic Lip-Sync: TẮT';
      btn.classList.toggle('active', res.active);
    }
    if (res.error) {
      setStatus(res.error);
    } else {
      setStatus(
        res.active
          ? 'Đang lắng nghe Micro — hãy nói để xem đầu vịt nhép môi theo giọng bạn.'
          : 'Đã tắt Mic Lip-Sync.'
      );
    }
  });

  const mouthSlider = $('range-has-mouth') as HTMLInputElement | null;
  const mouthVal = $('val-has-mouth');
  mouthSlider?.addEventListener('input', () => {
    const raw = parseInt(mouthSlider.value, 10);
    if (raw < 0) {
      studioCtrl?.setManualMouth(null);
      floatCtrl?.setManualMouth(null);
      if (mouthVal) mouthVal.textContent = 'Tự động';
    } else {
      const ratio = raw / 100;
      studioCtrl?.setManualMouth(ratio);
      floatCtrl?.setManualMouth(ratio);
      if (mouthVal) mouthVal.textContent = `${raw}%`;
    }
  });

  // Exporters for external circular app buttons
  $('btn-has-exp-png')?.addEventListener('click', () => {
    if (!studioCtrl) return;
    const expr = studioCtrl.getExpression();
    const url = studioCtrl.captureCircularPng(256, floatCfg.bg);
    triggerDownload(`microduck-head-${expr}-${floatCfg.bg}-256.png`, url);
    setStatus(`Đã tải PNG tròn 256x256 (${expr}, nền ${HEAD_BG_STYLES[floatCfg.bg].label}).`);
  });

  $('btn-has-exp-lipsync')?.addEventListener('click', () => {
    if (!studioCtrl) return;
    const res = studioCtrl.exportSpriteSheet('lipsync', 256, floatCfg.bg);
    triggerDownload(`microduck-head-lipsync-8frames-${floatCfg.bg}.png`, res.dataUrl);
    downloadJson(`microduck-head-lipsync-8frames-${floatCfg.bg}.json`, res.metaJson);
    setStatus('Đã xuất Sprite Sheet Lip-Sync 8 khung (2048x256 PNG) + metadata JSON.');
  });

  $('btn-has-exp-expr')?.addEventListener('click', () => {
    if (!studioCtrl) return;
    const res = studioCtrl.exportSpriteSheet('expressions', 256, floatCfg.bg);
    triggerDownload(`microduck-head-expressions-8frames-${floatCfg.bg}.png`, res.dataUrl);
    downloadJson(`microduck-head-expressions-8frames-${floatCfg.bg}.json`, res.metaJson);
    setStatus('Đã xuất Sprite Sheet 8 Biểu Cảm (2048x256 PNG) + metadata JSON.');
  });

  $('btn-has-exp-webm')?.addEventListener('click', async () => {
    if (!studioCtrl) return;
    const btn = $('btn-has-exp-webm') as HTMLButtonElement | null;
    if (btn) btn.disabled = true;
    setStatus('Đang ghi video WebM 3 giây (30fps)...');
    const prevExpr = studioCtrl.getExpression();
    if (prevExpr === 'auto' || prevExpr === 'neutral') {
      studioCtrl.playLipSyncPhrase(phraseInput?.value.trim() || 'Xin chào! Tớ là MicroDuck, rất vui được gặp bạn!');
    }
    try {
      const { blobUrl } = await studioCtrl.recordWebmClip(3000, 256, floatCfg.bg);
      triggerDownload(`microduck-head-${prevExpr}-${floatCfg.bg}-3s.webm`, blobUrl);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
      setStatus('Đã xuất xong clip Video WebM tròn (3 giây, 30fps, 256x256).');
    } catch (err) {
      setStatus(`[LỖI WEBM] ${String(err)}`);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('btn-has-exp-widget')?.addEventListener('click', () => {
    if (!studioCtrl) return;
    setStatus('Đang dựng gói Web Component <microduck-avatar> độc lập...');
    const lip = studioCtrl.exportSpriteSheet('lipsync', 192, floatCfg.bg);
    const expr = studioCtrl.exportSpriteSheet('expressions', 192, floatCfg.bg);
    const html = buildStandaloneDemoHtml({
      lipSyncDataUrl: lip.dataUrl,
      exprDataUrl: expr.dataUrl,
      size: floatCfg.size,
      greeting: phraseInput?.value.trim() || 'Quạc! MicroDuck sẵn sàng trợ giúp bạn!',
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(`microduck-avatar-widget-${floatCfg.bg}.html`, url);
    window.setTimeout(() => URL.revokeObjectURL(url), 2500);
    setStatus('Đã xuất file microduck-avatar-widget.html — mở trực tiếp bằng Chrome hoặc dán thẻ <microduck-avatar> vào app khác!');
  });

  $('btn-has-copy-code')?.addEventListener('click', () => {
    const snippet = `<!-- Circular MicroDuck Lip-Sync Button (8-frame 2048x256 sprite) -->
<button class="duck-head-btn is-talking" aria-label="MicroDuck Assistant"></button>
<style>
.duck-head-btn {
  width: 64px; height: 64px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.28);
  background: url('./microduck-head-lipsync-8frames-${floatCfg.bg}.png') 0 0 / 512px 64px no-repeat;
  cursor: pointer; transition: transform 0.16s ease;
}
.duck-head-btn:hover { transform: scale(1.06); }
.duck-head-btn.is-talking { animation: duckLipSync 0.8s steps(8) infinite; }
@keyframes duckLipSync { from { background-position: 0 0; } to { background-position: -512px 0; } }
</style>`;
    void invoke('set_clipboard_text', { text: snippet })
      .catch(() => navigator.clipboard?.writeText(snippet))
      .catch(() => { });
    setStatus('Đã copy sẵn code HTML + CSS animation steps(8) cho button tròn vào Clipboard!');
  });

  // Floating circular button interactions: drag to reposition (saved!), click to cycle expression, dblclick to open Studio
  const floatWrap = $('floating-head-avatar-wrap');
  const floatBtn = $('floating-head-avatar-btn');
  if (floatWrap && floatBtn) {
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    floatBtn.addEventListener('pointerdown', (ev) => {
      dragging = true;
      moved = false;
      startX = ev.clientX;
      startY = ev.clientY;
      const r = floatWrap.getBoundingClientRect();
      origLeft = r.left;
      origTop = r.top;
      floatBtn.setPointerCapture(ev.pointerId);
    });

    floatBtn.addEventListener('pointermove', (ev) => {
      if (!dragging) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (Math.hypot(dx, dy) > 5) moved = true;
      if (!moved) return;
      const vw = window.innerWidth || 1920;
      const vh = window.innerHeight || 1080;
      const nx = Math.max(8, Math.min(vw - floatCfg.size - 10, origLeft + dx));
      const ny = Math.max(8, Math.min(vh - floatCfg.size - 10, origTop + dy));
      floatWrap.style.left = `${nx}px`;
      floatWrap.style.top = `${ny}px`;
      floatWrap.style.right = 'auto';
      floatWrap.style.bottom = 'auto';
      floatCfg.left = Math.round(nx);
      floatCfg.top = Math.round(ny);
    });

    floatBtn.addEventListener('pointerup', (ev) => {
      if (!dragging) return;
      dragging = false;
      try {
        floatBtn.releasePointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
      if (moved) {
        saveFloatingCfg(floatCfg);
        depsRef?.syncHitboxToRust(true);
      }
    });

    floatBtn.addEventListener('click', () => {
      if (moved) return;
      const cycle: HeadExpressionId[] = ['auto', 'happy', 'talk', 'wink', 'surprised', 'thinking', 'music'];
      const actMap: Partial<Record<HeadExpressionId, HeadActionId>> = {
        happy: 'nod_yes',
        wink: 'blush_love',
        surprised: 'curious_peek',
        thinking: 'ai_scan',
        auto: 'tap_glass',
      };
      const cur = floatCtrl?.getExpression() || 'auto';
      const next = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
      floatCtrl?.setExpression(next);
      studioCtrl?.setExpression(next);
      const pairedAct = actMap[next];
      if (pairedAct) {
        floatCtrl?.playAction(pairedAct);
        studioCtrl?.playAction(pairedAct);
      }
      syncExprButtons(next);
      syncAiPresetButtons(null);
      if (next === 'talk') {
        floatCtrl?.playLipSyncPhrase('Quạc quạc! Xin chào bạn nhé!');
      }
    });

    floatBtn.addEventListener('dblclick', () => {
      toggleHeadAvatarStudio(true);
    });
  }

  window.addEventListener('duck-speech-lipsync', (ev) => {
    const text = (ev as CustomEvent<{ text?: string }>)?.detail?.text || '';
    if (!text) return;
    if (isFloatingPinned && floatCtrl) {
      floatCtrl.playLipSyncPhrase(text);
    }
    if (isOpen && studioCtrl) {
      studioCtrl.playLipSyncPhrase(text);
    }
  });

  window.addEventListener('duck-close-other-modals', (ev) => {
    const except = (ev as CustomEvent<{ except?: string }>)?.detail?.except;
    if (except === 'head_avatar') return;
    if (isOpen) toggleHeadAvatarStudio(false);
  });

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && isOpen) {
        e.stopImmediatePropagation();
        toggleHeadAvatarStudio(false);
      }
    },
    true
  );
}
