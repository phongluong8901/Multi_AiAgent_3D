import {type Axis} from './sceneKit';
import {V,O,rad,tau,mix,seq,blue,green,pink,purple,amber,valueText as fmt} from './diagram';
import {family,foot,join,dist,cos,sin,pi,sqrt,prism,mark} from './sceneTools';
const a:Axis=['Kích thước a',2,5,3],h:Axis=['Chiều cao h',1,6,4];
const flat=(r:number,n=4,y=0)=>seq(n,i=>new V(r*cos(i*tau/n),y,r*sin(i*tau/n)));
family(["g5-geo-box-3d|Tìm chiều cao hộp khi biết Thể tích & Diện tích đáy","g5-geo-box-3d|Đường chéo không gian Hình hộp & Lập phương",
  "g5-geo-box-3d|Đường chéo không gian Hình hộp chữ nhật",["g11-geo-solids-complete|Hình lập phương cạnh a",'y'],
  "g11-geo-solids-complete|Hình hộp chữ nhật a, b, c",
  "g11-geo-solids-complete|Khối lăng trụ đứng/xiên",
  "g11-geo-solids-complete|Mối liên hệ mặt bên vuông đáy (lăng trụ/chóp)","g11-geo-solids-complete|Khối chóp",
  ["g11-geo-solids-complete|Tứ diện đều cạnh a",'y'],
  ["g11-geo-solids-complete|Bát diện đều cạnh a",'y'],"g11-geo-solids-complete|Khối chóp cụt"],a,h,(g,x,y,k)=>{
 const n=k===8?3:4,r=k===8?x/sqrt(3):x/sqrt(2),p=flat(r,n);
 if(k===8||k===9||k===3)y=k===3?x:k===8?x*sqrt(2/3):r;
 const v=new V(k===5?x/3:0,y),ratio=k===10?.5:k>=7?0:1,top=prism(g,p,v,ratio);
 if(k===9)prism(g,p,new V(0,-y),0);
 if(k===1||k===2){mark(g,p[0],top[2],'d');if(k===2)mark(g,p[0],p[2],'d₀');}
 if(k===6)g.face([p[1],p[2],top[2],top[1]],amber,.5);
 if(k===3)g.edge(p[0],top[0],amber);
 if(k===4)mark(g,p[1],p[2],'a');
 if(k===0||k>=7)mark(g,O,v,'h');
 const S=k===8?sqrt(3)*x*x/4:x*x,vol=S*y*(1+ratio+ratio**2)/3*(k===9?2:1);
 return [k===0?'h = V / S = '+y:k<3?'d = '+fmt(dist(p[0],top[2])):'V = '+fmt(vol),
 ['Thể tích '+vol+' chia diện tích đáy '+S+'.','Đáy vuông, d² = 2a² + h².','Dùng hai tam giác vuông liên tiếp.','Sáu mặt vuông. Diện tích toàn phần '+6*x*x+'.','Hộp đáy vuông, diện tích toàn phần '+(2*S+4*x*y)+'.','Đáy trên dịch ngang, chiều cao vuông góc giữ nguyên.','Mặt bên chứa cạnh vuông góc đáy.','Chóp đáy vuông.','Bốn mặt là tam giác đều.','Ghép hai chóp bằng nhau.','Đáy trên có cạnh bằng a/2.'][k]];
},true);
family(["g9-geo-cone-cyl|Hình trụ: Sxq, Stp và Thể tích",
  "g9-geo-cone-cyl|Hình nón: Đường sinh, Sxq, Stp và Thể tích",
  "g11-geo-circumscribed-spheres|Hình trụ & Hình nón nội tiếp mặt cầu","g11-geo-solids-complete|Hình trụ (S_xq, S_tp, V)",
  "g11-geo-solids-complete|Hình nón (S_xq, S_tp, V)","g11-geo-solids-complete|Hình nón cụt"],a,h,(g,x,y,k)=>{
 const ratio=k===5?.5:k===0||k===3||k===2?1:0;
 const v=new V(0,y),p=flat(x,32),q=flat(x*ratio,32,y);
 g.circle(O,x,blue,false);if(ratio)g.circle(v,x*ratio,green,false);
 p.forEach((w,i)=>{const j=(i+1)%32;g.face([w,p[j],q[j],q[i]],blue,.22);if(!(i%4))g.edge(w,q[i],green,.45);});
 if(k===2){g.ball(mix(O,v),Math.hypot(x,y/2));g.edge(p[0],v,amber);}
 if(k>=3)g.face(p,green);
 mark(g,O,v,'h');mark(g,p[0],q[0],'l');
 const S=pi*x*(1+ratio)*dist(p[0],q[0]);
 return ['V = '+fmt(pi*x*x*y*(1+ratio+ratio**2)/3),'S xung quanh '+fmt(S)+' · S toàn phần '+fmt(S+pi*x*x*(1+ratio**2))+'.'];
},true);
family([["g9-geo-cone-cyl|Hình cầu: Diện tích mặt cầu & Thể tích",'y'],
  ["g9-geo-cone-cyl|Định lý Archimedes Nón : Cầu : Trụ (1 : 2 : 3)",'y'],
  ["g11-geo-solids-complete|Mặt cầu & Khối cầu",'y'],
  "g11-geo-solids-complete|Chỏm cầu chiều cao h",
  ["g11-geo-solids-complete|Bất đẳng thức đẳng chu 3D",'y'],
  "g12-geo-sphere-cavalieri|Thể tích hình cầu (Cavalieri)",
  ["g12-geo-sphere-cavalieri|Diện tích mặt cầu",'y'],
  "g12-geo-sphere-cavalieri|Đẳng thức thiết diện Cavalieri ở độ cao h",
  ["g12-geo-sphere-cavalieri|Tỉ số Archimedes Nón : Cầu : Trụ",'y'],
  "g12-geo-sphere-cavalieri|Diện tích chỏm cầu chiều cao h",
  "g12-geo-sphere-cavalieri|Thể tích chỏm cầu chiều cao h","g12-geo-oxyz-complete|Bán kính đường tròn giao tuyến (P) cắt (S)",["g12-geo-sphere-plane|Điều kiện mặt phẳng tiếp xúc mặt cầu",'y']],a,['Độ cao theo % bán kính',10,90,40,5],(g,r,t,k)=>{
 const cap=[3,9,10].includes(k),h=r*t/100,d=k===12?r:cap?r-h:h,R=sqrt(Math.max(0,r*r-d*d)),H=new V(0,d);
 g.ball(O,r);g.point(O,'O');mark(g,O,new V(r),'R');
 if(k===1||k===8||k===5||k===7){
  for(const s of [-1,1]){g.circle(new V(0,s*r),r,green,false);for(const p of flat(r,8,s*r)){g.path([p,O],purple);g.path([p,new V(p.x,0,p.z)],green);}}
  if(k===7||k===5)g.circle(H,d,purple,false);
 }
 if(k===12)g.polygon([new V(-r,r,r),new V(r,r,r),new V(r,r,-r),new V(-r,r,-r)],'',green);
 if(k===0)mark(g,new V(-r),new V(r),'2R');
 if(k===8)g.face(flat(r,48,r),amber);
 if(k===4)g.polygon(flat(r,4),'ABCD',purple);
 if(k===9)g.face(flat(R,48,d),purple);
 if(k===7)mark(g,H,new V(R,d),'ρ');
 if(k===0||k===6)g.circle(O,r,green,false);
 if(cap||k===11||k===7||k===5||k===12){
  if(R){g.circle(H,R,amber,false);g.face(flat(R,48,d),green,.45);}
  mark(g,O,H,'H');if(cap)mark(g,H,new V(0,r),'h');
  if(k===9||k===3)for(let j=1;j<9;j++){const u=d+j*h/9;g.circle(new V(0,u),sqrt(r*r-u*u),green,false);}
 }
 const V0=4*pi*r**3/3,S=4*pi*r*r;
 return [['S = '+fmt(S)+' · V = '+fmt(V0),'V nón : V cầu : V trụ = 1 : 2 : 3','V = '+fmt(V0),'h = '+fmt(h),'S³ = 36πV²','V = '+fmt(V0),'S = '+fmt(S),'S mặt cắt = '+fmt(pi*R*R),'V trụ = '+fmt(2*pi*r**3),'S chỏm = '+fmt(tau*r*h),'V chỏm = '+fmt(pi*h*h*(r-h/3)),'R mặt cắt = '+fmt(R),'Tiếp xúc tại H'][k],
 cap?'Chiều cao chỏm đo từ mặt cắt tới đỉnh.':k===1||k===8?'Hai nón có tổng chiều cao 2R. Phần còn lại trong trụ có thể tích bằng cầu.':'Mặt cầu bán kính '+r+'. Diện tích '+fmt(S)+'.'];
},true);
family(["g11-geo-solids-complete|Bán kính mặt cầu ngoại tiếp chóp cạnh bên ⊥ đáy",
  "g11-geo-solids-complete|Bán kính mặt cầu ngoại tiếp chóp đều",
  ["g11-geo-solids-complete|Bán kính mặt cầu nội tiếp đa diện",'y'],
  "g12-geo-sphere-plane|Phương trình mặt cầu tâm I(a, b, c) bán kính R",
  "g12-geo-sphere-plane|Dạng khai triển mặt cầu & điều kiện tồn tại",
  "imo-geo-3d-solid-olympiad|Bán kính mặt cầu ngoại tiếp tứ diện gần đều","g12-geo-oxyz-complete|PT Mặt cầu tâm I(a, b, c)"],a,h,(g,x,y,k)=>{
 const c=new V(1,1,1);
 if([3,4,6].includes(k)){
   c.y=y;g.ball(c,x);g.point(c,'I');g.edge(O,c);g.edge(c,join(c,new V(x)),amber);
   if(k===4)g.point(O,'O');
   if(k===6)g.circle(c,x,green,false);
   return [k===4?'Hệ số tự do '+(c.lengthSq()-x*x):'I(1, '+y+', 1) · R = '+x,'Bình phương bán kính bằng tổng bình phương tọa độ tâm trừ hệ số tự do.'];
 }
 if(k===2){const p=flat(x*sqrt(2),4,-x);prism(g,p,new V(0,2*x));g.ball(O,x);mark(g,O,new V(0,x),'r');return ['r = 3V/S = '+x,'Hình lập phương cạnh 2a, tâm cách đều sáu mặt.'];}
 if(k===5){const p=[new V(x,y,1),new V(x,-y,-1),new V(-x,y,-1),new V(-x,-y,1)];p.forEach((v,i)=>p.slice(i+1).forEach(u=>g.edge(v,u)));g.ball(O,p[0].length());g.point(O,'I');return ['R = '+fmt(p[0].length()),'Ba cặp cạnh đối bằng nhau, bốn đỉnh cách đều gốc.'];}
 const p=flat(x),S=new V(k?0:x,y),t=k?(y*y-x*x)/(2*y):y/2,I=new V(0,t);
 g.polygon(p,'ABCD');p.forEach(v=>g.edge(v,S));g.point(S,'S');g.point(I,'I');g.ball(I,dist(S,I));mark(g,S,I,'R');
 return ['R = '+fmt(dist(S,I)),k?'Tâm thuộc trục đáy và cách đều S, A.':'Mặt phẳng trung trực của SA đi qua trung điểm cạnh vuông góc.'];
},true);
family(["g11-geo-solids-complete|Tứ diện vuông tại O (OA=a, OB=b, OC=c)",
  "g11-geo-space-dist-classic|Khoảng cách từ chân đường cao (3 nét kẻ)",
  "g11-geo-space-dist-classic|Công thức đổi điểm khoảng cách",
  "g11-geo-space-dist-classic|Góc giữa đường thẳng và mặt phẳng",
  "g11-geo-space-dist-classic|Định lý Hình chiếu Diện tích (Góc 2 mặt phẳng)",
  "g11-geo-space-dist-classic|Thể tích tứ diện theo 2 cạnh đối & khoảng cách","g11-geo-space-dist-classic|Khoảng cách hai đường thẳng chéo nhau",
  "g12-geo-oxyz-complete|Khoảng cách 2 đường chéo nhau",
  "g12-geo-oxyz-complete|Góc giữa Đường thẳng và Mặt phẳng",
  "g12-geo-oxyz-complete|Góc giữa 2 đường thẳng Oxyz",["g12-geo-cross-product|Tọa độ tích có hướng [u, v]",'y'],
  ["g12-geo-cross-product|Độ dài tích có hướng (Diện tích hình bình hành)",'y'],
  ["g12-geo-cross-product|Diện tích tam giác trong Oxyz",'y'],
  "g12-geo-cross-product|Thể tích tứ diện bằng tích hỗn tạp",
  ["g12-geo-cross-product|Điều kiện 3 vectơ đồng phẳng",'y'],
  ["g12-geo-oxyz-complete|Tích có hướng Oxyz",'y'],
  "g12-geo-oxyz-complete|Hai vectơ cùng phương",
  ["g12-geo-oxyz-complete|Ba vectơ đồng phẳng",'y'],
  ["g12-geo-oxyz-complete|Diện tích tam giác Oxyz",'y'],
  "g12-geo-oxyz-complete|Thể tích tứ diện Oxyz",
  "g12-geo-oxyz-complete|Thể tích khối hộp Oxyz",
  "g12-geo-oxyz-complete|Khoảng cách Điểm tới Đường thẳng",["g12-geo-oxyz-complete",'y'],"g11-geo-space-dist-classic|Tỉ số thể tích Simson (Chóp tam giác)",
  "g11-geo-space-dist-classic|Tỉ số thể tích Lăng trụ tam giác cắt xiên",
  "g11-geo-space-dist-classic|Tỉ số thể tích Chóp đáy hình bình hành"],a,h,(g,x,y,k)=>{
 const A=new V(x),B=new V(0,0,3),C=new V(0,y),D=join(A,B);
 if(k>=23){
  const p=k===25?[O,A,D,B]:[O,A,B];const r=x/6;
  g.polygon(p,'ABCD');p.forEach(P=>g.edge(P,C,green));g.point(C,'S');
  if(k===24){const top=p.map((P,i)=>join(P,new V(0,y*(i+1)/3)));g.polygon(top,'EFG',green);top.forEach((v,i)=>g.edge(v,p[i]));return ['Tỉ số 2/3','Trung bình của ba tỉ số chiều cao 1/3, 2/3, 1.'];}
  g.polygon(p.map(P=>mix(C,P,r)),'',amber);return ['V nhỏ / V lớn = '+fmt(r**3),'Cắt song song đáy, ba cạnh bên cùng nhân với '+fmt(r)+'.'];
 }
 if(k>=6&&k<=9){
  g.edge(O,A);g.edge(C,join(C,B),green);
  if(k<8){mark(g,O,C,'d');if(k===6)g.polygon([O,A,D,B]);return ['d = '+y,'OC vuông góc với hai phương.'];}
  g.edge(O,join(A,C),amber);if(k===8)g.polygon([O,A,D,B]);else g.edge(O,join(A,B),purple);
  return ['Góc '+fmt((k===8?Math.atan(y/x):Math.acos(x*x/(D.length()*Math.hypot(x,y))))/rad)+'°','Chiếu vectơ chỉ phương hoặc dùng tích vô hướng.'];
 }
 if(k===16){g.edge(O,A);mark(g,O,A.clone().multiplyScalar(y/3),'v');return ['u × v = 0','Hai vectơ có cùng phương.'];}
 if(k===21){g.edge(O,A);mark(g,mix(O,A),join(mix(O,A),C),'d');return ['d = '+y,'Khoảng cách là chiều cao của hình bình hành.'];}
 const tetra=[0,1,2,3,5,13,19].includes(k),tri=tetra||k===12||k===18;
 g.polygon(tri?[O,A,B]:[O,A,D,B],tri?'OAB':'OADB');
 if(k===20)prism(g,[O,A,D,B],C);
 if(tetra){g.edge(A,C,green);g.edge(B,C,green);mark(g,O,C,'h');}
 if(k<=2){const N=new V(1/x,1/y,1/3),d=1/N.length(),H=N.normalize().multiplyScalar(d);g.face([A,B,C],purple);mark(g,O,H,'OH');if(k===1){const L=foot(O,A,B);g.edge(C,L,pink);g.edge(O,L,amber);g.point(L,'K');}
 if(k===2)mark(g,mix(A,O),mix(A,H),'d/2');
 return ['OH = '+fmt(d),'Khoảng cách tới mặt (ABC) với ba đoạn chắn '+x+', '+y+', 3.'];}
 if(k===3||k===4){g.face([A,B,C],green);g.edge(A,C,green);return [k===3?'Góc = '+fmt(Math.atan(y/x)/rad)+'°':'S chiếu = '+1.5*x,'Chiếu vuông góc lên mặt phẳng đáy.'];}
 if(k===5){mark(g,A,B,'AB');mark(g,O,C,'OC');}
 if(k===19)g.face([A,B,C],purple,.5);
 if(k===15)g.edge(A,B,green);
 if(k===22)g.polygon([O,A,B],'',purple);
 if(k===18)g.edge(O,mix(A,B),purple);
 if(k===17)g.edge(A,D,pink);
 if(k===14||k===17){g.edge(O,D,amber);return ['Tích hỗn tạp bằng 0','Vectơ thứ ba là tổng hai vectơ đáy.'];}
 if(k===10||k===15||k===22){mark(g,O,new V(0,-x*3),'u × v');return ['u × v = (0, '+(-3*x)+', 0)','u = (a,0,0), v = (0,0,3).'];}
 return [tetra||k===20?'V = '+fmt(x*y*(k===20?3:.5)):'S = '+fmt(x*(tri?1.5:3)),'Đáy có hai phương vuông góc độ dài '+x+' và 3.'];
},true);
family(["g12-alg-revolution|Thể tích tròn xoay quanh trục Ox (Đĩa trụ)",
  "g12-alg-revolution|Thể tích hình vành khăn tròn xoay (2 đường cong)",
  "g12-alg-revolution|Thể tích tròn xoay quanh trục Oy (Vỏ trụ Shell)",
  "g12-alg-revolution|Diện tích mặt tròn xoay quanh Ox",
  "g12-calc-area-volume-arc|Thể tích tròn xoay quanh Ox (1 đường)",
  "g12-calc-area-volume-arc|Thể tích tròn xoay quanh Ox (vành khăn 2 đường)",
  "g12-calc-area-volume-arc|Thể tích tròn xoay quanh Oy (vỏ trụ)",
  "g12-calc-area-volume-arc|Diện tích mặt tròn xoay quanh Ox"],a,h,(g,r,y,k)=>{
 const mode=k%4;
 if(k>=4){mark(g,new V(r,0),new V(r,y),'h');g.circle(new V(0,y*.75),r,amber,false);}
 const inside=mode===1?r*.45:0;
 for(const t of [0,y]){g.circle(new V(0,t),r,blue,false);if(inside)g.circle(new V(0,t),inside,green,false);}
 flat(r,24).forEach(p=>g.path([p,join(p,new V(0,y))],blue,.55));
 if(mode===2){for(let i=1;i<5;i++)g.circle(new V(0,y*.5),r*i/5,green,false);}
 else if(mode===3){g.face([O,new V(r),new V(r,y),new V(0,y)],green);}
 else for(let j=0;j<40;j++){const p=flat(r,40,y/2),q=flat(inside,40,y/2),i=(j+1)%40;g.face([p[j],p[i],q[i],q[j]],green,.5);}
 return [mode===3?'S = '+fmt(tau*r*y):'V = '+fmt(pi*(r*r-inside**2)*y),['Đĩa ngang bán kính a.','Vành khăn có bán kính trong 0,45a.','Tổng các vỏ trụ đồng trục cao h.','Quay đoạn thẳng cao h quanh trục.'][mode]];
},true);
