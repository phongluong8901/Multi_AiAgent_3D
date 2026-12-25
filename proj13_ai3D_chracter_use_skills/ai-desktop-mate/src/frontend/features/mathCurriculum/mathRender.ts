/**
 * Offline Textbook LaTeX-to-HTML Math Renderer for Master Math 3D.
 * Uses a recursive balanced-brace parser so nested fractions, roots, vectors,
 * limits, integrals, and superscripts/subscripts render crisply with zero raw TeX or broken entities.
 * Strictly zero emojis.
 */

function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const SYMBOL_MAP: Record<string, string> = {
  pi: '&pi;',
  alpha: '&alpha;',
  beta: '&beta;',
  gamma: '&gamma;',
  theta: '&theta;',
  phi: '&phi;',
  varphi: '&varphi;',
  Delta: '&Delta;',
  delta: '&delta;',
  Lambda: '&Lambda;',
  lambda: '&lambda;',
  tau: '&tau;',
  sigma: '&sigma;',
  Sigma: '&Sigma;',
  omega: '&omega;',
  Omega: '&Omega;',
  mu: '&mu;',
  rho: '&rho;',
  eta: '&eta;',
  varepsilon: '&epsilon;',
  epsilon: '&epsilon;',
  Gamma: '&Gamma;',
  Phi: '&Phi;',
  Psi: '&Psi;',
  psi: '&psi;',
  zeta: '&zeta;',
  Theta: '&Theta;',
  Pi: '&Pi;',
  land: '&and;',
  lor: '&or;',
  succ: '&#8827;',
  prec: '&#8826;',
  partial: '&part;',
  nabla: '&nabla;',
  emptyset: '&empty;',
  varnothing: '&empty;',
  subset: '&sub;',
  subseteq: '&sube;',
  supset: '&sup;',
  supseteq: '&supe;',
  cong: '&cong;',
  simeq: '&#8771;',
  propto: '&prop;',
  infty: '&infin;',
  times: '&times;',
  div: '&divide;',
  cdot: '&middot;',
  pm: '&plusmn;',
  mp: '&#8723;',
  oplus: '&oplus;',
  le: '&le;',
  leq: '&le;',
  ge: '&ge;',
  geq: '&ge;',
  ne: '&ne;',
  neq: '&ne;',
  approx: '&approx;',
  equiv: '&equiv;',
  Rightarrow: '&rArr;',
  implies: '&rArr;',
  impliedby: '&lArr;',
  Leftarrow: '&lArr;',
  Leftrightarrow: '&hArr;',
  iff: '&hArr;',
  rightarrow: '&rarr;',
  longrightarrow: '&rarr;',
  longleftrightarrow: '&harr;',
  leftrightarrow: '&harr;',
  prime: '&#8242;',
  bigcup: '&#8899;',
  bigcap: '&#8898;',
  uparrow: '&uarr;',
  downarrow: '&darr;',
  searrow: '&#8600;',
  nearrow: '&#8599;',
  iint: '&#8748;',
  iiint: '&#8749;',
  oint: '&#8750;',
  barwedge: '&#8892;',
  longmapsto: '&#10236;',
  mapsto: '&#8614;',
  ell: '&#8467;',
  not: '&#824;',
  to: '&rarr;',
  leftarrow: '&larr;',
  forall: '&forall;',
  exists: '&exist;',
  in: '&isin;',
  notin: '&notin;',
  perp: '&perp;',
  parallel: '//',
  sim: '&sim;',
  setminus: '&#8726;',
  cup: '&cup;',
  cap: '&cap;',
  triangle: '&#9651;',
  angle: '&ang;',
  degree: '&deg;',
  circ: '&deg;',
  lceil: '&lceil;',
  rceil: '&rceil;',
  lfloor: '&lfloor;',
  rfloor: '&rfloor;',
  mid: '|',
  nmid: '&#8740;',
  dots: '&hellip;',
  ldots: '&hellip;',
  cdots: '&ctdot;',
  quad: '&ensp;',
  qquad: '&emsp;',
  ' ': '&nbsp;',
  ',': '&thinsp;',
  ':': '&thinsp;',
  ';': '&ensp;',
  '!': '',
  '%': '%',
  '{': '{',
  '}': '}',
  '|': '&#8214;',
  '\\': '<br/>',
};

