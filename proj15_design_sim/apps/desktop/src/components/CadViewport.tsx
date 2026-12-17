import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, ThreeEvent, useThree } from "@react-three/fiber";
import { OrbitControls, Grid, Line, TransformControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { BuiltinHardwareVisualModel } from "./HardwareVisualModels";
import type {
  AssemblyAnalysis,
  AssemblySceneItem,
  AssemblyWireRoute,
  CadMeshData,
  FastenerPlacement,
  PlacedAccessoryInstance,
} from "../types/robocad";

export type ViewportMode = "part" | "assembly";
export type HeatmapMode = "none" | "stress" | "thermal";
export type SectionAxis = "off" | "X" | "Y" | "Z";
export type SectionMode = "off" | "X" | "Y" | "Z" | "oblique" | "quarter";
export type ExplodeMode = "radial" | "vertical_z" | "horizontal_xy";
export type CameraPreset = "iso" | "top" | "front" | "right";
export type DisplayStyle = "shaded_edges" | "shaded" | "wireframe";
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
  heatmapMode: HeatmapMode;
  heatmapValues: number[] | null;
  sectionAxis: SectionAxis;
  sectionOffset: number;
  caliperEnabled: boolean;
  caliper: CaliperMeasurement;
  onCaliperPick: (pt: [number, number, number]) => void;
  drillModeEnabled?: boolean;
  onDrillPick?: (pt: [number, number, number]) => void;
  cameraPreset?: CameraPreset;
  cameraPresetTick?: number;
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
    } else if (preset === "front") {
      camera.position.set(cx, cy - dist, cz + dist * 0.08);
    } else if (preset === "right") {
      camera.position.set(cx + dist, cy, cz + dist * 0.08);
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

function PartMesh({
  meshData,
  partColor,
  selectedFace,
  onSelectFace,
  heatmapMode,
  heatmapValues,
  clippingPlane,
  caliperEnabled,
  onCaliperPick,
  drillModeEnabled,
  onDrillPick,
  displayStyle = "shaded_edges",
}: {
  meshData: CadMeshData | null;
  partColor?: string;
  selectedFace: number | null;
  onSelectFace: (faceId: number) => void;
  heatmapMode: HeatmapMode;
  heatmapValues: number[] | null;
  clippingPlane: THREE.Plane | null;
  caliperEnabled: boolean;
  onCaliperPick: (pt: [number, number, number]) => void;
  drillModeEnabled?: boolean;
  onDrillPick?: (pt: [number, number, number]) => void;
  displayStyle?: DisplayStyle;
}) {
  const geometry = useMemo(() => {
    if (!meshData || meshData.vertices.length === 0) return null;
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
  }, [meshData, partColor, selectedFace, heatmapMode, heatmapValues]);

  useEffect(() => () => geometry?.dispose(), [geometry]);

  const edgesGeometry = useMemo(() => {
    if (!geometry || displayStyle === "shaded") return null;
    if (meshData && meshData.indices.length > 3600) return null;
    return new THREE.EdgesGeometry(geometry, 22);
  }, [geometry, displayStyle, meshData]);

  useEffect(() => () => edgesGeometry?.dispose(), [edgesGeometry]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (drillModeEnabled && onDrillPick) {
      onDrillPick([Math.round(e.point.x), Math.round(e.point.y), Number(e.point.z.toFixed(2))]);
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
    if (!meshData || e.faceIndex == null) return;
    const hit = meshData.face_ranges.find(
      ([start, count]) => e.faceIndex! >= start && e.faceIndex! < start + count
    );
    if (hit) onSelectFace(hit[2]);
  };

  if (!geometry) return null;

  return (
    <group>
      <mesh geometry={geometry} onClick={handleClick}>
        <meshStandardMaterial
          vertexColors
          metalness={0.24}
          roughness={0.38}
          wireframe={displayStyle === "wireframe"}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
          clippingPlanes={clippingPlane ? [clippingPlane] : []}
        />
      </mesh>
      {edgesGeometry && displayStyle === "shaded_edges" && (
        <lineSegments geometry={edgesGeometry}>
          <lineBasicMaterial color="#0f172a" clippingPlanes={clippingPlane ? [clippingPlane] : []} />
        </lineSegments>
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
  onSelect,
  showGizmo,
  gizmoMode,
  gizmoSnapMm,
  onDraggingChange,
  onTransformCommit,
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
  onSelect: () => void;
  showGizmo: boolean;
  gizmoMode: GizmoMode;
  gizmoSnapMm: number;
  onDraggingChange: (dragging: boolean) => void;
  onTransformCommit?: (
    uid: string,
    posMm: [number, number, number],
    rotDeg: [number, number, number]
  ) => void;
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
  const isXray = Boolean(item.transparent);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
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

  return (
    <>
      <group
        ref={setGroupObj}
        position={displayPos}
        rotation={[item.rot_deg[0] * deg, item.rot_deg[1] * deg, item.rot_deg[2] * deg]}
        onClick={handleClick}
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

function CompositeAssemblyScene({
  items,
  wires = [],
  showWires = true,
  selectedUid,
  onSelectUid,
  collidingUids,
  totalComMm,
  displayStyle,
  clipPlanes,
  clipIntersection,
  caliperEnabled,
  onCaliperPick,
  showComAndSupport,
  gizmoMode = "translate",
  gizmoSnapMm = 1,
  explodeFactor = 0,
  explodeMode = "radial",
  showExplodeLines = true,
  onDraggingChange,
  onTransformAssemblyItem,
}: {
  items: AssemblySceneItem[];
  wires?: AssemblyWireRoute[];
  showWires?: boolean;
  selectedUid: string | null;
  onSelectUid?: (uid: string) => void;
  collidingUids?: Set<string>;
  totalComMm?: [number, number, number] | null;
  displayStyle: DisplayStyle;
  clipPlanes: THREE.Plane[];
  clipIntersection: boolean;
  caliperEnabled: boolean;
  onCaliperPick: (pt: [number, number, number]) => void;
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
              onSelect={() => onSelectUid?.(item.uid)}
              showGizmo={isSel && !item.locked && !caliperEnabled && !isExploded}
              gizmoMode={gizmoMode}
              gizmoSnapMm={gizmoSnapMm}
              onDraggingChange={onDraggingChange}
              onTransformCommit={onTransformAssemblyItem}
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
  heatmapMode,
  heatmapValues,
  sectionAxis,
  sectionOffset,
  caliperEnabled,
  caliper,
  onCaliperPick,
  drillModeEnabled = false,
  onDrillPick,
  cameraPreset,
  cameraPresetTick,
  focusCenter,
  focusSize,
  showComAndSupport,
}: Props) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [gizmoDragging, setGizmoDragging] = useState(false);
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

  return (
    <Canvas camera={{ position: [175, -175, 135], up: [0, 0, 1], fov: 42, near: 0.5, far: 4000 }}>
      <ClippingEnabler enabled={sectionState.planes.length > 0} />
      <CameraController
        preset={cameraPreset}
        tick={cameraPresetTick}
        focusCenter={focusCenter}
        focusSize={focusSize}
        controlsRef={controlsRef}
      />
      <color attach="background" args={["#080d19"]} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[140, 120, 220]} intensity={1.2} />
      <directionalLight position={[-120, -140, 80]} intensity={0.5} />
      <Grid
        args={[500, 500]}
        cellSize={10}
        sectionSize={50}
        cellColor="#1e293b"
        sectionColor="#334155"
        rotation={[Math.PI / 2, 0, 0]}
      />
      <axesHelper args={[50]} />

      {mode === "assembly" && assemblyItems ? (
        <>
          <CompositeAssemblyScene
            items={assemblyItems}
            wires={assemblyWires}
            showWires={showWires}
            selectedUid={selectedAssemblyUid}
            onSelectUid={onSelectAssemblyUid}
            collidingUids={collidingUids}
            totalComMm={totalComMm}
            displayStyle={displayStyle}
            clipPlanes={sectionState.planes}
            clipIntersection={sectionState.clipIntersection}
            caliperEnabled={caliperEnabled}
            onCaliperPick={onCaliperPick}
            showComAndSupport={showComAndSupport}
            gizmoMode={gizmoMode}
            gizmoSnapMm={gizmoSnapMm}
            explodeFactor={explodeFactor}
            explodeMode={explodeMode}
            showExplodeLines={showExplodeLines}
            onDraggingChange={setGizmoDragging}
            onTransformAssemblyItem={onTransformAssemblyItem}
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
            clippingPlane={clippingPlane}
            caliperEnabled={caliperEnabled}
            onCaliperPick={onCaliperPick}
            drillModeEnabled={drillModeEnabled}
            onDrillPick={onDrillPick}
            displayStyle={displayStyle}
          />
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

      <OrbitControls ref={controlsRef} makeDefault enabled={!gizmoDragging} />
    </Canvas>
  );
}
