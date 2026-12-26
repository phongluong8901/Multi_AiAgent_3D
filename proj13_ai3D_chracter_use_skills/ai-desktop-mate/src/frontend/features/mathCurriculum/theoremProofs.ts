// Các định lý viện dẫn được nêu tách biệt để biết mỗi suy luận cần kiến thức nào.
export interface ProofPath {
  method: string;
  steps: string[];
  requires?: string;
  reference?: string;
}
export interface ProofSet extends ProofPath { alternatives?: ProofPath[] }

const descent:ProofPath = {
  method: 'Hạ vô hạn trên số nhân m',
  requires: 'Tính chất số nguyên tố, phép chia có dư và phép nhân quaternion.',
  steps: [
    'Gọi N(u) là tổng bình phương bốn tọa độ nguyên của quaternion u. Liên hợp đổi dấu ba tọa độ cuối, nên u·ū=N(u). Do liên hợp đảo thứ tự tích, N(uv)=u·v·v̄·ū=N(u)N(v). Vì vậy chỉ cần biểu diễn từng số nguyên tố. 0, 1, 2 lần lượt là chuẩn của 0, 1, 1+i.',
    'Với p nguyên tố lẻ, mỗi tập dư x² và −1−y² có (p+1)/2 phần tử khi x,y chạy từ 0 đến (p−1)/2. Chúng phải giao nhau. Do đó 1+x²+y² là bội dương của p nhỏ hơn p².',
    'Chọn m nhỏ nhất dương sao cho mp=N(u). Ta có m<p. Nếu m chẵn, số lượng tọa độ lẻ là số chẵn nên ghép được hai cặp cùng tính chẵn lẻ. Thay mỗi cặp (a,b) bởi ((a+b)/2,(a−b)/2) làm chuẩn giảm một nửa. Điều này trái với tối tiểu.',
    'Giả sử m>1 lẻ. Chọn v bằng cách thay từng tọa độ của u bởi số dư có trị tuyệt đối ≤(m−1)/2 modulo m. Khi ấy N(v)=mr và N(v)≤(m−1)²<m². Nếu v=0 thì m² chia mp, vô lý vì 1<m<p. Vậy 0<r<m.',
    'Từng tọa độ của u·v̄ chia hết cho m vì u·v̄≡u·ū≡0 modulo m. Quaternion nguyên w=u·v̄/m có chuẩn (mp)(mr)/m²=rp. Mâu thuẫn với lựa chọn m.',
    'Vậy m=1 và p là tổng bốn bình phương. Nhân các biểu diễn theo phân tích thừa số nguyên tố, cho phép lặp thừa số, ta được mọi số tự nhiên.'
  ]
};
const lattice:ProofPath = {
  method: 'Điểm nguyên trong quả cầu bốn chiều',
  requires: 'Định lý Minkowski cho mạng đầy đủ, thể tích quả cầu bốn chiều và đồng nhất thức bốn bình phương Euler.',
  steps: [
    'Theo đồng nhất thức Euler, tích của hai tổng bốn bình phương lại có dạng đó. Các số 0, 1, 2 có biểu diễn hiển nhiên, nên xét p nguyên tố lẻ.',
    'Modulo p có (p+1)/2 số chính phương kể cả 0. Hai tập gồm các số chính phương và các số −1 trừ số chính phương giao nhau vì tổng kích thước là p+1. Chọn a,b sao cho a²+b²≡−1.',
    'Xét mạng nguyên gồm (x,y,z,w) thỏa z≡ax+by và w≡bx−ay modulo p. Cơ sở (1,0,a,b), (0,1,b,−a), (0,0,p,0), (0,0,0,p) cho thể tích ô cơ sở p².',
    'Với mọi điểm mạng, z²+w²≡(a²+b²)(x²+y²). Tổng bốn bình phương vì thế chia hết cho p.',
    'Quả cầu tâm 0 có bình phương bán kính 1,9p là khối lồi đối xứng có thể tích π²(1,9p)²/2 > 16p². Theo Minkowski nó chứa điểm mạng khác 0.',
    'Chuẩn bình phương của điểm này là bội của p, dương và nhỏ hơn 2p nên bằng p. Tính nhân ở bước đầu hoàn tất chứng minh.'
  ]
};

