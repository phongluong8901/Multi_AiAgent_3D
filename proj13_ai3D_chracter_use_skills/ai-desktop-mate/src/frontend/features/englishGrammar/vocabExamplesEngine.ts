import type { EnglishVocabItem } from '../../../core/types';
import { getAuthenticExamplesForWord } from './offlineBanksLoader';
import { wordPairs } from './usageContrasts';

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
  if(pair) for(const s of [pair.left,pair.right]) add('Đối chiếu · '+s.focus,s.en,s.vi);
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

export function showWordNotes(root:HTMLElement,word:string) {
  const entry=contextFor(word),pair=wordPairs.get(word.trim().toLowerCase());
  const add=(title:string,body:string)=>{
    if(!body)return;
    const row=document.createElement('p');
    const label=document.createElement('b');
    label.textContent=title+' · ';
    row.append(label,body);
    root.append(row);
  };
  root.replaceChildren();
  if(pair){
    add('Phân biệt',pair.why);
    add('Dễ nhầm',pair.exception);
  }
  if(entry?.sense){
    const [sense,synonyms,antonyms]=entry.sense;
    add('Một nghĩa trong WordNet',sense);
    add('Đồng nghĩa theo nghĩa trên',synonyms.join(', '));
    add('Trái nghĩa theo nghĩa trên',antonyms.join(', '));
  }
  root.hidden=!root.childElementCount;
}
