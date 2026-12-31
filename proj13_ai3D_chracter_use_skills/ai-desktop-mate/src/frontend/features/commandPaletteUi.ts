import '../styles/command-palette.css';
import { appState } from '../../core/state';
import {
  ACCESSORY_CATALOG,
  clearAccessorySlot3D,
  isAccessoryEquipped,
  toggleAccessorySlot3D,
} from '../../characters/characterRig';
import { CLIP_CATALOG, playClip } from '../../core/animationBinder';
import { isFloatingHeadButtonVisible, toggleFloatingHeadButton } from './headAvatarStudioUi';
import { triggerRandomOutfitCombo } from './accessoriesModalUi';
import { toggleAllLiveWebEggsVisibility } from './liveWebEggUi';
import { triggerDesktopFlight, triggerClimbWindow } from '../../physics/physics';

export type CommandCategory = 'tool' | 'accessory' | 'action' | 'anim';

export interface CommandPaletteDeps {
  syncHitboxToRust: (immediate?: boolean) => void;
  speakMessage: (text: string) => void;
  openDockConfigTab?: () => void;
  toggleAppTheme?: () => void;
  toggleRollers?: () => void;
  onAccessoryChanged?: () => void;
  triggerFetchBall?: () => void;
}

interface PaletteEntry {
  id: string;
  title: string;
  subtitle: string;
  category: CommandCategory;
  keywords: string;
  badge?: () => { text: string; active?: boolean } | null;
  run: () => void;
}

const RECENT_STORAGE_KEY = 'mate_cmd_palette_recent_v1';
const MAX_RECENT = 6;

const CATEGORY_LABEL: Record<CommandCategory, string> = {
  tool: 'Công cụ & Cửa sổ',
  accessory: 'Phụ kiện 3D (Đầu · Lưng · Chân)',
  action: 'Hành động nhanh',
  anim: 'Hoạt ảnh 3D',
};

const ICON_SVG: Record<CommandCategory, string> = {
  tool: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect></svg>',
  accessory:
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.6 5.4L20.5 8l-4.3 4.2 1 6-5.2-2.8L6.8 18.2l1-6L3.5 8l5.9-.6z"></path></svg>',
  action:
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>',
  anim: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>',
};

let initialized = false;
let isOpen = false;
let activeFilter: 'all' | CommandCategory = 'all';
let selectedIndex = 0;
let filteredEntries: PaletteEntry[] = [];
let depsRef: CommandPaletteDeps | null = null;
let allEntries: PaletteEntry[] = [];

function normText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function loadRecentIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function pushRecentId(id: string): void {
  const cur = loadRecentIds().filter((x) => x !== id);
  cur.unshift(id);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(cur.slice(0, MAX_RECENT)));
  } catch {
    // ignore
  }
}

function clickDockButton(btnId: string): boolean {
  const el = document.getElementById(btnId) as HTMLButtonElement | null;
  if (!el) return false;
  el.click();
  return true;
}

