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
import json, sys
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
        fatal_errs.append(msg)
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
        const dock = document.getElementById('duck-companion-dock');
        return {
            canvasCount: document.querySelectorAll('canvas').length,
            canvasW: r ? Math.round(r.width) : 0,
            canvasH: r ? Math.round(r.height) : 0,
            uiChildren: document.getElementById('app-ui')?.children.length || 0,
            dockPositioned: Boolean(dock && dock.style.left),
        };
    }""")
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
  console.log('\n=== DIST RELEASE GATE: 5/5 PASSED ===');
} finally {
  server.close();
}
