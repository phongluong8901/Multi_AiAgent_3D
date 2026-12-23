import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { ThreeEvent, useThree } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { SketchEntity, SketchTopologyData } from "../types/robocad";
import { pointToPolylineDist2D, sampleThreePointArc } from "../utils/cad2dGeom";

export type LiveSketchTool =
  | "orbit"
  | "line"
  | "arc"
  | "rect"
  | "circle"
  | "spline"
  | "curved_wall"
  | "slot"
  | "iso_hole"
  | "trim";

export interface LiveSketch3DState {
  label: string;
  origin: [number, number, number];
  normal: [number, number, number];
  planeType: "XY" | "XZ" | "YZ" | "CUSTOM";
  tool: LiveSketchTool;
  entities: SketchEntity[];
  draftPts: [number, number][];
  gridSnapMm: 1 | 5;
  wallThickMm: number;
  cornerRadiusMm: number;
  holeThread: "M2" | "M3" | "M4" | "M5" | "M6";
  op: "boss" | "cut" | "intersect" | "xor" | "new_body" | "revolve";
  heightMm: number;
  draftDeg: number;
  symmetric: boolean;
  throughAll: boolean;
  flipNormal: boolean;
}

/** Exact 1:1 Right-Handed (xDir, yDir, zDir) basis matching engines/cad_kernel/feature_engine.py */
export function computePlaneBasis(normal: [number, number, number]) {
  const n = new THREE.Vector3(normal[0], normal[1], normal[2]);
  if (n.lengthSq() < 1e-9) n.set(0, 0, 1);
  n.normalize();
  const refUp = Math.abs(n.z) < 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const xDir = new THREE.Vector3().crossVectors(refUp, n).normalize();
  const yDir = new THREE.Vector3().crossVectors(n, xDir).normalize();
  const rotMat = new THREE.Matrix4().makeBasis(xDir, yDir, n);
  const quat = new THREE.Quaternion().setFromRotationMatrix(rotMat);
  return { xDir, yDir, zDir: n, rotMat, quat };
}

function sampleCatmullRom2D(pts: [number, number][], closed: boolean): [number, number][] {
  if (pts.length < 2) return pts;
  if (pts.length === 2) return pts;
  const out: [number, number][] = [];
  const n = pts.length;
  const segs = closed ? n : n - 1;
  const perSeg = Math.max(8, Math.min(16, Math.floor(84 / Math.max(1, segs))));
  for (let i = 0; i < segs; i++) {
    const p0 = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = closed ? pts[(i + 2) % n] : pts[Math.min(n - 1, i + 2)];
    for (let s = 0; s < perSeg; s++) {
      const t = s / perSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, y]);
    }
  }
  out.push(closed ? pts[0] : pts[n - 1]);
  return out;
}

function buildRibbonPolygon2D(rawPts: [number, number][], thicknessMm: number): [number, number][] {
  const samples = sampleCatmullRom2D(rawPts, false);
  if (samples.length < 2) return [];
  const halfW = Math.max(0.3, Math.min(20, thicknessMm * 0.5));
  const normals: [number, number][] = [];
  for (let i = 0; i < samples.length; i++) {
    const pp = samples[Math.max(0, i - 1)];
    const pn = samples[Math.min(samples.length - 1, i + 1)];
    const tx = pn[0] - pp[0];
    const ty = pn[1] - pp[1];
    const tl = Math.hypot(tx, ty);
    normals.push(tl < 1e-6 ? [0, 1] : [-ty / tl, tx / tl]);
  }
  const left: [number, number][] = samples.map((p, i) => [p[0] + normals[i][0] * halfW, p[1] + normals[i][1] * halfW]);
  const right: [number, number][] = samples.map((p, i) => [p[0] - normals[i][0] * halfW, p[1] - normals[i][1] * halfW]);
  const endCap: [number, number][] = [];
  const [ex, ey] = samples[samples.length - 1];
  const [enx, eny] = normals[normals.length - 1];
  const aEnd = Math.atan2(eny, enx);
  for (let k = 1; k <= 4; k++) {
    const a = aEnd - (Math.PI * k) / 5;
    endCap.push([ex + Math.cos(a) * halfW, ey + Math.sin(a) * halfW]);
  }
  const startCap: [number, number][] = [];
  const [sx, sy] = samples[0];
  const [snx, sny] = normals[0];
  const aStart = Math.atan2(-sny, -snx);
  for (let k = 1; k <= 4; k++) {
    const a = aStart - (Math.PI * k) / 5;
    startCap.push([sx + Math.cos(a) * halfW, sy + Math.sin(a) * halfW]);
  }
  return [...left, ...endCap, ...right.reverse(), ...startCap];
}

