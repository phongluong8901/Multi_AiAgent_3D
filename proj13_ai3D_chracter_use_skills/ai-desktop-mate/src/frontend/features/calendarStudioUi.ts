import '../styles/calendar-studio.css';
import { appState } from '../../core/state';
import {
  formatDateKey,
  formatShortLunarCell,
  getIsoWeekNumber,
  solarToLunar,
  WEEKDAY_SHORT_MON_FIRST,
} from '../../core/lunarCalendar';
import { playAlertBeep, playSuccessChimeSound } from '../../core/soundFx';
import { spawnParticles } from '../../core/particles';
import { makeDialogDraggable } from '../dialogs/dragHelper';

export type CalendarTab = 'calendar' | 'reminders';
export type ReminderRepeat = 'none' | 'daily' | 'weekly' | 'monthly';
export type ReminderCategory = 'urgent' | 'work' | 'personal' | 'study';

export interface CalendarReminder {
  id: string;
  title: string;
  note: string;
  dateKey: string; // YYYY-MM-DD
  timeHm: string; // HH:MM
  triggerAtMs: number;
  category: ReminderCategory;
  repeat: ReminderRepeat;
  persistentUntilDismissed: boolean;
  completed: boolean;
  ringing: boolean;
  firstRangAtMs?: number;
  lastNagAtMs?: number;
  createdAtMs: number;
}

export interface CalendarStudioDeps {
  syncHitboxToRust: (force?: boolean) => void;
  speakMessage: (msg: string) => void;
  onBeforeOpen?: () => void;
}

const STORAGE_KEY = 'mate_calendar_reminders_v1';
const NAG_INTERVAL_MS = 15_000;

const CATEGORY_META: Record<ReminderCategory, { label: string; color: string }> = {
  urgent: { label: 'Quan trọng', color: '#f87171' },
  work: { label: 'Công việc', color: '#38bdf8' },
  personal: { label: 'Cá nhân', color: '#a78bfa' },
  study: { label: 'Học tập', color: '#34d399' },
};

const REPEAT_LABELS: Record<ReminderRepeat, string> = {
  none: 'Một lần',
  daily: 'Hàng ngày',
  weekly: 'Hàng tuần',
  monthly: 'Hàng tháng',
};

const MONTH_NAMES_VI = [
  'Tháng 1',
  'Tháng 2',
  'Tháng 3',
  'Tháng 4',
  'Tháng 5',
  'Tháng 6',
  'Tháng 7',
  'Tháng 8',
  'Tháng 9',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12',
];

let initialized = false;
let isOpen = false;
let activeTab: CalendarTab = 'calendar';
let reminderFilter: 'all' | 'ringing' | 'upcoming' | 'done' = 'all';
let depsRef: CalendarStudioDeps | null = null;
let reminders: CalendarReminder[] = [];
let editingReminderId: string | null = null;

const initNow = new Date();
let viewYear = initNow.getFullYear();
let viewMonth = initNow.getMonth() + 1; // 1..12
let selectedDateKey = formatDateKey(initNow.getFullYear(), initNow.getMonth() + 1, initNow.getDate());
let alarmBannerVisible = false;
let alarmTickerId: number | null = null;

function $(id: string): HTMLElement | null {
  return document.getElementById(id);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const parts = dateKey.split('-').map((n) => Number(n));
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n) && n > 0)) {
    return { year: parts[0], month: parts[1], day: parts[2] };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

function computeTriggerAtMs(dateKey: string, timeHm: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  const [hhRaw, mmRaw] = timeHm.split(':').map((n) => Number(n));
  const hh = Number.isFinite(hhRaw) ? Math.max(0, Math.min(23, Math.floor(hhRaw))) : 9;
  const mm = Number.isFinite(mmRaw) ? Math.max(0, Math.min(59, Math.floor(mmRaw))) : 0;
  return new Date(year, month - 1, day, hh, mm, 0, 0).getTime();
}

function formatTimeHm(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function formatClockHms(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
}

function formatCountdownVi(targetMs: number, nowMs: number): string {
  const diffSec = Math.round((targetMs - nowMs) / 1000);
  if (diffSec <= 0) {
    const lateSec = Math.abs(diffSec);
    if (lateSec < 60) return `Đang kêu (${lateSec} giây)`;
    const lateMin = Math.floor(lateSec / 60);
    if (lateMin < 60) return `Quá hạn ${lateMin} phút · Đang nhắc`;
    const lateHr = Math.floor(lateMin / 60);
    return `Quá hạn ${lateHr} giờ ${lateMin % 60}p · Đang nhắc`;
  }
  if (diffSec < 60) return `Còn ${diffSec} giây`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Còn ${mins} phút`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Còn ${hrs} giờ ${mins % 60}p`;
  const days = Math.floor(hrs / 24);
  return `Còn ${days} ngày ${hrs % 24} giờ`;
}

function loadReminders(): CalendarReminder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.title === 'string')
      .map((x) => {
        const dateKey = typeof x.dateKey === 'string' ? x.dateKey : selectedDateKey;
        const timeHm = typeof x.timeHm === 'string' ? x.timeHm : '09:00';
        const triggerAtMs =
          typeof x.triggerAtMs === 'number' && Number.isFinite(x.triggerAtMs)
            ? x.triggerAtMs
            : computeTriggerAtMs(dateKey, timeHm);
        return {
          id: x.id,
          title: x.title.trim(),
          note: typeof x.note === 'string' ? x.note : '',
          dateKey,
          timeHm,
          triggerAtMs,
          category: (['urgent', 'work', 'personal', 'study'].includes(x.category)
            ? x.category
            : 'work') as ReminderCategory,
          repeat: (['none', 'daily', 'weekly', 'monthly'].includes(x.repeat)
            ? x.repeat
            : 'none') as ReminderRepeat,
          persistentUntilDismissed: x.persistentUntilDismissed !== false,
          completed: Boolean(x.completed),
          ringing: Boolean(x.ringing) && !x.completed,
          firstRangAtMs: typeof x.firstRangAtMs === 'number' ? x.firstRangAtMs : undefined,
          lastNagAtMs: typeof x.lastNagAtMs === 'number' ? x.lastNagAtMs : undefined,
          createdAtMs: typeof x.createdAtMs === 'number' ? x.createdAtMs : Date.now(),
        };
      });
  } catch {
    return [];
  }
}

function saveReminders(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reminders));
  } catch {
    // ignore storage errors
  }
  emitAlarmState();
}

export function getCalendarRingingCount(): number {
  return reminders.filter((r) => !r.completed && r.ringing).length;
}

