import { furtherPairs } from './englishGrammar/grammarDepth';
import { ENGLISH_GRAMMAR_LESSONS as lessons } from './englishGrammar';
import { comparisons } from './englishGrammar/usageContrasts';
import { contrasts } from './englishGrammar/soundContrasts';
export const modes=['Shadowing','Chép chính tả','Viết lại câu','Săn lỗi','Dịch hai chiều','Tranh luận','Viết truyện','Phản xạ','Thi thử','Daily Immersion'];
export const bands=['A1–A2','B1–B2','C1–C2'];
export const areas=['Ngữ pháp','Từ vựng','Đọc hiểu','Nghe'];
export type Check={area:number;band:number;context:string;prompt:string;options:string[];answer:number;why:string;lesson?:string};
const passages:[number,string,string,string,string,string,string][]=[
 [0,'Meet me outside the library at half past four.','When should you meet?','4:30','4:15','5:30','Half past four là bốn giờ rưỡi.'],
 [0,'Our shop opens at nine every day except Sunday. On Sundays we open at ten.','What time does the shop open on Sunday?','10:00','9:00','It is closed.','Except báo hiệu ngoại lệ.'],
 [0,'I usually cycle, but I took a bus today because it was raining.','How did the speaker travel today?','By bus','By bike','On foot','But chuyển từ thói quen sang sự việc hôm nay.'],
 [0,'Please bring your notebook. We have enough pencils for everybody.','What should you bring?','A notebook','A pencil','Both items','Bring chỉ thứ cần mang theo.'],
 [0,'I left the keys on the desk, next to a blue cup.','Where are the keys?','Beside a cup','In a cup','Under the desk','Next to đồng nghĩa với beside.'],
 [1,'The workshop was due to start at noon. A delayed flight pushed it back by an hour.','When will the workshop start?','One in the afternoon','Eleven in the morning','Noon','Push back ở đây nghĩa là dời muộn hơn.'],
 [1,'You can borrow the camera as long as you return it before Friday.','What is the condition?','Give it back by Thursday night','Keep it until Friday evening','Pay a deposit','As long as đặt điều kiện. Before Friday loại trừ ngày thứ Sáu.'],
 [1,'We nearly missed the train. Luckily the driver waited for us.','What actually happened?','They caught the train.','They missed it.','They changed trains.','Nearly missed có nghĩa là suýt lỡ.'],
 [1,'I used to avoid presentations. Now I volunteer to speak whenever I can.','What changed?','The speaker is more willing to speak.','The speaker stopped volunteering.','The speaker avoids large rooms.','Used to diễn tả thói quen đã thay đổi.'],
 [1,'The price covers accommodation and breakfast. All other meals cost extra.','What is included?','A room and breakfast','All meals','Only a room','Covers ở đây nghĩa là bao gồm trong giá.'],
 [2,'Hardly had the proposal been circulated when several departments requested revisions.','What does the speaker emphasize?','How quickly people reacted','How little interest there was','How long circulation took','Hardly had … when nhấn mạnh hai sự việc xảy ra sát nhau.'],
 [2,'The results are promising, albeit based on a sample too small to justify a firm conclusion.','Which description fits the position?','Cautiously optimistic','Entirely dismissive','Unconditionally confident','Albeit giới thiệu giới hạn của nhận định.'],
 [2,'Had the team consulted local residents earlier, some of the objections might have been avoided.','What can be inferred?','Earlier consultation could have helped.','Every objection was resolved.','No one objected.','Might have diễn tả khả năng trong quá khứ giả định.'],
 [2,'Far from being a minor inconvenience, the delay called the viability of the entire plan into question.','What was at stake?','Whether the plan could work','Only the timetable','The popularity of the project','Far from phủ định cách xem nhẹ vấn đề.'],
 [2,'The committee stopped short of endorsing the proposal, despite acknowledging its potential.','What did the committee do?','Recognised potential without approval','Approved the proposal','Rejected its potential outright','Stop short of nghĩa là chưa đi đến hành động được nêu.']
];
export const assessment:Check[]=passages.map(([band,context,prompt,a,b,c,why],i)=>({area:i%2?2:3,band,context,prompt,options:[a,b,c],answer:0,why}));
for(const l of lessons){
  for(const d of l.quickDrills){
    if(!d.options[d.answerIndex]||new Set(d.options).size!==d.options.length)continue;
    assessment.push({area:l.category==='pronunciation_vocab'?1:0,band:['A1-A2','B1-B2','C1-C2'].indexOf(l.level),context:'',prompt:d.prompt,answer:d.answerIndex,options:d.options,why:d.explanationVi,lesson:l.id});
  }
}
const vocab:[number,string,string,string,string,string][]=[
 [0,'You wear these on your feet.','shoes','gloves','hats','Shoes là giày.'],
 [0,'The day after Monday is …','Tuesday','Sunday','Thursday','Thứ Ba là Tuesday.'],
 [0,'Choose the opposite of cheap.','expensive','empty','easy','Expensive diễn tả giá cao.'],
 [1,'I will … you my umbrella.','lend','borrow','owe','Lend là đưa cho người khác mượn.'],
 [1,'The new rule will … everyone.','affect','effective','affected','Sau will dùng động từ nguyên thể.'],
 [1,'We have to … a decision.','make','do','put','Make a decision là kết hợp từ thông dụng.'],
 [2,'The evidence was too … to support a definitive claim.','inconclusive','decisive','compelling','Inconclusive cho biết bằng chứng chưa đủ để kết luận.'],
 [2,'Choose a synonym for mitigate in “mitigate the impact”.','alleviate','exacerbate','anticipate','Cả mitigate và alleviate đều mang nghĩa làm giảm nhẹ.'],
 [2,'A tacit agreement is …','understood without being stated','formally signed','openly contested','Tacit là ngầm hiểu.']
];
for(const [band,prompt,a,b,c,why] of vocab)assessment.push({area:1,band,prompt,context:'',answer:0,options:[a,b,c],why});
export type Result={index:number;correct:boolean};
export function nextCheck(results:Result[],start=0){
  const area=(start+results.length)%areas.length;
  const previous=results.filter(r=>assessment[r.index].area===area);
  const last=previous[previous.length-1];
  const target=last?Math.min(2,Math.max(0,assessment[last.index].band+(last.correct?1:-1))):1;
  const options=assessment.map((q,index)=>({q,index})).filter(({q})=>q.area===area&&!results.some(r=>assessment[r.index].prompt===q.prompt));
  const delta=Math.min(...options.map(({q})=>Math.abs(q.band-target)));
  const pool=options.filter(({q})=>Math.abs(q.band-target)===delta);
  return pool[Math.floor(Math.random()*pool.length)]?.index??-1;
}
export function profile(results:Result[]){
  return areas.map((area,i)=>{
    const rows=results.filter(r=>assessment[r.index]?.area===i);
    const correct=rows.filter(r=>r.correct).length;
    const sample=rows.reduce((s,r)=>s+assessment[r.index].band,0);
    const level=rows.length?Math.min(2,Math.max(0,Math.round((sample+2*correct-rows.length)/rows.length))):1;
    return {area,correct,total:rows.length,level};
  });
}
export const concepts=[
 ['see','nhận thấy bằng mắt','I can see the bridge.','Có thể thấy mà không chủ động tìm.'],
 ['look','hướng mắt có chủ đích','Look at the bridge.','Dùng look at khi có đối tượng.'],
 ['watch','theo dõi chuyển động','We watched the boats go by.','Nhấn vào diễn biến qua thời gian.'],
 ['stare','nhìn chằm chằm','He stared at the screen.','Có thể gây cảm giác bất lịch sự khi nhìn người khác.'],
 ['glance','liếc nhanh','She glanced at her watch.','Thời gian nhìn rất ngắn.'],
 ['gaze','nhìn chăm chú','They gazed at the stars.','Thường đi kèm cảm xúc hoặc sự suy tư.'],
 ['peek','nhìn hé hoặc lén nhìn','She peeked through the curtains.','Thường nhìn qua khe hoặc tránh bị phát hiện.']
];
export const pairs=lessons.flatMap(l=>{
  const p=comparisons.get(l.id);
  return p?[{name:l.title,category:l.category,id:l.id,...p}]:[];
}).concat(furtherPairs);
export const sounds=Object.values(contrasts).flat();
export const forms=[
 ['act','Latin · agere, actum · làm, hành động',['action','active','actor','react','activity','inactive']],
 ['spect','Latin · specere · nhìn',['inspect','respect','spectator','prospect','perspective']],
 ['port','Latin · portare · mang, chở',['transport','import','export','portable','porter']],
 ['scrib / script','Latin · scribere · viết',['describe','inscribe','script','manuscript','transcript']],
 ['dict','Latin · dicere · nói',['predict','dictate','dictionary','contradict']],
 ['phon','Hy Lạp · phōnē · âm thanh, giọng nói',['phone','telephone','microphone','phonetic','symphony']],
 ['graph','Hy Lạp · graphein · viết, vẽ',['graphic','photograph','biography','autograph','paragraph']],
 ['bio','Hy Lạp · bios · sự sống',['biology','biography','biochemistry','biosphere','biodegradable']],
 ['tele','Hy Lạp · tēle · ở xa',['telescope','telephone','television','telegraph']],
 ['vis / vid','Latin · videre · nhìn',['visible','vision','video','invisible','revise']]
] as const;
