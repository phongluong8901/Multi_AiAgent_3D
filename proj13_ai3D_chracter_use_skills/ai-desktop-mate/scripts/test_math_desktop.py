"""Chạy thử Math qua WebView2 của bản Tauri debug, chỉ dùng máy cục bộ."""
import os
import sys
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

def render_all(page):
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
            // Dựng cả thẻ chính, hình rời rạc và các mô hình chuyên biệt.
            const p=Object.fromEntries(spec.params.map(a=>[a.key,spec.preset?.[a.key]??a.defaultValue]));
            const result=engine.renderLesson({...l,...spec},p);
            if(/NaN|Infinity|WebGL|undefined/.test(JSON.stringify(result))||!engine.contentGroup.children.length)
              throw Error(spec.sandboxVariant+' '+JSON.stringify(result));
            engine.renderer.render(engine.scene,engine.camera);
            if((n+1)%250===0)console.log('[RENDER]',n+1);
            if(++n%8===0)await new Promise(r=>setTimeout(r,4));
          }
        }
        if(engine.renderer.getContext().isContextLost())throw Error('WebGL context lost');
        return n;
      }finally{engine.dispose();wrap.remove();}
    }""")
    assert tested>=3322
    print('[PASS] WebView2 WebGL',tested)

root = Path(__file__).resolve().parents[1]
exe = root / 'src-tauri/target/debug/ai-desktop-mate.exe'
assert exe.is_file(), 'Cần build Tauri debug trước'
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
endpoint = f'http://127.0.0.1:{port}'
# Kiểm tra luồng thao tác trên bản build tĩnh để tránh tải lại khi Vite cập nhật.
dist='--dist-flows' in sys.argv
try:
    if dist:
        assert (root/'dist/index.html').is_file(), 'Cần build trước khi thử bản tĩnh'
        if '--render-only' in sys.argv:
            raise ValueError('Kết xuất theo mã nguồn cần máy chủ dev')
    with urlopen('http://localhost:1420/src/frontend/features/mathCurriculum/linearSystem.ts?raw', timeout=3) as response:
        import json
        raw = response.read().decode().split('export default ',1)[1]
        code = json.JSONDecoder().raw_decode(raw)[0]
        assert code.replace('\\r','') == (root/'src/frontend/features/mathCurriculum/linearSystem.ts').read_text(encoding='utf-8')
    server = None
except OSError:
    js_preview="""
import {preview} from 'vite';
const server=await preview({logLevel:'error',preview:{port:1420,strictPort:true,host:'localhost',open:false}});
console.log('ready');
process.stdin.resume();process.stdin.on('end',()=>{server.httpServer.close();process.exit()})"""
    server = subprocess.Popen(['node', '--input-type=module', '-e', js_preview if dist else """
