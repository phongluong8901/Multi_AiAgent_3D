import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Grid, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { Box, Pause, Play, RefreshCw, RotateCcw } from "lucide-react";
import { StudioEnvironment } from "./StudioEnvironment";
import type { MathSimResult } from "../types/robocad";

interface Props {
  simResult: MathSimResult;
  params: Record<string, number>;
  onPatchParams?: (patch: Record<string, number>, statusMsg: string) => void;
}

const _upAxis = new THREE.Vector3(0, 1, 0);

function CylinderLink({
  start,
  end,
  radius,
  color,
}: {
  start: [number, number, number];
  end: [number, number, number];
  radius: number;
  color: string;
}) {
  const { mid, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const diff = b.clone().sub(a);
    const length = Math.max(1e-4, diff.length());
    const dir = diff.clone().divideScalar(length);
    const q = new THREE.Quaternion().setFromUnitVectors(_upAxis, dir);
    const m = a.clone().add(b).multiplyScalar(0.5);
    return {
      mid: [m.x, m.y, m.z] as [number, number, number],
      quat: q,
      len: length,
    };
  }, [start, end]);

  return (
    <mesh position={mid} quaternion={quat} castShadow receiveShadow>
      <cylinderGeometry args={[radius, radius, len, 18]} />
      <meshStandardMaterial color={color} metalness={0.42} roughness={0.32} />
    </mesh>
  );
}

function PlaybackDriver({
  n,
  durationS,
  playing,
  speed,
  cursorRef,
  onSyncIdx,
}: {
  n: number;
  durationS: number;
  playing: boolean;
  speed: number;
  cursorRef: React.MutableRefObject<number>;
  onSyncIdx: (idx: number) => void;
}) {
  const lastEmitRef = useRef(0);
  useFrame((_, delta) => {
    if (!playing || n < 2) return;
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const fps = (n - 1) / Math.max(0.2, durationS);
    let c = cursorRef.current + dt * speed * fps;
    if (c >= n - 1) c = 0;
    cursorRef.current = c;
    const now = performance.now();
    if (now - lastEmitRef.current >= 28) {
      lastEmitRef.current = now;
      onSyncIdx(Math.min(n - 1, Math.floor(c)));
    }
  });
  return null;
}

