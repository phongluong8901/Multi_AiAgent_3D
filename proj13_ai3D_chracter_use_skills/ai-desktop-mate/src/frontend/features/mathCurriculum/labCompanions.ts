import type { MathFormulaEntry } from './types';
import { register, fixed, rectangle, type Axis } from './sceneKit';
import { V,O,green,amber,blue,pink,rad,mix,polar,tau,seq,valueText as fmt,type Diagram } from './diagram';
import { dots,frac,arc,mark,chart,foot,axis,series,ring } from './sceneTools';

export const companions:Record<string,MathFormulaEntry[]>={};
type Draw=(g:Diagram,a:number,b:number)=>number;
// Ví dụ và mô phỏng dùng cùng phép tính. Đáp án ví dụ được viết riêng để kiểm tra khi thay hình.
function add(id:string,name:string,tex:string,reason:string,example:string,x:Axis,y:Axis,draw:Draw){
 const olympiad=id.startsWith('imo-');
 const key=olympiad?id:'lab-'+id;
 const note='Ví dụ. '+example;
 (companions[key]??=[]).push({name,tex,note,level:olympiad?'olympiad':'advanced',derivation:[reason,note]});
 register(key+'|'+name,x,y,(g,a,b)=>{
  const answer=draw(g,a,b);
  return [name+' = '+fmt(answer),x[0]+' = '+fmt(a)+(y[0]?' · '+y[0]+' = '+fmt(b):'')+'. '+reason];
 });
}
const n:Axis=['Số lượng',1,8,4], m:Axis=['Số thêm',1,6,3], angle:Axis=['Góc (°)',10,160,60,5];
const line=(g:Diagram,a:number,b:number)=>{
 g.edge(new V(Math.min(0,a,b)-1),new V(Math.max(0,a,b)+1));
 g.point(new V(a),'A',blue);g.point(new V(b),'B',green);
 g.edge(new V(a),new V(b),amber,2);
};
function dial(g:Diagram,h:number,min:number){
 g.circle(O,1);
 const at=(t:number,r:number)=>polar(r,Math.PI/2-t*tau);
 for(let j=0;j<12;j++)g.point(at(j/12,1),String(j||12),blue,.48);
 g.edge(O,at((h+min/60)/12,.54),amber,2);g.edge(O,at(min/60,.87),green);
 g.point(O,'',amber,.7);
}
register('g5-alg-chase|Bài toán kim đồng hồ (Kim phút đuổi kim giờ)',['Lần gặp',1,11,1],['Lệch thời gian (phút)',-10,10,0],(g,k,d)=>{
 const minutes=720*k/11+d;
 dial(g,0,minutes);
 return ['Sau '+fmt(minutes)+' phút · lệch '+fmt(Math.abs(d)*5.5)+'°','Kim dài vượt kim ngắn 5,5° mỗi phút. Trả độ lệch về 0 để thấy hai kim trùng nhau ở lần '+k+'.'];
});
register('g5-alg-work-assumption|Công thức Giả thiết tạm (2 loại giá trị a > b)',['Tổng số con',5,12,8],['Số chân thiếu so với toàn thỏ',0,10,6,2],(g,N,d)=>{
 for(let i=0;i<N;i++){
  const x=3*(i%4),y=-3*Math.floor(i/4),legs=i<d/2?2:4;
  g.circle(new V(x,y),.65,legs===2?green:blue);
  for(let j=0;j<legs;j++)g.edge(new V(x,y-.4),new V(x+(j-(legs-1)/2)*.46,y-1.25),legs===2?green:blue);
 }
 return [d/2+' gà · '+(N-d/2)+' thỏ','Tổng '+(4*N-d)+' chân. Giả sử cả '+N+' con đều có 4 chân. Mỗi lần đổi thỏ thành gà giảm 2 chân.'];
});
register('g4-geo-rhombus|Hệ thức cạnh và hai đường chéo Hình thoi',['AC',2,10,8],['BD',2,10,6],(g,a,b)=>{
 const p=[new V(-a/2),new V(0,b/2),new V(a/2),new V(0,-b/2)];
 g.polygon(p,'ABCD');g.edge(p[0],p[2],amber);g.edge(p[1],p[3],green);g.point(O,'O');
 g.face([O,p[0],p[1]],green);
 return ['AB = '+fmt(Math.hypot(a,b)/2),'Tam giác AOB vuông tại O, OA = '+a/2+' và OB = '+b/2+'.'];
});
register('g4-geo-parallelogram-rhombus|Tổng bình phương 2 đường chéo Hình bình hành',['AB',1,7,4],angle,(g,a,t)=>{
 const b=new V(a),d=polar(3,t*rad),c=d.clone().add(b);
 g.polygon([O,b,c,d],'ABCD');g.edge(O,c,green);g.edge(b,d,amber);g.point(mix(O,c),'I');
 const u=c.lengthSq(),v=b.distanceToSquared(d);
 return ['AC² + BD² = '+fmt(u+v),'AC² = '+fmt(u)+' · BD² = '+fmt(v)+'. Đổi góc, tổng vẫn bằng 2(AB² + AD²) với AD = 3.'];
});

