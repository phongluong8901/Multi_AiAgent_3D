import { ENGLISH_GRAMMAR_LESSONS as lessons,GRAMMAR_CATEGORIES as groups,type GrammarLessonItem as Lesson } from './index';
import { activities, card, localFeedback, plain, reviewLabel, samples, timeline } from './grammarEngine';
import { models, furtherPairs, tenseNames, tenseSample } from './grammarDepth';
import { comparisons } from './usageContrasts';
import { inspectSentence } from '../englishSentence';
import { subjects,actions,frames,compose,parseTimeline } from '../englishTimeline';
import { lessonResults,pathTo } from '../englishProgress';
import type { Attempt } from '../englishReview';

export type AcademyHost={
  say:(s:string)=>void;
  parse:(s:string)=>void;
  grade:(task:string,answer:string)=>Promise<string>;
  log:(skill:string,prompt:string,ok:boolean,answer:string)=>void;
  history:()=>Attempt[];
  map:()=>void;
  book:(id:string)=>void;
};
const e=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const button=(text:string,name:string,on=false)=>`<button type="button" data-ga="${e(name)}" class="${on?'ga-on':''}">${e(text)}</button>`;
const row=(html:string)=>'<div class="ga-row">'+html+'</div>';
const choices=(id:string,label:string,items:string[],n:number)=>`<label>${label}<select id="ga-${id}">${items.map((s,i)=>`<option value="${i}" ${i===n?'selected':''}>${e(s)}</option>`).join('')}</select></label>`;
const mark=(s:string,k:string)=>k?e(s).replace(e(k),()=>'<mark>'+e(k)+'</mark>'):e(s);
const byId=(id:string)=>lessons.find(l=>l.id===id);
const get=<T extends HTMLElement=HTMLElement>(key:string)=>document.getElementById('ga-'+key) as T;
function bind(key:string,fn:()=>void){const t=root().querySelector<HTMLButtonElement>('[data-ga="'+key+'"]');if(t)t.onclick=fn;}
const root=()=>document.getElementById('eng-gr-academy')!;
function remember(k:string,v:string){try{localStorage.setItem('english.grammar.'+k,v);}catch{/* Phiên riêng tư */}}
function recall(k:string){try{return localStorage.getItem('english.grammar.'+k)||'';}catch{return '';}}
let lesson=byId(recall('lesson'))||byId('time-4')!,host:AcademyHost;
let page=0,index=0,mode=0,pair=0,time=4,person=1,verb=0,form=0;
let draft='',fixText="She don't likes coffee.",compact=recall('compact')==='true',focus=false;
let conceal=recall('hide')!=='false',customObject='',customText='';
const latest=new Map<string,string>();
function choose(l:Lesson){
  customObject='';customText='';lesson=l;page=0;pair=0;draft='';mode=0;index=0;
  const cursor=recall('cursor.'+l.id).split('/').map(Number);
  if(Number.isInteger(cursor[0])&&activities[cursor[0]])mode=cursor[0];
  if(Number.isInteger(cursor[1])&&cursor[1]>=0&&cursor[1]<samples(l).length)index=cursor[1];
  if(l.id.startsWith('time-')||l.id.startsWith('passive-'))time=Number(l.id.split('-')[1]);
  remember('lesson',l.id);
}
choose(lesson);
export function prepareAcademy(id:string,task?:string){
  const item=byId(id);
  if(item)choose(item);
  if(task){
    const match=lessons.find(l=>task.startsWith(l.title+' · '));
    if(!match)return;
    choose(match);
    const parts=task.slice(match.title.length+3).split(' · ');
    const i=activities.indexOf(parts[0]),n=Number(parts[1])-1;
    if(i>=0&&Number.isInteger(n)&&n>=0&&n<samples(match).length){mode=i;index=n;}
  }
}
function drawTree(){
  const filter=get<HTMLInputElement>('search').value.toLowerCase().trim();
  const level=get<HTMLSelectElement>('level').value;
  const status=lessonResults(host.history());
  const normal=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').toLowerCase();
  const matches=lessons.map((l,i)=>({l,i})).filter(({l})=>(!level||level===l.level)&&(!filter||normal([l.title,l.subtitle,...l.coreFormulas.map(f=>f.structure+' '+f.exampleEn)].join(' ')).includes(normal(filter))));
  get('tree').innerHTML=groups.map(g=>{
    const list=matches.filter(({l})=>l.category===g.id);
    if(!list.length)return '';
    return `<details ${filter||g.id===lesson.category?'open':''}><summary>${e(g.label)} <small>${list.length}</small></summary>${list.map(({l,i})=>{
      const result=status[i],extra=result.weak?' · Cần ôn':result.tried?' · '+result.right+'/'+result.total:'';
      return `<button type="button" data-pick="${e(l.id)}" aria-current="${l.id===lesson.id}">${e(l.title)}<small>${l.level}${extra}</small></button>`;
    }).join('')}</details>`;
  }).join('')||'<p>Không có mục khớp.</p>';
  get('tree').querySelectorAll<HTMLButtonElement>('[data-pick]').forEach(t=>t.onclick=()=>{
    choose(byId(t.dataset.pick!)!);drawTree();draw();
    get('stage').scrollTop=0;
  });
}
export function renderAcademy(h:AcademyHost){
  host=h;
  root().innerHTML=`<div class="ga-grid"><aside>
    <input type="search" id="ga-search" placeholder="Tìm ${lessons.length} bài, cấu trúc…" aria-label="Tìm bài học">
    <select id="ga-level" aria-label="Độ khó"><option value="">Mọi trình độ</option><option>A1-A2</option><option>B1-B2</option><option>C1-C2</option></select>
    <div id="ga-tree"></div></aside><section id="ga-stage"></section></div>`;
  get('search').oninput=drawTree;get('level').onchange=drawTree;
  drawTree();draw();
}
function draw(){
  root().classList.toggle('ga-compact',compact||focus);
  root().classList.toggle('ga-focus',focus);
  const l=lesson;
  const section=groups.find(g=>g.id===l.category)!;
  get('stage').innerHTML=`<div class="ga-top">${button(compact?'Mở danh mục':'Thu gọn','fold')}<small>${e(section.label)} · ${l.level}</small>${button(focus?'Thoát tập trung':'Tập trung','focus')}</div>
    <h2>${e(l.title)}</h2>
    ${row(['Học và luyện','Đối chiếu','Trục thời gian','Sửa và phân tích'].map((v,i)=>button(v,'view'+i,i===page)).join(''))}
    <div id="ga-main"></div>`;
  bind('fold',()=>{compact=!compact;focus=false;remember('compact',String(compact));draw();});
  bind('focus',()=>{focus=!focus;draw();});
  for(let i=0;i<4;i++)bind('view'+i,()=>{page=i;draw();});
  [study,compare,simulate,debug][page]();
}
function study(){
  const l=lesson,rows=samples(l),s=rows[index],m=models.get(l.id);
  const route=pathTo(l.category).filter(id=>id!==l.category);
  const formula=m?Math.floor(index/m.variants.length):index;
  const pair=comparisons.get(l.id)!;
  get('main').innerHTML=`<div class="ga-split"><article><small>KIẾN THỨC · ${l.coreFormulas.length} MẪU</small>
    ${choices('structure','Cấu trúc',m?m.forms:rows.map(t=>t.structure),formula)}
    ${m&&m.variants.length>1?choices('variant','Ví dụ',m.variants,index%m.variants.length):''}
    <div class="ga-blocks">${s.structure.split('+').map((v,i)=>`<span class="ga-color${i%4}">${e(v)}</span>`).join('')}</div>
    ${button(conceal?'Hiện câu mẫu':'Che câu mẫu','reveal')}<div id="ga-solution" ${conceal?'hidden':''}><h3 lang="en">${mark(s.en,s.focus)}</h3><p>${e(s.vi)}</p></div>
    ${row(button('Nghe','hear')+button('Cây câu','parse')+button('Tra giáo trình','book'))}
    <p>${e(s.why)}</p><details><summary>Điểm dễ nhầm</summary><p>${e(pair.exception)}</p>${l.commonMistakes.slice(0,3).map(f=>`<p><s>${e(f.wrong)}</s><br><strong>${e(f.right)}</strong><br>${e(f.reason)}</p>`).join('')}</details>
    <details><summary>Kiến thức liên quan</summary>${row(route.map(id=>button(groups.find(g=>g.id===id)?.label||id,'route-'+id)).join('')+button('Mở bản đồ','map'))}</details>
    </article><article id="ga-practice"></article></div>`;
  const change=()=>{
    const group=Number(get<HTMLSelectElement>('structure').value);
    index=m?group*m.variants.length+Number(get<HTMLSelectElement>('variant')?.value||0):group;
    draft='';study();
  };
  get('structure').onchange=change;if(get('variant'))get('variant').onchange=change;
  bind('reveal',()=>{
    conceal=!conceal;remember('hide',String(conceal));get('solution').hidden=conceal;
    root().querySelector('[data-ga="reveal"]')!.textContent=conceal?'Hiện câu mẫu':'Che câu mẫu';
  });
  bind('hear',()=>host.say(s.en));bind('parse',()=>{fixText=s.en;page=3;draw();});
  bind('book',()=>host.book(l.id));bind('map',host.map);
  for(const id of route)bind('route-'+id,()=>{const item=lessons.find(v=>v.category===id);if(item){choose(item);drawTree();draw();}});
  practice();
}
function practice(){
  const l=lesson,rows=samples(l),c=card(l,mode,index),label=reviewLabel(l,mode,index);
  remember('cursor.'+l.id,mode+'/'+index);
  const paper=get('practice');
  const options=c.other?[c.s.vi,c.other.vi]:[c.s.vi];
  if(Math.random()>.5)options.reverse();
  const tokens=c.s.en.split(/\s+/);
  const shuffled=tokens.map((word,i)=>({word,i})).reverse();
  paper.innerHTML=`<small>THỰC HÀNH · ${index+1} / ${rows.length}</small>${choices('kind','Dạng bài',activities,mode)}
    <p>${e(c.cue)}</p>${mode===2?row(button('Phát câu','audio',true)):''}
    ${mode===1?row(shuffled.map(({word,i})=>button(word,'tile'+i)).join('')+button('Làm lại','clear')):''}
    ${mode===8?row(options.map((opt,i)=>button(opt,'answer'+i)).join('')):''}
    <textarea id="ga-answer" aria-label="Bài làm" maxlength="2200" rows="3" placeholder="Nhập câu trả lời…" ${mode===8?'readonly':''}>${e(draft)}</textarea>
    ${row(button(c.closed?'Kiểm tra':'Đối chiếu','check',true)+button('Nhận xét AI','grade')+button('Tiếp','next'))}
    <div id="ga-result" role="status"></div>
    <small>${c.closed?'Chấm theo đúng mẫu.':'Câu mở có nhiều cách diễn đạt. Bản mẫu chỉ dùng tham khảo.'} Chỉ gửi bài cho AI khi bấm nhận xét.</small>`;
  const field=get<HTMLTextAreaElement>('answer'),result=get('result');
  let sent=0;
  field.oninput=()=>{draft=field.value;result.textContent='';sent++;};
  get('kind').onchange=()=>{mode=Number(get<HTMLSelectElement>('kind').value);draft='';practice();};
  bind('audio',()=>host.say(c.s.en));
  bind('next',()=>{index=(index+1)%rows.length;draft='';study();});
  bind('clear',()=>{draft='';practice();});
  tokens.forEach((word,i)=>bind('tile'+i,()=>{
    field.value=(field.value+' '+word).trim();draft=field.value;
    paper.querySelector<HTMLButtonElement>('[data-ga="tile'+i+'"]')!.disabled=true;
  }));
  function check(){
    ++sent;
    if(!draft.trim()){result.textContent='Hãy làm bài trước khi kiểm tra.';return;}
    const ok=plain(draft)===plain(c.target);
    if(c.closed&&latest.get(label)!==plain(draft)){
      host.log('Luyện cấu trúc',label,ok,c.target);latest.set(label,plain(draft));
    }
    const example=[6,7,10,11,13,14,15].includes(mode);
    result.innerHTML=`<strong>${ok?'Khớp mẫu':c.closed?'Chưa khớp mẫu':example?'Câu gốc':'Tham khảo'}</strong><p>${e(c.target)}</p>
      <p>${e(c.why)}</p>${!c.closed&&mode!==4&&mode!==9&&mode!==12?'<p>'+e(localFeedback(draft))+'</p>':''}
      ${row(button('Phân tích bài','inspect')+button('Luyện lại','again'))}`;
    bind('inspect',()=>host.parse(mode===4||mode===8?c.s.en:draft));
    bind('again',()=>{draft='';practice();});
  }
  options.forEach((v,i)=>bind('answer'+i,()=>{draft=v;field.value=v;check();}));
  bind('check',check);
  bind('grade',async()=>{
    if(!draft.trim()){field.focus();return;}
    const id=++sent;
    result.textContent='Đang nhận xét…';
    try{const reply=await host.grade(c.cue+' · '+l.title+' · Câu mẫu '+c.s.en,draft);if(sent===id)result.textContent=reply;}
    catch{if(sent===id)result.textContent='Chưa kết nối được AI. Bạn vẫn có thể đối chiếu tại máy.';}
  });
}