function buildPaletteEntries(): PaletteEntry[] {
  const entries: PaletteEntry[] = [];

  // 1. Core Tools & Modals
  const toolSpecs: Array<{
    id: string;
    btnId?: string;
    title: string;
    subtitle: string;
    keywords: string;
    shortcut?: string;
    run?: () => void;
  }> = [
    {
      id: 'tool:ocr',
      btnId: 'dock-btn-ocr',
      title: 'OCR Dịch Nhanh (Chỉ & Ấn)',
      subtitle: 'Trỏ chuột vào chữ trên màn hình để dịch ngay bên cạnh',
      keywords: 'ocr dich man hinh translate chup anh',
      shortcut: 'Alt+Q',
    },
    {
      id: 'tool:calendar',
      btnId: 'dock-btn-calendar',
      title: 'Lịch Âm Dương & Hẹn Lịch Nhắc Nhở',
      subtitle: 'Xem lịch vạn niên âm dương, thứ tuần, giờ hoàng đạo & hẹn giờ nhắc liên tục',
      keywords: 'lich am duong van nien hen lich ghi chu nhac nho bao thuc ngay thang tuan',
    },
    {
      id: 'tool:accessories',
      btnId: 'dock-btn-accessories',
      title: 'Tủ Phụ Kiện 3D & Bánh Xe Patin',
      subtitle: 'Bật / tắt thủ công phụ kiện Đầu (Chong Chóng, Mũ, Kính), Lưng (Cánh Nhỏ) & Bánh Xe Patin',
      keywords: 'phu kien 3d canh nho chong chong tre banh xe patin tu do trang phuc',
    },
    {
      id: 'tool:head-avatar',
      btnId: 'dock-btn-head-avatar',
      title: 'Đầu Vịt Tròn 3D (Lip-Sync & Biểu Cảm)',
      subtitle: 'Tùy chỉnh đầu tròn 3D, xuất PNG/Sprite/Web Component nhúng app',
      keywords: 'dau vit tron 3d avatar lip sync bieu cam widget button',
    },
    {
      id: 'tool:anim',
      btnId: 'dock-btn-anim',
      title: 'Trung Tâm Hoạt Ảnh & Hành Động 3D',
      subtitle: 'Quản lý 108+ hoạt ảnh, diễn nhanh và gán sự kiện tự động',
      keywords: 'hoat anh animation hanh dong dien nhanh',
    },
    {
      id: 'tool:character',
      btnId: 'dock-btn-character',
      title: 'Nhân Vật, Skin & Phụ Kiện 3D',
      subtitle: 'Đổi MicroDuck, Orion, Jumper, VRM, màu skin, phụ kiện Đầu/Lưng/Chân',
      keywords: 'nhan vat skin phu kien trang phuc vrm vat ly cau hinh 3d',
    },
    {
      id: 'tool:storage',
      btnId: 'dock-btn-storage',
      title: 'Quản Lý Bộ Nhớ & Dọn File Phình',
      subtitle: 'Kiểm tra dung lượng cache, bản ghi, xóa file tạm nhẹ máy',
      keywords: 'bo nho dung luong don rac storage cache xoa file phinh',
    },
    {
      id: 'tool:books',
      btnId: 'dock-btn-books',
      title: 'Sách & Sách Nói (Book Studio)',
      subtitle: 'Đọc sách 8 chủ đề, nghe TTS Hoài My / Nam Minh, lưu tủ offline',
      keywords: 'sach noi doc sach audiobook tts thu vien hoc',
    },
    {
      id: 'tool:english',
      btnId: 'dock-btn-english',
      title: 'Học Tiếng Anh (English Coach)',
      subtitle: 'Từ vựng, luyện nói và phát âm cùng vịt',
      keywords: 'tieng anh english tu vung hoc',
    },
    {
      id: 'tool:master-math',
      btnId: 'dock-btn-master-math',
      title: 'Master Math (Toán Học 12 Năm)',
      subtitle: 'Đồ thị 3D, lộ trình toán và bài tập tương tác',
      keywords: 'toan hoc math do thi 3d hoc',
    },
    {
      id: 'tool:map',
      btnId: 'dock-btn-map',
      title: 'Bản Đồ 3D & Vịt Xâm Nhập Đường Phố',
      subtitle: 'Đi dạo 3D chống xuyên tường, đua checkpoint trên phố thật',
      keywords: 'ban do map 3d duong pho dua xe checkpoint',
    },
    {
      id: 'tool:studio',
      btnId: 'dock-btn-studio',
      title: 'Cài Đặt Hệ Thống & AI',
      subtitle: 'Giao diện Sáng/Tối, âm thanh, thời tiết, AI và cảnh báo',
      keywords: 'cai dat settings he thong theme sang toi ai',
    },
    {
      id: 'tool:dock-config',
      title: 'Cấu Hình Thanh Dock (Sắp Xếp Nút)',
      subtitle: 'Chọn nút hiện ngoài Dock, gom vào nhóm cha hoặc ẩn bớt',
      keywords: 'thanh dock cau hinh button sap xep an hien nhom',
      run: () => {
        depsRef?.openDockConfigTab?.();
      },
    },
    {
      id: 'tool:chat',
      btnId: 'dock-btn-chat',
      title: 'Chat Nhanh Với Vịt AI',
      subtitle: 'Mở khung trò chuyện nhanh trên màn hình',
      keywords: 'chat tro chuyen hoi dap ai',
    },
    {
      id: 'tool:edge-peek',
      btnId: 'dock-btn-edge-peek',
      title: 'Nép Mép Màn Hình (Tập Trung)',
      subtitle: 'Cho vịt nép gọn vào cạnh màn hình khi làm việc',
      keywords: 'nep mep an vit tap trung focus',
      shortcut: 'Alt+W',
    },
    {
      id: 'tool:live-web',
      btnId: 'dock-btn-live-web',
      title: 'Live Web Studio (Tạo Web App Trứng Bay)',
      subtitle: 'Tạo, xem và nhúng Đầu Vịt 3D vào các Live Web App',
      keywords: 'live web studio tao app trung web html',
    },
    {
      id: 'tool:pc-control',
      btnId: 'dock-btn-pc-control',
      title: 'Điều Khiển Máy Tính & Màn Hình Mini',
      subtitle: 'Thao tác nhanh cửa sổ, tiện ích PC và màn hình phụ',
      keywords: 'may tinh pc control man hinh mini cua so',
    },
    {
      id: 'tool:dashboard',
      btnId: 'dock-btn-left',
      title: 'Dashboard Tài Nguyên Hệ Thống',
      subtitle: 'Xem CPU, RAM, nhiệt độ và biểu đồ hệ thống',
      keywords: 'dashboard cpu ram tai nguyen he thong thong so',
    },
    {
      id: 'tool:slam',
      btnId: 'dock-btn-slam',
      title: 'SLAM Huấn Luyện & Tìm Đồ Ăn',
      subtitle: 'Vẽ bản đồ phòng và huấn luyện định vị 3D',
      keywords: 'slam huan luyen ban do tim do an',
    },
    {
      id: 'tool:rocket-sim',
      btnId: 'dock-btn-rocket-sim',
      title: 'Mô Phỏng Tên Lửa (Multi-Physics 3D Core)',
      subtitle: 'Mở studio mô phỏng vật lý chuẩn Rapier3D + Bevy (MicroDuck 4 Tên lửa, CFD, SPH, De Laval)',
      keywords: 'mo phong ten lua rocket physics core rapier bevy vit bay jetpack cfd sph',
    },
    {
      id: 'tool:skyduck',
      btnId: 'dock-btn-skyduck',
      title: 'SkyDuck',
      subtitle: 'Mở trợ lý màn hình SkyDuck trên Windows',
      keywords: 'skyduck sky duck tro ly man hinh windows',
    },
    {
      id: 'tool:tarot',
      btnId: 'dock-btn-tarot',
      title: 'Bói Tarot & Tử Vi',
      subtitle: 'Bốc thẻ Tarot hàng ngày cùng vịt',
      keywords: 'tarot boi tu vi tro choi game',
    },
    {
      id: 'tool:p2p',
      btnId: 'dock-btn-p2p',
      title: 'Đấu Trường Hai Máy (P2P)',
      subtitle: 'Kết nối hai máy tính để chơi và tương tác chéo',
      keywords: 'p2p dau doi hai may pk tro choi game',
    },
    {
      id: 'tool:wheel',
      btnId: 'dock-btn-wheel',
      title: 'Vòng Quay May Mắn',
      subtitle: 'Quay ngẫu nhiên chọn món ăn hoặc quyết định nhanh',
      keywords: 'vong quay may man wheel random tro choi game',
    },
  ];

  for (const t of toolSpecs) {
    entries.push({
      id: t.id,
      title: t.title,
      subtitle: t.subtitle,
      category: 'tool',
      keywords: t.keywords,
      badge: t.shortcut ? () => ({ text: t.shortcut! }) : undefined,
      run: () => {
        if (t.run) {
          t.run();
        } else if (t.btnId) {
          clickDockButton(t.btnId);
        }
      },
    });
  }

  // 2. Quick Actions
  entries.push(
    {
      id: 'act:rollers',
      title: 'Bật / Tắt Bánh Xe Patin 3D (Chân)',
      subtitle: 'Lắp hoặc tháo 4 bánh xe trượt Patin vật lý MuJoCo',
      category: 'accessory',
      keywords: 'patin banh xe truot roller skate chan phu kien',
      badge: () =>
        appState.microduckRollersMode
          ? { text: 'Đang bật', active: true }
          : { text: 'Slot Chân' },
      run: () => {
        if (depsRef?.toggleRollers) {
          depsRef.toggleRollers();
        } else {
          clickDockButton('dock-btn-rollers');
        }
      },
    },
    {
      id: 'act:air-swim',
      title: 'Bay chậm tự động',
      subtitle: 'Bay bằng chong chóng hoặc bốn tên lửa rồi hạ cánh',
      category: 'action',
      keywords: 'bay cham ten lua chong chong flight',
      run: () => {
        triggerDesktopFlight(true);
      },
    },
    {
      id: 'act:rocket-glide',
      title: 'Bay Jetpack Tuần Tra & Lượn Xuống',
      subtitle: 'Bay lên cao rồi vỗ Cánh Nhỏ / quay Chong Chóng Tre / bung dù hạ cánh',
      category: 'action',
      keywords: 'bay jetpack nhay du vo canh chong chong tuan tra',
      run: () => {
        triggerClimbWindow();
      },
    },
    {
      id: 'act:fetch-ball',
      title: 'Thả Bóng 3D (Nảy & Vịt Ngoạm Về)',
      subtitle: 'Thả quả bóng vật lý nảy quanh màn hình để vịt chạy ra ngoạm về',
      category: 'action',
      keywords: 'tha bong 3d ngoam bong fetch ball choi bong',
      run: () => {
        if (depsRef?.triggerFetchBall) {
          depsRef.triggerFetchBall();
        } else {
          playClip('fetch_ball_3d');
        }
      },
    },
    {
      id: 'act:toggle-live-eggs',
      title: 'Ẩn / Hiện Tất Cả Trứng Live Web 3D',
      subtitle: 'Bật hoặc ẩn nhanh toàn bộ trứng Web App bay theo vịt (không xóa app)',
      category: 'action',
      keywords: 'an hien trung live web egg all tat ca',
      run: () => {
        toggleAllLiveWebEggsVisibility();
      },
    },
    {
      id: 'act:float-head',
      title: 'Bật / Tắt Nút Đầu Vịt Tròn Nổi',
      subtitle: 'Ghim nút đầu vịt tròn 3D nổi trực tiếp trên màn hình',
      category: 'action',
      keywords: 'ghim nut dau vit tron noi floating avatar',
      badge: () => (isFloatingHeadButtonVisible() ? { text: 'Đang ghim', active: true } : null),
      run: () => {
        toggleFloatingHeadButton();
      },
    },
    {
      id: 'act:theme',
      title: 'Đổi Giao Diện Sáng / Tối',
      subtitle: 'Chuyển nhanh giữa Dark Mode và Light Mode toàn app',
      category: 'action',
      keywords: 'theme sang toi dark light giao dien mau nen',
      badge: () => ({
        text: document.body.classList.contains('app-theme-light') ? 'Đang Sáng' : 'Đang Tối',
      }),
      run: () => {
        depsRef?.toggleAppTheme?.();
      },
    },
    {
      id: 'act:random-outfit',
      title: 'Phối Phụ Kiện Ngẫu Nhiên Ngay (Random 3D)',
      subtitle: 'Tự phối ngẫu nhiên phụ kiện Đầu / Lưng / Patin theo cấu hình Tủ Phụ Kiện',
      category: 'accessory',
      keywords: 'random phoi do ngau nhien phu kien shuffle',
      run: () => {
        triggerRandomOutfitCombo(true);
      },
    },
    {
      id: 'act:clear-all-acc',
      title: 'Tháo Toàn Bộ Phụ Kiện 3D (Đầu & Lưng)',
      subtitle: 'Đưa vịt về trạng thái nguyên bản không mũ, kính hay cánh',
      category: 'accessory',
      keywords: 'thao phu kien go bo trang phuc mac dinh reset',
      run: () => {
        clearAccessorySlot3D('all', true);
        depsRef?.onAccessoryChanged?.();
      },
    }
  );

  // 3. All 3D Accessories (Head / Back / Feet / Weapon / Costume)
  for (const item of ACCESSORY_CATALOG) {
    if (item.id === 'none') continue;
    const slotText =
      item.slot === 'head'
        ? 'Slot Đầu'
        : item.slot === 'back'
          ? 'Slot Lưng'
          : item.slot === 'feet'
            ? 'Slot Chân'
            : item.slot === 'weapon'
              ? 'Slot Vũ Khí'
              : 'Bộ Trang Phục';
    entries.push({
      id: `acc:${item.id}`,
      title: `${item.shortLabel} (${slotText})`,
      subtitle: item.label,
      category: 'accessory',
      keywords: `${item.id} ${item.shortLabel} ${item.label} ${item.tag || ''} ${slotText} phu kien deo mac`,
      badge: () =>
        isAccessoryEquipped(item.id)
          ? { text: 'Đang đeo', active: true }
          : { text: slotText },
      run: () => {
        toggleAccessorySlot3D(item.id, true);
        depsRef?.onAccessoryChanged?.();
      },
    });
  }

  // 4. All 108+ 3D Animations from CLIP_CATALOG
  for (const clip of CLIP_CATALOG) {
    const dur = clip.defaultDuration || 3.5;
    entries.push({
      id: `anim:${clip.id}`,
      title: clip.label,
      subtitle: clip.description || `Chạy hoạt ảnh 3D (${dur}s)`,
      category: 'anim',
      keywords: `${clip.id} ${clip.label} ${clip.description || ''} ${clip.group} hoat anh clip`,
      badge: () => ({ text: `${dur}s` }),
      run: () => {
        playClip(clip.id);
      },
    });
  }

  return entries;
}

