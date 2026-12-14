import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const tscBin = path.join(projectRoot, 'node_modules', 'typescript', 'bin', 'tsc');
const qualityGateSrc = path.join(projectRoot, 'src', 'backend', 'liveWebQualityGate.ts');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'duck-lw-test-'));

function makeAppHtml({
  title,
  body,
  script,
  style = '.box{padding:12px;background:var(--dui-surface);}',
}) {
  const pad = '<!-- ' + 'x'.repeat(800) + ' -->';
  return `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><title>${title}</title><style>${style}</style></head>
<body>
  <div class="dui-shell">${body}</div>
  ${pad}
  <script>
    ${script}
  </script>
</body>
</html>`;
}

function extractHtmlBlockFromReply(raw) {
  const txt = (raw || '').trim();
  if (!txt) return '';
  const fenced =
    txt.match(/```(?:html|htm)?\s*\r?\n?([\s\S]*?)```/i) ||
    txt.match(/```(?:html|htm)?\s*\r?\n?([\s\S]+)$/i);
  let candidate = (fenced?.[1] || txt).trim();
  const doctypeIdx = candidate.search(/<!doctype\s+html/i);
  const htmlStartIdx = doctypeIdx >= 0 ? doctypeIdx : candidate.search(/<html[\s>]/i);
  if (htmlStartIdx >= 0) candidate = candidate.slice(htmlStartIdx);
  const htmlEndMatch = candidate.match(/[\s\S]*<\/html>/i);
  if (htmlEndMatch) candidate = htmlEndMatch[0].trim();
  else candidate = candidate.replace(/```+\s*$/, '').trim();
  const low = candidate.toLowerCase();
  if (low.includes('<!doctype') || (low.includes('<html') && low.includes('</html>'))) return candidate;
  if (low.includes('<style') && low.includes('<body') && low.includes('<script')) return candidate;
  return '';
}

