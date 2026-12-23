import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Grid, Line, OrbitControls, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import {
  AlertTriangle,
  BookmarkPlus,
  Box,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Crosshair,
  Download,
  Gauge,
  Move,
  Pause,
  Play,
  Plus,
  Rotate3d,
  RotateCcw,
  Terminal,
  Trash2,
} from "lucide-react";
import { StudioEnvironment } from "./StudioEnvironment";
import { API_BASE } from "../utils/desktopBridge";
import type { AssemblySceneItem, MathSimResult } from "../types/robocad";

interface Obstacle3D {
  name: string;
  center_m: [number, number, number];
  size_m: [number, number, number];
}

interface HoveredJointInfo {
  index: number;
  name: string;
  joint_type: string;
  angle_label: string;
  torque_nm: number;
  util_pct: number;
  x: number;
  y: number;
}

interface DhLink {
  name: string;
  joint_type: "revolute" | "prismatic";
  a: number;
  d: number;
  alpha_deg: number;
  theta_offset_deg: number;
  mass_kg: number;
  q_min_deg: number;
  q_max_deg: number;
  max_vel_rps: number;
  max_torque_nm: number;
}

interface Waypoint3D {
  name: string;
  pos_m: [number, number, number];
  rpy_deg: [number, number, number];
  duration_s: number;
}

interface RoboticsPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  solve_orientation_default: boolean;
  default_space: "joint" | "cartesian";
  default_payload_kg: number;
  dh_links: DhLink[];
  waypoints: Waypoint3D[];
}

interface RoboticsFrame {
  t: number;
  q_rad: number[];
  q_deg: number[];
  joint_positions: [number, number, number][];
  joint_axes: [number, number, number][];
  ee_pos: [number, number, number];
  ee_rpy_deg: [number, number, number];
  ee_axes: [[number, number, number], [number, number, number], [number, number, number]];
  ee_matrix: number[][];
  tau: number[];
  manipulability: number;
  singularity: boolean;
  collision?: boolean;
}

interface LiveIkPreview {
  q_rad: number[];
  q_deg: number[];
  pos_err_mm: number;
  ori_err_deg: number;
  converged: boolean;
  iterations: number;
  manipulability: number;
  sigma_min: number;
  singularity_warning: boolean;
  joint_positions: [number, number, number][];
  joint_axes: [number, number, number][];
  ee_pos: [number, number, number];
  ee_rpy_deg: [number, number, number];
  ee_axes: [[number, number, number], [number, number, number], [number, number, number]];
  ee_matrix: number[][];
}

interface JointStat {
  index: number;
  name: string;
  joint_type: string;
  peak_torque_nm: number;
  rms_torque_nm: number;
  peak_vel_rpm: number;
  peak_power_w: number;
  limit_nm: number;
  torque_util_pct: number;
  limit_warning: boolean;
}

interface RoboticsPlanResult {
  name: string;
  dof: number;
  space: "joint" | "cartesian";
  solve_orientation: boolean;
  payload_kg: number;
  avoidance_rerouted?: boolean;
  collision_frames?: number;
  waypoints_solved: Array<Waypoint3D & { q_deg: number[]; pos_err_mm: number; ori_err_deg: number; converged: boolean }>;
  summary: {
    total_duration_s: number;
    sample_count: number;
    max_ik_err_mm: number;
    min_manipulability: number;
    singularity_frames: number;
    overall_peak_torque_nm: number;
    overall_peak_rpm: number;
    overall_peak_power_w: number;
  };
  joint_stats: JointStat[];
  frames: RoboticsFrame[];
  t: number[];
  q_deg_series: Record<string, number[]>;
  tau_series: Record<string, number[]>;
  code: {
    esp32_cpp: string;
    stm32_c: string;
    ros2_py: string;
    matlab_m: string;
  };
}

interface FirmwareSilResult {
  status: "PASSED" | "WARN" | "FAILED";
  backend_used: string;
  compile_time_ms: number;
  exec_time_ms: number;
  rmse_mm: number | null;
  max_err_mm: number | null;
  samples_checked: number;
  error: string | null;
  console_log: string;
}

type FwTarget = "esp32_cpp" | "stm32_c" | "ros2_py" | "matlab_m";

const CURVE_COLORS = ["#38bdf8", "#f59e0b", "#22c55e", "#a78bfa", "#f43f5e", "#2dd4bf"];
const _upAxis = new THREE.Vector3(0, 1, 0);

function axesToQuaternion(
  axes: [[number, number, number], [number, number, number], [number, number, number]]
): THREE.Quaternion {
  const vx = new THREE.Vector3(...axes[0]).normalize();
  const vy = new THREE.Vector3(...axes[1]).normalize();
  const vz = new THREE.Vector3(...axes[2]).normalize();
  const m = new THREE.Matrix4().makeBasis(vx, vy, vz);
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

function quatToZyxRpyDeg(q: THREE.Quaternion): [number, number, number] {
  const e = new THREE.Euler().setFromQuaternion(q, "ZYX");
  const r2d = 180 / Math.PI;
  return [
    Number((e.x * r2d).toFixed(1)),
    Number((e.y * r2d).toFixed(1)),
    Number((e.z * r2d).toFixed(1)),
  ];
}

function MachinedLinkSegment({
  start,
  end,
  radius,
  isPrismatic,
}: {
  start: [number, number, number];
  end: [number, number, number];
  radius: number;
  isPrismatic: boolean;
}) {
  const { mid, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const diff = b.clone().sub(a);
    const length = diff.length();
    if (length < 0.008) {
      return { mid: [0, 0, 0] as [number, number, number], quat: new THREE.Quaternion(), len: 0 };
    }
    const dir = diff.clone().divideScalar(length);
    const q = new THREE.Quaternion().setFromUnitVectors(_upAxis, dir);
    const m = a.clone().add(b).multiplyScalar(0.5);
    return { mid: [m.x, m.y, m.z] as [number, number, number], quat: q, len: length };
  }, [start, end]);

  if (len < 0.008) return null;

  if (isPrismatic) {
    return (
      <group position={mid} quaternion={quat}>
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[radius * 0.48, radius * 0.48, len, 18]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.14} />
        </mesh>
        <mesh position={[0, len * 0.25, 0]} castShadow>
          <boxGeometry args={[radius * 2.1, Math.min(0.06, len * 0.38), radius * 2.1]} />
          <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.35} />
        </mesh>
      </group>
    );
  }

  return (
    <group position={mid} quaternion={quat}>
      {/* Brushed anodized aluminum arm tube (UR-style) */}
      <mesh castShadow receiveShadow>
        <cylinderGeometry args={[radius * 0.86, radius, len, 22]} />
        <meshStandardMaterial color="#d8e1ec" metalness={0.45} roughness={0.32} />
      </mesh>
      {/* Dark end collars */}
      <mesh position={[0, len * 0.46, 0]}>
        <cylinderGeometry args={[radius * 1.06, radius * 1.06, Math.min(0.018, len * 0.14), 22]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, -len * 0.46, 0]}>
        <cylinderGeometry args={[radius * 1.1, radius * 1.1, Math.min(0.018, len * 0.14), 22]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

function ActuatorDrum({
  position,
  axis,
  radius,
  height,
  accentColor,
  isPrismatic,
  onPointerOver,
  onPointerMove,
  onPointerOut,
}: {
  position: [number, number, number];
  axis: [number, number, number];
  radius: number;
  height: number;
  accentColor: string;
  isPrismatic: boolean;
  onPointerOver?: (e: { clientX: number; clientY: number; stopPropagation: () => void }) => void;
  onPointerMove?: (e: { clientX: number; clientY: number; stopPropagation: () => void }) => void;
  onPointerOut?: (e: { stopPropagation: () => void }) => void;
}) {
  const quat = useMemo(() => {
    const v = new THREE.Vector3(...axis);
    if (v.lengthSq() < 1e-6) return new THREE.Quaternion();
    v.normalize();
    return new THREE.Quaternion().setFromUnitVectors(_upAxis, v);
  }, [axis]);

  if (isPrismatic) {
    return (
      <group
        position={position}
        quaternion={quat}
        onPointerOver={onPointerOver}
        onPointerMove={onPointerMove}
        onPointerOut={onPointerOut}
      >
        <mesh castShadow>
          <boxGeometry args={[radius * 2.1, height * 1.15, radius * 2.1]} />
          <meshStandardMaterial color="#334155" metalness={0.55} roughness={0.32} />
        </mesh>
        <mesh position={[0, height * 0.58, 0]}>
          <boxGeometry args={[radius * 2.25, 0.008, radius * 2.25]} />
          <meshStandardMaterial color={accentColor} metalness={0.4} roughness={0.3} />
        </mesh>
      </group>
    );
  }

  return (
    <group
      position={position}
      quaternion={quat}
      onPointerOver={onPointerOver}
      onPointerMove={onPointerMove}
      onPointerOut={onPointerOut}
    >
      {/* Main harmonic-drive actuator drum aligned along real joint Z axis */}
      <mesh castShadow receiveShadow>
        <cylinderGeometry args={[radius, radius, height, 24]} />
        <meshStandardMaterial color="#334155" metalness={0.68} roughness={0.28} />
      </mesh>
      {/* Top & bottom anodized caps */}
      <mesh position={[0, height * 0.5 + 0.002, 0]} castShadow>
        <cylinderGeometry args={[radius * 0.94, radius * 0.98, 0.006, 24]} />
        <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.35} />
      </mesh>
      <mesh position={[0, -height * 0.5 - 0.002, 0]} castShadow>
        <cylinderGeometry args={[radius * 0.98, radius * 0.94, 0.006, 24]} />
        <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.35} />
      </mesh>
      {/* Industrial accent collar ring (UR cyan / wrist amber) */}
      <mesh position={[0, height * 0.36, 0]}>
        <cylinderGeometry args={[radius * 1.03, radius * 1.03, height * 0.14, 24]} />
        <meshStandardMaterial color={accentColor} metalness={0.35} roughness={0.28} />
      </mesh>
    </group>
  );
}