// Lớp 1–3. Đếm vật, ghép nhóm và đọc thang đo.
add('tens','Số đơn vị còn thiếu','10-u','Ghép phần đã có và phần còn trống thành một chục.','Có 4 hạt, thêm 6 hạt để đủ chục.',n,fixed,(g,a)=>{
 dots(g,a,10,green);dots(g,10-a,10,blue,a);return 10-a;
});
add('less','Khôi phục số ban đầu','N=r+d','Gộp vật còn lại và vật đã lấy đi.','Còn 4 bút, đã cho 3 bút, ban đầu có 7 bút.',n,m,(g,a,b)=>{
 dots(g,a,8,green);dots(g,b,8,amber,0,-1.5);return a+b;
});
add('steps','Đích sau hai bước bằng nhau','s+2d','Cộng cùng độ dài hai lần từ điểm xuất phát.','Từ 4, nhảy 3 ô hai lần tới 10.',n,['Mỗi bước',1,5,3],(g,a,b)=>{
 line(g,a,a+2*b);for(let i=0;i<2;i++)arc(g,b/2,0,Math.PI,i?amber:green,new V(a+(i+.5)*b));return a+2*b;
});
add('pairs','Số đôi trọn vẹn','N=2q+r,\\quad 0\\le r<2','Ghép từng hai chiếc. Chiếc lẻ không tạo thêm đôi.','9 chiếc tất ghép 4 đôi, dư 1.',['Số chiếc',2,15,9],fixed,(g,a)=>{
 dots(g,a,2);for(let i=0;i<Math.floor(a/2);i++)g.edge(new V(0,i),new V(1,i),green);return Math.floor(a/2);
});
add('coins','Tiền còn lại sau mua','10-2n','Bỏ hai đồng khỏi mười đồng cho mỗi món.','Mua 3 món giá 2 đồng, còn 4 đồng.',['Số món',1,5,3],fixed,(g,a)=>{
 for(let i=0;i<10;i++)g.circle(new V(i%5,Math.floor(i/5)),.39,i<2*a?pink:green);return 10-2*a;
});
add('compare','Phần nhiều hơn','\\max(a,b)-\\min(a,b)','Ghép một đối một, đếm số vật chưa ghép.','Hai nhóm 4 và 3, chênh 1.',n,m,(g,a,b)=>{
 dots(g,a,8);dots(g,b,8,green,0,2);for(let i=0;i<Math.min(a,b);i++)g.edge(new V(i),new V(i,2),amber);return Math.abs(a-b);
});
add('hundreds','Đổi trăm và chục thành chục','10h+t','Mỗi trăm chứa mười chục, mỗi điểm biểu diễn một chục.','2 trăm 3 chục là 23 chục.',['Trăm',1,4,2],['Chục',1,9,3],(g,a,b)=>{
 dots(g,10*a,10);dots(g,b,10,amber,0,a);return 10*a+b;
});
add('money','Số tờ 5 nghìn đổi được','n_{5}=2n_{10}','Tách mỗi tờ 10 nghìn thành hai tờ 5 nghìn.','4 tờ 10 nghìn đổi được 8 tờ 5 nghìn.',n,fixed,(g,a)=>{
 for(let i=0;i<a;i++){rectangle(g,0,i,2,.8);rectangle(g,3,i,.9,.8,green);rectangle(g,4,i,.9,.8,green);}return 2*a;
});
add('table','Tích sau khi thêm một hàng','(a+1)b=ab+b','Một hàng mới có đúng b vật như mỗi hàng cũ.','4 hàng 3 vật, thêm một hàng được 15 vật.',n,m,(g,a,b)=>{
 dots(g,a*b,b);dots(g,b,b,green,0,a);return (a+1)*b;
});
add('days','Số tuần trọn vẹn','d=7w+r,\\quad 0\\le r<7','Mỗi hàng đủ bảy ngày tạo một tuần.','17 ngày có 2 tuần trọn vẹn và 3 ngày lẻ.',['Ngày',7,31,17],fixed,(g,a)=>{
 const w=Math.floor(a/7);dots(g,7*w,7);dots(g,a%7,7,amber,0,w);return w;
});
add('clock','Phút còn tới giờ kế','60-m','Kim dài phải đi hết phần cung còn lại để tới số 12.','4 giờ 15 phút, còn 45 phút tới 5 giờ.',['Giờ',1,12,4],['Phút',0,55,15,5],(g,h,b)=>{
 dial(g,h,b);arc(g,1.12,Math.PI/2-b*tau/60,-3*Math.PI/2,amber);return 60-b;
});
add('bars','Chênh lệch hai nhóm theo đơn vị','3|a-b|','Chênh lệch chiều cao tính theo ô nhân giá trị mỗi ô.','4 và 3 ô, mỗi ô 3 người, chênh 3 người.',n,m,(g,a,b)=>{
 for(let i=0;i<a;i++)rectangle(g,0,i,1,.96);for(let i=0;i<b;i++)rectangle(g,2,i,1,.96,green);return Math.abs(a-b)*3;
});
add('triangle','Cạnh đáy tam giác cân','b=P-2a','Bớt hai cạnh bên bằng nhau khỏi đường bao.','Chu vi 14, hai cạnh bên dài 5, đáy dài 4.',['Chu vi',12,19,14],fixed,(g,p)=>{
 const x=(p-10)/2;g.polygon([new V(-x),new V(x),new V(0,Math.sqrt(25-x*x))],'ABC');g.edge(new V(-x),new V(x),amber);return 2*x;
});
add('rectborder','Số cọc quanh sân kín','N=2(a+b)','Mỗi mét có một khoảng, vòng kín có số cọc bằng số khoảng.','Sân rộng 3 m dài 4 m cần 14 cọc cách đều 1 m.',['Dài (m)',2,8,4],['Rộng (m)',2,6,3],(g,a,b)=>{
 rectangle(g,0,0,a,b);for(let i=0;i<a;i++){g.point(new V(i));g.point(new V(a-i,b));}for(let i=0;i<b;i++){g.point(new V(0,b-i));g.point(new V(a,i));}return 2*(a+b);
});
add('distance','Mét còn lại đến mốc kilômét','1000-d','Đo phần đoạn thẳng còn thiếu để đi đủ một nghìn mét.','Đã đi 650 m thì còn 350 m.',['Đã đi (m)',50,950,650,50],fixed,(g,a)=>{
 mark(g,O,new V(a),'Đã đi',green);mark(g,new V(a),new V(1000),'Còn lại');return 1000-a;
});
add('seconds','Số giây của các lượt chạy','t=n(60+s)','Mỗi lượt một phút và s giây. Đổi ra giây rồi cộng các lượt như nhau.','4 lượt, mỗi lượt 1 phút 10 giây, hết 280 giây.',n,['Giây lẻ',5,55,10,5],(g,a,b)=>{
 for(let j=0;j<a;j++){rectangle(g,0,j,6,.8);rectangle(g,6,j,b/10,.8,green);}return a*(60+b);
});
add('share','Phần dư khi chia đều','r=N-d\\lfloor N/d\\rfloor','Mỗi hàng đầy là một lượt phát đều cho d bạn.','17 viên chia 5 bạn, dư 2 viên.',['Số viên',8,24,17],['Số bạn',2,6,5],(g,a,b)=>{
 dots(g,a-a%b,b);dots(g,a%b,b,pink,0,Math.floor(a/b)+.4);return a%b;
});
add('rise','Tổng số bậc đi xuống','3n','Từ tầng n về tầng 0 qua n đoạn, mỗi đoạn 3 bậc.','Xuống 4 tầng đi 12 bậc.',n,fixed,(g,a)=>{
 for(let j=0;j<3*a;j++)g.path([new V(j,-j),new V(j+1,-j),new V(j+1,-j-1)],Math.floor(j/3)%2?green:blue);return 3*a;
});
add('grid','Ô nằm hoàn toàn bên trong','(m-2)(n-2)','Loại hàng ngoài cùng ở mỗi phía trước khi nhân hai kích thước còn lại.','Lưới 6 × 5 có 12 ô trong.',['Cột',3,9,6],['Hàng',3,8,5],(g,a,b)=>{
 for(let i=0;i<a;i++)for(let j=0;j<b;j++)rectangle(g,i,j,.94,.94,i*j>0&&i<a-1&&j<b-1?green:blue);return (a-2)*(b-2);
});

