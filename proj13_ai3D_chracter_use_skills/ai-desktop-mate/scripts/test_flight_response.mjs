import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import init from '@mujoco/mujoco';

const src = fs.readFileSync(new URL('../src/physics/flightResponse.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } });
const { FlightResponse, rocketLegTargets, PACK_TILT } = await import('data:text/javascript;base64,' + Buffer.from(js.outputText).toString('base64'));
const mj = await init();
mj.FS.mkdir('/working');
mj.FS.mkdir('/working/assets');
for (const dir of ['', 'assets/']) {
  const root = new URL('../public/microduck_rl/' + dir, import.meta.url);
  for (const name of fs.readdirSync(root, { withFileTypes: true })) {
    if (name.isFile()) mj.FS.writeFile('/working/' + dir + name.name, fs.readFileSync(new URL(name.name, root)));
  }
}
for (const scene of ['scene_desktop', 'scene_desktop_rollers']) {
  const model = mj.MjModel.mj_loadXML('/working/' + scene + '.xml');
  model.opt.timestep = 0.005;
  const ground = new mj.MjData(model);
  const before = ground.qpos.slice();
  const body = name => mj.mj_name2id(model, mj.mjtObj.mjOBJ_BODY.value, name);
  const joint = mj.mj_name2id(model, mj.mjtObj.mjOBJ_JOINT.value, 'trunk_base_freejoint');
  const rig = { trunk: body('trunk_base'), head: body('jaw_soft'), left: body(scene.endsWith('rollers') ? 'ankle_l_v1' : 'ankle_left'), right: body(scene.endsWith('rollers') ? 'ankle_r_v1' : 'ankle_right'),
    q: model.jnt_qposadr[joint], v: model.jnt_dofadr[joint] };
  assert.ok(rig.left > 0 && rig.right > 0);
  function fly(bl, br, hz, boot = 8, back = 0, rotor = 0) {
    const sim = new FlightResponse(mj, model, rig, ground);
    const loads = { wingLiftN: 0, bootLiftN: boot, backLiftN: back, rotorLiftN: rotor,
      netLiftN: 8, thrusterThrottles: [bl, br, 1, 1] };
    const targets = Array(14).fill(0);
    targets[3] = 0.3;
    for (let i = 0; i < hz * 2; i++) {
      const d = sim.step(1 / hz, loads, targets, 0, 0, 0.16);
      assert.ok(d.qpos.every(Number.isFinite) && d.qvel.every(Number.isFinite));
      assert.ok(Math.abs(d.qpos[rig.q + 3]) > 0.85);
    }
    assert.ok(Math.abs(sim.data.time - 2) < 1e-6);
    const roll = sim.data.qpos[rig.q + 4];
    sim.data.delete();
    return roll;
  }
  const hover = new FlightResponse(mj, model, rig, ground);
  const leg = rocketLegTargets(0.068, 0, 0);
  const joints = [0, leg.leftRoll, -leg.hip, leg.knee, leg.ankle, -0.028, 0.036, 0, 0,
    0, leg.rightRoll, leg.hip, -leg.knee, -leg.ankle];
  const loads = { wingLiftN: 0, bootLiftN: 7.92, backLiftN: 3.08, netLiftN: 11, rotorLiftN: 0,
    thrusterThrottles: [0.466, 0.466, 0.214, 0.214] };
  const frame = hover.step(0.005, loads, joints, -0.08, 0, 0.164);
  assert.ok(Math.abs(frame.xfrc_applied[rig.trunk * 6] - 3.08 * Math.tan(PACK_TILT)) < 1e-6);
  for (let n = 0; n < 180; n++) hover.step(1/60, loads, joints, -0.08, 0, 0.164);
  const force = frame.xfrc_applied;
  const angle = id => Math.atan2(force[id * 6], force[id * 6 + 2]);
  console.log('[INFO] hover pitch, left, right', 2*Math.asin(frame.qpos[rig.q + 5]), angle(rig.left), angle(rig.right));
  assert.ok(Math.abs(2 * Math.asin(frame.qpos[rig.q + 5]) + 0.08) < 0.025);
  assert.ok(Math.abs(angle(rig.left) - angle(rig.right)) < 0.04);
  assert.ok(Math.abs(angle(rig.left)) < 0.25);
  assert.ok(Math.abs(frame.qvel[rig.v + 4]) < 0.05);
  hover.data.delete();
  const l = fly(1, 0, 60), r = fly(0, 1, 60);
  assert.ok(l > r + 0.01);
  assert.ok(Math.abs(l - fly(1, 0, 30)) < 1e-6);
  fly(0, 0, 60, 0, 8);
  fly(0, 0, 60, 0, 0, 8);
  fly(0, 0, 60, 0);
  assert.deepEqual(ground.qpos, before);
  assert.equal(ground.time, 0);
  console.log('[SUCCESS]', scene, { l, r });
  ground.delete();
  model.delete();
}