function FramePlaybackDriver({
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
  const lastRef = useRef(0);
  useFrame((_, delta) => {
    if (!playing || n < 2) return;
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const fps = (n - 1) / Math.max(0.2, durationS);
    let c = cursorRef.current + dt * speed * fps;
    if (c >= n - 1) c = 0;
    cursorRef.current = c;
    const now = performance.now();
    if (now - lastRef.current >= 28) {
      lastRef.current = now;
      onSyncIdx(Math.min(n - 1, Math.floor(c)));
    }
  });
  return null;
}

const MultiLinkChain3D = memo(function MultiLinkChain3D({
  dhLinks,
  presetId,
  jointPositions,
  jointAxes,
  eePos,
  eeAxes,
  singularity,
  trailPts,
  activeTrailPts,
  waypoints,
  qDeg,
  taus,
  jointStats,
  viewportRef,
  onHoverJoint,
}: {
  dhLinks: DhLink[];
  presetId: string;
  jointPositions: [number, number, number][];
  jointAxes: [number, number, number][];
  eePos: [number, number, number];
  eeAxes: [[number, number, number], [number, number, number], [number, number, number]];
  singularity: boolean;
  trailPts: [number, number, number][];
  activeTrailPts: [number, number, number][];
  waypoints: Waypoint3D[];
  qDeg: number[];
  taus: number[];
  jointStats: JointStat[];
  viewportRef: React.RefObject<HTMLDivElement | null>;
  onHoverJoint: React.Dispatch<React.SetStateAction<HoveredJointInfo | null>>;
}) {
  const isLeg = presetId.startsWith("leg_");
  const eeQuat = useMemo(() => axesToQuaternion(eeAxes), [eeAxes]);
  const axisLen = 0.08;
  const bolts = useMemo(() => {
    const out: [number, number][] = [];
    for (let k = 0; k < 6; k++) {
      const a = (k * 2 * Math.PI) / 6;
      out.push([Math.cos(a) * 0.072, Math.sin(a) * 0.072]);
    }
    return out;
  }, []);

  return (
    <group>
      {/* Bolted Industrial Pedestal Base (hidden for hanging legged robots) */}
      {!isLeg && (
        <group position={[0, 0, -0.02]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.086, 0.092, 0.026, 32]} />
            <meshStandardMaterial color="#1e293b" metalness={0.68} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, 0.014]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.056, 0.064, 0.022, 28]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.3} />
          </mesh>
          {bolts.map(([bx, by], bi) => (
            <mesh key={bi} position={[bx, by, 0.015]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.0055, 0.0055, 0.006, 6]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
            </mesh>
          ))}
        </group>
      )}

      {/* Machined Aluminum Links connecting consecutive DH origins */}
      {jointPositions.slice(0, -1).map((p0, i) => {
        const p1 = jointPositions[i + 1];
        const link = dhLinks[i];
        const isPrism = link?.joint_type === "prismatic";
        const rad = Math.max(0.012, 0.026 - i * 0.0022);
        return <MachinedLinkSegment key={`lnk_${i}`} start={p0} end={p1} radius={rad} isPrismatic={isPrism} />;
      })}

      {/* Axis-Aligned Harmonic-Drive Actuator Drums at every joint */}
      {jointPositions.slice(0, -1).map((p, i) => {
        const link = dhLinks[i];
        const ax = jointAxes[i] ?? [0, 0, 1];
        const isPrism = link?.joint_type === "prismatic";
        const r = Math.max(0.02, 0.042 - i * 0.0038);
        const h = Math.max(0.036, 0.068 - i * 0.0055);
        const accent = i >= Math.max(1, dhLinks.length - 2) ? "#f59e0b" : "#0ea5e9";
        const buildTip = (e: { clientX: number; clientY: number }): HoveredJointInfo => {
          const rect = viewportRef.current?.getBoundingClientRect();
          const qVal = qDeg[i] ?? 0;
          return {
            index: i,
            name: link?.name ?? `J${i + 1}`,
            joint_type: isPrism ? "Tịnh tiến (P)" : "Quay (R)",
            angle_label: isPrism ? `${(qVal * 1000).toFixed(1)} mm` : `${qVal.toFixed(1)} deg`,
            torque_nm: taus[i] ?? 0,
            util_pct: jointStats[i]?.torque_util_pct ?? 0,
            x: rect ? e.clientX - rect.left : e.clientX,
            y: rect ? e.clientY - rect.top : e.clientY,
          };
        };
        return (
          <ActuatorDrum
            key={`act_${i}`}
            position={p}
            axis={ax}
            radius={r}
            height={h}
            accentColor={accent}
            isPrismatic={isPrism}
            onPointerOver={(e) => {
              e.stopPropagation();
              onHoverJoint(buildTip(e));
            }}
            onPointerMove={(e) => {
              e.stopPropagation();
              onHoverJoint(buildTip(e));
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              onHoverJoint((prev) => (prev?.index === i ? null : prev));
            }}
          />
        );
      })}

      {/* Realistic End-Effector oriented with full SE(3) rotation */}
      <group position={eePos} quaternion={eeQuat}>
        {isLeg ? (
          <mesh castShadow>
            <sphereGeometry args={[0.024, 20, 20]} />
            <meshStandardMaterial color={singularity ? "#ef4444" : "#1e293b"} roughness={0.85} metalness={0.12} />
          </mesh>
        ) : (
          <group>
            {/* ISO tool flange */}
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.024, 0.024, 0.012, 22]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.82} roughness={0.22} />
            </mesh>
            {/* Robotiq-style parallel gripper housing */}
            <mesh position={[0, 0, 0.024]} castShadow>
              <boxGeometry args={[0.046, 0.032, 0.036]} />
              <meshStandardMaterial color={singularity ? "#dc2626" : "#1e293b"} metalness={0.5} roughness={0.34} />
            </mesh>
            {/* Left & Right machined finger jaws + rubber pads */}
            {[-0.018, 0.018].map((fx, fi) => (
              <group key={fi} position={[fx, 0, 0.06]}>
                <mesh castShadow>
                  <boxGeometry args={[0.008, 0.018, 0.042]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.24} />
                </mesh>
                <mesh position={[fx > 0 ? -0.004 : 0.004, 0, 0.01]}>
                  <boxGeometry args={[0.003, 0.016, 0.022]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.9} />
                </mesh>
              </group>
            ))}
          </group>
        )}
      </group>

      {/* Local End-Effector RGB Coordinate Triad (world-space lines from eePos) */}
      <Line points={[eePos, [eePos[0] + eeAxes[0][0] * axisLen, eePos[1] + eeAxes[0][1] * axisLen, eePos[2] + eeAxes[0][2] * axisLen]]} color="#ef4444" lineWidth={2.4} />
      <Line points={[eePos, [eePos[0] + eeAxes[1][0] * axisLen, eePos[1] + eeAxes[1][1] * axisLen, eePos[2] + eeAxes[1][2] * axisLen]]} color="#22c55e" lineWidth={2.4} />
      <Line points={[eePos, [eePos[0] + eeAxes[2][0] * axisLen, eePos[1] + eeAxes[2][1] * axisLen, eePos[2] + eeAxes[2][2] * axisLen]]} color="#3b82f6" lineWidth={2.4} />

      {/* Full faint + active glowing amber 3D trajectory trail */}
      {trailPts.length >= 2 && <Line points={trailPts} color="#475569" lineWidth={1.1} transparent opacity={0.45} />}
      {activeTrailPts.length >= 2 && <Line points={activeTrailPts} color="#f59e0b" lineWidth={2.6} />}

      {/* Target Waypoint Beacons */}
      {waypoints.map((wp, i) => (
        <group key={`wp_${i}`} position={wp.pos_m}>
          <mesh>
            <sphereGeometry args={[0.013, 14, 14]} />
            <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={0.55} transparent opacity={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
});

function MoveItTargetGizmo({
  initialPos,
  initialAxes,
  mode,
  converged,
  singularity,
  externalTargetPos,
  onDraggingChange,
  onPoseChange,
}: {
  initialPos: [number, number, number];
  initialAxes: [[number, number, number], [number, number, number], [number, number, number]];
  mode: "translate" | "rotate";
  converged: boolean;
  singularity: boolean;
  externalTargetPos: [number, number, number] | null;
  onDraggingChange: (dragging: boolean) => void;
  onPoseChange: (pos: [number, number, number], rpyDeg: [number, number, number], force?: boolean) => void;
}) {
  const [targetObj, setTargetObj] = useState<THREE.Group | null>(null);
  const lastEmitRef = useRef(0);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!targetObj || initializedRef.current) return;
    initializedRef.current = true;
    targetObj.position.set(initialPos[0], initialPos[1], initialPos[2]);
    targetObj.quaternion.copy(axesToQuaternion(initialAxes));
  }, [targetObj, initialPos, initialAxes]);

  useEffect(() => {
    if (!targetObj || !externalTargetPos) return;
    targetObj.position.set(externalTargetPos[0], externalTargetPos[1], externalTargetPos[2]);
  }, [targetObj, externalTargetPos]);

  const emitPose = (force = false) => {
    if (!targetObj) return;
    const now = performance.now();
    if (!force && now - lastEmitRef.current < 65) return;
    lastEmitRef.current = now;
    const pos: [number, number, number] = [
      Number(targetObj.position.x.toFixed(4)),
      Number(targetObj.position.y.toFixed(4)),
      Number(targetObj.position.z.toFixed(4)),
    ];
    const rpy = quatToZyxRpyDeg(targetObj.quaternion);
    onPoseChange(pos, rpy, force);
  };

  const markerColor = !converged || singularity ? "#ef4444" : "#22c55e";

  return (
    <>
      <group ref={setTargetObj}>
        <mesh>
          <sphereGeometry args={[0.022, 18, 18]} />
          <meshBasicMaterial color={markerColor} transparent opacity={0.34} depthWrite={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.029, 12, 12]} />
          <meshBasicMaterial color={markerColor} wireframe transparent opacity={0.75} />
        </mesh>
      </group>
      {targetObj && (
        <TransformControls
          object={targetObj}
          mode={mode}
          size={0.72}
          onMouseDown={() => onDraggingChange(true)}
          onMouseUp={() => {
            onDraggingChange(false);
            emitPose(true);
          }}
          onObjectChange={() => emitPose(false)}
        />
      )}
    </>
  );
}

