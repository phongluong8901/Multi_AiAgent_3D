import {units} from './grammarExpansion';
import type { GrammarFormulaRow, GrammarLessonItem, GrammarLevel } from './types';
import { comparisons, type Comparison } from './usageContrasts';
import { frames,compose,actions } from '../englishTimeline';
import { verbRows } from './verbPatterns';
import { correctionCues,contrastsByTopic } from './grammarPairs';

type Lesson=GrammarLessonItem;
type Sample={en:string;vi:string;focus:string};
export type Model={limits?:string[];mistake?:(row:number,col:number)=>Lesson['commonMistakes'][number];forms:string[];names:string[];explain:string[];variants:string[];make:(row:number,col:number)=>Sample};
export const models=new Map<string,Model>();
export const extensions:Lesson[]=[];
export const furtherPairs:{id:string;name:string;category:Lesson['category'];left:Sample;right:Sample;why:string;exception:string}[]=[];
const cap=(v:string)=>v.charAt(0).toUpperCase()+v.slice(1);
function marked(en:string,vi:string):Sample{
  const match=/\[([^\]]+)\]/.exec(en);
  if(!match)throw Error('Thiếu trọng tâm '+en);
  return {en:en.replace(match[0],match[1]),vi,focus:match[1]};
}
function lesson(id:string,category:Lesson['category'],title:string,level:GrammarLevel,m:Model,trap:string,pairs:number[][],mistakes:Lesson['commonMistakes']=[]){
  const rows:GrammarFormulaRow[]=m.forms.map((structure,i)=>{
    const {en,vi}=m.make(i,0);
    return {structure,label:m.names[i],exampleEn:en,exampleVi:vi,note:m.explain[i]};
  });
  const contrast=pairs.map(([a,b],i)=>{
    const pair:Comparison={left:m.make(a,0),right:m.make(b,0),why:[...new Set([m.explain[a],m.explain[b]])].join(' '),exception:id.startsWith('core-')?units[id.slice(5)].pairs[i][7]:trap,scope:title};
    if(i)furtherPairs.push({...pair,name:title+' · '+m.names[a]+' / '+m.names[b],id,category});
    else comparisons.set(id,pair);
    return pair;
  })[0];
  models.set(id,m);
  extensions.push({
    id,title,category,level,order:122+extensions.length,subtitle:contrast.why,
    textbookRef:'English Studio · Cấu trúc và ngữ cảnh',
    studyMethod:[m.explain[0],trap,'Đọc bản dịch, tự dựng lại câu rồi thay đổi phần được đánh dấu trong phòng thực hành.'],
    coreFormulas:rows,commonMistakes:mistakes,signalWords:[contrast.left.focus,contrast.right.focus],
    usageRules:rows.slice(0,3).map((r,i)=>{const s=m.make(i,Math.min(1,m.variants.length-1));return {rule:r.note!,exampleEn:s.en,exampleVi:s.vi};}),
    quickDrills:[],
  });
}
const names=['Hiện tại số ít','Hiện tại số nhiều','Phủ định','Nghi vấn','Quá khứ','Hỏi trong quá khứ','Hiện tại hoàn thành','Khả năng'];
const people=[
 ['She','she','Cô ấy','They','Họ'],['He','he','Anh ấy','We','Chúng tôi'],['Mai','Mai','Mai','My friends','Bạn bè tôi'],
 ['Ben','Ben','Ben','My neighbors','Hàng xóm của tôi'],['My sister','my sister','Chị tôi','The students','Các học viên'],
 ['The teacher','the teacher','Giáo viên','The volunteers','Các tình nguyện viên'],['Alex','Alex','Alex','The guests','Các vị khách']
];
for(const [forms,tail,meaning,tip,frame] of verbRows){
  const [base,third,past,part]=forms.split(' ');
  const prefix=tail.startsWith('forward to ')?'forward to':tail.split(' ')[0];
  const inf=frame==='to V';
  const structure=[third,base,'does not '+base,'Does + S + '+base,past,'Did + S + '+base,'has + '+part,'may + '+base];
  const model:Model={
    forms:structure.map((s,i)=>(i===3||i===5?'':i===1?'S (số nhiều) + ':'S + ')+s+' + '+frame+(i===3||i===5?'?':'')),
    limits:[
      'Everyone chỉ nhiều người nhưng vẫn đi với '+third+'.',
      'Khi dùng you để nói với một người, vẫn chọn '+base+'.',
      'Phủ định động từ chính khác với phủ định hành động trong bổ ngữ. Hãy xác định điều bị phủ nhận.',
      'Nếu who là chủ ngữ, câu hỏi trung tính thường dùng Who '+third+' …? mà không thêm does.',
      'Khi nhấn mạnh bằng did, dùng did '+base+' thay vì did '+past+'.',
      'Hỏi ai thực hiện hành động thường dùng Who '+past+' …? mà không cần did.',
      'Nếu nêu mốc đã khép như yesterday, thường chuyển sang '+past+'.',
      'May ở đây nêu khả năng. Trong câu xin phép May I …?, nó có chức năng khác.'
    ],
    names,variants:people.map(p=>p[0]+' / '+p[3]),
    explain:[tip,'Với chủ ngữ số nhiều ở hiện tại đơn, dùng '+base+' thay cho '+third+'.',
      'Does mang dấu hiệu ngôi và thì. Đặt not sau does, đưa động từ về '+base+'.',
      'Đảo does lên trước chủ ngữ, giữ nguyên bổ ngữ.',
      'Quá khứ đơn dùng '+past+' cho mọi ngôi, đặt sự việc vào thời điểm đã khép.',
      'Did mang dấu hiệu quá khứ nên dùng lại '+base+'.',
      'Has + '+part+' liên hệ một việc đã xảy ra với hiện tại.','May + '+base+' diễn tả khả năng, chưa khẳng định sự việc.'],
    mistake(i,j){
      const right=this.make(i,j).en;
      const badVerb=[base,third,'does not '+third,third,'did '+third,third,'have '+part,'may '+third][i];
      const goodVerb=[third,base,'does not '+base,base,past,base,'has '+part,'may '+base][i];
      const wrong=right.replace(' '+goodVerb+' '+tail,' '+badVerb+' '+tail);
      const reason=[
        'Ở hiện tại đơn, chủ ngữ ngôi ba số ít cần '+third+'.',
        this.explain[1],this.explain[2],this.explain[3],
        'Quá khứ đơn dùng '+past+'. Nếu nhấn mạnh với did, giữ '+base+' ở dạng nguyên mẫu.',
        this.explain[5],'Chủ ngữ số ít của câu này cần has trước '+part+'.',this.explain[7]
      ][i];
      return {right,wrong,reason};
    },
    make(i,j){
      const [s,lower,v,p,pv]=people[j];
      const verbs=[third,base,'does not '+base,base,past,base,'has '+part,'may '+base];
      const front=i===3?'Does '+lower:i===5?'Did '+lower:i===1?p:s;
      const lowerVi=/^(Cô|Anh|Chị|Giáo) /.test(v)?v.charAt(0).toLowerCase()+v.slice(1):v;
      const vi=[v+' '+meaning+'.',pv+' '+meaning+'.',v+' không '+meaning+'.',v+' có '+meaning+' không?',v+' đã '+meaning+'.','Khi đó, '+lowerVi+' có '+meaning+' không?',v+' đã từng '+meaning+'.',v+' có thể '+meaning+'.'][i];
      return {en:front+' '+verbs[i]+' '+tail+([3,5].includes(i)?'?':'.'),vi,
        focus:i===3?'Does':i===5?'Did':verbs[i]};
    }
  };
  const title=base+' + '+frame;
  const right=model.make(2,0).en;
  lesson('frame-'+base+'-'+prefix.replace(/ /g,'-'),'verbs_modals',title,!inf?'B1-B2':'A1-A2',model,tip,[[0,1],[2,3],[4,6],[5,7]],
    [{wrong:right.replace('not '+base,'not '+third),right,reason:model.explain[2]}]);
}
const topics=['persons_pronouns','nouns_articles','adj_adv','verbs_modals','tenses','conditionals_wishes','passive_reported','clauses_syntax','prepositions_conj'] as const;
for(const [i,[group,title,a,en,vi,b,other,translation,why,note]] of contrastsByTopic.entries()){
  const samples=[marked(en,vi),marked(other,translation)];
  const [side,wrongFocus,reason]=correctionCues[samples[0].en];
  const source=samples[side],wrong=source.en.replace(source.focus,wrongFocus);
  const level=i>=62?'C1-C2':i<15?'A1-A2':/Đảo ngữ|Câu chẻ|phân từ|Tỉnh lược|hỗn hợp|Đưa thành phần|Giả định theo|Phủ định một phần/.test(title)?'C1-C2':'B1-B2';
  lesson('contrast-'+(i+1),topics[Number(group)],title,level,
    {names:[a,b],forms:[a,b],variants:['Cặp gốc'],explain:[why,why],make:r=>samples[r]},note,[[0,1]],[{wrong,right:source.en,reason}]);
}