export function isCalendarStudioOpen(): boolean {
  return isOpen;
}

export function activeCalendarTabIsReminders(): boolean {
  return activeTab === 'reminders';
}

export function isCalendarAlarmBannerOpen(): boolean {
  return alarmBannerVisible;
}

function emitAlarmState(): void {
  const ringingCount = getCalendarRingingCount();
  const upcomingCount = reminders.filter((r) => !r.completed).length;

  const dot = $('dock-cal-alarm-dot');
  if (dot) {
    dot.style.display = ringingCount > 0 || upcomingCount > 0 ? 'block' : 'none';
    dot.classList.toggle('is-ringing', ringingCount > 0);
  }

  const badge = $('cal-tab-rem-badge');
  if (badge) {
    badge.textContent = String(ringingCount > 0 ? ringingCount : upcomingCount);
    badge.style.display = upcomingCount > 0 ? 'inline-flex' : 'none';
    badge.classList.toggle('is-ringing', ringingCount > 0);
  }

  window.dispatchEvent(
    new CustomEvent('calendar-alarm-state-changed', {
      detail: { ringingCount, upcomingCount },
    })
  );
}

const MODAL_HTML = `
  <div id="calendar-studio-modal" class="glass-panel" style="display: none;" role="dialog" aria-label="Lịch Âm Dương &amp; Hẹn Lịch Nhắc Nhở">
    <div class="cal-header">
      <div class="cal-title-wrap">
        <span class="cal-title-ico" aria-hidden="true">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2.5"></rect>
            <line x1="16" y1="2" x2="16" y2="6"></line>
            <line x1="8" y1="2" x2="8" y2="6"></line>
            <line x1="3" y1="10" x2="21" y2="10"></line>
            <circle cx="12" cy="15.5" r="1.5" fill="currentColor"></circle>
          </svg>
        </span>
        <div style="min-width: 0;">
          <div class="cal-title-main">
            <span>Lịch Vạn Niên &amp; Lịch Hẹn</span>
            <span id="cal-live-clock" class="cal-live-clock">00:00:00</span>
          </div>
          <div id="cal-header-today-sub" class="cal-title-sub">Đang tải ngày âm dương...</div>
        </div>
      </div>
      <div class="cal-header-right">
        <div class="cal-tabs" role="tablist">
          <button id="cal-tab-btn-calendar" class="cal-tab-btn active" type="button" data-cal-tab="calendar">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="3" y1="10" x2="21" y2="10"></line></svg>
            <span>Lịch Âm Dương</span>
          </button>
          <button id="cal-tab-btn-reminders" class="cal-tab-btn" type="button" data-cal-tab="reminders">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
            <span>Lịch Hẹn</span>
            <span id="cal-tab-rem-badge" class="cal-tab-badge" style="display: none;">0</span>
          </button>
        </div>
        <button id="btn-close-calendar-studio" class="icon-btn-tiny" type="button" title="Đóng Lịch (Esc)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>

    <div class="cal-body">
      <!-- TAB 1: LỊCH ÂM DƯƠNG -->
      <div id="cal-pane-calendar" class="cal-split-pane">
        <div class="cal-month-pane">
          <div class="cal-nav-bar">
            <div class="cal-nav-group">
              <button id="btn-cal-prev-month" class="cal-nav-btn" type="button" title="Tháng trước">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
              </button>
              <select id="sel-cal-month" class="cal-select" aria-label="Chọn tháng"></select>
              <select id="sel-cal-year" class="cal-select" aria-label="Chọn năm"></select>
              <button id="btn-cal-next-month" class="cal-nav-btn" type="button" title="Tháng sau">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </button>
            </div>
            <button id="btn-cal-jump-today" class="cal-today-btn" type="button">Hôm nay</button>
          </div>

          <div class="cal-weekdays-row">
            <div class="cal-weekday-hdr is-wk">Tuần</div>
            ${WEEKDAY_SHORT_MON_FIRST.map(
              (w, idx) =>
                `<div class="cal-weekday-hdr${idx === 5 ? ' is-sat' : idx === 6 ? ' is-sun' : ''}">${w}</div>`
            ).join('')}
          </div>

          <div id="cal-month-grid" class="cal-grid"></div>

          <div class="cal-legend-bar">
            <div class="cal-legend-items">
              <span class="cal-legend-item"><span class="cal-legend-swatch" style="background: #fbbf24;"></span>Mùng 1 / Rằm &amp; Ngày lễ</span>
              <span class="cal-legend-item"><span class="cal-legend-swatch" style="background: #38bdf8;"></span>Hôm nay</span>
              <span class="cal-legend-item"><span class="cal-legend-swatch" style="background: #f87171;"></span>Có lịch hẹn</span>
            </div>
            <span style="color: #64748b;">Mẹo: Bấm Tinh Linh 3D để mở nhanh Lịch Hẹn</span>
          </div>
        </div>

        <div class="cal-detail-pane">
          <div id="cal-selected-hero" class="cal-hero-card"></div>

          <div class="cal-section-hdr">
            <span id="cal-form-heading">Tạo Lịch Hẹn / Ghi Chú</span>
            <button id="btn-cal-cancel-edit" class="cal-mini-btn" type="button" style="display: none;">Hủy sửa</button>
          </div>

          <form id="cal-reminder-form" class="cal-form-card">
            <input id="inp-cal-rem-title" class="cal-input" type="text" maxlength="100" placeholder="Tiêu đề lịch hẹn (vd: Họp team, Uống thuốc, Nộp bài...)" required />
            <div class="cal-form-row-2">
              <input id="inp-cal-rem-date" class="cal-input" type="date" required />
              <input id="inp-cal-rem-time" class="cal-input" type="time" required />
            </div>
            <div style="display: flex; gap: 4px; flex-wrap: wrap;">
              <button class="cal-mini-btn" type="button" data-cal-quick-min="5">+5 phút</button>
              <button class="cal-mini-btn" type="button" data-cal-quick-min="15">+15 phút</button>
              <button class="cal-mini-btn" type="button" data-cal-quick-min="60">+1 giờ</button>
              <button class="cal-mini-btn" type="button" data-cal-quick-hm="09:00">09:00</button>
              <button class="cal-mini-btn" type="button" data-cal-quick-hm="14:00">14:00</button>
              <button class="cal-mini-btn" type="button" data-cal-quick-hm="20:00">20:00</button>
            </div>
            <textarea id="inp-cal-rem-note" class="cal-textarea" maxlength="400" placeholder="Ghi chú chi tiết (tùy chọn)..."></textarea>
            <div class="cal-form-row-2">
              <select id="sel-cal-rem-cat" class="cal-select" style="width: 100%;">
                <option value="urgent">Quan trọng (Đỏ)</option>
                <option value="work" selected>Công việc (Xanh dương)</option>
                <option value="personal">Cá nhân (Tím)</option>
                <option value="study">Học tập (Xanh ngọc)</option>
              </select>
              <select id="sel-cal-rem-repeat" class="cal-select" style="width: 100%;">
                <option value="none">Lặp: Một lần</option>
                <option value="daily">Lặp: Hàng ngày</option>
                <option value="weekly">Lặp: Hàng tuần</option>
                <option value="monthly">Lặp: Hàng tháng</option>
              </select>
            </div>
            <div class="cal-check-row">
              <label class="cal-check-label">
                <input id="chk-cal-rem-persistent" type="checkbox" checked />
                <span>Nhắc liên tục cho tới khi tự bấm tắt</span>
              </label>
            </div>
            <button id="btn-cal-save-rem" class="cal-primary-btn" type="submit">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              <span id="btn-cal-save-rem-lbl">Lưu Lịch Hẹn</span>
            </button>
          </form>

          <div class="cal-section-hdr">
            <span id="cal-day-rem-title">Lịch hẹn trong ngày</span>
            <span id="cal-day-rem-count" style="color: #7dd3fc;">0</span>
          </div>
          <div id="cal-day-rem-list" class="cal-day-rem-list"></div>
        </div>
      </div>

      <!-- TAB 2: DASHBOARD LỊCH HẸN & NHẮC NHỞ -->
      <div id="cal-pane-reminders" class="cal-reminders-pane" style="display: none;">
        <div class="cal-rem-toolbar">
          <div class="cal-filter-pills" role="group" aria-label="Lọc lịch hẹn">
            <button type="button" class="cal-filter-btn active" data-cal-filter="all">Tất cả</button>
            <button type="button" class="cal-filter-btn" data-cal-filter="ringing">Đang nhắc / Quá hạn</button>
            <button type="button" class="cal-filter-btn" data-cal-filter="upcoming">Sắp tới</button>
            <button type="button" class="cal-filter-btn" data-cal-filter="done">Đã xong</button>
          </div>
          <div style="display: flex; gap: 6px;">
            <button id="btn-cal-dismiss-all-ringing" class="cal-mini-btn is-stop" type="button" style="display: none;">Tắt tất cả đang kêu</button>
            <button id="btn-cal-new-from-rem" class="cal-primary-btn" type="button" style="padding: 5px 10px; font-size: 11px;">+ Thêm Lịch Hẹn</button>
          </div>
        </div>
        <div id="cal-all-rem-list" class="cal-rem-list-scroll"></div>
      </div>
    </div>
  </div>

  <!-- FLOATING PERSISTENT ALARM BANNER (RINGS UNTIL DISMISSED) -->
  <div id="calendar-alarm-banner" role="alertdialog" aria-live="assertive" aria-label="Báo thức Lịch Hẹn">
    <div class="cal-alarm-head">
      <span class="cal-alarm-badge">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
        <span id="cal-alarm-count-lbl">ĐẾN GIỜ HẸN</span>
      </span>
      <span id="cal-alarm-elapsed" class="cal-alarm-elapsed">Nhắc liên tục cho tới khi tắt</span>
    </div>
    <div id="cal-alarm-title" class="cal-alarm-title"></div>
    <div id="cal-alarm-meta" style="font-size: 11px; color: #cbd5e1;"></div>
    <div id="cal-alarm-note" class="cal-alarm-note" style="display: none;"></div>
    <div class="cal-alarm-actions">
      <button id="btn-cal-alarm-dismiss" class="cal-alarm-dismiss-btn" type="button">Tắt Nhắc (Đã Xong)</button>
      <button id="btn-cal-alarm-snooze-5" class="cal-mini-btn" type="button">Hoãn 5p</button>
      <button id="btn-cal-alarm-snooze-15" class="cal-mini-btn" type="button">Hoãn 15p</button>
      <button id="btn-cal-alarm-open-all" class="cal-mini-btn" type="button">Lịch Hẹn</button>
    </div>
  </div>
`;

