// Kiểm kê tất cả thẻ chạy thật. Tên thẻ là khóa ổn định khi đổi thứ tự bảng.
// Một liên kết hợp lệ chỉ chứng tỏ có tư liệu đối chiếu, không chứng nhận nội dung đúng.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const targets=require('./math_targets.json');
module.exports=function audit({lessons,c,deck}){
 const all=[],index=new Map(),variants=new Map(),formulas=new Map(),groups=new Map(),covered=[],seen=new Set();
 const trim=t=>(t??'').normalize('NFC').trim();
 const key=(id,name)=>JSON.stringify([id,name]);
 const add=(map,k)=>map.set(k,(map.get(k)??0)+1);
 const fraction=(a,n)=>n?a+'/'+n+' ('+(100*a/n).toFixed(1).replace('.',',')+'%)':'—';
 for(const l of lessons){
  const sheet=c.getLessonFormulaSheet(l);
  for(let i=-1;i<sheet.length;i++){
   const e=sheet[i],name=e?e.name:l.title,formula=trim(e?e.tex:l.formulaTeX);
   const proof=e?c.resolveSubFormulaProof(l,e):l.proof;
   const model=e?c.resolveSubFormulaSim(l,e,i):l;
   const argument=proof.steps.map(x=>trim(typeof x==='string'?x:x.explanation));
   const variant=model.sandboxVariant,normalized=formula.replace(/\s+/gu,'');
   const record={grade:l.grade,id:l.id,name,formula,normalized,argument,variant,i,refs:[]};
   assert(formula&&name&&variant&&argument.length&&argument.every(Boolean),key(l.id,name));
   assert(!index.has(key(l.id,name)),'Trùng tên trong bài '+key(l.id,name));
   all.push(record);index.set(key(l.id,name),record);add(variants,variant);add(formulas,normalized);
  }
 }
 assert.equal(all.length,deck.length);
 for(const [set,grade,goal,id,name] of targets){
  const k=JSON.stringify([set,grade,goal]);
  assert(!seen.has(k),k);seen.add(k);
  const record=id?index.get(key(id,name)):undefined;
  if(id)assert(record,'Mất liên kết '+k+' '+key(id,name));
  const group=grade?'Lớp '+grade+' · '+set:set;
  const row={group,set,grade,goal,record};
  if(!groups.has(group))groups.set(group,[]);
  groups.get(group).push(row);covered.push(row);
  if(record)record.refs.push(group+' · '+goal);
 }
 // Đếm mục và thẻ riêng để không đồng nhất số liên kết với độ rộng của kho.
 const mapped=all.filter(x=>x.refs.length);
 const right=r=>r.record&&(!r.grade||r.grade===r.record.grade);
 function stats(rs){
  const ok=rs.filter(right);
  return [fraction(ok.length,rs.length),rs.filter(r=>r.record&&!right(r)).length,
   fraction(ok.filter(r=>r.record.argument.length>=2).length,rs.length),
   fraction(ok.filter(r=>r.record.variant).length,rs.length)].join(' | ');
 }
 const report=['# Đối chiếu Math Studio','',
  'Phạm vi gồm các mục kiến thức được biên soạn theo [GDPT 2018 môn Toán](https://congvienchuc.com/van-ban-phap-luat/chuong-trinh-gdpt-2018-mon-toan/), một bộ mở rộng tự chọn và các đề cụ thể. Danh mục gộp các kỹ năng gần nhau, có cả chuyên đề lựa chọn. Không dùng các tỷ lệ này để suy ra phần trăm toàn bộ chương trình hoặc mọi kỳ thi.','',
  'Một mục đạt khi tìm đúng mã bài và tên thẻ cùng lớp. Thẻ có thể nằm ở bài chính hoặc mở rộng. Cột khác lớp chỉ ghi nhận đối chiếu bổ sung. Cột lập luận đếm ít nhất hai bước văn bản. Cột mô hình kiểm tra có liên kết. Hai cột này lấy mẫu số là tổng mục, không đo tính đúng của chứng minh hay độ trung thực của hình.','',
  'Đã gắn '+mapped.length+' thẻ trong '+all.length+' thẻ với ít nhất một mục. Còn '+(all.length-mapped.length)+' thẻ chỉ kiểm tra cấu trúc. Một số mục dùng trường hợp minh họa hoặc chỉ mô tả thao tác. Ví dụ dựng hình bằng êke cần thực hành với dụng cụ để đánh giá kỹ năng.','',
  'Đếm từng ý HSG riêng, từng bài IMO riêng. Sáu đề mục được chọn từ Shortlist 2023 cũng xuất hiện trong IMO 2023 nên không cộng hai hàng này.','',
  '[HSG 2025](https://cdn.thuvienphapluat.vn/uploads/DanLuat-BanAn/2024/TVBA/HSG_Toan.pdf) · [HSG 2026](https://bcp.cdnchinhphu.vn/334894974524682240/2026/1/19/01-toan-1768812781454883908100.pdf) · [IMO 2023](https://www.imo-official.org/assets/documents/problems/2023/2023_eng.pdf) · [IMO 2024](https://www.imo-official.org/assets/documents/problems/2024/2024_eng.pdf) · [IMO 2025](https://www.imo-official.org/assets/documents/problems/2025/2025_eng.pdf) · [Shortlist 2023](https://www.imo-official.org/assets/documents/problems/2023/IMO2023SL.pdf)','',
  '| Phạm vi | Có thẻ đúng lớp hoặc đề | Khác lớp | Có ≥2 bước | Có mô hình |','|---|---:|---:|---:|---:|'];
 for(const set of ['GDPT','Mở rộng']){
  const rs=covered.filter(r=>r.set===set);
  report.push('| **'+set+'** | '+stats(rs)+' |');
  for(const [group,rows] of groups)if(rows[0].set===set)report.push('| '+group+' | '+stats(rows)+' |');
 }
 for(const [group,rows] of groups)if(!rows[0].grade)report.push('| '+group+' | '+stats(rows)+' |');
 report.push('','## Cần bổ sung hoặc xác nhận','');
 for(const [group,rows] of groups){
  const missing=rows.filter(r=>!right(r)).map(r=>r.goal+(r.record?' (ở lớp '+r.record.grade+')':''));
  if(missing.length)report.push('- **'+group+'** — '+missing.join(', ')+'.');
 }
 report.push('','## Kiểm kê toàn bộ kho','',
 'Công thức chính và mở rộng được ghi theo vị trí trong ứng dụng. Nhóm Mở rộng ở bảng trên phân loại theo kiến thức, nên có thể đối chiếu với cả thẻ chính.','',
 'Số bước là chỉ báo để đọc lại. Một bước có thể đủ cho định nghĩa. Một biểu thức viết nhiều lần có thể được dùng cho tình huống khác nhau. Tên mô hình giống nhau có thể dùng bộ tham số khác nhau.','',
 '| Lớp | Chính | Mở rộng | Có lời giải | Chỉ một bước | Có mô hình |','|---|---:|---:|---:|---:|---:|');
 for(const grade of [1,2,3,4,5,6,7,8,9,10,11,12,0]){
  const rows=all.filter(x=>!grade||x.grade===grade);
  report.push('| '+[grade||'Tổng',rows.filter(x=>x.i<0).length,rows.filter(x=>x.i>=0).length,rows.filter(x=>x.argument.length).length,rows.filter(x=>x.argument.length===1).length,rows.filter(x=>x.variant).length].join(' | ')+' |');
 }
 report.push('','Có '+formulas.size+' chuỗi công thức khác nhau sau chuẩn hóa Unicode và bỏ khoảng trắng. Đếm chuỗi không phân biệt được các biểu thức tương đương.','',
 '[Đối chiếu từng mục](math_targets.csv) · [Mọi thẻ kèm nội dung lập luận và mã mô hình](math_cards.csv)','',
 'Nguồn đọc thêm cho [hệ thức Fuss](https://www.cut-the-knot.org/Curriculum/Geometry/Fuss.shtml).','',
 'Để cập nhật các tệp này sau khi thay đổi dữ liệu, chạy lệnh kiểm tra Math với tùy chọn --report. Các kiểm thử thông thường không ghi báo cáo.');
 console.log('[Audit]',all.length,targets.length,report.filter(l=>l.startsWith('| **')||l.startsWith('| Tổng')));
 if(!process.argv.includes('--report'))return;
 function save(file,body){fs.writeFileSync(path.join(__dirname,'..',file),body,'utf8');}
 // Ngăn các chuỗi đầu ô bị Excel thực thi như công thức.
 const quote=x=>{const s=String(x??'');return '"'+(/^\s*[+=@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';};
 const csv=(file,rows)=>save(file,'\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n');
 save('MATH_AUDIT.md',report.join('\n')+'\n');
 csv('math_targets.csv',[['Bộ','Lớp yêu cầu','Mục','Trạng thái','Lớp trong app','Mã','Tên','Công thức','Số bước','Mô hình'],
 ...covered.map(r=>{const x=r.record;return [r.set,r.grade||'',r.goal,right(r)?'Có thẻ':x?'Khác lớp':'Cần đối chiếu',x?.grade,x?.id,x?.name,x?.formula,x?.argument.length,x?.variant];})]);
 csv('math_cards.csv',[['Lớp','Mã','Loại','Tên','Công thức','Số bước','Lập luận','Mô hình','Số thẻ cùng chuỗi công thức','Số thẻ cùng mã mô hình','Liên kết đối chiếu'],
 ...all.map(x=>[x.grade,x.id,x.i<0?'Chính':'Mở rộng',x.name,x.formula,x.argument.length,x.argument.join('\n'),x.variant,formulas.get(x.normalized),variants.get(x.variant),x.refs.join('\n')])]);
};
