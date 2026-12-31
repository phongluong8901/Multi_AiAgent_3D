export type DockParentGroupId = 'studio' | 'study' | 'games' | 'character-group' | 'chat';
export type DockPlacement = 'left' | 'right' | `group:${DockParentGroupId}` | 'hidden';

export interface DockItemMeta {
  id: string;
  label: string;
  shortCaption: string;
  tooltip: string;
  defaultPlacement: DockPlacement;
  isGroupFolder?: boolean;
  canBeParent?: boolean;
  lockedVisible?: boolean;
}

export interface DockLayoutConfig {
  placements: Record<string, DockPlacement>;
  order: string[];
}

export const DOCK_PARENT_OPTIONS: ReadonlyArray<{ id: DockParentGroupId; label: string }> = [
  { id: 'studio', label: 'Cài đặt & Công cụ' },
  { id: 'character-group', label: 'Nhân vật' },
  { id: 'study', label: 'Học' },
  { id: 'games', label: 'Trò chơi' },
  { id: 'chat', label: 'Chat' },
];

export const DOCK_ITEMS_CATALOG: ReadonlyArray<DockItemMeta> = [
  {
    id: 'chat',
    label: 'Chat nhanh',
    shortCaption: 'Chat',
    tooltip: 'Chat nhanh',
    defaultPlacement: 'left',
    canBeParent: true,
  },
  {
    id: 'studio',
    label: 'Cài đặt & Công cụ',
    shortCaption: 'Cài đặt',
    tooltip: 'Cài đặt hệ thống & công cụ',
    defaultPlacement: 'left',
    canBeParent: true,
    lockedVisible: true,
  },
  {
    id: 'study',
    label: 'Nhóm Học (Thư mục)',
    shortCaption: 'Học',
    tooltip: 'Học',
    defaultPlacement: 'left',
    isGroupFolder: true,
    canBeParent: true,
  },
  {
    id: 'ocr',
    label: 'OCR Dịch nhanh',
    shortCaption: 'OCR Dịch',
    tooltip: 'OCR Dịch nhanh (Chỉ & Ấn vào chữ · Alt+Q)',
    defaultPlacement: 'left',
  },
  {
    id: 'calendar',
    label: 'Lịch Âm Dương & Lịch Hẹn',
    shortCaption: 'Lịch',
    tooltip: 'Lịch Vạn Niên (Âm/Dương, Tuần) & Hẹn Lịch Nhắc Liên Tục',
    defaultPlacement: 'left',
  },
  {
    id: 'character-group',
    label: 'Nhóm Nhân vật (Thư mục)',
    shortCaption: 'Nhân vật',
    tooltip: 'Nhân vật (Phụ kiện & Bánh xe, Đầu vịt, Hoạt ảnh, Skin & Cấu hình)',
    defaultPlacement: 'right',
    isGroupFolder: true,
    canBeParent: true,
  },
  {
    id: 'map',
    label: 'Bản đồ 3D',
    shortCaption: 'Bản đồ',
    tooltip: 'Bản đồ 2D / 3D Buildings & Vịt Xâm Nhập',
    defaultPlacement: 'right',
  },
  {
    id: 'rocket-sim',
    label: 'Mô phỏng tên lửa',
    shortCaption: 'Tên lửa',
    tooltip: 'Mô phỏng tên lửa — Multi-Physics 3D Core (Rapier3D + Bevy)',
    defaultPlacement: 'right',
  },
  {
    id: 'skyduck',
    label: 'SkyDuck',
    shortCaption: 'SkyDuck',
    tooltip: 'SkyDuck — Trợ lý màn hình',
    defaultPlacement: 'right',
  },
  {
    id: 'edge-peek',
    label: 'Nép mép màn hình',
    shortCaption: 'Nép mép',
    tooltip: 'Nép mép màn hình (Alt+W)',
    defaultPlacement: 'right',
  },
  {
    id: 'games',
    label: 'Nhóm Trò chơi (Thư mục)',
    shortCaption: 'Trò chơi',
    tooltip: 'Trò chơi',
    defaultPlacement: 'right',
    isGroupFolder: true,
    canBeParent: true,
  },
  {
    id: 'accessories',
    label: 'Phụ kiện 3D & Bánh xe Patin',
    shortCaption: 'Phụ kiện',
    tooltip: 'Tủ Phụ Kiện 3D & Bánh Xe Patin (Bật/Tắt Đầu · Lưng · Chân)',
    defaultPlacement: 'group:character-group',
  },
  {
    id: 'head-avatar',
    label: 'Đầu vịt 3D (Lip-Sync)',
    shortCaption: 'Đầu vịt',
    tooltip: 'Đầu Vịt Tròn 3D · Lip-Sync, Biểu Cảm & Xuất Button App',
    defaultPlacement: 'group:character-group',
  },
  {
    id: 'anim',
    label: 'Quản lý Hoạt ảnh',
    shortCaption: 'Hoạt ảnh',
    tooltip: 'Quản lý hoạt ảnh & hành động 3D',
    defaultPlacement: 'group:character-group',
  },
  {
    id: 'character',
    label: 'Skin & Cấu hình 3D',
    shortCaption: 'Skin & 3D',
    tooltip: 'Chọn Nhân vật 3D, VRM, Màu Skin & Cấu hình Vật lý / Tự động',
    defaultPlacement: 'group:character-group',
  },
  {
    id: 'rollers',
    label: 'Nút nhanh Bánh xe Patin',
    shortCaption: 'Bánh xe',
    tooltip: 'Bật / Tắt nhanh Bánh Xe Patin 3D',
    defaultPlacement: 'hidden',
  },
  {
    id: 'pc-control',
    label: 'Điều khiển Máy tính',
    shortCaption: 'Máy tính',
    tooltip: 'Điều khiển máy tính & Màn hình Mini',
    defaultPlacement: 'group:studio',
  },
  {
    id: 'left',
    label: 'Dashboard Hệ thống',
    shortCaption: 'Dashboard',
    tooltip: 'Dashboard tài nguyên hệ thống',
    defaultPlacement: 'group:studio',
  },
  {
    id: 'storage',
    label: 'Quản lý Bộ nhớ',
    shortCaption: 'Bộ nhớ',
    tooltip: 'Quản lý bộ nhớ & dọn file phình',
    defaultPlacement: 'group:studio',
  },
  {
    id: 'slam',
    label: 'SLAM Huấn luyện',
    shortCaption: 'SLAM',
    tooltip: 'SLAM — Vẽ bản đồ & Tìm đồ ăn',
    defaultPlacement: 'group:studio',
  },
  {
    id: 'live-web',
    label: 'Live Web Studio',
    shortCaption: 'Live Web',
    tooltip: 'Live Web Studio',
    defaultPlacement: 'group:studio',
  },
  {
    id: 'english',
    label: 'Học Tiếng Anh',
    shortCaption: 'Tiếng Anh',
    tooltip: 'Học Tiếng Anh',
    defaultPlacement: 'group:study',
  },
  {
    id: 'master-math',
    label: 'Master Math (Toán)',
    shortCaption: 'Toán',
    tooltip: 'Master Math — Toán học 12 năm',
    defaultPlacement: 'group:study',
  },
  {
    id: 'books',
    label: 'Sách & Sách nói',
    shortCaption: 'Sách & Nói',
    tooltip: 'Sách & Sách nói',
    defaultPlacement: 'group:study',
  },
  {
    id: 'tarot',
    label: 'Bói Tarot & Tử vi',
    shortCaption: 'Tarot',
    tooltip: 'Tarot',
    defaultPlacement: 'group:games',
  },
  {
    id: 'p2p',
    label: 'Đấu hai máy (P2P)',
    shortCaption: 'Đấu đôi',
    tooltip: 'Đấu hai máy P2P',
    defaultPlacement: 'group:games',
  },
  {
    id: 'wheel',
    label: 'Vòng quay may mắn',
    shortCaption: 'Vòng quay',
    tooltip: 'Vòng quay may mắn',
    defaultPlacement: 'group:games',
  },
];

