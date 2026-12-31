import { invoke } from '@tauri-apps/api/core';
import {
  clearStickyNotes,
  pinStickyNote,
  startCustomTimer,
  stopCustomTimer,
  toggleEdgePeekMode,
  toggleStickyNotesWidget,
} from '../frontend/ui';
import { appState } from '../core/state';
import { spawnParticles } from '../core/particles';
import { BrowserInsights, MemoryInsights, WeatherEffectMode } from '../core/types';
import {
  arrangeDesktopWindows,
  minimizeMultipleWindows,
  performWindowAction,
  startPhysicalPush,
  startPhysicalResize,
} from '../physics/windowInteract';
import {
  arrangeDesktopIcons,
  startDragDesktopIcon,
} from '../physics/desktopIconInteract';
import { equipAccessory3D } from '../characters/accessories3d';
import {
  clearTemporaryAccessoryTimer,
  triggerGooseMischiefMode,
  triggerManualBeatDance,
} from '../core/rhythmAndGoose';
import {
  triggerBackflip,
  triggerClimbWindow,
  triggerDuckRadarScan,
  triggerDuckSleepMode,
  triggerDuckWheelRoll,
  triggerExploreInsideWindow,
  triggerHulkRageMode,
  triggerInteractInsideWindow,
  triggerSpin,
  triggerStartSwimming,
  triggerStopSwimming,
  triggerDesktopFlight,
  landDesktopFlight,
  triggerWindowPaperCrash,
  triggerWindowSwing,
} from '../physics/physics';
import { clearCachedVrm } from '../characters/vrmManager';
import { setProactiveContextEnabled } from '../core/contextCompanion';
import {
  createDetailedAnimeCharacter,
  createMicroDuckCharacter,
} from '../characters/characterRig';
import {
  isQuestionOrMetaDiscussion,
  parseAccessoryCommand,
  parseClipboardCommand,
  parseDeepSystemCommand,
  parseDesktopIconCommand,
  parseProcessCommand,
  parseStickyNoteCommand,
  parseTimerCommand,
  parseWebSearchCommand,
  parseWorkspaceCommand,
} from './commandParsers';

export const COMMON_TOOLS: Array<{ keys: string[]; target: string; label: string }> = [
  { keys: ['vs code', 'vscode', 'vs_code', 'visual studio code'], target: 'code', label: 'VS Code' },
  { keys: ['chrome', 'google chrome'], target: 'chrome', label: 'Google Chrome' },
  { keys: ['edge', 'microsoft edge'], target: 'msedge', label: 'Microsoft Edge' },
  { keys: ['youtube', 'youtobe', 'yt'], target: 'https://www.youtube.com', label: 'YouTube' },
  { keys: ['google', 'gg'], target: 'https://www.google.com', label: 'Google' },
  { keys: ['facebook', 'fb'], target: 'https://www.facebook.com', label: 'Facebook' },
  { keys: ['github'], target: 'https://github.com', label: 'GitHub' },
  { keys: ['gmail'], target: 'https://mail.google.com', label: 'Gmail' },
  { keys: ['chatgpt', 'gpt'], target: 'https://chatgpt.com', label: 'ChatGPT' },
  { keys: ['tiktok'], target: 'https://www.tiktok.com', label: 'TikTok' },
  { keys: ['notepad', 'ghi chú'], target: 'notepad', label: 'Notepad' },
  { keys: ['máy tính', 'may tinh', 'calc', 'calculator'], target: 'calc', label: 'Máy tính (Calculator)' },
  { keys: ['paint', 'vẽ'], target: 'mspaint', label: 'Paint' },
  { keys: ['powershell', 'terminal', 'cmd'], target: 'cmd', label: 'Command Prompt' },
  { keys: ['explorer', 'thư mục', 'thu muc'], target: 'explorer', label: 'File Explorer' },
  { keys: ['cài đặt', 'cai dat', 'settings'], target: 'ms-settings:', label: 'Cài đặt Windows' },
  { keys: ['task manager', 'quản lý tác vụ'], target: 'taskmgr', label: 'Task Manager' },
  { keys: ['word'], target: 'winword', label: 'Microsoft Word' },
  { keys: ['excel'], target: 'excel', label: 'Microsoft Excel' },
];

export function resolveToolTarget(rawName: string): { target: string; label: string } {
  const norm = rawName.trim().toLowerCase().replace(/[_-]+/g, ' ');
  for (const tool of COMMON_TOOLS) {
    if (tool.keys.some((k) => norm === k || norm.includes(k))) {
      return { target: tool.target, label: tool.label };
    }
  }
  return { target: rawName.trim(), label: rawName.trim() };
}

export interface HeuristicCommandRouterDeps {
  speak: (msg: string) => void;
  pushChatHistory: (role: 'user' | 'assistant', content: string) => void;
  recordLearnedCommand: (cmd: string) => void;
  executeChainedHeuristicCommands: (userText: string) => Promise<boolean>;
  generateDailySummary: (ins: MemoryInsights) => Promise<string>;
  runMemoryCheck: (interactive?: boolean) => Promise<MemoryInsights | null>;
  runBrowserHistoryCheck: (interactive?: boolean) => Promise<BrowserInsights | null>;
  runGeminiVisionScreen: (customQuestion?: string) => Promise<void>;
  runProcessManager: (action?: 'top' | 'kill', target?: string, interactive?: boolean) => Promise<string>;
  runDeepSystemControl: (action: string, param?: string, interactive?: boolean) => Promise<string>;
  runSmartDbSupportBriefing: (autoRestore?: boolean) => Promise<string>;
  syncLiveWeather3D: (mode?: WeatherEffectMode | 'auto', interactive?: boolean, city?: string) => Promise<string>;
  loadAndSpeakLiveNews: (sourceOverride?: string, interactive?: boolean) => Promise<string>;
  runEnglishMiniQuiz: () => Promise<string>;
  loadNextEnglishLesson: (topicOverride?: string, interactive?: boolean) => Promise<string>;
  triggerRandomFeatureOrEffect: (interactive?: boolean) => Promise<string>;
  runPortManager: (action: 'list' | 'kill', port?: number, interactive?: boolean) => Promise<string>;
  runGitStatusCheck: (repoPath?: string, interactive?: boolean) => Promise<string>;
  runClipboardHistoryCheck: (interactive?: boolean) => Promise<string>;
  createCustomMacroFromText: (name: string, cmdText: string) => Promise<string>;
  runMacroRoutine: (name: string, interactive?: boolean) => Promise<string>;
  runClipboardTool: (action: 'read' | 'summarize' | 'translate' | 'copy', text?: string, interactive?: boolean) => Promise<string>;
  runSmartWebSearch: (engine: string, query: string, interactive?: boolean) => Promise<string>;
  runOcrAndSummarize: (interactive?: boolean) => Promise<string>;
  runOpenLatestScreenshot: (openFolder?: boolean) => Promise<void>;
  runHardwareAction: (
    action: 'brightness_up' | 'brightness_down' | 'clean_ram' | 'taskmgr',
    interactive?: boolean
  ) => Promise<string>;
  runPcMedia: (action: 'vol_up' | 'vol_down' | 'mute' | 'play_pause' | 'next' | 'prev') => Promise<void>;
  runPcOpen: (target: string, label: string) => Promise<void>;
  runPcOpenFile: (pathQuery: string) => Promise<void>;
  runPcScreenshot: () => Promise<string | null>;
}

