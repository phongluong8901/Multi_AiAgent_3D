import {register,rectangle,fixed,type Axis} from './sceneKit';
import {V,O,green,pink,blue,amber,polar,mix,tau,rad,valueText as f,type Diagram} from './diagram';
import {dots,frac,mark,ring,arc,chart,foot} from './sceneTools';

const a:Axis=['a',1,8,5],b:Axis=['b',1,7,3],n:Axis=['n',1,8,4];
const strip=(g:Diagram,w:number,y:number,color=blue,x=0)=>{
 if(w>0)rectangle(g,x,y,w,.72,color);
};
const row=(g:Diagram,x:number,y:number,k:number)=>{dots(g,x,20,blue,0,k);dots(g,y,20,green,x,k);};
const degree:Axis=['Góc (°)',15,165,60,5];
// Số học đầu cấp. Màu xanh dương và xanh lục luôn theo nhóm vật ban đầu.
register("g1-alg-add-sub|Giao hoán phép cộng",a,b,(g,x,y)=>{
 row(g,x,y,2);dots(g,y,20,green);dots(g,x,20,blue,y);
 return [x+' + '+y+' = '+y+' + '+x+' = '+(x+y),'Đổi chỗ hai nhóm, mỗi hàng vẫn có cùng số chấm.'];
});
register("g1-alg-add-sub|Kết hợp phép cộng",a,b,(g,x,y)=>{
 for(const k of [0,2]){row(g,x,y,k);dots(g,3,20,amber,x+y,k);}
 strip(g,x+y,1.66,amber,-.5);strip(g,y+3,-.34,amber,x-.5);
 return ['Tổng = '+(x+y+3),'Hàng trên gộp hai nhóm đầu, hàng dưới gộp hai nhóm cuối.'];
});
register("g1-alg-add-sub|Tính chất số 0",a,['0 cộng 0 · 1 trừ 0 · 2 trừ hết',0,2,0],(g,x,y)=>{
 dots(g,x,8);for(let j=0;j<x&&y===2;j++)g.edge(new V(j-.24,-.24),new V(j+.24,.24),pink);
 return [[x+' + 0 = '+x,x+' − 0 = '+x,x+' − '+x+' = 0'][y],'Cộng hay bớt 0 không đổi số vật. Khi bớt hết, không còn vật nào.'];
});
register("g1-alg-add-sub|Tách gộp tròn chục (Cộng qua 10)",['Đã có',5,9,7],['Thêm',5,9,6],(g,x,y)=>{
 dots(g,x,10);dots(g,10-x,10,green,x);dots(g,x+y-10,10,amber,0,-1.5);
 return [x+' + '+y+' = 10 + '+(x+y-10),'Dùng '+(10-x)+' chấm xanh lục để lấp đủ một chục.'];
});
register("g1-alg-add-sub|Trừ qua 10 (Tách số trừ)",['Đơn vị a',1,4,3],['Bớt b',5,9,7],(g,x,y)=>{
 dots(g,10+x-y,10,green);dots(g,y-x,10,pink,10+x-y);dots(g,x,10,amber,0,1.4);
 return [(10+x)+' − '+y+' = '+(10+x-y),'Bớt '+x+' chấm vàng trước, sau đó bớt '+(y-x)+' chấm hồng trong hàng chục.'];
});
register("g1-alg-pattern|Quy luật cộng đều (Bước nhảy d)",n,['Bước d',1,5,2],(g,x,y)=>{
 g.edge(O,new V(x*y+1));for(let i=0;i<x;i++){g.point(new V(1+i*y),String(1+i*y));if(i)arc(g,y/2,0,Math.PI,green,new V(1+(i-.5)*y));}
 return ['Số hạng thứ '+x+' = '+(1+(x-1)*y),'Bắt đầu từ 1 và thực hiện '+(x-1)+' bước.'];
});
register("g1-alg-pattern|Dãy số chẵn liên tiếp",n,fixed,(g,x)=>{
 dots(g,2*x,x);for(let i=0;i<x;i++)g.edge(new V(i),new V(i,1),green);
 return [x+' đôi = '+2*x,'Mỗi chấm có đúng một bạn cùng cặp.'];
});
register("g1-alg-pattern|Dãy số lẻ liên tiếp",n,fixed,(g,x)=>{
 dots(g,x,x);dots(g,x-1,x,green,0,1);g.point(new V(x-1),'Lẻ');
 return ['Số lẻ thứ '+x+' = '+(2*x-1),'Hai hàng ghép cặp còn đúng một chấm lẻ.'];
});
register("g1-alg-number-line|Số liền trước & số liền sau",['Số n',1,99,6],fixed,(g,x)=>{
 g.edge(new V(-1.5),new V(1.5));for(let i=-1;i<=1;i++)g.point(new V(i),String(x+i),i?green:amber);
 return [(x-1)+' < '+x+' < '+(x+1),'Lùi một vạch để tìm số liền trước, tiến một vạch để tìm số liền sau.'];
});
register("g1-alg-number-line|So sánh số có 2 chữ số",['Hàng chục',1,9,4],['Hàng đơn vị',0,9,7],(g,x,y)=>{
 for(let i=0;i<x;i++)rectangle(g,i,0,.8,3);for(let i=0;i<4;i++)rectangle(g,i,5,.8,3,green);dots(g,y,3,amber,10);dots(g,5,3,amber,10,5);
 const v=10*x+y;return [v+(v>45?' > ':v<45?' < ':' = ')+'45','Mỗi thanh là một chục. So chục trước rồi so các đơn vị rời.'];
});
register("g1-alg-number-line|Số lớn nhất / bé nhất có 2 chữ số",['Số đang xét',10,99,35],fixed,(g,x)=>{
 dots(g,90,10);g.point(new V((x-10)%10,Math.floor((x-10)/10)),String(x),amber,2);
 return ['10 đến 99 · 90 số','Mỗi hàng cùng hàng chục. '+x+' là số thứ '+(x-9)+'.'];
});
register("g2-alg-mul-div|Phân phối phép nhân với cộng/trừ",a,['b',3,7,5],(g,x,y)=>{
 dots(g,x*y,y);dots(g,2*x,2,green,y+.5);return [x+' × ('+y+' + 2) = '+x*y+' + '+2*x,'Tách hai cột cuối. Bớt hai cột đó cho phép tính ngược.'];
});
register("g2-alg-mul-div|Chia hết cho 1 và chính nó",a,['Chia cho 1 hoặc a',0,1,1],(g,x,y)=>{
 dots(g,x,x);for(let i=0;i<(y?1:x);i++)strip(g,y?x:1,-.36,amber,i-.5);
 return [x+' : '+(y?x:1)+' = '+(y?1:x),'Mỗi khung là một nhóm, đếm số nhóm.'];
});
register("g2-alg-mul-div|Tính chất số 1 và số 0 trong phép nhân",a,['Thừa số',0,1,1],(g,x,y)=>{
 for(let j=0;j<x;j++)g.circle(new V(j),.37);dots(g,x*y,x,green);
 return [x+' × '+y+' = '+x*y,'Mỗi vòng chứa '+y+' chấm.'];
});
register("g2-alg-mul-div|Chia một tổng hoặc tích cho một số",a,b,(g,x,y)=>{
 dots(g,3*x,x);dots(g,3*y,y,green,x+.5);return ['('+3*x+' + '+3*y+') : 3 = '+(x+y),'Chia đều từng màu vào 3 hàng. Mỗi hàng có '+x+' xanh dương và '+y+' xanh lục.'];
});
register("g2-alg-planting|Trồng cây một đầu đường (hoặc vòng tròn khép kín)",['Khoảng',3,12,6],['Cách nhau (m)',1,5,2],(g,x,y)=>{
 const r=x*y/tau;g.circle(O,r);ring(x,r).forEach((p,i)=>g.point(p,String(i+1),green));
 return [x*y+' m : '+y+' m = '+x+' cây','Đếm các cung liên tiếp. Cây đóng vòng cũng chính là cây đầu.'];
});
register("g2-alg-time-measure|Thang đo thời gian",['Giờ',1,24,6],fixed,(g,x)=>{
 const at=(i:number)=>polar(1,Math.PI/2-tau*i/24);
 for(let j=0;j<24;j++)g.edge(at(j),at(j).multiplyScalar(.84),j<x?green:blue);
 arc(g,1.1,Math.PI/2,Math.PI/2-tau*x/24);g.point(at(x),String(x));
 return [x+' giờ = '+x*60+' phút = '+x*3600+' giây','Cả vòng là một ngày, mỗi vạch là một giờ.'];
});
register("g3-alg-find-x|Tìm số hạng chưa biết (Phép cộng)",['Tổng',8,15,12],b,(g,x,y)=>{
 strip(g,x,2);strip(g,y,0,green);strip(g,x-y,0,amber,y);
 return ['x + '+y+' = '+x+'  ⇒  x = '+(x-y),'Phần màu vàng là độ dài còn thiếu so với tổng.'];
});
register("g3-alg-gauss|Số số hạng dãy cách đều d",['Số khoảng',1,7,4],['Bước d',1,5,3],(g,x,y)=>{
 g.edge(O,new V(x*y));for(let j=0;j<=x;j++)g.point(new V(j*y),String(2+j*y));
 return ['Có '+(x+1)+' số','Từ 2 đến '+(2+x*y)+' có '+x+' khoảng. Đếm cả số đầu.'];
});
register("g3-alg-gauss|Tổng Gauss dãy cách đều",n,['Bước d',1,3,2],(g,x,y)=>{
 const l=1+(x-1)*y;for(let i=0;i<x;i++){const k=1+i*y;strip(g,k,i);strip(g,l+1-k,i,green,k);}
 return ['Tổng = '+(1+l)*x/2,'Ghép dãy xuôi và ngược thành '+x+' hàng dài '+(1+l)+'. Lấy một nửa.'];
});
register("g3-alg-gauss|Tổng n số chẵn dương đầu tiên",n,fixed,(g,x)=>{
 for(let i=0;i<x;i++){dots(g,i+1,x+1,blue,0,i);dots(g,x-i,x+1,green,i+1,i);}
 return ['Tổng chẵn = '+x*(x+1),'Tách mỗi số chẵn thành hai nửa. Đảo một nửa để ghép thành chữ nhật '+x+' × '+(x+1)+'.'];
});
register("g3-alg-unit-reduction|Rút về đơn vị dạng 1 (Chia rồi Nhân)",['Số phần mới',1,7,5],['Mỗi phần',1,6,3],(g,x,y)=>{
 dots(g,y*2,y);dots(g,x*y,y,green,0,3);
 return ['Cần '+x*y+' vật','Từ '+2*y+' vật trong 2 hàng suy ra một hàng có '+y+' vật, rồi nhân '+x+'.'];
});
register("g3-alg-unit-reduction|Rút về đơn vị dạng 2 (Chia rồi Chia)",['Tổng mới theo bội',1,8,6],['Mỗi hộp',1,6,4],(g,x,y)=>{
 dots(g,x*y,y);for(let i=0;i<x;i++)strip(g,y,i-.36,amber,-.5);
 return [x*y+' : '+y+' = '+x+' hộp','Biết 3 hộp có '+3*y+' vật, chia cho 3 rồi chia tổng mới cho số vật mỗi hộp.'];
});
register("g4-alg-fractions|Cộng trừ phân số",['Tử a trên 3',1,3,2],['Tử c trên 4',1,4,1],(g,x,y)=>{
 frac(g,x,3,.75);frac(g,y,4,.52);frac(g,4*x,12,.23);frac(g,3*y,12,0);
 return ['Tổng '+(4*x+3*y)+'/12 · Hiệu '+(4*x-3*y)+'/12','So hai hàng dưới sau khi chia cả hai dải thành 12 phần.'];
});
register("g4-alg-fractions|Nhân & Chia hai phân số",['Tử trên 4',1,4,3],['Tử trên 5',1,5,2],(g,x,y)=>{
 for(let j=0;j<5;j++)for(let i=0;i<4;i++)rectangle(g,i,j,1,1,i<x&&j<y?green:blue);
 g.face([O,new V(x),new V(x,y),new V(0,y)],green,.55);
 return ['Tích '+x*y+'/20 · Thương '+5*x+'/'+(4*y),'Vùng giao chiếm '+x*y+' ô. Khi chia, nhân phân số đầu với nghịch đảo của phân số sau.'];
});
register("g4-alg-fractions|So sánh phân số cùng tử dương",['Mẫu b',2,8,4],['Mẫu d',2,9,6],(g,x,y)=>{
 frac(g,2,x,.23);frac(g,2,y,0);return ['2/'+x+(x<y?' > ':x>y?' < ':' = ')+'2/'+y,'Chia cùng một đơn vị thành nhiều phần hơn làm mỗi phần nhỏ hơn.'];
});
register("g4-alg-average|Trung bình cộng dãy cách đều",['Số đầu',1,8,2],['Bước d',1,5,3],(g,x,y)=>{
 g.edge(new V(x),new V(x+4*y));for(let i=0;i<5;i++)g.point(new V(x+i*y),String(x+i*y),i===2?amber:green);
 arc(g,2*y,0,Math.PI,blue,new V(x+2*y));arc(g,y,0,Math.PI,green,new V(x+2*y));
 return ['Trung bình = '+(x+2*y),'Hai cặp cách đều số giữa có cùng tổng. Với số lượng chẵn, lấy trung bình hai số giữa.'];
});
register("g4-alg-average|Tính chất tổng độ lệch bằng 0",a,b,(g,x,y)=>{
 const u=(x+y+6)/3;g.edge(new V(u,-1),new V(u,3),amber);[x,y,6].forEach((z,i)=>{g.point(new V(z,i),String(z));g.edge(new V(z,i),new V(u,i),z>u?green:pink);});
 return ['Tổng độ lệch = 0','Mốc vàng là trung bình '+f(u)+'. Tổng phần thiếu bằng tổng phần thừa.'];
});
register("g4-alg-average|Bù trừ phần hơn để tìm số chưa biết",['Trung bình',4,8,5],['Số đầu',1,7,3],(g,x,y)=>{
 const z=3*x-y-4;strip(g,x,2);strip(g,x,2,green,x);strip(g,x,2,amber,2*x);strip(g,y,0);strip(g,4,0,green,y);strip(g,z,0,amber,y+4);
 return ['Số thiếu = '+z,'Tổng phải là '+3*x+'. Bớt hai phần đã biết là '+y+' và 4.'];
});
const S:Axis=['Tổng S',12,30,20,2],D:Axis=['Hiệu D',2,10,6,2];
register("g4-alg-sum-diff|Số lớn (Tổng + Hiệu)",S,D,(g,x,y)=>{
 const u=(x+y)/2;strip(g,u,2);strip(g,u-y,0);strip(g,y,0,green,u-y);
 return ['Số lớn = '+u,'Thêm phần chênh '+y+' vào hàng dưới để được hai hàng bằng số lớn.'];
});
register("g4-alg-sum-diff|Số bé (Tổng - Hiệu)",S,D,(g,x,y)=>{
 const u=(x-y)/2;strip(g,u,2);strip(g,y,2,pink,u);strip(g,u,0);
 return ['Số bé = '+u,'Bỏ phần hồng khỏi số lớn, chia đôi tổng còn lại.'];
});
const p:Axis=['Số phần p',1,7,3],q:Axis=['Số phần q',1,6,2];
register("g4-alg-sum-diff|Tổng - Tỉ số",p,q,(g,x,y)=>{
 for(let i=0;i<x+y;i++)strip(g,1,0,i<x?blue:green,i);
 const k=60/(x+y);return ['A = '+f(x*k)+' · B = '+f(y*k),'Tổng 60 chia '+(x+y)+' phần, mỗi phần '+f(k)+'.'];
});
register("g4-alg-sum-ratio|Tìm hai số từ Tổng S và Tỉ số p/q",p,q,(g,x,y)=>{
 for(let i=0;i<x;i++)strip(g,1,2,blue,i);for(let i=0;i<y;i++)strip(g,1,0,green,i);
 const k=120/(x+y);return ['A = '+f(x*k)+' · B = '+f(y*k),'Hai hàng dài theo tỉ lệ '+x+' ∶ '+y+'. Chia tổng 120 cho tổng số ô.'];
});
register("g4-alg-sum-ratio|Mở rộng cho 3 số theo tỉ lệ p : q : r",p,q,(g,x,y)=>{
 const k=90/(x+y+3);[x,y,3].forEach((v,j)=>{for(let i=0;i<v;i++)strip(g,1,3-1.5*j,[blue,green,amber][j],i);});
 return [[x,y,3].map(z=>f(z*k)).join(' + ')+' ≈ 90','Phần thứ ba có 3 ô. Mỗi ô ứng với '+f(k)+'.'];
});
register("g4-alg-sum-ratio|Bài toán thêm/bớt không đổi tổng",a,['Chuyển k',1,5,2],(g,x,y)=>{
 strip(g,x,2);strip(g,y,2,amber,x);strip(g,6-y,2,green,x+y);strip(g,x+y,0);strip(g,6-y,0,green,x+y);
 return ['Tổng = '+(x+6),'Chuyển '+y+' từ nhóm 6 sang nhóm '+x+'. Độ dài cả dải giữ nguyên.'];
});
register("g4-alg-diff-ratio|Bài toán tính tuổi (Hiệu số tuổi không đổi theo thời gian)",['Tuổi em',2,15,7],['Sau số năm',1,12,5],(g,x,y)=>{
 strip(g,x,2);strip(g,x+4,0);strip(g,y,2,green,x);strip(g,y,0,green,x+4);
 return [(x+4+y)+' − '+(x+y)+' = 4','Hai người cùng tăng '+y+' tuổi, độ lệch vẫn là 4 năm.'];
});
register("g4-alg-diff-ratio|Cộng/trừ cùng một số vào cả hai số giữ nguyên hiệu",['Số bé',6,12,8],['Dịch k',-5,5,2],(g,x,y)=>{
 g.edge(new V(x,0),new V(x+5,0));g.edge(new V(x+y,2),new V(x+y+5,2),green);
 for(const t of [x,x+5]){g.point(new V(t),String(t));g.point(new V(t+y,2),String(t+y));g.edge(new V(t),new V(t+y,2),amber);}
 return ['Hiệu sau dịch = 5','Cả hai đầu đoạn thẳng cùng dịch '+y+' đơn vị.'];
});
function slant(g:Diagram,w:number,l:number,t:number){
 const D=polar(l,t*rad),B=new V(w),C=D.clone().add(B),H=new V(D.x);
 g.polygon([O,B,C,D],'ABCD');
 return {B,C,D,H};
}
register("g4-geo-parallelogram-rhombus|Chu vi Hình bình hành",a,b,(g,x,y)=>{
 const {B,C,D}=slant(g,x,y,65);g.edge(B,C,green);g.edge(O,D,green);
 return ['P = '+2*(x+y),'Hai cạnh màu xanh dương dài '+x+', hai cạnh màu xanh lục dài '+y+'.'];
});
register("g4-geo-parallelogram-rhombus|Diện tích theo 2 cạnh & góc xen giữa",a,b,(g,x,y)=>{
 const {D,H}=slant(g,x,y,60);g.edge(D,H,green);g.face([O,H,D],green);arc(g,.5,0,Math.PI/3);
 return ['S = '+f(x*D.y),'Góc 60° cố định. Chiều cao là '+y+' sin 60° = '+f(D.y)+'.'];
});
register("g4-geo-parallelogram-rhombus|Diện tích Hình bình hành theo góc xen giữa α",a,degree,(g,x,t)=>{
 const {D,H}=slant(g,x,4,t);g.edge(O,H);mark(g,D,H,'h',green);arc(g,.6,0,t*rad);
 return ['S = '+f(x*D.y),'Cạnh bên 4. Đổi góc để quan sát chiều cao h = '+f(D.y)+'.'];
});
register("g4-geo-parallelogram-rhombus|Bất đẳng thức diện tích Hình bình hành",a,degree,(g,x,t)=>{
 const {D}=slant(g,x,3,t);rectangle(g,0,0,x,3,green);
 return [f(x*D.y)+(t===90?' = ':' < ')+3*x,'So với hình chữ nhật cùng độ dài hai cạnh. Hai hình trùng khi góc bằng 90°.'];
});
const diagA:Axis=['Đường chéo AC',2,10,8],diagB:Axis=['Đường chéo BD',2,10,6];
function rhombus(g:Diagram,x:number,y:number){
 const ps=[new V(x/2),new V(0,y/2),new V(-x/2),new V(0,-y/2)];
 g.polygon(ps,'ABCD');return ps;
}
register("g4-geo-rhombus|Chu vi Hình thoi (4 cạnh bằng nhau)",diagA,diagB,(g,x,y)=>{
 const [A,B,C,D]=rhombus(g,x,y);g.edge(A,C,amber);g.edge(B,D,green);
 return ['P = '+f(4*A.distanceTo(B)),'Cạnh AB = '+f(A.distanceTo(B))+'. Bốn cạnh bằng nhau.'];
});
register("g4-geo-rhombus|Diện tích Hình thoi (2 đường chéo)",diagA,diagB,(g,x,y)=>{
 const ps=rhombus(g,x,y);rectangle(g,-x/2,-y/2,x,y,green);ps.forEach((v,i)=>g.edge(O,v,i%2?green:amber));
 return ['S = '+x*y/2,'Hình thoi chiếm đúng nửa chữ nhật bao ngoài.'];
});
register("g4-geo-rhombus|Chiều cao Hình thoi theo 2 đường chéo",diagA,diagB,(g,x,y)=>{
 const [A,B,C]=rhombus(g,x,y),H=foot(C,A,B);g.edge(H,A);g.edge(H,B);mark(g,C,H,'h',green);
 return ['h = '+f(C.distanceTo(H)),'Lấy diện tích '+x*y/2+' chia cạnh đáy '+f(A.distanceTo(B))+'.'];
});
function squareGrid(g:Diagram){
 for(let i=0;i<=10;i++){g.edge(new V(i),new V(i,10),blue,.5);g.edge(new V(0,i),new V(10,i),blue,.5);}
}
register("g4-geo-unit-area-vol|Thang đơn vị diện tích (x100 mỗi bậc)",['Số bậc',1,3,1],fixed,(g,x)=>{
 squareGrid(g);rectangle(g,0,0,1,1,amber);
 return ['Hệ số = '+100**x,'Mỗi bậc chia cả hai cạnh thành 10 đoạn. Lặp '+x+' lần, mỗi lần số ô gấp 100.'];
});
register("g4-geo-unit-area-vol|Quy đổi nhanh héc-ta (ha)",['Số ha',1,100,25],fixed,(g,x)=>{
 squareGrid(g);for(let j=0;j<x;j++)g.point(new V(j%10+.5,Math.floor(j/10)+.5),'',green);
 return [x+' ha = '+x*10000+' m²','Cả lưới là 1 km². Mỗi ô vuông có cạnh 100 m.'];
});
register("g5-alg-meet|Hai xe xuất phát không cùng lúc (Xe 1 đi trước t₀)",['Đi sớm (giờ)',0,3,1],['Tốc độ xe 2',20,60,40,5],(g,x,y)=>{
 const t=(150-30*x)/(30+y);chart(g,[s=>30*(x+s),s=>150-y*s],0,3,t,['Xe 1','Xe 2']);
 return ['Gặp sau '+f(t)+' giờ','Khi xe 2 xuất phát, xe 1 đã đi '+30*x+' km trên tuyến dài 150 km.'];
});
register("g5-alg-chase|Quãng đường xe sau đi đến điểm bắt kịp",['Khoảng cách đầu',10,60,30,5],['Tốc độ xe sau',40,80,50,5],(g,x,y)=>{
 const t=x/(y-30);chart(g,[s=>s*y,s=>x+30*s],0,t*1.25,t,['Xe sau','Xe trước']);
 return ['Xe sau đi '+f(t*y)+' km','Xe trước chạy 30 km/h. Sau '+f(t)+' giờ cả hai cùng vị trí.'];
});
const base:Axis=['Giá trị A',20,200,80,10],rate:Axis=['Tỉ lệ (%)',0,100,25,5];
register("g5-alg-percent|Tìm p% của A",base,rate,(g,x,y)=>{
 g.circle(O,1);if(y)g.face([O,...arc(g,1,Math.PI/2,Math.PI/2-y*tau/100)],green,.52);
 return [y+'% của '+x+' = '+f(x*y/100),'Phần tô chiếm '+y+' trên 100 phần hình tròn.'];
});
register("g5-alg-percent|Tăng thêm p% và Giảm đi p%",base,rate,(g,x,y)=>{
 const d=x*y/100;strip(g,10,2);strip(g,d*10/x,2,green,10);strip(g,10-d*10/x,0);strip(g,d*10/x,0,pink,10-d*10/x);
 return ['Tăng lên '+f(x+d)+' · giảm còn '+f(x-d),'Hai phép thay đổi cùng lấy '+x+' làm gốc.'];
});
const signed:Axis=['Lần hai (%)',-50,50,-20,5];
register("g5-alg-percent|Tỉ lệ tăng giảm kép liên tiếp",['Lần một (%)',-50,50,20,5],signed,(g,x,y)=>{
 const u=100+x,v=u*(1+y/100);strip(g,10,3);strip(g,u/10,1.5,green);strip(g,v/10,0,amber);
 return ['100 → '+u+' → '+f(v),'Lần hai tính trên '+u+', nên hai tỉ lệ đối nhau vẫn có thể làm giảm giá trị.'];
});
function trap(g:Diagram,x:number,h:number){
 const A=new V(1,h),B=new V(4,h),C=new V(x);
 g.polygon([O,C,B,A],'ABCD');return {A,B,C};
}
const bottom:Axis=['Đáy lớn',5,12,7],height:Axis=['Cao',1,7,4];
register("g5-geo-trapezoid-proof|Diện tích Hình thang",bottom,height,(g,x,y)=>{
 const {B,C}=trap(g,x,y);
 g.edge(O,B,amber);g.face([O,B,C],amber);
 return ['S = '+f((x+3)*y/2),'Đường chéo chia thành hai tam giác có đáy '+x+' và 3, cùng chiều cao '+y+'.'];
});
register("g5-geo-trapezoid-proof|Tính chiều cao và tổng 2 đáy",bottom,['Diện tích',10,42,20],(g,x,y)=>{
 const h=2*y/(x+3);trap(g,x,h);mark(g,new V(1),new V(1,h),'h');
 return ['h = '+f(h),'Tổng đáy '+(x+3)+'. Gấp đôi diện tích rồi chia tổng đáy.'];
});
register("g5-geo-trapezoid-proof|Đường trung bình Hình thang",bottom,height,(g,x,y)=>{
 const {A,B,C}=trap(g,x,y);mark(g,mix(O,A),mix(C,B),'m',green);
 return ['m = '+(x+3)/2,'Đoạn nối hai trung điểm cạnh bên. Diện tích = '+(x+3)*y/2+'.'];
});
function box(g:Diagram,x:number,y:number,z:number){
 const ps=[O,new V(x),new V(x,y),new V(0,y)],qs=ps.map(v=>v.clone().add(new V(0,0,z)));
 g.polygon(ps,'ABCD');g.polygon(qs,'EFGH',green);ps.forEach((v,j)=>g.edge(v,qs[j],amber));
 return {ps,qs};
}
register("g5-geo-box-3d|Chu vi đáy & Tổng độ dài 12 cạnh Hình hộp",a,b,(g,x,y)=>{
 box(g,x,y,3);return ['12 cạnh dài '+4*(x+y+3),'Mỗi đáy có chu vi '+2*(x+y)+'. Bốn cạnh đứng đều dài 3.'];
},true);
register("g5-geo-box-3d|Hình hộp chữ nhật (Sxq, Stp, V)",a,b,(g,x,y)=>{
 const {ps,qs}=box(g,x,y,4);g.face([ps[1],ps[2],qs[2],qs[1]],amber);
 return ['V = '+4*x*y+' · S toàn phần = '+2*(x*y+4*x+4*y),'Chiều cao 4. Bốn mặt bên có tổng diện tích '+8*(x+y)+'.'];
},true);
register("g5-geo-box-3d|Đường chéo mặt & đường chéo không gian Lập phương",a,fixed,(g,x)=>{
 const {ps,qs}=box(g,x,x,x);g.edge(O,ps[2],pink,2);g.edge(O,qs[2],amber,2);g.face([O,ps[2],qs[2]],green);
 return ['AC = '+f(x*Math.SQRT2)+' · AG = '+f(x*Math.sqrt(3)),'AC nằm trong một mặt. AG đi xuyên khối. Tam giác ACG vuông tại C.'];
},true);
const decimal=(v:number)=>f(v).replace('.',',');
register("g5-alg-decimals-complete|Cộng/Trừ số thập phân",['Số thứ nhất',4,9,5.3,.1],['Số thứ hai',.01,3,1.26,.01],(g,x,y)=>{
 [x,y,x+y,x-y].forEach((v,j)=>v.toFixed(2).padStart(5,' ').split('').forEach((s,i)=>{if(s!==' ')g.point(new V(i,-j),s==='.'?',':s,s==='.'?amber:j<2?blue:green);}));
 return ['Tổng '+decimal(x+y)+' · hiệu '+decimal(x-y),'Hai hàng đầu là số đã cho. Hai hàng cuối lần lượt là tổng và hiệu, dấu phẩy luôn thẳng cột.'];
});
function places(g:Diagram,x:number,k:number){
 const chars=String(x);for(let i=0;i<chars.length;i++){g.point(new V(i,2),chars[i],green);g.point(new V(i-k),chars[i]);g.edge(new V(i,2),new V(i-k),blue,.5);}
 for(let i=-3;i<=4;i++)g.point(new V(i,-1),'10^'+(1-i),blue,.5);
}
const k:Axis=['Số chữ số k',1,3,2],tens:Axis=['Số ban đầu',10,99,24];
register("g5-alg-decimals-complete|Nhân nhẩm với 10, 100, 1000",tens,k,(g,x,y)=>{
 places(g,x,y);return [x+' × '+10**y+' = '+x*10**y,'Dấu phẩy dịch sang phải, mỗi chữ số chuyển sang hàng lớn hơn.'];
});
register("g5-alg-decimals-complete|Nhân nhẩm với 0.1, 0.01, 0.001",tens,k,(g,x,y)=>{
 places(g,x,-y);return [x+' : '+10**y+' = '+decimal(x/10**y),'Dấu phẩy dịch sang trái, chữ số dịch sang hàng nhỏ hơn.'];
});
register("g5-alg-decimals-complete|Mẹo chia nhẩm nhanh thi vào 6",['Số đơn vị',1,6,3],['Chọn 0,5 · 0,25 · 0,2 · 0,125',1,4,2],(g,x,y)=>{
 const d=[2,4,5,8][y-1];for(let j=0;j<x;j++)frac(g,d,d,.2*j);
 return [x+' : '+decimal(1/d)+' = '+x*d,'Mỗi đơn vị tách được '+d+' phần cùng kích thước.'];
});
register("g5-alg-ratio-map|Diện tích thực tế từ bản đồ",['Mẫu số M',1,8,4],['Rộng trên bản đồ',1,4,2],(g,x,y)=>{
 for(let i=0;i<x;i++)for(let j=0;j<x;j++)rectangle(g,i*3,j*y,3,y);
 g.face([O,new V(3),new V(3,y),new V(0,y)],green,.6);
 return ['Diện tích thật = '+3*y*x*x,'Bản đồ 3 × '+y+' ở tỉ lệ 1 ∶ '+x+'. Mỗi chiều gấp '+x+' nên diện tích gấp '+x*x+'.'];
});
function tank(g:Diagram,rates:number[]){
 const total=rates.reduce((s,v)=>s+v,0);let h=0;
 for(const r of rates){
  const v=r/total;
  if(v>0)rectangle(g,0,h,1,v,h?green:blue);
  else rectangle(g,1,h+v,.3,-v,pink);
  h+=v;
 }
 g.edge(new V(-.2,1),new V(1.4,1),amber);
 return f(1/total);
}
const hours:Axis=['Vòi 1 (giờ)',2,6,3],other:Axis=['Vòi 2 (giờ)',2,9,6];
register("g5-alg-work-assumption|Hai vòi cùng chảy vào",hours,other,(g,x,y)=>['Đầy sau '+tank(g,[1/x,1/y])+' giờ','Hai vùng biểu diễn phần bể do mỗi vòi đóng góp đến lúc đầy.']);
register("g5-alg-work-assumption|Một vòi chảy vào (t1), một vòi tháo ra (t2 > t1)",hours,['Tháo hết (giờ)',7,12,9],(g,x,y)=>['Đầy sau '+tank(g,[1/x,-1/y])+' giờ','Phần hồng bị tháo đi. Mực còn lại chạm vạch vàng khi đầy.']);
register("g5-alg-work-assumption|Ba đội cùng làm việc",['Đội 1 (giờ)',2,8,3],['Đội 2 (giờ)',2,9,6],(g,x,y)=>{
 const t=[x,y,4],rate=t.reduce((s,h)=>s+1/h,0);let start=0;
 t.forEach((h,i)=>{const w=8/(rate*h);strip(g,w,0,[blue,green,amber][i],start);start+=w;});
 return ['Hoàn thành sau '+f(1/rate)+' giờ','Đội 3 làm riêng mất 4 giờ. Ba dải biểu diễn phần việc từng đội thực hiện.'];
});
register("imo-geo-complex-barycentric|Giao hai tiếp tuyến tại a, b (Complex)",['Góc của A (°)',0,180,20,5],['Cung AB (°)',20,150,90,5],(g,x,y)=>{
 const A=polar(1,x*rad),B=polar(1,(x+y)*rad),T=polar(1/Math.cos(y*rad/2),(x+y/2)*rad);
 g.circle(O,1);g.point(O,'O');g.point(A,'A');g.point(B,'B');g.point(T,'T');g.edge(O,A);g.edge(O,B);g.edge(A,T,green);g.edge(B,T,green);
 return ['T = '+f(T.x)+(T.y<0?' − ':' + ')+f(Math.abs(T.y))+'i','OT là phân giác. OT = 1/cos(∠AOB/2). Nếu A và B đối nhau thì hai tiếp tuyến song song.'];
});