const STORAGE_KEY = 'mate_dock_layout_v3';
const META_BY_ID = new Map<string, DockItemMeta>(DOCK_ITEMS_CATALOG.map((m) => [m.id, m]));
const VALID_PARENT_IDS = new Set<string>(DOCK_PARENT_OPTIONS.map((p) => p.id));

function isValidPlacement(val: unknown): val is DockPlacement {
  if (val === 'left' || val === 'right' || val === 'hidden') return true;
  if (typeof val === 'string' && val.startsWith('group:')) {
    return VALID_PARENT_IDS.has(val.slice(6));
  }
  return false;
}

export function getDefaultDockLayoutConfig(): DockLayoutConfig {
  const placements: Record<string, DockPlacement> = {};
  const order: string[] = [];
  for (const item of DOCK_ITEMS_CATALOG) {
    placements[item.id] = item.defaultPlacement;
    order.push(item.id);
  }
  return { placements, order };
}

export function sanitizeDockLayoutConfig(raw?: Partial<DockLayoutConfig> | null): DockLayoutConfig {
  const def = getDefaultDockLayoutConfig();
  const placements: Record<string, DockPlacement> = { ...def.placements };

  if (raw?.placements && typeof raw.placements === 'object') {
    for (const item of DOCK_ITEMS_CATALOG) {
      const candidate = raw.placements[item.id];
      if (isValidPlacement(candidate)) {
        placements[item.id] = candidate;
      }
    }
  }

  // Enforce structural constraints:
  // 1. lockedVisible (studio) must stay on left or right so Settings is always reachable
  for (const item of DOCK_ITEMS_CATALOG) {
    if (item.lockedVisible) {
      if (placements[item.id] !== 'left' && placements[item.id] !== 'right') {
        placements[item.id] = item.defaultPlacement;
      }
    }
    // 2. Pure folder containers (study, games) cannot be nested inside another group
    if (item.isGroupFolder && placements[item.id].startsWith('group:')) {
      placements[item.id] = item.defaultPlacement;
    }
    // 3. No button can be its own parent
    if (placements[item.id] === `group:${item.id}`) {
      placements[item.id] = 'left';
    }
  }

  // 4. Any child pointing to a parent that is NOT directly on the main dock (left/right)
  //    falls back to group:studio so no button is accidentally orphaned.
  for (const item of DOCK_ITEMS_CATALOG) {
    const p = placements[item.id];
    if (p.startsWith('group:')) {
      const parentId = p.slice(6);
      const parentPlace = placements[parentId];
      if (parentPlace !== 'left' && parentPlace !== 'right') {
        placements[item.id] = 'group:studio';
      }
    }
  }

  // Build deduplicated order containing all catalog items
  const seen = new Set<string>();
  const order: string[] = [];
  if (Array.isArray(raw?.order)) {
    for (const id of raw.order) {
      if (typeof id === 'string' && META_BY_ID.has(id) && !seen.has(id)) {
        seen.add(id);
        order.push(id);
      }
    }
  }
  const addSkyDuck = !seen.has('skyduck') && !isValidPlacement(raw?.placements?.skyduck);
  for (const item of DOCK_ITEMS_CATALOG) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      order.push(item.id);
    }
  }

  // Older layouts append new buttons at the end. Keep the existing order around the rocket.
  if (addSkyDuck) {
    const side = placements['rocket-sim'];
    if (side === 'left' || side === 'right') {
      placements.skyduck = side;
      order.splice(order.indexOf('skyduck'), 1);
      order.splice(order.indexOf('rocket-sim') + 1, 0, 'skyduck');
    }
  }

  return { placements, order };
}

