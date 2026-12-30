import { chatIcon } from '../components/chatVisuals';
import { chatLog, toolSource } from '../../core/chatDiagnostics';
import { createMarkdownStream } from './streamMarkdown';
import { toolNote } from './toolNotes';
import { invoke } from '@tauri-apps/api/core';
import { hasPendingTurn, queueSessionAction } from '../../core/workspaceSession';
import { fireAnimationTrigger } from '../../core/animationBinder';
import {
  EditableSkillFileInfo,
  LiveWebAppRecord,
  PackCatalogSummary,
  PackExecResult,
  RichTurnMeta,
  RouterStatusPayload,
  SkillEvolutionPayload,
  SkillSourcePayload,
  WorkspaceOutputFile,
  WsChatMessageRecord,
  WsChatSessionSummary,
} from '../../core/types';
import { makeDialogDraggable } from '../dialogs/dragHelper';
import {
  deleteLiveWebAppById,
  getOpenLiveWebAppId,
  toggleLiveWebAppByRecord,
} from './liveWebEggUi';
import { getPinnedChatFiles, renderPinnedChatFilesBar } from './pinnedChatFiles';

interface StoredTableData {
  headers: string[];
  rows: string[][];
}

let activeSessionId = '';
let sessionWrites = Promise.resolve();

function reportSessionError(error: unknown) {
  console.error('[WORKSPACE] Lỗi lịch sử chat', error);
  onSpeakCallback?.('[WORKSPACE] Không thể đọc hoặc lưu lịch sử chat. ' + String(error));
}

function changeSession(action: () => Promise<void>) {
  return queueSessionAction(async () => {
    await sessionWrites;
    await action();
  }).catch(reportSessionError);
}

function saveMessage(role: 'user' | 'assistant', content: string, meta: RichTurnMeta | null) {
  const sessionId = activeSessionId;
  const metaJson = JSON.stringify(meta ?? {});
  sessionWrites = sessionWrites.then(async () => {
    if (!sessionId && !activeSessionId) {
      const list = await invoke<WsChatSessionSummary[]>('ws_session_list');
      if (!list.length) throw new Error('Không tìm thấy phiên chat.');
      activeSessionId = list[0].session_id;
    }
    await invoke('ws_session_append', {
      sessionId: sessionId || activeSessionId, role, content, metaJson,
    });
  }).catch(reportSessionError);
  return sessionWrites;
}
let studioMode: 'create' | 'rewrite' = 'create';
let selectedPack = 'auto_skills';
let selectedModule = '';
let editableSkillsCache: EditableSkillFileInfo[] = [];
const tablesRegistry = new Map<string, StoredTableData>();
const imageDataUrlCache = new Map<string, string>();
let tableCounter = 0;
let sessionCharCount = 0;
let sessionMsgCount = 0;

function updateWorkspaceTokenMeter(compactedTag = false) {
  const el = document.getElementById('dws-token-meter');
  if (!el) return;
  const estTokens = Math.max(0, Math.ceil(sessionCharCount / 3.8));
  el.textContent = sessionMsgCount
    ? `${compactedTag ? 'Đã nén · ' : ''}${sessionMsgCount} tin nhắn · ~${estTokens.toLocaleString('vi-VN')} token`
    : 'Hội thoại mới';
}

let sendChatCallback: ((text: string, imagePaths?: string[]) => void) | null = null;
let syncHitboxCallback: (() => void) | null = null;
let onSpeakCallback: ((msg: string) => void) | null = null;
let attachFilesCallback: ((files: File[]) => Promise<void>) | null = null;

interface PastedClipboardImage {
  path: string;
  dataUrl: string;
}
let pendingWorkspacePastedImages: PastedClipboardImage[] = [];
const drafts = new Map<string, { text: string; images: PastedClipboardImage[] }>();

function resizeComposer() {
  const input = document.querySelector<HTMLTextAreaElement>('#dws-chat-input');
  if (!input || !input.clientWidth) return;
  input.style.height = 'auto';
  input.style.height = Math.max(42, input.scrollHeight) + 'px';
}

function switchDraft(nextId: string) {
  const input = document.querySelector<HTMLTextAreaElement>('#dws-chat-input');
  if (!input || !activeSessionId || nextId === activeSessionId) return;
  if (input.value || pendingWorkspacePastedImages.length) {
    drafts.set(activeSessionId, { text: input.value, images: pendingWorkspacePastedImages });
  } else {
    drafts.delete(activeSessionId);
  }
  const next = drafts.get(nextId);
  drafts.delete(nextId);
  input.value = next?.text ?? '';
  pendingWorkspacePastedImages = next?.images ?? [];
  renderWorkspacePastePreview();
  resizeComposer();
}

function normalizedTitle(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
}

function setHistoryVisible(visible: boolean) {
  document.getElementById('dws-view-chat')?.classList.toggle('dws-hide-side', !visible);
  document.getElementById('dws-sidebar-toggle')?.setAttribute('aria-expanded', String(visible));
  const drawerOpen = visible && document.getElementById('duck-workspace-modal')?.classList.contains('dws-drawer');
  document.getElementById('dws-chat-main-pane')?.toggleAttribute('inert', !!drawerOpen);
}

function closeHistoryDrawer() {
  if (document.getElementById('duck-workspace-modal')?.classList.contains('dws-drawer')) {
    setHistoryVisible(false);
  }
}

function filterSessions() {
  const search = document.querySelector<HTMLInputElement>('#inp-dws-session-search');
  const query = normalizedTitle(search?.value ?? '');
  let visible = 0;
  document.querySelectorAll<HTMLElement>('#dws-session-list [data-search]').forEach(row => {
    row.hidden = !row.dataset.search?.includes(query);
    if (!row.hidden) visible++;
  });
  const empty = document.getElementById('dws-session-empty');
  if (empty) empty.hidden = !query || visible > 0;
}

function showToolCount(count: number | null) {
  const pill = document.getElementById('dws-tools-pill');
  if (pill) pill.textContent = count === null ? 'Chưa tải được kho' : count.toLocaleString('vi-VN') + ' công cụ';
  const badge = document.getElementById('tf-packs-count');
  if (badge && count !== null) badge.textContent = count.toLocaleString('vi-VN');
}

function renderWorkspacePastePreview() {
  const strip = document.getElementById('dws-paste-preview');
  if (!strip) return;
  strip.innerHTML = '';
  if (pendingWorkspacePastedImages.length === 0) {
    strip.style.display = 'none';
    return;
  }
  strip.style.display = 'flex';
  pendingWorkspacePastedImages.forEach((item, idx) => {
    const chip = document.createElement('div');
    chip.style.cssText =
      'position:relative;display:inline-flex;align-items:center;gap:6px;padding:4px 6px;border-radius:8px;background:rgba(30,41,59,0.92);border:1px solid rgba(56,189,248,0.45);';
    const thumb = document.createElement('img');
    thumb.src = item.dataUrl;
    thumb.alt = 'Clipboard screenshot';
    thumb.style.cssText = 'width:46px;height:36px;object-fit:cover;border-radius:5px;display:block;';
    const lbl = document.createElement('span');
    lbl.style.cssText = 'font-size:10.5px;color:#cbd5e1;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    lbl.textContent = item.path.split(/[\\/]/).pop() || `clip_${idx + 1}.png`;
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.textContent = 'x';
    rmBtn.title = 'Gỡ ảnh';
    rmBtn.style.cssText =
      'width:18px;height:18px;border-radius:50%;border:1px solid rgba(248,113,113,0.5);background:rgba(239,68,68,0.2);color:#fecaca;font-size:10px;line-height:1;cursor:pointer;';
    rmBtn.addEventListener('click', () => {
      pendingWorkspacePastedImages.splice(idx, 1);
      renderWorkspacePastePreview();
    });
    chip.append(thumb, lbl, rmBtn);
    strip.appendChild(chip);
  });
}

function escHtml(s: string): string {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripTags(s: string): string {
  const el = document.createElement('div');
  el.innerHTML = s || '';
  return (el.textContent || '').trim();
}

function parseMdRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function isMdTableSep(line: string): boolean {
  return /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(line);
}

export function renderRichMarkdownHtml(md: string, streaming = false): string {
  let html = escHtml(md || '');
  html = html.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code.trim()}</code></pre>`);
  html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener" style="color:#38bdf8;">$1</a>'
  );

  const lines = html.split('\n');
  const out: string[] = [];
  let inList = false;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.includes('|') && i + 1 < lines.length && isMdTableSep(lines[i + 1])) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      const headers = parseMdRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|') && !isMdTableSep(lines[i])) {
        rows.push(parseMdRow(lines[i]));
        i++;
      }
      const tid = `dws_tbl_${++tableCounter}`;
      if (!streaming) tablesRegistry.set(tid, { headers, rows });
      const thead = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map((r) => `<tr>${headers.map((_, ci) => `<td>${r[ci] || ''}</td>`).join('')}</tr>`)
        .join('')}</tbody>`;
      out.push(`
        <div class="dws-table-wrap">
          <div class="dws-table-bar">
            <span>Bảng dữ liệu (${rows.length} dòng x ${headers.length} cột)</span>
            <div style="display:flex; gap:5px;">
              <button class="action-btn dws-tbl-zoom-btn" type="button" data-tid="${tid}" style="padding:2px 7px; font-size:10px;">Phóng to</button>
              <button class="action-btn dws-tbl-csv-btn" type="button" data-tid="${tid}" style="padding:2px 7px; font-size:10px;">Tải CSV</button>
              <button class="action-btn dws-tbl-copy-btn" type="button" data-tid="${tid}" style="padding:2px 7px; font-size:10px;">Sao chép</button>
            </div>
          </div>
          <div style="overflow-x:auto;"><table class="dws-table">${thead}${tbody}</table></div>
        </div>`);
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${line.replace(/^\s*[-*]\s+/, '')}</li>`);
    } else {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      if (/^###\s+/.test(line)) {
        out.push(`<h4 style="margin:6px 0 4px;color:#bae6fd;">${line.replace(/^###\s+/, '')}</h4>`);
      } else if (/^##\s+/.test(line)) {
        out.push(`<h3 style="margin:8px 0 5px;color:#7dd3fc;">${line.replace(/^##\s+/, '')}</h3>`);
      } else if (line.trim() === '---') {
        out.push('<hr style="border-color:#334155;margin:8px 0;"/>');
      } else if (line.trim() !== '') {
        out.push(`<p>${line}</p>`);
      }
    }
    i++;
  }
  if (inList) out.push('</ul>');
  return out.join('');
}

export function isWorkspaceModalOpen(): boolean {
  const el = document.getElementById('duck-workspace-modal');
  return Boolean(
    el &&
    el.style.display !== 'none' &&
    el.style.display !== '' &&
    window.getComputedStyle(el).display !== 'none'
  );
}

export function isLightboxModalOpen(): boolean {
  const el = document.getElementById('duck-lightbox-modal');
  return Boolean(
    el &&
    el.style.display !== 'none' &&
    el.style.display !== '' &&
    window.getComputedStyle(el).display !== 'none'
  );
}

export type WorkspaceMainTab = 'chat' | 'studio' | 'hub' | 'mcp';

let tabRevision = 0;
async function copyWorkspaceText(button: HTMLButtonElement, log: string) {
  const label = Array.from(button.childNodes);
  button.disabled = true;
  try {
    try {
      await navigator.clipboard.writeText(log);
    } catch {
      await invoke('set_clipboard_text', { text: log });
    }
    button.textContent = 'Đã sao chép';
  } catch {
    button.textContent = 'Lỗi sao chép';
  }
  setTimeout(() => { button.replaceChildren(...label); button.disabled = false; }, 1500);
}
export type StudioEngineType = 'python' | 'sandbox';

let onOpenBeforeShowCallback: (() => void) | null = null;

export function setStudioEngine(_engine: StudioEngineType = 'python') {
  const pyWrap = document.getElementById('dws-studio-python-wrap');
  if (pyWrap) pyWrap.style.display = 'flex';
  syncHitboxCallback?.();
}

export function toggleWorkspaceModal(
  force?: boolean,
  tab?: WorkspaceMainTab,
  engine?: StudioEngineType
) {
  const el = document.getElementById('duck-workspace-modal');
  if (!el) return;
  const isCurrentlyOpen = el.style.display !== 'none' && el.style.display !== '';
  const next = typeof force === 'boolean' ? force : !isCurrentlyOpen;
  if (next) {
    onOpenBeforeShowCallback?.();
  }
  if (!next) closeHistoryDrawer();
  el.style.display = next ? 'flex' : 'none';
  // Khi mở hội thoại to -> tắt alwaysOnTop để hành xử như cửa sổ Windows bình thường (kích hoạt Zalo là Zalo lên trên);
  // khi thu nhỏ/đóng -> bật lại alwaysOnTop cho con Vịt pet.
  void invoke('set_window_always_on_top', { alwaysOnTop: !next }).catch(() => { });
  document.getElementById('dock-btn-chat')?.classList.toggle('active', next);
  if (next) {
    if (tab) switchWorkspaceTab(tab);
    if (engine) setStudioEngine(engine);
    renderPinnedChatFilesBar();
    void refreshWorkspaceSidebarData();
  }
  syncHitboxCallback?.();
}

