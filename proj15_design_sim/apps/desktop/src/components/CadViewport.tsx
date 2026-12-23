import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Grid, Line, TransformControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { BuiltinHardwareVisualModel } from "./HardwareVisualModels";
import { StudioEnvironment } from "./StudioEnvironment";
import {
  ActiveSketch3D,
  OriginPlanes3D,
  SketchCameraAligner,
  type LiveSketch3DState,
} from "./CadSketch3DLayer";
import type { AssemblyFacePick } from "../utils/assemblyFaceMate";
import type {
  AssemblyAnalysis,
  AssemblySceneItem,
  AssemblyWireRoute,
  CadMeshData,
  EdgeMetadata,
  FastenerPlacement,
  PlacedAccessoryInstance,
  SketchTopologyData,
} from "../types/robocad";

export type ViewportMode = "part" | "assembly";
export type HeatmapMode = "none" | "stress" | "thermal";
export type SectionAxis = "off" | "X" | "Y" | "Z";
export type SectionMode = "off" | "X" | "Y" | "Z" | "oblique" | "quarter";
export type ExplodeMode = "radial" | "vertical_z" | "horizontal_xy";
export type CameraPreset = "iso" | "top" | "bottom" | "front" | "back" | "left" | "right";
export type DisplayStyle = "shaded_edges" | "shaded" | "xray" | "wireframe";
export type ViewportTheme = "dark" | "light";
export type GizmoMode = "off" | "translate" | "rotate";

export interface SectionConfig {
  mode: SectionMode;
  offset: number;
  offsetB: number;
  azimuthDeg: number;
  tiltDeg: number;
  flip: boolean;
  showPlane: boolean;
}

export const DEFAULT_SECTION_CONFIG: SectionConfig = {
  mode: "off",
  offset: 0,
  offsetB: 0,
  azimuthDeg: 45,
  tiltDeg: 18,
  flip: false,
  showPlane: true,
};

export interface CaliperMeasurement {
  p1: [number, number, number] | null;
  p2: [number, number, number] | null;
}

export interface DatumPlaneVisual {
  origin: [number, number, number];
  normal: [number, number, number];
  size?: number;
  preview?: {
    op: "boss" | "cut";
    shape: "rect" | "circle" | "ellipse" | "slot" | "existing_sketch";
    u: number;
    v: number;
    w: number;
    h: number;
    extrudeH: number;
  };
}

interface Props {
  mode: ViewportMode;
  meshData: CadMeshData | null;
  partColor?: string;
  assembly: AssemblyAnalysis | null;
  assemblyItems?: AssemblySceneItem[];
  assemblyWires?: AssemblyWireRoute[];
  showWires?: boolean;
  selectedAssemblyUid?: string | null;
  onSelectAssemblyUid?: (uid: string) => void;
  collidingUids?: Set<string>;
  totalComMm?: [number, number, number] | null;
  gizmoMode?: GizmoMode;
  gizmoSnapMm?: number;
  explodeFactor?: number;
  explodeMode?: ExplodeMode;
  showExplodeLines?: boolean;
  sectionConfig?: SectionConfig;
  onTransformAssemblyItem?: (
    uid: string,
    posMm: [number, number, number],
    rotDeg: [number, number, number]
  ) => void;
  fasteners?: FastenerPlacement[];
  placedAccessories?: PlacedAccessoryInstance[];
  showFasteners?: boolean;
  displayStyle?: DisplayStyle;
  selectedFace: number | null;
  onSelectFace: (faceId: number) => void;
  edgePickEnabled?: boolean;
  selectedEdgeIds?: number[];
  onToggleEdge?: (edgeId: number) => void;
  onContextMenuFace?: (info: { faceId: number; clientX: number; clientY: number }) => void;
  onContextMenuItem?: (info: { uid: string; clientX: number; clientY: number }) => void;
  heatmapMode: HeatmapMode;
  heatmapValues: number[] | null;
  displacementValues?: number[] | null;
  deformScale?: number;
  deformAnimate?: boolean;
  sectionAxis: SectionAxis;
  sectionOffset: number;
  caliperEnabled: boolean;
  caliper: CaliperMeasurement;
  onCaliperPick: (pt: [number, number, number]) => void;
  faceMateMode?: boolean;
  faceMatePickA?: AssemblyFacePick | null;
  faceMatePickB?: AssemblyFacePick | null;
  onPickAssemblyFace?: (pick: AssemblyFacePick) => void;
  drillModeEnabled?: boolean;
  onDrillPick?: (pt: [number, number, number]) => void;
  cameraPreset?: CameraPreset;
  cameraPresetTick?: number;
  onSelectCameraPreset?: (preset: CameraPreset) => void;
  viewportTheme?: ViewportTheme;
  showGrid?: boolean;
  showAxes?: boolean;
  datumPlane?: DatumPlaneVisual | null;
  showOriginPlanes?: boolean;
  onSelectOriginPlane?: (plane: "XY" | "XZ" | "YZ") => void;
  liveSketch3D?: LiveSketch3DState | null;
  onUpdateLiveSketch3D?: (updater: (prev: LiveSketch3DState) => LiveSketch3DState) => void;
  liveSketchTopology?: SketchTopologyData | null;
  onTrim3DAtUv?: (uv: [number, number]) => void;
  sketchAlignTick?: number;
  focusCenter?: [number, number, number];
  focusSize?: number;
  showComAndSupport: boolean;
}

function scalarToRgb(t: number): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  const stops: [number, [number, number, number]][] = [
    [0.0, [0.15, 0.39, 0.92]],
    [0.25, [0.02, 0.71, 0.83]],
    [0.5, [0.13, 0.77, 0.37]],
    [0.75, [0.92, 0.7, 0.03]],
    [1.0, [0.94, 0.27, 0.27]],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (clamped >= t0 && clamped <= t1) {
      const f = (clamped - t0) / (t1 - t0);
      return [
        c0[0] + (c1[0] - c0[0]) * f,
        c0[1] + (c1[1] - c0[1]) * f,
        c0[2] + (c1[2] - c0[2]) * f,
      ];
    }
  }
  return [0.94, 0.27, 0.27];
}

function ClippingEnabler({ enabled }: { enabled: boolean }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.localClippingEnabled = enabled;
  }, [gl, enabled]);
  return null;
}