function RobotArm3DScene({
  simResult,
  params,
  idx,
  is3D,
}: {
  simResult: MathSimResult;
  params: Record<string, number>;
  idx: number;
  is3D: boolean;
}) {
  const s = simResult.series;
  const L0 = is3D ? Math.max(0.05, Number(params.L0 ?? 0.14)) : 0.1;
  const L1 = Math.max(0.06, Number(params.L1 ?? 0.28));
  const L2 = Math.max(0.06, Number(params.L2 ?? 0.24));

  const q1 = is3D ? (s.q1?.[idx] ?? 0) : 0;
  const q2 = is3D ? (s.q2?.[idx] ?? 0.8) : (s.q1?.[idx] ?? 0.6);
  const q3 = is3D ? (s.q3?.[idx] ?? -0.8) : (s.q2?.[idx] ?? 0.8);

  const pBase: [number, number, number] = [0, 0, L0];
  const r1 = L1 * Math.cos(q2);
  const z1 = L0 + L1 * Math.sin(q2);
  const pElbow: [number, number, number] = [r1 * Math.cos(q1), r1 * Math.sin(q1), z1];

  const r2 = r1 + L2 * Math.cos(q2 + q3);
  const z2 = z1 + L2 * Math.sin(q2 + q3);
  const pEe: [number, number, number] = [r2 * Math.cos(q1), r2 * Math.sin(q1), z2];

  const trailPts = useMemo(() => {
    const pts: [number, number, number][] = [];
    const n = simResult.t.length;
    for (let i = 0; i < n; i++) {
      const a1 = is3D ? (s.q1?.[i] ?? 0) : 0;
      const a2 = is3D ? (s.q2?.[i] ?? 0) : (s.q1?.[i] ?? 0);
      const a3 = is3D ? (s.q3?.[i] ?? 0) : (s.q2?.[i] ?? 0);
      const rr = L1 * Math.cos(a2) + L2 * Math.cos(a2 + a3);
      const zz = L0 + L1 * Math.sin(a2) + L2 * Math.sin(a2 + a3);
      pts.push([rr * Math.cos(a1), rr * Math.sin(a1), zz]);
    }
    return pts;
  }, [simResult.t.length, s.q1, s.q2, s.q3, is3D, L0, L1, L2]);

  const activeTrail = trailPts.slice(0, Math.max(2, idx + 1));

  const hasTarget = params.x_target !== undefined;
  const curT = simResult.t[idx] ?? 0;
  const amp = Number(params.traj_amp ?? 0);
  const freq = Number(params.freq_hz ?? 0.35);
  const tgtPos: [number, number, number] | null = hasTarget
    ? is3D
      ? [
          Number(params.x_target ?? 0.26) + amp * Math.cos(2 * Math.PI * freq * curT),
          Number(params.y_target ?? 0.18) + amp * Math.sin(2 * Math.PI * freq * curT),
          Number(params.z_target ?? 0.26) + 0.5 * amp * Math.sin(4 * Math.PI * freq * curT),
        ]
      : [Number(params.x_target ?? 0.28), 0, L0 + Number(params.y_target ?? 0.22)]
    : null;

  return (
    <group>
      {/* Heavy industrial base pedestal */}
      <mesh position={[0, 0, L0 * 0.35]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.068, 0.085, L0 * 0.7, 28]} />
        <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.35} />
      </mesh>
      {/* Rotating Yaw Turret */}
      <group position={[0, 0, L0 * 0.85]} rotation={[0, 0, q1]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.052, 0.056, L0 * 0.34, 24]} />
          <meshStandardMaterial color="#0284c7" metalness={0.5} roughness={0.28} />
        </mesh>
      </group>

      {/* Shoulder, Elbow, End-Effector links & joints */}
      <CylinderLink start={pBase} end={pElbow} radius={0.022} color="#38bdf8" />
      <CylinderLink start={pElbow} end={pEe} radius={0.018} color="#818cf8" />

      <mesh position={pBase} castShadow>
        <sphereGeometry args={[0.032, 20, 20]} />
        <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.25} />
      </mesh>
      <mesh position={pElbow} castShadow>
        <sphereGeometry args={[0.028, 20, 20]} />
        <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.25} />
      </mesh>

      {/* 3D Dual-Jaw Gripper at End-Effector */}
      <group position={pEe} rotation={[0, 0, q1]}>
        <mesh castShadow>
          <boxGeometry args={[0.032, 0.036, 0.022]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.5} roughness={0.3} />
        </mesh>
        <mesh position={[0.024, 0.012, -0.012]} castShadow>
          <boxGeometry args={[0.028, 0.006, 0.022]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh position={[0.024, -0.012, -0.012]} castShadow>
          <boxGeometry args={[0.028, 0.006, 0.022]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
        </mesh>
      </group>

      {/* Full trajectory faint + active glowing amber trail */}
      {trailPts.length >= 2 && (
        <Line points={trailPts} color="#334155" lineWidth={1.1} transparent opacity={0.45} />
      )}
      {activeTrail.length >= 2 && <Line points={activeTrail} color="#f59e0b" lineWidth={2.4} />}

      {/* 3D Target Beacon + floor drop-line */}
      {tgtPos && (
        <group>
          <mesh position={tgtPos}>
            <sphereGeometry args={[0.019, 18, 18]} />
            <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={0.6} transparent opacity={0.82} />
          </mesh>
          <Line
            points={[tgtPos, [tgtPos[0], tgtPos[1], 0.002]]}
            color="#22c55e"
            lineWidth={1.2}
            dashed
            dashSize={0.02}
            gapSize={0.015}
          />
        </group>
      )}
    </group>
  );
}

