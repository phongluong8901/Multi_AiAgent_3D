import { drawAtlas } from './englishAtlas';
import type { EngCoachTab } from './englishCoachUi';
import { ENGLISH_GRAMMAR_LESSONS as lessons, GRAMMAR_CATEGORIES } from './englishGrammar';
import { resolveWordFamily } from './englishGrammar/wordFamilyEngine';
import { showWordNotes } from './englishGrammar/vocabExamplesEngine';
import { actions, compose, frames, matchesSample, periods, subjects, viewpoints } from './englishTimeline';
import type { Attempt } from './englishReview';

type Host={
  recent:()=>Attempt[];
  escape:(s:string)=>string; say:(s:string,slow:boolean)=>void; speak:(s:string,n:string)=>void;
  roleplay:(scenario:string)=>void; go:(tab:EngCoachTab)=>void; lookup:(w:string)=>void;
  exercise:(prompts:string[])=>void; record:(a:Attempt)=>void; day:()=>string; award:()=>void;
};
type Entry={
  local?:string[];levels?:string[][];us?:string[];pairs?:[string,number][];
  senses?:[string,string,string[],string[]][]; samples?:string[][];
};
type Passage={titleEn:string;titleVi:string;level:string;turns?:Line[];paragraphs?:Line[]};
type Line={en:string;vi:string;speakerLabel?:string};
const sections=['Bản đồ','Từ & nghĩa','Dựng câu','Đọc & nói','Điền từ'];
const paths=['M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16','M4 4h16v16H4zM9 4v16M12 9h5m-5 4h4','M3 4h7v6H3zM14 4h7v6h-7zM3 15h18v5H3z','M4 4h16v12H9l-5 5zM8 8h8m-8 4h5','M4 5h16v14H4zM8 12l3 3 5-6'];
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById('el-'+id) as T;
const plain=(v:string)=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
let host:Host,mode=0,request=0,dispose:(()=>void)|undefined;
let word='light',si=1,ai=0,time=4,form=0,story=0,dialogue=false,focus=false;
let question:[string,number]|undefined;
let mapText='',category='all',topic=0;
const e=(s:string)=>host.escape(s);
const btn=(label:string,attr:string,chosen=false)=>`<button type="button" ${attr} ${chosen?'class="el-on"':''}>${e(label)}</button>`;
const speak=(s:string)=>btn('Nghe',`data-hear="${e(s)}"`)+btn('Đọc theo',`data-repeat="${e(s)}"`);
const options=(ls:string[],i:number)=>ls.map((s,j)=>`<option value="${j}" ${i===j?'selected':''}>${e(s)}</option>`).join('');
const wordLink=(s:string)=>btn(s,`data-word="${e(s)}"`);
const cache=new Map<string,Promise<unknown>>();
function data<T>(name:string):Promise<T>{
  if(!cache.has(name)){
    if(cache.size>=6)cache.delete(cache.keys().next().value!);
    const path=name.includes('/')?name:'atlas/'+name;
    const url=path.startsWith('bank/')?path.slice(5):path;
    cache.set(name,fetch('/dict/'+url+'.json').then(res=>{
      if(!res.ok)throw Error(String(res.status));
      return res.json();
    }).catch(err=>{cache.delete(name);throw err;}));
  }
  return cache.get(name) as Promise<T>;
}
async function entry(w:string):Promise<Entry>{
  const shard=await data<Record<string,Entry>>(/^[a-z]/.test(w)?w[0]:'_');
  return Object.prototype.hasOwnProperty.call(shard,w)?shard[w]:{};
}
export function closeLab(){
  request++;
  dispose?.();dispose=undefined;
  document.getElementById('english-coach-modal')?.classList.remove('el-focus');
}
export function visitWord(value:string){
  if(!value.trim())return;
  word=value.trim().toLowerCase();mode=1;host.go('lab');
}
export function resumeSample(target:string){
  const [w,n]=target.split(' · ');
  question=[w,Number(n)-1];mode=4;host.go('lab');
}
export function initLab(h:Host){
  host=h;
  window.addEventListener('english-coach-hidden',closeLab);
}
export function openLab(section=mode){
  closeLab();
  mode=section;
  const id=request;
  const root=document.getElementById('eng-pane-lab')!;
  document.getElementById('english-coach-modal')!.classList.toggle('el-focus',focus);
  root.innerHTML=`<nav aria-label="Không gian khám phá">${sections.map((s,i)=>`<button type="button" data-section="${i}" aria-pressed="${i===mode}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[i]}"/></svg>${s}</button>`).join('')}${btn(focus?'Hiện menu':'Tập trung','id="el-focus"')}</nav><section id="el-body" aria-live="polite">Đang mở bài…</section>`;
  $('focus').onclick=()=>{focus=!focus;openLab();};
  root.onclick=ev=>{
    const b=(ev.target as Element).closest('button');
    if(!b)return;
    const d=b.dataset;
    if(d.section!==undefined)openLab(Number(d.section));
    else if(d.word)visitWord(d.word);
    else if(d.hear)host.say(d.hear,false);
    else if(d.repeat)host.speak(d.repeat,'Nghe, đọc lại và so sánh với câu mẫu.');
    else if(d.scene)host.roleplay(d.scene);
  };
  Promise.resolve().then(()=>{if(id===request)return [map,explorer,timeline,reading,drill][mode](id);}).catch(err=>{
    if(id!==request)return;
    console.warn('[English Lab]',err);
    $('body').innerHTML='<p>Chưa mở được dữ liệu bài này.</p>'+btn('Thử lại','id="el-again"');
    $('again').onclick=()=>openLab();
  });
}

