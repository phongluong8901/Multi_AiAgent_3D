import type {
  AssemblySceneItem,
  AssemblyWireRoute,
  CadPartDocument,
} from "../types/robocad";
import type { DisplayUnit, PaperSheetId, TitleBlockMeta } from "../utils/units";

export interface FullRobotTemplate {
  id: string;
  name: string;
  subtitle: string;
  badge: string;
  description: string;
  highlights: string[];
  mjcfEndpoint?: string;
  stats?: { cadParts: number; assemblyItems: number; wires: number };
  unit: DisplayUnit;
  paperSheet: PaperSheetId;
  titleBlock: TitleBlockMeta;
  parts: CadPartDocument[];
  assemblyItems: AssemblySceneItem[];
  assemblyWires: AssemblyWireRoute[];
}

export function createMicroDuckTemplate(): FullRobotTemplate {
  // Toàn bộ 16 chi tiết Tab 1 (CAD 2D) & Tab 2 (SolidWorks 3D) và 67 thành phần Tab 3
  // được nạp trực tiếp từ bộ MJCF + STL chính hãng trong library/templates/microduck/
  return {
    id: "microduck_official",
    name: "MicroDuck (Chính hãng Pollen Robotics)",
    subtitle: "16 bản vẽ 2D/3D bóc từ STL gốc • 67 thành phần 3D • 15x XL330 • Pin NP-F550 • 820.7g",
    badge: "CHÍNH HÃNG STL",
    mjcfEndpoint: "/api/templates/microduck-official?pose=STAND",
    stats: { cadParts: 16, assemblyItems: 67, wires: 18 },
    description:
      "Nạp đồng bộ cả 3 Tab trực tiếp từ kho chính thức github.com/pollen-robotics/microduck_rl (STL CC BY-NC-SA 4.0): Tab 1 tự trích biên dạng 2D & lỗ xuyên thật từ 16 file .stl gốc; Tab 2 hiển thị đúng khối 3D .stl điêu khắc gốc kèm vật lý chuẩn (và cho phép chuyển sang chỉnh sửa OpenCascade B-Rep); Tab 3 lắp đủ 67 chi tiết STL + 15 servo XL330 + 18 dây điện 3D + đổi tư thế STAND/INIT/SIT/FOLD.",
    highlights: [
      "Tab 1: 16 bản vẽ 2D bóc trực tiếp từ STL gốc (vỏ đầu, mỏ vịt, hàm, thân, đùi, bàn chân, đế TPU)",
      "Tab 2: Hiển thị đúng khối 3D STL gốc từ GitHub + vật lý thật, hỗ trợ chuyển sang sửa B-Rep 2D",
      "Tab 3: 67 chi tiết STL thật (15x XL330, 10x vòng bi, pin NP-F550) + 18 dây điện 3D",
      "Hỗ trợ Phân rã 3D, Mặt cắt chéo 1/4 SolidWorks và đổi tư thế STAND / INIT / SIT / FOLD",
    ],
    unit: "mm",
    paperSheet: "A4_L",
    titleBlock: {
      drawingCode: "MD-POLLEN-01",
      drawingTitle: "POLLEN ROBOTICS MICRODUCK (OFFICIAL)",
      author: "Pollen Robotics / RoboCAD Studio",
      scale: "1:1",
      revision: "Rev 2026-12",
      date: new Date().toISOString().slice(0, 10),
      standardNote: "CC BY-NC-SA 4.0 | ISO 2768-mK",
    },
    parts: [],
    assemblyItems: [],
    assemblyWires: [],
  };
}

