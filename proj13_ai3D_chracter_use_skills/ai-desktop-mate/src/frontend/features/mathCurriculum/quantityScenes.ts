import {register,fixed,rectangle,type Axis} from './sceneKit';
import {V,O,mix,polar,seq,blue,green,pink,purple,amber,valueText as fmt} from './diagram';
import {family,dots,arc,dist,frac,mark} from './sceneTools';
const a:Axis=['Số thứ nhất',2,8,5],b:Axis=['Số thứ hai',1,6,3],n:Axis=['Số phần n',2,9,5];
family(["g1-alg-add-sub|Quan hệ cộng và trừ ngược nhau",
  "g1-alg-number-line|Quy luật đếm cách d",
  "g3-alg-find-x|Tìm số bị trừ & số trừ (Phép trừ)",
  "g4-alg-sum-ratio|Tổng số phần bằng nhau"],a,b,(g,x,y,k)=>{
 if(k===1){
  for(let i=0;i<=4;i++){const p=new V(x+i*y);g.point(p,String(p.x));if(i)arc(g,y/2,0,Math.PI,green,new V(p.x-y/2));}
  return ['Số tiếp theo = '+(x+y),'Bắt đầu từ '+x+', mỗi bước thêm '+y+'.'];
 }
 if(k===3){rectangle(g,0,0,x+y,1);for(let i=0;i<x+y;i++)rectangle(g,i,0,1,1,i<x?blue:green);}
 else {dots(g,x,x);dots(g,y,y,green,x+.4);mark(g,new V(-.4,-1),new V(x+y,-1),String(x+y));if(k===2)g.edge(new V(-.4,.6),new V(x-.6,.6),pink);}
 return [k===2?'? − '+x+' = '+y:'Tổng = '+(x+y),['Bỏ nhóm xanh ngọc còn '+x+' vật.','','Số bị trừ là '+(x+y)+'.','Hai nhóm có '+x+' và '+y+' phần cùng cỡ.'][k]];
});
family(["g1-alg-pattern|Dãy số tam giác (Kangaroo Lớp 1-3)",
  "g3-alg-gauss|Tổng n số tự nhiên đầu tiên","g1-alg-pattern|Dãy số chính phương",
  "g3-alg-gauss|Tổng n số lẻ đầu tiên"],n,fixed,(g,x,_y,k)=>{
 for(let i=0;i<x;i++)for(let j=0;j<x;j++){
  if(k===0&&j>i)continue;
  g.point(new V(j,-i),'',k===1&&j>i?purple:k===3&&Math.max(i,j)===x-1?amber:(k===2?i:Math.max(i,j))%2?blue:green,1.4);
 }
 if(k===1)dots(g,x,x,purple,0,-x);
 return [k<2?'1 + … + '+x+' = '+x*(x+1)/2:x+'² = '+x*x,
 ['Hàng i có i chấm.','Hai màu đối chiếu hai nửa. Cả hình có n(n+1) chấm.','Số hàng bằng số cột.','Viền chữ L mới có '+(2*x-1)+' chấm.'][k]];
});
family(["lab-less",
  "lab-compare"],['Số lượng x',11,19,15],['Số lượng y',2,9,5],(g,x,y,k)=>{
 if(k){dots(g,x,x);dots(g,y,y,green,0,2);for(let i=0;i<y;i++)g.path([new V(i),new V(i,2)]);}
 else {dots(g,x-y,6);dots(g,y,5,pink,7);g.path([new V(6,-1),new V(6,4)],pink);}
 return [(k?'Nhiều hơn ':'Còn lại ')+(x-y),k?'Ghép từng cặp rồi đếm số chưa ghép.':'Phần màu hồng đã cho đi.'];
});
family(["g2-alg-mul-div|Giao hoán & Kết hợp phép nhân",
  "g2-alg-mul-div|Bản chất phép nhân là cộng lặp",
  "g3-alg-find-x|Tìm số bị chia & số chia (Phép chia)",
  "g3-geo-rect|Diện tích Hình chữ nhật (Lưới ô vuông)",
  "g3-alg-unit-reduction|Phương pháp tìm tỉ số (khi n2 chia hết n1)",
  "g4-alg-average|Tìm tổng khi biết TBC",
  "g4-geo-parallelogram-rhombus|Diện tích Hình bình hành","g3-alg-find-x|Tìm thừa số chưa biết (Phép nhân)",
  "g4-alg-average|Trung bình cộng n số"],a,b,(g,x,y,k)=>{
 if(k===6){g.polygon([O,new V(x),new V(x+1,y),new V(1,y)],'ABCD');mark(g,new V(1),new V(1,y),'h',green);}
 else if(k===3){for(let i=0;i<x;i++)for(let j=0;j<y;j++)rectangle(g,i,j,1,1,(i+j)%2?blue:green);}
 else {
  for(let j=0;j<y;j++){
   const size=(k===5||k===8)&&y>1?x+(j===0?-1:j===1?1:0):x;
   dots(g,size,size,j%2?green:blue,0,1.4*j);
   if([1,2,7].includes(k))g.point(new V(-1.5,1.4*j),k===7?'?':String(k===1?x*(j+1):x));
  }
  if(k===0)dots(g,x*y,y,amber,x+1);
  if(k===8)mark(g,new V(0,-1),new V(x,-1),'TB');
  if(k===5||k===8)g.edge(new V(x-.5,-1),new V(x-.5,1.4*y),amber);
 }
 return [[x+' × '+y+' = '+y+' × '+x,y+' nhóm × '+x+' = '+x*y,x*y+' : '+y+' = '+x,'S = '+x*y,'Tỉ số = '+x*y+' : '+x+' = '+y,'Tổng = '+x*y,'S = '+x*y,x*y+' = ? × '+y,'Trung bình = '+x][k],
 ['Xoay cách xếp, số chấm giữ nguyên.','Nhãn ghi tổng sau mỗi lần cộng.','Chia đều thành '+y+' nhóm.','Đếm các ô vuông đơn vị.','Mỗi hàng dài bằng hàng đầu.','Nhân trung bình với số nhóm.','Cạnh đáy nhân chiều cao vuông góc.','Tìm thừa số bằng phép chia, được '+x+'.','Chia tổng '+x*y+' cho '+y+' nhóm.'][k]];
});
family(["g5-alg-chase|Hai xe xuất phát cùng vị trí (Xe trước đi sớm hơn t₀)",
  "g5-alg-ratio-map|Độ dài thực tế từ bản đồ","g5-alg-meet|Tổng vận tốc khi biết quãng đường & thời gian gặp",
  "g5-alg-ratio-map|Độ dài bản đồ từ thực tế",["g4-geo-unit-area-vol|Thang đơn vị thể tích (x1000 mỗi bậc)",'y'],
  ["g4-geo-unit-area-vol|Quy đổi sang dung tích Lít / Mililít",'y'],"g2-alg-time-measure|Thang đo độ dài (x10 mỗi bậc)",
  "g2-alg-time-measure|Thang đo khối lượng (x10 mỗi bậc)"],a,['Hệ số hoặc số bậc',1,3,2],(g,x,y,k)=>{
 const factor=k<4?[y,y*1000,y,y*1000][k]:k<6?1000:10**Math.min(3,y);
 const units=['km','cm','km/h','cm','cm³','mL','mm','g'];
 const val=x*factor;
 const steps=k<4?x:k<6?3:Math.min(3,y);
 for(let i=0;i<=steps;i++){
   const P=new V(i*2,k<4?0:-i);
   if(i)g.edge(new V(i*2-2,k<4?0:1-i),P,green);
   g.point(P,String(k<4?i*factor:x*10**i));
 }
 if(k===0||k===2)g.point(O,'A',blue);
 if(k===2)g.edge(new V(2*x,.8),new V(x,.8),amber);
 if(k===3)mark(g,O,new V(x*2),x+' cm',green);
 if(k===4||k===6)rectangle(g,-.5,-1,.6,1);
 if(k===5||k===7)g.circle(O,.54,purple);
 if(k===5)g.edge(O,new V(0,-1),amber);
 return [['Đi trước '+val+' km','Thực tế '+val+' cm','Tổng vận tốc '+y+' km/h','Bản đồ '+x+' cm',x+' dm³ = '+val+' cm³',x+' L = '+val+' mL',x+' × 10^'+steps+' mm',x+' × 10^'+steps+' g'][k],
 k<4?[x+' giờ ở '+y+' km/h.','Tỉ lệ 1 : '+factor+'. Mỗi đoạn là 1 cm trên bản đồ.',val+' km trong '+x+' giờ.','Thực tế '+val+' cm, tỉ lệ 1 : '+factor+'.'][k]:'Mỗi bậc nhân 10. Đơn vị cuối là '+units[k]+'.'];
});
family(["g2-geo-polyline|Độ dài đường gấp khúc 3 đoạn",
  "g2-geo-polyline|Đường gấp khúc khép kín (Chu vi đa giác)",
  "g2-geo-polyline|So sánh đường gấp khúc với đoạn thẳng nối hai đầu",
  "g2-geo-polyline|Đường gấp khúc n đoạn bằng nhau"],n,b,(g,x,y,k)=>{
 const p=k===1?[O,new V(x),new V(x,y),new V(0,y)]:k===3?seq(x+1,i=>new V(i*y,(i%2)*y)): [O,new V(x),new V(x,y),new V(2*x,y)];
 if(k===1)p.push(O);let s=0;
 p.forEach((q,i)=>{if(i){s+=dist(q,p[i-1]);g.edge(p[i-1],q);}g.point(q,q===O?'A':String.fromCharCode(65+i));});
 if(k===2)g.edge(O,p[3],green);
 return ['Độ dài = '+fmt(s),[x+' + '+y+' + '+x,'Cộng cả đoạn khép kín về A.','Đường thẳng ngắn hơn, dài '+fmt(dist(O,p[p.length-1])),x+' đoạn bằng nhau, mỗi đoạn dài '+fmt(y*Math.SQRT2)][k]];
});
family(["g2-alg-planting|Trồng cây cả hai đầu đường",
  "g4-alg-dirichlet|Bài toán bốc tất / bốc bi cùng màu (Kangaroo)","g2-alg-planting|Không trồng cây ở cả hai đầu đường",
  "g2-alg-planting|Bài toán cắt dây / cưa gỗ (Kangaroo)",
  "g3-alg-div-rem|Số dư lớn nhất có thể"],n,fixed,(g,x,_y,k)=>{
 if(k===1)g.circle(O,.4,amber);
 if(k===1||k===4){for(let i=0;i<=x;i++)g.point(new V(i),String(i%x),i===x?amber:blue);arc(g,x/2,0,Math.PI,green,new V(x/2));}
 else{g.edge(O,new V(x));for(let i=k?1:0;i<=(k?x-1:x);i++){
  g.edge(new V(i,k===3?-.4:0),new V(i,.5),k===3?pink:green);g.point(new V(i,.5),String(i+(k?0:1)));
 }}
 return [String(k<2?x+1:x-1),['Đếm cả hai đầu đường.','Sau n màu khác nhau, lần tiếp theo bắt buộc trùng màu.','Bỏ hai đầu, chỉ giữ cây ở giữa.','Mỗi nhát cắt tạo thêm một đoạn.','Các số dư từ 0 đến n−1, sang n lại về 0.'][k]];
});
family(["g2-alg-planting|Đếm số tầng cầu thang",
  "g4-alg-diff-ratio|Hiệu số phần bằng nhau"],a,b,(g,x,y,k)=>{
 if(k){frac(g,x,8,0);frac(g,y,8,.24);}
 else for(let j=0;j<Math.max(x,y);j++)rectangle(g,j,0,1,j+1,j<Math.min(x,y)?blue:green);
 return ['Chênh lệch '+Math.abs(x-y),k?'So sánh số phần cùng cỡ.':'Mỗi bậc ứng với một tầng, đếm số lần chuyển tầng.'];
});
family(["g4-alg-fractions|Tính chất cơ bản phân số",
  "g5-alg-decimals-complete|Bộ chuyển đổi vàng Phân số <-> Thập phân","g5-alg-percent|Tỉ số phần trăm của a và b",
  "g5-alg-percent|Tìm số A khi biết p% là B"],['Tử số',1,5,3],['Mẫu số',5,10,8],(g,x,y,k)=>{
 frac(g,x,y,0);if(!k)frac(g,x*2,y*2,.25);if(k>=2)mark(g,O,new V(x/y),fmt(x/y*100)+'%');
 if(k===3)mark(g,new V(0,-.1),new V(1,-.1),'A');
 if(k===1)g.point(new V(x/y,.27),fmt(x/y));
 return [[x+'/'+y+' = '+2*x+'/'+2*y,fmt(x/y),fmt(100*x/y)+'%','A = '+y][k],k===3?x+' là '+fmt(x/y*100)+'% của A.':'Phần tô đậm chiếm '+x+' trong '+y+' phần bằng nhau.'];
});
family(["g3-alg-find-x|Tìm x trong phép chia có dư",
  "g3-alg-div-rem|Định lý chia Euclid tổng quát"],a,b,(g,x,y,k)=>{
 dots(g,x*(y+1),y+1);dots(g,1,1,amber,k?0:y+2,k?x:0);
 if(k)g.edge(new V(-1,x-.5),new V(y+1,x-.5),green);
 return [(k?'N':'x')+' = '+x*(y+1)+ ' + 1 = '+(x*(y+1)+1),x+' hàng đủ '+(y+1)+' vật và dư 1.'];
});
family(["g3-geo-rect|Chu vi Hình chữ nhật (Trải thẳng 4 cạnh)",
  "g3-geo-rect|Tìm chiều dài/rộng từ nửa chu vi","g3-geo-rect|Đường chéo Hình chữ nhật & Hình vuông",
  "g8-geo-quadrilaterals-complete|Hình chữ nhật (chu vi, diện tích, đường chéo)",
  ["g8-geo-quadrilaterals-complete|Hình vuông (chu vi, diện tích, đường chéo)",'y']],a,b,(g,x,y,k)=>{
 if(k===4)y=x;
 const A=new V(x),B=new V(x,y),C=new V(0,y);
 g.polygon([O,A,B,C],'ABCD');if(k>=2)mark(g,O,B,'d',green);
 if(k===3)mark(g,O,A,'a');
 if(k===0)g.path([new V(0,-1),new V(2*x+2*y,-1)],green);
 if(k===1)mark(g,A,B,'?',green);
 return [k===0?'P = '+2*(x+y):k===1?'b = '+(x+y)+' − '+x+' = '+y:'d = '+fmt(Math.hypot(x,y)),
  k<2?'Nửa chu vi là '+(x+y):'Diện tích '+x*y+', chu vi '+2*(x+y)+'.'];
});
family(["g4-alg-average|Trung bình cộng có trọng số",
  "g5-alg-percent|Công thức pha trộn nồng độ dung dịch"],a,b,(g,x,y,k)=>{
 const m=(2*x+3*y)/5;
 if(k){rectangle(g,0,0,2,x);rectangle(g,2,0,3,y,green);rectangle(g,6,0,5,m,amber);}
 else [x,x,y,y,y].forEach((v,i)=>g.point(new V(i,v),String(v),i<2?blue:green));
 mark(g,new V(0,m),new V(5,m),fmt(m));
 return [fmt(m)+(k?'%':''),k?'Trộn 2 và 3 phần khối lượng. Diện tích biểu thị lượng chất tan.':'Hai quan sát giá trị x, ba quan sát giá trị y.'];
});
family(["g4-alg-sum-diff|Hiệu - Tỉ số",
  "g4-alg-diff-ratio|Tìm hai số từ Hiệu D và Tỉ số p/q"],['Phần lớn p',5,9,6],['Phần nhỏ q',1,4,3],(g,x,y,k)=>{
 frac(g,x,x,0);frac(g,y,x,.3);mark(g,new V(y/x,.22),new V(1,.22),'12');
 if(k)g.point(new V(y/x,.45),fmt(12*y/(x-y)));
 return ['Số lớn '+fmt(12*x/(x-y))+' · Số bé '+fmt(12*y/(x-y)),'Hiệu là 12, ứng với '+(x-y)+' phần.'];
});
family([["g4-alg-dirichlet|Nguyên lý Dirichlet cơ bản (n+1 thỏ, n chuồng)",'y'],
  "g4-alg-dirichlet|Nguyên lý Dirichlet tổng quát (Trần trên)",
  "g4-alg-dirichlet|Nguyên lý Dirichlet trên số dư modulo n"],['Số nhóm',2,6,4],['Số phần tử',7,18,11],(g,x,y,k)=>{
 if(!k)y=x+1;
 for(let j=0;j<x;j++)rectangle(g,j-.5,-.5,1,Math.ceil(y/x),j?blue:green);
 for(let i=0;i<y;i++)g.point(new V(i%x,Math.floor(i/x)),k===2?String(i):'',i%x?blue:green);
 return ['Ít nhất '+Math.ceil(y/x)+' trong một nhóm',k===2?'Cột j chứa các số cùng dư j khi chia cho '+x+'.':'Ngay cả khi chia đều nhất vẫn có nhóm đạt trần của '+y+'/'+x+'.'];
});
register("g4-alg-dirichlet|Dirichlet hình học (Tam giác cạnh 1)",['Điểm thứ năm',1,5,3],fixed,(g,x)=>{
 const A=new V(1),B=new V(.5,Math.sqrt(3)/2);
 g.polygon([O,A,B],'ABC');g.polygon([mix(O,A),mix(A,B),mix(B,O)],'',green);
 [new V(.2,.1),new V(.8,.1),new V(.5,.6),new V(.5,.31),new V(.12*x+.12,.16)].forEach(p=>g.point(p));
 return ['Khoảng cách nhỏ nhất ≤ 1/2','Năm điểm trong bốn tam giác cạnh 1/2. Hai điểm phải thuộc cùng một tam giác.'];
});
family(["g5-alg-svt|Hai xe đi ngược chiều gặp nhau",
  "g5-alg-meet|Thời gian hai xe đi ngược chiều gặp nhau",
  "g5-alg-meet|Vị trí điểm gặp nhau tính từ A và B",
  "g5-alg-meet|Gặp nhau lần thứ k trên đường tròn chu vi C","g5-alg-svt|Hai xe đi cùng chiều đuổi kịp",
  "g5-alg-chase|Thời gian hai xe đi cùng chiều đuổi kịp",
  "g5-alg-chase|Hiệu vận tốc khi biết thời gian đuổi kịp","g5-alg-svt|Chuyển động dòng nước",
  "g5-alg-svt|Vận tốc dòng nước từ xuôi/ngược",
  "g8-alg-word-equations|Chuyển động dòng nước"],['Vận tốc thứ nhất',5,10,7],['Vận tốc thứ hai',1,4,3],(g,x,y,k)=>{
 const v=k<4?x+y:x-y,t=12/v,u=x*t;
 if(k===3){g.circle(O,1);arc(g,1,0,x*t*Math.PI/6,green);g.point(polar(1,x*t*Math.PI/6),'M');g.point(new V(1),'A');
 return ['Lần gặp thứ n tại t = n × '+fmt(t),'Chu vi 12 km. Sau mỗi lần gặp hai xe đi tổng cộng một vòng.'];}
 if(k>=7){
  const down=x+y,up=x-y;
  mark(g,O,new V(down),'Xuôi '+down);mark(g,new V(0,2),new V(-up,2),'Ngược '+up,green);
  if(k===8)mark(g,new V(up,-1),new V(down,-1),'2u',pink);
  if(k===9)mark(g,O,new V(y,1),'Dòng nước',blue);
  return [k===8?'Dòng nước '+y:'Xuôi '+down+' · Ngược '+up,'Vận tốc riêng '+x+', dòng nước '+y+'.'];
 }
 const M=new V(u,4);
 if(k===0||k===4){mark(g,O,new V(u),'Xe 1');mark(g,new V(12,1),new V(u,1),'Xe 2',green);}
 else{g.edge(O,M);g.edge(new V(12),M,green);g.point(M,'M');g.path([M,new V(u)],amber);
 if(k===2||k===6)mark(g,O,new V(u),fmt(u));}
 return [k===6?'Hiệu vận tốc = '+v:k===2?'AM = '+fmt(u):'Gặp sau '+fmt(t)+' giờ','Ban đầu cách 12 km. '+(k<4?'Cộng':'Trừ')+' hai vận tốc. '+(k===0||k===4?'Hai đoạn là quãng đường đi được.':'Trục ngang là vị trí, trục đứng là thời gian.')];
});
