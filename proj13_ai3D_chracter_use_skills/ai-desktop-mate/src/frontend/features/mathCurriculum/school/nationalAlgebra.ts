import {V,blue,pink,green,amber,valueText as fmt} from '../diagram';
import {rectangle} from '../sceneKit';
import {contestUnit,type Claim} from './contestUnit';

const ref='Đề HSG quốc gia THPT môn Toán 2024–2025, ngày 2, ';
const board='Trên bảng 3k × 3k đặt 4k viên, mỗi ô nhiều nhất một viên. Mỗi hàng và mỗi cột đều có bi, mỗi viên phải có bạn cùng hàng hoặc cột.';
const small:Claim={
 name:'HSG quốc gia 2025 · 5a · Cấu hình trên bảng 3 × 3',reference:ref+'câu 5a.',
 question:board+' Đếm số cách khi k = 1.',
 tex:'N=3\\times 3=9',method:'Song ánh với một ô trống đặc biệt',
 steps:[
  'Chia bốn viên cho ba hàng không rỗng. Số viên trên các hàng phải là 2, 1, 1 theo một thứ tự. Các cột cũng vậy.',
  'Mỗi viên ở hàng đơn phải thuộc cột có hai viên, nếu không nó đứng một mình cả theo hàng lẫn cột. Hai hàng đơn vì thế lấp đầy cột đôi.',
  'Hai viên còn lại phải ở hàng đôi và hai cột đơn. Giao hàng đôi với cột đôi là ô trống.',
  'Mỗi lựa chọn hàng đôi, cột đôi cho đúng một cách đặt, và cách đó luôn hợp lệ. Có ba lựa chọn độc lập cho mỗi hướng, tổng cộng chín.'
 ],
 demo:[['Hàng đôi',1,3,2],['Cột đôi',1,3,2],(g,x,y)=>{
  for(let r=1;r<=3;r++)for(let c=1;c<=3;c++){
   rectangle(g,c,r,1,1,r===x&&c===y?pink:blue);
   if((r===x)!==(c===y))g.point(new V(c+.5,r+.5),'',amber,2);
  }
  return ['Cấu hình '+(3*(x-1)+y)+' / 9','Giao hàng đôi và cột đôi luôn để trống. Bốn ô có bi tạo thành hai cặp.'];
 }]
};
export function placeMarbles(k:number,marks:number[]){
 const n=3*k,rows=Array.from({length:n},(_,j)=>j),cols=rows.slice(),balls:number[]=[];
 while(rows.length){
  const active=marks.filter(v=>rows.includes(Math.floor(v/n))&&cols.includes(v%n));
  const r=rows.find(a=>active.every(v=>Math.floor(v/n)!==a))!;
  const c=cols.find(b=>active.every(v=>v%n!==b))!;
  const choose=(list:number[],skip:number,priority:number[])=>[...new Set([...priority,...list])].filter(v=>v!==skip).slice(0,2);
  const rs=choose(rows,r,active.slice(0,2).map(v=>Math.floor(v/n)));
  const cs=choose(cols,c,active.slice(2,3).map(v=>v%n));
  for(const a of rs)balls.push(a*n+c);
  for(const b of cs)balls.push(r*n+b);
  for(const a of [r,...rs])rows.splice(rows.indexOf(a),1);
  for(const b of [c,...cs])cols.splice(cols.indexOf(b),1);
 }
 return balls;
}
const general:Claim={
 name:'HSG quốc gia 2025 · 5b · Ngưỡng ô cấm',reference:ref+'câu 5b.',
 question:board+' Tìm N lớn nhất sao cho bất kỳ N ô bị cấm nào cũng vẫn cho phép đặt bi.',
 tex:'N_{max}=3k-1',method:'Quy nạp bằng cách loại ba hàng và ba cột',
 steps:[
  'Cấm trọn một hàng gồm 3k ô thì không thể đặt bi ở hàng đó. Cấm thêm cũng không giúp, nên N ≤ 3k − 1.',
  'Giả sử có nhiều nhất 3k − 1 ô cấm. Có ít nhất một hàng r và một cột c sạch vì mỗi ô cấm chỉ chạm một hàng và một cột.',
  'Chọn thêm hai hàng và hai cột để phủ ít nhất ba ô cấm hoặc toàn bộ nếu số ô cấm nhỏ hơn ba. Chọn hàng qua hai ô cấm đầu và cột qua ô cấm thứ ba. Nếu trùng hoặc thiếu, bổ sung tùy ý, tránh r và c.',
  'Đặt hai viên trên hàng r tại hai cột mới, hai viên trên cột c tại hai hàng mới. Bốn ô đều sạch và mỗi viên có một bạn. Cả ba hàng lẫn ba cột đều đã có bi.',
  'Khi k = 1, ta đã xong. Nếu k > 1, xóa các hàng cột ấy. Bảng còn cạnh 3(k − 1), có nhiều nhất 3(k − 1) − 1 ô cấm. Áp dụng quy nạp và ghép lại, được đủ 4k viên. Hai cận trùng nhau.'
 ],
 demo:[['Tham số k',1,4,3],['Dịch mẫu ô cấm',0,8,2],(g,k,s)=>{
  const n=3*k,marks=Array.from({length:n-1},(_,j)=>(j*(n+2)+s)%(n*n));
  const balls=placeMarbles(k,marks);
  for(let j=0;j<n*n;j++){
   const x=j%n,y=Math.floor(j/n);
   rectangle(g,x,y,1,1,marks.includes(j)?pink:blue);
   if(balls.includes(j))g.point(new V(x+.5,y+.5),'',amber,1.8);
  }
  return [marks.length+' ô cấm · '+balls.length+' viên','Ô hồng bị cấm. Các điểm vàng được thuật toán quy nạp đặt lại khi thay mẫu.'];
 }]
};
export function radicalSum(a:number,b:number,c:number){
 const term=(u:number,v:number,w:number)=>Math.sqrt(3*u**3+4*v*w+v+w);
 return term(a,b,c)+term(b,c,a)+term(c,a,b);
}
const radical:Claim={
 name:'HSG quốc gia 2025 · 6 · Ba căn thức đối xứng',reference:ref+'câu 6.',
 question:'Với a,b,c không âm có tổng bằng 3, chứng minh tổng ba căn thức theo hoán vị vòng của a,b,c ít nhất bằng 9.',
 tex:'\\sum_{cyc}\\sqrt{3a^3+4bc+b+c}\\ge9',method:'Cauchy, tính lồi và Schur bậc ba',
 steps:[
  'Đặt tₐ = 4bc+b+c, Aₐ = 3a²+tₐ, Bₐ = 3a+tₐ. Mỗi Bₐ dương. Dùng Cauchy cho hai vectơ (√(3a³),√tₐ) và (√(3a),√tₐ) được √(3a³+tₐ) ≥ Aₐ/√Bₐ.',
  'Đặt S = ΣAₐ, T = ΣAₐBₐ. Hàm z ↦ 1/√z lồi trên z > 0 vì đạo hàm cấp hai bằng 3/(4z^(5/2)). Jensen với trọng số Aₐ/S cho ΣAₐ/√Bₐ ≥ S√(S/T). Chỉ cần S³ ≥ 81T.',
  'Viết q = ab+bc+ca, r = abc. Dùng Σa² = 9−2q, Σa³ = 27−9q+3r, Σa²b² = q²−6r. Khai triển AₐBₐ = 6a³+7a²+3a+9+(12a²+4a+24)bc+16b²c², được S = 33−2q và T = 261−44q+16q²−30r.',
  'Schur cho 27+9r ≥ 12q. Thật vậy, sắp a ≥ b ≥ c, tổng Σa(a−b)(a−c) bằng (a−b)²(a+b−c)+c(a−c)(b−c) không âm. Khai triển tổng đó chính là 27+9r−12q.',
  'Đặt u = 3−q. Ta có 0 ≤ u ≤ 3 vì 2(9−3q) là tổng ba bình phương hiệu và q ≥ 0. Thế r ≥ 4q/3−3 vào T được T ≤ 243−12u+16u², còn S = 27+2u.',
  'Suy ra S³−81T ≥ u(5346−972u+8u²) ≥ 0. Ngoặc dương trên [0,3] nên dấu bằng đòi hỏi u = 0, tức a=b=c. Thay (1,1,1) cho tổng đúng 9.'
 ],
 demo:[['a',0,3,1,.1],['Phần của b trong 3 − a (%)',0,100,50,5],(g,a,k)=>{
  const b=(3-a)*k/100,c=(3-a)*(100-k)/100;
  const A=new V(0,3*Math.sqrt(3)),B=new V(-3,0),C=new V(3,0);
  const P=A.clone().multiplyScalar(a/3).addScaledVector(B,b/3).addScaledVector(C,c/3);
  g.polygon([A,B,C],'ABC');g.point(new V(0,Math.sqrt(3)),'Min 9',green);
  g.point(P,'('+fmt(a)+', '+fmt(b)+', '+fmt(c)+')',amber,1.4);
  return ['Tổng − 9 = '+fmt(radicalSum(a,b,c)-9),'Ba trọng số xác định điểm trong tam giác. Tâm ứng với a = b = c = 1.'];
 }]
};
export const nationalAlgebra=contestUnit('contest-vmo-algebra',11,'HSG quốc gia 2025 · Câu 5 và 6',false,small,general,radical);
