import {register,type Axis} from './sceneKit';
import {Diagram,V,O,mix,polar,seq,blue,green,amber,purple,pink,tau,valueText as fmt,type Point} from './diagram';

export const {sin,cos,sqrt,PI:pi}=Math;
export type Rule=(g:Diagram,x:number,y:number,k:number)=>[string,string];
// Khóa gồm mã bài và tên công thức. Chỉ dùng chung các phép dựng cơ sở.
// Có thể khóa trục riêng cho từng thẻ nếu đại lượng đó chỉ cần ở các thẻ khác cùng nhóm.
type SceneKey=string|[key:string,lock:'x'|'y'|'xy'];
export function family(keys:SceneKey[],a:Axis,b:Axis,draw:Rule,space=false){
  keys.forEach((item,k)=>{
    const [key,lock]=typeof item==='string'?[item,'']:item;
    const constant=(axis:Axis):Axis=>['',axis[3],axis[3],axis[3]];
    register(key,lock.includes('x')?constant(a):a,lock.includes('y')?constant(b):b,
      (g,x,y)=>draw(g,x,y,k),space);
  });
}
export function dots(g:Diagram,n:number,cols:number,color=blue,x=0,y=0){
  for(let j=0;j<n;j++)g.point(new V(x+j%cols,y+Math.floor(j/cols)),'',color,1.6);
}
export function arc(g:Diagram,r:number,start:number,end:number,color=amber,c=O){
  const p=seq(81,i=>polar(r,start+(end-start)*i/80).add(c));
  g.path(p,color);return p;
}
export const ring=(n:number,r=1,t=0)=>seq(n,i=>polar(r,t+tau*i/n));
export const dist=(a:Point,b:Point)=>a.distanceTo(b);
export const join=(a:Point,b:Point)=>a.clone().add(b);
export function foot(p:Point,a:Point,b:Point){
  const u=b.clone().sub(a);
  return mix(a,b,p.clone().sub(a).dot(u)/(u.lengthSq()||1));
}
export function axis(g:Diagram,x:number,y:number){
  g.path([new V(-x),new V(x)],blue,.55);g.path([new V(0,-y),new V(0,y)],green,.55);
  g.point(new V(x),'x',blue,.5);g.point(new V(0,y),'y',green,.5);
}
export function mark(g:Diagram,a:Point,b:Point,name:string,col=amber){
  g.edge(a,b,col,1.25);g.point(mix(a,b),name,col,.7);
}
export function fact(n:number):number{return n<2?1:n*fact(n-1)}
export const choose=(n:number,k:number)=>k<0||k>n?0:Math.round(fact(n)/fact(k)/fact(n-k));
export function fib(n:number){let a=0,b=1;for(let i=0;i<n;i++)[a,b]=[b,a+b];return a}
export const series=(n:number,fn:(i:number)=>number)=>Array.from({length:n},(_,i)=>fn(i));
export function frac(g:Diagram,n:number,d:number,y:number){
  for(let j=0;j<d;j++){
    const a=j/d,b=(j+1)/d;
    g.polygon([new V(a,y),new V(b,y),new V(b,y+.14),new V(a,y+.14)],'',j<n?green:blue);
    if(j<n)g.face([new V(a,y),new V(b,y),new V(b,y+.14),new V(a,y+.14)],green,.5);
  }
}
// Chỉ co giãn hai trục độc lập khi so sánh đồ thị hàm số, hình hình học giữ đúng tỉ lệ.
export function chart(g:Diagram,fs:((t:number)=>number)[],lo:number,hi:number,x:number,names:string[],fill=false){
  const ys=fs.map(f=>series(121,j=>f(lo+(hi-lo)*j/120)));
  const ymin=Math.min(0,...ys.flat()),ymax=Math.max(0,...ys.flat());
  const pt=(t:number,y:number)=>new V((t-lo)*8/(hi-lo),y*4.5/(ymax-ymin||1));
  const origin=Math.min(hi,Math.max(lo,0));
  g.path([pt(lo,0),pt(hi,0)],blue,.6);g.path([pt(origin,ymin),pt(origin,ymax)],blue,.6);
  g.point(pt(lo,0),fmt(lo),blue,.5);g.point(pt(hi,0),fmt(hi),blue,.5);
  ys.forEach((vs,i)=>{
    const col=[blue,green,purple,pink][i%4];
    const pts=vs.map((v,j)=>pt(lo+(hi-lo)*j/120,v));
    g.path(pts,col);
    if(fill&&!i)for(let j=0;j<120;j++){
      const a=pts[j],b=pts[j+1];g.face([new V(a.x),a,b,new V(b.x)],vs[j]<0?pink:green,.34);
    }
    const P=pt(x,fs[i](x));g.point(P,names[i]+' = '+fmt(fs[i](x)),col);
    g.path([new V(P.x),P],amber);
  });
}
export function compare(g:Diagram,lo:number,hi:number,x:number,l:(t:number)=>number,r:(t:number)=>number,detail:string):[string,string]{
  chart(g,[l,r],lo,hi,x,['VT','VP']);const d=l(x)-r(x);
  return ['VT − VP = '+fmt(d),detail+' Điểm chọn '+fmt(x)+'.'];
}
export function prism(g:Diagram,base:Point[],offset:Point,ratio=1){
  const top=base.map(p=>p.clone().multiplyScalar(ratio).add(offset));
  g.polygon(base,'ABCDEFGH');if(ratio)g.polygon(top,'',green);else g.point(offset,'S');
  base.forEach((p,i)=>{
    const j=(i+1)%base.length;
    g.edge(p,top[i],green);g.face([p,base[j],top[j],top[i]],blue,.11);
  });
  return top;
}
export function graph3(g:Diagram,f:(x:number,y:number)=>number,r=2){
  for(let j=0;j<=16;j++){
    const u=r*(j/8-1);
    g.path(seq(33,i=>{const v=r*(i/16-1);return new V(u,f(u,v),v)}),blue,.52);
    g.path(seq(33,i=>{const v=r*(i/16-1);return new V(v,f(v,u),u)}),green,.52);
  }
}
