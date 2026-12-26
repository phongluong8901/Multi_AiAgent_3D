import {fixed,type Axis} from './sceneKit';
import {V,O,rad,tau,mix,polar,green,pink,purple,amber,valueText as fmt,type Point} from './diagram';
import {family,arc,join,foot,ring,dist,sin,pi,sqrt,mark} from './sceneTools';
const length:Axis=['Độ dài a',2,7,4],height:Axis=['Chiều cao h',2,6,3];
family(["g1-geo-shapes|Đa giác n cạnh (Số đường chéo — Nâng cao)",
  "g1-geo-shapes|Tổng các góc trong đa giác n cạnh"],['Số cạnh',3,10,6],fixed,(g,n,_y,k)=>{
 const p=ring(n);g.polygon(p,'ABCDEFGHIJ');
 p.forEach((v,i)=>{if(!k||!i)for(let j=i+2;j<n-(i===0?1:0);j++)g.edge(v,p[j],green,.6)});
 return [k?(180*(n-2))+'°':n*(n-3)/2+' đường chéo',k?'Một đỉnh chia hình thành '+(n-2)+' tam giác.':'Mỗi đỉnh nối tới n−3 đỉnh không kề. Mỗi đường được đếm hai lần.'];
});
family(["g6-geo-hexagon|Chu vi lục giác đều cạnh a",
  "g6-geo-hexagon|Diện tích lục giác đều (6 tam giác đều)",
  "g6-geo-hexagon|Bán kính ngoại tiếp & nội tiếp lục giác đều",
  "g6-geo-hexagon|Mỗi góc trong lục giác đều"],length,fixed,(g,a,_y,k)=>{
 const p=ring(6,a);g.polygon(p,'ABCDEF');
 if(k===0)p.forEach((v,i)=>mark(g,v,p[(i+1)%6],fmt(a)));
 if(k===1)p.forEach(v=>g.edge(O,v,green));
 if(k===2){g.circle(O,a);g.circle(O,a*sqrt(3)/2,green);mark(g,O,mix(p[0],p[1]),'r');mark(g,O,p[2],'R');}
 if(k===3)arc(g,a/3,2*pi/3,4*pi/3,amber,p[0]);
 return [['P = '+6*a,'S = '+fmt(1.5*sqrt(3)*a*a),'R = '+a+' · r = '+fmt(a*sqrt(3)/2),'120°'][k],['Sáu cạnh bằng nhau.','Cộng sáu tam giác đều.','Bán kính nhỏ vuông góc với cạnh.','Tổng góc trong bằng 720° chia đều cho sáu đỉnh.'][k]];
});
family(["g4-geo-rhombus|Diện tích Hình thoi theo cạnh & góc",
  "g4-geo-rhombus|Diện tích Hình thoi theo cạnh & góc nhọn α","g8-geo-quadrilaterals-complete|Hình thoi (cạnh & 2 đường chéo)",
  "g8-geo-quadrilaterals-complete|Tứ giác 2 đường chéo vuông góc","g8-geo-quadrilaterals-complete"],length,['Góc hoặc độ dài b',2,6,4],(g,a,b,k)=>{
 const t=b*pi/15,u=polar(a,t);
 const p=k<2?[O,new V(a),join(new V(a),u),u]:[new V(-a),new V(0,b),new V(k===2?a:2),new V(0,k===2?-b:-1)];
 g.polygon(p,'ABCD');
 if(k===0)mark(g,u,new V(u.x),'h');
 else if(k===1)arc(g,a*.4,0,t);
 else {g.edge(p[0],p[2],green);g.edge(p[1],p[3],amber);if(k===4)g.point(O,'I');}
 return ['S = '+fmt(k<2?a*a*sin(t):dist(p[0],p[2])*dist(p[1],p[3])/2),k<2?'Góc A = '+b*12+'°. Chiều cao bằng a sin A.':'Hai đường chéo vuông góc. Lấy nửa tích hai độ dài.'];
});
family(["g5-geo-trapezoid-proof|Chu vi Hình thang thường & Hình thang cân",
  "g5-geo-trapezoid-proof|Chu vi Hình thang bất kỳ","g8-geo-quadrilaterals-complete|Hình thang (chu vi & diện tích)",
  "g8-geo-quadrilaterals-complete|Đoạn nối trung điểm 2 đường chéo",
  "g8-geo-quadrilaterals-complete|Hình thang có cạnh bên vuông góc"],length,height,(g,x,y,k)=>{
 const d=[2,-1,1,2,0][k],A=new V(x+4),B=new V(x+d,y),C=new V(d,y);
 g.polygon([O,A,B,C],'ABCD');
 if(k===3){g.edge(O,B);g.edge(A,C);mark(g,mix(O,B),mix(A,C),'MN');}
 else if(k===2||k===4)mark(g,C,new V(d),'h');
 else mark(g,A,B,fmt(dist(A,B)));
 return [k===3?'MN = 2':k===4?'S = '+(x+2)*y:'P = '+fmt(2*x+4+dist(A,B)+C.length()),k===3?'Nửa hiệu hai đáy.':'Đáy nhỏ '+x+', đáy lớn '+(x+4)+', diện tích '+(x+2)*y+'.'];
});
family(["g5-geo-triangle-area|Diện tích Tam giác cơ bản","g5-geo-trapezoid-proof|Tỉ số diện tích hai tam giác tạo bởi đường chéo"],length,height,(g,a,h,k)=>{
 const B=new V(a),C=new V(k?a:1,h);g.polygon([O,B,C],'ABC');
 if(k)g.polygon([O,C,new V(0,h)],'ACD',green);else mark(g,C,new V(C.x),'h');
 return [k?'S₁ / S₂ = 1':'S = '+a*h/2,'Đáy '+a+' và chiều cao '+h+'. Diện tích mỗi tam giác bằng nửa diện tích hình chữ nhật.'];
});
family([["g5-geo-triangle-area|Tam giác đều (Chu vi, Đường cao & Diện tích)",'y'],
  ["g7-geo-right-iso-tri|Dấu hiệu nhận biết tam giác đều",'y'],
  "g9-geo-ptolemy|Hệ quả tam giác đều nội tiếp (MA = MB + MC)"],length,['Vị trí trên cung',1,9,3],(g,a,t,k)=>{
 const [A,B,C]=ring(3,a/sqrt(3),pi/2);g.polygon([A,B,C],'ABC');
 if(k===2){const M=polar(a/sqrt(3),pi/2+tau/3+t*tau/30);g.circle(O,a/sqrt(3));g.point(M,'M');for(const p of [A,B,C])g.edge(p,M,green);return ['MA = MB + MC = '+fmt(dist(M,A)),'M di chuyển trên cung BC không chứa A.'];}
 if(k)for(const p of [A,B,C])mark(g,p,O,'R');else mark(g,A,mix(B,C),'h');
 return [k?'AB = BC = CA = '+a:'P = '+3*a+' · S = '+fmt(a*a*sqrt(3)/4),'Đường cao cũng là trung tuyến và phân giác.'];
});
// Tính các tâm trong cùng hệ tọa độ để kiểm tra được cả tiếp xúc trong và tiếp xúc ngoài.
family(["g5-geo-triangle-area|Chứng minh S = p · r (Chia 3 tam giác tâm nội tiếp I)",
  "g9-geo-triangle-centers-complete|Tâm nội tiếp I (hệ thức vectơ)",
  "g9-geo-triangle-centers-complete|Khoảng cách đỉnh tới tiếp điểm nội tiếp",
  "g10-trig-triangle-olympiad|Diện tích theo r (nội tiếp)","g5-geo-triangle-area|Định lý Sin & Diện tích theo bán kính ngoại tiếp R",
  "g10-geo-heron-cosine|Định lý Sin mở rộng",
  "g10-geo-heron-cosine|7 Công thức tính Diện tích Tam giác đầy đủ",
  "g10-trig-triangle-olympiad|Diện tích theo R (ngoại tiếp)","g9-geo-triangle-centers-complete",
  "g9-geo-triangle-centers-complete|Tâm ngoại tiếp O",
  "g9-geo-triangle-centers-complete|Trực tâm H & Hệ thức vectơ OH",
  "g9-geo-triangle-centers-complete|Khoảng cách AH từ trực tâm tới đỉnh",
  "g9-geo-triangle-centers-complete|Đường thẳng Euler",
  "g9-geo-triangle-centers-complete|Định lý Carnot (khoảng cách từ O tới 3 cạnh)","g7-geo-euler-line|Tâm đường tròn 9 điểm N trên đường Euler",
  "imo-geo-nine-point-feuerbach|Định lý Feuerbach (Bàng tiếp)",
  "imo-geo-symmedian-isogonal|Cực trị điểm Lemoine (Cauchy-Schwarz)","g9-geo-triangle-centers-complete|Đường tròn 9 điểm (Euler Circle)",
  "g9-geo-triangle-centers-complete|Định lý Feuerbach",
  "imo-geo-nine-point-feuerbach|Định lý Feuerbach (Nội tiếp)","imo-geo-nine-point-feuerbach|Bán kính đường tròn 9 điểm",
  "imo-geo-symmedian-isogonal|Tỉ số chia cạnh của đường đối trung",
  "imo-geo-complex-barycentric|Trực tâm, Trọng tâm, Tâm 9 điểm (Complex)","imo-geo-nine-point-feuerbach|Vị trí tâm 9 điểm trên đường Euler",
  "imo-geo-harmonic-pole-polar|Tứ giác điều hòa & Đường đối trung",
  "imo-geo-symmedian-isogonal|Độ dài đường đối trung","g10-geo-heron-cosine|Bán kính đường tròn nội tiếp & bàng tiếp",
  "imo-geo-complex-barycentric|Tâm nội tiếp I bằng bình phương phức","imo-geo-inversion|Định lý Feuerbach bằng nghịch đảo"],['Hoành độ A',1,3,2,.25],['Chiều cao',3,6,4,.25],(g,x,y,k)=>{
 const A=new V(x,y),B=new V(),C=new V(5),a=5,b=dist(A,C),c=A.length(),s=(a+b+c)/2,S=2.5*y;
 const weighted=(l:number,m:number,n:number)=>A.clone().multiplyScalar(l).addScaledVector(B,m).addScaledVector(C,n).divideScalar(l+m+n);
 const I=weighted(a,b,c),J=weighted(-a,b,c),T=new V(2.5,(x*x+y*y-5*x)/(2*y)),R=T.length(),r=S/s;
 const G=weighted(1,1,1),H=G.clone().multiplyScalar(3).addScaledVector(T,-2),N=mix(H,T);
 const p=[A,B,C],feet=(P:Point)=>p.map((_,i)=>foot(P,p[(i+1)%3],p[(i+2)%3]));
 g.polygon(p,'ABC');const dot=(P:Point,t:string)=>g.point(P,t,green);
 if(k<=3||k===26||k===27){
  g.circle(I,r,green);dot(I,'I');const F=feet(I);
  if(k===2){mark(g,A,F[1],'s−a');mark(g,A,F[2],'s−a');}
  else if(k===1||k===27)p.forEach(v=>g.edge(I,v,purple));
  else F.forEach((v,i)=>{g.edge(v,I,amber);if(!k)g.edge(I,p[i],green);});
  if(k===26){dot(J,'Iₐ');g.circle(J,S/(s-a),purple);}
  if(k===27){g.circle(T,R);p.forEach((v,i)=>g.edge(v,mix(p[(i+1)%3],p[(i+2)%3]),purple,.4));}
  return [[ 'S = s·r = '+S,'I = ('+fmt(I.x)+', '+fmt(I.y)+')','AT = '+fmt(s-a),'r = '+fmt(r)][k]||'r = '+fmt(r)+' · rₐ = '+fmt(S/(s-a)),'Nửa chu vi s = '+fmt(s)+'. Tâm I có trọng số a, b, c tại ba đỉnh.'];
 }
 if(k<8){
  g.circle(T,R,green);dot(T,'O');g.edge(T,B,green);g.edge(T,C,green);
  if(k===4)mark(g,A,new V(x),'h');if(k===5)g.edge(B,mix(B,T,2),purple);
  if(k===6){g.circle(I,r);dot(I,'I');}if(k===7)mark(g,A,T,'R');
  return [k<6?'a / sin A = 2R = '+fmt(2*R):'S = abc / (4R) = '+fmt(S),'R = '+fmt(R)+' · sin A = '+fmt(a/(2*R))+' · s·r = '+fmt(s*r)];
 }
 if([16,21,24,25].includes(k)){
  const D=mix(B,C,c*c/(b*b+c*c)),K=weighted(a*a,b*b,c*c);g.edge(A,D,green);dot(D,'D');
  if(k===16){dot(K,'K');feet(K).forEach(p=>g.edge(K,p,purple));}
  if(k===24){g.circle(T,R);const E=foot(T,A,D);dot(mix(A,E,2),'E');g.edge(A,mix(A,E,2),purple);}
  if(k===25)mark(g,A,D,fmt(dist(A,D)));
  return ['BD / DC = '+fmt(c*c/(b*b))+' · AD = '+fmt(dist(A,D)),k===16?'K cực tiểu hóa tổng bình phương khoảng cách đến ba cạnh.':'Đối trung từ A chia cạnh theo bình phương hai cạnh kề.'];
 }
 dot(T,'O');
 if(k===9||k===13){g.circle(T,R);feet(T).forEach(v=>g.edge(T,v,green));if(k===13)g.circle(I,r,purple);
 return [k===9?'OA = OB = OC = '+fmt(R):'R + r = '+fmt(R+r),'Các hình chiếu của O là trung điểm ba cạnh.'];}
 dot(H,'H');
 if(k===10||k===11){feet(H).forEach((v,i)=>g.edge(p[i],v,green));mark(g,H,k===10?T:A,k===10?'OH':'AH');return [(k===10?'OH = ':'AH = ')+fmt(dist(H,k===10?T:A)),'Giao điểm ba đường cao là H.'];}
 if(k===22)mark(g,A,H,'AH');
 if(k===19)mark(g,I,N,'IN');
 if(k===8){p.forEach((v,i)=>g.edge(v,feet(T)[i],green));dot(G,'G');return ['G = ('+fmt(G.x)+', '+fmt(G.y)+')','Trọng tâm chia mỗi trung tuyến theo tỉ số 2 : 1.'];}
 g.edge(T,H,purple);dot(N,'N');
 if(k!==12)g.circle(N,R/2,green);
 if([12,14,22,23].includes(k)){dot(G,'G');if(k===22||k===14)g.circle(T,R);}
 if(k===17||k===20){feet(T).forEach(v=>g.point(v));if(k===17){feet(H).forEach(v=>g.point(v));p.forEach(v=>g.point(mix(H,v)));}}
 if([15,18,19,28].includes(k)){const ext=k===15,U=ext?J:I,t=ext?S/(s-a):r;dot(U,ext?'Iₐ':'I');g.circle(U,t,purple);
  if(dist(N,U)>1e-7)dot(mix(N,U,R/(2*dist(N,U))),'F');
  if(k===28)g.circle(T,R);
  if(k===19){
    g.edge(N,I,amber);const d=dist(N,I);
    return ['NI = '+fmt(d)+' · R/2 − r = '+fmt(R/2-r),'F là tiếp điểm. Độ lệch |NI − (R/2 − r)| = '+fmt(Math.abs(d-R/2+r))+'.'];
  }
  return ['Khoảng cách hai tâm = '+fmt(dist(N,U)),ext?'Tiếp xúc ngoài khi NIₐ = R/2 + rₐ.':'Tiếp xúc trong khi NI = R/2 − r.'];
 }
 return [k===12?'GH = 2GO = '+fmt(dist(G,H)):'Bán kính 9 điểm = '+fmt(R/2),'N là trung điểm OH, G nằm trên đường Euler.'];
});
family([["g8-geo-pythagoras|Định lý Pythagore thuận & đảo",'y'],
  ["g8-geo-pythagoras|Bộ ba Pythagore nguyên thủy",'y'],
  "g8-geo-pythagoras|Phân loại tam giác nhọn / vuông / tù theo Pythagore",
  ["imo-nt-pell-vieta-jumping|Bộ ba Pythagore nguyên thủy",'y']],['Tham số m',3,8,5],['Góc C (độ)',35,140,70,5],(g,m,t,k)=>{
 const n=m-1,a=m*m-n*n,b=2*m*n,A=new V(a),B=polar(b,k===2?t*rad:pi/2);
 g.polygon([A,B,O],'ABC');if(k===3)mark(g,A,B,fmt(m*m+n*n));
 if(k===0)g.edge(O,mix(A,B),green);
 return [k===2?(t<90?'Góc C nhọn':t>90?'Góc C tù':'Góc C vuông'):a+'² + '+b+'² = '+(m*m+n*n)+'²',k===2?'So sánh AB² với AC² + BC².':'m và m−1 nguyên tố cùng nhau và trái tính chẵn lẻ.'];
});
family(["g8-geo-thales|Định lý Thales (MN // BC)",
  "g8-geo-thales|Tỉ số chu vi & diện tích đồng dạng (k)",
  "g8-geo-thales|Hệ quả Thales (Tam giác đồng dạng)",
  "g8-geo-thales|Tỉ số chu vi & diện tích hai tam giác đồng dạng tỉ số k",
  "g8-geo-thales|Định lý Thales đảo (Chứng minh song song)",
  ["g8-geo-thales|Định lý đường phân giác (Suy từ Thales)",'x']],['Tỉ lệ (%)',15,85,55,5],height,(g,x,y,k)=>{
 const A=new V(1,y),B=new V(),C=new V(6),t=x/100,M=mix(A,B,t),N=mix(A,C,t);
 g.polygon([A,B,C],'ABC');
 if(k===5){const D=mix(B,C,A.length()/(A.length()+dist(A,C)));mark(g,A,D,'');g.point(D,'D');return ['BD / DC = '+fmt(D.x/(6-D.x)),'AD chia đôi góc A.'];}
 g.polygon([A,M,N],'AMN',green);if(k===1||k===3)g.face([A,M,N],purple,.5);
 if(k===3)mark(g,M,A,'k');
 if(k===2)mark(g,M,N,fmt(6*t));if(k===4)g.edge(M,N,pink);
 return [k===1||k===3?'P₁ / P = '+t+' · S₁ / S = '+fmt(t*t):'AM / AB = AN / AC = '+fmt(t),'Cạnh MN song song với BC.'];
});
