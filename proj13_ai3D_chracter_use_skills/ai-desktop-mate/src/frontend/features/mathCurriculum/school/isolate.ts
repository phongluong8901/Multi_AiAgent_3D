import type {Expr,Bindings} from '../expression';

export type Variable='x'|'y'|'z';
export type Letters=Record<Variable,string>;
const leaf=(s:string)=>s==='x'||s==='y'||s==='z';
const priority:Record<string,number>={'+':1,'-':1,'*':2,'/':2,neg:3,'^':4};

// Dùng cùng một cây để trình bày công thức, thay số và tính đáp án.
export function show(t:Expr,names:Letters,tex=true,parent=0):string{
  if(typeof t==='string')return leaf(t)?names[t as Variable]:t==='pi'?'π':t;
  const [op,a,b]=t;
  const p=priority[op]??5;
  const sub=(e:Expr,k=0)=>show(e,names,tex,k);
  let body:string;
  if(b===undefined){
    if(op==='sqrt')return tex?'\\sqrt{'+sub(a)+'}':'√('+sub(a)+')';
    if(op==='neg')body='−'+sub(a,3);
    else return op+'('+sub(a)+')';
  }else if(op==='/'&&tex){
    const fraction='\\frac{'+sub(a)+'}{'+sub(b)+'}';
    return parent>=4?'('+fraction+')':fraction;
  }
  else if(op==='^')body=sub(a,5)+(tex?'^{'+sub(b)+'}':'^('+sub(b)+')');
  else body=sub(a,p)+({'*':' × ','/':' ÷ ','-':' − ','+':' + '}[op]??op)+sub(b,p+Number(op==='-'||op==='/'));
  return p<parent?'('+body+')':body;
}
export const digits=(n:number)=>String(Number(n.toPrecision(13)));
export function values(env:Bindings):Letters{
  const fmt=(v:number)=>v<0?'('+digits(v)+')':digits(v);
  return {x:fmt(env.x),y:fmt(env.y),z:fmt(env.z)};
}
const count=(t:Expr,key:Variable):number=>typeof t==='string'?Number(t===key):count(t[1],key)+(t.length===3?count(t[2],key):0);

// Chỉ đảo trên một nhánh duy nhất. Các điều kiện này còn được kiểm tra trên toàn bộ miền bài tập.
export function isolate(t:Expr,target:'x'|'y',names:Letters){
  if(count(t,target)!==1)return;
  const steps:string[]=[];
  let lhs:Expr=t,rhs:Expr='z';
  while(typeof lhs!=='string'){
    const [op,left,right]=lhs as Exclude<Expr,string>;
    let reason:string;
    if(right===undefined){
      if(op==='sqrt'){rhs=['^',rhs,'2'];reason='Hai vế không âm, bình phương hai vế.';}
      else if(op==='ln'){rhs=['exp',rhs];reason='Lấy hàm mũ cơ số e của hai vế.';}
      else if(op==='exp'){rhs=['ln',rhs];reason='Hai vế dương nên có thể lấy logarit tự nhiên.';}
      else return;
      lhs=left;
    }else{
      const onLeft=count(left,target)>0;
      const fixed=onLeft?right:left;
      const k=show(fixed,names,false);
      switch(op){
        case '+':rhs=['-',rhs,fixed];reason='Trừ '+k+' ở cả hai vế.';break;
        case '-':rhs=onLeft?['+',rhs,fixed]:['-',fixed,rhs];
          reason=onLeft?'Cộng '+k+' vào cả hai vế.':'Lấy số bị trừ '+k+' trừ đi hiệu.';break;
        case '*':rhs=['/',rhs,fixed];reason='Chia hai vế cho '+k+' khác 0.';break;
        case '/':rhs=onLeft?['*',rhs,fixed]:['/',fixed,rhs];
          reason=onLeft?'Nhân hai vế với mẫu '+k+' khác 0.':'Chia tử '+k+' cho thương khác 0 để tìm mẫu.';break;
        case '^':
          if(!onLeft){
            rhs=['/',['ln',rhs],['ln',fixed]];
            reason='Cơ số '+k+' dương và khác 1. Lấy logarit hai vế rồi chia cho logarit của cơ số.';
          }else{
            rhs=fixed==='2'?['sqrt',rhs]:['^',rhs,['/','1',fixed]];
            reason='Trong miền đang xét, cơ số không âm và số mũ dương. Lấy căn bậc '+k+'.';
          }
          break;
        default:return;
      }
      lhs=onLeft?left:right;
    }
    steps.push(reason+' $'+show(lhs,names)+'='+show(rhs,names)+'$.');
  }
  return {steps,expr:rhs};
}
