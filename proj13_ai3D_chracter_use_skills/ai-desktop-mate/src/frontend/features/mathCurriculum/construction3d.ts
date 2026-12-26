import * as T from 'three';
import {Diagram,V,green,blue,amber,type Point,valueText as fmt} from './diagram';
import {evaluate,parseExpression} from './expression';
import type { SandboxRenderResult } from '../masterMathSandbox';
import type { ResolvedFormulaSim } from './formulaSimResolver';

type Pt=[number,number];
type Drawing={kind:string;points:Pt[];names:string[];curves?:string[];system?:string};
// Giữ nguyên tỉ lệ hai trục và đồ thị nguồn khi kéo các đỉnh của hình.
function drawLinked(group:T.Group,d:Drawing):SandboxRenderResult{
  const g=new Diagram(group);
  const xs=d.points.map(p=>p[0]),ys=d.points.map(p=>p[1]);
  const span=Math.max(.001,Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
  const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
  const left=cx-.85*span,right=cx+.85*span;
  const sources=d.curves??[];
  if(d.system){
    const [a,b,c]=d.points.map(([x,y])=>new V(x,y));
    for(const [i,p] of [b,c].entries()){
      const u=p.clone().sub(a).normalize();
      g.path([a.clone().addScaledVector(u,-span*.34),p.clone().addScaledVector(u,span*.34)],i?green:blue);
    }
  }
  for(const [i,source] of sources.entries()){
    const expr=parseExpression(source,'x');
    let line:Point[]=[];
    const flush=()=>{g.path(line,i?green:blue);line=[];};
    for(let j=0;j<=280;j++){
      const x=left+(right-left)*j/280;
      let y=NaN;
      try{y=evaluate(expr,{x});}catch{/* Ngắt nét ở ngoài miền xác định. */}
      if(!Number.isFinite(y)||Math.abs(y-cy)>.68*span){flush();continue;}
      if(line.length&&Math.abs(line[line.length-1].y-y)>span*.5)flush();
      line.push(new V(x,y));
    }
    flush();
  }
  if(sources.length===1&&Math.abs(cy)<.68*span)g.path([new V(left),new V(right)],green,.65);
  const vertices=d.points.map(([x,y])=>new V(x,y));
  if(vertices.length===3)g.polygon(vertices,'',amber);
  else g.edge(vertices[0],vertices[1],amber);
  vertices.forEach((p,i)=>g.point(p,d.names[i],amber));
  group.userData.labView=g.fit(false,group.userData.lockedView);
  const [a,b,c]=vertices,ab=a.distanceTo(b);
  const area=c?Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))/2:0;
  const headline=c?(area<1e-8?'Tam giác suy biến':'S = AB × CH / 2 ≈ '+fmt(area)):'AB ≈ '+fmt(ab);
  return {headline,detail:d.points.map(([x,y],i)=>d.names[i]+'('+fmt(x)+'; '+fmt(y)+')').join(' · ')+(c&&ab?' · CH ≈ '+fmt(2*area/ab):'')};
}
export function constructionSpec(drawing:Drawing):ResolvedFormulaSim{
  if(drawing.curves||drawing.system)return {
    sandboxKind:'function_3d',sandboxVariant:'linked:'+JSON.stringify(drawing),
    defaultCamera:'front',params:[],preset:{},
    sandboxHint:'Kéo trực tiếp các điểm vàng để thay đổi hình. Các đường màu xanh biểu diễn hai vế.'
  };
  return {
    sandboxKind:'function_3d',sandboxVariant:'construction:'+JSON.stringify(drawing),
    defaultCamera:'3d',preset:{},params:[{key:'height',label:'Chiều cao h',min:0,max:12,step:.1,defaultValue:4}],
    sandboxHint:'Kéo điểm trên lưới để đổi đáy. Đặt h = 0 để xem hình phẳng.',
  };
}

