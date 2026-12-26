import {register,fixed,rectangle,range,type Axis} from './sceneKit';
import {Diagram,V,O,rad,tau,mix,polar,seq,blue,green,pink,purple,amber,valueText as fmt} from './diagram';
// Các cung có chung đường tròn, nhưng mỗi đại lượng cần một phép chiếu khác.
const deg:Axis=['Góc α (độ)',15,75,35,5];
const trig=['sin','cos','tan','cot'];
const f=[Math.sin,Math.cos,Math.tan,(a:number)=>1/Math.tan(a)];
function unit(g:Diagram){
  g.circle(O,1);
  g.path([new V(-1.2,0),new V(1.2,0)],blue,.58);
  g.path([new V(0,-1.2),new V(0,1.2)],green,.58);
  g.point(O,'O');
}
function project(g:Diagram,t:number,k:number,color:number,label:string){
  const A=polar(1,t),v=f[k](t);
  const B=k===0?new V(A.x,0):k===1?new V(0,A.y):k===2?new V(1,0):new V(0,1);
  const C=k<2?A:k===2?new V(1,v):new V(v,1);
  g.edge(O,A,color);g.edge(B,C,color,1.6);g.face([O,B,C],color,.18);
  if(k>=2){g.path([A,O,C],color);g.point(A,label,color);}
  g.point(C,(k<2?label+' · ':'')+fmt(v),color);
}
const arcs=[
  ["g11-trig-related-arcs|Cung đối (sin)","g11-trig-related-arcs|Cung đối (cos)","g11-trig-related-arcs|Cung đối (tan)","g11-trig-related-arcs|Cung đối (cot)"],
  ["g11-trig-related-arcs|Cung bù (sin)","g11-trig-related-arcs|Cung bù (cos)","g11-trig-related-arcs|Cung bù (tan)","g11-trig-related-arcs|Cung bù (cot)"],
  ["g11-trig-related-arcs|Cung phụ (sin)","g11-trig-related-arcs|Cung phụ (cos)","g11-trig-related-arcs|Cung phụ (tan)","g11-trig-related-arcs|Cung phụ (cot)"],
  ["g11-trig-related-arcs|Hơn kém π (sin)","g11-trig-related-arcs|Hơn kém π (cos)","g11-trig-related-arcs|Hơn kém π (tan)","g11-trig-related-arcs|Hơn kém π (cot)"],
  ["g11-trig-related-arcs|Hơn kém π/2 (sin)","g11-trig-related-arcs|Hơn kém π/2 (cos)","g11-trig-related-arcs|Hơn kém π/2 (tan)","g11-trig-related-arcs|Hơn kém π/2 (cot)"],
];
arcs.forEach((keys,i)=>keys.forEach((key,k)=>register(key,deg,fixed,(g,a)=>{
  const b=[-a,180-a,90-a,180+a,90+a][i],j=i===2||i===4?k^1:k;
  unit(g);project(g,a*rad,j,blue,'A');project(g,b*rad,k,green,'B');
  g.path([polar(1,a*rad),polar(1,b*rad)],amber);
  return [trig[k]+'('+b+'°) = '+fmt(f[k](b*rad))+'   ·   '+trig[j]+'('+a+'°) = '+fmt(f[j](a*rad)),
    'A ứng với α, B ứng với '+b+'°. '+['Đọc tung độ có dấu.','Đọc hoành độ có dấu.','Đọc tung độ trên tiếp tuyến x = 1.','Đọc hoành độ trên tiếp tuyến y = 1.'][k]];
})));
const sums:[string,number,number][]=[
 ["g11-trig-sum-diff|Cos tổng",1,1],["g11-trig-sum-diff|Cos hiệu",1,-1],["g11-trig-sum-diff|Sin tổng",0,1],["g11-trig-sum-diff|Sin hiệu",0,-1],["g11-trig-sum-diff|Tan tổng",2,1],["g11-trig-sum-diff|Tan hiệu",2,-1],["g11-trig-sum-diff|Cot tổng",3,1],["g11-trig-sum-diff|Cot hiệu",3,-1],
];
for(const [key,k,sign] of sums)register(key,['Góc a (độ)',30,55,45,5],['Góc b (độ)',5,25,20,5],(g,a,b)=>{
  const t=a+sign*b;
  unit(g);g.edge(O,polar(1,a*rad),purple);g.point(polar(1,a*rad),'a',purple);
  g.path(seq(51,i=>polar(.64,(a+sign*b*i/50)*rad)),amber);
  project(g,t*rad,k,green,'M');
  const u=f[k](a*rad),v=f[k](b*rad);
  const parts=k===0?[u*Math.cos(b*rad),sign*Math.cos(a*rad)*v]:k===1?[u*v,-sign*Math.sin(a*rad)*Math.sin(b*rad)]:k===2?[u+sign*v,1-sign*u*v]:[u*v-sign,v+sign*u];
  return [trig[k]+'('+t+'°) = '+fmt(f[k](t*rad)),(sign===1?'Quay thêm ':'Quay lùi ')+b+'°. '+(k<2?'Hai số hạng là ':'Tử số và mẫu số lần lượt là ')+fmt(parts[0])+' và '+fmt(parts[1])+'.'];
});
["g11-trig-identities-basic|Liên hệ tan và cos","g11-trig-identities-basic|Liên hệ cot và sin","g11-trig-identities-basic|Tách sin qua tan","g11-trig-identities-basic|Tách cos qua tan"].forEach((key,i)=>register(key,deg,fixed,(g,a)=>{
  const t=a*rad,k=i===1?3:2;
  unit(g);project(g,t,k,blue,'A');
  const h=Math.hypot(1,f[k](t));
  if(i>1)project(g,t,i-2,green,'A');
  return [i<2?'1 + '+trig[k]+'² α = '+fmt(h*h):'|'+trig[i-2]+' α| = '+fmt(Math.abs(f[i-2](t))),
    'Tam giác vuông trên tiếp tuyến có cạnh kề trục dài 1 và cạnh huyền dài '+fmt(h)+'.'];
}));
["g10-trig-triangle-olympiad|Tổng 3 sin trong tam giác","g10-trig-triangle-olympiad|Tổng 3 cos trong tam giác","imo-alg-abel-fuchs-weighted|BĐT lượng giác tổng cosin tam giác","imo-alg-abel-fuchs-weighted|BĐT lượng giác tổng sin tam giác"].forEach((key,i)=>register(key,deg,['Góc β (độ)',30,80,60,5],(g,a,b)=>{
  const c=180-a-b,k=i===0||i===3?0:1;
  const A=new V(-1,0),B=new V(1,0),C=A.clone().add(polar(2*Math.sin(b*rad)/Math.sin(c*rad),a*rad));
  g.polygon([A,B,C]);
  [A,B,C].forEach((p,j)=>g.point(p,[a,b,c][j]+'°',j===2?amber:green));
  if(i>=2)g.point(mix(A,B),'Cận trên',purple);
  if(k===0)g.edge(C,new V(C.x,0),green);
  else g.edge(A,mix(B,C),purple);
  return ['Tổng ba '+trig[k]+' = '+fmt([a,b,c].reduce((s,v)=>s+f[k](v*rad),0)),i<2?'Góc thứ ba phụ thuộc hai góc còn lại.':'Cận trên là '+fmt(k?1.5:1.5*Math.sqrt(3))+'. Thử α = β = 60° để đạt dấu bằng.'];
}));