export function createSlamRoverTemplate(): FullRobotTemplate {
  const parts: CadPartDocument[] = [
    {
      id: "rv_base_plate",
      name: "Khung đáy Rover (Base Deck)",
      color: "#38bdf8",
      sketches: [
        {
          id: "sk_rv_base",
          name: "Phác thảo Khung đáy",
          entities: [
            { id: "rb_main", type: "rect", op: "add", x: 0, y: 0, width: 190, height: 130, corner_radius: 16, rotation_deg: 0 },
            { id: "rb_slot", type: "slot", op: "cut", x: 0, y: 0, length: 44, height: 14, rotation_deg: 0 },
            { id: "rb_h1", type: "iso_hole", op: "cut", x: -75, y: 48, thread_size: "M3", hole_fit: "clearance_normal" },
            { id: "rb_h2", type: "iso_hole", op: "cut", x: 75, y: 48, thread_size: "M3", hole_fit: "clearance_normal" },
            { id: "rb_h3", type: "iso_hole", op: "cut", x: -75, y: -48, thread_size: "M3", hole_fit: "clearance_normal" },
            { id: "rb_h4", type: "iso_hole", op: "cut", x: 75, y: -48, thread_size: "M3", hole_fit: "clearance_normal" },
          ],
        },
      ],
      activeSketchId: "sk_rv_base",
      features: [
        { id: "f_rb1", name: "Đùn tấm đáy (5mm)", type: "extrude_boss", sketch_id: "sk_rv_base", plane: "XY", height_mm: 5, z_offset_mm: 0, symmetric: false, apply_sketch_cuts: true },
        { id: "f_rb2", name: "Bo mép trên (1.2mm)", type: "fillet", radius_mm: 1.2, edges: "top" },
      ],
      placedAccessories: [],
      materialId: "Acrylic_PMMA_Laser",
      process: "laser_cut",
      infill: 1.0,
      orientation: "XY",
      applyTolerance: true,
      kerfMm: 0.15,
      nozzleMm: 0.4,
      toolDiameterMm: 3.175,
      cadResponse: null,
    },
    {
      id: "rv_top_deck",
      name: "Tấm tầng 2 (Giá LiDAR)",
      color: "#8b5cf6",
      sketches: [
        {
          id: "sk_rv_top",
          name: "Phác thảo Tầng 2",
          entities: [
            { id: "rt_main", type: "rect", op: "add", x: 0, y: 0, width: 170, height: 118, corner_radius: 14, rotation_deg: 0 },
            { id: "rt_hole", type: "circle", op: "cut", x: -45, y: 0, radius: 10 },
            { id: "rt_h1", type: "iso_hole", op: "cut", x: -75, y: 48, thread_size: "M3", hole_fit: "clearance_normal" },
            { id: "rt_h2", type: "iso_hole", op: "cut", x: 75, y: 48, thread_size: "M3", hole_fit: "clearance_normal" },
            { id: "rt_h3", type: "iso_hole", op: "cut", x: -75, y: -48, thread_size: "M3", hole_fit: "clearance_normal" },
            { id: "rt_h4", type: "iso_hole", op: "cut", x: 75, y: -48, thread_size: "M3", hole_fit: "clearance_normal" },
          ],
        },
      ],
      activeSketchId: "sk_rv_top",
      features: [
        { id: "f_rt1", name: "Đùn tầng 2 (4mm)", type: "extrude_boss", sketch_id: "sk_rv_top", plane: "XY", height_mm: 4, z_offset_mm: 0, symmetric: false, apply_sketch_cuts: true },
      ],
      placedAccessories: [],
      materialId: "Acrylic_PMMA_Laser",
      process: "laser_cut",
      infill: 1.0,
      orientation: "XY",
      applyTolerance: true,
      kerfMm: 0.15,
      nozzleMm: 0.4,
      toolDiameterMm: 3.175,
      cadResponse: null,
    },
  ];

  const assemblyItems: AssemblySceneItem[] = [
    { uid: "rv_base", source: "custom_part", ref_id: "rv_base_plate", name: "Khung đáy Rover", category: "custom_part", pos_mm: [0, 0, 30], rot_deg: [0, 0, 0], dimensions_mm: { length: 190, width: 130, height: 5 }, mass_g: 130, heat_w: 0, unit_price_usd: 0, color: "#38bdf8" },
    // 2 Motors JGA25-370 under rear chassis
    { uid: "rv_mot_l", source: "hardware", ref_id: "jga25_370_motor", name: "Động cơ Trái (JGA25-370)", category: "motor", pos_mm: [-38, 36, 16], rot_deg: [0, 0, 90], dimensions_mm: { length: 54, width: 25, height: 25 }, mass_g: 95, heat_w: 3.2, unit_price_usd: 9.8, color: "#6366f1" },
    { uid: "rv_mot_r", source: "hardware", ref_id: "jga25_370_motor", name: "Động cơ Phải (JGA25-370)", category: "motor", pos_mm: [-38, -36, 16], rot_deg: [0, 0, -90], dimensions_mm: { length: 54, width: 25, height: 25 }, mass_g: 95, heat_w: 3.2, unit_price_usd: 9.8, color: "#6366f1" },
    // 2 Drive Wheels 65mm + Front Ball Caster 25mm
    { uid: "rv_whl_l", source: "hardware", ref_id: "wheel_65mm_tpu", name: "Bánh xe Trái 65mm", category: "wheel", pos_mm: [-38, 80, 32.5], rot_deg: [0, 0, 0], dimensions_mm: { length: 65, width: 26, height: 65 }, mass_g: 38, heat_w: 0, unit_price_usd: 4.2, color: "#334155" },
    { uid: "rv_whl_r", source: "hardware", ref_id: "wheel_65mm_tpu", name: "Bánh xe Phải 65mm", category: "wheel", pos_mm: [-38, -80, 32.5], rot_deg: [0, 0, 0], dimensions_mm: { length: 65, width: 26, height: 65 }, mass_g: 38, heat_w: 0, unit_price_usd: 4.2, color: "#334155" },
    { uid: "rv_caster", source: "hardware", ref_id: "caster_wheel_25mm", name: "Bánh đa hướng trước (Caster)", category: "wheel", pos_mm: [70, 0, 14.5], rot_deg: [0, 0, 0], dimensions_mm: { length: 32, width: 32, height: 28 }, mass_g: 42, heat_w: 0, unit_price_usd: 2.4, color: "#94a3b8" },
    // Deck 1 Electronics: 3S LiPo + L298N + Orange Pi Zero 3 + HC-SR04
    { uid: "rv_lipo", source: "hardware", ref_id: "lipo_3s_2200mah", name: "Pin LiPo 3S 2200mAh", category: "battery", pos_mm: [-34, -30, 48], rot_deg: [0, 0, 0], dimensions_mm: { length: 105, width: 34, height: 24 }, mass_g: 185, heat_w: 2.0, unit_price_usd: 18.5, color: "#eab308" },
    { uid: "rv_l298n", source: "hardware", ref_id: "l298n_driver", name: "Mạch cầu H L298N", category: "driver", pos_mm: [-42, 26, 49.5], rot_deg: [0, 0, 0], dimensions_mm: { length: 43, width: 43, height: 27 }, mass_g: 26, heat_w: 4.5, unit_price_usd: 3.2, color: "#ec4899" },
    { uid: "rv_opi", source: "hardware", ref_id: "orange_pi_zero3", name: "Orange Pi Zero 3 (ROS2/SLAM)", category: "board", pos_mm: [42, 0, 45], rot_deg: [0, 0, 0], dimensions_mm: { length: 55, width: 50, height: 18 }, mass_g: 32, heat_w: 3.2, unit_price_usd: 22.0, color: "#10b981" },
    { uid: "rv_us", source: "hardware", ref_id: "hcsr04_ultrasonic", name: "Cảm biến siêu âm HC-SR04", category: "sensor", pos_mm: [92, 0, 47], rot_deg: [0, 0, -90], dimensions_mm: { length: 45, width: 15, height: 20 }, mass_g: 9, heat_w: 0.1, unit_price_usd: 1.5, color: "#06b6d4" },
    // 4 Standoffs + Deck 2 + RPLIDAR A1M8
    ...[
      [-75, 48, "1"],
      [75, 48, "2"],
      [-75, -48, "3"],
      [75, -48, "4"],
    ].map(([sx, sy, idx]) => ({
      uid: `rv_so_${idx}`,
      source: "accessory" as const,
      ref_id: "standoff_m3x35",
      name: `Trụ đồng tầng 2 #${idx}`,
      category: "accessory",
      pos_mm: [Number(sx), Number(sy), 53] as [number, number, number],
      rot_deg: [0, 0, 0] as [number, number, number],
      dimensions_mm: { length: 5.5, width: 5.5, height: 34 },
      mass_g: 2.0,
      heat_w: 0,
      unit_price_usd: 0.25,
      color: "#d97706",
    })),
    { uid: "rv_top", source: "custom_part", ref_id: "rv_top_deck", name: "Tấm tầng 2 (Giá LiDAR)", category: "custom_part", pos_mm: [0, 0, 71], rot_deg: [0, 0, 0], dimensions_mm: { length: 170, width: 118, height: 4 }, mass_g: 92, heat_w: 0, unit_price_usd: 0, color: "#8b5cf6" },
    { uid: "rv_lidar", source: "hardware", ref_id: "rplidar_a1", name: "LiDAR 360° RPLIDAR A1M8", category: "sensor", pos_mm: [14, 0, 103.5], rot_deg: [0, 0, 0], dimensions_mm: { length: 96.8, width: 70.3, height: 55.6 }, mass_g: 170, heat_w: 2.5, unit_price_usd: 99.0, color: "#06b6d4" },
  ];

  const assemblyWires: AssemblyWireRoute[] = [
    { uid: "rw_p1", name: "Nguồn +11.1V (LiPo -> L298N)", wire_type: "power_pos", from_uid: "rv_lipo", to_uid: "rv_l298n", color: "#ef4444", diameter_mm: 2.4, slack_mm: 10 },
    { uid: "rw_p2", name: "GND (LiPo -> L298N)", wire_type: "power_gnd", from_uid: "rv_lipo", to_uid: "rv_l298n", color: "#1e293b", diameter_mm: 2.4, slack_mm: 9 },
    { uid: "rw_p3", name: "Nguồn 5V (L298N -> Orange Pi)", wire_type: "power_pos", from_uid: "rv_l298n", to_uid: "rv_opi", color: "#ef4444", diameter_mm: 1.8, slack_mm: 8 },
    { uid: "rw_ml", name: "Dây Motor Trái (L298N -> JGA25 T)", wire_type: "servo_bus", from_uid: "rv_l298n", to_uid: "rv_mot_l", color: "#f97316", diameter_mm: 2.0, slack_mm: -8 },
    { uid: "rw_mr", name: "Dây Motor Phải (L298N -> JGA25 P)", wire_type: "servo_bus", from_uid: "rv_l298n", to_uid: "rv_mot_r", color: "#eab308", diameter_mm: 2.0, slack_mm: -8 },
    { uid: "rw_us", name: "Tín hiệu siêu âm (OPI -> HC-SR04)", wire_type: "signal_i2c", from_uid: "rv_opi", to_uid: "rv_us", color: "#38bdf8", diameter_mm: 1.4, slack_mm: 6 },
    { uid: "rw_lid", name: "Cáp USB-UART (OPI -> RPLIDAR)", wire_type: "camera_csi", from_uid: "rv_opi", to_uid: "rv_lidar", color: "#a855f7", diameter_mm: 2.0, slack_mm: 14 },
  ];

  return {
    id: "rover_slam_2deck",
    name: "Rover Tự Hành SLAM 2 Tầng (RPLIDAR + Orange Pi)",
    subtitle: "2 khung cắt Laser + 2 Motor JGA25 + L298N + Orange Pi Zero 3 + RPLIDAR A1 + 7 dây điện 3D",
    badge: "MẪU ROVER SLAM",
    description:
      "Bản mẫu robot tự hành 2 tầng có đầy đủ tấm đáy/tầng 2 chỉnh sửa được ở Tab 1-2, hệ truyền động 2 bánh + bánh đa hướng Ball Caster, mạch cầu H L298N, Orange Pi Zero 3, cảm biến siêu âm HC-SR04, LiDAR 360° RPLIDAR A1M8 và hệ dây điện 3D.",
    highlights: [
      "2 tấm khung cắt Laser chỉnh sửa ở Tab 1 & Tab 2",
      "Orange Pi Zero 3 + L298N + RPLIDAR A1M8 + HC-SR04",
      "2x JGA25-370 + Bánh 65mm + Ball Caster 25mm + LiPo 3S",
      "7 tuyến dây điện 3D kết nối đầy đủ",
    ],
    unit: "mm",
    paperSheet: "A3_L",
    titleBlock: {
      drawingCode: "RV-SLAM-02",
      drawingTitle: "ROVER TỰ HÀNH SLAM 2 TẦNG",
      author: "RoboCAD Studio Template",
      scale: "1:1",
      revision: "Rev 1.0",
      date: new Date().toISOString().slice(0, 10),
      standardNote: "ISO 2768-mK",
    },
    parts,
    assemblyItems,
    assemblyWires,
  };
}

