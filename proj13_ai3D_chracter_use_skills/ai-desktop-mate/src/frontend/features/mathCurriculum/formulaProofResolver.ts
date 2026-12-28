import { theoremProofs, type ProofSet } from './theoremProofs';
import { proofChecks } from './proofChecks';
import { specificReasoning } from './specificReasoning';
import { extendedProofs } from './olympiadProofs';
import { discreteRow, proofFor } from './discreteModels';
import { foundationProofs } from './foundationProofs';
import { polynomialProof } from './formulaAlgebra';
import type { MathFormulaEntry, MathLessonItem } from './types';

export interface ResolvedFormulaProof extends ProofSet {
  guide?: boolean;
  outline?: boolean;

  qedTeX: string;
}

export function resolveSubFormulaProof(lesson:MathLessonItem,entry:MathFormulaEntry):ResolvedFormulaProof {
  const proof=baseProof(lesson,entry);
  const check=proofChecks[lesson.id+'|'+entry.name];
  return check ? {...proof,steps:[...proof.steps,check]} : proof;
}

function baseProof(
  lesson: MathLessonItem,
  entry: MathFormulaEntry
): ResolvedFormulaProof {
  const key=lesson.id+'|'+entry.name;
  const full=entry.solution??theoremProofs[key];
  if(full)return {...full,qedTeX:entry.tex};
  const dedicated=specificReasoning[key];
  if(dedicated){
    const outline=dedicated.startsWith('?');
    const steps=dedicated.slice(outline?1:0).split(/(?<=\.)\|/);
    return {outline,method:(outline?'Lược đồ · ':'Lập luận · ')+entry.name,steps,qedTeX:entry.tex};
  }
  if(entry.derivation)return {method:entry.name,steps:entry.derivation,qedTeX:entry.tex};
  const extended=extendedProofs[lesson.id+'|'+entry.name];
  if(extended)return {...extended,qedTeX:entry.tex};
  const foundation=proofFor(lesson.id,entry.name,entry.tex)??foundationProofs[lesson.id+'|'+entry.name]??discreteRow(lesson.grade,entry.name)?.[5];
  if(foundation) return {

    method:entry.name,
    steps:foundation.split(/(?<=\.)\s+/u),qedTeX:entry.tex,
  };
  const proof = polynomialProof(entry.tex);
  if (proof && !entry.proofTeX) return proof;
  const nameLow = entry.name.toLowerCase();
  const texLow = entry.tex.toLowerCase();
  const hay = `${nameLow} ${texLow}`;
  const isCalcLesson =
    lesson.id.includes('calc') ||
    lesson.id.includes('deriv') ||
    lesson.id.includes('integral') ||
    lesson.id.includes('antideriv') ||
    lesson.id.includes('revolution') ||
    lesson.id.includes('diff-eq');

  // 1. Explicit hand-written proofTeX always takes highest priority.
  if (entry.proofTeX) {
    return {
      method: `Chứng minh trực tiếp cho: ${entry.name}`,
      steps: [
        `Xuất phát từ bản chất hình học / đại số: $${entry.proofTeX}$`,
        entry.note
          ? `Lưu ý điều kiện & nhận xét: ${entry.note}`
          : `Mô hình giúp thử từng trường hợp. Kết luận tổng quát phụ thuộc vào lập luận ở trên.`,
      ],
      qedTeX: entry.tex,
    };
  }

  // 1.4. BESPOKE PROOFS FOR EXTENDED ALGEBRAIC IDENTITIES (3-VAR, 4AB, CUBES, SOPHIE GERMAIN)
  if (texLow.replace(/\s+/g, '').includes('(a+b+c)^2=')) {
    return {
      method: 'Nhóm nhị thức ((a + b) + c)² & Kiểm chứng 9 mảnh vuông 3×3',
      steps: [
        'Xem $(a + b)$ như một số hạng rồi áp dụng HĐT 1 hai lần: $((a+b)+c)^2 = (a+b)^2 + 2(a+b)c + c^2 = a^2 + 2ab + b^2 + 2ac + 2bc + c^2$.',
        'Trực quan 2D trên khung 3×3 bên phải: hình vuông cạnh $(a+b+c)$ tách thành $3$ ô vuông đường chéo $a^2, b^2, c^2$ và $3$ cặp hình chữ nhật đối xứng $2ab, 2bc, 2ca$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (texLow.replace(/\s+/g, '').includes('a^3+b^3+c^3-3abc') || texLow.replace(/\s+/g, '').includes('a^3+b^3+c^3=3abc')) {
    return {
      method: 'Biến đổi a³ + b³ = (a + b)³ - 3ab(a + b) và đặt nhân tử chung (a + b + c)',
      steps: [
        'Thay $a^3 + b^3 = (a+b)^3 - 3ab(a+b)$: $VT = [(a+b)^3 + c^3] - 3ab(a+b+c) = (a+b+c)[(a+b)^2 - (a+b)c + c^2 - 3ab]$.',
        'Rút gọn ngoặc vuông thành $a^2 + b^2 + c^2 - ab - bc - ca = \\frac{1}{2}[(a-b)^2+(b-c)^2+(c-a)^2]$. Do đó $a^3+b^3+c^3 = 3abc \\iff a+b+c = 0 \\lor a = b = c$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (texLow.replace(/\s+/g, '').includes('a^2+b^2+c^2-ab-bc-ca') || (nameLow.includes('lagrange') && nameLow.includes('hoàn thành bình phương'))) {
    return {
      method: 'Nhân đôi hai vế và ghép thành tổng 3 bình phương không âm',
      steps: [
        'Nhân cả biểu thức với $2$ rồi tách từng bình phương: $2(a^2+b^2+c^2-ab-bc-ca) = (a^2-2ab+b^2) + (b^2-2bc+c^2) + (c^2-2ca+a^2)$.',
        'Thu gọn từng nhóm thành $(a-b)^2 + (b-c)^2 + (c-a)^2 \\ge 0$, chia lại cho $2$ suy ra đpcm (dấu bằng đạt khi và chỉ khi $a = b = c$).',
      ],
      qedTeX: entry.tex,
    };
  }
  if (texLow.replace(/\s+/g, '').includes('4ab') || (texLow.replace(/\s+/g, '').includes('(a+b)^2') && texLow.replace(/\s+/g, '').includes('(a-b)^2'))) {
    return {
      method: 'Cộng / Trừ vế theo vế hai khai triển HĐT 1 & HĐT 2 kết hợp khung 4 HCN',
      steps: [
        'Ta có $(a+b)^2 = a^2 + 2ab + b^2$ và $(a-b)^2 = a^2 - 2ab + b^2$. Trừ vế theo vế khử $a^2, b^2$ thu ngay $(a+b)^2 - (a-b)^2 = 4ab \\implies (a+b)^2 = 4ab + (a-b)^2 \\ge 4ab$.',
        'Cộng vế theo vế khử $\\pm 2ab$ thu ngay $(a+b)^2 + (a-b)^2 = 2(a^2 + b^2)$. Trực quan 2D: 4 HCN $ab$ xếp chong chóng ôm gọn lõi $(a-b)^2$ bên trong $(a+b)^2$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('hđt 6') || nameLow.includes('tổng hai lập phương')) {
    return {
      method: 'Nhân phân phối khử hạng tử chéo & So sánh thể tích 3D',
      steps: [
        'Khai triển vế phải: $(a+b)(a^2-ab+b^2) = a^3 - a^2b + ab^2 + a^2b - ab^2 + b^3 = a^3 + b^3$ (các cặp $\\pm a^2b, \\pm ab^2$ tự triệt tiêu).',
        'Hoặc rút từ HĐT 4: $(a+b)^3 = a^3 + b^3 + 3ab(a+b) \\implies a^3 + b^3 = (a+b)^3 - 3ab(a+b) = (a+b)[(a+b)^2 - 3ab] = (a+b)(a^2-ab+b^2)$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('sophie germain') || texLow.replace(/\s+/g, '').includes('a^4+4b^4') || texLow.replace(/\s+/g, '').includes('x^4+4y^4')) {
    return {
      method: 'Thêm bớt hạng tử trung gian 4a²b² để xuất hiện Hiệu hai bình phương',
      steps: [
        'Thêm và bớt $4a^2b^2$: $a^4 + 4b^4 = (a^4 + 4a^2b^2 + 4b^4) - 4a^2b^2 = (a^2 + 2b^2)^2 - (2ab)^2$.',
        'Áp dụng HĐT 3 $X^2 - Y^2 = (X - Y)(X + Y)$ thu ngay $(a^2 + 2b^2 - 2ab)(a^2 + 2b^2 + 2ab)$.',
      ],
      qedTeX: entry.tex,
    };
  }

  // =========================================================================
  // 1.5. BESPOKE VISUAL PROOFS, THPT QG & STEM/AI SPECIALIZED DERIVATIONS
  // =========================================================================
  if (
    (nameLow.includes('tổng bình phương') && !nameLow.includes('fermat') && !nameLow.includes('lagrange')) ||
    texLow.includes('\\sum_{k=1}^{n} k^2')
  ) {
    return {
      method: 'Chứng minh Trực quan 3D: Ghép 3 tháp bậc thang (nhân đôi thành 6 tháp)',
      steps: [
        'Mỗi tháp bậc thang $n$ tầng có thể tích đúng bằng $P_n = 1^2 + 2^2 + \\cdots + n^2$. Xoay và lồng khít $3$ tháp giống hệt nhau tạo khối hộp đáy $n \\times (n+1)$ có chiều cao trung bình $(n + \\frac{1}{2})$.',
        'Nhân đôi thành $6$ tháp ta được khối hộp chữ nhật đặc hoàn hảo $n(n+1)(2n+1)$, chia hai vế cho $6$ thu được $\\sum_{k=1}^n k^2 = \\frac{n(n+1)(2n+1)}{6}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('tổng lập phương') || nameLow.includes('nicomachus') || texLow.includes('\\sum_{k=1}^{n} k^3')) {
    return {
      method: 'Chứng minh Trực quan 2D (Định lý Nicomachus): Xếp vuông theo dải chữ L',
      steps: [
        'Xét hình vuông cạnh $T_n = 1 + 2 + \\cdots + n = \\frac{n(n+1)}{2}$. Khi mở rộng cạnh từ $T_{k-1}$ lên $T_k = T_{k-1} + k$, diện tích dải chữ L tăng thêm là $T_k^2 - T_{k-1}^2 = (T_k - T_{k-1})(T_k + T_{k-1}) = k\\cdot k^2 = k^3$.',
        'Cộng dồn từ $k = 1$ đến $n$ (tổng sai phân rút gọn) thu ngay $\\sum_{k=1}^n k^3 = T_n^2 = \\left(\\frac{n(n+1)}{2}\\right)^2$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('1/2 + 1/4') || nameLow.includes('1/4 + 1/16') || nameLow.includes('lùi vô hạn')) {
    return {
      method: 'Chia hình vuông đơn vị vô hạn lần & Giới hạn tổng CSN (|q| < 1)',
      steps: [
        'Từ công thức tổng hữu hạn $S_n = u_1\\frac{1 - q^n}{1 - q}$, vì $|q| < 1$ nên $\\lim_{n \\to \\infty} q^n = 0$, suy ra tổng vô hạn hội tụ về $S = \\frac{u_1}{1 - q}$.',
        'Trực quan 2D: với $q = 1/2$, mỗi bước chia đôi phần còn lại của hình vuông $1\\times 1$ cho tổng $= 1$; với $q = 1/4$, ba chuỗi đồng dạng lấp kín hình vuông đơn vị nên mỗi chuỗi có tổng $= 1/3$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('telescoping') || nameLow.includes('tổng sai phân') || nameLow.includes('faulhaber')) {
    return {
      method: 'Phương pháp sai phân rút gọn (Telescoping Sum)',
      steps: [
        'Biểu diễn số hạng tổng quát dưới dạng hiệu liên tiếp $u_k = g(k) - g(k+1)$ (hoặc khai triển $(k+1)^{m+1} - k^{m+1}$ theo nhị thức Newton).',
        'Khi cộng từ $k = 1$ đến $n$, toàn bộ các số hạng trung gian tự triệt tiêu nhau, chỉ còn lại biên đầu và biên cuối.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (
    nameLow.includes('cavalieri') ||
    nameLow.includes('archimedes nón : cầu : trụ') ||
    nameLow.includes('chỏm cầu') ||
    (lesson.id === 'g12-geo-sphere-cavalieri' && (nameLow.includes('hình cầu') || nameLow.includes('mặt cầu')))
  ) {
    return {
      method: 'Nguyên lý Cavalieri 3D: Đối chiếu Bán cầu với Khối trụ khoét Nón',
      steps: [
        'Ở cùng độ cao $h \\in [0, R]$, đĩa cắt bán cầu có diện tích $\\pi(R^2 - h^2)$ (Pythagore), bằng tuyệt đối diện tích hình vành khăn $\\pi R^2 - \\pi h^2$ của khối trụ khoét nón ngược.',
        'Theo nguyên lý Cavalieri, $V_{\\text{bán cầu}} = V_{\\text{trụ}} - V_{\\text{nón}} = \\pi R^3 - \\frac{1}{3}\\pi R^3 = \\frac{2}{3}\\pi R^3 \\implies V_{\\text{cầu}} = \\frac{4}{3}\\pi R^3$, và đạo hàm theo $R$ cho $S_{\\text{cầu}} = 4\\pi R^2$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (lesson.id === 'g12-calc-function-graphs-complete') {
    return {
      method: 'Khảo sát đạo hàm cấp 1, cấp 2 và phép chia đa thức (THPT QG)',
      steps: [
        'Tính đạo hàm $y\'$ và giải phương trình $y\' = 0$ để tìm điều kiện tồn tại cực trị ($b^2 - 3ac > 0$ cho bậc 3; $ab < 0$ cho trùng phương bậc 4; $ad - bc \\ne 0$ cho nhất biến).',
        'Dùng phần dư phép chia $y(x)$ cho $y\'(x)$ để lập phương trình đường thẳng qua 2 cực trị bậc 3, hoặc tính tọa độ 3 đỉnh $A, B, C$ và tích vô hướng $\\vec{AB}\\cdot\\vec{AC} = 0$ để suy ra $8a + b^3 = 0$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (lesson.id === 'g12-alg-exp-log-advanced') {
    return {
      method: 'Tính đơn điệu ngặt của hàm đặc trưng & BĐT tiếp tuyến của hàm lồi',
      steps: [
        'Xét dấu đạo hàm $f\'(t)$ trên tập xác định $D$: nếu $f\'(t) > 0$ (hoặc $< 0$) với mọi $t \\in D$ thì $f$ đơn ánh ngặt, do đó $f(u) = f(v) \\iff u = v$.',
        'Với bất đẳng thức $e^x \\ge x + 1$, xét $g(x) = e^x - x - 1$ có $g\'\'(x) = e^x > 0$ và cực tiểu duy nhất $g(0) = 0$; đổi biến $x = \\ln t$ thu ngay $\\ln t \\le t - 1$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (lesson.id === 'g11-geo-space-dist-classic') {
    return {
      method: 'Hình học Không gian Cổ điển: Tam diện vuông, Đổi điểm & Hình chiếu',
      steps: [
        'Quy đổi bài toán về chân đường cao nhờ định lý Thales không gian $\\frac{d(M,(\\alpha))}{d(N,(\\alpha))} = \\frac{MI}{NI}$, rồi dựng hệ 3 nét kẻ vuông góc cho tam giác vuông chứa chân đường cao.',
        'Với góc nhị diện và tỉ số thể tích: chiếu từng tam giác mặt bên xuống đáy cho $S_{\\text{hc}} = S\\cos\\varphi$, hoặc chia đa diện thành các tứ diện chung đỉnh để áp dụng định lý Simson.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (lesson.id === 'stem-linalg-eigen-svd' || nameLow.includes('trị riêng') || nameLow.includes('cayley – hamilton')) {
    return {
      method: 'Đại số Tuyến tính: Đa thức đặc trưng, Không gian riêng & Phân tích Phổ',
      steps: [
        'Phương trình $Av = \\lambda v \\iff (A - \\lambda I)v = 0$ có nghiệm $v \\ne \\vec{0}$ khi và chỉ khi $\\det(A - \\lambda I) = 0$; hệ thức Vi-ét cho ngay $\\tr(A) = \\sum\\lambda_i$ và $\\det(A) = \\prod\\lambda_i$.',
        'Khi gom $n$ vectơ riêng độc lập vào ma trận $P$ ta được $AP = PD \\implies A = PDP^{-1}$; với ma trận chữ nhật, chéo hóa ma trận đối xứng nửa xác định dương $A^T A = V\\Sigma^2 V^T$ cho ngay phân tích SVD $A = U\\Sigma V^T$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (lesson.id === 'stem-calc-multivar-grad' || nameLow.includes('gradient') || nameLow.includes('hessian') || nameLow.includes('nhân tử lagrange')) {
    return {
      method: 'Giải tích Đa biến: Khai triển Taylor, BĐT Cauchy-Schwarz & Tối ưu Lồi',
      steps: [
        'Theo khai triển Taylor bậc 1, đạo hàm theo hướng đơn vị $u$ là $D_u f = \\nabla f \\cdot u = \\|\\nabla f\\|\\cos\\theta$, đạt cực đại theo hướng $+\\nabla f$ và cực tiểu theo hướng $-\\nabla f$.',
        'Tại điểm dừng $\\nabla f = 0$, dấu của dạng toàn phương bậc 2 $\\frac{1}{2}h^T H_f h$ quyết định cực tiểu ($D>0, f_{xx}>0$) hay yên ngựa ($D<0$); với ràng buộc $g=0$, tiếp xúc hai đường đồng mức cho $\\nabla f = \\lambda\\nabla g$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (lesson.id === 'stem-prob-info-theory' || nameLow.includes('entropy') || nameLow.includes('phân kỳ kl')) {
    return {
      method: 'Lý thuyết Thông tin & Bất đẳng thức Gibbs / Jensen',
      steps: [
        'Áp dụng bất đẳng thức tiếp tuyến $\\ln x \\le x - 1$ (dấu = khi $x=1$) cho $x = q_i / p_i$: $-D_{\\text{KL}}(p\\|q) = \\sum p_i \\ln\\frac{q_i}{p_i} \\le \\sum q_i - \\sum p_i = 0 \\implies D_{\\text{KL}}(p\\|q) \\ge 0$.',
        'Từ đó $H(p,q) = H(p) + D_{\\text{KL}}(p\\|q) \\ge H(p)$ và $H(X) \\le \\log_2 n$; với phân phối Poisson, lấy giới hạn $n \\to \\infty, np = \\lambda$ của Nhị thức $\\binom{n}{k}p^k(1-p)^{n-k} \\to \\frac{\\lambda^k e^{-\\lambda}}{k!}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (
    lesson.id === 'imo-nt-fibonacci-fermat' ||
    nameLow.includes('binet') ||
    nameLow.includes('cassini') ||
    nameLow.includes('zeckendorf') ||
    nameLow.includes('brahmagupta') ||
    nameLow.includes('tổng hai bình phương') ||
    nameLow.includes('tổng bốn bình phương')
  ) {
    return {
      method: 'Ma trận Fibonacci Q^n, Nghiệm phương trình đặc trưng & Đồng dư Số học',
      steps: [
        'Với dãy Fibonacci–Lucas: phương trình đặc trưng $x^2 - x - 1 = 0$ có hai nghiệm $\\varphi, \\psi$ suy ra công thức Binet $F_n = \\frac{\\varphi^n-\\psi^n}{\\sqrt{5}}$; còn lấy định thức hai vế của $Q^n$ cho ngay đẳng thức Cassini $(-1)^n$.',
        'Với tổng bình phương: hằng đẳng thức Brahmagupta–Fibonacci nhân hai chuẩn số phức $|a+bi|^2|c+di|^2 = |(a+bi)(c+di)|^2$; với $p = 4k+1$, định lý Wilson cho $x^2 \\equiv -1 \\pmod p$ và bổ đề Thue (Dirichlet) kết luận $p = a^2 + b^2$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('định lý pick')) {
    return {
      method: 'Tam giác hóa sơ cấp (S = 1/2) kết hợp Công thức Euler V - E + F = 2',
      steps: [
        'Chia đa giác lưới thành $F$ tam giác lưới sơ cấp không chứa thêm điểm lưới nào (mỗi tam giác sơ cấp có diện tích đúng bằng $1/2$).',
        'Đếm cạnh $2E = 3F + B$ và đỉnh $V = I + B$, thế vào công thức Euler $V - E + (F + 1) = 2$ thu được $F = 2I + B - 2 \\implies S = \\frac{F}{2} = I + \\frac{B}{2} - 1$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (lesson.id === 'g10-alg-linear-prog' || nameLow.includes('quy hoạch tuyến tính')) {
    return {
      method: 'Tính lồi của đa giác miền nghiệm & Quét đường đồng mức song song',
      steps: [
        'Mọi điểm $M(x;y)$ thuộc đa giác lồi $\\Omega$ đều biểu diễn được thành tổ hợp lồi $M = \\sum t_k M_k$ ($t_k \\ge 0, \\sum t_k = 1$) của các đỉnh $M_k$.',
        'Do hàm mục tiêu $F(x,y) = c_1 x + c_2 y$ tuyến tính nên $F(M) = \\sum t_k F(M_k)$, suy ra $\\min_k F(M_k) \\le F(M) \\le \\max_k F(M_k)$ — cực trị luôn đạt tại đỉnh!',
      ],
      qedTeX: entry.tex,
    };
  }

  if (nameLow.includes('fourier') || nameLow.includes('epicycle')) {
    return {
      method: 'Tính trực giao hệ hàm lượng giác trên [-π, π] (Hệ số Fourier)',
      steps: [
        'Sử dụng tính trực giao $\\int_{-\\pi}^{\\pi} \\sin(mx)\\sin(nx)\\,dx = \\pi\\delta_{mn}$: nhân hai vế khai triển $f(x) = \\sum b_k \\sin(kx)$ với $\\sin(nx)$ rồi lấy tích phân trên $[-\\pi, \\pi]$.',
        'Với sóng vuông lẻ $f(x) = 1$ trên $(0, \\pi)$: $b_k = \\frac{2}{\\pi}\\int_0^{\\pi} \\sin(kx)\\,dx = \\frac{2}{k\\pi}(1 - (-1)^k)$, triệt tiêu với $k$ chẵn và bằng $\\frac{4}{k\\pi}$ với $k$ lẻ!',
      ],
      qedTeX: entry.tex,
    };
  }
  // Dedicated per-formula proofs for Classic Inequalities (replaces broad generic bucket)
  if (nameLow.includes('nesbitt')) {
    return {
      method: 'Cộng 3 vào hai vế kết hợp BĐT Cauchy-Schwarz dạng Engel (Titu)',
      steps: [
        'Cộng $3 = 1 + 1 + 1$ vào vế trái: $\\sum \\frac{a}{b+c} + 3 = (a+b+c)\\left(\\frac{1}{b+c} + \\frac{1}{c+a} + \\frac{1}{a+b}\\right)$.',
        'Áp dụng Cauchy-Schwarz: $\\sum \\frac{1}{b+c} \\ge \\frac{(1+1+1)^2}{2(a+b+c)} = \\frac{9}{2(a+b+c)}$, suy ra $VT + 3 \\ge \\frac{9}{2} \\implies VT \\ge \\frac{3}{2}$ (dấu = khi $a=b=c$).',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('bernoulli') && (hay.includes('(1+x)^n') || hay.includes('(1 + x)^n') || nameLow.includes('bđt bernoulli'))) {
    return {
      method: 'Quy nạp toán học theo n ∈ ℕ* (hoặc xét đạo hàm hàm lồi trên (-1, +∞))',
      steps: [
        'Với $n = 1$: $(1+x)^1 = 1 + 1\\cdot x$ (đúng). Giả sử $(1+x)^k \\ge 1 + kx$ với $x \\ge -1$, nhân hai vế với $(1+x) \\ge 0$.',
        'Ta được $(1+x)^{k+1} \\ge (1+kx)(1+x) = 1 + (k+1)x + kx^2 \\ge 1 + (k+1)x$ vì $kx^2 \\ge 0$ (đpcm).',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('chebyshev')) {
    return {
      method: 'Khai triển tổng đôi đối xứng ∑(a_i - a_j)(b_i - b_j)',
      steps: [
        'Vì hai dãy cùng chiều đơn điệu nên $(a_i - a_j)(b_i - b_j) \\ge 0$ với mọi $1 \\le i, j \\le n$.',
        'Cộng trên mọi cặp $(i, j)$: $0 \\le \\sum_{i,j}(a_i - a_j)(b_i - b_j) = 2n\\sum a_i b_i - 2(\\sum a_i)(\\sum b_i)$, chia $2n^2$ thu ngay ĐPCM.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('minkowski')) {
    return {
      method: 'Bình phương hai vế & Áp dụng BĐT Cauchy-Schwarz (hoặc Hölder cho bậc p)',
      steps: [
        'Với bậc $2$: bình phương hai vế rồi rút gọn các bình phương, bất đẳng thức tương đương $\\sum a_i b_i \\le \\sqrt{\\sum a_i^2}\\sqrt{\\sum b_i^2}$ (đúng theo Cauchy-Schwarz).',
        'Với bậc $p \\ge 1$ tổng quát: tách $\\sum (a_i+b_i)^p = \\sum a_i(a_i+b_i)^{p-1} + \\sum b_i(a_i+b_i)^{p-1}$ rồi áp dụng BĐT Hölder cho từng tổng.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('young') && (hay.includes('ab') || hay.includes('\\frac{a^p}{p}'))) {
    return {
      method: 'Tính lõm của hàm logarit tự nhiên f(t) = ln t (BĐT Jensen)',
      steps: [
        'Vì $\\frac{1}{p} + \\frac{1}{q} = 1$ và hàm $\\ln(t)$ lõm chặt trên $(0, +\\infty)$ ($(\\ln t)\'\' = -1/t^2 < 0$), ta có $\\ln\\left(\\frac{a^p}{p} + \\frac{b^q}{q}\\right) \\ge \\frac{1}{p}\\ln(a^p) + \\frac{1}{q}\\ln(b^q) = \\ln(ab)$.',
        'Lấy hàm mũ $e^{(\\cdot)}$ đồng biến hai vế thu ngay $ab \\le \\frac{a^p}{p} + \\frac{b^q}{q}$ (dấu = khi $a^p = b^q$).',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('hölder') || nameLow.includes('holder')) {
    return {
      method: 'Chuẩn hóa theo chuẩn L_p, L_q & Áp dụng BĐT Young từng số hạng',
      steps: [
        'Đặt $A = (\\sum a_i^p)^{1/p}, B = (\\sum b_i^q)^{1/q}$ và chuẩn hóa $u_i = a_i/A, v_i = b_i/B$ sao cho $\\sum u_i^p = \\sum v_i^q = 1$.',
        'Áp dụng BĐT Young cho từng cặp: $u_i v_i \\le \\frac{u_i^p}{p} + \\frac{v_i^q}{q}$. Cộng theo $i$ thu được $\\sum u_i v_i \\le \\frac{1}{p} + \\frac{1}{q} = 1$, nhân trả $AB$ ra ĐPCM.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('schur')) {
    return {
      method: 'Giả sử thứ tự a ≥ b ≥ c ≥ 0 và ghép nhóm hai hạng tử không âm',
      steps: [
        'Không mất tổng quát giả sử $a \\ge b \\ge c \\ge 0$, nhóm hai số hạng đầu: $a^r(a-b)(a-c) + b^r(b-a)(b-c) = (a-b)[a^r(a-c) - b^r(b-c)]$.',
        'Vì $a \\ge b \\ge c \\ge 0$ nên $a^r(a-c) \\ge b^r(b-c)$ và số hạng thứ ba $c^r(c-a)(c-b) = c^r(a-c)(b-c) \\ge 0$, suy ra tổng luôn không âm.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('bunyakovsky') || nameLow.includes('cauchy-schwarz') || nameLow.includes('cauchy - schwarz')) {
    return {
      method: 'Xét tam thức bậc hai không âm P(t) = ∑(a_i t - b_i)² ≥ 0',
      steps: [
        'Với mọi $t \\in \\mathbb{R}$, tổng bình phương $P(t) = \\sum_{i=1}^n (a_i t - b_i)^2 = (\\sum a_i^2)t^2 - 2(\\sum a_i b_i)t + (\\sum b_i^2) \\ge 0$.',
        'Một tam thức bậc hai luôn không âm phải có biệt thức thu gọn $\\Delta\' = (\\sum a_i b_i)^2 - (\\sum a_i^2)(\\sum b_i^2) \\le 0$ (dấu = khi $a_i/b_i = \\text{const}$).',
      ],
      qedTeX: entry.tex,
    };
  }
  // Dedicated per-formula proofs for specific Antiderivatives
  if (isCalcLesson && (hay.includes('\\int') || nameLow.includes('nguyên hàm'))) {
    if (hay.includes('\\ln|x|') || hay.includes('\\ln |x|') || hay.includes('\\frac{dx}{x}') || hay.includes('\\frac{1}{x}')) {
      return {
        method: 'Kiểm chứng đạo hàm trên cả hai miền x > 0 và x < 0',
        steps: [
          'Với $x > 0$: $(\\ln|x|)\' = (\\ln x)\' = \\frac{1}{x}$. Với $x < 0$: $(\\ln|x|)\' = (\\ln(-x))\' = \\frac{-1}{-x} = \\frac{1}{x}$.',
          'Gộp hai nhánh trên toàn miền $\\mathbb{R}\\setminus\\{0\\}$ thu được $\\int \\frac{dx}{x} = \\ln|x| + C$.',
        ],
        qedTeX: entry.tex,
      };
    }
    if (hay.includes('\\arctan') || hay.includes('x^2 + a^2') || hay.includes('x^2+a^2')) {
      return {
        method: 'Đổi biến lượng giác x = a tan t (hoặc đạo hàm ngược hàm arctan)',
        steps: [
          'Đặt $x = a\\tan t \\implies dx = \\frac{a\\,dt}{\\cos^2 t}$ và $x^2 + a^2 = a^2(1 + \\tan^2 t) = \\frac{a^2}{\\cos^2 t}$.',
          'Rút gọn tích phân thành $\\int \\frac{1}{a}\\,dt = \\frac{t}{a} + C = \\frac{1}{a}\\arctan\\frac{x}{a} + C$.',
        ],
        qedTeX: entry.tex,
      };
    }
    if (hay.includes('\\arcsin') || hay.includes('\\sqrt{a^2 - x^2}') || hay.includes('\\sqrt{a^2-x^2}')) {
      return {
        method: 'Đổi biến lượng giác x = a sin t (t ∈ (-π/2, π/2))',
        steps: [
          'Đặt $x = a\\sin t \\implies dx = a\\cos t\\,dt$ và $\\sqrt{a^2 - x^2} = a\\cos t > 0$ trên $(-\\frac{\\pi}{2}, \\frac{\\pi}{2})$.',
          'Tích phân rút gọn thành $\\int dt = t + C = \\arcsin\\frac{x}{a} + C$.',
        ],
        qedTeX: entry.tex,
      };
    }
    if (hay.includes('x^2 - a^2') || hay.includes('x^2-a^2')) {
      return {
        method: 'Phân tích phân thức hữu tỉ thành hiệu hai phân thức đơn giản',
        steps: [
          'Tách $\\frac{1}{x^2 - a^2} = \\frac{1}{2a}\\left(\\frac{1}{x - a} - \\frac{1}{x + a}\\right)$.',
          'Lấy nguyên hàm từng phân thức thu được $\\frac{1}{2a}(\\ln|x-a| - \\ln|x+a|) + C = \\frac{1}{2a}\\ln\\left|\\frac{x-a}{x+a}\\right| + C$.',
        ],
        qedTeX: entry.tex,
      };
    }
    if (hay.includes('\\tan x') && hay.includes('\\ln|\\cos')) {
      return {
        method: 'Đổi biến vi phân u = cos x (du = -sin x dx)',
        steps: [
          'Viết $\\int \\tan x\\,dx = \\int \\frac{\\sin x}{\\cos x}\\,dx = -\\int \\frac{d(\\cos x)}{\\cos x}$.',
          'Áp dụng $\\int \\frac{du}{u} = \\ln|u| + C$ thu ngay $-\\ln|\\cos x| + C$.',
        ],
        qedTeX: entry.tex,
      };
    }
    if (hay.includes('\\cot x') && hay.includes('\\ln|\\sin')) {
      return {
        method: 'Đổi biến vi phân u = sin x (du = cos x dx)',
        steps: [
          'Viết $\\int \\cot x\\,dx = \\int \\frac{\\cos x}{\\sin x}\\,dx = \\int \\frac{d(\\sin x)}{\\sin x}$.',
          'Áp dụng $\\int \\frac{du}{u} = \\ln|u| + C$ thu ngay $\\ln|\\sin x| + C$.',
        ],
        qedTeX: entry.tex,
      };
    }
  }
  // Dedicated per-formula proofs for Circle Angles & Power of a Point
  if (nameLow.includes('tiếp tuyến và dây cung') || nameLow.includes('tạo bởi tia tiếp tuyến')) {
    return {
      method: 'Tam giác cân OAB kết hợp tiếp tuyến vuông góc bán kính OA ⊥ At',
      steps: [
        'Tam giác $OAB$ cân tại $O$ ($OA = OB = R$) nên $\\angle OAB = \\frac{180^{\\circ} - \\angle AOB}{2} = 90^{\\circ} - \\frac{1}{2}\\text{sđ}\\widehat{AB}$.',
        'Vì tiếp tuyến $At \\perp OA$ nên $\\angle tAB = 90^{\\circ} - \\angle OAB = \\frac{1}{2}\\text{sđ}\\widehat{AB}$ (bằng góc nội tiếp cùng chắn cung $AB$).',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('đỉnh bên trong đường tròn') || nameLow.includes('đỉnh ở bên trong')) {
    return {
      method: 'Định lý góc ngoài tam giác tạo bởi hai dây cắt nhau',
      steps: [
        'Nối dây phụ $BC$: góc $\\angle AIB$ là góc ngoài của $\\triangle IBC$ tại đỉnh $I$, nên $\\angle AIB = \\angle IBC + \\angle ICB$.',
        'Hai góc này lần lượt là hai góc nội tiếp chắn cung $AC$ và cung $BD$, suy ra $\\angle AIB = \\frac{1}{2}(\\text{sđ}\\widehat{AB} + \\text{sđ}\\widehat{CD})$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('đỉnh bên ngoài đường tròn') || nameLow.includes('đỉnh ở bên ngoài')) {
    return {
      method: 'Hiệu hai góc nội tiếp qua định lý góc ngoài tam giác',
      steps: [
        'Từ hai cát tuyến $PAB, PCD$, nối $BC$: góc nội tiếp $\\angle ABC$ là góc ngoài của $\\triangle PBC$ nên $\\angle ABC = \\angle P + \\angle BCD$.',
        'Suy ra $\\angle P = \\angle ABC - \\angle BCD = \\frac{1}{2}(\\text{sđ}\\widehat{AC} - \\text{sđ}\\widehat{BD})$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('tứ giác nội tiếp') && !nameLow.includes('brahmagupta')) {
    return {
      method: 'Tổng hai góc nội tiếp chắn hai cung bù nhau tạo trọn đường tròn 360°',
      steps: [
        'Hai góc đối $\\angle A$ và $\\angle C$ lần lượt chắn cung $\\widehat{BCD}$ và cung $\\widehat{BAD}$ ghép lại thành trọn đường tròn $360^{\\circ}$.',
        'Do đó $\\angle A + \\angle C = \\frac{1}{2}(\\text{sđ}\\widehat{BCD} + \\text{sđ}\\widehat{BAD}) = \\frac{360^{\\circ}}{2} = 180^{\\circ}$.',
      ],
      qedTeX: entry.tex,
    };
  }

  // =========================================================================
  // 2. SPECIALIZED NUMBER THEORY & OLYMPIAD ARITHMETIC (Guard before Pigeonhole!)
  // =========================================================================
  if (nameLow.includes('tích chập dirichlet')) {
    return {
      method: 'Cấu trúc vành giao hoán các hàm số học & Đảo ngược Möbius',
      steps: [
        'Tích chập $(f * g)(n) = \\sum_{d \\mid n} f(d)g(n/d)$ có tính giao hoán, kết hợp và bảo toàn tính nhân tính khi $f, g$ là hàm nhân tính.',
        'Với hàm đơn vị $\\varepsilon(n) = [n = 1]$ và $\\mu * 1 = \\varepsilon$, suy ra công thức đảo ngược Möbius: $g = f * 1 \\iff f = g * \\mu$.',
      ],
      qedTeX: entry.tex,
    };
  }

  if (nameLow.includes('cauchy-davenport')) {
    return {
      method: 'Đếm giao và áp dụng Nullstellensatz tổ hợp',
      steps: [
        'Xét A, B khác rỗng trong trường có p phần tử, p nguyên tố. Nếu |A|+|B|>p thì A và t−B luôn giao nhau với mọi t, nên A+B là cả trường.',
        'Nếu |A|+|B|≤p, đặt m=|A|−1 và n=|B|−1. Giả sử |A+B|≤m+n. Bổ sung phần tử để có tập C chứa A+B và có đúng m+n phần tử.',
        'Đa thức P(X,Y)=∏_{c∈C}(X+Y−c) triệt tiêu trên A×B. Hệ số của X^m Y^n là C(m+n,m) khác 0 modulo p vì m+n<p.',
        'Bậc P bằng m+n. Theo Nullstellensatz tổ hợp, P không thể triệt tiêu trên tích hai tập có kích thước m+1 và n+1. Mâu thuẫn.',
      ],qedTeX:entry.tex,
    };
  }
  if (nameLow.includes('pt hàm cauchy') || nameLow.includes('phương trình hàm cauchy')) {
    return {
      method: 'Quy nạp trên ℤ → ℚ và mở rộng liên tục sang ℝ',
      steps: [
        'Từ $f(x + y) = f(x) + f(y)$, quy nạp thu được $f(nx) = nf(x)$ với $n \\in \\mathbb{Z}$ và suy ra $f(qx) = qf(x)$ với mọi $q \\in \\mathbb{Q}$ (đặt $c = f(1)$).',
        'Với giả thiết liên tục (hoặc đơn điệu/bị chặn trên một khoảng), lấy giới hạn dãy hữu tỉ $q_n \\to x$ cho $f(x) = cx$ (các dạng mũ/logarit đưa về cộng tính bằng phép lấy $\\ln$).',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('định lý cauchy tổng quát')) {
    return {
      method: 'Xây dựng hàm phụ & Áp dụng Định lý Rolle trên [a, b]',
      steps: [
        'Đặt hàm phụ $h(x) = [f(b) - f(a)]g(x) - [g(b) - g(a)]f(x)$ liên tục trên $[a, b]$, khả vi trên $(a, b)$ và thỏa $h(a) = h(b)$.',
        'Theo định lý Rolle tồn tại $c \\in (a, b)$ sao cho $h\'(c) = 0 \\implies \\frac{f(b) - f(a)}{g(b) - g(a)} = \\frac{f\'(c)}{g\'(c)}$.',
      ],
      qedTeX: entry.tex,
    };
  }

  // =========================================================================
  // 3. MOTION & ELEMENTARY ARITHMETIC (Grades 1 - 5)
  // =========================================================================
  if (nameLow.includes('cùng chiều') || nameLow.includes('đuổi kịp')) {
    return {
      method: 'Hiệu vận tốc trong chuyển động cùng chiều',
      steps: [
        'Mỗi giờ xe sau đi được $v_1$ km và xe trước đi được $v_2$ km ($v_1 > v_2$), nên khoảng cách giữa hai xe giảm đi đúng $(v_1 - v_2)$ km sau mỗi giờ.',
        'Để xóa sạch khoảng cách ban đầu $S$, thời gian cần thiết là $t_{\\text{đuổi kịp}} = \\frac{S}{v_1 - v_2}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('ngược chiều') || nameLow.includes('gặp nhau')) {
    return {
      method: 'Tổng vận tốc trong chuyển động ngược chiều',
      steps: [
        'Mỗi giờ hai xe đi ngược chiều tiến lại gần nhau một đoạn bằng tổng quãng đường hai xe đi được: $(v_1 + v_2)$ km.',
        'Khi hai xe gặp nhau, tổng quãng đường hai xe đi bằng đúng $S_{AB}$, suy ra $t_{\\text{gặp}} = \\frac{S_{AB}}{v_1 + v_2}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('dòng nước') || nameLow.includes('xuôi') || nameLow.includes('ngược dòng')) {
    return {
      method: 'Cộng/trừ vận tốc dòng chảy & Bài toán Tổng - Hiệu',
      steps: [
        'Khi xuôi dòng, nước đẩy thuyền đi nhanh thêm $v_{\\text{nước}}$: $v_{\\text{xuôi}} = v_{\\text{thuyền}} + v_{\\text{nước}}$. Khi ngược dòng: $v_{\\text{ngược}} = v_{\\text{thuyền}} - v_{\\text{nước}}$.',
        'Trừ hai phương trình vế theo vế: $v_{\\text{xuôi}} - v_{\\text{ngược}} = 2 v_{\\text{nước}} \\implies v_{\\text{nước}} = \\frac{v_{\\text{xuôi}} - v_{\\text{ngược}}}{2}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('chuyển động đều')) {
    return {
      method: 'Định nghĩa vận tốc đều trong vật lý & toán tiểu học',
      steps: [
        'Vận tốc $v$ là quãng đường đi được trong $1$ đơn vị thời gian. Sau $t$ đơn vị thời gian, tổng quãng đường là $s = v \\cdot t$.',
        'Từ $s = v \\cdot t$, chia hai vế cho $t$ hoặc $v$ suy ra ngay hai công thức ngược $v = s/t$ và $t = s/v$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('trồng cây') || nameLow.includes('cắt dây') || nameLow.includes('cầu thang')) {
    return {
      method: 'Đếm số khoảng cách giữa hai điểm đầu - cuối',
      steps: [
        'Chia chiều dài $L$ thành các khoảng bằng nhau độ dài $d$, ta có đúng $L / d$ khoảng.',
        'Trồng cả hai đầu thì số cây là $L/d + 1$; vòng tròn khép kín là $L/d$; không trồng hai đầu là $L/d - 1$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('dirichlet') || nameLow.includes('chuồng')) {
    return {
      method: 'Chứng minh phản chứng Nguyên lý Dirichlet (Chuồng bồ câu)',
      steps: [
        'Giả sử phản chứng mọi chuồng đều chứa ít hơn $\\lceil N/k \\rceil$ phần tử, tức mỗi chuồng có tối đa $\\lceil N/k \\rceil - 1$ phần tử.',
        'Khi đó tổng số phần tử ở cả $k$ chuồng nhỏ hơn $N$, mâu thuẫn với giả thiết ban đầu!',
      ],
      qedTeX: entry.tex,
    };
  }
  if ((nameLow.includes('tổng') && nameLow.includes('tỉ số')) || (nameLow.includes('hiệu') && nameLow.includes('tỉ số'))) {
    return {
      method: 'Phương pháp sơ đồ đoạn thẳng (Tìm giá trị 1 phần)',
      steps: [
        'Biểu diễn số lớn gồm $p$ phần bằng nhau và số bé gồm $q$ phần bằng nhau trên sơ đồ đoạn thẳng.',
        'Lấy Tổng chia $(p + q)$ (hoặc Hiệu chia $|p - q|$) để tìm giá trị $1$ phần, rồi nhân lên $p$ và $q$.',
      ],
      qedTeX: entry.tex,
    };
  }

  // =========================================================================
  // 4. ALGEBRAIC IDENTITIES (Checked BEFORE 3D Solids so "lập phương" never hits Cavalieri!)
  // =========================================================================
  if (
    lesson.branch === 'algebra' &&
    (nameLow.includes('hđt') ||
      nameLow.includes('bình phương') ||
      nameLow.includes('lập phương') ||
      nameLow.includes('sophie germain') ||
      hay.includes('(a + b)^2') ||
      hay.includes('(a+b)^2') ||
      hay.includes('(a - b)^2') ||
      hay.includes('(a-b)^2') ||
      hay.includes('(a + b)^3') ||
      hay.includes('(a+b)^3') ||
      hay.includes('(a - b)^3') ||
      hay.includes('(a-b)^3') ||
      hay.includes('a^3 + b^3') ||
      hay.includes('a^3 - b^3') ||
      hay.includes('a^2 - b^2'))
  ) {
    if (hay.includes('a^3 + b^3 + c^3 - 3abc')) {
      return {
        method: 'Khai triển hằng đẳng thức Gauss 3 biến',
        steps: [
          'Dùng $a^3 + b^3 = (a + b)^3 - 3ab(a + b)$ rồi nhóm $(a+b)^3 + c^3 = (a+b+c)[(a+b)^2 - (a+b)c + c^2]$.',
          'Đặt nhân tử chung $(a + b + c)$ và rút gọn trong ngoặc thu được $(a+b+c)(a^2+b^2+c^2-ab-bc-ca)$.',
        ],
        qedTeX: entry.tex,
      };
    }
    if (nameLow.includes('sophie germain')) {
      return {
        method: 'Thêm bớt 4a²b² để tạo hiệu hai bình phương',
        steps: [
          'Thêm và bớt $4a^2b^2$: $a^4 + 4b^4 = (a^4 + 4a^2b^2 + 4b^4) - 4a^2b^2 = (a^2 + 2b^2)^2 - (2ab)^2$.',
          'Áp dụng HĐT hiệu hai bình phương thu ngay $(a^2 + 2b^2 - 2ab)(a^2 + 2b^2 + 2ab)$.',
        ],
        qedTeX: entry.tex,
      };
    }
    return {
      method: 'Nhân phân phối đa thức kết hợp kiểm chứng hình học 2D/3D',
      steps: [
        'Khai triển trực tiếp tích các đa thức theo tính chất phân phối của phép nhân đối với phép cộng và rút gọn các hạng tử đồng dạng.',
        'Kiểm chứng trực quan trên mô phỏng bên phải: tổng diện tích các mảnh 2D (hoặc 8 khối lập phương 3D) luôn bảo toàn tuyệt đối.',
      ],
      qedTeX: entry.tex,
    };
  }

  // =========================================================================
  // 5. CALCULUS: LIMITS, DERIVATIVES, TANGENTS, INTEGRALS, ODEs (Checked BEFORE Geometry!)
  // =========================================================================
  if (nameLow.includes('phương trình tiếp tuyến') && isCalcLesson) {
    return {
      method: 'Hệ số góc tiếp tuyến bằng đạo hàm f\'(x₀)',
      steps: [
        'Đường thẳng đi qua tiếp điểm $M(x_0, f(x_0))$ với hệ số góc $k$ có phương trình $y - f(x_0) = k(x - x_0)$.',
        'Khi cát tuyến $MN$ hội tụ về tiếp tuyến ($\\Delta x \\to 0$), hệ số góc $k = f\'(x_0)$, suy ra $y = f\'(x_0)(x - x_0) + f(x_0)$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('tiếp tuyến') && (nameLow.includes('tách biến') || nameLow.includes('tangent line'))) {
    return {
      method: 'Đánh giá đồ thị hàm lồi nằm trên tiếp tuyến tại điểm dấu bằng',
      steps: [
        'Tại điểm cực trị đối xứng $x_0$, viết phương trình tiếp tuyến $y = f(x_0) + f\'(x_0)(x - x_0)$ và xét hiệu $g(x) = f(x) - [f(x_0) + f\'(x_0)(x - x_0)]$.',
        'Nhờ $g(x_0) = g\'(x_0) = 0$ và $f$ lồi ($g\'\' \\ge 0$) quanh $x_0$, suy ra $f(x) \\ge f(x_0) + f\'(x_0)(x - x_0)$; cộng theo các biến là ra ĐPCM.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('độ dài cung') && isCalcLesson) {
    return {
      method: 'Xấp xỉ đường cong bằng đường gấp khúc vi phân ds = √(dx² + dy²)',
      steps: [
        'Chia đoạn $[a, b]$ thành các cung vi phân độ dài $ds = \\sqrt{(dx)^2 + (dy)^2} = \\sqrt{1 + [f\'(x)]^2}\\,dx$ (hoặc $\\sqrt{[x\'(t)]^2 + [y\'(t)]^2}\\,dt$).',
        'Lấy giới hạn tổng các đoạn thẳng khi phân hoạch tiến về $0$ thu được công thức tích phân độ dài cung $L$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('tròn xoay') && isCalcLesson) {
    if (nameLow.includes('vỏ trụ') || nameLow.includes('trục oy')) {
      return {
        method: 'Phương pháp Vỏ trụ đồng tâm (Cylindrical Shells)',
        steps: [
          'Cắt khối tròn xoay quanh $Oy$ thành các vỏ trụ mỏng bán kính $x$, chiều cao $|f(x)|$, độ dày $dx$ có thể tích vi phân $dV = 2\\pi x |f(x)|\\,dx$.',
          'Tích phân $dV$ từ $a$ đến $b$ cho $V_y = 2\\pi \\int_a^b x |f(x)|\\,dx$.',
        ],
        qedTeX: entry.tex,
      };
    }
    if (nameLow.includes('diện tích mặt')) {
      return {
        method: 'Cộng diện tích các dải nón cụt vi phân dS = 2π|f(x)|ds',
        steps: [
          'Mỗi cung vi phân dài $ds = \\sqrt{1 + [f\'(x)]^2}\\,dx$ quay quanh $Ox$ tạo dải nón cụt có bán kính $|f(x)|$, diện tích $dS = 2\\pi |f(x)|\\,ds$.',
          'Lấy tích phân trên $[a, b]$ thu được $S_x = 2\\pi \\int_a^b |f(x)|\\sqrt{1 + [f\'(x)]^2}\\,dx$.',
        ],
        qedTeX: entry.tex,
      };
    }
    return {
      method: 'Phương pháp Đĩa trụ / Vành khăn (Disk & Washer Method)',
      steps: [
        'Mặt phẳng vuông góc trục $Ox$ tại $x$ cắt khối tròn xoay theo hình tròn bán kính $|f(x)|$ (hoặc vành khăn bán kính $|f(x)|, |g(x)|$) có diện tích $S(x) = \\pi [f(x)]^2$.',
        'Cộng thể tích các đĩa trụ vi phân $dV = S(x)\\,dx$ trên $[a, b]$ cho $V_x = \\pi \\int_a^b [f(x)]^2\\,dx$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('king') || nameLow.includes('đối xứng cận') || nameLow.includes('đối xứng mẫu thức')) {
    return {
      method: 'Phép đổi biến tuyến tính đối xứng t = a + b - x',
      steps: [
        'Đặt $t = a + b - x \\implies dx = -dt$; khi $x = a \\Rightarrow t = b$ và khi $x = b \\Rightarrow t = a$.',
        'Đổi cận và khử dấu trừ: $\\int_a^b f(x)\\,dx = \\int_b^a f(a+b-t)(-dt) = \\int_a^b f(a+b-t)\\,dt$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('wallis')) {
    return {
      method: 'Tích phân từng phần tạo hệ thức truy hồi I_n = ((n-1)/n)·I_{n-2}',
      steps: [
        'Tách $\\sin^n x = \\sin^{n-1} x \\cdot \\sin x$ rồi tích phân từng phần với $u = \\sin^{n-1}x,\\; dv = \\sin x\\,dx$ trên $[0, \\pi/2]$.',
        'Sử dụng $\\cos^2 x = 1 - \\sin^2 x$ rút ra $I_n = (n-1)(I_{n-2} - I_n) \\implies I_n = \\frac{n-1}{n} I_{n-2}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('tích phân gauss') || nameLow.includes('tích phân chuẩn hóa gauss') || hay.includes('e^{-x^2}')) {
    return {
      method: 'Bình phương tích phân I² và chuyển sang tọa độ cực (r, θ)',
      steps: [
        'Đặt $I = \\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx \\implies I^2 = \\iint_{\\mathbb{R}^2} e^{-(x^2+y^2)}\\,dx\\,dy$.',
        'Đổi sang tọa độ cực $x = r\\cos\\theta,\\; y = r\\sin\\theta,\\; dx\\,dy = r\\,dr\\,d\\theta$: $I^2 = \\int_0^{2\\pi} d\\theta \\int_0^{\\infty} e^{-r^2} r\\,dr = 2\\pi \\cdot \\frac{1}{2} = \\pi \\implies I = \\sqrt{\\pi}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('feynman') || nameLow.includes('cận trên leibniz') || nameLow.includes('leibniz tổng quát')) {
    return {
      method: 'Đạo hàm hàm hợp dưới dấu tích phân (Quy tắc Leibniz)',
      steps: [
        'Với $G(x) = \\int_{u(x)}^{v(x)} f(t)\\,dt = F(v(x)) - F(u(x))$ trong đó $F\' = f$, áp dụng quy tắc đạo hàm hàm hợp cho $G\'(x) = f(v(x))v\'(x) - f(u(x))u\'(x)$.',
        'Khi hàm phụ thuộc tham số $\\alpha$ trơn, đạo hàm theo $\\alpha$ giao hoán với tích phân theo $x$ giúp biến tích phân khó thành tích phân sơ cấp.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('tích phân từng phần')) {
    return {
      method: 'Tích phân hai vế của Quy tắc đạo hàm tích (uv)\' = u\'v + uv\'',
      steps: [
        'Từ $(uv)\' = u\'v + uv\'$, lấy tích phân trên $[a, b]$: $[uv]_a^b = \\int_a^b v\\,du + \\int_a^b u\\,dv$.',
        'Chuyển vế thu ngay $\\int_a^b u\\,dv = [uv]_a^b - \\int_a^b v\\,du$ (trên mô phỏng, hai vùng diện tích ghép khít thành hình chữ nhật $u \\cdot v$).',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('cauchy-schwarz tích phân')) {
    return {
      method: 'Xét tam thức bậc hai không âm ∫(f(x) + t·g(x))² dx ≥ 0',
      steps: [
        'Với mọi $t \\in \\mathbb{R}$, $P(t) = \\int_a^b (f(x) + t\\,g(x))^2\\,dx = t^2\\int g^2 + 2t\\int fg + \\int f^2 \\ge 0$.',
        'Do tam thức bậc hai theo $t$ luôn không âm nên biệt thức $\\Delta\' = (\\int fg)^2 - (\\int f^2)(\\int g^2) \\le 0$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('pt vi phân') || nameLow.includes('malthus')) {
    return {
      method: 'Tách biến số & Nhân thừa số tích phân μ(x)',
      steps: [
        'Với dạng tách biến $dy/dx = f(x)g(y)$, đưa $y$ về một vế và $x$ về một vế rồi lấy nguyên hàm hai vế: $\\int \\frac{dy}{g(y)} = \\int f(x)\\,dx + C$.',
        'Với dạng tuyến tính $y\' + P(x)y = Q(x)$, nhân hai vế với $\\mu(x) = e^{\\int P(x)\\,dx}$ để vế trái thành $(\\mu(x)y)\'$, rồi tích phân trực tiếp.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('hermite-hadamard')) {
    return {
      method: 'Tích phân hai vế của BĐT dây cung & tiếp tuyến hàm lồi',
      steps: [
        'Với hàm lồi $f$, đường tiếp tuyến tại trung điểm $m = \\frac{a+b}{2}$ nằm dưới đồ thị: $f(x) \\ge f(m) + f\'(m)(x - m)$, tích phân trên $[a, b]$ cho vế trái.',
        'Đoạn dây cung nối $(a, f(a))$ và $(b, f(b))$ nằm trên đồ thị $f$, tích phân diện tích hình thang cho vế phải $\\frac{f(a)+f(b)}{2}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('l\'hôpital') || nameLow.includes('l\'hopital')) {
    return {
      method: 'Hệ quả trực tiếp từ Định lý Giá trị Trung bình Cauchy',
      steps: [
        'Với dạng vô định $0/0$ khi $x \\to x_0$, áp dụng định lý Cauchy trên $[x_0, x]$: $\\frac{f(x) - f(x_0)}{g(x) - g(x_0)} = \\frac{f\'(c)}{g\'(c)}$ với $c$ kẹp giữa $x_0$ và $x$.',
        'Khi $x \\to x_0$ thì $c \\to x_0$, nên $\\lim_{x \\to x_0} \\frac{f(x)}{g(x)} = \\lim_{x \\to x_0} \\frac{f\'(x)}{g\'(x)}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('maclaurin') || nameLow.includes('taylor')) {
    return {
      method: 'Xấp xỉ đa thức khớp mọi đạo hàm cấp k tại x₀ = 0',
      steps: [
        'Tìm đa thức $P_n(x) = \\sum_{k=0}^n c_k x^k$ sao cho đạo hàm cấp $k$ tại $0$ trùng với $f^{(k)}(0)$: $k!\\,c_k = f^{(k)}(0) \\implies c_k = \\frac{f^{(k)}(0)}{k!}$.',
        'Áp dụng định lý Cauchy lặp $n$ lần thu được phần dư Peano $o(x^n)$ (hoặc phần dư Lagrange $\\frac{f^{(n+1)}(c)}{(n+1)!}x^{n+1}$).',
      ],
      qedTeX: entry.tex,
    };
  }
  if (hay.includes('\\int') || nameLow.includes('nguyên hàm') || nameLow.includes('tích phân')) {
    return {
      method: 'Kiểm chứng bằng phép lấy Đạo hàm ngược F\'(x) = f(x)',
      steps: [
        'Theo định nghĩa nguyên hàm, $\\int f(x)\\,dx = F(x) + C$ khi và chỉ khi đạo hàm vế phải đúng bằng hàm dưới dấu tích phân: $F\'(x) = f(x)$.',
        'Đối chiếu trên đồ thị 2D bên phải: diện tích tích lũy dưới $f(x)$ từ $a$ đến $b$ tăng đúng bằng hiệu $F(b) - F(a)$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (
    lesson.branch === 'algebra' &&
    (nameLow.includes('đạo hàm') || texLow.includes(")'") || texLow.includes("f'(x)"))
  ) {
    return {
      method: 'Định nghĩa giới hạn tỉ số số gia & Quy tắc đạo hàm hợp',
      steps: [
        'Xét giới hạn $f\'(x) = \\lim_{\\Delta x \\to 0} \\frac{f(x + \\Delta x) - f(x)}{\\Delta x}$ kết hợp các quy tắc tổng, tích, thương và đạo hàm hàm hợp.',
        'Về mặt hình học, giá trị $f\'(x_0)$ đúng bằng hệ số góc tiếp tuyến màu vàng tại điểm $x_0$ trên mô phỏng.',
      ],
      qedTeX: entry.tex,
    };
  }

  // =========================================================================
  // 6. TRIGONOMETRY (Strict Precedence: Quadrants -> Basic ID -> Special -> Power Reduce -> Double/Triple)
  // =========================================================================
  if (nameLow.includes('dấu') && nameLow.includes('góc phần tư')) {
    return {
      method: 'Tọa độ điểm M(cos α, sin α) trên 4 cung phần tư đường tròn đơn vị',
      steps: [
        'Mỗi góc $\\alpha$ xác định điểm $M(\\cos\\alpha, \\sin\\alpha)$ trên đường tròn $x^2 + y^2 = 1$: hoành độ là $\\cos\\alpha$, tung độ là $\\sin\\alpha$.',
        'Dấu của $\\cos\\alpha$ và $\\sin\\alpha$ chính là dấu $(x, y)$ của 4 góc phần tư I $(+,+)$, II $(-,+)$, III $(-,-)$, IV $(+,-)$, từ đó suy ra dấu của $\\tan\\alpha = \\sin\\alpha / \\cos\\alpha$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('liên hệ tan và cos') || nameLow.includes('liên hệ cot và sin') || hay.includes('1 + \\tan^2') || hay.includes('1 + \\cot^2')) {
    return {
      method: 'Chia hai vế hệ thức Pythagore sin²α + cos²α = 1 cho cos²α (hoặc sin²α)',
      steps: [
        'Xuất phát từ đẳng thức cơ bản $\\sin^2\\alpha + \\cos^2\\alpha = 1$.',
        'Chia hai vế cho $\\cos^2\\alpha \\ne 0$ cho $\\tan^2\\alpha + 1 = \\frac{1}{\\cos^2\\alpha}$; chia cho $\\sin^2\\alpha \\ne 0$ cho $1 + \\cot^2\\alpha = \\frac{1}{\\sin^2\\alpha}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('góc đặc biệt') && (nameLow.includes('30') || nameLow.includes('45') || nameLow.includes('60'))) {
    return {
      method: 'Đường cao tam giác đều cạnh 2 & Đường chéo hình vuông cạnh 1',
      steps: [
        'Cắt đôi tam giác đều cạnh $2$ theo đường cao $h = \\sqrt{3}$ tạo tam giác vuông góc $30^\\circ, 60^\\circ$ với các cạnh $(1, \\sqrt{3}, 2)$, suy ra $\\sin 30^\\circ = 1/2, \\sin 60^\\circ = \\sqrt{3}/2$.',
        'Đường chéo hình vuông cạnh $1$ dài $\\sqrt{2}$ tạo tam giác vuông cân $45^\\circ$, suy ra $\\sin 45^\\circ = \\cos 45^\\circ = \\frac{\\sqrt{2}}{2}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('thuần nhất bậc 2')) {
    return {
      method: 'Xét cos x = 0 rồi chia hai vế cho cos²x đưa về bậc hai theo tan x',
      steps: [
        'Bước 1: Kiểm tra $\\cos x = 0$ (khi đó $\\sin^2 x = 1$) có thỏa phương trình hay không.',
        'Bước 2: Với $\\cos x \\ne 0$, chia cả hai vế cho $\\cos^2 x$ và dùng $\\frac{1}{\\cos^2 x} = 1 + \\tan^2 x$ thu được phương trình bậc hai $(a - d)\\tan^2 x + b\\tan x + (c - d) = 0$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('cung đối') || nameLow.includes('cung bù') || nameLow.includes('cung phụ') || nameLow.includes('hơn kém')) {
    return {
      method: 'Phép đối xứng trên Đường tròn Lượng giác đơn vị',
      steps: [
        'Biểu diễn điểm $M(\\cos\\alpha, \\sin\\alpha)$ và điểm ảnh $M\'$ trên đường tròn đơn vị qua phép đối xứng trục $Ox$, trục $Oy$, đường $y = x$ hoặc gốc $O$.',
        'So sánh hoành độ ($\\cos$) và tung độ ($\\sin$) của $M\'$ với $M$ cho ra ngay dấu và giá trị lượng giác của cung liên kết.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('hạ bậc') || nameLow.includes('chia đôi góc') || nameLow.includes('tổng bậc 4') || nameLow.includes('tổng bậc 6')) {
    return {
      method: 'Đảo ngược công thức Nhân đôi / Nhân ba (và biến đổi hằng đẳng thức)',
      steps: [
        'Xuất phát từ $\\cos 2a = 1 - 2\\sin^2 a = 2\\cos^2 a - 1$ (hoặc $\\sin 3a, \\cos 3a$ cho bậc ba) rồi rút $\\sin^2 a, \\cos^2 a, \\sin^3 a, \\cos^3 a$.',
        'Với bậc $4$ và bậc $6$, khai triển $(\\sin^2 a + \\cos^2 a)^2 = 1$ hoặc $(\\sin^2 a + \\cos^2 a)^3 = 1$ rồi hạ bậc $\\sin^2 2a = \\frac{1 - \\cos 4a}{2}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('tích thành tổng') || nameLow.includes('tổng thành tích') || nameLow.includes('tích cos') || nameLow.includes('tích sin') || nameLow.includes('tổng cos') || nameLow.includes('tổng sin') || nameLow.includes('hiệu sin')) {
    return {
      method: 'Cộng / Trừ cặp công thức cộng góc (a + b) và (a - b)',
      steps: [
        'Viết đồng thời hai đẳng thức cho $(a + b)$ và $(a - b)$, sau đó cộng hoặc trừ vế theo vế để triệt tiêu một số hạng.',
        'Với biến đổi tổng thành tích, đặt $u = a + b, v = a - b \\implies a = \\frac{u+v}{2}, b = \\frac{u-v}{2}$ rồi thay ngược lại.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('nhân đôi') || nameLow.includes('nhân ba') || (hay.includes('\\sin 2') && !hay.includes('\\sin^2')) || (hay.includes('\\cos 2') && !hay.includes('\\cos^2')) || (hay.includes('\\sin 3') && !hay.includes('\\sin 30')) || (hay.includes('\\cos 3') && !hay.includes('\\cos 30'))) {
    return {
      method: 'Suy trực tiếp từ Công thức Cộng góc',
      steps: [
        'Tách góc bội: $2a = a + a$ (hoặc $3a = 2a + a$) rồi áp dụng công thức cộng $\\sin(x+y), \\cos(x+y), \\tan(x+y)$.',
        'Thay $\\sin^2 a + \\cos^2 a = 1$ để đưa toàn bộ về cùng một hàm $\\sin a$ hoặc $\\cos a$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('đổi độ sang radian') || (nameLow.includes('độ dài cung') && !isCalcLesson)) {
    return {
      method: 'Định nghĩa góc 1 radian trên đường tròn bán kính R',
      steps: [
        'Theo định nghĩa, $1\\text{ rad}$ là góc ở tâm chắn cung có độ dài đúng bằng bán kính $R$, nên cả đường tròn chu vi $2\\pi R$ ứng với $2\\pi\\text{ rad} = 360^\\circ$.',
        'Lập tỉ lệ thức cho góc $\\alpha$ bất kỳ: $\\alpha_{\\text{rad}} = \\alpha^\\circ \\cdot \\frac{\\pi}{180^\\circ}$ và độ dài cung $\\ell = R\\cdot \\alpha_{\\text{rad}}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('tập giá trị') && nameLow.includes('tuần hoàn')) {
    return {
      method: 'Chuyển động tuần hoàn trên Đường tròn Lượng giác đơn vị R = 1',
      steps: [
        'Điểm $M(\\cos\\alpha, \\sin\\alpha)$ nằm trên đường tròn đơn vị $x^2 + y^2 = 1$ nên hoành độ và tung độ luôn bị chặn trong $[-1, 1]$.',
        'Khi quay thêm đúng $k$ vòng tròn ($+ k2\\pi$), điểm $M$ trở về đúng vị trí cũ nên $\\sin(\\alpha + k2\\pi) = \\sin\\alpha$ và $\\cos(\\alpha + k2\\pi) = \\cos\\alpha$.',
      ],
      qedTeX: entry.tex,
    };
  }

  // =========================================================================
  // 7. ELEMENTARY, MIDDLE & HIGH GEOMETRY (2D, Conics, 3D Solids, Oxyz)
  // =========================================================================
  if (nameLow.includes('nửa hình tròn') || nameLow.includes('bán nguyệt')) {
    return {
      method: 'Cộng biên cong và đoạn thẳng khép kín',
      steps: [
        'Đường biên của nửa hình tròn gồm $2$ phần: nửa đường tròn dài $\\frac{1}{2}(2\\pi r) = \\pi r$ và đoạn đường kính khép kín dài $2r$.',
        'Cộng hai phần lại: $P_{\\text{nửa}} = \\pi r + 2r = r(\\pi + 2)$, còn diện tích bằng một nửa hình tròn $\\frac{\\pi r^2}{2}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('1/4 hình tròn') || (nameLow.includes('góc phần tư') && !lesson.id.includes('trig'))) {
    return {
      method: 'Cộng cung 90° và hai bán kính vuông góc',
      steps: [
        'Độ dài cung góc phần tư bằng $\\frac{1}{4}(2\\pi r) = \\frac{\\pi r}{2}$.',
        'Để khép kín hình cần cộng thêm $2$ cạnh bán kính dài $2r$, suy ra $P_{1/4} = \\frac{\\pi r}{2} + 2r$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('hình quạt')) {
    return {
      method: 'Tỉ lệ thuận theo số đo góc ở tâm α° / 360°',
      steps: [
        'Cả hình tròn ứng với $360^\\circ$, nên hình quạt góc $\\alpha^\\circ$ chiếm đúng tỉ lệ $\\frac{\\alpha}{360}$ của chu vi và diện tích.',
        'Độ dài cung $\\ell = \\frac{\\alpha}{360}(2\\pi r) = \\frac{\\pi r \\alpha}{180}$, chu vi quạt cộng thêm $2r$, và $S_{\\text{quạt}} = \\frac{\\pi r^2 \\alpha}{360}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if ((nameLow.includes('vành khăn') || nameLow.includes('annulus')) && !isCalcLesson) {
    return {
      method: 'Lấy hình tròn ngoài trừ hình tròn lõi đồng tâm',
      steps: [
        'Diện tích phần vành khăn bằng hiệu diện tích hình tròn bán kính $R$ và hình tròn bán kính $r$: $S = \\pi R^2 - \\pi r^2 = \\pi(R^2 - r^2)$.',
        'Tổng chu vi cả hai đường biên ngoài và trong là $2\\pi R + 2\\pi r = 2\\pi(R + r)$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('elip') && (nameLow.includes('chính tắc') || nameLow.includes('tâm sai') || nameLow.includes('diện tích') || nameLow.includes('tiếp tuyến') || nameLow.includes('quang học'))) {
    return {
      method: 'Quỹ tích tổng khoảng cách MF₁ + MF₂ = 2a và đặt b² = a² - c²',
      steps: [
        'Từ định nghĩa $\\sqrt{(x+c)^2+y^2} + \\sqrt{(x-c)^2+y^2} = 2a$, bình phương hai lần và đặt $b^2 = a^2 - c^2 > 0$ thu được phương trình chính tắc $\\frac{x^2}{a^2} + \\frac{y^2}{b^2} = 1$.',
        'Từ đó rút ngay bán kính qua tiêu $MF_{1,2} = a \\pm ex$, tiếp tuyến $\\frac{x_0 x}{a^2} + \\frac{y_0 y}{b^2} = 1$, và diện tích $S = \\pi ab$ qua phép co giãn đường tròn bán kính $a$ theo tỉ số $b/a$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('đẳng thức hình bình hành') && (nameLow.includes('vectơ') || nameLow.includes('chuẩn') || nameLow.includes('môđun'))) {
    return {
      method: 'Khai triển bình phương chuẩn vectơ / môđun phức',
      steps: [
        'Khai triển $|\\vec{u}+\\vec{v}|^2 = |\\vec{u}|^2 + 2\\vec{u}\\cdot\\vec{v} + |\\vec{v}|^2$ và $|\\vec{u}-\\vec{v}|^2 = |\\vec{u}|^2 - 2\\vec{u}\\cdot\\vec{v} + |\\vec{v}|^2$.',
        'Cộng hai đẳng thức vế theo vế làm triệt tiêu $2\\vec{u}\\cdot\\vec{v}$, thu ngay $|\\vec{u}+\\vec{v}|^2 + |\\vec{u}-\\vec{v}|^2 = 2(|\\vec{u}|^2 + |\\vec{v}|^2)$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('bán kính mặt cầu nội tiếp') || nameLow.includes('bán kính nội tiếp & 4 chiều cao')) {
    return {
      method: 'Chia thể tích khối đa diện từ tâm mặt cầu nội tiếp I tới các mặt',
      steps: [
        'Nối tâm $I$ của mặt cầu nội tiếp bán kính $r$ với tất cả các đỉnh chia khối đa diện thành các hình chóp có cùng chiều cao $r$ và tổng diện tích đáy bằng $S_{\\text{tp}}$.',
        'Do đó $V = \\sum \\frac{1}{3} S_i \\cdot r = \\frac{1}{3} r S_{\\text{tp}} \\implies r = \\frac{3V}{S_{\\text{tp}}}$; với tứ diện $S_i = 3V/h_i$ suy ra $\\frac{1}{r} = \\sum \\frac{1}{h_i}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('tỉ số thể tích chóp đáy hình bình hành') || nameLow.includes('tỉ số thể tích tứ diện')) {
    return {
      method: 'Tách chóp thành 2 tứ diện qua mặt chéo & Công thức Simson 3D',
      steps: [
        'Với tứ diện $S.ABC$, tỉ số diện tích đáy và chiều cao tỉ lệ theo từng cạnh bên cho $\\frac{V_{S.A\'B\'C\'}}{V_{S.ABC}} = \\frac{SA\'}{SA}\\cdot\\frac{SB\'}{SB}\\cdot\\frac{SC\'}{SC}$.',
        'Với chóp đáy hình bình hành $ABCD$, tách theo hai đường chéo $AC$ và $BD$ rồi cân bằng hai biểu thức $V_{S.A\'B\'C\'D\'}$ suy ra điều kiện đồng phẳng $a+c=b+d$ và công thức tỉ số.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('tích có hướng') || nameLow.includes('tích hỗn tạp') || nameLow.includes('đồng phẳng')) {
    return {
      method: 'Định thức vectơ cơ sở (i, j, k) & Quy tắc bàn tay phải trong Oxyz',
      steps: [
        'Khai triển định thức $\\det(\\vec{i}, \\vec{j}, \\vec{k}; \\vec{u}; \\vec{v})$ cho tọa độ $[\\vec{u}, \\vec{v}]$ vuông góc với cả $\\vec{u}$ và $\\vec{v}$ với độ dài $|\\vec{u}||\\vec{v}|\\sin(\\vec{u}, \\vec{v}) = S_{\\text{HBH}}$.',
        'Nhân vô hướng thêm $\\vec{w}$ cho thể tích hộp $V = |[\\vec{u}, \\vec{v}]\\cdot\\vec{w}|$ (và tứ diện bằng $1/6$ hộp; đồng phẳng khi $V = 0$).',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('khoảng cách') && (nameLow.includes('mặt phẳng') || nameLow.includes('chéo nhau') || nameLow.includes('đường thẳng'))) {
    return {
      method: 'Hình chiếu vuông góc vectơ lên vectơ pháp tuyến n trong Oxyz',
      steps: [
        'Chọn một điểm $M_0$ thuộc mặt phẳng $(P)$ (hoặc đường thẳng), chiếu vectơ $\\vec{M_0 M}$ lên vectơ pháp tuyến đơn vị $\\vec{n}/|\\vec{n}|$.',
        'Độ dài hình chiếu vuông góc đúng bằng $\\frac{|\\vec{n}\\cdot\\vec{M_0 M}|}{|\\vec{n}|}$ (với hai đường chéo nhau, pháp tuyến chung là $[\\vec{u}_1, \\vec{u}_2]$).',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('chu vi') && (nameLow.includes('chữ nhật') || nameLow.includes('hình vuông') || nameLow.includes('nửa chu vi'))) {
    return {
      method: 'Trải thẳng 4 cạnh thành một đoạn dây',
      steps: [
        'Chu vi là tổng độ dài đường bao khép kín quanh hình: $P = a + b + a + b = 2(a + b)$ (với hình vuông $a = b$ thì $P = 4a$).',
        'Chia hai vế cho $2$ ta được nửa chu vi $a + b = P/2$, từ đó dễ dàng tìm cạnh còn lại khi biết một cạnh.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('diện tích') && (nameLow.includes('chữ nhật') || nameLow.includes('hình vuông')) && !lesson.id.includes('inverse-prop')) {
    return {
      method: 'Đếm lưới ô vuông đơn vị',
      steps: [
        'Chia hình chữ nhật kích thước $a \\times b$ thành $b$ hàng, mỗi hàng gồm đúng $a$ ô vuông đơn vị $1 \\times 1$.',
        'Tổng số ô vuông là $S = a \\cdot b$ (hình vuông $a = b$ có $S = a^2$).',
      ],
      qedTeX: entry.tex,
    };
  }
  if ((nameLow.includes('chu vi') || nameLow.includes('đường chéo') || nameLow.includes('hệ thức cạnh')) && (nameLow.includes('hình bình hành') || nameLow.includes('hình thoi') || nameLow.includes('hình thang'))) {
    return {
      method: 'Định lý Pythagore / Định lý Cosin & Tính chất hai đường chéo tứ giác',
      steps: [
        'Sử dụng tính chất cạnh đối bằng nhau (hình bình hành), $4$ cạnh bằng nhau và $2$ đường chéo vuông góc cắt nhau tại trung điểm (hình thoi).',
        'Áp dụng định lý Pythagore cho tam giác vuông tạo bởi hai nửa đường chéo (hoặc định lý Cosin cho $2$ góc kề bù của hình bình hành) suy ra trực tiếp hệ thức.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('hình bình hành') || nameLow.includes('hình thoi') || nameLow.includes('hình thang')) {
    return {
      method: 'Cắt ghép bảo toàn diện tích về hình chữ nhật / hình bình hành',
      steps: [
        'Cắt phần tam giác thừa bên một cạnh rồi tịnh tiến hoặc xoay $180^\\circ$ ghép sang cạnh đối diện mà không làm thay đổi tổng diện tích.',
        'Hình ghép mới là hình chữ nhật / hình bình hành dễ tính diện tích ngay lập tức, từ đó rút ra công thức gốc.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('số đường chéo') || nameLow.includes('góc trong đa giác')) {
    return {
      method: 'Chia đa giác n cạnh từ một đỉnh thành (n - 2) tam giác',
      steps: [
        'Từ mỗi đỉnh trong $n$ đỉnh, kẻ được $(n - 3)$ đường chéo tới các đỉnh không kề; chia đôi vì mỗi đường chéo được đếm $2$ lần: $\\frac{n(n-3)}{2}$.',
        'Các đường chéo xuất phát từ $1$ đỉnh chia đa giác thành đúng $(n - 2)$ tam giác, nên tổng góc trong bằng $(n - 2) \\cdot 180^\\circ$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('lục giác đều')) {
    return {
      method: 'Chia lục giác đều thành 6 tam giác đều cạnh a chung tâm O',
      steps: [
        'Nối tâm $O$ với $6$ đỉnh của lục giác đều, mỗi góc ở tâm bằng $360^\\circ / 6 = 60^\\circ$ nên tạo thành $6$ tam giác đều cạnh $a$.',
        'Từ đó suy ngay ra $P = 6a$, $R = a$, đường chéo lớn $2a$, và diện tích $S = 6 \\cdot \\frac{a^2\\sqrt{3}}{4} = \\frac{3\\sqrt{3}}{2}a^2$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('định lý sin') && (nameLow.includes('ngoại tiếp') || nameLow.includes('mở rộng'))) {
    return {
      method: 'Dựng đường kính ngoại tiếp & Chứng minh a/sin A = 2R',
      steps: [
        'Kẻ đường kính $BD$ của đường tròn ngoại tiếp $(O, R)$, khi đó $\\widehat{BCD} = 90^\\circ$ và $\\widehat{D} = \\widehat{A}$ (hoặc $180^\\circ - \\widehat{A}$) nên $a = BC = 2R\\sin A$.',
        'Kết hợp với $S = \\frac{1}{2}ab\\sin C$ và $\\sin C = \\frac{c}{2R}$ thu ngay $S = \\frac{abc}{4R}$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('pythagore') || hay.includes('a^2 + b^2 = c^2')) {
    return {
      method: 'Chứng minh diện tích 4 tam giác vuông trong hình vuông cạnh (a + b)',
      steps: [
        'Xếp $4$ tam giác vuông cạnh $(a, b, c)$ bên trong hình vuông lớn cạnh $(a + b)$ theo hai cách khác nhau.',
        'Phần diện tích trống ở cách 1 là $c^2$, ở cách 2 là $a^2 + b^2$, suy ra ngay $a^2 + b^2 = c^2$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('thales') || nameLow.includes('đồng dạng')) {
    return {
      method: 'So sánh tỉ số diện tích hai tam giác có chung chiều cao',
      steps: [
        'Vì $MN \\parallel BC$, hai tam giác $\\triangle MNB$ và $\\triangle MNC$ có chung đáy $MN$ và cùng chiều cao nên $S_{MNB} = S_{MNC}$.',
        'Chia hai vế cho $S_{AMN}$ thu được ngay tỉ lệ đoạn thẳng $\\frac{AM}{MB} = \\frac{AN}{NC}$ và $\\frac{S_{AMN}}{S_{ABC}} = k^2$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (
    lesson.branch === 'geometry' &&
    (nameLow.includes('hình hộp') ||
      nameLow.includes('hình lập phương') ||
      nameLow.includes('hình trụ') ||
      nameLow.includes('hình nón') ||
      nameLow.includes('hình cầu') ||
      nameLow.includes('hình chóp'))
  ) {
    return {
      method: 'Phân tích lưới khai triển mặt xung quanh & Nguyên lý Cavalieri 3D',
      steps: [
        'Trải mặt xung quanh thành hình phẳng (chữ nhật cho trụ/hộp, quạt tròn cho nón, tam giác cho chóp) để tính $S_{\\text{xq}}$ và $S_{\\text{tp}}$.',
        'So sánh tiết diện cắt ngang ở cùng độ cao (Cavalieri) chứng minh thể tích hình chóp/nón luôn bằng đúng $\\frac{1}{3} S_{\\text{đáy}} \\cdot h$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (
    lesson.branch === 'geometry' &&
    (nameLow.includes('nội tiếp') || nameLow.includes('tiếp tuyến') || nameLow.includes('phương tích') || nameLow.includes('ptolemy'))
  ) {
    return {
      method: 'Biến đổi góc ở tâm & Tam giác đồng dạng trong đường tròn',
      steps: [
        'Xét các tam giác cân tạo bởi hai bán kính $OA = OB = R$ suy ra góc nội tiếp bằng nửa góc ở tâm chắn cùng cung.',
        'Từ các cặp góc nội tiếp bằng nhau suy ra các cặp tam giác đồng dạng ($\\triangle MAC \\sim \\triangle MDB$) để rút ra phương tích và Ptolemy.',
      ],
      qedTeX: entry.tex,
    };
  }

  // =========================================================================
  // 8. CORE ALGEBRA: QUADRATIC/VIETE, LOGS, PROGRESSIONS, COMBINATORICS, COMPLEX, PROB
  // =========================================================================
  if (nameLow.includes('viète') || nameLow.includes('delta') || nameLow.includes('nghiệm') && lesson.id.includes('quadratic')) {
    return {
      method: 'Phân tích nhân tử a(x - x₁)(x - x₂) & Hoàn thành bình phương',
      steps: [
        'Hoàn thành bình phương $a\\left(x + \\frac{b}{2a}\\right)^2 = \\frac{b^2 - 4ac}{4a}$ rút ngay công thức nghiệm $x_{1,2} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}$.',
        'Đồng nhất hệ số của $ax^2 + bx + c = a(x - x_1)(x - x_2)$ thu được định lý Viète $x_1 + x_2 = -b/a$ và $x_1 x_2 = c/a$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('logarit') || hay.includes('\\log_a')) {
    return {
      method: 'Chuyển về định nghĩa mũ a^u = x và dùng quy tắc lũy thừa',
      steps: [
        'Đặt $u = \\log_a x \\iff x = a^u$ và $v = \\log_a y \\iff y = a^v$ ($0 < a \\ne 1,\\; x, y > 0$).',
        'Từ $xy = a^{u+v}$, $x/y = a^{u-v}$, $x^\\alpha = a^{\\alpha u}$, lấy $\\log_a$ hai vế suy ra trực tiếp toàn bộ quy tắc logarit và đổi cơ số.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('cấp số cộng') || nameLow.includes('cấp số nhân') || nameLow.includes('csn') || nameLow.includes('csc')) {
    return {
      method: 'Quy nạp theo công sai d / công bội q & Nhân hai vế tính tổng',
      steps: [
        'Với CSC: cộng dồn $u_n = u_1 + (n-1)d$ và ghép cặp đối xứng đầu–cuối kiểu Gauss cho $S_n = \\frac{n(u_1+u_n)}{2}$.',
        'Với CSN: $u_n = u_1 q^{n-1}$; lấy $S_n - q S_n = u_1(1 - q^n) \\implies S_n = u_1\\frac{1-q^n}{1-q}$ (khi $|q| < 1, n \\to \\infty$ thì $q^n \\to 0$).',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('số phức') || nameLow.includes('môđun') || nameLow.includes('moivre') || nameLow.includes('căn bậc n') || nameLow.includes('quỹ tích')) {
    return {
      method: 'Biểu diễn hình học trên mặt phẳng phức & Dạng lượng giác Euler',
      steps: [
        'Viết $z = a + bi = r(\\cos\\varphi + i\\sin\\varphi) = r e^{i\\varphi}$ với $r = |z| = \\sqrt{a^2+b^2}$.',
        'Phép nhân hai số phức nhân môđun và cộng argument, quy nạp bậc $n$ cho $z^n = r^n e^{in\\varphi}$; khoảng cách $|z - z_0|$ cho ngay các quỹ tích hình học.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('bayes') || nameLow.includes('xác suất toàn phần') || nameLow.includes('xác suất có điều kiện')) {
    return {
      method: 'Phân hoạch không gian mẫu Ω thành các biến cố xung khắc đôi một',
      steps: [
        'Từ định nghĩa $P(A \\cap B) = P(A)P(B\\mid A) = P(B)P(A\\mid B)$, chia hai vế cho $P(B) > 0$ thu ngay $P(A\\mid B) = \\frac{P(A)P(B\\mid A)}{P(B)}$.',
        'Phân tách $B = \\bigcup_{i=1}^n (B \\cap A_i)$ cho công thức xác suất toàn phần $P(B) = \\sum P(A_i)P(B\\mid A_i)$, thay vào mẫu số thu công thức Bayes.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('bernoulli') || nameLow.includes('phân phối nhị thức')) {
    return {
      method: 'Đếm số cách chọn k phép thử thành công trong n phép thử độc lập',
      steps: [
        'Có $C_n^k = \\binom{n}{k}$ cách chọn $k$ lần thành công trong $n$ phép thử; mỗi kịch bản cụ thể có xác suất $p^k (1 - p)^{n-k}$ do độc lập.',
        'Cộng các kịch bản xung khắc cho $P(X = k) = \\binom{n}{k}p^k(1-p)^{n-k}$; dùng biến chỉ thị $X = \\sum I_i$ suy ra ngay $\\mathbb{E}[X] = np,\\; \\text{Var}(X) = np(1-p)$.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('catalan') || nameLow.includes('stars') || nameLow.includes('nghiệm nguyên')) {
    return {
      method: 'Song ánh tổ hợp (Nguyên lý phản xạ André / Vách ngăn Stars & Bars)',
      steps: [
        'Thiết lập song ánh giữa đối tượng cần đếm và các xâu nhị phân gồm $n$ ngôi sao và $k - 1$ vách ngăn (hoặc đường đi lưới Dyck không cắt đường $y = x$).',
        'Sử dụng công thức tổ hợp $\\binom{N}{K}$ (và trừ đi các đường xấu qua phép phản xạ) cho ra ngay kết quả đóng.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('wilson') || nameLow.includes('lte') || nameLow.includes('legendre') || nameLow.includes('trung hoa') || nameLow.includes('fermat') || nameLow.includes('hàm phi euler')) {
    return {
      method: 'Nhóm nhân các lớp thặng dư nguyên tố cùng nhau (ℤ/nℤ)* & Định giá p-adic v_p',
      steps: [
        'Xét hệ thặng dư thu gọn modulo $n$ gồm $\\varphi(n)$ phần tử: phép nhân với $a$ ($\\gcd(a, n) = 1$) là một hoán vị của hệ, suy ra $a^{\\varphi(n)} \\equiv 1 \\pmod n$ (Fermat khi $n = p$).',
        'Với số mũ $p$-adic $v_p$: tách nhân tử $(x^n - y^n) = (x - y)(x^{n-1} + \\dots + y^{n-1})$ và dùng quy nạp theo $v_p(n)$ chứng minh bổ đề LTE.',
      ],
      qedTeX: entry.tex,
    };
  }
  if (nameLow.includes('ma trận') || nameLow.includes('định thức') || nameLow.includes('cramer')) {
    return {
      method: 'Tính đa tuyến tính thay phiên của định thức det(A)',
      steps: [
        'Mỗi phép biến đổi tuyến tính $A$ biến hai vectơ cơ sở thành hai cột của $A$, nên diện tích hình bình hành ảnh nhân đúng hệ số $|\\det(A)|$.',
        'Trong hệ phương trình $A\\vec{x} = \\vec{c}$, thay cột thứ $i$ bởi $\\vec{c}$ và dùng tính tuyến tính của định thức suy ra ngay $x_i = D_{x_i} / D$.',
      ],
      qedTeX: entry.tex,
    };
  }

  // =========================================================================
  // 9. INEQUALITIES (Strictly exclude functional equations & MVT!)
  // =========================================================================
  if (
    nameLow.includes('bất đẳng thức') ||
    nameLow.includes('bđt') ||
    nameLow.includes('am-gm') ||
    nameLow.includes('cauchy-schwarz') ||
    nameLow.includes('hölder') ||
    nameLow.includes('holder') ||
    nameLow.includes('schur') ||
    nameLow.includes('muirhead') ||
    nameLow.includes('jensen') ||
    nameLow.includes('karamata') ||
    nameLow.includes('nesbitt') ||
    nameLow.includes('chebyshev') ||
    nameLow.includes('hoán vị') && lesson.id.includes('holder')
  ) {
    return {
      method: 'Biến đổi tương đương không âm / Chuẩn hóa & BĐT cổ điển (AM-GM, Cauchy-Schwarz)',
      steps: [
        'Đưa hiệu $(VT - VP)$ về tổng các bình phương không âm hoặc chuẩn hóa (tổng bằng $1$ / tích bằng $1$) rồi áp dụng AM-GM, Cauchy-Schwarz hoặc tính lồi.',
        'Kiểm tra dấu bằng trên bề mặt 3D bên phải: khoảng cách giữa hai mặt cong bằng $0$ đúng tại điểm cực trị đối xứng.',
      ],
      qedTeX: entry.tex,
    };
  }

  // =========================================================================
  // Không lấy bước đầu của một định lý khác để làm chứng minh.
  const parts = entry.tex.split(/\\(?:iff|Rightarrow|implies)|=/);
  const goal = parts.length===2
    ? 'Phân tách hai biểu thức $'+parts[0]+'$ và $'+parts[1]+'$. Xác định giả thiết cần dùng trước khi biến đổi.'
    : 'Ghi lại giả thiết và kết luận của “'+entry.name+'”.';
  return {
    guide: true,
    method: 'Hướng tiếp cận · '+entry.name,
    steps: [goal,entry.note || 'Đối chiếu điều kiện với bài “'+lesson.title+'”.',
      'Mở Gia sư để phân tích từng bước. Mô hình chỉ minh họa, chưa thay thế chứng minh.'],
    qedTeX:entry.tex,
  };
}
