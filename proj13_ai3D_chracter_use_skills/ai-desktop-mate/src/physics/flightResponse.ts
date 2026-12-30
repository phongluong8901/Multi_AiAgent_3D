import type { MainModule, MjData, MjModel } from '@mujoco/mujoco';

// character_microduck/config.toml, converted to MuJoCo (+X forward, +Y left, +Z up).
export const PACK_TILT = 16 * Math.PI / 180;
export const PACK_MAX_N = 2 * 7.5;

export function rocketLegTargets(trim: number, vectorPitch: number, vectorRoll: number) {
  const hip = Math.max(-0.25, Math.min(1.18, 0.58 + trim));
  // In the XML the knee axes are reversed relative to hip and ankle.
  const ankle = hip - 0.22 - vectorPitch;
  return { hip, knee: -0.22, ankle, leftRoll: vectorRoll - 0.03, rightRoll: vectorRoll + 0.03 };
}

export interface FlightLoads {
  bootLiftN: number;
  backLiftN: number;
  rotorLiftN: number;
  wingLiftN: number;
  netLiftN: number;
  thrusterThrottles: readonly number[];
}

export interface PhysicsCoreFlightPoseInput {
  loads?: FlightLoads;
  mode: 'rocket_pid' | 'copter_pid' | 'parachute_glide' | 'wing_glide';
  pitchRad: number;
  rollRad: number;
  flightLegPitchRad: number;
  flightHipTrimRad: number;
  flightLegRollRad: number;
  vxMps: number;
  vyMps: number;
  parachuteDeployFrac: number;
  elapsedSec: number;
  deltaSec: number;
}

export function flightTargets(inp: PhysicsCoreFlightPoseInput) {
  const targetPitch = Math.max(-0.55, Math.min(0.55, inp.pitchRad));
  const targetRoll = Math.max(-0.48, Math.min(0.48, inp.rollRad));
  const rotor = inp.mode === 'copter_pid';

  // Horizon-stabilized neck & head (exact duck_rocket.rs: neck=-0.35*pitch, head=-0.45*pitch, headRoll=-0.45*roll)
  const neckPitch = Math.max(-0.42, Math.min(0.42, -targetPitch * 0.35 + (inp.vyMps > 0.6 ? 0.12 : -0.06)));
  const headPitch = Math.max(-0.42, Math.min(0.42, -targetPitch * 0.45 + (inp.vyMps > 0.8 ? 0.14 : -0.04)));
  const headRoll = Math.max(-0.38, Math.min(0.38, -targetRoll * 0.45));
  const headYaw = Math.max(-0.32, Math.min(0.32, inp.vxMps * 0.12));

  let lHipP = 0;
  let rHipP = 0;
  let knee = 0.22;
  let lAnkle = 0;
  let rAnkle = 0;
  let lHipRoll = -0.1;
  let rHipRoll = 0.1;
  let targetZ = 0.158;

  if (inp.mode === 'parachute_glide') {
    const tuck = inp.vyMps > 0.2 && inp.parachuteDeployFrac > 0.5 ? 0.28 : 0;
    const hip = Math.max(-0.45, Math.min(1.05, 0.36 + targetPitch * 0.48 + tuck));
    knee = -0.42 - tuck * 0.35;
    lHipP = -hip;
    rHipP = hip;
    lAnkle = hip + knee;
    rAnkle = -lAnkle;
    lHipRoll = -0.04 + targetRoll * 0.34;
    rHipRoll = 0.04 + targetRoll * 0.34;
  } else if (inp.mode === 'wing_glide') {
    const hip = 0.38 + Math.max(-0.42, Math.min(0.42, targetPitch * 0.65));
    knee = -0.52;
    lHipP = -hip;
    rHipP = hip;
    lAnkle = hip + knee;
    rAnkle = -lAnkle;
    lHipRoll = -0.04 - targetRoll * 0.55;
    rHipRoll = 0.04 - targetRoll * 0.55;
  } else if (rotor) {
    const swing = Math.sin(inp.elapsedSec * 2.6) * 0.04;
    lHipP = -(0.34 + swing);
    rHipP = 0.34 - swing;
    knee = -0.36;
    lAnkle = -0.04;
    rAnkle = 0.04;
    lHipRoll = -0.04;
    rHipRoll = 0.04;
  } else {
    const leg = rocketLegTargets(inp.flightHipTrimRad, inp.flightLegPitchRad, inp.flightLegRollRad);
    knee = leg.knee;
    lHipP = -leg.hip;
    rHipP = leg.hip;
    lAnkle = leg.ankle;
    rAnkle = -leg.ankle;
    lHipRoll = leg.leftRoll;
    rHipRoll = leg.rightRoll;
    targetZ = 0.164;
  }

  const rocket = inp.mode === 'rocket_pid';
  const targetJoints = [
    0,
    lHipRoll,
    lHipP,
    knee,
    lAnkle,
    rotor ? targetPitch * 0.43 : rocket ? targetPitch * 0.35 : neckPitch,
    rotor ? -targetPitch * 0.52 : rocket ? -targetPitch * 0.45 : headPitch,
    rocket || rotor ? 0 : headYaw,
    rotor ? targetRoll * 0.95 : rocket ? targetRoll * 0.45 : headRoll,
    0,
    rHipRoll,
    rHipP,
    -knee,
    rAnkle,
  ];

  return { targetJoints, targetPitch, targetRoll, targetZ, lHipP, rHipP, knee, lAnkle, rAnkle, lHipRoll, rHipRoll };
}

