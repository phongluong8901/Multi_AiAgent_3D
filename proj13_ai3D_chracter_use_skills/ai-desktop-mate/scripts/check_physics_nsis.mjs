import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const release = fileURLToPath(new URL('../src-tauri/target/release/', import.meta.url));
const manifest = join(release, 'nsis', 'x64', 'installer.nsi');
const nsis = readFileSync(manifest, 'utf8');
const entries = new Map();
for (const match of nsis.matchAll(/^\s*File (?:\/a )?"\/oname=([^"]+)" "([^"]+)"/gmi)) {
  entries.set(match[1].replaceAll('\\', '/'), match[2]);
}
function included(name) {
  const src = entries.get(name);
  assert.ok(src && existsSync(src) && statSync(src).size, 'Missing from Windows installer: ' + name);
  return src;
}
included('WebView2Loader.dll');
const skyduck = readFileSync(included('skyduck/skyduck_rs.exe'));
assert.ok(skyduck.includes('window.skyduckGaze') && skyduck.includes('companion_visible'),
  'Rebuild SkyDuck with the detachable companion window');
included('skyduck/WebView2Loader.dll');
for (const html of ['index', 'dialog']) {
  const ui = readFileSync(included('skyduck/ui/' + html + '.html'), 'utf8');
  if (html === 'index') {
    assert.ok(ui.includes('id="duckSupport"') && ui.includes('companion_visible') && ui.includes('data:image/png;base64,'));
  } else {
    assert.ok(ui.includes('data-draft="guide"') && !ui.includes('id="duckSupport"'));
  }
}
const core = 'physics_core_3d/';
for (const file of ['multi_physics_core.exe', 'dxil.dll', 'dxcompiler.dll', 'LICENSE-MS.txt']) {
  included(core + file);
}
const cad = core + 'character_microduck/';
included(cad + 'config.toml');
const xml = readFileSync(included(cad + 'robot_groundcontact.xml'), 'utf8');
const meshes = [...xml.matchAll(/<mesh\b[^>]*\bfile="([^"]+)"/g)];
assert.ok(meshes.length);
for (const mesh of meshes) included(cad + 'assets/' + mesh[1]);
const dir = join(release, 'bundle', 'nsis');
const installer = readdirSync(dir).find(f => f.endsWith('_x64-setup.exe') &&
  statSync(join(dir, f)).mtimeMs >= statSync(manifest).mtimeMs);
assert.ok(installer, 'Expected a freshly built Windows x64 installer');
console.log('[PASS] ' + installer + ' includes SkyDuck, WebView2 loader, DirectX, simulator and ' + meshes.length + ' CAD meshes');