function Quadcopter3DScene({
  simResult,
  params,
  idx,
}: {
  simResult: MathSimResult;
  params: Record<string, number>;
  idx: number;
}) {
  const s = simResult.series;
  const x = s.x?.[idx] ?? 0;
  const y = s.y?.[idx] ?? 0;
  const z = Math.max(0.06, s.z?.[idx] ?? 0.2);
  const roll = s.roll?.[idx] ?? 0;
  const pitch = s.pitch?.[idx] ?? 0;
  const rotorSpin = (simResult.t[idx] ?? 0) * 42.0;

  const trailPts = useMemo(() => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i < simResult.t.length; i++) {
      pts.push([s.x?.[i] ?? 0, s.y?.[i] ?? 0, Math.max(0.05, s.z?.[i] ?? 0.1)]);
    }
    return pts;
  }, [simResult.t.length, s.x, s.y, s.z]);

  const activeTrail = trailPts.slice(0, Math.max(2, idx + 1));
  const tgt: [number, number, number] = [
    Number(params.x_ref ?? 1.2),
    Number(params.y_ref ?? 0.8),
    Number(params.z_ref ?? 1.4),
  ];
  const armOffsets: [number, number][] = [
    [0.16, 0.16],
    [0.16, -0.16],
    [-0.16, 0.16],
    [-0.16, -0.16],
  ];

  return (
    <group>
      <group position={[x, y, z]} rotation={[roll, pitch, 0]}>
        {/* Carbon center hub */}
        <mesh castShadow>
          <boxGeometry args={[0.14, 0.14, 0.045]} />
          <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.35} />
        </mesh>
        {/* Front indicator LED */}
        <mesh position={[0.08, 0, 0.01]}>
          <sphereGeometry args={[0.016, 12, 12]} />
          <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={0.8} />
        </mesh>
        {/* X-frame arms & spinning rotors */}
        {armOffsets.map(([ax, ay], i) => (
          <group key={i}>
            <CylinderLink start={[0, 0, 0]} end={[ax, ay, 0]} radius={0.012} color="#38bdf8" />
            <mesh position={[ax, ay, 0.015]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.022, 0.022, 0.03, 14]} />
              <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.25} />
            </mesh>
            <mesh position={[ax, ay, 0.036]} rotation={[0, 0, rotorSpin * (i % 2 === 0 ? 1 : -1)]}>
              <boxGeometry args={[0.16, 0.016, 0.004]} />
              <meshStandardMaterial color="#f59e0b" transparent opacity={0.85} />
            </mesh>
            <mesh position={[ax, ay, 0.035]}>
              <ringGeometry args={[0.065, 0.085, 20]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={0.28} side={THREE.DoubleSide} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Altitude drop-line */}
      <Line points={[[x, y, z], [x, y, 0.005]]} color="#38bdf8" lineWidth={1.1} dashed dashSize={0.05} gapSize={0.04} />
      {activeTrail.length >= 2 && <Line points={activeTrail} color="#f59e0b" lineWidth={2.2} />}

      {/* 3D Waypoint Target */}
      <mesh position={tgt}>
        <sphereGeometry args={[0.055, 18, 18]} />
        <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={0.5} transparent opacity={0.7} />
      </mesh>
      <Line points={[tgt, [tgt[0], tgt[1], 0.005]]} color="#22c55e" lineWidth={1.1} dashed dashSize={0.06} gapSize={0.04} />
    </group>
  );
}

function Balancer3DScene({ simResult, idx }: { simResult: MathSimResult; idx: number }) {
  const s = simResult.series;
  const x = s.x?.[idx] ?? 0;
  const th = s.theta?.[idx] ?? 0;
  const wheelR = 0.065;
  const wheelRot = x / wheelR;
  return (
    <group position={[x, 0, wheelR]}>
      {/* Two 3D rubber wheels */}
      {[-0.11, 0.11].map((wy, i) => (
        <group key={i} position={[0, wy, 0]} rotation={[0, wheelRot, 0]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[wheelR, wheelR, 0.032, 24]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} metalness={0.15} />
          </mesh>
          <mesh position={[0, wy > 0 ? 0.017 : -0.017, 0]}>
            <boxGeometry args={[wheelR * 1.5, 0.004, 0.012]} />
            <meshStandardMaterial color="#38bdf8" />
          </mesh>
        </group>
      ))}
      {/* Tilting upright body */}
      <group rotation={[0, th, 0]}>
        <mesh position={[0, 0, 0.16]} castShadow>
          <boxGeometry args={[0.075, 0.17, 0.28]} />
          <meshStandardMaterial color="#2563eb" metalness={0.35} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.32]} castShadow>
          <boxGeometry args={[0.095, 0.14, 0.045]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.4} roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