function entityToShape(ent: SketchEntity): THREE.Shape | null {
  if (ent.type === "iso_hole" || ent.type === "line" || ent.type === "arc") return null;
  const shape = new THREE.Shape();
  if (ent.type === "rect") {
    const cx = ent.x ?? 0;
    const cy = ent.y ?? 0;
    const w = Math.max(1, ent.width ?? 20);
    const h = Math.max(1, ent.height ?? 20);
    const r = Math.min(ent.corner_radius ?? 0, Math.min(w, h) * 0.42);
    const x = cx - w / 2;
    const y = cy - h / 2;
    if (r > 0.2) {
      shape.moveTo(x + r, y);
      shape.lineTo(x + w - r, y);
      shape.quadraticCurveTo(x + w, y, x + w, y + r);
      shape.lineTo(x + w, y + h - r);
      shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      shape.lineTo(x + r, y + h);
      shape.quadraticCurveTo(x, y + h, x, y + h - r);
      shape.lineTo(x, y + r);
      shape.quadraticCurveTo(x, y, x + r, y);
    } else {
      shape.moveTo(x, y);
      shape.lineTo(x + w, y);
      shape.lineTo(x + w, y + h);
      shape.lineTo(x, y + h);
      shape.closePath();
    }
    return shape;
  }
  if (ent.type === "circle") {
    shape.absarc(ent.x ?? 0, ent.y ?? 0, Math.max(0.8, ent.radius ?? 8), 0, Math.PI * 2, false);
    return shape;
  }
  if (ent.type === "slot") {
    const cx = ent.x ?? 0;
    const cy = ent.y ?? 0;
    const l = Math.max(4, ent.length ?? 24);
    const h = Math.max(2, ent.height ?? 8);
    const r = h / 2;
    const straight = Math.max(0.5, l - h);
    shape.absarc(cx - straight / 2, cy, r, Math.PI / 2, (Math.PI * 3) / 2, false);
    shape.absarc(cx + straight / 2, cy, r, -Math.PI / 2, Math.PI / 2, false);
    shape.closePath();
    return shape;
  }
  if (ent.type === "polygon" && ent.points && ent.points.length >= 3) {
    shape.moveTo(ent.points[0][0], ent.points[0][1]);
    for (let i = 1; i < ent.points.length; i++) shape.lineTo(ent.points[i][0], ent.points[i][1]);
    shape.closePath();
    return shape;
  }
  if (ent.type === "spline" && ent.points && ent.points.length >= 3) {
    const sm = sampleCatmullRom2D(ent.points, true);
    shape.moveTo(sm[0][0], sm[0][1]);
    for (let i = 1; i < sm.length; i++) shape.lineTo(sm[i][0], sm[i][1]);
    shape.closePath();
    return shape;
  }
  if (ent.type === "curved_wall" && ent.points && ent.points.length >= 2) {
    const rib = buildRibbonPolygon2D(ent.points, ent.thickness_mm ?? 4);
    if (rib.length < 6) return null;
    shape.moveTo(rib[0][0], rib[0][1]);
    for (let i = 1; i < rib.length; i++) shape.lineTo(rib[i][0], rib[i][1]);
    shape.closePath();
    return shape;
  }
  return null;
}

function getEntityCentroid2D(ent: SketchEntity): [number, number] {
  if (ent.points && ent.points.length > 0) {
    let sx = 0;
    let sy = 0;
    for (const [x, y] of ent.points) {
      sx += x;
      sy += y;
    }
    return [sx / ent.points.length, sy / ent.points.length];
  }
  return [ent.x ?? 0, ent.y ?? 0];
}

