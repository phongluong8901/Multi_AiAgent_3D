import {
  applyDockLayoutPreset,
  DOCK_ITEMS_CATALOG,
  DOCK_PARENT_OPTIONS,
  DockLayoutConfig,
  DockLayoutPresetId,
  DockPlacement,
  loadDockLayoutConfig,
  moveDockItemOrder,
  onDockLayoutChanged,
  resetDockLayoutConfig,
  setDockItemPlacement,
} from './organizeDock';

type DockCfgFilter = 'all' | 'main' | 'group' | 'hidden';

const PARENT_LABEL_MAP = new Map<string, string>(DOCK_PARENT_OPTIONS.map((p) => [p.id, p.label]));
const META_BY_ID = new Map(DOCK_ITEMS_CATALOG.map((item) => [item.id, item]));

const EYE_ON_SVG =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
const EYE_OFF_SVG =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.8 21.8 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a21.8 21.8 0 0 1-3.17 4.49"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';

let initialized = false;
let currentFilter: DockCfgFilter = 'all';
let currentSearchQuery = '';
const lastVisiblePlacement = new Map<string, DockPlacement>();

function normSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function formatPlacementShort(p: DockPlacement): { text: string; cls: string } {
  if (p === 'left') return { text: 'Cánh Trái', cls: 'is-main' };
  if (p === 'right') return { text: 'Cánh Phải', cls: 'is-main' };
  if (p === 'hidden') return { text: 'Đang ẩn', cls: 'is-hidden' };
  if (p.startsWith('group:')) {
    const pid = p.slice(6);
    const label = PARENT_LABEL_MAP.get(pid) || pid;
    return { text: `Trong: ${label}`, cls: 'is-child' };
  }
  return { text: p, cls: '' };
}

function matchesFilter(p: DockPlacement, filter: DockCfgFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'main') return p === 'left' || p === 'right';
  if (filter === 'group') return p.startsWith('group:');
  if (filter === 'hidden') return p === 'hidden';
  return true;
}

function bucketRank(p: DockPlacement): number {
  if (p === 'left') return 0;
  if (p === 'right') return 1;
  if (p.startsWith('group:')) return 2;
  return 3;
}

const BUCKET_TITLES: Record<number, string> = {
  0: 'Ngoài Dock · Cánh Trái',
  1: 'Ngoài Dock · Cánh Phải',
  2: 'Gom Trong Menu Con',
  3: 'Đang Ẩn Khỏi Dock',
};

