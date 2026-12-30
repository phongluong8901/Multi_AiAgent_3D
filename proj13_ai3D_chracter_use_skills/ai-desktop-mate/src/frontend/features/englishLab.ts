import {stage as grammarStage} from './englishGrammar/grammarCatalog';
import { endWorkshop, mountWorkshop, repeatDictation, receiveSelection, retryCheck, setNetwork, useWorkshopText } from './englishWorkshop';
import { WORD_FORMATION_AFFIXES, PHRASAL_VERBS_REF } from './englishGrammar/referenceTables';
import { variations, inspectSentence, agreement, transformations } from './englishSentence';
import { droppedFile, splitSentences, extractText, mediaText } from './englishDocuments';
import { referenceCategory, lessonResults, renderRoutes } from './englishProgress';
import { drawAtlas } from './englishAtlas';
import type { EngCoachTab } from './englishCoachUi';
import { ENGLISH_GRAMMAR_LESSONS as lessons, GRAMMAR_CATEGORIES } from './englishGrammar';
import { resolveWordFamily } from './englishGrammar/wordFamilyEngine';
import { showWordNotes } from './englishGrammar/vocabExamplesEngine';
import { actions, compose, frames, matchesSample, periods, subjects, viewpoints } from './englishTimeline';
import type { Attempt } from './englishReview';

type Host={
  grammar:(id:string)=>void;
  saveWord:(s:string)=>Promise<boolean>;
  analyse:(text:string,purpose:string)=>Promise<string>;
  vision:()=>{apiKey:string;model:string;local:boolean}|undefined;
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
const sections=['Bản đồ','Từ & nghĩa','Dựng câu','Đọc & nói','Điền từ','Phân tích câu','Tài liệu','Chia động từ','Cụm từ','Trái nghĩa','So sánh','Liên kết','Đầu vào','Thực hành','Tra nhanh'];
const paths=['M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16','M4 4h16v16H4zM9 4v16M12 9h5m-5 4h4','M3 4h7v6H3zM14 4h7v6h-7zM3 15h18v5H3z','M4 4h16v12H9l-5 5zM8 8h8m-8 4h5','M4 5h16v14H4zM8 12l3 3 5-6','M3 6h18M3 12h9m-9 6h6M16 13a3 3 0 1 0 .1 0M18 18l3 3','M5 3h10l4 4v14H5zM9 11h6m-6 5h6','M4 4h16v16H4zM8 7h8M8 12h6M8 17h4','M8 3H4v18h4M16 3h4v18h-4M8 12h8','M3 8h18l-5-5M21 16H3l5 5','M12 3v18M3 6h18M3 6l-2 8h6L3 6m18 0-4 8h6l-2-8M7 21h10','M9 3h6v6H9zM3 16h6v5H3zM15 16h6v5h-6zM12 9v4M6 16v-3h12v3','M4 4h16v16H4zM8 12l3 3 6-7','M4 4v16l16-8z','M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0M15 15l6 6'];
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById('el-'+id) as T;
const plain=(v:string)=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
let host:Host,mode=0,request=0,dispose:(()=>void)|undefined;
let word='light',si=1,ai=0,time=4,form=0,story=0,dialogue=false,focus=false;
let question:[string,number]|undefined;
let view='3D',scope='all';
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
  endWorkshop();
  const menu=document.getElementById('ew-selection');if(menu)menu.hidden=true;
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
  host=h;initFinder();
  try{
    compact=localStorage.getItem('english.lab.compact')==='true';
    const saved=JSON.parse(localStorage.getItem('english.lab.reading')||'{}');
    if(shelfItems.some(([key])=>key===saved.shelf)){
      shelf=saved.shelf;
      story=Number.isSafeInteger(saved.story)&&saved.story>=0?saved.story:0;
      excerpt=Number.isSafeInteger(saved.excerpt)&&saved.excerpt>=0?saved.excerpt:0;
    }
  }catch{/* Dùng bài đầu tiên nếu không có vị trí hợp lệ. */}
  window.addEventListener('english-coach-hidden',closeLab);
}

