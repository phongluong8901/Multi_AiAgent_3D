import {V,O,seq,tau,blue,green,amber,type Diagram} from '../diagram';
import {prism} from '../sceneTools';

export const solidViews=new Set(['prism','box','pyramid','disk','shell','cone','cylinder']);

// Lát cắt ngang trong hệ trục của Three.js, trục đứng là y.
export function solid(g:Diagram,id:string,view:string,x:number,y:number,color:number){
  if(view==='box'||view==='prism'||view==='pyramid'){
    const a=x/2;
    const base=[new V(-a,0,-a),new V(a,0,-a),new V(a,0,a),new V(-a,0,a)];
    if(view==='prism')base.pop();
    if(id==='rel-5-open'||id==='rel-7-box'){
      if(id==='rel-5-open')g.polygon(base,'ABCD');
      base.forEach((p,i)=>{
        const q=base[(i+1)%4],up=new V(0,y);
        g.polygon([p,q,q.clone().add(up),p.clone().add(up)],'',color);
      });
    }else if(id==='rel-8-cube'){
      for(const shift of [-1.3*x,0,1.3*x])prism(g,base.map(p=>p.clone().add(new V(shift,0,0))),new V(0,y));
    }else prism(g,base,new V(0,y),view==='pyramid'?0:1);
    g.edge(O,new V(0,y),amber);g.point(new V(0,y),(id==='rel-8-cube'?'b = ':'h = ')+y,amber);
    return;
  }
  const ring=(r:number,h:number,c:number)=>g.circle(new V(0,h),r,c,false);
  if(view==='disk'){
    for(let j=1;j<=12;j++){
      const t=y*j/12;
      ring(Math.sqrt(x*t),t,j===6?amber:color);
    }
    const r=Math.sqrt(x*y/2);
    g.face([new V(0,y/2),...seq(49,j=>new V(r*Math.cos(tau*j/48),y/2,r*Math.sin(tau*j/48)))],amber,.4);
    g.edge(O,new V(0,y),blue);g.point(new V(0,y),'L');
    return;
  }
  if(view==='shell'){
    for(let j=1;j<=8;j++){
      const t=y*j/8,h=x*t*t,c=j===5?amber:color;
      ring(t,h,c);ring(t,0,c);
      for(const s of [-1,1])g.edge(new V(s*t,0),new V(s*t,h),c,.5);
    }
    g.point(new V(y,x*y*y),'b');return;
  }
  const h=view==='cone'?Math.sqrt(y*y-x*x):y,r=view==='cone'?0:x;
  ring(x,0,blue);
  if(r)ring(r,h,green);
  for(let i=0;i<24;i++){
    const u=Math.cos(tau*i/24),v=Math.sin(tau*i/24);
    const p=new V(x*u,0,x*v),q=new V(r*u,h,r*v);
    g.path([p,q],color,.45);
    if(!i){g.edge(O,p,amber);g.edge(p,q,green);g.point(p,'A');g.point(q,view==='cone'?'S':'B');}
  }
  g.edge(O,new V(0,h));g.point(O,'O');
}
