import {
  AnimBinding,
  AnimFxId,
  AnimSoundId,
  AnimTriggerPhase,
  AnimTriggerType,
  CLIP_CATALOG,
  CharacterAnimProfile,
  ClipGroup,
  ClipOwnerKind,
  EVENT_TRIGGER_CATALOG,
  EXPRESSION_CATALOG,
  FX_CATALOG,
  SOUND_CATALOG,
  STATE_TRIGGER_CATALOG,
  TOOL_TRIGGER_CATALOG,
  exportBindingsJson,
  getBindings,
  getCharacterProfileMeta,
  getClipById,
  getClipCompatibilityForCharacter,
  getClipOwnerKind,
  getCurrentCharacterAnimProfile,
  importBindingsJson,
  isAnimBinderEnabled,
  onAnimationFired,
  onBindingsChanged,
  previewClip,
  removeBinding,
  resetBindingsToDefault,
  runBinding,
  setAnimBinderEnabled,
  stopAllClips,
  toggleBinding,
  upsertBinding,
} from '../../core/animationBinder';
import type { FaceExpression } from '../../core/types';
import { appState } from '../../core/state';
import { getCachedCustomSkills, refreshCustomSkills } from '../../backend/toolForgeBridge';
import { syncHitboxToRust } from '../ui';
import { makeDialogDraggable } from '../dialogs/dragHelper';
import { rightActionControlsInnerHtml } from './rightActionPanel';
import {
  cancelActiveSpriteCapture,
  captureLiveSpriteSheetForClip,
  clearAllSpritePreviews,
  getSpriteCacheStats,
  getSpritePreview,
  hydrateSpritePreviews,
} from '../features/animSpritePreview';

const ICON_CLOSE = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
const ICON_PLAY = `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>`;
const ICON_STOP = `<svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="5" y="5" width="14" height="14" rx="2"></rect></svg>`;
const ICON_CAM = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>`;
const ICON_EDIT = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>`;
const ICON_TRASH = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14H6L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>`;
const ICON_LINK = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"></path><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"></path></svg>`;
const ICON_SHUFFLE = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line></svg>`;
// Isometric CAD SVG silhouettes matching real MuJoCo ONNX MicroDuck / Orion / Jumper (0 KB GIF overhead, 0% idle CPU)
const DUCK_GLYPH = `<svg class="anim-duck-glyph" width="60" height="60" viewBox="0 0 44 44" fill="none" aria-hidden="true">
  <!-- Neck & hips (dark slate) -->
  <rect x="18" y="19" width="6" height="8" rx="1.5" fill="#334155"/>
  <!-- Left & right legs + orange-gold feet -->
  <rect x="11" y="29" width="5" height="6" rx="1.2" fill="#475569"/>
  <rect x="24" y="29" width="5" height="6" rx="1.2" fill="#475569"/>
  <path d="M10 34h8l1.2 4.5H10z" fill="#f59e0b" stroke="#ea580c" stroke-width="0.9"/>
  <path d="M23 34h8.5l1.2 4.5H23z" fill="#fbbf24" stroke="#ea580c" stroke-width="0.9"/>
  <!-- Boxy white CAD body -->
  <rect x="13" y="23" width="16" height="9" rx="2" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
  <rect x="24" y="24" width="5" height="7" rx="1" fill="#e2e8f0"/>
  <!-- Boxy MicroDuck head -->
  <rect x="12" y="5" width="20" height="13" rx="2.4" fill="#fffbeb" stroke="#cbd5e1" stroke-width="1"/>
  <!-- Recessed dark visor cavity -->
  <rect x="14" y="7" width="12" height="8.5" rx="1.4" fill="#64748b"/>
  <!-- Signature square orange camera lens + dark pupil -->
  <rect x="16" y="8" width="6.8" height="6.8" rx="1.2" fill="#fbbf24" stroke="#ea580c" stroke-width="1"/>
  <rect x="17.8" y="9.8" width="3.2" height="3.2" rx="0.6" fill="#1e293b"/>
  <!-- Orange lower beak lip -->
  <path d="M12.5 16.5h19v2.6a1.4 1.4 0 0 1-1.4 1.4H13.9a1.4 1.4 0 0 1-1.4-1.4v-2.6z" fill="#f97316"/>
</svg>`;

const ORION_GLYPH = `<svg class="anim-duck-glyph" width="60" height="60" viewBox="0 0 44 44" fill="none" aria-hidden="true">
  <rect x="10" y="16" width="24" height="9" rx="3" fill="#e2e8f0" stroke="#38bdf8" stroke-width="1.2"/>
  <rect x="13" y="13" width="7" height="3.5" rx="1" fill="#38bdf8"/>
  <rect x="29" y="17.5" width="4" height="4" rx="1" fill="#0ea5e9"/>
  <path d="M13 25l-2 11h3.5l2-11zM19 25l-1 11h3.2l1.2-11zM27 25l1 11h3.2l-1.2-11zM31 25l2 11h3.5l-2-11z" fill="#475569"/>
</svg>`;

const JUMPER_GLYPH = `<svg class="anim-duck-glyph" width="60" height="60" viewBox="0 0 44 44" fill="none" aria-hidden="true">
  <path d="M12 22L5 17M32 22l7-5M11 26l-6 4M33 26l6 4M14 29l-4 7M30 29l4 7" stroke="#f87171" stroke-width="2.2" stroke-linecap="round"/>
  <ellipse cx="22" cy="23" rx="11" ry="7.5" fill="#1e293b" stroke="#f87171" stroke-width="1.3"/>
  <rect x="16" y="19.5" width="12" height="4.5" rx="2" fill="#38bdf8"/>
