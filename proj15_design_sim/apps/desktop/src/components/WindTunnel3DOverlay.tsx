import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";

export interface LbmCfdFieldData {
  nx: number;
  ny: number;
  steps: number;
  body_profile: string;
  re_lattice: number;
  tau: number;
  lbm_cd: number;
  lbm_cl: number;
  max_speed_ratio: number;
  speed_field: number[][];
  pressure_cp: number[][];
  vorticity_field: number[][];
  obstacle_mask: number[][];
}

export type CfdFieldMode = "speed" | "pressure" | "vorticity";

interface WindTunnel3DOverlayProps {
  robotPosM: [number, number, number];
  windMps: [number, number, number];
  airDensity?: number;
  dragCoeff?: number;
  liftCoeff?: number;
  dimsM?: [number, number, number];
  cfdField?: LbmCfdFieldData | null;
  cfdMode?: CfdFieldMode;
}

export function cfdValueToRgb(val: number, mode: CfdFieldMode): [number, number, number] {
  if (mode === "pressure") {
    // Blue (low Cp=-1.5) -> White/Green (0) -> Red (stagnation +1.0)
    const t = Math.max(0, Math.min(1, (val + 1.5) / 2.5));
    if (t < 0.5) {
      const k = t * 2;
      return [Math.round(30 + k * 190), Math.round(90 + k * 140), Math.round(235 - k * 35)];
    }
    const k = (t - 0.5) * 2;
    return [Math.round(220 + k * 30), Math.round(230 - k * 165), Math.round(200 - k * 165)];
  }
  if (mode === "vorticity") {
    // Cyan/Blue (-2.0 CCW) -> Dark slate (0) -> Amber/Red (+2.0 CW)
    const t = Math.max(-1, Math.min(1, val / 2.0));
    if (t < 0) {
      const k = -t;
      return [Math.round(15 + k * 15), Math.round(28 + k * 165), Math.round(45 + k * 210)];
    }
    const k = t;
    return [Math.round(15 + k * 235), Math.round(28 + k * 90), Math.round(45 - k * 20)];
  }
  // Speed magnitude |u|/U_inf: 0.0 -> 1.65 (turbo-like)
  const t = Math.max(0, Math.min(1, val / 1.55));
  if (t < 0.25) return [Math.round(30 + t * 40), Math.round(64 + t * 480), Math.round(220 + t * 120)];
  if (t < 0.55) {
    const k = (t - 0.25) / 0.3;
    return [Math.round(40 - k * 10), Math.round(184 + k * 30), Math.round(250 - k * 150)];
  }
  if (t < 0.8) {
    const k = (t - 0.55) / 0.25;
    return [Math.round(30 + k * 215), Math.round(214 - k * 55), Math.round(100 - k * 85)];
  }
  const k = (t - 0.8) / 0.2;
  return [Math.round(245 - k * 10), Math.round(159 - k * 105), Math.round(15 + k * 25)];
}

function speedToColor(ratio: number): string {
  if (ratio < 0.65) return "#2563eb"; // stagnation blue
  if (ratio < 0.95) return "#06b6d4"; // cyan
  if (ratio < 1.15) return "#22c55e"; // freestream green
  if (ratio < 1.32) return "#f59e0b"; // accelerated amber
  return "#ef4444"; // peak speed red
}

function evalStreamlinePt(
  s: number,
  y0: number,
  z0: number,
  rxE: number,
  ryE: number,
  rzE: number,
  ux: number,
  uy: number,
  sxLat: number,
  syLat: number
): { pt: [number, number, number]; ratio: number } {
  const rNorm = Math.sqrt((s / rxE) ** 2 + (y0 / ryE) ** 2 + ((z0 - rzE * 0.5) / rzE) ** 2);
  const deflect = Math.exp(-Math.max(0, rNorm - 0.52) * 1.65);
  const wake =
    s > 0.12 && Math.abs(y0) < ryE * 1.45
      ? 0.045 * Math.sin(s * 7.5 + y0 * 12) * Math.exp(-(s - 0.12) * 0.8)
      : 0;
  const yDef = y0 + (y0 >= 0 ? 1 : -1) * deflect * ryE * 0.65 + wake;
  const zDef = Math.max(0.02, z0 + deflect * rzE * 0.62);
  const wx = s * ux + yDef * sxLat;
  const wy = s * uy + yDef * syLat;
  const ratio =
    s > -0.75 && s < -0.12 && Math.abs(y0) < ryE * 0.72
      ? Math.max(0.28, 1 - deflect * 0.65)
      : Math.min(1.52, 1 + deflect * 0.52);
  return { pt: [wx, wy, zDef], ratio };
}

