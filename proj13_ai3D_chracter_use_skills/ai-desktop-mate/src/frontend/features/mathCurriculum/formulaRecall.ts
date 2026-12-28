import type { MathLessonItem } from './types';
import { getLessonFormulaSheet } from './formulaCompendium';
import { renderMathTeX } from './mathRender';
import { discreteRow } from './discreteModels';
import { calculationSpec } from './formulaSimResolver';
import { evaluate, parseExpression, numericAnswer } from './expression';
import { relationDrill } from './school/relations';
import { schoolDrill } from './school/lesson';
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

// Bài thay số lấy dữ kiện từ chính mô hình, không gửi đề cho dịch vụ bên ngoài.
export function numericDrill(card:Item){
  const {lesson,idx,name}=card;
  const key=idx===-1?lesson.id:lesson.id+'|'+name;
  const custom=schoolDrill(key)??relationDrill(key);
  if(custom)return custom;
  if(idx>=0&&getLessonFormulaSheet(lesson)[idx]?.derivation)return null;
  const sim=idx<0?(lesson.exampleModel??lesson):calculationSpec(lesson,getLessonFormulaSheet(lesson)[idx],idx);
  const row=idx>=0?discreteRow(lesson.grade,name,lesson.id,card.tex):undefined;
  const surface=sim.sandboxVariant?.startsWith('surface:');
  if(('shared' in sim && sim.shared)||(!surface&&!row))return null;
  const tree=surface?parseExpression(sim.sandboxVariant.slice(8),'xy'):null;
  const [a,b]=sim.params;
  const draw=(p:typeof a)=>Math.ceil(p.min)+Math.floor(Math.random()*(Math.floor(p.max)-Math.ceil(p.min)+1));
  const x=draw(a),y=draw(b);
  const answer=tree?evaluate(tree,{x,y}):row![4](x,y);
  if(!Number.isFinite(answer)||Math.abs(answer)>1e12)return null;
  const title=row?row[3]:'F(x,y) = '+sim.sandboxVariant.slice(8);
  return {task:title+' · '+a.label+' = '+x+' · '+b.label+' = '+y,answer};
}

export function createRecall(host:HTMLElement,lessons:MathLessonItem[],open:(l:MathLessonItem,idx:number)=>void,review:(text:string)=>void) {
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
      <details class="mr-work"><summary>Tự lập luận</summary>
        <p>Ghi giả thiết, điều cần chứng minh và lý do cho từng bước. Với định nghĩa, hãy nêu một ví dụ và một phản ví dụ.</p>
        <textarea rows="4" maxlength="5000" aria-label="Lập luận của bạn" placeholder="Viết lời giải ở đây…"></textarea>
        <div class="ml-row"><button data-recall="review">Mở trong Gia sư</button><small></small></div>
      </details>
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
        recordPractice({id:current.id,linkedTopic:lesson.id,category:lesson.branch},passed,now,0);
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
    const work=host.querySelector<HTMLElement>('.mr-work')!;
    const note=work.querySelector('textarea')!;
    const status=work.querySelector('small')!;
    const key='mate.math.draft.'+current.id;
    try{note.value=localStorage.getItem(key)||'';}catch{/* Lưu trữ có thể bị tắt. */}
    note.oninput=()=>{
      try{
        if(note.value)localStorage.setItem(key,note.value);
        else localStorage.removeItem(key);
        status.textContent=note.value?'Đã lưu trên máy':'Đã xóa bản nháp';
      }catch{status.textContent='Không thể lưu bản nháp.';}
    };
    go('review',()=>review('Hãy kiểm tra bài làm của tôi.\n'+current.name+' · '+current.tex+'\n'+note.value));
    const drill=numericDrill(current);
    if(drill){
      const section=document.createElement('details');
      if('explanation' in drill)section.open=true;
      section.className='mr-work';
      section.innerHTML='<summary>Bài tập thay số</summary><p></p><div class="ml-row"><input aria-label="Kết quả" placeholder="Làm tròn đến 4 chữ số thập phân"><button>Kiểm tra</button></div><output aria-live="polite"></output>';
      section.querySelector('p')!.textContent=drill.task;
      const input=section.querySelector('input')!,btn=section.querySelector('button')!;
      let recorded=false;
      btn.onclick=()=>{
        const val=numericAnswer(input.value);
        const correct=val!==null&&Math.abs(val-drill.answer)<=.000050001;
        section.querySelector('output')!.textContent=val===null?'Nhập số hoặc biểu thức hợp lệ.':correct?'Đúng. Kết quả xấp xỉ '+Number(drill.answer.toPrecision(10)):'Chưa đúng. Kiểm tra thứ tự phép tính và đơn vị.';
        if(correct && 'explanation' in drill)section.querySelector('output')!.textContent='Đúng. '+drill.explanation;
        if(val!==null&&!recorded){
          recorded=true;
          recordPractice({id:current.id+':calc',linkedTopic:lesson.id,category:lesson.branch},correct,now,0);
        }
      };
      input.onkeydown=e=>{if(e.key==='Enter')btn.click();};
      work.before(section);
    }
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