// Lớp 4–11. Đưa đại lượng cần tìm lên hình và thay đổi được giả thiết.
add('fractionpart','Phần bù của phân số','1-\\frac a8=\\frac{8-a}8','Tám phần bằng nhau tạo thành đơn vị. Đếm các ô còn trống.','Dùng 3/8 thì còn 5/8.',['Phần đã dùng',0,8,3],fixed,(g,a)=>{
 frac(g,a,8,0);return (8-a)/8;
});
add('decompose','Nhân với số hơn 100','a(100+b)=100a+ab','Chia mỗi hàng thành một trăm và phần thêm.','4 × 103 = 400 + 12 = 412.',n,m,(g,a,b)=>{
 for(let i=0;i<a;i++){rectangle(g,0,i,10,.9);rectangle(g,10,i,b/10,.9,green);}return a*(100+b);
});
add('same_den','Cộng hai phần cùng mẫu','\\frac a{12}+\\frac b{12}=\\frac{a+b}{12}','Một ô luôn là một phần mười hai. Cộng số ô, giữ kích thước ô.','4/12 + 3/12 = 7/12.',['Tử thứ nhất',1,6,4],m,(g,a,b)=>{
 frac(g,a,12,.48);frac(g,b,12,.24);frac(g,a+b,12,0);return (a+b)/12;
});
add('speedavg','Vận tốc trung bình hai chặng bằng nhau','v=\\frac{2uv}{u+v}','Cộng thời gian d/u và d/v rồi lấy 2d chia tổng đó. Hai đoạn màu dài theo thời gian.','Đi và về với 30 và 60 km/h được 40 km/h.',['Lượt đi',10,60,30,5],['Lượt về',10,60,60,5],(g,a,b)=>{
 const h=60/a,k=60/b;mark(g,O,new V(h),'Đi');mark(g,new V(h),new V(h+k),'Về',green);return 120/(h+k);
});
add('rates','Giá sau tăng rồi giảm cùng tỉ lệ','P(1+r)(1-r)=P(1-r^2)','Nhân liên tiếp hai hệ số vì lần giảm dùng giá đã tăng.','100 tăng 20% rồi giảm 20% còn 96.',['Giá đầu',50,150,100,10],['Tỉ lệ (%)',5,50,20,5],(g,a,b)=>{
 const h=a*(1+b/100),z=h*(1-b/100);
 const ps=[new V(0,a),new V(50,h),new V(100,z)];g.path(ps);ps.forEach((p,i)=>g.point(p,['Gốc','Tăng','Giảm'][i]));return z;
});
add('triangle_area','Độ cao theo diện tích','h=2S/a','Hai lần diện tích chia độ dài đáy cho chiều cao. Dịch đỉnh song song đáy giữ chiều cao.','Đáy 6, diện tích 12 cho chiều cao 4.',['Đáy',3,9,6],['Diện tích',6,18,12],(g,a,b)=>{
 const h=2*b/a,C=new V(2,h);g.polygon([O,new V(a),C],'ABC');mark(g,new V(2),C,'h');return h;
});
add('tank','Chiều cao mực nước','h=V/(ab)','Mỗi lớp cao 1 dm có thể tích bằng diện tích đáy nhân 1 dm. Bể rộng 3 dm.','36 lít trong bể đáy 4 × 3 dm cao 3 dm.',['Dài (dm)',3,7,4],['Nước (lít)',9,54,36,3],(g,a,b)=>{
 const h=b/(3*a);rectangle(g,0,0,a,6);g.face([O,new V(a),new V(a,h),new V(0,h)],green,.55);mark(g,new V(0,h),new V(a,h),'Mặt nước');return h;
});
add('neg','Trung điểm trên trục số','m=(a+b)/2','Từ đầu trái đi nửa hiệu hai tọa độ để tới trung điểm.','Giữa −5 và 3 là −1.',['Đầu trái',-8,-1,-5],m,(g,a,b)=>{
 line(g,a,b);g.point(new V((a+b)/2),'M',pink);return (a+b)/2;
});
add('ratio','Hệ số chia ba phần','k=60/(a+b+2)','Chia 60 thành số phần bằng tổng ba trọng số a, b và 2. Mỗi đoạn nhỏ dài k.','Tỉ lệ 4 ∶ 3 ∶ 2 cho mỗi phần 20/3.',n,m,(g,a,b)=>{
 const k=60/(a+b+2);for(let j=0;j<a+b+2;j++)rectangle(g,k*j,0,k,4,j<a?blue:j<a+b?green:amber);return k;
});
add('inverse','Năng suất mỗi người','p=Q/(nt)','Với cùng năng suất, số ngày công là số người nhân số ngày. Chia 120 sản phẩm cho số ngày công.','4 người làm 3 ngày được 120 sản phẩm, mỗi người làm 10 sản phẩm/ngày.',['Người',1,8,4],['Ngày',1,6,3],(g,a,b)=>{
 dots(g,a*b,a,green);return 120/(a*b);
});
add('sample','Xác suất lấy hai màu khác nhau','P=2ab/((a+b)(a+b-1))','Rút không hoàn lại. Có ab cách cho mỗi thứ tự màu trong (a+b)(a+b−1) cặp có thứ tự.','4 đỏ và 3 xanh cho xác suất 4/7.',['Đỏ',1,6,4],['Xanh',1,6,3],(g,a,b)=>{
 const N=a+b;for(let i=0;i<N;i++)for(let j=0;j<N;j++)if(i!==j)g.point(new V(i,j),'',(i<a)!==(j<a)?green:blue,.75);return 2*a*b/(N*(N-1));
});
add('translation','Diện tích sau tịnh tiến','S(T_{\\vec v}(ABC))=S(ABC)','Cộng cùng vectơ vào ba đỉnh không đổi hai vectơ cạnh, nên diện tích giữ nguyên.','Tam giác vuông cạnh 4 và 3 vẫn có diện tích 6 sau khi dịch 2 đơn vị.',n,['Dịch ngang',1,6,2],(g,a,b)=>{
 const p=[O,new V(a),new V(0,3)],q=p.map(z=>z.clone().add(new V(b,1)));g.polygon(p,'ABC');g.polygon(q,'DEF',green);p.forEach((z,i)=>g.edge(z,q[i],amber));return a*1.5;
});
add('poly','Hiệu hai bình phương bằng cắt ghép','a^2-b^2=(a-b)(a+b)','Tách phần còn lại thành hai chữ nhật a × (a−b) và b × (a−b), xoay rồi ghép.','7² − 3² = 4 × 10 = 40.',['Cạnh lớn',5,9,7],['Cạnh nhỏ',1,4,3],(g,a,b)=>{
 rectangle(g,0,0,a,a-b);rectangle(g,0,a-b,a-b,b,green);rectangle(g,a-b,a-b,b,b,pink);rectangle(g,0,-a+b-1,a,a-b);rectangle(g,a,-a+b-1,b,a-b,green);return a*a-b*b;
});
add('quadratic','Khoảng cách giữa hai nghiệm','|x_1-x_2|=2\\sqrt{k}','Giải (x−h)²=k với k không âm được hai hoành độ h±√k. Khi k=0 hai nghiệm trùng nhau.','h=1 và k=4 cho −1 và 3, cách nhau 4.',['Trục h',-2,2,1],['Độ sâu k',0,9,4],(g,h,k)=>{
 const r=Math.sqrt(k);axis(g,5,4);g.path(seq(81,i=>{const t=(i-40)*Math.sqrt(k+2)/40;return new V(t+h,t*t-k);}));g.point(new V(h-r),k?'A':'Nghiệm kép');if(k)g.point(new V(h+r),'B');return 2*r;
});
add('sector','Diện tích viên phân nhỏ','S=\\tfrac12R^2(\\theta-\\sin\\theta)','Dùng radian. Lấy diện tích quạt trừ tam giác có góc xen giữa θ.','R=4, θ=60° cho 8π/3 − 4√3.',n,angle,(g,a,b)=>{
 const t=b*rad,p=arc(g,a,0,t);g.face(p,green);g.polygon([O,p[0],p[80]],'OAB');return a*a*(t-Math.sin(t))/2;
});
add('distance_line','Hoành độ chân chiếu','x_H=x-3(3x+4y-5)/25','Chiếu M lên đường 3X+4Y=5 theo pháp tuyến (3,4), trừ đi bội pháp tuyến để H thuộc đường.','M(4,3) có x_H=1,72.',n,m,(g,a,b)=>{
 const A=new V(-2,2.75),B=new V(6,-3.25),M=new V(a,b),H=foot(M,A,B);g.edge(A,B);g.edge(M,H,green);g.point(H,'H');g.point(M,'M');return H.x;
});
add('variance','Phương sai khi đổi thang','V(cX)=c^2V(X)','Độ lệch khỏi trung bình cùng nhân c. Bình phương rồi lấy trung bình. X nhận ±a với xác suất bằng nhau.','X nhận ±4, c=3 cho phương sai 144.',['Biên độ a',1,6,4],['Hệ số c',1,4,3],(g,a,b)=>{
 line(g,-a*b,a*b);g.point(O,'μ');rectangle(g,0,0,a*b,a*b);return (a*b)**2;
});
add('conditional','Xác suất lần hai khi lần đầu đỏ','P(R_2\\mid R_1)=\\frac{r-1}{r+b-1}','Bỏ một bi đỏ đã rút. Đếm bi đỏ còn lại trên tổng bi còn lại.','4 đỏ, 3 xanh, sau khi rút đỏ còn 3/6 bi đỏ.',['Bi đỏ',1,8,4],['Bi xanh',1,7,3],(g,a,b)=>{
 dots(g,a-1,8,pink);dots(g,b,8,blue,0,2);g.point(new V(-2,0),'Đã rút',pink);return (a-1)/(a+b-1);
});
add('annuity','Giá trị tích lũy gửi cuối kỳ','A=P\\frac{(1+i)^n-1}{i}','Mỗi kỳ gửi 100. Khoản cuối chưa sinh lãi, các khoản trước lập thành cấp số nhân. Khi i=0 tổng là 100n.','Hai kỳ, lãi 5% mỗi kỳ, nhận 205.',['Số kỳ',1,8,2],['Lãi (%)',0,15,5],(g,a,b)=>{
 let z=0;for(let j=0;j<a;j++){const u=(1+b/100)**(a-j-1);rectangle(g,j,0,.8,1);if(u>1)rectangle(g,j,1,.8,u-1,green);z+=100*u;}return z;
});