import {createServer} from 'vite';
// Giữ nguyên phiên thử khi các tệp khác trong workspace thay đổi.
const server=await createServer({logLevel:'error',server:{port:1420,strictPort:true,host:'localhost',hmr:false,watch:null}});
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
        page.on('console',lambda m:print(m.text,flush=True) if m.text.startswith('[RENDER]') else None)
        page.on('pageerror',lambda e:print('[ERROR]', e))
        page.on('framenavigated',lambda frame:print('[INFO] WebView2 navigation',frame.url[:60]) if frame==page.main_frame else None)
        if dist and server is None:
            # Đợi WebView đến đúng origin, không phụ thuộc việc dev server khởi động UI thành công.
            page.wait_for_url('http://localhost:1420/**',wait_until='commit',timeout=60000)
            # Chỉ phục vụ dist cho WebView thử, không thay đổi Vite người dùng đang chạy.
            from urllib.parse import urlsplit, unquote
            folder=(root/'dist').resolve()
            def built_asset(route):
                name=unquote(urlsplit(route.request.url).path).lstrip('/') or 'index.html'
                asset=(folder/name).resolve()
                if not asset.is_relative_to(folder) or not asset.is_file():
                    route.fulfill(status=404,body='Not found')
                else:
                    route.fulfill(path=asset)
            page.route('http://localhost:1420/**',built_asset)
            page.reload(wait_until='domcontentloaded',timeout=60000)
        page.wait_for_selector('#dock-btn-master-math',state='attached',timeout=90000)
        page.wait_for_function('!!window.__TAURI_INTERNALS__')
        print('WebView2',page.url,flush=True)
        if '--render-only' in sys.argv:
            # Trang thử riêng trên cùng origin, không nạp client HMR và các module UI khác.
            # Chặn client HMR chỉ trong phiên WebView2 của tiến trình thử.
            page.route('http://localhost:1420/math-render-check',lambda route:
                route.fulfill(content_type='text/html',body='<html><body></body></html>'))
            page.route('**/@vite/client*',lambda route:route.fulfill(content_type='text/javascript',
                body='export function createHotContext(){return {accept(){},dispose(){},on(){},prune(){}}} export function updateStyle(){} export function removeStyle(){} export const injectQuery=(s)=>s;'))
            page.goto('http://localhost:1420/math-render-check')
            render_all(page)
            sys.exit(0)
        # Khi Vite tải lại WebView trong lúc khởi động, sự kiện cũ bị mất.
        # Chỉ gửi lại khi cửa sổ vẫn đóng, và chỉ thử lại khi chưa thao tác bài học.
        modal = page.locator('#master-math-modal')
        from playwright.sync_api import Error as PlaywrightError, TimeoutError as PlaywrightTimeout
        deadline=time.monotonic()+60
        while True:
            try:
                page.locator('#dock-btn-master-math').wait_for(state='attached',timeout=5000)
                page.wait_for_load_state('domcontentloaded',timeout=5000)
                if not modal.is_visible():
                    page.evaluate("window.dispatchEvent(new Event('duck-open-master-math'))")
                modal.wait_for(state='visible',timeout=4000)
                page.wait_for_timeout(600)
                if modal.is_visible(): break
            except PlaywrightError as exc:
                if not isinstance(exc,PlaywrightTimeout) and 'context was destroyed' not in str(exc):
                    raise
            if time.monotonic()>deadline:
                raise RuntimeError('WebView2 chưa mở được Math sau 60 giây')
        def ck(sel):
            page.locator(sel).first.click(timeout=18000)
            page.wait_for_timeout(250)
        def shot(key):
            page.wait_for_timeout(500)
            if not modal.is_visible():
                page.evaluate("window.dispatchEvent(new Event('duck-open-master-math'))")
                modal.wait_for(state='visible',timeout=5000)
                page.wait_for_timeout(200)
            page.screenshot(path=str(Path(tempfile.gettempdir())/('math-desktop-'+key+'.png')))
        # Đợi WebView nạp xong các mô-đun trước khi thao tác, kể cả lần khởi động lạnh.
        page.locator('[data-mm-tier=middle]').first.wait_for(state='attached', timeout=60000)
        if not modal.is_visible():
            page.evaluate("window.dispatchEvent(new Event('duck-open-master-math'))")
            modal.wait_for(state='visible',timeout=20000)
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
        ck('[data-mm-grade="10"]')
        page.locator('#mm-lesson-select').select_option('g10-geo-menelaus')
        change('rBD',2)
        change('rCE',.5)
        assert 'song song' in page.locator('#mm-live-headline').inner_text()
        change('rCE',1)
        assert 'DB/DC' in page.locator('#mm-live-headline').inner_text()
        ck('[data-mm-grade="11"]')
        def show_formula(lesson,index):
            page.locator('#mm-lesson-select').select_option(lesson)
            if page.locator('#btn-mm-toggle-sheet').get_attribute('aria-expanded')!='true':
                ck('#btn-mm-toggle-sheet')
            ck(f'[data-mm-sheet-sim="{index}"]')
        def check_study(grade):
            headline=page.locator('#mm-live-headline')
            subject=['queue','calendar','matches','tiling','midpoints','divisors',
                     'prism3','pyramid4','tangents','pascal','sloperoot','arearoot'][grade-1]
            current=f'study-{grade}-{subject}'
            page.locator('#mm-lesson-select').select_option(current)
            assert page.locator('#mm-relation-source a').get_attribute('href').startswith('https://')
            initial=headline.inner_text()
            show_formula(current,4 if grade==12 else 0)
            assert initial!=headline.inner_text(), (current,initial)
            if grade in (1,6,8,10,12): shot('study-'+str(grade))
            if grade==12:
                change('y',3)
                assert '10.6029' in headline.inner_text(), headline.inner_text()
            slug=['bridge','possibility','nearest','orthogonal','relative','digitsMod',
                  'equidistant','compare','frequency','discriminant','quartiles','conditional'][grade-1]
            current=f'study-{grade}-{slug}'
            page.locator('#mm-lesson-select').select_option(current)
            main=headline.inner_text()
            if grade==3:
                assert main.endswith('300'), main
                change('y',50)
                assert headline.inner_text().endswith('400'), headline.inner_text()
            show_formula(current,0)
            assert main!=headline.inner_text() and headline.inner_text().strip(), current
            if grade==11:
                show_formula('contest-vmo-geometry',0)
                assert 'TU' in headline.inner_text(),headline.inner_text()
                show_formula('contest-vmo-algebra',1)
                assert '9 = 0' in headline.inner_text(),headline.inner_text()
                show_formula('study-11-waves',1)
                assert 'tan' in headline.inner_text(),headline.inner_text()
                shot('tangent-branches')
                show_formula('contest-vmo26-day2',0)
                assert 'TK =' in headline.inner_text(),headline.inner_text()
                shot('four-circles')
            if grade==12:
                assert 'P(A | B)' in main and main.endswith('0.583333'),main
                assert 'P(B | A)' in headline.inner_text() and headline.inner_text().endswith('0.7')
                page.locator('#mm-lesson-select').select_option(current)
                change('y',3)
                equal=headline.inner_text()
                assert 'P(A | B)' in equal and equal.endswith('0.7'),equal
                show_formula('contest-imo-2023',0)
                assert 'P(2)' in headline.inner_text(),headline.inner_text()
                show_formula('contest-imo-2023',1)
                assert 'UV =' in headline.inner_text(),headline.inner_text()
                shot('imo-six')
                show_formula('contest-imo-24-25',1)
                assert 'k = 3' in headline.inner_text(),headline.inner_text()
                show_formula('contest-shortlist-2023',2)
                assert 'E₁₀' in headline.inner_text(),headline.inner_text()
        if '--contest-only' in sys.argv:
            ck('[data-mm-grade="11"]')
            check_study(11)
            ck('[data-mm-grade="12"]')
            check_study(12)
            print('[PASS] HSG and IMO on WebView2')
            sys.exit(0)
        if '--studies-only' in sys.argv:
            ck('[data-mm-tier=primary]')
            for grade in range(1,13):
                if grade==6: ck('[data-mm-tier=middle]')
                if grade==10: ck('[data-mm-tier=high]')
                ck(f'[data-mm-grade="{grade}"]')
                check_study(grade)
                print('[PASS] Study',grade)
            sys.exit(0)
        def show_proof(lesson,index,button,fragment):
            page.locator('#mm-lesson-select').select_option(lesson)
            if page.locator('#btn-mm-toggle-sheet').get_attribute('aria-expanded')!='true':
                ck('#btn-mm-toggle-sheet')
            selector=f'[data-mm-sheet-proof="{index}"]'
            assert page.locator(selector).inner_text().strip()==button, lesson
            ck(selector)
            drawer=page.locator(f'#mm-sheet-proof-drawer-{index}')
            drawer.wait_for(state='visible',timeout=5000)
            assert fragment in drawer.inner_text(), lesson
            assert drawer.locator('.mm-sheet-proof-lbl').inner_text()==('Mệnh đề' if button=='Lược đồ' else 'Kết luận')
        show_proof('imo-alg-schur-sos-pqr',8,'Chứng minh','Biệt thức theo m')
        ck('[data-mm-grade="12"]')
        def check_methods():
            drawer=page.locator('.mm-sheet-proof-drawer:visible').last
            active=drawer.locator('[data-mm-method]:visible')
            first=active.inner_text()
            drawer.locator('[data-mm-path="1"]').click(timeout=20000)
            assert active.inner_text()!=first
            assert active.get_attribute('data-mm-method')=='1'
            assert drawer.locator('[data-mm-path="1"]').get_attribute('aria-pressed')=='true'
            drawer.locator('[data-mm-path="0"]').click(timeout=20000)
            assert active.inner_text()==first
        ck('[data-mm-grade="10"]')
        show_proof('imo-geo-nine-point-feuerbach',2,'Chứng minh','Heron')
        ck('[data-mm-grade="11"]')
        show_proof('g11-geo-solids-complete',17,'Chứng minh','Brunn')
        change('y',100)
        assert page.locator('#mm-live-headline').inner_text().endswith('= 1')
        show_proof('imo-geo-harmonic-pole-polar',7,'Chứng minh','dạng nhị phân')
        show_proof('trans-geometry-dual-inversion',3,'Chứng minh','bàng tiếp')
        shot('mixtilinear')
        for i,fragment in enumerate(['P′','1/3','20','1111']):
            show_proof('vmo-2025-day1',i,'2 cách giải',fragment)
            check_methods()
        change('x',360)
        assert 'phản ví dụ' in page.locator('#mm-live-headline').inner_text()
        change('x',361)
        assert 'khớp' in page.locator('#mm-live-headline').inner_text()
        ck('[data-mm-grade="12"]')
        show_proof('imo-nt-quadratic-reciprocity',7,'2 cách giải','quaternion')
        check_methods()
        show_proof('imo-nt-pell-vieta-jumping',7,'Chứng minh','Ko Chao')
        show_proof('imo-nt-pell-vieta-jumping',9,'Chứng minh','Mazur')
        show_proof('imo-nt-fibonacci-fermat',8,'2 cách giải','Minkowski')
        check_methods()
        show_proof('imo-nt-arithmetic-functions-dirichlet',2,'Chứng minh','512')
        show_proof('imo-nt-arithmetic-functions-dirichlet',3,'Chứng minh','Dirichlet')
        show_proof('stem-prob-info-theory',7,'Chứng minh','Lévy')
        change('x',80)
        shot('clt')
        show_proof('stem-calc-fourier-fft',2,'Chứng minh','Gauss')
        change('x',10)
        for i,fragment in enumerate(['ước nguyên tố','2022','tọa độ']):
            show_proof('imo-2023-problems',i,'2 cách giải',fragment)
            check_methods()
        assert 'bảo đảm 3' in page.locator('#mm-live-headline').inner_text()
        change('x',8)
        assert 'bảo đảm 4' in page.locator('#mm-live-headline').inner_text()
        shot('japanese')
        for i,fragment in enumerate(['sai số','ô mỗi màu','phức']):
            show_proof('imo-shortlist-2023',i,'2 cách giải',fragment)
            check_methods()
            if i==1:
                change('x',4)
                assert 'Không thể' in page.locator('#mm-live-headline').inner_text()
                change('y',6)
                assert 'Lật hết' in page.locator('#mm-live-headline').inner_text()
                change('progress',0)
                assert '0 ô ngửa' in page.locator('#mm-live-headline').inner_text()
                change('progress',12)
                assert '3 ô ngửa' in page.locator('#mm-live-headline').inner_text()
                shot('flip')
                change('progress',100)
                assert 'Lật hết' in page.locator('#mm-live-headline').inner_text()
        ck('[data-mm-sheet-idx="2"] [data-mm-path="1"]')
        shot('shortlist')
        print('[PASS] 12 proofs, 10 competition problems and 12 solution switches',flush=True)
        show_proof('imo-comb-polynomial-nullstellensatz',1,'Chứng minh','Bổ sung phần tử')
        print('[PASS] Dedicated proofs and prerequisites')
        ck('[data-mm-grade="11"]')
        show_formula('g11-calc-derivative-rules',17)
        assert 'f′' in page.locator('#mm-live-headline').inner_text()
        change('x',1)
        assert 'f′(1)' in page.locator('#mm-live-headline').inner_text()
        shot('derivative')
        show_formula('g11-trig-related-arcs',0)
        assert 'sin(' in page.locator('#mm-live-headline').inner_text()
        shot('trig')
        ck('[data-mm-grade="10"]')
        show_formula('imo-geo-simson-miquel',0)
        assert 'thẳng hàng' in page.locator('#mm-live-headline').inner_text()
        change('y',.6)
        assert 'không thẳng hàng' in page.locator('#mm-live-headline').inner_text()
        show_formula('imo-geo-simson-miquel',9)
        assert '0.16' in page.locator('#mm-live-headline').inner_text()
        shot('pedal')
        change('y',1)
        assert page.locator('#mm-live-headline').inner_text().endswith('= 0')
        show_formula('g10-alg-linear-prog',2)
        change('x',0)
        assert 'không bị chặn' in page.locator('#mm-live-headline').inner_text()
        ck('[data-mm-grade="12"]')
        show_formula('imo-comb-graph-ramsey-turan',12)
        assert page.locator('#mm-live-headline').inner_text().endswith('= 0')
        change('x',6)
        assert page.locator('#mm-live-headline').inner_text().endswith('= 2')
        shot('ramsey')
        ck('[data-mm-tier=primary]')
        ck('[data-mm-grade="5"]')
        show_formula('g5-alg-chase',4)
        assert 'lệch 0°' in page.locator('#mm-live-headline').inner_text()
        change('y',2)
        assert 'lệch 11°' in page.locator('#mm-live-headline').inner_text()
        shot('clock')
        ck('[data-mm-grade="1"]')
        show_formula('lab-tens',0)
        assert page.locator('#mm-live-headline').inner_text().endswith('= 6')
        change('x',8)
        assert page.locator('#mm-live-headline').inner_text().endswith('= 2')
        def check_school():
            examples = [
                ('hour', '8 giờ đúng', 'Từ số 12'),
                ('carry', 'Tổng 35', 'Còn 34'),
                ('digits', '30305', 'XIV = 14'),
                ('angle', '90°', '4 dấu'),
                ('decimal', '0.5', 'là 4'),
                ('data', 'Dư 3', ' = 2'),
                ('bisector', 'MA − MB = 0', '6 cm'),
                ('sampling', '12 bạn A', '15'),
                ('linear', '2', '2.5'),
                ('tree', '18 / 42', '30 / 56'),
                ('projection', ' = 3', ' = -0.5'),
                ('variation', '17', 'Không có cực trị'),
            ]
            for grade,(slug,primary,extra) in enumerate(examples,1):
                print('[TEST] School', grade,slug)
                relation=['line','pack','meter','angle','trap','event','prism','ladder','chord','ellipse','log','disk'][grade-1]
                if grade==6: ck('[data-mm-tier=middle]')
                if grade==10: ck('[data-mm-tier=high]')
                ck(f'[data-mm-grade="{grade}"]')
                lesson=f'school-{grade}-{slug}'
                page.locator('#mm-lesson-select').select_option(lesson)
                headline=page.locator('#mm-live-headline')
                assert primary in headline.inner_text(), (lesson, headline.inner_text())
                if grade in (1,8,11,12): shot('school-'+str(grade))
                if grade==12:
                    change('x',3)
                    assert '55' in headline.inner_text()
                    assert '55' in page.locator('#mm-variation table').inner_text()
                    assert page.locator('#mm-variation tr').count()==3
                show_formula(lesson,0)
                assert extra in headline.inner_text(), (lesson,headline.inner_text())
                assert page.locator('#mm-variation').is_hidden()
                link=f'rel-{grade}-{relation}'
                page.locator('#mm-lesson-select').select_option(link)
                assert page.locator('#mm-relation-source a').get_attribute('href').startswith('https://')
                straight=headline.inner_text()
                show_formula(link,0)
                first=headline.inner_text()
                show_formula(link,1)
                second=headline.inner_text()
                assert len({straight,first,second})==3,(link,straight,first,second)
                if grade in (9,12): shot('relation-'+str(grade))
                check_study(grade)
            print('[PASS] 12 school grades, linked extensions and cubic parameters')
        check_school()
        ck('[data-mm-grade="11"]')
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
        ck('[data-mode=solve]')
        page.locator('#ml-op').select_option('solve')
        entry=page.locator('#ml-input')
        entry.fill('x^2-5x+6<=0')
        page.wait_for_function("document.querySelector('#ml-out').textContent.includes('[2; 3]')",timeout=5000)
        shot('inequality')
        entry.fill('sin(x)=0.5')
        ck('[data-mode=plot]')
        page.locator('#ml-min').fill('-4')
        page.locator('#ml-max').fill('4')
        page.wait_for_function("document.querySelector('#ml-summary').textContent.includes('3 giao')",timeout=5000)
        ck('[data-mode=solve]')
        entry.fill('x^2-4=0')
        ck('[data-mode=plot]')
        assert entry.input_value()=='x^2-4\n0'
        entry.fill('x^2-1\n0')
        ck('[data-mode=construct]')
        assert page.locator('#ml-construct input[aria-label="A x"]').input_value()=='-1'
        canvas=page.locator('#mm-sandbox-canvas')
        box=canvas.bounding_box()
        x=box['x']+box['width']/2
        for j in range(48,90,2):
            y=box['y']+box['height']*j/100
            page.mouse.move(x,y)
            if canvas.evaluate("c=>c.style.cursor==='grab'"):
                break
        else:
            raise AssertionError('Không bắt được đỉnh C')
        page.mouse.down()
        page.mouse.move(x,y+32,steps=5)
        page.mouse.up()
        cy=page.locator('#ml-construct input[aria-label="C y"]')
        assert float(cy.input_value()) < -1
        ck('#ml-undo')
        assert float(cy.input_value()) == -1
        ck('#ml-redo')
        assert float(cy.input_value()) < -1
        cy.fill('-2')
        ck('[data-mode=solve]')
        assert '2*(x+1)*(x-1)=0' == entry.input_value()
        ck('#ml-pin')
        entry.fill('x^2-9=0')
        page.wait_for_timeout(400)
        page.locator('#ml-saved').select_option('0')
        assert entry.input_value()=='2*(x+1)*(x-1)=0'
        ck('#ml-live')
        entry.fill('x^2-25=0')
        ck('[data-mode=construct]')
        assert float(cy.input_value())==-2
        shot('linked-edit')
        print('[PASS] Live Lab synchronization, drag, notebook, inequality and undo')
        ck('#ml-live')
        ck('[data-mode=solve]')
        entry.fill('x=2\n2x+y=7')
        page.wait_for_function("document.querySelector('#ml-out').textContent.includes('y = 3')",timeout=6000)
        assert 'M(2; 3)' in page.locator('#mm-live-headline').inner_text()
        shot('system-lab')
        ck('[data-mode=plot]')
        assert entry.input_value()=='x=2\n2x+y=7'
        ck('[data-mode=construct]')
        assert page.locator('#ml-construct input[aria-label="A x"]').input_value()=='2'
        assert page.locator('#ml-construct input[aria-label="A y"]').input_value()=='3'
        ck('[data-mode=tutor]')
        assert page.locator('#ml-reference').is_visible()
        assert not page.locator('#ml-attach').is_checked()
        assert 'A(2, 3)' in page.locator('#ml-tutor-data').inner_text()
        ck('[data-mode=solve]')
        entry.fill('x+y=3\nx+y=5')
        page.wait_for_function("document.querySelector('#ml-out').textContent.includes('song song')",timeout=6000)
        print('[PASS] Linear systems and local tutor context')
        entry.fill('1/3+2/5')
        ck('#ml-run')
        assert '11/15' in page.locator('#ml-out').text_content()
        page.locator('#ml-saved').select_option('0')
        ck('#ml-remove')
        ck('#ml-remove')
        assert page.locator('#ml-saved').is_disabled()
        assert entry.input_value()=='2*(x+1)*(x-1)=0'
        print('[PASS] Exact arithmetic and saved entry removal')
        if not dist and '--flows-only' not in sys.argv:
            render_all(page)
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
