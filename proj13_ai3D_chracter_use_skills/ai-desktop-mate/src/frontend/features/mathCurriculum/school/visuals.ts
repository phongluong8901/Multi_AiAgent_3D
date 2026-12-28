import {V,O,blue,green,amber,pink,polar,tau,rad,seq,valueText as fmt,type Diagram} from '../diagram';
import {chart} from '../sceneTools';
import {rectangle} from '../sceneKit';
import {evaluate} from '../expression';
import {sector,grid,clock} from './figures';
import {solid,solidViews} from './solids';
import type {Relation} from './relations';
import type {Variable} from './isolate';
export {solidViews};

// Các hướng tìm dùng cùng đối tượng hình học, đổi đoạn nổi bật theo đại lượng cần tìm.
export function drawRelation(g:Diagram,r:Relation,target:Variable,x:number,y:number,z:number){
 const {view,id,letters}=r, is=(s:string)=>id==='rel-'+s;
 const a=target==='x'?amber:blue,b=target==='y'?amber:green,c=target==='z'?amber:pink;
 const key=letters[target],result=key+' = '+fmt({x,y,z}[target]);
 if(solidViews.has(view))return solid(g,id,view,x,y,c);
 switch(view){
  case 'order':case 'seats':{
   const n=is('1-empty')?18:is('1-dozen')?20:is('1-left')?x:is('2-two')?2*x:is('1-shift')?x+y:is('1-between')?y:z;
   const cols=Math.min(n,is('1-empty')?9:10);
   for(let i=0;i<n;i++){
     const p=new V(i%cols,-Math.floor(i/cols));
     let col=i<z?c:blue;
     if(is('1-line')||is('1-chains'))col=i<x-1?a:i===x-1?c:b;
     if(is('1-between'))col=i>=x&&i<y-1?c:blue;
     if(is('1-dozen')||is('1-empty'))col=i<cols?(i<x?a:c):(i-cols<y?b:c);
     if(is('1-more'))col=i<2*x?a:b;
     if(is('1-bundle'))col=i<10?green:i<10+x?a:b;
     g.circle(p,.34,col);g.point(p,view==='order'?String(is('6-count')?3*(x+i):is('3-roman')?x+i:i+1):'',col,1.35);
   }
   return;
  }
  case 'array':{
   const m=is('2-pack')?5:is('4-four')?7:y;
   const rows=x+Number(is('2-chairs')||is('2-pack')||is('4-four'));
   grid(g,m,rows);
   for(let i=0;i<rows*m;i++){
    const used=is('3-shelf')?(i+1)%m!==0:is('7-workers')||i<z;
    if(used)g.point(new V(i%m+.5,Math.floor(i/m)+.5),is('7-workers')?'3':'',c,1.45);
   }
   return;
  }
  case 'packs':case 'split':case 'share':{
   let m=x,n=y;
   if(view==='packs'){
     const base=evaluate(r.formula,{x:0,y});
     m=z-base;n=base;
   }else if(view==='split'){
     m=z;n=is('2-half')?z:is('4-weight')?2*y:is('3-fair')?x/3:x-z;
   }else{m=is('6-rate')?y:Math.min(x,z);n=is('6-rate')?x-y:Math.abs(x-z);}
   const total=m+n;
   if(m>0)rectangle(g,0,0,8*m/total,1.4,a);
   if(n>0)rectangle(g,8*m/total,0,8*n/total,1.4,b);
   g.point(new V(4*m/total,.7),fmt(m),a);g.point(new V(8-4*n/total,.7),fmt(n),b);
   g.edge(new V(0,-.5),new V(8,-.5),c);g.point(new V(4,-.5),result,c);
   return;
  }
  case 'move':case 'segment':case 'signed':{
   if(is('1-return')){g.edge(new V(x,1),new V(x+3,1),a,2);g.point(new V(x,1),String(x));g.edge(new V(x+3,1),new V(x+3,0),b);g.point(new V(x+3,0),String(x+3));g.edge(new V(x+3,0),new V(z,0),c,2);g.point(new V(z,0),String(z));return;}
   const start=is('9-roots')?z-y:is('6-segment')?x/2:view==='signed'?-x:x;
   const end=is('4-gap')?10*y:is('6-segment')?y/2:view==='signed'?y:z;
   const h=Math.max(1,Math.abs(end-start)*.2);
   g.edge(new V(Math.min(0,start,end),0),new V(Math.max(start,end),0));
   g.edge(new V(start,h),new V(end,h),c,2);
   for(const [v,col] of [[start,a],[end,b]]){g.edge(new V(v,0),new V(v,h),col);g.point(new V(v,h),fmt(v),col);}
   if(is('6-mean'))g.point(new V(z,0),'M = '+fmt(z),c);
   return;
  }
  case 'bend':g.path([O,new V(0,is('2-road')?x:y),new V(is('2-road')?y:x,is('2-road')?x:y),new V(is('2-road')?y:x,0)],c);g.point(O,'A');g.point(new V(is('2-road')?y:x,0),'D');return;
  case 'hour':clock(g,7,x);sector(g,6*y,90-6*y,2.5,b);sector(g,360-6*x,90,2.5,a);return;
  case 'tank':case 'flow':{
   const k=is('3-liter')?z/(1000*x):view==='flow'?z/(x+y):z;
   rectangle(g,0,0,5,5,blue);rectangle(g,0,0,5,5*(is('6-tank')?1-k:k),green);
   g.point(new V(2.5,5*(is('6-tank')?1-k:k)),result,c);
   if(view==='flow'){g.edge(new V(1,6),new V(1,5),a,x/3);g.edge(new V(4,6),new V(4,5),b,y/3);}
   return;
  }
  case 'fraction':case 'chance':{
   const portions=view==='chance'?[z]:is('4-frac')?[x/4,y/8]:is('4-remain')?[x/10,y/20]:is('6-proper')?[x/2,y/3]:[x/20,y/40];
   portions.forEach((n,i)=>{rectangle(g,0,2*i,8,1,blue);if(n)rectangle(g,0,2*i,8*n,1,i?b:c);g.point(new V(8*n,2*i+1),fmt(n),i?b:c);});
   return;
  }
  case 'border':{
   if(is('5-walk')){rectangle(g,-y,-y,x+2*y,x+2*y,c);rectangle(g,0,0,x,x,a);return;}
   const m=is('2-square')?x:y,n=is('2-square')?y+1:x;
   grid(g,m,n);
   for(let i=0;i<m;i++)for(let j=0;j<n;j++)if(!i||i===m-1||j===n-1||(!j&&is('4-border')))g.point(new V(i+.5,j+.5),'',c,1.5);
   return;
  }
  case 'rect':{
   if(is('8-cross')){
    rectangle(g,0,0,x,x,a);rectangle(g,x,x,y,y,b);rectangle(g,0,x,x,y,c);rectangle(g,x,0,y,x,c);
   }else if(is('3-window')){rectangle(g,0,0,x,x);rectangle(g,x,0,x,x);g.edge(new V(0,-1),new V(y,-1),c);}
   else{rectangle(g,0,0,x,x);g.path(seq(81,i=>{const t=y*i/80;return new V(t<x?t:t<2*x?x:t<3*x?3*x-t:0,t<x?0:t<2*x?t-x:t<3*x?x:4*x-t);}),c);}
   return;
  }
  case 'angle':{
   sector(g,x,0,3,a);sector(g,y,x,3,b);
   if(is('7-angle'))sector(g,z,x/2,2,c);
   else if(is('7-exterior'))sector(g,z,0,2,c);
   else sector(g,z,x+y,3,c);
   g.point(O,'O');return;
  }
  case 'trap':{
   const u=is('5-trap')?2*x/3:x,v=is('5-trap')?x/3:y,h=is('5-trap')?y:3;
   g.polygon([O,new V(u,0),new V(v,h),new V(0,h)],'ABCD');
   g.edge(new V(0,h/2),new V((u+v)/2,h/2),c,1.7);return;
  }
  case 'tri':{
   if(is('5-cut')){rectangle(g,0,0,x,y);g.polygon([O,new V(x/2,0),new V(0,y)],'ABC',pink);}
   else if(is('7-perim')){const u=(x*x+36-y*y)/(2*x);g.polygon([O,new V(x,0),new V(u,Math.sqrt(36-u*u))],'ABC',c);}
   else g.polygon([O,new V(x,0),polar(y,Math.PI/3)],'ABC',c);
   return;
  }
  case 'iso':{
   const d=is('7-isos')?y/2:y,h=Math.sqrt(x*x-d*d);
   g.polygon([new V(-d,0),new V(d,0),new V(0,h)],'BCA');g.edge(O,new V(0,h),c);g.point(O,'H');return;
  }
  case 'similar':case 'ladder':{
   const w=is('8-scale')?Math.sqrt(2*x):is('8-alt')?y:y;
   const h=is('8-scale')?w:is('8-alt')?10:2,k=is('8-scale')?y:is('8-alt')?x/10:x/y;
   g.polygon([O,new V(w,0),new V(0,h)],'OAB',a);
   g.polygon([O,new V(w*k,0),new V(0,h*k)],'OMN',c);return;
  }
  case 'right':case 'distance':case 'slope':{
   if(is('10-perp')){
    const p=new V(x,y),h=new V(x-3*z/5,y-4*z/5);
    g.edge(new V(-4,4.25),new V(8,-4.75),blue);g.edge(p,h,c);g.point(p,'P');g.point(h,'H');return;
   }
   const u=is('12-arclen')?y:view==='right'?z:is('8-lines')?x-2:x;
   const v=is('12-arclen')?x*y:is('8-lines')?z-3:y;
   g.polygon([O,new V(u,0),new V(u,v)],'AHB');g.edge(O,new V(u,v),c,2);
   if(is('9-rail'))rectangle(g,0,0,u,v);return;
  }
  case 'ring':{
   if(is('8-factor')){rectangle(g,-x/2,-x/2,x,x,a);rectangle(g,-y/2,-y/2,y,y,b);}
   else {g.circle(O,x,a);g.circle(O,y,b);for(let i=0;i<60;i++)g.face([polar(x,tau*i/60),polar(x,tau*(i+1)/60),polar(y,tau*(i+1)/60),polar(y,tau*i/60)],c);}
   g.point(O,'O');return;
  }
  case 'chord':{
   g.circle(O,x);g.edge(O,new V(0,y),b);g.edge(new V(-z/2,y),new V(z/2,y),c,2);
   for(const s of [-1,1]){const p=new V(s*z/2,y);g.edge(O,p,a);g.point(p,s<0?'A':'B');}
   g.point(O,'O');g.point(new V(0,y),'H');return;
  }
  case 'tangent':{
   const p=new V(x,0),t=new V(y*y/x,y*z/x);g.circle(O,y,b);g.edge(O,p,a);g.edge(O,t,b);g.edge(t,p,c);g.point(O,'O');g.point(p,'P');g.point(t,'T');return;
  }
  case 'circle':case 'sector':case 'arc':{
   const radius=is('7-pie')||is('11-angle')?3:is('5-wheels')?x/2:x;
   const theta=is('7-pie')?x:is('9-sector')?y/x/rad:is('9-arc')?y:is('11-linear')?y/rad:is('11-angle')?x/rad:360;
   g.circle(O,radius,blue);sector(g,theta,0,radius,c);g.edge(O,new V(radius,0),a);g.point(O,'O');
   g.point(polar(radius,theta*rad),result,b);return;
  }
  case 'ellipse':case 'hyperbola':{
   if(view==='ellipse')g.circle(O,x,a,true,y);
   else for(const sign of [-1,1])g.path(seq(81,i=>new V(sign*x*Math.cosh((i-40)/40),y*Math.sinh((i-40)/40))),a);
   g.edge(new V(-z/2,0),new V(z/2,0),c);g.point(new V(-z/2,0),'F₁');g.point(new V(z/2,0),'F₂');return;
  }
  case 'parabola':{
   const v=Math.sqrt(2*x*y),p=new V(x,v),f=new V(y/2,0),q=new V(-y/2,v);
   g.path(seq(101,i=>{const t=v*(i-50)/40;return new V(t*t/(2*y),t);}),a);
   g.edge(new V(-y/2,-v),q,b);g.edge(q,p,c);g.edge(p,f,c);g.point(p,'M');g.point(q,'H');g.point(f,'F');return;
  }
  case 'vector':{
   g.edge(O,new V(x,y),a);g.edge(O,new V(3,-2),b);g.point(new V(x,y),'u');g.point(new V(3,-2),'v');
   const foot=new V(3*z/13,-2*z/13);g.path([new V(x,y),foot],c);g.point(foot,'H');return;
  }
  case 'balance':g.edge(O,new V(z,0),c);g.point(O,'O');g.point(new V(z,0),'m = '+y,b,Math.sqrt(y));return;
  case 'secant':chart(g,[t=>t*t,t=>x*x+z*(t-x)],0,x+y,x,['A','Dây']);return;
  case 'derivative':
   if(is('11-speed'))chart(g,[t=>x*t**3,t=>x*y**3+z*(t-y)],0,y*1.3,y,['s','Tiếp tuyến']);
   else chart(g,[t=>t*t+y,t=>2*x*t+z],0,x*1.5,x,['f','Tiếp tuyến']);return;
  case 'primitive':chart(g,[t=>t*t/2+z],0,x*1.3,x,['F']);return;
  case 'area':{
   if(is('12-area'))chart(g,[t=>x*t*(y-t)],0,y,y/2,['Hiệu'],true);
   else if(is('12-average'))chart(g,[t=>x*t**3,()=>z],0,y,y,['f','TB'],true);
   else chart(g,[t=>(is('12-force')?9800:1)*x*t],0,y,y,[is('12-force')?'Lực/m':is('12-wire')?'Mật độ':'Lực'],true);
   return;
  }
  case 'curve':case 'log':case 'exp':{
   const swap=target==='y'||(target==='z'&&view==='exp');
   const [,lo,hi]=r.axes[swap?1:0];
   chart(g,[t=>evaluate(r.formula,swap?{x,y:t}:{x:t,y})],lo,hi,swap?y:x,[letters.z]);return;
  }
  default:throw Error('Chưa có hình cho '+id);
 }
}
