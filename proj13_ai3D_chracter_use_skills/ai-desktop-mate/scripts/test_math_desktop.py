"""Chạy thử Math qua WebView2 của bản Tauri debug, chỉ dùng máy cục bộ."""
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
exe = root / 'src-tauri/target/debug/ai-desktop-mate.exe'
assert exe.is_file(), 'Cần build Tauri debug trước'
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
endpoint = f'http://127.0.0.1:{port}'
# Dùng lại Vite nếu đang chạy đúng bản mã trong workspace.
try:
    with urlopen('http://localhost:1420/src/frontend/features/mathCurriculum/linearSystem.ts?raw', timeout=3) as response:
        import json
        raw = response.read().decode().split('export default ',1)[1]
        code = json.JSONDecoder().raw_decode(raw)[0]
        assert code.replace('\\r','') == (root/'src/frontend/features/mathCurriculum/linearSystem.ts').read_text(encoding='utf-8')
    server = None
except OSError:
    server = subprocess.Popen(['node', '--input-type=module', '-e', """
import {createServer} from 'vite';
const server=await createServer({logLevel:'error',server:{port:1420,strictPort:true,host:'localhost'}});
await server.listen();console.log('ready');
process.stdin.resume();process.stdin.on('end',async()=>{await server.close();process.exit()})"""],
    cwd=root, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
app = None
try:
    if server: assert server.stdout.readline().strip()==b'ready', 'Cổng Vite 1420 cần trống'
    with tempfile.TemporaryDirectory(prefix='math-webview-',ignore_cleanup_errors=True) as profile, sync_playwright() as pw:
        env = dict(os.environ, WEBVIEW2_USER_DATA_FOLDER=profile,
                   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=f'--remote-debugging-port={port} --remote-debugging-address=127.0.0.1')
        app = subprocess.Popen([exe], cwd=root/'src-tauri', env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for _ in range(150):
            if app.poll() is not None:
                raise RuntimeError(f'Tauri dừng với mã {app.returncode}')
            try:
                with urlopen(endpoint+'/json/version',timeout=1):
                    break
            except OSError:
                time.sleep(.2)
        browser = pw.chromium.connect_over_cdp(endpoint, timeout=10000)
        ctx = browser.contexts[0]
        page = ctx.pages[0] if ctx.pages else ctx.wait_for_event('page')
        print(page.url, browser.version,flush=True)
        page.on('pageerror',lambda e:print('[ERROR]', e))
        page.wait_for_selector('#dock-btn-master-math', state='attached',timeout=60000)
        page.wait_for_function('!!window.__TAURI_INTERNALS__')
        print('WebView2',page.url,flush=True)
        page.wait_for_timeout(2400)
        page.evaluate("window.dispatchEvent(new Event('duck-open-master-math'))")
        modal = page.locator('#master-math-modal')
        modal.wait_for(state='visible',timeout=20000)
        def ck(sel):
            page.locator(sel).first.click(timeout=5500)
            page.wait_for_timeout(250)
        def shot(key):
            page.wait_for_timeout(500)
            if not modal.is_visible():
                page.evaluate("window.dispatchEvent(new Event('duck-open-master-math'))")
                modal.wait_for(state='visible',timeout=5000)
                page.wait_for_timeout(200)
            page.screenshot(path=str(Path(tempfile.gettempdir())/('math-desktop-'+key+'.png')))
        ck('[data-mm-tier=middle]')
        ck('[data-mm-grade="9"]')
        page.locator('#mm-lesson-select').select_option('g9-alg-cramer')
        page.wait_for_timeout(250)
        print(page.locator('#mm-live-headline').inner_text())
        shot('system')
        def change(k,v):
         elem=page.locator('[data-mm-val-for="'+k+'"]')
         elem.fill(str(v))
         elem.press('Enter')
        change('b1',0)
        change('b2',0)
        assert 'song song' in page.locator('#mm-live-headline').inner_text()
        change('c2',3)
        assert 'trùng nhau' in page.locator('#mm-live-headline').inner_text()
        change('a1',0)
        assert 'Vô nghiệm' in page.locator('#mm-live-headline').inner_text()
        change('c1',0)
        assert 'Vô số nghiệm' in page.locator('#mm-live-headline').inner_text()
        print('Systems OK')
        if page.locator('#btn-mm-toggle-sheet').get_attribute('aria-expanded')!='true':
            ck('#btn-mm-toggle-sheet')
        ck('[data-mm-sheet-sim="0"]')
        assert 'Dₓ' in page.locator('#mm-live-headline').text_content()
        ck('#mm-model-focus')
        shot('det')
        ck('#mm-model-focus')
        ck('[data-mm-grade="8"]')
        page.locator('#mm-lesson-select').select_option('g8-geo-pyramid')
        if page.locator('#btn-mm-toggle-sheet').get_attribute('aria-expanded')!='true':
            ck('#btn-mm-toggle-sheet')
        ck('[data-mm-sheet-sim="3"]')
        assert 'SM' in page.locator('#mm-live-headline').text_content()
        ck('#mm-model-compare')
        shot('3d')
        ck('[data-mm-tier=high]')
        ck('[data-mm-grade="11"]')
        def show_formula(lesson,index):
            page.locator('#mm-lesson-select').select_option(lesson)
            if page.locator('#btn-mm-toggle-sheet').get_attribute('aria-expanded')!='true':
                ck('#btn-mm-toggle-sheet')
            ck(f'[data-mm-sheet-sim="{index}"]')
        show_formula('g11-calc-derivative-rules',17)
        assert 'f′' in page.locator('#mm-live-headline').inner_text()
        change('x',1)
        assert 'f′(1)' in page.locator('#mm-live-headline').inner_text()
        shot('derivative')
        show_formula('g11-trig-related-arcs',0)
        assert 'sin(' in page.locator('#mm-live-headline').inner_text()
        shot('trig')
        page.locator('#mm-scope').select_option('all')
        page.locator('#mm-query').fill('tong nghich dao binh phuong')
        ck('#mm-results .mm-lookup')
        assert page.locator('#mm-lesson-select').input_value()=='g9-alg-quadratic'
        assert 'Tổng nghịch đảo bình phương' in page.locator('#mm-live-headline').inner_text()
        shot('explorer')
        ck('[data-mm-subtab=lab]')
        ck('[data-mode=solve]')
        page.locator('#ml-input').fill('x^2-5x+6=0')
        ck('#ml-send-plot')
        assert page.locator('#ml-input').input_value()=='x^2-5x+6\n0'
        ck('#ml-send-solve')
        print('solve',page.locator('#ml-out').inner_text())
        assert '(2; 0), (3; 0)' in page.locator('#ml-out').inner_text()
        ck('#ml-send-geometry')
        assert '0.125' in page.locator('#mm-live-headline').inner_text()
        assert '0.1' in page.locator('#ml-grid-unit').inner_text()
        shot('bridge')
        ck('[data-option=solid]')
        assert 'V = ' in page.locator('#mm-live-headline').inner_text()
        ck('[data-option=solid]')
        assert page.locator('#ml-construct input[aria-label="A x"]').input_value()=='2'
        assert page.locator('#ml-construct input[aria-label="B x"]').input_value()=='3'
        ck('#ml-calculate')
        print('area',page.locator('#ml-out').inner_text())
        assert '0.125' in page.locator('#ml-out').inner_text()
        ck('[data-mode=construct]')
        page.locator('#ml-construct input[aria-label="C y"]').fill('-2')
        assert '≈ 1' in page.locator('#mm-live-headline').inner_text()
        ck('#ml-calculate')
        assert '1' in page.locator('#ml-out').inner_text()
        ck('[data-mode=construct]')
        ck('#ml-path')
        print('path',page.locator('#ml-out').inner_text())
        assert page.locator('#ml-plot').input_value()=='path'
        print('[PASS] Math Lab')
        tested=page.evaluate("""async()=>{
          const root='/src/frontend/features/';
          const {MasterMathSandbox3D}=await import(root+'masterMathSandbox.ts');
          const {MASTER_MATH_LESSONS:L,getLessonFormulaSheet,resolveSubFormulaSim}=await import(root+'masterMathCurriculum.ts');
          const wrap=document.createElement('div'),canvas=document.createElement('canvas');
          wrap.style.cssText='position:fixed;left:-500px;top:0;width:360px;height:240px';
          wrap.append(canvas);document.body.append(wrap);
          const engine=new MasterMathSandbox3D(canvas);
          let n=0;
          try{
            engine.resize();
            for(const l of L){
              const specs=[l,...getLessonFormulaSheet(l).map((e,i)=>resolveSubFormulaSim(l,e,i))];
              for(const spec of specs){
                if(!spec.sandboxVariant.startsWith('focus:'))continue;
                const p=Object.fromEntries(spec.params.map(a=>[a.key,spec.preset?.[a.key]??a.defaultValue]));
                const result=engine.renderLesson({...l,...spec},p);
                if(/NaN|Infinity|WebGL|undefined/.test(JSON.stringify(result))||!engine.contentGroup.children.length)
                  throw Error(spec.sandboxVariant+' '+JSON.stringify(result));
                engine.renderer.render(engine.scene,engine.camera);
                if(++n%12===0)await new Promise(r=>setTimeout(r,0));
              }
            }
            if(engine.renderer.getContext().isContextLost())throw Error('WebGL context lost');
            return n;
          }finally{engine.dispose();wrap.remove();}
        }""")
        assert tested>=933
        print('[PASS] WebView2 WebGL',tested)
        print('[PASS] Tauri WebView2')
finally:
    if app and app.poll() is not None:
        print('Exit',app.returncode)
    if app and app.poll() is None:
        app.terminate()
        app.wait(timeout=12)
    if server:
        server.stdin.close()
        server.wait(timeout=15)
