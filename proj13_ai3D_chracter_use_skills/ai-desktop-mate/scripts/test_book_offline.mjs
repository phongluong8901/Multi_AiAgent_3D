import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';

async function exercise(id) {
  const report = async body => fetch('/'+id,{method:'POST',body});
  const check = (value,message) => { if (!value) throw Error(message); };
  const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
  const until = async fn => {
    for(let n=0;n<250;n++) { if(await fn())return; await wait(20); }
    throw Error('Timeout '+String(fn));
  };
  const el = selector => document.querySelector(selector);
  const click = selector => el(selector).click();
  const change = (selector,value,type='change')=>{
    el(selector).value=value;
    el(selector).dispatchEvent(new Event(type));
  };
  try {
    const requests=[];
    let interrupted=false;

    window.__TAURI_INTERNALS__={invoke:async(cmd,args)=>{
      if(cmd==='fetch_book_url_text'){
        const params=new URL(args.url).searchParams;
        if(params.get('list')==='allpages'){
          const part=params.has('apcontinue') ? 1 : 0;
          return JSON.stringify({query:{allpages:Array.from({length:16},(_,i)=>({title:'Mẫu/'+(i+part*16+1)}))},
            continue:part ? undefined : {apcontinue:'Mẫu/17',continue:'-||'}});
        }
        const title=params.get('page');
        return JSON.stringify({parse:{title,text:{'*':'<p>Nội dung cuốn sách tiếng Việt '+title+'</p>'},links:[]}});
      }
      if(cmd!=='translate_text_quick')throw Error('No network');
      requests.push(args.text);
      if(args.text.startsWith('Line 5.') && !interrupted){
        interrupted=true;
        throw Error('Offline');
      }
      return {translated_text:args.text.split('\n').map(s=>'Bản dịch '+s).join('\n')};
    }};
    const stage=label=>fetch('/stage/'+label);
    await stage('start');
    const lib=await import('/src/frontend/features/bookStudio/bookCatalog.ts');
    const {TranslationQueue}=await import('/src/frontend/features/bookStudio/translationQueue.ts');
    const {bilingualEpub}=await import('/src/frontend/features/bookStudio/bilingualEpub.ts');
    await stage('wiki');
    const raw=await lib.fetchWikisourceViContent('Mẫu');
    const chapters=lib.splitRawTextIntoChapters(raw);
    check(chapters.length===33 && chapters.at(-1).paragraphs[0].endsWith('/32'),'pagination and order');
    const many=Array.from({length:230},(_,i)=>'CHAPTER '+(i+1)+'\n\nShort text.').join('\n\n');
    check(lib.splitRawTextIntoChapters(many).length===230,'large book truncated');
    const sample={...lib.CURATED_BOOKS[0],id:'exercise',title:'Study & <Read>',author:'Tên & Tác giả',
      source:'local',language:'en',chapters:[
        {id:'one',title:'One & <Two>',paragraphs:Array.from({length:9},(_,i)=>'Line '+i+'. Read & learn.')},
        {id:'two',title:'Last',paragraphs:['The end of a long book.']}]};
    await lib.saveUserBook(sample);
    await lib.saveUserBook({...sample,id:'bg',title:'Background reading',chapters:Array.from({length:3},(_,i)=>({
      id:'chapter-'+i,title:'Chapter '+i,paragraphs:['Read this chapter number '+i+'.']
    }))});
    await lib.saveUserBook({...sample,id:'vi',title:'Truyện mẫu',language:'vi',author:'Đặng An',chapters});
    const noop=()=>{};
    const make=()=>new TranslationQueue(noop,noop,noop,noop);
    await stage('queue');
    const first=make();
    first.toggle(sample,'fast');
    await until(()=>first.get(sample.id)?.waiting);
    let blocked=false;
    try{await bilingualEpub(sample,'fast');}catch{blocked=true;}
    check(blocked,'incomplete EPUB exported');
    const second=make();
    second.restore(await lib.loadSavedUserBooks());
    await until(()=>!second.get(sample.id));
    check(requests.filter(s=>s.startsWith('Line 0.')).length===1,'translated first batch twice');
    const paused=make();
    paused.toggle(sample,'fast');
    paused.toggle(sample,'fast');
    const restored=make();
    restored.restore([sample]);
    check(restored.get(sample.id)?.paused,'manual pause lost');
    restored.remove(sample.id);
    await stage('epub');
    const blob=await bilingualEpub(sample,'fast');
    const parsed=await lib.parseImportedBookFile(new File([blob],'example.epub',{type:blob.type}));
    check(parsed.chapters.length===2 && parsed.chapters[0].paragraphs.includes('Line 0. Read & learn.') &&
      parsed.chapters[1].paragraphs.includes('Bản dịch The end of a long book.'),'EPUB round trip');
    localStorage.setItem('mate_book_auto_vi_v1','false');
    await stage('library');
    const ui=await import('/src/frontend/features/bookStudioUi.ts');
    ui.initBookStudioUi({closeOthers:noop,makeDialogDraggable:noop,syncHitboxToRust:noop,speakMessage:noop});
    ui.toggleBookStudioModal(true);
    click('[data-bk-nav="library"]');
    await until(()=>el('[data-open-user-book="vi"]'));
    change('#bk-lib-lang','vi');
    change('#bk-lib-author','dang an','input');
    change('#bk-lib-genre','Văn học');
    change('#bk-lib-length','short');
    check(el('[data-open-user-book="vi"]') && !el('[data-open-user-book="exercise"]'),'filters');
    el('[data-edit-book="vi"] input[name="author"]').value='Bùi An';
    el('[data-edit-book="vi"]').requestSubmit();
    await until(async()=> (await lib.loadSavedUserBooks()).find(b=>b.id==='vi')?.author==='Bùi An');
    change('#bk-lib-author','bui an','input');
    check(el('[data-open-user-book="vi"]'),'edited author');
    change('#bk-lib-length','long');
    check(!el('[data-open-user-book]'),'length');
    click('#bk-lib-clear');
    click('[data-open-user-book="exercise"]');
    check(el('#btn-bk-export-epub').style.display!=='none','export control');
    click('[data-bk-nav="library"]');
    click('[data-open-user-book="bg"]');
    click('#btn-bk-auto-vi-toggle');
    await until(async()=>!!await lib.loadCachedChapterTranslation('bg',2,'fast'));
    check(el('#bk-chapter-select').value==='0','prefetch changed reading position');
    click('#btn-bk-next-ch');
    await until(()=>el('.bk-para-main').textContent.includes('Bản dịch'));
    check(requests.filter(s=>s.includes('Read this chapter number 1.')).length===1,'prefetch reused');
    await report(blob);
  } catch(error) {await report(String(error.stack||error));}
}

