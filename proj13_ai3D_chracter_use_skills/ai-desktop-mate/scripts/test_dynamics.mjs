import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    innerWidth: 1920,
    innerHeight: 1080,
    screen: { availHeight: 1040, height: 1080 },
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  };
}
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
}

const require = createRequire(import.meta.url);
require.extensions['.ts'] = (mod, file) => {
  const norm = path.normalize(file).replace(/\\/g, '/');
  if (norm.endsWith('/src/physics/physics.ts')) {
    mod.exports = {
      startPhysicsFlightMission: () => {},
      triggerAccessoryComboTest: () => {},
    };
    return;
  }
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  });
  mod._compile(outputText, file);
};
const {advanceFall,advanceGlide,floorContact,defaults,newDrive,launchVelocity,poweredAcceleration}=require('../src/physics/desktopDynamics.ts');
const {previewMotion}=require('../src/frontend/features/dynamicsUi.ts');
const body=()=>({posX:0,posY:0,velX:0,velY:0});
const near=(a,b,t=1e-5)=>assert.ok(Math.abs(a-b)<t, a+' vs '+b);
const modes=['free','pack','boots','rotor','wings','umbrella','both'];
for(const airDrag of [0,0.48,1.5]){
  const cfg={...defaults,airDrag};
  const {x,y}=launchVelocity(160,-120,1,cfg);
  for(const fps of [30,60,144]){
    const m={...body(),velX:x,velY:y};
    for(let i=0;i<fps;i++)advanceFall(m,cfg,1/fps);
    near(m.posX,160);near(m.posY,-120);
  }
}
const test={...defaults,airDrag:0,bounceFactor:0.5};
const normal=previewMotion(test,'free');
near(normal.height,80,0.1);
near(normal.hit,Math.sqrt(640/(3600*test.gravity)));
near(previewMotion({...test,bounceFactor:0},'free').height,0);
near(floorContact(320,0,320,1/60,test).rebound,0);
assert.ok(previewMotion({...defaults,gravity:1},'free').hit<normal.hit);
assert.ok(previewMotion({...defaults,airDrag:1},'free').speed<normal.speed);
assert.ok(poweredAcceleration(-1000,{...defaults,bodyMass:2,drivePower:0.5}).acceleration>0);
for(const mode of modes) {
  const {speed,hit,height}=previewMotion(defaults,mode);
  assert.ok(hit>0&&hit<10&&speed>0,mode);
  console.log('[PASS]',mode,hit.toFixed(3)+'s',speed.toFixed(1)+'px/s',height.toFixed(1)+'px');
  for(const cfg of [defaults,{...defaults,gravity:1.5,drivePower:0.5,bodyMass:2},{...defaults,gravity:0.2,drivePower:1.8,bodyMass:0.6}]) {
    const v=previewMotion(cfg,mode);
    assert.ok(v.hit>0&&Number.isFinite(v.speed)&&v.speed>0&&v.line.indexOf('NaN')<0,mode);
  }
}
for(const key of ['wings','umbrella']){
  const b=body(), drive=newDrive();
  for(let i=0;i<120;i++){
    advanceGlide(b,drive,{[key]:true},defaults,1,1000,1/60);
    assert.ok(b.velY>=0 && b.posY>=0, key+' must not take off');
  }
  assert.ok(b.velY<4,key+' should slow descent');
}
for(let mask=1;mask<16;mask++) {
  const gear={pack:!!(mask&1),boots:!!(mask&2),wings:!!(mask&4),rotor:!!(mask&8)};
  let reference;
  for(const fps of [60,30,144]){
    const b={...body(),velX:3,velY:7},drive=newDrive();
    for(let i=0;i<fps;i++) advanceGlide(b,drive,gear,defaults,1,1000,1/fps);
    reference??=b;
    near(b.posY,reference.posY,2);near(b.posX,reference.posX,2);
    assert.equal(drive.boots>0,gear.boots);
    assert.equal(drive.pack>0,gear.pack);
    assert.ok(b.velY<7&&b.posY<500);
  }
}
console.log('[PASS] 15 accessory combinations, launch, drag, bounce, 30/60/144 Hz');

const {appState}=require('../src/core/state.ts');
const weather=require('../src/physics/accessoryPhysicsEngine.ts');
Object.assign(appState, {
  weatherMode:'rain', weatherWindKmh:95, weatherWindDirDeg:90,
  weatherCustomWindKmh:110, weatherCustomMode:'wind', activeHeadAccessory:'rain_umbrella',
});
for (const source of ['auto','custom']) {
  appState.weatherSourceMode=source;
  appState.showWindStreams=true;
  const expected=source==='custom'?110:95;
  assert.equal(weather.sampleScreenWeatherWind().windKmh,expected);
  assert.ok(weather.computeAmbientScreenWindDrift(1/60,false,false).windTier>0);
  appState.showWindStreams=false;
  weather.clearAmbientWindForces();
  assert.equal(weather.computeActivePhysicsSummary().wind.windKmh,0);
  for (const airborne of [false,true]) {
    const wind=weather.computeAmbientScreenWindDrift(1/60,airborne,true);
    for (const [name,value] of Object.entries(wind)) near(value,name==='walkSpeedScale'?1:0);
    const dyn=weather.getLiveAccessoryDynamics();
    for(const name of ['forceWindXN','forceWindZN','windAeroLiftN','windLeanRad','windCrouchBiasM']) near(dyn[name],0);
  }
  appState.showWindStreams=true;
  assert.equal(weather.sampleScreenWeatherWind().windKmh,expected);
}
console.log('[PASS] Storm and rain wind toggle, ground, window, air, parachute and restored settings');

