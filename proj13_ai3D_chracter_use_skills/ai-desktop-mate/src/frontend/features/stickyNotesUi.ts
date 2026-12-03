import { invoke } from '@tauri-apps/api/core';
import { appState } from '../../core/state';
import { fireAnimationTrigger } from '../../core/animationBinder';
import { spawnParticles } from '../../core/particles';
import { playAlertBeep, playSuccessChimeSound } from '../../core/soundFx';
import { ScheduledNoteEntry } from '../../core/types';
import { makeDialogDraggable } from '../dialogs/dragHelper';

export interface StickyNotesUiDeps {
  syncHitboxToRust: (force: boolean) => void;
  speakMessage: (msg: string) => void;
  toggleBubbleVisibility: (forceState?: boolean) => void;
  showSuggestionButtons: (onAccept: () => void, onDismiss: () => void) => void;
}

let savedDeps: StickyNotesUiDeps | null = null;
let stickyNotesWidget: HTMLDivElement | null = null;
let stickyNotesListEl: HTMLDivElement | null = null;
let stickyContentInputEl: HTMLInputElement | null = null;
let scheduledNotesList: ScheduledNoteEntry[] = [];
let isStickyWidgetOpen = false;

export function initStickyNotesUi(deps: StickyNotesUiDeps) {
  savedDeps = deps;
}

export function getStickyNotesWidgetEl(): HTMLDivElement | null {
  return stickyNotesWidget;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getTodayDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function getCurrentHHMM(): string {
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function addMinutesHHMM(baseHHMM: string, deltaMin: number): string {
  const d = new Date();
  if (/^\d{2}:\d{2}$/.test(baseHHMM)) {
    const [hh, mm] = baseHHMM.split(':').map(Number);
    d.setHours(hh, mm, 0, 0);
  }
  d.setMinutes(d.getMinutes() + deltaMin);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

async function migrateLegacyStickyNotes() {
  try {
    const raw = localStorage.getItem('mate_sticky_notes');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item.text === 'string' && item.text.trim()) {
          await invoke('schedule_note_add', {
            content: item.text.trim(),
            scheduleTime: '',
            repeatDaily: false,
          }).catch(() => { });
        }
      }
    }
    localStorage.removeItem('mate_sticky_notes');
  } catch { }
}

