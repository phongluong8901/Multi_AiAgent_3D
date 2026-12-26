import {register,fixed,samples,type Axis} from './sceneKit';
import {V,O,green,amber,blue,rad,valueText as fmt} from './diagram';
import {dots,ring,arc,mark,chart,series,choose,pi,sqrt,cos,sin} from './sceneTools';
import type {MathFormulaEntry} from './types';

export const moreFormulas:Record<string,MathFormulaEntry[]>={};
type Fn=(x:number)=>number;
type Item=[string,string,Fn,string];
const positive:Axis=['x',1,8,3],natural:Axis=['n',1,10,5];

// Mỗi mục gắn phép tính với thẻ, ví dụ và điểm trên đồ thị. Không đưa mô hình minh họa vào phép chứng minh.
function pack(id:string,axis:Axis,context:string,rows:Item[],discrete=false,original?:Fn){
 const [label,lo,hi,x]=axis;
 for(const [name,tex,fn,reason] of rows){
  const example=label+' = '+fmt(x)+' cho kết quả '+fmt(fn(x))+'.';
  (moreFormulas[id]??=[]).push({name,tex,note:context+' '+reason+' Ví dụ với '+example,
    level:id.startsWith('imo-')?'olympiad':'advanced',derivation:[context,reason,example]});
  register(id+'|'+name,axis,fixed,(g,t)=>{
   if(id==='g1-alg-add-sub'){
     dots(g,t,5);
     if(name.startsWith('Bù'))for(let i=t;i<10;i++)g.point(new V(i%5,Math.floor(i/5)),'',amber,1.6);
     else if(name.startsWith('Hai nhóm'))dots(g,t+1,5,green,6);
     else {dots(g,2,2,green,6);if(name.startsWith('Thêm hai'))dots(g,2,2,amber,9);else g.edge(new V(5.6,-.4),new V(7.4,.4),amber);}
   }else if(id==='g1-practice-data'||id==='g6-alg-integers-abs'){
     const line=id.startsWith('g6'),end=name.startsWith('Tìm');
     const a=line?-t:end?2:0,b=line?3:end?t+2:t+3;
     g.edge(new V(Math.min(0,a)),new V(b),blue);
     for(let i=Math.min(0,a);i<=b;i++)g.point(new V(i),String(i),i<a||name.endsWith('khoảng')&&(i===a||i===b)?blue:green,.65);
     if(!line&&!end){mark(g,new V(a,1),new V(t,1),'AB',amber);mark(g,new V(t,1),new V(b,1),'BC',green);}
     else if(!name.startsWith('Đếm'))mark(g,new V(a,1),new V(b,1),fmt(b-a),amber);
   }else if(id==='g2-practice-data'){
     for(let i=0;i<t;i++)g.point(new V(i%5,Math.floor(i/5)),'5',green,1.6);
     if(name.startsWith('So'))g.point(new V(0,-1),'5',amber,1.6);
   }else if(id==='g6-geo-hexagon'){
     const r=1/sin(pi/t),p=ring(t,r);g.polygon(p,'',blue);
     if(name.startsWith('Góc quay')){g.edge(O,p[0],green);g.edge(O,p[1],green);arc(g,r*.5,0,2*pi/t);}
     else if(name.startsWith('Góc ngoài')){
       const u=p[0].clone().sub(p[t-1]);g.edge(p[0],p[0].clone().add(u),green);arc(g,.8,pi/2-pi/t,pi/2+pi/t,amber,p[0]);
     }else for(let i=2;i<t-1;i++)g.edge(p[0],p[i],amber);
   }else if(id==='g7-geo-tri-angles'&&name.startsWith('Góc đáy')){
     const a=t*rad/2,A=new V(0,cos(a)),B=new V(-sin(a)),C=new V(sin(a));
     g.polygon([A,B,C],'',blue);g.point(A,'A');g.point(B,'B');g.point(C,'C');
     arc(g,.12,0,pi/2-a,amber,B);arc(g,.12,pi/2+a,pi,amber,C);
   }else if(original){
     const slope=fn(t);
     chart(g,[original,z=>original(t)+slope*(z-t)],lo,hi,t,['f','T']);
   }else if(discrete)samples(g,series(hi-lo+1,i=>fn(i+lo)),t-lo,lo);
   else chart(g,[fn],lo,hi,t,[id.startsWith('g12-calc')?'F':'y']);
   return [name+' · '+fmt(fn(t)),context+' '+label+' = '+fmt(t)+'. '+reason];
  });
 }
}
function counts(id:string,context:string,rows:Item[],axis:Axis=natural){pack(id,axis,context,rows,true)}
counts('g1-alg-add-sub','Có n đồ vật, mỗi nhóm phụ có 2 vật.',[
 ['Bù cho đủ một chục','n+u=10,\\quad u=10-n',n=>10-n,'Đếm từ n đến 10.'],
 ['Thêm hai nhóm liên tiếp','(n+2)+2=n+4',n=>n+4,'Gộp hai nhóm trước khi cộng.'],
 ['Thêm rồi bớt cùng số','(n+2)-2=n',n=>n,'Lấy đi đúng nhóm vừa thêm.'],
 ['Hai nhóm nhiều kém một vật','n+(n+1)=2n+1',n=>2*n+1,'Ghép hai nhóm bằng nhau, còn một vật lẻ.']
]);
counts('g1-alg-number-line','Xuất phát ở vạch n.',[
 ['Ba bước lùi từ vạch đã tiến','(n+5)-3=n+2',n=>n+2,'Ba bước lùi bù ba bước tiến.'],
 ['Số vạch tính cả hai đầu','N_{[0,n]}=n+1',n=>n+1,'Có thêm vạch số 0.'],
 ['Các vạch nằm giữa hai mốc','N_{(0,n)}=n-1',n=>n-1,'Loại cả hai mốc.']
]);
counts('g1-practice-data','Mỗi vạch cách nhau 1 cm.',[
 ['Ghép hai đoạn liên tiếp','AC=AB+BC',n=>n+3,'B nằm giữa A và C, AB = n, BC = 3.'],
 ['Tìm vạch cuối','y=x+AB',n=>n+2,'Bắt đầu tại vạch 2, độ dài n.']
]);
counts('g2-alg-time-measure','Tính số giờ hoặc phút, một giờ có 60 phút.',[
 ['Số giờ trong nhiều ngày','H=24n',n=>24*n,'Mỗi ngày thêm 24 giờ.'],
 ['Thời điểm kết thúc','t_2=t_1+\\Delta t',n=>n+8,'Bắt đầu 8 giờ, sau n giờ.'],
 ['Số phút còn lại trong giờ','m=60-5n',n=>60-5*n,'Kim phút đi qua n khoảng 5 phút.']
]);
counts('g2-alg-mul-div','Mỗi nhóm có n phần tử.',[
 ['Nhân 9 qua nhân 10','9n=10n-n',n=>9*n,'Bớt một nhóm khỏi mười nhóm.'],
 ['Nhân 5 bằng một nửa nhân 10','5n=(10n):2',n=>5*n,'Chia mười nhóm thành hai phần bằng nhau.'],
 ['Chia liên tiếp','(12n:2):3=12n:6',n=>2*n,'Hai lượt chia tạo 2 × 3 phần.']
]);
counts('g2-practice-data','Bảng tranh có n hình tròn, mỗi hình biểu diễn 5 vật.',[
 ['Đọc biểu đồ tranh','N=5n',n=>5*n,'Nhân số biểu tượng với giá trị quy ước.'],
 ['So sánh hai hàng tranh','D=5(n-1)',n=>5*(n-1),'Hàng thứ hai có một hình. Trừ số hình trước.']
]);
counts('g3-alg-div-rem','Số chia d = 4, n là thương hoặc số nhóm.',[
 ['Số bị chia nhỏ nhất','a_{min}=dq',n=>4*n,'Số dư nhỏ nhất bằng 0.'],
 ['Số bị chia lớn nhất','a_{max}=d(q+1)-1',n=>4*n+3,'Số dư lớn nhất bằng d−1.'],
 ['Chia đủ chuyến','N=\\lceil a/d\\rceil',n=>Math.ceil(n/4),'Với n người, mỗi chuyến tối đa 4 người, dư phải thêm chuyến.']
]);
counts('g3-geo-rect','Hình chữ nhật có chiều rộng n và dài hơn rộng 2.',[
 ['Diện tích khi biết hiệu hai cạnh','S=b(b+d)',n=>n*(n+2),'Thay chiều dài bằng b + d.'],
 ['Chu vi khi biết hiệu hai cạnh','P=4b+2d',n=>4*n+4,'Hai cạnh dài tăng tổng cộng 2d.'],
 ['Viền ngoài rộng một đơn vị','\\Delta S=2(a+b)+4',n=>4*n+8,'Trừ ab khỏi (a+2)(b+2).']
]);
counts('g3-practice-data','Mỗi đợt ghi nhận 10 lượt.',[
 ['Tính phần còn lại','m=10-n',n=>10-n,'Có n lượt xảy ra thì số lượt không xảy ra là phần bù.'],
 ['Đếm gộp hai đợt','m=n_1+n_2',n=>n+4,'Lần đầu có n, lần sau có 4 lượt thuận lợi.']
]);
counts('g4-alg-average','Nhóm ban đầu có n số, trung bình 8.',[
 ['Thêm một số 12','M=\\frac{8n+12}{n+1}',n=>(8*n+12)/(n+1),'Cộng 12 vào tổng rồi chia cho n+1.'],
 ['Thay 5 bằng 9','\\bar{x}_{mới}=\\bar{x}+\\frac{9-5}{n}',n=>8+4/n,'Tổng tăng 4, số phần tử không đổi.'],
 ['Gộp nhóm trung bình khác nhau','M=\\frac{nA+mB}{n+m}',n=>(8*n+30)/(n+3),'Nhóm thứ hai có 3 số trung bình 10. Cộng hai tổng.']
],['n',2,10,4]);
counts('g4-alg-fractions','n là số nguyên dương.',[
 ['Hiệu hai phân số đơn vị liên tiếp','\\frac1n-\\frac1{n+1}=\\frac1{n(n+1)}',n=>1/(n*(n+1)),'Quy đồng với mẫu tích.'],
 ['Tổng rút gọn liên tiếp','\\sum_{k=1}^n\\frac1{k(k+1)}=1-\\frac1{n+1}',n=>n/(n+1),'Tách hiệu hai phân số đơn vị, các số hạng ở giữa triệt tiêu.'],
 ['Tìm phần còn lại','1-\\frac{n}{n+2}=\\frac2{n+2}',n=>2/(n+2),'Viết 1 với cùng mẫu số.']
]);
counts('g4-practice-data','Nhóm thứ nhất có n bạn, nhóm thứ hai có 6 bạn.',[
 ['Độ chênh hai cột','D=|n-6|',n=>Math.abs(n-6),'Lấy số lớn trừ số bé.'],
 ['Bình quân mỗi cột','M=(n+6):2',n=>(n+6)/2,'Chia tổng số bạn cho hai nhóm.']
]);
pack('g5-alg-percent',['p (%)',1,50,20],'Giá ban đầu 100, p là số phần trăm.',[
 ['Tăng và giảm cùng phần trăm','A_2=A_0(1-p^2/10000)',x=>100-x*x/100,'Nhân hai hệ số 1 + p/100 và 1 − p/100.'],
 ['Khôi phục giá sau giảm','q=\\frac{100p}{100-p}',x=>100*x/(100-x),'Chia số tiền cần bù cho giá sau giảm để ra phần trăm cần tăng.'],
 ['Hai lần giảm liên tiếp','d=p+q-\\frac{pq}{100}',x=>x+10-x/10,'Lần sau giảm 10% trên số tiền còn lại. Kết quả là phần trăm giảm gộp.'],
 ['Tìm giá vốn theo lãi','V=\\frac{100B}{100+p}',x=>10000/(100+x),'Giá bán B = 100 bằng vốn nhân (1 + p/100).']
]);
pack('g5-alg-svt',['v',5,40,20],'Tốc độ tính bằng km/h.',[
 ['Trung bình hai chặng cùng quãng đường','v_{tb}=\\frac{2uv}{u+v}',v=>60*v/(30+v),'Tốc độ kia u = 30. Chia hai lần quãng đường cho tổng thời gian.'],
 ['Trung bình hai chặng cùng thời gian','v_{tb}=\\frac{u+v}{2}',v=>(v+30)/2,'Với u = 30, hai quãng đường tỉ lệ thuận với tốc độ.'],
 ['Đổi km/h sang m/s','v_{m/s}=\\frac{5}{18}v_{km/h}',v=>v/3.6,'Nhân 1000 rồi chia 3600.']
]);
pack('g5-alg-work-assumption',positive,'Hai người làm riêng hết x và 6 giờ, năng suất đều.',[
 ['Thời gian làm chung','T=\\frac{xy}{x+y}',x=>6*x/(x+6),'Cộng hai năng suất rồi lấy nghịch đảo.'],
 ['Phần việc người thứ nhất làm','p_1=\\frac{y}{x+y}',x=>6/(x+6),'Nhân thời gian chung với 1/x.']
]);

