import {deepList,trackNames} from './deepStudy';
import { acceptedSentences,alternatives,checkAnswer,gradeBlank,gradeRewrite } from './grammarAnswers';
import { ENGLISH_GRAMMAR_LESSONS as lessons,GRAMMAR_CATEGORIES as groups,type GrammarLessonItem as Lesson } from './index';
import { profileByRef,profileCards,profileNotes,profileLabel,selectProfile } from './egpIndex';
import { examples,inventory,transformations,profileTopics } from './grammarCoverage';
import { levels } from './grammarExpansion';
import { stage, atLevel, families, normalizeSearch } from './grammarCatalog';
import { support, activities, card, localFeedback, plain, reviewLabel, samples, timeline } from './grammarEngine';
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
  const ref=Number(/^EGP (\d+) ·/.exec(task||'')?.[1]);
  if(profileByRef.has(ref)){openProfile(ref);return;}
  const item=byId(id);
  if(item)choose(item);
  if(task){
    const match=lessons.filter(l=>task.startsWith(l.title+' · ')).sort((a,b)=>b.title.length-a.title.length)[0];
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
  const term=normalizeSearch(filter);
  const matches=lessons.map((l,i)=>({l,i})).filter(({l})=>visible(l,term,level));
  if(page===4&&get('main'))drawCatalog();
  get('tree').innerHTML=groups.map(g=>{
    const list=matches.filter(({l})=>l.category===g.id);
    if(!list.length)return '';
    return `<details ${filter||g.id===lesson.category?'open':''}><summary>${e(g.label)} <small>${list.length}</small></summary>${list.map(({l,i})=>{
      const result=status[i],extra=result.weak?' · Cần ôn':result.tried||result.practice?' · '+(result.right+result.practiceRight)+'/'+(result.total+result.practice):'';
      return `<button type="button" data-pick="${e(l.id)}" aria-current="${l.id===lesson.id}">${e(l.title)}<small>${stage(l)}${extra}</small></button>`;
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
    <select id="ga-level" aria-label="Độ khó"><option value="">Mọi trình độ</option>${levels.map(level=>'<option>'+level+'</option>').join('')}<option>A1-A2</option><option>B1-B2</option><option>C1-C2</option></select>
    <div id="ga-tree"></div></aside><section id="ga-stage"></section></div>`;
  get('search').oninput=drawTree;get('level').onchange=drawTree;
  drawTree();draw();
}
function draw(){
  root().classList.toggle('ga-profile',page===5||page===6);
  root().classList.toggle('ga-compact',compact||focus);
  root().classList.toggle('ga-focus',focus);
  const l=lesson;
  const section=groups.find(g=>g.id===l.category)!;
  get('stage').innerHTML=`<div class="ga-top">${button(compact?'Mở danh mục':'Thu gọn','fold')}<small>${page===6?'10 chuyên đề · A1–C2':page===5?'English Grammar Profile':page===4?'Giáo trình · A1–C2':e(section.label)+' · '+stage(l)}</small>${button(focus?'Thoát tập trung':'Tập trung','focus')}</div>
    <h2>${page===6?'Ngữ pháp chuyên sâu':page===5?'Luyện theo mã EGP':page===4?'Kho công thức':e(l.title)}</h2>
    ${row(['Học và luyện','Đối chiếu','Trục thời gian','Sửa và phân tích','Kho công thức','EGP','Chuyên sâu'].map((v,i)=>button(v,'view'+i,i===page)).join(''))}
    <div id="ga-main"></div>`;
  bind('fold',()=>{compact=!compact;focus=false;remember('compact',String(compact));draw();});
  bind('focus',()=>{focus=!focus;draw();});
  for(let i=0;i<7;i++)bind('view'+i,()=>{
    if(i===6&&page!==6)track=deepList.find(d=>d.id===l.id)?.track??track;
    if(i===4&&page!==4){
      selectedLesson=l.id;selectedRow=Math.floor(index/(models.get(l.id)?.variants.length||1));
      familyKey=catalog.find(g=>g.items.some(t=>t.lesson===l&&t.row===selectedRow))?.key||'';
    }
    if(i===1&&page===0)pair=support(l,index).pairNumber;
    if(i===2&&page===0&&l.id.startsWith('time-')){
      const width=models.get(l.id)!.variants.length;
      time=Number(l.id.slice(5));form=Math.floor(index/width);verb=index%width;person=1;
      customText='';customObject='';
    }
    page=i;draw();
  });
  [study,compare,simulate,debug,drawCatalog,drawProfile,drawTracks][page]();
}
const catalog=families(lessons);
let familyKey='',selectedLesson='',selectedRow=0;
const indexText=new Map(lessons.map(l=>[l,normalizeSearch([l.title,trackNames[deepList.find(d=>d.id===l.id)?.track??-1]||'',l.subtitle,...l.coreFormulas.map(f=>f.structure+' '+f.exampleEn)].join(' '))]));
function visible(l:Lesson,filter:string,level:string){
  return atLevel(l,level)&&(!filter||indexText.get(l)!.includes(filter));
}
function drawCatalog(){
  const level=get<HTMLSelectElement>('level').value;
  const filter=normalizeSearch(get<HTMLInputElement>('search').value);
  const list=catalog.map(g=>({...g,items:g.items.filter(({lesson})=>
    visible(lesson,normalizeSearch(g.title).includes(filter)?'':filter,level))})).filter(g=>g.items.length);
  const main=get('main');
  if(!list.length){
    main.innerHTML='<p>Không có công thức khớp. Hãy đổi cấp hoặc từ khóa.</p>'+button('Xóa bộ lọc','reset');
    bind('reset',()=>{get<HTMLInputElement>('search').value='';get<HTMLSelectElement>('level').value='';drawTree();});
    return;
  }
  const group=list.find(g=>g.key===familyKey)??list[0];
  const contexts=[...new Set(group.items.map(i=>i.lesson))];
  const item=contexts.find(l=>l.id===selectedLesson)??contexts[0];
  const forms=group.items.filter(i=>i.lesson===item);
  const ref=forms.find(i=>i.row===selectedRow)??forms[0];
  const n=ref.row*(models.get(item.id)?.variants.length||1);
  const sample=samples(item)[n],{companion,comparison}=support(item,n);
  main.innerHTML=`<div class="ga-split"><article>
    <small>${list.length} NHÓM · ${list.reduce((sum,g)=>sum+g.items.length,0)} MẪU</small>
    ${choices('family','Nhóm công thức',list.map(g=>g.title+' · '+g.items.length),list.indexOf(group))}
    ${choices('context','Bài và ngữ cảnh',contexts.map(l=>stage(l)+' · '+l.title),contexts.indexOf(item))}
    ${choices('form','Biến thể',forms.map(t=>item.coreFormulas[t.row].label),forms.indexOf(ref))}
    <p>${e(sample.structure)}</p>
    ${row(button('Luyện mẫu này','train',true)+button('Nghe câu','listen'))}
    </article><article><small>${stage(item)} · ĐỐI CHIẾU</small>
    <h3 lang="en">${mark(sample.en,sample.focus)}</h3><p>${e(sample.vi)}</p>
    <h3 lang="en">${mark(companion.en,companion.focus)}</h3><p>${e(companion.vi)}</p>
    <p>${e(sample.why)}</p>${sample.why===comparison.why?'':'<p>'+e(comparison.why)+'</p>'}
    <details><summary>Ngoại lệ và lưu ý</summary><p>${e(comparison.exception)}</p></details></article></div>`;
  const pick=(id:string)=>Number(get<HTMLSelectElement>(id).value);
  get('family').onchange=()=>{familyKey=list[pick('family')].key;selectedLesson='';selectedRow=0;drawCatalog();};
  get('context').onchange=()=>{familyKey=group.key;selectedLesson=contexts[pick('context')].id;selectedRow=0;drawCatalog();};
  get('form').onchange=()=>{familyKey=group.key;selectedLesson=item.id;selectedRow=forms[pick('form')].row;drawCatalog();};
  bind('listen',()=>host.say(sample.en));
  bind('train',()=>{choose(item);index=n;mode=0;drawTree();draw();get('stage').scrollTop=0;});
}
let track=0;
const trackGuides=[
  'So sánh mức độ, thái độ và điều người nói ngầm cam kết.',
  'Thử một tình huống khiến quy tắc quen thuộc cần thay đổi.',
  'Xác định ai làm gì và thành phần nào bổ nghĩa cho ai.',
  'Đọc bối cảnh trước khi quyết định đó là yêu cầu, phê bình hay lời mời.',
  'Theo dõi đối tượng được nhắc lại và quan hệ giữa các câu.',
  'Đối chiếu cách dùng ở Anh và Mỹ. Các biến thể có thể cùng đúng.',
  'Viết chính xác về dữ liệu, tác nhân và mức độ chắc chắn của kết luận.',
  'Nhận diện lỗi chuyển từng chữ từ tiếng Việt sang tiếng Anh.',
  'Đổi cấu trúc nhưng giữ tác nhân, thời điểm, số lượng và nghĩa phủ định.',
  'Kiểm tra điều câu nói thực sự kéo theo và điều người nghe tự suy ra.'
];
function drawTracks(){
  const list=deepList.filter(unit=>unit.track===track);
  const results=lessonResults(host.history());
  const cards=list.map(unit=>{
    const l=byId(unit.id)!,p=unit.pairs[0],progress=results[lessons.indexOf(l)];
    const status=progress.weak?' · Cần ôn':progress.tried||progress.practice?' · Đã luyện':'';
    return `<article class="ga-track-card"><small>${unit.level}${status}</small>
      <h3>${e(unit.title)}</h3>
      <p>${e(p[0])} <span aria-hidden="true"> / </span> ${e(p[3])}</p>
      ${row(button('Học cặp câu','study-'+unit.id,true)+button(track===8?'Viết lại':'Sửa lỗi','apply-'+unit.id))}</article>`;
  });
  get('main').innerHTML=`<div class="ga-tracks">${trackNames.map((name,i)=>button(name,'track'+i,i===track)).join('')}</div>
    <p class="ga-profile-note">${e(trackGuides[track])}</p>
    <div class="ga-split">${cards.join('')}</div>`;
  trackNames.forEach((_,i)=>bind('track'+i,()=>{track=i;drawTracks();}));
  for(const unit of list){
    const launch=(kind:number)=>{
      choose(byId(unit.id)!);index=0;mode=kind;pair=0;
      get<HTMLInputElement>('search').value='';
      get<HTMLSelectElement>('level').value='';
      drawTree();draw();get('stage').scrollTop=0;
    };
    bind('study-'+unit.id,()=>launch(0));bind('apply-'+unit.id,()=>launch(track===8?6:5));
  }
}
let egpRef=Number(recall('profile'))||1,egpQuery='',egpStage='',egpTopic='',egpReview=false;
function openProfile(ref:number){
  egpRef=ref;egpQuery='';egpStage='';egpTopic='';egpReview=false;page=5;
}
function requestedRef(){
  return Number(/^(?:egp\s*#?\s*|#)?(\d+)$/i.exec(egpQuery.trim())?.[1]);
}
function drawProfile(){
  const main=get('main');
  const filter=(key:string,caption:string,values:readonly string[],value:string)=>
    `<label>${caption}<select id="ga-egp-${key}"><option value="">Tất cả</option>${values.map(v=>`<option ${value===v?'selected':''}>${e(v)}</option>`).join('')}</select></label>`;
  main.innerHTML=`<div class="ga-profile-filters">
    <label>Tìm theo mã hoặc nội dung<input id="ga-egp-find" type="search" placeholder="Ví dụ 1218, mệnh đề, could…" value="${e(egpQuery)}"></label>
    ${filter('level','Cấp EGP',levels,egpStage)}${filter('topic','Chủ điểm',profileTopics.map(t=>t[1]),egpTopic)}
    ${button('Cần ôn','weak',egpReview)}${button('Đặt lại','reset-egp')}</div>
    <div id="ga-egp-list"></div>
    <details><summary>Về các mã EGP</summary><p>${profileCards.length} bài điền cụm từ cho ${profileByRef.size} mã có mục tiêu học. Cùng câu và cùng chỗ trống dùng chung lịch ôn. Cấp ghi theo từng mã, có thể khác cấp của bài đọc liên quan.</p>
    <p>Hai dòng 735 và 895 trong bảng tham chiếu chỉ có ghi chú. Mã 212 và 372 dùng tiêu đề để biên soạn bài vì thiếu mô tả.</p></details>`;
  const find=get<HTMLInputElement>('egp-find');
  find.oninput=()=>{
    egpQuery=find.value;
    const ref=requestedRef();
    const hit=profileByRef.get(ref)?.points.find(p=>p.ref===ref);
    // Tra cứu thẳng mã bài được ưu tiên hơn các bộ lọc còn lưu.
    if(hit){
      if(egpTopic&&egpTopic!==hit.topic)egpTopic=get<HTMLSelectElement>('egp-topic').value='';
      if(egpStage&&egpStage!==hit.level)egpStage=get<HTMLSelectElement>('egp-level').value='';
      egpReview=false;
      main.querySelector('[data-ga="weak"]')?.classList.remove('ga-on');
    }
    drawProfileList();
  };
  get('egp-level').onchange=()=>{egpStage=get<HTMLSelectElement>('egp-level').value;drawProfileList();};
  get('egp-topic').onchange=()=>{egpTopic=get<HTMLSelectElement>('egp-topic').value;drawProfileList();};
  bind('weak',()=>{egpReview=!egpReview;drawProfile();});
  bind('reset-egp',()=>{openProfile(1);drawProfile();});
  drawProfileList();
}
function drawProfileList(){
  const area=get('egp-list');
  const status=new Map<string,boolean>();
  for(const a of host.history())if(a.skill==='Luyện cấu trúc'&&!status.has(a.target))status.set(a.target,a.ok);
  const requested=requestedRef();
  const note=profileNotes[requested];
  if(note){
    area.innerHTML=`<article><small>EGP ${requested} · GHI CHÚ</small><h3>${e(note.title)}</h3><p>${e(note.text)}</p>${button('Luyện bài liên quan','see-related')}</article>`;
    bind('see-related',()=>{openProfile(note.related);drawProfile();});
    return;
  }
  const list=selectProfile(egpQuery,egpStage,egpTopic).filter(({card})=>!egpReview||status.get(profileLabel(card))===false);
  if(!list.length){
    area.innerHTML='<p role="status">'+(egpReview?'Không còn bài cần ôn trong bộ lọc này.':'Chưa có kết quả. Hãy thử bỏ lọc cấp hoặc chủ điểm.')+'</p>';
    return;
  }
  const pos=Math.max(0,list.findIndex(v=>v.point.ref===egpRef||v.card.id===egpRef));
  const {point:p,card:c}=list[pos],s=c.sample,other=c.other;
  egpRef=p.ref;remember('profile',String(egpRef));
  const tag=profileLabel(c);
  const label=(ref:number,level:string)=>'EGP '+ref+' · '+level;
  const title=[p,...c.points.filter(v=>v.ref!==p.ref)].map(v=>label(v.ref,v.level)).join('   /   ');
  const done=list.filter(v=>status.get(profileLabel(v.card))).length;
  area.innerHTML=`<div class="ga-profile-nav">${button('Trước','prev-egp')}
    ${choices('point','Bài luyện',list.map(({point:v})=>label(v.ref,v.level)+' · '+v.topic),pos)}
    ${button('Tiếp','next-egp',true)}</div>
    <small id="ga-egp-count" role="status">${list.length} bài · ${done} bài khớp mẫu gần nhất</small>
    <div class="ga-split"><article><small id="ga-egp-ref">${e(title)}</small><h3>${e(p.topic)}</h3>
    <p lang="en" class="ga-profile-cue">${mark(c.cue,'______')}</p><p>${e(s.vi)}</p>
    <form id="ga-egp-form"><label>Điền cụm từ hoặc nhập cả câu<input id="ga-egp-answer" lang="en" autocomplete="off" maxlength="180" required></label>
    ${row('<button class="ga-on" type="submit">Kiểm tra</button>'+button('Gợi ý','hint-egp')+button('Nghe','listen-egp'))}</form>
    <div role="status" id="ga-egp-feedback"></div></article>
    <article><small>ĐỐI CHIẾU</small><h3 lang="en">${mark(other.en,other.focus)}</h3><p>${e(other.vi)}</p>
    ${row(button('Nghe câu so sánh','other-egp')+button('Xem lời giải','show-egp'))}
    <div id="ga-egp-explain" hidden><h3 lang="en">${mark(s.en,s.focus)}</h3>
    ${acceptedHint(s)}<p>${e(c.why)}</p><small>KHUNG THƯỜNG GẶP TRONG CHỦ ĐIỂM</small><p><strong>${e(p.pattern)}</strong></p><div class="ga-profile-note"><strong>Ngoại lệ và lưu ý</strong><p>${e(c.limit)}</p></div>
    ${row(button('Phân tích câu','parse-egp')+button('Bài đọc liên quan','read-egp'))}</div>
    </article></div>`;
  const go=(i:number)=>{egpRef=list[(i+list.length)%list.length].point.ref;drawProfileList();};
  bind('prev-egp',()=>go(pos-1));bind('next-egp',()=>go(pos+1));
  get('point').onchange=()=>go(Number(get<HTMLSelectElement>('point').value));
  const field=get<HTMLInputElement>('egp-answer'),feedback=get('egp-feedback'),solution=get('egp-explain');
  field.oninput=()=>{feedback.textContent='';};
  let outcome:boolean|undefined;
  get('egp-form').onsubmit=ev=>{
    ev.preventDefault();
    if(!field.value.trim())return;
    const verdict=gradeBlank(field.value,s),ok=verdict!=='unconfirmed';
    solution.hidden=false;
    feedback.textContent=verdict==='alternative'?'Đúng · Cách diễn đạt khác được chấp nhận.':ok?'Khớp mẫu.':'Chưa khớp đáp án đã kiểm tra. Xem lời giải để so sánh.';
    if(outcome!==ok){
      host.log('Luyện cấu trúc',tag,ok,s.focus);
      outcome=ok;
      status.set(tag,ok);
      get('egp-count').textContent=list.length+' bài · '+list.filter(v=>status.get(profileLabel(v.card))).length+' bài khớp mẫu gần nhất';
    }
  };
  bind('show-egp',()=>{solution.hidden=false;});
  bind('hint-egp',()=>{feedback.textContent=s.focus.replace(/\b([a-z])[a-z]+/gi,word=>word[0]+'…');field.focus();});
  bind('listen-egp',()=>host.say(s.en));bind('other-egp',()=>host.say(other.en));
  bind('parse-egp',()=>host.parse(s.en));
  bind('read-egp',()=>{choose(byId(p.lesson)!);drawTree();draw();});
}
function sourceNotes(l:Lesson){
  const topics=[...new Set(inventory.filter(([, ,ids])=>ids.split(',').includes(l.id)).map(([,name])=>name))];
  const refs=examples[l.id],task=transformations.indexOf(l.id);
  const notes=[
    topics.length?'British Council / EAQUALS · '+topics.join(' · '):'',
    refs?'English Grammar Profile · Ví dụ liên quan đến mục '+refs.join(', '):'',
    task>=0?'Cambridge C2 · Dạng viết lại câu '+(25+task)+' trong đề mẫu':''
  ].filter(Boolean);
  return notes.length?'<details><summary>Đối chiếu giáo trình</summary>'+notes.map(t=>'<p>'+e(t)+'</p>').join('')+(refs?row(refs.map(ref=>button('EGP '+ref,'ref-'+ref)).join('')):'')+'<small>Cấp học gợi ý cho cả bài có thể khác cấp của từng cách dùng.</small></details>':'';
}
function acceptedHint(s:{en:string;focus:string}){
  const options=alternatives(s);
  return options.length?'<p><b>Cách điền khác</b> · '+options.map(e).join(' / ')+'</p>':'';
}
function study(){
  const l=lesson,rows=samples(l),s=rows[index],m=models.get(l.id);
  const route=pathTo(l.category).filter(id=>id!==l.category);
  // Từ vựng đã có sẵn cả hai vế trong bảng. Không hiển thị cùng ví dụ hai lần.
  const vocab=l.id.startsWith('usage-');
  const visibleRows=vocab?rows.slice(0,l.coreFormulas.length):rows;
  const formula=m?Math.floor(index/m.variants.length):vocab?visibleRows.findIndex(t=>t.en===s.en):index;
  const {comparison:pair,companion,fault}=support(l,index);
  get('main').innerHTML=`<div class="ga-split"><article><small>KIẾN THỨC · ${l.coreFormulas.length} MẪU</small>
    ${choices('structure','Cấu trúc',m?m.forms:visibleRows.map(t=>t.structure),formula)}
    ${m&&m.variants.length>1?choices('variant','Ví dụ',m.variants,index%m.variants.length):''}
    <div class="ga-blocks">${s.structure.split('+').map((v,i)=>`<span class="ga-color${i%4}">${e(v)}</span>`).join('')}</div>
    ${button(conceal?'Hiện câu mẫu':'Che câu mẫu','reveal')}<div id="ga-solution" ${conceal?'hidden':''}><h3 lang="en">${mark(s.en,s.focus)}</h3><p>${e(s.vi)}</p>${acceptedHint(s)}</div>
    ${row(button('Nghe','hear')+button('Cây câu','parse')+button('Tra giáo trình','book'))}
    <p>${e(s.why)}</p><details><summary>So sánh trong ngữ cảnh</summary><h3 lang="en">${mark(companion.en,companion.focus)}</h3><p>${e(companion.vi)}</p><p>${e(pair.why)}</p></details><details><summary>Điểm dễ nhầm</summary><p>${e(pair.exception)}</p>${(fault&&m?.mistake?[fault]:[...new Set([...(fault?[fault]:[]),...l.commonMistakes])]).map(f=>`<p><s>${e(f.wrong)}</s><br><strong>${e(f.right)}</strong><br>${e(f.reason)}</p>`).join('')}</details>
    ${sourceNotes(l)}<details><summary>Kiến thức liên quan</summary>${row(route.map(id=>button(groups.find(g=>g.id===id)?.label||id,'route-'+id)).join('')+button('Mở bản đồ','map'))}</details>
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
  for(const ref of examples[l.id]||[])bind('ref-'+ref,()=>{openProfile(ref);draw();});
  bind('hear',()=>host.say(s.en));bind('parse',()=>{fixText=s.en;page=3;draw();});
  bind('book',()=>host.book(l.id));bind('map',host.map);
  for(const id of route)bind('route-'+id,()=>{const item=lessons.find(v=>v.category===id);if(item){choose(item);drawTree();draw();}});
  practice();
}
function practice(){
  const l=lesson,rows=samples(l),c=card(l,mode,index),label=reviewLabel(l,mode,index);
  remember('cursor.'+l.id,mode+'/'+index);
  const paper=get('practice');
  const count=l.id.startsWith('usage-')?l.coreFormulas.length:rows.length;
  const unit=deepList.find(d=>d.id===l.id);
  // Cặp đồng nghĩa có hai bản dịch đều hợp lý. Chọn câu nhiễu từ ngữ cảnh khác.
  const distractor=unit?deepList[(deepList.indexOf(unit)+1)%deepList.length].pairs[0][2]:c.other?.vi;
  const options=distractor?[c.s.vi,distractor]:[c.s.vi];
  if(Math.random()>.5)options.reverse();
  const tokens=c.s.en.split(/\s+/);
  const shuffled=tokens.map((word,i)=>({word,i}));
  for(let k=shuffled.length-1;k>0;k--){
    const j=Math.floor(Math.random()*(k+1));
    [shuffled[k],shuffled[j]]=[shuffled[j],shuffled[k]];
  }
  if(shuffled.length>1&&shuffled.every((t,i)=>t.i===i))shuffled.push(shuffled.shift()!);
  paper.innerHTML=`<small>THỰC HÀNH · ${index%count+1} / ${count}</small>${choices('kind','Dạng bài',activities,mode)}
    <p>${e(c.cue)}</p>${mode===2?row(button('Phát câu','audio',true)):''}
    ${mode===1?row(shuffled.map(({word,i})=>button(word,'tile'+i)).join('')+button('Làm lại','clear')):''}
    ${mode===8?row(options.map((opt,i)=>button(opt,'answer'+i)).join('')):''}
    <textarea id="ga-answer" aria-label="Bài làm" maxlength="2200" rows="3" placeholder="Nhập câu trả lời…" ${mode===8?'readonly':''}>${e(draft)}</textarea>
    ${row(button(c.closed?'Kiểm tra':'Đối chiếu','check',true)+button('Nhận xét AI','grade')+button('Tiếp','next'))}
    <div id="ga-result" role="status"></div>
    <small>${mode===0?'Nhập cụm còn thiếu hoặc nguyên câu. Có thể dùng dạng rút gọn phù hợp.':c.closed?'Chấm theo đúng mẫu.':'Câu mở có nhiều cách diễn đạt. Bản mẫu chỉ dùng tham khảo.'} Chỉ gửi bài cho AI khi bấm nhận xét.</small>`;
  const field=get<HTMLTextAreaElement>('answer'),result=get('result');
  let sent=0,lastOutcome:boolean|undefined;
  field.oninput=()=>{draft=field.value;result.textContent='';sent++;};
  get('kind').onchange=()=>{mode=Number(get<HTMLSelectElement>('kind').value);draft='';practice();};
  bind('audio',()=>host.say(c.s.en));
  bind('next',()=>{index=(index+1)%(l.id.startsWith('usage-')?l.coreFormulas.length:rows.length);draft='';study();});
  bind('clear',()=>{draft='';practice();});
  tokens.forEach((word,i)=>bind('tile'+i,()=>{
    field.value=(field.value+' '+word).trim();field.dispatchEvent(new Event('input'));
    paper.querySelector<HTMLButtonElement>('[data-ga="tile'+i+'"]')!.disabled=true;
  }));
  function check(){
    ++sent;
    if(!draft.trim()){result.textContent='Hãy làm bài trước khi kiểm tra.';return;}
    const verdict=mode===0?gradeBlank(draft,c.s)
      :[1,2,4,8,9,12].includes(mode)?(plain(draft)===plain(c.target)?'model':'unconfirmed')
      :mode===6?gradeRewrite(draft,c.s,c.rewrite)
      :checkAnswer(draft,c.target,mode===3||mode===5&&c.target===c.s.en?acceptedSentences(c.s):[]);
    const ok=verdict!=='unconfirmed';
    if(c.closed&&lastOutcome!==ok){
      host.log('Luyện cấu trúc',label,ok,c.target);lastOutcome=ok;drawTree();
    }
    const example=!c.rewrite&&[6,7,10,11,13,14,15].includes(mode);
    result.innerHTML=`<strong>${verdict==='alternative'?'Đúng · Cách diễn đạt khác':ok?'Khớp mẫu':c.closed?'Chưa khớp mẫu':example?'Câu gốc':'Tham khảo'}</strong><p>${e(c.target)}</p>${mode===0?acceptedHint(c.s):""}
      ${c.rewrite&&!ok?'<p>Hãy dùng cấu trúc đích trong đề. Câu đồng nghĩa theo mẫu khác có thể chưa đáp ứng yêu cầu viết lại.</p>':''}
      <p>${e(c.why)}</p>${!ok&&!c.closed&&mode!==4&&mode!==9&&mode!==12?'<p>'+e(localFeedback(draft))+'</p>':''}
      ${row(button('Phân tích bài','inspect')+button('Luyện lại','again'))}`;
    bind('inspect',()=>host.parse(mode===0?(/\s/.test(draft)&&acceptedSentences(c.s).some(t=>checkAnswer(draft,t)!=='unconfirmed')?draft:c.s.en.replace(c.s.focus,()=>draft)):mode===4||mode===8?c.s.en:draft));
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
  const m=models.get(lesson.id);
  const bank=[comparisons.get(lesson.id)!,...furtherPairs.filter(p=>p.id===lesson.id)];
  // Lưu chỉ số biến thể khi chuyển tab, kể cả khi chọn cặp mới trong cùng bài.
  const contrasts=m&&m.variants.length>1?bank.map(p=>{
    const variant=index%m.variants.length;
    const a=m.forms.findIndex((_,r)=>m.make(r,0).en===p.left.en);
    const b=m.forms.findIndex((_,r)=>m.make(r,0).en===p.right.en);
    if(a<0||b<0)return p;
    return {...p,left:m.make(a,variant),right:m.make(b,variant),
      exception:[p.exception,m.limits?.[a],m.limits?.[b]].filter(Boolean).join(' ')};
  }):bank;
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
    s.en=c.sentence;s.focus=form===2?c.chunks[0]:c.chunks[c.verbIndex];s.vi='Câu tự nhập · '+frames[time][1];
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
