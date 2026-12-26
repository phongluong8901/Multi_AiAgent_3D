import {V,O,polar,rad,seq,amber,blue,green,pink,valueText as fmt,type Diagram} from '../diagram';
import {rectangle} from '../sceneKit';

// Mốc được đặt theo tỉ lệ thật. Tách nhãn theo chiều dọc khi số đang xét gần đầu đoạn.
export function interval(g:Diagram,a:number,b:number,x:number,pick?:number){
  const t=(x-a)/(b-a)*8;
  g.edge(O,new V(8,0),blue);
  for(let i=0;i<=10;i++)g.edge(new V(.8*i,-.13),new V(.8*i,.13),blue,.6);
  g.point(O,fmt(a),pick===a?green:blue);
  g.point(new V(8,0),fmt(b),pick===b?green:blue);
  g.edge(new V(t,0),new V(t,1),amber);
  g.point(new V(t,1),fmt(x),amber);
  if(pick!==undefined)g.edge(new V(t,-.6),new V(pick===a?0:8,-.6),green,2);
}
export function grid(g:Diagram,w:number,h:number){
  for(let i=0;i<=w;i++)g.path([new V(i,0),new V(i,h)],blue,.5);
  for(let j=0;j<=h;j++)g.path([new V(0,j),new V(w,j)],blue,.5);
}
export function strip(g:Diagram,n:number,k:number,y=0,color=green){
  const d=8/n;
  for(let i=0;i<n;i++)rectangle(g,i*d,y,d,.8,i<k?color:blue);
}
export function clock(g:Diagram,h:number,m:number){
  const at=(v:number,r:number)=>polar(r,(90-6*v)*rad);
  g.circle(O,3);
  for(let i=0;i<60;i++){
    g.edge(at(i,2.96),at(i,i%5?2.85:2.65),i%5?blue:green,.8);
    if(i%5===0)g.point(at(i,3.35),String(i/5||12),i%15===0?green:blue,.5);
  }
  g.edge(O,at(m,2.55),blue,2);
  g.edge(O,at(h*5+m/12,1.75),amber,3);
  g.point(O);
}
export function bars(g:Diagram,ns:number[],names:string[],highlight=-1){
  const k=4/Math.max(...ns,1);
  g.edge(O,new V(ns.length*1.6,0));
  ns.forEach((v,i)=>{
    const x=i*1.6+.8, c=highlight===i?amber:i%2?green:blue;
    if(v>0)rectangle(g,x-.48,0,.96,v*k,c);
    g.point(new V(x,v*k),names[i]+' · '+fmt(v),c,.75);
  });
}
export function sector(g:Diagram,deg:number,start=0,r=3,color=green){
  const ps=seq(61,i=>polar(r,(start+i*deg/60)*rad));
  g.face([O,...ps],color);
  g.path([O,...ps,O],color);
}
export function angle(g:Diagram,deg:number){
  const p=polar(3,deg*rad);
  sector(g,deg,0,1.5);
  g.edge(O,p,green);g.edge(O,new V(3,0));
  g.point(O,'O');g.point(p,'B',green);g.point(new V(3,0),'A',blue);
  g.point(polar(1.2,deg*rad/2),deg+'°',amber,.5);
}
export function inequality(g:Diagram,z:number,left:boolean,closed:boolean){
  const p=new V(4,0),end=new V(left?0:8,0);
  g.edge(O,new V(8,0),blue);
  g.edge(new V(4+(left?-1:1)*(closed?0:.16),0),end,green,2.2);
  for(const t of [-.32,.32])g.edge(end,new V(end.x+(left?.4:-.4),t),green);
  if(closed)g.point(p,fmt(z),amber,1.4);
  else{g.circle(p,.16,amber);g.point(new V(4,.6),fmt(z),amber,.5);}
}
export function dots(g:Diagram,n:number,limit:number,cols=5){
  for(let i=0;i<n;i++)g.point(new V(i%cols,-Math.floor(i/cols)),'',i<limit?green:pink,2);
}