</svg>`;

const GROUP_LABEL: Record<ClipGroup, string> = {
  emotion: 'Cảm xúc & Xã hội',
  lifelike: 'Chờ & Sinh học',
  motion: 'Vật lý & Vui nhộn',
  work: 'Làm việc & AI',
  special: 'Đặc biệt',
};

const TRIGGER_TYPE_LABEL: Record<AnimTriggerType, string> = {
  tool: 'Tool AI',
  skill: 'Custom Skill',
  state: 'Trạng thái',
  event: 'Sự kiện / Trang',
};

const PHASE_LABEL: Record<AnimTriggerPhase, string> = {
  start: 'Khi bắt đầu',
  success: 'Khi thành công',
  error: 'Khi lỗi',
  enter: 'Khi kích hoạt',
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'
  );
}

function opts<T extends string>(list: Array<{ id: T; label: string }>, selected: T): string {
  return list
    .map((o) => `<option value="${esc(o.id)}"${o.id === selected ? ' selected' : ''}>${esc(o.label)}</option>`)
    .join('');
}

const FEATURED_COUNT = CLIP_CATALOG.filter((c) => c.featured).length;
const MUJOCO_RL_COUNT = CLIP_CATALOG.filter((c) => Boolean(c.rlPolicy)).length;
const JUMPER_ONNX_COUNT = CLIP_CATALOG.filter((c) => Boolean(c.jumperSkill)).length;
const ORION_IK_COUNT = CLIP_CATALOG.filter((c) => Boolean(c.orionSkill)).length;

export const animationManagerModalHtml = `
  <div id="anim-manager-modal" class="glass-panel" style="display: none;">
    <div class="panel-header anim-modal-header">
      <div class="panel-title" style="flex-wrap: wrap;">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f0abfc" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 3l1.9 5.8L20 10l-5 3.6L16.8 20 12 16.6 7.2 20 9 13.6 4 10l6.1-1.2z"></path>
        </svg>
        <span>Trung Tâm Hoạt Ảnh &amp; Hành Động</span>
        <span id="anim-mgr-count" class="badge anim-badge-pink">0 GẮN KẾT</span>
      </div>
      <div style="display: flex; align-items: center; gap: 6px;">
        <button id="anim-btn-random-now" class="action-btn anim-btn-random" type="button" title="Chạy ngay 1 hoạt ảnh ngẫu nhiên theo danh sách trong tab Setup Random">${ICON_SHUFFLE}<span id="anim-btn-random-lbl">Random</span></button>
        <button id="anim-btn-stop" class="action-btn anim-btn-stop" type="button" title="Dừng ngay mọi hoạt ảnh / vòng lặp đang phát">${ICON_STOP}<span>Dừng ngay</span></button>
        <label class="anim-switch" title="Bật / tắt toàn bộ hệ thống hoạt ảnh tự động gắn kết">
          <input id="anim-mgr-master" type="checkbox" />
          <span class="anim-switch-track"><span class="anim-switch-thumb"></span></span>
          <span class="anim-switch-lbl">Tự động</span>
        </label>
        <button id="btn-close-anim-mgr" class="icon-btn-tiny" type="button" title="Đóng (Esc)">${ICON_CLOSE}</button>
      </div>
    </div>

    <div class="studio-tabs-bar anim-tabs" style="grid-template-columns: repeat(5, 1fr); margin-bottom: 10px;">
      <button class="studio-tab-btn active" data-anim-tab="actions" type="button">Diễn Nhanh</button>
      <button class="studio-tab-btn" data-anim-tab="library" type="button">Thư Viện (${CLIP_CATALOG.length})</button>
      <button class="studio-tab-btn" data-anim-tab="setup" type="button">Setup Random</button>
      <button class="studio-tab-btn" data-anim-tab="bind" type="button">Tự Động Gắn</button>
      <button class="studio-tab-btn" data-anim-tab="log" type="button">Nhật Ký</button>
    </div>

    <div class="anim-panes-viewport">
      <div id="anim-pane-actions" class="anim-pane"></div>

      <div id="anim-pane-bind" class="anim-pane" style="display: none;">
        <div class="anim-form-card">
          <div class="anim-form-title">
            <span id="anim-form-mode">Tạo gắn kết mới</span>
            <label class="anim-loop-check" title="Tự động lặp lại cho tới khi thoát trạng thái hoặc bấm Dừng">
              <input id="anim-f-loop" type="checkbox" />
              <span>Lặp lại (Loop)</span>
            </label>
          </div>
          <div class="anim-seg" id="anim-trigger-seg">
            <button type="button" data-tt="tool" class="active">Tool AI</button>
            <button type="button" data-tt="skill">Custom Skill</button>
            <button type="button" data-tt="state">Trạng thái</button>
            <button type="button" data-tt="event">Sự kiện / Trang</button>
          </div>
          <div class="anim-form-grid">
            <label class="anim-field anim-span-2">
              <span>Khi xảy ra</span>
              <select id="anim-f-key"></select>
            </label>
            <label class="anim-field" id="anim-f-phase-wrap">
              <span>Thời điểm</span>
              <select id="anim-f-phase">
                <option value="start">Khi bắt đầu</option>
                <option value="success">Khi thành công</option>
                <option value="error">Khi lỗi</option>
              </select>
            </label>
            <label class="anim-field">
              <span>Hoạt ảnh</span>
              <select id="anim-f-clip"></select>
            </label>
            <label class="anim-field">
              <span>Thời lượng <b id="anim-f-dur-val">1.5s</b></span>
              <input id="anim-f-dur" type="range" min="0.4" max="10" step="0.1" value="1.5" />
            </label>
            <label class="anim-field">
              <span>Hồi chiêu (giây)</span>
              <input id="anim-f-cd" type="number" min="0" max="60" step="0.5" value="1.5" />
            </label>
            <label class="anim-field">
              <span>Hiệu ứng 3D</span>
              <select id="anim-f-fx">${opts(FX_CATALOG, 'none')}</select>
            </label>
            <label class="anim-field">
              <span>Biểu cảm</span>
              <select id="anim-f-expr">${opts(EXPRESSION_CATALOG, 'none')}</select>
            </label>
            <label class="anim-field">
              <span>Âm thanh</span>
              <select id="anim-f-sound">${opts(SOUND_CATALOG, 'clip')}</select>
            </label>
          </div>
          <div class="anim-form-actions">
            <button id="anim-btn-preview" class="action-btn" type="button">${ICON_PLAY}<span>Xem thử</span></button>
            <button id="anim-btn-cancel" class="action-btn" type="button" style="display: none;">Huỷ sửa</button>
            <button id="anim-btn-save" class="studio-btn-primary anim-btn-save" type="button">${ICON_LINK}<span>Lưu gắn kết</span></button>
          </div>
        </div>

        <div class="anim-list-toolbar">
          <input id="anim-filter" class="anim-filter" type="text" placeholder="Lọc theo tool, trạng thái, hoạt ảnh..." />
          <select id="anim-filter-type" class="anim-filter-type">
            <option value="all">Tất cả</option>
            <option value="tool">Tool AI</option>
            <option value="skill">Skill</option>
            <option value="state">Trạng thái</option>
            <option value="event">Sự kiện</option>
          </select>
        </div>
        <div id="anim-binding-list" class="anim-binding-list"></div>

        <div class="anim-footer-row">
          <button id="anim-btn-export" class="action-btn" type="button">Sao chép JSON</button>
          <button id="anim-btn-import" class="action-btn" type="button">Nhập JSON</button>
          <button id="anim-btn-reset" class="action-btn anim-btn-danger" type="button">Khôi phục mặc định</button>
        </div>
        <div id="anim-import-box" class="anim-import-box" style="display: none;">
          <textarea id="anim-import-text" placeholder="Dán JSON danh sách gắn kết vào đây..."></textarea>
          <div style="display: flex; gap: 6px; justify-content: flex-end;">
            <button id="anim-btn-import-cancel" class="action-btn" type="button">Đóng</button>
            <button id="anim-btn-import-apply" class="studio-btn-primary" type="button">Áp dụng</button>
          </div>
        </div>
      </div>

      <div id="anim-pane-library" class="anim-pane" style="display: none;">
        <div class="anim-lib-toolbar">
          <div class="anim-actions-search-bar anim-lib-search-bar">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#c084fc" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
            <input id="anim-lib-search" type="search" placeholder="Tìm trong ${CLIP_CATALOG.length} hoạt ảnh 3D (vd: chào, nhảy, cà phê, mưa, bóng)..." autocomplete="off" />
            <span id="anim-lib-count" class="anim-search-count">${CLIP_CATALOG.length} clip</span>
          </div>
          <div id="anim-lib-filters" class="anim-lib-filters">
            <button type="button" data-lib-grp="all" class="active">Tất cả (${CLIP_CATALOG.length})</button>
            <button type="button" data-lib-grp="featured">Nổi bật (${FEATURED_COUNT})</button>
            <button type="button" data-lib-grp="mujoco" class="chip-emerald">MicroDuck RL (${MUJOCO_RL_COUNT})</button>
            <button type="button" data-lib-grp="jumper" class="chip-rose">Jumper ONNX (${JUMPER_ONNX_COUNT})</button>
            <button type="button" data-lib-grp="orion" class="chip-cyan">Orion IK (${ORION_IK_COUNT})</button>
            <button type="button" data-lib-grp="emotion">${GROUP_LABEL.emotion}</button>
            <button type="button" data-lib-grp="lifelike">${GROUP_LABEL.lifelike}</button>
            <button type="button" data-lib-grp="motion">${GROUP_LABEL.motion}</button>
            <button type="button" data-lib-grp="work">${GROUP_LABEL.work}</button>
            <button type="button" data-lib-grp="special">${GROUP_LABEL.special}</button>
          </div>
          <div class="anim-sprite-bar">
            <span id="anim-sprite-stats" class="anim-sprite-stats">Preview 3D WebP: 0/${CLIP_CATALOG.length} (0 KB) · Bấm Chạy hoặc Quay để tạo ảnh động 3D thật</span>
            <div class="anim-sprite-bar-actions">
              <button id="btn-anim-batch-capture" class="action-btn anim-sprite-rec-btn" type="button" title="Tự động quay Sprite Sheet WebP 3D thật cho các clip đang lọc (nhẹ ~45KB/clip, chỉ động khi rê chuột)">${ICON_CAM}<span>Quay Preview 3D</span></button>
              <button id="btn-anim-clear-sprites" class="action-btn" type="button" title="Xóa cache ảnh động 3D trong IndexedDB">Xóa cache</button>
            </div>
          </div>
        </div>
        <div id="anim-library-grid" class="anim-library-grid"></div>
      </div>

      <div id="anim-pane-setup" class="anim-pane" style="display: none;">
        <div id="anim-rnd-char-banner" class="anim-rnd-char-banner">
          <div class="anim-rnd-char-main">
            <span id="anim-rnd-char-dot" class="anim-rnd-char-dot"></span>
            <div class="anim-rnd-char-info">
              <div class="anim-rnd-char-heading">
                <span>Nhân vật đang chọn:</span>
                <strong id="anim-rnd-char-name">Vịt MicroDuck (ONNX 14-DoF)</strong>
                <span id="anim-rnd-char-engine" class="anim-rnd-char-engine">MuJoCo RL / ONNX</span>
              </div>
              <div id="anim-rnd-char-stats" class="anim-rnd-char-stats">Đang kiểm tra khả năng chạy theo nhân vật...</div>
            </div>
          </div>
          <span class="anim-rnd-char-note">Lưu danh sách Random riêng cho từng nhân vật</span>
        </div>

        <div id="anim-rnd-master-card" class="anim-rnd-card">
          <div class="anim-rnd-top">
            <div class="anim-rnd-title-wrap">
              <span class="anim-rnd-ico">${ICON_SHUFFLE}</span>
              <div>
                <div class="anim-rnd-title">Tự Động Random Hoạt Ảnh Theo Chu Kỳ</div>
                <div id="anim-rnd-status" class="anim-rnd-status">Đang tắt · Bấm nút Random trên tiêu đề để chạy thủ công hoặc bật tự động</div>
              </div>
            </div>
            <div class="anim-rnd-top-actions">
              <button id="anim-rnd-run-now" class="studio-btn-primary" type="button" style="padding: 5px 10px; font-size: 11px;">Chạy Random Ngay</button>
              <label class="anim-switch" title="Bật / tắt tự động phát hoạt ảnh ngẫu nhiên định kỳ">
                <input id="anim-rnd-enabled" type="checkbox" />
                <span class="anim-switch-track"><span class="anim-switch-thumb"></span></span>
                <span class="anim-switch-lbl">Bật</span>
              </label>
            </div>
          </div>

          <div class="anim-rnd-row">
            <span class="anim-rnd-lbl">Tự đổi mỗi (trong bao lâu):</span>
            <div id="anim-rnd-intervals" class="anim-rnd-pills">
              <button type="button" class="anim-rnd-pill" data-rnd-sec="10">10 giây</button>
              <button type="button" class="anim-rnd-pill" data-rnd-sec="20">20 giây</button>
              <button type="button" class="anim-rnd-pill" data-rnd-sec="30">30 giây</button>
              <button type="button" class="anim-rnd-pill" data-rnd-sec="60">1 phút</button>
              <button type="button" class="anim-rnd-pill" data-rnd-sec="120">2 phút</button>
              <button type="button" class="anim-rnd-pill" data-rnd-sec="300">5 phút</button>
            </div>
            <div class="anim-rnd-custom-sec">
              <input id="anim-rnd-custom-sec" class="studio-input" type="number" min="5" max="600" step="5" value="30" />
              <span>giây</span>
            </div>
          </div>

          <div class="anim-rnd-row anim-rnd-opts-row">
            <label class="anim-loop-check">
              <input id="anim-rnd-skip-busy" type="checkbox" checked />
              <span>Không chen ngang khi đang kéo, bay hoặc bơi</span>
            </label>
            <label class="anim-loop-check">
              <input id="anim-rnd-match-char" type="checkbox" checked />
              <span>Khóa chỉ random hoạt ảnh chạy được trên nhân vật đang dùng</span>
            </label>
          </div>
        </div>

        <div class="anim-rnd-card">
          <div class="anim-rnd-sec-head">
            <span class="anim-rnd-title">Chọn Nhanh Theo Nhân Vật &amp; Chủ Đề</span>
            <div class="anim-rnd-quick-btns">
              <button id="anim-rnd-sel-best" class="action-btn" type="button" title="Chỉ chọn kỹ năng gốc ONNX/IK và clip dùng chung chạy tối ưu cho nhân vật hiện tại">Chạy tốt nhất</button>
              <button id="anim-rnd-sel-own" class="action-btn" type="button" title="Chỉ chọn bộ hoạt ảnh thiết kế riêng cho nhân vật hiện tại">Chỉ riêng con này</button>
              <button id="anim-rnd-sel-all" class="action-btn" type="button" title="Chọn toàn bộ hoạt ảnh chạy được trên nhân vật hiện tại">Tất cả chạy được</button>
              <button id="anim-rnd-sel-none" class="action-btn" type="button">Bỏ tất cả</button>
            </div>
          </div>
          <div class="anim-rnd-group-caption">Bộ kỹ năng riêng từng Robot (chỉ chạy đúng trên robot tương ứng):</div>
          <div id="anim-rnd-robot-pills" class="anim-rnd-pills"></div>
          <div class="anim-rnd-group-caption">Nhóm hoạt ảnh dùng chung &amp; vũ khí:</div>
          <div id="anim-rnd-group-pills" class="anim-rnd-pills"></div>
        </div>

        <div class="anim-rnd-card anim-rnd-picker-card">
          <div class="anim-rnd-sec-head">
            <span class="anim-rnd-title">Danh Sách Chi Tiết (<span id="anim-rnd-pool-count">0/${CLIP_CATALOG.length}</span> chạy được cho <span id="anim-rnd-pool-char">MicroDuck</span>)</span>
            <div class="anim-rnd-quick-btns">
              <button id="anim-rnd-sel-filtered" class="action-btn" type="button">Chọn đang lọc</button>
              <button id="anim-rnd-unsel-filtered" class="action-btn" type="button">Bỏ đang lọc</button>
            </div>
          </div>
          <div id="anim-rnd-view-tabs" class="anim-rnd-view-tabs"></div>
          <div class="anim-actions-search-bar" style="margin-bottom: 7px;">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
            <input id="anim-rnd-search" type="search" placeholder="Tìm theo tên hoạt ảnh, nhân vật (microduck, jumper, orion), vũ khí..." autocomplete="off" />
          </div>
          <div id="anim-rnd-clip-grid" class="anim-rnd-clip-sections"></div>
        </div>
      </div>

      <div id="anim-pane-log" class="anim-pane" style="display: none;">
        <div id="anim-log-list" class="anim-log-list">
          <div class="dash-sub">Chưa có hoạt ảnh nào được kích hoạt.</div>
        </div>
      </div>
    </div>

    <div id="anim-toast" class="anim-toast"></div>
  </div>
`;

/* ------------------------------------------------------------------ */

let isOpen = false;
let currentTab: 'actions' | 'bind' | 'library' | 'setup' | 'log' = 'actions';
let libFilter: 'all' | 'featured' | 'mujoco' | 'jumper' | 'orion' | ClipGroup = 'all';
let libSearchQuery = '';
let batchCapturing = false;
let batchAbortRequested = false;
let activeActionCat: 'all' | 'featured' | 'robot' | 'fun' | 'hero' | 'desktop' | 'tools' = 'all';
let formType: AnimTriggerType = 'tool';
let editingId: string | null = null;
const fireLog: Array<{ at: number; text: string; kind: AnimTriggerType | 'preview' }> = [];

/* ---- Random Animation Setup Config & Scheduler ---- */
const ANIM_RANDOM_STORAGE_KEY = 'mate_anim_random_cfg_v2';
const ANIM_RANDOM_LEGACY_KEY = 'mate_anim_random_cfg_v1';
type RandomCategoryKey = 'microduck' | 'jumper' | 'orion' | 'weapon_hero' | ClipGroup;
type RandomViewFilter = 'all_grouped' | 'runnable' | 'microduck' | 'jumper' | 'orion' | 'shared';

interface AnimRandomConfig {
  enabled: boolean;
  intervalSec: number;
  skipWhenBusy: boolean;
  matchCurrentChar: boolean;
  perCharSelectedIds: Partial<Record<CharacterAnimProfile, string[]>>;
}

const ALL_CLIP_IDS = CLIP_CATALOG.map((c) => c.id);
const ALL_CLIP_ID_SET = new Set(ALL_CLIP_IDS);

function getDefaultSelectedIdsForProfile(profile: CharacterAnimProfile): string[] {
  return CLIP_CATALOG.filter((c) => {
    const compat = getClipCompatibilityForCharacter(c, profile);
    return compat.level === 'native' || compat.level === 'mapped';
  }).map((c) => c.id);
}

function getDefaultAnimRandomConfig(): AnimRandomConfig {
  return {
    enabled: false,
    intervalSec: 30,
    skipWhenBusy: true,
    matchCurrentChar: true,
    perCharSelectedIds: {
      microduck: getDefaultSelectedIdsForProfile('microduck'),
      jumper: getDefaultSelectedIdsForProfile('jumper'),
      orion: getDefaultSelectedIdsForProfile('orion'),
      idol: getDefaultSelectedIdsForProfile('idol'),
      custom: getDefaultSelectedIdsForProfile('custom'),
    },
  };
}

function sanitizeClipIdList(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  return Array.from(
    new Set(raw.filter((id): id is string => typeof id === 'string' && ALL_CLIP_ID_SET.has(id)))
  );
}

function loadAnimRandomConfig(): AnimRandomConfig {
  try {
    const rawV2 = localStorage.getItem(ANIM_RANDOM_STORAGE_KEY);
    if (rawV2) {
      const p = JSON.parse(rawV2) as Partial<AnimRandomConfig>;
      const intervalSec =
        typeof p.intervalSec === 'number' && Number.isFinite(p.intervalSec)
          ? Math.max(5, Math.min(600, Math.round(p.intervalSec)))
          : 30;
      const perChar: Partial<Record<CharacterAnimProfile, string[]>> = {};
      const profiles: CharacterAnimProfile[] = ['microduck', 'jumper', 'orion', 'idol', 'custom'];
      for (const prof of profiles) {
        const cleaned = sanitizeClipIdList(p.perCharSelectedIds?.[prof]);
        perChar[prof] = cleaned ?? getDefaultSelectedIdsForProfile(prof);
      }
      return {
        enabled: Boolean(p.enabled),
        intervalSec,
        skipWhenBusy: p.skipWhenBusy !== false,
        matchCurrentChar: p.matchCurrentChar !== false,
        perCharSelectedIds: perChar,
      };
    }

    // Migrate from v1 config if present
    const rawV1 = localStorage.getItem(ANIM_RANDOM_LEGACY_KEY);
    if (rawV1) {
      const p = JSON.parse(rawV1) as {
        enabled?: boolean;
        intervalSec?: number;
        skipWhenBusy?: boolean;
        matchCurrentChar?: boolean;
        selectedIds?: unknown;
      };
      const legacyIds = sanitizeClipIdList(p.selectedIds);
      const base = getDefaultAnimRandomConfig();
      base.enabled = Boolean(p.enabled);
      if (typeof p.intervalSec === 'number' && Number.isFinite(p.intervalSec)) {
        base.intervalSec = Math.max(5, Math.min(600, Math.round(p.intervalSec)));
      }
      base.skipWhenBusy = p.skipWhenBusy !== false;
      base.matchCurrentChar = p.matchCurrentChar !== false;
      if (legacyIds && legacyIds.length > 0) {
        const legacySet = new Set(legacyIds);
        const profiles: CharacterAnimProfile[] = ['microduck', 'jumper', 'orion', 'idol', 'custom'];
        for (const prof of profiles) {
          const filtered = CLIP_CATALOG.filter(
            (c) => legacySet.has(c.id) && getClipCompatibilityForCharacter(c, prof).canRun
          ).map((c) => c.id);
          base.perCharSelectedIds[prof] =
            filtered.length > 0 ? filtered : getDefaultSelectedIdsForProfile(prof);
        }
      }
      return base;
    }
    return getDefaultAnimRandomConfig();
  } catch {
    return getDefaultAnimRandomConfig();
  }
}

let animRandomCfg: AnimRandomConfig = loadAnimRandomConfig();
let animRandomSearchQuery = '';
let animRandomViewFilter: RandomViewFilter = 'all_grouped';
let animRandomNextAtMs = animRandomCfg.enabled ? Date.now() + animRandomCfg.intervalSec * 1000 : 0;
let animRandomLastClipId = '';
let animRandomTimer: number | null = null;

function getSelectedIdsForProfile(profile: CharacterAnimProfile = getCurrentCharacterAnimProfile()): string[] {
  const existing = animRandomCfg.perCharSelectedIds[profile];
  if (Array.isArray(existing)) return existing;
  const defaults = getDefaultSelectedIdsForProfile(profile);
  animRandomCfg.perCharSelectedIds[profile] = defaults;
  return defaults;
}

function setSelectedIdsForProfile(ids: string[], profile: CharacterAnimProfile = getCurrentCharacterAnimProfile()): void {
  animRandomCfg.perCharSelectedIds[profile] = Array.from(
    new Set(ids.filter((id) => ALL_CLIP_ID_SET.has(id)))
  );
}

function saveAnimRandomConfig(): void {
  try {
    localStorage.setItem(ANIM_RANDOM_STORAGE_KEY, JSON.stringify(animRandomCfg));
  } catch {
    // ignore storage quota errors
  }
}

function formatAnimCountdown(msLeft: number): string {
  const sec = Math.max(0, Math.ceil(msLeft / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}p ${String(s).padStart(2, '0')}s` : `${s}s`;
}

