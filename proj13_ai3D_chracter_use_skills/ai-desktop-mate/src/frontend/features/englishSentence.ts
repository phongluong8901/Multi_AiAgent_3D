import { IRREGULAR_VERBS } from './englishGrammar/referenceTables';
const regular=['work','walk','help','call','watch','study','arrive','rain','play','ask','learn','need','want','talk','visit','miss','listen','look','finish','start','like','love','improve','practise','practice','live','travel','plan','change','use','enjoy','try','answer','pass','fail','follow','save','move','stop','open','close','stay','prepare','cook','wait','decide','clean','invite','share','turn','join','return','hurry','explain','notice','believe','receive'];
const thirdForm=(v:string)=>({have:'has',do:'does',go:'goes'} as Record<string,string>)[v]??(/[^aeiou]y$/.test(v)?v.slice(0,-1)+'ies':v+(/(s|x|ch|sh|z|o)$/.test(v)?'es':'s'));
const verbs=[...IRREGULAR_VERBS.filter(v=>!['be','lie','bear','hang'].includes(v.v1)).map(v=>[v.v1,v.v2.split('/')[0],v.v3.split('/')[0]]),
 ...regular.map(v=>{
   const ed=/[^aeiou]y$/.test(v)?v.slice(0,-1)+'ied':v.endsWith('e')?v+'d':['plan','stop'].includes(v)?v+v.slice(-1)+'ed':v+'ed';
   return [v,ed,ed];
 })].map(([base,past,part])=>({base,past,part,third:thirdForm(base)}));
