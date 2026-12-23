import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Grid, Html, Line, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { BuiltinHardwareVisualModel } from "./HardwareVisualModels";
import { StudioEnvironment } from "./StudioEnvironment";
import {
  WindTunnel3DOverlay,
  type CfdCutPlane,
  type CfdFieldMode,
  type LbmCfdFieldData,
} from "./WindTunnel3DOverlay";
import type {
  AssemblySceneItem,
  CadMeshData,
  SimBodyCatalogItem,
  SimSensorTelemetryPoint,
  SimTrajectoryFrame,
} from "../types/robocad";

interface SimViewportProps {
  bodyCatalog: SimBodyCatalogItem[];
  frames: SimTrajectoryFrame[];
  sensorTelemetry: SimSensorTelemetryPoint[];
  assemblyItems?: AssemblySceneItem[];
  frameIdx: number;
  followRobot: boolean;
  showPaths: boolean;
  showLabels?: boolean;
  showForceMap?: boolean;
  showForceArrows?: boolean;
  playing?: boolean;
  speed?: number;
  loop?: boolean;
  durationS?: number;
  onFrameChange?: (idx: number, timeS: number) => void;
  onPlaybackEnd?: () => void;
  liveMode?: boolean;
  liveLatestFrameRef?: React.RefObject<SimTrajectoryFrame | null>;
  windMps?: [number, number, number];
  airDensity?: number;
  dragCoeff?: number;
  liftCoeff?: number;
  showWindTunnel?: boolean;
  showCutPlot?: boolean;
  cutPlane?: CfdCutPlane;
  cfdField?: LbmCfdFieldData | null;
  cfdMode?: CfdFieldMode;
  actuators?: Array<{
    joint_name: string;
    hardware_name?: string;
    peak_torque_nm: number;
    rms_torque_nm: number;
    peak_rpm: number;
    stall_torque_nm?: number;
    utilization_pct?: number;
    overloaded?: boolean;
  }>;
  onSendBodyForceToFem?: (forceN: number) => void;
}

interface ForceHotspot {
  x: number;
  y: number;
  z: number;
  weight: number;
  sigma: number;
}

interface HoveredSimBodyInfo {
  id: string;
  name: string;
  role: string;
  dims_mm: [number, number, number];
  force_n: number;
  load_ratio: number;
  color: string;
  x: number;
  y: number;
}

function simRoleLabelVi(role: string): string {
  switch (role) {
    case "chassis":
      return "Khung chính";
    case "wheel":
      return "Bánh xe";
    case "motor":
      return "Động cơ";
    case "actuator":
      return "Servo / Khớp";
    case "board":
      return "Bo mạch";
    case "sensor":
      return "Cảm biến";
    case "battery":
      return "Pin";
    case "driver":
      return "Mạch công suất";
    case "bearing":
      return "Vòng bi";
    case "custom_part":
      return "Chi tiết CAD";
    case "hazard_falling":
      return "Vật rơi thử va đập";
    case "hazard_obstacle":
      return "Vật cản";
    default:
      return role || "Bộ phận";
  }
}

const EMPTY_CLIPS: THREE.Plane[] = [];
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpQuatA = new THREE.Quaternion();
const _tmpQuatB = new THREE.Quaternion();
const _tmpInvQ = new THREE.Quaternion();
const _tmpColor = new THREE.Color();

function thermalScalarToRgb(raw: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, raw));
  const stops: Array<[number, [number, number, number]]> = [
    [0.0, [0.10, 0.22, 0.62]],
    [0.25, [0.02, 0.72, 0.86]],
    [0.50, [0.14, 0.78, 0.36]],
    [0.75, [0.98, 0.80, 0.08]],
    [1.00, [0.95, 0.20, 0.18]],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (t <= t1) {
      const u = (t - t0) / (t1 - t0);
      return [
        c0[0] + (c1[0] - c0[0]) * u,
        c0[1] + (c1[1] - c0[1]) * u,
        c0[2] + (c1[2] - c0[2]) * u,
      ];
    }
  }
  return stops[stops.length - 1][1];
}

function buildFrameHotspots(frame: SimTrajectoryFrame | null): {
  hotspots: ForceHotspot[];
  maxContactN: number;
  maxTorqueNm: number;
} {
  if (!frame) return { hotspots: [], maxContactN: 0, maxTorqueNm: 0 };
  const cVecs = frame.contact_vectors ?? [];
  const jForces = frame.joint_forces ?? [];
  const maxContactN = cVecs.reduce((m, v) => Math.max(m, v.mag_n), 0);
  const maxTorqueNm = jForces.reduce((m, j) => Math.max(m, j.torque_nm), 0);
  const forceScale = Math.max(6.0, maxContactN);

  const hotspots: ForceHotspot[] = [];
  for (const cv of cVecs) {
    const w = Math.min(1.0, cv.mag_n / forceScale);
    if (w < 0.05) continue;
    hotspots.push({
      x: cv.pos_mm[0],
      y: cv.pos_mm[1],
      z: cv.pos_mm[2],
      weight: w,
      sigma: 26 + w * 22,
    });
  }
  for (const jf of jForces) {
    const w = Math.max(0, Math.min(1, jf.load_ratio));
    if (w < 0.06) continue;
    hotspots.push({
      x: jf.pos_mm[0],
      y: jf.pos_mm[1],
      z: jf.pos_mm[2],
      weight: w,
      sigma: 22 + w * 22,
    });
  }
  if (hotspots.length > 8) {
    hotspots.sort((a, b) => b.weight - a.weight);
    hotspots.length = 8;
  }
  return { hotspots, maxContactN, maxTorqueNm };
}

function paintThermalForceColors(
  geo: THREE.BufferGeometry,
  bodyPos: [number, number, number],
  bodyQuat: THREE.Quaternion,
  bodyLoadRatio: number,
  hotspots: ForceHotspot[]
): void {
  const posAttr = geo.getAttribute("position") as THREE.BufferAttribute | undefined;
  if (!posAttr) return;
  const numVerts = posAttr.count;
  let colAttr = geo.getAttribute("color") as THREE.BufferAttribute | undefined;
  if (!colAttr || colAttr.count !== numVerts) {
    colAttr = new THREE.BufferAttribute(new Float32Array(numVerts * 3), 3);
    geo.setAttribute("color", colAttr);
  }
  const arr = colAttr.array as Float32Array;
  const pArr = posAttr.array as Float32Array | number[];

  _tmpInvQ.copy(bodyQuat).invert();
  const localSpots = hotspots.map((h) => {
    _tmpVecA.set(h.x - bodyPos[0], h.y - bodyPos[1], h.z - bodyPos[2]).applyQuaternion(_tmpInvQ);
    const s2 = h.sigma * h.sigma;
    return { lx: _tmpVecA.x, ly: _tmpVecA.y, lz: _tmpVecA.z, w: h.weight, inv2s2: 0.5 / s2, cutoff: 6.0 * s2 };
  });

  const base = Math.max(0, Math.min(0.28, bodyLoadRatio * 0.25));
  for (let i = 0; i < numVerts; i++) {
    const vx = pArr[i * 3];
    const vy = pArr[i * 3 + 1];
    const vz = pArr[i * 3 + 2];
    let s = base;
    for (let k = 0; k < localSpots.length; k++) {
      const sp = localSpots[k];
      const dx = vx - sp.lx;
      const dy = vy - sp.ly;
      const dz = vz - sp.lz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > sp.cutoff) continue;
      s += sp.w * Math.exp(-d2 * sp.inv2s2);
    }
    const [r, g, b] = thermalScalarToRgb(s > 1 ? 1 : s);
    arr[i * 3] = r;
    arr[i * 3 + 1] = g;
    arr[i * 3 + 2] = b;
  }
  colAttr.needsUpdate = true;
}

