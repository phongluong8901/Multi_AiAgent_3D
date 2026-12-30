import type { RichTurnMeta } from './types';

export function toolSource(tool: string, pack = '') {
  if (pack === 'desktop') return 'Desktop';
  return /^mcp_/i.test(pack) || /^mcp_/i.test(tool) ? 'MCP' : 'Skill';
}

export function classifyIssue(error = '') {
  if (/model_decommissioned|decommissioned|deprecated|retired|no longer supported/i.test(error)) return 'model_retired';
  if (/model_not_found|does not exist|no access to (?:this )?model|model.*not available/i.test(error)) return 'model_unavailable';
  if (/rate_limit|resource_exhausted/i.test(error)) return 'rate_limit';
  if (/invalid_api_key|api_key_invalid|invalid api key/i.test(error)) return 'auth';
  if (/content_filter|safety|content_policy/i.test(error)) return 'policy';
  if (/denied|từ chối/i.test(error)) return 'denied';
  if (/context_length|context length|too many tokens/i.test(error)) return 'context_limit';
  if (/không trả về nội dung|chuỗi rỗng|body rỗng/i.test(error)) return 'empty_response';
  if (/invalid_request_error|unsupported|không phải JSON/i.test(error)) return 'bad_request';
  if (/user_aborted|cancelled/i.test(error)) return 'cancelled';
  if (/timeout|timed out|quá thời gian/i.test(error)) return 'timeout';
  if (/429|quota|rate limit/i.test(error)) return 'rate_limit';
  if (/401|403|unauthorized/i.test(error)) return 'auth';
  if (/\b5\d\d\b|service unavailable|overloaded/i.test(error)) return 'provider';
  if (/network|connect|winhttp|mạng/i.test(error)) return 'connection';
  if (/schema|missing|invalid|required|400|tham số/i.test(error)) return 'validation';
  if (/404|not found/i.test(error)) return 'not_found';
  return 'unknown';
}

// Share only structured timings, error classes and identifiers. Raw errors,
// tool arguments, paths and conversation content can contain private data.
function identifier(value = '') {
  return /^[\w.#:/() -]{1,110}$/.test(value) &&
    !/https?:|[a-z]:\/|sk-|AIza|bearer|token|key=|[a-z0-9_-]{40}/i.test(value) ? value : '[hidden]';
}

// On failover the router emits timings in seconds, with the raw
// provider error. Only retain the error class, never the provider text.
export function routerFailure(status: string) {
  const failed = /^(.+?) lỗi \((\d+(?:\.\d+)?)s: ([\s\S]*?)\) -> (?:xoay endpoint|dừng)/.exec(status);
  if (!failed) return;
  return { endpoint: identifier(failed[1]), ms: Math.round(Number(failed[2]) * 1000), error: classifyIssue(failed[3]) };
}

export function chatLog(meta: RichTurnMeta) {
  return JSON.stringify({
    format: 'duck-chat-v1', engine: identifier(meta.engine), mode: meta.route_mode,
    total_ms: meta.elapsed_ms, context_ms: meta.context_ms, first_token_ms: meta.first_token_ms ?? null,
    stream_chunks: meta.stream_chunks, transport: meta.transport ? identifier(meta.transport) : null, model_steps: meta.model_steps,
    attempts: meta.attempts, failure: meta.failure_kind, candidates: meta.routed_tools?.length,
    router_attempts: meta.router_attempts?.map(a => ({
      endpoint: identifier(a.endpoint), ms: a.ms, error: a.error && identifier(a.error),
    })),
    tools: (meta.trace ?? []).map(t => ({
      source: toolSource(t.tool, t.pack), name: identifier(t.tool), pack: identifier(t.pack),
      ok: t.ok, ms: t.elapsed_ms, error: t.ok ? undefined : classifyIssue(t.error),
    })),
  }, null, 2);
}
