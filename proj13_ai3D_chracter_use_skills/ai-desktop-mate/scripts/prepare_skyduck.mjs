import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

if (process.platform === 'win32') {
  const app = fileURLToPath(new URL('../', import.meta.url));
  // Only stage the native programs and the two customized WebViews.
  const project = resolve(app, '../../proj16_skyDuck/rust');
  const files = ['skyduck_rs.exe', 'WebView2Loader.dll'];
  let skySource = process.env.SKYDUCK_RELEASE_DIR || join(project, 'target', 'release');
  if (!process.env.SKYDUCK_RELEASE_DIR && existsSync(join(project, 'Cargo.toml'))) {
    const inputs = ['Cargo.toml', 'Cargo.lock', ...['src', 'ui'].flatMap(dir =>
      readdirSync(join(project, dir), { recursive: true }).map(name => join(dir, name)))];
    if (files.some(name => !existsSync(join(skySource, name))) ||
        inputs.some(name => statSync(join(project, name)).mtimeMs > statSync(join(skySource, files[0])).mtimeMs)) {
      const target = join(app, 'src-tauri', 'target', 'skyduck-build');
      execFileSync('cargo', ['build', '--release', '--locked', '--target-dir', target],
        { cwd: project, stdio: 'inherit' });
      skySource = join(target, 'release');
    }
  }
  const skyDest = join(app, 'src-tauri', 'resources', 'skyduck');
  mkdirSync(skyDest, { recursive: true });
  for (const file of files) {
    const source = join(skySource, file);
    if (!existsSync(source)) throw new Error('Build SkyDuck or set SKYDUCK_RELEASE_DIR. Missing ' + source);
    copyFileSync(source, join(skyDest, file));
  }
  // Stage MSVC runtime DLLs beside skyduck_rs.exe so fresh Windows machines without VC++ Redist still launch SkyDuck cleanly
  const sys32 = join(process.env.SystemRoot || 'C:\\Windows', 'System32');
  const pyEmbed = join(app, 'src-tauri', 'resources', 'python_embed');
  for (const dll of ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll']) {
    const src = [join(sys32, dll), join(pyEmbed, dll)].find(p => existsSync(p));
    if (src) copyFileSync(src, join(skyDest, dll));
  }

  // SkyDuck supports ui/*.html relative to its working directory. Keep its
  // existing command/approval handlers. The local CAD rig falls back to sprites.
  const sourceUi = process.env.SKYDUCK_UI_DIR || join(project, 'ui');
  const extras = join(app, 'scripts', 'skyduck');
  const css = readFileSync(join(extras, 'companion.css'), 'utf8');
  const styles = css.replace(
    /__DUCK_(expressions|speech)__/g,
    (_, name) => 'data:image/png;base64,' + readFileSync(join(extras, 'duck-' + name + '.png')).toString('base64')
  );
  // Keep the WebView2 NavigateToString payload small and completely offline.
  const bundle = await build({
    configFile: false, logLevel: 'error',
    build: {
      write: false, target: 'es2022', minify: true,
      lib: { entry: join(extras, 'portrait.js'), name: 'SkyDuckPortrait', formats: ['iife'] },
    },
  });
  const code = bundle[0].output[0].code.replace('__HEAD_DATA__',
    readFileSync(join(extras, 'head.json.gz')).toString('base64'));
  const runtime = gzipSync(code).toString('base64');
  const behavior = readFileSync(join(extras, 'companion.js'), 'utf8');
  const loadPortrait = `
    window.addEventListener('skyduck:activate', () => {
    if ('DecompressionStream' in window) {
      const bytes = Uint8Array.from(atob('${runtime}'), c => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      new Response(stream).text().then(source => {
        const script = document.createElement('script');
        script.textContent = source;
        document.body.append(script);
        script.remove();
      });
    }
    }, { once: true });`;
  const face = '<span class="duck-face" aria-hidden="true"></span>';
  const icon = paths => '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  const monitor = icon('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4M8 9h8m-8 3h5"/>');
  const steps = icon('<circle cx="6" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 6h8a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h8"/>');
  mkdirSync(join(skyDest, 'ui'), { recursive: true });
  for (const name of ['index.html', 'dialog.html']) {
    let html = readFileSync(join(sourceUi, name), 'utf8');
    if (name === 'index.html') {
      html = html.replaceAll('skyDuck', 'SkyDuck')
        .replace(/<span class="orb"[^>]*>.*?<\/span>/s, '<span class="task-dot" aria-hidden="true"></span>')
        .replace('</body>', '<button hidden id="duckSupport" type="button" aria-label="Mở hội thoại SkyDuck">' + face + '</button></body>');
    } else {
      html = html.replace('<span>skyDuck</span>', '<span>SkyDuck</span>')
        .replace(/<div class="empty-hint" id="emptyHint">.*?<\/div>/s, `
          <div class="empty-hint" id="emptyHint">
            <strong>Mình có thể giúp gì?</strong>
            <div class="duck-suggestions">
              <button type="button" data-draft="ask">${monitor}Giải thích màn hình</button>
              <button type="button" data-draft="guide">${steps}Hướng dẫn từng bước</button>
            </div>
          </div>`);
    }
    const pill = name === 'index.html';
    if ((pill && (!html.includes(face) || !html.includes('class="task-dot"'))) || !html.includes('</head>') || !html.includes('</body>') ||
        (name === 'dialog.html' && !html.includes('data-draft="guide"'))) {
      throw new Error('Incompatible SkyDuck UI template: ' + name);
    }
    const style = pill ? styles : css.replace(/__DUCK_(expressions|speech)__/g, '');
    html = html.replace('</head>', () => '<style>' + style + '</style></head>')
      .replace('</body>', () => '<script>' + (pill ? loadPortrait : '') + behavior + '</script></body>');
    if (html.length * 2 >= 2 * 1024 * 1024) throw new Error('SkyDuck WebView2 template too large: ' + name);
    writeFileSync(join(skyDest, 'ui', name), html);
  }
}
