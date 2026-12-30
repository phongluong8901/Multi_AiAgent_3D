import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/physics/accessoryPhysicsEngine.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } });
const config = {};
const desktop = {};
const motion = fs.readFileSync(new URL('../src/physics/desktopDynamics.ts', import.meta.url), 'utf8');
new Function('exports', ts.transpileModule(motion, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(desktop);
const flight = fs.readFileSync(new URL('../src/physics/flightResponse.ts', import.meta.url), 'utf8');
new Function('exports', ts.transpileModule(flight, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(config);
for (const fps of [30, 60, 144]) {
  const appState = {
    weatherWindKmh: 0, weatherWindDirDeg: 0, weatherTempC: 22, walkDir: 1,
    posX: 360, posY: 900, activeBackAccessory: 'back_jetpack', activeFeetAccessory: 'boot_thrusters',
    hasBackJetpack() { return this.activeBackAccessory === 'back_jetpack'; },
    hasBootThrusters() { return this.activeFeetAccessory === 'boot_thrusters'; },
    hasMiniWings() { return this.activeBackAccessory === 'mini_wings'; },
    hasBambooCopter() { return this.activeHeadAccessory === 'bamboo_copter'; },
    hasLandingUmbrella() { return this.activeHeadAccessory === 'rain_umbrella'; },
  };
  const engine = {};
  new Function('exports', 'require', js.outputText)(engine, id => id === "./flightResponse" ? config : { appState });
  const live = engine.getLiveAccessoryDynamics();
  const battery = live.batteryWh;
  assert.equal(engine.thrownLandingAid(-3, 400), undefined);
  assert.equal(engine.thrownLandingAid(0, 400), 'wings');
  assert.equal(engine.thrownLandingAid(10, 400), 'parachute');
  assert.equal(engine.thrownLandingAid(2, 80), 'parachute');
  engine.startAccessoryPhysicsMission('slow_random', 360, 680);
  let vx = 0, vy = 0;
  const tick = () => {
    const result = engine.stepAirborneAccessoryDynamics(1 / fps, live.missionElapsedSec, vx, vy,
      900 - appState.posY, 50, 1550, 900);
    vx = result.vxPxPerFrame;
    vy = result.vyPxPerFrame;
    appState.posX += vx * 60 / fps;
    appState.posY += vy * 60 / fps;
    if (appState.posY > 900) { appState.posY = 900; vy = 0; }
    return result;
  };
  let depleted;
  for (let i = 0; i < 12 * fps; i++) {
    const result = tick();
    if (result.fuelEmpty) { depleted = result; break; }
    assert.ok(Math.abs(vx * 60) <= 112 && Math.abs(vy * 60) <= 94);
    if (i === fps) assert.ok(appState.posY < 900, 'failed takeoff');
  }
  assert.ok(appState.posX > 385 && appState.posY < 760);
  assert.ok(depleted?.fuelEmpty);
  assert.equal(live.fuelMassKg, 0);
  assert.equal(live.batteryWh, battery);
  assert.equal(depleted.landingAid, 'wings');
  appState.activeFeetAccessory = 'none';
  appState.activeBackAccessory = 'mini_wings';
  engine.startAccessoryPhysicsMission('rescue', 360, 900);
  tick();
  assert.ok(live.wingThrottle > 0 && live.fuelMassKg === 0);
  for (let i = 0; i < fps * 10 && appState.posY < 900; i++) {
    const result = tick();
    assert.equal(result.landingAid, undefined, 'keep flapping down to touchdown');
    assert.ok(!result.shouldExitToFreeFall);
    assert.equal(live.parachuteDeployFrac, 0);
  }
  assert.equal(appState.posY, 900);
  assert.ok(live.batteryWh < battery && live.batteryWh > 0);
  assert.equal(live.fuelMassKg, 0);
  appState.posY = 400;
  vy = 0;
  live.batteryWh = 0.00011;
  let fallback;
  for (let i = 0; i < fps && live.batteryWh; i++) fallback = tick().landingAid;
  assert.equal(fallback, 'parachute');
  assert.equal(live.batteryWh, 0);
  assert.equal(engine.thrownLandingAid(0, 400), 'parachute');
  appState.activeBackAccessory = 'none';
  appState.activeHeadAccessory = 'rain_umbrella';
  engine.startAccessoryPhysicsMission('rescue', 360, 900);
  for (let i = 0; i < fps * 10 && appState.posY < 900; i++) {
    assert.equal(tick().shouldExitToFreeFall, false);
    assert.equal(live.wingThrottle, 0);
  }
  assert.equal(live.parachuteDeployFrac, 1);
  assert.ok(live.vyMps < 1.1);
  assert.equal(appState.posY, 900);
  engine.cancelAccessoryPhysicsMission();
  assert.equal(live.parachuteDeployFrac, 0);
  console.log('[PASS]', fps, 'Hz, parachute descent m/s', live.vyMps);
  engine.refillAccessoryResources();
  const fuel = live.fuelMassKg;
  appState.activeHeadAccessory = 'bamboo_copter';
  vx = vy = 0;
  engine.startAccessoryPhysicsMission('slow_copter', appState.posX, 680);
  let rotorOut;
  for (let i = 0; i < 90 * fps; i++) {
    const result = tick();
    assert.equal(live.fuelMassKg, fuel);
    assert.ok(live.thrusterThrottles.every(t => t === 0));
    if (i === fps) assert.ok(appState.posY < 900, 'rotor failed takeoff');
    if (result.batteryEmpty) { rotorOut = result; break; }
  }
  assert.ok(appState.posY < 900);
  assert.equal(rotorOut?.landingAid, 'parachute');
  console.log('[PASS]', fps, 'Hz, rotor battery depleted after', live.missionElapsedSec, 's');
  for (const [v0, expected] of [[-12, 'wings'], [12, 'parachute']]) {
    engine.refillAccessoryResources();
    engine.cancelAccessoryPhysicsMission();
    Object.assign(appState, { posX: 300, posY: 540, velX: 7, velY: v0, walkDir: 1, activeHeadAccessory: 'none' });
    while (appState.velY < 0) {
      assert.equal(engine.thrownLandingAid(appState.velY, 900 - appState.posY), undefined);
      desktop.advanceFall(appState, desktop.defaults, 1 / fps);
    }
    const aid = engine.thrownLandingAid(appState.velY, 900 - appState.posY);
    assert.equal(aid, expected);
    appState.activeHeadAccessory = aid === 'parachute' ? 'rain_umbrella' : 'none';
    appState.activeBackAccessory = aid === 'wings' ? 'mini_wings' : 'none';
    vx = appState.velX;
    vy = appState.velY;
    engine.startAccessoryPhysicsMission('rescue', appState.posX, 900);
    for (let i = 0; i < fps * 12 && appState.posY < 900; i++) {
      const result = tick();
      assert.ok(vx > 0 && !result.shouldExitToFreeFall);
      assert.equal(result.landingAid, undefined);
      const pose = config.flightTargets(engine.getFlightPoseInput(live.missionElapsedSec, 1 / fps));
      assert.ok(pose.targetJoints.length === 14 && pose.targetJoints.every(Number.isFinite));
    }
    assert.equal(appState.posY, 900);
    assert.equal(live.fuelMassKg, fuel);
    assert.equal(live.batteryWh < battery, aid === 'wings');
    console.log('[PASS]', fps, 'Hz, thrown', v0, 'landed with', aid);
  }
}