export function prepareDesktopSelection(text:string){receiveSelection(text);mode=14;}
export function goWorkshop(n:number){mode=n;host.go('lab');}
export function retryListening(target:string){repeatDictation(target);goWorkshop(13);}
export function retryAssessment(target:string){retryCheck(target);goWorkshop(12);}
let compact=false;
type Page={mode:number;word:string;sentence:string;topic:number;category:string;story:number;shelf:string;excerpt:number};
const trail:Page[]=[];
let pos=-1;
function drawNavigation(root:HTMLElement,restoring:boolean){
  const page={mode,word,sentence,topic,category,story,shelf,excerpt};
  if(!restoring&&JSON.stringify(page)!==JSON.stringify(trail[pos])){
    trail.splice(pos+1);trail.push(page);if(trail.length>30)trail.shift();pos=trail.length-1;
  }
  const tab=(i:number)=>sections[i]+(i===1?' / '+word.slice(0,30):'');
  const recent=[...new Set(trail.slice(0,pos).reverse().map(p=>p.mode))].filter(n=>n!==mode&&n!==14).slice(0,3);
  const icon=(d:string)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`;
  const order=[0,10,11,12,13,14,1,5,3,2,4,6,7,8,9];
  root.classList.toggle('ew-mini',compact);
  root.innerHTML=`<div class="ew-tabs">
    <button id="el-nav-prev" aria-label="Quay lại" ${pos<=0?'disabled':''}>${icon('M15 5l-7 7 7 7')}</button>
    <button id="el-nav-next" aria-label="Đi tới" ${pos>=trail.length-1?'disabled':''}>${icon('M9 5l7 7-7 7')}</button>
    <strong>${e(tab(mode))}</strong>${recent.map(i=>btn(sections[i],'data-section="'+i+'"')).join('')}
    ${btn(focus?'Hiện menu':'Tập trung','id="el-focus"')}</div>
    <nav aria-label="Không gian khám phá"><button type="button" id="el-compact" title="${compact?'Mở rộng':'Thu gọn'}" aria-label="${compact?'Mở rộng':'Thu gọn'}">${icon('M3 4h18v16H3zM10 4v16')}<span>Thu gọn</span></button>
    ${order.map(i=>`<button type="button" title="${sections[i]}" aria-label="${sections[i]}" data-section="${i}" aria-pressed="${i===mode}">${icon(paths[i])}<span>${sections[i]}</span></button>`).join('')}</nav><section id="el-body" aria-live="polite">Đang mở bài…</section>`;
  const move=(offset:number)=>{
    const p=trail[pos+offset];if(!p)return;
    pos+=offset;({mode,word,sentence,topic,category,story,shelf,excerpt}=p);
    openLab(mode,true);
  };
  $('nav-prev').onclick=()=>move(-1);$('nav-next').onclick=()=>move(1);
  $('compact').onclick=()=>{
    compact=!compact;
    root.classList.toggle('ew-mini',compact);
    $('compact').title=compact?'Mở rộng':'Thu gọn';
    $('compact').setAttribute('aria-label',$('compact').title);
    try{localStorage.setItem('english.lab.compact',String(compact));}catch{/* Chỉ áp dụng trong phiên. */}
  };
  if(mode===3)try{localStorage.setItem('english.lab.reading',JSON.stringify({story,shelf,excerpt}));}catch{/* Giữ vị trí trong phiên. */}
  root.scrollTop=0;
  const modal=document.getElementById('english-coach-modal');if(modal)modal.scrollTop=0;
}
export function openLab(section=mode,restoring=false){
  closeLab();
  mode=section;
  const id=request;
  const root=document.getElementById('eng-pane-lab')!;
  document.getElementById('english-coach-modal')!.classList.toggle('el-focus',focus);
  drawNavigation(root,restoring);
  $('focus').onclick=()=>{focus=!focus;openLab();};
  root.onclick=ev=>{
    const b=(ev.target as Element).closest('button');
    if(!b)return;
    const d=b.dataset;
    if(d.section!==undefined)openLab(Number(d.section));
    else if(d.shelf){shelf=d.shelf;story=0;excerpt=0;openLab(3);}
    else if(d.net){setNetwork(d.net);openLab(11);}
    else if(d.word)visitWord(d.word);
    else if(d.hear)host.say(d.hear,false);
    else if(d.repeat)host.speak(d.repeat,'Nghe, đọc lại và so sánh với câu mẫu.');
    else if(d.usage)void explain(b.closest('article')!.querySelector('.ea-answer')!,d.usage,'Nêu 2 nghĩa thường dùng nếu có, mỗi nghĩa kèm ví dụ, bản dịch, một cách dễ dùng sai và cách sửa. Nêu mức độ trang trọng.');
    else if(d.scene)host.roleplay(d.scene);
  };
  Promise.resolve().then(()=>{if(id!==request)return;
    if(mode>=10)return mountWorkshop({...host,data,entry,section:n=>openLab(n),word:visitWord,sentence:openSentence,
      lesson:i=>{if(!lessons[i])return;topic=i;category=lessons[i].category;scope='all';mapText='';openLab(0);}},mode);
    return [map,explorer,timeline,reading,drill,sentenceLab,documents,agreementLab,phraseBook,compareWords][mode](id);}).catch(err=>{
    if(id!==request)return;
    console.warn('[English Lab]',err);
    $('body').innerHTML='<p>Chưa mở được dữ liệu bài này.</p>'+btn('Thử lại','id="el-again"');
    $('again').onclick=()=>openLab();
  });
}

async function map(id:number){
  const refs=await data<string[][]>('grammar');
  if(request!==id)return;
  $('body').innerHTML=`<div class="el-title"><h2>Chòm sao kiến thức</h2><small>${lessons.length} bài học · ${refs.length} mẫu CEFR-J</small>${btn('Tra mẫu câu','id="el-jump-ref"')}</div>
    <div class="el-line"><input id="el-filter" placeholder="Tìm chủ điểm, cấu trúc hoặc ví dụ…" aria-label="Tìm kiến thức" value="${e(mapText)}"><select aria-label="Chủ điểm" id="el-cat">${GRAMMAR_CATEGORIES.map(c=>`<option value="${c.id}" ${category===c.id?'selected':''}>${e(c.label)}</option>`).join('')}</select></div>
    <div class="el-line" id="el-views">${['3D','2D','Cây'].map((s,i)=>btn(s,'data-view="'+i+'"',view===s)).join('')}
    <select id="el-scope" aria-label="Lọc theo tiến độ"><option value="all">Tất cả tiến độ</option><option value="new">Chưa luyện</option><option value="weak">Còn lỗi</option><option value="due">Đang ôn</option></select></div>
    <div id="el-routes"></div><div class="el-galaxy" id="el-galaxy">
      <div class="el-line">${btn('Toàn cảnh','id="el-home"')}<b id="el-cluster"></b><span></span>${btn('−','data-camera="-1" aria-label="Thu nhỏ"')}${btn('Đặt lại','data-camera="0"')}${btn('+','data-camera="1" aria-label="Phóng to"')}</div>
      <canvas id="el-graph" aria-label="Chòm sao kiến thức. Có thể chọn cùng nội dung bằng bộ lọc và danh sách bài bên dưới."></canvas>
      <div class="el-line"><small id="el-hint"></small></div>
      <div class="el-key"><span>Chưa luyện</span><span>Đã đúng</span><span>Cần ôn</span> · Theo câu trả lời gần nhất trong 500 lượt</div>
    </div>
    <div class="el-split"><div class="el-list" id="el-list"></div><article id="el-lesson"></article></div>
    <details id="el-ref"><summary id="el-ref-count"></summary><p>Tìm theo cấu trúc, mã hoặc câu mẫu bằng ô tìm kiếm phía trên. Phân loại theo CEFR-J 20180315, Tono Laboratory, TUFS. Ví dụ do English Studio biên soạn.</p><div class="el-list" id="el-refs"></div></details>`;
  const filter=$<HTMLInputElement>('filter'),cat=$<HTMLSelectElement>('cat');
  $('jump-ref').onclick=()=>{
    $<HTMLDetailsElement>('ref').open=true;
    requestAnimationFrame(()=>$('ref')?.scrollIntoView({block:'start'}));
  };
  const progress=lessonResults(host.recent());
  const selectScope=$<HTMLSelectElement>('scope');
  selectScope.value=scope;
  selectScope.onchange=()=>{scope=selectScope.value;render();};
  $('views').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
    view=['3D','2D','Cây'][i];
    $('views').querySelectorAll('button').forEach(k=>k.classList.toggle('el-on',b===k));render();
  });
  function render(){
    category=cat.value;mapText=filter.value;
    const q=plain(mapText.trim());
    const items=lessons.map((lesson,i)=>({lesson,i})).filter(({lesson:l,i})=>(scope==='all'||(scope==='new'?!progress[i].tried:scope==='weak'?progress[i].weak:progress[i].scheduled))&&(category==='all'||l.category===category)&&plain([l.title,l.subtitle,...l.coreFormulas.flatMap(f=>[f.structure,f.exampleEn])].join(' ')).includes(q));
    if(!items.some(p=>p.i===topic))topic=items[0]?.i??-1;
    $('cluster').textContent=category==='all'?items.length+' bài':cat.selectedOptions[0].text;
    $('home').onclick=()=>{cat.value='all';filter.value='';scope=selectScope.value='all';render();};
    dispose?.();
    $('galaxy').hidden=view!=='3D';
    renderRoutes(items.map(it=>it.i),category,host.recent(),view,(id,t)=>{
      cat.value=id;topic=t;
      if(t<0){filter.value='';scope=selectScope.value='all';}
      render();if(t>=0)$('lesson').scrollIntoView({block:'nearest'});
    },e);
    if(view==='3D')dispose=drawAtlas($<HTMLCanvasElement>('graph'),$('hint'),{category,topic,history:host.recent(),matches:items.map(it=>it.i),pick:(c,t)=>{
      const wasAll=category==='all';
      cat.value=c;topic=t;render();
      if(!wasAll)$('lesson').scrollIntoView({block:'nearest'});
    }});
    const ref=refs.filter(r=>plain(r.join(' ')).includes(q));
    $('ref-count').textContent=ref.length+' mẫu CEFR-J khớp từ khóa';
    const buildRefs=()=>{
      const target=$('refs');
      target.replaceChildren();
      let count=0;
      function more(){
        target.querySelector('[data-more-ref]')?.remove();
        const next=ref.slice(count,count+25);
        for(const [num,item,level,,code,sample] of next){
          const i=count++;
          const rare=/^(80|83|125|129-3|130-[23]|131-[23]|132-3|133-[23]|134-[23]|137-3|138-3)/.test(num);
          const related=refs.filter(([other])=>other!==num&&other.split('-')[0]===num.split('-')[0]);
          target.insertAdjacentHTML('beforeend',`<div class="el-rule"><small>${e(num)} · ${e(level||'Chưa gán mức')} · ${e(code)}</small>
            <p>${e(item)}</p><b>${e(sample)}</b>
            ${rare?'<p><small>Mẫu ít gặp hoặc trang trọng. Ưu tiên nhận biết trong văn cảnh.</small></p>':''}
            ${related.length?`<details><summary>So sánh ${related.length} biến thể</summary>${related.map(r=>'<p>'+e(r[5])+'</p>').join('')}</details>`:''}
            <div class="el-line">${speak(sample)}${btn('Phân tích','data-parse-ref="'+i+'"')}${btn('Nhóm liên quan','data-topic-ref="'+i+'"')}${btn('Giải thích với AI','data-teach="'+i+'"')}</div>
            <div class="ea-answer"></div></div>`);
        }
        if(count<ref.length)target.insertAdjacentHTML('beforeend',btn('Xem thêm · '+(ref.length-count)+' mẫu','data-more-ref="1"'));
      }
      more();
      target.onclick=ev=>{
        const b=(ev.target as Element).closest('button');
        if(!b)return;
        if(b.dataset.moreRef){more();return;}
        if(b.dataset.parseRef!==undefined){openSentence(ref[Number(b.dataset.parseRef)][5]);return;}
        if(b.dataset.teach!==undefined){
          const [,pattern,level,,code,example]=ref[Number(b.dataset.teach)];
          void explain(b.closest('.el-rule')!.querySelector('.ea-answer')!,JSON.stringify({pattern,level,code,example}),'Giải thích câu mẫu theo mã CEFR-J. Dùng tiếng Việt. Bao gồm công thức, nghĩa câu, sắc thái, lỗi dễ nhầm và câu tự kiểm tra kèm đáp án. Nêu rõ khi dạng câu quá trang trọng hoặc ít dùng.');
        }else if(b.dataset.topicRef!==undefined){
          cat.value=referenceCategory(ref[Number(b.dataset.topicRef)][3]);filter.value='';scope=selectScope.value='all';render();$('lesson').scrollIntoView({block:'center'});
        }
      };
    };
    const disclosure=$<HTMLDetailsElement>('ref');
    if(!items.length&&ref.length)disclosure.open=true;
    $('refs').replaceChildren();
    $('refs').scrollTop=0;
    if(disclosure.open)buildRefs();
    disclosure.ontoggle=()=>{if(disclosure.open&&!$('refs').childElementCount)buildRefs();};
    $('list').innerHTML=items.map(({lesson:l,i})=>btn(l.title,'data-topic="'+i+'"',topic===i)).join('')||'Thử đổi chủ điểm hoặc từ khóa.';
    const picked=$('list').querySelector<HTMLElement>('.el-on');
    if(picked)$('list').scrollTop=picked.offsetTop-$('list').offsetTop-20;
    $('list').querySelectorAll('button').forEach(b=>b.onclick=()=>{topic=Number(b.dataset.topic);render();});
    const l=lessons[topic];
    if(!l){$('lesson').textContent='Không tìm thấy bài học.';return;}
    $('lesson').innerHTML=`<small>${e(grammarStage(l))} · ${l.quickDrills.length} câu luyện</small><h3>${e(l.title)}</h3><p>${e(l.subtitle)}</p>
    <div class="el-line">${l.quickDrills.length?btn('Luyện bài này','id="el-quiz"',true):''}${btn('Thử đổi thì','data-section="2"')}</div>
    ${l.coreFormulas.map(f=>`<div class="el-rule"><b>${e(f.structure)}</b><p>${e(f.exampleEn)}</p>${e(f.exampleVi)}<div class="el-line">${speak(f.exampleEn)}</div></div>`).join('')}
    ${l.commonMistakes.map(m=>`<details><summary>Dễ nhầm · <s>${e(m.wrong)}</s></summary><b>${e(m.right)}</b><p>${e(m.reason)}</p></details>`).join('')}`;
    $('lesson').querySelectorAll<HTMLElement>('.el-rule .el-line').forEach((row,i)=>{
      const b=document.createElement('button');b.textContent='Phân tích';b.onclick=()=>openSentence(l.coreFormulas[i].exampleEn);row.append(b);
    });
    const deep=document.createElement('button');deep.type='button';deep.textContent='Học và luyện cấu trúc';
    deep.onclick=()=>host.grammar(l.id);$('lesson').querySelector('.el-line')?.append(deep);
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
  const detail=Object.prototype.hasOwnProperty.call(meanings,w)?meanings[w]:[];
  $('body').innerHTML=`<form class="el-line" id="el-search"><input id="el-word" aria-label="Từ hoặc cụm tiếng Anh" maxlength="90" value="${e(w)}"><button class="el-on">Khám phá</button>${['light','take','a','run'].map(wordLink).join('')}</form>
    <article><small>${d.levels?.map(([p,l])=>e(p+' · '+l+' '+(l.startsWith('C')?'Octanove':'CEFR-J'))).join(' / ')||'Chưa có mức đối chiếu'}</small>
    <h2>${e(w)}</h2>${d.local?`<p>${e(d.local[2])}</p>`:''}
    ${d.us?`<p>Âm Mỹ · ${e(d.us.map(usPhones).join(' / '))}</p><small>CMUdict quy đổi gần đúng · dấu nhấn đặt trước nguyên âm</small>`:''}
    <div class="el-line">${speak(w)}${btn('Mạng từ','data-net="'+e(w)+'"')}${btn('Mở thẻ từ','id="el-card"')}</div><div id="el-notes"></div>
    ${!senses.length&&!samples.length&&!related.length&&!detail.length&&!d.local?'<p>Không có mục khớp trong kho thẻ từ. Xem thêm các cụm từ bên dưới hoặc thử nhập dạng nguyên thể.</p>':''}</article>
    <div id="el-supplement"></div>
    ${detail.length?`<section class="el-tiles">${detail.map(([term,vi,example,note])=>`<article><b>${e(term)} · ${e(vi)}</b><p>${e(example)}</p><small>${e(note)}</small><div class="el-line">${speak(example)}</div></article>`).join('')}</section>`:''}
    ${senses.length?`<details ${detail.length?'':'open'}><summary>${senses.length} nghĩa theo từ loại · WordNet</summary>${senses.map(([pos,gloss,syn,ant])=>`<div class="el-rule"><small>${e(pos)}</small><p>${e(gloss)}</p><div class="el-line">${syn.length?'Cùng nghĩa '+links(syn):''}${ant.length?' Trái nghĩa '+links(ant):''}</div></div>`).join('')}</details>`:''}
    ${family&&!family.derived?`<article><b>Họ từ</b>${(['noun','verb','adj','adv'] as const).map(p=>family[p]?.length?`<div class="el-line">${p} ${links(family[p]!)}</div>`:'').join('')}</article>`:''}
    ${related.length?`<details open><summary>Cụm từ · ${related.length}</summary>${related.map(([v,g])=>`<p>${wordLink(v)} ${e(g)}</p>`).join('')}</details>`:''}
    ${d.pairs?`<article><b>Đứng cạnh nhau trong tập câu</b><p>${d.pairs.map(([v,n])=>e(v)+' × '+n).join(' · ')}</p></article>`:''}
    ${samples.length?`<article><h3>Ví dụ trong ngữ cảnh · ${samples.length}</h3><div id="el-samples">${samples.slice(0,12).map(([s,k],i)=>`<div class="el-rule"><p>${e(s)}</p><small>Tatoeba · ${e(k)} · ${k.includes('@')?'CC BY 2.0 FR':'CC0'}</small><div class="el-line">${speak(s)}${btn('Điền từ','data-test="'+i+'"')}</div></div>`).join('')}</div>${samples.length>12?btn('Thêm ví dụ','id="el-load-more"'):''}</article>`:''}
    <details><summary>Nguồn và giấy phép</summary><pre id="el-license"></pre></details>`;
  $('search').onsubmit=ev=>{ev.preventDefault();visitWord($<HTMLInputElement>('word').value);};
  $('card').onclick=()=>host.lookup(w);
  showWordNotes($('notes'),w);
  void wordSupplement(w,$('supplement')).catch(()=>{});
  if($('samples')){
    $('samples').onclick=ev=>{
      const b=(ev.target as Element).closest<HTMLButtonElement>('[data-test]');
      if(b){question=[w,Number(b.dataset.test)];openLab(4);}
    };
    let loaded=12;
    if($('load-more'))$('load-more').onclick=()=>{
      for(const [s,k] of samples.slice(loaded,loaded+12)){
        $('samples').insertAdjacentHTML('beforeend','<div class="el-rule"><p>'+e(s)+'</p><small>Tatoeba · '+e(k)+' · '+(k.includes('@')?'CC BY 2.0 FR':'CC0')+'</small><div class="el-line">'+speak(s)+btn('Điền từ','data-test="'+loaded+'"')+'</div></div>');
        loaded++;
      }
      $('load-more').hidden=loaded>=samples.length;
    };
  }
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
  if(shelf==='extracts'||shelf==='starters')return fragments(id);
  dialogue=shelf==='dialogues';
  const items=dialogue?[...(await import('./englishGrammar/bilingualDialogueData')).BILINGUAL_DIALOGUE_SCENARIOS,...await data<Passage[]>('bank/dialogues_extra')]:await data<Passage[]>('bank/stories_bank');
  const unique=Array.from(new Map<string,Passage>(items.map(p=>[p.titleEn,p])).values());
  if(request!==id)return;
  if(story>=unique.length)story=0;
  const p=unique[story]||unique[0];
  const lines=p.turns||p.paragraphs||[];
  const line=(s:string)=>s.split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/g).map((v,i)=>i%2?wordLink(v):e(v)).join('');
  $('body').innerHTML=`<div class="el-line">${shelfButtons()}
    <select id="el-story" aria-label="Chọn bài">${options(unique.map(it=>it.level+' · '+it.titleVi),story)}</select></div>
    <div class="el-banner"><small>${p.level} / ${story+1} TRONG ${unique.length}</small><h2>${e(p.titleEn)}</h2><p>${e(p.titleVi)}</p></div>
    <div class="el-line">${btn('Đóng vai với AI',`data-scene="${e(p.titleEn+' — '+lines.slice(0,2).map(l=>l.en).join(' ').slice(0,240))}"`,true)}${btn('Bật / tắt bản dịch','id="el-toggle"')}<small>Chọn từ trong bài để khám phá nghĩa</small></div>
    ${lines.map(l=>`<article><small>${e(l.speakerLabel||'')}</small><div class="el-text">${line(l.en)}</div><details><summary>Bản dịch</summary>${e(l.vi)}</details><div class="el-line">${speak(l.en)}</div></article>`).join('')}`;
  $('toggle').onclick=()=>{
    const all=$('body').querySelectorAll('details');const open=!all[0]?.open;
    all.forEach(v=>v.open=open);
  };
  const sel=$<HTMLSelectElement>('story');
  sel.onchange=()=>{story=Number(sel.value);openLab();};
}

let sentence=transformations[3][1],sourceText='',sourcePage=0,media:File|undefined;
let activity=0;
export function openSentence(s:string){sentence=s.slice(0,2000);mode=5;host.go('lab');}
export function retryAgreement(key:string){
  activity=Number(key.split(' · ')[1])-1;
  mode=7;host.go('lab');
}
function annotated(s:string){
  return s.split(/([A-Za-z]+(?:[-’'][A-Za-z]+)*)/g).map((w,i)=>i%2?wordLink(w):e(w)).join('');
}
async function explain(target:HTMLElement,text:string,purpose:string){
  target.textContent='Đang phân tích…';
  try{target.textContent=await host.analyse(text,purpose);}
  catch{target.textContent='Chưa kết nối được AI. Hãy kiểm tra cấu hình mô hình và thử lại.';}
}


// Gợi ý dựa trên phiên âm từ điển Mỹ, không suy cách phát âm từ chữ cái cuối.
async function phraseSounds(panel:HTMLElement,text:string){
  const words=text.match(/[A-Za-z]+(?:'[A-Za-z]+)*|[,.!?;:]/g)?.slice(0,32)||[];
  const phones=new Map<string,string[]>();
  // Tra một lần cho từng chữ đầu để tránh nạp lại cùng một tệp từ điển.
  const groups=new Set(words.filter(w=>/^[A-Za-z]/.test(w)).map(w=>w[0].toLowerCase()));
  for(const letter of groups){
    if(!panel.isConnected)return;
    const shard=await data<Record<string,Entry>>(letter);
    for(const w of words){
      const phon=shard[w.toLowerCase()]?.us?.[0];
      if(phon)phones.set(w,phon.split(' '));
    }
  }
  const lookup=words.map(w=>phones.get(w));
  if(!panel.isConnected)return;
  const joins:string[]=[];
  for(let i=1;i<words.length;i++){
    const a=lookup[i-1],b=lookup[i];
    if(!a||!b)continue;
    if(!/\d$/.test(a[a.length-1])&&/\d$/.test(b[0]))joins.push(words[i-1]+' '+words[i]);
  }
  if(!joins.length){panel.textContent='Chưa thấy cặp nối âm rõ trong dữ liệu phiên âm Mỹ của đoạn này.';return;}
  const notes=document.createElement('details');
  notes.innerHTML=`<summary>Gợi ý nối âm · ${joins.length} vị trí</summary><p>Khi không ngắt nhịp, phụ âm cuối có thể nối với nguyên âm đầu của từ sau. Nghe cả cụm rồi thử đọc chậm. Ngắt câu hoặc nhấn mạnh có thể làm thay đổi cách nối.</p>${joins.map(s=>btn(s.replace(' ','‿'),'data-hear="'+e(s)+'"')).join('')}<p>CMUdict · cách đọc Mỹ đầu tiên, tối đa 32 từ và dấu câu.</p>`;
  panel.replaceChildren(notes);notes.open=true;
}
async function renderSyntax(panel:HTMLElement,text:string,apply:(s:string)=>void){
  try{
    const {chunks,changeVoice,contextNotes}=await import('./englishSyntax');
    if(!panel.isConnected)return;
    const tokens=chunks(text),conversions=changeVoice(text);
    panel.innerHTML=`<small>Từ loại và vai trò dự đoán · kéo từ hoặc chọn hai từ để đổi chỗ</small>
      ${contextNotes(text).map(c=>`<p class="ew-clue"><b>${e(c.term)}</b> · ${e(c.note)}<br>${e(c.sample)} ${btn('Nghe ví dụ','data-hear="'+e(c.sample)+'"')}</p>`).join('')}
      <div class="ew-chips">${tokens.map((t,i)=>`<button type="button" draggable="true" data-token="${i}" data-pos="${t.pos}" aria-pressed="false" title="${e([t.role,t.title,t.lemma].filter(Boolean).join(' · '))}">${e(t.w)}<small>${e(t.role||t.title)}</small></button>`).join('')}</div>
      <div class="el-line">${conversions.map(([label,value],i)=>btn(label,'data-convert="'+i+'" title="'+e(value)+'"')).join('')}${btn('Nối âm','id="el-joins"')+btn('Thử câu đơn','id="el-demo"')+btn('Luyện nghe câu này','id="el-train"')}</div>
      <small>${conversions.length?'Chọn một dạng để phân tích lại.':'Đổi dạng hỗ trợ một số câu đơn có động từ và tân ngữ rõ ràng.'}</small>`;
    $('joins').onclick=()=>{
      const result=document.createElement('div');result.id='el-phonetic';
      $('phonetic')?.remove();panel.append(result);result.textContent='Đang tra phiên âm…';
      void phraseSounds(result,text).catch(()=>result.textContent='Chưa đọc được dữ liệu phiên âm.');
    };
    $('demo').onclick=()=>apply('She wrote the letter.');
    $('train').onclick=()=>{useWorkshopText(text,1);openLab(13);};
    panel.querySelectorAll<HTMLButtonElement>('[data-convert]').forEach((b,i)=>b.onclick=()=>apply(conversions[i][1]));
    let first=-1;
    const elements=panel.querySelectorAll<HTMLButtonElement>('[data-token]');
    function swap(i:number){
      if(first<0)return;
      const words=tokens.map(t=>t.w);
      if(first!==i){
        [words[first],words[i]]=[words[i],words[first]];
        apply(words.join(' ').replace(/\s+([.,!?;:])/g,'$1').replace(/\s+(n['’]t|['’](?:s|ve|re|ll|m|d))\b/gi,'$1'));
      }
      elements[first].setAttribute('aria-pressed','false');first=-1;
    }
    elements.forEach((b,i)=>{
      b.onclick=()=>{if(first>=0)return swap(i);first=i;b.setAttribute('aria-pressed','true');};
      b.ondragstart=ev=>{ev.stopPropagation();first=i;ev.dataTransfer?.setData('text/plain',tokens[i].w);};
      b.ondragover=ev=>{if(first>=0){ev.stopPropagation();ev.preventDefault();}};
      b.ondrop=ev=>{ev.preventDefault();ev.stopPropagation();swap(i);};
      b.ondragend=()=>{first=-1;elements.forEach(v=>v.setAttribute('aria-pressed','false'));};
    });
  }catch{panel.textContent='Chưa tải được mô hình từ loại. Phân tích sơ bộ vẫn có bên dưới.';}
}
function sentenceLab(){
  $('body').innerHTML=`<div class="el-title"><h2>Phân tích câu</h2><small>Nhập câu hoặc chọn mẫu để so sánh</small></div>
  <form id="el-analyse"><textarea id="el-raw" rows="3" maxlength="2000" aria-label="Câu tiếng Anh" required>${e(sentence)}</textarea>
  <div class="el-line"><button class="el-on">Phân tích tại máy</button>${btn('Phân tích sâu với AI','id="el-ask"')}${btn('Thử câu có lỗi','id="el-error"')}</div></form>
  <div id="el-result"></div><section id="el-ai" class="ea-answer"></section>
  <article><h3>So sánh câu điều kiện</h3><small>Chọn một ví dụ độc lập để xem ý nghĩa từng dạng.</small>
  <div class="el-line">${transformations.map(([label],i)=>btn(label,'data-example="'+i+'"')).join('')}</div>
  <div id="el-variant"></div></article>`;
  const field=$<HTMLTextAreaElement>('raw');
  const stack:string[]=[];
  function render(){
    sentence=field.value.trim();
    const {clauses,conditional,fixes}=inspectSentence(sentence);
    const alternatives=variations(sentence);
    const ai=document.createElement('section');ai.id='el-ai';ai.className='ea-answer';$('ai').replaceWith(ai);
    $('result').innerHTML=`<article id="el-syntax">Đang đọc cấu trúc câu…</article><article><small>Phân tích sơ bộ · chọn từ để tra nghĩa</small><div class="el-text">${annotated(sentence)}</div>
      <div class="el-line">${speak(sentence)}${btn('Đổi thì trên câu mẫu','data-section="2"')}</div>
      ${conditional>=0?`<h3>Có thể là câu điều kiện · ${transformations[conditional][0]}</h3><p>${transformations[conditional][2]}</p>`:''}
      <div class="el-tiles">${clauses.map(c=>`<div class="el-rule"><small>${c.role}</small><p>${e(c.p)}</p>
      ${c.subject?'Chủ ngữ · <b>'+e(c.subject)+'</b><br>':''}
      ${c.verb?'Dấu hiệu · <b>'+e(c.verb)+'</b>':''}
      ${c.object?'<p>Cụm theo sau · '+e(c.object)+'</p>':''}
      <h3>${c.kind||'Chưa nhận diện chắc chắn'}</h3>
      ${c.time?`<div class="ea-time">${periods.map(t=>`<span class="${t===c.time?'ea-active':''}">${t}</span>`).join('')}</div>`:''}
      <p>${c.why||'Dùng phân tích sâu để xem chức năng từng thành phần trong ngữ cảnh.'}</p></div>`).join('')}</div></article>
      ${alternatives.length?'<article><h3>Đổi câu của bạn</h3>'+alternatives.map((s,i)=>'<div class="el-rule"><small>Loại '+(i+1)+'</small><p>'+e(s)+'</p>'+e(transformations[i+1][2])+'<div class="el-line">'+speak(s)+'</div></div>').join('')+'</article>':''}
      ${fixes.map((f,i)=>`<article><small>Cần xem lại · ${f.topic}</small><h3>${e(f.revised)}</h3><p>${f.why}</p>${btn('Áp dụng gợi ý','data-fix="'+i+'"')}</article>`).join('')}`;
    const panel=$('syntax');
    if(stack.length){
      const undo=document.createElement('button');undo.type='button';undo.textContent='Hoàn tác';undo.id='el-undo';
      undo.onclick=()=>{field.value=stack.pop()!;render();};panel.after(undo);
    }
    void renderSyntax(panel,sentence,s=>{stack.push(sentence);field.value=s;render();});
    $('result').querySelectorAll<HTMLButtonElement>('[data-fix]').forEach((b,i)=>b.onclick=()=>{field.value=fixes[i].revised;render();});
  }
  $('analyse').onsubmit=ev=>{ev.preventDefault();render();};
  $('ask').onclick=()=>{
    if(!field.value.trim())return;
    render();
    void explain($('ai'),sentence,'Phân tích từng mệnh đề, chủ ngữ, động từ, tân ngữ, thì và mốc thời gian. Dịch, chỉ ra lỗi nếu có, giải thích vì sao, gợi ý cách nói tự nhiên, biến đổi câu theo ngữ cảnh và nêu nghĩa thay đổi thế nào.');
  };
  $('error').onclick=()=>{field.value='She don’t like coffee.';render();};
  $('body').querySelectorAll<HTMLButtonElement>('[data-example]').forEach((b,i)=>b.onclick=()=>{
    field.value=transformations[i][1];render();$('variant').textContent=transformations[i][2];
  });
  render();
}
function documents(){
  $('body').innerHTML=`<div class="el-title"><h2>Học từ tài liệu</h2><small>Nội dung trong phiên này</small></div>
  <article id="el-drop"><label for="el-file">Kéo thả hoặc chọn tệp</label>
  <input id="el-file" type="file" accept=".txt,.csv,.tsv,.md,.html,.htm,.eml,.srt,.vtt,.pdf,.docx,.pptx,image/*,audio/*,video/*">
  <p><small>Đọc tại máy tối đa 100 trang PDF có chữ hoặc 120.000 ký tự. Dán nội dung web hoặc email vào ô bên dưới. Ảnh, âm thanh và video cần bấm gửi riêng.</small></p>
  <div id="el-media"></div><p role="status" id="el-status"></p>
  <textarea id="el-doc" rows="5" maxlength="120000" placeholder="Dán đoạn tiếng Anh, nội dung trang web hoặc phụ đề…" aria-label="Văn bản học">${e(sourceText)}</textarea>
  <div class="el-line">${btn('Tạo bài học','id="el-start"',true)}${btn('Xóa nội dung','id="el-clear"')}</div></article>
  <div id="el-material"></div>`;
  const field=$<HTMLTextAreaElement>('doc'),root=$('drop'),status=$('status');
  let generation=0;
  field.oninput=()=>{generation++;sourceText=field.value;$('material').replaceChildren();};
  function render(){
    const sentences=splitSentences(sourceText);
    if(!sentences.length){status.textContent='Chưa tìm thấy câu tiếng Anh. Nếu là PDF scan, hãy thử ảnh trang.';return;}
    const words=sourceText.toLowerCase().match(/[a-z]{4,}/g)||[];
    const freq=new Map<string,number>();
    for(const w of words)freq.set(w,(freq.get(w)||0)+1);
    const top=[...freq].sort((a,b)=>b[1]-a[1]).slice(0,12);
    const start=sourcePage*6;
    status.textContent=sentences.length+' đoạn · '+freq.size+' từ khác nhau có ít nhất 4 chữ cái';
    $('material').innerHTML=`<article><b>Từ xuất hiện nhiều</b><div class="el-line">${top.map(([w,n])=>wordLink(w)+' × '+n).join(' ')}</div></article>
    <div class="el-line">${start?btn('Trang trước','id="el-prev"'):''} Trang ${sourcePage+1} / ${Math.ceil(sentences.length/6)} ${start+6<sentences.length?btn('Trang tiếp','id="el-more"'):''}</div>
    <div class="el-tiles">${sentences.slice(start,start+6).map((s,i)=>`<article><small>Đoạn ${start+i+1}</small><div class="el-text">${annotated(s)}</div>
    <div class="el-line">${speak(s)}${btn('Phân tích','data-line="'+i+'"')}${btn('Dịch với AI','data-translate="'+i+'"')}</div>
    <div class="ea-answer"></div>${s.match(/\b[a-z]{4,}\b/i)?btn('Tự kiểm tra','data-gap="'+i+'"'):''}</article>`).join('')}</div>`;
    if($('prev'))$('prev').onclick=()=>{sourcePage--;render();};
    if($('more'))$('more').onclick=()=>{sourcePage++;render();};
    $('material').querySelectorAll<HTMLButtonElement>('[data-line]').forEach(b=>b.onclick=()=>openSentence(sentences[start+Number(b.dataset.line)]));
    $('material').querySelectorAll<HTMLButtonElement>('[data-translate]').forEach(b=>b.onclick=()=>{
      void explain(b.closest('article')!.querySelector('.ea-answer')!,sentences[start+Number(b.dataset.translate)],'Dịch đoạn trích sang tiếng Việt tự nhiên. Nêu hai cụm từ đáng nhớ và cách dùng.');
    });
    $('material').querySelectorAll<HTMLButtonElement>('[data-gap]').forEach(b=>b.onclick=()=>{
      const card=b.closest('article')!,s=sentences[start+Number(b.dataset.gap)];
      const term=s.match(/\b[a-z]{4,}\b/i)![0];
      card.innerHTML=`<p>${e(s.replace(term,'_____'))}</p><form><input required placeholder="Khôi phục từ gốc" autocomplete="off"><button>Kiểm tra</button></form><small></small>`;
      card.querySelector('form')!.onsubmit=ev=>{
        ev.preventDefault();
        const ok=matchesSample(card.querySelector('input')!.value,term);
        card.querySelector('small')!.textContent=ok?'Đúng câu gốc.':'Bản gốc dùng '+term+'.';
      };
    });
  }
  async function load(file:File,send=false){
    const turn=++generation;
    status.textContent='Đang đọc…';
    media=undefined;$('media').replaceChildren();
    if(!send&&/^(audio|video|image)\//.test(file.type)){
      media=file;status.textContent='Chưa gửi tệp. Ảnh dùng Gemini, âm thanh dùng dịch vụ chép lời đã cấu hình. Với video chỉ gửi âm thanh nếu giải mã được.';
      $('media').innerHTML=btn('Gửi AI · '+file.name,'id="el-upload"');
      $('upload').onclick=()=>void load(file,true);
      return;
    }
    try{
      const value=send?await mediaText(file,host.vision()):await extractText(file);
      if(!root.isConnected||turn!==generation)return;
      sourceText=field.value=value.slice(0,120000);sourcePage=0;render();
    }catch(err){if(root.isConnected&&turn===generation)status.textContent='Không đọc được tệp. '+String(err).slice(0,180);}
  }
  const file=$<HTMLInputElement>('file');
  file.onchange=()=>{if(file.files?.[0])void load(file.files[0]);};
  root.addEventListener('english-file',async ev=>{
    const session=++generation;
    try{
      const dropped=await droppedFile((ev as CustomEvent<string>).detail);
      if(root.isConnected&&session===generation)await load(dropped);
    }catch{if(session===generation)status.textContent='Không đọc được tệp vừa thả. Dùng nút chọn tệp để thử lại.';}
  });
  root.ondragover=ev=>{ev.preventDefault();ev.stopPropagation();root.classList.add('ea-over');};
  root.ondragleave=()=>root.classList.remove('ea-over');
  root.ondrop=ev=>{ev.preventDefault();root.classList.remove('ea-over');const f=ev.dataTransfer?.files[0];if(f)void load(f);};
  $('clear').onclick=()=>{sourceText='';sourcePage=0;media=undefined;documents();};
  $('start').onclick=()=>{sourceText=field.value;sourcePage=0;render();};
  if(sourceText)render();
  if(media)void load(media);
}
async function agreementLab(id:number){
  const list=await data<string[][]>('agreement');
  if(id!==request)return;
  if(!list[activity])activity=0;
  let row=list[activity],task=agreement(row[0]);
  for(let i=0;!task&&i<list.length;i++){activity=(activity+1)%list.length;row=list[activity];task=agreement(row[0]);}
  if(!task)throw Error('No valid exercises');
  const current=task,number=activity;
  $('body').innerHTML=`<div class="el-banner"><small>HÒA HỢP CHỦ NGỮ VÀ ĐỘNG TỪ · ${number+1} / ${list.length}</small><h2>${e(current.prompt)}</h2><p>Chọn dạng phù hợp với chủ ngữ trong cùng thì.</p></div>
  <article><div class="el-line" id="el-choices">${current.options.map((s,i)=>btn(s,'data-agree="'+i+'"')).join('')}</div><div id="el-feedback"></div>
  <div class="el-line">${btn('Câu tiếp theo','id="el-next"')}${btn('Chọn ngẫu nhiên','id="el-random"')}</div>
  <small>Tatoeba · ${e(row[1])} · ${row[1].includes('@')?'CC BY 2.0 FR':'CC0'}</small></article>`;
  $('choices').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
    const ok=current.options[i]===current.verb;
    $('choices').querySelectorAll('button').forEach(t=>t.disabled=true);
    host.record({day:host.day(),skill:'Chia động từ',target:'Hòa hợp · '+(number+1),ok,answer:current.verb});
    if(ok)host.award();
    $('feedback').innerHTML=`<h3>${ok?'Chính xác':'Xem lại chủ ngữ'}</h3><p>${e(row[0])}</p>${e(current.note)}<div class="el-line">${speak(row[0])}${btn('Phân tích câu','id="el-deep"')}</div>`;
    $('deep').onclick=()=>openSentence(row[0]);
  });
  $('next').onclick=()=>{activity=(number+1)%list.length;openLab();};
  $('random').onclick=()=>{activity=Math.floor(Math.random()*list.length);openLab();};
}

type Expression=[string,string,string,string[]];
type Wiki={uk?:string;us?:string;origin?:string};
const sourceNote='<small>Wiktionary qua Kaikki · trích lọc và chuyển định dạng · CC BY-SA 4.0</small>';
const kindNames:Record<string,string>={collocation:'Kết hợp từ',idiom:'Thành ngữ',phrasal:'Cụm động từ',particle:'Động từ kèm tiểu từ · tham khảo'};
const natural:Record<string,string[][]>={
  make:[['make a decision','decide','Ra quyết định. Dùng decide khi cần diễn đạt gọn. Take a decision cũng gặp trong tiếng Anh Anh.'],['make a mistake','do homework','Make đi với mistake. Khi nói làm bài tập dùng do homework.'],['make up for','compensate for','Bù đắp. Compensate for thường trang trọng hơn.']],
  take:[['take a photo','make a film','Chụp ảnh thường dùng take, sản xuất phim thường dùng make.'],['take responsibility for','be responsible for','Take nhấn vào việc nhận trách nhiệm. Be diễn tả trạng thái.']],
  heavy:[['heavy rain','strong wind','Mưa lớn thường dùng heavy. Gió mạnh thường dùng strong.']],
  advice:[['give advice','advise someone','Advice là danh từ không đếm được, advise là động từ.']],
  do:[['do the dishes','make dinner','Do cho công việc rửa bát. Make cho việc chuẩn bị bữa tối.']],
  say:[['say something to me','tell me something','Tell thường đi liền với người nhận. Say cần to trước người nhận.']],
  borrow:[['borrow from','lend to','Borrow nhìn từ phía người mượn. Lend nhìn từ phía người cho mượn.']],
  job:[['a job','work','Job chỉ một công việc cụ thể. Work chỉ công việc nói chung, thường không đếm được.']]
};
let termQuery='',termKind='phrasal',termPage=0;
function expressionCard([kind,v,gloss,tags]:Expression){
  return `<article><small>${kindNames[kind]} ${e(tags.join(' · '))}</small><h3>${e(v)}</h3><p>${kind==='collocation'?'Nghĩa của '+e(tags[0])+' trong cụm · ':''}${e(gloss)}</p>
    <div class="el-line">${speak(v)}${btn('Ví dụ với AI','data-usage="'+e(v)+'"')}</div><div class="ea-answer"></div>
    <small>Wiktionary · ${e(kind==='collocation'?tags[0]:v)} · CC BY-SA 4.0</small></article>`;
}
async function phraseBook(id:number){
  const rows=(await Promise.all([data<Expression[]>('expressions'),data<Expression[]>('collocations')])).flat();
  if(id!==request)return;
  $('body').innerHTML=`<div class="el-title"><h2>Thư viện cụm từ</h2>${btn('Luyện từ trái nghĩa','data-section="9"',true)}${sourceNote}</div>
    <div class="el-line"><input id="el-term" placeholder="Tìm theo từ hoặc nghĩa tiếng Anh…" aria-label="Tìm cụm từ" value="${e(termQuery)}">
    <select id="el-kind" aria-label="Loại cụm">${Object.entries(kindNames).map(([k,v])=>`<option value="${k}" ${termKind===k?'selected':''}>${v}</option>`).join('')}</select></div>
    <div class="el-line">${['make','take','break','look','get'].map(w=>btn(w,'data-suggest="'+w+'"')).join('')}</div>
    <div id="el-terms"></div>
    <details><summary>Nguồn và giấy phép</summary><pre id="el-rights"></pre></details>`;
  const field=$<HTMLInputElement>('term'),select=$<HTMLSelectElement>('kind');
  function render(){
    termQuery=field.value;termKind=select.value;
    const q=termQuery.trim().toLowerCase();
    const list=rows.filter(([k,v,s])=>k===termKind&&(v.toLowerCase().includes(q)||s.toLowerCase().includes(q)));
    if(q)list.sort((a,b)=>Number(b[1].startsWith(q))-Number(a[1].startsWith(q)));
    const start=termPage*12;
    $('terms').innerHTML=`<div class="el-line"><small>${list.length.toLocaleString('vi-VN')} kết quả · trang ${termPage+1}</small>
      ${start?btn('Trước','id="el-back"'):''}${start+12<list.length?btn('Tiếp','id="el-forward"'):''}</div>
      <section class="el-tiles">${list.slice(start,start+12).map(expressionCard).join('')}</section>`;
    if($('back'))$('back').onclick=()=>{termPage--;render();};
    if($('forward'))$('forward').onclick=()=>{termPage++;render();};
  }
  field.oninput=select.onchange=()=>{termPage=0;render();};
  $('body').querySelectorAll<HTMLButtonElement>('[data-suggest]').forEach(b=>b.onclick=()=>{field.value=b.dataset.suggest!;termPage=0;render();});
  render();
  const rights=$('rights');
  void fetch('/dict/atlas/wiki-license.txt').then(r=>r.text()).then(v=>rights.textContent=v).catch(()=>rights.textContent='Wiktionary · CC BY-SA 4.0');
}

async function wordSupplement(w:string,container:HTMLElement){
  const [wiki,expressions,combos]=await Promise.all([/^[a-z]/.test(w)?data<Record<string,Wiki>>('wiki-'+w[0]):Promise.resolve({} as Record<string,Wiki>),data<Expression[]>('expressions'),data<Expression[]>('collocations')]);
  if(!container.isConnected)return;
  const d=Object.prototype.hasOwnProperty.call(wiki,w)?wiki[w]:undefined;
  const examples=expressions.filter(([,term])=>term===w||term.startsWith(w+' '));
  const affixes=WORD_FORMATION_AFFIXES.filter(a=>a.examples.toLowerCase().split(/[, ]+/).includes(w));
  const phrasal=PHRASAL_VERBS_REF.filter(a=>a.root===w||a.phrase===w);
  const usage=Object.prototype.hasOwnProperty.call(natural,w)?natural[w]:[];
  const combinations=combos.filter(r=>r[3][0]===w||r[1].toLowerCase()===w);
  container.innerHTML=`${d?`<article><div class="el-line">${d.uk?'<b>Anh · '+e(d.uk)+'</b>':''}${d.us?'<b>Mỹ · '+e(d.us)+'</b>':''}</div>
    ${d.origin?`<details><summary>Nguồn gốc từ</summary><p>${e(d.origin)}</p></details>`:''}${sourceNote}</article>`:''}
    ${affixes.map(a=>'<article><b>'+e(a.affix)+'</b><p>'+e(a.meaningVi)+'</p><small>'+e(a.examples)+'</small></article>').join('')}
    ${phrasal.length?'<article><h3>Cụm động từ · cách dùng</h3>'+phrasal.map(a=>'<div class="el-rule"><b>'+e(a.phrase)+' · '+e(a.meaningVi)+'</b><p>'+e(a.exampleEn)+'</p><small>'+e(a.synonymEn)+'</small><div class="el-line">'+speak(a.exampleEn)+'</div></div>').join('')+'</article>':''}
    ${usage.length?`<article><h3>Cách kết hợp tự nhiên</h3>${usage.map(([x,y,s])=>`<div class="el-line">${btn(x,'data-hear="'+e(x)+'"')}${btn(y,'data-hear="'+e(y)+'"')}</div><p>${e(s)}</p>`).join('')}</article>`:''}
    ${combinations.length?`<details><summary>Kết hợp từ có dẫn nghĩa · ${combinations.length}</summary>${combinations.map(expressionCard).join('')}</details>`:''}
    ${examples.length?`<details ${w.includes(' ')?'open':''}><summary>Thành ngữ và cụm liên quan · ${examples.length}</summary>${examples.slice(0,4).map(expressionCard).join('')}${btn('Xem thư viện','id="el-library"')}</details>`:''}`;
  const library=$('library');
  if(library)library.onclick=()=>{termQuery=w;termKind=examples[0][0];termPage=0;openLab(8);};
}
function initFinder(){
  const modal=document.getElementById('english-coach-modal')!;
  if(modal.querySelector('#el-find'))return;
  const shortcut=document.createElement('button');
  shortcut.type='button';shortcut.id='el-find';shortcut.textContent='Tìm · Ctrl K';shortcut.title='Tìm bài, tra từ hoặc phân tích câu';
  modal.querySelector('.eng-coach-kpi-strip')?.append(shortcut);
  const popup=document.createElement('dialog');popup.id='ea-finder';modal.append(popup);
  function show(start=''){
    popup.innerHTML=`<div class="ea-bar"><input id="el-query" maxlength="300" aria-label="Tra nhanh" placeholder="Gõ từ, câu hoặc tên bài học…" value="${e(start)}">${btn('Đóng','id="el-dismiss"')}</div><div id="el-found"></div>`;
    const input=$<HTMLInputElement>('query');
    const close=()=>popup.close();
    $('dismiss').onclick=close;
    function search(){
      const s=input.value.trim(),q=plain(s);
      const results=lessons.filter(l=>plain(l.title+' '+l.subtitle).includes(q)).slice(0,7);
      $('found').innerHTML=`${s?`<p id="el-brief"></p>${btn('Tra từ hoặc cụm · '+s,'id="el-lookup"')}${btn('Phân tích câu','id="el-parse"')}`:''}
      ${sections.map((name,i)=>plain(name).includes(q)?btn(name,'data-jump="'+i+'"'):'').join('')}
      ${results.map(l=>btn(grammarStage(l)+' · '+l.title,'data-id="'+e(l.id)+'"')).join('')}`;
      if(s){
        $('lookup').onclick=()=>{close();visitWord(s);};
        $('parse').onclick=()=>{close();openSentence(s);};
        const brief=$('brief');
        if(/^[a-z'-]+$/i.test(s))void entry(s.toLowerCase()).then(d=>brief.textContent=d.local?.[2]||d.senses?.[0]?.[1]||'').catch(()=>{});
      }
      $('found').querySelectorAll<HTMLButtonElement>('button[data-jump]').forEach(b=>b.onclick=()=>{close();mode=Number(b.dataset.jump);host.go('lab');});
      $('found').querySelectorAll<HTMLButtonElement>('button[data-id]').forEach(b=>b.onclick=()=>{
        close();topic=lessons.findIndex(l=>l.id===b.dataset.id);mapText='';scope='all';category=lessons[topic].category;mode=0;host.go('lab');
      });
    }
    input.oninput=search;
    input.onkeydown=ev=>{if(ev.key==='Enter'&&!ev.isComposing)$('found').querySelector('button')?.click();};
    search();popup.showModal();input.focus();input.select();
  }

  const menu=document.createElement('div');
  menu.id='ew-selection';menu.hidden=true;modal.append(menu);
  menu.innerHTML=btn('Tra từ','id="el-pop-word"')+btn('Phân tích','id="el-pop-parse"')+btn('Luyện','id="el-pop-train"');
  modal.addEventListener('pointerdown',ev=>{if(!menu.contains(ev.target as Node))menu.hidden=true;});
  modal.addEventListener('mouseup',ev=>{
    if(popup.open||(ev.target as HTMLElement).closest('input,button,textarea,select,header,.panel-header,#ew-selection'))return;
    const selection=window.getSelection(),text=selection?.toString().trim()||'';
    if(!selection?.rangeCount||!text||text.length>300||!modal.contains(selection.anchorNode))return;
    const rect=selection.getRangeAt(0).getBoundingClientRect(),box=modal.getBoundingClientRect();
    menu.hidden=false;
    menu.style.left=Math.max(6,Math.min(rect.left-box.left,box.width-menu.offsetWidth-10))+'px';
    menu.style.top=modal.scrollTop+(rect.bottom+menu.offsetHeight+12>box.bottom?rect.top-box.top-menu.offsetHeight-6:rect.bottom-box.top+6)+'px';
    $('pop-word').onclick=()=>{menu.hidden=true;visitWord(text);};
    $('pop-parse').onclick=()=>{menu.hidden=true;openSentence(text);};
    $('pop-train').onclick=()=>{menu.hidden=true;useWorkshopText(text,0);goWorkshop(13);};
  });
  modal.addEventListener('scroll',()=>menu.hidden=true,true);
  modal.addEventListener('keydown',ev=>{if(ev.key==='Escape')menu.hidden=true;});
  shortcut.onclick=()=>show();
  document.addEventListener('keydown',ev=>{
    if(!modal.getClientRects().length||popup.open||!(ev.ctrlKey||ev.metaKey)||ev.key.toLowerCase()!=='k')return;
    ev.preventDefault();ev.stopPropagation();show(window.getSelection()?.toString().trim().slice(0,300));
  },true);
  modal.addEventListener('dblclick',ev=>{
    if(popup.open||(ev.target as HTMLElement).closest('input,button,textarea,select,header,.panel-header'))return;
    const text=window.getSelection()?.toString().trim()||'';
    if(/^[a-z'-]{2,40}$/i.test(text))show(text);
  });
  window.addEventListener('english-coach-hidden',()=>popup.close());
}

let shelf='stories',excerpt=0,pairOffset=-1;
const shelfItems=[['stories','Bài đọc'],['dialogues','Hội thoại'],['extracts','Đọc ngắn'],['starters','Phản xạ']];
function shelfButtons(){
  return shelfItems.map(([key,name],i)=>btn(name,`id="el-${['read','talk','short','reflex'][i]}" data-shelf="${key}"`,key===shelf)).join('');
}
async function fragments(id:number){
  const pool=await data<string[][]>(shelf);
  if(id!==request)return;
  const speaking=shelf==='starters';
  if(excerpt>=pool.length)excerpt=0;
  const [s,vi,origin,translated]=pool[excerpt];
  $('body').innerHTML=`<div class="el-line">${shelfButtons()}</div>
  <div class="el-banner"><small>${speaking?'PHẢN XẠ HỘI THOẠI':'ĐỌC HIỂU NGẮN'} · ${excerpt+1} / ${pool.length.toLocaleString('vi-VN')}</small>
  <h2>${speaking?'Trả lời bằng một câu đầy đủ':'Diễn đạt lại theo cách của bạn'}</h2>
  <p>${speaking?'Nói thêm một chi tiết và đặt một câu hỏi tiếp nối.':'Xác định ý chính trước khi mở bản dịch.'}</p></div>
  <article><div class="el-text">${annotated(s)}</div>
  <div class="el-line">${speak(s)}${btn('Phân tích','id="el-examine"')}${speaking?btn('Hội thoại với AI','data-scene="'+e('Ask this question first and respond to my answer. '+s)+'"'):''}</div>
  <details><summary>Bản dịch tham khảo</summary>${e(vi)}</details><small>Tatoeba · ${e(origin)} / ${e(translated)} · CC BY 2.0 FR</small>
  <textarea rows="3" id="el_response" placeholder="Viết câu trả lời bằng tiếng Anh…" maxlength="1200"></textarea>
  <div class="el-line">${btn('Nhận xét với AI','id="el-assess"',true)}${btn('Đọc câu trả lời','id="el-myvoice"')}</div>
  <div id="el-feedback" class="ea-answer"></div></article>
  <div class="el-line">${btn('Trước','id="el-back"')}${btn('Tiếp','id="el-forward"')}${btn('Ngẫu nhiên','id="el-random"')}
  <input id="el-ex-search" type="search" aria-label="Tìm câu theo từ khóa" placeholder="Tìm câu theo từ khóa…"></div><div id="el-found-lines"></div>`;
  const input=document.getElementById('el_response') as HTMLTextAreaElement;
  $('assess').onclick=()=>{
    if(!input.value.trim()){$('feedback').textContent='Hãy nhập câu trả lời trước.';return;}
    void explain($('feedback'),JSON.stringify({prompt:s,response:input.value}),speaking?'Nhận xét câu trả lời có đúng trọng tâm không, sửa lỗi và hỏi tiếp một câu tiếng Anh.':'So sánh câu diễn đạt lại với ý gốc. Nêu chênh lệch nghĩa, sửa lỗi và đề xuất bản tự nhiên hơn.');
  };
  $('myvoice').onclick=()=>{if(input.value.trim())host.say(input.value.trim(),false);};
  $('examine').onclick=()=>openSentence(s);
  $('back').onclick=()=>{excerpt=(excerpt+pool.length-1)%pool.length;openLab();};
  $('forward').onclick=()=>{excerpt=(excerpt+1)%pool.length;openLab();};
  $('random').onclick=()=>{excerpt=Math.floor(Math.random()*pool.length);openLab();};
  const query=$<HTMLInputElement>('ex-search');
  query.oninput=()=>{
    const q=query.value.trim().toLowerCase();
    const results=q?pool.map((r,i)=>({r,i})).filter(({r})=>r[0].toLowerCase().includes(q)||r[1].toLowerCase().includes(q)).slice(0,10):[];
    $('found-lines').innerHTML=results.map(({r,i})=>btn(r[0],'data-excerpt="'+i+'"')).join('')||(q?'Không có câu phù hợp.':'');
    $('found-lines').querySelectorAll('button').forEach(b=>b.onclick=()=>{excerpt=Number(b.dataset.excerpt);openLab();});
  };
}
async function compareWords(id:number){
  const pairs=await data<string[][]>('opposites');
  if(id!==request)return;
  if(pairOffset<0)pairOffset=Math.max(0,pairs.findIndex(([a,b])=>a==='accept'&&b==='reject'));
  const [w,other,pos,def,back]=pairs[pairOffset];
  const clue=def.split(';"')[0].split('; "')[0].replace(new RegExp('\\b(?:'+w+'|'+other+')\\b','gi'),'_____');
  $('body').innerHTML=`<div class="el-title"><h2>Từ trái nghĩa</h2><small>WordNet · ${pairs.length.toLocaleString('vi-VN')} cặp theo nghĩa và từ loại</small></div>
  <article><div class="el-line">${btn('Về thư viện','id="el-to-library"')}${btn('Cặp khác','id="el-other"',true)}
  <input placeholder="Tìm theo từ…" id="el-ant" aria-label="Tìm cặp từ"></div>
  <div id="el-ant-list"></div><small>${e(pos)} · Chọn từ tương ứng với định nghĩa</small><h3>${e(clue)}</h3>
  <div class="el-line" id="el-pick">${(Math.random()>.5?[w,other]:[other,w]).map(v=>btn(v,'data-value="'+e(v)+'"')).join('')}</div>
  <div id="el-correct"></div></article>`;
  $('pick').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    const yes=b.dataset.value===w;
    $('pick').querySelectorAll('button').forEach(t=>t.disabled=true);
    host.record({day:host.day(),skill:'Trái nghĩa',target:w+' · '+other+' · '+pos,answer:w,ok:yes});
    if(yes)host.award();
    $('correct').innerHTML=`<h3>${yes?'Đúng':'Đáp án là '+e(w)}</h3>
    <div class="el-tiles"><div class="el-rule">${wordLink(w)}<p>${e(def)}</p>${speak(w)}</div>
    <div class="el-rule">${wordLink(other)}<p>${e(back||'Tra thêm các nghĩa trong từ điển.')}</p>${speak(other)}</div></div>`;
  });
  $('to-library').onclick=()=>openLab(8);
  $('other').onclick=()=>{pairOffset=Math.floor(Math.random()*pairs.length);openLab(9);};
  const filter=$<HTMLInputElement>('ant');
  filter.oninput=()=>{
    const q=filter.value.trim().toLowerCase();
    $('ant-list').innerHTML=q?pairs.map(([a,b],i)=>({a,b,i})).filter(o=>o.a.startsWith(q)||o.b.startsWith(q)).slice(0,10).map(o=>btn(o.a+' / '+o.b,'data-pair="'+o.i+'"')).join(''):'';
    $('ant-list').querySelectorAll('button').forEach(b=>b.onclick=()=>{pairOffset=Number(b.dataset.pair);openLab();});
  };
}
export async function retryPair(target:string){
  const pairs=await data<string[][]>('opposites');
  const index=pairs.findIndex(r=>r.slice(0,3).join(' · ')===target);
  if(index>=0){pairOffset=index;mode=9;host.go('lab');}
}
