import {lesson,card,tex} from './lesson';
import {bars,interval} from './figures';
import {V,O,blue,amber,green,pink,seq,valueText as fmt,type Diagram} from '../diagram';
import {fixed,rectangle} from '../sceneKit';

// Rút không hoàn lại. Hàng trên là nhánh xanh, hàng dưới là nhánh vàng.
function tree(g:Diagram,x:number,y:number,match:boolean){
  for(const sign of [1,-1]){
    const b=new V(3,sign*2),n=sign>0?x:y;
    g.edge(O,b,sign>0?green:amber);
    g.point(b,n+'/'+(x+y),sign>0?green:amber);
    for(const j of [1,-1]){
      const p=new V(6,2*sign+j),k=(j>0?x:y)-Number(j===sign);
      g.edge(b,p,j>0?green:amber,(j===sign)===match?2:.5);
      g.point(p,k+'/'+(x+y-1),j>0?green:amber);
    }
  }
}
function plane(g:Diagram){
  g.polygon([new V(-4,0,-3),new V(4,0,-3),new V(4,0,3),new V(-4,0,3)]);
}
const mid=(a:number,b:number)=>(5*a+15*b)/(a+b);
export const high=[
lesson(10,'error','Sai số và số gần đúng',['inequalities'],'Sai số tương đối chỉ xác định khi mẫu số khác 0. Phân biệt giá trị đúng với số đo gần đúng.',
 card('Sai số tương đối so với giá trị đúng',tex`r=\frac{|a-x|}{|x|}\times100\%`,['Giá trị đúng',10,50,20],['Sai lệch có dấu',-5,5,-2],
 'Khoảng cách giữa số đo a và giá trị đúng x là sai số tuyệt đối. Đổi dấu độ lệch không làm đổi khoảng cách.',
 'Trong bài biết giá trị đúng khác 0, chia khoảng cách đó cho độ lớn của giá trị đúng rồi nhân 100.',
 (x,y)=>`Giá trị đúng ${x}, đo được ${x+y}. Tính sai số tương đối theo phần trăm.`,
 (x,y,v)=>`|${x+y} − ${x}| / ${x} × 100 ≈ ${fmt(v)}%`,(x,y)=>100*Math.abs(y)/x,
 (g,x,y)=>{interval(g,x-5,x+5,x+y);g.point(new V(4,0),String(x),green);}),
 card('Cận sai số khi cộng hai số đo',tex`|(a+b)-(u+v)|\le d_1+d_2`,['Sai số tối đa 1',1,5,2],['Sai số tối đa 2',1,6,3],
 'Nếu |a−u| ≤ d₁ và |b−v| ≤ d₂ thì sai lệch của tổng là (a−u)+(b−v).',
 'Bất đẳng thức tam giác cho cận d₁+d₂. Hai sai lệch cùng đạt cận dương cho dấu bằng.',
 'Hai phép đo có sai số không quá {x} và {y} mm. Sai số lớn nhất có thể của tổng là bao nhiêu mm?','{x} + {y} = {v} mm',(x,y)=>x+y,
 (g,x,_y,v)=>{g.edge(O,new V(x,0),green,2);g.edge(new V(x,0),new V(v,0),amber,2);g.edge(new V(-v,-1),new V(v,-1));g.point(new V(-v,-1),String(-v));g.point(new V(v,-1),String(v));})),
lesson(10,'outlier','Thống kê và xác suất',['probability'],'Một giá trị bất thường cần kiểm tra lại bối cảnh trước khi loại khỏi mẫu.',
 card('Giá trị ngoại lệ tác động đến số trung bình',tex`\Delta\bar{x}=\frac{b-a}{n}`,['Số cũ',2,8,5],['Số mới',10,40,30],
 'Trong mẫu 5 số, thay một số a bằng b làm tổng tăng b−a. Cỡ mẫu giữ nguyên.',
 'Chia mức tăng của tổng cho 5 để thấy một giá trị lớn có thể kéo trung bình lên.',
 'Thay {x} bằng {y} trong mẫu 5 phần tử. Trung bình tăng bao nhiêu?','({y} − {x}) / 5 = {v}',(x,y)=>(y-x)/5,
 (g,x,y)=>{bars(g,[3,4,5,6,y],['A','B','C','D','E'],4);for(const t of [x,y]){const h=4*(18+t)/(5*y);g.path([new V(0,h),new V(8,h)],t===x?pink:green);}}),
 card('Trung vị của mẫu chẵn đã sắp xếp',tex`M_e=\frac{x_k+x_{k+1}}{2},\quad n=2k`,['Giữa trái',2,9,5],['Giữa phải',10,17,12],
 'Với số lượng chẵn có hai vị trí giữa. Xếp tăng dần rồi bỏ từng cặp đầu và cuối.',
 'Trung vị theo quy ước là trung bình cộng của hai số còn lại, không nhất thiết có trong mẫu.',
 'Tìm trung vị mẫu 1, {x}, {y}, 20.','({x} + {y}) / 2 = {v}',(x,y)=>(x+y)/2,
 (g,x,y,v)=>{g.edge(O,new V(20,0));g.edge(new V(x,0),new V(y,0),green,2);for(const n of [1,x,y,20])g.point(new V(n,0),String(n),blue);g.point(new V(v,2),String(v));})),
lesson(10,'tree','Thống kê và xác suất',['probability'],'Rút không hoàn lại làm giảm cả tổng số bi và số bi thuộc màu vừa rút.',
 card('Sơ đồ cây chọn hai viên cùng màu',tex`P=\frac{x(x-1)+y(y-1)}{(x+y)(x+y-1)}`,['Bi xanh',2,8,4],['Bi vàng',2,8,3],
 'Xét các cặp có thứ tự của hai viên khác nhau. Vì rút ngẫu nhiên không hoàn lại nên có (x+y)(x+y−1) kết quả đồng khả năng.',
 'Cặp xanh có x(x−1) cách, cặp vàng có y(y−1) cách. Hai nhóm rời nhau nên cộng số cách rồi chia cho tổng.',
 'Rút ngẫu nhiên 2 lần không hoàn lại từ {x} bi xanh và {y} bi vàng. Tính xác suất cùng màu.',
 (x,y,v)=>`${x*(x-1)+y*(y-1)} / ${(x+y)*(x+y-1)} ≈ ${fmt(v)}`,(x,y)=>(x*(x-1)+y*(y-1))/((x+y)*(x+y-1)),(g,x,y)=>tree(g,x,y,true)),
 card('Hai thứ tự cho một cặp khác màu',tex`P=\frac{2xy}{(x+y)(x+y-1)}`,['Bi xanh',2,8,3],['Bi vàng',2,8,5],
 'Rút xanh rồi vàng có xy cách. Rút vàng rồi xanh có yx cách, hai nhánh không giao nhau.',
 'Đếm cả hai thứ tự trong không gian mẫu có thứ tự. Xác suất này cộng với xác suất cùng màu bằng 1.',
 'Hộp {x} xanh, {y} vàng. Rút ngẫu nhiên hai viên không hoàn lại. Xác suất khác màu bằng bao nhiêu?',
 (x,y,v)=>`${2*x*y} / ${(x+y)*(x+y-1)} ≈ ${fmt(v)}`,(x,y)=>2*x*y/((x+y)*(x+y-1)),(g,x,y)=>tree(g,x,y,false))),
lesson(11,'projection','Hình học không gian',['space_3d'],'Hướng chiếu phải cắt mặt phẳng. Phép chiếu song song có thể thay đổi góc và độ dài.',
 card('Phép chiếu song song lên mặt phẳng',tex`(u,h,w)\mapsto (u+kh,0,w)`,['Độ cao h',1,4,3],['Độ lệch k',-1,1,1],
 'Chọn mặt phẳng y = 0 và hướng chiếu (k,−1,0). Qua P dựng đường thẳng có tọa độ (u+kt,h−t,w).',
 'Thay h−t = 0 suy ra t = h duy nhất. Tọa độ thứ nhất của ảnh là u+kh, còn tọa độ thứ ba giữ nguyên.',
 'Chiếu P(0,{x},1) theo hướng ({y},−1,0) lên y = 0. Hoành độ ảnh là bao nhiêu?','0 + ({y}) × {x} = {v}',(x,y)=>x*y,
 (g,h,k)=>{plane(g);const a=new V(0,h,1),b=new V(-1,h,-1),a1=new V(k*h,0,1),b1=new V(-1+k*h,0,-1);g.edge(a,b,amber);g.edge(a1,b1,green);g.edge(a,a1);g.edge(b,b1);g.point(a,'P');g.point(a1,'P′',green);g.point(b,'Q');g.point(b1,'Q′',green);},true),
 card('Ảnh của trung điểm qua phép chiếu',tex`M'=\frac{A'+B'}{2}`,['Hoành độ ảnh A',-4,-1,-3],['Hoành độ ảnh B',1,4,2],
 'Phép chiếu song song lên y = 0 theo hướng (1,−1,0) có công thức (u+h,0,w).',
 'Áp dụng cho trung bình tọa độ A và B được trung bình tọa độ hai ảnh. Nếu hai ảnh phân biệt thì đó là trung điểm.',
 'A′ và B′ có hoành độ {x} và {y}. Tính hoành độ ảnh trung điểm AB.','({x} + {y}) / 2 = {v}',(x,y)=>(x+y)/2,
 (g,x,y)=>{plane(g);const a=new V(x-1,1,0),b=new V(y-3,3,0);g.edge(a,b,amber);g.edge(new V(x,0,0),new V(y,0,0),green);['A','M','B'].forEach((s,i)=>{const p=a.clone().lerp(b,i/2),q=new V(p.x+p.y,0,0);g.edge(p,q);g.point(p,s);g.point(q,s+'′',green);});},true)),
lesson(11,'groups','Thống kê và xác suất',['probability'],'Dùng điểm giữa lớp chỉ cho số trung bình gần đúng nếu không còn dữ liệu gốc.',
 card('Ước lượng trung bình bằng giá trị đại diện',tex`\bar{x}\approx\frac{5x+15y}{x+y}`,['Tần số [0,10)',1,12,3],['Tần số [10,20)',1,12,5],
 'Hai khoảng [0,10) và [10,20) có trung điểm 5 và 15. Thay mỗi quan sát bằng trung điểm lớp chứa nó.',
 'Tổng đại diện bằng 5x + 15y. Chia cho số quan sát x + y thay vì chia cho số lớp.',
 'Hai lớp [0,10), [10,20) có tần số {x}, {y}. Ước lượng trung bình.','(5 × {x} + 15 × {y}) / ({x} + {y}) ≈ {v}',mid,
 (g,x,y,v)=>{rectangle(g,0,0,10,x);rectangle(g,10,0,10,y,green);g.edge(new V(v,0),new V(v,Math.max(x,y)+2),amber,2);g.point(new V(v,Math.max(x,y)+2),fmt(v));}),
 card('Mốt nội suy khi lớp giữa cao nhất',tex`M_o=10+10\frac{m-a}{2m-a-b}`,['Lớp trái a',1,9,6],['Lớp phải b',1,9,4],
 'Ba khoảng bằng nhau có độ rộng 10, lớp giữa [10,20) có tần số m = 10. Hai chênh lệch d₁ = m−a và d₂ = m−b đều dương.',
 'Quy ước nội suy chia bề rộng theo tỉ lệ d₁ : d₂. Từ t/(10−t) = d₁/d₂ suy ra t = 10d₁/(d₁+d₂), rồi cộng cận trái.',
 'Các lớp [0,10), [10,20), [20,30) có tần số {x}, 10, {y}. Ước lượng mốt.','10 + 10(10 − {x}) / (20 − {x} − {y}) ≈ {v}',(x,y)=>10+10*(10-x)/(20-x-y),
 (g,x,y,v)=>{[x,10,y].forEach((n,i)=>rectangle(g,10*i,0,10,n,i===1?green:blue));g.edge(new V(10,x),new V(20,10),amber);g.edge(new V(10,10),new V(20,y),pink);g.point(new V(v,0),fmt(v));g.path([new V(v,0),new V(v,x+(v-10)*(10-x)/10)],amber);})),
lesson(11,'quartile','Thống kê và xác suất',['probability'],'Tần số tích lũy là tổng đến hết một lớp, khác tần số riêng của lớp đó.',
 card('Tứ phân vị thứ nhất trên đường tích lũy',tex`Q_1=10+10\frac{10-x}{y}`,['Tần số đầu',1,9,6],['Tần số giữa',10,20,16],
 'Với 40 quan sát trong ba khoảng độ rộng 10 bắt đầu từ 0, vị trí 1/4 là 10. Khi x < 10 < x+y, vị trí đó nằm trong lớp thứ hai.',
 'Nội suy tuyến tính giữa hai điểm (10,x) và (20,x+y). Hệ số đi từ trái sang phải là (10−x)/y.',
 'Có 40 số liệu, hai lớp đầu [0,10), [10,20) có tần số {x}, {y}. Ước lượng Q₁.','10 + 10(10 − {x}) / {y} ≈ {v}',(x,y)=>10+10*(10-x)/y,
 (g,x,y,v)=>{g.path([O,new V(10,x),new V(20,x+y),new V(30,40)],green);g.path([new V(0,10),new V(v,10),new V(v,0)],amber);g.point(new V(v,10),'Q₁');g.point(new V(30,40),'40');}),
 card('Khôi phục tần số từ tổng tích lũy',tex`n_i=F_i-F_{i-1}`,['Tích lũy trước',2,9,7],['Tích lũy sau',10,24,15],
 'Tổng đến lớp hiện tại gồm số quan sát các lớp trước và số trong lớp này.',
 'Trừ phần tích lũy trước đó để loại đúng phần chung.',
 'Tần số tích lũy tăng từ {x} lên {y}. Tần số lớp mới là bao nhiêu?','{y} − {x} = {v}',(x,y)=>y-x,
 (g,x,y,v)=>{rectangle(g,0,0,x,3);rectangle(g,x,0,v,3,green);g.point(new V(x,0),String(x));g.point(new V(y,0),String(y));})),
lesson(12,'variation','Giải tích',['calculus'],'Cần xét sự đổi dấu của đạo hàm, chỉ có đạo hàm bằng 0 chưa đủ kết luận cực trị.',
 card('Bảng biến thiên của hàm bậc ba',tex`f(t)=t^3-3a^2t+b,\quad a>0`,['Tham số a',1,4,2],['Tịnh tiến b',-4,4,1],
 'Đạo hàm 3(t−a)(t+a) dương ngoài hai nghiệm và âm ở giữa. Hàm tăng, giảm rồi tăng trên ba khoảng tương ứng.',
 'Tại −a, đạo hàm đổi từ dương sang âm nên cực đại là b+2a³. Tại a, cực tiểu là b−2a³.',
 'Cho f(t) = t³ − 3·{x}²t + ({y}). Tìm giá trị cực đại địa phương.',
 (x,y,v)=>`↗ CĐ (−${x}, ${v}) ↘ CT (${x}, ${y-2*x**3}) ↗`,(x,y)=>y+2*x**3,
 (g,x,y,v)=>{const pt=(u:number)=>new V(u*2,(u**3-3*u)*.86+y/x**3*.86);
   g.path(seq(121,i=>pt(i/30-2)),green);g.point(pt(-1),'CĐ '+v);g.point(pt(1),'CT '+(y-2*x**3));
   g.edge(new V(-4,0),new V(4,0));g.edge(new V(0,Math.min(-.45,pt(-2).y)),new V(0,Math.max(.45,pt(2).y)));
   for(const u of [-1,1]){
     const p=pt(u),q=new V(p.x,0);
     g.path([p,q],amber,.7);g.point(q,String(x*u),amber,.5);
   }}),
 card('Điểm dừng không phải cực trị',tex`f(t)=(t-a)^3+b,\quad f'(t)=3(t-a)^2`,['Hoành độ a',-3,3,1],['Tung độ b',-3,3,2],
 'Đạo hàm bằng 0 tại a, còn ở hai phía đều dương. Hàm lập phương tăng nghiêm ngặt.',
 'Điểm (a,b) có tiếp tuyến ngang nhưng không có đổi chiều biến thiên. Đồ thị cắt tiếp tuyến ở đó.',
 'Với f(t) = (t − ({x}))³ + ({y}), điểm dừng có tung độ nào?','f({x}) = {v} · Không có cực trị',(_x,y)=>y,
 (g,x,y)=>{g.path(seq(101,i=>new V(x+i/25-2,y+(i/25-2)**3)),green);g.edge(new V(x-4,y),new V(x+4,y),amber);g.point(new V(x,y),'I');})),
lesson(12,'asymptote','Giải tích',['calculus'],'Một điểm không thuộc tập xác định có thể là lỗ thủng. Cần xét giới hạn trước khi kết luận có tiệm cận đứng.',
 card('Tách phần dư để tìm tiệm cận xiên',tex`f(t)=t+b+\frac{a}{t},\quad a>0`,['Phần dư a',1,4,2],['Hệ số tự do b',-3,3,1],
 'Chia t²+bt+a cho t khác 0 được thương t+b và dư a. Hiệu với đường thẳng y=t+b là a/t.',
 'Ở cả hai vô cực hiệu tiến về 0, nên có tiệm cận xiên y=t+b. Tại 0, phần dư khác 0 tạo tiệm cận đứng.',
 'Với f(t) = t + ({y}) + {x}/t, khoảng cách theo phương thẳng đứng tới đường tiệm cận tại t=4 là bao nhiêu?','|f(4) − (4 + {y})| = {x}/4 = {v}',x=>x/4,
 (g,x,y)=>{for(const s of [-1,1])g.path(seq(81,i=>{const t=s*(x/6+(6-x/6)*i/80);return new V(t,t+y+x/t);}),green);
 g.edge(new V(-6,-6+y),new V(6,6+y),amber);g.edge(new V(0,y-7),new V(0,y+7));g.edge(new V(4,4+y),new V(4,4+y+x/4),pink,2);g.point(new V(4,4+y+x/4),'P');}),
 card('Gián đoạn có thể khử sau rút gọn',tex`\frac{t^2-a^2}{t-a}=t+a,\quad t\ne a`,['Tham số a',-4,4,2],fixed,
 'Tách tử thành (t−a)(t+a). Chỉ được khử nhân tử chung khi t khác a.',
 'Giới hạn của biểu thức khi t tới a là 2a hữu hạn. Lỗ thủng nằm tại (a,2a), hàm ban đầu vẫn không xác định tại a.',
 'Tìm giới hạn (t² − ({x})²)/(t − ({x})) khi t tới {x}.','Giới hạn bằng 2 × ({x}) = {v}',x=>2*x,
 (g,x)=>{const p=new V(x,2*x);g.circle(p,.22,amber);for(const s of [-1,1])g.edge(new V(x+s*.16,2*x+s*.16),new V(x+s*4,2*x+s*4),green);g.point(new V(x,2*x+1),'Lỗ thủng');})),
lesson(12,'spread','Thống kê và xác suất',['probability'],'Phương sai có đơn vị bình phương. Dùng độ lệch chuẩn khi muốn diễn giải độ phân tán theo đơn vị gốc.',
 card('So sánh độ phân tán khi cùng trung bình',tex`s^2=\frac{2a^2}{2+m}`,['Độ lệch a',1,9,4],['Tần số giữa m',1,10,6],
 'Ba lớp đều có độ rộng a, trung điểm 10−a, 10, 10+a và tần số 1, m, 1. Hai độ lệch ngoài đối nhau nên trung bình bằng 10.',
 'Tổng bình phương độ lệch là 2a². Chia cho m+2 theo công thức phương sai phổ thông. Giữ a cố định, tăng m làm giảm phương sai.',
 (x,y)=>`Các giá trị đại diện ${10-x}, 10, ${10+x} có tần số 1, ${y}, 1. Tính phương sai. Trả lời theo mẫu số n.`,
 (x,y,v)=>`2 × ${x}² / ${y+2} ≈ ${fmt(v)} · s ≈ ${fmt(Math.sqrt(v))}`,(x,y)=>2*x*x/(2+y),
 (g,x,y)=>{for(const s of [-1,0,1]){const n=s===0?y:1;rectangle(g,10+s*x-x/2,0,x,n,s===0?blue:green);g.point(new V(10+s*x,n),String(10+s*x));}g.edge(new V(10,0),new V(10,y+1),amber);}),
 card('Đổi đơn vị đo và độ lệch chuẩn',tex`s_{aX+b}=|a|s_X`,['Hệ số a',-4,4,-2],['Độ lệch chuẩn ban đầu',1,5,3],
 'Trung bình mới bằng a lần trung bình cũ cộng b. Mỗi độ lệch quanh trung bình mới bằng a lần độ lệch cũ.',
 'Bình phương và lấy trung bình làm phương sai nhân a². Lấy căn không âm cho hệ số |a|, kể cả a = 0.',
 'Biết sX = {y}, đặt Y = ({x})X + 5. Tìm độ lệch chuẩn của Y.','|{x}| × {y} = {v}',(x,y)=>Math.abs(x)*y,
 (g,x,y,v)=>{for(const s of [-1,1]){g.edge(new V(0,2),new V(s*y,2),blue);g.point(new V(s*y,2),String(s*y),blue);g.edge(new V(5,0),new V(5+x*y*s,0),green);if(v||s>0)g.point(new V(5+x*y*s,0),String(5+x*y*s),green);}})),
];
