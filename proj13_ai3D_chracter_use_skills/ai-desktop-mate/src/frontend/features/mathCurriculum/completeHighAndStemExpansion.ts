/**
 * Complete High School (Grades 10-12 & 2025 Exam) and University / STEM AI Expansion:
 * 15 comprehensive lessons filling every remaining high school chapter and bridging
 * directly into Calculus II/III, Signal Processing, Stochastic Processes, and AI Optimization.
 * Strictly zero emojis.
 */

import type { MathLessonItem } from './types';

export const COMPLETE_HIGH_AND_STEM_EXPANSION_LESSONS: MathLessonItem[] = [
  // =========================================================================
  // GOI 3: THPT & THI TOT NGHIEP 2025+ (10 BAI)
  // =========================================================================

  {
    id: 'g10-alg-general-functions',
    grade: 10,
    branch: 'algebra',
    difficulty: 'basic',
    branchSubLabel: 'Đại số • Hàm số tổng quát',
    title: 'Hàm Số Tổng Quát: Tập Xác Định, Chẵn – Lẻ, Đơn Điệu & Tịnh Tiến',
    topics: ['equations', 'calculus'],
    formulaTeX:
      'f(-x) = f(x) \\;(\\text{Chẵn: đối xứng } Oy) \\quad|\\quad f(-x) = -f(x) \\;(\\text{Lẻ: đối xứng } O)',
    subFormulaTeX:
      'y = f(x - a) + b \\iff \\text{Tịnh tiến đồ thị } (C) \\text{ theo } \\vec{v} = (a; b)',
    symbols: [
      { symbolTeX: 'D', meaning: 'Tập xác định (phải là tập đối xứng: ∀x ∈ D ⇒ -x ∈ D thì mới xét chẵn lẻ)', colorTag: 'blue' },
      { symbolTeX: 'f(x_1) < f(x_2)', meaning: 'Đồng biến trên K nếu ∀x1 < x2 thuộc K đều giữ nguyên chiều', colorTag: 'green' },
      { symbolTeX: '\\vec{v} = (a; b)', meaning: 'Vectơ tịnh tiến: sang phải a đơn vị (a > 0), lên trên b đơn vị (b > 0)', colorTag: 'amber' },
      { symbolTeX: 'y = |f(x)|,\\; f(|x|)', meaning: 'Hai phép lấy đối xứng đồ thị qua trục Ox và trục Oy siêu kinh điển', colorTag: 'rose' },
    ],
    proof: {
      methodName: 'Quy tắc biến đổi đồ thị từ hàm gốc y = f(x)',
      steps: [
        {
          stepTitle: 'Kiểm tra tính đối xứng của tập xác định D',
          explanation:
            'Nếu tồn tại $x_0 \\in D$ nhưng $-x_0 \\notin D$ (ví dụ $D = [0; +\\infty)$) thì hàm số lập tức KHÔNG chẵn, KHÔNG lẻ mà không cần tính $f(-x)$.',
          mathTeX: '\\forall x \\in D \\implies -x \\in D \\quad (\\text{Điều kiện cần tiên quyết})',
          sandboxPreset: { mode: 0, p: -3, q: 0 },
        },
        {
          stepTitle: 'Phân biệt f(x - a) dịch PHẢI và f(x + a) dịch TRÁI',
          explanation:
            'Để điểm $(x; y)$ thuộc $y = f(x-a)$ đạt cùng tung độ với điểm $(x_0; y)$ của đồ thị gốc, ta cần $x - a = x_0 \\Leftrightarrow x = x_0 + a$. Vì vậy trừ $a$ bên trong ngoặc làm đồ thị dịch sang PHẢI $a$ đơn vị!',
          mathTeX: 'M(x_0; f(x_0)) \\xrightarrow{T_{\\vec{v}(a; b)}} M\'(x_0 + a; f(x_0) + b) \\in (C\'): y = f(x - a) + b',
          sandboxPreset: { mode: 1, p: -2, q: 1 },
        },
      ],
      qedTeX: 'y = |f(x)|: \\text{Giữ phần } y \\ge 0, \\text{ lật phần } y < 0 \\text{ lên qua } Ox',
    },
    examples: [
      {
        title: 'Xét tính chẵn lẻ hàm phân thức chứa trị tuyệt đối',
        problem: 'Xét tính chẵn lẻ của hàm số $y = f(x) = \\frac{|x + 2| - |x - 2|}{x^2 + 1}$.',
        substitutionTeX:
          '$D = \\mathbb{R}$ đối xứng. $f(-x) = \\frac{|-x+2| - |-x-2|}{(-x)^2+1} = \\frac{|x-2| - |x+2|}{x^2+1} = -f(x)$',
        resultText: 'Hàm số LẺ (đồ thị đối xứng qua gốc tọa độ O)',
        presetParams: { mode: 0, p: -3, q: 0 },
      },
      {
        title: 'Tìm tập xác định kết hợp căn và mẫu số',
        problem: 'Tìm tập xác định của $y = \\frac{\\sqrt{x + 3}}{x^2 - 4}$.',
        substitutionTeX: '$\\begin{cases} x + 3 \\ge 0 \\\\ x^2 - 4 \\ne 0 \\end{cases} \\iff \\begin{cases} x \\ge -3 \\\\ x \\ne \\pm 2 \\end{cases}$',
        resultText: 'D = [-3; +∞) \\ {-2; 2}',
        presetParams: { mode: 2, p: 1, q: 1 },
      },
    ],
    formulaSheet: [
      { name: '3 điều kiện tập xác định cơ bản', tex: '\\frac{A}{B}: B \\ne 0; \\quad \\sqrt{A}: A \\ge 0; \\quad \\frac{A}{\\sqrt{B}}: B > 0' },
      { name: 'Tỉ số biến thiên (Xét đơn điệu không cần đạo hàm)', tex: 'T = \\frac{f(x_2) - f(x_1)}{x_2 - x_1} > 0 \\text{ (Đồng biến)}, \\quad T < 0 \\text{ (Nghịch biến)}' },
      { name: 'Đồ thị y = |f(x)| (Phép lật qua Ox)', tex: '\\text{Giữ nguyên } (C) \\text{ phía trên } Ox; \\text{ lấy đối xứng phần dưới } Ox \\text{ lên trên}' },
      { name: 'Đồ thị y = f(|x|) (Hàm chẵn hóa qua Oy)', tex: '\\text{Bỏ phần trái } Oy; \\text{ giữ phần phải } Oy \\text{ rồi lấy đối xứng qua } Oy', level: 'advanced' },
      { name: 'Tịnh tiến và co giãn đồ thị', tex: 'y = f(x - a) + b \\text{ (dịch } (a; b)); \\quad y = k f(x) \\text{ (co giãn trục } Oy \\text{ hệ số } k)' },
    ],
    pitfalls: [
      'Nhầm dấu phép tịnh tiến ngang: $y = f(x + 2)$ dịch sang TRÁI 2 đơn vị (không phải sang phải!), còn $y = f(x - 2)$ mới dịch sang PHẢI 2 đơn vị.',
      'Quên kiểm tra tập xác định đối xứng trước khi kết luận chẵn/lẻ: ví dụ $y = \\sqrt{x^2}$ có $D=\\mathbb{R}$ chẵn, nhưng $y = (\\sqrt{x})^2$ có $D=[0;+\\infty)$ nên KHÔNG chẵn không lẻ!',
    ],
    sandboxKind: 'function_3d',
    sandboxVariant: 'function_graphs_4_types',
    sandboxHint: 'Đổi mode đồ thị (bậc 3, trùng phương, phân thức) và kéo p, q để quan sát tâm đối xứng, trục đối xứng và dịch chuyển đồ thị.',
    params: [
      { key: 'mode', label: 'Dạng đồ thị (0: Lẻ/Bậc 3, 1: Chẵn/Bậc 4, 2: Phân thức)', min: 0, max: 3, step: 1, defaultValue: 0 },
      { key: 'p', label: 'Hệ số biến dạng p', min: -4, max: 4, step: 0.5, defaultValue: -3 },
      { key: 'q', label: 'Dịch chuyển dọc q', min: -3, max: 3, step: 0.5, defaultValue: 0 },
    ],
  },

  {
    id: 'g10-alg-radical-abs-eq',
    grade: 10,
    branch: 'algebra',
    difficulty: 'basic',
    branchSubLabel: 'Đại số • Phương trình quy về bậc hai',
    title: 'Phương Trình Chứa Căn & Chứa Trị Tuyệt Đối',
    topics: ['equations'],
    formulaTeX:
      '\\sqrt{f(x)} = g(x) \\iff \\begin{cases} g(x) \\ge 0 \\\\ f(x) = [g(x)]^2 \\end{cases} \\quad|\\quad \\sqrt{f(x)} = \\sqrt{g(x)} \\iff \\begin{cases} f(x) \\ge 0 \\;(\\text{hoặc } g \\ge 0) \\\\ f(x) = g(x) \\end{cases}',
    subFormulaTeX:
      '|f(x)| = g(x) \\iff \\begin{cases} g(x) \\ge 0 \\\\ f(x) = g(x) \\;\\lor\\; f(x) = -g(x) \\end{cases}',
    symbols: [
      { symbolTeX: 'g(x) \\ge 0', meaning: 'Điều kiện KHÔNG ÂM bắt buộc của vế phải trước khi bình phương khử căn', colorTag: 'rose' },
      { symbolTeX: 'f(x) = [g(x)]^2', meaning: 'Khi f(x) = g²(x) thì f(x) tự động ≥ 0 nên KHÔNG cần giải thêm điều kiện f(x) ≥ 0', colorTag: 'blue' },
      { symbolTeX: 't = \\sqrt{u(x)} \\ge 0', meaning: 'Đặt ẩn phụ cho phương trình chứa căn và đa thức đồng bậc hoặc liên hợp', colorTag: 'green' },
    ],
    proof: {
      methodName: 'Tại sao khi giải √f(x) = g(x) chỉ cần đặt g(x) ≥ 0 mà không cần f(x) ≥ 0?',
      steps: [
        {
          stepTitle: 'Bình phương hai vế không âm là phép biến đổi tương đương',
          explanation:
            'Với $A \\ge 0$ và $B \\ge 0$, ta có $A = B \\iff A^2 = B^2$. Vì $\\sqrt{f(x)} \\ge 0$ hiển nhiên, ta chỉ cần ép thêm $g(x) \\ge 0$ rồi bình phương hai vế được $f(x) = [g(x)]^2$.',
          mathTeX: '\\sqrt{f(x)} = g(x) \\implies g(x) \\ge 0 \\;\\land\\; f(x) = [g(x)]^2',
          sandboxPreset: { a: 1, b: -3, c: 2 },
        },
        {
          stepTitle: 'Chiều đảo tự động bảo đảm f(x) ≥ 0',
          explanation:
            'Vì $f(x) = [g(x)]^2 \\ge 0$ với mọi $x$, điều kiện dưới dấu căn tự động thỏa mãn! Nhờ đó ta bỏ được bước giải bất phương trình $f(x) \\ge 0$ cồng kềnh, rút gọn 50% thời gian làm bài.',
          mathTeX: 'f(x) = [g(x)]^2 \\ge 0 \\implies \\sqrt{f(x)} = |g(x)| = g(x) \\;(\\text{vì } g(x) \\ge 0)',
          sandboxPreset: { a: 1, b: -5, c: 4 },
        },
      ],
      qedTeX: '\\sqrt{f(x)} = g(x) \\iff g(x) \\ge 0 \\;\\land\\; f(x) = g^2(x)',
    },
    examples: [
      {
        title: 'Giải phương trình √(2x² - 3x + 1) = x - 1',
        problem: 'Giải phương trình $\\sqrt{2x^2 - 3x + 1} = x - 1$.',
        substitutionTeX:
          '$\\begin{cases} x - 1 \\ge 0 \\\\ 2x^2 - 3x + 1 = (x-1)^2 \\end{cases} \\iff \\begin{cases} x \\ge 1 \\\\ x^2 - x = 0 \\end{cases} \\iff \\begin{cases} x \\ge 1 \\\\ x \\in \\{0; 1\\} \\end{cases}$',
        resultText: 'x = 1 (loại nghiệm ngoại lai x = 0)',
        presetParams: { a: 1, b: -1, c: 0 },
      },
      {
        title: 'Đặt ẩn phụ cho phương trình căn bậc hai không mẫu mực',
        problem: 'Giải phương trình $x^2 - 4x + \\sqrt{x^2 - 4x + 5} = 1$.',
        substitutionTeX:
          'Đặt $t = \\sqrt{x^2 - 4x + 5} \\ge 1 \\implies x^2 - 4x = t^2 - 5$. PT thành $t^2 + t - 6 = 0 \\iff t = 2$ (nhận) hoặc $t = -3$ (loại). Với $t=2 \\implies x^2 - 4x + 1 = 0$.',
        resultText: 'x = 2 ± √3',
        presetParams: { a: 1, b: -4, c: 1 },
      },
    ],
    formulaSheet: [
      { name: 'Dạng 1: √f(x) = √g(x)', tex: '\\begin{cases} f(x) \\ge 0 \\;(\\text{chọn cái đơn giản hơn}) \\\\ f(x) = g(x) \\end{cases}' },
      { name: 'Dạng 2: √f(x) = g(x)', tex: '\\begin{cases} g(x) \\ge 0 \\\\ f(x) = g^2(x) \\end{cases}' },
      { name: 'Dạng 3: |f(x)| = |g(x)|', tex: 'f(x) = g(x) \\quad \\lor \\quad f(x) = -g(x) \\quad (\\text{hoặc } f^2(x) = g^2(x))' },
      { name: 'Dạng 4: |f(x)| = g(x)', tex: '\\begin{cases} g(x) \\ge 0 \\\\ f(x) = g(x) \\;\\lor\\; f(x) = -g(x) \\end{cases}' },
      { name: 'Bất phương trình căn √f(x) < g(x)', tex: '\\begin{cases} f(x) \\ge 0 \\\\ g(x) > 0 \\\\ f(x) < g^2(x) \\end{cases}', level: 'advanced' },
      { name: 'Bất phương trình căn √f(x) > g(x)', tex: '\\begin{cases} g(x) < 0 \\\\ f(x) \\ge 0 \\end{cases} \\;\\lor\\; \\begin{cases} g(x) \\ge 0 \\\\ f(x) > g^2(x) \\end{cases}', level: 'advanced' },
    ],
    pitfalls: [
      'Bình phương hai vế của $\\sqrt{f(x)} = g(x)$ mà QUÊN điều kiện $g(x) \\ge 0$ (hoặc quên thử lại nghiệm vào phương trình gốc) dẫn đến nhận nghiệm ngoại lai.',
      'Với bất phương trình $\\sqrt{f(x)} > g(x)$, quên xét trường hợp vế phải âm ($g(x) < 0 \\land f(x) \\ge 0$) làm mất sạch cả một khoảng nghiệm lớn!',
    ],
    sandboxKind: 'function_3d',
    sandboxVariant: 'quadratic',
    sandboxHint: 'Điều chỉnh hệ số a, b, c của phương trình bậc hai hệ quả sau khi khử căn/trị tuyệt đối để thấy giao điểm với trục Ox.',
    params: [
      { key: 'a', label: 'Hệ số a', min: -3, max: 3, step: 0.5, defaultValue: 1 },
      { key: 'b', label: 'Hệ số b', min: -6, max: 6, step: 0.5, defaultValue: -3 },
      { key: 'c', label: 'Hệ số c', min: -5, max: 5, step: 0.5, defaultValue: 2 },
    ],
  },

  {
    id: 'g10-geo-vectors-basics',
    grade: 10,
    branch: 'geometry',
    difficulty: 'basic',
    branchSubLabel: 'Hình học • Vectơ phẳng',
    title: 'Vectơ Phẳng: Quy Tắc 3 Điểm, Hình Bình Hành, Trung Điểm & Trọng Tâm',
    topics: ['triangle'],
    formulaTeX:
      '\\overrightarrow{AB} + \\overrightarrow{BC} = \\overrightarrow{AC} \\quad|\\quad \\overrightarrow{AB} - \\overrightarrow{AC} = \\overrightarrow{CB}',
    subFormulaTeX:
      'I \\text{ trung điểm } AB \\iff \\overrightarrow{IA} + \\overrightarrow{IB} = \\vec{0}; \\quad G \\text{ trọng tâm } \\triangle ABC \\iff \\overrightarrow{GA} + \\overrightarrow{GB} + \\overrightarrow{GC} = \\vec{0}',
    symbols: [
      { symbolTeX: '\\overrightarrow{AB} + \\overrightarrow{AD} = \\overrightarrow{AC}', meaning: 'Quy tắc Hình bình hành ABCD (hai vectơ chung gốc A cộng thành đường chéo AC)', colorTag: 'blue' },
      { symbolTeX: '\\overrightarrow{MA} + \\overrightarrow{MB} = 2\\overrightarrow{MI}', meaning: 'Hệ thức trung điểm với điểm M bất kỳ (vũ khí chứng minh đẳng thức vectơ mạnh nhất)', colorTag: 'green' },
      { symbolTeX: '\\overrightarrow{AB} = k\\overrightarrow{AC}', meaning: 'Điều kiện cần và đủ để 3 điểm A, B, C thẳng hàng (k ∈ R)', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Chứng minh quy tắc Trung điểm & Trọng tâm cho điểm M tùy ý',
      steps: [
        {
          stepTitle: 'Chèn điểm I (trung điểm AB) bằng quy tắc 3 điểm',
          explanation:
            'Với mọi điểm $M$ trong mặt phẳng, chèn trung điểm $I$ vào $\\overrightarrow{MA} + \\overrightarrow{MB}$. Vì $\\overrightarrow{IA} + \\overrightarrow{IB} = \\vec{0}$, tổng rút gọn đẹp thành $2\\overrightarrow{MI}$.',
          mathTeX: '\\overrightarrow{MA} + \\overrightarrow{MB} = (\\overrightarrow{MI} + \\overrightarrow{IA}) + (\\overrightarrow{MI} + \\overrightarrow{IB}) = 2\\overrightarrow{MI}',
          sandboxPreset: { ux: 4, uy: 1, vx: 1, vy: 3 },
        },
        {
          stepTitle: 'Chèn trọng tâm G của tam giác ABC',
          explanation:
            'Tương tự, chèn $G$ vào $\\overrightarrow{MA} + \\overrightarrow{MB} + \\overrightarrow{MC}$ và dùng tính chất $\\overrightarrow{GA} + \\overrightarrow{GB} + \\overrightarrow{GC} = \\vec{0}$. Từ đây suy ngay tọa độ trọng tâm $G = \\frac{A+B+C}{3}$.',
          mathTeX: '\\overrightarrow{MA} + \\overrightarrow{MB} + \\overrightarrow{MC} = 3\\overrightarrow{MG} \\implies \\vec{g} = \\frac{\\vec{a} + \\vec{b} + \\vec{c}}{3}',
          sandboxPreset: { ux: 3, uy: 2, vx: -1, vy: 3 },
        },
      ],
      qedTeX: '\\overrightarrow{MA} + \\overrightarrow{MB} + \\overrightarrow{MC} = 3\\overrightarrow{MG} \\;\\;\\forall M',
    },
    examples: [
      {
        title: 'Phân tích vectơ theo hai vectơ gốc không cùng phương',
        problem: 'Cho $\\triangle ABC$ có $M$ là trung điểm $BC$, $G$ là trọng tâm. Biểu diễn $\\overrightarrow{AG}$ theo $\\overrightarrow{AB}$ và $\\overrightarrow{AC}$.',
        substitutionTeX:
          '$\\overrightarrow{AM} = \\frac{1}{2}(\\overrightarrow{AB} + \\overrightarrow{AC})$, mà $\\overrightarrow{AG} = \\frac{2}{3}\\overrightarrow{AM}$',
        resultText: 'AG = (1/3)AB + (1/3)AC',
        presetParams: { ux: 4, uy: 0, vx: 1.5, vy: 3 },
      },
      {
        title: 'Tìm độ dài tổng hai vectơ bằng quy tắc hình bình hành',
        problem: 'Cho hình vuông $ABCD$ cạnh $a$. Tính độ dài $|\\overrightarrow{AB} + \\overrightarrow{AD}|$ và $|\\overrightarrow{AB} - \\overrightarrow{AD}|$.',
        substitutionTeX:
          '$|\\overrightarrow{AB} + \\overrightarrow{AD}| = |\\overrightarrow{AC}| = a\\sqrt{2}$; $|\\overrightarrow{AB} - \\overrightarrow{AD}| = |\\overrightarrow{DB}| = a\\sqrt{2}$',
        resultText: 'a√2 và a√2',
        presetParams: { ux: 3, uy: 0, vx: 0, vy: 3 },
      },
    ],
    formulaSheet: [
      { name: 'Quy tắc 3 điểm (Phép cộng nối đuôi)', tex: '\\overrightarrow{AB} + \\overrightarrow{BC} = \\overrightarrow{AC} \\quad (\\text{Chèn điểm } M: \\overrightarrow{AB} = \\overrightarrow{AM} + \\overrightarrow{MB})' },
      { name: 'Quy tắc hiệu (Chung gốc, đọc ngược)', tex: '\\overrightarrow{OB} - \\overrightarrow{OA} = \\overrightarrow{AB} \\quad (\\text{Sau trừ Trước!})' },
      { name: 'Quy tắc Hình bình hành', tex: 'ABCD \\text{ là hình bình hành} \\iff \\overrightarrow{AB} + \\overrightarrow{AD} = \\overrightarrow{AC}' },
      { name: 'Hệ thức Trung điểm & Trọng tâm', tex: '\\overrightarrow{MA} + \\overrightarrow{MB} = 2\\overrightarrow{MI}; \\qquad \\overrightarrow{MA} + \\overrightarrow{MB} + \\overrightarrow{MC} = 3\\overrightarrow{MG}' },
      { name: 'Tâm tỉ cự & Ba điểm thẳng hàng', tex: '\\alpha \\overrightarrow{IA} + \\beta \\overrightarrow{IB} = \\vec{0} \\;(\\alpha + \\beta \\ne 0) \\implies \\overrightarrow{MI} = \\frac{\\alpha\\overrightarrow{MA} + \\beta\\overrightarrow{MB}}{\\alpha + \\beta}', level: 'advanced' },
    ],
    pitfalls: [
      'Đọc ngược thứ tự quy tắc trừ: $\\overrightarrow{AB} - \\overrightarrow{AC} = \\overrightarrow{CB}$ (đi từ ngọn vectơ trừ sang ngọn vectơ bị trừ), rất nhiều bạn viết nhầm thành $\\overrightarrow{BC}$!',
      'Nhầm độ dài tổng với tổng độ dài: $|\\vec{u} + \\vec{v}| \\le |\\vec{u}| + |\\vec{v}|$ (chỉ bằng khi $\\vec{u}, \\vec{v}$ cùng hướng!).',
    ],
    sandboxKind: 'vector_3d',
    sandboxVariant: 'dot_2d',
    sandboxHint: 'Thay đổi tọa độ u và v để quan sát trực tiếp vectơ tổng u + v (đường chéo hình bình hành tím) biến thiên theo phương và độ lớn.',
    params: [
      { key: 'ux', label: 'Hoành độ ux', min: -4, max: 4, step: 0.5, defaultValue: 3.5 },
      { key: 'uy', label: 'Tung độ uy', min: -3, max: 3, step: 0.5, defaultValue: 0.5 },
      { key: 'vx', label: 'Hoành độ vx', min: -4, max: 4, step: 0.5, defaultValue: 1.5 },
      { key: 'vy', label: 'Tung độ vy', min: -3, max: 3, step: 0.5, defaultValue: 3 },
    ],
  },

  {
    id: 'g11-geo-space-parallel',
    grade: 11,
    branch: 'geometry',
    difficulty: 'basic',
    branchSubLabel: 'Hình học không gian • Quan hệ song song',
    title: 'Quan Hệ Song Song Không Gian: Giao Tuyến, Thiết Diện & 3 Mặt Phẳng',
    topics: ['space_3d'],
    formulaTeX:
      '\\begin{cases} d \\not\\subset (P) \\\\ d \\parallel a \\subset (P) \\end{cases} \\implies d \\parallel (P) \\quad|\\quad \\begin{cases} a, b \\subset (P),\\; a \\cap b = I \\\\ a \\parallel (Q),\\; b \\parallel (Q) \\end{cases} \\implies (P) \\parallel (Q)',
    subFormulaTeX:
      '\\text{Giao tuyến song song: } (P) \\supset a,\\; (Q) \\supset b,\\; a \\parallel b,\\; (P) \\cap (Q) = d \\implies d \\parallel a \\parallel b',
    symbols: [
      { symbolTeX: 'd \\parallel (P)', meaning: 'Đường thẳng d song song mặt phẳng (P) khi d song song với ít nhất 1 đường thẳng nằm trong (P)', colorTag: 'blue' },
      { symbolTeX: '(P) \\parallel (Q)', meaning: 'Hai mặt phẳng song song khi (P) chứa 2 đường cắt nhau cùng song song với (Q)', colorTag: 'green' },
      { symbolTeX: 'd = (P) \\cap (Q)', meaning: 'Giao tuyến của hai mặt phẳng phân biệt có điểm chung', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Định lý 3 đường giao tuyến và cách dựng thiết diện song song',
      steps: [
        {
          stepTitle: 'Định lý giao tuyến của 3 mặt phẳng đôi một cắt nhau',
          explanation:
            'Nếu 3 mặt phẳng $(P), (Q), (R)$ đôi một cắt nhau theo 3 giao tuyến phân biệt $a, b, c$, thì 3 giao tuyến này HOẶC đồng quy tại một điểm $I$, HOẶC đôi một song song với nhau.',
          mathTeX: 'a = (Q)\\cap(R),\\; b = (R)\\cap(P),\\; c = (P)\\cap(Q) \\implies (a \\parallel b \\parallel c) \\;\\lor\\; (a, b, c \\text{ đồng quy})',
          sandboxPreset: { sa: 3.4, ab: 3.2, ac: 3.0 },
        },
        {
          stepTitle: 'Hệ quả dựng thiết diện qua M song song với đường thẳng a',
          explanation:
            'Nếu mặt phẳng thiết diện $(\\alpha)$ đi qua điểm $M$ thuộc mặt $(SCD)$ và song song với cạnh đáy $CD$, thì giao tuyến của $(\\alpha)$ với $(SCD)$ PHẢI là đường thẳng qua $M$ song song với $CD$.',
          mathTeX: '\\begin{cases} M \\in (\\alpha) \\cap (SCD) \\\\ CD \\parallel (\\alpha),\\; CD \\subset (SCD) \\end{cases} \\implies (\\alpha) \\cap (SCD) = Mx \\parallel CD',
          sandboxPreset: { sa: 4.0, ab: 3.0, ac: 3.5 },
        },
      ],
      qedTeX: '\\text{Mọi mặt phẳng } (R) \\text{ cắt } (P) \\parallel (Q) \\text{ theo 2 giao tuyến song song } a \\parallel b',
    },
    examples: [
      {
        title: 'Tìm giao tuyến hình chóp có đáy là hình thang',
        problem: 'Cho hình chóp $S.ABCD$ có đáy $ABCD$ là hình thang ($AB \\parallel CD$). Tìm giao tuyến của $(SAB)$ và $(SCD)$.',
        substitutionTeX:
          'Điểm chung thứ nhất: $S \\in (SAB) \\cap (SCD)$. Hai mặt chứa hai đường song song $AB \\subset (SAB)$, $CD \\subset (SCD)$ với $AB \\parallel CD$.',
        resultText: '(SAB) ∩ (SCD) = Sx (Sx // AB // CD)',
        presetParams: { sa: 3.2, ab: 3.4, ac: 2.8 },
      },
      {
        title: 'Chứng minh đường thẳng song song mặt phẳng bằng đường trung bình',
        problem: 'Cho tứ diện $ABCD$. Gọi $M, N$ là trung điểm $AB, AC$. Chứng minh $MN \\parallel (BCD)$.',
        substitutionTeX:
          '$MN$ là đường trung bình $\\triangle ABC \\Rightarrow MN \\parallel BC$. Mà $BC \\subset (BCD)$ và $MN \\not\\subset (BCD)$.',
        resultText: 'MN // (BCD)',
        presetParams: { sa: 3.6, ab: 3.0, ac: 3.0 },
      },
    ],
    formulaSheet: [
      { name: 'Chứng minh đường // mặt', tex: 'd \\not\\subset (P),\\; a \\subset (P),\\; d \\parallel a \\implies d \\parallel (P)' },
      { name: 'Tìm giao tuyến nhờ đường // mặt', tex: 'd \\parallel (P),\\; d \\subset (Q),\\; (P)\\cap(Q) = \\Delta \\implies \\Delta \\parallel d' },
      { name: 'Chứng minh mặt // mặt', tex: 'a, b \\subset (P),\\; a \\cap b = I,\\; a \\parallel (Q),\\; b \\parallel (Q) \\implies (P) \\parallel (Q)' },
      { name: 'Tính chất cắt 2 mặt phẳng song song', tex: '(P) \\parallel (Q),\\; (R) \\cap (P) = a,\\; (R) \\cap (Q) = b \\implies a \\parallel b' },
      { name: 'Định lý Thales trong không gian', tex: '(P) \\parallel (Q) \\parallel (R) \\implies \\frac{AB}{A\'B\'} = \\frac{BC}{B\'C\'} = \\frac{AC}{A\'C\'}', level: 'advanced' },
    ],
    pitfalls: [
      'Khi chứng minh $d \\parallel (P)$ mà QUÊN ghi điều kiện $d \\not\\subset (P)$ bị trừ ngay 0.25 điểm trình bày tự luận.',
      'Khi chứng minh $(P) \\parallel (Q)$ chỉ chọn 2 đường thẳng song song với nhau trong $(P)$ thay vì 2 đường CẮT NHAU ($a \\cap b = I$) — điều này sai hoàn toàn!',
    ],
    sandboxKind: 'solid_3d',
    sandboxVariant: 'space_dist_3strokes_3d',
    sandboxHint: 'Xoay mô hình chóp không gian S.ABC để quan sát các mặt phẳng, giao tuyến và quan hệ song song – vuông góc trong 3D.',
    params: [
      { key: 'sa', label: 'Chiều cao SA', min: 1.5, max: 4.8, step: 0.2, defaultValue: 3.4 },
      { key: 'ab', label: 'Cạnh đáy AB', min: 1.5, max: 4.8, step: 0.2, defaultValue: 3.2 },
      { key: 'ac', label: 'Cạnh đáy AC', min: 1.5, max: 4.8, step: 0.2, defaultValue: 3.0 },
    ],
  },

  {
    id: 'g11-geo-space-perpendicular',
    grade: 11,
    branch: 'geometry',
    difficulty: 'advanced',
    branchSubLabel: 'Hình học không gian • Quan hệ vuông góc',
    title: 'Quan Hệ Vuông Góc, Định Lý Ba Đường Vuông Góc & Góc Nhị Diện',
    topics: ['space_3d'],
    formulaTeX:
      '\\begin{cases} d \\perp a,\\; d \\perp b \\\\ a, b \\subset (P),\\; a \\cap b = I \\end{cases} \\implies d \\perp (P) \\quad|\\quad b \\perp a \\iff b \\perp a\' \\;(\\text{3 đường vuông góc})',
    subFormulaTeX:
      '\\cos\\varphi_{\\text{nhị diện}} = \\cos(\\vec{n}_1, \\vec{n}_2); \\qquad S_{\\text{hình chiếu}} = S \\cdot \\cos\\varphi',
    symbols: [
      { symbolTeX: 'd \\perp (P)', meaning: 'Đường thẳng vuông góc với 2 đường cắt nhau nằm trong (P) thì vuông góc với MỌI đường trong (P)', colorTag: 'blue' },
      { symbolTeX: 'a\' = \\text{proj}_{(P)}(a)', meaning: 'Hình chiếu vuông góc của đường xiên a lên mặt phẳng (P)', colorTag: 'green' },
      { symbolTeX: '[P, d, Q]', meaning: 'Góc phẳng nhị diện (chương trình THPT 2025): dựng 2 tia Ox, Oy ⊥ cạnh chung d', colorTag: 'amber' },
      { symbolTeX: '(P) \\perp (Q)', meaning: 'Hai mặt phẳng vuông góc khi mặt này chứa một đường vuông góc với mặt kia', colorTag: 'rose' },
    ],
    proof: {
      methodName: 'Chứng minh Định lý Ba Đường Vuông Góc & Công thức Hình chiếu diện tích',
      steps: [
        {
          stepTitle: 'Chứng minh Định lý Ba Đường Vuông Góc (b ⊥ a ⇔ b ⊥ a\')',
          explanation:
            'Gọi $(Q)$ là mặt phẳng chứa đường xiên $a$ và hình chiếu $a\'$ của nó trên $(P)$. Vì $SH \\perp (P)$ nên đường thẳng $b \\subset (P)$ luôn vuông góc với $SH$. Nếu $b \\perp a\'$ thì $b$ vuông góc với 2 đường cắt nhau $a\', SH \\subset (Q) \\implies b \\perp (Q) \\implies b \\perp a$.',
          mathTeX: '\\begin{cases} b \\perp a\' \\\\ b \\perp SH \\end{cases} \\implies b \\perp (a, a\') \\implies b \\perp a',
          sandboxPreset: { sa: 3.2, ab: 3.0, ac: 3.0 },
        },
        {
          stepTitle: 'Mối liên hệ vuông góc giữa 3 nét kẻ kinh điển trong chóp S.ABC',
          explanation:
            'Với $SA \\perp (ABC)$: kẻ $AE \\perp BC$ (nét 1) $\\implies BC \\perp (SAE) \\implies BC \\perp SE$ (3 đường vuông góc!). Kẻ tiếp $AH \\perp SE$ (nét 2) $\\implies AH \\perp (SBC)$ và $\\widehat{SEA}$ chính là góc phẳng nhị diện $[S, BC, A]$!',
          mathTeX: 'BC \\perp AE \\;\\land\\; BC \\perp SA \\implies BC \\perp (SAE) \\implies \\widehat{[S, BC, A]} = \\widehat{SEA}',
          sandboxPreset: { sa: 3.6, ab: 3.4, ac: 2.6 },
        },
      ],
      qedTeX: 'd \\perp (P) \\;\\land\\; d \\subset (Q) \\implies (Q) \\perp (P)',
    },
    examples: [
      {
        title: 'Tính góc phẳng nhị diện [S, BC, A] trong hình chóp vuông góc',
        problem: 'Cho chóp $S.ABC$ có $SA \\perp (ABC)$, $SA = a\\sqrt{3}$, $\\triangle ABC$ vuông cân tại $A$ với $AB = AC = a\\sqrt{2}$. Tính góc nhị diện $[S, BC, A]$.',
        substitutionTeX:
          'Gọi $E$ là trung điểm $BC \\implies AE \\perp BC$ và $AE = \\frac{BC}{2} = \\frac{2a}{2} = a$. Lại có $SE \\perp BC \\implies \\varphi = \\widehat{SEA}$. $\\tan\\varphi = \\frac{SA}{AE} = \\frac{a\\sqrt{3}}{a} = \\sqrt{3}$.',
        resultText: 'Góc phẳng nhị diện [S, BC, A] = 60°',
        presetParams: { sa: 3.46, ab: 2.83, ac: 2.83 },
      },
      {
        title: 'Ứng dụng công thức diện tích hình chiếu',
        problem: 'Cho $\\triangle SBC$ có diện tích $20\\text{ cm}^2$, hình chiếu vuông góc xuống đáy $(ABC)$ có diện tích $10\\sqrt{3}\\text{ cm}^2$. Tính góc giữa hai mặt phẳng $(SBC)$ và $(ABC)$.',
        substitutionTeX: '$\\cos\\varphi = \\frac{S_{\\triangle ABC}}{S_{\\triangle SBC}} = \\frac{10\\sqrt{3}}{20} = \\frac{\\sqrt{3}}{2}$',
        resultText: 'φ = 30°',
        presetParams: { sa: 2.0, ab: 3.5, ac: 3.5 },
      },
    ],
    formulaSheet: [
      { name: 'Chứng minh d ⊥ (P)', tex: 'd \\perp a,\\; d \\perp b,\\; a, b \\subset (P),\\; a \\cap b = I \\implies d \\perp (P)' },
      { name: 'Định lý Ba Đường Vuông Góc', tex: 'b \\subset (P):\\; b \\perp a \\iff b \\perp a\' \\quad (a\' = \\text{proj}_{(P)} a)' },
      { name: 'Góc giữa đường thẳng và mặt phẳng', tex: '\\widehat{(d, (P))} = \\widehat{(d, d\')} \\in [0^\\circ; 90^\\circ]; \\quad \\sin\\alpha = \\frac{d(S, (P))}{SM}' },
      { name: 'Hai mặt phẳng cùng vuông góc với mặt thứ ba', tex: '(P) \\perp (R),\\; (Q) \\perp (R),\\; (P) \\cap (Q) = d \\implies d \\perp (R)' },
      { name: 'Công thức hình chiếu diện tích (tính nhanh góc 2 mặt phẳng)', tex: 'S\' = S \\cdot \\cos\\varphi \\implies \\cos\\varphi = \\frac{S_{\\text{đáy}}}{S_{\\text{bên}}}', level: 'advanced' },
      { name: 'Góc phẳng nhị diện [P, d, Q] (SGK 2025)', tex: '0^\\circ \\le \\widehat{[P, d, Q]} \\le 180^\\circ \\quad (\\text{Khác góc 2 mặt phẳng chỉ } \\le 90^\\circ!)', level: 'advanced' },
    ],
    pitfalls: [
      'Nhầm Góc phẳng nhị diện $[P, d, Q]$ (có thể TÙ từ $90^\\circ$ đến $180^\\circ$ theo chương trình mới 2025) với Góc giữa hai mặt phẳng $((P), (Q)) \\in [0^\\circ; 90^\\circ]$!',
      'Dựng góc giữa $(SBC)$ và $(ABC)$ nhưng kẻ nhầm đường từ $A$ đến trung điểm $BC$ khi $\\triangle ABC$ KHÔNG cân tại $A$ — phải kẻ đường CAO $AE \\perp BC$!',
    ],
    sandboxKind: 'solid_3d',
    sandboxVariant: 'space_dist_3strokes_3d',
    sandboxHint: 'Xem trực quan 3 nét kẻ vuông góc (AE ⊥ BC, SE ⊥ BC, AH ⊥ SE) và góc nhị diện SEA trong không gian 3D.',
    params: [
      { key: 'sa', label: 'Chiều cao SA', min: 1.5, max: 4.8, step: 0.2, defaultValue: 3.5 },
      { key: 'ab', label: 'Cạnh AB', min: 1.5, max: 4.8, step: 0.2, defaultValue: 2.8 },
      { key: 'ac', label: 'Cạnh AC', min: 1.5, max: 4.8, step: 0.2, defaultValue: 2.8 },
    ],
  },

  {
    id: 'g11-calc-continuity-ivt',
    grade: 11,
    branch: 'algebra',
    difficulty: 'basic',
    branchSubLabel: 'Giải tích • Hàm số liên tục',
    title: 'Hàm Số Liên Tục & Định Lý Giá Trị Trung Gian (Bolzano – Cauchy)',
    topics: ['calculus', 'equations'],
    formulaTeX:
      'f \\text{ liên tục tại } x_0 \\iff \\lim_{x \\to x_0^+} f(x) = \\lim_{x \\to x_0^-} f(x) = f(x_0)',
    subFormulaTeX:
      'f \\text{ liên tục trên } [a; b] \\;\\land\\; f(a) \\cdot f(b) < 0 \\implies \\exists c \\in (a; b): f(c) = 0',
    symbols: [
      { symbolTeX: '\\lim_{x \\to x_0^+} f(x)', meaning: 'Giới hạn bên phải của f(x) khi x tiến tới x0 từ phía lớn hơn', colorTag: 'blue' },
      { symbolTeX: '\\lim_{x \\to x_0^-} f(x)', meaning: 'Giới hạn bên trái của f(x) khi x tiến tới x0 từ phía nhỏ hơn', colorTag: 'green' },
      { symbolTeX: 'f(a) \\cdot f(b) < 0', meaning: 'Hai đầu mút trái dấu ⇒ đồ thị liền nét BẮT BUỘC phải cắt trục hoành ít nhất 1 lần', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Trực giác hình học & thuật toán chia đôi (Bisection) chứng minh Bolzano–Cauchy',
      steps: [
        {
          stepTitle: 'Đồ thị liên tục là nét vẽ không nhấc bút',
          explanation:
            'Nếu $f(a) < 0$ (nằm dưới trục $Ox$) và $f(b) > 0$ (nằm trên trục $Ox$), một đường cong nối liền từ $A(a; f(a))$ đến $B(b; f(b))$ không bị đứt đoạn bắt buộc phải vượt qua trục $Ox$ tại ít nhất một điểm $c \\in (a; b)$.',
          mathTeX: 'f(a) < 0 < f(b) \\implies \\exists c \\in (a; b):\\; f(c) = 0',
          sandboxPreset: { x1: -2.2, x2: 2.2, a: 0.45 },
        },
        {
          stepTitle: 'Thuật toán chia đôi đoạn (Bisection Method)',
          explanation:
            'Xét trung điểm $m = \\frac{a+b}{2}$. Nếu $f(m) = 0$ xong ngay; nếu $f(a)f(m) < 0$ thu hẹp về $[a; m]$, ngược lại thu hẹp về $[m; b]$. Độ dài đoạn giảm $2^n$ lần và hội tụ đúng tới nghiệm $c$.',
          mathTeX: '[a_n; b_n] \\subset \\dots \\subset [a; b],\\; b_n - a_n = \\frac{b - a}{2^n} \\to 0 \\implies \\lim a_n = \\lim b_n = c,\\; f(c) = 0',
          sandboxPreset: { x1: -1.8, x2: 2.4, a: 0.35 },
        },
      ],
      qedTeX: 'f \\in C([a; b]) \\;\\land\\; f(a)f(b) < 0 \\implies \\exists c \\in (a; b): f(c) = 0',
    },
    examples: [
      {
        title: 'Tìm tham số m để hàm phân nhánh liên tục tại x0 = 2',
        problem: 'Tìm $m$ để $f(x) = \\begin{cases} \\frac{x^2 - 4}{x - 2} & (x \\ne 2) \\\\ 3m + 1 & (x = 2) \\end{cases}$ liên tục tại $x_0 = 2$.',
        substitutionTeX:
          '$\\lim_{x \\to 2} f(x) = \\lim_{x \\to 2} (x + 2) = 4$. Để liên tục cần $f(2) = \\lim_{x \\to 2} f(x) \\iff 3m + 1 = 4$.',
        resultText: 'm = 1',
        presetParams: { x1: -2, x2: 2, a: 0.4 },
      },
      {
        title: 'Chứng minh phương trình bậc 5 luôn có ít nhất 3 nghiệm thực',
        problem: 'Chứng minh $x^5 - 5x + 1 = 0$ có ít nhất 3 nghiệm thực phân biệt.',
        substitutionTeX:
          'Đặt $f(x) = x^5 - 5x + 1$ liên tục trên $\\mathbb{R}$. Tính: $f(-2) = -21 < 0$; $f(0) = 1 > 0$; $f(1) = -3 < 0$; $f(2) = 23 > 0$.',
        resultText: 'Có ít nhất 3 nghiệm phân biệt thuộc (-2; 0), (0; 1) và (1; 2)',
        presetParams: { x1: -2, x2: 2.2, a: 0.5 },
      },
    ],
    formulaSheet: [
      { name: 'Điều kiện liên tục tại điểm x0', tex: '\\lim_{x \\to x_0^+} f(x) = \\lim_{x \\to x_0^-} f(x) = f(x_0)' },
      { name: 'Tính liên tục của hàm sơ cấp', tex: '\\text{Đa thức liên tục trên } \\mathbb{R}; \\text{ phân thức, lượng giác, căn liên tục trên từng khoảng xác định}' },
      { name: 'Định lý Giá trị trung gian (IVT)', tex: 'f \\in C([a; b]),\\; y_0 \\text{ nằm giữa } f(a), f(b) \\implies \\exists c \\in (a; b): f(c) = y_0' },
      { name: 'Hệ quả nghiệm (Bolzano)', tex: 'f \\in C([a; b]),\\; f(a) \\cdot f(b) < 0 \\implies \\exists c \\in (a; b): f(c) = 0' },
      { name: 'Định lý Weierstrass (Cực trị trên đoạn đóng)', tex: 'f \\in C([a; b]) \\implies f \\text{ luôn đạt } \\max_{[a;b]} f \\text{ và } \\min_{[a;b]} f', level: 'advanced' },
    ],
    pitfalls: [
      'Áp dụng định lý Bolzano ($f(a)f(b) < 0$) cho hàm có điểm GIÁN ĐOẠN nằm trong $(a; b)$ (ví dụ $f(x) = \\frac{1}{x}$ trên $[-1; 1]$ có $f(-1)f(1) = -1 < 0$ nhưng vô nghiệm!).',
      'Khi chứng minh có ít nhất $k$ nghiệm, chọn các khoảng $(a_i; b_i)$ bị CHỒNG LẤP lên nhau thay vì rời nhau đôi một.',
    ],
    sandboxKind: 'function_3d',
    sandboxVariant: 'lagrange_mvt_3d',
    sandboxHint: 'Kéo hai đầu mút x1, x2 của đoạn liên tục [a; b] để quan sát sự liền nét của đồ thị, dây cung nối hai đầu mút và giao điểm trục hoành.',
    params: [
      { key: 'x1', label: 'Đầu mút trái a', min: -3, max: 0, step: 0.2, defaultValue: -2.0 },
      { key: 'x2', label: 'Đầu mút phải b', min: 0.5, max: 3, step: 0.2, defaultValue: 2.0 },
      { key: 'a', label: 'Độ cong đồ thị', min: 0.2, max: 0.8, step: 0.05, defaultValue: 0.4 },
    ],
  },

  {
    id: 'g11-alg-prob-rules-adv',
    grade: 11,
    branch: 'algebra',
    difficulty: 'basic',
    branchSubLabel: 'Xác suất • Quy tắc cộng & nhân (SGK 2025)',
    title: 'Quy Tắc Cộng – Nhân Xác Suất: Biến Cố Hợp, Giao, Xung Khắc & Độc Lập',
    topics: ['probability'],
    formulaTeX:
      'P(A \\cup B) = P(A) + P(B) - P(A \\cap B) \\quad|\\quad A, B \\text{ độc lập} \\iff P(A \\cap B) = P(A) \\cdot P(B)',
    subFormulaTeX:
      'P(\\overline{A}) = 1 - P(A); \\qquad P(\\text{ít nhất 1 biến cố xảy ra}) = 1 - P(\\overline{A}_1)\\cdots P(\\overline{A}_n)',
    symbols: [
      { symbolTeX: 'A \\cup B', meaning: 'Biến cố hợp ("ít nhất một trong hai A hoặc B xảy ra")', colorTag: 'blue' },
      { symbolTeX: 'A \\cap B = AB', meaning: 'Biến cố giao ("cả A và B đồng thời xảy ra")', colorTag: 'green' },
      { symbolTeX: 'A \\cap B = \\varnothing', meaning: 'Hai biến cố XUNG KHẮC (không thể cùng xảy ra) ⇒ P(A ∪ B) = P(A) + P(B)', colorTag: 'amber' },
      { symbolTeX: 'P(AB) = P(A)P(B)', meaning: 'Hai biến cố ĐỘC LẬP (việc A xảy ra không ảnh hưởng xác suất của B)', colorTag: 'rose' },
    ],
    proof: {
      methodName: 'Phân biệt triệt để hai khái niệm hay nhầm nhất: Xung khắc vs Độc lập',
      steps: [
        {
          stepTitle: 'Quy tắc cộng tổng quát từ Nguyên lý Bù – Trừ tập hợp',
          explanation:
            'Số kết quả thuận lợi của $A \\cup B$ là $n(A \\cup B) = n(A) + n(B) - n(A \\cap B)$. Chia hai vế cho không gian mẫu $n(\\Omega)$ ta được quy tắc cộng tổng quát. Chỉ khi $A \\cap B = \\varnothing$ (xung khắc) số hạng trừ mới bằng $0$.',
          mathTeX: 'P(A \\cup B) = \\frac{n(A) + n(B) - n(A \\cap B)}{n(\\Omega)} = P(A) + P(B) - P(A \\cap B)',
          sandboxPreset: { n: 6, pProb: 0.5, k: 3 },
        },
        {
          stepTitle: 'Nếu P(A) > 0 và P(B) > 0 thì Xung khắc KHÔNG BAO GIỜ Độc lập!',
          explanation:
            'Nếu $A, B$ xung khắc thì $P(A \\cap B) = 0$. Trong khi nếu chúng độc lập thì $P(A \\cap B) = P(A)P(B) > 0$. Hai điều kiện mâu thuẫn hoàn toàn: xung khắc là "có anh thì không có tôi" (phụ thuộc cực mạnh!).',
          mathTeX: 'P(A), P(B) > 0 \\;\\land\\; A \\cap B = \\varnothing \\implies P(AB) = 0 \\ne P(A)P(B)',
          sandboxPreset: { n: 8, pProb: 0.35, k: 2 },
        },
      ],
      qedTeX: 'P(A \\cup B) = 1 - P(\\overline{A})P(\\overline{B}) \\quad (\\text{khi } A, B \\text{ độc lập})',
    },
    examples: [
      {
        title: 'Hai xạ thủ bắn độc lập vào bia',
        problem: 'Xạ thủ A bắn trúng bia với xác suất $0.8$, xạ thủ B độc lập bắn trúng với xác suất $0.7$. Tính xác suất có ít nhất một người bắn trúng và đúng một người bắn trúng.',
        substitutionTeX:
          'Ít nhất 1 trúng: $1 - P(\\overline{A})P(\\overline{B}) = 1 - 0.2 \\times 0.3 = 0.94$. Đúng 1 trúng: $P(A\\overline{B}) + P(\\overline{A}B) = 0.8(0.3) + 0.2(0.7) = 0.38$.',
        resultText: 'P(ít nhất 1 trúng) = 0.94; P(đúng 1 trúng) = 0.38',
        presetParams: { n: 5, pProb: 0.8, k: 4 },
      },
      {
        title: 'Quy tắc cộng tổng quát (không xung khắc)',
        problem: 'Trong lớp có $60\\%$ học sinh thích Toán, $50\\%$ thích Tiếng Anh và $30\\%$ thích cả hai môn. Chọn ngẫu nhiên 1 học sinh, tính xác suất bạn đó thích ít nhất một trong hai môn.',
        substitutionTeX: '$P(A \\cup B) = P(A) + P(B) - P(A \\cap B) = 0.6 + 0.5 - 0.3 = 0.8$',
        resultText: 'P(A ∪ B) = 0.8 (80%)',
        presetParams: { n: 10, pProb: 0.6, k: 6 },
      },
    ],
    formulaSheet: [
      { name: 'Quy tắc cộng tổng quát (2 biến cố)', tex: 'P(A \\cup B) = P(A) + P(B) - P(A \\cap B)' },
      { name: 'Quy tắc cộng 3 biến cố (Bù trừ)', tex: 'P(A \\cup B \\cup C) = \\sum P(A) - \\sum P(AB) + P(ABC)', level: 'advanced' },
      { name: 'Quy tắc nhân cho 2 biến cố độc lập', tex: 'P(A \\cap B) = P(A) \\cdot P(B); \\quad \\overline{A}, \\overline{B} \\text{ cũng độc lập!}' },
      { name: 'Quy tắc nhân tổng quát (Xác suất có điều kiện)', tex: 'P(A \\cap B) = P(A) \\cdot P(B | A) = P(B) \\cdot P(A | B)' },
      { name: 'Công thức Bernoulli (n phép thử độc lập)', tex: 'P(X = k) = C_n^k p^k (1 - p)^{n - k}' },
    ],
    pitfalls: [
      'Cộng thẳng $P(A) + P(B)$ mà quên trừ phần giao $P(A \\cap B)$ khi hai biến cố KHÔNG xung khắc (thậm chí ra xác suất $> 1$ vô lý!).',
      'Đánh đồng "xung khắc" với "độc lập": thực tế hai biến cố có xác suất dương mà xung khắc thì KHÔNG BAO GIỜ độc lập.',
    ],
    sandboxKind: 'blocks_3d',
    sandboxVariant: 'bernoulli_bars',
    sandboxHint: 'Kéo số phép thử độc lập n và xác suất thành công p để quan sát phân bố xác suất theo quy tắc nhân Bernoulli 3D.',
    params: [
      { key: 'n', label: 'Số phép thử độc lập n', min: 2, max: 12, step: 1, defaultValue: 6 },
      { key: 'pProb', label: 'Xác suất p', min: 0.1, max: 0.9, step: 0.05, defaultValue: 0.5 },
      { key: 'kTarget', label: 'Số lần thành công k', min: 0, max: 12, step: 1, defaultValue: 3 },
    ],
  },

  {
    id: 'g12-alg-grouped-stats',
    grade: 12,
    branch: 'algebra',
    difficulty: 'advanced',
    branchSubLabel: 'Thống kê 12 (SGK 2025) • Mẫu số liệu ghép nhóm',
    title: 'Thống Kê Mẫu Số Liệu Ghép Nhóm: Tứ Phân Vị, Phương Sai & Độ Lệch Chuẩn',
    topics: ['probability'],
    formulaTeX:
      'Q_k = u_m + \\frac{\\frac{kn}{4} - C}{n_m}(u_{m+1} - u_m) \\quad|\\quad s^2 = \\frac{1}{n}\\sum_{i=1}^k n_i(c_i - \\bar{x})^2',
    subFormulaTeX:
      '\\Delta_Q = Q_3 - Q_1; \\qquad s = \\sqrt{s^2} = \\sqrt{\\frac{1}{n}\\sum n_i c_i^2 - \\bar{x}^2}',
    symbols: [
      { symbolTeX: '[u_m; u_{m+1})', meaning: 'Nhóm chứa tứ phân vị thứ k (nhóm đầu tiên có tần số tích lũy ≥ kn/4)', colorTag: 'blue' },
      { symbolTeX: 'C', meaning: 'Tần số tích lũy của tất cả các nhóm ĐỨNG TRƯỚC nhóm chứa Qk', colorTag: 'green' },
      { symbolTeX: 'c_i = \\frac{u_i + u_{i+1}}{2}', meaning: 'Giá trị đại diện (trung điểm) của nhóm thứ i', colorTag: 'amber' },
      { symbolTeX: '\\Delta_Q,\\; s', meaning: 'Khoảng tứ phân vị ΔQ = Q3 - Q1 (đo độ phân tán không bị nhiễu ngoại lai) & Độ lệch chuẩn s', colorTag: 'rose' },
    ],
    proof: {
      methodName: 'Nội suy tuyến tính tứ phân vị & công thức rút gọn phương sai tính nhanh',
      steps: [
        {
          stepTitle: 'Nội suy tuyến tính bên trong nhóm chứa Qk',
          explanation:
            'Giả sử các số liệu phân bố đều trong khoảng $[u_m; u_{m+1})$ có $n_m$ phần tử. Cần đi thêm $\\frac{kn}{4} - C$ phần tử nữa kể từ đầu nhóm $u_m$, tương ứng tỉ lệ $\\frac{\\frac{kn}{4} - C}{n_m}$ của bề rộng khoảng $(u_{m+1} - u_m)$.',
          mathTeX: '\\frac{Q_k - u_m}{u_{m+1} - u_m} = \\frac{\\frac{kn}{4} - C}{n_m} \\implies Q_k = u_m + \\frac{\\frac{kn}{4} - C}{n_m}(u_{m+1} - u_m)',
          sandboxPreset: { mu: 0, sigma: 1.0, bandK: 1 },
        },
        {
          stepTitle: 'Khai triển công thức tính nhanh phương sai s²',
          explanation:
            'Khai triển $(c_i - \\bar{x})^2 = c_i^2 - 2c_i\\bar{x} + \\bar{x}^2$ và lấy tổng theo tần số $n_i$ (chú ý $\\sum n_i c_i = n\\bar{x}$). Công thức $s^2 = \\overline{c^2} - \\bar{x}^2$ giảm sai số làm tròn cực mạnh khi bấm máy.',
          mathTeX: 's^2 = \\frac{1}{n}\\sum n_i c_i^2 - 2\\bar{x}\\underbrace{\\left(\\frac{1}{n}\\sum n_i c_i\\right)}_{\\bar{x}} + \\bar{x}^2 = \\frac{1}{n}\\sum n_i c_i^2 - \\bar{x}^2',
          sandboxPreset: { mu: 0.2, sigma: 0.75, bandK: 2 },
        },
      ],
      qedTeX: 's^2 = \\frac{1}{n}\\sum_{i=1}^k n_i c_i^2 - \\bar{x}^2 \\ge 0',
    },
    examples: [
      {
        title: 'Tính trung bình, phương sai và độ lệch chuẩn mẫu ghép nhóm',
        problem: 'Cho bảng ghép nhóm chiều cao (cm): $[150;160)$: 4 HS, $[160;170)$: 10 HS, $[170;180)$: 6 HS ($n=20$). Tính $\\bar{x}$ và $s$.',
        substitutionTeX:
          'Giá trị đại diện: $155, 165, 175$. $\\bar{x} = \\frac{4(155)+10(165)+6(175)}{20} = 166$. $s^2 = \\frac{4(155-166)^2 + 10(165-166)^2 + 6(175-166)^2}{20} = \\frac{484+10+486}{20} = 49$.',
        resultText: 'x̄ = 166 cm; s² = 49; độ lệch chuẩn s = 7 cm',
        presetParams: { mu: 0, sigma: 0.8, bandK: 1 },
      },
      {
        title: 'Tính khoảng tứ phân vị ΔQ = Q3 - Q1',
        problem: 'Với bảng ghép nhóm trên ($n = 20$), tính $Q_1, Q_3$ và khoảng tứ phân vị $\\Delta_Q$.',
        substitutionTeX:
          '$\\frac{n}{4} = 5 \\in [160;170)$ ($C=4, n_m=10$) $\\Rightarrow Q_1 = 160 + \\frac{5-4}{10}\\cdot 10 = 161$. $\\frac{3n}{4} = 15 \\in [170;180)$ ($C=14, n_m=6$) $\\Rightarrow Q_3 = 170 + \\frac{15-14}{6}\\cdot 10 \\approx 171.67$.',
        resultText: 'ΔQ = Q3 - Q1 ≈ 10.67 cm',
        presetParams: { mu: 0, sigma: 1.0, bandK: 2 },
      },
    ],
    formulaSheet: [
      { name: 'Số trung bình cộng mẫu ghép nhóm', tex: '\\bar{x} = \\frac{n_1 c_1 + n_2 c_2 + \\dots + n_k c_k}{n}, \\qquad c_i = \\frac{u_i + u_{i+1}}{2}' },
      { name: 'Trung vị (Me = Q2) & Tứ phân vị Q1, Q3', tex: 'Q_k = u_m + \\frac{\\frac{kn}{4} - C}{n_m}(u_{m+1} - u_m) \\quad (k \\in \\{1, 2, 3\\})' },
      { name: 'Mốt (Mo) của mẫu ghép nhóm', tex: 'M_o = u_m + \\frac{n_m - n_{m-1}}{(n_m - n_{m-1}) + (n_m - n_{m+1})}(u_{m+1} - u_m)' },
      { name: 'Khoảng biến thiên (R) & Khoảng tứ phân vị (ΔQ)', tex: 'R = u_{k+1} - u_1; \\qquad \\Delta_Q = Q_3 - Q_1' },
      { name: 'Phương sai & Độ lệch chuẩn mẫu ghép nhóm', tex: 's^2 = \\frac{1}{n}\\sum_{i=1}^k n_i c_i^2 - \\bar{x}^2; \\qquad s = \\sqrt{s^2}' },
      { name: 'Phát hiện giá trị ngoại lai (Outlier)', tex: 'x < Q_1 - 1.5\\Delta_Q \\quad \\lor \\quad x > Q_3 + 1.5\\Delta_Q', level: 'advanced' },
    ],
    pitfalls: [
      'Nhầm tần số tích lũy $C$ là tổng tính CẢ nhóm đang xét — ĐÚNG phải là tổng tần số các nhóm ĐỨNG TRƯỚC nhóm chứa $Q_k$!',
      'Dùng máy tính bỏ túi chọn nhầm độ lệch chuẩn mẫu hiệu chỉnh $s_{n-1}$ thay vì độ lệch chuẩn SGK 2025 ($\\sigma_x = \\sqrt{\\frac{1}{n}\\sum n_i(c_i-\\bar{x})^2}$, chia cho $n$).',
    ],
    sandboxKind: 'function_3d',
    sandboxVariant: 'normal_gauss_3d',
    sandboxHint: 'Kéo giá trị trung bình μ và độ lệch chuẩn σ để thấy phân bố số liệu co cụm (σ nhỏ = ổn định hơn) hay trải rộng (σ lớn = phân tán mạnh).',
    params: [
      { key: 'mu', label: 'Trung bình μ', min: -1.5, max: 1.5, step: 0.25, defaultValue: 0 },
      { key: 'sigma', label: 'Độ lệch chuẩn σ', min: 0.45, max: 1.6, step: 0.05, defaultValue: 0.9 },
      { key: 'bandK', label: 'Dải độ lệch k·σ (1, 2, 3)', min: 1, max: 3, step: 1, defaultValue: 1 },
    ],
  },

  {
    id: 'g12-alg-complex-complete',
    grade: 12,
    branch: 'algebra',
    difficulty: 'advanced',
    branchSubLabel: 'Giải tích 12 • Số phức & Quỹ tích',
    title: 'Số Phức Toàn Tập: Phép Toán, Môđun, Quỹ Tích Hình Học & Cực Trị',
    topics: ['equations', 'circle'],
    formulaTeX:
      'z = a + bi \\;(i^2 = -1), \\quad |z| = \\sqrt{a^2 + b^2}, \\quad z \\cdot \\bar{z} = |z|^2',
    subFormulaTeX:
      '|z - z_0| = R \\;(\\text{Đường tròn}) \\quad|\\quad |z - z_1| = |z - z_2| \\;(\\text{Trung trực}) \\quad|\\quad |z - z_1| + |z - z_2| = 2a \\;(\\text{Elip})',
    symbols: [
      { symbolTeX: '\\bar{z} = a - bi', meaning: 'Số phức liên hợp (đối xứng với z qua trục thực Ox)', colorTag: 'blue' },
      { symbolTeX: '|z_1 - z_2| = M_1 M_2', meaning: 'Môđun của hiệu hai số phức chính bằng KHOẢNG CÁCH hình học giữa 2 điểm biểu diễn', colorTag: 'green' },
      { symbolTeX: '||z_1| - |z_2|| \\le |z_1 \\pm z_2| \\le |z_1| + |z_2|', meaning: 'Bất đẳng thức tam giác môđun — vũ khí tìm min/max số phức siêu tốc', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Giải mã 3 quỹ tích số phức và công thức min/max trên đường tròn',
      steps: [
        {
          stepTitle: 'Biến đổi đại số sang khoảng cách hình học Oxy',
          explanation:
            'Đặt $z = x + yi$ biểu diễn bởi $M(x; y)$ và $z_0 = a + bi$ biểu diễn bởi $I(a; b)$. Khi đó $|z - z_0| = \\sqrt{(x-a)^2 + (y-b)^2} = IM$. Do vậy $|z - z_0| = R$ chính là đường tròn tâm $I(a; b)$, bán kính $R$!',
          mathTeX: '|z - (a + bi)| = R \\iff (x - a)^2 + (y - b)^2 = R^2',
          sandboxPreset: { mode: 0, deg: 45 },
        },
        {
          stepTitle: 'Cực trị môđun |z - w| khi M chạy trên đường tròn (I, R)',
          explanation:
            'Gọi $A$ biểu diễn $w$. Đường thẳng $IA$ cắt đường tròn $(I, R)$ tại hai điểm gần $A$ nhất và xa $A$ nhất. Theo BĐT tam giác: $|IA - R| \\le MA \\le IA + R$.',
          mathTeX: '\\min |z - w| = |IA - R|, \\qquad \\max |z - w| = IA + R',
          sandboxPreset: { mode: 1, deg: 30 },
        },
      ],
      qedTeX: '|z - z_0| = R \\implies \\max|z| = |z_0| + R,\\; \\min|z| = ||z_0| - R|',
    },
    examples: [
      {
        title: 'Tìm GTLN và GTNN của |z| khi |z - 3 - 4i| = 2',
        problem: 'Cho số phức $z$ thỏa mãn $|z - 3 - 4i| = 2$. Tìm giá trị lớn nhất và nhỏ nhất của $P = |z|$.',
        substitutionTeX:
          'Tập hợp điểm $M(z)$ là đường tròn tâm $I(3; 4)$, bán kính $R = 2$. Khoảng cách từ gốc $O$ tới tâm: $OI = \\sqrt{3^2 + 4^2} = 5$.',
        resultText: 'max|z| = 7 và min|z| = 3',
        presetParams: { mode: 0, deg: 53 },
      },
      {
        title: 'Phép chia số phức & tìm phần thực, phần ảo',
        problem: 'Tìm số phức $z$ thỏa mãn $(1 + 2i)z = 3 - 4i$.',
        substitutionTeX:
          '$z = \\frac{(3 - 4i)(1 - 2i)}{1^2 + 2^2} = \\frac{3 - 6i - 4i + 8i^2}{5} = \\frac{-5 - 10i}{5} = -1 - 2i$',
        resultText: 'z = -1 - 2i (phần thực -1, phần ảo -2)',
        presetParams: { mode: 2, deg: 120 },
      },
    ],
    formulaSheet: [
      { name: 'Phép chia số phức (Nhân liên hợp mẫu)', tex: '\\frac{z_1}{z_2} = \\frac{z_1 \\cdot \\bar{z}_2}{|z_2|^2}' },
      { name: 'Tính chất môđun (nhân, chia, lũy thừa)', tex: '|z_1 z_2| = |z_1||z_2|; \\quad \\left|\\frac{z_1}{z_2}\\right| = \\frac{|z_1|}{|z_2|}; \\quad |z^n| = |z|^n' },
      { name: 'Đẳng thức hình bình hành số phức', tex: '|z_1 + z_2|^2 + |z_1 - z_2|^2 = 2(|z_1|^2 + |z_2|^2)', level: 'advanced' },
      { name: '3 Quỹ tích kinh điển trong mặt phẳng phức', tex: '|z-z_0|=R\\text{ (Tròn)};\\; |z-z_1|=|z-z_2|\\text{ (Trung trực)};\\; |z-z_1|+|z-z_2|=2a\\text{ (Elip)}' },
      { name: 'Phương trình bậc hai hệ số thực với Δ < 0', tex: 'az^2 + bz + c = 0 \\implies z_{1,2} = \\frac{-b \\pm i\\sqrt{|\\Delta|}}{2a} \\quad (z_2 = \\bar{z}_1)' },
    ],
    pitfalls: [
      'Ghi sai phần ảo của $z = 3 - 5i$ là $-5i$: Phần ảo là SỐ THỰC $b = -5$ (KHÔNG kèm chữ $i$!).',
      'Khi tìm cực trị trên đường tròn, quên dấu trị tuyệt đối $|OI - R|$ khi gốc $O$ nằm BÊN TRONG đường tròn ($OI < R$), dẫn tới $\\min |z|$ ra số âm vô lý.',
    ],
    sandboxKind: 'circle_3d',
    sandboxVariant: 'complex_loci_2d',
    sandboxHint: 'Đổi mode 0 (Đường tròn), 1 (Trung trực), 2 (Elip) và kéo góc để xem điểm phức z chạy trên quỹ tích và tìm min/max môđun.',
    params: [
      { key: 'mode', label: 'Quỹ tích (0: Tròn, 1: Trung trực, 2: Elip)', min: 0, max: 2, step: 1, defaultValue: 0 },
      { key: 'deg', label: 'Vị trí điểm z (°)', min: 0, max: 360, step: 5, defaultValue: 45 },
    ],
  },

  {
    id: 'g12-alg-finance-exp-log',
    grade: 12,
    branch: 'algebra',
    difficulty: 'basic',
    branchSubLabel: 'Ứng dụng Mũ – Logarit • Tài chính & Vật lý',
    title: 'Bài Toán Thực Tế Mũ – Logarit: Lãi Kép, Gửi Tiết Kiệm, Trả Góp & Phân Rã',
    topics: ['exp_log'],
    formulaTeX:
      'T_n = A(1 + r)^n \\quad|\\quad T_{\\text{gửi đều}} = \\frac{A}{r}\\big[(1+r)^n - 1\\big](1+r)',
    subFormulaTeX:
      '\\text{Trả góp đều mỗi kỳ: } m = \\frac{A r (1+r)^n}{(1+r)^n - 1} \\quad|\\quad \\text{Phân rã: } m(t) = m_0 \\cdot 2^{-t/T}',
    symbols: [
      { symbolTeX: 'A', meaning: 'Số tiền gốc ban đầu (hoặc số tiền gửi định kỳ mỗi tháng)', colorTag: 'blue' },
      { symbolTeX: 'r', meaning: 'Lãi suất mỗi kỳ hạn (phải đồng nhất đơn vị với số kỳ n: tháng – tháng, năm – năm)', colorTag: 'green' },
      { symbolTeX: 'n', meaning: 'Tổng số kỳ hạn (tính thời gian đạt mục tiêu bằng log: n = log_{1+r}(T/A))', colorTag: 'amber' },
      { symbolTeX: 'T', meaning: 'Chu kỳ bán rã phóng xạ (m(t) giảm còn một nửa sau mỗi khoảng T)', colorTag: 'rose' },
    ],
    proof: {
      methodName: 'Chứng minh công thức Trả góp (Vay mua nhà/xe) bằng tổng cấp số nhân',
      steps: [
        {
          stepTitle: 'Dư nợ sau từng kỳ hạn vay A, trả đều m cuối mỗi kỳ',
          explanation:
            'Cuối kỳ 1: nợ $D_1 = A(1+r) - m$. Cuối kỳ 2: nợ $D_2 = D_1(1+r) - m = A(1+r)^2 - m[(1+r) + 1]$. Quy nạp đến kỳ $n$, tổng hệ số của $m$ là một cấp số nhân công bội $(1+r)$.',
          mathTeX: 'D_n = A(1+r)^n - m\\sum_{k=0}^{n-1}(1+r)^k = A(1+r)^n - m\\frac{(1+r)^n - 1}{r}',
          sandboxPreset: { base: 1.5, x0: 2.0 },
        },
        {
          stepTitle: 'Cho dư nợ cuối kỳ n bằng 0 để rút số tiền trả mỗi tháng m',
          explanation:
            'Để trả hết nợ sau đúng $n$ kỳ ($D_n = 0$), ta giải phương trình bậc nhất theo $m$ và nhận ngay công thức Amortization kinh điển của mọi ngân hàng trên thế giới!',
          mathTeX: 'D_n = 0 \\iff m = \\frac{A r (1 + r)^n}{(1 + r)^n - 1}',
          sandboxPreset: { base: 2.0, x0: 2.5 },
        },
      ],
      qedTeX: 'n = \\log_{1+r}\\!\\left(\\frac{m}{m - Ar}\\right) \\quad (\\text{Điều kiện trả được nợ: } m > Ar)',
    },
    examples: [
      {
        title: 'Gửi lãi kép: Sau bao lâu số tiền tăng gấp đôi?',
        problem: 'Gửi $100$ triệu với lãi suất kép $8\\%$/năm. Hỏi sau ít nhất bao nhiêu năm số tiền thu được vượt $200$ triệu?',
        substitutionTeX:
          '$100(1 + 0.08)^n > 200 \\iff 1.08^n > 2 \\iff n > \\log_{1.08} 2 \\approx 9.006$',
        resultText: 'Ít nhất 10 năm (Quy tắc 72 ước lượng nhanh: 72 / 8 = 9 năm)',
        presetParams: { base: 1.8, x0: 2.2 },
      },
      {
        title: 'Xác định tuổi cổ vật bằng đồng vị Carbon-14',
        problem: 'Đồng vị $^{14}\\text{C}$ có chu kỳ bán rã $T = 5730$ năm. Một mẫu gỗ cổ chỉ còn $25\\%$ lượng $^{14}\\text{C}$ ban đầu. Tính tuổi mẫu gỗ.',
        substitutionTeX: '$2^{-t/5730} = 0.25 = 2^{-2} \\iff \\frac{t}{5730} = 2$',
        resultText: 't = 11460 năm',
        presetParams: { base: 2.0, x0: 2.0 },
      },
    ],
    formulaSheet: [
      { name: 'Lãi kép gửi một lần', tex: 'T_n = A(1 + r)^n \\implies n = \\log_{1+r}\\frac{T_n}{A}' },
      { name: 'Lãi kép liên tục (Tăng trưởng tự nhiên)', tex: 'T(t) = A \\cdot e^{r t}' },
      { name: 'Gửi tiết kiệm đều đầu mỗi kỳ', tex: 'T_n = \\frac{A}{r}\\big[(1 + r)^n - 1\\big](1 + r)' },
      { name: 'Vay trả góp đều cuối mỗi kỳ (Ngân hàng)', tex: 'm = \\frac{A r (1 + r)^n}{(1 + r)^n - 1}' },
      { name: 'Phân rã phóng xạ & Độ pH / Cường độ âm', tex: 'm(t) = m_0 \\cdot 2^{-t/T}; \\quad \\text{pH} = -\\log[\\text{H}^+]; \\quad L = 10\\log\\frac{I}{I_0}\\;(\\text{dB})' },
    ],
    pitfalls: [
      'Lãi suất cho theo NĂM ($6\\%$/năm) nhưng ghép lãi theo THÁNG mà quên chia $r_{\\text{tháng}} = \\frac{6\\%}{12} = 0.5\\% = 0.005$ và đổi số kỳ $n = 12 \\times \\text{số năm}$!',
      'Nhầm lẫn gửi ĐẦU tháng (có thêm nhân tử $(1+r)$) với gửi CUỐI tháng (không có nhân tử $(1+r)$ ngoài cùng).',
    ],
    sandboxKind: 'function_3d',
    sandboxVariant: 'exp_log',
    sandboxHint: 'Quan sát đường tăng trưởng hàm mũ a^x (xanh) và hàm ngược log_a(x) (xanh lá) dùng để giải ngược số kỳ hạn n.',
    params: [
      { key: 'base', label: 'Hệ số tăng trưởng (1+r)', min: 1.2, max: 3.0, step: 0.1, defaultValue: 1.8 },
      { key: 'x0', label: 'Số kỳ hạn n', min: 0.5, max: 3.0, step: 0.25, defaultValue: 2.0 },
    ],
  },

  // =========================================================================
  // GOI 4: DAI HOC, KY THUAT & AI (STEM+: 5 BAI)
  // =========================================================================

  {
    id: 'stem-calc-taylor-maclaurin',
    grade: 12,
    branch: 'algebra',
    difficulty: 'olympiad',
    branchSubLabel: 'STEM & Giải tích ĐH • Chuỗi Taylor – Maclaurin',
    title: 'Chuỗi Taylor – Maclaurin & Xấp Xỉ Đa Thức Hàm Sơ Cấp',
    topics: ['calculus', 'olympiad_imo'],
    formulaTeX:
      'f(x) = \\sum_{k=0}^n \\frac{f^{(k)}(x_0)}{k!}(x - x_0)^k + R_n(x)',
    subFormulaTeX:
      'e^x = \\sum_{k=0}^{\\infty}\\frac{x^k}{k!}; \\quad \\sin x = x - \\frac{x^3}{3!} + \\frac{x^5}{5!} - \\dots; \\quad \\cos x = 1 - \\frac{x^2}{2!} + \\frac{x^4}{4!} - \\dots',
    symbols: [
      { symbolTeX: 'f^{(k)}(x_0)', meaning: 'Đạo hàm cấp k của f tại tâm khai triển x0 (Maclaurin khi x0 = 0)', colorTag: 'blue' },
      { symbolTeX: 'R_n(x)', meaning: 'Phần dư Lagrange: R_n(x) = f^(n+1)(c)/(n+1)! · (x-x0)^(n+1) dùng chặn sai số', colorTag: 'green' },
      { symbolTeX: 'o(x^n)', meaning: 'Phần dư Peano (vô cùng bé bậc cao hơn x^n) cực mạnh khi tính giới hạn 0/0', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Khớp toàn bộ đạo hàm cấp 0..n tại x0 & Công thức Euler e^{ix}',
      steps: [
        {
          stepTitle: 'Xây dựng đa thức Pn(x) khớp đạo hàm cấp k tại x0',
          explanation:
            'Giả sử $P_n(x) = \\sum_{k=0}^n c_k (x - x_0)^k$. Lấy đạo hàm $k$ lần rồi thay $x = x_0$: mọi số hạng khác triệt tiêu, chỉ còn $P_n^{(k)}(x_0) = k! \\cdot c_k \\implies c_k = \\frac{f^{(k)}(x_0)}{k!}$.',
          mathTeX: 'P_n^{(k)}(x_0) = k!\\, c_k = f^{(k)}(x_0) \\implies c_k = \\frac{f^{(k)}(x_0)}{k!}',
          sandboxPreset: { deg: 3 },
        },
        {
          stepTitle: 'Hệ quả chấn động nhất toán học: Công thức Euler từ Maclaurin',
          explanation:
            'Thay $x = i\\theta$ vào chuỗi $e^x = \\sum \\frac{x^k}{k!}$ và tách phần thực (bậc chẵn) với phần ảo (bậc lẻ): phần thực ra đúng $\\cos\\theta$, phần ảo ra đúng $i\\sin\\theta$!',
          mathTeX: 'e^{i\\theta} = \\left(1 - \\frac{\\theta^2}{2!} + \\frac{\\theta^4}{4!} - \\dots\\right) + i\\left(\\theta - \\frac{\\theta^3}{3!} + \\frac{\\theta^5}{5!} - \\dots\\right) = \\cos\\theta + i\\sin\\theta',
          sandboxPreset: { deg: 7 },
        },
      ],
      qedTeX: 'e^{i\\pi} + 1 = 0 \\quad (\\text{Hệ quả trực tiếp từ chuỗi Maclaurin})',
    },
    examples: [
      {
        title: 'Khử giới hạn 0/0 cực nhanh bằng Maclaurin (không cần L\'Hôpital 3 lần)',
        problem: 'Tính giới hạn $L = \\lim_{x \\to 0} \\frac{\\sin x - x + \\frac{x^3}{6}}{x^5}$.',
        substitutionTeX:
          'Khai triển $\\sin x = x - \\frac{x^3}{6} + \\frac{x^5}{120} + o(x^5) \\implies$ Tử số $= \\frac{x^5}{120} + o(x^5)$.',
        resultText: 'L = 1/120',
        presetParams: { deg: 5 },
      },
      {
        title: 'Ước lượng sin(0.5) chính xác tới 5 chữ số thập phân',
        problem: 'Dùng đa thức Maclaurin bậc 5 tính gần đúng $\\sin(0.5)$ và đánh giá sai số.',
        substitutionTeX:
          '$\\sin(0.5) \\approx 0.5 - \\frac{0.5^3}{6} + \\frac{0.5^5}{120} = 0.5 - 0.020833 + 0.000260 = 0.479427$. Sai số $|R_5| \\le \\frac{0.5^7}{7!} \\approx 1.5 \\times 10^{-6}$.',
        resultText: 'sin(0.5) ≈ 0.479426 (chính xác 5 chữ số thập phân)',
        presetParams: { deg: 5 },
      },
    ],
    formulaSheet: [
      { name: 'Khai triển Maclaurin e^x (mọi x ∈ R)', tex: 'e^x = 1 + x + \\frac{x^2}{2!} + \\frac{x^3}{3!} + \\dots + \\frac{x^n}{n!} + o(x^n)' },
      { name: 'Khai triển sin(x) và cos(x)', tex: '\\sin x = x - \\frac{x^3}{3!} + \\frac{x^5}{5!} - \\dots; \\qquad \\cos x = 1 - \\frac{x^2}{2!} + \\frac{x^4}{4!} - \\dots' },
      { name: 'Khai triển ln(1 + x) (|x| < 1)', tex: '\\ln(1 + x) = x - \\frac{x^2}{2} + \\frac{x^3}{3} - \\frac{x^4}{4} + \\dots' },
      { name: 'Khai triển nhị thức Newton mở rộng (1 + x)^α', tex: '(1 + x)^\\alpha = 1 + \\alpha x + \\frac{\\alpha(\\alpha-1)}{2!}x^2 + \\dots \\quad (|x| < 1)' },
      { name: 'Chuỗi hình học & arctan(x)', tex: '\\frac{1}{1 - x} = \\sum_{k=0}^\\infty x^k; \\qquad \\arctan x = x - \\frac{x^3}{3} + \\frac{x^5}{5} - \\dots', level: 'advanced' },
    ],
    pitfalls: [
      'Dùng khai triển Maclaurin cho $\\ln(1+x)$ hoặc $\\frac{1}{1-x}$ khi $|x| \\ge 1$ (ngoài bán kính hội tụ $R=1$) làm chuỗi phân kỳ hoàn toàn!',
      'Cắt chuỗi quá sớm khi tính giới hạn: nếu số hạng bậc thấp triệt tiêu nhau (như $\\sin x - x$), phải khai triển tiếp tới bậc đầu tiên KHÔNG triệt tiêu.',
    ],
    sandboxKind: 'function_3d',
    sandboxVariant: 'taylor_approx_3d',
    sandboxHint: 'Tăng bậc đa thức Taylor deg từ 1 → 3 → 5 → 7 để thấy đường cam ôm sát hoàn hảo vào sóng sin(x) xanh!',
    params: [
      { key: 'deg', label: 'Bậc đa thức Taylor (1, 3, 5, 7)', min: 1, max: 7, step: 2, defaultValue: 3 },
    ],
  },

  {
    id: 'stem-calc-fourier-fft',
    grade: 12,
    branch: 'algebra',
    difficulty: 'olympiad',
    branchSubLabel: 'STEM & Xử lý tín hiệu • Chuỗi Fourier & FFT',
    title: 'Chuỗi Fourier & Biến Đổi Fourier Rời Rạc (DFT / FFT)',
    topics: ['trigonometry', 'calculus', 'olympiad_imo'],
    formulaTeX:
      'f(x) = \\frac{a_0}{2} + \\sum_{n=1}^{\\infty} \\big(a_n \\cos nx + b_n \\sin nx\\big) \\quad|\\quad X_k = \\sum_{n=0}^{N-1} x_n e^{-i\\frac{2\\pi}{N}kn}',
    subFormulaTeX:
      'a_n = \\frac{1}{\\pi}\\int_{-\\pi}^{\\pi} f(x)\\cos(nx)\\,dx, \\qquad b_n = \\frac{1}{\\pi}\\int_{-\\pi}^{\\pi} f(x)\\sin(nx)\\,dx',
    symbols: [
      { symbolTeX: 'a_n, b_n', meaning: 'Hệ số phổ biên độ của hài bậc n (tích vô hướng chiếu f lên cơ sở trực giao cos/sin)', colorTag: 'blue' },
      { symbolTeX: 'X_k', meaning: 'Biến đổi Fourier rời rạc (DFT): cường độ & pha tại tần số k của tín hiệu số x_n', colorTag: 'green' },
      { symbolTeX: 'O(N\\log N)', meaning: 'Độ phức tạp thuật toán Cooley–Tukey FFT (nhanh gấp hàng vạn lần so với O(N²) của DFT thuần)', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Tính trực giao của hệ hàm lượng giác & Đẳng thức năng lượng Parseval',
      steps: [
        {
          stepTitle: 'Tích vô hướng trực giao tách từng tần số độc lập',
          explanation:
            'Trên $[-\\pi; \\pi]$, mọi tích phân của $\\cos(mx)\\cos(nx)$ hay $\\sin(mx)\\sin(nx)$ với $m \\ne n$ đều BẰNG 0! Nhân hai vế chuỗi Fourier với $\\sin(mx)$ và lấy tích phân lập tức lọc ra đúng duy nhất hệ số $b_m$.',
          mathTeX: '\\int_{-\\pi}^{\\pi} \\sin(mx)\\sin(nx)\\,dx = \\pi \\delta_{mn} \\implies b_m = \\frac{1}{\\pi}\\int_{-\\pi}^{\\pi} f(x)\\sin(mx)\\,dx',
          sandboxPreset: { terms: 3, phaseDeg: 45 },
        },
        {
          stepTitle: 'Định lý Parseval: Bảo toàn năng lượng giữa miền thời gian và miền tần số',
          explanation:
            'Tương tự định lý Pythagore trong không gian vô hạn chiều $L^2$: tổng bình phương tín hiệu theo thời gian bằng đúng tổng bình phương biên độ các thành phần tần số.',
          mathTeX: '\\frac{1}{\\pi}\\int_{-\\pi}^{\\pi} |f(x)|^2\\,dx = \\frac{a_0^2}{2} + \\sum_{n=1}^{\\infty}(a_n^2 + b_n^2)',
          sandboxPreset: { terms: 9, phaseDeg: 90 },
        },
      ],
      qedTeX: '\\text{Sóng vuông: } f(x) = \\frac{4}{\\pi}\\left(\\sin x + \\frac{\\sin 3x}{3} + \\frac{\\sin 5x}{5} + \\dots\\right)',
    },
    examples: [
      {
        title: 'Khai triển Fourier sóng vuông lẻ chu kỳ 2π & Công thức Leibniz cho π',
        problem: 'Với sóng vuông $f(x) = 1$ trên $(0; \\pi)$ và $-1$ trên $(-\\pi; 0)$, tìm chuỗi Fourier và suy ra chuỗi $\\frac{\\pi}{4}$.',
        substitutionTeX:
          'Hàm lẻ $\\Rightarrow a_n = 0$. $b_n = \\frac{2}{\\pi}\\int_0^\\pi \\sin(nx)\\,dx = \\frac{2(1 - (-1)^n)}{n\\pi}$ ($= \\frac{4}{n\\pi}$ khi $n$ lẻ). Thay $x = \\frac{\\pi}{2}$ vào chuỗi.',
        resultText: 'π/4 = 1 - 1/3 + 1/5 - 1/7 + ...',
        presetParams: { terms: 7, phaseDeg: 90 },
      },
      {
        title: 'Tốc độ tăng tốc của FFT khi xử lý âm thanh 4096 mẫu',
        problem: 'So sánh số phép toán giữa DFT trực tiếp ($N^2$) và FFT ($N\\log_2 N$) với khung âm thanh $N = 4096 = 2^{12}$.',
        substitutionTeX: '$N^2 = 16,777,216$ phép toán so với $N\\log_2 N = 4096 \\times 12 = 49,152$ phép toán.',
        resultText: 'FFT nhanh hơn gấp ~341 lần so với DFT trực tiếp',
        presetParams: { terms: 11, phaseDeg: 180 },
      },
    ],
    formulaSheet: [
      { name: 'Chuỗi Fourier dạng thực (chu kỳ 2π)', tex: 'f(x) = \\frac{a_0}{2} + \\sum_{n=1}^{\\infty}(a_n \\cos nx + b_n \\sin nx)' },
      { name: 'Chuỗi Fourier dạng phức gọn đẹp', tex: 'f(x) = \\sum_{n=-\\infty}^{\\infty} c_n e^{inx}, \\qquad c_n = \\frac{1}{2\\pi}\\int_{-\\pi}^{\\pi} f(x)e^{-inx}\\,dx' },
      { name: 'Biến đổi Fourier liên tục (FT & IFT)', note: 'Công thức nghịch đảo tại mọi điểm với hàm Schwartz, theo quy ước tần số góc.', tex: '\\hat{f}(\\omega) = \\int_{-\\infty}^{\\infty} f(t)e^{-i\\omega t}\\,dt; \\qquad f(t) = \\frac{1}{2\\pi}\\int_{-\\infty}^{\\infty} \\hat{f}(\\omega)e^{i\\omega t}\\,d\\omega' },
      { name: 'Định lý Tích chập (Convolution Theorem)', tex: '\\mathcal{F}\\{f * g\\} = \\mathcal{F}\\{f\\} \\cdot \\mathcal{F}\\{g\\} \\quad (\\text{Tích chập miền thời gian} = \\text{Nhân miền tần số!})', level: 'advanced' },
      { name: 'Định lý lấy mẫu Nyquist–Shannon', tex: 'f_s > 2 f_{\\max} \\quad (\\text{Âm thanh CD } 44.1\\text{ kHz} > 2 \\times 20\\text{ kHz})', level: 'advanced' },
    ],
    pitfalls: [
      'Hiện tượng Gibbs: Tại điểm gián đoạn bước nhảy (như cạnh đứng sóng vuông), chuỗi Fourier hữu hạn luôn vọt lố (overshoot) khoảng $9\\%$ biên độ dù tăng $N$ lớn tới đâu.',
      'Vi phạm tần số Nyquist ($f_s \\le 2f_{\\max}$) gây hiện tượng méo gập tần số (Aliasing) không thể khôi phục tín hiệu gốc.',
    ],
    sandboxKind: 'function_3d',
    sandboxVariant: 'fourier_epicycles_2d',
    sandboxHint: 'Tăng số vòng tròn ngoại luân (terms) từ 1 đến 13 và xoay góc pha để thấy các vòng quay điều hòa vẽ nên sóng vuông hoàn hảo!',
    params: [
      { key: 'terms', label: 'Số sóng hài (Epicycles)', min: 1, max: 13, step: 1, defaultValue: 5 },
      { key: 'phaseDeg', label: 'Góc pha quay (°)', min: 0, max: 360, step: 10, defaultValue: 45 },
    ],
  },

  {
    id: 'stem-calc-multiple-green',
    grade: 12,
    branch: 'algebra',
    difficulty: 'olympiad',
    branchSubLabel: 'STEM & Giải tích đa biến • Tích phân kép & Green',
    title: 'Tích Phân Kép, Đổi Biến Tọa Độ Cực & Định Lý Green – Stokes',
    topics: ['calculus', 'olympiad_imo'],
    formulaTeX:
      '\\iint_D f(x, y)\\,dx\\,dy = \\iint_{D\'} f(r\\cos\\theta, r\\sin\\theta)\\,r\\,dr\\,d\\theta',
    subFormulaTeX:
      '\\text{Định lý Green: } \\oint_{\\partial D^+} (P\\,dx + Q\\,dy) = \\iint_D \\left(\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y}\\right)dx\\,dy',
    symbols: [
      { symbolTeX: 'J = r', meaning: 'Định thức Jacobian của phép đổi biến tọa độ cực x = r cosθ, y = r sinθ (dA = r dr dθ)', colorTag: 'blue' },
      { symbolTeX: '\\partial D^+', meaning: 'Đường biên đóng của miền D định hướng ngược chiều kim đồng hồ (miền D nằm bên trái)', colorTag: 'green' },
      { symbolTeX: '\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y}', meaning: 'Độ xoáy (2D Curl) của trường vectơ F = (P, Q) tại mỗi vi phân diện tích', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Chiến công huyền thoại của Tọa độ cực: Tính tích phân Gauss ∫e^{-x²}dx = √π',
      steps: [
        {
          stepTitle: 'Bình phương tích phân 1D để nâng lên miền mặt phẳng R²',
          explanation:
            'Hàm $e^{-x^2}$ không có nguyên hàm sơ cấp! Nhưng đặt $I = \\int_{-\\infty}^{\\infty} e^{-x^2}dx$, ta nhân bản nó thành tích phân kép trên toàn mặt phẳng $\\mathbb{R}^2$ nhờ định lý Fubini.',
          mathTeX: 'I^2 = \\left(\\int_{-\\infty}^{\\infty} e^{-x^2}dx\\right)\\left(\\int_{-\\infty}^{\\infty} e^{-y^2}dy\\right) = \\iint_{\\mathbb{R}^2} e^{-(x^2+y^2)}\\,dx\\,dy',
          sandboxPreset: { uMax: 2.4, pow: 1.3 },
        },
        {
          stepTitle: 'Đổi sang tọa độ cực — nhân tử Jacobian r biến mọi thứ thành sơ cấp!',
          explanation:
            'Với $x^2+y^2 = r^2$ và $dx\\,dy = r\\,dr\\,d\\theta$: nguyên hàm của $r e^{-r^2}$ là $-\\frac{1}{2}e^{-r^2}$ siêu dễ!',
          mathTeX: 'I^2 = \\int_0^{2\\pi} d\\theta \\int_0^{\\infty} e^{-r^2}\\,r\\,dr = 2\\pi \\cdot \\left[-\\frac{1}{2}e^{-r^2}\\right]_0^{\\infty} = \\pi \\implies I = \\sqrt{\\pi}',
          sandboxPreset: { uMax: 3.0, pow: 1.6 },
        },
      ],
      qedTeX: '\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi} \\quad (\\text{Nền móng của Phân phối Chuẩn Gauss!})',
    },
    examples: [
      {
        title: 'Tính diện tích hình tròn bằng Định lý Green',
        problem: 'Dùng hệ quả Định lý Green $S(D) = \\frac{1}{2}\\oint_{\\partial D^+} (x\\,dy - y\\,dx)$ để tính diện tích hình tròn bán kính $R$.',
        substitutionTeX:
          'Tham số hóa đường tròn: $x = R\\cos t, y = R\\sin t$ ($0 \\le t \\le 2\\pi$). Khi đó $x\\,dy - y\\,dx = R^2(\\cos^2 t + \\sin^2 t)\\,dt = R^2 dt$.',
        resultText: 'S = πR²',
        presetParams: { uMax: 2.8, pow: 1.4 },
      },
      {
        title: 'Tính tích phân kép trên hình tròn bằng tọa độ cực',
        problem: 'Tính $I = \\iint_{x^2+y^2 \\le 4} (x^2 + y^2)\\,dx\\,dy$.',
        substitutionTeX: '$I = \\int_0^{2\\pi} d\\theta \\int_0^2 r^2 \\cdot r\\,dr = 2\\pi \\cdot \\left[\\frac{r^4}{4}\\right]_0^2 = 2\\pi \\cdot 4$',
        resultText: 'I = 8π',
        presetParams: { uMax: 2.2, pow: 1.8 },
      },
    ],
    formulaSheet: [
      { name: 'Định lý Fubini (Tích phân lặp trên hình chữ nhật)', tex: '\\iint_{[a,b]\\times[c,d]} f(x,y)\\,dx\\,dy = \\int_a^b \\left(\\int_c^d f(x,y)\\,dy\\right)dx' },
      { name: 'Công thức đổi biến tổng quát (Jacobian)', tex: '\\iint_D f(x,y)\\,dx\\,dy = \\iint_{D\'} f(x(u,v), y(u,v))\\left|\\frac{\\partial(x,y)}{\\partial(u,v)}\\right|du\\,dv' },
      { name: 'Tọa độ trụ & Tọa độ cầu 3D', tex: 'dV_{\\text{trụ}} = r\\,dr\\,d\\theta\\,dz; \\qquad dV_{\\text{cầu}} = \\rho^2\\sin\\phi\\,d\\rho\\,d\\phi\\,d\\theta', level: 'advanced' },
      { name: 'Hệ quả Green tính diện tích từ đường biên', tex: 'S(D) = \\oint_{\\partial D^+} x\\,dy = -\\oint_{\\partial D^+} y\\,dx = \\frac{1}{2}\\oint_{\\partial D^+} (x\\,dy - y\\,dx)' },
      { name: 'Bộ ba vĩ đại Giải tích vectơ (Green – Stokes – Gauss)', tex: '\\iint_S (\\nabla \\times \\vec{F})\\cdot d\\vec{S} = \\oint_{\\partial S} \\vec{F}\\cdot d\\vec{r}; \\qquad \\iiint_V (\\nabla \\cdot \\vec{F})\\,dV = \\oiint_{\\partial V} \\vec{F}\\cdot d\\vec{S}', level: 'advanced' },
    ],
    pitfalls: [
      'QUÊN nhân định thức Jacobian $r$ khi đổi sang tọa độ cực ($dx\\,dy = r\\,dr\\,d\\theta$, KHÔNG phải $dr\\,d\\theta$!) và quên $\\rho^2\\sin\\phi$ trong tọa độ cầu.',
      'Áp dụng định lý Green cho miền có điểm kỳ dị bên trong (như $\\frac{-y\\,dx + x\\,dy}{x^2+y^2}$ chứa gốc $O$) mà không khoét lỗ biên trong.',
    ],
    sandboxKind: 'function_3d',
    sandboxVariant: 'ibp_area_proof',
    sandboxHint: 'Quan sát phép phân hoạch miền diện tích hai chiều theo hai thứ tự tích phân (dọc u và ngang v — trực giác của Định lý Fubini).',
    params: [
      { key: 'uMax', label: 'Biên miền tích phân uMax', min: 1.4, max: 3.4, step: 0.2, defaultValue: 2.6 },
      { key: 'pow', label: 'Độ cong biên miền', min: 0.6, max: 2.0, step: 0.1, defaultValue: 1.4 },
    ],
  },

  {
    id: 'stem-prob-markov-chains',
    grade: 12,
    branch: 'algebra',
    difficulty: 'olympiad',
    branchSubLabel: 'STEM & AI • Quá trình ngẫu nhiên Markov',
    title: 'Xích Markov (Markov Chains), Ma Trận Chuyển Trạng Thái & Phân Phối Dừng',
    topics: ['probability', 'olympiad_imo'],
    formulaTeX:
      'P(X_{n+1}=j \\mid X_n=i, X_{n-1},\\dots) = P(X_{n+1}=j \\mid X_n=i) = p_{ij}',
    subFormulaTeX:
      '\\pi^{(n)} = \\pi^{(0)} P^n; \\qquad \\text{Phân phối dừng (Trị riêng } \\lambda=1\\text{): } \\pi P = \\pi,\\; \\sum_i \\pi_i = 1',
    symbols: [
      { symbolTeX: 'P = (p_{ij})', meaning: 'Ma trận chuyển trạng thái (Stochastic Matrix): mọi phần tử ≥ 0 và tổng mỗi HÀNG bằng 1', colorTag: 'blue' },
      { symbolTeX: '\\pi^{(n)}', meaning: 'Vectơ phân phối xác suất của hệ thống sau n bước chuyển trạng thái', colorTag: 'green' },
      { symbolTeX: '\\pi = \\pi P', meaning: 'Phân phối dừng (Stationary Distribution): vectơ riêng trái ứng với trị riêng λ = 1 của P', colorTag: 'amber' },
    ],
    proof: {
      methodName: 'Phương trình Chapman–Kolmogorov & Giải phân phối dừng 2 trạng thái',
      steps: [
        {
          stepTitle: 'Xác suất chuyển sau n bước chính là lũy thừa ma trận P^n',
          explanation:
            'Theo công thức xác suất toàn phần, xác suất đi từ $i$ đến $j$ trong 2 bước là $p_{ij}^{(2)} = \\sum_k p_{ik} p_{kj} = (P^2)_{ij}$. Quy nạp lập tức suy ra phân phối sau $n$ bước là $\\pi^{(n)} = \\pi^{(0)} P^n$.',
          mathTeX: 'p_{ij}^{(m+n)} = \\sum_k p_{ik}^{(m)} p_{kj}^{(n)} \\iff P^{(m+n)} = P^m P^n',
          sandboxPreset: { a: 2.0, b: 0.6, d: 1.5, deg: 35 },
        },
        {
          stepTitle: 'Hội tụ về phân phối dừng (Định lý Perron–Frobenius)',
          explanation:
            'Nếu xích Markov bất khả quy và không tuần hoàn (Ergodic), dù xuất phát từ $\\pi^{(0)}$ nào thì khi $n \\to \\infty$, hệ luôn hội tụ về DUY NHẤT phân phối cân bằng $\\pi$ thỏa $\\pi P = \\pi$ (tức $\\pi$ là vectơ riêng trái ứng với trị riêng trội $\\lambda_1 = 1$).',
          mathTeX: 'P = \\begin{pmatrix} 1-\\alpha & \\alpha \\\\ \\beta & 1-\\beta \\end{pmatrix} \\implies \\pi = \\left(\\frac{\\beta}{\\alpha+\\beta},\\; \\frac{\\alpha}{\\alpha+\\beta}\\right)',
          sandboxPreset: { a: 2.2, b: 0.8, d: 1.4, deg: 26 },
        },
      ],
      qedTeX: '\\lim_{n \\to \\infty} \\pi^{(0)} P^n = \\pi \\quad (\\pi P = \\pi,\\; \\sum \\pi_i = 1)',
    },
    examples: [
      {
        title: 'Dự báo thời tiết Nắng – Mưa dài hạn bằng Xích Markov',
        problem: 'Nếu hôm nay Nắng, mai Mưa với XS $0.2$. Nếu hôm nay Mưa, mai Nắng với XS $0.6$. Hỏi về lâu dài tỉ lệ ngày Nắng là bao nhiêu?',
        substitutionTeX:
          '$\\alpha = 0.2$ (Nắng→Mưa), $\\beta = 0.6$ (Mưa→Nắng). Giải $\\pi_1(0.2) = \\pi_2(0.6)$ với $\\pi_1 + \\pi_2 = 1 \\implies \\pi_1 = \\frac{0.6}{0.2+0.6} = 0.75$.',
        resultText: '75% ngày Nắng, 25% ngày Mưa',
        presetParams: { a: 2.2, b: 0.8, d: 1.4, deg: 25 },
      },
      {
        title: 'Bản chất thuật toán Google PageRank',
        problem: 'Một người lướt web nhảy ngẫu nhiên theo liên kết với hệ số tắt dần $d = 0.85$ và nhảy ngẫu nhiên toàn web với $1-d = 0.15$. Điểm PageRank là gì?',
        substitutionTeX:
          'Ma trận Google $G = d M + \\frac{1-d}{N}\\mathbf{1}\\mathbf{1}^T$ là ma trận dương chặt $\\implies$ luôn tồn tại duy nhất phân phối dừng $\\pi G = \\pi$.',
        resultText: 'PageRank là vectơ riêng dừng π ứng với trị riêng λ = 1',
        presetParams: { a: 2.0, b: 0.5, d: 1.6, deg: 32 },
      },
    ],
    formulaSheet: [
      { name: 'Tính chất Markov (Không nhớ)', tex: 'P(X_{n+1}=j \\mid X_n=i, X_{n-1},\\dots, X_0) = p_{ij}' },
      { name: 'Ma trận chuyển hàng (Row-Stochastic)', tex: 'p_{ij} \\ge 0, \\qquad \\sum_{j} p_{ij} = 1 \\;(\\forall i)' },
      { name: 'Phân phối dừng (Stationary Distribution)', tex: '\\pi P = \\pi \\iff (P^T - I)\\pi^T = 0, \\qquad \\sum_i \\pi_i = 1' },
      { name: 'Công thức kín cho Xích 2 trạng thái', tex: '\\pi_1 = \\frac{p_{21}}{p_{12} + p_{21}}, \\qquad \\pi_2 = \\frac{p_{12}}{p_{12} + p_{21}}' },
      { name: 'Điều kiện Cân bằng chi tiết (MCMC / Metropolis-Hastings)', tex: '\\pi_i p_{ij} = \\pi_j p_{ji} \\;(\\forall i, j) \\implies \\pi \\text{ là phân phối dừng!}', level: 'advanced' },
    ],
    pitfalls: [
      'Nhầm quy ước hàng vs cột: nếu tổng mỗi HÀNG bằng 1 thì viết $\\pi P = \\pi$ (nhân trái); nếu tổng mỗi CỘT bằng 1 thì phải viết $P\\pi = \\pi$ (nhân phải)!',
      'Quên phương trình chuẩn hóa $\\sum \\pi_i = 1$: hệ $\\pi(P - I) = 0$ luôn có vô số nghiệm tỉ lệ nên BẮT BUỘC thay 1 phương trình dư bằng $\\sum \\pi_i = 1$.',
    ],
    sandboxKind: 'vector_3d',
    sandboxVariant: 'eigenvector_2d',
    sandboxHint: 'Xoay hướng vectơ v để tìm phương VECTƠ RIÊNG (nơi Av cùng phương với v) — chính là cơ chế hội tụ phân phối dừng của Xích Markov!',
    params: [
      { key: 'a', label: 'Phần tử ma trận a11', min: 1.0, max: 3.0, step: 0.2, defaultValue: 2.2 },
      { key: 'b', label: 'Liên kết chéo a12', min: -1.2, max: 1.2, step: 0.1, defaultValue: 0.8 },
      { key: 'd', label: 'Phần tử ma trận a22', min: 0.8, max: 2.8, step: 0.2, defaultValue: 1.4 },
      { key: 'deg', label: 'Góc vectơ trạng thái (°)', min: 0, max: 180, step: 2, defaultValue: 26 },
    ],
  },

  {
    id: 'stem-ai-convex-kkt-backprop',
    grade: 12,
    branch: 'algebra',
    difficulty: 'olympiad',
    branchSubLabel: 'STEM & Trí tuệ nhân tạo • Tối ưu lồi & Deep Learning',
    title: 'Tối Ưu Lồi (Convex Optimization), Điều Kiện KKT & Lan Truyền Ngược (Backprop)',
    topics: ['inequalities', 'calculus', 'olympiad_imo'],
    formulaTeX:
      '\\nabla f(x^*) + \\sum_{i} \\lambda_i \\nabla g_i(x^*) = 0, \\quad \\lambda_i \\ge 0, \\quad \\lambda_i g_i(x^*) = 0',
    subFormulaTeX:
      '\\text{Backprop (Chain Rule): } \\frac{\\partial \\mathcal{L}}{\\partial W^{[l]}} = \\delta^{[l]}(a^{[l-1]})^T; \\quad \\theta_{t+1} = \\theta_t - \\eta \\nabla_\\theta \\mathcal{L}(\\theta_t)',
    symbols: [
      { symbolTeX: '\\nabla^2 f(x) \\succeq 0', meaning: 'Ma trận Hessian nửa xác định dương ⇒ hàm lồi: mọi cực tiểu địa phương đều là CỰC TIỂU TOÀN CỤC!', colorTag: 'blue' },
      { symbolTeX: '\\lambda_i g_i(x^*) = 0', meaning: 'Điều kiện bù lỏng KKT: hoặc ràng buộc bị ép chặt (g_i = 0, như Support Vectors trong SVM) hoặc λ_i = 0', colorTag: 'green' },
      { symbolTeX: '\\eta', meaning: 'Tốc độ học (Learning Rate): quá nhỏ thì chậm, quá lớn (> 2/L) thì văng phân kỳ!', colorTag: 'amber' },
      { symbolTeX: '\\delta^{[l]}', meaning: 'Tín hiệu sai số tầng l truyền ngược từ hàm mất mát L về các tầng trước qua Chain Rule', colorTag: 'rose' },
    ],
    proof: {
      methodName: 'Tại sao bài toán lồi không sợ bẫy cực tiểu địa phương & Cơ chế Backpropagation',
      steps: [
        {
          stepTitle: 'Hàm lồi: Điểm dừng ∇f(x*) = 0 chắc chắn là nghiệm tối ưu toàn cục',
          explanation:
            'Với hàm lồi khả vi, tiếp tuyến luôn nằm DƯỚI đồ thị: $f(y) \\ge f(x) + \\nabla f(x)^T(y - x)$ với mọi $y$. Nếu $\\nabla f(x^*) = 0$ thì lập tức $f(y) \\ge f(x^*)$ với mọi $y$ — không bao giờ kẹt cực tiểu giả!',
          mathTeX: 'f(y) \\ge f(x^*) + \\underbrace{\\nabla f(x^*)^T}_{0}(y - x^*) = f(x^*) \\;\\;\\forall y',
          sandboxPreset: { lr: 0.2, steps: 10, x0: 2.2, y0: 1.8 },
        },
        {
          stepTitle: 'Quy tắc dây chuyền (Backprop) tính hàng tỉ đạo hàm chỉ trong 1 lượt ngược',
          explanation:
            'Thay vì tính riêng từng đạo hàm $O(W^2)$, Backpropagation lưu trung gian kích hoạt $z^{[l]} = W^{[l]} a^{[l-1]} + b^{[l]}$ ở lượt xuôi rồi truyền ngược $\\delta^{[l]} = ((W^{[l+1]})^T \\delta^{[l+1]}) \\odot \\sigma\'(z^{[l]})$ với chi phí chỉ $O(W)$.',
          mathTeX: '\\frac{\\partial \\mathcal{L}}{\\partial z^{[l]}} = \\left((W^{[l+1]})^T \\frac{\\partial \\mathcal{L}}{\\partial z^{[l+1]}}\\right) \\odot \\sigma\'(z^{[l]})',
          sandboxPreset: { lr: 0.35, steps: 14, x0: 2.4, y0: 1.6 },
        },
      ],
      qedTeX: '\\text{Convex} + \\text{Slater} \\implies \\text{KKT là điều kiện CẦN VÀ ĐỦ cho tối ưu toàn cục}',
    },
    examples: [
      {
        title: 'Giải tối ưu có ràng buộc bất đẳng thức bằng KKT',
        problem: 'Tìm $\\min f(x, y) = x^2 + y^2$ thỏa ràng buộc $x + y \\ge 4$ (tức $g(x, y) = 4 - x - y \\le 0$).',
        substitutionTeX:
          'Lagrangian $L = x^2 + y^2 + \\lambda(4 - x - y)$. $\\nabla L = 0 \\implies 2x = \\lambda, 2y = \\lambda$. Với $\\lambda > 0 \\implies x + y = 4 \\implies x = y = 2, \\lambda = 4 \\ge 0$.',
        resultText: 'min f = 8 tại (x*, y*) = (2, 2)',
        presetParams: { lr: 0.22, steps: 12, x0: 2.0, y0: 2.0 },
      },
      {
        title: 'Gradient của hàm mất mát MSE trong hồi quy tuyến tính',
        problem: 'Cho $\\mathcal{L}(w) = \\frac{1}{2n}\\|Xw - y\\|_2^2$. Tính $\\nabla_w \\mathcal{L}$ và công thức nghiệm đóng Normal Equation.',
        substitutionTeX:
          '$\\nabla_w \\mathcal{L} = \\frac{1}{n}X^T(Xw - y) = 0 \\iff X^T X w = X^T y$.',
        resultText: 'w* = (X^T X)^(-1) X^T y',
        presetParams: { lr: 0.18, steps: 10, x0: 2.2, y0: 1.5 },
      },
    ],
    formulaSheet: [
      { name: 'Điều kiện hàm lồi bậc 1 và bậc 2', tex: 'f(y) \\ge f(x) + \\nabla f(x)^T(y-x) \\iff \\nabla^2 f(x) \\succeq 0' },
      { name: 'Hệ 4 điều kiện KKT (Karush–Kuhn–Tucker)', tex: '\\nabla L = 0; \\quad g_i(x) \\le 0; \\quad \\lambda_i \\ge 0; \\quad \\lambda_i g_i(x) = 0' },
      { name: 'Gradient Descent & Điều kiện hội tụ L-smooth', tex: '\\theta_{t+1} = \\theta_t - \\eta \\nabla f(\\theta_t), \\qquad 0 < \\eta < \\frac{2}{L}' },
      { name: 'Momentum & Adam Optimizer (Deep Learning)', tex: 'm_t = \\beta_1 m_{t-1} + (1-\\beta_1)g_t; \\quad v_t = \\beta_2 v_{t-1} + (1-\\beta_2)g_t^2; \\quad \\theta \\leftarrow \\theta - \\eta\\frac{\\hat{m}_t}{\\sqrt{\\hat{v}_t}+\\epsilon}', level: 'advanced' },
      { name: 'Softmax + Cross-Entropy Gradient siêu gọn', tex: '\\frac{\\partial \\mathcal{L}_{\\text{CE}}}{\\partial z_i} = \\hat{y}_i - y_i \\quad (\\text{Dự đoán trừ Nhãn thật!})', level: 'advanced' },
    ],
    pitfalls: [
      'Đặt Learning Rate $\\eta$ quá lớn trên thung lũng hẹp (condition number lớn) làm quỹ đạo Gradient Descent bật zic-zac qua hai vách và phân kỳ bùng nổ ($\\text{NaN}$)!',
      'Khi dùng KKT mà quên kiểm tra dấu $\\lambda_i \\ge 0$ (đối với bài toán tìm MIN ràng buộc $g_i(x) \\le 0$) dẫn tới lấy nhầm điểm yên ngựa hoặc cực đại.',
    ],
    sandboxKind: 'inequality_3d',
    sandboxVariant: 'gradient_descent_3d',
    sandboxHint: 'Tăng/giảm Learning Rate (lr) và số bước lặp trên mặt lồi paraboloid 3D để tận mắt thấy hội tụ êm mượt vs dao động zic-zac!',
    params: [
      { key: 'lr', label: 'Learning Rate η', min: 0.05, max: 0.45, step: 0.05, defaultValue: 0.2 },
      { key: 'steps', label: 'Số bước lặp', min: 2, max: 18, step: 1, defaultValue: 10 },
      { key: 'x0', label: 'Khởi tạo x0', min: -2.4, max: 2.4, step: 0.2, defaultValue: 2.2 },
      { key: 'y0', label: 'Khởi tạo y0', min: -2.4, max: 2.4, step: 0.2, defaultValue: 1.8 },
    ],
  },
];
