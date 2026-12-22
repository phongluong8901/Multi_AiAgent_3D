/**
 * Visual Grammar Formula Block Renderer for Duck English Coach Studio.
 * Transforms raw grammar strings like:
 *   "(+) S + V(s/es)  |  (-) S + do/does + not + V-bare  |  (?) Do/Does + S + V-bare?"
 * into clean multi-row, color-coded slot blocks with Vietnamese micro-labels
 * and a lesson-aware symbol glossary.
 * Strictly zero emojis.
 */

export type FormulaDisplayMode = 'blocks' | 'compact';

export type FormulaSlotRole =
  | 'subj'
  | 'aux'
  | 'neg'
  | 'verb'
  | 'obj'
  | 'kw'
  | 'ipa'
  | 'neutral';

export interface GlossaryItem {
  code: string;
  meaningVi: string;
  role: FormulaSlotRole;
}

interface ParsedBranch {
  badge?: { text: string; tone: 'pos' | 'neg' | 'q' | 'tag' };
  body: string;
}

interface SlotInfo {
  main: string;
  parenNote?: string;
  subVi?: string;
  role: FormulaSlotRole;
  optional: boolean;
}

function escHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Split a string by a delimiter regex ONLY at parenthesis/bracket depth 0.
 */
function splitTopLevel(input: string, sepRe: RegExp): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(' || ch === '[') {
      depth++;
      continue;
    }
    if (ch === ')' || ch === ']') {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0) {
      sepRe.lastIndex = i;
      const m = sepRe.exec(input);
      if (m && m.index === i) {
        parts.push(input.slice(start, i));
        i += m[0].length - 1;
        start = i + 1;
      }
    }
  }
  parts.push(input.slice(start));
  return parts.map((s) => s.trim()).filter(Boolean);
}

/**
 * Split raw structure string into visual rows (branches) on `||`, `|`, or `HOẶC`.
 */
function splitFormulaBranches(raw: string): ParsedBranch[] {
  const rawParts = splitTopLevel(raw.trim(), /\s*(?:\|\||\||HOẶC)\s*/gy);
  return rawParts.map((part) => {
    const trimmed = part.trim();

    // (+) Affirmative
    if (/^\(\+\)\s*/.test(trimmed)) {
      return {
        badge: { text: 'Khẳng định', tone: 'pos' },
        body: trimmed.replace(/^\(\+\)\s*/, ''),
      };
    }
    // (-) Negative
    if (/^\(-\)\s*/.test(trimmed)) {
      return {
        badge: { text: 'Phủ định', tone: 'neg' },
        body: trimmed.replace(/^\(-\)\s*/, ''),
      };
    }
    // (?) Question
    if (/^\(\?\)\s*/.test(trimmed)) {
      return {
        badge: { text: 'Nghi vấn', tone: 'q' },
        body: trimmed.replace(/^\(\?\)\s*/, ''),
      };
    }
    // Conditional types: L0:, L1:, L2:, L3:
    const condMatch = trimmed.match(/^(L[0-3]):\s*(.+)$/i);
    if (condMatch) {
      return {
        badge: { text: `Loại ${condMatch[1].slice(1)}`, tone: 'tag' },
        body: condMatch[2].trim(),
      };
    }
    // Tense shortcuts: HT:, QK:, TL:
    const timeMatch = trimmed.match(/^(HT|QK|TL):\s*(.+)$/);
    if (timeMatch) {
      const map: Record<string, string> = {
        HT: 'Hiện tại',
        QK: 'Quá khứ',
        TL: 'Tương lai',
      };
      return {
        badge: { text: map[timeMatch[1]] || timeMatch[1], tone: 'tag' },
        body: timeMatch[2].trim(),
      };
    }
    // Numbered items: 1) ..., 2) ...
    const numMatch = trimmed.match(/^([1-9])\)\s*(.+)$/);
    if (numMatch) {
      return {
        badge: { text: `Dạng ${numMatch[1]}`, tone: 'tag' },
        body: numMatch[2].trim(),
      };
    }
    // Named prefix with colon (short label before ":", e.g. "SV:", "SVO:", "Đếm được (số nhiều):")
    const colonMatch = trimmed.match(/^([^:+|]{2,28}):\s+(.+)$/);
    if (colonMatch) {
      return {
        badge: { text: colonMatch[1].trim(), tone: 'tag' },
        body: colonMatch[2].trim(),
      };
    }

    return { body: trimmed };
  });
}

