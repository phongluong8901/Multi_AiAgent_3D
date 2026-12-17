import * as THREE from "three";
import type { AssemblySceneItem } from "../types/robocad";

interface ModelProps {
  item: AssemblySceneItem;
  isSelected: boolean;
  isColliding: boolean;
  wireframe: boolean;
  clips: THREE.Plane[];
  clipIntersection?: boolean;
  xray?: boolean;
}

function Mat({
  color,
  metalness = 0.25,
  roughness = 0.42,
  isColliding,
  isSelected,
  wireframe,
  clips,
  clipIntersection = false,
  transparent = false,
  opacity = 1,
  xray = false,
}: {
  color: string;
  metalness?: number;
  roughness?: number;
  isColliding: boolean;
  isSelected: boolean;
  wireframe: boolean;
  clips: THREE.Plane[];
  clipIntersection?: boolean;
  transparent?: boolean;
  opacity?: number;
  xray?: boolean;
}) {
  return (
    <meshStandardMaterial
      color={isColliding ? "#ef4444" : color}
      emissive={isColliding ? "#991b1b" : isSelected ? "#0369a1" : "#000000"}
      emissiveIntensity={isColliding ? 0.55 : isSelected ? 0.25 : 0}
      metalness={metalness}
      roughness={roughness}
      wireframe={wireframe}
      side={clips.length > 0 ? THREE.DoubleSide : THREE.FrontSide}
      clippingPlanes={clips}
      clipIntersection={clipIntersection}
      transparent={transparent || xray}
      opacity={xray ? 0.32 : opacity}
      depthWrite={!xray}
    />
  );
}

/* ---------- 1. Ball Caster 25mm (Bánh xe đa hướng chuẩn cơ khí) ---------- */
function BallCasterModel(p: ModelProps) {
  const { length, width, height } = p.item.dimensions_mm;
  const ballR = Math.min(9.5, height * 0.34);
  const topZ = height / 2;
  const botZ = -height / 2;
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };

  return (
    <group>
      {/* Oval stamped steel mounting flange at top */}
      <mesh position={[0, 0, topZ - 1.4]}>
        <boxGeometry args={[length * 0.72, width * 0.7, 2.8]} />
        <Mat color="#cbd5e1" metalness={0.82} roughness={0.26} {...shared} />
      </mesh>
      <mesh position={[-length * 0.34, 0, topZ - 1.4]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[width * 0.35, width * 0.35, 2.8, 20]} />
        <Mat color="#cbd5e1" metalness={0.82} roughness={0.26} {...shared} />
      </mesh>
      <mesh position={[length * 0.34, 0, topZ - 1.4]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[width * 0.35, width * 0.35, 2.8, 20]} />
        <Mat color="#cbd5e1" metalness={0.82} roughness={0.26} {...shared} />
      </mesh>
      {/* 2 recessed M3 screw holes on the flange */}
      {[-12, 12].map((hx) => (
        <mesh key={hx} position={[hx, 0, topZ - 1.35]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[1.8, 1.8, 3.1, 14]} />
          <Mat color="#1e293b" metalness={0.4} roughness={0.6} {...shared} />
        </mesh>
      ))}
      {/* Cylindrical steel housing cup + tapered retaining skirt */}
      <mesh position={[0, 0, topZ - 7.5]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[11.2, 11.2, 9.5, 28]} />
        <Mat color="#94a3b8" metalness={0.84} roughness={0.24} {...shared} />
      </mesh>
      <mesh position={[0, 0, topZ - 14.5]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[11.2, 9.8, 4.8, 28]} />
        <Mat color="#64748b" metalness={0.85} roughness={0.22} {...shared} />
      </mesh>
      {/* Shiny Chrome Steel Rolling Ball protruding from bottom */}
      <mesh position={[0, 0, botZ + ballR]}>
        <sphereGeometry args={[ballR, 28, 24]} />
        <Mat color="#f1f5f9" metalness={0.96} roughness={0.08} {...shared} />
      </mesh>
    </group>
  );
}

