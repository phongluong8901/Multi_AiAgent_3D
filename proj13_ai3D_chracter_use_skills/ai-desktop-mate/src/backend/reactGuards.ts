import { RouterToolDecl } from '../core/types';

interface JsonSchemaProp {
  type?: string;
  description?: string;
  enum?: unknown[];
}

function getSchemaProps(decl?: RouterToolDecl): {
  properties: Record<string, JsonSchemaProp>;
  required: string[];
} {
  if (!decl || !decl.parameters || typeof decl.parameters !== 'object') {
    return { properties: {}, required: [] };
  }
  const params = decl.parameters as {
    properties?: Record<string, JsonSchemaProp>;
    required?: unknown[];
  };
  const properties =
    params.properties && typeof params.properties === 'object' ? params.properties : {};
  const required = Array.isArray(params.required)
    ? params.required.map((r) => String(r))
    : [];
  return { properties, required };
}

/**
 * Repair common LLM tool-argument type mismatches (ported from proj11_AI_use_Skills):
 * - "true"/"false" -> boolean
 * - numeric strings -> integer/number
 * - JSON-encoded strings -> array/object
 * - trims accidental whitespace & drops undefined/null optional keys
 */
export function repairToolArgs(
  rawArgs: Record<string, unknown> | undefined | null,
  decl?: RouterToolDecl
): Record<string, unknown> {
  const src = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  const { properties } = getSchemaProps(decl);
  const out: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(src)) {
    if (v === undefined || v === null) continue;
    const spec = properties[k];
    const targetType = String(spec?.type || '').toLowerCase();

    if (typeof v === 'string') {
      const trimmed = v.trim();
      if (targetType === 'boolean') {
        const low = trimmed.toLowerCase();
        if (low === 'true' || low === '1' || low === 'yes') {
          out[k] = true;
          continue;
        }
        if (low === 'false' || low === '0' || low === 'no') {
          out[k] = false;
          continue;
        }
      } else if (targetType === 'integer' || targetType === 'number') {
        if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
          const n = Number(trimmed);
          if (Number.isFinite(n)) {
            out[k] = targetType === 'integer' ? Math.round(n) : n;
            continue;
          }
        }
      } else if (targetType === 'array' || targetType === 'object') {
        if (
          (targetType === 'array' && trimmed.startsWith('[')) ||
          (targetType === 'object' && trimmed.startsWith('{'))
        ) {
          try {
            out[k] = JSON.parse(trimmed);
            continue;
          } catch {
            // keep original string if not valid JSON
          }
        }
      }
      out[k] = trimmed;
      continue;
    }

    if (targetType === 'string' && (typeof v === 'number' || typeof v === 'boolean')) {
      out[k] = String(v);
      continue;
    }

    out[k] = v;
  }

  return out;
}

export function formatSchemaRepairHint(toolName: string, decl?: RouterToolDecl): string {
  const { properties, required } = getSchemaProps(decl);
  const keys = Object.keys(properties);
  if (keys.length === 0) {
    return `Tool "${toolName}" không có tham số chi tiết trong schema; hãy kiểm tra lại tên tool hoặc đổi sang tool khác.`;
  }
  const reqSet = new Set(required);
  const parts = keys.slice(0, 8).map((k) => {
    const spec = properties[k] || {};
    const ty = spec.type || 'string';
    const enumPart =
      Array.isArray(spec.enum) && spec.enum.length > 0
        ? ` enum=[${spec.enum.slice(0, 6).join('|')}]`
        : '';
    return `${k}${reqSet.has(k) ? '*' : ''}:${ty}${enumPart}`;
  });
  return `Schema ${toolName}: { ${parts.join(', ')} }`;
}

function normalizeErrorSignature(errText: string): string {
  return (errText || 'unknown_error')
    .toLowerCase()
    .replace(/\d+ms|\d+\.\d+s|\$mem_\d+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/**
 * Per-tool Circuit Breaker for ReAct loop:
 * - Blocks repeating the exact same (tool, args) pair after it already failed.
 * - Trips a tool after >= 2 identical failure signatures and injects its schema hint.
 */
export class ToolCircuitBreaker {
  private errorSigCounts = new Map<string, number>();
  private failedArgSigs = new Set<string>();
  private trippedTools = new Map<string, string>();

  checkBeforeRun(
    toolName: string,
    args: Record<string, unknown>,
    decl?: RouterToolDecl
  ): { blocked: boolean; reason?: string } {
    const key = toolName.toLowerCase().trim();
    if (!key) return { blocked: false };

    const tripErr = this.trippedTools.get(key);
    if (tripErr) {
      return {
        blocked: true,
        reason: `[CIRCUIT BREAKER] Tool "${toolName}" đã bị ngắt mạch sau lỗi lặp lại (${tripErr}). KHÔNG gọi lại tool này theo cách cũ. ${formatSchemaRepairHint(toolName, decl)} Hãy đổi tham số hoàn toàn khác hoặc dùng discover_tools tìm công cụ thay thế.`,
      };
    }

    const argSig = `${key}::${JSON.stringify(args || {})}`;
    if (this.failedArgSigs.has(argSig)) {
      return {
        blocked: true,
        reason: `[CIRCUIT BREAKER] Tham số y hệt cho "${toolName}" vừa thất bại ở bước trước. Hãy sửa tham số (${formatSchemaRepairHint(toolName, decl)}) hoặc chọn tool khác.`,
      };
    }

    return { blocked: false };
  }

  recordOutcome(
    toolName: string,
    args: Record<string, unknown>,
    ok: boolean,
    errorSummary?: string
  ): void {
    const key = toolName.toLowerCase().trim();
    if (!key) return;
    if (ok) {
      this.trippedTools.delete(key);
      return;
    }

    const argSig = `${key}::${JSON.stringify(args || {})}`;
    this.failedArgSigs.add(argSig);

    const errSig = normalizeErrorSignature(errorSummary || '');
    const countKey = `${key}::${errSig}`;
    const nextCount = (this.errorSigCounts.get(countKey) || 0) + 1;
    this.errorSigCounts.set(countKey, nextCount);
    if (nextCount >= 2) {
      this.trippedTools.set(key, errSig);
    }
  }
}

export function isParallelSafeTool(toolName: string, riskLevel?: string): boolean {
  const low = toolName.toLowerCase();
  if (
    low === 'discover_tools' ||
    low === 'weather' ||
    low === 'news' ||
    low === 'bitcoin' ||
    low === 'hardware' ||
    low === 'network' ||
    low === 'git_status'
  ) {
    return true;
  }
  if (low === 'pack_skill' || low === 'pack_pipeline' || low.includes('__')) {
    const rk = (riskLevel || '').toLowerCase();
    const mutatingName = /(?:delete|remove|kill|send|write|create|update|modify|exec|shell|shutdown|reboot|drop|trash|format_)/i.test(
      low
    );
    if (mutatingName) return false;
    return rk === 'low' || rk === 'safe' || (rk === '' && low.includes('__') && /(?:get_|list_|read_|search_|check_|fetch_|query_|info|status|stats)/i.test(low));
  }
  return false;
}