type OpKind = 'plus' | 'arrow' | 'equiv' | 'eq' | 'vs' | 'comma';

interface ExprPiece {
  kind: 'slot' | 'op';
  text: string;
  opKind?: OpKind;
}

/**
 * Tokenize a single branch expression into slots & visual connectors.
 */
function tokenizeExpression(expr: string): ExprPiece[] {
  // Handle bullet lists like "pose a threat • bridge the gap • ..."
  if (expr.includes('•')) {
    return expr
      .split('•')
      .map((s) => s.trim())
      .filter(Boolean)
      .flatMap((chunk, idx) =>
        idx === 0
          ? [{ kind: 'slot' as const, text: chunk }]
          : [
              { kind: 'op' as const, text: '•', opKind: 'comma' as const },
              { kind: 'slot' as const, text: chunk },
            ]
      );
  }

  const pieces: ExprPiece[] = [];
  const opRe =
    /(?:\s+(?:==>|<=>|->|vs)\s+|\s+[+=]\s+|,\s+(?=(?:S[12]?\b|the\b|but\b|HTĐ|QKĐ|QKTD|QKHT|TLĐ|TLHT|Aux\b|If\b)))/gy;

  let depth = 0;
  let start = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '(' || ch === '[') {
      depth++;
      continue;
    }
    if (ch === ')' || ch === ']') {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0) {
      opRe.lastIndex = i;
      const m = opRe.exec(expr);
      if (m && m.index === i) {
        const left = expr.slice(start, i).trim();
        if (left) pieces.push({ kind: 'slot', text: left });
        const rawOp = m[0].trim();
        let opKind: OpKind = 'plus';
        let label = rawOp;
        if (rawOp === '+') {
          opKind = 'plus';
          label = '+';
        } else if (rawOp === '->' || rawOp === '==>') {
          opKind = 'arrow';
          label = '→';
        } else if (rawOp === '<=>') {
          opKind = 'equiv';
          label = '⇔';
        } else if (rawOp === '=') {
          opKind = 'eq';
          label = '=';
        } else if (rawOp.toLowerCase() === 'vs') {
          opKind = 'vs';
          label = 'vs';
        } else if (rawOp === ',') {
          opKind = 'comma';
          label = ',';
        }
        pieces.push({ kind: 'op', text: label, opKind });
        i += m[0].length - 1;
        start = i + 1;
      }
    }
  }
  const tail = expr.slice(start).trim();
  if (tail) pieces.push({ kind: 'slot', text: tail });

  return pieces;
}

