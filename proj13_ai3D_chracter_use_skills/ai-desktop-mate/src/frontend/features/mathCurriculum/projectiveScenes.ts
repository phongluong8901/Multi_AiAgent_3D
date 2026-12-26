import {register,fixed,type Axis} from './sceneKit';
import {V,O,rad,mix,polar,seq,blue,green,pink,purple,amber,valueText as fmt,type Point} from './diagram';
import {family,mark,arc,join,foot,ring,dist,pi,sqrt} from './sceneTools';
const angle:Axis=['Góc quay (độ)',15,65,35,5];
function cross(a:Point,b:Point,c:Point,d:Point){
 const u=b.clone().sub(a),v=d.clone().sub(c);
 const den=u.x*v.y-u.y*v.x;
 if(Math.abs(den)<1e-9)throw Error('Hai đường song song');
 return mix(a,b,((c.x-a.x)*v.y-(c.y-a.y)*v.x)/den);
}
family(["g10-geo-menelaus|Kết hợp Ceva + Menelaus tạo hàng điểm điều hòa",
  ["imo-geo-symmedian-isogonal|Định lý Steinbart / Tứ giác điều hòa",'x'],
  ["trans-geometry-dual-inversion|Chuyển 4 điểm đồng viên sang tỉ số kép phức",'x'],"imo-geo-inversion|Bảo toàn tỉ số kép (Cross-ratio)",["imo-geo-harmonic-pole-polar|Định nghĩa Hàng điểm điều hòa",'y'],
  "imo-geo-projective-cross-ratio|Công thức sin của chùm tia tỉ số kép","imo-geo-harmonic-pole-polar|Chùm điều hòa & Tia phân giác",["imo-geo-projective-cross-ratio|Tỉ số kép trên đường tròn (Định lý Steiner)",'x']],['Tỉ số',2,6,3],angle,(g,x,y,k)=>{
 const A=new V(-1),B=new V(1),C=mix(A,B,x/(x+1)),D=mix(A,B,x/(x-1)),P=new V(.2,1+y/50);
 const pts=[A,B,C,D];
 if([1,2,7].includes(k)){
  const p=[new V(1),polar(1,y*rad),new V(-1),polar(1,-y*rad)];
  g.circle(O,1);g.polygon(p,'ABCD');
  if(k===2)mark(g,p[0],p[3],'z₁−z₄');
  if(k===7||k===2){const M=polar(1,2);g.point(M,'M');p.forEach(v=>g.edge(M,v,green));}
  if(k===1)g.edge(p[0],p[2],amber);
  return ['AB·CD / (AD·BC) = 1','Bốn điểm trên đường tròn. Hai tích cạnh đối bằng nhau, tỉ số kép điều hòa.'];
 }
 g.edge(A,D);pts.forEach((p,i)=>{g.point(p,'ABCD'[i]);if(k!==4)g.edge(P,p,green);});
 if(k===5)g.circle(P,.3,amber);
 if(k===3){const a=new V(-2,-.5),b=new V(3,-.5);g.edge(a,b);pts.forEach(p=>g.edge(P,cross(P,p,a,b),amber));}
 if(k===6){const Q=polar(sqrt(C.x*D.x),y*rad);g.edge(Q,C,amber);g.edge(Q,D,amber);}
 return ['(A,B;C,D) = −1','C chia trong và D chia ngoài theo cùng tỉ lệ '+x+'.'];
});
family(["imo-geo-harmonic-pole-polar|Định lý La Hire (Cực - Đối cực)","trans-geometry-dual-inversion|Đối ngẫu Cực - Đối cực: Thẳng hàng ↔ Đồng quy"],['Khoảng cách',1.2,3,2,.2],angle,(g,x,y,k)=>{
 const P=new V(x),Q=new V(1/x,y/40);
 g.circle(O,1);g.point(P,'P');g.point(Q,'Q');
 g.edge(new V(1/x,-2),new V(1/x,2));
 for(const q of k?[Q,new V(1/x,-1),new V(1/x,2)]:[Q])g.edge(P,mix(P,new V(0,1/q.y),1.5),green);
 return ['OP · OQ (tích vô hướng) = 1',k?'Các cực của một hàng điểm cho các đường đồng quy tại P.':'Q thuộc đối cực của P và ngược lại.'];
});
family(["imo-geo-harmonic-pole-polar|Định lý Pascal (Lục giác nội tiếp)","imo-geo-harmonic-pole-polar|Định lý Brianchon (Lục giác ngoại tiếp)","imo-geo-harmonic-pole-polar|Định lý Brokard (Tứ giác nội tiếp)","imo-geo-projective-cross-ratio|Định lý Desargues về phép đối hợp (DDIT)"],angle,fixed,(g,x,_y,k)=>{
 const p=(k===0?[0,128,55,218,300,167+x/3]:[0,55,132,174,242,293]).map(v=>polar(1,(v+(k===0?0:x))*rad));g.circle(O,1);
 if(k===1){
  const q=p.map((a,i)=>{const b=p[(i+1)%6];return mix(a,b,.5).multiplyScalar(2/(1+a.dot(b)));});
  g.polygon(q,'ABCDEF');for(let j=0;j<3;j++)g.edge(q[j],q[j+3],green);g.point(cross(q[0],q[3],q[1],q[4]),'P');
  return ['Ba đường chéo đồng quy','Sáu cạnh đều là các tiếp tuyến.'];
 }
 if(k===0){
  g.polygon(p,'ABCDEF');const q=seq(3,j=>cross(p[j],p[j+1],p[j+3],p[(j+4)%6]));
  q.forEach((v,j)=>{g.point(v,'PQR'[j]);g.edge(v,p[j],amber);g.edge(v,p[j+3],purple);});const longest=q.flatMap(a=>q.map(b=>({a,b,d:dist(a,b)}))).sort((a,b)=>b.d-a.d)[0];g.edge(longest.a,longest.b,green);
  const error=dist(q[0],foot(q[0],q[1],q[2]));
  return ['Khoảng cách P đến QR = '+fmt(error),'Thay đổi đỉnh F. P = AB ∩ DE, Q = BC ∩ EF và R = CD ∩ FA.'];
 }
 const [A,B,C,D]=[p[0],p[1],p[2],p[4]];g.polygon([A,B,C,D],'ABCD');
 const pairs=[[A,B,C,D],[A,D,B,C],[A,C,B,D]];
 if(k===2){const q=pairs.map(([a,b,c,d])=>cross(a,b,c,d));g.polygon(q,'XYZ',green);
 return ['X, Y, Z là ba điểm chéo','Mỗi cạnh của tam giác chéo là đối cực của đỉnh còn lại đối với đường tròn.'];}
 const u=polar(1,x*rad+.41),v=u.clone().negate();g.edge(u,v,purple);
 pairs.forEach(([a,b,c,d],i)=>[cross(a,b,u,v),cross(c,d,u,v)].forEach(w=>g.point(w,String(i+1),[amber,blue,green][i])));
 return ['Ba cặp điểm đối hợp','Mỗi cặp là giao của đường cắt với hai cạnh đối.'];
});
register("imo-geo-harmonic-pole-polar|Định lý Desargues (Hai tam giác phối cảnh)",angle,fixed,(g,x)=>{
 const p=[new V(1,1),new V(2,-1),new V(3,.5)],t=1+x/100;
 const q=p.map(v=>v.clone().multiplyScalar(t/(1+v.x*.08)));
 g.polygon(p,'ABC');g.polygon(q,'DEF',green);
 p.forEach((v,i)=>g.edge(O,mix(v,q[i],1),purple));g.point(O,'O');
 p.forEach((v,i)=>{const j=(i+1)%3;g.point(cross(v,p[j],q[i],q[j]),'XYZ'[i]);});
 return ['Hai tam giác phối cảnh','Ba giao điểm cạnh tương ứng nằm trên đường thẳng X = '+fmt((t-1)/.08)+'.'];
});
family(["imo-geo-spiral-similarity","imo-geo-spiral-similarity|Dựng tâm vị tự quay (Điểm Miquel)"],angle,['Tỉ số',1.2,2,1.5,.1],(g,x,y,k)=>{
 const A=new V(1),B=new V(.25,1),rot=(p:Point)=>p.clone().applyAxisAngle(new V(0,0,1),x*rad).multiplyScalar(y),C=rot(A),D=rot(B);
 g.polygon([O,A,B],'OAB');g.polygon([O,C,D],'OCD',green);
 if(k)g.edge(A,C,amber);else arc(g,.6,0,x*rad);
 return ['OC / OA = OD / OB = '+fmt(y),'Quay quanh O góc '+x+'° rồi nhân độ dài với cùng hệ số.'];
});
// Hình chiếu dùng đúng thứ tự D trên BC, E trên CA và F trên AB.
function pedal(g:Parameters<typeof mark>[0],x:number,rho:number,k:number):[string,string]{
 const p=[polar(1,0),polar(1,2.14),polar(1,4.46)];
 const P=polar(rho,(x+12)*rad),project=(z:Point)=>p.map((_,i)=>foot(z,p[(i+1)%3],p[(i+2)%3]));
 const q=project(P);
 g.circle(O,1);g.polygon(p,'ABC');g.point(O,'O',blue);g.edge(O,P,blue,.6);g.point(P,'P');
 q.forEach((v,i)=>{
   const a=p[(i+1)%3],b=p[(i+2)%3];
   if(v.clone().sub(a).dot(v.clone().sub(b))>1e-8)g.path([v,dist(v,a)<dist(v,b)?a:b],blue,.55);
   g.edge(P,v,green);g.point(v,'DEF'[i],green);
 });
 const area=([a,b,c]:Point[])=>Math.abs((b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y))/2;
 const ratio=area(q)/area(p);
 if(ratio<1e-9){
   const path=(ps:Point[],color:number)=>{
     const v=ps[0],u=ps.reduce((a,b)=>dist(b,v)>dist(a,v)?b:a,v).clone().sub(v).normalize();
     const t=ps.map(a=>a.clone().sub(v).dot(u));
     g.edge(v.clone().addScaledVector(u,Math.min(...t)-.32),v.clone().addScaledVector(u,Math.max(...t)+.32),color);
   };
   path(q,amber);
   if(!k){
     const h=p.reduce((v,z)=>v.add(z),new V());
     g.point(h,'H');g.circle(mix(O,h),.5);g.point(mix(P,h),'N');
   }
   if(k===2)path(q.map(v=>mix(P,v,2)),purple);
   if(k===3)path(project(polar(1,pi)),pink);
   if(k<4)return [k===3?'Góc giữa hai đường = '+fmt(Math.abs(180-x-12)/2)+'°':'D, E, F thẳng hàng',
    ['N là trung điểm PH, thuộc cả đường Simson và đường tròn chín điểm.',
     'OP = R. Đổi OP/R để kiểm tra chiều đảo của định lý Simson.',
     'Đường Steiner là ảnh của đường Simson qua phép vị tự tâm P tỉ số 2.',
     'Góc giữa hai đường Simson bằng nửa số đo cung nhỏ nối hai điểm nguồn.'][k]];
 }else g.polygon(q,'',green);
 if(k===1)return ['D, E, F không thẳng hàng','OP/R = '+fmt(rho)+' · SDEF/SABC = '+fmt(ratio)+'. Đặt tỉ số bán kính bằng 1 để ba chân thẳng hàng.'];
 if(k===4)return ['SDEF / SABC = '+fmt(ratio),'Đo diện tích từ ba hình chiếu · |1 − (OP/R)²| / 4 = '+fmt(Math.abs(1-rho*rho)/4)+'.'];
 if(k===5){mark(g,q[1],q[2],'EF');return ['EF = '+fmt(dist(q[1],q[2])),'So sánh PA × BC / (2R) = '+fmt(dist(P,p[0])*dist(p[1],p[2])/2)+'.'];}
 const bary=p.map((_,i)=>{
   const a=p[(i+1)%3],b=p[(i+2)%3];
   return b.clone().sub(a).cross(P.clone().sub(a)).z;
 });
 const w=p.map((_,i)=>dist(p[(i+1)%3],p[(i+2)%3])**2*bary[(i+1)%3]*bary[(i+2)%3]);
 const sum=w.reduce((a,b)=>a+b,0);
 if(Math.abs(sum)<1e-8)return ['Cấu hình suy biến','Thay đổi góc để có điểm liên hợp hữu hạn.'];
 const U=p.reduce((v,z,i)=>v.addScaledVector(z,w[i]/sum),new V()),center=mix(P,U);
 const Q=project(U);g.polygon(Q,'XYZ',purple);g.point(U,'P′',purple);
 g.circle(center,dist(center,q[0]),amber);
 return ['Sáu chân chiếu đồng viên','Tâm là trung điểm PP′. Hai tam giác bàn đạp được tô khác màu.'];
}
register("imo-geo-simson-miquel|Giao điểm Simson và đường tròn 9 điểm",angle,fixed,(g,x,r)=>pedal(g,x,r,0));
register("imo-geo-simson-miquel|Định lý Simson",angle,['OP / R',0,1.6,1,.05],(g,x,r)=>pedal(g,x,r,1));
register("imo-geo-simson-miquel|Định lý Đường thẳng Steiner",angle,fixed,(g,x,r)=>pedal(g,x,r,2));
register("imo-geo-simson-miquel|Góc giữa hai đường thẳng Simson",angle,fixed,(g,x,r)=>pedal(g,x,r,3));
register("imo-geo-simson-miquel|Diện tích tam giác bàn đạp (Euler)",angle,['OP / R',0,1.6,0.6,.05],(g,x,r)=>pedal(g,x,r,4));
register("imo-geo-simson-miquel|Tam giác bàn đạp & Độ dài cạnh",angle,['OP / R',0,1.6,0.6,.05],(g,x,r)=>pedal(g,x,r,5));
register("imo-geo-symmedian-isogonal|Định lý đường tròn bàn đạp liên hợp đẳng giác",angle,fixed,(g,x)=>pedal(g,x,.35,6));
register("imo-geo-simson-miquel|Định lý Miquel cho tam giác",angle,fixed,(g,x)=>{
 const p=ring(3),q=p.map((a,i)=>mix(a,p[(i+1)%3],i===0?x/100:.5));
 g.polygon(p,'ABC');g.polygon(q,'DEF',green);
 const centers=p.map((a,i)=>{
  const b=q[i],c=q[(i+2)%3],perp=(v:Point)=>new V(a.y-v.y,v.x-a.x);
  const u=mix(a,b),v=mix(a,c),z=cross(u,join(u,perp(b)),v,join(v,perp(c)));
  g.circle(z,dist(a,z),[green,amber,purple][i]);return z;
 });
 g.point(mix(q[0],foot(q[0],centers[0],centers[1]),2),'M');
 return ['Điểm Miquel M','Ba đường tròn qua mỗi đỉnh và hai điểm trên hai cạnh kề có điểm chung M.'];
});