function populateMonthYearSelectors(): void {
  const selM = $('sel-cal-month') as HTMLSelectElement | null;
  const selY = $('sel-cal-year') as HTMLSelectElement | null;
  if (selM && selM.options.length === 0) {
    MONTH_NAMES_VI.forEach((label, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx + 1);
      opt.textContent = label;
      selM.appendChild(opt);
    });
  }
  if (selY && selY.options.length === 0) {
    for (let y = 1950; y <= 2100; y++) {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = `Năm ${y}`;
      selY.appendChild(opt);
    }
  }
  if (selM) selM.value = String(viewMonth);
  if (selY) selY.value = String(viewYear);
}

function updateLiveHeaderClock(): void {
  const now = new Date();
  const clockEl = $('cal-live-clock');
  if (clockEl) clockEl.textContent = formatClockHms(now);

  const subEl = $('cal-header-today-sub');
  if (subEl) {
    const info = solarToLunar(now.getDate(), now.getMonth() + 1, now.getFullYear());
    const leapTxt = info.isLeapMonth ? ' (Nhuận)' : '';
    subEl.textContent = `${info.weekdayVi}, ${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()} · Tuần ${info.isoWeek} · Âm lịch: ${info.lunarDay}/${info.lunarMonth}${leapTxt} (${info.canChiYear})`;
  }
}