export function switchWorkspaceTab(tab: WorkspaceMainTab, tool?: string) {
  if (tab !== 'chat') closeHistoryDrawer();
  const revision = ++tabRevision;
  for (const key of ['chat', 'studio', 'hub', 'mcp']) {
    const btn = document.getElementById(key === 'mcp' ? 'dws-btn-mcp-control' : 'dws-tab-btn-' + key);
    btn?.classList.toggle('active', key === tab);
    btn?.setAttribute('aria-pressed', String(key === tab));
    document.getElementById('dws-view-' + key)?.classList.toggle('active', key === tab);
  }
  if (tab === 'mcp') {
    void import('./mcpControlCenterUi').then(m => {
      if (revision !== tabRevision) return;
      m.openMcpControlCenter(tool ? 'playground' : 'servers', tool);
      syncHitboxCallback?.();
    }).catch(reportSessionError);
  }
  if (tab === 'studio' && editableSkillsCache.length === 0) {
    void loadEditableSkillsIntoSelect();
  }
  syncHitboxCallback?.();
}

function openImageLightbox(dataUrl: string, title: string) {
  const modal = document.getElementById('duck-lightbox-modal');
  const titleEl = document.getElementById('dws-lightbox-title');
  const bodyEl = document.getElementById('dws-lightbox-body');
  const dlEl = document.getElementById('dws-lightbox-download') as HTMLAnchorElement | null;
  if (!modal || !bodyEl) return;
  if (titleEl) titleEl.textContent = title || 'Xem ảnh chi tiết';
  if (dlEl) {
    dlEl.style.display = 'inline-flex';
    dlEl.href = dataUrl;
    dlEl.download = title || 'duck_output.png';
  }
  bodyEl.innerHTML = `<img src="${dataUrl}" alt="${escHtml(title)}" style="max-width:88vw; max-height:76vh; border-radius:8px; object-fit:contain; display:block; margin:0 auto;" />`;
  modal.style.display = 'flex';
  syncHitboxCallback?.();
}

function openTableLightbox(tid: string) {
  const tbl = tablesRegistry.get(tid);
  const modal = document.getElementById('duck-lightbox-modal');
  const titleEl = document.getElementById('dws-lightbox-title');
  const bodyEl = document.getElementById('dws-lightbox-body');
  const dlEl = document.getElementById('dws-lightbox-download');
  if (!tbl || !modal || !bodyEl) return;
  if (titleEl) titleEl.textContent = `Bảng dữ liệu phóng to (${tbl.rows.length} dòng x ${tbl.headers.length} cột)`;
  if (dlEl) dlEl.style.display = 'none';
  const thead = `<thead><tr>${tbl.headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>`;
  const tbody = `<tbody>${tbl.rows
    .map((r) => `<tr>${tbl.headers.map((_, ci) => `<td>${r[ci] || ''}</td>`).join('')}</tr>`)
    .join('')}</tbody>`;
  bodyEl.innerHTML = `<table class="dws-table" style="font-size:13px;">${thead}${tbody}</table>`;
  modal.style.display = 'flex';
  syncHitboxCallback?.();
}

function closeLightbox() {
  const modal = document.getElementById('duck-lightbox-modal');
  if (modal) modal.style.display = 'none';
  syncHitboxCallback?.();
}

