// Bổ sung điều kiện, bước suy luận hoặc cách kiểm tra cho từng kết quả ngắn.
// Không tự chia một câu thành nhiều bước để tăng số đếm.
export const proofChecks:Readonly<Record<string,string>>={
  "g3-geo-rect|Chu vi & Diện tích Hình vuông":
    "Vì bốn cạnh bằng nhau nên chia chu vi thành bốn phần bằng nhau để tìm cạnh. Đếm theo hàng, có a hàng mỗi hàng a ô vuông đơn vị nếu a nguyên.",
  "g5-alg-percent|Tìm số A khi biết p% là B":
    "Nếu p bằng 0, mọi giá trị ban đầu đều cho phần trăm bằng 0 nên không thể khôi phục A duy nhất. Với p khác 0, nhân lại kết quả với p/100 phải thu được B.",
  "g5-geo-box-3d|Hình hộp chữ nhật (Sxq, Stp, V)":
    "Kiểm tra đơn vị bằng cách tăng chiều cao lên gấp đôi. Diện tích xung quanh và thể tích gấp đôi, còn diện tích hai đáy giữ nguyên.",
  "g5-geo-box-3d|Hình lập phương (Chu vi đáy, Sxq, Stp, V)":
    "Đếm theo từng hướng để tránh lặp cạnh. Bốn cạnh dọc và hai nhóm bốn cạnh ở hai đáy cho 12 cạnh, còn mỗi mặt chỉ tính một lần khi cộng sáu diện tích.",
  "g7-alg-polynomials-1var|Kiểm tra nghiệm nguyên của đa thức hệ số nguyên":
    "Viết a₀=−x₀(a₁+a₂x₀+⋯+aₙx₀ⁿ⁻¹). Ngoặc là số nguyên. Chiều đảo sai, chẳng hạn 1 chia hết phần hằng của x²+1 nhưng không là nghiệm.",
  "g7-alg-pie-exp-prob|Góc hình quạt từ phần trăm":
    "Để kiểm tra cách đọc phần trăm, một phần tư vòng tương ứng 25% và có góc 90°. Các góc trong biểu đồ đầy đủ phải cộng thành 360°.",
  "g8-alg-sum-diff-cubes|HĐT 7: Hiệu hai lập phương":
    "Khai triển (a−b)³+3ab(a−b). Hai hạng chứa a²b và hai hạng chứa ab² triệt tiêu riêng, còn a³−b³. Đổi thứ tự a,b phải đổi dấu kết quả.",
  "g8-geo-quadrilaterals-complete|Hình thang (chu vi & diện tích)":
    "Kẻ đường chéo, hai tam giác có đáy lần lượt a,b và chung chiều cao h. Cộng hai nửa tích đáy với chiều cao nên không cần giả sử hình thang cân.",
  "g8-geo-quadrilaterals-complete|Hình bình hành (diện tích & cạnh)":
    "Gọi u,v là hai vectơ cạnh. Hai đường chéo có vectơ u+v và u−v. Khi cộng bình phương độ dài, hai tích vô hướng trái dấu bị khử, còn 2a²+2b².",
  "g8-geo-quadrilaterals-complete|Hình chữ nhật (chu vi, diện tích, đường chéo)":
    "Hai đường chéo bằng nhau và cắt nhau tại trung điểm nên giao điểm cách đều bốn đỉnh, bán kính ngoại tiếp bằng nửa đường chéo.",
  "g8-geo-quadrilaterals-complete|Hình thoi (cạnh & 2 đường chéo)":
    "Hai đường chéo vuông góc cắt nhau tại trung điểm. Mỗi trong bốn tam giác vuông có diện tích d₁d₂/8, cộng lại cho d₁d₂/2.",
  "g8-geo-quadrilaterals-complete|Hình vuông (chu vi, diện tích, đường chéo)":
    "Đường chéo chia hình vuông thành hai tam giác vuông cân. Pythagore cho d²=2a², tức a²=d²/2 và bán kính đường tròn ngoại tiếp bằng d/2.",
  "g8-geo-thales|Định lý Thales (MN // BC)":
    "Vì MN song song BC, các góc đồng vị bằng nhau. Suy ra AMN đồng dạng ABC với các đỉnh tương ứng A–A, M–B, N–C. Viết tỉ số theo cùng thứ tự để tránh đảo phân số.",
  "g8-geo-thales|Định lý đường phân giác (Suy từ Thales)":
    "Hai tam giác ABD và ACD có chung chiều cao hạ từ A nên tỉ số diện tích bằng DB/DC. Dùng chung cạnh AD và hai góc BAD, DAC bằng nhau lại được tỉ số AB/AC.",
  "g8-geo-thales|Tỉ số chu vi & diện tích đồng dạng (k)":
    "Phóng to theo hệ số 3 làm độ dài gấp 3, diện tích gấp 9 và thể tích gấp 27. Với hai hình phẳng chỉ dùng hai kết quả đầu.",
  "g9-alg-quadratic|Công thức nghiệm Delta":
    "Nhân phương trình với 4a rồi hoàn thành bình phương cho (2ax+b)²=Δ. Trong số thực, Δ âm thì vô nghiệm, bằng 0 thì nghiệm kép, dương thì hai nghiệm phân biệt. Phải có a khác 0.",
  "g9-alg-quadratic|Hệ thức Viète thuận":
    "Khai triển a(x−x₁)(x−x₂) rồi so hệ số của x và hệ số tự do. Nghiệm kép vẫn được tính hai lần, chẳng hạn (x−3)² có tổng nghiệm 6 và tích 9.",
  "g9-geo-cone-cyl|Hình trụ: Sxq, Stp và Thể tích":
    "Cắt mặt bên theo một đường sinh rồi trải phẳng, được hình chữ nhật rộng 2πr và cao h. Thêm hai hình tròn bán kính r để lấy toàn phần. Thể tích là diện tích đáy nhân h.",
  "g9-geo-cone-cyl|Hình nón: Đường sinh, Sxq, Stp và Thể tích":
    "Khi trải mặt bên, độ dài cung quạt bằng 2πr và bán kính quạt là đường sinh l. Phần diện tích của quạt trong cả hình tròn bằng r/l, nên diện tích bên bằng πrl.",
  "g9-geo-cone-cyl|Hình cầu: Diện tích mặt cầu & Thể tích":
    "Cắt quả cầu ở độ cao t so với tâm. Diện tích lát cắt bằng π(R²−t²), trùng với lát cắt của trụ bán kính R cao 2R sau khi bỏ hai nón đối đỉnh có cùng bán kính và chiều cao R. Trừ thể tích được 4πR³/3. Công thức mặt cầu cũng có thể suy ra bằng lấy giới hạn thể tích lớp vỏ mỏng chia cho bề dày.",
  "g10-alg-general-functions|Tỉ số biến thiên (Xét đơn điệu không cần đạo hàm)":
    "Chọn x₁<x₂ bất kỳ trong khoảng đang xét. Mẫu số dương nên dấu của thương là dấu của hiệu hai giá trị hàm. Kiểm tra một cặp riêng lẻ chưa cho tính đơn điệu trên cả khoảng.",
  "g10-geo-heron-cosine|Định lý Sin mở rộng":
    "Dây BC dài 2R sin A do góc ở tâm chắn cung tương ứng bằng hai lần góc nội tiếp. Với góc tù dùng sin(π−A)=sin A. Luân phiên ba cạnh và chia cho sin khác 0.",
  "g10-geo-vectors-basics|Quy tắc hiệu (Chung gốc, đọc ngược)":
    "Đi theo đường gấp khúc A tới O rồi tới B cho AB bằng AO cộng OB theo vectơ. Vì AO đối với OA nên hiệu được đọc từ A tới B.",
  "g10-geo-oxy-conics-complete|Khoảng cách điểm tới đường thẳng":
    "Chọn H bất kỳ trên đường thẳng. Tích vô hướng của HM₀ với pháp tuyến (a,b) là ax₀+by₀+c. Chia cho độ dài pháp tuyến và lấy trị tuyệt đối để được độ dài hình chiếu.",
  "g10-geo-oxy-conics-complete|Elip chính tắc":
    "Với hai tiêu điểm (±c,0) và c²=a²−b², thay y²=b²(1−x²/a²) vào bình phương hai khoảng cách cho (a±cx/a)². Vì |x|≤a và c<a, lấy căn rồi cộng được 2a.",
  "g11-alg-trig-circle|Đổi độ sang Radian & Độ dài cung":
    "Một vòng bán kính R có độ dài 2πR và góc 360°. Tỉ số chiều dài cung với R là số đo radian, nên một vòng bằng 2π rad và một độ tương ứng π/180 rad.",
  "g11-trig-prod-sum|Tích cos·cos":
    "Trong tổng cos(a−b)+cos(a+b), hai tích sin a sin b có dấu trái nhau. Còn lại hai lần cos a cos b, nên cần chia cả tổng cho 2.",
  "g11-trig-prod-sum|Tổng cos + cos":
    "Kiểm tra dấu bằng cách lấy b=−a. Khi đó vế trái bằng 2cos a, còn vế phải có thừa số cos 0=1 và thừa số còn lại bằng cos a.",
  "g11-alg-progression|Số hạng tổng quát Cấp số cộng (CSC)":
    "Từ số hạng thứ nhất tới số hạng thứ n có n−1 lần cộng d. Riêng k ở giữa có hai láng giềng uₖ−d và uₖ+d, nên trung bình của chúng là uₖ.",
  "g11-alg-progression|Tổng n số hạng đầu CSC":
    "Viết tổng lần thứ hai theo thứ tự ngược. Hai số hạng cùng cột có tổng 2u₁+(n−1)d, kể cả cột giữa khi n lẻ. Cộng n cột rồi chia 2.",
  "g11-alg-progression|Số hạng tổng quát Cấp số nhân (CSN)":
    "Mỗi bước nhân thêm q. Từ uₖ=uₖ₋₁q và uₖ₊₁=uₖq suy ra uₖ₋₁uₖ₊₁=uₖ² mà không cần chia cho số hạng có thể bằng 0.",
  "g11-alg-progression|Tổng n số hạng đầu CSN":
    "Trừ qSₙ khỏi Sₙ để khử các lũy thừa giữa. Khi q=1 phép chia cho 1−q không hợp lệ và tổng bằng nu₁.",
  "g11-alg-progression|Tổng CSN lùi vô hạn":
    "Sai lệch giữa giới hạn và tổng n số hạng là u₁qⁿ/(1−q). Giá trị tuyệt đối tiến về 0 khi |q|<1, kể cả khi các số hạng luân phiên dấu.",
  "g11-alg-exp-log|Định nghĩa Logarit":
    "Hàm t↦aᵗ liên tục, đơn điệu nghiêm ngặt và có tập giá trị (0,+∞) khi a dương khác 1. Mỗi b dương vì thế có duy nhất một số mũ. Nếu a=1 thì mất tính duy nhất.",
  "g11-alg-exp-log|PT & BPT Logarit cơ bản":
    "Đặt điều kiện cả hai biểu thức trong logarit đều dương. Với 0<a<1 hàm nghịch biến nên phải đảo dấu so sánh khi bỏ logarit. Luôn thử lại nghiệm với điều kiện ban đầu.",
  "g11-calc-derivative-rules|Hàm lũy thừa":
    "Với x dương viết x^α=exp(α ln x). Đạo hàm bằng exp(α ln x)·α/x. Với số mũ nguyên không âm, dùng quy tắc tích để mở rộng sang x âm mà không dùng ln x.",
  "g11-calc-derivative-rules|Hàm mũ a^x":
    "Cơ số a dương cho aᵘ=exp(u ln a). Đạo hàm của số mũ là u′ ln a. Với a=1 ta nhận đúng đạo hàm 0 của hàm hằng.",
  "g11-geo-space-parallel|Định lý Thales trong không gian":
    "Viết ba mặt phẳng song song dưới dạng n·X=cᵢ với cùng pháp tuyến n. Trên đường cắt X=M+tu, hiệu hai tham số giao là (cⱼ−cᵢ)/(n·u). Khi lấy tỉ số hai đoạn, hệ số phụ thuộc đường cắt bị triệt tiêu.",
  "g12-calc-antiderivative-table|Nguyên hàm 0 và hằng số":
    "Nếu hai hàm cùng có đạo hàm k trên một khoảng thì hiệu có đạo hàm 0. Theo định lý giá trị trung bình, hiệu là hằng số trên khoảng đó, giải thích vì sao phải thêm C.",
  "g12-calc-antiderivative-table|Nguyên hàm lũy thừa":
    "Điều kiện α khác −1 bảo đảm chia được cho α+1. Trường hợp α=−1 cần dùng ln|x| trên từng khoảng không chứa 0. Với số mũ thực bất kỳ nên bắt đầu trên x dương.",
  "g12-calc-antiderivative-table|Nguyên hàm e^x":
    "Đạo hàm e^(ax+b) có thừa số a. Chia cho a khi a khác 0 để bù hệ số này. Nếu a=0 thì hàm dưới dấu tích phân là hằng eᵇ và nguyên hàm là xeᵇ+C.",
  "g12-calc-antiderivative-table|Nguyên hàm sin x":
    "Dấu trừ xuất hiện do đạo hàm cos là âm sin. Đạo hàm −cos(ax+b)/a trả lại sin(ax+b) khi a khác 0. Nếu a=0 dùng x sin b+C.",
  "g12-calc-antiderivative-table|Nguyên hàm cos x":
    "Dùng quy tắc dây chuyền cho sin(ax+b)/a khi a khác 0. Hệ số a triệt tiêu và không xuất hiện dấu trừ. Với a=0 dùng x cos b+C.",
  "g12-geo-oxyz-complete|Khoảng cách Điểm tới Mặt phẳng":
    "Nếu H thuộc mặt phẳng thì AHₓ+BHᵧ+CH𝓏=−D. Chiếu vectơ HM₀ lên pháp tuyến đơn vị cho khoảng cách có dấu. Lấy trị tuyệt đối để kết quả không phụ thuộc chiều pháp tuyến.",
  "g12-alg-bayes|Công thức Xác suất toàn phần":
    "Các giao B∩Aᵢ đôi một rời và hợp lại thành B khi các Aᵢ là một phân hoạch. Dùng quy tắc nhân trên từng giao rồi cộng. Nhóm xác suất 0 có thể bỏ trước khi viết xác suất có điều kiện.",
  "g12-alg-bayes|Công thức Bayes chuẩn":
    "Tử số là xác suất chung P(Aₖ∩B). Mẫu là tổng xác suất chung của B với từng nhóm, phải dương. Cộng các xác suất hậu nghiệm theo k để kiểm tra tổng bằng 1.",
  "g2-alg-planting|Trồng cây một đầu đường (hoặc vòng tròn khép kín)":
    "Trên đường kín, ghép mỗi cây với khoảng ngay sau nó và không đếm lại cây đầu tiên. Trên đường thẳng chỉ trồng một đầu, mỗi khoảng cũng ứng với đúng một cây. Giả sử chiều dài chia hết cho khoảng cách.",
  "g2-alg-planting|Không trồng cây ở cả hai đầu đường":
    "Có n khoảng bằng nhau thì có n+1 vị trí từ đầu tới cuối. Bỏ hai đầu còn n−1 cây. Với một khoảng, kết quả là không trồng cây nào.",
  "g2-alg-planting|Bài toán cắt dây / cưa gỗ (Kangaroo)":
    "Bắt đầu với một thanh. Mỗi nhát cắt rời đúng một đoạn thành hai thì tổng số đoạn tăng một. Chỉ nhân số nhát với thời gian một nhát khi tốc độ cắt cố định và không chồng nhiều thanh.",
  "g3-geo-rect|Tìm chiều dài/rộng từ nửa chu vi":
    "Nửa chu vi gồm đúng một cạnh dài và một cạnh rộng. Trừ cạnh đã biết rồi cộng lại để kiểm tra. Nếu cạnh đã biết không nhỏ hơn nửa chu vi thì không có hình chữ nhật với hai cạnh dương.",
  "g4-geo-rhombus|Hệ thức cạnh và hai đường chéo Hình thoi":
    "Gọi O là giao hai đường chéo. OA và OB là hai nửa đường chéo vuông góc. Xếp bốn tam giác bằng nhau quanh O để nhìn thấy cạnh hình thoi là cạnh huyền của mỗi tam giác.",
  "g4-geo-parallelogram-rhombus|Tổng bình phương 2 đường chéo Hình bình hành":
    "Hạ chiều cao h và gọi t là hình chiếu có dấu của cạnh b lên hướng cạnh a. Hai đường chéo có bình phương lần lượt (a+t)²+h² và (a−t)²+h². Cộng lại rồi dùng t²+h²=b².",
  "g5-alg-svt|Chuyển động dòng nước":
    "Nếu nước chảy nhanh bằng tốc độ riêng của thuyền thì vận tốc ngược bờ bằng 0. Khi ấy không được lấy quãng đường chia cho hiệu tốc độ để tính thời gian.",
  "g5-geo-trapezoid-proof|Đường trung bình Hình thang":
    "Ghép hai hình thang bằng nhau, hình thứ hai quay nửa vòng, được hình bình hành đáy a+b và chiều cao h. Một hình thang có diện tích bằng nửa diện tích ghép, tức chiều dài đường trung bình nhân h.",
  "g5-geo-box-3d|Đường chéo không gian Hình hộp & Lập phương":
    "Dùng đường chéo đáy làm cạnh góc vuông thứ nhất và chiều cao làm cạnh thứ hai. Thay bình phương đường chéo đáy bằng a²+b², khi ba cạnh bằng nhau ta được a√3.",
  "g6-alg-neg-fractions|Tách phân số khử liên tiếp (Telescoping)":
    "Quy đồng hai phân số vế phải cho tử (k+d)−k=d. Cần k và k+d khác 0. Khi cộng theo k nguyên với bước dịch d nguyên dương, các số hạng trùng trong hai dãy bị khử.",
  "g8-alg-sum-diff-cubes|HĐT Gauss 3 lập phương":
    "Ngoặc bậc hai bằng một nửa tổng (a−b)²+(b−c)²+(c−a)². Do đó với số thực tích bằng 0 khi a+b+c=0 hoặc a=b=c.",
  "g8-geo-pythagoras|Bộ ba Pythagore nguyên thủy":
    "Khai triển (m²−n²)²+4m²n²=(m²+n²)². Để bộ ba nguyên thủy cần m,n nguyên dương nguyên tố cùng nhau và khác tính chẵn lẻ. Nếu một số nguyên tố lẻ chia cả ba, nó chia 2m² và 2n², vô lý. Cạnh m²−n² lẻ loại luôn ước chung 2.",
  "g8-geo-pythagoras|Định lý Pythagore 3D (Đường chéo hình hộp)":
    "Hãy coi mặt đáy là mặt phẳng ngang. Đường chéo đáy vuông góc cạnh thẳng đứng tại đầu mút nên bình phương đường chéo không gian bằng tổng bình phương đường chéo đáy và chiều cao.",
  "g8-geo-thales|Định lý Thales đảo (Chứng minh song song)":
    "Kẻ qua M đường song song BC cắt AC tại N′. Thalès thuận cho AN′/N′C=AM/MB. Trên đoạn AC chỉ có một điểm chia theo tỉ số dương đã cho, nên N′ chính là N.",
  "g8-geo-quadrilaterals-complete|Công thức Brahmagupta (tứ giác nội tiếp)":
    "Gọi A,C là hai góc đối của tứ giác lồi nội tiếp, với các cạnh kề tương ứng a,d và b,c. Vì A+C=180° nên 2S=(ad+bc)sin A. Định lý cosin trên đường chéo chung cho 2(ad+bc)cos A=a²+d²−b²−c². Bình phương rồi trừ cho 16S²=[(b+c)²−(a−d)²][(a+d)²−(b−c)²]. Tách bốn hiệu và tổng cho công thức với p là nửa chu vi.",
  "g9-alg-cramer|Công thức nghiệm Cramer":
    "Nhân phương trình thứ nhất với b₂ và phương trình thứ hai với b₁ rồi trừ để khử y, cho Dx=Dₓ. Làm tương tự để khử x. Khi D=0 phải xét tương thích của hệ, không dùng công thức chia.",
  "g10-geo-ellipse|Phương trình tiếp tuyến Elip tại M(x₀, y₀)":
    "Co hoành độ theo hệ số 1/a và tung độ theo 1/b. Điểm tiếp xúc về đường tròn đơn vị có pháp tuyến (x₀/a,y₀/b). Phương trình tiếp tuyến là tích vô hướng với điểm đang xét bằng 1. Đổi lại tọa độ thu phương trình elip.",
  "g10-geo-oxy-conics-complete|Diện tích hình Elip":
    "Co elip theo từng trục với các hệ số 1/a và 1/b cho hình tròn bán kính 1. Phép biến đổi ngược nhân mọi diện tích với ab, nên diện tích ban đầu là πab.",
  "g11-trig-double-triple|Nhân ba sin":
    "Thay sin 2a=2sin a cos a và cos 2a=1−2sin²a vào sin(2a+a). Ta được 2sin a(1−sin²a)+(1−2sin²a)sin a. Gộp các lũy thừa của sin a.",
  "g11-trig-double-triple|Nhân ba cos":
    "Tách cos(2a+a)=(2cos²a−1)cos a−2sin²a cos a. Thay sin²a=1−cos²a rồi thu gọn. Với a=0 kết quả bằng 1.",
  "g11-trig-double-triple|Nhân ba tan":
    "Chia công thức sin 3a cho cos 3a rồi chia tử và mẫu cho cos³a để tránh phải giả sử tan 2a tồn tại. Cần cos a khác 0 và 1−3tan²a khác 0.",
  "g11-trig-double-triple|Vạn năng sin a":
    "Viết sin a=2sin(a/2)cos(a/2). Chia cho tổng sin²(a/2)+cos²(a/2)=1 rồi chia tiếp cả tử và mẫu cho cos²(a/2). Loại các a bằng π cộng bội của 2π vì khi ấy t không xác định.",
  "g11-trig-power-reduce|Tổng bậc 4":
    "Bình phương sin²a+cos²a=1 rồi trừ hai lần tích sin²a cos²a. Dùng 2sin a cos a=sin 2a và hạ bậc sin²2a để nhận công thức theo cos 4a.",
  "g11-trig-prod-sum|Chuỗi tổng sin cấp số cộng":
    "Nhân từng số hạng với 2sin(x/2). Hiệu cos((k−1/2)x)−cos((k+1/2)x) triệt tiêu ở giữa, còn cos(x/2)−cos((n+1/2)x). Dùng hiệu cos rồi chia. Khi x là bội 2π, tổng gốc bằng 0.",
  "g12-calc-integration-methods|Tích phân từng phần":
    "Với u,v khả vi liên tục trên đoạn, tích phân đạo hàm của uv bằng giá trị uv ở đầu trên trừ đầu dưới. Chuyển phần chứa u′v sang vế kia. Cận được thay vào cả tích uv.",
  "g12-calc-integration-methods|Quy tắc đối xứng King's Rule":
    "Đặt t=a+b−x. Khi x đi từ a tới b thì t đi từ b về a. Đổi thứ tự cận khử dấu âm của vi phân, nên không được giữ thêm một dấu trừ.",
  "g12-calc-integration-methods|Công thức Wallis bậc n":
    "Với n≥2, tích phân từng phần bằng cách tách một thừa số sin x. Biên −sinⁿ⁻¹x cos x bằng 0 tại cả hai đầu. Phần còn lại là (n−1)(Iₙ₋₂−Iₙ), chuyển vế cho hệ thức. Dừng tại I₀=π/2, I₁=1.",
  "g12-alg-revolution|Thể tích hình vành khăn tròn xoay (2 đường cong)":
    "Nếu f và g cùng phía trục quay, bán kính ngoài là số lớn hơn trong |f|, |g|. Trừ diện tích hai đĩa cho diện tích vành khăn. Nếu khoảng giữa hai đồ thị cắt trục, dùng đĩa đặc với bán kính lớn hơn.",
  "g12-alg-revolution|Diện tích mặt tròn xoay quanh Ox":
    "Khi quay một đoạn thẳng nhỏ có độ dài Δs, ta được mặt bên nón cụt diện tích π(r₁+r₂)Δs. Cho độ dài các đoạn chia tiến tới 0 với đường cong trơn, tổng tiến tới tích phân 2π|f| ds, trong đó ds=√(1+f′²) dx.",
  "g12-geo-oxyz-complete|Khoảng cách 2 đường chéo nhau":
    "Tích có hướng hai vectơ chỉ phương khác 0 tạo pháp tuyến chung khi hai đường không song song. Chiếu một vectơ nối hai đường lên pháp tuyến đơn vị. Thay đổi hai đầu mút chỉ thêm các vectơ vuông góc pháp tuyến nên kết quả không đổi.",
};
