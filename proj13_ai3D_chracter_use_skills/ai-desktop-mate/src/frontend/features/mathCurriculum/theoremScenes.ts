import {register,fixed,rectangle} from './sceneKit';
import {V,O,green,pink,blue,amber,seq,polar,mix,rad,valueText as fmt,type Diagram} from './diagram';
import {foot,series} from './sceneTools';

// Kiểm tra hữu hạn chỉ là minh họa. Kết luận vô hạn nằm trong phần chứng minh.
export function prime(n:number){
  if(!Number.isInteger(n)||n<2)return false;
  for(let d=2;d*d<=n;d++)if(n%d===0)return false;
  return true;
}
export function gcd(a:number,b:number):number{return b?gcd(b,a%b):Math.abs(a);}
export function squares(n:number){
  const pairs=new Map<number,[number,number]>();
  for(let i=0;i*i<=n;i++)for(let j=0;j<=i&&i*i+j*j<=n;j++)
    pairs.set(i*i+j*j,[i,j]);
  for(const [s,p] of pairs){
    const q=pairs.get(n-s);
    if(q)return [...p,...q].sort((a,b)=>b-a);
  }
  throw new Error('Không tìm thấy biểu diễn bốn bình phương cho '+n);
}
export function excircle(c:number,angle:number){
  const b=5,t=angle*rad/2,B=polar(c,-t),C=polar(b,t),a=B.distanceTo(C);
  const center=new V((b+c)/(4*Math.cos(t)),(b-c)/(4*Math.sin(t)));
  const J=B.clone().multiplyScalar(b).addScaledVector(C,c).divideScalar(b+c-a);
  const r=J.x*Math.sin(t), scale=b*c/(J.lengthSq()-r*r);
  const M=J.clone().multiplyScalar(scale),rho=r*scale;
  return {B,C,J,M,r,rho,center,R:center.length()};
}
register("trans-geometry-dual-inversion|Chuyển đường tròn bàng tiếp A ↔ Mixtilinear",['Độ dài AB',3,7,4,.25],['Góc A (°)',35,85,55,5],(g,c,angle)=>{
  const {B,C,J,M,r,rho,center,R}=excircle(c,angle);
  g.polygon([O,B,C],'ABC');g.circle(center,R);g.circle(J,r,pink);g.circle(M,rho,green);
  g.point(J,'Iₐ',pink);g.point(M,'M',green);g.edge(O,J,amber,.6);
  for(const P of [B,C]){
    const H=foot(J,O,P);g.edge(P,H);g.edge(H,J,pink,.5);g.point(H,'',pink);
  }
  g.point(mix(center,M,R/center.distanceTo(M)),'T');
  return ['Bán kính hỗn tiếp = '+fmt(rho),'Đường tròn bàng tiếp màu hồng biến thành đường tròn xanh tiếp xúc (ABC) tại T. AC = 5.'];
});
register("imo-nt-quadratic-reciprocity|Định lý 4 bình phương Lagrange",['Số n',1,200,31],fixed,(g,n)=>{
  const sides=squares(n);let u=0;
  sides.forEach((v,i)=>{
    const color=[blue,green,amber,pink][i];
    if(v){
      rectangle(g,u,0,v,v,color);
      for(let j=1;j<v;j++){g.path([new V(u+j),new V(u+j,v)],color,.5);g.path([new V(u,j),new V(u+v,j)],color,.5);}
    }
    g.point(new V(u+v/2,-1),v+'²',color);u+=Math.max(v,1)+1;
  });
  return [n+' = '+sides.join('² + ')+'²','Đếm số ô của bốn hình vuông. Số hạng 0 có diện tích bằng 0.'];
});
register("imo-nt-fibonacci-fermat|Định lý Lagrange Tổng bốn Bình phương",['Chuẩn bình phương n',1,120,23],fixed,(g,n)=>{
  const [a,b,c,d]=squares(n),u=Math.hypot(a,b),v=Math.hypot(c,d);
  const A=new V(u),B=new V(u,v);
  g.edge(O,A,green);g.edge(A,B,pink);g.edge(O,B,amber);g.point(O,'O');g.point(A,'U');g.point(B,'V');
  if(u)g.path([O,new V(a*a/u,-a*b/u),A],green);
  if(v)g.path([A,new V(u+c*d/v,c*c/v),B],pink);
  return ['OV² = '+n,'OU² = '+a+'² + '+b+'², UV² = '+c+'² + '+d+'². Ghép hai cặp thành một tam giác vuông. '+(!v?'Ở đây U trùng V.':'')];
});
register("imo-nt-pell-vieta-jumping|Định lý Catalan-Mihăilescu",['Cơ số x của bình phương',2,20,3],['Cơ số y của lập phương',2,8,2],(g,x,y)=>{
  const a=x*x,b=y**3,scale=9/Math.max(a,b);
  for(let i=0;i<x;i++)rectangle(g,i*x*scale,2,x*scale,.85,blue);
  for(let i=0;i<y;i++)rectangle(g,i*y*y*scale,0,y*y*scale,.85,green);
  g.point(new V(a*scale,3),String(a));g.point(new V(b*scale,1),String(b));g.edge(new V(a*scale,1.5),new V(b*scale,1.5),amber);
  return [x+'² − '+y+'³ = '+(a-b),a-b===1?'Đúng cặp lũy thừa liên tiếp 9 và 8.':'Đang khảo sát riêng số mũ 2 và 3. Độ dài hai dải tỉ lệ với hai lũy thừa.'];
});
register("imo-nt-pell-vieta-jumping|Định lý Fermat lớn (Wiles 1995)",['Số mũ n',2,8,3],['Cạnh x, giữ y = 4',1,10,3],(g,n,x)=>{
  const sum=x**n+4**n,z=sum**(1/n),k=Math.floor(z+1e-10);
  const p=(v:number)=>new V((v-k)*6,Math.pow(v/(k+1),n)*4);
  g.path(seq(101,i=>p(k+i/100)),blue);
  g.point(p(k),k+'ⁿ');g.point(p(k+1),(k+1)+'ⁿ');
  const P=new V((z-k)*6,4*sum/(k+1)**n);g.point(P,'Tổng',green);
  g.path([new V(0,P.y),P,new V(P.x)],green);
  return ['z ≈ '+fmt(z),k**n===sum?'Bộ ba Pythagore khi n = 2.':k+'ⁿ < '+x+'ⁿ + 4ⁿ < '+(k+1)+'ⁿ. Chỉ kiểm tra một bộ số.'];
});
register("imo-nt-arithmetic-functions-dirichlet|Định đề Bertrand (Chebyshev)",['Cận n',2,60,14],fixed,(g,n)=>{
  const ps=series(n-1,j=>j+n+1).filter(prime);
  g.edge(new V(n),new V(2*n));
  for(let i=n;i<=2*n;i++){
    const ends=i===n||i===2*n;
    g.point(new V(i),ends||ps.includes(i)?String(i):'',ends?pink:ps.includes(i)?green:blue,ends||ps.includes(i)?1:.4);
  }
  return [ps.length+' số nguyên tố trong ('+n+', '+2*n+')','Hai đầu mút màu hồng bị loại. Các số bên trong là '+ps.join(', ')+'.'];
});
register("imo-nt-arithmetic-functions-dirichlet|Định lý Dirichlet về cấp số cộng",['Số đầu a',1,9,1],['Công sai d',1,12,4],(g,a,d)=>{
  const ns=series(24,i=>a+i*d),c=gcd(a,d);
  ns.forEach((v,i)=>g.point(new V(2*(i%6),-1.55*Math.floor(i/6)),String(v),prime(v)?green:blue,.72));
  return ['ƯCLN = '+c+' · '+ns.filter(prime).length+' số nguyên tố',c===1?'Đọc 24 số đầu theo hàng. Màu xanh lục đánh dấu số nguyên tố.':'Mọi số hạng đều chia hết cho '+c+'. Giả thiết của định lý không thỏa.'];
});

