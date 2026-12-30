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
    if(/^(frame|passive|time)-/.test(lesson.id)){
      const {fault}=engine.support(lesson,i);
      assert.ok(fault.right===s.en&&fault.wrong!==s.en&&fault.reason,lesson.id+' '+i);
    }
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

const {verbRows}=require('../src/frontend/features/englishGrammar/verbPatterns.ts');
assert.equal(verbRows.length,100);
for(const [forms,tail,translation,tip,pattern] of verbRows){
  assert.ok(forms.split(' ').length===4&&translation&&tip&&pattern);
  const first=forms.split(' ')[0];
  assert.ok(lessons.find(l=>l.title===first+' + '+pattern));
  if(pattern==='to V')assert.match(tail,/^to [a-z]+\b/);
  if(pattern==='O + to V')assert.match(tail,/^Sam to [a-z]+/);
  if(pattern==='V-ing')assert.match(tail,/^\w+ing\b/);
  if(pattern.endsWith(' + V-ing'))assert.match(tail.slice(pattern.split(' + ')[0].length+1),/^\w+ing\b/);
}
for(const title of ['object + to + V-ing','listen + to + N','adapt + to + V-ing','belong + to + N','contribute + to + N','respond + to + N','want + to V']){
  assert.ok(lessons.some(l=>l.title===title),title);
}
for(const l of lessons){
  if(depth.models.has(l.id)){
    for(const ex of engine.samples(l)){
      assert.ok(!/không không|có có |có thể có thể/.test(ex.vi),ex.vi);
    }
    assert.ok(l.commonMistakes.length&&l.commonMistakes.every(f=>f.right!==f.wrong&&f.reason),l.id);
  }
}
const custom=require('../src/frontend/features/englishTimeline.ts');
assert.deepEqual(custom.parseTimeline('She wrote a letter.'),{si:1,ai:0,object:'a letter',time:0});
assert.equal(custom.parseTimeline('She wrote a letter yesterday.'),undefined);
assert.equal(custom.parseTimeline('She writes.'),undefined);
assert.equal(custom.compose(1,0,9,2,'a letter').sentence,'Will she be writing a letter at six tomorrow?');
assert.equal(custom.parseTimeline('She write a letter.'),undefined);
assert.ok(lessons.filter(l=>l.level==='C1-C2').length>=45);
console.log('[PASS] Verb frames, timeline input, corrections and advanced grammar');