function isWeaponOrHeroClip(clip: (typeof CLIP_CATALOG)[number]): boolean {
  return clip.id.startsWith('weapon_') || clip.id.startsWith('hero_');
}

function getClipsForRandomCategory(cat: RandomCategoryKey) {
  if (cat === 'microduck') return CLIP_CATALOG.filter((c) => Boolean(c.rlPolicy));
  if (cat === 'jumper') return CLIP_CATALOG.filter((c) => Boolean(c.jumperSkill));
  if (cat === 'orion') return CLIP_CATALOG.filter((c) => Boolean(c.orionSkill));
  if (cat === 'weapon_hero') return CLIP_CATALOG.filter((c) => isWeaponOrHeroClip(c));
  // Các nhóm cảm xúc/vật lý/làm việc chỉ gom hoạt ảnh dùng chung (không lẫn robot khác)
  return CLIP_CATALOG.filter((c) => getClipOwnerKind(c) === 'shared' && c.group === cat);
}

function getEligibleRandomClips(profile: CharacterAnimProfile = getCurrentCharacterAnimProfile()) {
  const selectedSet = new Set(getSelectedIdsForProfile(profile));
  const chosen = CLIP_CATALOG.filter((c) => selectedSet.has(c.id));
  if (!animRandomCfg.matchCurrentChar) return chosen;
  return chosen.filter((c) => getClipCompatibilityForCharacter(c, profile).canRun);
}

export function triggerConfiguredRandomAnimation(manual = true): boolean {
  const profile = getCurrentCharacterAnimProfile();
  const meta = getCharacterProfileMeta(profile);
  const pool = getEligibleRandomClips(profile);
  if (pool.length === 0) {
    if (manual) {
      showToast(`[WARN] Chưa chọn hoạt ảnh chạy được cho ${meta.shortLabel} trong tab Setup Random`);
      setTab('setup');
    }
    return false;
  }
  const filtered =
    pool.length > 1 ? pool.filter((c) => c.id !== animRandomLastClipId) : pool;
  const pick = filtered[Math.floor(Math.random() * filtered.length)] || pool[0];
  animRandomLastClipId = pick.id;
  previewClip(pick.id);
  fireLog.unshift({
    at: Date.now(),
    text: `${manual ? 'Random tay' : 'Random tự động'} [${meta.shortLabel}] -> ${pick.label}`,
    kind: 'preview',
  });
  if (fireLog.length > 40) fireLog.length = 40;
  if (isOpen && currentTab === 'log') renderLog();
  if (animRandomCfg.enabled) {
    animRandomNextAtMs = Date.now() + animRandomCfg.intervalSec * 1000;
  }
  if (manual) {
    showToast(`[RANDOM · ${meta.shortLabel}] Đang diễn: ${pick.label}`);
  }
  updateRandomSetupStatusUi();
  return true;
}

function updateRandomSetupStatusUi(): void {
  const profile = getCurrentCharacterAnimProfile();
  const meta = getCharacterProfileMeta(profile);
  const selectedIds = getSelectedIdsForProfile(profile);
  const eligible = getEligibleRandomClips(profile);
  const totalRunnable = CLIP_CATALOG.filter(
    (c) => getClipCompatibilityForCharacter(c, profile).canRun
  ).length;
  const totalBest = CLIP_CATALOG.filter((c) => {
    const lv = getClipCompatibilityForCharacter(c, profile).level;
    return lv === 'native' || lv === 'mapped';
  }).length;
  const totalIncompat = CLIP_CATALOG.length - totalRunnable;

  const banner = $('anim-rnd-char-banner');
  const charNameEl = $('anim-rnd-char-name');
  const charEngineEl = $('anim-rnd-char-engine');
  const charStatsEl = $('anim-rnd-char-stats');
  if (banner) {
    banner.className = `anim-rnd-char-banner ${meta.accentClass}`;
  }
  if (charNameEl) charNameEl.textContent = meta.label;
  if (charEngineEl) charEngineEl.textContent = meta.engineLabel;
  if (charStatsEl) {
    charStatsEl.textContent = `Chạy được: ${totalRunnable}/${CLIP_CATALOG.length} (Tối ưu: ${totalBest}) · Không chạy (robot khác): ${totalIncompat}`;
  }

  const card = $('anim-rnd-master-card');
  const chkEnabled = $('anim-rnd-enabled') as HTMLInputElement | null;
  const chkSkip = $('anim-rnd-skip-busy') as HTMLInputElement | null;
  const chkMatch = $('anim-rnd-match-char') as HTMLInputElement | null;
  const customInput = $('anim-rnd-custom-sec') as HTMLInputElement | null;
  const statusEl = $('anim-rnd-status');
  const poolCountEl = $('anim-rnd-pool-count');
  const poolCharEl = $('anim-rnd-pool-char');
  const hdrBtn = $('anim-btn-random-now');
  const hdrLbl = $('anim-btn-random-lbl');

  const activeCount = eligible.length;
  if (card) card.classList.toggle('is-enabled', animRandomCfg.enabled);
  if (chkEnabled) chkEnabled.checked = animRandomCfg.enabled;
  if (chkSkip) chkSkip.checked = animRandomCfg.skipWhenBusy;
  if (chkMatch) chkMatch.checked = animRandomCfg.matchCurrentChar;
  if (customInput && document.activeElement !== customInput) {
    customInput.value = String(animRandomCfg.intervalSec);
  }
  if (poolCountEl) poolCountEl.textContent = `${activeCount}/${totalRunnable}`;
  if (poolCharEl) poolCharEl.textContent = meta.shortLabel;

  document.querySelectorAll<HTMLButtonElement>('#anim-rnd-intervals [data-rnd-sec]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.rndSec) === animRandomCfg.intervalSec);
  });

  if (animRandomCfg.enabled) {
    const left = Math.max(0, animRandomNextAtMs - Date.now());
    const cd = formatAnimCountdown(left);
    if (statusEl) {
      statusEl.textContent =
        activeCount === 0
          ? `Đang bật nhưng chưa có hoạt ảnh chạy được cho ${meta.shortLabel}!`
          : `Đang bật cho ${meta.shortLabel} (${activeCount} hoạt ảnh · mỗi ${animRandomCfg.intervalSec}s) · Đổi sau ${cd}`;
    }
    if (hdrBtn) hdrBtn.classList.add('is-auto-on');
    if (hdrLbl) hdrLbl.textContent = `Random · ${cd}`;
  } else {
    if (statusEl) {
      statusEl.textContent = `Đang tắt · ${meta.shortLabel} đang chọn ${activeCount}/${totalRunnable} hoạt ảnh chạy được (tổng tích ${selectedIds.length})`;
    }
    if (hdrBtn) hdrBtn.classList.remove('is-auto-on');
    if (hdrLbl) hdrLbl.textContent = 'Random';
  }
}

function clipMatchesRandomSearch(clip: (typeof CLIP_CATALOG)[number], q: string, profile: CharacterAnimProfile): boolean {
  if (!q) return true;
  const compat = getClipCompatibilityForCharacter(clip, profile);
  const hay = normalizeViSearch(
    `${clip.label} ${clip.description} ${GROUP_LABEL[clip.group]} ${clip.id} ${compat.ownerLabel} ${compat.badgeText}`
  );
  return q.split(' ').every((w) => hay.includes(w));
}

function getVisibleClipsForRandomSetup(profile: CharacterAnimProfile): Array<(typeof CLIP_CATALOG)[number]> {
  const q = normalizeViSearch(animRandomSearchQuery);
  return CLIP_CATALOG.filter((c) => {
    const owner = getClipOwnerKind(c);
    const compat = getClipCompatibilityForCharacter(c, profile);
    if (animRandomViewFilter === 'runnable' && !compat.canRun) return false;
    if (animRandomViewFilter === 'microduck' && owner !== 'microduck') return false;
    if (animRandomViewFilter === 'jumper' && owner !== 'jumper') return false;
    if (animRandomViewFilter === 'orion' && owner !== 'orion') return false;
    if (animRandomViewFilter === 'shared' && owner !== 'shared') return false;
    return clipMatchesRandomSearch(c, q, profile);
  });
}

function renderRandomClipRow(
  c: (typeof CLIP_CATALOG)[number],
  profile: CharacterAnimProfile,
  selectedSet: Set<string>
): string {
  const compat = getClipCompatibilityForCharacter(c, profile);
  const lockedIncompat = animRandomCfg.matchCurrentChar && !compat.canRun;
  const checked = !lockedIncompat && selectedSet.has(c.id);
  const compatCls =
    compat.level === 'native'
      ? 'compat-native'
      : compat.level === 'mapped'
        ? 'compat-mapped'
        : compat.level === 'basic'
          ? 'compat-basic'
          : 'compat-incompat';
  const ownerCls = `owner-${compat.owner}`;
  return `<div class="anim-rnd-clip-item${checked ? ' is-checked' : ''}${!compat.canRun ? ' is-incompat' : ''}" data-rnd-clip-id="${esc(c.id)}" title="${esc(compat.reason)}">
    <label class="anim-rnd-clip-label">
      <input type="checkbox" data-rnd-clip-chk="${esc(c.id)}"${checked ? ' checked' : ''}${lockedIncompat ? ' disabled' : ''} />
      <div class="anim-rnd-clip-text">
        <span class="anim-rnd-clip-name">${esc(c.label)}</span>
        <div class="anim-rnd-clip-meta">
          <span class="anim-rnd-owner-tag ${ownerCls}">${esc(compat.ownerLabel)}</span>
          <span class="anim-rnd-compat-tag ${compatCls}">${esc(compat.badgeText)}</span>
          <span class="anim-rnd-clip-grp">${esc(GROUP_LABEL[c.group])}</span>
        </div>
      </div>
    </label>
    <button type="button" class="icon-btn-tiny anim-rnd-clip-play${!compat.canRun ? ' is-blocked' : ''}" data-rnd-clip-play="${esc(c.id)}" title="${compat.canRun ? 'Xem thử hoạt ảnh này' : esc(compat.reason)}">${ICON_PLAY}</button>
  </div>`;
}

