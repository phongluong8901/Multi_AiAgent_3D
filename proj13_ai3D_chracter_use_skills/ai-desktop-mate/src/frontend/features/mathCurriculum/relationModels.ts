import { Diagram,V,O,mix,polar,seq,green,blue,amber,pink,purple,valueText as fmt } from './diagram';
import type { Row } from './discreteModels';

function compare(i:number,x:number,y:number):number|undefined{
  switch(i){
    case 143:return Math.sqrt(x*y);
    case 144:return Math.cbrt(3*x*y);
    case 145:case 385:return (x+y)/2;
    case 146:return 2;
    case 147:return x*y;
    case 148:return Math.cbrt(x*y*y);
    case 149:return (x+y)**2;
    case 150:return (x+y+1)**2;
    case 151:return 4*x*y;
    case 152:return (x+y)**3/4;
    case 230:return 4*(x+y+1)*(x*y+x+y);
    case 382:return ((x+y)**2+(x+1)**2+(y+1)**2)/2;
    case 383:return 2*x*y;
    case 384:return ((x+y)/2)**2;
    case 386:return (x+y)**2/2;
    case 387:return 1.5;
    case 388:return (49-x*x)*(49-y*y);
    case 390:return x*y+x+y;
    case 426:return (x+y)/2*((x+y)/2-1)/2;
    case 442:return x-x*y/2;
    case 488:return Math.cbrt(2*x*y);
  }
}