function scoreEntry(entry: PaletteEntry, query: string, recentIds: string[]): number {
  if (!query) {
    const recentIdx = recentIds.indexOf(entry.id);
    if (recentIdx >= 0) return 5000 - recentIdx * 100;
    if (entry.category === 'tool') return 200;
    if (entry.category === 'accessory') return 150;
    if (entry.category === 'action') return 140;
    return 50;
  }

  const tokens = query.split(/\s+/).filter(Boolean);
  const titleN = normText(entry.title);
  const subN = normText(entry.subtitle);
  const kwN = normText(entry.keywords);
  const hay = `${titleN} ${kwN} ${subN}`;

  for (const tok of tokens) {
    if (!hay.includes(tok)) return -1;
  }

  let score = 0;
  if (titleN === query) score += 1200;
  else if (titleN.startsWith(query)) score += 800;
  else if (titleN.includes(query)) score += 520;

  if (kwN.includes(query)) score += 260;

  for (const tok of tokens) {
    if (titleN.startsWith(tok)) score += 140;
    else if (titleN.includes(tok)) score += 90;
    else if (kwN.includes(tok)) score += 55;
    else score += 20;
  }

  // Prefer tools & accessories slightly over raw animation clips on equal score
  if (entry.category === 'tool') score += 35;
  else if (entry.category === 'accessory' || entry.category === 'action') score += 28;

  const recentIdx = recentIds.indexOf(entry.id);
  if (recentIdx >= 0) score += 45 - recentIdx * 5;

  return score;
}