// Kiểm tra từng biến thể trong kho, không chỉ cấu trúc đầu tiên của mỗi bài.
const {stage,atLevel,families}=require('../src/frontend/features/englishGrammar/grammarCatalog.ts');
const {levels}=require('../src/frontend/features/englishGrammar/grammarExpansion.ts');
const {inventory,transformations:c2Tasks,examples:egp,profileTopics}=require('../src/frontend/features/englishGrammar/grammarCoverage.ts');
const catalog=families(lessons);
const ids=new Set(lessons.map(t=>t.id));
const seen=new Set();
const checkKey=(text)=>text.trim().toLowerCase().replace(/\s+/g,' ').replace(/’/g,"'");
const answers=new Map();
for(const d of drills){
  const key=checkKey(d.prompt);
  const answer=checkKey(d.options[d.answerIndex]);
  assert.ok(!answers.has(key)||answers.get(key)===answer,'Conflicting key '+key);
  answers.set(key,answer);
}
for(const lvl of levels)assert.ok(lessons.some(l=>atLevel(l,lvl)),lvl);
assert.equal(new Set(catalog.map(c=>c.key)).size,catalog.length);
assert.equal(catalog.filter(c=>c.key.startsWith('frame:')).length,18);
for(const group of catalog){
  for(const {lesson:l,row} of group.items){
    const key=l.id+'/'+row;
    assert.ok(!seen.has(key)&&levels.includes(stage(l)),key);
    seen.add(key);
    const index=row*(depth.models.get(l.id)?.variants.length||1);
    const s=engine.samples(l)[index], task=engine.card(l,0,index);
    assert.equal(s.en,l.coreFormulas[row].exampleEn,key);
    assert.ok(task.cue.includes('______')&&task.target!==s.en,key);
    assert.equal(task.cue.replace('______',()=>task.target),s.en+' · '+s.vi,key);
    const {comparison,companion,fault}=engine.support(l,index);
    assert.ok(companion.en!==s.en&&companion.vi&&comparison.exception&&comparison.why,key);
    assert.ok(fault?.reason&&fault.wrong!==fault.right,key);
    assert.ok(engine.card(l,12,index).cue.includes(s.en),key);
  }
}
assert.equal(seen.size,lessons.reduce((n,l)=>n+l.coreFormulas.length,0));
assert.equal(inventory.length,96);
assert.equal(new Set(inventory.map(t=>t[1])).size,79);
for(const [,topic,refs] of inventory)for(const id of refs.split(','))assert.ok(ids.has(id),topic+' '+id);
for(const id of c2Tasks)assert.ok(ids.has(id),id);
const direct=new Map();
for(const [id,refs] of Object.entries(egp)){
  assert.ok(ids.has(id),id);
  for(const ref of refs){
    assert.ok(!direct.has(ref)&&ref>=1&&ref<=1239,id);
    direct.set(ref,id);
  }
}
assert.equal(profileTopics.length,90);
assert.equal(profileTopics[0][0],1);
for(const [i,[start,title,id]] of profileTopics.entries())assert.ok(ids.has(id)&&title&&(!i||start>profileTopics[i-1][0]),id);
const {profileLevels,profilePairs}=require('../src/frontend/features/englishGrammar/egpExamples.ts');
const {profileCards,profileNotes,point,profileByRef,profileLabel,selectProfile}=require('../src/frontend/features/englishGrammar/egpIndex.ts');
assert.deepEqual(levels.map(l=>profileLevels[l].length),[109,297,342,248,130,113]);
assert.deepEqual(Object.values(profileLevels).flat().sort((a,b)=>a-b),Array.from({length:1239},(_,i)=>i+1));
assert.equal(profileByRef.size,1237);
assert.deepEqual(Object.keys(profileNotes),['735','895']);
assert.equal(profilePairs.length,251);
for(const [left,right,why,limit] of profilePairs){
  assert.ok(why&&limit&&left[0]!==right[0]&&left[1]!==right[1],left[0]);
  for(const [en,vi,focuses] of [left,right]){
    assert.ok(en&&vi&&focuses.length&&!en.includes('undefined'),en);
    for(const [target,refs] of focuses){
      assert.ok(target.trim()&&target!==en&&en.includes(target)&&refs.length,en+' / '+target);
      for(const ref of refs)assert.ok(profileByRef.has(ref),ref);
    }
  }
}
const labels=new Set(),blanks=new Map();
for(const card of profileCards){
  assert.ok(card.points.length&&card.cue.includes('______')&&card.sample.vi&&card.other.vi);
  assert.equal(card.cue.replace('______',()=>card.sample.focus),card.sample.en);
  assert.ok(card.other.en.includes(card.other.focus)&&engine.plain(card.sample.focus));
  const label=profileLabel(card);
  assert.ok(!labels.has(label),label);
  labels.add(label);
  assert.equal(profileByRef.get(card.id),card);
  const cue=checkKey(card.cue+' '+card.sample.vi);
  assert.ok(!blanks.has(cue),'Repeated prompt '+cue);
  blanks.set(cue,card.sample.focus);
}
for(let ref=1206;ref<=1238;ref+=2)assert.equal(profileByRef.get(ref),profileByRef.get(ref+1));
const review=Array.from({length:1239},(_,i)=>{
  const ref=i+1,p=point(ref),card=profileByRef.get(ref);
  assert.ok(ids.has(p.lesson)&&levels.includes(p.level)&&p.pattern,ref);
  if(profileNotes[ref]){
    assert.ok(!card&&profileByRef.has(profileNotes[ref].related));
    return {...p,kind:'source note'};
  }
  assert.ok(card,ref);
  const selection=selectProfile('EGP '+ref,p.level,p.topic);
  assert.equal(selection.length,1,ref);
  assert.equal(selection[0].point.ref,ref);
  assert.equal(selection[0].card,card);
  return {...p,kind:[212,372].includes(ref)?'title':'example',task:card.id,target:card.sample.focus,example:card.sample.en};
});
assert.equal(selectProfile('1239','A1').length,0);
assert.ok(selectProfile('dai tu so huu','').length>0);
if(process.argv.includes('--egp'))console.table(review);
if(process.argv.includes('--egp-json'))console.log(JSON.stringify(review));
console.log('[PASS] Grammar catalog',catalog.length,'groups,',seen.size,'rows.',levels.map(v=>v+' '+lessons.filter(l=>stage(l)===v).length).join(', '));
console.log('[PASS] EGP',profileByRef.size,'exercise links,',Object.keys(profileNotes).length,'source notes,',profilePairs.length,'pairs,',blanks.size,'unique prompts, 17 duplicate source pairs merged');

