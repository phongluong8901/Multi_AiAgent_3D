import {getLessonFormulaSheet} from './formulaCompendium';
import {renderInlineMath,renderMathTeX} from './mathRender';
import type {MathLessonItem} from './types';

const fold=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/\s+/g,' ').trim();
function rowsFor(lesson:MathLessonItem){
  return getLessonFormulaSheet(lesson).map((entry,index)=>({
    lesson,index,entry,text:fold([entry.name,entry.tex,lesson.title,entry.note??''].join(' '))
  }));
}
type Row=ReturnType<typeof rowsFor>[number];
let library:Row[]|undefined;

export function showExplorer(current:MathLessonItem,lessons:MathLessonItem[],jump:(id:string,index:number)=>void){
  const quick=document.getElementById('mm-related')!;
  const list=document.getElementById('mm-formula-sheet-list')!;
  const results=document.getElementById('mm-results')!;
  const status=document.getElementById('mm-found')!;
  const input=document.getElementById('mm-query') as HTMLInputElement;
  const scope=document.getElementById('mm-scope') as HTMLSelectElement;
  const bar=document.getElementById('mm-sheet-filter-bar')!;
  const toggle=document.getElementById('btn-mm-toggle-sheet')!;
  const count=document.getElementById('mm-formula-sheet-count')!;
  const byLevel=bar.style.display;
  library??=lessons.flatMap(rowsFor);
  const local=library.filter(r=>r.lesson===current);
  const grade=library.filter(r=>r.lesson.grade===current.grade);
  const related=grade.filter(r=>r.lesson.branch===current.branch);
  function reveal(){
    if(toggle.getAttribute('aria-expanded')!=='true')toggle.click();
  }
  function button({entry,lesson,index}:Row,summary=false){
    const b=document.createElement('button');
    b.type='button';b.className='mm-lookup';
    b.innerHTML='<span>'+renderInlineMath(entry.name)+'</span><div>'+renderMathTeX(entry.tex)+'</div>';
    if(lesson!==current||!summary){
      const tag=document.createElement('small');
      tag.textContent='Lớp '+lesson.grade+' · '+lesson.title;
      b.prepend(tag);
    }
    b.onclick=()=>{reveal();jump(lesson.id,index);};
    return b;
  }
  const choices=local.length?local:related.length?related:grade;
  const first=choices.find(r=>r.entry.derivation);
  const picks=new Set(first?[first,...choices]:choices);
  const more=document.createElement('button');
  more.type='button';more.className='mm-btn-tiny';
  more.textContent=local.length?'Xem '+local.length+' công thức mở rộng':'Tra công thức lớp '+current.grade;
  more.onclick=()=>{reveal();input.focus();toggle.scrollIntoView({block:'start'});};
  quick.replaceChildren(...Array.from(picks).slice(0,3).map(r=>button(r,true)),more);
  input.value='';
  scope.options[0].disabled=!local.length;
  scope.value=local.length?'local':'grade';
  function update(){
    const words=fold(input.value).split(' ').filter(Boolean);
    const localOnly=scope.value==='local';
    bar.style.display=localOnly?byLevel:'none';
    count.hidden=!localOnly;
    list.style.display=localOnly?'':'none';
    results.replaceChildren();
    const rows=localOnly?local:scope.value==='grade'?grade:library!;
    const match=(r:Row)=>words.every(w=>r.text.includes(w));
    let total=0;
    if(localOnly){
      list.querySelectorAll<HTMLElement>('[data-mm-sheet-idx]').forEach(item=>{
        const show=match(local[Number(item.dataset.mmSheetIdx)]);
        item.style.display=show?'':'none';
        if(show)total++;
      });
    }else{
      const seen=new Set<string>();
      const filtered=rows.filter(r=>{
        const tex=r.entry.tex.replace(/\s/g,'');
        if(!match(r)||seen.has(tex))return false;
        seen.add(tex);return true;
      });
      total=filtered.length;
      let next=0;
      const expand=document.createElement('button');
      expand.type='button';expand.className='mm-btn-tiny';
      function page(){
        expand.remove();
        const end=Math.min(next+12,total);
        while(next<end)results.append(button(filtered[next++]));
        if(next<total){
          expand.textContent='Xem thêm · còn '+(total-next);
          results.append(expand);
        }
      }
      expand.onclick=page;
      page();
    }
    status.textContent=localOnly&&!words.length?'':total?total+' kết quả':'Không tìm thấy công thức phù hợp.';
  }
  scope.onchange=input.oninput=update;
  update();
}
