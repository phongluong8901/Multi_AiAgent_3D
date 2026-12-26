import {fixed,type Axis} from './sceneKit';
import {V,O,rad,tau,polar,seq,green,purple,amber,valueText as fmt} from './diagram';
import {family,chart,axis,cos,sin,pi,sqrt,series,mark} from './sceneTools';
const t:Axis=['Góc α (độ)',10,80,35,5],u:Axis=['Góc β (độ)',5,70,25,5];
family(["g9-geo-ptolemy|Hệ quả chứng minh công thức cộng sin(a + b)",
  "g11-alg-trig-add|Công thức cộng sin & cos","g11-trig-prod-sum","g11-trig-prod-sum|Tổng tan",
  "g11-trig-prod-sum|Hiệu tan"],t,u,(g,x,y,k)=>{
 const a=x*rad,b=y*rad;
 if(k<3){const p=polar(1,a),q=polar(1,a+b),v=polar(cos(b),a);
 g.circle(O,1);g.edge(O,p);g.edge(O,q,green);g.edge(v,q,purple);
 const w=k===2?polar(1,a-b):k===1?new V(0,q.y):new V(q.x);g.edge(q,w,amber);
 if(k===2)g.edge(O,w,green);
 return [['sin(α+β) = '+fmt(q.y),'cos(α+β) = '+fmt(q.x),'cos α cos β = '+fmt(cos(a)*cos(b))][k],k===2?'Lấy trung bình hai hoành độ ứng với tổng và hiệu.':'Quay bán kính thêm β. Đọc phép chiếu của đầu mút cuối.'];}
 const f=(z:number)=>Math.tan(z),m=k===3?1:-1;
 g.circle(O,1);g.edge(O,new V(1,f(a)));g.edge(O,new V(1,-m*f(b)),green);mark(g,new V(1,f(a)),new V(1,-m*f(b)),'Δ');
 return ['tan α '+(m===1?'+':'−')+' tan β = '+fmt(f(a)+m*f(b)),'Hiệu tung độ có dấu trên tiếp tuyến X = 1.'];
});
family(["g11-alg-trig-circle|Dấu lượng giác ở 4 góc phần tư",
  "g11-trig-identities-basic|Dấu 4 góc phần tư","g11-alg-trig-add|Công thức nhân đôi",
  "g11-trig-double-triple|Nhân đôi cos (theo sin)","g11-alg-trig-add|Công thức hạ bậc cơ bản",
  "g11-trig-double-triple|Nhân đôi cos (theo cos)","g11-trig-double-triple|Nhân ba sin","g11-trig-double-triple|Nhân ba cos","g11-trig-double-triple|Vạn năng cos a",
  "trans-trig-substitution|Thế Weierstrass tổng quát t = tan(x/2)"],['Góc α (độ)',5,355,55,5],fixed,(g,x,_y,k)=>{
 const a=x*rad,p=polar(1,a),n=k<2?1:k<6?2:k<8?3:1,q=polar(1,n*a);
 axis(g,1.25,1.25);g.circle(O,1);g.edge(O,p);g.point(p,'P');
 if(n>1){g.edge(O,q,green);g.point(q,'Q');}
 if(k>=8){g.edge(new V(-1),p,purple);g.edge(O,polar(1,a/2),green);}
 if(k===4)g.edge(O,new V(p.x),green);
 if(k===5)g.edge(q,new V(0,q.y),purple);
 const vert=[0,2,6,9].includes(k);g.edge(q,vert?new V(q.x):new V(0,q.y),amber);
 return [[ 'sin α = '+fmt(p.y),'cos α = '+fmt(p.x),'sin 2α = '+fmt(q.y),'1 − 2sin² α = '+fmt(q.x),'cos² α = '+fmt(p.x*p.x),'2cos² α − 1 = '+fmt(q.x),'sin 3α = '+fmt(q.y),'cos 3α = '+fmt(q.x),'cos α = '+fmt(p.x),'t = tan(α/2) = '+fmt(Math.tan(a/2))][k],
 k>=8?'Hệ số góc của đường qua (−1, 0) và P là t.':n>1?'Góc của Q bằng '+n+' lần góc của P.':'Dấu của hình chiếu thay đổi khi qua trục.'];
});
family(["trans-trig-substitution|Thế x = sin θ cho PT bậc 3 dạng 3x - 4x³","trans-trig-substitution|Thế x = cos θ cho PT bậc 3 dạng 4x³ - 3x"],t,fixed,(g,x,_y,k)=>{
 const f=(t:number)=>k?4*t**3-3*t:3*t-4*t**3,v=k?cos(x*rad):sin(x*rad);
 chart(g,[f,()=>f(v)],-1,1,v,['Đa thức','Mức']);
 return [(k?'cos':'sin')+' 3α = '+fmt(f(v)),'Đặt t = '+(k?'cos':'sin')+' α. Chỉ xét nghiệm trong [−1,1].'];
});
family(["g11-trig-prod-sum|Tổng hợp sin ± cos",
  "g11-trig-equations|PT bậc nhất sin và cos",
  "g11-trig-equations|Điều kiện có nghiệm",
  "g11-trig-equations|PT đối xứng sin + cos",
  "trans-trig-substitution|Chuyển đổi a·sin x + b·cos x về 1 hàm sin","g11-trig-equations|PT phản đối xứng"],['Góc (độ)',0,360,60,5],['Mức c',-6,6,2],(g,x,c,k)=>{
 const a=x*rad,f=(t:number)=>[sin(t)+cos(t),3*sin(t)+4*cos(t),4*sin(t)+3*cos(t),sin(t)+cos(t)+sin(t)*cos(t),2*sin(t)+cos(t),sin(t)-cos(t)+sin(t)*cos(t)][k];
 chart(g,[f,()=>c],0,tau,a,['f','c']);
 const R=[sqrt(2),5,5,0,sqrt(5),0][k];
 return [R?(Math.abs(c)>R?'Vô nghiệm':'Có nghiệm')+' · Biên độ '+fmt(R):'t = '+fmt(sin(a)+(k===3?1:-1)*cos(a)),
 ['sin X + cos X','3sin X + 4cos X','4sin X + 3cos X','t = sin X + cos X, tích bằng (t²−1)/2','2sin X + cos X','t = sin X − cos X, tích bằng (1−t²)/2'][k]+'. Giao điểm với mức c là nghiệm.'];
});
family(["g11-trig-equations|Nghiệm PT sin x = sin α",
  "g11-trig-equations|Giá trị đặc biệt sin","g11-trig-equations|Nghiệm PT cos x = cos α",
  "g11-trig-equations|Giá trị đặc biệt cos"],t,fixed,(g,x,_y,k)=>{
 const a=(k%2?90*Math.floor(x/30):x)*rad,p=polar(1,a),q=polar(1,k<2?pi-a:-a);
 axis(g,1.25,1.25);g.circle(O,1);g.edge(O,p);g.edge(O,q,green);g.edge(p,q,amber);g.point(p,'P');g.point(q,'Q');
 return [(k<2?'sin X = ':'cos X = ')+fmt(k<2?p.y:p.x),k<2?'Các nghiệm cùng tung độ. Cộng bội 2π.':'Các nghiệm cùng hoành độ. Cộng bội 2π.'];
});
family(["trans-trig-substitution|Thế Hyperbolic khi x² - y² = 1",
  "g12-alg-hyperbolic-series|Định nghĩa sinh, cosh, tanh & đẳng thức cơ bản",
  "g12-alg-hyperbolic-series|Công thức cộng & nhân đôi Hyperbolic","g12-alg-hyperbolic-series"],['Tham số t',-1.5,1.5,.7,.1],fixed,(g,x,_y,k)=>{
 const {sinh:s,cosh:c,tanh:h}=Math;
 if(!k){g.path(seq(81,i=>new V(c(i/20-2),s(i/20-2))));g.edge(O,new V(c(x),s(x)));g.point(new V(c(x),s(x)),'M');}
 else chart(g,k===2?[t=>s(t+1),t=>c(2*t)]:k===1?[s,c,h]:[s,c],-1.5,1.5,x,k===2?['sinh(t+1)','cosh(2t)']:['sinh','cosh','tanh']);
 return [k===2?'cosh² t + sinh² t = '+fmt(c(2*x)):'cosh² t − sinh² t = 1','cosh t = '+fmt(c(x))+' · sinh t = '+fmt(s(x))];
});
family(["g12-alg-hyperbolic-series|Chuỗi Fourier Sóng vuông & Tổng hợp Epicycle",
  "stem-calc-fourier-fft|Chuỗi Fourier dạng thực (chu kỳ 2π)",
  "stem-calc-fourier-fft|Chuỗi Fourier dạng phức gọn đẹp",
  ["stem-calc-fourier-fft|Biến đổi Fourier liên tục (FT & IFT)",'x']],['Bậc n',1,9,4],['Vị trí',-3,3,1,.1],(g,n,x,k)=>{
 if(k===3){chart(g,[t=>Math.exp(-t*t),t=>sqrt(pi)*Math.exp(-t*t/4)],-3,3,x,['f','F']);return ['Biến đổi Gauss','Quy ước hạt nhân exp(−iωt), biến đổi của exp(−t²).'];}
 const f=(t:number)=>series(n,i=>k===0?4/pi*sin((2*i+1)*t)/(2*i+1):k===1?cos((i+1)*t)/(i+1)**2:sin((i+1)*t)/(i+1)).reduce((s,v)=>s+v,0);
 chart(g,k?[f]:[f,t=>Math.sign(t)],-pi,pi,x,['S','Dấu']);
 return ['Sₙ = '+fmt(f(x)),['Tổng các họa âm lẻ tiến gần sóng vuông.','Hệ số cos bậc k bằng 1/k².','Ghép hai mũ phức liên hợp để thu sin(kt)/k.'][k]];
});