export const theoremProofs:Record<string,ProofSet>={
  "imo-geo-nine-point-feuerbach|Định lý Feuerbach (Nội tiếp)":{
    method:'Trọng số của tâm trên đường tròn ngoại tiếp',
    requires:'Công thức Heron, tam giác không suy biến. Với tam giác đều, hai đường tròn trùng nhau.',
    steps:[
      'Lấy tâm ngoại tiếp O làm gốc. Viết a=BC, b=CA, c=AB và s=(a+b+c)/2. Do (B+C) vuông góc (B−C), trực tâm là H=A+B+C. Tâm chín điểm N=H/2 vì đường tròn qua ba trung điểm là ảnh của đường tròn ngoại tiếp qua phép vị tự tỉ số −1/2 tâm trọng tâm.',
      'Diện tích các tam giác IBC, ICA, IAB tỉ lệ a,b,c vì có cùng chiều cao r. Do đó I=(aA+bB+cC)/(2s). Đặt x=s−a, y=s−b, z=s−c. Suy ra 2(N−I)=(xA+yB+zC)/s và x+y+z=s.',
      'Bình phương độ dài, dùng A·B=R²−c²/2 và hai hệ thức tương tự, được 4NI²=R²−[xyc²+yza²+zxb²]/s².',
      'Thay c=x+y, a=y+z, b=z+x. Nhân khai triển cho xyc²+yza²+zxb²=s(abc−4xyz). Từ Δ=rs=abc/(4R) và Δ²=sxyz suy ra abc=4Rrs, xyz=r²s.',
      'Vậy 4NI²=R²−4Rr+4r². Do (x+y)(y+z)(z+x)≥8xyz nên R≥2r, dấu bằng chỉ khi x=y=z. Suy ra NI=R/2−r. Nếu tam giác không đều, khoảng cách tâm bằng hiệu dương hai bán kính, tức hai đường tròn tiếp xúc trong.'
    ]
  },
  "g11-geo-solids-complete|Bất đẳng thức đẳng chu 3D":{
    method:'Thể tích lớp song song ngoài',
    requires:'Brunn–Minkowski trong không gian ba chiều. Xét khối compact có thể tích dương và biên trơn C². Với khối lồi có thể dùng công thức Steiner.',
    steps:[
      'Gọi K là khối cần xét, B là cầu đặc đơn vị, V(t) là thể tích của K+tB. Đây là tập các điểm cách K không quá t, nên V(0)=V.',
      'Với t nhỏ, lớp ngoài được tham số hóa theo pháp tuyến đơn vị ν bằng (u,h) ↦ u+hν(u), u thuộc biên và 0<h≤t. Biên nhúng trơn compact có lân cận ống nên biểu diễn là duy nhất. Theo hai hướng cong chính, hệ số thể tích là (1+hκ₁)(1+hκ₂)=1+O(h) đều trên biên.',
      'Tích phân theo h rồi trên mặt cho V(t)=V+St+O(t²). Với khối lồi, chính hệ số bậc nhất trong công thức Steiner cũng bằng S.',
      'Brunn–Minkowski cho V(t)^(1/3) ≥ V^(1/3)+t(4π/3)^(1/3). Trừ V^(1/3), chia t>0 rồi cho t giảm về 0 thu được S/(3V^(2/3)) ≥ (4π/3)^(1/3).',
      'Lập phương và nhân 27V² cho S³≥36πV². Với cầu bán kính R, thay S=4πR² và V=4πR³/3 được đẳng thức, nên cận là tối ưu.'
    ]
  },
  "imo-geo-harmonic-pole-polar|Định lý Pascal (Lục giác nội tiếp)":{
    method:'Hai đa thức bậc ba trên cùng một conic',
    requires:'Tọa độ xạ ảnh và sáu đỉnh phân biệt trên một conic không suy biến. Giao của hai đường song song được hiểu là điểm ở vô cực.',
    steps:[
      'Đặt ℓXY là dạng tuyến tính của đường XY. Xét U=ℓAB·ℓCD·ℓEF và V=ℓBC·ℓDE·ℓFA. Cả hai đều triệt tiêu tại sáu đỉnh.',
      'Đổi tọa độ xạ ảnh để conic có phương trình XZ=Y², tham số (u²,uv,v²). Hạn chế U và V lên conic cho hai dạng nhị phân bậc sáu khác 0. Mỗi dạng có cùng sáu nghiệm xạ ảnh phân biệt, nên tỉ lệ với nhau theo một hằng số λ.',
      'Vì thế U−λV chia hết cho XZ−Y². Thật vậy, thay từng thừa số XZ bởi Y² modulo XZ−Y². Phần dư là tổ hợp các đơn thức bậc ba không đồng thời chứa X,Z. Sau tham số hóa chúng cho bảy đơn thức khác nhau u⁶,u⁵v,…,v⁶ nên mọi hệ số dư bằng 0.',
      'Viết U−λV=(XZ−Y²)L. L tuyến tính khác 0 vì U và V có các nhân tử đường thẳng khác nhau. Ba giao của các cạnh đối đều là nghiệm chung của U,V.',
      'Mỗi giao nằm ngoài conic vì hai dây tương ứng không có chung đầu mút và một đường chỉ cắt conic ở tối đa hai điểm. Vì thế cả ba giao nằm trên L=0.'
    ]
  },
  "trans-geometry-dual-inversion|Chuyển đường tròn bàng tiếp A ↔ Mixtilinear":{
    method:'Đảo miền tiếp xúc qua đỉnh A',
    requires:'Iₐ là tâm đường tròn bàng tiếp đối diện A. Đường tròn hỗn tiếp trong tiếp xúc hai tia AB, AC và tiếp xúc trong với đường tròn ngoại tiếp.',
    reference:'On mixtilinear incircles, chương 1 · jbacaob.com/assets/pdf/mr_2_2020_mixtilinear.pdf',
    steps:[
      'Đặt b=AC, c=AB. Gọi T là đối xứng qua phân giác trong A rồi nghịch đảo tâm A phương tích bc. Hai phép giao hoán nên T² là đồng nhất. Do AB·AC=bc nên T hoán đổi B với C và hai tia AB, AC.',
      'Đường BC không qua A biến thành đường tròn qua A,B,C. Nửa mặt phẳng phía BC không chứa A biến thành phần trong đường tròn đó vì miền ở xa A biến về sát A và điểm A nằm trên đường tròn. Cụ thể, nếu BC có phương trình n·X=1 với A làm gốc, ảnh của n·X>1 thỏa |Y|²<bc·S(n)·Y, với S là phép đối xứng.',
      'Đĩa bàng tiếp đối diện A nằm trong góc A và ở phía bên kia BC, tiếp xúc BC cùng hai tia. Biên đĩa không đi qua A nên ảnh là một đường tròn. T bảo toàn tiếp xúc nên ảnh tiếp xúc cả hai tia và tiếp xúc trong với (ABC).',
      'Đảo lại, mọi đường tròn như thế biến thành đường tròn nằm trong góc A, tiếp xúc hai tia và tiếp xúc BC từ phía ngoài tam giác. Đó là đường tròn bàng tiếp duy nhất đối diện A. Tính đối hợp cho kết luận hai chiều.'
    ]
  },
  "imo-nt-quadratic-reciprocity|Định lý 4 bình phương Lagrange":{...descent,alternatives:[lattice]},
  "imo-nt-fibonacci-fermat|Định lý Lagrange Tổng bốn Bình phương":{...lattice,alternatives:[descent]},
  "imo-nt-pell-vieta-jumping|Định lý Catalan-Mihăilescu":{
    method:'Quy về số mũ nguyên tố và loại các khả năng đồng dư',
    requires:'Dùng các định lý Lebesgue, Ko Chao và bốn kết quả trung gian của Mihăilescu. Các kết quả về trường cyclotomic được viện dẫn.',
    reference:'H. Cohen, Démonstration de la conjecture de Catalan, §2, 5.4, 6.13, 7.7, 8.21 và phần kết · cmls.polytechnique.fr/xups/xups05-01.pdf',
    steps:[
      'Giả sử x,y,a,b là các số nguyên lớn hơn 1 với xᵃ−yᵇ=1. Chọn nguyên tố p chia a, q chia b. Đặt X=x^(a/p), Y=y^(b/q). Ta có Xᵖ−Yᑫ=1. Không thể p=q vì hiệu hai lũy thừa cùng số mũ lớn hơn 1 có thừa số X^(p−1)+…+Y^(p−1)>1.',
      'Nếu q=2, định lý Lebesgue loại nghiệm Xᵖ−Y²=1 với p lẻ. Nếu p=2, định lý Ko Chao về X²−Yᑫ=1 cho q=3, X=3, Y=2 trong miền dương. Vì 3 và 2 nguyên tố, a/p=b/q=1, nên (x,a,y,b)=(3,2,2,3).',
      'Giả sử p,q lẻ khác nhau. Với nghiệm nguyên khác 0, hệ quả 6.13 cho min(p,q)≥11. Theo định lý 8.21, p≡1 modulo q hoặc q≡1 modulo p. Có thể đổi vai nhờ (−Y)ᑫ−(−X)ᵖ=1, nên chọn p≡1 modulo q.',
      'Viết p=1+tq. Nhị thức Newton cho pᑫ≡1 modulo q². Định lý 5.4 cho p^(q−1)≡1 modulo q², nên pᑫ≡p modulo q². Do đó p=1+kq² với k nguyên dương.',
      'Định lý 7.7 cho p<4q², nên k chỉ có thể là 1, 2 hoặc 3. Nếu k lẻ thì p chẵn. Nếu k=2 thì q²≡1 modulo 3 kéo theo 3 chia p. Cả hai mâu thuẫn với p nguyên tố ≥11.',
      'Chỉ còn nghiệm đã tìm trong trường hợp p=2. Kiểm tra 3²−2³=9−8=1.'
    ]
  },
  "imo-nt-pell-vieta-jumping|Định lý Fermat lớn (Wiles 1995)":{
    method:'Phản chứng bằng đường cong Frey và hạ mức',
    requires:'Dùng trường hợp số mũ 3 của Euler, số mũ 4 bằng hạ vô hạn, định lý môđun bán ổn định của Wiles và Taylor–Wiles, cùng định lý hạ mức Mazur–Ribet cho đường cong Frey.',
    reference:'Ghi chú về công trình của Ribet, §4, đặc biệt 4.2.1, 4.2.3 và phần áp dụng cho Fermat · ub.edu/tn/notes/vol19-monograficRibet.pdf',
    steps:[
      'Nếu n có ước nguyên tố lẻ p, thay mỗi cơ số bởi lũy thừa n/p của nó để thu nghiệm với số mũ p. Nếu không, n≥3 là lũy thừa của 2 chia hết cho 4, nên thu nghiệm số mũ 4.',
      'Số mũ 3 bị loại bởi định lý Euler cho tổng hai lập phương. Số mũ 4 bị loại bởi kết quả mạnh hơn X⁴+Y⁴=Z² vô nghiệm dương, áp dụng với Z là bình phương của cơ số bên phải.',
      'Xét p≥5. Chia hết ước chung để được bộ nguyên thủy. Chuyển sang aᵖ+bᵖ+cᵖ=0 với ba số nguyên khác 0 đôi một nguyên tố cùng nhau. Đúng một số chẵn. Hoán vị để b chẵn và đổi dấu đồng thời nếu cần để a≡−1 modulo 4.',
      'Dựng E có phương trình Y²=X(X−aᵖ)(X+bᵖ). Các nghiệm vế phải khác nhau vì abc≠0, biệt thức của mô hình này bằng 16(abc)^(2p). Theo bổ đề Frey cho bộ đã chuẩn hóa, E bán ổn định trên Q, có số dẫn bằng tích các nguyên tố chia abc.',
      'Theo định lý môđun bán ổn định, E là môđun trọng số 2. Đối với chính họ Frey này, biểu diễn trên E[p] bất khả quy, hữu hạn tại p và có số dẫn ngoài p bằng 2. Đây là các kết quả địa phương và bất khả quy được viện dẫn trong tài liệu, không suy ra chỉ từ biệt thức.',
      'Định lý hạ mức Mazur–Ribet áp dụng cho biểu diễn ấy buộc tồn tại một dạng cusp khác 0 trọng số 2 mức 2, ký tự tầm thường.',
      'Nhưng không gian này có số chiều bằng giống của X₀(2). Công thức giống với chỉ số 3, một điểm elliptic cấp 2, không có điểm cấp 3 và hai cusp cho 1+3/12−1/4−2/2=0. Mâu thuẫn loại mọi p≥5 và hoàn tất phép quy về.'
    ]
  },
  "imo-nt-arithmetic-functions-dirichlet|Định đề Bertrand (Chebyshev)":{
    method:'Ước nguyên tố của hệ số nhị thức trung tâm',
    requires:'Công thức Legendre cho số mũ của nguyên tố trong giai thừa.',
    reference:'R. Chapman, Bertrand’s postulate, theo Erdős · empslocal.ex.ac.uk/people/staff/rjchapma/etc/bertrand.pdf',
    steps:[
      'Đặt P(t) là tích các nguyên tố ≤t. Ta chứng minh P(m)≤4ᵐ bằng quy nạp mạnh. Đúng với m=1,2. Với m chẵn lớn hơn 2 thì P(m)=P(m−1). Với m=2k+1, mỗi nguyên tố trong (k+1,2k+1] chia C(2k+1,k). Hai hệ số giữa bằng nhau nên mỗi hệ số ≤2^(2k). Suy ra P(m)≤4^(k+1)·4ᵏ=4ᵐ. Dùng phần nguyên cho t thực.',
      'Lấy n≥512 và giả sử không có nguyên tố giữa n và 2n. Hệ số giữa B=C(2n,n) lớn nhất hàng nên B≥4ⁿ/(2n+1).',
      'Theo Legendre, vₚ(B) là tổng của ⌊2n/pʲ⌋−2⌊n/pʲ⌋. Mỗi hiệu bằng 0 hoặc 1 và bằng 0 khi pʲ>2n. Vì vậy p^vₚ(B)≤2n, nên các p≤√(2n) đóng góp nhiều nhất (2n)^√(2n).',
      'Các p>√(2n) chỉ góp tối đa một lần. Nếu 2n/3<p≤n thì hiệu đầu bằng 2−2=0. Số 2n không nguyên tố. Theo giả thiết, phần còn lại không vượt P(2n/3)≤4^(2n/3).',
      'Ghép hai cận cho ln(4)/3 ≤ ln(2n+1)/n + √2·ln(2n)/√n. Cả hai hạng phải giảm từ n=512 trở đi theo đạo hàm. Tại 512, vế phải là [ln 1025 + 32 ln 1024]/512 < 331 ln 2/512 < 2 ln 2/3. Mâu thuẫn.',
      'Với 2≤n<512, chọn số đầu tiên lớn hơn n trong dãy 2,3,5,7,13,23,43,83,163,317,631. Thử chia từng số bởi các nguyên tố không vượt căn của nó xác nhận chúng nguyên tố. Mỗi số sau nhỏ hơn gấp đôi số trước, nên số được chọn nhỏ hơn 2n.'
    ]
  },
  "imo-nt-arithmetic-functions-dirichlet|Định lý Dirichlet về cấp số cộng":{
    method:'Trực giao ký tự Dirichlet và chuỗi hệ số không âm',
    requires:'Giải tích phức một biến, trực giao ký tự nhóm abel hữu hạn và tích Euler trong miền hội tụ tuyệt đối.',
    reference:'Ghi chú giải tích số học UCL, mục về L(1,χ) · homepages.ucl.ac.uk/~ucahpet/IANTnotes2018.pdf',
    steps:[
      'Cho d≥1 nguyên, gcd(a,d)=1. Gọi G là nhóm các lớp khả nghịch modulo d, h=φ(d). Mỗi ký tự χ của G được mở rộng bằng 0 ngoài các lớp khả nghịch. Với Re s>1 đặt L(s,χ)=Σ χ(n)n^(−s). Tính nhân hoàn toàn cho tích Euler ∏(1−χ(p)p^(−s))^(−1).',
      'Nếu χ khác ký tự chính thì tổng ký tự trên một chu kỳ bằng 0. Tổng riêng A(t) bị chặn nên công thức Abel L(s,χ)=s∫₁^∞ A(t)t^(−s−1)dt kéo dài chỉnh hình tới Re s>0. Với χ chính, L=ζ(s)∏_{p|d}(1−p^(−s)). Từ ζ(s)=s/(s−1)−s∫₁^∞{t}t^(−s−1)dt, hàm này chỉ có một cực đơn tại 1 trong nửa mặt phẳng ấy.',
      'Xét F là tích L trên h ký tự. Với p không chia d có cấp f trong G, các giá trị χ(p) gồm mỗi căn bậc f của 1 lặp h/f lần theo trực giao. Thừa số tại p của F là (1−p^(−fs))^(−h/f). Vì thế F=Σ bₙ n^(−s) có bₙ≥0 và b_{m^h}≥1 nếu gcd(m,d)=1.',
      'Nếu có L(1,χ)=0 với χ không chính thì cực duy nhất của F bị khử, nên F chỉnh hình trên Re s>0. Taylor quanh 2 có bán kính ít nhất 2. Với 0<t<2, khai triển F(2−t) và đạo hàm chuỗi tại 2 cho ΣₖΣₙ bₙ n^(−2)(t ln n)ᵏ/k!. Đổi thứ tự được Σₙ bₙ n^(t−2) hữu hạn vì mọi số hạng không âm.',
      'Chọn t=2−1/h. Riêng các n=m^h với m≡1 modulo d đã cho tổng phân kỳ Σ 1/m. Mâu thuẫn chứng minh L(1,χ)≠0 cho mọi χ không chính.',
      'Với s thực giảm về 1, lấy log theo chuỗi Euler. Các hạng lũy thừa nguyên tố từ bậc hai trở lên bị chặn đều bởi Σ_{m≥2}1/(m(m−1)). Do đó Σₚχ(p)p^(−s)=log L(s,χ)+O(1). Nhánh log này bị chặn gần 1 cho χ không chính vì L không triệt tiêu ở đó. Ký tự chính cho ln(1/(s−1))+O(1).',
      'Nhân từng tổng với liên hợp χ(a), cộng rồi chia h. Trực giao giữ đúng các p≡a modulo d, nên tổng p^(−s) trên lớp này bằng ln(1/(s−1))/h+O(1), tiến ra vô hạn. Tập nguyên tố đó không thể hữu hạn. Bỏ hữu hạn số nhỏ hơn a vẫn còn vô hạn số dạng a+kd.'
    ]
  },
  "stem-prob-info-theory|Định lý Giới hạn Trung tâm (CLT)":{
    method:'Hàm đặc trưng của tổng chuẩn hóa',
    requires:'Xᵢ độc lập cùng phân phối với kỳ vọng μ và phương sai 0<σ²<∞. Dùng hội tụ bị chặn bởi hàm khả tích và định lý liên tục Lévy.',
    steps:[
      'Đặt Yᵢ=(Xᵢ−μ)/σ. Ta có E(Yᵢ)=0, E(Yᵢ²)=1. Biến cần xét là Zₙ=(Y₁+…+Yₙ)/√n.',
      'Gọi φ(t)=E exp(itY₁). Từ công thức dư tích phân của hàm mũ, |exp(iu)−1−iu|≤u²/2. Vì thế thương [exp(itY₁)−1−itY₁]/t² bị chặn bởi Y₁²/2 khả tích, và hội tụ điểm về −Y₁²/2.',
      'Đổi giới hạn với kỳ vọng cho φ(t)=1−t²/2+o(t²). Không cần giả thiết mômen bậc ba.',
      'Độc lập cho hàm đặc trưng của Zₙ bằng φ(t/√n)ⁿ. Với từng t cố định, đây là [1−t²/(2n)+o(1/n)]ⁿ, tiến tới exp(−t²/2).',
      'Giới hạn liên tục tại 0 và là hàm đặc trưng của chuẩn tắc. Định lý Lévy suy ra hội tụ theo phân phối. Đây không phải khẳng định rằng mọi tổng hữu hạn đã có phân phối chuẩn.'
    ]
  },
  "stem-calc-fourier-fft|Biến đổi Fourier liên tục (FT & IFT)":{
    method:'Chính quy hóa Gauss và giới hạn của tích chập',
    requires:'Chọn f thuộc lớp Schwartz trên R. Dùng Fubini, hội tụ bị chặn bởi hàm khả tích và tích phân Gauss.',
    steps:[
      'Đặt F(ω)=∫ f(t)exp(−iωt)dt. Ta có |F|≤∫|f| và, sau hai lần tích phân từng phần, |ω²F|≤∫|f″|. Các hạng biên bằng 0 vì f giảm nhanh. Do đó F khả tích.',
      'Trong tích phân ngược tại x, chèn nhân tử exp(−εω²) với ε>0. Tích |f(t)|exp(−εω²) khả tích trên mặt phẳng nên Fubini cho Iε(x)=∫f(t)Kε(x−t)dt, với Kε(u)=(1/(2π))∫exp(−εω²+iωu)dω.',
      'Lấy đạo hàm dưới dấu tích phân vì |ω|exp(−εω²) khả tích. Tích phân từng phần theo ω cho Kε′(u)=−uKε(u)/(2ε). Giá trị Kε(0)=1/√(4πε) theo tích phân Gauss. Vậy Kε(u)=exp(−u²/(4ε))/√(4πε).',
      'Đổi t=x−2√ε v được Iε(x)=∫ f(x−2√ε v)exp(−v²)dv/√π. Hàm f liên tục, bị chặn nên cho ε về 0 dưới tích phân thu được f(x).',
      'Mặt khác tích phân ngược có nhân tử Gauss bị chặn theo trị tuyệt đối bởi tích phân |F|/(2π). Cho ε về 0 bằng hội tụ bị chặn, ta được công thức nghịch đảo ở mọi x với hệ số 1/(2π).'
    ]
  }
};