/* ---------- 2. Mecanum Wheel 60mm (9 con lăn cao su nghiêng 45 độ) ---------- */
function MecanumWheelModel(p: ModelProps) {
  const { length, width } = p.item.dimensions_mm;
  const r = length / 2;
  const rollerCount = 9;
  const rollerOrbit = r - 5.2;
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };

  return (
    <group>
      {/* Inner core drum */}
      <mesh>
        <cylinderGeometry args={[r * 0.62, r * 0.62, width * 0.72, 24]} />
        <Mat color="#334155" metalness={0.5} roughness={0.45} {...shared} />
      </mesh>
      {/* Dual metallic aluminum side plates */}
      {[-width * 0.34, width * 0.34].map((sy, idx) => (
        <mesh key={idx} position={[0, sy, 0]}>
          <cylinderGeometry args={[r * 0.84, r * 0.84, 2.2, 28]} />
          <Mat color="#cbd5e1" metalness={0.82} roughness={0.26} {...shared} />
        </mesh>
      ))}
      {/* Brass hex hub center */}
      <mesh>
        <cylinderGeometry args={[6.5, 6.5, width * 0.92, 6]} />
        <Mat color="#d97706" metalness={0.85} roughness={0.22} {...shared} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[3.1, 3.1, width * 0.98, 16]} />
        <Mat color="#0f172a" metalness={0.3} roughness={0.7} {...shared} />
      </mesh>
      {/* 9 angled 45-degree rubber rollers around perimeter */}
      {Array.from({ length: rollerCount }).map((_, i) => {
        const ang = (i * 2 * Math.PI) / rollerCount;
        const rx = Math.cos(ang) * rollerOrbit;
        const rz = Math.sin(ang) * rollerOrbit;
        return (
          <group key={i} position={[rx, 0, rz]} rotation={[0, -ang, 0]}>
            {/* Roller tilted 45° around local X */}
            <mesh rotation={[Math.PI / 4, 0, 0]}>
              <cylinderGeometry args={[5.0, 5.0, width * 0.88, 16]} />
              <Mat color="#1e293b" metalness={0.12} roughness={0.82} {...shared} />
            </mesh>
            {/* Steel axle pin */}
            <mesh rotation={[Math.PI / 4, 0, 0]}>
              <cylinderGeometry args={[1.4, 1.4, width * 0.96, 10]} />
              <Mat color="#e2e8f0" metalness={0.9} roughness={0.2} {...shared} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/* ---------- 3. 65mm Robot Drive Wheel (Vành vàng + lốp gai đen) ---------- */
function DriveWheel65Model(p: ModelProps) {
  const { length, width } = p.item.dimensions_mm;
  const r = length / 2;
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };

  return (
    <group>
      {/* Black rubber tire */}
      <mesh>
        <cylinderGeometry args={[r, r, width, 32]} />
        <Mat color="#18181b" metalness={0.08} roughness={0.88} {...shared} />
      </mesh>
      {/* Molded tread blocks */}
      {Array.from({ length: 18 }).map((_, i) => {
        const a = (i * 2 * Math.PI) / 18;
        return (
          <mesh key={i} position={[Math.cos(a) * (r - 0.3), 0, Math.sin(a) * (r - 0.3)]} rotation={[0, -a, 0]}>
            <boxGeometry args={[2.2, width * 0.92, 3.6]} />
            <Mat color="#09090b" metalness={0.05} roughness={0.92} {...shared} />
          </mesh>
        );
      })}
      {/* Yellow 5-spoke rim */}
      <mesh>
        <cylinderGeometry args={[r * 0.72, r * 0.72, width * 0.86, 24]} />
        <Mat color="#eab308" metalness={0.18} roughness={0.38} {...shared} />
      </mesh>
      {/* Dark cutouts / hub */}
      <mesh>
        <cylinderGeometry args={[6.5, 6.5, width * 0.98, 18]} />
        <Mat color="#f8fafc" metalness={0.2} roughness={0.4} {...shared} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[2.2, 2.2, width * 1.02, 12]} />
        <Mat color="#0f172a" metalness={0.4} roughness={0.6} {...shared} />
      </mesh>
    </group>
  );
}

/* ---------- 4. 608ZZ Deep Groove Ball Bearing (8x22x7mm) ---------- */
function Bearing608Model(p: ModelProps) {
  const { length, width } = p.item.dimensions_mm;
  const rOut = length / 2;
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };
  return (
    <group>
      {/* Outer chrome race */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[rOut, rOut, width, 32]} />
        <Mat color="#e2e8f0" metalness={0.92} roughness={0.14} {...shared} />
      </mesh>
      {/* Recessed ZZ metallic dust shield */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[rOut * 0.82, rOut * 0.82, width * 0.78, 28]} />
        <Mat color="#64748b" metalness={0.85} roughness={0.28} {...shared} />
      </mesh>
      {/* Inner chrome race */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[5.8, 5.8, width * 1.01, 24]} />
        <Mat color="#f1f5f9" metalness={0.94} roughness={0.12} {...shared} />
      </mesh>
      {/* Center 8mm bore */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[4.0, 4.0, width * 1.04, 20]} />
        <Mat color="#0f172a" metalness={0.2} roughness={0.8} {...shared} />
      </mesh>
    </group>
  );
}

/* ---------- 5. NEMA 17 Stepper Motor (42.3 x 42.3 x 40 mm) ---------- */
function Nema17Model(p: ModelProps) {
  const { length, width, height } = p.item.dimensions_mm;
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };
  const capH = height * 0.21;
  const coreH = height - capH * 2;
  return (
    <group>
      {/* Front & Rear machined silver aluminum endbells */}
      <mesh position={[0, 0, height / 2 - capH / 2]}>
        <boxGeometry args={[length, width, capH]} />
        <Mat color="#cbd5e1" metalness={0.82} roughness={0.26} {...shared} />
      </mesh>
      <mesh position={[0, 0, -height / 2 + capH / 2]}>
        <boxGeometry args={[length, width, capH]} />
        <Mat color="#cbd5e1" metalness={0.82} roughness={0.26} {...shared} />
      </mesh>
      {/* Black laminated stator core */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[length - 0.8, width - 0.8, coreH]} />
        <Mat color="#1e293b" metalness={0.45} roughness={0.55} {...shared} />
      </mesh>
      {/* Ø22mm circular pilot boss on top face */}
      <mesh position={[0, 0, height / 2 + 1.0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[11.0, 11.0, 2.0, 28]} />
        <Mat color="#e2e8f0" metalness={0.86} roughness={0.2} {...shared} />
      </mesh>
      {/* Ø5x22mm Stainless steel D-shaft */}
      <mesh position={[0, 0, height / 2 + 2.0 + 11.0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[2.5, 2.5, 22.0, 20]} />
        <Mat color="#f8fafc" metalness={0.94} roughness={0.14} {...shared} />
      </mesh>
      {/* 4x M3 faceplate tapped mounting holes at 31x31mm */}
      {[
        [-15.5, 15.5],
        [15.5, 15.5],
        [-15.5, -15.5],
        [15.5, -15.5],
      ].map(([hx, hy], idx) => (
        <mesh key={idx} position={[hx, hy, height / 2 + 0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[1.6, 1.6, 0.5, 12]} />
          <Mat color="#0f172a" metalness={0.3} roughness={0.8} {...shared} />
        </mesh>
      ))}
      {/* White 6-pin JST rear connector */}
      <mesh position={[0, width / 2 + 2.2, -height / 2 + 5.5]}>
        <boxGeometry args={[14.0, 4.4, 6.5]} />
        <Mat color="#f8fafc" metalness={0.1} roughness={0.5} {...shared} />
      </mesh>
    </group>
  );
}

/* ---------- 6. N20 Micro Metal Gearmotor (Hộp số đồng thau vuông 12x10x26mm) ---------- */
function N20MotorModel(p: ModelProps) {
  const { length, width, height } = p.item.dimensions_mm;
  const gbLen = 9.0;
  const motLen = Math.max(12, length - gbLen);
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };
  return (
    <group>
      {/* Silver DC motor body */}
      <mesh position={[-gbLen / 2, 0, 0]}>
        <boxGeometry args={[motLen, width, height]} />
        <Mat color="#cbd5e1" metalness={0.84} roughness={0.24} {...shared} />
      </mesh>
      {/* Black plastic rear endcap + 2 brass terminals */}
      <mesh position={[-length / 2 - 0.7, 0, 0]}>
        <boxGeometry args={[1.6, width * 0.9, height * 0.9]} />
        <Mat color="#1e293b" metalness={0.15} roughness={0.6} {...shared} />
      </mesh>
      {[-3, 3].map((ty) => (
        <mesh key={ty} position={[-length / 2 - 2.3, ty, 0]}>
          <boxGeometry args={[2.0, 1.5, 0.5]} />
          <Mat color="#f59e0b" metalness={0.9} roughness={0.2} {...shared} />
        </mesh>
      ))}
      {/* Shiny Golden Brass Gearbox */}
      <mesh position={[motLen / 2, 0, 0]}>
        <boxGeometry args={[gbLen, width, height]} />
        <Mat color="#eab308" metalness={0.86} roughness={0.22} {...shared} />
      </mesh>
      {/* Steel D-shaft Ø3x10mm along +X */}
      <mesh position={[length / 2 + 5.0, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[1.5, 1.5, 10.0, 16]} />
        <Mat color="#f8fafc" metalness={0.95} roughness={0.12} {...shared} />
      </mesh>
    </group>
  );
}

/* ---------- 7. JGA25-370 DC Geared Motor with Encoder ---------- */
function Jga25MotorModel(p: ModelProps) {
  const { length, width } = p.item.dimensions_mm;
  const r = width / 2;
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };
  return (
    <group>
      {/* Brushed silver gearbox front */}
      <mesh position={[length * 0.25, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[r, r, length * 0.42, 28]} />
        <Mat color="#cbd5e1" metalness={0.84} roughness={0.24} {...shared} />
      </mesh>
      {/* Gunmetal 370 motor can */}
      <mesh position={[-length * 0.14, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[r * 0.96, r * 0.96, length * 0.44, 28]} />
        <Mat color="#475569" metalness={0.78} roughness={0.32} {...shared} />
      </mesh>
      {/* Black rear encoder housing + green PCB */}
      <mesh position={[-length * 0.44, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[r * 0.92, r * 0.92, length * 0.16, 24]} />
        <Mat color="#111827" metalness={0.2} roughness={0.65} {...shared} />
      </mesh>
      {/* Front boss + Ø4x12mm steel D-shaft */}
      <mesh position={[length / 2 + 1.2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[3.5, 3.5, 2.4, 20]} />
        <Mat color="#d97706" metalness={0.85} roughness={0.25} {...shared} />
      </mesh>
      <mesh position={[length / 2 + 7.5, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[2.0, 2.0, 12.0, 18]} />
        <Mat color="#f8fafc" metalness={0.94} roughness={0.14} {...shared} />
      </mesh>
    </group>
  );
}

/* ---------- 8. Servos (SG90 / MG996R / Feetech STS3215) ---------- */
function ServoModel(p: ModelProps) {
  const { length, width, height } = p.item.dimensions_mm;
  const id = p.item.ref_id.toLowerCase();
  const isSg90 = id.includes("sg90");
  const isMg = id.includes("mg996");
  const bodyColor = isSg90 ? "#2563eb" : "#18181b";
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };

  return (
    <group>
      {/* Main servo body */}
      <mesh>
        <boxGeometry args={[length, width, height]} />
        <Mat color={bodyColor} metalness={0.2} roughness={0.4} transparent={isSg90} opacity={isSg90 ? 0.9 : 1} {...shared} />
      </mesh>
      {/* Silver aluminum center heatsink band for MG996R */}
      {isMg && (
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[length + 0.4, width + 0.4, height * 0.34]} />
          <Mat color="#94a3b8" metalness={0.85} roughness={0.24} {...shared} />
        </mesh>
      )}
      {/* Side mounting flanges (ears) */}
      <mesh position={[0, 0, height * 0.2]}>
        <boxGeometry args={[length + (isSg90 ? 9.5 : 13.0), width, 2.4]} />
        <Mat color={bodyColor} metalness={0.2} roughness={0.45} {...shared} />
      </mesh>
      {/* Top gear housing cylinder + splined output horn */}
      <mesh position={[length * 0.24, 0, height / 2 + 2.0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[width * 0.42, width * 0.42, 4.0, 20]} />
        <Mat color={bodyColor} metalness={0.2} roughness={0.4} {...shared} />
      </mesh>
      <mesh position={[length * 0.24, 0, height / 2 + 4.8]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[width * 0.22, width * 0.22, 3.0, 16]} />
        <Mat color="#f8fafc" metalness={0.6} roughness={0.25} {...shared} />
      </mesh>
      {/* Servo horn arm */}
      <mesh position={[length * 0.24 + 5.0, 0, height / 2 + 6.0]}>
        <boxGeometry args={[14.0, 4.5, 1.8]} />
        <Mat color="#f8fafc" metalness={0.15} roughness={0.4} {...shared} />
      </mesh>
    </group>
  );
}

/* ---------- 9. HC-SR04 Ultrasonic Sensor ---------- */
function HcSr04Model(p: ModelProps) {
  const { length, height } = p.item.dimensions_mm;
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };
  return (
    <group>
      {/* Classic Blue PCB standing upright */}
      <mesh position={[0, -5.5, 0]}>
        <boxGeometry args={[length, 1.6, height]} />
        <Mat color="#1d4ed8" metalness={0.2} roughness={0.45} {...shared} />
      </mesh>
      {/* Twin Ø16mm brushed aluminum ultrasonic transducer cylinders spaced 26mm */}
      {[-13, 13].map((sx) => (
        <group key={sx} position={[sx, 1.0, 0]}>
          <mesh>
            <cylinderGeometry args={[8.0, 8.0, 12.0, 28]} />
            <Mat color="#e2e8f0" metalness={0.88} roughness={0.2} {...shared} />
          </mesh>
          {/* Dark acoustic mesh face */}
          <mesh position={[0, 6.05, 0]}>
            <cylinderGeometry args={[6.8, 6.8, 0.3, 24]} />
            <Mat color="#1e293b" metalness={0.5} roughness={0.7} {...shared} />
          </mesh>
        </group>
      ))}
      {/* Silver quartz crystal between cans */}
      <mesh position={[0, -2.5, 4.5]}>
        <boxGeometry args={[4.5, 4.0, 9.5]} />
        <Mat color="#cbd5e1" metalness={0.9} roughness={0.18} {...shared} />
      </mesh>
      {/* 4 gold header pins at bottom */}
      {[-3.81, -1.27, 1.27, 3.81].map((px, i) => (
        <mesh key={i} position={[px, -4.5, -height / 2 - 3.5]}>
          <boxGeometry args={[0.7, 0.7, 7.0]} />
          <Mat color="#facc15" metalness={0.9} roughness={0.2} {...shared} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------- 10. RPLIDAR A1M8 360° Laser Scanner ---------- */
function RplidarModel(p: ModelProps) {
  const { length, width, height } = p.item.dimensions_mm;
  const baseH = 20.0;
  const turretH = height - baseH;
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };
  return (
    <group>
      {/* Matte black base chassis */}
      <mesh position={[0, 0, -height / 2 + baseH / 2]}>
        <boxGeometry args={[length, width, baseH]} />
        <Mat color="#18181b" metalness={0.25} roughness={0.55} {...shared} />
      </mesh>
      {/* Drive motor pulley on right side */}
      <mesh position={[length * 0.34, 0, -height / 2 + baseH + 5.0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[9.5, 9.5, 10.0, 22]} />
        <Mat color="#334155" metalness={0.7} roughness={0.3} {...shared} />
      </mesh>
      {/* Rotating Ø55.7mm LiDAR Turret */}
      <mesh position={[-length * 0.12, 0, -height / 2 + baseH + turretH / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[27.85, 27.85, turretH, 36]} />
        <Mat color="#111827" metalness={0.35} roughness={0.38} {...shared} />
      </mesh>
      {/* Crimson dark-red optical laser window band */}
      <mesh position={[-length * 0.12, 0, -height / 2 + baseH + turretH * 0.56]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[28.1, 28.1, turretH * 0.36, 36]} />
        <Mat color="#7f1d1d" metalness={0.75} roughness={0.12} {...shared} />
      </mesh>
      {/* Orange/amber drive belt ring */}
      <mesh position={[-length * 0.12, 0, -height / 2 + baseH + 3.0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[28.3, 28.3, 2.5, 32]} />
        <Mat color="#f97316" metalness={0.1} roughness={0.75} {...shared} />
      </mesh>
    </group>
  );
}

/* ---------- 11. L298N Dual H-Bridge Motor Driver (PCB Đỏ + Tản nhiệt Đen + Domino Xanh) ---------- */
function L298nDriverModel(p: ModelProps) {
  const { length, width, height } = p.item.dimensions_mm;
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };
  const baseZ = -height / 2 + 0.8;
  return (
    <group>
      {/* Iconic Red PCB */}
      <mesh position={[0, 0, baseZ]}>
        <boxGeometry args={[length, width, 1.6]} />
        <Mat color="#dc2626" metalness={0.18} roughness={0.42} {...shared} />
      </mesh>
      {/* 4 Gold-ringed corner mounting holes */}
      {[
        [-18.5, 18.5],
        [18.5, 18.5],
        [-18.5, -18.5],
        [18.5, -18.5],
      ].map(([hx, hy], i) => (
        <mesh key={i} position={[hx, hy, baseZ + 0.05]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[2.3, 2.3, 1.8, 14]} />
          <Mat color="#facc15" metalness={0.85} roughness={0.25} {...shared} />
        </mesh>
      ))}
      {/* Multi-fin Black Anodized Aluminum Heatsink */}
      <mesh position={[0, 7.0, baseZ + 12.5]}>
        <boxGeometry args={[24.0, 3.0, 23.0]} />
        <Mat color="#111827" metalness={0.78} roughness={0.3} {...shared} />
      </mesh>
      {[-9, -4.5, 0, 4.5, 9].map((fx, i) => (
        <mesh key={i} position={[fx, 12.5, baseZ + 12.5]}>
          <boxGeometry args={[1.8, 10.0, 23.0]} />
          <Mat color="#111827" metalness={0.78} roughness={0.3} {...shared} />
        </mesh>
      ))}
      {/* 3 Bright-Blue Screw Terminal Blocks */}
      {[-16.5, 16.5].map((tx, i) => (
        <mesh key={i} position={[tx, -3.0, baseZ + 5.8]}>
          <boxGeometry args={[7.5, 12.0, 10.0]} />
          <Mat color="#2563eb" metalness={0.15} roughness={0.45} {...shared} />
        </mesh>
      ))}
      <mesh position={[-4.0, -16.5, baseZ + 5.8]}>
        <boxGeometry args={[16.0, 7.5, 10.0]} />
        <Mat color="#2563eb" metalness={0.15} roughness={0.45} {...shared} />
      </mesh>
      {/* 2 Cylindrical Black Electrolytic Capacitors */}
      {[-8.0, 6.0].map((cx, i) => (
        <mesh key={i} position={[cx, -5.0, baseZ + 6.5]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[4.0, 4.0, 11.5, 18]} />
          <Mat color="#18181b" metalness={0.4} roughness={0.35} {...shared} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------- 12. All Single-Board Computers & MCUs (RPi, Jetson, ESP32, Luckfox, OrangePi, Arduino, LM2596) ---------- */
function BoardModel(p: ModelProps) {
  const { length, width, height } = p.item.dimensions_mm;
  const id = p.item.ref_id.toLowerCase();
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };

  const isBlackPcb = id.includes("esp32") || id.includes("luckfox");
  const isGreenPcb = id.includes("rpi") || id.includes("jetson") || id.includes("camera");
  const isTealPcb = id.includes("arduino_uno");
  const isRedPcb = id.includes("tb6612");
  const pcbColor = isBlackPcb ? "#111827" : isGreenPcb ? "#15803d" : isTealPcb ? "#0284c7" : isRedPcb ? "#dc2626" : "#1d4ed8";
  const baseZ = -height / 2 + 0.8;

  return (
    <group>
      {/* PCB Substrate */}
      <mesh position={[0, 0, baseZ]}>
        <boxGeometry args={[length, width, 1.6]} />
        <Mat color={pcbColor} metalness={0.2} roughness={0.42} {...shared} />
      </mesh>

      {/* Gold-ringed corner mounting holes */}
      {[
        [-length / 2 + 3.5, width / 2 - 3.5],
        [length / 2 - 3.5, width / 2 - 3.5],
        [-length / 2 + 3.5, -width / 2 + 3.5],
        [length / 2 - 3.5, -width / 2 + 3.5],
      ].map(([hx, hy], i) => (
        <mesh key={i} position={[hx, hy, baseZ + 0.05]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[1.9, 1.9, 1.75, 14]} />
          <Mat color="#eab308" metalness={0.85} roughness={0.25} {...shared} />
        </mesh>
      ))}

      {/* ESP32 / ESP32-S3: Silver RF Metal Shield + Dual Pin Headers + USB-C */}
      {id.includes("esp32") && (
        <>
          <mesh position={[length * 0.22, 0, baseZ + 2.3]}>
            <boxGeometry args={[18.0, 15.8, 3.0]} />
            <Mat color="#e2e8f0" metalness={0.88} roughness={0.18} {...shared} />
          </mesh>
          <mesh position={[-length / 2 + 4.0, 0, baseZ + 2.4]}>
            <boxGeometry args={[8.5, 9.0, 3.2]} />
            <Mat color="#cbd5e1" metalness={0.9} roughness={0.16} {...shared} />
          </mesh>
          {/* Twin black header strips with gold pins */}
          {[-width / 2 + 2.2, width / 2 - 2.2].map((hy, i) => (
            <group key={i} position={[-2.0, hy, baseZ - 3.2]}>
              <mesh position={[0, 0, 2.0]}>
                <boxGeometry args={[length * 0.72, 2.5, 2.5]} />
                <Mat color="#09090b" metalness={0.15} roughness={0.6} {...shared} />
              </mesh>
              <mesh position={[0, 0, -1.5]}>
                <boxGeometry args={[length * 0.7, 0.8, 5.5]} />
                <Mat color="#facc15" metalness={0.9} roughness={0.2} {...shared} />
              </mesh>
            </group>
          ))}
        </>
      )}

      {/* Luckfox Pico Max: Silver RJ45 Ethernet + USB-C + Black RV1106 SoC */}
      {id.includes("luckfox") && (
        <>
          <mesh position={[length / 2 - 9.0, 0, baseZ + 6.8]}>
            <boxGeometry args={[18.0, 16.0, 12.5]} />
            <Mat color="#cbd5e1" metalness={0.88} roughness={0.2} {...shared} />
          </mesh>
          <mesh position={[-length / 2 + 4.2, 0, baseZ + 2.3]}>
            <boxGeometry args={[8.5, 9.0, 3.2]} />
            <Mat color="#e2e8f0" metalness={0.9} roughness={0.16} {...shared} />
          </mesh>
          <mesh position={[-4.0, 0, baseZ + 1.8]}>
            <boxGeometry args={[11.0, 11.0, 1.8]} />
            <Mat color="#1f2937" metalness={0.4} roughness={0.4} {...shared} />
          </mesh>
          {/* Gold castellated pin rows */}
          {[-width / 2 + 1.3, width / 2 - 1.3].map((hy, i) => (
            <mesh key={i} position={[-4.0, hy, baseZ + 1.0]}>
              <boxGeometry args={[50.0, 2.2, 1.0]} />
              <Mat color="#facc15" metalness={0.88} roughness={0.22} {...shared} />
            </mesh>
          ))}
        </>
      )}

      {/* Raspberry Pi 4B/5 & Orange Pi Zero 3: RJ45 + Stacked USB + Silver SoC + GPIO Header */}
      {(id.includes("rpi_4b") || id.includes("orange_pi")) && (
        <>
          <mesh position={[length / 2 - 8.5, width * 0.25, baseZ + 7.2]}>
            <boxGeometry args={[17.5, 15.8, 13.5]} />
            <Mat color="#cbd5e1" metalness={0.88} roughness={0.2} {...shared} />
          </mesh>
          <mesh position={[length / 2 - 8.0, -width * 0.12, baseZ + 7.2]}>
            <boxGeometry args={[16.5, 14.0, 13.5]} />
            <Mat color="#e2e8f0" metalness={0.9} roughness={0.18} {...shared} />
          </mesh>
          {id.includes("rpi_4b") && (
            <mesh position={[length / 2 - 8.0, -width * 0.36, baseZ + 7.2]}>
              <boxGeometry args={[16.5, 13.5, 13.5]} />
              <Mat color="#cbd5e1" metalness={0.88} roughness={0.2} {...shared} />
            </mesh>
          )}
          {/* Silver Broadcom / Allwinner SoC */}
          <mesh position={[-6.0, 0, baseZ + 2.0]}>
            <boxGeometry args={[16.0, 16.0, 2.4]} />
            <Mat color="#e2e8f0" metalness={0.85} roughness={0.22} {...shared} />
          </mesh>
          {/* 40-pin / 26-pin GPIO header */}
          <mesh position={[-6.0, width / 2 - 3.5, baseZ + 4.8]}>
            <boxGeometry args={[length * 0.58, 5.0, 8.2]} />
            <Mat color="#111827" metalness={0.2} roughness={0.6} {...shared} />
          </mesh>
          <mesh position={[-6.0, width / 2 - 3.5, baseZ + 8.6]}>
            <boxGeometry args={[length * 0.56, 3.2, 1.4]} />
            <Mat color="#facc15" metalness={0.9} roughness={0.2} {...shared} />
          </mesh>
        </>
      )}

      {/* NVIDIA Jetson Orin Nano: Large Black Finned Heatsink + Circular Fan */}
      {id.includes("jetson") && (
        <>
          <mesh position={[-8.0, 2.0, baseZ + 9.5]}>
            <boxGeometry args={[66.0, 48.0, 17.5]} />
            <Mat color="#18181b" metalness={0.76} roughness={0.32} {...shared} />
          </mesh>
          <mesh position={[-8.0, 2.0, baseZ + 18.4]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[19.0, 19.0, 1.2, 28]} />
            <Mat color="#334155" metalness={0.5} roughness={0.4} {...shared} />
          </mesh>
          <mesh position={[length / 2 - 8.5, 18.0, baseZ + 7.5]}>
            <boxGeometry args={[17.0, 16.0, 13.5]} />
            <Mat color="#cbd5e1" metalness={0.88} roughness={0.2} {...shared} />
          </mesh>
          <mesh position={[length / 2 - 8.5, -6.0, baseZ + 7.5]}>
            <boxGeometry args={[17.0, 26.0, 13.5]} />
            <Mat color="#e2e8f0" metalness={0.9} roughness={0.18} {...shared} />
          </mesh>
        </>
      )}

      {/* Arduino Uno R3: Silver USB-B + Black DC Jack + DIP ATmega328P + Black Female Headers */}
      {id.includes("arduino_uno") && (
        <>
          <mesh position={[-length / 2 + 6.5, 11.5, baseZ + 6.2]}>
            <boxGeometry args={[16.0, 12.0, 10.8]} />
            <Mat color="#e2e8f0" metalness={0.92} roughness={0.16} {...shared} />
          </mesh>
          <mesh position={[-length / 2 + 5.5, -17.0, baseZ + 6.2]}>
            <boxGeometry args={[14.0, 9.0, 10.8]} />
            <Mat color="#18181b" metalness={0.2} roughness={0.6} {...shared} />
          </mesh>
          <mesh position={[8.0, -7.0, baseZ + 2.8]}>
            <boxGeometry args={[35.0, 8.0, 3.8]} />
            <Mat color="#111827" metalness={0.25} roughness={0.5} {...shared} />
          </mesh>
          {/* Female header strips */}
          <mesh position={[6.0, width / 2 - 2.6, baseZ + 5.0]}>
            <boxGeometry args={[48.0, 2.8, 8.5]} />
            <Mat color="#09090b" metalness={0.15} roughness={0.6} {...shared} />
          </mesh>
          <mesh position={[10.0, -width / 2 + 2.6, baseZ + 5.0]}>
            <boxGeometry args={[40.0, 2.8, 8.5]} />
            <Mat color="#09090b" metalness={0.15} roughness={0.6} {...shared} />
          </mesh>
        </>
      )}

      {/* LM2596 Buck: Big Black Inductor + Blue Trimmer Pot w/ Brass Screw + 2 Caps */}
      {id.includes("lm2596") && (
        <>
          <mesh position={[2.0, 0, baseZ + 5.5]}>
            <boxGeometry args={[12.0, 12.0, 9.5]} />
            <Mat color="#1f2937" metalness={0.35} roughness={0.45} {...shared} />
          </mesh>
          {/* Iconic Blue Multiturn Potentiometer + Brass Screw */}
          <mesh position={[-9.5, 4.5, baseZ + 5.8]}>
            <boxGeometry args={[9.5, 4.6, 10.0]} />
            <Mat color="#2563eb" metalness={0.15} roughness={0.4} {...shared} />
          </mesh>
          <mesh position={[-13.0, 4.5, baseZ + 11.2]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[1.3, 1.3, 1.2, 12]} />
            <Mat color="#facc15" metalness={0.92} roughness={0.18} {...shared} />
          </mesh>
          {/* 2 Silver Aluminum Electrolytic Caps */}
          {[-14.5, 14.5].map((cx, i) => (
            <mesh key={i} position={[cx, -2.0, baseZ + 5.8]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[4.2, 4.2, 10.0, 18]} />
              <Mat color="#cbd5e1" metalness={0.85} roughness={0.22} {...shared} />
            </mesh>
          ))}
        </>
      )}

      {/* Pi Camera V2: Black lens housing + dark glass lens */}
      {id.includes("camera") && (
        <>
          <mesh position={[0, 0, baseZ + 3.6]}>
            <boxGeometry args={[8.5, 8.5, 5.8]} />
            <Mat color="#18181b" metalness={0.25} roughness={0.45} {...shared} />
          </mesh>
          <mesh position={[0, 0, baseZ + 7.2]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[3.4, 3.4, 2.2, 20]} />
            <Mat color="#09090b" metalness={0.7} roughness={0.15} {...shared} />
          </mesh>
        </>
      )}

      {/* RPi Zero 2W / Arduino Nano / STM32 / MPU6050 / TB6612 generic detail */}
      {(id.includes("zero_2w") || id.includes("nano") || id.includes("stm32") || id.includes("mpu6050") || id.includes("tb6612")) && (
        <>
          <mesh position={[0, 0, baseZ + 1.8]}>
            <boxGeometry args={[Math.min(14, length * 0.3), Math.min(12, width * 0.45), 2.2]} />
            <Mat color="#1e293b" metalness={0.4} roughness={0.4} {...shared} />
          </mesh>
          <mesh position={[-length / 2 + 3.5, 0, baseZ + 2.2]}>
            <boxGeometry args={[7.0, 8.0, 3.0]} />
            <Mat color="#cbd5e1" metalness={0.9} roughness={0.18} {...shared} />
          </mesh>
          <mesh position={[0, width / 2 - 2.2, baseZ + 2.8]}>
            <boxGeometry args={[length * 0.72, 2.4, 4.0]} />
            <Mat color="#facc15" metalness={0.88} roughness={0.22} {...shared} />
          </mesh>
        </>
      )}
    </group>
  );
}

/* ---------- 13. Structural Aluminum 2020 & Motor L-Brackets ---------- */
function FrameModel(p: ModelProps) {
  const { length, width, height } = p.item.dimensions_mm;
  const id = p.item.ref_id.toLowerCase();
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };

  if (id.includes("2020")) {
    return (
      <group>
        {/* Anodized silver aluminum body */}
        <mesh>
          <boxGeometry args={[length, width, height]} />
          <Mat color="#cbd5e1" metalness={0.84} roughness={0.26} {...shared} />
        </mesh>
        {/* Dark T-slot channels on all 4 sides */}
        {[-width / 2 - 0.05, width / 2 + 0.05].map((sy, i) => (
          <mesh key={`y${i}`} position={[0, sy, 0]}>
            <boxGeometry args={[length + 0.1, 0.3, 6.2]} />
            <Mat color="#1e293b" metalness={0.5} roughness={0.6} {...shared} />
          </mesh>
        ))}
        {[-height / 2 - 0.05, height / 2 + 0.05].map((sz, i) => (
          <mesh key={`z${i}`} position={[0, 0, sz]}>
            <boxGeometry args={[length + 0.1, 6.2, 0.3]} />
            <Mat color="#1e293b" metalness={0.5} roughness={0.6} {...shared} />
          </mesh>
        ))}
        {/* Ø5mm center end bores */}
        {[-length / 2 - 0.05, length / 2 + 0.05].map((sx, i) => (
          <mesh key={`x${i}`} position={[sx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[2.5, 2.5, 0.4, 16]} />
            <Mat color="#0f172a" metalness={0.3} roughness={0.8} {...shared} />
          </mesh>
        ))}
      </group>
    );
  }

  // Steel L-Bracket (NEMA 17 / JGA25)
  const t = 3.0;
  return (
    <group>
      {/* Base plate */}
      <mesh position={[0, 0, -height / 2 + t / 2]}>
        <boxGeometry args={[length, width, t]} />
        <Mat color="#1f2937" metalness={0.72} roughness={0.38} {...shared} />
      </mesh>
      {/* Upright motor flange */}
      <mesh position={[-length / 2 + t / 2, 0, 0]}>
        <boxGeometry args={[t, width, height]} />
        <Mat color="#1f2937" metalness={0.72} roughness={0.38} {...shared} />
      </mesh>
      {/* Side gusset ribs */}
      {[-width / 2 + 1.5, width / 2 - 1.5].map((gy, i) => (
        <mesh key={i} position={[-length * 0.15, gy, -height * 0.15]}>
          <boxGeometry args={[length * 0.55, 2.5, height * 0.55]} />
          <Mat color="#334155" metalness={0.72} roughness={0.38} {...shared} />
        </mesh>
      ))}
      {/* Pilot bore ring on upright face */}
      <mesh position={[-length / 2 + t / 2, 0, 4.0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[id.includes("nema17") ? 11.2 : 6.0, id.includes("nema17") ? 11.2 : 6.0, t + 0.6, 24]} />
        <Mat color="#09090b" metalness={0.3} roughness={0.8} {...shared} />
      </mesh>
    </group>
  );
}

/* ---------- 14. Batteries (2S 18650 Holder & 3S LiPo XT60 Pack) ---------- */
function BatteryModel(p: ModelProps) {
  const { length, width, height } = p.item.dimensions_mm;
  const id = p.item.ref_id.toLowerCase();
  const shared = { isColliding: p.isColliding, isSelected: p.isSelected, wireframe: p.wireframe, clips: p.clips, clipIntersection: p.clipIntersection, xray: p.xray };

  if (id.includes("18650")) {
    return (
      <group>
        {/* Black ABS 2S holder tray */}
        <mesh position={[0, 0, -height / 2 + 4.0]}>
          <boxGeometry args={[length, width, 8.0]} />
          <Mat color="#18181b" metalness={0.15} roughness={0.65} {...shared} />
        </mesh>
        {/* Twin vivid blue 18650 cylindrical cells */}
        {[-9.3, 9.3].map((cy, i) => (
          <mesh key={i} position={[0, cy, 0.5]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[9.0, 9.0, 65.0, 24]} />
            <Mat color="#2563eb" metalness={0.32} roughness={0.32} {...shared} />
          </mesh>
        ))}
      </group>
    );
  }

  // 3S LiPo Pack with iconic Yellow XT60 plug
  return (
    <group>
      <mesh>
        <boxGeometry args={[length, width, height]} />
        <Mat color="#1e3a8a" metalness={0.25} roughness={0.38} {...shared} />
      </mesh>
      {/* Black end-wrap tape */}
      {[-length / 2 + 6, length / 2 - 6].map((ex, i) => (
        <mesh key={i} position={[ex, 0, 0]}>
          <boxGeometry args={[12.2, width + 0.4, height + 0.4]} />
          <Mat color="#09090b" metalness={0.1} roughness={0.7} {...shared} />
        </mesh>
      ))}
      {/* Yellow XT60 Connector */}
      <mesh position={[length / 2 + 8.0, -5.0, 0]}>
        <boxGeometry args={[14.0, 15.5, 8.0]} />
        <Mat color="#facc15" metalness={0.18} roughness={0.4} {...shared} />
      </mesh>
      {/* White JST-XH Balance Plug */}
      <mesh position={[length / 2 + 5.5, 8.5, 0]}>
        <boxGeometry args={[9.0, 10.5, 5.5]} />
        <Mat color="#f8fafc" metalness={0.1} roughness={0.5} {...shared} />
      </mesh>
    </group>
  );
}

/**
 * Renders a realistic multi-material, datasheet-exact 3D assembly model for built-in
 * robotics hardware items. Returns null for imported external .STEP/.STL files or custom parts
 * so they render their exact OpenCascade B-Rep mesh.
 */
export function BuiltinHardwareVisualModel(props: ModelProps) {
  const { item } = props;
  if (item.source !== "hardware") return null;
  // Imported external CAD files always start with "imp_" -> render their true imported B-Rep mesh!
  if (item.ref_id.startsWith("imp_")) return null;

  const id = item.ref_id.toLowerCase();
  const cat = item.category;

  if (id.includes("caster")) return <BallCasterModel {...props} />;
  if (id.includes("mecanum")) return <MecanumWheelModel {...props} />;
  if (id.includes("wheel_65")) return <DriveWheel65Model {...props} />;
  if (cat === "bearing" || id.includes("608")) return <Bearing608Model {...props} />;
  if (id.includes("nema17_stepper") || (cat === "motor" && id.includes("nema"))) return <Nema17Model {...props} />;
  if (id.includes("n20")) return <N20MotorModel {...props} />;
  if (cat === "motor") return <Jga25MotorModel {...props} />;
  if (cat === "actuator") return <ServoModel {...props} />;
  if (id.includes("hcsr04")) return <HcSr04Model {...props} />;
  if (id.includes("rplidar")) return <RplidarModel {...props} />;
  if (id.includes("l298n")) return <L298nDriverModel {...props} />;
  if (cat === "frame") return <FrameModel {...props} />;
  if (cat === "battery") return <BatteryModel {...props} />;
  if (cat === "board" || cat === "sensor" || cat === "driver") return <BoardModel {...props} />;

  return null;
}
