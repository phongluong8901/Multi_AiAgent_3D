import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Canvas, ThreeEvent, useThree } from "@react-three/fiber";
import { OrbitControls, Grid, Line } from "@react-three/drei";
import type { AssemblyAnalysis, CadMeshData } from "../types/robocad";

export type ViewportMode = "part" | "assembly";
export type HeatmapMode = "none" | "stress" | "thermal";
export type SectionAxis = "off" | "X" | "Y" | "Z";

export interface CaliperMeasurement {
  p1: [number, number, number] | null;
  p2: [number, number, number] | null;
}

interface Props {
  mode: ViewportMode;
  meshData: CadMeshData | null;
  assembly: AssemblyAnalysis | null;
  selectedFace: number | null;
  onSelectFace: (faceId: number) => void;
  heatmapMode: HeatmapMode;
  heatmapValues: number[] | null;
  sectionAxis: SectionAxis;
  sectionOffset: number;
  caliperEnabled: boolean;
  caliper: CaliperMeasurement;
  onCaliperPick: (pt: [number, number, number]) => void;
  showComAndSupport: boolean;
}

function scalarToRgb(t: number): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  // Blue -> Cyan -> Green -> Yellow -> Red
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

function PartMesh({
  meshData,
  selectedFace,
  onSelectFace,
  heatmapMode,
  heatmapValues,
  clippingPlane,
  caliperEnabled,
  onCaliperPick,
}: {
  meshData: CadMeshData | null;
  selectedFace: number | null;
  onSelectFace: (faceId: number) => void;
  heatmapMode: HeatmapMode;
  heatmapValues: number[] | null;
  clippingPlane: THREE.Plane | null;
  caliperEnabled: boolean;
  onCaliperPick: (pt: [number, number, number]) => void;
}) {
  const geometry = useMemo(() => {
    if (!meshData || meshData.vertices.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(meshData.vertices, 3));
    geo.setIndex(meshData.indices);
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
      for (let i = 0; i < numVerts; i++) {
        colors[i * 3] = 0.58;
        colors[i * 3 + 1] = 0.65;
        colors[i * 3 + 2] = 0.74;
      }
    }

    // Highlight vertices belonging to selectedFace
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
  }, [meshData, selectedFace, heatmapMode, heatmapValues]);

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
    if (!meshData || e.faceIndex == null) return;
    const hit = meshData.face_ranges.find(
      ([start, count]) => e.faceIndex! >= start && e.faceIndex! < start + count
    );
    if (hit) {
      onSelectFace(hit[2]);
    }
  };

  if (!geometry) return null;

  return (
    <mesh geometry={geometry} onClick={handleClick}>
      <meshStandardMaterial
        vertexColors
        metalness={0.22}
        roughness={0.42}
        side={THREE.DoubleSide}
        clippingPlanes={clippingPlane ? [clippingPlane] : []}
      />
    </mesh>
  );
}

function AssemblyScene({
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
          {/* Total CoM 3D marker */}
          <mesh position={com}>
            <sphereGeometry args={[5.5, 20, 20]} />
            <meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.6} />
          </mesh>
          {/* Vertical plumb line to ground */}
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
          {/* Ground CoM projection dot */}
          <mesh position={[com[0], com[1], 0.6]}>
            <sphereGeometry args={[3.5, 16, 16]} />
            <meshStandardMaterial color={stableColor} />
          </mesh>
          {/* Support Polygon convex hull */}
          {hullPoints && <Line points={hullPoints} color={stableColor} lineWidth={2.5} />}
        </group>
      )}
    </group>
  );
}

export function CadViewport({
  mode,
  meshData,
  assembly,
  selectedFace,
  onSelectFace,
  heatmapMode,
  heatmapValues,
  sectionAxis,
  sectionOffset,
  caliperEnabled,
  caliper,
  onCaliperPick,
  showComAndSupport,
}: Props) {
  const clippingPlane = useMemo(() => {
    if (sectionAxis === "off") return null;
    if (sectionAxis === "X") return new THREE.Plane(new THREE.Vector3(-1, 0, 0), sectionOffset);
    if (sectionAxis === "Y") return new THREE.Plane(new THREE.Vector3(0, -1, 0), sectionOffset);
    return new THREE.Plane(new THREE.Vector3(0, 0, -1), sectionOffset);
  }, [sectionAxis, sectionOffset]);

  return (
    <Canvas camera={{ position: [190, -190, 150], up: [0, 0, 1], fov: 42, near: 0.5, far: 4000 }}>
      <ClippingEnabler enabled={sectionAxis !== "off"} />
      <color attach="background" args={["#080d19"]} />
      <ambientLight intensity={0.7} />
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

      {mode === "assembly" && assembly ? (
        <AssemblyScene
          assembly={assembly}
          clippingPlane={clippingPlane}
          caliperEnabled={caliperEnabled}
          onCaliperPick={onCaliperPick}
          showComAndSupport={showComAndSupport}
        />
      ) : (
        <PartMesh
          meshData={meshData}
          selectedFace={selectedFace}
          onSelectFace={onSelectFace}
          heatmapMode={heatmapMode}
          heatmapValues={heatmapValues}
          clippingPlane={clippingPlane}
          caliperEnabled={caliperEnabled}
          onCaliperPick={onCaliperPick}
        />
      )}

      {/* Quick Caliper 3D Line & Endpoints */}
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

      <OrbitControls makeDefault />
    </Canvas>
  );
}
