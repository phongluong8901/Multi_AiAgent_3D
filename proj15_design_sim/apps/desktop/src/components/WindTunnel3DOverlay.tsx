import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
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
  solver_backend?: string;
  solve_time_ms?: number;
  speed_field: number[][];
  pressure_cp: number[][];
  vorticity_field: number[][];
  obstacle_mask: number[][];
}

export type CfdFieldMode = "speed" | "pressure" | "vorticity";
export type CfdCutPlane = "vertical_xz" | "horizontal_xy";

interface WindTunnel3DOverlayProps {
  robotPosMm?: [number, number, number];
  followTargetRef?: React.MutableRefObject<THREE.Vector3 | null>;
  windMps: [number, number, number];
  airDensity?: number;
  dragCoeff?: number;
  liftCoeff?: number;
  dimsM?: [number, number, number];
  robotCenterZ_m?: number;
  cfdField?: LbmCfdFieldData | null;
  cfdMode?: CfdFieldMode;
  showCutPlot?: boolean;
  cutPlane?: CfdCutPlane;
}

export function cfdValueToRgb(val: number, mode: CfdFieldMode): [number, number, number] {
  if (mode === "pressure") {
    const t = Math.max(0, Math.min(1, (val + 1.5) / 2.5));
    if (t < 0.5) {
      const k = t * 2;
      return [Math.round(32 + k * 185), Math.round(98 + k * 138), Math.round(235 - k * 34)];
    }
    const k = (t - 0.5) * 2;
    return [Math.round(217 + k * 32), Math.round(236 - k * 165), Math.round(201 - k * 165)];
  }
  if (mode === "vorticity") {
    const t = Math.max(-1, Math.min(1, val / 2.0));
    if (t < 0) {
      const k = -t;
      return [Math.round(14 + k * 14), Math.round(28 + k * 168), Math.round(48 + k * 204)];
    }
    const k = t;
    return [Math.round(14 + k * 234), Math.round(28 + k * 90), Math.round(48 - k * 24)];
  }
  // Ansys Fluent / ParaView smooth velocity spectrum (|u|/U_inf: 0.0 -> 1.55)
  const t = Math.max(0, Math.min(1, val / 1.55));
  if (t < 0.25) return [Math.round(28 + t * 40), Math.round(70 + t * 460), Math.round(220 + t * 110)];
  if (t < 0.55) {
    const k = (t - 0.25) / 0.3;
    return [Math.round(38 - k * 8), Math.round(185 + k * 30), Math.round(248 - k * 144)];
  }
  if (t < 0.8) {
    const k = (t - 0.55) / 0.25;
    return [Math.round(30 + k * 214), Math.round(215 - k * 55), Math.round(104 - k * 86)];
  }
  const k = (t - 0.8) / 0.2;
  return [Math.round(244 - k * 12), Math.round(160 - k * 106), Math.round(18 + k * 24)];
}

/** Evaluate a single point along a tight robot-hugging 3D potential-flow streamline (+X = wind). */
function evalTightStreamPt(
  s: number,
  y0: number,
  z0: number,
  centerZ: number,
  rxE: number,
  ryE: number,
  rzE: number
): { pt: THREE.Vector3; ratio: number } {
  const dz0 = z0 - centerZ;
  const rNorm = Math.sqrt((s / rxE) ** 2 + (y0 / ryE) ** 2 + (dz0 / rzE) ** 2);
  const deflect = Math.exp(-Math.max(0, rNorm - 0.45) * 1.8);
  const wake =
    s > rxE * 0.5 && Math.abs(y0) < ryE * 1.2
      ? 0.014 * Math.sin((s - rxE * 0.5) * 14.0 + y0 * 18.0) * Math.exp(-(s - rxE * 0.5) * 1.4)
      : 0;
  const ySign = y0 >= 0 ? 1 : -1;
  const yDef = y0 + (Math.abs(y0) < 0.004 ? 0 : ySign * deflect * ryE * 0.46) + wake;
  const zDef = Math.max(0.012, z0 + deflect * rzE * (dz0 >= -rzE * 0.15 ? 0.55 : 0.18));

  let ratio: number;
  if (s < -rxE * 0.2 && s > -rxE * 1.4 && Math.abs(y0) < ryE * 0.72 && Math.abs(dz0) < rzE * 0.82) {
    ratio = Math.max(0.24, 1.0 - deflect * 0.7);
  } else {
    ratio = Math.min(1.5, 1.0 + deflect * 0.48);
  }
  return { pt: new THREE.Vector3(s, yDef, zDef), ratio };
}

