import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { unzipSync } from 'fflate';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const core = resolve(app, '../physics_core_3d');
const model = join(core, 'character_microduck');
const xml = readFileSync(join(model, 'robot_groundcontact.xml'), 'utf8');
const config = readFileSync(join(model, 'config.toml'), 'utf8');
if (!config.includes('character_microduck/robot_groundcontact.xml')) {
  throw new Error('Unexpected MicroDuck model path in config.toml');
}
const meshes = [...xml.matchAll(/<mesh\b[^>]*\bfile="([^"]+)"/g)].map(m => m[1]);
if (!meshes.length) throw new Error('No meshes in MicroDuck XML');
for (const mesh of meshes) {
  if (!existsSync(join(model, 'assets', mesh))) throw new Error('Missing MicroDuck mesh ' + mesh);
}

const dest = join(app, 'src-tauri', 'resources', 'physics_core_3d');
mkdirSync(dest, { recursive: true });
if (process.platform === 'win32') {
  // wgpu loads DXC dynamically, so ordinary PE import scans cannot see these DLLs.
  const pkg = 'microsoft.direct3d.dxc.1.8.2505.32.nupkg';
  const cache = join(app, 'src-tauri', 'target', pkg);
  mkdirSync(dirname(cache), { recursive: true });
  const bytes = existsSync(cache) ? readFileSync(cache) : execFileSync('curl.exe', [
    '-fsSL', '--retry', '2', '--max-time', '150',
    'https://api.nuget.org/v3-flatcontainer/microsoft.direct3d.dxc/1.8.2505.32/' + pkg,
  ], { maxBuffer: 96 * 1024 * 1024 });
  if (createHash('sha256').update(bytes).digest('hex') !==
      'c6e82b70c14552f1dd58e4a79c93eeab1567eeb0a9ee63a51564c410429bce3e') {
    throw new Error('Microsoft DXC package checksum mismatch: ' + cache);
  }
  if (!existsSync(cache)) writeFileSync(cache, bytes);
  const files = ['build/native/bin/x64/dxil.dll', 'build/native/bin/x64/dxcompiler.dll',
    'LICENSE-MS.txt', 'LICENSE-LLVM.txt', 'LICENCE-MIT.txt', 'distributable_files.txt'];
  const entries = unzipSync(bytes, { filter: ({ name }) => files.includes(name) });
  for (const name of files) {
    if (!entries[name]?.length) throw new Error('Missing Microsoft DXC component: ' + name);
    writeFileSync(join(dest, name.split('/').pop()), entries[name]);
  }
  // Stage MSVC CRT & D3D shader compiler DLLs so fresh Windows PCs without VC++ Redist can open multi_physics_core.exe!
  const sys32 = join(process.env.SystemRoot || 'C:\\Windows', 'System32');
  const pyEmbed = join(app, 'src-tauri', 'resources', 'python_embed');
  for (const dll of ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll', 'd3dcompiler_47.dll']) {
    const src = [join(sys32, dll), join(pyEmbed, dll)].find(p => existsSync(p));
    if (src) copyFileSync(src, join(dest, dll));
  }
}
const binary = 'multi_physics_core' + (process.platform === 'win32' ? '.exe' : '');
const target = join(core, 'target');
execFileSync('cargo', ['build', '--locked', '--release', '--bin', 'multi_physics_core',
  '--target-dir', target], { cwd: core, stdio: 'inherit' });
const out = join(dest, binary);
copyFileSync(join(target, 'release', binary), out);
if (process.platform === 'linux') {
  chmodSync(out, 0o755);
  const libs = execFileSync('ldd', [out], { encoding: 'utf8' });
  if (libs.includes('not found')) throw new Error(libs);
}
console.log('[BUILD] Staged ' + binary + ' and verified ' + meshes.length + ' MicroDuck mesh references');