function MultiSeriesSvgPlot({
  title,
  t,
  series,
  unit,
}: {
  title: string;
  t: number[];
  series: Record<string, number[]>;
  unit: string;
}) {
  const keys = Object.keys(series);
  if (t.length < 2 || keys.length === 0) return null;
  const w = 620;
  const h = 132;
  const padL = 48;
  const padR = 14;
  const padT = 22;
  const padB = 18;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const k of keys) {
    for (const v of series[k] ?? []) {
      if (v < minY) minY = v;
      if (v > maxY) maxY = v;
    }
  }
  if (!Number.isFinite(minY) || Math.abs(maxY - minY) < 1e-4) {
    minY = -1;
    maxY = 1;
  }
  const t0 = t[0];
  const t1 = Math.max(t0 + 1e-4, t[t.length - 1]);
  const toX = (tv: number) => padL + ((tv - t0) / (t1 - t0)) * (w - padL - padR);
  const toY = (yv: number) => h - padB - ((yv - minY) / (maxY - minY)) * (h - padT - padB);

  return (
    <div style={{ background: "#0a101d", border: "1px solid #1e293b", borderRadius: 7, padding: "4px 6px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 10.5, marginBottom: 2, flexWrap: "wrap", gap: 6 }}>
        <span style={{ fontWeight: 600, color: "#e2e8f0" }}>{title}</span>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
          {keys.map((k, idx) => (
            <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 9.5, color: "#cbd5e1" }}>
              <span style={{ width: 8, height: 2.5, background: CURVE_COLORS[idx % CURVE_COLORS.length], display: "inline-block" }} />
              {k}
            </span>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: 120 }}>
        <line x1={padL} y1={padT} x2={padL} y2={h - padB} stroke="#334155" />
        <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="#334155" />
        {minY < 0 && maxY > 0 && (
          <line x1={padL} y1={toY(0)} x2={w - padR} y2={toY(0)} stroke="#475569" strokeDasharray="3 3" strokeWidth={0.8} />
        )}
        <text x={4} y={padT + 5} fill="#64748b" fontSize="8.5">{maxY.toFixed(1)}</text>
        <text x={4} y={h - padB} fill="#64748b" fontSize="8.5">{minY.toFixed(1)}</text>
        <text x={w - padR - 24} y={h - 4} fill="#64748b" fontSize="8.5">{unit}</text>
        {keys.map((k, idx) => {
          const vals = series[k] ?? [];
          const pts = vals.map((v, i) => `${toX(t[i] ?? 0).toFixed(1)},${toY(v).toFixed(1)}`).join(" ");
          return <polyline key={k} fill="none" stroke={CURVE_COLORS[idx % CURVE_COLORS.length]} strokeWidth={1.6} points={pts} />;
        })}
      </svg>
    </div>
  );
}

