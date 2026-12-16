/**
 * Common Exam Pitfalls & Mathematical Traps Resolver ("Bẫy & Lỗi sai thường gặp").
 * Returns explicit hand-authored lesson.pitfalls first, then exact lesson-ID trap sets,
 * then mathematically accurate domain-specific warnings so every lesson teaches
 * students what traps to avoid in exams and proofs.
 * Strictly zero emojis.
 */

import type { MathLessonItem } from './types';

const LESSON_PITFALL_MAP: Record<string, string[]> = {
  'g9-alg-radicals-complete': [
    'Viết nhầm $\\sqrt{A^2} = A$ thay vì $|A|$ — khi $A < 0$ sẽ bị sai dấu ngay lập tức.',
    'Quên điều kiện $B \\ge 0$ khi bình phương hai vế phương trình $\\sqrt{A} = B$ (dễ dính nghiệm ngoại lai).',
    'Tách sai $\\sqrt{A + B} = \\sqrt{A} + \\sqrt{B}$ — chỉ tách được phép NHÂN/CHIA ($\\sqrt{AB} = \\sqrt{A}\\sqrt{B}$ khi $A, B \\ge 0$).',
  ],
  'g8-alg-rational-expr': [
    'Quên đặt điều kiện mẫu thức khác $0$ ($B(x) \\ne 0$) TRƯỚC khi rút gọn phân thức.',
    'Rút gọn nhầm số hạng trong tổng $\\frac{A + C}{B + C} \\ne \\frac{A}{B}$ — chỉ rút gọn được NHÂN TỬ chung.',
    'Quên đổi dấu khi trừ hai phân thức cùng mẫu: $-\\frac{a - b}{c} = \\frac{-a + b}{c}$.',
  ],
  'g6-alg-integers-abs': [
    'Nhầm $-a^2$ với $(-a)^2$: ví dụ $-3^2 = -9$ còn $(-3)^2 = +9$.',
    'Bỏ dấu ngoặc có dấu trừ đằng trước nhưng quên đổi dấu TẤT CẢ các số hạng bên trong.',
    'Giải $|A| = B$ quên điều kiện $B \\ge 0$ hoặc bỏ sót nhánh âm $A = -B$.',
  ],
  'g9-alg-quadratic': [
    'Quên kiểm tra điều kiện hệ số bậc hai $a \\ne 0$ trước khi lập $\\Delta = b^2 - 4ac$ và dùng Vi-ét.',
    'Áp dụng định lý Vi-ét $x_1 + x_2 = -\\frac{b}{a}, x_1 x_2 = \\frac{c}{a}$ khi chưa kiểm tra $\\Delta \\ge 0$ (phương trình có thể vô nghiệm thực).',
    'Nhầm dấu tổng hai nghiệm $x_1 + x_2 = \\frac{b}{a}$ (thiếu dấu trừ phía trước).',
  ],
  'g9-alg-amgm': [
    'Áp dụng AM-GM (Cauchy) cho các số chưa chứng minh không âm ($a, b \\ge 0$).',
    'Đánh giá mạnh tay làm KHÔNG tồn tại dấu bằng $a = b$ (dấu bằng phải xảy ra tại cùng một điểm cho mọi bất đẳng thức trung gian).',
    'Tách hệ số chọn điểm rơi sai khi $a, b$ có ràng buộc không đối xứng (ví dụ $a \\ge 2$ phải tách $a + \\frac{4}{a}$ thay vì $a + \\frac{1}{a}$).',
  ],
  'g9-alg-cauchy-schwarz': [
    'Quên điều kiện xảy ra dấu bằng tỉ lệ $\\frac{a_1}{b_1} = \\frac{a_2}{b_2} = \\cdots = \\frac{a_n}{b_n}$ (cùng chiều dương nếu có căn).',
    'Nhầm chiều bất đẳng thức: $(a_1b_1 + a_2b_2)^2 \\le (a_1^2+a_2^2)(b_1^2+b_2^2)$ chứ không phải chiều ngược lại.',
  ],
  'g9-alg-engel-titu': [
    'Quên điều kiện mẫu số phải DƯƠNG chặt ($b_i > 0$) khi áp dụng dạng cộng mẫu $\\sum \\frac{a_i^2}{b_i} \\ge \\frac{(\\sum a_i)^2}{\\sum b_i}$.',
    'Quên bình phương ở tử số khi ghép phân thức (phải đưa về dạng $\\frac{a_i^2}{b_i}$ hoặc dùng $\\frac{(\\sqrt{x_i})^2}{b_i}$).',
  ],
  'g11-alg-exp-log': [
    'Quên điều kiện cơ số $a > 0, a \\ne 1$ và biểu thức trong logarit $b > 0$.',
    'Viết nhầm $\\log_a(x + y) = \\log_a x + \\log_a y$ — logarit biến TÍCH thành TỔNG, không tách được tổng!',
    'Quên đảo chiều bất đẳng thức khi giải với cơ số $0 < a < 1$.',
  ],
  'g11-trig-equations': [
    'Quên đặt điều kiện mẫu khác $0$ khi phương trình có $\\tan x$ ($\\cos x \\ne 0$) hoặc $\\cot x$ ($\\sin x \\ne 0$).',
    'Nhầm chu kỳ nghiệm: $\\sin x = \\sin\\alpha$ có $2$ họ nghiệm chu kỳ $k2\\pi$, trong khi $\\tan x = \\tan\\alpha$ chỉ có $1$ họ nghiệm chu kỳ $k\\pi$.',
    'Quên kiểm tra điều kiện $|m| \\le 1$ cho $\\sin x = m, \\cos x = m$ hoặc $a^2 + b^2 \\ge c^2$ cho $a\\sin x + b\\cos x = c$.',
  ],
  'g12-calc-antiderivative-table': [
    'Quên hằng số tích phân $+ C$ trong đáp án nguyên hàm bất định.',
    'Quên dấu giá trị tuyệt đối trong $\\int \\frac{dx}{x} = \\ln|x| + C$ và quên hệ số $\\frac{1}{a}$ khi tính $\\int f(ax+b)\\,dx = \\frac{1}{a}F(ax+b) + C$.',
    'Nhầm dấu giữa đạo hàm và nguyên hàm của $\\sin x, \\cos x$: $\\int \\sin x\\,dx = -\\cos x + C$, còn $\\int \\cos x\\,dx = \\sin x + C$.',
  ],
  'g12-calc-integration-methods': [
    'Đổi biến trong tích phân xác định nhưng QUÊN đổi cận theo biến mới $t = u(x)$.',
    'Chọn sai thứ tự ưu tiên đặt $u$ trong tích phân từng phần (quy tắc chuẩn: Nhất Log – Nhì Đa – Tam Lượng – Tứ Mũ).',
  ],
  'g12-calc-area-volume-arc': [
    'Quên dấu giá trị tuyệt đối $|f(x) - g(x)|$ khi tính diện tích hình phẳng (đồ thị có thể đổi vị trí trên/dưới trong đoạn $[a,b]$).',
    'Quên nhân hằng số $\\pi$ trong công thức thể tích tròn xoay $V = \\pi \\int_a^b [f(x)]^2\\,dx$, hoặc viết nhầm thành $[f(x) - g(x)]^2$ thay vì $|f(x)^2 - g(x)^2|$.',
  ],
  'g5-geo-circle': [
    'Tính chu vi nửa hình tròn chỉ lấy $\\pi r$ mà QUÊN cộng thêm đường kính $2r$ ($C_{\\text{nửa}} = \\pi r + 2r$).',
    'Nhầm giữa đường kính $d$ và bán kính $r$: diện tích phải là $\\pi r^2 = \\frac{\\pi d^2}{4}$, không phải $\\pi d^2$.',
  ],
  'g8-geo-pythagoras': [
    'Áp dụng $a^2 + b^2 = c^2$ mà xác định nhầm cạnh huyền $c$ (cạnh huyền luôn đối diện góc vuông $90^{\\circ}$ và là cạnh dài nhất).',
    'Quên khai căn ở bước cuối cùng (dừng lại ở $c^2$ thay vì $c = \\sqrt{a^2 + b^2}$).',
  ],
  'g10-geo-heron-cosine': [
    'Quên dấu trừ trong định lý Cosin $c^2 = a^2 + b^2 - 2ab\\cos C$ (nếu góc $C$ tù thì $\\cos C < 0$, nên $-2ab\\cos C$ trở thành dương).',
    'Nhầm chu vi $2p = a + b + c$ với nửa chu vi $p = \\frac{a+b+c}{2}$ khi thay vào công thức Heron.',
  ],
  'g10-alg-statistics-descriptive': [
    'Quên sắp xếp mẫu số liệu theo thứ tự TĂNG DẦN trước khi tìm trung vị $M_e$ và tứ phân vị $Q_1, Q_3$.',
    'Nhầm phương sai $s^2$ (đơn vị bình phương) với độ lệch chuẩn $s = \\sqrt{s^2}$, hoặc nhầm chia $n$ (tổng thể) với $n - 1$ (mẫu hiệu chỉnh).',
  ],
  'g11-geo-circumscribed-spheres': [
    'Dùng sai công thức bán kính cầu ngoại tiếp chóp có cạnh bên vuông góc đáy: nhớ hệ số $\\left(\\frac{SA}{2}\\right)^2$, KHÔNG phải $SA^2$.',
    'Quên kiểm tra đáy có nội tiếp được đường tròn hay không trước khi dựng trục ngoại tiếp mặt đáy.',
  ],
  'g12-alg-de-moivre': [
    'Quên kiểm tra góc phần tư của $(a, b)$ khi tìm argument $\\varphi$ bằng $\\arctan(b/a)$ (nếu $a < 0$ phải cộng/trừ $\\pi$).',
    'Quên rằng $z^n = w$ có đúng $n$ nghiệm phức phân biệt (không chỉ lấy $k = 0$), lệch nhau góc $\\frac{2\\pi}{n}$.',
  ],
  'g12-alg-hyperbolic-series': [
    'Nhầm dấu đồng nhất thức cơ bản: $\\cosh^2 x - \\sinh^2 x = 1$ (dấu TRỪ, ngược với $\\cos^2 x + \\sin^2 x = 1$).',
    'Dùng chuỗi Taylor/Maclaurin ngoài miền hội tụ (ví dụ $\\ln(1+x)$ chỉ hội tụ trên $(-1, 1]$).',
  ],
  'g8-alg-sq-id': [
    'Viết thiếu số hạng tích đôi $2ab$: $(a + b)^2 = a^2 + 2ab + b^2$, TUYỆT ĐỐI KHÔNG phải $a^2 + b^2$.',
    'Khi bình phương biểu thức có hệ số như $(2x + 3y)^2$, hay quên bình phương cả hệ số $2^2 = 4$ và $3^2 = 9$.',
  ],
  'g8-alg-diff-sq': [
    'Nhầm dấu số hạng cuối: $(a - b)^2 = a^2 - 2ab + b^2$ (dấu CỘNG trước $b^2$, không phải $-b^2$).',
    'Quên tính chất đối xứng $(a - b)^2 = (b - a)^2$ khi rút gọn phân thức hoặc đặt nhân tử chung.',
  ],
  'g8-alg-sq-diff': [
    'Nhầm $(a - b)^2$ với $a^2 - b^2$: $a^2 - b^2 = (a - b)(a + b)$ còn $(a - b)^2 = a^2 - 2ab + b^2$.',
    'Khi phân tích $4x^2 - 9$, quên đổi $4x^2 = (2x)^2$ mà viết nhầm $(4x - 3)(4x + 3)$.',
  ],
  'g8-alg-cube-id': [
    'Quên hệ số $3$ ở hai hạng tử giữa: $(a + b)^3 = a^3 + 3a^2b + 3ab^2 + b^3$, không phải $a^3 + b^3$.',
  ],
  'g8-alg-sum-diff-cubes': [
    'Nhầm dấu ở bình phương thiếu: $a^3 + b^3 = (a + b)(a^2 - ab + b^2)$ (có $-ab$, KHÔNG có hệ số $2$!).',
    'Nhầm dấu hai công thức $a^3 + b^3$ và $a^3 - b^3 = (a - b)(a^2 + ab + b^2)$.',
  ],
  'g8-geo-thales': [
    'Lập sai cặp đoạn tương ứng trên hai cạnh (trên/dưới hoặc trên/toàn cạnh) khi áp dụng định lý Thales.',
    'Dùng định lý Thales đảo nhưng quên kiểm tra hai điểm cắt nằm cùng thứ tự tương ứng trên hai cạnh của tam giác.',
  ],
  'g8-geo-quadrilaterals-complete': [
    'Nhầm tính chất đường chéo giữa hình chữ nhật (2 đường chéo bằng nhau, cắt tại trung điểm) và hình thoi (2 đường chéo vuông góc, là phân giác).',
    'Quên điều kiện hình thang cân cần 2 góc kề một đáy bằng nhau (hoặc 2 đường chéo bằng nhau), không chỉ là 2 cạnh bên bằng nhau (hình bình hành cũng có 2 cạnh đối bằng nhau!).',
  ],
  'g9-alg-cramer': [
    'Khi $D = 0$, vội kết luận hệ vô nghiệm mà quên kiểm tra $D_x, D_y$: nếu $D = D_x = D_y = 0$ thì hệ có thể có VÔ SỐ nghiệm.',
    'Nhầm thứ tự trừ đường chéo chính và phụ trong định thức cấp 2: $D = a_1 b_2 - a_2 b_1$.',
  ],
  'g9-geo-trig-right': [
    'Nhầm lẫn đối/kề khi đổi góc nhọn trong cùng tam giác vuông ($\\sin B = \\cos C$, không phải $\\sin C$).',
    'Áp dụng hệ thức lượng $h^2 = b\'\\cdot c\'$ cho đường trung tuyến hoặc phân giác thay vì ĐƯỜNG CAO kẻ từ đỉnh góc vuông.',
  ],
  'g9-geo-inscribed': [
    'Nhầm góc ở tâm (bằng số đo cung) với góc nội tiếp (bằng NỬA số đo cung).',
    'Quên trường hợp hai điểm nằm khác phía đối với dây cung $AB$: hai góc nội tiếp khi đó BÙ nhau ($180^{\\circ}$), không bằng nhau.',
  ],
  'g9-geo-power-point': [
    'Lập sai tích đoạn cát tuyến: phải là $PA \\cdot PB$ (từ điểm $P$ tới giao điểm gần nhân tới giao điểm xa), KHÔNG phải $PA \\cdot AB$.',
  ],
  'g9-geo-cone-cyl': [
    'Nhầm chiều cao $h$ với đường sinh $l$ của hình nón: diện tích xung quanh $S_{\\text{xq}} = \\pi r l$ dùng đường sinh $l = \\sqrt{r^2 + h^2}$, còn thể tích $V = \\frac{1}{3}\\pi r^2 h$ dùng chiều cao $h$.',
    'Tính diện tích toàn phần hình trụ quên nhân đôi hai mặt đáy ($S_{\\text{tp}} = 2\\pi r h + 2\\pi r^2$).',
  ],
  'g10-alg-quad-sign': [
    'Quên xét trường hợp hệ số $a(m) = 0$ khi tìm tham số để tam thức bậc hai $ax^2 + bx + c > 0$ với mọi $x \\in \\mathbb{R}$.',
    'Nhầm dấu biệt thức: muốn $ax^2 + bx + c > 0 \\;\\forall x$ cần $a > 0$ và $\\Delta < 0$ (KHÔNG phải $\\Delta > 0$!).',
  ],
  'g10-alg-comb': [
    'Nhầm giữa Chỉnh hợp $A_n^k$ (có xếp thứ tự) và Tổ hợp $C_n^k$ (chọn tập con không kể thứ tự).',
    'Áp dụng quy tắc cộng thay vì quy tắc nhân (hoặc ngược lại) khi bài toán gồm nhiều công đoạn liên tiếp.',
  ],
  'g10-alg-binomial': [
    'Nhầm số hạng thứ $k$ với số hạng chứa $C_n^k$: vì chỉ số chạy từ $k = 0$, số hạng thứ $k$ trong khai triển là $T_k = C_n^{k-1} a^{n-k+1} b^{k-1}$.',
    'Quên dấu âm $(-1)^k$ khi khai triển $(a - b)^n$.',
  ],
  'g10-geo-oxy-conics-complete': [
    'Nhầm vectơ pháp tuyến $\\vec{n} = (a; b)$ với vectơ chỉ phương $\\vec{u} = (-b; a)$ của đường thẳng $ax + by + c = 0$.',
    'Nhầm hệ thức tiêu cự giữa Elip ($c^2 = a^2 - b^2$) và Hypebol ($c^2 = a^2 + b^2$).',
    'Trong phương trình đường tròn $x^2 + y^2 - 2ax - 2by + c = 0$, quên kiểm tra điều kiện $a^2 + b^2 - c > 0$.',
  ],
  'g10-geo-dot-product': [
    'Quên đưa hai vectơ về CÙNG GỐC trước khi xác định góc $(\\vec{u}, \\vec{v})$ (ví dụ trong tam giác $\\triangle ABC$, góc giữa $\\vec{AB}$ và $\\vec{BC}$ là $180^{\\circ} - B$, không phải $B$!).',
  ],
  'g11-alg-progression': [
    'Nhầm số hạng tổng quát cấp số cộng $u_n = u_1 + (n-1)d$ (lùi 1 chỉ số $n-1$, không phải $n\\cdot d$).',
    'Trong cấp số nhân, dùng $S_n = u_1\\frac{1-q^n}{1-q}$ mà quên xét riêng trường hợp công bội $q = 1$ (khi đó $S_n = n\\cdot u_1$).',
  ],
  'g11-calc-limits-table': [
    'Đưa $x$ vào trong căn bậc hai khi $x \\to -\\infty$ mà quên dấu trừ: khi $x < 0$ phải viết $x = -\\sqrt{x^2}$!',
    'Áp dụng giới hạn $\\frac{\\sin u}{u} \\to 1$ khi $u$ không tiến về $0$, hoặc thay vô cùng bé tương đương trong PHÉP CỘNG/TRỪ có triệt tiêu bậc dẫn đầu.',
  ],
  'g11-calc-derivative-rules': [
    'Quên nhân đạo hàm $u\'(x)$ của hàm hợp khi đạo hàm $(u^n)\' = n u^{n-1} u\'$, $(\\sin u)\' = u\'\\cos u$, $(e^u)\' = u\' e^u$.',
    'Nhầm dấu đạo hàm thương $\\left(\\frac{u}{v}\\right)\' = \\frac{u\'v - uv\'}{v^2}$ (tử số là dấu TRỪ, viết $u\'v$ trước).',
  ],
  'g11-geo-solids-complete': [
    'Nhầm thể tích khối chóp $V = \\frac{1}{3} B h$ với khối lăng trụ $V = B h$.',
    'Trong tứ diện đều cạnh $a$, hay nhầm chiều cao $h = \\frac{a\\sqrt{6}}{3}$ với chiều cao tam giác đều đáy $\\frac{a\\sqrt{3}}{2}$.',
  ],
  'g12-calc-extrema-asymptote': [
    'Kết luận $x_0$ là điểm cực trị chỉ vì $f\'(x_0) = 0$ mà quên kiểm tra $f\'(x)$ có ĐỔI DẤU qua $x_0$ hay không (ví dụ $y = x^3$ có $y\'(0)=0$ nhưng không có cực trị!).',
    'Tìm tiệm cận đứng chỉ giải mẫu bằng $0$ mà quên kiểm tra nghiệm đó có bị triệt tiêu với tử số hay không.',
  ],
  'g12-geo-oxyz-complete': [
    'Quên dấu giá trị tuyệt đối trên tử khi tính khoảng cách điểm tới mặt phẳng $d(M,(P)) = \\frac{|Ax_0+By_0+Cz_0+D|}{\\sqrt{A^2+B^2+C^2}}$ hoặc góc giữa hai đường thẳng ($\\cos\\alpha = \\frac{|\\vec{u}_1\\cdot\\vec{u}_2|}{|\\vec{u}_1||\\vec{u}_2|}$).',
    'Nhầm $\\sin$ và $\\cos$ ở góc giữa ĐƯỜNG THẲNG và MẶT PHẲNG: $\\sin\\varphi = \\frac{|\\vec{u}\\cdot\\vec{n}|}{|\\vec{u}||\\vec{n}|}$ (dùng $\\sin$, KHÔNG phải $\\cos$!).',
  ],
  'g12-alg-bayes': [
    'Đảo ngược nhầm xác suất có điều kiện $P(A|B)$ thành $P(B|A)$ (bẫy kinh điển trong bài toán xét nghiệm y khoa dương tính giả).',
    'Quên kiểm tra các biến cố giả thuyết $H_1, \\dots, H_n$ có lập thành hệ ĐẦY ĐỦ và xung khắc từng đôi hay chưa trước khi áp dụng công thức xác suất toàn phần.',
  ],
  'g11-alg-wilson-lte': [
    'Áp dụng Bổ đề nâng số mũ LTE cho số nguyên tố chẵn $p = 2$ với $n$ chẵn mà quên phải tách trường hợp $v_2(x^n - y^n) = v_2(x-y) + v_2(x+y) + v_2(n) - 1$.',
    'Quên điều kiện $p \\mid (x - y)$ và $p \\nmid x, p \\nmid y$ trước khi dùng LTE.',
  ],
  'g10-alg-crt': [
    'Áp dụng định lý số dư Trung Hoa (CRT) trực tiếp khi các modulo $m_i, m_j$ KHÔNG nguyên tố cùng nhau đôi một (khi đó phải kiểm tra điều kiện tương thích $a_i \\equiv a_j \\pmod{\\gcd(m_i, m_j)}$).',
  ],
  'g10-geo-ceva-menelaus': [
    'Nhầm vị trí đỉnh với điểm chia cạnh khi viết 3 tỉ số liên hoàn trong Menelaus (phải đi theo đúng vòng khép kín: Đỉnh → Điểm chia → Đỉnh kế tiếp).',
    'Quên xét dấu độ dài đại số để phân biệt 3 đường đồng quy (Ceva $= +1$) với 3 điểm thẳng hàng (Menelaus $= -1$).',
  ],
};