const id=randomUUID();
const profile=await mkdtemp(join(tmpdir(),'mate-offline-'));
let finish;
const result=new Promise(resolve=>{finish=resolve});
const vite=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:['@tauri-apps/api/core','fflate']},server:{host:'127.0.0.1',port:5187,hmr:false,watch:null},
  plugins:[{name:'offline-check',configureServer(server){
    server.middlewares.use((req,res,next)=>{
      if(req.url.startsWith('/stage/')){console.log(req.url);res.end('ok');return;}
      if(req.url==='/'+id && req.method==='POST'){
        const chunks=[];
        req.on('data',chunk=>chunks.push(chunk));
        req.on('end',()=>{res.end('ok');finish(Buffer.concat(chunks));});
      } else if(req.url==='/check'){
        res.setHeader('Content-Type','text/html; charset=utf-8');
        res.end('<!doctype html><body><div id="book-studio-modal-host"></div><script type="module">('+exercise.toString()+')("'+id+'")</script>');
      } else next();
    });
  }}]});
let browser,timer;
try{
  await vite.listen();
  browser=spawn(process.env.BOOK_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ['--headless','--no-first-run','--disable-background-networking','--user-data-dir='+profile,vite.resolvedUrls.local[0]+'check'],
    {windowsHide:true,stdio:'ignore'});
  browser.on('exit',code=>finish(Buffer.from('Browser exited '+code)));
  browser.on('error',e=>finish(Buffer.from(String(e))));
  timer=setTimeout(()=>finish(Buffer.from('WebView timed out')),90000);
  const data=await result;
  assert.equal(data.toString('utf8',0,2),'PK',data.toString('utf8',0,500));
  assert.equal(data.readUInt16LE(8),0);
  assert.equal(data.toString('ascii',30,38),'mimetype');
  const files=unzipSync(data);
  assert.equal(strFromU8(files.mimetype),'application/epub+zip');
  assert.match(strFromU8(files['EPUB/nav.xhtml']),/One &amp; &lt;Two&gt;/);
  assert.equal((strFromU8(files['EPUB/chapter-1.xhtml']).match(/class="vi"/g)||[]).length,9);
  console.log('[PASS] 32 subpages, 230 chapters, interruption, resume, pause, EPUB round trip and filters');
} finally {
  clearTimeout(timer);
  browser?.kill();
  await vite.close();
  await new Promise(resolve=>setTimeout(resolve,700));
  await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:250});
}
