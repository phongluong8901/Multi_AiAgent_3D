/**
 * Interactive Step-by-Step Math Solver Engine:
 * - Lazy-loads 4,400 pre-generated & mathematically verified problems from /math/math_problems_bank.json
 * - Infinite 0ms offline parametric generator across 22 templates (6 categories, 3 difficulty levels)
 * - Smart math answer comparator supporting integers, decimals, reduced/unreduced fractions (e.g. 3/4),
 *   expressions with pi/sqrt (e.g. 2*pi, sqrt(2)), and floating-point tolerance.
 * Strictly zero emojis.
 */

export type StepSolverCategory =
  | 'all'
  | 'algebra'
  | 'calculus'
  | 'geometry'
  | 'trig_log'
  | 'prob_comb'
  | 'linear_ai';

export type StepSolverDiff = 'all' | 'basic' | 'medium' | 'hard';

export interface MathSolverStep {
  label: string;
  placeholder: string;
  expected: string;
  numericValue: number;
  tolerance?: number;
  explain: string;
}

export interface MathStepProblem {
  id: string;
  category: Exclude<StepSolverCategory, 'all'>;
  difficulty: Exclude<StepSolverDiff, 'all'>;
  title: string;
  statement: string;
  steps: MathSolverStep[];
  hint1: string; // Formula / Theorem
  hint2: string; // First concrete step
  hint3: string; // Full worked solution
  linkedTopic?: string;
  isGenerated?: boolean;
}

export const STEP_SOLVER_CATEGORIES: Array<{ id: StepSolverCategory; label: string }> = [
  { id: 'all', label: 'Tất Cả Chuyên Đề' },
  { id: 'algebra', label: 'Đại Số & Phương Trình' },
  { id: 'calculus', label: 'Giải Tích & Tích Phân' },
  { id: 'geometry', label: 'Hình Học 2D / 3D' },
  { id: 'trig_log', label: 'Lượng Giác · Log · Cấp Số' },
  { id: 'prob_comb', label: 'Tổ Hợp & Xác Suất' },
  { id: 'linear_ai', label: 'Ma Trận · Vector · AI' },
];

let bankProblems: MathStepProblem[] | null = null;
let bankLoadPromise: Promise<number> | null = null;

export function preloadMathProblemsBank(): Promise<number> {
  if (bankProblems) return Promise.resolve(bankProblems.length);
  if (bankLoadPromise) return bankLoadPromise;

  bankLoadPromise = (async () => {
    try {
      const resp = await fetch('/math/math_problems_bank.json');
      if (!resp.ok) return 0;
      const parsed = (await resp.json()) as MathStepProblem[];
      bankProblems = Array.isArray(parsed) ? parsed : [];
      return bankProblems.length;
    } catch {
      bankProblems = [];
      return 0;
    }
  })();

  return bankLoadPromise;
}

export function getMathProblemsBankSync(): MathStepProblem[] {
  return bankProblems || [];
}

export function getMathProblemsBankCount(): number {
  return bankProblems ? bankProblems.length : 0;
}

/**
 * Evaluates user math input like "-3/4", "1.5", "2,5", "sqrt(2)", "1/2 + 1/3", etc.
 */