function downloadTableAsCsv(tid: string) {
  const tbl = tablesRegistry.get(tid);
  if (!tbl) return;
  const escCsv = (v: string) => `"${stripTags(v).replace(/"/g, '""')}"`;
  const lines = [
    tbl.headers.map(escCsv).join(','),
    ...tbl.rows.map((r) => tbl.headers.map((_, ci) => escCsv(r[ci] || '')).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${tid}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function resolveImageDataUrl(filePath: string): Promise<string | null> {
  if (imageDataUrlCache.has(filePath)) {
    return imageDataUrlCache.get(filePath)!;
  }
  try {
    const url = await invoke<string>('workspace_read_image_data_url', { filePath });
    imageDataUrlCache.set(filePath, url);
    return url;
  } catch {
    return null;
  }
}

export function openStudioForSuggestedSkill(modName: string, reqText: string) {
  toggleWorkspaceModal(true, 'studio', 'python');
  setStudioMode('create');
  const modInp = document.getElementById('dws-new-mod-input') as HTMLInputElement | null;
  const reqInp = document.getElementById('dws-requirement') as HTMLTextAreaElement | null;
  const errInp = document.getElementById('dws-error-ctx') as HTMLTextAreaElement | null;
  if (modInp) modInp.value = modName;
  if (reqInp) reqInp.value = reqText;
  if (errInp) errInp.value = '';
}

export async function openStudioForExistingSkill(
  pack: string,
  modName: string,
  errorCtx: string,
  suggestedReq?: string
) {
  toggleWorkspaceModal(true, 'studio', 'python');
  setStudioMode('rewrite');
  await loadEditableSkillsIntoSelect();
  const resolvedPack = pack || 'auto_skills';
  const key = `${resolvedPack}/${modName}`;
  const sel = document.getElementById('dws-skill-select') as HTMLSelectElement | null;
  if (sel) {
    const hasOpt = Array.from(sel.options).some((o) => o.value === key);
    if (!hasOpt && modName) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = `${resolvedPack} / ${modName}`;
      sel.appendChild(opt);
    }
    if (modName) {
      sel.value = key;
    }
  }
  selectedPack = resolvedPack;
  selectedModule = modName;
  const errInp = document.getElementById('dws-error-ctx') as HTMLTextAreaElement | null;
  if (errInp) errInp.value = errorCtx;
  const reqInp = document.getElementById('dws-requirement') as HTMLTextAreaElement | null;
  if (reqInp) {
    const autoReq =
      (suggestedReq || '').trim() ||
      (errorCtx.trim()
        ? `Khắc phục triệt để lỗi của skill ${modName} theo ngữ cảnh lỗi ở trên, đảm bảo xử lý tham số an toàn, trả về JSON chuẩn và pass toàn bộ Pytest.`
        : `Nâng cấp và tối ưu skill ${modName}, xử lý lỗi biên an toàn và đảm bảo pass toàn bộ Pytest.`);
    reqInp.value = autoReq;
  }
  const logEl = document.getElementById('dws-studio-log');
  if (logEl) {
    logEl.textContent = `[READY] Đã nạp ${selectedPack}/${selectedModule} và tự điền sẵn Yêu Cầu Sửa. Bạn có thể chỉnh lại hoặc bấm "AI Tự Đẻ Code + Pytest + Hot-Reload" để chạy ngay.`;
  }
  await loadSelectedSkillSource(selectedPack, selectedModule);
}

function isInternalLiveWebTrace(tr: RichTurnMeta['trace'][number]): boolean {
  return (
    tr.pack === 'live_web' ||
    tr.module_name === 'liveWebBuilder' ||
    tr.module_name === 'live_web_apps' ||
    tr.tool === 'create_live_web_app' ||
    tr.tool.startsWith('architect_blueprint_') ||
    tr.tool.startsWith('core_live_app_') ||
    tr.tool.startsWith('pro_feature_upgrade_')
  );
}

function splitSkillPackBlocks(raw: string): {
  prose: string;
  packBlocks: Array<{ label: string; payload: string }>;
} {
  const packBlocks: Array<{ label: string; payload: string }> = [];
  const prose = raw
    .replace(
      /\[SKILL PACK\s+([^\]]+)\]\s*(\[\s*\{[\s\S]*|\{\s*"[\s\S]*)/g,
      (_m, label: string, payload: string) => {
        packBlocks.push({
          label: label.replace(/`/g, '').trim(),
          payload: payload.trim(),
        });
        return '';
      }
    )
    .trim();
  return { prose, packBlocks };
}

function parseJsonOrRecoverRows(payload: string): {
  headers: string[];
  rows: string[][];
} | null {
  const trimmed = payload.trim();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    // Nếu chuỗi JSON bị cắt cụt bằng "..." -> cố khôi phục các object hoàn chỉnh trong mảng hoặc cặp key/value
    if (trimmed.startsWith('[')) {
      const recovered: Record<string, unknown>[] = [];
      const objMatches = trimmed.match(/\{[^{}]*\}/g);
      if (objMatches && objMatches.length > 0) {
        for (const m of objMatches) {
          try {
            const o = JSON.parse(m);
            if (o && typeof o === 'object' && !Array.isArray(o)) {
              recovered.push(o as Record<string, unknown>);
            }
          } catch {
            // skip partial object
          }
        }
      }
      if (recovered.length > 0) parsed = recovered;
    } else if (trimmed.startsWith('{')) {
      const recoveredObj: Record<string, unknown> = {};
      // Bắt các trường chuỗi hoàn chỉnh "key": "value" (kể cả có \n)
      const strPairRx = /"([^"]+)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
      let sm: RegExpExecArray | null;
      while ((sm = strPairRx.exec(trimmed)) !== null) {
        try {
          recoveredObj[sm[1]] = JSON.parse(`"${sm[2]}"`);
        } catch {
          recoveredObj[sm[1]] = sm[2];
        }
      }
      // Bắt thêm các trường số / boolean hoàn chỉnh
      const primPairRx = /"([^"]+)"\s*:\s*(-?\d+(?:\.\d+)?|true|false)/g;
      let pm: RegExpExecArray | null;
      while ((pm = primPairRx.exec(trimmed)) !== null) {
        if (!(pm[1] in recoveredObj)) recoveredObj[pm[1]] = pm[2];
      }
      if (Object.keys(recoveredObj).length > 0) parsed = recoveredObj;
    }
  }

  if (!parsed || typeof parsed !== 'object') return null;

  // Trường hợp 1: Mảng các object -> Bảng đa cột (Zing MP3, Processes, Search...)
  if (Array.isArray(parsed)) {
    const objs = parsed.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object' && !Array.isArray(x)));
    if (objs.length === 0) return null;
    const keySet = new Set<string>();
    for (const o of objs.slice(0, 30)) {
      for (const k of Object.keys(o)) keySet.add(k);
    }
    const headers = Array.from(keySet).slice(0, 8);
    const rows = objs.slice(0, 50).map((o) =>
      headers.map((h) => {
        const v = o[h];
        if (v === null || v === undefined) return '';
        return typeof v === 'object' ? JSON.stringify(v) : String(v);
      })
    );
    return { headers, rows };
  }

  // Trường hợp 2: Object key-value (vd XSKT có trường "details": "ĐB: ...\n1: ...") -> Bảng 2 cột rõ ràng
  const obj = parsed as Record<string, unknown>;
  const rows: string[][] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined) continue;
    if (typeof v === 'string' && v.includes('\n') && v.includes(':')) {
      for (const line of v.split(/\r?\n/)) {
        const clean = line.trim();
        if (!clean) continue;
        const colonIdx = clean.indexOf(':');
        if (colonIdx > 0 && colonIdx < 24) {
          rows.push([clean.slice(0, colonIdx).trim(), clean.slice(colonIdx + 1).trim()]);
        } else {
          rows.push([k, clean]);
        }
      }
    } else if (Array.isArray(v)) {
      rows.push([k, v.slice(0, 6).map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' | ')]);
    } else if (typeof v === 'object') {
      rows.push([k, JSON.stringify(v)]);
    } else {
      rows.push([k, String(v)]);
    }
  }
  if (rows.length === 0) return null;
  return { headers: ['Mục', 'Giá trị'], rows };
}

let packTableSeq = 0;

function appendPackDetailsDom(
  container: HTMLElement,
  packBlocks: Array<{ label: string; payload: string }>
) {
  for (const blk of packBlocks) {
    const tableData = parseJsonOrRecoverRows(blk.payload);
    if (tableData && tableData.rows.length > 0) {
      const tid = `tbl_pack_${++packTableSeq}`;
      tablesRegistry.set(tid, { headers: tableData.headers, rows: tableData.rows });

      const wrap = document.createElement('div');
      wrap.className = 'dws-table-wrap';

      const bar = document.createElement('div');
      bar.className = 'dws-table-bar';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = `${blk.label} (${tableData.rows.length} dòng)`;
      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;gap:5px;';

      const mkBtn = (text: string, onClick: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'action-btn';
        b.style.cssText = 'padding:2px 7px;font-size:10px;';
        b.textContent = text;
        b.addEventListener('click', onClick);
        return b;
      };
      actions.appendChild(mkBtn('Phóng To', () => openTableLightbox(tid)));
      actions.appendChild(mkBtn('Tải CSV', () => downloadTableAsCsv(tid)));
      actions.appendChild(
        mkBtn('Copy', () => {
          const tsv = [
            tableData.headers.join('\t'),
            ...tableData.rows.map((r) => r.join('\t')),
          ].join('\n');
          void navigator.clipboard?.writeText(tsv).catch(() => { });
        })
      );
      bar.appendChild(titleSpan);
      bar.appendChild(actions);
      wrap.appendChild(bar);

      const scrollDiv = document.createElement('div');
      scrollDiv.style.cssText = 'overflow-x:auto;max-height:280px;overflow-y:auto;';
      const table = document.createElement('table');
      table.className = 'dws-table';
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      for (const h of tableData.headers) {
        const th = document.createElement('th');
        th.textContent = h;
        htr.appendChild(th);
      }
      thead.appendChild(htr);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');
      for (const row of tableData.rows) {
        const tr = document.createElement('tr');
        for (const cell of row) {
          const td = document.createElement('td');
          td.textContent = cell;
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      scrollDiv.appendChild(table);
      wrap.appendChild(scrollDiv);
      container.appendChild(wrap);
      continue;
    }

    const details = document.createElement('details');
    details.className = 'dws-raw-pack-details';
    const summary = document.createElement('summary');
    summary.textContent = `Dữ liệu công cụ: ${blk.label}`;
    const pre = document.createElement('pre');
    pre.textContent = blk.payload;
    details.appendChild(summary);
    details.appendChild(pre);
    container.appendChild(details);
  }
}

async function appendWorkspaceMessageDom(
  role: 'user' | 'assistant',
  content: string,
  meta: RichTurnMeta | null,
  isLiveReply = false
) {
  const box = document.getElementById('dws-messages');
  if (!box) return;
  const div = document.createElement('div');
  div.className = `dws-msg ${role}`;

  if (role === 'user') {
    box.appendChild(div);
    sessionMsgCount += 1;
    sessionCharCount += (content || '').length;
    updateWorkspaceTokenMeter();

    const textNode = document.createElement('div');
    textNode.style.whiteSpace = 'pre-wrap';
    textNode.textContent = content;
    div.appendChild(textNode);

    if (meta?.image_paths && meta.image_paths.length > 0) {
      const thumbGrid = document.createElement('div');
      thumbGrid.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;';
      for (const fp of meta.image_paths) {
        const dataUrl = await resolveImageDataUrl(fp);
        if (!dataUrl) continue;
        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = fp.split(/[\\/]/).pop() || 'clipboard.png';
        img.style.cssText = 'max-width:160px;max-height:110px;border-radius:8px;border:1px solid rgba(255,255,255,0.28);cursor:pointer;object-fit:cover;';
        img.addEventListener('click', () => openImageLightbox(dataUrl, img.alt));
        thumbGrid.appendChild(img);
      }
      if (thumbGrid.children.length > 0) {
        div.appendChild(thumbGrid);
      }
    }

    const actRow = document.createElement('div');
    actRow.style.cssText = 'display:flex;justify-content:flex-end;margin-top:4px;';
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'dws-edit';
    editBtn.innerHTML = chatIcon('edit', 13) + 'Sửa &amp; gửi lại';
    editBtn.title = 'Đưa câu hỏi này xuống ô nhập liệu để chỉnh sửa';
    editBtn.addEventListener('click', () => {
      const inp = document.getElementById('dws-chat-input') as HTMLTextAreaElement | null;
      if (!inp) return;
      inp.value = content;
      resizeComposer();
      inp.focus();
      const end = inp.value.length;
      inp.setSelectionRange(end, end);
    });
    actRow.appendChild(editBtn);
    div.appendChild(actRow);

    if (!box.contains(div)) return;
    box.scrollTop = box.scrollHeight;
    return;
  }

  sessionMsgCount += 1;
  sessionCharCount += (content || '').length;
  updateWorkspaceTokenMeter();

  const contentWrap = document.createElement('div');
  contentWrap.className = 'dws-md';
  const { prose, packBlocks } = splitSkillPackBlocks(content);
  div.insertAdjacentHTML('afterbegin', '<div class="dws-author">' + chatIcon('chat', 17) + 'Duck AI</div>');
  box.appendChild(div);
  if (prose) contentWrap.innerHTML = renderRichMarkdownHtml(prose);
  div.appendChild(contentWrap);
  if (followLatest) box.scrollTop = box.scrollHeight;
  if (packBlocks.length > 0) {
    appendPackDetailsDom(div, packBlocks);
  }

  // Bind table buttons inside rendered markdown
  div.querySelectorAll('.dws-tbl-zoom-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-tid') || '';
      if (tid) openTableLightbox(tid);
    });
  });
  div.querySelectorAll('.dws-tbl-csv-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-tid') || '';
      if (tid) downloadTableAsCsv(tid);
    });
  });
  div.querySelectorAll('.dws-tbl-copy-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-tid') || '';
      const tbl = tablesRegistry.get(tid);
      if (!tbl) return;
      const tsv = [
        tbl.headers.map(stripTags).join('\t'),
        ...tbl.rows.map((r) => tbl.headers.map((_, ci) => stripTags(r[ci] || '')).join('\t')),
      ].join('\n');
      void navigator.clipboard.writeText(tsv).then(() => {
        btn.textContent = 'Đã chép';
        setTimeout(() => {
          btn.textContent = 'Sao chép';
        }, 1300);
      });
    });
  });

  // 1. Inline Images (charts, screenshots from outputs/)
  if (isLiveReply && meta) {
    const usedNames = (meta.trace || []).map((t) => String(t.tool || '').toLowerCase()).join(' ');
    const promptLower = String(meta.user_prompt || '').toLowerCase();
    if (/đa vũ trụ|multiverse|phân thân|triệu hồi vịt/.test(promptLower)) {
      fireAnimationTrigger('event', 'multiverse_rift', 'enter');
    } else if (/nguyên tố|hóa học|bảng tuần hoàn|phi hành gia|vũ trụ|periodic|chemistry|astronaut/.test(promptLower)) {
      fireAnimationTrigger('event', 'astro_chemistry', 'enter');
    } else if ((meta.image_paths && meta.image_paths.length > 0) || /chart|excel|plot|visual|graph/.test(usedNames)) {
      fireAnimationTrigger('event', 'chart_render', 'enter');
    } else if (/clean|kill|process|fix|debug|repair/.test(usedNames)) {
      fireAnimationTrigger('event', 'bug_squish_fix', 'enter');
    } else if (/mail|email|zalo|notif|cloud/.test(usedNames)) {
      fireAnimationTrigger('event', 'notif_incoming', 'enter');
    }
  }
  if (meta?.image_paths && meta.image_paths.length > 0) {
    const imgGrid = document.createElement('div');
    imgGrid.className = 'dws-img-grid';
    div.appendChild(imgGrid);

    for (const fp of meta.image_paths) {
      const dataUrl = await resolveImageDataUrl(fp);
      if (!dataUrl) continue;
      const fileName = fp.split(/[\\/]/).pop() || 'output.png';
      const card = document.createElement('div');
      card.className = 'dws-img-card';

      const img = document.createElement('img');
      img.src = dataUrl;
      img.alt = fileName;
      img.title = 'Bấm để phóng to Lightbox';
      img.addEventListener('click', () => openImageLightbox(dataUrl, fileName));

      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px;';
      const lbl = document.createElement('span');
      lbl.style.cssText = 'font-size:10.5px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      lbl.textContent = fileName;

      const btns = document.createElement('div');
      btns.style.cssText = 'display:flex;gap:4px;flex-shrink:0;';

      const zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.className = 'action-btn';
      zoomBtn.style.cssText = 'padding:2px 7px;font-size:10px;';
      zoomBtn.textContent = 'Phóng to';
      zoomBtn.addEventListener('click', () => openImageLightbox(dataUrl, fileName));

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'action-btn';
      openBtn.style.cssText = 'padding:2px 7px;font-size:10px;';
      openBtn.textContent = 'Mở File';
      openBtn.addEventListener('click', () => {
        void invoke('workspace_open_output_file', { filePath: fp });
      });

      btns.appendChild(zoomBtn);
      btns.appendChild(openBtn);
      bar.appendChild(lbl);
      bar.appendChild(btns);
      card.appendChild(img);
      card.appendChild(bar);
      imgGrid.appendChild(card);
    }
  }

  // 2. Suggested Missing Skill Banner (1-Click Auto-Birth + Retry OR Open Tab 2)
  if (meta?.suggested_skill) {
    const sug = meta.suggested_skill;
    const sugBox = document.createElement('div');
    sugBox.className = 'dws-suggest-box';

    const info = document.createElement('div');
    info.innerHTML = `
      <div style="font-weight:700;font-size:12px;color:#93c5fd;">[ĐỀ XUẤT TỰ ĐẺ SKILL MỚI] <code>${escHtml(sug.module_name)}</code></div>
      <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;">${escHtml(sug.requirement)}</div>
    `;

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:6px;flex-shrink:0;';

    const quickBirthBtn = document.createElement('button');
    quickBirthBtn.type = 'button';
    quickBirthBtn.className = 'studio-btn-primary';
    quickBirthBtn.style.cssText = 'padding:5px 10px;font-size:11px;';
    quickBirthBtn.textContent = 'Tự Đẻ & Chạy Lại Ngay';
    quickBirthBtn.addEventListener('click', async () => {
      quickBirthBtn.disabled = true;
      quickBirthBtn.textContent = 'Đang đẻ code + Pytest...';
      fireAnimationTrigger('event', 'skill_evolve_start', 'enter');
      try {
        const evRes = await invoke<SkillEvolutionPayload>('evolver_evolve_skill', {
          mode: 'create',
          pack: 'auto_skills',
          moduleName: sug.module_name,
          requirement: sug.requirement,
          errorContext: '',
          model: null,
          maxFixRounds: 3,
          liveSmokeTest: true,
        });
        if (evRes.ok) {
          quickBirthBtn.textContent = `Đã đẻ ${evRes.version}! Đang chạy lại...`;
          onSpeakCallback?.(
            `[SKILL EVOLVER] Đã tự đẻ thành công ${evRes.module_name} (${evRes.version}), vượt qua Pytest và nạp nóng ${evRes.total_tools_after_reload} tools!`
          );
          await loadEditableSkillsIntoSelect();
          if (meta.user_prompt) {
            sendChatCallback?.(meta.user_prompt);
          }
        } else {
          quickBirthBtn.disabled = false;
          quickBirthBtn.textContent = 'Cần chỉnh thêm (Mở Tab 2)';
          openStudioForSuggestedSkill(sug.module_name, sug.requirement);
          const logEl = document.getElementById('dws-studio-log');
          if (logEl) logEl.textContent = evRes.logs.join('\n') + '\n\n' + evRes.pytest_output;
        }
      } catch (err) {
        quickBirthBtn.disabled = false;
        quickBirthBtn.textContent = 'Lỗi (Thử lại)';
        onSpeakCallback?.(`[EVOLVER ERR] ${String(err)}`);
      }
    });

    const studioBtn = document.createElement('button');
    studioBtn.type = 'button';
    studioBtn.className = 'action-btn';
    studioBtn.style.cssText = 'padding:5px 9px;font-size:11px;';
    studioBtn.textContent = 'Mở Tab 2 Tùy Chỉnh';
    studioBtn.addEventListener('click', () => {
      openStudioForSuggestedSkill(sug.module_name, sug.requirement);
    });

    actions.appendChild(quickBirthBtn);
    actions.appendChild(studioBtn);
    sugBox.appendChild(info);
    sugBox.appendChild(actions);
    div.appendChild(sugBox);
  }

  // 2b. Live Web App Confirmation Card (rendered inline right inside the assistant message)
  if (meta?.web_app_confirm_prompt) {
    const reqPrompt = meta.web_app_confirm_prompt;
    const isRefine = meta.web_app_confirm_mode === 'refine';
    const targetTitle = meta.web_app_confirm_target_title || 'Web App hiện tại';
    const targetAppId = meta.web_app_confirm_target_id || undefined;
    const card = document.createElement('div');
    card.className = 'dws-web-confirm-card';
    card.style.cssText =
      'margin-top:8px;padding:10px 12px;border-radius:11px;background:rgba(14,165,233,0.14);border:1px solid rgba(56,189,248,0.48);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;';

    const info = document.createElement('span');
    info.style.cssText = 'font-size:12px;font-weight:600;color:#e0f2fe;';
    info.textContent = isRefine
      ? `[XÁC NHẬN SỬA WEB] Cập nhật "${targetTitle}" (giữ nguyên dữ liệu đã lưu)?`
      : '[XÁC NHẬN] Dựng & chạy thật Web App (Vịt sẽ đẻ quả trứng bay theo sau)?';

    const btns = document.createElement('div');
    btns.style.cssText = 'display:flex;gap:8px;flex-shrink:0;';

    const btnYes = document.createElement('button');
    btnYes.type = 'button';
    btnYes.textContent = isRefine ? 'Xác Nhận Sửa Web' : 'Xác Nhận Tạo Web';
    btnYes.style.cssText =
      'padding:6px 12px;border-radius:8px;border:1px solid rgba(56,189,248,0.65);background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;';

    const btnNo = document.createElement('button');
    btnNo.type = 'button';
    btnNo.textContent = 'Hủy';
    btnNo.style.cssText =
      'padding:6px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.38);background:rgba(30,41,59,0.85);color:#cbd5e1;font-size:11.5px;font-weight:600;cursor:pointer;';

    const btnCreateNew = isRefine ? document.createElement('button') : null;
    if (btnCreateNew) {
      btnCreateNew.type = 'button';
      btnCreateNew.textContent = 'Tạo Web Mới';
      btnCreateNew.style.cssText =
        'padding:6px 11px;border-radius:8px;border:1px solid rgba(52,211,153,0.55);background:rgba(16,185,129,0.18);color:#a7f3d0;font-size:11.5px;font-weight:700;cursor:pointer;';
    }

    const disableButtons = () => {
      btnYes.disabled = true;
      btnNo.disabled = true;
      btnYes.style.opacity = '0.55';
      btnNo.style.opacity = '0.55';
      if (btnCreateNew) {
        btnCreateNew.disabled = true;
        btnCreateNew.style.opacity = '0.55';
      }
    };

    const finalize = (approved: boolean, overrideMode?: 'create' | 'refine') => {
      disableButtons();
      const chosenMode = overrideMode || (isRefine ? 'refine' : 'create');
      info.textContent = approved
        ? chosenMode === 'refine'
          ? `[ĐÃ XÁC NHẬN] Đang nâng cấp "${targetTitle}"...`
          : overrideMode === 'create'
            ? '[ĐÃ CHUYỂN TẠO MỚI] Đang dựng Web App mới...'
            : '[ĐÃ XÁC NHẬN] Đang dựng & chạy thật Web App...'
        : isRefine
          ? '[ĐÃ HỦY] Đã bỏ qua sửa Web App.'
          : '[ĐÃ HỦY] Đã bỏ qua tạo Web App.';
      window.dispatchEvent(
        new CustomEvent('duck-web-app-confirm-decision', {
          detail: {
            approved,
            prompt: reqPrompt,
            mode: chosenMode,
            targetAppId: chosenMode === 'refine' ? targetAppId : undefined,
          },
        })
      );
    };

    btnYes.onclick = () => finalize(true);
    btnNo.onclick = () => finalize(false);
    if (btnCreateNew) {
      btnCreateNew.onclick = () => finalize(true, 'create');
      btns.append(btnYes, btnCreateNew, btnNo);
    } else {
      btns.append(btnYes, btnNo);
    }
    card.append(info, btns);
    div.appendChild(card);
  }

  // 2c. Live Web App Launch Card (rendered inside completed build response)
  if (meta?.live_web_app) {
    const webApp = meta.live_web_app;
    const launchCard = document.createElement('div');
    launchCard.className = 'dws-web-launch-card';
    launchCard.style.cssText =
      'margin-top:8px;padding:9px 12px;border-radius:11px;background:rgba(16,185,129,0.12);border:1px solid rgba(52,211,153,0.45);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;';

    const lbl = document.createElement('div');
    lbl.style.cssText = 'font-size:11.5px;color:#d1fae5;font-weight:600;';
    lbl.textContent = `[LIVE APP] ${webApp.title} · Ấn vào Trứng hoặc nút bên phải để mở`;

    const openAppBtn = document.createElement('button');
    openAppBtn.type = 'button';
    openAppBtn.textContent = 'Mở Web App Ngay';
    openAppBtn.style.cssText =
      'padding:6px 12px;border-radius:8px;border:1px solid rgba(52,211,153,0.65);background:linear-gradient(135deg,#059669,#0d9488);color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;flex-shrink:0;';
    openAppBtn.onclick = () => {
      window.dispatchEvent(
        new CustomEvent('duck-open-live-web-app', { detail: { app: webApp } })
      );
    };

    launchCard.append(lbl, openAppBtn);
    div.appendChild(launchCard);
  }

  if (meta) {
    const strip = document.createElement('div');
    strip.className = 'dws-sources';
    for (const item of meta.trace ?? []) {
      const pill = document.createElement('span');
      const source = toolSource(item.tool, item.pack);
      pill.className = 'dws-source';
      pill.dataset.source = source;
      pill.dataset.result = !item.ok ? 'error' : item.elapsed_ms >= 1500 ? 'slow' : 'ok';
      pill.textContent = `${source} · ${item.tool} · ${item.elapsed_ms} ms` +
        (item.error?.startsWith('[DENIED]') ? ' · Từ chối' : !item.ok ? ' · Lỗi' : item.elapsed_ms >= 1500 ? ' · Chậm' : '');
      pill.title = item.tool;
      strip.append(pill);
    }
    if (meta.route_mode === 'clock') {
      const local = document.createElement('span');
      local.textContent = 'Đồng hồ máy · ' + meta.elapsed_ms + ' ms · Không gọi model';
      strip.append(local);
    } else if (meta.stream_chunks !== undefined) {
      const info = document.createElement('span');
      info.textContent = meta.stream_chunks > 1
        ? `Stream · token đầu ${meta.first_token_ms ?? '?'} ms`
        : meta.stream_chunks === 1 ? 'Nhận 1 gói' : 'Không có token stream';
      strip.append(info);
    }
    const copy = document.createElement('button');
    copy.className = 'dws-log-button';
    copy.type = 'button';
    copy.innerHTML = chatIcon('log', 14) + 'Copy log';
    copy.title = 'Sao chép thời gian, nguồn công cụ và loại lỗi. Bỏ nội dung chat và tham số.';
    copy.addEventListener('click', () => void copyWorkspaceText(copy, chatLog(meta)));
    strip.append(copy);
    div.append(strip);
  }

  // 3. Tool Execution Waterfall Trace + Retry Failed Step + 1-Click Auto-Heal
  if (meta && meta.route_mode !== 'clock' && (meta.trace.length > 0 || meta.routed_tools.length > 0 || meta.route_mode)) {
    const details = document.createElement('details');
    details.className = 'dws-trace-box';
    if (meta.trace.some((t) => !t.ok)) details.open = true;

    const totalToolMs = meta.trace.reduce((acc, t) => acc + Number(t.elapsed_ms || 0), 0);
    const maxElapsed = Math.max(1, ...meta.trace.map((t) => Number(t.elapsed_ms || 0)));

    const summary = document.createElement('summary');
    summary.textContent = `${meta.engine} · ${(meta.elapsed_ms / 1000).toFixed(2)} s` +
      (meta.model_steps ? ` · ${meta.model_steps} lượt model` : '') +
      (meta.trace.length ? ` · ${meta.trace.length} lần gọi công cụ (${totalToolMs} ms)` : '');
    details.appendChild(summary);
    if (meta.route_mode) {
      const modes = { answer: 'Trả lời trực tiếp', casual: 'Trò chuyện ngắn', standard: 'Thông thường', tools: meta.trace.length ? 'Dùng công cụ' : 'Không chạy công cụ', deep: 'Phân tích sâu' };
      const timings = document.createElement('div');
      timings.textContent = `${modes[meta.route_mode]} · Chuẩn bị ngữ cảnh ${meta.context_ms ?? 0} ms`;
      timings.textContent += ` · ${meta.transport || (meta.failure_kind ? 'Lỗi kết nối model' : 'Nội bộ')} · ${meta.stream_chunks ?? 0} gói · ${meta.attempts ?? 0} lần thử`;
      details.appendChild(timings);
      if (meta.router_attempts?.length && (meta.router_attempts.length > 1 || meta.router_attempts[0].error)) {
        for (const attempt of meta.router_attempts) {
          const line = document.createElement('div');
          line.textContent = attempt.endpoint + ' · ' + attempt.ms + ' ms · ' + (attempt.error || 'Thành công');
          details.appendChild(line);
        }
      }
    }

    if (meta.routed_tools.length > 0) {
      const rLine = document.createElement('div');
      rLine.style.cssText = 'margin-top:5px;color:#94a3b8;font-size:11px;';
      rLine.textContent = `Công cụ được đề xuất · ${meta.routed_tools.join(', ')}`;
      details.appendChild(rLine);
    }

    for (const tr of meta.trace) {
      const row = document.createElement('div');
      row.className = 'dws-trace-row';
      row.style.flexDirection = 'column';
      row.style.alignItems = 'stretch';
      row.style.gap = '4px';

      const topLine = document.createElement('div');
      topLine.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;';

      const left = document.createElement('div');
      left.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;';
      const stColor = tr.ok ? '#34d399' : '#f87171';
      const memNote = tr.mem_ref ? ` [${tr.mem_ref}]` : '';
      left.innerHTML = `<code>${toolSource(tr.tool, tr.pack)} · ${escHtml(tr.tool)}</code> <span style="color:#94a3b8;font-size:10.5px;">${escHtml(JSON.stringify(tr.args || {}))}</span> <strong class="dws-trace-status" style="color:${stColor};font-size:11px;">[${tr.ok ? 'OK' : 'ERR'}] ${tr.elapsed_ms}ms${escHtml(memNote)}</strong>`;

      const right = document.createElement('div');
      right.style.cssText = 'display:flex;gap:5px;align-items:center;flex-shrink:0;';

      const wfWrap = document.createElement('div');
      wfWrap.style.cssText =
        'width:100%;height:5px;border-radius:999px;background:rgba(15,23,42,0.85);overflow:hidden;';
      const wfBar = document.createElement('div');
      const pct = Math.max(4, Math.round((Number(tr.elapsed_ms || 0) / maxElapsed) * 100));
      const barCol = !tr.ok
        ? '#ef4444'
        : Number(tr.elapsed_ms || 0) >= 1500
          ? '#f59e0b'
          : '#10b981';
      wfBar.style.cssText = `height:100%;width:${pct}%;background:${barCol};border-radius:999px;transition:width 0.2s ease,background 0.2s ease;`;
      wfWrap.appendChild(wfBar);

      let errDiv: HTMLDivElement | null = null;
      if (!tr.ok && tr.error) {
        errDiv = document.createElement('div');
        errDiv.style.cssText =
          'width:100%;margin-top:2px;padding:6px 8px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.35);border-radius:5px;color:#fca5a5;font-family:Consolas,monospace;font-size:11px;white-space:pre-wrap;';
        errDiv.textContent = tr.error;
      }

      if (tr.error?.startsWith('[DENIED]')) {
        right.textContent = 'Chưa cấp quyền';
      } else if (tr.pack === 'desktop' || tr.pack === 'custom' || !tr.module_name) {
        right.textContent = tr.pack === 'desktop' ? 'Tích hợp' : 'Tùy chỉnh';
      } else if (isInternalLiveWebTrace(tr)) {
        if (!tr.ok && meta.live_web_app) {
          const refineBtn = document.createElement('button');
          refineBtn.type = 'button';
          refineBtn.className = 'studio-btn-primary';
          refineBtn.style.cssText = 'padding:3px 8px;font-size:10.5px;';
          refineBtn.textContent = 'Tự Sửa Web App';
          refineBtn.addEventListener('click', () => {
            window.dispatchEvent(
              new CustomEvent('duck-refine-live-web-app', {
                detail: {
                  app: meta.live_web_app,
                  instruction: `Sửa triệt để lỗi kiểm định ở bước ${tr.tool} (đảm bảo đầy đủ giao diện, logic JS hoàn chỉnh không bị cắt cụt và kết nối dữ liệu thật).`,
                  runtimeError:
                    tr.error || `Trace step ${tr.tool} failed: ${JSON.stringify(tr.args || {})}`,
                  fromChatSession: true,
                },
              })
            );
          });
          right.appendChild(refineBtn);
        } else {
          const badge = document.createElement('span');
          badge.style.cssText = 'font-size:10px;color:#64748b;';
          badge.textContent = 'Live Web Pipeline';
          right.appendChild(badge);
        }
      } else {
        const failSuggestedReq = `Khắc phục lỗi khi thực thi tool \`${tr.tool}\` cho yêu cầu: "${meta.user_prompt || ''}". Đảm bảo xử lý tham số an toàn, trả về JSON chuẩn và pass Pytest.`;
        const upgradeSuggestedReq = `Nâng cấp và tối ưu tool \`${tr.tool}\` (độ ổn định, xử lý ngoại lệ và cấu trúc dữ liệu trả về) cho ngữ cảnh: "${meta.user_prompt || ''}".`;

        if (!tr.ok && toolSource(tr.tool, tr.pack) !== 'MCP') {
          const retryStepBtn = document.createElement('button');
          retryStepBtn.type = 'button';
          retryStepBtn.className = 'action-btn';
          retryStepBtn.style.cssText =
            'padding:3px 8px;font-size:10.5px;border-color:rgba(56,189,248,0.55);color:#7dd3fc;';
          retryStepBtn.textContent = 'Thử lại bước này';
          retryStepBtn.addEventListener('click', async () => {
            retryStepBtn.disabled = true;
            retryStepBtn.textContent = 'Đang thử lại...';
            const t0 = performance.now();
            try {
              const retryRes = await invoke<PackExecResult>('pack_execute_skill', {
                toolName: tr.tool,
                argsJson: JSON.stringify(tr.args || {}),
                userQuery: meta.user_prompt || null,
              });
              const ms = retryRes.duration_ms > 0 ? retryRes.duration_ms : Math.round(performance.now() - t0);
              const statusEl = left.querySelector('.dws-trace-status') as HTMLElement | null;
              if (statusEl) {
                statusEl.style.color = retryRes.ok ? '#34d399' : '#f87171';
                statusEl.textContent = `[${retryRes.ok ? 'OK RETRY' : 'ERR RETRY'}] ${ms}ms${retryRes.mem_ref ? ` [${retryRes.mem_ref}]` : ''}`;
              }
              const nextPct = Math.max(4, Math.min(100, Math.round((ms / Math.max(maxElapsed, ms, 1)) * 100)));
              wfBar.style.width = `${nextPct}%`;
              wfBar.style.background = retryRes.ok ? '#10b981' : '#ef4444';
              if (!errDiv) {
                errDiv = document.createElement('div');
                row.appendChild(errDiv);
              }
              errDiv.style.cssText = retryRes.ok
                ? 'width:100%;margin-top:2px;padding:6px 8px;background:rgba(16,185,129,0.1);border:1px solid rgba(52,211,153,0.4);border-radius:5px;color:#d1fae5;font-family:Consolas,monospace;font-size:11px;white-space:pre-wrap;max-height:180px;overflow:auto;'
                : 'width:100%;margin-top:2px;padding:6px 8px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.35);border-radius:5px;color:#fca5a5;font-family:Consolas,monospace;font-size:11px;white-space:pre-wrap;';
              errDiv.textContent = retryRes.ok
                ? retryRes.data_json || retryRes.summary_text
                : retryRes.error || retryRes.summary_text;
            } catch (err) {
              if (!errDiv) {
                errDiv = document.createElement('div');
                row.appendChild(errDiv);
              }
              errDiv.textContent = `[RETRY ERR] ${String(err)}`;
            } finally {
              retryStepBtn.disabled = false;
              retryStepBtn.textContent = 'Thử lại bước này';
            }
          });
          right.appendChild(retryStepBtn);

          const healBtn = document.createElement('button');
          healBtn.type = 'button';
          healBtn.className = 'studio-btn-primary';
          healBtn.style.cssText = 'padding:3px 8px;font-size:10.5px;';
          const remote = toolSource(tr.tool, tr.pack) === 'MCP';
          healBtn.textContent = remote ? 'Kiểm tra MCP' : 'Tự vá và thử lại bước này';
          healBtn.addEventListener('click', async () => {
            if (remote) {
              switchWorkspaceTab('mcp', tr.tool);
              return;
            }
            healBtn.disabled = true;
            healBtn.textContent = 'Đang tự vá + Pytest...';
            fireAnimationTrigger('event', 'skill_evolve_start', 'enter');
            const errCtx = `Tool vừa gọi: ${tr.tool}\nTham số: ${JSON.stringify(tr.args || {})}\nLỗi: ${tr.error || ''}`;
            try {
              const evRes = await invoke<SkillEvolutionPayload>('evolver_evolve_skill', {
                mode: 'rewrite',
                pack: tr.pack || 'auto_skills',
                moduleName: tr.module_name,
                requirement: `Khắc phục triệt để lỗi khi thực thi yêu cầu: "${meta.user_prompt}"`,
                errorContext: errCtx,
                model: null,
                maxFixRounds: 3,
                liveSmokeTest: true,
              });
              if (evRes.ok) {
                fireAnimationTrigger('event', 'bug_squish_fix', 'enter');
                healBtn.textContent = `Đã vá (${evRes.version})! Đang chạy lại...`;
                retryStepBtn.click();
              } else {
                healBtn.disabled = false;
                healBtn.textContent = 'Mở Tab 2 Xem Log';
                await openStudioForExistingSkill(tr.pack, tr.module_name, errCtx, failSuggestedReq);
              }
            } catch {
              healBtn.disabled = false;
              healBtn.textContent = 'Tự Vá & Chạy Lại';
            }
          });
          right.appendChild(healBtn);
        }

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'action-btn';
        editBtn.style.cssText = 'padding:3px 8px;font-size:10.5px;';
        editBtn.textContent = toolSource(tr.tool, tr.pack) === 'MCP' ? 'Mở MCP' : 'Sửa / Nâng cấp skill';
        editBtn.addEventListener('click', () => {
          if (toolSource(tr.tool, tr.pack) === 'MCP') {
            switchWorkspaceTab('mcp', tr.tool);
            return;
          }
          const errCtx = tr.error
            ? `Tool vừa gọi: ${tr.tool}\nTham số: ${JSON.stringify(tr.args || {})}\nLỗi: ${tr.error}`
            : `Tool vừa gọi: ${tr.tool}\nTham số: ${JSON.stringify(tr.args || {})}`;
          void openStudioForExistingSkill(
            tr.pack,
            tr.module_name,
            errCtx,
            tr.ok ? upgradeSuggestedReq : failSuggestedReq
          );
        });
        right.appendChild(editBtn);
      }

      topLine.appendChild(left);
      topLine.appendChild(right);
      row.appendChild(topLine);
      row.appendChild(wfWrap);
      if (errDiv) {
        row.appendChild(errDiv);
      }
      details.appendChild(row);
    }
    div.appendChild(details);
  }

  // 4. Quick Habit / Rule Feedback Bar
  const fbWrap = document.createElement('div');
  fbWrap.style.cssText = 'margin-top:7px;display:flex;flex-direction:column;gap:5px;';
  const fbToggleRow = document.createElement('div');
  fbToggleRow.className = 'dws-response-actions';
  const copyReply = document.createElement('button');
  copyReply.type = 'button';
  copyReply.innerHTML = chatIcon('copy', 14) + 'Sao chép';
  copyReply.addEventListener('click', () => void copyWorkspaceText(copyReply, content));
  fbToggleRow.append(copyReply);
  if (meta?.user_prompt && meta.user_prompt.trim()) {
    const retryPrompt = meta.user_prompt.trim();
    const regenBtn = document.createElement('button');
    regenBtn.type = 'button';
    regenBtn.innerHTML = chatIcon('retry', 14) + 'Thử lại';
    regenBtn.title = 'Gửi lại câu hỏi này để AI tạo câu trả lời mới';
    regenBtn.addEventListener('click', () => {
      sendChatCallback?.(retryPrompt);
    });
    fbToggleRow.appendChild(regenBtn);

    const altBtn = document.createElement('button');
    altBtn.type = 'button';
    altBtn.innerHTML = chatIcon('swap', 14) + 'Đổi model';
    altBtn.title = 'Ưu tiên API khác, chỉ dùng Ollama khi hết API';
    altBtn.addEventListener('click', () => {
      window.dispatchEvent(
        new CustomEvent('duck-ws-retry-alt-route', {
          detail: { prompt: retryPrompt, previousEndpoint: meta?.engine?.split(' (')[0] },
        })
      );
    });
    fbToggleRow.appendChild(altBtn);
  }
  const fbBtn = document.createElement('button');
  fbBtn.type = 'button';
  fbBtn.innerHTML = chatIcon('feedback', 14) + 'Góp ý';
  fbBtn.title = 'Góp ý và dạy thói quen';

  const fbInputRow = document.createElement('div');
  fbInputRow.style.cssText = 'display:none;gap:6px;align-items:center;';
  const fbInp = document.createElement('input');
  fbInp.type = 'text';
  fbInp.className = 'studio-input';
  fbInputRow.className = 'dws-feedback';
  fbInp.setAttribute('aria-label', 'Quy tắc trả lời');
  fbInp.placeholder = 'Nhập quy tắc cho lần sau (vd: Luôn trả lời kèm bảng Markdown và đổi sang VND)...';
  const fbSave = document.createElement('button');
  fbSave.type = 'button';
  fbSave.className = 'studio-btn-primary';
  fbSave.style.cssText = 'padding:4px 10px;font-size:11px;white-space:nowrap;';
  fbSave.textContent = 'Lưu quy tắc';

  fbBtn.addEventListener('click', () => {
    const show = fbInputRow.style.display === 'none';
    fbInputRow.style.display = show ? 'flex' : 'none';
    fbBtn.setAttribute('aria-expanded', String(show));
    if (show) fbInp.focus();
  });
  fbSave.addEventListener('click', async () => {
    const val = fbInp.value.trim();
    if (!val) return;
    fbSave.disabled = true;
    try {
      await invoke('cog_upsert_rule', { ruleKey: '', ruleText: val, source: 'workspace_feedback' });
      fbInp.value = '';
      fbInputRow.style.display = 'none';
      fbBtn.setAttribute('aria-expanded', 'false');
      fbBtn.innerHTML = chatIcon('feedback', 14) + 'Đã lưu góp ý';
    } catch {
      fbBtn.textContent = 'Lưu thất bại, hãy thử lại';
    } finally {
      fbSave.disabled = false;
    }
  });

  fbToggleRow.appendChild(fbBtn);
  const logButton = div.querySelector('.dws-log-button');
  if (logButton) fbToggleRow.append(logButton);
  fbInputRow.appendChild(fbInp);
  fbInputRow.appendChild(fbSave);
  fbWrap.appendChild(fbToggleRow);
  fbWrap.appendChild(fbInputRow);
  div.appendChild(fbWrap);

  if (followLatest && box.contains(div)) box.scrollTop = box.scrollHeight;
}

async function loadSessionMessages(sessionId: string) {
  const rows = await invoke<WsChatMessageRecord[]>('ws_session_load', { sessionId });
  switchDraft(sessionId);
  activeSessionId = sessionId;
  tablesRegistry.clear();
  followLatest = true;
  sessionCharCount = 0;
  sessionMsgCount = 0;
  updateWorkspaceTokenMeter();
  const box = document.getElementById('dws-messages');
  if (!box) return;
  box.innerHTML = '';
  let sessionLastWebApp: LiveWebAppRecord | null = null;
  const sessionMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  try {
    if (rows.length === 0) {
      const welcome = document.querySelector<HTMLTemplateElement>('#dws-welcome-template');
      if (welcome) box.append(welcome.content.cloneNode(true));
    } else {
      for (const r of rows) {
        const msgRole: 'user' | 'assistant' = r.role === 'user' ? 'user' : 'assistant';
        if (r.content && r.content.trim()) {
          sessionMessages.push({ role: msgRole, content: r.content });
        }
        let parsedMeta: RichTurnMeta | null = null;
        if (r.meta_json && r.meta_json !== '{}') {
          try {
            parsedMeta = JSON.parse(r.meta_json) as RichTurnMeta;
          } catch {
            parsedMeta = null;
          }
        }
        if (parsedMeta?.live_web_app) {
          sessionLastWebApp = parsedMeta.live_web_app;
        }
        await appendWorkspaceMessageDom(
          msgRole,
          r.content,
          parsedMeta
        );
      }
    }
  } catch (error) {
    reportSessionError(error);
  } finally {
    window.dispatchEvent(
      new CustomEvent('duck-ws-session-changed', {
        detail: { sessionId, liveWebApp: sessionLastWebApp, messages: sessionMessages },
      })
    );
  }
}

let lastWorkspaceLiveApps: LiveWebAppRecord[] = [];

function renderWorkspaceLiveAppsList(apps: LiveWebAppRecord[]) {
  lastWorkspaceLiveApps = apps;
  const countEl = document.getElementById('dws-live-apps-count');
  if (countEl) countEl.textContent = String(apps.length);

  const listBox = document.getElementById('dws-live-apps-list');
  if (!listBox) return;
  listBox.innerHTML = '';

  if (apps.length === 0) {
    listBox.innerHTML =
      '<div style="font-size:11px;color:#64748b;">Chưa có App / Web nào. Hãy nhắn "tạo app..." để sinh nhanh.</div>';
    return;
  }

  const openId = getOpenLiveWebAppId();
  for (const app of apps) {
    const isOpen = openId === app.id;
    const row = document.createElement('div');
    row.className = `dws-list-item${isOpen ? ' active' : ''}`;
    row.title = app.summary ? `${app.title}\n${app.summary}` : app.title;

    const left = document.createElement('div');
    left.style.cssText = 'display:flex;align-items:center;gap:6px;min-width:0;flex:1;';
    const dot = document.createElement('span');
    dot.className = 'dws-app-dot';
    dot.style.background = app.accent_color || '#38bdf8';
    const titleSpan = document.createElement('span');
    titleSpan.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;';
    titleSpan.textContent = app.title || app.id;
    left.appendChild(dot);
    left.appendChild(titleSpan);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:inline-flex;align-items:center;gap:4px;flex-shrink:0;';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = `dws-app-toggle${isOpen ? ' is-on' : ''}`;
    toggleBtn.textContent = isOpen ? 'Tắt' : 'Bật';
    toggleBtn.title = isOpen ? 'Đóng cửa sổ App / Web này' : 'Mở nhanh App / Web này';
    toggleBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      toggleLiveWebAppByRecord(app);
      renderWorkspaceLiveAppsList(lastWorkspaceLiveApps);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'dws-app-del';
    delBtn.textContent = 'x';
    delBtn.title = 'Xóa App / Web này';
    delBtn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      await deleteLiveWebAppById(app.id);
      await refreshWorkspaceLiveAppsOnly();
    });

    actions.appendChild(toggleBtn);
    actions.appendChild(delBtn);

    row.appendChild(left);
    row.appendChild(actions);
    row.addEventListener('click', () => {
      toggleLiveWebAppByRecord(app);
      renderWorkspaceLiveAppsList(lastWorkspaceLiveApps);
    });
    listBox.appendChild(row);
  }
}

async function refreshWorkspaceLiveAppsOnly() {
  const apps = await invoke<LiveWebAppRecord[]>('live_app_list').catch(
    () => [] as LiveWebAppRecord[]
  );
  renderWorkspaceLiveAppsList(apps);
}

let sidebarVersion = 0;
let followLatest = true;

export async function refreshWorkspaceSidebarData() {
  const version = ++sidebarVersion;
  try {
    const [sessions, outputs, rStatus, toolCount, liveApps] = await Promise.all([
      invoke<WsChatSessionSummary[]>('ws_session_list').catch(error => {
        reportSessionError(error);
        return [];
      }),
      invoke<WorkspaceOutputFile[]>('workspace_list_outputs').catch(
        () => [] as WorkspaceOutputFile[]
      ),
      invoke<RouterStatusPayload>('router_get_status').catch(() => null),
      invoke<number>('pack_get_tool_count').catch(() => null),
      invoke<LiveWebAppRecord[]>('live_app_list').catch(() => [] as LiveWebAppRecord[]),
    ]);

    if (version !== sidebarVersion) return;
    renderWorkspaceLiveAppsList(liveApps);
    showToolCount(toolCount);

    if (!activeSessionId && sessions.length > 0) {
      await changeSession(async () => {
        if (!activeSessionId) await loadSessionMessages(sessions[0].session_id);
      });
    }

    const sessBox = document.getElementById('dws-session-list');
    if (sessBox) {
      if (version !== sidebarVersion) return;
      sessBox.innerHTML = '';
      for (const s of sessions) {
        const row = document.createElement('div');
        row.dataset.search = normalizedTitle(s.title || '');
        row.className = `dws-list-item${s.session_id === activeSessionId ? ' active' : ''}`;
        row.innerHTML = chatIcon('chat', 15);
        const titleSpan = document.createElement('button');
        titleSpan.type = 'button';
        titleSpan.className = 'dws-session-title';
        titleSpan.textContent = s.title;
        titleSpan.title = s.title;
        if (s.session_id === activeSessionId) titleSpan.setAttribute('aria-current', 'true');

        const rightWrap = document.createElement('div');
        rightWrap.style.cssText = 'display:flex;align-items:center;gap:5px;flex-shrink:0;';
        const cnt = document.createElement('span');
        cnt.style.cssText = 'font-size:10px;color:#94a3b8;';
        cnt.textContent = String(s.message_count);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.innerHTML = chatIcon('close', 14);
        delBtn.className = 'dws-delete';
        delBtn.title = 'Xóa hội thoại';
        delBtn.setAttribute('aria-label', 'Xóa hội thoại ' + s.title);
        delBtn.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          await changeSession(async () => {
            const nextList = await invoke<WsChatSessionSummary[]>('ws_session_delete', {
              sessionId: s.session_id,
            });
            if (s.session_id === activeSessionId && nextList.length > 0) {
              await loadSessionMessages(nextList[0].session_id);
            }
            drafts.delete(s.session_id);
          });
          await refreshWorkspaceSidebarData();
        });

        rightWrap.appendChild(cnt);
        rightWrap.appendChild(delBtn);
        row.appendChild(titleSpan);
        row.appendChild(rightWrap);
        row.addEventListener('click', async () => {
          closeHistoryDrawer();
          await changeSession(() => loadSessionMessages(s.session_id));
          await refreshWorkspaceSidebarData();
        });
        sessBox.appendChild(row);
      }
      filterSessions();
    }

    const outputCount = document.getElementById('dws-output-count');
    if (outputCount) outputCount.textContent = String(outputs.length);
    const apiCount = document.getElementById('dws-api-count');
    if (apiCount) apiCount.textContent = rStatus
      ? rStatus.endpoints.filter(ep => ep.status === 'healthy').length + '/' + rStatus.endpoints.length
      : '—';
    const outBox = document.getElementById('dws-output-list');
    if (outBox) {
      outBox.innerHTML = '';
      if (outputs.length === 0) {
        outBox.innerHTML = '<div style="font-size:11px;color:#64748b;">Chưa có tệp xuất ra.</div>';
      } else {
        for (const f of outputs.slice(0, 25)) {
          const item = document.createElement('div');
          item.className = 'dws-list-item';
          item.title = `${f.name} (${f.size_kb} KB)`;
          item.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(f.name)}</span><span style="font-size:10px;color:#7dd3fc;">${f.is_image ? 'Xem' : 'Mở'}</span>`;
          item.addEventListener('click', async () => {
            if (f.is_image) {
              const durl = await resolveImageDataUrl(f.path);
              if (durl) openImageLightbox(durl, f.name);
            } else {
              void invoke('workspace_open_output_file', { filePath: f.path });
            }
          });
          outBox.appendChild(item);
        }
      }
    }

    const rBox = document.getElementById('dws-router-mini');
    if (rBox && rStatus) {
      rBox.innerHTML = '';
      for (const ep of rStatus.endpoints.slice(0, 12)) {
        const div = document.createElement('div');
        div.className = 'dws-list-item';
        const col =
          ep.status === 'healthy' ? '#34d399' : ep.status === 'cooldown' ? '#fbbf24' : '#f87171';
        div.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10.5px;">${escHtml(ep.endpoint_id)}</span><span style="color:${col};font-size:9.5px;font-weight:700;">${ep.status.toUpperCase()}</span>`;
        rBox.appendChild(div);
      }
    }
  } catch {
    // ignore
  }
}

// ============================================================================
// Tab 2: SkillEvolver Studio Helpers
// ============================================================================

function setStudioMode(mode: 'create' | 'rewrite') {
  studioMode = mode;
  const run = document.getElementById('btn-dws-run-evolve');
  if (run) run.textContent = mode === 'create' ? 'Tạo mã và chạy kiểm thử' : 'Cập nhật và chạy kiểm thử';
  const createBtn = document.getElementById('btn-dws-mode-create');
  const rewriteBtn = document.getElementById('btn-dws-mode-rewrite');
  if (createBtn) {
    createBtn.className = mode === 'create' ? 'studio-btn-primary' : 'action-btn';
  }
  if (rewriteBtn) {
    rewriteBtn.className = mode === 'rewrite' ? 'studio-btn-primary' : 'action-btn';
  }
  const newBox = document.getElementById('dws-new-skill-box');
  const exBox = document.getElementById('dws-existing-skill-box');
  if (newBox) newBox.style.display = mode === 'create' ? 'block' : 'none';
  if (exBox) exBox.style.display = mode === 'rewrite' ? 'block' : 'none';
}

function switchStudioEditorTab(which: 'skill' | 'test') {
  const sEd = document.getElementById('dws-editor-skill');
  const tEd = document.getElementById('dws-editor-test');
  const sBtn = document.getElementById('btn-dws-code-skill');
  const tBtn = document.getElementById('btn-dws-code-test');
  if (sEd) sEd.style.display = which === 'skill' ? 'block' : 'none';
  if (tEd) tEd.style.display = which === 'test' ? 'block' : 'none';
  if (sBtn) sBtn.className = which === 'skill' ? 'studio-btn-primary' : 'action-btn';
  if (tBtn) tBtn.className = which === 'test' ? 'studio-btn-primary' : 'action-btn';
}

async function loadEditableSkillsIntoSelect() {
  try {
    editableSkillsCache = await invoke<EditableSkillFileInfo[]>('evolver_list_skills');
    const sel = document.getElementById('dws-skill-select') as HTMLSelectElement | null;
    if (!sel) return;
    sel.innerHTML = '';
    for (const item of editableSkillsCache) {
      const opt = document.createElement('option');
      opt.value = `${item.pack}/${item.module_name}`;
      opt.dataset.tested = String(item.has_test);
      const verTag = item.active_version ? ` [${item.active_version}]` : '';
      opt.textContent = `${item.pack} / ${item.module_name}${verTag}${item.has_test ? '' : ' · Thiếu test'}`;
      sel.appendChild(opt);
    }
    const filter = document.querySelector<HTMLInputElement>('#dws-filter-skills');
    if (filter) {
      const missing = document.querySelector<HTMLInputElement>('#dws-missing-tests');
      const count = document.getElementById('dws-skill-count');
      filter.oninput = () => {
        const words = filter.value.toLowerCase().trim().split(/\s+/);
        let visible = 0;
        for (const o of Array.from(sel.options)) {
          o.hidden = Boolean(missing?.checked && o.dataset.tested === 'true') || words.some(w => !o.value.toLowerCase().includes(w));
          if (!o.hidden) visible++;
        }
        if (count) count.textContent = `${visible} / ${sel.options.length} skill`;
      };
      if (missing) missing.onchange = () => filter.dispatchEvent(new Event('input'));
      filter.dispatchEvent(new Event('input'));
    }
    if (selectedModule) sel.value = selectedPack + '/' + selectedModule;
    if (editableSkillsCache.length > 0 && !selectedModule) {
      selectedPack = editableSkillsCache[0].pack;
      selectedModule = editableSkillsCache[0].module_name;
    }
  } catch {
    // ignore
  }
}

let sourceRequest = 0;
async function loadSelectedSkillSource(pack: string, modName: string, version?: string) {
  try {
    const request = ++sourceRequest;
    const src = await invoke<SkillSourcePayload>('evolver_get_skill_source', {
      pack,
      moduleName: modName,
      version: version || null,
    });
    if (request !== sourceRequest) return;
    const help = document.getElementById('dws-skill-help');
    const methods = Array.from(src.skill_code.matchAll(/^\s*(?:async )?def ([a-zA-Z]\w*)\(/gm), m => m[1]);
    if (help) help.textContent = toolNote(src.module_name, src.pack) +
      (methods.length ? '\nHàm trong mã nguồn · ' + methods.slice(0, 9).join(', ') : '');
    selectedPack = src.pack;
    selectedModule = src.module_name;
    const sEd = document.getElementById('dws-editor-skill') as HTMLTextAreaElement | null;
    const tEd = document.getElementById('dws-editor-test') as HTMLTextAreaElement | null;
    const sBtn = document.getElementById('btn-dws-code-skill');
    const tBtn = document.getElementById('btn-dws-code-test');
    if (sEd) sEd.value = src.skill_code;
    if (tEd) tEd.value = src.test_code;
    if (sBtn) sBtn.textContent = `${src.module_name}.py`;
    if (tBtn) tBtn.textContent = `test_${src.module_name}.py`;

    const verSel = document.getElementById('dws-version-select') as HTMLSelectElement | null;
    const actBtn = document.getElementById('btn-dws-activate-ver') as HTMLButtonElement | null;
    if (verSel) {
      verSel.innerHTML = '';
      if (src.versions.length === 0) {
        verSel.innerHTML = '<option value="">Bản gốc (chưa tạo version)</option>';
        if (actBtn) actBtn.disabled = true;
      } else {
        for (const v of src.versions) {
          const opt = document.createElement('option');
          opt.value = v.version;
          opt.selected = v.version === (version || src.active_version);
          opt.textContent = `${v.version}${v.is_active ? ' (Đang chạy)' : ''} - ${v.source}`;
          verSel.appendChild(opt);
        }
        if (actBtn) {
          actBtn.disabled = verSel.value === src.active_version;
        }
      }
    }
  } catch (err) {
    const logEl = document.getElementById('dws-studio-log');
    if (logEl) logEl.textContent = `[READ ERR] ${String(err)}`;
  }
}

export function initWorkspaceChatUi(opts: {
  onSendChat: (text: string, imagePaths?: string[]) => void;
  onSyncHitbox: () => void;
  onSpeak: (msg: string) => void;
  onBeforeOpen?: () => void;
  onOpenWebChat?: () => void;
  onAttachFiles?: (files: File[]) => Promise<void>;
}) {
  sendChatCallback = opts.onSendChat;
  syncHitboxCallback = opts.onSyncHitbox;
  onSpeakCallback = opts.onSpeak;
  onOpenBeforeShowCallback = opts.onBeforeOpen || null;
  attachFilesCallback = opts.onAttachFiles || null;

  const modalEl = document.getElementById('duck-workspace-modal');
  if (modalEl) {
    const theme = localStorage.getItem('duckChatTheme');
    if (theme === 'light' || theme === 'dark') modalEl.dataset.chatTheme = theme;
    document.getElementById('dws-theme')?.addEventListener('click', () => {
      const next = getComputedStyle(modalEl).colorScheme === 'light' ? 'dark' : 'light';
      modalEl.dataset.chatTheme = next;
      localStorage.setItem('duckChatTheme', next);
    });
    new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      if (width && (width < 780) !== modalEl.classList.contains('dws-drawer')) {
        modalEl.classList.toggle('dws-drawer', width < 780);
        setHistoryVisible(width >= 780);
      }
    }).observe(modalEl);
  }
  const toggleWorkspaceMaximize = () => {
    if (!modalEl) return;
    const isMax = modalEl.classList.toggle('dws-maximized');
    const maxBtn = document.getElementById('btn-dws-maximize') as HTMLButtonElement | null;
    if (maxBtn) {
      maxBtn.innerHTML = chatIcon(isMax ? 'restore' : 'expand');
      maxBtn.title = isMax ? 'Thu về kích thước cũ' : 'Phóng to';
      maxBtn.setAttribute('aria-label', maxBtn.title);
    }
    syncHitboxCallback?.();
    requestAnimationFrame(() => syncHitboxCallback?.());
  };

  makeDialogDraggable(modalEl, '#dws-drag-header', () => syncHitboxCallback?.(), {
    minWidth: 560,
    minHeight: 380,
    onHeaderDblClick: toggleWorkspaceMaximize,
  });

  document.getElementById('dws-tab-btn-chat')?.addEventListener('click', () => {
    switchWorkspaceTab('chat');
  });
  document.getElementById('dws-tab-btn-studio')?.addEventListener('click', () => {
    switchWorkspaceTab('studio');
  });
  document.getElementById('dws-tab-btn-hub')?.addEventListener('click', () => {
    switchWorkspaceTab('hub');
  });
  document.getElementById('dws-btn-mcp-control')?.addEventListener('click', () => {
    switchWorkspaceTab('mcp');
  });
  document.getElementById('dws-sidebar-toggle')?.addEventListener('click', ev => {
    const show = (ev.currentTarget as HTMLElement).getAttribute('aria-expanded') !== 'true';
    setHistoryVisible(show);
    if (show && modalEl?.classList.contains('dws-drawer')) document.getElementById('dws-hide-history')?.focus();
    syncHitboxCallback?.();
  });
  document.getElementById('dws-new-shortcut')?.addEventListener('click', () => {
    document.getElementById('btn-dws-new-session')?.click();
  });
  const dismissHistory = () => {
    closeHistoryDrawer();
    document.getElementById('dws-sidebar-toggle')?.focus();
  };
  document.getElementById('dws-hide-history')?.addEventListener('click', dismissHistory);
  modalEl?.querySelector('.dws-history-shade')?.addEventListener('click', dismissHistory);
  document.getElementById('dws-copy-studio')?.addEventListener('click', ev => {
    const log = document.getElementById('dws-studio-log')?.textContent || '';
    void copyWorkspaceText(ev.currentTarget as HTMLButtonElement, log.replace(/(?:AIza[\w-]{20,}|sk-[\w-]+|Bearer\s+\S+|(?:api[_-]?key|token|password)\s*[:=]\s*\S+)/gi, '[hidden]'));
  });
  document.getElementById('btn-dws-jump-create-skill')?.addEventListener('click', () => {
    switchWorkspaceTab('studio');
  });
  document.getElementById('btn-dws-open-web-sync')?.addEventListener('click', () => {
    opts.onOpenWebChat?.();
  });
  document.getElementById('btn-dws-refresh-live-apps')?.addEventListener('click', () => {
    void refreshWorkspaceLiveAppsOnly();
  });
  document.getElementById('btn-dws-open-live-apps-folder')?.addEventListener('click', () => {
    void invoke('live_app_open_folder').catch(() => {});
  });
  window.addEventListener('duck-live-app-active-changed', () => {
    void refreshWorkspaceLiveAppsOnly();
  });
  document.querySelectorAll('.dws-quick-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const cmd = chip.getAttribute('data-dws-cmd');
      if (cmd) sendChatCallback?.(cmd);
    });
  });
  document.getElementById('btn-dws-maximize')?.addEventListener('click', () => {
    toggleWorkspaceMaximize();
  });
  document.getElementById('btn-dws-close')?.addEventListener('click', () => {
    toggleWorkspaceModal(false);
  });

  document.getElementById('btn-dws-lightbox-close')?.addEventListener('click', closeLightbox);
  document.getElementById('duck-lightbox-modal')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) closeLightbox();
  });
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      if (isLightboxModalOpen()) {
        closeLightbox();
      } else if (isWorkspaceModalOpen()) {
        if (modalEl?.querySelector('#dws-view-chat.active #dws-chat-main-pane[inert]')) dismissHistory();
        else toggleWorkspaceModal(false);
      }
    }
  });

  // Session & Outputs controls
  document.getElementById('btn-dws-new-session')?.addEventListener('click', async () => {
    closeHistoryDrawer();
    await changeSession(async () => {
      const created = await invoke<WsChatSessionSummary>('ws_session_create', {
        title: 'Phiên mới',
      });
      await loadSessionMessages(created.session_id);
    });
    document.getElementById('dws-chat-input')?.focus();
    await refreshWorkspaceSidebarData();
  });
  document.getElementById('btn-dws-refresh-outputs')?.addEventListener('click', () => {
    void refreshWorkspaceSidebarData();
  });
  document.getElementById('inp-dws-session-search')?.addEventListener('input', filterSessions);
  window.addEventListener('duck-catalog-changed', () => {
    void invoke<number>('pack_get_tool_count').then(showToolCount).catch(() => showToolCount(null));
  });
  const messages = document.getElementById('dws-messages');
  messages?.addEventListener('scroll', () => {
    followLatest = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 72;
  }, { passive: true });
  messages?.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('.dws-starters button');
    if (!button) return;
    if (button.dataset.start === 'file') document.getElementById('btn-dws-attach-file')?.click();
    if (button.dataset.start === 'web') window.dispatchEvent(new Event('duck-open-live-web-studio'));
    const input = document.querySelector<HTMLTextAreaElement>('#dws-chat-input');
    if (button.dataset.prompt && input) {
      input.setRangeText(button.dataset.prompt, input.selectionStart, input.selectionEnd, 'end');
      resizeComposer();
      input.focus();
    }
  });
  document.getElementById('dws-chat-input')?.addEventListener('input', resizeComposer);
  document.getElementById('btn-dws-compact-ctx')?.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('duck-ws-compact-context'));
  });
  window.addEventListener('duck-ws-context-compacted', (ev: Event) => {
    const det = (ev as CustomEvent<{ chars?: number; msgCount?: number }>).detail;
    if (typeof det?.chars === 'number') {
      sessionCharCount = Math.max(0, det.chars);
    }
    if (typeof det?.msgCount === 'number') {
      sessionMsgCount = Math.max(0, det.msgCount);
    }
    updateWorkspaceTokenMeter(true);
  });

  // Attach files button (synced with compact chat #any-file-input) & Drag-Drop onto Expanded Chat
  document.getElementById('btn-dws-attach-file')?.addEventListener('click', () => {
    const sharedPicker = document.getElementById('any-file-input') as HTMLInputElement | null;
    if (sharedPicker) {
      sharedPicker.value = '';
      sharedPicker.click();
      return;
    }
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.multiple = true;
    picker.accept = '.pdf,.csv,.tsv,.xlsx,.xls,.png,.jpg,.jpeg,.webp,.bmp,.txt,.json,.log,.md';
    picker.addEventListener('change', () => {
      const files = Array.from(picker.files || []);
      if (files.length > 0 && attachFilesCallback) {
        void attachFilesCallback(files);
      }
    });
    picker.click();
  });

  const dwsChatMain = document.getElementById('dws-chat-main-pane');
  const dwsDropOverlay = document.getElementById('dws-file-drop-overlay');
  if (dwsChatMain) {
    let dwsDragDepth = 0;
    const hasFilePayload = (ev: DragEvent): boolean => {
      const types = ev.dataTransfer?.types;
      return Boolean(types && Array.from(types).includes('Files'));
    };
    dwsChatMain.addEventListener('dragenter', (ev) => {
      if (!hasFilePayload(ev)) return;
      ev.preventDefault();
      ev.stopPropagation();
      dwsDragDepth += 1;
      dwsDropOverlay?.classList.add('active');
    });
    dwsChatMain.addEventListener('dragover', (ev) => {
      if (!hasFilePayload(ev)) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
      dwsDropOverlay?.classList.add('active');
    });
    dwsChatMain.addEventListener('dragleave', (ev) => {
      if (!hasFilePayload(ev)) return;
      ev.preventDefault();
      ev.stopPropagation();
      dwsDragDepth = Math.max(0, dwsDragDepth - 1);
      if (dwsDragDepth === 0) {
        dwsDropOverlay?.classList.remove('active');
      }
    });
    dwsChatMain.addEventListener('drop', (ev) => {
      if (!hasFilePayload(ev)) return;
      ev.preventDefault();
      ev.stopPropagation();
      dwsDragDepth = 0;
      dwsDropOverlay?.classList.remove('active');
      const files = Array.from(ev.dataTransfer?.files || []);
      if (files.length > 0 && attachFilesCallback) {
        void attachFilesCallback(files);
      }
    });
  }

  // Send message from Workspace Input (+ Pinned Files + Ctrl+V Clipboard Image/File Paste)
  const submitWorkspaceChat = () => {
    if (hasPendingTurn() || isWorkspaceTurnActive) return;
    const inp = document.getElementById('dws-chat-input') as HTMLTextAreaElement | null;
    const rawText = inp?.value.trim() || '';
    const pastedPaths = pendingWorkspacePastedImages.map((i) => i.path);
    const hasPinnedFiles = getPinnedChatFiles().length > 0;
    if (!rawText && pastedPaths.length === 0 && !hasPinnedFiles) return;
    const text =
      rawText ||
      (pastedPaths.length > 0
        ? 'Hãy phân tích ảnh chụp màn hình tôi vừa dán.'
        : 'Hãy phân tích và tóm tắt tệp đang đính kèm.');
    if (inp) inp.value = '';
    resizeComposer();
    pendingWorkspacePastedImages = [];
    renderWorkspacePastePreview();
    sendChatCallback?.(text, pastedPaths.length > 0 ? pastedPaths : undefined);
  };
  document.getElementById('btn-dws-send')?.addEventListener('click', submitWorkspaceChat);
  document.getElementById('dws-chat-input')?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      submitWorkspaceChat();
    }
  });
  document.getElementById('dws-chat-input')?.addEventListener('paste', (ev: ClipboardEvent) => {
    const items = Array.from(ev.clipboardData?.items || []);
    const imgItem = items.find((it) => it.type.startsWith('image/'));
    if (!imgItem) {
      const pastedFiles = Array.from(ev.clipboardData?.files || []).filter(
        (f) => !f.type.startsWith('image/')
      );
      if (pastedFiles.length > 0 && attachFilesCallback) {
        ev.preventDefault();
        void attachFilesCallback(pastedFiles);
      }
      return;
    }
    const file = imgItem.getAsFile();
    if (!file) return;
    ev.preventDefault();
    if (pendingWorkspacePastedImages.length >= 4) {
      onSpeakCallback?.('[CLIPBOARD] Tối đa đính kèm 4 ảnh chụp màn hình mỗi lượt.');
      return;
    }
    const targetImages = pendingWorkspacePastedImages;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      void invoke<string>('workspace_save_clipboard_image', {
        base64Data: dataUrl,
        mimeType: file.type || 'image/png',
      })
        .then((savedPath) => {
          imageDataUrlCache.set(savedPath, dataUrl);
          if (targetImages.length >= 4) return;
          targetImages.push({ path: savedPath, dataUrl });
          if (targetImages === pendingWorkspacePastedImages) renderWorkspacePastePreview();
        })
        .catch((err) => {
          onSpeakCallback?.(`[CLIPBOARD ERR] ${String(err)}`);
        });
    };
    reader.readAsDataURL(file);
  });

  let renderStream: ReturnType<typeof createMarkdownStream> | undefined;

  const ensureLiveStreamBubble = (initialText = 'Duck AI đang suy luận & chạy công cụ...') => {
    const box = document.getElementById('dws-messages');
    if (!box) return null;
    let el = document.getElementById('dws-live-stream-msg');
    if (!el) {
      el = document.createElement('div');
      el.id = 'dws-live-stream-msg';
      el.className = 'dws-msg assistant dws-streaming';
      el.innerHTML = `
        <div class="dws-live-status-bar" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;margin-bottom:6px;border-bottom:1px solid rgba(148,163,184,0.16);font-size:11px;">
          <span id="dws-live-phase" style="color:#7dd3fc;font-family:Consolas,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">[RUNNING] ${escHtml(initialText)}</span>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <span id="dws-live-timer" style="color:#94a3b8;font-family:Consolas,monospace;font-size:10.5px;">0.0s</span>
            <button id="btn-dws-abort-turn" type="button" class="action-btn" style="padding:2px 7px;font-size:10px;border-color:rgba(239,68,68,0.5);color:#fca5a5;">Hủy lệnh</button>
          </div>
        </div>
        <div class="dws-md"><p style="color:#94a3b8;margin:0;">${escHtml(initialText)}<span class="dws-stream-cursor"></span></p></div>
      `;
      box.appendChild(el);
      el.querySelector('#btn-dws-abort-turn')?.addEventListener('click', () => {
        window.dispatchEvent(new CustomEvent('duck-ws-abort-turn'));
      });
      box.scrollTop = box.scrollHeight;
    }
    return el;
  };

  let streamTargetText = '';
  let streamRafId: number | null = null;
  let isWorkspaceTurnActive = false;
  let liveTimerIntervalId: number | null = null;
  let liveTurnStartedAt = 0;

  const stopLiveTimer = () => {
    if (liveTimerIntervalId !== null) {
      window.clearInterval(liveTimerIntervalId);
      liveTimerIntervalId = null;
    }
  };

  const startLiveTimer = () => {
    stopLiveTimer();
    liveTurnStartedAt = performance.now();
    liveTimerIntervalId = window.setInterval(() => {
      const el = document.getElementById('dws-live-timer');
      if (!el) {
        stopLiveTimer();
        return;
      }
      const sec = (performance.now() - liveTurnStartedAt) / 1000;
      el.textContent = `${sec.toFixed(1)}s`;
      if (sec >= 30) {
        el.style.color = '#f87171';
      } else if (sec >= 15) {
        el.style.color = '#fbbf24';
      } else {
        el.style.color = '#94a3b8';
      }
    }, 200);
  };

  window.addEventListener('duck-ws-turn-status', (ev: Event) => {
    if (!isWorkspaceTurnActive) return;
    const detail = (ev as CustomEvent<{ phase?: string; detail?: string }>).detail;
    if (!detail?.detail) return;
    const liveEl = document.getElementById('dws-live-stream-msg') || ensureLiveStreamBubble();
    const phaseEl = liveEl?.querySelector('#dws-live-phase') as HTMLElement | null;
    if (phaseEl) {
      phaseEl.textContent = `[${detail.phase || 'STEP'}] ${detail.detail}`;
    }
  });

  window.addEventListener('duck-ws-tool-approval', (ev: Event) => {
    const det = (
      ev as CustomEvent<{
        requestId?: string;
        toolName?: string;
        args?: Record<string, unknown>;
        riskLevel?: string;
      }>
    ).detail;
    if (!det?.requestId || !det.toolName) return;
    if (!isWorkspaceModalOpen()) {
      toggleWorkspaceModal(true, 'chat');
    }
    const box = document.getElementById('dws-messages');
    if (!box) return;

    const card = document.createElement('div');
    card.className = 'dws-msg assistant';
    card.style.cssText =
      'border:1px solid rgba(245,158,11,0.58);background:rgba(120,53,15,0.22);padding:10px 12px;border-radius:11px;';

    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;';
    const title = document.createElement('strong');
    title.style.cssText = 'font-size:12px;color:#fde68a;';
    title.textContent = `[APPROVAL REQUIRED] Xác nhận chạy tool rủi ro cao: ${det.toolName}`;
    const rBadge = document.createElement('span');
    rBadge.className = 'badge';
    rBadge.style.cssText = 'font-size:9.5px;background:rgba(239,68,68,0.25);color:#fca5a5;';
    rBadge.textContent = (det.riskLevel || 'HIGH').toUpperCase();
    head.append(title, rBadge);

    const argsPre = document.createElement('pre');
    argsPre.style.cssText =
      'margin:0 0 8px;padding:6px 8px;border-radius:6px;background:rgba(9,14,28,0.85);color:#e2e8f0;font-size:10.5px;max-height:110px;overflow:auto;white-space:pre-wrap;';
    argsPre.textContent = JSON.stringify(det.args || {}, null, 2);

    const btns = document.createElement('div');
    btns.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';

    const mkBtn = (label: string, dec: 'once' | 'session' | 'deny', style: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = style;
      b.addEventListener('click', () => {
        btns.querySelectorAll('button').forEach((x) => {
          x.disabled = true;
          x.style.opacity = '0.55';
        });
        title.textContent =
          dec === 'deny'
            ? `[DENIED] Đã từ chối thực thi ${det.toolName}.`
            : dec === 'session'
              ? `[APPROVED SESSION] Cho phép ${det.toolName} trong suốt phiên này.`
              : `[APPROVED ONCE] Cho phép chạy 1 lần ${det.toolName}.`;
        card.style.borderColor =
          dec === 'deny' ? 'rgba(239,68,68,0.5)' : 'rgba(16,185,129,0.5)';
        window.dispatchEvent(
          new CustomEvent('duck-ws-tool-approval-decision', {
            detail: { requestId: det.requestId, decision: dec },
          })
        );
      });
      return b;
    };

    const btnOnce = mkBtn(
      'Cho phép 1 lần',
      'once',
      'padding:5px 10px;border-radius:7px;border:1px solid rgba(52,211,153,0.6);background:rgba(16,185,129,0.22);color:#d1fae5;font-size:11px;font-weight:700;cursor:pointer;'
    );
    const btnSession = mkBtn(
      'Luôn cho phép phiên này',
      'session',
      'padding:5px 10px;border-radius:7px;border:1px solid rgba(56,189,248,0.55);background:rgba(2,132,199,0.24);color:#e0f2fe;font-size:11px;font-weight:700;cursor:pointer;'
    );
    const btnDeny = mkBtn(
      'Từ chối',
      'deny',
      'padding:5px 10px;border-radius:7px;border:1px solid rgba(248,113,113,0.55);background:rgba(239,68,68,0.2);color:#fecaca;font-size:11px;font-weight:700;cursor:pointer;'
    );

    btns.append(btnOnce, btnSession, btnDeny);
    card.append(head, argsPre, btns);
    box.appendChild(card);
    box.scrollTop = box.scrollHeight;
  });

  const resetStream = () => {
    if (streamRafId !== null) cancelAnimationFrame(streamRafId);
    streamRafId = null;
    streamTargetText = '';
    renderStream = undefined;
  };

  const renderStreamFrame = () => {
    streamRafId = null;
    if (!isWorkspaceTurnActive) return;
    const md = ensureLiveStreamBubble()?.querySelector('.dws-md');
    if (!md) return;
    const { prose } = splitSkillPackBlocks(streamTargetText);
    renderStream ??= createMarkdownStream(md, renderRichMarkdownHtml);
    renderStream(prose || streamTargetText);
    const box = document.getElementById('dws-messages');
    if (box && followLatest) box.scrollTop = box.scrollHeight;
  };

  const setWorkspaceSendBusy = (busy: boolean) => {
    const sendBtn = document.getElementById('btn-dws-send') as HTMLButtonElement | null;
    if (sendBtn) {
      sendBtn.disabled = busy;
      const label = sendBtn.querySelector('span');
      if (label) label.textContent = busy ? 'Đang xử lý' : 'Gửi';
      sendBtn.setAttribute('aria-busy', String(busy));
    }
  };

  // Listen to global Duck chat turns (so both compact bubble AND Workspace stay 100% synced!)
  window.addEventListener('duck-ws-user-message', (ev: Event) => {
    const detail = (ev as CustomEvent<{ text: string; imagePaths?: string[] }>).detail;
    if (!detail?.text) return;
    // Append user bubble & live stream placeholder immediately BEFORE awaiting SQLite
    resetStream();
    followLatest = true;
    document.querySelector('#dws-messages .dws-welcome')?.remove();
    isWorkspaceTurnActive = true;
    setWorkspaceSendBusy(true);
    const userMeta: RichTurnMeta | null =
      detail.imagePaths && detail.imagePaths.length > 0
        ? {
          engine: 'User',
          elapsed_ms: 0,
          routed_tools: [],
          trace: [],
          suggested_skill: null,
          image_paths: detail.imagePaths,
          user_prompt: detail.text,
        }
        : null;
    void appendWorkspaceMessageDom('user', detail.text, userMeta);
    ensureLiveStreamBubble();
    startLiveTimer();

    void saveMessage('user', detail.text, userMeta);
  });

  window.addEventListener('duck-ws-stream-chunk', (ev: Event) => {
    if (!isWorkspaceTurnActive) return;
    const detail = (ev as CustomEvent<{ text?: string }>).detail;
    const rawTxt = detail?.text || '';
    if (!rawTxt.trim()) return;
    const cleanTxt = rawTxt.replace(/^\[(Gemini|Local)\]\s+/i, '');
    if (!cleanTxt.trim() || cleanTxt === streamTargetText) return;
    streamTargetText = cleanTxt;
    streamRafId ??= requestAnimationFrame(renderStreamFrame);
  });

  window.addEventListener('duck-ws-assistant-message', async (ev: Event) => {
    const detail = (ev as CustomEvent<{ content: string; meta: RichTurnMeta }>).detail;
    if (!detail) return;
    isWorkspaceTurnActive = false;
    setWorkspaceSendBusy(false);
    stopLiveTimer();
    resetStream();
    document.getElementById('dws-live-stream-msg')?.remove();
    // Queue persistence in session order, but paint the answer before waiting for SQLite.
    const saved = saveMessage('assistant', detail.content, detail.meta);
    await appendWorkspaceMessageDom('assistant', detail.content, detail.meta, isWorkspaceModalOpen());
    await saved;
    if (isWorkspaceModalOpen()) {
      void refreshWorkspaceSidebarData();
    }
  });

  // Tab 2 Studio Bindings
  document.getElementById('btn-dws-mode-create')?.addEventListener('click', () => {
    setStudioMode('create');
  });
  document.getElementById('btn-dws-mode-rewrite')?.addEventListener('click', async () => {
    setStudioMode('rewrite');
    await loadEditableSkillsIntoSelect();
    if (selectedPack && selectedModule) {
      await loadSelectedSkillSource(selectedPack, selectedModule);
    }
  });
  document.getElementById('dws-skill-select')?.addEventListener('change', (ev) => {
    const val = (ev.target as HTMLSelectElement).value;
    const [pk, md] = val.split('/');
    if (pk && md) {
      void loadSelectedSkillSource(pk, md);
    }
  });
  document.getElementById('btn-dws-code-skill')?.addEventListener('click', () => {
    switchStudioEditorTab('skill');
  });
  document.getElementById('btn-dws-code-test')?.addEventListener('click', () => {
    switchStudioEditorTab('test');
  });
  document.getElementById('dws-version-select')?.addEventListener('change', (ev) => {
    const ver = (ev.target as HTMLSelectElement).value;
    if (selectedPack && selectedModule && ver) {
      void loadSelectedSkillSource(selectedPack, selectedModule, ver);
    }
  });

  document.getElementById('btn-dws-run-evolve')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const logEl = document.getElementById('dws-studio-log');
    const reqEl = document.getElementById('dws-requirement') as HTMLTextAreaElement | null;
    let req = reqEl?.value.trim() || '';
    const errCtx =
      (document.getElementById('dws-error-ctx') as HTMLTextAreaElement | null)?.value.trim() || '';
    const rounds =
      Number((document.getElementById('dws-max-rounds') as HTMLInputElement | null)?.value || 3) ||
      3;
    const smoke = Boolean(
      (document.getElementById('dws-live-smoke') as HTMLInputElement | null)?.checked
    );

    let targetPack = 'auto_skills';
    let targetMod = '';
    if (studioMode === 'create') {
      targetMod =
        (document.getElementById('dws-new-mod-input') as HTMLInputElement | null)?.value.trim() ||
        '';
    } else {
      targetPack = selectedPack || 'auto_skills';
      targetMod = selectedModule;
      if (!targetMod) {
        const selVal =
          (document.getElementById('dws-skill-select') as HTMLSelectElement | null)?.value || '';
        const [pk, md] = selVal.split('/');
        if (pk) targetPack = pk;
        if (md) targetMod = md;
      }
      if (!req && errCtx && targetMod) {
        req = `Khắc phục triệt để lỗi ghi nhận trong Ngữ Cảnh Lỗi (Error Context) cho skill ${targetMod}, đảm bảo trả về JSON chuẩn và pass toàn bộ Pytest.`;
        if (reqEl) reqEl.value = req;
      }
    }

    if (!targetMod || !req) {
      if (logEl) {
        logEl.textContent = '[WARN] Vui lòng nhập Tên Module và Yêu Cầu Chức Năng trước khi chạy.';
      }
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Đang chạy Coder -> AST -> Pytest -> Smoke Probe...';
    if (logEl) {
      logEl.textContent = `[RUNNING] Mode=${studioMode.toUpperCase()} | Target=${targetPack}/${targetMod}\nĐang gọi 9Router sinh mã Python + Unit Test Pytest...`;
    }
    fireAnimationTrigger('event', 'skill_evolve_start', 'enter');

    try {
      const res = await invoke<SkillEvolutionPayload>('evolver_evolve_skill', {
        mode: studioMode,
        pack: targetPack,
        moduleName: targetMod,
        requirement: req,
        errorContext: errCtx,
        model: null,
        maxFixRounds: rounds,
        liveSmokeTest: smoke,
      });

      const sEd = document.getElementById('dws-editor-skill') as HTMLTextAreaElement | null;
      const tEd = document.getElementById('dws-editor-test') as HTMLTextAreaElement | null;
      if (sEd && res.skill_code) sEd.value = res.skill_code;
      if (tEd && res.test_code) tEd.value = res.test_code;

      if (logEl) {
        logEl.textContent = `${res.logs.join('\n')}\n\n=== PYTEST & PROBE OUTPUT ===\n${res.pytest_output}`;
      }
      if (res.ok) {
        if (studioMode === 'rewrite') {
          fireAnimationTrigger('event', 'bug_squish_fix', 'enter');
        }
        selectedPack = res.pack;
        selectedModule = res.module_name;
        await loadEditableSkillsIntoSelect();
        await loadSelectedSkillSource(res.pack, res.module_name);
        window.dispatchEvent(new Event('duck-catalog-changed'));
        onSpeakCallback?.(
          `[SKILL STUDIO PASS] Đã hoàn tất ${res.module_name} (${res.version}) sau ${res.rounds_used} vòng và Hot-Reload vào bộ não Vịt!`
        );
      }
    } catch (err) {
      if (logEl) logEl.textContent = `[ERROR] ${String(err)}`;
    } finally {
      btn.disabled = false;
      btn.textContent = studioMode === 'create' ? 'Tạo mã và chạy kiểm thử' : 'Cập nhật và chạy kiểm thử';
    }
  });

  document.getElementById('btn-dws-manual-save')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const logEl = document.getElementById('dws-studio-log');
    const sCode =
      (document.getElementById('dws-editor-skill') as HTMLTextAreaElement | null)?.value || '';
    const tCode =
      (document.getElementById('dws-editor-test') as HTMLTextAreaElement | null)?.value || '';
    const modName =
      studioMode === 'create'
        ? (document.getElementById('dws-new-mod-input') as HTMLInputElement | null)?.value.trim() ||
        selectedModule
        : selectedModule;
    if (!modName || !sCode.trim()) return;

    btn.disabled = true;
    try {
      const res = await invoke<SkillEvolutionPayload>('evolver_manual_save', {
        pack: studioMode === 'create' ? 'auto_skills' : selectedPack,
        moduleName: modName,
        skillCode: sCode,
        testCode: tCode,
      });
      if (logEl) {
        logEl.textContent = `${res.logs.join('\n')}\n\n${res.pytest_output}`;
      }
      if (res.ok) {
        await loadEditableSkillsIntoSelect();
        await loadSelectedSkillSource(res.pack, res.module_name);
      }
    } catch (err) {
      if (logEl) logEl.textContent = `[SAVE ERR] ${String(err)}`;
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('btn-dws-activate-ver')?.addEventListener('click', async () => {
    const ver =
      (document.getElementById('dws-version-select') as HTMLSelectElement | null)?.value || '';
    const logEl = document.getElementById('dws-studio-log');
    if (!selectedPack || !selectedModule || !ver) return;
    const res = await invoke<SkillEvolutionPayload>('evolver_activate_version', {
      pack: selectedPack,
      moduleName: selectedModule,
      version: ver,
    });
    if (logEl) logEl.textContent = res.logs.join('\n');
    await loadSelectedSkillSource(selectedPack, selectedModule);
  });

  document.getElementById('btn-dws-minimize')?.addEventListener('click', () => {
    toggleWorkspaceModal(false);
    window.dispatchEvent(new CustomEvent('duck-chat-switch-compact'));
  });

  document.getElementById('btn-dws-publish-cloud')?.addEventListener('click', async () => {
    const logEl = document.getElementById('dws-studio-log');
    const pack = studioMode === 'create' ? 'auto_skills' : selectedPack || 'auto_skills';
    const modName =
      studioMode === 'create'
        ? (document.getElementById('dws-new-mod-input') as HTMLInputElement | null)?.value.trim() ||
        selectedModule
        : selectedModule;
    if (!modName) {
      if (logEl) logEl.textContent = '[CLOUD] Hãy chọn hoặc lưu 1 Python Skill trước khi đẩy lên MongoDB.';
      return;
    }
    const btn = document.getElementById('btn-dws-publish-cloud') as HTMLButtonElement | null;
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Đang đẩy...';
    }
    try {
      const doc = await invoke<{ skill_key: string; name: string }>('cloud_publish_pack_skill', {
        pack,
        moduleName: modName,
      });
      if (logEl) {
        logEl.textContent = `[CLOUD OK] Đã đẩy ${doc.name} (${doc.skill_key}) lên MongoDB Cloud — các máy khác có thể tải về chạy local ngay.`;
      }
      onSpeakCallback?.(`[CLOUD PUBLISHED] Đã đẩy Python Skill "${doc.name}" lên Cloud thành công.`);
    } catch (err) {
      if (logEl) logEl.textContent = `[CLOUD ERR] ${String(err)}`;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Đẩy lên Cloud';
      }
    }
  });

  document.getElementById('btn-dws-hot-reload')?.addEventListener('click', async () => {
    const logEl = document.getElementById('dws-studio-log');
    const cat = await invoke<PackCatalogSummary>('pack_reload_catalog');
    window.dispatchEvent(new Event('duck-catalog-changed'));
    if (logEl) logEl.textContent = `[HOT-RELOAD OK] Đã nạp lại ${cat.total_tools} tools từ đĩa.`;
  });

  document.getElementById('btn-dws-delete-skill')?.addEventListener('click', async () => {
    if (!selectedPack || !selectedModule) return;
    const logEl = document.getElementById('dws-studio-log');
    const res = await invoke<SkillEvolutionPayload>('evolver_delete_skill', {
      pack: selectedPack,
      moduleName: selectedModule,
    });
    if (logEl) logEl.textContent = res.logs.join('\n');
    selectedModule = '';
    await loadEditableSkillsIntoSelect();
  });

  // Load initial default session in background
  void refreshWorkspaceSidebarData();
}
