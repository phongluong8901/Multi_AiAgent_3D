import {parseExpression,evaluate} from '../expression';
import type {Diagram} from '../diagram';
import {valueText} from '../diagram';
import type {MathGrade,MathTopicId,MathDifficulty} from '../types';
import type {Axis} from '../sceneKit';
import {show,values} from './isolate';
import {card,lesson} from './lesson';

export type Draw=(g:Diagram,x:number,y:number,index:number,result:number)=>void;
export type Rule=[name:string,expression:string,reason:string,formula?:string];
export type Study={
  grade:MathGrade,slug:string,title:string,axes:[Axis,Axis],given:string,warning:string,
  rules:Rule[],draw:Draw,topic?:MathTopicId,geometry?:boolean,space?:boolean,spaceAt?:number[],level?:MathDifficulty
};
// Giữ phép thế số, thanh trượt và đáp án đồng nhất. Chỉ làm tròn ở lớp hiển thị.
export const studyData=new Map<string,Study>();
export function study(s:Study){
  const [a,b]=s.axes;
  const cards=s.rules.map(([name,source,why,formula],index)=>{
    const expr=parseExpression(source,'xy');
    const solve=(x:number,y:number)=>evaluate(expr,{x,y});
    const task=(x:number,y:number)=>s.given+' '+a[0]+' = '+x+(b[0]?', '+b[0]+' = '+y:'')+'. Tìm '+name[0].toLocaleLowerCase('vi')+name.slice(1)+'.';
    const work=(x:number,y:number,v:number)=>{
      const n=valueText(v);
      return show(expr,values({x,y,z:v}),false)+(Number(n)===v?' = ':' ≈ ')+n;
    };
    return card(s.title+' · '+name,formula??show(expr,{x:'x',y:'y',z:'z'}),a,b,s.given,why,
      task,work,solve,(g,x,y,v)=>s.draw(g,x,y,index,v),s.space||s.spaceAt?.includes(index));
  });
  const item=lesson(s.grade,s.slug,s.geometry||s.space?'Hình học':'Đại số',
    s.topic?['investigation',s.topic]:['investigation'],s.warning,cards[0],...cards.slice(1));
  item.difficulty=s.level??'basic';
  for(const e of item.formulaSheet??[])e.level=item.difficulty;
  studyData.set(item.id,s);
  return item;
}
