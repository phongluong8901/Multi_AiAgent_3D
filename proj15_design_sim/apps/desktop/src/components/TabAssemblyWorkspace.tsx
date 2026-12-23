import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import {
  AlertTriangle,
  ArrowDownToLine,
  Box,
  Cable,
  Sparkles,
  CheckCircle2,
  Copy,
  Cpu,
  Crosshair,
  Download,
  Expand,
  Eye,
  EyeOff,
  FileUp,
  FlipHorizontal2,
  FlipVertical2,
  Focus,
  Grid,
  Layers,
  Link2,
  Lock,
  Magnet,
  Maximize2,
  Moon,
  MousePointer2,
  Move,
  Package,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Scissors,
  Search,
  Settings2,
  ShieldCheck,
  Sun,
  Trash2,
  Undo2,
  Unlock,
  X,
} from "lucide-react";
import {
  CadViewport,
  CaliperMeasurement,
  CameraPreset,
  DEFAULT_SECTION_CONFIG,
  DisplayStyle,
  ExplodeMode,
  GizmoMode,
  SectionConfig,
  SectionMode,
  ViewportTheme,
} from "./CadViewport";
import { ExternalCadImportModal, HardwareLibraryModal } from "./LibraryDrawers";
import {
  computeFaceMateTransform,
  type AssemblyFacePick,
  type FaceMateMode,
} from "../utils/assemblyFaceMate";
import type {
  AssemblyMateConstraint,
  AssemblySceneItem,
  AssemblyWireRoute,
  CadMeshData,
  CadPartDocument,
  HardwarePartManifest,
  LibraryAccessoryItem,
} from "../types/robocad";
import { DISPLAY_UNITS, DisplayUnit, formatUnit, fromMm, toMm } from "../utils/units";

import { API_BASE, saveExportBlob } from "../utils/desktopBridge";

const CATEGORY_COLORS: Record<string, string> = {
  board: "#10b981",
  motor: "#6366f1",
  actuator: "#f59e0b",
  driver: "#ec4899",
  sensor: "#06b6d4",
  frame: "#94a3b8",
  battery: "#eab308",
  wheel: "#334155",
  bearing: "#94a3b8",
  accessory: "#d97706",
};

interface WorldAabb {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  cx: number;
  cy: number;
  cz: number;
}

function computeItemWorldAabb(item: AssemblySceneItem): WorldAabb {
  const deg = Math.PI / 180;
  const euler = new THREE.Euler(
    item.rot_deg[0] * deg,
    item.rot_deg[1] * deg,
    item.rot_deg[2] * deg,
    "XYZ"
  );
  const mat = new THREE.Matrix4().makeRotationFromEuler(euler);
  const pos = new THREE.Vector3(item.pos_mm[0], item.pos_mm[1], item.pos_mm[2]);
  const v = new THREE.Vector3();

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  // Use mesh vertices for custom/imported/MJCF parts; exact datasheet dimensions for built-in visual models
  const useMeshVerts =
    (item.source === "custom_part" ||
      item.ref_id.startsWith("imp_") ||
      item.ref_id.startsWith("mjcf_")) &&
    item.meshData &&
    item.meshData.vertices.length >= 3;

  if (useMeshVerts && item.meshData) {
    const verts = item.meshData.vertices;
    const step = verts.length > 900 ? Math.max(1, Math.floor(verts.length / 900)) : 1;
    for (let i = 0; i < verts.length; i += 3 * step) {
      v.set(verts[i], verts[i + 1], verts[i + 2]).applyMatrix4(mat).add(pos);
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
      if (v.z < minZ) minZ = v.z;
      if (v.z > maxZ) maxZ = v.z;
    }
  } else {
    const hx = item.dimensions_mm.length / 2;
    const hy = item.dimensions_mm.width / 2;
    const hz = item.dimensions_mm.height / 2;
    const corners: [number, number, number][] = [
      [-hx, -hy, -hz],
      [hx, -hy, -hz],
      [-hx, hy, -hz],
      [hx, hy, -hz],
      [-hx, -hy, hz],
      [hx, -hy, hz],
      [-hx, hy, hz],
      [hx, hy, hz],
    ];
    for (const [cx, cy, cz] of corners) {
      v.set(cx, cy, cz).applyMatrix4(mat).add(pos);
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
      if (v.z < minZ) minZ = v.z;
      if (v.z > maxZ) maxZ = v.z;
    }
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    cz: (minZ + maxZ) / 2,
  };
}

interface CollisionPair {
  uidA: string;
  uidB: string;
  nameA: string;
  nameB: string;
  ox: number;
  oy: number;
  oz: number;
  volMm3: number;
}

export interface ProjectedHoleSpec {
  x: number;
  y: number;
  thread_size: string;
}

interface Props {
  parts: CadPartDocument[];
  hardwareParts: HardwarePartManifest[];
  libraryItems: LibraryAccessoryItem[];
  assemblyItems: AssemblySceneItem[];
  onUpdateAssemblyItems: (next: AssemblySceneItem[]) => void;
  assemblyWires: AssemblyWireRoute[];
  onUpdateAssemblyWires: (next: AssemblyWireRoute[]) => void;
  mates?: AssemblyMateConstraint[];
  onUpdateMates?: (next: AssemblyMateConstraint[]) => void;
  onOpenTemplates: () => void;
  activeMjcfPose?: string;
  activeMjcfPoses?: string[];
  onSwitchMjcfPose?: (pose: string) => void;
  onProjectMountingHoles: (targetPartId: string, holes: ProjectedHoleSpec[], sourceName: string) => void;
  unit: DisplayUnit;
  onRefreshLibraries: () => Promise<void>;
  onStatus: (msg: string) => void;
}

type CatalogTab = "custom" | "board" | "motor" | "sensor_driver" | "frame" | "power" | "acc";

