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

let initialized = false;
let currentFilter: DockCfgFilter = 'all';
let currentSearchQuery = '';

function normSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function formatPlacementShort(p: DockPlacement): { text: string; cls: string } {
  if (p === 'left') return { text: 'Ngoài · Trái', cls: 'is-main' };
  if (p === 'right') return { text: 'Ngoài · Phải', cls: 'is-main' };
  if (p === 'hidden') return { text: 'Đang ẩn', cls: 'is-hidden' };
  if (p.startsWith('group:')) {
    const pid = p.slice(6);
    const label = PARENT_LABEL_MAP.get(pid) || pid;
    return { text: `Con: ${label}`, cls: 'is-child' };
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

export function initDockConfigUi(onAfterChange?: () => void): void {
  if (initialized) return;
  const listEl = document.getElementById('studio-dock-config-list');
  if (!listEl) return;
  initialized = true;

  const summaryBadge = document.getElementById('studio-dock-cfg-summary');
  const resetBtn = document.getElementById('btn-cfg-dock-reset');
  const searchInput = document.getElementById('input-cfg-dock-search') as HTMLInputElement | null;
  const presetBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-dock-preset]')
  );
  const detailsEl = document.getElementById('studio-dock-config-details') as HTMLDetailsElement | null;
  const filterBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#studio-dock-cfg-filters [data-dock-cfg-filter]')
  );

  const render = (cfg: DockLayoutConfig) => {
    let mainCount = 0;
    let groupCount = 0;
    let hiddenCount = 0;
    const childCountByParent = new Map<string, number>();

    for (const item of DOCK_ITEMS_CATALOG) {
      const p = cfg.placements[item.id];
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
      btn.classList.toggle('active', btn.dataset.dockCfgFilter === currentFilter);
    });

    // Determine which parent groups are currently visible on the main dock (so items can be assigned under them)
    const activeParents = DOCK_PARENT_OPTIONS.filter((opt) => {
      const place = cfg.placements[opt.id];
      return place === 'left' || place === 'right';
    });

    listEl.innerHTML = '';

    // Group order visually: Left -> Right -> Children -> Hidden, preserving cfg.order within each bucket
    const bucketRank = (p: DockPlacement): number => {
      if (p === 'left') return 0;
      if (p === 'right') return 1;
      if (p.startsWith('group:')) return 2;
      return 3;
    };

    const sortedIds = [...cfg.order].sort((a, b) => {
      const ra = bucketRank(cfg.placements[a]);
      const rb = bucketRank(cfg.placements[b]);
      if (ra !== rb) return ra - rb;
      return cfg.order.indexOf(a) - cfg.order.indexOf(b);
    });

    let renderedCount = 0;
    const normQ = normSearch(currentSearchQuery);
    for (const id of sortedIds) {
      const meta = META_BY_ID.get(id);
      if (!meta) continue;
      const placement = cfg.placements[id];
      if (!matchesFilter(placement, currentFilter)) continue;
      if (normQ) {
        const hay = normSearch(`${meta.label} ${meta.shortCaption} ${meta.tooltip} ${meta.id}`);
        if (!normQ.split(/\s+/).every((w) => hay.includes(w))) continue;
      }

      // Compute sibling bounds for Up/Down disabled state
      const siblings = cfg.order.filter((sid) => cfg.placements[sid] === placement);
      const posInSib = siblings.indexOf(id);

      const row = document.createElement('div');
      row.className = 'studio-dock-cfg-row';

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

      controls.append(select, btnUp, btnDown);
      row.append(info, controls);
      listEl.appendChild(row);
      renderedCount++;
    }

    if (renderedCount === 0) {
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
