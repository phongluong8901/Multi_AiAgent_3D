import {V,O,blue,green,amber,pink,seq,polar,tau,valueText as fmt} from '../diagram';
import {rectangle} from '../sceneKit';
import type {Unit} from './reasoningUnit';

export const extensionUnits:Unit[]=[
{
 grade:6,slug:'sieve',title:'Đếm bội và nguyên lí bù trừ',topic:'number_theory',level:'advanced',
 axes:[['Cận trên x',6,60,30],['Ước lẻ y',3,9,5,2]],
 given:'Xét các số từ 1 đến x, kể cả x. Gọi M(d) là số bội dương của d trong đoạn này. Số y lẻ.',
 warning:'Khi đếm cả hai loại, phải trừ những số thuộc cả hai. Nếu y chẵn, bội chung nhỏ nhất của 2 và y sẽ khác 2y.',
 rules:[
  ['Số bội của y','M(y)=\\lfloor x/y\\rfloor','Viết x = qy + r với 0 ≤ r < y. Khi q = 0 thì chưa có bội dương nào.',
   'Nếu q dương, các bội là y, 2y, …, qy. Bội kế tiếp đã lớn hơn x, nên cần lấy phần nguyên của x/y.',(x,y)=>Math.floor(x/y),(x,y)=>'Phần nguyên của '+x+' ÷ '+y],
  ['Số chia hết cho cả 2 và y','N=M(2y)','Vì y lẻ nên tích ky chẵn đúng khi k chẵn.',
   'Các bội chung chính là bội của 2y. Đếm chúng bằng thương nguyên của x cho 2y.',(x,y)=>Math.floor(x/(2*y)),(x,y)=>'Phần nguyên của '+x+' ÷ '+2*y],
  ['Số chia hết cho 2 hoặc y','N=M(2)+M(y)-M(2y)','Cộng hai số bội riêng sẽ tính hai lần mỗi bội chung, còn các số chỉ thuộc một nhóm được tính một lần.',
   'Trừ đúng một lần số bội chung để mỗi số thỏa ít nhất một điều kiện được tính một lần.',(x,y)=>Math.floor(x/2)+Math.floor(x/y)-Math.floor(x/(2*y)),(x,y)=>Math.floor(x/2)+' + '+Math.floor(x/y)+' − '+Math.floor(x/(2*y))],
  ['Số chỉ chia hết cho đúng một trong hai số','N=M(2)+M(y)-2M(2y)','Tổng M(2) + M(y) đếm mỗi bội chung hai lần.',
   'Lần này phải loại hẳn bội chung nên trừ hai lần số bội của 2y.',(x,y)=>Math.floor(x/2)+Math.floor(x/y)-2*Math.floor(x/(2*y)),(x,y)=>Math.floor(x/2)+' + '+Math.floor(x/y)+' − '+2*Math.floor(x/(2*y))]
 ],
 draw(g,x,y,i){
  for(let n=1;n<=x;n++){
   const a=n%2===0,b=n%y===0,p=new V((n-1)%10,-Math.floor((n-1)/10));
   const hit=[b,a&&b,a||b,a!==b][i];
   g.point(p,String(n),hit?amber:blue,hit?1.1:.42);
   if(a&&b)g.circle(p,.4,green);
  }
 }
},
{
 grade:8,slug:'squares',title:'Cực trị bằng tổng bình phương',topic:'inequalities',level:'advanced',
 axes:[['Chiều dài x',1,10,7],['Chiều rộng y',1,10,3]],
 given:'Xét các hình chữ nhật có cùng chu vi 2(x + y) với hình đang quan sát. Các cạnh là số thực dương.',
 warning:'Khi tìm cực trị, phải chỉ ra một hình có chu vi yêu cầu đạt được cận.',
 rules:[
  ['Diện tích lớn nhất','S_{max}=\\frac{(x+y)^2}{4}','Gọi u,v là hai cạnh bất kỳ thỏa u + v = x + y. Từ (u − v)² ≥ 0 suy ra 4uv ≤ (u + v)².',
   'Chọn u = v = (x + y)/2. Hình vuông này có đúng chu vi và đạt cận nên đó là giá trị lớn nhất.',(x,y)=>(x+y)**2/4,(x,y)=>(x+y)+'² ÷ 4'],
  ['Diện tích còn thiếu so với hình tối ưu','S_{max}-xy=\\frac{(x-y)^2}{4}','Lấy diện tích hình vuông cạnh (x + y)/2 trừ diện tích xy.',
   'Quy về mẫu 4. Tử là x² + 2xy + y² − 4xy, bằng (x − y)². Phần thiếu biến mất đúng khi hai cạnh bằng nhau.',(x,y)=>(x-y)**2/4,(x,y)=>Math.abs(x-y)+'² ÷ 4'],
  ['Độ dài đường chéo nhỏ nhất','d_{min}=\\frac{x+y}{\\sqrt{2}}','Với hai cạnh u, v, Pythagore cho d² = u² + v². Khi đó 2d² = (u + v)² + (u − v)².',
   'Bỏ bình phương không âm thứ hai, lấy căn dương. Cận đạt tại cùng hình vuông có hai cạnh bằng nhau.',(x,y)=>(x+y)/Math.SQRT2,(x,y)=>(x+y)+' ÷ √2']
 ],
 draw(g,x,y,i){
  const a=(x+y)/2;
  rectangle(g,0,0,x,y,blue);rectangle(g,x+1,0,a,a,green);
  g.point(new V(x/2,-.75),'S = '+x*y,blue);g.point(new V(x+1+a/2,-.75),'S = '+fmt(a*a),green);
  if(i===1&&x!==y){const d=Math.abs(x-y)/2;rectangle(g,x+1,0,d,d,amber);}
  if(i===2){g.edge(O,new V(x,y),pink,2);g.edge(new V(x+1,0),new V(x+1+a,a),amber,2);}
 }
},
{
 grade:9,slug:'chordPower',title:'Hai dây cắt nhau và phương tích có dấu',topic:'circle',level:'advanced',geometry:true,
 axes:[['Bán kính x',5,9,6],['Khoảng cách OP = y',1,4,2]],
 given:'P nằm trong đường tròn tâm O. Đường kính AB đi qua P theo thứ tự A,O,P,B. Dây CD đi qua P và tạo góc 60° với AB.',
 warning:'Tích độ dài hai đoạn dây qua P là số dương, phương tích có dấu của điểm trong đường tròn lại âm.',
 rules:[
  ['Tích PC nhân PD','PC\\cdot PD=x^2-y^2','Hai tam giác APC và DPB đồng dạng vì góc ở P đối đỉnh và góc PAC bằng góc PDB cùng chắn cung BC.',
   'Từ PA/PD = PC/PB, suy ra PC·PD = PA·PB = (x + y)(x − y).', (x,y)=>x*x-y*y,(x,y)=>(x+y)+' × '+(x-y)],
  ['Phương tích có dấu của P','\\Pi(P)=y^2-x^2','Định hướng đường kính từ A đến B. Tọa độ có hướng của A so với P là −(x + y), của B là x − y.',
   'Tích có hướng bằng −(x + y)(x − y), tức OP² − R². Đổi hướng đổi dấu cả hai thừa số nên tích giữ nguyên.',(x,y)=>y*y-x*x,(x,y)=>y+'² − '+x+'²'],
  ['Độ dài dây CD','CD=\\sqrt{4x^2-3y^2}','Gọi H là hình chiếu của O lên CD. Khoảng cách OH bằng OP sin 60° = √3 y/2.',
   'Đường vuông góc từ tâm chia đôi dây vì hai tam giác vuông có cạnh huyền bằng nhau và cạnh chung OH. Từ HC² = x² − OH², nhân đôi HC để được CD.',(x,y)=>Math.sqrt(4*x*x-3*y*y),(x,y)=>'√('+4*x*x+' − '+3*y*y+')']
 ],
 draw(g,x,y,i){
  const p=new V(y,0),a=new V(-x,0),b=new V(x,0),e=polar(1,Math.PI/3);
  const h=p.clone().addScaledVector(e,-y/2),t=Math.sqrt(x*x-h.lengthSq());
  const c=h.clone().addScaledVector(e,t),d=h.clone().addScaledVector(e,-t);
  g.circle(O,x);g.edge(a,b,i===1?amber:blue);g.edge(c,d,i===2?amber:green);
  if(i===0){g.face([a,p,c],green);g.face([d,p,b],amber);g.edge(a,c);g.edge(d,b);}
  if(i===2){g.edge(O,h,pink);g.edge(O,c,pink);g.point(h,'H');}
  for(const [n,v] of Object.entries({A:a,B:b,C:c,D:d,P:p,O}))g.point(v,n);
 }
},
{
 grade:10,slug:'pairsCircle',title:'Đếm bắt tay bằng đồ thị',topic:'olympiad_imo',level:'olympiad',
 axes:[['Số người x',5,10,7],['Số người trong nhóm đặc biệt y',2,4,3]],
 given:'Có x người. Mỗi cặp bắt tay một lần, trừ hai người cùng thuộc nhóm y người đã quen nhau.',
 warning:'Tổng số lượt tham gia bắt tay gấp đôi số cái bắt tay vì mỗi cạnh có hai đầu.',
 rules:[
  ['Số cái bắt tay','E=\\frac{x(x-1)-y(y-1)}{2}','Chọn một cặp có thứ tự trong x người theo x(x − 1) cách, bỏ y(y − 1) cặp trong nhóm quen.',
   'Đổi thứ tự hai người không đổi cái bắt tay. Mỗi cặp được tính đúng hai lần, nên chia đôi.',(x,y)=>(x*(x-1)-y*(y-1))/2,(x,y)=>'('+x*(x-1)+' − '+y*(y-1)+') ÷ 2'],
  ['Số cái bắt tay nối trong với ngoài nhóm','E_1=y(x-y)','Chọn người trong nhóm trước theo y cách, rồi chọn người ngoài theo x − y cách.',
   'Hai vai trò đã phân biệt nên mỗi cái bắt tay qua ranh giới được đếm đúng một lần.',(x,y)=>y*(x-y),(x,y)=>y+' × '+(x-y)],
  ['Số bộ ba đôi một có bắt tay','T=\\frac{(x-y)(x-y-1)(x+2y-2)}{6}','Một bộ ba hợp lệ chứa tối đa một người thuộc nhóm quen. Đặt n = x − y. Không có người quen cho n(n−1)(n−2)/6 bộ.',
   'Đúng một người quen cho yn(n−1)/2 bộ. Cộng hai số, đặt n(n−1)/6 ra ngoài và thay n = x − y.',(x,y)=>(x-y)*(x-y-1)*(x+2*y-2)/6,(x,y)=>(x-y)+' × '+(x-y-1)+' × '+(x+2*y-2)+' ÷ 6']
 ],
 draw(g,x,y,i){
  const pts=seq(x,k=>polar(3,k*tau/x));
  for(let j=0;j<x;j++){
   for(let k=j+1;k<x;k++)if(k>=y)g.path([pts[j],pts[k]],i===1&&j<y?amber:blue,i===0?.9:.5);
   g.point(pts[j],String(j+1),j<y?pink:green);
  }
  if(i===2&&x-y>=2)g.polygon([pts[0],pts[y],pts[y+1]],'',amber);
 }
},
{
 grade:11,slug:'telescope',title:'Tổng rút gọn có bước nhảy',topic:'olympiad_imo',level:'olympiad',
 axes:[['Số hạng x',3,12,6],['Điểm đầu y',1,5,2]],
 given:'Chỉ số k chạy qua x số nguyên liên tiếp từ y đến y+x−1. Mọi mẫu số đều dương.',
 warning:'Sau khi dịch chỉ số cần giữ đủ các hạng ở hai đầu, đặc biệt khi bước nhảy bằng hai.',
 rules:[
  ['Tổng của 1/[k(k+2)]','S=\\frac12(\\frac1y+\\frac1{y+1}-\\frac1{y+x}-\\frac1{y+x+1})','Viết 2/[k(k+2)] = 1/k − 1/(k+2). Khi cộng, dãy các hạng trừ bắt đầu muộn hai vị trí.',
   'Các mẫu từ y+2 tới y+x−1 xuất hiện một lần với mỗi dấu. Giữ hai số đầu, trừ hai số cuối rồi chia đôi.',(x,y)=>(1/y+1/(y+1)-1/(y+x)-1/(y+x+1))/2],
  ['Tổng của 1/[k(k+1)(k+2)]','T=\\frac12(\\frac1{y(y+1)}-\\frac1{(y+x)(y+x+1)})','Lấy 1/[k(k+1)] trừ 1/[(k+1)(k+2)]. Quy đồng cho tử số k+2−k = 2.',
   'Mỗi hiệu triệt tiêu với hạng kế bên. Đầu trái giữ cặp y,y+1 và đầu phải giữ cặp y+x,y+x+1 với dấu trừ. Chia hai.',(x,y)=>(1/(y*(y+1))-1/((y+x)*(y+x+1)))/2],
  ['Tổng của (2k+1)/[k²(k+1)²]','U=\\frac1{y^2}-\\frac1{(y+x)^2}','Tử 2k + 1 là hiệu (k + 1)² − k². Chia cho mẫu được 1/k² − 1/(k + 1)².',
   'Cộng từ k = y đến k = y+x−1. Mọi phân số ở giữa đều xuất hiện hai lần trái dấu nên tổng chỉ còn hai hạng biên.',(x,y)=>1/y**2-1/(y+x)**2]
 ],
 draw(g,x,y,i){
  const d=i?1:2;
  const label=(k:number)=>i===0?'1/'+k:i===1?'1/'+(k*(k+1)):'1/'+(k*k);
  for(let j=0;j<x;j++){
   const p=new V(1.6*j,1),q=new V(1.6*(j+d),-1);
   g.point(p,label(y+j),j<d?amber:green);
   g.point(q,'−'+label(y+j+d),j>=x-d?pink:green);
   if(j>=d)g.edge(p,new V(p.x,-1),blue);
  }
 }
},
{
 grade:12,slug:'section',title:'Lát cắt mặt cầu theo tọa độ',geometry:true,topic:'space_3d',
 axes:[['Bán kính R (x)',5,10,6],['Cao độ h (y)',1,4,3]],
 given:'Mặt cầu tâm O(0,0,0) bán kính R = x. Mặt phẳng z = h = y cắt mặt cầu. Hình chiếu qua trục Oz cho thấy nửa đường kính của lát cắt.',
 warning:'Bán kính lát cắt khác bán kính cầu. Các công thức dưới đây áp dụng khi 0 < h < R.',
 rules:[
  ['Diện tích đĩa cắt','S=\\pi(R^2-h^2)','Ở cao độ h, tọa độ (u,v,h) trên mặt cầu thỏa u² + v² = R² − h².',
   'Đây là đường tròn có bình phương bán kính R² − h². Nhân với π cho diện tích đĩa.',(x,y)=>Math.PI*(x*x-y*y),(x,y)=>'π × '+(x*x-y*y)],
  ['Thể tích chỏm phía trên','V=\\frac{\\pi}{3}(R-h)^2(2R+h)','Tại cao độ t, diện tích mặt cắt là π(R² − t²). Tích phân từ h đến R cho π[R²t − t³/3] ở hai đầu.',
   'Rút gọn được π(2R³ − 3R²h + h³)/3. Phân tích đa thức thành (R − h)²(2R + h).',(x,y)=>Math.PI*(x-y)**2*(2*x+y)/3,(x,y)=>'π × '+(x-y)**2+' × '+(2*x+y)+' ÷ 3'],
  ['Thể tích vùng giữa hai mặt phẳng z = ±h','V=2\\pi h(R^2-h^2/3)','Diện tích lát cắt là hàm chẵn của cao độ nên hai nửa trên và dưới có cùng thể tích.',
   'Lấy hai lần tích phân π(R² − t²) từ 0 đến h rồi đặt 2πh làm nhân tử chung.',(x,y)=>2*Math.PI*y*(x*x-y*y/3),(x,y)=>'2π × '+y+' × ('+x*x+' − '+y*y+' ÷ 3)']
 ],
 draw(g,x,y,i){
  g.circle(O,x);g.edge(new V(0,-x),new V(0,x),blue);
  const z=(v:number)=>Math.sqrt(Math.max(0,x*x-v*v));
  if(i){
   const lo=i===1?y:-y,hi=i===1?x:y;
   for(let j=0;j<21;j++){const t=lo+j*(hi-lo)/20;g.path([new V(-z(t),t),new V(z(t),t)],green);}
  }
  const a=new V(z(y),y),h=new V(0,y);
  g.edge(O,a,amber);g.edge(h,a,pink,2);g.point(h,'H');g.point(a,'A');g.point(O,'O');
  if(i===0)g.circle(h,z(y),green,true,z(y)*.16);
  if(i===2)g.edge(new V(-z(y),-y),new V(z(y),-y),pink);
 }
}];
