/**
 * Essential Missing Core Curriculum & Competition Math Lessons (Grades 6 - 12+).
 * Fills key textbook and exam gaps:
 * - Grade 6: Integers & Absolute Value |x|
 * - Grade 7: Parallel Lines, Transversal Angles & Triangle Congruence
 * - Grade 8: Algebraic Rational Fractions & Linear Inequalities
 * - Grade 9: Complete Square & Cube Radicals (Trục căn thức, Căn lồng, PT chứa căn)
 * - Grade 10: Sets, Propositional Logic & Descriptive Statistics (Quartiles, Variance, Std Dev)
 * - Grade 11: Circumscribed Spheres of Polyhedra (THPT National Exam Fast Formulas)
 * - Grade 12+: Hyperbolic Functions (sinh, cosh, tanh) & Infinite Series Convergence
 * Strictly zero emojis.
 */

import type { MathLessonItem } from './types';

export const ESSENTIAL_MISSING_LESSONS: MathLessonItem[] = [
  // -------------------- LỚP 6: SỐ NGUYÊN & GIÁ TRỊ TUYỆT ĐỐI --------------------
  {
    id: 'g6-alg-integers-abs',
    grade: 6,
    branch: 'algebra',
    difficulty: 'basic',
    branchSubLabel: 'Số học & Đại số Lớp 6',
    title: 'Số Nguyên Âm, Quy Tắc Dấu & Giá Trị Tuyệt Đối |x|',
    formulaTeX: '|x| = \\begin{cases} x & (x \\ge 0) \\\\ -x & (x < 0) \\end{cases} \\quad|\\quad |x + y| \\le |x| + |y|',
    subFormulaTeX: 'd(A, B) = |x_A - x_B| \\ge 0, \\quad |x| \\le a \\iff -a \\le x \\le a \\; (a \\ge 0)',
    symbols: [
      { symbolTeX: '|x|', meaning: 'Khoảng cách từ điểm x tới gốc 0 trên trục số (luôn không âm)', colorTag: 'blue' },
      { symbolTeX: '|a - b|', meaning: 'Khoảng cách hình học giữa hai điểm a và b trên trục số', colorTag: 'green' },
      { symbolTeX: '-(-a) = a', meaning: 'Số đối của số đối chính là số ban đầu', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Bản chất khoảng cách hình học trên trục số & Xét dấu bình phương',
      steps: [
        {
          stepTitle: 'Bình phương hai vế khử dấu giá trị tuyệt đối',
          explanation: 'Vì $|x|^2 = x^2$ với mọi $x \\in \\mathbb{R}$, khai triển bình phương hai vế của $|x + y| \\le |x| + |y|$.',
          mathTeX: '(|x| + |y|)^2 - |x + y|^2 = (x^2 + 2|xy| + y^2) - (x^2 + 2xy + y^2) = 2(|xy| - xy) \\ge 0',
          sandboxPreset: { a: 4, b: 3, mode: 1 },
        },
        {
          stepTitle: 'Điều kiện dấu bằng của Bất đẳng thức Trị tuyệt đối',
          explanation: 'Dấu bằng $|x + y| = |x| + |y|$ xảy ra khi và chỉ khi $|xy| = xy \\iff x \\cdot y \\ge 0$ (cùng dấu).',
          mathTeX: '|x + y| = |x| + |y| \\iff xy \\ge 0; \\quad |x - y| \\ge ||x| - |y||',
          sandboxPreset: { a: 5, b: 2, mode: 0 },
        },
      ],
      qedTeX: '||x| - |y|| \\le |x \\pm y| \\le |x| + |y|',
    },
    examples: [
      {
        title: 'Ví dụ 1: Tìm x chứa trị tuyệt đối',
        problem: 'Tìm $x$ biết $|x - 3| = 5$.',
        substitutionTeX: '$x - 3 = 5 \\Rightarrow x = 8$ hoặc $x - 3 = -5 \\Rightarrow x = -2$',
        resultText: 'x ∈ {-2; 8}',
        presetParams: { a: 5, b: 3, mode: 0 },
      },
      {
        title: 'Ví dụ 2: Giá trị nhỏ nhất tổng hai trị tuyệt đối',
        problem: 'Tìm giá trị nhỏ nhất của $A = |x - 2| + |x - 7|$.',
        substitutionTeX: '$A = |x - 2| + |7 - x| \\ge |(x - 2) + (7 - x)| = 5$ (đạt khi $2 \\le x \\le 7$)',
        resultText: 'Min A = 5 khi 2 ≤ x ≤ 7',
        presetParams: { a: 7, b: 2, mode: 1 },
      },
    ],
    formulaSheet: [
      { name: 'Quy tắc cộng hai số nguyên khác dấu', tex: '(-a) + b = b - a; \\quad (-a) + (-b) = -(a + b)' },
      { name: 'Quy tắc dấu ngoặc & chuyển vế', tex: '-(a + b - c) = -a - b + c; \\quad a + b = c \\iff a = c - b' },
      { name: 'Quy tắc nhân chia dấu số nguyên', tex: '(+)\\cdot(+) = (+),\\; (-)\\cdot(-) = (+),\\; (+)\\cdot(-) = (-)' },
      { name: 'Tính chất cơ bản của |x|', tex: '|x| \\ge 0,\\; |-x| = |x|,\\; |x|^2 = x^2,\\; |xy| = |x||y|' },
      { name: 'Giải PT & BPT |x| = a, |x| ≤ a', tex: '|x| \\le a \\iff -a \\le x \\le a;\\quad |x| \\ge a \\iff x \\le -a \\lor x \\ge a \\; (a \\ge 0)' },
      { name: 'Bất đẳng thức tam giác trị tuyệt đối', tex: '||x| - |y|| \\le |x \\pm y| \\le |x| + |y|', level: 'advanced' },
      { name: 'Cực trị tổng khoảng cách |x - a| + |x - b|', tex: '|x - a| + |x - b| \\ge |b - a| \\; (\\text{dấu } = \\iff a \\le x \\le b)', level: 'olympiad' },
    ],
    sandboxKind: 'blocks_3d',
    sandboxVariant: 'add_sub',
    defaultCamera: '3d',
    sandboxHint: 'Quan sát phép cộng/trừ các khối số lượng và khoảng cách chênh lệch |a - b|.',
    params: [
      { key: 'a', label: 'Số a', min: 1, max: 12, step: 1, defaultValue: 7 },
      { key: 'b', label: 'Số b', min: 1, max: 12, step: 1, defaultValue: 4 },
      { key: 'mode', label: 'Phép tính (0: Cộng, 1: Trừ)', min: 0, max: 1, step: 1, defaultValue: 1 },
    ],
  },

  // -------------------- LỚP 7: ĐƯỜNG THẲNG SONG SONG & TAM GIÁC BẰNG NHAU --------------------
  {
    id: 'g7-geo-congruent-parallel',
    grade: 7,
    branch: 'geometry',
    difficulty: 'basic',
    branchSubLabel: 'Hình học Phẳng Lớp 7',
    title: 'Đường Thẳng Song Song, Cặp Góc & Tam Giác Bằng Nhau',
    formulaTeX: 'a \\parallel b \\iff \\widehat{A_1} = \\widehat{B_1} \\;(\\text{so le trong}) \\iff \\widehat{A_2} + \\widehat{B_1} = 180^\\circ',
    subFormulaTeX: '\\triangle ABC = \\triangle A\'B\'C\' \\; (\\text{c.c.c} \\mid \\text{c.g.c} \\mid \\text{g.c.g} \\mid \\text{cạnh huyền–cạnh góc vuông})',
    symbols: [
      { symbolTeX: 'a \\parallel b', meaning: 'Hai đường thẳng song song bị cắt bởi cát tuyến c', colorTag: 'blue' },
      { symbolTeX: '\\text{c.c.c / c.g.c / g.c.g}', meaning: 'Ba tiêu chuẩn chứng minh hai tam giác thường bằng nhau', colorTag: 'green' },
    ],
    proof: {
      methodName: 'Tiên đề Euclid về đường thẳng song song & Phép chồng khít tam giác',
      steps: [
        {
          stepTitle: 'Tiên đề Euclid (Qua điểm ngoài đường thẳng có duy nhất 1 đường song song)',
          explanation: 'Nếu cát tuyến $c$ cắt $a, b$ tạo hai góc so le trong bằng nhau thì $a \\parallel b$; ngược lại nếu $a \\parallel b$ thì cặp góc so le trong bằng nhau, đồng vị bằng nhau và trong cùng phía bù nhau ($180^\\circ$).',
          mathTeX: 'a \\parallel b \\implies \\widehat{\\text{SLT}}_1 = \\widehat{\\text{SLT}}_2,\\quad \\widehat{\\text{ĐV}}_1 = \\widehat{\\text{ĐV}}_2,\\quad \\widehat{\\text{TCP}}_1 + \\widehat{\\text{TCP}}_2 = 180^\\circ',
          sandboxPreset: { angleA: 55, angleB: 65, tearPct: 35 },
        },
        {
          stepTitle: 'Hệ quả trực tiếp: Tổng ba góc tam giác bằng 180°',
          explanation: 'Kẻ đường thẳng $xy \\parallel BC$ đi qua đỉnh $A$: hai góc so le trong tại $A$ đúng bằng $\\widehat{B}$ và $\\widehat{C}$, tạo thành góc bẹt $180^\\circ$.',
          mathTeX: '\\widehat{A} + \\widehat{B} + \\widehat{C} = \\widehat{xAB} + \\widehat{BAC} + \\widehat{CAy} = 180^\\circ',
          sandboxPreset: { angleA: 55, angleB: 65, tearPct: 100 },
        },
      ],
      qedTeX: 'a \\parallel b \\iff \\text{So le trong bằng nhau} \\iff \\text{Trong cùng phía bù nhau } 180^\\circ',
    },
    examples: [
      {
        title: 'Ví dụ 1: Hai góc trong cùng phía',
        problem: 'Cho $a \\parallel b$ và góc trong cùng phía $\\widehat{A_1} = 115^\\circ$. Tính $\\widehat{B_1}$.',
        substitutionTeX: '$\\widehat{B_1} = 180^\\circ - 115^\\circ = 65^\\circ$',
        resultText: '65°',
        presetParams: { angleA: 65, angleB: 50, tearPct: 100 },
      },
      {
        title: 'Ví dụ 2: Tam giác cân có góc ở đỉnh 40°',
        problem: 'Tính hai góc ở đáy của tam giác cân có góc ở đỉnh bằng $40^\\circ$.',
        substitutionTeX: '$\\widehat{B} = \\widehat{C} = \\frac{180^\\circ - 40^\\circ}{2} = 70^\\circ$',
        resultText: '70°',
        presetParams: { angleA: 40, angleB: 70, tearPct: 100 },
      },
    ],
    formulaSheet: [
      { name: 'Hai góc đối đỉnh & Hai góc kề bù', tex: '\\widehat{O_1} = \\widehat{O_3};\\quad \\widehat{xOy} + \\widehat{yOz} = 180^\\circ' },
      { name: 'Tính chất tia phân giác góc', tex: '\\widehat{xOt} = \\widehat{tOy} = \\frac{1}{2}\\widehat{xOy};\\quad d(M, Ox) = d(M, Oy)' },
      { name: 'Dấu hiệu nhận biết 2 đường song song', tex: '\\widehat{\\text{SLT}}_1 = \\widehat{\\text{SLT}}_2 \\;\\lor\\; \\widehat{\\text{ĐV}}_1 = \\widehat{\\text{ĐV}}_2 \\;\\lor\\; (a\\perp c \\land b\\perp c) \\implies a \\parallel b' },
      { name: '3 Trường hợp bằng nhau của tam giác thường', tex: '\\text{(c.c.c): } 3\\text{ cạnh};\\quad \\text{(c.g.c): } 2\\text{ cạnh + góc xen};\\quad \\text{(g.c.g): } 1\\text{ cạnh + 2 góc kề}' },
      { name: '4 Trường hợp bằng nhau tam giác vuông', tex: '\\text{2 CGV};\\quad \\text{CGV + góc nhọn kề};\\quad \\text{Cạnh huyền + góc nhọn};\\quad \\text{Cạnh huyền + CGV}' },
      { name: 'Tính chất Tam giác cân & Đường trung trực', tex: 'AB = AC \\iff \\widehat{B} = \\widehat{C};\\quad M \\in \\text{trung trực } AB \\iff MA = MB' },
      { name: 'Đường trung bình tam giác', tex: 'MN \\text{ là ĐTB } \\triangle ABC \\implies MN \\parallel BC,\\quad MN = \\frac{1}{2}BC', level: 'advanced' },
      { name: 'Đường trung tuyến ứng cạnh huyền tam giác vuông', tex: '\\triangle ABC \\text{ vuông tại } A \\implies AM = \\frac{1}{2}BC = MB = MC', level: 'advanced' },
    ],
    sandboxKind: 'polygon_3d',
    sandboxVariant: 'triangle_angles',
    defaultCamera: 'top',
    sandboxHint: 'Kéo thanh Tách ghép 3 góc lên 100% để thấy đường song song qua A chứng minh tổng 3 góc = 180°.',
    params: [
      { key: 'angleA', label: 'Góc A', min: 30, max: 110, step: 5, defaultValue: 55, unit: '°' },
      { key: 'angleB', label: 'Góc B', min: 25, max: 95, step: 5, defaultValue: 65, unit: '°' },
      { key: 'tearPct', label: 'Ghép góc song song', min: 0, max: 100, step: 5, defaultValue: 60, unit: '%' },
    ],
  },

  // -------------------- LỚP 8: PHÂN THỨC ĐẠI SỐ & BẤT PHƯƠNG TRÌNH BẬC NHẤT --------------------
  {
    id: 'g8-alg-rational-expr',
    grade: 8,
    branch: 'algebra',
    difficulty: 'basic',
    branchSubLabel: 'Đại số Lớp 8',
    title: 'Phân Thức Đại Số, Phép Toán & Bất Phương Trình Bậc Nhất',
    formulaTeX: '\\frac{A}{B} = \\frac{C}{D} \\iff A\\cdot D = B\\cdot C \\quad (B, D \\ne 0)',
    subFormulaTeX: 'ax + b > 0 \\iff \\begin{cases} x > -b/a & (a > 0) \\\\ x < -b/a & (a < 0) \\end{cases}',
    symbols: [
      { symbolTeX: 'A/B', meaning: 'Phân thức đại số với tử thức A, mẫu thức B ≠ 0', colorTag: 'blue' },
      { symbolTeX: '\\text{ĐKXĐ}', meaning: 'Điều kiện xác định: mọi mẫu thức phải khác 0', colorTag: 'rose' },
    ],
    proof: {
      methodName: 'Tính chất cơ bản phân thức & Phép biến đổi tương đương Bất đẳng thức',
      steps: [
        {
          stepTitle: 'Quy tắc rút gọn & quy đồng phân thức',
          explanation: 'Phân tích tử và mẫu thành nhân tử rồi chia cả tử và mẫu cho nhân tử chung $M \\ne 0$.',
          mathTeX: '\\frac{A \\cdot M}{B \\cdot M} = \\frac{A}{B}, \\quad \\frac{A}{B} = \\frac{-A}{-B} = -\\frac{A}{-B}',
          sandboxPreset: { a: 2, b: -3, x0: 2 },
        },
        {
          stepTitle: 'Nhân chia hai vế BPT với số âm phải ĐỔI CHIỀU',
          explanation: 'Khi $a < 0$, đường thẳng $y = ax + b$ nghịch biến (đi xuống), nên $ax + b > 0 \\iff x < -b/a$.',
          mathTeX: 'a < 0: \\; a x > -b \\iff x < -\\frac{b}{a}',
          sandboxPreset: { a: -2, b: 4, x0: 1 },
        },
      ],
      qedTeX: '\\frac{A}{B} \\pm \\frac{C}{D} = \\frac{AD \\pm BC}{BD}; \\quad a < 0 \\implies \\text{chia } a \\text{ đổi chiều BPT}',
    },
    examples: [
      {
        title: 'Ví dụ 1: Rút gọn phân thức bằng HĐT',
        problem: 'Rút gọn $P = \\frac{x^2 - 9}{x^2 - 6x + 9}$ với $x \\ne 3$.',
        substitutionTeX: '$P = \\frac{(x-3)(x+3)}{(x-3)^2} = \\frac{x+3}{x-3}$',
        resultText: '(x + 3)/(x - 3)',
        presetParams: { a: 1, b: 3, x0: 2 },
      },
      {
        title: 'Ví dụ 2: Giải BPT bậc nhất hệ số âm',
        problem: 'Giải bất phương trình $-2x + 4 > 0$.',
        substitutionTeX: '$-2x > -4 \\iff x < 2$ (chia cho $-2 < 0$ nên đổi chiều $>$ thành $<$)',
        resultText: 'x < 2',
        presetParams: { a: -2, b: 4, x0: 1 },
      },
    ],
    formulaSheet: [
      { name: 'Tính chất cơ bản & Quy tắc đổi dấu', tex: '\\frac{A}{B} = \\frac{A\\cdot M}{B\\cdot M} = \\frac{-A}{-B}\\quad (B, M \\ne 0)' },
      { name: 'Cộng trừ phân thức khác mẫu', tex: '\\frac{A}{B} \\pm \\frac{C}{D} = \\frac{AD \\pm BC}{BD}' },
      { name: 'Nhân & Chia hai phân thức', tex: '\\frac{A}{B}\\cdot\\frac{C}{D} = \\frac{AC}{BD},\\quad \\frac{A}{B} : \\frac{C}{D} = \\frac{A}{B}\\cdot\\frac{D}{C}\\; (C \\ne 0)' },
      { name: 'Tách phân thức nghịch đảo liên tiếp (Telescoping)', tex: '\\frac{1}{k(k+1)} = \\frac{1}{k} - \\frac{1}{k+1},\\quad \\frac{d}{k(k+d)} = \\frac{1}{k} - \\frac{1}{k+d}', level: 'advanced' },
      { name: 'Phương trình chứa ẩn ở mẫu', tex: '\\frac{A(x)}{B(x)} = 0 \\iff \\begin{cases} A(x) = 0 \\\\ B(x) \\ne 0 \\end{cases}' },
      { name: 'BPT bậc nhất ax + b > 0', tex: 'a > 0 \\implies x > -\\frac{b}{a};\\quad a < 0 \\implies x < -\\frac{b}{a}' },
      { name: 'BPT tích & BPT thương cơ bản', tex: 'A\\cdot B > 0 \\iff (A>0 \\land B>0) \\lor (A<0 \\land B<0);\\quad \\frac{A}{B} > 0 \\iff A\\cdot B > 0', level: 'advanced' },
    ],
    sandboxKind: 'function_3d',
    sandboxVariant: 'linear',
    defaultCamera: 'front',
    sandboxHint: 'Đổi dấu hệ số góc a từ dương sang âm để thấy miền y = ax + b > 0 đảo chiều quanh nghiệm x = -b/a!',
    params: [
      { key: 'a', label: 'Hệ số a', min: -3, max: 3, step: 0.5, defaultValue: -2 },
      { key: 'b', label: 'Hệ số b', min: -4, max: 4, step: 0.5, defaultValue: 4 },
      { key: 'x0', label: 'Điểm kiểm tra x₀', min: -3, max: 3, step: 0.5, defaultValue: 1 },
    ],
  },

  // -------------------- LỚP 9: TOÀN TẬP CĂN BẬC HAI & CĂN BẬC BA --------------------
  {
    id: 'g9-alg-radicals-complete',
    grade: 9,
    branch: 'algebra',
    difficulty: 'basic',
    branchSubLabel: 'Đại số Cốt lõi Lớp 9 & Thi vào 10',
    title: 'Toàn Tập Căn Bậc Hai, Căn Bậc Ba & Kỹ Thuật Trục Căn Thức',
    formulaTeX: '\\sqrt{A^2} = |A| \\quad|\\quad \\sqrt{A\\cdot B} = \\sqrt{A}\\cdot\\sqrt{B} \\; (A, B \\ge 0)',
    subFormulaTeX: '\\frac{C}{\\sqrt{A} \\pm \\sqrt{B}} = \\frac{C(\\sqrt{A} \\mp \\sqrt{B})}{A - B} \\quad|\\quad \\sqrt[3]{A^3} = A',
    symbols: [
      { symbolTeX: '\\sqrt{A}', meaning: 'Căn bậc hai số học của A (xác định khi A ≥ 0 và luôn nhận giá trị ≥ 0)', colorTag: 'blue' },
      { symbolTeX: '|A|', meaning: 'TUYỆT ĐỐI không bỏ dấu trị tuyệt đối khi đưa A² ra khỏi căn bậc hai!', colorTag: 'rose' },
      { symbolTeX: '\\sqrt[3]{A}', meaning: 'Căn bậc ba xác định với MỌI số thực A ∈ ℝ (cả số âm)', colorTag: 'green' },
    ],
    proof: {
      methodName: 'Định nghĩa căn số học & Nhân biểu thức liên hợp HĐT a² - b²',
      steps: [
        {
          stepTitle: 'Chứng minh hằng đẳng thức √(A²) = |A|',
          explanation: 'Vì $|A| \\ge 0$ và $|A|^2 = A^2$ với mọi $A \\in \\mathbb{R}$, theo định nghĩa căn bậc hai số học ta luôn có $\\sqrt{A^2} = |A|$.',
          mathTeX: '\\sqrt{A^2} = |A| = \\begin{cases} A & (A \\ge 0) \\\\ -A & (A < 0) \\end{cases}',
          sandboxPreset: { a: 4, b: 2, slidePct: 40 },
        },
        {
          stepTitle: 'Chứng minh kỹ thuật trục căn thức ở mẫu bằng HĐT 3',
          explanation: 'Nhân cả tử và mẫu với biểu thức liên hợp $(\\sqrt{A} \\mp \\sqrt{B})$ để biến mẫu thành hiệu hai bình phương $A - B$ không còn căn.',
          mathTeX: '(\\sqrt{A} + \\sqrt{B})(\\sqrt{A} - \\sqrt{B}) = A - B',
          sandboxPreset: { a: 4, b: 2, slidePct: 100 },
        },
      ],
      qedTeX: '\\sqrt{A^2} = |A|, \\quad \\frac{1}{\\sqrt{A} \\pm \\sqrt{B}} = \\frac{\\sqrt{A} \\mp \\sqrt{B}}{A - B}',
    },
    examples: [
      {
        title: 'Ví dụ 1: Rút gọn căn lồng (Thi vào 10)',
        problem: 'Rút gọn biểu thức $M = \\sqrt{7 - 4\\sqrt{3}}$.',
        substitutionTeX: '$M = \\sqrt{2^2 - 2\\cdot 2\\sqrt{3} + (\\sqrt{3})^2} = \\sqrt{(2 - \\sqrt{3})^2} = |2 - \\sqrt{3}| = 2 - \\sqrt{3}$',
        resultText: '2 - √3',
        presetParams: { a: 4, b: 1.73, slidePct: 100 },
      },
      {
        title: 'Ví dụ 2: Trục căn thức tổng dãy căn',
        problem: 'Tính $S = \\frac{1}{\\sqrt{1}+\\sqrt{2}} + \\frac{1}{\\sqrt{2}+\\sqrt{3}} + \\dots + \\frac{1}{\\sqrt{99}+\\sqrt{100}}$.',
        substitutionTeX: '$\\frac{1}{\\sqrt{k}+\\sqrt{k+1}} = \\sqrt{k+1} - \\sqrt{k} \\implies S = \\sqrt{100} - \\sqrt{1} = 9$',
        resultText: 'S = 9',
        presetParams: { a: 5, b: 2, slidePct: 100 },
      },
    ],
    formulaSheet: [
      { name: 'Điều kiện xác định căn bậc hai', tex: '\\sqrt{A} \\text{ có nghĩa} \\iff A \\ge 0;\\quad \\frac{1}{\\sqrt{A}} \\text{ có nghĩa} \\iff A > 0' },
      { name: 'Hằng đẳng thức căn bậc hai √(A²) = |A|', tex: '\\sqrt{A^2} = |A| = \\begin{cases} A & (A \\ge 0) \\\\ -A & (A < 0) \\end{cases}' },
      { name: 'Khai phương một tích & một thương', tex: '\\sqrt{AB} = \\sqrt{A}\\cdot\\sqrt{B}\\; (A,B\\ge 0);\\quad \\sqrt{\\frac{A}{B}} = \\frac{\\sqrt{A}}{\\sqrt{B}}\\; (A\\ge 0, B>0)' },
      { name: 'Đưa thừa số ra ngoài & vào trong dấu căn', tex: '\\sqrt{A^2 B} = |A|\\sqrt{B}\\; (B \\ge 0);\\quad A\\sqrt{B} = \\begin{cases} \\sqrt{A^2 B} & (A \\ge 0) \\\\ -\\sqrt{A^2 B} & (A < 0) \\end{cases}' },
      { name: 'Khử mẫu của biểu thức lấy căn', tex: '\\sqrt{\\frac{A}{B}} = \\frac{\\sqrt{AB}}{|B|}\\quad (A\\cdot B \\ge 0,\\; B \\ne 0)' },
      { name: 'Trục căn thức dạng đơn & dạng liên hợp bậc 2', tex: '\\frac{A}{\\sqrt{B}} = \\frac{A\\sqrt{B}}{B};\\quad \\frac{C}{\\sqrt{A} \\pm \\sqrt{B}} = \\frac{C(\\sqrt{A} \\mp \\sqrt{B})}{A - B}' },
      { name: 'Trục căn thức liên hợp bậc 3', tex: '\\frac{1}{\\sqrt[3]{A} \\pm \\sqrt[3]{B}} = \\frac{\\sqrt[3]{A^2} \\mp \\sqrt[3]{AB} + \\sqrt[3]{B^2}}{A \\pm B}', level: 'advanced' },
      { name: 'Công thức phá căn lồng kép (Thi vào 10)', tex: '\\sqrt{a + b \\pm 2\\sqrt{ab}} = |\\sqrt{a} \\pm \\sqrt{b}|\\quad (a, b \\ge 0)', level: 'advanced' },
      { name: 'Phá căn lồng tổng quát √(A ± √B)', tex: '\\sqrt{A \\pm \\sqrt{B}} = \\sqrt{\\frac{A + C}{2}} \\pm \\sqrt{\\frac{A - C}{2}}\\quad (C = \\sqrt{A^2 - B})', level: 'olympiad' },
      { name: 'Tính chất căn bậc ba (mọi số thực)', tex: '\\sqrt[3]{A^3} = A,\\; \\sqrt[3]{-A} = -\\sqrt[3]{A},\\; \\sqrt[3]{AB} = \\sqrt[3]{A}\\sqrt[3]{B}' },
      { name: 'Phương trình chứa căn cơ bản √A = B & √A = √B', tex: '\\sqrt{A} = B \\iff \\begin{cases} B \\ge 0 \\\\ A = B^2 \\end{cases};\\quad \\sqrt{A} = \\sqrt{B} \\iff \\begin{cases} B \\ge 0 \\\\ A = B \\end{cases}' },
      { name: 'Bất phương trình chứa căn √A < B & √A > B', tex: '\\sqrt{A} < B \\iff \\begin{cases} A \\ge 0 \\\\ B > 0 \\\\ A < B^2 \\end{cases};\\quad \\sqrt{A} > B \\iff (B < 0 \\land A \\ge 0) \\lor (B \\ge 0 \\land A > B^2)', level: 'advanced' },
    ],
    sandboxKind: 'identity_3d',
    sandboxVariant: 'a2_minus_b2',
    defaultCamera: 'top',
    sandboxHint: 'Trực quan hóa hằng đẳng thức a² - b² = (a-b)(a+b) — nền tảng của phép nhân liên hợp trục căn thức ở mẫu!',
    params: [
      { key: 'a', label: 'Độ dài √A', min: 2, max: 6, step: 0.5, defaultValue: 4.5 },
      { key: 'b', label: 'Độ dài √B', min: 1, max: 3.5, step: 0.5, defaultValue: 2 },
      { key: 'slidePct', label: 'Nhân liên hợp (a-b)(a+b)', min: 0, max: 100, step: 5, defaultValue: 70, unit: '%' },
    ],
  },

  // -------------------- LỚP 10: TẬP HỢP & MỆNH ĐỀ LOGIC --------------------
  {
    id: 'g10-alg-sets-logic',
    grade: 10,
    branch: 'algebra',
    difficulty: 'basic',
    branchSubLabel: 'Logic & Tập hợp Lớp 10',
    title: 'Mệnh Đề Logic, Lượng Từ & Các Phép Toán Tập Hợp',
    formulaTeX: '\\overline{\\forall x \\in X, P(x)} \\equiv \\exists x \\in X, \\overline{P(x)} \\quad|\\quad (P \\Rightarrow Q) \\equiv (\\overline{Q} \\Rightarrow \\overline{P})',
    subFormulaTeX: 'C_E(A \\cup B) = C_E A \\cap C_E B; \\quad C_E(A \\cap B) = C_E A \\cup C_E B \\; (\\text{De Morgan})',
    symbols: [
      { symbolTeX: 'P \\Rightarrow Q', meaning: 'Mệnh đề kéo theo: chỉ sai khi P đúng và Q sai', colorTag: 'blue' },
      { symbolTeX: '\\overline{Q} \\Rightarrow \\overline{P}', meaning: 'Mệnh đề phản đảo — tương đương logic với P ⇒ Q (cơ sở phản chứng)', colorTag: 'green' },
      { symbolTeX: 'A \\setminus B', meaning: 'Hiệu hai tập hợp: các phần tử thuộc A nhưng không thuộc B', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Bảng chân trị mệnh đề & Biểu đồ Venn tập hợp',
      steps: [
        {
          stepTitle: 'Chứng minh tương đương phản đảo (P ⇒ Q) ≡ (¬Q ⇒ ¬P)',
          explanation: 'Cả hai mệnh đề đều CHỈ sai duy nhất trong trường hợp $P$ đúng và $Q$ sai, còn lại cả 3 trường hợp đều đúng.',
          mathTeX: '(P \\Rightarrow Q) \\equiv (\\overline{P} \\lor Q) \\equiv (\\overline{Q} \\Rightarrow \\overline{P})',
          sandboxPreset: { nA: 12, nB: 10, nAB: 4 },
        },
        {
          stepTitle: 'Chứng minh luật De Morgan bằng biểu đồ Venn',
          explanation: 'Phần tử $x \\notin (A \\cup B)$ nghĩa là $x$ không thuộc $A$ VÀ $x$ không thuộc $B$, tức $x \\in \\overline{A} \\cap \\overline{B}$.',
          mathTeX: 'x \\notin (A \\cup B) \\iff (x \\notin A) \\land (x \\notin B) \\iff x \\in (\\overline{A} \\cap \\overline{B})',
          sandboxPreset: { nA: 14, nB: 12, nAB: 5 },
        },
      ],
      qedTeX: '(P \\Rightarrow Q) \\equiv (\\overline{Q} \\Rightarrow \\overline{P});\\quad |A \\cup B| = |A| + |B| - |A \\cap B|',
    },
    examples: [
      {
        title: 'Ví dụ 1: Phủ định mệnh đề có lượng từ',
        problem: 'Lập mệnh đề phủ định của $P: "\\forall x \\in \\mathbb{R},\\; x^2 + 1 > 0"$.',
        substitutionTeX: '$\\overline{P}: "\\exists x \\in \\mathbb{R},\\; x^2 + 1 \\le 0"$ (mệnh đề phủ định này sai)',
        resultText: '∃ x ∈ ℝ, x² + 1 ≤ 0',
        presetParams: { nA: 10, nB: 8, nAB: 3 },
      },
      {
        title: 'Ví dụ 2: Đếm tập hợp bằng Venn',
        problem: 'Lớp có 25 HS giỏi Toán, 20 HS giỏi Lý, 10 HS giỏi cả hai. Hỏi có bao nhiêu HS giỏi ít nhất 1 môn?',
        substitutionTeX: '$|A \\cup B| = 25 + 20 - 10 = 35$ học sinh',
        resultText: '35 học sinh',
        presetParams: { nA: 15, nB: 12, nAB: 6 },
      },
    ],
    formulaSheet: [
      { name: 'Phủ định lượng từ ∀ và ∃', tex: '\\overline{\\forall x, P(x)} \\equiv \\exists x, \\overline{P(x)};\\quad \\overline{\\exists x, P(x)} \\equiv \\forall x, \\overline{P(x)}' },
      { name: 'Phép kéo theo & Phản đảo (Phản chứng)', tex: '(P \\Rightarrow Q) \\equiv (\\overline{P} \\lor Q) \\equiv (\\overline{Q} \\Rightarrow \\overline{P})' },
      { name: 'Mệnh đề tương đương (Điều kiện cần & đủ)', tex: '(P \\iff Q) \\equiv (P \\Rightarrow Q) \\land (Q \\Rightarrow P)' },
      { name: 'Số tập con của tập n phần tử', tex: '|\\mathcal{P}(A)| = 2^n \\quad (|A| = n)' },
      { name: 'Các phép toán Hợp, Giao, Hiệu tập hợp', tex: 'A \\cup B = \\{x \\mid x\\in A \\lor x\\in B\\};\\; A \\cap B = \\{x \\mid x\\in A \\land x\\in B\\};\\; A\\setminus B = \\{x \\mid x\\in A \\land x\\notin B\\}' },
      { name: 'Luật De Morgan cho Mệnh đề & Tập hợp', tex: '\\overline{A \\cup B} = \\overline{A} \\cap \\overline{B};\\quad \\overline{A \\cap B} = \\overline{A} \\cup \\overline{B}' },
      { name: 'Hiệu đối xứng hai tập hợp', tex: 'A \\triangle B = (A \\setminus B) \\cup (B \\setminus A) = (A \\cup B) \\setminus (A \\cap B)', level: 'advanced' },
      { name: 'Nguyên lý Bù-Trừ 2 và 3 tập hợp', tex: '|A \\cup B| = |A| + |B| - |A \\cap B|', level: 'advanced' },
    ],
    sandboxKind: 'circle_3d',
    sandboxVariant: 'venn_3d',
    defaultCamera: 'top',
    sandboxHint: 'Quan sát vùng giao A ∩ B, vùng hợp A ∪ B và hiệu A \\ B trên biểu đồ Venn 2D!',
    params: [
      { key: 'nA', label: 'Số phần tử |A|', min: 4, max: 20, step: 1, defaultValue: 12 },
      { key: 'nB', label: 'Số phần tử |B|', min: 4, max: 20, step: 1, defaultValue: 10 },
      { key: 'nAB', label: 'Phần giao |A ∩ B|', min: 0, max: 10, step: 1, defaultValue: 4 },
    ],
  },

  // -------------------- LỚP 10–12: THỐNG KÊ MÔ TẢ & MẪU SỐ LIỆU GHÉP NHÓM --------------------
  {
    id: 'g10-alg-statistics-descriptive',
    grade: 10,
    branch: 'algebra',
    difficulty: 'basic',
    branchSubLabel: 'Thống kê & Dữ liệu Lớp 10–12',
    title: 'Thống Kê Mô Tả: Trung Bình, Trung Vị, Tứ Phân Vị, Phương Sai & Độ Lệch Chuẩn',
    formulaTeX: 's^2 = \\frac{1}{n}\\sum_{i=1}^{n}(x_i - \\overline{x})^2 = \\left(\\frac{1}{n}\\sum_{i=1}^{n} x_i^2\\right) - \\overline{x}^2, \\quad s = \\sqrt{s^2}',
    subFormulaTeX: '\\Delta_Q = Q_3 - Q_1 \\quad|\\quad \\text{Ngoại lệ (Outlier)}: x < Q_1 - 1.5\\Delta_Q \\;\\lor\\; x > Q_3 + 1.5\\Delta_Q',
    symbols: [
      { symbolTeX: '\\overline{x}, M_e, M_o', meaning: 'Các số đo xu thế trung tâm: Trung bình, Trung vị (Q₂), Mốt', colorTag: 'blue' },
      { symbolTeX: 'Q_1, Q_2, Q_3', meaning: 'Ba tứ phân vị chia mẫu dữ liệu đã sắp xếp thành 4 phần bằng nhau', colorTag: 'green' },
      { symbolTeX: 's^2, s', meaning: 'Phương sai và Độ lệch chuẩn đo mức độ phân tán quanh trung bình', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Khai triển bình phương độ lệch & Tính chất tuyến tính tổng ∑',
      steps: [
        {
          stepTitle: 'Khai triển tổng bình phương độ lệch (x_i - x̄)²',
          explanation: 'Mở ngoặc $(x_i - \\overline{x})^2 = x_i^2 - 2\\overline{x}x_i + \\overline{x}^2$ rồi lấy tổng từ $i=1$ đến $n$.',
          mathTeX: '\\sum_{i=1}^{n}(x_i - \\overline{x})^2 = \\sum x_i^2 - 2\\overline{x}\\sum x_i + n\\overline{x}^2',
          sandboxPreset: { mu: 0, sigma: 1.0, bandK: 1 },
        },
        {
          stepTitle: 'Thay ∑ x_i = n·x̄ để thu công thức tính nhanh phương sai',
          explanation: 'Vì $\\sum x_i = n\\overline{x}$ nên $-2n\\overline{x}^2 + n\\overline{x}^2 = -n\\overline{x}^2$; chia hai vế cho $n$ ra ĐPCM.',
          mathTeX: 's^2 = \\frac{1}{n}\\sum_{i=1}^{n} x_i^2 - \\overline{x}^2',
          sandboxPreset: { mu: 0, sigma: 0.7, bandK: 2 },
        },
      ],
      qedTeX: 's^2 = \\frac{1}{n}\\sum_{i=1}^{n} x_i^2 - \\overline{x}^2 \\ge 0',
    },
    examples: [
      {
        title: 'Ví dụ 1: Tính phương sai & độ lệch chuẩn',
        problem: 'Cho mẫu số liệu $2, 4, 4, 6$. Tính $\\overline{x}$, $s^2$ và $s$.',
        substitutionTeX: '$\\overline{x} = 4,\\; s^2 = \\frac{(2-4)^2 + 0 + 0 + (6-4)^2}{4} = 2 \\implies s = \\sqrt{2} \\approx 1.414$',
        resultText: 'x̄ = 4, s² = 2, s = √2',
        presetParams: { mu: 0, sigma: 1.4, bandK: 1 },
      },
      {
        title: 'Ví dụ 2: Kiểm tra giá trị bất thường (Outlier)',
        problem: 'Một mẫu có $Q_1 = 10, Q_3 = 18$. Điểm $x = 32$ có phải ngoại lệ không?',
        substitutionTeX: '$\\Delta_Q = 18 - 10 = 8 \\implies Q_3 + 1.5\\Delta_Q = 18 + 12 = 30 < 32$ (Là ngoại lệ!)',
        resultText: 'Có, x = 32 là giá trị bất thường',
        presetParams: { mu: 0, sigma: 1.0, bandK: 2 },
      },
    ],
    formulaSheet: [
      { name: 'Số trung bình cộng mẫu ghép nhóm', tex: '\\overline{x} = \\frac{m_1 c_1 + m_2 c_2 + \\cdots + m_k c_k}{n} \\quad (c_i: \\text{giá trị đại diện})' },
      { name: 'Trung vị mẫu ghép nhóm (Lớp 11)', tex: 'M_e = u_m + \\frac{\\frac{n}{2} - C}{n_m}(u_{m+1} - u_m)', note: '$C$ là tần số tích lũy nhóm trước nhóm chứa trung vị' },
      { name: 'Mốt mẫu ghép nhóm (Lớp 11)', tex: 'M_o = u_m + \\frac{n_m - n_{m-1}}{(n_m - n_{m-1}) + (n_m - n_{m+1})}(u_{m+1} - u_m)' },
      { name: 'Tứ phân vị thứ r (Q₁, Q₂, Q₃) ghép nhóm', tex: 'Q_r = u_m + \\frac{\\frac{r n}{4} - C}{n_m}(u_{m+1} - u_m) \\quad (r \\in \\{1, 2, 3\\})', level: 'advanced' },
      { name: 'Khoảng biến thiên & Khoảng tứ phân vị', tex: 'R = x_{\\max} - x_{\\min};\\quad \\Delta_Q = Q_3 - Q_1' },
      { name: 'Phương sai mẫu & Phương sai hiệu chỉnh', tex: 's^2 = \\frac{1}{n}\\sum n_i(c_i - \\overline{x})^2;\\quad \\hat{s}^2 = \\frac{1}{n - 1}\\sum (x_i - \\overline{x})^2' },
      { name: 'Biến đổi tuyến tính trung bình & phương sai', tex: 'Y = aX + b \\implies \\overline{y} = a\\overline{x} + b,\\; s_Y^2 = a^2 s_X^2,\\; s_Y = |a|s_X', level: 'advanced' },
      { name: 'Hệ số tương quan tuyến tính Pearson r', tex: 'r = \\frac{\\sum (x_i - \\overline{x})(y_i - \\overline{y})}{\\sqrt{\\sum (x_i - \\overline{x})^2 \\sum (y_i - \\overline{y})^2}} \\in [-1, 1]', level: 'olympiad' },
    ],
    sandboxKind: 'function_3d',
    sandboxVariant: 'normal_gauss_3d',
    defaultCamera: 'front',
    sandboxHint: 'Thay đổi trung bình μ và độ lệch chuẩn σ để thấy độ rộng/nhọn phân bố dữ liệu biến đổi trực quan!',
    params: [
      { key: 'mu', label: 'Trung bình μ', min: -1.5, max: 1.5, step: 0.25, defaultValue: 0 },
      { key: 'sigma', label: 'Độ lệch chuẩn σ', min: 0.5, max: 1.6, step: 0.1, defaultValue: 1.0 },
      { key: 'bandK', label: 'Khoảng ±kσ', min: 1, max: 3, step: 1, defaultValue: 1 },
    ],
  },

  // -------------------- LỚP 11–12: MẶT CẦU NGOẠI TIẾP ĐA DIỆN (THPT QUỐC GIA) --------------------
  {
    id: 'g11-geo-circumscribed-spheres',
    grade: 11,
    branch: 'geometry',
    difficulty: 'advanced',
    branchSubLabel: 'Hình Không Gian 11–12 & THPT QG',
    title: 'Toàn Tập Mặt Cầu Ngoại Tiếp Khối Chóp & Lăng Trụ (Giải Nhanh)',
    formulaTeX: 'R = \\sqrt{R_{\\text{đáy}}^2 + \\frac{h^2}{4}} \\quad (SA \\perp \\text{đáy}) \\quad|\\quad R = \\frac{b^2}{2h} \\quad (\\text{Chóp đều})',
    subFormulaTeX: 'R = \\sqrt{R_{\\text{đáy}}^2 + R_{\\text{mặt bên}}^2 - \\frac{a^2}{4}} \\quad (\\text{Mặt bên } \\perp \\text{đáy, giao tuyến } a)',
    symbols: [
      { symbolTeX: 'R_{\\text{đáy}}', meaning: 'Bán kính đường tròn ngoại tiếp đa giác đáy', colorTag: 'blue' },
      { symbolTeX: 'h', meaning: 'Chiều cao khối chóp hoặc lăng trụ đứng', colorTag: 'green' },
      { symbolTeX: 'b', meaning: 'Độ dài cạnh bên của hình chóp đều', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Dựng trục đường tròn ngoại tiếp đáy & Định lý Pythagore không gian',
      steps: [
        {
          stepTitle: 'Mô hình 1: Chóp có cạnh bên SA ⊥ đáy (hoặc Lăng trụ đứng)',
          explanation: 'Dựng trục $\\Delta$ vuông góc với đáy tại tâm ngoại tiếp $O$ của đáy. Mặt phẳng trung trực của $SA$ cắt $\\Delta$ tại tâm $I$ cách đáy đúng $h/2$.',
          mathTeX: 'R = IA = \\sqrt{OA^2 + OI^2} = \\sqrt{R_{\\text{đáy}}^2 + \\frac{h^2}{4}}',
          sandboxPreset: { r: 2.5, planeH: 1.2 },
        },
        {
          stepTitle: 'Mô hình 2: Hình chóp đều cạnh bên b, đường cao h',
          explanation: 'Trong mặt phẳng chứa đường cao $SH$ và cạnh bên $SA$, đường trung trực của $SA$ cắt $SH$ tại tâm $I$: hai tam giác vuông đồng dạng cho $\\frac{SI}{SA} = \\frac{SM}{SH} \\implies R = \\frac{b^2}{2h}$.',
          mathTeX: 'R = \\frac{SA^2}{2\\cdot SH} = \\frac{b^2}{2h} = \\frac{h^2 + R_{\\text{đáy}}^2}{2h}',
          sandboxPreset: { r: 2.5, planeH: 0.75 },
        },
      ],
      qedTeX: 'R_{\\perp} = \\sqrt{R_{\\text{đáy}}^2 + \\frac{h^2}{4}}, \\quad R_{\\text{đều}} = \\frac{b^2}{2h}',
    },
    examples: [
      {
        title: 'Ví dụ 1: Chóp S.ABC có SA ⊥ đáy',
        problem: 'Đáy $ABC$ vuông tại $B$ có $AC = 6$, $SA \\perp (ABC)$ và $SA = 8$. Tính $R$ mặt cầu ngoại tiếp.',
        substitutionTeX: '$R_{\\text{đáy}} = \\frac{AC}{2} = 3 \\implies R = \\sqrt{3^2 + \\left(\\frac{8}{2}\\right)^2} = \\sqrt{9 + 16} = 5$',
        resultText: 'R = 5',
        presetParams: { r: 2.5, planeH: 1.5 },
      },
      {
        title: 'Ví dụ 2: Tứ diện đều cạnh a',
        problem: 'Tính bán kính mặt cầu ngoại tiếp tứ diện đều cạnh $a$.',
        substitutionTeX: '$h = \\frac{a\\sqrt{6}}{3} \\implies R = \\frac{a^2}{2\\cdot \\frac{a\\sqrt{6}}{3}} = \\frac{a\\sqrt{6}}{4}$',
        resultText: 'R = a√6 / 4',
        presetParams: { r: 2.4, planeH: 0.8 },
      },
    ],
    formulaSheet: [
      { name: 'Chóp có cạnh bên SA ⊥ đáy (và Lăng trụ đứng)', tex: 'R = \\sqrt{R_{\\text{đáy}}^2 + \\frac{h^2}{4}}', proofTeX: 'R^2 = OA^2 + (SA/2)^2' },
      { name: 'Hình chóp đều / Chóp có các cạnh bên bằng nhau', tex: 'R = \\frac{b^2}{2h} = \\frac{h^2 + R_{\\text{đáy}}^2}{2h}', proofTeX: '\\triangle SMI \\sim \\triangle SHA \\implies R = SA^2 / (2SH)' },
      { name: 'Chóp có mặt bên vuông góc với đáy (giao tuyến a)', tex: 'R = \\sqrt{R_{\\text{đáy}}^2 + R_{\\text{bên}}^2 - \\frac{a^2}{4}}', level: 'advanced' },
      { name: 'Tứ diện vuông tại O (OA = a, OB = b, OC = c)', tex: 'R = \\frac{\\sqrt{a^2 + b^2 + c^2}}{2}, \\quad V = \\frac{abc}{6}' },
      { name: 'Mặt cầu ngoại tiếp hình hộp chữ nhật và hình lập phương', tex: 'R_{\\text{hộp}} = \\frac{\\sqrt{a^2+b^2+c^2}}{2};\\quad R_{\\text{LP}} = \\frac{a\\sqrt{3}}{2}' },
      { name: 'Tứ diện đều cạnh a (R ngoại tiếp & r nội tiếp)', tex: 'R = \\frac{a\\sqrt{6}}{4},\\quad r = \\frac{a\\sqrt{6}}{12} = \\frac{R}{3}', level: 'advanced' },
      { name: 'Hình trụ & Hình nón nội tiếp mặt cầu', tex: 'R_{\\text{trụ}} = \\sqrt{r^2 + \\frac{h^2}{4}};\\quad R_{\\text{nón}} = \\frac{l^2}{2h} = \\frac{h^2 + r^2}{2h}' },
      { name: 'Mặt cầu nội tiếp chóp đều (r = 3V / S_tp)', tex: 'r = \\frac{3V}{S_{\\text{tp}}} = \\frac{h\\cdot r_{\\text{đáy}}}{r_{\\text{đáy}} + d_{\\text{trung đoạn}}}', level: 'advanced' },
    ],
    sandboxKind: 'solid_3d',
    sandboxVariant: 'oxyz_sphere_plane',
    defaultCamera: '3d',
    sandboxHint: 'Quan sát thiết diện đáy cắt mặt cầu bán kính R tại khoảng cách d = h/2 → R² = R_đáy² + d²!',
    params: [
      { key: 'r', label: 'Bán kính mặt cầu R', min: 1.5, max: 3.0, step: 0.25, defaultValue: 2.5 },
      { key: 'planeH', label: 'Khoảng cách d = h/2', min: 0, max: 2.75, step: 0.25, defaultValue: 1.25 },
    ],
  },

  // -------------------- LỚP 12 & ĐẠI HỌC / OLYMPIAD: HÀM HYPERBOLIC & CHUỖI SỐ --------------------
  {
    id: 'g12-alg-hyperbolic-series',
    grade: 12,
    branch: 'algebra',
    difficulty: 'olympiad',
    branchSubLabel: 'Giải tích Nâng cao & Chuỗi số',
    title: 'Hàm Hyperbolic (sinh, cosh, tanh) & Tiêu Chuẩn Hội Tụ Chuỗi Số',
    formulaTeX: '\\sinh x = \\frac{e^x - e^{-x}}{2}, \\quad \\cosh x = \\frac{e^x + e^{-x}}{2}, \\quad \\cosh^2 x - \\sinh^2 x = 1',
    subFormulaTeX: '\\sum_{n=1}^{\\infty} \\frac{1}{n^p} \\text{ hội tụ} \\iff p > 1 \\quad|\\quad \\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6} \\; (\\text{Basel})',
    symbols: [
      { symbolTeX: '\\sinh x, \\cosh x', meaning: 'Phần lẻ và phần chẵn của hàm mũ eˣ; tham số hóa nhánh Hypebol x² - y² = 1', colorTag: 'blue' },
      { symbolTeX: '\\sum u_n', meaning: 'Chuỗi số vô hạn hội tụ khi dãy tổng riêng S_N có giới hạn hữu hạn', colorTag: 'green' },
    ],
    proof: {
      methodName: 'Khai triển định nghĩa eˣ & So sánh tích phân / Tỉ số D\'Alembert',
      steps: [
        {
          stepTitle: 'Chứng minh đẳng thức cơ bản cosh²x - sinh²x = 1',
          explanation: 'Dùng $\\cosh x + \\sinh x = e^x$ và $\\cosh x - \\sinh x = e^{-x}$ rồi nhân hai vế.',
          mathTeX: '\\cosh^2 x - \\sinh^2 x = (\\cosh x + \\sinh x)(\\cosh x - \\sinh x) = e^x \\cdot e^{-x} = 1',
          sandboxPreset: { base: 2.72, x0: 1.0 },
        },
        {
          stepTitle: 'Tiêu chuẩn tỉ số D\'Alembert cho chuỗi số dương',
          explanation: 'Nếu $\\lim \\frac{u_{n+1}}{u_n} = L < 1$, từ $n \\ge N$ ta có $u_{n+1} \\le q u_n$ với $L < q < 1$, nên chuỗi bị chặn trên bởi cấp số nhân hội tụ.',
          mathTeX: 'L = \\lim_{n\\to\\infty}\\frac{u_{n+1}}{u_n} < 1 \\implies \\sum u_n \\text{ hội tụ};\\quad L > 1 \\implies \\text{phân kỳ}',
          sandboxPreset: { base: 2.72, x0: 0.5 },
        },
      ],
      qedTeX: '\\cosh^2 x - \\sinh^2 x = 1; \\quad (\\sinh x)\' = \\cosh x, \\; (\\cosh x)\' = \\sinh x',
    },
    examples: [
      {
        title: 'Ví dụ 1: Tích phân bằng phép thế x = sinh t',
        problem: 'Tính nguyên hàm $I = \\int \\frac{dx}{\\sqrt{x^2 + 1}}$.',
        substitutionTeX: 'Đặt $x = \\sinh t \\Rightarrow dx = \\cosh t\\,dt,\\; \\sqrt{x^2+1} = \\cosh t \\implies I = t + C = \\ln(x + \\sqrt{x^2+1}) + C$',
        resultText: 'arsinh(x) + C = ln(x + √(x²+1)) + C',
        presetParams: { base: 2.72, x0: 1.2 },
      },
      {
        title: 'Ví dụ 2: Kiểm tra hội tụ chuỗi ∑ n / 2ⁿ',
        problem: 'Xét sự hội tụ và tính tổng $S = \\sum_{n=1}^{\\infty} \\frac{n}{2^n}$.',
        substitutionTeX: '$L = \\lim \\frac{n+1}{2n} = \\frac{1}{2} < 1$ (Hội tụ); từ $\\sum nx^n = \\frac{x}{(1-x)^2} \\implies S = 2$',
        resultText: 'Hội tụ, tổng S = 2',
        presetParams: { base: 2.0, x0: 1.5 },
      },
    ],
    formulaSheet: [
      { name: 'Định nghĩa sinh, cosh, tanh & đẳng thức cơ bản', tex: '\\cosh^2 x - \\sinh^2 x = 1;\\quad 1 - \\tanh^2 x = \\frac{1}{\\cosh^2 x}' },
      { name: 'Công thức cộng & nhân đôi Hyperbolic', tex: '\\sinh(a\\pm b)=\\sinh a\\cosh b\\pm\\cosh a\\sinh b;\\quad \\cosh 2x = \\cosh^2 x + \\sinh^2 x' },
      { name: 'Đạo hàm & Nguyên hàm Hyperbolic', tex: '(\\sinh x)\' = \\cosh x,\\; (\\cosh x)\' = \\sinh x,\\; (\\tanh x)\' = \\frac{1}{\\cosh^2 x}' },
      { name: 'Hàm Hyperbolic ngược dạng Logarit', tex: '\\text{arsinh}\\,x = \\ln(x + \\sqrt{x^2 + 1});\\quad \\text{arcosh}\\,x = \\ln(x + \\sqrt{x^2 - 1})\\; (x\\ge 1)', level: 'advanced' },
      { name: 'Điều kiện cần hội tụ & Chuỗi hình học', tex: '\\sum u_n \\text{ hội tụ} \\implies \\lim u_n = 0;\\quad \\sum_{n=0}^{\\infty} q^n = \\frac{1}{1-q}\\; (|q|<1)' },
      { name: 'Chuỗi điều hòa p-series (Riemann)', tex: '\\sum_{n=1}^{\\infty} \\frac{1}{n^p} \\text{ hội tụ} \\iff p > 1;\\quad \\sum_{n=1}^{\\infty}\\frac{1}{n} = +\\infty' },
      { name: 'Tiêu chuẩn D\'Alembert & Tiêu chuẩn căn Cauchy', tex: '\\lim \\frac{u_{n+1}}{u_n} < 1 \\text{ hoặc } \\lim \\sqrt[n]{u_n} < 1 \\implies \\sum u_n \\text{ hội tụ}', level: 'advanced' },
      { name: 'Tiêu chuẩn Leibniz cho chuỗi đan dấu', tex: 'a_n \\searrow 0 \\implies \\sum_{n=1}^{\\infty} (-1)^{n-1} a_n \\text{ hội tụ},\\quad |R_N| \\le a_{N+1}', level: 'advanced' },
      { name: 'Bài toán Basel của Euler & Chuỗi Mercator', tex: '\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6};\\quad \\sum_{n=1}^{\\infty} \\frac{(-1)^{n-1}}{n} = \\ln 2;\\quad \\sum_{n=0}^{\\infty}\\frac{(-1)^n}{2n+1} = \\frac{\\pi}{4}', level: 'olympiad' },
      { name: 'Chuỗi Fourier Sóng vuông & Tổng hợp Epicycle', tex: 'f(t) = \\frac{4}{\\pi}\\sum_{k=1}^{\\infty} \\frac{\\sin((2k-1)t)}{2k-1}', note: 'Phân tích mọi hàm tuần hoàn thành tổng các sóng Sin quay tròn', level: 'olympiad' },
    ],
    sandboxKind: 'function_3d',
    sandboxVariant: 'exp_log',
    defaultCamera: 'front',
    sandboxHint: 'Quan sát đường cong hàm mũ eˣ và logarit ln(x) — hai thành phần tạo nên sinh(x), cosh(x) và chuỗi Taylor!',
    params: [
      { key: 'base', label: 'Cơ số a (e ≈ 2.72)', min: 1.5, max: 3.5, step: 0.1, defaultValue: 2.7 },
      { key: 'x0', label: 'Điểm khảo sát x₀', min: 0.5, max: 3.0, step: 0.25, defaultValue: 1.0 },
    ],
  },
];