export const tenseNames=['Quá khứ đơn','Quá khứ tiếp diễn','Quá khứ hoàn thành','Quá khứ hoàn thành tiếp diễn','Hiện tại đơn','Hiện tại tiếp diễn','Hiện tại hoàn thành','Hiện tại hoàn thành tiếp diễn','Tương lai đơn','Tương lai tiếp diễn','Tương lai hoàn thành','Tương lai hoàn thành tiếp diễn'];
const anchors=['hôm qua','lúc sáu giờ hôm qua','trước khi cuộc họp bắt đầu','suốt một giờ trước khi cuộc họp bắt đầu','mỗi cuối tuần','ngay lúc này','trong tuần này','suốt một giờ qua','ngày mai','lúc sáu giờ ngày mai','chậm nhất vào trưa mai','được một giờ tính đến trưa mai'];
const aux=['did','was/were','had','had','do/does','am/is/are','have/has','have/has','will','will','will','will'];
const rest=['V','V-ing','V3','been + V-ing','V','V-ing','V3','been + V-ing','V','be + V-ing','have + V3','have been + V-ing'];
const timeVi=['đã','đang','đã','đã liên tục','thường','đang','đã','đã liên tục','sẽ','sẽ đang','sẽ hoàn thành việc','sẽ liên tục'];
const viSubjects=['Tôi','Cô ấy','Anh ấy','Chúng tôi','Họ','Bạn','Mai','Các bạn tôi'];
export function tenseSample(t:number,form:number,subject:number,action:number){
  const c=compose(subject,action,t,form);
  const actor=viSubjects[subject],actionVi=actions[action][6];
  const negative=['đã không','không','đã không','đã không','không','không','chưa','không','sẽ không','sẽ không','sẽ chưa','sẽ chưa'];
  const when=t===10?'tính đến trưa mai':anchors[t];
  let vi=actor+' '+(form===1?negative[t]:timeVi[t])+' '+actionVi+' '+when+(form===2?' không?':'.');
  if(t===10){
    const who=subject===6?actor:actor.charAt(0).toLowerCase()+actor.slice(1);
    vi='Đến trưa mai, '+who+' '+(form===1?'vẫn chưa':'sẽ')+' hoàn thành việc '+actionVi+(form===2?' chưa?':'.');
  }
  if(t===11){
    const who=subject===6?actor:actor.charAt(0).toLowerCase()+actor.slice(1);
    vi='Tính đến trưa mai, '+who+(form===1?' sẽ chưa ':' sẽ ')+actionVi+' được một giờ'+(form===2?' chưa?':'.');
  }
  return {en:c.sentence,vi,focus:form===2?c.chunks[0]:c.chunks[c.verbIndex]};
}
for(const [t,name] of tenseNames.entries()){
  const [marker,why,trap]=frames[t];
  const positive=t===0?'V2':t===4?'V / V-s':aux[t]+' + '+rest[t];
  const explanation=[why,'Đặt not sau trợ động từ thứ nhất. Với thì đơn dùng do, does hoặc did trước động từ thường.',
    'Đẩy trợ động từ thứ nhất lên trước chủ ngữ để tạo câu hỏi có hoặc không.'];
  const model:Model={names:['Khẳng định','Phủ định','Nghi vấn'],explain:explanation,
    forms:['S + '+positive,'S + '+aux[t]+' + not + '+rest[t],cap(aux[t])+' + S + '+rest[t]+'?'],
    limits:[
      t===0||t===4?'Với be, chọn dạng phù hợp với chủ ngữ và thời điểm. Không áp dụng quy tắc chia động từ thường.':
        'Dấu hiệu thời gian chỉ gợi ý. Chính góc nhìn của người nói quyết định việc chọn dạng '+positive+'.',
      t===0||t===4?'Riêng be đi thẳng với not, không thêm do, does hay did.':
        'Khi có nhiều trợ động từ, not đứng sau trợ động từ đầu tiên, không đứng trước động từ chính ở cuối cụm.',
      'Câu hỏi trực tiếp đảo trợ động từ. Sau I wonder whether …, giữ thứ tự chủ ngữ rồi đến trợ động từ.'
    ],
    variants:actions.map(a=>a[6]),make:(i,j)=>tenseSample(t,i,1,j),
    mistake(i,j){
      const [base,third,past,part,ing]=actions[j];
      const {sentence:right,chunks,verbIndex}=compose(1,j,t,i);
      // Chỉ làm sai động từ chính. Giữ thời điểm, chủ ngữ và dạng câu người học đã chọn.
      const simple=t===0||t===4;
      const bad=simple&&!i?(t===0?'did '+third:base):t%2===1?base:t%4===2&&past!==part?past:third;
      const reason=simple&&!i?(t===0?'Quá khứ đơn dùng '+past+'. Nếu nhấn mạnh bằng did, dùng did '+base+'.':
        'Chủ ngữ she cần '+third+' trong hiện tại đơn khẳng định.'):
        t%2===1?'Cụm tiếp diễn cần '+ing+' sau dạng tương ứng của be.':
        t%4===2?'Sau trợ động từ hoàn thành, dùng phân từ quá khứ '+part+'.':
        'Trợ động từ đã mang dấu hiệu thì nên dùng nguyên mẫu '+base+'.';
      chunks[verbIndex]=chunks[verbIndex].replace(/[^ ]+$/,bad);
      return {wrong:chunks.join(' ')+(i===2?'?':'.'),right,reason};
    }};
  lesson('time-'+t,'tenses',name+' · '+marker,t%4>=2||t===9?'B1-B2':'A1-A2',model,trap,[[0,1],[0,2]],[model.mistake!(0,0)]);
}
// Không tạo bị động tiếp diễn hoàn thành rất hiếm gặp bằng cách ghép máy móc.
const passive=[
 ['The report','written','Báo cáo','viết'],['The room','cleaned','Căn phòng','dọn'],['The meal','prepared','Bữa ăn','chuẩn bị'],
 ['The car','repaired','Xe hơi','sửa'],['The message','sent','Tin nhắn','gửi'],['The door','locked','Cửa','khóa'],
 ['The file','checked','Tệp','kiểm tra'],['The video','edited','Video','biên tập']
];
for(const [t,be] of [[0,'was'],[1,'was being'],[2,'had been'],[4,'is'],[5,'is being'],[6,'has been'],[8,'will be'],[10,'will have been']] as const){
  const [first,...after]=be.split(' ');
  const [marker,why,trap]=frames[t],tail=after.length?' + '+after.join(' + '):'';
  const model:Model={
    names:['Khẳng định','Phủ định','Nghi vấn'],variants:passive.map(p=>p[0]),
    forms:['S + '+be+' + V3','S + '+first+' not'+tail+' + V3',cap(first)+' + S'+tail+' + V3?'],
    explain:['Chủ ngữ nhận hành động. '+why,'Đặt not sau '+first+' và giữ phân từ quá khứ.','Đảo '+first+' lên đầu câu, giữ phần còn lại sau chủ ngữ.'],
    limits:[
      'Bị động thường bỏ tác nhân khi không rõ hoặc không quan trọng. Dùng by khi cần nêu người thực hiện.',
      'Not phủ định hành động. Muốn bác bỏ riêng tác nhân, có thể đối chiếu by A, not by B.',
      'Khi hỏi ai thực hiện, có thể dùng Who … by? hoặc By whom …? trong lối viết trang trọng.'
    ],
    mistake(i,j){
      const right=this.make(i,j).en;
      const v=passive[j][1],bad=['wrote','clean','prepare','repair','send','lock','check','edit'][j];
      return {right,wrong:right.replace(' '+v+' ',' '+bad+' '),
        reason:'Chủ ngữ nhận hành động. Dùng phân từ quá khứ '+v+' sau dạng của be, không dùng '+bad+'. '+this.explain[i]};
    },
    make(i,j){
      const [s,v,vi,action]=passive[j];
      const focus=[i===2?'':first,i===1?'not':'',...after,v].filter(Boolean).join(' ');
      return {focus,en:(i===2?cap(first)+' '+s.toLowerCase():s)+' '+focus+' '+marker+(i===2?'?':'.'),
        vi:vi+' '+(i===1?(t>=8?'sẽ không ':'không '):t===10?'sẽ ':timeVi[t]+' ')+'được '+action+' '+anchors[t]+(i===2?' không?':'.')};
    }};
  lesson('passive-'+t,'passive_reported',tenseNames[t]+' · Bị động','B1-B2',model,trap,[[0,1],[1,2]],[model.mistake!(0,0)]);
}

// Từng cặp có trọng tâm và giới hạn sử dụng riêng, kể cả khi chung một bài.
for(const [key,unit] of Object.entries(units)){
  const id='core-'+key;
  const forms:string[]=[], examples:Sample[]=[], explain:string[]=[], pairs:number[][]=[];
  const mistakes:Lesson['commonMistakes']=[];
  for(const [a,en,vi,b,other,translation,why,,bad,reason] of unit.pairs){
    const left=marked(en,vi);
    pairs.push([forms.length,forms.length+1]);
    forms.push(a,b);
    examples.push(left,marked(other,translation));
    explain.push(why,why);
    mistakes.push({wrong:left.en.replace(left.focus,bad),right:left.en,reason});
  }
  const band:GrammarLevel=unit.level.startsWith('A')?'A1-A2':unit.level.startsWith('B')?'B1-B2':'C1-C2';
  lesson(id,unit.cat,unit.title,band,{
    forms,names:forms,variants:['Ngữ cảnh'],explain,make:r=>examples[r]
  },unit.pairs[0][7],pairs,mistakes);
}