/** Dựng khối đứng theo đúng tỉ lệ của đáy, kể cả khi thứ tự đỉnh thay đổi. */
export function drawConstruction(g:T.Group,variant:string,h:number):SandboxRenderResult{
  if(variant.startsWith('linked:'))return drawLinked(g,JSON.parse(variant.slice(7)));
  const {kind,points,names}:Drawing=JSON.parse(variant.slice('construction:'.length));
  const round=kind==='circle',segment=kind==='segment';
  const [a,b]=points,r=Math.hypot(a[0]-b[0],a[1]-b[1]);
  const base:Pt[]=round?Array.from({length:80},(_,i)=>[a[0]+r*Math.cos(i*Math.PI/40),a[1]+r*Math.sin(i*Math.PI/40)]):points;
  const xs=base.map(p=>p[0]),ys=base.map(p=>p[1]);
  const mx=Math.max(...xs),my=Math.max(...ys),nx=Math.min(...xs),ny=Math.min(...ys);
  const scale=Math.min(.78,6.4/Math.max(mx-nx,my-ny,1),4.7/Math.max(h,1));
  const toWorld=([x,y]:Pt,height:number)=>new T.Vector3((x-(mx+nx)/2)*scale,.04+height*scale,((my+ny)/2-y)*scale);
  const lower=base.map(p=>toWorld(p,0)),upper=base.map(p=>toWorld(p,h));
  const faces:number[]=[],edges:T.Vector3[]=[];
  const tri=(a:T.Vector3,b:T.Vector3,c:T.Vector3)=>faces.push(...a.toArray(),...b.toArray(),...c.toArray());
  const cross=(a:Pt,b:Pt,c:Pt)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const intersects=(a:Pt,b:Pt,c:Pt,d:Pt)=>cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0;
  const [p,q,s,t]=points;
  const invalid=!!t&&(intersects(p,q,s,t)||intersects(q,s,t,p));
  let signed=0,flat=false;
  for(let i=0;i<base.length;i++){
    const j=(i+1)%base.length;
    if(!segment&&Math.abs(cross(base[i],base[j],base[(j+1)%base.length]))<1e-9)flat=true;
    signed+=base[i][0]*base[j][1]-base[i][1]*base[j][0];
    if(!round||i%10===0)edges.push(lower[i],upper[i]);
    if(i===1&&segment)continue;
    edges.push(lower[i],lower[j],upper[i],upper[j]);
    tri(lower[i],lower[j],upper[j]);tri(lower[i],upper[i],upper[j]);
  }
  const area=round?Math.PI*r*r:Math.abs(signed)/2;
  const bad=invalid||flat||(segment?r<1e-9:area<1e-9);
  if(!bad&&!segment){
    const triangles=T.ShapeUtils.triangulateShape(base.map(([x,y])=>new T.Vector2(x,y)),[]);
    for(const [i,j,k] of triangles){tri(lower[i],lower[j],lower[k]);if(h)tri(upper[i],upper[j],upper[k]);}
  }
  if(!bad){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(faces,3));
    g.add(new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x3898fa,transparent:true,opacity:.21,depthWrite:false,side:T.DoubleSide})));
  }
  if(round)edges.push(toWorld(a,0),toWorld(b,0),toWorld(a,h),toWorld(b,h),toWorld(a,0),toWorld(a,h));
  g.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(edges),new T.LineBasicMaterial({color:0x458bf4})));
  points.forEach((pt,i)=>{
    for(const height of h?[0,h]:[0]){
      const sphere=new T.Mesh(new T.SphereGeometry(.09,12,8),new T.MeshBasicMaterial({color:height?0xf4a445:0x3384ed}));
      sphere.position.copy(toWorld(pt,height));sphere.userData.pointName=names[i]+(height?'′':'');g.add(sphere);
    }
  });
  const fmt=(n:number)=>Number(n.toFixed(4));
  if(bad)return {headline:'Đáy không hợp lệ',detail:'Kiểm tra các điểm trùng, thẳng hàng hoặc tự cắt.'};
  if(!h)return {headline:segment?'AB = '+fmt(r):'Diện tích = '+fmt(area),detail:'Hình phẳng · h = 0'};
  if(segment)return {headline:'S = AB × h = '+fmt(r*h),detail:'AB = '+fmt(r)+' · h = '+fmt(h)};
  return {headline:'V = S đáy × h = '+fmt(area*h),detail:(round?'Hình trụ':'Lăng trụ đứng')+' · S đáy = '+fmt(area)+' · h = '+fmt(h)};
}