function compare(){
  const contrasts=[comparisons.get(lesson.id)!,...furtherPairs.filter(p=>p.id===lesson.id)];
  const p=contrasts[pair];
  const examples=[p.left,p.right];
  get('main').innerHTML=`${choices('pair','Cặp cần phân biệt',contrasts.map(x=>x.left.focus+' / '+x.right.focus),pair)}
    <div class="ga-split">${examples.map((v,i)=>`<article><small>${i?'B':'A'}</small><h3>${mark(v.en,v.focus)}</h3><p>${e(v.vi)}</p>
    ${row(button('Nghe','sound'+i)+button('Phân tích','analyse'+i)+button('Luyện câu','try'+i))}</article>`).join('')}</div>
    <article><h3>Khác nhau ở đâu?</h3><p>${e(p.why)}</p><small>Chú ý</small><p>${e(p.exception)}</p></article>`;
  get('pair').onchange=()=>{pair=Number(get<HTMLSelectElement>('pair').value);compare();};
  examples.forEach((v,i)=>{
    bind('sound'+i,()=>host.say(v.en));bind('analyse'+i,()=>{fixText=v.en;page=3;draw();});
    bind('try'+i,()=>{index=Math.max(0,samples(lesson).findIndex(s=>s.en===v.en));mode=0;draft='';page=0;draw();});
  });
}
function simulate(){
  const s=tenseSample(time,form,person,verb),a=timeline(time),anchor=frames[time];
  if(customObject){
    const c=compose(person,verb,time,form,customObject);
    s.en=c.sentence;s.focus=c.chunks[c.verbIndex];s.vi='Câu tự nhập · '+frames[time][1];
  }
  get('main').innerHTML=`<article><small>MÔ PHỎNG 12 THÌ · CÂU CHỦ ĐỘNG</small>
  <form id="ga-custom" class="ga-row"><input aria-label="Câu đơn" placeholder="She wrote a letter." maxlength="160" value="${e(customText)}"><button>Thử câu của tôi</button></form>
  <small id="ga-custom-note">Câu đơn hiện tại hoặc quá khứ, dùng chủ ngữ và động từ trong danh sách, bỏ trạng từ thời gian.</small>
  <div class="ga-cols">${choices('person','Chủ ngữ',subjects,person)}${choices('verb','Hành động',actions.map((v,i)=>v[0]+' '+(i===verb&&customObject?customObject:v[5])),verb)}
  ${choices('time','Thì',tenseNames,time)}${choices('form','Dạng câu',['Khẳng định','Phủ định','Câu hỏi'],form)}</div>
  <h3>${mark(s.en,s.focus)}</h3><p>${e(s.vi)}</p>
  <div class="ga-axis"><i style="left:${a.start}%;width:${a.finish-a.start}%"></i><b style="left:${a.ref}%"></b></div>
  <input id="ga-range" type="range" aria-label="Mốc quan sát" min="0" max="2" step="1" value="${Math.floor(time/4)}">
  <div class="ga-scale"><span>Quá khứ</span><span>Hiện tại</span><span>Tương lai</span></div>
  <p>${a.description} · <b>${anchor[0]}</b></p><p>${anchor[1]} ${anchor[2]}</p>
  ${row(button('Nghe','listen')+button('Mở bài về thì này','jump')+button('Phân tích câu','inspect'))}</article>`;
  get('custom').onsubmit=ev=>{
    ev.preventDefault();customText=get('custom').querySelector('input')!.value;
    const parsed=parseTimeline(customText);
    if(!parsed){get('custom-note').textContent='Chưa nhận diện. Thử She wrote a letter. hoặc They build houses.';return;}
    person=parsed.si;verb=parsed.ai;time=parsed.time;form=0;customObject=parsed.object;simulate();
  };
  for(const id of ['person','verb','time','form','range']){
    const field=get<HTMLInputElement>(id);
    field.onchange=()=>{
      const n=Number(field.value);
      if(id==='person')person=n;if(id==='verb'){verb=n;customObject='';customText='';}if(id==='time')time=n;if(id==='form')form=n;
      if(id==='range')time=n*4+time%4;
      simulate();get(id).focus({preventScroll:true});
    };
  }
  bind('listen',()=>host.say(s.en));bind('inspect',()=>{fixText=s.en;page=3;draw();});
  bind('jump',()=>{choose(byId('time-'+time)!);drawTree();draw();});
}
function debug(){
  get('main').innerHTML=`<article><small>PHÂN TÍCH TẠI MÁY</small>
    <textarea rows="3" id="ga-input" maxlength="1600" aria-label="Câu cần kiểm tra">${e(fixText)}</textarea>
    ${row(button('Tìm lỗi','check',true)+button('Sơ đồ câu','syntax')+button('Thử câu có lỗi','wrong')+button('Thử câu phức','complex'))}
    <div id="ga-fixes"></div><div id="ga-parse"></div></article>`;
  const field=get<HTMLTextAreaElement>('input');
  async function run(){
    const raw=fixText=field.value.trim();
    const tree=get('parse');
    const {fixes}=inspectSentence(raw);
    const corrected=fixes[fixes.length-1]?.revised||raw;
    get('fixes').innerHTML=fixes.length?fixes.map((f,i)=>`<div class="ga-correction"><b>${i+1} · ${e(f.topic)}</b><p>${e(f.why)}</p>${e(f.revised)}</div>`).join('')+
      row(button('Áp dụng tất cả','use',true)+button('Luyện lỗi này','retry')):'<p>Chưa thấy lỗi theo các quy tắc cục bộ. Phân tích dưới đây là dự đoán.</p>';
    bind('use',()=>{field.value=corrected;void run();});
    bind('retry',()=>{
      const l=byId(fixes.some(f=>f.topic==='Hòa hợp'||f.topic==='Dạng động từ')?'gr-sva-mastery':fixes[0].topic==='Giới từ'?'gr-dependent-prepositions':'gr-tenses-past')!;
      choose(l);mode=5;index=0;drawTree();draw();
    });
    tree.textContent='Đang phân tích…';
    try{
      const {syntaxTree}=await import('../englishSyntax');
      if(!tree.isConnected||field.value.trim()!==raw)return;
      tree.innerHTML='<h3>Thành phần câu sau khi rà soát</h3>'+syntaxTree(corrected).map(node=>
        `<section class="ga-branch"><strong>${e(node.label)}</strong>${node.children.map(child=>`<div class="ga-branch"><small>${e(child.label)}</small>${row(child.words.map(t=>`<span class="ga-token" title="${e(t.title+' · '+t.lemma)}">${e(t.w)}</span>`).join(''))}</div>`).join('')}</section>`).join('');
      if(/\b(not|never|no|n't)\b/i.test(corrected)||corrected.includes("n't")){
        tree.insertAdjacentHTML('beforeend','<p>Phạm vi phủ định · '+(/\bnot all\b/i.test(corrected)?'Not all loại trừ trường hợp tất cả đều đúng.':'Xác định ý bị phủ định. Nếu có all, always hoặc only, hãy đối chiếu cả câu với ngữ cảnh.')+'</p>');
      }
      if(/\bsaw\b.+\bwith\b/i.test(corrected))tree.insertAdjacentHTML('beforeend','<p>Cụm with có thể chỉ công cụ dùng để nhìn hoặc bổ nghĩa cho đối tượng được nhìn. Cần ngữ cảnh để chọn.</p>');
    }catch{tree.textContent='Chưa tải được mô hình từ loại.';}
  }
  field.oninput=()=>{fixText=field.value;get('fixes').textContent='';get('parse').textContent='';};
  bind('check',()=>void run());bind('syntax',()=>host.parse(field.value));
  bind('wrong',()=>{field.value="She don't likes coffee.";void run();});
  bind('complex',()=>{field.value='If I had known, I would have called you.';void run();});
  void run();
}
