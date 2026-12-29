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
