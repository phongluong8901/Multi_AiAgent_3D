import { Diagram,V,O,polar,seq,rad,tau,blue,green,amber,pink,purple,valueText as fmt } from './diagram';

type Fn=(t:number)=>number;
type Family=[number,number,Fn,Fn?,number?];
// Giữ chiều hai cận và chuẩn hóa riêng hai trục khi biên độ thay đổi lớn.
function integrand(i:number,x:number,y:number):Family|undefined {
  switch(i){
    case 344:case 480:case 481:return [x,y,t=>t*t];
    case 478:case 518:return [i===518?-x:x,y,t=>t];
    case 479:return [-x,x,t=>y*t*t];
    case 482:return [0,x,t=>t**y];
    case 483:return [y*x,x*x,t=>t];
    case 484:return [x,x+y,t=>t,t=>2*x+y-t];
    case 491:return [0,x,t=>t,()=>y];
    case 509:return [x,y,t=>Math.exp(t/2)/2];
    case 510:return [0,x,t=>1/Math.sqrt((x+y)**2-t*t)];
    case 511:case 512:case 616:return [-x,x,t=>t**(2*y+(i===512?1:0))];
    case 513:return [x,x+y,t=>2*x+y-t];
    case 514:return [0,tau*x,t=>y+Math.sin(t)];
    case 515:return [0,Math.PI/2,t=>Math.sin(t)*Math.cos(t)**(x+y)];
    case 516:return [0,x*y*rad,t=>Math.sin(t)];
    case 519:case 520:return [0,y,t=>x*t];
    case 613:return [x,y,t=>x+y-t];
    case 618:return [0,y,t=>t===0?0:t**x*Math.log(t)];
  }
}
function family(i:number,x:number,y:number,v:number):Family|undefined{
  switch(i){
    case 46:return [-7,7,t=>x*t,undefined,y];
    case 50:case 538:case 544:case 545:return [i===544?0:-7,7,t=>y*t,undefined,x];
    case 51:case 52:case 55:return [.5,7,t=>y/t,undefined,x];
    case 53:return [.5,7,t=>12/t,undefined,x];
    case 54:return [-7,7,t=>t*y,undefined,2*x-7];
    case 100:return [-7,7,t=>t*y+2,undefined,x];
    case 101:return [0,7,t=>t*y/x,undefined,x];
    case 103:return [-1,7,t=>y*(t-2)+3,undefined,x];
    case 104:return [0,x,t=>y*(1-t/x),undefined,x];
    case 133:return [-2,8,t=>x-t,t=>y-t];
    case 134:return [-1,2,t=>1-x*t,t=>2-y*t];
    case 136:return [-1,7,t=>x-t,t=>t-y,v];
    case 137:case 138:return [-1,3,t=>t*t+(i===137?1:2)*x*t-y,()=>0,v];
    case 139:case 140:case 141:case 87:case 125:case 535:return [0,7,t=>(t-x)*(t-y),()=>0,i===125?3:x];
    case 142:return [v-1,2,t=>(t-1)*(x*t+y),()=>0,v];
    case 185:return [-6,6,t=>y*t*t,undefined,x];
    case 186:case 187:case 188:case 189:return [-3,8,t=>t*t,t=>x*t+y];
    case 194:case 268:return [-6,6,t=>t*t+y,undefined,x];
    case 195:case 196:return [-x-4,-x+4,t=>t*t+2*x*t+y,undefined,-x];
    case 197:return [-7,7,t=>t*t-y*y,undefined,x];
    case 198:return [x-4,x+4,t=>-t*t+2*x*t-y,undefined,x];
    case 199:return [0,9,t=>(t-2)*(t-y-2),undefined,x];
    case 208:return [0,7,t=>(t-x)*(t-y)*(t-2),()=>0,2];
    case 209:return [-7,2,t=>t**3+x*t*t+y*t+1];
    case 210:case 211:case 212:return [-2*x-2,2*x+2,t=>t**3+(i===210?x:i===211?-3*x:-3*x*x)*t+(i===212?-(x**3)*y/5:y),()=>0,i===211?undefined:v];
    case 213:return [0,7,t=>(t-x)*(t-y)*(t-2)*(t-3),()=>0,x];
    case 269:return [-1,7,t=>t-y,()=>0,x];
    case 270:return [-5,6,t=>t*t+2*t+y,undefined,x];
    case 271:case 537:return [-7,1,t=>x*t+y,()=>0,v];
    case 302:case 508:return [0,7,t=>t*t,t=>(x+y)*t-x*y,x];
    case 303:case 503:return [-6,6,t=>Math.abs(t*t-y),t=>t*t-y,x];
    case 304:return [-6,6,t=>Math.abs(t)-y,t=>t-y,x];
    case 305:return [-3,7,t=>(t-2)**2+y,t=>t*t,x];
    case 329:case 332:return [.25,7,t=>Math.log(t)/Math.log(i===329?y:y/10),undefined,x];
    case 334:case 392:case 441:case 673:{
      const a=i===334||i===673?x:y;
      return [0,7,t=>t*t,t=>2*a*t-a*a,i===334||i===673?y:x];
    }
    case 335:return [0,7,t=>y*t*t,t=>y*x*(2*t-x),x];
    case 336:return [x-.15,x+.15,Math.sqrt,t=>Math.sqrt(x)+(t-x)/(2*Math.sqrt(x)),x+y/100];
    case 341:case 342:case 343:{
      const f=i===343?Math.sqrt:(t:number)=>t*t;
      return [0,7,f,t=>f(x)+(t-x)*(f(y)-f(x))/(y-x||1),i===342?(x+2*y)/3:(x+y)/2];
    }
    case 471:return [-6,6,t=>Math.log(1+t*t)/y,undefined,x];
    case 472:return [0,4,t=>t*t,()=>x+y,v];
    case 473:return [0,1,t=>(x+y)*t-x,()=>0,v];
    case 474:return [-x,x+y,t=>t*t,undefined,x+y];
    case 501:return [-3,3,t=>(x-y)*t*t,undefined,0];
    case 502:return [-6,2,t=>t**3+x*t*t+y*t,t=>3*t*t+2*x*t+y];
    case 504:return [-2,8,t=>(t-y)**3,t=>6*(t-y),x];
    case 522:return [0,x,t=>y*t,undefined,x];
    case 526:case 527:{
      const mu=i===526?y:0,s=i===526?x:v;
      return [mu-3*s,mu+3*s,t=>Math.exp(-.5*((t-mu)/s)**2)/(s*Math.sqrt(tau)),undefined,mu+s];
    }
    case 528:case 532:return [0,6,t=>x*Math.exp(i===528?t:-t),undefined,y];
    case 529:return [0,4*v,t=>Math.exp(-x*t),()=>.5,v];
    case 530:return [0,9,t=>20+60*Math.exp(-x*t/10),()=>20,y];
    case 531:return [0,10,t=>100/(1+9*Math.exp(-x*t/10)),()=>100,y];
    case 533:return [-1,6,t=>y+(3-y)*t,undefined,x];
    case 536:return [-1,1,t=>Math.cos(x*Math.acos(t)),undefined,y/6];
    case 539:return [0,6,t=>y**t,undefined,x];
    case 540:return [0,6,t=>t**(y/2),undefined,x];
    case 541:case 543:return [0,6,t=>t*y+(i===541?1:3),undefined,x];
    case 546:return [0,6,t=>y-t,t=>t,x];
    case 615:return [0,6,t=>1/(1+t)**2,undefined,x];
    case 631:return [-3,6,Math.cosh,undefined,x/y];
    case 632:return [-3,6,Math.asinh,undefined,x/y];
    case 657:case 658:case 333:return [0,8,t=>100*(1+x/100)**t,t=>100*Math.exp(x*t/100),y];
    case 661:return [0,8,t=>100*2**(-t/y),undefined,x];
    case 674:return [0,7,t=>(t-x)**2,undefined,Math.min(x,y)];
  }
}