function ensureDom(): void {
  if (document.getElementById('command-palette-backdrop')) return;
  const host = document.getElementById('app-ui') || document.body;
  host.insertAdjacentHTML(
    'beforeend',
    `
    <div id="command-palette-backdrop" role="dialog" aria-modal="true" aria-label="Tìm và chạy nhanh toàn ứng dụng">
      <div id="command-palette-modal">
        <div class="cmdp-search-bar">
          <span class="cmdp-search-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
          </span>
          <input id="cmdp-input" type="text" autocomplete="off" spellcheck="false" placeholder="Tìm nhanh công cụ, phụ kiện 3D, hoạt ảnh (vd: canh, chong chong, patin, boi, ocr, sach)..." />
          <span class="cmdp-kbd">Esc</span>
        </div>
        <div id="cmdp-filters" class="cmdp-filter-row" role="tablist">
          <button type="button" class="cmdp-filter-pill active" data-cmdp-filter="all">Tất cả</button>
          <button type="button" class="cmdp-filter-pill" data-cmdp-filter="tool">Công cụ</button>
          <button type="button" class="cmdp-filter-pill" data-cmdp-filter="accessory">Phụ kiện 3D</button>
          <button type="button" class="cmdp-filter-pill" data-cmdp-filter="action">Hành động</button>
          <button type="button" class="cmdp-filter-pill" data-cmdp-filter="anim">Hoạt ảnh 3D</button>
        </div>
        <div id="cmdp-results" class="cmdp-results" role="listbox"></div>
        <div class="cmdp-footer">
          <div class="cmdp-footer-hints">
            <span><span class="cmdp-kbd">↑↓</span> Di chuyển</span>
            <span><span class="cmdp-kbd">Enter</span> Chạy ngay</span>
            <span><span class="cmdp-kbd">Ctrl+K</span> / <span class="cmdp-kbd">Alt+Space</span></span>
          </div>
          <span id="cmdp-count-label">0 mục</span>
        </div>
      </div>
    </div>
    `
  );
}

