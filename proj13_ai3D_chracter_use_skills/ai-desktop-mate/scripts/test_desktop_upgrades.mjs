import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

// Nạp riêng hàm thuần để kiểm tra nhanh mà không khởi động cửa sổ Tauri.
async function fromSource(path) {
  const code = await readFile(new URL('../src/' + path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
  });
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
}
const {computeTimeIntelligence,parseNumberCell, computeAggregation, detectDatasetSchema, isDocumentExcerpt} =
  await fromSource('frontend/features/powerQueryEngine.ts');
for (const [s,n] of [
  ['12,5',12.5], ['1.234,50 ₫',1234.5], ['0,012',0.012], ['(3 200)',-3200],
  ['1,234.50',1234.5], ['5,5%',5.5], ['1.000.000',1000000], ['1e-3',.001],
  ['2025-01-01',null], ['12/10/2025',null], ['',null], ['abc',null], ['1,2,3',null]
]) assert.equal(parseNumberCell(s),n,s);
assert.equal(computeAggregation(Array(301).fill(12.5),[],'sum'),3762.5);
assert.equal(detectDatasetSchema(['Giá'],[['2,4'],['10,6']])[0].kind,'number');
assert.equal(isDocumentExcerpt('DOCX',['Đoạn','Nội dung Word']),true);
assert.equal(isDocumentExcerpt('DOCX',['Tên','Số tiền']),false);
assert.equal(isDocumentExcerpt('PDF',['Phần','Nội dung trích xuất']),true);
const timeline = (dates,interval='month') => computeTimeIntelligence(dates.map((d,i)=>[d,String(i+1)]),
  dates[0] ? 0 : -1,1,'sum',interval,'','',2);
assert.equal(timeline(['','','','']).growthPct,null);
assert.equal(timeline(['2025-01-01','2025-02-01','2025-04-01']).forecastPoints.length,0);
assert.equal(timeline(['2025-01-01','2025-02-01','2025-03-01']).growthPct,50);
assert.equal(timeline(['2024-12-23','2024-12-30','2025-01-06'],'week').forecastPoints[0].key,'2025-W03');
const {chooseWebBuild} = await fromSource('backend/liveWebModes.ts');
for (const [prompt,template] of [['Tạo Kanban','kanban'],['Quản lý thu chi','budget']]) {
  assert.equal(chooseWebBuild(prompt,'auto').template,template);
  assert.equal(chooseWebBuild(prompt + ' có API riêng','auto').template,undefined);
  assert.equal(chooseWebBuild(prompt,'pro').mode,'pro');
}
const {landingAngle,parseEntries,pickIndex} = await fromSource('frontend/features/luckyWheelModel.ts');
assert.deepEqual(parseEntries('Phở\nPhở \n\nBún\nPHỞ'),['Phở','Bún']);
for (let n=2;n<=24;n++) for(let i=0;i<n;i++){
  const stop = landingAngle(274.3,i,n);
  assert.ok(Math.abs((stop + i*360/n)/360 - Math.round((stop+i*360/n)/360)) < 1e-9);
}
assert.equal(pickIndex([5]),5);
assert.throws(()=>pickIndex([]));
const {toolNote} = await fromSource('frontend/features/toolNotes.ts');
assert.match(toolNote('mail__send_message','mcp_mail',[{name:'to',required:true}]),/Gửi.*to.*MCP/);
assert.doesNotMatch(toolNote('budget','local'),/Tra cứu/);
console.log('[PASS] Số liệu, hồ sơ, định tuyến mẫu Live Web và chú thích tool');
