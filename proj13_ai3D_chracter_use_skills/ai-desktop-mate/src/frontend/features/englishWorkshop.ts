import {stage as grammarStage} from './englishGrammar/grammarCatalog';
import { invoke } from '@tauri-apps/api/core';
import { alignTranscript } from './englishPractice';
import { modes,assessment,areas,bands,concepts,forms,nextCheck,pairs,profile,sounds,type Result } from './englishWorkshopCore';
import { lessonResults,pathTo } from './englishProgress';
import { GRAMMAR_CATEGORIES,ENGLISH_GRAMMAR_LESSONS as lessons } from './englishGrammar';
import type { Attempt } from './englishReview';
import type { EngCoachTab } from './englishCoachUi';

export interface WorkshopHost{
  say:(s:string,slow:boolean)=>void;speak:(s:string,n:string)=>void;
  word:(s:string)=>void;sentence:(s:string)=>void;section:(n:number)=>void;
  go:(tab:EngCoachTab)=>void;lesson:(n:number)=>void;
  escape:(s:string)=>string;award:()=>void;day:()=>string;
  recent:()=>Attempt[];record:(a:Attempt)=>void;
  analyse:(text:string,purpose:string)=>Promise<string>;
  saveWord:(s:string)=>Promise<boolean>;
  entry:(s:string)=>Promise<{local?:string[];samples?:string[][];senses?:[string,string,string[],string[]][]}>;
  data:<T>(key:string)=>Promise<T>;
}
let host:WorkshopHost;
const body=()=>document.getElementById('el-body')!;
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById('ew-'+id) as T;
const e=(s:string)=>host.escape(s);
const b=(name:string,command:string,on=false)=>`<button type="button" data-ew="${e(command)}" class="${on?'el-on':''}">${e(name)}</button>`;
const listen=(s:string)=>b('Nghe','listen|'+s)+b('Chậm','slow|'+s);
const promptBox=(hint:string,value='')=>`<textarea id="ew-input" aria-label="${e(hint)}" placeholder="${e(hint)}" maxlength="3000" rows="4">${e(value)}</textarea>`;
const line=(html:string)=>'<div class="el-line">'+html+'</div>';
const note=(s:string)=>'<small>'+e(s)+'</small>';
const header=(title:string,subtitle:string)=>`<div class="ew-heading"><div><h2>${e(title)}</h2>${note(subtitle)}</div></div>`;
function get(key:string,fallback=''){
  try{return localStorage.getItem('english.workshop.'+key)||fallback;}catch{return fallback;}
}
function store(key:string,text:string){try{localStorage.setItem('english.workshop.'+key,text);}catch{/* Thao tác vẫn hoạt động trong phiên. */}}
let seq=0,timer=0;
export function endWorkshop(){
  ++seq;window.clearInterval(timer);
  document.getElementById('english-coach-modal')?.classList.remove('ew-pocket');
}
async function ask(out:HTMLElement,s:string,instruction:string){
  if(!s.trim()){out.textContent='Hãy nhập nội dung trước.';return;}
  const token=String(++aiCounter);out.dataset.request=token;
  out.textContent='Đang phân tích…';
  try{
    const answer=await host.analyse(s,instruction);
    if(out.dataset.request===token)out.textContent=answer;
  }catch{if(out.dataset.request===token)out.textContent='Chưa nhận được phản hồi. Kiểm tra cấu hình AI hoặc thử lại.';}
}
let aiCounter=0,selected='',selectionDraft='',practiceText='',contrastTab=0,contrastIndex=0,network=0;
let selectedPractice=0,taskIndex=0;
const firstTask=Number(get('task.0','0'));
if(Number.isSafeInteger(firstTask)&&firstTask>=0&&firstTask<10000000)taskIndex=firstTask;
export function receiveSelection(s:string){selectionDraft=s.slice(0,2000);}
export function useWorkshopText(text:string,mode:number){practiceText=text.slice(0,1200);selectedPractice=mode;taskIndex=0;}
export function repeatDictation(target:string){
  useWorkshopText('',1);
  taskIndex=Math.max(0,(Number(target.split(' · ')[1])||1)-1);
}
export function setNetwork(s:string){selected=s.toLowerCase().trim();network=0;}
export function mountWorkshop(h:WorkshopHost,n:number){
  host=h;
  const root=body();
  root.onclick=ev=>{
    const button=(ev.target as Element).closest<HTMLButtonElement>('[data-ew]');
    if(!button)return;
    const [name,...rest]=button.dataset.ew!.split('|');
    const value=rest.join('|');
    if(name==='listen'||name==='slow')host.say(value,name==='slow');
    if(name==='diff'){
      contrastTab=1;contrastIndex=Math.max(0,pairs.findIndex(p=>p.id===lessons[Number(value)].id));host.section(10);
    }
    if(name==='word')host.word(value);
    if(name==='parse')host.sentence(value);
    if(name==='lesson')host.lesson(Number(value));
    if(name==='mode'){useWorkshopText('',Number(value));host.section(13);}
    if(name==='sounds'){contrastTab=2;contrastIndex=0;host.section(10);}
    if(name==='section')host.section(Number(value));
    if(name==='node'){if(!/^[a-z][a-z'-]*$/i.test(value))return host.word(value);selected=value.toLowerCase();network=0;host.section(11);}
    if(name==='practice'){useWorkshopText(value,0);host.section(13);}
  };
  if(n===10)compare();
  if(n===11)return graph();
  if(n===12)diagnose();
  if(n===13)return train();
  if(n===14)pocket();
}
function compare(){
  const tabs=['Sắc thái','Ngữ pháp & từ','Phát âm','Văn phong'];
  body().innerHTML=header('So sánh cách dùng','Đặt hai cách diễn đạt cạnh nhau, sau đó thử trong ngữ cảnh mới.')+
    line(tabs.map((name,i)=>b(name,'contrast|'+i,i===contrastTab)).join(''))+'<section id="ew-diff"></section>';
  body().querySelectorAll<HTMLButtonElement>('[data-ew^="contrast|"]').forEach((button,i)=>button.onclick=()=>{contrastTab=i;contrastIndex=0;compare();});
  const root=el('diff');
  if(!contrastTab){
    root.innerHTML=`<article><h3>Nhìn trong tiếng Anh</h3><p>Chọn từ phù hợp với chủ ý và khoảng thời gian quan sát.</p><div class="ew-table">${concepts.map(([w,vi,en,why])=>`<div>${b(w,'word|'+w)}<div><b>${vi}</b><p>${en}</p>${note(why)}</div>${b('Nghe','listen|'+en)}</div>`).join('')}</div></article>
      <article>${note('Bạn chỉ có một giây để xem giờ.')}<h3>I ____ at my watch and ran.</h3>${line(['stared','glanced','gazed'].map(w=>b(w,'pick|'+w)).join(''))}<p id="ew-why"></p></article>`;
    root.querySelectorAll<HTMLButtonElement>('[data-ew^="pick|"]').forEach(t=>t.onclick=()=>{el('why').textContent=(t.textContent==='glanced'?'Đúng. ':'Xem lại thời lượng. ')+'Glance diễn tả cái nhìn rất nhanh. Stare và gaze thường kéo dài.';});
    return;
  }
  if(contrastTab===3){
    const styles=[
      ['Xin hỗ trợ','Give me a hand?','Could you help me with this?','I would appreciate your assistance with this matter.','Câu đầu hợp với người quen. Câu cuối phù hợp thư trang trọng.'],
      ['Từ chối','I can’t make it.','I’m sorry, I won’t be able to come.','Unfortunately, I will be unable to attend.','Make it ở đây mang nghĩa có mặt. Không dịch từng chữ.'],
      ['Nhắc lại','Say that again?','Could you repeat that, please?','Would you mind repeating the last point?','Sau mind dùng V-ing. Câu đầu có thể nghe cộc nếu sai ngữ điệu.'],
      ['Bất đồng','I’m not so sure.','I see your point, but I disagree.','I understand the rationale, though I have some reservations.','Reservations trong câu cuối nghĩa là những điểm còn băn khoăn.']
    ];
    root.innerHTML=styles.map(([title,...values])=>`<article><h3>${title}</h3>${values.slice(0,3).map((s,i)=>line(note(['Thân mật','Trung tính','Trang trọng'][i])+b(s,'listen|'+s))).join('')}<p>${values[3]}</p></article>`).join('');
    return;
  }
  const sound=contrastTab===2;
  const labels=sound?sounds.map(([x,,y])=>x+' / '+y):pairs.map(p=>p.name+' · '+p.left.focus+' / '+p.right.focus);
  root.innerHTML=`<div class="el-line"><input type="search" id="ew-filter" placeholder="Tìm theo từ hoặc chủ đề…" aria-label="Tìm cặp so sánh"><select aria-label="Chọn cặp" id="ew-pair"></select></div><div id="ew-compare"></div>`;
  const input=el<HTMLInputElement>('filter'),sel=el<HTMLSelectElement>('pair');
  function draw(){
    if(!sel.value){el('compare').textContent='Chưa có cặp phù hợp.';return;}
    const i=contrastIndex=Number(sel.value);
    const pair=pairs[i],phon=sounds[i];
    const cards=sound?[[phon[0],phon[1]],[phon[2],phon[3]]]:[[pair.left.en,pair.left.vi],[pair.right.en,pair.right.vi]];
    const left=cards[0][0],right=cards[1][0];
    el('compare').innerHTML=`<section class="el-tiles">${cards.map(([s,v])=>`<article><h3>${e(s)}</h3><p>${e(v)}</p>${line(listen(s)+b(sound?'Tra từ':'Phân tích',(sound?'word|':'parse|')+s))}</article>`).join('')}</section>
    <article><h3>Vì sao khác nhau?</h3><p>${e(sound?phon[4]:pair.why)}</p>${sound?'':`<div class="el-rule"><b>Ngoại lệ và lỗi dễ nhầm</b><p>${e(pair.exception)}</p>${b('Mở bài liên quan','lesson|'+lessons.findIndex(l=>l.id===pair.id))}</div>`}</article>
    <article>${note('Thử nghe và chọn đúng câu hoặc từ vừa nghe.')}${line(b('Phát mẫu','sample',true)+b(left,'choice|0')+b(right,'choice|1'))}<div id="ew-why"></div></article>`;
    const target=Math.random()<.5?0:1;
    let played=false;
    el('compare').querySelector<HTMLButtonElement>('[data-ew="sample"]')!.onclick=()=>{played=true;host.say(cards[target][0],false);};
    el('compare').querySelectorAll<HTMLButtonElement>('[data-ew^="choice|"]').forEach((t,j)=>t.onclick=()=>{
      el('why').textContent=!played?'Bấm Phát mẫu trước.':j===target?'Đúng mẫu vừa nghe.':'Hãy nghe chậm hai vế rồi so sánh lại.';
    });
  }
  input.oninput=()=>{
    sel.innerHTML=labels.map((s,i)=>({i,s})).filter(o=>o.s.toLowerCase().includes(input.value.trim().toLowerCase())).map(({i,s})=>`<option value="${i}" ${i===contrastIndex?'selected':''}>${e(s)}</option>`).join('');draw();
  };
  sel.onchange=draw;input.dispatchEvent(new Event('input'));
}

function curriculum(pane:HTMLElement){
  const progress=lessonResults(host.recent());
  const groups=GRAMMAR_CATEGORIES.filter(g=>lessons.some(l=>l.category===g.id));
  const focus=groups.find(g=>g.id===chosenGroup)||groups[0];
  const ids=pathTo(focus.id);
  const names=ids.map(id=>groups.find(g=>g.id===id)).filter(g=>!!g);
  const drawNode=(id:string)=>{
    const g=groups.find(v=>v.id===id)!;
    const rows=progress.filter((_,i)=>lessons[i].category===id);
    const done=rows.reduce((n,row)=>n+row.right,0),total=rows.reduce((n,row)=>n+row.total,0);
    return `<button type="button" data-ew="group|${id}" class="${focus.id===id?'el-on':''}">${e(g.label)}<progress max="${total||1}" value="${done}"></progress>${done} / ${total}</button>`;
  };
  const list=lessons.map((l,i)=>({l,i})).filter(({l})=>l.category===focus.id);
  const children=groups.filter(g=>g.id!==focus.id&&pathTo(g.id).includes(focus.id));
  pane.innerHTML=line(`<select id="ew-category" aria-label="Chọn nhánh">${groups.map(g=>`<option value="${g.id}" ${focus.id===g.id?'selected':''}>${e(g.label)}</option>`).join('')}</select>`+
    ['Toàn cảnh','Đường học','Từng bài'].map((label,i)=>b(label,'zoom|'+i,scale===i)).join(''))+
    `<article class="ew-network">${note('Tiến độ theo số câu trả lời đúng gần nhất trên tổng số câu của mỗi nhánh.')}
    ${scale===0?'<div class="ew-tree">'+groups.map(g=>drawNode(g.id)).join('')+'</div>':
    '<h3>'+e(focus.label)+'</h3>'+note('Thứ tự ôn gợi ý')+'<div class="ew-path">'+names.map(g=>drawNode(g.id)).join('')+'</div>'+
    (scale===1?line(b('Xem '+list.length+' bài','zoom|2',true))+(children.length?note('Các nhánh có dùng kiến thức này')+line(children.map(g=>b(g.label,'group|'+g.id)).join('')):''):
      list.map(({l,i})=>`<div class="ew-branch">${b(l.title,'lesson|'+i)} ${note(grammarStage(l)+' · '+progress[i].right+'/'+progress[i].total+(progress[i].weak?' · Có lỗi cần ôn':''))}${line(b('Đối chiếu','diff|'+i)+b('Phân tích ví dụ','parse|'+l.coreFormulas[0].exampleEn))}</div>`).join(''))}</article>`;
  const select=el<HTMLSelectElement>('category');
  select.onchange=()=>{chosenGroup=select.value;scale=Math.max(1,scale);curriculum(pane);};
  pane.querySelectorAll<HTMLButtonElement>('[data-ew^="zoom|"]').forEach((button,i)=>button.onclick=()=>{scale=i;curriculum(pane);});
  pane.querySelectorAll<HTMLButtonElement>('[data-ew^="group|"]').forEach(button=>button.onclick=()=>{
    chosenGroup=button.dataset.ew!.split('|')[1];scale=Math.min(2,scale+1);curriculum(pane);
  });
}
let chosenGroup='tenses',scale=0;
async function graph(){
  const ticket=++seq;
  const term=/^[a-z][a-z'-]{0,44}$/.test(selected)?selected:'learn';
  const d=network?{} as Awaited<ReturnType<WorkshopHost['entry']>>:await host.entry(term);
  if(ticket!==seq)return;
  const tabs=['Từ liên quan','Nguồn gốc','Âm & chữ','Cá nhân','Ngữ pháp'];
  body().innerHTML=header('Mạng kiến thức','Chọn một nút để đi sâu. Dùng bản đồ bài học để xem kiến thức tiên quyết.')+line(tabs.map((s,i)=>b(s,'net|'+i,network===i)).join('')+b('Bản đồ bài','section|0'))+'<section id="ew-graph"></section>';
  body().querySelectorAll<HTMLButtonElement>('[data-ew^="net|"]').forEach((t,i)=>t.onclick=()=>{network=i;host.section(11);});
  const pane=el('graph');
  function branch(name:string,rows:string[],cmd='word'){
    return `<section class="ew-branch"><b>${e(name)}</b>${line(rows.map(v=>b(v,cmd+'|'+v)).join(''))}</section>`;
  }
  if(network===4)return curriculum(pane);
  if(!network){
    pane.innerHTML=`<form id="ew-follow" class="el-line"><input aria-label="Từ trung tâm" id="ew-center" maxlength="45" pattern="[A-Za-z][A-Za-z'\\-]*" value="${e(term)}" required><button class="el-on">Đổi tâm</button></form>
    <article class="ew-network">${b(term,'word|'+term,true)}${(d.senses||[]).slice(0,6).map(([pos,definition,syn,ant])=>`<div class="ew-branch">${note(pos)}<p>${e(definition)}</p>${syn.length?branch('Gần nghĩa',syn,'node'):''}${ant.length?branch('Trái nghĩa',ant,'node'):''}</div>`).join('')||'<p>Không có nhánh nghĩa. Chọn một từ khác.</p>'}</article>`;
    el('follow').onsubmit=ev=>{ev.preventDefault();selected=el<HTMLInputElement>('center').value.trim().toLowerCase();host.section(11);};
  }else if(network===1){
    pane.innerHTML='<article class="ew-network"><h3>Gốc Latin và Hy Lạp</h3>'+forms.map(([w,desc,leaves])=>branch(w+' · '+desc,[...leaves])).join('')+'</article>';
  }else if(network===2){
    const bySound=new Map<string,Set<string>>();
    for(const [a,x,c,y] of sounds)for(const [word,s] of [[a,x],[c,y]]){const set=bySound.get(s)||new Set<string>();set.add(word);bySound.set(s,set);}
    pane.innerHTML='<article class="ew-network"><h3>Từ theo âm được nhấn mạnh</h3>'+line(b('Nghe đối chiếu','sounds'))+Array.from(bySound,([s,v])=>branch(s,[...v],'listen')).join('')+'</article>';
  }else{
    const latest=new Map<string,Attempt>();
    for(const a of host.recent())if(!latest.has(a.skill+'|'+a.target))latest.set(a.skill+'|'+a.target,a);
    const weak=[...latest.values()].filter(a=>!a.ok);
    const status=lessonResults(host.recent());
    const focus=lessons.map((l,i)=>({l,i})).filter(({i})=>status[i].weak||status[i].scheduled);
    const practice=focus.map(({l,i})=>b(l.title+' · '+status[i].right+'/'+status[i].total,'lesson|'+i)).join('');
    pane.innerHTML='<article class="ew-network"><h3>'+weak.length+' điểm cần ôn</h3>'+line(practice||note('Các bài có lỗi hoặc được lên lịch ôn sẽ hiện ở đây.'))+[...new Set(weak.map(a=>a.skill))].map(s=>`<div class="ew-branch"><b>${e(s)}</b>${weak.filter(a=>a.skill===s).slice(0,4).map(a=>'<p>'+e(a.target)+'</p>').join('')}</div>`).join('')+line(b('Mở lịch ôn','review',true)+b('Kiểm tra đầu vào','section|12'))+'</article>';
    pane.querySelector<HTMLButtonElement>('[data-ew="review"]')!.onclick=()=>host.go('insights');
  }
}

let test:Result[]=[],current=-1,exam=false,finished=false,deadline=0;
function action(name:string,fn:()=>void){
  const t=body().querySelector<HTMLButtonElement>('[data-ew="'+name+'"]');
  if(t)t.onclick=fn;
}
function record(skill:string,target:string,answer:string,ok:boolean){
  host.record({day:host.day(),skill,target,answer,ok});
  if(ok)host.award();
}
function startTest(timed:boolean){
  exam=timed;finished=false;test=[];current=nextCheck([]);deadline=timed?Date.now()+480000:0;diagnose();
}
function endTest(){
  if(finished)return;
  finished=true;window.clearInterval(timer);
  const scores=profile(test),weak=scores.filter(v=>v.total>v.correct).sort((a,b)=>a.correct/a.total-b.correct/b.total)[0];
  const score=test.filter(r=>r.correct).length;
  const description=exam?'Thi thử':'Đầu vào';
  const summary=host.day()+' · '+description+' · '+score+'/'+test.length+' đúng';
  if(test.length)store('last',summary);
  body().innerHTML=header('Kết quả luyện tập',summary)+
    '<div class="el-tiles">'+scores.map(v=>`<article><small>${v.area} · ${v.correct}/${v.total}</small><h3>${v.total>=3?'Luyện ở '+bands[v.level]:'Cần thêm câu trả lời'}</h3><progress value="${v.correct}" max="${v.total||1}"></progress></article>`).join('')+'</div>'+
    `<article><b>${weak?'Ưu tiên '+weak.area.toLowerCase():test.length?'Bạn đã trả lời đúng các câu đã làm':'Chưa có dữ liệu'}</b><p>Chỉ gợi ý độ khó dựa trên mẫu câu vừa làm. Nói và viết cần bài riêng. Điểm này không quy đổi sang chứng chỉ.</p>
    ${line(b('Luyện theo kết quả','recommend',true)+b('Kiểm tra lại','test')+b('Luyện nói','mode|0')+b('Luyện viết','mode|2'))}</article>
    ${test.filter(r=>!r.correct).map(r=>{const item=assessment[r.index];return `<article>${note(areas[item.area])}<h3>${e(item.prompt)}</h3><p>${e(item.context)}</p><b>${e(item.options[item.answer])}</b><p>${e(item.why)}</p>${item.lesson?b('Mở bài','lesson|'+lessons.findIndex(l=>l.id===item.lesson)):''}</article>`;}).join('')}`;
  action('test',()=>startTest(exam));
  action('recommend',()=>{
    const wrong=test.find(r=>!r.correct&&assessment[r.index].lesson&&areas[assessment[r.index].area]===weak?.area);
    if(wrong)host.lesson(lessons.findIndex(l=>l.id===assessment[wrong.index].lesson));
    else if(weak?.area==='Nghe'){useWorkshopText('',1);host.section(13);}
    else if(weak?.area==='Đọc hiểu')host.section(3);
    else host.section(10);
  });
}
function diagnose(){
  window.clearInterval(timer);
  if(finished||!test.length&&current<0&&!deadline){
    body().innerHTML=header('Đánh giá đầu vào','12 câu thích ứng · khoảng 5 phút')+
    `<article><h3>Chọn độ khó phù hợp cho buổi học</h3><p>Ngữ pháp, từ vựng, đọc và nghe được kiểm tra luân phiên. Câu tiếp theo trong cùng kỹ năng thay đổi theo câu trả lời trước.</p>${note('Bật âm thanh để làm phần nghe. Mẫu nghe dùng giọng đọc được chọn trên máy.')}
    ${line(b('Bắt đầu 12 câu','test',true)+b('Thi thử 8 phút','timed'))}<p>${e(get('last','Chưa có lượt hoàn thành.'))}</p></article>`;
    action('test',()=>{startTest(false);});action('timed',()=>startTest(true));return;
  }
  if(test.length>=12||deadline&&deadline<=Date.now())return endTest();
  if(current<0)current=nextCheck(test);
  if(current<0)return endTest();
  const index=current,item=assessment[index],order=item.options.map((_,i)=>i);
  for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
  body().innerHTML=header(exam?'Thi thử tổng hợp':'Đánh giá thích ứng','Câu '+(test.length+1)+' / 12 · '+areas[item.area])+
  `<article><div class="el-line"><progress max="12" value="${test.length}"></progress><b id="ew-time"></b></div>
  ${item.area===3?line(listen(item.context)):`<p>${e(item.context)}</p>`}
  <h3>${e(item.prompt)}</h3><div class="ew-options">${order.map(i=>b(item.options[i],'response|'+i)).join('')}</div>
  <div class="ea-answer" id="ew-mark"></div>${line(b('Dừng và xem kết quả','finish'))}</article>`;
  action('finish',endTest);
  if(deadline){
    const tick=()=>{const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));if(!left)return endTest();
      el('time').textContent=Math.floor(left/60)+' phút '+String(left%60).padStart(2,'0')+' giây';};
    timer=window.setInterval(tick,500);tick();
  }
  const buttons=body().querySelectorAll<HTMLButtonElement>('[data-ew^="response|"]');
  buttons.forEach((t,i)=>t.onclick=()=>{
    if(deadline&&deadline<=Date.now())return endTest();
    const ok=order[i]===item.answer;
    test.push({index,correct:ok});
    if(item.lesson)record('Ngữ pháp',item.prompt,item.options[item.answer],ok);
    else record('Đầu vào',item.prompt,item.options[item.answer],ok);
    current=-1;
    if(exam)return diagnose();
    buttons.forEach((v,j)=>{v.disabled=true;if(order[j]===item.answer)v.classList.add('ew-right');});
    el('mark').innerHTML=`<b>${ok?'Chính xác':'Đáp án · '+e(item.options[item.answer])}</b><p>${e(item.context)}</p>${e(item.why)}${line(b(test.length===12?'Xem kết quả':'Câu tiếp','next',true))}`;
    action('next',diagnose);
  });
}
export function retryCheck(target:string){
  const index=assessment.findIndex(c=>c.prompt===target);
  if(index>=0){finished=false;test=[];current=index;deadline=0;exam=false;}
}
function pocket(){
  document.getElementById('english-coach-modal')?.classList.add('ew-pocket');
  body().innerHTML=header('Tra nhanh trên desktop','Windows · chọn văn bản rồi nhấn Ctrl + Shift + F8')+
  `<article>${promptBox('Dán văn bản hoặc nhập từ cần tra…',selectionDraft)}
    ${line(b('Dán từ clipboard','paste')+b('Nghe','play')+b('Tra từ','lookup')+b('Phân tích câu','parseText',true))}
    ${line(b('Dịch với AI','translate')+b('Sửa với AI','correct')+b('Lưu từ','save')+b('Luyện câu','drill'))}
    <div id="ew-local"></div><div class="ea-answer" id="ew-out"></div>
    ${note('Tra từ và phân tích cơ bản chạy tại máy. Các nút AI và giọng đọc trực tuyến có thể gửi văn bản đến dịch vụ đã chọn.')}
    ${line(b('Xóa đoạn này','wipe')+b('Về bản đồ','section|0'))}</article>`;
  const input=el<HTMLTextAreaElement>('input'),out=el('out');
  const word=()=>input.value.trim().toLowerCase();
  input.maxLength=2000;input.focus();
  async function preview(){
    out.textContent='';out.dataset.request='';const w=word();selectionDraft=input.value;
    el('local').textContent='';
    if(!/^[a-z'-]{1,45}$/.test(w))return;
    const d=await host.entry(w).catch(()=>null);
    if(input.isConnected&&w===word()&&d)el('local').textContent=d.local?.[2]||d.senses?.[0]?.[1]||'';
  }
  input.oninput=()=>void preview();void preview();
  action('paste',async()=>{
    try{input.value=(await invoke<string>('get_clipboard_text')).slice(0,2000);await preview();}
    catch{out.textContent='Dùng Ctrl + V để dán vào ô nhập.';}
  });
  action('wipe',()=>{input.value='';selectionDraft='';void preview();});
  action('play',()=>host.say(input.value,false));
  action('lookup',()=>{if(word()&&word().length<=90)host.word(word());else out.textContent='Chọn từ hoặc cụm ngắn tối đa 90 ký tự.';});
  action('parseText',()=>{if(word())host.sentence(input.value);});
  action('drill',()=>{if(word()){useWorkshopText(input.value,1);host.section(13);}});
  action('save',async()=>{
    if(!/^[a-z'-]{1,45}$/.test(word())){out.textContent='Hãy chọn một từ đơn để lưu vào sổ.';return;}
    const w=word();const ok=await host.saveWord(w).catch(()=>false);
    if(input.isConnected&&w===word())out.textContent=ok?'Đã lưu vào sổ từ.':'Chưa tìm thấy thẻ ngoại tuyến hoặc chưa ghi được sổ từ.';
  });
  action('translate',()=>void ask(out,input.value,'Dịch sang tiếng Việt theo ba cách, sát nghĩa, tự nhiên và theo tình huống. Giải thích sự khác nhau.'));
  action('correct',()=>void ask(out,input.value,'Sửa từng lỗi nếu có. Giải thích bằng tiếng Việt và viết lại theo văn phong thân mật, trung tính, trang trọng.'));
}

const topics=['Should public transport be free?','Should remote work become the default?','Can technology make learning less social?','Should cities limit private cars?','Are grades necessary for learning?'];
const openings=['On the last train home, I found a letter addressed to me.','The door opened, but the room had disappeared.','Every morning at six, the same stranger waved from the bridge.','There was one extra ticket in my pocket.'];
const rubric='Nhận xét bằng tiếng Việt theo 4 tiêu chí, mỗi tiêu chí nêu điểm tốt, dẫn chứng và một cách sửa cụ thể nếu cần: đúng yêu cầu, mạch lạc, từ vựng, ngữ pháp. Viết một bản tự nhiên giữ nguyên ý. Không quy đổi điểm thi.';
function voiceControls(){
  const accents=[['auto','Tự động'],['en-US','Mỹ'],['en-GB','Anh'],['en-AU','Úc']];
  const rate=get('rate','1'),accent=get('accent','auto');
  return line(`<label>Giọng <select id="ew-accent">${accents.map(([k,name])=>`<option value="${k}" ${accent===k?'selected':''}>${name}</option>`).join('')}</select></label>
    <label>Tốc độ <select id="ew-rate">${['0.65','0.8','1','1.15','1.3'].map(k=>`<option value="${k}" ${k===rate?'selected':''}>${k}×</option>`).join('')}</select></label><small id="ew-voice"></small>`);
}
async function train(){
  const ticket=++seq,i=selectedPractice,n=taskIndex;
  if(!practiceText)store('task.'+i,String(n));
  const rows=await host.data<string[][]>(i===7?'starters':'extracts');
  if(ticket!==seq)return;
  const seed=i===9?Math.floor(Date.now()/86400000):0;
  const [en,vi,origin,translation]=rows[(n+seed)%rows.length];
  const mistakes=lessons.flatMap(l=>l.commonMistakes);
  const mistake=mistakes[n%mistakes.length];
  const english=practiceText||en;
  const prompts=[english,'',english,mistake.wrong,n%2?en:vi,topics[n%topics.length],openings[n%openings.length],en,'12 câu · 8 phút',english];
  const hints=['Nghe từng cụm, đọc đuổi rồi ghi âm ở phòng nói.','Nghe và gõ lại. Màu đánh dấu từ thiếu, sai hoặc thừa.','Giữ ý gốc và diễn đạt lại bằng từ hoặc cấu trúc khác.','Tìm lỗi, sửa và so sánh với lời giải.','Dịch sang tiếng '+(n%2?'Việt':'Anh')+'. Có thể có nhiều đáp án đúng.','Nêu quan điểm và một dẫn chứng. Bảo vệ ý kiến qua từng lượt.','Viết tiếp 2–3 câu mỗi lượt, giữ nhất quán nhân vật và thời gian.','Đọc câu hỏi. Thử trả lời trong 20 giây.','Ngữ pháp, từ vựng, đọc và nghe. Bài tự luyện, không quy đổi điểm thi.','Read the passage, repeat it aloud, then write a new ending.'];
  const text=prompts[i],source=!practiceText&&[0,1,2,4,7,9].includes(i)?note('Tatoeba · '+origin+' / '+translation+' · CC BY 2.0 FR'):'';
  const talk=i===5||i===6,daily=i===9;
  const form=`<article><h3>${daily?'Your version':'Bài làm'}</h3><div id="ew-thread"></div>${promptBox(daily?'What happens next?':'Nhập câu trả lời…')}
    <small id="ew-count"></small>${line((i===1||i===3||i===4?b('Đối chiếu','check',true):'')+
    (i===1?'':b(talk?'Tiếp lượt với AI':daily?'Get feedback with AI':'Nhận xét với AI','coach',i!==3&&i!==4))+
    (i===7?b('Bắt đầu 20 giây','start')+'<b id="ew-clock"></b>':'')+b(daily?'Listen':'Nghe bài làm','read'))}
    <div id="ew-answer"></div><div class="ea-answer" id="ew-out"></div></article>`;
  body().innerHTML=`<div class="ew-heading"><h2>${modes[i]}</h2><select id="ew-mode" aria-label="Chế độ luyện">${modes.map((v,j)=>`<option value="${j}" ${i===j?'selected':''}>${j+1} · ${v}</option>`).join('')}</select></div>
    ${voiceControls()}
    <div class="ew-split"><article><small>${daily?'TODAY’S READING':i===8?'THI THỬ':'BÀI '+(n+1)}</small>
    <h3>${e(text)}</h3><p>${hints[i]}</p>${source}
    ${i===0?line(english.match(/[^,;.!?]+[,;.!?]*/g)?.filter(w=>w.trim()).map(w=>b(w,'slow|'+w)).join('')||''):''}
    ${line(i===8?b('Bắt đầu thi','exam',true):(daily?b('Listen','listen|'+english)+b('Shadow','mic'):i===1?listen(english):i===3||i===4&&!(n%2)?'':listen(text))+(i===0?b('Luyện nói với mic','mic',true):'')+(i===1||i===3||i===4||daily?'':b('Cấu trúc','parse|'+text)))}
    ${i===8?'':line(b(daily?'Next passage':'Bài tiếp','advance'))}</article>
    ${i===0||i===8?'':form}</div>`;
  const accent=el<HTMLSelectElement>('accent'),rate=el<HTMLSelectElement>('rate');
  function status(){
    const installed=window.speechSynthesis?.getVoices().some(v=>v.lang.toLowerCase()===accent.value.toLowerCase());
    el('voice').textContent=accent.value!=='auto'&&!installed?'Máy chưa báo có giọng này. Sẽ dùng giọng dự phòng.':'';
  }
  accent.onchange=()=>{store('accent',accent.value);status();};status();
  rate.onchange=()=>store('rate',rate.value);
  const select=el<HTMLSelectElement>('mode');
  select.onchange=()=>{
    useWorkshopText('',Number(select.value));
    const last=Number(get('task.'+selectedPractice,'0'));
    taskIndex=Number.isSafeInteger(last)&&last>=0&&last<10000000?last:0;
    host.section(13);
  };
  action('advance',()=>{taskIndex++;practiceText='';host.section(13);});
  action('exam',()=>{exam=true;finished=false;test=[];current=nextCheck([]);deadline=Date.now()+480000;host.section(12);});
  action('mic',()=>host.speak(english,'Listen once, then repeat with the same stress and rhythm.'));
  if(i===0||i===8)return;
  const input=el<HTMLTextAreaElement>('input'),out=el('out'),answer=el('answer');
  if(i===1&&practiceText)input.maxLength=3000;
  const value=()=>input.value.trim();
  const thread:string[]=[];
  input.oninput=()=>{
    el('count').textContent=(value()?value().split(/\s+/).length:0)+(daily?' words':' từ');
    answer.textContent='';out.textContent='';
  };
  action('read',()=>{if(value())host.say(value(),false);});
  action('start',()=>{
    window.clearInterval(timer);
    input.focus();
    const until=Date.now()+20000;
    const tick=()=>{
      const remaining=Math.max(0,Math.ceil((until-Date.now())/1000));
      el('clock').textContent=remaining?remaining+' giây':'Hết giờ · '+(value()?value().split(/\s+/).length:0)+' từ';
      if(!remaining)window.clearInterval(timer);
    };
    timer=window.setInterval(tick,250);tick();
  });
  let lastScore=-1;
  action('check',()=>{
    if(!value()){answer.textContent='Nhập bài làm trước khi đối chiếu.';return;}
    const target=i===1?english:i===3?mistake.right:n%2?vi:en;
    const alignment=alignTranscript(target,value());
    if(i===1){
      if(alignment.invalid){answer.textContent='Chọn một đoạn ngắn hơn để so khớp.';return;}
      const {tokens,pct,extra}=alignment;
      // Lưu mã bài công khai, không lưu nội dung do người dùng bôi đen hoặc tự gõ.
      if(!practiceText&&lastScore!==100&&lastScore!==pct){
        record('Chính tả', 'Bài nghe · '+(n%rows.length+1), english, pct===100);
        lastScore=pct;
      }
      answer.innerHTML=`<h3>Khớp ${pct}%</h3>${tokens.map(t=>`<span class="ew-${t.status}">${t.heard?'<s>'+e(t.heard)+'</s> ':''}${e(t.word)}</span>`).join(' ')}<p>${extra.length?'Thừa · '+e(extra.join(' ')):''}</p>`;
    }else answer.innerHTML='<b>'+(target.toLowerCase()===value().toLowerCase()?'Khớp mẫu':'Một đáp án tham khảo')+'</b>'+(i===3?'<p>'+e(mistake.reason)+'</p>':'');
    answer.innerHTML+='<p>'+e(target)+'</p>'+line(b('Phân tích câu','parse|'+(i===4?en:target))+listen(i===4?en:target));
  });
  const coach=body().querySelector<HTMLButtonElement>('[data-ew="coach"]');
  if(coach)coach.onclick=async()=>{
    if(!value())return void (out.textContent='Hãy nhập bài làm trước.');
    const draft=value();
    const purpose=i===5?'Respond in English. Give one brief counterargument and ask a follow-up question. Correct one language error if present.':i===6?'Continue the story in English with one sentence. Give one language tip.':i===4?'Đưa bản dịch sát nghĩa, tự nhiên, và theo văn phong trang trọng. Giải thích lựa chọn từ so với bài làm.':daily?'Respond only in English. Give specific feedback on clarity, grammar and word choice.':rubric;
    coach.disabled=true;
    try{
      const reply=await host.analyse(JSON.stringify({task:hints[i],prompt:text,history:thread.slice(-6),response:draft}),purpose);
      if(!input.isConnected||!talk&&value()!==draft)return;
      if(talk){
        thread.push(draft,reply);
        el('thread').innerHTML=thread.slice(-6).map((row,j)=>'<p><b>'+(j%2?'AI':'Bạn')+'</b> · '+e(row)+'</p>').join('');
        if(value()===draft){input.value='';el('count').textContent='';}
        out.textContent='';
      }else out.textContent=reply;
    }catch{out.textContent='Chưa kết nối được AI. Hãy kiểm tra cấu hình và thử lại.';}
    finally{coach.disabled=false;}
  };
}
