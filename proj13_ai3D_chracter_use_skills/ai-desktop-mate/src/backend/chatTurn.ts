import type { RouterToolCall, OllamaMessage } from '../core/types';
import { isQuestionOrMetaDiscussion } from './commandParsers';
import type { ToolCallItem } from './assistantPrompts';

interface TurnInputs {
  hasPinnedFiles: boolean;
  hasUserImages: boolean;
  wantLiveWebApp: boolean;
}

// Match complete questions only. Schedules, time zones and compound requests
// still need the normal assistant and may require tools.
export function localClockReply(text: string, inputs: TurnInputs, now = new Date()): string | undefined {
  if (inputs.hasPinnedFiles || inputs.hasUserImages || inputs.wantLiveWebApp) return;
  const q = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd')
    .trim().replace(/\s+/g, ' ').replace(/[?!.]+$/, '').trim()
    .replace(/^(?:cho (?:toi|minh) (?:hoi|biet)|duck oi|vit oi)[, ]+/, '')
    .replace(/(?: (?:roi|vay|nhi|the|a|nhe|ha|ban|duck|vit))+$/, '');
  if (/^(?:(?:bay gio|gio|hien tai|luc nay) (?:la )?)?may gio(?: may phut)?$/.test(q)) {
    const time = [now.getHours(), now.getMinutes()].map(n => String(n).padStart(2, '0')).join(':');
    return 'Bây giờ là ' + time + '.';
  }
  const match = /^(?:(hom qua|hom nay|nay|ngay mai|mai) (?:la )?)?(thu may|thu gi|ngay (?:may|bao nhieu|thang nam nao)|bao nhieu tay)(?: (hom qua|hom nay|nay|ngay mai|mai))?$/.exec(q);
  if (!match || (match[1] && match[3])) return;
  const when = match[1] || match[3] || 'hom nay';
  const offset = when === 'hom qua' ? -1 : when.endsWith('mai') ? 1 : 0;
  const date = new Date(now);
  date.setDate(date.getDate() + offset);
  const day = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'][date.getDay()];
  const prefix = ['Hôm qua', 'Hôm nay', 'Ngày mai'][offset + 1];
  const answer = match[2].startsWith('thu ') ? day : 'ngày ' + date.toLocaleDateString('vi-VN');
  return prefix + ' là ' + answer + '.';
}

// Only standalone social messages qualify. Follow-ups, attachments and commands
// must keep access to history, retrieval and the normal tool policy.
export function planChatTurn(text: string, inputs: TurnInputs) {
  const query = text.trim().normalize('NFC').replace(/\s+/g, ' ');
  const deep = inputs.hasPinnedFiles || inputs.wantLiveWebApp || query.length > 180 ||
    /phân tích sâu|tạo skill|viết code|refactor|kiến trúc|so sánh chi tiết|báo cáo tổng hợp|pipeline/i.test(query);
  const casual = !deep && !inputs.hasUserImages &&
    /^(?:xin chào|xin chao|chào|chao|hello|hi|hey|cảm ơn|cam on|thank you|thanks|tạm biệt|bye|bạn khỏe không|bạn khoẻ không|bạn là ai)(?: (?:duck|vịt|bạn|nhé|nha|ơi|ai))*[.!?,\s]*$/i.test(query);
  // Route by required capabilities, not isolated substrings ("ram" in
  // "programming", "gia" in "giai thich"). Keep explicit actions, personal
  // data, live facts, attachments and ambiguous continuations tool-capable.
  const norm = query.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  const operational = /\b(?:mo(?! ta\b)|bat|tat|chay|gui|goi|doc|xuat|nhap|luu|xoa|sua|cai dat|dat lich|nhac|kiem tra|tim|tra cuu|lay|dang nhap|ve bieu do|chup|quet|phat|tai xuong|open|run|search|fetch|send|save|delete|check)\b/;
  const resources = /\b(?:tep|file|thu muc|clipboard|man hinh|cua so|desktop|zalo|gmail|mail|excel|csv|pdf|git|mcp|tools?|skills?|lich hen|ghi chu|danh ba|may toi|cua toi|cua minh|ban nho|bo nho|du lieu cua|tai khoan|on my|my files?)\b/;
  const live = /\b(?:hom nay|hom qua|ngay mai|hien tai|bay gio|luc nay|moi nhat|thoi tiet|tin tuc|ti gia|ty gia|gia vang|gia co phieu|lich(?! su\b)|doanh thu|today|tomorrow|latest|current|weather|news|real time)\b/;
  const needsMarketData = /(?:^|\s)(?:giá|giá cả|tỷ giá|price|prices)(?:\s|$)/i.test(query) || /^gia\s/.test(norm);
  const external = inputs.hasUserImages || needsMarketData || live.test(norm) || resources.test(norm) ||
    /(?:https?:\/\/|[a-z]:\\|@(?:local|gemini|9router)\b)/.test(norm);
  const task = operational.test(norm) || /(?:^|\s)vẽ\s/i.test(query) || /\b(?:tao|chart|bieu do|dashboard|phu kien|web app|app web|dat hen)\b/.test(norm);
  const explanatory = isQuestionOrMetaDiscussion(query) ||
    /^(?:what|how|why|explain|define|compare|tell me about|dinh nghia|dich|viet|ke|tom tat|mo ta|giai|tinh|phan biet|cho vi du|hay giai thich|ai la)\b/.test(norm) ||
    /[?？]$/.test(query) || /^[\d ()+*/^%,.=-]+$/.test(query);
  const usesHardware = /\b(?:ram|cpu|gpu|port|pin)\b/.test(norm) && !/\b(?:la gi|khac gi|nguyen ly|what is)\b/.test(norm);
  const tools = external || task || usesHardware;
  const answerOnly = casual || (!deep && !tools && explanatory);
  return {
    mode: casual ? 'casual' : deep ? 'deep' : answerOnly ? 'answer' : tools ? 'tools' : 'standard',
    casual,
    answerOnly,
    deep,
    topK: answerOnly ? 0 : deep || tools || query.length >= 48 ? 6 : 3,
    maxSteps: answerOnly ? 1 : deep ? 6 : 5,
    maxTokens: casual ? 256 : inputs.wantLiveWebApp ? 8192 : deep ? 4096 : 2048,
  } as const;
}

