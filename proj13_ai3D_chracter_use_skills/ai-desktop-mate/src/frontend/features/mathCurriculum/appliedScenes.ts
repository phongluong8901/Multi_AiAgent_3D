import {applied} from './appliedLessons';

import {register,rectangle,type Axis} from './sceneKit';
import {V,O,green,pink,blue,amber,seq,polar,tau,rad,valueText as f,type Diagram} from './diagram';
import {dots,frac,mark,arc,chart,foot,axis} from './sceneTools';

type Draw=(g:Diagram,x:number,y:number,value:number)=>void;
const draw:Record<string,Draw>={};
const labels:Record<string,[string,string]>={};
function show(key:string,xLabel:string,yLabel:string,render:Draw){
 labels[key]=[xLabel,yLabel];draw[key]=render;
}
function tile(g:Diagram,w:number,y:number,color=blue,x=0){
 if(w>0)rectangle(g,x,y,w,.8,color);
}
function clock(g:Diagram,part:number,total:number){
 g.circle(O,1);const at=(i:number)=>polar(1,Math.PI/2-tau*i/total);
 for(let i=0;i<total;i+=5)g.point(at(i),String(i),blue,.5);
 g.edge(O,at(part),green);arc(g,.8,Math.PI/2,Math.PI/2-tau*part/total,amber);
}
// Mỗi hàng hoặc vạch tương ứng một đơn vị đếm của đề.
show('tens','Bó chục','Que rời',(g,x,y)=>{
 for(let i=0;i<x;i++)tile(g,10,i,blue,-.5);
 dots(g,10*x,10,green,0,.4);dots(g,y,10,amber,0,x+1);
});
show('steps','Vạch đầu','Số bước',(g,x,y)=>{
 g.edge(O,new V(x+y+1));
 for(let i=0;i<=x+y;i++)g.point(new V(i),i===x||i===x+y?String(i):'',i<x?blue:amber,.7);
 for(let j=0;j<y;j++)arc(g,.5,0,Math.PI,green,new V(x+j+.5));
});
show('pairs','Số đôi','Chiếc lẻ',(g,x,y)=>{
 for(let i=0;i<x;i++){g.edge(new V(i),new V(i,1));g.point(new V(i));g.point(new V(i,1));}
 if(y)g.point(new V(x+.5),'Lẻ',pink);
});
show('coins','Nhóm 5','Nhóm 2',(g,x,y)=>{
 for(let i=0;i<x;i++){g.circle(new V(i,2),.45);g.point(new V(i,2),'5');}
 for(let i=0;i<y;i++){g.circle(new V(i),.36,green);g.point(new V(i),'2',green);}
});
show('hundreds','Trăm','Chục',(g,x,y)=>{
 for(let i=0;i<x;i++){
  const u=i%3*4,v=Math.floor(i/3)*4;
  rectangle(g,u,v,3,3);for(let j=1;j<10;j++){g.path([new V(u+j*.3,v),new V(u+j*.3,v+3)]);g.path([new V(u,v+j*.3),new V(u+3,v+j*.3)]);}
 }
 for(let j=0;j<y;j++)rectangle(g,13,j,.3,.9,green);
 for(let j=0;j<5;j++)g.point(new V(15,j*.65),'',amber,.7);
});
show('money','Số tờ 5','Số tờ 2',(g,x,y,z)=>{
 tile(g,x,0);tile(g,2*y/5,0,amber,x);tile(g,z/5,0,green,x+2*y/5);g.point(new V(10,2),'100');
 g.point(new V(20-z/10,.4),'Trả lại',green);
});
show('table','Số hàng','Mỗi hàng',(g,x,y)=>{dots(g,x*y,y);for(let i=0;i<x;i++)tile(g,y,i-.4,green,-.5);});
show('days','Số tuần','Ngày lẻ',(g,x,y)=>{
 for(let i=0;i<x;i++)for(let j=0;j<7;j++)rectangle(g,j,-i,.9,.9);
 for(let j=0;j<y;j++)rectangle(g,j,-x,.9,.9,amber);
});
show('clock','Giờ','Phút',(g,x,y)=>{
 clock(g,y,60);g.edge(O,polar(.56,Math.PI/2-tau*(x+y/60)/12),amber,2);
});
show('bars','Biểu tượng cột A','Biểu tượng cột B',(g,x,y)=>{
 dots(g,3*x,3);dots(g,3*y,3,green,5);g.point(new V(1,-1),'A');g.point(new V(6,-1),'B');
});
show('triangle','Cạnh bên','Cạnh đáy',(g,x,y)=>{
 const A=new V(-y/2),B=new V(y/2),C=new V(0,Math.sqrt(x*x-y*y/4));g.polygon([A,B,C],'ABC');g.edge(A,B,amber);
});
show('rectborder','Chiều dài','Chiều rộng',(g,x,y)=>{
 const a=x/2-1,b=x/2+1;g.path([new V(a),O,new V(0,y),new V(x,y),new V(x),new V(b)]);
 g.point(new V(a),'A');g.point(new V(b),'B');g.point(new V(x/2,-1),'Cổng 2 m');
});
show('distance','Kilômét','Mét lẻ',(g,x,y)=>{
 for(let i=0;i<x;i++)tile(g,2,0,blue,2*i);tile(g,y/500,0,green,2*x);g.point(new V(2*x+y/500,1.2),y+' m');
});
show('seconds','Phút','Giây',(g,x,y)=>{
 clock(g,y,60);for(let i=0;i<x;i++)g.circle(new V(1.6+i%5*.5,.85-Math.floor(i/5)*.5),.18,green);
});
show('share','Số hộp','Viên mỗi hộp',(g,x,y)=>{
 dots(g,2*y,y,pink);dots(g,(x-2)*y,y,green,0,2);for(let j=0;j<y;j++)rectangle(g,j-.4,1.6,.8,x-2,green);
});
show('rise','Giá trị đầu','Thêm',(g,x,y)=>{
 for(let i=0;i<3;i++)tile(g,4,0,blue,i*4);tile(g,4*y/x,0,amber,12);g.point(new V(2,1.4),'x = '+x);
});
show('grid','Hàng','Cột',(g,x,y)=>{
 for(let i=0;i<x;i++)for(let j=0;j<y;j++)g.point(new V(j,i),'',!i||!j||i===x-1||j===y-1?amber:blue,1.2);
 rectangle(g,.5,.5,y-2,x-2);
});
show('fractionpart','Toàn phần','Số phần tám',(g,x,y)=>{
 frac(g,y,8,0);g.point(new V(.5,.25),'8 phần = '+x);g.edge(O,new V(y/8),amber,2);
});
show('decompose','Số thùng','Thiếu mỗi thùng',(g,x,y)=>{
 for(let i=0;i<x;i++){tile(g,(100-y)/5,i);tile(g,y/5,i,pink,(100-y)/5);}
});
show('same_den','Tử đầu','Tử trừ',(g,x,y)=>{
 frac(g,x,12,.42);frac(g,y,12,.21);frac(g,x-y,12,0);
});
show('speedavg','Hai ngày đầu (kg)','Ba ngày sau (kg)',(g,x,y,z)=>{
 const w=Math.max(x,y)/5;for(let i=0;i<5;i++)rectangle(g,w*i,0,.92*w,i<2?x:y,i<2?blue:green);
 g.edge(new V(0,z),new V(w*5,z),amber,2);g.point(new V(w*5,z),'TB');
});
show('rates','Giá đầu','Giá mới',(g,x,y)=>{
 tile(g,10,2);tile(g,10*y/x,0,y>=x?green:pink);g.edge(new V(10,-.5),new V(10,3),amber);g.point(new V(10,3),'100%');
});
show('triangle_area','Đáy','Đường cao',(g,x,y)=>{
 const P=new V(x/3,y);g.polygon([O,new V(x),P],'ABC');mark(g,new V(x/3),P,'h',green);rectangle(g,0,0,x,y,green);
});
show('tank','Chiều dài (dm)','Chiều rộng (dm)',(g,x,y)=>{
 const p=[O,new V(x),new V(x,0,y),new V(0,0,y)],q=p.map(v=>v.clone().add(new V(0,3)));
 g.polygon(p,'ABCD');g.polygon(q,'',green);p.forEach((v,i)=>g.edge(v,q[i]));g.face(q,green);mark(g,O,q[0],'3 dm');
});
show('neg','Điểm A','Điểm B',(g,x,y)=>{
 g.edge(new V(-10),new V(10));g.edge(new V(x),new V(y),amber,2);g.point(new V(x),x===y?'A = B':'A');if(x!==y)g.point(new V(y),'B');
});
show('ratio','Phần của A','Phần của B',(g,x,y)=>{
 for(let i=0;i<x+y;i++)tile(g,1,0,i<x?green:blue,i);
 g.edge(O,new V(x),amber,2);g.point(new V(x/2,1),'A');g.point(new V(x+y/2,1),'B');
});
show('inverse','Ngày công','Số người',(g,x,y)=>{
 chart(g,[t=>x/t],1,10,y,['Ngày']);
});
show('sample','Số bi đỏ','Số bi xanh',(g,x,y)=>{
 dots(g,x,6,pink);dots(g,y,6,blue,0,3);rectangle(g,-.5,-.5,6,5.2);
});
show('translation','Độ dời x','Độ dời y',(g,x,y)=>{
 const B=new V(x,y);axis(g,9,9);g.edge(O,B,amber);g.path([O,new V(x),B],green);g.point(O,x||y?'A':'A = B');if(x||y)g.point(B,'B');
});
show('poly','Cạnh cũ','Phần thêm',(g,x,y)=>{
 rectangle(g,0,0,x,x);rectangle(g,x,0,y,x,green);rectangle(g,0,x,x,y,green);rectangle(g,x,x,y,y,amber);
});
show('quadratic','Hệ số x','Hằng số y',(g,x,y)=>{
 const t=-x/2;chart(g,[u=>u*u+x*u+y],t-4,t+4,t,['Đỉnh']);
});
show('sector','Bán kính','Góc (°)',(g,x,y)=>{
 g.circle(O,x);const ps=arc(g,x,0,rad*y);g.face([O,...ps],green,.5);
 g.point(O,'O');g.point(ps[0],'A');g.point(ps[80],'B');g.edge(O,ps[0]);g.edge(O,ps[80]);
});
show('distance_line','Hoành độ','Tung độ',(g,x,y)=>{
 const P=new V(x,y),A=new V(-10,8.75),B=new V(10,-6.25),H=foot(P,A,B);
 g.edge(A,B);g.edge(P,H,amber);g.point(P,'M');g.point(H,'H',green);
});
show('variance','Số thứ nhất','Số thứ hai',(g,x,y)=>{
 const m=(x+y)/2,d=Math.abs(x-y)/2;
 g.edge(new V(m-1-d),new V(m+1+d));g.point(new V(m),'μ');
 if(d){rectangle(g,m-d,0,d,d);rectangle(g,m,0,d,d,green);g.point(new V(x),'x');g.point(new V(y),'y');}
});
show('conditional','Bi đỏ','Bi xanh',(g,x,y)=>{
 dots(g,x,12,pink);dots(g,y,12,blue,0,-1);dots(g,x-1,12,pink,0,-4);dots(g,y,12,blue,0,-5);
 g.point(new V(-2),'Lần 1');g.point(new V(-2,-4),'Sau đỏ');
});
show('annuity','Lãi suất (%)','Số năm',(g,x,y)=>{
 chart(g,[t=>100/(1+x/100)**t],0,10,y,['Vốn']);
});
show('partial','Điểm x','Cố định y',(g,x,y,z)=>{
 const q=(u:number)=>u*u+3*u*y+y*y;chart(g,[q,u=>q(x)+z*(u-x)],x-4,x+4,x,['Lát cắt','Tiếp tuyến']);
});
show('taylor','Thừa số x','Thừa số y',(g,x,y)=>{
 const r=Math.max(1,Math.abs(x*y));chart(g,[t=>1+t+t*t/2,t=>1+t],-r,r,x*y,['Bậc 2','Bậc 1']);
});
show('ode','Thời gian','Ban đầu',(g,x,y)=>{chart(g,[t=>y*Math.exp(-t)],0,6,x,['u']);});
show('euler','Bước × 10','Giá trị đầu',(g,x,y)=>{
 chart(g,[t=>y*Math.exp(-t),t=>y*(1-t)],0,1,x/10,['Đúng','Euler']);
});
show('trapezoid','Cận phải','Giá trị cuối',(g,x,y)=>{
 const A=new V(0,1),B=new V(x,y);g.polygon([O,A,B,new V(x)],'OAB');g.edge(A,B,green);
});
show('projection','Tọa độ x','Tọa độ y',(g,x,y,z)=>{
 const P=new V(x,y),H=new V(.6*z,.8*z);g.edge(new V(-7.2,-9.6),new V(7.2,9.6));g.edge(O,H,amber,2);g.edge(P,H,green);g.point(P,'P');g.point(H,'H');g.point(O,'O');
});
show('svd','Hệ số x','Hệ số y',(g,x,y)=>{
 g.circle(O,1);g.circle(O,Math.abs(x),green,true,Math.abs(y));g.edge(O,Math.abs(x)>=Math.abs(y)?new V(x):new V(0,y),amber,2);g.point(O,'O');
});
show('tensor','Thành phần x','Thành phần y',(g,x,y)=>{
 [1,y,x,x*y].forEach((v,i)=>{const u=2*(i%2),w=-2*Math.floor(i/2);rectangle(g,u,w,2,2,v<0?pink:green);g.point(new V(u+1,w+1),String(v));});
});
show('attention','Điểm 1','Điểm 2',(g,x,y,z)=>{
 tile(g,z*10,0,green);tile(g,(1-z)*10,0,blue,z*10);g.point(new V(2,1.6),'x = '+x);g.point(new V(8,1.6),'y = '+y);
});
show('backprop','Đầu vào x','Trọng số y',(g,x,y,z)=>{
 const loss=(w:number)=>(x*w-1)**2;chart(g,[loss,w=>loss(y)+z*(w-y)],y-2,y+2,y,['L','Tiếp tuyến']);
});
show('least','Quan sát x','Quan sát y',(g,x,y,z)=>{
 const u=Math.max(2,Math.abs(x),Math.abs(y),2*Math.abs(z))/2;
 g.edge(O,new V(2*u,2*z));[x,y].forEach((v,i)=>{const p=new V((i+1)*u,v);g.point(p,i?'B':'A');g.edge(p,new V(p.x,(i+1)*z),pink);});g.point(O,'O');
});
show('robot','Khớp 1 (°)','Khớp 2 (°)',(g,x,y)=>{
 const J=polar(3,x*rad),P=polar(2,(x+y)*rad).add(J);g.edge(O,J);g.edge(J,P,green);g.edge(P,new V(P.x),amber);g.point(O,'O');g.point(J,'J');g.point(P,'P');
});
show('slam','Phép đo x','Phép đo y',(g,x,y,z)=>{
 g.edge(new V(-9),new V(9));g.point(new V(x),'x');g.point(new V(y),'y');g.point(new V(z),'Ước lượng',green);g.edge(new V(x),new V(z),amber,2);
});
show('control','Giá trị đặt','Đầu ra',(g,x,y)=>{
 chart(g,[u=>3*(x-u)],-5,5,y,['Điều khiển']);
});
show('projection3d','Hoành độ','Chiều sâu',(g,x,y,z)=>{
 const P=new V(y,x),Q=new V(8,z);g.edge(O,y>8?P:Q);g.edge(new V(8,Math.min(0,z)-1),new V(8,Math.max(0,z)+1),green);g.point(P,'P');g.point(Q,'Ảnh');g.point(O,'O');
});
show('physics','Khối lượng kg','Vận tốc m/s',(g,x,y)=>{chart(g,[v=>x*v*v/2],0,8,y,['Động năng']);});
show('discrete','Đỉnh trái','Đỉnh phải',(g,x,y)=>{
 const a=seq(x,j=>new V(0,j)),b=seq(y,j=>new V(8,j+(x-y)/2));
 a.forEach(p=>{g.point(p,'',green);b.forEach(q=>g.edge(p,q,blue,.35));});b.forEach(q=>g.point(q));
});

// Dùng đúng miền tham số, ví dụ và biểu thức chấm bài của từng bài ứng dụng.
show('less','Số bi','Cho đi',(g,x,y)=>{
 dots(g,x-y,6);dots(g,y,5,pink,7);g.path([new V(6,-1),new V(6,4)],pink);
});
show('compare','Tổ một','Tổ hai',(g,x,y)=>{
 dots(g,x,x);dots(g,y,y,green,0,2);for(let i=0;i<y;i++)g.path([new V(i),new V(i,2)]);
});
for(const {lesson:l,result} of applied){
 const key=l.id.slice(4);
 if(!draw[key])continue;

 const axes=l.params.map((p,i):Axis=>[labels[key][i],p.min,p.max,p.defaultValue,p.step]);
 register(l.id,axes[0],axes[1],(g,x,y)=>{
  const z=result(x,y);
  draw[key](g,x,y,z);
  return ['F('+x+', '+y+') = '+f(z),l.proof.steps[1].explanation];
 },key==='tank');
}
