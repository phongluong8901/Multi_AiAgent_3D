import {V,blue,green,amber,pink,seq,valueText as fmt} from '../diagram';
import type {Unit} from './reasoningUnit';

export const numberUnits:Unit[]=[
{
 grade:6,slug:'digitsMod',topic:'number_theory',title:'Dấu hiệu chia hết và phần dư',
 axes:[['Chữ số hàng chục x',1,9,5],['Chữ số hàng đơn vị y',0,9,4]],
 given:'Xét số N có hai chữ số, N = 10x + y. Kí hiệu mod là số dư không âm. Số dư bằng 0 nghĩa là chia hết.',
 warning:'Tổng chữ số giúp kiểm tra 3 và 9. Với 4 cần xét hai chữ số tận cùng.',
 rules:[
  ['Số dư khi chia cho 3','N\\bmod 3=(x+y)\\bmod 3','Tách N = 9x + x + y. Phần 9x chia hết cho 3.',
   'Bớt một bội của 3 không đổi số dư, nên chỉ cần chia tổng x + y cho 3.',(x,y)=>(x+y)%3,(x,y)=>(x+y)+' mod 3'],
  ['Số dư khi chia cho 9','N\\bmod 9=(x+y)\\bmod 9','Mỗi chục gồm một nhóm chín và một đơn vị. x chục cho x nhóm chín và x đơn vị.',
   'Ghép các đơn vị lẻ với y rồi tiếp tục bỏ các nhóm đủ chín. Khi tổng bằng 18, số dư bằng 0.',(x,y)=>(x+y)%9,(x,y)=>(x+y)+' mod 9'],
  ['Số dư khi chia cho 4','N\\bmod 4=(2x+y)\\bmod 4','Tách mỗi chục thành 8 + 2. Phần 8x tạo được 2x nhóm bốn.',
   'Chia 2x + y còn lại thành nhóm bốn. Với số dài hơn, mọi trăm đều là bội của 4 nên chỉ cần hai chữ số cuối.',(x,y)=>(2*x+y)%4,(x,y)=>(2*x+y)+' mod 4'],
  ['Số dư khi chia cho 5','N\\bmod 5=y\\bmod 5','Vì 10x = 5 × 2x, hàng chục không ảnh hưởng phần dư.',
   'Trong các chữ số từ 0 tới 9 chỉ có 0 và 5 chia hết cho 5. Các chữ số khác cho phần dư từ 1 đến 4.',(_,y)=>y%5,(_,y)=>y+' mod 5'],
  ['Số dư khi chia cho 11','N\\bmod 11=(11+y-x)\\bmod 11','Viết N = 11x + y − x. Hiệu y − x có thể âm, nên thêm một nhóm 11.',
   'Vì 11 + y − x dương và vẫn cùng phần dư, chia lại cho 11 để lấy số dư chuẩn. Hai chữ số giống nhau thì N chia hết cho 11.',(x,y)=>(11+y-x)%11,(x,y)=>(11+y-x)+' mod 11']
 ],
 draw(g,x,y,i,v){
  const n=[x+y,x+y,2*x+y,y,11+y-x][i],m=[3,9,4,5,11][i];
  for(let j=0;j<Math.max(m,n);j++){
   const p=new V(j%m,-Math.floor(j/m));
   if(j<n)g.point(p,'',j>=n-v?amber:green,1.7);
   else g.circle(p,.15,blue);
  }
  g.point(new V((m-1)/2,1.15),'Nhóm '+m+' · Dư '+v);
 }
},
{
 grade:10,slug:'discriminant',topic:'equations',title:'Tam thức bậc hai và biên của miền nghiệm',
 axes:[['Hoành độ đỉnh x',1,5,3],['Mức cắt y',-4,6,4]],
 given:'Xét f(t) = t² − 2xt + x² − y. Đặt u = t − x. Mỗi giao với trục ngang ứng với một nghiệm thực phân biệt.',
 warning:'Ở y = 0 có nghiệm kép. Khi hỏi số nghiệm phân biệt chỉ đếm một điểm.',
 rules:[
  ['Số nghiệm phân biệt','n=0\\ (y<0),\\quad n=1\\ (y=0),\\quad n=2\\ (y>0)',
   'Hoàn thành bình phương cho f(t) = (t − x)² − y. Đặt f(t) = 0, ta cần u² = y.',
   'Bình phương không âm. Khi y bằng 0 chỉ có u = 0. Khi y dương có hai giá trị đối nhau là ±√y.',(_,y)=>1+Math.sign(y),(_,y)=>'Số nghiệm của u² = '+y],
  ['Giá trị nhỏ nhất của f','\\min f=-y','Mọi t đều thỏa (t − x)² ≥ 0, do đó f(t) ≥ −y.',
   'Thay t = x thì bình phương bằng 0. Cận dưới đạt được nên đúng là giá trị nhỏ nhất.',(_,y)=>-y,(x)=>'f('+x+')'],
  ['Biệt thức của tam thức','\\Delta=4x^2-4(x^2-y)=4y','Đọc các hệ số a = 1, b = −2x và c = x² − y.',
   'Thay vào b² − 4ac. Hai hạng 4x² triệt tiêu, nên dấu của biệt thức đúng bằng dấu của y.',(_,y)=>4*y,(_,y)=>'4 × ('+y+')'],
  ['Độ dài tập nghiệm f(t) ≤ 0','L=2\\sqrt{\\max(0,y)}','Điều kiện tương đương (t − x)² ≤ y. Với y âm tập rỗng, với y bằng 0 chỉ có một điểm, đều có độ dài 0.',
   'Khi y dương, hai đầu đoạn là x − √y và x + √y. Trừ hai đầu mút được 2√y.',(_,y)=>2*Math.sqrt(Math.max(0,y)),(_,y)=>'2 × √'+Math.max(0,y)]
 ],
 draw(g,x,y,i){
  const p=(t:number,z:number)=>new V(t,z*.5);
  g.edge(p(x-4,0),p(x+4,0));g.path(seq(101,j=>{const u=-3+j*.06;return p(x+u,u*u-y);}),green);
  g.point(p(x,-y),'I('+x+', '+(-y)+')',i===1?amber:green);
  if(y>=0){
   const r=Math.sqrt(y);g.point(p(x-r,0),fmt(x-r),amber);
   if(y>0)g.point(p(x+r,0),fmt(x+r),amber);
   if(i===3)g.edge(p(x-r,0),p(x+r,0),pink,3);
  }
  if(i===2)g.point(p(x,10),'Δ = '+4*y,pink);
 }
},
{
 grade:12,slug:'conditional',topic:'probability',title:'Xác suất có điều kiện từ bảng hai chiều',
 axes:[['Nhóm A có đặc điểm B (x)',1,9,7],['Ngoài A có đặc điểm B (y)',1,9,5]],
 given:'Chọn đều một trong 20 bạn. Mười bạn thuộc A, mười bạn ngoài A. Trong hai nhóm có lần lượt x và y bạn có đặc điểm B.',
 warning:'Mẫu số phụ thuộc vào điều kiện đã biết. P(A|B) và P(B|A) thường khác nhau.',
 rules:[
  ['Xác suất thuộc A khi biết B','P(A\\mid B)=\\frac{x}{x+y}','Khi biết B, chỉ còn x + y bạn có thể được chọn. Các bạn vẫn đồng khả năng trong tập này.',
   'Có đúng x bạn vừa thuộc A vừa thuộc B. Chia số trường hợp thuận lợi cho số còn lại.',(x,y)=>x/(x+y),(x,y)=>'P(A | B) = '+x+' ÷ '+(x+y)],
  ['Xác suất có B khi biết A','P(B\\mid A)=\\frac{x}{10}','Giới hạn việc chọn vào mười bạn thuộc A.',
   'Trong hàng này có x bạn có B. Mẫu số là 10 cho mọi giá trị y.',x=>x/10,x=>'P(B | A) = '+x+' ÷ 10'],
  ['Xác suất thuộc A khi biết không có B','P(A\\mid\\bar B)=\\frac{10-x}{20-x-y}','Có 10 − x bạn thuộc A và không có B, cùng 10 − y bạn ngoài A và không có B.',
   'Cộng hai phần để lấy mẫu. Vì mỗi phần ít nhất là 1, phép chia được xác định.',(x,y)=>(10-x)/(20-x-y),(x,y)=>(10-x)+' ÷ '+(20-x-y)],
  ['Hiệu kiểm tra tính độc lập','P(A\\cap B)-P(A)P(B)=\\frac{x-y}{40}','Trong toàn bộ 20 bạn, giao A và B có x bạn. Xác suất của A bằng 1/2 và xác suất của B bằng (x + y)/20.',
   'Quy đồng x/20 − (x + y)/40. Hiệu bằng 0 đúng khi x = y, tức tỉ lệ B ở hai nhóm bằng nhau.',(x,y)=>(x-y)/40,(x,y)=>(x-y)+' ÷ 40']
 ],
 draw(g,x,y,i){
  [x,y].forEach((n,j)=>{
   for(let k=0;k<10;k++){
    const kept=[k<n,j===0,k>=n,true][i];
    const hit=j===0&&(i===2?k>=n:k<n);
    g.point(new V(k,-j*1.6),'',hit?amber:kept?green:blue,kept?1.6:.45);
   }
   g.point(new V(-1.4,-j*1.6),j?'Ngoài A':'A',green);
   g.edge(new V(n-.5,-j*1.6-.55),new V(n-.5,-j*1.6+.55),pink);
  });
  g.point(new V(3,1.25),'B ở bên trái vạch',pink);
 }
}];