function renderStickyNotes() {
  if (!stickyNotesWidget || !stickyNotesListEl) return;
  stickyNotesListEl.innerHTML = '';

  stickyNotesWidget.style.display = isStickyWidgetOpen ? 'flex' : 'none';

  if (scheduledNotesList.length === 0) {
    const empty = document.createElement('div');
    empty.style.cssText = 'font-size:10.5px;color:#94a3b8;padding:4px 2px;';
    empty.textContent = 'Chưa có ghi chú hay lịch nhắc nào trong SQLite.';
    stickyNotesListEl.appendChild(empty);
    savedDeps?.syncHitboxToRust(true);
    return;
  }

  scheduledNotesList.forEach((note) => {
    const card = document.createElement('div');
    card.className = `sticky-note-item${note.is_done ? ' done' : ''}`;

    const hdr = document.createElement('div');
    hdr.className = 'sticky-note-header';

    const leftMeta = document.createElement('div');
    leftMeta.style.cssText = 'display:flex;align-items:center;gap:5px;min-width:0;';

    const doneChk = document.createElement('input');
    doneChk.type = 'checkbox';
    doneChk.checked = note.is_done;
    doneChk.title = 'Đánh dấu đã hoàn thành';
    doneChk.addEventListener('change', () => {
      void invoke('schedule_note_toggle_done', {
        id: note.id,
        isDone: doneChk.checked,
      })
        .then(() => {
          if (doneChk.checked) fireAnimationTrigger('tool', 'sticky_note', 'success');
          return loadScheduledNotesFromSqlite(false);
        })
        .catch(() => { });
    });

    const badgeSpan = document.createElement('span');
    badgeSpan.className = 'sticky-schedule-badge';
    if (note.schedule_time) {
      badgeSpan.textContent = note.repeat_daily
        ? `[HẰNG NGÀY ${note.schedule_time}]`
        : `[HẸN ${note.schedule_time}]`;
    } else {
      badgeSpan.style.color = '#fcd34d';
      badgeSpan.textContent = '[GHI CHÚ]';
    }

    leftMeta.appendChild(doneChk);
    leftMeta.appendChild(badgeSpan);

    const acts = document.createElement('div');
    acts.className = 'sticky-note-actions';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'sticky-mini-btn';
    saveBtn.textContent = 'Lưu Desktop';
    saveBtn.title = 'Lưu ghi chú này vào Desktop/Duck_AI_Notes.txt';
    saveBtn.addEventListener('click', () => {
      const label = note.schedule_time ? `Lịch ${note.schedule_time}` : 'Ghi chú';
      void invoke<string>('save_sticky_note_to_desktop', {
        content: note.content,
        title: label,
      })
        .then((p) => {
          playSuccessChimeSound(appState.posX);
          savedDeps?.speakMessage(`[GHI CHÚ] Đã lưu ra file: ${p}`);
        })
        .catch((err) => {
          savedDeps?.speakMessage(`[LỖI LƯU NOTE] ${String(err)}`);
        });
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'sticky-mini-btn danger';
    delBtn.textContent = 'x';
    delBtn.title = 'Xóa mục này';
    delBtn.addEventListener('click', () => {
      void invoke('schedule_note_delete', { id: note.id })
        .then(() => void loadScheduledNotesFromSqlite(false))
        .catch(() => { });
    });

    acts.appendChild(saveBtn);
    acts.appendChild(delBtn);
    hdr.appendChild(leftMeta);
    hdr.appendChild(acts);

    const txt = document.createElement('div');
    txt.className = 'sticky-note-text';
    txt.textContent = note.content;

    card.appendChild(hdr);
    card.appendChild(txt);
    stickyNotesListEl!.appendChild(card);
  });

  savedDeps?.syncHitboxToRust(true);
}

export function ensureStickyNotesWidget() {
  if (stickyNotesWidget) return;
  const host = document.getElementById('app-ui') || document.body;
  const widget = document.createElement('div');
  widget.id = 'sticky-notes-widget';

  const header = document.createElement('div');
  header.className = 'sticky-widget-header';

  const title = document.createElement('div');
  title.className = 'sticky-widget-title';
  title.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/></svg><span>Ghi chú &amp; Lịch hẹn</span>`;

  const actions = document.createElement('div');
  actions.className = 'sticky-widget-actions';

  const btnClearAll = document.createElement('button');
  btnClearAll.type = 'button';
  btnClearAll.className = 'sticky-mini-btn danger';
  btnClearAll.textContent = 'Xóa hết';
  btnClearAll.title = 'Xóa toàn bộ ghi chú và lịch hẹn trong SQLite';
  btnClearAll.addEventListener('click', () => {
    void clearStickyNotes().then((msg) => savedDeps?.speakMessage(msg));
  });

  const btnCollapse = document.createElement('button');
  btnCollapse.type = 'button';
  btnCollapse.className = 'sticky-mini-btn';
  btnCollapse.textContent = 'Thu gọn';
  btnCollapse.title = 'Ẩn bảng ghi chú (lịch hẹn vẫn chạy ngầm)';
  btnCollapse.addEventListener('click', () => {
    toggleStickyNotesWidget(false);
  });

  actions.appendChild(btnClearAll);
  actions.appendChild(btnCollapse);
  header.appendChild(title);
  header.appendChild(actions);

  const compose = document.createElement('div');
  compose.className = 'sticky-compose-box';

  const textInput = document.createElement('input');
  textInput.type = 'text';
  textInput.className = 'sticky-input';
  textInput.placeholder = 'Nhập ghi chú hoặc nội dung cần nhắc...';
  stickyContentInputEl = textInput;

  const rowMid = document.createElement('div');
  rowMid.className = 'sticky-compose-row';

  const timeInput = document.createElement('input');
  timeInput.type = 'time';
  timeInput.className = 'sticky-time-input';
  timeInput.title = 'Giờ thông báo nhắc nhở (để trống nếu chỉ ghi chú)';

  const dailyLabel = document.createElement('label');
  dailyLabel.className = 'sticky-daily-label';
  const dailyChk = document.createElement('input');
  dailyChk.type = 'checkbox';
  const dailyTxt = document.createElement('span');
  dailyTxt.textContent = 'Hàng ngày';
  dailyLabel.appendChild(dailyChk);
  dailyLabel.appendChild(dailyTxt);

  const btnAdd = document.createElement('button');
  btnAdd.type = 'button';
  btnAdd.className = 'sticky-add-btn';
  btnAdd.textContent = 'Thêm lịch';

  rowMid.appendChild(timeInput);
  rowMid.appendChild(dailyLabel);
  rowMid.appendChild(btnAdd);

  const chipRow = document.createElement('div');
  chipRow.className = 'sticky-chip-row';
  const presets: Array<{ label: string; mins: number | null }> = [
    { label: '+10p', mins: 10 },
    { label: '+30p', mins: 30 },
    { label: '+1h', mins: 60 },
    { label: 'Không giờ', mins: null },
  ];
  presets.forEach((p) => {
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'sticky-chip-btn';
    c.textContent = p.label;
    c.addEventListener('click', () => {
      if (p.mins === null) {
        timeInput.value = '';
      } else {
        timeInput.value = addMinutesHHMM('', p.mins);
      }
    });
    chipRow.appendChild(c);
  });

  const handleComposeSubmit = () => {
    const val = textInput.value.trim();
    if (!val) {
      textInput.focus();
      return;
    }
    const tVal = timeInput.value.trim();
    const dailyVal = dailyChk.checked;
    textInput.value = '';
    timeInput.value = '';
    dailyChk.checked = false;
    void pinStickyNote(val, false, tVal, dailyVal).then((msg) => savedDeps?.speakMessage(msg));
  };

  btnAdd.addEventListener('click', handleComposeSubmit);
  textInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      handleComposeSubmit();
    }
  });

  compose.appendChild(textInput);
  compose.appendChild(rowMid);
  compose.appendChild(chipRow);

  const listEl = document.createElement('div');
  listEl.id = 'sticky-notes-list';

  widget.appendChild(header);
  widget.appendChild(compose);
  widget.appendChild(listEl);
  host.appendChild(widget);

  stickyNotesWidget = widget;
  stickyNotesListEl = listEl;
  makeDialogDraggable(widget, '.sticky-widget-header', (force) => savedDeps?.syncHitboxToRust(force), {
    minWidth: 260,
    minHeight: 200,
  });
  renderStickyNotes();
}

export function toggleStickyNotesWidget(forceState?: boolean) {
  ensureStickyNotesWidget();
  isStickyWidgetOpen = forceState !== undefined ? forceState : !isStickyWidgetOpen;
  if (stickyNotesWidget) {
    stickyNotesWidget.style.display = isStickyWidgetOpen ? 'flex' : 'none';
  }
  if (isStickyWidgetOpen) {
    fireAnimationTrigger('event', 'panel:sticky-notes-widget', 'enter');
    void loadScheduledNotesFromSqlite(false);
    stickyContentInputEl?.focus();
  }
  savedDeps?.syncHitboxToRust(true);
}

export async function loadScheduledNotesFromSqlite(
  autoOpenIfPending = false
): Promise<ScheduledNoteEntry[]> {
  try {
    await migrateLegacyStickyNotes();
    scheduledNotesList = await invoke<ScheduledNoteEntry[]>('schedule_note_list');
    if (autoOpenIfPending && scheduledNotesList.some((n) => !n.is_done)) {
      isStickyWidgetOpen = true;
      if (stickyNotesWidget) stickyNotesWidget.style.display = 'flex';
    }
    renderStickyNotes();
    return scheduledNotesList;
  } catch {
    return [];
  }
}

export async function pinStickyNote(
  text: string,
  saveToDesktop = false,
  scheduleTime = '',
  repeatDaily = false
): Promise<string> {
  const cleaned = text.trim();
  if (!cleaned) {
    return '[GHI CHÚ] Nội dung ghi chú đang trống!';
  }
  ensureStickyNotesWidget();
  isStickyWidgetOpen = true;

  const cleanTime = scheduleTime.trim();
  fireAnimationTrigger('tool', 'sticky_note', 'start');
  try {
    await invoke<ScheduledNoteEntry>('schedule_note_add', {
      content: cleaned,
      scheduleTime: cleanTime,
      repeatDaily,
    });
    await loadScheduledNotesFromSqlite(false);
  } catch (err) {
    fireAnimationTrigger('tool', 'sticky_note', 'error');
    return `[LỖI LƯU LỊCH HẸN] ${String(err)}`;
  }

  fireAnimationTrigger('tool', 'sticky_note', 'success');
  playSuccessChimeSound(appState.posX);
  spawnParticles(appState.posX, appState.posY - 100, 10, 0xfbbf24);

  const timeDesc = cleanTime
    ? ` (Nhắc lúc ${cleanTime}${repeatDaily ? ' hàng ngày' : ''})`
    : '';

  if (saveToDesktop) {
    try {
      const savedPath = await invoke<string>('save_sticky_note_to_desktop', {
        content: cleaned,
        title: cleanTime ? `Lịch ${cleanTime}` : 'Ghi chú nhanh',
      });
      return `[GHI CHÚ & LỊCH HẸN] Đã lưu${timeDesc} vào SQLite và xuất file Desktop (${savedPath})!`;
    } catch (err) {
      return `[GHI CHÚ & LỊCH HẸN] Đã lưu${timeDesc} vào SQLite (lỗi ghi file: ${String(err)}).`;
    }
  }
  return `[GHI CHÚ & LỊCH HẸN] Đã lưu "${cleaned.slice(0, 44)}${cleaned.length > 44 ? '...' : ''}"${timeDesc} vào SQLite!`;
}

export async function clearStickyNotes(): Promise<string> {
  await invoke('schedule_note_clear_all').catch(() => { });
  scheduledNotesList = [];
  renderStickyNotes();
  return '[GHI CHÚ & LỊCH HẸN] Đã xóa sạch toàn bộ ghi chú và lịch hẹn trong SQLite!';
}

export function checkScheduledNotesTick() {
  if (scheduledNotesList.length === 0) return;
  const nowHHMM = getCurrentHHMM();
  const todayKey = getTodayDateStr();

  for (const note of scheduledNotesList) {
    if (
      !note.is_done &&
      note.schedule_time &&
      note.schedule_time === nowHHMM &&
      note.last_triggered_date !== todayKey
    ) {
      note.last_triggered_date = todayKey;
      void invoke('schedule_note_mark_triggered', {
        id: note.id,
        dateKey: todayKey,
        newScheduleTime: null,
      }).catch(() => { });

      isStickyWidgetOpen = true;
      renderStickyNotes();

      if (!appState.isBubbleVisible) {
        savedDeps?.toggleBubbleVisibility(true);
      }
      appState.setState('ALERT');
      appState.setExpression('surprised', 4.5);
      spawnParticles(appState.posX, appState.posY - 100, 14, 0xfbbf24);
      fireAnimationTrigger('event', 'schedule_alarm', 'enter');
      playAlertBeep(appState.posX);
      window.setTimeout(() => playSuccessChimeSound(appState.posX), 260);

      void invoke('post_notification', {
        source: 'web',
        appOrOrigin: 'Lịch hẹn Duck AI',
        title: `Nhắc việc ${note.schedule_time}`,
        body: note.content,
      }).catch(() => { });

      savedDeps?.speakMessage(
        `[LỊCH HẸN ${note.schedule_time}] ${note.content} — Bấm "Đồng ý" để đánh dấu Xong, hoặc "Để sau" để báo lại sau 5 phút!`
      );
      savedDeps?.showSuggestionButtons(
        () => {
          if (!note.repeat_daily) {
            void invoke('schedule_note_toggle_done', { id: note.id, isDone: true })
              .then(() => void loadScheduledNotesFromSqlite(false))
              .catch(() => { });
          }
          appState.setExpression('happy', 3.0);
          savedDeps?.speakMessage(`[HOÀN TẤT LỊCH HẸN] Đã xác nhận xong: "${note.content}"!`);
        },
        () => {
          const snoozeTime = addMinutesHHMM(note.schedule_time, 5);
          note.schedule_time = snoozeTime;
          note.last_triggered_date = '';
          void invoke('schedule_note_mark_triggered', {
            id: note.id,
            dateKey: '',
            newScheduleTime: snoozeTime,
          })
            .then(() => void loadScheduledNotesFromSqlite(false))
            .catch(() => { });
          fireAnimationTrigger('tool', 'sticky_note', 'success');
          savedDeps?.speakMessage(`[BÁO LẠI] Sẽ nhắc lại việc "${note.content}" vào lúc ${snoozeTime}!`);
        }
      );
      break;
    }
  }
}
