import {Diagram,V,O,polar,seq,rad,blue,green,purple,amber,pink,valueText as fmt} from './diagram';
import type {Row} from './discreteModels';

const fib=(n:number)=>{let a=0,b=1;for(let k=0;k<n;k++)[a,b]=[b,a+b];return a;};
type Parts=[string,number,number,string,string];
// Tách đúng hai thành phần trong ví dụ. Hình chữ nhật cho tích, đoạn có hướng cho tổng, tia qua gốc cho tỉ số.
function operands(i:number,x:number,y:number):Parts|undefined{
  const plus=(a:number,b:number,l:string,r:string):Parts=>['+',a,b,l,r];
  const minus=(a:number,b:number,l:string,r:string):Parts=>['−',a,b,l,r];
  const times=(a:number,b:number,l:string,r:string):Parts=>['×',a,b,l,r];
  const ratio=(a:number,b:number,l:string,r:string):Parts=>['/',a,b,l,r];
  switch(i){
    case 0:return times(2**x,2**y,'2ᵐ','2ⁿ');
    case 2:return times(x*x,y*y,'a²','b²');
    case 35:return times(x,y,'x','y');
    case 36:return times(Math.abs(x),Math.abs(y),'|x|','|y|');
    case 41:return plus(-x,-y/4,'−x','−y/4');
    case 42:return times(60/y,x,'60/n','m');
    case 43:return ratio(1,x*(x+y),'1','a(a+b)');
    case 47:return ratio(3*x+3*y,x+y,'3x+3y','x+y');
    case 48:return ratio(x*y+2*y,x+2,'xy+2y','x+2');
    case 49:return ratio(2*x,2*y,'2x','2y');
    case 71:return minus(9*(x*x+y*y)/4,2*(x*x+y*y),'9R²','a²+b²+c²');
    case 82:return ratio(10*x+y,99,'10x+y','99');
    case 84:return plus((x+y+2)/2,(x-y+2)/2,'P(1)/2','P(−1)/2');
    case 85:return times(x+2,y+3,'x+2','y+3');
    case 86:return plus(y*y,x,'y²','x');
    case 97:return minus(x**y,2**y,'xʸ','2ʸ');
    case 98:return plus((x-y/2)**2,3*y*y/4,'(x−y/2)²','3y²/4');
    case 99:return plus(x**(2*y+1),2**(2*y+1),'xⁿ','2ⁿ');
    case 117:return ratio(-x,-y,'−x','−y');
    case 118:return plus(x/3,y/4,'x/3','y/4');
    case 119:return ratio(x/3,y/4,'x/3','y/4');
    case 120:case 457:return minus(1/x,1/(x+y),'1/x','1/(x+y)');
    case 122:return ratio(-y,2*x-7,'−b','a');
    case 124:return times(x,y*y-1,'x','(y−1)(y+1)');
    case 126:return minus(60/x,60/(x+y),'t₁','t₂');
    case 127:return plus(x,x*y/100,'Gốc','Tăng');
    case 128:return ratio(10*x+30*y,x+y,'10x+30y','x+y');
    case 135:return minus((x+y)**2,4*x*y,'S²','4P');
    case 175:return ratio(Math.sqrt(x),Math.sqrt(y),'√x','√y');
    case 176:return times(x,Math.sqrt(y),'x','√y');
    case 177:return ratio(Math.sqrt(x*y),y,'√(xy)','y');
    case 178:return ratio(1,Math.sqrt(x)+Math.sqrt(y),'1','√x+√y');
    case 179:return ratio(1,Math.cbrt(x)+Math.cbrt(y),'1','∛x+∛y');
    case 180:return minus(Math.sqrt(Math.max(x,y)),Math.sqrt(Math.min(x,y)),'Căn lớn','Căn nhỏ');
    case 181:return plus(Math.sqrt(x),Math.sqrt(y),'√x','√y');
    case 182:return times(Math.cbrt(x),Math.cbrt(y),'∛x','∛y');
    case 231:return ratio(x*y,(x+y+1)**3,'xyz','(x+y+z)³');
    case 261:return times(x,y,'p−a','rₐ');
    case 273:return plus(x,y,'Bội tại 1','Bội tại −1');
    case 274:return times((-1)**x,y,'(−1)ⁿ','Tích nghiệm');
    case 299:return times(x*x,y,'Hệ số²','Phương sai');
    case 300:return ratio(x-y,Math.sqrt(2*(x*x+y*y)),'x−y','Chuẩn hóa');
    case 327:return ratio(2**(x/2),2**(y/2),'2^(x/2)','2^(y/2)');
    case 337:return times(6*x**5,y/100,'f′(x)','dx');
    case 356:return ratio(2*x*y,2*x+2*y-x*y,'2pq','2p+2q−pq');
    case 357:return minus(360*(x+y+4),360*(x+y+2),'360(V+F)','360E');
    case 358:return minus(3*(x+3),6,'3V','6');
    case 359:return minus(360,3*(x-2)*180/x,'Vòng tròn','Ba góc');
    case 369:return ratio(x/10**y,1/10**y,'x/10ʸ','1/10ʸ');
    case 379:return ratio(x*x,x*x+y*y+1,'a²','a²+b²+c²');
    case 380:return times(x/2,y/Math.sqrt(2),'AP sin 30°','AQ sin 45°');
    case 389:case 443:return plus(x**3+y**3,1,'x³+y³','1³');
    case 396:return plus(x*x,x+1,'x²','x+1');
    case 403:return times(x/2,y,'AM','Tỉ lệ');
    case 409:return minus(fib(x+y-1)*fib(x+y+1),fib(x+y)**2,'Fₙ₋₁Fₙ₊₁','Fₙ²');
    case 411:case 534:return ratio(x*x-y*y,x-y,'x²−y²','x−y');
    case 412:return times(x,(y+1)/2,'Bước','Chỉ số TB');
    case 414:return plus(x,2*y,'x','2y');
    case 415:return plus(2*x,y,'2x','y');
    case 425:return times(x,y,'Số nhóm','Mỗi nhóm');
    case 427:return plus(x*y,1,'ab','1');
    case 434:case 644:return plus((x/y)**2,(y/x)**2,'u²','1/u²');
    case 435:case 585:return ratio(x,y,'x','y');
    case 436:return ratio(2*y,x*x,'2y','x²');
    case 437:return plus(x,y,'Tiếp tuyến 1','Tiếp tuyến 2');
    case 438:return ratio((y+1)*(x+1)*(x+y),x*y,'Tích các tổng','xy');
    case 439:return ratio(4-x/4-y/4,1+x*y/16,'4−a−b','1+ab');
    case 440:return plus((x/(x+y))**2,(y/(x+y))**2,'a²','b²');
    case 444:return times(x+y,x+y,'x+y','x+y');
    case 470:return minus(Math.max(x,y),Math.min(x,y),'Mức cao','Mức thấp');
    case 506:case 507:return plus(y,1/10**x,'Giới hạn','Sai số');
    case 517:return times(Math.exp(x*y),x/y-1/y**2,'exp(xy)','x/y−1/y²');
    case 550:case 650:return plus(x*x+y*y,i===550?5:25,'x²+y²',i===550?'1²+2²':'3²+4²');
    case 551:return times(x%3===0?0:x%3===1?1:-1,y%2?1:-1,'Theo 3','Theo 5');
    case 553:return minus(x**3,y**2,'x³','y²');
    case 554:return minus(x**3+y**3,(x+y)**3,'x³+y³','(x+y)³');
    case 559:return times(x,(3*x+2*y-3)/2,'n','(3n±1)/2');
    case 568:return ratio(x*x,y,'a²','u');
    case 591:return plus((x+y)/6,8/6,'1/h₁+1/h₂','1/h₃+1/h₄');
    case 598:return times(1/(1-2**(-x)),1/(1-3**(-x)),'Thừa số 2','Thừa số 3');
    case 602:return minus(x*x+2,y**3,'x²+2','y³');
    case 608:case 662:return times(x,y,'x','y');
    case 614:return ratio(y-x,2,'Độ dài','2');
    case 617:return ratio(x*x-y,2*x+1,'t²−c','2t+b');
    case 624:return plus(x*x+y*y,x*y,'x²+y²','xy');
    case 626:return plus((2**(2*x+1)-2)/(2*x+1),2,'Quỹ đạo','Hai tập');
    case 630:return times(x,y/10,'n','p');
    case 633:return ratio(1,1-x/10,'1','1−q');
    case 640:return minus(x**3,y**3,'x³','y³');
    case 641:case 642:return times(x/(i===641?4:7)-1,y-3,'Cơ số − 1','y−3');
    case 643:return plus(4**x+1,-y*2**x,'t²+1','−yt');
    case 645:return minus(x*Math.log(2),y*Math.log(3),'x ln 2','y ln 3');
    case 663:return minus(x,2*y,'Lấy mẫu','2B');
    case 675:return plus(.9*x,.1*y,'0,9m','0,1g');
  }
}
export function concept(g:Diagram,i:number,row:Row,x:number,y:number,v:number):string|undefined{
  if([19,21,204,206,370,399,428,430,560].includes(i)){
    // Truy hồi từ các hệ số tổ hợp thay vì duyệt các hoán vị.
    const factorial=(n:number)=>{let s=1;for(let j=2;j<=n;j++)s*=j;return s;};
    const n=i===399?2*x-1:i===428?x+2*y-1:[204,206,370,430,560].includes(i)?x+y:x;
    const m=i===428?y-1:i===399?x-1:i===430?x:n;
    const vals:number[]=[];let s=0;
    for(let j=0;j<=m;j++){
      const bin=factorial(n)/factorial(j)/factorial(n-j);
      if(i===19){if(j)s+=(-1)**(j+1)*bin;}
      else if(i===21||i===560)s+=(-1)**j*factorial(n)/factorial(j);
      else s=[204,206,370].includes(i)?factorial(n)/factorial(n-j):bin;
      vals.push(s);
    }
    const peak=Math.max(...vals.map(Math.abs),1);
    const pts=seq(vals.length,j=>new V(8*j/(m||1),4*vals[j]/peak));
    const pos=i===19||i===21?Math.min(x,y):i===206||i===370?x:m;
    g.path(pts,blue);pts.forEach((P,j)=>g.point(P,j===pos?fmt(vals[j]):'',j===pos?amber:green));
    return (i===19||i===21||i===560?'Tổng bù trừ':i===204||i===206||i===370?'Tích giảm dần':'Hệ số nhị thức')+' theo từng bước. Bước '+pos+' đạt '+fmt(vals[pos])+(i===430?', sau đó lấy nghịch đảo.':i===399?', sau đó lấy dư theo x³.':'.');
  }
  if([410,647,619].includes(i)){
    let a=i===619?2*x:fib(x),b=i===619?1:fib(y),j=0;
    while(b){
      g.edge(new V(0,-j),new V(a,-j),blue);
      g.point(new V(a,-j),String(a),green);
      const r=a%b;
      g.point(new V(r,-j),'Dư '+r);
      [a,b]=[b,r];j++;
    }
    return 'Mỗi hàng là một phép chia Euclid. Ước chung lớn nhất là số chia cuối '+a+'.';
  }
  if(i===81){
    for(let j=0;j<v;j++){
      if(j<x)g.point(new V(j,1),'',blue,1.4);
      if(j<y)g.point(new V(j,0),'',green,1.4);
    }
    return 'Ghép một thừa số 2 màu lam với một thừa số 5 màu ngọc để tạo 10. Bổ sung hàng ngắn cho đủ '+v+' cặp.';
  }
  if(i===400){
    let carry=0;
    for(let j=0;j<4;j++){
      const a=(x>>j)&1,b=(y>>j)&1,total=a+b+carry;
      g.point(new V(-j,2),'a'+j+' = '+a,blue);
      g.point(new V(-j,1),'b'+j+' = '+b,green);
      g.point(new V(-j,0),'s'+j+' = '+total%2);
      carry=total>>1;
      if(carry)g.edge(new V(-j,0),new V(-j-1,2),pink);
    }
    return 'Cộng từng cột bit từ phải qua trái. Mỗi đường hồng chuyển một đơn vị nhớ.';
  }
  if(i===548||i===609){
    g.circle(O,2);
    for(let j=0;j<7;j++){
      const chosen=i===548?[x%7,2*x%7,3*x%7].includes(j):j<v;
      g.point(polar(2,j*Math.PI*2/7),String(i===548&&j>3?j-7:j),chosen?amber:blue);
    }
    return i===548?'Các đại diện của x, 2x, 3x theo modulo 7 nằm trong khoảng từ −3 tới 3.':'Hai tập gồm x và y số liên tiếp từ 0 cho đúng số dư đạt cận dưới.';
  }
  if(i===648){
    let n=10*x+y,j=0;
    for(let k=13;k>=2;k--){
      const f=fib(k);
      if(f>n)continue;
      n-=f;g.edge(new V(0,-j),new V(f,-j),blue);g.point(new V(f,-j),String(f));j++;
    }
    return 'Mỗi bước lấy số Fibonacci lớn nhất không vượt phần còn lại. Các đoạn cộng lại bằng '+(10*x+y)+'.';
  }
  const terms=operands(i,x,y);
  if(terms){
    const [op,a,b,l,r]=terms;
    const note=l+' = '+fmt(a)+' · '+r+' = '+fmt(b)+' · ';
    if(op==='×'||op==='/'){
      const u=op==='×'?a:b,w=op==='×'?b:a;
      let maxX=0,maxY=0;
      for(let j=row[1][1];j<=row[1][2];j++)for(let k=row[2][1];k<=row[2][2];k++){
        const pair=operands(i,j,k)!;
        maxX=Math.max(maxX,Math.abs(pair[op==='×'?1:2]));
        maxY=Math.max(maxY,Math.abs(pair[op==='×'?2:1]));
      }
      const X=new V(6*u/(maxX||1),0),Y=new V(0,4*w/(maxY||1)),P=X.clone().add(Y);
      g.path([new V(6,0),O,new V(0,4)],blue,.38);
      g.point(O,'O',blue);g.edge(O,X);g.edge(O,Y,green);
      g.point(X,op==='×'?l:r,blue);g.point(Y,op==='×'?r:l,green);
      if(op==='×'){g.face([O,X,P,Y],u*w<0?pink:green,.3);g.edge(X,P,green);g.edge(Y,P,blue);}
      else {g.edge(O,P,amber,1.4);g.path([X,P,Y],purple);}
      g.point(P,'M');
      return note+(op==='×'?'Diện tích biểu diễn độ lớn của tích.':'Tỉ số bằng tung độ M chia hoành độ M.')+' Hai trục dùng thang riêng.';
    }
    const end=a+(op==='+'?b:-b),k=8/Math.max(1e-10,Math.abs(a),Math.abs(end));
    g.edge(O,new V(k*a,0),blue);g.edge(new V(k*a,-1.25),new V(k*end,-1.25),green);
    g.edge(new V(0,-2.5),new V(k*end,-2.5),amber);
    g.path([new V(k*a,0),new V(k*a,-1.25)],blue);g.path([new V(k*end,-1.25),new V(k*end,-2.5)],green);
    g.point(O,'0',blue);g.point(new V(k*a,0),l,blue);g.point(new V(k*end,-1.25),op+' '+r,green);g.point(new V(k*end,-2.5),fmt(v));
    return note+'Lần lượt dịch chuyển theo hai đoạn. Đoạn cam nối từ 0 tới kết quả.';
  }
  if([1,3,200,202,272,288,328,330,331,505,558,610].includes(i)){
    const [a,n]=i===1?[2,x*y]:i===3||i===610?[x,y]:i===200?[1+x,y]:i===272?[x-2,y]:i===328?[v,y]:i===330?[2,x]:i===331?[x/4,y]:i===505?[10,x]:i===558?[Math.sqrt(1+x/10),y]:[2,x+y];
    const count=Math.abs(n),vals=Array.from({length:count+1},(_,j)=>(i===505?y:1)*a**(j*Math.sign(n)));
    const max=Math.max(1,...vals.map(Math.abs));
    vals.forEach((z,j)=>{
      const P=new V(j*8/(count||1),z*4/max);
      if(j)g.edge(new V((j-1)*8/count,vals[j-1]*4/max),P,green);
      g.point(P,!j||j===count?fmt(z):'',j===count?amber:blue);
    });
    return 'Mỗi bước '+(n<0?'chia cho ':'nhân với ')+fmt(a)+'. Tổng cộng '+count+' bước.'+(i===330?' Logarit đếm số lần nhân.':'');
  }
  if(i===105){
    const H=new V(-x*y/(1+x*x),y/(1+x*x)),d=new V(1,x).setLength(1.5*v);
    g.edge(H.clone().add(d),H.clone().sub(d));g.edge(O,H,amber);g.point(O,'O');g.point(H,'H');
    return 'OH vuông góc với đường thẳng y = ax + b.';
  }
  if([405,421,447].includes(i)){
    const t=y*5*rad;
    for(const r of [x,v]){const c=new V(r/Math.sin(t),0);g.circle(c,r,r===x?blue:green);g.point(c,r===x?'I':'J');}
    for(const sign of [-1,1])g.edge(O,polar(v/Math.sin(t)+v,sign*t));
    g.point(O,'A');return 'So sánh hai bán kính trên cùng phân giác góc A. Cả hai đường tròn tiếp xúc hai cạnh.';
  }
  if([192,364,365,368,404,433,113].includes(i)){
    const a=(i===433?50+x:i===365?x*y:i===368?10*y:i===113||i===364?10*x:10*x+y)*rad;
    const b=(i===433?70+y:i===113||i===364?10*y:180)*rad;
    g.circle(O,1);g.point(O,'O');g.edge(O,polar(1,a));g.edge(O,polar(1,b),green);g.point(polar(1,a),fmt(a/rad)+'°');g.point(polar(1,b),fmt(b/rad)+'°');
    if(i===365)for(let j=1;j<x;j++)g.edge(O,polar(1,j*y*rad),purple);
    return 'Các góc được đo từ nửa trục ngang dương trên đường tròn đơn vị.';
  }
  if(i===601){
    const r=Math.sqrt(x*y);g.circle(O,r);g.point(O,'O');
    for(let j=-Math.floor(r);j<=r;j++)for(let k=-Math.floor(r);k<=r;k++)if(j*j+k*k===x*y)g.point(new V(j,k),'',green);
    return 'Mỗi điểm nguyên trên đường tròn cho một cặp có thứ tự, kể cả dấu.';
  }
  if([323,324,325,326,406,407,408,409,413,456,458,623,634,635,636,637,646,659,660].includes(i)){
    const second=[413,635,659,660].includes(i),both=i===408||i===646,n=both?x+y:second?y:x;
    const get=(j:number)=>both?fib(j):row[4](second?x:j,second?j:y);
    const pts=seq(n,j=>new V(j+1,get(j+1)));
    const max=Math.max(...pts.map(p=>Math.abs(p.y)),1e-9);
    g.path([O,new V(n,0)],blue);
    pts.forEach((p,k)=>{p.y*=n*.58/max;g.point(p,k===n-1||!k?fmt(get(k+1)):'',k===n-1?amber:green);if(k)g.edge(pts[k-1],p,green);});
    return 'Từ số hạng thứ nhất đến chỉ số '+n+'. Mỗi chấm ứng với một bước, giá trị cuối được tô cam.';
  }
  return undefined;
}
