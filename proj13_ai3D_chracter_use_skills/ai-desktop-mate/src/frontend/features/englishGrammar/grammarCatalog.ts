import type { GrammarLessonItem as Lesson } from './types';
import { levels, units, type Stage } from './grammarExpansion';

// Bậc khởi học gợi ý cho cả bài. Giữ level gốc để các lộ trình cũ vẫn đọc được.
const placement: Partial<Record<Stage,string>> = {
  A1:'gr-roadmap-method gr-persons-pronouns gr-nouns-quantifiers gr-articles gr-adjectives-order gr-five-sentence-patterns usage-a-an usage-in-on usage-much-many usage-some-any contrast-1 contrast-2 contrast-3 contrast-5 time-0 time-4 time-5',
  A2:'gr-comparisons gr-adverbs-position gr-prepositions-conjunctions time-6 contrast-18 contrast-19 contrast-20',
  B2:'gr-tenses-matrix-sequence gr-wishes-subjunctive gr-noun-adverb-clauses gr-causative-structures gr-sva-mastery gr-unreal-past-as-if gr-ielts-task1-trends gr-sentence-transformation gr-parallelism-dangling gr-business-tech-writing usage-historic-historical usage-assure-ensure usage-economic-economical time-3 time-10 time-11 passive-1 passive-2 passive-5 passive-6 passive-10 contrast-17 contrast-21 contrast-22 contrast-23 contrast-24 contrast-25 contrast-26 contrast-31 contrast-36 contrast-39 contrast-41 contrast-42 contrast-46 contrast-49 contrast-50 contrast-58 contrast-62',
  C2:'contrast-68 contrast-73 contrast-74 contrast-77 contrast-78 contrast-81'
};
const assigned=new Map<string,Stage>();
for(const level of levels)for(const id of placement[level]?.split(' ')||[])assigned.set(id,level);
export function stage(l:Lesson):Stage {
  if(l.id.startsWith('core-'))return units[l.id.slice(5)].level;
  if(l.id.startsWith('practice-'))return levels[Number(l.id.slice(-1))];
  return assigned.get(l.id)??(l.level==='A1-A2'?'A2':l.level==='B1-B2'?'B1':'C1');
}
export function atLevel(l:Lesson,level:string){
  return !level||level==='all'||level===stage(l)||level===l.level;
}

export type FormRef={lesson:Lesson;row:number};
export type Family={key:string;title:string;items:FormRef[]};
const tenseMap:Record<string,number[]>={
  'gr-tenses-past':[0,1,2,3],
  'gr-tenses-present':[4,5,6,7],
  'gr-tenses-future':[8,-1,9,10,11]
};
export const normalizeSearch=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/\s+/g,' ').trim();

// Không xóa bản ghi cũ. Mỗi biến thể vẫn trỏ tới đúng bài, ví dụ và lịch ôn.
export function families(lessons:Lesson[]){
  const groups=new Map<string,Family>();
  for(const lesson of lessons)lesson.coreFormulas.forEach(({structure},row)=>{
    const id=lesson.id;
    const time=tenseMap[id]?.[row];
    const frame=id.startsWith('frame-');
    const key=frame?'frame:'+lesson.title.split(' + ').slice(1).join(' + '):
      time>=0?'time-'+time:/^(time|passive)-\d+$/.test(id)?id:
      'form:'+structure.trim().replace(/\s+/g,' ');
    let group=groups.get(key);
    if(!group){
      const title=frame?'V + '+key.slice(6):key.startsWith('form:')?structure.trim():lessons.find(l=>l.id===key)?.title||structure;
      group={key,title,items:[]};
      groups.set(key,group);
    }
    group.items.push({lesson,row});
  });
  return [...groups.values()].sort((a,b)=>b.items.length-a.items.length||a.title.localeCompare(b.title,'vi'));
}
