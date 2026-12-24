/**
 * Live Web App Builder, Refiner, Confirm Gate & Safe Skill Bridge Router.
 * Extracted from assistant.ts to keep context modular, fast to compile, and easy to maintain.
 */

import { invoke } from '@tauri-apps/api/core';
import { chooseWebBuild, type InstantTemplate, type StudioMode } from './liveWebModes';
import { hasPendingTurn, runWorkspaceTurn } from '../core/workspaceSession';
import { appState } from '../core/state';
import { fireAnimationTrigger, stopAllThinkingClips } from '../core/animationBinder';
import { spawnParticles } from '../core/particles';
import { playSuccessChimeSound } from '../core/soundFx';
import {
  LiveWebAppRecord,
  OllamaMessage,
  PackRouteResult,
  RouterToolDecl,
} from '../core/types';
import {
  clearSpeechMessage,
  hideSuggestionButtons,
  setBubbleThinkingState,
  setStreamSpeechText,
  showSuggestionButtons,
} from '../frontend/ui';
import {
  applySearchReplaceBlocks,
  buildSmartRefineContext,
  buildTargetedErrorPatchContext,
  formatBlueprintForPrompt,
  injectDuckAppRuntimeShim,
  LIVE_WEB_ARCHITECT_PROMPT,
  LIVE_WEB_BLUEPRINT_PROMPT,
  LIVE_WEB_PATCH_PROMPT,
  LIVE_WEB_PRO_ENHANCE_PROMPT,
  LIVE_WEB_REFINE_PROMPT,
  type LiveWebBlueprint,
  parseLiveWebBlueprint,
  parseSearchReplaceBlocks,
  recordLiveWebBuildTelemetry,
  sanitizeGeneratedWebAppHtml,
  selectDuckUiLayoutTemplate,
  shouldUsePatchMode,
  smokeTestWebAppInHiddenIframe,
  stripDuckRuntimeShim,
  validateGeneratedWebAppHtml,
} from './liveWebQualityGate';
export { buildTargetedErrorPatchContext };
import { broadcastMobileStreamDone } from './mobileStreamBridge';

export interface LiveWebBuilderDeps {
  isBusy: () => boolean;
  setBusy: (v: boolean) => void;
  nextTurnId: () => number;
  isTurnCurrent: (id: number) => boolean;
  clearTurnAbortReject: () => void;
  startCloudStreamSession: (fromWeb?: boolean) => string;
  getActiveCloudStreamId: () => string;
  setSkipNextCloudUserPush: (v: boolean) => void;
  clearWebStreamTimer: () => void;
  beginStreamAttempt: () => void;
  endStreamAttempt: () => void;
  shouldRouteToGemini: (text: string, isHeavy?: boolean) => boolean;
  getGeminiModel: () => string;
  getOllamaModel: () => string;
  getLastRouterEndpointLabel: () => string;
  setActiveStreamEngine: (engine: string) => void;
  emitTurnStatus: (phase: string, detail: string) => void;
  speak: (msg: string) => void;
  pushChatHistory: (role: 'user' | 'assistant', content: string) => void;
  raceWithTimeoutAndAbort: <T>(
    promise: Promise<T>,
    timeoutMs: number,
    label: string,
    turnId: number
  ) => Promise<T>;
  askHybridAgentLlm: (
    geminiSysPrompt: string,
    localSysPrompt: string,
    messages: OllamaMessage[],
    useGemini: boolean,
    tools: RouterToolDecl[],
    imagePaths: string[],
    thinkingBudget?: number,
    maxTokens?: number,
    jsonMode?: boolean
  ) => Promise<{
    reply: string;
    engine: 'Gemini' | 'Local';
  }>;
}

const WEB_BRIDGE_BLOCKED_MODULES = [
  'report_exporter',
  'local_crawl_cache',
  'browser_reader',
  'network_inspector',
  'stealth_fetcher',
  'universal_ingestor',
  'thread_pool',
];

const WEB_BRIDGE_VETTED_EXTRAS = new Set([
  'skill_calculator',
  'skill_datetime_client',
  'skill_xskt_scraper',
  'skill_zingmp3_crawler',
  'skill_system_monitor',
  'skill_network_wifi_manager',
  'skill_bluetooth_usb_devices',
  'skill_daily_pc_briefing',
  'skill_http_api_tester',
  'skill_provider_model_checker',
  'skill_win_network_diagnostics_pro',
  'skill_win_event_log_auditor',
  'skill_web_vitals_ssl_sla_auditor',
  'skill_web_link_seo_auditor',
  'skill_web_sitemap_rss_crawler',
  'skill_web_markdown_article_clipper',
  'skill_qr_barcode_utility',
]);

/**
 * Domain-Strict Skill Gates (tested against ASCII-normalized query):
 * Prevents unrelated skills (e.g., system_monitor bleeding into a Weather app)
 * from ever being injected unless the user's request actually mentions that domain.
 */
const DOMAIN_SKILL_GATES: Array<{ moduleMatch: RegExp; queryMatch: RegExp }> = [
  {
    moduleMatch: /open_meteo|weather/i,
    queryMatch: /\b(?:thoi\s*tiet|weather|du\s*bao|forecast|nhiet\s*do|do\s*am|mua|nang|gio|khong\s*khi|aqi|uv)\b/i,
  },
  {
    moduleMatch: /system_monitor/i,
    queryMatch: /\b(?:cpu|ram|o\s*dia|disk|phan\s*cung|hardware|he\s*thong|system\s*monitor|hieu\s*nang|tien\s*trinh|process|bo\s*nho|task\s*manager|tai\s*nguyen\s*may)\b/i,
  },
  {
    moduleMatch: /daily_pc_briefing/i,
    queryMatch: /\b(?:briefing|tong\s*quan\s*pc|ban\s*tin\s*may|pc\s*summary|bao\s*cao\s*may)\b/i,
  },
  {
    moduleMatch: /network_wifi_manager|win_network_diagnostics/i,
    queryMatch: /\b(?:wifi|wi-fi|mang|network|ip|ping|dns|ipconfig|bang\s*thong|internet\s*speed|toc\s*do\s*mang)\b/i,
  },
  {
    moduleMatch: /bluetooth_usb_devices/i,
    queryMatch: /\b(?:bluetooth|usb|thiet\s*bi\s*ngoai\s*vi|peripheral)\b/i,
  },
  {
    moduleMatch: /binance|coingecko|crypto/i,
    queryMatch: /\b(?:crypto|bitcoin|btc|eth|ethereum|coin|usdt|tien\s*ao|tien\s*dien\s*tu|binance|coingecko|token|altcoin)\b/i,
  },
  {
    moduleMatch: /frankfurter|exchange_rate|currency|forex|gold|vang|stock|chung_khoan/i,
    queryMatch: /\b(?:ty\s*gia|ngoai\s*te|exchange|currency|forex|usd|vnd|eur|jpy|gia\s*vang|chung\s*khoan|co\s*phieu|stock|frankfurter)\b/i,
  },
  {
    moduleMatch: /github_api/i,
    queryMatch: /\b(?:github|repo|repository|open\s*source|git\s*trending|ma\s*nguon\s*mo)\b/i,
  },
  {
    moduleMatch: /huggingface_api/i,
    queryMatch: /\b(?:huggingface|hugging\s*face|hf\s*model|ai\s*model|llm\s*hub|mo\s*hinh\s*ai)\b/i,
  },
  {
    moduleMatch: /pypi_api/i,
    queryMatch: /\b(?:pypi|pip|python\s*package|thu\s*vien\s*python)\b/i,
  },
  {
    moduleMatch: /ip_geolocation/i,
    queryMatch: /\b(?:ip\s*lookup|tra\s*cuu\s*ip|dinh\s*vi\s*ip|geolocation|public\s*ip|dia\s*chi\s*ip)\b/i,
  },
  {
    moduleMatch: /openstreetmap/i,
    queryMatch: /\b(?:openstreetmap|osm|ban\s*do|map|toa\s*do|geocode|tim\s*dia\s*diem)\b/i,
  },
  {
    moduleMatch: /hacker_news|hackernews/i,
    queryMatch: /\b(?:hacker\s*news|hackernews|hn|tin\s*cong\s*nghe|tech\s*news)\b/i,
  },
  {
    moduleMatch: /rss_feed|reddit|web_search|duckduckgo|news/i,
    queryMatch: /\b(?:tin\s*tuc|bao\s*chi|news|rss|vnexpress|doc\s*bao|feed|reddit|tim\s*kiem\s*web)\b/i,
  },
  {
    moduleMatch: /arxiv/i,
    queryMatch: /\b(?:arxiv|paper|bai\s*bao\s*khoa\s*hoc|preprint|nghien\s*cuu)\b/i,
  },
  {
    moduleMatch: /wikipedia/i,
    queryMatch: /\b(?:wikipedia|wiki|bach\s*khoa|tra\s*cuu\s*kien\s*thuc)\b/i,
  },
  {
    moduleMatch: /web_markdown_article_clipper/i,
    queryMatch: /\b(?:clip\s*bai\s*viet|markdown\s*clipper|html\s*to\s*markdown|trich\s*xuat\s*bai\s*bao)\b/i,
  },
  {
    moduleMatch: /xskt/i,
    queryMatch: /\b(?:xo\s*so|xskt|ket\s*qua\s*xo\s*so|vietlott|loto)\b/i,
  },
  {
    moduleMatch: /zingmp3/i,
    queryMatch: /\b(?:zing\s*mp3|zingmp3|nhac|bai\s*hat|music|playlist|mp3|ca\s*si)\b/i,
  },
  {
    moduleMatch: /http_api_tester/i,
    queryMatch: /\b(?:api\s*tester|postman|test\s*api|kiem\s*thu\s*api|http\s*client|rest\s*client|endpoint\s*test)\b/i,
  },
  {
    moduleMatch: /provider_model_checker/i,
    queryMatch: /\b(?:llm\s*provider|model\s*checker|openai\s*model|gemini\s*model|ollama\s*model|kiem\s*tra\s*model)\b/i,
  },
  {
    moduleMatch: /win_event_log/i,
    queryMatch: /\b(?:event\s*log|nhat\s*ky\s*windows|windows\s*log|bsod|crash\s*log)\b/i,
  },
  {
    moduleMatch: /web_vitals|web_link_seo|web_sitemap/i,
    queryMatch: /\b(?:seo|ssl|web\s*vitals|sitemap|broken\s*link|audit\s*web|kiem\s*tra\s*website|sla)\b/i,
  },
  {
    moduleMatch: /qr_barcode/i,
    queryMatch: /\b(?:qr\s*code|ma\s*qr|barcode|ma\s*vach)\b/i,
  },
  {
    moduleMatch: /datetime_client/i,
    queryMatch: /\b(?:mui\s*gio|world\s*clock|timezone|gio\s*the\s*gioi|lich\s*am)\b/i,
  },
  {
    moduleMatch: /calculator/i,
    queryMatch: /\b(?:may\s*tinh\s*khoa\s*hoc|scientific\s*calc|bieu\s*thuc\s*toan)\b/i,
  },
  {
    moduleMatch: /vn_finance/i,
    queryMatch: /\b(?:gia\s*vang|sjc|vietcombank|vcb|chung\s*khoan|co\s*phieu|vnindex|vn30|fpt|tai\s*chinh|ngoai\s*te|ty\s*gia)\b/i,
  },
  {
    moduleMatch: /vn_calendar/i,
    queryMatch: /\b(?:lich\s*am|am\s*lich|ngay\s*am|can\s*chi|ngay\s*le|tet\s*nguyen\s*dan|lich\s*van\s*nien|trung\s*thu|gio\s*to|lunar\s*calendar)\b/i,
  },
  {
    moduleMatch: /media_metadata/i,
    queryMatch: /\b(?:phim|movie|cinema|tv\s*show|lich\s*chieu|podcast|sach|book|thu\s*vien|truyen|trinh\s*chieu)\b/i,
  },
  {
    moduleMatch: /dictionary_language/i,
    queryMatch: /\b(?:tu\s*dien|dictionary|tra\s*tu|phien\s*am|ipa|dong\s*nghia|synonym|dich\s*tieng|ngoai\s*ngu|tu\s*vung|flashcard|tieng\s*anh)\b/i,
  },
  {
    moduleMatch: /sports_schedule/i,
    queryMatch: /\b(?:bong\s*da|football|soccer|ngoai\s*hang\s*anh|premier\s*league|champions\s*league|la\s*liga|serie\s*a|bundesliga|v-?league|lich\s*thi\s*dau|bang\s*xep\s*hang|ty\s*so|the\s*thao)\b/i,
  },
  {
    moduleMatch: /recipe_nutrition/i,
    queryMatch: /\b(?:nau\s*an|cong\s*thuc|mon\s*an|recipe|dinh\s*duong|calo|calories|calorie|nutrition|thuc\s*don|meal\s*plan|bua\s*an|am\s*thuc)\b/i,
  },
];

const LIVE_PROBE_CACHE = new Map<
  string,
  { ts: number; parsedSample: unknown; jsonBlock: string }
>();
const LIVE_PROBE_TTL_MS = 10 * 60 * 1000;

export function normalizeLiveWebSkillQuery(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/\b(?:wether|wheather|weater|waether|wethr)\b/gi, 'weather')
    .replace(/\b(?:forcast|forecst)\b/gi, 'forecast')
    .replace(/\b(?:temperatue|temparature|tempurature)\b/gi, 'temperature')
    .replace(/\b(?:cryto|cripto|crytpo)\b/gi, 'crypto')
    .replace(/\b(?:bicoin|bitcon)\b/gi, 'bitcoin')
    .replace(/\b(?:sytsem|sytem|systm)\b/gi, 'system')
    .replace(/\b(?:moniter|montior)\b/gi, 'monitor')
    .replace(/\b(?:curreny|curency)\b/gi, 'currency')
    .replace(/\b(?:dashbord|dasboard)\b/gi, 'dashboard');
}