interface Rig {
  trunk: number;
  head: number;
  left: number;
  right: number;
  q: number;
  v: number;
}

// Same robot model, isolated integration state. The desktop solver owns translation.
// Rebase only the free joint's translation to keep the virtual floor out of flight.
export class FlightResponse {
  readonly data: MjData;
  private remainder = 0;
  private pitchTrim = 0;
  private readonly rest: Float64Array;

  constructor(private mj: MainModule, private model: MjModel, private rig: Rig, ground: MjData) {
    this.data = new mj.MjData(model);
    mj.mj_forward(model, this.data);
    this.rest = this.data.xmat.slice();
    this.data.qpos.set(ground.qpos);
    mj.mj_forward(model, this.data);
  }

  // Rotate a rest-frame mount and thrust vector into the current body frame.
  // xfrc_applied takes a wrench about the body's inertial centre, so add r cross F.
  private nozzle(id: number, dx: number, dy: number, dz: number, forward: number, up: number) {
    if (!up && !forward) return;
    const i = id * 9, j = id * 3, k = id * 6;
    const { xmat, xpos, xipos, xfrc_applied: force } = this.data;
    const r = this.rest;
    const rotate = (row: number, x: number, y: number, z: number) =>
      xmat[row] * (r[i] * x + r[i + 3] * y + r[i + 6] * z) +
      xmat[row + 1] * (r[i + 1] * x + r[i + 4] * y + r[i + 7] * z) +
      xmat[row + 2] * (r[i + 2] * x + r[i + 5] * y + r[i + 8] * z);
    const rx = xpos[j] - xipos[j] + rotate(i, dx, dy, dz);
    const ry = xpos[j + 1] - xipos[j + 1] + rotate(i + 3, dx, dy, dz);
    const rz = xpos[j + 2] - xipos[j + 2] + rotate(i + 6, dx, dy, dz);
    const fx = rotate(i, forward, 0, up);
    const fy = rotate(i + 3, forward, 0, up);
    const fz = rotate(i + 6, forward, 0, up);
    force[k] += fx;
    force[k + 1] += fy;
    force[k + 2] += fz;
    force[k + 3] += ry * fz - rz * fy;
    force[k + 4] += rz * fx - rx * fz;
    force[k + 5] += rx * fy - ry * fx;
  }

