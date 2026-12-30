import {stage} from './englishGrammar/grammarCatalog';
import { ENGLISH_GRAMMAR_LESSONS as lessons, GRAMMAR_CATEGORIES as groups } from './englishGrammar';
import { reviewList, offsetDay, retention, type Attempt } from './englishReview';
const route:Record<string,string[]>={
  persons_pronouns:['roadmap'],nouns_articles:['roadmap'],verbs_modals:['persons_pronouns'],
  tenses:['verbs_modals'],adj_adv:['nouns_articles'],passive_reported:['tenses'],
  conditionals_wishes:['tenses'],clauses_syntax:['verbs_modals','prepositions_conj'],
  prepositions_conj:['nouns_articles'],pronunciation_vocab:['roadmap'],writing_exam:['clauses_syntax','adj_adv','pronunciation_vocab']
};
export function pathTo(category:string){
  const visited=new Set<string>();
  function visit(c:string){if(visited.has(c))return;for(const p of route[c]||[])visit(p);visited.add(c);}
  visit(category);
  return Array.from(visited);
}
export function lessonResults(history:Attempt[]){
  const latest=new Map<string,boolean>();
  const structured=new Map<string,boolean>();
  // Bảng câu hỏi cũ và lịch ôn hoạt động độc lập với giới hạn 500 lượt gần đây.
  let saved:Record<string,number>={};
  try{saved=JSON.parse(localStorage.getItem('mate_eng_grammar_progress_v1')||'{}').drillAnswers||{};}catch{/* Phiên trình duyệt riêng tư */}
  const due=new Set<string>(),scheduledPractice=new Set<string>();
  const titleOf=(target:string)=>target.split(' · ').slice(0,-2).join(' · ');
  for(const a of history){
    if(a.skill==='Ngữ pháp'&&!latest.has(a.target))latest.set(a.target,a.ok);
    if(a.skill==='Luyện cấu trúc'&&!structured.has(a.target))structured.set(a.target,a.ok);
  }
  for(const r of reviewList()){
    if(r.skill==='Ngữ pháp')due.add(r.target);
    if(r.skill==='Luyện cấu trúc'){
      scheduledPractice.add(titleOf(r.target));
      if(!structured.has(r.target))structured.set(r.target,r.ok);
    }
  }
  const practice=new Map<string,boolean[]>();
  for(const [target,ok] of structured){
    const title=titleOf(target),rows=practice.get(title)||[];
    rows.push(ok);practice.set(title,rows);
  }
  return lessons.map(l=>{
    const answers=l.quickDrills.map((d,i)=>{
      const value=saved[l.id+':'+i];
      return latest.get(d.prompt)??(Number.isInteger(value)?value===d.answerIndex:undefined);
    }).filter((a):a is boolean=>a!==undefined);
    const right=answers.filter(Boolean).length,extra=practice.get(l.title)||[];
    return {right,tried:answers.length,total:l.quickDrills.length,weak:right<answers.length||extra.includes(false),
      practice:extra.length,practiceRight:extra.filter(Boolean).length,
      scheduled:scheduledPractice.has(l.title)||l.quickDrills.some(d=>due.has(d.prompt))};
  });
}
export function renderRoutes(matches:number[],category:string,history:Attempt[],view:string,pick:(cat:string,t:number)=>void,escape:(s:string)=>string){
  const results=lessonResults(history);
  const root=document.getElementById('el-routes')!;
  const steps=category==='all'?[]:pathTo(category);
  const path=steps.map(id=>groups.find(g=>g.id===id)).filter(g=>!!g);
  root.innerHTML=path.length?'<small>Lộ trình gợi ý đến chủ điểm đã chọn</small><div class="el-line">'+path.map((g,i)=>'<button type="button" data-step="'+g.id+'">'+(i+1)+'. '+escape(g.label)+'</button>').join('')+'</div>':'';
  if(view!=='3D'){
    const cards=groups.slice(1).map(g=>{
      const items=matches.filter(i=>lessons[i].category===g.id);
      if(!items.length)return '';
      const done=items.filter(i=>results[i].tried).length;
      const weak=items.filter(i=>results[i].weak).length;
      const title=escape(g.label)+' · '+done+'/'+items.length;
      const children=items.map(i=>{
        const r=results[i];
        return '<button type="button" data-leaf="'+i+'">'+escape(lessons[i].title)+' <small>'+(r.tried?r.right+'/'+r.total+' đúng':stage(lessons[i]))+(r.weak?' · Cần ôn':'')+'</small></button>';
      }).join('');
      if(view==='Cây')return '<details '+(category!=='all'?'open':'')+'><summary>'+title+'</summary><div class="ea-branch">'+children+'</div></details>';
      return '<article><button type="button" data-step="'+g.id+'">'+title+'</button><progress max="'+items.length+'" value="'+done+'"></progress><small>'+weak+' bài còn lỗi</small>'+(category!=='all'?'<div class="ea-branch">'+children+'</div>':'')+'</article>';
    }).join('');
    if(view==='2D'&&category==='all')root.innerHTML+=flatGraph(matches,results);
    else root.innerHTML+='<section class="'+(view==='2D'?'ea-grid':'')+'">'+(cards||'Không có bài phù hợp.')+'</section>';
  }
  root.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(b=>b.onclick=()=>pick(b.dataset.step!,-1));
  root.querySelectorAll<HTMLButtonElement>('[data-leaf]').forEach(b=>b.onclick=()=>pick(lessons[Number(b.dataset.leaf)].category,Number(b.dataset.leaf)));
}
export function progressView(history:Attempt[],day:string,esc:(s:string)=>string){
  const axes=['Ngữ pháp','Từ vựng','Ôn từ','Nghe','Nói','Điền từ','Ứng dụng','Chia động từ','Trái nghĩa'];
  const xy=(i:number,k:number)=>[165+Math.sin(i*Math.PI*2/axes.length)*k,135-Math.cos(i*Math.PI*2/axes.length)*k];
  const poly=(r:number[])=>r.map((v,i)=>xy(i,v).join(',')).join(' ');
  const scores=axes.map(skill=>{
    const a=history.filter(h=>h.skill===skill);
    return a.length?a.filter(h=>h.ok).length/a.length:null;
  });
  const radar='<svg viewBox="0 0 330 272" role="img" aria-label="Tỷ lệ trả lời đúng theo kỹ năng">'+[25,50,75,100].map(v=>'<polygon fill="none" stroke="currentColor" opacity=".17" points="'+poly(axes.map(()=>v))+'"/>').join('')+
    '<polygon points="'+poly(scores.map(s=>(s||0)*100))+'" fill="#3898ff40" stroke="#51b7ff" stroke-width="2"/>'+
    axes.map((s,i)=>{const [x,y]=xy(i,118);return '<text x="'+x+'" y="'+y+'" font-size="10" text-anchor="middle" fill="currentColor">'+s+'<tspan x="'+x+'" dy="12">'+(scores[i]===null?'—':Math.round(scores[i]!*100)+'%')+'</tspan></text>';}).join('')+'</svg>';
  const tracked=reviewList().filter(r=>r.card);
  const forecast=tracked.length?Array.from({length:15},(_,i)=>tracked.reduce((n,r)=>n+retention(r,offsetDay(day,i)),0)/tracked.length):[];
  const curve=forecast.length?'<svg viewBox="0 0 300 112" role="img" aria-label="Xác suất nhớ trung bình theo FSRS trong 14 ngày"><path d="M18 6V88H284" fill="none" stroke="currentColor" opacity=".4"/><polyline fill="none" stroke="#23b99d" stroke-width="3" points="'+forecast.map((n,i)=>(18+i*19)+','+(88-n*79)).join(' ')+'"/><text x="16" y="105" font-size="11" fill="currentColor">Hôm nay '+Math.round(forecast[0]*100)+'%</text><text x="200" y="105" font-size="11" fill="currentColor">14 ngày '+Math.round(forecast[14]*100)+'%</text></svg>':'<p>Biểu đồ sẽ hiện sau khi có mục ôn bằng FSRS.</p>';
  const recent=history.filter(a=>a.day>=offsetDay(day,-6));
  const weekly=axes.map(skill=>({skill,errors:recent.filter(a=>a.skill===skill&&!a.ok).length})).sort((a,b)=>b.errors-a.errors);
  return '<div class="es-grid ea-stats"><article class="es-card"><small>Độ chính xác · 500 lượt gần nhất</small>'+radar+'<small>Dấu gạch ngang nghĩa là chưa có dữ liệu. Nói đo độ khớp lời.</small></article><article class="es-card"><small>7 ngày gần nhất</small><h3>'+recent.length+' lượt · '+new Set(recent.map(a=>a.day)).size+' ngày học</h3><p>'+(weekly[0].errors?'Nên luyện '+esc(weekly[0].skill)+' trước. Bạn có '+weekly[0].errors+' lần chưa đạt ở mục này.':'Hãy thử một bài ở kỹ năng chưa có dữ liệu.')+'</p><small>Dự báo nếu không ôn thêm · '+tracked.length+' mục FSRS</small>'+curve+'</article></div>';
}
// Mỗi mã CEFR-J được dẫn sang một nhóm kiến thức cùng chủ đề.
// Đây là quan hệ chủ đề. Không mặc định một bài đã dạy tất cả biến thể.
const referenceGroups:Record<string,string>={
  PP:'persons_pronouns',PGEN:'persons_pronouns',PPO:'persons_pronouns',PPOS:'persons_pronouns',
  PREFL:'persons_pronouns',PIND:'persons_pronouns',PREF:'persons_pronouns',P:'persons_pronouns',
  DT:'nouns_articles',NN:'nouns_articles',QUANT:'nouns_articles',EX:'nouns_articles',
  RB:'adj_adv',COMP:'adj_adv',RBDEG:'adj_adv',VN:'adj_adv',
  IN:'prepositions_conj',CC:'prepositions_conj',PREP:'prepositions_conj',
  V:'verbs_modals',MD:'verbs_modals',VG:'verbs_modals',TO:'verbs_modals',CAUS:'verbs_modals',PERC:'verbs_modals',
  TA:'tenses',PHV:'pronunciation_vocab',PASS:'passive_reported',INDSP:'passive_reported',SUBJ:'conditionals_wishes'
};
export function referenceCategory(code:string){return referenceGroups[code]||'clauses_syntax';}
export function tutorContext(history:Attempt[]){
  const groups=new Map<string,{label:string;wrong:number;ok:number}>();
  for(const a of history){
    const lesson=a.skill==='Ngữ pháp'?lessons.find(l=>l.quickDrills.some(d=>d.prompt===a.target)):undefined;
    const label=lesson?.title||a.skill;
    const g=groups.get(label)??{label,wrong:0,ok:0};
    if(a.ok)g.ok++;else g.wrong++;
    groups.set(label,g);
  }
  return [...groups.values()].filter(g=>g.wrong>0).sort((a,b)=>b.wrong-a.wrong).slice(0,4);
}

