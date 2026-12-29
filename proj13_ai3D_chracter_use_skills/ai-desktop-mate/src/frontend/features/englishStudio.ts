import { syncGrammarDrill } from './englishGrammar/grammarUi';
import type { EngCoachTab } from './englishCoachUi';
import { library } from './englishPaths';
import { alignTranscript } from './englishPractice';

import { tutorContext, progressView } from './englishProgress';
import { adaptive, setAdaptive, calendar, restoreReviews, reviewList, schedule, type Attempt } from './englishReview';
import { retryListening, retryAssessment, goWorkshop, closeLab, initLab, openLab, retryPair, retryAgreement, resumeSample } from './englishLab';
type Host = {
  grammar:(id:string)=>void;
  saveWord:(s:string)=>Promise<boolean>;
  analyse:(text:string,purpose:string)=>Promise<string>;
  vision:()=>{apiKey:string;model:string;local:boolean}|undefined;
  go:(tab:EngCoachTab)=>void;
  lookup:(w:string)=>void;
  exercise:(prompts:string[])=>void;
  say:(text:string,slow:boolean)=>void;
  speak:(text:string,note:string)=>void;
  roleplay:(scenario:string)=>void;
  review:(prompt:string)=>Promise<string>;
  retry:(a:Attempt)=>void;
  award:()=>void;
  warn:(msg:string)=>void;
  escape:(text:string)=>string;
  day:()=>string;
  stats:()=>{ due:number; total:number; mastered:number; daily:number; goal:number };
};

const groups: [string,EngCoachTab[],string][] = [
  ['Hôm nay',['today'],'M3 11 12 3l9 8v10h-6v-7H9v7H3Z'],
  ['Khám phá',['lab'],'M10 3h4m-3 0v7L4 20h16l-7-10V3M8 15h8'],
  ['Kiến thức',['learn','alphabet','grammar','translate'],'M12 6C8 3 5 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-3-1-6-2-10 1v14'],
  ['Luyện tập',['quiz','dialogue','stories'],'M9 4H5v16h14V4h-4M9 2h6v5H9zM9 13l2 2 4-5'],
  ['Nói & viết',['writing','speak'],'M4 16 16 4l4 4L8 20H4zM14 6l4 4M13 20h8'],
  ['Tiến độ',['insights','srs'],'M3 3v18h18M7 16v-5m5 5V5m5 11V8']
];
const $ = (id:string) => document.getElementById(id)!;
const prefix = 'english.studio.v1.';
function read(key:string) {
  try { return localStorage.getItem(prefix+key) || ''; } catch { return ''; }
}
function write(key:string,value:string) {
  try { localStorage.setItem(prefix+key,value); }
  catch { host?.warn('Bộ nhớ máy đầy hoặc bị khóa. Chưa lưu được thay đổi.'); }
}
let host: Host;
let current = library.find(p=>p.id===read('topic')) ?? library[0];
const unit = () => current;
function choose(p:typeof current) {
  current=p;
  write('topic',p.id);
}
let history: Attempt[] = [];
export const practiceHistory=()=>history;
try {
  const raw:unknown = JSON.parse(read('history') || '[]');
  if (Array.isArray(raw)) history = raw.filter(a=>a && typeof a.ok==='boolean' && ['day','skill','target','answer'].every(k=>typeof a[k]==='string')).slice(0,500);
} catch { history = []; }

export function recordPractice(skill:string,target:string,ok:boolean,answer='') {
  if(skill==='Ngữ pháp')syncGrammarDrill(target,ok);
  history.unshift({day:host.day(),skill,target,ok,answer});
  schedule(history[0]);
  history.length = Math.min(500,history.length);
  write('history',JSON.stringify(history));
}

function weakItems() {
  const seen = new Set<string>();
  return history.filter(a=>{
    const key = a.skill+'|'+a.target;
    if (seen.has(key)) return false;
    seen.add(key);
    return !a.ok;
  });
}

export function initStudio(deps:Host) {
  host = deps;
  initLab({...deps,recent:()=>history,record:a=>recordPractice(a.skill,a.target,a.ok,a.answer)});
  void restoreReviews(history);
  $('eng-main-nav').innerHTML = groups.map(([label,tabs,path])=>
    `<button type="button" data-group="${tabs[0]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>${label}</button>`).join('');
  $('eng-main-nav').querySelectorAll<HTMLButtonElement>('button').forEach(b=>{
    b.onclick = ()=>host.go(b.dataset.group as EngCoachTab);
  });
}

