import {rowPairs} from './rowContexts';
import type {GrammarLessonItem} from './types';
import {focusByRow} from './formulaFocus';
import {models,furtherPairs} from './grammarDepth';
import {comparisons} from './usageContrasts';
import {inspectSentence} from '../englishSentence';

export const activities=['Điền cụm từ','Xếp lại câu','Nghe và viết','Dịch sang Anh','Dịch sang Việt','Sửa lỗi','Viết lại câu','Ghép mệnh đề','Chọn nghĩa','Nhận diện cấu trúc','Hội thoại','Viết đoạn','Giải thích cách dùng','Đổi góc nhìn','Viết câu theo mẫu','Đọc và suy luận'];
export {plain} from './grammarAnswers';
export function samples(l:GrammarLessonItem){
  const m=models.get(l.id);
  if(m)return m.forms.flatMap((structure,r)=>m.variants.map((_,c)=>({...m.make(r,c),structure,why:m.explain[r]})));
  const pair=comparisons.get(l.id)!;
  const sides=[pair.left,pair.right];
  const rows=l.coreFormulas.map((f,i)=>({
    en:f.exampleEn,vi:f.exampleVi,why:f.note||l.subtitle,structure:f.structure,
    focus:focusByRow[l.id]?.[i]||sides.find(a=>a.en===f.exampleEn)?.focus||f.exampleEn
  }));
  // Giữ nguyên chỉ số hai câu cuối để các lượt ôn đã lưu không đổi mục tiêu.
  const extra=(rowPairs.get(l.id)||[]).map((p,i)=>({...p.right,structure:'Đối chiếu · '+l.coreFormulas[i].label,why:p.exception}));
  return [...rows,...sides.map(s=>({...s,structure:s.focus,why:pair.why})),...extra];
}

export function support(l:GrammarLessonItem,idx:number){
  const m=models.get(l.id);
  const width=m?.variants.length||1;
  const row=Math.floor(idx/width);
  const current=m?m.make(row,idx%width):samples(l)[idx];
  const bank=[comparisons.get(l.id)!,...furtherPairs.filter(p=>p.id===l.id)];
  const base=m?m.make(row,0).en:current.en;
  const extra=rowPairs.get(l.id);
  const selected=extra?.[row<l.coreFormulas.length?row:row-l.coreFormulas.length-2];
  const match=selected??bank.find(p=>p.left.en===base||p.right.en===base)??bank[0];
  const side=match.left.en===base?match.right:match.left;
  // Đổi cấu trúc nhưng giữ người, vật và tình huống của biến thể đang học.
  const other=m?.forms.findIndex((_,r)=>m.make(r,0).en===side.en)??-1;
  const companion=m&&other>=0?m.make(other,idx%width):side;
  const fault=m?.mistake?m.mistake(row,idx%width):l.id.startsWith('core-')?l.commonMistakes[Math.floor(row/2)]:
    l.commonMistakes.find(t=>t.right===current.en)??l.commonMistakes[idx%l.commonMistakes.length];
  const limit=m?.limits?.[row];
  const comparison=limit?{...match,exception:match.exception+' '+limit}:match;
  return {companion,comparison,pairNumber:bank.findIndex(p=>p===match||p.left.en===match.left.en&&p.right.en===match.right.en),fault};
}
export function card(l:GrammarLessonItem,mode:number,idx:number){
  const rows=samples(l),s=rows[idx%rows.length];
  const {fault,comparison:pair,companion}=support(l,idx%rows.length);
  const rewrite=l.id.startsWith('core-deep-')&&['ownership','cost','voice','despite','front','cause'].includes(l.id.slice(10));
  const wrong=fault?.wrong||s.en.split(/\s+/).reverse().join(' ');
  const other=rows.find(t=>t.en===companion.en&&t.vi!==s.vi)??rows.find(t=>t.vi!==s.vi&&t.en!==s.en);
  const cue=[
    s.en.replace(s.focus,'______')+' · '+s.vi,
    'Sắp xếp các từ theo câu mẫu · '+s.vi,
    'Nghe mẫu rồi viết lại câu tiếng Anh.',
    s.vi,s.en,
    fault?(fault.right===s.en?'Sửa câu sau · ':'Sửa lỗi cùng chủ đề · ')+wrong:'Khôi phục trật tự câu · '+wrong,
    rewrite?'Viết lại, giữ nguyên nghĩa theo mẫu '+l.coreFormulas[1-idx%2].structure+' · '+s.en:'Viết lại bằng cách diễn đạt khác và giữ nguyên ý · '+s.en,
    'Nối hai câu sau bằng liên từ hoặc mệnh đề phù hợp · '+s.en+' '+(other?.en||pair.right.en),
    s.en,'Nêu cấu trúc và vai trò của phần trong ngoặc · '+s.en.replace(s.focus,'['+s.focus+']'),
    'Viết một lượt đáp tự nhiên cho câu sau, rồi hỏi thêm một câu · '+s.en,
    'Viết 3–5 câu có dùng cấu trúc '+s.structure+' trong cùng một tình huống.',
    'So sánh cách dùng · '+s.en+' / '+companion.en,
    'Kể lại tình huống ở một mốc thời gian hoặc từ góc nhìn khác · '+s.en,
    'Đặt một câu mới dùng '+s.structure+' và giải thích tình huống.',
    'Đọc câu, nêu điều có thể suy ra và một điều chưa đủ dữ kiện để kết luận · '+s.en
  ][mode];
  const target=mode===0?s.focus:mode===4||mode===8?s.vi:mode===5?fault?.right||s.en:mode===6&&rewrite?companion.en:mode===9?s.structure:mode===12?pair.why:s.en;
  const why=mode===5&&fault?fault.reason:s.why;
  return {s,cue,target,why,other,closed:mode<=2||mode===8,mode,rewrite:mode===6&&rewrite?companion:undefined};
}
export function reviewLabel(l:GrammarLessonItem,mode:number,idx:number){
  return l.title+' · '+activities[mode]+' · '+(idx+1);
}
export function localFeedback(text:string){
  const result=inspectSentence(text);
  const hints=result.fixes.map(v=>v.why+' '+v.revised);
  if(!/[.!?]$/.test(text.trim()))hints.push('Kiểm tra dấu câu cuối câu.');
  if(/^[a-z]/.test(text.trim()))hints.push('Kiểm tra chữ hoa đầu câu.');
  return hints.join('\n')||'Chưa phát hiện lỗi theo các quy tắc cục bộ. Đối chiếu nghĩa, thì và ngữ cảnh với câu mẫu.';
}
export function timeline(t:number){
  const ref=[20,50,80][Math.floor(t/4)],aspect=t%4;
  const start=aspect===0?ref:aspect===1?ref-12:ref-18;
  const finish=aspect===0?ref:aspect===1?ref+12:aspect===2?ref-4:ref;
  return {ref,start,finish,description:['Sự việc hoặc thói quen ở mốc xét','Mốc xét nằm trong diễn biến','Kết quả được nhìn lại từ mốc xét','Thời lượng dẫn tới mốc xét'][aspect]};
}
