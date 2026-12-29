import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import ts from 'typescript';

const require = createRequire(import.meta.url);
require.extensions['.ts'] = (mod, file) => {
  const {outputText} = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  });
  mod._compile(outputText, file);
};
const {alignTranscript,cloze,reviewLabel}=require('../src/frontend/features/englishPractice.ts');
const {library}=require('../src/frontend/features/englishPaths.ts');
const {ENGLISH_GRAMMAR_LESSONS:lessons}=require('../src/frontend/features/englishGrammar/index.ts');
assert.equal(alignTranscript('I love you','You love I very much').pct,0);
assert.equal(alignTranscript("I am here","I’m here!").pct,100);
assert.equal(alignTranscript("I am here","I am").pct,67);
assert.deepEqual(alignTranscript("I am here","I am still here").extra,['still']);
assert.equal(alignTranscript('We work','We work work').pct,50);
assert.equal(alignTranscript('I write','I read').tokens[1].heard,'read');
assert.equal(cloze('I like candy.','can','verb'),null);
assert.equal(cloze('On the carpet','car'),null);
assert.equal(cloze('I went home.','go','verb').answer,'went');
assert.equal(cloze('She works here.','work','verb').answer,'works');
assert.equal(cloze('She likes it.','like','verb').masked,'She ______ it.');
assert.equal(cloze('We work and work.','work','verb'),null);
assert.equal(cloze('This is a car.','car').answer,'car');
assert.deepEqual([1,3,4,5].map(q=>reviewLabel(0,q)),['10 phút','1 ngày','3 ngày','7 ngày']);
assert.equal(new Set(lessons.map(l=>l.id)).size,lessons.length);
const drills=lessons.flatMap(l=>l.quickDrills);
assert.equal(new Set(drills.map(d=>d.prompt.trim().toLowerCase())).size,drills.length);
for(const d of drills){
  assert.ok(d.options[d.answerIndex] && d.explanationVi && d.options.length>=2,d.prompt);
  assert.equal(new Set(d.options).size,d.options.length);
}
assert.equal(new Set(library.map(p=>p.id)).size,18);
for(const p of library){
    assert.equal(p.prompt.replace('______',p.options[p.answerIndex]),p.sample);
    assert.ok(lessons.some(l=>l.id===p.id));
}
console.log('[PASS] English Studio',lessons.length,'lessons,',drills.length,'drills,',library.length,'scenarios');

const {contrasts,soundChecks}=require('../src/frontend/features/englishGrammar/soundContrasts.ts');
const {normalizePosGroup}=require('../src/frontend/features/englishGrammar/wordFamilyEngine.ts');
const {orderedChoices}=require('../src/frontend/features/englishPractice.ts');
assert.equal(normalizePosGroup('adverb'),'adv');
assert.equal(normalizePosGroup('verb'),'verb');
assert.equal(alignTranscript("I'll be there","I will be there").pct,100);
for(const [head,form] of [['run','running'],['buy','bought'],['make','makes']]){
  assert.equal(cloze('They '+form+'.',head,'verb').answer,form);
}
for(const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
  assert.ok(contrasts[letter].length);
  for(const pair of contrasts[letter]) assert.ok(pair.length===5 && pair.every(Boolean));
}
for(const [prompt,correct] of soundChecks){
  const q=drills.find(d=>d.prompt===prompt);
  assert.equal(q.options[q.answerIndex],correct);
}
for(const q of drills){
  const choices=orderedChoices(q.options,q.prompt);
  assert.deepEqual(choices,orderedChoices(q.options,q.prompt));
  assert.equal(choices.find(c=>c.oIdx===q.answerIndex).opt,q.options[q.answerIndex]);
}
const words=fs.readFileSync('public/dict/flashcards_bank.tsv','utf8').trim().split(/\r?\n/).map(x=>x.split('\t'));
assert.equal(words.length,new Set(words.map(w=>w[0])).size);
for(const key of ['a','an']) assert.equal(words.find(w=>w[0]===key)[2],'article');
console.log('[PASS] A-Z, article cards, answer keys and conjugation');

