import * as T from 'three';
import type { SandboxRenderResult } from '../masterMathSandbox';
import type { ResolvedFormulaSim } from './formulaSimResolver';

type Pt=[number,number];
type Drawing={kind:string;points:Pt[];names:string[]};
export function constructionSpec(drawing:Drawing):ResolvedFormulaSim{
  return {
    sandboxKind:'function_3d',sandboxVariant:'construction:'+JSON.stringify(drawing),
    defaultCamera:'3d',preset:{},params:[{key:'height',label:'Chiều cao h',min:0,max:12,step:.1,defaultValue:4}],
    sandboxHint:'Kéo điểm trên lưới để đổi đáy. Đặt h = 0 để xem hình phẳng.',
  };
}

/** Dựng khối đứng theo đúng tỉ lệ của đáy, kể cả khi thứ tự đỉnh thay đổi. */
export function drawConstruction(g:T.Group,variant:string,h:number):SandboxRenderResult{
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
  if(segment)return {headline:'S = AB × h = '+fmt(r*h),detail:'AB = '+fmt(r)+' · h = '+fmt(h)};
  return {headline:'V = S đáy × h = '+fmt(area*h),detail:(round?'Hình trụ':'Lăng trụ đứng')+' · S đáy = '+fmt(area)+' · h = '+fmt(h)};
}