/** Merge multiple vertex-colored TubeGeometries into a single draw call and dispose intermediates. */
function mergeColoredTubeGeometries(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geoms) {
    totalVerts += g.getAttribute("position").count;
    totalIdx += g.index ? g.index.count : g.getAttribute("position").count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const col = new Float32Array(totalVerts * 3);
  const idx = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (const g of geoms) {
    const gp = g.getAttribute("position") as THREE.BufferAttribute;
    const gn = g.getAttribute("normal") as THREE.BufferAttribute;
    const gc = g.getAttribute("color") as THREE.BufferAttribute;
    pos.set(gp.array as Float32Array, vOff * 3);
    norm.set(gn.array as Float32Array, vOff * 3);
    col.set(gc.array as Float32Array, vOff * 3);
    if (g.index) {
      const gi = g.index.array;
      for (let k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
      iOff += gi.length;
    } else {
      for (let k = 0; k < gp.count; k++) idx[iOff + k] = vOff + k;
      iOff += gp.count;
    }
    vOff += gp.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(col, 3));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

const SLUGS_PER_TUBE = 4;
const UP_Y = new THREE.Vector3(0, 1, 0);

/**
 * Compact, Engineering-Grade 3D CFD Streamtube & Isoline Cut-Plot Overlay
 * styled after SolidWorks Flow Simulation, Ansys Fluent & SimScale.
 */
export function WindTunnel3DOverlay({
  robotPosMm = [0, 0, 0],
  followTargetRef,
  windMps,
  airDensity = 1.225,
  dragCoeff = 0.85,
  liftCoeff = -0.15,
  dimsM = [0.24, 0.18, 0.14],
  robotCenterZ_m = 0.085,
  cfdField = null,
  cfdMode = "speed",
  showCutPlot = false,
  cutPlane = "vertical_xz",
}: WindTunnel3DOverlayProps) {
  const rootGroupRef = useRef<THREE.Group | null>(null);
  const slugsRef = useRef<THREE.InstancedMesh | null>(null);
  const phaseRef = useRef<number>(0);

  const windMag = Math.hypot(windMps[0], windMps[1], windMps[2]);
  const effWindX = windMag > 0.2 ? windMps[0] : -6.0;
  const effWindY = windMag > 0.2 ? windMps[1] : 0.0;
  const effSpeed = Math.max(0.5, Math.hypot(effWindX, effWindY));
  const ux = effWindX / effSpeed;
  const uy = effWindY / effSpeed;
  const windYaw = Math.atan2(uy, ux);

  // Tightly proportional seeding domain hugging the robot (2.3x length, never huge!)
  const lx = Math.max(0.12, Math.min(0.55, dimsM[0]));
  const ly = Math.max(0.12, Math.min(0.55, dimsM[1]));
  const lz = Math.max(0.10, Math.min(0.45, dimsM[2]));
  const rxE = lx * 0.62;
  const ryE = ly * 0.62;
  const rzE = lz * 0.64;
  const centerZ = Math.max(rzE * 0.6, Math.min(0.32, robotCenterZ_m));

  const xStart = -0.85 * lx;
  const xEnd = 1.45 * lx;
  const tunnelLen = xEnd - xStart; // 2.3 * lx
  const tunnelH = Math.max(0.18, lz * 1.55);
  const tunnelW = Math.max(0.22, ly * 1.75);
  const cutCenterX = 0.5 * (xStart + xEnd);
  const cutCenterZ = tunnelH * 0.5 + 0.004;

  const tubeRadius = Math.max(0.0013, Math.min(0.003, lz * 0.013));
  const qPa = 0.5 * airDensity * effSpeed * effSpeed;
  const aProj = Math.max(0.008, Math.abs(ux) * ly * lz + Math.abs(uy) * lx * lz);
  const dragN = qPa * dragCoeff * aProj;
  const liftN = qPa * liftCoeff * (lx * ly);

  // Build 20 smooth PBR 3D Streamtubes (4 height layers x 5 lateral lanes) merged into 1 draw call
  const { curves, ratiosByCurve, mergedTubeGeom } = useMemo(() => {
    const yLanes = [-0.72, -0.36, 0.0, 0.36, 0.72];
    const zFracs = [0.22, 0.52, 0.82, 1.12];
    const curveList: THREE.CatmullRomCurve3[] = [];
    const ratioList: number[][] = [];
    const subGeoms: THREE.BufferGeometry[] = [];
    const tubularSegs = 28;
    const radialSegs = 6;
    const tmpCol = new THREE.Color();

    for (const zf of zFracs) {
      for (const yf of yLanes) {
        const y0 = yf * ly;
        const z0 = Math.max(0.016, zf * lz);
        const pts: THREE.Vector3[] = [];
        const ratios: number[] = [];
        for (let k = 0; k < 14; k++) {
          const s = xStart + (k / 13) * (xEnd - xStart);
          const res = evalTightStreamPt(s, y0, z0, centerZ, rxE, ryE, rzE);
          pts.push(res.pt);
          ratios.push(res.ratio);
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        curveList.push(curve);
        ratioList.push(ratios);

        const tg = new THREE.TubeGeometry(curve, tubularSegs, tubeRadius, radialSegs, false);
        const count = tg.getAttribute("position").count;
        const colors = new Float32Array(count * 3);
        const ringStride = radialSegs + 1;
        for (let i = 0; i <= tubularSegs; i++) {
          const u = i / tubularSegs;
          const rIdx = Math.min(ratios.length - 1, Math.floor(u * (ratios.length - 1)));
          const [r, g, b] = cfdValueToRgb(ratios[rIdx], "speed");
          tmpCol.setRGB(r / 255, g / 255, b / 255);
          for (let j = 0; j < ringStride; j++) {
            const vi = (i * ringStride + j) * 3;
            if (vi + 2 < colors.length) {
              colors[vi] = tmpCol.r;
              colors[vi + 1] = tmpCol.g;
              colors[vi + 2] = tmpCol.b;
            }
          }
        }
        tg.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        subGeoms.push(tg);
      }
    }

    return {
      curves: curveList,
      ratiosByCurve: ratioList,
      mergedTubeGeom: mergeColoredTubeGeometries(subGeoms),
    };
  }, [xStart, xEnd, lx, ly, lz, centerZ, rxE, ryE, rzE, tubeRadius]);

  useEffect(() => {
    return () => {
      mergedTubeGeom.dispose();
    };
  }, [mergedTubeGeom]);

  // Isoline-Contour Cut Plot Texture (Ansys Fluent / SolidWorks Flow style, transparent inside obstacle)
  const cfdTexture = useMemo(() => {
    if (!cfdField || !showCutPlot) return null;
    const { nx, ny, obstacle_mask } = cfdField;
    const field =
      cfdMode === "pressure"
        ? cfdField.pressure_cp
        : cfdMode === "vorticity"
        ? cfdField.vorticity_field
        : cfdField.speed_field;
    const rgba = new Uint8Array(nx * ny * 4);
    for (let y = 0; y < ny; y++) {
      const fy = Math.min(1.0, y / (ny * 0.14), (ny - 1 - y) / (ny * 0.18));
      for (let x = 0; x < nx; x++) {
        const idx = (y * nx + x) * 4;
        if (obstacle_mask[y]?.[x] === 1) {
          rgba[idx + 3] = 0;
          continue;
        }
        const fx = Math.min(1.0, x / (nx * 0.1), (nx - 1 - x) / (nx * 0.14));
        const val = field[y]?.[x] ?? 0;
        let [r, g, b] = cfdValueToRgb(val, cfdMode);
        // Subtle crisp isoline contour bands (6 levels) like SolidWorks Flow Simulation
        const scaled = val * (cfdMode === "speed" ? 5.0 : 4.0);
        const frac = Math.abs(scaled - Math.round(scaled));
        const isContour = frac < 0.045;
        if (isContour) {
          r = Math.min(255, Math.round(r * 0.55 + 115));
          g = Math.min(255, Math.round(g * 0.55 + 115));
          b = Math.min(255, Math.round(b * 0.55 + 115));
        }
        const baseAlpha = isContour ? 155 : 92;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = Math.round(fx * fy * baseAlpha);
      }
    }
    const tex = new THREE.DataTexture(rgba as unknown as BufferSource, nx, ny, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }, [cfdField, cfdMode, showCutPlot]);

  useEffect(() => {
    return () => {
      cfdTexture?.dispose();
    };
  }, [cfdTexture]);

  // 80 slender glowing capsule tracer slugs gliding inside the streamtubes at 60 FPS
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tangent = useMemo(() => new THREE.Vector3(), []);
  const posTmp = useMemo(() => new THREE.Vector3(), []);
  const instCol = useMemo(() => new THREE.Color(), []);
  const slugCount = curves.length * SLUGS_PER_TUBE;
  const slugRadius = tubeRadius * 1.42;
  const slugLen = Math.max(0.014, lx * 0.055);

  useFrame((_, delta) => {
    if (rootGroupRef.current) {
      if (followTargetRef?.current) {
        rootGroupRef.current.position.set(followTargetRef.current.x, followTargetRef.current.y, 0);
      } else {
        rootGroupRef.current.position.set(robotPosMm[0], robotPosMm[1], 0);
      }
    }

    const im = slugsRef.current;
    if (!im) return;
    phaseRef.current = (phaseRef.current + Math.min(0.05, delta) * (0.28 + effSpeed * 0.025)) % 1;
    let idx = 0;
    for (let ci = 0; ci < curves.length; ci++) {
      const curve = curves[ci];
      const ratios = ratiosByCurve[ci];
      for (let j = 0; j < SLUGS_PER_TUBE; j++) {
        const u = (j / SLUGS_PER_TUBE + phaseRef.current + ci * 0.063) % 1;
        curve.getPoint(u, posTmp);
        curve.getTangent(u, tangent);
        dummy.position.copy(posTmp);
        dummy.quaternion.setFromUnitVectors(UP_Y, tangent.normalize());
        const fade = 0.65 + 0.45 * Math.sin(u * Math.PI);
        dummy.scale.set(fade, fade, fade);
        dummy.updateMatrix();
        im.setMatrixAt(idx, dummy.matrix);
        const rIdx = Math.min(ratios.length - 1, Math.floor(u * (ratios.length - 1)));
        const [r, g, b] = cfdValueToRgb(ratios[rIdx], "speed");
        instCol.setRGB(Math.min(1, r / 255 + 0.18), Math.min(1, g / 255 + 0.18), Math.min(1, b / 255 + 0.18));
        im.setColorAt(idx, instCol);
        idx++;
      }
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  });

  // Compact, slender drag force indicator (only visible when wind produces real drag force > 0.05 N)
  const dragArrowLen = Math.min(lx * 0.65, Math.max(0.04, dragN * 0.025));
  const liftDir = liftN >= 0 ? 1 : -1;
  const liftLen = Math.min(lz * 0.45, Math.max(0.025, Math.abs(liftN) * 0.02));
  const forceZ = centerZ + rzE * 0.9;

  return (
    <group ref={rootGroupRef} position={[robotPosMm[0], robotPosMm[1], 0]}>
      <group scale={[1000, 1000, 1000]} rotation={[0, 0, windYaw]}>
        {/* Compact Isoline Cut Plot (Vertical XZ or Horizontal XY) */}
        {showCutPlot && cfdTexture && (
          cutPlane === "horizontal_xy" ? (
            <mesh position={[cutCenterX, 0, Math.max(0.02, centerZ * 0.72)]} rotation={[0, 0, 0]}>
              <planeGeometry args={[tunnelLen, tunnelW]} />
              <meshBasicMaterial map={cfdTexture} transparent depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          ) : (
            <mesh position={[cutCenterX, 0, cutCenterZ]} rotation={[Math.PI / 2, 0, 0]}>
              <planeGeometry args={[tunnelLen, tunnelH]} />
              <meshBasicMaterial map={cfdTexture} transparent depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          )
        )}

        {/* 20 Sleek Shaded 3D PBR Streamtubes */}
        <mesh geometry={mergedTubeGeom}>
          <meshStandardMaterial
            vertexColors
            roughness={0.34}
            metalness={0.08}
            transparent
            opacity={0.68}
            depthWrite={false}
          />
        </mesh>

        {/* 80 Luminous Flow Tracer Slugs */}
        <instancedMesh ref={slugsRef} args={[undefined, undefined, slugCount]}>
          <capsuleGeometry args={[slugRadius, slugLen, 4, 8]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.95} />
        </instancedMesh>

        {/* Subtle Net Drag & Lift Vectors */}
        {dragN > 0.05 && (
          <>
            <Line points={[[0, 0, forceZ], [dragArrowLen, 0, forceZ]]} color="#fb923c" lineWidth={2.0} />
            <mesh position={[dragArrowLen, 0, forceZ]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[0.0045, 0.012, 10]} />
              <meshBasicMaterial color="#fb923c" />
            </mesh>
          </>
        )}
        {Math.abs(liftN) > 0.05 && (
          <Line
            points={[[0, 0, forceZ], [0, 0, Math.max(0.02, forceZ + liftDir * liftLen)]]}
            color={liftN >= 0 ? "#22d3ee" : "#a78bfa"}
            lineWidth={1.8}
          />
        )}
      </group>
    </group>
  );
}
