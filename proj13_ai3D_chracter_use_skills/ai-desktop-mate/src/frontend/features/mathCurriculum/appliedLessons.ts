/** Bài ứng dụng dùng cùng một biểu thức cho đề, đáp án, ví dụ và hình tương tác. */
import { evaluate, parseExpression } from './expression';
import type { MathLessonItem, MathParamDef } from './types';
import type { MathStepProblem } from './mathStepSolverEngine';

// Lớp | mã | tiêu đề | biểu thức | miền x,y | đề | lập luận | kết luận
const source = `1|tens|Chục và đơn vị|10x+y|1 9 0 9|Có x bó chục và y que rời. Hỏi có bao nhiêu que?|Mỗi bó gồm đúng 10 que. Tháo x bó được 10x que rời.|Ghép thêm y que, không đếm trùng. Chữ số hàng đơn vị luôn nhỏ hơn 10.
1|less|Còn lại sau khi bớt|x-y|10 20 1 9|Có x viên bi, cho bạn y viên. Tìm số còn lại.|Tách nhóm ban đầu thành phần đã cho và phần còn lại r.|Từ r+y=x, bớt y ở cả hai phía thu được r=x−y.
1|steps|Cộng bằng cách tiến trên tia số|x+y|1 9 1 9|Đứng ở vạch x, tiến y vạch. Điểm dừng là bao nhiêu?|Tiến một vạch tăng số hiện tại lên một.|Lặp đúng y lần từ x cho kết quả x+y.
1|pairs|Đếm theo cặp|2x+y|1 9 0 1|Có x đôi tất và thêm y chiếc lẻ. Đếm số chiếc.|Mỗi cặp đóng góp 2 chiếc. Cộng x số 2 được 2x.|Y là phần không ghép thành cặp. Cộng phần dư vào tổng các cặp.
1|coins|Đếm tiền theo nhóm|5x+2y|1 9 1 9|Có x tờ 5 nghìn và y tờ 2 nghìn. Tính tổng theo nghìn đồng.|Phân loại theo mệnh giá, hai nhóm không giao nhau.|Giá trị từng nhóm là 5x và 2y nghìn. Tổng bằng 5x+2y.
1|compare|Nhiều hơn và ít hơn|x-y|11 19 2 9|Tổ một có x quyển, tổ hai có y quyển. Tổ một nhiều hơn bao nhiêu?|Ghép mỗi quyển ở tổ hai với một quyển ở tổ một.|Bỏ đi y cặp, số chưa ghép ở tổ một là x−y.
2|hundreds|Đọc và viết số có ba chữ số|100x+10y+5|1 9 0 9|Số có x trăm, y chục, 5 đơn vị là số nào?|Một trăm bằng mười chục và bằng 100 đơn vị.|Cộng giá trị ba hàng, mỗi hàng được tính đúng một lần.
2|money|Trả lại tiền|100-5x-2y|1 9 1 9|Trả 100 nghìn cho x món giá 5 nghìn và y món giá 2 nghìn. Tính tiền thừa theo nghìn.|Tiền mua hàng bằng tổng hai loại chi phí.|Tiền mua cộng tiền thừa bằng 100, nên lấy 100 trừ chi phí.
2|table|Bảng nhân và phép tính ngược|x*y|2 9 2 9|Có x hàng ghế, mỗi hàng y ghế. Tính số ghế.|Đếm từng hàng nghĩa là cộng x số y.|Mỗi ghế ở đúng một hàng nên tổng bằng xy. Chia kết quả cho x thu lại y.
2|days|Tuần và ngày|7x+y|1 9 0 6|Một đợt học kéo dài x tuần và y ngày. Đổi ra ngày.|Một tuần có bảy ngày, x tuần đầy đủ có 7x ngày.|Cộng thêm các ngày lẻ y. Điều kiện 0 ≤ y < 7 làm cách tách duy nhất.
2|clock|Đổi giờ sang phút|60x+y|1 12 0 59|Đổi x giờ y phút ra phút.|Mỗi giờ chứa 60 phút.|Quy đổi tất cả về cùng đơn vị trước khi cộng 60x và y.
2|bars|Đọc biểu đồ tranh|3x+3y|1 10 1 10|Hai cột có x và y biểu tượng. Mỗi biểu tượng ứng với 3 bạn. Có tất cả bao nhiêu bạn?|Mỗi cột biểu thị lần lượt 3x và 3y bạn.|Hai nhóm riêng biệt có tổng 3x+3y, bằng 3(x+y) theo phép phân phối.
2|triangle|Chu vi tam giác cân|2x+y|4 9 1 7|Tam giác có hai cạnh bằng x cm, cạnh đáy y cm. Tính chu vi theo cm.|Đi dọc đường biên từ một đỉnh và trở về đỉnh ấy.|Ba đoạn được đi đúng một lần nên P=x+x+y. Cần 0<y<2x.
3|rectborder|Hàng rào có cổng|2*(x+y)-2|3 14 3 12|Vườn chữ nhật dài x m, rộng y m, chừa cổng 2 m. Tính chiều dài rào.|Hai cặp cạnh đối bằng nhau nên chu vi là 2x+2y.|Cổng thay thế đúng 2 m đường biên, không trừ hai lần.
3|distance|Đổi ki-lô-mét và mét|1000x+y|1 8 10 999|Đổi x km và y m ra mét.|Một ki-lô-mét gồm 1000 mét bằng nhau.|Sau khi chuyển x km sang m, cộng y m còn lại.
3|seconds|Đổi phút sang giây|60x+y|1 20 0 59|Đổi x phút y giây ra giây.|Một phút có 60 giây nên x phút có 60x giây.|Ghép đoạn y giây còn lại vào cuối khoảng thời gian.
3|share|Chia đều phần còn lại|(x*y-2*y)/y|3 16 2 10|Có x hộp, mỗi hộp y viên. Cho đi 2 hộp, chia số còn lại cho y bạn. Mỗi bạn được mấy viên?|Sau khi cho đi 2 hộp còn (x−2)y viên.|Chia đều y phần với y khác 0 cho mỗi bạn x−2 viên.
3|rise|Gấp một số rồi tăng thêm|3x+y|2 20 1 12|Giá trị ban đầu là x. Gấp ba rồi thêm y. Kết quả là bao nhiêu?|Gấp ba là thay x bằng x+x+x.|Chỉ cộng y một lần sau khi nhân. Phân biệt với gấp ba cả tổng.
3|grid|Đếm ô vuông trong vành ngoài|x*y-(x-2)*(y-2)|3 12 3 12|Lưới x hàng, y cột. Có bao nhiêu ô chạm đường biên?|Toàn lưới có xy ô. Bỏ hai hàng biên và hai cột biên, phần trong còn (x−2)(y−2) ô.|Lấy toàn bộ trừ phần trong nên các góc chỉ được tính một lần.
4|fractionpart|Tìm phân số của một số|x*y/8|8 64 1 7|Tính y phần tám của x. Có thể nhập phân số.|Chia đơn vị x thành 8 phần bằng nhau, mỗi phần x/8.|Lấy y phần được y nhân x/8.
4|decompose|Nhân nhẩm với số gần tròn chục|x*(100-y)|2 20 1 9|Mỗi thùng có 100 trừ y món, có x thùng. Tính tổng số món.|Bắt đầu với x thùng đủ 100 món.|Bớt y món từ mỗi thùng tức trừ xy món. Đây là tính phân phối.
4|same_den|Trừ phân số cùng mẫu|(x-y)/12|7 12 1 6|Tính x/12 trừ y/12.|Mỗi phần có cùng kích thước một phần mười hai.|Từ x phần bỏ y phần còn x−y phần, mẫu số giữ nguyên.
4|speedavg|Trung bình có trọng số|(2x+3y)/5|1 20 1 20|Hai ngày đầu mỗi ngày thu x kg, ba ngày sau mỗi ngày thu y kg. Trung bình mỗi ngày bao nhiêu kg?|Tổng sản lượng bằng 2x+3y.|San đều cho 5 ngày. Chỉ được lấy trung bình hai mức khi hai nhóm có cùng số ngày.
5|rates|Phần trăm thay đổi|100*(y-x)/x|10 50 1 70|Giá từ x lên hoặc xuống y. Tính phần trăm thay đổi có dấu.|Mức thay đổi là hiệu giá mới và cũ.|Chia cho giá gốc dương và nhân 100, không chia cho giá mới.
5|triangle_area|Diện tích tam giác|x*y/2|2 18 1 14|Tam giác có đáy x và đường cao vuông góc y. Tính diện tích.|Ghép hai bản bằng nhau qua trung điểm một cạnh bên thành hình bình hành.|Hình bình hành có diện tích xy nên mỗi nửa có diện tích xy/2.
5|tank|Dung tích bể nước|x*y*3|2 12 1 8|Bể đáy x dm nhân y dm, nước cao 3 dm. Tính số lít.|Mỗi lớp dày 1 dm có thể tích xy dm³.|Ba lớp có thể tích 3xy dm³ và 1 dm³ bằng 1 lít.
6|neg|Số nguyên và khoảng cách|abs(x-y)|-10 10 -10 10|Tính khoảng cách giữa x và y trên trục số.|Nếu x lớn hơn hoặc bằng y thì khoảng cách bằng x−y, nếu không bằng y−x.|Gộp hai trường hợp được giá trị tuyệt đối của hiệu.
6|ratio|Chia theo tỉ lệ|60x/(x+y)|1 9 1 9|Chia 60 theo tỉ lệ x so với y. Tìm phần đầu.|Tổng số phần bằng nhau là x+y.|Mỗi phần có giá trị 60/(x+y). Lấy x phần cho nhóm đầu.
7|inverse|Đại lượng tỉ lệ nghịch|x/y|2 40 1 10|Khối lượng việc là x công, chia đều cho y người cùng năng suất. Tìm thời gian theo ngày.|Tổng công bằng số người nhân số ngày.|Từ yt=x với y dương, chia hai vế cho y.
7|sample|Xác suất đồng khả năng|x/(x+y)|1 12 1 12|Hộp có x viên đỏ, y viên xanh. Rút đều một viên. Tính xác suất đỏ.|Mỗi viên có xác suất 1/(x+y).|Có x biến cố rời nhau ứng với từng viên đỏ. Cộng các xác suất.
8|translation|Tịnh tiến điểm trong mặt phẳng|sqrt(x^2+y^2)|-8 8 -8 8|Dời điểm theo vectơ (x,y). Tính độ dài dịch chuyển.|Hai thành phần chuyển động vuông góc tạo tam giác vuông.|Bình phương độ dài bằng tổng hai bình phương. Chọn căn không âm.
8|poly|Sai phân của bình phương|(x+y)^2-x^2|1 9 1 9|Tăng cạnh vuông từ x lên x+y. Tìm diện tích tăng.|Phần thêm gồm hai hình chữ nhật xy và một hình vuông y².|Tổng bằng 2xy+y², trùng với khai triển hiệu hai bình phương.
9|quadratic|Đỉnh parabol dạng chuẩn|y-x^2/4|-8 8 -4 8|Tìm giá trị nhỏ nhất của t² + x·t + y với t thực.|Thêm bớt x²/4 để được (t+x/2)²+y−x²/4.|Bình phương không âm và bằng 0 tại t=−x/2, do đó cận dưới đạt được.
9|sector|Diện tích quạt tròn|pi*x^2*y/360|1 10 10 350|Quạt tròn bán kính x có góc tâm y độ. Tính diện tích.|Các cung có góc tâm bằng nhau chắn những quạt bằng nhau.|Quạt chiếm y/360 của cả hình tròn. Nhân tỉ số đó với πx².
10|distance_line|Khoảng cách đến đường thẳng|abs(3x+4y-5)/5|-8 8 -8 8|Tính khoảng cách từ (x,y) đến đường 3u+4v=5.|Chọn A trên đường thẳng, chiếu vectơ AM lên pháp tuyến (3,4).|Độ dài hình chiếu là trị tuyệt đối tích vô hướng chia độ dài pháp tuyến bằng 5.
10|variance|Phương sai của hai giá trị|(x-y)^2/4|-9 9 -9 9|Hai giá trị x, y đồng xác suất. Tìm phương sai tổng thể.|Trung bình là (x+y)/2 nên hai độ lệch đối nhau và có độ lớn bằng nửa khoảng cách.|Trung bình bình phương độ lệch bằng (x−y)²/4.
11|conditional|Xác suất có điều kiện của hai lần rút|x*(x-1)/((x+y)*(x+y-1))|2 12 1 10|Có x bi đỏ, y bi xanh. Rút hai lần không hoàn lại. Tính xác suất cùng đỏ.|Xác suất lần đầu đỏ là x/(x+y). Sau khi lấy một bi đỏ, còn x−1 bi đỏ trong x+y−1 bi.|Nhân xác suất ban đầu với xác suất có điều kiện, không giả sử độc lập.
11|annuity|Giá trị hiện tại của một khoản tiền|100/(1+x/100)^y|1 15 1 10|Muốn có 100 sau y năm với lãi kép x phần trăm mỗi năm. Cần gửi bao nhiêu?|Sau mỗi năm số dư nhân với 1+x/100.|Qua y năm giá trị tăng theo lũy thừa. Chia mục tiêu cho hệ số tăng.
12|partial|Đạo hàm riêng của mặt bậc hai|2x+3y|-5 5 -5 5|Tại (x,y), tìm đạo hàm riêng theo u của f(u,v)=u²+3uv+v².|Giữ v cố định, lấy hiệu f(u+h,v)−f(u,v)=2uh+h²+3hv.|Chia cho h khác 0 và lấy giới hạn khi h tiến về 0.
12|taylor|Xấp xỉ Taylor bậc hai|1+x*y+(x*y)^2/2|-3 3 -3 3|Tính đa thức Taylor bậc hai tại 0 của exp(t) ở t=x·y.|Ba đạo hàm cấp 0, 1 và 2 tại 0 cùng bằng 1.|Các hệ số là 1, 1, 1/2. Đây là giá trị đa thức, sai số của xấp xỉ có thể lớn khi xa 0.
12|ode|Phương trình vi phân tuyến tính|y*exp(-x)|0 6 1 12|Biết u′(t)=−u(t) và u(0)=y. Tính u(x).|Nhân với exp(t), dùng quy tắc tích được đạo hàm của exp(t)u(t) bằng 0.|Tích bằng hằng số y theo điều kiện đầu. Chia cho exp(t) dương.
12|euler|Phương pháp Euler hiện|y*(1-x/10)|1 9 2 15|Từ giá trị y, thực hiện một bước Euler cho u′=−u với bước h=x/10.|Xấp xỉ đường cong bằng tiếp tuyến ở đầu khoảng.|Thay độ dốc −y vào y+h(−y). Đây là giá trị rời rạc sau một bước.
12|trapezoid|Tích phân số bằng quy tắc hình thang|x*(1+y)/2|1 12 0 12|Tính tích phân của đường thẳng nối (0,1) và (x,y) trên đoạn từ 0 đến x.|Giá trị trên đoạn là 1+(y−1)t/x.|Tích phân bằng x+(y−1)x/2. Công thức chính xác cho hàm affine.
12|projection|Chiếu trực giao lên một trục PCA|(3x+4y)/5|-8 8 -8 8|Điểm đã trừ trung bình (x,y). Tìm tọa độ chiếu lên trục chính hướng (3,4).|Chuẩn hóa vectơ hướng bằng cách chia cho độ dài 5.|Chiếu lên vectơ đơn vị bằng tích vô hướng. Chỉ dùng khi trục PCA đã biết.
12|svd|Giá trị suy biến của ma trận chéo|sqrt((x^2+y^2+abs(x^2-y^2))/2)|-9 9 -9 9|Tìm giá trị suy biến lớn nhất của ma trận chéo có đường chéo x và y.|Ma trận chuyển vị nhân ma trận gốc có hai trị riêng x² và y².|Lấy căn của trị riêng lớn hơn. Dùng max(a,b)=(a+b+|a−b|)/2.
12|tensor|Tích ngoài và chuẩn Frobenius|sqrt((1+x^2)*(1+y^2))|-6 6 -6 6|Tìm chuẩn Frobenius của tích ngoài hai vectơ (1,x) và (1,y).|Bốn phần tử của ma trận là 1,y,x,xy.|Tổng bình phương là (1+x²)(1+y²). Lấy căn không âm.
12|attention|Attention với hai khóa|1/(1+exp(y-x))|-6 6 -6 6|Điểm chú ý sau chia tỉ lệ là x và y. Tính trọng số softmax của khóa đầu.|Trọng số đầu là exp(x)/(exp(x)+exp(y)).|Chia cả tử và mẫu cho exp(x). Hai trọng số luôn cộng thành 1.
12|backprop|Lan truyền ngược qua một nơ-ron|2*x*(x*y-1)|-4 4 -4 4|Đầu vào x, trọng số y, mất mát (xy−1)². Tính gradient theo y.|Đặt z=xy. Đạo hàm mất mát theo z bằng 2(z−1).|Nhân với đạo hàm của z theo y bằng x theo quy tắc dây chuyền.
12|least|Hồi quy qua gốc tọa độ|(x+2y)/5|-10 10 -10 10|Khớp đường v=k·u với hai điểm (1,x), (2,y) bằng bình phương tối thiểu. Tìm k.|Tổng sai số bình phương là (k−x)²+(2k−y)².|Đạo hàm bằng 10k−2x−4y. Cho bằng 0, đạo hàm hai dương nên đây là cực tiểu duy nhất.
12|robot|Động học tay máy hai khâu|3*cos(x*pi/180)+2*cos((x+y)*pi/180)|-90 90 -90 90|Hai khâu dài 3 và 2, góc khớp tương đối x và y độ. Tìm hoành độ đầu tay máy.|Góc tuyệt đối của khâu thứ hai là x+y độ.|Chiếu từng khâu lên trục ngang rồi cộng. Đổi độ sang radian trước khi tính cos.
12|slam|Hợp nhất hai phép đo độc lập|(4x+y)/5|-8 8 -8 8|Hai phép đo vị trí x và y độc lập, không chệch, phương sai 1 và 4. Tìm ước lượng tuyến tính không chệch phương sai nhỏ nhất.|Đặt ước lượng ax+(1−a)y. Phương sai là a²+4(1−a)².|Đạo hàm bằng 10a−8, đạt cực tiểu tại a=4/5. Đây là mô hình hợp nhất một chiều.
12|control|Điều khiển tỉ lệ phản hồi|3*(x-y)|-5 5 -5 5|Giá trị đặt x và đầu ra y, hệ số tỉ lệ 3. Tính tín hiệu điều khiển trước bão hòa.|Sai lệch phản hồi âm được định nghĩa là giá trị đặt trừ giá trị đo.|Luật điều khiển tỉ lệ nhân sai lệch với hệ số 3, chưa xét giới hạn cơ cấu.
12|projection3d|Camera lỗ kim|8*x/y|-10 10 1 12|Camera tiêu cự 8, hoành độ điểm x và độ sâu y dương. Tìm hoành độ ảnh trên mặt phẳng ảo phía trước.|Tia nhìn đi qua tâm tạo hai tam giác đồng dạng.|Tỉ lệ hoành độ bằng tỉ lệ độ sâu, nên u/8=x/y.
12|physics|Động năng của vật rắn tịnh tiến|x*y^2/2|1 12 0 8|Vật có khối lượng x kg, tốc độ y m/s. Tìm động năng theo joule.|Từ trạng thái nghỉ và gia tốc không đổi a, ta có v²=2as.|Công của hợp lực là mas=mv²/2, bằng độ biến thiên động năng.
12|discrete|Số cạnh của đồ thị hai phía đầy đủ|x*y|1 12 1 12|Hai tập đỉnh rời nhau có x và y đỉnh. Mọi cặp khác phía nối đúng một cạnh. Tính số cạnh.|Mỗi đỉnh ở phía đầu nối được với y đỉnh.|Đếm từ một phía nên từng cạnh được đếm đúng một lần, cho xy cạnh.`;

