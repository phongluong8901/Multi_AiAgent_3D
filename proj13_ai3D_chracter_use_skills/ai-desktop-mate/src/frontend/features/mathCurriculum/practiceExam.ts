import { checkStepAnswer, generateInfiniteMathProblem, STEP_SOLVER_CATEGORIES, type MathStepProblem, type StepSolverDiff } from './mathStepSolverEngine';
import { recordPractice } from './studyMemory';
import { renderInlineMath } from './mathRender';

export function setupExam(host:HTMLElement){
  let job:number|undefined;
  let problems:MathStepProblem[]=[];
  let end=0,seconds=0;
  const seen=new Set<string>();
  host.innerHTML=`<h3>Thi thử theo chuyên đề</h3><p>Sáu bài, mỗi chuyên đề một bài. Nhập kết quả từng bước. Chỉ hiện lời giải sau khi nộp.</p>
    <div class="ml-row"><select aria-label="Mức thi"><option value="all">Tổng hợp</option><option value="basic">Cơ bản</option><option value="medium">Trung bình</option><option value="hard">Nâng cao</option></select>
    <select aria-label="Thời gian"><option value="15">15 phút</option><option value="30">30 phút</option><option value="60">60 phút</option></select>
    <button class="ml-primary">Bắt đầu</button></div><output aria-live="polite"></output><section></section><button hidden>Nộp bài</button>`;
  const [start,submit]=Array.from(host.querySelectorAll('button'));
  const [level,duration]=Array.from(host.querySelectorAll('select'));
  const list=host.querySelector('section')!,result=host.querySelector('output')!;
  function finish(){
    if(job===undefined)return;
    clearInterval(job);job=undefined;
    let count=0;
    const elapsed=Number(duration.value)*60-Math.max(0,Math.ceil((end-Date.now())/1000));
    problems.forEach((p,i)=>{
      const item=list.children[i];
      let correct=true;
      item.querySelectorAll('input').forEach((inp,j)=>{
        inp.disabled=true;
        const ok=checkStepAnswer(p.steps[j],inp.value);
        if(!ok)correct=false;
        const help=document.createElement('p');
        help.textContent=(ok?'Đúng':'Cần xem lại')+' · '+p.steps[j].expected;
        inp.after(help);
      });
      if(correct)count++;
      const detail=document.createElement('details');
      detail.innerHTML='<summary>Lời giải</summary>'+renderInlineMath(p.hint3);
      item.append(detail);
      recordPractice(p,correct,Date.now()-Math.round(elapsed/problems.length)*1000,0);
    });
    result.textContent='Đúng '+count+'/6 bài · '+(10*count/6).toFixed(1)+'/10 · '+elapsed+' giây';
    level.disabled=duration.disabled=start.disabled=false;
    submit.hidden=true;start.textContent='Đề khác';
    host.scrollIntoView({block:'nearest'});
  }
  const tick=()=>{
    seconds=Math.max(0,Math.ceil((end-Date.now())/1000));
    result.textContent='Còn '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    if(!seconds)finish();
  };
  start.onclick=()=>{
    if(submit.hidden){
      problems=STEP_SOLVER_CATEGORIES.slice(1).map(c=>generateInfiniteMathProblem(c.id,level.value as StepSolverDiff,seen));
      seconds=Number(duration.value)*60;
      list.innerHTML=problems.map((p,i)=>'<article><strong>Câu '+(i+1)+'</strong><p>'+renderInlineMath(p.statement)+'</p>'+
        p.steps.map(s=>'<label>'+renderInlineMath(s.label)+'<input autocomplete="off" placeholder="Nhập kết quả"></label>').join('')+'</article>').join('');
    }
    list.hidden=false;
    level.disabled=duration.disabled=start.disabled=true;
    submit.hidden=false;submit.disabled=false;
    end=Date.now()+seconds*1000;
    job=window.setInterval(tick,500);tick();
  };
  submit.onclick=finish;
  return {pause(){
    if(job===undefined)return;
    tick();if(job===undefined)return;
    clearInterval(job);job=undefined;
    list.hidden=true;submit.disabled=true;start.disabled=false;start.textContent='Tiếp tục';
  }};
}