export function createOrionQuadrupedTemplate(): FullRobotTemplate {
  // Toàn bộ 13 bản vẽ 2D/3D (3 hình chiếu + 3D Iso + 3 mặt cắt + dò lỗ) và 21 khối STL lắp ghép 12-DOF
  // được nạp trực tiếp từ kho chính thức github.com/AshishA26/Orion-Quadruped (library/templates/orion_quadruped/)
  return {
    id: "orion_quadruped",
    name: "Orion Quadruped 12-DOF (Chính hãng GitHub)",
    subtitle: "13 bản vẽ kỹ thuật 3 mặt + 3D bóc từ STL gốc • 21 thành phần 3D • 12-DOF • LiDAR + Stereo Cam • 2.76 kg",
    badge: "CHÍNH HÃNG URDF",
    mjcfEndpoint: "/api/templates/mjcf/orion_quadruped?pose=STAND",
    stats: { cadParts: 13, assemblyItems: 21, wires: 6 },
    description:
      "Chó robot 4 chân 12 bậc tự do (12-DOF) nạp trực tiếp từ github.com/AshishA26/Orion-Quadruped (SolidWorks -> ROS2 URDF + 21 file .STL gốc): Tab 1 dùng chung thuật toán bóc 3 hình chiếu vuông góc + 3D Isometric + 3 mặt cắt + tự dò lỗ & đo thành vỏ cho khung thân Jetson Orin, nắp lưng, LiDAR, cụm vai/đùi/cẳng chân; Tab 2 xem & cắt chéo từng khối 3D; Tab 3 lắp ghép đủ 21 chi tiết + 6 dây bus & đổi tư thế STAND / CROUCH / SIT / ZERO.",
    highlights: [
      "Tab 1: 13 bản vẽ kỹ thuật 3 mặt + 3D bóc tự động từ STL thật (Khung thân 400x190x106.7mm - 32 lỗ, Nắp, LiDAR, Đùi/Cẳng chân)",
      "Tab 2: Khối 3D STL gốc xuất từ SolidWorks + Mặt cắt chéo 1/4 + Xuất DXF 1:1 / STL / STEP",
      "Tab 3: Cụm lắp ghép 12-DOF đầy đủ 21 thành phần STL + 6 dây bus nguồn/LiDAR/CSI + Kiểm tra trọng tâm",
      "Hỗ trợ Phân rã 3D, Mặt cắt chéo SolidWorks và đổi tư thế động học STAND / CROUCH / SIT / ZERO",
    ],
    unit: "mm",
    paperSheet: "A3_L",
    titleBlock: {
      drawingCode: "ORION-Q12-01",
      drawingTitle: "ORION QUADRUPED 12-DOF (OFFICIAL URDF)",
      author: "AshishA26 / RoboCAD Studio",
      scale: "1:1",
      revision: "Rev 2026-12",
      date: new Date().toISOString().slice(0, 10),
      standardNote: "ROS2 URDF / SolidWorks | ISO 2768-mK",
    },
    parts: [],
    assemblyItems: [],
    assemblyWires: [],
  };
}

export const ROBOT_TEMPLATES: FullRobotTemplate[] = [
  createMicroDuckTemplate(),
  createOrionQuadrupedTemplate(),
  createSlamRoverTemplate(),
];