function classifySlot(rawToken: string): SlotInfo {
  let token = rawToken.trim();
  let optional = false;

  // Whole token wrapped in parentheses -> optional slot, e.g. "(Place)", "(by O)", "(not)", "(Question Word)"
  if (/^\([^()]+\)$/.test(token) && !/^\(\+\)|^\(-\)|^\(\?\)/.test(token)) {
    optional = true;
    token = token.slice(1, -1).trim();
    if (token.startsWith('+ ')) {
      token = token.slice(2).trim();
    }
  }

  // Extract trailing parenthetical explanation when main token is short, e.g. "S (tân ngữ gốc)", "BE (chia theo thì)"
  let main = token;
  let parenNote: string | undefined;
  const trailingParen = token.match(/^(.+?)\s*\(([^()]+)\)\s*([?!.,]*)$/);
  if (trailingParen) {
    const candidateMain = (trailingParen[1].trim() + (trailingParen[3] || '')).trim();
    const inside = trailingParen[2].trim();
    // Keep V(s/es), V(ít), V(nhiều), N(ít), N(nhiều), Adj(ngắn) intact in main or extract cleanly
    if (
      !/^(s\/es|ed|es|s|ít|nhiều|ngắn|dài|nguyên thể)$/i.test(inside) &&
      candidateMain.length >= 1 &&
      candidateMain.length <= 28
    ) {
      main = candidateMain;
      parenNote = inside;
    }
  }

  const clean = main.replace(/[?!.,]+$/g, '').trim();
  const lower = clean.toLowerCase();

  // 1. IPA Phonetics
  if (/^\/[^/]+\/$/.test(clean) || /^\/[^/]+\/\s/.test(clean)) {
    return { main, parenNote, role: 'ipa', subVi: 'Âm IPA', optional };
  }

  // 2. Negation
  if (
    /^(not|n't|never|no|none|neither|nor|neither\/nor|hardly\/scarcely|no sooner|not only|rarely|seldom|little|under no circumstances|in order not to|so as not to)$/i.test(
      clean
    ) ||
    /^(didn't|don't|doesn't|won't|hadn't|can't|couldn't|shouldn't|wouldn't|mustn't|needn't)\b/i.test(
      clean
    ) ||
    /\bnot\b/i.test(clean) && clean.length <= 18
  ) {
    return {
      main,
      parenNote,
      role: 'neg',
      subVi: lower === 'not' || lower === "n't" ? 'Phủ định' : 'Từ phủ định',
      optional,
    };
  }

  // 3. Subject
  if (/^S[12]?$/.test(clean) || /^subject(\s+pronoun)?$/i.test(clean)) {
    const subVi =
      clean === 'S1'
        ? 'Chủ ngữ 1'
        : clean === 'S2'
        ? 'Chủ ngữ 2'
        : 'Chủ ngữ';
    return { main, parenNote, role: 'subj', subVi, optional };
  }

  // 4. Auxiliaries, To Be & Modals
  if (
    /^(aux|auxiliary|modal|be|being|been|am\/is\/are|was\/were|am\/is\/are\/was\/were|do\/does|did|have\/has|had|will|would|could|should|can|may|might|must|going to|am\/is\/are going to|used to|be\/get used to|have \/ get|get|would rather|will\/can\/may|would\/could|can\/will\/may|could\/would\/might|must \/ can't \/ may \/ might \/ should \/ needn't|be \/ aux|have\/has\/had)$/i.test(
      clean
    ) ||
    /^(am\/is\/are|was\/were|do\/does|have\/has|will|would|could|should|can|must|modal|aux)\b/i.test(
      clean
    ) &&
      !/\s+V/.test(clean)
  ) {
    let subVi = 'Trợ ĐT';
    if (/^(be|am\/is\/are|was\/were|am\/is\/are\/was\/were)$/i.test(clean)) subVi = 'Động từ Be';
    else if (lower === 'being') subVi = 'Đang được';
    else if (lower === 'been') subVi = 'Đã được';
    else if (/modal|must|should|would|could|can|may|might/i.test(clean)) subVi = 'ĐT khuyết thiếu';
    else if (/used to/i.test(clean)) subVi = 'Đã từng / Quen';
    else if (/going to/i.test(clean)) subVi = 'Dự định sẽ';
    return { main, parenNote, role: 'aux', subVi, optional };
  }

  // 5. Verbs (Main verbs & forms)
  if (
    /^V(\b|\(|-|0|1|2|3)/i.test(clean) ||
    /^(to V0?|to be V3|to have V3|having V3|main verb|linking verb|be \/ linking verbs)/i.test(
      clean
    ) ||
    /\b(V-bare|V-ing|V3\/ed|V2\/ed|V0|V1|V2|V3|to V)\b/.test(clean)
  ) {
    let subVi = 'Động từ';
    if (/V-bare|\bV0\b/i.test(clean) && !/\bto\b/i.test(clean)) subVi = 'ĐT nguyên mẫu';
    else if (/to\s+have\s+V3/i.test(clean)) subVi = 'to have + V3 (trước đó)';
    else if (/to\s+be\s+V3/i.test(clean)) subVi = 'to be + V3 (bị động)';
    else if (/\bto\s+V/i.test(clean)) subVi = 'to + Nguyên mẫu';
    else if (/V-ing/i.test(clean)) subVi = 'ĐT đuôi -ing';
    else if (/V3\/ed|\bV3\b/i.test(clean)) subVi = 'Quá khứ PT (V3/ed)';
    else if (/V2\/ed|V2\/were|\bV2\b/i.test(clean)) subVi = 'ĐT quá khứ (V2)';
    else if (/V\(s\/es\)/i.test(clean)) subVi = 'ĐT hiện tại (s/es)';
    else if (/V\(ít\)/i.test(clean)) subVi = 'ĐT số ít';
    else if (/V\(nhiều\)/i.test(clean)) subVi = 'ĐT số nhiều';
    else if (/V\(lùi thì\)/i.test(clean)) subVi = 'ĐT lùi 1 thì';
    else if (/linking/i.test(clean)) subVi = 'Động từ nối';
    return { main, parenNote, role: 'verb', subVi, optional };
  }

  // 6. Objects, Nouns, Adjectives, Adverbs, Tense Labels & Sentence Constituents
  if (
    /^(O|Object|Object Pronoun|N|N1|N2|Ns|Noun|Noun1|Noun2|Adj|Adjective|Adv|Adverb|Adj\/Adv|Adj\/Noun|Adjective \/ Noun|Noun \/ Adjective|Noun \/ V-ing|N\/V-ing|Manner|Place|Time|Clause|sb|sth|something|Pronoun|Particle|Preposition|Determiner|Comparative|Superlative|Possessive Adj|Possessive Pronoun|Nominalized Noun|HTĐ|QKĐ|QKTD|QKHT|TLĐ|TLHT|HTHT|Người|Vật)$/i.test(
      clean
    ) ||
    /^(N\(|Adj|Adv|Noun|by O|by sb|for sb|of sb|of \+|the N|\[)/i.test(clean)
  ) {
    const viMap: Record<string, string> = {
      o: 'Tân ngữ',
      object: 'Tân ngữ',
      'object pronoun': 'Đại từ tân ngữ',
      n: 'Danh từ',
      n1: 'Danh từ 1',
      n2: 'Danh từ 2',
      ns: 'Danh từ số nhiều',
      noun: 'Danh từ',
      adj: 'Tính từ',
      adjective: 'Tính từ',
      adv: 'Trạng từ',
      adverb: 'Trạng từ',
      'adj/adv': 'Tính / Trạng từ',
      manner: 'Cách thức',
      place: 'Nơi chốn',
      time: 'Thời gian',
      clause: 'Mệnh đề (S + V)',
      sb: 'Ai đó',
      sth: 'Cái gì đó',
      something: 'Cái gì đó',
      pronoun: 'Đại từ',
      particle: 'Tiểu từ',
      preposition: 'Giới từ',
      determiner: 'Từ hạn định',
      comparative: 'So sánh hơn',
      superlative: 'So sánh nhất',
      htđ: 'Hiện tại đơn',
      qkđ: 'Quá khứ đơn',
      qktd: 'Quá khứ tiếp diễn',
      qkht: 'Quá khứ hoàn thành',
      tlđ: 'Tương lai đơn',
      tlht: 'Tương lai hoàn thành',
      htht: 'Hiện tại hoàn thành',
    };
    let subVi = viMap[lower];
    if (!subVi) {
      if (/^by\b/i.test(clean)) subVi = 'Bởi tác nhân';
      else if (/^for\b/i.test(clean)) subVi = 'Cho ai';
      else if (/^of\b/i.test(clean)) subVi = 'Của ai';
      else if (/^N\(ít\)/i.test(clean)) subVi = 'Danh từ số ít';
      else if (/^N\(nhiều\)/i.test(clean)) subVi = 'Danh từ số nhiều';
      else if (/^Adj\/Adv ngắn/i.test(clean)) subVi = 'Tính/Trạng từ ngắn';
      else if (/^Adj\/Adv dài/i.test(clean)) subVi = 'Tính/Trạng từ dài';
      else if (/^\[/.test(clean)) subVi = 'Trọng tâm câu';
    }
    return { main, parenNote, role: 'obj', subVi, optional };
  }

  // 7. Grammar Keywords, Conjunctions, Prepositions & Question Words
  if (
    /^(If|Unless|When|While|Whereas|Although|Though|Even though|Despite|In spite of|Notwithstanding|Albeit|Because|Since|As|so|such|that|too|enough|than|the|a|an|a\/an|Ø|by|for|of|to|in|on|at|from|with|who|whom|which|whose|where|why|whether|wish|since|until|as soon as|by the time|in case|in case of|so that|in order that|in order to|so as to|It is|It's high time|It is \/ was|Question Word|Wh-word|What|How|either|both|another|other|the other|others|the others|each|every|the same|more\/less|the most\/least|-er|-est|-ly|-s|-es|-ies|-ves)$/i.test(
      clean
    ) ||
    /^(Although|Because|Despite|Question Word|Wh-word|It is|What|How|AT|ON|IN)\b/i.test(clean)
  ) {
    let subVi = 'Từ khóa';
    if (/^(Question Word|Wh-word|What|How|who|whom|which|whose|where|why)$/i.test(clean)) {
      subVi = 'Từ hỏi / Quan hệ';
    } else if (/^(If|Unless|When|While|Whereas|Although|Though|Even though|Because|Since|As|until|as soon as|by the time|in case|so that|in order that)$/i.test(clean)) {
      subVi = 'Liên từ';
    } else if (/^(AT|ON|IN|by|for|of|to|from|with|Despite|In spite of)$/i.test(clean)) {
      subVi = 'Giới từ';
    } else if (/^(a|an|a\/an|the|Ø)$/i.test(clean)) {
      subVi = 'Mạo từ';
    } else if (/^(-er|-est|-ly|-s|-es|-ies|-ves)$/i.test(clean)) {
      subVi = 'Hậu tố';
    }
    return { main, parenNote, role: 'kw', subVi, optional };
  }

  // Fallback: neutral descriptive phrase
  return { main, parenNote, role: 'neutral', optional };
}

/**
 * Render a single grammar formula string into Visual Color Blocks (or clean Compact rows).
 */
export function renderVisualFormulaHtml(
  structure: string,
  options: {
    mode?: FormulaDisplayMode;
    showViLabels?: boolean;
    inlineMini?: boolean;
  } = {}
): string {
  const mode = options.mode ?? 'blocks';
  const showViLabels = options.showViLabels ?? true;
  const inlineMini = options.inlineMini ?? false;
  const branches = splitFormulaBranches(structure);

  if (mode === 'compact') {
    const rows = branches
      .map((b) => {
        const badgeHtml = b.badge
          ? `<span class="eng-f-label tone-${b.badge.tone}"><span class="eng-f-dot"></span>${escHtml(b.badge.text)}</span>`
          : '';
        return `
          <div class="eng-f-compact-row">
            ${badgeHtml}
            <span class="eng-f-compact-text">${escHtml(b.body)}</span>
          </div>
        `;
      })
      .join('');
    return `<div class="eng-f-compact-wrap">${rows}</div>`;
  }

  const rowsHtml = branches
    .map((b) => {
      const pieces = tokenizeExpression(b.body);
      const badgeHtml = b.badge
        ? `<span class="eng-f-label tone-${b.badge.tone}"><span class="eng-f-dot"></span>${escHtml(b.badge.text)}</span>`
        : '';

      const tokensHtml = pieces
        .map((p) => {
          if (p.kind === 'op') {
            return `<span class="eng-f-op op-${p.opKind || 'plus'}">${escHtml(p.text)}</span>`;
          }
          const info = classifySlot(p.text);
          // Restrained 2-tone visual emphasis: highlight ONLY the grammar core (verb/aux/kw/ipa) & negation; keep S/O/N calm neutral
          const emphasisCls =
            info.role === 'neg'
              ? 'is-neg'
              : info.role === 'verb' || info.role === 'aux' || info.role === 'kw' || info.role === 'ipa'
              ? 'is-core'
              : 'is-base';
          const viText = info.parenNote || (showViLabels ? info.subVi : undefined);
          const titleAttr = viText ? ` title="${escHtml(`${info.main}: ${viText}`)}"` : '';
          const subHtml =
            !inlineMini && viText
              ? `<span class="eng-f-slot-vi">${escHtml(viText)}</span>`
              : '';
          return `
            <span class="eng-f-slot ${emphasisCls}${info.optional ? ' is-opt' : ''}"${titleAttr}>
              <span class="eng-f-slot-main">${escHtml(info.main)}</span>
              ${subHtml}
            </span>
          `;
        })
        .join('');

      return `
        <div class="eng-f-row${inlineMini ? ' is-mini' : ''}${b.badge ? ' has-label' : ''}">
          ${badgeHtml}
          <div class="eng-f-track">${tokensHtml}</div>
        </div>
      `;
    })
    .join('');

  return `<div class="eng-f-visual-wrap${inlineMini ? ' is-mini' : ''}">${rowsHtml}</div>`;
}

const SYMBOL_GLOSSARY_RULES: Array<{
  re: RegExp;
  item: GlossaryItem;
}> = [
  { re: /\bS[12]?\b/, item: { code: 'S', meaningVi: 'Chủ ngữ (I, you, he, she...)', role: 'subj' } },
  { re: /\bV-bare\b|\bV0\b/, item: { code: 'V0 / V-bare', meaningVi: 'Động từ nguyên mẫu không "to"', role: 'verb' } },
  { re: /V\(s\/es\)/, item: { code: 'V(s/es)', meaningVi: 'Động từ chia ngôi thứ 3 số ít', role: 'verb' } },
  { re: /\bV2(?:\/ed|\/were)?\b/, item: { code: 'V2/ed', meaningVi: 'Động từ quá khứ đơn (cột 2)', role: 'verb' } },
  { re: /\bV3(?:\/ed)?\b/, item: { code: 'V3/ed', meaningVi: 'Quá khứ phân từ (cột 3)', role: 'verb' } },
  { re: /\bV-ing\b/, item: { code: 'V-ing', meaningVi: 'Động từ thêm đuôi -ing', role: 'verb' } },
  { re: /\bAux\b|\bAuxiliary\b/i, item: { code: 'Aux', meaningVi: 'Trợ động từ (do/be/have/modal)', role: 'aux' } },
  { re: /\bModal\b/, item: { code: 'Modal', meaningVi: 'ĐT khuyết thiếu (can/must/should...)', role: 'aux' } },
  { re: /\bO\b/, item: { code: 'O', meaningVi: 'Tân ngữ (chịu tác động)', role: 'obj' } },
  { re: /\bAdj\b|\bADJ\b/, item: { code: 'Adj', meaningVi: 'Tính từ', role: 'obj' } },
  { re: /\bAdv\b|\bADV\b/, item: { code: 'Adv', meaningVi: 'Trạng từ', role: 'obj' } },
  { re: /\bN(?:s|1|2)?\b|\bNoun\b/, item: { code: 'N / Ns', meaningVi: 'Danh từ (Ns = số nhiều)', role: 'obj' } },
  { re: /\bsb\b|\bsth\b/, item: { code: 'sb / sth', meaningVi: 'ai đó (somebody) / cái gì đó', role: 'obj' } },
  { re: /\bHTĐ\b|\bQKĐ\b|\bQKHT\b|\bTLHT\b/, item: { code: 'HTĐ / QKĐ / QKHT', meaningVi: 'Hiện tại / Quá khứ / QK Hoàn thành', role: 'obj' } },
];

/**
 * Collect only the notation symbols that actually appear in the active lesson's formulas.
 */
export function buildLessonSymbolGlossaryHtml(structures: string[]): string {
  const joined = structures.join('  ');
  const hits: GlossaryItem[] = [];
  for (const rule of SYMBOL_GLOSSARY_RULES) {
    if (rule.re.test(joined)) {
      hits.push(rule.item);
    }
  }
  if (hits.length === 0) return '';
  const itemsHtml = hits
    .slice(0, 8)
    .map(
      (h) => `
        <span class="eng-f-gloss-item role-${h.role}">
          <strong>${escHtml(h.code)}</strong>
          <span>${escHtml(h.meaningVi)}</span>
        </span>
      `
    )
    .join('');

  return `
    <div class="eng-f-glossary-bar" aria-label="Bảng giải nghĩa ký hiệu công thức">
      <span class="eng-f-gloss-title">Ký hiệu:</span>
      <div class="eng-f-gloss-items">${itemsHtml}</div>
    </div>
  `;
}