for(const [key,log] of [["g12-alg-exp-log-advanced|Bất đẳng thức tiếp tuyến hàm mũ",false],["g12-alg-exp-log-advanced|Bất đẳng thức tiếp tuyến logarit",true]] as const){
 register(key,log?['Giá trị x',.1,3,1.6,.1]:['Giá trị x',-2,1.5,.7,.1],fixed,(g,x)=>{
  const fn=log?Math.log:Math.exp,line=(t:number)=>t+(log?-1:1);
  range(g,log?.1:-2,log?3:1.5,fn);range(g,log?.1:-2,log?3:1.5,line,green);
  g.point(new V(log?1:0,log?0:1),'Tiếp điểm');
  g.edge(new V(x,fn(x)),new V(x,line(x)),amber);
  g.point(new V(x,fn(x)),'f(x)',blue);g.point(new V(x,line(x)),'T',green);
  return [(log?'x − 1 − ln x':'eˣ − x − 1')+' = '+fmt(Math.abs(fn(x)-line(x))),'Khoảng cách thẳng đứng bằng 0 đúng tại tiếp điểm.'];
 });
}
["trans-trig-substitution|Thế lượng giác tích phân √(a² - x²)","trans-trig-substitution|Thế lượng giác tích phân √(x² + a²)","trans-trig-substitution|Thế lượng giác tích phân √(x² - a²)"].forEach((key,i)=>register(key,['Hằng số a',1,5,3],deg,(g,a,t)=>{
 const s=t*rad,x=[a*Math.sin(s),a*Math.tan(s),a/Math.cos(s)][i];
 const R=i===0?a:a/Math.cos(s),w=i===0?a*Math.cos(s):a,P=new V(w,0),Q=polar(R,s);
 g.polygon([O,P,Q],'OHP');g.path(seq(25,j=>polar(w/3,s*j/24)),amber);
 g.point(mix(O,Q),i===0?'a':i===1?'√(x²+a²)':'x',purple);
 g.point(mix(P,Q),i===2?'√(x²−a²)':'x',green);g.point(mix(O,P),i?'a':'√(a²−x²)',green);
 return [['x = a sin α','x = a tan α','x = a / cos α'][i]+' = '+fmt(x),'Đọc cạnh tương ứng trong tam giác vuông. Giá trị căn bằng '+fmt([w,R,Q.y][i])+'.'];
}));
register("g12-calc-integration-methods|Tích phân hàm f(x)/(1+e^x)",['Cận a',.5,4,2,.25],['Bậc chẵn 2k · k',0,2,1],(g,a,k)=>{
 const fn=(t:number)=>t**(2*k)/(1+Math.exp(t));
 range(g,-a,a,fn);
 for(let j=0;j<60;j++){
   const t=j*a/60,u=(j+1)*a/60;
   g.face([new V(t,0),new V(t,fn(t)),new V(u,fn(u)),new V(u,0)],green);
   g.face([new V(-t,0),new V(-t,fn(-t)),new V(-u,fn(-u)),new V(-u,0)],purple);
 }
 g.point(new V(-a,0),'−a');g.point(new V(a,0),'a');
 return ['Tổng hai miền = '+fmt(a**(2*k+1)/(2*k+1)),'Chọn f(t) = t mũ '+2*k+'. Ghép hai giá trị tại t và −t cho đúng f(t).'];
});