export function parseStepMathInput(raw: string): number | null {
  const cleaned = (raw || '')
    .trim()
    .replace(/,/g, '.')
    .replace(/\s+/g, '')
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/');
  if (!cleaned) return null;

  // Allow safe numeric / fraction / pi / sqrt expressions only
  const normalized = cleaned
    .replace(/pi/gi, String(Math.PI))
    .replace(/π/g, String(Math.PI))
    .replace(/sqrt\(([^()]+)\)/gi, 'Math.sqrt($1)');

  if (!/^[0-9+\-*/().Mathsqrt\s]+$/.test(normalized)) return null;
  if (/Math(?!\.sqrt)/.test(normalized)) return null;

  try {
    // eslint-disable-next-line no-new-func
    const val = Function(`"use strict"; return (${normalized});`)();
    return typeof val === 'number' && Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

export function checkStepAnswer(step: MathSolverStep, userRaw: string): boolean {
  const parsed = parseStepMathInput(userRaw);
  if (parsed === null) return false;
  const tol = step.tolerance ?? 1e-3;
  return Math.abs(parsed - step.numericValue) <= tol;
}

// ---------- Helpers for Exact Rational Formatting & Infinite Parametric Generation ----------

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function fmtFrac(num: number, den: number): { str: string; val: number } {
  if (den < 0) {
    num = -num;
    den = -den;
  }
  if (num === 0) return { str: '0', val: 0 };
  const g = gcd(num, den);
  const n = num / g;
  const d = den / g;
  return { str: d === 1 ? `${n}` : `${n}/${d}`, val: n / d };
}

function fmtSigned(coeff: number, variable = '', isFirst = false): string {
  if (coeff === 0) return '';
  const sign = coeff < 0 ? (isFirst ? '-' : ' - ') : isFirst ? '' : ' + ';
  const abs = Math.abs(coeff);
  const mag = variable && abs === 1 ? '' : String(abs);
  return `${sign}${mag}${variable}`;
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= Math.min(k, n - k); i++) {
    r = (r * (n - i + 1)) / i;
  }
  return Math.round(r);
}

const PYTHAGOREAN_TRIPLES: Array<[number, number, number]> = [
  [3, 4, 5],
  [5, 12, 13],
  [8, 15, 17],
  [7, 24, 25],
  [9, 40, 41],
  [20, 21, 29],
  [12, 35, 37],
];

type TemplateBuilder = (uid: string) => MathStepProblem;

interface TemplateDef {
  id: string;
  category: Exclude<StepSolverCategory, 'all'>;
  difficulty: Exclude<StepSolverDiff, 'all'>;
  build: TemplateBuilder;
}

const TEMPLATES: TemplateDef[] = [
  // 1. Linear Equation
  {
    id: 'linear_eq',
    category: 'algebra',
    difficulty: 'basic',
    build: (uid) => {
      const a = pick([-9, -7, -6, -5, -4, -3, -2, 2, 3, 4, 5, 6, 7, 8, 9]);
      const x = randInt(-12, 12);
      const b = randInt(-25, 25) || 3;
      const c = a * x + b;
      const rhs = c - b;
      return {
        id: uid,
        category: 'algebra',
        difficulty: 'basic',
        title: 'Giải phương trình bậc nhất một ẩn',
        statement: `Giải phương trình $${a}x ${b >= 0 ? `+ ${b}` : `- ${Math.abs(b)}`} = ${c}$ theo từng bước.`,
        steps: [
          {
            label: `Bước 1: Chuyển hằng số sang vế phải, tìm giá trị của $${a}x$`,
            placeholder: 'Nhập giá trị c - b',
            expected: String(rhs),
            numericValue: rhs,
            explain: `Ta có ${a}x = ${c} - (${b}) = ${rhs}.`,
          },
          {
            label: 'Bước 2: Chia cả hai vế cho hệ số a để tìm nghiệm $x$',
            placeholder: 'Nhập nghiệm x',
            expected: String(x),
            numericValue: x,
            explain: `x = ${rhs} / (${a}) = ${x}.`,
          },
        ],
        hint1: 'Công thức phương trình bậc nhất: $ax + b = c \\Rightarrow ax = c - b \\Rightarrow x = \\frac{c - b}{a}$.',
        hint2: `Chuyển ${b} sang vế phải đổi dấu: $${a}x = ${c} - (${b}) = ${rhs}$.`,
        hint3: `Ta có $${a}x = ${c} - (${b}) = ${rhs} \\Rightarrow x = \\frac{${rhs}}{${a}} = ${x}$.`,
        linkedTopic: 'linear',
        isGenerated: true,
      };
    },
  },
  // 2. Quadratic Equation
  {
    id: 'quad_eq',
    category: 'algebra',
    difficulty: 'basic',
    build: (uid) => {
      const a = pick([1, 1, 2, 3]);
      let r1 = randInt(-9, 7);
      let r2 = randInt(r1 + 1, 10);
      if (r1 === 0 && r2 === 0) r2 = 3;
      const b = -a * (r1 + r2);
      const c = a * r1 * r2;
      const delta = b * b - 4 * a * c;
      const eq = `${fmtSigned(a, 'x^2', true)}${fmtSigned(b, 'x')}${fmtSigned(c)} = 0`;
      return {
        id: uid,
        category: 'algebra',
        difficulty: 'basic',
        title: 'Giải phương trình bậc hai bằng biệt thức Delta',
        statement: `Giải phương trình bậc hai $${eq}$ với $x_1 < x_2$.`,
        steps: [
          {
            label: 'Bước 1: Tính biệt thức $\\Delta = b^2 - 4ac$',
            placeholder: 'Nhập giá trị Delta',
            expected: String(delta),
            numericValue: delta,
            explain: `$\\Delta = (${b})^2 - 4\\cdot${a}\\cdot(${c}) = ${delta}$.`,
          },
          {
            label: 'Bước 2: Tìm nghiệm nhỏ hơn $x_1 = \\frac{-b - \\sqrt{\\Delta}}{2a}$',
            placeholder: 'Nhập x1',
            expected: String(r1),
            numericValue: r1,
            explain: `$x_1 = \\frac{${-b} - ${Math.round(Math.sqrt(delta))}}{${2 * a}} = ${r1}$.`,
          },
          {
            label: 'Bước 3: Tìm nghiệm lớn hơn $x_2 = \\frac{-b + \\sqrt{\\Delta}}{2a}$',
            placeholder: 'Nhập x2',
            expected: String(r2),
            numericValue: r2,
            explain: `$x_2 = \\frac{${-b} + ${Math.round(Math.sqrt(delta))}}{${2 * a}} = ${r2}$.`,
          },
        ],
        hint1: 'Dùng công thức nghiệm: $\\Delta = b^2 - 4ac$, $x_{1,2} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}$.',
        hint2: `Xác định hệ số $a = ${a},\\ b = ${b},\\ c = ${c}$ rồi tính $\\Delta = ${b * b} - (${4 * a * c}) = ${delta}$.`,
        hint3: `$\\Delta = ${delta} > 0$, $\\sqrt{\\Delta} = ${Math.round(Math.sqrt(delta))}$. Suy ra $x_1 = ${r1}$ và $x_2 = ${r2}$.`,
        linkedTopic: 'quadratic',
        isGenerated: true,
      };
    },
  },
  // 3. Vieta Sum of Squares
  {
    id: 'vieta_sum_sq',
    category: 'algebra',
    difficulty: 'medium',
    build: (uid) => {
      const r1 = randInt(-8, 8);
      let r2 = randInt(-8, 8);
      if (r1 === r2) r2 += 2;
      const S = r1 + r2;
      const P = r1 * r2;
      const b = -S;
      const c = P;
      const sumSq = S * S - 2 * P;
      const eq = `x^2${fmtSigned(b, 'x')}${fmtSigned(c)} = 0`;
      return {
        id: uid,
        category: 'algebra',
        difficulty: 'medium',
        title: 'Ứng dụng hệ thức Vi-ét tính tổng bình phương nghiệm',
        statement: `Cho phương trình $${eq}$ có hai nghiệm $x_1, x_2$. Tính giá trị biểu thức $A = x_1^2 + x_2^2$.`,
        steps: [
          {
            label: 'Bước 1: Tính tổng hai nghiệm $S = x_1 + x_2 = -b/a$',
            placeholder: 'Nhập S',
            expected: String(S),
            numericValue: S,
            explain: `Theo Vi-ét: $S = -(${b}) = ${S}$.`,
          },
          {
            label: 'Bước 2: Tính tích hai nghiệm $P = x_1 x_2 = c/a$',
            placeholder: 'Nhập P',
            expected: String(P),
            numericValue: P,
            explain: `Theo Vi-ét: $P = ${P}$.`,
          },
          {
            label: 'Bước 3: Tính $A = x_1^2 + x_2^2 = S^2 - 2P$',
            placeholder: 'Nhập giá trị A',
            expected: String(sumSq),
            numericValue: sumSq,
            explain: `$A = (${S})^2 - 2\\cdot(${P}) = ${sumSq}$.`,
          },
        ],
        hint1: 'Hệ thức Vi-ét: $S = x_1 + x_2 = -\\frac{b}{a}$, $P = x_1 x_2 = \\frac{c}{a}$, và $x_1^2 + x_2^2 = S^2 - 2P$.',
        hint2: `Từ phương trình ta có $S = ${S}$ và $P = ${P}$.`,
        hint3: `$x_1^2 + x_2^2 = (x_1 + x_2)^2 - 2x_1 x_2 = (${S})^2 - 2(${P}) = ${S * S} - (${2 * P}) = ${sumSq}$.`,
        linkedTopic: 'quadratic',
        isGenerated: true,
      };
    },
  },
  // 4. 2x2 Linear System via Cramer
  {
    id: 'sys_2x2',
    category: 'algebra',
    difficulty: 'medium',
    build: (uid) => {
      let a1 = 1, b1 = 1, a2 = 2, b2 = 3, D = 1;
      for (let t = 0; t < 20; t++) {
        a1 = randInt(1, 6);
        b1 = pick([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5]);
        a2 = randInt(1, 6);
        b2 = pick([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5]);
        D = a1 * b2 - a2 * b1;
        if (D !== 0) break;
      }
      const x = randInt(-7, 7);
      const y = randInt(-7, 7);
      const c1 = a1 * x + b1 * y;
      const c2 = a2 * x + b2 * y;
      const eq1 = `${fmtSigned(a1, 'x', true)}${fmtSigned(b1, 'y')} = ${c1}`;
      const eq2 = `${fmtSigned(a2, 'x', true)}${fmtSigned(b2, 'y')} = ${c2}`;
      return {
        id: uid,
        category: 'algebra',
        difficulty: 'medium',
        title: 'Giải hệ phương trình bậc nhất 2 ẩn (Cramer / Thế)',
        statement: `Giải hệ phương trình: $(1)\\ ${eq1}$ và $(2)\\ ${eq2}$.`,
        steps: [
          {
            label: 'Bước 1: Tính định thức hệ số $D = a_1 b_2 - a_2 b_1$',
            placeholder: 'Nhập D',
            expected: String(D),
            numericValue: D,
            explain: `$D = ${a1}\\cdot(${b2}) - ${a2}\\cdot(${b1}) = ${D}$.`,
          },
          {
            label: 'Bước 2: Tìm nghiệm $x$',
            placeholder: 'Nhập x',
            expected: String(x),
            numericValue: x,
            explain: `$D_x = ${c1}\\cdot(${b2}) - ${c2}\\cdot(${b1}) = ${D * x} \\Rightarrow x = ${x}$.`,
          },
          {
            label: 'Bước 3: Tìm nghiệm $y$',
            placeholder: 'Nhập y',
            expected: String(y),
            numericValue: y,
            explain: `Thay $x = ${x}$ vào (1) thu được $y = ${y}$.`,
          },
        ],
        hint1: 'Định thức Cramer: $D = a_1 b_2 - a_2 b_1$, $D_x = c_1 b_2 - c_2 b_1$, $x = D_x / D$.',
        hint2: `Tính $D = ${a1}\\cdot(${b2}) - ${a2}\\cdot(${b1}) = ${D} \\neq 0$, hệ có nghiệm duy nhất.`,
        hint3: `$D = ${D}$, $D_x = ${D * x} \\Rightarrow x = ${x}$, $D_y = ${D * y} \\Rightarrow y = ${y}$.`,
        linkedTopic: 'linear',
        isGenerated: true,
      };
    },
  },
  // 5. Algebraic Identity Evaluation
  {
    id: 'identity_eval',
    category: 'algebra',
    difficulty: 'basic',
    build: (uid) => {
      const s = randInt(4, 15);
      const p = randInt(2, Math.floor((s * s) / 4));
      const sq = s * s - 2 * p;
      const cube = s * s * s - 3 * p * s;
      return {
        id: uid,
        category: 'algebra',
        difficulty: 'basic',
        title: 'Vận dụng hằng đẳng thức bậc 2 & bậc 3',
        statement: `Biết $a + b = ${s}$ và $ab = ${p}$. Tính lần lượt $M = a^2 + b^2$ và $N = a^3 + b^3$.`,
        steps: [
          {
            label: 'Bước 1: Tính $M = a^2 + b^2 = (a+b)^2 - 2ab$',
            placeholder: 'Nhập M',
            expected: String(sq),
            numericValue: sq,
            explain: `$M = ${s}^2 - 2\\cdot${p} = ${sq}$.`,
          },
          {
            label: 'Bước 2: Tính $N = a^3 + b^3 = (a+b)^3 - 3ab(a+b)$',
            placeholder: 'Nhập N',
            expected: String(cube),
            numericValue: cube,
            explain: `$N = ${s}^3 - 3\\cdot${p}\\cdot${s} = ${cube}$.`,
          },
        ],
        hint1: 'Hai HĐT mở rộng hay thi: $a^2 + b^2 = (a+b)^2 - 2ab$ và $a^3 + b^3 = (a+b)^3 - 3ab(a+b)$.',
        hint2: `Thay $a + b = ${s}, ab = ${p}$ vào $M = ${s * s} - ${2 * p} = ${sq}$.`,
        hint3: `$M = ${sq}$ và $N = ${s}^3 - 3\\cdot${p}\\cdot${s} = ${s * s * s} - ${3 * p * s} = ${cube}$.`,
        linkedTopic: 'identities',
        isGenerated: true,
      };
    },
  },
  // 6. Polynomial Derivative at Point
  {
    id: 'deriv_point',
    category: 'calculus',
    difficulty: 'basic',
    build: (uid) => {
      const a = randInt(1, 5);
      const b = pick([-6, -5, -4, -3, -2, 2, 3, 4, 5, 6]);
      const c = randInt(-9, 9) || 2;
      const d = randInt(-10, 10);
      const x0 = randInt(-3, 4);
      const fpX0 = 3 * a * x0 * x0 + 2 * b * x0 + c;
      const fppX0 = 6 * a * x0 + 2 * b;
      const fx = `${fmtSigned(a, 'x^3', true)}${fmtSigned(b, 'x^2')}${fmtSigned(c, 'x')}${fmtSigned(d)}`;
      return {
        id: uid,
        category: 'calculus',
        difficulty: 'basic',
        title: 'Tính đạo hàm cấp 1 và cấp 2 tại một điểm',
        statement: `Cho hàm số $f(x) = ${fx}$. Tính $f'(${x0})$ và $f''(${x0})$.`,
        steps: [
          {
            label: `Bước 1: Tính đạo hàm cấp 1 tại $x_0 = ${x0}$: tìm $f'(${x0})$`,
            placeholder: "Nhập f'(x0)",
            expected: String(fpX0),
            numericValue: fpX0,
            explain: `$f'(x) = ${3 * a}x^2 ${b >= 0 ? `+ ${2 * b}` : `- ${Math.abs(2 * b)}`}x ${c >= 0 ? `+ ${c}` : `- ${Math.abs(c)}`} \\Rightarrow f'(${x0}) = ${fpX0}$.`,
          },
          {
            label: `Bước 2: Tính đạo hàm cấp 2 tại $x_0 = ${x0}$: tìm $f''(${x0})$`,
            placeholder: "Nhập f''(x0)",
            expected: String(fppX0),
            numericValue: fppX0,
            explain: `$f''(x) = ${6 * a}x ${b >= 0 ? `+ ${2 * b}` : `- ${Math.abs(2 * b)}`} \\Rightarrow f''(${x0}) = ${fppX0}$.`,
          },
        ],
        hint1: 'Quy tắc đạo hàm lũy thừa: $(x^n)\' = n x^{n-1}$. Vậy $(ax^3 + bx^2 + cx + d)\' = 3ax^2 + 2bx + c$.',
        hint2: `Đạo hàm cấp 1 là $f'(x) = ${3 * a}x^2 ${fmtSigned(2 * b, 'x')}${fmtSigned(c)}$. Thay $x = ${x0}$.`,
        hint3: `$f'(${x0}) = ${3 * a}(${x0})^2 + (${2 * b})(${x0}) + (${c}) = ${fpX0}$; $f''(${x0}) = ${6 * a}(${x0}) + (${2 * b}) = ${fppX0}$.`,
        linkedTopic: 'calculus',
        isGenerated: true,
      };
    },
  },
  // 7. Tangent Line Equation
  {
    id: 'tangent_line',
    category: 'calculus',
    difficulty: 'medium',
    build: (uid) => {
      const a = pick([-3, -2, -1, 1, 2, 3]);
      const b = randInt(-6, 6);
      const c = randInt(-8, 8);
      const x0 = randInt(-3, 4);
      const y0 = a * x0 * x0 + b * x0 + c;
      const k = 2 * a * x0 + b;
      const m = y0 - k * x0;
      const fx = `${fmtSigned(a, 'x^2', true)}${fmtSigned(b, 'x')}${fmtSigned(c)}`;
      return {
        id: uid,
        category: 'calculus',
        difficulty: 'medium',
        title: 'Viết phương trình tiếp tuyến của đồ thị hàm bậc 2',
        statement: `Viết phương trình tiếp tuyến $y = kx + m$ của parabol $y = ${fx}$ tại điểm có hoành độ $x_0 = ${x0}$.`,
        steps: [
          {
            label: `Bước 1: Tính tung độ tiếp điểm $y_0 = f(${x0})$`,
            placeholder: 'Nhập y0',
            expected: String(y0),
            numericValue: y0,
            explain: `$y_0 = ${a}(${x0})^2 + (${b})(${x0}) + (${c}) = ${y0}$.`,
          },
          {
            label: `Bước 2: Tính hệ số góc tiếp tuyến $k = f'(${x0})$`,
            placeholder: 'Nhập k',
            expected: String(k),
            numericValue: k,
            explain: `$f'(x) = ${2 * a}x ${fmtSigned(b)} \\Rightarrow k = ${k}$.`,
          },
          {
            label: 'Bước 3: Tìm hệ số tự do $m = y_0 - k x_0$',
            placeholder: 'Nhập m',
            expected: String(m),
            numericValue: m,
            explain: `$m = ${y0} - (${k})(${x0}) = ${m}$. Tiếp tuyến: $y = ${k}x ${fmtSigned(m)}$.`,
          },
        ],
        hint1: 'Phương trình tiếp tuyến tại $(x_0, y_0)$: $y = f\'(x_0)(x - x_0) + y_0$, tức $k = f\'(x_0)$ và $m = y_0 - kx_0$.',
        hint2: `Tính $y_0 = ${y0}$ và $f'(x) = ${2 * a}x ${fmtSigned(b)}$.`,
        hint3: `$y_0 = ${y0},\\ k = ${k} \\Rightarrow y = ${k}(x - (${x0})) + (${y0}) = ${k}x ${fmtSigned(m)}$ (vậy $m = ${m}$).`,
        linkedTopic: 'calculus',
        isGenerated: true,
      };
    },
  },
  // 8. Critical Points & Local Extrema of Cubic
  {
    id: 'critical_pt',
    category: 'calculus',
    difficulty: 'hard',
    build: (uid) => {
      const r1 = randInt(-4, 2);
      const r2 = r1 + pick([2, 4, 6]); // even diff keeps b integer for a=1? Wait: f'(x) = 3(x-r1)(x-r2) = 3x^2 - 3(r1+r2)x + 3r1r2 -> F(x) = x^3 - 3(r1+r2)/2 x^2 + 3r1r2 x
      const r2Fixed = (r1 + r2) % 2 === 0 ? r2 : r2 + 1;
      const b = (-3 * (r1 + r2Fixed)) / 2;
      const c = 3 * r1 * r2Fixed;
      const d = randInt(-5, 5);
      const yMax = r1 ** 3 + b * r1 ** 2 + c * r1 + d; // since leading coeff > 0, r1 < r2 => r1 is local max
      const fx = `x^3${fmtSigned(b, 'x^2')}${fmtSigned(c, 'x')}${fmtSigned(d)}`;
      return {
        id: uid,
        category: 'calculus',
        difficulty: 'hard',
        title: 'Tìm điểm cực trị và giá trị cực đại hàm bậc 3',
        statement: `Cho hàm số $f(x) = ${fx}$. Tìm hai điểm cực trị $x_{CĐ} < x_{CT}$ và giá trị cực đại $y_{CĐ}$.`,
        steps: [
          {
            label: 'Bước 1: Giải $f\'(x) = 0$, tìm điểm cực đại $x_{CĐ}$ (nghiệm nhỏ)',
            placeholder: 'Nhập x_CD',
            expected: String(r1),
            numericValue: r1,
            explain: `$f'(x) = 3x^2 ${fmtSigned(2 * b, 'x')}${fmtSigned(c)} = 3(x - (${r1}))(x - (${r2Fixed})) = 0 \\Rightarrow x_{CĐ} = ${r1}$.`,
          },
          {
            label: 'Bước 2: Tìm điểm cực tiểu $x_{CT}$ (nghiệm lớn)',
            placeholder: 'Nhập x_CT',
            expected: String(r2Fixed),
            numericValue: r2Fixed,
            explain: `Vì $a = 1 > 0$, nghiệm lớn hơn $x_{CT} = ${r2Fixed}$ là điểm cực tiểu.`,
          },
          {
            label: 'Bước 3: Tính giá trị cực đại $y_{CĐ} = f(x_{CĐ})$',
            placeholder: 'Nhập y_CD',
            expected: String(yMax),
            numericValue: yMax,
            explain: `$y_{CĐ} = f(${r1}) = ${yMax}$.`,
          },
        ],
        hint1: 'Với $f(x) = x^3 + bx^2 + cx + d$ (hệ số $a > 0$), giải $f\'(x) = 0$ được $x_1 < x_2$ thì $x_1$ là cực đại, $x_2$ là cực tiểu.',
        hint2: `Đạo hàm $f'(x) = 3x^2 ${fmtSigned(2 * b, 'x')}${fmtSigned(c)} = 0$, rút gọn cho 3 được $x^2 ${fmtSigned(-(r1 + r2Fixed), 'x')}${fmtSigned(r1 * r2Fixed)} = 0$.`,
        hint3: `Nghiệm $f'(x) = 0$ là $x_1 = ${r1}$ (cực đại) và $x_2 = ${r2Fixed}$ (cực tiểu). Giá trị cực đại $y_{CĐ} = f(${r1}) = ${yMax}$.`,
        linkedTopic: 'calculus',
        isGenerated: true,
      };
    },
  },
  // 9. Definite Integral of Polynomial
  {
    id: 'def_integral',
    category: 'calculus',
    difficulty: 'medium',
    build: (uid) => {
      const A = randInt(1, 5); // integrand has 3Ax^2 -> antideriv Ax^3
      const B = randInt(-5, 5) || 2; // integrand has 2Bx -> antideriv Bx^2
      const C = randInt(-6, 6); // integrand has C -> antideriv Cx
      const lo = randInt(0, 2);
      const hi = lo + randInt(1, 3);
      const F = (x: number) => A * x ** 3 + B * x ** 2 + C * x;
      const fLo = F(lo);
      const fHi = F(hi);
      const I = fHi - fLo;
      const integrand = `${fmtSigned(3 * A, 'x^2', true)}${fmtSigned(2 * B, 'x')}${fmtSigned(C)}`;
      return {
        id: uid,
        category: 'calculus',
        difficulty: 'medium',
        title: 'Tính tích phân xác định bằng công thức Newton-Leibniz',
        statement: `Tính tích phân $I = \\int_{${lo}}^{${hi}} (${integrand})\\,dx$ với nguyên hàm $F(x) = ${fmtSigned(A, 'x^3', true)}${fmtSigned(B, 'x^2')}${fmtSigned(C, 'x')}$.`,
        steps: [
          {
            label: `Bước 1: Tính giá trị nguyên hàm tại cận trên $F(${hi})$`,
            placeholder: `Nhập F(${hi})`,
            expected: String(fHi),
            numericValue: fHi,
            explain: `$F(${hi}) = ${A}\\cdot${hi}^3 + (${B})\\cdot${hi}^2 + (${C})\\cdot${hi} = ${fHi}$.`,
          },
          {
            label: `Bước 2: Tính giá trị nguyên hàm tại cận dưới $F(${lo})$`,
            placeholder: `Nhập F(${lo})`,
            expected: String(fLo),
            numericValue: fLo,
            explain: `$F(${lo}) = ${fLo}$.`,
          },
          {
            label: `Bước 3: Tính tích phân $I = F(${hi}) - F(${lo})$`,
            placeholder: 'Nhập giá trị I',
            expected: String(I),
            numericValue: I,
            explain: `$I = ${fHi} - (${fLo}) = ${I}$.`,
          },
        ],
        hint1: 'Định lý cơ bản Newton-Leibniz: $\\int_a^b f(x)\\,dx = F(b) - F(a)$ với $\\int x^n\\,dx = \\frac{x^{n+1}}{n+1}$.',
        hint2: `Nguyên hàm $F(x) = ${fmtSigned(A, 'x^3', true)}${fmtSigned(B, 'x^2')}${fmtSigned(C, 'x')}$. Tính $F(${hi}) = ${fHi}$.`,
        hint3: `$I = F(${hi}) - F(${lo}) = ${fHi} - (${fLo}) = ${I}$.`,
        linkedTopic: 'calculus',
        isGenerated: true,
      };
    },
  },
  // 10. Area Between Two Curves
  {
    id: 'area_between',
    category: 'calculus',
    difficulty: 'hard',
    build: (uid) => {
      const k = pick([2, 3, 4, 6, 8, 9, 12]);
      const area = fmtFrac(k ** 3, 6);
      return {
        id: uid,
        category: 'calculus',
        difficulty: 'hard',
        title: 'Tính diện tích hình phẳng giới hạn bởi hai đồ thị',
        statement: `Tính diện tích hình phẳng $S$ giới hạn bởi đường thẳng $y = ${k}x$ và parabol $y = x^2$.`,
        steps: [
          {
            label: 'Bước 1: Tìm hoành độ giao điểm dương $x_2 > 0$ của $x^2 = kx$',
            placeholder: 'Nhập x2',
            expected: String(k),
            numericValue: k,
            explain: `$x^2 = ${k}x \\Leftrightarrow x(x - ${k}) = 0 \\Rightarrow x_1 = 0, x_2 = ${k}$.`,
          },
          {
            label: 'Bước 2: Tính diện tích $S = \\int_0^{x_2} (kx - x^2)\\,dx$ (nhập số hoặc phân số)',
            placeholder: 'Vd: 9/2 hoặc 4.5',
            expected: area.str,
            numericValue: area.val,
            explain: `$S = \\left[\\frac{${k}x^2}{2} - \\frac{x^3}{3}\\right]_0^{${k}} = \\frac{${k}^3}{6} = ${area.str}$.`,
          },
        ],
        hint1: 'Diện tích giữa $y = kx$ và $y = x^2$ ($k > 0$) là $S = \\int_0^k (kx - x^2)\\,dx = \\frac{k^3}{6}$.',
        hint2: `Giải phương trình hoành độ giao điểm $x^2 = ${k}x \\Rightarrow x = 0$ hoặc $x = ${k}$.`,
        hint3: `$S = \\frac{${k}^3}{2} - \\frac{${k}^3}{3} = \\frac{${k ** 3}}{6} = ${area.str}$.`,
        linkedTopic: 'calculus',
        isGenerated: true,
      };
    },
  },
  // 11. Right Triangle Pythagoras & Area
  {
    id: 'pythagoras_area',
    category: 'geometry',
    difficulty: 'basic',
    build: (uid) => {
      const [a0, b0, c0] = pick(PYTHAGOREAN_TRIPLES);
      const scale = randInt(1, 5);
      const a = a0 * scale;
      const b = b0 * scale;
      const c = c0 * scale;
      const P = a + b + c;
      const S = (a * b) / 2;
      return {
        id: uid,
        category: 'geometry',
        difficulty: 'basic',
        title: 'Định lý Pytago, chu vi và diện tích tam giác vuông',
        statement: `Cho tam giác vuông có hai cạnh góc vuông $a = ${a}$ và $b = ${b}$. Tính cạnh huyền $c$, chu vi $P$ và diện tích $S$.`,
        steps: [
          {
            label: 'Bước 1: Tính cạnh huyền $c = \\sqrt{a^2 + b^2}$',
            placeholder: 'Nhập c',
            expected: String(c),
            numericValue: c,
            explain: `$c = \\sqrt{${a}^2 + ${b}^2} = \\sqrt{${c * c}} = ${c}$.`,
          },
          {
            label: 'Bước 2: Tính chu vi $P = a + b + c$',
            placeholder: 'Nhập P',
            expected: String(P),
            numericValue: P,
            explain: `$P = ${a} + ${b} + ${c} = ${P}$.`,
          },
          {
            label: 'Bước 3: Tính diện tích $S = \\frac{1}{2} ab$',
            placeholder: 'Nhập S',
            expected: String(S),
            numericValue: S,
            explain: `$S = \\frac{1}{2}\\cdot${a}\\cdot${b} = ${S}$.`,
          },
        ],
        hint1: 'Định lý Pytago: $c^2 = a^2 + b^2$; chu vi $P = a + b + c$; diện tích $S = \\frac{1}{2}ab$.',
        hint2: `$c^2 = ${a * a} + ${b * b} = ${c * c} \\Rightarrow c = ${c}$.`,
        hint3: `Ta có $c = ${c}$, chu vi $P = ${P}$, diện tích $S = ${S}$.`,
        linkedTopic: 'triangle',
        isGenerated: true,
      };
    },
  },
  // 12. Circle Perimeter & Area (exact multiple of pi)
  {
    id: 'circle_metrics',
    category: 'geometry',
    difficulty: 'basic',
    build: (uid) => {
      const r = randInt(2, 24);
      const d = 2 * r;
      const cCoeff = 2 * r;
      const sCoeff = r * r;
      return {
        id: uid,
        category: 'geometry',
        difficulty: 'basic',
        title: 'Chu vi và diện tích hình tròn (theo hệ số của pi)',
        statement: `Cho hình tròn bán kính $R = ${r}$. Tính đường kính $d$, hệ số chu vi $C/\\pi$ và hệ số diện tích $S/\\pi$.`,
        steps: [
          {
            label: 'Bước 1: Tính đường kính $d = 2R$',
            placeholder: 'Nhập d',
            expected: String(d),
            numericValue: d,
            explain: `$d = 2\\cdot${r} = ${d}$.`,
          },
          {
            label: 'Bước 2: Chu vi $C = k\\pi$. Nhập hệ số $k = 2R$',
            placeholder: 'Nhập hệ số trước pi',
            expected: String(cCoeff),
            numericValue: cCoeff,
            explain: `$C = 2\\pi R = ${cCoeff}\\pi$.`,
          },
          {
            label: 'Bước 3: Diện tích $S = m\\pi$. Nhập hệ số $m = R^2$',
            placeholder: 'Nhập hệ số trước pi',
            expected: String(sCoeff),
            numericValue: sCoeff,
            explain: `$S = \\pi R^2 = ${sCoeff}\\pi$.`,
          },
        ],
        hint1: 'Hình tròn bán kính $R$: đường kính $d = 2R$, chu vi $C = 2\\pi R$, diện tích $S = \\pi R^2$.',
        hint2: `Với $R = ${r}$, ta có $d = ${d}$ và $C = ${cCoeff}\\pi$.`,
        hint3: `Kết quả: $d = ${d}$, $C = ${cCoeff}\\pi$ (hệ số ${cCoeff}), $S = ${sCoeff}\\pi$ (hệ số ${sCoeff}).`,
        linkedTopic: 'circle',
        isGenerated: true,
      };
    },
  },
  // 13. 3D Cone Slant Height, Lateral Area & Volume
  {
    id: 'cone_vol',
    category: 'geometry',
    difficulty: 'medium',
    build: (uid) => {
      const [a0, b0, c0] = pick([
        [3, 4, 5],
        [6, 8, 10],
        [5, 12, 13],
        [9, 12, 15],
        [8, 15, 17],
      ]);
      const scale = randInt(1, 3);
      const r = a0 * scale;
      const h = b0 * scale;
      const l = c0 * scale;
      const sxqCoeff = r * l;
      const vFrac = fmtFrac(r * r * h, 3);
      return {
        id: uid,
        category: 'geometry',
        difficulty: 'medium',
        title: 'Hình nón 3D: Đường sinh, diện tích xung quanh và thể tích',
        statement: `Cho hình nón có bán kính đáy $r = ${r}$ và chiều cao $h = ${h}$. Tính đường sinh $l$, hệ số $S_{xq}/\\pi$ và hệ số thể tích $V/\\pi$.`,
        steps: [
          {
            label: 'Bước 1: Tính đường sinh $l = \\sqrt{r^2 + h^2}$',
            placeholder: 'Nhập l',
            expected: String(l),
            numericValue: l,
            explain: `$l = \\sqrt{${r}^2 + ${h}^2} = ${l}$.`,
          },
          {
            label: 'Bước 2: Tính hệ số diện tích xung quanh $S_{xq}/\\pi = rl$',
            placeholder: 'Nhập rl',
            expected: String(sxqCoeff),
            numericValue: sxqCoeff,
            explain: `$S_{xq} = \\pi r l = ${sxqCoeff}\\pi$.`,
          },
          {
            label: 'Bước 3: Tính hệ số thể tích $V/\\pi = \\frac{1}{3} r^2 h$ (số hoặc phân số)',
            placeholder: 'Nhập r^2*h/3',
            expected: vFrac.str,
            numericValue: vFrac.val,
            explain: `$V = \\frac{1}{3}\\pi r^2 h = ${vFrac.str}\\pi$.`,
          },
        ],
        hint1: 'Hình nón: $l = \\sqrt{r^2 + h^2}$, $S_{xq} = \\pi r l$, $V = \\frac{1}{3}\\pi r^2 h$.',
        hint2: `Đường sinh $l = \\sqrt{${r * r} + ${h * h}} = ${l}$.`,
        hint3: `$l = ${l}$, $S_{xq} = ${sxqCoeff}\\pi$, $V = \\frac{1}{3}\\pi\\cdot${r * r}\\cdot${h} = ${vFrac.str}\\pi$.`,
        linkedTopic: 'solid3d',
        isGenerated: true,
      };
    },
  },
  // 14. 3D Rectangular Box
  {
    id: 'box_diag',
    category: 'geometry',
    difficulty: 'medium',
    build: (uid) => {
      const a = randInt(2, 12);
      const b = randInt(2, 12);
      const c = randInt(2, 12);
      const stp = 2 * (a * b + b * c + c * a);
      const vol = a * b * c;
      const d2 = a * a + b * b + c * c;
      return {
        id: uid,
        category: 'geometry',
        difficulty: 'medium',
        title: 'Hình hộp chữ nhật 3D: Diện tích toàn phần, thể tích & đường chéo',
        statement: `Cho hình hộp chữ nhật có 3 kích thước $a = ${a},\\ b = ${b},\\ c = ${c}$. Tính $S_{tp}$, thể tích $V$ và bình phương đường chéo $d^2$.`,
        steps: [
          {
            label: 'Bước 1: Tính diện tích toàn phần $S_{tp} = 2(ab + bc + ca)$',
            placeholder: 'Nhập S_tp',
            expected: String(stp),
            numericValue: stp,
            explain: `$S_{tp} = 2(${a * b} + ${b * c} + ${c * a}) = ${stp}$.`,
          },
          {
            label: 'Bước 2: Tính thể tích $V = abc$',
            placeholder: 'Nhập V',
            expected: String(vol),
            numericValue: vol,
            explain: `$V = ${a}\\cdot${b}\\cdot${c} = ${vol}$.`,
          },
          {
            label: 'Bước 3: Tính bình phương đường chéo không gian $d^2 = a^2 + b^2 + c^2$',
            placeholder: 'Nhập d^2',
            expected: String(d2),
            numericValue: d2,
            explain: `$d^2 = ${a * a} + ${b * b} + ${c * c} = ${d2}$.`,
          },
        ],
        hint1: 'Hình hộp chữ nhật: $S_{tp} = 2(ab + bc + ca)$, $V = abc$, $d^2 = a^2 + b^2 + c^2$.',
        hint2: `Tổng diện tích 3 mặt kề là $ab + bc + ca = ${a * b + b * c + c * a}$, nhân đôi được $S_{tp} = ${stp}$.`,
        hint3: `Ta có $S_{tp} = ${stp}$, $V = ${vol}$, $d^2 = ${d2}$ (độ dài đường chéo $d = \\sqrt{${d2}}$).`,
        linkedTopic: 'solid3d',
        isGenerated: true,
      };
    },
  },
  // 15. Trigonometry Right-Angle Identities
  {
    id: 'trig_identity',
    category: 'trig_log',
    difficulty: 'medium',
    build: (uid) => {
      const [a, b, c] = pick(PYTHAGOREAN_TRIPLES);
      const cosF = fmtFrac(b, c);
      const tanF = fmtFrac(a, b);
      const sin2F = fmtFrac(2 * a * b, c * c);
      return {
        id: uid,
        category: 'trig_log',
        difficulty: 'medium',
        title: 'Tính các giá trị lượng giác và công thức nhân đôi',
        statement: `Cho góc nhọn $\\alpha \\in (0, \\frac{\\pi}{2})$ thỏa $\\sin\\alpha = \\frac{${a}}{${c}}$. Tính $\\cos\\alpha$, $\\tan\\alpha$ và $\\sin 2\\alpha$ (nhập phân số).`,
        steps: [
          {
            label: 'Bước 1: Tính $\\cos\\alpha = \\sqrt{1 - \\sin^2\\alpha}$',
            placeholder: 'Vd: 4/5',
            expected: cosF.str,
            numericValue: cosF.val,
            explain: `$\\cos\\alpha = \\sqrt{1 - \\frac{${a * a}}{${c * c}}} = ${cosF.str}$.`,
          },
          {
            label: 'Bước 2: Tính $\\tan\\alpha = \\frac{\\sin\\alpha}{\\cos\\alpha}$',
            placeholder: 'Vd: 3/4',
            expected: tanF.str,
            numericValue: tanF.val,
            explain: `$\\tan\\alpha = \\frac{${a}}{${b}} = ${tanF.str}$.`,
          },
          {
            label: 'Bước 3: Tính $\\sin 2\\alpha = 2\\sin\\alpha\\cos\\alpha$',
            placeholder: 'Vd: 24/25',
            expected: sin2F.str,
            numericValue: sin2F.val,
            explain: `$\\sin 2\\alpha = 2\\cdot\\frac{${a}}{${c}}\\cdot\\frac{${b}}{${c}} = ${sin2F.str}$.`,
          },
        ],
        hint1: 'Hệ thức cơ bản: $\\sin^2\\alpha + \\cos^2\\alpha = 1$, $\\tan\\alpha = \\frac{\\sin\\alpha}{\\cos\\alpha}$, $\\sin 2\\alpha = 2\\sin\\alpha\\cos\\alpha$.',
        hint2: `Vì $\\alpha$ nhọn nên $\\cos\\alpha > 0$ và $\\cos\\alpha = \\frac{\\sqrt{${c}^2 - ${a}^2}}{${c}} = ${cosF.str}$.`,
        hint3: `$\\cos\\alpha = ${cosF.str}$, $\\tan\\alpha = ${tanF.str}$, $\\sin 2\\alpha = ${sin2F.str}$.`,
        linkedTopic: 'trigonometry',
        isGenerated: true,
      };
    },
  },
  // 16. Logarithm Equation
  {
    id: 'log_equation',
    category: 'trig_log',
    difficulty: 'medium',
    build: (uid) => {
      const base = pick([2, 3, 5]);
      const k = base === 2 ? randInt(2, 6) : base === 3 ? randInt(2, 4) : randInt(2, 3);
      const powVal = base ** k;
      const m = pick([2, 3, 4, 5]);
      const x = randInt(1, 12);
      const n = powVal - m * x;
      return {
        id: uid,
        category: 'trig_log',
        difficulty: 'medium',
        title: 'Giải phương trình Logarit cơ bản',
        statement: `Giải phương trình $\\log_{${base}}(${m}x ${n >= 0 ? `+ ${n}` : `- ${Math.abs(n)}`}) = ${k}$.`,
        steps: [
          {
            label: `Bước 1: Đưa về phương trình đại số: tìm giá trị của $${m}x ${n >= 0 ? `+ ${n}` : `- ${Math.abs(n)}`} = ${base}^{${k}}$`,
            placeholder: 'Nhập giá trị b^k',
            expected: String(powVal),
            numericValue: powVal,
            explain: `$${base}^{${k}} = ${powVal}$.`,
          },
          {
            label: 'Bước 2: Giải tìm nghiệm $x$ (thỏa điều kiện biểu thức trong log > 0)',
            placeholder: 'Nhập nghiệm x',
            expected: String(x),
            numericValue: x,
            explain: `$${m}x = ${powVal} - (${n}) = ${m * x} \\Rightarrow x = ${x}$.`,
          },
        ],
        hint1: 'Định nghĩa Logarit: $\\log_a(A) = k \\Leftrightarrow A = a^k$ (tự động thỏa $A > 0$ vì $a^k > 0$).',
        hint2: `Ta có $${m}x ${n >= 0 ? `+ ${n}` : `- ${Math.abs(n)}`} = ${base}^{${k}} = ${powVal}$.`,
        hint3: `$${m}x = ${powVal - n} \\Rightarrow x = ${x}$.`,
        linkedTopic: 'log_exp',
        isGenerated: true,
      };
    },
  },
  // 17. Arithmetic Progression
  {
    id: 'seq_arith',
    category: 'trig_log',
    difficulty: 'basic',
    build: (uid) => {
      const u1 = randInt(-10, 15);
      const d = pick([-6, -5, -4, -3, -2, 2, 3, 4, 5, 6, 7]);
      const n = randInt(6, 20);
      const un = u1 + (n - 1) * d;
      const Sn = (n * (u1 + un)) / 2;
      return {
        id: uid,
        category: 'trig_log',
        difficulty: 'basic',
        title: 'Cấp số cộng: Số hạng tổng quát và tổng n số hạng đầu',
        statement: `Cho cấp số cộng $(u_n)$ có $u_1 = ${u1}$ và công sai $d = ${d}$. Tính $u_{${n}}$ và tổng $S_{${n}}$.`,
        steps: [
          {
            label: `Bước 1: Tính số hạng thứ ${n}: $u_{${n}} = u_1 + (${n}-1)d$`,
            placeholder: `Nhập u_${n}`,
            expected: String(un),
            numericValue: un,
            explain: `$u_{${n}} = ${u1} + ${n - 1}\\cdot(${d}) = ${un}$.`,
          },
          {
            label: `Bước 2: Tính tổng ${n} số hạng đầu $S_{${n}} = \\frac{n(u_1 + u_n)}{2}$`,
            placeholder: `Nhập S_${n}`,
            expected: String(Sn),
            numericValue: Sn,
            explain: `$S_{${n}} = \\frac{${n}(${u1} + (${un}))}{2} = ${Sn}$.`,
          },
        ],
        hint1: 'Cấp số cộng: $u_n = u_1 + (n-1)d$ và $S_n = \\frac{n(u_1 + u_n)}{2}$.',
        hint2: `$u_{${n}} = ${u1} + ${n - 1}\\cdot(${d}) = ${un}$.`,
        hint3: `$u_{${n}} = ${un}$ và $S_{${n}} = \\frac{${n}\\cdot(${u1 + un})}{2} = ${Sn}$.`,
        linkedTopic: 'sequences',
        isGenerated: true,
      };
    },
  },
  // 18. Combinatorics & Probability
  {
    id: 'comb_prob',
    category: 'prob_comb',
    difficulty: 'medium',
    build: (uid) => {
      const red = randInt(3, 7);
      const blue = randInt(3, 7);
      const total = red + blue;
      const k = pick([2, 3]);
      const omega = comb(total, k);
      const fav = comb(red, k);
      const probF = fmtFrac(fav, omega);
      return {
        id: uid,
        category: 'prob_comb',
        difficulty: 'medium',
        title: 'Tổ hợp và xác suất rút ngẫu nhiên không hoàn lại',
        statement: `Một hộp có ${red} bi đỏ và ${blue} bi xanh (tổng ${total} bi). Rút ngẫu nhiên cùng lúc ${k} bi. Tính số phần tử không gian mẫu $|\\Omega|$ và xác suất $P$ để cả ${k} bi đều màu đỏ.`,
        steps: [
          {
            label: `Bước 1: Tính số cách rút ${k} bi bất kỳ $|\\Omega| = C_{${total}}^{${k}}$`,
            placeholder: 'Nhập |Omega|',
            expected: String(omega),
            numericValue: omega,
            explain: `$|\\Omega| = C_{${total}}^{${k}} = ${omega}$.`,
          },
          {
            label: `Bước 2: Tính số kết quả thuận lợi $|A| = C_{${red}}^{${k}}$`,
            placeholder: 'Nhập |A|',
            expected: String(fav),
            numericValue: fav,
            explain: `$|A| = C_{${red}}^{${k}} = ${fav}$.`,
          },
          {
            label: 'Bước 3: Tính xác suất $P(A) = |A| / |\\Omega|$ (nhập phân số)',
            placeholder: 'Vd: 1/6',
            expected: probF.str,
            numericValue: probF.val,
            explain: `$P(A) = \\frac{${fav}}{${omega}} = ${probF.str}$.`,
          },
        ],
        hint1: 'Công thức tổ hợp $C_n^k = \\frac{n!}{k!(n-k)!}$ và xác suất cổ điển $P(A) = \\frac{|A|}{|\\Omega|}$.',
        hint2: `Tính $|\\Omega| = C_{${total}}^{${k}} = ${omega}$ và $|A| = C_{${red}}^{${k}} = ${fav}$.`,
        hint3: `Xác suất rút được ${k} bi đỏ là $P(A) = \\frac{${fav}}{${omega}} = ${probF.str}$.`,
        linkedTopic: 'probability',
        isGenerated: true,
      };
    },
  },
  // 19. Binomial Distribution Expectation & Variance
  {
    id: 'binomial_ev',
    category: 'prob_comb',
    difficulty: 'hard',
    build: (uid) => {
      const pDen = pick([2, 4, 5, 10]);
      const pNum = randInt(1, pDen - 1);
      const n = pDen * randInt(2, 6);
      const mean = (n * pNum) / pDen;
      const varF = fmtFrac(n * pNum * (pDen - pNum), pDen * pDen);
      const pFrac = fmtFrac(pNum, pDen);
      return {
        id: uid,
        category: 'prob_comb',
        difficulty: 'hard',
        title: 'Kỳ vọng và Phương sai phân phối Nhị thức B(n, p)',
        statement: `Biến ngẫu nhiên $X \\sim B(n=${n},\\ p=${pFrac.str})$. Tính kỳ vọng $E[X]$ và phương sai $\\text{Var}(X)$.`,
        steps: [
          {
            label: 'Bước 1: Tính kỳ vọng $E[X] = np$',
            placeholder: 'Nhập E[X]',
            expected: String(mean),
            numericValue: mean,
            explain: `$E[X] = ${n}\\cdot${pFrac.str} = ${mean}$.`,
          },
          {
            label: 'Bước 2: Tính phương sai $\\text{Var}(X) = np(1 - p)$ (nhập số hoặc phân số)',
            placeholder: 'Nhập Var(X)',
            expected: varF.str,
            numericValue: varF.val,
            explain: `$\\text{Var}(X) = ${mean}\\cdot(1 - ${pFrac.str}) = ${varF.str}$.`,
          },
        ],
        hint1: 'Với phân phối Nhị thức $X \\sim B(n, p)$: $E[X] = np$ và $\\text{Var}(X) = np(1 - p)$.',
        hint2: `Thay $n = ${n}, p = ${pFrac.str}$ vào $E[X] = ${mean}$.`,
        hint3: `$E[X] = ${mean}$ và $\\text{Var}(X) = ${mean}\\cdot\\frac{${pDen - pNum}}{${pDen}} = ${varF.str}$.`,
        linkedTopic: 'probability',
        isGenerated: true,
      };
    },
  },
  // 20. 2x2 Matrix Trace & Determinant
  {
    id: 'det_2x2_trace',
    category: 'linear_ai',
    difficulty: 'medium',
    build: (uid) => {
      const a = randInt(-6, 8);
      const b = randInt(-6, 8);
      const c = randInt(-6, 8);
      const d = randInt(-6, 8);
      const tr = a + d;
      const det = a * d - b * c;
      const det2A = 4 * det;
      return {
        id: uid,
        category: 'linear_ai',
        difficulty: 'medium',
        title: 'Ma trận 2x2: Vết (Trace), Định thức det(A) và det(2A)',
        statement: `Cho ma trận $A = \\begin{pmatrix} ${a} & ${b} \\\\ ${c} & ${d} \\end{pmatrix}$. Tính $\\text{tr}(A)$, $\\det(A)$ và $\\det(2A)$.`,
        steps: [
          {
            label: 'Bước 1: Tính vết ma trận $\\text{tr}(A) = a_{11} + a_{22}$',
            placeholder: 'Nhập tr(A)',
            expected: String(tr),
            numericValue: tr,
            explain: `$\\text{tr}(A) = ${a} + (${d}) = ${tr}$.`,
          },
          {
            label: 'Bước 2: Tính định thức $\\det(A) = a_{11}a_{22} - a_{12}a_{21}$',
            placeholder: 'Nhập det(A)',
            expected: String(det),
            numericValue: det,
            explain: `$\\det(A) = (${a})(${d}) - (${b})(${c}) = ${det}$.`,
          },
          {
            label: 'Bước 3: Tính $\\det(2A) = 2^2 \\det(A)$',
            placeholder: 'Nhập det(2A)',
            expected: String(det2A),
            numericValue: det2A,
            explain: `Với ma trận cấp $n=2$: $\\det(kA) = k^2\\det(A) = 4\\cdot(${det}) = ${det2A}$.`,
          },
        ],
        hint1: 'Công thức ma trận $2\\times 2$: $\\text{tr}(A) = a+d$, $\\det(A) = ad - bc$, và $\\det(kA) = k^n \\det(A)$ ($n=2$).',
        hint2: `Tính $\\text{tr}(A) = ${tr}$ và $\\det(A) = ${a * d} - (${b * c}) = ${det}$.`,
        hint3: `$\\text{tr}(A) = ${tr}$, $\\det(A) = ${det}$, $\\det(2A) = 4\\cdot(${det}) = ${det2A}$.`,
        linkedTopic: 'stem_ai',
        isGenerated: true,
      };
    },
  },
  // 21. 3D Vector Dot Product & Squared Norm
  {
    id: 'vector_3d',
    category: 'linear_ai',
    difficulty: 'basic',
    build: (uid) => {
      const u1 = randInt(-5, 6), u2 = randInt(-5, 6), u3 = randInt(-5, 6);
      const v1 = randInt(-5, 6), v2 = randInt(-5, 6), v3 = randInt(-5, 6);
      const dot = u1 * v1 + u2 * v2 + u3 * v3;
      const normU2 = u1 * u1 + u2 * u2 + u3 * u3;
      const diffNorm2 = (u1 - v1) ** 2 + (u2 - v2) ** 2 + (u3 - v3) ** 2;
      return {
        id: uid,
        category: 'linear_ai',
        difficulty: 'basic',
        title: 'Tích vô hướng và khoảng cách vector trong không gian Oxyz',
        statement: `Cho $\\vec{u} = (${u1}, ${u2}, ${u3})$ và $\\vec{v} = (${v1}, ${v2}, ${v3})$. Tính $\\vec{u}\\cdot\\vec{v}$, $|\\vec{u}|^2$ và $|\\vec{u} - \\vec{v}|^2$.`,
        steps: [
          {
            label: 'Bước 1: Tính tích vô hướng $\\vec{u}\\cdot\\vec{v} = u_1 v_1 + u_2 v_2 + u_3 v_3$',
            placeholder: 'Nhập u.v',
            expected: String(dot),
            numericValue: dot,
            explain: `$\\vec{u}\\cdot\\vec{v} = (${u1})(${v1}) + (${u2})(${v2}) + (${u3})(${v3}) = ${dot}$.`,
          },
          {
            label: 'Bước 2: Tính bình phương độ dài $|\\vec{u}|^2 = u_1^2 + u_2^2 + u_3^2$',
            placeholder: 'Nhập |u|^2',
            expected: String(normU2),
            numericValue: normU2,
            explain: `$|\\vec{u}|^2 = ${u1 * u1} + ${u2 * u2} + ${u3 * u3} = ${normU2}$.`,
          },
          {
            label: 'Bước 3: Tính bình phương khoảng cách $|\\vec{u} - \\vec{v}|^2$',
            placeholder: 'Nhập |u - v|^2',
            expected: String(diffNorm2),
            numericValue: diffNorm2,
            explain: `$|\\vec{u} - \\vec{v}|^2 = (${u1 - v1})^2 + (${u2 - v2})^2 + (${u3 - v3})^2 = ${diffNorm2}$.`,
          },
        ],
        hint1: 'Trong $Oxyz$: $\\vec{u}\\cdot\\vec{v} = \\sum u_i v_i$, $|\\vec{u}|^2 = \\sum u_i^2$, $|\\vec{u}-\\vec{v}|^2 = \\sum (u_i - v_i)^2$.',
        hint2: `Tích vô hướng: ${u1 * v1} + (${u2 * v2}) + (${u3 * v3}) = ${dot}.`,
        hint3: `Ta có $\\vec{u}\\cdot\\vec{v} = ${dot}$, $|\\vec{u}|^2 = ${normU2}$, $|\\vec{u}-\\vec{v}|^2 = ${diffNorm2}$.`,
        linkedTopic: 'vectors',
        isGenerated: true,
      };
    },
  },
  // 22. AI Gradient Descent Single Step
  {
    id: 'grad_descent',
    category: 'linear_ai',
    difficulty: 'hard',
    build: (uid) => {
      const a = pick([1, 2, 3, 4, 5]);
      const target = randInt(-6, 6);
      let w0 = randInt(-8, 8);
      if (w0 === target) w0 += 3;
      const lrDen = pick([4, 5, 10]);
      const lr = 1 / lrDen;
      const grad = 2 * a * (w0 - target);
      const w1Frac = fmtFrac(w0 * lrDen - grad, lrDen);
      return {
        id: uid,
        category: 'linear_ai',
        difficulty: 'hard',
        title: 'Toán AI: Một bước cập nhật Gradient Descent',
        statement: `Cho hàm mất mát $L(w) = ${a}(w ${target >= 0 ? `- ${target}` : `+ ${Math.abs(target)}`})^2$, trọng số ban đầu $w_0 = ${w0}$ và tốc độ học $\\eta = ${lr}$. Tính đạo hàm $L'(w_0)$ và trọng số mới $w_1$.`,
        steps: [
          {
            label: `Bước 1: Tính gradient $g = L'(${w0}) = 2a(w_0 - t)$`,
            placeholder: "Nhập L'(w0)",
            expected: String(grad),
            numericValue: grad,
            explain: `$L'(w) = ${2 * a}(w - (${target})) \\Rightarrow g = ${grad}$.`,
          },
          {
            label: 'Bước 2: Cập nhật trọng số $w_1 = w_0 - \\eta g$ (số thập phân hoặc phân số)',
            placeholder: 'Nhập w1',
            expected: w1Frac.str,
            numericValue: w1Frac.val,
            explain: `$w_1 = ${w0} - ${lr}\\cdot(${grad}) = ${w1Frac.str}$.`,
          },
        ],
        hint1: 'Công thức cập nhật Gradient Descent: $w_{t+1} = w_t - \\eta L\'(w_t)$ với $(a(w-t)^2)\' = 2a(w-t)$.',
        hint2: `Tính $g = 2\\cdot${a}\\cdot(${w0} - (${target})) = ${grad}$.`,
        hint3: `$g = ${grad} \\Rightarrow w_1 = ${w0} - \\frac{${grad}}{${lrDen}} = ${w1Frac.str}$ (tiến gần hơn tới cực tiểu $w^* = ${target}$).`,
        linkedTopic: 'stem_ai',
        isGenerated: true,
      };
    },
  },
];

let infiniteCounter = 1;

/**
 * Generates a brand-new unique parametric math problem in ~0ms offline.
 */
export function generateInfiniteMathProblem(
  category: StepSolverCategory,
  difficulty: StepSolverDiff,
  seenStatements: Set<string>
): MathStepProblem {
  let pool = TEMPLATES.filter(
    (t) =>
      (category === 'all' || t.category === category) &&
      (difficulty === 'all' || t.difficulty === difficulty)
  );
  if (pool.length === 0) {
    pool = TEMPLATES.filter((t) => category === 'all' || t.category === category);
  }
  if (pool.length === 0) pool = TEMPLATES;

  for (let attempt = 0; attempt < 25; attempt++) {
    const tpl = pick(pool);
    const prob = tpl.build(`inf-${tpl.id}-${Date.now()}-${infiniteCounter++}`);
    if (!seenStatements.has(prob.statement)) {
      seenStatements.add(prob.statement);
      return prob;
    }
  }
  const tpl = pick(pool);
  return tpl.build(`inf-${tpl.id}-${Date.now()}-${infiniteCounter++}`);
}
