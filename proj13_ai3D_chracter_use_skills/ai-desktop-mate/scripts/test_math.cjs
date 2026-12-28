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
const {calculationSpec}=require(math+'formulaSimResolver.ts');
const {numericAnswer,parseExpression,evaluate}=require(math+'expression.ts');
const bank=require('../public/math/math_problems_bank.json');
const lessons=c.MASTER_MATH_LESSONS;
const deck=formulaDeck(lessons);
// Kiểm tra dữ liệu chuyển giữa đại số, đồ thị và hình học mà không phụ thuộc WebGL.
const {curveParts,constructionFrom,measure,pathOf}=require(math+'labBridge.ts');
const drawFrom=text=>constructionFrom(curveParts(text),-4,4);
const approx=(a,b)=>assert(Math.abs(a-b)<1e-7,String(a)+' ≈ '+b);
const {analyzeCurves,fitThrough}=require(math+'labAnalysis.ts');
const {systemFrom,looksLikeSystem,linesFrom}=require(math+'labSystem.ts');
assert.equal(looksLikeSystem('y=x^2\ny=2x+1'),false);
assert(looksLikeSystem('x=3\ny=2x'));
assert.equal(systemFrom('x=3\ny=2x').y,6);
assert.equal(systemFrom('x+y=3; x-y=1').x,2);
assert.equal(systemFrom('x/2+y/3=1;3x+2y=6').kind,'same');
assert.equal(systemFrom('x=3;x=4').kind,'parallel');
assert.equal(systemFrom('0=1; x=1').kind,'empty');
assert.equal(systemFrom('0=0;0=0').kind,'plane');
assert.equal(systemFrom(linesFrom([[1,2],[1,4],[3,2]])).y,2);
assert.throws(()=>systemFrom('x*y=2; x=1'));
assert.throws(()=>systemFrom('x+y=1; x/(y+1)=3'));
const {historyOf}=require(math+'labWorkspace.ts');
const {solveInequality}=require(math+'quickSolve.ts');
const scan=source=>analyzeCurves(curveParts(source),-4,4);
for(const [expr,n] of [['sin(x)=0.5',3],['(sin(x)-0.2)^2=0',3],['tan(x)=0',3],['x^3-2*x=0',3],
  ['sqrt(x-2)=1',1],['x^2-2*x+1=0',1],['1/(x-0.01)=0',0],['(x^2-1)/(x-1)=2',0],
  ['(x^2-1)^2+0.0000000000001=0',0],['x^2+1=0',0],['x=x',0]]){
  const res=scan(expr);
  assert.equal(res.hits.length,n,expr);
  for(const hit of res.hits)assert(hit.error<1e-9,expr);
}
assert(scan('x=x').coincident);
for(const [lhs,sign,rhs,solution] of [['x^2-5x+6','<=','0','[2; 3]'],['-x^2','>=','0','{0}'],
 ['-2x','>','4','(−∞; -2)'],['(x-1)^2','>','0','ℝ ∖ {1}'],['x^2+1','<','0','∅'],
 ['0','>=','0','ℝ'],['x^2-4','>=','0','(−∞; -2] ∪ [2; +∞)']]){
  const result=solveInequality(parseExpression(lhs,'x'),parseExpression(rhs,'x'),sign);
  assert(result.endsWith('S = '+solution),result);
}
const through=[[-2,1],[3,2],[1,-2]];
const fitted=fitThrough(through).map(t=>parseExpression(t,'x'));
through.forEach(([x,y],i)=>{
  approx(evaluate(fitted[0],{x}),y);
  if(i<2)approx(evaluate(fitted[1],{x}),y);
});
assert.throws(()=>fitThrough([[0,1],[0,2],[1,0]]));
const timeline=historyOf(0);
timeline.push(1,'input',100);timeline.push(2,'input',200);
assert.equal(timeline.go(-1),0);
assert.equal(timeline.go(1),2);
timeline.go(-1);timeline.push(3);
assert(!timeline.canRedo);
assert.equal(drawFrom('sin(x)=0.5').kind,'triangle');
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
  const params=model.params.filter(a=>a.min!==a.max);
  const modes=['defaultValue','min','max'];
  if(params.length===2)modes.push('minMax','maxMin');
  for(const mode of modes){
    const p=Object.fromEntries(model.params.map(a=>[a.key,a[
      mode==='minMax'?(a===params[0]?'min':'max'):
      mode==='maxMin'?(a===params[0]?'max':'min'):mode
    ]]));
    const group=new Group();
    const result=drawFocus(group,variant,p);
    checkVertices(group,key);
    assert(result.headline&&result.detail&&!/NaN|Infinity|undefined/.test(result.headline+result.detail),key);
  }
}
const {specificReasoning}=require(math+'specificReasoning.ts');
const {companions}=require(math+'labCompanions.ts');
const proofBodies=new Map(), usedReasoning=new Set();
const readScene=(key,x,y)=>drawFocus(new Group(),'focus:'+key,{x,y});
for(const x of [15,35,65]) for(const y of [0,.6,1,1.6]){
  const name='imo-geo-simson-miquel|';
  const ratio=readScene(name+'Diện tích tam giác bàn đạp (Euler)',x,y);
  approx(Number(ratio.headline.split(' = ')[1]),Math.abs(1-y*y)/4);
  const simson=readScene(name+'Định lý Simson',x,y);
  assert.equal(simson.headline.includes('không'),y!==1);
  const edge=readScene(name+'Tam giác bàn đạp & Độ dài cạnh',x,y);
  assert(Math.abs(parseFloat(edge.headline.split(' = ')[1])-parseFloat(edge.detail.split(' = ')[1]))<.00002);
}
const bounds='g10-alg-linear-prog|Điều kiện miền nghiệm là đa giác lồi bị chặn';
for(const b of [-1,0,1,2])assert.equal(readScene(bounds,b,4).headline.includes('không'),b<=0);
const expected={
 tens:6,less:7,steps:10,pairs:4,coins:4,compare:1,hundreds:23,money:8,table:15,days:2,clock:45,bars:3,triangle:4,
 rectborder:14,distance:350,seconds:280,share:2,rise:12,grid:12,fractionpart:5/8,decompose:412,same_den:7/12,
 speedavg:40,rates:96,triangle_area:4,tank:3,neg:-1,ratio:60/9,inverse:10,sample:4/7,translation:6,poly:40,
 quadratic:4,sector:8*Math.PI/3-4*Math.sqrt(3),distance_line:1.72,variance:144,conditional:.5,annuity:205,
 partial:3,taylor:Math.E-2.5,ode:Math.LN2,euler:2.25,trapezoid:1/24,projection:1.4,svd:3,tensor:12,
 attention:1/(1+Math.exp(-2)),backprop:18,least:5,robot:3.5,slam:0,control:-2,projection3d:1,physics:6,discrete:10,
 'imo-alg-polynomials-roots-unity':6,'imo-alg-sequences-recurrence':15,'imo-geo-inversion':.6,
 'imo-geo-nine-point-feuerbach':2/3,'imo-nt-fibonacci-fermat':3,'imo-nt-arithmetic-functions-dirichlet':14,
 'imo-comb-extremal-double-counting':5,'imo-comb-graph-ramsey-turan':0,
};
for(const [code,answer] of Object.entries(expected)){
 const id=code.startsWith('imo-')?code:'lab-'+code;
 const key=id+'|'+companions[id][0].name;
 const actual=Number(readScene(key).headline.split(' = ').at(-1));
 assert(Math.abs(actual-answer)<=1e-5*Math.max(1,Math.abs(answer)),key+' '+actual+' vs '+answer);
}
const mainProofs=new Map();
for(const lesson of lessons){
  const body=lesson.proof.steps.map(s=>s.explanation).join('').normalize('NFC').replace(/\s+/gu,'');
  assert(body.length>0&&!mainProofs.has(body),lesson.id+' trùng diễn giải chính với '+mainProofs.get(body));
  mainProofs.set(body,lesson.id);
}
const {theoremProofs}=require(math+'theoremProofs.ts');
let outlines=0;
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
  assert(!lesson.sandboxVariant.startsWith('surface:'),lesson.id);
  testFocus(lesson,lesson.id);
  if(lesson.id.startsWith('lab-') && lesson.exampleModel?.sandboxVariant.startsWith('surface:')){
    const tree=parseExpression(lesson.exampleModel.sandboxVariant.slice(8),'xy');
    for(const x of [lesson.params[0].min,lesson.params[0].max])for(const y of [lesson.params[1].min,lesson.params[1].max]){
      const z=evaluate(tree,{x,y});
      const actual=Number(readScene(lesson.id,x,y).headline.split(' = ').at(-1));
      assert(Math.abs(z-actual)<1e-5*Math.max(1,Math.abs(z)),lesson.id+' '+x+' '+y);
    }
  }
  testModel(lesson.exampleModel??lesson,lesson.id);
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
    const body=proof.steps.join('').normalize('NFC').replace(/\s+/gu,'');
    assert(body.length>=12&&!proof.steps.some(s=>!s.trim()),key);
    assert(!proofBodies.has(body),key+' trùng lập luận với '+proofBodies.get(body));
    proofBodies.set(body,key);
    if(proof.outline)outlines++;
    if(Object.hasOwn(specificReasoning,key))usedReasoning.add(key);
    testFocus(model,key);
    if(extendedProofs[key]){
      assert(proof.steps.length>=10,entry.name);
      assert.deepEqual(proof.steps,extendedProofs[key].steps);
      proofKeys.add(key);
    }
    // Kiểm tra cả sơ đồ cũ của các thẻ đã nâng cấp lên mô hình tương tác.
    const fallbackDiagram=Object.hasOwn(theoremProofs,key)?require(math+'discreteModels.ts').discreteSpec(lesson.grade,entry.name,lesson.id,entry.tex):null;
    const diagram=model.sandboxVariant?.startsWith('diagram:')?model:fallbackDiagram;
    if(diagram?.sandboxVariant.startsWith('diagram:')){
      diagramCount++;
      const {Group}=require('three');
      const {drawDiagram,discreteRow}=require(math+'discreteModels.ts');
      const [,a,b,,value]=discreteRow(lesson.grade,entry.name,lesson.id,entry.tex);
      for(let x=a[1];x<=a[2];x++)for(let y=b[1];y<=b[2];y++){
        assert(Number.isFinite(value(x,y)),entry.name+' '+x+','+y);
      }
      const group=new Group();
      const result=drawDiagram(group,diagram.sandboxVariant,Object.fromEntries(diagram.params.map(p=>[p.key,p.defaultValue])));
      assert.equal(group.userData.sampled,false,key);
      checkVertices(group,key);
      for(const params of [{x:a[1],y:b[1]},{x:a[2],y:b[2]},{x:a[1],y:b[2],compare:1}]){
        const scene=new Group();
        const text=drawDiagram(scene,diagram.sandboxVariant,params);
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
    assert(!model.sandboxVariant.startsWith('surface:'),entry.name);
    if(!entry.derivation)testModel(calculationSpec(lesson,entry,i),entry.name);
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
assert.deepEqual(usedReasoning,new Set(Object.keys(specificReasoning)));
assert(lessons.every(l=>c.getLessonFormulaSheet(l).length>0));
assert.equal(proofKeys.size,3);
assert(diagramCount>=678);
assert.equal(outlines,0);
// Các kiểm tra dùng công thức hoặc thuật toán khác với phần dựng hình.
const olymp=require(math+'contestLessons.ts');
const theorem=require(math+'theoremScenes.ts');
const keys=Object.keys(theoremProofs);
assert.equal(keys.length,12);
for(const key of keys){
  assert(focused.has(key),key);
  assert(theoremProofs[key].requires&&theoremProofs[key].steps.length>=4,key);
}
for(const lesson of olymp.contestLessons) for(const item of lesson.formulaSheet){
  const proof=c.resolveSubFormulaProof(lesson,item);
  assert(proof.reference&&proof.alternatives.length>=1,item.name);
  assert.notDeepEqual(proof.steps,proof.alternatives[0].steps);
  assert(focused.has(lesson.id+'|'+item.name));
}
for(let i=1;i<=200;i++){
 const terms=theorem.squares(i);
 assert(terms.length===4 && terms.every(Number.isInteger));
 assert.equal(terms.reduce((s,t)=>s+t*t,0),i);
}
for(let a=3;a<=7;a+=.25)for(let t=35;t<=85;t+=5){
 const {center,B,C,M,J,r,rho,R}=theorem.excircle(a,t);
 approx(center.distanceTo(B),R);approx(center.distanceTo(C),R);
 approx(M.distanceTo(center)+rho,R);
 approx(M.clone().cross(C).length()/C.length(),rho);
 approx(J.clone().sub(B).cross(C.clone().sub(B)).length()/C.distanceTo(B),r);
}
for(let t=15;t<=65;t+=5){
 const text=readScene('imo-geo-harmonic-pole-polar|Định lý Pascal (Lục giác nội tiếp)',t,1);
 approx(Number(text.headline.split(' = ')[1]),0);
}
for(let x=1;x<=3;x+=.25)for(let y=3;y<=6;y+=.25)
 assert(readScene('imo-geo-nine-point-feuerbach|Định lý Feuerbach (Nội tiếp)',x,y).detail.endsWith('= 0.'));
for(let n=2;n<=512;n++){
 assert(Array.from({length:n-1},(_,k)=>n+1+k).some(theorem.prime));
 if(!theorem.prime(n)){
   let count=0;for(let k=2;k<=n;k++)if(n%k===0&&theorem.prime(k))count++;
   assert.equal(olymp.divisorCheck(n).bad<0,count===1);
 }
}
let a=1/3;
for(let j=0;j<12;j++){
 const t=olymp.inverseP(a);assert(t>a&&t<1);approx(t**4-t**3+t,a);
 assert(1-t<=(1-a)*27/28+1e-12);a=t;
}
const answers=[];
for(let x=1;x<500;x++)for(let y=1;y<500;y++){
 if((x-y-4)%1111===0&&(x**3-y**3-76)%1111===0)answers.push([x,y]);
}
assert.deepEqual(answers,[[350,346],[361,357]]);
for(const [x,y] of answers)for(let n=1;n<120;n+=2)
 assert.equal(Number((BigInt(x)**BigInt(n)-BigInt(y)**BigInt(n))%1111n),olymp.lucasTerm(n,1111));
for(let n=0;n<100;n++)assert.equal(olymp.lucasTerm(n,24),[2,4,18,4,10,20,18,20][n%8]);
for(let n=1;n<=16;n++)for(let mode=0;mode<=2;mode++){
 const {red,best,score}=olymp.ninja(n,mode);
 const bound=1+Math.floor(Math.log2(n));
 assert(score>=bound);
 if(!mode)assert.equal(score,bound);
 assert(best.every((v,i)=>v<=i&&v>=0&&(!i||[0,1].includes(v-best[i-1]))));
 assert.equal(best.filter((v,i)=>v===red[i]).length,score);
 if(n<=10){
   let maximum=0;
   for(let mask=0;mask<2**(n-1);mask++){
     let j=0,s=1;for(let i=1;i<n;i++){j+=mask>>(i-1)&1;if(red[i]===j)s++;}
     maximum=Math.max(maximum,s);
   }
   assert.equal(score,maximum);
 }
}
for(let n=2;n<=9;n++)for(let m=2;m<=9;m++){
 const moves=olymp.flips(m,n);
 const state=Array(m*n).fill(0);
 for(const move of moves){
   const [a,b,c]=move;
   assert(a>=0&&a%n<n-1&&b===a+n+1&&b<m*n&&(c===a+1||c===a+n));
   for(const k of move)state[k]^=1;
 }
 assert.equal(state.every(v=>v===1),m*n%3===0);
}
for(let p=0;p<=95;p+=5){
 const xs=Array.from({length:100},(_,i)=>i%2?1+p/100:1-p/100);
 const {ns,cost}=olymp.rounding(xs);
 assert.equal(ns.reduce((s,v)=>s+v,0),100);
 approx(cost,Math.min(p,100-p));
}
for(let i=7;i<=16;i++)for(let t=75;t<=105;t++){
 const {A,B,C,D,E,M,center}=olymp.pentagon(i/20,t*Math.PI/180);
 approx(A.clone().sub(B).dot(C.clone().sub(B)),0);
 approx(A.clone().sub(E).dot(D.clone().sub(E)),0);
 approx(center.distanceTo(A),center.distanceTo(C));approx(center.distanceTo(D),center.distanceTo(C));
 approx(A.clone().sub(M).cross(center.clone().sub(M)).length(),0);
 const ps=[A,B,C,D,E];assert(ps.every((v,j)=>ps[(j+1)%5].clone().sub(v).cross(ps[(j+2)%5].clone().sub(v)).z>0),'pentagon '+i+','+t);
}
for(const x of [-2,-1,0,1,2]){
 const txt=readScene('stem-calc-fourier-fft|Biến đổi Fourier liên tục (FT & IFT)',10,x);
 assert(Number(txt.headline.split(' · ')[1])<1e-8);
}
assert.equal(readScene('g11-geo-solids-complete|Bất đẳng thức đẳng chu 3D',3,100).headline,'V / V cầu = 1');
assert(readScene('stem-prob-info-theory|Định lý Giới hạn Trung tâm (CLT)',100,50).headline.includes('σ = 5'));
assert.deepEqual(focused,new Set(registeredScenes()),'Mọi mô phỏng đã đăng ký phải được mở từ kho bài học');
assert.equal([...focused].filter(key=>key.endsWith('-practice-data')).length,12);
assert.equal([...focused].filter(key=>key.startsWith('g11-trig-related-arcs|')).length,20);
assert(focused.has('g11-calc-derivative-rules|Quy tắc Tích'));
// Các ví dụ mặc định và bài tự chấm phải cùng dùng dữ kiện của mô hình.
const school = lessons.filter(l=>l.id.startsWith('school-'));
const schoolDeck=deck.filter(i=>school.includes(i.lesson));
assert.equal(school.length,36);
assert.equal(schoolDeck.length,73);
for(let i=1;i<=12;i++)assert.equal(school.filter(l=>l.grade===i).length,3);
for(const card of schoolDeck){
 const {lesson:l,idx}=card;
 const key=l.id+(idx<0?'':'|'+card.name);
 assert(focused.has(key),key);
 const drill=numericDrill(card);
 assert(drill.task&&Number.isFinite(drill.answer)&&drill.explanation,key);
 assert(!/\{[xyv]\}|undefined|NaN/.test(drill.task+drill.explanation),key);
 if(idx===-1){
  assert.equal(l.examples.length,2);
  for(const ex of l.examples){
   const {x,y}=ex.presetParams,r=readScene(key,x,y);
   assert.equal(ex.problem,r.detail,key);
   assert.equal(ex.substitutionTeX,r.headline,key);
  }
 }else{
  const e=c.getLessonFormulaSheet(l)[idx],p=c.resolveSubFormulaSim(l,e,idx);
  const [x,y]=p.params.map(t=>t.defaultValue),r=readScene(key,x,y);
  assert.equal(e.note,r.detail,key);
  assert(e.solution.steps.includes(r.headline),key);
 }
}
const schoolValue=(id,x,y,index=-1)=>{
 const item=school.find(l=>l.id==='school-'+id);
 const key=item.id+(index<0?'':'|'+item.formulaSheet[index].name);
 return readScene(key,x,y).headline;
};
assert(schoolValue('1-hour',12,1,0).endsWith('số 1.'));
assert(schoolValue('1-week',6,1).includes('Chủ nhật'));
assert(schoolValue('2-carry',9,9).endsWith('38'));
assert(schoolValue('2-carry',0,9,0).endsWith('31'));
assert(schoolValue('3-digits',19,1,0).includes('XIX'));
assert(schoolValue('4-round',99,500).endsWith('100000'));
assert(schoolValue('4-round',99,499).endsWith('99000'));
assert(schoolValue('5-decimal',7,95,0).includes('là 8.'));
assert(schoolValue('6-data',15,15).startsWith('Khớp'));
assert(schoolValue('7-real',25,1,0).endsWith('5'));
assert(schoolValue('8-sampling',16,16,0).endsWith('2'));
assert(schoolValue('9-linear',1,1,1).includes('1 nghiệm'));
for(let x=2;x<=8;x++)for(let y=2;y<=8;y++){
 const ratios=[-1,0].map(i=>schoolValue('10-tree',x,y,i).split(' ≈ ')[0].split(' / ').map(Number));
 const pairs=Array.from({length:x+y},(_,i)=>i<x);
 const same=pairs.reduce((total,u,i)=>total+pairs.filter((v,j)=>j!==i&&u===v).length,0);
 assert.equal(ratios[0][0],same);
 assert.equal(ratios[0][1],(x+y)*(x+y-1));
 assert.equal(ratios[1][0]+same,ratios[0][1]);
}
assert(schoolValue('11-projection',4,-1).endsWith('= -4'));
assert(schoolValue('11-quartile',5,10).endsWith('15'));
assert(schoolValue('12-variation',3,1).includes('55'));
assert(schoolValue('12-spread',0,2,0).endsWith('= 0'));
// Duyệt toàn miền dữ kiện, kiểm tra phép đảo từ dữ kiện đã hiển thị thay vì dữ kiện ẩn.
{
  const {relationLessons,relationTasks,compute}=require(math+'school/relations.ts');
  const {relationSource}=require(math+'school/sources.ts');
  const {show}=require(math+'school/isolate.ts');
  assert.equal(relationLessons.length,144);
  assert.equal(relationTasks.size,432);
  for(let g=1;g<=12;g++)assert.equal(relationLessons.filter(l=>l.grade===g).length,12);
  const previous=new Set(deck.filter(d=>!d.lesson.id.startsWith('rel-')).map(d=>d.tex.replace(/\s+/g,'')));
  for(const item of deck.filter(d=>d.lesson.id.startsWith('rel-'))){
    const key=item.tex.replace(/\s+/g,'');
    assert(!previous.has(key),item.name+' trùng biểu thức '+key);
    previous.add(key);
    assert(Number.isFinite(numericDrill(item).answer));
  }
  const forms=new Set();
  let total=0;
  for(const [key,t] of relationTasks){
    const {target,source:r,expr}=t;
    assert(focused.has(key),key);
    assert(relationSource(r.id).url.startsWith('https://'));
    forms.add(JSON.stringify(expr));
    const [a,b]=r.axes;
    const visible=show(expr,{x:'x',y:'y',z:'z'},false);
    const parsed=parseExpression(visible,'xyz');
    for(let x=a[1];x<=a[2];x+=a[4])for(let y=b[1];y<=b[2];y+=b[4]){
      const v=compute(t,x,y),env={x,y,z:v.z};
      assert(Math.abs(v.answer-env[target])<1e-6,key+' tại '+x+','+y);
      assert(Math.abs(evaluate(parsed,env)-env[target])<1e-6,key+' lỗi hiển thị '+visible);
      if(r.grade<4)assert(Number.isInteger(v.answer),key);
      if(target==='z'){
        if(r.id==='rel-9-chord')approx((v.z/2)**2+y*y,x*x);
        if(r.id==='rel-11-log')approx(y**v.z,x);
        if(r.id==='rel-5-walk')approx((x+2*y)**2-x*x,v.z);
        if(r.id==='rel-12-area')approx(v.z,y*4*(x*y*y/4)/6);
        if(r.id==='rel-9-pairs')approx(v.z,(x/20)*(y/19)+(y/20)*(x/19));
        if(r.id==='rel-10-ellipse')approx(Math.hypot(v.z/2,y),x);
        if(r.id==='rel-12-disk')approx(v.z,Math.PI*(x*y)*y/2);
      }
      total++;
    }
  }
  console.log('[Relations]',{total,expressions:forms.size});
}
{
 const {studyData}=require(math+'school/study.ts');
 const {curves}=require(math+'school/curveStudies.ts');
 const {relationSource}=require(math+'school/sources.ts');
 const {show}=require(math+'school/isolate.ts');
 const studyDeck=deck.filter(d=>studyData.has(d.lesson.id));
 const forms=new Set();
 let count=0;
 const close=(a,b,msg)=>assert(Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b)),msg+' '+a+' vs '+b);
 for(let g=1;g<=12;g++)assert(studyDeck.filter(d=>d.lesson.grade===g).length>=10);
 for(const card of studyDeck){
  const {lesson:l,idx}=card,key=l.id+(idx<0?'':'|'+card.name),s=studyData.get(l.id);
  assert(focused.has(key)&&relationSource(l.id).url.startsWith('https://'),key);
  const q=numericDrill(card);
  assert(q.task&&q.explanation&&Number.isFinite(q.answer),key);
  const index=idx+1,[a,b]=s.axes;
  const tree=parseExpression(s.rules[index][1],'xy');
  forms.add(JSON.stringify(tree));
  const visible=parseExpression(show(tree,{x:'x',y:'y',z:'z'},false),'xy');
  for(let x=a[1];x<=a[2];x+=a[4]??1)for(let y=b[1];y<=b[2];y+=b[4]??1){
   const v=evaluate(tree,{x,y});
   close(v,evaluate(visible,{x,y}),key);
   if(s.grade<=3)assert(v>=0&&Number.isInteger(v),key);
   if(s.slug==='divisors'){
    const n=2**x*3**y;
    let expected=0;
    for(let j=1;j<=n;j++)if(n%j===0)expected+=[j%2===0,j%6===0,j%6!==0,j%4===0&&j%3!==0,j!==1&&j!==n,j%2?j:0,j][index];
    close(v,expected,key);
   }
   if(s.slug==='segments'){
    let expected=0;
    for(let j=1;j<x;j++)for(let k=j+1;k<=x;k++)expected+=[true,k-j>1,(j===1)!==(k===x),j>1&&k<x,j<3&&k>3][index];
    close(v,expected,key);
   }
   if(s.slug==='pascal'||s.slug==='pairsum'){
    let expected=0;
    for(let n=s.slug==='pascal'?0:x;n<=x;n++)for(let j=0;j<2**n;j++){
     const k=j.toString(2).replaceAll('0','').length;
     expected+=s.slug==='pascal'?[true,k===1,k===2,k===3,n===x&&k%2===0,n===x&&k>=2&&k<=x-2][index]:
       [k,k*(k-1),k*k,k**3,k*(x-k),2**k,k*2**k][index];
    }
    close(v,expected,key);
   }
   if(s.slug==='roots'){
    const d=Math.sqrt(x*x-4*y),a=(x+d)/2,b=(x-d)/2;
    close(v,[a**3+b**3,a**4+b**4,a**5+b**5,a/b+b/a,a**-3+b**-3,(a*a+1)*(b*b+1),(a-1)**2+(b-1)**2][index],key);
   }
   if(s.space){
    const n=Number(s.slug.at(-1)),r=x/(2*Math.tan(Math.PI/n)),R=Math.hypot(x/2,r),S=n*x*r/2;
    const k=s.slug.startsWith('prism')?1:s.slug.startsWith('pyramid')?0:.5;
    const h=Math.hypot(y,r*(1-k)),e=Math.hypot(y,R*(1-k));
    const side=n*x*(1+k)*h/2,all=side+S*(1+k*k),edges=n*(x*(1+k)+e);
    const vol=S*y*(1+k+k*k)/3;
    close(v,(k===1?[all,edges,vol,side,vol/2,Math.hypot(y,R),y*(n===3?R+r:2*R),Math.hypot(y/2,R)]:
     k===0?[h,e,side/n,side,all,edges,vol,S/4,vol/8]:[vol,h,e,side,all,edges,S*.75**2])[index],key);
   }
   count++;
  }
 }
 for(const [id,,...expr] of curves){
  const [f,d,F,Q]=expr.slice(0,4).map(s=>{const t=parseExpression(s,'x');return x=>evaluate(t,{x});});
  const diff=(f,x)=>(f(x+.00001)-f(x-.00001))/.00002;
  for(let i=0;i<=32;i++){
   const x=1+i/16;
   close(d(x),diff(f,x),id);close(f(x),diff(F,x),id);close(f(x)**2,diff(Q,x),id);
  }
  for(const x of [1.25,1.5,1.75])for(const y of [2,2.5,3]){
   const sum=g=>{let z=0;for(let j=0;j<2048;j++)z+=g(x+(j+.5)*(y-x)/2048);return z*(y-x)/2048;};
   const area=sum(f),trap=(y-x)*(f(x)+f(y))/2;
   const expected=[area,area/(y-x),trap,area-trap,area-(y-x)*f((x+y)/2),Math.PI*sum(t=>f(t)**2)];
   studyData.get('study-12-area'+id).rules.forEach(([,s],j)=>close(evaluate(parseExpression(s,'xy'),{x,y}),expected[j],id+' '+s));
  }
 }
 console.log('[Studies]',{lessons:studyData.size,cards:studyDeck.length,forms:forms.size,count});
}
require('./test_math_core.cjs')({math,c,lessons,focused,deck,numericDrill});
require('./math_audit.cjs')({lessons,c,deck});
const drills=deck.map(numericDrill).filter(Boolean);
assert(drills.length>=190);
console.log('[Math]',{focus:focused.size,diagrams:diagramCount,proofs:proofBodies.size,outlines,olympiadProofs:proofKeys.size,drills:drills.length,lessons:lessons.length,cards:deck.length,guides,shared,bank:bank.length,
 steps:bank.reduce((n,p)=>n+p.steps.length,0),generated:engine.TEMPLATES.length*100});