function renderMonthGrid(): void {
  const grid = $('cal-month-grid');
  if (!grid) return;

  populateMonthYearSelectors();

  const today = new Date();
  const todayKey = formatDateKey(today.getFullYear(), today.getMonth() + 1, today.getDate());

  // Build map of reminders per dateKey
  const remByDate = new Map<string, CalendarReminder[]>();
  for (const r of reminders) {
    if (r.completed) continue;
    const arr = remByDate.get(r.dateKey);
    if (arr) arr.push(r);
    else remByDate.set(r.dateKey, [r]);
  }

  const firstOfMonth = new Date(viewYear, viewMonth - 1, 1);
  // Convert JS getDay (0=Sun..6=Sat) to Monday-first offset (0=Mon..6=Sun)
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const cursorDate = new Date(viewYear, viewMonth - 1, 1 - startOffset);

  const frag = document.createDocumentFragment();
  for (let w = 0; w < 6; w++) {
    const row = document.createElement('div');
    row.className = 'cal-week-row';

    const wkNum = getIsoWeekNumber(
      cursorDate.getFullYear(),
      cursorDate.getMonth() + 1,
      cursorDate.getDate()
    );
    const wkEl = document.createElement('div');
    wkEl.className = 'cal-week-num';
    wkEl.textContent = `T${wkNum}`;
    wkEl.title = `Tuần ${wkNum} trong năm`;
    row.appendChild(wkEl);

    for (let d = 0; d < 7; d++) {
      const y = cursorDate.getFullYear();
      const m = cursorDate.getMonth() + 1;
      const day = cursorDate.getDate();
      const dateKey = formatDateKey(y, m, day);
      const info = solarToLunar(day, m, y);
      const dayRems = remByDate.get(dateKey) || [];

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-day-cell';
      if (m !== viewMonth) cell.classList.add('is-other-month');
      if (dateKey === todayKey) cell.classList.add('is-today');
      if (dateKey === selectedDateKey) cell.classList.add('is-selected');
      if (d === 5) cell.classList.add('is-sat');
      if (d === 6) cell.classList.add('is-sun');

      const holidayDot =
        info.holidays.length > 0
          ? `<span class="cal-holiday-dot" title="${escapeHtml(info.holidays.join(' · '))}"></span>`
          : '';

      const remDotsHtml =
        dayRems.length > 0
          ? `<div class="cal-rem-dots">${dayRems
              .slice(0, 3)
              .map(
                (r) =>
                  `<span class="cal-rem-dot" style="background: ${r.ringing ? '#ef4444' : CATEGORY_META[r.category].color};"></span>`
              )
              .join('')}${dayRems.length > 3 ? `<span style="font-size: 8.5px; color: #cbd5e1;">+${dayRems.length - 3}</span>` : ''}</div>`
          : '<div></div>';

      const lunarShort = formatShortLunarCell(info);
      cell.innerHTML = `
        <div class="cal-day-top">
          <span class="cal-solar-num">${day}</span>
          ${holidayDot}
        </div>
        <div class="cal-day-bottom">
          ${remDotsHtml}
          <span class="cal-lunar-num${info.isLunarSpecial ? ' is-special' : ''}">${lunarShort}</span>
        </div>
      `;

      cell.title = `${info.weekdayVi} ${day}/${m}/${y} · Âm lịch: ${info.lunarDay}/${info.lunarMonth}${info.isLeapMonth ? ' Nhuận' : ''}${info.holidays.length ? ` · ${info.holidays.join(', ')}` : ''}`;
      cell.addEventListener('click', () => {
        selectedDateKey = dateKey;
        if (m !== viewMonth || y !== viewYear) {
          viewYear = y;
          viewMonth = m;
        }
        if (!editingReminderId) {
          const inpDate = $('inp-cal-rem-date') as HTMLInputElement | null;
          if (inpDate) inpDate.value = selectedDateKey;
        }
        renderMonthGrid();
        renderSelectedDayPane();
      });

      row.appendChild(cell);
      cursorDate.setDate(cursorDate.getDate() + 1);
    }

    frag.appendChild(row);
  }

  grid.innerHTML = '';
  grid.appendChild(frag);
}

function renderReminderCardElement(r: CalendarReminder, compact = false): HTMLElement {
  const nowMs = Date.now();
  const card = document.createElement('div');
  card.className = `cal-rem-card${r.ringing && !r.completed ? ' is-ringing' : ''}${r.completed ? ' is-done' : ''}`;
  card.style.setProperty('--rem-color', CATEGORY_META[r.category].color);

  const statusText = r.completed
    ? 'Đã xong'
    : r.ringing
      ? formatCountdownVi(r.triggerAtMs, nowMs)
      : formatCountdownVi(r.triggerAtMs, nowMs);

  const { year, month, day } = parseDateKey(r.dateKey);
  const lunar = solarToLunar(day, month, year);

  card.innerHTML = `
    <div class="cal-rem-card-top">
      <div class="cal-rem-title">${escapeHtml(r.title)}</div>
      <span class="cal-rem-pill${r.ringing && !r.completed ? ' is-ringing' : ''}">${escapeHtml(statusText)}</span>
    </div>
    <div class="cal-rem-meta">
      <span>${r.timeHm} · ${day}/${month}/${year} (ÂL ${lunar.lunarDay}/${lunar.lunarMonth})</span>
      <span class="cal-rem-pill">${CATEGORY_META[r.category].label}</span>
      ${r.repeat !== 'none' ? `<span class="cal-rem-pill">${REPEAT_LABELS[r.repeat]}</span>` : ''}
      ${r.persistentUntilDismissed && !r.completed ? '<span class="cal-rem-pill is-persistent">Nhắc tới khi tắt</span>' : ''}
    </div>
    ${r.note && !compact ? `<div class="cal-rem-note">${escapeHtml(r.note)}</div>` : r.note ? `<div class="cal-rem-note">${escapeHtml(r.note)}</div>` : ''}
    <div class="cal-rem-actions"></div>
  `;

  const actionsEl = card.querySelector('.cal-rem-actions')!;

  if (!r.completed) {
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = `cal-mini-btn${r.ringing ? ' is-stop' : ''}`;
    doneBtn.textContent = r.ringing ? 'Tắt Nhắc (Đã Xong)' : 'Đánh dấu xong';
    doneBtn.addEventListener('click', () => dismissReminder(r.id));
    actionsEl.appendChild(doneBtn);

    if (r.ringing) {
      const snzBtn = document.createElement('button');
      snzBtn.type = 'button';
      snzBtn.className = 'cal-mini-btn';
      snzBtn.textContent = 'Hoãn 5p';
      snzBtn.addEventListener('click', () => snoozeReminder(r.id, 5));
      actionsEl.appendChild(snzBtn);
    }

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'cal-mini-btn';
    editBtn.textContent = 'Sửa';
    editBtn.addEventListener('click', () => startEditReminder(r.id));
    actionsEl.appendChild(editBtn);
  } else {
    const reopenBtn = document.createElement('button');
    reopenBtn.type = 'button';
    reopenBtn.className = 'cal-mini-btn';
    reopenBtn.textContent = 'Hẹn lại';
    reopenBtn.addEventListener('click', () => startEditReminder(r.id));
    actionsEl.appendChild(reopenBtn);
  }

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'cal-mini-btn is-danger';
  delBtn.textContent = 'Xóa';
  delBtn.addEventListener('click', () => deleteReminder(r.id));
  actionsEl.appendChild(delBtn);

  return card;
}