// After several tool rounds, slicing the last six messages would drop the actual
// request and leave only observations. Keep the request and two complete rounds.
export function localAgentMessages(messages: OllamaMessage[], requestIndex?: number) {
  if (requestIndex !== undefined && requestIndex >= 0 && requestIndex < messages.length - 6) {
    return [messages[requestIndex], ...messages.slice(-4)];
  }
  return messages.slice(-6);
}

export function toolTarget(call: ToolCallItem): string {
  return call.tool === 'pack_skill'
    ? String(call.params.tool || call.params.name || call.params.id || '').trim()
    : call.tool;
}

// Pipeline steps are sent together to the worker. Check every step before
// dispatch so a denied operation cannot run via a batch wrapper.
export function approvalTargets(name: string, args: Record<string, unknown>) {
  if (name !== 'pack_pipeline' || !Array.isArray(args.steps)) return [{ name, args }];
  return args.steps.map((step: Record<string, unknown>) => {
    const name = String(step?.tool || step?.name || '').trim();
    const args = typeof step?.args_json === 'string' ? { args_json: step.args_json }
      : step?.args && typeof step.args === 'object' ? step.args as Record<string, unknown> : {};
    return { name, args };
  });
}

export function argumentKey(args: Record<string, unknown>): string {
  return JSON.stringify(args, (_, value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const obj = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(obj).sort().map(key => [key, obj[key]]));
  });
}

// Providers can emit the same call as a native function and a text tag.
// Normalize both representations before comparing, preserving pipeline order.
export function mergeToolCalls(
  native: RouterToolCall[],
  tags: ToolCallItem[],
  routed: ReadonlySet<string>
): ToolCallItem[] {
  const calls: ToolCallItem[] = [];
  const nativeKeys = new Set<string>();
  let previousKey = '';
  const add = (name: string, params: Record<string, unknown>, fromNative: boolean) => {
    const directSkill = routed.has(name) || (fromNative && name.includes('__'));
    const call: ToolCallItem = directSkill
      ? { tool: 'pack_skill', params: { tool: name, args: params } }
      : { tool: name, params };
    const key = call.tool === 'pack_skill'
      ? JSON.stringify(['pack_skill', toolTarget(call), argumentKey(call.params.args ?? {})])
      : JSON.stringify([call.tool, argumentKey(params)]);
    if (key === previousKey || (!fromNative && nativeKeys.has(key))) return;
    if (fromNative) nativeKeys.add(key);
    calls.push(call);
    previousKey = key;
  };
  for (const call of native) add(call.name, call.args ?? {}, true);
  for (const call of tags) add(call.tool, call.params ?? {}, false);
  return calls;
}

// A handled request may have failed. Discovery, opening the skill editor and
// rejected requests are never proof of a completed action.
export class TurnEvidence {
  started = false;
  denied = false;
  private readonly successes = new Set<string>();
  private readonly failures = new Map<string, number>();

  record(name: string, ok: boolean, step: number) {
    this.started = true;
    if (name === 'discover_tools' || name === 'forge_tool') return;
    if (ok) {
      this.successes.add(name);
      // Parallel calls to the same tool can finish in either order. Only a
      // subsequent round can resolve a failure from an earlier round.
      if ((this.failures.get(name) ?? step) < step) this.failures.delete(name);
    } else {
      this.failures.set(name, step);
    }
  }

  get hasSuccess() { return this.successes.size > 0; }
  get canConfirm() { return !this.denied && this.hasSuccess && this.failures.size === 0; }
  get canRetryMissingAction() {
    return !this.denied && !this.hasSuccess && this.failures.size === 0;
  }
}