export function TabAssemblyWorkspace({
  parts,
  hardwareParts,
  libraryItems,
  assemblyItems,
  onUpdateAssemblyItems,
  assemblyWires,
  onUpdateAssemblyWires,
  mates: controlledMates,
  onUpdateMates,
  onOpenTemplates,
  activeMjcfPose = "STAND",
  activeMjcfPoses = [],
  onSwitchMjcfPose,
  onProjectMountingHoles,
  unit,
  onRefreshLibraries,
  onStatus,
}: Props) {
  const [selectedUid, setSelectedUid] = useState<string | null>(assemblyItems[0]?.uid ?? null);
  const [catalogTab, setCatalogTab] = useState<CatalogTab>("board");
  const [searchQuery, setSearchQuery] = useState("");
  const [showHardwareModal, setShowHardwareModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [mateRefUid, setMateRefUid] = useState<string>("");
  const [holeTargetPartId, setHoleTargetPartId] = useState<string>(parts[0]?.id ?? "");

  // Interactive 3D Gizmo, Snap, SolidWorks Exploded View & Oblique Section View
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>("translate");
  const [gizmoSnapMm, setGizmoSnapMm] = useState<number>(1);
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [explodeMode, setExplodeMode] = useState<ExplodeMode>("radial");
  const [showExplodeLines, setShowExplodeLines] = useState<boolean>(true);
  const [explodePlaying, setExplodePlaying] = useState<boolean>(false);
  const [showExplodePanel, setShowExplodePanel] = useState<boolean>(false);

  const [sectionConfig, setSectionConfig] = useState<SectionConfig>(DEFAULT_SECTION_CONFIG);
  const [showSectionPanel, setShowSectionPanel] = useState<boolean>(false);

  const [undoStack, setUndoStack] = useState<AssemblySceneItem[][]>([]);
  const [redoStack, setRedoStack] = useState<AssemblySceneItem[][]>([]);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("iso");
  const [cameraPresetTick, setCameraPresetTick] = useState(0);
  const [displayStyle, setDisplayStyle] = useState<DisplayStyle>("shaded_edges");
  const [viewportTheme, setViewportTheme] = useState<ViewportTheme>("dark");
  const [showGrid, setShowGrid] = useState(true);
  const [treeSearch, setTreeSearch] = useState("");
  const [customFocus, setCustomFocus] = useState<{ center: [number, number, number]; size: number } | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ uid: string; x: number; y: number } | null>(null);
  const [caliperEnabled, setCaliperEnabled] = useState(false);

  // SolidWorks 3D Face-to-Face Mate Picking
  const [faceMateMode, setFaceMateMode] = useState(false);
  const [facePickA, setFacePickA] = useState<AssemblyFacePick | null>(null);
  const [facePickB, setFacePickB] = useState<AssemblyFacePick | null>(null);
  const [faceMateType, setFaceMateType] = useState<FaceMateMode>("coincident");
  const [faceMateOffsetMm, setFaceMateOffsetMm] = useState<number>(0);
  const [faceMateSpinDeg, setFaceMateSpinDeg] = useState<number>(0);
  const [faceMateAlignPoint, setFaceMateAlignPoint] = useState<boolean>(true);
  const [faceMateBaseSnapshot, setFaceMateBaseSnapshot] = useState<{
    uid: string;
    pos_mm: [number, number, number];
    rot_deg: [number, number, number];
  } | null>(null);

  const applyFaceMateTransform = (
    pA: AssemblyFacePick,
    pB: AssemblyFacePick,
    mode: FaceMateMode,
    offsetMm: number,
    spinDeg: number,
    alignPoint: boolean,
    snapshot: { uid: string; pos_mm: [number, number, number]; rot_deg: [number, number, number] } | null
  ) => {
    const rawItemA = assemblyItems.find((x) => x.uid === pA.uid);
    if (!rawItemA) return;
    const baseItemA: AssemblySceneItem =
      snapshot && snapshot.uid === pA.uid
        ? { ...rawItemA, pos_mm: snapshot.pos_mm, rot_deg: snapshot.rot_deg }
        : rawItemA;
    const res = computeFaceMateTransform({
      itemA: baseItemA,
      pickA: pA,
      pickB: pB,
      mode,
      offsetMm,
      spinDeg,
      alignPoint,
    });
    patchItem(pA.uid, res);
  };

  const handlePickAssemblyFace = (pick: AssemblyFacePick) => {
    if (!facePickA || (facePickA && facePickB)) {
      const itA = assemblyItems.find((x) => x.uid === pick.uid);
      setFacePickA(pick);
      setFacePickB(null);
      setSelectedUid(pick.uid);
      setFaceMateSpinDeg(0);
      setFaceMateOffsetMm(0);
      setFaceMateBaseSnapshot(
        itA ? { uid: itA.uid, pos_mm: [...itA.pos_mm], rot_deg: [...itA.rot_deg] } : null
      );
      onStatus(`Đã chọn Mặt 1 trên "${pick.itemName}" — hãy nhấp vào Mặt 2 trên chi tiết chuẩn để áp ghép.`);
      return;
    }
    if (pick.uid === facePickA.uid) {
      setFacePickA(pick);
      onStatus(`Đã cập nhật Mặt 1 trên "${pick.itemName}" — hãy nhấp vào chi tiết thứ 2.`);
      return;
    }
    setFacePickB(pick);
    applyFaceMateTransform(
      facePickA,
      pick,
      faceMateType,
      faceMateOffsetMm,
      faceMateSpinDeg,
      faceMateAlignPoint,
      faceMateBaseSnapshot
    );
    onStatus(
      `Đã ghép mặt "${facePickA.itemName}" vào "${pick.itemName}" — chỉnh Offset / Đồng phẳng / Xoay 90° hoặc Lưu khớp cứng.`
    );
  };

  const resetFaceMatePicks = () => {
    setFacePickA(null);
    setFacePickB(null);
    setFaceMateBaseSnapshot(null);
    setFaceMateOffsetMm(0);
    setFaceMateSpinDeg(0);
  };

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [ctxMenu]);
  const [caliper, setCaliper] = useState<CaliperMeasurement>({ p1: null, p2: null });
  const [showCom, setShowCom] = useState(true);
  const [showWires, setShowWires] = useState(true);
  const [wireFromUid, setWireFromUid] = useState("");
  const [wireToUid, setWireToUid] = useState("");
  const [wireType, setWireType] = useState<AssemblyWireRoute["wire_type"]>("power_pos");
  const [meshColBusy, setMeshColBusy] = useState(false);
  const [meshColResult, setMeshColResult] = useState<{
    backend: string;
    checked_count: number;
    collision_count: number;
    tolerance_mm: number;
    collisions: Array<{
      uid_a: string;
      uid_b: string;
      name_a: string;
      name_b: string;
      contact_point_mm: [number, number, number];
      penetration_depth_mm: number;
    }>;
  } | null>(null);
  const [bomExportBusy, setBomExportBusy] = useState(false);
  const [export3dBusy, setExport3dBusy] = useState(false);
  const [internalMates, setInternalMates] = useState<AssemblyMateConstraint[]>([]);
  const mates = controlledMates ?? internalMates;
  const setMates = (
    updater: AssemblyMateConstraint[] | ((prev: AssemblyMateConstraint[]) => AssemblyMateConstraint[])
  ) => {
    const next = typeof updater === "function" ? updater(mates) : updater;
    if (onUpdateMates) onUpdateMates(next);
    else setInternalMates(next);
  };
  const [sweepBusy, setSweepBusy] = useState(false);
  const [sweepReport, setSweepReport] = useState<string | null>(null);
  const [solverBusy, setSolverBusy] = useState(false);
  const [solverReport, setSolverReport] = useState<{
    residual_mm: number;
    iterations: number;
    estimated_dof: number;
    over_constrained: boolean;
    conflicts: Array<{ message: string }>;
  } | null>(null);
  const [newMateKind, setNewMateKind] = useState<"coincident" | "concentric" | "distance" | "revolute">("coincident");
  const [newMateAxis, setNewMateAxis] = useState<"X" | "Y" | "Z">("Z");
  const [newMateDist, setNewMateDist] = useState<number>(10);

  const runMateSolver = async () => {
    if (assemblyItems.length < 2 || mates.length === 0) {
      onStatus("[WARN] Cần ít nhất 2 chi tiết và 1 ràng buộc Mate để chạy bộ giải.");
      return;
    }
    setSolverBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/assembly/solve-mates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parts: assemblyItems.map((it) => ({
            uid: it.uid,
            name: it.name,
            pos_mm: it.pos_mm,
            rot_deg: it.rot_deg,
            dimensions_mm: it.dimensions_mm,
          })),
          mates: mates.map((m) => ({
            ...m,
            distance_mm: m.distanceMm ?? 10,
            offset_mm: m.offsetMm ?? 0,
            angle_deg: m.angleDeg,
          })),
          max_iters: 24,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const out = await res.json();
      const solvedMap = new Map<string, { pos_mm: [number, number, number]; rot_deg: [number, number, number] }>();
      for (const sp of out.solved_parts || []) {
        solvedMap.set(sp.uid, { pos_mm: sp.pos_mm, rot_deg: sp.rot_deg });
      }
      const nextItems = assemblyItems.map((it) => {
        const s = solvedMap.get(it.uid);
        return s ? { ...it, pos_mm: s.pos_mm, rot_deg: s.rot_deg } : it;
      });
      onUpdateAssemblyItems(nextItems);
      setSolverReport({
        residual_mm: Number(out.residual_mm ?? 0),
        iterations: Number(out.iterations ?? 0),
        estimated_dof: Number(out.estimated_dof ?? 0),
        over_constrained: Boolean(out.over_constrained),
        conflicts: Array.isArray(out.conflicts) ? out.conflicts : [],
      });
      onStatus(
        out.over_constrained
          ? `[WARN] Mate Solver: phát hiện ${out.conflicts?.length ?? 0} xung đột (sai số ${out.residual_mm} mm)`
          : `[SUCCESS] Mate Solver hội tụ sau ${out.iterations} vòng lặp | Sai số ${out.residual_mm} mm | DOF còn lại: ${out.estimated_dof}`
      );
    } catch (err) {
      onStatus(`[ERROR] Lỗi chạy Mate Solver: ${String(err)}`);
    } finally {
      setSolverBusy(false);
    }
  };

  const runJointSweepCollision = async (mate: AssemblyMateConstraint) => {
    setSweepBusy(true);
    setSweepReport(null);
    const angles = [-45, 0, 45];
    const axisIdx = mate.axis === "X" ? 0 : mate.axis === "Y" ? 1 : 2;
    const hitAngles: number[] = [];
    try {
      for (const ang of angles) {
        const payloadItems = assemblyItems.map((it) => {
          let rot = [...it.rot_deg] as [number, number, number];
          if (it.uid === mate.childUid) {
            rot = [...mate.baseRotDeg] as [number, number, number];
            rot[axisIdx] = Number((rot[axisIdx] + ang).toFixed(1));
          }
          return {
            uid: it.uid,
            name: it.name,
            pos_mm: it.pos_mm,
            rot_deg: rot,
            dimensions_mm: it.dimensions_mm,
            hidden: Boolean(it.hidden),
            vertices: it.meshData?.vertices ? Array.from(it.meshData.vertices) : undefined,
            indices: it.meshData?.indices ? Array.from(it.meshData.indices) : undefined,
          };
        });
        const res = await fetch(`${API_BASE}/api/assembly/mesh-collisions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: payloadItems, tolerance_mm: 0.25 }),
        });
        if (res.ok) {
          const data = await res.json();
          if ((data.collision_count ?? 0) > 0) hitAngles.push(ang);
        }
      }
      const msg =
        hitAngles.length === 0
          ? `Quét dải [-45°, 0°, +45°]: ĐẠT (0 va chạm)`
          : `Quét dải [-45°, 0°, +45°]: CẤN tại ${hitAngles.map((a) => `${a}°`).join(", ")}`;
      setSweepReport(msg);
      onStatus(msg);
    } catch {
      onStatus("Lỗi quét va chạm dải góc khớp");
    } finally {
      setSweepBusy(false);
    }
  };

  const handleExportAssembly3D = async (fmt: "glb" | "stl") => {
    if (assemblyItems.length === 0) return;
    setExport3dBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/assembly/export-3d`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: "robocad_assembly",
          format: fmt,
          items: assemblyItems.map((it) => ({
            uid: it.uid,
            name: it.name,
            color: it.color,
            pos_mm: it.pos_mm,
            rot_deg: it.rot_deg,
            dimensions_mm: it.dimensions_mm,
            hidden: Boolean(it.hidden),
            vertices: it.meshData?.vertices ? Array.from(it.meshData.vertices) : undefined,
            indices: it.meshData?.indices ? Array.from(it.meshData.indices) : undefined,
          })),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.content_base64) {
        const bin = atob(data.content_base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const mime = fmt === "glb" ? "model/gltf-binary" : "model/stl";
        const blob = new Blob([bytes], { type: mime });
        const saved = await saveExportBlob(blob, data.filename ?? `robocad_assembly.${fmt}`);
        if (saved.cancelled) return;
      }
      onStatus(`Đã xuất cụm lắp ghép ${fmt.toUpperCase()} (${data.part_count} chi tiết) tại ${data.path}`);
    } catch {
      onStatus(`Lỗi xuất cụm lắp ghép ${fmt.toUpperCase()}`);
    } finally {
      setExport3dBusy(false);
    }
  };

  const exportAssemblyStep = async () => {
    if (assemblyItems.length === 0) return;
    try {
      const res = await fetch(`${API_BASE}/api/assembly/export-step`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: "robocad_assembly",
          items: assemblyItems.map((it) => ({
            uid: it.uid,
            name: it.name,
            category: it.category,
            ref_id: it.ref_id,
            pos_mm: it.pos_mm,
            rot_deg: it.rot_deg,
            dimensions_mm: it.dimensions_mm,
            hidden: it.hidden,
          })),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.content_base64) {
        const bin = atob(data.content_base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        await saveExportBlob(new Blob([bytes], { type: "application/step" }), data.filename ?? "robocad_assembly.step");
      }
      onStatus(`Đã xuất STEP đa thân lắp ghép (${data.part_count} chi tiết): ${data.filename}`);
    } catch {
      onStatus("Xuất STEP đa thân thất bại.");
    }
  };

  const electricalChecks = useMemo(() => {
    const issues: Array<{ level: "ok" | "warn" | "err"; text: string }> = [];
    const inferVoltage = (it: AssemblySceneItem): number => {
      const h = `${it.name} ${it.ref_id}`.toLowerCase();
      if (h.includes("4s") || h.includes("14.8")) return 14.8;
      if (h.includes("3s") || h.includes("11.1") || h.includes("l298") || h.includes("jga25") || h.includes("nema")) return 11.1;
      if (h.includes("2s") || h.includes("7.4") || h.includes("sts3215") || h.includes("mg996")) return 7.4;
      if (h.includes("jetson")) return 19.0;
      if (it.category === "board" || it.category === "sensor" || h.includes("esp32") || h.includes("rpi") || h.includes("arduino")) return 5.0;
      if (h.includes("buck") || h.includes("lm2596")) return 5.0;
      return 0;
    };
    const byUid = new Map(assemblyItems.map((it) => [it.uid, it]));
    const powerWires = assemblyWires.filter((w) => w.wire_type === "power_pos");
    const hasGnd = assemblyWires.some((w) => w.wire_type === "power_gnd");
    let totalPeakA = 0;

    for (const w of powerWires) {
      const a = byUid.get(w.from_uid);
      const b = byUid.get(w.to_uid);
      if (!a || !b) continue;
      const va = inferVoltage(a);
      const vb = inferVoltage(b);
      if (a.category === "battery" && b.category === "board" && va >= 9.0 && vb > 0 && vb <= 5.5) {
        issues.push({
          level: "err",
          text: `NGUY HIỂM ÁP: Nối trực tiếp ${a.name} (${va}V) vào ${b.name} (${vb}V) — thiếu mạch hạ áp Buck/LM2596.`,
        });
      } else if (a.category === "battery" && b.category === "actuator" && va >= 11.0 && vb > 0 && vb <= 7.5) {
        issues.push({
          level: "warn",
          text: `Kiểm tra áp servo: ${a.name} (${va}V) -> ${b.name} (định mức ~${vb}V).`,
        });
      }
      totalPeakA += b.category === "driver" || b.category === "motor" ? 3.5 : b.category === "actuator" ? 2.2 : 1.0;
    }
    if (powerWires.length > 0 && !hasGnd) {
      issues.push({ level: "warn", text: "Có dây nguồn +V nhưng chưa vẽ tuyến GND hồi tiếp." });
    }
    const awg = totalPeakA >= 15 ? "14 AWG" : totalPeakA >= 8 ? "16 AWG" : totalPeakA >= 4 ? "18 AWG" : "22 AWG";
    if (powerWires.length > 0) {
      issues.push({
        level: issues.some((i) => i.level === "err") ? "warn" : "ok",
        text: `ERC: Dòng ước tính ~${totalPeakA.toFixed(1)} A — khuyến nghị dây nguồn ${awg}.`,
      });
    } else {
      issues.push({ level: "ok", text: "Chưa có dây nguồn +V để kiểm tra ERC / AWG." });
    }
    return issues;
  }, [assemblyItems, assemblyWires]);

  const runMeshCollisionCheck = async () => {
    if (assemblyItems.length < 2) {
      onStatus("Cần ít nhất 2 chi tiết trong cụm lắp ghép để kiểm tra va chạm 3D.");
      return;
    }
    setMeshColBusy(true);
    try {
      const payloadItems = assemblyItems.map((it) => ({
        uid: it.uid,
        name: it.name,
        pos_mm: it.pos_mm,
        rot_deg: it.rot_deg,
        dimensions_mm: it.dimensions_mm,
        hidden: Boolean(it.hidden),
        vertices: it.meshData?.vertices ? Array.from(it.meshData.vertices) : undefined,
        indices: it.meshData?.indices ? Array.from(it.meshData.indices) : undefined,
      }));
      const res = await fetch(`${API_BASE}/api/assembly/mesh-collisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: payloadItems, tolerance_mm: 0.25 }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setMeshColResult(data);
      onStatus(
        data.collision_count === 0
          ? `Kiểm tra va chạm 3D (${data.backend}): ĐẠT (${data.checked_count} chi tiết, 0 giao cắt)`
          : `Kiểm tra va chạm 3D (${data.backend}): phát hiện ${data.collision_count} cặp cấn thật`
      );
    } catch {
      onStatus("Lỗi gọi bộ kiểm tra va chạm Mesh 3D (hãy khởi động lại engines/server.py)");
    } finally {
      setMeshColBusy(false);
    }
  };

  const handleExportBomServer = async (fmt: "xlsx" | "csv") => {
    setBomExportBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/bom/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: "robocad_assembly_bom",
          format: fmt,
          title: "RoboCAD Studio — Bảng Vật tư Lắp ghép (BOM)",
          parts: parts.map((p) => ({
            id: p.id,
            name: p.name,
            materialId: p.materialId,
            process: p.process ?? "3d_print_fdm",
            cadResponse: p.cadResponse ? { physics: p.cadResponse.physics } : undefined,
          })),
          assembly_items: assemblyItems.map((it) => ({
            uid: it.uid,
            name: it.name,
            category: it.category,
            source: it.source,
            ref_id: it.ref_id,
            mass_g: it.mass_g,
            unit_price_usd: it.unit_price_usd ?? 0,
          })),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.content_base64) {
        const bin = atob(data.content_base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const mime =
          fmt === "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "text/csv;charset=utf-8;";
        const blob = new Blob([bytes], { type: mime });
        const saved = await saveExportBlob(blob, data.filename ?? `robocad_assembly_bom.${fmt}`);
        if (saved.cancelled) return;
      }
      onStatus(
        `Đã xuất BOM ${fmt.toUpperCase()} (${data.item_count} dòng, $${Number(data.total_cost_usd ?? 0).toFixed(2)}) tại ${data.path}`
      );
    } catch {
      onStatus(`Lỗi xuất bảng BOM ${fmt.toUpperCase()} trên server`);
    } finally {
      setBomExportBusy(false);
    }
  };

  const resetExplodeToDefault = () => {
    setExplodePlaying(false);
    setExplodeFactor(0);
    setExplodeMode("radial");
    setShowExplodeLines(true);
    onStatus("Đã đưa Phân rã cụm về trạng thái lắp ghép mặc định (0%)");
  };

  const resetSectionToDefault = () => {
    setSectionConfig({ ...DEFAULT_SECTION_CONFIG });
    onStatus("Đã tắt Mặt cắt chéo và khôi phục thông số mặc định");
  };

  const resetSectionParamsOnly = () => {
    setSectionConfig((prev) => ({
      ...DEFAULT_SECTION_CONFIG,
      mode: prev.mode === "off" ? "oblique" : prev.mode,
    }));
    onStatus("Đã đưa góc cắt & vị trí mặt cắt về giá trị mặc định");
  };

  const showAllItems = () => {
    const hasHiddenOrXray = assemblyItems.some((it) => it.hidden || it.transparent);
    if (!hasHiddenOrXray) return;
    onUpdateAssemblyItems(assemblyItems.map((it) => ({ ...it, hidden: false, transparent: false })));
    onStatus("Đã hiện lại toàn bộ chi tiết trong cụm lắp ghép");
  };

  const toggleIsolateSelected = () => {
    if (!selectedUid) return;
    const othersHidden = assemblyItems.every((it) => it.uid === selectedUid || it.hidden);
    if (othersHidden) {
      onUpdateAssemblyItems(assemblyItems.map((it) => ({ ...it, hidden: false })));
      onStatus("Đã thoát chế độ Cô lập — hiện lại toàn bộ cụm");
    } else {
      onUpdateAssemblyItems(
        assemblyItems.map((it) => ({ ...it, hidden: it.uid !== selectedUid }))
      );
      const selName = assemblyItems.find((i) => i.uid === selectedUid)?.name ?? "";
      onStatus(`Đã cô lập "${selName}" (nhấn Esc hoặc Hiện tất cả để khôi phục)`);
    }
  };

  const resetAllViewStates = () => {
    setExplodePlaying(false);
    setExplodeFactor(0);
    setExplodeMode("radial");
    setShowExplodeLines(true);
    setShowExplodePanel(false);
    setSectionConfig({ ...DEFAULT_SECTION_CONFIG });
    setShowSectionPanel(false);
    setCaliperEnabled(false);
    setCaliper({ p1: null, p2: null });
    setDisplayStyle("shaded_edges");
    setCustomFocus(null);
    if (assemblyItems.some((it) => it.hidden || it.transparent)) {
      onUpdateAssemblyItems(assemblyItems.map((it) => ({ ...it, hidden: false, transparent: false })));
    }
    triggerCamera("iso");
    onStatus("Đã khôi phục toàn bộ chế độ hiển thị Tab 3 về mặc định");
  };

  // Smooth SolidWorks Explode / Collapse animation loop
  useEffect(() => {
    if (!explodePlaying) return;
    let rafId = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - t0) / 1000;
      const val = (1 - Math.cos(elapsed * 1.4)) * 0.55; // smooth 0 -> 1.1 -> 0
      setExplodeFactor(Number(val.toFixed(3)));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [explodePlaying]);

  const unitSpec = DISPLAY_UNITS[unit];

  const commitItems = (next: AssemblySceneItem[]) => {
    setUndoStack((prev) => [...prev.slice(-24), assemblyItems]);
    setRedoStack([]);
    onUpdateAssemblyItems(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, assemblyItems]);
    onUpdateAssemblyItems(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, assemblyItems]);
    onUpdateAssemblyItems(next);
  };

  const triggerCamera = (preset: CameraPreset) => {
    setCustomFocus(null);
    setCameraPreset(preset);
    setCameraPresetTick((t) => t + 1);
  };

  const focusOnItem = (uid: string) => {
    const b = analysis.aabbs.get(uid);
    if (!b) return;
    const span = Math.max(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ, 45);
    setCustomFocus({ center: [b.cx, b.cy, b.cz], size: span * 1.2 });
    setCameraPresetTick((t) => t + 1);
  };

  const analysis = useMemo(() => {
    const aabbs = new Map<string, WorldAabb>();
    for (const it of assemblyItems) {
      aabbs.set(it.uid, computeItemWorldAabb(it));
    }

    const collisions: CollisionPair[] = [];
    const collidingUids = new Set<string>();
    const eps = 0.25;

    for (let i = 0; i < assemblyItems.length; i++) {
      if (assemblyItems[i].hidden) continue;
      for (let j = i + 1; j < assemblyItems.length; j++) {
        if (assemblyItems[j].hidden) continue;
        const a = assemblyItems[i];
        const b = assemblyItems[j];
        // Verified official MJCF hollow shells enclose internal servos/batteries/bearings whose AABBs overlap
        if (a.ref_id.startsWith("mjcf_") && b.ref_id.startsWith("mjcf_")) continue;
        const ba = aabbs.get(a.uid)!;
        const bb = aabbs.get(b.uid)!;
        const ox = Math.min(ba.maxX, bb.maxX) - Math.max(ba.minX, bb.minX);
        const oy = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
        const oz = Math.min(ba.maxZ, bb.maxZ) - Math.max(ba.minZ, bb.minZ);
        if (ox > eps && oy > eps && oz > eps) {
          collisions.push({
            uidA: a.uid,
            uidB: b.uid,
            nameA: a.name,
            nameB: b.name,
            ox,
            oy,
            oz,
            volMm3: ox * oy * oz,
          });
          collidingUids.add(a.uid);
          collidingUids.add(b.uid);
        }
      }
    }

    let totalMassG = 0;
    let totalHeatW = 0;
    let totalCostUsd = 0;
    let wx = 0;
    let wy = 0;
    let wz = 0;

    const bomMap = new Map<string, { name: string; category: string; qty: number; massG: number; costUsd: number }>();

    for (const it of assemblyItems) {
      const b = aabbs.get(it.uid)!;
      totalMassG += it.mass_g;
      totalHeatW += it.heat_w;
      totalCostUsd += it.unit_price_usd;
      wx += b.cx * it.mass_g;
      wy += b.cy * it.mass_g;
      wz += b.cz * it.mass_g;

      const key = `${it.source}:${it.ref_id}`;
      const existing = bomMap.get(key);
      if (existing) {
        existing.qty += 1;
        existing.massG += it.mass_g;
        existing.costUsd += it.unit_price_usd;
      } else {
        bomMap.set(key, {
          name: it.name,
          category: it.category,
          qty: 1,
          massG: it.mass_g,
          costUsd: it.unit_price_usd,
        });
      }
    }

    const totalComMm: [number, number, number] | null =
      totalMassG > 0 ? [wx / totalMassG, wy / totalMassG, wz / totalMassG] : null;

    return {
      aabbs,
      collisions,
      collidingUids,
      totalMassG,
      totalHeatW,
      totalCostUsd,
      totalComMm,
      bom: Array.from(bomMap.values()),
    };
  }, [assemblyItems]);

  const selectedItem = assemblyItems.find((it) => it.uid === selectedUid) ?? null;
  const selectedHwManifest = useMemo(() => {
    if (!selectedItem || selectedItem.source !== "hardware") return null;
    return hardwareParts.find((h) => h.id === selectedItem.ref_id) ?? null;
  }, [selectedItem, hardwareParts]);

  const selectedMountHoles = useMemo(
    () => (selectedHwManifest?.mate_connectors ?? []).filter((m) => Boolean(m.screw)),
    [selectedHwManifest]
  );

  const patchItem = (uid: string, patch: Partial<AssemblySceneItem>, recordUndo = true) => {
    const oldItem = assemblyItems.find((it) => it.uid === uid);
    const deltaPosMap = new Map<string, [number, number, number]>();
    const deltaRotMap = new Map<string, [number, number, number]>();
    if (oldItem && (patch.pos_mm || patch.rot_deg)) {
      const hasPosDelta =
        patch.pos_mm &&
        (Math.abs(patch.pos_mm[0] - oldItem.pos_mm[0]) > 1e-4 ||
          Math.abs(patch.pos_mm[1] - oldItem.pos_mm[1]) > 1e-4 ||
          Math.abs(patch.pos_mm[2] - oldItem.pos_mm[2]) > 1e-4);
      const hasRotDelta =
        patch.rot_deg &&
        (Math.abs(patch.rot_deg[0] - oldItem.rot_deg[0]) > 1e-4 ||
          Math.abs(patch.rot_deg[1] - oldItem.rot_deg[1]) > 1e-4 ||
          Math.abs(patch.rot_deg[2] - oldItem.rot_deg[2]) > 1e-4);

      if (hasPosDelta || hasRotDelta) {
        const deg = Math.PI / 180;
        const pOld = new THREE.Vector3(...oldItem.pos_mm);
        const pNew = new THREE.Vector3(...(patch.pos_mm ?? oldItem.pos_mm));
        const qOld = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(oldItem.rot_deg[0] * deg, oldItem.rot_deg[1] * deg, oldItem.rot_deg[2] * deg, "XYZ")
        );
        const newRot = patch.rot_deg ?? oldItem.rot_deg;
        const qNew = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(newRot[0] * deg, newRot[1] * deg, newRot[2] * deg, "XYZ")
        );
        const qDelta = qNew.clone().multiply(qOld.clone().invert());

        const visited = new Set<string>([uid]);
        const queue: string[] = [uid];
        while (queue.length > 0) {
          const cur = queue.shift()!;
          for (const m of mates) {
            if (m.parentUid === cur && !visited.has(m.childUid)) {
              visited.add(m.childUid);
              const ch = assemblyItems.find((x) => x.uid === m.childUid);
              if (ch) {
                const rel = new THREE.Vector3(...ch.pos_mm).sub(pOld);
                if (hasRotDelta) rel.applyQuaternion(qDelta);
                const nextP = pNew.clone().add(rel);
                deltaPosMap.set(ch.uid, [
                  Number(nextP.x.toFixed(2)),
                  Number(nextP.y.toFixed(2)),
                  Number(nextP.z.toFixed(2)),
                ]);
                if (hasRotDelta) {
                  const chQ = new THREE.Quaternion().setFromEuler(
                    new THREE.Euler(ch.rot_deg[0] * deg, ch.rot_deg[1] * deg, ch.rot_deg[2] * deg, "XYZ")
                  );
                  const chNextE = new THREE.Euler().setFromQuaternion(qDelta.clone().multiply(chQ), "XYZ");
                  deltaRotMap.set(ch.uid, [
                    Number(((chNextE.x * 180) / Math.PI).toFixed(1)),
                    Number(((chNextE.y * 180) / Math.PI).toFixed(1)),
                    Number(((chNextE.z * 180) / Math.PI).toFixed(1)),
                  ]);
                }
              }
              queue.push(m.childUid);
            }
          }
        }
      }
    }
    const next = assemblyItems.map((it) => {
      if (it.uid === uid) return { ...it, ...patch };
      const np = deltaPosMap.get(it.uid);
      const nr = deltaRotMap.get(it.uid);
      if (np || nr) {
        return {
          ...it,
          ...(np ? { pos_mm: np } : {}),
          ...(nr ? { rot_deg: nr } : {}),
        };
      }
      return it;
    });
    if (recordUndo) commitItems(next);
    else onUpdateAssemblyItems(next);
  };

  const handleGizmoTransform = (
    uid: string,
    posMm: [number, number, number],
    rotDeg: [number, number, number]
  ) => {
    patchItem(uid, { pos_mm: posMm, rot_deg: rotDeg });
  };

  const nudgeSelected = (axisIdx: 0 | 1 | 2, deltaMm: number) => {
    if (!selectedItem || selectedItem.locked) return;
    const pos: [number, number, number] = [...selectedItem.pos_mm];
    pos[axisIdx] = Number((pos[axisIdx] + deltaMm).toFixed(2));
    patchItem(selectedItem.uid, { pos_mm: pos });
  };

  const rotateSelected90 = (axisIdx: 0 | 1 | 2) => {
    if (!selectedItem || selectedItem.locked) return;
    const rot: [number, number, number] = [...selectedItem.rot_deg];
    rot[axisIdx] = (rot[axisIdx] + 90) % 360;
    patchItem(selectedItem.uid, { rot_deg: rot });
  };

  const dropToFloor = () => {
    if (!selectedItem || selectedItem.locked) return;
    const b = analysis.aabbs.get(selectedItem.uid);
    if (!b) return;
    const dz = -b.minZ;
    patchItem(selectedItem.uid, {
      pos_mm: [selectedItem.pos_mm[0], selectedItem.pos_mm[1], Number((selectedItem.pos_mm[2] + dz).toFixed(2))],
    });
    onStatus(`Đã hạ "${selectedItem.name}" chạm mặt sàn Z=0`);
  };

  // Auto-Resolve Collision (Minimum Translation Vector along X/Y/Z + 0.5mm clearance)
  const autoResolveCollision = () => {
    if (!selectedItem || selectedItem.locked) return;
    const col = analysis.collisions.find(
      (c) => c.uidA === selectedItem.uid || c.uidB === selectedItem.uid
    );
    if (!col) return;
    const otherUid = col.uidA === selectedItem.uid ? col.uidB : col.uidA;
    const selB = analysis.aabbs.get(selectedItem.uid);
    const othB = analysis.aabbs.get(otherUid);
    if (!selB || !othB) return;

    const clearance = 0.5;
    const nextPos: [number, number, number] = [...selectedItem.pos_mm];
    if (col.oz <= col.ox && col.oz <= col.oy) {
      const dir = selB.cz >= othB.cz ? 1 : -1;
      nextPos[2] = Number((nextPos[2] + dir * (col.oz + clearance)).toFixed(2));
    } else if (col.ox <= col.oy) {
      const dir = selB.cx >= othB.cx ? 1 : -1;
      nextPos[0] = Number((nextPos[0] + dir * (col.ox + clearance)).toFixed(2));
    } else {
      const dir = selB.cy >= othB.cy ? 1 : -1;
      nextPos[1] = Number((nextPos[1] + dir * (col.oy + clearance)).toFixed(2));
    }
    patchItem(selectedItem.uid, { pos_mm: nextPos });
    onStatus(`Đã tự động tách va chạm cho "${selectedItem.name}" (+0.5 mm khe hở)`);
  };

  // Smart 1-Click Auto-Resolve ALL Collisions (up to 8 passes of AABB minimum separation)
  const autoResolveAllCollisions = () => {
    if (analysis.collisions.length === 0) return;
    const working = assemblyItems.map((it) => ({ ...it, pos_mm: [...it.pos_mm] as [number, number, number] }));
    const aabbOf = (it: AssemblySceneItem) => {
      const hx = (it.dimensions_mm?.length ?? 10) * 0.5;
      const hy = (it.dimensions_mm?.width ?? 10) * 0.5;
      const hz = (it.dimensions_mm?.height ?? 10) * 0.5;
      return {
        minX: it.pos_mm[0] - hx,
        maxX: it.pos_mm[0] + hx,
        minY: it.pos_mm[1] - hy,
        maxY: it.pos_mm[1] + hy,
        minZ: it.pos_mm[2] - hz,
        maxZ: it.pos_mm[2] + hz,
        cx: it.pos_mm[0],
        cy: it.pos_mm[1],
        cz: it.pos_mm[2],
        vol: Math.max(1, (it.dimensions_mm?.length ?? 10) * (it.dimensions_mm?.width ?? 10) * (it.dimensions_mm?.height ?? 10)),
      };
    };

    const isChassisLike = (it: AssemblySceneItem) => {
      const h = `${it.name} ${it.ref_id} ${it.category}`.toLowerCase();
      return it.category === "frame" || h.includes("chassis") || h.includes("khung") || h.includes("base");
    };

    let totalMoves = 0;
    const clearance = 0.8;
    for (let pass = 0; pass < 8; pass++) {
      let movedInPass = false;
      for (let i = 0; i < working.length; i++) {
        const a = working[i];
        if (a.hidden) continue;
        for (let j = i + 1; j < working.length; j++) {
          const b = working[j];
          if (b.hidden) continue;
          if (a.locked && b.locked) continue;
          const ba = aabbOf(a);
          const bb = aabbOf(b);
          const ox = Math.min(ba.maxX, bb.maxX) - Math.max(ba.minX, bb.minX);
          const oy = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
          const oz = Math.min(ba.maxZ, bb.maxZ) - Math.max(ba.minZ, bb.minZ);
          if (ox <= 0.25 || oy <= 0.25 || oz <= 0.25) continue;

          // Prefer moving non-locked, non-chassis, smaller volume part
          let mover = b;
          let anchor = a;
          let bm = bb;
          let banc = ba;
          if (b.locked || (!a.locked && isChassisLike(b) && !isChassisLike(a)) || (!a.locked && !isChassisLike(a) && !isChassisLike(b) && ba.vol < bb.vol)) {
            mover = a;
            anchor = b;
            bm = ba;
            banc = bb;
          }
          if (mover.locked) continue;
          void anchor;

          if (oz <= ox && oz <= oy) {
            const dir = bm.cz >= banc.cz ? 1 : -1;
            mover.pos_mm[2] = Number((mover.pos_mm[2] + dir * (oz + clearance)).toFixed(2));
          } else if (ox <= oy) {
            const dir = bm.cx >= banc.cx ? 1 : -1;
            mover.pos_mm[0] = Number((mover.pos_mm[0] + dir * (ox + clearance)).toFixed(2));
          } else {
            const dir = bm.cy >= banc.cy ? 1 : -1;
            mover.pos_mm[1] = Number((mover.pos_mm[1] + dir * (oy + clearance)).toFixed(2));
          }
          movedInPass = true;
          totalMoves += 1;
        }
      }
      if (!movedInPass) break;
    }

    if (totalMoves === 0) {
      onStatus("Không thể tự tách vì các chi tiết đang va chạm đều bị khóa (Locked).");
      return;
    }
    commitItems(working);
    onStatus(`Đã tự động tách va chạm (${totalMoves} lần dịch chuyển, khe hở +${clearance} mm).`);
  };

  // Smart 1-Click Auto-Route Wiring Harness (Battery -> Driver/Board -> Motors/Sensors)
  const autoRouteSmartWires = () => {
    const active = assemblyItems.filter((it) => !it.hidden);
    if (active.length < 2) return;

    const existingKeys = new Set(
      assemblyWires.map((w) => `${w.from_uid}->${w.to_uid}:${w.wire_type}`)
    );
    const created: AssemblyWireRoute[] = [];
    const pushWire = (
      from: AssemblySceneItem,
      to: AssemblySceneItem,
      wType: AssemblyWireRoute["wire_type"],
      color: string,
      label: string
    ) => {
      if (from.uid === to.uid) return;
      const key = `${from.uid}->${to.uid}:${wType}`;
      if (existingKeys.has(key)) return;
      existingKeys.add(key);
      created.push({
        uid: `w_auto_${Date.now().toString(36).slice(-4)}_${created.length}`,
        name: `${label}: ${from.name} -> ${to.name}`,
        wire_type: wType,
        from_uid: from.uid,
        to_uid: to.uid,
        color,
        diameter_mm: wType.startsWith("power") ? 2.2 : 1.6,
        slack_mm: 12,
      });
    };

    const batteries = active.filter((i) => i.category === "battery");
    const boards = active.filter((i) => i.category === "board");
    const drivers = active.filter((i) => i.category === "driver");
    const motors = active.filter((i) => i.category === "motor" || i.category === "actuator");
    const sensors = active.filter((i) => i.category === "sensor");

    const mainBat = batteries[0] ?? null;
    const mainBoard = boards[0] ?? null;
    const mainDriver = drivers[0] ?? null;

    if (mainBat) {
      for (const drv of drivers) {
        pushWire(mainBat, drv, "power_pos", "#ef4444", "+V");
        pushWire(mainBat, drv, "power_gnd", "#1e293b", "GND");
      }
      if (mainBoard) {
        pushWire(mainBat, mainBoard, "power_pos", "#ef4444", "+V");
      }
    }
    const motorHub = mainDriver ?? mainBoard;
    if (motorHub) {
      for (const m of motors) {
        pushWire(motorHub, m, "servo_bus", "#f97316", "PWM/Bus");
      }
    }
    if (mainBoard) {
      for (const s of sensors) {
        const isCam = `${s.name} ${s.ref_id}`.toLowerCase().includes("cam");
        pushWire(
          mainBoard,
          s,
          isCam ? "camera_csi" : "signal_i2c",
          isCam ? "#a855f7" : "#38bdf8",
          isCam ? "CSI/USB" : "I2C/UART"
        );
      }
      for (const drv of drivers) {
        pushWire(mainBoard, drv, "signal_i2c", "#38bdf8", "CMD");
      }
    }

    if (created.length === 0) {
      onStatus("Không có tuyến dây mới nào cần thêm (đã đi dây đầy đủ hoặc thiếu linh kiện phân loại).");
      return;
    }
    onUpdateAssemblyWires([...assemblyWires, ...created]);
    setShowWires(true);
    onStatus(`Đã tự động đi ${created.length} tuyến dây thông minh (+V, GND, Bus Động cơ, Tín hiệu).`);
  };

  // Mirror Selected Part across X-axis (flips Y) or Y-axis (flips X)
  const mirrorSelected = (axis: "X" | "Y") => {
    if (!selectedItem) return;
    const copy: AssemblySceneItem = {
      ...selectedItem,
      uid: `asm_mir_${Math.random().toString(36).slice(2, 7)}`,
      name: `${selectedItem.name} (Đối xứng)`,
      locked: false,
      pos_mm:
        axis === "X"
          ? [selectedItem.pos_mm[0], -selectedItem.pos_mm[1], selectedItem.pos_mm[2]]
          : [-selectedItem.pos_mm[0], selectedItem.pos_mm[1], selectedItem.pos_mm[2]],
      rot_deg:
        axis === "X"
          ? [selectedItem.rot_deg[0], selectedItem.rot_deg[1], (180 - selectedItem.rot_deg[2]) % 360]
          : [selectedItem.rot_deg[0], selectedItem.rot_deg[1], (-selectedItem.rot_deg[2] + 360) % 360],
    };
    commitItems([...assemblyItems, copy]);
    setSelectedUid(copy.uid);
    onStatus(`Đã tạo bản đối xứng trục ${axis} của "${selectedItem.name}"`);
  };

  const duplicateSelected = () => {
    if (!selectedItem) return;
    const copy: AssemblySceneItem = {
      ...selectedItem,
      uid: `asm_copy_${Math.random().toString(36).slice(2, 7)}`,
      locked: false,
      pos_mm: [selectedItem.pos_mm[0] + 15, selectedItem.pos_mm[1] + 15, selectedItem.pos_mm[2]],
    };
    commitItems([...assemblyItems, copy]);
    setSelectedUid(copy.uid);
  };

  // Auto-Spawn Brass Hex Standoffs underneath selected Board's mounting holes down to reference base!
  const spawnBoardStandoffs = () => {
    if (!selectedItem || selectedMountHoles.length === 0) return;
    const selB = analysis.aabbs.get(selectedItem.uid);
    if (!selB) return;

    const refUid =
      mateRefUid && mateRefUid !== selectedItem.uid
        ? mateRefUid
        : assemblyItems.find((i) => i.uid !== selectedItem.uid && i.source === "custom_part")?.uid ??
          assemblyItems.find((i) => i.uid !== selectedItem.uid)?.uid;
    const refB = refUid ? analysis.aabbs.get(refUid) : null;
    const baseTopZ = refB ? refB.maxZ : 0;
    const gapH = Math.max(4, Number((selB.minZ - baseTopZ).toFixed(1)));
    const centerZ = Number((baseTopZ + gapH / 2).toFixed(2));

    const deg = Math.PI / 180;
    const euler = new THREE.Euler(
      selectedItem.rot_deg[0] * deg,
      selectedItem.rot_deg[1] * deg,
      selectedItem.rot_deg[2] * deg,
      "XYZ"
    );
    const mat = new THREE.Matrix4().makeRotationFromEuler(euler);

    const standoffs: AssemblySceneItem[] = selectedMountHoles.map((mc, idx) => {
      const p = new THREE.Vector3(mc.pos_mm[0], mc.pos_mm[1], 0).applyMatrix4(mat);
      return {
        uid: `asm_so_${Date.now().toString(36).slice(-4)}_${idx}`,
        source: "accessory",
        ref_id: `standoff_${mc.screw ?? "M3"}x${gapH}`,
        name: `Trụ đồng ${mc.screw ?? "M3"} cao ${gapH}mm`,
        category: "accessory",
        pos_mm: [
          Number((selectedItem.pos_mm[0] + p.x).toFixed(2)),
          Number((selectedItem.pos_mm[1] + p.y).toFixed(2)),
          centerZ,
        ],
        rot_deg: [0, 0, 0],
        dimensions_mm: { length: 5.5, width: 5.5, height: Math.max(2, gapH - 0.6) },
        mass_g: 1.1,
        heat_w: 0,
        unit_price_usd: 0.15,
        color: "#d97706",
        meshData: null,
      };
    });
    commitItems([...assemblyItems, ...standoffs]);
    onStatus(`Đã tự động lắp ${standoffs.length} trụ đồng đỡ cao ${gapH} mm dưới "${selectedItem.name}"`);
  };

  // Keyboard shortcuts inside Tab 3 Assembly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

      const k = e.key.toLowerCase();
      if (k === "w") {
        setGizmoMode("translate");
        setCaliperEnabled(false);
      } else if (k === "e") {
        setGizmoMode("rotate");
        setCaliperEnabled(false);
      } else if (k === "q") {
        setGizmoMode("off");
      } else if (k === "f") {
        e.preventDefault();
        if (selectedItem) focusOnItem(selectedItem.uid);
        else triggerCamera("iso");
      } else if (k === "h" && selectedItem) {
        e.preventDefault();
        patchItem(selectedItem.uid, { hidden: !selectedItem.hidden }, false);
      } else if (k === "i" && selectedItem) {
        e.preventDefault();
        toggleIsolateSelected();
      } else if (e.key === "Escape") {
        if (caliperEnabled) {
          setCaliperEnabled(false);
          setCaliper({ p1: null, p2: null });
        } else if (assemblyItems.some((it) => it.hidden)) {
          showAllItems();
        } else {
          setShowExplodePanel(false);
          setShowSectionPanel(false);
        }
      } else if (k === "1") {
        triggerCamera("iso");
      } else if (k === "2") {
        triggerCamera("top");
      } else if (k === "3") {
        triggerCamera("front");
      } else if (k === "4") {
        triggerCamera("right");
      } else if (k === "5") {
        triggerCamera("left");
      } else if (k === "6") {
        triggerCamera("back");
      } else if (k === "7") {
        triggerCamera("bottom");
      } else if ((e.ctrlKey || e.metaKey) && k === "z") {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && k === "y") {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && k === "d" && selectedItem) {
        e.preventDefault();
        duplicateSelected();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedItem) {
        e.preventDefault();
        commitItems(assemblyItems.filter((x) => x.uid !== selectedItem.uid));
        setSelectedUid(null);
      } else if (selectedItem && !selectedItem.locked) {
        const step = Math.max(1, gizmoSnapMm || 1);
        if (e.key === "ArrowRight") {
          e.preventDefault();
          nudgeSelected(0, step);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          nudgeSelected(0, -step);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          nudgeSelected(e.shiftKey ? 2 : 1, step);
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          nudgeSelected(e.shiftKey ? 2 : 1, -step);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const addCustomPart = (part: CadPartDocument) => {
    const resp = part.cadResponse;
    if (!resp || resp.empty || !resp.vertices.length) {
      onStatus(`Chi tiết "${part.name}" chưa có khối 3D. Hãy sang Tab 2 dựng khối trước.`);
      return;
    }
    const dims = resp.physics?.dimensions_mm ?? [60, 40, 5];
    const uid = `asm_part_${Math.random().toString(36).slice(2, 7)}`;
    const meshData: CadMeshData = {
      vertices: resp.vertices,
      indices: resp.indices,
      face_ranges: resp.face_ranges,
      face_metadata: resp.face_metadata,
    };
    const nextItem: AssemblySceneItem = {
      uid,
      source: "custom_part",
      ref_id: part.id,
      name: part.name,
      category: "custom_part",
      pos_mm: [0, 0, 0],
      rot_deg: [0, 0, 0],
      dimensions_mm: { length: dims[0], width: dims[1], height: dims[2] },
      mass_g: Number(((resp.physics?.mass_kg ?? 0.02) * 1000).toFixed(1)),
      heat_w: 0,
      unit_price_usd: 0,
      color: part.color,
      meshData,
    };
    commitItems([...assemblyItems, nextItem]);
    setSelectedUid(uid);
    onStatus(`Đã thêm chi tiết tự vẽ "${part.name}" vào lắp ghép`);
  };

  const insertHardwareManifestWithMesh = (hw: HardwarePartManifest, meshData: CadMeshData | null) => {
    const uid = `asm_hw_${Math.random().toString(36).slice(2, 7)}`;
    let spawnZ = hw.dimensions_mm.height / 2;
    if (assemblyItems.length > 0) {
      const firstAabb = analysis.aabbs.get(assemblyItems[0].uid);
      if (firstAabb) {
        spawnZ = Number((firstAabb.maxZ + hw.dimensions_mm.height / 2 + 2).toFixed(1));
      }
    }
    const nextItem: AssemblySceneItem = {
      uid,
      source: "hardware",
      ref_id: hw.id,
      name: hw.name,
      category: hw.category,
      pos_mm: [0, 0, spawnZ],
      rot_deg: [0, 0, 0],
      dimensions_mm: { ...hw.dimensions_mm },
      mass_g: Number(((hw.physics?.mass_kg ?? 0.02) * 1000).toFixed(1)),
      heat_w: Number(hw.electrical_thermal?.heat_dissipation_w ?? 0),
      unit_price_usd: Number(hw.unit_price_usd ?? 0),
      color: CATEGORY_COLORS[hw.category] ?? "#38bdf8",
      meshData,
    };
    commitItems([...assemblyItems, nextItem]);
    setSelectedUid(uid);
  };

  const addHardwarePart = async (hw: HardwarePartManifest) => {
    let meshData: CadMeshData | null = null;
    if (hw.source_type === "imported_cad") {
      try {
        const res = await fetch(`${API_BASE}/api/registry/parts/${encodeURIComponent(hw.id)}/mesh`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.vertices) && data.vertices.length > 0) {
            meshData = {
              vertices: data.vertices,
              indices: data.indices,
              face_ranges: data.face_ranges ?? [],
              face_metadata: data.face_metadata,
            };
          }
        }
      } catch {
        // Fallback
      }
    }
    insertHardwareManifestWithMesh(hw, meshData);
    onStatus(`Đã lắp "${hw.name}" (${hw.dimensions_mm.length}x${hw.dimensions_mm.width}x${hw.dimensions_mm.height} mm)`);
  };

  const addAccessoryPart = async (acc: LibraryAccessoryItem) => {
    const uid = `asm_acc_${Math.random().toString(36).slice(2, 7)}`;
    let meshData: CadMeshData | null = null;
    try {
      const res = await fetch(`${API_BASE}/api/library/fasteners/${encodeURIComponent(acc.id)}/mesh`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.vertices) && data.vertices.length > 0) {
          meshData = {
            vertices: data.vertices,
            indices: data.indices,
            face_ranges: data.face_ranges ?? [],
          };
        }
      }
    } catch {
      // Fallback
    }
    const nextItem: AssemblySceneItem = {
      uid,
      source: "accessory",
      ref_id: acc.id,
      name: acc.name,
      category: "accessory",
      pos_mm: [0, 0, 10],
      rot_deg: [0, 0, 0],
      dimensions_mm: { length: acc.head_d_mm, width: acc.head_d_mm, height: acc.length_mm },
      mass_g: acc.mass_g,
      heat_w: 0,
      unit_price_usd: acc.unit_price_usd,
      color: acc.color,
      meshData,
    };
    commitItems([...assemblyItems, nextItem]);
    setSelectedUid(uid);
    onStatus(`Đã thêm phụ kiện "${acc.name}" vào lắp ghép`);
  };

  const handleProjectHoles = () => {
    if (!selectedItem || selectedMountHoles.length === 0) return;
    const targetId = holeTargetPartId || parts[0]?.id;
    if (!targetId) return;

    const targetAsm = assemblyItems.find((i) => i.source === "custom_part" && i.ref_id === targetId);
    const refX = targetAsm?.pos_mm[0] ?? 0;
    const refY = targetAsm?.pos_mm[1] ?? 0;

    const deg = Math.PI / 180;
    const euler = new THREE.Euler(
      selectedItem.rot_deg[0] * deg,
      selectedItem.rot_deg[1] * deg,
      selectedItem.rot_deg[2] * deg,
      "XYZ"
    );
    const mat = new THREE.Matrix4().makeRotationFromEuler(euler);
    const validThreads = ["M2", "M2.5", "M3", "M4", "M5", "M6", "M8"];

    const holes: ProjectedHoleSpec[] = selectedMountHoles.map((mc) => {
      const p = new THREE.Vector3(mc.pos_mm[0], mc.pos_mm[1], mc.pos_mm[2]).applyMatrix4(mat);
      const wx = selectedItem.pos_mm[0] + p.x - refX;
      const wy = selectedItem.pos_mm[1] + p.y - refY;
      const th = mc.screw && validThreads.includes(mc.screw) ? mc.screw : "M3";
      return { x: Number(wx.toFixed(2)), y: Number(wy.toFixed(2)), thread_size: th };
    });

    onProjectMountingHoles(targetId, holes, selectedItem.name);
  };

  const snapToReference = (mode: "on_top" | "under" | "align_xy" | "side_px" | "side_nx" | "side_py" | "side_ny") => {
    if (!selectedItem || selectedItem.locked) return;
    const refUid =
      mateRefUid && mateRefUid !== selectedItem.uid
        ? mateRefUid
        : assemblyItems.find((i) => i.uid !== selectedItem.uid)?.uid;
    if (!refUid) return;

    const selB = analysis.aabbs.get(selectedItem.uid);
    const refB = analysis.aabbs.get(refUid);
    if (!selB || !refB) return;

    let [x, y, z] = selectedItem.pos_mm;
    if (mode === "on_top") z += refB.maxZ - selB.minZ;
    else if (mode === "under") z += refB.minZ - selB.maxZ;
    else if (mode === "align_xy") {
      x += refB.cx - selB.cx;
      y += refB.cy - selB.cy;
    } else if (mode === "side_px") x += refB.maxX - selB.minX;
    else if (mode === "side_nx") x += refB.minX - selB.maxX;
    else if (mode === "side_py") y += refB.maxY - selB.minY;
    else if (mode === "side_ny") y += refB.minY - selB.maxY;

    patchItem(selectedItem.uid, {
      pos_mm: [Number(x.toFixed(2)), Number(y.toFixed(2)), Number(z.toFixed(2))],
    });
  };

  const handleCaliperPick = (pt: [number, number, number]) => {
    setCaliper((prev) => (!prev.p1 || (prev.p1 && prev.p2) ? { p1: pt, p2: null } : { p1: prev.p1, p2: pt }));
  };

  const caliperDist = useMemo(() => {
    if (!caliper.p1 || !caliper.p2) return null;
    const dx = caliper.p2[0] - caliper.p1[0];
    const dy = caliper.p2[1] - caliper.p1[1];
    const dz = caliper.p2[2] - caliper.p1[2];
    return {
      total: formatUnit(Math.hypot(dx, dy, dz), unit),
      dx: formatUnit(Math.abs(dx), unit),
      dy: formatUnit(Math.abs(dy), unit),
      dz: formatUnit(Math.abs(dz), unit),
    };
  }, [caliper, unit]);

  const q = searchQuery.trim().toLowerCase();
  const matchSearch = (text: string) => !q || text.toLowerCase().includes(q);

  const boards = hardwareParts.filter((p) => p.category === "board" && matchSearch(`${p.name} ${p.id} ${p.datasheet_source ?? ""}`));
  const motors = hardwareParts.filter((p) => (p.category === "motor" || p.category === "actuator") && matchSearch(`${p.name} ${p.id} ${p.datasheet_source ?? ""}`));
  const sensorDrivers = hardwareParts.filter((p) => (p.category === "sensor" || p.category === "driver") && matchSearch(`${p.name} ${p.id} ${p.datasheet_source ?? ""}`));
  const frames = hardwareParts.filter((p) => p.category === "frame" && matchSearch(`${p.name} ${p.id} ${p.datasheet_source ?? ""}`));
  const powerMotion = hardwareParts.filter((p) => (p.category === "battery" || p.category === "wheel" || p.category === "bearing") && matchSearch(`${p.name} ${p.id} ${p.datasheet_source ?? ""}`));
  const filteredAccs = libraryItems.filter((a) => matchSearch(`${a.name} ${a.thread_size} ${a.id}`));

  const activeHwList =
    catalogTab === "board"
      ? boards
      : catalogTab === "motor"
      ? motors
      : catalogTab === "sensor_driver"
      ? sensorDrivers
      : catalogTab === "frame"
      ? frames
      : catalogTab === "power"
      ? powerMotion
      : [];

  const selectedIsColliding = selectedItem ? analysis.collidingUids.has(selectedItem.uid) : false;
  const hiddenCount = assemblyItems.filter((it) => it.hidden).length;
  const xrayCount = assemblyItems.filter((it) => it.transparent).length;
  const hasActiveViewOverride =
    explodeFactor > 0.005 ||
    sectionConfig.mode !== "off" ||
    hiddenCount > 0 ||
    xrayCount > 0 ||
    displayStyle !== "shaded_edges";
  const filteredAssemblyItems = useMemo(() => {
    const tq = treeSearch.trim().toLowerCase();
    if (!tq) return assemblyItems;
    return assemblyItems.filter((it) => it.name.toLowerCase().includes(tq) || it.category.toLowerCase().includes(tq));
  }, [assemblyItems, treeSearch]);

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {/* Top Interactive Assembly Ribbon (Gizmo + Snap + Exploded View + Undo/Redo) */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          padding: "6px 10px",
          background: "#11161f",
          borderBottom: "1px solid #222a36",
          flexShrink: 0,
        }}
      >
        {/* Left: Gizmo Controls + Undo/Redo + Explode */}
        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
          <div className="segmented">
            <button
              className={`seg-btn ${gizmoMode === "translate" && !faceMateMode ? "active" : ""}`}
              style={{ padding: "3px 8px", fontSize: 11 }}
              onClick={() => {
                setGizmoMode("translate");
                setCaliperEnabled(false);
                setFaceMateMode(false);
              }}
              title="Kéo mũi tên 3D để di chuyển chi tiết (phím W)"
            >
              <Move size={12} /> Kéo 3D (W)
            </button>
            <button
              className={`seg-btn ${faceMateMode ? "active" : ""}`}
              style={{
                padding: "3px 8px",
                fontSize: 11,
                color: faceMateMode ? "#e0f2fe" : "#7dd3fc",
                border: faceMateMode ? "1px solid #38bdf8" : undefined,
              }}
              onClick={() => {
                setFaceMateMode((v) => {
                  const next = !v;
                  if (next) {
                    setCaliperEnabled(false);
                    resetFaceMatePicks();
                    onStatus("Chế độ Chọn mặt ghép 3D: nhấp Mặt 1 trên chi tiết cần di chuyển, sau đó nhấp Mặt 2 trên chi tiết chuẩn.");
                  }
                  return next;
                });
              }}
              title="Nhấp chọn trực tiếp 2 mặt trên 3D để ghép áp sát / đồng phẳng như SolidWorks"
            >
              <Link2 size={12} /> Chọn mặt ghép
            </button>
            <button
              className={`seg-btn ${gizmoMode === "rotate" ? "active" : ""}`}
              style={{ padding: "3px 8px", fontSize: 11 }}
              onClick={() => {
                setGizmoMode("rotate");
                setCaliperEnabled(false);
              }}
              title="Xoay vòng 3D trực tiếp (phím E)"
            >
              <RotateCw size={12} /> Xoay 3D (E)
            </button>
            <button
              className={`seg-btn ${gizmoMode === "off" ? "active" : ""}`}
              style={{ padding: "3px 7px", fontSize: 11 }}
              onClick={() => setGizmoMode("off")}
              title="Tắt trục Gizmo (phím Q)"
            >
              <MousePointer2 size={12} /> Chọn
            </button>
          </div>

          <select
            className="select"
            style={{ width: 82, padding: "3px 4px", fontSize: 11 }}
            value={gizmoSnapMm}
            onChange={(e) => setGizmoSnapMm(Number(e.target.value))}
            title="Bước bắt lưới khi kéo 3D"
          >
            <option value={0}>Kéo tự do</option>
            <option value={1}>Bước 1mm</option>
            <option value={2}>Bước 2mm</option>
            <option value={5}>Bước 5mm</option>
            <option value={10}>Bước 10mm</option>
          </select>

          <span className="tool-divider" />
          <button className="tool-btn" onClick={handleUndo} disabled={undoStack.length === 0} title="Hoàn tác (Ctrl+Z)">
            <Undo2 size={12} />
          </button>
          <button className="tool-btn" onClick={handleRedo} disabled={redoStack.length === 0} title="Làm lại (Ctrl+Y)">
            <Redo2 size={12} />
          </button>

          <span className="tool-divider" />
          <button
            className={`tool-btn ${showExplodePanel || explodeFactor > 0.01 ? "active" : ""}`}
            onClick={() => {
              const nextOpen = !showExplodePanel;
              setShowExplodePanel(nextOpen);
              if (nextOpen && explodeFactor < 0.05) setExplodeFactor(0.75);
            }}
            title="Phân rã các bộ phận (Exploded View chuẩn SolidWorks)"
          >
            <Expand size={12} /> Phân rã {explodeFactor > 0.01 ? `(${Math.round(explodeFactor * 100)}%)` : ""}
          </button>

          <button
            className={`tool-btn ${showSectionPanel || sectionConfig.mode !== "off" ? "active" : ""}`}
            onClick={() => {
              const nextOpen = !showSectionPanel;
              setShowSectionPanel(nextOpen);
              if (nextOpen && sectionConfig.mode === "off") {
                setSectionConfig((prev) => ({ ...prev, mode: "oblique", azimuthDeg: 45, tiltDeg: 18, offset: 0 }));
              }
            }}
            title="Mặt cắt chéo / Cắt góc 1/4 chuẩn SolidWorks"
          >
            <Scissors size={12} />{" "}
            {sectionConfig.mode === "off"
              ? "Mặt cắt chéo"
              : sectionConfig.mode === "oblique"
              ? `Cắt chéo ${sectionConfig.azimuthDeg}°`
              : sectionConfig.mode === "quarter"
              ? "Cắt góc 1/4"
              : `Cắt ${sectionConfig.mode}`}
          </button>

          {hasActiveViewOverride && (
            <button
              className="btn"
              style={{
                padding: "3px 8px",
                fontSize: 11,
                borderColor: "#f59e0b",
                color: "#fcd34d",
                background: "rgba(245, 158, 11, 0.14)",
              }}
              onClick={resetAllViewStates}
              title="Đưa Phân rã (0%), Mặt cắt (Tắt), Ẩn/X-Ray và góc nhìn về mặc định ban đầu"
            >
              <RotateCcw size={11} /> Về mặc định
            </button>
          )}

          {onSwitchMjcfPose &&
            activeMjcfPoses.length > 1 &&
            assemblyItems.some((it) => it.ref_id.startsWith("mjcf_")) && (
              <>
                <span className="tool-divider" />
                <div className="segmented" title="Đổi tư thế thực từ MuJoCo Keyframe">
                  {activeMjcfPoses.map((poseKey) => {
                    const labelMap: Record<string, string> = {
                      STAND: "Đứng",
                      INIT: "Chuẩn",
                      CROUCH: "Cúi thấp",
                      SIT: "Ngồi",
                      FOLD: "Gấp",
                      ZERO: "CAD 0°",
                    };
                    return (
                      <button
                        key={poseKey}
                        className={`seg-btn ${activeMjcfPose === poseKey ? "active" : ""}`}
                        style={{ padding: "3px 7px", fontSize: 10.5 }}
                        onClick={() => onSwitchMjcfPose(poseKey)}
                      >
                        {labelMap[poseKey] ?? poseKey}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

          <span className="tool-divider" />
          {analysis.collisions.length === 0 ? (
            <span className="badge badge-ok">
              <CheckCircle2 size={11} style={{ verticalAlign: "middle", marginRight: 3 }} />
              KHỚP TỐT
            </span>
          ) : (
            <span className="badge badge-err">
              <AlertTriangle size={11} style={{ verticalAlign: "middle", marginRight: 3 }} />
              {analysis.collisions.length} VA CHẠM
            </span>
          )}
        </div>

        {/* Right: Camera, Style, Tools, Import */}
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
          <div className="segmented">
            <button className={`seg-btn ${cameraPreset === "iso" ? "active" : ""}`} style={{ padding: "3px 6px", fontSize: 11 }} onClick={() => triggerCamera("iso")}>Iso</button>
            <button className={`seg-btn ${cameraPreset === "top" ? "active" : ""}`} style={{ padding: "3px 6px", fontSize: 11 }} onClick={() => triggerCamera("top")}>Trên</button>
            <button className={`seg-btn ${cameraPreset === "front" ? "active" : ""}`} style={{ padding: "3px 6px", fontSize: 11 }} onClick={() => triggerCamera("front")}>Trước</button>
            <button className={`seg-btn ${cameraPreset === "right" ? "active" : ""}`} style={{ padding: "3px 6px", fontSize: 11 }} onClick={() => triggerCamera("right")}>Phải</button>
          </div>
          <button className="tool-btn" onClick={() => triggerCamera("iso")} title="Căn giữa toàn cụm (Phím F)">
            <Maximize2 size={12} />
          </button>
          <select
            className="select"
            style={{ width: 96, padding: "3px 4px", fontSize: 11 }}
            value={displayStyle}
            onChange={(e) => setDisplayStyle(e.target.value as DisplayStyle)}
          >
            <option value="shaded_edges">Khối + Cạnh</option>
            <option value="shaded">Khối mượt</option>
            <option value="xray">X-Ray toàn cụm</option>
            <option value="wireframe">Khung dây</option>
          </select>
          <button
            className={`tool-btn ${viewportTheme === "light" ? "active" : ""}`}
            onClick={() => setViewportTheme((t) => (t === "dark" ? "light" : "dark"))}
            title="Đổi nền 3D Studio sáng (kiểu SolidWorks/Revit) / Nền tối CAD"
          >
            {viewportTheme === "light" ? <Sun size={12} /> : <Moon size={12} />}
          </button>
          <button
            className={`tool-btn ${showGrid ? "active" : ""}`}
            onClick={() => setShowGrid((v) => !v)}
            title="Ẩn/hiện lưới tọa độ sàn"
          >
            <Grid size={12} />
          </button>
          <button
            className={`tool-btn ${caliperEnabled ? "active" : ""}`}
            onClick={() => {
              setCaliperEnabled((v) => !v);
              setCaliper({ p1: null, p2: null });
            }}
          >
            <Ruler size={12} /> Đo
          </button>
          <button className={`tool-btn ${showWires ? "active" : ""}`} onClick={() => setShowWires((v) => !v)} title="Ẩn/hiện hệ thống dây điện 3D">
            <Cable size={12} /> Dây ({assemblyWires.length})
          </button>
          <button className={`tool-btn ${showCom ? "active" : ""}`} onClick={() => setShowCom((v) => !v)} title="Hiển thị Trọng tâm cụm">
            <Crosshair size={12} /> CoM
          </button>
          <button className="btn btn-primary" style={{ padding: "4px 8px" }} onClick={() => setShowImportModal(true)}>
            <FileUp size={12} /> Nhập .STEP/.STL
          </button>
          <button className="btn" style={{ padding: "4px 7px" }} onClick={() => setShowHardwareModal(true)} title="Quản lý thư viện phần cứng">
            <Settings2 size={12} />
          </button>
        </div>
      </div>

      <div className="workspace-body">
        <aside className="sidebar" style={{ width: 362 }}>
          {/* 1. Kho linh kiện Robotics chuẩn Datasheet & File STEP nhập ngoài */}
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <Cpu size={13} /> Thư viện Lắp ghép ({hardwareParts.length} mẫu)
              </div>
              <button className="tool-btn" style={{ fontSize: 10.5, color: "#38bdf8" }} onClick={() => setShowImportModal(true)}>
                <FileUp size={11} /> Nhập STEP/STL
              </button>
            </div>

            <div style={{ position: "relative" }}>
              <Search size={12} style={{ position: "absolute", left: 8, top: 8, color: "#64748b" }} />
              <input
                className="input"
                style={{ paddingLeft: 24, fontSize: 11 }}
                placeholder="Tìm RPi, ESP32, Luckfox, NEMA17, LiDAR, Caster..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 3 }}>
              <button className={`seg-btn ${catalogTab === "custom" ? "active" : ""}`} style={{ fontSize: 10, padding: "4px 4px", justifyContent: "center", border: "1px solid #222a36", borderRadius: 5 }} onClick={() => setCatalogTab("custom")}>
                Tự vẽ ({parts.length})
              </button>
              <button className={`seg-btn ${catalogTab === "board" ? "active" : ""}`} style={{ fontSize: 10, padding: "4px 4px", justifyContent: "center", border: "1px solid #222a36", borderRadius: 5 }} onClick={() => setCatalogTab("board")}>
                Board ({boards.length})
              </button>
              <button className={`seg-btn ${catalogTab === "motor" ? "active" : ""}`} style={{ fontSize: 10, padding: "4px 4px", justifyContent: "center", border: "1px solid #222a36", borderRadius: 5 }} onClick={() => setCatalogTab("motor")}>
                Motor ({motors.length})
              </button>
              <button className={`seg-btn ${catalogTab === "sensor_driver" ? "active" : ""}`} style={{ fontSize: 10, padding: "4px 4px", justifyContent: "center", border: "1px solid #222a36", borderRadius: 5 }} onClick={() => setCatalogTab("sensor_driver")}>
                Cảm biến ({sensorDrivers.length})
              </button>
              <button className={`seg-btn ${catalogTab === "frame" ? "active" : ""}`} style={{ fontSize: 10, padding: "4px 4px", justifyContent: "center", border: "1px solid #222a36", borderRadius: 5 }} onClick={() => setCatalogTab("frame")}>
                Khung/Gá ({frames.length})
              </button>
              <button className={`seg-btn ${catalogTab === "power" ? "active" : ""}`} style={{ fontSize: 10, padding: "4px 4px", justifyContent: "center", border: "1px solid #222a36", borderRadius: 5 }} onClick={() => setCatalogTab("power")}>
                Pin/Bánh ({powerMotion.length})
              </button>
              <button className={`seg-btn ${catalogTab === "acc" ? "active" : ""}`} style={{ gridColumn: "span 2", fontSize: 10, padding: "4px 4px", justifyContent: "center", border: "1px solid #222a36", borderRadius: 5 }} onClick={() => setCatalogTab("acc")}>
                Đinh / Vòng bi ({filteredAccs.length})
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 190, overflowY: "auto" }}>
              {catalogTab === "custom" &&
                parts.map((p) => {
                  const ready = Boolean(p.cadResponse && !p.cadResponse.empty && p.cadResponse.vertices.length > 0);
                  const d = p.cadResponse?.physics?.dimensions_mm;
                  return (
                    <div
                      key={p.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "6px 7px",
                        borderRadius: 6,
                        background: "#0d121a",
                        border: "1px solid #222a36",
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 11.5, display: "flex", alignItems: "center", gap: 5 }}>
                          <span style={{ width: 8, height: 8, borderRadius: "50%", background: p.color }} />
                          {p.name}
                        </div>
                        <div style={{ fontSize: 10, color: "#94a3b8" }}>
                          {ready && d
                            ? `${d[0].toFixed(0)}x${d[1].toFixed(0)}x${d[2].toFixed(1)} mm | ${((p.cadResponse?.physics?.mass_kg ?? 0) * 1000).toFixed(1)} g`
                            : "Chưa dựng khối 3D (sang Tab 2)"}
                        </div>
                      </div>
                      <button className="btn btn-primary" style={{ padding: "3px 7px", fontSize: 10.5 }} disabled={!ready} onClick={() => addCustomPart(p)}>
                        <Plus size={11} /> Lắp
                      </button>
                    </div>
                  );
                })}

              {catalogTab !== "custom" &&
                catalogTab !== "acc" &&
                activeHwList.map((hw) => {
                  const holeCount = (hw.mate_connectors ?? []).filter((m) => Boolean(m.screw)).length;
                  const isImported = hw.source_type === "imported_cad";
                  return (
                    <div
                      key={hw.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 6,
                        padding: "6px 7px",
                        borderRadius: 6,
                        background: "#0d121a",
                        border: "1px solid #222a36",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 11.2, color: "#eef2f6" }}>{hw.name}</div>
                        <div style={{ fontSize: 10, color: "#94a3b8", marginTop: 1 }}>
                          {hw.dimensions_mm.length}x{hw.dimensions_mm.width}x{hw.dimensions_mm.height} mm | {(hw.physics.mass_kg * 1000).toFixed(0)}g
                          {holeCount > 0 ? ` | ${holeCount} lỗ vít` : ""}
                        </div>
                        <div style={{ display: "flex", gap: 4, marginTop: 2, alignItems: "center" }}>
                          <span className={`badge ${isImported ? "badge-warn" : "badge-ok"}`} style={{ fontSize: 9 }}>
                            {isImported ? "CAD .STEP/.STL" : "DATASHEET"}
                          </span>
                          {hw.datasheet_source && (
                            <span style={{ fontSize: 9.5, color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {hw.datasheet_source}
                            </span>
                          )}
                        </div>
                      </div>
                      <button className="btn btn-primary" style={{ padding: "3px 7px", fontSize: 10.5, flexShrink: 0 }} onClick={() => addHardwarePart(hw)}>
                        <Plus size={11} /> Lắp
                      </button>
                    </div>
                  );
                })}

              {catalogTab === "acc" &&
                filteredAccs.map((acc) => (
                  <div
                    key={acc.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "5px 7px",
                      borderRadius: 6,
                      background: "#0d121a",
                      border: "1px solid #222a36",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 11 }}>{acc.name}</div>
                      <div style={{ fontSize: 10, color: "#94a3b8" }}>{acc.thread_size} | {acc.mass_g} g</div>
                    </div>
                    <button className="btn" style={{ padding: "3px 7px", fontSize: 10.5 }} onClick={() => addAccessoryPart(acc)}>
                      <Plus size={11} /> Lắp
                    </button>
                  </div>
                ))}
            </div>
          </div>

          {/* 2. Cây thành phần cụm lắp ghép (Tìm kiếm / Cô lập / Ẩn / X-Ray / Khóa / Xóa) */}
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <Layers size={13} /> Thành phần ({assemblyItems.length})
              </div>
              <div style={{ display: "flex", gap: 3 }}>
                {(hiddenCount > 0 || xrayCount > 0) && (
                  <button
                    className="tool-btn active"
                    style={{ fontSize: 10, padding: "2px 5px" }}
                    onClick={showAllItems}
                    title="Hiện lại tất cả chi tiết đang ẩn hoặc X-Ray"
                  >
                    <Eye size={10} /> Hiện hết
                  </button>
                )}
                {selectedUid && (
                  <button
                    className="tool-btn"
                    style={{ fontSize: 10, padding: "2px 5px" }}
                    onClick={toggleIsolateSelected}
                    title="Cô lập chi tiết đang chọn (phím I — giống Revit/SolidWorks Isolate)"
                  >
                    <Focus size={10} /> Cô lập
                  </button>
                )}
                {assemblyItems.length > 0 && (
                  <button
                    className="tool-btn"
                    style={{ fontSize: 10, padding: "2px 5px" }}
                    onClick={() => {
                      commitItems([]);
                      setSelectedUid(null);
                    }}
                  >
                    Xóa hết
                  </button>
                )}
              </div>
            </div>

            {assemblyItems.length > 6 && (
              <div style={{ position: "relative" }}>
                <Search size={11} style={{ position: "absolute", left: 7, top: 7, color: "#64748b" }} />
                <input
                  className="input"
                  style={{ paddingLeft: 22, paddingTop: 3, paddingBottom: 3, fontSize: 10.5 }}
                  placeholder="Lọc nhanh bộ phận (VD: servo, leg, head, bearing)..."
                  value={treeSearch}
                  onChange={(e) => setTreeSearch(e.target.value)}
                />
              </div>
            )}

            {assemblyItems.length === 0 ? (
              <div style={{ fontSize: 11.5, color: "#64748b" }}>
                Chọn chi tiết hoặc linh kiện ở trên để bấm <b>Lắp</b>, sau đó nhấp trực tiếp trên 3D để kéo mũi tên định vị.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 165, overflowY: "auto" }}>
                {filteredAssemblyItems.map((it) => {
                  const isSel = it.uid === selectedUid;
                  const isCol = analysis.collidingUids.has(it.uid);
                  return (
                    <div
                      key={it.uid}
                      onClick={() => setSelectedUid(it.uid)}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 4,
                        padding: "5px 7px",
                        borderRadius: 6,
                        cursor: "pointer",
                        opacity: it.hidden ? 0.45 : 1,
                        background: isCol
                          ? "rgba(239, 68, 68, 0.16)"
                          : isSel
                          ? "rgba(37, 99, 235, 0.16)"
                          : "#0d121a",
                        border: isCol
                          ? "1px solid #ef4444"
                          : isSel
                          ? "1px solid #38bdf8"
                          : "1px solid #222a36",
                        fontSize: 11.2,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0, flex: 1 }}>
                        <span style={{ width: 8, height: 8, borderRadius: "50%", background: isCol ? "#ef4444" : it.color, flexShrink: 0 }} />
                        <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {it.name}
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: 2, flexShrink: 0 }}>
                        <button
                          className="tool-btn"
                          style={{ padding: "2px 3px" }}
                          title="Phóng camera tới đúng chi tiết này"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedUid(it.uid);
                            focusOnItem(it.uid);
                          }}
                        >
                          <Focus size={10} />
                        </button>
                        <button
                          className={`tool-btn ${it.transparent ? "active" : ""}`}
                          style={{ padding: "2px 4px", fontSize: 9.5 }}
                          title="Nhìn xuyên thấu (X-Ray)"
                          onClick={(e) => {
                            e.stopPropagation();
                            patchItem(it.uid, { transparent: !it.transparent }, false);
                          }}
                        >
                          X-Ray
                        </button>
                        <button
                          className="tool-btn"
                          style={{ padding: "2px 3px" }}
                          title={it.hidden ? "Hiện chi tiết" : "Ẩn chi tiết"}
                          onClick={(e) => {
                            e.stopPropagation();
                            patchItem(it.uid, { hidden: !it.hidden }, false);
                          }}
                        >
                          {it.hidden ? <EyeOff size={11} /> : <Eye size={11} />}
                        </button>
                        <button
                          className={`tool-btn ${it.locked ? "active" : ""}`}
                          style={{ padding: "2px 3px" }}
                          title={it.locked ? "Mở khóa vị trí" : "Khóa cố định vị trí"}
                          onClick={(e) => {
                            e.stopPropagation();
                            patchItem(it.uid, { locked: !it.locked }, false);
                          }}
                        >
                          {it.locked ? <Lock size={11} /> : <Unlock size={11} />}
                        </button>
                        <button
                          className="tool-btn"
                          style={{ padding: "2px 3px" }}
                          title="Xóa"
                          onClick={(e) => {
                            e.stopPropagation();
                            commitItems(assemblyItems.filter((x) => x.uid !== it.uid));
                            if (selectedUid === it.uid) setSelectedUid(null);
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Bảng chỉnh vị trí nâng cao: Đổi tên, Nudge, Xoay 90°, Đối xứng, Tách va chạm, Mate & Trụ đỡ */}
          {selectedItem && (
            <div className="section-card" style={{ borderColor: "rgba(56, 189, 248, 0.45)" }}>
              <div className="section-header">
                <div className="section-title" style={{ color: "#38bdf8" }}>
                  <Magnet size={13} /> Điều chỉnh lắp đặt
                </div>
                <div style={{ display: "flex", gap: 3 }}>
                  <button className="tool-btn" onClick={() => mirrorSelected("X")} title="Tạo bản đối xứng qua trục X (lật Y)">
                    <FlipVertical2 size={11} /> ĐX X
                  </button>
                  <button className="tool-btn" onClick={() => mirrorSelected("Y")} title="Tạo bản đối xứng qua trục Y (lật X)">
                    <FlipHorizontal2 size={11} /> ĐX Y
                  </button>
                  <button className="tool-btn" onClick={duplicateSelected} title="Nhân bản (Ctrl+D)">
                    <Copy size={11} />
                  </button>
                </div>
              </div>

              {/* Rename selected item */}
              <input
                className="input"
                style={{ fontSize: 11.5, fontWeight: 600 }}
                value={selectedItem.name}
                onChange={(e) => patchItem(selectedItem.uid, { name: e.target.value }, false)}
                placeholder="Đặt tên bộ phận (VD: Motor trái, Bánh trước phải)..."
              />

              {selectedItem.locked && (
                <div style={{ fontSize: 10.5, color: "#fde047", background: "rgba(234,179,8,0.12)", padding: "4px 7px", borderRadius: 5 }}>
                  Chi tiết đang bị khóa cố định vị trí. Mở khóa biểu tượng ổ khóa để di chuyển.
                </div>
              )}

              {/* X / Y / Z inputs + Quick Nudge -5 / -1 / +1 / +5 mm */}
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {(["X", "Y", "Z"] as const).map((ax, i) => (
                  <div key={ax} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ width: 16, fontWeight: 700, fontSize: 11, color: i === 0 ? "#f87171" : i === 1 ? "#4ade80" : "#60a5fa" }}>
                      {ax}
                    </span>
                    <button className="tool-btn" style={{ padding: "2px 4px", fontSize: 10 }} disabled={selectedItem.locked} onClick={() => nudgeSelected(i as 0 | 1 | 2, -5)}>-5</button>
                    <button className="tool-btn" style={{ padding: "2px 4px", fontSize: 10 }} disabled={selectedItem.locked} onClick={() => nudgeSelected(i as 0 | 1 | 2, -1)}>-1</button>
                    <input
                      type="number"
                      step={unitSpec.step}
                      disabled={selectedItem.locked}
                      className="input"
                      style={{ flex: 1, padding: "3px 5px", fontSize: 11, textAlign: "center" }}
                      value={fromMm(selectedItem.pos_mm[i], unit)}
                      onChange={(e) => {
                        const pos: [number, number, number] = [...selectedItem.pos_mm];
                        pos[i] = toMm(Number(e.target.value), unit);
                        patchItem(selectedItem.uid, { pos_mm: pos });
                      }}
                    />
                    <button className="tool-btn" style={{ padding: "2px 4px", fontSize: 10 }} disabled={selectedItem.locked} onClick={() => nudgeSelected(i as 0 | 1 | 2, 1)}>+1</button>
                    <button className="tool-btn" style={{ padding: "2px 4px", fontSize: 10 }} disabled={selectedItem.locked} onClick={() => nudgeSelected(i as 0 | 1 | 2, 5)}>+5</button>
                  </div>
                ))}
              </div>

              {/* Quick 90-degree Rotation Buttons + Custom Angle inputs */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }}>
                <button className="btn" style={{ padding: "4px 4px", fontSize: 10.5 }} disabled={selectedItem.locked} onClick={() => rotateSelected90(0)}>+90° X</button>
                <button className="btn" style={{ padding: "4px 4px", fontSize: 10.5 }} disabled={selectedItem.locked} onClick={() => rotateSelected90(1)}>+90° Y</button>
                <button className="btn" style={{ padding: "4px 4px", fontSize: 10.5 }} disabled={selectedItem.locked} onClick={() => rotateSelected90(2)}>+90° Z</button>
                <button
                  className="btn"
                  style={{ padding: "4px 4px", fontSize: 10.5 }}
                  disabled={selectedItem.locked}
                  onClick={() => patchItem(selectedItem.uid, { rot_deg: [0, 0, 0] })}
                  title="Đưa góc xoay về 0°"
                >
                  <RotateCcw size={10} /> 0°
                </button>
              </div>

              <div className="btn-row">
                {(["RX", "RY", "RZ"] as const).map((ax, i) => (
                  <label key={ax} className="field-label" style={{ flex: 1 }}>
                    <span>{ax} (°)</span>
                    <input
                      type="number"
                      step={15}
                      disabled={selectedItem.locked}
                      className="input"
                      style={{ padding: "3px 5px", fontSize: 11 }}
                      value={selectedItem.rot_deg[i]}
                      onChange={(e) => {
                        const rot: [number, number, number] = [...selectedItem.rot_deg];
                        rot[i] = Number(e.target.value);
                        patchItem(selectedItem.uid, { rot_deg: rot });
                      }}
                    />
                  </label>
                ))}
              </div>

              {/* Floor drop + Auto-Resolve Collision */}
              <div className="btn-row">
                <button className="btn" style={{ flex: 1, fontSize: 10.5 }} disabled={selectedItem.locked} onClick={dropToFloor}>
                  <ArrowDownToLine size={11} /> Chạm sàn Z=0
                </button>
                {selectedIsColliding && (
                  <button className="btn btn-primary" style={{ flex: 1.2, fontSize: 10.5, background: "#dc2626" }} disabled={selectedItem.locked} onClick={autoResolveCollision}>
                    <ShieldCheck size={11} /> Tự tách va chạm
                  </button>
                )}
              </div>

              {/* Mate Snap to Reference Part */}
              {assemblyItems.length >= 2 && (
                <>
                  <label className="field-label">
                    <span>Căn khớp sát mặt (Mate) theo:</span>
                    <select
                      className="select"
                      value={mateRefUid || assemblyItems.find((i) => i.uid !== selectedItem.uid)?.uid || ""}
                      onChange={(e) => setMateRefUid(e.target.value)}
                    >
                      {assemblyItems
                        .filter((i) => i.uid !== selectedItem.uid)
                        .map((i) => (
                          <option key={i.uid} value={i.uid}>{i.name}</option>
                        ))}
                    </select>
                  </label>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 3 }}>
                    <button className="btn" style={{ padding: "4px 3px", fontSize: 10 }} disabled={selectedItem.locked} onClick={() => snapToReference("on_top")}>Mặt trên</button>
                    <button className="btn" style={{ padding: "4px 3px", fontSize: 10 }} disabled={selectedItem.locked} onClick={() => snapToReference("under")}>Mặt đáy</button>
                    <button className="btn" style={{ padding: "4px 3px", fontSize: 10 }} disabled={selectedItem.locked} onClick={() => snapToReference("align_xy")}>Tâm XY</button>
                    <button className="btn" style={{ padding: "4px 3px", fontSize: 10 }} disabled={selectedItem.locked} onClick={() => snapToReference("side_px")}>Cạnh +X</button>
                    <button className="btn" style={{ padding: "4px 3px", fontSize: 10 }} disabled={selectedItem.locked} onClick={() => snapToReference("side_nx")}>Cạnh -X</button>
                    <button className="btn" style={{ padding: "4px 3px", fontSize: 10 }} disabled={selectedItem.locked} onClick={() => snapToReference("side_py")}>Cạnh +Y</button>
                    <button className="btn" style={{ padding: "4px 3px", fontSize: 10, gridColumn: "span 2" }} disabled={selectedItem.locked} onClick={() => snapToReference("side_ny")}>Cạnh -Y</button>
                  </div>
                  <div className="btn-row" style={{ marginTop: 4 }}>
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: 10, padding: "3px 5px" }}
                      onClick={() => {
                        const parentUid = mateRefUid || assemblyItems.find((i) => i.uid !== selectedItem.uid)?.uid;
                        if (!parentUid || parentUid === selectedItem.uid) return;
                        const nm: AssemblyMateConstraint = {
                          id: `mate_${Date.now().toString(36).slice(-5)}`,
                          parentUid,
                          childUid: selectedItem.uid,
                          kind: "rigid",
                          axis: "Z",
                          angleDeg: 0,
                          minDeg: -90,
                          maxDeg: 90,
                          baseRotDeg: [...selectedItem.rot_deg],
                        };
                        setMates((prev) => [...prev.filter((m) => m.childUid !== selectedItem.uid), nm]);
                        onStatus(`Đã khóa cứng "${selectedItem.name}" đi theo chi tiết cha`);
                      }}
                    >
                      <Lock size={10} /> Khóa cứng (Rigid)
                    </button>
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: 10, padding: "3px 5px" }}
                      onClick={() => {
                        const parentUid = mateRefUid || assemblyItems.find((i) => i.uid !== selectedItem.uid)?.uid;
                        if (!parentUid || parentUid === selectedItem.uid) return;
                        const nm: AssemblyMateConstraint = {
                          id: `mate_${Date.now().toString(36).slice(-5)}`,
                          parentUid,
                          childUid: selectedItem.uid,
                          kind: "revolute",
                          axis: "Y",
                          angleDeg: 0,
                          minDeg: -90,
                          maxDeg: 90,
                          baseRotDeg: [...selectedItem.rot_deg],
                        };
                        setMates((prev) => [...prev.filter((m) => m.childUid !== selectedItem.uid), nm]);
                        onStatus(`Đã gắn khớp quay (Revolute) cho "${selectedItem.name}"`);
                      }}
                    >
                      <RotateCw size={10} /> Khớp quay
                    </button>
                  </div>
                </>
              )}

              {/* Auto-Spawn Brass PCB Standoffs & Project Mounting Holes to 2D Sketch */}
              {selectedMountHoles.length > 0 && (
                <div style={{ paddingTop: 6, borderTop: "1px solid #222a36", display: "flex", flexDirection: "column", gap: 5 }}>
                  <button className="btn" style={{ fontSize: 10.5, borderColor: "#d97706", color: "#fbbf24" }} onClick={spawnBoardStandoffs}>
                    <Plus size={11} /> Tự động gắn {selectedMountHoles.length} trụ đồng đỡ ({selectedMountHoles[0]?.screw}) xuống mặt nền
                  </button>
                  {parts.length > 0 && (
                    <div className="btn-row">
                      <select
                        className="select"
                        style={{ flex: 1, fontSize: 11 }}
                        value={holeTargetPartId || parts[0].id}
                        onChange={(e) => setHoleTargetPartId(e.target.value)}
                      >
                        {parts.map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                      <button className="btn btn-primary" style={{ fontSize: 10.5, padding: "4px 8px" }} onClick={handleProjectHoles}>
                        <Crosshair size={11} /> Khoan khớp lỗ
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4. Kiểm tra Va chạm */}
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                {analysis.collisions.length === 0 ? (
                  <CheckCircle2 size={13} color="#22c55e" />
                ) : (
                  <AlertTriangle size={13} color="#ef4444" />
                )}
                Kiểm tra va chạm & Lắp ghép
              </div>
              <span className={`badge ${analysis.collisions.length === 0 ? "badge-ok" : "badge-err"}`}>
                {analysis.collisions.length === 0 ? "ĐẠT" : `${analysis.collisions.length} LỖI`}
              </span>
            </div>

            {analysis.collisions.length === 0 ? (
              <div style={{ fontSize: 11.5, color: "#86efac" }}>
                Không phát hiện cấn giao nhau giữa các chi tiết, board mạch, cảm biến và động cơ.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <button
                  className="btn"
                  style={{ fontSize: 10.5, borderColor: "#f59e0b", color: "#fde68a", background: "rgba(146, 64, 14, 0.28)" }}
                  onClick={autoResolveAllCollisions}
                >
                  <Sparkles size={12} /> Tự tách tất cả va chạm ({analysis.collisions.length})
                </button>
                {analysis.collisions.map((c, idx) => (
                  <div
                    key={idx}
                    onClick={() => setSelectedUid(c.uidB)}
                    style={{
                      fontSize: 11,
                      padding: "6px 8px",
                      borderRadius: 5,
                      cursor: "pointer",
                      background: "rgba(127, 29, 29, 0.35)",
                      borderLeft: "3px solid #ef4444",
                    }}
                  >
                    <div style={{ fontWeight: 600, color: "#fecaca" }}>
                      {c.nameA} cấn {c.nameB}
                    </div>
                    <div style={{ color: "#fca5a5", marginTop: 2 }}>
                      Giao cắt: {c.ox.toFixed(1)} x {c.oy.toFixed(1)} x {c.oz.toFixed(1)} mm ({c.volMm3.toFixed(0)} mm3)
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid #222a36", display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#7dd3fc" }}>Kiểm tra Điện &amp; Tiết diện Dây (ERC)</div>
              <div style={{ fontSize: 9.2, color: "#94a3b8" }}>Thiết kế mạch in PCB 2 lớp, tự đi dây &amp; xuất Gerber/KiCad tại <b>Tab 8 (PCB)</b>.</div>
              {electricalChecks.map((ck, idx) => (
                <div
                  key={idx}
                  style={{
                    fontSize: 9.5,
                    padding: "3px 6px",
                    borderRadius: 4,
                    background: ck.level === "err" ? "rgba(127,29,29,0.35)" : ck.level === "warn" ? "rgba(120,53,15,0.28)" : "rgba(20,83,45,0.24)",
                    border: `1px solid ${ck.level === "err" ? "rgba(239,68,68,0.45)" : ck.level === "warn" ? "rgba(245,158,11,0.4)" : "rgba(34,197,94,0.35)"}`,
                    color: ck.level === "err" ? "#fecaca" : ck.level === "warn" ? "#fde68a" : "#86efac",
                  }}
                >
                  {ck.text}
                </div>
              ))}
            </div>

            <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid #222a36", display: "flex", flexDirection: "column", gap: 5 }}>
              <button
                className="btn"
                style={{ fontSize: 10.5, borderColor: "#22c55e", color: "#86efac" }}
                disabled={assemblyItems.length === 0}
                onClick={exportAssemblyStep}
                title="Xuất toàn bộ cụm lắp ghép thành 1 file ISO .step đa thân cho CNC/SolidWorks"
              >
                <Download size={11} /> Xuất STEP Lắp ghép đa thân (.step)
              </button>
              <button
                className="btn"
                style={{ fontSize: 10.5, borderColor: "#0284c7", color: "#7dd3fc" }}
                disabled={meshColBusy || assemblyItems.length < 2}
                onClick={runMeshCollisionCheck}
                title="Kiểm tra giao cắt tam giác 3D thật (trimesh BVH / Möller-Trumbore)"
              >
                <ShieldCheck size={11} /> {meshColBusy ? "Đang quét tam giác 3D..." : "Kiểm tra Va chạm 3D Thật (Mesh BVH)"}
              </button>
              {meshColResult && (
                <div
                  style={{
                    fontSize: 10.5,
                    padding: "5px 7px",
                    borderRadius: 5,
                    background: meshColResult.collision_count === 0 ? "rgba(20,83,45,0.3)" : "rgba(127,29,29,0.35)",
                    border: `1px solid ${meshColResult.collision_count === 0 ? "rgba(34,197,94,0.35)" : "rgba(239,68,68,0.45)"}`,
                    color: meshColResult.collision_count === 0 ? "#86efac" : "#fecaca",
                  }}
                >
                  <div style={{ fontWeight: 600 }}>
                    {meshColResult.collision_count === 0
                      ? `ĐẠT — 0 giao cắt tam giác (${meshColResult.checked_count} chi tiết)`
                      : `${meshColResult.collision_count} cặp cấn thật (${meshColResult.backend})`}
                  </div>
                  {meshColResult.collisions.map((c, idx) => (
                    <div
                      key={idx}
                      onClick={() => setSelectedUid(c.uid_b)}
                      style={{ marginTop: 2, cursor: "pointer", color: "#fca5a5" }}
                    >
                      {c.name_a} cấn {c.name_b} tại ({c.contact_point_mm[0]}, {c.contact_point_mm[1]}, {c.contact_point_mm[2]}) mm
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4.5. Hệ thống Dây điện 3D (Wiring Harness) */}
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <Cable size={13} /> Dây điện & Cáp 3D ({assemblyWires.length})
              </div>
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  className="tool-btn"
                  style={{ fontSize: 10, color: "#7dd3fc", borderColor: "rgba(56,189,248,0.4)" }}
                  disabled={assemblyItems.length < 2}
                  onClick={autoRouteSmartWires}
                  title="Tự động nối dây nguồn, bus động cơ và tín hiệu cảm biến"
                >
                  <Sparkles size={10} /> Tự đi dây
                </button>
                <button className={`tool-btn ${showWires ? "active" : ""}`} style={{ fontSize: 10 }} onClick={() => setShowWires((v) => !v)}>
                  {showWires ? "Đang hiện" : "Đang ẩn"}
                </button>
              </div>
            </div>

            {assemblyItems.length >= 2 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <div className="btn-row">
                  <select
                    className="select"
                    style={{ flex: 1, fontSize: 10.5 }}
                    value={wireFromUid || assemblyItems[0]?.uid || ""}
                    onChange={(e) => setWireFromUid(e.target.value)}
                  >
                    {assemblyItems.map((it) => (
                      <option key={it.uid} value={it.uid}>Từ: {it.name}</option>
                    ))}
                  </select>
                  <select
                    className="select"
                    style={{ flex: 1, fontSize: 10.5 }}
                    value={wireToUid || assemblyItems[1]?.uid || ""}
                    onChange={(e) => setWireToUid(e.target.value)}
                  >
                    {assemblyItems.map((it) => (
                      <option key={it.uid} value={it.uid}>Tới: {it.name}</option>
                    ))}
                  </select>
                </div>
                <div className="btn-row">
                  <select
                    className="select"
                    style={{ flex: 1, fontSize: 10.5 }}
                    value={wireType}
                    onChange={(e) => setWireType(e.target.value as AssemblyWireRoute["wire_type"])}
                  >
                    <option value="power_pos">Nguồn +V (Đỏ)</option>
                    <option value="power_gnd">Nguồn GND (Đen)</option>
                    <option value="servo_bus">Bus Servo / Motor (Cam)</option>
                    <option value="signal_i2c">Tín hiệu I2C/UART (Xanh)</option>
                    <option value="camera_csi">Cáp Camera / USB (Tím)</option>
                  </select>
                  <button
                    className="btn btn-primary"
                    style={{ padding: "3px 8px", fontSize: 10.5 }}
                    onClick={() => {
                      const fUid = wireFromUid || assemblyItems[0]?.uid;
                      const tUid = wireToUid || assemblyItems[1]?.uid;
                      if (!fUid || !tUid || fUid === tUid) return;
                      const fromIt = assemblyItems.find((i) => i.uid === fUid);
                      const toIt = assemblyItems.find((i) => i.uid === tUid);
                      const colorMap: Record<AssemblyWireRoute["wire_type"], string> = {
                        power_pos: "#ef4444",
                        power_gnd: "#1e293b",
                        servo_bus: "#f97316",
                        signal_i2c: "#38bdf8",
                        camera_csi: "#a855f7",
                      };
                      const w: AssemblyWireRoute = {
                        uid: `w_${Date.now().toString(36).slice(-5)}`,
                        name: `${fromIt?.name ?? "A"} -> ${toIt?.name ?? "B"}`,
                        wire_type: wireType,
                        from_uid: fUid,
                        to_uid: tUid,
                        color: colorMap[wireType],
                        diameter_mm: wireType.startsWith("power") ? 2.2 : 1.6,
                        slack_mm: 10,
                      };
                      onUpdateAssemblyWires([...assemblyWires, w]);
                      setShowWires(true);
                    }}
                  >
                    <Plus size={11} /> Nối dây
                  </button>
                </div>
              </div>
            )}

            {assemblyWires.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 3, maxHeight: 115, overflowY: "auto" }}>
                {assemblyWires.map((w) => (
                  <div key={w.uid} className="field-row" style={{ fontSize: 10.5, padding: "3px 6px", background: "#0d121a", borderRadius: 4, border: "1px solid #222a36" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      <span style={{ width: 8, height: 8, borderRadius: "50%", background: w.color, border: "1px solid #475569", flexShrink: 0 }} />
                      {w.name}
                    </span>
                    <button
                      className="tool-btn"
                      style={{ padding: "1px 3px" }}
                      onClick={() => onUpdateAssemblyWires(assemblyWires.filter((x) => x.uid !== w.uid))}
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid #222a36", display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#7dd3fc" }}>Kiểm tra Điện &amp; Tiết diện Dây (ERC)</div>
              <div style={{ fontSize: 9.2, color: "#94a3b8" }}>Thiết kế mạch in PCB 2 lớp, tự đi dây &amp; xuất Gerber/KiCad tại <b>Tab 8 (PCB)</b>.</div>
              {electricalChecks.map((ck, idx) => (
                <div
                  key={idx}
                  style={{
                    fontSize: 9.5,
                    padding: "3px 6px",
                    borderRadius: 4,
                    background: ck.level === "err" ? "rgba(127,29,29,0.35)" : ck.level === "warn" ? "rgba(120,53,15,0.28)" : "rgba(20,83,45,0.24)",
                    border: `1px solid ${ck.level === "err" ? "rgba(239,68,68,0.45)" : ck.level === "warn" ? "rgba(245,158,11,0.4)" : "rgba(34,197,94,0.35)"}`,
                    color: ck.level === "err" ? "#fecaca" : ck.level === "warn" ? "#fde68a" : "#86efac",
                  }}
                >
                  {ck.text}
                </div>
              ))}
            </div>

            <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid #222a36", display: "flex", flexDirection: "column", gap: 5 }}>
              <button
                className="btn"
                style={{ fontSize: 10.5, borderColor: "#22c55e", color: "#86efac" }}
                disabled={assemblyItems.length === 0}
                onClick={exportAssemblyStep}
                title="Xuất toàn bộ cụm lắp ghép thành 1 file ISO .step đa thân cho CNC/SolidWorks"
              >
                <Download size={11} /> Xuất STEP Lắp ghép đa thân (.step)
              </button>
              <button
                className="btn"
                style={{ fontSize: 10.5, borderColor: "#0284c7", color: "#7dd3fc" }}
                disabled={meshColBusy || assemblyItems.length < 2}
                onClick={runMeshCollisionCheck}
                title="Kiểm tra giao cắt tam giác 3D thật (trimesh BVH / Möller-Trumbore)"
              >
                <ShieldCheck size={11} /> {meshColBusy ? "Đang quét tam giác 3D..." : "Kiểm tra Va chạm 3D Thật (Mesh BVH)"}
              </button>
              {meshColResult && (
                <div
                  style={{
                    fontSize: 10.5,
                    padding: "5px 7px",
                    borderRadius: 5,
                    background: meshColResult.collision_count === 0 ? "rgba(20,83,45,0.3)" : "rgba(127,29,29,0.35)",
                    border: `1px solid ${meshColResult.collision_count === 0 ? "rgba(34,197,94,0.35)" : "rgba(239,68,68,0.45)"}`,
                    color: meshColResult.collision_count === 0 ? "#86efac" : "#fecaca",
                  }}
                >
                  <div style={{ fontWeight: 600 }}>
                    {meshColResult.collision_count === 0
                      ? `ĐẠT — 0 giao cắt tam giác (${meshColResult.checked_count} chi tiết)`
                      : `${meshColResult.collision_count} cặp cấn thật (${meshColResult.backend})`}
                  </div>
                  {meshColResult.collisions.map((c, idx) => (
                    <div
                      key={idx}
                      onClick={() => setSelectedUid(c.uid_b)}
                      style={{ marginTop: 2, cursor: "pointer", color: "#fca5a5" }}
                    >
                      {c.name_a} cấn {c.name_b} tại ({c.contact_point_mm[0]}, {c.contact_point_mm[1]}, {c.contact_point_mm[2]}) mm
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4.6. Ràng buộc khớp bền vững (Persistent Mates) & Bộ giải đa khớp Mate Solver */}
          {assemblyItems.length >= 2 && (
            <div className="section-card">
              <div className="section-title" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Lock size={13} /> Bộ giải Mate ({mates.length})
                </span>
                <button
                  className="btn btn-primary"
                  style={{ fontSize: 9.5, padding: "2px 7px" }}
                  disabled={solverBusy || mates.length === 0}
                  onClick={() => void runMateSolver()}
                >
                  {solverBusy ? "Đang giải..." : "Giải hệ Mate"}
                </button>
              </div>
              {selectedUid && mateRefUid && mateRefUid !== selectedUid && (
                <div style={{ display: "flex", gap: 4, alignItems: "center", marginBottom: 6, flexWrap: "wrap" }}>
                  <select className="select" style={{ flex: 1, minWidth: 92, fontSize: 10, padding: "2px 4px" }} value={newMateKind} onChange={(e) => setNewMateKind(e.target.value as "coincident" | "concentric" | "distance" | "revolute")}>
                    <option value="coincident">Tiếp xúc mặt</option>
                    <option value="concentric">Đồng tâm</option>
                    <option value="distance">Khoảng cách</option>
                    <option value="revolute">Khớp quay</option>
                  </select>
                  <select className="select" style={{ width: 46, fontSize: 10, padding: "2px 4px" }} value={newMateAxis} onChange={(e) => setNewMateAxis(e.target.value as "X" | "Y" | "Z")}>
                    <option value="X">X</option>
                    <option value="Y">Y</option>
                    <option value="Z">Z</option>
                  </select>
                  {newMateKind === "distance" && (
                    <input type="number" className="input" style={{ width: 52, fontSize: 10, padding: "2px 4px" }} value={newMateDist} onChange={(e) => setNewMateDist(Number(e.target.value))} />
                  )}
                  <button
                    className="btn"
                    style={{ fontSize: 10, padding: "2px 6px" }}
                    onClick={() => {
                      const child = assemblyItems.find((i) => i.uid === selectedUid);
                      if (!child) return;
                      setMates((prev) => [
                        ...prev,
                        {
                          id: `mate_${Date.now()}`,
                          parentUid: mateRefUid,
                          childUid: selectedUid,
                          kind: newMateKind,
                          axis: newMateAxis,
                          angleDeg: 0,
                          minDeg: -90,
                          maxDeg: 90,
                          baseRotDeg: [...child.rot_deg],
                          distanceMm: newMateDist,
                        },
                      ]);
                    }}
                  >
                    + Thêm Mate
                  </button>
                </div>
              )}
              {solverReport && (
                <div
                  style={{
                    fontSize: 10,
                    padding: "4px 6px",
                    marginBottom: 6,
                    borderRadius: 4,
                    background: solverReport.over_constrained ? "rgba(239,68,68,0.12)" : "rgba(34,197,94,0.1)",
                    border: `1px solid ${solverReport.over_constrained ? "#ef4444" : "#22c55e"}`,
                    color: solverReport.over_constrained ? "#fca5a5" : "#86efac",
                  }}
                >
                  Residual: {solverReport.residual_mm} mm | DOF: {solverReport.estimated_dof} | {solverReport.iterations} vòng lặp
                  {solverReport.conflicts.map((c, idx) => (
                    <div key={idx} style={{ marginTop: 2 }}>{c.message}</div>
                  ))}
                </div>
              )}
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {mates.map((m) => {
                  const pName = assemblyItems.find((i) => i.uid === m.parentUid)?.name ?? m.parentUid;
                  const cName = assemblyItems.find((i) => i.uid === m.childUid)?.name ?? m.childUid;
                  const axisIdx = m.axis === "X" ? 0 : m.axis === "Y" ? 1 : 2;
                  const kindLabel =
                    m.kind === "rigid"
                      ? "Rigid"
                      : m.kind === "revolute"
                      ? "Rev"
                      : m.kind === "concentric"
                      ? "Đồng tâm"
                      : m.kind === "distance"
                      ? `Cách ${m.distanceMm ?? 10}mm`
                      : "Tiếp xúc";
                  return (
                    <div key={m.id} style={{ padding: "5px 6px", borderRadius: 5, background: "#0d121a", border: "1px solid #222a36", fontSize: 10.5, display: "flex", flexDirection: "column", gap: 4 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4 }}>
                        <span style={{ color: "#e2e8f0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          <b>{kindLabel} ({m.axis}):</b> {pName} -&gt; {cName}
                        </span>
                        <button className="tool-btn" style={{ padding: "1px 3px" }} onClick={() => setMates((prev) => prev.filter((x) => x.id !== m.id))}>
                          <Trash2 size={10} />
                        </button>
                      </div>
                      {m.kind === "revolute" && (
                        <>
                          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <select
                              className="select"
                              style={{ width: 52, padding: "1px 4px", fontSize: 10 }}
                              value={m.axis}
                              onChange={(e) => {
                                const ax = e.target.value as "X" | "Y" | "Z";
                                setMates((prev) => prev.map((x) => (x.id === m.id ? { ...x, axis: ax } : x)));
                              }}
                            >
                              <option value="X">X</option>
                              <option value="Y">Y</option>
                              <option value="Z">Z</option>
                            </select>
                            <input
                              type="range"
                              style={{ flex: 1 }}
                              min={m.minDeg}
                              max={m.maxDeg}
                              step={1}
                              value={m.angleDeg}
                              onChange={(e) => {
                                const ang = Number(e.target.value);
                                setMates((prev) => prev.map((x) => (x.id === m.id ? { ...x, angleDeg: ang } : x)));
                                const nextRot: [number, number, number] = [...m.baseRotDeg];
                                nextRot[axisIdx] = Number((nextRot[axisIdx] + ang).toFixed(1));
                                patchItem(m.childUid, { rot_deg: nextRot }, false);
                              }}
                            />
                            <span style={{ minWidth: 32, textAlign: "right", color: "#7dd3fc" }}>{m.angleDeg}°</span>
                          </div>
                          <button
                            className="btn"
                            style={{ fontSize: 10, padding: "2px 6px" }}
                            disabled={sweepBusy}
                            onClick={() => void runJointSweepCollision(m)}
                          >
                            {sweepBusy ? "Đang quét góc..." : "Quét va chạm dải góc (-45..+45°)"}
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
                {sweepReport && (
                  <div style={{ fontSize: 10, color: sweepReport.includes("ĐẠT") ? "#86efac" : "#fca5a5" }}>
                    {sweepReport}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. Bảng BOM */}
          {analysis.bom.length > 0 && (
            <div className="section-card">
              <div className="section-header">
                <div className="section-title">
                  <Package size={13} /> Bảng vật tư lắp ghép (BOM)
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#38bdf8" }}>
                    ${analysis.totalCostUsd.toFixed(2)}
                  </span>
                  <button
                    className="btn btn-primary"
                    style={{ padding: "2px 6px", fontSize: 10 }}
                    disabled={bomExportBusy}
                    title="Xuất bảng vật tư BOM đa sheet ra Excel (.xlsx)"
                    onClick={() => void handleExportBomServer("xlsx")}
                  >
                    <Download size={10} /> Excel
                  </button>
                  <button
                    className="tool-btn"
                    style={{ padding: "2px 6px", fontSize: 10 }}
                    title="Xuất bảng vật tư BOM ra file CSV (mở chuẩn Excel)"
                    onClick={async () => {
                      const header = ["STT", "Ten linh kien", "So luong", "Tong khoi luong (g)", "Tong gia (USD)"];
                      const rows = analysis.bom.map((b, idx) => [
                        String(idx + 1),
                        `"${b.name.replace(/"/g, '""')}"`,
                        String(b.qty),
                        b.massG.toFixed(1),
                        b.costUsd.toFixed(2),
                      ]);
                      rows.push([
                        "",
                        '"TONG CONG"',
                        String(assemblyItems.length),
                        analysis.totalMassG.toFixed(1),
                        analysis.totalCostUsd.toFixed(2),
                      ]);
                      const csv = "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
                      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                      const saved = await saveExportBlob(blob, "robocad_assembly_bom.csv");
                      if (saved.cancelled) return;
                      onStatus(
                        saved.path
                          ? `Đã lưu bảng BOM (${analysis.bom.length} dòng) tại ${saved.path}`
                          : `Đã xuất bảng vật tư BOM (${analysis.bom.length} dòng) ra robocad_assembly_bom.csv`
                      );
                    }}
                  >
                    <Download size={10} /> CSV
                  </button>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 3, maxHeight: 160, overflowY: "auto" }}>
                {analysis.bom.map((b, i) => (
                  <div key={i} className="field-row" style={{ fontSize: 11, color: "#cbd5e1" }}>
                    <span><b>{b.qty}x</b> {b.name}</span>
                    <span style={{ color: "#94a3b8" }}>{b.massG.toFixed(1)} g</span>
                  </div>
                ))}
              </div>
              <div className="btn-row" style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid #222a36" }}>
                <button
                  className="btn btn-primary"
                  style={{ flex: 1, fontSize: 10.5 }}
                  disabled={export3dBusy || assemblyItems.length === 0}
                  onClick={() => void handleExportAssembly3D("glb")}
                >
                  <Download size={11} /> Xuất Cụm GLB
                </button>
                <button
                  className="btn"
                  style={{ flex: 1, fontSize: 10.5 }}
                  disabled={export3dBusy || assemblyItems.length === 0}
                  onClick={() => void handleExportAssembly3D("stl")}
                >
                  <Download size={11} /> Xuất Cụm STL
                </button>
              </div>
            </div>
          )}
        </aside>

        {/* Viewport 3D Lắp ghép với Gizmo kéo thả trực tiếp */}
        <main className="viewport-pane">
          {assemblyItems.length === 0 && (
            <div
              style={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                zIndex: 15,
                background: "rgba(17, 22, 31, 0.92)",
                border: "1px solid #222a36",
                borderRadius: 10,
                padding: "16px 22px",
                textAlign: "center",
                maxWidth: 430,
              }}
            >
              <Box size={22} color="#38bdf8" style={{ marginBottom: 6 }} />
              <div style={{ fontWeight: 600, fontSize: 13.5, color: "#eef2f6", marginBottom: 6 }}>
                Lắp ghép 3D trực quan — Kéo thả mũi tên 3D & Tự tách va chạm
              </div>
              <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.5, marginBottom: 12 }}>
                Chọn từ <b>{hardwareParts.length}</b> linh kiện đa vật liệu chuẩn Datasheet bên trái hoặc nạp file <b>.STEP / .STL</b>. Sau khi lắp, nhấp vào linh kiện để kéo trục 3D (<b>W</b>), xoay (<b>E</b>), đối xứng hoặc gắn trụ đồng tự động.
              </div>
              <div className="btn-row" style={{ justifyContent: "center" }}>
                <button className="btn btn-primary" onClick={onOpenTemplates}>
                  <Layers size={13} /> Mở mẫu MicroDuck / Orion / Rover
                </button>
                <button className="btn" onClick={() => setShowImportModal(true)}>
                  <FileUp size={13} /> Nhập .STEP / .STL
                </button>
              </div>
            </div>
          )}

          {/* SolidWorks Floating PropertyManager: Phân rã cụm (Exploded View) & Mặt cắt chéo (Section View) */}
          {(showExplodePanel || showSectionPanel) && (
            <div
              style={{
                position: "absolute",
                top: 12,
                left: 12,
                zIndex: 25,
                width: 282,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              {showExplodePanel && (
                <div
                  style={{
                    background: "rgba(15, 21, 32, 0.94)",
                    border: "1px solid rgba(56, 189, 248, 0.55)",
                    borderRadius: 8,
                    padding: "10px 12px",
                    backdropFilter: "blur(8px)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    fontSize: 11.5,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontWeight: 700, color: "#38bdf8", display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <Expand size={13} /> Phân rã cụm (Exploded View)
                    </span>
                    <button className="tool-btn" style={{ padding: "2px 4px" }} onClick={() => setShowExplodePanel(false)}>
                      <X size={12} />
                    </button>
                  </div>

                  <div className="segmented" style={{ width: "100%" }}>
                    <button
                      className={`seg-btn ${explodeMode === "radial" ? "active" : ""}`}
                      style={{ flex: 1, fontSize: 10.5, justifyContent: "center" }}
                      onClick={() => setExplodeMode("radial")}
                    >
                      Đa hướng 3D
                    </button>
                    <button
                      className={`seg-btn ${explodeMode === "vertical_z" ? "active" : ""}`}
                      style={{ flex: 1, fontSize: 10.5, justifyContent: "center" }}
                      onClick={() => setExplodeMode("vertical_z")}
                    >
                      Tầng Z
                    </button>
                    <button
                      className={`seg-btn ${explodeMode === "horizontal_xy" ? "active" : ""}`}
                      style={{ flex: 1, fontSize: 10.5, justifyContent: "center" }}
                      onClick={() => setExplodeMode("horizontal_xy")}
                    >
                      Ngang XY
                    </button>
                  </div>

                  <label className="field-label">
                    <span className="field-row">
                      <span>Khoảng cách phân rã</span>
                      <span className="num-val">{Math.round(explodeFactor * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.02}
                      value={explodeFactor}
                      onChange={(e) => {
                        setExplodePlaying(false);
                        setExplodeFactor(Number(e.target.value));
                      }}
                    />
                  </label>

                  <label className="check-row" style={{ fontSize: 11 }}>
                    <input
                      type="checkbox"
                      checked={showExplodeLines}
                      onChange={(e) => setShowExplodeLines(e.target.checked)}
                    />
                    Hiện đường dẫn phân rã (nét đứt SolidWorks)
                  </label>

                  <div className="btn-row">
                    <button
                      className={`btn ${explodePlaying ? "btn-primary" : ""}`}
                      style={{ flex: 1, fontSize: 11 }}
                      onClick={() => setExplodePlaying((v) => !v)}
                    >
                      {explodePlaying ? <Pause size={12} /> : <Play size={12} />}
                      {explodePlaying ? "Dừng chạy" : "Tự chạy bung/lắp"}
                    </button>
                    <button
                      className="btn"
                      style={{ fontSize: 11, borderColor: "#38bdf8", color: "#7dd3fc" }}
                      onClick={resetExplodeToDefault}
                      title="Đưa khoảng cách về 0% và chế độ phân rã về mặc định"
                    >
                      <RotateCcw size={11} /> Về mặc định (0%)
                    </button>
                  </div>
                </div>
              )}

              {showSectionPanel && (
                <div
                  style={{
                    background: "rgba(15, 21, 32, 0.94)",
                    border: "1px solid rgba(245, 158, 11, 0.55)",
                    borderRadius: 8,
                    padding: "10px 12px",
                    backdropFilter: "blur(8px)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    fontSize: 11.5,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontWeight: 700, color: "#fbbf24", display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <Scissors size={13} /> Mặt cắt SolidWorks (Section View)
                    </span>
                    <button className="tool-btn" style={{ padding: "2px 4px" }} onClick={() => setShowSectionPanel(false)}>
                      <X size={12} />
                    </button>
                  </div>

                  {/* 6 Section Modes: Off, X, Y, Z, Oblique (Angled), Quarter (1/4) */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
                    {(
                      [
                        { id: "off", label: "Tắt cắt" },
                        { id: "oblique", label: "Cắt chéo" },
                        { id: "quarter", label: "Cắt góc 1/4" },
                        { id: "X", label: "Mặt X" },
                        { id: "Y", label: "Mặt Y" },
                        { id: "Z", label: "Mặt Z" },
                      ] as Array<{ id: SectionMode; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        className={`seg-btn ${sectionConfig.mode === m.id ? "active" : ""}`}
                        style={{
                          fontSize: 10.5,
                          padding: "4px 5px",
                          justifyContent: "center",
                          border: "1px solid #222a36",
                          borderRadius: 5,
                        }}
                        onClick={() => setSectionConfig((prev) => ({ ...prev, mode: m.id }))}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {sectionConfig.mode !== "off" && (
                    <>
                      {/* Quick SolidWorks Oblique Presets */}
                      <div className="btn-row">
                        <button
                          className="btn"
                          style={{ flex: 1, fontSize: 10, padding: "3px 5px" }}
                          onClick={() =>
                            setSectionConfig((prev) => ({
                              ...prev,
                              mode: "oblique",
                              azimuthDeg: 45,
                              tiltDeg: 0,
                              offset: 0,
                            }))
                          }
                        >
                          Chéo 45°
                        </button>
                        <button
                          className="btn"
                          style={{ flex: 1, fontSize: 10, padding: "3px 5px" }}
                          onClick={() =>
                            setSectionConfig((prev) => ({
                              ...prev,
                              mode: "oblique",
                              azimuthDeg: 35,
                              tiltDeg: 28,
                              offset: 0,
                            }))
                          }
                        >
                          Bổ xiên 3D
                        </button>
                        <button
                          className="btn"
                          style={{ flex: 1, fontSize: 10, padding: "3px 5px" }}
                          onClick={() =>
                            setSectionConfig((prev) => ({ ...prev, flip: !prev.flip }))
                          }
                        >
                          Đảo chiều
                        </button>
                      </div>

                      <label className="field-label">
                        <span className="field-row">
                          <span>{sectionConfig.mode === "quarter" ? "Vị trí mặt cắt X" : "Vị trí mặt cắt"}</span>
                          <span className="num-val">{sectionConfig.offset} mm</span>
                        </span>
                        <input
                          type="range"
                          min={-140}
                          max={140}
                          step={1}
                          value={sectionConfig.offset}
                          onChange={(e) =>
                            setSectionConfig((prev) => ({ ...prev, offset: Number(e.target.value) }))
                          }
                        />
                      </label>

                      {sectionConfig.mode === "quarter" && (
                        <label className="field-label">
                          <span className="field-row">
                            <span>Vị trí mặt cắt Y</span>
                            <span className="num-val">{sectionConfig.offsetB} mm</span>
                          </span>
                          <input
                            type="range"
                            min={-140}
                            max={140}
                            step={1}
                            value={sectionConfig.offsetB}
                            onChange={(e) =>
                              setSectionConfig((prev) => ({ ...prev, offsetB: Number(e.target.value) }))
                            }
                          />
                        </label>
                      )}

                      {sectionConfig.mode === "oblique" && (
                        <>
                          <label className="field-label">
                            <span className="field-row">
                              <span>Góc xoay ngang (Azimuth)</span>
                              <span className="num-val">{sectionConfig.azimuthDeg}°</span>
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={360}
                              step={5}
                              value={sectionConfig.azimuthDeg}
                              onChange={(e) =>
                                setSectionConfig((prev) => ({ ...prev, azimuthDeg: Number(e.target.value) }))
                              }
                            />
                          </label>
                          <label className="field-label">
                            <span className="field-row">
                              <span>Góc nghiêng đứng (Tilt)</span>
                              <span className="num-val">{sectionConfig.tiltDeg}°</span>
                            </span>
                            <input
                              type="range"
                              min={-75}
                              max={75}
                              step={5}
                              value={sectionConfig.tiltDeg}
                              onChange={(e) =>
                                setSectionConfig((prev) => ({ ...prev, tiltDeg: Number(e.target.value) }))
                              }
                            />
                          </label>
                        </>
                      )}

                      <label className="check-row" style={{ fontSize: 11 }}>
                        <input
                          type="checkbox"
                          checked={sectionConfig.showPlane}
                          onChange={(e) =>
                            setSectionConfig((prev) => ({ ...prev, showPlane: e.target.checked }))
                          }
                        />
                        Hiện khung mặt phẳng cắt trong suốt
                      </label>

                      <div className="btn-row" style={{ paddingTop: 4, borderTop: "1px solid #222a36" }}>
                        <button
                          className="btn"
                          style={{ flex: 1, fontSize: 10.5 }}
                          onClick={resetSectionParamsOnly}
                          title="Đưa góc nghiêng, góc xoay và vị trí cắt về mặc định (45° / 18° / 0mm)"
                        >
                          <RotateCcw size={11} /> Reset góc cắt
                        </button>
                        <button
                          className="btn"
                          style={{ flex: 1.15, fontSize: 10.5, borderColor: "#f59e0b", color: "#fcd34d" }}
                          onClick={resetSectionToDefault}
                          title="Tắt mặt cắt và trả mô hình 3D về nguyên khối mặc định"
                        >
                          <RotateCcw size={11} /> Tắt & Về mặc định
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {faceMateMode && (
            <div
              className="overlay-card"
              style={{
                left: "50%",
                right: "auto",
                transform: "translateX(-50%)",
                top: 12,
                borderColor: "#38bdf8",
                minWidth: 320,
                maxWidth: 420,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <span style={{ fontWeight: 700, color: "#38bdf8", display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Link2 size={12} /> Ghép theo mặt 3D (Face-to-Face Mate)
                </span>
                <button
                  className="tool-btn"
                  style={{ padding: "1px 4px" }}
                  onClick={() => {
                    setFaceMateMode(false);
                    resetFaceMatePicks();
                  }}
                >
                  <X size={11} />
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 11 }}>
                <div style={{ display: "flex", justifyContent: "space-between", color: facePickA ? "#7dd3fc" : "#94a3b8" }}>
                  <span>Mặt 1 (Di chuyển):</span>
                  <b>{facePickA ? facePickA.itemName : "Chưa chọn — nhấp mặt trên 3D"}</b>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", color: facePickB ? "#fcd34d" : "#94a3b8" }}>
                  <span>Mặt 2 (Chuẩn cố định):</span>
                  <b>{facePickB ? facePickB.itemName : "Chưa chọn — nhấp chi tiết thứ 2"}</b>
                </div>
                {facePickA && facePickB && (
                  <>
                    <div className="segmented" style={{ width: "100%", marginTop: 2 }}>
                      <button
                        className={`seg-btn ${faceMateType === "coincident" ? "active" : ""}`}
                        style={{ flex: 1, justifyContent: "center", fontSize: 10.5 }}
                        onClick={() => {
                          setFaceMateType("coincident");
                          applyFaceMateTransform(facePickA, facePickB, "coincident", faceMateOffsetMm, faceMateSpinDeg, faceMateAlignPoint, faceMateBaseSnapshot);
                        }}
                      >
                        Áp sát ngược mặt
                      </button>
                      <button
                        className={`seg-btn ${faceMateType === "flush" ? "active" : ""}`}
                        style={{ flex: 1, justifyContent: "center", fontSize: 10.5 }}
                        onClick={() => {
                          setFaceMateType("flush");
                          applyFaceMateTransform(facePickA, facePickB, "flush", faceMateOffsetMm, faceMateSpinDeg, faceMateAlignPoint, faceMateBaseSnapshot);
                        }}
                      >
                        Đồng phẳng cùng hướng
                      </button>
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 4, flex: 1, fontSize: 10.5, color: "#cbd5e1" }}>
                        <input
                          type="checkbox"
                          checked={faceMateAlignPoint}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setFaceMateAlignPoint(next);
                            applyFaceMateTransform(facePickA, facePickB, faceMateType, faceMateOffsetMm, faceMateSpinDeg, next, faceMateBaseSnapshot);
                          }}
                        />
                        Khớp trùng điểm nhấp
                      </label>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10.5, color: "#cbd5e1" }}>
                        Offset
                        <input
                          type="number"
                          className="input"
                          style={{ width: 56, padding: "2px 4px", fontSize: 10.5 }}
                          step={0.5}
                          value={faceMateOffsetMm}
                          onChange={(e) => {
                            const next = Number(e.target.value) || 0;
                            setFaceMateOffsetMm(next);
                            applyFaceMateTransform(facePickA, facePickB, faceMateType, next, faceMateSpinDeg, faceMateAlignPoint, faceMateBaseSnapshot);
                          }}
                        />
                        mm
                      </label>
                    </div>
                    <div style={{ display: "flex", gap: 4 }}>
                      <button
                        className="btn"
                        style={{ flex: 1, fontSize: 10.5, justifyContent: "center" }}
                        onClick={() => {
                          const nextSpin = (faceMateSpinDeg + 90) % 360;
                          setFaceMateSpinDeg(nextSpin);
                          applyFaceMateTransform(facePickA, facePickB, faceMateType, faceMateOffsetMm, nextSpin, faceMateAlignPoint, faceMateBaseSnapshot);
                        }}
                      >
                        <RotateCw size={11} /> Xoay 90° ({faceMateSpinDeg}°)
                      </button>
                      <button
                        className="btn btn-primary"
                        style={{ flex: 1.15, fontSize: 10.5, justifyContent: "center" }}
                        onClick={() => {
                          const mid = `mate_face_${Math.random().toString(36).slice(2, 7)}`;
                          const childNow = assemblyItems.find((x) => x.uid === facePickA.uid);
                          const baseRot: [number, number, number] = childNow ? [...childNow.rot_deg] : [0, 0, 0];
                          setMates((prev) => [
                            ...prev,
                            {
                              id: mid,
                              parentUid: facePickB.uid,
                              childUid: facePickA.uid,
                              kind: "rigid",
                              axis: "Z",
                              angleDeg: 0,
                              minDeg: -90,
                              maxDeg: 90,
                              baseRotDeg: baseRot,
                            },
                          ]);
                          onStatus(`Đã lưu khớp cứng giữa "${facePickA.itemName}" và "${facePickB.itemName}".`);
                          resetFaceMatePicks();
                        }}
                      >
                        Lưu khớp cứng
                      </button>
                      <button
                        className="btn"
                        style={{ fontSize: 10.5, padding: "3px 6px" }}
                        onClick={resetFaceMatePicks}
                      >
                        Chọn lại
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {caliperEnabled && (
            <div
              className="overlay-card"
              style={{ left: "50%", right: "auto", transform: "translateX(-50%)", top: 12, borderColor: "#fb7185" }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 4 }}>
                <span style={{ fontWeight: 600, color: "#fb7185" }}>Đo khe hở lắp ghép 3D</span>
                <button
                  className="tool-btn"
                  style={{ padding: "1px 4px" }}
                  onClick={() => {
                    setCaliperEnabled(false);
                    setCaliper({ p1: null, p2: null });
                  }}
                >
                  <X size={11} />
                </button>
              </div>
              {caliperDist ? (
                <>
                  <div>Khoảng cách: <b>{caliperDist.total}</b></div>
                  <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>
                    dX = {caliperDist.dx} | dY = {caliperDist.dy} | dZ = {caliperDist.dz}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 11, color: "#94a3b8" }}>Nhấp 2 điểm bất kỳ trên cụm lắp ghép để đo.</div>
              )}
            </div>
          )}

          {/* Shortcut & Gizmo hint bar at bottom-left (no longer overlaps bottom-right HUD!) */}
          <div
            style={{
              position: "absolute",
              left: 12,
              bottom: 12,
              zIndex: 10,
              background: "rgba(17, 22, 31, 0.9)",
              border: "1px solid #222a36",
              borderRadius: 6,
              padding: "5px 9px",
              fontSize: 10.5,
              color: "#94a3b8",
              backdropFilter: "blur(8px)",
            }}
          >
            <b style={{ color: "#eef2f6" }}>W</b> Kéo | <b style={{ color: "#eef2f6" }}>E</b> Xoay |{" "}
            <b style={{ color: "#eef2f6" }}>I</b> Cô lập | <b style={{ color: "#eef2f6" }}>H</b> Ẩn |{" "}
            <b style={{ color: "#eef2f6" }}>F</b> Phóng tới | <b style={{ color: "#eef2f6" }}>1-7</b> Góc nhìn |{" "}
            <b style={{ color: "#eef2f6" }}>Esc</b> Về bình thường
          </div>

          <div className="hud-card">
            <div className="hud-title">Tổng hợp Cụm Lắp ghép</div>
            <div className="hud-grid">
              <div>
                <div className="hud-item-k">Tổng khối lượng</div>
                <div className="hud-item-v">{analysis.totalMassG.toFixed(1)} g</div>
              </div>
              <div>
                <div className="hud-item-k">Tổng tỏa nhiệt</div>
                <div className="hud-item-v">{analysis.totalHeatW.toFixed(1)} W</div>
              </div>
              <div>
                <div className="hud-item-k">Trọng tâm cụm (mm)</div>
                <div className="hud-item-v" style={{ fontSize: 11 }}>
                  {analysis.totalComMm
                    ? `[${analysis.totalComMm.map((v) => v.toFixed(1)).join(", ")}]`
                    : "—"}
                </div>
              </div>
              <div>
                <div className="hud-item-k">Kiểm tra va chạm</div>
                <div
                  className="hud-item-v"
                  style={{ color: analysis.collisions.length === 0 ? "#86efac" : "#fca5a5" }}
                >
                  {analysis.collisions.length === 0 ? "Không va chạm" : `${analysis.collisions.length} va chạm`}
                </div>
              </div>
            </div>
          </div>

          <CadViewport
            mode="assembly"
            meshData={null}
            assembly={null}
            assemblyItems={assemblyItems}
            assemblyWires={assemblyWires}
            showWires={showWires}
            selectedAssemblyUid={selectedUid}
            onSelectAssemblyUid={setSelectedUid}
            onContextMenuItem={({ uid, clientX, clientY }) => {
              setSelectedUid(uid);
              setCtxMenu({ uid, x: clientX, y: clientY });
            }}
            collidingUids={analysis.collidingUids}
            totalComMm={analysis.totalComMm}
            gizmoMode={gizmoMode}
            gizmoSnapMm={gizmoSnapMm}
            explodeFactor={explodeFactor}
            explodeMode={explodeMode}
            showExplodeLines={showExplodeLines}
            sectionConfig={sectionConfig}
            onTransformAssemblyItem={handleGizmoTransform}
            displayStyle={displayStyle}
            selectedFace={null}
            onSelectFace={() => {}}
            heatmapMode="none"
            heatmapValues={null}
            sectionAxis="off"
            sectionOffset={0}
            caliperEnabled={caliperEnabled}
            caliper={caliper}
            onCaliperPick={handleCaliperPick}
            faceMateMode={faceMateMode}
            faceMatePickA={facePickA}
            faceMatePickB={facePickB}
            onPickAssemblyFace={handlePickAssemblyFace}
            cameraPreset={cameraPreset}
            cameraPresetTick={cameraPresetTick}
            onSelectCameraPreset={triggerCamera}
            viewportTheme={viewportTheme}
            showGrid={showGrid}
            focusCenter={customFocus?.center ?? analysis.totalComMm ?? [0, 0, 15]}
            focusSize={customFocus?.size ?? 160}
            showComAndSupport={showCom}
          />
        </main>
      </div>

      {ctxMenu && (() => {
        const it = assemblyItems.find((x) => x.uid === ctxMenu.uid);
        if (!it) return null;
        const mx = Math.min(window.innerWidth - 224, Math.max(8, ctxMenu.x));
        const my = Math.min(window.innerHeight - 310, Math.max(8, ctxMenu.y));
        const isIsolated = assemblyItems.every((x) => x.uid === it.uid || x.hidden);
        return (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              left: mx,
              top: my,
              zIndex: 90,
              minWidth: 210,
              background: "#0f1520",
              border: "1px solid #334155",
              borderRadius: 8,
              padding: 5,
              boxShadow: "0 16px 36px rgba(0,0,0,0.6)",
              display: "flex",
              flexDirection: "column",
              gap: 2,
              fontSize: 11.5,
            }}
          >
            <div style={{ padding: "4px 8px", fontSize: 10.5, fontWeight: 700, color: "#38bdf8", borderBottom: "1px solid #1e293b", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {it.name}
            </div>
            <button className="tool-btn" style={{ justifyContent: "flex-start" }} onClick={() => { focusOnItem(it.uid); setCtxMenu(null); }}>
              <Focus size={12} /> Phóng camera tới
            </button>
            <button className="tool-btn" style={{ justifyContent: "flex-start" }} onClick={() => { setSelectedUid(it.uid); toggleIsolateSelected(); setCtxMenu(null); }}>
              <Eye size={12} /> {isIsolated ? "Hiện tất cả" : "Cô lập chi tiết (I)"}
            </button>
            <button className="tool-btn" style={{ justifyContent: "flex-start" }} onClick={() => { patchItem(it.uid, { transparent: !it.transparent }, false); setCtxMenu(null); }}>
              <Layers size={12} /> {it.transparent ? "Tắt X-Ray" : "Bật X-Ray xuyên thấu"}
            </button>
            <button className="tool-btn" style={{ justifyContent: "flex-start" }} onClick={() => { patchItem(it.uid, { hidden: !it.hidden }, false); setCtxMenu(null); }}>
              <EyeOff size={12} /> {it.hidden ? "Hiện chi tiết" : "Ẩn chi tiết (H)"}
            </button>
            <button className="tool-btn" style={{ justifyContent: "flex-start" }} onClick={() => { patchItem(it.uid, { locked: !it.locked }, false); setCtxMenu(null); }}>
              {it.locked ? <Unlock size={12} /> : <Lock size={12} />} {it.locked ? "Mở khóa vị trí" : "Khóa cố định vị trí"}
            </button>
            <button
              className="tool-btn"
              style={{ justifyContent: "flex-start" }}
              disabled={it.locked}
              onClick={() => {
                const b = analysis.aabbs.get(it.uid);
                if (b) {
                  patchItem(it.uid, {
                    pos_mm: [it.pos_mm[0], it.pos_mm[1], Number((it.pos_mm[2] - b.minZ).toFixed(2))],
                  });
                }
                setCtxMenu(null);
              }}
            >
              <ArrowDownToLine size={12} /> Chạm sàn Z=0
            </button>
            <button className="tool-btn" style={{ justifyContent: "flex-start" }} onClick={() => { setSelectedUid(it.uid); duplicateSelected(); setCtxMenu(null); }}>
              <Copy size={12} /> Nhân bản (Ctrl+D)
            </button>
            <button className="tool-btn" style={{ justifyContent: "flex-start" }} onClick={() => { setSelectedUid(it.uid); mirrorSelected("X"); setCtxMenu(null); }}>
              <FlipVertical2 size={12} /> Đối xứng trục X
            </button>
            <button className="tool-btn" style={{ justifyContent: "flex-start" }} onClick={() => { setSelectedUid(it.uid); mirrorSelected("Y"); setCtxMenu(null); }}>
              <FlipHorizontal2 size={12} /> Đối xứng trục Y
            </button>
            <button
              className="tool-btn"
              style={{ justifyContent: "flex-start", color: "#fda4af" }}
              onClick={() => {
                commitItems(assemblyItems.filter((x) => x.uid !== it.uid));
                if (selectedUid === it.uid) setSelectedUid(null);
                setCtxMenu(null);
              }}
            >
              <Trash2 size={12} /> Xóa chi tiết
            </button>
          </div>
        );
      })()}

      {showHardwareModal && (
        <HardwareLibraryModal
          parts={hardwareParts}
          onClose={() => setShowHardwareModal(false)}
          onRefresh={onRefreshLibraries}
          onStatus={onStatus}
        />
      )}

      {showImportModal && (
        <ExternalCadImportModal
          onClose={() => setShowImportModal(false)}
          onImported={async (manifest, mesh) => {
            await onRefreshLibraries();
            insertHardwareManifestWithMesh(manifest, mesh);
          }}
          onStatus={onStatus}
        />
      )}
    </div>
  );
}