export function loadDockLayoutConfig(): DockLayoutConfig {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (!text) return getDefaultDockLayoutConfig();
    const parsed = JSON.parse(text) as Partial<DockLayoutConfig>;
    return sanitizeDockLayoutConfig(parsed);
  } catch {
    return getDefaultDockLayoutConfig();
  }
}

let activeApplyFn: ((cfg: DockLayoutConfig) => void) | null = null;
const changeListeners = new Set<(cfg: DockLayoutConfig) => void>();

export function onDockLayoutChanged(listener: (cfg: DockLayoutConfig) => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

export function saveDockLayoutConfig(cfg: DockLayoutConfig): DockLayoutConfig {
  const clean = sanitizeDockLayoutConfig(cfg);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
  activeApplyFn?.(clean);
  changeListeners.forEach((fn) => fn(clean));
  return clean;
}

export function setDockItemPlacement(itemId: string, placement: DockPlacement): DockLayoutConfig {
  const cur = loadDockLayoutConfig();
  cur.placements[itemId] = placement;
  return saveDockLayoutConfig(cur);
}

export function moveDockItemOrder(itemId: string, delta: -1 | 1): DockLayoutConfig {
  const cur = loadDockLayoutConfig();
  const targetPlacement = cur.placements[itemId];
  // Reorder among siblings that share the exact same placement
  const siblingIndices: number[] = [];
  cur.order.forEach((id, idx) => {
    if (cur.placements[id] === targetPlacement) siblingIndices.push(idx);
  });
  const posInSiblings = siblingIndices.findIndex((idx) => cur.order[idx] === itemId);
  if (posInSiblings < 0) return cur;
  const swapPos = posInSiblings + delta;
  if (swapPos < 0 || swapPos >= siblingIndices.length) return cur;
  const iA = siblingIndices[posInSiblings];
  const iB = siblingIndices[swapPos];
  const tmp = cur.order[iA];
  cur.order[iA] = cur.order[iB];
  cur.order[iB] = tmp;
  return saveDockLayoutConfig(cur);
}

export type DockLayoutPresetId = 'minimal' | 'study' | 'full';

export function applyDockLayoutPreset(preset: DockLayoutPresetId): DockLayoutConfig {
  if (preset === 'full') {
    return resetDockLayoutConfig();
  }
  const base = getDefaultDockLayoutConfig();
  if (preset === 'minimal') {
    base.placements = {
      ...base.placements,
      chat: 'left',
      studio: 'left',
      ocr: 'left',
      calendar: 'group:studio',
      'character-group': 'right',
      study: 'right',
      games: 'right',
      accessories: 'group:character-group',
      'head-avatar': 'group:character-group',
      anim: 'group:character-group',
      character: 'group:character-group',
      rollers: 'hidden',
      'edge-peek': 'group:studio',
      map: 'group:studio',
      'pc-control': 'group:studio',
      left: 'group:studio',
      storage: 'group:studio',
      slam: 'group:studio',
      'rocket-sim': 'group:studio',
      'live-web': 'group:studio',
      english: 'group:study',
      'master-math': 'group:study',
      books: 'group:study',
      tarot: 'group:games',
      p2p: 'group:games',
      wheel: 'group:games',
    };
  } else if (preset === 'study') {
    base.placements = {
      ...base.placements,
      chat: 'left',
      studio: 'left',
      ocr: 'left',
      calendar: 'left',
      'head-avatar': 'group:studio',
      english: 'right',
      'master-math': 'right',
      books: 'right',
      'edge-peek': 'right',
      study: 'hidden',
      games: 'hidden',
      'character-group': 'hidden',
      accessories: 'group:studio',
      character: 'group:studio',
      map: 'group:studio',
      rollers: 'hidden',
      'pc-control': 'group:studio',
      left: 'group:studio',
      anim: 'group:studio',
      storage: 'group:studio',
      slam: 'group:studio',
      'rocket-sim': 'group:studio',
      'live-web': 'group:studio',
      tarot: 'group:studio',
      p2p: 'group:studio',
      wheel: 'group:studio',
    };
  }
  return saveDockLayoutConfig(base);
}

export function resetDockLayoutConfig(): DockLayoutConfig {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  const def = getDefaultDockLayoutConfig();
  activeApplyFn?.(def);
  changeListeners.forEach((fn) => fn(def));
  return def;
}

export function organizeDock(dock: HTMLElement, refresh: () => void, play: () => void) {
  if (dock.querySelector('.dock-extra')) return;
  const left = dock.querySelector<HTMLElement>('.dock-wing-left')!;
  const right = dock.querySelector<HTMLElement>('.dock-wing-right')!;

  const extra = document.createElement('div');
  extra.className = 'dock-extra';
  extra.id = 'dock-extra';
  extra.setAttribute('role', 'group');
  dock.append(extra);

  const hiddenPool = document.createElement('div');
  hiddenPool.className = 'dock-hidden-pool';
  hiddenPool.id = 'dock-hidden-pool';
  hiddenPool.hidden = true;
  dock.append(hiddenPool);

  const make = (title: string, shape: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dock-btn';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      shape +
      '</svg>';
    return b;
  };

  // Synthesized dock buttons not hardcoded in speechBubble.ts
  const wheel = make(
    'Vòng quay may mắn',
    '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M6 6l12 12M6 18L18 6"/>'
  );
  wheel.id = 'dock-btn-wheel';
  wheel.addEventListener('click', play);

  const study = make('Học', '<path d="M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-2v7"/>');
  study.id = 'dock-btn-study';

  const games = make(
    'Trò chơi',
    '<path d="M7 6h10q4 0 5 11-1 5-6-1H8q-5 6-6 1Q3 6 7 6zM6 11h4M8 9v4m7-1h.1m2.9-2h.1"/>'
  );
  games.id = 'dock-btn-games';

  const characterGroup = make(
    'Nhân vật',
    '<circle cx="12" cy="7.5" r="3.6"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/><path d="M18.5 7.5l1.8 1.2-1.8 1.2"/>'
  );
  characterGroup.id = 'dock-btn-character-group';

  const buttonMap = new Map<string, HTMLButtonElement>();
  const registerBtn = (id: string, el: HTMLButtonElement | null) => {
    if (!el) return;
    buttonMap.set(id, el);
  };
  for (const item of DOCK_ITEMS_CATALOG) {
    if (item.id === 'wheel') registerBtn('wheel', wheel);
    else if (item.id === 'study') registerBtn('study', study);
    else if (item.id === 'games') registerBtn('games', games);
    else if (item.id === 'character-group') registerBtn('character-group', characterGroup);
    else registerBtn(item.id, dock.querySelector<HTMLButtonElement>('#dock-btn-' + item.id));
  }

  // Keep edge-peek custom duck SVG
  const edge = buttonMap.get('edge-peek');
  if (edge) {
    edge.innerHTML = make(
      edge.title,
      '<path d="M21 3v18M2 12q5 2 7-1a5 5 0 1 1 9-3l2 2-3 1q2 9-7 9-7 0-8-8z" fill="#fcd34d" stroke="#d48115"/><circle cx="15" cy="7" r=".6" stroke="#182338"/>'
    ).innerHTML;
  }

  // Ensure every dock button has its tooltip + aria-label + caption span (shown only inside .dock-extra via CSS)
  for (const item of DOCK_ITEMS_CATALOG) {
    const btn = buttonMap.get(item.id);
    if (!btn) continue;
    btn.title = item.tooltip;
    btn.setAttribute('aria-label', item.tooltip);
    if (!btn.querySelector('.dock-caption')) {
      const caption = document.createElement('span');
      caption.className = 'dock-caption';
      caption.textContent = item.shortCaption;
      btn.append(caption);
    }
  }

  let selectedGroupId: string | null = null;
  let activeGroups = new Map<string, HTMLButtonElement[]>();

  function select(groupId: string | null) {
    selectedGroupId = groupId && (activeGroups.get(groupId)?.length || 0) > 0 ? groupId : null;

    for (const [id, btn] of buttonMap.entries()) {
      const hasChildren = (activeGroups.get(id)?.length || 0) > 0;
      if (hasChildren) {
        btn.setAttribute('aria-controls', extra.id);
        btn.setAttribute('aria-expanded', String(selectedGroupId === id));
      } else {
        btn.removeAttribute('aria-controls');
        btn.removeAttribute('aria-expanded');
      }
    }

    for (const [gid, children] of activeGroups.entries()) {
      for (const child of children) {
        child.hidden = gid !== selectedGroupId;
      }
    }

    extra.hidden = !selectedGroupId;
    if (selectedGroupId) {
      const parentBtn = buttonMap.get(selectedGroupId);
      if (parentBtn) {
        extra.setAttribute('aria-label', parentBtn.title || selectedGroupId);
        const center =
          parentBtn.offsetLeft +
          parentBtn.offsetWidth / 2 +
          (parentBtn.offsetParent === dock ? 0 : parentBtn.parentElement!.offsetLeft);
        extra.dataset.center = String(center);
      }
    }
    refresh();
  }

  // Single unified click delegation for parent group toggling & flyout closing
  for (const [id, btn] of buttonMap.entries()) {
    btn.addEventListener('click', () => {
      // If clicked button is currently inside the flyout, close flyout
      if (btn.parentElement === extra) {
        select(null);
        return;
      }
      // If clicked button is on a main wing and currently hosts children, toggle its flyout
      const children = activeGroups.get(id);
      if (children && children.length > 0) {
        select(selectedGroupId === id ? null : id);
      } else {
        select(null);
      }
    });
  }

  function applyLayout(cfg: DockLayoutConfig) {
    const leftBtns: HTMLButtonElement[] = [];
    const rightBtns: HTMLButtonElement[] = [];
    const hiddenBtns: HTMLButtonElement[] = [];
    const nextGroups = new Map<string, HTMLButtonElement[]>();

    // First collect children per parent group in configured order
    for (const id of cfg.order) {
      const btn = buttonMap.get(id);
      if (!btn) continue;
      const place = cfg.placements[id];
      if (place.startsWith('group:')) {
        const parentId = place.slice(6);
        const list = nextGroups.get(parentId) || [];
        list.push(btn);
        nextGroups.set(parentId, list);
      }
    }

    // Then collect left/right/hidden items in configured order
    for (const id of cfg.order) {
      const btn = buttonMap.get(id);
      const meta = META_BY_ID.get(id);
      if (!btn || !meta) continue;
      const place = cfg.placements[id];
      if (place === 'left' || place === 'right') {
        // Pure folder buttons (study/games) auto-hide if all their children were moved out
        if (meta.isGroupFolder && (nextGroups.get(id)?.length || 0) === 0) {
          btn.hidden = true;
          hiddenBtns.push(btn);
          continue;
        }
        btn.hidden = false;
        if (place === 'left') leftBtns.push(btn);
        else rightBtns.push(btn);
      } else if (place === 'hidden') {
        btn.hidden = true;
        hiddenBtns.push(btn);
      }
    }

    activeGroups = nextGroups;

    const extraBtns: HTMLButtonElement[] = [];
    for (const children of nextGroups.values()) {
      for (const child of children) {
        child.hidden = true;
        extraBtns.push(child);
      }
    }

    left.replaceChildren(...leftBtns);
    right.replaceChildren(...rightBtns);
    extra.replaceChildren(...extraBtns);
    hiddenPool.replaceChildren(...hiddenBtns);

    select(null);
  }

  activeApplyFn = applyLayout;
  applyLayout(loadDockLayoutConfig());

  new MutationObserver(() => {
    if (selectedGroupId && !dock.classList.contains('is-expanded')) select(null);
  }).observe(dock, { attributes: true, attributeFilter: ['class'] });
}
