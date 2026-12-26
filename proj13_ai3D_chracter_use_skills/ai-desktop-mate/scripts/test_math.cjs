// Chạy cùng mã TS của ứng dụng. Dùng hạt giống cố định để tái hiện lỗi sinh đề.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, path) => {
  let source = fs.readFileSync(path,'utf8');
  if(path.endsWith('mathStepSolverEngine.ts')) source+='\nexport {TEMPLATES};';
  const output = ts.transpileModule(source, {
    fileName:path, reportDiagnostics:true,
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
  });
  // Khi có lỗi cú pháp, transpileModule vẫn có thể trả về JS. Dừng trước khi chạy mã đó.
  for(const d of output.diagnostics??[]){
    if(d.category!==ts.DiagnosticCategory.Error)continue;
    const at=d.file?.getLineAndCharacterOfPosition(d.start??0);
    throw new SyntaxError(path+':'+((at?.line??0)+1)+':'+((at?.character??0)+1)+' '+ts.flattenDiagnosticMessageText(d.messageText,'\n'));
  }
  module._compile(output.outputText,path);
};
const c=require('../src/frontend/features/masterMathCurriculum.ts');
const math='../src/frontend/features/mathCurriculum/';
const engine=require(math+'mathStepSolverEngine.ts');
const {formulaDeck,numericDrill}=require(math+'formulaRecall.ts');
const {numericAnswer,parseExpression,evaluate}=require(math+'expression.ts');
const bank=require('../public/math/math_problems_bank.json');
const lessons=c.MASTER_MATH_LESSONS;
const deck=formulaDeck(lessons);
// Kiểm tra dữ liệu chuyển giữa đại số, đồ thị và hình học mà không phụ thuộc WebGL.
const {curveParts,constructionFrom,measure,pathOf}=require(math+'labBridge.ts');
const drawFrom=text=>constructionFrom(curveParts(text),-4,4);
const approx=(a,b)=>assert(Math.abs(a-b)<1e-7,String(a)+' ≈ '+b);
const triangle=drawFrom('x^2-5x+6=0');
assert.deepEqual(triangle.points,[[2,0],[3,0],[2.5,-.25]]);
assert.deepEqual(drawFrom('0=x^2-5x+6').points,triangle.points);
assert.deepEqual(curveParts('f(t)=sqrt(t)+t','t'),['sqrt(x)+x']);
assert.equal(drawFrom('y=x^2+1').kind,'segment');
assert.throws(()=>drawFrom('x^2+1=0'),/giao điểm/);
assert.throws(()=>drawFrom('x=12'),/lưới/);
assert.throws(()=>curveParts('x;x^2;x^3'));
const figure={kind:'triangle',points:[[0,0],[3,0],[0,4]]};
const disk={kind:'circle',points:[[1,2],[4,6]]};
for(const [obj,key,v] of [[figure,'area',6],[figure,'height',4],[figure,'length',3],
    [figure,'perimeter',12],[figure,'angle',90],[figure,'median',Math.sqrt(18.25)],
    [figure,'inradius',1],[figure,'circumradius',2.5],[disk,'area',25*Math.PI],[disk,'perimeter',10*Math.PI]]) {
  approx(numericAnswer(measure(obj,key)[0]),v);
}
for(const shape of [figure,disk,{kind:'segment',points:[[1,1],[1,3]]}]){
  const {source,max}=pathOf(shape);
  const coords=source.split(';').map(s=>parseExpression(s,'t'));
  const expected=shape===disk?[[6,2],[1,7],[-4,2],[1,-3],[6,2]]:
    shape===figure?[...shape.points,shape.points[0]]:shape.points;
  expected.forEach((point,i)=>point.forEach((v,j)=>approx(evaluate(coords[j],{t:max*i/(expected.length-1)}),v)));
}
const starts=new Map();
function checkStart(model,name){
  const sig=JSON.stringify([model.sandboxVariant,...model.params.map(p=>[p.key,model.preset?.[p.key]??p.defaultValue]).sort()]);
  assert(!starts.has(sig),name+' trùng cấu hình mở với '+starts.get(sig));
  starts.set(sig,name);
}
for(const lesson of lessons){
  checkStart(lesson,lesson.id);
  c.getLessonFormulaSheet(lesson).forEach((e,i)=>checkStart(c.resolveSubFormulaSim(lesson,e,i),lesson.id+'|'+e.name));
}
assert.equal(starts.size,deck.length);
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
let diagramCount=0;
const proofKeys=new Set();
const {extendedProofs}=require(math+'olympiadProofs.ts');
const {primitive,ramseyColor}=require(math+'countingModels.ts');
assert.deepEqual(primitive(2,6),[]);
assert.deepEqual(primitive(3,2),[]);
assert.deepEqual(primitive(2,5),[31]);
// Kiểm chứng các ví dụ cận dưới Ramsey theo đúng cách tô dùng trên hình.
for(const [n,sizes] of [[5,[3,3]],[8,[4,3]],[17,[4,4]],[16,[3,3,3]]]){
  sizes.forEach((size,color)=>{
    function search(clique,start){
      assert.notEqual(clique.length,size,'Ramsey '+n+' '+clique);
      for(let k=start;k<n;k++){
        if(clique.every(u=>ramseyColor(n,u,k)===color))search([...clique,k],k+1);
      }
    }
    search([],0);
  });
}
function checkVertices(group,label){
  assert(group.children.length,label);
  group.traverse(o=>{
    assert([...o.position.toArray(),...o.scale.toArray(),...o.quaternion.toArray()].every(Number.isFinite),label);
    const a=o.geometry?.getAttribute('position');
    if(a)assert(a.array.every(Number.isFinite),label);
  });
}
const {drawFocus,registeredScenes}=require(math+'sceneKit.ts');
const {solveSystem,drawSystem}=require(math+'linearSystem.ts');
assert.equal(solveSystem({b1:0}).x,3);
assert.equal(solveSystem({b1:0,b2:0}).kind,'parallel');
assert.equal(solveSystem({b1:0,b2:0,c2:3}).kind,'same');
assert.equal(solveSystem({a1:0,b1:0,c1:0}).kind,'line');
assert.equal(solveSystem({a1:0,b1:0,c1:1}).kind,'empty');
assert.equal(solveSystem({a1:0,b1:0,c1:0,a2:0,b2:0,c2:0}).kind,'plane');
for(const variant of ['system_2d','system:cramer','system:det']){
  for(const p of [{},{a1:0,b1:0},{a1:0,b1:0,c1:0,a2:0,b2:0,c2:0},{a1:3,b1:2,a2:2,b2:1,c1:5,c2:-4}]){
    const group=new Group();
    const result=drawSystem(group,variant,p);
    assert(!/NaN|Infinity|undefined/.test(result.headline+result.detail));
    checkVertices(group,variant);
  }
}
const focused=new Set();
function testFocus(model,key){
  const variant=model.sandboxVariant;
  if(!variant.startsWith('focus:'))return;
  assert.equal(variant,'focus:'+key);
  assert(!focused.has(key),key);
  focused.add(key);
  for(const mode of ['defaultValue','min','max']){
    const p=Object.fromEntries(model.params.map(a=>[a.key,a[mode]]));
    const group=new Group();
    const result=drawFocus(group,variant,p);
    checkVertices(group,key);
    assert(result.headline&&result.detail&&!/NaN|Infinity|undefined/.test(result.headline+result.detail),key);
  }
}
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
  testFocus(lesson,lesson.id);
  testModel(lesson,lesson.id);
  c.getLessonFormulaSheet(lesson).forEach((entry,i)=>{
    const proof=c.resolveSubFormulaProof(lesson,entry);
    const model=c.resolveSubFormulaSim(lesson,entry,i);
    assert(proof.method&&proof.qedTeX&&model.sandboxKind,entry.name);
    if(lesson.grade<=12){
      assert(!proof.guide,entry.name);
      assert(!model.shared,entry.name);
    }
    assert(!model.sandboxVariant?.startsWith('bars:'),entry.name);
    const key=lesson.id+'|'+entry.name;
    testFocus(model,key);
    if(extendedProofs[key]){
      assert(proof.steps.length>=10,entry.name);
      assert.deepEqual(proof.steps,extendedProofs[key].steps);
      proofKeys.add(key);
    }
    if(model.sandboxVariant?.startsWith('diagram:')){
      diagramCount++;
      const {Group}=require('three');
      const {drawDiagram,discreteRow}=require(math+'discreteModels.ts');
      const [,a,b,,value]=discreteRow(lesson.grade,entry.name,lesson.id,entry.tex);
      for(let x=a[1];x<=a[2];x++)for(let y=b[1];y<=b[2];y++){
        assert(Number.isFinite(value(x,y)),entry.name+' '+x+','+y);
      }
      const group=new Group();
      const result=drawDiagram(group,model.sandboxVariant,Object.fromEntries(model.params.map(p=>[p.key,p.defaultValue])));
      assert.equal(group.userData.sampled,false,key);
      checkVertices(group,key);
      for(const params of [{x:a[1],y:b[1]},{x:a[2],y:b[2]},{x:a[1],y:b[2],compare:1}]){
        const scene=new Group();
        const text=drawDiagram(scene,model.sandboxVariant,params);
        checkVertices(scene,key);
        assert(!/NaN|Infinity|undefined/.test(text.headline+text.detail),key);
      }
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
assert.equal(proofKeys.size,3);
assert(diagramCount>=678);
assert.deepEqual(focused,new Set(registeredScenes()),'Mọi mô phỏng đã đăng ký phải được mở từ kho bài học');
assert.equal([...focused].filter(key=>key.endsWith('-practice-data')).length,12);
assert.equal([...focused].filter(key=>key.startsWith('g11-trig-related-arcs|')).length,20);
assert(focused.has('g11-calc-derivative-rules|Quy tắc Tích'));
const drills=deck.map(numericDrill).filter(Boolean);
assert(drills.length>=190);
console.log('[Math]',{focus:focused.size,diagrams:diagramCount,olympiadProofs:proofKeys.size,drills:drills.length,lessons:lessons.length,cards:deck.length,guides,shared,bank:bank.length,
 steps:bank.reduce((n,p)=>n+p.steps.length,0),generated:engine.TEMPLATES.length*100});