function renderRandomSetupTab(): void {
  const profile = getCurrentCharacterAnimProfile();
  const meta = getCharacterProfileMeta(profile);
  const selectedSet = new Set(getSelectedIdsForProfile(profile));

  // 1. Separate Robot Pills (MicroDuck / Jumper / Orion)
  const robotWrap = $('anim-rnd-robot-pills');
  if (robotWrap) {
    const robots: Array<{ key: 'microduck' | 'jumper' | 'orion'; label: string; tint: string }> = [
      { key: 'microduck', label: 'Vịt MicroDuck RL (ONNX)', tint: 'pill-microduck' },
      { key: 'jumper', label: 'Cua Jumper Crab (ONNX 6 chân)', tint: 'pill-jumper' },
      { key: 'orion', label: 'Chó Orion Dog (IK 4 chân)', tint: 'pill-orion' },
    ];
    robotWrap.innerHTML = robots
      .map((r) => {
        const list = getClipsForRandomCategory(r.key);
        const compatible = profile === r.key;
        const locked = animRandomCfg.matchCurrentChar && !compatible;
        const on = locked ? 0 : list.filter((x) => selectedSet.has(x.id)).length;
        const activeCls = on > 0 ? ' active' : '';
        const partialCls = on > 0 && on < list.length ? ' is-partial' : '';
        const stateTag = compatible ? 'Chạy gốc' : 'Không chạy';
        return `<button type="button" class="anim-rnd-pill ${r.tint}${activeCls}${partialCls}${!compatible ? ' is-other-char' : ''}" data-rnd-cat="${r.key}"${locked ? ' disabled' : ''} title="${compatible ? 'Đang khớp với nhân vật hiện tại — bấm để bật/tắt cả nhóm' : `Thuộc ${r.label}, không chạy trên ${meta.shortLabel}`}">
          <span>${esc(r.label)} (${on}/${list.length})</span>
          <span class="anim-rnd-pill-tag ${compatible ? 'tag-ok' : 'tag-no'}">${stateTag}</span>
        </button>`;
      })
      .join('');
  }

  // 2. Shared Group Pills (Weapon/Hero + 5 mood/action categories)
  const groupWrap = $('anim-rnd-group-pills');
  if (groupWrap) {
    const cats: Array<{ key: RandomCategoryKey; label: string }> = [
      { key: 'weapon_hero', label: 'Vũ khí & Siêu anh hùng' },
      { key: 'emotion', label: GROUP_LABEL.emotion },
      { key: 'lifelike', label: GROUP_LABEL.lifelike },
      { key: 'motion', label: GROUP_LABEL.motion },
      { key: 'work', label: GROUP_LABEL.work },
      { key: 'special', label: GROUP_LABEL.special },
    ];
    groupWrap.innerHTML = cats
      .map((c) => {
        const list = getClipsForRandomCategory(c.key);
        const on = list.filter((x) => selectedSet.has(x.id)).length;
        const activeCls = on > 0 ? ' active' : '';
        const partialCls = on > 0 && on < list.length ? ' is-partial' : '';
        return `<button type="button" class="anim-rnd-pill${activeCls}${partialCls}" data-rnd-cat="${c.key}">${esc(c.label)} (${on}/${list.length})</button>`;
      })
      .join('');
  }

  // 3. View filter tabs above the clip sections
  const viewTabs = $('anim-rnd-view-tabs');
  if (viewTabs) {
    const runnableCount = CLIP_CATALOG.filter((c) => getClipCompatibilityForCharacter(c, profile).canRun).length;
    const sharedCount = CLIP_CATALOG.filter((c) => getClipOwnerKind(c) === 'shared').length;
    const tabs: Array<{ key: RandomViewFilter; label: string; tone?: string }> = [
      { key: 'all_grouped', label: `Tất cả theo nhân vật (${CLIP_CATALOG.length})` },
      { key: 'runnable', label: `Chỉ chạy được (${runnableCount})`, tone: 'tone-ok' },
      { key: 'microduck', label: `MicroDuck (${MUJOCO_RL_COUNT})`, tone: profile === 'microduck' ? 'tone-ok' : 'tone-dim' },
      { key: 'jumper', label: `Jumper (${JUMPER_ONNX_COUNT})`, tone: profile === 'jumper' ? 'tone-ok' : 'tone-dim' },
      { key: 'orion', label: `Orion (${ORION_IK_COUNT})`, tone: profile === 'orion' ? 'tone-ok' : 'tone-dim' },
      { key: 'shared', label: `Dùng chung (${sharedCount})` },
    ];
    viewTabs.innerHTML = tabs
      .map(
        (t) =>
          `<button type="button" class="anim-rnd-vtab${animRandomViewFilter === t.key ? ' active' : ''}${t.tone ? ` ${t.tone}` : ''}" data-rnd-view="${t.key}">${esc(t.label)}</button>`
      )
      .join('');
  }

  // 4. Grouped Clip Sections (always clearly separated by owner + runnable status)
  const grid = $('anim-rnd-clip-grid');
  if (grid) {
    const visible = getVisibleClipsForRandomSetup(profile);
    if (visible.length === 0) {
      grid.innerHTML = `<div class="dash-sub" style="text-align: center; padding: 14px 6px;">Không tìm thấy hoạt ảnh phù hợp với bộ lọc hiện tại.</div>`;
    } else {
      interface ClipSectionDef {
        key: string;
        title: string;
        statusText: string;
        toneClass: string;
        clips: Array<(typeof CLIP_CATALOG)[number]>;
      }
      const sections: ClipSectionDef[] = [];

      const byOwner = (owner: ClipOwnerKind) => visible.filter((c) => getClipOwnerKind(c) === owner);
      const duckClips = byOwner('microduck');
      const jumperClips = byOwner('jumper');
      const orionClips = byOwner('orion');
      const sharedClips = byOwner('shared');

      const sharedOptimal = sharedClips.filter((c) => {
        const lv = getClipCompatibilityForCharacter(c, profile).level;
        return lv === 'native' || lv === 'mapped';
      });
      const sharedBasic = sharedClips.filter(
        (c) => getClipCompatibilityForCharacter(c, profile).level === 'basic'
      );

      // Put the active character's dedicated clips FIRST
      if (profile === 'microduck' && duckClips.length > 0) {
        sections.push({
          key: 'sec-microduck',
          title: 'Riêng Vịt MicroDuck (ONNX 14-DoF)',
          statusText: 'CHẠY GỐC 100%',
          toneClass: 'sec-native',
          clips: duckClips,
        });
      } else if (profile === 'jumper' && jumperClips.length > 0) {
        sections.push({
          key: 'sec-jumper',
          title: 'Riêng Cua Jumper Crab (ONNX 22-DoF)',
          statusText: 'CHẠY GỐC 100%',
          toneClass: 'sec-native',
          clips: jumperClips,
        });
      } else if (profile === 'orion' && orionClips.length > 0) {
        sections.push({
          key: 'sec-orion',
          title: 'Riêng Chó Orion Robot Dog (IK 12-DoF)',
          statusText: 'CHẠY GỐC 100%',
          toneClass: 'sec-native',
          clips: orionClips,
        });
      }

      if (sharedOptimal.length > 0) {
        sections.push({
          key: 'sec-shared-opt',
          title:
            profile === 'jumper'
              ? 'Dùng Chung — Tự Map Sang ONNX 6 Chân (Jumper)'
              : profile === 'orion'
                ? 'Dùng Chung — Tự Map Sang IK 4 Chân (Orion)'
                : 'Dùng Chung & Vũ Khí — Chạy Đầy Đủ / Map ONNX',
          statusText: 'CHẠY TỐT',
          toneClass: 'sec-mapped',
          clips: sharedOptimal,
        });
      }

      if (sharedBasic.length > 0) {
        sections.push({
          key: 'sec-shared-basic',
          title: 'Dùng Chung & Vũ Khí — Chuyển Động Thân / Hiệu Ứng 3D',
          statusText: 'CHẠY CƠ BẢN (FX/THÂN)',
          toneClass: 'sec-basic',
          clips: sharedBasic,
        });
      }

      // Separate incompatible robot sections clearly at the bottom
      if (profile !== 'microduck' && duckClips.length > 0) {
        sections.push({
          key: 'sec-microduck-other',
          title: 'Riêng Vịt MicroDuck (ONNX 14-DoF)',
          statusText: `KHÔNG CHẠY TRÊN ${meta.shortLabel.toUpperCase()}`,
          toneClass: 'sec-incompat',
          clips: duckClips,
        });
      }
      if (profile !== 'jumper' && jumperClips.length > 0) {
        sections.push({
          key: 'sec-jumper-other',
          title: 'Riêng Cua Jumper Crab (ONNX 22-DoF)',
          statusText: `KHÔNG CHẠY TRÊN ${meta.shortLabel.toUpperCase()}`,
          toneClass: 'sec-incompat',
          clips: jumperClips,
        });
      }
      if (profile !== 'orion' && orionClips.length > 0) {
        sections.push({
          key: 'sec-orion-other',
          title: 'Riêng Chó Orion Robot Dog (IK 12-DoF)',
          statusText: `KHÔNG CHẠY TRÊN ${meta.shortLabel.toUpperCase()}`,
          toneClass: 'sec-incompat',
          clips: orionClips,
        });
      }

      grid.innerHTML = sections
        .map((sec) => {
          const pickedInSec = sec.clips.filter((c) => {
            const compat = getClipCompatibilityForCharacter(c, profile);
            return !(animRandomCfg.matchCurrentChar && !compat.canRun) && selectedSet.has(c.id);
          }).length;
          return `<div class="anim-rnd-group-block ${sec.toneClass}">
            <div class="anim-rnd-group-head">
              <span class="anim-rnd-group-title">${esc(sec.title)} (${pickedInSec}/${sec.clips.length})</span>
              <span class="anim-rnd-group-badge">${esc(sec.statusText)}</span>
            </div>
            <div class="anim-rnd-clip-grid">
              ${sec.clips.map((c) => renderRandomClipRow(c, profile, selectedSet)).join('')}
            </div>
          </div>`;
        })
        .join('');
    }
  }
  updateRandomSetupStatusUi();
}

function ensureAnimRandomScheduler(): void {
  if (animRandomTimer !== null) return;
  animRandomTimer = window.setInterval(() => {
    if (!animRandomCfg.enabled) return;
    const now = Date.now();
    if (animRandomNextAtMs <= 0) {
      animRandomNextAtMs = now + animRandomCfg.intervalSec * 1000;
    }
    if (now >= animRandomNextAtMs) {
      const busy =
        animRandomCfg.skipWhenBusy &&
        (appState.state === 'DRAGGING' ||
          appState.state === 'PARACHUTING' ||
          appState.state === 'FLYING_ROCKET' ||
          appState.state === 'SWIMMING' ||
          appState.state === 'AIR_SWIMMING' ||
          appState.state === 'SLEEP');
      if (busy) {
        animRandomNextAtMs = now + 5000;
      } else {
        triggerConfiguredRandomAnimation(false);
      }
    }
    if (isOpen) {
      updateRandomSetupStatusUi();
    }
  }, 1000);
}

const RECENT_STORAGE_KEY = 'mate_anim_recent_v1';
interface RecentActionEntry {
  key: string;
  label: string;
}
let recentActions: RecentActionEntry[] = loadRecentActions();

function loadRecentActions(): RecentActionEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.key === 'string' && typeof x.label === 'string')
      .slice(0, 6);
  } catch {
    return [];
  }
}

function saveRecentActions() {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentActions.slice(0, 6)));
  } catch {
    // ignore storage quota errors
  }
}

function $(id: string): HTMLElement | null {
  return document.getElementById(id);
}

function describeKey(b: Pick<AnimBinding, 'triggerType' | 'triggerKey'>): string {
  if (b.triggerKey === '*') {
    return b.triggerType === 'skill' ? 'Bất kỳ Skill nào (*)' : 'Bất kỳ Tool nào (*)';
  }
  if (b.triggerType === 'tool') {
    return TOOL_TRIGGER_CATALOG.find((t) => t.key === b.triggerKey)?.label || b.triggerKey;
  }
  if (b.triggerType === 'skill') {
    return getCachedCustomSkills().find((s) => s.id === b.triggerKey)?.name || b.triggerKey;
  }
  if (b.triggerType === 'event') {
    return EVENT_TRIGGER_CATALOG.find((e) => e.key === b.triggerKey)?.label || b.triggerKey;
  }
  return b.triggerKey;
}