function loadRatioToHex(ratio: number): string {
  const [r, g, b] = thermalScalarToRgb(ratio);
  return `#${_tmpColor.setRGB(r, g, b).getHexString()}`;
}

function useMemoBoxEdges(lx: number, ly: number, lz: number, enabled: boolean): THREE.EdgesGeometry | null {
  const edgesGeo = useMemo(() => {
    if (!enabled) return null;
    const tmpBox = new THREE.BoxGeometry(lx, ly, lz);
    const eg = new THREE.EdgesGeometry(tmpBox);
    tmpBox.dispose();
    return eg;
  }, [lx, ly, lz, enabled]);
  useEffect(() => () => edgesGeo?.dispose(), [edgesGeo]);
  return edgesGeo;
}

function MeshDataBody({
  meshData,
  color,
  isWheel,
  metalness,
  showForceMap,
  bodyPos,
  bodyQuat,
  bodyLoadRatio,
  hotspots,
}: {
  meshData: CadMeshData;
  color: string;
  isWheel: boolean;
  metalness: number;
  showForceMap: boolean;
  bodyPos: [number, number, number];
  bodyQuat: THREE.Quaternion;
  bodyLoadRatio: number;
  hotspots: ForceHotspot[];
}) {
  const lastPaintMsRef = useRef(0);
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const posAttr =
      meshData.vertices instanceof Float32Array
        ? new THREE.BufferAttribute(meshData.vertices, 3)
        : new THREE.Float32BufferAttribute(meshData.vertices, 3);
    geo.setAttribute("position", posAttr);
    if (meshData.indices instanceof Uint16Array || meshData.indices instanceof Uint32Array) {
      geo.setIndex(new THREE.BufferAttribute(meshData.indices, 1));
    } else {
      geo.setIndex(meshData.indices);
    }
    geo.computeVertexNormals();
    return geo;
  }, [meshData]);

  useEffect(() => {
    if (!showForceMap) return;
    const now = performance.now();
    if (lastPaintMsRef.current !== 0 && now - lastPaintMsRef.current < 95) return;
    lastPaintMsRef.current = now;
    paintThermalForceColors(geometry, bodyPos, bodyQuat, bodyLoadRatio, hotspots);
  }, [geometry, showForceMap, bodyPos, bodyQuat, bodyLoadRatio, hotspots]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const edgesGeometry = useMemo(() => {
    if (meshData.indices.length > 3600) return null;
    return new THREE.EdgesGeometry(geometry, 26);
  }, [geometry, meshData.indices.length]);

  useEffect(() => () => edgesGeometry?.dispose(), [edgesGeometry]);

  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow>
        {showForceMap ? (
          <meshStandardMaterial vertexColors roughness={0.38} metalness={0.12} />
        ) : (
          <meshStandardMaterial
            color={color || "#64748b"}
            roughness={isWheel ? 0.72 : 0.42}
            metalness={metalness}
          />
        )}
      </mesh>
      {edgesGeometry && (
        <lineSegments geometry={edgesGeometry}>
          <lineBasicMaterial color="#0f172a" transparent opacity={showForceMap ? 0.25 : 0.45} />
        </lineSegments>
      )}
    </group>
  );
}

function SubdividedHeatmapBody({
  kind,
  dims,
  bodyPos,
  bodyQuat,
  bodyLoadRatio,
  hotspots,
}: {
  kind: "box" | "wheel";
  dims: [number, number, number];
  bodyPos: [number, number, number];
  bodyQuat: THREE.Quaternion;
  bodyLoadRatio: number;
  hotspots: ForceHotspot[];
}) {
  const [lx, ly, lz] = dims;
  const lastPaintMsRef = useRef(0);
  const geometry = useMemo(() => {
    if (kind === "wheel") {
      const r = Math.max(4, lx * 0.5);
      return new THREE.CylinderGeometry(r, r, Math.max(4, ly), 20, 4);
    }
    return new THREE.BoxGeometry(lx, ly, lz, 4, 4, 4);
  }, [kind, lx, ly, lz]);

  useEffect(() => {
    const now = performance.now();
    if (lastPaintMsRef.current !== 0 && now - lastPaintMsRef.current < 95) return;
    lastPaintMsRef.current = now;
    paintThermalForceColors(geometry, bodyPos, bodyQuat, bodyLoadRatio, hotspots);
  }, [geometry, bodyPos, bodyQuat, bodyLoadRatio, hotspots]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const edgesGeo = useMemoBoxEdges(lx, ly, lz, kind !== "wheel");

  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.42} metalness={0.12} />
      </mesh>
      {edgesGeo && (
        <lineSegments geometry={edgesGeo}>
          <lineBasicMaterial color="#0f172a" transparent opacity={0.28} />
        </lineSegments>
      )}
    </group>
  );
}

function PlainBoxBody({
  dims,
  color,
  metalness,
  roughness,
  edgeColor = "#0f172a",
  edgeOpacity = 0.45,
}: {
  dims: [number, number, number];
  color: string;
  metalness: number;
  roughness: number;
  edgeColor?: string;
  edgeOpacity?: number;
}) {
  const [lx, ly, lz] = dims;
  const edgesGeo = useMemoBoxEdges(lx, ly, lz, true);
  return (
    <>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[lx, ly, lz]} />
        <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
      </mesh>
      {edgesGeo && (
        <lineSegments geometry={edgesGeo}>
          <lineBasicMaterial color={edgeColor} transparent opacity={edgeOpacity} />
        </lineSegments>
      )}
    </>
  );
}

