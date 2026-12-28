import type {MathFormulaEntry,MathGrade,MathLessonItem,MathTopicId} from '../types';
import {parseExpression,evaluate,type Expr} from '../expression';
import {focusSpec,register,type Axis} from '../sceneKit';
import {digits,isolate,show,values,type Letters,type Variable} from './isolate';
import {drawRelation,solidViews} from './visuals';
import {specialInverse} from './specialInverses';
import {catalog} from './catalog';

type VariableInfo={name:string,label:string};
export type Relation={
  id:string;grade:MathGrade;view:string;title:string;formula:Expr;letters:Letters;
  axes:[Axis,Axis];info:Record<Variable,VariableInfo>;why:string;rule:string;
};
export type Task={source:Relation;target:Variable;expr:Expr};
export const relationTasks=new Map<string,Task>();
const vars:Variable[]=['x','y','z'];

function variable(s:string):VariableInfo{
  const pos=s.indexOf(' ');
  if(pos<=0||pos===s.length-1)throw Error('Thiếu ký hiệu hoặc tên đại lượng '+s);
  return {name:s.slice(0,pos),label:s.slice(pos+1)};
}
function axis(label:string,s:string):Axis{
  const [lo,hi,step=1]=s.split(':').map(Number);
  return [label,lo,hi,lo+Math.floor((hi-lo)/step/2)*step,step];
}
function read(row:string):Relation{
  const [code,title,view,formula,range,quantities,why,rule]=row.split('|');
  const [x,y,z]=quantities.split(',').map(variable);
  const [a,b]=range.split(' ');
  const info={x,y,z},letters={x:x.name,y:y.name,z:z.name};
  return {id:'rel-'+code,grade:Number(code.split('-')[0]) as MathGrade,title,view,why,rule,
    info,letters,formula:parseExpression(formula,'xy'),axes:[axis(x.label,a),axis(y.label,b)]};
}
function known(r:Relation,env:Record<Variable,number>,except:Variable){
  return vars.filter(k=>k!==except).map(k=>r.info[k].label+' = '+digits(env[k])).join(', ');
}
export function compute({source:r,target,expr}:Task,x:number,y:number){
  const z=evaluate(r.formula,{x,y});
  const env={x,y,z};
  const input=values(env);
  const solved=evaluate(expr,{x,y,z:Number(digits(z))});
  // Khử sai số biểu diễn khi khôi phục dữ kiện nguyên từ kết quả đã làm tròn.
  const answer=Math.abs(solved-Math.round(solved))<1e-9?Math.round(solved):solved;
  const task=r.title+'. '+r.why+' '+r.rule+' '+known(r,env,target)+'. Tìm '+r.info[target].label+'.';
  const label=r.letters[target];
  const approx=!Number.isInteger(answer)||(target!=='z'&&z!==Number(digits(z)));
  const explanation=label+' = '+show(expr,input,false)+(approx?' ≈ ':' = ')+digits(answer);
  return {task,explanation,answer,z};
}
function random([,lo,hi,,step=1]:Axis){
  return lo+step*Math.floor(Math.random()*(1+Math.round((hi-lo)/step)));
}
export function relationDrill(key:string){
  const t=relationTasks.get(key);
  if(t)return compute(t,random(t.source.axes[0]),random(t.source.axes[1]));
}
const geo=new Set(['rect','tri','ring','sector','right','chord','hyp','iso','frame','circle','box','cylinder','cone','pyramid','distance','slope','poly','parallel','ladder','chordPart','trap','arc','similar','vector','rotate','diag','tangent']);
function build(r:Relation):MathLessonItem{
  const {id,title,grade,axes:[a,b],letters,info,formula,why,rule,view}=r;
  const geoTopic=geo.has(view)||['ellipse','hyperbola','parabola','prism','bend','angle','ring','border'].includes(view);
  const topics:MathTopicId[]=['relations'];
  if(solidViews.has(view))topics.push('space_3d');
  if(['tri','iso','hyp','right','ladder','similar'].includes(view))topics.push('triangle');
  if(['sector','chord','ring','circle','arc','tangent'].includes(view))topics.push('circle');
  if(['chance','freq','sample','tree','share','venn','mean'].includes(view))topics.push('probability');
  if(['derivative','area','primitive','slopeAt'].includes(view))topics.push('calculus');
  const formulaTeX=letters.z+'='+show(formula,letters);
  const equation='$'+formulaTeX+'$';
  const bounds=[a,b].map(p=>p[0]+' từ '+p[1]+' đến '+p[2]+(p[4]!==1?' (bước '+p[4]+')':'')).join(', ');
  const keys=new Set<string>();
  function wire(key:string,target:Variable,expr:Expr){
    if(keys.has(key))throw Error('Trùng biến thể '+key);
    keys.add(key);
    const t={source:r,target,expr};
    relationTasks.set(key,t);
    register(key,a,b,(g,x,y)=>{
      const result=compute(t,x,y);
      drawRelation(g,r,target,x,y,result.z);
      return [result.explanation,known(r,{x,y,z:result.z},target)+'. Tìm '+r.info[target].label+'.'];
    },solidViews.has(view));
    return t;
  }
  const main=wire(id,'z',formula);
  const spec=focusSpec(id)!;
  const formulaSheet:MathFormulaEntry[]=[];
  for(const target of ['x','y'] as const){
    const inverse=isolate(formula,target,letters)??specialInverse(id,target);
    if(!inverse)throw Error('Thiếu phép đảo '+id+' '+target);
    const name=title+' · Tìm '+info[target].label;
    const t=wire(id+'|'+name,target,inverse.expr);
    const sample=compute(t,a[3],b[3]);
    const extended=id==='rel-5-open'&&target==='x'||id==='rel-5-walk'&&target==='y';
    formulaSheet.push({name,tex:letters[target]+'='+show(t.expr,letters),note:sample.task.slice(title.length+2),level:extended?'advanced':'basic',
      solution:{method:'Tách '+letters[target]+' từ hệ thức đã biết',requires:bounds,
        steps:[why+' '+equation+'.',...inverse.steps,sample.explanation+'. Thay lại vào hệ thức đầu để kiểm tra.']}});
  }
  return {id,grade,title,topics,difficulty:'basic',branch:geoTopic?'geometry':'algebra',branchSubLabel:'Công thức thuận và đảo',
    formulaTeX,formulaSheet,symbols:vars.map(k=>({symbolTeX:letters[k],meaning:info[k].label})),
    sandboxVariant:spec.sandboxVariant,sandboxKind:spec.sandboxKind,params:spec.params,defaultCamera:spec.defaultCamera,sandboxHint:bounds,
    pitfalls:[rule,'Miền khảo sát của hình gồm '+bounds+'.'],
    proof:{methodName:'Lập hệ thức từ dữ kiện',steps:[
      {stepTitle:'Phân tích',explanation:why},{stepTitle:'Điều kiện và kết luận',explanation:rule,mathTeX:formulaTeX}
    ],qedTeX:formulaTeX},
    examples:[[a[3],b[3]],[a[2],b[1]]].map(([x,y],i)=>{
      const s=compute(main,x,y);
      return {title:i?'Đổi dữ kiện':'Thay vào công thức',problem:s.task,substitutionTeX:s.explanation,
        resultText:info.z.label+(Number.isInteger(s.answer)?' = ':' ≈ ')+digits(s.answer),presetParams:{x,y}};
    })};
}
export const relationLessons=catalog.map(row=>build(read(row)));
