import { objectSpec } from './foundationObjects';
import { plotSpec } from './functionPlot';

// Tên trong sổ công thức | độ cao | ý nghĩa hai trục. ^ và $ giới hạn vị trí khớp.
const rows=`Kết hợp phép cộng|(x+y)+3|Số đầu|Số thứ hai, số cuối 3
Tính chất số 0|x+0|Số hạng|Lát cắt
Số liền trước|x+2*y-1|Số tự nhiên|0 trước, 1 sau
So sánh số có 2 chữ số|10*x+y-45|Hàng chục|Đơn vị, so với 45
Số lớn nhất / bé nhất|10*x+y|Hàng chục|Hàng đơn vị
Chia hết cho 1|x/1|Số bị chia|Lát cắt
Tính chất số 1 và số 0|x*y|Thừa số|Nhân với 0 hoặc 1
Tính chất tổng độ lệch|(x-(x+y)/2)+(y-(x+y)/2)|Số thứ nhất|Số thứ hai
Tổng - Tỉ số|60*x/(x+y)|p, tổng 60|q, tìm số thứ nhất
Hiệu - Tỉ số|12*x/(x-y)|p, hiệu 12|q, tìm số lớn
Tìm hai số từ Tổng|60*x/(x+y)|p, tổng 60|q, tìm số thứ nhất
Tìm hai số từ Hiệu|12*x/(x-y)|p, hiệu 12|q, tìm số lớn
Diện tích Hình bình hành theo góc|x*5*sin(y*pi/12)|Cạnh a, cạnh b = 5|Góc theo bậc 15°
Bất đẳng thức diện tích Hình bình hành|x*5*(1-sin(y*pi/12))|Cạnh a, b = 5|Góc theo bậc 15°, F = ab − S
Chu vi Hình thang|x+(x+6)+2*sqrt(y^2+9)|Đáy bé, đáy lớn hơn 6|Chiều cao thang cân
Mẹo chia nhẩm|x/(1/y)|Số bị chia|Nghịch đảo số chia
Giả thiết tạm|(10*10-(50+5*x))/5|S = 50 + 5x|N = 10, a = 10, b = 5
Tách gộp tròn chục|x+(10-x)+(y-(10-x))|Số hạng đầu|Số hạng sau
Trừ qua 10|10+x-y|Hàng đơn vị|Số trừ
cộng và trừ ngược|x+y|Số hạng a|Số hạng b
Quy luật cộng đều|2+(x-1)*y|Số thứ tự n|Bước d, đầu là 2
Dãy số chẵn liên tiếp|2*x|Số thứ tự n|Lát cắt
Dãy số lẻ liên tiếp|2*x-1|Số thứ tự n|Lát cắt
Dãy số tam giác|x*(x+1)/2|Số hàng|Lát cắt
Dãy số chính phương|x^2|Cạnh|Lát cắt
Quy luật đếm cách d|x+y|Số hiện tại|Bước d
Giao hoán & Kết hợp phép nhân|x*y|Số hàng|Số cột
Phân phối phép nhân|x*(y+3)|Hệ số a|b, với c = 3
Bản chất phép nhân|x*y|Giá trị a|Số lần lặp
Chia một tổng|(x+6)/y|a, với b = 6|Số chia
Trồng cây cả hai đầu|x+1|Số khoảng|Lát cắt
Trồng cây một đầu|x|Số khoảng|Lát cắt
Không trồng cây ở cả hai|x-1|Số khoảng|Lát cắt
cắt dây|x-1|Số đoạn|Lát cắt
Đếm số tầng|abs(x-y)|Tầng đầu|Tầng cuối
Thang đo thời gian|60*x+y|Giờ|Phút lẻ
Thang đo độ dài|x*10^y|Độ dài|Số bậc đổi
Thang đo khối lượng|x*10^y|Khối lượng|Số bậc đổi
số hạng chưa biết|x-y|Tổng|Số hạng đã biết
Tìm số bị trừ|x+y|Hiệu|Số trừ
Tìm thừa số|x/y|Tích|Thừa số đã biết
Tìm số bị chia|x*y|Thương|Số chia
Tìm x trong phép chia có dư|x*(y+1)+1|Thương|Số chia trừ 1, dư 1
Số dư lớn nhất|x-1|Số chia|Lát cắt
Định lý chia Euclid|x*(y+1)+1|Thương|Số chia trừ 1, dư 1
Diện tích Hình chữ nhật|x*y|Chiều dài|Chiều rộng
Số số hạng dãy|(x*y)/y+1|Số bước|Bước d, hiệu = xy
Tổng Gauss dãy|(x+y)*5|Đầu|Cuối, n = 10
Tổng n số tự nhiên|x*(x+1)/2|Số hạng cuối|Lát cắt
Tổng n số lẻ|x^2|Số lượng n|Lát cắt
Tổng n số chẵn|x*(x+1)|Số lượng n|Lát cắt
Rút về đơn vị dạng 1|x*6/y|Tổng cũ|Số phần cũ, mới 6
Rút về đơn vị dạng 2|y*12/x|Tổng cũ|Số phần cũ, tổng mới 12
Phương pháp tìm tỉ số|x*y|Tổng cũ|Tỉ số
Tính chất cơ bản phân số|x/y|Tử số|Mẫu số
Cộng trừ phân số|x/3+y/4|Tử thứ nhất, mẫu 3|Tử thứ hai, mẫu 4
Nhân & Chia hai phân số|x/3*y/4|Tử thứ nhất, mẫu 3|Tử thứ hai, mẫu 4
So sánh phân số cùng tử|1/x-1/y|Mẫu thứ nhất|Mẫu thứ hai, tử 1
Trung bình cộng n số|x/y|Tổng|Số lượng
Tìm tổng khi biết TBC|x*y|Trung bình|Số lượng
Trung bình cộng dãy|0.5*(x+y)|Đầu|Cuối
Trung bình cộng có trọng|(2*x+3*y)/5|Giá trị trọng số 2|Giá trị trọng số 3
Bù trừ phần hơn|3*(x+3)-y|Trung bình trừ 3|Tổng hai số đã biết
Số lớn (Tổng|(2*x+2*y)/2|Nửa tổng|Nửa hiệu
Số bé (Tổng|(2*x-2*y)/2|Nửa tổng|Nửa hiệu
Tổng số phần|x+y|Số phần p|Số phần q
3 số theo tỉ lệ|60*x/(x+y+3)|Phần p, tổng 60|Phần q, r = 3
thêm/bớt không đổi tổng|(x+1)+(y-1)|Số thứ nhất|Số thứ hai
Hiệu số phần|abs(x-y)|Số phần p|Số phần q
tính tuổi|(x+5)-(y+5)|Tuổi thứ nhất|Tuổi thứ hai
Cộng/trừ cùng một số|(x+2)-(y+2)|Số thứ nhất|Số thứ hai
^Diện tích Hình bình hành$|x*y|Đáy|Chiều cao
Diện tích theo 2 cạnh|x*y*sin(pi/3)|Cạnh a|Cạnh b, góc 60°
Tổng bình phương 2 đường chéo|2*(x^2+y^2)|Cạnh a|Cạnh b
Chu vi Hình thoi|4*x|Cạnh|Lát cắt
Diện tích Hình thoi (2|x*y/2|Đường chéo 1|Đường chéo 2
^Diện tích Hình thoi theo cạnh|x^2*sin(y*pi/12)|Cạnh|Góc theo bậc 15°
Hệ thức cạnh và hai đường|sqrt(x^2+y^2)/2|Đường chéo 1|Đường chéo 2
Chiều cao Hình thoi|x*y/sqrt(x^2+y^2)|Đường chéo 1|Đường chéo 2
bốc tất|x+1|Số màu|Lát cắt
Thang đơn vị diện tích|100*x|Diện tích|Đổi một bậc
Quy đổi nhanh héc|10000*x|Héc-ta|Đổi sang m²
Thang đơn vị thể tích|1000*x|Thể tích|Đổi một bậc
Quy đổi sang dung tích|1000*x|Lít|Đổi sang ml
Tổng vận tốc|x/y|Quãng đường|Thời gian
Hai xe xuất phát không|((x+10)-y)/3|Quãng đường trừ 10|Đi trước, tổng tốc độ 3
Quãng đường xe sau|x*(y+1)|Khoảng cách|Vận tốc trước, chênh 1
Hai xe xuất phát cùng|x*y|Tốc độ xe trước|Thời gian sớm, chênh 1
kim đồng hồ|12*x/11|Số lần trùng sau 12h|Lát cắt
Tỉ số phần trăm|100*x/y|Tử|Mẫu
Tìm p%|x*y/100|Giá trị A|Phần trăm
Tìm số A khi|100*x/y|Giá trị B|Phần trăm
Tăng thêm|x*(1+y/100)|Ban đầu|Mức tăng %
Tỉ lệ tăng giảm kép|x*(1+y/100)*(1-y/100)|Ban đầu|Tăng rồi giảm cùng %
pha trộn|(2*x+3*y)/5|Nồng độ phần 2 kg|Nồng độ phần 3 kg
Diện tích Hình thang|(x+y)*1.5|Đáy 1|Đáy 2, cao 3
Tính chiều cao và tổng|2*x/y|Diện tích|Tổng hai đáy
Đường trung bình Hình thang|(x+y)/2|Đáy 1|Đáy 2
Tỉ số diện tích hai tam giác|x/y|Đáy thứ nhất|Đáy thứ hai
^Chu vi đáy|2*(x+y)|Chiều dài|Chiều rộng
Hình hộp chữ nhật (Sxq|3*x*y|Chiều dài|Rộng, tính V với cao 3
^Đường chéo không gian|sqrt(x^2+y^2+9)|Chiều dài|Chiều rộng, cao 3
Đường chéo mặt|x*sqrt(3)|Cạnh lập phương|Đường chéo khối
Tìm chiều cao hộp|x/y|Thể tích|Diện tích đáy
Cộng/Trừ số thập|x/10+y/100|Phần mười|Phần trăm
Nhân nhẩm với 10,|10*x|Thừa số|Nhân mười
Nhân nhẩm với 0.1|x/10|Thừa số|Chia mười
Bộ chuyển đổi vàng|x/y|Tử|Mẫu
Độ dài thực tế|x*y|Độ dài bản đồ|Hệ số n
Độ dài bản đồ|x/y|Độ dài thật|Hệ số n
Diện tích thực tế|x*y^2|Diện tích bản đồ|Hệ số n
tỉ lệ nghịch|x/y|Tổng công|Số người
Hai vòi cùng|x*y/(x+y)|Thời gian vòi 1|Thời gian vòi 2
Một vòi chảy vào|x*(x+y)/y|Thời gian chảy vào|Chênh lệch thời gian
Ba đội cùng|1/(1/x+1/y+1/6)|Thời gian đội 1|Thời gian đội 2, đội 3 là 6`.split('\n').map(row=>row.split('|'));

