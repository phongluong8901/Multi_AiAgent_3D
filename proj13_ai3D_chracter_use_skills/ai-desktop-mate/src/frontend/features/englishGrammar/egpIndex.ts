import {profileLevels,profilePairs} from './egpExamples';
import {profileTopics,examples} from './grammarCoverage';
import {levels,type Stage} from './grammarExpansion';
import {normalizeSearch} from './grammarCatalog';

export type Point={ref:number;level:Stage;topic:string;lesson:string;pattern:string};
type Sentence={en:string;vi:string;focus:string};
export type ProfileCard={
  id:number;points:Point[];sample:Sentence;other:Sentence;
  why:string;limit:string;cue:string;search:string;
};

// Hai hàng nhận xét không có mô tả kỹ năng hay ví dụ trong bảng nguồn.
export const profileNotes:Record<number,{title:string;text:string;related:number}>={
  735:{title:'Bị động hoàn thành tiếp diễn',text:'The roof has been being repaired là dạng có thể tạo được nhưng ít dùng. Để nhấn thời lượng, thường viết Workers have been repairing the roof for a week hoặc The roof has been under repair for a week.',related:723},
  895:{title:'Đại từ sở hữu',text:'Mine thay cho cả cụm my + danh từ. So sánh This is my seat và This seat is mine. Không viết mine seat.',related:890}
};
const stages=new Map(levels.flatMap(level=>profileLevels[level].map(n=>[n,level] as const)));
const links=new Map(Object.entries(examples).flatMap(([id,refs])=>refs.map(n=>[n,id] as const)));
export function point(ref:number):Point{
  const [,topic,lesson,pattern]=[...profileTopics].reverse().find(([start])=>ref>=start)!;
  return {ref,level:stages.get(ref)!,topic,pattern,lesson:links.get(ref)??lesson};
}

// Một câu có thể minh họa nhiều thao tác. Chỉ gộp khi cả câu và vị trí cần điền trùng nhau.
export const profileByRef=new Map<number,ProfileCard>();
const tasks=new Map<string,ProfileCard>();
for(const [left,right,why,limit] of profilePairs){
  for(const [side,alt] of [[left,right],[right,left]] as const){
    const [en,vi,targets]=side;
    for(const [focus,refs] of targets){
      const key=en+'\n'+focus;
      for(const ref of refs){
        // Ví dụ phụ của cùng mã vẫn được giữ ở vế đối chiếu.
        if(profileByRef.has(ref))continue;
        let card=tasks.get(key);
        if(!card){
          card={id:ref,points:[],sample:{en,vi,focus},other:{en:alt[0],vi:alt[1],focus:alt[2][0][0]},
            why,limit,cue:en.replace(focus,'______'),search:normalizeSearch([focus,en,vi,why,limit].join(' '))};
          tasks.set(key,card);
        }
        card.points.push(point(ref));
        profileByRef.set(ref,card);
      }
    }
  }
}
export const profileCards=[...tasks.values()].sort((a,b)=>a.id-b.id);
export const profileLabel=(card:ProfileCard)=>'EGP '+card.id+' · Điền cụm từ';
export function selectProfile(query:string,level:string,topic=''){
  const term=normalizeSearch(query);
  const code=/^(?:egp\s*#?\s*|#)?(\d+)$/.exec(term);
  const matches: {card:ProfileCard;point:Point}[]=[];
  for(const card of profileCards){
    const item=card.points.find(p=>(!level||level==='all'||level.split('-').includes(p.level))&&(!topic||p.topic===topic)&&
      (!term||(code?p.ref===Number(code[1]):card.search.includes(term)||normalizeSearch(p.topic+' '+p.pattern).includes(term))));
    if(item)matches.push({card,point:item});
  }
  return matches;
}