export function studioTab(tab:EngCoachTab) {
  if(tab==='lab') openLab(); else closeLab();
  const group = groups.find(([,items])=>items.includes(tab))!;
  $('eng-main-nav').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group === group[1][0])));
  const sub = $('eng-sub-nav');
  sub.style.setProperty('display',group[1].length===1?'none':'flex','important');
  sub.querySelectorAll<HTMLElement>('[data-eng-tab]').forEach(b=>{
    b.style.setProperty('display',group[1].includes(b.dataset.engTab as EngCoachTab)?'inline-flex':'none','important');
    b.setAttribute('aria-pressed',String(tab === b.dataset.engTab));
  });
  if (tab==='today') renderToday();
  if (tab==='writing') renderWriting();
  if (tab==='insights') renderInsights();
}

export function studioStats() {
  if (!host || !$('es-due')) return;
  const stats=host.stats();
  if ($('es-daily')) {
    $('es-daily').textContent=stats.daily+' / '+stats.goal+' lượt hôm nay';
    const progress=$('es-progress') as HTMLProgressElement;
    progress.max=stats.goal;
    progress.value=stats.daily;
    $('es-weak').textContent=weakItems().length+' mục cần luyện';
  }
  $('es-due').textContent=stats.due+' từ đến hạn';
  $('es-saved').textContent=stats.total+' từ đã lưu';
  $('es-known').textContent=stats.mastered+' từ thành thạo';
}

function switcher() {
  return `<div class="es-row es-switch">
    <label for="es-unit">Tình huống thực hành</label>
    <select id="es-unit">${library.map(p=>`<option value="${p.id}" ${unit()===p?'selected':''}>${p.title}</option>`).join('')}</select>
    ${button('shuffle','Đổi bài ngẫu nhiên')}
  </div>`;
}
function bindSwitcher(render:()=>void) {
  const select=$('es-unit') as HTMLSelectElement;
  select.onchange=()=>{choose(library[select.selectedIndex]);render();};
  $('es-shuffle').onclick=()=>{
    const others=library.filter(p=>p!==current);
    choose(others[Math.floor(Math.random()*others.length)]);
    render();
  };
}
function button(id:string,label:string,primary=false) {
  return `<button id="es-${id}" type="button" class="es-btn ${primary?'es-primary':''}">${label}</button>`;
}
function leavePane() {
  // Mỗi lần chỉ một màn hình giữ bộ chọn bài, tránh trùng ID khi chuyển tab.
  for (const id of ['eng-pane-today','eng-pane-writing','eng-pane-insights']) $(id).replaceChildren();
}

