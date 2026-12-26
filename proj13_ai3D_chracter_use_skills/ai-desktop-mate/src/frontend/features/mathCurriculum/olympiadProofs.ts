import type { ResolvedFormulaProof } from './formulaProofResolver';

// Các bước độc lập để đọc trên màn hình, in bài và ôn tập dùng cùng một lập luận.
// Tham khảo Bart Michels, Zsigmondy's Theorem và D. Zagier, Newman's Short Proof of the Prime Number Theorem.
type Proof = Pick<ResolvedFormulaProof,'method'|'steps'>;
export const extendedProofs:Readonly<Record<string,Proof>>={
  'imo-nt-lte-orders|Định lý Zsigmondy (Ước nguyên tố mới)':{
    method:'Tách nhân tử chia đường tròn và chặn ước cũ',
    steps:[
      'Gọi Dₘ = aᵐ − bᵐ với a > b > 0 nguyên tố cùng nhau. Khi n = 2, phần mới là a + b. Ước chung của a + b và a − b chia 2. Vì thế có ước nguyên tố mới đúng khi a + b không phải lũy thừa của 2.',
      'Xét n > 2. Đặt Fₙ = ∏(a − bζ) với ζ chạy qua các căn nguyên thủy bậc n của 1. Phân nhóm các nghiệm theo cấp cho Dₘ = ∏ $F_d$ với d chạy qua các ước của m. Đa thức tạo bởi các căn nguyên thủy có hệ số nguyên bằng quy nạp, vì mỗi bước chia một đa thức nguyên cho đa thức đơn nhất nguyên và không dư. Do đó Fₙ là số nguyên dương.',
      'Viết vₚ cho số mũ của p trong phân tích nguyên tố. Với p lẻ chia Dₙ, cả a và b đều khả nghịch modulo p. Gọi r là cấp của a/b. Ta có r chia p − 1, và p chia Dₘ đúng khi r chia m.',
      'Khi m = rk, ta có vₚ(Dₘ) = vₚ(Dᵣ) + vₚ(k). Thật vậy, nếu p chia U − V nhưng không chia UV, nâng lên mũ nguyên tố cùng nhau với p giữ nguyên số mũ do tổng nhân tử còn lại khác 0 modulo p. Nâng lên mũ p làm tăng đúng một do trong khai triển (V + (U − V)) mũ p, số hạng tuyến tính có định giá nhỏ nhất duy nhất.',
      'So sánh số mũ ở hai vế của tích Dₘ. Phần vₚ(Dᵣ) thuộc Fᵣ, mỗi F ở chỉ số r nhân lũy thừa dương của p nhận đúng một, các chỉ số khác nhận 0. Phân bổ này là duy nhất vì trừ các đóng góp tại ước thực sự sẽ xác định phần còn lại.',
      'Nếu 2 chia Dₙ thì a,b cùng lẻ. Mũ lẻ giữ nguyên định giá tại 2. Lần bình phương đầu thêm v₂(a+b), mỗi lần tiếp theo thêm đúng 1 do bình phương số lẻ bằng 1 modulo 8. Bởi vậy với n > 2, số 2 chỉ xuất hiện trong Fₙ khi n là lũy thừa của 2, với số mũ 1.',
      'Vậy mỗi ước cũ p của Fₙ phải là ước nguyên tố lớn nhất P của n và chỉ xuất hiện một lần. Với p lẻ điều này do n = r·pʲ, j ≥ 1 và r chia p − 1. Nếu không có ước mới thì Fₙ ≤ P.',
      'Ta chứng minh điều ngược lại bằng chặn dưới. Với mỗi ζ, bình phương môđun của a − bζ bằng (a − b)² + 2ab(1 − Re ζ), ít nhất bằng trường hợp (2,1), và lớn hơn nếu (a,b) khác (2,1).',
      'Đảo tích theo Möbius tại (2,1) cho Fₙ(2,1) = $2^{φ(n)}$ $∏_{d|n}$(1 − $2^{-d}$)$^{μ(n/d)}$. Công thức thu được bằng nhân các $D_d$ với mũ μ(n/d), vì tổng μ trên các ước của m bằng 0 khi m > 1 và bằng 1 khi m = 1. Số mũ của 2 là φ(n) theo bù trừ.',
      'Bỏ các nhân tử ở mẫu rồi thêm các nhân tử còn thiếu cho chặn dưới lớn hơn $2^{φ(n)}$/4. Quả vậy tích vô hạn từ d = 1 lớn hơn hoặc bằng (1/2)(3/4)(1 − $∑_{d≥3}$$2^{-d}$) = 9/32.',
      'Vì φ(n) ≥ P − 1, nếu P ≥ 7 thì $2^{P−1}$/4 > P. Với P = 5 chỉ cần xét φ(n) = 4, tức n = 5,10. Với P = 3 chỉ cần xét φ(n) = 2, tức n = 3,6. Với P = 2 chỉ còn n = 4. Các danh sách theo ngay từ φ(pᵏ) = $p^{k−1}$(p−1) và tính nhân.',
      'Tại n = 3,4,5,6,10, các giá trị Fₙ(2,1) lần lượt là 7,5,31,3,11. Chỉ n = 6 cho dấu bằng với P, và phải có (a,b) = (2,1). Khi ấy 63 = 3²·7, hai ước đã xuất hiện ở số mũ 2 và 3. Điều này xác nhận chính xác hai ngoại lệ.',
    ],
  },
  'imo-comb-graph-ramsey-turan|Các số Ramsey kinh điển':{
    method:'Chứng minh từng cận trên và dựng cách tô cho từng cận dưới',
    steps:[
      'Gọi cạnh đỏ là cạnh của đồ thị G, cạnh xanh là cạnh của đồ thị bù. R(s,t) là số đỉnh nhỏ nhất buộc có s đỉnh đôi một nối đỏ hoặc t đỉnh đôi một nối xanh.',
      'R(3,3) ≤ 6. Từ một đỉnh có ít nhất ba cạnh cùng màu, giả sử đỏ. Một cạnh đỏ giữa ba đầu kia khép tam giác đỏ, nếu không có thì ba đỉnh đó tạo tam giác xanh. Trên năm đỉnh, tô đỏ chu trình năm cạnh và tô xanh phần bù. Mỗi màu đều là chu trình năm, nên R(3,3) = 6.',
      'R(3,4) ≤ 9. Giả sử chín đỉnh không có tam giác đỏ và không có bộ bốn xanh. Mỗi đỉnh có tối đa ba láng giềng đỏ vì chúng đôi một nối xanh. Cũng không thể có sáu láng giềng xanh, do định lý vừa chứng minh cho một tam giác xanh trong đó, ghép với đỉnh ban đầu ra bộ bốn xanh. Vậy mọi bậc đỏ đều là 3, trái với tổng bậc 27 phải chẵn.',
      'Trên tám đỉnh tô đỏ chu trình và bốn đường kính. Ba láng giềng đỏ của mỗi đỉnh đôi một không kề đỏ. Bốn đỉnh tránh cạnh đỏ của chu trình buộc cách đều, nên chứa một đường kính đỏ. Đây là cận dưới R(3,4) ≥ 9.',
      'R(4,4) ≤ 18. Trong 17 cạnh từ một đỉnh có ít nhất chín cạnh một màu, giả sử đỏ. Áp dụng R(3,4) cho chín đầu kia. Tam giác đỏ ghép với đỉnh ban đầu cho bộ bốn đỏ, còn bộ bốn xanh đã đủ.',
      'Dựng trên 17 đỉnh đánh số theo modulo 17. Tô đỏ khi hiệu thuộc S = {±1, ±2, ±4, ±8}, còn lại tô xanh. Nhân các đỉnh với 3 đổi hai màu vì 3S là phần bù của S trong các phần tử khác 0. Chỉ cần loại bộ bốn đỏ.',
      'Nếu có bộ bốn đỏ, tịnh tiến rồi nhân với nghịch đảo của một hiệu đỏ để hai đỉnh về 0 và 1. Các phép này giữ màu do S là nhóm nhân sinh bởi 2. Láng giềng đỏ chung của 0 và 1 chỉ có 2, 9, 16. Các hiệu 7 và 14 đều ngoài S. Không thể chọn hai đỉnh còn lại, nên R(4,4) = 18.',
      'Với ba màu trên 17 đỉnh, ít nhất sáu cạnh từ một đỉnh cùng màu. Nếu sáu đầu kia có cạnh màu đó ta xong. Nếu không, áp dụng R(3,3) cho hai màu còn lại. Suy ra R(3,3,3) ≤ 17.',
      'Để đạt cận dưới, lấy 16 vectơ nhị phân bốn chiều, cộng từng tọa độ modulo 2. Gọi e₁,…,e₄ là các vectơ đơn vị, e₅ là tổng của chúng. Quan hệ duy nhất khác rỗng có tổng 0 giữa năm vectơ là lấy cả năm, vì bốn vectơ đầu độc lập.',
      'Mười lăm vectơ khác 0 gồm năm eᵢ và mười tổng eᵢ + eⱼ với i < j, đôi một khác nhau nhờ quan hệ trên. Tô cạnh uv theo u + v. Dùng màu thứ nhất cho năm eᵢ. Với các tổng đôi, dùng màu thứ hai khi ij thuộc chu trình 123451 và màu thứ ba cho năm cạnh bù, cũng là một chu trình năm.',
      'Ba nhãn cạnh của tam giác luôn khác nhau và có tổng 0. Ba eᵢ không thể như vậy. Với ba tổng đôi, mỗi chỉ số phải xuất hiện chẵn lần, vì tổng số lần xuất hiện là sáu nên không thể cả năm chỉ số đều lẻ. Ba cạnh phân biệt có mọi bậc chẵn phải tạo tam giác, điều không xảy ra trong chu trình năm. Cách tô trên 16 đỉnh hoàn tất cận dưới.',
    ],
  },
  'imo-nt-arithmetic-functions-dirichlet|Định lý số nguyên tố (PNT)':{
    method:'Phương pháp Newman – Zagier, dùng giải tích phức và công thức tích phân Cauchy',
    steps:[
      'Đặt θ(x) = $∑_{p≤x}$ ln p, tổng trên các số nguyên tố. Mỗi p thuộc (m,2m] chia hệ số nhị thức C(2m,m) ≤ 4ᵐ. Vì vậy θ(2m) − θ(m) ≤ 2m ln 2. Cộng tại các lũy thừa của 2 rồi dùng tính tăng của θ cho θ(x) = O(x).',
      'Với Re s > 1, đặt ζ(s) = $∑_{n≥1}n^{-s}$. Tích phân từng khoảng đơn vị cho ζ(s) = s$∫₁^∞$ ⌊u⌋ $u^{-s−1}$du = s/(s−1) − s$∫₁^∞$ (u−⌊u⌋)$u^{-s−1}$du. Tích phân sau hội tụ đều trên mọi tập compact trong Re s > 0, nên ζ tiếp tục phân hình đến đó, chỉ có cực đơn tại 1 với thặng dư 1.',
      'Phân tích duy nhất ra số nguyên tố cho tích Euler hội tụ tuyệt đối khi Re s > 1. Lấy log môđun với s = σ + it thu được ln|ζ(s)| = $∑_{p,k≥1}$ cos(kt ln p)/(k $p^{kσ}$), với p nguyên tố.',
      'Dùng 3 + 4cos u + cos 2u = 2(1 + cos u)² ≥ 0 trong tổng trên suy ra |ζ(σ)|³ |ζ(σ+it)|⁴ |ζ(σ+2it)| ≥ 1. Nếu ζ(1+it) = 0 với t khác 0, vế trái là O(σ−1) khi σ giảm về 1, mâu thuẫn. Vậy không có nghiệm trên đường thẳng này.',
      'Đặt Φ(s) = ∑ₚ (ln p)$p^{-s}$. Đạo hàm log tích Euler cho −ζ′/ζ = Φ(s) + ∑ₚ (ln p)/(pˢ(pˢ−1)). Tổng sau chỉnh hình khi Re s > 1/2 bởi so sánh trên compact với ∑ (ln n)/$n^{1+ε}$. Vì vậy Φ(s) − 1/(s−1) chỉnh hình quanh mỗi điểm Re s ≥ 1, kể cả cực vừa khử.',
      'Ta chứng minh bổ đề cần dùng. Nếu |f(t)| ≤ M trên [0,∞), f khả tích địa phương và G(z) = $∫₀^∞$ f(t)$e^{-zt}$dt tiếp tục chỉnh hình qua mọi điểm trục ảo, thì $∫₀^T$ f(t)dt tiến tới G(0). Đặt $G_T$ là cùng tích phân cắt tại T, một hàm nguyên.',
      'Cố định R > 0. Dùng Cauchy cho (G − $G_T$)(z)$e^{Tz}$(1 + z²/R²)/z trên biên gồm nửa đường tròn phải bán kính R và đường về từ iR tới −iR nằm hơi bên trái trục ảo. Đường về chọn trong miền chỉnh hình nhờ tính compact của đoạn trục ảo. Tích phân chia 2πi bằng G(0) − $G_T$(0).',
      'Trên cung phải, u = Re z > 0 và |(G − $G_T$)$e^{Tz}$| ≤ M/u. Trên đường tròn ta có |1 + z²/R²| = 2|u|/R, nên đóng góp sau chia 2π không quá M/R. Hai đầu cung lấy theo giới hạn.',
      'Ở đường về, tách hai tích phân. Phần $G_T$ biến dạng sang nửa đường tròn trái vì không đi qua 0. Khi u < 0, |$G_T$ $e^{Tz}$| ≤ $∫₀^T$ M $e^{(T−t)u}$dt ≤ M/|u|. Do đó phần này cũng không quá M/R. Phần G trên đường về cố định tiến tới 0 theo hội tụ bị chặn vì $e^{Tz}$ tắt ở mọi điểm trong đường trừ hai đầu mút.',
      'Cho T tăng vô hạn, giới hạn trên của |G(0) − $G_T$(0)| không quá 2M/R. Cho R tăng vô hạn, ta được bổ đề.',
      'Áp dụng cho f(t) = $e^{-t}$θ(eᵗ) − 1, bị chặn theo bước đầu. Đổi thứ tự tổng và tích phân khi Re z > 0 cho G(z) = Φ(1+z)/(1+z) − 1/z. Phần cực triệt tiêu tại 0, còn lại chỉnh hình quanh trục ảo. Đổi u = eᵗ trong kết luận bổ đề, suy ra $∫₁^∞$ (θ(u) − u)/u² du hội tụ.',
      'Nếu θ(x) ≥ (1+δ)x dọc một dãy ra vô hạn, trên [x,(1+δ/2)x] ta có θ(u) − u ≥ δx/2. Tích phân trên đoạn ấy ít nhất δ²/(4(1+δ/2)²), trái tiêu chuẩn Cauchy. Nếu θ(x) ≤ (1−δ)x với 0 < δ < 1 thì xét [(1−δ/2)x,x], tích phân không quá −δ²/4. Vậy θ(x)/x tiến tới 1.',
      'Cuối cùng θ(x) ≤ π(x) ln x. Với 0 < α < 1, các số nguyên tố lớn hơn $x^α$ có log lớn hơn α ln x, nên π(x) ≤ $x^α$ + θ(x)/(α ln x). Chia hai chặn cho x/ln x, lấy giới hạn rồi cho α tăng tới 1. Hai chặn cùng cho 1.',
    ],
  },
};
