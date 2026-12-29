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
 plugins:[{name:'english-native-check',configureServer(s){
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
    await send('[PASS] Tauri WebView2, SQLite read, grammar, explorer, dictation, sorting, reading, map');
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