function renderToday() {
  leavePane();
  const p=unit(), stats=host.stats(), weak=weakItems();
  const completed=history.some(a=>a.skill==='Ứng dụng' && a.target===p.prompt && a.ok && a.day===host.day());
  $('eng-pane-today').innerHTML = switcher()+`
    <div class="es-row ew-shortcuts"><button data-work="12">Kiểm tra đầu vào</button><button data-work="13">10 chế độ luyện</button><button data-work="10">So sánh</button><button data-work="11">Mạng kiến thức</button><button data-work="14">Tra nhanh · Ctrl Shift F8</button></div>
    <section class="es-hero">
      <svg class="es-flight" viewBox="0 0 300 190" aria-hidden="true">
        <g fill="none" stroke="#b7f6ff"><circle cx="179" cy="95" r="85" opacity=".16"/><circle cx="179" cy="95" r="64" opacity=".22"/>
        <path d="M0 148Q103 190 97 130T54 136Q68 172 154 104" stroke-dasharray="5 6" stroke-width="2"/></g>
        <path d="M98 83L247 31 187 147 157 103Z" fill="#f2fbff"/><path d="M157 103L247 31 139 95 145 129Z" fill="#73d6ed"/>
        <path d="M145 129L157 103 166 116Z" fill="#329dbf"/><path d="M72 55h14M79 48v14M248 123h18m-9-9v18" stroke="#b7f6ff" stroke-width="2"/></svg>
      <small>${p.scenario}</small><h2>${p.title}</h2>
      <p>${p.task}</p><div class="es-row">${button('write','Luyện viết',true)}${button('say','Luyện nói')}${button('roleplay','Đóng vai AI')}</div>
    </section>
    <div class="es-grid">
      <article class="es-card">
        <div class="es-row"><small>01 &nbsp; Nghe và hoàn thành câu</small>${button('play','Nghe mẫu')}</div>
        <p lang="en">${p.intro}</p><strong lang="en">${p.prompt}</strong>
        <div class="es-row es-options">${p.options.map((a,i)=>button('opt'+i,a)).join('')}</div>
        <div id="es-result" role="status"></div>
        <details><summary>Chép chính tả từ câu mẫu</summary>
          <div class="es-row">${button('slow','Nghe chậm')}<input id="es-heard" aria-label="Câu nghe được" placeholder="Gõ câu bạn nghe được…">${button('check','Kiểm tra')}</div><p id="es-heard-result" role="status"></p>
        </details>
      </article>
      <article class="es-card">
        <small>02 &nbsp; Ôn tập cá nhân</small>
        <h3 id="es-daily">${stats.daily} / ${stats.goal} lượt hôm nay</h3>
        <progress id="es-progress" max="${stats.goal}" value="${stats.daily}"></progress>
        <div class="es-count"><b id="es-due"></b><span id="es-saved"></span><span id="es-known"></span></div>
        <div class="es-row">${button('open-srs','Mở sổ ôn')}${button('weak',weak.length+' mục cần luyện')}</div>
        <details ><summary>Phiếu bài tập · ${library.length} tình huống</summary>
          <div class="es-row">${button('sheet','Tải đề')}${button('key','Tải đáp án')}</div>
        </details>
      </article>
    </div>`;
  bindSwitcher(renderToday);
  studioStats();
  $('eng-pane-today').querySelectorAll<HTMLButtonElement>('[data-work]').forEach(b=>b.onclick=()=>goWorkshop(Number(b.dataset.work)));
  $('es-write').onclick=()=>host.go('writing');
  $('es-say').onclick=()=>host.speak(p.sample,p.meaning);
  $('es-roleplay').onclick=()=>host.roleplay(p.scenario);
  $('es-play').onclick=()=>host.say(p.sample,false);
  $('es-slow').onclick=()=>host.say(p.sample,true);
  $('es-due').parentElement!.title='Thành thạo từ mức 3';
  $('es-weak').onclick=()=>host.go('insights');
  $('es-sheet').onclick=()=>worksheet(false);
  $('es-key').onclick=()=>worksheet(true);
  $('es-open-srs').onclick=()=>host.go('srs');
  $('es-check').onclick=()=>{
    const text=($('es-heard') as HTMLInputElement).value.trim();
    if (!text) return;
    const score=alignTranscript(p.sample,text);
    const ok=score.pct===100;
    $('es-heard-result').textContent=score.pct+'% · '+p.sample+' · '+p.meaning;
    const attempts=history.filter(a=>a.skill==='Nghe' && a.target===p.sample && a.day===host.day());
    const prev=attempts[0];
    if (prev?.ok!==ok) recordPractice('Nghe',p.sample,ok);
    if (ok && !attempts.some(a=>a.ok)) host.award();
    studioStats();
  };
  p.options.forEach((_,i)=>{
    $('es-opt'+i).onclick=()=>{
      const ok=i===p.answerIndex;
      recordPractice('Ứng dụng',p.prompt,ok,p.answer);
      if (ok && !completed) host.award();
      studioStats();
      p.options.forEach((_,j)=>{
        const el=$('es-opt'+j) as HTMLButtonElement;
        el.disabled=true;
        if (j===p.answerIndex) el.classList.add('es-good');
        else if (i===j) el.classList.add('es-bad');
      });
      $('es-result').innerHTML=`<b>${ok?'Chính xác':'Đáp án · '+p.answer}</b> — ${p.why}<p>${p.translation} ${p.meaning}</p>${button('next','Bài tiếp theo')}`;
      $('es-next').onclick=()=>{choose(library[(library.indexOf(p)+1)%library.length]);renderToday();};
    };
  });
}

