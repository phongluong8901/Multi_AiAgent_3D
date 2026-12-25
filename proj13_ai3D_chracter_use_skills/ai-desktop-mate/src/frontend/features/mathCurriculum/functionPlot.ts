import * as T from 'three';
import { parseExpression, evaluate } from './expression';
import type { MathParamDef } from './types';
import type { ResolvedFormulaSim } from './formulaSimResolver';
import type { SandboxRenderResult } from '../masterMathSandbox';

export type PlotMode = 'surface'|'curve'|'polar'|'path'|'field';
export function plotSpec(mode:PlotMode,source:string):ResolvedFormulaSim {
  const input=source.trim();
  const items=input.split(';');
  const count=mode==='path'?3:mode==='field'?2:1;
  if (items.length!==count) throw Error('Nhập '+count+' biểu thức cách nhau bằng dấu chấm phẩy.');
  for(const item of items) parseExpression(item,mode==='polar'||mode==='path'?'t':mode==='curve'?'x':'xy');
  const params:MathParamDef[]=(mode==='surface'||mode==='field'?['x','y']:mode==='curve'?['x']:['t']).map(key=>({
    key,label:key,min:key==='t'?0:-4,max:key==='t'?6.28:4,step:.01,defaultValue:1,
  }));
  return {sandboxKind:'function_3d',sandboxVariant:mode+':'+input,params,preset:{},
    defaultCamera:mode==='curve'||mode==='polar'?'front':'3d',sandboxHint:input};
}
const V=T.Vector3;
const fmt=(v:number)=>Number.isFinite(v)?Number(v.toFixed(5)).toString():'không xác định';
function line(g:T.Group, points:T.Vector3[],color:number,opacity=1) {
  g.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({color,transparent:opacity<1,opacity})));
}
function marker(g:T.Group,p:T.Vector3) {
  const point=new T.Mesh(new T.SphereGeometry(.125,20,16),new T.MeshStandardMaterial({color:0xffaf35,emissive:0x683708,depthTest:false}));
  point.renderOrder=5;point.position.copy(p);g.add(point);
}

export function drawPlot(g:T.Group,variant:string,params:MathParamDef[],p:Record<string,number>,dark:boolean):SandboxRenderResult {
  const [mode,source]=variant.split(':');
  const trees=source.split(';').map(x=>parseExpression(x,'xyt'));
  const ink=dark?0xb8c9ef:0x425877;
  const sample=(x:number,y=0,i=0)=>evaluate(trees[i],{x,y,t:x});
  const accent=dark?0x55d5ff:0x1469cb;
  if(mode==='surface') {
    // Các trục được chuẩn hóa độc lập. Không nối lưới qua điểm ngoài miền xác định.
    const [a,b]=params;
    const n=42,values:number[]=[],idx:number[]=[],xyz:number[]=[],colors:number[]=[];
    const at=(u:MathParamDef,i:number)=>u.min+(u.max-u.min)*i/n;
    const toPlot=(u:MathParamDef,v:number)=>7*(v-u.min)/(u.max-u.min)-3.5;
    let high=-Infinity,low=Infinity;
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const z=sample(at(a,i),at(b,j));values.push(z);
      if(Number.isFinite(z)){high=Math.max(high,z);low=Math.min(low,z);}
    }
    if(!Number.isFinite(low)) return {headline:'Không có điểm thực',detail:'Kiểm tra miền xác định của hàm.'};
    const range=high-low||1;
    const norm=(z:number)=>high===low ? .5 : (z-low)/range;
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const k=j*(n+1)+i;
      const t=Number.isFinite(values[k])?norm(values[k]):0;
      xyz.push(i*7/n-3.5,t*4.6-1.3,3.5-j*7/n);
      const col=new T.Color().setHSL(.67-.21*t,.77,.55+.06*t);
      colors.push(col.r,col.g,col.b);
      if(i<n && j<n){
        const square=[k,k+1,k+n+1,k+n+2];
        const z=square.map(h=>values[h]);
        if(z.every(Number.isFinite)&&Math.max(...z)-Math.min(...z)<range*.66)
          idx.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1);
      }
    }
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh.setIndex(idx);mesh.computeVertexNormals();
    g.add(new T.Mesh(mesh,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.52})));
    g.add(new T.Mesh(mesh,new T.MeshBasicMaterial({wireframe:true,color:0xffffff,transparent:true,opacity:.12})));
    const val=sample(p.x,p.y);
    if(Number.isFinite(val)&&Math.abs(norm(val))<2){
      const pt=new V(toPlot(a,p.x),norm(val)*4.6-1.3,-toPlot(b,p.y));
      marker(g,pt);
      line(g,[pt,new V(pt.x,-1.4,pt.z),new V(-3.5,-1.4,pt.z),new V(3.5,-1.4,pt.z),
        new V(pt.x,-1.4,3.5),new V(pt.x,-1.4,-3.5)],0xe99725);
    }
    const axes=[new V(-3.5,-1.4,3.5),new V(3.5,-1.4,3.5),new V(-3.5,-1.4,3.5),new V(-3.5,-1.4,-3.5),
      new V(-3.5,-1.4,3.5),new V(-3.5,3.4,3.5)];
    line(g,axes,ink);
    return {headline:'F('+fmt(p.x)+', '+fmt(p.y)+') = '+fmt(val),detail:'Trục x, y và độ cao dùng thang riêng. Giá trị trên lưới từ '+fmt(low)+' đến '+fmt(high)+'.'};
  }
  line(g,[new V(-4,0,0),new V(4,0,0),new V(0,-4,0),new V(0,4,0)],ink,.6);
  const points:T.Vector3[]=[];
  if(mode==='field'){
    for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
      const vec=new V(sample(i,j),sample(i,j,1),0);
      if(!Number.isFinite(vec.length()) || !vec.length())continue;
      const start=new V(i,j,0),end=start.clone().addScaledVector(vec.normalize(),.58);
      const side=new V(-vec.y,vec.x,0).multiplyScalar(.09);
      const head=end.clone().addScaledVector(vec,-.16);
      points.push(start,end,end,head.clone().add(side),end,head.sub(side));
    }
    line(g,points,accent);marker(g,new V(p.x,p.y,0));
    return {headline:'V = ('+fmt(sample(p.x,p.y))+', '+fmt(sample(p.x,p.y,1))+')',detail:'Mũi tên biểu diễn hướng đã chuẩn hóa.'};
  }
  function pos(t:number){
    const z=sample(t);
    if(mode==='polar')return new V(z*Math.cos(t),z*Math.sin(t),0);
    if(mode==='path')return new V(z,sample(t,0,1),sample(t,0,2));
    return new V(t,z,0);
  }
  const min=params[0].min,max=params[0].max;
  let prev=pos(min);
  for(let i=1;i<=420;i++){
    const next=pos(min+(max-min)*i/420);
    if(prev.length()<10&&next.length()<10&&prev.distanceTo(next)<1.25)points.push(prev,next);
    prev=next;
  }
  line(g,points,accent);
  const t=p.t??p.x,pt=pos(t);
  if(pt.length()<10)marker(g,pt);
  return {headline:'M = ('+pt.toArray().map(fmt).join(', ')+')',detail:'Khoảng khảo sát ['+min+', '+max+']. Kéo thanh trượt để lần theo đường cong.'};
}

