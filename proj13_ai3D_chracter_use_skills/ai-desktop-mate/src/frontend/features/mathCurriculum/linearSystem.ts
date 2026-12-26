import type {Group} from 'three';
import {Diagram,V,O,blue,green,amber,pink,purple,valueText as fmt} from './diagram';

// Dùng dạng ẩn ax + by = c để vẽ cả đường thẳng đứng, không thay b bằng một số khác.
export function solveSystem({a1=1,b1=1,c1=3,a2=1,b2=-1,c2=1}:Record<string,number>){
  const D=a1*b2-a2*b1,Dx=c1*b2-c2*b1,Dy=a1*c2-a2*c1;
  const lines=[[a1,b1,c1],[a2,b2,c2]];
  const empty=lines.some(([a,b,c])=>!a&&!b&&c!==0);
  const count=lines.filter(([a,b])=>a||b).length;
  const kind=D?'point':empty?'empty':Dx||Dy?'parallel':count===2?'same':count?'line':'plane';
  return {D,Dx,Dy,lines,kind,x:D?Dx/D:0,y:D?Dy/D:0};
}
export function equation([a,b,c]:number[]){
  const term=(v:number,key:string)=>(v<0?'−':'')+(Math.abs(v)===1?'':Math.abs(v))+key;
  return ((a?term(a,'x'):'')+(a&&b?(b<0?' − ':' + '):'')+(b?term(a?Math.abs(b):b,'y'):'')||'0')+' = '+c;
}
export function drawSystem(group:Group,variant:string,params:Record<string,number>){
  const {D,Dx,Dy,x,y,lines,kind}=solveSystem(params),g=new Diagram(group);
  const det='D = '+D+'   ·   Dₓ = '+Dx+'   ·   Dᵧ = '+Dy;
  if(variant==='system:det'){
    const [u,v,w]=[0,1,2].map(i=>new V(lines[0][i],lines[1][i]));
    const gap=Math.max(...[u,v,w].map(p=>p.length()),1)*3.2;
    [[u,v],[w,v],[u,w]].forEach(([a,b],i)=>{
      const o=new V((i-1)*gap,0),A=a.clone().add(o),B=b.clone().add(o);
      g.polygon([o,A,A.clone().add(b),B],'',[blue,green,purple][i]);
      g.point(o,['D','Dₓ','Dᵧ'][i]+' = '+[D,Dx,Dy][i]);
      g.point(A,i===1?'c':'a',blue);g.point(B,i===2?'c':'b',green);
    });
    g.fit(false);
    return {headline:det,detail:'Diện tích có hướng của cặp cột (a, b), (c, b) và (a, c). Hai cột cùng phương cho diện tích bằng 0.'};
  }
  const radius=Math.max(4,Math.abs(y)+1,Math.abs(x)/1.5+1,...lines.map(([a,b,c])=>Math.abs(c)/(Math.hypot(a,b)||1)+1));
  const step=Math.ceil(radius/5),h=step*5,w=step*8;
  const grid=0x7397c4;
  for(let i=-8;i<=8;i++){
    const t=i*step;
    g.path([new V(t,-h),new V(t,h)],grid,i?.2:.94);
    if(Math.abs(i)<=5)g.path([new V(-w,t),new V(w,t)],grid,i?.2:.94);
    if(i&&Math.abs(i)<8)g.path([new V(t,-.085*step),new V(t,.085*step)],grid);
    if(i&&Math.abs(i)<5)g.path([new V(-.085*step,t),new V(.085*step,t)],grid);
  }
  g.point(new V(w,0),'x',grid,.58);g.point(new V(0,h),'y',grid,.58);
  g.point(O,'O',grid,.56);
  lines.forEach(([a,b,c],i)=>{
    if(!a&&!b)return;
    const ends:V3[]=[];
    function take(X:number,Y:number){
      if(Math.abs(X)<=w+1e-7&&Math.abs(Y)<=h+1e-7&&!ends.some(v=>Math.hypot(v.x-X,v.y-Y)<1e-7))ends.push(new V(X,Y));
    }
    for(const sign of [-1,1]){
      if(b)take(sign*w,(c-a*sign*w)/b);
      if(a)take((c-b*sign*h)/a,sign*h);
    }
    if(ends.length===2){
      const color=i?green:blue;
      g.edge(ends[0],ends[1],color,kind==='same'&&!i?2.8:1.35);
      g.point(ends[i],i?'d₂':'d₁',color,.78);
    }
  });
  if(D){
    const M=new V(x,y);
    for(const p of [new V(x,0),new V(0,y)]){
      for(let i=0;i<16;i+=2)g.path([M.clone().lerp(p,i/16),M.clone().lerp(p,(i+1)/16)],amber);
      if(p.length())g.point(p,fmt(p.x||p.y),amber,.72);
    }
    g.point(M,'M('+fmt(x)+'; '+fmt(y)+')',amber,1.65);
  }else if(kind==='plane')g.face([new V(-w,-h),new V(w,-h),new V(w,h),new V(-w,h)],green);
  else if(kind==='empty')g.circle(O,step*.3,pink);
  g.fit(false);
  const headline=D?(variant==='system:cramer'?'x = '+Dx+'/'+D+' = '+fmt(x)+'   ·   y = '+Dy+'/'+D+' = '+fmt(y):'Nghiệm duy nhất   M('+fmt(x)+'; '+fmt(y)+')'):
    kind==='parallel'?'Vô nghiệm · Hai đường thẳng song song':kind==='empty'?'Vô nghiệm · Có phương trình 0 = c với c ≠ 0':
    kind==='same'?'Vô số nghiệm · Hai đường thẳng trùng nhau':kind==='plane'?'Mọi cặp (x, y) đều là nghiệm':'Vô số nghiệm · Một phương trình là 0 = 0';
  return {headline,detail:det+'   ·   Mỗi ô ứng với '+step+' đơn vị.'};
}
type V3=InstanceType<typeof V>;