function FloorThermalFootprints({ frame }: { frame: SimTrajectoryFrame | null }) {
  if (!frame) return null;
  const cVecs = frame.contact_vectors ?? [];
  if (cVecs.length === 0) return null;
  const maxN = Math.max(6.0, cVecs.reduce((m, v) => Math.max(m, v.mag_n), 0));

  return (
    <group>
      {cVecs.slice(0, 8).map((cv, idx) => {
        const w = Math.min(1.0, cv.mag_n / maxN);
        if (w < 0.05) return null;
        const baseR = 14 + w * 28;
        const [r, g, b] = thermalScalarToRgb(w);
        const colHot = `#${_tmpColor.setRGB(r, g, b).getHexString()}`;
        const [r2, g2, b2] = thermalScalarToRgb(w * 0.55);
        const colMid = `#${_tmpColor.setRGB(r2, g2, b2).getHexString()}`;
        const [r3, g3, b3] = thermalScalarToRgb(w * 0.2);
        const colOut = `#${_tmpColor.setRGB(r3, g3, b3).getHexString()}`;
        return (
          <group key={`ft_${idx}`} position={[cv.pos_mm[0], cv.pos_mm[1], 0.8]}>
            <mesh>
              <circleGeometry args={[baseR * 1.45, 20]} />
              <meshBasicMaterial color={colOut} transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            <mesh position={[0, 0, 0.2]}>
              <circleGeometry args={[baseR * 0.9, 20]} />
              <meshBasicMaterial color={colMid} transparent opacity={0.38} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            <mesh position={[0, 0, 0.4]}>
              <circleGeometry args={[baseR * 0.45, 16]} />
              <meshBasicMaterial color={colHot} transparent opacity={0.62} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function RobotBodies({
  bodyCatalog,
  frame,
  frames,
  frameIdx,
  assemblyItems,
  showLabels,
  showForceMap,
  hotspots,
  playing,
  speed,
  loop,
  durationS,
  onFrameChange,
  onPlaybackEnd,
  liveMode,
  liveLatestFrameRef,
  rootTargetRef,
  containerRef,
  onHoverBody,
  selectedBodyId,
  onClickBody,
}: {
  bodyCatalog: SimBodyCatalogItem[];
  frame: SimTrajectoryFrame | null;
  frames: SimTrajectoryFrame[];
  frameIdx: number;
  assemblyItems: AssemblySceneItem[];
  showLabels: boolean;
  showForceMap: boolean;
  hotspots: ForceHotspot[];
  playing: boolean;
  speed: number;
  loop: boolean;
  durationS: number;
  onFrameChange?: (idx: number, timeS: number) => void;
  onPlaybackEnd?: () => void;
  liveMode: boolean;
  liveLatestFrameRef?: React.RefObject<SimTrajectoryFrame | null>;
  rootTargetRef: React.MutableRefObject<THREE.Vector3 | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onHoverBody: React.Dispatch<React.SetStateAction<HoveredSimBodyInfo | null>>;
  selectedBodyId: string | null;
  onClickBody: (b: SimBodyCatalogItem) => void;
}) {
  const groupRefs = useRef<Map<string, THREE.Group>>(new Map());
  const playCursorRef = useRef<number>(frameIdx);
  const lastUiSyncRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      document.body.style.cursor = "auto";
    };
  }, []);

  // Sync cursor when user pauses or drags the scrubber manually
  useEffect(() => {
    if (!playing) {
      playCursorRef.current = frameIdx;
    }
  }, [frameIdx, playing]);

  const poseMap = useMemo(() => {
    const m = new Map<
      string,
      { pos_mm: [number, number, number]; quat: [number, number, number, number]; load_ratio: number; force_n: number }
    >();
    if (frame) {
      for (const b of frame.bodies) {
        m.set(b.id, {
          pos_mm: b.pos_mm,
          quat: b.quat,
          load_ratio: b.load_ratio ?? 0,
          force_n: b.force_n ?? 0,
        });
      }
    }
    return m;
  }, [frame]);

  const itemByUid = useMemo(() => {
    const m = new Map<string, AssemblySceneItem>();
    for (const it of assemblyItems) {
      m.set(it.uid, it);
    }
    return m;
  }, [assemblyItems]);

  // Apply non-playing discrete pose updates immediately
  useEffect(() => {
    if (playing || liveMode || !frame) return;
    for (const b of frame.bodies) {
      const grp = groupRefs.current.get(b.id);
      if (grp) {
        grp.position.set(b.pos_mm[0], b.pos_mm[1], b.pos_mm[2]);
        grp.quaternion.set(b.quat[1], b.quat[2], b.quat[3], b.quat[0]);
      }
    }
    if (frame.root_pos_mm) {
      if (!rootTargetRef.current) rootTargetRef.current = new THREE.Vector3();
      rootTargetRef.current.set(frame.root_pos_mm[0], frame.root_pos_mm[1], frame.root_pos_mm[2]);
    }
  }, [frame, playing, liveMode, rootTargetRef]);

  // 60 FPS GPU transform interpolation (ZERO React state updates per frame!)
  useFrame((_, delta) => {
    const clampedDt = Math.min(0.05, Math.max(0.001, delta));
    if (liveMode && liveLatestFrameRef?.current) {
      const lf = liveLatestFrameRef.current;
      const alpha = 1.0 - Math.exp(-clampedDt * 18.0);
      for (const b of lf.bodies) {
        const grp = groupRefs.current.get(b.id);
        if (!grp) continue;
        _tmpVecA.set(b.pos_mm[0], b.pos_mm[1], b.pos_mm[2]);
        _tmpQuatA.set(b.quat[1], b.quat[2], b.quat[3], b.quat[0]);
        grp.position.lerp(_tmpVecA, alpha);
        grp.quaternion.slerp(_tmpQuatA, alpha);
      }
      if (lf.root_pos_mm) {
        if (!rootTargetRef.current) rootTargetRef.current = new THREE.Vector3();
        rootTargetRef.current.set(lf.root_pos_mm[0], lf.root_pos_mm[1], lf.root_pos_mm[2]);
      }
      return;
    }

    if (!playing || frames.length < 2) return;
    const total = frames.length;
    const fps = (total - 1) / Math.max(0.1, durationS);
    let cursor = playCursorRef.current + clampedDt * speed * fps;
    if (cursor >= total - 1) {
      if (loop) {
        cursor = cursor % Math.max(1, total - 1);
      } else {
        cursor = total - 1;
        playCursorRef.current = cursor;
        onFrameChange?.(total - 1, frames[total - 1].t_s);
        onPlaybackEnd?.();
        return;
      }
    }
    playCursorRef.current = cursor;
    const i0 = Math.floor(cursor);
    const i1 = Math.min(total - 1, i0 + 1);
    const t = cursor - i0;
    const f0 = frames[i0];
    const f1 = frames[i1];

    // Update Object3D positions/quaternions directly
    const b1Map = new Map<string, (typeof f1.bodies)[number]>();
    for (const b of f1.bodies) b1Map.set(b.id, b);

    for (const b0 of f0.bodies) {
      const grp = groupRefs.current.get(b0.id);
      if (!grp) continue;
      const b1 = b1Map.get(b0.id) ?? b0;
      _tmpVecA.set(b0.pos_mm[0], b0.pos_mm[1], b0.pos_mm[2]);
      _tmpVecB.set(b1.pos_mm[0], b1.pos_mm[1], b1.pos_mm[2]);
      grp.position.lerpVectors(_tmpVecA, _tmpVecB, t);
      _tmpQuatA.set(b0.quat[1], b0.quat[2], b0.quat[3], b0.quat[0]);
      _tmpQuatB.set(b1.quat[1], b1.quat[2], b1.quat[3], b1.quat[0]);
      grp.quaternion.slerpQuaternions(_tmpQuatA, _tmpQuatB, t);
    }

    if (f0.root_pos_mm && f1.root_pos_mm) {
      if (!rootTargetRef.current) rootTargetRef.current = new THREE.Vector3();
      _tmpVecA.set(f0.root_pos_mm[0], f0.root_pos_mm[1], f0.root_pos_mm[2]);
      _tmpVecB.set(f1.root_pos_mm[0], f1.root_pos_mm[1], f1.root_pos_mm[2]);
      rootTargetRef.current.lerpVectors(_tmpVecA, _tmpVecB, t);
    }

    const now = performance.now();
    if (onFrameChange && now - lastUiSyncRef.current >= 100) {
      lastUiSyncRef.current = now;
      const simT = f0.t_s + (f1.t_s - f0.t_s) * t;
      onFrameChange(i0, simT);
    }
  });

  return (
    <group>
      {bodyCatalog.map((b, idx) => {
        const pose = poseMap.get(b.id);
        const pos: [number, number, number] = pose ? pose.pos_mm : [0, 0, 35];
        const loadRatio = pose?.load_ratio ?? 0;
        const tintedColor =
          showForceMap && loadRatio > 0.08 ? loadRatioToHex(loadRatio) : b.color || "#64748b";
        const q = pose
          ? new THREE.Quaternion(pose.quat[1], pose.quat[2], pose.quat[3], pose.quat[0])
          : new THREE.Quaternion();
        const [lx, ly, lz] = b.dims_mm;

        const isHazardFalling = b.role === "hazard_falling";
        const isHazardObstacle = b.role === "hazard_obstacle";
        const isHazard = isHazardFalling || isHazardObstacle;

        const matchedItem = b.uid ? itemByUid.get(b.uid) : undefined;
        const hasRealMesh = !isHazard && Boolean(matchedItem?.meshData && matchedItem.meshData.vertices.length > 0);
        const hwId = b.hardware_id || matchedItem?.ref_id || "";
        const canUseBuiltin =
          !isHazard &&
          !hasRealMesh &&
          Boolean(hwId) &&
          !hwId.startsWith("imp_") &&
          !hwId.startsWith("mjcf_") &&
          b.role !== "chassis" &&
          b.role !== "custom_part";

        const syntheticItem: AssemblySceneItem | null = canUseBuiltin
          ? {
              uid: b.id,
              source: "hardware",
              ref_id: hwId,
              name: b.name,
              category: (matchedItem?.category ?? (b.role as AssemblySceneItem["category"])) || "board",
              pos_mm: [0, 0, 0],
              rot_deg: [0, 0, 0],
              dimensions_mm: { length: lx, width: ly, height: lz },
              mass_g: 50,
              heat_w: 0,
              unit_price_usd: 0,
              color: b.color || "#64748b",
            }
          : null;

        const shouldShowLabel =
          showLabels &&
          (isHazard ||
            b.role === "chassis" ||
            b.role === "custom_part" ||
            b.role === "board" ||
            b.role === "battery" ||
            b.role === "sensor" ||
            idx < 6);

        const buildHoverInfo = (
          e: { clientX: number; clientY: number },
          item: SimBodyCatalogItem
        ): HoveredSimBodyInfo => {
          const rect = containerRef.current?.getBoundingClientRect();
          const x = rect ? e.clientX - rect.left : e.clientX;
          const y = rect ? e.clientY - rect.top : e.clientY;
          const liveBody =
            liveMode && liveLatestFrameRef?.current
              ? liveLatestFrameRef.current.bodies.find((fb) => fb.id === item.id)
              : undefined;
          const curPose = liveBody ?? poseMap.get(item.id);
          return {
            id: item.id,
            name: item.name,
            role: item.role,
            dims_mm: item.dims_mm,
            force_n: curPose?.force_n ?? 0,
            load_ratio: curPose?.load_ratio ?? 0,
            color: item.color || "#38bdf8",
            x,
            y,
          };
        };

        return (
          <group
            key={b.id}
            ref={(el) => {
              if (el) groupRefs.current.set(b.id, el);
              else groupRefs.current.delete(b.id);
            }}
            position={pos}
            quaternion={q}
            onClick={(e) => {
              e.stopPropagation();
              onClickBody(b);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = "pointer";
              onHoverBody(buildHoverInfo(e, b));
            }}
            onPointerMove={(e) => {
              e.stopPropagation();
              onHoverBody(buildHoverInfo(e, b));
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              document.body.style.cursor = "auto";
              onHoverBody((prev) => (prev?.id === b.id ? null : prev));
            }}
          >
            {selectedBodyId === b.id && (
              <lineSegments>
                <edgesGeometry args={[new THREE.BoxGeometry(Math.max(8, lx + 4), Math.max(8, ly + 4), Math.max(8, lz + 4))]} />
                <lineBasicMaterial color="#38bdf8" />
              </lineSegments>
            )}
            {isHazard ? (
              b.shape === "sphere" ? (
                <mesh castShadow receiveShadow>
                  <sphereGeometry args={[Math.max(5, lx * 0.5), 24, 20]} />
                  <meshStandardMaterial
                    color={b.color || "#ef4444"}
                    metalness={0.72}
                    roughness={0.28}
                  />
                </mesh>
              ) : (
                <PlainBoxBody
                  dims={[lx, ly, lz]}
                  color={b.color || (isHazardFalling ? "#ea580c" : "#d97706")}
                  metalness={isHazardFalling ? 0.65 : 0.25}
                  roughness={isHazardFalling ? 0.32 : 0.55}
                  edgeColor={isHazardFalling ? "#fef08a" : "#78350f"}
                  edgeOpacity={0.75}
                />
              )
            ) : hasRealMesh && matchedItem?.meshData ? (
              <MeshDataBody
                meshData={matchedItem.meshData}
                color={b.color || matchedItem.color}
                isWheel={b.role === "wheel"}
                metalness={b.role === "bearing" ? 0.8 : b.role === "motor" ? 0.5 : 0.2}
                showForceMap={showForceMap}
                bodyPos={pos}
                bodyQuat={q}
                bodyLoadRatio={loadRatio}
                hotspots={hotspots}
              />
            ) : showForceMap ? (
              <SubdividedHeatmapBody
                kind={b.role === "wheel" ? "wheel" : "box"}
                dims={[lx, ly, lz]}
                bodyPos={pos}
                bodyQuat={q}
                bodyLoadRatio={loadRatio}
                hotspots={hotspots}
              />
            ) : syntheticItem ? (
              <group>
                <BuiltinHardwareVisualModel
                  item={{ ...syntheticItem, color: tintedColor }}
                  isSelected={false}
                  isColliding={false}
                  wireframe={false}
                  clips={EMPTY_CLIPS}
                  clipIntersection={false}
                  xray={false}
                />
                {b.role === "wheel" && (
                  <mesh position={[0, ly * 0.54, 0]}>
                    <boxGeometry args={[lx * 0.72, 1.5, Math.max(3, lx * 0.1)]} />
                    <meshStandardMaterial color="#38bdf8" roughness={0.35} metalness={0.35} />
                  </mesh>
                )}
              </group>
            ) : b.role === "wheel" ? (
              <>
                <mesh castShadow receiveShadow>
                  <cylinderGeometry args={[Math.max(4, lx * 0.5), Math.max(4, lx * 0.5), Math.max(4, ly), 20]} />
                  <meshStandardMaterial color="#1e293b" roughness={0.75} metalness={0.2} />
                </mesh>
                <mesh position={[0, Math.max(4, ly) * 0.52, 0]}>
                  <boxGeometry args={[Math.max(4, lx * 0.5) * 1.6, 1.5, Math.max(3, lx * 0.11)]} />
                  <meshStandardMaterial color="#38bdf8" roughness={0.4} metalness={0.3} />
                </mesh>
                <mesh position={[0, -Math.max(4, ly) * 0.52, 0]}>
                  <boxGeometry args={[Math.max(4, lx * 0.5) * 1.6, 1.5, Math.max(3, lx * 0.11)]} />
                  <meshStandardMaterial color="#38bdf8" roughness={0.4} metalness={0.3} />
                </mesh>
              </>
            ) : (
              <PlainBoxBody
                dims={[lx, ly, lz]}
                color={b.color || "#64748b"}
                roughness={0.45}
                metalness={b.role === "motor" || b.role === "frame" ? 0.55 : 0.2}
              />
            )}

            {shouldShowLabel && (
              <Html
                position={[0, 0, lz * 0.5 + 14]}
                center
                distanceFactor={520}
                style={{ pointerEvents: "none" }}
              >
                <div
                  style={{
                    padding: "1px 5px",
                    borderRadius: 3,
                    background: isHazard ? "rgba(124, 45, 18, 0.88)" : "rgba(9, 14, 23, 0.82)",
                    border: `1px solid ${isHazard ? "rgba(251, 146, 60, 0.75)" : "rgba(56, 189, 248, 0.45)"}`,
                    color: isHazard ? "#ffedd5" : "#e2e8f0",
                    fontSize: 9.5,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    letterSpacing: "0.01em",
                  }}
                >
                  {b.name}
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

function ForceVectorsOverlay({ frame }: { frame: SimTrajectoryFrame | null }) {
  if (!frame) return null;
  const cVecs = frame.contact_vectors ?? [];
  const jForces = frame.joint_forces ?? [];
  const up = new THREE.Vector3(0, 1, 0);

  return (
    <group>
      {cVecs.slice(0, 8).map((cv, idx) => {
        const len = Math.min(200, Math.max(18, cv.mag_n * 3.8));
        const dir = new THREE.Vector3(cv.force_n[0], cv.force_n[1], cv.force_n[2]);
        if (dir.lengthSq() < 1e-4) return null;
        dir.normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(up, dir);
        const mid: [number, number, number] = [
          cv.pos_mm[0] + dir.x * len * 0.5,
          cv.pos_mm[1] + dir.y * len * 0.5,
          cv.pos_mm[2] + dir.z * len * 0.5,
        ];
        const tip: [number, number, number] = [
          cv.pos_mm[0] + dir.x * len,
          cv.pos_mm[1] + dir.y * len,
          cv.pos_mm[2] + dir.z * len,
        ];
        const intensity = Math.min(1, cv.mag_n / 35);
        const color = intensity > 0.7 ? "#ef4444" : intensity > 0.35 ? "#f59e0b" : "#22d3ee";
        return (
          <group key={`cv_${idx}`}>
            <mesh position={mid} quaternion={quat}>
              <cylinderGeometry args={[1.6, 1.6, len, 8]} />
              <meshBasicMaterial color={color} transparent opacity={0.9} />
            </mesh>
            <mesh position={tip} quaternion={quat}>
              <coneGeometry args={[4.4, 12, 10]} />
              <meshBasicMaterial color={color} />
            </mesh>
          </group>
        );
      })}
      {jForces.slice(0, 12).map((jf, idx) => {
        if (jf.load_ratio < 0.08) return null;
        const r = 7 + jf.load_ratio * 11;
        const color = jf.load_ratio > 0.75 ? "#ef4444" : jf.load_ratio > 0.4 ? "#f59e0b" : "#38bdf8";
        return (
          <group key={`jf_${idx}`} position={jf.pos_mm}>
            <mesh>
              <sphereGeometry args={[r, 12, 12]} />
              <meshBasicMaterial color={color} transparent opacity={0.28 + jf.load_ratio * 0.35} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function ContactRingIndicator({ frame }: { frame: SimTrajectoryFrame | null }) {
  if (!frame || frame.contact_force_n <= 0.5) return null;
  const rx = frame.root_pos_mm[0];
  const ry = frame.root_pos_mm[1];
  const intensity = Math.min(1.0, frame.contact_force_n / 40.0);
  const ringR = 32 + intensity * 55;
  const barH = Math.min(180, 12 + frame.contact_force_n * 2.2);
  const color = intensity > 0.7 ? "#ef4444" : intensity > 0.35 ? "#f59e0b" : "#22c55e";

  return (
    <group position={[rx, ry, 1.0]}>
      <mesh>
        <ringGeometry args={[ringR - 4, ringR, 28]} />
        <meshBasicMaterial color={color} transparent opacity={0.7} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0, barH * 0.5]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.6, 1.6, barH, 8]} />
        <meshBasicMaterial color={color} transparent opacity={0.65} />
      </mesh>
    </group>
  );
}

function CameraFollower({
  controlsRef,
  targetRef,
  enabled,
}: {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  targetRef: React.MutableRefObject<THREE.Vector3 | null>;
  enabled: boolean;
}) {
  const desired = useRef(new THREE.Vector3());
  const deltaVec = useRef(new THREE.Vector3());

  useFrame(({ camera }) => {
    if (!enabled || !targetRef.current || !controlsRef.current) return;
    desired.current.set(targetRef.current.x, targetRef.current.y, Math.max(25, targetRef.current.z));
    const cur = controlsRef.current.target;
    deltaVec.current.subVectors(desired.current, cur).multiplyScalar(0.14);
    cur.add(deltaVec.current);
    camera.position.add(deltaVec.current);
    controlsRef.current.update();
  });

  return null;
}

export const SimViewport3D = memo(function SimViewport3D({
  bodyCatalog,
  frames,
  sensorTelemetry,
  assemblyItems = [],
  frameIdx,
  followRobot,
  showPaths,
  showLabels = false,
  showForceMap = true,
  showForceArrows = false,
  playing = false,
  speed = 1.0,
  loop = true,
  durationS = 2.0,
  onFrameChange,
  onPlaybackEnd,
  liveMode = false,
  liveLatestFrameRef,
  windMps = [0, 0, 0],
  airDensity = 1.225,
  dragCoeff = 0.85,
  liftCoeff = -0.15,
  showWindTunnel = false,
  showCutPlot = false,
  cutPlane = "vertical_xz",
  cfdField = null,
  cfdMode = "speed",
  actuators = [],
  onSendBodyForceToFem,
}: SimViewportProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const rootTargetRef = useRef<THREE.Vector3 | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoveredBody, setHoveredBody] = useState<HoveredSimBodyInfo | null>(null);
  const [selectedBody, setSelectedBody] = useState<SimBodyCatalogItem | null>(null);
  const currentFrame = frames.length > 0 ? frames[Math.max(0, Math.min(frames.length - 1, frameIdx))] : null;
  const { hotspots, maxContactN, maxTorqueNm } = useMemo(() => buildFrameHotspots(currentFrame), [currentFrame]);

  // Compute real robot bounding box (meters) excluding falling hazards (`haz_*`) so CFD wraps tightly!
  const robotAeroBounds = useMemo(() => {
    const bodyById = new Map((currentFrame?.bodies ?? []).map((b) => [b.id, b]));
    const rPos = currentFrame?.root_pos_mm ?? [0, 0, 80];
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (const bc of bodyCatalog) {
      if (bc.id.startsWith("haz_") || bc.role === "hazard") continue;
      const bp = bodyById.get(bc.id);
      if (!bp) continue;
      const d = bc.dims_mm ?? [40, 40, 30];
      const rx = bp.pos_mm[0] - rPos[0];
      const ry = bp.pos_mm[1] - rPos[1];
      const rz = bp.pos_mm[2];
      minX = Math.min(minX, rx - d[0] * 0.5);
      maxX = Math.max(maxX, rx + d[0] * 0.5);
      minY = Math.min(minY, ry - d[1] * 0.5);
      maxY = Math.max(maxY, ry + d[1] * 0.5);
      minZ = Math.min(minZ, rz - d[2] * 0.5);
      maxZ = Math.max(maxZ, rz + d[2] * 0.5);
    }
    if (!Number.isFinite(minX) || maxX <= minX) {
      return { dimsM: [0.26, 0.2, 0.14] as [number, number, number], centerZ: 0.085 };
    }
    const lx = Math.max(0.12, Math.min(0.55, (maxX - minX) / 1000));
    const ly = Math.max(0.12, Math.min(0.55, (maxY - minY) / 1000));
    const lz = Math.max(0.10, Math.min(0.45, (maxZ - minZ) / 1000));
    const cz = Math.max(0.05, Math.min(0.32, ((Math.max(0, minZ) + maxZ) * 0.5) / 1000));
    return { dimsM: [lx, ly, lz] as [number, number, number], centerZ: cz };
  }, [bodyCatalog, currentFrame]);

  const { truePathPts, odomPathPts } = useMemo(() => {
    const tp: [number, number, number][] = [];
    const op: [number, number, number][] = [];
    for (const f of frames) {
      tp.push([f.root_pos_mm[0], f.root_pos_mm[1], 2.0]);
    }
    const base = frames.length > 0 ? frames[0].root_pos_mm : [0, 0, 0];
    for (const s of sensorTelemetry) {
      op.push([base[0] + s.est_x_m * 1000.0, base[1] + s.est_y_m * 1000.0, 3.0]);
    }
    return { truePathPts: tp, odomPathPts: op };
  }, [frames, sensorTelemetry]);

  const tooltipW = containerRef.current?.clientWidth ?? 800;
  const tooltipH = containerRef.current?.clientHeight ?? 520;
  const tooltipLeft = hoveredBody ? Math.min(Math.max(10, hoveredBody.x + 14), Math.max(10, tooltipW - 252)) : 0;
  const tooltipTop = hoveredBody ? Math.min(Math.max(10, hoveredBody.y + 14), Math.max(10, tooltipH - 76)) : 0;
  const hoverLoadPct = hoveredBody ? Math.round(Math.max(0, Math.min(1, hoveredBody.load_ratio)) * 100) : 0;
  const hoverLoadColor =
    hoverLoadPct >= 75 ? "#f87171" : hoverLoadPct >= 40 ? "#fbbf24" : "#4ade80";

  return (
    <div
      ref={containerRef}
      style={{ width: "100%", height: "100%", position: "relative", background: "#090e17" }}
      onPointerLeave={() => {
        document.body.style.cursor = "auto";
        setHoveredBody(null);
      }}
    >
      <Canvas
        shadows
        dpr={[1, 1.5]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ position: [420, -420, 310], up: [0, 0, 1], fov: 42, near: 2, far: 15000 }}
      >
        <color attach="background" args={["#0e1015"]} />
        <StudioEnvironment isLightBg={false} shadowExtent={1100} shadowMapSize={1024} />

        {/* Shadow-receiving ground plane underneath the Z-up grid */}
        <mesh position={[0, 0, -0.4]} receiveShadow>
          <planeGeometry args={[6000, 6000]} />
          <shadowMaterial transparent opacity={0.32} />
        </mesh>

        {/* Z-up ground plane grid (mm) */}
        <group rotation={[Math.PI / 2, 0, 0]}>
          <Grid
            args={[6000, 6000]}
            cellSize={100}
            cellThickness={0.5}
            cellColor="#1e293b"
            sectionSize={500}
            sectionThickness={1.1}
            sectionColor="#334155"
            fadeDistance={3600}
            fadeStrength={1.2}
          />
        </group>

        <axesHelper args={[140]} />

        {showPaths && truePathPts.length >= 2 && (
          <Line points={truePathPts} color="#38bdf8" lineWidth={2.2} />
        )}
        {showPaths && odomPathPts.length >= 2 && (
          <Line points={odomPathPts} color="#f59e0b" lineWidth={1.6} dashed dashSize={16} gapSize={10} />
        )}

        <RobotBodies
          bodyCatalog={bodyCatalog}
          frame={currentFrame}
          frames={frames}
          frameIdx={frameIdx}
          assemblyItems={assemblyItems}
          showLabels={showLabels}
          showForceMap={showForceMap}
          hotspots={hotspots}
          playing={playing}
          speed={speed}
          loop={loop}
          durationS={durationS}
          onFrameChange={onFrameChange}
          onPlaybackEnd={onPlaybackEnd}
          liveMode={liveMode}
          liveLatestFrameRef={liveLatestFrameRef}
          rootTargetRef={rootTargetRef}
          containerRef={containerRef}
          onHoverBody={setHoveredBody}
          selectedBodyId={selectedBody?.id ?? null}
          onClickBody={setSelectedBody}
        />
        {showWindTunnel && currentFrame && (
          <WindTunnel3DOverlay
            robotPosMm={[currentFrame.root_pos_mm[0], currentFrame.root_pos_mm[1], 0]}
            followTargetRef={rootTargetRef}
            windMps={windMps}
            airDensity={airDensity}
            dragCoeff={dragCoeff}
            liftCoeff={liftCoeff}
            dimsM={robotAeroBounds.dimsM}
            robotCenterZ_m={robotAeroBounds.centerZ}
            cfdField={cfdField}
            cfdMode={cfdMode}
            showCutPlot={showCutPlot}
            cutPlane={cutPlane}
          />
        )}
        {showForceMap && <FloorThermalFootprints frame={currentFrame} />}
        {showForceArrows && <ForceVectorsOverlay frame={currentFrame} />}
        <ContactRingIndicator frame={currentFrame} />

        <OrbitControls ref={controlsRef} makeDefault enableDamping dampingFactor={0.08} />
        <CameraFollower
          controlsRef={controlsRef}
          targetRef={rootTargetRef}
          enabled={followRobot}
        />
      </Canvas>

      {/* Click-to-Inspect Engineering Force & Stress Detail Card */}
      {/* Click-to-Inspect Engineering Force & Stress Detail Card */}
      {showWindTunnel && (
        <div
          style={{
            position: "absolute",
            left: 12,
            bottom: 12,
            zIndex: 20,
            pointerEvents: "none",
            background: "rgba(9, 14, 24, 0.88)",
            border: "1px solid rgba(56, 189, 248, 0.35)",
            borderRadius: 7,
            padding: "6px 10px",
            backdropFilter: "blur(8px)",
            fontSize: 9.5,
            color: "#e2e8f0",
            fontFamily: "monospace",
            minWidth: 196,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3, fontWeight: 700, color: "#7dd3fc" }}>
            <span>
              CFD {cfdMode === "pressure" ? "Áp suất Cp" : cfdMode === "vorticity" ? "Xoáy Kármán" : "Vận tốc |u|/U"}
            </span>
            <span>{Math.max(0.5, Math.hypot(windMps[0], windMps[1], windMps[2])).toFixed(1)} m/s</span>
          </div>
          <div
            style={{
              height: 7,
              borderRadius: 3,
              background:
                cfdMode === "pressure"
                  ? "linear-gradient(90deg, #1c5cee, #e2edd0, #fa4822)"
                  : cfdMode === "vorticity"
                  ? "linear-gradient(90deg, #1ac6fe, #0e1a2e, #fc7216)"
                  : "linear-gradient(90deg, #1a3ee1, #25b8fc, #1ed868, #f8a010, #ec3428)",
            }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8.5, color: "#94a3b8", marginTop: 2 }}>
            <span>{cfdMode === "pressure" ? "-1.5" : cfdMode === "vorticity" ? "-2.0" : "0.0"}</span>
            <span>{cfdMode === "pressure" ? "0.0" : cfdMode === "vorticity" ? "0.0" : "0.8"}</span>
            <span>{cfdMode === "pressure" ? "+1.0" : cfdMode === "vorticity" ? "+2.0" : "1.55+"}</span>
          </div>
          {cfdField && (
            <div style={{ fontSize: 8.5, color: "#cbd5e1", marginTop: 3 }}>
              {cfdField.solver_backend === "rust_native_mt" ? "Rust" : "LBM"} {cfdField.nx}x{cfdField.ny} • Cd={cfdField.lbm_cd} • {(cfdField.solve_time_ms ?? 0).toFixed(0)}ms
            </div>
          )}
        </div>
      )}

      {selectedBody && (() => {
        const bp = currentFrame?.bodies.find((x) => x.id === selectedBody.id);
        const fN = bp?.force_n ?? 0;
        const lr = Math.round((bp?.load_ratio ?? 0) * 100);
        const dims = selectedBody.dims_mm ?? [30, 30, 20];
        const minAreaMm2 = Math.max(12, Math.min(dims[0], dims[1]) * 2.5);
        const estStressMpa = (fN / minAreaMm2) * 1.4;
        const sf = 42.0 / Math.max(0.05, estStressMpa);
        const statusColor = sf < 1.0 || lr >= 85 ? "#f87171" : sf < 1.6 || lr >= 55 ? "#fbbf24" : "#4ade80";
        const statusLabel = sf < 1.0 || lr >= 85 ? "QUÁ TẢI" : sf < 1.6 || lr >= 55 ? "CẢNH BÁO" : "AN TOÀN";
        const matchedAct = actuators.find(
          (a) =>
            a.joint_name.toLowerCase().includes(selectedBody.id.toLowerCase().slice(0, 6)) ||
            selectedBody.name.toLowerCase().includes(a.joint_name.toLowerCase().replace("joint_", "").replace("j_", "").slice(0, 6))
        );
        const windSpd = Math.hypot(windMps[0], windMps[1], windMps[2]);
        const shareDragN = 0.5 * airDensity * dragCoeff * windSpd * windSpd * ((dims[1] * dims[2]) / 1e6);

        return (
          <div
            style={{
              position: "absolute",
              top: 12,
              right: 12,
              zIndex: 32,
              width: 268,
              background: "rgba(9, 14, 24, 0.94)",
              border: `1px solid ${statusColor}`,
              borderRadius: 9,
              padding: "10px 12px",
              backdropFilter: "blur(10px)",
              boxShadow: "0 12px 28px rgba(0,0,0,0.5)",
              fontSize: 10.5,
              color: "#e2e8f0",
              lineHeight: 1.48,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <b style={{ color: "#f8fafc", fontSize: 11.5 }}>{selectedBody.name}</b>
              <button
                className="btn"
                style={{ padding: "1px 6px", fontSize: 9.5 }}
                onClick={() => setSelectedBody(null)}
              >
                Đóng
              </button>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9.5, color: "#94a3b8", marginBottom: 6 }}>
              <span>{simRoleLabelVi(selectedBody.role)} • {dims[0].toFixed(0)}x{dims[1].toFixed(0)}x{dims[2].toFixed(0)} mm</span>
              <span style={{ color: statusColor, fontWeight: 700 }}>{statusLabel}</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, marginBottom: 6 }}>
              <div style={{ background: "#0f172a", padding: "4px 6px", borderRadius: 4 }}>
                <div style={{ fontSize: 8.5, color: "#64748b" }}>Phản lực / Tải</div>
                <div style={{ fontWeight: 700, color: "#38bdf8" }}>{fN.toFixed(2)} N ({lr}%)</div>
              </div>
              <div style={{ background: "#0f172a", padding: "4px 6px", borderRadius: 4 }}>
                <div style={{ fontSize: 8.5, color: "#64748b" }}>Ứng suất / Hệ số SF</div>
                <div style={{ fontWeight: 700, color: statusColor }}>{estStressMpa.toFixed(1)} MPa • {sf > 9 ? ">9" : sf.toFixed(2)}x</div>
              </div>
            </div>
            {matchedAct && (
              <div style={{ background: "rgba(30,41,59,0.65)", padding: "5px 6px", borderRadius: 4, marginBottom: 6, fontSize: 9.5 }}>
                <div style={{ fontWeight: 700, color: "#fde68a" }}>Khớp: {matchedAct.hardware_name || matchedAct.joint_name}</div>
                <div>Peak: <b>{matchedAct.peak_torque_nm.toFixed(3)} N.m</b> | RMS: {matchedAct.rms_torque_nm.toFixed(3)} N.m</div>
                <div>Tốc độ đỉnh: <b>{matchedAct.peak_rpm.toFixed(0)} RPM</b> | Tải: {Math.round(matchedAct.utilization_pct ?? 0)}% stall</div>
              </div>
            )}
            {windSpd > 0.2 && (
              <div style={{ background: "rgba(6,182,212,0.12)", border: "1px solid rgba(6,182,212,0.35)", padding: "4px 6px", borderRadius: 4, marginBottom: 6, fontSize: 9.5, color: "#bae6fd" }}>
                Cản gió cục bộ ({windSpd.toFixed(1)} m/s): <b>{shareDragN.toFixed(3)} N</b>
              </div>
            )}
            <div style={{ fontSize: 9.5, color: "#cbd5e1", marginBottom: 7 }}>
              {sf < 1.2
                ? "Khuyến nghị: tăng bề dày thành >= 4mm, thêm gân hoặc chuyển sang PETG-CF / Nhôm 6061."
                : "Chi tiết chịu tải ổn định ở khung thời gian hiện tại."}
            </div>
            {onSendBodyForceToFem && (
              <button
                className="btn btn-primary"
                style={{ width: "100%", justifyContent: "center", fontSize: 10, padding: "5px 8px" }}
                onClick={() => onSendBodyForceToFem(Math.max(10, Number(fN.toFixed(1))))}
              >
                Đẩy lực {Math.max(10, fN).toFixed(1)} N sang FEM 3D (Tab 2)
              </button>
            )}
          </div>
        );
      })()}

      {/* Zero-lag floating hover tooltip (single DOM node outside Canvas) */}
      {hoveredBody && (
        <div
          style={{
            position: "absolute",
            left: tooltipLeft,
            top: tooltipTop,
            zIndex: 40,
            minWidth: 196,
            maxWidth: 248,
            padding: "7px 10px",
            borderRadius: 6,
            background: "rgba(9, 14, 23, 0.92)",
            border: "1px solid rgba(56, 189, 248, 0.55)",
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.48)",
            backdropFilter: "blur(6px)",
            pointerEvents: "none",
            fontSize: 10.5,
            color: "#e2e8f0",
            lineHeight: 1.4,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  background: hoveredBody.color,
                  flexShrink: 0,
                  border: "1px solid rgba(255,255,255,0.35)",
                }}
              />
              <span
                style={{
                  fontWeight: 700,
                  color: "#f8fafc",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {hoveredBody.name}
              </span>
            </div>
            <span
              style={{
                fontSize: 9,
                fontWeight: 600,
                padding: "1px 5px",
                borderRadius: 4,
                background: "rgba(30, 41, 59, 0.95)",
                border: "1px solid #334155",
                color: "#7dd3fc",
                whiteSpace: "nowrap",
                flexShrink: 0,
              }}
            >
              {simRoleLabelVi(hoveredBody.role)}
            </span>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              marginTop: 4,
              paddingTop: 4,
              borderTop: "1px solid rgba(51, 65, 85, 0.7)",
              fontSize: 9.5,
              color: "#94a3b8",
            }}
          >
            <span>
              {hoveredBody.dims_mm[0].toFixed(0)}x{hoveredBody.dims_mm[1].toFixed(0)}x{hoveredBody.dims_mm[2].toFixed(0)} mm
            </span>
            <span style={{ color: "#e2e8f0", fontWeight: 600 }}>
              {hoveredBody.force_n.toFixed(1)} N
            </span>
            <span style={{ color: hoverLoadColor, fontWeight: 700 }}>
              {hoverLoadPct}% tải
            </span>
          </div>
        </div>
      )}

      {/* Legend overlay */}
      <div
        style={{
          position: "absolute",
          left: 10,
          bottom: 10,
          display: "flex",
          gap: 12,
          padding: "4px 9px",
          borderRadius: 5,
          background: "rgba(15, 23, 42, 0.85)",
          border: "1px solid #263143",
          fontSize: 10.5,
          color: "#cbd5e1",
          pointerEvents: "none",
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <span style={{ width: 12, height: 2, background: "#38bdf8", display: "inline-block" }} />
          Quỹ đạo thực (MuJoCo)
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <span style={{ width: 12, height: 2, borderTop: "2px dashed #f59e0b", display: "inline-block" }} />
          Odometry (Encoder + Trượt)
        </span>
      </div>

      {showForceMap && (
        <div
          style={{
            position: "absolute",
            right: 10,
            bottom: 10,
            width: 224,
            padding: "7px 10px",
            borderRadius: 6,
            background: "rgba(15, 23, 42, 0.90)",
            border: "1px solid #334155",
            fontSize: 9.5,
            color: "#e2e8f0",
            pointerEvents: "none",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600, marginBottom: 4 }}>
            <span>Đồ thị nhiệt lực (MuJoCo)</span>
            <span style={{ color: "#fca5a5" }}>
              {maxContactN > 0 ? `${maxContactN.toFixed(1)} N` : "0.0 N"}
            </span>
          </div>
          <div
            style={{
              height: 8,
              borderRadius: 4,
              background: "linear-gradient(90deg, #1a389e, #05b8db, #24c75c, #facc15, #f2332e)",
            }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3, color: "#94a3b8" }}>
            <span>0% (Lạnh)</span>
            <span>50%</span>
            <span>{maxTorqueNm > 0 ? `${maxTorqueNm.toFixed(2)} N.m` : "100%"}</span>
          </div>
        </div>
      )}
    </div>
  );
});
