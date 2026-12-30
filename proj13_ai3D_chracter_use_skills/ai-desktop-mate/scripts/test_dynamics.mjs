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