// Lớp 12 và các ứng dụng mở rộng.
const time:Axis=['Thời điểm',0,3,1,.25];
add('partial','Đạo hàm theo hướng','D_u f=2x\\cos t+3\\sin t','Với f=x²+3y, lấy tích vô hướng gradient (2x,3) với hướng đơn vị u. Đoạn màu vàng là phần chiếu.','x=2 và t=90° cho đạo hàm 3.',['Hoành độ x',1,4,2],['Hướng (°)',0,180,90,5],(g,a,b)=>{
 const v=new V(2*a,3),u=polar(1,b*rad),d=u.dot(v),H=u.clone().multiplyScalar(d);g.edge(O,v);g.point(v,'∇f');g.edge(u.clone().multiplyScalar(-6),u.clone().multiplyScalar(9),green);g.edge(O,H,amber,2);g.point(H,'H');g.edge(v,H,pink);return d;
});
add('taylor','Sai số xấp xỉ bậc hai','R_2(x)=e^x-1-x-x^2/2','Lấy giá trị thật trừ đa thức Taylor. Đổi dấu x để thấy sai số cũng có thể âm.','x=1 cho e−2,5, xấp xỉ 0,2183.',['Giá trị x',-2,2,1,.1],fixed,(g,x)=>{
 const p=(u:number)=>1+u+u*u/2;chart(g,[Math.exp,p],-2,2,x,['exp','P₂']);return Math.exp(x)-p(x);
});
add('ode','Thời gian bán rã','t_{1/2}=\\ln 2/k','Giải exp(−kt)=1/2 khi k>0. Thời gian này độc lập với giá trị ban đầu.','Với k=1, t xấp xỉ 0,693.',['Hệ số k',.25,2,1,.25],fixed,(g,k)=>{
 const t=Math.LN2/k;chart(g,[u=>Math.exp(-u*k),()=>.5],0,3,t,['y','Một nửa']);return t;
});
add('euler','Giá trị sau hai bước Euler','y_2=y_0(1-h)^2','Với y′=−y, mỗi bước trừ h lần giá trị hiện tại. So sánh hai dây màu vàng với nghiệm thật.','y₀=4, h=0,25 được 2,25.',['Ban đầu',1,6,4],['Bước h',.05,.9,.25,.05],(g,a,h)=>{
 g.path(seq(61,j=>new V(j/15,a*Math.exp(-j/30))));const p=seq(3,j=>new V(2*h*j,a*(1-h)**j));g.path(p,amber);p.forEach((v,i)=>g.point(v,'y'+i));return p[2].y;
});
add('trapezoid','Sai số quy tắc hình thang','T_n-\\int_0^1x^2dx=1/(6n^2)','Cộng diện tích các hình thang rộng 1/n, thay công thức tổng bình phương và trừ 1/3.','Với n=2, diện tích 3/8, sai số 1/24.',['Số đoạn',1,10,2],fixed,(g,a)=>{
 let T=0;const f=(x:number)=>new V(x,x*x);for(let i=0;i<a;i++){const p=f(i/a),q=f((i+1)/a);g.polygon([new V(p.x),p,q,new V(q.x)],'',amber);T+=(p.y+q.y)/(2*a);}g.path(seq(81,i=>f(i/80)),green);return T-1/3;
});
add('projection','Độ dài phần vuông góc','d=|4x-3y|/5','Pháp tuyến đơn vị của hướng (3,4) là (4,−3)/5. Lấy trị tuyệt đối tích vô hướng.','Điểm (4,3) cách đường 1,4.',n,m,(g,a,b)=>{
 const P=new V(a,b),v=new V(6,8),H=foot(P,O,v);g.edge(O,v);g.edge(P,H,amber);g.point(P,'P');g.point(H,'H');return P.distanceTo(H);
});
add('svd','Trị kỳ dị nhỏ nhất','\\sigma_{\\min}(\\operatorname{diag}(a,b))=\\min(|a|,|b|)','Ảnh của đường tròn đơn vị có hai bán trục |a| và |b|. Độ dài nhỏ nhất là bán trục ngắn.','diag(4,3) có trị kỳ dị nhỏ nhất 3.',n,m,(g,a,b)=>{
 g.circle(O,1);g.circle(O,a,green,true,b);mark(g,O,a<b?new V(a):new V(0,b),'σ');return Math.min(a,b);
});
add('tensor','Số phần tử tích ngoài','N=mn','Mỗi cặp chỉ số hàng và cột xác định duy nhất một phần tử của tích ngoài.','Vectơ dài 4 và 3 cho ma trận 12 phần tử.',n,m,(g,a,b)=>{
 for(let i=0;i<a;i++)for(let j=0;j<b;j++)rectangle(g,j,-i,.88,.88,i===0||j===0?green:blue);return a*b;
});
add('attention','Trọng số khi đổi nhiệt độ','p=1/(1+e^{-d/T})','Chia hai số mũ softmax cho số mũ thứ nhất. Với d là chênh lệch điểm, tăng T làm trọng số gần 1/2.','d=2, T=1 cho khoảng 0,8808.',['Chênh lệch d',-5,5,2,.5],['Nhiệt độ T',.5,3,1,.25],(g,d,t)=>{
 const f=(z:number)=>1/(1+Math.exp(-z/t));chart(g,[f,()=>.5],-5,5,d,['p','Mốc']);return f(d);
});
add('backprop','Độ cong của hàm mất mát','\\partial_w^2(wx-1)^2=2x^2','Đạo hàm theo w lần đầu cho 2x(wx−1), lần hai cho hằng số 2x².','x=3 cho độ cong 18.',['Đầu vào x',1,4,3],['Trọng số w',-1,1,.5,.1],(g,a,b)=>{
 const f=(w:number)=>(a*w-1)**2;chart(g,[f,w=>f(b)+2*a*(a*b-1)*(w-b)],-1,1,b,['Mất mát','Tiếp tuyến']);return 2*a*a;
});
add('least','Bình phương phần dư nhỏ nhất','\\min_t((x-t)^2+(y-2t)^2)=(2x-y)^2/5','Hình chiếu của (x,y) lên hướng (1,2) ứng với t=(x+2y)/5. Thế lại vào tổng bình phương.','(4,3) cho t=2 và phần dư bình phương bằng 5.',n,m,(g,a,b)=>{
 const t=(a+2*b)/5,P=new V(a,b),Q=new V(t,2*t);g.edge(O,new V(4,8));g.point(Q,'Q');g.point(P,'P');g.edge(Q,P,pink);return Q.distanceToSquared(P);
});
add('robot','Tung độ đầu tay máy','y=3\\sin\\alpha+2\\sin(\\alpha+\\beta)','Đo góc thứ hai so với khâu thứ nhất. Cộng hình chiếu đứng của hai khâu.','α=30°, β=60° cho y=3,5.',['Góc α',0,150,30,5],angle,(g,a,b)=>{
 const J=polar(3,a*rad),P=polar(2,(a+b)*rad).add(J);g.edge(O,J);g.edge(J,P,green);g.point(O,'O');g.point(J,'J');g.point(P,'P');g.edge(P,new V(P.x),amber);return P.y;
});
add('slam','Hiệu chỉnh theo độ tin cậy','\\hat x=x+K(z-x)','Với K cố định bằng 0,8, dịch từ dự báo x về phép đo z một phần K của sai lệch.','Dự báo 4, đo −1 cho 0.',['Dự báo',1,5,4],['Đo',-4,0,-1],(g,a,b)=>{
 const d=a+.8*(b-a);line(g,a,b);g.point(new V(d),'Ước lượng',pink);return d;
});
add('control','Sai lệch sau một bước','e_1=(1-K)e_0','Với cập nhật y₁=y₀+Ke₀ và đích cố định, lấy đích trừ y₁. K lớn hơn 1 gây vượt đích.','Sai lệch đầu 4 và K=1,5 cho −2.',n,['Hệ số K',0,2,1.5,.1],(g,a,b)=>{
 const ps=seq(6,j=>new V(j,a*(1-b)**j));g.edge(O,new V(5));g.path(ps,green);ps.forEach((p,i)=>g.point(p,'e'+i));return ps[1].y;
});
add('projection3d','Chiều cao ảnh phối cảnh','h=fH/Z','Tia qua tâm máy ảnh tạo hai tam giác đồng dạng. Cố định tiêu cự 2 và thay đổi độ sâu dương.','H=4, Z=8 cho ảnh cao 1.',['Cao H',1,6,4],['Sâu Z',3,10,8],(g,a,b)=>{
 const P=new V(b,a),Q=new V(2,2*a/b);g.edge(O,P);g.edge(O,new V(b));g.edge(P,new V(b),green);g.edge(Q,new V(2),amber);g.point(Q,'Ảnh');g.point(P,'Vật');return Q.y;
});
add('physics','Vận tốc khi tăng tốc đều','v(t)=v_0+at','Độ dốc đồ thị vận tốc theo thời gian là gia tốc không đổi. Chọn vận tốc đầu 2 m/s.','a=4 m/s², sau 1 giây đạt 6 m/s.',['Gia tốc',1,8,4],time,(g,a,b)=>{
 chart(g,[t=>2+a*t],0,3,b,['v']);return 2+a*b;
});
add('discrete','Cặp không xét thứ tự','\\binom n2=n(n-1)/2','Mỗi đỉnh nối n−1 đỉnh khác. Chia đôi vì mỗi cạnh được tính từ hai đầu.','5 đỉnh cho 10 cạnh.',['Số đỉnh',2,9,5],fixed,(g,a)=>{
 const ps=ring(a);ps.forEach((p,i)=>{g.point(p,String(i+1));for(let j=0;j<i;j++)g.edge(p,ps[j],blue,.6);});return a*(a-1)/2;
});