export function resolveLessonPitfalls(lesson: MathLessonItem): string[] {
  if (lesson.pitfalls && lesson.pitfalls.length > 0) {
    return lesson.pitfalls;
  }
  if (LESSON_PITFALL_MAP[lesson.id]) {
    return LESSON_PITFALL_MAP[lesson.id];
  }

  const id = lesson.id;
  const titleLow = lesson.title.toLowerCase();

  // Domain-accurate fallbacks so every lesson gets specific, actionable warnings
  if (id.includes('trig') || titleLow.includes('lượng giác')) {
    return [
      'Nhầm đơn vị góc giữa độ ($^{\\circ}$) và radian ($\\text{rad}$) khi bấm máy hoặc thế vào công thức.',
      'Quên kiểm tra dấu của $\\sin, \\cos, \\tan, \\cot$ theo góc phần tư trên đường tròn lượng giác và điều kiện mẫu khác $0$.',
    ];
  }
  if (id.includes('calc') || id.includes('deriv') || id.includes('integral') || id.includes('limit') || titleLow.includes('tích phân') || titleLow.includes('đạo hàm')) {
    return [
      'Quên nhân đạo hàm hàm hợp $u\'(x)$ theo quy tắc dây chuyền khi tính đạo hàm của $f(u(x))$.',
      'Khi đánh giá giới hạn hoặc cực trị, luôn kiểm tra điều kiện xác định và dấu đổi chiều của đạo hàm qua điểm tới hạn.',
    ];
  }
  if (id.includes('amgm') || id.includes('ineq') || id.includes('schur') || id.includes('jensen') || id.includes('holder') || titleLow.includes('bất đẳng thức')) {
    return [
      'Luôn kiểm tra chặt điều kiện biến dương / không âm và điều kiện xảy ra dấu bằng trước khi kết luận cực trị.',
      'Tránh cộng nhiều bất đẳng thức trung gian mà dấu bằng của chúng không thể xảy ra đồng thời.',
    ];
  }
  if (id.includes('nt-') || id.includes('gcd') || id.includes('mod') || id.includes('fermat') || id.includes('euler') || id.includes('wilson') || id.includes('crt')) {
    return [
      'Trong đồng dư thức $ac \\equiv bc \\pmod m$, KHÔNG được chia hai vế cho $c$ nếu chưa kiểm tra $\\gcd(c, m) = 1$ (đúng phải chia modulo cho $\\frac{m}{\\gcd(c,m)}$).',
      'Luôn kiểm tra điều kiện số nguyên tố $p$ hoặc nguyên tố cùng nhau $\\gcd(a, m) = 1$ trước khi dùng Fermat nhỏ, Euler hay CRT.',
    ];
  }
  if (id.includes('prob') || id.includes('comb') || id.includes('bayes') || id.includes('bernoulli') || id.includes('venn') || id.includes('catalan')) {
    return [
      'Nhầm giữa Chỉnh hợp $A_n^k$ (có kể thứ tự) và Tổ hợp $C_n^k$ (không kể thứ tự), hoặc đếm trùng trường hợp khi chia ca chưa rời nhau.',
      'Với xác suất có điều kiện $P(A|B) = \\frac{P(A\\cap B)}{P(B)}$, tránh đảo nhầm $P(A|B)$ với $P(B|A)$ (cần dùng công thức Bayes).',
    ];
  }
  if (lesson.sandboxKind === 'solid_3d' || id.includes('oxyz') || id.includes('sphere') || id.includes('cone') || id.includes('box')) {
    return [
      'Nhầm hệ số $\\frac{1}{3}$ của khối chóp / khối nón với khối lăng trụ / khối trụ cùng đáy và chiều cao.',
      'Kiểm tra kỹ độ dài đường cao vuông góc $h$ (không nhầm với đường sinh $l$ hoặc cạnh bên nghiêng).',
    ];
  }
  if (lesson.sandboxKind === 'circle_3d' || id.includes('circle') || id.includes('ellipse') || id.includes('conic') || id.includes('inscribed') || id.includes('ptolemy')) {
    return [
      'Phân biệt chính xác góc ở tâm ($\\alpha$) với góc nội tiếp ($\\frac{\\alpha}{2}$) cùng chắn một cung, và kiểm tra hai điểm có nằm cùng phía hay khác phía đối với dây cung.',
      'Với đường tròn và conic tọa độ, chú ý dấu trừ trong $(x - x_0)^2 + (y - y_0)^2 = R^2$ và điều kiện $a > b > 0$ của Elip.',
    ];
  }
  if (lesson.branch === 'geometry') {
    return [
      'Kiểm tra sự đồng nhất đơn vị đo (cm, m) và điều kiện tồn tại hình (như bất đẳng thức tam giác $a + b > c$) trước khi thế số.',
      'Phân biệt đúng chiều cao vuông góc ứng với cạnh đáy tương ứng khi tính diện tích hoặc áp dụng tỉ lệ đồng dạng.',
    ];
  }
  if (lesson.grade <= 5) {
    return [
      'Đọc kỹ đơn vị đo trong đề bài và đổi về cùng một đơn vị trước khi thực hiện phép tính.',
      'Luôn thử lại kết quả bằng phép tính ngược (hoặc kéo thanh trượt mô phỏng bên phải) để tránh nhầm lẫn dấu cộng/trừ, nhân/chia.',
    ];
  }
  return [
    'Kiểm tra đầy đủ tập xác định và điều kiện tham số của bài toán trước khi thực hiện các phép biến đổi tương đương.',
    'Kiểm tra lại dấu hệ số và thử một giá trị đặc biệt đơn giản để đối chiếu nhanh tính đúng đắn của công thức.',
  ];
}