async function map(id:number){
  const refs=await data<string[][]>('grammar');
  if(request!==id)return;
  $('body').innerHTML=`<div class="el-title"><h2>Chòm sao kiến thức</h2><small>${lessons.length} bài học · ${refs.length} mẫu CEFR-J</small></div>
    <div class="el-line"><input id="el-filter" placeholder="Tìm chủ điểm, cấu trúc hoặc ví dụ…" aria-label="Tìm kiến thức" value="${e(mapText)}"><select aria-label="Chủ điểm" id="el-cat">${GRAMMAR_CATEGORIES.map(c=>`<option value="${c.id}" ${category===c.id?'selected':''}>${e(c.label)}</option>`).join('')}</select></div>
    <div class="el-galaxy">
      <div class="el-line">${btn('Toàn cảnh','id="el-home"')}<b id="el-cluster"></b><span></span>${btn('−','data-camera="-1" aria-label="Thu nhỏ"')}${btn('Đặt lại','data-camera="0"')}${btn('+','data-camera="1" aria-label="Phóng to"')}</div>
      <canvas id="el-graph" aria-label="Chòm sao kiến thức. Có thể chọn cùng nội dung bằng bộ lọc và danh sách bài bên dưới."></canvas>
      <div class="el-line"><small id="el-hint"></small></div>
      <div class="el-key"><span>Chưa luyện</span><span>Đã đúng</span><span>Cần ôn</span> · Theo câu trả lời gần nhất trong 500 lượt</div>
    </div>
    <div class="el-split"><div class="el-list" id="el-list"></div><article id="el-lesson"></article></div>
    <details id="el-ref"><summary id="el-ref-count"></summary><p>Tra độc lập theo ô tìm kiếm. Mẫu không ghi mức được giữ nguyên. Nguồn Tono Laboratory, TUFS · CEFR-J 20180315.</p><div class="el-list" id="el-refs"></div></details>`;
  const filter=$<HTMLInputElement>('filter'),cat=$<HTMLSelectElement>('cat');
  function render(){
    category=cat.value;mapText=filter.value;
    const q=plain(mapText.trim());
    const items=lessons.map((lesson,i)=>({lesson,i})).filter(({lesson:l})=>(category==='all'||l.category===category)&&plain([l.title,l.subtitle,...l.coreFormulas.flatMap(f=>[f.structure,f.exampleEn])].join(' ')).includes(q));
    if(!items.some(p=>p.i===topic))topic=items[0]?.i??-1;
    $('cluster').textContent=category==='all'?items.length+' bài':cat.selectedOptions[0].text;
    $('home').onclick=()=>{cat.value='all';filter.value='';render();};
    dispose?.();
    dispose=drawAtlas($<HTMLCanvasElement>('graph'),$('hint'),{category,topic,history:host.recent(),matches:items.map(it=>it.i),pick:(c,t)=>{
      const wasAll=category==='all';
      cat.value=c;topic=t;render();
      if(!wasAll)$('lesson').scrollIntoView({block:'nearest'});
    }});
    const ref=refs.filter(r=>plain(r.join(' ')).includes(q));
    $('ref-count').textContent=ref.length+' mẫu CEFR-J khớp từ khóa';
    $('refs').innerHTML=ref.map(([num,item,level])=>`<p><small>${e(num)} · ${e(level||'Chưa gán mức')}</small> ${e(item)}</p>`).join('');
    $<HTMLDetailsElement>('ref').open=!items.length&&!!ref.length;
    $('list').innerHTML=items.map(({lesson:l,i})=>btn(l.title,'data-topic="'+i+'"',topic===i)).join('')||'Thử đổi chủ điểm hoặc từ khóa.';
    const picked=$('list').querySelector<HTMLElement>('.el-on');
    if(picked)$('list').scrollTop=picked.offsetTop-$('list').offsetTop-20;
    $('list').querySelectorAll('button').forEach(b=>b.onclick=()=>{topic=Number(b.dataset.topic);render();});
    const l=lessons[topic];
    if(!l){$('lesson').textContent='Không tìm thấy bài học.';return;}
    $('lesson').innerHTML=`<small>${e(l.level)} · ${l.quickDrills.length} câu luyện</small><h3>${e(l.title)}</h3><p>${e(l.subtitle)}</p>
    <div class="el-line">${l.quickDrills.length?btn('Luyện bài này','id="el-quiz"',true):''}${btn('Thử đổi thì','data-section="2"')}</div>
    ${l.coreFormulas.map(f=>`<div class="el-rule"><b>${e(f.structure)}</b><p>${e(f.exampleEn)}</p>${e(f.exampleVi)}<div class="el-line">${speak(f.exampleEn)}</div></div>`).join('')}
    ${l.commonMistakes.map(m=>`<details><summary>Dễ nhầm · <s>${e(m.wrong)}</s></summary><b>${e(m.right)}</b><p>${e(m.reason)}</p></details>`).join('')}`;
    if($('quiz'))$('quiz').onclick=()=>host.exercise(l.quickDrills.map(d=>d.prompt));
  }
  filter.oninput=cat.onchange=render;render();
}