  step(dt: number, loads: FlightLoads, joints: number[], pitch: number, roll: number, height: number) {
    const { trunk, head, left, right, q, v } = this.rig;
    const d = this.data;
    const pos: Float64Array = d.qpos;
    const vel: Float64Array = d.qvel;
    const forces: Float64Array = d.xfrc_applied;
    const h = this.model.opt.timestep;
    const actuator = this.model.actuator_trnid as Int32Array;
    const qadr = this.model.jnt_qposadr as Int32Array;
    const vadr = this.model.jnt_dofadr as Int32Array;
    const ctrl = d.ctrl as Float64Array;
    const [bl, br, pl, pr] = loads.thrusterThrottles;
    const share = bl + br > 0 ? bl / (bl + br) : 0.5;
    const packShare = pl + pr > 0 ? pl / (pl + pr) : 0.5;
    const packX = loads.backLiftN * Math.tan(PACK_TILT);
    const target = [Math.sin(roll / 2) * Math.cos(pitch / 2),
      Math.cos(roll / 2) * Math.sin(pitch / 2), -Math.sin(roll / 2) * Math.sin(pitch / 2)];
    this.remainder += Math.min(0.05, Math.max(0, dt));
    while (this.remainder + 1e-10 >= h) {
      this.remainder -= h;
      pos[q] = pos[q + 1] = 0;
      pos[q + 2] = 2;
      vel.fill(0, v, v + 3);
      // Compensate the soft ground policy servos under nozzle load, using the
      // flight data only. Keep the XML torque limits and the ONNX model intact.
      for (let i = 0; i < joints.length; i++) {
        const joint = actuator[2 * i];
        const err = joints[i] - pos[qadr[joint]];
        ctrl[i] = joints[i] + 6 * err - 0.19 * vel[vadr[joint]];
      }
      this.mj.mj_kinematics(this.model, d);
      forces.fill(0);
      const rotor = head > 0 ? loads.rotorLiftN : 0;
      forces[trunk * 6 + 2] = loads.netLiftN - loads.bootLiftN - loads.backLiftN - rotor - loads.wingLiftN;
      // The rotor pulls on the head. Each wing reacts at its own shoulder.
      if (rotor) this.nozzle(head, 0.016, 0, 0.041, 0, rotor);
      this.nozzle(trunk, -0.008, 0.036, 0.014, 0, loads.wingLiftN / 2);
      this.nozzle(trunk, -0.008, -0.036, 0.014, 0, loads.wingLiftN / 2);
      this.nozzle(left, 0.004, 0.022, -0.016, 0, loads.bootLiftN * share);
      this.nozzle(right, 0.004, -0.022, -0.016, 0, loads.bootLiftN * (1 - share));
      this.nozzle(trunk, -0.062, 0.020, -0.008, packX * packShare, loads.backLiftN * packShare);
      this.nozzle(trunk, -0.062, -0.020, -0.008, packX * (1 - packShare), loads.backLiftN * (1 - packShare));
      // Damped attitude servo. Convert local angular velocity to world axes.
      const w = pos[q + 3], x = pos[q + 4], y = pos[q + 5], z = pos[q + 6];
      const u = vel[v + 3], b = vel[v + 4], c = vel[v + 5];
      const tx = 2 * (y * c - z * b), ty = 2 * (z * u - x * c), tz = 2 * (x * b - y * u);
      const sign = w < 0 ? -1 : 1;
      const k = trunk * 6 + 3;
      forces[k] += 4 * (target[0] - sign * x) - 0.16 * (u + w * tx + y * tz - z * ty);
      // Integrate sustained pitch error during powered flight.
      this.pitchTrim = rotor > 0 || (loads.bootLiftN > 0 && loads.backLiftN > 0)
        ? Math.max(-0.45, Math.min(0.45, this.pitchTrim + 10 * h * (target[1] - sign * y)))
        : 0;
      forces[k + 1] += this.pitchTrim
        + 4 * (target[1] - sign * y) - 0.16 * (b + w * ty + z * tx - x * tz);
      forces[k + 2] += -3 * sign * z - 0.12 * (c + w * tz + x * ty - y * tx);
      this.mj.mj_step(this.model, d);
    }
    pos[q] = pos[q + 1] = 0;
    pos[q + 2] = height;
    this.mj.mj_forward(this.model, d);
    return d;
  }
}
