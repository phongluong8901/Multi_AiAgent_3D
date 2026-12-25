import type { MathLessonItem } from './types';
import { getLessonFormulaSheet } from './formulaCompendium';
import { renderMathTeX } from './mathRender';
import { recordPractice } from './studyMemory';

const progressKey='mate.math.recall.v1';
type Item={id:string;tex:string;name:string;lesson:MathLessonItem;idx:number};
type History=Record<string,{due:number;streak:number}>;
export function formulaDeck(lessons:MathLessonItem[]):Item[] {
  return lessons.flatMap(lesson=>[
    {id:lesson.id+':main',tex:lesson.formulaTeX,name:lesson.title,lesson,idx:-1},
    ...getLessonFormulaSheet(lesson).map((entry,idx)=>({
      id:lesson.id+':'+idx,tex:entry.tex,name:entry.name,lesson,idx,
    })),
  ]);
}

export function createRecall(host:HTMLElement,lessons:MathLessonItem[],open:(l:MathLessonItem,idx:number)=>void) {
  const deck=formulaDeck(lessons);
  let history:History={};
  try{history=JSON.parse(localStorage.getItem(progressKey)||'{}')||{};}catch{/* Bản lưu không hợp lệ */}
  let card:Item|undefined;
  const shuffled=<T>(a:T[])=>{
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  };
  function show(lesson:MathLessonItem,idx?:number){
    const prev=card;
    const now=Date.now();
    const pool=deck.filter(item=>item.lesson.id===lesson.id);
    const due=deck.filter(item=>history[item.id]?.due<=now);
    card=idx!==undefined?pool.find(item=>item.idx===idx):
      shuffled(pool).filter(item=>item!==prev).sort((a,b)=>(history[a.id]?.due||0)-(history[b.id]?.due||0))[0];
    const current=card||pool[0];
    if(!current)return;
    card=current;
    const progress=pool.filter(item=>history[item.id]?.streak>0).length;
    host.innerHTML=`<div class="ml-row"><strong>Nhớ công thức</strong><small>${progress}/${pool.length} trong bài</small>
      <button data-recall="due" ${due.length?'':'disabled'}>Đến hạn (${due.length})</button></div>
      <p>Chọn đúng thẻ theo tên trong sổ công thức.</p><h3></h3>
      <div class="mr-options"></div><output aria-live="polite"></output>
      <div class="ml-row"><button data-recall="open">Xem lập luận</button><button data-recall="next" class="ml-primary">Thẻ khác</button></div>`;
    host.querySelector('h3')!.textContent=current.name;
    const candidates=[current];
    const unique=(s:string)=>s.replace(/\s/g,'');
    const peers=shuffled(deck.filter(item=>item.lesson.grade===lesson.grade&&item.lesson.branch===lesson.branch));
    for(const other of [...peers,...deck]){
      if(candidates.length>=4)break;
      if(other.lesson===lesson||candidates.some(i=>unique(i.tex)===unique(other.tex)||i.name===other.name))continue;
      candidates.push(other);
    }
    const area=host.querySelector<HTMLElement>('.mr-options')!;
    for(const item of shuffled(candidates)){
      const b=document.createElement('button');
      b.type='button';b.innerHTML=renderMathTeX(item.tex);
      b.onclick=()=>{
        const passed=current===item;
        const streak=passed?(history[current.id]?.streak||0)+1:0;
        const days=[0,1,3,7,14,30][Math.min(streak,5)];
        history[current.id]={streak,due:Date.now()+days*86400000};
        try{localStorage.setItem(progressKey,JSON.stringify(history));}catch{/* Nếu bộ nhớ đầy, giữ trong phiên. */}
        recordPractice({id:current.id,linkedTopic:lesson.id,category:'algebra'},passed,now,0);
        area.querySelectorAll('button').forEach((el,i)=>{
          el.disabled=true;
          el.classList.toggle('mr-right',candidates[i]===current);
        });
        if(!passed)b.classList.add('mr-wrong');
        host.querySelector('output')!.textContent=passed?'Đúng thẻ. Ôn tiếp sau '+days+' ngày.':'Thẻ bạn chọn thuộc “'+item.name+'”. Xem lại công thức được đánh dấu và đọc lập luận.';
      };
      area.append(b);
    }
    const go=(key:string,fn:()=>void)=>{host.querySelector<HTMLButtonElement>('[data-recall='+key+']')!.onclick=fn;};
    go('open',()=>open(current.lesson,current.idx));
    go('next',()=>{
      if(pool.length>1)show(lesson);
      else{
        const sibling=peers.find(item=>item.lesson!==lesson);
        if(sibling)show(sibling.lesson,sibling.idx);
      }
    });
    go('due',()=>{const q=due.sort((a,b)=>history[a.id].due-history[b.id].due)[0];if(q)show(q.lesson,q.idx);});
  }
  return show;
}
