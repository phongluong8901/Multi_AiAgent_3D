// Chạy cùng mã TS của ứng dụng. Dùng hạt giống cố định để tái hiện lỗi sinh đề.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, path) => {
  let source = fs.readFileSync(path,'utf8');
  if(path.endsWith('mathStepSolverEngine.ts')) source+='\nexport {TEMPLATES};';
  module._compile(ts.transpileModule(source, {
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
  }).outputText,path);
};
const c=require('../src/frontend/features/masterMathCurriculum.ts');
const math='../src/frontend/features/mathCurriculum/';
const engine=require(math+'mathStepSolverEngine.ts');
const {formulaDeck,numericDrill}=require(math+'formulaRecall.ts');
const {numericAnswer,parseExpression,evaluate}=require(math+'expression.ts');
const bank=require('../public/math/math_problems_bank.json');
const lessons=c.MASTER_MATH_LESSONS;
const deck=formulaDeck(lessons);
assert.equal(new Set(lessons.map(l=>l.id)).size,lessons.length);
assert.equal(new Set(deck.map(t=>t.id)).size,c.getTotalFormulaCount(lessons));
for(const [s,v] of [['-2^2',-4],['2^3^2',512],['2(3+4)',14],['3²',9],['1,5',1.5],
  ['2π',Math.PI*2],['√9',3],['\\frac{3}{4}',.75],['1 2',null],['1/0',null],['',null],['window()',null]]) {
  assert.equal(numericAnswer(s),v,s);
}
const {quickSolve,calculateAt}=require(math+'quickSolve.ts');
const solve=(source,op='solve',variable='x')=>quickSolve(source.split('=').map(s=>parseExpression(s,variable)),op,variable);
assert.match(solve('x^2-5x+6=0'),/x₁ = 2.*x₂ = 3/);
assert.match(solve('3t=2','solve','t'),/t = 2\/3/);
assert.match(solve('2x^2+1=0'),/Vô nghiệm/);
assert.match(solve('(x+1)^2=x^2+2x+1','verify'),/đồng nhất/);
assert.match(solve('1/3+2/5','simplify'),/11\/15/);
assert.match(solve('x^3','differentiate'),/3x/);
assert.match(solve('2x','integrate'),/C$/);
assert.throws(()=>solve('x=3=4'));
assert.throws(()=>calculateAt(parseExpression('1/x','x'),'x',-1,1));
assert.match(calculateAt(parseExpression('sin(x)','x'),'x',0,Math.PI),/≈ 2/);
const {plotSpec,drawPlot}=require(math+'functionPlot.ts');
const {constructionSpec,drawConstruction}=require(math+'construction3d.ts');
const {Group}=require('three');
for(const [mode,expr] of [['curve','y=x^2\nsin(x)'],['field','-y;x'],['polar','2cos(t)'],['surface','x^2-y^2'],['path','t;t^2;t^3']]){
  const spec=plotSpec(mode,expr),group=new Group();
  const result=drawPlot(group,spec.sandboxVariant,spec.params,{x:1,y:1,t:1},true);
  assert(result.headline&&!/NaN|Infinity/.test(result.headline));
  assert.equal(group.children.filter(o=>o.userData.pointName?.startsWith('M')).length,mode==='curve'?2:1);
}
assert.throws(()=>plotSpec('curve','x;x;x;x;x'));
const prism=constructionSpec({kind:'triangle',points:[[0,0],[4,0],[0,3]],names:['A','B','C']});
assert.match(drawConstruction(new Group(),prism.sandboxVariant,5).headline,/30$/);
let guides=0, shared=0;
function testModel(spec,name){
  if(!spec.sandboxVariant?.startsWith('surface:'))return;
  const tree=parseExpression(spec.sandboxVariant.slice(8),'xy');
  const inputs={};
  for(const p of spec.params) {
    assert(p.min<=p.defaultValue&&p.defaultValue<=p.max&&p.step>0,name);
    inputs[p.key]=p.defaultValue;
  }
  assert(Number.isFinite(evaluate(tree,inputs)),name);
}
for(const lesson of lessons) {
  testModel(lesson,lesson.id);
  c.getLessonFormulaSheet(lesson).forEach((entry,i)=>{
    const proof=c.resolveSubFormulaProof(lesson,entry);
    const model=c.resolveSubFormulaSim(lesson,entry,i);
    assert(proof.method&&proof.qedTeX&&model.sandboxKind,entry.name);
    if(lesson.grade<=12){
      assert(!proof.guide,entry.name);
      assert(!model.shared,entry.name);
    }
    if(model.sandboxVariant?.startsWith('bars:')){
      const {Group}=require('three');
      const {drawBars,discreteRow}=require(math+'discreteModels.ts');
      const [,a,b,,value]=discreteRow(lesson.grade,entry.name,lesson.id,entry.tex);
      for(let x=a[1];x<=a[2];x++)for(let y=b[1];y<=b[2];y++){
        assert(Number.isFinite(value(x,y)),entry.name+' '+x+','+y);
      }
      const result=drawBars(new Group(),model.sandboxVariant,Object.fromEntries(model.params.map(p=>[p.key,p.defaultValue])));
      assert(result.headline&&!/NaN|Infinity/.test(result.headline),entry.name);
    }
    if(model.sandboxVariant?.startsWith('object:')){
      const {Group}=require('three');
      const {drawObject}=require(math+'foundationObjects.ts');
      const result=drawObject(new Group(),model.sandboxVariant,Object.fromEntries(model.params.map(p=>[p.key,p.defaultValue])));
      assert(result.headline&&result.detail,entry.name);
    }
    if(proof.guide)guides++;
    if(model.shared)shared++;
    testModel(model,entry.name);
  });
}
function testProblem(p){
  assert(p.steps.length>0,p.id);
  for(const step of p.steps)assert(engine.checkStepAnswer(step,step.expected),p.id+' '+step.expected);
}
assert.equal(new Set(bank.map(p=>p.id)).size,bank.length);
bank.forEach(testProblem);
let seed=31;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(const tp of engine.TEMPLATES)for(let i=0;i<100;i++)testProblem(tp.build(tp.id+i));
for(const {id} of engine.STEP_SOLVER_CATEGORIES.slice(1))for(const diff of ['basic','medium','hard']){
  const p=engine.generateInfiniteMathProblem(id,diff,new Set());
  assert.equal(p.category,id);
  assert.equal(p.difficulty,diff);
}
const drills=deck.map(numericDrill).filter(Boolean);
assert(drills.length>=190);
console.log('[Math]',{drills:drills.length,lessons:lessons.length,cards:deck.length,guides,shared,bank:bank.length,
 steps:bank.reduce((n,p)=>n+p.steps.length,0),generated:engine.TEMPLATES.length*100});
