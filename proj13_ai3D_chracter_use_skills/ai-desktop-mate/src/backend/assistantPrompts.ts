export interface ToolCallItem {
  tool: string;
  params: Record<string, any>;
}

function normalizeLooseJsonText(input: string): string {
  return input
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bFalse\b/g, 'false')
    .replace(/\bNone\b/g, 'null')
    .replace(/,\s*([}\]])/g, '$1');
}

function repairAndParseLooseJson(rawText: string): Record<string, any> | null {
  const cleaned = normalizeLooseJsonText(rawText).trim();
  if (!cleaned) return null;

  const tryCandidates = (src: string): Record<string, any> | null => {
    try {
      const parsed = JSON.parse(src);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  };

  const direct = tryCandidates(cleaned);
  if (direct) return direct;

  // Sửa key không có ngoặc kép, dấu nháy đơn -> nháy kép, trailing comma, và đóng ngoặc bị LLM cắt cụt
  let repaired = cleaned
    .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
    .replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, '"$1"')
    .replace(/,\s*([}\]])/g, '$1');

  let quoteCount = 0;
  let esc = false;
  for (let i = 0; i < repaired.length; i += 1) {
    const ch = repaired[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (ch === '\\') {
      esc = true;
      continue;
    }
    if (ch === '"') quoteCount += 1;
  }
  if (quoteCount % 2 === 1) repaired += '"';

  repaired = repaired.replace(/,\s*$/, '');
  let braceBalance = 0;
  let inString = false;
  esc = false;
  for (let i = 0; i < repaired.length; i += 1) {
    const ch = repaired[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (ch === '\\' && inString) {
      esc = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === '{') braceBalance += 1;
      else if (ch === '}') braceBalance -= 1;
    }
  }
  while (braceBalance > 0) {
    repaired += '}';
    braceBalance -= 1;
  }

  return tryCandidates(repaired);
}

function parseRelaxedJsonParams(rawParam: string): Record<string, any> {
  const trimmed = normalizeLooseJsonText(rawParam).trim();
  if (!trimmed) return {};

  if (trimmed.startsWith('{')) {
    const parsed = repairAndParseLooseJson(trimmed);
    if (parsed) return parsed;
  }

  const kvPairs: Record<string, any> = {};
  const unwrapped = trimmed.startsWith('(') && trimmed.endsWith(')')
    ? trimmed.slice(1, -1).trim()
    : trimmed;
  const kvRegex = /([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:=|:)\s*(?:"([^"]*)"|'([^']*)'|([^,})\s]+))/g;
  let m: RegExpExecArray | null;
  let matchedKv = false;
  while ((m = kvRegex.exec(unwrapped)) !== null) {
    matchedKv = true;
    const val = (m[2] ?? m[3] ?? m[4] ?? '').trim();
    const numVal = Number(val);
    kvPairs[m[1].toLowerCase()] =
      val !== '' && !Number.isNaN(numVal) && /^-?\d+(?:\.\d+)?$/.test(val)
        ? numVal
        : val === 'true'
          ? true
          : val === 'false'
            ? false
            : val;
  }
  if (matchedKv) {
    kvPairs.raw = trimmed;
    return kvPairs;
  }

  return { target: trimmed, path: trimmed, action: trimmed, type: trimmed, raw: trimmed };
}