function getOutlinePoints2D(ent: SketchEntity): [number, number][] {
  if (ent.type === "line") {
    return [
      [ent.x ?? 0, ent.y ?? 0],
      [ent.x2 ?? ent.x ?? 0, ent.y2 ?? ent.y ?? 0],
    ];
  }
  if (ent.type === "arc") {
    return sampleThreePointArc(
      [ent.x ?? 0, ent.y ?? 0],
      [ent.xm ?? ent.x ?? 0, ent.ym ?? ent.y ?? 0],
      [ent.x2 ?? ent.x ?? 0, ent.y2 ?? ent.y ?? 0],
      24
    );
  }
  if (ent.type === "rect") {
    const cx = ent.x ?? 0;
    const cy = ent.y ?? 0;
    const hw = (ent.width ?? 20) * 0.5;
    const hh = (ent.height ?? 20) * 0.5;
    return [
      [cx - hw, cy - hh],
      [cx + hw, cy - hh],
      [cx + hw, cy + hh],
      [cx - hw, cy + hh],
      [cx - hw, cy - hh],
    ];
  }
  if (ent.type === "circle" || ent.type === "iso_hole") {
    const cx = ent.x ?? 0;
    const cy = ent.y ?? 0;
    const r = ent.type === "iso_hole" ? 2.2 : Math.max(0.8, ent.radius ?? 8);
    const pts: [number, number][] = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  }
  if (ent.type === "slot") {
    const cx = ent.x ?? 0;
    const cy = ent.y ?? 0;
    const r = Math.max(1, (ent.height ?? 8) * 0.5);
    const s = Math.max(0.5, (ent.length ?? 24) - r * 2) * 0.5;
    const pts: [number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / 10;
      pts.push([cx + s + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI / 2 + (Math.PI * i) / 10;
      pts.push([cx - s + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    pts.push(pts[0]);
    return pts;
  }
  if (ent.type === "polygon" && ent.points && ent.points.length >= 2) {
    return [...ent.points, ent.points[0]];
  }
  if (ent.type === "spline" && ent.points && ent.points.length >= 3) {
    return sampleCatmullRom2D(ent.points, true);
  }
  if (ent.type === "curved_wall" && ent.points && ent.points.length >= 2) {
    const rib = buildRibbonPolygon2D(ent.points, ent.thickness_mm ?? 4);
    return rib.length >= 3 ? [...rib, rib[0]] : ent.points;
  }
  return [];
}

/** 3 Clickable Translucent SolidWorks / Fusion 360 Origin Datum Planes inside 3D Viewport */
export function OriginPlanes3D({
  size = 110,
  onSelect,
}: {
  size?: number;
  onSelect: (plane: "XY" | "XZ" | "YZ") => void;
}) {
  const [hovered, setHovered] = useState<"XY" | "XZ" | "YZ" | null>(null);
  const half = size * 0.5;
  const border: [number, number, number][] = [
    [-half, -half, 0],
    [half, -half, 0],
    [half, half, 0],
    [-half, half, 0],
    [-half, -half, 0],
  ];

  const defs: Array<{
    id: "XY" | "XZ" | "YZ";
    label: string;
    color: string;
    rot: [number, number, number];
    tagPos: [number, number, number];
  }> = [
    { id: "XY", label: "XY • Đáy (Top)", color: "#38bdf8", rot: [0, 0, 0], tagPos: [half * 0.72, -half * 0.78, 1] },
    { id: "XZ", label: "XZ • Đứng (Front)", color: "#f59e0b", rot: [Math.PI / 2, 0, 0], tagPos: [half * 0.72, half * 0.72, 1] },
    { id: "YZ", label: "YZ • Cạnh (Right)", color: "#22c55e", rot: [Math.PI / 2, Math.PI / 2, 0], tagPos: [half * 0.72, half * 0.72, 1] },
  ];

  return (
    <group>
      {defs.map((d) => {
        const isH = hovered === d.id;
        return (
          <group key={d.id} rotation={d.rot}>
            <mesh
              onPointerOver={(e) => {
                e.stopPropagation();
                setHovered(d.id);
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                setHovered((prev) => (prev === d.id ? null : prev));
                document.body.style.cursor = "default";
              }}
              onClick={(e) => {
                e.stopPropagation();
                document.body.style.cursor = "default";
                onSelect(d.id);
              }}
            >
              <planeGeometry args={[size, size]} />
              <meshBasicMaterial
                color={d.color}
                transparent
                opacity={isH ? 0.24 : 0.08}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
            <Line points={border} color={d.color} lineWidth={isH ? 2.6 : 1.3} transparent opacity={isH ? 1 : 0.65} />
            <Html position={d.tagPos} center style={{ pointerEvents: "none" }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: "2px 6px",
                  borderRadius: 4,
                  background: isH ? d.color : "rgba(15, 23, 42, 0.85)",
                  color: isH ? "#090f1d" : d.color,
                  border: `1px solid ${d.color}`,
                  whiteSpace: "nowrap",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
                }}
              >
                {d.label}
              </div>
            </Html>
          </group>
        );
      })}
      {/* Origin Marker */}
      <mesh>
        <sphereGeometry args={[2.2, 16, 16]} />
        <meshBasicMaterial color="#facc15" />
      </mesh>
    </group>
  );
}

/** Smoothly aligns camera Normal-To the active sketch plane when triggered */
export function SketchCameraAligner({
  sketch,
  alignTick,
  focusSize,
  controlsRef,
}: {
  sketch: LiveSketch3DState | null | undefined;
  alignTick?: number;
  focusSize?: number;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  useEffect(() => {
    if (!sketch || !alignTick) return;
    const { zDir } = computePlaneBasis(sketch.normal);
    const origin = new THREE.Vector3(...sketch.origin);
    const dist = Math.max(115, (focusSize ?? 120) * 1.65);
    camera.up.set(0, 0, 1);
    camera.position.copy(origin).addScaledVector(zDir, dist);
    if (Math.abs(zDir.z) > 0.98) {
      // Avoid OrbitControls polar singularity at exact top/bottom poles on Z-up scene
      camera.position.y -= 0.02;
    }
    camera.lookAt(origin);
    camera.updateProjectionMatrix();
    if (controlsRef.current) {
      controlsRef.current.target.copy(origin);
      controlsRef.current.update();
    }
  }, [camera, sketch?.origin[0], sketch?.origin[1], sketch?.origin[2], sketch?.normal[0], sketch?.normal[1], sketch?.normal[2], alignTick, focusSize, controlsRef]);
  return null;
}

/** Native 3D Face Sketching + Translucent Ghost Solid + Draggable Push/Pull Blue Arrow Handle */
export function ActiveSketch3D({
  sketch,
  spanMm = 140,
  onUpdate,
  onDraggingHandleChange,
  topology = null,
  onTrim3DAtUv,
}: {
  sketch: LiveSketch3DState;
  spanMm?: number;
  onUpdate: (updater: (prev: LiveSketch3DState) => LiveSketch3DState) => void;
  onDraggingHandleChange: (dragging: boolean) => void;
  topology?: SketchTopologyData | null;
  onTrim3DAtUv?: (uv: [number, number]) => void;
}) {
  const { camera, gl } = useThree();
  const [cursorUv, setCursorUv] = useState<[number, number]>([0, 0]);
  const [dragStartUv, setDragStartUv] = useState<[number, number] | null>(null);
  const [snapTarget, setSnapTarget] = useState<[number, number] | null>(null);
  const [alignGuide, setAlignGuide] = useState<{ h?: number; v?: number }>({});
  const [draggingArrow, setDraggingArrow] = useState<boolean>(false);

  const dragArrowStartRef = useRef<{ planeRayOrigin: THREE.Vector3; initSignedH: number } | null>(null);

  const basis = useMemo(() => computePlaneBasis(sketch.normal), [sketch.normal]);
  const planeSize = Math.max(120, Math.min(280, spanMm * 1.25));
  const half = planeSize * 0.5;

  const worldToLocalMat = useMemo(() => {
    const m = new THREE.Matrix4();
    m.compose(
      new THREE.Vector3(...sketch.origin),
      basis.quat,
      new THREE.Vector3(1, 1, 1)
    );
    return m.clone().invert();
  }, [sketch.origin, basis.quat]);

  // Snap candidates: origin + previous draft points + existing entity centers/endpoints
  const snapPoints = useMemo(() => {
    const pts: [number, number][] = [[0, 0]];
    for (const p of sketch.draftPts) pts.push(p);
    for (const e of sketch.entities) {
      if (e.points) for (const p of e.points) pts.push(p);
      if (e.x !== undefined && e.y !== undefined) pts.push([e.x, e.y]);
    }
    return pts;
  }, [sketch.draftPts, sketch.entities]);

  const convertEventToUv = (e: ThreeEvent<PointerEvent | MouseEvent>): [number, number] => {
    const local = e.point.clone().applyMatrix4(worldToLocalMat);
    let u = local.x;
    let v = local.y;

    // 1. OSNAP to Origin / existing endpoints within 2.8mm
    let foundSnap: [number, number] | null = null;
    for (const sp of snapPoints) {
      if (Math.hypot(u - sp[0], v - sp[1]) <= 2.8) {
        u = sp[0];
        v = sp[1];
        foundSnap = sp;
        break;
      }
    }
    setSnapTarget(foundSnap);

    // 2. Grid snap when not OSNAP-locked
    if (!foundSnap) {
      const g = sketch.gridSnapMm;
      u = Math.round(u / g) * g;
      v = Math.round(v / g) * g;
    }

    // 3. H/V inference guides against origin & last draft point
    const refPts: [number, number][] = [[0, 0]];
    if (sketch.draftPts.length > 0) refPts.push(sketch.draftPts[sketch.draftPts.length - 1]);
    const gState: { h?: number; v?: number } = {};
    for (const rp of refPts) {
      if (Math.abs(v - rp[1]) < 0.05) gState.h = rp[1];
      if (Math.abs(u - rp[0]) < 0.05) gState.v = rp[0];
    }
    setAlignGuide(gState);
    return [Number(u.toFixed(2)), Number(v.toFixed(2))];
  };

  const commitDraftPolyline = () => {
    if (sketch.tool === "curved_wall" && sketch.draftPts.length >= 2) {
      onUpdate((prev) => ({
        ...prev,
        entities: [
          ...prev.entities,
          {
            id: `sk3_cw_${Math.random().toString(36).slice(2, 6)}`,
            type: "curved_wall",
            op: prev.op === "cut" ? "cut" : "add",
            points: prev.draftPts,
            thickness_mm: prev.wallThickMm,
          },
        ],
        draftPts: [],
      }));
    } else if (sketch.tool === "spline" && sketch.draftPts.length >= 3) {
      onUpdate((prev) => ({
        ...prev,
        entities: [
          ...prev.entities,
          {
            id: `sk3_sp_${Math.random().toString(36).slice(2, 6)}`,
            type: "spline",
            op: prev.op === "cut" ? "cut" : "add",
            points: prev.draftPts,
          },
        ],
        draftPts: [],
      }));
    } else if (sketch.tool === "line" && sketch.draftPts.length >= 3) {
      onUpdate((prev) => ({
        ...prev,
        entities: [
          ...prev.entities,
          {
            id: `sk3_pg_${Math.random().toString(36).slice(2, 6)}`,
            type: "polygon",
            op: prev.op === "cut" ? "cut" : "add",
            points: prev.draftPts,
          },
        ],
        draftPts: [],
      }));
    }
  };

  const handlePlanePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (sketch.tool === "orbit" || e.button !== 0 || draggingArrow) return;
    e.stopPropagation();
    const pt = convertEventToUv(e);

    if (sketch.tool === "iso_hole") {
      onUpdate((prev) => ({
        ...prev,
        entities: [
          ...prev.entities,
          {
            id: `sk3_ih_${Math.random().toString(36).slice(2, 6)}`,
            type: "iso_hole",
            op: "cut",
            x: pt[0],
            y: pt[1],
            thread_size: prev.holeThread,
            hole_fit: "clearance_normal",
          },
        ],
      }));
      return;
    }

    if (sketch.tool === "trim") {
      onTrim3DAtUv?.(pt);
      return;
    }

    if (sketch.tool === "arc") {
      if (sketch.draftPts.length < 2) {
        onUpdate((prev) => ({ ...prev, draftPts: [...prev.draftPts, pt] }));
      } else {
        const [p1, p2] = sketch.draftPts;
        onUpdate((prev) => ({
          ...prev,
          entities: [
            ...prev.entities,
            {
              id: `sk3_arc_${Math.random().toString(36).slice(2, 6)}`,
              type: "arc",
              op: prev.op === "cut" ? "cut" : "add",
              x: p1[0],
              y: p1[1],
              xm: pt[0],
              ym: pt[1],
              x2: p2[0],
              y2: p2[1],
            },
          ],
          draftPts: [],
        }));
      }
      return;
    }

    if (sketch.tool === "line" || sketch.tool === "spline" || sketch.tool === "curved_wall") {
      // Auto-close polygon/spline when clicking back onto first vertex
      if (
        (sketch.tool === "line" || sketch.tool === "spline") &&
        sketch.draftPts.length >= 3 &&
        Math.hypot(pt[0] - sketch.draftPts[0][0], pt[1] - sketch.draftPts[0][1]) <= 3.0
      ) {
        commitDraftPolyline();
        return;
      }
      onUpdate((prev) => ({ ...prev, draftPts: [...prev.draftPts, pt] }));
    } else {
      setDragStartUv(pt);
      setCursorUv(pt);
    }
  };

  const handlePlanePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (sketch.tool === "orbit" || draggingArrow) return;
    e.stopPropagation();
    setCursorUv(convertEventToUv(e));
  };

  const handlePlanePointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (sketch.tool === "orbit" || e.button !== 0 || !dragStartUv || draggingArrow) return;
    e.stopPropagation();
    const end = convertEventToUv(e);
    const dx = end[0] - dragStartUv[0];
    const dy = end[1] - dragStartUv[1];
    const cx = Number(((dragStartUv[0] + end[0]) * 0.5).toFixed(2));
    const cy = Number(((dragStartUv[1] + end[1]) * 0.5).toFixed(2));
    const w = Math.abs(dx);
    const h = Math.abs(dy);

    if (sketch.tool === "rect" && w >= 2 && h >= 2) {
      onUpdate((prev) => ({
        ...prev,
        entities: [
          ...prev.entities,
          {
            id: `sk3_r_${Math.random().toString(36).slice(2, 6)}`,
            type: "rect",
            op: prev.op === "cut" ? "cut" : "add",
            x: cx,
            y: cy,
            width: Number(w.toFixed(2)),
            height: Number(h.toFixed(2)),
            corner_radius: Math.min(prev.cornerRadiusMm, Math.min(w, h) * 0.4),
          },
        ],
      }));
    } else if (sketch.tool === "circle") {
      const r = Math.hypot(dx, dy);
      if (r >= 1.2) {
        onUpdate((prev) => ({
          ...prev,
          entities: [
            ...prev.entities,
            {
              id: `sk3_c_${Math.random().toString(36).slice(2, 6)}`,
              type: "circle",
              op: prev.op === "cut" ? "cut" : "add",
              x: dragStartUv[0],
              y: dragStartUv[1],
              radius: Number(r.toFixed(2)),
            },
          ],
        }));
      }
    } else if (sketch.tool === "slot" && Math.max(w, h) >= 4) {
      onUpdate((prev) => ({
        ...prev,
        entities: [
          ...prev.entities,
          {
            id: `sk3_sl_${Math.random().toString(36).slice(2, 6)}`,
            type: "slot",
            op: prev.op === "cut" ? "cut" : "add",
            x: cx,
            y: cy,
            length: Number(Math.max(w, 8).toFixed(2)),
            height: Number(Math.max(Math.min(h, 24), 4).toFixed(2)),
          },
        ],
      }));
    }
    setDragStartUv(null);
  };

  // Global pointer listeners for silky-smooth 3D Push/Pull Blue Arrow dragging
  useEffect(() => {
    if (!draggingArrow) return;
    const axisWorld = (sketch.flipNormal ? basis.zDir.clone().negate() : basis.zDir.clone()).normalize();
    const originWorld = new THREE.Vector3(...sketch.origin);
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    // Build vertical drag plane containing the extrusion axis facing camera
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    const side = new THREE.Vector3().crossVectors(axisWorld, camDir);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    const dragPlaneNormal = new THREE.Vector3().crossVectors(side, axisWorld).normalize();
    const dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(dragPlaneNormal, originWorld);
    const hitPt = new THREE.Vector3();

    const onMove = (ev: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (!raycaster.ray.intersectPlane(dragPlane, hitPt)) return;
      const distSigned = hitPt.clone().sub(originWorld).dot(axisWorld);
      const snapped = Math.round(distSigned * 2) / 2;
      if (Math.abs(snapped) < 0.5) return;
      onUpdate((prev) => ({
        ...prev,
        op:
          snapped >= 0
            ? prev.op === "cut" || prev.op === "revolve"
              ? "boss"
              : prev.op
            : "cut",
        heightMm: Math.min(250, Math.max(0.5, Math.abs(snapped))),
      }));
    };

    const onUp = () => {
      setDraggingArrow(false);
      dragArrowStartRef.current = null;
      onDraggingHandleChange(false);
      document.body.style.cursor = "default";
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [draggingArrow, camera, gl.domElement, basis.zDir, sketch.origin, sketch.flipNormal, onUpdate, onDraggingHandleChange]);

  // Grid line geometry in local XY plane (Z=0.1)
  const gridGeo = useMemo(() => {
    const minor: number[] = [];
    const major: number[] = [];
    const step = 5;
    const start = Math.floor(-half / step) * step;
    for (let x = start; x <= half; x += step) {
      const target = Math.abs(x % 10) < 0.01 ? major : minor;
      target.push(x, -half, 0.08, x, half, 0.08);
      target.push(-half, x, 0.08, half, x, 0.08);
    }
    const gMin = new THREE.BufferGeometry();
    gMin.setAttribute("position", new THREE.Float32BufferAttribute(minor, 3));
    const gMaj = new THREE.BufferGeometry();
    gMaj.setAttribute("position", new THREE.Float32BufferAttribute(major, 3));
    return { gMin, gMaj };
  }, [half]);

  useEffect(() => {
    return () => {
      gridGeo.gMin.dispose();
      gridGeo.gMaj.dispose();
    };
  }, [gridGeo]);

  // Real-time 3D Translucent Ghost Solid (THREE.ExtrudeGeometry) synced to heightMm & op
  const ghostGeos = useMemo(() => {
    const signedDir = (sketch.op === "cut" ? -1 : 1) * (sketch.flipNormal ? -1 : 1);
    const depth = Math.max(0.5, sketch.heightMm);
    const list: Array<{ key: string; geo: THREE.ExtrudeGeometry; zOffset: number }> = [];
    for (const ent of sketch.entities) {
      const shape = entityToShape(ent);
      if (!shape) continue;
      try {
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth,
          bevelEnabled: false,
          curveSegments: 24,
        });
        list.push({
          key: ent.id,
          geo,
          zOffset: signedDir < 0 ? -depth : sketch.symmetric ? -depth * 0.5 : 0,
        });
      } catch {
        // skip degenerate draft shape
      }
    }
    return list;
  }, [sketch.entities, sketch.heightMm, sketch.op, sketch.flipNormal, sketch.symmetric]);

  useEffect(() => {
    return () => {
      for (const item of ghostGeos) item.geo.dispose();
    };
  }, [ghostGeos]);

  // Handle centroid for draggable 3D Push/Pull Blue Arrow
  const arrowAnchor = useMemo<[number, number, number] | null>(() => {
    const solidEnts = sketch.entities.filter((e) => e.type !== "iso_hole");
    if (solidEnts.length === 0) return null;
    const last = solidEnts[solidEnts.length - 1];
    const [cx, cy] = getEntityCentroid2D(last);
    const signedDir = (sketch.op === "cut" ? -1 : 1) * (sketch.flipNormal ? -1 : 1);
    const zTip = sketch.symmetric
      ? sketch.heightMm * 0.5 * signedDir
      : sketch.heightMm * signedDir;
    return [cx, cy, zTip];
  }, [sketch.entities, sketch.heightMm, sketch.op, sketch.flipNormal, sketch.symmetric]);

  // Live draft preview for Line / Arc / Polyline / Curved Wall
  const draftLinePts = useMemo<[number, number, number][]>(() => {
    if (sketch.draftPts.length === 0) return [];
    if (sketch.tool === "arc" && sketch.draftPts.length === 2) {
      return sampleThreePointArc(sketch.draftPts[0], cursorUv, sketch.draftPts[1], 24).map(([x, y]) => [x, y, 0.35]);
    }
    const pts = [...sketch.draftPts, cursorUv];
    if (sketch.tool === "curved_wall") {
      const rib = buildRibbonPolygon2D(pts, sketch.wallThickMm);
      return rib.concat([rib[0] ?? pts[0]]).map(([x, y]) => [x, y, 0.35]);
    }
    if (sketch.tool === "spline" && pts.length >= 3) {
      return sampleCatmullRom2D(pts, true).map(([x, y]) => [x, y, 0.35]);
    }
    return pts.map(([x, y]) => [x, y, 0.35]);
  }, [sketch.draftPts, cursorUv, sketch.tool, sketch.wallThickMm]);

  const hoveredTrimSeg3D = useMemo(() => {
    if (sketch.tool !== "trim" || !topology?.segments?.length) return null;
    let best = null as (typeof topology.segments)[number] | null;
    let bestD = 7.0;
    for (const seg of topology.segments) {
      const d = pointToPolylineDist2D(cursorUv[0], cursorUv[1], seg.points);
      if (d < bestD) {
        bestD = d;
        best = seg;
      }
    }
    return best;
  }, [sketch.tool, topology?.segments, cursorUv]);

  // Shaded Sketch Contour region meshes on 3D face sketch plane
  const regionGeos = useMemo(() => {
    if (!topology?.regions?.length) return [];
    const list: Array<{ id: string; geo: THREE.ShapeGeometry }> = [];
    for (const reg of topology.regions) {
      if (reg.outer_points.length < 3) continue;
      const sh = new THREE.Shape();
      sh.moveTo(reg.outer_points[0][0], reg.outer_points[0][1]);
      for (let i = 1; i < reg.outer_points.length; i++) {
        sh.lineTo(reg.outer_points[i][0], reg.outer_points[i][1]);
      }
      sh.closePath();
      for (const hp of reg.hole_points) {
        if (hp.length < 3) continue;
        const hole = new THREE.Path();
        hole.moveTo(hp[0][0], hp[0][1]);
        for (let i = 1; i < hp.length; i++) hole.lineTo(hp[i][0], hp[i][1]);
        hole.closePath();
        sh.holes.push(hole);
      }
      try {
        list.push({ id: reg.id, geo: new THREE.ShapeGeometry(sh) });
      } catch {
        // skip invalid region shape
      }
    }
    return list;
  }, [topology?.regions]);

  useEffect(() => {
    return () => {
      for (const rg of regionGeos) rg.geo.dispose();
    };
  }, [regionGeos]);

  const signedDir = (sketch.op === "cut" ? -1 : 1) * (sketch.flipNormal ? -1 : 1);
  const ghostColor =
    sketch.op === "cut"
      ? "#f43f5e"
      : sketch.op === "intersect"
      ? "#06b6d4"
      : sketch.op === "xor"
      ? "#f59e0b"
      : sketch.op === "new_body"
      ? "#a855f7"
      : "#22c55e";
  const borderPts: [number, number, number][] = [
    [-half, -half, 0.1],
    [half, -half, 0.1],
    [half, half, 0.1],
    [-half, half, 0.1],
    [-half, -half, 0.1],
  ];

  // Live floating dimension badge text while dragging rect/circle
  const dragDimLabel = useMemo(() => {
    if (!dragStartUv) return null;
    if (sketch.tool === "rect") {
      const w = Math.abs(cursorUv[0] - dragStartUv[0]);
      const h = Math.abs(cursorUv[1] - dragStartUv[1]);
      return `${w.toFixed(1)} x ${h.toFixed(1)} mm`;
    }
    if (sketch.tool === "circle") {
      const d = Math.hypot(cursorUv[0] - dragStartUv[0], cursorUv[1] - dragStartUv[1]) * 2;
      return `Ø ${d.toFixed(1)} mm`;
    }
    if (sketch.tool === "slot") {
      const l = Math.abs(cursorUv[0] - dragStartUv[0]);
      return `L = ${l.toFixed(1)} mm`;
    }
    return null;
  }, [dragStartUv, cursorUv, sketch.tool]);

  return (
    <group position={sketch.origin} quaternion={basis.quat}>
      {/* Interactive Raycast Sketch Plane */}
      <mesh
        raycast={sketch.tool === "orbit" ? () => null : undefined}
        onPointerDown={handlePlanePointerDown}
        onPointerMove={handlePlanePointerMove}
        onPointerUp={handlePlanePointerUp}
        onDoubleClick={(e) => {
          if (sketch.tool === "orbit") return;
          e.stopPropagation();
          commitDraftPolyline();
        }}
      >
        <planeGeometry args={[planeSize, planeSize]} />
        <meshBasicMaterial color="#0284c7" transparent opacity={0.07} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {/* Crisp CAD Grid */}
      <lineSegments geometry={gridGeo.gMin}>
        <lineBasicMaterial color="#38bdf8" transparent opacity={0.11} />
      </lineSegments>
      <lineSegments geometry={gridGeo.gMaj}>
        <lineBasicMaterial color="#38bdf8" transparent opacity={0.25} />
      </lineSegments>
      <Line points={borderPts} color="#38bdf8" lineWidth={1.6} transparent opacity={0.8} />

      {/* Local U (Red) / V (Green) Axes + Origin Circle */}
      <Line points={[[-half, 0, 0.14], [half, 0, 0.14]]} color="#ef4444" lineWidth={1.2} dashed dashSize={4} gapSize={2.5} />
      <Line points={[[0, -half, 0.14], [0, half, 0.14]]} color="#22c55e" lineWidth={1.2} dashed dashSize={4} gapSize={2.5} />
      <mesh position={[0, 0, 0.2]}>
        <ringGeometry args={[1.4, 2.1, 24]} />
        <meshBasicMaterial color="#facc15" side={THREE.DoubleSide} />
      </mesh>

      {/* Inference Alignment Guides */}
      {alignGuide.h !== undefined && (
        <Line points={[[-half, alignGuide.h, 0.25], [half, alignGuide.h, 0.25]]} color="#22d3ee" lineWidth={1.1} dashed dashSize={3} gapSize={2} />
      )}
      {alignGuide.v !== undefined && (
        <Line points={[[alignGuide.v, -half, 0.25], [alignGuide.v, half, 0.25]]} color="#22d3ee" lineWidth={1.1} dashed dashSize={3} gapSize={2} />
      )}

      {/* Shaded Sketch Contours on 3D Sketch Plane */}
      {regionGeos.map((rg) => (
        <mesh key={rg.id} geometry={rg.geo} position={[0, 0, 0.16]}>
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.14} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}

      {/* Committed Sketch Curves on Face */}
      {sketch.entities.map((ent) => {
        const pts = getOutlinePoints2D(ent);
        if (pts.length < 2) return null;
        return (
          <Line
            key={`ol_${ent.id}`}
            points={pts.map(([x, y]) => [x, y, 0.3])}
            color={ent.construction ? "#94a3b8" : ent.op === "cut" ? "#fb7185" : "#38bdf8"}
            lineWidth={2.4}
          />
        );
      })}

      {/* Glowing Red Preview for 3D Power-Trim */}
      {hoveredTrimSeg3D && hoveredTrimSeg3D.points.length >= 2 && (
        <Line
          points={hoveredTrimSeg3D.points.map(([x, y]) => [x, y, 0.44])}
          color="#ef4444"
          lineWidth={4.5}
        />
      )}

      {/* Live Draft Polyline / Thickened Curved Wall Preview */}
      {draftLinePts.length >= 2 && (
        <Line points={draftLinePts} color="#facc15" lineWidth={2.2} />
      )}
      {sketch.draftPts.map((p, i) => (
        <mesh key={`dp_${i}`} position={[p[0], p[1], 0.42]}>
          <sphereGeometry args={[i === 0 ? 1.8 : 1.2, 12, 12]} />
          <meshBasicMaterial color={i === 0 && sketch.draftPts.length >= 3 ? "#4ade80" : "#facc15"} />
        </mesh>
      ))}

      {/* Live Drag Preview for Rect / Circle / Slot */}
      {dragStartUv && sketch.tool === "rect" && (
        <>
          <Line
            points={[
              [dragStartUv[0], dragStartUv[1], 0.35],
              [cursorUv[0], dragStartUv[1], 0.35],
              [cursorUv[0], cursorUv[1], 0.35],
              [dragStartUv[0], cursorUv[1], 0.35],
              [dragStartUv[0], dragStartUv[1], 0.35],
            ]}
            color="#facc15"
            lineWidth={2.4}
          />
        </>
      )}
      {dragStartUv && sketch.tool === "circle" && (() => {
        const r = Math.hypot(cursorUv[0] - dragStartUv[0], cursorUv[1] - dragStartUv[1]);
        const pts: [number, number, number][] = [];
        for (let i = 0; i <= 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          pts.push([dragStartUv[0] + Math.cos(a) * r, dragStartUv[1] + Math.sin(a) * r, 0.35]);
        }
        return <Line points={pts} color="#facc15" lineWidth={2.4} />;
      })()}

      {/* Live Floating Dimension Badge during drag */}
      {dragStartUv && dragDimLabel && (
        <Html position={[(dragStartUv[0] + cursorUv[0]) * 0.5, (dragStartUv[1] + cursorUv[1]) * 0.5, 2.5]} center style={{ pointerEvents: "none" }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 6px", borderRadius: 4, background: "rgba(15,23,42,0.92)", border: "1px solid #facc15", color: "#fef08a", whiteSpace: "nowrap" }}>
            {dragDimLabel}
          </div>
        </Html>
      )}

      {/* Gold OSNAP Marker */}
      {snapTarget && (
        <mesh position={[snapTarget[0], snapTarget[1], 0.45]}>
          <ringGeometry args={[1.6, 2.3, 4]} />
          <meshBasicMaterial color="#facc15" side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Real-Time Translucent 3D Ghost Solid (ExtrudeGeometry) */}
      {ghostGeos.map((g) => (
        <mesh key={g.key} geometry={g.geo} position={[0, 0, g.zOffset]}>
          <meshPhysicalMaterial
            color={ghostColor}
            transparent
            opacity={0.34}
            roughness={0.25}
            metalness={0.1}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
          <lineSegments>
            <edgesGeometry args={[g.geo]} />
            <lineBasicMaterial color={sketch.op === "cut" ? "#fda4af" : "#7dd3fc"} transparent opacity={0.85} />
          </lineSegments>
        </mesh>
      ))}

      {/* Draggable 3D Push/Pull Blue Arrow Handle (Fusion 360 Style) */}
      {arrowAnchor && (
        <group
          position={arrowAnchor}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = "ns-resize";
          }}
          onPointerOut={() => {
            if (!draggingArrow) document.body.style.cursor = "default";
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            setDraggingArrow(true);
            onDraggingHandleChange(true);
            document.body.style.cursor = "ns-resize";
          }}
        >
          <mesh position={[0, 0, 8 * signedDir]}>
            <cylinderGeometry args={[1.35, 1.35, 16, 12]} />
            <meshBasicMaterial color={sketch.op === "cut" ? "#f43f5e" : "#38bdf8"} />
          </mesh>
          <mesh position={[0, 0, 18 * signedDir]} rotation={[signedDir > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0]}>
            <coneGeometry args={[3.8, 9, 18]} />
            <meshBasicMaterial color={draggingArrow ? "#facc15" : sketch.op === "cut" ? "#fb7185" : "#0ea5e9"} />
          </mesh>
          <Html position={[6, 6, 22 * signedDir]} center style={{ pointerEvents: "none" }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: "2px 7px",
                borderRadius: 5,
                background: "rgba(9,15,29,0.92)",
                border: `1px solid ${sketch.op === "cut" ? "#fb7185" : "#38bdf8"}`,
                color: sketch.op === "cut" ? "#fecdd3" : "#bae6fd",
                whiteSpace: "nowrap",
              }}
            >
              {sketch.op === "cut" ? `-${sketch.heightMm.toFixed(1)}` : `+${sketch.heightMm.toFixed(1)}`} mm
            </div>
          </Html>
        </group>
      )}
    </group>
  );
}