const geometry = new Set('triangle rectborder grid triangle_area tank translation poly sector distance_line robot projection3d'.split(' '));
const ai = new Set('projection svd tensor attention backprop least robot slam control projection3d physics'.split(' '));
const calculus = new Set('partial taylor ode euler trapezoid'.split(' '));
const round = (x:number)=>Number(x.toFixed(7));
function axis(key:string,min:number,max:number):MathParamDef {
  return {key,label:key,min,max,step:1,defaultValue:Math.floor((min+max)/2)};
}
export const applied = source.split('\n').map(row=>{
  const [year,key,title,formula,bounds,question,why,therefore] = row.split('|');
  const grade = Number(year) as MathLessonItem['grade'];
  const [a,b,c,d]=bounds.split(' ').map(Number);
  const params=[axis('x',a,b),axis('y',c,d)];
  const tree = parseExpression(formula,'xy');
  const id='lab-'+key;
  const geo=geometry.has(key);
  const category:MathStepProblem['category']=calculus.has(key)?'calculus':ai.has(key)?'linear_ai':
    ['sample','conditional','variance'].includes(key)?'prob_comb':geo?'geometry':
    ['annuity'].includes(key)?'trig_log':'algebra';
  const difficulty:MathStepProblem['difficulty']=key==='sample'?'basic':grade>=12 || ['quadratic','sector','distance_line','conditional','annuity'].includes(key)?'hard':grade>=6?'medium':'basic';
  const result=(x:number,y:number)=>evaluate(tree,{x,y});
  const tex=formula.replace(/\*/g,' \\cdot ').replace(/pi/g,'\\pi ').replace(/(sqrt|abs|exp|cos)\(/g,'\\operatorname{$1}(');
  const problem=(x:number,y:number)=>question+' Cho $x='+x+'$, $y='+y+'$.';
  const examples=[[params[0].defaultValue,params[1].defaultValue],[b,d]].map(([x,y],i)=>({
    title:i?'Đối chiếu trên mô hình':'Thay dữ kiện',
    problem:problem(x,y),substitutionTeX:'F('+x+','+y+') \\approx '+round(result(x,y)),
    resultText:'Kết quả làm tròn đến 7 chữ số thập phân nếu cần.',presetParams:{x,y},
  }));
  const lesson:MathLessonItem={
    id, grade, title, branch:geo?'geometry':'algebra',difficulty:grade>=12?'advanced':'basic',
    branchSubLabel:ai.has(key)?'Toán ứng dụng và AI':calculus.has(key)?'Giải tích ứng dụng':'Mô hình hóa',
    formulaTeX:'F(x,y)='+tex,params,examples,
    symbols:[{symbolTeX:'x,y',meaning:question},{symbolTeX:'F',meaning:'Đại lượng cần tìm'}],
    proof:{methodName:'Từ dữ kiện đến công thức',steps:[
      {stepTitle:'Đặt bài toán',explanation:question,sandboxPreset:{x:a,y:c}},
      {stepTitle:'Lập quan hệ',explanation:why,sandboxPreset:examples[0].presetParams},
      {stepTitle:'Suy ra kết quả',explanation:therefore,mathTeX:'F(x,y)='+tex,sandboxPreset:{x:b,y:d}},
    ],qedTeX:'F(x,y)='+tex},
    sandboxKind:'function_3d',sandboxVariant:'surface:'+formula,defaultCamera:'3d',
    sandboxHint:'Độ cao là F(x,y). Điểm sáng biểu thị dữ kiện đang chọn. Với bài đếm chỉ đọc các điểm nguyên.',
  };
  function build(uid:string):MathStepProblem {
    const [x,y]=params.map(p=>p.min+Math.floor(Math.random()*(1+p.max-p.min)));
    const value=result(x,y), answer=round(value).toString();
    return {id:uid,title,category,difficulty,statement:problem(x,y),linkedTopic:id,isGenerated:true,
      steps:[{label:'Tìm giá trị cần tính',placeholder:'Số, phân số hoặc biểu thức',expected:answer,
        numericValue:value,tolerance:Number.isInteger(value)?1e-8:1e-4,explain:therefore}],
      hint1:why,hint2:therefore,hint3:'$F(x,y)='+tex+'$ nên $F('+x+','+y+') \\approx '+answer+'$.',
    };
  }
  return {lesson,result,template:{id:key,category,difficulty,build}};
});

