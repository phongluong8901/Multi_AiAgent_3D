// Máy kiểm thử chạy riêng trên cổng dev của Tauri, không ghép vào trang chính.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
if(process.platform!=='win32') throw Error('Test requires Windows WebView2');
const app=resolve('src-tauri/target/debug/ai-desktop-mate.exe');
const id=randomUUID();
let finish;
const result=new Promise(r=>{finish=r;});
const server=await createServer({cacheDir:join(tmpdir(),'english-vite-native'),server:{host:'localhost',port:1420,strictPort:true,watch:null,hmr:false},
 plugins:[{name:'english-native-check',
 // Chỉ chặn ghi lịch giả trong máy kiểm thử. Vẫn kiểm tra cầu nối SQLite thật ở đầu bài.
 transform(code,file){
   if(file.replaceAll('\\','/').endsWith('/englishReview.ts')){
     const safe=code.replace(/await invoke\(['"]english_lab_memory['"],\s*\{\s*payload\s*\}\)/,'await Promise.resolve(payload)');
     if(safe===code)throw Error('Could not isolate test reviews');
     return safe;
   }
 },
 configureServer(s){
  s.middlewares.use((req,res,next)=>{
    if(req.url==='/'+id && req.method==='POST'){
      let txt='';req.on('data',b=>txt+=b);req.on('end',()=>{res.end('ok');finish(txt.slice(0,500));});return;
    }
    if(!['/','/index.html'].includes(req.url))return next();
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end('<!doctype html><body><div id="app-ui"></div><script type="module">('+check.toString()+')("'+id+'")</script>');
  });
 }}]});
async function check(id){
  const send=s=>fetch('/'+id,{method:'POST',body:s});
  try{
    const api=window.__TAURI_INTERNALS__;
    if(!api)throw Error('No native bridge');
    const invoke=api.invoke.bind(api);
    const rows=JSON.parse(await invoke('english_lab_memory',{payload:null}));
    if(!Array.isArray(rows))throw Error('SQLite');
    for(const css of ['base','panels','bubble-studio','desktopUpgrade','app-theme'])await import('/src/frontend/styles/'+css+'.css?import');
    const mod=await import('/src/frontend/features/englishCoachUi.ts');
    mod.initEnglishCoachUi({closeOthers(){},syncHitbox(){},dragBind(){}});
    mod.toggleEnglishCoachModal(true);
    const find=async sel=>{
      for(let i=0;i<400;i++){
        const el=document.querySelector(sel);
        if(el)return el;
        await new Promise(r=>setTimeout(r,60));
      }
      throw Error('Missing '+sel);
    };
    const click=async sel=>(await find(sel)).click();
    await click('[data-group="learn"]');
    await click('[data-eng-tab="grammar"]');
    const change=async(sel,val)=>{
      const t=await find(sel);
      t.value=String(val);t.dispatchEvent(new Event('change',{bubbles:true}));
    };
    await click('[data-gr-view="academy"]');
    await click('[data-pick="time-4"]');
    const fill=async(sel,value)=>{
      const t=await find(sel);t.value=value;t.dispatchEvent(new Event('input',{bubbles:true}));
    };
    for(const band of ['A1','A2','B1','B2','C1','C2']){
      await change('#ga-level',band);
      const matches=[...document.querySelectorAll('#ga-tree [data-pick]')];
      if(!matches.length||matches.some(t=>!t.querySelector('small').textContent.startsWith(band)))throw Error('Invalid filter '+band);
    }
    await click('[data-pick="core-counterweight"]');
    await click('[data-ga="view4"]');
    if(!(await find('#ga-main')).textContent.includes('Were it not for'))throw Error('Missing C2 family');
    await click('[data-ga="train"]');
    if(!(await find('#ga-solution')).textContent.includes('Were it not for'))throw Error('Wrong C2 exercise');
    await change('#ga-level','A1');
    await click('[data-pick="core-ability"]');
    await change('#ga-structure',3);
    await click('[data-ga="view1"]');
    if(!(await find('#ga-main')).textContent.includes("couldn't drive"))throw Error('Wrong pair after variant change');
    await click('[data-ga="view4"]');
    await fill('#ga-search','zzznomatchxyz');
    await click('[data-ga="reset"]');
    await click('[data-pick="time-4"]');
    await click('[data-ga="view4"]');
    if((await find('#ga-context')).options.length<2)throw Error('Missing tense variants');
    await change('#ga-context',1);
    if((await find('#ga-form')).options.length!==3)throw Error('Missing polarity');
    await change('#ga-form',2);
    await click('[data-ga="train"]');
    if((await find('#ga-structure')).value!=='2')throw Error('Wrong catalog destination');
    await click('[data-pick="core-offer"]');
    await click('[data-pick="time-4"]');
    if((await find('#ga-structure')).value!=='2')throw Error('Lost saved progress');
    await change('#ga-structure',0);
    if(!(await find('#ga-solution')).hidden)throw Error('Sample not hidden');
    await click('[data-ga="reveal"]');
    if((await find('#ga-solution')).hidden)throw Error('Missing sample');
    await click('[data-ga="reveal"]');
    await fill('#ga-answer','write');
    await click('[data-ga="check"]');
    if(!(await find('#ga-result')).textContent.includes('Chưa khớp'))throw Error('Cloze error');
    await click('[data-group="insights"]');
    await click('[data-retry="0"]');
    await find('#ga-answer');
    await fill('#ga-answer','writes');
    await click('[data-ga="check"]');
    if(!(await find('#ga-result')).textContent.includes('Khớp mẫu'))throw Error('Retry from FSRS');
    await click('[data-ga="view5"]');
    for(const lv of ['A1','A2','B1','B2','C1','C2']){
      await change('#ga-egp-level',lv);
      if(!(await find('#ga-egp-ref')).textContent.includes(lv))throw Error('EGP level '+lv);
    }
    await fill('#ga-egp-find','EGP 1239');
    if((await find('#ga-point')).options.length!==1||!(await find('#ga-egp-ref')).textContent.includes('1238'))throw Error('EGP duplicate pair');
    await click('[data-ga="hint-egp"]');
    await fill('#ga-egp-answer','could be');
    await click('#ga-egp-form button[type="submit"]');
    if(!(await find('#ga-egp-feedback')).textContent.includes('Chưa khớp')||(await find('#ga-egp-explain')).hidden)throw Error('Missing EGP feedback');
    await click('[data-group="insights"]');
    await click('[data-retry="0"]');
    if(!(await find('#ga-egp-ref')).textContent.includes('1238'))throw Error('EGP review routing');
    await fill('#ga-egp-answer',"couldn’t have been");
    await click('#ga-egp-form button[type="submit"]');
    if(!(await find('#ga-egp-feedback')).textContent.includes('Khớp mẫu'))throw Error('EGP answer normalization');
    await click('[data-ga="reset-egp"]');
    await click('[data-ga="weak"]');
    if(document.querySelector('#ga-point'))throw Error('EGP completed still weak');
    await click('[data-ga="reset-egp"]');
    for(const n of [735,895]){
      await fill('#ga-egp-find',String(n));
      await click('[data-ga="see-related"]');
      await find('#ga-egp-answer');
    }
    await change('#ga-egp-topic','Could');
    const before=(await find('#ga-egp-ref')).textContent;
    await click('[data-ga="next-egp"]');
    if((await find('#ga-egp-ref')).textContent===before)throw Error('EGP cursor stuck');
    await click('[data-ga="prev-egp"]');
    if((await find('#ga-egp-ref')).textContent!==before)throw Error('EGP back');
    await click('[data-ga="show-egp"]');
    await click('[data-ga="read-egp"]');
    await click('[data-pick="time-4"]');
    await click('[data-ga="view6"]');
    for(let t=0;t<10;t++){
      await click('[data-ga="track'+t+'"]');
      const cards=[...document.querySelectorAll('#ga-main .ga-track-card')];
      if(cards.length!==6||!cards[0].textContent.includes('A1')||!cards[5].textContent.includes('C2'))throw Error('Incomplete track '+t);
    }
    await click('[data-ga="study-core-deep-permission"]');
    await fill('#ga-answer','do not have to park');
    await click('[data-ga="check"]');
    if(!(await find('#ga-result')).textContent.includes('Chưa khớp'))throw Error('Accepted opposite meaning');
    await fill('#ga-answer',"You mustn't park here.");
    await click('[data-ga="check"]');
    if(!(await find('#ga-result')).textContent.includes('Đúng'))throw Error('Contraction in context');
    await fill('#ga-answer','are not allowed to park');
    await click('[data-ga="check"]');
    if(!(await find('#ga-result')).textContent.includes('Đúng'))throw Error('Missing equivalent answer');
    await click('[data-ga="view6"]');
    await click('[data-ga="track8"]');
    await click('[data-ga="apply-core-deep-voice"]');
    if((await find('#ga-kind')).value!=='6')throw Error('Wrong transformation mode');
    await fill('#ga-answer','A local artist painted the sign.');
    await click('[data-ga="check"]');
    if(!(await find('#ga-result')).textContent.includes('Tham khảo'))throw Error('Accepted unchanged source');
    await fill('#ga-answer','The sign was painted by a local artist.');
    await click('[data-ga="check"]');
    if(!(await find('#ga-result')).textContent.includes('Khớp mẫu'))throw Error('Rewrite lost');
    await click('[data-ga="view5"]');
    await fill('#ga-egp-find','170');
    if((await find('#ga-egp-topic')).value)throw Error('Hidden topic filter');
    if(!(await find('.ga-profile-cue')).textContent.includes('I waved'))throw Error('EGP ellipsis');
    await fill('#ga-egp-answer','and took a seat');
    await click('#ga-egp-form button[type="submit"]');
    if(!(await find('#ga-egp-feedback')).textContent.includes('Đúng'))throw Error('EGP alternative');
    await fill('#ga-egp-find','1168');
    await click('[data-ga="show-egp"]');
    if(!(await find('#ga-egp-explain')).textContent.includes('tiêu đề'))throw Error('EGP title');
    await click('[data-ga="view0"]');
    await click('[data-pick="gr-articles"]');
    await change('#ga-structure',0);
    await click('[data-ga="view1"]');
    if(!(await find('#ga-main')).textContent.includes('European'))throw Error('Article comparison');
    await click('[data-ga="try1"]');
    if(!(await find('#ga-solution')).textContent.includes('European'))throw Error('Wrong context exercise');
    await click('[data-pick="time-4"]');
    await change('#ga-structure',1);
    await change('#ga-variant',6);
    await click('[data-ga="view1"]');
    if(!(await find('#ga-main')).textContent.includes('She does not take photos'))throw Error('Comparison lost the chosen verb');
    await click('[data-ga="try1"]');
    if((await find('#ga-variant')).value!=='6')throw Error('Variant lost on return');
    await change('#ga-kind',5);
    if(!(await find('#ga-main')).textContent.includes('does not takes photos'))throw Error('Wrong correction target');
    await fill('#ga-answer',"She doesn't take photos every weekend.");
    await click('[data-ga="check"]');
    if(!(await find('#ga-result')).textContent.includes('Đúng'))throw Error('Correction contraction');
    await change('#ga-structure',0);
    await change('#ga-variant',0);
    for(let i=0;i<16;i++){
      await change('#ga-kind',i);
      await fill('#ga-answer','She writes a report every weekend.');
      await click('[data-ga="check"]');
      if(!(await find('#ga-result')).textContent.trim())throw Error('No feedback '+i);
    }
    await click('[data-ga="view1"]');
    await change('#ga-pair',1);
    await find('#ga-main mark');
    await click('[data-ga="view2"]');
    await fill('#ga-custom input','She wrote a letter.');
    (await find('#ga-custom')).requestSubmit();
    if(!(await find('#ga-main h3')).textContent.includes('wrote a letter yesterday'))throw Error('Custom timeline sentence');
    await change('#ga-time',11);await change('#ga-form',2);
    if(!(await find('#ga-main h3')).textContent.includes('Will she have been writing'))throw Error('Future perfect continuous');
    await change('#ga-range',0);
    if(!(await find('#ga-main h3')).textContent.includes('Had she been writing'))throw Error('Past continuous');
    if(!(await find('#ga-main h3')).textContent.includes('a letter'))throw Error('Custom object lost');
    await click('[data-ga="view3"]');
    await click('[data-ga="wrong"]');
    await find('#ga-parse .ga-branch');
    await click('[data-ga="use"]');
    if((await find('#ga-input')).value!=="She doesn't like coffee.")throw Error('Chained corrections');
    await click('[data-ga="complex"]');
    await find('#ga-parse .ga-branch');
    if(document.querySelectorAll('#ga-parse > .ga-branch').length<2)throw Error('Missing branches');
    await click('[data-ga="view0"]');
    await click('[data-ga="focus"]');await find('.ga-focus');
    await click('[data-ga="focus"]');
    await click('[data-ga="book"]');
    await click('[data-gr-subtab="drill"]');
    const lib=await import('/src/frontend/features/englishGrammar/index.ts');
    const q=lib.ENGLISH_GRAMMAR_LESSONS.find(l=>l.id==='time-4').quickDrills[0];
    await click('[data-gr-q="0"][data-gr-opt="'+(1-q.answerIndex)+'"]');
    const events=JSON.parse(localStorage.getItem('english.studio.v1.history')||'[]');
    if(events[0]?.target!==q.prompt||events[0].ok||events[0].skill!=='Ngữ pháp')throw Error('Grammar progress sync');
    await click('[data-gr-q="0"][data-gr-opt="'+q.answerIndex+'"]');
    await click('[data-gr-view="academy"]');
    await fill('#ga-search','tinh luoc');
    await find('#ga-tree button');
    await click('#ga-tree button');
    await find('#ga-kind');
    await click('[data-group="today"]');
    await click('[data-group="lab"]');
    await find('#el-quiz');
    await click('[data-section="1"]');
    await find('#el-card');
    await click('[data-test="0"]');
    await find('#el-input');
    await click('[data-section="2"]');
    await click('#el-shuffle');
    await click('[data-section="3"]');
    await click('#el-talk');
    await find('#el-story');
    await click('[data-section="0"]');
    const graph=await find('#el-graph');
    await new Promise(r=>setTimeout(r,500));
    if(graph.width<=300)throw Error('Graph not rendered');
    if(document.getElementById('eng-pane-lab').textContent.includes('Khẩu hình'))throw Error('Old UI');
    await click('[data-view="1"]');
    await find('#el-routes progress');
    await click('[data-view="2"]');
    await find('#el-routes details');
    await click('[data-section="5"]');
    await click('#el-error');
    await click('[data-fix="0"]');
    if(!(await find('#el-raw')).value.includes("doesn't"))throw Error('Correction');
    await click('[data-section="6"]');
    const field=await find('#el-doc');
    field.value='She is making dinner. He is reading a book.';
    await click('#el-start');
    await click('[data-line="1"]');
    await find('#el-result');
    await click('[data-section="7"]');
    await find('#el-choices button');
    await click('[data-section="8"]');
    await find('#el-terms article');
    await click('[data-section="3"]');
    await click('#el-short');
    await find('#el_response');
    await click('#el-reflex');
    await find('#el-assess');
    await click('[data-section="8"]');
    const filter=await find('#el-kind');
    filter.value='collocation';filter.dispatchEvent(new Event('change'));
    await find('#el-terms article');
    await click('[data-section="9"]');
    await find('#el-pick');
    await click('[data-section="0"]');
    await click('#el-ref-count');
    await find('[data-topic-ref]');
    let rejected=false;
    try{await invoke('english_read_drop',{path:'unused-test-file.txt'});}
    catch(err){rejected=String(err).includes('thả lại');}
    if(!rejected)throw Error('Drop validation unavailable');
    await click('[data-group="insights"]');
    await find('.ea-stats svg');
    await click('[data-group="writing"]');
    await click('[data-eng-tab="speak"]');
    const sel=await find('#eng-roleplay-scenario');
    if(sel.options.length<12)throw Error('Missing scenario');
    await click('#eng-reset');
    await click('#el-find');
    await find('#el-query');
    await click('#el-dismiss');
    await click('[data-group="today"]');
    await click('[data-work="10"]');
    await find('.ew-table');
    for(const i of [1,2,3]){
      await click('[data-ew="contrast|'+i+'"]');
      await find('#ew-diff article');
    }
    await click('[data-section="11"]');
    for(const i of [1,2,3,0]){
      await click('[data-ew="net|'+i+'"]');
      await find('#ew-graph article');
    }
    await click('[data-ew="net|4"]');
    await click('[data-ew="zoom|1"]');await find('.ew-path');
    await click('[data-ew="zoom|2"]');await find('#ew-graph .ew-branch');
    await click('[data-ew^="diff|"]');await find('#ew-pair');
    await click('#el-compact');
    if(!document.querySelector('#eng-pane-lab.ew-mini'))throw Error('Sidebar collapse');
    await click('#el-compact');
    mod.openDesktopSelection('Take it easy.');
    await click('[data-ew="parseText"]');
    await click('#el-joins');
    const joined=await find('#el-phonetic details');
    if(!joined.textContent.includes('Take‿it'))throw Error('CMU linking');
    await click('[data-section="5"]');
    await click('#el-demo');
    await click('[data-convert="0"]');
    if((await find('#el-raw')).value!=='The letter was written by her.')throw Error('Passive');
    await click('#el-undo');
    await find('[data-convert="3"]');
    await click('[data-token="0"]');await click('[data-token="1"]');
    if(!(await find('#el-raw')).value.startsWith('wrote She'))throw Error('Swap');
    await click('#el-undo');
    await click('#el-train');
    const draft=await find('#ew-input');
    draft.value='She wrote the letter.';
    await click('[data-ew="check"]');
    if(!(await find('#ew-answer')).textContent.includes('100%'))throw Error('Dictation');
    for(let i=0;i<10;i++){
      const pick=await find('#ew-mode');
      pick.value=String(i);pick.dispatchEvent(new Event('change'));
      if((await find('#ew-mode')).value!==String(i))throw Error('Training '+i);
      if(![0,8].includes(i))await find('#ew-input');
      if(i===7){await click('[data-ew="start"]');await find('#ew-clock');}
    }
    await click('[data-section="12"]');
    await click('[data-ew="test"]');
    for(let i=0;i<12;i++){
      await click('[data-ew^="response|"]');
      await click('[data-ew="next"]');
    }
    await find('[data-ew="recommend"]');
    await click('#el-nav-prev');await find('#ew-mode');
    await click('#el-nav-next');await find('[data-ew="test"]');
    mod.openDesktopSelection('She wrote the letter.');
    if((await find('#ew-input')).value!=='She wrote the letter.')throw Error('Selection');
    if((await find('#english-coach-modal')).getBoundingClientRect().width>610)throw Error('Popup width');
    await click('[data-ew="parseText"]');
    await find('[data-convert="0"]');
    if(document.querySelector('.ew-pocket'))throw Error('Popup cleanup');
    await send('[PASS] 10 tracks, corrections, alternatives, context, EGP filters, notes, answers, FSRS, A1-C2, grouped formulas, cursor, grammar academy, 16 modes, FSRS retry, timeline, debugger, workshop, 10 drills, assessment, contrast, syntax, desktop selection UI, bilingual, collocation, opposites, reference lessons, drop validation, 3D/2D/tree, sentence, documents, agreement, expressions, progress, conversation, search, Tauri WebView2, SQLite read, grammar, explorer, dictation, sorting, reading, map');
  }catch(err){await send('[FAIL] '+String(err));}
}
let child,timer;
try{
  await server.listen();
  child=spawn(app,[],{windowsHide:true,stdio:'ignore',env:{...process.env,WEBVIEW2_USER_DATA_FOLDER:mkdtempSync(join(tmpdir(),'english-check-'))}});
  child.on('error',e=>finish(String(e)));
  child.on('exit',code=>finish('Exit '+code));
  timer=setTimeout(()=>finish('Timeout waiting for Tauri WebView2'),180000);
  const report=await result;
  console.log(report);
  if(!report.startsWith('[PASS]'))process.exitCode=1;
}finally{
  clearTimeout(timer);
  if(child?.pid && child.exitCode===null)child.kill();
  await server.close();
}
