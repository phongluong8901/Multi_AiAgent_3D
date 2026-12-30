import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';

async function check(id,books,library){
  const send = body=>fetch('/'+id,{method:'POST',body});
  const wait = ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const el = selector=>document.querySelector(selector);
  const click = selector=>el(selector).click();
  const until = async (test,ms=15000)=>{
    const start=Date.now();
    while(!test()){
      if(Date.now()-start>ms) throw Error('timeout '+el('#bk-player-status')?.textContent);
      await wait(80);
    }
  };
  let failures=0;
  const run=async (name,fn)=>{
    try {await send('[PASS] '+name+' '+(await fn()??''));}
    catch(e){failures++;await send('[FAIL] '+name+' '+String(e).slice(0,220));}
  };
  const assert=(ok,why)=>{if(!ok)throw Error(why)};
  try {
    const invoke=window.__TAURI_INTERNALS__.invoke.bind(window.__TAURI_INTERNALS__);
    const status=await invoke('get_piper_tts_status');
    await send('[INFO] Native Tauri / Piper installed '+status.installed);
    localStorage.setItem('mate_book_auto_vi_v1','false');
    const lib=await import('/src/frontend/features/bookStudio/bookCatalog.ts');
    const ui=await import('/src/frontend/features/bookStudioUi.ts');
    if(library){
      const noop=()=>{};
      ui.initBookStudioUi({closeOthers:noop,makeDialogDraggable:noop,syncHitboxToRust:noop,speakMessage:noop});
      ui.toggleBookStudioModal(true);
      el('#bk-online-query').value='Truyện Kiều';
      click('[data-bk-nav="online"]');
      click('[data-bk-provider="wikisource"]');
      await until(()=>el('#bk-online-results [data-save-online-idx]'),30000);
      const card=[...document.querySelectorAll('[data-open-online-idx]')].find(c=>c.querySelector('.bk-card-title').textContent.trim().startsWith('Truyện Kiều '));
      assert(card,'missing Truyện Kiều');
      card.querySelector('[data-save-online-idx]').click();
      await until(()=>el('#bk-online-results [data-open-saved-idx]') || el('#bk-online-status').classList.contains('is-error'),100000);
      const saved=await lib.loadSavedUserBooks();
      assert(saved.length===1,el('#bk-online-status').textContent);
      const text=saved[0].chapters.flatMap(ch=>ch.paragraphs).join(' ');
      assert(text.length>5000 && /trăm năm/i.test(text),'missing book text '+text.length);
      click('[data-bk-nav="library"]');
      click('[data-open-user-book]');
      assert(el('#bk-reader-article .bk-para'),'reader empty');
      await send('[PASS] Download and reopen from IndexedDB '+saved[0].title+' '+text.length+' characters, '+saved[0].chapters.length+' chapters');
      await send('DONE 0');
      return;
    }
    const vi='Mỗi ngày tôi đọc một cuốn sách mới.';
    const en='I read a new book every day.';
    const decode=async data=>{
      const ctx=new OfflineAudioContext(1,1,24000);
      const buffer=await ctx.decodeAudioData(data);
      const samples=buffer.getChannelData(0);
      const rms=Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length);
      assert(buffer.duration>0.3 && rms>0.001,'silent or too short');
      return buffer.duration.toFixed(2)+'s RMS '+rms.toFixed(4);
    };
    const synth=async(cmd,text,voice)=>{
      let uri;
      for(let n=0;n<3;n++){
        try {
          uri=await invoke(cmd,{text,voice,rate:'+0%',pitch:'+0Hz',lengthScale:1});
          break;
        } catch(err){
          if(n===2 || !voice)throw err;
          await send('[WARN] retry '+voice+' '+String(err).slice(0,120));
          await wait(700*(n+1));
        }
      }
      return decode(await (await fetch(uri)).arrayBuffer());
    };
    if(books){
      await run('Reject quota cache',async()=>{
        const warning='MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.';
        await lib.saveCachedChapterTranslation('test-quota',0,'fast',[warning]);
        assert(!await lib.loadCachedChapterTranslation('test-quota',0,'fast'),'quota cache');
      });
      const start=performance.now();
      const timed=async (name,fn)=>run(name,async()=>{
        const t=performance.now();
        return (await fn())+' '+Math.round(performance.now()-t)+'ms';
      });
      await Promise.all([
        ['WikiBooks',lib.searchWikibooksVi,'Kinh tế'],
        ['WikiSource',lib.searchWikisourceVi,'Truyện Kiều'],
        ['VOER',lib.searchVoerVi,'Kinh tế'],
        ['Archive',lib.searchArchiveVietnameseBooks,'Việt Nam']
      ].map(([name,search,q])=>timed(name,async()=>{
        const rows=await search(q);
        assert(rows.length,'no matches');
        return rows.length+' '+rows[0].source+' '+rows[0].title.slice(0,60);
      })));
      await timed('Vietnamese text',async()=>{
        const raw=await lib.fetchWikisourceViContent('Nam quốc sơn hà');
        assert(raw.length>100,'empty');
        return raw.length+' chars';
      });
      const sample=lib.CURATED_BOOKS[0];
      sample.source='gutenberg';
      sample.language='en';
      sample.id='speed-'+id;
      const lines=Array.from({length:16},(_,i)=>'Every morning I read a book about the history of the library. This is lesson number '+(i+1)+'.');
      sample.chapters=[{id:'a',title:'Reading',paragraphs:lines},{id:'b',title:'Study',paragraphs:['The school is next to the library.','The garden is full of flowers.']}];
      const noop=()=>{};
      ui.initBookStudioUi({closeOthers:noop,syncHitboxToRust:noop,makeDialogDraggable:noop,getAiConfig:()=>({local:true})});
      ui.toggleBookStudioModal(true);
      click('#btn-bk-hero-read');
      await timed('Combined search',async()=>{
        el('#bk-online-query').value='Truyện Kiều';
        click('[data-bk-nav="online"]');
        await until(()=>el('#bk-online-results [data-open-online-idx]'),20000);
        const first=performance.now();
        await until(()=>!el('#btn-bk-online-search').disabled,35000);
        const titles=[...document.querySelectorAll('#bk-online-results .bk-card-title')];
        assert(titles.some(e=>/Truyện Kiều/i.test(e.textContent)),'missing title');
        click('[data-bk-nav="reader"]');
        return titles.length+' results, remaining '+Math.round(performance.now()-first)+'ms';
      });
      await timed('Translate 16 paragraphs',async()=>{
        const t=performance.now();
        click('#btn-bk-auto-vi-toggle');
        await until(()=>/sách/i.test(el('.bk-para-main').textContent) || !el('#btn-bk-translate-ch').disabled && /hết hạn mức|chưa hoàn tất|Đã dịch 16/.test(el('#bk-player-status').textContent),35000);
        const first=Math.round(performance.now()-t);
        await until(()=>!el('#btn-bk-translate-ch').disabled,50000);
        const visible=[...document.querySelectorAll('.bk-para-main')];
        if(lib.translationQuotaReached()){
          assert(visible.every((e,i)=>e.textContent.trim()===lines[i] || /sách/i.test(e.textContent)),'quota leaked into reader');
          assert(!await lib.loadCachedChapterTranslation(sample.id,0,'fast'),'invalid cache');
          await send('[INFO] quota protection verified, no invalid cache');
          throw Error('Translation service quota exhausted');
        }
        const bad=visible.filter(e=>!/sách/i.test(e.textContent));
        assert(!bad.length,'unexpected '+bad.length+' '+bad[0]?.textContent.slice(0,140));
        return 'first '+first+'ms, total';
      });
      if(!lib.translationQuotaReached()) await timed('Next chapter',async()=>{
        click('#btn-bk-next-ch');
        await until(()=>/thư viện/i.test(el('.bk-para-main').textContent),30000);
        return 'first';
      });
      await timed('Vietnamese classic',async()=>{
        const raw=await lib.fetchWikisourceViContent('Truyện Kiều');
        const chapters=lib.splitRawTextIntoChapters(raw);
        assert(raw.length>5000 && /trăm năm/i.test(raw),'insufficient text '+raw.length+' characters');
        return chapters.length+' sections, '+raw.length+' characters';
      });
      await send('[INFO] elapsed '+Math.round(performance.now()-start));
      await send('DONE '+failures);
      return;
    }
    const voices=async()=>Promise.all([
      ...['vi-VN-NamMinhNeural','vi-VN-HoaiMyNeural','en-US-AndrewNeural','en-US-AriaNeural'].map(v=>
        run(v,()=>synth('fetch_edge_neural_tts_audio',v.startsWith('vi')?vi:en,v))),
      run('Google VI',()=>synth('fetch_vietnamese_tts_audio',vi)),
      run('Google EN',()=>synth('fetch_english_tts_audio',en)),
      run('translate',async()=>{
        const out=await lib.translateTextToVietnamese(en);
        assert(/sách/i.test(out),'unexpected translation '+out);
        return out;
      }),
      status.installed?run('Piper',()=>synth('synthesize_piper_local_tts',vi)):send('[SKIP] Piper not installed')
    ]);
    await run('Long translation',async()=>{
      const long=Array.from({length:90},(_,i)=>'Chapter '+(i+1)+' describes the life of a writer.').join(' ');
      const out=await lib.translateTextToVietnamese(long+' The last page mentions an elephant.');
      assert(long.length>3200 && /voi/i.test(out.slice(-100)) && /chương/i.test(out.slice(0,100)),'missing beginning or end '+out.length+' '+out.slice(0,60)+' ... '+out.slice(-65));
      return long.length+' characters';
    });
    await voices();
    const book=lib.CURATED_BOOKS[0];
    book.id='native-check-'+id;
    book.chapters=[{id:'sample',title:'Kiểm thử',paragraphs:[vi,en]}];
    const noop=()=>{};
    const played=[];
    const realPlay=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){
      this.volume=0.04;
      played.push(this);
      return realPlay.call(this);
    };
    ui.initBookStudioUi({closeOthers:noop,syncHitboxToRust:noop,makeDialogDraggable:noop,
      getAiConfig:()=>({local:true,apiKey:'',model:'',ollama:''})});
    ui.toggleBookStudioModal(true);
    click('#btn-bk-hero-read');
    await run('UI translation',async()=>{
      click('[data-para-act="translate"]');
      const sub=el('.bk-para[data-p-idx="1"] .bk-para-sub');
      await until(()=>/sách/i.test(sub.textContent));
      return sub.textContent;
    });
    const play='#btn-bk-player-play';
    const change=(selector,value)=>{
      const target=el(selector);
      target.value=value;
      target.dispatchEvent(new Event('change'));
    };
    if(status.installed)await run('UI Piper',async()=>{
      change('#bk-tts-voice-select','piper-local-vi');
      click('[data-para-act="speak"]');
      await until(()=>played.at(-1)?.src.startsWith('data:audio/wav') && played.at(-1).currentTime>0.1);
      click(play);
      change('#bk-tts-voice-select','vi-VN-NamMinhNeural');
    });
    await run('UI TTS',async()=>{
      click('[data-para-act="speak"]');
      await until(()=>played.at(-1)?.src.startsWith('data:audio/mpeg') && played.at(-1).currentTime>0.15 && !played.at(-1).paused,25000);
      const audio=played.at(-1);
      const mime=audio.src.slice(0,20);
      click(play);
      await until(()=>audio.paused);
      return mime;
    });
    const build='#btn-bk-build-chapter-mp3';
    await run('MP3 create, seek, pause, resume, replay',async()=>{
      click(build);
      await until(()=>played.at(-1)?.src.startsWith('blob:') && played.at(-1).currentTime>0.1,35000);
      const audio=played.at(-1);
      const record=await lib.loadOfflineChapterAudio(book.id,0);
      assert(record,'missing cache');
      const signal=await decode(record.mp3Bytes);
      change('#bk-speed-select','1.15');
      assert(Math.abs(audio.playbackRate-1.15)<0.01,'playback speed');
      change('#bk-speed-select','1');
      click(play);
      assert(audio.paused,'pause');
      const seek=el('#bk-player-seek');
      seek.value='50';seek.dispatchEvent(new Event('change'));
      await until(()=>Math.abs(audio.currentTime/audio.duration-0.5)<0.05);
      click(play);
      await until(()=>!audio.paused && audio.currentTime/audio.duration>0.53);
      click(play);
      const url=audio.src;
      click(build);
      await until(()=>audio.src!==url && !audio.paused && audio.currentTime>0.1);
      click(play);
      return signal;
    });
    await run('Chapter translation and cache',async()=>{
      book.chapters.push({id:'more',title:'English',paragraphs:[en,'The library opens every morning.']});
      click('[data-bk-nav="shelf"]');click('#btn-bk-hero-read');
      change('#bk-chapter-select','1');
      click('#btn-bk-auto-vi-toggle');
      await until(()=>/thư viện/i.test(el('.bk-para[data-p-idx="1"] .bk-para-main').textContent),25000);
      await wait(400);
      const cached=await lib.loadCachedChapterTranslation(book.id,1,'fast');
      assert(/sách/i.test(cached?.paragraphs[0]) && /thư viện/i.test(cached?.paragraphs[1]),'wrong cache');
      click('#btn-bk-auto-vi-toggle');
    });
    await run('Archive MP3 stream',async()=>{
      const tracks=await lib.fetchArchiveAudioTracks('art_of_war_librivox');
      assert(tracks.length,'no tracks');
      book.audioTracks=tracks;
      book.source='librivox';
      click('[data-bk-nav="shelf"]');click('#btn-bk-hero-read');click(play);
      await until(()=>played.at(-1)?.src.startsWith('https:') && played.at(-1).currentTime>0.2,25000);
      const audio=played.at(-1);
      click(play);
      assert(audio.paused,'pause stream');
      return tracks.length+' tracks';
    });
    await send('DONE '+failures);
  } catch(e){await send('[FAIL] '+String(e));await send('DONE 1');}
}
const id=randomUUID();
const profile=mkdtempSync(join(tmpdir(),'mate-native-book-'));
let finish;
const result=new Promise(resolve=>{finish=resolve});
const server=await createServer({configFile:false,cacheDir:join(profile,'vite'),server:{host:'localhost',port:1420,strictPort:true,watch:null,hmr:false},
 plugins:[{name:'native-book-test',configureServer(s){
  s.middlewares.use((req,res,next)=>{
    if(req.url==='/'+id && req.method==='POST'){
      let txt='';req.on('data',chunk=>txt+=chunk);req.on('end',()=>{
        res.end('ok');console.log(txt.slice(0,300));if(txt.startsWith('DONE '))finish(txt==='DONE 0');
      });return;
    }
    if(!['/','/index.html'].includes(req.url))return next();
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end('<!doctype html><body><div id="book-studio-modal-host"></div><script type="module">('+check.toString()+')("'+id+'",'+process.argv.includes('--books')+','+process.argv.includes('--library')+')</script>');
  });
 }}]});
let child,timer;
try{
  await server.listen();
  child=spawn(resolve('src-tauri/target/debug/ai-desktop-mate.exe'),[],{windowsHide:true,stdio:'ignore',
    env:{...process.env,WEBVIEW2_USER_DATA_FOLDER:join(profile,'webview')}});
  child.on('error',e=>{console.error(e);finish(false)});
  child.on('exit',()=>finish(false));
  timer=setTimeout(()=>{console.error('[FAIL] timeout');finish(false)},180000);
  if(!await result)process.exitCode=1;
}finally{
  clearTimeout(timer);
  if(child?.pid && child.exitCode===null)child.kill();
  await server.close();
  await new Promise(resolve=>setTimeout(resolve,1600));
  await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:300});
}