function toAsciiDomainText(raw: string): string {
  return normalizeLiveWebSkillQuery(raw)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

export function matchesExplicitDomainGate(
  item: { module_name?: string; tool_name?: string },
  normQuery: string
): 'matched' | 'blocked' | 'ungated' {
  const idStr = `${item.module_name || ''} ${item.tool_name || ''}`;
  const asciiQuery = toAsciiDomainText(normQuery);
  let matchedAnyGateDef = false;
  for (const gate of DOMAIN_SKILL_GATES) {
    if (gate.moduleMatch.test(idStr)) {
      matchedAnyGateDef = true;
      if (gate.queryMatch.test(asciiQuery)) {
        return 'matched';
      }
    }
  }
  return matchedAnyGateDef ? 'blocked' : 'ungated';
}

export function isLiveWebAppRequest(userText: string): boolean {
  const t = userText.toLowerCase();
  const hasCreatePhrase =
    /(?:tạo|tao|làm|lam|viết|viet|xây|xay|thiết kế|thiet ke|code|build|create|make|generate|thêm|them)\s+(?:cho\s+(?:t|tớ|to|tôi|toi|mình|minh|m)\s+)?(?:thêm\s+)?(?:1|một|mot|cái|cai|trang|app|ứng dụng|ung dung|web|website|landing page|dashboard|bảng điều khiển|mini\s*game|game|máy tính|may tinh|đồng hồ|dong ho|pomodoro|todo|to-do|kanban|flashcard|biểu đồ|bieu do|cv|portfolio)\b/i.test(
      t
    );
  const hasWebKeyword =
    /(?:web|app|ứng dụng|ung dung|trang|game|dashboard|landing|html|giao diện|giao dien|pomodoro|kanban|todo|to-do|máy tính|may tinh|portfolio)/i.test(
      t
    );
  return hasCreatePhrase && hasWebKeyword;
}

export function extractHtmlBlockFromReply(raw: string): string {
  const txt = (raw || '').trim();
  if (!txt) return '';
  const fenced =
    txt.match(/```(?:html|htm)?\s*\r?\n?([\s\S]*?)```/i) ||
    txt.match(/```(?:html|htm)?\s*\r?\n?([\s\S]+)$/i);
  let candidate = (fenced?.[1] || txt).trim();
  // Strip any leading prose / TITLE / SUMMARY / ACCENT / stray ```html before <!DOCTYPE or <html
  const doctypeIdx = candidate.search(/<!doctype\s+html/i);
  const htmlStartIdx = doctypeIdx >= 0 ? doctypeIdx : candidate.search(/<html[\s>]/i);
  if (htmlStartIdx >= 0) {
    candidate = candidate.slice(htmlStartIdx);
  }
  const htmlEndMatch = candidate.match(/[\s\S]*<\/html>/i);
  if (htmlEndMatch) {
    candidate = htmlEndMatch[0].trim();
  } else {
    candidate = candidate.replace(/```+\s*$/, '').trim();
  }
  const low = candidate.toLowerCase();
  if (low.includes('<!doctype') || (low.includes('<html') && low.includes('</html>'))) {
    return sanitizeGeneratedWebAppHtml(candidate);
  }
  if (low.includes('<style') && low.includes('<body') && low.includes('<script')) {
    return sanitizeGeneratedWebAppHtml(candidate);
  }
  return '';
}

export function parseLiveWebHeaderFields(
  rawText: string,
  fallbackPrompt: string
): { title: string; summary: string; accentColor: string } {
  const beforeCode = (rawText || '').split('```')[0] || '';
  const titleMatch = beforeCode.match(/^TITLE:\s*(.+)$/im);
  const summaryMatch = beforeCode.match(/^SUMMARY:\s*(.+)$/im);
  const accentMatch = beforeCode.match(/^ACCENT:\s*(#[0-9a-fA-F]{3,6})\b/im);
  const cleanTitle = (
    titleMatch?.[1] ||
    fallbackPrompt
      .replace(/^(?:hãy|giúp\s+tớ|tạo|làm|viết|build|create)\s+(?:cho\s+\S+\s+)?(?:1|một|cái)?\s*/i, '')
      .trim()
      .slice(0, 48) ||
    'Duck Live Web App'
  ).trim();
  const cleanSummary = (
    summaryMatch?.[1] || `Ứng dụng Web chạy thật từ yêu cầu: ${fallbackPrompt.slice(0, 120)}`
  ).trim();
  const accentColor = (accentMatch?.[1] || '#38bdf8').trim();
  return { title: cleanTitle, summary: cleanSummary, accentColor };
}

const MCP_WEB_BRIDGE_DENY_PATTERNS = [
  'delete_',
  'remove_',
  'kill_',
  'shutdown',
  'reboot',
  'format_',
  'send_email',
  'trash_',
  'exec_shell',
  'run_command',
  'write_file',
  'modify_',
  'drop_',
];

export function parseMcpServerAndTool(
  item: PackRouteResult['routed'][number]
): { server: string; tool: string } | null {
  const pack = (item.pack || '').trim();
  const toolName = (item.tool_name || '').trim();
  if (!pack.startsWith('mcp_') && !toolName.startsWith('mcp_')) {
    return null;
  }
  const server = (item.module_name || pack.replace(/^mcp_/, '')).trim();
  const rawTool = toolName.includes('__')
    ? toolName.split('__').slice(1).join('__').trim()
    : toolName.replace(/^mcp_/, '').trim();
  if (!server || !rawTool) return null;
  return { server, tool: rawTool };
}

export function isSafeLiveWebBridgeMcp(item: PackRouteResult['routed'][number]): boolean {
  const parsed = parseMcpServerAndTool(item);
  if (!parsed) return false;
  const risk = (item.risk_level || 'safe').toLowerCase();
  if (risk !== 'safe' && risk !== 'low') return false;
  const mlow = parsed.tool.toLowerCase();
  return !MCP_WEB_BRIDGE_DENY_PATTERNS.some((deny) => mlow.includes(deny));
}

export function isSafeLiveWebBridgeSkill(item: PackRouteResult['routed'][number]): boolean {
  if (parseMcpServerAndTool(item)) return false;
  const risk = (item.risk_level || 'safe').toLowerCase();
  if (risk !== 'safe' && risk !== 'low') return false;
  const modLow = (item.module_name || '').toLowerCase();
  if (item.pack === 'search_skills' || item.pack === 'search_skills_2') {
    return !WEB_BRIDGE_BLOCKED_MODULES.some((b) => modLow.includes(b));
  }
  return WEB_BRIDGE_VETTED_EXTRAS.has(modLow);
}

function compactJsonSample(val: unknown, depth = 0): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === 'string') {
    return val.length > 140 ? `${val.slice(0, 140)}...` : val;
  }
  if (typeof val !== 'object') return val;
  if (depth >= 4) return Array.isArray(val) ? '[...]' : '{...}';
  if (Array.isArray(val)) {
    const sample = val.slice(0, 2).map((item) => compactJsonSample(item, depth + 1));
    if (val.length > 2) {
      sample.push(`... (${val.length} items total)`);
    }
    return sample;
  }
  const obj = val as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj).slice(0, 24)) {
    out[k] = compactJsonSample(v, depth + 1);
  }
  return out;
}

function buildSmartSampleArgs(
  skill: PackRouteResult['routed'][number]
): Record<string, unknown> {
  const sampleArgsObj: Record<string, unknown> = {};
  const toolLow = skill.tool_name.toLowerCase();
  if (toolLow.startsWith('network_wifi_manager')) {
    return { action: 'get_network_info' };
  }
  if (toolLow.startsWith('bluetooth_usb_devices')) {
    return { action: 'list_usb_devices' };
  }
  if (toolLow.startsWith('daily_pc_briefing')) {
    return { limit: '5' };
  }
  if (toolLow.startsWith('win_network_diagnostics_pro')) {
    return { action: 'run_network_diag', tool: 'ipconfig' };
  }
  if (toolLow.startsWith('provider_model_checker')) {
    return { provider: 'all' };
  }
  if (toolLow.startsWith('hacker_news_api_client')) {
    return { limit: 10, story_type: 'top' };
  }
  if (toolLow.startsWith('github_api_client')) {
    if (toolLow.includes('get_repository_info')) return { repo: 'tauri-apps/tauri' };
    return { q: 'stars:>5000', per_page: 8 };
  }
  if (toolLow.startsWith('huggingface_api_client')) {
    return { sort: 'downloads', direction: '-1', limit: 8 };
  }
  if (toolLow.startsWith('pypi_api_client')) {
    return { package_name: 'fastapi' };
  }
  if (toolLow.startsWith('ip_geolocation_client')) {
    return { ip_address: '8.8.8.8' };
  }
  if (toolLow.startsWith('openstreetmap_api_client')) {
    return { query: 'Hanoi', limit: 5 };
  }
  if (toolLow.startsWith('wikipedia_api_client')) {
    if (toolLow.includes('search_articles')) return { query: 'Vietnam', limit: 6 };
    return { topic: 'Vietnam' };
  }
  if (toolLow.startsWith('arxiv_api_client')) {
    return { query: 'large language models', max_results: 5 };
  }
  if (toolLow.startsWith('rss_feed_reader')) {
    return { limit: 8 };
  }
  if (toolLow.startsWith('http_api_tester')) {
    return { action: 'request', url: 'https://api.github.com/zen', method: 'GET' };
  }
  if (toolLow.startsWith('qr_barcode_utility')) {
    return { action: 'build_wifi_qr_payload', ssid: 'MyWiFi', password: 'demo', security: 'WPA' };
  }
  if (toolLow.startsWith('xskt_scraper')) {
    return { action: 'fetch_results', date: new Date().toISOString().slice(0, 10), game: 'XSMB' };
  }
  if (toolLow.startsWith('vn_finance_client')) {
    if (toolLow.includes('get_vn_stock_quote')) return { symbols: 'VCB,FPT,VNM,HPG' };
    if (toolLow.includes('get_vcb_exchange_rates')) return { currencies: ['USD', 'EUR', 'JPY', 'GBP'] };
    if (toolLow.includes('get_gold_prices')) return { city: '' };
    return { symbols: 'VCB,FPT,VNM,HPG' };
  }
  if (toolLow.startsWith('vn_calendar_utility')) {
    const now = new Date();
    if (toolLow.includes('get_calendar_month')) return { year: now.getFullYear(), month: now.getMonth() + 1 };
    if (toolLow.includes('get_vn_holidays')) return { year: now.getFullYear() };
    if (toolLow.includes('lunar_to_solar')) return { lunar_day: 1, lunar_month: 1, lunar_year: now.getFullYear() };
    return { date: now.toISOString().slice(0, 10) };
  }
  if (toolLow.startsWith('media_metadata_client')) {
    if (toolLow.includes('search_tv_shows')) return { query: 'planet', limit: 6 };
    if (toolLow.includes('get_tv_schedule')) return { country: 'US', limit: 10 };
    if (toolLow.includes('search_podcasts')) return { query: 'technology', limit: 6 };
    return { query: 'artificial intelligence', limit: 6 };
  }
  if (toolLow.startsWith('dictionary_language_client')) {
    if (toolLow.includes('find_related_words')) return { word: 'innovation', relation: 'synonyms', limit: 10 };
    if (toolLow.includes('translate_text')) return { text: 'Hello world', source_lang: 'en', target_lang: 'vi' };
    return { word: 'serendipity' };
  }
  if (toolLow.startsWith('sports_schedule_client')) {
    if (toolLow.includes('search_team')) return { team_name: 'Arsenal' };
    return { league: 'eng.1' };
  }
  if (toolLow.startsWith('recipe_nutrition_client')) {
    if (toolLow.includes('get_recipes_by_category')) return { category: 'Seafood', limit: 8 };
    if (toolLow.includes('lookup_food_nutrition')) return { query: 'banana', limit: 6 };
    return { query: 'chicken', limit: 6 };
  }
  for (const p of (skill.params || []).slice(0, 4)) {
    const nameLow = p.name.toLowerCase();
    if (!p.required && Object.keys(sampleArgsObj).length >= 2) continue;
    if (p.enum_values && p.enum_values.length > 0) {
      if (p.enum_values.includes('full_report')) {
        sampleArgsObj[p.name] = 'full_report';
      } else {
        sampleArgsObj[p.name] = p.enum_values[0];
      }
    } else if (p.param_type === 'integer' || p.param_type === 'number') {
      if (nameLow.includes('day')) sampleArgsObj[p.name] = 7;
      else if (nameLow.includes('limit') || nameLow.includes('count') || nameLow.includes('max')) sampleArgsObj[p.name] = 5;
      else if (nameLow.includes('port')) {
        if (toolLow.includes('system_monitor')) continue;
        sampleArgsObj[p.name] = 443;
      } else if (nameLow.includes('timeout')) sampleArgsObj[p.name] = 5;
      else sampleArgsObj[p.name] = 1;
    } else if (p.param_type === 'boolean') {
      sampleArgsObj[p.name] = true;
    } else if (nameLow === 'url' || nameLow.endsWith('_url') || nameLow.includes('website')) {
      sampleArgsObj[p.name] = 'https://example.com';
    } else if (nameLow.includes('domain') || nameLow.includes('host') || nameLow === 'target') {
      sampleArgsObj[p.name] = 'example.com';
    } else if (nameLow === 'ip' || nameLow.includes('ip_addr')) {
      sampleArgsObj[p.name] = '8.8.8.8';
    } else if (nameLow.includes('city') || nameLow.includes('location') || nameLow.includes('place')) {
      sampleArgsObj[p.name] = 'Hanoi';
    } else if (nameLow.includes('symbol') || nameLow.includes('pair')) {
      sampleArgsObj[p.name] = 'BTCUSDT';
    } else if (nameLow.includes('ticker') || nameLow.includes('stock')) {
      sampleArgsObj[p.name] = 'AAPL';
    } else if (nameLow.includes('coin') || nameLow.includes('crypto')) {
      sampleArgsObj[p.name] = 'bitcoin';
    } else if (nameLow === 'base' || nameLow === 'from' || nameLow.includes('currency')) {
      sampleArgsObj[p.name] = 'USD';
    } else if (nameLow === 'target_currency' || nameLow === 'to' || nameLow === 'symbols') {
      sampleArgsObj[p.name] = 'VND';
    } else if (nameLow.includes('query') || nameLow.includes('keyword') || nameLow === 'q' || nameLow.includes('search')) {
      sampleArgsObj[p.name] = 'AI technology';
    } else if (nameLow.includes('expr') || nameLow.includes('formula')) {
      sampleArgsObj[p.name] = '2 + 2';
    } else if (nameLow === 'method') {
      sampleArgsObj[p.name] = 'GET';
    } else if (p.required) {
      sampleArgsObj[p.name] = 'sample';
    }
  }
  return sampleArgsObj;
}

function canSafeProbeMcp(skill: PackRouteResult['routed'][number]): boolean {
  const tLow = (skill.tool_name || '').toLowerCase();
  const dLow = (skill.description || '').toLowerCase();
  if (/(?:delete|remove|drop|write|save|create|update|send|post|kill|terminate|install|exec_cmd|run_command|shell|bash|chmod)/i.test(tLow)) {
    return false;
  }
  for (const p of skill.params || []) {
    if (!p.required) continue;
    const pn = p.name.toLowerCase();
    if (/(?:file|path|dir|folder|image|img|video|audio|workbook|doc_id|spreadsheet|email_id|message_id|database|weights|model_path|binary|repo_path|attachment)/i.test(pn)) {
      return false;
    }
  }
  if (dLow.includes('destructive') || dLow.includes('overwrite')) return false;
  return true;
}

function rankSkillRichness(s: PackRouteResult['routed'][number]): number {
  let score = 0;
  if (
    /get_top_stories_detail|search_repositories_compact|get_market_overview|get_rates_table|get_forecast|get_package_summary|search_places|get_latest_articles|full_report|get_calendar_month|get_football_scoreboard|get_league_standings|lookup_word|search_recipes|search_books|search_tv_shows|search_podcasts|get_vcb_exchange_rates|get_gold_prices/i.test(
      s.tool_name
    )
  ) {
    score += 5;
  } else if (/forecast|full_report|execute|ticker|rates|search|list|top/i.test(s.tool_name)) {
    score += 3;
  }
  if (s.tool_name.endsWith('__execute')) score += 2;
  if (s.pack === 'automationPc_skills' || s.pack === 'automationPc_skills_2') score += 2;
  if (
    /listening_ports|established_connections|connections_summary|get_current_weather|get_crypto_price|get_coordinates|__get_top_stories$|__get_story$/i.test(
      s.tool_name
    )
  ) {
    score -= 3;
  }
  return score;
}

// Reuse the Studio preview for the next build, including an unfinished route request.
let previewRoute: { query: string; expires: number; result: Promise<PackRouteResult | null> } | undefined;
window.addEventListener('duck-catalog-changed', () => {
  previewRoute = undefined;
  LIVE_PROBE_CACHE.clear();
});

async function routeWebQuery(query: string) {
  if (previewRoute?.query === query && performance.now() < previewRoute.expires) {
    return previewRoute.result;
  }
  let timer = 0;
  const result = Promise.race([
    invoke<PackRouteResult>('pack_route_skills', { query, topK: 28 }).catch(() => null),
    new Promise<null>(resolve => { timer = window.setTimeout(() => resolve(null), 2500); }),
  ]).finally(() => window.clearTimeout(timer));
  previewRoute = { query, result, expires: performance.now() + 15000 };
  const route = await result;
  if (!route && previewRoute?.result === result) previewRoute = undefined;
  return route;
}

async function selectRelevantSafeLiveSkills(
  rawQuery: string
): Promise<Array<PackRouteResult['routed'][number]>> {
  const q = normalizeLiveWebSkillQuery(rawQuery);
  if (!q) return [];
  const routed = await routeWebQuery(q);
  if (!routed || !Array.isArray(routed.routed) || routed.routed.length === 0) {
    return [];
  }

  // PRIORITY 1: Safe MCP tools (up to 5 relevant tools, max 3 per server)
  const rawMcpCandidates = routed.routed
    .filter((item) => isSafeLiveWebBridgeMcp(item) && Number(item.score || 0) >= 1.5)
    .sort((a, b) => Number(b.score || 0) - Number(a.score || 0));

  const selectedMcp: Array<PackRouteResult['routed'][number]> = [];
  const seenMcpKey = new Set<string>();
  const perServerCount = new Map<string, number>();
  for (const item of rawMcpCandidates) {
    const parsed = parseMcpServerAndTool(item);
    if (!parsed) continue;
    const key = `${parsed.server.toLowerCase()}::${parsed.tool.toLowerCase()}`;
    if (seenMcpKey.has(key)) continue;
    const srvCount = perServerCount.get(parsed.server.toLowerCase()) || 0;
    if (srvCount >= 3) continue;
    seenMcpKey.add(key);
    perServerCount.set(parsed.server.toLowerCase(), srvCount + 1);
    selectedMcp.push(item);
    if (selectedMcp.length >= 4) break;
  }

  // PRIORITY 2: Safe local Python skills (fallback / complementary data sources)
  const safeCandidates = routed.routed.filter(isSafeLiveWebBridgeSkill);
  const gatedCandidates: Array<{
    item: PackRouteResult['routed'][number];
    explicitMatch: boolean;
    score: number;
  }> = [];

  for (const item of safeCandidates) {
    const gateStatus = matchesExplicitDomainGate(item, q);
    if (gateStatus === 'blocked') continue;
    const sc = Number(item.score || 0);
    if (gateStatus === 'ungated' && sc < 4.2) continue;
    if (gateStatus === 'matched' && sc < 1.2) continue;
    gatedCandidates.push({
      item,
      explicitMatch: gateStatus === 'matched',
      score: sc,
    });
  }

  const byMod = new Map<
    string,
    { item: PackRouteResult['routed'][number]; explicitMatch: boolean; score: number }
  >();
  for (const cand of gatedCandidates) {
    const modKey = (
      cand.item.module_name ||
      cand.item.tool_name.split('__')[0] ||
      cand.item.tool_name
    ).toLowerCase();
    const prev = byMod.get(modKey);
    if (
      !prev ||
      rankSkillRichness(cand.item) > rankSkillRichness(prev.item) ||
      (rankSkillRichness(cand.item) === rankSkillRichness(prev.item) && cand.score > prev.score)
    ) {
      byMod.set(modKey, cand);
    }
  }

  const ranked = Array.from(byMod.values()).sort((a, b) => {
    if (a.explicitMatch !== b.explicitMatch) return a.explicitMatch ? -1 : 1;
    return b.score - a.score;
  });

  const hasExplicit = ranked.some((r) => r.explicitMatch);
  const topScore = ranked[0]?.score || 0;
  // Always keep up to 3 proven local skills alongside MCP tools so apps combine BOTH
  const maxLocalSkills = 3;
  const selectedLocal = ranked
    .filter((r) => {
      if (hasExplicit) {
        return r.explicitMatch;
      }
      return r.score >= Math.max(4.2, topScore * 0.65);
    })
    .slice(0, maxLocalSkills)
    .map((r) => r.item);

  return [...selectedMcp, ...selectedLocal];
}

export async function previewRoutedLiveWebSkills(
  query: string
): Promise<Array<{ toolName: string; description: string; score: number }>> {
  const selected = await selectRelevantSafeLiveSkills(query);
  return selected.map((s) => ({
    toolName: s.tool_name,
    description: s.description || '',
    score: Number(s.score || 0),
  }));
}

async function buildSafeLiveSkillsPromptBlock(
  query: string,
  skillMode: 'auto' | 'none' = 'auto'
): Promise<{
  block: string;
  skillNames: string[];
  probedSkillNames: string[];
  probeDataMap: Record<string, unknown>;
  failedProbeSkills: Array<{ toolName: string; error: string }>;
}> {
  if (skillMode === 'none') {
    return {
      block: '',
      skillNames: [],
      probedSkillNames: [],
      probeDataMap: {},
      failedProbeSkills: [],
    };
  }
  const selectedAll = await selectRelevantSafeLiveSkills(query);
  if (selectedAll.length === 0) {
    return {
      block: '',
      skillNames: [],
      probedSkillNames: [],
      probeDataMap: {},
      failedProbeSkills: [],
    };
  }

  const selectedMcp = selectedAll.filter(isSafeLiveWebBridgeMcp);
  const selectedSkills = selectedAll.filter((s) => !isSafeLiveWebBridgeMcp(s));

  const formatParams = (s: PackRouteResult['routed'][number]) =>
    (s.params || [])
      .slice(0, 6)
      .map((p) => {
        const req = p.required ? '*' : '';
        return p.enum_values && p.enum_values.length > 0
          ? `${p.name}${req}:[${p.enum_values.slice(0, 6).join('|')}]`
          : `${p.name}${req}:${p.param_type}`;
      })
      .join(', ');

  const compactText = (txt: string, maxLen = 130) => {
    const clean = (txt || '').replace(/\s+/g, ' ').trim();
    return clean.length > maxLen ? `${clean.slice(0, maxLen)}...` : clean;
  };

  const mcpLines = selectedMcp.map((s) => {
    const parsed = parseMcpServerAndTool(s);
    const srv = parsed ? parsed.server : s.module_name;
    const tname = parsed ? parsed.tool : s.tool_name;
    return `- server="${srv}", tool="${tname}": ${compactText(s.description, 130)} | args: {${formatParams(s)}}`;
  });

  const mcpExampleCalls = selectedMcp
    .slice(0, 3)
    .map((s) => {
      const parsed = parseMcpServerAndTool(s);
      if (!parsed) return '';
      const sampleArgs = buildSmartSampleArgs(s);
      return `const res_${parsed.tool.replace(/[^a-zA-Z0-9]/g, '').slice(0, 18)} = await window.DuckTools.callMcp(${JSON.stringify(parsed.server)}, ${JSON.stringify(parsed.tool)}, ${JSON.stringify(sampleArgs)});`;
    })
    .filter(Boolean)
    .join(' ');

  const lines = selectedSkills.map((s) => {
    return `- "${s.tool_name}": ${compactText(s.description, 145)} | args: {${formatParams(s)}}`;
  });

  // Live-probe ALL matched local skills + safe read-only MCP tools (including parameterized URL/domain/query tools)
  const probeableMcp = selectedMcp.filter(canSafeProbeMcp).slice(0, 3);

  const sampleArgsList = [
    ...probeableMcp.map((s) => ({
      skill: s,
      args: buildSmartSampleArgs(s),
      isMcp: true,
    })),
    ...selectedSkills.map((s) => ({
      skill: s,
      args: buildSmartSampleArgs(s),
      isMcp: false,
    })),
  ];

  // Live-probe selected domain-matched skills in parallel with 10-minute schema cache
  const nowMs = Date.now();
  const probeResults = await Promise.all(
    sampleArgsList.map(async ({ skill, args, isMcp }) => {
      const argsJson = JSON.stringify(args);
      const cacheKey = `${skill.tool_name}::${argsJson}`;
      const cached = LIVE_PROBE_CACHE.get(cacheKey);
      if (cached && nowMs - cached.ts < LIVE_PROBE_TTL_MS) {
        return {
          toolName: skill.tool_name,
          isMcp,
          mcpMeta: isMcp ? parseMcpServerAndTool(skill) : null,
          args,
          parsedSample: cached.parsedSample,
          jsonBlock: cached.jsonBlock,
          error: '',
        };
      }
      try {
        const probeRes = await Promise.race<{
          ok: boolean;
          data_json: string;
          error: string;
        } | null>([
          invoke<{ ok: boolean; data_json: string; error: string }>('pack_execute_skill', {
            toolName: skill.tool_name,
            argsJson,
          }).catch(() => null),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 6500)),
        ]);
        if (!probeRes) {
          return {
            toolName: skill.tool_name,
            isMcp,
            mcpMeta: isMcp ? parseMcpServerAndTool(skill) : null,
            args,
            parsedSample: null,
            jsonBlock: '',
            error: 'Live probe timeout (>6.5s)',
          };
        }
        if (probeRes.ok && probeRes.data_json) {
          let parsedSample: unknown = null;
          try {
            parsedSample = JSON.parse(probeRes.data_json);
          } catch {
            parsedSample = probeRes.data_json.slice(0, 500);
          }
          if (
            parsedSample &&
            typeof parsedSample === 'object' &&
            !Array.isArray(parsedSample) &&
            'error' in (parsedSample as Record<string, unknown>) &&
            (parsedSample as Record<string, unknown>).error
          ) {
            const payloadErr = String((parsedSample as Record<string, unknown>).error);
            return {
              toolName: skill.tool_name,
              isMcp,
              mcpMeta: isMcp ? parseMcpServerAndTool(skill) : null,
              args,
              parsedSample: null,
              jsonBlock: '',
              error: payloadErr.slice(0, 180),
            };
          }
          const compacted = JSON.stringify(compactJsonSample(parsedSample), null, 2).slice(0, 1400);
          LIVE_PROBE_CACHE.set(cacheKey, {
            ts: Date.now(),
            parsedSample,
            jsonBlock: compacted,
          });
          return {
            toolName: skill.tool_name,
            isMcp,
            mcpMeta: isMcp ? parseMcpServerAndTool(skill) : null,
            args,
            parsedSample,
            jsonBlock: compacted,
            error: '',
          };
        }
        return {
          toolName: skill.tool_name,
          isMcp,
          mcpMeta: isMcp ? parseMcpServerAndTool(skill) : null,
          args,
          parsedSample: null,
          jsonBlock: '',
          error: (probeRes.error || 'Skill returned ok=false').slice(0, 180),
        };
      } catch (e) {
        return {
          toolName: skill.tool_name,
          isMcp,
          mcpMeta: isMcp ? parseMcpServerAndTool(skill) : null,
          args,
          parsedSample: null,
          jsonBlock: '',
          error: (e instanceof Error ? e.message : String(e || 'Probe exception')).slice(0, 180),
        };
      }
    })
  );

  const probedSkillNames: string[] = [];
  const probeDataMap: Record<string, unknown> = {};
  const probeSections: string[] = [];
  const failedProbeSkills: Array<{ toolName: string; error: string }> = [];
  for (const pr of probeResults) {
    if (pr.jsonBlock) {
      probedSkillNames.push(pr.toolName);
      if (pr.parsedSample !== null) {
        probeDataMap[pr.toolName] = pr.parsedSample;
      }
      const envelopeSample = {
        ok: true,
        tool_name: pr.toolName,
        data: compactJsonSample(pr.parsedSample),
      };
      const envelopeJson = JSON.stringify(envelopeSample, null, 2).slice(0, 1550);
      const callSnippet =
        pr.isMcp && pr.mcpMeta
          ? `const res = await window.DuckTools.callMcp(${JSON.stringify(pr.mcpMeta.server)}, ${JSON.stringify(pr.mcpMeta.tool)}, ${JSON.stringify(pr.args)});`
          : `const res = await window.DuckSkills.run("${pr.toolName}", ${JSON.stringify(pr.args)});`;
      probeSections.push(
        `KẾT QUẢ THỰC TẾ KHI GỌI \`${callSnippet}\` (MỌI dữ liệu thật nằm trong \`res.data\`, đọc ĐÚNG 100% tên trường bên dưới):`,
        '```json',
        envelopeJson,
        '```'
      );
    } else if (pr.error) {
      failedProbeSkills.push({ toolName: pr.toolName, error: pr.error });
    }
  }

  const probeWarnSection: string[] = [];
  if (failedProbeSkills.length > 0) {
    probeWarnSection.push(
      'CẢNH BÁO LIVE PROBE (công cụ bên dưới vừa lỗi khi thử gọi thật lúc build):'
    );
    for (const f of failedProbeSkills) {
      probeWarnSection.push(
        `- [PROBE FAILED] \`${f.toolName}\`: ${f.error}. BẮT BUỘC hiển thị banner lỗi rõ ràng kèm nút "Thử lại" (truyền \`{ fresh: true }\` khi bấm làm mới) VÀ ưu tiên gọi thêm API công khai HTTPS/RSS chính thức qua \`window.DuckSkills.fetchJson(...) / fetchText(...)\` nếu có thể để người dùng vẫn có dữ liệu thật (tuyệt đối 0 mock data).`
      );
    }
  }

  const exampleCalls = sampleArgsList
    .filter((x) => !x.isMcp)
    .map(({ skill, args }) => {
      const varBase = skill.tool_name.split('__')[0].replace(/[^a-zA-Z0-9]/g, '');
      return `const res_${varBase} = await window.DuckSkills.run(${JSON.stringify(skill.tool_name)}, ${JSON.stringify(args)}); const data_${varBase} = res_${varBase}?.ok ? res_${varBase}.data : null;`;
    })
    .join(' ');

  const blockParts: string[] = [
    '',
    'HYBRID LIVE BACKEND TOOLS (KẾT HỢP CẢ MCP TOOLS MỚI + SKILLS CŨ — BẮT BUỘC dùng đúng công cụ phù hợp nhất: 1. Dùng MCP tools qua `window.DuckTools.callMcp(server, tool, args)` cho xử lý chuyên sâu CV/Data/Security/PC/Research -> 2. KẾT HỢP Local Python Skills qua `window.DuckSkills.run(toolName, args)` cho nguồn dữ liệu live sẵn có (thời tiết, giá coin, hệ thống, tin tức) -> 3. Dùng `window.DuckSkills.fetchJson/fetchText` nếu cần public HTTPS API. Hiển thị rõ lỗi `res.error` nếu lỗi, TUYỆT ĐỐI không dùng số giả):',
  ];

  if (mcpLines.length > 0) {
    blockParts.push(
      '[1. SAFE MCP TOOLS — window.DuckTools.callMcp(server, tool, args)]:',
      ...mcpLines,
      `Ví dụ gọi MCP trong JS: ${mcpExampleCalls}`
    );
  }

  if (lines.length > 0) {
    blockParts.push(
      '[2. PROVEN LOCAL PYTHON SKILLS — window.DuckSkills.run(toolName, args)]:',
      ...lines,
      `Ví dụ gọi Skill trong JS: ${exampleCalls}`
    );
  }

  if (probeSections.length > 0) {
    blockParts.push(...probeSections);
  }
  if (probeWarnSection.length > 0) {
    blockParts.push(...probeWarnSection);
  }

  const block = blockParts.join('\n');
  return {
    block,
    skillNames: selectedAll.map((s) => s.tool_name),
    probedSkillNames,
    probeDataMap,
    failedProbeSkills,
  };
}