counts('g5-practice-data','Một vòng ứng với 100%, xét n phần trong 10 phần bằng nhau.',[
 ['Góc ứng với một nhóm','\\alpha=360^\\circ\\frac{n}{10}',n=>36*n,'Mỗi phần ứng với 36 độ.'],
 ['Phần trăm còn lại','p=100-10n',n=>100-10*n,'Trừ tỉ lệ đã biết khỏi 100%.']
]);
counts('g6-alg-prime-divisors','Xét số N = 2ⁿ × 3².',[
 ['Tổng ước dương','\\sigma(N)=(2^{n+1}-1)(1+3+9)',n=>(2**(n+1)-1)*13,'Mỗi ước chọn một lũy thừa của 2 và một lũy thừa của 3.'],
 ['Số ước chính phương','d_{\\square}=2(\\lfloor n/2\\rfloor+1)',n=>2*(Math.floor(n/2)+1),'Mỗi số mũ của ước phải chẵn.'],
 ['Số ước chẵn','d_{chẵn}=3n',n=>3*n,'Số mũ của 2 từ 1 đến n, số mũ của 3 từ 0 đến 2.']
]);
counts('g6-alg-integers-abs','Hai đầu mút là −n và 3.',[
 ['Đếm số nguyên trong đoạn','N=b-a+1',n=>n+4,'Đếm cả hai đầu mút.'],
 ['Đếm số nguyên trong khoảng','N=b-a-1',n=>n+2,'Trừ hai đầu mút của đoạn.'],
 ['Khoảng cách trên trục số','AB=|b-a|',n=>n+3,'Độ dài không phụ thuộc chiều đo.']
]);
counts('g6-practice-data','Mẫu ban đầu có n lượt thuận lợi trên 10 lượt.',[
 ['Thêm một lượt thuận lợi','f_{mới}=\\frac{n+1}{11}',n=>(n+1)/11,'Cả tử và mẫu tăng 1.'],
 ['Gộp mẫu thực nghiệm','f=\\frac{n+3}{10+5}',n=>(n+3)/15,'Thêm 3 lần thuận lợi trong 5 lần thử mới.']
]);
pack('g7-alg-direct-prop',positive,'Hai đại lượng tỉ lệ thuận, cặp đã biết (2, 6).',[
 ['Suy giá trị thứ tư','y_2=\\frac{x_2 y_1}{x_1}',x=>3*x,'Thay x₂ = x vào hai tỉ số bằng nhau.'],
 ['Chia tổng theo hai trọng số','A=\\frac{pS}{p+q}',x=>60*x/(x+2),'Tổng 60 chia theo tỉ lệ x và 2. Mỗi phần bằng 60/(x+2).']
]);
pack('g7-alg-inverse-prop',positive,'Tích hai đại lượng là 24.',[
 ['Thay đổi theo hệ số k','y(kx)=\\frac{y(x)}k',x=>12/x,'Khi k = 2 thì đại lượng kia giảm một nửa.'],
 ['Chia tổng theo tỉ lệ nghịch','A=\\frac{qS}{p+q}',x=>60/(x+3),'Tổng 20 chia tỉ lệ nghịch với x và 3. Hai trọng số là 1/x và 1/3.']
]);
pack('g7-geo-tri-angles',['A (độ)',20,110,60,5],'Tam giác ABC có góc A thay đổi.',[
 ['Hai phân giác trong','\\angle BIC=90^\\circ+A/2',x=>90+x/2,'Hai góc tại B và C trong tam giác BIC bằng nửa góc ban đầu.'],
 ['Hai phân giác ngoài','\\angle BI_aC=90^\\circ-A/2',x=>90-x/2,'Các góc tại B và C bằng 90 độ trừ nửa góc tương ứng.'],
 ['Góc đáy tam giác cân','B=C=(180^\\circ-A)/2',x=>(180-x)/2,'Khi AB = AC, hai góc còn lại bằng nhau.']
]);
pack('g7-practice-data',positive,'Dữ liệu đầu là 5 và cuối là x.',[
 ['Tỉ lệ thay đổi','p=100\\frac{x-5}{5}',x=>20*(x-5),'Mức tăng giảm tính theo phần trăm so với số ban đầu khác 0.'],
 ['Đổi trung bình mỗi bước','d=\\frac{x-5}{4}',x=>(x-5)/4,'Năm thời điểm cách đều tạo bốn khoảng.']
]);
pack('g8-alg-factoring-7ways',positive,'Ví dụ x dương. Các đẳng thức đa thức đúng với số thực.',[
 ['Tách bình phương hoàn chỉnh','x^2+6x+5=(x+3)^2-4',x=>x*x+6*x+5,'Thêm và bớt 9 sau khi gom hai hạng tử đầu.'],
 ['Số hạng đối xứng','x^4+x^2+1=(x^2+x+1)(x^2-x+1)',x=>x**4+x*x+1,'Dùng hiệu hai bình phương (x²+1)²−x².'],
 ['Nhóm ba nhân tử liên tiếp','x^3-x=(x-1)x(x+1)',x=>x**3-x,'Đặt x ra ngoài rồi phân tích hiệu bình phương.'],
 ['Phân tích tổng lũy thừa lẻ','x^5+1=(x+1)(x^4-x^3+x^2-x+1)',x=>x**5+1,'Nhân lần lượt với x và 1, các số hạng giữa triệt tiêu.']
]);
pack('g8-alg-linear-fn',positive,'Đường thẳng y = 2x + 3.',[
 ['Hệ số góc từ hai điểm','a=\\frac{y_2-y_1}{x_2-x_1}',x=>((2*x+3)-3)/x,'Dùng điểm (0,3) và (x,2x+3) với x khác 0.'],
 ['Diện tích tam giác chắn trục','S=\\frac{b^2}{2|a|}',x=>x*x/4,'Đổi tung độ gốc thành x. Hai đoạn chắn có độ dài x và x/2.'],
 ['Khoảng cách giữa hai đường song song','d=\\frac{|b_1-b_2|}{\\sqrt{1+a^2}}',x=>Math.abs(x-3)/sqrt(5),'So sánh với y = 2X + x. Chiếu độ lệch đứng lên pháp tuyến.']
]);
pack('g8-practice-data',['n',1,10,4],'Xác suất lí thuyết p = 1/2, có n lần thuận lợi trong 10 lượt.',[
 ['Sai lệch thực nghiệm','d=|f-p|',x=>Math.abs(x/10-.5),'Lấy trị tuyệt đối của độ chênh hai tỉ lệ.'],
 ['Tỉ lệ của biến cố đối','f(\\overline A)=1-f(A)',x=>1-x/10,'Hai nhóm kết quả chia hết mẫu.']
],true);
pack('g9-alg-quadratic',positive,'Hai nghiệm u và v có tổng S, tích P. Hình lấy u = x và v = 2.',[
 ['Khoảng cách hai nghiệm','|u-v|=\\sqrt{S^2-4P}',x=>Math.abs(x-2),'Bình phương hiệu bằng bình phương tổng trừ bốn lần tích.'],
 ['Tổng nghịch đảo bình phương','u^{-2}+v^{-2}=\\frac{S^2-2P}{P^2}',x=>1/(x*x)+.25,'Quy đồng với P², yêu cầu P khác 0.'],
 ['Tổng hai thương','\\frac uv+\\frac vu=\\frac{S^2}{P}-2',x=>x/2+2/x,'Quy đồng mẫu P khác 0.'],
 ['Tích hai nghiệm dịch k','(u+k)(v+k)=P+kS+k^2',x=>(x+1)*3,'Khai triển hai ngoặc. Ví dụ k = 1.'],
 ['Tổng nghiệm sau phép dịch','u+k+v+k=S+2k',x=>x+4,'Với k = 1, cả hai nghiệm đều tăng 1.'],
 ['Tổng nghịch đảo sau dịch','\\frac1{u+k}+\\frac1{v+k}=\\frac{S+2k}{P+kS+k^2}',x=>1/(x+1)+1/3,'Mẫu khác 0. Ví dụ dịch cả hai nghiệm thêm 1.'],
 ['Tích hai biểu thức chéo','(2u+v)(u+2v)=2S^2+P',x=>(2*x+2)*(x+4),'Khai triển rồi thay u² + v² bằng S² − 2P.'],
 ['Hệ thức truy hồi Newton','T_n=ST_{n-1}-PT_{n-2}',x=>x**5+32,'Tₙ = uⁿ + vⁿ. Nhân phương trình mỗi nghiệm với lũy thừa bậc n−2 rồi cộng, ví dụ n = 5.']
]);
pack('g9-geo-trig-right',positive,'Tam giác vuông có hai cạnh góc vuông x và 4.',[
 ['Đường cao qua nghịch đảo','h^{-2}=a^{-2}+b^{-2}',x=>1/x**2+1/16,'Thay h = ab/c rồi dùng c² = a² + b².'],
 ['Bán kính nội tiếp qua hai cạnh','r=\\frac{a+b-c}{2}',x=>(x+4-Math.hypot(x,4))/2,'Hai đoạn tiếp tuyến từ đỉnh vuông bằng r.'],
 ['Tỉ số hình chiếu','\\frac{BH}{CH}=\\tan^2 C',x=>x*x/16,'Chia hai hệ thức bình phương cạnh với AB = x, AC = 4.'],
 ['Tổng hai hình chiếu','BH+CH=\\sqrt{a^2+b^2}',x=>Math.hypot(x,4),'Chân đường cao chia cạnh huyền thành hai đoạn.']
]);
counts('g9-practice-data','Có n kết quả thuận lợi và 10 kết quả không thuận lợi đồng khả năng.',[
 ['Đếm không gian mẫu','N=n+10',n=>n+10,'Hai nhóm không trùng nhau.'],
 ['Xác suất biến cố đối','P(\\overline A)=\\frac{10}{n+10}',n=>10/(n+10),'Chia số kết quả không thuận lợi cho tổng số kết quả.']
]);
pack('g10-alg-statistics-descriptive',positive,'Mẫu chưa ghép nhóm gồm 1, 2, 3, 4 và x.',[
 ['Trung bình sau thêm dữ liệu','\\bar x_{n+1}=\\frac{n\\bar x_n+x}{n+1}',x=>(10+x)/5,'Cộng quan sát mới vào tổng 10.'],
 ['Phương sai qua mômen hai','s^2=\\overline{x^2}-(\\bar x)^2',x=>(30+x*x)/5-((10+x)/5)**2,'Khai triển tổng bình phương độ lệch rồi chia cho 5.'],
 ['Trung vị của mẫu lẻ','M_e=x_{(n+1)/2}',x=>[1,2,3,4,x].sort((a,b)=>a-b)[2],'Sắp mẫu tăng dần rồi lấy vị trí thứ ba.'],
 ['Tổng bình phương quanh hằng số','\\sum(x_i-a)^2=ns^2+n(\\bar x-a)^2',x=>6+(x-2)**2,'Với a = 2, tách độ lệch quanh trung bình, tổng các số hạng chéo bằng 0.']
]);
pack('g10-practice-data',positive,'Giá trị đúng là x, làm tròn tới số nguyên.',[
 ['Sai số tương đối','\\delta=\\frac{|x-\\tilde x|}{|x|}',x=>Math.abs(x-Math.round(x))/x,'Giá trị đúng khác 0. Chia sai số tuyệt đối cho độ lớn giá trị đúng.'],
 ['Biên trên giá trị đúng','x\\leq \\tilde x+d',x=>Math.round(x)+.5,'Khi làm tròn tới đơn vị, d = 0,5.']
]);
counts('g10-alg-comb','Xét tập có n phần tử phân biệt.',[
 ['Chọn ít nhất một phần tử','N=2^n-1',n=>2**n-1,'Mỗi phần tử có hai trạng thái, bỏ tập rỗng.'],
 ['Chọn ít nhất hai phần tử','N=2^n-n-1',n=>2**n-n-1,'Bỏ tập rỗng và n tập đơn.'],
 ['Tập con chứa phần tử đã chỉ định','N=2^{n-1}',n=>2**(n-1),'Còn n−1 lựa chọn độc lập.'],
 ['Chọn cặp có lặp','N=\\binom{n+1}2',n=>choose(n+1,2),'Cộng n cặp trùng với số cặp khác nhau.'],
 ['Chọn ba vị trí không kề','N=\\binom{n-2}3',n=>choose(n-2,3),'Trừ lần lượt 0, 1, 2 khỏi ba chỉ số tăng dần để bỏ khoảng trống bắt buộc.']
],['n',5,12,7]);
counts('g11-alg-progression','Dãy cộng có số đầu 3, công sai 2. Dãy nhân có số đầu 3, công bội 2.',[
 ['Công sai từ hai số hạng','d=\\frac{u_n-u_1}{n-1}',n=>(3+2*(n-1)-3)/(n-1),'Lấy hiệu chia số bước với n > 1.'],
 ['Tổng đoạn cấp số cộng','S_{m:n}=\\frac{(n-m+1)(u_m+u_n)}2',n=>(n-1)*(5+2*n+1)/2,'Ghép đầu cuối từ m = 2.'],
 ['Tổng chỉ số lẻ của cấp số cộng','S_{lẻ}=n[u_1+(n-1)d]',n=>n*(3+2*(n-1)),'Chọn n số ở các chỉ số lẻ, công sai mới gấp đôi.'],
 ['Tổng đoạn cấp số nhân','S_{m:n}=u_m\\frac{1-q^{n-m+1}}{1-q}',n=>6*(2**(n-1)-1),'Lấy m = 2. Nhân tổng với q rồi trừ, với q khác 1.'],
 ['Tổng bình phương cấp số nhân','Q_n=u_1^2\\frac{1-q^{2n}}{1-q^2}',n=>3*(4**n-1),'Dãy bình phương có công bội q² khác 1.'],
 ['Tích cấp số nhân','P_n=u_1^n q^{n(n-1)/2}',n=>3**n*2**(n*(n-1)/2),'Cộng số mũ 0 tới n−1.']
],['n',2,7,4]);
pack('g11-practice-data',['p',.2,.8,.5,.05],'Nội suy trong nhóm [10,20) có tần số 12 trên 20 quan sát, trước nhóm có 4.',[
 ['Phân vị bậc p','Q_p=L+h\\frac{pN-F}{f}',x=>10+10*(20*x-4)/12,'Giả sử dữ liệu trải đều trong nhóm, p từ 0,2 tới 0,8.'],
 ['Tần số tích lũy tương đối','F(x)=\\frac{F+f(x-L)/h}{N}',x=>(4+12*x)/20,'Tại điểm cách cận trái p lần độ rộng, nội suy phần tần số tăng thêm.']
]);
pack('g12-practice-data',['d',1,10,5],'Dữ liệu nhóm có hai giá trị đại diện 1 và 1+d, trọng số 1/4 và 3/4.',[
 ['Phương sai hai nhóm','s^2=p(1-p)d^2',x=>3*x*x/16,'Thay trung bình có trọng số vào tổng bình phương độ lệch.'],
 ['Độ lệch chuẩn hai nhóm','s=d\\sqrt{p(1-p)}',x=>sqrt(3)*x/4,'Lấy căn không âm của phương sai với d dương.']
]);