const UPRIGHT_OPS = new Set([
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'arcsin',
  'arccos',
  'arctan',
  'arccot',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'ln',
  'lg',
  'gcd',
  'lcm',
  'max',
  'min',
  'sup',
  'inf',
  'mod',
  'det',
  'deg',
  'arg',
  'Var',
  'Cov',
  'rank',
  'tr',
  'diag',
  'dim',
  'ker',
  'argmin',
  'argmax',
]);

const BIG_OPS: Record<string, string> = {
  sum: '&Sigma;',
  prod: '&Pi;',
  int: '&int;',
  lim: '<span class="mm-op">lim</span>',
};

const BB_MAP: Record<string, string> = {
  R: '&#8477;',
  N: '&#8469;',
  Z: '&#8484;',
  Q: '&#8474;',
  C: '&#8450;',
  E: '&#120124;',
  F: '&#120125;',
  P: '&#8473;',
};

function skipSpaces(s: string, pos: number): number {
  while (pos < s.length && (s[pos] === ' ' || s[pos] === '\t' || s[pos] === '\n')) {
    pos++;
  }
  return pos;
}

function readArg(s: string, pos: number): { content: string; next: number } {
  const p = skipSpaces(s, pos);
  if (p >= s.length) return { content: '', next: p };
  if (s[p] === '{') {
    let depth = 1;
    let i = p + 1;
    while (i < s.length && depth > 0) {
      if (s[i] === '\\' && i + 1 < s.length) {
        i += 2;
        continue;
      }
      if (s[i] === '{') depth++;
      else if (s[i] === '}') depth--;
      i++;
    }
    return { content: s.slice(p + 1, Math.max(p + 1, i - 1)), next: i };
  }
  if (s[p] === '\\') {
    let i = p + 1;
    if (i < s.length && /[a-zA-Z]/.test(s[i])) {
      while (i < s.length && /[a-zA-Z]/.test(s[i])) i++;
    } else if (i < s.length) {
      i++;
    }
    return { content: s.slice(p, i), next: i };
  }
  return { content: s[p], next: p + 1 };
}

function readBracketOpt(s: string, pos: number): { opt: string | null; next: number } {
  const p = skipSpaces(s, pos);
  if (p >= s.length || s[p] !== '[') return { opt: null, next: pos };
  let depth = 1;
  let i = p + 1;
  while (i < s.length && depth > 0) {
    if (s[i] === '[') depth++;
    else if (s[i] === ']') depth--;
    i++;
  }
  return { opt: s.slice(p + 1, Math.max(p + 1, i - 1)), next: i };
}

function parseScriptGroup(
  s: string,
  pos: number
): { sub: string | null; sup: string | null; next: number } {
  let cur = pos;
  let sub: string | null = null;
  let sup: string | null = null;
  for (let pass = 0; pass < 2; pass++) {
    const p = skipSpaces(s, cur);
    if (p < s.length && s[p] === '_' && sub === null) {
      const arg = readArg(s, p + 1);
      sub = arg.content;
      cur = arg.next;
    } else if (p < s.length && s[p] === '^' && sup === null) {
      const arg = readArg(s, p + 1);
      sup = arg.content;
      cur = arg.next;
    } else {
      break;
    }
  }
  return { sub, sup, next: cur };
}

