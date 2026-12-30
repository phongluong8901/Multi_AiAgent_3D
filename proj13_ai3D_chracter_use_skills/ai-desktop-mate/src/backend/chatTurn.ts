import type { RouterToolCall, OllamaMessage } from '../core/types';
import type { ToolCallItem } from './assistantPrompts';

interface TurnInputs {
  hasPinnedFiles: boolean;
  hasUserImages: boolean;
  wantLiveWebApp: boolean;
}

// Only standalone social messages qualify. Follow-ups, attachments and commands
// must keep access to history, retrieval and the normal tool policy.
export function planChatTurn(text: string, inputs: TurnInputs) {
  const query = text.trim().normalize('NFC').replace(/\s+/g, ' ');
  const deep = inputs.hasPinnedFiles || inputs.wantLiveWebApp || query.length > 180 ||
    /phân tích sâu|tạo skill|viết code|refactor|kiến trúc|so sánh chi tiết|báo cáo tổng hợp|pipeline/i.test(query);
  const casual = !deep && !inputs.hasUserImages &&
    /^(?:xin chào|xin chao|chào|chao|hello|hi|hey|cảm ơn|cam on|thank you|thanks|tạm biệt|bye|bạn khỏe không|bạn khoẻ không|bạn là ai)(?: (?:duck|vịt|bạn|nhé|nha|ơi|ai))*[.!?,\s]*$/i.test(query);
  const tools = inputs.hasUserImages ||
    /vẽ|ve |chart|biểu đồ|bieu do|file|tệp|desktop|phân tích|phan tich|doanh thu|tìm|tim |mở|mo |gửi|gui |đọc|doc |tạo|tao |xuất|xuat |zalo|mail|excel|csv|pdf|code|git|ram|cpu|port|nhạc|nhac|thời tiết|thoi tiet|giá|gia |mấy giờ|may gio|hôm nay|hom nay|ngày mấy|ngay may|\b(?:mcp|tools?|skills?)\b/i.test(query);
  return {
    mode: casual ? 'casual' : deep ? 'deep' : tools ? 'tools' : 'standard',
    casual,
    deep,
    topK: casual ? 0 : deep || tools || query.length >= 48 ? 6 : 3,
    maxSteps: casual ? 1 : deep ? 6 : 5,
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
