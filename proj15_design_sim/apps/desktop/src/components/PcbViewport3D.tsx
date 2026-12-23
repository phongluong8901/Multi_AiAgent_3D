import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { StudioEnvironment } from "./StudioEnvironment";

export type SolderMaskFinish = "green" | "black" | "blue" | "red" | "white";

export const SOLDERMASK_COLORS: Record<SolderMaskFinish, { label: string; board: string; traceLight: string; traceBottom: string }> = {
  green: { label: "Xanh lá (JLCPCB)", board: "#0c5a32", traceLight: "#168049", traceBottom: "#0a4a2a" },
  black: { label: "Đen mờ (Matte Black)", board: "#181c24", traceLight: "#2c3340", traceBottom: "#1f2530" },
  blue: { label: "Xanh dương (Blue)", board: "#133b7a", traceLight: "#1f54a6", traceBottom: "#0f2e61" },
  red: { label: "Đỏ (Red)", board: "#7f1d1d", traceLight: "#a62b2b", traceBottom: "#661717" },
  white: { label: "Trắng (White)", board: "#e2e8f0", traceLight: "#cbd5e1", traceBottom: "#cfd8e3" },
};

export interface Pcb3DPin {
  num: string;
  name: string;
  x: number;
  y: number;
  drill_mm: number;
  pad_mm: number;
  pad_type?: "smd" | "tht";
  net: string;
}

export interface Pcb3DComp {
  ref: string;
  catalog_key: string;
  label: string;
  x_mm: number;
  y_mm: number;
  rot_deg: number;
  w_mm: number;
  h_mm: number;
  height_mm: number;
  color: string;
  pad_type?: "smd" | "tht";
  pins: Pcb3DPin[];
}

export interface Pcb3DTrack {
  net: string;
  layer: "F.Cu" | "B.Cu";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width_mm: number;
  color: string;
}

export interface Pcb3DVia {
  x_mm: number;
  y_mm: number;
  drill_mm: number;
  outer_mm: number;
}

export interface Pcb3DDoc {
  board_name: string;
  width_mm: number;
  height_mm: number;
  gnd_pour?: boolean;
  components: Pcb3DComp[];
  mounting_holes: Array<{ id: string; x_mm: number; y_mm: number; drill_mm: number; pad_mm: number }>;
  tracks: Pcb3DTrack[];
  vias: Pcb3DVia[];
}