export function foundationModel(name:string) {
  const object=objectSpec(name);
  if(object)return object;
  const row=rows.find(([pattern])=>{
    const key=pattern.replace(/^[\^]|\$$/g,'').toLowerCase();
    const s=name.toLowerCase();
    return pattern.endsWith('$')?s===key:pattern.startsWith('^')?s.startsWith(key):s.includes(key);
  });
  if(!row)return null;
  const [key,expr,x,y]=row;
  const spec=plotSpec('surface',expr);
  const [a,b]=spec.params;
  const single=!expr.includes('y');
  Object.assign(a,{min:1,max:9,step:1,defaultValue:4,label:'x · '+x});
  Object.assign(b,{min:1,max:9,step:1,defaultValue:3,label:'y · '+y});
  if(key.startsWith('Tách'))for(const p of spec.params)Object.assign(p,{min:6,defaultValue:7});
  if(key.startsWith('Trừ qua')){a.max=4;b.min=5;b.defaultValue=6;}
  if(/số hạng chưa|Tổng$|tính tuổi|Cộng\/trừ cùng/.test(key)){a.min=5;a.defaultValue=7;b.max=4;}
  if(key.startsWith('Hiệu -')||key.startsWith('Tìm hai số từ Hiệu')){
    a.min=5;a.defaultValue=7;b.max=4;
  }
  if(key.startsWith('Số liền')||key.startsWith('Tính chất số 1'))Object.assign(b,{min:0,max:1,defaultValue:1});
  if(key.startsWith('Số lớn nhất')||key.startsWith('So sánh số'))b.min=0;
  if(key.startsWith('Thang đo'))b.max=6;
  if(single)Object.assign(b,{min:0,max:1,defaultValue:0,label:'y · '+y+' (không đổi kết quả)'});
  spec.sandboxHint='Độ cao F = '+expr+'. '+(single?'Hai lát cắt cùng giá trị. ':'')+'Với bài đếm, chỉ đọc tại các điểm nguyên hợp lệ.';
  return spec;
}