function renderSelectedDayPane(): void {
  const hero = $('cal-selected-hero');
  const { year, month, day } = parseDateKey(selectedDateKey);
  const info = solarToLunar(day, month, year);

  if (hero) {
    const leapTxt = info.isLeapMonth ? ' (Nhuận)' : '';
    const holidaysHtml =
      info.holidays.length > 0
        ? `<div class="cal-hero-holidays">${info.holidays
            .map((h) => `<span class="cal-holiday-pill">${escapeHtml(h)}</span>`)
            .join('')}</div>`
        : '';

    hero.innerHTML = `
      <div class="cal-hero-top">
        <div class="cal-hero-solar">
          <span class="cal-hero-big-day">${String(day).padStart(2, '0')}</span>
          <div>
            <div class="cal-hero-weekday">${info.weekdayVi}</div>
            <div class="cal-hero-monthyear">Tháng ${month} năm ${year}</div>
          </div>
        </div>
        <span class="cal-week-pill">Tuần ${info.isoWeek}</span>
      </div>
      <div class="cal-hero-lunar-box">
        <div class="cal-hero-lunar-main">
          <span>Âm lịch: Ngày ${info.lunarDay} tháng ${info.lunarMonth}${leapTxt}</span>
          <span>Năm ${info.canChiYear}</span>
        </div>
        <div class="cal-hero-meta-grid">
          <div><span class="cal-hero-meta-k">Ngày:</span> ${info.canChiDay}</div>
          <div><span class="cal-hero-meta-k">Tháng:</span> ${info.canChiMonth}</div>
          <div><span class="cal-hero-meta-k">Tiết khí:</span> ${info.tietKhiVi}</div>
          <div><span class="cal-hero-meta-k">Con giáp:</span> ${info.zodiacVi}</div>
        </div>
        <div class="cal-hero-hoangdao">
          <strong style="color: #fde68a;">Giờ Hoàng Đạo:</strong> ${info.hoangDaoHours.join(' · ')}
        </div>
      </div>
      ${holidaysHtml}
    `;
  }

  const dayList = $('cal-day-rem-list');
  const dayTitle = $('cal-day-rem-title');
  const dayCount = $('cal-day-rem-count');
  const forDay = reminders
    .filter((r) => r.dateKey === selectedDateKey)
    .sort((a, b) => Number(a.completed) - Number(b.completed) || a.triggerAtMs - b.triggerAtMs);

  if (dayTitle) dayTitle.textContent = `Lịch hẹn ngày ${day}/${month}/${year}`;
  if (dayCount) dayCount.textContent = String(forDay.length);

  if (dayList) {
    dayList.innerHTML = '';
    if (forDay.length === 0) {
      dayList.innerHTML =
        '<div class="cal-empty-state" style="padding: 12px;">Chưa có lịch hẹn nào trong ngày này. Điền biểu mẫu ở trên để thêm mới.</div>';
    } else {
      forDay.forEach((r) => dayList.appendChild(renderReminderCardElement(r, true)));
    }
  }
}

function renderAllRemindersPane(): void {
  const listEl = $('cal-all-rem-list');
  if (!listEl) return;

  const ringingCount = getCalendarRingingCount();
  const dismissAllBtn = $('btn-cal-dismiss-all-ringing');
  if (dismissAllBtn) {
    dismissAllBtn.style.display = ringingCount > 0 ? 'inline-flex' : 'none';
  }

  document.querySelectorAll<HTMLButtonElement>('#calendar-studio-modal [data-cal-filter]').forEach((b) => {
    b.classList.toggle('active', b.dataset.calFilter === reminderFilter);
  });

  const filtered = reminders
    .filter((r) => {
      if (reminderFilter === 'ringing') return !r.completed && r.ringing;
      if (reminderFilter === 'upcoming') return !r.completed && !r.ringing;
      if (reminderFilter === 'done') return r.completed;
      return true;
    })
    .sort((a, b) => {
      const aPri = a.ringing && !a.completed ? 0 : !a.completed ? 1 : 2;
      const bPri = b.ringing && !b.completed ? 0 : !b.completed ? 1 : 2;
      if (aPri !== bPri) return aPri - bPri;
      return a.triggerAtMs - b.triggerAtMs;
    });

  listEl.innerHTML = '';
  if (filtered.length === 0) {
    const emptyMsg =
      reminderFilter === 'ringing'
        ? 'Hiện không có lịch hẹn nào đang kêu.'
        : reminderFilter === 'done'
          ? 'Chưa có lịch hẹn đã hoàn thành.'
          : 'Chưa có lịch hẹn nào. Bấm "+ Thêm Lịch Hẹn" để tạo ghi chú hẹn giờ nhắc liên tục.';
    listEl.innerHTML = `<div class="cal-empty-state">${emptyMsg}</div>`;
    return;
  }

  filtered.forEach((r) => listEl.appendChild(renderReminderCardElement(r, false)));
}

function renderActiveTab(): void {
  const calPane = $('cal-pane-calendar');
  const remPane = $('cal-pane-reminders');
  if (calPane) calPane.style.display = activeTab === 'calendar' ? 'grid' : 'none';
  if (remPane) remPane.style.display = activeTab === 'reminders' ? 'flex' : 'none';

  document.querySelectorAll<HTMLButtonElement>('#calendar-studio-modal [data-cal-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.calTab === activeTab);
  });

  if (activeTab === 'calendar') {
    renderMonthGrid();
    renderSelectedDayPane();
  } else {
    renderAllRemindersPane();
  }
}

function resetFormToDefault(dateKey = selectedDateKey): void {
  editingReminderId = null;
  const heading = $('cal-form-heading');
  const saveLbl = $('btn-cal-save-rem-lbl');
  const cancelBtn = $('btn-cal-cancel-edit');
  if (heading) heading.textContent = 'Tạo Lịch Hẹn / Ghi Chú';
  if (saveLbl) saveLbl.textContent = 'Lưu Lịch Hẹn';
  if (cancelBtn) cancelBtn.style.display = 'none';

  const inpTitle = $('inp-cal-rem-title') as HTMLInputElement | null;
  const inpDate = $('inp-cal-rem-date') as HTMLInputElement | null;
  const inpTime = $('inp-cal-rem-time') as HTMLInputElement | null;
  const inpNote = $('inp-cal-rem-note') as HTMLTextAreaElement | null;
  const selCat = $('sel-cal-rem-cat') as HTMLSelectElement | null;
  const selRep = $('sel-cal-rem-repeat') as HTMLSelectElement | null;
  const chkPers = $('chk-cal-rem-persistent') as HTMLInputElement | null;

  const plus15 = new Date(Date.now() + 15 * 60_000);
  if (inpTitle) inpTitle.value = '';
  if (inpDate) inpDate.value = dateKey;
  if (inpTime) inpTime.value = formatTimeHm(plus15);
  if (inpNote) inpNote.value = '';
  if (selCat) selCat.value = 'work';
  if (selRep) selRep.value = 'none';
  if (chkPers) chkPers.checked = true;
}