function worksheet(key:boolean) {
  const lines=library.map((p,i)=> (i+1)+'. '+p.title+'\n'+(key?p.sample+'\n'+p.why:
    p.intro+' '+p.prompt+'\n'+p.options.map((a,j)=>'ABC'[j]+'. '+a).join('     ')+'\n'+p.task+'\n_________________________________________________________'));
  const url=URL.createObjectURL(new Blob(['\uFEFF'+'English Studio · '+(key?'Đáp án':'Họ tên ___________________')+'\n\n'+lines.join('\n\n')],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;
  a.download='English-Studio'+(key?'-answers':'-worksheet')+'.txt';
  a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),3000);
}

function renderWriting() {
  leavePane();
  const p=unit();
  $('eng-pane-writing').innerHTML=switcher()+`<div class="es-grid"><article class="es-card">
    <small>${p.scenario}</small><h3>${p.title}</h3><p>${p.task}</p>
    <textarea id="es-text" lang="en" spellcheck="true" maxlength="4500" rows="8" placeholder="Write your response here…" aria-label="Bài viết tiếng Anh"></textarea>
    <div id="es-count"></div>
    <div class="es-row">${button('local','Tự rà soát')}${button('ai','Gửi AI nhận xét',true)}</div>
    <p class="es-muted">Bản nháp lưu trên máy. Khi gửi, AI nhận nội dung bài và đề. Hãy bỏ tên thật và thông tin nội bộ.</p>
  </article><article class="es-card"><small>Góc biên tập</small><h3>${p.structure}</h3><p>${p.sample}</p>
    <p>${p.meaning}</p>${button('echo','Luyện nói câu mẫu')}
    <div id="es-advice" role="status"></div></article></div>`;
  bindSwitcher(renderWriting);
  const field=$('es-text') as HTMLTextAreaElement;
  const advice=$('es-advice');
  const key='draft.'+p.id;
  field.value=read(key);
  function count() {
    $('es-count').textContent=(field.value.match(/[a-z]+(?:['-][a-z]+)*/gi)||[]).length+' từ';
  }
  count();
  field.oninput=()=>{write(key,field.value);count();advice.textContent='';};
  $('es-echo').onclick=()=>host.speak(p.sample,p.meaning);
  $('es-local').onclick=()=>{
    const text=field.value.trim();
    if (!text) {field.focus();return;}
    const notes = [
      /^[a-z]/.test(text) && 'Viết hoa chữ đầu câu.',
      /\bi\b/.test(text) && 'Viết hoa đại từ I.',
      /\b(\w+)\s+\1\b/i.test(text) && 'Kiểm tra từ bị lặp liên tiếp.',
      /\b(he|she|it) (have|do|are)\b/i.test(text) && 'Kiểm tra chia động từ sau he, she, it.',
      /\blook forward to (receive|hear|meet)\b/i.test(text) && 'Sau look forward to, dùng V-ing.',
      !/[.!?]["']?$/.test(text) && 'Kiểm tra dấu kết câu.',
      text.split(/[.!?]/).some(s=>s.trim().split(/\s+/).length>28) && 'Thử tách câu dài trên 28 từ.'
    ].filter(Boolean);
    advice.textContent=notes.join('\n') || 'Chưa thấy lỗi theo các quy tắc cơ bản. Hãy kiểm tra lại ý chính, giọng điệu và yêu cầu của đề.';
  };
  const send=$('es-ai') as HTMLButtonElement;
  send.onclick=async()=>{
    const draft=field.value.trim();
    if (!draft) {field.focus();return;}
    send.disabled=true;
    advice.textContent='Đang đọc bài của bạn…';
    try {
      const result=await host.review(JSON.stringify({scenario:p.scenario,task:p.task,draft}));
      if (field.value.trim()===draft) advice.textContent=result;
    } catch {
      if (field.value.trim()===draft) advice.textContent='Chưa kết nối được AI. Bạn có thể tự rà soát ngay trên máy.';
    } finally {send.disabled=false;}
  };
}

function renderInsights() {
  leavePane();
  const planned=reviewList();
  const gaps=tutorContext(history);
  const due=planned.filter(r=>r.due<=host.day());
  const weak=[...due,...planned.filter(r=>r.due>host.day())];
  const skills=Array.from(new Set(history.map(a=>a.skill)));
  $('eng-pane-insights').innerHTML=progressView(history,host.day(),host.escape)+`<div class="es-grid"><article class="es-card"><small>Nhật ký luyện tập</small>
    <h3>${history.length} lượt gần nhất</h3><small>Hoạt động 35 ngày · hôm nay ở cuối</small>${calendar(history,host.day())}
    <div class="es-count"><b id="es-due"></b><span id="es-saved"></span><span id="es-known"></span></div>
    ${skills.map(skill=>{
      const all=history.filter(a=>a.skill===skill),ok=all.filter(a=>a.ok).length;
      return `<p>${host.escape(skill)} · ${ok}/${all.length} đạt</p><progress value="${ok}" max="${all.length}"></progress>`;
    }).join('') || '<p>Hoàn thành bài đầu tiên để xem kết quả tại đây.</p>'}
    ${gaps.length?'<div class="ea-tutor"><b>Ưu tiên luyện</b>'+gaps.map(g=>'<p>'+host.escape(g.label)+' · '+g.wrong+' lần sai trong '+(g.ok+g.wrong)+' lượt</p>').join('')+'<button id="ea-plan">Tạo bài bù với AI</button><p class="es-muted">Chỉ gửi tên chủ điểm và số lượt đúng, sai ở trên.</p><div id="ea-material"></div></div>':''}
    <p class="es-muted">Lưu tối đa 500 lượt trên máy. Điểm nói phản ánh độ khớp lời.</p>
  </article><article class="es-card"><small>Luyện lại</small><h3>${due.length} đến hạn · ${weak.length} đang ôn</h3><p><label>Lịch ôn <select id="ea-algo"><option value="fsrs">FSRS · thích ứng</option><option value="classic">Cố định · 1 / 3 / 7 ngày</option></select></label></p><p>Áp dụng từ câu trả lời tiếp theo. Ưu tiên lỗi lặp lại.</p>
    ${weak.slice(0,20).map((a,i)=>`<button class="es-error" data-retry="${i}"><small>${host.escape(a.skill)} · ${host.escape(a.due)} · ${a.errors} lần sai</small><br>${host.escape(a.target)}</button>`).join('') || button('start','Vào bài hôm nay',true)}
  </article></div>`;
  studioStats();
  const plan=$('ea-plan') as HTMLButtonElement|null;
  if(plan)plan.onclick=async()=>{
    const result=$('ea-material');
    plan.disabled=true;result.textContent='Đang tạo bài luyện…';
    try{
      result.textContent=await host.analyse(JSON.stringify(gaps),'Hướng dẫn ôn bằng tiếng Việt dựa trên số lần đúng sai. Đưa ra lịch luyện ngắn trong tuần và ba bài mới tiếng Anh, kèm đáp án và cách giải ở cuối. Không suy đoán lỗi cụ thể từ số tổng hợp.');
    }catch{result.textContent='Chưa thể tạo bài bù. Bạn vẫn có thể làm lại các câu sai trong lịch ôn.';}
    finally{plan.disabled=false;}
  };
  const algo=$('ea-algo') as HTMLSelectElement;
  algo.value=adaptive()?'fsrs':'classic';
  algo.onchange=()=>{setAdaptive(algo.value==='fsrs');};
  if (!weak.length) $('es-start').onclick=()=>host.go('today');
  $('eng-pane-insights').querySelectorAll<HTMLButtonElement>('[data-retry]').forEach((b,i)=>{
    b.onclick=()=>{
      const a=weak[i];
      const topic=library.find(p=>a.skill==='Ứng dụng'?p.prompt===a.target:a.skill==='Nghe'&&p.sample===a.target);
      if (topic) {
        choose(topic);
        host.go('today');
        if(a.skill==='Nghe') $('es-heard').closest('details')!.open=true;
        return;
      }
      if(a.skill==='Chính tả')return retryListening(a.target);
      if(a.skill==='Đầu vào')return retryAssessment(a.target);
      if(a.skill==='Trái nghĩa')return void retryPair(a.target).catch(()=>host.warn('Chưa tải được cặp từ.'));
      if(a.skill==='Chia động từ')return retryAgreement(a.target);
      if(a.skill==='Điền từ') return resumeSample(a.target);
      host.retry(a);
    };
  });
}