function PcbCameraPreset({
  view,
  tick,
  span,
  controlsRef,
}: {
  view: "iso" | "top" | "bottom";
  tick: number;
  span: number;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  useEffect(() => {
    const dist = Math.max(85, span * 1.25);
    camera.up.set(0, 0, 1);
    if (view === "top") {
      camera.position.set(0, -0.02, dist * 1.05);
    } else if (view === "bottom") {
      camera.position.set(0, -0.02, -dist * 1.05);
    } else {
      camera.position.set(dist * 0.55, -dist * 0.72, dist * 0.65);
    }
    camera.lookAt(0, 0, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [camera, view, tick, span, controlsRef]);
  return null;
}

function Component3DMesh({ comp, cx, cy }: { comp: Pcb3DComp; cx: number; cy: number }) {
  const px = comp.x_mm - cx;
  const py = -(comp.y_mm - cy);
  const rotZ = -(comp.rot_deg * Math.PI) / 180;
  const k = comp.catalog_key;

  const goldMat = <meshStandardMaterial color="#eab308" metalness={0.92} roughness={0.18} />;
  const silverMat = <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />;
  const blackEpoxy = <meshStandardMaterial color="#181c22" roughness={0.48} metalness={0.12} />;

  return (
    <group position={[px, py, 0.84]} rotation={[0, 0, rotZ]}>
      {/* ENIG Gold Pads */}
      {comp.pins.map((p) => (
        <group key={p.num} position={[p.x, -p.y, 0.02]}>
          {p.pad_type === "smd" || comp.pad_type === "smd" ? (
            <mesh>
              <boxGeometry args={[p.pad_mm * 0.95, p.pad_mm * 0.72, 0.06]} />
              {goldMat}
            </mesh>
          ) : (
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[p.pad_mm * 0.5, p.pad_mm * 0.5, 0.08, 16]} />
              {goldMat}
            </mesh>
          )}
        </group>
      ))}

      {/* Realistic 3D Package by component type */}
      {k === "esp32_s3" ? (
        <group>
          <mesh position={[0, 0, 1.2]} castShadow receiveShadow>
            <boxGeometry args={[comp.w_mm - 2, comp.h_mm - 2, 1.6]} />
            <meshStandardMaterial color="#111827" roughness={0.55} />
          </mesh>
          {/* Metallic RF Shield Can */}
          <mesh position={[0, -4, 3.3]} castShadow>
            <boxGeometry args={[17.5, 19.5, 2.8]} />
            {silverMat}
          </mesh>
          {/* PCB Antenna Gold Meander */}
          <mesh position={[0, 12, 2.08]}>
            <boxGeometry args={[14, 5, 0.1]} />
            {goldMat}
          </mesh>
          {/* USB-C Metallic Port */}
          <mesh position={[0, -comp.h_mm * 0.5 + 3, 2.6]} castShadow>
            <boxGeometry args={[9, 7, 3.1]} />
            {silverMat}
          </mesh>
          {/* Header Pin Rows */}
          {comp.pins.map((p) => (
            <mesh key={`pin_${p.num}`} position={[p.x, -p.y, 1.8]}>
              <boxGeometry args={[0.65, 0.65, 3.8]} />
              {goldMat}
            </mesh>
          ))}
        </group>
      ) : k === "battery_xt60" ? (
        <group>
          <mesh position={[0, 0, 4.2]} castShadow>
            <boxGeometry args={[15.5, 8.4, 8.2]} />
            <meshStandardMaterial color="#eab308" roughness={0.38} />
          </mesh>
          <mesh position={[-3.6, 0, 5.2]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[2.0, 2.0, 6.2, 16]} />
            {goldMat}
          </mesh>
          <mesh position={[3.6, 0, 5.2]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[2.0, 2.0, 6.2, 16]} />
            {goldMat}
          </mesh>
        </group>
      ) : k === "cap_bulk" ? (
        <group>
          <mesh position={[0, 0, 0.7]}>
            <boxGeometry args={[10.4, 10.4, 1.2]} />
            <meshStandardMaterial color="#1f2937" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0, 5.4]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[4.8, 4.8, 9.2, 24]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.22} />
          </mesh>
          <mesh position={[-1.8, 0, 10.02]}>
            <boxGeometry args={[2.2, 7.6, 0.08]} />
            <meshStandardMaterial color="#1e3a8a" roughness={0.4} />
          </mesh>
        </group>
      ) : k === "buck_5v" ? (
        <group>
          <mesh position={[0, 0, 1.0]} castShadow>
            <boxGeometry args={[comp.w_mm - 1, comp.h_mm - 1, 1.4]} />
            <meshStandardMaterial color="#065f46" roughness={0.45} />
          </mesh>
          {/* Power Inductor */}
          <mesh position={[-3.5, 0, 4.2]} castShadow>
            <boxGeometry args={[9.5, 9.5, 5.2]} />
            <meshStandardMaterial color="#334155" roughness={0.62} />
          </mesh>
          {/* Trimpot */}
          <mesh position={[6.5, 3, 4.0]} castShadow>
            <boxGeometry args={[5.5, 4.5, 4.5]} />
            <meshStandardMaterial color="#2563eb" roughness={0.4} />
          </mesh>
          <mesh position={[6.5, 3, 6.35]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[1.1, 1.1, 0.3, 14]} />
            {goldMat}
          </mesh>
        </group>
      ) : k === "motor_term" ? (
        <group>
          <mesh position={[0, 0, 4.8]} castShadow>
            <boxGeometry args={[comp.w_mm - 0.8, comp.h_mm - 0.8, 9.2]} />
            <meshStandardMaterial color="#15803d" roughness={0.42} />
          </mesh>
          {[-2.54, 2.54].map((ox, i) => (
            <mesh key={i} position={[ox, 0, 9.5]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[1.6, 1.6, 0.5, 16]} />
              {silverMat}
            </mesh>
          ))}
        </group>
      ) : k === "mpu6050_header" || k === "lidar_header" || k === "bus_servo_port" ? (
        <group>
          <mesh position={[0, 0, 2.8]} castShadow>
            <boxGeometry args={[comp.w_mm - 0.8, comp.h_mm - 1.2, 5.2]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.42} />
          </mesh>
          {comp.pins.map((p) => (
            <mesh key={`jp_${p.num}`} position={[p.x, -p.y, 4.0]}>
              <boxGeometry args={[0.55, 0.55, 3.2]} />
              {goldMat}
            </mesh>
          ))}
        </group>
      ) : k === "cap_decouple" || k === "res_pullup" ? (
        <group>
          <mesh position={[0, 0, 0.7]} castShadow>
            <boxGeometry args={[2.2, 1.4, 1.1]} />
            <meshStandardMaterial color={k === "res_pullup" ? "#1e293b" : "#b45309"} roughness={0.42} />
          </mesh>
          <mesh position={[-1.4, 0, 0.7]}>
            <boxGeometry args={[0.7, 1.42, 1.12]} />
            {silverMat}
          </mesh>
          <mesh position={[1.4, 0, 0.7]}>
            <boxGeometry args={[0.7, 1.42, 1.12]} />
            {silverMat}
          </mesh>
        </group>
      ) : k === "estop_mosfet" ? (
        <group>
          <mesh position={[0, -0.5, 1.3]} castShadow>
            <boxGeometry args={[6.6, 5.8, 2.3]} />
            {blackEpoxy}
          </mesh>
          <mesh position={[0, 2.8, 0.6]}>
            <boxGeometry args={[5.4, 2.4, 0.8]} />
            {silverMat}
          </mesh>
        </group>
      ) : k === "fuse_poly" || k === "tvs_diode" ? (
        <group>
          <mesh position={[0, 0, 1.2]} castShadow>
            <boxGeometry args={[comp.w_mm * 0.68, comp.h_mm * 0.65, 2.2]} />
            <meshStandardMaterial color={k === "fuse_poly" ? "#ca8a04" : "#1f2937"} roughness={0.45} />
          </mesh>
          <mesh position={[-comp.w_mm * 0.34, 0, 1.2]}>
            <boxGeometry args={[1.2, comp.h_mm * 0.66, 2.24]} />
            {silverMat}
          </mesh>
          <mesh position={[comp.w_mm * 0.34, 0, 1.2]}>
            <boxGeometry args={[1.2, comp.h_mm * 0.66, 2.24]} />
            {silverMat}
          </mesh>
        </group>
      ) : (
        /* QFP / SSOP / SOIC IC Package with lead frames */
        <group>
          <mesh position={[0, 0, 1.2]} castShadow>
            <boxGeometry args={[comp.w_mm * 0.66, comp.h_mm * 0.66, 2.2]} />
            {blackEpoxy}
          </mesh>
          <mesh position={[-comp.w_mm * 0.24, comp.h_mm * 0.24, 2.32]}>
            <cylinderGeometry args={[0.8, 0.8, 0.1, 14]} />
            <meshStandardMaterial color="#e2e8f0" />
          </mesh>
          {comp.pins.map((p) => (
            <mesh key={`lf_${p.num}`} position={[p.x * 0.78, -p.y, 0.45]}>
              <boxGeometry args={[2.2, 0.65, 0.7]} />
              {silverMat}
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

export function PcbViewport3D({
  doc,
  finish = "green",
  view = "iso",
  viewTick = 0,
}: {
  doc: Pcb3DDoc;
  finish?: SolderMaskFinish;
  view?: "iso" | "top" | "bottom";
  viewTick?: number;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const cx = doc.width_mm * 0.5;
  const cy = doc.height_mm * 0.5;
  const mask = SOLDERMASK_COLORS[finish];

  const traceGeos = useMemo(() => {
    return doc.tracks.map((t, i) => {
      const dx = t.x2 - t.x1;
      const dy = -(t.y2 - t.y1);
      const len = Math.max(0.1, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);
      const mx = (t.x1 + t.x2) * 0.5 - cx;
      const my = -((t.y1 + t.y2) * 0.5 - cy);
      const z = t.layer === "F.Cu" ? 0.835 : -0.835;
      return { key: `tr_${i}`, mx, my, z, len, w: Math.max(0.25, t.width_mm), ang, layer: t.layer };
    });
  }, [doc.tracks, cx, cy]);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [65, -85, 78], fov: 36, near: 0.5, far: 1500 }}
      style={{ width: "100%", height: "100%", background: "#0b1120" }}
    >
      <StudioEnvironment isLightBg={false} shadowExtent={180} shadowMapSize={1024} />
      <PcbCameraPreset view={view} tick={viewTick} span={Math.max(doc.width_mm, doc.height_mm)} controlsRef={controlsRef} />

      {/* FR4 1.6mm Board Substrate */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[doc.width_mm, doc.height_mm, 1.6]} />
        <meshPhysicalMaterial
          color={mask.board}
          roughness={0.32}
          metalness={0.08}
          clearcoat={0.55}
          clearcoatRoughness={0.22}
        />
      </mesh>
      {/* FR4 Fiberglass Side Core Band */}
      <mesh>
        <boxGeometry args={[doc.width_mm + 0.08, doc.height_mm + 0.08, 1.38]} />
        <meshStandardMaterial color="#8f8254" roughness={0.78} metalness={0.05} />
      </mesh>

      {/* Bottom GND Copper Pour Plane */}
      {doc.gnd_pour !== false && (
        <mesh position={[0, 0, -0.815]}>
          <planeGeometry args={[doc.width_mm - 2, doc.height_mm - 2]} />
          <meshStandardMaterial color={mask.traceBottom} metalness={0.55} roughness={0.35} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Raised Copper Traces on BOTH Top (F.Cu) and Bottom (B.Cu) */}
      {traceGeos.map((g) => (
        <mesh key={g.key} position={[g.mx, g.my, g.z]} rotation={[0, 0, g.ang]}>
          <boxGeometry args={[g.len, g.w, 0.05]} />
          <meshStandardMaterial
            color={g.layer === "F.Cu" ? mask.traceLight : "#60a5fa"}
            metalness={0.78}
            roughness={0.26}
          />
        </mesh>
      ))}

      {/* Gold Plated Through-Hole Vias */}
      {doc.vias.map((v, i) => (
        <group key={`v_${i}`} position={[v.x_mm - cx, -(v.y_mm - cy), 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[v.outer_mm * 0.55, v.outer_mm * 0.55, 1.72, 12]} />
            <meshStandardMaterial color="#eab308" metalness={0.9} roughness={0.2} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[v.drill_mm * 0.52, v.drill_mm * 0.52, 1.76, 12]} />
            <meshStandardMaterial color="#090f1d" />
          </mesh>
        </group>
      ))}

      {/* M3 Brass/ENIG Corner Mounting Holes */}
      {doc.mounting_holes.map((mh) => (
        <group key={mh.id} position={[mh.x_mm - cx, -(mh.y_mm - cy), 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[mh.pad_mm * 0.5, mh.pad_mm * 0.5, 1.72, 24]} />
            <meshStandardMaterial color="#d4af37" metalness={0.92} roughness={0.2} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[mh.drill_mm * 0.5, mh.drill_mm * 0.5, 1.78, 24]} />
            <meshStandardMaterial color="#090f1d" />
          </mesh>
        </group>
      ))}

      {/* Detailed 3D Electronic Components */}
      {doc.components.map((c) => (
        <Component3DMesh key={c.ref} comp={c} cx={cx} cy={cy} />
      ))}

      <OrbitControls ref={controlsRef} makeDefault />
    </Canvas>
  );
}
