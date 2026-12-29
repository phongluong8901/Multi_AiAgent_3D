import wink from 'wink-nlp';
import model from 'wink-eng-lite-web-model';
import { actions } from './englishTimeline';

const nlp=wink(model);
const tag:Record<string,string>={PRON:'Đại từ',ADJ:'Tính từ',NOUN:'Danh từ',PROPN:'Tên riêng',DET:'Từ hạn định',ADP:'Giới từ',AUX:'Trợ động từ',VERB:'Động từ',ADV:'Trạng từ',CCONJ:'Liên từ',SCONJ:'Liên từ phụ thuộc',PART:'Tiểu từ',NUM:'Số từ',INTJ:'Thán từ',PUNCT:'Dấu câu',SYM:'Ký hiệu'};

// Cụm nhiều từ có nghĩa riêng. Đọc cả cụm trước khi suy nghĩa từng từ.
const contexts:[RegExp,string,string,string][]=[
 [/\btake it easy\b/i,'take it easy','Thư giãn, giữ bình tĩnh hoặc giữ gìn sức khỏe khi chào tạm biệt.','Take it easy. You have plenty of time.'],
 [/\b(?:look|looks|looking|looked) forward to\b/i,'look forward to','Mong đợi. To ở đây là giới từ nên theo sau là danh từ hoặc V-ing.','I look forward to meeting you.'],
 [/\b(?:run|runs|ran|running) out of\b/i,'run out of','Cạn hoặc dùng hết thứ gì.','We ran out of milk.'],
 [/\b(?:give|gives|gave|given|giving) up\b/i,'give up','Từ bỏ. Có thể theo sau bằng danh từ hoặc V-ing.','She gave up smoking.'],
 [/\b(?:turn|turns|turned|turning) down\b/i,'turn down','Từ chối lời mời hoặc giảm âm lượng. Tân ngữ giúp phân biệt hai nghĩa.','He turned down the offer.'],
 [/\b(?:pick|picks|picked|picking) up\b/i,'pick up','Có thể là nhặt lên, đón ai hoặc học một cách tự nhiên.','I picked up some Spanish in Madrid.'],
 [/\b(?:make|made|makes|making) up (?:my|your|his|her|our|their) mind\b/i,'make up one’s mind','Quyết định sau khi cân nhắc.','Have you made up your mind?'],
 [/\bused to (?:be|go|play|have|work|live|read|walk)\b/i,'used to + động từ','Thói quen hoặc trạng thái trước đây. Phân biệt với be used to + danh từ hoặc V-ing.','I used to live here.'],
 [/\b(?:am|is|are|was|were|get|got) used to\b/i,'be/get used to','Đã quen hoặc dần quen với việc gì. Theo sau là danh từ hoặc V-ing.','I am used to working at night.'],
 [/\b(?:take|takes|took|taken|taking) part in\b/i,'take part in','Tham gia hoạt động. Không cần thêm mạo từ trước part.','They took part in the discussion.'],
 [/\b(?:put|puts|putting) off\b/i,'put off','Có thể là trì hoãn một việc hoặc làm ai mất hứng.','We put off the trip until Friday.'],
 [/\b(?:look|looks|looked|looking) after\b/i,'look after','Chăm sóc hoặc trông nom. Phân biệt với look for là tìm kiếm.','Can you look after my cat?'],
 [/\b(?:call|called|calling|calls) off\b/i,'call off','Hủy sự kiện đã dự kiến. Put off chỉ dời lại.','They called off the game.']
];
export function contextNotes(text:string){
  return contexts.filter(([rule])=>rule.test(text)).map(([,term,note,sample])=>({term,note,sample}));
}
export function tokenise(text:string){
  const doc=nlp.readDoc(text.slice(0,2000));
  const tokens=doc.tokens(),words=tokens.out() as string[],pos=tokens.out(nlp.its.pos) as string[],lemmas=tokens.out(nlp.its.lemma as typeof nlp.its.pos) as string[];
  return words.map((w,i)=>{
    const idiom=i>=2&&/^(take|took|taken|takes|taking) it easy$/i.test(words.slice(i-2,i+1).join(' '));
    const part=idiom?'ADJ':pos[i];
    return {w,lemma:idiom?'easy':lemmas[i],pos:part,title:tag[part]||part};
  });
}
const cap=(s:string)=>s.slice(0,1).toUpperCase()+s.slice(1);
const nominative:Record<string,string>={me:'I',him:'He',her:'She',us:'We',them:'They',you:'You',it:'It'};
const objective:Record<string,string>={i:'me',he:'him',she:'her',we:'us',they:'them',you:'you',it:'it'};
const table=actions.concat([
 ['open','opens','opened','opened','opening'],['send','sends','sent','sent','sending'],
 ['buy','buys','bought','bought','buying'],['finish','finishes','finished','finished','finishing'],
 ['close','closes','closed','closed','closing'],['check','checks','checked','checked','checking'],
 ['repair','repairs','repaired','repaired','repairing'],['visit','visits','visited','visited','visiting'],
 ['see','sees','saw','seen','seeing'],['love','loves','loved','loved','loving'],
 ['teach','teaches','taught','taught','teaching'],['help','helps','helped','helped','helping']
]);
const subjects='i|he|she|we|they|you|it';
function finite(subject:string,v:string[],past:boolean){
  return past?v[2]:/^(?:she|he|it)$/i.test(subject)?v[1]:v[0];
}
function objectNumber(obj:string){
  const ts=tokenise(obj);
  if(!ts.length||ts.length>6||ts.some(t=>!['NOUN','ADJ','DET','PROPN','PRON','NUM'].includes(t.pos)))return;
  const last=ts[ts.length-1];
  if(!['NOUN','PROPN','PRON'].includes(last.pos))return;
  if(last.pos==='PRON'&&!Object.prototype.hasOwnProperty.call(nominative,last.w.toLowerCase()))return;
  if(last.pos==='PRON')return /^(you|them|us)$/i.test(last.w);
  return /^(children|people|men|women|feet|teeth|mice|geese)$/i.test(last.w)||/^(these|those|two|three|four|many) /i.test(obj)||last.pos==='NOUN'&&last.w.toLowerCase()!==last.lemma&&/s$/i.test(last.w);
}
export function changeVoice(raw:string){
  const sentence=raw.trim().replace(/\.$/,'');
  const match=new RegExp('^('+subjects+') ([a-z]+) (.+)$','i').exec(sentence);
  const inverse=/^(.+) (was|were|am|is|are) ([a-z]+) by (me|him|her|us|them|you|it)$/i.exec(sentence);
  if(inverse){
    const [,obj,be,part,agent]=inverse;
    const verb=table.find(v=>v[3]===part.toLowerCase());
    const who=obj.toLowerCase();
    const isPronoun=Object.prototype.hasOwnProperty.call(objective,who);
    const plural=isPronoun?/^(we|they|you)$/.test(who):objectNumber(obj);
    const past=/^w/i.test(be);
    const expected=past?(plural?'were':'was'):who==='i'?'am':plural?'are':'is';
    if(!verb||plural===undefined||expected!==be.toLowerCase())return [];
    const subject=nominative[agent.toLowerCase()];
    const patient=isPronoun?objective[who]:obj.replace(/^(The|A|An|My|Our|This|These|Those|His|Her|Their)\b/,w=>w.toLowerCase());
    return [['Chủ động',subject+' '+finite(subject,verb,past)+' '+patient+'.']];
  }
  if(!match)return [];
  const [,who,action,obj]=match,sub=who.toLowerCase(),word=action.toLowerCase();
  const verb=table.find(v=>v[2]===word||finite(sub,v,false)===word);
  if(!verb||word===verb[2]&&verb[0]===word)return [];
  const plural=objectNumber(obj);
  if(plural===undefined)return [];
  const past=verb[2]===word;
  const be=past?(plural?'were':'was'):obj.toLowerCase()==='me'?'am':plural?'are':'is';
  const aux=past?'did':/^(he|she|it)$/.test(sub)?'does':'do';
  const patient=Object.prototype.hasOwnProperty.call(nominative,obj.toLowerCase())?nominative[obj.toLowerCase()]:cap(obj),base=verb[0]+' '+obj;
  return [
    ['Bị động',patient+' '+be+' '+verb[3]+' by '+objective[sub]+'.'],
    ['Câu hỏi',cap(aux)+' '+(sub==='i'?'I':sub)+' '+base+'?'],
    ['Phủ định',cap(sub)+' '+aux+' not '+base+'.'],
    [past?'Hiện tại đơn':'Quá khứ đơn',cap(sub)+' '+finite(sub,verb,!past)+' '+obj+'.']
  ];
}
export function chunks(text:string){
  const tokens=tokenise(text);
  const first=tokens.findIndex(t=>t.pos==='AUX'||t.pos==='VERB');
  const end=tokens.findIndex(t=>t.pos==='PUNCT'&&/[.!?]/.test(t.w));
  const simple=first>0&&tokens[0].pos!=='SCONJ'&&!tokens.some(t=>t.pos==='CCONJ'||t.pos==='SCONJ')&&(end<0||end===tokens.length-1);
  let stop=first;
  while(stop+1<tokens.length&&['ADV','AUX','VERB','PART'].includes(tokens[stop+1].pos))stop++;
  const prep=tokens.findIndex((t,i)=>i>stop&&t.pos==='ADP');
  return tokens.map((t,i)=>{
    const role=!simple||t.pos==='PUNCT'?'':i<first?'Chủ ngữ':i<=stop?'Cụm động từ':prep>=0&&i>=prep?'Cụm giới từ':'Bổ ngữ / tân ngữ';
    return {...t,role};
  });
}