function startEditReminder(id: string): void {
  const target = reminders.find((r) => r.id === id);
  if (!target) return;
  editingReminderId = target.id;
  selectedDateKey = target.dateKey;
  const { year, month } = parseDateKey(target.dateKey);
  viewYear = year;
  viewMonth = month;
  activeTab = 'calendar';
  renderActiveTab();

  const heading = $('cal-form-heading');
  const saveLbl = $('btn-cal-save-rem-lbl');
  const cancelBtn = $('btn-cal-cancel-edit');
  if (heading) heading.textContent = 'Chỉnh Sửa Lịch Hẹn';
  if (saveLbl) saveLbl.textContent = 'Cập Nhật Lịch Hẹn';
  if (cancelBtn) cancelBtn.style.display = 'inline-flex';

  const inpTitle = $('inp-cal-rem-title') as HTMLInputElement | null;
  const inpDate = $('inp-cal-rem-date') as HTMLInputElement | null;
  const inpTime = $('inp-cal-rem-time') as HTMLInputElement | null;
  const inpNote = $('inp-cal-rem-note') as HTMLTextAreaElement | null;
  const selCat = $('sel-cal-rem-cat') as HTMLSelectElement | null;
  const selRep = $('sel-cal-rem-repeat') as HTMLSelectElement | null;
  const chkPers = $('chk-cal-rem-persistent') as HTMLInputElement | null;

  if (inpTitle) {
    inpTitle.value = target.title;
    inpTitle.focus();
  }
  if (inpDate) inpDate.value = target.dateKey;
  if (inpTime) inpTime.value = target.timeHm;
  if (inpNote) inpNote.value = target.note;
  if (selCat) selCat.value = target.category;
  if (selRep) selRep.value = target.repeat;
  if (chkPers) chkPers.checked = target.persistentUntilDismissed;
}

function advanceRecurringReminder(r: CalendarReminder): void {
  const { year, month, day } = parseDateKey(r.dateKey);
  const base = new Date(year, month - 1, day);
  if (r.repeat === 'daily') base.setDate(base.getDate() + 1);
  else if (r.repeat === 'weekly') base.setDate(base.getDate() + 7);
  else if (r.repeat === 'monthly') base.setMonth(base.getMonth() + 1);

  r.dateKey = formatDateKey(base.getFullYear(), base.getMonth() + 1, base.getDate());
  r.triggerAtMs = computeTriggerAtMs(r.dateKey, r.timeHm);
  r.ringing = false;
  r.completed = false;
  r.firstRangAtMs = undefined;
  r.lastNagAtMs = undefined;
}

function dismissReminder(id: string): void {
  const target = reminders.find((r) => r.id === id);
  if (!target) return;
  if (target.repeat !== 'none') {
    advanceRecurringReminder(target);
    depsRef?.speakMessage(
      `[LỊCH HẸN] Đã tắt nhắc "${target.title}". Tự động chuyển lịch lặp sang ngày ${target.dateKey} lúc ${target.timeHm}.`
    );
  } else {
    target.ringing = false;
    target.completed = true;
    depsRef?.speakMessage(`[LỊCH HẸN] Đã tắt báo thức & hoàn thành: "${target.title}".`);
  }
  saveReminders();
  updateAlarmBannerUi();
  if (isOpen) renderActiveTab();
}

function dismissAllRingingReminders(): void {
  const active = reminders.filter((r) => !r.completed && r.ringing);
  if (active.length === 0) return;
  for (const r of active) {
    if (r.repeat !== 'none') {
      advanceRecurringReminder(r);
    } else {
      r.ringing = false;
      r.completed = true;
    }
  }
  saveReminders();
  updateAlarmBannerUi();
  if (isOpen) renderActiveTab();
  depsRef?.speakMessage(`[LỊCH HẸN] Đã tắt toàn bộ ${active.length} lịch hẹn đang nhắc.`);
}

function snoozeReminder(id: string, minutes: number): void {
  const target = reminders.find((r) => r.id === id);
  if (!target) return;
  const nextDt = new Date(Date.now() + minutes * 60_000);
  target.dateKey = formatDateKey(nextDt.getFullYear(), nextDt.getMonth() + 1, nextDt.getDate());
  target.timeHm = formatTimeHm(nextDt);
  target.triggerAtMs = nextDt.getTime();
  target.ringing = false;
  target.completed = false;
  target.firstRangAtMs = undefined;
  target.lastNagAtMs = undefined;
  saveReminders();
  updateAlarmBannerUi();
  if (isOpen) renderActiveTab();
  depsRef?.speakMessage(`[LỊCH HẸN] Đã hoãn "${target.title}" thêm ${minutes} phút (nhắc lại lúc ${target.timeHm}).`);
}

function deleteReminder(id: string): void {
  reminders = reminders.filter((r) => r.id !== id);
  if (editingReminderId === id) {
    resetFormToDefault();
  }
  saveReminders();
  updateAlarmBannerUi();
  if (isOpen) renderActiveTab();
}

