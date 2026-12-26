import {register,fixed,type Axis} from './sceneKit';
import {V,O,rad,tau,mix,polar,blue,green,pink,purple,amber,valueText as fmt} from './diagram';
import {family,axis,arc,join,foot,dist,cos,sin,pi,sqrt,mark} from './sceneTools';
const r:Axis=['Bán kính',1,5,3],deg:Axis=['Góc (độ)',20,160,70,5];
family(["g10-geo-oxy-conics-complete|PT Đường tròn tâm I(a, b)",
  "g10-geo-oxy-conics-complete|Tiếp tuyến đường tròn tại M0","g5-geo-circle|Chu vi theo bán kính & đường kính",
  "g9-geo-circle-complete|Chu vi và Diện tích hình tròn"],r,deg,(g,x,y,k)=>{
 const I=k<2?new V(1,2):O,M=join(I,polar(x,y*rad));g.circle(I,x);g.point(I,'I');g.point(M,'M');g.edge(I,M,green);
 if(!k)axis(g,x+2,x+3);
 if(k===1){const u=polar(x,y*rad+pi/2);g.edge(join(M,u),M.clone().sub(u),pink);}
 if(k===2)g.edge(I,mix(M,I,2),amber);
 if(k===3)g.face(arc(g,x,0,tau,green),green);
 return [[ '(X−1)² + (Y−2)² = '+x*x,'Pháp tuyến IM = ('+fmt(M.x-1)+', '+fmt(M.y-2)+')','C = πd = '+fmt(tau*x),'S = '+fmt(pi*x*x)][k],'M cách tâm '+x+'. '+(k===1?'Tiếp tuyến vuông góc với IM.':'Chu vi '+fmt(tau*x)+'.')];
});
family(["g5-geo-circle|Chu vi & Diện tích Hình quạt tròn góc α°",
  "g7-alg-pie-exp-prob|Góc hình quạt từ phần trăm",
  "g7-alg-pie-exp-prob|Phần trăm từ góc hình quạt",
  "g9-geo-cone-cyl|Góc ở tâm hình quạt khi trải mặt xung quanh nón",
  "g9-geo-circle-complete|Độ dài cung n độ (radian θ)",
  "g9-geo-circle-complete|Diện tích hình quạt tròn",
  "g9-geo-circle-complete|Diện tích hình viên phân",
  "g11-alg-trig-circle|Đổi độ sang Radian & Độ dài cung"],r,deg,(g,x,y,k)=>{
 const t=y*rad,P=polar(x,t),A=new V(x),s=x*x*t/2;
 const pts=arc(g,x,0,t,green);g.edge(O,A);g.edge(O,P);g.point(O,'O');g.point(A,'A');g.point(P,'B');
 if(k!==4&&k!==7)g.face(k===6?pts:[O,...pts],green,.44);
 if(k===1)g.point(polar(x,t/2),fmt(y/3.6)+'%');
 if(k===5)g.edge(O,polar(x,t/2),green);
 if(k===1||k===2)g.circle(O,x);
 if(k===3)g.circle(new V(-x*.65),x*t/tau,purple);
 if(k===6)mark(g,A,P,'Dây');
 if(k===7)arc(g,x*.34,0,t,amber);
 if(!k||k===5)mark(g,O,A,'r');
 return [['P = '+fmt(x*(2+t))+' · S = '+fmt(s),fmt(y/3.6)+'% × 360° = '+y+'°',y+'° chiếm '+fmt(y/3.6)+'%','Bán kính đáy nón '+fmt(x*t/tau),'Cung AB = '+fmt(x*t),'S = '+fmt(s),'S = '+fmt(s-x*x*sin(t)/2),fmt(t)+' rad · l = '+fmt(x*t)][k],k===6?'Trừ tam giác OAB khỏi hình quạt.':k===3?'Cung AB bằng chu vi đáy.':'Bán kính '+x+', góc ở tâm '+y+'°.'];
});
family(["g6-geo-trapezoid|Hình thang cân nội tiếp đường tròn",
  "g9-geo-inscribed|Góc nội tiếp bằng nửa góc ở tâm",
  ["g9-geo-inscribed|Góc nội tiếp chắn nửa đường tròn",'x'],
  "g9-geo-inscribed|Các góc nội tiếp cùng chắn một cung",
  "g9-geo-inscribed|Tứ giác nội tiếp (Tổng hai góc đối)",
  "g9-geo-inscribed|Góc ngoài tứ giác nội tiếp bằng góc đối trong",
  "g9-geo-circle-complete|Loại 2: Góc nội tiếp",
  "g9-geo-cyclic-quad-exam|Các tứ giác đặc biệt luôn nội tiếp",
  "g9-geo-cyclic-quad-exam|Diện tích tứ giác nội tiếp (Brahmagupta)","g8-geo-quadrilaterals-complete|Dấu hiệu tứ giác nội tiếp",
  "g8-geo-quadrilaterals-complete|Công thức Brahmagupta (tứ giác nội tiếp)","g9-geo-ptolemy|Định lý Ptolemy cho tứ giác nội tiếp",
  "g9-geo-ptolemy|Bất đẳng thức Ptolemy (Tứ giác bất kỳ)",
  "g9-geo-ptolemy|Định lý Ptolemy thứ hai (Tỉ số 2 đường chéo)",
  "imo-geo-inversion|Bất đẳng thức Ptolemy tổng quát",
  "imo-geo-radical-axis-center|Định lý Casey (Mở rộng Ptolemy)"],['Góc chắn cung',35,155,110,5],fixed,(g,d,_y,k)=>{
 const A=polar(1,k===0?pi/2-d*rad/2:0),B=polar(1,k===0?pi/2+d*rad/2:k===2?pi:d*rad);
 const C=polar(1,k===0?pi*1.25:pi*1.18),D=polar(k===12?1.32:k===14?.72:1,k===0?pi*1.75:pi*1.72);
 g.circle(O,1);
 if([1,2,3,6].includes(k)){
  g.polygon([A,B,C],'ABC');g.edge(O,A,green);g.edge(O,B,green);g.point(O,'O');
  if(k===3)g.polygon([D,A,B],'DAB',purple);
  if(k===6)arc(g,1,0,d*rad,amber);
  return ['Góc ACB = '+(k===2?90:d/2)+'°','Góc nội tiếp bằng nửa số đo cung AB không chứa C.'];
 }
 const p=[A,B,C,D],lens=p.map((v,i)=>dist(v,p[(i+1)%4])),[a,b,c,e]=lens,s=(a+b+c+e)/2;
 g.polygon(p,'ABCD');
 if(k===5)g.edge(A,mix(B,A,1.65),pink);
 if(k===0||k===7)g.edge(O,foot(O,A,B),green);
 if(k===9)g.point(O,'O');
 if(k===10)g.face(p,purple,.4);
 if(k===13)mark(g,A,C,'AC');
 if(k>=9) {g.edge(A,C,green);g.edge(B,D,amber);}
 if(k===8||k===10){if(k===8)g.edge(A,C,green);return ['S = '+fmt(sqrt((s-a)*(s-b)*(s-c)*(s-e))),'Nửa chu vi s = '+fmt(s)+'. Dùng bốn hiệu s trừ từng cạnh.'];}
 if(k===15){p.forEach(v=>g.circle(v.clone().multiplyScalar(.9),.1,green));return ['Tích hai tiếp tuyến chéo = '+fmt(.81*dist(A,C)*dist(B,D)),'Bốn đường tròn bán kính 0,1 tiếp xúc trong. Tiếp tuyến chung ngoài dài bằng khoảng cách tâm.'];}
 if(k===13)return ['AC / BD = '+fmt(dist(A,C)/dist(B,D)),'Đối chiếu (AB·AD + BC·CD)/(AB·BC + AD·CD) = '+fmt((a*e+b*c)/(a*b+e*c))];
 if(k>=11)return ['AC·BD = '+fmt(dist(A,C)*dist(B,D))+' ≤ '+fmt(a*c+b*e),'Vế phải là AB·CD + AD·BC. Dấu bằng cho tứ giác nội tiếp lồi.'];
 return [k===0?'AD = BC = '+fmt(e):k===5?'Góc ngoài A bằng góc C':'Góc A + góc C = 180°','Bốn điểm cùng cách O một bán kính.'];
});
register("g8-geo-quadrilaterals-complete|Định lý Pitot (tứ giác ngoại tiếp)",r,fixed,(g,x)=>{
 const p=[new V(x),new V(0,2),new V(-x),new V(0,-2)];g.polygon(p,'ABCD');g.circle(O,2*x/Math.hypot(x,2),green);
 return ['AB + CD = BC + DA = '+fmt(2*Math.hypot(x,2)),'Trường hợp hình thoi ngoại tiếp. Hai tiếp tuyến cùng xuất phát từ một đỉnh dài bằng nhau.'];
});
family(["g9-geo-tangent-chord-angle|Góc tạo bởi tia tiếp tuyến và dây cung",
  "g9-geo-tangent-chord-angle|Góc có đỉnh ở bên trong đường tròn",
  "g9-geo-tangent-chord-angle|Góc có đỉnh ở bên ngoài đường tròn",
  "g9-geo-circle-complete|Loại 3: Góc tiếp tuyến – dây cung",
  "g9-geo-circle-complete|Loại 4: Góc có đỉnh bên trong",
  "g9-geo-circle-complete|Loại 5: Góc có đỉnh bên ngoài","g9-geo-power-point|Phương tích điểm M ngoài đường tròn (2 cát tuyến)",
  "g9-geo-power-point|Phương tích điểm M trong đường tròn (2 dây cung)",
  "g9-geo-power-point|Dấu đại số của phương tích",
  "imo-geo-radical-axis-center|Phương tích của điểm đối với đường tròn",
  "imo-geo-radical-axis-center|Bổ đề hiệu hai phương tích (IMO)",
  "imo-geo-radical-axis-center|Điều kiện 4 điểm đồng viên bằng phương tích"],['Vị trí điểm hoặc góc',1,8,4],fixed,(g,x,_y,k)=>{
 const t=x*.14;
 g.circle(O,1);g.point(O,'O');
 if(k===0||k===3){const B=polar(1,t*2),A=new V(1);g.edge(A,B,green);g.edge(A,new V(1,1.5),amber);g.point(A,'A');g.point(B,'B');if(k===3)g.polygon([A,B,new V(-1)],'ABC');return [fmt(t/rad)+'°','Góc tiếp tuyến và dây bằng nửa số đo cung bị chắn.'];}
 const outside=[2,5,6].includes(k),m=outside?1+x/5:k===7||k===11?x/10:x/5,P=new V(m),v=m*m-1;
 const T=k<6&&!outside?new V(x/12):P;
 g.point(T,'M');const angles=[0,(k===4||k===5?.65:.9)*Math.asin(1/Math.max(T.x,1))];
 angles.forEach((a,i)=>{
  const q=T.x*cos(a),d=sqrt(Math.max(0,1-(T.x*sin(a))**2)),A=join(T,polar(-q-d,a)),B=join(T,polar(-q+d,a));
  g.edge(A,T,i?green:blue);g.edge(B,T,i?green:blue);g.point(A,i?'C':'A');g.point(B,i?'D':'B');
 });
 if(k===10){g.circle(new V(-1),1,green);return ['Hiệu phương tích = '+fmt(-2*m-1),'Hai đường tròn cùng bán kính có tâm cách nhau 1.'];}
 if(k===6)g.edge(O,P,amber);
 if(k===11)g.circle(O,.8,blue);
 if(k===8)g.circle(P,.13,pink);
 if(k<6)return ['Góc tại M = '+fmt(angles[1]/rad)+'°',outside?'Nửa hiệu số đo hai cung bị chắn.':'Nửa tổng số đo hai cung chắn góc và góc đối đỉnh.'];
 if(k===8||k===9)mark(g,O,P,'OM');
 return ['Phương tích = '+fmt(v),'OM² − 1. '+(k===11?'Tích hai đoạn có hướng bằng nhau trên cả hai cát tuyến.':v<0?'M nằm trong đường tròn.':v?'M nằm ngoài đường tròn.':'M thuộc đường tròn.')];
});
