import { deepList } from './deepStudy';

type Sample={en:string;focus:string};
export const plain=(s:string)=>s.normalize('NFC').trim().toLowerCase().replace(/[‘’]/g,"'").replace(/[.?!]+$/,'').replace(/\s+([,;:])/g,'$1').replace(/\s+/g,' ');
const spelling:Record<string,string>={
  colour:'color',colours:'colors',favourite:'favorite',favourites:'favorites',neighbour:'neighbor',neighbours:'neighbors',
  centre:'center',centres:'centers',theatre:'theater',travelling:'traveling',travelled:'traveled',traveller:'traveler',
  analyse:'analyze',analysed:'analyzed',analysing:'analyzing',apologise:'apologize',apologised:'apologized',
  organisation:'organization',organise:'organize',organised:'organized',realise:'realize',realised:'realized',
  behaviour:'behavior',practise:'practice',practising:'practicing',practised:'practiced',learnt:'learned',
  dreamt:'dreamed',cancelled:'canceled',canceling:'cancelling',honour:'honor',favour:'favor',labour:'labor'
};
const negatives:Record<string,string>={"can't":"can","won't":"will","shan't":"shall"};
// Không bỏ từ phủ định, không đồng nhất thì, không coi mọi 's là is hay mọi 'd là would.
function standard(s:string){
  return plain(s)
    .replace(/\bcannot\b/g,'can not')
    .replace(/\b(ca|wo|sha|is|are|was|were|do|does|did|has|have|had|would|should|could|might|must|need|ought)n't (i|you|she|he|it|we|they|there)\b/g,
      (_,stem,person)=>(negatives[stem+"n't"]||stem)+' '+person+' not')
    .replace(/\b(ca|wo|sha|is|are|was|were|do|does|did|has|have|had|would|should|could|might|must|need|ought)n't\b/g,
      (v,stem)=> (negatives[v]||stem)+' not')
    .replace(/\b(i|you|we|they|she|he|it)'ll\b(?= [a-z])/g,'$1 will')
    .replace(/\b(you|we|they)'re\b(?= [a-z])/g,'$1 are')
    .replace(/\b(i|you|we|they)'ve\b(?= [a-z])/g,'$1 have')
    .replace(/\bi'm\b(?= [a-z])/g,'i am')
    .replace(/\b(he|she|it|that|there)'s (?=(?:been|written|gone|taken|already (?:left|eaten)|got|gotten|had|just (?:left|arrived))\b)/g,'$1 has ')
    .replace(/\b(he|she|it|that|there)'s (?=(?:a|an|the|not|ready|cold|late|here|there|time|going|being|always|my|your|no|very|too|more|only)\b)/g,'$1 is ')
    .replace(/\b(i|you|we|they|he|she|it)'d (?=(?:like|love|hate|rather|prefer|have|go|be|wait|tell|stay|say|help|walk|call|travel)\b)/g,'$1 would ')
    .replace(/\b(i|you|we|they|he|she|it)'d (?=(?:known|seen|been|gone|had|left|studied|trained|accepted|finished)\b)/g,'$1 had ')
    .replace(/\b[a-z]+\b/g,w=>Object.prototype.hasOwnProperty.call(spelling,w)?spelling[w]:w);
}
const fills=new Map<string,string[]>();
const key=(s:Sample)=>s.en+'\n'+s.focus;
function allow(sample:Sample,answers:string[]){
  if(answers.length)fills.set(key(sample),answers);
}
for(const unit of deepList){
  const text=unit.pairs[0][1],focus=text.match(/\[(.*?)\]/)![1];
  allow({en:text.replace('['+focus+']',focus),focus},unit.also);
}
// Đáp án phụ luôn gắn với cả câu. Ví dụ 'might' không thay 'must' chỉ vì cùng là modal.
export const localAnswers:[string,...string[]][]=[
  ['It [might rain] tonight.','may rain','could rain'],
  ['The line is busy. Jo [might be talking] to a client.','may be talking','could be talking'],
  ['We love [cycling] together.','to cycle','riding bikes'],
  ['We hate [waiting] in traffic.','to wait'],
  ['I like [making] soup.','to make','cooking'],
  ['You [should save] a copy.','ought to save'],
  ["You [shouldn't delete] the original.",'ought not to delete'],
  ['We [ought to thank] the volunteers.','should thank'],
  ['We [should thank] our hosts.','ought to thank'],
  ['[Can I carry] your bag?','Could I carry','May I carry','Shall I carry'],
  ['[Can you carry] my bag?','Could you carry','Would you carry'],
  ['[Shall we open] the windows?',"Why don't we open",'How about opening'],
  ['[Would you like] some tea?','Would you care for'],
  ['I suggest that he [leave] early.','should leave'],
  ['I suggest that he [should leave] early.','leave'],
  ['[Not all] students passed.','Not all of the'],
  ['I [was able to reach] the shore that day.','managed to reach'],
  ['[But for your help], we would have failed.','Without your help','Had it not been for your help','If it had not been for your help'],
  ['[Had it not been for your help], we would have failed.','If it had not been for your help','Without your help','But for your help'],
  ['[Were it not for] the reef, waves would reach the road.','If it were not for','Without','But for'],
  ['[Had it not been for] the reef, waves would have reached the road.','If it had not been for','Without','But for'],
  ['We [might as well walk] since the bus has gone.','may as well walk'],
  ['[There is no telling] how long the repairs will take.','Nobody can tell','No one can tell'],
  ['Mai opened the window [and Nam sat down].','and then Nam sat down'],
  ['We rest [on the weekend].','at the weekend','on weekends','at weekends'],
  ['We [already ate] lunch.','have already eaten'],
  ['It [has gotten colder] lately.','has got colder','has become colder'],
  ['They insist that Jo [should be present].','be present'],
  ['This coat [belongs to me].','is mine'],
  ['I [paid ten pounds for] the bag.','paid £10 for'],
  ['[Despite being tired], we finished.','In spite of being tired','Though we were tired','Although we were tired'],
  ['I [had never met] her before that night.','had not met'],
  ['[Had it not been for] the grant, we would have closed.','If it had not been for','Without','But for'],
  ['You [do not have to park] here.','need not park','do not need to park'],
  ['[None of the applicants] passed.','No applicants','Not one applicant'],
  ['We [did not need to pay] the fee.','did not have to pay'],
  ['I waved [and sat down]. Jo smiled and the train left.','and took a seat','and then sat down'],
  ['[If you should hear] anything, call.','Should you hear','If you hear'],
  ['[Should you hear] anything, call.','If you should hear','If you hear'],
  ['[Maybe] Jo will win.','Perhaps'],
  ['We [may as well walk].','might as well walk'],
  ['We [might as well stay].','may as well stay'],
  ['[It can be concluded] that demand fell.','We can conclude'],
  ['[A friend of mine] likes yours better than mine. Is that coat a favourite of yours?','One of my friends']
];
for(const [text,...answers] of localAnswers){
  const focus=text.match(/\[(.*?)\]/)![1];
  allow({en:text.replace('['+focus+']',focus),focus},answers);
}
export function alternatives(s:Sample){return fills.get(key(s))||[];}
export function acceptedSentences(s:Sample){
  return [s.en,...alternatives(s).map(w=>s.en.replace(s.focus,()=>w))];
}
export type Verdict='model'|'alternative'|'unconfirmed';
export function checkAnswer(input:string,expected:string,also:string[]=[]):Verdict{
  if(!plain(input))return 'unconfirmed';
  if(plain(input)===plain(expected))return 'model';
  const answer=standard(input);
  return [expected,...also].some(t=>answer===standard(t))?'alternative':'unconfirmed';
}
export function gradeBlank(input:string,s:Sample):Verdict{
  const verdict=checkAnswer(input,s.focus,alternatives(s));
  if(verdict!=='unconfirmed')return verdict;
  // Cho phép nhập nguyên câu, nhất là khi rút gọn đi qua ranh giới chỗ trống.
  return acceptedSentences(s).some(t=>standard(t)===standard(input))?'alternative':'unconfirmed';
}

// Bài viết lại có cấu trúc đích riêng, không nhận mọi đáp án đồng nghĩa của bài điền.
const rewriteForms=new Map<string,string[]>([
  ['I paid ten pounds for the bag.',['I paid £10 for the bag.']],
  ['The bag cost me ten pounds.',['The bag cost me £10.']]
]);
// Không tính việc chép câu gốc hoặc chỉ đổi cách viết tắt là chuyển đổi cấu trúc.
export function gradeRewrite(input:string,source:Sample,destination?:Sample):Verdict{
  if(checkAnswer(input,source.en)!=='unconfirmed')return 'unconfirmed';
  if(destination)return checkAnswer(input,destination.en,rewriteForms.get(destination.en));
  return acceptedSentences(source).slice(1).some(t=>checkAnswer(input,t)!=='unconfirmed')?'alternative':'unconfirmed';
}