export function relation(g:Diagram,i:number,row:Row,x:number,y:number,v:number):string|undefined{
  const has=(...ids:number[])=>ids.includes(i);
  const lower=compare(i,x,y);
  if(lower!==undefined){
    const max=Math.max(1,lower+v,lower),min=Math.min(0,lower,lower+v);
    const p=(s:number,t:number)=>new V(8*(s-min)/(max-min),t);
    for(const [k,val] of [lower,lower+v].entries()){
      const A=p(0,k*2),B=p(val,k*2);
      g.edge(A,B,k?blue:green,1.7);g.point(A,'',blue);g.point(B,(k?'VT = ':'VP = ')+fmt(val),k?blue:green);
    }
    g.path([p(lower,0),p(lower,1),p(lower+v,1),p(lower+v,2)],amber);
    g.edge(p(lower,1),p(lower+v,1),amber,1.3);
    return 'Hiệu hai vế = '+fmt(v)+(Math.abs(v)<1e-10?' · Hai vế bằng nhau.':' · Đoạn cam cho biết độ chênh.');
  }
  if(has(8,9,593,594)){
    const n=i===9?10*x+y:x*y;
    const ds=Array.from({length:Math.floor(Math.sqrt(n))},(_,k)=>k+1).filter(k=>n%k===0);
    ds.forEach((d,k)=>{
      const A=new V(k,1),B=new V(k,-1);g.edge(A,B,green);g.point(A,String(d));g.point(B,String(n/d),blue);
    });
    return 'Hai đầu mỗi đường có tích bằng '+n+'. Nếu trùng nhau, chỉ tính ước đó một lần.';
  }
  if(has(222,223,224,225,226,394,397)){
    const n=i===223?2**(x+y):i===394?2**x:i===225?2*x+2*y+1:has(226,397)?x*y:2**x*3**y;
    const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a;
    const m=Math.ceil(Math.sqrt(n));let count=0;
    for(let j=1;j<=n;j++){
      const ok=gcd(n,j)===1;if(ok)count++;
      g.point(new V((j-1)%m,-Math.floor((j-1)/m)),n<=16?String(j):'',ok?green:purple,n>96?.74:1);
    }
    return 'Trong 1 đến '+n+', có '+count+' số nguyên tố cùng nhau với '+n+' (xanh ngọc).';
  }
  if(has(121,123,173,183,184,227,285,286,287,290,301,306,307,308,309,310,311,573,620)){
    for(let a=row[1][1];a<=row[1][2];a++)for(let b=row[2][1];b<=row[2][2];b++){
      const yes=row[4](a,b)===1;
      g.point(new V(a,b),a===x&&b===y?'('+a+', '+b+')':'',yes?green:pink,a===x&&b===y?1.65:.85);
    }
    return 'Trục ngang là x, trục đứng là y. Xanh ngọc là đúng, hồng là sai.';
  }
  if(has(201,203,205,207,218,219,220,221,561,562,607,611,625)){
    const n=has(218,219)?x+y-1:i===220?x+2:i===562?x+y+1:i===607?x+4:i===611?2*x-1:i===625?x:x+y;
    const k=has(218,219)?y-1:has(220,203)?2:i===561?3:i===562?y+1:i===607?4:has(201,221,625)?y:x;
    let prev=[1];
    for(let a=0;a<=n;a++){
      const next:number[]=[];
      for(let j=0;j<=a;j++){
        const z=a?(prev[j-1]||0)+(prev[j]||0):1;next.push(z);
        const P=new V(j-a/2,-a*.7);
        const active=a===n&&j===k,parent=a===n-1&&(j===k-1||j===k)&&k<=n;
        if(parent)g.edge(P,new V(k-n/2,-n*.7),green);
        g.point(P,active||parent||n<=5?String(z):'',active?amber:parent?green:blue,active?1.4:.72);
      }
      prev=next;
    }
    return 'Tam giác Pascal · C('+n+', '+k+') = '+(prev[k]||0)+(i===201?' trước khi nhân với lũy thừa của 2.':'. Mỗi ô bằng tổng hai ô cha.');
  }
  if(has(345,346,627)){
    const n=i===627?x:i===345?x+y:x+y+1;
    const points=[O];
    for(let j=1;j<=n;j++)points.push(new V(j,j-1),new V(j,j));
    g.path([O,new V(n,n)],purple);g.path(points,green);g.point(O,'O');g.point(new V(n,n),'('+n+', '+n+')');
    for(let j=0;j<=n;j++){g.path([new V(j,0),new V(j,n)],blue,.28);g.path([new V(0,j),new V(n,j)],blue,.28);}
    return 'Mỗi đường đi chỉ sang phải hoặc lên, không vượt đường chéo, tương ứng một dãy ngoặc đúng.';
  }
  if(has(109,129)){
    const a=i===109?x:x/4;
    for(let j=0;j<4;j++){
      const A=polar(a/Math.sqrt(2),j*Math.PI/2+Math.PI/4),B=polar(a/Math.sqrt(2),(j+1)*Math.PI/2+Math.PI/4);
      const H=mix(A,B),S=H.clone().setLength(H.length()+y);
      g.polygon([A,B,S]);g.edge(H,S,amber);
    }
    return 'Bốn tam giác bên có cùng đường cao. Cộng các diện tích được nửa chu vi đáy nhân trung đoạn.';
  }
  if(i===284){
    // Tứ giác toàn phần tạo bởi hai cặp giao điểm với các trục Ox, Oy.
    const A=new V(1,0),B=new V(0,1),C=new V(1+x,0),D=new V(0,1+y);
    const E=new V(-y*(x+1)/(x-y),x*(y+1)/(x-y));
    const M=mix(A,D),N=mix(B,C);
    g.path([O,C],blue);g.path([O,D],blue);g.path([A,D],green);g.path([B,C],green);g.path([A,B,E],purple);g.path([C,D,E],purple);g.point(E,'E');
    g.edge(M,N,amber);g.point(M,'M');g.point(N,'N');g.point(O,'O');
    g.point(A,'A');g.point(B,'B');g.point(C,'C');g.point(D,'D');
    return 'M và N là trung điểm của AD và BC. MN có hai thành phần x/2 và −y/2.';
  }
  if(i===283){
    const L=x+y,A=O,B=new V(L,0),M=mix(A,B);
    g.circle(new V(0,-L/4),L/4);g.circle(new V(L,-L/3),L/3,green);
    g.edge(A,B,amber);g.point(A,'A');g.point(B,'B');g.point(M,'M');
    return 'MA và MB đều là tiếp tuyến. Hai phương tích tại M bằng MA² = MB².';
  }
  if(i===257){
    const A=new V(2,5),B=O,C=new V(6,0),D=mix(B,C,x/(x+y));
    const F=mix(A,B,y/(y+1)),E=mix(A,C,x/(x+1)),P=mix(A,D,(x+y)/(1+x+y));
    g.polygon([A,B,C],'ABC');g.edge(A,D,amber);g.edge(C,F,green);g.edge(B,E,green);
    g.point(P,'O');g.point(E,'E');g.point(F,'F');g.point(D,'D');
    return 'AO/OD bằng tổng AE/EC và AF/FB. Đổi từng tỉ số để theo dõi O.';
  }
  if(i===422){
    const A=new V(x,y),B=new V(-1,0),C=new V(1,0),M=O;
    const H=new V(x,(1-x*x)/y),F=A.clone().multiplyScalar(1/(x*x+y*y));
    const K=new V(0,(H.y-y)/2);
    g.polygon([A,B,C],'ABC');g.edge(A,M,green);g.edge(H,F,amber);
    g.circle(K,K.distanceTo(B),purple);g.point(H,'H');g.point(F,'Hₐ');g.point(M,'M');
    return 'Hₐ là hình chiếu của trực tâm H lên trung tuyến AM. MHₐ × MA = MB².';
  }
  if(i===373){
    const L=x+y;
    g.edge(O,new V(2*L,0));g.point(O,'A');g.point(new V(L,0),'B');
    g.point(new V(2*L/3,0),'C',green);g.point(new V(2*L,0),'D',green);
    return 'Chọn AC = 2AB/3 và AD = 2AB. Hai nghịch đảo cộng lại bằng 2/AB.';
  }
  if(i===375){
    g.edge(new V(-y,0),new V(Math.max(x,y*y/x),0));
    for(const [name,z] of [['A',-y],['B',y],['I',0],['C',x],['D',y*y/x]] as const)g.point(new V(z,0),name);
    return 'I là trung điểm AB. Tích IC × ID = IA², nên CA × CB = CI × CD theo đoạn có hướng.';
  }
  if(i===376){
    const M=new V((x+y)/2,0);
    g.circle(M,(x+y)/2);g.edge(O,new V(x+y,0),amber);g.point(O,'X');g.point(M,'M');g.point(new V(x+y,0),'Y');
    return 'MX và MY cùng bằng một nửa XY.';
  }
  if(i===424){
    const P=new V(x+y,0);
    g.edge(O,P);g.point(O,'O₁');g.point(P,'O₂');g.point(new V(x,0),'I');
    return 'I chia đường nối tâm theo tỉ lệ x : y. Hình minh họa riêng hệ thức chia đoạn.';
  }
  if(has(251,252,253,254,255,256,377,378,423)){
    const A=new V(2,4),B=O,C=new V(6,0);
    g.polygon([A,B,C],'ABC');
    const t=has(377,378,423)?x*x/(x*x+y*y):i===253?(x+y)/(x+y+1):has(254,424)?x/(x+y):1/(1+x*y);
    const D=mix(B,C,t);g.point(D,'D');g.edge(A,D,amber);
    if(i===251){
      const E=mix(C,A,x/(1+x)),F=mix(A,B,y/(1+y));g.point(E,'E');g.point(F,'F');
      g.edge(B,E,green);g.edge(C,F,green);
      return 'Tích ba tỉ số chia trong bằng 1 theo độ dài không hướng. Ba đường đồng quy.';
    }
    if(i===255){
      const E=mix(C,A,x/(1+x)),F=mix(A,B,y/(1+y));
      g.point(E,'E');g.point(F,'F');g.edge(E,F,green);
      if(x*y===1)return 'EF song song BC. Không có giao điểm hữu hạn trên đường thẳng BC.';
      const P=mix(B,C,1/(1-x*y));g.edge(E,P,green);g.edge(F,P,green);g.point(P,'P');g.path([B,P,C],purple);
      return 'EF cắt đường BC kéo dài tại P. Tỉ số ngoài có độ lớn BP/PC = 1/(xy).';
    }
    return 'D biểu diễn vị trí chia trên BC, BD/BC = '+fmt(t)+'.';
  }
  if(has(374,429,371,33,34,37,38,39,83,174)){
    const z=i===283||i===376?(x+y)/2:x;
    const a=i===375?-y:i===374?-x:i===39?-2:i===33?-x:0,b=i===375?y:i===374?x:i===283||i===376?x+y:y;
    const points:[string,number][]=[['A',a],['B',b],['O',0]];
    if(i===374)points.push(['C',y],['D',x*x/y]);
    else if(i===375)points.push(['C',x]);
    else if(has(283,376))points.push(['M',z]);
    else if(has(33,34,371))points.push(['M',v]);
    else points.push(['X',x]);
    const nums=points.map(p=>p[1]);
    g.edge(new V(Math.min(-1,...nums),0),new V(Math.max(1,...nums),0));
    for(const [name,n] of points)g.point(new V(n,0),name+' '+fmt(n),green);
    return 'So sánh các tọa độ trên cùng một trục số. Độ dài đoạn là trị tuyệt đối của hiệu.';
  }
  if(has(487,656,402,566,567,565)){
    const p=has(487,656)?new V(i===487?x:-x,v):i===565?new V(x/10,y/10):new V(x,y);
    g.circle(O,1);g.edge(O,p);g.point(O,'O');g.point(p,'M');
    if(has(487,656)){const q=new V(p.x,-p.y);g.point(q,'M′');g.edge(p,q,amber);}
    if(i===565){for(const a of [-1,1]){g.edge(p,new V(p.x,a*Math.sqrt(1-p.x**2)),green);g.edge(p,new V(a*Math.sqrt(1-p.y**2),p.y),amber);}}
    return 'Hoành độ là phần thực, tung độ là phần ảo của điểm M.';
  }
  return undefined;
}