function updateAlarmBannerUi(): void {
  const banner = $('calendar-alarm-banner');
  if (!banner) return;

  const ringingList = reminders
    .filter((r) => !r.completed && r.ringing)
    .sort((a, b) => a.triggerAtMs - b.triggerAtMs);

  const shouldShow = ringingList.length > 0;
  const visibilityChanged = shouldShow !== alarmBannerVisible;
  alarmBannerVisible = shouldShow;
  banner.style.display = shouldShow ? 'flex' : 'none';

  if (shouldShow) {
    const primary = ringingList[0];
    banner.dataset.activeReminderId = primary.id;
    const countLbl = $('cal-alarm-count-lbl');
    if (countLbl) {
      countLbl.textContent =
        ringingList.length > 1
          ? `ĐẾN GIỜ HẸN (${ringingList.length} MỤC)`
          : 'ĐẾN GIỜ HẸN';
    }
    const elapsedEl = $('cal-alarm-elapsed');
    if (elapsedEl) {
      elapsedEl.textContent = formatCountdownVi(primary.triggerAtMs, Date.now());
    }
    const titleEl = $('cal-alarm-title');
    if (titleEl) titleEl.textContent = primary.title;

    const metaEl = $('cal-alarm-meta');
    if (metaEl) {
      const { year, month, day } = parseDateKey(primary.dateKey);
      const lunar = solarToLunar(day, month, year);
      metaEl.textContent = `Hẹn lúc ${primary.timeHm} · ${day}/${month}/${year} (ÂL ${lunar.lunarDay}/${lunar.lunarMonth}) · ${primary.persistentUntilDismissed ? 'Nhắc liên tục tới khi tự tắt' : 'Nhắc 1 lần'}`;
    }

    const noteEl = $('cal-alarm-note');
    if (noteEl) {
      if (primary.note.trim()) {
        noteEl.textContent = primary.note;
        noteEl.style.display = 'block';
      } else {
        noteEl.style.display = 'none';
      }
    }
  } else {
    delete banner.dataset.activeReminderId;
  }

  if (visibilityChanged) {
    window.setTimeout(() => depsRef?.syncHitboxToRust(true), 20);
  }
}

function fireReminderAlertEffects(r: CalendarReminder, isRepeatNag: boolean): void {
  playAlertBeep(appState.posX);
  window.setTimeout(() => playSuccessChimeSound(appState.posX), 260);
  appState.setExpression('surprised', 4.5);
  spawnParticles(appState.posX, appState.posY - 120 * (appState.modelScale || 1), 12, 0xf97316);
  const noteSuffix = r.note.trim() ? ` — ${r.note.trim()}` : '';
  depsRef?.speakMessage(
    isRepeatNag
      ? `[NHẮC LẠI LỊCH HẸN] "${r.title}"${noteSuffix} (bấm Tắt Nhắc để dừng báo thức!)`
      : `[ĐẾN GIỜ LỊCH HẸN] "${r.title}" lúc ${r.timeHm}${noteSuffix}!`
  );
}

function tickRemindersAndClock(): void {
  if (isOpen) {
    updateLiveHeaderClock();
  }

  const nowMs = Date.now();
  let mutated = false;
  let justTriggered = false;

  for (const r of reminders) {
    if (r.completed) continue;
    if (!r.ringing && r.triggerAtMs <= nowMs) {
      r.ringing = true;
      r.firstRangAtMs = nowMs;
      r.lastNagAtMs = nowMs;
      mutated = true;
      justTriggered = true;
      fireReminderAlertEffects(r, false);
    } else if (r.ringing && r.persistentUntilDismissed) {
      const lastNag = r.lastNagAtMs ?? r.firstRangAtMs ?? 0;
      if (nowMs - lastNag >= NAG_INTERVAL_MS) {
        r.lastNagAtMs = nowMs;
        mutated = true;
        fireReminderAlertEffects(r, true);
      }
    }
  }

  if (mutated) {
    saveReminders();
    updateAlarmBannerUi();
    if (isOpen) {
      renderActiveTab();
    }
  } else if (alarmBannerVisible) {
    updateAlarmBannerUi();
  }

  if (justTriggered) {
    window.setTimeout(() => depsRef?.syncHitboxToRust(true), 30);
  }
}

export function openCalendarStudio(tab: CalendarTab = 'calendar'): void {
  if (!initialized) return;
  activeTab = tab;
  toggleCalendarStudio(true, tab);
}

export function toggleCalendarStudio(force?: boolean, tab?: CalendarTab): void {
  const modal = $('calendar-studio-modal');
  if (!modal) return;
  const next = force !== undefined ? force : !isOpen;
  if (tab) activeTab = tab;

  if (next) {
    depsRef?.onBeforeOpen?.();
    window.dispatchEvent(
      new CustomEvent('duck-close-other-modals', { detail: { except: 'calendar' } })
    );
  }

  isOpen = next;
  modal.style.display = isOpen ? 'flex' : 'none';
  $('dock-btn-calendar')?.classList.toggle('active', isOpen);

  if (isOpen) {
    if (!modal.style.left || modal.style.left === 'auto') {
      const vw = appState.W || window.innerWidth || 1280;
      const vh = appState.H || window.innerHeight || 720;
      const w = Math.min(860, vw - 24);
      const h = Math.min(660, vh - 28);
      modal.style.left = `${Math.max(12, Math.round((vw - w) / 2))}px`;
      modal.style.top = `${Math.max(14, Math.round((vh - h) / 2))}px`;
    }
    updateLiveHeaderClock();
    renderActiveTab();
  }

  window.setTimeout(() => depsRef?.syncHitboxToRust(true), 25);
}