function flatGraph(matches:number[],results:ReturnType<typeof lessonResults>){
  const columns=[
    ['roadmap'],['persons_pronouns','nouns_articles','pronunciation_vocab'],
    ['verbs_modals','prepositions_conj','adj_adv'],['tenses','clauses_syntax'],
    ['passive_reported','conditionals_wishes','writing_exam']
  ];
  const names:Record<string,string>={roadmap:'Lộ trình',persons_pronouns:'Đại từ',nouns_articles:'Danh từ',pronunciation_vocab:'Từ & âm',verbs_modals:'Động từ',prepositions_conj:'Giới từ',adj_adv:'Tính từ',tenses:'Các thì',clauses_syntax:'Mệnh đề',passive_reported:'Bị động',conditionals_wishes:'Điều kiện',writing_exam:'Viết câu'};
  const coords=new Map<string,[number,number]>();
  columns.forEach((col,i)=>col.forEach((c,j)=>coords.set(c,[10+20*i,(j+.5)*100/col.length])));
  let edges='',nodes='';
  for(const [c,[x,y]] of coords){
    const indices=matches.filter(i=>lessons[i].category===c);
    for(const p of route[c]||[]){
      const [sx,sy]=coords.get(p)!;
      edges+='<path d="M'+sx+' '+sy+' C'+(sx+10)+' '+sy+' '+(x-10)+' '+y+' '+x+' '+y+'"/>';
    }
    const count=indices.filter(i=>results[i].tried).length;
    nodes+='<button type="button" data-step="'+c+'" style="left:'+x+'%;top:'+y+'%" '+(!indices.length?'disabled':'')+'>'+names[c]+'<progress max="'+Math.max(1,indices.length)+'" value="'+count+'"></progress><small>'+count+' / '+indices.length+'</small></button>';
  }
  return '<div class="ea-diagram"><div><svg viewBox="0 0 100 100" preserveAspectRatio="none" stroke="currentColor" stroke-width=".35" fill="none" aria-hidden="true">'+edges+'</svg>'+nodes+'</div></div>';
}
