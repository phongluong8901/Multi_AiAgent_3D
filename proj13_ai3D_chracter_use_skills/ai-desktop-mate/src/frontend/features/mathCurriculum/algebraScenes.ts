import {register,rectangle,samples,type Axis} from './sceneKit';
import {V,O,tau,blue,green,purple,amber,valueText as fmt} from './diagram';
import {family,chart,dist,cos,pi,choose,series,compare,mark} from './sceneTools';
const a:Axis=['a',1,5,3],b:Axis=['b',1,4,2];
family(["g8-alg-diff-sq|Tổng bình phương theo hiệu và tích",
  "g8-alg-diff-sq|Bất đẳng thức cơ bản không âm","g8-alg-diff-sq|Dạng hằng đẳng thức BĐT",
  "g8-alg-diff-sq|Liên hệ giữa (a - b)² và (a + b)²","g8-alg-sq-diff|Kỹ thuật tính nhẩm nhanh bằng hiệu hai bình phương"],a,b,(g,x,y,k)=>{
 const d=Math.abs(x-y),u=x+y;
 if(k===4){rectangle(g,0,0,u,d);mark(g,O,new V(u),'a+b');return [x+'² − '+y+'² = '+(x*x-y*y),'Diện tích là trị tuyệt đối của tích. Dấu do a−b quyết định.'];}
 rectangle(g,0,0,u,u);rectangle(g,x,y,d*(y>x?-1:1),d*(x>y?1:-1),green);
 if(k===0||k===2){rectangle(g,0,0,x,y,amber);rectangle(g,x,x,y,y,green);}
 if(k===0)mark(g,O,new V(x),'a');
 if(k===1)g.point(new V(x,y),fmt(d*d));
 if(k===3)g.edge(O,new V(u,u),purple);
 return [k===0?'a²+b² = (a−b)²+2ab = '+(x*x+y*y):k===1?'(a−b)² = '+d*d:'(a+b)² − (a−b)² = '+4*x*y,'Hình vuông bên trong có cạnh |a−b|.'];
});
family(["g8-alg-factoring-7ways|Hằng đẳng thức Sophie Germain (Thi Chuyên)","g8-alg-cube-diff-id|Lập phương một hiệu (Khai triển chuẩn)",
  "g8-alg-cube-diff-id|Dạng rút gọn đặt nhân tử chung",
  "g8-alg-cube-diff-id|Đổi dấu trong lập phương","g8-alg-cube-id|Đẳng thức đặt tổng và tích S = a + b, P = ab","g8-alg-cube-id|Hệ quả khi a + b + c = 0",
  "g8-alg-sum-diff-cubes|Điều kiện dấu bằng HĐT Gauss 3 biến","g8-alg-cube-diff-id|Khai triển bậc 4 mở rộng","g8-alg-cube-diff-id|Rút ra hiệu hai lập phương theo hiệu & tích","g8-alg-factoring-7ways|Phân tích đa thức đối xứng 3 biến"],a,b,(g,x,y,k)=>{
 const plus=k===4||k===7;
 if(k===7){for(let i=0;i<5;i++)for(let j=0;j<=i;j++)g.point(new V(j-i/2,-i),fmt(choose(i,j)*x**j*y**(i-j)),i===4?green:blue);
 return ['(a+b)⁴ = '+(x+y)**4,'Mỗi nút hàng cuối là một hạng tử với hệ số 1, 4, 6, 4, 1.'];}
 if([5,6,9].includes(k)){
  const c=k===5?-x-y:k===6?y:1,f=(t:number)=>x**3+y**3+t**3-3*x*y*t;
  chart(g,[f],-10,6,c,['F']);g.point(new V(0,0),'');
  return ['a³+b³+c³−3abc = '+fmt(f(c)),'c = '+c+'. Hai nghiệm hình học cần xét là tổng bằng 0 hoặc a = b = c.'];
 }
 if(!k){const s=x*x+2*y*y,t=2*x*y;rectangle(g,0,0,s+t,s-t);rectangle(g,0,0,s-t,s-t,green);return ['a⁴ + 4b⁴ = '+(x**4+4*y**4),'Hai cạnh là a² + 2b² cộng và trừ 2ab.'];}
 const d=plus?x+y:x-y,fn=(t:number)=>k===4?t**3+y**3:k===8?t**3-y**3:k===3?(y-t)**3:(t-y)**3;
 const part=(t:number)=>k===4?(t+y)**3:k===8?(t-y)**3:k===2?(t-y)*(t*t+y*y):k===3?(t-y)**3:t**3-y**3;
 chart(g,[fn,part],0,5,x,['Kết quả','So sánh']);
 return ['Kết quả = '+fn(x),['','Trừ thêm 3ab(a−b) từ a³−b³.','Hiệu hai đường là −2ab(a−b).','Đổi thứ tự hiệu làm đổi dấu.','Trừ 3ab(a+b) khỏi lập phương tổng.','','','','Cộng 3ab(a−b) vào lập phương hiệu.'][k]+' Giá trị a±b đang xét là '+d+'.'];
});
family(["g9-alg-engel-titu|BĐT Cộng mẫu số (2 phân thức)",
  "g9-alg-engel-titu|BĐT Cộng mẫu số (n phân thức — Engel / Titu)",
  "g9-alg-engel-titu|Hệ quả cộng nghịch đảo (a_i = 1)",
  "g9-alg-engel-titu|Dấu bằng của Engel / Titu"],a,b,(g,x,y,k)=>{
 const f=(t:number)=>k===2?1/t+1/y:t*t+4/y+(k===1?3:0),r=(t:number)=>k===2?4/(t+y):(t+2+(k===1?3:0))**2/(1+y+(k===1?3:0));
 if(k===3)g.point(new V(2/y,-.35),'Dấu bằng tại a = '+fmt(2/y));
 return compare(g,1,5,x,f,r,['Các cặp (a, b) và (2, y) với b = 1.','Ba phân thức a²/1, 4/b và 9/3.','Hai tử số đều là 1.','Thử a = 2/b để hai tỉ số bằng nhau.'][k]);
});
family(["g9-alg-cauchy-schwarz|BĐT Holder 3 dãy",
  "g9-alg-cauchy-schwarz|Bất đẳng thức Minkowski (2 biến & n biến)",
  "g11-alg-jensen|BĐT Karamata (trội hơn / majorization)",
  "imo-alg-holder-minkowski-muirhead|Bất đẳng thức Hölder (2 dãy)",
  "imo-alg-holder-minkowski-muirhead|Bất đẳng thức Hölder (3 dãy chuẩn IMO)",
  "imo-alg-holder-minkowski-muirhead|Bất đẳng thức Minkowski",
  "imo-alg-holder-minkowski-muirhead|Định lý Muirhead (Trội hóa)",
  "imo-alg-holder-minkowski-muirhead|Bất đẳng thức Karamata (Hàm lồi)",
  "imo-alg-schur-sos-pqr|Kỹ thuật S.O.S (Sum of Squares)",
  ["imo-alg-schur-sos-pqr|Định lý dồn biến U.V.W",'y'],
  "imo-alg-schur-sos-pqr|Bất đẳng thức Vasc (Vasile Cirtoaje)",
  "imo-alg-abel-fuchs-weighted|Bất đẳng thức Karamata-Fuchs (Có trọng số)"],['a',1,4,2,.25],['b',1,4,3,.25],(g,x,y,k)=>{
 if(k===1||k===5){
  const A=new V(x,1),B=new V(x+1,y+1);g.polygon([O,A,B],'OAB');g.edge(O,B,green);
  if(k===5)g.edge(O,new V(1,y),purple);
  return ['OB = '+fmt(B.length())+' ≤ '+fmt(A.length()+dist(A,B)),'Độ dài tổng vectơ không vượt quá tổng độ dài.'];
 }
 if(k===9){
  const abc=(t:number)=>[0,1,2].map(i=>2+cos(t+i*tau/3)),prod=(t:number)=>abc(t).reduce((s,v)=>s*v,1);
  chart(g,[prod],0,pi,x*pi/4,['abc']);
  return ['abc = '+fmt(prod(x*pi/4)),'Tổng và tổng tích từng đôi cố định. Hai đầu cực trị của tích có hai biến bằng nhau.'];
 }
 const f=(t:number)=>[(t**3+1)*(y**3+1)*9,0,t*t+y*y,Math.hypot(t,1)*Math.hypot(1,y),(t**3+1)*(y**3+1)*2,0,t*t+y*y,t**3+y**3,(t-y)**2+(y-1)**2+(1-t)**2,0,(t*t+y*y+1)**2,2*t*t+y*y][k];
 const r=(t:number)=>[(2*t+y)**3,0,(t+y)**2/2,t+y,(t+y)**3,0,2*t*y,(t+y)**3/4,0,0,3*(t**3*y+y**3+t), (2*t+y)**2/3][k];
 return compare(g,1,4,x,f,r,['Ba dãy (a,1), (1,b), (2,1).','','Thay hai số bởi trung bình, xét bình phương.','Hai dãy (a,1) và (1,b), p = q = 2.','Ba dãy (a,1), (1,b), (1,1).','','So sánh số mũ (2,0) với (1,1).','Dùng hàm lập phương trên nửa trục dương.','Tổng bình phương ba hiệu với c = 1.','','Ví dụ tuần hoàn với c = 1.','Trọng số 2 và 1, so với trung bình có trọng số.'][k]);
});
family(["g10-alg-schur|Bất đẳng thức Schur bậc 3 chuẩn",
  "g10-alg-schur|Bất đẳng thức Schur bậc r tổng quát",
  "imo-alg-schur-sos-pqr|Bất đẳng thức Schur bậc 3",
  "imo-alg-schur-sos-pqr|Schur bậc 3 dạng p, q, r",
  "imo-alg-schur-sos-pqr|Schur bậc 4 dạng p, q, r"],a,b,(g,x,y,k)=>{
 const r=k===1?y:k===4?2:1,c=k===1?2:1;
 const f=(t:number)=>t**r*(t-y)*(t-c)+y**r*(y-t)*(y-c)+c**r*(c-t)*(c-y);
 if(k===2)g.point(new V(2*y-2,-.25),'a=b');
 if(k===3)mark(g,O,new V(x+y+1),'p');
 return compare(g,1,5,x,f,()=>0,'Schur với r = '+r+', c = '+c+'. '+(k>=3?'p = '+(x+y+c)+', q = '+(x*y+x*c+y*c)+', abc = '+x*y*c:'Tổng ba số hạng tuần hoàn.'));
});
register("imo-alg-abel-fuchs-weighted",a,b,(g,x,y)=>{
 const p=series(x,t=>(t+1)*(x-t+y));samples(g,p,x-1,1);
 return ['Tổng = '+p.reduce((s,v)=>s+v,0),'aₖ = k, bₖ = a − k + b + 1. Các hiệu liên tiếp của dãy b đều bằng 1.'];
});
register("trans-algebra-ineq-chaining",a,b,(g,x,y)=>{
 const p=[new V(x),new V(0,y),new V(-1)];
 g.polygon(p,'XYZ');p.forEach((v,i)=>mark(g,v,p[(i+1)%3],fmt([x/y,y,1/x][i])));
 return ['abc = 1','Ba tỉ số x/y, y/1 và 1/x triệt tiêu theo vòng.'];
});