export function analysisModel(g:Diagram,i:number,x:number,y:number,v:number):string|undefined{
  const has=(...ids:number[])=>ids.includes(i);
  if(has(156,157,317,318,319,320,321,322,360,361,362,363,366,367,372,431,432,486,542)){
    const t=has(319,320)?y/10**x:i===431?2*Math.atan(x/y):i===432?Math.atan(x/y):
      (has(360,363,542)?x*y:i===486?10*(x+y):has(366,367)?v:i===372?10*y:has(318,321)?10*x:10*x+y)*rad;
    const P=polar(1,t),H=new V(P.x,0);
    g.circle(O,1);g.path([new V(-1.15,0),new V(1.15,0)],blue);g.path([new V(0,-1.15),new V(0,1.15)],blue);
    g.edge(O,P,amber);g.edge(O,H,green);g.edge(H,P,pink);
    g.face([O,...seq(51,k=>polar(.35,(t%tau)*k/50))],amber,.52);g.point(O,'O');g.point(P,'M');g.point(H,'H');
    if(has(157,321,361,363,366)){const T=new V(1,Math.tan(t));g.edge(new V(1,0),T,purple);g.path([O,T],amber);g.point(T,'T');}
    if(i===362||i===367){const Q=new V(1/Math.tan(t),1);g.edge(new V(0,1),Q,purple);g.path([O,Q],amber);g.point(Q,'Q');}
    return 'Góc '+fmt(t/rad)+'° · M = ('+fmt(P.x)+', '+fmt(P.y)+'). Hai hình chiếu là cos và sin.';
  }
  const integral=integrand(i,x,y),spec=integral??family(i,x,y,v);
  if(!spec)return;
  const [start,end,f,h,t]=spec;
  const a=start===end?start-1:Math.min(start,end),b=start===end?end+1:Math.max(start,end);
  const count=120,ts=Array.from({length:count+1},(_,k)=>a+(b-a)*k/count);
  const values=ts.flatMap(z=>h?[f(z),h(z)]:[f(z)]);
  const lo=Math.min(0,...values),hi=Math.max(0,...values),dy=hi-lo||1;
  const at=(u:number,w:number)=>new V(9*(u-a)/(b-a),5.6*(w-lo)/dy);
  const axis=Math.min(b,Math.max(a,0));
  g.path([at(axis,lo),at(axis,lo+dy)],blue,.75);g.path([at(a,0),at(b,0)],blue);
  for(let k=1;k<6;k++)g.path([at(a,lo+dy*k/6),at(b,lo+dy*k/6)],blue,.2);
  function curve(fn:Fn,color:number,fill:boolean){
    let last=at(a,fn(a));
    for(const z of ts.slice(1)){
      const pt=at(z,fn(z));
      g.edge(last,pt,color,.86);
      if(fill)g.face([last,pt,new V(pt.x,at(z,0).y),new V(last.x,at(z,0).y)],(fn(z)<0)!==(start>end)?pink:green,.36);
      last=pt;
    }
  }
  curve(f,blue,!!integral&&start!==end);
  if(h)curve(h,green,false);
  g.point(at(a,0),fmt(a),blue,.75);g.point(at(b,0),fmt(b),blue,.75);
  if(t!==undefined&&t>=a&&t<=b){
    const M=at(t,f(t));g.edge(M,at(t,0),amber);
    g.point(M,'M');if(h){const N=at(t,h(t));g.point(N,'N',green);g.edge(M,N,amber,1.45);}
    return 'M = ('+fmt(t)+', '+fmt(f(t))+')'+(h?' · N = ('+fmt(t)+', '+fmt(h(t))+')':'')+' · Hai trục dùng thang riêng.';
  }
  if(integral)return 'Cận '+fmt(start)+' → '+fmt(end)+(start===end?' · Hai cận trùng nhau.':' · Xanh ngọc là phần dương, hồng là phần âm theo chiều tích phân.');
  return 'Xanh lam là hàm đang xét'+(h?', xanh ngọc là đường đối chiếu.':'.')+' Hai trục dùng thang riêng.';
}