export function createLiveWebBuilder(deps: LiveWebBuilderDeps) {
  let lastActiveLiveWebApp: LiveWebAppRecord | null = null;
  let pendingLiveWebAppPrompt: string | null = null;
  let pendingLiveWebAppFromWeb = false;
  let pendingLiveWebAppRefine: {
    app: LiveWebAppRecord;
    instruction: string;
    fromWeb: boolean;
  } | null = null;
  let suppressRawHtmlStreamPreview = false;
  let lastWebBuildPhaseChars = 0;
  let activeWebBuildPhaseLabel = 'Đang viết mã nguồn HTML/CSS/JS';
  let activeRefineAppId: string | null = null;
  const liveWebHtmlCache = new Map<string, string>();

  function isLiveWebAppRefineRequest(userText: string): boolean {
    if (!lastActiveLiveWebApp) return false;
    const t = userText.toLowerCase().trim();
    if (!t) return false;

    if (
      /(?:tạo|tao|làm|lam|viết|viet|xây|xay|thêm|them|build|create|make|generate)\s+(?:cho\s+(?:t|tớ|to|tôi|toi|mình|minh|m)\s+)?(?:thêm\s+)?(?:1|một|mot|cái|cai)\s+(?:web|app|ứng dụng|ung dung|trang|game|dashboard|bảng|bang)\b/i.test(
        t
      ) ||
      /(?:tạo|tao|làm|lam|build|create)\s+(?:thêm\s+)?(?:web|app|game|ứng dụng|ung dung).*(?:mới|moi|khác|khac)/i.test(
        t
      )
    ) {
      return false;
    }

    if (
      /(?:skill\b|python|pytest|file\s+(?:excel|csv|pdf|word)|trên desktop|zalo|gmail|dọn ram|kiểm tra cpu|port\s+\d|git\b)/i.test(
        t
      )
    ) {
      return false;
    }

    const hasEditVerb =
      /(?:sửa|sua|chỉnh|chinh|nâng cấp|nang cap|cải thiện|cai thien|tối ưu|toi uu|làm đẹp|lam dep|đổi|doi|thay đổi|thay doi|bổ sung|bo sung|thêm|them|xóa|xoa|bỏ|bo|fix|refactor|refine|update|cập nhật|cap nhat|tút lại|tut lai|thiết kế lại|thiet ke lai|viết lại|viet lai|làm lại|lam lai|chuyển sang|chuyen sang)/i.test(
        t
      );
    if (!hasEditVerb) return false;

    const activeTitleLow = (lastActiveLiveWebApp.title || '').toLowerCase().trim();
    const mentionsActiveTitle = activeTitleLow.length >= 4 && t.includes(activeTitleLow);

    const hasSpecificRef =
      /(?:web\s*(?:này|nay|vừa|vua|đó|do|hiện tại|hien tai)|app\s*(?:này|nay|vừa|vua|đó|do|hiện tại|hien tai)|ứng dụng\s*(?:này|nay|vừa|vua|hiện tại|hien tai)|trang\s*(?:này|nay)|cái\s*(?:này|nay)|trứng\s*(?:này|nay)|code\s*(?:này|nay|cho đẹp|để|de)|giao diện\s*(?:này|nay|đẹp hơn|thoáng hơn)|vừa tạo|vua tao|vừa làm|vua lam|hiện tại|hien tai|sang duckui|vào\s*(?:web|app|ứng dụng|bảng|trang))/i.test(
        t
      ) ||
      /(?:đẹp hơn|dep hon|thoáng hơn|thoang hon|mượt hơn|muot hon|rõ hơn|ro hon|chuyên nghiệp hơn|chuyen nghiep hon|sắc nét hơn|sac net hon|dark\s*mode|light\s*mode)/i.test(
        t
      ) ||
      mentionsActiveTitle;

    return hasSpecificRef;
  }

  async function publishOrFallbackLiveApp(
    cleanHtml: string,
    metaFields: { title: string; summary: string; accentColor: string },
    existingApp?: LiveWebAppRecord
  ): Promise<LiveWebAppRecord> {
    const cleanStripped = stripDuckRuntimeShim(cleanHtml);
    const fallbackId = existingApp?.id || `app_${Date.now()}`;
    const runnableHtml = injectDuckAppRuntimeShim(
      cleanStripped,
      fallbackId,
      metaFields.accentColor
    );

    try {
      const rec = await invoke<LiveWebAppRecord>('live_app_publish', {
        title: metaFields.title,
        summary: metaFields.summary,
        htmlContent: runnableHtml,
        accentColor: metaFields.accentColor,
        existingId: existingApp && !existingApp.id.startsWith('blob_') ? existingApp.id : null,
      });
      liveWebHtmlCache.set(rec.id, cleanStripped);
      return rec;
    } catch (error) {
      if (existingApp && !existingApp.url.startsWith('blob:')) {
        throw new Error('Không lưu được phiên bản mới. ' + String(error));
      }
      console.warn('[LIVE WEB] Chỉ mở được bản tạm trong bộ nhớ.', error);
      if (existingApp?.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(existingApp.url);
        } catch {
          // ignore revoke error
        }
      }
      const id = existingApp?.id || `blob_${Date.now()}`;
      const blobUrl = URL.createObjectURL(
        new Blob([runnableHtml], { type: 'text/html;charset=utf-8' })
      );
      liveWebHtmlCache.set(id, cleanStripped);
      return {
        id,
        title: metaFields.title,
        summary: metaFields.summary,
        accent_color: metaFields.accentColor,
        created_at_ms: existingApp?.created_at_ms || Date.now(),
        url: blobUrl,
        lan_url: '',
        file_path: 'memory://blob',
      };
    }
  }

  function emitStudioProgress(
    phase: 'routing' | 'generating' | 'verifying' | 'publishing' | 'done' | 'error',
    message: string,
    extra?: { skills?: string[]; chars?: number; app?: LiveWebAppRecord; elapsedMs?: number }
  ) {
    window.dispatchEvent(
      new CustomEvent('duck-live-web-studio-progress', {
        detail: { phase, message, ...extra },
      })
    );
  }

  async function runConfirmedLiveWebAppBuild(
    reqPrompt: string,
    opts?: {
      fromWeb?: boolean;
      skillMode?: 'auto' | 'none';
      buildMode?: StudioMode;
      preset?: InstantTemplate;
      fromStudio?: boolean;
    }
  ) {
    const cleanReq = reqPrompt.trim();
    if (!cleanReq) return;
    if (deps.isBusy()) {
      const busyMsg = '[CHỜ CHÚT] Duck AI đang xử lý tác vụ trước, vui lòng đợi xong nhé...';
      deps.speak(busyMsg);
      emitStudioProgress('error', busyMsg);
      return;
    }

    const { mode: buildMode, template } = chooseWebBuild(cleanReq, opts?.buildMode ?? 'auto', opts?.preset);
    const skillMode = template ? 'none' : opts?.skillMode || 'auto';
    appState.isChatting = true;
    deps.setBusy(true);
    const myTurnId = deps.nextTurnId();
    deps.clearTurnAbortReject();
    deps.startCloudStreamSession(Boolean(opts?.fromWeb));
    suppressRawHtmlStreamPreview = true;
    lastWebBuildPhaseChars = 0;
    activeWebBuildPhaseLabel = 'Đang viết mã nguồn HTML/CSS/JS';
    activeRefineAppId = null;

    const turnStartMs = performance.now();
    const useGemini = deps.shouldRouteToGemini(cleanReq, false);
    deps.setActiveStreamEngine(useGemini ? deps.getGeminiModel() : deps.getOllamaModel());

    window.dispatchEvent(
      new CustomEvent('duck-ws-user-message', {
        detail: { text: `[LIVE WEB STUDIO] ${cleanReq}` },
      })
    );

    let liveSkillsCtx: {
      block: string;
      skillNames: string[];
      probedSkillNames: string[];
      probeDataMap: Record<string, unknown>;
      failedProbeSkills: Array<{ toolName: string; error: string }>;
    } = {
      block: '',
      skillNames: [],
      probedSkillNames: [],
      probeDataMap: {},
      failedProbeSkills: [],
    };

    try {
      clearSpeechMessage();
      const routeMsg =
        skillMode === 'none'
          ? 'Chế độ thuần Frontend + DuckAppDB (0 skill ngoài)...'
          : 'Bước 1/4: Đang định tuyến skill đúng miền & lấy schema thật...';
      setBubbleThinkingState(true, `[LIVE WEB 1/4] ${routeMsg}`);
      deps.emitTurnStatus('WEB_BUILD', routeMsg);
      emitStudioProgress('routing', routeMsg);
      fireAnimationTrigger('event', 'ai_thinking', 'enter');

      liveSkillsCtx = await buildSafeLiveSkillsPromptBlock(cleanReq, skillMode);
      if (!deps.isTurnCurrent(myTurnId)) throw new Error('USER_ABORTED');
      const liveSkillAppendix = liveSkillsCtx.block ? `\n${liveSkillsCtx.block}` : '';

      const passTraces: Array<{
        tool: string;
        pack: string;
        module_name: string;
        args: Record<string, unknown>;
        ok: boolean;
        elapsed_ms: number;
      }> = [];

      const layoutBlueprint = selectDuckUiLayoutTemplate(cleanReq);
      const layoutGuidanceBlock = `\n\n${layoutBlueprint.guidance}`;
      let blueprint: LiveWebBlueprint | null = null;
      let blueprintAppendix = layoutGuidanceBlock;
      if (buildMode === 'pro') {
        const pass1Start = performance.now();
        const planMsg = 'Pass 1/3: Đang thiết kế kiến trúc, state & ánh xạ API thật...';
        deps.emitTurnStatus('WEB_PLAN', planMsg);
        setBubbleThinkingState(true, `[LIVE WEB 1/3] ${planMsg}`);
        emitStudioProgress('routing', planMsg, { skills: liveSkillsCtx.skillNames });
        activeWebBuildPhaseLabel = 'Pass 1/3: Đang thiết kế kiến trúc Blueprint';
        try {
          deps.beginStreamAttempt();
          lastWebBuildPhaseChars = 0;
          const bpRes = await deps.raceWithTimeoutAndAbort(
            deps.askHybridAgentLlm(
              LIVE_WEB_BLUEPRINT_PROMPT,
              LIVE_WEB_BLUEPRINT_PROMPT,
              [
                {
                  role: 'user',
                  content: `Thiết kế Blueprint JSON ngắn gọn cho đúng yêu cầu sau (không ghép tính năng ngoài miền):\n${cleanReq}${layoutGuidanceBlock}${liveSkillAppendix}`,
                },
              ],
              useGemini,
              [],
              [],
              0,
              2400,
              true
            ),
            40000,
            'thiết kế kiến trúc Web App (Pass 1/3)',
            myTurnId
          );
          deps.endStreamAttempt();
          blueprint = parseLiveWebBlueprint(bpRes.reply || '');
          if (blueprint) {
            blueprintAppendix = `${layoutGuidanceBlock}\n\n${formatBlueprintForPrompt(blueprint)}`;
          }
          passTraces.push({
            tool: 'architect_blueprint_pass1',
            pack: 'live_web',
            module_name: 'liveWebBuilder',
            args: {
              parsed: Boolean(blueprint),
              core_features: blueprint?.core_features.length || 0,
              pro_upgrades: blueprint?.pro_upgrades.length || 0,
            },
            ok: Boolean(blueprint),
            elapsed_ms: Math.round(performance.now() - pass1Start),
          });
        } catch (bpErr) {
          deps.endStreamAttempt();
          if (bpErr instanceof Error && bpErr.message === 'USER_ABORTED') {
            throw bpErr;
          }
          passTraces.push({
            tool: 'architect_blueprint_pass1',
            pack: 'live_web',
            module_name: 'liveWebBuilder',
            args: { fallback: 'skip_to_core' },
            ok: false,
            elapsed_ms: Math.round(performance.now() - pass1Start),
          });
        }
      }

      activeWebBuildPhaseLabel =
        buildMode === 'pro'
          ? 'Pass 2/3: Đang viết lõi Web App HTML/CSS/JS'
          : 'Đang viết mã nguồn HTML/CSS/JS';
      emitStudioProgress(
        'generating',
        liveSkillsCtx.skillNames.length > 0
          ? `${buildMode === 'pro' ? 'Pass 2/3' : 'Bước 2/4'}: Đang dựng lõi Web App kết nối ${liveSkillsCtx.skillNames.join(', ')}...`
          : `${buildMode === 'pro' ? 'Pass 2/3' : 'Bước 2/4'}: Đang dựng lõi Web App với DuckUI + DuckAppDB...`,
        { skills: liveSkillsCtx.skillNames }
      );

      let extractedHtml = '';
      let lastRawReply = '';
      let usedEngine: 'Gemini' | 'Local' = useGemini ? 'Gemini' : 'Local';
      let lastIssues: string[] = [];
      const pass2Start = performance.now();

      let instant = false;
      if (template) {
        emitStudioProgress('verifying', 'Đang kiểm tra mẫu cục bộ…');
        const source = template === 'kanban'
          ? await import('./templates/kanban.html?raw')
          : await import('./templates/budget.html?raw');
        const check = validateGeneratedWebAppHtml(source.default);
        if (check.ok && (await smokeTestWebAppInHiddenIframe(source.default)).ok) {
          instant = true;
          usedEngine = 'Local';
          extractedHtml = source.default;
          lastRawReply = template === 'kanban'
            ? 'TITLE: Bảng công việc\nSUMMARY: Kanban, ưu tiên, tìm kiếm và xuất CSV\nACCENT: #73e1c5'
            : 'TITLE: Sổ thu chi\nSUMMARY: Theo dõi thu chi, biểu đồ danh mục và xuất CSV\nACCENT: #88afff';
        }
      }
      for (let attempt = 1; !instant && attempt <= 2; attempt++) {
        if (!deps.isTurnCurrent(myTurnId)) throw new Error('USER_ABORTED');
        const prevHtmlLow = (extractedHtml || '').toLowerCase();
        const isTruncatedHtml =
          Boolean(extractedHtml) &&
          (!prevHtmlLow.includes('</script>') || !prevHtmlLow.includes('</html>'));
        if (attempt === 2 && !isTruncatedHtml && extractedHtml.length >= 1600 && lastIssues.length > 0) {
          const healLabel = `Pass 2 (Vá nhanh ${lastIssues.length} lỗi): ${lastIssues[0].slice(0, 56)}`;
          deps.emitTurnStatus('WEB_VERIFY', healLabel);
          setBubbleThinkingState(true, `[LIVE WEB FIX] ${healLabel}...`);
          emitStudioProgress('verifying', `Tự vá nhanh lỗi: ${lastIssues[0].slice(0, 60)}...`);
          activeWebBuildPhaseLabel = 'Đang tự vá lỗi cú pháp/ràng buộc';
          try {
            deps.beginStreamAttempt();
            lastWebBuildPhaseChars = 0;
            const healRes = await deps.raceWithTimeoutAndAbort(
              deps.askHybridAgentLlm(
                LIVE_WEB_PATCH_PROMPT,
                LIVE_WEB_PATCH_PROMPT,
                [
                  {
                    role: 'user',
                    content: `Mã HTML hiện tại:\n\`\`\`html\n${extractedHtml.slice(0, 24000)}\n\`\`\`\n\nCÁC LỖI CẦN VÁ TRIỆT ĐỂ:\n- ${lastIssues.join('\n- ')}\n\nHãy xuất các khối SEARCH/REPLACE patch ngắn gọn để sửa sạch mọi lỗi trên.`,
                  },
                ],
                useGemini,
                [],
                [],
                0,
                3500
              ),
              65000,
              'vá nhanh lỗi Web App',
              myTurnId
            );
            deps.endStreamAttempt();
            const patchBlocks = parseSearchReplaceBlocks(healRes.reply || '');
            if (patchBlocks.length > 0) {
              const patchedRes = applySearchReplaceBlocks(extractedHtml, patchBlocks);
              if (patchedRes.applied > 0) {
                extractedHtml = patchedRes.html;
                usedEngine = healRes.engine;
                const patchCheck = validateGeneratedWebAppHtml(extractedHtml, liveSkillsCtx.skillNames);
                lastIssues = patchCheck.issues;
                if (patchCheck.ok) {
                  const patchSmoke = await smokeTestWebAppInHiddenIframe(
                    extractedHtml,
                    liveSkillsCtx.probeDataMap
                  );
                  if (patchSmoke.ok) {
                    lastIssues = [];
                    break;
                  }
                  lastIssues = patchSmoke.errors.map((e) => `Lỗi chạy thực tế (Smoke Test): ${e}`);
                }
              }
            }
          } catch (healErr) {
            deps.endStreamAttempt();
            if (healErr instanceof Error && healErr.message === 'USER_ABORTED') {
              throw healErr;
            }
          }
        }

        deps.beginStreamAttempt();
        lastWebBuildPhaseChars = 0;
        activeWebBuildPhaseLabel =
          buildMode === 'pro'
            ? 'Pass 2/3: Đang viết lõi Web App HTML/CSS/JS'
            : 'Đang viết mã nguồn HTML/CSS/JS';

        if (attempt === 2) {
          const reasonText =
            lastIssues.length > 0
              ? `AI đang tự sửa ${lastIssues.length} lỗi: ${lastIssues[0].slice(0, 60)}`
              : 'Yêu cầu xuất đầy đủ khối HTML5 hoàn chỉnh';
          deps.emitTurnStatus('WEB_VERIFY', `Tự kiểm định (Lượt 2): ${reasonText}...`);
          setBubbleThinkingState(true, `[LIVE WEB] ${reasonText}...`);
          emitStudioProgress('verifying', `Tự kiểm định: ${reasonText}...`);
        }

        const promptMsgs: OllamaMessage[] =
          attempt === 1
            ? [
                {
                  role: 'user',
                  content: `Hãy thiết kế và viết mã nguồn Web App hoàn chỉnh, thẩm mỹ cao và logic đầy đủ cho ĐÚNG yêu cầu sau (tuyệt đối không thêm tính năng/widget ngoài miền yêu cầu):\n${cleanReq}${blueprintAppendix}${liveSkillAppendix}`,
                },
              ]
            : isTruncatedHtml
              ? [
                  {
                    role: 'user',
                    content: `Hãy thiết kế và viết mã nguồn Web App hoàn chỉnh cho yêu cầu:\n${cleanReq}${blueprintAppendix}${liveSkillAppendix}\n\nLƯU Ý QUAN TRỌNG TỪ KIỂM ĐỊNH: Lượt trước mã HTML bị cắt cụt giữa chừng do quá dài. Hãy viết lại TOÀN BỘ khối HTML5 hoàn chỉnh NHƯNG NGẮN GỌN HƠN (tối đa ~12.000 ký tự, tận dụng class DuckUI sẵn có, giữ CSS dưới 30 dòng) để đảm bảo đóng đầy đủ </script></body></html> và sửa mọi lỗi:\n- ${lastIssues.join('\n- ')}`,
                  },
                ]
              : [
                  {
                    role: 'user',
                    content: `Hãy thiết kế và viết mã nguồn Web App hoàn chỉnh cho yêu cầu:\n${cleanReq}${blueprintAppendix}${liveSkillAppendix}`,
                  },
                  {
                    role: 'assistant',
                    content: (extractedHtml || lastRawReply).slice(0, 9500),
                  },
                  {
                    role: 'user',
                    content:
                      lastIssues.length > 0
                        ? `Bộ kiểm định code vừa phát hiện các vấn đề sau:\n- ${lastIssues.join('\n- ')}\nHãy sửa TRIỆT ĐỂ mọi lỗi trên và xuất lại TOÀN BỘ khối HTML5 hoàn chỉnh (không cắt bớt, không emoji, không mock data, dùng window.DuckAppDB).`
                        : 'Câu trả lời vừa rồi CHƯA có khối ```html <!DOCTYPE html>...</html> ``` đầy đủ. Hãy xuất NGAY khối HTML5 hoàn chỉnh chạy được ngay!',
                  },
                ];

        const stepRes = await deps.raceWithTimeoutAndAbort(
          deps.askHybridAgentLlm(
            LIVE_WEB_ARCHITECT_PROMPT,
            LIVE_WEB_ARCHITECT_PROMPT,
            promptMsgs,
            useGemini,
            [],
            [],
            0,
            10240
          ),
          120000,
          `dựng Web App (${attempt}/2)`,
          myTurnId
        );
        deps.endStreamAttempt();
        usedEngine = stepRes.engine;
        lastRawReply = stepRes.reply || '';
        extractedHtml = extractHtmlBlockFromReply(lastRawReply);
        if (!extractedHtml) {
          lastIssues = ['Chưa thấy thẻ <!DOCTYPE html> / <html> hoàn chỉnh.'];
          continue;
        }

        emitStudioProgress('verifying', 'Đang kiểm định cú pháp JS & chạy thử Smoke Test...');
        const check = validateGeneratedWebAppHtml(extractedHtml, liveSkillsCtx.skillNames);
        lastIssues = check.issues;
        if (check.ok) {
          const smoke = await smokeTestWebAppInHiddenIframe(
            extractedHtml,
            liveSkillsCtx.probeDataMap
          );
          if (smoke.ok) {
            break;
          }
          lastIssues = smoke.errors.map((e) => `Lỗi chạy thực tế (Smoke Test): ${e}`);
        }
      }

      if (!extractedHtml) {
        throw new Error(
          'Model chưa xuất ra được mã HTML5 hợp lệ sau 2 lần kiểm định. Bạn hãy thử mô tả cụ thể hơn hoặc bấm Thử lại nhé!'
        );
      }

      const verifiedCoreHtml = extractedHtml;
      const corePassedQuality = lastIssues.length === 0;
      passTraces.push({
        tool: 'core_live_app_build_pass2',
        pack: 'live_web',
        module_name: 'liveWebBuilder',
        args: {
          chars: verifiedCoreHtml.length,
          syntax_ok: corePassedQuality,
          probed_ok: liveSkillsCtx.probedSkillNames.length,
          probed_failed: liveSkillsCtx.failedProbeSkills.length,
        },
        ok: corePassedQuality,
        elapsed_ms: Math.round(performance.now() - pass2Start),
      });

      let proUpgradeAppliedCount = 0;
      let pass3Outcome: 'patched' | 'full_fallback' | 'kept_core' | 'skipped' = 'skipped';
      if (buildMode === 'pro' && corePassedQuality && verifiedCoreHtml.length >= 1500) {
        const pass3Start = performance.now();
        const upgradesList =
          blueprint && blueprint.pro_upgrades.length > 0
            ? blueprint.pro_upgrades
            : [
                'Bổ sung biểu đồ xu hướng SVG chi tiết hơn hoặc rolling history theo thời gian thực (không dùng dữ liệu giả)',
                'Thêm lọc/tìm kiếm tức thì, modal xem chi tiết hoặc cài đặt ngưỡng cảnh báo qua window.DuckTools.notify',
                'Thêm phím tắt (R làm mới, / tìm kiếm, Esc đóng modal), xuất CSV qua DuckUI.toCSV và copy nhanh qua DuckTools.clipboard.write',
                'Hoàn thiện Empty State, Error Banner kèm nút Thử lại và căn chỉnh responsive gọn gàng',
              ];
        const proMsg = 'Pass 3/3: Đang nâng cấp tính năng Pro, biểu đồ & tối ưu UX...';
        deps.emitTurnStatus('WEB_PRO_UPGRADE', proMsg);
        setBubbleThinkingState(true, `[LIVE WEB 3/3] ${proMsg}`);
        emitStudioProgress('generating', proMsg, { skills: liveSkillsCtx.skillNames });
        activeWebBuildPhaseLabel = 'Pass 3/3: Đang nâng cấp tính năng Pro';
        try {
          deps.beginStreamAttempt();
          lastWebBuildPhaseChars = 0;
          const proRes = await deps.raceWithTimeoutAndAbort(
            deps.askHybridAgentLlm(
              LIVE_WEB_PRO_ENHANCE_PROMPT,
              LIVE_WEB_PRO_ENHANCE_PROMPT,
              [
                {
                  role: 'user',
                  content: `YÊU CẦU GỐC: ${cleanReq}\n\nCÁC HẠNG MỤC PRO CẦN NÂNG CẤP THÊM (chỉ trong đúng miền ứng dụng, 0 mock data, 0 emoji):\n- ${upgradesList.join('\n- ')}\n\nMÃ HTML5 ĐÃ CHẠY TỐT TỪ PASS 2:\n\`\`\`html\n${verifiedCoreHtml.slice(0, 26000)}\n\`\`\`\n\nHãy xuất các khối SEARCH/REPLACE patch chính xác để nâng cấp ứng dụng này thành bản Pro hoàn thiện.`,
                },
              ],
              useGemini,
              [],
              [],
              0,
              5120
            ),
            80000,
            'nâng cấp tính năng Pro (Pass 3/3)',
            myTurnId
          );
          deps.endStreamAttempt();
          const proBlocks = parseSearchReplaceBlocks(proRes.reply || '');
          let proAccepted = false;
          let proUsedFullFallback = false;
          if (proBlocks.length > 0) {
            const patchedPro = applySearchReplaceBlocks(verifiedCoreHtml, proBlocks);
            if (patchedPro.applied > 0) {
              const sanitizedProHtml = sanitizeGeneratedWebAppHtml(patchedPro.html);
              emitStudioProgress('verifying', 'Pass 3/3: Đang kiểm định bản nâng cấp Pro...');
              const proCheck = validateGeneratedWebAppHtml(sanitizedProHtml, liveSkillsCtx.skillNames);
              if (proCheck.ok) {
                const proSmoke = await smokeTestWebAppInHiddenIframe(
                  sanitizedProHtml,
                  liveSkillsCtx.probeDataMap
                );
                if (proSmoke.ok) {
                  extractedHtml = sanitizedProHtml;
                  proUpgradeAppliedCount = patchedPro.applied;
                  usedEngine = proRes.engine;
                  proAccepted = true;
                }
              }
            }
          }
          if (!proAccepted) {
            const maybeFullPro = sanitizeGeneratedWebAppHtml(
              extractHtmlBlockFromReply(proRes.reply || '')
            );
            if (maybeFullPro && maybeFullPro.length >= 1600) {
              const fullProCheck = validateGeneratedWebAppHtml(
                maybeFullPro,
                liveSkillsCtx.skillNames
              );
              if (fullProCheck.ok) {
                const fullProSmoke = await smokeTestWebAppInHiddenIframe(
                  maybeFullPro,
                  liveSkillsCtx.probeDataMap
                );
                if (fullProSmoke.ok) {
                  extractedHtml = maybeFullPro;
                  proUpgradeAppliedCount = 1;
                  usedEngine = proRes.engine;
                  proAccepted = true;
                  proUsedFullFallback = true;
                }
              }
            }
          }
          if (!proAccepted) {
            extractedHtml = verifiedCoreHtml;
            pass3Outcome = 'kept_core';
          } else {
            pass3Outcome = proUsedFullFallback ? 'full_fallback' : 'patched';
          }
          passTraces.push({
            tool: 'pro_feature_upgrade_pass3',
            pack: 'live_web',
            module_name: 'liveWebBuilder',
            args: {
              blocks_parsed: proBlocks.length,
              patches_applied: proUpgradeAppliedCount,
              full_html_fallback: proUsedFullFallback,
              kept_core_fallback: !proAccepted,
            },
            ok: proAccepted,
            elapsed_ms: Math.round(performance.now() - pass3Start),
          });
        } catch (proErr) {
          deps.endStreamAttempt();
          if (proErr instanceof Error && proErr.message === 'USER_ABORTED') {
            throw proErr;
          }
          extractedHtml = verifiedCoreHtml;
          pass3Outcome = 'kept_core';
          passTraces.push({
            tool: 'pro_feature_upgrade_pass3',
            pack: 'live_web',
            module_name: 'liveWebBuilder',
            args: { fallback: 'kept_verified_core' },
            ok: false,
            elapsed_ms: Math.round(performance.now() - pass3Start),
          });
        }
      }

      const updatedStats = recordLiveWebBuildTelemetry({
        templateId: instant && template ? template : layoutBlueprint.id,
        buildMode: instant ? 'instant' : buildMode,
        pass1Parsed: Boolean(blueprint),
        pass2CoreOk: corePassedQuality,
        pass3Outcome,
        smokePassed: corePassedQuality,
      });
      window.dispatchEvent(
        new CustomEvent('duck-live-web-telemetry-updated', { detail: updatedStats })
      );

      if (!deps.isTurnCurrent(myTurnId)) throw new Error('USER_ABORTED');
      if (!corePassedQuality) {
        throw new Error('Chưa thể mở ứng dụng. ' + lastIssues.slice(0, 2).join(' '));
      }
      deps.emitTurnStatus('WEB_PUBLISH', 'Đang lưu ứng dụng…');
      setBubbleThinkingState(true, '[LIVE WEB] Đang khởi chạy server & lưu database...');
      emitStudioProgress('publishing', 'Đang lưu đĩa & khởi chạy server nội bộ...');

      const rawMeta = parseLiveWebHeaderFields(lastRawReply, cleanReq);
      const metaFields = {
        title: blueprint?.title && !/^TITLE:/im.test(lastRawReply) ? blueprint.title : rawMeta.title,
        summary:
          blueprint?.summary && !/^SUMMARY:/im.test(lastRawReply) ? blueprint.summary : rawMeta.summary,
        accentColor:
          blueprint?.accent && !/^ACCENT:/im.test(lastRawReply) ? blueprint.accent : rawMeta.accentColor,
      };
      const rec = await publishOrFallbackLiveApp(extractedHtml, metaFields);
      lastActiveLiveWebApp = rec;
      const temporary = rec.url.startsWith('blob:');
      emitStudioProgress('done', temporary ? 'Bản tạm · Hãy tải HTML để lưu.' : `Đã lưu “${rec.title}”`, {
        app: rec,
        skills: liveSkillsCtx.skillNames,
        elapsedMs: Math.round(performance.now() - turnStartMs),
      });

      deps.emitTurnStatus('WEB_HATCH', 'Bước 4/4: Vịt đang đẻ quả trứng & mở Web App chạy thật!');
      appState.velY = -7;
      appState.triggerSquash(0.84, 1.18);
      appState.setState('JUMPING');
      appState.setExpression('happy', 3.4);
      spawnParticles(appState.posX, appState.posY - 45, 18, 0x38bdf8);
      if (!temporary) playSuccessChimeSound();

      window.dispatchEvent(
        new CustomEvent('duck-hatch-web-egg', {
          detail: { app: rec, autoOpen: true },
        })
      );

      const modeTag = instant ? 'Mẫu cục bộ' : buildMode === 'fast' ? 'Nhanh'
        : proUpgradeAppliedCount > 0 ? 'Pro' : 'Pro · bản cơ sở đã kiểm tra';
      const elapsed = ((performance.now() - turnStartMs) / 1000).toFixed(1);
      const finalMsg = temporary
        ? `Đã mở bản tạm “${rec.title}”. Không lưu được vào thư viện. Hãy tải HTML trước khi đóng ứng dụng.`
        : `Đã tạo “${rec.title}” trong ${elapsed} giây (${modeTag}). Mở tại ${rec.url}${rec.lan_url ? ' · LAN: ' + rec.lan_url : ''}`;

      deps.pushChatHistory('assistant', finalMsg);
      deps.speak(finalMsg);
      window.dispatchEvent(
        new CustomEvent('duck-ws-assistant-message', {
          detail: {
            content: finalMsg,
            meta: {
              engine:
                usedEngine === 'Gemini'
                  ? deps.getLastRouterEndpointLabel() || deps.getGeminiModel()
                  : usedEngine,
              elapsed_ms: Math.round(performance.now() - turnStartMs),
              routed_tools: ['create_live_web_app', ...liveSkillsCtx.skillNames],
              trace: [
                ...passTraces,
                {
                  tool: 'create_live_web_app',
                  pack: 'live_web',
                  module_name: 'live_web_apps',
                  args: {
                    title: rec.title,
                    build_mode: instant ? 'instant' : buildMode,
                    pro_patches: proUpgradeAppliedCount,
                    chars: extractedHtml.length,
                    syntax_ok: lastIssues.length === 0,
                  },
                  ok: !temporary,
                  error: temporary ? 'Chỉ mở bản tạm, chưa lưu vào thư viện.' : undefined,
                  elapsed_ms: Math.round(performance.now() - turnStartMs),
                },
              ],
              image_paths: [],
              suggested_skill: null,
              user_prompt: cleanReq,
              live_web_app: rec,
            },
          },
        })
      );
    } catch (err) {
      const isAbort = err instanceof Error && err.message === 'USER_ABORTED';
      const errText = isAbort
        ? '[ĐÃ HỦY] Bạn đã dừng quá trình tạo Web App.'
        : `[LỖI TẠO WEB APP] ${err instanceof Error ? err.message : String(err)}`;
      emitStudioProgress('error', errText);
      deps.pushChatHistory('assistant', errText);
      deps.speak(errText);
      window.dispatchEvent(
        new CustomEvent('duck-ws-assistant-message', {
          detail: {
            content: errText,
            meta: {
              engine: isAbort ? 'Cancelled' : 'Error',
              elapsed_ms: Math.round(performance.now() - turnStartMs),
              routed_tools: ['create_live_web_app', ...liveSkillsCtx.skillNames],
              trace: [],
              image_paths: [],
              suggested_skill: null,
              user_prompt: cleanReq,
            },
          },
        })
      );
    } finally {
      suppressRawHtmlStreamPreview = false;
      deps.clearTurnAbortReject();
      deps.setSkipNextCloudUserPush(false);
      deps.clearWebStreamTimer();
      broadcastMobileStreamDone(deps.getActiveCloudStreamId());
      stopAllThinkingClips();
      setBubbleThinkingState(false);
      deps.endStreamAttempt();
      deps.setBusy(false);
      appState.isChatting = false;
    }
  }

  async function runLiveWebAppRefine(
    appRec: LiveWebAppRecord,
    instruction: string,
    runtimeError?: string,
    opts?: { fromChatSession?: boolean; fromWeb?: boolean }
  ) {
    const cleanInst = instruction.trim();
    const fromChat = Boolean(opts?.fromChatSession);
    if (!cleanInst && !runtimeError) return;
    if (deps.isBusy()) {
      window.dispatchEvent(
        new CustomEvent('duck-live-app-refine-status', {
          detail: {
            appId: appRec.id,
            busy: false,
            ok: false,
            message: '[CHỜ CHÚT] AI đang xử lý tác vụ khác, vui lòng đợi xong rồi bấm lại.',
          },
        })
      );
      if (fromChat) {
        deps.speak('[CHỜ CHÚT] Duck AI đang xử lý tác vụ trước, vui lòng đợi xong nhé...');
      }
      return;
    }

    let currentHtml = liveWebHtmlCache.get(appRec.id) || '';
    if (!currentHtml && !appRec.id.startsWith('blob_')) {
      currentHtml = await invoke<string>('live_app_get_source', { id: appRec.id }).catch(() => '');
    }
    currentHtml = stripDuckRuntimeShim(currentHtml);
    if (!currentHtml) {
      const errMsg = `[LỖI] Không đọc được mã nguồn hiện tại của Web App "${appRec.title}".`;
      window.dispatchEvent(
        new CustomEvent('duck-live-app-refine-status', {
          detail: {
            appId: appRec.id,
            busy: false,
            ok: false,
            message: errMsg,
          },
        })
      );
      if (fromChat) {
        deps.pushChatHistory('assistant', errMsg);
        deps.speak(errMsg);
        window.dispatchEvent(
          new CustomEvent('duck-ws-assistant-message', {
            detail: {
              content: errMsg,
              meta: {
                engine: 'Error',
                elapsed_ms: 0,
                routed_tools: ['refine_live_web_app'],
                trace: [],
                image_paths: [],
                suggested_skill: null,
                user_prompt: cleanInst,
              },
            },
          })
        );
      }
      return;
    }

    appState.isChatting = true;
    deps.setBusy(true);
    const myTurnId = deps.nextTurnId();
    deps.clearTurnAbortReject();
    const turnStartMs = performance.now();
    if (fromChat) {
      deps.startCloudStreamSession(Boolean(opts?.fromWeb));
    }
    suppressRawHtmlStreamPreview = true;
    lastWebBuildPhaseChars = 0;
    activeRefineAppId = appRec.id;
    activeWebBuildPhaseLabel = `Đang nâng cấp "${appRec.title}"`;

    const initialStatusText = runtimeError
      ? 'AI đang phân tích lỗi JS và tự vá trực tiếp...'
      : `AI đang nâng cấp giao diện & logic cho "${appRec.title}"...`;

    window.dispatchEvent(
      new CustomEvent('duck-live-app-refine-status', {
        detail: {
          appId: appRec.id,
          busy: true,
          message: initialStatusText,
        },
      })
    );

    if (fromChat) {
      window.dispatchEvent(
        new CustomEvent('duck-ws-user-message', {
          detail: { text: `[XÁC NHẬN SỬA WEB: ${appRec.title}] ${cleanInst}` },
        })
      );
      clearSpeechMessage();
      setBubbleThinkingState(true, `[LIVE WEB REFINE] ${initialStatusText}`);
      deps.emitTurnStatus('WEB_REFINE', `Bước 1/3: ${initialStatusText}`);
      fireAnimationTrigger('event', 'ai_thinking', 'enter');
    }

    try {
      const useGemini = deps.shouldRouteToGemini(cleanInst || runtimeError || '', false);
      if (fromChat) {
        deps.setActiveStreamEngine(useGemini ? deps.getGeminiModel() : deps.getOllamaModel());
      }
      const needsNewDataSource =
        !runtimeError &&
        /api|mcp|skill|dữ liệu thật|du lieu that|thời tiết|thoi tiet|giá vàng|gia vang|tỷ giá|ty gia|chứng khoán|chung khoan|bitcoin|crypto|tin tức|tin tuc|quét|quet|scan|domain|ssl|dns|bảo mật|bao mat|tra cứu|tra cuu/i.test(
          cleanInst
        );
      const liveSkillsCtx = needsNewDataSource
        ? await buildSafeLiveSkillsPromptBlock(`${appRec.title} ${cleanInst}`)
        : { block: '', skillNames: [] as string[], probeDataMap: {} as Record<string, unknown> };
      const requiredSkillNamesForValidation = needsNewDataSource ? liveSkillsCtx.skillNames : [];
      const liveSkillAppendix = liveSkillsCtx.block ? `\n${liveSkillsCtx.block}` : '';
      const errorSection = runtimeError
        ? `\n\nLỖI RUNTIME CẦN SỬA TRIỆT ĐỂ:\n${runtimeError}`
        : '';
      const smartBaseHtml = buildSmartRefineContext(
        currentHtml,
        cleanInst || runtimeError || '',
        18000
      );
      const baseUserMsg = `Ứng dụng hiện tại (${appRec.title}):\n\`\`\`html\n${smartBaseHtml}\n\`\`\`\n\nYÊU CẦU NÂNG CẤP / SỬA LỖI:${errorSection}\n${
        cleanInst ||
        'Sửa triệt để lỗi runtime nêu trên, kiểm tra lại toàn bộ logic JS và làm giao diện sắc nét hơn.'
      }${liveSkillAppendix}`;

      let nextHtml = '';
      let lastRawReply = '';
      let usedEngine: 'Gemini' | 'Local' = useGemini ? 'Gemini' : 'Local';
      let lastIssues: string[] = [];
      let mode: 'patch' | 'full' = 'full';
      let patched = false;

      if (shouldUsePatchMode(cleanInst || runtimeError || '', currentHtml)) {
        activeWebBuildPhaseLabel = `Đang vá nhanh "${appRec.title}" (Patch)`;
        const patchInitMsg = `Đang vá nhanh "${appRec.title}" (Chế độ Patch tiết kiệm token)...`;
        window.dispatchEvent(
          new CustomEvent('duck-live-app-refine-status', {
            detail: {
              appId: appRec.id,
              busy: true,
              message: patchInitMsg,
            },
          })
        );
        if (fromChat) {
          deps.emitTurnStatus('WEB_PATCH', `Bước 1/3: ${patchInitMsg}`);
          setBubbleThinkingState(true, `[LIVE WEB PATCH] ${patchInitMsg}`);
        }
        try {
          deps.beginStreamAttempt();
          lastWebBuildPhaseChars = 0;

          const targetedPatchSlice = buildTargetedErrorPatchContext(
            currentHtml,
            runtimeError || '',
            45
          );
          const smartPatchHtml = buildSmartRefineContext(
            currentHtml,
            cleanInst || runtimeError || '',
            24000
          );
          const patchUserMsg = targetedPatchSlice
            ? `${targetedPatchSlice}\n\nYÊU CẦU:${errorSection}\n${
                cleanInst ||
                'Sửa triệt để lỗi runtime nêu trên, kiểm tra lại toàn bộ logic JS và làm giao diện sắc nét hơn.'
              }${liveSkillAppendix}`
            : `Ứng dụng hiện tại (${appRec.title}):\n\`\`\`html\n${smartPatchHtml}\n\`\`\`\n\nYÊU CẦU:${errorSection}\n${
                cleanInst ||
                'Sửa triệt để lỗi runtime nêu trên, kiểm tra lại toàn bộ logic JS và làm giao diện sắc nét hơn.'
              }${liveSkillAppendix}`;

          const patchRes = await deps.raceWithTimeoutAndAbort(
            deps.askHybridAgentLlm(
              LIVE_WEB_PATCH_PROMPT,
              LIVE_WEB_PATCH_PROMPT,
              [{ role: 'user', content: patchUserMsg }],
              useGemini,
              [],
              [],
              0,
              6144
            ),
            45000,
            `vá Web App "${appRec.title}"`,
            myTurnId
          );
          deps.endStreamAttempt();
          const patchReply = patchRes.reply || '';
          const blocks = parseSearchReplaceBlocks(patchReply);

          if (blocks.length > 0) {
            const r = applySearchReplaceBlocks(currentHtml, blocks);
            if (r.ok) {
              const check = validateGeneratedWebAppHtml(r.html, requiredSkillNamesForValidation);
              if (check.ok) {
                const smoke = await smokeTestWebAppInHiddenIframe(
                  r.html,
                  liveSkillsCtx.probeDataMap
                );
                if (smoke.ok) {
                  nextHtml = r.html;
                  lastRawReply = patchReply;
                  usedEngine = patchRes.engine;
                  lastIssues = [];
                  patched = true;
                  mode = 'patch';
                } else {
                  lastIssues = smoke.errors.map((e) => `Lỗi chạy thực tế sau Patch: ${e}`);
                }
              } else {
                lastIssues = check.issues;
              }
            }
          } else {
            const maybeFull = extractHtmlBlockFromReply(patchReply);
            if (
              maybeFull &&
              validateGeneratedWebAppHtml(maybeFull, requiredSkillNamesForValidation).ok
            ) {
              const smoke = await smokeTestWebAppInHiddenIframe(
                maybeFull,
                liveSkillsCtx.probeDataMap
              );
              if (smoke.ok) {
                nextHtml = maybeFull;
                lastRawReply = patchReply;
                usedEngine = patchRes.engine;
                lastIssues = [];
                patched = true;
                mode = 'full';
              }
            }
          }

          if (!patched) {
            window.dispatchEvent(
              new CustomEvent('duck-live-app-refine-status', {
                detail: {
                  appId: appRec.id,
                  busy: true,
                  message: 'Patch không khớp, chuyển sang viết lại toàn bộ...',
                },
              })
            );
            if (fromChat) {
              deps.emitTurnStatus(
                'WEB_REFINE',
                'Patch không khớp hoàn toàn, chuyển sang viết lại toàn bộ...'
              );
            }
          }
        } catch (patchErr) {
          deps.endStreamAttempt();
          if (patchErr instanceof Error && patchErr.message === 'USER_ABORTED') {
            throw patchErr;
          }
          window.dispatchEvent(
            new CustomEvent('duck-live-app-refine-status', {
              detail: {
                appId: appRec.id,
                busy: true,
                message: 'Patch chưa hoàn tất, chuyển sang viết lại toàn bộ...',
              },
            })
          );
        }
      }

      if (!patched) {
        activeWebBuildPhaseLabel = `Đang nâng cấp "${appRec.title}"`;
        let bestValidRefineHtml = '';
        for (let attempt = 1; attempt <= 2; attempt++) {
          deps.beginStreamAttempt();
          lastWebBuildPhaseChars = 0;

          if (attempt === 2) {
            const reasonText =
              lastIssues.length > 0
                ? `AI đang tự vá ${lastIssues.length} lỗi: ${lastIssues[0].slice(0, 60)}`
                : 'Yêu cầu xuất đầy đủ khối HTML5 hoàn chỉnh sau khi sửa';
            window.dispatchEvent(
              new CustomEvent('duck-live-app-refine-status', {
                detail: {
                  appId: appRec.id,
                  busy: true,
                  message: `Kiểm định 2/2: ${reasonText}...`,
                },
              })
            );
            if (fromChat) {
              deps.emitTurnStatus('WEB_VERIFY', `Bước 2/3 (Tự kiểm định): ${reasonText}...`);
              setBubbleThinkingState(true, `[LIVE WEB REFINE 2/3] ${reasonText}...`);
            }
          }

          const promptMsgs: OllamaMessage[] =
            attempt === 1
              ? [{ role: 'user', content: baseUserMsg }]
              : [
                  { role: 'user', content: baseUserMsg },
                  {
                    role: 'assistant',
                    content: (nextHtml || lastRawReply).slice(0, 9500),
                  },
                  {
                    role: 'user',
                    content:
                      lastIssues.length > 0
                        ? `Bộ kiểm định code vừa phát hiện các vấn đề sau:\n- ${lastIssues.join(
                            '\n- '
                          )}\nHãy sửa TRIỆT ĐỂ mọi lỗi trên, giữ nguyên schema window.DuckAppDB và xuất lại TOÀN BỘ khối HTML5 hoàn chỉnh.`
                        : 'Câu trả lời vừa rồi CHƯA có khối ```html <!DOCTYPE html>...</html> ``` đầy đủ. Hãy xuất NGAY toàn bộ khối HTML5 hoàn chỉnh sau khi nâng cấp!',
                  },
                ];

          const res = await deps.raceWithTimeoutAndAbort(
            deps.askHybridAgentLlm(
              LIVE_WEB_REFINE_PROMPT,
              LIVE_WEB_REFINE_PROMPT,
              promptMsgs,
              useGemini,
              [],
              [],
              0,
              12288
            ),
            75000,
            `sửa Web App "${appRec.title}" (${attempt}/2)`,
            myTurnId
          );
          deps.endStreamAttempt();
          usedEngine = res.engine;
          lastRawReply = res.reply || '';

          const candidateHtml = extractHtmlBlockFromReply(lastRawReply);
          if (!candidateHtml) {
            lastIssues = ['Chưa thấy thẻ <!DOCTYPE html> / <html> hoàn chỉnh sau khi sửa.'];
            continue;
          }

          const check = validateGeneratedWebAppHtml(candidateHtml, requiredSkillNamesForValidation);
          lastIssues = check.issues;
          if (check.ok) {
            const smoke = await smokeTestWebAppInHiddenIframe(
              candidateHtml,
              liveSkillsCtx.probeDataMap
            );
            if (smoke.ok) {
              bestValidRefineHtml = candidateHtml;
              nextHtml = candidateHtml;
              lastIssues = [];
              break;
            }
            lastIssues = smoke.errors.map((e) => `Lỗi chạy thực tế (Smoke Test): ${e}`);
          }
        }
        if (!bestValidRefineHtml) {
          throw new Error(
            `Không áp dụng bản sửa vì mã sinh ra chưa đạt kiểm định (giữ nguyên phiên bản cũ an toàn): ${lastIssues[0] || 'HTML bị cắt cụt hoặc lỗi cú pháp'}`
          );
        }
      }

      if (!nextHtml) {
        throw new Error('AI chưa trả về mã HTML5 hoàn chỉnh sau 2 lần kiểm định.');
      }

      if (fromChat) {
        deps.emitTurnStatus(
          'WEB_PUBLISH',
          'Bước 3/3: Đang nạp lại server & giữ nguyên dữ liệu đã lưu...'
        );
        setBubbleThinkingState(true, '[LIVE WEB REFINE 3/3] Đang cập nhật & nạp lại ứng dụng...');
      }

      const parsedMeta = parseLiveWebHeaderFields(lastRawReply, appRec.title);
      const beforeCode = lastRawReply.split('```')[0] || '';
      const hasExplicitTitle = /^TITLE:\s*.+$/im.test(beforeCode);
      const hasExplicitSummary = /^SUMMARY:\s*.+$/im.test(beforeCode);
      const hasExplicitAccent = /^ACCENT:\s*#[0-9a-fA-F]{3,6}\b/im.test(beforeCode);
      const metaFields = {
        title: hasExplicitTitle ? parsedMeta.title : appRec.title,
        summary: hasExplicitSummary ? parsedMeta.summary : appRec.summary,
        accentColor: hasExplicitAccent
          ? parsedMeta.accentColor
          : appRec.accent_color || '#38bdf8',
      };
      if (!deps.isTurnCurrent(myTurnId)) throw new Error('USER_ABORTED');
      const updatedRec = await publishOrFallbackLiveApp(nextHtml, metaFields, appRec);
      lastActiveLiveWebApp = updatedRec;

      const modeLabel = mode === 'patch' ? 'Patch nhanh' : 'Viết lại toàn bộ';
      const temporary = updatedRec.url.startsWith('blob:');
      const statusMsg = temporary
        ? 'Chỉ cập nhật được bản tạm. Hãy tải HTML trước khi đóng.'
        : runtimeError
        ? `[SELF-HEAL PASS] Đã tự sửa lỗi (${modeLabel}) và nạp lại ứng dụng!`
        : `[ĐÃ CẬP NHẬT] Đã nâng cấp "${updatedRec.title}" (${modeLabel} | giữ nguyên dữ liệu đã lưu)!`;

      if (!temporary) playSuccessChimeSound();
      spawnParticles(appState.posX, appState.posY - 50, 14, 0x34d399);
      window.dispatchEvent(
        new CustomEvent('duck-live-app-updated', {
          detail: {
            app: updatedRec,
            message: statusMsg,
            autoOpen: fromChat,
          },
        })
      );

      if (fromChat) {
        const checkSummary =
          lastIssues.length === 0
            ? 'JS Syntax Check: PASS'
            : `Cảnh báo kiểm định (${lastIssues.length}): ${lastIssues[0]}`;
        const finalMsg = temporary ? statusMsg : `[LIVE WEB UPDATED] Đã nâng cấp "${updatedRec.title}" (Chế độ: ${modeLabel} | ${checkSummary} | giữ nguyên dữ liệu đã lưu). Cửa sổ Web App và Trứng đã được nạp lại phiên bản mới!`;
        deps.pushChatHistory('assistant', finalMsg);
        deps.speak(finalMsg);
        window.dispatchEvent(
          new CustomEvent('duck-ws-assistant-message', {
            detail: {
              content: finalMsg,
              meta: {
                engine:
                  usedEngine === 'Gemini'
                    ? deps.getLastRouterEndpointLabel() || deps.getGeminiModel()
                    : usedEngine,
                elapsed_ms: Math.round(performance.now() - turnStartMs),
                routed_tools: ['refine_live_web_app', ...liveSkillsCtx.skillNames],
                trace: [
                  {
                    tool: 'refine_live_web_app',
                    pack: 'live_web',
                    module_name: 'live_web_apps',
                    args: {
                      title: updatedRec.title,
                      chars: nextHtml.length,
                      syntax_ok: lastIssues.length === 0,
                      mode,
                    },
                    ok: lastIssues.length === 0,
                    elapsed_ms: Math.round(performance.now() - turnStartMs),
                  },
                ],
                image_paths: [],
                suggested_skill: null,
                user_prompt: cleanInst,
                live_web_app: updatedRec,
              },
            },
          })
        );
      }
    } catch (err) {
      const isAbort = err instanceof Error && err.message === 'USER_ABORTED';
      const errText = isAbort
        ? '[ĐÃ HỦY] Bạn đã dừng quá trình sửa Web App.'
        : `[LỖI SỬA WEB APP] ${err instanceof Error ? err.message : String(err)}`;
      window.dispatchEvent(
        new CustomEvent('duck-live-app-refine-status', {
          detail: {
            appId: appRec.id,
            busy: false,
            ok: false,
            message: errText,
          },
        })
      );
      if (fromChat) {
        deps.pushChatHistory('assistant', errText);
        deps.speak(errText);
        window.dispatchEvent(
          new CustomEvent('duck-ws-assistant-message', {
            detail: {
              content: errText,
              meta: {
                engine: isAbort ? 'Cancelled' : 'Error',
                elapsed_ms: Math.round(performance.now() - turnStartMs),
                routed_tools: ['refine_live_web_app'],
                trace: [],
                image_paths: [],
                suggested_skill: null,
                user_prompt: cleanInst,
              },
            },
          })
        );
      }
    } finally {
      suppressRawHtmlStreamPreview = false;
      activeRefineAppId = null;
      activeWebBuildPhaseLabel = 'Đang viết mã nguồn HTML/CSS/JS';
      deps.clearTurnAbortReject();
      if (fromChat) {
        deps.setSkipNextCloudUserPush(false);
        deps.clearWebStreamTimer();
        broadcastMobileStreamDone(deps.getActiveCloudStreamId());
      }
      stopAllThinkingClips();
      setBubbleThinkingState(false);
      deps.endStreamAttempt();
      deps.setBusy(false);
      appState.isChatting = false;
    }
  }

  function startStudioTurn(action: () => Promise<void>, appId?: string) {
    if (hasPendingTurn()) {
      const message = 'Đang xử lý yêu cầu trước. Bạn có thể thử lại khi hoàn tất.';
      if (appId) window.dispatchEvent(new CustomEvent('duck-live-app-refine-status', {
        detail: { appId, busy: false, message }
      }));
      else emitStudioProgress('error', message);
      deps.speak(message);
      return;
    }
    void runWorkspaceTurn(action);
  }

  function approvePendingLiveWebApp(explicitPrompt?: string) {
    const req = (explicitPrompt || pendingLiveWebAppPrompt || '').trim();
    const fromWeb = Boolean(pendingLiveWebAppFromWeb || pendingLiveWebAppRefine?.fromWeb);
    pendingLiveWebAppPrompt = null;
    pendingLiveWebAppFromWeb = false;
    pendingLiveWebAppRefine = null;
    hideSuggestionButtons();
    if (req) {
      startStudioTurn(() => runConfirmedLiveWebAppBuild(req, { fromWeb }));
    }
  }

  function cancelPendingLiveWebApp() {
    pendingLiveWebAppPrompt = null;
    pendingLiveWebAppFromWeb = false;
    hideSuggestionButtons();
    const cancelMsg = '[ĐÃ HỦY] Đã hủy yêu cầu tạo Web App.';
    deps.pushChatHistory('assistant', cancelMsg);
    deps.speak(cancelMsg);
    window.dispatchEvent(
      new CustomEvent('duck-ws-assistant-message', {
        detail: {
          content: cancelMsg,
          meta: {
            engine: 'Cancelled',
            elapsed_ms: 0,
            routed_tools: [],
            trace: [],
            image_paths: [],
            suggested_skill: null,
            user_prompt: '',
          },
        },
      })
    );
  }

  function approvePendingLiveWebAppRefine(explicitInstruction?: string, targetAppId?: string) {
    const pending = pendingLiveWebAppRefine;
    const inst = (explicitInstruction || pending?.instruction || '').trim();
    const fromWeb = Boolean(pending?.fromWeb);
    let targetApp: LiveWebAppRecord | null = pending?.app || lastActiveLiveWebApp;
    if (targetAppId && lastActiveLiveWebApp?.id === targetAppId) {
      targetApp = lastActiveLiveWebApp;
    }
    pendingLiveWebAppRefine = null;
    hideSuggestionButtons();
    if (targetApp && inst) {
      startStudioTurn(() => runLiveWebAppRefine(targetApp, inst, undefined, {
        fromChatSession: true,
        fromWeb,
      }));
    }
  }

  function cancelPendingLiveWebAppRefine() {
    pendingLiveWebAppRefine = null;
    hideSuggestionButtons();
    const cancelMsg = '[ĐÃ HỦY] Đã hủy yêu cầu chỉnh sửa Web App.';
    deps.pushChatHistory('assistant', cancelMsg);
    deps.speak(cancelMsg);
    window.dispatchEvent(
      new CustomEvent('duck-ws-assistant-message', {
        detail: {
          content: cancelMsg,
          meta: {
            engine: 'Cancelled',
            elapsed_ms: 0,
            routed_tools: [],
            trace: [],
            image_paths: [],
            suggested_skill: null,
            user_prompt: '',
          },
        },
      })
    );
  }

  async function tryHandleChatTurn(
    userText: string,
    opts?: { fromWeb?: boolean; confirmedLiveWebApp?: boolean }
  ): Promise<boolean> {
    if (pendingLiveWebAppRefine && !opts?.confirmedLiveWebApp) {
      const trimmedCmd = userText.trim();
      if (
        /^(?:đồng ý|dong y|ok|oke|okela|yes|có|co|sửa đi|sua di|chỉnh đi|chinh di|cập nhật đi|cap nhat di|xác nhận|xac nhan|confirm|triển|trien|làm đi|lam di)[!.\s]*$/i.test(
          trimmedCmd
        )
      ) {
        const confirmedRefine = pendingLiveWebAppRefine;
        const useFromWeb = Boolean(opts?.fromWeb || confirmedRefine.fromWeb);
        pendingLiveWebAppRefine = null;
        appState.isChatting = false;
        deps.setSkipNextCloudUserPush(false);
        await runLiveWebAppRefine(confirmedRefine.app, confirmedRefine.instruction, undefined, {
          fromChatSession: true,
          fromWeb: useFromWeb,
        });
        return true;
      }
      if (
        /^(?:hủy|huy|không|khong|thôi|thoi|bỏ|bo|cancel|no|để sau|de sau)[!.\s]*$/i.test(trimmedCmd)
      ) {
        pendingLiveWebAppRefine = null;
        deps.pushChatHistory('user', userText);
        window.dispatchEvent(new CustomEvent('duck-ws-user-message', { detail: { text: userText } }));
        const cancelMsg = '[ĐÃ HỦY] Đã hủy yêu cầu chỉnh sửa Web App.';
        deps.pushChatHistory('assistant', cancelMsg);
        deps.speak(cancelMsg);
        window.dispatchEvent(
          new CustomEvent('duck-ws-assistant-message', {
            detail: {
              content: cancelMsg,
              meta: {
                engine: 'Cancelled',
                elapsed_ms: 0,
                routed_tools: [],
                trace: [],
                image_paths: [],
                suggested_skill: null,
                user_prompt: userText,
              },
            },
          })
        );
        appState.isChatting = false;
        deps.setSkipNextCloudUserPush(false);
        return true;
      }
      pendingLiveWebAppRefine = null;
    }

    if (pendingLiveWebAppPrompt && !opts?.confirmedLiveWebApp) {
      const trimmedCmd = userText.trim();
      if (
        /^(?:đồng ý|dong y|ok|oke|okela|yes|có|co|chạy đi|chay di|tạo đi|tao di|xác nhận|xac nhan|confirm|triển|trien|làm đi|lam di)[!.\s]*$/i.test(
          trimmedCmd
        )
      ) {
        const confirmedReq = pendingLiveWebAppPrompt;
        const useFromWeb = Boolean(opts?.fromWeb || pendingLiveWebAppFromWeb);
        pendingLiveWebAppPrompt = null;
        pendingLiveWebAppFromWeb = false;
        appState.isChatting = false;
        deps.setSkipNextCloudUserPush(false);
        await runConfirmedLiveWebAppBuild(confirmedReq, { fromWeb: useFromWeb });
        return true;
      }
      if (
        /^(?:hủy|huy|không|khong|thôi|thoi|bỏ|bo|cancel|no|để sau|de sau)[!.\s]*$/i.test(trimmedCmd)
      ) {
        pendingLiveWebAppPrompt = null;
        pendingLiveWebAppFromWeb = false;
        deps.pushChatHistory('user', userText);
        window.dispatchEvent(new CustomEvent('duck-ws-user-message', { detail: { text: userText } }));
        const cancelMsg = '[ĐÃ HỦY] Đã hủy yêu cầu tạo Web App.';
        deps.pushChatHistory('assistant', cancelMsg);
        deps.speak(cancelMsg);
        window.dispatchEvent(
          new CustomEvent('duck-ws-assistant-message', {
            detail: {
              content: cancelMsg,
              meta: {
                engine: 'Cancelled',
                elapsed_ms: 0,
                routed_tools: [],
                trace: [],
                image_paths: [],
                suggested_skill: null,
                user_prompt: userText,
              },
            },
          })
        );
        appState.isChatting = false;
        deps.setSkipNextCloudUserPush(false);
        return true;
      }
      pendingLiveWebAppPrompt = null;
      pendingLiveWebAppFromWeb = false;
    }

    if (!opts?.confirmedLiveWebApp && lastActiveLiveWebApp && isLiveWebAppRefineRequest(userText)) {
      const targetApp = lastActiveLiveWebApp;
      const cleanReq = userText.trim();
      pendingLiveWebAppRefine = {
        app: targetApp,
        instruction: cleanReq,
        fromWeb: Boolean(opts?.fromWeb),
      };
      deps.pushChatHistory('user', cleanReq);
      window.dispatchEvent(new CustomEvent('duck-ws-user-message', { detail: { text: cleanReq } }));
      const confirmMsg = `[XÁC NHẬN SỬA WEB] Bạn có muốn tớ sửa/nâng cấp ứng dụng "${targetApp.title}" (giữ nguyên dữ liệu đã lưu) theo yêu cầu: "${cleanReq}" không? Bấm "Xác Nhận Sửa Web" hoặc nhắn "Đồng ý" để cập nhật ngay.`;
      deps.pushChatHistory('assistant', confirmMsg);
      deps.speak(confirmMsg);
      window.dispatchEvent(
        new CustomEvent('duck-ws-assistant-message', {
          detail: {
            content: confirmMsg,
            meta: {
              engine: 'Confirm',
              elapsed_ms: 0,
              routed_tools: ['refine_live_web_app'],
              trace: [],
              image_paths: [],
              suggested_skill: null,
              user_prompt: cleanReq,
              web_app_confirm_prompt: cleanReq,
              web_app_confirm_mode: 'refine',
              web_app_confirm_target_id: targetApp.id,
              web_app_confirm_target_title: targetApp.title,
            },
          },
        })
      );
      showSuggestionButtons(
        () => approvePendingLiveWebAppRefine(cleanReq, targetApp.id),
        () => cancelPendingLiveWebAppRefine(),
        'Xác Nhận Sửa Web',
        'Hủy'
      );
      appState.isChatting = false;
      deps.setSkipNextCloudUserPush(false);
      return true;
    }

    if (!opts?.confirmedLiveWebApp && isLiveWebAppRequest(userText)) {
      const cleanReq = userText.trim();
      pendingLiveWebAppPrompt = cleanReq;
      pendingLiveWebAppFromWeb = Boolean(opts?.fromWeb);
      deps.pushChatHistory('user', cleanReq);
      window.dispatchEvent(new CustomEvent('duck-ws-user-message', { detail: { text: cleanReq } }));
      const confirmMsg = `[XÁC NHẬN TẠO WEB APP] Bạn có muốn tớ dựng và chạy thật Web App cho yêu cầu: "${cleanReq}" (Vịt sẽ đẻ quả trứng bay theo sau) không? Bấm "Xác Nhận Tạo Web" hoặc nhắn "Đồng ý" để bắt đầu, hoặc "Hủy" để bỏ qua.`;
      deps.pushChatHistory('assistant', confirmMsg);
      deps.speak(confirmMsg);
      window.dispatchEvent(
        new CustomEvent('duck-ws-assistant-message', {
          detail: {
            content: confirmMsg,
            meta: {
              engine: 'Confirm',
              elapsed_ms: 0,
              routed_tools: ['create_live_web_app'],
              trace: [],
              image_paths: [],
              suggested_skill: null,
              user_prompt: cleanReq,
              web_app_confirm_prompt: cleanReq,
            },
          },
        })
      );
      showSuggestionButtons(
        () => approvePendingLiveWebApp(cleanReq),
        () => cancelPendingLiveWebApp(),
        'Xác Nhận Tạo Web',
        'Hủy'
      );
      appState.isChatting = false;
      deps.setSkipNextCloudUserPush(false);
      return true;
    }

    if (opts?.confirmedLiveWebApp) {
      appState.isChatting = false;
      await runConfirmedLiveWebAppBuild(userText, { fromWeb: opts.fromWeb });
      return true;
    }

    return false;
  }

  function handleRawHtmlStreamChunk(chars: number): boolean {
    if (!suppressRawHtmlStreamPreview) return false;
    stopAllThinkingClips();
    const statusMsg = `[LIVE WEB] ${activeWebBuildPhaseLabel}... (${chars} ký tự)`;
    setBubbleThinkingState(true, statusMsg);
    setStreamSpeechText(statusMsg);
    if (chars - lastWebBuildPhaseChars >= 350) {
      lastWebBuildPhaseChars = chars;
      deps.emitTurnStatus(
        activeRefineAppId ? 'WEB_REFINE' : 'WEB_BUILD',
        `${activeWebBuildPhaseLabel}... (${chars} ký tự)`
      );
      if (!activeRefineAppId) {
        emitStudioProgress('generating', `${activeWebBuildPhaseLabel}... (${chars} ký tự)`, {
          chars,
        });
      }
      if (activeRefineAppId) {
        window.dispatchEvent(
          new CustomEvent('duck-live-app-refine-status', {
            detail: {
              appId: activeRefineAppId,
              busy: true,
              message: `${activeWebBuildPhaseLabel}... (${chars} ký tự)`,
            },
          })
        );
      }
    }
    return true;
  }

  function handleRouterStatus(msg: string) {
    if (!suppressRawHtmlStreamPreview || !msg) return;
    setBubbleThinkingState(true, `[LIVE WEB] ${msg}`);
    if (activeRefineAppId) {
      window.dispatchEvent(
        new CustomEvent('duck-live-app-refine-status', {
          detail: {
            appId: activeRefineAppId,
            busy: true,
            message: msg,
          },
        })
      );
    } else {
      emitStudioProgress('generating', msg);
    }
  }

  window.addEventListener('duck-ws-session-changed', (ev: Event) => {
    const det = (
      ev as CustomEvent<{ sessionId?: string; liveWebApp?: LiveWebAppRecord | null }>
    ).detail;
    lastActiveLiveWebApp = det?.liveWebApp || null;
    pendingLiveWebAppPrompt = null;
    pendingLiveWebAppFromWeb = false;
    pendingLiveWebAppRefine = null;
  });

  window.addEventListener('duck-live-app-active-changed', (ev: Event) => {
    const det = (
      ev as CustomEvent<{
        app?: LiveWebAppRecord | null;
        source?: 'startup' | 'open' | 'hatch' | 'delete';
        deletedId?: string;
      }>
    ).detail;
    if (det?.source === 'startup') return;
    if (det?.source === 'delete') {
      if (det.deletedId && lastActiveLiveWebApp?.id === det.deletedId) {
        lastActiveLiveWebApp = null;
      }
      return;
    }
    lastActiveLiveWebApp = det?.app || null;
  });

  window.addEventListener('duck-live-app-rolled-back', (ev: Event) => {
    const det = (ev as CustomEvent<{ app?: LiveWebAppRecord }>).detail;
    if (det?.app?.id) {
      liveWebHtmlCache.delete(det.app.id);
      lastActiveLiveWebApp = det.app;
    }
  });

  window.addEventListener('duck-quick-build-live-web', (ev: Event) => {
    const det = (
      ev as CustomEvent<{
        prompt?: string;
        skillMode?: 'auto' | 'none';
        buildMode?: StudioMode;
        preset?: InstantTemplate;
      }>
    ).detail;
    const p = (det?.prompt || '').trim();
    if (!p) return;
    pendingLiveWebAppPrompt = null;
    pendingLiveWebAppRefine = null;
    hideSuggestionButtons();
    startStudioTurn(() => runConfirmedLiveWebAppBuild(p, {
      fromStudio: true,
      skillMode: det?.skillMode || 'auto',
      buildMode: det?.buildMode,
      preset: det?.preset,
    }));
  });

  window.addEventListener('duck-refine-live-web-app', (ev: Event) => {
    const det = (
      ev as CustomEvent<{
        app?: LiveWebAppRecord;
        instruction?: string;
        runtimeError?: string;
      }>
    ).detail;
    const app = det?.app;
    if (app) {
      startStudioTurn(() => runLiveWebAppRefine(app, det.instruction || '', det.runtimeError), app.id);
    }
  });

  window.addEventListener('duck-request-live-app-source', (ev: Event) => {
    const det = (
      ev as CustomEvent<{
        appId?: string;
        onReady?: (html: string) => void;
      }>
    ).detail;
    if (!det?.appId || !det.onReady) return;
    const cached = liveWebHtmlCache.get(det.appId);
    if (cached) {
      det.onReady(cached);
      return;
    }
    if (!det.appId.startsWith('blob_')) {
      void invoke<string>('live_app_get_source', { id: det.appId })
        .then((raw) => {
          const clean = stripDuckRuntimeShim(raw || '');
          if (clean) liveWebHtmlCache.set(det.appId!, clean);
          det.onReady?.(clean);
        })
        .catch(() => det.onReady?.(''));
    } else {
      det.onReady('');
    }
  });

  window.addEventListener('duck-web-app-confirm-decision', (ev: Event) => {
    const det = (
      ev as CustomEvent<{
        approved?: boolean;
        prompt?: string;
        mode?: 'create' | 'refine';
        targetAppId?: string;
      }>
    ).detail;
    if (det?.mode === 'refine') {
      if (det.approved) {
        approvePendingLiveWebAppRefine(det.prompt, det.targetAppId);
      } else {
        cancelPendingLiveWebAppRefine();
      }
      return;
    }
    if (det?.approved) {
      approvePendingLiveWebApp(det.prompt);
    } else {
      cancelPendingLiveWebApp();
    }
  });

  return {
    tryHandleChatTurn,
    handleRawHtmlStreamChunk,
    handleRouterStatus,
    runConfirmedLiveWebAppBuild,
    runLiveWebAppRefine,
    approvePendingLiveWebApp,
    cancelPendingLiveWebApp,
    approvePendingLiveWebAppRefine,
    cancelPendingLiveWebAppRefine,
  };
}
