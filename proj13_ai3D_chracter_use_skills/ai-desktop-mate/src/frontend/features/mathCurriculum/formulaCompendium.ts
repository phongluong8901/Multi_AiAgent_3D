/**
 * Master Math 12-Year Formula Compendium Table (Grades 1 - 12 + International Olympiad).
 * Enriches core interactive 3D lessons with comprehensive textbook formula sheets so students
 * and teachers have 500+ complete formulas with conditions and quick derivations.
 * Strictly zero emojis.
 */

import { moreFormulas } from './moreFormulas';
import type { MathFormulaEntry, MathLessonItem } from './types';
import { EXTRA_LESSON_FORMULA_COMPENDIUM } from './formulaCompendiumExtended';

export const LESSON_FORMULA_SHEETS: Record<string, MathFormulaEntry[]> = {
  // -------------------- TIỂU HỌC (LỚP 1 - 5) --------------------
  'g1-alg-add-sub': [
    { name: 'Giao hoán phép cộng', tex: 'a + b = b + a' },
    { name: 'Kết hợp phép cộng', tex: '(a + b) + c = a + (b + c)' },
    { name: 'Tính chất số 0', tex: 'a + 0 = a,\\quad a - 0 = a,\\quad a - a = 0' },
  ],
  'g2-alg-mul-div': [
    { name: 'Giao hoán & Kết hợp phép nhân', tex: 'a\\cdot b = b\\cdot a,\\quad (a\\cdot b)\\cdot c = a\\cdot(b\\cdot c)' },
    { name: 'Phân phối phép nhân với cộng/trừ', tex: 'a\\cdot(b \\pm c) = a b \\pm a c' },
    { name: 'Chia hết cho 1 và chính nó', tex: 'a : 1 = a,\\quad a : a = 1\\; (a \\ne 0),\\quad 0 : a = 0' },
  ],
  'g3-alg-div-rem': [
    { name: 'Dấu hiệu chia hết 2 và 5', tex: 'n \\equiv 0 \\pmod 2 \\iff \\text{chữ số tận cùng chẵn};\\quad n \\equiv 0 \\pmod 5 \\iff \\text{tận cùng } 0, 5' },
    { name: 'Dấu hiệu chia hết 3 và 9', tex: 'n \\equiv S(n) \\pmod 9', note: '$S(n)$ là tổng các chữ số của $n$' },
    { name: 'Số dư lớn nhất có thể', tex: 'r_{\\max} = b - 1 \\quad (0 \\le r < b)' },
  ],
  'g3-geo-rect': [
    { name: 'Chu vi Hình chữ nhật (Trải thẳng 4 cạnh)', tex: 'P = a + b + a + b = 2(a + b)', proofTeX: '\\text{Mở 4 cạnh thành 1 đoạn dây gồm 2 đoạn } a \\text{ và 2 đoạn } b' },
    { name: 'Diện tích Hình chữ nhật (Lưới ô vuông)', tex: 'S = a \\cdot b, \\quad a = \\frac{S}{b}, \\quad b = \\frac{S}{a}' },
    { name: 'Tìm chiều dài/rộng từ nửa chu vi', tex: 'a + b = \\frac{P}{2} \\implies a = \\frac{P}{2} - b' },
    { name: 'Chu vi & Diện tích Hình vuông', tex: 'P = 4a, \\quad S = a^2, \\quad a = \\frac{P}{4}' },
    { name: 'Đường chéo Hình chữ nhật & Hình vuông', tex: 'd = \\sqrt{a^2 + b^2}, \\quad d_{\\text{vuông}} = a\\sqrt{2}', proofTeX: '\\text{Đường chéo tạo tam giác vuông } \\implies d^2 = a^2 + b^2', level: 'advanced' },
    { name: 'Chu vi Hình chữ L (Đẩy cạnh lõm — Kangaroo)', tex: 'P_{\\text{chữ L}} = 2(A + B)', proofTeX: '\\text{Đẩy 2 đoạn lõm ra biên ngoài khít đúng HCN } A \\times B', level: 'advanced' },
    { name: 'Bất đẳng thức Đẳng chu HCN (Cực đại diện tích)', tex: 'S = ab \\le \\left(\\frac{a+b}{2}\\right)^2 = \\frac{P^2}{16} \\; (\\text{dấu } = \\iff a = b)', proofTeX: '(a - b)^2 \\ge 0 \\implies 4ab \\le (a+b)^2', level: 'olympiad' },
  ],
  'g3-alg-gauss': [
    { name: 'Số số hạng dãy cách đều d', tex: 'n = \\frac{u_n - u_1}{d} + 1' },
    { name: 'Tổng Gauss dãy cách đều', tex: 'S = \\frac{(u_1 + u_n)\\cdot n}{2}' },
    { name: 'Tổng n số tự nhiên đầu tiên', tex: '1 + 2 + \\dots + n = \\frac{n(n + 1)}{2}' },
    { name: 'Tổng n số lẻ đầu tiên', tex: '1 + 3 + 5 + \\dots + (2n - 1) = n^2', level: 'advanced' },
    { name: 'Tổng n số chẵn dương đầu tiên', tex: '2 + 4 + 6 + \\dots + 2n = n(n + 1)' },
  ],
  'g4-alg-fractions': [
    { name: 'Tính chất cơ bản phân số', tex: '\\frac{a}{b} = \\frac{a\\cdot m}{b\\cdot m} = \\frac{a : k}{b : k}\\quad (m, k \\ne 0)' },
    { name: 'Cộng trừ phân số', tex: '\\frac{a}{b} \\pm \\frac{c}{d} = \\frac{a d \\pm b c}{b d}' },
    { name: 'Nhân & Chia hai phân số', tex: '\\frac{a}{b}\\cdot\\frac{c}{d} = \\frac{a c}{b d},\\quad \\frac{a}{b} : \\frac{c}{d} = \\frac{a}{b}\\cdot\\frac{d}{c}' },
    { name: 'So sánh phân số cùng tử dương', tex: 'b < d \\iff \\frac{a}{b} > \\frac{a}{d}\\quad (a, b, d > 0)' },
  ],
  'g4-alg-average': [
    { name: 'Trung bình cộng n số', tex: '\\overline{x} = \\frac{x_1 + x_2 + \\dots + x_n}{n}' },
    { name: 'Tìm tổng khi biết TBC', tex: 'x_1 + \\dots + x_n = n \\cdot \\overline{x}' },
    { name: 'Trung bình cộng dãy cách đều', tex: '\\overline{x} = \\frac{\\text{Số đầu} + \\text{Số cuối}}{2} \\quad (\\text{bằng số giữa nếu có lẻ số hạng})', level: 'advanced' },
  ],
  'g4-alg-sum-diff': [
    { name: 'Số lớn (Tổng + Hiệu)', tex: 'A = \\frac{S + D}{2}' },
    { name: 'Số bé (Tổng - Hiệu)', tex: 'B = \\frac{S - D}{2}' },
    { name: 'Tổng - Tỉ số', tex: 'A = \\frac{S}{p + q}\\cdot p,\\quad B = \\frac{S}{p + q}\\cdot q' },
    { name: 'Hiệu - Tỉ số', tex: 'A = \\frac{D}{|p - q|}\\cdot p,\\quad B = \\frac{D}{|p - q|}\\cdot q' },
  ],
  'g4-geo-parallelogram-rhombus': [
    { name: 'Chu vi Hình bình hành', tex: 'P = 2(a + b)', proofTeX: '\\text{Hai cặp cạnh đối song song và bằng nhau } a, b' },
    { name: 'Diện tích Hình bình hành', tex: 'S = a \\cdot h,\\quad a = \\frac{S}{h},\\quad h = \\frac{S}{a}' },
    { name: 'Diện tích theo 2 cạnh & góc xen giữa', tex: 'S = a \\cdot b \\cdot \\sin\\alpha', level: 'advanced' },
  ],
  'g4-geo-rhombus': [
    { name: 'Chu vi Hình thoi (4 cạnh bằng nhau)', tex: 'P = 4a,\\quad a = \\frac{\\sqrt{m^2 + n^2}}{2}', proofTeX: '\\text{Hai đường chéo vuông góc cắt nhau tại trung điểm mỗi đường}' },
    { name: 'Diện tích Hình thoi (2 đường chéo)', tex: 'S = \\frac{m \\cdot n}{2},\\quad m = \\frac{2S}{n}' },
    { name: 'Diện tích Hình thoi theo cạnh & góc', tex: 'S = a^2 \\sin\\alpha = a \\cdot h', level: 'advanced' },
  ],
  'g5-alg-svt': [
    { name: 'Công thức chuyển động đều', tex: 's = v\\cdot t,\\quad v = \\frac{s}{t},\\quad t = \\frac{s}{v}' },
    { name: 'Hai xe đi ngược chiều gặp nhau', tex: 't_{\\text{gặp}} = \\frac{S_{AB}}{v_1 + v_2}' },
    { name: 'Hai xe đi cùng chiều đuổi kịp', tex: 't_{\\text{đuổi kịp}} = \\frac{S_{AB}}{v_1 - v_2}\\quad (v_1 > v_2)' },
    { name: 'Chuyển động dòng nước', tex: 'v_{\\text{xuôi}} = v_{\\text{thuyền}} + v_{\\text{nước}},\\quad v_{\\text{ngược}} = v_{\\text{thuyền}} - v_{\\text{nước}}' },
    { name: 'Vận tốc dòng nước từ xuôi/ngược', tex: 'v_{\\text{nước}} = \\frac{v_{\\text{xuôi}} - v_{\\text{ngược}}}{2},\\quad v_{\\text{TB}} = \\frac{S_1+S_2}{t_1+t_2}' },
  ],
  'g5-alg-percent': [
    { name: 'Tỉ số phần trăm của a và b', tex: '\\text{Tỉ số } \\% = \\frac{a}{b}\\cdot 100\\%' },
    { name: 'Tìm p% của A', tex: 'x = A \\cdot \\frac{p}{100}' },
    { name: 'Tìm số A khi biết p% là B', tex: 'A = B : \\frac{p}{100} = \\frac{100\\cdot B}{p}' },
  ],
  'g5-geo-triangle-area': [
    { name: 'Chu vi & Nửa chu vi Tam giác (Trải 3 cạnh)', tex: 'P = a + b + c, \\quad p = \\frac{a + b + c}{2}', proofTeX: '\\text{Bất đẳng thức tam giác: } a + b > c' },
    { name: 'Diện tích Tam giác cơ bản', tex: 'S = \\frac{a \\cdot h}{2},\\quad a = \\frac{2S}{h},\\quad h = \\frac{2S}{a}', proofTeX: '\\text{Nhân đôi ghép thành hình bình hành đáy } a, \\text{ cao } h' },
    { name: 'Diện tích Tam giác vuông & Đường cao', tex: 'S = \\frac{a \\cdot b}{2} = \\frac{c \\cdot h}{2} \\implies h = \\frac{ab}{c}' },
    { name: 'Tam giác đều (Chu vi, Đường cao & Diện tích)', tex: 'P = 3a, \\quad h = \\frac{a\\sqrt{3}}{2}, \\quad S = \\frac{a^2\\sqrt{3}}{4}', proofTeX: 'h = \\sqrt{a^2 - (a/2)^2} = \\frac{a\\sqrt{3}}{2}', level: 'advanced' },
    { name: 'Chứng minh S = p · r (Chia 3 tam giác tâm nội tiếp I)', tex: 'S = \\frac{1}{2}ar + \\frac{1}{2}br + \\frac{1}{2}cr = p \\cdot r', proofTeX: 'S_{ABC} = S_{IBC} + S_{ICA} + S_{IAB}', level: 'advanced' },
    { name: 'Định lý Sin & Diện tích theo bán kính ngoại tiếp R', tex: '\\frac{a}{\\sin A} = \\frac{b}{\\sin B} = \\frac{c}{\\sin C} = 2R, \\quad S = \\frac{abc}{4R}', level: 'olympiad' },
  ],
  'g5-geo-trapezoid-proof': [
    { name: 'Chu vi Hình thang thường & Hình thang cân', tex: 'P = a + b + c + d, \\quad P_{\\text{cân}} = a + b + 2c' },
    { name: 'Diện tích Hình thang', tex: 'S = \\frac{(a + b)\\cdot h}{2} = m \\cdot h \\quad \\left(m = \\frac{a+b}{2}\\right)' },
    { name: 'Tính chiều cao và tổng 2 đáy', tex: 'h = \\frac{2S}{a + b},\\quad a + b = \\frac{2S}{h}' },
  ],
  'g5-geo-circle': [
    { name: 'Chứng minh Chu vi bằng kẹp đa giác Archimedes', tex: '2nr\\sin\\frac{\\pi}{n} < C = 2\\pi r < 2nr\\tan\\frac{\\pi}{n}', proofTeX: 'n \\to \\infty \\implies P_{\\text{nội}}, P_{\\text{ngoại}} \\to 2\\pi r', level: 'advanced' },
    { name: 'Chu vi theo bán kính & đường kính', tex: 'C = 2\\pi r = \\pi d, \\quad r = \\frac{C}{2\\pi}' },
    { name: 'Chu vi & Diện tích Nửa hình tròn (Bán nguyệt)', tex: 'P_{\\text{nửa}} = \\pi r + 2r = r(\\pi + 2), \\quad S_{\\text{nửa}} = \\frac{\\pi r^2}{2}', proofTeX: '\\text{Gồm nửa đường tròn } \\pi r \\text{ cộng đoạn đường kính khép kín } 2r' },
    { name: 'Chu vi & Diện tích 1/4 hình tròn (Góc phần tư)', tex: 'P_{1/4} = \\frac{\\pi r}{2} + 2r, \\quad S_{1/4} = \\frac{\\pi r^2}{4}', proofTeX: '\\text{Gồm cung } 90^\\circ \\text{ dài } \\pi r/2 \\text{ cộng 2 bán kính vuông góc } 2r' },
    { name: 'Chu vi & Diện tích Hình quạt tròn góc α°', tex: 'P_{\\text{quạt}} = \\frac{\\pi r \\alpha}{180} + 2r, \\quad S_{\\text{quạt}} = \\frac{\\pi r^2 \\alpha}{360}', level: 'advanced' },
    { name: 'Hình vành khăn (Annulus): Chu vi & Diện tích', tex: 'S = \\pi(R^2 - r^2), \\quad P_{\\text{tổng}} = 2\\pi(R + r)', proofTeX: 'S = S_{\\text{lớn}} - S_{\\text{nhỏ}} = \\pi R^2 - \\pi r^2', level: 'advanced' },
    { name: 'Chứng minh Diện tích S = πr² bằng bóc vỏ đồng tâm', tex: 'S = \\int_0^R 2\\pi x\\,dx = \\frac{1}{2}(2\\pi R)\\cdot R = \\pi R^2', proofTeX: '\\text{Trải các vòng đồng tâm thành tam giác đáy } 2\\pi R, \\text{ cao } R', level: 'olympiad' },
  ],
  'g5-geo-box-3d': [
    { name: 'Chu vi đáy & Tổng độ dài 12 cạnh Hình hộp', tex: 'P_{\\text{đáy}} = 2(a + b), \\quad L_{12\\text{ cạnh}} = 4(a + b + c)' },
    { name: 'Hình hộp chữ nhật (Sxq, Stp, V)', tex: 'S_{\\text{xq}} = P_{\\text{đáy}}\\cdot c = 2(a+b)c,\\quad S_{\\text{tp}} = 2(ab+bc+ca),\\quad V = abc' },
    { name: 'Hình lập phương (Chu vi đáy, Sxq, Stp, V)', tex: 'P_{\\text{đáy}} = 4a,\\; L_{12} = 12a,\\; S_{\\text{xq}} = 4a^2,\\; S_{\\text{tp}} = 6a^2,\\; V = a^3' },
    { name: 'Đường chéo không gian Hình hộp & Lập phương', tex: 'd_{\\text{hộp}} = \\sqrt{a^2 + b^2 + c^2}, \\quad d_{\\text{lp}} = a\\sqrt{3}', level: 'advanced' },
  ],

  // -------------------- THCS (LỚP 6 - 9) --------------------
  'g6-alg-powers': [
    { name: 'Nhân & Chia cùng cơ số', tex: 'a^m\\cdot a^n = a^{m+n},\\quad a^m : a^n = a^{m-n}\\; (a \\ne 0)' },
    { name: 'Lũy thừa của lũy thừa', tex: '(a^m)^n = a^{m\\cdot n}' },
    { name: 'Lũy thừa của tích & thương', tex: '(ab)^n = a^n b^n,\\quad \\left(\\frac{a}{b}\\right)^n = \\frac{a^n}{b^n}' },
    { name: 'Quy ước mũ 0 và mũ âm', tex: 'a^0 = 1,\\quad a^{-n} = \\frac{1}{a^n}\\quad (a \\ne 0)' },
  ],
  'g6-alg-prime-divisors': [
    { name: 'Phân tích tiêu chuẩn', tex: 'n = p_1^{e_1} p_2^{e_2} \\cdots p_k^{e_k}' },
    { name: 'Hàm đếm số ước dương τ(n)', tex: '\\tau(n) = (e_1 + 1)(e_2 + 1)\\cdots(e_k + 1)' },
    { name: 'Tổng các ước dương σ(n)', tex: '\\sigma(n) = \\prod_{i=1}^{k} \\frac{p_i^{e_i+1} - 1}{p_i - 1}', level: 'olympiad' },
  ],
  'g6-alg-euclid-gcd': [
    { name: 'Thuật toán Euclid', tex: '\\gcd(a, b) = \\gcd(b,\\; a \\bmod b),\\quad \\gcd(a, 0) = |a|' },
    { name: 'Tích ƯCLN và BCNN', tex: '\\gcd(a, b)\\cdot\\lcm(a, b) = |a\\cdot b|' },
    { name: 'Đẳng thức Bézout', tex: '\\exists\\, x, y \\in \\mathbb{Z}:\\; a x + b y = \\gcd(a, b)', level: 'olympiad' },
  ],
  'g6-alg-venn-inc-exc': [
    { name: 'Bù trừ 2 tập hợp', tex: '|A \\cup B| = |A| + |B| - |A \\cap B|' },
    { name: 'Bù trừ 3 tập hợp', tex: '|A\\cup B\\cup C| = |A|+|B|+|C| - |A\\cap B|-|B\\cap C|-|C\\cap A| + |A\\cap B\\cap C|', level: 'advanced' },
    { name: 'Luật De Morgan tập hợp', tex: '\\overline{A \\cup B} = \\overline{A} \\cap \\overline{B},\\quad \\overline{A \\cap B} = \\overline{A} \\cup \\overline{B}' },
  ],
  'g6-alg-fermat-mod': [
    { name: 'Phép toán đồng dư (mod m)', tex: 'a \\equiv b,\\; c \\equiv d \\pmod m \\Rightarrow a \\pm c \\equiv b \\pm d,\\; a c \\equiv b d \\pmod m' },
    { name: 'Định lý nhỏ Fermat', tex: 'a^{p-1} \\equiv 1 \\pmod p\\; (p \\nmid a),\\quad a^p \\equiv a \\pmod p', level: 'olympiad' },
  ],
  'g7-alg-direct-prop': [
    { name: 'Tỉ lệ thuận y = kx', tex: '\\frac{y_1}{x_1} = \\frac{y_2}{x_2} = k,\\quad \\frac{y_1}{y_2} = \\frac{x_1}{x_2}' },
    { name: 'Tính chất dãy tỉ số bằng nhau', tex: '\\frac{a}{b} = \\frac{c}{d} = \\frac{a + c}{b + d} = \\frac{a - c}{b - d}' },
  ],
  'g7-alg-inverse-prop': [
    { name: 'Tỉ lệ nghịch xy = a', tex: 'x_1 y_1 = x_2 y_2 = a,\\quad \\frac{y_1}{y_2} = \\frac{x_2}{x_1}' },
  ],
  'g7-geo-tri-angles': [
    { name: 'Tổng ba góc trong tam giác', tex: '\\widehat{A} + \\widehat{B} + \\widehat{C} = 180\\degree' },
    { name: 'Góc ngoài của tam giác', tex: '\\widehat{ACx} = \\widehat{A} + \\widehat{B}' },
    { name: 'Tam giác vuông & cân', tex: '\\widehat{B} + \\widehat{C} = 90\\degree \\;(\\widehat{A}=90\\degree);\\quad \\widehat{B} = \\widehat{C} = \\frac{180\\degree - \\widehat{A}}{2}' },
  ],
  'g7-geo-tri-ineq': [
    { name: 'Bất đẳng thức tam giác', tex: '|b - c| < a < b + c' },
    { name: 'Quan hệ góc và cạnh đối diện', tex: 'a > b \\iff \\widehat{A} > \\widehat{B}' },
  ],
  'g8-alg-sq-id': [
    { name: 'HĐT 1: Bình phương tổng', tex: '(a + b)^2 = a^2 + 2ab + b^2' },
    { name: 'HĐT 2: Bình phương hiệu', tex: '(a - b)^2 = a^2 - 2ab + b^2' },
    { name: 'Mở rộng bình phương 3 số', tex: '(a + b + c)^2 = a^2 + b^2 + c^2 + 2(ab + bc + ca)' },
    { name: 'Đẳng thức Lagrange / Hoàn thành bình phương', tex: 'a^2 + b^2 + c^2 - ab - bc - ca = \\frac{1}{2}\\big[(a-b)^2+(b-c)^2+(c-a)^2\\big] \\ge 0', level: 'advanced' },
  ],
  'g8-alg-diff-sq': [
    { name: 'Liên hệ (a+b)^2 và (a-b)^2', tex: '(a + b)^2 - (a - b)^2 = 4ab,\\quad (a + b)^2 + (a - b)^2 = 2(a^2 + b^2)' },
    { name: 'Dạng hằng đẳng thức BĐT', tex: '(a + b)^2 \\ge 4ab' },
  ],
  'g8-alg-sq-diff': [
    { name: 'HĐT 3: Hiệu hai bình phương', tex: 'a^2 - b^2 = (a - b)(a + b)' },
    { name: 'Tổng quát hiệu hai lũy thừa n', tex: 'a^n - b^n = (a - b)(a^{n-1} + a^{n-2}b + \\dots + b^{n-1})', level: 'advanced' },
  ],
  'g8-alg-cube-id': [
    { name: 'HĐT 4: Lập phương một tổng', tex: '(a + b)^3 = a^3 + 3a^2 b + 3a b^2 + b^3 = a^3 + b^3 + 3ab(a+b)' },
    { name: 'HĐT 5: Lập phương một hiệu', tex: '(a - b)^3 = a^3 - 3a^2 b + 3a b^2 - b^3 = a^3 - b^3 - 3ab(a-b)' },
    { name: 'Tổng quát 3 biến nâng cao', tex: '(a+b+c)^3 = a^3+b^3+c^3 + 3(a+b)(b+c)(c+a)', level: 'olympiad' },
  ],
  'g8-alg-sum-diff-cubes': [
    { name: 'HĐT 6: Tổng hai lập phương', tex: 'a^3 + b^3 = (a + b)(a^2 - ab + b^2) = (a+b)^3 - 3ab(a+b)' },
    { name: 'HĐT 7: Hiệu hai lập phương', tex: 'a^3 - b^3 = (a - b)(a^2 + ab + b^2) = (a-b)^3 + 3ab(a-b)' },
    { name: 'HĐT Gauss 3 lập phương', tex: 'a^3 + b^3 + c^3 - 3abc = (a+b+c)(a^2+b^2+c^2 - ab - bc - ca)', level: 'olympiad' },
  ],
  'g8-alg-linear-fn': [
    { name: 'Phương trình đường thẳng', tex: 'y = a x + b\\quad (a \\ne 0)' },
    { name: 'Hệ số góc qua 2 điểm', tex: 'a = \\frac{y_2 - y_1}{x_2 - x_1} = \\tan\\alpha' },
    { name: 'Song song & Vuông góc', tex: 'd_1 // d_2 \\iff a_1 = a_2 \\land b_1 \\ne b_2;\\quad d_1 \\perp d_2 \\iff a_1\\cdot a_2 = -1' },
  ],
  'g8-geo-pythagoras': [
    { name: 'Định lý Pythagore thuận & đảo', tex: 'a^2 + b^2 = c^2' },
    { name: 'Đường cao tam giác vuông', tex: 'h = \\frac{a b}{c},\\quad \\frac{1}{h^2} = \\frac{1}{a^2} + \\frac{1}{b^2}' },
    { name: 'Bộ ba Pythagore nguyên thủy', tex: '(m^2 - n^2,\\; 2mn,\\; m^2 + n^2)\\quad (m > n > 0)', level: 'olympiad' },
  ],
  'g8-geo-thales': [
    { name: 'Định lý Thales (MN // BC)', tex: '\\frac{AM}{AB} = \\frac{AN}{AC} = \\frac{MN}{BC},\\quad \\frac{AM}{MB} = \\frac{AN}{NC}' },
    { name: 'Tỉ số chu vi & diện tích đồng dạng (k)', tex: '\\frac{P\'}{P} = k,\\quad \\frac{S\'}{S} = k^2,\\quad \\frac{V\'}{V} = k^3' },
  ],
  'g9-alg-cramer': [
    { name: 'Định thức hệ 2 ẩn', tex: 'D = a_1 b_2 - a_2 b_1,\\quad D_x = c_1 b_2 - c_2 b_1,\\quad D_y = a_1 c_2 - a_2 c_1' },
    { name: 'Công thức nghiệm Cramer', tex: 'x = \\frac{D_x}{D},\\quad y = \\frac{D_y}{D}\\quad (D \\ne 0)' },
    { name: 'Điều kiện vô nghiệm / vô số nghiệm', tex: 'D = 0,\\; D_x^2 + D_y^2 > 0 \\Rightarrow \\text{Vô nghiệm};\\quad D=D_x=D_y=0 \\Rightarrow \\text{Vô số nghiệm}' },
  ],
  'g9-alg-quadratic': [
    { name: 'Công thức nghiệm Delta', tex: '\\Delta = b^2 - 4ac,\\quad x_{1,2} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}' },
    { name: 'Công thức nghiệm thu gọn (b = 2b\')', tex: '\\Delta\' = b\'^2 - ac,\\quad x_{1,2} = \\frac{-b\' \\pm \\sqrt{\\Delta\'}}{a}' },
    { name: 'Hệ thức Viète thuận', tex: 'S = x_1 + x_2 = -\\frac{b}{a},\\quad P = x_1 x_2 = \\frac{c}{a}' },
    { name: 'Lập PT bậc hai khi biết S, P', tex: 'x^2 - S x + P = 0\\quad (S^2 - 4P \\ge 0)' },
    { name: 'Biểu thức đối xứng Viète', tex: 'x_1^2 + x_2^2 = S^2 - 2P;\\quad x_1^3 + x_2^3 = S^3 - 3SP;\\quad |x_1 - x_2| = \\frac{\\sqrt{\\Delta}}{|a|}' },
    { name: 'Nhẩm nghiệm đặc biệt', tex: 'a + b + c = 0 \\Rightarrow x_1 = 1,\\; x_2 = \\frac{c}{a};\\quad a - b + c = 0 \\Rightarrow x_1 = -1,\\; x_2 = -\\frac{c}{a}' },
  ],
  'g9-alg-amgm': [
    { name: 'AM-GM 2 số & 3 số', tex: '\\frac{a + b}{2} \\ge \\sqrt{a b},\\quad \\frac{a + b + c}{3} \\ge \\sqrt[3]{a b c}\\quad (a, b, c \\ge 0)' },
    { name: 'AM-GM n số tổng quát', tex: '\\frac{x_1 + \\dots + x_n}{n} \\ge \\sqrt[n]{x_1\\cdots x_n}', level: 'advanced' },
    { name: 'Chuỗi BĐT trung bình QM ≥ AM ≥ GM ≥ HM', tex: '\\sqrt{\\frac{a^2+b^2}{2}} \\ge \\frac{a+b}{2} \\ge \\sqrt{ab} \\ge \\frac{2}{\\frac{1}{a}+\\frac{1}{b}}', level: 'olympiad' },
  ],
  'g9-alg-cauchy-schwarz': [
    { name: 'Cauchy-Schwarz 2 bộ (n số)', tex: '(a_1^2 + \\dots + a_n^2)(b_1^2 + \\dots + b_n^2) \\ge (a_1 b_1 + \\dots + a_n b_n)^2' },
    { name: 'BĐT Engel / Titu (Cộng mẫu số)', tex: '\\sum_{i=1}^{n}\\frac{x_i^2}{a_i} \\ge \\frac{(x_1 + \\dots + x_n)^2}{a_1 + \\dots + a_n}\\quad (a_i > 0)', level: 'olympiad' },
    { name: 'BĐT Holder 3 dãy', tex: 'a_i,b_i,c_i\\ge0,\\quad (\\sum a_i^3)(\\sum b_i^3)(\\sum c_i^3) \\ge (\\sum a_i b_i c_i)^3', level: 'olympiad' },
  ],
  'g9-geo-trig-right': [
    { name: '4 Hệ thức cạnh & đường cao', tex: 'b^2 = a b\',\\quad h^2 = b\' c\',\\quad a h = b c,\\quad \\frac{1}{h^2} = \\frac{1}{b^2} + \\frac{1}{c^2}' },
    { name: 'Tỉ số lượng giác góc nhọn', tex: '\\sin\\alpha = \\frac{\\text{đối}}{\\text{huyền}},\\; \\cos\\alpha = \\frac{\\text{kề}}{\\text{huyền}},\\; \\tan\\alpha = \\frac{\\text{đối}}{\\text{kề}},\\; \\cot\\alpha = \\frac{\\text{kề}}{\\text{đối}}' },
    { name: 'Bảng góc đặc biệt 30°, 45°, 60°', tex: '\\sin 30\\degree=\\frac{1}{2},\\; \\sin 45\\degree=\\frac{\\sqrt{2}}{2},\\; \\sin 60\\degree=\\frac{\\sqrt{3}}{2}' },
  ],

  // -------------------- THPT & OLYMPIAD (LỚP 10 - 12) --------------------
  'g10-alg-quad-sign': [
    { name: 'Định lý dấu tam thức Δ < 0', tex: '\\Delta < 0 \\Rightarrow a\\cdot f(x) > 0 \\;\\forall x \\in \\mathbb{R}' },
    { name: 'Điều kiện f(x) ≥ 0 mọi x', tex: 'a > 0 \\;\\land\\; \\Delta \\le 0' },
    { name: 'Đỉnh Parabol & Trục đối xứng', tex: 'I\\left(-\\frac{b}{2a};\\; -\\frac{\\Delta}{4a}\\right),\\quad x = -\\frac{b}{2a}' },
  ],
  'g10-alg-cubic-eq': [
    { name: 'Hệ thức Viète bậc ba', tex: 'x_1+x_2+x_3 = -\\frac{b}{a},\\quad \\sum x_1 x_2 = \\frac{c}{a},\\quad x_1 x_2 x_3 = -\\frac{d}{a}' },
    { name: 'Phép khử bậc hai (Cardano)', tex: 'x = t - \\frac{b}{3a} \\Rightarrow t^3 + p t + q = 0' },
    { name: 'Công thức nghiệm Cardano thực (Δ₃ ≥ 0)', tex: 't = \\sqrt[3]{-\\frac{q}{2} + \\sqrt{\\frac{q^2}{4}+\\frac{p^3}{27}}} + \\sqrt[3]{-\\frac{q}{2} - \\sqrt{\\frac{q^2}{4}+\\frac{p^3}{27}}}', level: 'olympiad' },
  ],
  'g10-alg-binomial': [
    { name: 'Khai triển Nhị thức Newton', tex: '(a+b)^n = \\sum_{k=0}^{n} C_n^k a^{n-k} b^k' },
    { name: 'Số hạng tổng quát thứ k + 1', tex: 'T_{k+1} = C_n^k a^{n-k} b^k' },
    { name: 'Tổng tất cả hệ số C(n, k)', tex: '\\sum_{k=0}^{n} C_n^k = 2^n,\\quad \\sum_{k\\text{ chẵn}} C_n^k = \\sum_{k\\text{ lẻ}} C_n^k = 2^{n-1}' },
    { name: 'Đồng nhất thức Vandermonde', tex: '\\sum_{i=0}^{k} C_m^i C_n^{k-i} = C_{m+n}^k', level: 'olympiad' },
  ],
  'g10-alg-comb': [
    { name: 'Hoán vị n phần tử', tex: 'P_n = n!' },
    { name: 'Hoán vị lặp & Hoán vị vòng tròn', tex: 'P_n(k_1,\\dots,k_m) = \\frac{n!}{k_1!\\cdots k_m!};\\quad P_{\\text{tròn}} = (n - 1)!' },
    { name: 'Chỉnh hợp & Tổ hợp', tex: 'A_n^k = \\frac{n!}{(n-k)!},\\quad C_n^k = \\frac{n!}{k!(n-k)!}' },
    { name: 'Công thức Pascal & Hệ thức Hockey-Stick', tex: 'C_n^k = C_{n-1}^{k-1} + C_{n-1}^k;\\quad \\sum_{i=k}^{n} C_i^k = C_{n+1}^{k+1}', level: 'olympiad' },
  ],
  'g10-geo-heron-cosine': [
    { name: 'Định lý Cosin', tex: 'a^2 = b^2 + c^2 - 2bc\\cos A \\iff \\cos A = \\frac{b^2+c^2-a^2}{2bc}' },
    { name: 'Định lý Sin mở rộng', tex: '\\frac{a}{\\sin A} = \\frac{b}{\\sin B} = \\frac{c}{\\sin C} = 2 R' },
    { name: 'Công thức trung tuyến & Heron', tex: 'm_a^2 = \\frac{2(b^2+c^2)-a^2}{4},\\quad S = \\sqrt{p(p-a)(p-b)(p-c)}' },
  ],
  'g10-geo-stewart-median': [
    { name: 'Định lý Stewart tổng quát', tex: 'b^2 m + c^2 n = a(d^2 + m n)' },
    { name: 'Tổng bình phương 3 đường trung tuyến', tex: 'm_a^2 + m_b^2 + m_c^2 = \\frac{3}{4}(a^2 + b^2 + c^2)', level: 'advanced' },
  ],
  'g10-geo-dot-product': [
    { name: 'Tích vô hướng tọa độ & hình học', tex: '\\vec{u}\\cdot\\vec{v} = x_1 x_2 + y_1 y_2 = |\\vec{u}||\\vec{v}|\\cos(\\vec{u},\\vec{v})' },
    { name: 'Điều kiện vuông góc & Hệ thức 4 điểm', tex: '\\vec{u} \\perp \\vec{v} \\iff \\vec{u}\\cdot\\vec{v} = 0;\\quad MA^2 - MB^2 = 2\\vec{AB}\\cdot\\vec{IM}' },
  ],
  'g11-alg-progression': [
    { name: 'Số hạng tổng quát Cấp số cộng (CSC)', tex: 'u_n = u_1 + (n - 1) d,\\quad u_k = \\frac{u_{k-1} + u_{k+1}}{2}' },
    { name: 'Tổng n số hạng đầu CSC', tex: 'S_n = \\frac{(u_1 + u_n) n}{2} = n u_1 + \\frac{n(n-1)}{2} d' },
    { name: 'Số hạng tổng quát Cấp số nhân (CSN)', tex: 'u_n = u_1 \\cdot q^{n - 1},\\quad u_k^2 = u_{k-1}\\cdot u_{k+1}' },
    { name: 'Tổng n số hạng đầu CSN', tex: 'S_n = u_1\\frac{1 - q^n}{1 - q}\\quad (q \\ne 1)' },
    { name: 'Tổng CSN lùi vô hạn', tex: 'S = \\frac{u_1}{1 - q}\\quad (|q| < 1)' },
  ],
  'g11-alg-exp-log': [
    { name: 'Nhân & Chia lũy thừa số thực', tex: 'a^x \\cdot a^y = a^{x+y},\\quad \\frac{a^x}{a^y} = a^{x-y},\\quad (a^x)^y = a^{xy}' },
    { name: 'Căn bậc n và mũ hữu tỉ', tex: '\\sqrt[n]{a^m} = a^{m/n}\\quad (a > 0)' },
    { name: 'Định nghĩa Logarit', tex: '\\log_a b = \\alpha \\iff a^{\\alpha} = b\\quad (0 < a \\ne 1,\\; b > 0)' },
    { name: '4 Giá trị cơ bản Logarit', tex: '\\log_a 1 = 0,\\quad \\log_a a = 1,\\quad \\log_a(a^x) = x,\\quad a^{\\log_a b} = b' },
    { name: 'Logarit của Tích & Thương', tex: '\\log_a(xy) = \\log_a x + \\log_a y,\\quad \\log_a\\left(\\frac{x}{y}\\right) = \\log_a x - \\log_a y' },
    { name: 'Đưa lũy thừa ra ngoài Logarit', tex: '\\log_a(x^{\\alpha}) = \\alpha\\log_a x,\\quad \\log_{a^{\\beta}}(x^{\\alpha}) = \\frac{\\alpha}{\\beta}\\log_a x' },
    { name: 'Công thức Đổi cơ số', tex: '\\log_a b = \\frac{\\log_c b}{\\log_c a} = \\frac{\\ln b}{\\ln a} = \\frac{1}{\\log_b a}' },
    { name: 'Quy tắc dây chuyền Logarit', tex: '\\log_a b \\cdot \\log_b c = \\log_a c,\\quad a^{\\log_c b} = b^{\\log_c a}', level: 'advanced' },
    { name: 'PT & BPT Mũ cơ bản', tex: 'a^{f(x)} > a^{g(x)} \\iff \\begin{cases} f(x) > g(x) & (a > 1) \\\\ f(x) < g(x) & (0 < a < 1) \\end{cases}' },
    { name: 'PT & BPT Logarit cơ bản', tex: '\\log_a f(x) > \\log_a g(x) \\iff \\begin{cases} f(x) > g(x) > 0 & (a > 1) \\\\ 0 < f(x) < g(x) & (0 < a < 1) \\end{cases}' },
    { name: 'Bài toán Lãi kép liên tục & Rời rạc', tex: 'T_n = A(1 + r)^n;\\quad T(t) = A\\cdot e^{r t}' },
    { name: 'Đạo hàm & Nguyên hàm Mũ – Logarit', tex: '(a^x)\' = a^x\\ln a,\\quad (\\log_a x)\' = \\frac{1}{x\\ln a},\\quad \\int a^x\\,dx = \\frac{a^x}{\\ln a} + C' },
  ],
  'g11-alg-jensen': [
    { name: 'Định nghĩa hàm lồi & Jensen tổng quát', tex: 'f\\left(\\sum_{i=1}^n w_i x_i\\right) \\le \\sum_{i=1}^n w_i f(x_i)\\quad (\\sum w_i = 1,\\; f\'\' \\ge 0)', level: 'olympiad' },
    { name: 'BĐT Karamata (trội hơn / majorization)', tex: '(a_1,\\dots,a_n) \\succ (b_1,\\dots,b_n) \\Rightarrow \\sum f(a_i) \\ge \\sum f(b_i)', level: 'olympiad' },
  ],
  'g11-alg-wilson-lte': [
    { name: 'Định lý Wilson', tex: '(p - 1)! \\equiv -1 \\pmod p \\iff p \\text{ nguyên tố}', level: 'olympiad' },
    { name: 'Bổ đề LTE (p lẻ)', tex: 'v_p(x^n - y^n) = v_p(x - y) + v_p(n)\\quad (p \\mid x-y,\\; p \\nmid x, y)', level: 'olympiad' },
    { name: 'Bổ đề LTE tổng lũy thừa lẻ', tex: 'v_p(x^n + y^n) = v_p(x + y) + v_p(n)\\quad (n \\text{ lẻ},\\; p \\mid x+y)', level: 'olympiad' },
    { name: 'Công thức Legendre', tex: 'v_p(n!) = \\sum_{k \\ge 1} \\left\\lfloor\\frac{n}{p^k}\\right\\rfloor', level: 'olympiad' },
  ],
  'g11-alg-catalan': [
    { name: 'Số Catalan thứ n', tex: 'C_n = \\frac{1}{n + 1}\\binom{2n}{n} = \\binom{2n}{n} - \\binom{2n}{n+1}' },
    { name: 'Hệ thức truy hồi Catalan', tex: 'C_{n+1} = \\sum_{i=0}^{n} C_i C_{n-i} = \\frac{2(2n+1)}{n+2}C_n', level: 'olympiad' },
  ],
  'g11-geo-euler-poly': [
    { name: 'Công thức Euler khối đa diện lồi', tex: 'V - E + F = 2' },
    { name: '5 Khối đa diện đều Platon', tex: '\\text{Tứ diện (3;3), Lập phương (4;3), Bát diện (3;4), Thập nhị (5;3), Nhị thập (3;5)}' },
  ],
  'g12-alg-bayes': [
    { name: 'Xác suất có điều kiện', tex: 'P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)}\\quad (P(B) > 0)' },
    { name: 'Công thức Xác suất toàn phần', tex: 'P(B) = \\sum_{i=1}^{n} P(A_i)\\,P(B \\mid A_i)' },
    { name: 'Công thức Bayes chuẩn', tex: 'P(A_k \\mid B) = \\frac{P(A_k)\\,P(B \\mid A_k)}{\\sum_{i=1}^{n} P(A_i)\\,P(B \\mid A_i)}' },
    { name: 'Kỳ vọng & Phương sai biến rời rạc', tex: 'E[X] = \\sum x_i p_i,\\quad \\text{Var}(X) = E[X^2] - (E[X])^2', level: 'advanced' },
  ],
  'g12-alg-de-moivre': [
    { name: 'Dạng đại số & Số phức liên hợp', tex: 'z = a + bi\\; (i^2 = -1),\\quad \\overline{z} = a - bi,\\quad z\\cdot\\overline{z} = |z|^2 = a^2 + b^2' },
    { name: 'Môđun & Khoảng cách 2 điểm phức', tex: '|z| = \\sqrt{a^2 + b^2},\\quad |z_1 - z_2| = M_1 M_2' },
    { name: 'Phép chia 2 số phức', tex: '\\frac{z_1}{z_2} = \\frac{z_1\\cdot\\overline{z_2}}{|z_2|^2},\\quad \\left|\\frac{z_1}{z_2}\\right| = \\frac{|z_1|}{|z_2|}' },
    { name: 'Bất đẳng thức Môđun (Tam giác)', tex: '||z_1| - |z_2|| \\le |z_1 \\pm z_2| \\le |z_1| + |z_2|' },
    { name: 'Dạng lượng giác & Nhân–Chia góc', tex: 'z = r(\\cos\\varphi + i\\sin\\varphi),\\quad \\arg(z_1 z_2) = \\varphi_1 + \\varphi_2' },
    { name: 'Công thức Euler số phức', tex: 'e^{i\\varphi} = \\cos\\varphi + i\\sin\\varphi,\\quad e^{i\\pi} + 1 = 0', level: 'advanced' },
    { name: 'Công thức De Moivre bậc n', tex: 'z^n = r^n(\\cos n\\varphi + i\\sin n\\varphi)' },
    { name: 'n Căn bậc n của số phức', tex: 'w_k = \\sqrt[n]{r}\\left[\\cos\\frac{\\varphi + k2\\pi}{n} + i\\sin\\frac{\\varphi + k2\\pi}{n}\\right]\\; (k = 0,\\dots,n-1)', level: 'advanced' },
    { name: 'Nghiệm phức PT bậc hai Δ < 0', tex: 'z_{1,2} = \\frac{-b \\pm i\\sqrt{|\\Delta|}}{2a}\\quad (|z_1| = |z_2| = \\sqrt{\\frac{c}{a}})' },
    { name: 'Quỹ tích đường tròn |z - z0| = R', tex: '|z - z_0| = R \\iff (x - a)^2 + (y - b)^2 = R^2' },
    { name: 'Quỹ tích đường trung trực |z - z1| = |z - z2|', tex: '|z - z_1| = |z - z_2| \\iff M\\text{ thuộc trung trực } AB' },
    { name: 'Quỹ tích Elip |z - c| + |z + c| = 2a', tex: '|z - z_1| + |z - z_2| = 2a > |z_1 - z_2| \\iff M\\text{ thuộc Elip}' },
    { name: 'Cực trị môđun (phép quay vector)', tex: '|z_1 + z_2|^2 + |z_1 - z_2|^2 = 2(|z_1|^2 + |z_2|^2)', level: 'olympiad' },
  ],
};

import {companions} from './labCompanions';

export function getLessonFormulaSheet(lesson: MathLessonItem): MathFormulaEntry[] {
  const inline = lesson.formulaSheet || [];
  const mapped = LESSON_FORMULA_SHEETS[lesson.id] || [];
  const extra = EXTRA_LESSON_FORMULA_COMPENDIUM[lesson.id] || [];
  const additions = moreFormulas[lesson.id] ?? [];
  const worked = companions[lesson.id] ?? [];
  if (!inline.length && !extra.length && !additions.length && !worked.length) return mapped;
  return [...inline, ...mapped, ...extra, ...additions, ...worked];
}

export function getLessonFormulaCount(lesson: MathLessonItem): number {
  return 1 + getLessonFormulaSheet(lesson).length;
}

export function getTotalFormulaCount(lessons: MathLessonItem[]): number {
  let total = 0;
  for (const lesson of lessons) {
    total += getLessonFormulaCount(lesson);
  }
  return total;
}
