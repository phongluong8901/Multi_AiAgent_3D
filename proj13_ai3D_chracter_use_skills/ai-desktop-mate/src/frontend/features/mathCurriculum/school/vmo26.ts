import {V,O,blue,green,amber,pink,mix,valueText as fmt} from '../diagram';
import {fixed,range} from '../sceneKit';
import {intersection,centre} from './internationalFinish';
import {contestUnit,type Claim} from './contestUnit';

const ref='HSG quốc gia 2025–2026 · ';
const rho=2*Math.cos(Math.PI/9);
export const rootAt=(n:number)=>2*(rho/2)**(1/n);
const poly:Claim={
 name:'VMO 2026 · 1a · Đưa về một phương trình cố định',reference:ref+'1a',
 question:'Với n nguyên dương, chứng minh đa thức Pₙ(x)=x³ⁿ−3·4ⁿ⁻¹xⁿ−2³ⁿ⁻³ có duy nhất một nghiệm dương aₙ.',
 tex:'a_n=2\\left(\\cos\\frac{\\pi}{9}\\right)^{1/n}',
 method:'Chuẩn hóa và dùng công thức cos ba lần',
 steps:[
  'Đặt t=xⁿ/2ⁿ⁻¹. Khi x chạy từ 0 đến vô cực, t cũng tăng liên tục từ 0 đến vô cực. Chia Pₙ cho 2³ⁿ⁻³ được h(t)=t³−3t−1.',
  'Trên [0,1], h không vượt h(0)=−1 vì h′=3(t²−1) không dương. Trên (1,+∞), h tăng nghiêm ngặt, h(1)=−3 và h(2)=1.',
  'Nghiệm duy nhất là ρ=2cos(π/9) vì ρ³−3ρ=2cos(π/3)=1. Đổi biến ngược cho công thức aₙ.'
 ],
 demo:[['n',1,16,3],fixed,(g,n)=>{
  g.edge(O,new V(2.2,0));range(g,0,2.1,t=>t**3-3*t-1);g.point(new V(rho,0),'ρ',green);
  g.point(new V(rootAt(n),-.8),'aₙ',amber);
  return ['aₙ = '+fmt(rootAt(n)),'Đồ thị h theo t giữ nguyên. Hoành độ điểm vàng là nghiệm sau khi đổi về x.'];
 }]
};
const series:Claim={
 name:'VMO 2026 · 1b · Hội tụ của tổng sai lệch',reference:ref+'1b',
 question:'Với aₙ là nghiệm dương ở 1a, chứng minh tổng cₙ của (2−aⱼ)/j từ j=1 đến n có giới hạn hữu hạn.',
 tex:'0<\\frac{2-a_j}{j}\\le\\frac{-2\\ln(\\cos(\\pi/9))}{j^2}',
 method:'Chặn bằng một chuỗi hội tụ',
 steps:[
  'Đặt h=−ln(cos(π/9)) dương. Từ 1a suy ra aⱼ=2exp(−h/j).',
  'Đồ thị hàm mũ nằm trên tiếp tuyến tại 0 nên 1−exp(−u) ≤ u. Thế u=h/j cho đánh giá đã nêu.',
  'Với j≥2 ta có 1/j² ≤ 1/(j−1)−1/j. Tổng cₙ tăng và nhỏ hơn 4h nhờ cộng rút gọn nên hội tụ.'
 ],
 demo:[['n',2,24,9],fixed,(g,n)=>{
  let s=0;
  for(let j=1;j<=n;j++){s+=(2-rootAt(j))/j;g.point(new V(j,90*s),j===n?'cₙ':'',green);}
  const h=-Math.log(rho/2);g.edge(new V(1,360*h),new V(n,360*h),pink);
  return ['cₙ = '+fmt(s),'Các tổng riêng tăng dưới đường chặn 4h. Trục đứng phóng đại 90 lần.'];
 }]
};
const ellipse:Claim={
 name:'VMO 2026 · 2 · Điểm gần vệ tinh',reference:ref+'2',
 question:'Tìm C trên elip x²+3y²=17 thuộc mặt phẳng z=0 sao cho khoảng cách từ C đến A=(2,16/√3,8) nhỏ nhất.',
 tex:'C=(1,4/\\sqrt3,0),\\quad AC_{\\min}=\\sqrt{113}',
 method:'Chứng nhận cực tiểu bằng tổng bình phương',
 steps:[
  'C₀=(1,4/√3,0) thỏa ràng buộc vì 1+16=17. Khoảng cách bình phương tới A là 1+48+64=113.',
  'Với mọi C trên elip, cộng x²+3y²−17 bằng 0 vào AC². Hoàn thành bình phương cho AC²=113+2(x−1)²+4(y−4/√3)².',
  'Hai bình phương cùng bằng 0 duy nhất tại C₀. Đơn vị trong đề bằng 6400 km nên khoảng cách nhỏ nhất là 6400√113 km.'
 ],
 demo:[['Góc tham số (°)',0,360,45,5],fixed,(g,t)=>{
  const r=Math.sqrt(17),C=new V(r*Math.cos(t*Math.PI/180),r*Math.sin(t*Math.PI/180)/Math.sqrt(3)),A=new V(2,16/Math.sqrt(3)),K=new V(1,4/Math.sqrt(3));
  g.circle(O,r,blue,true,r/Math.sqrt(3));g.point(A,'A′');g.point(C,'C',amber);g.point(K,'C₀',green);g.edge(A,C,amber);g.edge(A,K,green);
  return ['AC = '+fmt(Math.hypot(A.distanceTo(C),8)),'Mặt phẳng Oxy chỉ hiện hình chiếu A′. Khoảng cách thật tính thêm độ cao 8.'];
 }]
};
const interval:Claim={
 name:'VMO 2026 · 3 · Ước trong khoảng hẹp',reference:ref+'3',
 question:'Với n,a,b nguyên dương và 1<n²<a<b<n²+n+3, hãy tìm mọi ước của ab trong chính khoảng mở (n²,n²+n+3).',
 tex:'d\\mid ab,\\quad n^2<d<n^2+n+3\\iff d\\in\\{a,b\\}',
 method:'Khử bội tại ước đang xét',
 steps:[
  'Hai số a,b thỏa mãn. Nếu có ước d khác, tích (a−d)(b−d) là bội khác 0 của d nên trị tuyệt đối phải ít nhất d.',
  'Nếu n²+2 ≤ d ≤ n²+n+1 thì mỗi khoảng cách đến a,b không quá n. Tích không quá n², vô lý.',
  'Nếu d=n²+n+2, hai khoảng cách nguyên khác nhau có tích tối đa n(n+1)<d.',
  'Nếu d=n²+1, chỉ cặp khoảng cách n và n+1 có thể cho tích lớn hơn n², vì (n−1)(n+1)<n². Nhưng n²+1<n(n+1)<2(n²+1) do n≥2, nên cũng không chia hết.'
 ],
 demo:[['n',2,10,6],['Vị trí a',1,3,2],(g,n,j)=>{
  const a=n*n+j,b=n*n+n+2;
  g.edge(O,new V(n+3,0));
  for(let k=1;k<=n+2;k++){const d=n*n+k;g.point(new V(k,0),String(d),a*b%d?blue:green);}
  return ['a = '+a+' · b = '+b,'Mỗi vạch là một ứng viên. Màu xanh lục đánh dấu các ước thực sự của tích.'];
 }]
};
type Triple=[number,number,number];
export function layers(limit:number){
 const result:Triple[][]=[[[1,1,1]]];
 while(true){
  const next:Triple[]=[];
  for(const [x,y,z] of result[result.length-1]){
   if(x+z<=limit)next.push([y,z,x+z]);
   if(x+y+2*z+1<=limit)next.push([x+z+1,x+y+z+1,x+y+2*z+1]);
  }
  if(!next.length)return result;
  result.push(next);
 }
}
function game(big:boolean):Claim{
 const t=big?129:6,k=big?12:4,part=big?'4b':'4a',tree=layers(t);
 return {
  name:'VMO 2026 · '+part+' · Chạm mốc '+t,reference:ref+part,
  question:'Bắt đầu tại (1,1,1). Mỗi lượt thay (x,y,z) bằng (y,z,x+z) hoặc (x+z+1,x+y+z+1,x+y+2z+1). Tìm số lượt ít nhất để tọa độ cuối là '+t+'.',
  tex:'\\min\\{j:z_j='+t+'\\}='+k,
  method:'Duyệt hữu hạn theo số bước',
  steps:[
   'Cả hai phép đều tăng nghiêm ngặt z. Ở mỗi tầng, từ từng bộ sinh đúng hai bộ theo đề rồi bỏ mọi bộ có z vượt đích. Quy nạp cho thấy không mất bất kỳ đường đi nào có thể tới đích.',
   ...(big?[
    'Để kiểm tra gọn, ghi (số đường còn lại, z lớn nhất) từ tầng 0 đến 6. Lần lượt được (1,1), (2,5), (4,18), (8,59), (15,87), (26,128), (22,85).',
    'Tầng 7 đến 11 lần lượt là (29,125), (9,79), (10,116), (1,60), (1,88). Các cặp được tính bằng quy tắc sinh trên, giữ cả hai nhánh khi cùng hợp lệ. Mọi giá trị lớn nhất đều dưới 129.',
    'Chọn thao tác đầu 12 lần cho dãy tọa độ cuối 1,2,3,4,6,9,13,19,28,41,60,88,129. Bộ cuối là (60,88,129).'
   ]:[
    'Các tầng 0,1,2,3 còn lại lần lượt có tọa độ cuối {1}, {2,5}, {3}, {4}. Không tầng nào chứa 6.',
    'Từ (2,3,4) dùng thao tác đầu được (3,4,6). Ở tầng 4 chỉ còn bộ này, sau đó không thể quay lại 6.'
   ])
  ],
  demo:[['Số bước',0,k,k],fixed,(g,n)=>{
   for(let j=0;j<=n;j++)for(const [, ,z] of tree[j])g.point(new V(j,z*k/t),z===t?String(t):'',z===t?amber:blue,.55);
   g.edge(new V(0,k),new V(k,k),green);
   return ['Tầng '+n+' · z lớn nhất = '+Math.max(...tree[n].map(a=>a[2])),'Mỗi chấm ở tọa độ (lượt, z) sau khi co trục đứng. Đường xanh lục là đích.'];
  }]
 };
}
export const vmoFirst=contestUnit('contest-vmo26-day1',11,'HSG quốc gia 2025–2026 · Ngày 1',false,poly,series,ellipse,interval,game(false),game(true));
export function buildOlympiad(b:number,c:number){
 const A=O,B=new V(b,1),C=new V(c,-1),E=B.clone().multiplyScalar(2),F=C.clone().multiplyScalar(2);
 const I=new V(b+1/b,0),P=new V(c+1/c,0),T=intersection(I,E,P,F),D=intersection(B,I,C,P);
 const J=intersection(T,D,A,I),H=mix(A,D),X=intersection(H,T,B,C);
 const L=intersection(A,T,E,F),U=intersection(A,X,E,F);
 const centers=[centre(T,A,J),centre(T,I,P),centre(T,E,F),centre(T,L,U)];
 const [m,n]=centers,dir=n.clone().sub(m).normalize();
 // Đối xứng T qua đường nối hai tâm để lấy giao điểm còn lại.
 const K=mix(T,m.clone().addScaledVector(dir,T.clone().sub(m).dot(dir)),2);
 return {A,B,C,D,E,F,H,I,J,K,L,P,T,U,centers};
}
function olympiad(second:boolean):Claim{
 const part=second?'5b':'5a';
 return {
  name:'VMO 2026 · '+part+(second?' · Bốn đường tròn':' · Giao hai đường thẳng'),reference:ref+part,
  question:'ABC nhọn, AB<AC. E=2B−A, F=2C−A, M là trung điểm BC. I,P trên AM sao cho IA=IE, PA=PF. T=IE∩PF.'+
   (second?' Gọi O là tâm (ABC), D=BI∩CP, J=TD∩IP, X=OT∩BC, L=AT∩EF, U=AX∩EF. Chứng minh (TAJ), (TIP), (TEF), (TLU) có giao điểm thứ hai.':' Chứng minh A,B,C,T đồng viên.'),
  tex:second?'K\\ne T,\\quad K\\in(TAJ)\\cap(TIP)\\cap(TEF)\\cap(TLU)':'T\\in(ABC)',
  method:'Đặt trục theo trung tuyến và dùng phương tích chuẩn hóa',
  steps:[
   'Chọn A=(0,0), AM là tia ngang dương. Đổi đơn vị và hướng trục đứng để B=(b,1), C=(c,−1). Vì góc A nhọn và AB<AC nên r=bc>1 và 0<b<c. Đặt s=b+c, d=c−b, W=(b²+1)(c²+1), h=b²+c²+2.',
   'Các trung trực cho I=(i,0), P=(j,0), với i=b+1/b, j=c+1/c. Giải hai phương trình đường thẳng IE và PF cho T=(p,q)=(2(r+1)/s,2d/s).',
   'Trung trực AE, AF cắt nhau tại D=(h/s,−d(r−1)/s) vì D·B=|B|², D·C=|C|². Vậy O=D/2. Thế T vào cho |T|²=4W/s²=D·T nên T nằm trên đường tròn đường kính AD.',
   ...(second?[
    'Từ TD vuông góc AT có J=(u,0), u=(p²+q²)/p=2W/[s(r+1)]. Đường EF có phương trình x+dy/2=s nên L=(s²/h)T. Vì U=2X, thế U=D+λ(2T−D) vào EF được λ=(r−1)/(r+1).',
    'Đặt H=x²+y²−ux và G=1−ax−vy với a=(i+j−u)/(ij), v=(1−ap)/q. Khi đó H=0 là (TAJ) và G(T)=0. H+ijG=0 là (TIP) vì trên y=0 nó có hai nghiệm i,j.',
    'Kiểm tra hai đường còn lại bằng cách thế. Tại E=(2b,2) có G(E)=−2c(b²+1)(r−1)/[s(c²+1)(r+1)] và H(E)=4(b²+1)−2bu=−2W G(E)/(r−1). Tại F đổi b với c và đảo trục đứng nên có cùng hệ thức.',
    'Đối với L=kT, k=s²/h, ta có G(L)=1−k và H(L)=k(k−1)|T|². Với U, thế x=2(2r²+b²+c²)/[s(r+1)], y=2d(r−1)/[s(r+1)] vào hH+4WG. Dùng s²=b²+c²+2r và d²=b²+c²−2r, tổng bằng 0.',
    'Suy ra (TEF) và (TLU) lần lượt có phương trình H+2WG/(r−1)=0 và H+4WG/h=0. Mọi giao của H=0 với G=0 thuộc cả bốn đường tròn.',
    'Tại T, định thức (2p−u)v−2qa=−dW/[s²(r+1)] khác 0. Vậy đường G=0 không tiếp xúc đường H=0 ở T, cho giao điểm thứ hai K.'
   ]:[])
  ],
  demo:[['b × 10',10,14,12],['c × 10',17,23,21],(g,x,y)=>{
   const {A,B,C,E,F,H,I,J,K,L,P,T,U,centers}=buildOlympiad(x/10,y/10);
   if(second){
    g.point(T,'T',amber);g.point(K,'K',green);
    centers.forEach((m,j)=>g.circle(m,m.distanceTo(T),[blue,green,pink,amber][j]));
    for(const [n,p] of Object.entries({A,I,J,P,E,F,L,U}))g.point(p,n);
    return ['TK = '+fmt(T.distanceTo(K)),'K là ảnh của T qua đường nối hai tâm đầu. Kiểm tra K trên hai đường tròn còn lại.'];
   }
   g.circle(H,H.length());g.path([E,A,F],green);g.path([I,E],pink);g.path([P,F],amber);g.edge(A,P);
   for(const [n,p] of Object.entries({A,B,C,E,F,I,P,T}))g.point(p,n);
   return ['OT − OA = '+fmt(H.distanceTo(T)-H.length()),'Điểm T được dựng từ hai đường thẳng IE và PF.'];
  }]
 };
}
export const disc=(a:number,b:number,c:number,d:number)=>b*b*c*c-4*a*c**3-4*b**3*d-27*a*a*d*d+18*a*b*c*d;
const cubic:Claim={
 name:'VMO 2026 · 6a · Số nghiệm dương',reference:ref+'6a',
 question:'Đếm nghiệm dương phân biệt của Q(t)=t³−5t²+4t−1.',
 tex:'\\Delta_Q=-23<0,\\quad 4<t_0<5',method:'Biệt thức đa thức bậc ba',
 steps:['Dùng Δ=b²c²−4ac³−4b³d−27a²d²+18abcd cho đa thức at³−bt²+ct−d. Thế (1,5,4,1) được −23.',
 'Biệt thức bằng a⁴ nhân tích bình phương hiệu từng cặp nghiệm. Nếu cả ba thực thì không âm. Vì Δ âm, có một cặp phức liên hợp và đúng một nghiệm thực.',
 'Q(4)=−1 và Q(5)=19. Theo tính liên tục, nghiệm duy nhất này dương.'],
 demo:[['10t',0,50,40],fixed,(g,x)=>{
  const f=(t:number)=>t**3-5*t*t+4*t-1;g.edge(O,new V(5,0));range(g,0,5,t=>f(t)/4);g.point(new V(x/10,f(x/10)/4),'Q',amber);
  return ['Q('+x/10+') = '+fmt(f(x/10)),'Tung độ được chia 4. Quan sát chỗ đổi dấu giữa 4 và 5.'];
 }]
};
const minimum:Claim={
 name:'VMO 2026 · 6b · Cực tiểu tổng hệ số tuyệt đối',reference:ref+'6b',
 question:'Đa thức bậc ba hệ số nguyên có ba nghiệm dương phân biệt và không có nghiệm hữu tỉ. Tìm tổng trị tuyệt đối các hệ số nhỏ nhất.',
 tex:'S_{\\min}=13,\\quad P(t)=t^3-5t^2+6t-1',method:'Chặn hệ số rồi loại hữu hạn',
 steps:['Đổi dấu đa thức nếu cần. Viète cho dạng at³−bt²+ct−d với a,b,c,d nguyên dương. Ba nghiệm dương phân biệt đòi hỏi Δ>0 theo công thức ở 6a.',
 'Gọi ba nghiệm là u,v,w. Khi đó b/a=u+v+w, c/a=uv+vw+wu, d/a=uvw. AM–GM nghiêm ngặt cho b>3(a²d)^(1/3), c>3(ad²)^(1/3).',
 'Nếu a hoặc d ít nhất 2 thì b+c>3(2^(2/3)+2^(1/3))>8,5. Chính xác hơn một hệ số ít nhất 5, hệ số kia ít nhất 4. Nếu a+d=3 thì b+c≥9 và chỉ cặp (5,4) hay (4,5) có thể cho S≤12. Với (a,d)=(2,1) buộc (b,c)=(5,4), Δ=0 nên có nghiệm bội. Đảo hệ số cho trường hợp còn lại. Nếu a+d≥4 thì S≥13.',
 'Còn a=d=1 và S≤12 thì b,c≥4 và b+c≤10. Loại b=c vì có nghiệm 1. Đổi t thành 1/t nếu cần chỉ còn (b,c)=(5,4),(6,4). Biệt thức lần lượt là −23 và −139 nên đều loại.',
 'Đa thức đã nêu đổi dấu trên (0,1), (1,2), (2,4). Nghiệm hữu tỉ nếu có phải là ±1, nhưng cả hai không là nghiệm. Tổng hệ số tuyệt đối là 13.'],
 demo:[['b',4,6,5],['c',4,6,6],(g,b,c)=>{
  const f=(t:number)=>t**3-b*t*t+c*t-1;g.edge(O,new V(4,0));range(g,0,4,t=>f(t)/3);
  for(const t of [0,1,2,4])g.point(new V(t,f(t)/3),String(t),amber);
  return ['S = '+(2+b+c)+' · Δ = '+disc(1,b,c,1),'Họ đa thức có hệ số đầu 1 và hằng số −1. Các điểm biểu diễn P(t)/3.'];
 }]
};
export function canonical(a:number,b:number){return b%a===0||Math.floor(b/a)+b%a>=a;}
const jumps:Claim={
 name:'VMO 2026 · 7a · Phản ví dụ tham lam',reference:ref+'7a',
 question:'Đi đúng m mét bằng các bước 1, 6, 14 mét. Tìm m sao cho ưu tiên bước dài nhất có thể sẽ dùng nhiều bước hơn cần thiết.',
 tex:'18=14+4\\cdot1=3\\cdot6',method:'So sánh hai cách phủ đoạn thẳng',
 steps:['Lấy m=18. Một bước 14 để lại 4, chỉ có thể đi bốn bước đơn vị. Tổng là 5 bước.',
 'Ba bước 6 đến đúng đích, ít hơn 5. Không cần giả định phương án thứ hai tối ưu để bác bỏ chiến lược.'],
 demo:[['Số bước 6',3,7,3],fixed,(g,k)=>{
  const n=6*k;let i=0,j=0;
  while(i<n){const h=n-i>=14?14:n-i>=6?6:1;g.edge(new V(i,0),new V(i+h,0),blue);i+=h;g.point(new V(i,0),String(h));j++;}
  for(let s=1;s<=k;s++){g.edge(new V((s-1)*6,-4),new V(s*6,-4),green);g.point(new V(s*6,-4),'6',green);}
  return ['Tham lam '+j+' bước · Chỉ đi 6 m '+k+' bước','Cả hai quãng đường dài '+n+' m. Thử k=3 để thấy phản ví dụ.'];
 }]
};
const allPairs:Claim={
 name:'VMO 2026 · 7b · Khi nào tham lam luôn tối ưu?',reference:ref+'7b',
 question:'Đi đúng m mét với các bước 1,a,b. Đếm các cặp 1<a<b≤100 sao cho luôn chọn bước dài nhất có thể là tối ưu với mọi m nguyên dương.',
 tex:'b=qa+r,\\quad r=0\\ \\lor\\ q+r\\ge a,\\qquad N=1086',method:'So sánh chi phí khi thay một bước dài',
 steps:['Chỉ dùng 1 và a thì số bước tối ưu là h(t)=⌊t/a⌋+t mod a, do cứ a bước đơn vị thay được bằng một bước a.',
 'Với b=qa+r, 0≤r<a, hiệu h(t+b)−h(t) bằng q+r nếu cộng phần dư không nhớ, bằng q+r+1−a nếu có nhớ. Nếu r=0 hoặc q+r≥a thì hiệu luôn ít nhất 1.',
 'Vì vậy bớt một bước b rồi bù bằng hai loại ngắn không thể giảm chi phí. Lặp lại chứng minh tính tối ưu. Nếu r>0 và q+r<a, chọn m=b+a−r. Tham lam cần 1+a−r bước nhưng chỉ cần q+1 bước a.',
 'Đếm theo a=2,…,99 và q=1,…,⌊100/a⌋. Đặt R=min(a−1,100−qa). Cộng 1 nếu q≥2 cho r=0, rồi cộng max(0,R−max(1,a−q)+1) cho các r dương hợp lệ. Cộng các nhóm cho 1086.'],
 demo:[['a',2,25,6],['Giới hạn b',26,100,100],(g,a,m)=>{
  let count=0;
  for(let b=a+1;b<=m;b++){const ok=canonical(a,b);if(ok)count++;
   g.point(new V(b%10,-Math.floor(b/10)),b===14||b===m?String(b):'',ok?green:pink,.68);}
  return ['Có '+count+' giá trị b phù hợp với a = '+a,'Mỗi hàng gồm một nhóm chục của b, hàng xuống dưới tăng dần. Xanh lục luôn tối ưu, hồng có phản ví dụ.'];
 }]
};
export const vmoSecond=contestUnit('contest-vmo26-day2',11,'HSG quốc gia 2025–2026 · Ngày 2',true,olympiad(false),olympiad(true),cubic,minimum,jumps,allPairs);