export function initCalendarStudioUi(deps: CalendarStudioDeps): void {
  depsRef = deps;
  if (initialized) return;
  initialized = true;

  reminders = loadReminders();

  if (!$('calendar-studio-modal')) {
    const host = $('app-ui') || document.body;
    host.insertAdjacentHTML('beforeend', MODAL_HTML);
  }

  const modal = $('calendar-studio-modal');
  if (modal) {
    makeDialogDraggable(modal, '.cal-header', deps.syncHitboxToRust, {
      minWidth: 520,
      minHeight: 420,
    });
  }

  populateMonthYearSelectors();
  resetFormToDefault(selectedDateKey);
  updateLiveHeaderClock();
  emitAlarmState();
  updateAlarmBannerUi();

  // Header controls & tabs
  $('btn-close-calendar-studio')?.addEventListener('click', () => toggleCalendarStudio(false));

  document.querySelectorAll<HTMLButtonElement>('#calendar-studio-modal [data-cal-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.calTab as CalendarTab | undefined;
      if (!tab) return;
      activeTab = tab;
      renderActiveTab();
    });
  });

  // Month navigation
  $('btn-cal-prev-month')?.addEventListener('click', () => {
    viewMonth--;
    if (viewMonth < 1) {
      viewMonth = 12;
      viewYear = Math.max(1950, viewYear - 1);
    }
    renderMonthGrid();
  });

  $('btn-cal-next-month')?.addEventListener('click', () => {
    viewMonth++;
    if (viewMonth > 12) {
      viewMonth = 1;
      viewYear = Math.min(2100, viewYear + 1);
    }
    renderMonthGrid();
  });

  $('sel-cal-month')?.addEventListener('change', (ev) => {
    const val = Number((ev.target as HTMLSelectElement).value);
    if (val >= 1 && val <= 12) {
      viewMonth = val;
      renderMonthGrid();
    }
  });

  $('sel-cal-year')?.addEventListener('change', (ev) => {
    const val = Number((ev.target as HTMLSelectElement).value);
    if (val >= 1950 && val <= 2100) {
      viewYear = val;
      renderMonthGrid();
    }
  });

  $('btn-cal-jump-today')?.addEventListener('click', () => {
    const now = new Date();
    viewYear = now.getFullYear();
    viewMonth = now.getMonth() + 1;
    selectedDateKey = formatDateKey(viewYear, viewMonth, now.getDate());
    if (!editingReminderId) {
      const inpDate = $('inp-cal-rem-date') as HTMLInputElement | null;
      if (inpDate) inpDate.value = selectedDateKey;
    }
    renderMonthGrid();
    renderSelectedDayPane();
  });

  // Quick time presets
  document.querySelectorAll<HTMLButtonElement>('#calendar-studio-modal [data-cal-quick-min]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const addMin = Number(btn.dataset.calQuickMin || 5);
      const target = new Date(Date.now() + addMin * 60_000);
      const dk = formatDateKey(target.getFullYear(), target.getMonth() + 1, target.getDate());
      const inpDate = $('inp-cal-rem-date') as HTMLInputElement | null;
      const inpTime = $('inp-cal-rem-time') as HTMLInputElement | null;
      if (inpDate) inpDate.value = dk;
      if (inpTime) inpTime.value = formatTimeHm(target);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#calendar-studio-modal [data-cal-quick-hm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hm = btn.dataset.calQuickHm || '09:00';
      const inpTime = $('inp-cal-rem-time') as HTMLInputElement | null;
      if (inpTime) inpTime.value = hm;
    });
  });

  $('btn-cal-cancel-edit')?.addEventListener('click', () => resetFormToDefault(selectedDateKey));

  // Reminder create/edit submit
  $('cal-reminder-form')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const inpTitle = $('inp-cal-rem-title') as HTMLInputElement | null;
    const inpDate = $('inp-cal-rem-date') as HTMLInputElement | null;
    const inpTime = $('inp-cal-rem-time') as HTMLInputElement | null;
    const inpNote = $('inp-cal-rem-note') as HTMLTextAreaElement | null;
    const selCat = $('sel-cal-rem-cat') as HTMLSelectElement | null;
    const selRep = $('sel-cal-rem-repeat') as HTMLSelectElement | null;
    const chkPers = $('chk-cal-rem-persistent') as HTMLInputElement | null;

    const title = (inpTitle?.value || '').trim();
    const dateKey = inpDate?.value || selectedDateKey;
    const timeHm = inpTime?.value || '09:00';
    if (!title) return;

    const triggerAtMs = computeTriggerAtMs(dateKey, timeHm);
    const category = (selCat?.value || 'work') as ReminderCategory;
    const repeat = (selRep?.value || 'none') as ReminderRepeat;
    const persistent = chkPers ? chkPers.checked : true;
    const note = (inpNote?.value || '').trim();

    if (editingReminderId) {
      const target = reminders.find((r) => r.id === editingReminderId);
      if (target) {
        target.title = title;
        target.note = note;
        target.dateKey = dateKey;
        target.timeHm = timeHm;
        target.triggerAtMs = triggerAtMs;
        target.category = category;
        target.repeat = repeat;
        target.persistentUntilDismissed = persistent;
        target.completed = false;
        target.ringing = false;
        target.firstRangAtMs = undefined;
        target.lastNagAtMs = undefined;
      }
      depsRef?.speakMessage(`[LỊCH HẸN] Đã cập nhật lịch hẹn "${title}" lúc ${timeHm} ngày ${dateKey}.`);
    } else {
      const next: CalendarReminder = {
        id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title,
        note,
        dateKey,
        timeHm,
        triggerAtMs,
        category,
        repeat,
        persistentUntilDismissed: persistent,
        completed: false,
        ringing: false,
        createdAtMs: Date.now(),
      };
      reminders.push(next);
      depsRef?.speakMessage(
        `[LỊCH HẸN] Đã hẹn "${title}" vào ${timeHm} ngày ${dateKey}${persistent ? ' (nhắc liên tục tới khi tắt)' : ''}.`
      );
    }

    selectedDateKey = dateKey;
    const { year, month } = parseDateKey(dateKey);
    viewYear = year;
    viewMonth = month;
    saveReminders();
    resetFormToDefault(selectedDateKey);
    renderActiveTab();
    tickRemindersAndClock();
  });

  // Reminders tab filters & actions
  document.querySelectorAll<HTMLButtonElement>('#calendar-studio-modal [data-cal-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.calFilter as typeof reminderFilter | undefined;
      if (!f) return;
      reminderFilter = f;
      renderAllRemindersPane();
    });
  });

  $('btn-cal-dismiss-all-ringing')?.addEventListener('click', () => dismissAllRingingReminders());
  $('btn-cal-new-from-rem')?.addEventListener('click', () => {
    activeTab = 'calendar';
    resetFormToDefault(selectedDateKey);
    renderActiveTab();
    ($('inp-cal-rem-title') as HTMLInputElement | null)?.focus();
  });

  // Floating Persistent Alarm Banner controls
  $('btn-cal-alarm-dismiss')?.addEventListener('click', () => {
    const id = $('calendar-alarm-banner')?.dataset.activeReminderId;
    if (id) dismissReminder(id);
  });
  $('btn-cal-alarm-snooze-5')?.addEventListener('click', () => {
    const id = $('calendar-alarm-banner')?.dataset.activeReminderId;
    if (id) snoozeReminder(id, 5);
  });
  $('btn-cal-alarm-snooze-15')?.addEventListener('click', () => {
    const id = $('calendar-alarm-banner')?.dataset.activeReminderId;
    if (id) snoozeReminder(id, 15);
  });
  $('btn-cal-alarm-open-all')?.addEventListener('click', () => {
    openCalendarStudio('reminders');
  });

  // Close when another modal opens or Escape is pressed
  window.addEventListener('duck-close-other-modals', (ev) => {
    const except = (ev as CustomEvent<{ except?: string }>).detail?.except;
    if (except !== 'calendar' && isOpen) {
      toggleCalendarStudio(false);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) {
      toggleCalendarStudio(false);
    }
  });

  // Run 1-second persistent reminder alarm & clock loop
  if (alarmTickerId !== null) window.clearInterval(alarmTickerId);
  alarmTickerId = window.setInterval(tickRemindersAndClock, 1000);
  // Check immediately on startup for any missed/persistent un-dismissed alarms
  window.setTimeout(tickRemindersAndClock, 1200);
}
