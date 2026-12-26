import type { Group } from 'three';
import { Diagram,V,blue,green,amber,seq,valueText as fmt } from './diagram';
import type {MathParamDef} from './types';
import type {ResolvedFormulaSim} from './formulaSimResolver';

export type Axis=[label:string,min:number,max:number,initial:number,step?:number];
type Paint=(g:Diagram,x:number,y:number,progress:number)=>[headline:string,detail:string];
type Model={params:MathParamDef[],paint:Paint,space:boolean};
const models=new Map<string,Model>();
export const registeredScenes=()=>models.keys();
export function register(key:string,x:Axis,y:Axis,paint:Paint,space=false,progress?:Axis){
  if(models.has(key))throw Error('Trùng mô phỏng '+key);
  const axes=progress?[x,y,progress]:[x,y];
  const params=axes.map(([label,min,max,defaultValue,step=1],i)=>({key:['x','y','progress'][i],label,min,max,step,defaultValue}));
  models.set(key,{params,paint,space});
}
export function focusSpec(key:string):ResolvedFormulaSim|undefined{
  const spec=models.get(key);
  if(!spec)return;
  return {sandboxKind:'function_3d',sandboxVariant:'focus:'+key,defaultCamera:spec.space?'3d':'front',
    params:spec.params,preset:{},sandboxHint:key.slice(key.indexOf('|')+1)};
}
export const inSpace=(variant:string)=>models.get(variant.slice(6))?.space===true;
export function drawFocus(group:Group,variant:string,p:Record<string,number>){
  const model=models.get(variant.slice(6));
  if(!model)throw Error('Thiếu mô hình '+variant);
  const g=new Diagram(group);
  const [x,y,progress=100]=model.params.map(a=>Math.min(a.max,Math.max(a.min,a.min+Math.round(((p[a.key]??a.defaultValue)-a.min)/a.step)*a.step)));
  const [headline,detail]=model.paint(g,x,y,progress);
  g.fit(model.space);
  return {headline,detail};
}
export const fixed:Axis=['',1,1,1];
export function rectangle(g:Diagram,x:number,y:number,w:number,h:number,color=blue){
  g.polygon([new V(x,y),new V(x+w,y),new V(x+w,y+h),new V(x,y+h)],'',color);
}
export function range(g:Diagram,a:number,b:number,fn:(x:number)=>number,color=blue){
  const pts=seq(121,j=>{const u=a+j*(b-a)/120;return new V(u,fn(u))});
  g.path(pts,color);
}
export function samples(g:Diagram,ys:number[],index:number,offset=0){
  const scale=ys.length*.55/Math.max(...ys.map(Math.abs),1e-10);
  const pts=ys.map((y,i)=>new V(i,y*scale));
  g.path([new V(),new V(ys.length-1,0)],blue,.5);
  g.path(pts,green);
  pts.forEach((p,i)=>g.point(p,i===index||i===0||i===ys.length-1?String(i+offset)+' · '+fmt(ys[i]):'',i===index?amber:green,i===index?1.4:.7));
}
