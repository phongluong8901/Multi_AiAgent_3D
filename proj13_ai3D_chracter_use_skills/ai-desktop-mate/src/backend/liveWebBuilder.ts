/**
 * Live Web App Builder, Refiner, Confirm Gate & Safe Skill Bridge Router.
 * Extracted from assistant.ts to keep context modular, fast to compile, and easy to maintain.
 */

import { invoke } from '@tauri-apps/api/core';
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
  injectDuckAppRuntimeShim,
  LIVE_WEB_ARCHITECT_PROMPT,
  LIVE_WEB_PATCH_PROMPT,
  LIVE_WEB_REFINE_PROMPT,
  parseSearchReplaceBlocks,
  shouldUsePatchMode,
  smokeTestWebAppInHiddenIframe,
  stripDuckRuntimeShim,
  validateGeneratedWebAppHtml,
} from './liveWebQualityGate';
import { broadcastMobileStreamDone } from './mobileStreamBridge';

export interface LiveWebBuilderDeps {
  isBusy: () => boolean;
  setBusy: (v: boolean) => void;
  nextTurnId: () => number;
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
    maxTokens?: number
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
  'skill_qr_barcode_utility',
]);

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
  const fenced = txt.match(/```(?:html|htm)?\s*\n([\s\S]*?)```/i);
  const candidate = (fenced?.[1] || txt).trim();
  const low = candidate.toLowerCase();
  if (low.includes('<!doctype') || (low.includes('<html') && low.includes('</html>'))) {
    return candidate;
  }
  if (low.includes('<style') && low.includes('<body') && low.includes('<script')) {
    return candidate;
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

export function isSafeLiveWebBridgeSkill(item: PackRouteResult['routed'][number]): boolean {
  const risk = (item.risk_level || 'safe').toLowerCase();
  if (risk !== 'safe') return false;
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
      else if (toolLow.includes('system_monitor') && nameLow === 'port') continue;
      else sampleArgsObj[p.name] = 1;
    } else if (p.param_type === 'boolean') {
      sampleArgsObj[p.name] = true;
    } else if (nameLow.includes('city') || nameLow.includes('location') || nameLow.includes('place')) {
      sampleArgsObj[p.name] = 'Hanoi';
    } else if (nameLow.includes('symbol') || nameLow.includes('pair')) {
      sampleArgsObj[p.name] = 'BTCUSDT';
    } else if (nameLow.includes('coin') || nameLow.includes('crypto')) {
      sampleArgsObj[p.name] = 'bitcoin';
    } else if (nameLow === 'base' || nameLow === 'from' || nameLow.includes('currency')) {
      sampleArgsObj[p.name] = 'USD';
    } else if (nameLow === 'target' || nameLow === 'to' || nameLow === 'symbols') {
      sampleArgsObj[p.name] = 'VND';
    } else if (nameLow.includes('query') || nameLow.includes('keyword') || nameLow === 'q') {
      sampleArgsObj[p.name] = 'AI technology';
    } else if (p.required) {
      sampleArgsObj[p.name] = 'Hanoi';
    }
  }
  return sampleArgsObj;
}

function rankSkillRichness(s: PackRouteResult['routed'][number]): number {
  let score = 0;
  if (/forecast|full_report|execute|ticker|rates|search|list|top/i.test(s.tool_name)) score += 3;
  if (s.tool_name.endsWith('__execute')) score += 2;
  if (s.pack === 'automationPc_skills' || s.pack === 'automationPc_skills_2') score += 2;
  if (/listening_ports|established_connections|connections_summary|get_current_weather/i.test(s.tool_name)) {
    score -= 2;
  }
  return score;
}

