import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(projectRoot, '..');
const distDir = path.join(projectRoot, 'dist');
const assetsDir = path.join(distDir, 'assets');

assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'dist/index.html missing (run npm run build first)');
assert.ok(fs.existsSync(assetsDir), 'dist/assets missing (run npm run build first)');

// 1. Check zero circular chunk imports in dist/assets/*.js
const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js')).sort();
const graph = new Map();
for (const file of jsFiles) {
  const head = fs.readFileSync(path.join(assetsDir, file), 'utf8').slice(0, 4000);
  const imps = [...head.matchAll(/from\s*["']\.\/([^"']+)["']/g)].map((m) => m[1]);
  graph.set(file, imps);
}

const visited = new Set();
const stack = [];
const cycles = [];
function dfs(node) {
  visited.add(node);
  stack.push(node);
  for (const next of graph.get(node) || []) {
    const idx = stack.indexOf(next);
    if (idx !== -1) {
      cycles.push([...stack.slice(idx), next]);
    } else if (!visited.has(next)) {
      dfs(next);
    }
  }
  stack.pop();
}
for (const node of graph.keys()) {
  if (!visited.has(node)) dfs(node);
}
assert.equal(
  cycles.length,
  0,
  `Circular chunk dependency detected in dist/assets: ${cycles.map((c) => c.join(' -> ')).join('; ')}`
);
console.log(`[PASS] #1 Zero circular ES module chunk cycles across ${jsFiles.length} JS bundles`);

// 2. Check offline Draco assets exist in dist/draco/
const dracoDir = path.join(distDir, 'draco');
for (const f of ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
  assert.ok(fs.existsSync(path.join(dracoDir, f)), `Missing offline Draco file: dist/draco/${f}`);
}
console.log('[PASS] #2 Offline Draco decoder files present in dist/draco/');

// 3. Check vendor-rl is not eagerly modulepreloaded in dist/index.html
const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
assert.ok(
  !/rel="modulepreload"[^>]*vendor-rl/i.test(indexHtml),
  'vendor-rl should be lazy-loaded, not eagerly preloaded in dist/index.html'
);
console.log('[PASS] #3 Heavy RL/WASM bundle (vendor-rl) is lazy-loaded (not eagerly preloaded)');

// 3b. Check no duplicate WASM binaries remain in dist/assets/
const dupWasm = fs
  .readdirSync(assetsDir)
  .filter((f) => /^(?:ort-wasm-simd-threaded|mujoco|draco_decoder)-.+\.wasm$/i.test(f));
assert.equal(
  dupWasm.length,
  0,
  `Duplicate WASM files left in dist/assets/: ${dupWasm.join(', ')}`
);
console.log('[PASS] #4 Zero duplicate WASM binaries in dist/assets/ (~21 MB saved)');

// 4. Serve dist/ locally and probe in headless Chromium via Playwright
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.stl': 'application/octet-stream',
  '.xml': 'application/xml',
  '.tsv': 'text/tab-separated-values; charset=utf-8',
  '.onnx': 'application/octet-stream',
};

const tauriConfPath = path.join(projectRoot, 'src-tauri', 'tauri.conf.json');
const tauriCsp = fs.existsSync(tauriConfPath)
  ? JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'))?.app?.security?.csp || ''
  : '';

