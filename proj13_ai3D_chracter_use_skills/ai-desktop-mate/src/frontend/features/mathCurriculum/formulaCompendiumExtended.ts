/**
 * Massive Extended Formula Compendium (Grades 1 - 12 & Olympiad).
 * Guarantees every single lesson in Master Math 2D/3D has an exhaustive,
 * rich set of basic, advanced, and competition-level formulas & variants.
 * Strictly zero emojis.
 */

import type { MathFormulaEntry } from './types';

export const EXTRA_LESSON_FORMULA_COMPENDIUM: Record<string, MathFormulaEntry[]> = {
  // ==================== TIỂU HỌC (LỚP 1 - 5) ====================
  'g1-geo-shapes': [
    { name: 'Hình tam giác phẳng (3 đỉnh, 3 cạnh)', tex: '\\text{Số đỉnh} = 3, \\quad \\text{Số cạnh} = 3, \\quad P = a + b + c' },
    { name: 'Hình vuông phẳng (4 đỉnh, 4 cạnh bằng nhau)', tex: '\\text{Số đỉnh} = 4, \\quad \\text{Số cạnh} = 4, \\quad P = 4a' },
    { name: 'Hình chữ nhật phẳng (4 góc vuông)', tex: '\\text{Số đỉnh} = 4, \\quad \\text{Số cạnh} = 4, \\quad P = 2(a + b)' },
    { name: 'Đa giác n cạnh (Số đường chéo — Nâng cao)', tex: '\\text{Số đỉnh} = n, \\quad \\text{Số đường chéo} = \\frac{n(n - 3)}{2}', level: 'advanced' },
    { name: 'Tổng các góc trong đa giác n cạnh', tex: '\\sum \\text{góc trong} = (n - 2) \\cdot 180^\\circ', level: 'advanced' },
  ],
  'g1-alg-pattern': [
    { name: 'Quy luật cộng đều (Bước nhảy d)', tex: 'a_{n+1} = a_n + d \\implies a_n = a_1 + (n - 1)d' },
    { name: 'Dãy số chẵn liên tiếp', tex: '2, 4, 6, 8, \\dots \\implies a_n = 2n' },
    { name: 'Dãy số lẻ liên tiếp', tex: '1, 3, 5, 7, \\dots \\implies a_n = 2n - 1' },
    { name: 'Dãy số tam giác (Kangaroo Lớp 1-3)', tex: 'T_n = 1 + 2 + \\cdots + n = \\frac{n(n + 1)}{2}', level: 'advanced' },
    { name: 'Dãy số chính phương', tex: '1, 4, 9, 16, 25, \\dots \\implies a_n = n^2, \\quad a_{n+1} - a_n = 2n + 1', level: 'advanced' },
  ],
  'g2-alg-planting': [
    { name: 'Trồng cây cả hai đầu đường', tex: '\\text{Số cây} = \\frac{L}{d} + 1 = \\text{Số khoảng} + 1' },
    { name: 'Trồng cây một đầu đường (hoặc vòng tròn khép kín)', tex: '\\text{Số cây} = \\frac{L}{d} = \\text{Số khoảng}' },
    { name: 'Không trồng cây ở cả hai đầu đường', tex: '\\text{Số cây} = \\frac{L}{d} - 1 = \\text{Số khoảng} - 1' },
    { name: 'Bài toán cắt dây / cưa gỗ (Kangaroo)', tex: '\\text{Số đoạn} = \\text{Số nhát cắt} + 1, \\quad \\text{Thời gian} = \\text{Số nhát} \\times t_1', level: 'advanced' },
    { name: 'Đếm số tầng cầu thang', tex: '\\text{Số bậc} = (\\text{Tầng đích} - \\text{Tầng đầu}) \\times \\text{Số bậc/tầng}', level: 'advanced' },
  ],
  'g2-geo-polyline': [
    { name: 'Độ dài đường gấp khúc 3 đoạn', tex: 'L_{ABCD} = AB + BC + CD' },
    { name: 'Đường gấp khúc khép kín (Chu vi đa giác)', tex: 'L_{\\text{khép kín}} = AB + BC + CD + DA = P' },
    { name: 'So sánh đường gấp khúc với đoạn thẳng nối hai đầu', tex: 'AB + BC + CD \\ge AD \\quad (\\text{Đường thẳng là ngắn nhất})', level: 'advanced' },
    { name: 'Đường gấp khúc n đoạn bằng nhau', tex: 'L = n \\cdot a' },
  ],
  'g3-alg-find-x': [
    { name: 'Tìm số hạng chưa biết (Phép cộng)', tex: 'x + a = b \\implies x = b - a' },
    { name: 'Tìm số bị trừ & số trừ (Phép trừ)', tex: 'x - a = b \\implies x = b + a; \\quad a - x = b \\implies x = a - b' },
    { name: 'Tìm thừa số chưa biết (Phép nhân)', tex: 'a \\cdot x = b \\implies x = \\frac{b}{a} \\; (a \\ne 0)' },
    { name: 'Tìm số bị chia & số chia (Phép chia)', tex: 'x : a = b \\implies x = b \\cdot a; \\quad a : x = b \\implies x = \\frac{a}{b}' },
    { name: 'Tìm x trong phép chia có dư', tex: 'x : a = q \\; (\\text{dư } r) \\implies x = a \\cdot q + r \\; (0 \\le r < a)', level: 'advanced' },
  ],
  'g4-alg-dirichlet': [
    { name: 'Nguyên lý Dirichlet cơ bản (n+1 thỏ, n chuồng)', tex: 'n + 1 \\text{ thỏ vào } n \\text{ chuồng} \\implies \\exists \\text{ chuồng chứa } \\ge 2 \\text{ thỏ}' },
    { name: 'Nguyên lý Dirichlet tổng quát (Trần trên)', tex: 'N \\text{ thỏ vào } k \\text{ chuồng} \\implies \\exists \\text{ chuồng chứa } \\ge \\left\\lceil \\frac{N}{k} \\right\\rceil \\text{ thỏ}', level: 'advanced' },
    { name: 'Bài toán bốc tất / bốc bi cùng màu (Kangaroo)', tex: 'k \\text{ màu} \\implies \\text{Bốc ít nhất } k + 1 \\text{ chiếc để chắc chắn có 1 đôi cùng màu}', level: 'advanced' },
    { name: 'Nguyên lý Dirichlet trên số dư modulo n', tex: '\\text{Trong } n + 1 \\text{ số nguyên bất kỳ, luôn có 2 số có hiệu chia hết cho } n', level: 'olympiad' },
    { name: 'Dirichlet hình học (Tam giác cạnh 1)', tex: '5 \\text{ điểm trong tam giác đều cạnh } 1 \\implies \\exists 2 \\text{ điểm cách nhau } \\le \\frac{1}{2}', level: 'olympiad' },
  ],
  'g4-alg-sum-ratio': [
    { name: 'Tổng số phần bằng nhau', tex: '\\text{Tổng số phần} = p + q, \\quad \\text{Giá trị 1 phần} = \\frac{S}{p + q}' },
    { name: 'Tìm hai số từ Tổng S và Tỉ số p/q', tex: 'A = \\frac{S}{p + q} \\cdot p, \\quad B = \\frac{S}{p + q} \\cdot q' },
    { name: 'Mở rộng cho 3 số theo tỉ lệ p : q : r', tex: 'A = \\frac{S}{p+q+r}p, \\quad B = \\frac{S}{p+q+r}q, \\quad C = \\frac{S}{p+q+r}r', level: 'advanced' },
    { name: 'Bài toán thêm/bớt không đổi tổng', tex: 'A + B = (A + k) + (B - k) = \\text{const}', level: 'advanced' },
  ],
  'g4-alg-diff-ratio': [
    { name: 'Hiệu số phần bằng nhau', tex: '\\text{Hiệu số phần} = |p - q|, \\quad \\text{Giá trị 1 phần} = \\frac{D}{|p - q|}' },
    { name: 'Tìm hai số từ Hiệu D và Tỉ số p/q', tex: 'A = \\frac{D}{|p - q|} \\cdot p, \\quad B = \\frac{D}{|p - q|} \\cdot q' },
    { name: 'Bài toán tính tuổi (Hiệu số tuổi không đổi theo thời gian)', tex: '(A + t) - (B + t) = A - B = \\text{const}', level: 'advanced' },
    { name: 'Cộng/trừ cùng một số vào cả hai số giữ nguyên hiệu', tex: '(A \\pm k) - (B \\pm k) = A - B', level: 'advanced' },
  ],
  'g5-alg-meet': [
    { name: 'Thời gian hai xe đi ngược chiều gặp nhau', tex: 't_{\\text{gặp}} = \\frac{S_{AB}}{v_1 + v_2}' },
    { name: 'Tổng vận tốc khi biết quãng đường & thời gian gặp', tex: 'v_1 + v_2 = \\frac{S_{AB}}{t_{\\text{gặp}}}' },
    { name: 'Vị trí điểm gặp nhau tính từ A và B', tex: 'S_A = v_1 \\cdot t_{\\text{gặp}} = S_{AB} \\cdot \\frac{v_1}{v_1 + v_2}, \\quad S_B = S_{AB} - S_A' },
    { name: 'Hai xe xuất phát không cùng lúc (Xe 1 đi trước t₀)', tex: 't_{\\text{gặp sau}} = \\frac{S_{AB} - v_1 t_0}{v_1 + v_2}', level: 'advanced' },
    { name: 'Gặp nhau lần thứ k trên đường tròn chu vi C', tex: 't_k = \\frac{k \\cdot C}{v_1 + v_2}', level: 'olympiad' },
  ],
  'g5-alg-chase': [
    { name: 'Thời gian hai xe đi cùng chiều đuổi kịp', tex: 't_{\\text{đuổi kịp}} = \\frac{S_{\\text{cách}}}{v_1 - v_2} \\quad (v_1 > v_2)' },
    { name: 'Hiệu vận tốc khi biết thời gian đuổi kịp', tex: 'v_1 - v_2 = \\frac{S_{\\text{cách}}}{t_{\\text{đuổi kịp}}}' },
    { name: 'Quãng đường xe sau đi đến điểm bắt kịp', tex: 'S_1 = v_1 \\cdot t_{\\text{đuổi kịp}}, \\quad S_2 = v_2 \\cdot t_{\\text{đuổi kịp}} = S_1 - S_{\\text{cách}}' },
    { name: 'Hai xe xuất phát cùng vị trí (Xe trước đi sớm hơn t₀)', tex: 'S_{\\text{cách}} = v_2 \\cdot t_0 \\implies t_{\\text{đuổi kịp}} = \\frac{v_2 \\cdot t_0}{v_1 - v_2}', level: 'advanced' },
    { name: 'Bài toán kim đồng hồ (Kim phút đuổi kim giờ)', tex: 'v_{\\text{phút}} = 12 \\text{ vòng/12h}, \\; v_{\\text{giờ}} = 1 \\text{ vòng/12h} \\implies t_{\\text{trùng}} = \\frac{12}{11} \\text{ giờ}', level: 'olympiad' },
  ],

  // ==================== THCS (LỚP 6 - 9) ====================
  'g6-geo-hexagon': [
    { name: 'Chu vi lục giác đều cạnh a', tex: 'P = 6a' },
    { name: 'Diện tích lục giác đều (6 tam giác đều)', tex: 'S = 6 \\cdot \\frac{a^2\\sqrt{3}}{4} = \\frac{3\\sqrt{3}}{2} a^2' },
    { name: 'Đường chéo lớn & đường chéo nhỏ', tex: 'd_{\\text{lớn}} = 2a, \\quad d_{\\text{nhỏ}} = a\\sqrt{3}', level: 'advanced' },
    { name: 'Bán kính ngoại tiếp & nội tiếp lục giác đều', tex: 'R = a, \\quad r = \\frac{a\\sqrt{3}}{2}', level: 'advanced' },
    { name: 'Mỗi góc trong lục giác đều', tex: '\\alpha = \\frac{(6 - 2) \\cdot 180^\\circ}{6} = 120^\\circ' },
  ],
  'g6-geo-trapezoid': [
    { name: 'Đường trung bình hình thang', tex: 'm = \\frac{a + b}{2}, \\quad m \\parallel a \\parallel b' },
    { name: 'Diện tích hình thang qua đường trung bình', tex: 'S = \\frac{(a + b)h}{2} = m \\cdot h' },
    { name: 'Chu vi hình thang cân (2 cạnh bên bằng c)', tex: 'P = a + b + 2c' },
    { name: 'Đoạn nối trung điểm hai đường chéo hình thang', tex: 'PQ = \\frac{|a - b|}{2}', level: 'advanced' },
    { name: 'Hình thang cân nội tiếp đường tròn', tex: '\\widehat{A} + \\widehat{C} = \\widehat{B} + \\widehat{D} = 180^\\circ, \\quad AC = BD', level: 'advanced' },
  ],
  'g7-geo-euler-line': [
    { name: 'Tỉ lệ đoạn thẳng trên đường thẳng Euler', tex: '\\vec{OH} = 3\\vec{OG}, \\quad GH = 2\\cdot GO' },
    { name: 'Hệ thức trực tâm từ tâm ngoại tiếp O', tex: '\\vec{OH} = \\vec{OA} + \\vec{OB} + \\vec{OC}', level: 'advanced' },
    { name: 'Khoảng cách AH bằng 2 lần OM', tex: 'AH = 2 \\cdot OM_a = 2R|\\cos A|', level: 'advanced' },
    { name: 'Tâm đường tròn 9 điểm N trên đường Euler', tex: 'ON = NH = \\frac{1}{2}OH, \\quad GN = \\frac{1}{2}GO', level: 'olympiad' },
    { name: 'Độ dài đoạn Euler OH theo 3 cạnh', tex: 'OH^2 = 9R^2 - (a^2 + b^2 + c^2)', level: 'olympiad' },
  ],
  'g8-alg-cube-diff-id': [
    { name: 'Lập phương một hiệu (Khai triển chuẩn)', tex: '(a - b)^3 = a^3 - 3a^2b + 3ab^2 - b^3' },
    { name: 'Dạng rút gọn đặt nhân tử chung', tex: '(a - b)^3 = a^3 - b^3 - 3ab(a - b)' },
    { name: 'Rút ra hiệu hai lập phương theo hiệu & tích', tex: 'a^3 - b^3 = (a - b)^3 + 3ab(a - b)', level: 'advanced' },
    { name: 'Đổi dấu trong lập phương', tex: '(b - a)^3 = -(a - b)^3' },
    { name: 'Khai triển bậc 4 mở rộng', tex: '(a - b)^4 = a^4 - 4a^3b + 6a^2b^2 - 4ab^3 + b^4', level: 'advanced' },
  ],
  'g8-geo-pyramid': [
    { name: 'Thể tích hình chóp bất kỳ', tex: 'V = \\frac{1}{3} S_{\\text{đáy}} \\cdot h' },
    { name: 'Diện tích xung quanh chóp đều', tex: 'S_{\\text{xq}} = p_{\\text{đáy}} \\cdot d \\quad (d: \\text{trung đoạn})' },
    { name: 'Diện tích toàn phần hình chóp', tex: 'S_{\\text{tp}} = S_{\\text{xq}} + S_{\\text{đáy}}' },
    { name: 'Hệ thức trung đoạn & đường cao chóp tứ giác đều', tex: 'd^2 = h^2 + \\left(\\frac{a}{2}\\right)^2, \\quad b^2 = h^2 + \\frac{a^2}{2}', level: 'advanced' },
    { name: 'Thể tích tứ diện đều cạnh a', tex: 'V = \\frac{a^3\\sqrt{2}}{12}, \\quad h = \\frac{a\\sqrt{6}}{3}', level: 'advanced' },
  ],
  'g9-alg-engel-titu': [
    { name: 'BĐT Cộng mẫu số (2 phân thức)', tex: '\\frac{a^2}{x} + \\frac{b^2}{y} \\ge \\frac{(a + b)^2}{x + y} \\quad (x, y > 0)' },
    { name: 'BĐT Cộng mẫu số (n phân thức — Engel / Titu)', tex: '\\sum_{i=1}^n \\frac{a_i^2}{x_i} \\ge \\frac{\\left(\\sum_{i=1}^n a_i\\right)^2}{\\sum_{i=1}^n x_i}' },
    { name: 'Hệ quả cộng nghịch đảo (a_i = 1)', tex: '\\frac{1}{x_1} + \\frac{1}{x_2} + \\cdots + \\frac{1}{x_n} \\ge \\frac{n^2}{x_1 + x_2 + \\cdots + x_n}', level: 'advanced' },
    { name: 'Mở rộng bậc cao (BĐT Radon)', tex: '\\sum_{i=1}^n \\frac{a_i^{p+1}}{x_i^p} \\ge \\frac{(\\sum a_i)^{p+1}}{(\\sum x_i)^p} \\quad (p > 0)', level: 'olympiad' },
    { name: 'Dấu bằng của Engel / Titu', tex: '\\frac{a_1}{x_1} = \\frac{a_2}{x_2} = \\cdots = \\frac{a_n}{x_n}' },
  ],
  'g9-geo-cone-cyl': [
    { name: 'Hình trụ: Sxq, Stp và Thể tích', tex: 'S_{\\text{xq}} = 2\\pi r h, \\quad S_{\\text{tp}} = 2\\pi r(h + r), \\quad V_{\\text{trụ}} = \\pi r^2 h' },
    { name: 'Hình nón: Đường sinh, Sxq, Stp và Thể tích', tex: 'l = \\sqrt{r^2 + h^2}, \\quad S_{\\text{xq}} = \\pi r l, \\quad V_{\\text{nón}} = \\frac{1}{3}\\pi r^2 h' },
    { name: 'Tỉ số thể tích Nón / Trụ cùng đáy cùng cao', tex: 'V_{\\text{nón}} = \\frac{1}{3} V_{\\text{trụ}}' },
    { name: 'Hình cầu: Diện tích mặt cầu & Thể tích', tex: 'S_{\\text{cầu}} = 4\\pi R^2, \\quad V_{\\text{cầu}} = \\frac{4}{3}\\pi R^3' },
    { name: 'Định lý Archimedes Nón : Cầu : Trụ (1 : 2 : 3)', tex: 'V_{\\text{nón}} : V_{\\text{cầu}} : V_{\\text{trụ}} = 1 : 2 : 3 \\quad (h = 2R)', level: 'olympiad' },
    { name: 'Góc ở tâm hình quạt khi trải mặt xung quanh nón', tex: '\\theta = \\frac{r}{l} \\cdot 360^\\circ', level: 'advanced' },
  ],
  'g9-geo-inscribed': [
    { name: 'Góc nội tiếp bằng nửa góc ở tâm', tex: '\\widehat{AMB} = \\frac{1}{2}\\widehat{AOB} = \\frac{1}{2}\\text{sđ}\\widehat{AB}' },
    { name: 'Góc nội tiếp chắn nửa đường tròn', tex: 'AB \\text{ là đường kính} \\implies \\widehat{AMB} = 90^\\circ' },
    { name: 'Các góc nội tiếp cùng chắn một cung', tex: '\\widehat{AM_1B} = \\widehat{AM_2B}' },
    { name: 'Tứ giác nội tiếp (Tổng hai góc đối)', tex: '\\widehat{A} + \\widehat{C} = \\widehat{B} + \\widehat{D} = 180^\\circ' },
    { name: 'Góc ngoài tứ giác nội tiếp bằng góc đối trong', tex: '\\widehat{CDx} = \\widehat{ABC}', level: 'advanced' },
  ],
  'g9-geo-tangent-chord-angle': [
    { name: 'Góc tạo bởi tia tiếp tuyến và dây cung', tex: '\\widehat{xAB} = \\frac{1}{2}\\text{sđ}\\widehat{AB} = \\widehat{AMB}' },
    { name: 'Góc có đỉnh ở bên trong đường tròn', tex: '\\widehat{AMB} = \\frac{\\text{sđ}\\widehat{AB} + \\text{sđ}\\widehat{CD}}{2}' },
    { name: 'Góc có đỉnh ở bên ngoài đường tròn', tex: '\\widehat{AMD} = \\frac{\\text{sđ}\\widehat{AD} - \\text{sđ}\\widehat{BC}}{2}' },
    { name: 'Góc giữa hai tiếp tuyến cắt nhau tại M', tex: '\\widehat{AMB} + \\text{sđ}\\widehat{AB}_{\\text{nhỏ}} = 180^\\circ, \\quad MA = MB', level: 'advanced' },
  ],
  'g9-geo-power-point': [
    { name: 'Phương tích điểm M ngoài đường tròn (2 cát tuyến)', tex: 'MA \\cdot MB = MC \\cdot MD = MT^2 = OM^2 - R^2' },
    { name: 'Phương tích điểm M trong đường tròn (2 dây cung)', tex: 'MA \\cdot MB = MC \\cdot MD = R^2 - OM^2' },
    { name: 'Dấu đại số của phương tích', tex: '\\mathcal{P}_{M/(O)} = \\overline{MA} \\cdot \\overline{MB} = OM^2 - R^2', level: 'advanced' },
    { name: 'Định lý đảo nhận biết 4 điểm đồng viên', tex: '\\overline{MA}\\cdot\\overline{MB} = \\overline{MC}\\cdot\\overline{MD} \\iff A, B, C, D \\text{ đồng viên}', level: 'olympiad' },
    { name: 'Độ dài đoạn tiếp tuyến từ M', tex: 'MT = \\sqrt{OM^2 - R^2}' },
  ],
  'g9-geo-ptolemy': [
    { name: 'Định lý Ptolemy cho tứ giác nội tiếp', tex: 'AC \\cdot BD = AB \\cdot CD + BC \\cdot AD' },
    { name: 'Bất đẳng thức Ptolemy (Tứ giác bất kỳ)', tex: 'AB \\cdot CD + BC \\cdot AD \\ge AC \\cdot BD', level: 'olympiad' },
    { name: 'Định lý Ptolemy thứ hai (Tỉ số 2 đường chéo)', tex: '\\frac{AC}{BD} = \\frac{AB \\cdot AD + BC \\cdot CD}{AB \\cdot BC + AD \\cdot CD}', level: 'olympiad' },
    { name: 'Hệ quả tam giác đều nội tiếp (MA = MB + MC)', tex: '\\triangle ABC \\text{ đều}, \\; M \\in \\widehat{BC} \\implies MA = MB + MC', level: 'advanced' },
    { name: 'Hệ quả chứng minh công thức cộng sin(a + b)', tex: 'BD = 2R \\implies \\sin(a+b) = \\sin a\\cos b + \\cos a\\sin b', level: 'olympiad' },
  ],

  // ==================== THPT (LỚP 10 - 12) ====================
  'g10-alg-classical-prob': [
    { name: 'Định nghĩa xác suất cổ điển (Laplace)', tex: 'P(A) = \\frac{n(A)}{n(\\Omega)}, \\quad 0 \\le P(A) \\le 1' },
    { name: 'Xác suất biến cố đối', tex: 'P(\\overline{A}) = 1 - P(A)' },
    { name: 'Quy tắc cộng xác suất tổng quát', tex: 'P(A \\cup B) = P(A) + P(B) - P(A \\cap B)' },
    { name: 'Quy tắc nhân cho hai biến cố độc lập', tex: 'P(A \\cap B) = P(A) \\cdot P(B)' },
    { name: 'Xác suất có điều kiện', tex: 'P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} \\quad (P(B) > 0)', level: 'advanced' },
  ],
  'g10-alg-stars-bars': [
    { name: 'Nghiệm nguyên không âm (x_i ≥ 0)', tex: 'x_1 + x_2 + \\cdots + x_k = n \\implies \\binom{n + k - 1}{k - 1}' },
    { name: 'Nghiệm nguyên dương (x_i ≥ 1)', tex: 'x_1 + x_2 + \\cdots + x_k = n \\implies \\binom{n - 1}{k - 1}' },
    { name: 'Nghiệm có chặn dưới (x_i ≥ a_i)', tex: '\\text{Đặt } y_i = x_i - a_i \\ge 0 \\implies \\binom{n - \\sum a_i + k - 1}{k - 1}', level: 'advanced' },
    { name: 'Bất phương trình x₁ + ... + x_k ≤ n', tex: '\\text{Thêm biến bù } x_{k+1} \\ge 0 \\implies \\binom{n + k}{k}', level: 'olympiad' },
  ],
  'g10-alg-euler-totient': [
    { name: 'Công thức tích hàm phi Euler', tex: '\\varphi(n) = n \\prod_{p \\mid n} \\left(1 - \\frac{1}{p}\\right)' },
    { name: 'Giá trị tại lũy thừa số nguyên tố', tex: '\\varphi(p^k) = p^k - p^{k-1} = p^{k-1}(p - 1)' },
    { name: 'Tính nhân tính của φ(n)', tex: '\\gcd(m, n) = 1 \\implies \\varphi(mn) = \\varphi(m)\\varphi(n)' },
    { name: 'Định lý Euler tổng quát Fermat', tex: '\\gcd(a, n) = 1 \\implies a^{\\varphi(n)} \\equiv 1 \\pmod n', level: 'olympiad' },
    { name: 'Đẳng thức tổng Gauss trên các ước', tex: '\\sum_{d \\mid n} \\varphi(d) = n', level: 'olympiad' },
  ],
  'g10-alg-crt': [
    { name: 'Định lý Trung Hoa cho 2 modulo nguyên tố cùng nhau', tex: '\\gcd(m, n) = 1 \\implies \\exists! \\; x \\pmod{mn}' },
    { name: 'Điều kiện tồn tại nghiệm khi gcd(m, n) = d > 1', tex: 'x \\equiv a \\pmod m, \\; x \\equiv b \\pmod n \\text{ có nghiệm} \\iff d \\mid (a - b)', level: 'olympiad' },
    { name: 'Công thức nghiệm tường minh Bézout', tex: 'x \\equiv a_1 M_1 y_1 + a_2 M_2 y_2 + \\cdots + a_k M_k y_k \\pmod M', level: 'olympiad' },
    { name: 'Đẳng cấu vành Z_{mn}', tex: '\\mathbb{Z}_{mn} \\cong \\mathbb{Z}_m \\times \\mathbb{Z}_n \\quad (\\gcd(m, n) = 1)', level: 'olympiad' },
  ],
  'g10-alg-schur': [
    { name: 'Bất đẳng thức Schur bậc 3 chuẩn', tex: 'a^3 + b^3 + c^3 + 3abc \\ge ab(a+b) + bc(b+c) + ca(c+a)' },
    { name: 'Bất đẳng thức Schur bậc r tổng quát', tex: 'a^r(a-b)(a-c) + b^r(b-c)(b-a) + c^r(c-a)(c-b) \\ge 0', level: 'olympiad' },
    { name: 'Dạng đổi biến p, q, r (bậc 3)', tex: 'p^3 - 4pq + 9r \\ge 0 \\iff r \\ge \\frac{4pq - p^3}{9}', level: 'olympiad' },
    { name: 'Hệ quả với a + b + c = 1', tex: 'abc \\ge \\frac{4(ab+bc+ca) - 1}{9}', level: 'olympiad' },
  ],
  'g10-geo-ceva-menelaus': [
    { name: 'Định lý Ceva (Độ dài đại số)', tex: '\\frac{\\overline{DB}}{\\overline{DC}} \\cdot \\frac{\\overline{EC}}{\\overline{EA}} \\cdot \\frac{\\overline{FA}}{\\overline{FB}} = -1' },
    { name: 'Định lý Ceva dạng lượng giác (Ceva Sin)', tex: '\\frac{\\sin\\widehat{BAD}}{\\sin\\widehat{CAD}} \\cdot \\frac{\\sin\\widehat{CBE}}{\\sin\\widehat{ABE}} \\cdot \\frac{\\sin\\widehat{ACF}}{\\sin\\widehat{BCF}} = 1', level: 'olympiad' },
    { name: 'Ứng dụng 1: 3 trung tuyến & 3 phân giác đồng quy', tex: '1 \\cdot 1 \\cdot 1 = 1, \\quad \\frac{c}{b} \\cdot \\frac{a}{c} \\cdot \\frac{b}{a} = 1' },
    { name: 'Ứng dụng 2: Điểm Gergonne & Điểm Nagel đồng quy', tex: '\\text{Tiếp điểm đường tròn nội tiếp } D, E, F \\implies AD, BE, CF \\text{ đồng quy}', level: 'olympiad' },
  ],
  'g10-geo-menelaus': [
    { name: 'Định lý Menelaus (Ba điểm thẳng hàng)', tex: '\\frac{\\overline{DB}}{\\overline{DC}} \\cdot \\frac{\\overline{EC}}{\\overline{EA}} \\cdot \\frac{\\overline{FA}}{\\overline{FB}} = 1' },
    { name: 'Kết hợp Ceva + Menelaus tạo hàng điểm điều hòa', tex: 'AD, BE, CF \\text{ đồng quy}, \\; K = EF \\cap BC \\implies (B, C; D, K) = -1', level: 'olympiad' },
    { name: 'Định lý Menelaus trong không gian 3D (Tứ diện)', tex: '\\frac{\\overline{MA}}{\\overline{MB}} \\cdot \\frac{\\overline{NB}}{\\overline{NC}} \\cdot \\frac{\\overline{PC}}{\\overline{PD}} \\cdot \\frac{\\overline{QD}}{\\overline{QA}} = 1', level: 'olympiad' },
    { name: 'Định lý Van Aubel (Tỉ số đoạn thẳng qua điểm đồng quy O)', tex: '\\frac{AO}{OD} = \\frac{AE}{EC} + \\frac{AF}{FB}', level: 'olympiad' },
  ],
  'g10-geo-ellipse': [
    { name: 'Phương trình chính tắc Elip', tex: '\\frac{x^2}{a^2} + \\frac{y^2}{b^2} = 1 \\quad (a > b > 0, \\; c^2 = a^2 - b^2)' },
    { name: 'Tâm sai & Bán kính qua tiêu', tex: 'e = \\frac{c}{a} < 1, \\quad MF_1 = a + ex, \\quad MF_2 = a - ex' },
    { name: 'Diện tích hình Elip', tex: 'S_{\\text{elip}} = \\pi a b', level: 'advanced' },
    { name: 'Phương trình tiếp tuyến Elip tại M(x₀, y₀)', tex: '\\frac{x_0 x}{a^2} + \\frac{y_0 y}{b^2} = 1', level: 'advanced' },
    { name: 'Tính chất quang học của Elip', tex: '\\text{Pháp tuyến tại } M \\text{ là phân giác } \\widehat{F_1MF_2}', level: 'olympiad' },
  ],
  'g11-alg-trig-circle': [
    { name: 'Hệ thức Pythagore trên đường tròn đơn vị', tex: '\\sin^2\\alpha + \\cos^2\\alpha = 1' },
    { name: 'Đổi độ sang Radian & Độ dài cung', tex: '1^\\circ = \\frac{\\pi}{180}\\text{ rad}, \\quad \\ell = R \\cdot \\alpha \\; (\\alpha \\text{ rad})' },
    { name: 'Tập giá trị & Tính tuần hoàn', tex: '-1 \\le \\sin\\alpha, \\cos\\alpha \\le 1, \\quad \\sin(\\alpha + k2\\pi) = \\sin\\alpha' },
    { name: 'Dấu lượng giác ở 4 góc phần tư', tex: '\\text{I: }(+,+), \\; \\text{II: }(-,+), \\; \\text{III: }(-,-), \\; \\text{IV: }(+,-)' },
  ],
  'g11-alg-trig-add': [
    { name: 'Công thức cộng sin & cos', tex: '\\sin(a \\pm b) = \\sin a\\cos b \\pm \\cos a\\sin b, \\quad \\cos(a \\pm b) = \\cos a\\cos b \\mp \\sin a\\sin b' },
    { name: 'Công thức cộng tan', tex: '\\tan(a \\pm b) = \\frac{\\tan a \\pm \\tan b}{1 \\mp \\tan a\\tan b}' },
    { name: 'Công thức nhân đôi', tex: '\\sin 2a = 2\\sin a\\cos a, \\quad \\cos 2a = \\cos^2 a - \\sin^2 a = 2\\cos^2 a - 1 = 1 - 2\\sin^2 a' },
    { name: 'Công thức hạ bậc cơ bản', tex: '\\sin^2 a = \\frac{1 - \\cos 2a}{2}, \\quad \\cos^2 a = \\frac{1 + \\cos 2a}{2}' },
  ],
  'g11-alg-squeeze-sinx': [
    { name: 'Giới hạn cơ bản lượng giác', tex: '\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1, \\quad \\lim_{x \\to 0} \\frac{\\tan x}{x} = 1' },
    { name: 'Giới hạn hệ quả của cos x', tex: '\\lim_{x \\to 0} \\frac{1 - \\cos x}{x^2} = \\frac{1}{2}' },
    { name: 'Bất đẳng thức kẹp trên (0, π/2)', tex: '\\sin x < x < \\tan x \\implies \\cos x < \\frac{\\sin x}{x} < 1', level: 'advanced' },
    { name: 'Bất đẳng thức Jordan', tex: '\\frac{2}{\\pi} x \\le \\sin x \\le x \\quad \\forall x \\in \\left[0, \\frac{\\pi}{2}\\right]', level: 'olympiad' },
  ],
  'g11-alg-derivative': [
    { name: 'Định nghĩa đạo hàm bằng giới hạn', tex: 'f\'(x_0) = \\lim_{\\Delta x \\to 0} \\frac{f(x_0 + \\Delta x) - f(x_0)}{\\Delta x}' },
    { name: 'Phương trình tiếp tuyến tại điểm M(x₀, y₀)', tex: 'y = f\'(x_0)(x - x_0) + f(x_0)' },
    { name: 'Ý nghĩa vật lý (Vận tốc & Gia tốc tức thời)', tex: 'v(t) = s\'(t), \\quad a(t) = v\'(t) = s\'\'(t)' },
    { name: 'Quy tắc đạo hàm tích & thương', tex: '(uv)\' = u\'v + uv\', \\quad \\left(\\frac{u}{v}\\right)\' = \\frac{u\'v - uv\'}{v^2}' },
  ],
  'g11-alg-differential': [
    { name: 'Định nghĩa vi phân cấp 1', tex: 'df(x) = f\'(x)\\,dx' },
    { name: 'Công thức tính gần đúng tuyến tính', tex: 'f(x_0 + \\Delta x) \\approx f(x_0) + f\'(x_0)\\Delta x' },
    { name: 'Tính bất biến dạng vi phân (Hàm hợp)', tex: 'y = f(u(x)) \\implies dy = f\'(u)\\,du', level: 'advanced' },
    { name: 'Vi phân cấp hai & sai số Taylor', tex: 'd^2 y = f\'\'(x)(dx)^2, \\quad \\Delta y = f\'(x_0)\\Delta x + \\frac{1}{2}f\'\'(x_0)(\\Delta x)^2 + o(\\Delta x^2)', level: 'olympiad' },
  ],
  'g11-alg-bernoulli-prob': [
    { name: 'Công thức xác suất nhị thức Bernoulli', tex: 'P(X = k) = \\binom{n}{k} p^k (1 - p)^{n - k}' },
    { name: 'Kỳ vọng & Phương sai phân phối nhị thức', tex: '\\mathbb{E}[X] = np, \\quad \\text{Var}(X) = np(1 - p)' },
    { name: 'Giá trị có xác suất lớn nhất (Mode)', tex: 'k_{\\text{mode}} = \\lfloor (n + 1)p \\rfloor', level: 'advanced' },
    { name: 'Xấp xỉ Poisson khi n lớn, p nhỏ (λ = np)', tex: 'P(X = k) \\approx \\frac{\\lambda^k e^{-\\lambda}}{k!}', level: 'olympiad' },
  ],
  'g11-geo-pyramid-angle': [
    { name: 'Góc giữa đường thẳng và mặt phẳng', tex: '\\sin\\varphi = \\frac{d(A, (P))}{AM}' },
    { name: 'Góc giữa hai mặt phẳng (Nhị diện)', tex: '\\cos\\varphi = \\frac{S_{\\text{hình chiếu}}}{S_{\\text{gốc}}}' },
    { name: 'Định lý ba đường vuông góc', tex: 'a \\perp b\' \\iff a \\perp b \\quad (b\' \\text{ là hình chiếu của } b \\text{ lên } (P))' },
    { name: 'Khoảng cách bằng đổi điểm (Tỉ số giao điểm)', tex: '\\frac{d(A, (P))}{d(B, (P))} = \\frac{IA}{IB} \\quad (I = AB \\cap (P))', level: 'advanced' },
  ],
  'g11-geo-simson-ratio': [
    { name: 'Tỉ số thể tích tứ diện (Công thức Simson 3D)', tex: '\\frac{V_{S.A\'B\'C\'}}{V_{S.ABC}} = \\frac{SA\'}{SA} \\cdot \\frac{SB\'}{SB} \\cdot \\frac{SC\'}{SC}' },
    { name: 'Tỉ số thể tích chóp đáy hình bình hành', tex: 'a=\\frac{SA}{SA\'},\\; b=\\frac{SB}{SB\'},\\; c=\\frac{SC}{SC\'},\\; d=\\frac{SD}{SD\'}:\\quad a+c=b+d,\\; \\frac{V_{S.A\'B\'C\'D\'}}{V_{S.ABCD}} = \\frac{a+b+c+d}{4abcd}', level: 'olympiad' },
    { name: 'Tỉ số thể tích lăng trụ bị cắt xiên', tex: 'V_{\\text{cắt}} = S_{\\text{đáy}} \\cdot \\frac{h_1 + h_2 + h_3}{3}', level: 'advanced' },
    { name: 'Tỉ số thể tích hai khối đồng dạng tỉ số k', tex: '\\frac{V\'}{V} = k^3, \\quad \\frac{S\'}{S} = k^2' },
  ],
  'g12-alg-cubic-integral': [
    { name: 'Định nghĩa tích phân qua tổng Riemann', tex: '\\int_a^b f(x)\\,dx = \\lim_{n\\to\\infty} \\sum_{i=1}^n f(x_i^*) \\Delta x_i' },
    { name: 'Tính chất cộng cận & đổi cận', tex: '\\int_a^b f = -\\int_b^a f, \\quad \\int_a^b f = \\int_a^c f + \\int_c^b f' },
    { name: 'Tích phân hàm chẵn & hàm lẻ trên [-a, a]', tex: 'f \\text{ lẻ} \\implies \\int_{-a}^a f = 0; \\quad f \\text{ chẵn} \\implies \\int_{-a}^a f = 2\\int_0^a f', level: 'advanced' },
    { name: 'Bất đẳng thức tích phân (Trung bình giá trị)', tex: 'm(b - a) \\le \\int_a^b f(x)\\,dx \\le M(b - a)', level: 'advanced' },
  ],
  'g12-alg-ftc-newton-leibniz': [
    { name: 'Công thức Newton - Leibniz', tex: '\\int_a^b f(x)\\,dx = F(b) - F(a) \\quad (F\'(x) = f(x))' },
    { name: 'Đạo hàm tích phân theo cận trên (FTC 1)', tex: '\\frac{d}{dx} \\int_a^x f(t)\\,dt = f(x)', level: 'advanced' },
    { name: 'Công thức Leibniz tổng quát (2 cận biến thiên)', tex: '\\frac{d}{dx}\\int_{u(x)}^{v(x)} f(t)\\,dt = f(v(x))v\'(x) - f(u(x))u\'(x)', level: 'olympiad' },
    { name: 'Phép thế King Property (Đối xứng cận)', tex: '\\int_a^b f(x)\\,dx = \\int_a^b f(a + b - x)\\,dx', level: 'olympiad' },
  ],
  'g12-alg-revolution': [
    { name: 'Thể tích tròn xoay quanh trục Ox (Đĩa trụ)', tex: 'V_x = \\pi \\int_a^b [f(x)]^2\\,dx' },
    { name: 'Thể tích hình vành khăn tròn xoay (2 đường cong)', tex: 'fg\\ge 0,\\quad V_x = \\pi \\int_a^b \\left|[f(x)]^2 - [g(x)]^2\\right| dx' },
    { name: 'Thể tích tròn xoay quanh trục Oy (Vỏ trụ Shell)', tex: 'V_y = 2\\pi \\int_a^b x |f(x)|\\,dx', level: 'olympiad' },
    { name: 'Diện tích mặt tròn xoay quanh Ox', tex: 'S_x = 2\\pi \\int_a^b |f(x)|\\sqrt{1 + [f\'(x)]^2}\\,dx', level: 'olympiad' },
  ],
  'g12-alg-cauchy-integral': [
    { name: 'AM-GM cho 3 số dương', tex: 'a + b + c \\ge 3\\sqrt[3]{abc}' },
    { name: 'Tối ưu hình hộp đẳng tích (V cố định)', tex: 'S_{\\text{tp}} = 2(ab+bc+ca) \\ge 6\\sqrt[3]{(abc)^2} = 6V^{2/3}', level: 'advanced' },
    { name: 'Tối ưu hình hộp cùng tổng cạnh', tex: 'V = abc \\le \\left(\\frac{a+b+c}{3}\\right)^3', level: 'advanced' },
    { name: 'BĐT Cauchy-Schwarz tích phân', tex: '\\left(\\int_a^b f(x)g(x)\\,dx\\right)^2 \\le \\left(\\int_a^b f^2\\,dx\\right)\\left(\\int_a^b g^2\\,dx\\right)', level: 'olympiad' },
  ],
  'g12-geo-cross-product': [
    { name: 'Tọa độ tích có hướng [u, v]', tex: '[\\vec{u}, \\vec{v}] = (u_2v_3 - u_3v_2; \\; u_3v_1 - u_1v_3; \\; u_1v_2 - u_2v_1)' },
    { name: 'Độ dài tích có hướng (Diện tích hình bình hành)', tex: '|[\\vec{u}, \\vec{v}]| = |\\vec{u}|\\cdot|\\vec{v}|\\sin(\\vec{u}, \\vec{v}) = S_{\\text{HBH}}' },
    { name: 'Diện tích tam giác trong Oxyz', tex: 'S_{\\triangle ABC} = \\frac{1}{2}|[\\vec{AB}, \\vec{AC}]|' },
    { name: 'Thể tích tứ diện bằng tích hỗn tạp', tex: 'V_{ABCD} = \\frac{1}{6}|[\\vec{AB}, \\vec{AC}] \\cdot \\vec{AD}|', level: 'advanced' },
    { name: 'Điều kiện 3 vectơ đồng phẳng', tex: '[\\vec{u}, \\vec{v}] \\cdot \\vec{w} = 0', level: 'advanced' },
  ],
  'g12-geo-point-plane': [
    { name: 'Khoảng cách từ điểm M đến mặt phẳng (P)', tex: 'd(M, (P)) = \\frac{|Ax_0 + By_0 + Cz_0 + D|}{\\sqrt{A^2 + B^2 + C^2}}' },
    { name: 'Khoảng cách hai mặt phẳng song song', tex: 'd((P), (Q)) = \\frac{|D_1 - D_2|}{\\sqrt{A^2 + B^2 + C^2}}' },
    { name: 'Góc giữa hai mặt phẳng (P) và (Q)', tex: '\\cos\\varphi = \\frac{|\\vec{n}_P \\cdot \\vec{n}_Q|}{|\\vec{n}_P|\\cdot|\\vec{n}_Q|}' },
    { name: 'Phương trình mặt phẳng đoạn chắn', tex: '\\frac{x}{a} + \\frac{y}{b} + \\frac{z}{c} = 1 \\quad (abc \\ne 0)' },
  ],
  'g12-geo-sphere-plane': [
    { name: 'Phương trình mặt cầu tâm I(a, b, c) bán kính R', tex: '(x - a)^2 + (y - b)^2 + (z - c)^2 = R^2' },
    { name: 'Dạng khai triển mặt cầu & điều kiện tồn tại', tex: 'x^2+y^2+z^2-2ax-2by-2cz+d=0, \\quad R = \\sqrt{a^2+b^2+c^2-d}' },
    { name: 'Bán kính đường tròn giao tuyến (P) cắt (S)', tex: 'r = \\sqrt{R^2 - d^2(I, (P))} \\quad (d < R)' },
    { name: 'Điều kiện mặt phẳng tiếp xúc mặt cầu', tex: 'd(I, (P)) = R' },
  ],
  'g12-geo-skew-lines': [
    { name: 'Khoảng cách hai đường thẳng chéo nhau Oxyz', tex: 'd(\\Delta_1, \\Delta_2) = \\frac{|[\\vec{u}_1, \\vec{u}_2] \\cdot \\vec{M_1M_2}|}{|[\\vec{u}_1, \\vec{u}_2]|}' },
    { name: 'Điều kiện hai đường thẳng cắt nhau / đồng phẳng', tex: '[\\vec{u}_1, \\vec{u}_2] \\cdot \\vec{M_1M_2} = 0' },
    { name: 'Khoảng cách từ điểm M đến đường thẳng Δ', tex: 'd(M, \\Delta) = \\frac{|[\\vec{M_0M}, \\vec{u}]|}{|\\vec{u}|}', level: 'advanced' },
    { name: 'Góc giữa hai đường thẳng trong không gian', tex: '\\cos(\\Delta_1, \\Delta_2) = \\frac{|\\vec{u}_1 \\cdot \\vec{u}_2|}{|\\vec{u}_1|\\cdot|\\vec{u}_2|}' },
  ],

  // ==================== BỔ SUNG ĐỒNG ĐỀU 16 BÀI CÒN MỎNG LÊN >= 5 CÔNG THỨC ====================
  'g4-geo-parallelogram-rhombus': [
    { name: 'Diện tích Hình bình hành theo góc xen giữa α', tex: 'S = a \\cdot b \\cdot \\sin\\alpha', level: 'advanced' },
    { name: 'Tổng bình phương 2 đường chéo Hình bình hành', tex: 'd_1^2 + d_2^2 = 2(a^2 + b^2)', level: 'olympiad' },
    { name: 'Bất đẳng thức diện tích Hình bình hành', tex: 'S = ab\\sin\\alpha \\le ab \\quad (\\text{dấu } = \\iff \\text{Hình chữ nhật})', level: 'advanced' },
  ],
  'g4-geo-rhombus': [
    { name: 'Hệ thức cạnh và hai đường chéo Hình thoi', tex: 'a^2 = \\left(\\frac{d_1}{2}\\right)^2 + \\left(\\frac{d_2}{2}\\right)^2 \\implies 4a^2 = d_1^2 + d_2^2', level: 'advanced' },
    { name: 'Chiều cao Hình thoi theo 2 đường chéo', tex: 'h = \\frac{d_1 d_2}{2a} = \\frac{d_1 d_2}{\\sqrt{d_1^2 + d_2^2}}', level: 'advanced' },
    { name: 'Diện tích Hình thoi theo cạnh & góc nhọn α', tex: 'S = a^2 \\sin\\alpha', level: 'advanced' },
  ],
  'g5-geo-box-3d': [
    { name: 'Đường chéo không gian Hình hộp chữ nhật', tex: 'd = \\sqrt{a^2 + b^2 + c^2}', level: 'advanced' },
    { name: 'Đường chéo mặt & đường chéo không gian Lập phương', tex: 'd_{\\text{mặt}} = a\\sqrt{2}, \\quad d_{\\text{khối}} = a\\sqrt{3}', level: 'advanced' },
    { name: 'Tìm chiều cao hộp khi biết Thể tích & Diện tích đáy', tex: 'c = \\frac{V}{a \\cdot b}, \\quad a + b = \\frac{S_{\\text{xq}}}{2c}' },
  ],
  'g5-geo-trapezoid-proof': [
    { name: 'Chu vi Hình thang bất kỳ', tex: 'P = a + b + c + d' },
    { name: 'Đường trung bình Hình thang', tex: 'm = \\frac{a + b}{2} \\implies S = m \\cdot h' },
    { name: 'Tỉ số diện tích hai tam giác tạo bởi đường chéo', tex: '\\frac{S_{OAB}}{S_{OCD}} = \\left(\\frac{b}{a}\\right)^2, \\quad S_{OAD} = S_{OBC} = \\sqrt{S_{OAB}\\cdot S_{OCD}}', level: 'olympiad' },
  ],
  'g6-alg-fermat-mod': [
    { name: 'Tính chất cộng, trừ, nhân đồng dư', tex: 'a \\equiv b, \\; c \\equiv d \\pmod m \\implies a\\pm c \\equiv b\\pm d, \\; ac \\equiv bd \\pmod m' },
    { name: 'Lũy thừa đồng dư', tex: 'a \\equiv b \\pmod m \\implies a^k \\equiv b^k \\pmod m \\; (k \\in \\mathbb{N})' },
    { name: 'Dạng không cần điều kiện nguyên tố cùng nhau của Fermat', tex: 'a^p \\equiv a \\pmod p \\quad \\forall a \\in \\mathbb{Z}, \\; p \\text{ nguyên tố}', level: 'advanced' },
    { name: 'Nghịch đảo modulo bằng Fermat nhỏ', tex: 'a^{-1} \\equiv a^{p - 2} \\pmod p \\quad (p \\nmid a)', level: 'olympiad' },
  ],
  'g7-alg-direct-prop': [
    { name: 'Dãy tỉ số theo hệ số tỉ lệ thuận', tex: '\\frac{y_1}{x_1} = \\frac{y_2}{x_2} = \\cdots = k = \\frac{y_1 + y_2}{x_1 + x_2}' },
    { name: 'Tỉ số hai giá trị tương ứng', tex: '\\frac{y_1}{y_2} = \\frac{x_1}{x_2}' },
    { name: 'Đồ thị tỉ lệ thuận qua gốc tọa độ', tex: 'y = kx \\text{ đi qua } O(0; 0) \\text{ và } A(1; k)' },
  ],
  'g7-alg-inverse-prop': [
    { name: 'Tích hai đại lượng tỉ lệ nghịch không đổi', tex: 'x_1 y_1 = x_2 y_2 = \\cdots = a \\quad (a \\ne 0)' },
    { name: 'Tỉ số nghịch đảo giữa hai cặp giá trị', tex: '\\frac{x_1}{x_2} = \\frac{y_2}{y_1}' },
    { name: 'Đồ thị nhánh Hyperbol đối xứng qua gốc O', tex: 'y = \\frac{a}{x} \\text{ có 2 tiệm cận là trục } Ox, Oy', level: 'advanced' },
    { name: 'Diện tích hình chữ nhật dưới Hyperbol bất biến', tex: 'S_{\\text{HCN}} = |x \\cdot y| = |a| = \\text{const}', level: 'olympiad' },
  ],
  'g7-geo-tri-ineq': [
    { name: 'Chặn hai đầu cho cạnh thứ ba', tex: '|a - b| < c < a + b' },
    { name: 'Chu vi lớn hơn 2 lần mỗi cạnh', tex: 'a < \\frac{P}{2} = p, \\quad b < p, \\quad c < p' },
    { name: 'Bất đẳng thức đường trung tuyến', tex: '\\frac{a + b + c}{2} < m_a + m_b + m_c < a + b + c', level: 'olympiad' },
    { name: 'Phép thế Ravi triệt tiêu BĐT tam giác', tex: 'a = y+z, \\; b = z+x, \\; c = x+y \\; (x, y, z > 0)', level: 'olympiad' },
  ],
  'g8-alg-diff-sq': [
    { name: 'Liên hệ giữa (a - b)² và (a + b)²', tex: '(a - b)^2 = (a + b)^2 - 4ab' },
    { name: 'Tổng bình phương theo hiệu và tích', tex: 'a^2 + b^2 = (a - b)^2 + 2ab' },
    { name: 'Bất đẳng thức cơ bản không âm', tex: '(a - b)^2 \\ge 0 \\implies a^2 + b^2 \\ge 2ab', level: 'advanced' },
  ],
  'g8-alg-sq-diff': [
    { name: 'Khai triển hiệu hai lũy thừa bậc 4', tex: 'a^4 - b^4 = (a - b)(a + b)(a^2 + b^2)', level: 'advanced' },
    { name: 'Kỹ thuật tính nhẩm nhanh bằng hiệu hai bình phương', tex: '(n - k)(n + k) = n^2 - k^2' },
    { name: 'Đẳng thức Sophie Germain (IMO)', tex: 'a^4 + 4b^4 = (a^2 + 2b^2 - 2ab)(a^2 + 2b^2 + 2ab)', level: 'olympiad' },
  ],
  'g8-geo-thales': [
    { name: 'Hệ quả Thales (Tam giác đồng dạng)', tex: 'MN \\parallel BC \\implies \\frac{AM}{AB} = \\frac{AN}{AC} = \\frac{MN}{BC}' },
    { name: 'Tỉ số chu vi & diện tích hai tam giác đồng dạng tỉ số k', tex: '\\frac{P\'}{P} = k, \\quad \\frac{S\'}{S} = k^2' },
    { name: 'Định lý Thales đảo (Chứng minh song song)', tex: '\\frac{AM}{MB} = \\frac{AN}{NC} \\implies MN \\parallel BC' },
    { name: 'Định lý đường phân giác (Suy từ Thales)', tex: '\\frac{DB}{DC} = \\frac{AB}{AC}', level: 'advanced' },
  ],
  'g10-geo-dot-product': [
    { name: 'Công thức tọa độ tích vô hướng 2D', tex: '\\vec{u}\\cdot\\vec{v} = x_1 x_2 + y_1 y_2' },
    { name: 'Điều kiện hai vectơ vuông góc', tex: '\\vec{u} \\perp \\vec{v} \\iff \\vec{u}\\cdot\\vec{v} = 0' },
    { name: 'Bất đẳng thức Cauchy-Schwarz dạng vectơ', tex: '|\\vec{u}\\cdot\\vec{v}| \\le |\\vec{u}|\\cdot|\\vec{v}|', level: 'advanced' },
    { name: 'Đẳng thức hình bình hành của chuẩn vectơ', tex: '|\\vec{u}+\\vec{v}|^2 + |\\vec{u}-\\vec{v}|^2 = 2(|\\vec{u}|^2 + |\\vec{v}|^2)', level: 'olympiad' },
  ],
  'g10-geo-stewart-median': [
    { name: 'Công thức Stewart tổng quát (Đoạn Cevian AD = d)', tex: 'b^2 m + c^2 n = a(d^2 + mn) \\quad (m = BD, \\; n = CD)' },
    { name: 'Độ dài đường trung tuyến (m = n = a/2)', tex: 'm_a^2 = \\frac{2(b^2 + c^2) - a^2}{4}' },
    { name: 'Độ dài đường phân giác trong l_a', tex: 'l_a^2 = bc - mn = bc\\left(1 - \\frac{a^2}{(b+c)^2}\\right)', level: 'olympiad' },
  ],
  'g11-alg-catalan': [
    { name: 'Dãy 7 số Catalan đầu tiên', tex: 'C_0=1, \\; C_1=1, \\; C_2=2, \\; C_3=5, \\; C_4=14, \\; C_5=42, \\; C_6=132' },
    { name: 'Công thức truy hồi nhân nhanh', tex: 'C_{n+1} = \\frac{2(2n + 1)}{n + 2} C_n', level: 'advanced' },
    { name: 'Công thức truy hồi tích chập Segner', tex: 'C_{n+1} = \\sum_{i=0}^n C_i C_{n-i}', level: 'olympiad' },
  ],
  'g11-alg-jensen': [
    { name: 'BĐT Jensen có trọng số (Σ w_i = 1, w_i ≥ 0)', tex: 'f\\left(\\sum_{i=1}^n w_i x_i\\right) \\le \\sum_{i=1}^n w_i f(x_i) \\quad (f \\text{ lồi: } f\'\' \\ge 0)' },
    { name: 'BĐT Jensen cho hàm lõm (f\'\' ≤ 0 — đảo chiều)', tex: 'f\\left(\\frac{x_1+\\cdots+x_n}{n}\\right) \\ge \\frac{f(x_1)+\\cdots+f(x_n)}{n}' },
    { name: 'Hệ quả BĐT Hermite-Hadamard (Hàm lồi trên [a, b])', tex: 'f\\left(\\frac{a+b}{2}\\right) \\le \\frac{1}{b-a}\\int_a^b f(x)\\,dx \\le \\frac{f(a)+f(b)}{2}', level: 'olympiad' },
  ],
  'g11-geo-euler-poly': [
    { name: 'Định lý Descartes về tổng góc khuyết đa diện lồi', tex: '\\sum_{v} (2\\pi - \\sum \\theta_v) = 4\\pi', level: 'olympiad' },
    { name: 'Chặn số cạnh & số mặt đa diện lồi', tex: '3F \\le 2E, \\quad 3V \\le 2E \\implies E \\le 3V - 6', level: 'advanced' },
    { name: '5 khối đa diện đều Platonic duy nhất', tex: '(4,6,4), \\; (8,12,6), \\; (6,12,8), \\; (20,30,12), \\; (12,30,20)', level: 'olympiad' },
  ],

  // ==================== BỔ SUNG ĐỒNG ĐỀU 20 BÀI CÒN 3 CÔNG THỨC LÊN >= 6 CÔNG THỨC ====================
  'g1-alg-add-sub': [
    { name: 'Tách gộp tròn chục (Cộng qua 10)', tex: 'a + b = (a + (10 - a)) + (b - (10 - a)) = 10 + (a + b - 10)' },
    { name: 'Trừ qua 10 (Tách số trừ)', tex: '\\overline{1a} - b = 10 - (b - a) \\quad (b > a)' },
    { name: 'Quan hệ cộng và trừ ngược nhau', tex: 'a + b = c \\iff c - a = b \\iff c - b = a' },
  ],
  'g2-alg-mul-div': [
    { name: 'Bản chất phép nhân là cộng lặp', tex: 'a \\times n = \\underbrace{a + a + \\cdots + a}_{n \\text{ số hạng}}' },
    { name: 'Tính chất số 1 và số 0 trong phép nhân', tex: 'a \\times 1 = 1 \\times a = a;\\quad a \\times 0 = 0 \\times a = 0' },
    { name: 'Chia một tổng hoặc tích cho một số', tex: '(a + b) : c = a : c + b : c;\\quad (a \\times b) : c = (a : c) \\times b', level: 'advanced' },
  ],
  'g3-alg-div-rem': [
    { name: 'Định lý chia Euclid tổng quát', tex: 'a = b \\cdot q + r \\quad (0 \\le r < b,\\; q = \\lfloor a/b \\rfloor)' },
    { name: 'Dấu hiệu chia hết cho 4 và 8', tex: '4 \\mid n \\iff 4 \\mid \\overline{d_1 d_0};\\quad 8 \\mid n \\iff 8 \\mid \\overline{d_2 d_1 d_0}', level: 'advanced' },
    { name: 'Dấu hiệu chia hết cho 11 (Tổng chữ số xen kẽ)', tex: '11 \\mid \\overline{a_k\\dots a_1 a_0} \\iff 11 \\mid \\sum_{i=0}^{k} (-1)^i a_i', level: 'olympiad' },
  ],
  'g4-alg-average': [
    { name: 'Trung bình cộng có trọng số', tex: '\\overline{x}_w = \\frac{w_1 x_1 + w_2 x_2 + \\cdots + w_n x_n}{w_1 + w_2 + \\cdots + w_n}', level: 'advanced' },
    { name: 'Tính chất tổng độ lệch bằng 0', tex: '\\sum_{i=1}^{n} (x_i - \\overline{x}) = 0', level: 'advanced' },
    { name: 'Bù trừ phần hơn để tìm số chưa biết', tex: 'x_n = n\\cdot\\overline{x} - (x_1 + \\cdots + x_{n-1})' },
  ],
  'g5-alg-percent': [
    { name: 'Tăng thêm p% và Giảm đi p%', tex: 'A_{\\text{tăng}} = A\\left(1 + \\frac{p}{100}\\right);\\quad A_{\\text{giảm}} = A\\left(1 - \\frac{p}{100}\\right)' },
    { name: 'Tỉ lệ tăng giảm kép liên tiếp', tex: 'A_{\\text{sau}} = A\\left(1 + \\frac{p_1}{100}\\right)\\left(1 + \\frac{p_2}{100}\\right)', level: 'advanced' },
    { name: 'Công thức pha trộn nồng độ dung dịch', tex: 'C\\% = \\frac{m_{\\text{chất tan}}}{m_{\\text{dung dịch}}} \\cdot 100\\%', level: 'advanced' },
  ],
  'g6-alg-prime-divisors': [
    { name: 'Điều kiện số chính phương qua số mũ nguyên tố', tex: 'n = k^2 \\iff \\forall i,\\; e_i \\text{ chẵn} \\iff \\tau(n) \\text{ lẻ}', level: 'advanced' },
    { name: 'Tích tất cả các ước dương của n', tex: '\\prod_{d \\mid n} d = n^{\\tau(n)/2}', level: 'olympiad' },
    { name: 'Kiểm tra số nguyên tố tới √n', tex: 'n > 1 \\text{ hợp số} \\implies \\exists p \\le \\sqrt{n}:\\; p \\mid n' },
  ],
  'g6-alg-euclid-gcd': [
    { name: 'Hai số nguyên tố cùng nhau', tex: '\\gcd(a, b) = 1 \\implies \\lcm(a, b) = |a\\cdot b|' },
    { name: 'ƯCLN theo phân tích thừa số nguyên tố', tex: '\\gcd(a, b) = \\prod p_i^{\\min(e_i, f_i)},\\quad \\lcm(a, b) = \\prod p_i^{\\max(e_i, f_i)}' },
    { name: 'Bổ đề Euclid cho số nguyên tố', tex: 'p \\mid ab \\implies p \\mid a \\;\\lor\\; p \\mid b;\\quad \\gcd(a, b) = 1 \\land a \\mid bc \\implies a \\mid c', level: 'advanced' },
  ],
  'g6-alg-venn-inc-exc': [
    { name: 'Nguyên lý Bù-Trừ tổng quát n tập hợp', tex: '\\left|\\bigcup_{i=1}^{n} A_i\\right| = \\sum_{k=1}^{n} (-1)^{k-1} \\sum_{1\\le i_1 < \\dots < i_k \\le n} |A_{i_1}\\cap\\dots\\cap A_{i_k}|', level: 'olympiad' },
    { name: 'Số phần tử chỉ thuộc đúng 1 trong 2 tập', tex: '|A \\triangle B| = |A| + |B| - 2|A \\cap B|' },
    { name: 'Ứng dụng: Công thức hoán vị không điểm cố định (Derangement)', tex: 'D_n = n!\\sum_{k=0}^{n} \\frac{(-1)^k}{k!} \\approx \\frac{n!}{e}', level: 'olympiad' },
  ],
  'g7-geo-tri-angles': [
    { name: 'Tổng các góc ngoài của tam giác (và mọi đa giác lồi)', tex: '\\widehat{A}_{\\text{ngoài}} + \\widehat{B}_{\\text{ngoài}} + \\widehat{C}_{\\text{ngoài}} = 360^\\circ' },
    { name: 'Góc tạo bởi hai tia phân giác trong tam giác', tex: '\\widehat{BIC} = 90^\\circ + \\frac{\\widehat{A}}{2}', level: 'advanced' },
    { name: 'Góc tạo bởi hai tia phân giác ngoài tam giác', tex: '\\widehat{BI_a C} = 90^\\circ - \\frac{\\widehat{A}}{2}', level: 'advanced' },
  ],
  'g8-alg-cube-id': [
    { name: 'Đẳng thức đặt tổng và tích S = a + b, P = ab', tex: 'a^3 + b^3 = S^3 - 3SP;\\quad (a + b)^3 = S^3' },
    { name: 'Hệ quả khi a + b + c = 0', tex: 'a + b + c = 0 \\implies a^3 + b^3 + c^3 = 3abc', level: 'advanced' },
    { name: 'Khai triển bậc 4 của tổng (Tam giác Pascal hàng 4)', tex: '(a + b)^4 = a^4 + 4a^3b + 6a^2b^2 + 4ab^3 + b^4', level: 'advanced' },
  ],
  'g8-alg-sum-diff-cubes': [
    { name: 'Bình phương thiếu luôn không âm', tex: 'a^2 \\pm ab + b^2 = \\left(a \\pm \\frac{b}{2}\\right)^2 + \\frac{3}{4}b^2 \\ge 0' },
    { name: 'Phân tích tổng hai lũy thừa lẻ bất kỳ', tex: 'a^{2k+1} + b^{2k+1} = (a + b)(a^{2k} - a^{2k-1}b + \\cdots + b^{2k})', level: 'advanced' },
    { name: 'Điều kiện dấu bằng HĐT Gauss 3 biến', tex: 'a^3 + b^3 + c^3 = 3abc \\iff a + b + c = 0 \\;\\lor\\; a = b = c', level: 'olympiad' },
  ],
  'g8-alg-linear-fn': [
    { name: 'Phương trình đường thẳng đi qua M(x₀, y₀) có hệ số góc k', tex: 'y = k(x - x_0) + y_0' },
    { name: 'Giao điểm đường thẳng với hai trục Ox, Oy', tex: 'A\\left(-\\frac{b}{a};\\; 0\\right),\\quad B(0;\\; b),\\quad S_{\\triangle OAB} = \\frac{b^2}{2|a|}', level: 'advanced' },
    { name: 'Khoảng cách từ gốc tọa độ O tới đường thẳng y = ax + b', tex: 'd(O, d) = \\frac{|b|}{\\sqrt{a^2 + 1}}', level: 'advanced' },
  ],
  'g8-geo-pythagoras': [
    { name: 'Phân loại tam giác nhọn / vuông / tù theo Pythagore', tex: 'c^2 < a^2+b^2 \\;(\\text{nhọn});\\quad c^2 = a^2+b^2 \\;(\\text{vuông});\\quad c^2 > a^2+b^2 \\;(\\text{tù})' },
    { name: 'Khoảng cách hai điểm trên mặt phẳng tọa độ Oxy', tex: 'AB = \\sqrt{(x_B - x_A)^2 + (y_B - y_A)^2}' },
    { name: 'Định lý Pythagore 3D (Đường chéo hình hộp)', tex: 'd^2 = a^2 + b^2 + c^2', level: 'advanced' },
  ],
  'g9-alg-cramer': [
    { name: 'Tỉ số hệ số nhận biết số nghiệm hệ 2 ẩn', tex: '\\frac{a_1}{a_2} \\ne \\frac{b_1}{b_2} \\;(\\text{1 nghiệm});\\; \\frac{a_1}{a_2} = \\frac{b_1}{b_2} \\ne \\frac{c_1}{c_2} \\;(\\text{VN});\\; \\frac{a_1}{a_2} = \\frac{b_1}{b_2} = \\frac{c_1}{c_2} \\;(\\text{VSN})' },
    { name: 'Hệ đối xứng loại I (Đặt S = x+y, P = xy)', tex: 'x + y = S,\\; xy = P \\implies x, y \\text{ là nghiệm } t^2 - St + P = 0', level: 'advanced' },
    { name: 'Phương pháp cộng đại số & thế khử ẩn', tex: 'b_2(a_1 x + b_1 y) - b_1(a_2 x + b_2 y) = (a_1 b_2 - a_2 b_1)x = D_x' },
  ],
  'g9-alg-amgm': [
    { name: 'Hệ quả nghịch đảo AM-GM hay dùng nhất', tex: 'x + \\frac{1}{x} \\ge 2 \\; (x > 0);\\quad \\frac{a}{b} + \\frac{b}{a} \\ge 2 \\; (ab > 0)' },
    { name: 'Hệ quả tích theo tổng & tổng bình phương', tex: 'ab \\le \\frac{(a+b)^2}{4};\\quad ab + bc + ca \\le a^2 + b^2 + c^2;\\quad (a+b+c)^2 \\ge 3(ab+bc+ca)', level: 'advanced' },
    { name: 'BĐT AM-GM có trọng số (Weighted AM-GM)', tex: '\\sum_{i=1}^{n} w_i x_i \\ge \\prod_{i=1}^{n} x_i^{w_i} \\quad (\\sum w_i = 1,\\; w_i, x_i > 0)', level: 'olympiad' },
  ],
  'g9-alg-cauchy-schwarz': [
    { name: 'Hệ quả (a + b)² ≤ 2(a² + b²) và 3 biến', tex: '(a + b)^2 \\le 2(a^2 + b^2);\\quad (a + b + c)^2 \\le 3(a^2 + b^2 + c^2)' },
    { name: 'Dấu bằng Cauchy-Schwarz (Tỉ lệ thức)', tex: '\\frac{a_1}{b_1} = \\frac{a_2}{b_2} = \\cdots = \\frac{a_n}{b_n}' },
    { name: 'Bất đẳng thức Minkowski (2 biến & n biến)', tex: '\\sqrt{a_1^2 + b_1^2} + \\sqrt{a_2^2 + b_2^2} \\ge \\sqrt{(a_1+a_2)^2 + (b_1+b_2)^2}', level: 'olympiad' },
  ],
  'g9-geo-trig-right': [
    { name: 'Hệ thức cạnh góc vuông theo cạnh huyền & góc nhọn', tex: 'b = a\\sin B = a\\cos C = c\\tan B = c\\cot C' },
    { name: 'Hệ thức hai góc phụ nhau (α + β = 90°)', tex: '\\sin\\alpha = \\cos\\beta,\\quad \\cos\\alpha = \\sin\\beta,\\quad \\tan\\alpha = \\cot\\beta' },
    { name: '4 Đẳng thức lượng giác cơ bản góc nhọn', tex: '\\sin^2\\alpha + \\cos^2\\alpha = 1,\\; \\tan\\alpha\\cdot\\cot\\alpha = 1,\\; 1+\\tan^2\\alpha = \\frac{1}{\\cos^2\\alpha}' },
  ],
  'g10-alg-quad-sign': [
    { name: 'Quy tắc Trong trái – Ngoài cùng (Δ > 0)', tex: 'x \\in (x_1; x_2) \\implies a\\cdot f(x) < 0;\\quad x \\notin [x_1; x_2] \\implies a\\cdot f(x) > 0' },
    { name: 'Điều kiện f(x) ≤ 0 với mọi x ∈ ℝ', tex: 'a < 0 \\;\\land\\; \\Delta \\le 0' },
    { name: 'So sánh nghiệm x₁, x₂ với số thực α', tex: 'x_1 < \\alpha < x_2 \\iff a\\cdot f(\\alpha) < 0', level: 'advanced' },
  ],
  'g10-alg-cubic-eq': [
    { name: 'Điều kiện PT bậc ba có 3 nghiệm thực phân biệt', tex: 'y_{\\text{CĐ}}\\cdot y_{\\text{CT}} < 0 \\iff \\Delta_3 = \\left(\\frac{q}{2}\\right)^2 + \\left(\\frac{p}{3}\\right)^3 < 0', level: 'advanced' },
    { name: 'Nghiệm lượng giác trường hợp bất khả quy (Casus Irreducibilis)', tex: 't_k = 2\\sqrt{-\\frac{p}{3}}\\cos\\left(\\frac{\\varphi + 2k\\pi}{3}\\right)\\quad (k = 0, 1, 2)', level: 'olympiad' },
    { name: 'Định lý Viète tổng quát cho đa thức bậc n', tex: '\\sum_{1\\le i_1 < \\dots < i_k \\le n} x_{i_1}\\cdots x_{i_k} = (-1)^k \\frac{a_{n-k}}{a_n}', level: 'olympiad' },
  ],
  'g10-geo-heron-cosine': [
    { name: '7 Công thức tính Diện tích Tam giác đầy đủ', tex: 'S = \\frac{1}{2}ah_a = \\frac{1}{2}ab\\sin C = \\frac{abc}{4R} = pr = \\sqrt{p(p-a)(p-b)(p-c)}' },
    { name: 'Bán kính đường tròn nội tiếp & bàng tiếp', tex: 'r = \\frac{S}{p};\\quad r_a = \\frac{S}{p - a};\\quad \\frac{1}{r} = \\frac{1}{r_a} + \\frac{1}{r_b} + \\frac{1}{r_c}', level: 'advanced' },
    { name: 'Định lý hình chiếu cạnh tam giác', tex: 'a = b\\cos C + c\\cos B,\\quad b = c\\cos A + a\\cos C', level: 'advanced' },
  ],
};