export function createHeuristicCommandRouter(deps: HeuristicCommandRouterDeps) {
  async function tryHandlePcCommand(userText: string): Promise<boolean> {
    const lower = userText.toLowerCase().trim();

    if (
      lower.includes('ocr') ||
      lower.includes('đọc ảnh') ||
      lower.includes('doc anh') ||
      lower.includes('đọc màn hình') ||
      lower.includes('tóm tắt ảnh') ||
      lower.includes('tom tat anh') ||
      lower.includes('tóm tắt màn hình') ||
      lower.includes('trên màn hình là gì')
    ) {
      await deps.runOcrAndSummarize(true);
      return true;
    }
    if (lower.includes('mở ảnh') || lower.includes('mo anh') || lower.includes('xem ảnh chụp') || lower.includes('show ảnh')) {
      await deps.runOpenLatestScreenshot(false);
      return true;
    }
    if (lower.includes('chụp màn hình') || lower.includes('chup man hinh') || lower.includes('chụp ảnh') || lower.includes('screenshot')) {
      await deps.runPcScreenshot();
      return true;
    }

    if (lower.includes('tăng độ sáng') || lower.includes('tang do sang') || lower.includes('sáng lên')) {
      await deps.runHardwareAction('brightness_up');
      return true;
    }
    if (lower.includes('giảm độ sáng') || lower.includes('giam do sang') || lower.includes('tối đi')) {
      await deps.runHardwareAction('brightness_down');
      return true;
    }
    if (lower.includes('dọn ram') || lower.includes('don ram') || lower.includes('giải phóng ram') || lower.includes('xóa ram')) {
      await deps.runHardwareAction('clean_ram');
      return true;
    }

    if (lower.includes('khóa màn hình') || lower.includes('khoa man hinh') || lower === 'lock') {
      deps.speak('Đang khóa màn hình máy tính ngay đây!');
      await invoke('lock_pc_screen').catch(() => { });
      return true;
    }

    if (lower.includes('tăng âm') || lower.includes('tang am') || lower.includes('to tiếng') || lower.includes('vol up')) {
      await deps.runPcMedia('vol_up');
      return true;
    }
    if (lower.includes('giảm âm') || lower.includes('giam am') || lower.includes('nhỏ tiếng') || lower.includes('vol down')) {
      await deps.runPcMedia('vol_down');
      return true;
    }
    if (lower.includes('tắt tiếng') || lower.includes('tat tieng') || lower.includes('im lặng') || lower.includes('mute')) {
      await deps.runPcMedia('mute');
      return true;
    }
    if (lower.includes('dừng nhạc') || lower.includes('dung nhac') || lower.includes('tạm dừng') || lower.includes('phát nhạc') || lower.includes('bật nhạc')) {
      await deps.runPcMedia('play_pause');
      return true;
    }
    if (lower.includes('qua bài') || lower.includes('bài tiếp') || lower.includes('next track')) {
      await deps.runPcMedia('next');
      return true;
    }
    if (lower.includes('bài trước') || lower.includes('bai truoc')) {
      await deps.runPcMedia('prev');
      return true;
    }

    const ytMatch = lower.match(/(?:mở|mo|tìm|tim|bật|bat|xem)\s+(?:youtube|youtobe|yt)(?:\s+(.+))?/i);
    if (ytMatch || lower.includes('youtube') || lower.includes('youtobe')) {
      const rawQuery = ytMatch?.[1]?.replace(/\b(lên|len|giúp|giup|đi|di|nào|nao|nhé|nhe)\b/gi, '').trim();
      if (rawQuery && rawQuery.length > 0) {
        await deps.runPcOpen(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(rawQuery)}`,
          `YouTube (${rawQuery})`
        );
      } else {
        await deps.runPcOpen('https://www.youtube.com', 'YouTube');
      }
      return true;
    }

    const ggSearch = lower.match(/(?:tìm|tim|search|tra)\s+(?:google|gg)?\s*(.+)/i);
    if (ggSearch && ggSearch[1] && !lower.includes('cửa sổ') && !lower.includes('phần cứng') && !lower.includes('mạng') && !lower.includes('bitcoin') && !lower.includes('btc')) {
      const q = ggSearch[1].replace(/\b(giúp|giup|với|voi|nhé|nhe)\b/gi, '').trim();
      if (q.length > 0 && !['google', 'gg'].includes(q)) {
        await deps.runPcOpen(`https://www.google.com/search?q=${encodeURIComponent(q)}`, `Google (${q})`);
        return true;
      }
    }

    const urlMatch = userText.match(/https?:\/\/[^\s]+/i);
    if (urlMatch) {
      await deps.runPcOpen(urlMatch[0], urlMatch[0]);
      return true;
    }

    const isOpenVerb =
      lower.includes('mở') || lower.includes('mo ') || lower.includes('mo t') || lower.includes('bật') || lower.includes('bat ') || lower.includes('chạy') || lower.includes('open');
    if (isOpenVerb) {
      for (const item of COMMON_TOOLS) {
        if (item.keys.some((k) => lower.includes(k))) {
          await deps.runPcOpen(item.target, item.label);
          return true;
        }
      }
    }

    const explicitFileMatch = userText.match(
      /(?:mở|mo|bật|bat|chạy|chay|open)\s+(?:t\s+|tớ\s+|cho tớ\s+|cho t\s+|giúp\s+|hộ\s+)?(?:file|tệp|tep|tập tin|tap tin)\s*["']?([a-zA-Z0-9_.\-\\/: ]+)["']?/i
    );
    const extFileMatch = userText.match(
      /(?:mở|mo|bật|bat|chạy|chay|open|xem)\s+(?:t\s+|tớ\s+|cho tớ\s+|cho t\s+|giúp\s+|hộ\s+)?["']?([a-zA-Z0-9_.\-\\/: ]+\.[a-zA-Z0-9]{1,8})["']?/i
    );

    const matchedFile = explicitFileMatch?.[1]?.trim() || extFileMatch?.[1]?.trim();
    if (matchedFile) {
      const cleanFile = matchedFile.replace(/[?!.]+$/, '').trim();
      if (
        !cleanFile.startsWith('http') &&
        !cleanFile.includes('youtube') &&
        !cleanFile.includes('google')
      ) {
        await deps.runPcOpenFile(cleanFile);
        return true;
      }
    }

    const folderMatch = userText.match(
      /(?:mở|mo|open)\s+(?:t\s+|tớ\s+|cho tớ\s+|cho t\s+|giúp\s+|hộ\s+)?(?:thư mục|thu muc|folder|directory)\s*(.*)/i
    );
    if (folderMatch) {
      const rawFolder = folderMatch[1]?.trim().toLowerCase() || '';
      let targetPath = folderMatch[1]?.trim() || '.';
      if (rawFolder === 'desktop' || rawFolder === 'màn hình') targetPath = '%USERPROFILE%\\Desktop';
      else if (rawFolder === 'download' || rawFolder === 'downloads' || rawFolder === 'tải về') targetPath = '%USERPROFILE%\\Downloads';
      else if (rawFolder === 'document' || rawFolder === 'documents' || rawFolder === 'tài liệu') targetPath = '%USERPROFILE%\\Documents';
      await deps.runPcOpen(targetPath, folderMatch[1]?.trim() || 'Thư mục');
      return true;
    }

    return false;
  }

  async function tryRunDevMacroWeatherEdgeCommand(
    text: string
  ): Promise<{ label: string; msg: string } | null> {
    if (isQuestionOrMetaDiscussion(text)) return null;
    const lower = text.toLowerCase().trim();

    if (/(?:nấp mép|nap mep|chế độ nấp|ẩn sang mép|edge peek|ra khỏi mép)/i.test(lower)) {
      const force = /tắt|thoát|ra khỏi|off/i.test(lower) ? false : /bật|vào|on/i.test(lower) ? true : undefined;
      const msg = toggleEdgePeekMode(force);
      return { label: 'Nấp mép màn hình', msg };
    }

    if (
      /(?:thời tiết|thoi tiet|nhiệt độ\s+(?:hôm nay|ở|tại|ngoài trời|hiện tại)|độ ẩm\s+(?:hôm nay|ở|tại|ngoài trời)|hiệu ứng\s*(?:mưa|nắng|tuyết|lạnh|gió|ban đêm|quang|trời)|gió xoáy|bật trời|cho trời|trời\s*(?:mưa|nắng|tuyết|lạnh|gió|quang|tối|ban đêm)|tắt hiệu ứng thời tiết)/i.test(
        lower
      )
    ) {
      let mode: WeatherEffectMode | 'auto' = 'auto';
      if (lower.includes('tắt hiệu ứng') || lower.includes('trời quang') || lower.includes('hiệu ứng quang')) {
        mode = 'clear';
      } else if (lower.includes('hiệu ứng mưa') || lower.includes('trời mưa') || lower.includes('bật mưa')) {
        mode = 'rain';
      } else if (lower.includes('hiệu ứng nắng') || lower.includes('trời nắng') || lower.includes('nắng nóng')) {
        mode = 'hot';
      } else if (
        lower.includes('hiệu ứng tuyết') ||
        lower.includes('hiệu ứng lạnh') ||
        lower.includes('trời tuyết') ||
        lower.includes('trời lạnh')
      ) {
        mode = 'cold';
      } else if (lower.includes('hiệu ứng gió') || lower.includes('gió xoáy') || lower.includes('trời gió')) {
        mode = 'wind';
      } else if (lower.includes('hiệu ứng ban đêm') || lower.includes('ban đêm') || lower.includes('trời tối')) {
        mode = 'night';
      }

      let cityOverride: string | undefined;
      if (lower.includes('sài gòn') || lower.includes('sai gon') || lower.includes('hồ chí minh') || lower.includes('hcm')) {
        cityOverride = 'Ho Chi Minh';
      } else if (lower.includes('hà nội') || lower.includes('ha noi')) {
        cityOverride = 'Hanoi';
      } else if (lower.includes('đà nẵng') || lower.includes('da nang')) {
        cityOverride = 'Da Nang';
      } else if (lower.includes('đà lạt') || lower.includes('da lat')) {
        cityOverride = 'Da Lat';
      } else if (lower.includes('hải phòng') || lower.includes('hai phong')) {
        cityOverride = 'Hai Phong';
      } else if (lower.includes('cần thơ') || lower.includes('can tho')) {
        cityOverride = 'Can Tho';
      } else if (lower.includes('nha trang')) {
        cityOverride = 'Nha Trang';
      } else if (lower.includes('huế') || lower.includes('hue')) {
        cityOverride = 'Hue';
      } else if (lower.includes('vũng tàu') || lower.includes('vung tau')) {
        cityOverride = 'Vung Tau';
      } else if (lower.includes('sa pa') || lower.includes('sapa')) {
        cityOverride = 'Sapa';
      } else {
        const mCity = text.match(
          /(?:thời tiết|thoi tiet|nhiệt độ|nhiet do)\s+(?:ở|o|tại|tai|của|cua|in|at)?\s*([a-zA-ZÀ-ỹ0-9\s\-]{2,32})$/i
        );
        if (mCity?.[1]) {
          const cand = mCity[1].trim();
          const cl = cand.toLowerCase();
          if (
            !/^(?:hôm nay|hom nay|bây giờ|bay gio|hiện tại|hien tai|thế nào|the nao|sao rồi|ra sao|3d|live|auto)$/i.test(
              cl
            )
          ) {
            cityOverride = cand;
          }
        }
      }
      const msg = await deps.syncLiveWeather3D(mode, true, cityOverride);
      return { label: 'Thời tiết & Độ ẩm Live', msg };
    }

    if (
      /(?:đọc báo|doc bao|điểm tin|diem tin|xem tin tức|đọc tin mới|tin tức hôm nay|tin tức mới|znews|cafef|moneyh|vneconomy|vnexpress|dantri|tuoitre|hackernews)/i.test(
        lower
      )
    ) {
      let srcOverride: string | undefined;
      if (lower.includes('znews') || lower.includes('zing')) srcOverride = 'znews';
      else if (lower.includes('cafef')) srcOverride = 'cafef';
      else if (lower.includes('money') || lower.includes('tài chính') || lower.includes('vneconomy')) srcOverride = 'money';
      else if (lower.includes('vnexpress')) srcOverride = 'vnexpress';
      else if (lower.includes('dantri') || lower.includes('dân trí')) srcOverride = 'dantri';
      else if (lower.includes('tuoitre') || lower.includes('tuổi trẻ')) srcOverride = 'tuoitre';
      else if (lower.includes('hackernews')) srcOverride = 'hackernews';
      const msg = await deps.loadAndSpeakLiveNews(srcOverride, true);
      return { label: 'Đọc Tin Mới Live', msg };
    }

    if (
      /(?:mở bảng học tiếng anh|mở english coach|luyện nói tiếng anh|học flashcard|flashcard tiếng anh|sổ từ srs)/i.test(
        lower
      )
    ) {
      const tab = lower.includes('nói') ? 'speak' : lower.includes('srs') || lower.includes('sổ') ? 'srs' : 'learn';
      window.dispatchEvent(new CustomEvent('duck-open-english-coach', { detail: { tab } }));
      return { label: 'Duck English Coach', msg: 'Đã mở bảng Duck English Coach 4 Tab cho bạn!' };
    }
    const lookupMatch = text.match(/^(?:tra\s+từ|tra\s+nghĩa\s+từ)\s+([a-zA-Z\-']{2,32})/i);
    if (lookupMatch?.[1]) {
      const wordQuery = lookupMatch[1].trim();
      window.dispatchEvent(
        new CustomEvent('duck-open-english-coach', { detail: { tab: 'learn', wordQuery } })
      );
      return { label: 'Tra Từ Tiếng Anh', msg: `Đang tra từ "${wordQuery}" trên MongoDB & từ điển...` };
    }
    if (
      /(?:đố vui tiếng anh|on tap tieng anh|ôn tập tiếng anh|kiểm tra từ vựng|quiz tiếng anh)/i.test(lower)
    ) {
      const msg = await deps.runEnglishMiniQuiz();
      return { label: 'Đố Vui Tiếng Anh', msg };
    }
    if (/(?:học tiếng anh|hoc tieng anh|học từ vựng|hoc tu vung|dạy tiếng anh|day tieng anh|từ vựng hôm nay|english word|new word)/i.test(lower)) {
      const topicMatch = text.match(/(?:chủ đề|chu de|topic)\s+([a-zA-Z0-9\s\-]{2,32})$/i);
      const topic = topicMatch?.[1]?.trim();
      const msg = await deps.loadNextEnglishLesson(topic, true);
      return { label: 'Học Tiếng Anh Live', msg };
    }

    if (/(?:hiệu ứng random|tính năng random|hiệu ứng ngẫu nhiên|random effect|random fx|bung hiệu ứng)/i.test(lower)) {
      const msg = await deps.triggerRandomFeatureOrEffect(true);
      return { label: 'Hiệu Ứng Random', msg };
    }

    const killPortMatch = lower.match(/(?:kill|đóng|dong|tắt|tat|giải phóng|giai phong)\s*(?:port|cổng|cong)\s*(\d{2,5})/i);
    if (killPortMatch?.[1]) {
      const p = Number(killPortMatch[1]);
      const msg = await deps.runPortManager('kill', p, true);
      return { label: `Kill Port ${p}`, msg };
    }
    if (/(?:quét port|xem port|port nào|kiểm tra port|kiểm tra cổng|list port|dev port)/i.test(lower)) {
      const msg = await deps.runPortManager('list', undefined, true);
      return { label: 'Quét Port Dev', msg };
    }

    if (/(?:check git|git status|kiểm tra git|trạng thái git|nhánh git)/i.test(lower)) {
      const msg = await deps.runGitStatusCheck('', true);
      return { label: 'Check Git Status', msg };
    }

    if (/(?:xóa lịch sử clipboard|clear clipboard history)/i.test(lower)) {
      await invoke('clipboard_history_clear').catch(() => { });
      const msg = '[CLIPBOARD HISTORY] Đã xóa sạch lịch sử clipboard trong SQLite.';
      deps.speak(msg);
      return { label: 'Xóa lịch sử Clipboard', msg };
    }
    if (/(?:lịch sử clipboard|clipboard history|clipboard cũ|các đoạn đã copy|xem lại copy)/i.test(lower)) {
      const msg = await deps.runClipboardHistoryCheck(true);
      return { label: 'Lịch sử Clipboard', msg };
    }

    const createMacroMatch = text.match(/tạo macro\s+([^:]{2,30}):\s*(.+)$/i);
    if (createMacroMatch?.[1] && createMacroMatch?.[2]) {
      const msg = await deps.createCustomMacroFromText(createMacroMatch[1], createMacroMatch[2]);
      deps.speak(msg);
      return { label: 'Tạo Macro SQLite', msg };
    }
    if (/(?:danh sách macro|xem macro|list macro)/i.test(lower)) {
      const msg = await deps.runMacroRoutine('list', true);
      return { label: 'Danh sách Macro', msg };
    }
    const runMacroMatch = lower.match(
      /(?:chạy|chay|bật|bat|kích hoạt|kich hoat|mở|mo|run)\s+(?:macro\s+)?(chế độ\s+code|chế độ\s+họp|chế độ\s+giải lao|[a-z0-9_ ]{2,25})/i
    );
    const runMacroBuiltin =
      /(?:chạy|chay|bật|bat|kích hoạt|kich hoat|mở|mo|run)\s+(?:macro\s+)?(?:chế độ\s+code|chế độ\s+họp|chế độ\s+giải lao)/i.test(
        lower
      );
    if (
      runMacroBuiltin ||
      lower.startsWith('chạy macro ') ||
      lower.startsWith('run macro ')
    ) {
      const targetName = lower.startsWith('chạy macro ')
        ? text.slice(11).trim()
        : lower.startsWith('run macro ')
          ? text.slice(10).trim()
          : runMacroMatch?.[1] || lower;
      const msg = await deps.runMacroRoutine(targetName, true);
      return { label: `Macro: ${targetName}`, msg };
    }

    return null;
  }

  async function fallbackHeuristicCommandHandler(
    userText: string,
    allowChaining = true
  ): Promise<boolean> {
    if (allowChaining) {
      const chained = await deps.executeChainedHeuristicCommands(userText);
      if (chained) return true;
    }

    const lower = userText.toLowerCase();

    if (
      lower.includes('trí nhớ') ||
      lower.includes('tri nho') ||
      lower.includes('bộ nhớ') ||
      lower.includes('thói quen') ||
      lower.includes('thoi quen') ||
      lower.includes('đánh giá hôm nay') ||
      lower.includes('tổng kết ngày')
    ) {
      const ins = await deps.runMemoryCheck(true);
      if (ins && (lower.includes('đánh giá hôm nay') || lower.includes('tổng kết ngày'))) {
        const sum = await deps.generateDailySummary(ins);
        deps.speak(`[TỔNG KẾT NGÀY] ${sum}`);
        deps.pushChatHistory('assistant', sum);
      } else {
        deps.pushChatHistory('assistant', 'Đã hiển thị trí nhớ & thói quen học được trên bảng trái.');
      }
      return true;
    }

    if (
      lower.includes('hay nghe') ||
      lower.includes('kênh youtube') ||
      lower.includes('kenh youtube') ||
      lower.includes('hay xem') ||
      lower.includes('trang hay vào') ||
      lower.includes('trang web hay') ||
      lower.includes('lịch sử web') ||
      lower.includes('gợi ý nhạc') ||
      lower.includes('theo dõi trình duyệt')
    ) {
      deps.recordLearnedCommand('Xem lịch sử trình duyệt');
      await deps.runBrowserHistoryCheck(true);
      deps.pushChatHistory('assistant', 'Đã kiểm tra thói quen trình duyệt & kênh YouTube hay xem.');
      return true;
    }

    if (
      lower.includes('microduck') ||
      lower.includes('con vịt') ||
      lower.includes('nhân vật vịt') ||
      lower.includes('đổi sang vịt') ||
      lower.includes('doi sang vit') ||
      lower.includes('bdx')
    ) {
      deps.recordLearnedCommand('Đổi NVIDIA MicroDuck');
      await clearCachedVrm();
      createMicroDuckCharacter();
      spawnParticles(appState.posX, appState.posY - 90, 14, 0x76b900);
      const reply = 'Quạc quạc! Tớ đã biến hình thành NVIDIA MicroDuck (BDX Droid 3D) rồi đây!';
      deps.speak(reply);
      deps.pushChatHistory('assistant', reply);
      return true;
    }
    if (
      lower.includes('cyber idol') ||
      lower.includes('nhân vật nữ') ||
      lower.includes('đổi về idol') ||
      lower.includes('doi ve idol')
    ) {
      deps.recordLearnedCommand('Đổi Cyber Idol');
      await clearCachedVrm();
      createDetailedAnimeCharacter();
      spawnParticles(appState.posX, appState.posY - 90, 10, 0x38bdf8);
      const reply = 'Đã chuyển về nhân vật Cyber Idol 3D!';
      deps.speak(reply);
      deps.pushChatHistory('assistant', reply);
      return true;
    }
    if (lower.includes('lộn nhào') || lower.includes('lon nhao') || lower.includes('backflip') || lower.includes('nhào lộn')) {
      deps.recordLearnedCommand('Lộn nhào Backflip');
      triggerBackflip();
      deps.pushChatHistory('assistant', 'Đã thực hiện cú lộn nhào Backflip.');
      return true;
    }
    if (lower.includes('xoay vòng') || lower.includes('xoay tít') || lower.includes('xoay tit') || lower === 'spin') {
      deps.recordLearnedCommand('Xoay vòng Spin');
      triggerSpin();
      deps.pushChatHistory('assistant', 'Đã xoay vòng tròn tốc độ cao.');
      return true;
    }
    if (
      lower.includes('bánh xe') ||
      lower.includes('banh xe') ||
      lower.includes('gập người') ||
      lower.includes('gap nguoi') ||
      lower.includes('lướt xe') ||
      lower.includes('luot xe') ||
      lower.includes('đi nhanh') ||
      lower.includes('di nhanh')
    ) {
      deps.recordLearnedCommand('Gập Lướt Bánh Xe');
      await triggerDuckWheelRoll();
      deps.pushChatHistory('assistant', 'Đã bật chế độ MicroDuck gập người lướt bánh xe.');
      return true;
    }
    if (lower.includes('radar') || lower.includes('quét radar') || lower.includes('quet radar')) {
      deps.recordLearnedCommand('Quét Radar 360');
      await triggerDuckRadarScan();
      deps.pushChatHistory('assistant', 'MicroDuck đã kích hoạt chế độ Radar quét môi trường.');
      return true;
    }
    if (
      lower.includes('ngủ đi') ||
      lower.includes('ngu di') ||
      lower.includes('ngủ đông') ||
      lower.includes('sleep') ||
      lower.includes('nghi ngoi')
    ) {
      deps.recordLearnedCommand('Ngủ đông');
      await triggerDuckSleepMode();
      deps.pushChatHistory('assistant', 'MicroDuck đã vào chế độ ngủ đông.');
      return true;
    }
    if (
      lower.includes('đầu vịt tròn') ||
      lower.includes('dau vit tron') ||
      lower.includes('vùng đầu') ||
      lower.includes('vung dau') ||
      lower.includes('lip sync') ||
      lower.includes('lipsync') ||
      lower.includes('biểu cảm mặt') ||
      lower.includes('bieu cam mat')
    ) {
      deps.recordLearnedCommand('Đầu Vịt Tròn Lip-Sync');
      window.dispatchEvent(new CustomEvent('duck-open-head-avatar-studio'));
      deps.pushChatHistory('assistant', 'Đã mở Studio Đầu Vịt Tròn 3D để thử Lip-Sync, 10 biểu cảm mặt, ghim nút tròn hoặc xuất PNG/Sprite cho app ngoài.');
      return true;
    }
    if (
      lower.includes('hạ cánh') || lower.includes('dừng bay') || lower.includes('ha canh')
    ) {
      landDesktopFlight();
      return true;
    }
    if (
      lower.includes('bay chậm') || lower.includes('bay cham') || lower.includes('cất cánh') ||
      lower.includes('bơi không trung') ||
      lower.includes('boi khong trung') ||
      lower.includes('vịt bơi') ||
      lower.includes('vit boi') ||
      lower.includes('đạp chân bay') ||
      lower.includes('dap chan bay') ||
      lower.includes('air swim')
    ) {
      deps.recordLearnedCommand('Bay chậm tự động');
      const started = triggerDesktopFlight(true);
      deps.pushChatHistory('assistant', started ? 'MicroDuck đang bay chậm.' : 'Chưa thể cất cánh. Kiểm tra trạng thái, pin và nhiên liệu.');
      return true;
    }
    if (
      lower.includes('đi bơi') ||
      lower.includes('di boi') ||
      lower.includes('bơi lội') ||
      lower.includes('boi loi') ||
      lower.includes('bơi đi') ||
      lower.includes('boi di') ||
      lower.includes('hồ bơi') ||
      lower.includes('ho boi') ||
      lower.includes('tắm biển') ||
      lower.includes('tam bien') ||
      lower.includes('swimming') ||
      lower.includes('swim')
    ) {
      deps.recordLearnedCommand('Đi Bơi Hồ 3D');
      triggerStartSwimming(true);
      deps.pushChatHistory('assistant', 'Đã tạo bản đồ hồ bơi 3D, MicroDuck đang nhảy xuống nước bơi sải ra xa giải nhiệt.');
      return true;
    }
    if (
      lower.includes('lên bờ') ||
      lower.includes('len bo') ||
      lower.includes('dừng bơi') ||
      lower.includes('dung boi') ||
      lower.includes('thôi bơi') ||
      lower.includes('thoi boi') ||
      lower.includes('stop swim')
    ) {
      deps.recordLearnedCommand('Lên bờ dừng bơi');
      triggerStopSwimming(true);
      deps.pushChatHistory('assistant', 'MicroDuck đã dừng bơi.');
      return true;
    }
    if (
      lower.includes('xem màn hình') ||
      lower.includes('xem man hinh') ||
      lower.includes('nhìn màn hình') ||
      lower.includes('gemini vision') ||
      lower.includes('màn hình đang có gì') ||
      lower.includes('trên màn hình đang có gì') ||
      lower.includes('màn hình đang làm gì')
    ) {
      deps.recordLearnedCommand('Gemini Vision Màn hình');
      await deps.runGeminiVisionScreen(userText);
      return true;
    }

    if (
      lower.includes('cắt vùng ocr') ||
      lower.includes('cat vung ocr') ||
      lower.includes('ocr vùng') ||
      lower.includes('ocr vung') ||
      lower.includes('cắt màn hình dịch') ||
      lower.includes('cat man hinh dich') ||
      lower.includes('dịch vùng') ||
      lower.includes('dich vung') ||
      lower.includes('ocr dịch') ||
      lower.includes('ocr dich')
    ) {
      deps.recordLearnedCommand('OCR Cắt Vùng & Dịch Thuật');
      window.dispatchEvent(new CustomEvent('duck-start-ocr-snip'));
      deps.pushChatHistory('assistant', 'Đang mở chế độ kéo cắt vùng màn hình để OCR & dịch thuật.');
      return true;
    }

    if (
      lower.includes('điều khiển máy tính') ||
      lower.includes('dieu khien may tinh') ||
      lower.includes('bảng máy tính') ||
      lower.includes('bang may tinh')
    ) {
      deps.recordLearnedCommand('Mở Dialog Điều Khiển Máy Tính');
      window.dispatchEvent(new CustomEvent('duck-open-pc-control'));
      deps.pushChatHistory('assistant', 'Đã mở hộp thoại Điều khiển Máy tính & Google.');
      return true;
    }

    if (
      lower.includes('đâm thủng cửa sổ') ||
      lower.includes('dam thung cua so') ||
      lower.includes('đâm xuyên cửa sổ') ||
      lower.includes('dam xuyen cua so') ||
      lower.includes('thủng trang giấy') ||
      lower.includes('thung trang giay')
    ) {
      deps.recordLearnedCommand('Đâm thủng cửa sổ trang giấy');
      const crashMsg = triggerWindowPaperCrash();
      deps.pushChatHistory('assistant', crashMsg);
      return true;
    }

    if (
      lower.includes('hóa hulk') ||
      lower.includes('hoa hulk') ||
      lower.includes('hulk xanh') ||
      lower.includes('khổng lồ xanh') ||
      lower.includes('khong lo xanh')
    ) {
      deps.recordLearnedCommand('Hóa HULK xanh giận dữ');
      const hulkMsg = triggerHulkRageMode();
      deps.pushChatHistory('assistant', hulkMsg);
      return true;
    }

    if (
      lower.includes('đu cửa sổ') ||
      lower.includes('du cua so') ||
      lower.includes('bám cửa sổ') ||
      lower.includes('bam cua so') ||
      lower.includes('dập mông') ||
      lower.includes('dap mong') ||
      lower.includes('ngồi dập mông') ||
      lower.includes('ngoi dap mong') ||
      lower.includes('window swing')
    ) {
      deps.recordLearnedCommand('Đu cửa sổ & Dập mông');
      const swingMsg = triggerWindowSwing();
      deps.pushChatHistory('assistant', swingMsg);
      return true;
    }

    if (
      lower.includes('trèo cửa sổ') ||
      lower.includes('leo cửa sổ') ||
      lower.includes('leo mép') ||
      lower.includes('trèo lên cửa sổ') ||
      lower.includes('leo lên cửa sổ') ||
      lower.includes('trèo mép') ||
      lower.includes('bám mép') ||
      lower.includes('climb window')
    ) {
      deps.recordLearnedCommand('Trèo mép cửa sổ');
      triggerClimbWindow();
      deps.pushChatHistory('assistant', 'Đang tiếp cận và trèo lên mép cửa sổ.');
      return true;
    }

    if (
      lower.includes('chia đôi') ||
      lower.includes('chia doi') ||
      lower.includes('split screen')
    ) {
      deps.recordLearnedCommand('Chia đôi 2 App');
      await arrangeDesktopWindows('split_2');
      deps.pushChatHistory('assistant', 'Đã chia đôi 2 cửa sổ ứng dụng sang trái/phải 50/50.');
      return true;
    }
    if (lower.includes('xếp lưới') || lower.includes('xep luoi') || lower.includes('grid app')) {
      deps.recordLearnedCommand('Xếp lưới App');
      await arrangeDesktopWindows('grid');
      deps.pushChatHistory('assistant', 'Đã xếp các cửa sổ ứng dụng theo dạng lưới gọn gàng.');
      return true;
    }
    if (lower.includes('xếp tầng') || lower.includes('xep tang') || lower.includes('cascade')) {
      deps.recordLearnedCommand('Xếp tầng App');
      await arrangeDesktopWindows('cascade');
      deps.pushChatHistory('assistant', 'Đã xếp các cửa sổ theo tầng Cascade.');
      return true;
    }
    if (lower.includes('căn giữa app') || lower.includes('căn giữa cửa sổ') || lower.includes('can giua app')) {
      deps.recordLearnedCommand('Căn giữa App');
      await arrangeDesktopWindows('center');
      deps.pushChatHistory('assistant', 'Đã căn giữa cửa sổ đang active trên màn hình.');
      return true;
    }
    if (
      lower.includes('sắp xếp app') ||
      lower.includes('sắp xếp cửa sổ') ||
      lower.includes('sap xep app') ||
      lower.includes('sap xep cua so') ||
      lower.includes('sắp xếp lại màn hình') ||
      lower.includes('sap xep lai')
    ) {
      deps.recordLearnedCommand('Sắp xếp Desktop');
      await arrangeDesktopWindows('grid');
      deps.pushChatHistory('assistant', 'Đã tự động sắp xếp lại các cửa sổ ứng dụng trên màn hình desktop.');
      return true;
    }

    if (lower.includes('dọn màn hình') || lower.includes('don man hinh') || lower.includes('thu hết')) {
      deps.recordLearnedCommand('Dọn màn hình');
      await minimizeMultipleWindows();
      deps.pushChatHistory('assistant', 'Đã dọn gọn các cửa sổ trên màn hình.');
      return true;
    }
    if (lower.includes('thu nhỏ') || lower.includes('thu nho') || lower.includes('nhỏ lại')) {
      deps.recordLearnedCommand('Thu nhỏ cửa sổ');
      startPhysicalResize('shrink');
      deps.pushChatHistory('assistant', 'Đã thu nhỏ cửa sổ đang active.');
      return true;
    }
    if (lower.includes('kéo to') || lower.includes('keo to') || lower.includes('phóng to') || lower.includes('to ra')) {
      deps.recordLearnedCommand('Kéo to cửa sổ');
      startPhysicalResize('expand');
      deps.pushChatHistory('assistant', 'Đã kéo to cửa sổ đang active.');
      return true;
    }
    if (lower.includes('đẩy phải') || lower.includes('sang phải') || lower.includes('day phai')) {
      deps.recordLearnedCommand('Đẩy cửa sổ phải');
      startPhysicalPush(1);
      deps.pushChatHistory('assistant', 'Đã đẩy cửa sổ sang phải.');
      return true;
    }
    if (lower.includes('đẩy trái') || lower.includes('sang trái') || lower.includes('day trai')) {
      deps.recordLearnedCommand('Đẩy cửa sổ trái');
      startPhysicalPush(-1);
      deps.pushChatHistory('assistant', 'Đã đẩy cửa sổ sang trái.');
      return true;
    }
    if (lower.includes('hạ xuống') || lower.includes('ẩn cửa sổ') || lower.includes('ha xuong')) {
      deps.recordLearnedCommand('Ẩn cửa sổ');
      await performWindowAction('minimize');
      deps.pushChatHistory('assistant', 'Đã hạ cửa sổ đang active xuống.');
      return true;
    }
    if (lower.includes('vào trong cửa sổ') || lower.includes('quét khung') || lower.includes('quet khung') || lower.includes('nhảy vào trong')) {
      deps.recordLearnedCommand('Vào trong khung');
      await triggerExploreInsideWindow();
      deps.pushChatHistory('assistant', 'Đã quét khung và nhảy vào bên trong cửa sổ.');
      return true;
    }
    if (lower.includes('chuyển tab') || lower.includes('tác động khung') || lower.includes('tac dong khung') || lower.includes('bật terminal')) {
      deps.recordLearnedCommand('Tác động khung');
      await triggerInteractInsideWindow();
      deps.pushChatHistory('assistant', 'Đã tác động vào khung cửa sổ đang active.');
      return true;
    }

    const desktopIconCmd = parseDesktopIconCommand(userText);
    if (desktopIconCmd) {
      deps.recordLearnedCommand('Kéo/Xếp Icon Desktop');
      if (desktopIconCmd.mode === 'drag') {
        await startDragDesktopIcon(desktopIconCmd.name);
        deps.pushChatHistory('assistant', `Đang thực hiện kéo icon Desktop ${desktopIconCmd.name || 'ngẫu nhiên'}.`);
      } else {
        await arrangeDesktopIcons(desktopIconCmd.mode);
        deps.pushChatHistory('assistant', `Đã sắp xếp icon Desktop (${desktopIconCmd.mode}).`);
      }
      return true;
    }

    const accCmd = parseAccessoryCommand(userText);
    if (accCmd !== null) {
      deps.recordLearnedCommand('Phụ kiện 3D');
      clearTemporaryAccessoryTimer();
      const resType = equipAccessory3D(accCmd, true);
      deps.pushChatHistory('assistant', `Đã cập nhật phụ kiện 3D: ${resType}.`);
      return true;
    }

    if (
      lower.includes('vịt tinh nghịch') ||
      lower.includes('vit tinh nghich') ||
      lower.includes('goose mode') ||
      lower.includes('trêu chuột') ||
      lower.includes('kéo chuột')
    ) {
      deps.recordLearnedCommand('Vịt Tinh Nghịch');
      triggerGooseMischiefMode(true);
      deps.pushChatHistory('assistant', 'Đã bật chế độ Vịt Tinh Nghịch bám theo con trỏ chuột.');
      return true;
    }

    if (
      lower.includes('đếm trứng') ||
      lower.includes('dem trung') ||
      lower.includes('count egg') ||
      lower.includes('có mấy quả trứng') ||
      lower.includes('co may qua trung')
    ) {
      deps.recordLearnedCommand('Đếm Trứng');
      const { triggerEggCountingRoutine } = await import('../frontend/features/liveWebEggUi');
      const count = triggerEggCountingRoutine();
      deps.pushChatHistory(
        'assistant',
        count > 0
          ? `Đang chạy hoạt ảnh đếm ${count} quả trứng Live Web App trên màn hình!`
          : 'Hiện chưa có quả trứng Live Web App nào — bạn có thể yêu cầu tớ tạo app mới để đẻ trứng ngay!'
      );
      return true;
    }

    if (
      lower.includes('bật rảnh tay') ||
      lower.includes('bat ranh tay') ||
      lower.includes('bật wake word') ||
      lower.includes('bật gọi vịt')
    ) {
      const { setWakeWordEnabled } = await import('../frontend/features/siriVoiceUi');
      setWakeWordEnabled(true);
      deps.pushChatHistory('assistant', 'Đã bật Voice Mode rảnh tay! Bạn chỉ cần nói "Này Vịt..." hoặc "Vịt ơi..." bất cứ lúc nào.');
      return true;
    }

    if (
      lower.includes('tắt rảnh tay') ||
      lower.includes('tat ranh tay') ||
      lower.includes('tắt wake word') ||
      lower.includes('tắt gọi vịt')
    ) {
      const { setWakeWordEnabled } = await import('../frontend/features/siriVoiceUi');
      setWakeWordEnabled(false);
      deps.pushChatHistory('assistant', 'Đã tắt lắng nghe từ khóa rảnh tay (bạn vẫn dùng được Ctrl+Space hoặc giữ Ctrl+Shift+Space).');
      return true;
    }

    if (lower.includes('tắt ngữ cảnh') || lower.includes('tắt phản ứng ngữ cảnh')) {
      setProactiveContextEnabled(false);
      deps.pushChatHistory('assistant', 'Đã tắt chế độ tự động thích nghi theo ngữ cảnh ứng dụng.');
      return true;
    }

    if (lower.includes('bật ngữ cảnh') || lower.includes('bật phản ứng ngữ cảnh')) {
      setProactiveContextEnabled(true);
      deps.pushChatHistory('assistant', 'Đã bật Proactive Context Companion: Vịt sẽ tự im lặng khi bạn họp/chơi game fullscreen và cổ vũ khi build/test pass.');
      return true;
    }

    if (
      lower.includes('nhảy theo nhạc') ||
      lower.includes('nhay theo nhac') ||
      lower.includes('beat dance') ||
      lower.includes('cảm nhận nhạc')
    ) {
      deps.recordLearnedCommand('Beat Dance');
      triggerManualBeatDance();
      deps.pushChatHistory('assistant', 'Đang bật chế độ nhảy Equalizer 3D theo nhịp nhạc hệ thống.');
      return true;
    }

    const timerCmd = parseTimerCommand(userText);
    if (timerCmd) {
      deps.recordLearnedCommand('Hẹn giờ / Nhắc việc');
      const msg =
        timerCmd.mode === 'stop'
          ? stopCustomTimer()
          : startCustomTimer(timerCmd.minutes, timerCmd.task);
      deps.pushChatHistory('assistant', msg);
      return true;
    }

    const procCmd = parseProcessCommand(userText);
    if (procCmd) {
      deps.recordLearnedCommand(procCmd.action === 'kill' ? 'Đóng tiến trình' : 'Top ngốn RAM');
      const msg = await deps.runProcessManager(procCmd.action === 'kill' ? 'kill' : 'top', procCmd.target, true);
      deps.pushChatHistory('assistant', msg);
      return true;
    }

    const stickyCmd = parseStickyNoteCommand(userText);
    if (stickyCmd) {
      deps.recordLearnedCommand('Ghim & Lịch Hẹn');
      const msg =
        stickyCmd.mode === 'clear'
          ? await clearStickyNotes()
          : stickyCmd.mode === 'open'
            ? (toggleStickyNotesWidget(true), 'Đã mở bảng Ghi chú & Lịch hẹn trên màn hình.')
            : await pinStickyNote(
                stickyCmd.text,
                stickyCmd.saveDesktop,
                stickyCmd.scheduleTime,
                stickyCmd.repeatDaily
              );
      deps.speak(msg);
      deps.pushChatHistory('assistant', msg);
      return true;
    }

    const sysCmd = parseDeepSystemCommand(userText);
    if (sysCmd) {
      deps.recordLearnedCommand('Điều khiển Hệ thống');
      const msg = await deps.runDeepSystemControl(sysCmd.action, sysCmd.param, true);
      deps.pushChatHistory('assistant', msg);
      return true;
    }

    const wsCmd = parseWorkspaceCommand(userText);
    if (wsCmd) {
      deps.recordLearnedCommand('Trợ lý DB & Workspace');
      const msg = await deps.runSmartDbSupportBriefing(wsCmd.autoRestore);
      deps.pushChatHistory('assistant', msg);
      return true;
    }

    const devMacroRes = await tryRunDevMacroWeatherEdgeCommand(userText);
    if (devMacroRes !== null) {
      deps.recordLearnedCommand(devMacroRes.label);
      deps.pushChatHistory('assistant', devMacroRes.msg);
      return true;
    }

    const clipCmd = parseClipboardCommand(userText);
    if (clipCmd) {
      deps.recordLearnedCommand('Clipboard Tool');
      const msg = await deps.runClipboardTool(clipCmd.action, clipCmd.text, true);
      deps.pushChatHistory('assistant', msg);
      return true;
    }

    const webSearchCmd = parseWebSearchCommand(userText);
    if (webSearchCmd) {
      deps.recordLearnedCommand(`Tìm ${webSearchCmd.engine}`);
      const msg = await deps.runSmartWebSearch(webSearchCmd.engine, webSearchCmd.query, true);
      deps.pushChatHistory('assistant', msg);
      return true;
    }

    if (await tryHandlePcCommand(userText)) {
      deps.recordLearnedCommand(userText.slice(0, 26));
      deps.pushChatHistory('assistant', `Đã thực hiện lệnh: ${userText}`);
      return true;
    }

    return false;
  }

  return {
    tryHandlePcCommand,
    tryRunDevMacroWeatherEdgeCommand,
    fallbackHeuristicCommandHandler,
  };
}
