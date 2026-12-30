import type { RichTurnMeta } from './types';

export function toolSource(tool: string, pack = '') {
  if (pack === 'desktop') return 'Desktop';
  return /^mcp_/i.test(pack) || /^mcp_/i.test(tool) ? 'MCP' : 'Skill';
}

export function classifyIssue(error = '') {
  if (/denied|từ chối/i.test(error)) return 'denied';
  if (/user_aborted|cancelled/i.test(error)) return 'cancelled';
  if (/timeout|timed out|quá thời gian/i.test(error)) return 'timeout';
  if (/429|quota|rate limit/i.test(error)) return 'rate_limit';
  if (/401|403|unauthorized/i.test(error)) return 'auth';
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

export function chatLog(meta: RichTurnMeta) {
  return JSON.stringify({
    format: 'duck-chat-v1', engine: identifier(meta.engine), mode: meta.route_mode,
    total_ms: meta.elapsed_ms, context_ms: meta.context_ms, first_token_ms: meta.first_token_ms ?? null,
    stream_chunks: meta.stream_chunks, transport: identifier(meta.transport), model_steps: meta.model_steps,
    attempts: meta.attempts, failure: meta.failure_kind, candidates: meta.routed_tools?.length,
    tools: (meta.trace ?? []).map(t => ({
      source: toolSource(t.tool, t.pack), name: identifier(t.tool), pack: identifier(t.pack),
      ok: t.ok, ms: t.elapsed_ms, error: t.ok ? undefined : classifyIssue(t.error),
    })),
  }, null, 2);
}