const server = http.createServer((req, res) => {
  const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const fullPath = path.resolve(distDir, rel);
  if (!fullPath.startsWith(distDir) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const headers = { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' };
  if (ext === '.html' && tauriCsp) {
    headers['Content-Security-Policy'] = tauriCsp;
  }
  res.writeHead(200, headers);
  fs.createReadStream(fullPath).pipe(res);
});

const venvPythonWin = path.join(repoRoot, '.venv', 'Scripts', 'python.exe');
const venvPythonUnix = path.join(repoRoot, '.venv', 'bin', 'python');
const pyBin = fs.existsSync(venvPythonWin)
  ? venvPythonWin
  : fs.existsSync(venvPythonUnix)
    ? venvPythonUnix
    : null;

if (!pyBin) {
  console.log('[SKIP] #4 Headless Chromium probe skipped (.venv Python not found)');
  console.log('\n=== DIST RELEASE GATE: 3/3 STATIC CHECKS PASSED ===');
  process.exit(0);
}

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

try {
  const pyProbe = `
import json, os, sys
from playwright.sync_api import sync_playwright

url = sys.argv[1]
fatal_errs = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    def on_err(err):
        msg = str(err)
        if "transformCallback" in msg or "__TAURI_INTERNALS__" in msg:
            return
        fatal_errs.append(getattr(err, 'stack', None) or msg)
    def on_console(cmsg):
        txt = cmsg.text or ""
        if "[INIT ERROR] initUi failed" in txt:
            fatal_errs.append(txt)
    page.on("pageerror", on_err)
    page.on("console", on_console)
    page.goto(url, wait_until="domcontentloaded", timeout=15000)
    page.wait_for_timeout(3000)
    info = page.evaluate("""() => {
        const c = document.querySelector('canvas');
        const r = c ? c.getBoundingClientRect() : null;
        const dock = document.getElementById('companion-dock');
        return {
            canvasCount: document.querySelectorAll('canvas').length,
            canvasW: r ? Math.round(r.width) : 0,
            canvasH: r ? Math.round(r.height) : 0,
            uiChildren: document.getElementById('app-ui')?.children.length || 0,
            dockPositioned: Boolean(dock && dock.style.left),
        };
    }""")
    info["chat"] = page.evaluate("""async () => {
        const emit = (name, detail) => window.dispatchEvent(new CustomEvent('duck-ws-' + name, { detail }));
        const modal = document.getElementById('duck-workspace-modal');
        modal.style.display = 'flex';
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        const content = 'z'.repeat(4000);
        emit('user-message', {text: 'test'});
        emit('stream-chunk', {text: 'First'});
        emit('stream-chunk', {text: 'First **block**' + String.fromCharCode(10, 10) + 'tail'});
        await frame();
        const bold = document.querySelector('#dws-live-stream-msg strong');
        const streamed = bold?.textContent === 'block';
        emit('stream-chunk', {text: 'First **block**' + String.fromCharCode(10, 10) + 'extended'});
        await frame();
        const retained = bold && bold === document.querySelector('#dws-live-stream-msg strong');
        emit('stream-chunk', {text: 'pending frame'});
        const start = performance.now();
        emit('assistant-message', {content, meta: {
            engine: 'test', route_mode: 'standard', context_ms: 1, model_steps: 1,
            trace: [{tool:'mcp_test__get_demo',pack:'mcp_test',args:{key:'private-data'},ok:true,elapsed_ms:1700,module_name:'demo'},
              {tool:'demo',pack:'local',args:{},ok:false,error:'timeout private-data',elapsed_ms:10,module_name:'demo'}],
            routed_tools: [], image_paths: [], user_prompt: 'private-data', elapsed_ms: 1800
        }});
        const last = document.querySelector('#dws-messages .dws-msg.assistant:last-child .dws-md');
        const complete = last?.textContent === content;
        const domMs = performance.now() - start;
        await frame();
        return {streamed, retained, complete, domMs, stale: !!document.getElementById('dws-live-stream-msg')};
    }""")
    page.evaluate("""() => {
        Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{
          writeText:async text => {window.copiedLog = text;}
        }});
        window.__TAURI_INTERNALS__ = {
          invoke: async (cmd, args) => {
            if (cmd === 'check_hardware' && window.testHardware) return window.testHardware;
            if (cmd === 'skyduck_launch') {
              window.skyDuckLaunches = (window.skyDuckLaunches || 0) + 1;
              return 'SkyDuck test';
            }
            if (cmd === 'check_weather') throw new Error('Offline test');
            if (cmd === 'ocr_screen_region') {
              window.ocrScans = (window.ocrScans || 0) + 1;
              return {raw_text:'',width:160,height:60,image_path:'test.png'};
            }
            if (cmd === 'pack_get_catalog') return {health_stats: {
              mcp_test__get_demo:{runs:2,successes:1,consecutive_failures:1,avg_ms:100},
              demo:{runs:1,successes:1,consecutive_failures:0,avg_ms:1800}}, entries: [
              {tool_name:'mcp_test__get_demo',pack:'mcp_test',description:'Demo',params:[]},
              {tool_name:'demo',pack:'local',description:'Demo',params:[]}]};
            if (cmd === 'evolver_list_skills') return [
              {pack:'local',module_name:'a',has_test:false}, {pack:'local',module_name:'b',has_test:true}];
            return [];
          }
        };
    }""")
    assert page.locator('.dws-source[data-source=MCP][data-result=slow]').count() == 1
    assert page.locator('.dws-source[data-source=Skill][data-result=error]').count() == 1
    page.locator('.dws-log-button').last.click(timeout=5000)
    copied = page.evaluate('window.copiedLog')
    assert 'private-data' not in copied and 'timeout' in copied and 'MCP' in copied and 'Skill' in copied
    page.locator('#dws-chat-input').fill('hôm nay là thứ mấy', timeout=5000)
    page.locator('#btn-dws-send').click(timeout=5000)
    page.get_by_text('Đồng hồ máy',exact=False).first.wait_for(timeout=5000)
    answer = page.locator('#dws-messages .dws-msg.assistant .dws-md').last.inner_text().strip()
    expected = page.evaluate("() => ['Chủ Nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'][new Date().getDay()]")
    assert answer == 'Hôm nay là ' + expected + '.', answer
    page.locator('.dws-log-button').last.click(timeout=5000)
    clock = json.loads(page.evaluate('window.copiedLog'))
    assert clock['mode'] == 'clock' and clock['attempts'] == 0 and clock['model_steps'] == 0 and not clock['tools']
    info['clock_ms'] = clock['total_ms']
    # Copying an answer and copying its diagnostic log are separate actions.
    page.locator('.dws-response-actions').last.get_by_role('button', name='Sao chép', exact=True).click(timeout=5000)
    assert page.evaluate('window.copiedLog') == answer
    assert page.locator('#btn-dws-send svg').count() == 1
    workspace = page.locator('#duck-workspace-modal')
    scheme = workspace.evaluate('el => getComputedStyle(el).colorScheme')
    page.locator('#dws-theme').click(timeout=5000)
    assert workspace.evaluate('el => getComputedStyle(el).colorScheme') != scheme
    page.locator('#dws-theme').click(timeout=5000)
    old_width = workspace.evaluate('el => el.style.width')
    workspace.evaluate("el => el.style.width = '610px'")
    history = page.locator('#dws-history')
    history.wait_for(state='hidden', timeout=5000)
    page.locator('#dws-sidebar-toggle').click(timeout=5000)
    assert history.is_visible() and page.locator('#dws-chat-main-pane').evaluate('el => el.inert')
    page.keyboard.press('Escape')
    assert not history.is_visible() and workspace.is_visible()
    assert not page.locator('#dws-chat-main-pane').evaluate('el => el.inert')
    workspace.evaluate('(el, width) => el.style.width = width', old_width)
    history.wait_for(state='visible', timeout=5000)
    page.locator('#dws-btn-mcp-control').click(timeout=5000)
    page.locator('#mcc-tab-playground').click(timeout=5000)
    page.locator('#mcc-pg-select option').first.wait_for(state='attached',timeout=5000)
    page.locator('#mcc-sort').select_option('slow',timeout=5000)
    assert page.locator('#mcc-pg-select option').first.get_attribute('value') == 'demo'
    page.locator('#mcc-sort').select_option('error',timeout=5000)
    assert page.locator('#mcc-pg-select option').first.get_attribute('value') == 'mcp_test__get_demo'
    page.locator('#mcc-source').select_option(label='MCP', timeout=5000)
    assert page.locator('#mcc-pg-select option').count() == 1
    page.locator('#mcc-btn-close').click(timeout=5000)
    assert page.locator('#dws-view-chat').is_visible()
    assert not page.locator('#mcp-control-center-modal').is_visible()
    page.locator('#dws-tab-btn-studio').click(timeout=5000)
    page.locator('#btn-dws-mode-rewrite').click(timeout=5000)
    page.locator('#dws-missing-tests').check(timeout=5000)
    assert '1 / 2' in page.locator('#dws-skill-count').inner_text()
    page.locator('#dws-btn-mcp-control').click(timeout=5000)
    page.keyboard.press('Escape')
    assert not page.locator('#mcp-control-center-modal').is_visible()
    assert not page.locator('#duck-workspace-modal').is_visible()

    # Closing the compact chat before OCR used to leave the launcher permanently hidden.
    orb = page.locator('#dock-btn-toggle')
    bubble = page.locator('#speech-bubble')
    page.evaluate("document.querySelector('#btn-minimize-bubble').click()")
    for cancel in (True, False):
        assert orb.is_visible() and not bubble.is_visible()
        page.evaluate("window.dispatchEvent(new Event('duck-start-ocr-snip'))")
        assert page.locator('#ocr-snip-overlay').is_visible() and not orb.is_visible()
        if cancel:
            page.locator('#btn-ocr-snip-cancel').click(timeout=5000)
        else:
            page.mouse.click(360, 310)
            page.wait_for_function("window.ocrScans === 1", timeout=5000)
        assert orb.is_visible() and not bubble.is_visible()
    assert page.locator('#btn-rl-skyduck').count() == 1
    assert not page.evaluate('Boolean(window.skyDuckLaunches)')
    if not page.locator('#companion-dock.is-expanded').count():
        orb.evaluate("button => button.click()")
    sky = page.locator('#companion-dock-right > #dock-btn-rocket-sim + #dock-btn-skyduck')
    sky.wait_for(state='visible', timeout=5000)
    assert sky.get_attribute('aria-label').startswith('SkyDuck')
    assert sky.locator("svg").inner_html() == page.locator("#dock-btn-head-avatar svg").inner_html()
    if os.environ.get("DOCK_SCREENSHOT"):
        page.locator('#companion-dock').screenshot(path=os.environ["DOCK_SCREENSHOT"], animations="disabled")
    sky.click(timeout=5000)
    page.wait_for_function("window.skyDuckLaunches === 1 && !document.querySelector('#dock-btn-skyduck').disabled", timeout=5000)
    page.evaluate("document.querySelector('#btn-rl-skyduck').click()")
    page.wait_for_function("window.skyDuckLaunches === 2 && !document.querySelector('#btn-rl-skyduck').disabled", timeout=5000)
    assert page.locator('#btn-act-air-swim').text_content() == 'Bay chậm tự động'
    page.evaluate("document.querySelector('#btn-act-air-swim').click()")
    page.wait_for_function("document.querySelector('#btn-act-air-swim').textContent === 'Hạ cánh'", timeout=5000)
    page.evaluate("document.querySelector('#btn-act-air-swim').click()")
    page.wait_for_function("document.querySelector('#btn-act-air-swim').textContent === 'Bay chậm tự động'", timeout=5000)
    wind = page.locator('#btn-fx-vis-wind')
    assert wind.count() == 1
    for enabled in (False, True):
        wind.evaluate("el => el.click()")
        assert wind.get_attribute('aria-pressed') == str(enabled).lower()
        assert page.evaluate("localStorage.getItem('mate_vis_wind_streams')") == ('1' if enabled else '0')
        assert wind.locator('.fx-vis-state').text_content() == ('BẬT' if enabled else 'TẮT')
        if page.locator('#cf-wind-live-badge').count():
            expected = 'Lực gió 25%' if enabled else 'Đã tắt lực gió'
            assert expected in page.locator('#cf-wind-live-badge').text_content()
    # Trigger a real threshold check in the compact chat without accessing host telemetry.
    notice = bubble.locator('.resource-notice')
    draft = page.locator('#bubble-input')
    for both in (False, True):
        page.evaluate("""both => {
            window.testHardware = {cpu_name:'CPU', gpu_name:'GPU', cpu_load_pct:both ? 100 : 2,
              ram_used_gb:15, ram_total_gb:16, ram_used_pct:93.75, disk_free_gb:24, disk_total_gb:128};
            document.body.classList.toggle('app-theme-dark', !both);
            document.body.classList.toggle('app-theme-light', both);
            const draft = document.querySelector('#bubble-input');
            draft.value = both ? 'Tin đang soạn' : '';
            draft.dispatchEvent(new Event('input'));
            const limit = document.querySelector('#input-alert-ram');
            limit.value = '15';
            limit.dispatchEvent(new Event('change'));
        }""", both)
        notice.wait_for(state='visible', timeout=5000)
        assert notice.locator('div').count() == (2 if both else 1)
        assert '15.0 GB' in notice.inner_text() and 'Ngưỡng 15 GB' in notice.inner_text()
        assert 'Cảnh báo tài nguyên' not in page.locator('#bubble-content').inner_text()
        assert draft.input_value() == ('Tin đang soạn' if both else '')
        assert bubble.evaluate("""el => {
            const card = el.querySelector('.bubble-dialogue-card');
            const actions = el.querySelector('#suggestion-actions');
            const buttons = el.querySelector('#btn-sug-accept').getBoundingClientRect();
            return card.scrollHeight <= card.clientHeight + 1 && actions.scrollWidth <= actions.clientWidth + 1 &&
              el.querySelector('.resource-notice').getBoundingClientRect().bottom <= buttons.top &&
              buttons.bottom <= el.querySelector('.bubble-input-row').getBoundingClientRect().top;
        }""")
        if os.environ.get('NOTICE_SCREENSHOT'):
            bubble.screenshot(path=os.environ['NOTICE_SCREENSHOT'] + ('-both.png' if both else '-ram.png'), animations='disabled', timeout=5000)
        page.locator('#btn-sug-accept' if both else '#btn-sug-dismiss').click(timeout=5000)
        assert not notice.count() and not page.locator('#suggestion-actions').is_visible()
        assert draft.input_value() == ('Tin đang soạn' if both else '')
    assert page.locator('#card-alerts').is_visible()
    browser.close()
print(json.dumps({"fatal_errs": fatal_errs, "info": info}))
`;
  const { stdout } = await execFileAsync(pyBin, ['-c', pyProbe, `http://127.0.0.1:${port}/`], {
    encoding: 'utf8',
  });
  const rawOut = (stdout || '').trim();
  const parsed = JSON.parse(rawOut);
  assert.equal(
    parsed.fatal_errs.length,
    0,
    `Fatal runtime errors in dist/: ${parsed.fatal_errs.join(' | ')}`
  );
  assert.ok(parsed.info.canvasCount >= 1, `Expected >= 1 WebGL canvas, got ${parsed.info.canvasCount}`);
  assert.ok(
    parsed.info.canvasW > 0 && parsed.info.canvasH > 0,
    `Expected non-zero canvas size, got ${parsed.info.canvasW}x${parsed.info.canvasH}`
  );
  assert.ok(parsed.info.uiChildren >= 5, `Expected >= 5 UI roots, got ${parsed.info.uiChildren}`);
  console.log(
    `[PASS] #5 Headless Chromium dist/ boot OK (canvas=${parsed.info.canvasCount} @ ${parsed.info.canvasW}x${parsed.info.canvasH}, uiChildren=${parsed.info.uiChildren}, fatalErrors=0)`
  );
  const chat = parsed.info.chat;
  assert.ok(chat.streamed && chat.retained && chat.complete && !chat.stale, JSON.stringify(chat));
  console.log(`[PASS] #6 Workspace stream, block reuse and final 4000-character DOM update (${chat.domMs.toFixed(1)} ms)`);
  console.log('[PASS] #7 Skill editor, MCP source filter, return and Escape');
  console.log('[PASS] #8 Local weekday answer and Copy log, 0 model calls, handler ms:', parsed.info.clock_ms);
  console.log('[PASS] #9 OCR cancellation and scan restore the launcher with compact chat closed');
  console.log('[PASS] #10 SkyDuck beside rocket, both launch buttons, desktop flight and wind toggle');
  console.log('[PASS] #11 RAM and CPU alert layout, draft preservation, dismiss and details');
  console.log('\n=== DIST RELEASE GATE: 11/11 PASSED ===');
} finally {
  server.close();
}