export function WindTunnel3DOverlay({
  robotPosM,
  windMps,
  airDensity = 1.225,
  dragCoeff = 0.85,
  liftCoeff = -0.15,
  dimsM = [0.28, 0.22, 0.14],
  cfdField = null,
  cfdMode = "speed",
}: WindTunnel3DOverlayProps) {
  const particlesRef = useRef<THREE.Points | null>(null);
  const phaseRef = useRef<number>(0);

  const windMag = Math.hypot(windMps[0], windMps[1], windMps[2]);
  const effWindX = windMag > 0.2 ? windMps[0] : -6.0;
  const effWindY = windMag > 0.2 ? windMps[1] : 0.0;
  const effSpeed = Math.max(0.5, Math.hypot(effWindX, effWindY));
  const ux = effWindX / effSpeed;
  const uy = effWindY / effSpeed;
  const sxLat = -uy;
  const syLat = ux;

  const [lx, ly, lz] = dimsM;
  const rxE = Math.max(0.14, lx * 0.8);
  const ryE = Math.max(0.12, ly * 0.8);
  const rzE = Math.max(0.09, lz * 0.9);

  const qPa = 0.5 * airDensity * effSpeed * effSpeed;
  const aProj = Math.max(0.01, Math.abs(ux) * ly * lz + Math.abs(uy) * lx * lz);
  const dragN = qPa * dragCoeff * aProj;
  const liftN = qPa * liftCoeff * (lx * ly);

  // Build 18 deflected 3D streamlines (3 heights x 6 lanes)
  const streamlines = useMemo(() => {
    const yLanes = [-1.4, -0.82, -0.28, 0.28, 0.82, 1.4];
    const zLayers = [0.28, 0.72, 1.18];
    const out: Array<{ pts: [number, number, number][]; color: string; y0: number; z0: number }> = [];
    for (const zl of zLayers) {
      for (const yl of yLanes) {
        const y0 = yl * ryE * 1.18;
        const z0 = zl * rzE * 1.2 + 0.03;
        const pts: [number, number, number][] = [];
        let maxRatio = 0.8;
        for (let k = 0; k < 24; k++) {
          const s = -0.95 + (k / 23) * 2.05;
          const res = evalStreamlinePt(s, y0, z0, rxE, ryE, rzE, ux, uy, sxLat, syLat);
          pts.push(res.pt);
          if (res.ratio > maxRatio) maxRatio = res.ratio;
        }
        out.push({ pts, color: speedToColor(maxRatio), y0, z0 });
      }
    }
    return out;
  }, [rxE, ryE, rzE, ux, uy, sxLat, syLat]);

  // Pre-allocate 180 animated airflow particles (10 per streamline)
  const { particlePositions, particleColors } = useMemo(() => {
    const count = streamlines.length * 10;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const c = new THREE.Color();
    streamlines.forEach((sl, si) => {
      c.set(sl.color);
      for (let j = 0; j < 10; j++) {
        const idx = (si * 10 + j) * 3;
        col[idx] = c.r;
        col[idx + 1] = c.g;
        col[idx + 2] = c.b;
      }
    });
    return { particlePositions: pos, particleColors: col };
  }, [streamlines]);

  useFrame((_, delta) => {
    const ptsObj = particlesRef.current;
    if (!ptsObj) return;
    phaseRef.current = (phaseRef.current + Math.min(0.05, delta) * (0.35 + effSpeed * 0.04)) % 1;
    const attr = ptsObj.geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let si = 0; si < streamlines.length; si++) {
      const sl = streamlines[si];
      for (let j = 0; j < 10; j++) {
        const u = (j / 10 + phaseRef.current + si * 0.07) % 1;
        const s = -0.95 + u * 2.05;
        const { pt } = evalStreamlinePt(s, sl.y0, sl.z0, rxE, ryE, rzE, ux, uy, sxLat, syLat);
        const bi = (si * 10 + j) * 3;
        arr[bi] = pt[0];
        arr[bi + 1] = pt[1];
        arr[bi + 2] = pt[2];
      }
    }
    attr.needsUpdate = true;
  });

  const dragArrowLen = Math.min(0.65, Math.max(0.18, dragN * 0.06));
  const liftDir = liftN >= 0 ? 1 : -1;
  const liftLen = Math.min(0.45, Math.max(0.1, Math.abs(liftN) * 0.05));

  // Build real LBM D2Q9 Navier-Stokes CFD slice texture projected on vertical mid-plane
  const cfdTexture = useMemo(() => {
    if (!cfdField) return null;
    const { nx, ny, obstacle_mask } = cfdField;
    const field =
      cfdMode === "pressure"
        ? cfdField.pressure_cp
        : cfdMode === "vorticity"
        ? cfdField.vorticity_field
        : cfdField.speed_field;
    const rgba = new Uint8Array(nx * ny * 4);
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const idx = (y * nx + x) * 4;
        if (obstacle_mask[y]?.[x] === 1) {
          rgba[idx] = 20;
          rgba[idx + 1] = 25;
          rgba[idx + 2] = 35;
          rgba[idx + 3] = 230;
        } else {
          const [r, g, b] = cfdValueToRgb(field[y]?.[x] ?? 0, cfdMode);
          rgba[idx] = r;
          rgba[idx + 1] = g;
          rgba[idx + 2] = b;
          rgba[idx + 3] = 138;
        }
      }
    }
    const tex = new THREE.DataTexture(rgba as unknown as BufferSource, nx, ny, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }, [cfdField, cfdMode]);

  const windYaw = Math.atan2(uy, ux);

  return (
    <group position={[robotPosM[0], robotPosM[1], 0]}>
      {/* Live LBM D2Q9 Navier-Stokes Vertical Slice Plane */}
      {cfdTexture && (
        <mesh position={[0, 0, rzE * 1.15]} rotation={[Math.PI / 2, windYaw, 0]}>
          <planeGeometry args={[1.95, 0.72]} />
          <meshBasicMaterial map={cfdTexture} transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Deflected 3D Potential-Flow Streamlines */}
      {streamlines.map((sl, i) => (
        <Line key={i} points={sl.pts} color={sl.color} lineWidth={1.15} transparent opacity={0.42} />
      ))}

      {/* 180 Animated Luminous Airflow Particles */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" array={particlePositions} count={particlePositions.length / 3} itemSize={3} />
          <bufferAttribute attach="attributes-color" array={particleColors} count={particleColors.length / 3} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial vertexColors size={0.032} sizeAttenuation transparent opacity={0.92} />
      </points>

      {/* Drag Force 3D Vector Arrow */}
      <Line
        points={[[0, 0, rzE + 0.08], [ux * dragArrowLen, uy * dragArrowLen, rzE + 0.08]]}
        color="#f97316"
        lineWidth={3.2}
      />
      <mesh
        position={[ux * dragArrowLen, uy * dragArrowLen, rzE + 0.08]}
        rotation={[0, 0, Math.atan2(uy, ux) - Math.PI / 2]}
      >
        <coneGeometry args={[0.028, 0.075, 12]} />
        <meshBasicMaterial color="#fb923c" />
      </mesh>

      {/* Lift / Downforce Vertical Vector */}
      <Line
        points={[[0, 0, rzE + 0.08], [0, 0, Math.max(0.05, rzE + 0.08 + liftDir * liftLen)]]}
        color={liftN >= 0 ? "#22d3ee" : "#a78bfa"}
        lineWidth={2.6}
      />

      {/* Floating Aerodynamic Telemetry Badge */}
      <Html position={[0, 0, rzE + 0.36]} center style={{ pointerEvents: "none" }}>
        <div
          style={{
            fontSize: 9.5,
            fontWeight: 700,
            padding: "2px 7px",
            borderRadius: 5,
            background: "rgba(9, 15, 29, 0.88)",
            border: "1px solid #06b6d4",
            color: "#e0f2fe",
            whiteSpace: "nowrap",
            fontFamily: "monospace",
          }}
        >
          CFD {effSpeed.toFixed(1)} m/s | q={qPa.toFixed(1)} Pa | F_D={dragN.toFixed(2)} N
        </div>
      </Html>
    </group>
  );
}
