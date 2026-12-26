import { Diagram, V, O, mix, seq, rad, tau, blue, green, amber, purple, type Point } from './diagram';

const solidIds=new Set([91,92,93,94,108,110,111,112,130,131,132,161,347,348,349,350,351,352,353,354,355,
  449,450,451,452,453,454,455,459,460,461,462,463,464,465,466,467,468,469,489,490,492,493,494,495,496,497,498,499,500,521,524,525,
  587,588,589,590,592,638,639,664,666,668]);
export function isSolid(i:number){return solidIds.has(i);}

export function solidModel(g:Diagram,i:number,x:number,y:number,v:number){
  const has=(...ids:number[])=>ids.includes(i);
  function base(n:number,r:number,h=0){
    return seq(n,j=>new V(r*Math.cos(j*tau/n+Math.PI/4),h,r*Math.sin(j*tau/n+Math.PI/4)));
  }
  function prism(low:Point[],high:Point[]){
    g.polygon(low,'ABCDEFGH'.slice(0,low.length));g.polygon(high,'',green);
    low.forEach((a,j)=>{
      const k=(j+1)%low.length;
      g.edge(a,high[j],green);g.face([a,low[k],high[k],high[j]],blue,.14);
      if(low.length<=4)g.point(high[j],'ABCD'[j]+'′',green);
    });
  }
  function pyramid(ps:Point[],S:Point){
    g.polygon(ps,'ABCDEFGH'.slice(0,ps.length));g.point(S,'S');
    ps.forEach((a,j)=>{g.edge(a,S,green);g.face([a,ps[(j+1)%ps.length],S],j===0?green:blue,.2);});
  }
  function height(S:Point,H=O){g.edge(S,H,amber,1.5);g.point(H,'H');}
  if(has(496,638,639,666)){
    const R=i===639?(x+y)/2:i===666?x:x+y;
    const d=i===639?0:i===666?x*Math.cos(10*y*rad):i===496?x:y;
    const H=new V(0,d,0),P=new V(Math.sqrt(Math.max(0,R*R-d*d)),d,0);
    g.ball(O,R);g.face(base(90,P.x,d),green,.54);g.circle(H,P.x,green,false);
    g.edge(O,H,purple);g.edge(O,P,blue);g.edge(H,P,amber,1.6);
    g.point(O,'O');g.point(H,'H');g.point(P,'P');
    return 'Bán kính OP = '+R+' · Khoảng cách OH = '+Number(d.toFixed(4))+'. Mặt cắt màu ngọc có bán kính HP.';
  }
  if(has(161,521)){
    const S=new V(0,y,0),ps=base(56,x);
    g.face(ps,green);g.circle(O,x,green,false);g.circle(S,x,blue,false);
    ps.forEach((pt,j)=>{
      g.face([pt,ps[(j+1)%ps.length],S],blue,.25);
      if(j%7===0){g.edge(pt,S,blue,.65);g.path([pt,pt.clone().add(S)],green,.65);}
    });
    height(S);g.point(S,'S');g.point(ps[0],'A');g.edge(O,ps[0],amber);
    return 'Hình nón chiếm một phần ba thể tích hình trụ cùng đáy và chiều cao.';
  }
  if(has(91,92,93,94,449,453,489,490,668)){
    const n=i===94?x+2:4;
    const a=i===91?x/4:i===93?Math.sqrt(x):x;
    const b=has(453,489,490,668)?y:a;
    const h=i===453?2:i===489?1/(x*y):has(490,668)?1:i===94?3:y;
    const ps=i===449||i===94?base(n,i===449?x:2):[
      new V(-a/2,0,-b/2),new V(a/2,0,-b/2),new V(a/2,0,b/2),new V(-a/2,0,b/2)];
    const qs=ps.map(p=>p.clone().add(new V(0,h,0)));
    prism(ps,qs);g.edge(ps[0],qs[0],amber,1.6);
    if(has(449,453)){
      const I=new V(0,h/2,0);g.ball(I,v);g.point(I,'I');g.edge(I,ps[0],amber);
      return 'Tâm mặt cầu ngoại tiếp nằm chính giữa hai tâm đáy.';
    }
    if(i===94)return 'Mỗi đáy có '+n+' đỉnh. Nối hai đáy có thêm '+n+' cạnh bên.';
    return 'Hai đáy song song bằng nhau. Cạnh màu cam biểu diễn chiều cao.';
  }
  if(has(108,110,111,112,130,131,132,355,450,454,455,590)){
    const regular=has(112,454,590),n=regular||i===132?3:i===355?x:4;
    const r=regular?(x+y)/Math.sqrt(3):i===450?x:i===355?2:(i===108?Math.sqrt(x):x)/(2*Math.sin(Math.PI/n));
    const h=regular?(x+y)*Math.sqrt(2/3):i===355?3:y;
    const ps=base(n,r),S=new V(0,h,0);
    pyramid(ps,S);height(S);
    if(has(450,454,455,590)){
      const center=new V(0,i===455?v:h-v,0);
      g.point(center,'I');g.ball(center,v);
      return i===455?'Mặt cầu tiếp xúc đáy và các mặt bên.':'I cách đều đỉnh S và mọi đỉnh của đáy.';
    }
    if(has(110,111,132)){const M=mix(ps[0],ps[1]);g.point(M,'M');g.edge(S,M,amber,1.6);}
    if(i===131)g.edge(S,ps[0],amber,1.6);
    if(i===111)return 'SH = '+y+' và HM = '+x/2+'. Tam giác SHM vuông tại H.';
    return 'H là chân đường cao. Đáy có '+n+' cạnh, các mặt bên gặp nhau ở S.';
  }
  if(i===352){
    const S=new V(0,4,0),ps=base(4,3);
    pyramid(ps,S);
    g.polygon(ps.map((p,j)=>mix(S,p,(j<2?x:y)/10)),'MNPQ',amber);
    return 'Hai cặp cạnh bên bị cắt theo tỉ lệ x/10 và y/10. Chia đáy theo đường chéo để cộng hai thể tích.';
  }
  if(has(351,353,354,452,587,588,592)){
    if(i===353){
      const ps=[O,new V(2,0,0),new V(0,0,1)];
      prism(ps,ps.map((p,j)=>p.clone().add(new V(0,[x,y,3][j],0))));
      return 'Ba cạnh đứng dài x, y và 3. Thể tích bằng diện tích đáy nhân chiều cao trung bình.';
    }
    const small=has(351,352,354);
    const ps=i===588?[O,new V(x,0,y),new V(x,1,0)]:i===587?[O,new V(x,0,0),new V(0,1,0)]:
      [O,new V(small?4:x,0,0),new V(0,0,small?4:y)];
    const S=i===588?new V(0,1,y):i===587?new V(0,1,y):new V(0,small?4:i===452?3:1,0);
    pyramid(ps,S);
    if(small){
      const factors=i===354?[x/y,x/y,x/y]:[x/10,y/10,i===351?.5:1];
      const pts=ps.map((p,k)=>mix(S,p,factors[k]));
      g.polygon(pts,'MNP',amber);return 'Tỉ số thể tích S.MNP và S.ABC là tích ba tỉ số cạnh xuất phát từ S.';
    }
    if(i===452){const I=new V(x/2,1.5,y/2);g.point(I,'I');g.ball(I,v);}
    return 'Xoay để quan sát các cạnh đối và khoảng cách giữa chúng.';
  }
  if(i===664){
    const pt=(j:number,k:number)=>new V(x*j/10,j*k*x*y/100,-k*y/10);
    for(let j=0;j<10;j++)for(let k=0;k<10;k++)g.face([pt(j,k),pt(j+1,k),pt(j+1,k+1),pt(j,k+1)],k+j>9?green:blue,.72);
    g.polygon([O,new V(x,0,0),new V(x,0,-y),new V(0,0,-y)],'OABC');height(pt(10,10),new V(x,0,-y));g.point(pt(10,10),'P');
    return 'Tích phân kép đo thể tích từ đáy chữ nhật tới mặt z = uv.';
  }
  // Tọa độ toán học (X,Y,Z) được chuyển thành (X,Z,−Y) để trục cao hướng lên.
  const p=(a:number,b:number,c:number)=>new V(a,c,-b);
  if(has(497,498)){
    g.edge(p(-3,0,x),p(3,0,x));g.edge(p(0,-3,y),p(0,3,y),green);
    const A=p(0,0,x),B=p(0,0,y);g.point(A,'A');g.point(B,'B');g.edge(A,B,amber);
    return 'AB vuông góc với cả hai đường. Hai đường cắt nhau khi A trùng B.';
  }
  if(has(493,494,348,469,460)){
    const plane=(a:Point,b:Point,color:number)=>g.polygon([a,b,b.clone().add(p(0,0,3)),a.clone().add(p(0,0,3))],'',color);
    if(i===493){
      plane(p(x,0,0),p(0,x,0),blue);plane(p(y,0,0),p(0,y,0),green);
      g.edge(p(x/2,x/2,1),p(y/2,y/2,1),amber);
      return 'Đoạn cam theo phương pháp tuyến chung (1,1,0).';
    }
    if(i===460){
      const A=p(1,x,0),B=p(0,y,1);
      g.polygon([O,A,A.clone().add(B),B],'OABC');g.edge(O,A,amber);
      return 'OA là giao tuyến với mặt phẳng z = 0.';
    }
    const u=i===469?0:i===494?1/(x+y):0;
    const t=i===469?(x+y)*10*rad:Math.atan2(y,x);
    plane(p(0,-3,0),p(0,3,0),blue);
    plane(p(u+3*Math.sin(t),u-3*Math.cos(t),0),p(u-3*Math.sin(t),u+3*Math.cos(t),0),green);
    return 'Góc nhọn giữa hai mặt bằng góc nhọn giữa hai pháp tuyến.';
  }
  if(has(492,495)){
    const A=p(x,0,0),B=p(0,y,0),C=p(0,0,i===492?y:3);
    g.polygon([i===492?p(y,0,0):A,B,C],'ABC');
    if(i===492){const t=(y-x)/3,H=p(x+t,t,t);g.edge(A,H,amber);g.point(A,'P');g.point(H,'H');}
    else g.point(p(1,1,1),'P');
    return 'Ba điểm A, B, C xác định mặt phẳng. P là điểm đang xét.';
  }
  if(has(461,467,589)){
    const A=i===461?p(1,0,x):i===467?p(1,x,0):p(x,1,0),B=i===461?p(0,1,y):i===467?p(1,y,0):p(y,-1,0);
    const N=A.clone().cross(B);
    g.edge(O,A);g.edge(O,B,green);g.edge(O,N,amber);g.point(O,'O');g.point(A,'A');g.point(B,'B');g.point(N,'N');
    return 'ON là tích có hướng của OA và OB.';
  }
  if(has(451,462,463,464,468)){
    if(i===451){const I=p(x,y,0);g.ball(I,v);g.point(I,'I');g.edge(I,p(0,0,1),amber);g.edge(p(0,0,1),p(0,0,-1));}
    if(i===462){for(const z of [x,y])g.edge(p(-2,0,z),p(2,0,z));g.edge(p(0,0,x),p(0,0,y),amber);}
    if(i===463){g.edge(O,p(x,0,1));g.edge(O,p(y,0,1),green);g.edge(p(x,0,1),p(y,0,1),amber);}
    if(i===464){const A=p(1,0,x),B=p(0,1,y),N=p(-x,-y,1);g.polygon([O,A,A.clone().add(B),B],'OABC');g.edge(O,N,amber);g.point(N,'N');}
    if(i===468){const t=10*y*rad;for(const h of [0,Math.sin(t)])g.polygon([O,p(x,0,0),p(x,Math.cos(t),h),p(0,Math.cos(t),h)],'',h?blue:green);}
    return 'Dùng góc nhìn từ trên và mặt trước để đối chiếu các hình chiếu.';
  }
  const P=i===349?p(y,1,3):i===465?p(y,1,2):i===499||i===500?p(x,y,1):i===524?p(x,y,3):i===525?p(x+y,2*y,3*y):i===459?p(1,x,y):p(x,0,y);
  const H=i===499?p(0,0,1):p(P.x,-P.z,0);
  g.polygon([O,H,P],'OHP');g.edge(P,H,amber);
  if(has(349,465))g.edge(O,p(x,0,0),green);
  if(i===459)g.edge(p(-1,-x,y),P,green);
  if(i===525)g.edge(p(x,0,0),P,green);
  return 'H là hình chiếu vuông góc của P. Đoạn PH được đánh dấu màu cam.';
}