// Kiểm tra đầu ra chấm cục bộ và sự khác biệt giữa tương đương hình thức và đổi nghĩa.
const grading=require('../src/frontend/features/englishGrammar/grammarAnswers.ts');
const deep=require('../src/frontend/features/englishGrammar/deepStudy.ts');
const contexts=require('../src/frontend/features/englishGrammar/rowContexts.ts').rowPairs;
assert.equal([...contexts.values()].flat().length,209);
assert.equal(deep.trackNames.length,10);
for(let i=0;i<deep.trackNames.length;i++){
  assert.deepEqual(deep.deepList.filter(d=>d.track===i).map(d=>d.level),levels);
}
const samplesChecked=new Set();
function verifySample(s){
  const key=s.en+' · '+s.focus;
  samplesChecked.add(key);
  assert.equal(grading.gradeBlank(s.focus,s),'model',key);
  assert.notEqual(grading.gradeBlank(s.en,s),'unconfirmed',key);
  for(const answer of grading.alternatives(s)){
    assert.notEqual(grading.gradeBlank(answer,s),'unconfirmed',key);
    assert.notEqual(grading.gradeBlank(s.en.replace(s.focus,()=>answer),s),'unconfirmed',key);
  }
  assert.equal(grading.gradeBlank('  ',s),'unconfirmed',key);
}
for(const l of lessons){
  for(const [i,s] of engine.samples(l).entries()){
    verifySample(s);
    const r=engine.support(l,i);
    assert.ok(r.pairNumber>=0&&r.companion.en!==s.en&&r.companion.en.includes(r.companion.focus)&&r.companion.vi&&r.comparison.exception,l.id+' #'+i);
  }
  if(contexts.has(l.id)){
    assert.equal(contexts.get(l.id).length,l.coreFormulas.length);
    contexts.get(l.id).forEach((p,n)=>assert.equal(engine.support(l,n).companion.en,p.right.en,l.id));
  }
}
for(const c of profileCards)verifySample(c.sample);
for(const [pattern] of grading.localAnswers){
  const f=pattern.match(/\[(.*?)\]/)[1];
  assert.ok(samplesChecked.has(pattern.replace('['+f+']',f)+' · '+f),pattern);
}
for(const d of deep.deepList){
  const lesson=lessons.find(l=>l.id===d.id);
  assert.equal(stage(lesson),d.level);
  const samples=engine.samples(lesson);
  assert.equal(grading.gradeBlank(d.pairs[0][8],samples[0]),'unconfirmed',d.id);
  if(d.track===8)for(let i=0;i<2;i++){
    const t=engine.card(lesson,6,i);
    assert.equal(grading.gradeRewrite(t.s.en,t.s,t.rewrite),'unconfirmed',d.id);
    if(d.id==='core-deep-cause')assert.equal(grading.gradeRewrite('Without the grant, we would have closed.',t.s,t.rewrite),'unconfirmed');
    if(d.id==='core-deep-despite'&&!i)assert.equal(grading.gradeRewrite('Though we were tired, we finished.',t.s,t.rewrite),'unconfirmed');
    if(d.id==='core-deep-cost'&&!i)assert.equal(grading.gradeRewrite('I paid £10 for the bag.',t.s,t.rewrite),'alternative');
    assert.equal(grading.gradeRewrite(t.target,t.s,t.rewrite),'model',d.id);
    assert.ok(t.rewrite&&t.target===samples[1-i].en&&t.target!==t.s.en,d.id);
  }
}
for(const [a,b] of [
  ["She doesn't write.","She does not write."],["She’s going home.","She is going home."],
  ["I won't be late.","I will not be late."],["Couldn't you ask?","Could you not ask?"],
  ["We'd like a table.","We would like a table."],["I haven't finished.","I have not finished."],
  ['My favourite colour','My favorite color'],["We’ve been travelling.","We have been traveling."]
])assert.equal(grading.checkAnswer(a,b),'alternative',a);
for(const [a,b] of [
  ['must not','do not have to'],['will','would'],['some','none'],['has left','had left'],
  ['she has','she is'],['he would','he had'],['must have been','might have been'],
  ['I remembered locking','I remembered to lock'],['not all','none'],['can','cannot'],
  ['I hardly work','I work hard'],['will wrote','will write'],['she write','she writes']
])assert.equal(grading.checkAnswer(a,b),'unconfirmed',a);
const anchor=(n,re)=>assert.match(profileByRef.get(n).sample.en,re,'EGP '+n);
anchor(170,/I waved and sat down/);anchor(171,/Wash the pears/);anchor(885,/final scene/);
anchor(1168,/^What matters most\n/);anchor(998,/If there's anything/);
assert.ok(profileByRef.get(337).cue.includes("don't have much rice ______"));
assert.ok(profileByRef.get(878).cue.includes('point, ______?'));
assert.equal(grading.gradeBlank('could not have been',profileByRef.get(1239).sample),'alternative');
assert.equal(grading.gradeBlank('could have been',profileByRef.get(1239).sample),'unconfirmed');
console.log('[PASS] 10 tracks, 60 lessons, 209 contexts,',samplesChecked.size,'distinct targets tested, valid alternatives and meaning reversals');
