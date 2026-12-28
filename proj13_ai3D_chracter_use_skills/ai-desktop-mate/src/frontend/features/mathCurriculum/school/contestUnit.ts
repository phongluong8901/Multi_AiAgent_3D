import {register,focusSpec,type Axis} from '../sceneKit';
import type {MathLessonItem,MathGrade} from '../types';
import type {Diagram} from '../diagram';

type Demo=[Axis,Axis,(g:Diagram,x:number,y:number)=>[string,string]];
export type Claim={name:string,tex:string,question:string,method:string,steps:string[],demo:Demo,reference:string};
export function contestUnit(id:string,grade:MathGrade,title:string,geometry:boolean,main:Claim,...extra:Claim[]):MathLessonItem{
 for(const item of [main,...extra])register(item===main?id:id+'|'+item.name,...item.demo);
 const spec=focusSpec(id)!;
 const [a,b]=main.demo;
 return {id,grade,title,branch:geometry?'geometry':'algebra',branchSubLabel:'Thi chọn đội tuyển',
  difficulty:'olympiad',topics:['olympiad_imo'],formulaTeX:main.tex,
  symbols:[{symbolTeX:'x',meaning:a[0]},...(b[0]?[{symbolTeX:'y',meaning:b[0]}]:[])],
  proof:{methodName:main.method,steps:[main.question,...main.steps].map((explanation,j)=>({
    stepTitle:j?'Bước '+j:'Giả thiết',explanation})),qedTeX:main.tex},
  formulaSheet:extra.map(t=>({name:t.name,tex:t.tex,level:'olympiad',note:t.question,
    solution:{method:t.method,steps:[t.question,...t.steps],reference:t.reference}})),
  examples:([3,2] as const).map((k,j)=>({title:j?'Đổi cấu hình':'Cấu hình ban đầu',problem:main.question,
    substitutionTeX:'x='+a[k]+(b[0]?',\\quad y='+b[k]:''),
    resultText:main.steps[main.steps.length-1],presetParams:{x:a[k],y:b[k]}})),
  defaultCamera:'front',params:spec.params,sandboxKind:spec.sandboxKind,sandboxVariant:spec.sandboxVariant,
  sandboxHint:main.question,pitfalls:['Hình kiểm tra một cấu hình. Đọc phần chứng minh để xét toàn bộ giả thiết.',main.reference]
 };
}