const meanings:Record<string,string[][]>={
  light:[['light','ánh sáng','The light faded at dusk.','Danh từ không đếm được khi chỉ ánh sáng nói chung.'],['a light','một chiếc đèn','Leave a light on.','Đếm được khi nói về nguồn sáng.'],['light','nhẹ','This suitcase is light.','Đối nghĩa với heavy khi nói về khối lượng.'],['light','nhạt','I prefer light blue.','Đối nghĩa với dark khi nói về độ đậm của màu.'],['light','thắp','She lit a candle.','Lit hoặc lighted là dạng quá khứ.'],['shed light on','làm sáng tỏ','The report sheds light on the problem.','Cụm nghĩa bóng thường dùng trong văn viết.']],
  take:[['take a break','nghỉ giải lao','Let’s take a break.','Có thể dùng have a break, nhất là trong tiếng Anh Anh.'],['take off','cất cánh','The plane took off.','Không có tân ngữ ở nghĩa này.'],['take off','cởi ra','Take it off.','Đại từ đứng giữa take và off.'],['take after','giống người thân','She takes after her dad.','Không tách after ra sau tân ngữ.']],
  run:[['run','chạy','She runs every day.','Miêu tả chuyển động.'],['run','điều hành','They run a café.','Theo sau bởi tổ chức hoặc hoạt động.'],['run out of','dùng hết','We ran out of time.','We ran out of time và Time ran out có chủ ngữ khác nhau.']],
  a:[['a','một','I saw a cat.','Âm yếu /ə/, dạng nhấn /eɪ/. Chọn a hay an theo âm đầu của từ sau.'],['a university','một trường đại học','She works at a university.','University bắt đầu bằng phụ âm /j/.'],['an hour','một giờ','It took an hour.','Hour có h câm, bắt đầu bằng nguyên âm.']]
};
const phonemes:Record<string,string>={AA:'ɑ',AE:'æ',AH:'ʌ',AO:'ɔ',AW:'aʊ',AY:'aɪ',CH:'tʃ',DH:'ð',EH:'ɛ',ER:'ɝ',EY:'eɪ',HH:'h',IH:'ɪ',IY:'i',JH:'dʒ',NG:'ŋ',OW:'oʊ',OY:'ɔɪ',R:'ɹ',SH:'ʃ',TH:'θ',UH:'ʊ',UW:'u',Y:'j',ZH:'ʒ',AH0:'ə',ER0:'ɚ'};
function usPhones(line:string){
  return line.split(' ').map(v=>(v.endsWith('1')?'ˈ':v.endsWith('2')?'ˌ':'')+(phonemes[v]??phonemes[v.replace(/\d/,'')]??v.toLowerCase())).join(' ');
}
async function explorer(id:number){
  const w=word;
  const [d,phrases]=await Promise.all([entry(w),data<[string,string,number][]>('phrases')]);
  if(id!==request)return;
  const family=resolveWordFamily(w,d.local?.[1]);
  const senses=d.senses||[],samples=d.samples||[],related=phrases.filter(p=>p[0]===w||p[0].startsWith(w+' '));
  const links=(list:string[])=>list.map(wordLink).join('');
  const detail=meanings[w]||[];
  $('body').innerHTML=`<form class="el-line" id="el-search"><input id="el-word" aria-label="Từ hoặc cụm tiếng Anh" maxlength="90" value="${e(w)}"><button class="el-on">Khám phá</button>${['light','take','a','run'].map(wordLink).join('')}</form>
    <article><small>${d.levels?.map(([p,l])=>e(p+' · '+l+' '+(l.startsWith('C')?'Octanove':'CEFR-J'))).join(' / ')||'Chưa có mức đối chiếu'}</small>
    <h2>${e(w)}</h2>${d.local?`<p>${e(d.local[2])}</p>`:''}
    ${d.us?`<p>Âm Mỹ · ${e(d.us.map(usPhones).join(' / '))}</p><small>CMUdict quy đổi gần đúng · dấu nhấn đặt trước nguyên âm</small>`:''}
    <div class="el-line">${speak(w)}${btn('Mở thẻ từ','id="el-card"')}</div><div id="el-notes"></div>
    ${!senses.length&&!samples.length&&!related.length&&!detail.length&&!d.local?'<p>Kho ngoại tuyến chưa có nghĩa cho mục này. Thử mở thẻ từ hoặc nhập dạng nguyên thể.</p>':''}</article>
    ${detail.length?`<section class="el-tiles">${detail.map(([term,vi,example,note])=>`<article><b>${e(term)} · ${e(vi)}</b><p>${e(example)}</p><small>${e(note)}</small><div class="el-line">${speak(example)}</div></article>`).join('')}</section>`:''}
    ${senses.length?`<details ${detail.length?'':'open'}><summary>${senses.length} nghĩa theo từ loại · WordNet</summary>${senses.map(([pos,gloss,syn,ant])=>`<div class="el-rule"><small>${e(pos)}</small><p>${e(gloss)}</p><div class="el-line">${syn.length?'Cùng nghĩa '+links(syn):''}${ant.length?' Trái nghĩa '+links(ant):''}</div></div>`).join('')}</details>`:''}
    ${family&&!family.derived?`<article><b>Họ từ</b>${(['noun','verb','adj','adv'] as const).map(p=>family[p]?.length?`<div class="el-line">${p} ${links(family[p]!)}</div>`:'').join('')}</article>`:''}
    ${related.length?`<details open><summary>Cụm từ · ${related.length}</summary>${related.map(([v,g])=>`<p>${wordLink(v)} ${e(g)}</p>`).join('')}</details>`:''}
    ${d.pairs?`<article><b>Đứng cạnh nhau trong tập câu</b><p>${d.pairs.map(([v,n])=>e(v)+' × '+n).join(' · ')}</p></article>`:''}
    ${samples.length?`<article><h3>Ví dụ trong ngữ cảnh</h3>${samples.map(([s,k],i)=>`<div class="el-rule"><p>${e(s)}</p><small>Tatoeba · ${e(k)} · ${k.includes('@')?'CC BY 2.0 FR':'CC0'}</small><div class="el-line">${speak(s)}${btn('Điền từ','data-test="'+i+'"')}</div></div>`).join('')}</article>`:''}
    <details><summary>Nguồn và giấy phép</summary><pre id="el-license"></pre></details>`;
  $('search').onsubmit=ev=>{ev.preventDefault();visitWord($<HTMLInputElement>('word').value);};
  $('card').onclick=()=>host.lookup(w);
  showWordNotes($('notes'),w);
  document.querySelectorAll<HTMLButtonElement>('#el-body [data-test]').forEach(b=>b.onclick=()=>{question=[w,Number(b.dataset.test)];openLab(4);});
  const license=$('license');
  license.parentElement!.ontoggle=()=>{if(!license.textContent)void fetch('/dict/atlas/sources.txt').then(r=>r.text()).then(s=>{license.textContent=s;}).catch(()=>{license.textContent='public/dict/atlas/sources.txt';});};
}
async function drill(id:number){
  if(!question){
    const items=await data<[string,number][]>('drills');
    if(id!==request)return;
    const [v,n]=items[Math.floor(Math.random()*items.length)];
    question=[v,Math.floor(Math.random()*n)];
  }
  const [w,i]=question;
  const d=await entry(w);
  if(id!==request)return;
  const row=d.samples?.[i];
  if(!row){question=undefined;throw Error('Missing sample');}
  const [s,source]=row;
  const prompt=s.replace(/[a-z]+(?:[-'’][a-z]+)*/gi,t=>t.toLowerCase()===w?'______':t);
  $('body').innerHTML=`<div class="el-banner"><small>LUYỆN NGHE / CHÍNH TẢ</small><h2>${e(prompt)}</h2><p>Điền đúng từ đã nghe trong câu gốc · ${w.length} chữ cái</p></div>
    <form id="el-check"><div class="el-line">${btn('Nghe câu',`data-hear="${e(s)}"`)}${btn('Chậm','id="el-slow"')}${btn('Gợi ý','id="el-hint"')}</div>
    <div class="el-line"><input aria-label="Từ còn thiếu" id="el-input" spellcheck="false" autocomplete="off" required><button class="el-on" id="el-submit">Kiểm tra</button></div></form>
    <article id="el-answer" hidden></article><div class="el-line">${btn('Câu khác','id="el-next"')}<small>Tatoeba · ${e(source)} · ${source.includes('@')?'CC BY 2.0 FR':'CC0'}</small></div>`;
  $('slow').onclick=()=>host.say(s,true);
  $('hint').onclick=()=>{$('hint').textContent=w[0]+' _ '.repeat(w.length-1);};
  $('next').onclick=()=>{question=undefined;openLab();};
  const field=$<HTMLInputElement>('input');
  $('check').onsubmit=ev=>{
    ev.preventDefault();
    if(field.disabled||!field.value.trim())return;
    const ok=matchesSample(field.value,w);
    field.disabled=true;$<HTMLButtonElement>('submit').disabled=true;
    host.record({day:host.day(),skill:'Điền từ',target:w+' · '+(i+1),ok,answer:w});
    if(ok)host.award();
    $('answer').hidden=false;
    $('answer').innerHTML=`<h3>${ok?'Đúng câu gốc':'Từ trong bản gốc khác đáp án của bạn'}</h3><p>${e(s)}</p><div class="el-line">${wordLink(w)}${speak(s)}${ok?'':btn('Thử lại','id="el-retry"')}</div>`;
    if(!ok)$('retry').onclick=()=>openLab();
  };
}

function timeline(){
  const {chunks,sentence,verbIndex}=compose(si,ai,time,form);
  const t=Math.floor(time/4),v=time%4,x=[102,300,490][t];
  const compare=compose(si,ai,(time+4)%12,form);
  const select=(name:string,title:string,list:string[],index:number)=>`<label>${title}<select id="el-${name}">${options(list,index)}</select></label>`;
  $('body').innerHTML=`<div class="el-line">${select('who','Chủ ngữ',subjects,si)}${select('what','Hành động',actions.map(a=>a[0]+' '+a[5]),ai)}${select('when','Thời gian',periods,t)}${select('aspect','Góc nhìn',viewpoints,v)}${select('form','Kiểu câu',['Khẳng định','Phủ định','Câu hỏi'],form)}</div>
    <div class="el-banner"><small>${periods[t]} · ${viewpoints[v]} · ${actions[ai][6]}</small>
    <h2>${chunks.map((s,i)=>i===verbIndex||form===2&&!i?'<mark>'+s+'</mark>':s).join(' ')}${form===2?'?':'.'}</h2>
    <svg class="el-axis" viewBox="0 0 600 88" role="img" aria-label="Mốc quan sát và khoảng thời gian của hành động">
    <path d="M15 46H585M300 6V64" stroke="#bfd7ff" stroke-opacity=".6" stroke-dasharray="4 4"/>
    <path d="M${x} 12v46" stroke="#fff"/><circle cx="${x}" cy="46" r="5" fill="#fff"/>
    ${v===0&&t===1?[-70,-35,0,35,70].map(o=>`<circle cx="${x+o}" cy="46" r="5" fill="#72f6dc"/>`).join(''):v===0?`<circle cx="${x}" cy="46" r="7" fill="#72f6dc"/>`:`<path d="M${x-(v===1?51:85)} 36H${x+(v===1?51:v===2?-18:0)}" stroke="#72f6dc" stroke-width="8" stroke-linecap="round" ${v===3?'stroke-dasharray="2 11"':''}/>`}
    ${periods.map((s,i)=>`<text x="${[102,300,490][i]}" y="81" text-anchor="middle" fill="white" font-size="15">${s}</text>`).join('')}</svg>
    <p>Vạch trắng là mốc nhìn. Màu xanh biểu diễn ${form===1?'sự việc đang được phủ định':form===2?'sự việc được hỏi':'sự việc được nói đến'}.</p></div>
    <article><div class="el-line">${speak(sentence)}${btn('Xếp lại câu','id="el-shuffle"',true)}</div><div id="el-sort"></div>
    <h3>${frames[time][1]}</h3><p>${frames[time][2]}</p>
    <div class="el-rule"><small>Đổi sang ${periods[(t+1)%3].toLowerCase()}</small><p>${compare.sentence}</p>${frames[(time+4)%12][1]}</div></article>`;
  const change=(name:string,set:(n:number)=>void)=>{
    const el=$<HTMLSelectElement>(name);el.onchange=()=>{set(Number(el.value));timeline();};
  };
  change('who',n=>si=n);change('what',n=>ai=n);change('when',n=>time=n*4+v);
  change('aspect',n=>time=4*t+n);change('form',n=>form=n);
  $('shuffle').onclick=()=>{
    const list=chunks.slice().reverse();
    const answer=$('body').querySelector('h2')!;
    answer.hidden=true;
    let selected=-1;
    function render(){
      $('sort').innerHTML=`<p>Kéo đổi chỗ hai cụm hoặc bấm lần lượt vào hai cụm.</p><div class="el-line">${list.map((s,i)=>btn(s,'draggable="true" data-slot="'+i+'"',selected===i)).join('')}</div><b>${list.every((s,i)=>s===chunks[i])?'Đúng thứ tự. '+sentence:''}</b>`;
      function swap(i:number){
        if(selected>=0){[list[selected],list[i]]=[list[i],list[selected]];selected=-1;}
        else selected=i;
        render();
      }
      $('sort').querySelectorAll('button').forEach((b,i)=>{
        b.onclick=()=>swap(i);
        b.ondragstart=ev=>{selected=i;ev.dataTransfer?.setData('text/plain',String(i));};
        b.ondragover=ev=>ev.preventDefault();
        b.ondrop=ev=>{ev.preventDefault();swap(i);};
      });
    }
    render();
  };
}

async function reading(id:number){
  const items=await data<Passage[]>('bank/'+(dialogue?'dialogues_extra':'stories_bank'));
  if(request!==id)return;
  const p=items[story]||items[0];
  const lines=p.turns||p.paragraphs||[];
  const line=(s:string)=>s.split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/g).map((v,i)=>i%2?wordLink(v):e(v)).join('');
  $('body').innerHTML=`<div class="el-line">${btn('Bài đọc','id="el-read"',!dialogue)}${btn('Hội thoại','id="el-talk"',dialogue)}
    <select id="el-story" aria-label="Chọn bài">${options(items.map(it=>it.level+' · '+it.titleVi),story)}</select></div>
    <div class="el-banner"><small>${p.level} / ${story+1} TRONG ${items.length}</small><h2>${e(p.titleEn)}</h2><p>${e(p.titleVi)}</p></div>
    <div class="el-line">${btn('Đóng vai với AI',`data-scene="${e(p.titleEn+' — '+lines.slice(0,2).map(l=>l.en).join(' ').slice(0,240))}"`,true)}${btn('Bật / tắt bản dịch','id="el-toggle"')}<small>Chọn từ trong bài để khám phá nghĩa</small></div>
    ${lines.map(l=>`<article><small>${e(l.speakerLabel||'')}</small><div class="el-text">${line(l.en)}</div><details><summary>Bản dịch</summary>${e(l.vi)}</details><div class="el-line">${speak(l.en)}</div></article>`).join('')}`;
  $('toggle').onclick=()=>{
    const all=$('body').querySelectorAll('details');const open=!all[0]?.open;
    all.forEach(v=>v.open=open);
  };
  $('read').onclick=()=>{story=0;dialogue=false;openLab();};
  $('talk').onclick=()=>{story=0;dialogue=true;openLab();};
  const sel=$<HTMLSelectElement>('story');
  sel.onchange=()=>{story=Number(sel.value);openLab();};
}
