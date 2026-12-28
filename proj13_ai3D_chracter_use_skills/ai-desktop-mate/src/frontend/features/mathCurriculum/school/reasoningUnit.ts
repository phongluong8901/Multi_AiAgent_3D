import {card,lesson} from './lesson';
import {valueText} from '../diagram';
import type {Diagram} from '../diagram';
import type {Axis} from '../sceneKit';
import type {MathGrade,MathTopicId,MathDifficulty} from '../types';

type Solve=(x:number,y:number)=>number;
// Mỗi kết luận có lập luận riêng. Tách hẳn phần minh hoạ số khỏi các bước chứng minh.
type Claim=[name:string,formula:string,argument:string,conclusion:string,solve:Solve,
  work?:(x:number,y:number)=>string];
export interface Unit {
 grade:MathGrade; slug:string; title:string; given:string; warning:string;
 axes:[Axis,Axis]; rules:[Claim,Claim,...Claim[]];
 draw:(g:Diagram,x:number,y:number,index:number,value:number)=>void;
 space?:boolean; geometry?:boolean; topic?:MathTopicId; level?:MathDifficulty;
}
export function reasoningUnit(u:Unit){
 const [a,b]=u.axes;
 const inputs=(x:number,y:number)=>a[0]+' = '+x+(b[0]?', '+b[0]+' = '+y:'');
 const cards=u.rules.map(([label,formula,argument,conclusion,solve,work],i)=>
  card(u.title+' · '+label,formula,a,b,u.given,argument+' '+conclusion,
   (x,y)=>u.given+' '+inputs(x,y)+'. Tìm '+label[0].toLocaleLowerCase('vi')+label.slice(1)+'.',
   (x,y,v)=>(work?work(x,y):label)+(Number(valueText(v))===v?' = ':' ≈ ')+valueText(v),
   solve,(g,x,y,v)=>u.draw(g,x,y,i,v),u.space));
 const l=lesson(u.grade,u.slug,u.geometry?'Hình học':'Đại số',
   u.topic?['investigation',u.topic]:['investigation'],u.warning,cards[0],...cards.slice(1));
 const level=u.level??'basic';
 l.difficulty=level;
 l.proof.steps.splice(1,1,{stepTitle:'Phân tích',explanation:u.rules[0][2]},
   {stepTitle:'Suy ra',explanation:u.rules[0][3],mathTeX:l.formulaTeX});
 for(const [j,entry] of (l.formulaSheet??[]).entries()){
  const [,tex,reason,conclusion]=u.rules[j+1];
  entry.level=u.slug==='equidistant'&&j!==1?'advanced':level;
  entry.solution={method:entry.name,steps:[u.given,reason,conclusion+' $'+tex+'$.',
   'Kiểm tra với '+inputs(a[3],b[3])+'. '+entry.solution!.steps[2]]};
 }
 return l;
}
