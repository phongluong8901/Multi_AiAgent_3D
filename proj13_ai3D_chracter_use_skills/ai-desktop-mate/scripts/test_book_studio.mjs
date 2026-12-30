import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

async function exercise(){
  localStorage.setItem('mate_book_auto_vi_v1','false');
  const catalog = await import('/src/frontend/features/bookStudio/bookCatalog.ts');
  const ui = await import('/src/frontend/features/bookStudioUi.ts');
  const book = catalog.CURATED_BOOKS[0];
  book.chapters = [{id:'c',title:'Chương thử',paragraphs:Array.from({length:40},(_,i)=>'Đoạn đọc thử số '+i)}];
  const noop = ()=>{};
  ui.initBookStudioUi({closeOthers:noop,makeDialogDraggable:noop,syncHitboxToRust:noop,speakMessage:noop});
  ui.toggleBookStudioModal(true);
  const el = selector => document.querySelector(selector);
  const click = selector => el(selector).click();
  const check = (ok,msg)=>{if(!ok) throw Error(msg)};
  const progress = ()=>catalog.loadAllBookProgress()[book.id].paragraphIdx;
  const open = ()=>click('#btn-bk-hero-read');
  open();
  click('.bk-para[data-p-idx="12"]');
  check(progress()===12,'click');
  click('#btn-bk-player-next');
  check(progress()===13,'next');
  click('#btn-bk-player-prev');
  check(progress()===12,'prev');
  const quote = '[data-para-act="highlight"][data-p-idx="12"]';
  click(quote);
  click(quote);
  check(catalog.loadBookHighlights().length===1,'duplicate');
  click('[data-bk-nav="notes"]');
  const field = el('[data-note-id]');
  field.value = 'Ghi chú <test> & </textarea>';
  field.dispatchEvent(new Event('input'));
  check(catalog.loadBookHighlights()[0].note===field.value,'note');
  click('[data-bk-nav="shelf"]');
  check(el('.bk-shelf-mini-prog span').style.width==='32%','progress');
  open();
  const scroll=el('#bk-reader-scroll');
  check(scroll.scrollTop>0 && el('.bk-para.is-speaking').dataset.pIdx==='12','restore');
  const seek=el('#bk-player-seek');
  seek.value='50';
  seek.dispatchEvent(new Event('change'));
  check(progress()===20,'seek');
  click('[data-bk-nav="notes"]');
  check(el('[data-note-id]').value===field.value,'escape');
  const search=el('#bk-note-search');
  for(const [query,count] of [['ghi chu',1],['khong ton tai',0],['doan doc',1],['',1]]) {
    search.value=query;
    search.dispatchEvent(new Event('input'));
    check(document.querySelectorAll('[data-note-id]').length===count,'search '+query);
  }
  click('#bk-review-notes');
  check(!el('.bk-recall').open && !el('[data-note-id]'),'hidden answer');
  click('.bk-recall summary');
  check(el('.bk-recall').open && el('.bk-recall div').textContent===field.value,'reveal');
  click('#bk-review-notes');
  click('[data-return-id]');
  check(progress()===12 && el('.bk-para.is-speaking').dataset.pIdx==='12','return');
  scroll.dispatchEvent(new Event('wheel'));
  scroll.scrollTop=scroll.scrollHeight;
  scroll.dispatchEvent(new Event('scroll'));
  await new Promise(resolve=>setTimeout(resolve,250));
  check(progress()===39,'scroll '+progress());
  click('[data-bk-nav="notes"]');
  click('[data-del-hl]');
  check(!catalog.loadBookHighlights().length,'delete');
  // Deterministic service responses. The separate native test uses real providers.
  const {translateReadingBatch}=await import('/src/frontend/features/bookStudio/readingTranslation.ts');
  let count=0;
  let inFlight=0;
  let peak=0;
  window.__TAURI_INTERNALS__={invoke:async(cmd,args)=>{
    if(cmd!=='translate_text_quick')throw Error('unavailable');
    count++;
    inFlight++;
    peak=Math.max(peak,inFlight);
    await new Promise(resolve=>setTimeout(resolve,10));
    inFlight--;
    if(args.text==='quota')return {translated_text:'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.'};
    if(args.text.length>480)throw 'TRANSLATION_SPLIT_REQUIRED';
    return {translated_text:args.text.split('\n').map(s=>'Đã dịch '+s).join('\n')};
  }};
  const requests=['First paragraph','Second paragraph'];
  const [first,duplicate]=await Promise.all([translateReadingBatch(requests),translateReadingBatch([requests[1]])]);
  check(count===1 && first[1]===duplicate[0],'shared translation');
  await Promise.all(Array.from({length:7},(_,i)=>translateReadingBatch(['English line '+i])));
  check(peak===3,'translation concurrency');
  const long=await catalog.translateTextToVietnamese('Word '.repeat(800)+'Final marker.');
  check(long.endsWith('Final marker.'),'split translation');
  check(await catalog.translateTextToVietnamese('quota')==='' && catalog.translationQuotaReached(),'quota response');
  const before=count;
  check(await catalog.translateTextToVietnamese('More text')==='' && count===before,'quota cooldown');
  document.body.textContent='BOOK_TEST_OK';
}

const profile=mkdtempSync(join(tmpdir(),'mate-book-'));
const vite=await createServer({configFile:false,server:{host:'127.0.0.1',port:5186,hmr:false,watch:null},
  plugins:[{name:'book-check',configureServer(server){
    server.middlewares.use('/book-test',(_req,res)=>{
      res.setHeader('Content-Type','text/html; charset=utf-8');
      res.end('<!doctype html><meta charset="utf-8"><div id="book-studio-modal-host"></div><script type="module">('+exercise.toString()+')().catch(e=>document.body.textContent=e.stack || e)</script>');
    });
  }}]});
try {
  await vite.listen();
  const edge=spawn(process.env.BOOK_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+profile,
     '--virtual-time-budget=8000','--dump-dom',vite.resolvedUrls.local[0]+'book-test'],{windowsHide:true,timeout:30000});
  let output='',errors='';
  edge.stdout.on('data',chunk=>output+=chunk);
  edge.stderr.on('data',chunk=>errors+=chunk);
  await new Promise((resolve,reject)=>{edge.on('error',reject);edge.on('close',resolve)});
  assert.ok(output.includes('<body>BOOK_TEST_OK'),output.slice(-600)+errors.slice(-400));
  console.log('[SUCCESS] Book Studio reader and notes');
} finally {
  await vite.close();
  rmSync(profile,{recursive:true,force:true,maxRetries:5});
}