/** Lưới khảo sát theo hai tham số nguyên. Đường nối giúp đọc mẫu, không bổ sung nghiệm trung gian. */
export function sampleSpace(g:Diagram,row:Row,x:number,y:number){
  const [,a,b,,f]=row;
  const samples:number[]=[];
  for(let j=a[1];j<=a[2];j++)for(let k=b[1];k<=b[2];k++)samples.push(f(j,k));
  const lo=Math.min(0,...samples),hi=Math.max(0,...samples);
  const pos=(j:number,k:number)=>new V((j-a[1])*6/(a[2]-a[1]||1),5*(f(j,k)-lo)/(hi-lo||1),-(k-b[1])*5/(b[2]-b[1]||1));
  const base=pos(a[1],b[1]);base.y=-5*lo/(hi-lo||1);
  for(let j=a[1];j<=a[2];j++)for(let k=b[1];k<=b[2];k++){
    const M=pos(j,k),chosen=j===x&&k===y;
    g.point(M,chosen?'M · '+fmt(f(j,k)):'',chosen?amber:j===x?green:blue,chosen?1.55:.62);
    if(j>a[1])g.path([pos(j-1,k),M],k===y?amber:blue,k===y?1:.6);
    if(k>b[1])g.path([pos(j,k-1),M],j===x?green:purple,j===x?1:.6);
    if(chosen)g.edge(M,new V(M.x,base.y,M.z),amber,.78);
  }
  g.point(base,'O',blue);
  if(a[1]!==a[2]){const X=new V(6,base.y,0);g.edge(base,X);g.point(X,'x = '+a[2],blue);}
  if(b[1]!==b[2]){const Y=new V(0,base.y,-5);g.edge(base,Y,green);g.point(Y,'y = '+b[2],green);}
  return 'Độ cao là kết quả. M ứng với ('+x+', '+y+'). Mỗi điểm là một mẫu nguyên, đường nối để so sánh.';
}