function showToast(text: string) {
  const el = $('anim-toast');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

function fillKeySelect(selected?: string) {
  const sel = $('anim-f-key') as HTMLSelectElement | null;
  if (!sel) return;
  let html = '';
  if (formType === 'tool') {
    html = TOOL_TRIGGER_CATALOG.map((t) => `<option value="${esc(t.key)}">${esc(t.label)} [${esc(t.key)}]</option>`).join('');
  } else if (formType === 'skill') {
    const skills = getCachedCustomSkills();
    html = `<option value="*">Bất kỳ Skill nào (*)</option>`;
    html += skills
      .map((s) => `<option value="${esc(s.id)}">${esc(s.name)}${s.enabled ? '' : ' (đang tắt)'}</option>`)
      .join('');
    if (skills.length === 0) {
      html += `<option value="" disabled>Chưa có skill nào - hãy rèn trong Xưởng Skill</option>`;
    }
  } else if (formType === 'state') {
    html = STATE_TRIGGER_CATALOG.map((s) => `<option value="${s}">[${s}]</option>`).join('');
  } else {
    html = EVENT_TRIGGER_CATALOG.map((e) => `<option value="${esc(e.key)}">${esc(e.label)}</option>`).join('');
  }
  sel.innerHTML = html;
  if (selected && Array.from(sel.options).some((o) => o.value === selected)) {
    sel.value = selected;
  } else if (sel.options.length > 0) {
    sel.selectedIndex = 0;
  }
  const phaseWrap = $('anim-f-phase-wrap');
  if (phaseWrap) phaseWrap.style.display = formType === 'tool' || formType === 'skill' ? '' : 'none';
}

function fillClipSelect(selected = 'curious_inspect') {
  const sel = $('anim-f-clip') as HTMLSelectElement | null;
  if (!sel) return;
  const groups: ClipGroup[] = ['emotion', 'lifelike', 'motion', 'work', 'special'];
  sel.innerHTML = groups
    .map(
      (g) =>
        `<optgroup label="${GROUP_LABEL[g]}">${CLIP_CATALOG.filter((c) => c.group === g)
          .map((c) => `<option value="${c.id}">${esc(c.label)}${c.featured ? ' [MỚI]' : ''}</option>`)
          .join('')}</optgroup>`
    )
    .join('');
  sel.value = selected;
}

function setFormType(tt: AnimTriggerType, selectedKey?: string) {
  formType = tt;
  document.querySelectorAll<HTMLButtonElement>('#anim-trigger-seg button').forEach((b) => {
    b.classList.toggle('active', b.dataset.tt === tt);
  });
  fillKeySelect(selectedKey);
}

function readForm(): AnimBinding | null {
  const key = ($('anim-f-key') as HTMLSelectElement | null)?.value || '';
  if (!key) return null;
  const clipId = ($('anim-f-clip') as HTMLSelectElement).value;
  const phase: AnimTriggerPhase =
    formType === 'tool' || formType === 'skill'
      ? (($('anim-f-phase') as HTMLSelectElement).value as AnimTriggerPhase)
      : 'enter';
  const existing = editingId ? getBindings().find((b) => b.id === editingId) : undefined;
  return {
    id: editingId || `ab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    enabled: existing?.enabled ?? true,
    triggerType: formType,
    triggerKey: key,
    phase,
    clipId,
    durationSec: Number(($('anim-f-dur') as HTMLInputElement).value) || 1.5,
    fx: ($('anim-f-fx') as HTMLSelectElement).value as AnimFxId,
    expression: ($('anim-f-expr') as HTMLSelectElement).value as FaceExpression | 'none',
    sound: ($('anim-f-sound') as HTMLSelectElement).value as AnimSoundId,
    cooldownSec: Number(($('anim-f-cd') as HTMLInputElement).value) || 0,
    fireCount: existing?.fireCount ?? 0,
    loop: Boolean(($('anim-f-loop') as HTMLInputElement | null)?.checked),
  };
}

function setDuration(v: number) {
  const inp = $('anim-f-dur') as HTMLInputElement | null;
  const lbl = $('anim-f-dur-val');
  if (inp) inp.value = String(v);
  if (lbl) lbl.textContent = `${v.toFixed(1)}s`;
}

function resetForm() {
  editingId = null;
  const mode = $('anim-form-mode');
  if (mode) mode.textContent = 'Tạo gắn kết mới';
  const cancel = $('anim-btn-cancel');
  if (cancel) cancel.style.display = 'none';
  ($('anim-f-fx') as HTMLSelectElement).value = 'none';
  ($('anim-f-expr') as HTMLSelectElement).value = 'none';
  ($('anim-f-sound') as HTMLSelectElement).value = 'clip';
  ($('anim-f-cd') as HTMLInputElement).value = '1.5';
  ($('anim-f-phase') as HTMLSelectElement).value = 'start';
  const loopEl = $('anim-f-loop') as HTMLInputElement | null;
  if (loopEl) loopEl.checked = false;
  const saveLbl = $('anim-btn-save')?.querySelector('span');
  if (saveLbl) saveLbl.textContent = 'Lưu gắn kết';
  $('anim-pane-bind')?.querySelector('.anim-form-card')?.classList.remove('editing');
}

function loadIntoForm(b: AnimBinding) {
  editingId = b.id;
  setFormType(b.triggerType, b.triggerKey);
  fillClipSelect(b.clipId);
  ($('anim-f-phase') as HTMLSelectElement).value = b.phase === 'enter' ? 'start' : b.phase;
  setDuration(b.durationSec);
  ($('anim-f-cd') as HTMLInputElement).value = String(b.cooldownSec);
  ($('anim-f-fx') as HTMLSelectElement).value = b.fx;
  ($('anim-f-expr') as HTMLSelectElement).value = b.expression;
  ($('anim-f-sound') as HTMLSelectElement).value = b.sound;
  const loopEl = $('anim-f-loop') as HTMLInputElement | null;
  if (loopEl) loopEl.checked = b.loop === true;
  const mode = $('anim-form-mode');
  if (mode) mode.textContent = 'Đang chỉnh sửa gắn kết';
  const saveLbl = $('anim-btn-save')?.querySelector('span');
  if (saveLbl) saveLbl.textContent = 'Cập nhật gắn kết';
  const cancel = $('anim-btn-cancel');
  if (cancel) cancel.style.display = '';
  const card = $('anim-pane-bind')?.querySelector('.anim-form-card');
  card?.classList.remove('editing');
  void (card as HTMLElement | undefined)?.offsetWidth;
  card?.classList.add('editing');
  card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function renderBindingList() {
  const list = $('anim-binding-list');
  if (!list) return;
  const filter = (($('anim-filter') as HTMLInputElement | null)?.value || '').trim().toLowerCase();
  const typeFilter = ($('anim-filter-type') as HTMLSelectElement | null)?.value || 'all';
  const all = getBindings();
  const count = $('anim-mgr-count');
  if (count) count.textContent = `${all.filter((b) => b.enabled).length}/${all.length} GẮN KẾT`;

  const rows = all.filter((b) => {
    if (typeFilter !== 'all' && b.triggerType !== typeFilter) return false;
    if (!filter) return true;
    const clip = getClipById(b.clipId);
    const hay = `${b.triggerKey} ${describeKey(b)} ${clip?.label || ''} ${b.triggerType}`.toLowerCase();
    return hay.includes(filter);
  });

  if (rows.length === 0) {
    list.innerHTML = `<div class="dash-sub" style="padding: 10px; text-align: center;">Không có gắn kết nào khớp bộ lọc.</div>`;
    return;
  }

  list.innerHTML = rows
    .map((b, i) => {
      const clip = getClipById(b.clipId);
      const extras: string[] = [];
      if (b.loop) extras.push('Loop');
      if (b.fx !== 'none') extras.push(FX_CATALOG.find((f) => f.id === b.fx)?.label || b.fx);
      if (b.expression !== 'none') extras.push(EXPRESSION_CATALOG.find((e) => e.id === b.expression)?.label || '');
      if (b.sound !== 'none') extras.push(SOUND_CATALOG.find((s) => s.id === b.sound)?.label || '');
      return `
        <div class="anim-bind-row tt-${b.triggerType}${b.enabled ? '' : ' disabled'}" data-id="${esc(b.id)}" style="animation-delay: ${Math.min(i, 14) * 28}ms">
          <label class="anim-switch anim-switch-sm" title="Bật / tắt gắn kết">
            <input type="checkbox" data-act="toggle" ${b.enabled ? 'checked' : ''} />
            <span class="anim-switch-track"><span class="anim-switch-thumb"></span></span>
          </label>
          <div class="anim-bind-main">
            <div class="anim-bind-line">
              <span class="anim-tt-chip">${TRIGGER_TYPE_LABEL[b.triggerType]}</span>
              <span class="anim-bind-key" title="${esc(b.triggerKey)}">${esc(describeKey(b))}</span>
              ${b.triggerType === 'tool' || b.triggerType === 'skill' ? `<span class="anim-phase-chip ph-${b.phase}">${PHASE_LABEL[b.phase]}</span>` : ''}
            </div>
            <div class="anim-bind-sub">
              <span class="anim-arrow">-&gt;</span>
              <b>${esc(clip?.label || b.clipId)}</b>
              <span class="anim-dim">${b.durationSec.toFixed(1)}s</span>
              ${extras.length ? `<span class="anim-dim">+ ${esc(extras.filter(Boolean).join(', '))}</span>` : ''}
              ${b.fireCount > 0 ? `<span class="anim-fire-count" title="Số lần đã kích hoạt">${b.fireCount}x</span>` : ''}
            </div>
          </div>
          <div class="anim-bind-actions">
            <button class="icon-btn-tiny" data-act="play" type="button" title="Chạy thử">${ICON_PLAY}</button>
            <button class="icon-btn-tiny" data-act="edit" type="button" title="Chỉnh sửa">${ICON_EDIT}</button>
            <button class="icon-btn-tiny anim-del" data-act="del" type="button" title="Xoá">${ICON_TRASH}</button>
          </div>
        </div>`;
    })
    .join('');
}

const GLYPH_ANIM: Record<string, string> = {
  rl_walk_3d: 'g-hop',
  rl_stand_balance: 'g-alive',
  rl_sit_stand: 'g-shy',
  rl_roulade_roll: 'g-flip',
  rl_ball_kick: 'g-victory',
  rl_ground_pick: 'g-bow',
  rl_spin_turn: 'g-twirl',
  jumper_locomotion: 'g-hop',
  jumper_jump: 'g-victory',
  jumper_claw_left: 'g-wiggle',
  jumper_claw_right: 'g-wiggle',
  jumper_dance_crab: 'g-groove',
  jumper_dance_brazilian: 'g-groove',
  jumper_dance_dream_wings: 'g-groove',
  jumper_dance_maze: 'g-twirl',
  jumper_gesture_hello: 'g-wiggle',
  jumper_gesture_bow: 'g-bow',
  jumper_gesture_paw: 'g-proud',
  jumper_gesture_salute: 'g-bow',
  orion_trot: 'g-hop',
  orion_run: 'g-victory',
  orion_sit: 'g-shy',
  orion_sleep: 'g-doze',
  orion_wave: 'g-wiggle',
  orion_bow: 'g-bow',
  orion_dance: 'g-groove',
  orion_spin: 'g-twirl',
  orion_hop: 'g-hop',
  orion_recover: 'g-flop',
  curious_inspect: 'g-curious',
  happy_wiggle: 'g-wiggle',
  startled_hop: 'g-startled',
  shy_sit: 'g-shy',
  polite_bow: 'g-bow',
  idle_alive: 'g-alive',
  sleepy_doze: 'g-doze',
  wake_stretch: 'g-wake',
  stalking_crouch: 'g-stalk',
  proud_carry: 'g-proud',
  dramatic_flop: 'g-flop',
  nod: 'g-nod',
  head_shake: 'g-shake',
  hop: 'g-hop',
  victory: 'g-victory',
  bow: 'g-bow',
  think: 'g-think',
  shiver: 'g-shiver',
  typing: 'g-nod',
  peek: 'g-peek',
  surprise: 'g-hop',
  sad: 'g-sad',
  twirl: 'g-twirl',
  heartbeat: 'g-pulse',
  sneeze: 'g-sneeze',
  groove: 'g-groove',
  chomp: 'g-pulse',
  stretch: 'g-stretch',
  front_flip: 'g-flip',
  jelly: 'g-jelly',
  levitate: 'g-float',
  scan_look: 'g-peek',
  facepalm: 'g-sad',
  cheer: 'g-hop',
  reading_study: 'g-read',
  pipe_ponder: 'g-pipe',
  eureka_idea: 'g-idea',
  coffee_sip: 'g-coffee',
  detective_scan: 'g-magnify',
  weather_shiver: 'g-shiver',
  weather_breeze: 'g-breeze',
  weather_sunbathe: 'g-sun',
  ai_thinking_orbit: 'g-think',
  chat_explain: 'g-wiggle',
  wing_flutter_joy: 'g-hop',
  poke_giggle: 'g-wiggle',
  cyber_salute: 'g-bow',
  dizzy_spin: 'g-twirl',
  celebrate_backhop: 'g-victory',
  focus_guard: 'g-peek',
  gym_pump: 'g-hop',
  super_saiyan_charge: 'g-idea',
  paparazzi_pose: 'g-wiggle',
  hologram_code: 'g-peek',
  royal_parade: 'g-proud',
  love_serenade: 'g-wiggle',
};

function updateSpriteStatsBar(progressText?: string) {
  const statsEl = $('anim-sprite-stats');
  if (!statsEl) return;
  if (progressText) {
    statsEl.textContent = progressText;
    return;
  }
  const st = getSpriteCacheStats();
  const sizeLabel =
    st.totalBytes >= 1024 * 1024
      ? `${(st.totalBytes / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.round(st.totalBytes / 1024)} KB`;
  statsEl.textContent =
    st.count > 0
      ? `Preview 3D WebP: ${st.count}/${CLIP_CATALOG.length} (${sizeLabel}) · 0% CPU lúc nghỉ, rê chuột để xem động`
      : `Preview 3D WebP: 0/${CLIP_CATALOG.length} (0 KB) · Bấm Chạy hoặc Quay Preview 3D để thu ảnh thật`;
}

function patchSingleCardSpriteStage(clipId: string) {
  const sprite = getSpritePreview(clipId);
  if (!sprite) return;
  const card = $('anim-library-grid')?.querySelector<HTMLElement>(
    `.anim-clip-card[data-clip="${CSS.escape(clipId)}"]`
  );
  if (!card) return;
  const stage = card.querySelector<HTMLElement>('.anim-clip-stage');
  if (stage) {
    stage.classList.add('has-sprite');
    stage.innerHTML = `<div class="anim-sprite-preview" style="background-image: url('${esc(sprite.url)}')"></div>`;
  }
  updateSpriteStatsBar();
}

function getFilteredLibraryClips() {
  const q = normalizeViSearch(libSearchQuery);
  const tokens = q ? q.split(' ').filter(Boolean) : [];
  return CLIP_CATALOG.filter((c) => {
    const grpOk =
      libFilter === 'all'
        ? true
        : libFilter === 'mujoco'
          ? Boolean(c.rlPolicy)
          : libFilter === 'jumper'
            ? Boolean(c.jumperSkill)
            : libFilter === 'orion'
              ? Boolean(c.orionSkill)
              : libFilter === 'featured'
                ? Boolean(c.featured)
                : c.group === libFilter;
    if (!grpOk) return false;
    if (tokens.length === 0) return true;
    const hay = normalizeViSearch(`${c.label} ${c.description} ${c.id} ${GROUP_LABEL[c.group]}`);
    return tokens.every((t) => hay.includes(t));
  });
}

function renderLibrary() {
  const grid = $('anim-library-grid');
  if (!grid) return;
  const usage = new Map<string, number>();
  getBindings().forEach((b) => usage.set(b.clipId, (usage.get(b.clipId) || 0) + 1));

  const clips = getFilteredLibraryClips();

  const libCountEl = $('anim-lib-count');
  if (libCountEl) {
    libCountEl.textContent = `${clips.length} / ${CLIP_CATALOG.length} clip`;
  }
  updateSpriteStatsBar();

  if (clips.length === 0) {
    grid.innerHTML = `<div class="dash-sub" style="grid-column: 1 / -1; padding: 18px; text-align: center;">Không tìm thấy hoạt ảnh nào khớp bộ lọc.</div>`;
    return;
  }

  grid.innerHTML = clips
    .map((c, i) => {
      const sprite = getSpritePreview(c.id);
      const tags: string[] = [];
      if (sprite) {
        tags.push('<span class="anim-tag-feat" style="background: rgba(16,185,129,0.22); color: #a7f3d0; border-color: rgba(52,211,153,0.45);">3D WEBP</span>');
      }
      if (c.jumperSkill) {
        tags.push('<span class="anim-tag-feat" style="background: rgba(239,68,68,0.22); color: #fca5a5; border-color: rgba(248,113,113,0.45);">JUMPER ONNX</span>');
      } else if (c.orionSkill) {
        tags.push('<span class="anim-tag-feat" style="background: rgba(14,165,233,0.22); color: #7dd3fc; border-color: rgba(56,189,248,0.45);">ORION IK</span>');
      } else if (c.rlPolicy) {
        tags.push('<span class="anim-tag-feat" style="background: rgba(16,185,129,0.22); color: #6ee7b7; border-color: rgba(52,211,153,0.45);">MUJOCO RL</span>');
      } else {
        tags.push('<span class="anim-tag-feat" style="background: rgba(56,189,248,0.14); color: #7dd3fc; border-color: rgba(56,189,248,0.3);">RL SYNC</span>');
      }
      if (c.featured) tags.push('<span class="anim-tag-new">MỚI</span>');
      if (c.defaultFx && c.defaultFx.startsWith('prop_')) tags.push('<span class="anim-tag-feat">3D PROP</span>');
      if (c.ledColor) tags.push('<span class="anim-tag-feat">LED</span>');
      if (c.soundCues && c.soundCues.length > 0) tags.push('<span class="anim-tag-feat">ÂM THANH</span>');
      if (c.recommendedLoop) tags.push('<span class="anim-tag-feat">LOOP</span>');
      const glyphSvg = c.jumperSkill ? JUMPER_GLYPH : c.orionSkill ? ORION_GLYPH : DUCK_GLYPH;
      const stageInner = sprite
        ? `<div class="anim-sprite-preview" style="background-image: url('${esc(sprite.url)}')"></div>`
        : glyphSvg;
      return `
      <div class="anim-clip-card grp-${c.group}${c.featured ? ' is-featured' : ''}" data-clip="${c.id}" style="animation-delay: ${Math.min(i, 20) * 20}ms">
        <div class="anim-clip-stage ${sprite ? 'has-sprite' : GLYPH_ANIM[c.id] || 'g-hop'}">${stageInner}</div>
        <div class="anim-clip-name">${esc(c.label)}</div>
        <div class="anim-clip-desc" title="${esc(c.phaseNote || c.description)}">${esc(c.description)}</div>
        ${tags.length ? `<div class="anim-clip-tags">${tags.join('')}</div>` : ''}
        <div class="anim-clip-meta">
          <span class="anim-grp-chip">${GROUP_LABEL[c.group]}</span>
          <span class="anim-dim">${c.defaultDuration.toFixed(1)}s</span>
          ${usage.get(c.id) ? `<span class="anim-fire-count">${usage.get(c.id)} gắn</span>` : ''}
        </div>
        <div class="anim-clip-actions anim-clip-actions-3">
          <button class="action-btn" data-act="run" type="button">${ICON_PLAY}<span>Chạy</span></button>
          <button class="action-btn" data-act="bind" type="button">${ICON_LINK}<span>Gắn</span></button>
          <button class="action-btn anim-clip-rec-mini" data-act="rec" type="button" title="Quay lại ảnh động 3D WebP cho thẻ này">${ICON_CAM}</button>
        </div>
      </div>`;
    })
    .join('');
}

function renderLog() {
  const list = $('anim-log-list');
  if (!list) return;
  if (fireLog.length === 0) {
    list.innerHTML = `<div class="dash-sub">Chưa có hoạt ảnh nào được kích hoạt.</div>`;
    return;
  }
  list.innerHTML = fireLog
    .map((e) => {
      const d = new Date(e.at);
      const ts = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
      return `<div class="anim-log-row lk-${e.kind}"><span class="anim-log-ts">${ts}</span><span>${esc(e.text)}</span></div>`;
    })
    .join('');
}

function setTab(tab: typeof currentTab) {
  currentTab = tab;
  document.querySelectorAll<HTMLButtonElement>('#anim-manager-modal [data-anim-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.animTab === tab);
  });
  const panes: Record<typeof currentTab, string> = {
    actions: 'anim-pane-actions',
    bind: 'anim-pane-bind',
    library: 'anim-pane-library',
    setup: 'anim-pane-setup',
    log: 'anim-pane-log',
  };
  (Object.keys(panes) as Array<typeof currentTab>).forEach((k) => {
    const el = $(panes[k]);
    if (el) el.style.display = k === tab ? '' : 'none';
  });
  if (tab === 'library') {
    renderLibrary();
    void hydrateSpritePreviews().then((n) => {
      if (n > 0 && currentTab === 'library') renderLibrary();
      else updateSpriteStatsBar();
    });
  }
  if (tab === 'setup') renderRandomSetupTab();
  if (tab === 'log') renderLog();
  window.setTimeout(() => syncHitboxToRust(true), 30);
}

export function toggleAnimationManager(force?: boolean, tab?: typeof currentTab) {
  const modal = $('anim-manager-modal');
  if (!modal) return;
  isOpen = force !== undefined ? force : !isOpen;
  if (isOpen) {
    window.dispatchEvent(new CustomEvent('duck-close-other-modals'));
    if (tab) setTab(tab);
  }
  modal.style.display = isOpen ? 'flex' : 'none';
  $('dock-btn-anim')?.classList.toggle('active', isOpen);
  if (!isOpen && batchCapturing) {
    batchAbortRequested = true;
    cancelActiveSpriteCapture();
  }
  if (isOpen) {
    const master = $('anim-mgr-master') as HTMLInputElement | null;
    if (master) master.checked = isAnimBinderEnabled();
    renderBindingList();
    updateRandomSetupStatusUi();
    if (currentTab === 'library') renderLibrary();
    if (currentTab === 'setup') renderRandomSetupTab();
    void refreshCustomSkills()
      .then(() => {
        if (formType === 'skill') fillKeySelect(($('anim-f-key') as HTMLSelectElement | null)?.value);
        renderBindingList();
      })
      .catch(() => {});
  }
  window.setTimeout(() => syncHitboxToRust(true), 30);
}

function normalizeViSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function getActionButtonKey(btn: HTMLButtonElement): string | null {
  if (btn.id) return `id:${btn.id}`;
  if (btn.dataset.rlSkill) return `rl:${btn.dataset.rlSkill}`;
  if (btn.dataset.orionSkill) return `orion:${btn.dataset.orionSkill}`;
  if (btn.dataset.jumperSkill) return `jumper:${btn.dataset.jumperSkill}`;
  if (btn.dataset.playClip) return `clip:${btn.dataset.playClip}`;
  return null;
}

function findActionButtonByKey(actionsPane: HTMLElement, key: string): HTMLButtonElement | null {
  if (key.startsWith('id:')) return document.getElementById(key.slice(3)) as HTMLButtonElement | null;
  if (key.startsWith('rl:')) return actionsPane.querySelector<HTMLButtonElement>(`[data-rl-skill="${CSS.escape(key.slice(3))}"]`);
  if (key.startsWith('orion:')) return actionsPane.querySelector<HTMLButtonElement>(`[data-orion-skill="${CSS.escape(key.slice(6))}"]`);
  if (key.startsWith('jumper:')) return actionsPane.querySelector<HTMLButtonElement>(`[data-jumper-skill="${CSS.escape(key.slice(7))}"]`);
  if (key.startsWith('clip:')) return actionsPane.querySelector<HTMLButtonElement>(`[data-play-clip="${CSS.escape(key.slice(5))}"]`);
  return null;
}

function renderRecentActions(actionsPane: HTMLElement) {
  const strip = actionsPane.querySelector<HTMLElement>('#anim-recent-strip');
  const list = actionsPane.querySelector<HTMLElement>('#anim-recent-list');
  if (!strip || !list) return;
  if (recentActions.length === 0) {
    strip.style.display = 'none';
    return;
  }
  strip.style.display = '';
  list.innerHTML = recentActions
    .map(
      (item) =>
        `<button type="button" class="anim-recent-chip" data-recent-key="${esc(item.key)}" title="Chạy lại: ${esc(item.label)}">${ICON_PLAY}<span>${esc(item.label)}</span></button>`
    )
    .join('');
}

function bindActionsSearchBar(actionsPane: HTMLElement) {
  const input = actionsPane.querySelector<HTMLInputElement>('#anim-actions-search');
  const clearBtn = actionsPane.querySelector<HTMLButtonElement>('#btn-anim-actions-search-clear');
  const countEl = actionsPane.querySelector<HTMLElement>('#anim-actions-search-count');
  const pillsWrap = actionsPane.querySelector<HTMLElement>('#anim-cat-pills');
  const recentClearBtn = actionsPane.querySelector<HTMLButtonElement>('#btn-anim-recent-clear');
  const recentList = actionsPane.querySelector<HTMLElement>('#anim-recent-list');
  if (!input || input.dataset.boundSearch === '1') return;
  input.dataset.boundSearch = '1';

  const getRobotSectionHiddenByAvatar = (sec: HTMLElement): boolean => {
    const activeChar = localStorage.getItem('mate_active_character_type') || 'microduck';
    if (sec.id === 'panel-orion-ik-section') return activeChar !== 'orion';
    if (sec.id === 'panel-jumper-rl-section') return activeChar !== 'jumper';
    if (sec.id === 'panel-microduck-rl-section') return activeChar === 'orion' || activeChar === 'jumper';
    return false;
  };

  const applyFilter = () => {
    const rawQ = input.value || '';
    const q = normalizeViSearch(rawQ);
    const tokens = q ? q.split(' ').filter(Boolean) : [];
    const hasSearch = tokens.length > 0;
    if (clearBtn) clearBtn.style.display = q ? 'inline-flex' : 'none';

    const sections = Array.from(actionsPane.querySelectorAll<HTMLElement>('.anim-actions-stack > .section-block'));
    let matchedCount = 0;
    let totalCount = 0;

    for (const sec of sections) {
      const cat = sec.dataset.animCat || '';
      const isRobotSec =
        sec.id === 'panel-microduck-rl-section' ||
        sec.id === 'panel-orion-ik-section' ||
        sec.id === 'panel-jumper-rl-section';

      // When filtering strictly by 'robot', allow user to see the active robot's panel (or search across all!)
      const hiddenByAvatar = isRobotSec && !hasSearch && getRobotSectionHiddenByAvatar(sec);
      const catAllowed =
        hasSearch ||
        activeActionCat === 'all' ||
        activeActionCat === 'featured' ||
        cat === activeActionCat;

      if (hiddenByAvatar || !catAllowed) {
        sec.style.display = 'none';
        continue;
      }

      const buttons = Array.from(sec.querySelectorAll<HTMLButtonElement>('.action-btn, .btn-footer'));
      const secLabel = normalizeViSearch(sec.querySelector('.section-label')?.textContent || '');
      let secMatches = 0;

      for (const btn of buttons) {
        totalCount++;
        const isFeaturedOk = hasSearch || activeActionCat !== 'featured' || btn.dataset.featured === '1';
        const hay = normalizeViSearch(
          `${btn.textContent || ''} ${btn.title || ''} ${btn.dataset.searchTags || ''} ${btn.dataset.rlSkill || ''} ${btn.dataset.orionSkill || ''} ${btn.dataset.jumperSkill || ''} ${btn.dataset.playClip || ''} ${secLabel}`
        );
        const searchOk = !hasSearch || tokens.every((t) => hay.includes(t));
        const ok = isFeaturedOk && searchOk;
        btn.style.display = ok ? '' : 'none';
        if (ok) {
          secMatches++;
          matchedCount++;
        }
      }

      // Hide sub-labels & combo rows whose following grid has zero visible buttons
      const subLabels = Array.from(sec.querySelectorAll<HTMLElement>('.anim-sub-label'));
      for (const lbl of subLabels) {
        const nextEl = lbl.nextElementSibling as HTMLElement | null;
        if (nextEl && (nextEl.classList.contains('anim-btn-grid') || nextEl.classList.contains('anim-toggle-row'))) {
          const hasVis = Array.from(nextEl.querySelectorAll<HTMLButtonElement>('button')).some(
            (b) => b.style.display !== 'none'
          );
          lbl.style.display = hasVis ? '' : 'none';
          nextEl.style.display = hasVis ? '' : 'none';
        }
      }
      const comboStack = sec.querySelector<HTMLElement>('.anim-combo-stack');
      if (comboStack) {
        comboStack.style.display = !hasSearch && activeActionCat === 'featured' ? 'none' : '';
      }

      if (secMatches === 0) {
        sec.style.display = 'none';
      } else {
        sec.style.display = '';
        if (sec instanceof HTMLDetailsElement) {
          if (hasSearch || activeActionCat === cat) {
            sec.open = true;
          } else if (activeActionCat === 'all' && !sec.dataset.userToggled) {
            sec.open = false;
          }
        }
      }
    }

    if (countEl) {
      countEl.textContent = hasSearch
        ? `${matchedCount}/${totalCount} kết quả`
        : activeActionCat === 'featured'
          ? `${matchedCount} nổi bật`
          : `${matchedCount} mục`;
    }
    window.setTimeout(() => syncHitboxToRust(true), 20);
  };

  actionsPane.querySelectorAll<HTMLDetailsElement>('details.anim-collapsible').forEach((det) => {
    det.addEventListener('toggle', () => {
      det.dataset.userToggled = '1';
      window.setTimeout(() => syncHitboxToRust(true), 20);
    });
  });

  pillsWrap?.addEventListener('click', (e) => {
    const pill = (e.target as HTMLElement).closest<HTMLButtonElement>('.anim-cat-pill');
    if (!pill?.dataset.cat) return;
    activeActionCat = pill.dataset.cat as typeof activeActionCat;
    pillsWrap.querySelectorAll<HTMLButtonElement>('.anim-cat-pill').forEach((p) => {
      p.classList.toggle('active', p === pill);
    });
    applyFilter();
  });

  input.addEventListener('input', applyFilter);
  clearBtn?.addEventListener('click', () => {
    input.value = '';
    applyFilter();
    input.focus();
  });

  // Track recently used animation/action buttons for instant 1-click replay
  actionsPane.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.anim-actions-stack .action-btn');
    if (!btn) return;
    const key = getActionButtonKey(btn);
    const label = (btn.textContent || '').replace(/\s+/g, ' ').trim();
    if (!key || !label) return;
    // Skip toggle/setting buttons from recent list
    if (
      key === 'id:btn-rl-toggle-mode' ||
      key === 'id:btn-rl-toggle-rollers' ||
      key === 'id:btn-clack-thock-toggle' ||
      key === 'id:btn-clack-swap-toggle'
    ) {
      return;
    }
    recentActions = [{ key, label }, ...recentActions.filter((x) => x.key !== key)].slice(0, 6);
    saveRecentActions();
    renderRecentActions(actionsPane);
  });

  recentList?.addEventListener('click', (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-recent-key]');
    if (!chip?.dataset.recentKey) return;
    const targetBtn = findActionButtonByKey(actionsPane, chip.dataset.recentKey);
    if (targetBtn) {
      targetBtn.click();
    }
  });

  recentClearBtn?.addEventListener('click', () => {
    recentActions = [];
    saveRecentActions();
    renderRecentActions(actionsPane);
  });

  window.addEventListener('duck-avatar-changed', applyFilter);

  renderRecentActions(actionsPane);
  applyFilter();
}

export function initAnimationManagerUi() {
  if (!$('anim-manager-modal')) {
    const host = $('anim-manager-modal-host') || $('app-ui');
    if (host) {
      host.insertAdjacentHTML('beforeend', animationManagerModalHtml);
    }
  }
  const actionsPane = $('anim-pane-actions');
  const bootActions = $('anim-pane-actions-boot');
  if (actionsPane) {
    if (bootActions) {
      while (bootActions.firstChild) {
        actionsPane.appendChild(bootActions.firstChild);
      }
      bootActions.remove();
    } else if (!actionsPane.firstElementChild) {
      actionsPane.innerHTML = rightActionControlsInnerHtml;
    }
    bindActionsSearchBar(actionsPane);
  }
  const modal = $('anim-manager-modal');
  if (!modal) return;
  makeDialogDraggable(modal, '.panel-header', syncHitboxToRust, {
    minWidth: 420,
    minHeight: 320,
  });

  setFormType('tool', 'web_search');
  fillClipSelect('curious_inspect');
  setDuration(getClipById('curious_inspect')?.defaultDuration ?? 2.5);

  $('btn-open-anim-manager')?.addEventListener('click', () => toggleAnimationManager(true));
  $('dock-btn-anim')?.addEventListener('click', () => toggleAnimationManager());
  $('btn-close-anim-mgr')?.addEventListener('click', () => toggleAnimationManager(false));

  window.addEventListener('duck-close-anim-manager', () => {
    if (isOpen) toggleAnimationManager(false);
  });
  window.addEventListener('duck-open-anim-manager', (ev: Event) => {
    const tab = (ev as CustomEvent)?.detail?.tab as typeof currentTab | undefined;
    toggleAnimationManager(true, tab);
  });
  window.addEventListener('duck-skills-updated', () => {
    if (!isOpen) return;
    if (formType === 'skill') {
      fillKeySelect(($('anim-f-key') as HTMLSelectElement | null)?.value);
    }
    renderBindingList();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) {
      e.stopImmediatePropagation();
      toggleAnimationManager(false);
    }
  }, true);

  $('anim-btn-random-now')?.addEventListener('click', () => {
    triggerConfiguredRandomAnimation(true);
  });

  $('anim-rnd-run-now')?.addEventListener('click', () => {
    triggerConfiguredRandomAnimation(true);
  });

  ($('anim-rnd-enabled') as HTMLInputElement | null)?.addEventListener('change', (e) => {
    const on = (e.target as HTMLInputElement).checked;
    animRandomCfg.enabled = on;
    animRandomNextAtMs = on ? Date.now() + animRandomCfg.intervalSec * 1000 : 0;
    saveAnimRandomConfig();
    updateRandomSetupStatusUi();
    if (on) {
      showToast(`[RANDOM] Bật tự đổi hoạt ảnh mỗi ${animRandomCfg.intervalSec} giây`);
      triggerConfiguredRandomAnimation(false);
    } else {
      showToast('[RANDOM] Đã tắt tự động random hoạt ảnh');
    }
  });

  $('anim-rnd-intervals')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-rnd-sec]');
    if (!btn) return;
    const sec = Math.max(5, Math.min(600, Number(btn.dataset.rndSec) || 30));
    animRandomCfg.intervalSec = sec;
    if (animRandomCfg.enabled) animRandomNextAtMs = Date.now() + sec * 1000;
    saveAnimRandomConfig();
    updateRandomSetupStatusUi();
  });

  ($('anim-rnd-custom-sec') as HTMLInputElement | null)?.addEventListener('change', (e) => {
    const raw = Number((e.target as HTMLInputElement).value);
    const sec = Number.isFinite(raw) ? Math.max(5, Math.min(600, Math.round(raw))) : 30;
    (e.target as HTMLInputElement).value = String(sec);
    animRandomCfg.intervalSec = sec;
    if (animRandomCfg.enabled) animRandomNextAtMs = Date.now() + sec * 1000;
    saveAnimRandomConfig();
    updateRandomSetupStatusUi();
  });

  ($('anim-rnd-skip-busy') as HTMLInputElement | null)?.addEventListener('change', (e) => {
    animRandomCfg.skipWhenBusy = (e.target as HTMLInputElement).checked;
    saveAnimRandomConfig();
  });

  ($('anim-rnd-match-char') as HTMLInputElement | null)?.addEventListener('change', (e) => {
    animRandomCfg.matchCurrentChar = (e.target as HTMLInputElement).checked;
    saveAnimRandomConfig();
    renderRandomSetupTab();
  });

  const handleRandomCategoryToggle = (e: Event) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-rnd-cat]');
    const cat = btn?.dataset.rndCat as RandomCategoryKey | undefined;
    if (!cat || btn?.disabled) return;
    const profile = getCurrentCharacterAnimProfile();
    const list = getClipsForRandomCategory(cat);
    const cur = new Set(getSelectedIdsForProfile(profile));
    const allSelected = list.every((c) => cur.has(c.id));
    if (allSelected) {
      list.forEach((c) => cur.delete(c.id));
    } else {
      list.forEach((c) => cur.add(c.id));
    }
    setSelectedIdsForProfile(Array.from(cur), profile);
    saveAnimRandomConfig();
    renderRandomSetupTab();
  };

  $('anim-rnd-robot-pills')?.addEventListener('click', handleRandomCategoryToggle);
  $('anim-rnd-group-pills')?.addEventListener('click', handleRandomCategoryToggle);

  $('anim-rnd-view-tabs')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-rnd-view]');
    const view = btn?.dataset.rndView as RandomViewFilter | undefined;
    if (!view) return;
    animRandomViewFilter = view;
    renderRandomSetupTab();
  });

  $('anim-rnd-sel-best')?.addEventListener('click', () => {
    const profile = getCurrentCharacterAnimProfile();
    const meta = getCharacterProfileMeta(profile);
    const bestIds = getDefaultSelectedIdsForProfile(profile);
    setSelectedIdsForProfile(bestIds, profile);
    saveAnimRandomConfig();
    renderRandomSetupTab();
    showToast(`[RANDOM · ${meta.shortLabel}] Đã chọn ${bestIds.length} hoạt ảnh chạy tốt nhất`);
  });

  $('anim-rnd-sel-own')?.addEventListener('click', () => {
    const profile = getCurrentCharacterAnimProfile();
    const meta = getCharacterProfileMeta(profile);
    const ownIds = CLIP_CATALOG.filter((c) => {
      if (profile === 'microduck') return Boolean(c.rlPolicy);
      if (profile === 'jumper') return Boolean(c.jumperSkill);
      if (profile === 'orion') return Boolean(c.orionSkill);
      return getClipCompatibilityForCharacter(c, profile).canRun;
    }).map((c) => c.id);
    setSelectedIdsForProfile(ownIds, profile);
    saveAnimRandomConfig();
    renderRandomSetupTab();
    showToast(`[RANDOM · ${meta.shortLabel}] Đã chọn ${ownIds.length} hoạt ảnh riêng của ${meta.shortLabel}`);
  });

  $('anim-rnd-sel-all')?.addEventListener('click', () => {
    const profile = getCurrentCharacterAnimProfile();
    const meta = getCharacterProfileMeta(profile);
    const runnableIds = CLIP_CATALOG.filter((c) =>
      animRandomCfg.matchCurrentChar ? getClipCompatibilityForCharacter(c, profile).canRun : true
    ).map((c) => c.id);
    setSelectedIdsForProfile(runnableIds, profile);
    saveAnimRandomConfig();
    renderRandomSetupTab();
    showToast(`[RANDOM · ${meta.shortLabel}] Đã chọn toàn bộ ${runnableIds.length} hoạt ảnh chạy được`);
  });

  $('anim-rnd-sel-none')?.addEventListener('click', () => {
    const profile = getCurrentCharacterAnimProfile();
    setSelectedIdsForProfile([], profile);
    saveAnimRandomConfig();
    renderRandomSetupTab();
  });

  $('anim-rnd-sel-filtered')?.addEventListener('click', () => {
    const profile = getCurrentCharacterAnimProfile();
    const cur = new Set(getSelectedIdsForProfile(profile));
    getVisibleClipsForRandomSetup(profile).forEach((c) => {
      if (!animRandomCfg.matchCurrentChar || getClipCompatibilityForCharacter(c, profile).canRun) {
        cur.add(c.id);
      }
    });
    setSelectedIdsForProfile(Array.from(cur), profile);
    saveAnimRandomConfig();
    renderRandomSetupTab();
  });

  $('anim-rnd-unsel-filtered')?.addEventListener('click', () => {
    const profile = getCurrentCharacterAnimProfile();
    const cur = new Set(getSelectedIdsForProfile(profile));
    getVisibleClipsForRandomSetup(profile).forEach((c) => {
      cur.delete(c.id);
    });
    setSelectedIdsForProfile(Array.from(cur), profile);
    saveAnimRandomConfig();
    renderRandomSetupTab();
  });

  $('anim-rnd-search')?.addEventListener('input', (e) => {
    animRandomSearchQuery = (e.target as HTMLInputElement).value || '';
    renderRandomSetupTab();
  });

  $('anim-rnd-clip-grid')?.addEventListener('change', (e) => {
    const chk = (e.target as HTMLElement).closest<HTMLInputElement>('[data-rnd-clip-chk]');
    const id = chk?.dataset.rndClipChk;
    if (!id || chk?.disabled) return;
    const profile = getCurrentCharacterAnimProfile();
    const cur = new Set(getSelectedIdsForProfile(profile));
    if (chk.checked) cur.add(id);
    else cur.delete(id);
    setSelectedIdsForProfile(Array.from(cur), profile);
    saveAnimRandomConfig();
    renderRandomSetupTab();
  });

  $('anim-rnd-clip-grid')?.addEventListener('click', (e) => {
    const playBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-rnd-clip-play]');
    const id = playBtn?.dataset.rndClipPlay;
    if (!id) return;
    const clip = getClipById(id);
    if (!clip) return;
    const profile = getCurrentCharacterAnimProfile();
    const compat = getClipCompatibilityForCharacter(clip, profile);
    if (!compat.canRun) {
      showToast(`[WARN] ${compat.reason}`);
      return;
    }
    previewClip(id);
  });

  window.addEventListener('duck-avatar-changed', () => {
    updateRandomSetupStatusUi();
    if (isOpen && currentTab === 'setup') {
      renderRandomSetupTab();
    }
  });

  ensureAnimRandomScheduler();
  updateRandomSetupStatusUi();

  $('anim-btn-stop')?.addEventListener('click', () => {
    stopAllClips();
    window.dispatchEvent(new CustomEvent('duck-anim-stopped'));
    showToast('[STOP] Đã dừng mọi hoạt ảnh đang phát');
  });

  ($('anim-mgr-master') as HTMLInputElement | null)?.addEventListener('change', (e) => {
    const on = (e.target as HTMLInputElement).checked;
    setAnimBinderEnabled(on);
    if (!on) window.dispatchEvent(new CustomEvent('duck-anim-stopped'));
    showToast(on ? '[ON] Hệ thống hoạt ảnh gắn kết đã bật' : '[OFF] Đã tạm dừng toàn bộ hoạt ảnh gắn kết');
  });

  modal.querySelectorAll<HTMLButtonElement>('[data-anim-tab]').forEach((b) => {
    b.addEventListener('click', () => setTab(b.dataset.animTab as typeof currentTab));
  });

  $('anim-lib-search')?.addEventListener('input', (e) => {
    libSearchQuery = (e.target as HTMLInputElement).value || '';
    renderLibrary();
  });

  $('btn-anim-clear-sprites')?.addEventListener('click', () => {
    batchAbortRequested = true;
    batchCapturing = false;
    void clearAllSpritePreviews().then(() => {
      renderLibrary();
      showToast('[CLEAR] Đã xóa toàn bộ cache preview 3D WebP');
    });
  });

  $('btn-anim-batch-capture')?.addEventListener('click', async () => {
    const recBtn = $('btn-anim-batch-capture') as HTMLButtonElement | null;
    if (batchCapturing) {
      batchAbortRequested = true;
      cancelActiveSpriteCapture();
      return;
    }
    const candidates = getFilteredLibraryClips().filter((c) => !getSpritePreview(c.id));
    if (candidates.length === 0) {
      showToast('[INFO] Tất cả clip đang lọc đã có ảnh động 3D WebP (bấm biểu tượng máy ảnh trên thẻ để quay lại)');
      return;
    }
    batchCapturing = true;
    batchAbortRequested = false;
    if (recBtn) {
      recBtn.classList.add('is-recording');
      recBtn.innerHTML = `${ICON_STOP}<span>Dừng quay</span>`;
    }
    let done = 0;
    try {
      for (const clip of candidates) {
        if (batchAbortRequested || !isOpen) break;
        updateSpriteStatsBar(`Đang quay 3D thật (${done + 1}/${candidates.length}): ${clip.label}...`);
        previewClip(clip.id);
        const rec = await captureLiveSpriteSheetForClip(clip.id, {
          warmupMs: 280,
          durationMs: Math.min(1350, Math.max(850, clip.defaultDuration * 550)),
        });
        if (rec) {
          done++;
          patchSingleCardSpriteStage(clip.id);
        }
      }
      stopAllClips();
      if (done > 0) {
        showToast(`[PREVIEW 3D] Đã quay xong ${done} ảnh động WebP thật — rê chuột lên thẻ để xem!`);
      }
    } finally {
      batchCapturing = false;
      batchAbortRequested = false;
      if (recBtn) {
        recBtn.classList.remove('is-recording');
        recBtn.innerHTML = `${ICON_CAM}<span>Quay Preview 3D</span>`;
      }
      updateSpriteStatsBar();
    }
  });

  $('anim-lib-filters')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (!btn?.dataset.libGrp) return;
    libFilter = btn.dataset.libGrp as typeof libFilter;
    document.querySelectorAll<HTMLButtonElement>('#anim-lib-filters button').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderLibrary();
  });

  $('anim-trigger-seg')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (btn?.dataset.tt) setFormType(btn.dataset.tt as AnimTriggerType);
  });

  $('anim-f-clip')?.addEventListener('change', (e) => {
    const clip = getClipById((e.target as HTMLSelectElement).value);
    if (clip && !editingId) {
      setDuration(clip.defaultDuration);
      const loopEl = $('anim-f-loop') as HTMLInputElement | null;
      if (loopEl) loopEl.checked = Boolean(clip.recommendedLoop);
      const fxEl = $('anim-f-fx') as HTMLSelectElement | null;
      if (fxEl) fxEl.value = clip.defaultFx || 'none';
    }
  });
  $('anim-f-dur')?.addEventListener('input', (e) => {
    setDuration(Number((e.target as HTMLInputElement).value));
  });

  $('anim-btn-preview')?.addEventListener('click', () => {
    const b = readForm();
    if (b) runBinding(b, true);
    else previewClip(($('anim-f-clip') as HTMLSelectElement).value);
  });

  $('anim-btn-save')?.addEventListener('click', () => {
    const b = readForm();
    if (!b) {
      showToast('[WARN] Hãy chọn điều kiện kích hoạt hợp lệ');
      return;
    }
    const dup = getBindings().find(
      (x) =>
        x.id !== b.id &&
        x.triggerType === b.triggerType &&
        x.triggerKey === b.triggerKey &&
        x.phase === b.phase
    );
    if (dup) {
      // Một trigger chỉ giữ 1 gắn kết: thay thế bản cũ để tránh xung đột
      removeBinding(dup.id);
    }
    const wasEditing = Boolean(editingId);
    upsertBinding(b);
    resetForm();
    showToast(wasEditing ? '[SAVED] Đã cập nhật gắn kết' : dup ? '[SAVED] Đã thay thế gắn kết cũ cùng điều kiện' : '[SAVED] Đã tạo gắn kết mới');
    const first = $('anim-binding-list')?.querySelector(`[data-id="${CSS.escape(b.id)}"]`);
    first?.classList.add('flash');
  });

  $('anim-btn-cancel')?.addEventListener('click', () => resetForm());

  $('anim-filter')?.addEventListener('input', () => renderBindingList());
  $('anim-filter-type')?.addEventListener('change', () => renderBindingList());

  $('anim-binding-list')?.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const row = target.closest('.anim-bind-row') as HTMLElement | null;
    const actEl = target.closest('[data-act]') as HTMLElement | null;
    if (!row || !actEl) return;
    const id = row.dataset.id || '';
    const b = getBindings().find((x) => x.id === id);
    if (!b) return;
    const act = actEl.dataset.act;
    if (act === 'play') {
      runBinding(b, true);
    } else if (act === 'edit') {
      setTab('bind');
      loadIntoForm(b);
    } else if (act === 'del') {
      row.classList.add('removing');
      window.setTimeout(() => {
        removeBinding(id);
        if (editingId === id) resetForm();
      }, 220);
    }
  });
  $('anim-binding-list')?.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    if (input.dataset.act !== 'toggle') return;
    const row = input.closest('.anim-bind-row') as HTMLElement | null;
    if (row?.dataset.id) toggleBinding(row.dataset.id, input.checked);
  });

  $('anim-library-grid')?.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const card = target.closest('.anim-clip-card') as HTMLElement | null;
    const actEl = target.closest('[data-act]') as HTMLElement | null;
    if (!card || !actEl) return;
    const clipId = card.dataset.clip || '';
    if (actEl.dataset.act === 'run' || actEl.dataset.act === 'rec') {
      const forceRec = actEl.dataset.act === 'rec';
      previewClip(clipId);
      card.classList.remove('played');
      void card.offsetWidth;
      card.classList.add('played');
      if (!batchCapturing && (forceRec || !getSpritePreview(clipId))) {
        const clip = getClipById(clipId);
        updateSpriteStatsBar(`Đang thu preview 3D WebP: ${clip?.label || clipId}...`);
        void captureLiveSpriteSheetForClip(clipId, {
          warmupMs: 260,
          durationMs: Math.min(1300, Math.max(900, (clip?.defaultDuration || 2) * 520)),
        }).then((rec) => {
          if (rec) {
            patchSingleCardSpriteStage(clipId);
            showToast(
              `[3D WEBP] Đã lưu preview "${clip?.label || clipId}" (${Math.round(rec.sizeBytes / 1024)} KB) — rê chuột để xem động!`
            );
          } else {
            updateSpriteStatsBar();
          }
        });
      }
    } else if (actEl.dataset.act === 'bind') {
      const clip = getClipById(clipId);
      setTab('bind');
      resetForm();
      fillClipSelect(clipId);
      setDuration(clip?.defaultDuration ?? 1.5);
      const loopEl = $('anim-f-loop') as HTMLInputElement | null;
      if (loopEl) loopEl.checked = Boolean(clip?.recommendedLoop);
      const fxEl = $('anim-f-fx') as HTMLSelectElement | null;
      if (fxEl) fxEl.value = clip?.defaultFx || 'none';
      showToast('[INFO] Đã chọn hoạt ảnh - hãy chọn điều kiện kích hoạt rồi Lưu');
    }
  });

  $('anim-btn-export')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(exportBindingsJson());
      showToast('[COPIED] Đã sao chép JSON gắn kết vào clipboard');
    } catch {
      showToast('[ERROR] Không truy cập được clipboard');
    }
  });
  $('anim-btn-import')?.addEventListener('click', () => {
    const box = $('anim-import-box');
    if (box) box.style.display = box.style.display === 'none' ? '' : 'none';
    window.setTimeout(() => syncHitboxToRust(true), 30);
  });
  $('anim-btn-import-cancel')?.addEventListener('click', () => {
    const box = $('anim-import-box');
    if (box) box.style.display = 'none';
    window.setTimeout(() => syncHitboxToRust(true), 30);
  });
  $('anim-btn-import-apply')?.addEventListener('click', () => {
    const txt = ($('anim-import-text') as HTMLTextAreaElement).value;
    try {
      const n = importBindingsJson(txt);
      showToast(`[IMPORTED] Đã nạp ${n} gắn kết hợp lệ`);
      const box = $('anim-import-box');
      if (box) box.style.display = 'none';
    } catch (err) {
      showToast(`[ERROR] JSON không hợp lệ: ${String(err).slice(0, 80)}`);
    }
  });
  $('anim-btn-reset')?.addEventListener('click', () => {
    resetBindingsToDefault();
    resetForm();
    showToast('[RESET] Đã khôi phục bộ gắn kết mặc định');
  });

  onBindingsChanged(() => {
    if (!isOpen) return;
    renderBindingList();
    if (currentTab === 'library') renderLibrary();
    window.setTimeout(() => syncHitboxToRust(true), 30);
  });

  onAnimationFired((b, clip) => {
    const text = b
      ? `${TRIGGER_TYPE_LABEL[b.triggerType]} "${describeKey(b)}"${b.triggerType === 'tool' || b.triggerType === 'skill' ? ` (${PHASE_LABEL[b.phase]})` : ''} -> ${clip.label}`
      : `Xem thử -> ${clip.label}`;
    fireLog.unshift({ at: Date.now(), text, kind: b ? b.triggerType : 'preview' });
    if (fireLog.length > 40) fireLog.length = 40;
    if (isOpen && currentTab === 'log') renderLog();
    if (isOpen && currentTab === 'bind' && b) {
      const row = $('anim-binding-list')?.querySelector(`[data-id="${CSS.escape(b.id)}"]`);
      if (row) {
        row.classList.remove('flash');
        void (row as HTMLElement).offsetWidth;
        row.classList.add('flash');
      }
    }
  });
}
