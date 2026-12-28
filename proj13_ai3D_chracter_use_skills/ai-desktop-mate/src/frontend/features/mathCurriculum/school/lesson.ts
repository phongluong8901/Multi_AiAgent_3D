import {register,focusSpec,type Axis} from '../sceneKit';
import {valueText,type Diagram} from '../diagram';
import type {MathGrade,MathLessonItem,MathTopicId} from '../types';

type Figure=(g:Diagram,x:number,y:number,value:number)=>void;
type Text=string|((x:number,y:number,value:number)=>string);
type Card=ReturnType<typeof card>;
export const tex=String.raw;
export function card(name:string,formula:string,a:Axis,b:Axis,why:string,rule:string,
  question:Text,work:Text,solve:(x:number,y:number)=>number,draw:Figure,space=false){
  return {name,formula,a,b,why,rule,question,work,solve,draw,space};
}

function describe(t:Text,x:number,y:number,value:number){
  if(typeof t==='function')return t(x,y,value);
  const numbers:Record<string,number>={x,y,v:value};
  return t.replace(/\{([xyv])\}/g,(_,key:string)=>valueText(numbers[key]));
}

// Một phép tính duy nhất cho ví dụ, bài tập tự chấm và kết quả bên cạnh hình.
function sample(c:Card,x:number,y:number){
  const answer=c.solve(x,y);
  const task=describe(c.question,x,y,answer);
  const explanation=describe(c.work,x,y,answer);
  return {task,answer,explanation};
}
const practice=new Map<string,Card>();
function pick([,lo,hi,,step=1]:Axis){
  return lo+step*Math.floor(Math.random()*(Math.round((hi-lo)/step)+1));
}
export function schoolDrill(id:string){
  const c=practice.get(id);
  if(c)return sample(c,pick(c.a),pick(c.b));
}
// Kí hiệu học sinh đọc trong công thức có thể khác khóa x, y của thanh trượt.
const notation:Record<string,string[]>={
 hour:['h'],week:['d','n'],carry:['x','y'],estimate:['x','r'],minute:['x','y'],
 table:['n_T','n_V'],survey:['x','y'],pie:['N/10','p/10'],precision:['x'],bisector:['AH','MH'],
 terms:['x','y'],sampling:['N_A/10','n/10'],trend:['a','c'],linear:['a','b'],
 rotate:['n'],frequency:['t'],error:['x','a-x'],outlier:['a','b'],
 projection:['h','k'],variation:['a','b'],asymptote:['a','b'],spread:['a','m']
};
export function lesson(grade:MathGrade,slug:string,subject:string,topics:MathTopicId[],warning:string,
  main:Card,...more:Card[]):MathLessonItem{
  const series=topics.includes('investigation');
  const id=`${series?'study':'school'}-${grade}-${slug}`;
  const geometry=subject.startsWith('Hình');
  for(const c of [main,...more]){
    const key=c===main?id:id+'|'+c.name;
    register(key,c.a,c.b,(g,x,y)=>{
      const s=sample(c,x,y);
      c.draw(g,x,y,s.answer);
      return [s.explanation,s.task];
    },c.space);
    practice.set(key,c);
  }
  const model=focusSpec(id)!;
  const example=(c:Card,other=false)=>{
    const x=c.a[other?(c.a[3]===c.a[2]?1:2):3];
    const y=c.b[other?1:3];
    return {...sample(c,x,y),presetParams:{x,y}};
  };
  const first=example(main);
  return {
    id,grade,branch:geometry?'geometry':'algebra',branchSubLabel:subject,difficulty:'basic',topics:series?topics:['school_basics',...topics],
    title:main.name,formulaTeX:main.formula,pitfalls:[warning],
    symbols:[main.a,main.b].map(([meaning],i)=>({symbolTeX:(series?undefined:notation[slug]?.[i])??(i?'y':'x'),meaning})).filter(s=>s.meaning),
    proof:{methodName:main.name,steps:[
      {stepTitle:'Quan sát',explanation:main.why},
      {stepTitle:'Lập luận',explanation:main.rule},
      {stepTitle:'Thử lại trên hình',explanation:first.task+' '+first.explanation,sandboxPreset:first.presetParams}
    ],qedTeX:main.formula},
    examples:[first,example(main,true)].map(({task,explanation,presetParams},i)=>({
      title:i?'Thay đổi dữ kiện':'Thử trên hình',problem:task,substitutionTeX:explanation,resultText:main.rule,presetParams
    })),
    formulaSheet:more.map(c=>{
      const s=example(c);
      return {name:c.name,tex:c.formula,level:'basic',note:s.task,
        solution:{method:c.name,steps:[c.why,c.rule,s.explanation]}};
    }),
    sandboxKind:model.sandboxKind,sandboxVariant:model.sandboxVariant,params:model.params,
    defaultCamera:model.defaultCamera,sandboxHint:main.name
  };
}
