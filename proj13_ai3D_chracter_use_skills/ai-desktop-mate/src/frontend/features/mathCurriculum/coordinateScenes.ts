import {register,fixed,type Axis} from './sceneKit';
import {V,O,rad,tau,mix,polar,seq,blue,green,pink,purple,amber,valueText as fmt,type Point} from './diagram';
import {family,arc,chart,axis,join,foot,dist,cos,sin,pi,sqrt,mark} from './sceneTools';
const a:Axis=['Tham số a',2,5,3],t:Axis=['Góc (độ)',15,75,45,5];
register("g10-alg-radical-abs-eq",a,fixed,(g,x)=>{
 chart(g,[u=>sqrt(u+x),u=>u],-x,4,(1+sqrt(1+4*x))/2,['Căn','y']);
 return ['Nghiệm '+fmt((1+sqrt(1+4*x))/2),'√(u+a) = u đòi hỏi u ≥ 0. Loại nghiệm âm sau bình phương.'];
});
family(["g10-geo-oxy-conics-complete|PT Tổng quát & Tham số đường thẳng",
  ["g10-geo-oxy-conics-complete|PT Đoạn chắn trên 2 trục",'y'],
  "g10-geo-oxy-conics-complete|Khoảng cách điểm tới đường thẳng",
  "g10-geo-oxy-conics-complete|Góc giữa hai đường thẳng"],a,t,(g,x,y,k)=>{
 const A=new V(x),B=new V(0,3),P=polar(x,y*rad),T=foot(P,A,B);axis(g,5,5);
 g.edge(mix(A,B,-.3),mix(B,A,-.3));
 if(k===0)mark(g,A,mix(A,B,y/75),'t',amber);
 if(k===1){g.point(A,'A');g.point(B,'B');}
 if(k===2){g.point(P,'P');g.point(T,'H');g.edge(P,T,green);}
 if(k===3)g.edge(O,P,green);
 return [['3X + '+x+'Y = '+3*x,'X/'+x+' + Y/3 = 1','PH = '+fmt(dist(P,T)),fmt(Math.acos(Math.abs(P.clone().normalize().dot(B.clone().sub(A).normalize())))/rad)+'°'][k],
 ['Đi từ A tới B theo vectơ (−a, 3).','Hai giao điểm trên các trục xác định đường thẳng.','H là chân vuông góc.','Lấy góc nhỏ giữa hai phương.'][k]];
});
family(["g10-geo-oxy-conics-complete|Elip chính tắc","g10-geo-oxy-conics-complete|Bán kính qua tiêu Elip",
  "g10-geo-oxy-conics-complete|Diện tích hình Elip",
  "g10-geo-oxy-conics-complete|Tính chất quang học Elip & Parabol",["g10-geo-oxy-conics-complete|Tiệm cận Hypebol",'y'],
  "g10-geo-oxy-conics-complete|Tiếp tuyến Elip & Hypebol tại M0",
  "g10-geo-oxy-conics-complete|Định nghĩa chung Conic qua đường chuẩn"],a,t,(g,x,y,k)=>{
 const b=x*.7,c=sqrt(x*x-b*b),F=new V(c),H=new V(-c),P=new V(x*cos(y*rad),b*sin(y*rad));
 if(k===4){
  for(const s of [-1,1]){g.path(seq(81,j=>{const t=j/25-1.6;return new V(s*x*Math.cosh(t),b*Math.sinh(t))}));g.edge(new V(-3*x,-s*3*b),new V(3*x,s*3*b),green);}
  return ['Y = ±0,7X','Các nhánh tiến sát hai tiệm cận.'];
 }
 g.circle(O,x,blue,true,b);g.point(P,'M');
 if(k===2)g.face(seq(81,i=>new V(x*cos(tau*i/80),b*sin(tau*i/80))),green);
 if(k===0||k===2){mark(g,O,new V(x),'a');mark(g,O,new V(0,b),'b');}
 if(k===3)arc(g,.3,0,y*rad,purple,P);
 if(k===5||k===3){const u=new V(-x*sin(y*rad),b*cos(y*rad));g.edge(join(P,u),P.clone().sub(u),amber);}
 if(k===6){const d=x*x/c;g.edge(new V(d,-b),new V(d,b),purple);mark(g,P,new V(d,P.y),'MH');}
 if(k!==2){g.edge(F,P,green);g.point(F,'F');if(k!==6)g.edge(H,P,green);}
 return [['a = '+x+' · b = '+fmt(b),'MF = '+fmt(dist(P,F)),'S = '+fmt(pi*x*b),'MF + MF′ = '+2*x,'','X·'+fmt(P.x/x**2)+' + Y·'+fmt(P.y/b**2)+' = 1','MF / MH = '+fmt(c/x)][k],['Tổng khoảng cách tới hai tiêu điểm bằng 2a.','MF = a − eX.','Co hình tròn theo tỉ lệ b/a.','Tiếp tuyến tạo hai góc phản xạ bằng nhau.','','Tiếp tuyến tại M của elip.','Đường chuẩn có phương trình X = a²/c.'][k]];
});
register("g10-alg-linear-prog|Nhận diện vô nghiệm",a,fixed,(g,x)=>{
 axis(g,6,5);g.edge(new V(x,-2),new V(x,4));g.edge(new V(x+1,-2),new V(x+1,4),pink);
 return ['Miền rỗng','X ≤ '+x+' và X ≥ '+(x+1)+' không thể đồng thời đúng.'];
});
register("g10-alg-linear-prog|Điều kiện miền nghiệm là đa giác lồi bị chặn",['Hệ số của Y',-1,2,1],['Giới hạn c',2,6,4],(g,b,c)=>{
 axis(g,7,7);
 if(b>0){
   const X=new V(c),Y=new V(0,c/b);
   g.polygon([O,X,Y],'OAB',green);
   return ['Miền bị chặn · S = '+fmt(c*c/(2*b)),'X + '+b+'Y ≤ '+c+' trong góc phần tư thứ nhất. Đặt hệ số Y bằng 0 để bỏ giới hạn trên theo trục đứng.'];
 }
 const D=new V(c),T=new V(c-6*b,6);
 g.face([O,D,T,new V(0,6)],blue);g.edge(D,T,green);g.edge(O,new V(0,7),pink);
 g.point(new V(0,5),'(0,t)',pink);
 return ['Miền không bị chặn','X '+(b?'− Y ':'')+'≤ '+c+'. Mọi điểm (0,t) với t ≥ 0 đều thỏa. Màu nền chỉ biểu diễn phần trong khung.'];
});
family(["g10-alg-linear-prog|Cách thử nửa mặt phẳng nghiệm",
  "g10-alg-linear-prog|Định lý Cực trị Quy hoạch tuyến tính",
  ["g10-alg-linear-prog|Tìm tọa độ đỉnh bằng hệ bậc nhất 2 ẩn",'xy'],
  "g10-alg-linear-prog|Đường đồng mức hàm mục tiêu"],a,['Hệ số b',1,5,2],(g,x,y,k)=>{
 axis(g,6,6);const A=new V(5),B=new V(0,5),C=new V(3,2),D=new V(3);
 if(k===0){g.edge(A,B);g.point(new V(x,y),'M',x+y<=5?green:pink);return [x+y<=5?'Thuộc miền nghiệm':'Ngoài miền nghiệm','Thay M vào X+Y ≤ 5.'];}
 g.polygon([O,D,C,B],'OACB');
 if(k===2){g.edge(A,B,green);mark(g,D,C,'X=3');return ['C = (3, 2)','Giao của X = 3 và X + Y = 5 thỏa cả bốn điều kiện.'];}
 const m=Math.max(5*y,3*x+2*y);
 if(k===1){
   if(x===y)g.edge(C,B,amber,2);
   else g.point(x>y?C:B,'Max');
 }else g.edge(new V(m/x),new V(0,m/y),amber);
 return ['max(aX+bY) = '+m,x===y?'Mọi điểm trên đoạn BC cùng đạt cực đại.':'X, Y ≥ 0, X ≤ 3, X + Y ≤ 5. So sánh giá trị tại bốn đỉnh.'];
});
family([["imo-geo-inversion|Định nghĩa phép nghịch đảo",'y'],
  ["imo-geo-inversion|Nghịch đảo đường tròn không qua O",'y'],
  "imo-geo-inversion|Nghịch đảo đối xứng √bc (IMO)","imo-geo-inversion|Công thức khoảng cách nghịch đảo",
  ["imo-geo-inversion|Bổ đề tiếp tuyến qua nghịch đảo",'y'],["imo-geo-inversion|Nghịch đảo đường thẳng không qua O",'y'],
  ["imo-geo-inversion|Đường tròn Apollonius qua nghịch đảo",'y'],
  "trans-geometry-dual-inversion|Chuyển đối trung ↔ trung tuyến qua nghịch đảo √bc"],['OP',1.5,4,3,.25],['Góc POQ',20,75,45,5],(g,x,y,k)=>{
 const r=k===2||k===7?sqrt(2*x):2,P=new V(x),Q=polar(2,y*rad);
 const inv=(p:Point)=>p.clone().multiplyScalar(r*r/p.lengthSq());
 const U=inv(P),W=inv(Q);
 g.circle(O,r);g.point(O,'O');g.edge(O,P);g.edge(O,U,green);g.point(P,'P');g.point(U,'P′',green);
 if(k===1){const d=r*r/(x*x-1);g.circle(P,1);g.circle(new V(x*d),d,green);return ['R′ = '+fmt(d),'Hai tâm và O thẳng hàng.'];}
 if(k===5){g.edge(new V(x,-3),new V(x,3));g.circle(mix(O,U),U.x/2,green);return ['Đường kính ảnh '+fmt(U.x),'Ảnh của đường thẳng không qua O là đường tròn bỏ O.'];}
 if(k===4){g.circle(new V(x+1),1);g.edge(new V(x,-2),new V(x,2),amber);g.circle(new V(2/x),2/x,green);return ['Tiếp xúc tại P′','Đường tròn và tiếp tuyến biến thành hai đường tròn tiếp xúc.'];}
 if(k===6){const a=.5;g.circle(new V(-x/3),2*x/3,green);return ['MO / MP = '+a,'Tập điểm M là đường tròn Apollonius tâm (−OP/3, 0).'];}
 if(k>1){g.edge(P,Q);g.edge(U,W,green);g.point(Q,'Q');g.point(W,'Q′');}
 if(k===7){const M=mix(P,Q);g.edge(O,M,amber);g.edge(O,inv(M),purple);}
 return [k===3?'P′Q′ = '+fmt(dist(U,W)):'OP · OP′ = '+fmt(r*r),k===3?'Nhân PQ với R²/(OP·OQ).':k===7?'Trung tuyến và đối trung liên hệ qua phép nghịch đảo kết hợp đối xứng qua phân giác.':'Hai điểm cùng phía so với O, tích khoảng cách bằng bình phương bán kính.'];
});
family([["imo-geo-inversion|Đường tròn trực giao bất biến",'x'],
  "imo-geo-radical-axis-center|Trục đẳng phương hai đường tròn",
  "imo-geo-radical-axis-center|Định lý Tâm đẳng phương",
  ["imo-geo-radical-axis-center|Định lý Monge-D'Alembert",'xy'],
  ["imo-geo-radical-axis-center|Hai đường tròn trực giao",'x'],
  "imo-geo-radical-axis-center|Đường tròn trực giao với 3 đường tròn",
  ["imo-geo-projective-cross-ratio|Định lý trục đẳng phương đồng trục (Coaxal)",'x']],['Góc ở tâm',65,110,90,5],['Bán kính',1,3,2,.25],(g,x,y,k)=>{
 const centers=[new V(2*y),polar(2*y,x*rad),new V(-2*y)],r=sqrt(3)*y;
 if(k===3){const p=[O,new V(5),new V(2,4)],rs=[1,1.5,2],q=p.map((v,i)=>mix(v,p[(i+1)%3],rs[i]/(rs[i]-rs[(i+1)%3])));
 p.forEach((v,i)=>{g.circle(v,rs[i]);g.edge(q[i],p[(i+1)%3],green);g.point(q[i],String(i+1));});g.path([q[0],q[1],q[2]],amber);return ['Ba tâm vị tự ngoài thẳng hàng','Các tỉ số bán kính xác định ba tâm trên các đường nối tâm.'];}
 if(k===6){for(let i=1;i<=3;i++)g.circle(new V(i),sqrt(i*i+y*y),[blue,green,purple][i-1]);g.edge(new V(0,-y),new V(0,y),amber);return ['Trục chung X = 0','Ba đường tròn cùng đi qua (0, ±r).'];}
 const count=k===2||k===5?3:k===1?2:1;
 for(let i=0;i<count;i++){const c=centers[i];g.circle(c,r,[blue,green,purple][i]);g.point(c,'I'+(i+1));if(k===1||k===2)g.edge(O,mix(c,centers[(i+1)%count]),amber);}
 if(k===4)mark(g,O,centers[0],'OI');
 if(k!==1&&k!==2)g.circle(O,y,amber);
 g.point(O,'O');return [k===1||k===2?'Phương tích tại O = '+fmt(y*y):'OI² = R² + r² = '+fmt(4*y*y),'Các tâm cách O cùng một khoảng, bán kính đường tròn trực giao là '+y+'.'];
});