function MobileRover3DScene({
  simResult,
  params,
  idx,
}: {
  simResult: MathSimResult;
  params: Record<string, number>;
  idx: number;
}) {
  const s = simResult.series;
  const x = s.x?.[idx] ?? 0;
  const y = s.y?.[idx] ?? 0;
  const psi = s.psi?.[idx] ?? 0;

  const trailPts = useMemo(() => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i < simResult.t.length; i++) {
      pts.push([s.x?.[i] ?? 0, s.y?.[i] ?? 0, 0.012]);
    }
    return pts;
  }, [simResult.t.length, s.x, s.y]);
  const activeTrail = trailPts.slice(0, Math.max(2, idx + 1));

  return (
    <group>
      <group position={[x, y, 0.055]} rotation={[0, 0, psi]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.24, 0.17, 0.06]} />
          <meshStandardMaterial color="#2563eb" metalness={0.35} roughness={0.35} />
        </mesh>
        {/* Top LiDAR puck */}
        <mesh position={[0.04, 0, 0.052]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.036, 0.036, 0.035, 20]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
        </mesh>
        {/* Front direction arrow */}
        <mesh position={[0.15, 0, 0.01]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.025, 0.06, 12]} />
          <meshStandardMaterial color="#f59e0b" />
        </mesh>
        {[
          [0.08, 0.105],
          [0.08, -0.105],
          [-0.08, 0.105],
          [-0.08, -0.105],
        ].map(([wx, wy], i) => (
          <mesh key={i} position={[wx, wy, -0.015]} castShadow>
            <cylinderGeometry args={[0.04, 0.04, 0.03, 18]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
        ))}
      </group>
      {activeTrail.length >= 2 && <Line points={activeTrail} color="#38bdf8" lineWidth={2.4} />}
      {params.x_goal !== undefined && params.y_goal !== undefined && (
        <mesh position={[Number(params.x_goal), Number(params.y_goal), 0.06]}>
          <sphereGeometry args={[0.045, 16, 16]} />
          <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={0.6} />
        </mesh>
      )}
    </group>
  );
}

function ServoOrMotor3DScene({
  simResult,
  idx,
  isMotor,
}: {
  simResult: MathSimResult;
  idx: number;
  isMotor: boolean;
}) {
  const s = simResult.series;
  const motorAngles = useMemo(() => {
    if (!isMotor || !Array.isArray(s.w)) return [];
    const angs: number[] = [0];
    for (let i = 1; i < simResult.t.length; i++) {
      const dt = (simResult.t[i] ?? 0) - (simResult.t[i - 1] ?? 0);
      angs.push(angs[i - 1] + (s.w[i] ?? 0) * dt);
    }
    return angs;
  }, [isMotor, s.w, simResult.t]);

  if (isMotor) {
    const ang = motorAngles[idx] ?? 0;
    return (
      <group position={[0, 0, 0.16]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.09, 0.09, 0.18, 24]} />
          <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.3} />
        </mesh>
        <group position={[0.13, 0, 0]} rotation={[ang, 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.11, 0.11, 0.025, 24]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.45} roughness={0.28} />
          </mesh>
          <mesh position={[0.015, 0.075, 0]}>
            <sphereGeometry args={[0.018, 12, 12]} />
            <meshStandardMaterial color="#f59e0b" />
          </mesh>
        </group>
      </group>
    );
  }

  const q = s.q?.[idx] ?? 0;
  return (
    <group position={[0, 0, 0.24]}>
      <mesh castShadow>
        <boxGeometry args={[0.08, 0.08, 0.08]} />
        <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.35} />
      </mesh>
      <group rotation={[0, q, 0]}>
        <CylinderLink start={[0, 0, 0]} end={[0, 0, -0.2]} radius={0.016} color="#38bdf8" />
        <mesh position={[0, 0, -0.2]} castShadow>
          <sphereGeometry args={[0.032, 18, 18]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.45} roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