// Freeze gust phase so measured loads are compared at the exact same velocity.
const clock = globalThis.performance;
globalThis.performance = { now: () => 1250 };
try {
  assert.equal(weather.DESKTOP_WIND_FORCE_FRACTION, 0.25);
  for (const rollers of [false, true]) {
    Object.assign(appState, {
      microduckRollersMode: rollers, activeHeadAccessory: 'none', activeBackAccessory: 'none',
      activeFeetAccessory: 'none', weatherCustomMode: 'clear', weatherCustomWindKmh: 20,
      weatherWindDirDeg: 45, showWindStreams: true,
    });
    const summary = weather.computeActivePhysicsSummary(false);
    assert.equal(summary.hasRollers, rollers);
    const area = Math.max(summary.dragAreaM2, weather.getWindCalibrationProfile().windDragAreaEffM2);
    for (const air of [false, true]) {
      const w = weather.sampleScreenWeatherWind(air ? .85 : .25);
      assert.equal(w.windKmh, 20);
      const fullLoad = (v, linear) =>
        .5 * summary.airDensityKgM3 * 1.15 * area * v * Math.abs(v) * 4.5 + v * area * linear;
      weather.computeAmbientScreenWindDrift(1/60, air, false);
      const dyn = weather.getLiveAccessoryDynamics();
      near(dyn.forceWindXN, fullLoad(w.windVxMps, 4.2) / 4);
      near(dyn.forceWindZN, -fullLoad(w.windVyMps, 3.8) / 4);
      assert.ok(Math.abs(dyn.forceWindXN) > 0);
    }
    // Ordinary footsteps are driven by ONNX. Only rollers integrate ground drag here.
    if (!rollers) {
      const drift = weather.computeAmbientScreenWindDrift(1/60, false, false);
      near(drift.groundSlideDxPx, 0);
      assert.ok(drift.windTier < 3);
      continue;
    }
    const live = weather.getLiveAccessoryDynamics();
    const v = 0.9;
    live.vxMps = v;
    weather.stepGroundAccessoryDynamics(1/60, true, false, 0, 1920);
    const drag = speed => -.5 * summary.airDensityKgM3 * .88 * summary.dragAreaM2 * speed * Math.abs(speed) * 3;
    near(live.forceDragXN, drag(v) + (drag(v - summary.wind.windVxMps) - drag(v)) / 4);
    appState.showWindStreams = false;
    live.vxMps = v;
    weather.stepGroundAccessoryDynamics(1/60, true, false, 0, 1920);
    near(live.forceDragXN, drag(v));
    near(live.forceWindXN, 0);
  }
  Object.assign(appState, { microduckRollersMode: false, showWindStreams: true, weatherWindDirDeg: 90 });
  const driftAt = kmh => {
    appState.weatherCustomWindKmh = kmh;
    return weather.computeAmbientScreenWindDrift(1/60, false, false);
  };
  near(driftAt(39).groundSlideDxPx, 0);
  assert.ok(Math.abs(driftAt(40).groundSlideDxPx) > 0);
  assert.ok(driftAt(97).windTier < 3);
  assert.equal(driftAt(98).windTier, 3);
  appState.microduckRollersMode = true;
  near(driftAt(15).groundSlideDxPx, 0);
  assert.ok(Math.abs(driftAt(16).groundSlideDxPx) > 0);
  console.log('[PASS] Default lateral wind thresholds for foot slip, skate drift and crouching');
} finally {
  globalThis.performance = clock;
  Object.assign(appState, {microduckRollersMode:false, weatherCustomWindKmh:110});
}
console.log('[PASS] 20 km/h preserved, 25% X/Z wind loads, standard feet and rollers, still-air drag unchanged');

// Exercise the real flight request builder, but intercept Tauri IPC.
const requests=[];
const bridge={};
const bridgeCode=ts.transpileModule(fs.readFileSync(new URL('../src/physics/nativeFlightBridge.ts',import.meta.url),'utf8'), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
new Function('exports','require',bridgeCode)(bridge, id=>{
  if(id==='@tauri-apps/api/core') return {invoke:async(command,{req})=>{
    if (command === 'flight_core_start') assert.equal(req.windForceFraction, .25);
    requests.push([command,req.windKmh]);
    return null;
  }};
  if(id==='../core/state') return {appState,getDesktopFloorY:()=>1000};
  if(id==='./accessoryPhysicsEngine') return weather;
  return {};
});
window.__TAURI_INTERNALS__={};
for(const enabled of [false,true,false]) {
  appState.showWindStreams=enabled;
  bridge.sampleNativeFlightPoseFrame(1/60);
  await new Promise(resolve=>setImmediate(resolve));
}
assert.deepEqual(requests,[['flight_core_start',0],['flight_core_step',110],['flight_core_step',0]]);
console.log('[PASS] Native flight wind at launch and mid-flight toggles');
