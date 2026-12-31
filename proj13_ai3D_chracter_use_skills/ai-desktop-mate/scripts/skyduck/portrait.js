import {
  ACESFilmicToneMapping, DirectionalLight, HemisphereLight, ObjectLoader,
  PerspectiveCamera, Scene, WebGLRenderer,
} from 'three';

// Decimated copy of MicroDuck's CAD rig, including the original jaw and lens pivots.
async function mount() {
  const { face, gaze } = window.skyduckPortrait;
  const bytes = Uint8Array.from(atob('__HEAD_DATA__'), c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const { rig, model, distance } = await new Response(stream).json();
  const root = new ObjectLoader().parse(model);
  root.traverse(part => {
    if (part.isMesh && !part.geometry.attributes.normal) part.geometry.computeVertexNormals();
  });
  const part = name => root.getObjectByProperty('uuid', rig[name]);
  const jaw = part('jawPivot');
  const iris = part('irisGroup');
  const upper = part('eyelidUpper');
  const lower = part('eyelidLower');
  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 1, 800);
  camera.position.set(0, 4, distance);
  camera.lookAt(0, 0, 0);
  scene.add(root, new HemisphereLight(0xf8fafc, 0x334155, 1.15));
  for (const [color, power, x, y, z] of [
    [0xffffff, 1.5, 60, 90, 120], [0x93c5fd, .72, -75, 45, -60], [0xfef3c7, .42, -50, -35, 85],
  ]) {
    const light = new DirectionalLight(color, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setSize(160, 160, false);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const canvas = renderer.domElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const container = face.closest('.hud-pill, .dialog-card');
  let last = 0, nextBlink = 2.4, x = 0, y = 0, mouth = 0, previous = '';
  function frame(ms) {
    requestAnimationFrame(frame);
    if (document.hidden || renderer.getContext().isContextLost()) return;
    const state = face.dataset.state || (container.classList.contains('paused') ? 'waiting'
      : container.classList.contains('busy') ? 'busy' : 'idle');
    const still = reduced.matches;
    const t = still ? 0 : ms / 1000;
    const moving = Math.abs(gaze.x - x) + Math.abs(gaze.y - y) > .01;
    if (previous === state && (still || ms - last < (moving || state === 'talk' || t >= nextBlink ? 30 : 88))) return;
    previous = state;
    const k = 1 - Math.exp(-Math.min(.12, (ms - last) / 1000) * 13);
    last = ms;
    x += ((still ? 0 : gaze.x) - x) * k;
    y += ((still ? 0 : gaze.y) - y) * k;
    const busy = state === 'busy', talk = state === 'talk', done = state === 'done';
    const open = talk ? .12 + .65 * Math.abs(Math.sin(13 * t) * Math.cos(5 * t)) :
      state === 'waiting' ? .38 : done ? .16 : 0;
    mouth += (open - mouth) * k;
    jaw.rotation.x = mouth * rig.jawMaxRad;
    root.rotation.set(.04 + y * .18 + Math.sin(t * 2) * .03,
      -.16 + x * .32 + Math.sin(t * 1.35) * .055,
      Math.sin(t * 1.65) * .035 + (busy ? -.12 : done ? .1 : 0));
    root.position.y = Math.sin(t * 2.5) * 1.2;
    iris.position.x = x * 1.35;
    iris.position.y = -y * 1.15;
    iris.scale.setScalar(1 + mouth * .18);
    const blink = Math.sin(Math.max(0, Math.min(1, (t - nextBlink) / .18)) * Math.PI);
    if (t > nextBlink + .18) nextBlink = t + 2.4 + Math.random() * 2.8;
    upper.rotation.x = -1.48 + 1.45 * blink + (state === 'error' ? .35 : 0);
    lower.rotation.x = 1.48 - 1.45 * blink;
    renderer.render(scene, camera);
    if (!canvas.isConnected) {
      face.append(canvas);
      face.classList.add('live-portrait');
    }
  }
  canvas.addEventListener('webglcontextlost', () => face.classList.remove('live-portrait'));
  canvas.addEventListener('webglcontextrestored', () => {
    previous = '';
    face.classList.add('live-portrait');
  });
  requestAnimationFrame(frame);
}

mount().catch(() => console.warn('[WARN] Using SkyDuck expression sprites.'));