function renderResults(): void {
  const input = document.getElementById('cmdp-input') as HTMLInputElement | null;
  const listEl = document.getElementById('cmdp-results');
  const countEl = document.getElementById('cmdp-count-label');
  if (!listEl) return;

  const q = normText(input?.value || '');
  const recentIds = loadRecentIds();

  const scored: Array<{ entry: PaletteEntry; score: number }> = [];
  for (const entry of allEntries) {
    if (activeFilter !== 'all' && entry.category !== activeFilter) continue;
    const sc = scoreEntry(entry, q, recentIds);
    if (sc >= 0) scored.push({ entry, score: sc });
  }

  scored.sort((a, b) => b.score - a.score);
  const limit = q ? 36 : activeFilter === 'all' ? 24 : 40;
  filteredEntries = scored.slice(0, limit).map((x) => x.entry);
  if (selectedIndex >= filteredEntries.length) selectedIndex = 0;

  if (countEl) {
    countEl.textContent = `${filteredEntries.length} / ${scored.length} kết quả`;
  }

  listEl.innerHTML = '';
  if (filteredEntries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'cmdp-empty';
    empty.textContent = 'Không tìm thấy lệnh phù hợp. Hãy thử từ khóa khác như "canh", "patin", "ocr", "boi", "sach".';
    listEl.appendChild(empty);
    return;
  }

  let lastGroupLabel = '';
  filteredEntries.forEach((entry, idx) => {
    const isRecent = !q && recentIds.includes(entry.id);
    const groupLabel = isRecent ? 'Dùng gần đây' : CATEGORY_LABEL[entry.category];
    if (groupLabel !== lastGroupLabel) {
      lastGroupLabel = groupLabel;
      const hdr = document.createElement('div');
      hdr.className = 'cmdp-section-label';
      hdr.textContent = groupLabel;
      listEl.appendChild(hdr);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cmdp-item${idx === selectedIndex ? ' is-selected' : ''}`;
    btn.dataset.cmdpIdx = String(idx);
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(idx === selectedIndex));

    const icon = document.createElement('span');
    icon.className = `cmdp-item-icon cat-${entry.category}`;
    icon.innerHTML = ICON_SVG[entry.category];

    const main = document.createElement('div');
    main.className = 'cmdp-item-main';
    const titleEl = document.createElement('div');
    titleEl.className = 'cmdp-item-title';
    titleEl.textContent = entry.title;
    const subEl = document.createElement('div');
    subEl.className = 'cmdp-item-sub';
    subEl.textContent = entry.subtitle;
    main.append(titleEl, subEl);

    const right = document.createElement('div');
    right.className = 'cmdp-item-right';
    const badgeInfo = entry.badge?.();
    if (badgeInfo) {
      const badge = document.createElement('span');
      badge.className = `cmdp-badge${badgeInfo.active ? ' is-active' : ''}`;
      badge.textContent = badgeInfo.text;
      right.appendChild(badge);
    }

    btn.append(icon, main, right);
    btn.addEventListener('mouseenter', () => {
      if (selectedIndex === idx) return;
      selectedIndex = idx;
      listEl.querySelectorAll<HTMLButtonElement>('.cmdp-item').forEach((el, i) => {
        el.classList.toggle('is-selected', i === selectedIndex);
        el.setAttribute('aria-selected', String(i === selectedIndex));
      });
    });
    btn.addEventListener('click', () => executeEntry(entry));
    listEl.appendChild(btn);
  });
}

function executeEntry(entry: PaletteEntry): void {
  pushRecentId(entry.id);
  toggleCommandPalette(false);
  window.setTimeout(() => {
    try {
      entry.run();
    } catch (err) {
      console.error('[CommandPalette] Failed to run command:', entry.id, err);
    }
  }, 16);
}

export function isCommandPaletteOpen(): boolean {
  return isOpen;
}

export function toggleCommandPalette(force?: boolean): void {
  ensureDom();
  const backdrop = document.getElementById('command-palette-backdrop');
  const input = document.getElementById('cmdp-input') as HTMLInputElement | null;
  if (!backdrop) return;

  const next = force !== undefined ? force : !isOpen;
  isOpen = next;
  backdrop.style.display = isOpen ? 'flex' : 'none';

  if (isOpen) {
    if (allEntries.length === 0) {
      allEntries = buildPaletteEntries();
    }
    selectedIndex = 0;
    if (input) {
      input.value = '';
      window.setTimeout(() => input.focus(), 10);
    }
    renderResults();
  }
  window.setTimeout(() => depsRef?.syncHitboxToRust(true), 24);
}

export function initCommandPaletteUi(deps: CommandPaletteDeps): void {
  depsRef = deps;
  if (initialized) return;
  initialized = true;

  ensureDom();
  allEntries = buildPaletteEntries();

  const backdrop = document.getElementById('command-palette-backdrop');
  const modal = document.getElementById('command-palette-modal');
  const input = document.getElementById('cmdp-input') as HTMLInputElement | null;

  backdrop?.addEventListener('click', (ev) => {
    if (ev.target === backdrop) {
      toggleCommandPalette(false);
    }
  });
  modal?.addEventListener('click', (ev) => ev.stopPropagation());

  document.querySelectorAll<HTMLButtonElement>('#cmdp-filters [data-cmdp-filter]').forEach((pill) => {
    pill.addEventListener('click', () => {
      const f = pill.dataset.cmdpFilter as 'all' | CommandCategory | undefined;
      if (!f) return;
      activeFilter = f;
      document
        .querySelectorAll<HTMLButtonElement>('#cmdp-filters [data-cmdp-filter]')
        .forEach((p) => p.classList.toggle('active', p === pill));
      selectedIndex = 0;
      renderResults();
      input?.focus();
    });
  });

  input?.addEventListener('input', () => {
    selectedIndex = 0;
    renderResults();
  });

  input?.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      if (filteredEntries.length > 0) {
        selectedIndex = (selectedIndex + 1) % filteredEntries.length;
        renderResults();
        document
          .querySelector<HTMLElement>(`#cmdp-results [data-cmdp-idx="${selectedIndex}"]`)
          ?.scrollIntoView({ block: 'nearest' });
      }
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (filteredEntries.length > 0) {
        selectedIndex = (selectedIndex - 1 + filteredEntries.length) % filteredEntries.length;
        renderResults();
        document
          .querySelector<HTMLElement>(`#cmdp-results [data-cmdp-idx="${selectedIndex}"]`)
          ?.scrollIntoView({ block: 'nearest' });
      }
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      const target = filteredEntries[selectedIndex];
      if (target) executeEntry(target);
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      toggleCommandPalette(false);
    }
  });

  // Global shortcut: Ctrl+K / Cmd+K or Alt+Space
  window.addEventListener(
    'keydown',
    (ev) => {
      const keyLower = ev.key.toLowerCase();
      const isCtrlK = (ev.ctrlKey || ev.metaKey) && !ev.altKey && keyLower === 'k';
      const isAltSpace = ev.altKey && !ev.ctrlKey && !ev.metaKey && (ev.code === 'Space' || ev.key === ' ');
      if (isCtrlK) {
        ev.preventDefault();
        toggleCommandPalette();
        return;
      }
      if (isAltSpace) {
        const tag = (document.activeElement as HTMLElement | null)?.tagName || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (document.activeElement as HTMLElement | null)?.isContentEditable) {
          return;
        }
        ev.preventDefault();
        toggleCommandPalette();
      }
    },
    true
  );
}