// Chuyên đề Olympic. Chứng minh tổng quát nằm trong thẻ, hình cho phép khảo sát cấu hình cụ thể.
add('imo-alg-polynomials-roots-unity','Sai phân cấp n của đa thức đơn nhất','\\sum_{k=0}^n(-1)^{n-k}\\binom nkP(k)=n!',
 'Với P đơn nhất bậc n, phép ΔP(x)=P(x+1)−P(x) giảm bậc một và nhân hệ số đầu với bậc cũ. Lặp n lần cho n!. Khai triển (E−I)ⁿ tại 0 với E là phép dịch một đơn vị cho vế trái.',
 'P(x)=x³+x, dãy 0, 2, 10, 30 cho các hiệu 2, 8, 20 rồi 6, 12 rồi 6.',['Bậc n',2,5,3],['Hệ số tuyến tính',-3,3,1],(g,a,b)=>{
 let row=series(a+1,i=>i**a+b*i);
 for(let i=0;i<=a;i++){
   row.forEach((v,j)=>{
     const p=new V(3*j+1.5*i,-2*i);g.point(p,String(v),i===a?amber:green);
     if(i)for(const d of [-1.5,1.5])g.edge(p,p.clone().add(new V(d,2)),blue,.45);
   });
   if(i<a)row=row.slice(1).map((v,j)=>v-row[j]);
 }
 return row[0];
});
add('imo-alg-sequences-recurrence','Tổng bình phương Fibonacci','\\sum_{k=1}^n F_k^2=F_n F_{n+1}',
 'Từ Fₖ₊₁−Fₖ₋₁=Fₖ, nhân hai vế với Fₖ. Cộng từ 1 đến n, mọi tích kề nhau bên trong khử hết và F₀=0.',
 'Bốn hình vuông cạnh 1, 1, 2, 3 ghép kín hình chữ nhật 3 × 5.',['Số hình vuông',2,7,4],fixed,(g,a)=>{
 let w=1,h=1;rectangle(g,0,0,1,1);
 for(let j=1;j<a;j++){
  if(j%2){rectangle(g,w,0,h,h,green);w+=h;}
  else{rectangle(g,0,h,w,w,amber);h+=w;}
 }
 return w*h;
});
add('imo-geo-inversion','Bán kính ảnh của đường tròn','r^{\\prime}=\\frac{R^2r}{|d^2-r^2|},\\quad d\\ne r',
 'Chọn trục qua tâm nghịch đảo O và tâm đường tròn cách O một đoạn d. Thay X=R²X′/|X′|² vào |X|²−2dX₁+d²−r²=0 rồi hoàn thành bình phương. Tâm ảnh có hoành độ dR²/(d²−r²). Lấy nửa hiệu tuyệt đối hai giao điểm ảnh trên trục cho bán kính.',
 'R=3, d=4 và r=1 cho tâm ảnh ở 2,4 và bán kính 0,6.',['Khoảng cách d',3,7,4],['Bán kính r',1,2,1,.25],(g,d,r)=>{
 const t=9/(d*d-r*r);g.circle(O,3);g.circle(new V(d),r,green);g.circle(new V(d*t),r*t,amber);g.point(O,'O');g.point(new V(d),'C',green);g.point(new V(d*t),'C′');g.edge(O,new V(d+r));return t*r;
});
add('imo-geo-nine-point-feuerbach','Khoảng cách từ trọng tâm đến trực tâm','GH=2OG',
 'Đặt O làm gốc. Vectơ H=A+B+C cho AH=B+C vuông góc BC do |B|=|C|, tương tự tại B. Vì G=(A+B+C)/3 nên vectơ GH=2OG.',
 'Trên đường tròn đơn vị, các đỉnh ở 0°, 90°, 180° cho H=B, G=(0,1/3), GH=2/3.',['Góc B (C hơn B 90°)',35,110,90,5],fixed,(g,t)=>{
 const A=new V(1),C=polar(1,(t+90)*rad),B=polar(1,t*rad),H=A.clone().add(B).add(C),G=mix(O,H,1/3);
 g.circle(O,1);g.polygon([A,B,C],'');g.point(A,'A');g.point(C,'C');if(t===90)g.point(B,'B = H');else{g.point(B,'B');g.point(H,'H',pink);}g.edge(O,H,green);g.point(O,'O');g.point(G,'G');return H.distanceTo(G);
});
add('imo-nt-fibonacci-fermat','Ước chung của hai số Mersenne','\\gcd(2^m-1,2^n-1)=2^{\\gcd(m,n)}-1',
 'Với m≥n, lấy 2ᵐ−1 trừ 2^(m−n) lần (2ⁿ−1), còn 2^(m−n)−1. Lặp thuật toán Euclid trên chỉ số cho tới khi một chỉ số bằng 0.',
 'Với m=6 và n=4, hai số 63 và 15 có ước chung lớn nhất 3.',['Chỉ số m',2,9,6],['Chỉ số n',1,8,4],(g,a,b)=>{
 let i=0;
 while(b){if(a<b)[a,b]=[b,a];for(let j=0;j<a;j++)rectangle(g,j,-i,.92,.7,j<a-a%b?blue:amber);g.point(new V(-1,-i),'r='+a%b);[a,b]=[b,a%b];i++;}
 dots(g,a,a,green,0,-i);return 2**a-1;
});
add('imo-nt-arithmetic-functions-dirichlet','Tổng số ước trên đoạn đầu','\\sum_{k=1}^n\\tau(k)=\\sum_{d=1}^n\\lfloor n/d\\rfloor',
 'Đếm các cặp nguyên dương (d,q) có dq≤n. Nhóm theo tích k cho τ(k) cặp, nhóm theo d cho ⌊n/d⌋ cặp. Mỗi điểm chỉ được đếm một lần theo mỗi cách.',
 'Với n=6, số điểm trên từng cột lần lượt là 6, 3, 2, 1, 1, 1. Tổng bằng 14.',['Giới hạn n',2,12,6],fixed,(g,a)=>{
 axis(g,a+1,a+1);g.path(seq(100,i=>{const t=1+(a-1)*i/99;return new V(t,a/t);}),amber);
 let count=0;for(let d=1;d<=a;d++)for(let q=1;d*q<=a;q++){g.point(new V(d,q),'',d%2?green:blue);count++;}return count;
});
add('imo-comb-extremal-double-counting','Số giao điểm đường chéo ở vị trí tổng quát','I=\\binom n4',
 'Với đa giác lồi không có ba đường chéo đồng quy bên trong, mỗi bộ bốn đỉnh tạo một tứ giác có đúng một cặp đường chéo cắt nhau. Mỗi giao điểm trong xác định ngược đúng bốn đầu mút.',
 'Ngũ giác lồi có 5 giao điểm trong. Lục giác đều có ba đường chéo qua tâm nên cần loại trường hợp đó.',['Số đỉnh',4,8,5],fixed,(g,a)=>{
 const p=seq(a,i=>polar(1,tau*(i+.13*Math.sin(2.37*i))/a));g.polygon(p);
 let count=0;for(let i=0;i<a;i++)for(let j=i+1;j<a;j++){
  if(j>i+1)g.edge(p[i],p[j],blue,.45);
  for(let k=j+1;k<a;k++)for(let l=k+1;l<a;l++){
   const u=p[k].clone().sub(p[i]),v=p[l].clone().sub(p[j]);
   const t=p[j].clone().sub(p[i]).cross(v).z/u.cross(v).z;
   g.point(mix(p[i],p[k],t),'',amber,.48);count++;
  }
 }
 return count;
});
add('imo-comb-graph-ramsey-turan','Số tam giác đơn sắc trong Kₙ','M=\\binom n3-\\frac12\\sum_v d_R(v)d_B(v)',
 'Tại v, chọn một cạnh đỏ và một cạnh xanh có d_R(v)·d_B(v) cách. Mỗi tam giác hai màu được đếm ở đúng hai đỉnh có hai cạnh khác màu. Lấy tổng số tam giác trừ nửa tổng này.',
 'Tô đỏ các cạnh của chu trình 5 đỉnh, tô xanh mọi đường chéo. Cả hai màu đều không có tam giác.',['Số đỉnh',4,9,5],['Cự ly tô đỏ',1,2,1],(g,a,b)=>{
 const ps=ring(a),red=(i:number,j:number)=>Math.min(Math.abs(i-j),a-Math.abs(i-j))<=b;
 let count=0;
 for(let i=0;i<a;i++){
  g.point(ps[i],String(i+1));
  for(let j=0;j<i;j++){
   g.edge(ps[i],ps[j],red(i,j)?pink:blue);
   for(let k=0;k<j;k++)if(red(i,j)===red(i,k)&&red(i,k)===red(j,k))count++;
  }
 }
 return count;
});
