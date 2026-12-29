import type { EnglishVocabItem } from '../../../core/types';
import { getAuthenticExamplesForWord } from './offlineBanksLoader';
import { wordPairs, vocabularyLessons } from './usageContrasts';
import { cloze } from '../englishPractice';

type Context = {
  s?: [string,string,string];
  sense?: [string,string[],string[]];
  usage?: string;
};
export interface FlashcardExampleItem { tag:string; en:string; vi:string }
let contexts:Record<string,Context> = Object.create(null);
let ready:Promise<void> | undefined;
export function preloadContexts() {
  if(!ready) ready=fetch('/dict/english_context.json')
    .then(async response=>{
      if(!response.ok) throw new Error('Missing examples');
      contexts=Object.assign(Object.create(null),await response.json());
    }).catch(()=>{ready=undefined;});
  return ready;
}

export function contextFor(word:string) {
  return contexts[word.trim().toLowerCase()];
}

// Không ghép nghĩa tiếng Việt của từ đơn vào bản dịch một câu khác.
export function buildThreeFlashcardExamples(item:EnglishVocabItem):FlashcardExampleItem[] {
  const word=item.word.trim().toLowerCase();
  const entry=contextFor(word);
  const found=new Map<string,FlashcardExampleItem>();
  const add=(tag:string,en?:string,vi='')=>{
    if(!en?.trim()) return;
    const k=en.trim().toLowerCase();
    if(!found.has(k)) found.set(k,{tag,en,vi});
  };
  const pair=wordPairs.get(word);
  if(pair) {
    const sides=[pair.left,pair.right];
    // Khi tra từ ở vế sau, phát đúng ví dụ của từ đó trước.
    if (pair.right.focus.toLowerCase()===word ||
        (!cloze(pair.left.en,word,'verb') && cloze(pair.right.en,word,'verb'))) sides.reverse();
    for(const s of sides) add('Đối chiếu · '+s.focus,s.en,s.vi);
  }
  add('Ví dụ trên thẻ',item.example_en,item.example_vi);
  if(entry?.s){
    const [en,vi,src]=entry.s;
    const [num,user]=src.split('@');
    const tag=vi?'Trong ngữ cảnh':user?'Tatoeba #'+num+' · '+user+' · CC BY 2.0 FR':'Tatoeba #'+num+' · CC0';
    add(tag,en,vi);
  }
  add('WordNet · cách dùng',entry?.usage);
  for(const s of getAuthenticExamplesForWord(word,4)) add('Kho song ngữ',s.en,s.vi);
  return [...found.values()].slice(0,3);
}

const lessonsByWord = new Map(vocabularyLessons.flatMap(lesson=>
  lesson.signalWords.map(word=>[word.toLowerCase(),lesson.id] as const)));
export function contrastLessonId(word:string) {
  return lessonsByWord.get(word.trim().toLowerCase());
}

export function wordPractice(item:EnglishVocabItem, examples=buildThreeFlashcardExamples(item)) {
  // Loại ví dụ đối chiếu không chứa từ cần luyện và câu có nhiều đáp án.
  for (const example of examples) {
    const gap=cloze(example.en,item.word,item.part_of_speech);
    if (gap) return {example,gap};
  }
  const example=examples.find(e=>!e.tag.startsWith('Đối chiếu') ||
    e.tag.slice('Đối chiếu · '.length).toLowerCase()===item.word.trim().toLowerCase());
  return {example,gap:null};
}

export function showWordNotes(root:HTMLElement,word:string) {
  const entry=contextFor(word),pair=wordPairs.get(word.trim().toLowerCase());
  const add=(title:string,body:string,parent:HTMLElement=root)=>{
    if(!body)return;
    const row=document.createElement('p');
    const label=document.createElement('b');
    label.textContent=title+' · ';
    row.append(label,body);
    parent.append(row);
  };
  root.replaceChildren();
  if(pair){
    add('Phân biệt',pair.why);
    add('Dễ nhầm',pair.exception);
  }
  if(entry?.sense){
    const [sense,synonyms,antonyms]=entry.sense;
    const details=document.createElement('details');
    const summary=document.createElement('summary');
    summary.textContent='Nghĩa tiếng Anh và từ liên quan · WordNet';
    details.append(summary);
    add('Một nghĩa của từ',sense,details);
    add('Đồng nghĩa theo nghĩa trên',synonyms.join(', '),details);
    add('Trái nghĩa theo nghĩa trên',antonyms.join(', '),details);
    details.open=!pair;
    root.append(details);
  }
  root.hidden=!root.childElementCount;
}
