import { Diagram, V, O, mix, polar, seq, rad, tau, blue, amber, green, purple, pink, type Point } from './diagram';

function foot(p:Point,a:Point,b:Point){
  const v=b.clone().sub(a);
  return mix(a,b,p.clone().sub(a).dot(v)/(v.lengthSq()||1));
}
function fromSides(base:number,b:number,c:number){
  const t=(base*base+c*c-b*b)/(2*base);
  return new V(t,Math.sqrt(Math.max(0,c*c-t*t)));
}
export function planeGeometry(g:Diagram,i:number,x:number,y:number,v:number):string|undefined{
  const has=(...ids:number[])=>ids.includes(i);
  const mark=(a:Point,b:Point)=>g.edge(a,b,amber,1.55);
  const right=(a:number,b:number)=>[new V(),new V(a,0),new V(0,b)];
  if(i>=28&&i<=31){
    const a=x,b=i===30?x+4:y,h=i===30?y:3;
    const A=new V(-a/2,h),B=new V(a/2,h),C=new V(b/2,0),D=new V(-b/2,0);
    g.polygon([A,B,C,D],'ABCD');
    if(i===29){const H=new V(A.x,0);mark(A,H);g.point(H,'H');return 'AH = 3. Ghép hai hình thang bằng nhau thành hình bình hành.';}
    if(i===30){mark(A,D);mark(B,C);return 'Hai cạnh bên bằng nhau, mỗi cạnh có hình chiếu dài 2.';}
    if(i===31){g.path([A,C],purple);g.path([B,D],purple);}
    const M=mix(A,i===31?C:D),N=mix(B,i===31?D:C);
    mark(M,N);g.point(M,'M');g.point(N,'N');
    return i===31?'MN bằng nửa hiệu độ dài hai đáy.':'MN song song với hai đáy, dài bằng trung bình cộng của chúng.';
  }
  if(has(32,44)){
    const n=i===32?6:2*x,r=i===32?x:3;
    const ps=seq(n,j=>polar(r,j*tau/n));if(n>2)g.polygon(ps);g.point(O,'O');
    const target=i===32?(y===1?2:3):y*n/2%n;
    mark(ps[0],ps[target]);g.point(ps[0],'A');g.point(ps[target],'A′');
    if(i===32&&y===1)return 'Đường chéo ngắn nối hai đỉnh cách nhau hai cạnh.';
    if(i===44&&target===0)return 'Sau số chẵn lần quay nửa vòng, đỉnh trở về vị trí đầu.';
    return 'Hai đỉnh đối diện qua tâm cách nhau nửa vòng.';
  }
  if(has(45,72,74)){
    const a=i===45?15*x:i===72?10*x+y:10*(x+y);
    const A=new V(-3,0),B=new V(3,0),P=polar(3,a*rad);
    g.edge(A,B);mark(O,P);g.point(O,'O');g.point(P,'P');g.point(A,'A');g.point(B,'B');
    g.path(seq(41,k=>polar(1,k*a*rad/40)),amber);
    if(i===45)for(const t of [a/2,(180+a)/2])g.edge(O,polar(2.4,t*rad),green);
    if(i===74){const Q=mix(O,P,.6);g.edge(Q.clone().add(A),Q.clone().add(B),green);g.point(Q,'Q');}
    return i===74?'Hai đường song song tạo hai góc đồng vị bằng nhau.':'Hai góc kề nhau trên đường thẳng AB có tổng 180°.';
  }
  if(has(68,69,70,280)){
    if(i===68){
      const G=new V(x,y),H=G.clone().multiplyScalar(3);
      g.edge(O,G);mark(G,H);g.point(O,'O');g.point(G,'G');g.point(H,'H');return 'G chia OH theo tỉ lệ OG : GH = 1 : 2.';
    }
    const A=i===69?new V(x,y):new V(x,0);
    const B=i===69?new V(y,-x):polar(x,Math.PI-15*y*rad);
    const C=i===69?new V(x,-y):polar(x,Math.PI+15*y*rad);
    const H=A.clone().add(B).add(C);
    g.circle(O,A.length(),purple);g.polygon([A,B,C],'ABC');mark(i===69?O:A,H);g.point(O,'O');g.point(H,'H');
    g.edge(O,mix(B,C),green);return 'O là tâm ngoại tiếp, H là trực tâm. Vectơ AH bằng hai lần vectơ từ O tới trung điểm BC.';
  }
  if(has(73,419,420)){
    const t=(i===73?10:5)*y*rad,M=new V(x,0),P=polar(x*Math.cos(t),t),Q=polar(x*Math.cos(t),-t);
    g.edge(O,polar(x*1.3,t));g.edge(O,polar(x*1.3,-t));g.circle(M,M.distanceTo(P),green);
    g.edge(O,M,green);mark(M,P);mark(M,Q);g.edge(P,Q,purple);
    g.point(O,'A');g.point(M,i===73?'M':'I');g.point(P,'P');g.point(Q,'Q');
    return 'Bán kính đến mỗi tiếp điểm vuông góc với cạnh tương ứng.';
  }
  if(has(77,241)){
    const A=new V(-x,0),B=new V(x,0),M=i===77?new V(0,y):new V(y,1);
    g.polygon([A,B,M],'ABM');mark(O,M);g.point(O,'O');return 'So sánh khoảng cách từ M đến hai đầu đoạn AB.';
  }
  if(has(114,115,116,193,245,314,603,605,665)){
    const A=O,B=new V(x,0),D=polar(y,rad*(i===115?60:90)),C=B.clone().add(D);
    if(i===114){
      const U=polar(x/2,0),W=polar(y/2,Math.PI/3);
      g.polygon([U,W,U.clone().negate(),W.clone().negate()],'ABCD');
      mark(U,U.clone().negate());mark(W,W.clone().negate());return 'Góc giữa hai đường chéo bằng 60°.';
    }
    if(i===605){B.x*=2;D.y*=2;C.multiplyScalar(2);}
    if(i===193){B.x*=2;D.y*=2;C.multiplyScalar(2);g.circle(mix(A,C),v,green);g.point(mix(A,C),'O');}
    if(i===603){C.y=D.y=3;g.polygon([O,new V(y,0),new V(y,3),D],'',green);mark(O,new V(v,0));}
    g.polygon([A,B,C,D],'ABCD');
    if(i!==603){mark(A,C);g.edge(B,D,green);}
    return i===603?'Giao hai dải có chiều rộng nhỏ hơn trong hai chiều rộng.':'Quan sát hai đường chéo và các cạnh khi thay đổi kích thước.';
  }
  if(has(158,160,165)){
    const r=i===158?1:x,d=i===158?1/Math.cos((10*x+y)*rad/2):x+y;
    const M=new V(d,0),A=polar(r,Math.acos(r/d)),B=new V(A.x,-A.y);
    g.circle(O,r);g.edge(O,M,green);
    for(const pt of [A,B]){g.edge(O,pt);mark(pt,M);}
    g.point(A,'A');g.point(B,'B');g.point(O,'O');g.point(M,'M');
    return 'MA và MB là hai tiếp tuyến. Tam giác OAM vuông tại A.';
  }
  if(i===159){
    const c=new V((x+y)/2,1),r=c.distanceTo(new V(x,0));
    g.circle(c,r);g.point(c,'O');g.point(O,'M');g.edge(O,new V(Math.max(x,y),0));
    g.point(new V(x,0),'A');g.point(new V(y,0),'B');
    const dir=c.clone().normalize();
    for(const [t,label] of [[c.length()-r,'C'],[c.length()+r,'D']] as const){
      const p=dir.clone().multiplyScalar(t);g.point(p,label);mark(O,p);
    }
    return 'Hai cát tuyến cùng xuất phát từ M cho MA × MB = MC × MD.';
  }
  if(has(162,163,164,191,523)){
    const r=i===162?x+y:i===191?3:x;
    const t=(i===163?20*y:i===191?20*x+2*y:10*y)*rad;
    g.circle(O,r);g.point(O,'O');
    if(i===162){
      g.circle(O,x,green);mark(new V(x,0),new V(r,0));
      for(let j=0;j<72;j++){
        const a=j*tau/72,b=(j+1)*tau/72;
        g.face([polar(x,a),polar(r,a),polar(r,b),polar(x,b)],green,.44);
      }
      return 'Vùng tô có diện tích bằng hiệu hai hình tròn đồng tâm.';
    }
    if(i===523){mark(O,new V(r,0));return 'Mỗi vòng đi được 2π lần bán kính. Số vòng đang xét là '+y+'.';}
    const A=polar(r,0),B=polar(r,t);
    const arc=seq(49,k=>polar(r,k*t/48));g.face([O,...arc],green,.34);
    g.edge(O,A);g.edge(O,B);mark(A,B);g.point(A,'A');g.point(B,'B');
    if(i===191)for(const [j,name] of [[.38,'C'],[.62,'D']] as const){
      const P=polar(r,t+(tau-t)*j);g.point(P,name);g.edge(P,A,green);g.edge(P,B,green);
    }
    return 'Phân biệt dây AB màu cam với cung AB chắn bởi góc ở tâm.';
  }
  if(has(166,167)){
    const r=i===166?3:y,d=i===166?y:x+y+1,B=new V(d,0);
    g.circle(O,x);g.circle(B,r,green);g.edge(O,B,purple);g.point(O,'O');g.point(B,'I');
    if(i===167){const a=Math.acos((x-r)/d);mark(polar(x,a),B.clone().add(polar(r,a)));}
    else if(v>0){
      const u=(x*x+d*d-r*r)/(2*d),h=Math.sqrt(Math.max(0,x*x-u*u));
      g.point(new V(u,h),'A');if(h)g.point(new V(u,-h),'B');
    }
    return i===166?'So sánh OI với tổng và hiệu hai bán kính.':'Hai bán kính cùng vuông góc với tiếp tuyến chung ngoài.';
  }
  if(i>=246&&i<=250||i===667){
    const a=has(246,249)?10:i===667?x:x+y,b=i===246?x+y:i===247?Math.sqrt(a*a-x*x):y;
    const c=Math.sqrt(Math.abs(a*a-b*b)),f=new V(a>=b?c:0,a<b?c:0);
    const M=new V(has(246,249)?x:a*.6,has(246,249)?b*Math.sqrt(1-x*x/100):b*.8);
    g.circle(O,a,blue,true,b);g.edge(new V(-a,0),new V(a,0));g.edge(new V(0,-b),new V(0,b));
    g.point(O,'O');g.point(M,'M');
    for(const sign of [-1,1]){const F=f.clone().multiplyScalar(sign);g.point(F,sign===1?'F₂':'F₁',green);mark(F,M);}
    if(i===249){const t=new V(3,3*v);g.edge(M.clone().sub(t),M.clone().add(t),pink);}
    return 'Khi M nằm trên elip, MF₁ + MF₂ bằng độ dài trục lớn.';
  }
  if(has(275,445,446)){
    g.circle(O,x);g.point(O,'O');g.edge(O,new V(x,0));
    if(i===275){
      const P=new V(y,0),Q=new V(x*x/y,0);mark(P,Q);g.point(P,'P');g.point(Q,'P′');
      return 'OP × OP′ = x². Tỉ số OP′/OP là hệ số co giãn tại P.';
    }
    for(const r of i===445?[y]:[y,-1]){
      g.circle(new V(r,0),Math.abs(r),green);
      const u=x*x/(2*r);mark(new V(u,-y),new V(u,y));
    }
    return 'Phép nghịch đảo biến đường tròn qua O thành đường thẳng màu cam.';
  }
  if(has(276,277)){
    const R=i===276?x+2*y:x,I=new V(Math.sqrt(v),0);
    g.circle(O,R);g.circle(I,y,green);g.point(O,'O');g.point(I,i===276?'I':'Iₐ');mark(O,I);
    return 'Hai đường tròn được đặt theo khoảng cách tâm do hệ thức Euler xác định.';
  }
  if(has(563,564)){
    const P=new V(x,y),Q=new V(y,x),H=mix(P,Q);
    g.edge(O,new V(Math.max(x,y),Math.max(x,y)));mark(P,Q);g.point(P,'P');g.point(Q,'P′');g.point(H,'H');
    return 'H là hình chiếu lên đường Y = X, đồng thời là trung điểm PP′.';
  }
  if(has(312,313,315,266,267,586,240,242,243,244,102,549,599,600,622,649)){
    const A=i===240?new V(x,0):i===102?new V(1,x):i===243?new V(x,2):has(266,312)?new V(x,0):has(267,313,315,586)?new V(x,1):new V(x,y);
    const B=i===240?polar(y,Math.PI/3):i===242?new V(3,2):i===243?new V(y,-2):i===102?new V(1,y):i===244?new V(1,1):i===267?new V(2,y):i===586?new V(1,y):has(313,315)?new V(y,1):i===599?new V(x-2*y,2*x+y):new V(0,y);
    g.polygon([O,A,B],'OAB');mark(O,A);g.edge(O,B,green);
    if(i===315)g.point(A.clone().add(B).multiplyScalar(1/3),'G');
    if(i===312){const C=A.clone().add(B);mark(O,C);g.point(C,'C');g.path([A,C,B],green);}
    return 'O là gốc tọa độ. Theo dõi hai vectơ OA và OB.';
  }
  if(has(56,57,58,59,60,61,62,63,64,65,66,67,75,76,78,79,88,89,90,106,107,153,154,155,168,169,170,171,172,190,232,233,234,235,236,237,238,239,258,259,260,262,263,264,265,278,279,281,282,381,391,416,417,418,448,604)){
    let [A,B,C]=right(x,y);
    if(has(56,57,58,59,60,61,63,88,264,416)){
      const a=(i===58?180-10*x:has(60,61)?20*x:i===88?20*x+2*y:20*x)*rad/2;
      const b=has(58,88)?a:10*y*rad;
      const length=Math.sin(b)/Math.sin(a+b);
      A=polar(length,a);B=O;C=new V(1,0);
      if(!has(60,61,58,88))[A,B,C]=[B,C,A];
    }
    if(has(62,75,170,232,234,239,259,263)){
      A=O;B=new V(x,0);C=polar(y,(i===263?30:i===234?10*y:60)*rad);
      if(i===234){C=polar(x,10*y*rad);B=new V(C.x,0);}
    }
    if(has(67,171,260,391)){
      const a=i===171?5:x+y,b=i===171?5+y:i===260?x+1:x+2,c=i===171?5+x:i===260?y+1:y+2;
      A=fromSides(a,b,c);B=O;C=new V(a,0);
    }
    if(i===89)[A,B,C]=right(x,v);
    if(has(90,155)){const P=polar(i===90?x+y:x,(i===90?60:10*y)*rad);B=new V(P.x,0);C=P;}
    if(i===153){A=new V(x,v);B=O;C=new V(x+y,0);}
    if(i===168){A=O;B=new V(x-y,y+x);C=new V(x+y,y-x);}
    if(has(235,237)){B=O;C=new V(x+y,0);A=i===237?new V((x+y)/2,2):fromSides(x+y,Math.sqrt(y*y+4*y/x),Math.sqrt(x*x+4*x/y));}

    if(i===448){B=O;C=new V(x+y,0);A=polar(x+y,Math.PI/3);}
    const M=mix(B,C),G=mix(A,M,2/3),a=B.distanceTo(C),b=A.distanceTo(C),c=A.distanceTo(B);
    const I=A.clone().multiplyScalar(a).addScaledVector(B,b).addScaledVector(C,c).multiplyScalar(1/(a+b+c));
    g.polygon([A,B,C],'ABC');
    if(has(57,59))mark(C,mix(B,C,1.4));
    else if(has(60,61,170,171,172,239,262,263,265,281,282)){
      const J=i===61?A.clone().multiplyScalar(-a).addScaledVector(B,b).addScaledVector(C,c).multiplyScalar(1/(b+c-a)):I;
      const H=foot(J,B,C);g.circle(J,J.distanceTo(H),green);g.point(J,i===61?'Iₐ':'I');mark(J,H);
      if(has(60,61)){g.edge(B,J,green);g.edge(C,J,green);}
      if(has(170,171,239,263)){const P=mix(B,C,c/(b+c));mark(A,P);g.point(P,'D');}
      if(i===265){g.point(M,'O');g.circle(M,a/2);mark(M,I);}
    }else if(has(66,79,168,169,233,236,238,279,448)){
      mark(A,M);g.point(M,i===279?'O':'M');g.point(G,'G');
      g.edge(B,mix(A,C),green);g.edge(C,mix(A,B),green);
    }else if(has(106,153)){const H=foot(A,B,C);mark(A,H);g.point(H,'H');}
    else if(has(235,237)){const P=new V(x,0);mark(A,P);g.point(P,'D');}
    else if(has(190,278)){g.circle(M,a/2,green);g.point(M,'O');mark(M,A);}
    else if(i===78){const P=mix(A,B),Q=mix(A,C);mark(P,Q);g.point(P,'M');g.point(Q,'N');}
    else if(has(90,155))mark(B,C);
    else mark(B,C);
    return has(60,61)?'Hai đường phân giác giao nhau tại tâm đường tròn tiếp xúc ba đường thẳng chứa các cạnh.':'Thay đổi dữ kiện để theo dõi tam giác ABC và các đoạn được đánh dấu.';
  }
  return undefined;
}