// Tách cụm để giải thích câu. Khi ranh giới không chắc, giữ nhãn từ loại.
export function syntaxTree(text:string){
  type Word=ReturnType<typeof tokenise>[number];
  const clauses:{label:string;children:{label:string;words:Word[]}[]}[]=[];
  const parts=text.trim().split(/,\s+|\s+(?=(?:because|although|unless|if|when|whereas|who|which)\s)/i).filter(Boolean);
  for(const part of parts){
    const conditional=/^(if|unless)\b/i.test(part),relative=/^(who|which)\b/i.test(part);
    const dependent=/^(when|whereas|because|although)\b/i.test(part);
    const label=conditional?'Mệnh đề điều kiện':relative?'Mệnh đề quan hệ':dependent?'Mệnh đề phụ':parts.length===1?'Câu':'Mệnh đề / cụm chính';
    const children:{label:string;words:Word[]}[]=[];
    const link=conditional||relative||dependent;
    const words=chunks(link?part.replace(/^\S+\s+/,''):part);
    if(link)children.push({label:relative?'Đại từ quan hệ':'Liên từ',words:tokenise(part.split(/\s+/)[0])});
    for(const t of words){
      const role=t.role||t.title;
      const last=children[children.length-1];
      if(last?.label===role)last.words.push(t);
      else children.push({label:role,words:[t]});
    }
    clauses.push({label,children});
  }
  return clauses;
}