const participles=new Set(verbs.map(v=>v.part));
const finite=(s:string,v:typeof verbs[number])=>/^(he|she|it)$/i.test(s)?v.third:v.base;
const asSubject=(s:string)=>s.toLowerCase()==='i'?'I':s.toLowerCase();
// Giới hạn phép đổi câu ở hai mệnh đề khẳng định có đại từ và động từ nhận diện được.
export function variations(text:string){
  const match=/^if (i|you|we|they|he|she|it) (?:(had) )?([a-z]+)([^,?!;]*), (i|you|we|they|he|she|it) (will|would) (?:([a-z]+) )?([a-z]+)([^,?!;]*?)\.?$/i.exec(text);
  if(!match)return [];
  const [,s,prefix,verb,obj,second,modal,firstWord,lastWord,after]=match;
  const pastResult=modal.toLowerCase()==='would'&&firstWord?.toLowerCase()==='have'&&participles.has(lastWord.toLowerCase());
  if(prefix&&!participles.has(verb.toLowerCase()))return [];
  const condition=verbs.find(v=>(prefix?v.part:modal.toLowerCase()==='will'?finite(s,v):v.past)===verb.toLowerCase());
  const result=verbs.find(v=>(pastResult?v.part:v.base)===(pastResult?lastWord:firstWord||lastWord).toLowerCase());
  if(!condition||!result||/\b(yesterday|tomorrow|now|ago|last|next|always|not)\b/i.test(obj+after))return [];
  const tail=(pastResult||!firstWord?'':' '+lastWord)+after;
  return [
    [finite(s,condition),'will '+result.base],
    [condition.past,'would '+result.base],
    ['had '+condition.part,'would have '+result.part],
  ].map(([a,b])=>'If '+asSubject(s)+' '+a+obj+', '+asSubject(second)+' '+b+tail+'.');
}
function simpleClause(p:string){
  const m=/^(?:if )?(I|you|we|they|it|she|he) ([a-z]+)\b/i.exec(p);
  if(!m)return;
  const [,s,word]=m,v=word.toLowerCase();
  const present=verbs.some(a=>finite(s,a)===v)||['am','is','are'].includes(v);
  const past=verbs.some(a=>a.past===v)||v==='was'||v==='were';
  if(present===past)return;
  return {verb:word,kind:past?'Quá khứ đơn':'Hiện tại đơn',
    time:past?'Quá khứ':'Hiện tại',why:past?'Trong câu điều kiện, dạng quá khứ cũng có thể chỉ khoảng cách giả định.':'Có thể nêu thói quen, trạng thái hoặc quy luật. Trong mệnh đề if còn có thể hướng tới tương lai.'};
}
// Chỉ gắn nhãn các mẫu có dấu hiệu đủ rõ. Một câu có thể có nhiều cách phân tích.
export const transformations=[
 ['Loại 0','If I know the answer, I tell you.','Quy luật hoặc thói quen · if + hiện tại, hiện tại.'],
 ['Loại 1','If I find out the truth, I will tell you.','Khả năng còn mở ở tương lai · if + hiện tại, will + động từ.'],
 ['Loại 2','If I knew the truth, I would tell you.','Giả định ở hiện tại · dạng quá khứ đánh dấu khoảng cách với thực tế.'],
 ['Loại 3','If I had known the truth, I would have told you.','Giả định trái với quá khứ · had + V3 và would have + V3.'],
 ['Hỗn hợp','If I had studied harder, I would feel confident now.','Nguyên nhân trong quá khứ, hệ quả ở hiện tại.']
];
type Rule=[RegExp,string,string,string];
const patterns:Rule[]=[
 [/\b(?:would|could|might|should) have (?:been )?[\w'-]+/i,'Động từ tình thái + have + V3','Nhìn lại khả năng, kết quả hoặc nghĩa vụ trong quá khứ.','Quá khứ'],
 [/\bhad (?:not )?been \w+ing\b/i,'Quá khứ hoàn thành tiếp diễn','Một quá trình trước một mốc quá khứ.','Quá khứ'],
 [/\b(?:have|has) (?:not )?been \w+ing\b/i,'Hiện tại hoàn thành tiếp diễn','Quá trình trước hoặc kéo dài đến hiện tại.','Hiện tại'],
 [/\bwill (?:not )?have (?:been )?[\w'-]+/i,'Tương lai hoàn thành','Nhìn ngược từ một mốc tương lai.','Tương lai'],
 [/\bhad (?:not )?(?:\w+ed|broken|chosen|driven|eaten|fallen|forgotten|given|ridden|risen|spoken|taken|woken|known|told|met|read|left|seen|done|been|made|bought|lost|found|gone|written|sent|had|felt|got)\b/i,'Quá khứ hoàn thành','Had + phân từ quá khứ. Trong mệnh đề if, dạng này còn diễn đạt giả định về quá khứ.','Quá khứ'],
 [/\b(?:have|has) (?:not )?(?:already |just |never |ever )?(?:\w+ed|broken|chosen|driven|eaten|fallen|forgotten|given|ridden|risen|spoken|taken|woken|known|told|met|read|left|seen|done|been|made|bought|lost|found|gone|written|sent|had|felt|got)\b/i,'Hiện tại hoàn thành','Have hoặc has + V3. Liên hệ điều xảy ra trước đây với hiện tại.','Hiện tại'],
 [/\b(?:am|is|are) (?:not )?\w+ing\b/i,'Hiện tại tiếp diễn','Be ở hiện tại + V-ing. Kiểm tra xem câu nói về hiện tại hay lịch đã hẹn.','Hiện tại'],
 [/\b(?:was|were) (?:not )?\w+ing\b/i,'Quá khứ tiếp diễn','Was hoặc were + V-ing. Đặt điểm nhìn vào giữa quá trình.','Quá khứ'],
 [/\b(?:am|is|are|was|were) (?:not )?(?:\w+ed|broken|chosen|driven|eaten|fallen|forgotten|given|ridden|risen|spoken|taken|woken|known|told|seen|done|built|made|written|sent|read|bought)\b/i,'Có thể là bị động','Be + V3 thường nhấn vào đối tượng chịu tác động. Một số phân từ cũng dùng như tính từ.',''],
 [/\b(?:would|could|might|should|will|can|must) (?:not )?\w+\b/i,'Động từ tình thái','Theo sau là dạng nguyên thể không to. Cần ngữ cảnh để xác định mức chắc chắn hoặc lịch sự.',''],
 [/\b(?:yesterday|last (?:week|month|year)|\d+ days ago)\b/i,'Mốc đã khép','Thường đi với quá khứ đơn nếu chỉ kể một sự việc hoàn tất.','Quá khứ']
];
const mistakes:Rule[]=[
 [/\b(he|she|it) don't\b/i,"$1 doesn't",'Chủ ngữ số ít ở ngôi thứ ba dùng does.','Hòa hợp'],
 [/\b(he|she|it) (?:are|am)\b/i,'$1 is','Ở hiện tại, he, she và it đi với is.','Hòa hợp'],
 [/\b(I|we|you|they) doesn't\b/i,"$1 don't",'Dùng do với I, we, you và they.','Hòa hợp'],
 [/\bdid(n't| not)? (went|saw|ate|wrote|knew)\b/i,'','Sau did, động từ chính trở về dạng nguyên thể.','Quá khứ'],
 [/\bdiscuss about\b/i,'discuss','Discuss nhận tân ngữ trực tiếp. Có thể dùng talk about.','Giới từ'],
 [/\bdepend of\b/i,'depend on','Depend đi với on hoặc upon.','Giới từ'],
 [/\bmake (?:a |the )?homework\b/i,'do homework','Khi làm bài tập, dùng do homework.','Kết hợp từ'],
 [/\bdo a (decision|mistake)\b/i,'make a $1','Dùng make a decision hoặc make a mistake.','Kết hợp từ'],
 [/\badvices\b/i,'advice','Advice thường không đếm được. Dùng two pieces of advice để đếm.','Danh từ'],
 [/\binformations\b/i,'information','Trong tiếng Anh thông dụng, information không đếm được.','Danh từ'],
 [/\bmore better\b/i,'better','Better đã là dạng so sánh hơn.','So sánh'],
 [/\bI am agree\b/i,'I agree','Agree là động từ, không cần be.','Động từ'],
 [/\bI have (\d+) years old\b/i,'I am $1 years old','Tiếng Anh dùng be để nói tuổi.','Cách diễn đạt'],
 [/\bI very like\b/i,'I really like','Very không trực tiếp bổ nghĩa cho động từ like.','Trạng từ'],
 [/\bI look forward to hear from you\b/i,'I look forward to hearing from you','To là giới từ trong look forward to.','Giới từ'],
 [/\bdespite of\b/i,'despite','Dùng despite hoặc in spite of.','Giới từ']
];
const bases:Record<string,string>={went:'go',saw:'see',ate:'eat',wrote:'write',knew:'know'};
export function inspectSentence(raw:string){
  const text=raw.trim().replace(/\s+/g,' ').replace(/’/g,"'");
  const parts=text.split(/,\s*(?=(?:I|you|he|she|it|we|they|[A-Z]\w+)\b)|\s+(?=if\s)/i);
  const test=parts.find(p=>/^if\s/i.test(p));
  const result=parts.find(p=>p!==test);
  let conditional=-1;
  if(test&&result){
    const marker=/\bhad (?:not )?(\w+)/i.exec(test)?.[1].toLowerCase();
    const past=!!marker&&(participles.has(marker)||marker==='been'||/ed$/.test(marker));
    if(/\b(would|could|might) have \w+/i.test(result)&&past)conditional=3;
    else if(/\b(would|could|might) \w+/i.test(result))conditional=past?4:2;
    else if(/\bwill \w+/i.test(result))conditional=1;
    else if(simpleClause(test)?.time==='Hiện tại'&&simpleClause(result)?.time==='Hiện tại')conditional=0;
  }
  const clauses=parts.map(p=>{
    const hit=patterns.find(([re])=>re.test(p));
    const simple=simpleClause(p);
    const subject=/^(?:if\s+)?(I|You|We|He|She|They|It)\b/i.exec(p)?.[1]||'';
    const verb=(hit?.[3]==='Quá khứ'&&hit[1]==='Mốc đã khép'?simple?.verb:hit?.[0].exec(p)?.[0])||simple?.verb||'';
    const rest=verb?p.slice(p.toLowerCase().indexOf(verb.toLowerCase())+verb.length).replace(/[.!?]$/,'').trim():'';
    const object=rest&&/^(?:a |an |the |my |your |our |his |her |its |their |him\b|you\b|us\b|me\b|them\b)/i.test(rest)&&!/^there /i.test(rest)?rest:'';

    return {p,subject,verb,role:test?(test===p?'Điều kiện':'Kết quả'):'Cụm câu',object,kind:hit?.[1]||simple?.kind,why:hit?.[2]||simple?.why,time:hit?.[3]??simple?.time};
  });
  // Xét tuần tự để lỗi thứ hai thấy được kết quả sửa thứ nhất.
  let draft=text;
  const fixes: {why:string;topic:string;revised:string}[]=[];
  for(const [re,to,why,topic] of mistakes){
    if(!re.test(draft))continue;
    const next=to?draft.replace(re,to):draft.replace(re,(_,neg:string,v:string)=>'did'+(neg||'')+' '+bases[v.toLowerCase()]);
    draft=next[0].toUpperCase()+next.slice(1);
    fixes.push({why,topic,revised:draft});
  }
  const baseForms=new Map(verbs.map(a=>[a.third,a.base]));
  const corrected=draft.replace(/\b((?:does|do|did)(?:n't| not)?) ([a-z]+)\b/gi,(all,aux:string,v:string)=>{
    const base=baseForms.get(v.toLowerCase());
    return base&&base!==v.toLowerCase()?aux+' '+base:all;
  });
  if(corrected!==draft)fixes.push({why:'Do, does và did mang dấu hiệu ngôi và thì. Động từ chính đứng sau ở dạng nguyên thể.',topic:'Dạng động từ',revised:corrected});
  return {clauses,conditional,fixes};
}
const groups=[['am','is','are'],['was','were'],['has','have'],['does','do'],["doesn't","don't"],["hasn't","haven't"],["wasn't","weren't"],["isn't","aren't"]];
export function agreement(line:string){
  const [pronoun,verb]=line.split(' ');
  const options=groups.find(g=>g.includes(verb));
  if(!options||!/^(?:I|You|He|She|It|They|We)$/.test(pronoun))return null;
  const single=/^(He|She|It)$/.test(pronoun);
  const expected=options.length===3?(pronoun==='I'?'am':single?'is':'are'):
    options[Number(!single&&!(pronoun==='I'&&verb.startsWith('w')))];
  if(verb!==expected||pronoun==='I'&&verb==="aren't")return null;
  return {prompt:pronoun+' ____ '+line.slice(pronoun.length+verb.length+2),options,verb,
    note:pronoun+' đi với '+verb+' trong cấu trúc này. '+(verb.startsWith('w')?'Ở quá khứ chỉ định dùng was với I, he, she, it.':'Chia theo ngôi và số của chủ ngữ. Kiểm tra lại dạng khẳng định hoặc phủ định.')};
}