export function normalLimit(g:Diagram,n:number,percent:number):[string,string]{
  const p=percent/100,s=Math.sqrt(n*p*(1-p)),m=n*p;
  const density=(t:number)=>Math.exp(-t*t/2)/Math.sqrt(2*Math.PI);
  g.edge(new V(-4),new V(4),blue,.5);
  let mass=(1-p)**n;
  for(let i=0;i<=n;i++){
    const t=(i-m)/s;
    if(Math.abs(t)<=4)rectangle(g,t-.5/s,0,1/s,mass*s*7,blue);
    mass*=(n-i)/(i+1)*p/(1-p);
  }
  g.path(seq(161,i=>new V(i/20-4,7*density(i/20-4))),amber);
  return ['μ = '+fmt(m)+' · σ = '+fmt(s),'Tổng Bernoulli được chuẩn hóa. Diện tích mỗi cột bằng xác suất tương ứng theo thang mật độ. Đường vàng là mật độ chuẩn trên [−4, 4].'];
}
export function gaussianInverse(g:Diagram,band:number,x:number):[string,string]{
  // Quy tắc Simpson trên nửa dải tần nhờ phổ Gauss thực chẵn.
  const h=band/120;
  const inverse=(t:number)=>{
    let v=0;for(let i=0;i<=120;i++)v+=(i===0||i===120?1:i%2?4:2)*Math.exp(-((h*i)**2)/4)*Math.cos(i*h*t);
    return v*h/(3*Math.sqrt(Math.PI));
  };
  const curve=(fn:(t:number)=>number)=>seq(101,i=>new V((i-50)*.06,3*fn((i-50)*.06)));
  const fn=(t:number)=>Math.exp(-t*t);
  g.edge(new V(-3),new V(3));g.path(curve(fn),green);g.path(curve(inverse),amber);g.point(new V(x,3*inverse(x)),'I');
  return ['Sai số tại t = '+fmt(x)+' · '+fmt(Math.abs(fn(x)-inverse(x))),'Xanh là exp(−t²). Vàng là tích phân ngược của phổ √π exp(−ω²/4) trên dải [−'+band+', '+band+'].'];
}
export function sameArea(g:Diagram,r:number,percent:number):[string,string]{
  // Viên nang gồm một trụ và hai bán cầu. Giữ S = 4πr².
  const a=r*percent/100,h=2*(r*r-a*a)/a;
  const vol=Math.PI*a*a*(h+4*a/3),limit=4*Math.PI*r**3/3;
  for(const sign of [-1,1]){
    for(let j=0;j<7;j++)g.circle(new V(0,sign*(h/2+a*Math.sin(j*Math.PI/14))),a*Math.cos(j*Math.PI/14),green,false);
    for(let j=0;j<12;j++){
      const t=Math.PI*j/6;
      const at=(u:number)=>new V(a*Math.cos(t)*Math.cos(u),sign*(h/2+a*Math.sin(u)),a*Math.sin(t)*Math.cos(u));
      g.path(seq(17,i=>at(i*Math.PI/32)),green);if(sign===1)g.edge(at(0),at(0).multiply(new V(1,-1,1)),green,.45);
    }
  }
  g.circle(O,r,amber);
  return ['V / V cầu = '+fmt(vol/limit),'Viên nang và cầu có cùng diện tích '+fmt(4*Math.PI*r*r)+'. Vành vàng là đường tròn lớn của cầu. Tăng bán kính trụ tới 100% để đạt dấu bằng.'];
}
register('g11-geo-solids-complete|Bất đẳng thức đẳng chu 3D',['Bán kính cầu',1,5,3],['Bán kính trụ (%)',50,100,80,5],sameArea,true);
register('stem-prob-info-theory|Định lý Giới hạn Trung tâm (CLT)',['Số phép thử n',4,100,20,2],['Tỉ lệ thành công (%)',10,90,50,5],normalLimit);
register('stem-calc-fourier-fft|Biến đổi Fourier liên tục (FT & IFT)',['Giới hạn tần số',1,10,4,.5],['Vị trí t',-3,3,1,.1],gaussianInverse);
