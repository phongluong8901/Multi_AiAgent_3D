import {register,fixed,samples,type Axis} from './sceneKit';
import {V,seq,green,valueText as fmt} from './diagram';
import {family,chart,cos,sin,pi,sqrt,fact,series} from './sceneTools';
const xAxis:Axis=['Điểm x',.2,2,1.2,.1],n:Axis=['Bậc n',2,10,5];
register("g5-alg-ratio-map|Quy tắc tỉ lệ nghịch (Tổng công không đổi)",n,fixed,(g,x)=>{
 chart(g,[t=>36/t],1,10,x,['Ngày']);
 return [x+' người · '+fmt(36/x)+' ngày','Công việc cần 36 ngày công với năng suất không đổi.'];
});
register("g10-alg-general-functions",xAxis,fixed,(g,x)=>{
 chart(g,[t=>t*t,t=>t**3],-2,2,x,['Chẵn','Lẻ']);
 return ['x² = '+fmt(x*x)+' · x³ = '+fmt(x**3),'So sánh hai điểm cách đều gốc, khác dấu.'];
});
family(["g12-calc-function-graphs-complete|Hàm bậc 3: Điều kiện có 2 cực trị",
  "g12-calc-function-graphs-complete|Hàm bậc 3: Tâm đối xứng (Điểm uốn)",
  "g12-calc-function-graphs-complete|Đường thẳng đi qua 2 điểm cực trị bậc 3",
  "g12-calc-function-graphs-complete|Hàm bậc 3: Đồng biến / Nghịch biến trên ℝ"],['Hệ số p',-4,2,-2,.25],['Hệ số q',-2,2,1,.25],(g,p,q,k)=>{
 const f=(t:number)=>t**3+p*t+q,u=sqrt(Math.max(-p/3,0));
 chart(g,[f,[ (t:number)=>3*t*t+p,(t:number)=>2*q-f(t), (t:number)=>2*p*t/3+q,(t:number)=>Math.sign(3*t*t+p)][k]],-2.2,2.2,k===1?0:u,['f',['Đạo hàm','Đối xứng','Dây','Dấu'][k]]);
 return [[p<0?'Hai cực trị':'Không có cực trị','I(0, '+q+')',p<0?'y = '+fmt(2*p/3)+'x + '+q:'Không có hai cực trị',p>=0?'Đồng biến trên ℝ':'Nghịch biến giữa hai cực trị'][k],'Hàm X³ + pX + q có đạo hàm 3X² + p.'];
});
family(["g11-alg-progression|Tổng CSN lùi vô hạn",
  "g11-calc-limits-table|Tổng cấp số nhân vô hạn",
  "g11-alg-sum-powers-visual|Tổng cấp số nhân lùi vô hạn"],['Công bội q',-.8,.8,.5,.1],n,(g,q,m,k)=>{
 const s=series(m,i=>(1-q**(i+1))/(1-q));
 samples(g,k===1?series(m,i=>q**i):k===2?s.map(t=>1/(1-q)-t):s,m-1,1);
 return ['S∞ = '+fmt(1/(1-q)),['Các tổng riêng.','Số hạng q mũ (n−1).','Sai số có dấu giữa tổng vô hạn và tổng riêng.'][k]+' Sₙ = '+fmt(s[m-1])];
});
family(["g12-alg-exp-log-advanced","g11-alg-exp-log|Logarit của Tích & Thương",
  ["imo-alg-functional-equations",'y'],
  ["imo-alg-functional-equations|PT hàm Cauchy logarit",'y'],"g11-alg-exp-log|Đưa lũy thừa ra ngoài Logarit",
  "g12-alg-exp-log-advanced|Lũy thừa bậc chẵn trong Logarit","g11-alg-exp-log|Công thức Đổi cơ số",
  "g11-alg-exp-log|Quy tắc dây chuyền Logarit","g11-alg-exp-log|Đạo hàm & Nguyên hàm Mũ – Logarit",
  "g12-calc-antiderivative-table|Nguyên hàm a^x",["g11-calc-derivative-rules|Hàm mũ e^x",'y'],
  "g11-calc-derivative-rules|Đạo hàm bậc n hàm mũ/sin",
  "g12-alg-diff-eq|Tăng trưởng Malthus (dân số / vi khuẩn)"],xAxis,['Cơ số a',2,5,3],(g,x,a,k)=>{
 const l=(t:number)=>Math.log(t)/Math.log(a),exp=(t:number)=>a**t;
 const fs=[exp,(t:number)=>l(2*t),(t:number)=>Math.log(t),(t:number)=>Math.log(3*t),(t:number)=>l(t**3),(t:number)=>l(t*t),l,(t:number)=>l(2)*Math.log2(t),exp,(t:number)=>exp(t)/Math.log(a),Math.exp,Math.sin,(t:number)=>a*Math.exp(.5*t)];
 const f=fs[k],h=[()=>a,(t:number)=>l(t),(t:number)=>Math.log(t*t),(t:number)=>Math.log(t),(t:number)=>l(t),(t:number)=>l(t),(t:number)=>Math.log(t),Math.log2, (t:number)=>exp(t)*Math.log(a),exp,()=>1,(t:number)=>sin(t+a*pi/2),()=>a][k];
 chart(g,[f,h],.1,2,x,['f','g'],k===9);
 return ['f('+fmt(x)+') = '+fmt(f(x)),['aˣ = a đúng duy nhất tại x = 1.','logₐ(2x) − logₐ x = logₐ 2.','f(x²) = 2f(x) với f = ln.','ln(3x) = ln 3 + ln x.','logₐ(x³) = 3logₐ x.','logₐ(x²) = 2logₐ |x|, đang xét x > 0.','Chia ln x cho ln a.','logₐ 2 nhân log₂ x.','Đạo hàm g = f ln a.','f là một nguyên hàm của g.','Hàm eˣ trùng với đạo hàm của nó.','Đạo hàm cấp a của sin x dịch pha aπ/2.','Dân số ban đầu a, tốc độ liên tục 0,5.'][k]];
});
register("trans-calculus-integral-tricks|Tích phân Euler ln(sin x)",n,fixed,(g,x)=>{
 const h=pi/(2*x),v=series(x,i=>Math.log(sin((i+.5)*h)));samples(g,v,0,1);
 return ['Tổng trung điểm = '+fmt(h*v.reduce((s,t)=>s+t,0)),'Tránh đầu mút 0. Tích phân ln(sin t) trên (0,π/2] bằng '+fmt(-pi*Math.log(2)/2)+'.'];
});
family(["g11-alg-differential","g11-calc-limits-table","g11-calc-limits-table|Định nghĩa số e",
  "g11-calc-limits-table|Khử dạng 1^∞"],n,fixed,(g,x,_y,k)=>{
 const f=(j:number)=>[2+1/j,sin(1/j)*j,(1+1/j)**j,(1+2/j)**j][k];
 samples(g,series(14,i=>f(i+1)),x-1,1);return ['Giá trị '+fmt(f(x)),['Hệ số góc cát tuyến của t² tại 1, bước 1/n, tiến tới 2.','sin(1/n)/(1/n) tiến tới 1.','(1+1/n)ⁿ tiến tới e.','(1+2/n)ⁿ tiến tới e².'][k]];
});
family(["g11-calc-limits-table|Maclaurin cho e^x",
  "g11-calc-limits-table|Maclaurin cho sin x",
  "g11-calc-limits-table|Maclaurin cho cos x",
  "g11-calc-limits-table|Maclaurin cho ln(1+x)",
  ["g11-calc-limits-table|Xấp xỉ vô cùng bé tương đương",'x'],
  "stem-calc-taylor-maclaurin|Khai triển nhị thức Newton mở rộng (1 + x)^α",
  "stem-calc-taylor-maclaurin|Chuỗi hình học & arctan(x)"],n,['x',-.9,.9,.6,.05],(g,m,x,k)=>{
 const f=[Math.exp,sin,cos,Math.log1p,Math.expm1,(t:number)=>sqrt(1+t),Math.atan][k];
 const p=(t:number)=>series(k===4?1:m,j=>[t**j/fact(j),(-1)**j*t**(2*j+1)/fact(2*j+1),(-1)**j*t**(2*j)/fact(2*j),(-1)**j*t**(j+1)/(j+1),t,series(j,i=>(.5-i)/(i+1)).reduce((s,v)=>s*v,1)*t**j,(-1)**j*t**(2*j+1)/(2*j+1)][k]).reduce((s,v)=>s+v,0);
 chart(g,[f,p],-.95,.95,x,['f','P']);
 return ['Sai số '+fmt(Math.abs(f(x)-p(x))),['exp x','sin x','cos x','ln(1+x)','eˣ − 1 tương đương x khi x gần 0','√(1+x)','arctan x'][k]+' · So sánh với khai triển tại 0.'];
});
family(["g12-calc-antiderivative-table","g12-calc-area-volume-arc","g12-calc-extrema-asymptote|Định lý Rolle",
  "g12-calc-extrema-asymptote|Định lý Lagrange (MVT)","g12-calc-integration-methods|Tích phân từng phần",
  "trans-calculus-integral-tricks|Công thức tích phân từng phần dạng cột (DI Method)"],xAxis,fixed,(g,x,_y,k)=>{
 const f=[(t:number)=>t*t/2,(t:number)=>t*t,(t:number)=>t*(t-x),(t:number)=>t*t,(t:number)=>t*Math.exp(t),(t:number)=>t*t*Math.exp(t)][k];
 const h=[(t:number)=>f(t)+x,(t:number)=>x*t,()=>0,(t:number)=>x*t-x*x/4,Math.exp,(t:number)=>2*t*Math.exp(t)][k];
 chart(g,[f,h],0,x,x/2,['f','g'],k>=4);
 return [[ 'C = '+fmt(x),'S = '+fmt(x**3/6),'f′(x/2) = 0','f′(x/2) = '+fmt(x),'I = '+fmt((x-1)*Math.exp(x)+1),'I = '+fmt((x*x-2*x+2)*Math.exp(x)-2)][k],['Các nguyên hàm của t sai khác hằng số.','Diện tích giữa xt và t².','Hai đầu cùng giá trị.','Tiếp tuyến song song dây nối hai đầu.','Tích phân t·eᵗ từ 0 tới x, trừ tích phân eᵗ khỏi xeˣ.','Hai lần tích phân từng phần cho t²·eᵗ.'][k]];
});
family(["g12-calc-function-graphs-complete|Hàm trùng phương: Tọa độ 3 cực trị (ab < 0)",
  "g12-calc-function-graphs-complete|Trùng phương: Tam giác cực trị vuông cân & đều",
  "g12-calc-function-graphs-complete|Trùng phương: Diện tích tam giác 3 cực trị"],['Hoành độ cực tiểu a',.5,2,1,.1],fixed,(g,a,_y,k)=>{
 const f=(t:number)=>t**4-2*a*a*t*t;
 const extent=1.5*a,top=f(extent),scale=4.5/(top+a**4);
 const left=new V(4/3,-(a**4)*scale),right=new V(20/3,left.y),center=new V(4,0);
 if(k===1){g.edge(left,center,green);g.edge(right,center,green);g.edge(center,new V(4,left.y));}
 if(k===2)g.polygon([left,center,right],'ABC',green);
 chart(g,[f,()=>-(a**4)],-1.5*a,1.5*a,a,['Cực tiểu','Đáy']);
 return [['Ba cực trị tại 0 và ±'+fmt(a),'Tỉ số cao / nửa đáy = '+fmt(a**3),'S = '+fmt(a**5)][k],'Đáy dài 2a, chiều cao a⁴. Tam giác vuông cân khi a = 1.'];
});
family(["g12-calc-function-graphs-complete|Hàm nhất biến: Đạo hàm & Đơn điệu",
  "g12-calc-function-graphs-complete|Hàm nhất biến: Tiệm cận & Tâm đối xứng"],['Hệ số a',-3,3,1],fixed,(g,a,_y,k)=>{
 for(const s of [-1,1])g.path(seq(61,i=>{const v=s*(.45+i/16);return new V(v+1,1+a/v)}));
 if(k){g.edge(new V(1,-5),new V(1,6),green);g.edge(new V(-4,1),new V(6,1),green);}else g.point(new V(2,1+a),'M');
 return [!a?'Hàm hằng trừ điểm khuyết':k?'Tâm (1,1)':a>0?'Nghịch biến từng khoảng':'Đồng biến từng khoảng','f(X) = 1 + a/(X−1), X ≠ 1.'];
});