try {
  execFileSync(
    process.execPath,
    [
      tscBin,
      qualityGateSrc,
      '--outDir',
      tmpDir,
      '--target',
      'ES2022',
      '--module',
      'commonjs',
      '--esModuleInterop',
      '--skipLibCheck',
    ],
    { cwd: tmpDir, stdio: 'pipe' }
  );

  const qgPath = path.join(tmpDir, 'liveWebQualityGate.js');
  const qg = await import(pathToFileURL(qgPath).href);
  const {
    validateGeneratedWebAppHtml,
    sanitizeGeneratedWebAppHtml,
    injectDuckAppRuntimeShim,
    stripDuckRuntimeShim,
    parseSearchReplaceBlocks,
    applySearchReplaceBlocks,
    selectDuckUiLayoutTemplate,
    buildSmartRefineContext,
    buildTargetedErrorPatchContext,
    extractAppDependencies,
    buildSmokeTestHarnessScript,
    smokeTestWebAppInHiddenIframe,
    formatLiveWebTelemetrySummary,
  } = qg;

  const results = [];
  const runCase = (id, name, fn) => {
    try {
      fn();
      results.push({ id, name, ok: true });
      console.log(`[PASS] #${id} ${name}`);
    } catch (err) {
      results.push({ id, name, ok: false, err: err?.message || String(err) });
      console.error(`[FAIL] #${id} ${name}: ${err?.message || String(err)}`);
    }
  };

  runCase(1, 'VisionTrainer AI: strip leaked TITLE/ACCENT + catch missing onclick + truncation', () => {
    const rawReply = `TITLE: VisionTrainer AI SUMMARY: Train anh ACCENT: #8b5cf6 \`\`\`html<!DOCTYPE html><html lang="vi"><head><style>.a{color:#fff}</style></head><body><button onclick="triggerImportDataset()">Import</button>${'a'.repeat(1000)}<script>function init(){`;
    const extracted = extractHtmlBlockFromReply(rawReply);
    assert.ok(extracted.startsWith('<!DOCTYPE html>'));
    assert.ok(!extracted.includes('TITLE:'));
    const check = validateGeneratedWebAppHtml(extracted, ['mcp_computer_vision__train_model']);
    assert.equal(check.ok, false);
    assert.ok(check.issues.some((i) => i.includes('cắt cụt')));
  });

  runCase(2, 'VisionTrainer AI: clean MCP computer_vision app passes quality gate', () => {
    const html = makeAppHtml({
      title: 'VisionTrainer AI',
      body: '<button id="btn-imp" onclick="triggerImportDataset()">Import</button><div id="out"></div>',
      script: `
        async function triggerImportDataset() {
          const res = await window.DuckTools.callMcp('computer_vision', 'cv_dataset_inspect', {});
          document.getElementById('out').textContent = JSON.stringify(res.data || {});
        }
        window.triggerImportDataset = triggerImportDataset;
      `,
    });
    const check = validateGeneratedWebAppHtml(html, ['mcp_computer_vision__cv_dataset_inspect']);
    assert.equal(check.ok, true, check.issues.join('; '));
  });

  runCase(3, 'Crypto Dashboard: injectDuckAppRuntimeShim is idempotent', () => {
    const html = makeAppHtml({
      title: 'Crypto Tracker',
      body: '<button id="b" onclick="refreshPrice()">Refresh</button>',
      script: `async function refreshPrice(){ await window.DuckTools.callMcp('data_analytics','get_stats',{}); }`,
    });
    const once = injectDuckAppRuntimeShim(html, 'app_crypto', '#38bdf8');
    const twice = injectDuckAppRuntimeShim(once, 'app_crypto', '#38bdf8');
    const shimMatches = twice.match(/data-duck-runtime="1"/g) || [];
    assert.equal(shimMatches.length, 1);
    assert.ok(stripDuckRuntimeShim(twice).includes('refreshPrice'));
  });

  runCase(4, 'SysMon Live: exact SEARCH/REPLACE patch parses and applies', () => {
    const html = makeAppHtml({
      title: 'SysMon',
      body: '<button id="r">Reload</button>',
      script: `document.getElementById('r').addEventListener('click', () => console.log('v1'));`,
    });
    const patchText = `<<<<<<< SEARCH\nconsole.log('v1')\n=======\nwindow.DuckTools.callMcp('pc', 'system_stats', {})\n>>>>>>> REPLACE`;
    const blocks = parseSearchReplaceBlocks(patchText);
    assert.equal(blocks.length, 1);
    const applied = applySearchReplaceBlocks(html, blocks);
    assert.equal(applied.ok, true);
    assert.ok(applied.html.includes("callMcp('pc', 'system_stats'"));
  });

  runCase(5, 'Security Audit: catches missing inline onclick handler ReferenceError', () => {
    const html = makeAppHtml({
      title: 'SecAudit',
      body: '<button onclick="runPortScan()">Scan</button>',
      script: `document.addEventListener('DOMContentLoaded', () => { const x = 1; });`,
    });
    const check = validateGeneratedWebAppHtml(html, []);
    assert.equal(check.ok, false);
    assert.ok(check.issues.some((i) => i.includes('runPortScan')));
  });

  runCase(6, 'CSV Data Analyzer: extracts cleanly when closing fence is missing', () => {
    const html = makeAppHtml({
      title: 'CSV Studio',
      body: '<button id="go">Go</button>',
      script: `document.getElementById('go').addEventListener('click', () => window.DuckTools.callMcp('data_analytics', 'describe_csv', {}));`,
    });
    const rawUnclosed = `TITLE: CSV Studio\nSUMMARY: Phan tich CSV\nACCENT: #10b981\n\`\`\`html\n${html}`;
    const extracted = extractHtmlBlockFromReply(rawUnclosed);
    assert.ok(extracted.startsWith('<!DOCTYPE html>') && extracted.endsWith('</html>'));
    assert.equal(validateGeneratedWebAppHtml(extracted, ['mcp_data_analytics__describe_csv']).ok, true);
  });

  runCase(7, 'Pomodoro Timer: blocks alert/emoji and sanitizeGeneratedWebAppHtml upgrades alert + strips emoji', () => {
    const sampleEmoji = String.fromCodePoint(0x1f680);
    const html = makeAppHtml({
      title: 'Pomodoro',
      body: `<button id="s">Start ${sampleEmoji}</button>`,
      script: `document.getElementById('s').addEventListener('click', () => alert('Done'));`,
    });
    const check = validateGeneratedWebAppHtml(html, []);
    assert.equal(check.ok, false);
    assert.ok(check.issues.some((i) => i.includes('emoji')));
    assert.ok(check.issues.some((i) => i.includes('alert')));
    const sanitized = sanitizeGeneratedWebAppHtml(html);
    assert.ok(!sanitized.includes(sampleEmoji));
    assert.ok(sanitized.includes("window.DuckUI.toast(String('Done'), 'info')"));
  });

  runCase(8, 'English Flashcards: catches ${DuckUI.icon(...)} leaked into static HTML', () => {
    const html = makeAppHtml({
      title: 'Flashcards',
      body: '<button id="f">${DuckUI.icon("book")} Flip</button>',
      script: `document.getElementById('f').addEventListener('click', () => window.DuckTools.ai('translate'));`,
    });
    const check = validateGeneratedWebAppHtml(html, []);
    assert.equal(check.ok, false);
    assert.ok(check.issues.some((i) => i.includes('${DuckUI')));
  });

  runCase(9, 'Weather Forecast: catches white background override on .dui-card', () => {
    const html = makeAppHtml({
      title: 'Weather',
      style: '.dui-card { background: #ffffff; color: #fff; }',
      body: '<div class="dui-card"><button id="w">Load</button></div>',
      script: `document.getElementById('w').addEventListener('click', () => window.DuckSkills.fetchJson('https://example.com'));`,
    });
    const check = validateGeneratedWebAppHtml(html, []);
    assert.equal(check.ok, false);
    assert.ok(check.issues.some((i) => i.includes('nền trắng')));
  });

  runCase(10, 'Web Dev Playground: catches JS syntax error in inline <script>', () => {
    const html = makeAppHtml({
      title: 'WebDev',
      body: '<button id="p">Run</button>',
      script: `document.getElementById('p').addEventListener('click', () => { const a = [1, 2; });`,
    });
    const check = validateGeneratedWebAppHtml(html, []);
    assert.equal(check.ok, false);
    assert.ok(check.issues.some((i) => i.includes('Lỗi cú pháp JavaScript')));
  });

  runCase(11, 'Gói B1: selectDuckUiLayoutTemplate maps all 5 domain blueprints', () => {
    assert.equal(selectDuckUiLayoutTemplate('train anh phan loai vision').id, 'vision_ai_lab');
    assert.equal(selectDuckUiLayoutTemplate('check bao mat web domain ssl').id, 'security_system_audit');
    assert.equal(selectDuckUiLayoutTemplate('phan tich csv doanh thu').id, 'data_csv_studio');
    assert.equal(selectDuckUiLayoutTemplate('quan ly cong viec kanban').id, 'kanban_productivity');
    assert.equal(selectDuckUiLayoutTemplate('thoi tiet ha noi realtime').id, 'realtime_dashboard');
  });

  runCase(12, 'Gói B2: 4-marker SEARCH/REPLACE & Tier 3 whitespace-collapsed matcher', () => {
    const blocks = parseSearchReplaceBlocks(
      '<<<< SEARCH block-1\nfunction calcTotal() {\n  return   10;\n}\n====\nfunction calcTotal() {\n  return 42;\n}\n>>>> REPLACE'
    );
    assert.equal(blocks.length, 1);
    const res = applySearchReplaceBlocks(
      '<html>\nfunction   calcTotal()   {\n\n  return 10;\n}\n</html>',
      blocks
    );
    assert.equal(res.ok, true);
    assert.equal(res.applied, 1);
    assert.ok(res.html.includes('return 42;'));
  });

  runCase(13, 'Gói A3: buildTargetedErrorPatchContext slices ±45 lines on large HTML', () => {
    const filler = Array.from({ length: 160 }, (_, i) => `const _line_${i + 1} = "${'x'.repeat(60)}";`).join('\n');
    const longHtml = `<!DOCTYPE html><html><body><button onclick="missingFn()">Run</button><script>\nfunction initApp() {}\n${filler}\nmissingFn();\n</script></body></html>`;
    assert.ok(longHtml.length > 7500);
    const ctx = buildTargetedErrorPatchContext(longHtml, 'Dòng 164: Uncaught ReferenceError: missingFn is not defined', 45);
    assert.ok(ctx.includes('Cửa sổ ±45 dòng'));
    assert.ok(ctx.includes('function initApp'));
    assert.ok(ctx.includes('missingFn();'));
    assert.ok(ctx.length < longHtml.length * 0.75);
  });

  runCase(14, 'Gói D: extractAppDependencies, fullJson trace shim & smokeTest MCP probe/blank guard', () => {
    const sample = `<!DOCTYPE html><html><head></head><body><script>
      async function load() {
        await window.DuckAppDB.load({});
        await window.DuckTools.callMcp('security_net', 'dns_lookup', { domain: 'example.com' });
        await window.DuckSkills.run('vn_finance_client__get_vcb_exchange_rates', {});
        await window.DuckTools.ai('hello');
      }
    </script></body></html>`;
    const deps = extractAppDependencies(sample);
    assert.deepEqual(deps.mcpTools, ['security_net/dns_lookup']);
    assert.deepEqual(deps.skills, ['vn_finance_client__get_vcb_exchange_rates']);
    assert.equal(deps.usesAi, true);
    assert.equal(deps.usesDb, true);

    const shimmed = injectDuckAppRuntimeShim(sample, 'dep_test');
    assert.ok(shimmed.includes('duck-live-app-api-log'));
    assert.ok(shimmed.includes('argsJson'));
    assert.ok(shimmed.includes('fullJson'));
    assert.ok(shimmed.includes("emitApiTrace('SKILL'"));
    assert.ok(shimmed.includes("emitApiTrace('MCP'"));
    assert.ok(shimmed.includes("emitApiTrace('HTTP', method"));
    assert.ok(shimmed.includes("emitApiTrace('HTTP', 'GET ' + shortJsonUrl"));

    const smokeFnSrc = smokeTestWebAppInHiddenIframe.toString();
    assert.ok(smokeFnSrc.includes('buildSmokeTestHarnessScript'));
  });

  runCase(15, 'All injected <script> blocks (DuckUI v6 + DuckRuntime v5 Character/Jobs/Files/Picker + SmokeHarness) parse cleanly', () => {
    const sample = '<!DOCTYPE html><html><head></head><body><div id="app"></div><script>window.x=1;</script></body></html>';
    const shimmed = injectDuckAppRuntimeShim(sample, 'syntax_check');
    assert.ok(shimmed.includes('data-duck-ui-ver="6"'));
    assert.ok(shimmed.includes('data-duck-runtime-ver="5"'));
    assert.ok(shimmed.includes('interactiveTable'));
    assert.ok(shimmed.includes('statStrip'));
    assert.ok(shimmed.includes('window.DuckAppStore'));
    assert.ok(shimmed.includes('window.DuckAppJobs'));
    assert.ok(shimmed.includes('window.DuckCharacter'));
    assert.ok(shimmed.includes('window.DuckPet'));
    assert.ok(shimmed.includes('pickFiles'));
    assert.ok(shimmed.includes('duck-toggle-element-picker'));
    assert.ok(shimmed.includes('X-Duck-App-Token'));
    assert.ok(shimmed.includes('X-Duck-App-Id'));
    const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    let count = 0;
    while ((m = scriptRegex.exec(shimmed)) !== null) {
      new Function(m[1]);
      count += 1;
    }
    assert.ok(count >= 3, `Expected >= 3 scripts, found ${count}`);

    const harnessHtml = buildSmokeTestHarnessScript('tok_1', '{}', '[]');
    assert.ok(harnessHtml.includes('findProbe(fullKey)'));
    assert.ok(harnessHtml.includes('Trang web bị trắng'));
    assert.ok(harnessHtml.includes('Auto-Click Smoke Error'));
    const hm = harnessHtml.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i);
    assert.ok(hm && hm[1]);
    new Function(hm[1]);
  });

  runCase(16, 'Priority 3: catches hardcoded parseFallback* mock functions & formats Pass 1/2/3 telemetry', () => {
    const htmlWithFallback = makeAppHtml({
      title: 'SecAudit',
      body: '<button id="scan">Scan</button>',
      script: `
        function parseFallbackHeaders(data) {
          return { score: "B", missing_headers: ["HSTS"] };
        }
        document.getElementById('scan').addEventListener('click', () => parseFallbackHeaders({}));
      `,
    });
    const check = validateGeneratedWebAppHtml(htmlWithFallback, []);
    assert.equal(check.ok, false);
    assert.ok(check.issues.some((i) => i.includes('fallback/mock/dummy')));

    const summary = formatLiveWebTelemetrySummary({
      totalBuilds: 4,
      pass1Parsed: 4,
      pass2CoreOk: 4,
      pass3Patched: 3,
      pass3FullFallback: 1,
      pass3KeptCore: 0,
      smokePassed: 4,
      byTemplate: { security_system_audit: 2 },
      lastUpdated: Date.now(),
    });
    assert.ok(summary.includes('Core OK 100%'));
    assert.ok(summary.includes('Pass 3 Pro: 100% (3 patch, 1 full)'));
  });

  runCase(17, 'Smart Refine Context Slicing preserves bottom <script> functions & matched sections on >25KB HTML', () => {
    const filler = '<div class="row">' + 'data-row-padding-item '.repeat(60) + '</div>\n';
    const bigHtml =
      '<!DOCTYPE html><html><head><title>BigApp</title></head><body>\n' +
      '<div id="kpi-header">Header</div>\n' +
      filler.repeat(24) +
      '<section id="export-csv-panel"><button onclick="runCsvExportNow()">Export CSV</button></section>\n' +
      '<script>\n' +
      'async function loadLiveOrders(page) { return page; }\n' +
      'function runCsvExportNow() { return true; }\n' +
      'initApp();\n' +
      '</script></body></html>';
    assert.ok(bigHtml.length > 26000, `Expected > 26000 chars, got ${bigHtml.length}`);
    const sliced = buildSmartRefineContext(bigHtml, 'Sửa nút export-csv-panel và hàm runCsvExportNow', 12000);
    assert.ok(sliced.includes('SMART REFINE CONTEXT'));
    assert.ok(sliced.includes('export-csv-panel'));
    assert.ok(sliced.includes('function runCsvExportNow()'));
    assert.ok(sliced.includes('async function loadLiveOrders(page)'));
    assert.ok(sliced.length <= 13500);
  });

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n=== LIVE WEB REGRESSION SUITE: ${passed}/${results.length} PASSED ===`);
  if (passed !== results.length) {
    process.exitCode = 1;
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