// Mỗi dòng là một cặp hàm – đạo hàm trên miền ví dụ an toàn.
// Tạo cả chiều đạo hàm và chiều nguyên hàm, giữ điều kiện miền trong từng thẻ.
type Pair=[name:string,F:string,dF:string,f:Fn,df:Fn,domain:string];
const inner:Pair[]=[
 ['nhị thức bậc nhất','2x+1','2',x=>2*x+1,()=>2,''],
 ['tổng bình phương','1+x^2','2x',x=>1+x*x,x=>2*x,''],
 ['căn thức','\\sqrt{x}','1/(2\\sqrt{x})',sqrt,x=>.5/sqrt(x),'x > 0'],
 ['phân thức','1/x','-1/x^2',x=>1/x,x=>-1/(x*x),'x khác 0'],
 ['logarit','\\ln x','1/x',Math.log,x=>1/x,'x > 0'],
 ['hàm sin','\\sin x','\\cos x',sin,cos,''],
 ['hàm cos','\\cos x','-\\sin x',cos,x=>-sin(x),''],
 ['hàm mũ','e^x','e^x',Math.exp,Math.exp,''],
 ['tích x và logarit','x\\ln x','1+\\ln x',x=>x*Math.log(x),x=>1+Math.log(x),'x > 0'],
 ['tích x và sin','x\\sin x','\\sin x+x\\cos x',x=>x*sin(x),x=>sin(x)+x*cos(x),''],
 ['tích x và mũ','xe^x','(1+x)e^x',x=>x*Math.exp(x),x=>(x+1)*Math.exp(x),''],
 ['thương hữu tỉ','x/(1+x)','1/(1+x)^2',x=>x/(1+x),x=>1/(1+x)**2,'x khác −1'],
];
const outer:Pair[]=[
 ['Bình phương','(u)^2','2(u)',x=>x*x,x=>2*x,''],
 ['Căn bậc hai','\\sqrt{1+u}','1/(2\\sqrt{1+u})',x=>sqrt(1+x),x=>.5/sqrt(1+x),'u > −1'],
 ['Logarit ln(1+u)','\\ln(1+u)','1/(1+u)',Math.log1p,x=>1/(1+x),'u > −1'],
 ['Mũ tự nhiên','e^{u}','e^{u}',Math.exp,Math.exp,''],
 ['Sin','\\sin(u)','\\cos(u)',sin,cos,''],
 ['Cos','\\cos(u)','-\\sin(u)',cos,x=>-sin(x),''],
 ['Nghịch đảo (1+u)','1/(1+u)','-1/(1+u)^2',x=>1/(1+x),x=>-1/(1+x)**2,'u khác −1'],
 ['Arctan','\\arctan(u)','1/(1+(u)^2)',Math.atan,x=>1/(1+x*x),''],
];
for(const [inName,u,du,f,df,condition] of inner)for(const [outName,v,dv,h,dh,constraint] of outer){
 if(outName==='Bình phương'&&['căn thức','phân thức'].includes(inName)||outName==='Mũ tự nhiên'&&inName==='logarit')continue;
 const F=v.replace(/u/g,'('+u+')'),diff='('+dv.replace(/u/g,'('+u+')')+')('+du+')';
 const name=outName+' của '+inName,context='Đặt $u='+u+'$. '+([condition,constraint].filter(Boolean).join(', ')||'Xét x thực')+'.';
 const step='Tính $u\'='+du+'$. Nhân với đạo hàm ngoài $'+dv+'$ theo quy tắc dây chuyền.';
 const axis:Axis=['x',.5,1,.75,.05];
 pack('g11-calc-derivative-rules',axis,context,[[name,'('+F+")'="+diff,x=>dh(f(x))*df(x),step+' Đường xanh lá là tiếp tuyến, hệ số góc bằng đạo hàm.']],false,x=>h(f(x)));
 pack('g12-calc-antiderivative-table',axis,context+' Hình chọn C = 0.',[[name,'\\int '+diff+'\\,dx='+F+'+C',x=>h(f(x)),step+' Đọc ngược đẳng thức đạo hàm để kiểm tra nguyên hàm.']]);
}
// Công thức số đo đặc trưng của đa giác đều, mọi góc dưới đây dùng radian.
counts('g6-geo-hexagon','Đa giác đều n cạnh có cạnh bằng 2.',[
 ['Góc quay nhỏ nhất','\\theta=360^\\circ/n',n=>360/n,'Chia một vòng thành n phần bằng nhau.'],
 ['Góc ngoài một đỉnh','\\beta=180^\\circ-\\alpha',n=>360/n,'Góc trong và góc ngoài kề bù.'],
 ['Đường chéo qua một đỉnh','d=n-3',n=>n-3,'Loại chính đỉnh đó và hai đỉnh kề.']
],['n',3,12,6]);
counts('g9-geo-circle-complete','Đa giác đều n cạnh nội tiếp đường tròn bán kính 1.',[
 ['Cạnh theo bán kính ngoại tiếp','a=2R\\sin(\\pi/n)',n=>2*sin(pi/n),'Chia đôi tam giác cân có đỉnh ở tâm.'],
 ['Trung đoạn theo bán kính','r=R\\cos(\\pi/n)',n=>cos(pi/n),'Hình chiếu của bán kính lên đường trung trực cạnh.'],
 ['Diện tích theo bán kính','S=\\frac n2 R^2\\sin(2\\pi/n)',n=>n/2*sin(2*pi/n),'Cộng diện tích n tam giác cân ở tâm.'],
 ['Dây cách k đỉnh','d_k=2R\\sin(k\\pi/n)',n=>2*sin(2*pi/n),'Dây căng góc ở tâm 2kπ/n, hình lấy k = 2.']
],['n',4,15,6]);
pack('g10-geo-heron-cosine',['A (độ)',15,150,60,5],'Hai cạnh kề b = 4, c = 5.',[
 ['Nửa góc qua diện tích','\\tan(A/2)=\\frac{2S}{bc(1+\\cos A)}',t=>Math.tan(t*rad/2),'Dùng 2S = bc sin A rồi rút gọn.'],
 ['Đường phân giác trong','l_a=\\frac{2bc\\cos(A/2)}{b+c}',t=>40*cos(t*rad/2)/9,'Tách diện tích thành hai tam giác có chung cạnh phân giác.'],
 ['Trung tuyến qua góc xen giữa','m_a^2=\\frac{b^2+c^2+2bc\\cos A}{4}',t=>(41+40*cos(t*rad))/4,'Kết hợp định lí cos và công thức trung tuyến.'],
 ['Bán kính bàng tiếp đỉnh A','r_a=\\frac{S}{s-a}',t=>20*sin(t*rad)/(9-sqrt(41-40*cos(t*rad))),'Diện tích có hướng cho S = (s−a)rₐ.']
]);
pack('g12-geo-sphere-plane',positive,'Mặt cầu có bán kính R = x, mặt phẳng cách tâm R/2.',[
 ['Chu vi giao tuyến','C=2\\pi\\sqrt{R^2-d^2}',x=>pi*sqrt(3)*x,'Dùng định lí Pythagore tính bán kính đường tròn giao tuyến.'],
 ['Diện tích hình tròn cắt','S=\\pi(R^2-d^2)',x=>pi*.75*x*x,'Bình phương bán kính mặt cắt bằng R² − d².'],
 ['Khoảng cách từ tâm tới dây','d=\\sqrt{R^2-(l/2)^2}',x=>x/2,'Dây có độ dài l = R√3. Đường vuông góc từ tâm chia đôi dây.']
]);
pack('g12-alg-finance-exp-log',['n',1,15,6],'Ví dụ toán học lãi kép 5% mỗi kỳ, vốn 100, khoản định kỳ 10.',[
 ['Giá trị hiện tại','V_0=V_n(1+r)^{-n}',n=>100/1.05**n,'Muốn cuối kỳ n có 100, chia ngược cho hệ số tăng trưởng.'],
 ['Gửi đều đầu kỳ','V=D(1+r)\\frac{(1+r)^n-1}r',n=>10*1.05*(1.05**n-1)/.05,'Mỗi khoản sinh thêm một kỳ so với gửi cuối kỳ, r khác 0.'],
 ['Tổng tiền lãi','L=V_0[(1+r)^n-1]',n=>100*(1.05**n-1),'Trừ vốn gốc khỏi giá trị tích lũy.']
],true);