// Đường lấy mẫu giữ một tham số cố định. Không suy diễn tính liên tục giữa hai mẫu nguyên.
export function trace(g:Diagram,row:Row,x:number,y:number){
  const [,a,b,,calc]=row;
  const lines=[{axis:a,selected:x,f:(t:number)=>calc(t,y),color:blue},{axis:b,selected:y,f:(t:number)=>calc(x,t),color:green}].filter(l=>l.axis[1]!==l.axis[2]);
  const all=lines.map(l=>Array.from({length:l.axis[2]-l.axis[1]+1},(_,k)=>l.f(l.axis[1]+k)));
  const lo=Math.min(0,...all.flat()),hi=Math.max(0,...all.flat()),range=hi-lo||1;
  const extent=Math.max(...all.map(s=>s.length-1));
  const at=(k:number,z:number)=>new V(k*9/extent,(z-lo)*5.6/range);
  g.path([at(0,0),at(extent,0)],purple,.72);
  lines.forEach((l,j)=>{
    const pts=seq(all[j].length,k=>at(k,all[j][k]));
    g.path(pts,l.color,.88);
    pts.forEach((p,k)=>{
      const n=k+l.axis[1],chosen=n===l.selected;
      const label=chosen||!k||k===pts.length-1?(l.axis[0].length>8?(j?'y':'x'):l.axis[0])+'='+n+' → '+fmt(all[j][k]):'';
      g.point(p,label,chosen?amber:l.color,chosen?1.3:.72);
    });
  });
  return 'Thay '+lines[0].axis[0]+' trên đường lam'+(lines.length===2?', thay '+b[0]+' trên đường ngọc':'')+'. Giữ nguyên biến còn lại. Mỗi chấm ứng với một giá trị nguyên.';
}