export function initDockConfigUi(onAfterChange?: () => void): void {
  if (initialized) return;
  const listEl = document.getElementById('studio-dock-config-list');
  if (!listEl) return;
  initialized = true;

  const summaryBadge = document.getElementById('studio-dock-cfg-summary');
  const previewEl = document.getElementById('studio-dock-live-preview');
  const resetBtn = document.getElementById('btn-cfg-dock-reset');
  const searchInput = document.getElementById('input-cfg-dock-search') as HTMLInputElement | null;
  const presetBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-dock-preset]')
  );
  const detailsEl = document.getElementById('studio-dock-config-details') as HTMLDetailsElement | null;
  const filterBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#studio-dock-cfg-filters [data-dock-cfg-filter]')
  );

  const jumpToItem = (id: string) => {
    if (currentFilter !== 'all' || currentSearchQuery) {
      currentFilter = 'all';
      currentSearchQuery = '';
      if (searchInput) searchInput.value = '';
      render(loadDockLayoutConfig());
    }
    const targetRow = listEl.querySelector<HTMLElement>(`[data-dock-row-id="${CSS.escape(id)}"]`);
    if (targetRow) {
      targetRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetRow.classList.remove('is-flash');
      void targetRow.offsetWidth;
      targetRow.classList.add('is-flash');
      window.setTimeout(() => targetRow.classList.remove('is-flash'), 1200);
    }
  };

  const renderPreview = (cfg: DockLayoutConfig, childCountByParent: Map<string, number>) => {
    if (!previewEl) return;
    previewEl.innerHTML = '';

    const leftWing = document.createElement('div');
    leftWing.className = 'stg-dock-wing';
    const rightWing = document.createElement('div');
    rightWing.className = 'stg-dock-wing';

    for (const id of cfg.order) {
      const meta = META_BY_ID.get(id);
      if (!meta) continue;
      const p = cfg.placements[id];
      if (p !== 'left' && p !== 'right') continue;
      const kids = childCountByParent.get(id) || 0;
      if (meta.isGroupFolder && kids === 0) continue;

      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `stg-dock-chip${kids > 0 ? ' is-folder' : ''}`;
      chip.title = `${meta.label}${kids > 0 ? ` (chứa ${kids} nút con)` : ''} · Bấm để nhảy tới cấu hình`;
      chip.textContent = meta.shortCaption;
      if (kids > 0) {
        const cnt = document.createElement('span');
        cnt.className = 'stg-dock-chip-cnt';
        cnt.textContent = String(kids);
        chip.appendChild(cnt);
      }
      chip.addEventListener('click', () => jumpToItem(id));
      (p === 'left' ? leftWing : rightWing).appendChild(chip);
    }

    const orb = document.createElement('span');
    orb.className = 'stg-dock-orb';
    orb.title = 'Nút trung tâm mở / thu gọn Thanh Dock';
    orb.textContent = 'AI';

    previewEl.append(leftWing, orb, rightWing);
  };

  const render = (cfg: DockLayoutConfig) => {
    let mainCount = 0;
    let groupCount = 0;
    let hiddenCount = 0;
    const childCountByParent = new Map<string, number>();

    for (const item of DOCK_ITEMS_CATALOG) {
      const p = cfg.placements[item.id];
      if (p !== 'hidden') {
        lastVisiblePlacement.set(item.id, p);
      }
      if (p === 'left' || p === 'right') mainCount++;
      else if (p === 'hidden') hiddenCount++;
      else if (p.startsWith('group:')) {
        groupCount++;
        const pid = p.slice(6);
        childCountByParent.set(pid, (childCountByParent.get(pid) || 0) + 1);
      }
    }

    if (summaryBadge) {
      summaryBadge.textContent = `${mainCount} ngoài · ${groupCount} con · ${hiddenCount} ẩn`;
    }

    filterBtns.forEach((btn) => {
      const f = btn.dataset.dockCfgFilter as DockCfgFilter | undefined;
      btn.classList.toggle('active', f === currentFilter);
      if (f === 'all') btn.textContent = `Tất cả (${DOCK_ITEMS_CATALOG.length})`;
      else if (f === 'main') btn.textContent = `Ngoài Dock (${mainCount})`;
      else if (f === 'group') btn.textContent = `Menu con (${groupCount})`;
      else if (f === 'hidden') btn.textContent = `Đang ẩn (${hiddenCount})`;
    });

    renderPreview(cfg, childCountByParent);

    const activeParents = DOCK_PARENT_OPTIONS.filter((opt) => {
      const place = cfg.placements[opt.id];
      return place === 'left' || place === 'right';
    });

    listEl.innerHTML = '';

    const sortedIds = [...cfg.order].sort((a, b) => {
      const ra = bucketRank(cfg.placements[a]);
      const rb = bucketRank(cfg.placements[b]);
      if (ra !== rb) return ra - rb;
      return cfg.order.indexOf(a) - cfg.order.indexOf(b);
    });

    const normQ = normSearch(currentSearchQuery);
    const filteredIds = sortedIds.filter((id) => {
      const meta = META_BY_ID.get(id);
      if (!meta) return false;
      if (!matchesFilter(cfg.placements[id], currentFilter)) return false;
      if (normQ) {
        const hay = normSearch(`${meta.label} ${meta.shortCaption} ${meta.tooltip} ${meta.id}`);
        if (!normQ.split(/\s+/).every((w) => hay.includes(w))) return false;
      }
      return true;
    });

    let lastBucket = -1;
    const bucketCounts = new Map<number, number>();
    filteredIds.forEach((id) => {
      const b = bucketRank(cfg.placements[id]);
      bucketCounts.set(b, (bucketCounts.get(b) || 0) + 1);
    });

    for (const id of filteredIds) {
      const meta = META_BY_ID.get(id)!;
      const placement = cfg.placements[id];
      const bRank = bucketRank(placement);

      if (bRank !== lastBucket) {
        lastBucket = bRank;
        const hdr = document.createElement('div');
        hdr.className = 'stg-dock-group-hdr';
        hdr.innerHTML = `<span>${BUCKET_TITLES[bRank] || ''}</span><span>${bucketCounts.get(bRank) || 0}</span>`;
        listEl.appendChild(hdr);
      }

      const siblings = cfg.order.filter((sid) => cfg.placements[sid] === placement);
      const posInSib = siblings.indexOf(id);

      const row = document.createElement('div');
      row.className = `studio-dock-cfg-row${placement === 'hidden' ? ' is-hidden-row' : ''}`;
      row.dataset.dockRowId = id;

      const info = document.createElement('div');
      info.className = 'studio-dock-cfg-info';

      const nameEl = document.createElement('div');
      nameEl.className = 'studio-dock-cfg-name';
      nameEl.textContent = meta.label;

      const metaLine = document.createElement('div');
      metaLine.className = 'studio-dock-cfg-meta';
      const badgeInfo = formatPlacementShort(placement);
      const pill = document.createElement('span');
      pill.className = `studio-dock-cfg-pill ${badgeInfo.cls}`;
      pill.textContent = badgeInfo.text;
      metaLine.appendChild(pill);

      const hostedCount = childCountByParent.get(id) || 0;
      if (hostedCount > 0) {
        const hostPill = document.createElement('span');
        hostPill.className = 'studio-dock-cfg-pill is-parent';
        hostPill.textContent = `Chứa ${hostedCount} nút con`;
        metaLine.appendChild(hostPill);
      } else if (meta.isGroupFolder && (placement === 'left' || placement === 'right')) {
        const emptyPill = document.createElement('span');
        emptyPill.className = 'studio-dock-cfg-pill is-hidden';
        emptyPill.textContent = 'Trống (tự ẩn)';
        metaLine.appendChild(emptyPill);
      }

      info.append(nameEl, metaLine);

      const controls = document.createElement('div');
      controls.className = 'studio-dock-cfg-controls';

      const isVisible = placement !== 'hidden';
      const eyeBtn = document.createElement('button');
      eyeBtn.type = 'button';
      eyeBtn.className = `icon-btn-tiny studio-dock-cfg-eye${isVisible ? ' is-visible' : ''}`;
      eyeBtn.disabled = Boolean(meta.lockedVisible);
      eyeBtn.title = meta.lockedVisible
        ? 'Nút hệ thống luôn hiển thị ngoài Dock'
        : isVisible
          ? 'Ẩn nhanh khỏi Thanh Dock'
          : 'Hiện lại trên Thanh Dock';
      eyeBtn.innerHTML = isVisible ? EYE_ON_SVG : EYE_OFF_SVG;
      eyeBtn.addEventListener('click', () => {
        if (meta.lockedVisible) return;
        if (placement !== 'hidden') {
          lastVisiblePlacement.set(id, placement);
          setDockItemPlacement(id, 'hidden');
        } else {
          const restore =
            lastVisiblePlacement.get(id) ||
            (meta.defaultPlacement !== 'hidden' ? meta.defaultPlacement : 'right');
          setDockItemPlacement(id, restore);
        }
        onAfterChange?.();
      });

      const select = document.createElement('select');
      select.className = 'studio-input studio-dock-cfg-select';
      select.setAttribute('aria-label', `Vị trí của ${meta.label}`);

      const addOpt = (val: DockPlacement, text: string) => {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = text;
        if (val === placement) opt.selected = true;
        select.appendChild(opt);
      };

      addOpt('left', 'Ngoài Dock (Trái)');
      addOpt('right', 'Ngoài Dock (Phải)');

      if (!meta.lockedVisible && !meta.isGroupFolder) {
        for (const parent of activeParents) {
          if (parent.id === meta.id) continue;
          addOpt(`group:${parent.id}`, `Con: ${parent.label}`);
        }
      }

      if (!meta.lockedVisible) {
        addOpt('hidden', 'Ẩn khỏi Dock');
      }

      select.addEventListener('change', () => {
        setDockItemPlacement(id, select.value as DockPlacement);
        onAfterChange?.();
      });

      const btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.className = 'icon-btn-tiny studio-dock-cfg-move';
      btnUp.title = 'Đưa lên trước trong nhóm hiện tại';
      btnUp.disabled = posInSib <= 0;
      btnUp.innerHTML =
        '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>';
      btnUp.addEventListener('click', () => {
        moveDockItemOrder(id, -1);
        onAfterChange?.();
      });

      const btnDown = document.createElement('button');
      btnDown.type = 'button';
      btnDown.className = 'icon-btn-tiny studio-dock-cfg-move';
      btnDown.title = 'Đưa xuống sau trong nhóm hiện tại';
      btnDown.disabled = posInSib < 0 || posInSib >= siblings.length - 1;
      btnDown.innerHTML =
        '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>';
      btnDown.addEventListener('click', () => {
        moveDockItemOrder(id, 1);
        onAfterChange?.();
      });

      controls.append(eyeBtn, select, btnUp, btnDown);
      row.append(info, controls);
      listEl.appendChild(row);
    }

    if (filteredIds.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'studio-dock-cfg-empty';
      empty.textContent = 'Không có nút nào thuộc nhóm lọc này.';
      listEl.appendChild(empty);
    }
  };

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.dockCfgFilter as DockCfgFilter;
      if (!next) return;
      currentFilter = next;
      render(loadDockLayoutConfig());
    });
  });

  resetBtn?.addEventListener('click', () => {
    resetDockLayoutConfig();
    onAfterChange?.();
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.dockPreset as DockLayoutPresetId | undefined;
      if (pid === 'minimal' || pid === 'study' || pid === 'full') {
        applyDockLayoutPreset(pid);
        onAfterChange?.();
      }
    });
  });

  searchInput?.addEventListener('input', () => {
    currentSearchQuery = searchInput.value || '';
    render(loadDockLayoutConfig());
  });

  detailsEl?.addEventListener('toggle', () => {
    onAfterChange?.();
  });

  onDockLayoutChanged((cfg) => {
    render(cfg);
  });

  render(loadDockLayoutConfig());
}