async function buildSafeLiveSkillsPromptBlock(
  query: string
): Promise<{
  block: string;
  skillNames: string[];
  probedSkillNames: string[];
  probeDataMap: Record<string, unknown>;
}> {
  const q = query.trim();
  if (!q) return { block: '', skillNames: [], probedSkillNames: [], probeDataMap: {} };
  const routed = await Promise.race<PackRouteResult | null>([
    invoke<PackRouteResult>('pack_route_skills', { query: q, topK: 14 }).catch(() => null),
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 4000)),
  ]);
  if (!routed || !Array.isArray(routed.routed) || routed.routed.length === 0) {
    return { block: '', skillNames: [], probedSkillNames: [], probeDataMap: {} };
  }
  const safeCandidates = routed.routed.filter(isSafeLiveWebBridgeSkill);
  if (safeCandidates.length === 0) {
    return { block: '', skillNames: [], probedSkillNames: [], probeDataMap: {} };
  }

  // Deduplicate by pack + module_name so auto_skills and automationPc_skills don't erase each other,
  // and keep the richest tool per distinct module (preferring schema_execute / automationPc_skills).
  const byPackMod = new Map<string, PackRouteResult['routed'][number]>();
  for (const item of safeCandidates) {
    const key = `${item.pack}::${item.module_name || item.tool_name.split('__')[0]}`.toLowerCase();
    const prev = byPackMod.get(key);
    if (!prev || rankSkillRichness(item) > rankSkillRichness(prev)) {
      byPackMod.set(key, item);
    }
  }
  // If same module_name exists across packs (e.g. skill_system_monitor in auto_skills vs automationPc_skills),
  // keep the highest-ranked one per module_name.
  const byMod = new Map<string, PackRouteResult['routed'][number]>();
  for (const item of byPackMod.values()) {
    const modKey = (item.module_name || item.tool_name.split('__')[0] || item.tool_name).toLowerCase();
    const prev = byMod.get(modKey);
    if (!prev || rankSkillRichness(item) > rankSkillRichness(prev)) {
      byMod.set(modKey, item);
    }
  }
  const selectedSkills = Array.from(byMod.values()).slice(0, 4);

  const lines = selectedSkills.map((s) => {
    const paramSpec = (s.params || [])
      .slice(0, 6)
      .map((p) => {
        const req = p.required ? '*' : '';
        return p.enum_values && p.enum_values.length > 0
          ? `${p.name}${req}:[${p.enum_values.slice(0, 6).join('|')}]`
          : `${p.name}${req}:${p.param_type}`;
      })
      .join(', ');
    return `- "${s.tool_name}": ${s.description} | args: {${paramSpec}}`;
  });

  const sampleArgsList = selectedSkills.map((s) => ({
    skill: s,
    args: buildSmartSampleArgs(s),
  }));

  // Live-probe ALL selected module skills in parallel (12s timeout handles cold Python worker + psutil)
  const probeResults = await Promise.all(
    sampleArgsList.map(async ({ skill, args }) => {
      try {
        const probeRes = await Promise.race<{
          ok: boolean;
          data_json: string;
          error: string;
        } | null>([
          invoke<{ ok: boolean; data_json: string; error: string }>('pack_execute_skill', {
            toolName: skill.tool_name,
            argsJson: JSON.stringify(args),
          }).catch(() => null),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 12000)),
        ]);
        if (probeRes && probeRes.ok && probeRes.data_json) {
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
            return { toolName: skill.tool_name, args, parsedSample: null, jsonBlock: '' };
          }
          const compacted = JSON.stringify(compactJsonSample(parsedSample), null, 2).slice(0, 1400);
          return { toolName: skill.tool_name, args, parsedSample, jsonBlock: compacted };
        }
      } catch {
        // non-fatal
      }
      return { toolName: skill.tool_name, args, parsedSample: null, jsonBlock: '' };
    })
  );

  const probedSkillNames: string[] = [];
  const probeDataMap: Record<string, unknown> = {};
  const probeSections: string[] = [];
  for (const pr of probeResults) {
    if (pr.jsonBlock) {
      probedSkillNames.push(pr.toolName);
      if (pr.parsedSample !== null) {
        probeDataMap[pr.toolName] = pr.parsedSample;
      }
      probeSections.push(
        `LIVE PROBE OUTPUT THỰC TẾ CỦA "${pr.toolName}" với args ${JSON.stringify(pr.args)} (BẮT BUỘC đọc ĐÚNG 100% tên trường JSON trong res.data dưới đây):`,
        '```json',
        pr.jsonBlock,
        '```'
      );
    }
  }

  const exampleCalls = sampleArgsList
    .map(
      ({ skill, args }) =>
        `const res_${skill.tool_name.split('__')[0].replace(/[^a-zA-Z0-9]/g, '')} = await window.DuckSkills.run(${JSON.stringify(skill.tool_name)}, ${JSON.stringify(args)});`
    )
    .join(' ');

  const block = [
    '',
    'SAFE LIVE SKILLS (hệ thống đã nối sẵn HTTP bridge `window.DuckSkills.run` vào TẤT CẢ các skill Python thật sau, VÀ `window.DuckSkills.fetchJson(url)` proxy HTTPS không lỗi CORS — BẮT BUỘC gọi ĐẦY ĐỦ tất cả các skill được liệt kê dưới đây để lấy dữ liệu thật, hiển thị rõ lỗi `res.error` nếu mạng lỗi, TUYỆT ĐỐI không chỉ nối 1 phần rồi bỏ phần còn lại dùng số giả):',
    ...lines,
    `Ví dụ gọi trong JS: ${exampleCalls}`,
    ...probeSections,
  ].join('\n');
  return {
    block,
    skillNames: selectedSkills.map((s) => s.tool_name),
    probedSkillNames,
    probeDataMap,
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
    } catch {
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

  async function runConfirmedLiveWebAppBuild(
    reqPrompt: string,
    opts?: { fromWeb?: boolean }
  ) {
    const cleanReq = reqPrompt.trim();
    if (!cleanReq) return;
    if (deps.isBusy()) {
      deps.speak('[CHỜ CHÚT] Duck AI đang xử lý tác vụ trước, vui lòng đợi xong nhé...');
      return;
    }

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
        detail: { text: `[XÁC NHẬN TẠO WEB] ${cleanReq}` },
      })
    );

    let liveSkillsCtx: {
      block: string;
      skillNames: string[];
      probeDataMap: Record<string, unknown>;
    } = { block: '', skillNames: [], probeDataMap: {} };

    try {
      clearSpeechMessage();
      setBubbleThinkingState(true, '[LIVE WEB 1/4] Đang thiết kế kiến trúc giao diện & state...');
      deps.emitTurnStatus('WEB_BUILD', 'Bước 1/4: Architect đang thiết kế UI & logic tương tác...');
      fireAnimationTrigger('event', 'ai_thinking', 'enter');

      liveSkillsCtx = await buildSafeLiveSkillsPromptBlock(cleanReq);
      const liveSkillAppendix = liveSkillsCtx.block ? `\n${liveSkillsCtx.block}` : '';

      let extractedHtml = '';
      let lastRawReply = '';
      let usedEngine: 'Gemini' | 'Local' = useGemini ? 'Gemini' : 'Local';
      let lastIssues: string[] = [];

      for (let attempt = 1; attempt <= 2; attempt++) {
        deps.beginStreamAttempt();
        lastWebBuildPhaseChars = 0;

        if (attempt === 2) {
          const reasonText =
            lastIssues.length > 0
              ? `AI đang tự sửa ${lastIssues.length} lỗi: ${lastIssues[0].slice(0, 60)}`
              : 'Yêu cầu xuất đầy đủ khối HTML5 hoàn chỉnh';
          deps.emitTurnStatus('WEB_VERIFY', `Bước 2/4 (Tự kiểm định): ${reasonText}...`);
          setBubbleThinkingState(true, `[LIVE WEB 2/4] ${reasonText}...`);
        }

        const promptMsgs: OllamaMessage[] =
          attempt === 1
            ? [
                {
                  role: 'user',
                  content: `Hãy thiết kế và viết mã nguồn Web App hoàn chỉnh, thẩm mỹ cao và logic đầy đủ cho yêu cầu:\n${cleanReq}${liveSkillAppendix}`,
                },
              ]
            : [
                {
                  role: 'user',
                  content: `Hãy thiết kế và viết mã nguồn Web App hoàn chỉnh cho yêu cầu:\n${cleanReq}${liveSkillAppendix}`,
                },
                {
                  role: 'assistant',
                  content: (extractedHtml || lastRawReply).slice(0, 9500),
                },
                {
                  role: 'user',
                  content:
                    lastIssues.length > 0
                      ? `Bộ kiểm định code vừa phát hiện các vấn đề sau:\n- ${lastIssues.join('\n- ')}\nHãy sửa TRIỆT ĐỂ mọi lỗi trên và xuất lại TOÀN BỘ khối HTML5 hoàn chỉnh (không cắt bớt, không emoji, dùng window.DuckAppDB).`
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
            1024,
            16384
          ),
          95000,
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

      deps.emitTurnStatus('WEB_PUBLISH', 'Bước 3/4: Đang nạp DuckAppDB & khởi chạy Web Server...');
      setBubbleThinkingState(true, '[LIVE WEB 3/4] Đang khởi chạy server & lưu database...');

      const metaFields = parseLiveWebHeaderFields(lastRawReply, cleanReq);
      const rec = await publishOrFallbackLiveApp(extractedHtml, metaFields);
      lastActiveLiveWebApp = rec;

      deps.emitTurnStatus('WEB_HATCH', 'Bước 4/4: Vịt đang đẻ quả trứng & mở Web App chạy thật!');
      appState.velY = -7;
      appState.triggerSquash(0.84, 1.18);
      appState.setState('JUMPING');
      appState.setExpression('happy', 3.4);
      spawnParticles(appState.posX, appState.posY - 45, 18, 0x38bdf8);
      playSuccessChimeSound();

      window.dispatchEvent(
        new CustomEvent('duck-hatch-web-egg', {
          detail: { app: rec, autoOpen: true },
        })
      );

      const checkSummary =
        lastIssues.length === 0
          ? 'JS Syntax Check: PASS'
          : `Cảnh báo kiểm định (${lastIssues.length}): ${lastIssues[0]}`;
      const urlInfo = rec.url.startsWith('blob:')
        ? 'Chạy trực tiếp trên RAM (restart tauri dev để lưu đĩa vĩnh viễn + mở qua LAN)'
        : `URL: ${rec.url}${rec.lan_url ? ` | LAN: ${rec.lan_url}` : ''}`;
      const finalMsg = `[LIVE WEB APP] Đã dựng & chạy thật "${rec.title}" (${urlInfo} | ${checkSummary}). Bạn có thể sửa tiếp hoặc tải code .html ngay trong cửa sổ Web App.`;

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
                {
                  tool: 'create_live_web_app',
                  pack: 'live_web',
                  module_name: 'live_web_apps',
                  args: {
                    title: rec.title,
                    chars: extractedHtml.length,
                    syntax_ok: lastIssues.length === 0,
                  },
                  ok: lastIssues.length === 0,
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
      const liveSkillsCtx = await buildSafeLiveSkillsPromptBlock(`${appRec.title} ${cleanInst}`);
      const liveSkillAppendix = liveSkillsCtx.block ? `\n${liveSkillsCtx.block}` : '';
      const errorSection = runtimeError
        ? `\n\nLỖI RUNTIME CẦN SỬA TRIỆT ĐỂ:\n${runtimeError}`
        : '';
      const baseUserMsg = `Ứng dụng hiện tại (${appRec.title}):\n\`\`\`html\n${currentHtml.slice(
        0,
        16000
      )}\n\`\`\`\n\nYÊU CẦU NÂNG CẤP / SỬA LỖI:${errorSection}\n${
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

          const patchUserMsg = `Ứng dụng hiện tại (${appRec.title}):\n\`\`\`html\n${currentHtml.slice(
            0,
            24000
          )}\n\`\`\`\n\nYÊU CẦU:${errorSection}\n${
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
              512,
              6144
            ),
            60000,
            `vá Web App "${appRec.title}"`,
            myTurnId
          );
          deps.endStreamAttempt();
          const patchReply = patchRes.reply || '';
          const blocks = parseSearchReplaceBlocks(patchReply);

          if (blocks.length > 0) {
            const r = applySearchReplaceBlocks(currentHtml, blocks);
            if (r.ok && validateGeneratedWebAppHtml(r.html, liveSkillsCtx.skillNames).ok) {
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
              }
            }
          } else {
            const maybeFull = extractHtmlBlockFromReply(patchReply);
            if (maybeFull && validateGeneratedWebAppHtml(maybeFull, liveSkillsCtx.skillNames).ok) {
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
              1024,
              16384
            ),
            95000,
            `sửa Web App "${appRec.title}" (${attempt}/2)`,
            myTurnId
          );
          deps.endStreamAttempt();
          usedEngine = res.engine;
          lastRawReply = res.reply || '';

          nextHtml = extractHtmlBlockFromReply(lastRawReply);
          if (!nextHtml) {
            lastIssues = ['Chưa thấy thẻ <!DOCTYPE html> / <html> hoàn chỉnh sau khi sửa.'];
            continue;
          }

          const check = validateGeneratedWebAppHtml(nextHtml, liveSkillsCtx.skillNames);
          lastIssues = check.issues;
          if (check.ok) {
            const smoke = await smokeTestWebAppInHiddenIframe(
              nextHtml,
              liveSkillsCtx.probeDataMap
            );
            if (smoke.ok) {
              break;
            }
            lastIssues = smoke.errors.map((e) => `Lỗi chạy thực tế (Smoke Test): ${e}`);
          }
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
      const updatedRec = await publishOrFallbackLiveApp(nextHtml, metaFields, appRec);
      lastActiveLiveWebApp = updatedRec;

      const modeLabel = mode === 'patch' ? 'Patch nhanh' : 'Viết lại toàn bộ';
      const statusMsg = runtimeError
        ? `[SELF-HEAL PASS] Đã tự sửa lỗi (${modeLabel}) và nạp lại ứng dụng!`
        : `[ĐÃ CẬP NHẬT] Đã nâng cấp "${updatedRec.title}" (${modeLabel} | giữ nguyên dữ liệu đã lưu)!`;

      playSuccessChimeSound();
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
        const finalMsg = `[LIVE WEB UPDATED] Đã nâng cấp "${updatedRec.title}" (Chế độ: ${modeLabel} | ${checkSummary} | giữ nguyên dữ liệu đã lưu). Cửa sổ Web App và Trứng đã được nạp lại phiên bản mới!`;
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

  function approvePendingLiveWebApp(explicitPrompt?: string) {
    const req = (explicitPrompt || pendingLiveWebAppPrompt || '').trim();
    const fromWeb = Boolean(pendingLiveWebAppFromWeb || pendingLiveWebAppRefine?.fromWeb);
    pendingLiveWebAppPrompt = null;
    pendingLiveWebAppFromWeb = false;
    pendingLiveWebAppRefine = null;
    hideSuggestionButtons();
    if (req) {
      void runConfirmedLiveWebAppBuild(req, { fromWeb });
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
      void runLiveWebAppRefine(targetApp, inst, undefined, {
        fromChatSession: true,
        fromWeb,
      });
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

  window.addEventListener('duck-refine-live-web-app', (ev: Event) => {
    const det = (
      ev as CustomEvent<{
        app?: LiveWebAppRecord;
        instruction?: string;
        runtimeError?: string;
      }>
    ).detail;
    if (det?.app) {
      void runLiveWebAppRefine(det.app, det.instruction || '', det.runtimeError);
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
    runConfirmedLiveWebAppBuild,
    runLiveWebAppRefine,
    approvePendingLiveWebApp,
    cancelPendingLiveWebApp,
    approvePendingLiveWebAppRefine,
    cancelPendingLiveWebAppRefine,
  };
}
