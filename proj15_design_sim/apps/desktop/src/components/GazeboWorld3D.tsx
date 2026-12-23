import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { Grid, Html, Line, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { StudioEnvironment } from "./StudioEnvironment";
import type {
  DynamicActor,
  LiveSimState,
  WorldObstacle,
} from "../utils/liveGazeboEngine";

export type InteractionTool = "orbit" | "nav_goal" | "pose_estimate" | "spawn" | "waypoint";
export type CameraMode = "orbit" | "chase" | "fpv";

export interface RvizDisplaysConfig {
  map: boolean;
  costmap: boolean;
  laserScan: boolean;
  laserFan: boolean;
  depthCloud: boolean;
  tf: boolean;
  globalPlan: boolean;
  localPlan: boolean;
  trails: boolean;
  actors: boolean;
  depthCone: boolean;
}

export interface SlamEvalReplayData {
  policyName: string;
  path: [number, number][];
  activePose?: [number, number, number] | null;
}

interface GazeboWorld3DProps {
  simRef: React.MutableRefObject<LiveSimState>;
  tickVersion: number;
  displays: RvizDisplaysConfig;
  tool: InteractionTool;
  cameraMode: CameraMode;
  evalReplay?: SlamEvalReplayData | null;
  onFloorClick: (x: number, y: number) => void;
}

function TfTriad({ pos, yaw = 0, label, scale = 0.35 }: { pos: [number, number, number]; yaw?: number; label: string; scale?: number }) {
  return (
    <group position={pos} rotation={[0, 0, yaw]}>
      <Line points={[[0, 0, 0], [scale, 0, 0]]} color="#ef4444" lineWidth={2.2} />
      <Line points={[[0, 0, 0], [0, scale, 0]]} color="#22c55e" lineWidth={2.2} />
      <Line points={[[0, 0, 0], [0, 0, scale]]} color="#3b82f6" lineWidth={2.2} />
      <Html position={[0, 0, scale + 0.08]} center style={{ pointerEvents: "none" }}>
        <div style={{ fontSize: 9, fontWeight: 700, padding: "1px 4px", borderRadius: 3, background: "rgba(9,15,29,0.85)", color: "#e2e8f0", border: "1px solid #475569", whiteSpace: "nowrap" }}>
          {label}
        </div>
      </Html>
    </group>
  );
}

/** Realistic Industrial Gazebo Props (3-Tier Pallet Racks, Crates, Walls, Pillars, Charging Dock) */
function ObstacleProp({ obs }: { obs: WorldObstacle }) {
  const cx = obs.x + obs.w * 0.5;
  const cy = obs.y + obs.h * 0.5;

  if (obs.kind === "rack") {
    const levels = [0.15, 0.92, 1.68];
    const postR = 0.04;
    return (
      <group position={[cx, cy, 0]}>
        {/* 4 Dark Steel Uprights */}
        {[
          [-obs.w * 0.46, -obs.h * 0.46],
          [obs.w * 0.46, -obs.h * 0.46],
          [-obs.w * 0.46, obs.h * 0.46],
          [obs.w * 0.46, obs.h * 0.46],
        ].map(([px, py], i) => (
          <mesh key={i} position={[px, py, obs.heightM * 0.5]} castShadow receiveShadow>
            <boxGeometry args={[postR * 2, postR * 2, obs.heightM]} />
            <meshStandardMaterial color="#1e3a5f" metalness={0.65} roughness={0.35} />
          </mesh>
        ))}
        {/* Orange Industrial Crossbeams & Stacked Cardboard Pallets */}
        {levels.map((lz, li) => (
          <group key={li} position={[0, 0, lz]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[obs.w, obs.h, 0.07]} />
              <meshStandardMaterial color="#ea580c" metalness={0.45} roughness={0.4} />
            </mesh>
            {li < 2 && (
              <>
                <mesh position={[0, -obs.h * 0.24, 0.34]} castShadow receiveShadow>
                  <boxGeometry args={[obs.w * 0.78, obs.h * 0.36, 0.58]} />
                  <meshStandardMaterial color="#b4834e" roughness={0.85} />
                </mesh>
                <mesh position={[0, obs.h * 0.24, 0.3]} castShadow receiveShadow>
                  <boxGeometry args={[obs.w * 0.76, obs.h * 0.34, 0.5]} />
                  <meshStandardMaterial color="#a47141" roughness={0.86} />
                </mesh>
              </>
            )}
          </group>
        ))}
      </group>
    );
  }

  if (obs.kind === "crate") {
    return (
      <group position={[cx, cy, 0]}>
        {/* Wooden pallet base */}
        <mesh position={[0, 0, 0.06]} castShadow receiveShadow>
          <boxGeometry args={[obs.w, obs.h, 0.12]} />
          <meshStandardMaterial color="#8c6239" roughness={0.9} />
        </mesh>
        {/* Cardboard cargo box */}
        <mesh position={[0, 0, 0.12 + (obs.heightM - 0.12) * 0.5]} castShadow receiveShadow>
          <boxGeometry args={[obs.w * 0.9, obs.h * 0.9, Math.max(0.25, obs.heightM - 0.12)]} />
          <meshStandardMaterial color="#c4945e" roughness={0.82} />
        </mesh>
        {/* Packing tape stripe */}
        <mesh position={[0, 0, obs.heightM + 0.005]}>
          <boxGeometry args={[obs.w * 0.9, 0.09, 0.01]} />
          <meshStandardMaterial color="#78350f" roughness={0.6} />
        </mesh>
      </group>
    );
  }

  if (obs.kind === "dock") {
    return (
      <group position={[cx, cy, 0]}>
        <mesh position={[0, 0, obs.heightM * 0.5]} castShadow receiveShadow>
          <boxGeometry args={[obs.w, obs.h, obs.heightM]} />
          <meshStandardMaterial color="#1f2937" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[obs.w * 0.51, 0, obs.heightM * 0.6]}>
          <boxGeometry args={[0.04, obs.h * 0.72, 0.1]} />
          <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={1.4} />
        </mesh>
      </group>
    );
  }

  if (obs.kind === "pillar") {
    return (
      <group position={[cx, cy, 0]}>
        <mesh position={[0, 0, obs.heightM * 0.5]} castShadow receiveShadow>
          <boxGeometry args={[obs.w, obs.h, obs.heightM]} />
          <meshStandardMaterial color="#475569" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0, 0.3]}>
          <boxGeometry args={[obs.w + 0.02, obs.h + 0.02, 0.6]} />
          <meshStandardMaterial color="#eab308" roughness={0.55} />
        </mesh>
      </group>
    );
  }

  // Architectural wall with yellow safety baseboard
  return (
    <group position={[cx, cy, 0]}>
      <mesh position={[0, 0, obs.heightM * 0.5]} castShadow receiveShadow>
        <boxGeometry args={[obs.w, obs.h, obs.heightM]} />
        <meshStandardMaterial color="#64748b" roughness={0.82} />
      </mesh>
      <mesh position={[0, 0, 0.09]}>
        <boxGeometry args={[obs.w + 0.02, obs.h + 0.02, 0.18]} />
        <meshStandardMaterial color="#ca8a04" roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Articulated Moving Actor (Warehouse Worker or Industrial Forklift AGV) */
function ActorMesh({ actor }: { actor: DynamicActor }) {
  if (actor.kind === "agv") {
    return (
      <group position={[actor.x, actor.y, 0]} rotation={[0, 0, actor.yaw]}>
        <mesh position={[0, 0, 0.2]} castShadow receiveShadow>
          <boxGeometry args={[0.72, 0.52, 0.28]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.35} roughness={0.35} />
        </mesh>
        <mesh position={[0.42, 0, 0.11]}>
          <boxGeometry args={[0.3, 0.38, 0.05]} />
          <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[-0.22, 0, 0.48]}>
          <cylinderGeometry args={[0.04, 0.04, 0.28, 12]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh position={[-0.22, 0, 0.64]}>
          <sphereGeometry args={[0.06, 12, 12]} />
          <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={1.5} />
        </mesh>
        {/* Floor safety ring */}
        <mesh position={[0, 0, 0.015]}>
          <ringGeometry args={[actor.radiusM + 0.06, actor.radiusM + 0.11, 28]} />
          <meshBasicMaterial color="#f59e0b" side={THREE.DoubleSide} transparent opacity={0.65} />
        </mesh>
      </group>
    );
  }

  // Stylized worker with safety vest & helmet
  return (
    <group position={[actor.x, actor.y, 0]} rotation={[0, 0, actor.yaw]}>
      {/* Legs */}
      <mesh position={[0, 0.09, 0.42]} castShadow>
        <cylinderGeometry args={[0.065, 0.055, 0.84, 12]} />
        <meshStandardMaterial color="#1e293b" roughness={0.85} />
      </mesh>
      <mesh position={[0, -0.09, 0.42]} castShadow>
        <cylinderGeometry args={[0.065, 0.055, 0.84, 12]} />
        <meshStandardMaterial color="#1e293b" roughness={0.85} />
      </mesh>
      {/* Torso (hi-vis vest) */}
      <mesh position={[0, 0, 1.08]} castShadow>
        <cylinderGeometry args={[0.16, 0.14, 0.56, 16]} />
        <meshStandardMaterial color="#f97316" roughness={0.6} />
      </mesh>
      {/* Head + Helmet */}
      <mesh position={[0, 0, 1.52]} castShadow>
        <sphereGeometry args={[0.125, 16, 16]} />
        <meshStandardMaterial color="#e5b899" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0, 1.58]}>
        <sphereGeometry args={[0.135, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        <meshStandardMaterial color="#facc15" roughness={0.35} />
      </mesh>
      {/* Safety Halo on floor */}
      <mesh position={[0, 0, 0.015]}>
        <ringGeometry args={[actor.radiusM + 0.05, actor.radiusM + 0.1, 28]} />
        <meshBasicMaterial color="#fb923c" side={THREE.DoubleSide} transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

/** Live WebGL Scene reading directly from simRef inside useFrame for silky 60 FPS */
function LiveGazeboScene({
  simRef,
  tickVersion,
  displays,
  tool,
  cameraMode,
  evalReplay = null,
  onFloorClick,
}: GazeboWorld3DProps) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const robotRef = useRef<THREE.Group | null>(null);
  const lidarSpinRef = useRef<THREE.Mesh | null>(null);
  const scanGeoRef = useRef<THREE.BufferGeometry | null>(null);
  const depthGeoRef = useRef<THREE.BufferGeometry | null>(null);

  const s = simRef.current;

  // Live OccupancyGrid + Costmap2D Texture
  const mapTexture = useMemo(() => {
    const tex = new THREE.DataTexture(s.mapRgba as unknown as BufferSource, s.gridW, s.gridH, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }, [s.gridW, s.gridH, s.mapRgba]);

  useEffect(() => {
    mapTexture.needsUpdate = true;
  }, [mapTexture, tickVersion]);

  useEffect(() => {
    return () => {
      mapTexture.dispose();
    };
  }, [mapTexture]);

  // Smooth camera tracking for Chase / FPV modes + live spinning LiDAR & PointClouds
  const smoothTarget = useRef(new THREE.Vector3(s.truePose[0], s.truePose[1], 0.2));
  useFrame((state, delta) => {
    const st = simRef.current;
    const [rx, ry, rth] = st.truePose;

    if (robotRef.current) {
      robotRef.current.position.set(rx, ry, 0.08);
      robotRef.current.rotation.set(0, 0, rth);
    }
    if (lidarSpinRef.current) {
      lidarSpinRef.current.rotation.z += delta * 12;
    }
    if (scanGeoRef.current) {
      const attr = scanGeoRef.current.getAttribute("position") as THREE.BufferAttribute;
      if (attr) {
        (attr.array as Float32Array).set(st.scanPoints3D);
        attr.needsUpdate = true;
      }
    }
    if (depthGeoRef.current) {
      const pAttr = depthGeoRef.current.getAttribute("position") as THREE.BufferAttribute;
      const cAttr = depthGeoRef.current.getAttribute("color") as THREE.BufferAttribute;
      if (pAttr && cAttr) {
        (pAttr.array as Float32Array).set(st.depthPoints3D);
        (cAttr.array as Float32Array).set(st.depthColors3D);
        pAttr.needsUpdate = true;
        cAttr.needsUpdate = true;
      }
    }

    if (cameraMode === "chase") {
      const backX = rx - Math.cos(rth) * 3.1;
      const backY = ry - Math.sin(rth) * 3.1;
      camera.position.lerp(new THREE.Vector3(backX, backY, 2.35), 0.12);
      smoothTarget.current.lerp(new THREE.Vector3(rx + Math.cos(rth) * 0.8, ry + Math.sin(rth) * 0.8, 0.3), 0.16);
      camera.lookAt(smoothTarget.current);
      if (controlsRef.current) controlsRef.current.target.copy(smoothTarget.current);
    } else if (cameraMode === "fpv") {
      const camX = rx + Math.cos(rth) * 0.2;
      const camY = ry + Math.sin(rth) * 0.2;
      camera.position.set(camX, camY, 0.28);
      camera.up.set(0, 0, 1);
      camera.lookAt(rx + Math.cos(rth) * 3.0, ry + Math.sin(rth) * 3.0, 0.22);
    }
    void state;
  });

  const wallH = 1.4;
  const wallT = 0.12;
  const [rx, ry, rth] = s.truePose;

  // Laser sweep fan rays (every 6th ray for clean look)
  const fanSegs = useMemo(() => {
    const arr: number[] = [];
    if (!displays.laserFan) return arr;
    for (let i = 0; i < s.numRays; i += 6) {
      const bi = i * 3;
      arr.push(rx, ry, 0.28, s.scanPoints3D[bi], s.scanPoints3D[bi + 1], 0.28);
    }
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickVersion, displays.laserFan, rx, ry]);

  const handleFloorPointerDown = (e: ThreeEvent<MouseEvent>) => {
    if (tool === "orbit" || e.button !== 0) return;
    e.stopPropagation();
    const x = Math.max(0.3, Math.min(s.widthM - 0.3, e.point.x));
    const y = Math.max(0.3, Math.min(s.heightM - 0.3, e.point.y));
    onFloorClick(x, y);
  };

  return (
    <>
      <StudioEnvironment isLightBg={false} shadowExtent={Math.max(s.widthM, s.heightM) * 1.4} shadowMapSize={1024} />

      {/* Industrial Concrete Floor (clickable for 2D Nav Goal / Pose / Spawn) */}
      <mesh
        position={[s.widthM * 0.5, s.heightM * 0.5, -0.01]}
        receiveShadow
        onClick={handleFloorPointerDown}
      >
        <planeGeometry args={[s.widthM, s.heightM]} />
        <meshStandardMaterial color="#1f2937" roughness={0.86} metalness={0.08} />
      </mesh>
      <group position={[s.widthM * 0.5, s.heightM * 0.5, 0.002]} rotation={[Math.PI / 2, 0, 0]}>
        <Grid args={[s.widthM, s.heightM]} cellSize={0.5} sectionSize={1.0} cellColor="#334155" sectionColor="#475569" fadeDistance={40} />
      </group>

      {/* Live SLAM Occupancy Grid + Costmap2D Floor Texture (/map & /global_costmap) */}
      {displays.map && (
        <mesh position={[s.widthM * 0.5, s.heightM * 0.5, 0.012]} raycast={() => null}>
          <planeGeometry args={[s.widthM, s.heightM]} />
          <meshBasicMaterial map={mapTexture} transparent opacity={0.88} depthWrite={false} />
        </mesh>
      )}

      {/* Perimeter Walls */}
      <mesh position={[s.widthM * 0.5, -wallT * 0.5, wallH * 0.5]} castShadow receiveShadow>
        <boxGeometry args={[s.widthM + wallT * 2, wallT, wallH]} />
        <meshStandardMaterial color="#334155" roughness={0.78} />
      </mesh>
      <mesh position={[s.widthM * 0.5, s.heightM + wallT * 0.5, wallH * 0.5]} castShadow receiveShadow>
        <boxGeometry args={[s.widthM + wallT * 2, wallT, wallH]} />
        <meshStandardMaterial color="#334155" roughness={0.78} />
      </mesh>
      <mesh position={[-wallT * 0.5, s.heightM * 0.5, wallH * 0.5]} castShadow receiveShadow>
        <boxGeometry args={[wallT, s.heightM, wallH]} />
        <meshStandardMaterial color="#334155" roughness={0.78} />
      </mesh>
      <mesh position={[s.widthM + wallT * 0.5, s.heightM * 0.5, wallH * 0.5]} castShadow receiveShadow>
        <boxGeometry args={[wallT, s.heightM, wallH]} />
        <meshStandardMaterial color="#334155" roughness={0.78} />
      </mesh>

      {/* Industrial Gazebo World Props */}
      {s.obstacles.map((obs) => (
        <ObstacleProp key={obs.id} obs={obs} />
      ))}

      {/* Dynamic Moving Actors */}
      {displays.actors && s.actors.map((act) => <ActorMesh key={act.id} actor={act} />)}

      {/* RViz2 Global Plan (/plan) + Glowing 2D Nav Goal Arrow */}
      {displays.globalPlan && s.globalPath.length >= 2 && (
        <Line
          points={s.globalPath.map(([px, py]) => [px, py, 0.06] as [number, number, number])}
          color="#22c55e"
          lineWidth={2.8}
        />
      )}
      {displays.globalPlan && s.goal && (
        <group position={[s.goal[0], s.goal[1], 0.04]}>
          <mesh rotation={[0, 0, 0]}>
            <ringGeometry args={[0.18, 0.28, 28]} />
            <meshBasicMaterial color={s.goalReached ? "#38bdf8" : "#22c55e"} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0, 0.25]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.11, 0.3, 14]} />
            <meshStandardMaterial color={s.goalReached ? "#38bdf8" : "#22c55e"} emissive={s.goalReached ? "#0284c7" : "#16a34a"} emissiveIntensity={0.8} />
          </mesh>
        </group>
      )}

      {/* RViz2 Local DWA Trajectory Rollout Fan (/local_plan) */}
      {displays.localPlan &&
        s.dwaRollouts.map((ro, i) => (
          <Line
            key={`dwa_${i}`}
            points={ro.pts.map(([px, py]) => [px, py, ro.best ? 0.09 : 0.05] as [number, number, number])}
            color={ro.best ? "#4ade80" : ro.collides ? "#ef4444" : "#38bdf8"}
            lineWidth={ro.best ? 3.2 : 1.0}
            transparent
            opacity={ro.best ? 1.0 : ro.collides ? 0.3 : 0.42}
          />
        ))}

      {/* True / Odom / SLAM Trails */}
      {displays.trails && s.trueTrail.length >= 2 && (
        <Line points={s.trueTrail.map(([x, y]) => [x, y, 0.03] as [number, number, number])} color="#10b981" lineWidth={1.8} />
      )}
      {displays.trails && s.odomTrail.length >= 2 && (
        <Line points={s.odomTrail.map(([x, y]) => [x, y, 0.035] as [number, number, number])} color="#f59e0b" lineWidth={1.4} dashed dashSize={0.14} gapSize={0.08} />
      )}

      {/* Evaluated Policy / Algorithm Replay Trajectory (purple) */}
      {evalReplay && evalReplay.path.length >= 2 && (
        <Line
          points={evalReplay.path.map(([x, y]) => [x, y, 0.08] as [number, number, number])}
          color="#c084fc"
          lineWidth={2.6}
        />
      )}
      {evalReplay && evalReplay.activePose && (
        <group position={[evalReplay.activePose[0], evalReplay.activePose[1], 0]} rotation={[0, 0, evalReplay.activePose[2]]}>
          <mesh position={[0, 0, 0.19]}>
            <cylinderGeometry args={[0.21, 0.21, 0.22, 18]} />
            <meshStandardMaterial color="#a855f7" transparent opacity={0.75} emissive="#7e22ce" emissiveIntensity={0.6} />
          </mesh>
          <mesh position={[0.22, 0, 0.22]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.07, 0.14, 10]} />
            <meshStandardMaterial color="#f5d0fe" />
          </mesh>
          <Html position={[0, 0, 0.48]} center style={{ pointerEvents: "none" }}>
            <div style={{ fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 4, background: "rgba(30,10,55,0.9)", color: "#e9d5ff", border: "1px solid #c084fc", whiteSpace: "nowrap" }}>
              EVAL: {evalReplay.policyName}
            </div>
          </Html>
        </group>
      )}

      {/* Multi-Waypoint Patrol Route & Flags */}
      {s.waypoints.length >= 2 && (
        <Line
          points={[
            ...s.waypoints.map(([x, y]) => [x, y, 0.06] as [number, number, number]),
            ...(s.loopPatrol ? [[s.waypoints[0][0], s.waypoints[0][1], 0.06] as [number, number, number]] : []),
          ]}
          color="#eab308"
          lineWidth={1.6}
          dashed
          dashSize={0.22}
          gapSize={0.12}
        />
      )}
      {s.waypoints.map(([wx, wy], idx) => (
        <group key={`wp_${idx}`} position={[wx, wy, 0.04]}>
          <mesh position={[0, 0, 0.22]}>
            <cylinderGeometry args={[0.025, 0.025, 0.44, 8]} />
            <meshStandardMaterial color="#facc15" />
          </mesh>
          <mesh position={[0, 0, 0.46]}>
            <octahedronGeometry args={[0.11, 0]} />
            <meshStandardMaterial color={idx === s.activeWaypointIdx ? "#22c55e" : "#eab308"} emissive={idx === s.activeWaypointIdx ? "#15803d" : "#854d0e"} emissiveIntensity={0.6} />
          </mesh>
          <Html position={[0, 0, 0.68]} center style={{ pointerEvents: "none" }}>
            <div style={{ fontSize: 9, fontWeight: 700, padding: "1px 4px", borderRadius: 3, background: "rgba(9,15,29,0.85)", color: "#fde047", border: "1px solid #eab308" }}>
              WP{idx + 1}
            </div>
          </Html>
        </group>
      ))}

      {/* Multi-Robot Fleet Companion AMRs */}
      {s.fleet.map((fr) => (
        <group key={fr.id}>
          {displays.trails && fr.trail.length >= 2 && (
            <Line points={fr.trail.map(([x, y]) => [x, y, 0.04] as [number, number, number])} color={fr.color} lineWidth={1.5} transparent opacity={0.75} />
          )}
          <group position={[fr.pose[0], fr.pose[1], 0]} rotation={[0, 0, fr.pose[2]]}>
            <mesh position={[0, 0, 0.14]} castShadow receiveShadow>
              <boxGeometry args={[0.48, 0.36, 0.18]} />
              <meshStandardMaterial color={fr.color} metalness={0.35} roughness={0.4} />
            </mesh>
            <mesh position={[0.14, 0, 0.25]}>
              <cylinderGeometry args={[0.055, 0.055, 0.07, 16]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
            <Html position={[0, 0, 0.42]} center style={{ pointerEvents: "none" }}>
              <div style={{ fontSize: 8.5, fontWeight: 700, padding: "1px 4px", borderRadius: 3, background: "rgba(9,15,29,0.85)", color: fr.color, border: `1px solid ${fr.color}` }}>
                {fr.label}
              </div>
            </Html>
          </group>
        </group>
      ))}

      {/* RViz2 3D LaserScan PointCloud (/scan) */}
      {displays.laserScan && (
        <points>
          <bufferGeometry ref={scanGeoRef}>
            <bufferAttribute
              attach="attributes-position"
              array={new Float32Array(s.scanPoints3D)}
              count={s.numRays}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial color="#fb7185" size={0.11} sizeAttenuation />
        </points>
      )}
      {displays.laserFan && fanSegs.length >= 6 && (
        <lineSegments>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" array={new Float32Array(fanSegs)} count={fanSegs.length / 3} itemSize={3} />
          </bufferGeometry>
          <lineBasicMaterial color="#f43f5e" transparent opacity={0.22} />
        </lineSegments>
      )}

      {/* RealSense D435i 3D Depth PointCloud2 (/camera/depth/points) */}
      {displays.depthCloud && (
        <points>
          <bufferGeometry ref={depthGeoRef}>
            <bufferAttribute
              attach="attributes-position"
              array={new Float32Array(s.depthPoints3D)}
              count={s.depthCols * s.depthRows}
              itemSize={3}
            />
            <bufferAttribute
              attach="attributes-color"
              array={new Float32Array(s.depthColors3D)}
              count={s.depthCols * s.depthRows}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial vertexColors size={0.065} sizeAttenuation transparent opacity={0.85} />
        </points>
      )}

      {/* Authentic 3D TF Frame Tree */}
      {displays.tf && (
        <>
          <TfTriad pos={[0.2, 0.2, 0.05]} label="map" scale={0.45} />
          <TfTriad pos={[s.odomPose[0], s.odomPose[1], 0.08]} yaw={s.odomPose[2]} label="odom" scale={0.32} />
          <TfTriad pos={[rx, ry, 0.38]} yaw={rth} label="base_link" scale={0.38} />
          <TfTriad pos={[rx, ry, 0.56]} yaw={rth} label="laser" scale={0.22} />
          <Line points={[[0.2, 0.2, 0.05], [rx, ry, 0.38]]} color="#facc15" lineWidth={0.8} dashed dashSize={0.2} gapSize={0.2} transparent opacity={0.45} />
        </>
      )}

      {/* Detailed Industrial AMR RobotModel */}
      <group ref={robotRef} position={[rx, ry, 0.08]} rotation={[0, 0, rth]}>
        {/* Anodized Chassis Deck */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.32, 0.11]} />
          <meshStandardMaterial color="#1d4ed8" metalness={0.45} roughness={0.3} />
        </mesh>
        {/* Top Deck Plate */}
        <mesh position={[0, 0, 0.065]} castShadow>
          <boxGeometry args={[0.38, 0.28, 0.025]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
        </mesh>
        {/* Status LED Strip */}
        <mesh position={[0.212, 0, 0]}>
          <boxGeometry args={[0.015, 0.22, 0.025]} />
          <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={1.6} />
        </mesh>
        {/* 4 Treaded Wheels with Aluminum Hubs */}
        {[
          [0.13, 0.175],
          [0.13, -0.175],
          [-0.13, 0.175],
          [-0.13, -0.175],
        ].map(([wx, wy], i) => (
          <group key={i} position={[wx, wy, -0.025]}>
            <mesh rotation={[0, 0, 0]} castShadow>
              <cylinderGeometry args={[0.06, 0.06, 0.045, 20]} />
              <meshStandardMaterial color="#0f172a" roughness={0.86} />
            </mesh>
            <mesh position={[0, wy > 0 ? 0.024 : -0.024, 0]}>
              <cylinderGeometry args={[0.028, 0.028, 0.01, 14]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
            </mesh>
          </group>
        ))}
        {/* RealSense D435i Stereo Depth Camera Bar */}
        <mesh position={[0.205, 0, 0.095]} castShadow>
          <boxGeometry args={[0.032, 0.115, 0.032]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.2} />
        </mesh>
        {/* Optional translucent Depth Frustum Cone */}
        {displays.depthCone && (
          <mesh position={[0.92, 0, 0.095]} rotation={[0, Math.PI / 2, 0]}>
            <coneGeometry args={[0.68, 1.45, 4, 1, true]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.1} side={THREE.DoubleSide} wireframe={false} depthWrite={false} />
          </mesh>
        )}
        {/* Spinning RPLiDAR A1 Turret */}
        <mesh position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.062, 0.06, 22]} />
          <meshStandardMaterial color="#0f172a" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh ref={lidarSpinRef} position={[0, 0, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.052, 0.052, 0.04, 20]} />
          <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.25} />
        </mesh>
      </group>

      {cameraMode === "orbit" && (
        <OrbitControls
          ref={controlsRef}
          makeDefault
          target={[s.widthM * 0.5, s.heightM * 0.5, 0.2]}
        />
      )}
    </>
  );
}

export function GazeboWorld3D(props: GazeboWorld3DProps) {
  const s = props.simRef.current;
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{
        position: [s.widthM * 0.55, -s.heightM * 0.42, Math.max(s.widthM, s.heightM) * 0.92],
        fov: 42,
        near: 0.05,
        far: 120,
      }}
      style={{
        width: "100%",
        height: "100%",
        background: "#0b1120",
        cursor: props.tool === "orbit" ? "grab" : "crosshair",
      }}
    >
      <LiveGazeboScene {...props} />
    </Canvas>
  );
}
