import {rectangle,type Axis} from './sceneKit';
import {V,O,rad,tau,polar,seq,green,purple,amber,valueText as fmt} from './diagram';
import {family,chart,axis,arc,join,dist,cos,sin,pi,sqrt,frac,mark} from './sceneTools';
const a:Axis=['Hệ số a',1,4,2],b:Axis=['Hệ số b',1,5,3];
family(["g11-geo-transformations|Phép Quay Q(O, 90°)","g11-geo-transformations|Biến đổi diện tích bởi ma trận A",
  "g11-geo-transformations|Phép Dời hình bảo toàn khoảng cách",
  "g12-alg-matrix-det|Định thức cấp 2",
  "g12-alg-matrix-det|Ma trận khả nghịch & Nghịch đảo",
  "g12-alg-matrix-det|Tính nhân của Định thức",
  "g12-alg-matrix-det|Định lý Cayley–Hamilton",
  "stem-prob-markov-chains|Ma trận chuyển hàng (Row-Stochastic)"],a,b,(g,x,y,k)=>{
 const p=new V(x,y),q=new V(-y,x),d=x*y-1;
 if(!k||k===2){
 g.edge(O,p);g.edge(O,q,green);g.point(p,'M');g.point(q,'M′');g.circle(O,p.length());
 if(k)g.polygon([O,p,q],'OMN');else arc(g,p.length(),Math.atan2(y,x),Math.atan2(y,x)+pi/2,amber);
 return ['M′ = ('+(-y)+', '+x+')','Quay 90° ngược chiều kim đồng hồ giữ độ dài '+fmt(p.length())+'.'];
 }
 if(k===7){frac(g,x,x+y,0);frac(g,y,x+y,.3);return ['Tổng mỗi hàng = 1','Hai hàng hoán đổi xác suất '+fmt(x/(x+y))+' và '+fmt(y/(x+y))+'.'];}
 const A=new V(x,1),B=new V(1,y);
 g.polygon([O,A,join(A,B),B],'OACB');g.edge(O,A,amber);g.edge(O,B,green);
 if(k===4)mark(g,O,A,'A⁻¹u → e₁');
 if(k===1||k===4)rectangle(g,0,0,1,1,green);
 if(k===5)g.polygon([O,A.clone().multiplyScalar(2),join(A.clone().multiplyScalar(2),B),B],'',green);
 if(k===6)mark(g,O,join(A.clone().multiplyScalar(x),B),'A²e₁');
 return [['','Diện tích = '+d,'','det A = '+d,d?'det A⁻¹ = '+fmt(1/d):'Không khả nghịch','det(AB) = '+2*d,'A² − '+(x+y)+'A + '+d+'I = 0'][k],'Ma trận có hai cột (a,1) và (1,b). '+(k===5?'B nhân đôi trục thứ nhất.':'Định thức bằng ab−1.')];
});
family(["g12-alg-matrix-det|Phương trình đặc trưng Trị riêng λ",
  "stem-linalg-eigen-svd|Phương trình trị riêng – vectơ riêng",
  "stem-linalg-eigen-svd|Hệ thức Vi-ét cho trị riêng (Vết & Định thức)",
  ["stem-linalg-eigen-svd|Định lý Hạng – Số chiều (Rank–Nullity)",'y'],
  "stem-linalg-eigen-svd|Chéo hóa ma trận & Lũy thừa bậc k",
  "stem-linalg-eigen-svd|Định lý Cayley – Hamilton",
  "stem-linalg-eigen-svd|Định lý Phổ cho Ma trận Đối xứng",
  "stem-linalg-eigen-svd|Phân tích Giá trị suy biến (SVD)",
  "stem-linalg-eigen-svd|Chuẩn vectơ L₁, L₂, L∞ trong Machine Learning",
  "stem-linalg-eigen-svd|Định thức là hệ số phóng đại diện tích / thể tích"],a,b,(g,x,y,k)=>{
 const u=polar(1,pi/4),v=polar(1,3*pi/4);
 if(k===0||k===2||k===5){
 if(k===2)mark(g,new V(x,-.5),new V(y,-.5),'λ₁, λ₂');
 if(k===5)g.point(new V(0,0),'P(A) = 0');
 chart(g,[t=>(t-x)*(t-y)],0,6,x,['P']);return [['λ = '+x+' hoặc '+y,'','Vết '+(x+y)+' · Định thức '+x*y,'','','P(A) = 0'][k],'P(t) = (t−a)(t−b) với A chéo.'];
 }
 if(k===8){g.polygon([O,new V(x),new V(x,y)],'OAP');return ['L₁ = '+(x+y)+' · L₂ = '+fmt(Math.hypot(x,y))+' · L∞ = '+Math.max(x,y),'Vectơ có hai tọa độ a và b.'];}
 const l=k===4?x*x:x,m=k===3?0:k===4?y*y:y;
 const T=(t:number)=>u.clone().multiplyScalar(l*cos(t)).addScaledVector(v,m*sin(t));
 g.circle(O,1);g.path(seq(121,i=>T(tau*i/120)),green);
 mark(g,O,T(0),'u');if(k!==1)mark(g,O,T(pi/2),'v',purple);
 if(k===7)g.polygon([O,T(0),T(pi/2)],'',purple);
 if(k===9)g.polygon([O,T(0),join(T(0),T(pi/2)),T(pi/2)]);
 return [[ '', 'Au = '+x+'u','','Hạng 1 · Số chiều hạt nhân 1','A² có trị riêng '+l+' và '+m,'','u ⟂ v','Giá trị kỳ dị '+Math.max(x,y)+', '+Math.min(x,y),'','Hệ số diện tích '+x*y][k],'Ảnh của đường tròn đơn vị theo hai phương chính vuông góc.'];
});
family([["trans-geometry-dual-inversion|Chuyển góc định hướng sang tỉ số phức",'y'],
  ["g12-alg-de-moivre|Dạng đại số & Số phức liên hợp",'y'],
  ["g12-alg-de-moivre|Môđun & Khoảng cách 2 điểm phức",'y'],
  ["g12-alg-de-moivre|Phép chia 2 số phức",'y'],
  ["g12-alg-de-moivre|Bất đẳng thức Môđun (Tam giác)",'y'],
  ["g12-alg-de-moivre|Công thức Euler số phức",'y'],
  "g12-alg-de-moivre|Công thức De Moivre bậc n",
  "g12-alg-de-moivre|n Căn bậc n của số phức",
  ["g12-alg-de-moivre|Cực trị môđun (phép quay vector)",'y'],
  ["g12-alg-complex-complete|Phép chia số phức (Nhân liên hợp mẫu)",'y'],
  ["g12-alg-complex-complete|Tính chất môđun (nhân, chia, lũy thừa)",'y'],
  ["g12-alg-complex-complete|Đẳng thức hình bình hành số phức",'y'],["g12-alg-de-moivre|Quỹ tích đường tròn |z - z0| = R",'y'],
  ["g12-alg-complex-complete|3 Quỹ tích kinh điển trong mặt phẳng phức",'y']],['Góc θ',15,150,55,5],['Bậc n',2,7,4],(g,x,n,k)=>{
 const t=x*rad,A=polar(1,t),B=new V(1,1),S=join(A,B),D=A.clone().sub(B);
 axis(g,2,2);g.point(O,'O');g.edge(O,A);g.point(A,'z');
 if(k>=12){const P=join(A,B);g.circle(B,1);g.point(B,'I');mark(g,B,P,'R');if(k===13){g.circle(O,1.8,purple,true,1);g.path([new V(0,-2),new V(0,2)]);}return ['|z′−(1+i)| = 1','Bán kính không đổi khi góc θ thay đổi.'];}
 if([0,2,3,4,9,10,11].includes(k)){g.edge(O,B,green);g.point(B,'w');}
 if(k===1){const U=new V(A.x,-A.y);g.edge(A,U,green);g.point(U,'z̄');}
 if(k===2||k===11)g.edge(A,B,amber);
 if(k===3||k===9){const U=polar(1/sqrt(2),t-pi/4);g.point(U,'z/w');g.edge(O,U,amber);if(k===9)g.edge(O,new V(1,-1),purple);}
 if(k===4||k===11){g.edge(A,S);g.edge(B,S);mark(g,O,S,'z+w');}
 if(k===5||k===6||k===7||k===8){
 g.circle(O,1);if(k===6||k===7)for(let i=0;i<n;i++)g.point(polar(1,k===7?(t+tau*i)/n:(i+1)*t),String(i+1),green);
 if(k===5)g.edge(A,new V(A.x),green);if(k===8)mark(g,A,new V(2),'d');}
 if(k===10)mark(g,O,polar(sqrt(2),t+pi/4),'zw');
 return [['arg(z/w) ≡ '+(x-45)+'°','Liên hợp · ('+fmt(A.x)+', '+fmt(-A.y)+')','|z−w| = '+fmt(D.length()),'arg(z/w) ≡ '+(x-45)+'°','|z+w| = '+fmt(S.length())+' ≤ 1 + √2','eⁱᶿ = '+fmt(A.x)+' + i·'+fmt(A.y),'arg(zⁿ) ≡ '+n*x+'°',n+' nghiệm cách nhau '+fmt(360/n)+'°','|z−2| = '+fmt(dist(A,new V(2))),'z/w = (z·w̄)/2','|zw| = √2','|z+w|² + |z−w|² = 6'][k],'z nằm trên đường tròn đơn vị, w = 1+i.'];
});
family(["g12-geo-oxyz-complete|PT Mặt phẳng (P) qua M0 có VTPT n",
  "g12-geo-oxyz-complete|PT Mặt phẳng đoạn chắn Oxyz",
  "g12-geo-oxyz-complete|Khoảng cách Điểm tới Mặt phẳng",
  "g12-geo-oxyz-complete|Khoảng cách 2 mặt phẳng song song",
  "g12-geo-oxyz-complete|Góc giữa 2 mặt phẳng"],a,b,(g,x,y,k)=>{
 const N=new V(1/x,1/y,1/3),H=N.clone().divideScalar(N.lengthSq()),p=[new V(x),new V(0,y),new V(0,0,3)];
 g.polygon(p,'ABC');g.point(O,'O');
 if(k===0)mark(g,H,join(H,N),'n');if(k===1)p.forEach(v=>g.edge(O,v,green));
 if(k===2||k===3)mark(g,O,H,'OH');if(k===3)g.polygon(p.map(v=>v.clone().sub(H)),'',purple);
 if(k===4)g.polygon([O,p[0],p[2]],'',green);
 return [k<2?'X/'+x+' + Y/'+y+' + Z/3 = 1':k===4?'Góc '+fmt(Math.acos(N.y/N.length())/rad)+'°':'d = '+fmt(H.length()),'Vectơ pháp tuyến (1/a, 1/b, 1/3).'];
},true);