export function RoboticsToolboxPanel({
  onStatus,
  onOpenTab6,
  onSyncMathSummary,
  assemblyItems = [],
}: {
  onStatus: (msg: string) => void;
  onOpenTab6?: () => void;
  onSyncMathSummary?: (summary: MathSimResult) => void;
  assemblyItems?: AssemblySceneItem[];
}) {
  const [presets, setPresets] = useState<RoboticsPreset[]>([]);
  const [presetId, setPresetId] = useState("arm_6dof_ur_mini");
  const [robotName, setRobotName] = useState("Cánh tay công nghiệp 6-DOF (UR-Mini)");
  const [dhLinks, setDhLinks] = useState<DhLink[]>([]);
  const [waypoints, setWaypoints] = useState<Waypoint3D[]>([]);
  const [space, setSpace] = useState<"joint" | "cartesian">("joint");
  const [solveOrientation, setSolveOrientation] = useState(true);
  const [payloadKg, setPayloadKg] = useState(0.45);
  const [showDhEditor, setShowDhEditor] = useState(false);
  const [showFormulas, setShowFormulas] = useState(true);

  const [planning, setPlanning] = useState(false);
  const [planResult, setPlanResult] = useState<RoboticsPlanResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Playback state
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1.0);
  const cursorRef = useRef(0);

  // MoveIt-style Interactive Marker & 3D Plane Click state
  const [teachMode, setTeachMode] = useState(false);
  const [gizmoMode, setGizmoMode] = useState<"translate" | "rotate">("translate");
  const [clickPlaceMode, setClickPlaceMode] = useState(false);
  const [gizmoDragging, setGizmoDragging] = useState(false);
  const [liveIkFrame, setLiveIkFrame] = useState<LiveIkPreview | null>(null);
  const [teachTargetPose, setTeachTargetPose] = useState<{ pos: [number, number, number]; rpy: [number, number, number] } | null>(null);
  const [extTargetPos, setExtTargetPos] = useState<[number, number, number] | null>(null);
  const [showReach, setShowReach] = useState(true);
  const [obstacles3D, setObstacles3D] = useState<Obstacle3D[]>([]);
  const [hoveredJoint, setHoveredJoint] = useState<HoveredJointInfo | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const ikInFlightRef = useRef(false);
  const fkInFlightRef = useRef(false);

  // Firmware codegen & SIL verification state
  const [fwTarget, setFwTarget] = useState<FwTarget>("esp32_cpp");
  const [fwDraft, setFwDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [silResult, setSilResult] = useState<FirmwareSilResult | null>(null);

  const runPlan = useCallback(
    async (opts?: {
      name?: string;
      dhLinks?: DhLink[];
      waypoints?: Waypoint3D[];
      space?: "joint" | "cartesian";
      solveOrientation?: boolean;
      payloadKg?: number;
      obstacles3d?: Obstacle3D[];
    }) => {
      const links = opts?.dhLinks ?? dhLinks;
      const wps = opts?.waypoints ?? waypoints;
      const obs = opts?.obstacles3d ?? obstacles3D;
      if (links.length === 0 || wps.length < 2) return;
      setPlanning(true);
      setErrorMsg(null);
      setSilResult(null);
      try {
        const res = await fetch(`${API_BASE}/api/mathlab/robotics/plan`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: opts?.name ?? robotName,
            dh_links: links,
            waypoints: wps,
            space: opts?.space ?? space,
            solve_orientation: opts?.solveOrientation ?? solveOrientation,
            payload_kg: opts?.payloadKg ?? payloadKg,
            dt_s: 0.025,
            obstacles_3d: obs,
          }),
        });
        if (!res.ok) {
          let detail = `HTTP ${res.status}`;
          try {
            const ej = await res.json();
            if (ej?.detail) detail = String(ej.detail);
          } catch {
            // ignore
          }
          setErrorMsg(detail);
          onStatus(`Robotics 3D lỗi: ${detail}`);
          return;
        }
        const data = (await res.json()) as RoboticsPlanResult;
        setPlanResult(data);
        cursorRef.current = 0;
        setFrameIdx(0);
        setPlaying(true);
        setTeachMode(false);
        setLiveIkFrame(null);
        if (onSyncMathSummary) {
          const maxRms = Math.max(...data.joint_stats.map((js) => js.rms_torque_nm), 0);
          onSyncMathSummary({
            name: `${data.name} (RNEA ${data.dof}-DOF)`,
            target_controller_kind: "robotics_3d_rne",
            params: {
              dof: data.dof,
              payload_kg: data.payload_kg,
              peak_rpm: data.summary.overall_peak_rpm,
              peak_power_w: data.summary.overall_peak_power_w,
            },
            states: [],
            t: data.t,
            series: data.tau_series,
            primary_state: data.joint_stats[0]?.name ?? "J1",
            ref_key: "",
            plot_y_keys: Object.keys(data.q_deg_series).slice(0, 3),
            phase_pair: [data.joint_stats[0]?.name ?? "J1", data.joint_stats[1]?.name ?? "J2"],
            metrics: {
              stable: data.summary.singularity_frames === 0,
              diverged: false,
              diverge_message: "",
              final_value: data.summary.overall_peak_torque_nm,
              peak_value: data.summary.overall_peak_torque_nm,
              ref_value: null,
              overshoot_pct: 0,
              rise_time_s: null,
              settling_time_s: null,
              steady_state_error: Number((data.summary.max_ik_err_mm / 1000).toFixed(5)),
              peak_control: data.summary.overall_peak_torque_nm,
              rms_control: Number(maxRms.toFixed(3)),
              sample_count: data.summary.sample_count,
              lqr_gains: null,
            },
            code: {
              matlab_m: data.code.matlab_m,
              cpp_h: data.code.stm32_c,
              python_py: data.code.ros2_py,
            },
          });
        }
        onStatus(
          `Robotics 3D: ${data.dof}-DOF (${data.space}) hoàn tất — Max IK err ${data.summary.max_ik_err_mm.toFixed(2)} mm | Peak Torque ${data.summary.overall_peak_torque_nm.toFixed(2)} N.m`
        );
      } catch {
        setErrorMsg("Không kết nối được Python Sidecar (127.0.0.1:18472).");
      } finally {
        setPlanning(false);
      }
    },
    [dhLinks, obstacles3D, onStatus, onSyncMathSummary, payloadKg, robotName, solveOrientation, space, waypoints]
  );

  // Load presets once & auto-plan 6-DOF Arm
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/api/mathlab/robotics/presets`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.presets?.length) return;
        const list = data.presets as RoboticsPreset[];
        setPresets(list);
        const first = list[0];
        setPresetId(first.id);
        setRobotName(first.name);
        setDhLinks(first.dh_links.map((l) => ({ ...l })));
        setWaypoints(first.waypoints.map((w) => ({ ...w, pos_m: [...w.pos_m] as [number, number, number], rpy_deg: [...w.rpy_deg] as [number, number, number] })));
        setSpace(first.default_space);
        setSolveOrientation(first.solve_orientation_default);
        setPayloadKg(first.default_payload_kg);
        runPlan({
          name: first.name,
          dhLinks: first.dh_links,
          waypoints: first.waypoints,
          space: first.default_space,
          solveOrientation: first.solve_orientation_default,
          payloadKg: first.default_payload_kg,
        });
      })
      .catch(() => {
        // ignore if offline
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!planResult) return;
    setFwDraft(planResult.code[fwTarget] || "");
  }, [planResult, fwTarget]);

  const solveLiveIk = useCallback(
    async (pos: [number, number, number], rpy: [number, number, number], force = false) => {
      if (dhLinks.length === 0) return;
      if (!force && ikInFlightRef.current) return;
      ikInFlightRef.current = true;
      setTeachTargetPose({ pos, rpy });
      try {
        const res = await fetch(`${API_BASE}/api/mathlab/robotics/ik`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dh_links: dhLinks,
            target_pos_m: pos,
            target_rpy_deg: rpy,
            q_init: liveIkFrame?.q_rad ?? planResult?.frames[frameIdx]?.q_rad ?? null,
            solve_orientation: solveOrientation && dhLinks.length >= 6,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as LiveIkPreview;
        setLiveIkFrame(data);
      } catch {
        // ignore transient errors while dragging
      } finally {
        ikInFlightRef.current = false;
      }
    },
    [dhLinks, frameIdx, liveIkFrame?.q_rad, planResult, solveOrientation]
  );

  const handleFkJogJoint = useCallback(
    async (jointIndex: number, rawValue: number) => {
      if (dhLinks.length === 0 || fkInFlightRef.current) return;
      const baseQ = liveIkFrame?.q_rad ?? planResult?.frames[frameIdx]?.q_rad ?? dhLinks.map(() => 0);
      const nextQ = [...baseQ];
      const lk = dhLinks[jointIndex];
      nextQ[jointIndex] = lk.joint_type === "prismatic" ? rawValue : (rawValue * Math.PI) / 180;
      fkInFlightRef.current = true;
      try {
        const res = await fetch(`${API_BASE}/api/mathlab/robotics/fk`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dh_links: dhLinks, q_rad: nextQ }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as Omit<LiveIkPreview, "pos_err_mm" | "ori_err_deg" | "converged" | "iterations">;
        setLiveIkFrame({
          ...data,
          pos_err_mm: 0,
          ori_err_deg: 0,
          converged: true,
          iterations: 0,
        });
        setTeachTargetPose({ pos: data.ee_pos, rpy: data.ee_rpy_deg });
        setExtTargetPos(data.ee_pos);
      } catch {
        // ignore transient errors
      } finally {
        fkInFlightRef.current = false;
      }
    },
    [dhLinks, frameIdx, liveIkFrame?.q_rad, planResult]
  );

  const handleToggleTeachMode = () => {
    if (teachMode) {
      setTeachMode(false);
      setClickPlaceMode(false);
      setLiveIkFrame(null);
      return;
    }
    const baseFrame =
      planResult && planResult.frames.length > 0
        ? planResult.frames[Math.min(planResult.frames.length - 1, Math.max(0, frameIdx))]
        : null;
    setPlaying(false);
    setTeachMode(true);
    if (baseFrame) {
      setTeachTargetPose({ pos: baseFrame.ee_pos, rpy: baseFrame.ee_rpy_deg });
      setExtTargetPos(baseFrame.ee_pos);
      setLiveIkFrame({
        q_rad: baseFrame.q_rad,
        q_deg: baseFrame.q_deg,
        pos_err_mm: 0,
        ori_err_deg: 0,
        converged: true,
        iterations: 0,
        manipulability: baseFrame.manipulability,
        sigma_min: 0.1,
        singularity_warning: baseFrame.singularity,
        joint_positions: baseFrame.joint_positions,
        joint_axes: baseFrame.joint_axes,
        ee_pos: baseFrame.ee_pos,
        ee_rpy_deg: baseFrame.ee_rpy_deg,
        ee_axes: baseFrame.ee_axes,
        ee_matrix: baseFrame.ee_matrix,
      });
    }
  };

  const handleSaveTaughtWaypoint = () => {
    const pose = teachTargetPose ?? (liveIkFrame ? { pos: liveIkFrame.ee_pos, rpy: liveIkFrame.ee_rpy_deg } : null);
    if (!pose) return;
    const wp: Waypoint3D = {
      name: `Teach_${waypoints.length + 1}`,
      pos_m: [Number(pose.pos[0].toFixed(3)), Number(pose.pos[1].toFixed(3)), Number(pose.pos[2].toFixed(3))],
      rpy_deg: [Number(pose.rpy[0].toFixed(1)), Number(pose.rpy[1].toFixed(1)), Number(pose.rpy[2].toFixed(1))],
      duration_s: 1.1,
    };
    setWaypoints((prev) => [...prev, wp]);
    onStatus(`Đã lưu điểm dạy "${wp.name}" (${(wp.pos_m[0] * 1000).toFixed(0)}, ${(wp.pos_m[1] * 1000).toFixed(0)}, ${(wp.pos_m[2] * 1000).toFixed(0)}) mm`);
  };

  const handleSelectPreset = (id: string) => {
    const p = presets.find((x) => x.id === id);
    if (!p) return;
    setPresetId(p.id);
    setRobotName(p.name);
    const links = p.dh_links.map((l) => ({ ...l }));
    const wps = p.waypoints.map((w) => ({
      ...w,
      pos_m: [...w.pos_m] as [number, number, number],
      rpy_deg: [...w.rpy_deg] as [number, number, number],
    }));
    setDhLinks(links);
    setWaypoints(wps);
    setSpace(p.default_space);
    setSolveOrientation(p.solve_orientation_default);
    setPayloadKg(p.default_payload_kg);
    setTeachMode(false);
    setClickPlaceMode(false);
    setLiveIkFrame(null);
    runPlan({
      name: p.name,
      dhLinks: links,
      waypoints: wps,
      space: p.default_space,
      solveOrientation: p.solve_orientation_default,
      payloadKg: p.default_payload_kg,
    });
  };

  const handleVerifyFirmware = async () => {
    if (!planResult || verifying) return;
    setVerifying(true);
    try {
      const codeToCheck = fwTarget === "stm32_c" ? fwDraft : planResult.code.stm32_c;
      const res = await fetch(`${API_BASE}/api/mathlab/robotics/verify-firmware`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stm32_header_code: codeToCheck,
          ref_frames: planResult.frames,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as FirmwareSilResult;
      setSilResult(data);
      onStatus(
        data.status === "PASSED"
          ? `Firmware SIL ĐẠT (g++): RMSE=${data.rmse_mm} mm, Max Err=${data.max_err_mm} mm (${data.compile_time_ms} ms)`
          : `Firmware SIL ${data.status}: ${data.error ?? `Max Err ${data.max_err_mm} mm`}`
      );
    } catch {
      onStatus("Không kiểm chứng được firmware C++ (kiểm tra sidecar).");
    } finally {
      setVerifying(false);
    }
  };

  const handleCopyFw = async () => {
    if (!fwDraft) return;
    try {
      await navigator.clipboard.writeText(fwDraft);
      setCopied(true);
      onStatus(`Đã sao chép code firmware (${fwTarget}).`);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleExportFw = async () => {
    if (!fwDraft) return;
    const extMap: Record<FwTarget, string> = {
      esp32_cpp: "ino",
      stm32_c: "h",
      ros2_py: "py",
      matlab_m: "m",
    };
    try {
      const res = await fetch(`${API_BASE}/api/mathlab/export-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: fwDraft,
          filename: `robocad_${presetId}`,
          ext: extMap[fwTarget],
        }),
      });
      if (!res.ok) throw new Error("export failed");
      const data = await res.json();
      onStatus(`Đã xuất firmware tại ${data.path} (${data.size_bytes} bytes)`);
    } catch {
      onStatus("Xuất file firmware thất bại.");
    }
  };

  const playbackFrame =
    planResult && planResult.frames.length > 0
      ? planResult.frames[Math.min(planResult.frames.length - 1, Math.max(0, frameIdx))]
      : null;

  const displayJointPositions = teachMode && liveIkFrame ? liveIkFrame.joint_positions : playbackFrame?.joint_positions ?? [];
  const displayJointAxes = teachMode && liveIkFrame ? liveIkFrame.joint_axes : playbackFrame?.joint_axes ?? [];
  const displayEePos = teachMode && liveIkFrame ? liveIkFrame.ee_pos : playbackFrame?.ee_pos ?? [0, 0, 0];
  const displayEeRpy = teachMode && liveIkFrame ? liveIkFrame.ee_rpy_deg : playbackFrame?.ee_rpy_deg ?? [0, 0, 0];
  const displayEeAxes = teachMode && liveIkFrame ? liveIkFrame.ee_axes : playbackFrame?.ee_axes ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const displayEeMatrix = teachMode && liveIkFrame ? liveIkFrame.ee_matrix : playbackFrame?.ee_matrix ?? null;
  const displayManip = teachMode && liveIkFrame ? liveIkFrame.manipulability : playbackFrame?.manipulability ?? 0;
  const displaySingular = teachMode && liveIkFrame ? liveIkFrame.singularity_warning : Boolean(playbackFrame?.singularity);
  const displayQDeg = teachMode && liveIkFrame ? liveIkFrame.q_deg : playbackFrame?.q_deg ?? [];
  const displayTaus = playbackFrame?.tau ?? [];
  const maxReachRadius = useMemo(
    () => dhLinks.reduce((acc, lk) => acc + Math.hypot(lk.a, lk.joint_type === "prismatic" ? lk.q_max_deg : lk.d) * 0.85, 0),
    [dhLinks]
  );

  const trailPts = useMemo<[number, number, number][]>(() => {
    if (!planResult) return [];
    return planResult.frames.map((f) => f.ee_pos);
  }, [planResult]);

  const activeTrailPts = teachMode ? [] : trailPts.slice(0, Math.max(2, frameIdx + 1));

  return (
    <div style={{ flex: 1, display: "flex", minHeight: 0, overflow: "hidden" }}>
      {/* LEFT SIDEBAR: Robot Preset, DH Table & 3D Waypoints */}
      <aside className="sidebar" style={{ width: 328, gap: 8, overflowY: "auto" }}>
        <div className="section-card">
          <div className="section-title">
            <Box size={13} /> Thư viện Robot 3D (DH Rigid-Body)
          </div>
          <select className="select" value={presetId} onChange={(e) => handleSelectPreset(e.target.value)}>
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <div style={{ fontSize: 10.5, color: "#94a3b8", lineHeight: 1.4 }}>
            {presets.find((p) => p.id === presetId)?.description}
          </div>
          <div style={{ display: "flex", gap: 4, marginTop: 2 }}>
            <button
              className="btn"
              style={{ flex: 1, fontSize: 10, padding: "4px 6px", borderColor: "#38bdf8", color: "#7dd3fc" }}
              disabled={assemblyItems.length < 2 || planning}
              onClick={async () => {
                try {
                  const res = await fetch(`${API_BASE}/api/mathlab/robotics/from-assembly`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      items: assemblyItems.map((it) => ({
                        name: it.name,
                        category: it.category,
                        pos_mm: it.pos_mm,
                        mass_g: it.mass_g,
                        hidden: it.hidden,
                      })),
                    }),
                  });
                  if (!res.ok) throw new Error("fail");
                  const data = await res.json();
                  setRobotName(data.name);
                  setDhLinks(data.dh_links);
                  setWaypoints(data.waypoints);
                  setPayloadKg(data.payload_kg);
                  runPlan({ name: data.name, dhLinks: data.dh_links, waypoints: data.waypoints, payloadKg: data.payload_kg });
                  onStatus(`Đã nạp chuỗi động học ${data.dh_links.length}-DOF từ Tab 3 (Assembly).`);
                } catch {
                  onStatus("Không trích xuất được chuỗi DH từ Tab 3 (cần >= 2 chi tiết).");
                }
              }}
              title="Trích xuất khớp và khối lượng thật từ Tab 3 (Assembly)"
            >
              Nạp từ Tab 3
            </button>
            <button
              className="btn"
              style={{
                flex: 1,
                fontSize: 10,
                padding: "4px 6px",
                borderColor: obstacles3D.length > 0 ? "#ef4444" : "#f59e0b",
                color: obstacles3D.length > 0 ? "#fecaca" : "#fde68a",
              }}
              onClick={() => {
                const next: Obstacle3D[] =
                  obstacles3D.length > 0
                    ? []
                    : [{ name: "Wall_Divider", center_m: [0.24, 0.21, 0.14], size_m: [0.16, 0.04, 0.24] }];
                setObstacles3D(next);
                runPlan({ obstacles3d: next });
                onStatus(next.length > 0 ? "Đã đặt vật cản 3D — tự động vòng né va chạm." : "Đã gỡ vật cản 3D.");
              }}
            >
              {obstacles3D.length > 0 ? "Gỡ vật cản 3D" : "+ Vật cản 3D"}
            </button>
          </div>
          {planResult?.avoidance_rerouted && (
            <div style={{ fontSize: 10, color: "#86efac", padding: "3px 6px", borderRadius: 4, background: "rgba(20,83,45,0.28)", border: "1px solid rgba(34,197,94,0.4)" }}>
              MoveIt Avoidance: Đã tự động thêm điểm nâng né vật cản 3D.
            </div>
          )}
        </div>

        <div className="section-card">
          <div className="section-title">Cấu hình Quy hoạch &amp; Động lực học</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <label className="field-label">
              <span>Không gian quỹ đạo</span>
              <select className="select" value={space} onChange={(e) => setSpace(e.target.value as "joint" | "cartesian")}>
                <option value="joint">Joint Space (Mượt)</option>
                <option value="cartesian">Cartesian 3D (Thẳng)</option>
              </select>
            </label>
            <label className="field-label">
              <span>Tải trọng đầu (kg)</span>
              <input
                type="number"
                className="input"
                step={0.05}
                min={0}
                max={20}
                value={payloadKg}
                onChange={(e) => setPayloadKg(Number(e.target.value) || 0)}
              />
            </label>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#cbd5e1", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={solveOrientation}
              disabled={dhLinks.length < 6}
              onChange={(e) => setSolveOrientation(e.target.checked)}
            />
            Giải cả hướng 6-DOF (Roll / Pitch / Yaw) {dhLinks.length < 6 ? "(cần >= 6 DOF)" : ""}
          </label>
        </div>

        <div className="section-card">
          <div className="section-header">
            <div className="section-title">Điểm Waypoints 3D ({waypoints.length})</div>
            <button
              className="tool-btn"
              style={{ fontSize: 10 }}
              onClick={() => {
                const last = waypoints[waypoints.length - 1] ?? { pos_m: [0.2, 0.1, 0.2], rpy_deg: [180, 0, 0] };
                setWaypoints([
                  ...waypoints,
                  {
                    name: `WP${waypoints.length + 1}`,
                    pos_m: [Number((last.pos_m[0] - 0.04).toFixed(3)), Number((last.pos_m[1] + 0.04).toFixed(3)), last.pos_m[2]],
                    rpy_deg: [...last.rpy_deg] as [number, number, number],
                    duration_s: 1.0,
                  },
                ]);
              }}
            >
              <Plus size={10} /> Thêm
            </button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5, maxHeight: 190, overflowY: "auto" }}>
            {waypoints.map((wp, idx) => (
              <div key={idx} style={{ padding: "5px 6px", borderRadius: 5, background: "#0b111b", border: "1px solid #1e293b", display: "flex", flexDirection: "column", gap: 3 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 10.5 }}>
                  <b style={{ color: "#86efac" }}>{idx + 1}. {wp.name}</b>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    {idx > 0 && (
                      <input
                        type="number"
                        className="input"
                        style={{ width: 46, padding: "1px 3px", fontSize: 9.5 }}
                        step={0.1}
                        min={0.25}
                        value={wp.duration_s}
                        title="Thời gian đi tới điểm này (giây)"
                        onChange={(e) => {
                          const next = [...waypoints];
                          next[idx] = { ...wp, duration_s: Number(e.target.value) || 0.5 };
                          setWaypoints(next);
                        }}
                      />
                    )}
                    {idx > 0 && <span style={{ fontSize: 9.5, color: "#64748b" }}>s</span>}
                    {waypoints.length > 2 && (
                      <button
                        className="tool-btn"
                        style={{ padding: "1px 3px" }}
                        onClick={() => setWaypoints(waypoints.filter((_, j) => j !== idx))}
                      >
                        <Trash2 size={10} />
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 3 }}>
                  {(["X", "Y", "Z"] as const).map((axis, ai) => (
                    <label key={axis} style={{ fontSize: 9, color: "#94a3b8", display: "flex", alignItems: "center", gap: 2 }}>
                      {axis}
                      <input
                        type="number"
                        className="input"
                        style={{ padding: "1px 3px", fontSize: 9.5, width: "100%" }}
                        step={0.02}
                        value={wp.pos_m[ai]}
                        onChange={(e) => {
                          const next = [...waypoints];
                          const p = [...wp.pos_m] as [number, number, number];
                          p[ai] = Number(e.target.value) || 0;
                          next[idx] = { ...wp, pos_m: p };
                          setWaypoints(next);
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="section-card">
          <button
            className="tool-btn"
            style={{ width: "100%", justifyContent: "space-between", fontWeight: 600, fontSize: 11 }}
            onClick={() => setShowDhEditor((v) => !v)}
          >
            <span>Bảng tham số DH ({dhLinks.length} khớp)</span>
            {showDhEditor ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
          {showDhEditor && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 4, maxHeight: 190, overflowY: "auto" }}>
              {dhLinks.map((lk, idx) => (
                <div key={idx} style={{ padding: "4px 5px", borderRadius: 4, background: "#0b111b", border: "1px solid #1e293b", fontSize: 9.5 }}>
                  <div style={{ fontWeight: 600, color: "#7dd3fc", marginBottom: 2 }}>
                    {lk.name} ({lk.joint_type === "prismatic" ? "P" : "R"})
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 2 }}>
                    {(["a", "d", "alpha_deg", "mass_kg"] as const).map((field) => (
                      <label key={field} style={{ display: "flex", flexDirection: "column", color: "#94a3b8" }}>
                        <span>{field === "alpha_deg" ? "alp" : field === "mass_kg" ? "m(kg)" : field}</span>
                        <input
                          type="number"
                          className="input"
                          style={{ padding: "1px 2px", fontSize: 9 }}
                          step={field === "alpha_deg" ? 15 : 0.01}
                          value={lk[field]}
                          onChange={(e) => {
                            const next = [...dhLinks];
                            next[idx] = { ...lk, [field]: Number(e.target.value) || 0 };
                            setDhLinks(next);
                          }}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <button className="btn btn-primary" style={{ width: "100%", padding: "8px 10px" }} disabled={planning} onClick={() => runPlan()}>
          <Play size={13} /> {planning ? "Đang giải IK 6-DOF & RNEA..." : "Chạy Quy hoạch 3D & RNEA"}
        </button>

        {errorMsg && (
          <div style={{ padding: "7px 9px", borderRadius: 6, background: "rgba(239,68,68,0.14)", border: "1px solid rgba(239,68,68,0.45)", color: "#fecaca", fontSize: 10.5 }}>
            {errorMsg}
          </div>
        )}
      </aside>

      {/* CENTER: Industrial 3D Viewport + MoveIt Teach Bar + Live Formulas & Matrix T_0N + RNE Table */}
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflowY: "auto", padding: 10, gap: 8 }}>
        <div className="section-card" style={{ gap: 6, borderColor: teachMode ? "rgba(34,197,94,0.5)" : "rgba(56,189,248,0.4)" }}>
          <div className="section-header" style={{ flexWrap: "wrap", gap: 6 }}>
            <div className="section-title" style={{ color: teachMode ? "#86efac" : "#7dd3fc" }}>
              <Box size={13} /> {teachMode ? "Chế độ MoveIt — Kéo đầu kẹp 3D để dạy điểm (Live IK)" : `Mô phỏng 3D Robot ${planResult ? `${planResult.dof}-DOF` : ""} — SE(3) & Quỹ đạo Quintic`}
            </div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
              <button
                className={`tool-btn ${showReach ? "active" : ""}`}
                style={{ fontSize: 10, padding: "2px 6px" }}
                onClick={() => setShowReach((v) => !v)}
                title="Hiện/ẩn khối cầu tầm với không gian làm việc"
              >
                Tầm với
              </button>
              <button
                className={`tool-btn ${teachMode ? "active" : ""}`}
                style={{
                  fontSize: 10,
                  padding: "2px 7px",
                  borderColor: teachMode ? "#22c55e" : "#38bdf8",
                  color: teachMode ? "#86efac" : "#7dd3fc",
                }}
                onClick={handleToggleTeachMode}
                title="Bật/tắt kéo trực tiếp đầu kẹp 3D giống MoveIt Interactive Marker"
              >
                <Move size={11} /> {teachMode ? "Đang kéo MoveIt" : "Kéo đầu kẹp (MoveIt)"}
              </button>
              {teachMode && (
                <>
                  <button
                    className={`tool-btn ${gizmoMode === "translate" ? "active" : ""}`}
                    style={{ fontSize: 10, padding: "2px 6px" }}
                    onClick={() => setGizmoMode("translate")}
                  >
                    <Move size={10} /> XYZ
                  </button>
                  <button
                    className={`tool-btn ${gizmoMode === "rotate" ? "active" : ""}`}
                    style={{ fontSize: 10, padding: "2px 6px" }}
                    onClick={() => setGizmoMode("rotate")}
                  >
                    <Rotate3d size={10} /> RPY
                  </button>
                  <button
                    className={`tool-btn ${clickPlaceMode ? "active" : ""}`}
                    style={{ fontSize: 10, padding: "2px 6px" }}
                    onClick={() => setClickPlaceMode((v) => !v)}
                    title="Click lên mặt sàn 3D để dời nhanh điểm đích tới (X, Y) đó"
                  >
                    <Crosshair size={10} /> Chấm 3D
                  </button>
                </>
              )}
              {!teachMode && (
                <>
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
                </>
              )}
            </div>
          </div>

          <div
            ref={viewportRef}
            onPointerLeave={() => setHoveredJoint(null)}
            style={{ width: "100%", height: 340, borderRadius: 7, overflow: "hidden", border: "1px solid #1e293b", position: "relative" }}
          >
            <Canvas shadows dpr={[1, 1.5]} camera={{ position: [0.80, -0.80, 0.56], up: [0, 0, 1], fov: 42, near: 0.02, far: 50 }}>
              <color attach="background" args={["#090f1c"]} />
              <StudioEnvironment isLightBg={false} shadowExtent={3} shadowMapSize={512} />
              <mesh
                position={[0, 0, -0.036]}
                receiveShadow
                onClick={(e) => {
                  if (!teachMode || !clickPlaceMode) return;
                  e.stopPropagation();
                  const zKeep = teachTargetPose?.pos[2] ?? displayEePos[2] ?? 0.2;
                  const nextPos: [number, number, number] = [
                    Number(e.point.x.toFixed(4)),
                    Number(e.point.y.toFixed(4)),
                    Number(zKeep.toFixed(4)),
                  ];
                  const nextRpy = teachTargetPose?.rpy ?? displayEeRpy;
                  setExtTargetPos(nextPos);
                  solveLiveIk(nextPos, nextRpy, true);
                  onStatus(`Chấm 3D: đặt điểm đích (${(nextPos[0] * 1000).toFixed(0)}, ${(nextPos[1] * 1000).toFixed(0)}, ${(nextPos[2] * 1000).toFixed(0)}) mm`);
                }}
              >
                <planeGeometry args={[8, 8]} />
                <shadowMaterial transparent opacity={0.34} />
              </mesh>
              <group position={[0, 0, -0.035]} rotation={[Math.PI / 2, 0, 0]}>
                <Grid args={[4, 4]} cellSize={0.1} sectionSize={0.5} cellColor="#1e293b" sectionColor="#334155" fadeDistance={4} />
              </group>
              <axesHelper args={[0.18]} />
              {showReach && maxReachRadius > 0.08 && (
                <mesh position={[0, 0, dhLinks[0]?.d ? Math.abs(dhLinks[0].d) * 0.6 : 0]}>
                  <sphereGeometry args={[maxReachRadius, 24, 18]} />
                  <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.1} depthWrite={false} />
                </mesh>
              )}
              {obstacles3D.map((obs, oi) => (
                <mesh key={`obs_${oi}`} position={obs.center_m} castShadow>
                  <boxGeometry args={obs.size_m} />
                  <meshStandardMaterial color="#ef4444" transparent opacity={0.48} roughness={0.4} />
                </mesh>
              ))}
              {displayJointPositions.length >= 2 && (
                <MultiLinkChain3D
                  dhLinks={dhLinks}
                  presetId={presetId}
                  jointPositions={displayJointPositions}
                  jointAxes={displayJointAxes}
                  eePos={displayEePos}
                  eeAxes={displayEeAxes}
                  singularity={displaySingular}
                  trailPts={trailPts}
                  activeTrailPts={activeTrailPts}
                  waypoints={waypoints}
                  qDeg={displayQDeg}
                  taus={displayTaus}
                  jointStats={planResult?.joint_stats ?? []}
                  viewportRef={viewportRef}
                  onHoverJoint={setHoveredJoint}
                />
              )}
              {teachMode && playbackFrame && (
                <MoveItTargetGizmo
                  initialPos={displayEePos}
                  initialAxes={displayEeAxes}
                  mode={gizmoMode}
                  converged={liveIkFrame?.converged ?? true}
                  singularity={displaySingular}
                  externalTargetPos={extTargetPos}
                  onDraggingChange={setGizmoDragging}
                  onPoseChange={(pos, rpy, force) => solveLiveIk(pos, rpy, force)}
                />
              )}
              {!teachMode && planResult && (
                <FramePlaybackDriver
                  n={planResult.frames.length}
                  durationS={planResult.summary.total_duration_s}
                  playing={playing}
                  speed={speed}
                  cursorRef={cursorRef}
                  onSyncIdx={setFrameIdx}
                />
              )}
              <OrbitControls makeDefault enableDamping dampingFactor={0.08} enabled={!gizmoDragging} />
            </Canvas>
            {displaySingular && (
              <div
                style={{
                  position: "absolute",
                  top: 8,
                  right: 8,
                  padding: "3px 8px",
                  borderRadius: 5,
                  background: "rgba(185, 28, 28, 0.9)",
                  color: "#fef2f2",
                  fontSize: 10,
                  fontWeight: 700,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <AlertTriangle size={11} /> GẦN ĐIỂM KỲ DỊ (SINGULARITY)
              </div>
            )}
            <div style={{ position: "absolute", left: 8, bottom: 6, fontSize: 9.5, color: "#94a3b8", background: "rgba(9,15,28,0.8)", padding: "2px 6px", borderRadius: 4, pointerEvents: "none" }}>
              {teachMode
                ? clickPlaceMode
                  ? "Click trực tiếp lên sàn lưới 3D để chọn vị trí (X, Y) • Hoặc kéo mũi tên MoveIt"
                  : "Kéo mũi tên XYZ / vòng xoay RPY tại đầu kẹp để dạy điểm trực tiếp (Live IK)"
                : "Trục đầu kẹp RGB: X(đỏ) Y(xanh lá) Z(xanh dương) • Bấm 'Kéo đầu kẹp (MoveIt)' để dạy điểm"}
            </div>
            {hoveredJoint && !gizmoDragging && (
              <div
                style={{
                  position: "absolute",
                  left: Math.min(Math.max(10, hoveredJoint.x + 14), Math.max(10, (viewportRef.current?.clientWidth ?? 640) - 210)),
                  top: Math.min(Math.max(10, hoveredJoint.y + 12), Math.max(10, (viewportRef.current?.clientHeight ?? 340) - 64)),
                  zIndex: 30,
                  padding: "6px 9px",
                  borderRadius: 6,
                  background: "rgba(9, 14, 23, 0.92)",
                  border: "1px solid rgba(56, 189, 248, 0.55)",
                  pointerEvents: "none",
                  fontSize: 10,
                  color: "#e2e8f0",
                  minWidth: 175,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontWeight: 700, color: "#f8fafc" }}>
                  <span>{hoveredJoint.name}</span>
                  <span style={{ fontSize: 9, color: "#7dd3fc" }}>{hoveredJoint.joint_type}</span>
                </div>
                <div style={{ marginTop: 3, color: "#cbd5e1", fontFamily: "monospace", fontSize: 9.5 }}>
                  q={hoveredJoint.angle_label} | tau={hoveredJoint.torque_nm.toFixed(2)} N.m ({hoveredJoint.util_pct.toFixed(0)}%)
                </div>
              </div>
            )}
          </div>

          {/* MoveIt Teach Pendant Bar + Real-Time FK Joint Jog Sliders */}
          {teachMode && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 6,
                  padding: "6px 8px",
                  borderRadius: 6,
                  background: "rgba(20, 83, 45, 0.2)",
                  border: "1px solid rgba(34, 197, 94, 0.4)",
                  fontSize: 10.5,
                }}
              >
                <div style={{ fontFamily: "monospace", color: "#e2e8f0" }}>
                  EE: ({(displayEePos[0] * 1000).toFixed(0)}, {(displayEePos[1] * 1000).toFixed(0)}, {(displayEePos[2] * 1000).toFixed(0)}) mm |
                  RPY: ({displayEeRpy[0].toFixed(0)}, {displayEeRpy[1].toFixed(0)}, {displayEeRpy[2].toFixed(0)}) deg |{" "}
                  <b style={{ color: liveIkFrame?.converged ? "#86efac" : "#fca5a5" }}>
                    {liveIkFrame?.converged ? `IK ĐẠT (${liveIkFrame.pos_err_mm.toFixed(2)} mm)` : "NGOÀI TẦM VỚI"}
                  </b>
                </div>
                <div style={{ display: "inline-flex", gap: 5 }}>
                  <button className="btn" style={{ fontSize: 10, padding: "4px 8px", borderColor: "#22c55e", color: "#86efac" }} onClick={handleSaveTaughtWaypoint}>
                    <BookmarkPlus size={12} /> + Lưu thành Waypoint
                  </button>
                  <button className="btn btn-primary" style={{ fontSize: 10, padding: "4px 8px" }} disabled={planning} onClick={() => runPlan()}>
                    <Play size={11} /> Chạy Quỹ đạo (Plan &amp; Execute)
                  </button>
                </div>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                  gap: 6,
                  padding: "6px 8px",
                  borderRadius: 6,
                  background: "#080d18",
                  border: "1px solid #1e293b",
                }}
              >
                {dhLinks.map((lk, ji) => {
                  const isPrism = lk.joint_type === "prismatic";
                  const curVal = displayQDeg[ji] ?? 0;
                  return (
                    <label key={lk.name} style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 9.5, color: "#cbd5e1" }}>
                      <span style={{ display: "flex", justifyContent: "space-between" }}>
                        <b>{lk.name}</b>
                        <span style={{ fontFamily: "monospace", color: "#7dd3fc" }}>
                          {isPrism ? `${(curVal * 1000).toFixed(0)} mm` : `${curVal.toFixed(1)}°`}
                        </span>
                      </span>
                      <input
                        type="range"
                        min={lk.q_min_deg}
                        max={lk.q_max_deg}
                        step={isPrism ? 0.005 : 1}
                        value={curVal}
                        onChange={(e) => handleFkJogJoint(ji, Number(e.target.value))}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {!teachMode && planResult && playbackFrame && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 10 }}>
              <input
                type="range"
                min={0}
                max={Math.max(0, planResult.frames.length - 1)}
                value={frameIdx}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  cursorRef.current = v;
                  setFrameIdx(v);
                  setPlaying(false);
                }}
                style={{ flex: 1 }}
              />
              <span style={{ fontFamily: "monospace", color: "#cbd5e1", whiteSpace: "nowrap" }}>
                t={playbackFrame.t.toFixed(2)}s | EE=({(displayEePos[0] * 1000).toFixed(0)}, {(displayEePos[1] * 1000).toFixed(0)}, {(displayEePos[2] * 1000).toFixed(0)}) mm | w={displayManip.toFixed(4)}
              </span>
            </div>
          )}
        </div>

        {/* Live Math Formulas & SE(3) Transformation Matrix T_0N(q) */}
        <div className="section-card" style={{ gap: 6 }}>
          <button
            className="tool-btn"
            style={{ width: "100%", justifyContent: "space-between", fontWeight: 600, fontSize: 11, color: "#7dd3fc" }}
            onClick={() => setShowFormulas((v) => !v)}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Calculator size={13} /> Công thức Toán học &amp; Ma trận SE(3) T_0N(q) Live
            </span>
            {showFormulas ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
          {showFormulas && (
            <div style={{ display: "grid", gridTemplateColumns: "1.35fr 1fr", gap: 8, fontSize: 10 }}>
              <div style={{ background: "#080d18", border: "1px solid #1e293b", borderRadius: 6, padding: "6px 8px", fontFamily: "Consolas, monospace", lineHeight: 1.55, color: "#cbd5e1" }}>
                <div><b style={{ color: "#7dd3fc" }}>1. DH Transform:</b> T_i = Rot_z(theta_i) * Trans_z(d_i) * Trans_x(a_i) * Rot_x(alpha_i)</div>
                <div><b style={{ color: "#7dd3fc" }}>2. FK Chain:</b> T_0N(q) = T_1(q_1) * T_2(q_2) * ... * T_N(q_N)</div>
                <div><b style={{ color: "#7dd3fc" }}>3. DLS IK 6D:</b> dq = J^T * (J*J^T + lambda^2 * I)^(-1) * [p_d - p; e_w]</div>
                <div><b style={{ color: "#7dd3fc" }}>4. Quintic:</b> s(u) = 10u^3 - 15u^4 + 6u^5 (v = a = 0 tại 2 đầu)</div>
                <div><b style={{ color: "#7dd3fc" }}>5. RNEA:</b> tau = M(q)*ddq + C(q,dq)*dq + G(q) + J^T*F_payload</div>
              </div>
              <div style={{ background: "#080d18", border: "1px solid #1e293b", borderRadius: 6, padding: "6px 8px" }}>
                <div style={{ fontSize: 9.5, fontWeight: 700, color: "#94a3b8", marginBottom: 4 }}>
                  MA TRẬN T_0N(q) HIỆN TẠI (4x4 SE(3) — đơn vị mét)
                </div>
                {displayEeMatrix ? (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 2, fontFamily: "Consolas, monospace", fontSize: 9.5 }}>
                    {displayEeMatrix.flatMap((row, r) =>
                      row.map((val, c) => (
                        <span
                          key={`${r}_${c}`}
                          style={{
                            textAlign: "right",
                            padding: "1px 3px",
                            borderRadius: 3,
                            background: r < 3 && c === 3 ? "rgba(245,158,11,0.14)" : r < 3 && c < 3 ? "rgba(56,189,248,0.09)" : "transparent",
                            color: r < 3 && c === 3 ? "#fde68a" : r < 3 && c < 3 ? "#7dd3fc" : "#64748b",
                          }}
                        >
                          {val.toFixed(3)}
                        </span>
                      ))
                    )}
                  </div>
                ) : (
                  <div style={{ color: "#64748b", fontSize: 9.5 }}>Chưa có dữ liệu.</div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Summary KPIs + Per-Joint Coupled RNE Torque Table */}
        {planResult && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
              <div className="spec-chip">
                <div className="spec-k">Tổng thời gian</div>
                <div className="spec-v">{planResult.summary.total_duration_s.toFixed(2)} s</div>
              </div>
              <div className="spec-chip">
                <div className="spec-k">Sai số IK đỉnh</div>
                <div className="spec-v" style={{ color: planResult.summary.max_ik_err_mm < 1 ? "#86efac" : "#fde047" }}>
                  {planResult.summary.max_ik_err_mm.toFixed(2)} mm
                </div>
              </div>
              <div className="spec-chip">
                <div className="spec-k">Mô-men RNE đỉnh</div>
                <div className="spec-v">{planResult.summary.overall_peak_torque_nm.toFixed(2)} N.m</div>
              </div>
              <div className="spec-chip">
                <div className="spec-k">Tốc độ đỉnh</div>
                <div className="spec-v">{planResult.summary.overall_peak_rpm.toFixed(1)} RPM</div>
              </div>
              <div className="spec-chip">
                <div className="spec-k">Khung kỳ dị</div>
                <div className="spec-v" style={{ color: planResult.summary.singularity_frames === 0 ? "#86efac" : "#fca5a5" }}>
                  {planResult.summary.singularity_frames} / {planResult.summary.sample_count}
                </div>
              </div>
            </div>

            <div className="section-card" style={{ gap: 6 }}>
              <div className="section-header">
                <div className="section-title">
                  <Gauge size={13} /> Động lực học ngược liên kết (RNEA) — Tải từng khớp
                </div>
                {onOpenTab6 && (
                  <button className="tool-btn" style={{ fontSize: 10, color: "#7dd3fc", borderColor: "rgba(56,189,248,0.45)" }} onClick={onOpenTab6}>
                    Sang Tab 6 chọn động cơ
                  </button>
                )}
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10.5 }}>
                <thead>
                  <tr style={{ color: "#94a3b8", textAlign: "left", borderBottom: "1px solid #1e293b" }}>
                    <th style={{ padding: "3px 4px" }}>Khớp</th>
                    <th style={{ padding: "3px 4px" }}>Đỉnh (N.m / N)</th>
                    <th style={{ padding: "3px 4px" }}>RMS</th>
                    <th style={{ padding: "3px 4px" }}>RPM đỉnh</th>
                    <th style={{ padding: "3px 4px" }}>Công suất (W)</th>
                    <th style={{ padding: "3px 4px" }}>% Giới hạn</th>
                  </tr>
                </thead>
                <tbody>
                  {planResult.joint_stats.map((js) => (
                    <tr key={js.name} style={{ borderBottom: "1px solid #111827" }}>
                      <td style={{ padding: "3px 4px", fontWeight: 600, color: "#e2e8f0" }}>{js.name}</td>
                      <td style={{ padding: "3px 4px", fontFamily: "monospace" }}>{js.peak_torque_nm.toFixed(2)}</td>
                      <td style={{ padding: "3px 4px", fontFamily: "monospace", color: "#94a3b8" }}>{js.rms_torque_nm.toFixed(2)}</td>
                      <td style={{ padding: "3px 4px", fontFamily: "monospace" }}>{js.peak_vel_rpm.toFixed(1)}</td>
                      <td style={{ padding: "3px 4px", fontFamily: "monospace" }}>{js.peak_power_w.toFixed(1)}</td>
                      <td style={{ padding: "3px 4px", fontWeight: 600, color: js.limit_warning ? "#fca5a5" : js.torque_util_pct > 70 ? "#fde047" : "#86efac" }}>
                        {js.torque_util_pct.toFixed(0)}% / {js.limit_nm}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <MultiSeriesSvgPlot title="Quỹ đạo góc/hành trình khớp q(t)" t={planResult.t} series={planResult.q_deg_series} unit="deg/m" />
            <MultiSeriesSvgPlot title="Mô-men xoắn / Lực đẩy RNE tau(t)" t={planResult.t} series={planResult.tau_series} unit="N.m" />
          </>
        )}
      </main>

      {/* RIGHT SIDEBAR: 4-Target Deployable MIMO Firmware Codegen & Real g++ SIL */}
      <aside className="sidebar" style={{ width: 396, borderRight: "none", borderLeft: "1px solid #222a36", gap: 8 }}>
        <div className="section-card" style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="section-header">
            <div className="section-title">
              <Code2 size={12} /> Firmware MIMO &amp; Robotics Codegen
            </div>
            <div style={{ display: "inline-flex", gap: 4 }}>
              <button className="btn" style={{ padding: "3px 6px", fontSize: 10 }} onClick={handleCopyFw} disabled={!fwDraft}>
                {copied ? <Check size={11} /> : <Copy size={11} />} {copied ? "Đã chép" : "Chép"}
              </button>
              <button className="btn" style={{ padding: "3px 6px", fontSize: 10 }} onClick={handleExportFw} disabled={!fwDraft}>
                <Download size={11} /> Xuất
              </button>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 3 }}>
            {(
              [
                { id: "esp32_cpp", label: "ESP32" },
                { id: "stm32_c", label: "STM32 .h" },
                { id: "ros2_py", label: "ROS2 .py" },
                { id: "matlab_m", label: "MATLAB" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                className={`btn ${fwTarget === t.id ? "btn-primary" : ""}`}
                style={{ padding: "4px 2px", fontSize: 10, justifyContent: "center" }}
                onClick={() => setFwTarget(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            className="btn btn-primary"
            style={{ width: "100%", padding: "6px 8px", fontSize: 10.5, background: "#0284c7", borderColor: "#38bdf8" }}
            disabled={!planResult || verifying}
            onClick={handleVerifyFirmware}
          >
            <Terminal size={12} /> {verifying ? "Đang biên dịch g++..." : "Biên dịch & Kiểm chứng Firmware C++ (g++ SIL)"}
          </button>

          <textarea
            value={fwDraft}
            onChange={(e) => setFwDraft(e.target.value)}
            spellCheck={false}
            style={{
              flex: 1,
              minHeight: 220,
              width: "100%",
              resize: "none",
              background: "#070b12",
              color: "#e2e8f0",
              border: "1px solid #1e293b",
              borderRadius: 6,
              padding: 8,
              fontFamily: "Consolas, 'Fira Code', monospace",
              fontSize: 10,
              lineHeight: 1.42,
            }}
          />

          {silResult && (
            <div
              style={{
                padding: "7px 8px",
                borderRadius: 6,
                background: "#0a101d",
                border: `1px solid ${silResult.status === "PASSED" ? "rgba(34,197,94,0.45)" : silResult.status === "WARN" ? "rgba(245,158,11,0.45)" : "rgba(239,68,68,0.5)"}`,
                fontSize: 10,
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700, color: "#e2e8f0" }}>
                  {silResult.status === "PASSED" ? <CheckCircle2 size={12} color="#4ade80" /> : <AlertTriangle size={12} color="#f87171" />}
                  {silResult.backend_used}
                </span>
                <span className={`badge ${silResult.status === "PASSED" ? "badge-ok" : silResult.status === "WARN" ? "badge-warn" : "badge-err"}`} style={{ fontSize: 9 }}>
                  {silResult.status}
                </span>
              </div>
              {silResult.error ? (
                <pre style={{ margin: 0, color: "#fecaca", whiteSpace: "pre-wrap", fontSize: 9.5, maxHeight: 80, overflowY: "auto" }}>
                  {silResult.error}
                </pre>
              ) : (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
                    <div className="spec-chip" style={{ padding: "3px 5px" }}>
                      <div className="spec-k" style={{ fontSize: 8.5 }}>RMSE 3D</div>
                      <div className="spec-v" style={{ fontSize: 10.5, color: "#86efac" }}>{silResult.rmse_mm?.toFixed(4)} mm</div>
                    </div>
                    <div className="spec-chip" style={{ padding: "3px 5px" }}>
                      <div className="spec-k" style={{ fontSize: 8.5 }}>Max Err</div>
                      <div className="spec-v" style={{ fontSize: 10.5 }}>{silResult.max_err_mm?.toFixed(4)} mm</div>
                    </div>
                    <div className="spec-chip" style={{ padding: "3px 5px" }}>
                      <div className="spec-k" style={{ fontSize: 8.5 }}>Biên dịch</div>
                      <div className="spec-v" style={{ fontSize: 10.5 }}>{silResult.compile_time_ms.toFixed(0)} ms</div>
                    </div>
                  </div>
                  <pre style={{ margin: 0, color: "#94a3b8", whiteSpace: "pre-wrap", fontSize: 9 }}>
                    {silResult.console_log}
                  </pre>
                </>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