// Cát tuyến, tiếp tuyến và sai số tuyến tính trên chính hàm đang xét.
type Curve=[string,string,(x:number)=>number,(x:number)=>number];
const derivatives:Curve[]=[
 ["g11-alg-derivative|Quy tắc đạo hàm tích & thương",'x²/(x+1)',x=>x*x/(x+1),x=>x*(x+2)/(x+1)**2],
 ["g11-alg-differential|Định nghĩa vi phân cấp 1",'x²',x=>x*x,x=>2*x],
 ["g11-calc-derivative-rules|Quy tắc Tổng–Hiệu",'x² + sin x',x=>x*x+Math.sin(x),x=>2*x+Math.cos(x)],
 ["g11-calc-derivative-rules|Quy tắc Tích",'x sin x',x=>x*Math.sin(x),x=>Math.sin(x)+x*Math.cos(x)],
 ["g11-calc-derivative-rules|Quy tắc Thương",'sin x / x',x=>Math.sin(x)/x,x=>(x*Math.cos(x)-Math.sin(x))/(x*x)],
 ["g11-calc-derivative-rules|Đạo hàm hàm ngược",'√x, hàm ngược của t² trên t ≥ 0',Math.sqrt,x=>.5/Math.sqrt(x)],
 ["g12-calc-extrema-asymptote|Tiêu chuẩn đơn điệu",'x³ − 3x',x=>x**3-3*x,x=>3*(x*x-1)],
 ["g11-alg-differential|Vi phân cấp hai & sai số Taylor",'eˣ',Math.exp,Math.exp],


];
for(const [key,title,fn,df] of derivatives)register(key,['Tiếp điểm x',.3,1.5,.8,.1],['Bước Δx',.05,.6,.4,.05],(g,x,h)=>{
  const y=fn(x),d=df(x),u=x+h,v=y+h*d,P=new V(x,y),Q=new V(u,fn(u)),T=new V(u,v);
  const line=(a:number)=>y+d*(a-x);
  range(g,.2,2.15,fn);range(g,.2,2.15,line,green);
  g.point(P,'M');g.point(Q,'N',blue);g.point(T,'T',green);g.edge(P,Q,purple);g.edge(Q,T,pink);
  g.path([P,new V(u,y),T],amber);
  const error=fn(u)-v;
  if(key===derivatives[7][0]){
    const approx=v+h*h*y/2;
    range(g,.2,2.15,a=>line(a)+y*(a-x)**2/2,purple);
    return ['Taylor bậc hai · Sai số '+fmt(fn(u)-approx),'Tím là parabol xấp xỉ, xanh ngọc là tiếp tuyến. Đạo hàm cấp hai tại M bằng '+fmt(y)+'.'];
  }
  return ['f′('+fmt(x)+') = '+fmt(d)+'   ·   dy = '+fmt(h*d),
    'f(x) = '+title+'. Xanh ngọc là tiếp tuyến. Tới x + Δx, chênh lệch Δy − dy = '+fmt(error)+'.'];
});
const areas:[string,string,number,number,(t:number)=>number,(t:number)=>number][]=[
 ["g12-calc-antiderivative-table|Nguyên hàm phân thức 1/(ax+b)",'1/(2t+1)',0,2,t=>1/(2*t+1),t=>Math.log(2*t+1)/2],
 ["g12-calc-antiderivative-table|Nguyên hàm 1/(x^2 - a^2)",'1/(t²−1)',1.25,3,t=>1/(t*t-1),t=>.5*Math.log((t-1)/(t+1))],
 ["g12-calc-antiderivative-table|Nguyên hàm 1/√(x^2 ± a^2)",'1/√(t²+1)',0,2,t=>1/Math.hypot(1,t),Math.asinh],

 ["g12-alg-cubic-integral|Định nghĩa tích phân qua tổng Riemann",'t²',0,2,t=>t*t,t=>t**3/3],



];
for(const [key,title,a,b,fn,F] of areas)register(key,['Cận trên',a+.25,b,b,.25],['Số dải n',3,36,12],(g,x,n)=>{
  const w=(x-a)/n;
  let sum=0;
  for(let j=0;j<n;j++){const t=a+j*w,h=fn(t+w/2);sum+=w*h;rectangle(g,t,0,w,h,j%2?blue:green);}
  range(g,a,b,fn,amber);g.point(new V(a,0),'a');g.point(new V(x,fn(x)),'B');
  return ['Tích phân từ '+a+' đến '+fmt(x)+' = '+fmt(F(x)-F(a)),
   'f(t) = '+title+'. Tổng theo trung điểm '+fmt(sum)+'. Sai số tuyệt đối '+fmt(Math.abs(sum-F(x)+F(a)))+'.'];
});
for(const [key,cosine] of [["g12-calc-integration-methods|Công thức Wallis bậc n",false],["trans-calculus-integral-tricks|Công thức Wallis cho lũy thừa sin/cos",true]] as const)register(key,['Số mũ n',1,14,4],fixed,(g,n)=>{
  let I=n%2?1:Math.PI/2;for(let k=n;k>=2;k-=2)I*=(k-1)/k;
  const pts=seq(101,j=>{const t=j*tau/400;return new V(t,(cosine?Math.cos(tau/4-t):Math.sin(t))**n)});
  for(let j=1;j<pts.length;j++)g.face([new V(pts[j-1].x,0),pts[j-1],pts[j],new V(pts[j].x,0)],green);
  g.path(pts);g.point(O,'0');g.point(new V(tau/4,0),'π/2');
  return ['I('+n+') = '+fmt(I),'Diện tích dưới '+(cosine?'cos(π/2 − t)':'sin t')+' mũ '+n+'. Với n ≥ 2, nhân I(n−2) với (n−1)/n.'];
});
for(const [key,fn,text] of [["g11-calc-limits-table|Quy tắc L'Hôpital (0/0 hoặc ∞/∞)",(t:number)=>Math.sin(t)/t,'sin x / x'],["g11-calc-limits-table|Giới hạn hàm mũ",(t:number)=>Math.expm1(t)/t,'(eˣ − 1) / x'],["g11-calc-limits-table|Giới hạn logarit",(t:number)=>Math.log1p(t)/t,'ln(1+x) / x'],["g11-calc-limits-table|Giới hạn 1 - cos x",(t:number)=>(1-Math.cos(t))/(t*t),'(1 − cos x) / x²']] as const){
 register(key,['Khoảng cách tới 0',.01,.75,.4,.01],fixed,(g,h)=>{
   const target=fn(.0001)>.8?1:.5;
   for(const s of [-1,1]){range(g,s*.001,s*.82,fn);g.point(new V(s*h,fn(s*h)),fmt(fn(s*h)),s>0?green:purple);}
   g.circle(new V(0,target),.018,amber);g.path([new V(-.8,target),new V(.8,target)],amber);
   return ['Giới hạn bằng '+target,'Theo dõi '+text+' khi x tiến về 0 từ hai phía. Vòng tròn rỗng là điểm không thuộc miền xác định.'];
 });
}