function scanBalancedJsonEnd(text: string, braceStart: number): number {
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = braceStart; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function parseAiToolCalls(text: string): { cleanText: string; toolCalls: ToolCallItem[] } {
  const toolCalls: ToolCallItem[] = [];
  const removeSpans: Array<[number, number]> = [];

  const prefixRegex = /(?:\[|\*\*|\b)(?:TOOL|TOOL_CALL):([a-zA-Z0-9_]+):?/gi;
  let match: RegExpExecArray | null;
  while ((match = prefixRegex.exec(text)) !== null) {
    const start = match.index;
    const name = match[1].trim().toLowerCase();
    let cursor = prefixRegex.lastIndex;
    while (cursor < text.length && (text[cursor] === ' ' || text[cursor] === '\t')) {
      cursor++;
    }

    let rawParam = '';
    if (text[cursor] === '{') {
      const endBrace = scanBalancedJsonEnd(text, cursor);
      if (endBrace !== -1) {
        rawParam = text.slice(cursor, endBrace + 1);
        cursor = endBrace + 1;
      } else {
        const nl = text.indexOf('\n', cursor);
        const end = nl === -1 ? text.length : nl;
        rawParam = text.slice(cursor, end).replace(/(?:\]|\*\*)+$/g, '').trim();
        cursor = end;
      }
    } else {
      let end = cursor;
      while (end < text.length && text[end] !== '\n' && text[end] !== ']' && text[end] !== '*') {
        end++;
      }
      rawParam = text.slice(cursor, end).trim();
      cursor = end;
    }

    while (cursor < text.length && (text[cursor] === ' ' || text[cursor] === '\t')) {
      if (text[cursor + 1] === ']' || text.slice(cursor + 1, cursor + 3) === '**') {
        cursor++;
      } else {
        break;
      }
    }
    if (text[cursor] === ']') cursor++;
    else if (text.slice(cursor, cursor + 2) === '**') cursor += 2;

    const params = parseRelaxedJsonParams(rawParam);
    toolCalls.push({ tool: name, params });
    removeSpans.push([start, cursor]);
    prefixRegex.lastIndex = Math.max(prefixRegex.lastIndex, cursor);
  }

  let cleanText = '';
  let lastIdx = 0;
  for (const [s, e] of removeSpans) {
    if (s > lastIdx) cleanText += text.slice(lastIdx, s);
    lastIdx = Math.max(lastIdx, e);
  }
  cleanText += text.slice(lastIdx);
  cleanText = cleanText.trim();

  cleanText = cleanText.replace(/(?:Hãy|Bạn hãy|Vui lòng)?\s*(?:chèn|nhập|gửi|cung cấp)\s*thẻ\s*(?:này|tool|công cụ)?\s*(?:vào|cho tôi xem)?[:\s]*/gi, '').trim();

  const actionRegex = /\[(?:[A-Z_]+:)?ACTION:([^\]]+)\]/gi;
  while ((match = actionRegex.exec(text)) !== null) {
    const spec = match[1].trim();
    if (spec.toLowerCase().startsWith('open_file:')) {
      toolCalls.push({ tool: 'open_file', params: { path: spec.slice(10).trim() } });
    } else if (spec.toLowerCase().startsWith('open:')) {
      toolCalls.push({ tool: 'open_app', params: { target: spec.slice(5).trim() } });
    } else if (['push_left', 'push_right', 'shrink', 'expand', 'minimize', 'maximize', 'split_2', 'grid', 'cascade', 'center', 'climb', 'explore', 'interact'].includes(spec)) {
      toolCalls.push({ tool: 'control_window', params: { action: spec } });
    }
  }
  cleanText = cleanText.replace(actionRegex, '').trim();

  const extractToolObj = (obj: Record<string, any> | null) => {
    if (!obj) return;
    const rawName = obj.tool ?? obj.name ?? obj.function?.name;
    if (!rawName) return;
    const rawArgs = obj.params ?? obj.arguments ?? obj.args ?? obj.function?.arguments ?? {};
    const params =
      typeof rawArgs === 'string'
        ? parseRelaxedJsonParams(rawArgs)
        : rawArgs && typeof rawArgs === 'object'
          ? rawArgs
          : {};
    toolCalls.push({ tool: String(rawName).trim().toLowerCase(), params });
  };

  const xmlToolCallRegex = /<tool_call(?:\s+name=["']?([^"'>\s]+)["']?)?\s*>([\s\S]*?)<\/tool_call>/gi;
  while ((match = xmlToolCallRegex.exec(text)) !== null) {
    const attrName = match[1]?.trim().toLowerCase();
    const inner = match[2].trim();
    const parsedObj = repairAndParseLooseJson(inner);
    if (parsedObj && (parsedObj.tool || parsedObj.name || parsedObj.function?.name)) {
      extractToolObj(parsedObj);
    } else if (attrName) {
      toolCalls.push({ tool: attrName, params: parseRelaxedJsonParams(inner) });
    }
  }
  cleanText = cleanText.replace(xmlToolCallRegex, '').trim();

  const codeBlockRegex = /```(?:json|tool)?\s*(\{[\s\S]*?(?:"tool"|"name"|tool\s*:|name\s*:)[\s\S]*?\})\s*```/gi;
  while ((match = codeBlockRegex.exec(text)) !== null) {
    extractToolObj(repairAndParseLooseJson(match[1]));
  }
  cleanText = cleanText.replace(codeBlockRegex, '').trim();

  cleanText = cleanText.replace(/\n{3,}/g, '\n\n').trim();
  return { cleanText, toolCalls };
}
