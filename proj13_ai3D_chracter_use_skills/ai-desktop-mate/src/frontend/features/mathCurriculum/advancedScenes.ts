import {register,fixed,samples,type Axis} from './sceneKit';
import {V,O,rad,tau,polar,seq,blue,green,pink,purple,amber,valueText as fmt} from './diagram';
import {family,mark,chart,arc,ring,cos,sin,sqrt,series,graph3} from './sceneTools';
const n:Axis=['Bậc n',3,10,5];
family(["imo-alg-polynomials-roots-unity|Đa thức Chebyshev loại 1",["imo-alg-polynomials-roots-unity|Đa thức chia đường tròn (Cyclotomic)",'y'],
  ["imo-alg-polynomials-roots-unity|Định lý Gauss-Lucas",'y'],"imo-alg-polynomials-roots-unity|Bộ lọc căn đơn vị (Roots of Unity Filter)",
  ["imo-nt-gaussian-integers|Số nguyên Eisenstein Z[ω]",'y']],n,['Góc θ',10,80,40,5],(g,x,y,k)=>{
 if(!k){const f=(z:number)=>cos(x*Math.acos(z));chart(g,[f],-1,1,cos(y*rad),['Tₙ']);return ['Tₙ(cos θ) = '+fmt(cos(x*y*rad)),'Đọc cos(nθ) tại hoành độ cos θ.'];}
 if(k===4){for(let i=-x;i<=x;i++)for(let j=-x;j<=x;j++)g.point(new V(i-j/2,j*sqrt(3)/2),'',i&&j?blue:amber,.5);return ['Lưới Eisenstein','Các điểm a + bω, với ω = exp(2πi/3) và |a|, |b| ≤ n.'];}
 const p=ring(x);g.circle(O,1);
 function gcd(a:number,b:number):number{return b?gcd(b,a%b):a}
 if(k===2)g.polygon(p);
 p.forEach((v,i)=>g.point(v,String(i),k===1&&gcd(x,i)!==1?blue:green));
 if(k===2)g.point(O,'P′ = 0');
 if(k===3){const t=Math.round(y/10);g.path(seq(x,i=>polar(1,i*t*tau/x)),purple);return ['Tổng lũy thừa bậc '+t+' = '+(t%x?0:x),'Tổng các căn đơn vị nâng cùng số mũ.'];}
 return [k===1?'Bậc Φₙ = '+p.filter((_,i)=>gcd(x,i)===1).length:'Đa thức zⁿ − 1','Các căn nguyên thủy tô ngọc ở hình chia đường tròn. Nghiệm đạo hàm nằm trong bao lồi các nghiệm.'];
});
register("trans-nt-lifting-reduction|Chuyển PT bậc 2 hai ẩn → Bước nhảy Viète",n,fixed,(g,x)=>{
 let a=1,b=1;const v=series(x,()=>{const next=3*b-a;a=b;b=next;return b});samples(g,v,x-1,1);
 return ['Nghiệm ('+a+', '+b+')','Phương trình a² + b² + 1 = 3ab. Thay một nghiệm bởi nghiệm còn lại theo Viète.'];
});
family(["stem-calc-multiple-green","stem-calc-multivar-grad|Đổi biến tích phân bội sang tọa độ cực"],['Bán kính R',1,5,2],['Góc (độ)',20,180,90,5],(g,x,y,k)=>{
 for(let i=1;i<=6;i++)arc(g,i*x/6,0,y*rad,green);
 for(let j=0;j<=8;j++)g.path([O,polar(x,j*y*rad/8)]);
 const p=polar(x,y*rad);g.point(p,'P');if(k)g.face([O,...arc(g,x,0,y*rad/8)],amber,.45);
 return ['S = '+fmt(x*x*y*rad/2),'Ô nhỏ theo tọa độ cực có diện tích xấp xỉ r Δr Δθ.'];
});
family([["stem-calc-multivar-grad|Vectơ Gradient (hướng tăng dốc nhất)",'y'],
  "stem-calc-multivar-grad|Đạo hàm theo hướng đơn vị u",
  "stem-calc-multivar-grad|Quy tắc dây chuyền đa biến (Chain Rule)",
  "stem-calc-multivar-grad|Tiêu chuẩn Hessian phân loại cực trị 2 biến",
  ["stem-calc-multivar-grad|Phương pháp Nhân tử Lagrange",'y'],
  "stem-calc-multivar-grad|Quy tắc cập nhật Gradient Descent",
  "stem-calc-multivar-grad|Điều kiện bước học hội tụ (hàm L-trơn)",
  "stem-calc-multivar-grad|Khai triển Taylor bậc 2 đa biến",
  "stem-ai-convex-kkt-backprop|Gradient Descent & Điều kiện hội tụ L-smooth",
  ["stem-ai-convex-kkt-backprop|Softmax + Cross-Entropy Gradient siêu gọn",'y']],['Hoành độ',.25,1.5,1,.25],['Bước hoặc góc',.1,1.2,.4,.1],(g,x,y,k)=>{
 if(k===9){chart(g,[t=>1/(1+Math.exp(-t))-1],-3,3,x,['p−1']);return ['Đạo hàm '+fmt(1/(1+Math.exp(-x))-1),'Softmax hai lớp với logits (x, 0) và nhãn lớp đầu.'];}
 const s=k===3?-1:1,f=(u:number,v:number)=>.5*(u*u+s*2*v*v),point=(u:number,v:number)=>new V(u,f(u,v),v);
 graph3(g,f);const P=point(x,.5);g.point(P,'M');
 if(k===4){g.path(seq(121,i=>point(cos(tau*i/120),sin(tau*i/120))),amber);g.point(point(1,0),'Min');g.point(point(0,1),'Max');return ['Min 0,5 · Max 1','Ràng buộc trên đường tròn đơn vị. Hai gradient cùng phương ở cực trị.'];}
 if(k===2)g.path(seq(33,j=>point(x+j/80*cos(y),.5+j/80*sin(y))),pink);
 if(k===6)g.path(seq(25,j=>point(0,j/12-1)),purple);
 if(k===8)mark(g,O,P,'Sai lệch');
 if(k===5||k===6||k===8){let a=x,b=.5,last=P;for(let j=0;j<5;j++){a*=1-y;b*=1-2*y;const Q=point(a,b);g.edge(last,Q,amber);g.point(Q,j===4?'M₅':'',green);last=Q;}
 return ['f sau 5 bước = '+fmt(f(a,b)),['','Bước η dưới 1 cho hội tụ với L = 2.','','Hàm lồi trơn, so sánh η với 2/L.'][k-5]||'Trừ gradient nhân tốc độ học.'];}
 const u=k===0?x:cos(y),v=k===0?1:sin(y),d=x*u+s*v;
 g.edge(P,new V(x+u*.4,P.y+.4*d,.5+v*.4),amber);
 if(k===7)g.path(seq(41,j=>point(x+j/40,.5)),pink);
 return [k===3?'Hessian có định thức −2':'Độ biến thiên theo hướng = '+fmt(d),['Hướng gradient (x, 1).','Đạo hàm theo vectơ đơn vị.','Đường tham số có vận tốc (cos t, sin t).','Hai độ cong trái dấu tạo điểm yên ngựa.','','','','Với hàm bậc hai, khai triển Taylor cấp hai là chính xác.'][k]];
},true);