function parseTeXInner(s: string): string {
  let out = '';
  let i = 0;

  while (i < s.length) {
    const ch = s[i];

    if (ch === '\\') {
      let j = i + 1;
      let cmd = '';
      if (j < s.length && /[a-zA-Z]/.test(s[j])) {
        while (j < s.length && /[a-zA-Z]/.test(s[j])) j++;
        cmd = s.slice(i + 1, j);
      } else if (j < s.length) {
        cmd = s[j];
        j++;
      }

      if (
        cmd === 'big' ||
        cmd === 'Big' ||
        cmd === 'bigg' ||
        cmd === 'Bigg' ||
        cmd === 'displaystyle' ||
        cmd === 'textstyle'
      ) {
        i = j;
        continue;
      }

      if (cmd === 'bmod') {
        out += ' <span class="mm-op">mod</span> ';
        i = j;
        continue;
      }

      if (cmd === 'underbrace') {
        const body = readArg(s, j);
        const scripts = parseScriptGroup(s, body.next);
        const noteHtml = scripts.sub
          ? `<span class="mm-ub-note">${parseTeXInner(scripts.sub)}</span>`
          : '';
        out += `<span class="mm-underbrace"><span class="mm-ub-body">${parseTeXInner(body.content)}</span>${noteHtml}</span>`;
        i = scripts.next;
        continue;
      }

      if (cmd === 'begin') {
        const env = readArg(s, j);
        const envName = env.content.trim();
        const endToken = `\\end{${envName}}`;
        const endIdx = s.indexOf(endToken, env.next);
        if (endIdx >= 0) {
          const inner = s.slice(env.next, endIdx);
          if (envName === 'cases') {
            const rows = inner
              .split('\\\\')
              .map((r) => {
                const cols = r.split('&').map((c) => parseTeXInner(c.trim()));
                return `<span>${cols.join('&emsp;')}</span>`;
              })
              .join('');
            out += `<span class="mm-cases"><span class="mm-cases-brace">{</span><span class="mm-cases-rows">${rows}</span></span>`;
          } else if (envName === 'pmatrix' || envName === 'bmatrix') {
            const lBr = envName === 'bmatrix' ? '[' : '(';
            const rBr = envName === 'bmatrix' ? ']' : ')';
            const rows = inner
              .split('\\\\')
              .map((r) => {
                const cols = r.split('&').map((c) => parseTeXInner(c.trim()));
                return `<span>${cols.join('&emsp;')}</span>`;
              })
              .join('');
            out += `<span class="mm-cases"><span class="mm-cases-brace">${lBr}</span><span class="mm-cases-rows">${rows}</span><span class="mm-cases-brace">${rBr}</span></span>`;
          } else {
            out += parseTeXInner(inner);
          }
          i = endIdx + endToken.length;
          continue;
        }
      }

      if (cmd === 'left' || cmd === 'right') {
        const p = skipSpaces(s, j);
        if (p < s.length) {
          if (s[p] === '\\' && p + 1 < s.length) {
            const sym = s[p + 1];
            out += sym === '{' || sym === '}' || sym === '|' ? escapeHtmlText(sym) : '';
            i = p + 2;
          } else {
            const delim = s[p];
            out += delim === '.' ? '' : escapeHtmlText(delim);
            i = p + 1;
          }
        } else {
          i = j;
        }
        continue;
      }

      if (cmd === 'frac' || cmd === 'dfrac') {
        const num = readArg(s, j);
        const den = readArg(s, num.next);
        out += `<span class="mm-frac"><span>${parseTeXInner(num.content)}</span><span>${parseTeXInner(den.content)}</span></span>`;
        i = den.next;
        continue;
      }

      if (cmd === 'sqrt') {
        const opt = readBracketOpt(s, j);
        const body = readArg(s, opt.next);
        const idxHtml = opt.opt ? `<sup class="mm-sqrt-idx">${parseTeXInner(opt.opt)}</sup>` : '';
        out += `<span class="mm-sqrt">${idxHtml}<span class="mm-sqrt-rad">&radic;</span><span class="mm-sqrt-body">${parseTeXInner(body.content)}</span></span>`;
        i = body.next;
        continue;
      }

      if (cmd === 'vec' || cmd === 'overrightarrow') {
        const body = readArg(s, j);
        out += `<span class="mm-vec"><span class="mm-vec-arr">&rarr;</span><span>${parseTeXInner(body.content)}</span></span>`;
        i = body.next;
        continue;
      }

      if (cmd === 'widehat' || cmd === 'hat') {
        const body = readArg(s, j);
        out += `<span class="mm-hat">${parseTeXInner(body.content)}</span>`;
        i = body.next;
        continue;
      }

      if (cmd === 'overline' || cmd === 'bar') {
        const body = readArg(s, j);
        out += `<span class="mm-over">${parseTeXInner(body.content)}</span>`;
        i = body.next;
        continue;
      }

      if (cmd === 'text' || cmd === 'mathrm' || cmd === 'operatorname') {
        const body = readArg(s, j);
        out += `<span class="mm-text">${escapeHtmlText(body.content)}</span>`;
        i = body.next;
        continue;
      }

      if (cmd === 'mathbb') {
        const body = readArg(s, j);
        const key = body.content.trim();
        out += `<span class="mm-op">${BB_MAP[key] || escapeHtmlText(key)}</span>`;
        i = body.next;
        continue;
      }

      if (cmd === 'mathcal') {
        const body = readArg(s, j);
        out += `<span class="mm-op" style="font-style:italic;font-family:Georgia,serif;">${escapeHtmlText(body.content.trim())}</span>`;
        i = body.next;
        continue;
      }

      if (cmd === 'xrightarrow') {
        const body = readArg(s, j);
        out += `<span class="mm-op">&rarr;<sup>${parseTeXInner(body.content)}</sup></span>`;
        i = body.next;
        continue;
      }

      if (cmd === 'overset') {
        const top = readArg(s, j);
        const base = readArg(s, top.next);
        out += `<span class="mm-op">${parseTeXInner(base.content)}<sup>${parseTeXInner(top.content)}</sup></span>`;
        i = base.next;
        continue;
      }

      if (cmd === 'pmod') {
        const body = readArg(s, j);
        out += ` <span class="mm-op">(mod ${parseTeXInner(body.content)})</span>`;
        i = body.next;
        continue;
      }

      if (cmd === 'binom') {
        const top = readArg(s, j);
        const bot = readArg(s, top.next);
        out += `(<span class="mm-frac mm-binom"><span>${parseTeXInner(top.content)}</span><span>${parseTeXInner(bot.content)}</span></span>)`;
        i = bot.next;
        continue;
      }

      if (BIG_OPS[cmd]) {
        const scripts = parseScriptGroup(s, j);
        const hiHtml = scripts.sup
          ? `<span class="mm-bigop-hi">${parseTeXInner(scripts.sup)}</span>`
          : '';
        const loHtml = scripts.sub
          ? `<span class="mm-bigop-lo">${parseTeXInner(scripts.sub)}</span>`
          : '';
        out += `<span class="mm-bigop">${hiHtml}<span class="mm-bigop-sym">${BIG_OPS[cmd]}</span>${loHtml}</span>`;
        i = scripts.next;
        continue;
      }

      if (UPRIGHT_OPS.has(cmd)) {
        out += `<span class="mm-op">${cmd}</span>`;
        i = j;
        continue;
      }

      if (SYMBOL_MAP[cmd] !== undefined) {
        out += SYMBOL_MAP[cmd];
        i = j;
        continue;
      }

      // Unknown command fallback: render command name cleanly without backslash
      out += `<span class="mm-op">${escapeHtmlText(cmd)}</span>`;
      i = j;
      continue;
    }

    if (ch === '{') {
      const arg = readArg(s, i);
      out += parseTeXInner(arg.content);
      i = arg.next;
      continue;
    }

    if (ch === '^' || ch === '_') {
      const scripts = parseScriptGroup(s, i);
      if (scripts.sub !== null && scripts.sup !== null) {
        out += `<span class="mm-scripts"><sup>${parseTeXInner(scripts.sup)}</sup><sub>${parseTeXInner(scripts.sub)}</sub></span>`;
      } else if (scripts.sup !== null) {
        out += `<sup>${parseTeXInner(scripts.sup)}</sup>`;
      } else if (scripts.sub !== null) {
        out += `<sub>${parseTeXInner(scripts.sub)}</sub>`;
      }
      i = scripts.next;
      continue;
    }

    if (ch === '-') {
      out += '&minus;';
      i++;
      continue;
    }

    if (ch === '<') {
      out += '&lt;';
      i++;
      continue;
    }

    if (ch === '>') {
      out += '&gt;';
      i++;
      continue;
    }

    if (ch === '&') {
      out += '&amp;';
      i++;
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      out += `<var class="mm-var">${ch}</var>`;
      i++;
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

/** Render a standalone TeX math expression wrapped in textbook serif math styling. */
export function renderMathTeX(tex: string): string {
  return `<span class="mm-math">${parseTeXInner(tex)}</span>`;
}

/** Render prose containing `$...$` inline TeX math segments safely. */
export function renderInlineMath(text: string): string {
  const parts = text.split(/(\$[^$]+\$)/g);
  return parts
    .map((part) => {
      if (part.startsWith('$') && part.endsWith('$') && part.length >= 2) {
        return renderMathTeX(part.slice(1, -1));
      }
      return escapeHtmlText(part);
    })
    .join('');
}