const {comparisons,comparisonDrills}=require('../src/frontend/features/englishGrammar/usageContrasts.ts');
for(const lesson of lessons){
  const entry=comparisons.get(lesson.id);
  assert.ok(entry?.why&&entry.exception,lesson.id);
  for(const sample of [entry.left,entry.right]) assert.ok(sample.en.includes(sample.focus)&&sample.vi,lesson.id);
  for(const question of comparisonDrills(entry)) assert.ok(lesson.quickDrills.some(d=>d.prompt===question.prompt),lesson.id);
}
console.log('[PASS] Lesson contrasts and exceptions',comparisons.size);

const {wordPractice,contrastLessonId}=require('../src/frontend/features/englishGrammar/vocabExamplesEngine.ts');
const {IRREGULAR_VERBS}=require('../src/frontend/features/englishGrammar/referenceTables.ts');
const {everydayContrasts}=require('../src/frontend/features/englishGrammar/everydayContrasts.ts');
for(const [key,expected] of [['an','We waited ______ hour.'],['a','I saw ______ unicorn.'],['late','I arrived ______.'],['lend','Could you ______ me your dictionary?']]){
  const {gap}=wordPractice({word:key,part_of_speech:'verb'});
  assert.equal(gap?.masked,expected,key);
}
for(const [word,form] of [['meet','met'],['fall','fallen'],['be','were'],['get','getting'],['stop','stopped'],['lie','lying'],['go','goes'],['lend','lent'],['try','tried'],['write','written']]){
  assert.equal(cloze('I '+form+' something.',word,'verb')?.answer,form);
}
assert.equal(wordPractice({word:'xyz',part_of_speech:'noun'}).gap,null);
assert.equal(cloze('A long-term plan.','term'),null);
assert.equal(cloze('I have seen it and see it now.','see','verb'),null);
const contrastsSeen=new Set();
for(const [keys] of everydayContrasts){
  for(const key of keys.split('/')){
    assert.ok(!contrastsSeen.has(key),key);
    contrastsSeen.add(key);
    const lesson=lessons.find(l=>l.id===contrastLessonId(key));
    assert.equal(lesson.id,'usage-'+keys.split('/').join('-'));
    assert.equal(lesson.quickDrills.length,5);
    assert.ok(lesson.commonMistakes[0].right && lesson.commonMistakes[0].reason);
    assert.notEqual(lesson.commonMistakes[0].wrong,lesson.commonMistakes[0].right);
  }
}
console.log('[PASS]',IRREGULAR_VERBS.length,'irregular verb entries,',contrastsSeen.size,'new word links and example selection');

