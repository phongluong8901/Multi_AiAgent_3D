import * as T from 'three';
import {analyzeCurves} from './labAnalysis';
import { parseExpression, evaluate } from './expression';
import type { MathParamDef } from './types';
import type { ResolvedFormulaSim } from './formulaSimResolver';
import type { SandboxRenderResult } from '../masterMathSandbox';

export type PlotMode = 'surface'|'curve'|'polar'|'path'|'field';
export function plotSpec(mode:PlotMode,source:string):ResolvedFormulaSim {
  const input=source.trim().split(/[;\n]/).map(v=>v.trim().replace(/^(?:[xyzr]|[fgh]\([xt]\))\s*=\s*/i,'')).join(';');
  const items=input.split(';');
  const count=mode==='path'?3:mode==='field'?2:1;
  if (mode==='curve'?items.length>4:items.length!==count) throw Error(mode==='curve'?'Chỉ vẽ tối đa bốn hàm cùng lúc.':'Nhập '+count+' biểu thức cách nhau bằng dấu chấm phẩy.');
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
function marker(g:T.Group,p:T.Vector3,name='M') {
  const point=new T.Mesh(new T.SphereGeometry(.125,20,16),new T.MeshStandardMaterial({color:0xffaf35,emissive:0x683708,depthTest:false}));
  point.userData.pointName=name;point.renderOrder=5;point.position.copy(p);g.add(point);
}

export function drawPlot(g:T.Group,variant:string,params:MathParamDef[],p:Record<string,number>,dark:boolean):SandboxRenderResult {
  const [mode,source,sign]=variant.split(':');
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
  const min=params[0].min,max=params[0].max;
  const points:T.Vector3[]=[];
  if(mode==='field'){
    const [a,b]=params;
    const dx=(a.max-a.min)/8,dy=(b.max-b.min)/8;
    for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
      const x=a.min+(i+4)*dx,y=b.min+(j+4)*dy;
      const vec=new V(sample(x,y)/dx,sample(x,y,1)/dy,0);
      if(!Number.isFinite(vec.length())||!vec.length())continue;
      const start=new V(i,j,0),end=start.clone().addScaledVector(vec.normalize(),.58);
      const side=new V(-vec.y,vec.x,0).multiplyScalar(.09);
      const head=end.clone().addScaledVector(vec,-.16);
      points.push(start,end,end,head.clone().add(side),end,head.sub(side));
    }
    line(g,points,accent);
    if(Number.isFinite(sample(p.x,p.y))&&Number.isFinite(sample(p.x,p.y,1)))
      marker(g,new V((p.x-a.min)/dx-4,(p.y-b.min)/dy-4,0));
    return {headline:'V = ('+fmt(sample(p.x,p.y))+', '+fmt(sample(p.x,p.y,1))+')',detail:'M = ('+fmt(p.x)+', '+fmt(p.y)+'). Hướng mũi tên theo tỉ lệ trục.'};
  }
  function pos(t:number,index=0){
    const z=sample(t,0,index);
    if(mode==='polar')return new V(z*Math.cos(t),z*Math.sin(t),0);
    if(mode==='path')return new V(z,sample(t,0,1),sample(t,0,2));
    return new V(t,z,0);
  }
  // Đưa miền tùy chọn vào khung nhìn. Bỏ cực trị ngoại lai khi lấy mẫu gần tiệm cận.
  const n=640,series=Array.from({length:mode==='curve'?trees.length:1},(_,k)=>
    Array.from({length:n+1},(_,i)=>pos(min+(max-min)*i/n,k)));
  const finite=series.flat().filter(pt=>Number.isFinite(pt.length()));
  if(!finite.length)return {headline:'Ngoài miền xác định',detail:'Đổi khoảng khảo sát hoặc kiểm tra biểu thức.'};
  const range=(k:'x'|'y'|'z')=>{
    const sorted=finite.map(pt=>pt[k]).sort((a,b)=>a-b);
    const trim=Math.floor(sorted.length*.01);
    const l=sorted[trim],h=sorted[sorted.length-1-trim],span=Math.max(1,h-l);
    return [Math.max(sorted[0],l-span),Math.min(sorted[sorted.length-1],h+span)];
  };
  const [lo,hi]=range('y'),[left,right]=range('x'),[back,front]=range('z');
  const yMin=hi===lo?lo-1:lo,yMax=hi===lo?hi+1:hi;
  const center=new V((left+right)/2,(hi+lo)/2,(back+front)/2);
  const scale=6.5/Math.max(1e-9,right-left,hi-lo,front-back);
  const map=(point:T.Vector3)=>mode==='curve'
    ?new V((point.x-min)*8/(max-min)-4,(point.y-yMin)*6.5/(yMax-yMin)-2.9,0)
    :point.clone().sub(center).multiplyScalar(scale);
  if(mode==='curve'){
    const grid:T.Vector3[]=[],axes:T.Vector3[]=[];
    for(let i=0;i<=8;i++){
      grid.push(new V(i-4,-2.9,0),new V(i-4,3.6,0),new V(-4,-2.9+i*6.5/8,0),new V(4,-2.9+i*6.5/8,0));
    }
    if(min<=0&&max>=0)axes.push(map(new V(0,yMin,0)),map(new V(0,yMax,0)));
    if(yMin<=0&&yMax>=0)axes.push(map(new V(min,0,0)),map(new V(max,0,0)));
    line(g,grid,ink,.22);line(g,axes,ink,.88);
    const xAxis=Math.max(-2.9,Math.min(3.6,map(new V()).y));
    const yAxis=Math.max(-4,Math.min(4,map(new V()).x));
    for(const [title,pt] of [['x = '+fmt(min),new V(-4,xAxis,0)],['x = '+fmt(max),new V(4,xAxis,0)],
      ['y = '+fmt(yMax),new V(yAxis,3.6,0)],['y = '+fmt(yMin),new V(yAxis,-2.9,0)]] as const){
      const label=new T.Object3D();label.position.copy(pt);label.userData.pointName=title;g.add(label);
    }
  }else{
    const origin=map(new V());
    if(origin.length()<5)line(g,[new V(-3.7,origin.y,origin.z),new V(3.7,origin.y,origin.z),new V(origin.x,-3.7,origin.z),new V(origin.x,3.7,origin.z)],ink,.45);
  }
  if(mode==='curve'&&sign&&series.length===2){
    // Tô phần giữa hai đồ thị ở nơi bất đẳng thức đúng trên khoảng mở.
    const fill:number[]=[];
    for(let i=1;i<=n;i++){
      const a=series[0][i-1],b=series[1][i-1],c=series[0][i],d=series[1][i];
      const delta=(a.y+c.y-b.y-d.y)/2;
      if(sign[0]==='<'?delta>=0:delta<=0)continue;
      const corners=[a,b,c,d].map(map);
      if(corners.every(p=>p.length()<8))for(const k of [0,1,2,2,1,3])fill.push(...corners[k].toArray());
    }
    if(fill.length){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(fill,3));
      g.add(new T.Mesh(geo,new T.MeshBasicMaterial({color:0x27bd91,opacity:.3,transparent:true,depthWrite:false,side:T.DoubleSide})));
    }
  }
  const colors=[accent,0xf07159,0x8d6cf2,0x149865];
  series.forEach((set,k)=>{
    const segment:T.Vector3[]=[];
    let prev=map(set[0]);
    for(let i=1;i<set.length;i++){
      const next=map(set[i]);
      if(prev.length()<8&&next.length()<8&&prev.distanceTo(next)<1.8)segment.push(prev,next);
      prev=next;
    }
    if(segment.length)line(g,segment,colors[k]);
  });
  const t=p.t??p.x,pt=pos(t),mapped=map(pt);
  if(mode==='curve'&&trees.length<=2){
    const data=analyzeCurves(source.split(';'),min,max);
    let visible=0;
    for(const [index,hit] of data.hits.entries()){
      if(hit.x<min||hit.x>max||hit.y<yMin||hit.y>yMax||visible>=8)continue;
      visible++;
      const label=index<26?String.fromCharCode(65+index):'P'+(index+1);
      const p=map(new V(hit.x,hit.y,0));
      marker(g,p,label+' ('+fmt(hit.x)+'; '+fmt(hit.y)+')');
      const axis=Math.min(yMax,Math.max(yMin,0));
      line(g,[p,map(new V(hit.x,axis,0))],0xe5a245,.65);
    }
  }
  if(mode==='curve'&&series.length>1){
    series.forEach((_,i)=>{
      const q=map(pos(t,i));
      if(q.length()<7)marker(g,q,'M'+(i+1));
    });
  }else if(mapped.length()<7)marker(g,mapped);
  return {headline:mode==='curve'?'x = '+fmt(t)+' · '+series.map((_,i)=>'y'+(i+1)+' = '+fmt(sample(t,0,i))).join(' · '):'M = ('+pt.toArray().map(fmt).join(', ')+')',
    detail:'Khoảng ['+fmt(min)+', '+fmt(max)+']'+(mode==='curve'?' · y từ '+fmt(yMin)+' đến '+fmt(yMax)+' · Hai trục dùng thang riêng.':' · Các trục cùng tỉ lệ.')};
}

