import type {GrammarLessonItem} from './types';
import {models} from './grammarDepth';
import {comparisons} from './usageContrasts';
import {inspectSentence} from '../englishSentence';

export const activities=['Điền cụm từ','Xếp lại câu','Nghe và viết','Dịch sang Anh','Dịch sang Việt','Sửa lỗi','Viết lại câu','Ghép mệnh đề','Chọn nghĩa','Nhận diện cấu trúc','Hội thoại','Viết đoạn','Giải thích cách dùng','Đổi góc nhìn','Viết câu theo mẫu','Đọc và suy luận'];
export const plain=(s:string)=>s.trim().toLowerCase().replace(/’/g,"'").replace(/[.?!]+$/,'').replace(/\s+([,;:])/g,'$1').replace(/\s+/g,' ');
export function samples(l:GrammarLessonItem){
  const m=models.get(l.id);
  if(m)return m.forms.flatMap((structure,r)=>m.variants.map((_,c)=>({...m.make(r,c),structure,why:m.explain[r]})));
  const pair=comparisons.get(l.id)!;
  const rows=l.coreFormulas.map(f=>({en:f.exampleEn,vi:f.exampleVi,why:f.note||l.subtitle,structure:f.structure,focus:''}));
  return [...rows,...[pair.left,pair.right].map(s=>({...s,structure:s.focus,why:pair.why}))].map(s=>{
    const words=s.en.match(/[a-z]+(?:['’][a-z]+)*/gi)||[];
    const longest=words.slice().sort((a,b)=>b.length-a.length)[0]||s.en;
    return {...s,focus:s.focus||longest};
  }).filter(s=>s.en.trim()&&s.focus&&s.vi);
}
export function card(l:GrammarLessonItem,mode:number,idx:number){
  const rows=samples(l),s=rows[idx%rows.length];
  const fault=l.commonMistakes[idx%l.commonMistakes.length];
  const wrong=fault?.wrong||s.en.split(/\s+/).reverse().join(' ');
  const other=rows.find(t=>t.vi!==s.vi&&t.en!==s.en);
  const pair=comparisons.get(l.id)!;
  const cue=[
    s.en.replace(s.focus,'______')+' · '+s.vi,
    'Sắp xếp các từ theo câu mẫu · '+s.vi,
    'Nghe mẫu rồi viết lại câu tiếng Anh.',
    s.vi,s.en,
    fault?'Sửa câu sau · '+wrong:'Khôi phục trật tự câu · '+wrong,
    'Viết lại bằng cách diễn đạt khác và giữ nguyên ý · '+s.en,
    'Nối hai câu sau bằng liên từ hoặc mệnh đề phù hợp · '+s.en+' '+(other?.en||pair.right.en),
    s.en,'Nêu cấu trúc và vai trò của phần trong ngoặc · '+s.en.replace(s.focus,'['+s.focus+']'),
    'Viết một lượt đáp tự nhiên cho câu sau, rồi hỏi thêm một câu · '+s.en,
    'Viết 3–5 câu có dùng cấu trúc '+s.structure+' trong cùng một tình huống.',
    'So sánh cách dùng · '+pair.left.en+' / '+pair.right.en,
    'Kể lại tình huống ở một mốc thời gian hoặc từ góc nhìn khác · '+s.en,
    'Đặt một câu mới dùng '+s.structure+' và giải thích tình huống.',
    'Đọc câu, nêu điều có thể suy ra và một điều chưa đủ dữ kiện để kết luận · '+s.en
  ][mode];
  const target=mode===0?s.focus:mode===4||mode===8?s.vi:mode===5?fault?.right||s.en:mode===9?s.structure:mode===12?pair.why:s.en;
  const why=mode===5&&fault?fault.reason:s.why;
  return {s,cue,target,why,other,closed:mode<=2||mode===8,mode};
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