const timeline = require('../src/frontend/features/englishTimeline.ts');
const reviews = require('../src/frontend/features/englishReview.ts');
const audio = require('../src/frontend/features/englishAcoustics.ts');
const {compose} = timeline;
assert.equal(compose(1,0,4,0).sentence,'She writes a report every weekend.');
assert.equal(compose(0,0,5,2).sentence,'Am I writing a report right now?');
assert.equal(compose(3,1,0,1).sentence,'We did not read a novel yesterday.');
assert.equal(compose(1,0,11,2).sentence,'Will she have been writing a report for an hour by noon tomorrow?');
for(let t=0;t<12;t++)for(let s=0;s<8;s++)for(let a=0;a<12;a++)for(let f=0;f<3;f++){
  const output=compose(s,a,t,f);
  assert.ok(!/undefined|  |does writes|did wrote|have wrote/.test(output.sentence));
  assert.equal(output.sentence.endsWith('?'),f===2);
}
function practice(day,ok){
  reviews.schedule({day,skill:'Điền từ',target:'day · 1',ok,answer:'day'},false);
  return reviews.reviewList()[0]?.due;
}
assert.equal(practice('2028-02-28',false),'2028-02-28');
assert.equal(practice('2028-02-28',true),'2028-02-29');
assert.equal(practice('2028-02-28',true),'2028-02-29');
assert.equal(practice('2028-02-29',true),'2028-03-03');
assert.equal(practice('2028-03-03',true),'2028-03-10');
assert.equal(practice('2028-03-10',true),undefined);
assert.equal(audio.pitch(new Float32Array(512),12000),0);
assert.ok(Math.abs(audio.pitch(Float32Array.from({length:512},(_,i)=>Math.sin(i*2*Math.PI*200/12000)),12000)-200)<3);
const readAtlas=name=>JSON.parse(fs.readFileSync('public/dict/atlas/'+name+'.json','utf8'));
const seenLines=new Set(),pool=new Map(readAtlas('drills'));
for (const letter of 'abcdefghijklmnopqrstuvwxyz_'){
  const data=readAtlas(letter);
  for(const [word,entry] of Object.entries(data)){
    if (!entry.samples)continue;
    assert.equal(entry.samples.length,pool.get(word));
    pool.delete(word);
    for(const [line,source] of entry.samples){
      const tokens=line.toLowerCase().match(/[a-z]+(?:[-'’][a-z]+)*/g);
      assert.equal(tokens.filter(t=>t===word).length,1);
      assert.match(source,/^\d+(@[a-zA-Z0-9_-]+)?$/);
      assert.ok(!seenLines.has(line));
      seenLines.add(line);
    }
  }
}
assert.equal(pool.size,0);
assert.ok(seenLines.size>100000);
assert.equal(readAtlas('grammar').length,500);
console.log('[PASS] '+seenLines.size+' distinct prompts, attribution, 3456 timeline combinations, 1/3/7-day schedule, audio');

const sentenceEngine=require('../src/frontend/features/englishSentence.ts');
const {inspectSentence,agreement,transformations}=sentenceEngine;
for(const i of [0,1,2,3,4])assert.equal(inspectSentence(transformations[i][1]).conditional,i);
assert.equal(inspectSentence('She don’t like coffee.').fixes[0].revised,"She doesn't like coffee.");
assert.equal(inspectSentence("I did not went home.").fixes[0].revised,'I did not go home.');
assert.equal(inspectSentence('I read every day.').fixes.length,0);
assert.equal(inspectSentence('I would have gone if I had known.').conditional,3);
const subjectTasks=readAtlas('agreement');
assert.equal(new Set(subjectTasks.map(([s])=>s)).size,subjectTasks.length);
for(const [line,author] of subjectTasks){
  const task=agreement(line);
  assert.ok(task,line);
  assert.ok(task.options.includes(task.verb));
  assert.equal(task.prompt.replace('____',task.verb),line);
  assert.match(author,/^\d+(@[a-zA-Z0-9_-]+)?$/);
}
const expressions=readAtlas('expressions');
assert.equal(new Set(expressions.map(([k,w])=>k+'|'+w)).size,expressions.length);
assert.ok(expressions.some(([k,w])=>k==='idiom'&&w==='break the ice'));
assert.ok(readAtlas('wiki-d').dictionary.uk);
const {pathTo}=require('../src/frontend/features/englishProgress.ts');
assert.deepEqual(pathTo('tenses'),['roadmap','persons_pronouns','verbs_modals','tenses']);
const {cleanText}=require('../src/frontend/features/englishDocuments.ts');
assert.equal(cleanText('1\n00:00:00,000 --> 00:00:00,500\nHello there.\n','srt'),'Hello there.');
const {missions,conversationPrompt}=require('../src/frontend/features/englishConversation.ts');
assert.ok(Object.keys(missions).length>=12);
assert.ok(conversationPrompt('Daily Conversation',3,false).includes('Defer corrections'));
const values=new Map();
globalThis.localStorage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
reviews.setAdaptive(true);
assert.equal(practice('2028-04-01',false),'2028-04-01');
const firstDue=practice('2028-04-01',true);
assert.ok(firstDue>'2028-04-01');
assert.equal(practice('2028-04-01',true),firstDue);
const reviewed=JSON.parse(JSON.stringify(reviews.reviewList()[0]));
assert.ok(reviews.retention(reviewed,'2028-04-01')>reviews.retention(reviewed,'2028-05-01'));
assert.ok(practice(firstDue,true)>firstDue);
delete globalThis.localStorage;
console.log('[PASS] '+subjectTasks.length+' agreement questions, '+expressions.length+' expressions, conditional clauses, documents, missions and FSRS');

for(const name of ['extracts','starters']){
  const lines=readAtlas(name);
  assert.ok(lines.length>=1000);
  assert.equal(new Set(lines.map(([en])=>en.toLowerCase())).size,lines.length);
  for(const [en,vi,source,target] of lines){
    assert.equal(en.endsWith('?'),name==='starters');
    assert.match(source,/^\d+@[\w-]+$/);
    assert.match(target,/^\d+@[\w-]+$/);
    assert.ok(vi.length>=12);
  }
}
const combos=readAtlas('collocations');
assert.equal(new Set(combos.map(r=>r[1].toLowerCase())).size,combos.length);
assert.ok(combos.every(r=>r[0]==='collocation'&&r[3].length===1));
const opposites=readAtlas('opposites');
assert.equal(new Set(opposites.map(([a,b,pos])=>[pos,...[a,b].sort()].join('|'))).size,opposites.length);
const {referenceCategory,tutorContext}=require('../src/frontend/features/englishProgress.ts');
for(const row of readAtlas('grammar'))assert.ok(lessons.some(l=>l.category===referenceCategory(row[3])));
const daily=tutorContext([{skill:'Ngữ pháp',target:lessons[0].quickDrills[0].prompt,day:'2026-12-29',ok:false,answer:''}]);
assert.equal(daily[0].label,lessons[0].title);
const {BILINGUAL_DIALOGUE_SCENARIOS}=require('../src/frontend/features/englishGrammar/bilingualDialogueData.ts');
const dialogues=[...BILINGUAL_DIALOGUE_SCENARIOS,...JSON.parse(fs.readFileSync('public/dict/dialogues_extra.json','utf8'))];
console.log('[PASS] '+new Set(dialogues.map(d=>d.titleEn)).size+' dialogues, '+combos.length+' collocations, '+opposites.length+' antonym contrasts, bilingual excerpts and grammar links');

assert.equal(new Set(readAtlas('grammar').map(row=>row[4])).size,500);
assert.equal(new Set(readAtlas('grammar').map(row=>row[5])).size,500);
assert.ok(readAtlas('grammar').every(row=>/[.?!]$/.test(row[5])));
assert.deepEqual(sentenceEngine.variations('If I had known the truth, I would have told you.'),[
  'If I know the truth, I will tell you.',
  'If I knew the truth, I would tell you.',
  'If I had known the truth, I would have told you.'
]);
assert.deepEqual(sentenceEngine.variations('A sentence outside the supported patterns.'),[]);
assert.equal(inspectSentence('If I had more time, I would study.').conditional,2);
console.log('[PASS] 500 distinct reference examples and conditional transformations');

const ws=require('../src/frontend/features/englishWorkshopCore.ts');
const syntax=require('../src/frontend/features/englishSyntax.ts');
assert.equal(ws.modes.length,10);
assert.ok(ws.pairs.length>100);
assert.ok(ws.sounds.length>=20);
for(const c of ws.assessment){
  assert.ok(c.options[c.answer]&&c.why,c.prompt);
  assert.ok(c.band>=0&&c.band<=2,c.prompt);
}
for(let n=0;n<80;n++){
  const rows=[];
  for(let j=0;j<12;j++){
    const index=ws.nextCheck(rows);
    assert.ok(index>=0);
    assert.equal(ws.assessment[index].area,j%4);
    assert.ok(!rows.some(r=>ws.assessment[r.index].prompt===ws.assessment[index].prompt));
    rows.push({index,correct:n===0||n>1&&Math.random()>.5});
  }
  assert.deepEqual(ws.profile(rows).map(x=>x.total),[3,3,3,3]);
}
assert.equal(syntax.tokenise('Take it easy.')[2].pos,'ADJ');
assert.equal(syntax.contextNotes('We ran out of time.')[0].term,'run out of');
assert.equal(syntax.contextNotes('She looked after us.')[0].term,'look after');
assert.equal(syntax.chunks('She wrote the letter.')[1].lemma,'write');
assert.equal(syntax.changeVoice('She wrote the letter.')[0][1],'The letter was written by her.');
assert.equal(syntax.changeVoice('The letter was written by her.')[0][1],'She wrote the letter.');
assert.equal(syntax.changeVoice('They build houses.')[0][1],'Houses are built by them.');
assert.equal(syntax.changeVoice('She visits me.')[0][1],'I am visited by her.');
assert.equal(syntax.changeVoice('I am visited by her.')[0][1],'She visits me.');
assert.equal(syntax.changeVoice('They were helped by him.')[0][1],'He helped them.');
assert.equal(syntax.changeVoice('She helps the children.')[0][1],'The children are helped by her.');
assert.equal(syntax.changeVoice('They was helped by him.').length,0);
assert.ok(lessons.every(l=>l.coreFormulas[0]?.exampleEn));
assert.equal(syntax.changeVoice('We read a book.').length,0);
assert.equal(syntax.changeVoice('If I knew, I would tell you.').length,0);
assert.notEqual(inspectSentence('She has children.').clauses[0].kind,'Hiện tại hoàn thành');
console.log('[PASS] English workshop',ws.assessment.length,'questions',ws.pairs.length,'comparisons',ws.sounds.length,'sound pairs');

const engine=require('../src/frontend/features/englishGrammar/grammarEngine.ts');
const depth=require('../src/frontend/features/englishGrammar/grammarDepth.ts');
const uniqueExamples=new Set(),exercises=new Set(),structures=new Set();
const byName=new Set();
for(const lesson of lessons){
  assert.ok(lesson.title&&!byName.has(lesson.title));byName.add(lesson.title);
  for(const row of lesson.coreFormulas)structures.add(row.structure.trim());
  const rows=engine.samples(lesson);
  assert.ok(rows.length,lesson.title);
  for(const [i,s] of rows.entries()){
    assert.ok(s.en&&s.vi&&s.why&&s.en.includes(s.focus)&&!s.en.includes('undefined'),lesson.title+' '+i);
    uniqueExamples.add(s.en);
    exercises.add('cloze:'+s.en.replace(s.focus,'_____')+'|'+s.focus);
    exercises.add('order:'+s.en);
  }
  for(let mode=0;mode<engine.activities.length;mode++){
    const task=engine.card(lesson,mode,0);
    assert.ok(task.cue&&task.target&&task.why,lesson.title+' '+mode);
  }
}
assert.equal(inspectSentence("She don't likes coffee.").fixes.at(-1).revised,"She doesn't like coffee.");
assert.equal(inspectSentence("She doesn't like coffee.").fixes.length,0);
assert.equal(syntax.syntaxTree('If I had known, I would have called.').length,2);
assert.ok(structures.size>=1200&&uniqueExamples.size>=5000&&exercises.size>=10000&&lessons.length>=300&&ws.pairs.length>=500);
assert.equal(depth.tenseSample(11,2,1,0).en,'Will she have been writing a report for an hour by noon tomorrow?');
assert.equal(engine.timeline(11).ref,80);
console.log('[PASS] Grammar',structures.size,'distinct structure strings',uniqueExamples.size,'distinct English examples',exercises.size,'cloze and ordering tasks',engine.activities.length,'modes');