export const MathMotionAnimator = memo(function MathMotionAnimator({
  simResult,
  params,
  onPatchParams,
}: Props) {
  const n = simResult.t.length;
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1.0);
  const cursorRef = useRef(0);

  useEffect(() => {
    cursorRef.current = 0;
    setFrameIdx(0);
    setPlaying(true);
  }, [simResult]);

  const kind = simResult.target_controller_kind;
  const s = simResult.series;
  const idx = Math.max(0, Math.min(n - 1, frameIdx));
  const curT = simResult.t[idx] ?? 0;
  const totalDur = n >= 2 ? Math.max(0.2, simResult.t[n - 1] - simResult.t[0]) : 1.0;

  const isArm3D = kind === "arm_3d_ik" || (Array.isArray(s.q1) && Array.isArray(s.q2) && Array.isArray(s.q3));
  const isArm2D = !isArm3D && (kind === "arm_2dof_ik" || kind === "arm_2dof_fk" || (Array.isArray(s.q1) && Array.isArray(s.q2)));
  const isQuad = kind === "quadcopter_3d" || (Array.isArray(s.z) && Array.isArray(s.pitch) && Array.isArray(s.roll));
  const isBalancer = kind === "balancing_lqr" || (Array.isArray(s.theta) && Array.isArray(s.x));
  const isMobile = kind === "diff_drive" || kind === "mecanum" || (Array.isArray(s.x) && Array.isArray(s.y) && Array.isArray(s.psi));
  const isMotor = kind === "motor_pid" || (Array.isArray(s.w) && !isArm3D && !isArm2D && !isMobile && !isQuad);

  let cameraPos: [number, number, number] = [0.78, -0.78, 0.58];
  let modeTitle = "Mô phỏng 3D Cơ cấu (Three.js + RK4)";
  let telemetry = `t = ${curT.toFixed(2)} s`;

  if (isArm3D) {
    cameraPos = [0.76, -0.76, 0.58];
    modeTitle = "Mô phỏng 3D Cánh tay Robot 4-DOF (Động học ngược IK 3D)";
    const ex = (s.ee_x?.[idx] ?? 0) * 1000;
    const ey = (s.ee_y?.[idx] ?? 0) * 1000;
    const ez = (s.ee_z?.[idx] ?? 0) * 1000;
    telemetry = `t=${curT.toFixed(2)}s | q1=${(((s.q1?.[idx] ?? 0) * 180) / Math.PI).toFixed(0)}° q2=${(((s.q2?.[idx] ?? 0) * 180) / Math.PI).toFixed(0)}° q3=${(((s.q3?.[idx] ?? 0) * 180) / Math.PI).toFixed(0)}° | EE=(${ex.toFixed(0)}, ${ey.toFixed(0)}, ${ez.toFixed(0)}) mm`;
  } else if (isArm2D) {
    cameraPos = [0.65, -0.75, 0.45];
    modeTitle = "Mô phỏng 3D Cánh tay Robot 2-DOF (FK / IK)";
    telemetry = `t=${curT.toFixed(2)}s | q1=${(((s.q1?.[idx] ?? 0) * 180) / Math.PI).toFixed(1)}° | q2=${(((s.q2?.[idx] ?? 0) * 180) / Math.PI).toFixed(1)}° | EE=(${((s.ee_x?.[idx] ?? 0) * 1000).toFixed(0)}, ${((s.ee_y?.[idx] ?? 0) * 1000).toFixed(0)}) mm`;
  } else if (isQuad) {
    cameraPos = [2.4, -2.4, 2.0];
    modeTitle = "Mô phỏng 3D Drone Quadcopter (Bay bám Waypoint PID)";
    telemetry = `t=${curT.toFixed(2)}s | Pos=(${(s.x?.[idx] ?? 0).toFixed(2)}, ${(s.y?.[idx] ?? 0).toFixed(2)}, ${(s.z?.[idx] ?? 0).toFixed(2)}) m | Pitch=${(((s.pitch?.[idx] ?? 0) * 180) / Math.PI).toFixed(1)}° Roll=${(((s.roll?.[idx] ?? 0) * 180) / Math.PI).toFixed(1)}°`;
  } else if (isBalancer) {
    cameraPos = [0.75, -0.95, 0.45];
    modeTitle = "Mô phỏng 3D Robot 2 bánh Tự cân bằng (LQR)";
    telemetry = `t=${curT.toFixed(2)}s | x=${((s.x?.[idx] ?? 0) * 100).toFixed(1)} cm | theta=${(((s.theta?.[idx] ?? 0) * 180) / Math.PI).toFixed(1)}°`;
  } else if (isMobile) {
    cameraPos = [1.8, -1.8, 1.5];
    modeTitle = "Mô phỏng 3D Robot Di động (Vi sai / Mecanum)";
    telemetry = `t=${curT.toFixed(2)}s | X=${(s.x?.[idx] ?? 0).toFixed(2)} m | Y=${(s.y?.[idx] ?? 0).toFixed(2)} m | Yaw=${(((s.psi?.[idx] ?? 0) * 180) / Math.PI).toFixed(0)}°`;
  } else if (isMotor) {
    cameraPos = [0.5, -0.5, 0.36];
    modeTitle = "Mô phỏng 3D Động cơ DC (Rotor quay thực tế)";
    const w = s.w?.[idx] ?? 0;
    telemetry = `t=${curT.toFixed(2)}s | w=${w.toFixed(1)} rad/s (${((w * 60) / (2 * Math.PI)).toFixed(0)} RPM) | u=${(s.u?.[idx] ?? 0).toFixed(2)} V`;
  }

  return (
    <div className="section-card" style={{ gap: 6, borderColor: "rgba(56,189,248,0.4)" }}>
      <div className="section-header" style={{ flexWrap: "wrap", gap: 6 }}>
        <div className="section-title" style={{ color: "#7dd3fc" }}>
          <Box size={12} /> {modeTitle}
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          {(isArm3D || isArm2D) && params.elbow_sign !== undefined && onPatchParams && (
            <button
              className="tool-btn"
              style={{ fontSize: 10, padding: "2px 7px", borderColor: "#a78bfa", color: "#ddd6fe" }}
              onClick={() => {
                const nextSign = Number(params.elbow_sign ?? 1) >= 0 ? -1.0 : 1.0;
                onPatchParams({ elbow_sign: nextSign }, `Đã đổi nhánh nghiệm IK: ${nextSign >= 0 ? "Khuỷu xuống (+1)" : "Khuỷu lên (-1)"}`);
              }}
            >
              <RefreshCw size={10} /> {Number(params.elbow_sign) >= 0 ? "Khuỷu xuống" : "Khuỷu lên"}
            </button>
          )}
          <button className="tool-btn" style={{ fontSize: 10, padding: "2px 7px" }} onClick={() => setPlaying((v) => !v)}>
            {playing ? <Pause size={10} /> : <Play size={10} />} {playing ? "Tạm dừng" : "Phát"}
          </button>
          <button
            className="tool-btn"
            style={{ fontSize: 10, padding: "2px 6px" }}
            onClick={() => {
              cursorRef.current = 0;
              setFrameIdx(0);
            }}
            title="Về t = 0"
          >
            <RotateCcw size={10} />
          </button>
          {[0.5, 1, 2].map((sp) => (
            <button
              key={sp}
              className={`tool-btn ${speed === sp ? "active" : ""}`}
              style={{ fontSize: 9.5, padding: "2px 5px" }}
              onClick={() => setSpeed(sp)}
            >
              {sp}x
            </button>
          ))}
        </div>
      </div>

      {/* Real Interactive 3D WebGL Viewport (Orbit / Zoom / Pan) */}
      <div style={{ width: "100%", height: 290, borderRadius: 7, overflow: "hidden", border: "1px solid #1e293b", position: "relative" }}>
        <Canvas
          key={kind}
          shadows
          dpr={[1, 1.5]}
          camera={{ position: cameraPos, up: [0, 0, 1], fov: 42, near: 0.02, far: 100 }}
        >
          <color attach="background" args={["#090f1c"]} />
          <StudioEnvironment isLightBg={false} shadowExtent={4} shadowMapSize={512} />
          <mesh position={[0, 0, -0.002]} receiveShadow>
            <planeGeometry args={[12, 12]} />
            <shadowMaterial transparent opacity={0.35} />
          </mesh>
          <group rotation={[Math.PI / 2, 0, 0]}>
            <Grid
              args={[10, 10]}
              cellSize={isQuad || isMobile ? 0.5 : 0.1}
              sectionSize={isQuad || isMobile ? 1.0 : 0.5}
              cellColor="#1e293b"
              sectionColor="#334155"
              fadeDistance={8}
            />
          </group>
          <axesHelper args={[isQuad || isMobile ? 0.5 : 0.2]} />

          {(isArm3D || isArm2D) && (
            <RobotArm3DScene simResult={simResult} params={params} idx={idx} is3D={isArm3D} />
          )}
          {isQuad && <Quadcopter3DScene simResult={simResult} params={params} idx={idx} />}
          {isBalancer && <Balancer3DScene simResult={simResult} idx={idx} />}
          {isMobile && <MobileRover3DScene simResult={simResult} params={params} idx={idx} />}
          {!isArm3D && !isArm2D && !isQuad && !isBalancer && !isMobile && (
            <ServoOrMotor3DScene simResult={simResult} idx={idx} isMotor={isMotor} />
          )}

          <PlaybackDriver
            n={n}
            durationS={totalDur}
            playing={playing}
            speed={speed}
            cursorRef={cursorRef}
            onSyncIdx={setFrameIdx}
          />
          <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
        </Canvas>
        <div
          style={{
            position: "absolute",
            left: 8,
            bottom: 6,
            fontSize: 9.5,
            color: "#94a3b8",
            background: "rgba(9,15,28,0.8)",
            padding: "2px 6px",
            borderRadius: 4,
            pointerEvents: "none",
          }}
        >
          Chuột trái: Xoay 3D • Cuộn: Zoom • Chuột phải: Di chuyển
        </div>
      </div>

      {/* Quick Real-World 3D Scenario Controls */}
      {isArm3D && onPatchParams && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
          {[
            { label: "Điểm Gắp A", p: { x_target: 0.28, y_target: 0.20, z_target: 0.18, traj_amp: 0 } },
            { label: "Điểm Đặt B", p: { x_target: -0.22, y_target: 0.24, z_target: 0.26, traj_amp: 0 } },
            { label: "Vươn cao C", p: { x_target: 0.22, y_target: -0.18, z_target: 0.44, traj_amp: 0 } },
            { label: "Quỹ đạo Hàn 3D", p: { x_target: 0.26, y_target: 0.0, z_target: 0.28, traj_amp: 0.09 } },
          ].map((wp) => (
            <button
              key={wp.label}
              className="btn"
              style={{ fontSize: 10, padding: "3px 7px" }}
              onClick={() => onPatchParams(wp.p, `Cánh tay 3D: Chạy kịch bản "${wp.label}"`)}
            >
              {wp.label}
            </button>
          ))}
        </div>
      )}

      {isQuad && onPatchParams && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
          {[
            { label: "Cất cánh thẳng (1.6m)", p: { x_ref: 0.0, y_ref: 0.0, z_ref: 1.6 } },
            { label: "Bay chéo (1.2, 0.8, 1.4m)", p: { x_ref: 1.2, y_ref: 0.8, z_ref: 1.4 } },
            { label: "Đổi hướng (-0.9, 1.1, 0.9m)", p: { x_ref: -0.9, y_ref: 1.1, z_ref: 0.9 } },
          ].map((wp) => (
            <button
              key={wp.label}
              className="btn"
              style={{ fontSize: 10, padding: "3px 7px" }}
              onClick={() => onPatchParams(wp.p, `Quadcopter 3D: Bay tới "${wp.label}"`)}
            >
              {wp.label}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 10.5 }}>
        <input
          type="range"
          min={0}
          max={Math.max(0, n - 1)}
          value={idx}
          onChange={(e) => {
            const v = Number(e.target.value);
            cursorRef.current = v;
            setFrameIdx(v);
            setPlaying(false);
          }}
          style={{ flex: 1 }}
        />
        <span style={{ fontFamily: "monospace", color: "#cbd5e1", whiteSpace: "nowrap" }}>{telemetry}</span>
      </div>
    </div>
  );
});