function CameraController({
  preset,
  tick,
  focusCenter,
  focusSize,
  controlsRef,
}: {
  preset?: CameraPreset;
  tick?: number;
  focusCenter?: [number, number, number];
  focusSize?: number;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  useEffect(() => {
    if (!preset || !tick) return;
    const cx = focusCenter?.[0] ?? 0;
    const cy = focusCenter?.[1] ?? 0;
    const cz = focusCenter?.[2] ?? 0;
    const dist = Math.max(120, (focusSize ?? 140) * 1.9);

    if (preset === "top") {
      camera.position.set(cx, cy - 0.01, cz + dist);
    } else if (preset === "bottom") {
      camera.position.set(cx, cy - 0.01, cz - dist);
    } else if (preset === "front") {
      camera.position.set(cx, cy - dist, cz + dist * 0.05);
    } else if (preset === "back") {
      camera.position.set(cx, cy + dist, cz + dist * 0.05);
    } else if (preset === "left") {
      camera.position.set(cx - dist, cy, cz + dist * 0.05);
    } else if (preset === "right") {
      camera.position.set(cx + dist, cy, cz + dist * 0.05);
    } else {
      camera.position.set(cx + dist * 0.72, cy - dist * 0.72, cz + dist * 0.58);
    }
    camera.lookAt(cx, cy, cz);
    camera.updateProjectionMatrix();
    if (controlsRef.current) {
      controlsRef.current.target.set(cx, cy, cz);
      controlsRef.current.update();
    }
  }, [camera, preset, tick, focusCenter, focusSize, controlsRef]);
  return null;
}

function PlacedAccessoriesOverlay({
  items,
  clippingPlane,
}: {
  items: PlacedAccessoryInstance[];
  clippingPlane: THREE.Plane | null;
}) {
  if (!items.length) return null;
  const deg = Math.PI / 180;
  return (
    <group>
      {items.map((it) => {
        const [x, y, z] = it.pos_mm;
        const [rx, ry, rz] = it.rot_deg;
        const headR = it.head_d_mm / 2;
        const headH = it.head_h_mm;
        const nomR = it.nominal_d_mm / 2;
        const len = it.length_mm;
        const clips = clippingPlane ? [clippingPlane] : [];

        return (
          <group key={it.uid} position={[x, y, z]} rotation={[rx * deg, ry * deg, rz * deg]}>
            {it.shape === "hex_nut" || it.shape === "hex_standoff" ? (
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[headR, headR, it.shape === "hex_standoff" ? len : headH, 6]} />
                <meshStandardMaterial color={it.color} metalness={0.78} roughness={0.28} clippingPlanes={clips} />
              </mesh>
            ) : it.shape === "flat_washer" || it.shape === "bearing" || it.shape === "pulley" || it.shape === "coupler" ? (
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[headR, headR, len, 28]} />
                <meshStandardMaterial color={it.color} metalness={0.75} roughness={0.28} clippingPlanes={clips} />
              </mesh>
            ) : it.shape === "t_nut" ? (
              <mesh>
                <boxGeometry args={[len, it.head_d_mm, headH]} />
                <meshStandardMaterial color={it.color} metalness={0.72} roughness={0.32} clippingPlanes={clips} />
              </mesh>
            ) : it.shape === "heat_set_insert" ? (
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[headR, headR, len, 18]} />
                <meshStandardMaterial color={it.color} metalness={0.84} roughness={0.25} clippingPlanes={clips} />
              </mesh>
            ) : (
              <group>
                <mesh position={[0, 0, it.shape === "fhcs_bolt" ? -headH / 2 : headH / 2]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[headR, it.shape === "fhcs_bolt" ? nomR : headR, headH, 20]} />
                  <meshStandardMaterial color={it.color} metalness={0.82} roughness={0.24} clippingPlanes={clips} />
                </mesh>
                <mesh position={[0, 0, -len / 2]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[nomR, nomR, len, 16]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} clippingPlanes={clips} />
                </mesh>
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

function FastenerOverlay({
  fasteners,
  clippingPlane,
}: {
  fasteners: FastenerPlacement[];
  clippingPlane: THREE.Plane | null;
}) {
  if (!fasteners.length) return null;
  return (
    <group>
      {fasteners.map((f) => {
        const [x, y, z] = f.pos_mm;
        const headR = f.head_d_mm / 2;
        const headH = f.head_h_mm;
        const shankR = f.shank_d_mm / 2;
        const shankL = f.shank_len_mm;

        if (f.kind === "hex_nut") {
          return (
            <mesh key={f.id} position={[x, y, z]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[headR, headR, headH, 6]} />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.78}
                roughness={0.28}
                clippingPlanes={clippingPlane ? [clippingPlane] : []}
              />
            </mesh>
          );
        }

        if (f.kind === "heat_set_insert") {
          return (
            <mesh key={f.id} position={[x, y, z]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[headR, headR, headH, 16]} />
              <meshStandardMaterial
                color="#d97706"
                metalness={0.82}
                roughness={0.25}
                clippingPlanes={clippingPlane ? [clippingPlane] : []}
              />
            </mesh>
          );
        }

        return (
          <group key={f.id} position={[x, y, z]}>
            <mesh position={[0, 0, headH / 2]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[headR, headR, headH, 20]} />
              <meshStandardMaterial
                color="#334155"
                metalness={0.85}
                roughness={0.22}
                clippingPlanes={clippingPlane ? [clippingPlane] : []}
              />
            </mesh>
            {shankL > 0 && (
              <mesh position={[0, 0, -shankL / 2]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[shankR, shankR, shankL, 16]} />
                <meshStandardMaterial
                  color="#94a3b8"
                  metalness={0.8}
                  roughness={0.3}
                  clippingPlanes={clippingPlane ? [clippingPlane] : []}
                />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

interface HoveredCadInfo {
  key: string;
  title: string;
  badge: string;
  detail: string;
  color: string;
  x: number;
  y: number;
}

function cadCategoryLabelVi(category: string): string {
  switch (category) {
    case "custom_part":
      return "Chi tiết CAD";
    case "board":
      return "Bo mạch";
    case "motor":
      return "Động cơ";
    case "actuator":
      return "Servo / Khớp";
    case "sensor":
      return "Cảm biến";
    case "battery":
      return "Pin";
    case "wheel":
      return "Bánh xe";
    case "frame":
      return "Khung";
    case "bearing":
      return "Vòng bi";
    case "driver":
      return "Driver";
    default:
      return category || "Linh kiện";
  }
}

function faceOrientationLabelVi(n: [number, number, number]): string {
  const [nx, ny, nz] = n;
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);
  if (az > 0.9) return nz >= 0 ? "Mặt trên (+Z)" : "Mặt đáy (-Z)";
  if (ax > 0.9) return nx >= 0 ? "Mặt phải (+X)" : "Mặt trái (-X)";
  if (ay > 0.9) return ny >= 0 ? "Mặt sau (+Y)" : "Mặt trước (-Y)";
  return "Mặt nghiêng / Cong";
}

function PartMesh({
  meshData,
  partColor,
  selectedFace,
  onSelectFace,
  heatmapMode,
  heatmapValues,
  displacementValues = null,
  deformScale = 0,
  deformAnimate = false,
  isLightBg = false,
  clipPlanes,
  clipIntersection,
  caliperEnabled,
  onCaliperPick,
  drillModeEnabled,
  onDrillPick,
  edgePickEnabled = false,
  onContextMenuFace,
  rightClickMovedRef,
  displayStyle = "shaded_edges",
  containerRef,
  onHoverInfo,
}: {
  meshData: CadMeshData | null;
  partColor?: string;
  selectedFace: number | null;
  onSelectFace: (faceId: number) => void;
  heatmapMode: HeatmapMode;
  heatmapValues: number[] | null;
  displacementValues?: number[] | null;
  deformScale?: number;
  deformAnimate?: boolean;
  isLightBg?: boolean;
  clipPlanes: THREE.Plane[];
  clipIntersection: boolean;
  caliperEnabled: boolean;
  onCaliperPick: (pt: [number, number, number]) => void;
  drillModeEnabled?: boolean;
  onDrillPick?: (pt: [number, number, number]) => void;
  edgePickEnabled?: boolean;
  onContextMenuFace?: (info: { faceId: number; clientX: number; clientY: number }) => void;
  rightClickMovedRef?: React.RefObject<{ x: number; y: number }>;
  displayStyle?: DisplayStyle;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  onHoverInfo?: React.Dispatch<React.SetStateAction<HoveredCadInfo | null>>;
}) {
  const hasValidDisp = Boolean(
    meshData &&
      displacementValues &&
      displacementValues.length === meshData.vertices.length &&
      deformScale > 0
  );

  const basePositions = useMemo(() => {
    if (!meshData || meshData.vertices.length === 0) return null;
    return Float32Array.from(meshData.vertices);
  }, [meshData]);

  const geometry = useMemo(() => {
    if (!meshData || meshData.vertices.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    const posArray = Float32Array.from(meshData.vertices);
    if (
      displacementValues &&
      displacementValues.length === posArray.length &&
      deformScale > 0 &&
      !deformAnimate
    ) {
      for (let i = 0; i < posArray.length; i++) {
        posArray[i] += displacementValues[i] * deformScale;
      }
    }
    geo.setAttribute("position", new THREE.BufferAttribute(posArray, 3));
    if (meshData.indices instanceof Uint16Array || meshData.indices instanceof Uint32Array) {
      geo.setIndex(new THREE.BufferAttribute(meshData.indices, 1));
    } else {
      geo.setIndex(meshData.indices);
    }
    geo.computeVertexNormals();

    const numVerts = meshData.vertices.length / 3;
    const colors = new Float32Array(numVerts * 3);

    if (heatmapMode !== "none" && heatmapValues && heatmapValues.length === numVerts) {
      let minV = Infinity;
      let maxV = -Infinity;
      for (const v of heatmapValues) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      const span = Math.max(1e-6, maxV - minV);
      for (let i = 0; i < numVerts; i++) {
        const [r, g, b] = scalarToRgb((heatmapValues[i] - minV) / span);
        colors[i * 3] = r;
        colors[i * 3 + 1] = g;
        colors[i * 3 + 2] = b;
      }
    } else {
      const baseCol = new THREE.Color(partColor || "#94a6bd");
      for (let i = 0; i < numVerts; i++) {
        colors[i * 3] = baseCol.r;
        colors[i * 3 + 1] = baseCol.g;
        colors[i * 3 + 2] = baseCol.b;
      }
    }

    if (selectedFace !== null && heatmapMode === "none") {
      const range = meshData.face_ranges.find(([, , fid]) => fid === selectedFace);
      if (range) {
        const [startTri, triCount] = range;
        for (let t = startTri; t < startTri + triCount; t++) {
          for (let k = 0; k < 3; k++) {
            const vi = meshData.indices[t * 3 + k];
            if (vi !== undefined && vi < numVerts) {
              colors[vi * 3] = 0.22;
              colors[vi * 3 + 1] = 0.74;
              colors[vi * 3 + 2] = 0.97;
            }
          }
        }
      }
    }

    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return geo;
  }, [meshData, partColor, selectedFace, heatmapMode, heatmapValues, displacementValues, deformScale, deformAnimate]);

  const undeformedGeometry = useMemo(() => {
    if (!hasValidDisp || !meshData || !basePositions) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(basePositions), 3));
    if (meshData.indices instanceof Uint16Array || meshData.indices instanceof Uint32Array) {
      geo.setIndex(new THREE.BufferAttribute(meshData.indices, 1));
    } else {
      geo.setIndex(meshData.indices);
    }
    return geo;
  }, [hasValidDisp, meshData, basePositions]);

  useEffect(() => () => geometry?.dispose(), [geometry]);
  useEffect(() => () => undeformedGeometry?.dispose(), [undeformedGeometry]);

  useFrame(({ clock }) => {
    if (!geometry || !basePositions || !hasValidDisp || !deformAnimate || !displacementValues) return;
    const posAttr = geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const factor = deformScale * (0.5 - 0.5 * Math.cos(clock.getElapsedTime() * 3.2));
    for (let i = 0; i < arr.length; i++) {
      arr[i] = basePositions[i] + displacementValues[i] * factor;
    }
    posAttr.needsUpdate = true;
  });

  const edgesGeometry = useMemo(() => {
    if (!geometry || displayStyle === "shaded") return null;
    if (meshData && meshData.indices.length > 3600) return null;
    return new THREE.EdgesGeometry(geometry, 22);
  }, [geometry, displayStyle, meshData]);

  useEffect(() => () => edgesGeometry?.dispose(), [edgesGeometry]);

  const resolveVisibleHit = (e: ThreeEvent<MouseEvent>) => {
    let chosenHit = e.intersections.find((hit) => {
      if (clipPlanes.length === 0) return true;
      if (clipIntersection) {
        return clipPlanes.some((pl) => pl.distanceToPoint(hit.point) >= -0.05);
      }
      return clipPlanes.every((pl) => pl.distanceToPoint(hit.point) >= -0.05);
    });
    if (!chosenHit) {
      chosenHit = { point: e.point, faceIndex: e.faceIndex } as typeof e.intersections[number];
    }
    return chosenHit;
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    // Ignore OrbitControls camera drag releases so orbiting never picks a random face!
    if (e.delta > 5) return;
    if (edgePickEnabled) return;
    e.stopPropagation();

    const chosenHit = resolveVisibleHit(e);
    const pt = chosenHit.point ?? e.point;
    const fIdx = chosenHit.faceIndex ?? e.faceIndex;

    if (drillModeEnabled && onDrillPick) {
      onDrillPick([Math.round(pt.x), Math.round(pt.y), Number(pt.z.toFixed(2))]);
      return;
    }
    if (caliperEnabled) {
      onCaliperPick([
        Number(pt.x.toFixed(2)),
        Number(pt.y.toFixed(2)),
        Number(pt.z.toFixed(2)),
      ]);
      return;
    }
    if (!meshData || fIdx == null) return;
    const hitRange = meshData.face_ranges.find(
      ([start, count]) => fIdx >= start && fIdx < start + count
    );
    if (hitRange) onSelectFace(hitRange[2]);
  };

  const handleContextMenu = (e: ThreeEvent<MouseEvent>) => {
    if (!onContextMenuFace || !meshData) return;
    const startPos = rightClickMovedRef?.current;
    if (startPos && Math.hypot(e.nativeEvent.clientX - startPos.x, e.nativeEvent.clientY - startPos.y) > 6) {
      return;
    }
    e.stopPropagation();
    e.nativeEvent.preventDefault();
    const chosenHit = resolveVisibleHit(e);
    const fIdx = chosenHit.faceIndex ?? e.faceIndex;
    if (fIdx == null) return;
    const hitRange = meshData.face_ranges.find(
      ([start, count]) => fIdx >= start && fIdx < start + count
    );
    if (hitRange) {
      onSelectFace(hitRange[2]);
      onContextMenuFace({
        faceId: hitRange[2],
        clientX: e.nativeEvent.clientX,
        clientY: e.nativeEvent.clientY,
      });
    }
  };

  const handlePointerMoveFace = (e: ThreeEvent<PointerEvent>) => {
    if (!onHoverInfo || !meshData) return;
    e.stopPropagation();
    const chosenHit = resolveVisibleHit(e as unknown as ThreeEvent<MouseEvent>);
    const fIdx = chosenHit.faceIndex ?? e.faceIndex;
    if (fIdx == null) return;
    const hitRange = meshData.face_ranges.find(
      ([start, count]) => fIdx >= start && fIdx < start + count
    );
    if (!hitRange) return;
    const faceId = hitRange[2];
    const meta = meshData.face_metadata?.find((fm) => fm.face_id === faceId);
    const rect = containerRef?.current?.getBoundingClientRect();
    const x = rect ? e.clientX - rect.left : e.clientX;
    const y = rect ? e.clientY - rect.top : e.clientY;
    const normal: [number, number, number] = meta?.normal ?? [
      e.face?.normal.x ?? 0,
      e.face?.normal.y ?? 0,
      e.face?.normal.z ?? 1,
    ];
    onHoverInfo({
      key: `face_${faceId}`,
      title: `Mặt #${faceId} - ${faceOrientationLabelVi(normal)}`,
      badge: meta ? `${meta.area_mm2.toFixed(1)} mm2` : "Bề mặt 3D",
      detail: `Pháp tuyến (${normal[0].toFixed(2)}, ${normal[1].toFixed(2)}, ${normal[2].toFixed(2)})`,
      color: "#38bdf8",
      x,
      y,
    });
  };

  if (!geometry) return null;

  const isXray = displayStyle === "xray";

  return (
    <group>
      <mesh
        geometry={geometry}
        castShadow
        receiveShadow
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        onPointerMove={handlePointerMoveFace}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHoverInfo?.(null);
        }}
      >
        <meshPhysicalMaterial
          vertexColors
          metalness={heatmapMode === "none" ? 0.34 : 0.08}
          roughness={heatmapMode === "none" ? 0.3 : 0.46}
          clearcoat={heatmapMode === "none" ? 0.28 : 0.0}
          clearcoatRoughness={0.26}
          envMapIntensity={isLightBg ? 0.95 : 1.15}
          wireframe={displayStyle === "wireframe"}
          transparent={isXray}
          opacity={isXray ? 0.34 : 1}
          depthWrite={!isXray}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
          clippingPlanes={clipPlanes}
          clipIntersection={clipIntersection}
        />
      </mesh>
      {undeformedGeometry && (
        <mesh geometry={undeformedGeometry}>
          <meshBasicMaterial
            color="#64748b"
            wireframe
            transparent
            opacity={0.18}
            clippingPlanes={clipPlanes}
            clipIntersection={clipIntersection}
          />
        </mesh>
      )}
      {edgesGeometry && (displayStyle === "shaded_edges" || displayStyle === "xray") && (
        <lineSegments geometry={edgesGeometry}>
          <lineBasicMaterial
            color={isXray ? "#38bdf8" : "#0f172a"}
            clippingPlanes={clipPlanes}
            clipIntersection={clipIntersection}
          />
        </lineSegments>
      )}
    </group>
  );
}

/* Translucent SolidWorks / Revit Work Plane with 1:1 OpenCascade (U, V, N) basis & Live 3D Preview */
function WorkPlaneVisual({ datum }: { datum: DatumPlaneVisual }) {
  const size = datum.size ?? 130;
  const half = size / 2;

  const quat = useMemo(() => {
    const n = new THREE.Vector3(datum.normal[0], datum.normal[1], datum.normal[2]).normalize();
    const refUp = Math.abs(n.z) < 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const xDir = new THREE.Vector3().crossVectors(refUp, n).normalize();
    const yDir = new THREE.Vector3().crossVectors(n, xDir).normalize();
    const m = new THREE.Matrix4().makeBasis(xDir, yDir, n);
    return new THREE.Quaternion().setFromRotationMatrix(m);
  }, [datum.normal]);

  const borderPts: [number, number, number][] = [
    [-half, -half, 0],
    [half, -half, 0],
    [half, half, 0],
    [-half, half, 0],
    [-half, -half, 0],
  ];

  // Build live 2D profile loop on the work plane (and ghost extruded cap) so user sees EXACT result before clicking!
  const previewLoops = useMemo(() => {
    const p = datum.preview;
    if (!p || p.shape === "existing_sketch") return null;
    const pts2d: [number, number][] = [];
    const { u, v, w, h, shape } = p;
    if (shape === "circle" || shape === "ellipse") {
      const rx = Math.max(1, w / 2);
      const ry = shape === "circle" ? rx : Math.max(1, h / 2);
      const segs = 32;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts2d.push([u + rx * Math.cos(a), v + ry * Math.sin(a)]);
      }
    } else {
      const hw = Math.max(1, w / 2);
      const hh = Math.max(1, h / 2);
      pts2d.push([u - hw, v - hh], [u + hw, v - hh], [u + hw, v + hh], [u - hw, v + hh], [u - hw, v - hh]);
    }
    const dz = p.op === "cut" ? -Math.max(1, p.extrudeH) : Math.max(1, p.extrudeH);
    const baseLoop: [number, number, number][] = pts2d.map(([x, y]) => [x, y, 0.25]);
    const capLoop: [number, number, number][] = pts2d.map(([x, y]) => [x, y, dz]);
    const pillars: Array<[[number, number, number], [number, number, number]]> = [];
    const step = Math.max(1, Math.floor((pts2d.length - 1) / 4));
    for (let i = 0; i < pts2d.length - 1; i += step) {
      pillars.push([
        [pts2d[i][0], pts2d[i][1], 0.25],
        [pts2d[i][0], pts2d[i][1], dz],
      ]);
    }
    return { baseLoop, capLoop, pillars, color: p.op === "cut" ? "#fb7185" : "#22c55e" };
  }, [datum.preview]);

  return (
    <group position={datum.origin} quaternion={quat}>
      <mesh raycast={() => null}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial color="#0ea5e9" transparent opacity={0.13} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Line points={borderPts} color="#38bdf8" lineWidth={1.8} />
      {/* Local +U (red-orange) and +V (green) plane axes + Normal arrow (yellow) */}
      <Line points={[[-half * 0.65, 0, 0.15], [half * 0.65, 0, 0.15]]} color="#f87171" lineWidth={1.2} dashed dashSize={4} gapSize={3} />
      <Line points={[[0, -half * 0.65, 0.15], [0, half * 0.65, 0.15]]} color="#4ade80" lineWidth={1.2} dashed dashSize={4} gapSize={3} />
      <Line points={[[0, 0, 0], [0, 0, 22]]} color="#facc15" lineWidth={2.4} />
      {previewLoops && (
        <>
          <Line points={previewLoops.baseLoop} color={previewLoops.color} lineWidth={2.5} />
          <Line points={previewLoops.capLoop} color={previewLoops.color} lineWidth={2} dashed dashSize={3} gapSize={2} />
          {previewLoops.pillars.map((seg, i) => (
            <Line key={i} points={seg} color={previewLoops.color} lineWidth={1.3} dashed dashSize={3} gapSize={2} />
          ))}
        </>
      )}
    </group>
  );
}

/* Translucent SolidWorks-style Cutting Plane visual frame */
function SectionPlaneVisual({ planes, size = 210 }: { planes: THREE.Plane[]; size?: number }) {
  if (!planes.length) return null;
  const half = size / 2;
  const zAxis = new THREE.Vector3(0, 0, 1);

  return (
    <group>
      {planes.map((plane, idx) => {
        const n = plane.normal.clone().normalize();
        const pos = n.clone().multiplyScalar(-plane.constant);
        const quat = new THREE.Quaternion().setFromUnitVectors(zAxis, n);
        const borderPts: [number, number, number][] = [
          [-half, -half, 0],
          [half, -half, 0],
          [half, half, 0],
          [-half, half, 0],
          [-half, -half, 0],
        ];
        const color = idx === 0 ? "#38bdf8" : "#f59e0b";
        return (
          <group key={idx} position={pos} quaternion={quat}>
            <mesh>
              <planeGeometry args={[size, size]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={0.11}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
            <Line points={borderPts} color={color} lineWidth={1.8} />
            {/* Short normal arrow showing kept side */}
            <Line
              points={[
                [0, 0, 0],
                [0, 0, 18],
              ]}
              color={color}
              lineWidth={2}
            />
          </group>
        );
      })}
    </group>
  );
}

/* Individual selectable 3D B-Rep edge overlay (SolidWorks-style Edge Picking for Fillet/Chamfer) */
function SelectableEdgeItem({
  edge,
  isSelected,
  isHovered,
  hitRadius,
  clipPlanes,
  clipIntersection,
  onHover,
  onSelect,
}: {
  edge: EdgeMetadata;
  isSelected: boolean;
  isHovered: boolean;
  hitRadius: number;
  clipPlanes: THREE.Plane[];
  clipIntersection: boolean;
  onHover: (id: number | null) => void;
  onSelect: (id: number) => void;
}) {
  const hitGeo = useMemo(() => {
    if (edge.points.length < 2) return null;
    const vecs = edge.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve =
      vecs.length === 2
        ? new THREE.LineCurve3(vecs[0], vecs[1])
        : new THREE.CatmullRomCurve3(vecs, false);
    const tubularSegs = vecs.length === 2 ? 1 : Math.min(24, vecs.length * 2);
    return new THREE.TubeGeometry(curve, tubularSegs, hitRadius, 6, false);
  }, [edge.points, hitRadius]);

  useEffect(() => () => hitGeo?.dispose(), [hitGeo]);

  if (edge.points.length < 2) return null;

  const color = isSelected ? "#facc15" : isHovered ? "#38bdf8" : "#64748b";
  const lineWidth = isSelected ? 4.0 : isHovered ? 3.2 : 1.5;

  return (
    <group>
      <Line
        points={edge.points}
        color={color}
        lineWidth={lineWidth}
        raycast={() => null}
      />
      {hitGeo && (
        <mesh
          geometry={hitGeo}
          onPointerOver={(e) => {
            e.stopPropagation();
            onHover(edge.edge_id);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            onHover(null);
          }}
          onClick={(e) => {
            if (e.delta > 5) return;
            e.stopPropagation();
            onSelect(edge.edge_id);
          }}
        >
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            clippingPlanes={clipPlanes}
            clipIntersection={clipIntersection}
          />
        </mesh>
      )}
    </group>
  );
}

function SelectableEdgesOverlay({
  edges,
  selectedEdgeIds,
  focusSize,
  clipPlanes,
  clipIntersection,
  onToggleEdge,
}: {
  edges: EdgeMetadata[];
  selectedEdgeIds: number[];
  focusSize?: number;
  clipPlanes: THREE.Plane[];
  clipIntersection: boolean;
  onToggleEdge?: (edgeId: number) => void;
}) {
  const [hoveredEdgeId, setHoveredEdgeId] = useState<number | null>(null);
  const selectedSet = useMemo(() => new Set(selectedEdgeIds), [selectedEdgeIds]);
  const hitRadius = Math.max(0.9, Math.min(2.6, (focusSize ?? 120) * 0.012));

  useEffect(() => {
    document.body.style.cursor = hoveredEdgeId !== null ? "pointer" : "auto";
    return () => {
      document.body.style.cursor = "auto";
    };
  }, [hoveredEdgeId]);

  return (
    <group>
      {edges.map((edge) => (
        <SelectableEdgeItem
          key={edge.edge_id}
          edge={edge}
          isSelected={selectedSet.has(edge.edge_id)}
          isHovered={hoveredEdgeId === edge.edge_id}
          hitRadius={hitRadius}
          clipPlanes={clipPlanes}
          clipIntersection={clipIntersection}
          onHover={setHoveredEdgeId}
          onSelect={(id) => onToggleEdge?.(id)}
        />
      ))}
    </group>
  );
}

/* Individual B-Rep or Multi-Material Hardware Mesh inside Tab 3 Assembly */
function AssemblyItemMesh({
  item,
  displayPos,
  isSelected,
  isColliding,
  displayStyle,
  clipPlanes,
  clipIntersection,
  caliperEnabled,
  onCaliperPick,
  faceMateMode = false,
  onPickAssemblyFace,
  onSelect,
  onContextMenuItem,
  rightClickMovedRef,
  showGizmo,
  gizmoMode,
  gizmoSnapMm,
  onDraggingChange,
  onTransformCommit,
  containerRef,
  onHoverInfo,
}: {
  item: AssemblySceneItem;
  displayPos: [number, number, number];
  isSelected: boolean;
  isColliding: boolean;
  displayStyle: DisplayStyle;
  clipPlanes: THREE.Plane[];
  clipIntersection: boolean;
  caliperEnabled: boolean;
  onCaliperPick: (pt: [number, number, number]) => void;
  faceMateMode?: boolean;
  onPickAssemblyFace?: (pick: AssemblyFacePick) => void;
  onSelect: () => void;
  onContextMenuItem?: (info: { uid: string; clientX: number; clientY: number }) => void;
  rightClickMovedRef?: React.RefObject<{ x: number; y: number }>;
  showGizmo: boolean;
  gizmoMode: GizmoMode;
  gizmoSnapMm: number;
  onDraggingChange: (dragging: boolean) => void;
  onTransformCommit?: (
    uid: string,
    posMm: [number, number, number],
    rotDeg: [number, number, number]
  ) => void;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  onHoverInfo?: React.Dispatch<React.SetStateAction<HoveredCadInfo | null>>;
}) {
  const deg = Math.PI / 180;
  const radToDeg = 180 / Math.PI;
  const clips = clipPlanes;
  const [groupObj, setGroupObj] = useState<THREE.Group | null>(null);

  const isOfficialMjcf = item.ref_id.startsWith("mjcf_");

  const geometry = useMemo(() => {
    if (!item.meshData || item.meshData.vertices.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    const posAttr =
      item.meshData.vertices instanceof Float32Array
        ? new THREE.BufferAttribute(item.meshData.vertices, 3)
        : new THREE.Float32BufferAttribute(item.meshData.vertices, 3);
    geo.setAttribute("position", posAttr);
    const idx = item.meshData.indices;
    if (idx instanceof Uint16Array || idx instanceof Uint32Array) {
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
    } else {
      geo.setIndex(idx);
    }
    geo.computeVertexNormals();
    return geo;
  }, [item.meshData]);

  useEffect(() => () => geometry?.dispose(), [geometry]);

  const edgesGeometry = useMemo(() => {
    if (!geometry || displayStyle === "shaded") return null;
    // Skip heavy wireframe crease extraction on organic high-poly official STL shells
    if (isOfficialMjcf || (item.meshData && item.meshData.indices.length > 3600)) return null;
    return new THREE.EdgesGeometry(geometry, 24);
  }, [geometry, displayStyle, isOfficialMjcf, item.meshData]);

  useEffect(() => () => edgesGeometry?.dispose(), [edgesGeometry]);

  const matColor = isColliding ? "#ef4444" : item.color;
  const emissive = isColliding ? "#991b1b" : isSelected ? "#0369a1" : "#000000";
  const emissiveIntensity = isColliding ? 0.55 : isSelected ? 0.35 : 0;
  const isXray = Boolean(item.transparent) || displayStyle === "xray";

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 5) return;
    e.stopPropagation();
    if (faceMateMode && onPickAssemblyFace && groupObj) {
      const wp = e.point.clone();
      const wn = new THREE.Vector3(0, 0, 1);
      if (e.face?.normal) {
        const normalMat = new THREE.Matrix3().getNormalMatrix(e.object.matrixWorld);
        wn.copy(e.face.normal).applyMatrix3(normalMat).normalize();
      }
      if (wn.dot(e.ray.direction) > 0) wn.negate();

      groupObj.updateMatrixWorld(true);
      const invMat = groupObj.matrixWorld.clone().invert();
      const lp = wp.clone().applyMatrix4(invMat);

      const worldQ = new THREE.Quaternion();
      groupObj.getWorldQuaternion(worldQ);
      const invQ = worldQ.clone().invert();
      const ln = wn.clone().applyQuaternion(invQ).normalize();

      if (Math.abs(ln.x) > 0.9986) ln.set(Math.sign(ln.x), 0, 0);
      else if (Math.abs(ln.y) > 0.9986) ln.set(0, Math.sign(ln.y), 0);
      else if (Math.abs(ln.z) > 0.9986) ln.set(0, 0, Math.sign(ln.z));
      const wnSnapped = ln.clone().applyQuaternion(worldQ).normalize();

      onPickAssemblyFace({
        uid: item.uid,
        itemName: item.name,
        worldPoint: [Number(wp.x.toFixed(2)), Number(wp.y.toFixed(2)), Number(wp.z.toFixed(2))],
        worldNormal: [Number(wnSnapped.x.toFixed(4)), Number(wnSnapped.y.toFixed(4)), Number(wnSnapped.z.toFixed(4))],
        localPoint: [Number(lp.x.toFixed(3)), Number(lp.y.toFixed(3)), Number(lp.z.toFixed(3))],
        localNormal: [Number(ln.x.toFixed(4)), Number(ln.y.toFixed(4)), Number(ln.z.toFixed(4))],
      });
      return;
    }
    if (caliperEnabled) {
      onCaliperPick([
        Number(e.point.x.toFixed(2)),
        Number(e.point.y.toFixed(2)),
        Number(e.point.z.toFixed(2)),
      ]);
      return;
    }
    onSelect();
  };

  const handleContextMenu = (e: ThreeEvent<MouseEvent>) => {
    if (!onContextMenuItem) return;
    const startPos = rightClickMovedRef?.current;
    if (startPos && Math.hypot(e.nativeEvent.clientX - startPos.x, e.nativeEvent.clientY - startPos.y) > 6) {
      return;
    }
    e.stopPropagation();
    e.nativeEvent.preventDefault();
    onSelect();
    onContextMenuItem({
      uid: item.uid,
      clientX: e.nativeEvent.clientX,
      clientY: e.nativeEvent.clientY,
    });
  };

  const commitCurrentTransform = () => {
    if (!groupObj || !onTransformCommit) return;
    const snapPos = (v: number) =>
      gizmoSnapMm > 0 ? Math.round(v / gizmoSnapMm) * gizmoSnapMm : Number(v.toFixed(2));
    const snapRot = (v: number) => Math.round(v / 5) * 5;
    onTransformCommit(
      item.uid,
      [snapPos(groupObj.position.x), snapPos(groupObj.position.y), snapPos(groupObj.position.z)],
      [
        snapRot(groupObj.rotation.x * radToDeg),
        snapRot(groupObj.rotation.y * radToDeg),
        snapRot(groupObj.rotation.z * radToDeg),
      ]
    );
  };

  const useBuiltinVisual =
    item.source === "hardware" && !item.ref_id.startsWith("imp_") && !isOfficialMjcf;

  const pbrFinish = useMemo(() => {
    if (!isOfficialMjcf) {
      return {
        metalness: item.source === "custom_part" ? 0.22 : 0.45,
        roughness: item.source === "custom_part" ? 0.42 : 0.32,
      };
    }
    if (item.category === "bearing") return { metalness: 0.85, roughness: 0.22 };
    if (item.category === "actuator") return { metalness: 0.28, roughness: 0.42 };
    if (item.category === "battery") return { metalness: 0.16, roughness: 0.48 };
    if (item.category === "sensor" || item.category === "board") {
      return { metalness: 0.36, roughness: 0.26 };
    }
    return { metalness: 0.1, roughness: 0.44 };
  }, [isOfficialMjcf, item.source, item.category]);

  const buildItemHover = (e: ThreeEvent<PointerEvent>): HoveredCadInfo => {
    const rect = containerRef?.current?.getBoundingClientRect();
    const x = rect ? e.clientX - rect.left : e.clientX;
    const y = rect ? e.clientY - rect.top : e.clientY;
    return {
      key: `asm_${item.uid}`,
      title: item.name,
      badge: cadCategoryLabelVi(item.category),
      detail: `${item.dimensions_mm.length.toFixed(1)}x${item.dimensions_mm.width.toFixed(1)}x${item.dimensions_mm.height.toFixed(1)} mm | ${item.mass_g.toFixed(1)} g`,
      color: item.color || "#38bdf8",
      x,
      y,
    };
  };

  return (
    <>
      <group
        ref={setGroupObj}
        position={displayPos}
        rotation={[item.rot_deg[0] * deg, item.rot_deg[1] * deg, item.rot_deg[2] * deg]}
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHoverInfo?.(buildItemHover(e));
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          onHoverInfo?.(buildItemHover(e));
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHoverInfo?.((prev) => (prev?.key === `asm_${item.uid}` ? null : prev));
        }}
      >
        {useBuiltinVisual ? (
          <BuiltinHardwareVisualModel
            item={item}
            isSelected={isSelected}
            isColliding={isColliding}
            wireframe={displayStyle === "wireframe"}
            clips={clips}
            clipIntersection={clipIntersection}
            xray={isXray}
          />
        ) : geometry ? (
          <>
            <mesh geometry={geometry}>
              <meshStandardMaterial
                color={matColor}
                emissive={emissive}
                emissiveIntensity={emissiveIntensity}
                metalness={pbrFinish.metalness}
                roughness={pbrFinish.roughness}
                wireframe={displayStyle === "wireframe"}
                side={THREE.DoubleSide}
                polygonOffset
                polygonOffsetFactor={1}
                polygonOffsetUnits={1}
                transparent={isXray}
                opacity={isXray ? 0.32 : 1}
                depthWrite={!isXray}
                clippingPlanes={clips}
                clipIntersection={clipIntersection}
              />
            </mesh>
            {edgesGeometry && displayStyle === "shaded_edges" && (
              <lineSegments geometry={edgesGeometry}>
                <lineBasicMaterial
                  color={isColliding ? "#fecaca" : isSelected ? "#facc15" : "#0f172a"}
                  clippingPlanes={clips}
                  clipIntersection={clipIntersection}
                />
              </lineSegments>
            )}
          </>
        ) : (
          <mesh>
            {item.category === "wheel" || item.category === "bearing" ? (
              <cylinderGeometry
                args={[
                  item.dimensions_mm.length / 2,
                  item.dimensions_mm.length / 2,
                  item.dimensions_mm.width,
                  28,
                ]}
              />
            ) : (
              <boxGeometry
                args={[
                  item.dimensions_mm.length,
                  item.dimensions_mm.width,
                  item.dimensions_mm.height,
                ]}
              />
            )}
            <meshStandardMaterial
              color={matColor}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
              metalness={0.3}
              roughness={0.42}
              wireframe={displayStyle === "wireframe"}
              side={clips.length > 0 ? THREE.DoubleSide : THREE.FrontSide}
              transparent={isXray}
              opacity={isXray ? 0.32 : 1}
              depthWrite={!isXray}
              clippingPlanes={clips}
              clipIntersection={clipIntersection}
            />
          </mesh>
        )}
      </group>

      {showGizmo && groupObj && gizmoMode !== "off" && (
        <TransformControls
          object={groupObj}
          mode={gizmoMode}
          size={0.85}
          translationSnap={gizmoSnapMm > 0 ? gizmoSnapMm : null}
          rotationSnap={Math.PI / 12}
          onMouseDown={() => onDraggingChange(true)}
          onMouseUp={() => {
            onDraggingChange(false);
            commitCurrentTransform();
          }}
        />
      )}
    </>
  );
}

/* Realistic 3D Insulated Wire / Cable Harness Renderer (CatmullRomCurve3 + TubeGeometry) */
function WireTubeItem({
  wire,
  startPos,
  endPos,
  index,
  clipPlanes,
  clipIntersection,
}: {
  wire: AssemblyWireRoute;
  startPos: [number, number, number];
  endPos: [number, number, number];
  index: number;
  clipPlanes: THREE.Plane[];
  clipIntersection: boolean;
}) {
  const tubeGeo = useMemo(() => {
    const p0 = new THREE.Vector3(...startPos);
    const p3 = new THREE.Vector3(...endPos);
    const dist = p0.distanceTo(p3);
    if (dist < 1.0) return null;

    // Slight lateral offset per wire type so parallel +V/GND/Signal cables stay neatly separated
    const lat = wire.wire_type === "power_pos" ? -2.2 : wire.wire_type === "power_gnd" ? 2.2 : ((index % 3) - 1) * 1.8;
    const mid = p0.clone().lerp(p3, 0.5);
    const p1 = p0.clone().lerp(p3, 0.25);
    const p2 = p0.clone().lerp(p3, 0.75);

    const slack = wire.slack_mm ?? 10;
    p1.x += lat;
    p1.z += slack * 0.65;
    mid.x += lat * 1.3;
    mid.y += lat * 0.7;
    mid.z += slack;
    p2.x += lat;
    p2.z += slack * 0.65;

    const curve = new THREE.CatmullRomCurve3([p0, p1, mid, p2, p3]);
    const radius = Math.max(0.45, (wire.diameter_mm || 1.6) / 2);
    return new THREE.TubeGeometry(curve, 24, radius, 8, false);
  }, [startPos, endPos, wire.slack_mm, wire.diameter_mm, wire.wire_type, index]);

  useEffect(() => () => tubeGeo?.dispose(), [tubeGeo]);
  if (!tubeGeo) return null;

  return (
    <group>
      <mesh geometry={tubeGeo}>
        <meshStandardMaterial
          color={wire.color}
          metalness={0.14}
          roughness={0.44}
          clippingPlanes={clipPlanes}
          clipIntersection={clipIntersection}
        />
      </mesh>
      {/* Connector end-plugs */}
      <mesh position={startPos}>
        <boxGeometry args={[3.4, 3.4, 3.4]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.5} clippingPlanes={clipPlanes} clipIntersection={clipIntersection} />
      </mesh>
      <mesh position={endPos}>
        <boxGeometry args={[3.4, 3.4, 3.4]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.5} clippingPlanes={clipPlanes} clipIntersection={clipIntersection} />
      </mesh>
    </group>
  );
}

function FacePickMarker({ pick, color }: { pick: AssemblyFacePick; color: string }) {
  const quat = useMemo(() => {
    const n = new THREE.Vector3(...pick.worldNormal).normalize();
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  }, [pick.worldNormal]);
  return (
    <group position={pick.worldPoint} quaternion={quat}>
      <mesh position={[0, 0, 0.35]}>
        <ringGeometry args={[5.5, 9.5, 28]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} transparent opacity={0.92} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, 0.25]}>
        <circleGeometry args={[5.2, 24]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, 12]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.1, 1.1, 22, 10]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={[0, 0, 25]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[3.2, 8, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
}

function CompositeAssemblyScene({
  items,
  wires = [],
  showWires = true,
  selectedUid,
  onSelectUid,
  onContextMenuItem,
  rightClickMovedRef,
  collidingUids,
  totalComMm,
  displayStyle,
  clipPlanes,
  clipIntersection,
  caliperEnabled,
  onCaliperPick,
  faceMateMode = false,
  faceMatePickA = null,
  faceMatePickB = null,
  onPickAssemblyFace,
  showComAndSupport,
  gizmoMode = "translate",
  gizmoSnapMm = 1,
  explodeFactor = 0,
  explodeMode = "radial",
  showExplodeLines = true,
  onDraggingChange,
  onTransformAssemblyItem,
  containerRef,
  onHoverInfo,
}: {
  items: AssemblySceneItem[];
  wires?: AssemblyWireRoute[];
  showWires?: boolean;
  selectedUid: string | null;
  onSelectUid?: (uid: string) => void;
  onContextMenuItem?: (info: { uid: string; clientX: number; clientY: number }) => void;
  rightClickMovedRef?: React.RefObject<{ x: number; y: number }>;
  collidingUids?: Set<string>;
  totalComMm?: [number, number, number] | null;
  displayStyle: DisplayStyle;
  clipPlanes: THREE.Plane[];
  clipIntersection: boolean;
  caliperEnabled: boolean;
  onCaliperPick: (pt: [number, number, number]) => void;
  faceMateMode?: boolean;
  faceMatePickA?: AssemblyFacePick | null;
  faceMatePickB?: AssemblyFacePick | null;
  onPickAssemblyFace?: (pick: AssemblyFacePick) => void;
  showComAndSupport: boolean;
  gizmoMode?: GizmoMode;
  gizmoSnapMm?: number;
  explodeFactor?: number;
  explodeMode?: ExplodeMode;
  showExplodeLines?: boolean;
  onDraggingChange: (dragging: boolean) => void;
  onTransformAssemblyItem?: (
    uid: string,
    posMm: [number, number, number],
    rotDeg: [number, number, number]
  ) => void;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  onHoverInfo?: React.Dispatch<React.SetStateAction<HoveredCadInfo | null>>;
}) {
  const center = totalComMm ?? [0, 0, 10];
  const isExploded = explodeFactor > 0.01;

  // Compute deterministic Z-order ranks for clean vertical deck layering
  const zOrderMap = useMemo(() => {
    const sorted = [...items].sort((a, b) => a.pos_mm[2] - b.pos_mm[2]);
    const map = new Map<string, number>();
    sorted.forEach((it, rank) => map.set(it.uid, rank));
    return map;
  }, [items]);

  // Precompute displayPos map so 3D wires automatically track moving & exploded parts!
  const displayPosMap = useMemo(() => {
    const m = new Map<string, [number, number, number]>();
    items.forEach((item, idx) => {
      let displayPos: [number, number, number] = item.pos_mm;
      if (isExploded) {
        const dx = item.pos_mm[0] - center[0];
        const dy = item.pos_mm[1] - center[1];
        const dz = item.pos_mm[2] - center[2];
        const zRank = zOrderMap.get(item.uid) ?? idx;

        if (explodeMode === "vertical_z") {
          const stepZ = zRank * 26 * explodeFactor;
          displayPos = [item.pos_mm[0], item.pos_mm[1], item.pos_mm[2] + stepZ];
        } else if (explodeMode === "horizontal_xy") {
          const distXY = Math.hypot(dx, dy);
          const fallbackAng = (idx * 2 * Math.PI) / Math.max(1, items.length);
          const ux = distXY > 1 ? dx / distXY : Math.cos(fallbackAng);
          const uy = distXY > 1 ? dy / distXY : Math.sin(fallbackAng);
          const push = (distXY * 0.9 + (idx === 0 ? 0 : 24)) * explodeFactor;
          displayPos = [item.pos_mm[0] + ux * push, item.pos_mm[1] + uy * push, item.pos_mm[2]];
        } else {
          const extraZ = zRank * 16 * explodeFactor;
          displayPos = [
            item.pos_mm[0] + dx * explodeFactor * 1.15,
            item.pos_mm[1] + dy * explodeFactor * 1.15,
            item.pos_mm[2] + dz * explodeFactor * 0.9 + extraZ,
          ];
        }
      }
      m.set(item.uid, displayPos);
    });
    return m;
  }, [items, isExploded, center, zOrderMap, explodeMode, explodeFactor]);

  return (
    <group>
      {items.map((item) => {
        if (item.hidden) return null;
        const displayPos = displayPosMap.get(item.uid) ?? item.pos_mm;
        const isSel = item.uid === selectedUid;
        const movedDist = Math.hypot(
          displayPos[0] - item.pos_mm[0],
          displayPos[1] - item.pos_mm[1],
          displayPos[2] - item.pos_mm[2]
        );
        return (
          <group key={item.uid}>
            <AssemblyItemMesh
              item={item}
              displayPos={displayPos}
              isSelected={isSel}
              isColliding={Boolean(collidingUids?.has(item.uid))}
              displayStyle={displayStyle}
              clipPlanes={clipPlanes}
              clipIntersection={clipIntersection}
              caliperEnabled={caliperEnabled}
              onCaliperPick={onCaliperPick}
              faceMateMode={faceMateMode}
              onPickAssemblyFace={onPickAssemblyFace}
              onSelect={() => onSelectUid?.(item.uid)}
              onContextMenuItem={onContextMenuItem}
              rightClickMovedRef={rightClickMovedRef}
              showGizmo={isSel && !item.locked && !caliperEnabled && !faceMateMode && !isExploded}
              gizmoMode={gizmoMode}
              gizmoSnapMm={gizmoSnapMm}
              onDraggingChange={onDraggingChange}
              onTransformCommit={onTransformAssemblyItem}
              containerRef={containerRef}
              onHoverInfo={onHoverInfo}
            />
            {isExploded && showExplodeLines && movedDist > 1.5 && (
              <group>
                <Line
                  points={[item.pos_mm, displayPos]}
                  color={isSel ? "#facc15" : "#38bdf8"}
                  lineWidth={1.6}
                  dashed
                  dashSize={4}
                  gapSize={3}
                />
                <mesh position={item.pos_mm}>
                  <sphereGeometry args={[1.6, 10, 10]} />
                  <meshBasicMaterial color={isSel ? "#facc15" : "#38bdf8"} />
                </mesh>
              </group>
            )}
          </group>
        );
      })}

      {faceMatePickA && <FacePickMarker pick={faceMatePickA} color="#38bdf8" />}
      {faceMatePickB && <FacePickMarker pick={faceMatePickB} color="#f59e0b" />}
      {/* 3D Wiring Harness (Dây điện nguồn, Bus Servo, I2C/Camera) */}
      {showWires &&
        wires.map((w, idx) => {
          const pA = displayPosMap.get(w.from_uid);
          const pB = displayPosMap.get(w.to_uid);
          if (!pA || !pB) return null;
          return (
            <WireTubeItem
              key={w.uid}
              wire={w}
              startPos={pA}
              endPos={pB}
              index={idx}
              clipPlanes={clipPlanes}
              clipIntersection={clipIntersection}
            />
          );
        })}

      {showComAndSupport && totalComMm && (
        <group>
          <mesh position={totalComMm}>
            <sphereGeometry args={[4.5, 18, 18]} />
            <meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.65} />
          </mesh>
          <Line
            points={[
              [totalComMm[0], totalComMm[1], totalComMm[2]],
              [totalComMm[0], totalComMm[1], 0.4],
            ]}
            color="#facc15"
            lineWidth={2}
            dashed
            dashSize={4}
            gapSize={3}
          />
          <mesh position={[totalComMm[0], totalComMm[1], 0.5]}>
            <sphereGeometry args={[3, 14, 14]} />
            <meshStandardMaterial color="#22c55e" />
          </mesh>
        </group>
      )}
    </group>
  );
}

function LegacyAssemblyScene({
  assembly,
  clippingPlane,
  caliperEnabled,
  onCaliperPick,
  showComAndSupport,
}: {
  assembly: AssemblyAnalysis;
  clippingPlane: THREE.Plane | null;
  caliperEnabled: boolean;
  onCaliperPick: (pt: [number, number, number]) => void;
  showComAndSupport: boolean;
}) {
  const hullPoints = useMemo(() => {
    const poly = assembly.support_polygon_mm || [];
    if (poly.length < 2) return null;
    const pts: [number, number, number][] = poly.map(([x, y]) => [x, y, 0.5]);
    pts.push([poly[0][0], poly[0][1], 0.5]);
    return pts;
  }, [assembly.support_polygon_mm]);

  const com = assembly.total_com_mm;
  const stableColor = assembly.static_stability.is_stable ? "#22c55e" : "#ef4444";

  return (
    <group>
      {assembly.parts.map((part) => {
        const { length, width, height } = part.dimensions_mm;
        const isWheel = part.role === "wheel";
        return (
          <mesh
            key={part.id}
            position={part.pos_mm}
            rotation={isWheel ? [Math.PI / 2, 0, 0] : [0, 0, 0]}
            onClick={(e) => {
              e.stopPropagation();
              if (caliperEnabled) {
                onCaliperPick([
                  Number(e.point.x.toFixed(2)),
                  Number(e.point.y.toFixed(2)),
                  Number(e.point.z.toFixed(2)),
                ]);
              }
            }}
          >
            {isWheel ? (
              <cylinderGeometry args={[length / 2, length / 2, width, 28]} />
            ) : (
              <boxGeometry args={[length, width, height]} />
            )}
            <meshStandardMaterial
              color={part.color || "#64748b"}
              metalness={0.2}
              roughness={0.45}
              clippingPlanes={clippingPlane ? [clippingPlane] : []}
            />
          </mesh>
        );
      })}

      {showComAndSupport && (
        <group>
          <mesh position={com}>
            <sphereGeometry args={[5.5, 20, 20]} />
            <meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.6} />
          </mesh>
          <Line
            points={[
              [com[0], com[1], com[2]],
              [com[0], com[1], 0.5],
            ]}
            color={stableColor}
            lineWidth={2}
            dashed
            dashSize={4}
            gapSize={3}
          />
          {hullPoints && <Line points={hullPoints} color={stableColor} lineWidth={2.5} />}
        </group>
      )}
    </group>
  );
}

export function CadViewport({
  mode,
  meshData,
  partColor,
  assembly,
  assemblyItems,
  assemblyWires = [],
  showWires = true,
  selectedAssemblyUid = null,
  onSelectAssemblyUid,
  collidingUids,
  totalComMm = null,
  gizmoMode = "translate",
  gizmoSnapMm = 1,
  explodeFactor = 0,
  explodeMode = "radial",
  showExplodeLines = true,
  sectionConfig,
  onTransformAssemblyItem,
  fasteners = [],
  placedAccessories = [],
  showFasteners = true,
  displayStyle = "shaded_edges",
  selectedFace,
  onSelectFace,
  edgePickEnabled = false,
  selectedEdgeIds = [],
  onToggleEdge,
  onContextMenuFace,
  onContextMenuItem,
  heatmapMode,
  heatmapValues,
  displacementValues = null,
  deformScale = 0,
  deformAnimate = false,
  sectionAxis,
  sectionOffset,
  caliperEnabled,
  caliper,
  onCaliperPick,
  faceMateMode = false,
  faceMatePickA = null,
  faceMatePickB = null,
  onPickAssemblyFace,
  drillModeEnabled = false,
  onDrillPick,
  cameraPreset,
  cameraPresetTick,
  onSelectCameraPreset,
  viewportTheme = "dark",
  showGrid = true,
  showAxes = true,
  datumPlane = null,
  showOriginPlanes = false,
  onSelectOriginPlane,
  liveSketch3D = null,
  onUpdateLiveSketch3D,
  liveSketchTopology = null,
  onTrim3DAtUv,
  sketchAlignTick = 0,
  focusCenter,
  focusSize,
  showComAndSupport,
}: Props) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rightClickMovedRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [gizmoDragging, setGizmoDragging] = useState(false);
  const [sketchDraggingArrow, setSketchDraggingArrow] = useState(false);
  const [hoveredInfo, setHoveredInfo] = useState<HoveredCadInfo | null>(null);

  const isSketchDrawing = Boolean(liveSketch3D && liveSketch3D.tool !== "orbit");

  // Always explicitly restore OrbitControls mouseButtons & enabled state when entering/exiting sketch mode
  useEffect(() => {
    if (!liveSketch3D) {
      setSketchDraggingArrow(false);
    }
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    ctrl.mouseButtons = isSketchDrawing
      ? {
          LEFT: null as unknown as THREE.MOUSE,
          MIDDLE: THREE.MOUSE.ROTATE,
          RIGHT: THREE.MOUSE.ROTATE,
        }
      : {
          LEFT: THREE.MOUSE.ROTATE,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: THREE.MOUSE.PAN,
        };
    ctrl.enabled = !gizmoDragging && !sketchDraggingArrow;
    ctrl.update();
  }, [liveSketch3D, isSketchDrawing, gizmoDragging, sketchDraggingArrow]);
  const sectionState = useMemo(() => {
    // Rich SolidWorks SectionConfig takes precedence when supplied
    if (sectionConfig) {
      const m = sectionConfig.mode;
      if (m === "off") return { planes: [] as THREE.Plane[], clipIntersection: false, showPlane: false };
      const sign = sectionConfig.flip ? 1 : -1;
      const off = sectionConfig.flip ? -sectionConfig.offset : sectionConfig.offset;

      if (m === "X") {
        return {
          planes: [new THREE.Plane(new THREE.Vector3(sign, 0, 0), off)],
          clipIntersection: false,
          showPlane: sectionConfig.showPlane,
        };
      }
      if (m === "Y") {
        return {
          planes: [new THREE.Plane(new THREE.Vector3(0, sign, 0), off)],
          clipIntersection: false,
          showPlane: sectionConfig.showPlane,
        };
      }
      if (m === "Z") {
        return {
          planes: [new THREE.Plane(new THREE.Vector3(0, 0, sign), off)],
          clipIntersection: false,
          showPlane: sectionConfig.showPlane,
        };
      }
      if (m === "oblique") {
        // Arbitrary angled SolidWorks oblique cutting plane (azimuth + tilt)
        const az = (sectionConfig.azimuthDeg * Math.PI) / 180;
        const tilt = (sectionConfig.tiltDeg * Math.PI) / 180;
        const nx = Math.cos(tilt) * Math.cos(az) * sign;
        const ny = Math.cos(tilt) * Math.sin(az) * sign;
        const nz = Math.sin(tilt) * sign;
        return {
          planes: [new THREE.Plane(new THREE.Vector3(nx, ny, nz).normalize(), off)],
          clipIntersection: false,
          showPlane: sectionConfig.showPlane,
        };
      }
      if (m === "quarter") {
        // SolidWorks 1/4 Corner Cutaway (removes front-right quadrant, keeps 3/4 intact!)
        const pX = new THREE.Plane(new THREE.Vector3(sign, 0, 0), off);
        const offB = sectionConfig.flip ? sectionConfig.offsetB : -sectionConfig.offsetB;
        const pY = new THREE.Plane(new THREE.Vector3(0, -sign, 0), offB);
        return {
          planes: [pX, pY],
          clipIntersection: true,
          showPlane: sectionConfig.showPlane,
        };
      }
    }

    if (sectionAxis === "off") return { planes: [] as THREE.Plane[], clipIntersection: false, showPlane: false };
    if (sectionAxis === "X") return { planes: [new THREE.Plane(new THREE.Vector3(-1, 0, 0), sectionOffset)], clipIntersection: false, showPlane: false };
    if (sectionAxis === "Y") return { planes: [new THREE.Plane(new THREE.Vector3(0, -1, 0), sectionOffset)], clipIntersection: false, showPlane: false };
    return { planes: [new THREE.Plane(new THREE.Vector3(0, 0, -1), sectionOffset)], clipIntersection: false, showPlane: false };
  }, [sectionConfig, sectionAxis, sectionOffset]);

  const clippingPlane = sectionState.planes[0] ?? null;
  const isLightBg = viewportTheme === "light";
  const tipW = containerRef.current?.clientWidth ?? 800;
  const tipH = containerRef.current?.clientHeight ?? 520;
  const tipLeft = hoveredInfo ? Math.min(Math.max(10, hoveredInfo.x + 14), Math.max(10, tipW - 268)) : 0;
  const tipTop = hoveredInfo ? Math.min(Math.max(10, hoveredInfo.y + 14), Math.max(10, tipH - 72)) : 0;

  return (
    <div
      ref={containerRef}
      style={{ position: "relative", width: "100%", height: "100%" }}
      onPointerDown={(e) => {
        if (e.button === 2) {
          rightClickMovedRef.current = { x: e.clientX, y: e.clientY };
        }
      }}
      onPointerLeave={() => setHoveredInfo(null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Revit / SolidWorks Interactive ViewCube Orientation Widget */}
      {onSelectCameraPreset && (
        <div
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            zIndex: 14,
            background: isLightBg ? "rgba(248, 250, 252, 0.92)" : "rgba(15, 21, 32, 0.9)",
            border: isLightBg ? "1px solid #cbd5e1" : "1px solid #2b3547",
            borderRadius: 8,
            padding: "6px 7px",
            backdropFilter: "blur(8px)",
            boxShadow: "0 8px 20px rgba(0, 0, 0, 0.3)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            width: 126,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 9.5, fontWeight: 700, color: isLightBg ? "#334155" : "#94a3b8", letterSpacing: 0.4 }}>
            <span>VIEWCUBE 3D</span>
            <span style={{ fontFamily: "monospace", fontSize: 9 }}>
              <span style={{ color: "#ef4444" }}>X</span>{" "}
              <span style={{ color: "#22c55e" }}>Y</span>{" "}
              <span style={{ color: "#3b82f6" }}>Z</span>
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 3 }}>
            <button
              className={`seg-btn ${cameraPreset === "iso" ? "active" : ""}`}
              style={{ fontSize: 9.5, padding: "3px 2px", justifyContent: "center", border: "1px solid #2b3547", borderRadius: 4, color: isLightBg && cameraPreset !== "iso" ? "#334155" : undefined }}
              onClick={() => onSelectCameraPreset("iso")}
              title="Góc nhìn Isometric 3D (Phím 1)"
            >
              ISO
            </button>
            <button
              className={`seg-btn ${cameraPreset === "top" ? "active" : ""}`}
              style={{ fontSize: 9.5, padding: "3px 2px", justifyContent: "center", border: "1px solid #2b3547", borderRadius: 4, color: isLightBg && cameraPreset !== "top" ? "#334155" : undefined }}
              onClick={() => onSelectCameraPreset("top")}
              title="Nhìn từ trên xuống (Phím 2)"
            >
              TRÊN
            </button>
            <button
              className={`seg-btn ${cameraPreset === "bottom" ? "active" : ""}`}
              style={{ fontSize: 9.5, padding: "3px 2px", justifyContent: "center", border: "1px solid #2b3547", borderRadius: 4, color: isLightBg && cameraPreset !== "bottom" ? "#334155" : undefined }}
              onClick={() => onSelectCameraPreset("bottom")}
              title="Nhìn từ đáy lên (Phím 7)"
            >
              ĐÁY
            </button>
            <button
              className={`seg-btn ${cameraPreset === "left" ? "active" : ""}`}
              style={{ fontSize: 9.5, padding: "3px 2px", justifyContent: "center", border: "1px solid #2b3547", borderRadius: 4, color: isLightBg && cameraPreset !== "left" ? "#334155" : undefined }}
              onClick={() => onSelectCameraPreset("left")}
              title="Nhìn mặt trái (Phím 5)"
            >
              TRÁI
            </button>
            <button
              className={`seg-btn ${cameraPreset === "front" ? "active" : ""}`}
              style={{ fontSize: 9.5, padding: "3px 2px", justifyContent: "center", border: "1px solid #2b3547", borderRadius: 4, color: isLightBg && cameraPreset !== "front" ? "#334155" : undefined }}
              onClick={() => onSelectCameraPreset("front")}
              title="Nhìn chính diện (Phím 3)"
            >
              TRƯỚC
            </button>
            <button
              className={`seg-btn ${cameraPreset === "right" ? "active" : ""}`}
              style={{ fontSize: 9.5, padding: "3px 2px", justifyContent: "center", border: "1px solid #2b3547", borderRadius: 4, color: isLightBg && cameraPreset !== "right" ? "#334155" : undefined }}
              onClick={() => onSelectCameraPreset("right")}
              title="Nhìn mặt phải (Phím 4)"
            >
              PHẢI
            </button>
            <button
              className={`seg-btn ${cameraPreset === "back" ? "active" : ""}`}
              style={{ gridColumn: "span 3", fontSize: 9.5, padding: "2.5px 2px", justifyContent: "center", border: "1px solid #2b3547", borderRadius: 4, color: isLightBg && cameraPreset !== "back" ? "#334155" : undefined }}
              onClick={() => onSelectCameraPreset("back")}
              title="Nhìn mặt sau (Phím 6)"
            >
              MẶT SAU (BACK)
            </button>
          </div>
        </div>
      )}
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ position: [175, -175, 135], up: [0, 0, 1], fov: 42, near: 0.5, far: 4000 }}
      >
        <ClippingEnabler enabled={sectionState.planes.length > 0} />
        <CameraController
          preset={cameraPreset}
          tick={cameraPresetTick}
          focusCenter={focusCenter}
          focusSize={focusSize}
          controlsRef={controlsRef}
        />
        <color attach="background" args={[isLightBg ? "#e6ecf3" : "#0b111d"]} />
        <StudioEnvironment isLightBg={isLightBg} shadowExtent={Math.max(260, (focusSize ?? 160) * 2.2)} />
        {showGrid && (
          <Grid
            args={[500, 500]}
            cellSize={10}
            sectionSize={50}
            cellColor={isLightBg ? "#cbd5e1" : "#1e293b"}
            sectionColor={isLightBg ? "#94a3b8" : "#334155"}
            rotation={[Math.PI / 2, 0, 0]}
          />
        )}
        {showAxes && <axesHelper args={[50]} />}

        {mode === "assembly" && assemblyItems ? (
          <>
            <CompositeAssemblyScene
              items={assemblyItems}
              wires={assemblyWires}
              showWires={showWires}
              selectedUid={selectedAssemblyUid}
              onSelectUid={onSelectAssemblyUid}
              onContextMenuItem={onContextMenuItem}
              rightClickMovedRef={rightClickMovedRef}
              collidingUids={collidingUids}
              totalComMm={totalComMm}
              displayStyle={displayStyle}
              clipPlanes={sectionState.planes}
              clipIntersection={sectionState.clipIntersection}
              caliperEnabled={caliperEnabled}
              onCaliperPick={onCaliperPick}
              faceMateMode={faceMateMode}
              faceMatePickA={faceMatePickA}
              faceMatePickB={faceMatePickB}
              onPickAssemblyFace={onPickAssemblyFace}
              showComAndSupport={showComAndSupport}
              gizmoMode={gizmoMode}
              gizmoSnapMm={gizmoSnapMm}
              explodeFactor={explodeFactor}
              explodeMode={explodeMode}
              showExplodeLines={showExplodeLines}
              onDraggingChange={setGizmoDragging}
              onTransformAssemblyItem={onTransformAssemblyItem}
              containerRef={containerRef}
              onHoverInfo={setHoveredInfo}
            />
            {sectionState.showPlane && sectionState.planes.length > 0 && (
              <SectionPlaneVisual planes={sectionState.planes} size={220} />
            )}
          </>
        ) : mode === "assembly" && assembly ? (
          <LegacyAssemblyScene
            assembly={assembly}
            clippingPlane={clippingPlane}
            caliperEnabled={caliperEnabled}
            onCaliperPick={onCaliperPick}
            showComAndSupport={showComAndSupport}
          />
        ) : (
          <group>
            <PartMesh
              meshData={meshData}
              partColor={partColor}
              selectedFace={selectedFace}
              onSelectFace={onSelectFace}
              heatmapMode={heatmapMode}
              heatmapValues={heatmapValues}
              displacementValues={displacementValues}
              deformScale={deformScale}
              deformAnimate={deformAnimate}
              isLightBg={isLightBg}
              clipPlanes={sectionState.planes}
              clipIntersection={sectionState.clipIntersection}
              caliperEnabled={caliperEnabled}
              onCaliperPick={onCaliperPick}
              drillModeEnabled={drillModeEnabled}
              onDrillPick={onDrillPick}
              edgePickEnabled={edgePickEnabled}
              onContextMenuFace={onContextMenuFace}
              rightClickMovedRef={rightClickMovedRef}
              displayStyle={displayStyle}
              containerRef={containerRef}
              onHoverInfo={setHoveredInfo}
            />
            {edgePickEnabled && meshData?.edge_metadata && meshData.edge_metadata.length > 0 && (
              <SelectableEdgesOverlay
                edges={meshData.edge_metadata}
                selectedEdgeIds={selectedEdgeIds}
                focusSize={focusSize}
                clipPlanes={sectionState.planes}
                clipIntersection={sectionState.clipIntersection}
                onToggleEdge={onToggleEdge}
              />
            )}
            {sectionState.showPlane && sectionState.planes.length > 0 && (
              <SectionPlaneVisual planes={sectionState.planes} size={Math.max(120, (focusSize ?? 120) * 1.45)} />
            )}
            {datumPlane && !liveSketch3D && <WorkPlaneVisual datum={datumPlane} />}
            {showOriginPlanes && !liveSketch3D && onSelectOriginPlane && (
              <OriginPlanes3D
                size={Math.max(100, (focusSize ?? 120) * 0.9)}
                onSelect={onSelectOriginPlane}
              />
            )}
            {liveSketch3D && onUpdateLiveSketch3D && (
              <>
                <ActiveSketch3D
                  sketch={liveSketch3D}
                  spanMm={Math.max(120, focusSize ?? 120)}
                  onUpdate={onUpdateLiveSketch3D}
                  onDraggingHandleChange={setSketchDraggingArrow}
                  topology={liveSketchTopology}
                  onTrim3DAtUv={onTrim3DAtUv}
                />
                <SketchCameraAligner
                  sketch={liveSketch3D}
                  alignTick={sketchAlignTick}
                  focusSize={focusSize}
                  controlsRef={controlsRef}
                />
              </>
            )}
            {showFasteners && heatmapMode === "none" && (
              <>
                <FastenerOverlay fasteners={fasteners} clippingPlane={clippingPlane} />
                <PlacedAccessoriesOverlay items={placedAccessories} clippingPlane={clippingPlane} />
              </>
            )}
          </group>
        )}

        {caliper.p1 && (
          <mesh position={caliper.p1}>
            <sphereGeometry args={[2.2, 16, 16]} />
            <meshStandardMaterial color="#f43f5e" emissive="#e11d48" />
          </mesh>
        )}
        {caliper.p2 && (
          <mesh position={caliper.p2}>
            <sphereGeometry args={[2.2, 16, 16]} />
            <meshStandardMaterial color="#f43f5e" emissive="#e11d48" />
          </mesh>
        )}
        {caliper.p1 && caliper.p2 && (
          <Line points={[caliper.p1, caliper.p2]} color="#fb7185" lineWidth={2.5} />
        )}

        <OrbitControls
          ref={controlsRef}
          makeDefault
          enabled={!gizmoDragging && !sketchDraggingArrow}
          mouseButtons={
            isSketchDrawing
              ? {
                  LEFT: null as unknown as THREE.MOUSE,
                  MIDDLE: THREE.MOUSE.ROTATE,
                  RIGHT: THREE.MOUSE.ROTATE,
                }
              : {
                  LEFT: THREE.MOUSE.ROTATE,
                  MIDDLE: THREE.MOUSE.DOLLY,
                  RIGHT: THREE.MOUSE.PAN,
                }
          }
        />
      </Canvas>
      {hoveredInfo && !gizmoDragging && (
        <div
          style={{
            position: "absolute",
            left: tipLeft,
            top: tipTop,
            zIndex: 35,
            minWidth: 190,
            maxWidth: 262,
            padding: "6px 10px",
            borderRadius: 6,
            background: isLightBg ? "rgba(15, 23, 42, 0.90)" : "rgba(9, 14, 23, 0.92)",
            border: "1px solid rgba(56, 189, 248, 0.52)",
            boxShadow: "0 8px 22px rgba(0, 0, 0, 0.44)",
            backdropFilter: "blur(6px)",
            pointerEvents: "none",
            fontSize: 10.5,
            color: "#e2e8f0",
            lineHeight: 1.38,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  background: hoveredInfo.color,
                  flexShrink: 0,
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
                {hoveredInfo.title}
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
              {hoveredInfo.badge}
            </span>
          </div>
          <div style={{ marginTop: 3, fontSize: 9.5, color: "#94a3b8" }}>{hoveredInfo.detail}</div>
        </div>
      )}
    </div>
  );
}
