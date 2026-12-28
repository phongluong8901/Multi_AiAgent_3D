import {V,blue,amber,green} from '../diagram';
import {fixed} from '../sceneKit';
import {study,type Study} from './study';

// Tính tam giác Pascal bằng truy hồi, không dùng biểu thức đóng của các tổng.
export function pascal(n:number){
 const rows:number[][]=[[1]];
 for(let j=1;j<=n;j++)rows.push(Array.from({length:j+1},(_,k)=>(rows[j-1][k]??0)+(rows[j-1][k-1]??0)));
 return rows;
}
const sums:Study[]=[
{
 grade:10,slug:'pascal',title:'Tổng trên tam giác Pascal',level:'advanced',axes:[['Hàng x',4,9,6],fixed],
 given:'Đánh số hàng, cột từ 0. Ô thứ k ở hàng n chứa hệ số C(n,k). Cộng các ô màu vàng.',warning:'Các đường chéo bắt đầu tại hàng có chỉ số bằng chỉ số cột.',
 rules:[
  ['Tổng toàn bộ đến hết hàng x','2^(x+1)-1','Đặt t = 1 trong (1 + t)ⁿ được tổng một hàng là 2ⁿ. Nhân tổng các hàng với 2 rồi trừ tổng cũ.'],
  ['Tổng các ô ở cột 1','x*(x+1)/2','Các giá trị ở cột 1 là 1 đến x. Ghép hai thứ tự xuôi ngược, mỗi cặp bằng x + 1.'],
  ['Tổng các ô ở cột 2','(x+1)*x*(x-1)/6','Chọn ba số trong 0 đến x theo số lớn nhất n. Hai số còn lại có C(n,2) cách, cộng theo n được C(x + 1,3).'],
  ['Tổng các ô ở cột 3','(x+1)*x*(x-1)*(x-2)/24','Phân loại các bộ bốn trong 0 đến x theo số lớn nhất n. Còn C(n,3) cách chọn, nên tổng bằng C(x + 1,4).'],
  ['Tổng cột chẵn tại hàng x','2^(x-1)','Thay t = 1 và −1 vào (1 + t)ˣ rồi cộng. Các cột lẻ triệt tiêu, các cột chẵn được tính hai lần.'],
  ['Tổng hàng x bỏ hai đầu và hai ô kề đầu','2^x-2-2*x','Hai đầu mỗi đầu một đơn vị, hai ô kề có cùng giá trị x. Trừ bốn ô ấy khỏi 2ˣ.']
 ],
 draw(g,x,_y,i){
  pascal(x).forEach((r,j)=>r.forEach((v,k)=>{
   const hit=[true,k===1,k===2,k===3,j===x&&k%2===0,j===x&&k>=2&&k<=x-2][i];
   const p=new V(k-j/2,-j*.82);
   if(j)for(const t of [-.5,.5])if(k+t>=0&&k+t<j)g.path([p,new V(p.x+t,p.y+.82)],blue,.45);
   g.point(p,String(v),hit?amber:blue,hit?1:.46);
  }));
 }
},{
 grade:10,slug:'pairsum',title:'Đếm hai cách với nhị thức',level:'advanced',axes:[['Số phần tử x',4,9,6],fixed],
 given:'Xét mọi tập con của một tập x phần tử. Tại cột k, nhân số tập con C(x,k) với trọng số được hỏi. Hình ghi từng số hạng sau khi nhân.',warning:'Phân biệt chọn có thứ tự, không thứ tự và chọn lặp.',
 rules:[
  ['Tổng với trọng số k','x*2^(x-1)','Đánh dấu một phần tử trong tập con. Chọn nó trước theo x cách rồi tùy chọn x − 1 phần tử còn lại.'],
  ['Tổng với trọng số k(k − 1)','x*(x-1)*2^(x-2)','Đánh dấu hai phần tử khác nhau theo thứ tự. Có x(x − 1) cách rồi tùy chọn phần còn lại.'],
  ['Tổng với trọng số k²','x*(x+1)*2^(x-2)','Tách k² = k(k − 1) + k. Đếm cặp khác nhau và cặp trùng nhau rồi cộng.'],
  ['Tổng với trọng số k³','x^2*(x+3)*2^(x-3)','Tách bộ ba theo số phần tử khác nhau. Dùng k³ = k(k − 1)(k − 2) + 3k(k − 1) + k, chọn các phần tử phân biệt trước rồi tùy chọn phần còn lại.'],
  ['Tổng với trọng số k(x − k)','x*(x-1)*2^(x-2)','Chọn một phần tử bên trong và một phần tử bên ngoài, còn x − 2 phần tử tự do. Đây là cách đếm khác cho cùng tổng k(k − 1).'],
  ['Tổng với trọng số 2ᵏ','3^x','Mỗi phần tử có ba trạng thái là không chọn hoặc được chọn với một trong hai màu. Đếm theo k cho 2ᵏ cách tô.'],
  ['Tổng với trọng số k·2ᵏ','2*x*3^(x-1)','Chọn phần tử đánh dấu theo x cách và màu của nó theo hai cách. Mỗi phần tử còn lại có ba trạng thái.']
 ],
 draw(g,x,_y,i){
  const terms=pascal(x)[x].map((v,k)=>v*[k,k*(k-1),k*k,k**3,k*(x-k),2**k,k*2**k][i]);
  const scale=4/Math.max(...terms);
  terms.forEach((v,k)=>{
   const p=new V(k*1.4,v*scale);
   g.edge(new V(p.x,0),p,green,2);g.point(p,String(v),amber);
   g.point(new V(p.x,-.85),'k='+k,blue,.45);
  });
 }
}];
export const binomialStudies=sums.map(study);
