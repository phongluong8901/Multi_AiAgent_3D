import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Box,
  CheckCircle2,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FileText,
  FlipHorizontal2,
  FolderOpen,
  Grid,
  Hammer,
  Layers,
  LayoutGrid,
  Maximize2,
  Moon,
  Package,
  PenTool,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Scissors,
  Search,
  Settings2,
  Sparkles,
  Spline,
  Square,
  Sun,
  Target,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import {
  CadViewport,
  CaliperMeasurement,
  CameraPreset,
  DatumPlaneVisual,
  DEFAULT_SECTION_CONFIG,
  DisplayStyle,
  SectionConfig,
  SectionMode,
  ViewportTheme,
} from "./CadViewport";
import { FastenerLibraryModal, MaterialLibraryModal } from "./LibraryDrawers";
import type {
  CadFeature,
  CadFeatureType,
  CadMeshData,
  CadPartDocument,
  CadResponse,
  CadSketch,
  CadStandardsResponse,
  FeaResult,
  LibraryAccessoryItem,
  LoftSectionSpec,
  MaterialProfile,
  PhysicsInfo,
  PlacedAccessoryInstance,
  SketchEntity,
  SlicerResult,
} from "../types/robocad";
import { API_BASE } from "../utils/desktopBridge";
import { evalParamExpr } from "../utils/paramEval";
import { DisplayUnit, formatUnit } from "../utils/units";

const MATERIAL_CAT_VI: Record<string, string> = {
  "3d_print_plastic": "Nhựa in 3D",
  sheet_cut: "Tấm cắt 2D",
  metal_cnc: "Kim loại CNC",
  elastomer: "Cao su dẻo",
};

const HOLE_FIT_VI: Array<{ id: string; label: string }> = [
  { id: "clearance_close", label: "Lỗ xuyên khít (Close)" },
  { id: "clearance_normal", label: "Lỗ xuyên chuẩn (Normal)" },
  { id: "clearance_loose", label: "Lỗ xuyên rộng (Loose)" },
  { id: "tap_pilot", label: "Lỗ khoan ta-rô ren" },
  { id: "heat_set_insert", label: "Ống ren đồng ép nhiệt (Heat-Set)" },
  { id: "counterbore", label: "Lỗ bậc chìm đầu ốc (Counterbore)" },
  { id: "countersink", label: "Lỗ vát côn 90 độ (Countersink)" },
];

const STATUS_VI: Record<string, string> = {
  OK: "ĐẠT",
  WARN: "LƯU Ý",
  ERROR: "LỖI",
  SUPPRESSED: "TẠM ẨN",
};

/**
 * Buffered numeric input that allows clearing/backspacing freely while typing
 * (no fighting instant Math.max(0.5, Number("")) snapping).
 */
function CadNumberInput({
  value,
  min,
  max,
  step = 0.5,
  className = "input",
  style,
  title,
  onCommit,
}: {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  onCommit: (nextVal: number) => void;
}) {
  const [text, setText] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(String(value));
  }, [value, focused]);

  const commitText = (raw: string) => {
    const parsed = parseFloat(raw.replace(",", "."));
    if (!Number.isFinite(parsed)) {
      setText(String(value));
      return;
    }
    let clamped = parsed;
    if (min !== undefined) clamped = Math.max(min, clamped);
    if (max !== undefined) clamped = Math.min(max, clamped);
    setText(String(clamped));
    onCommit(clamped);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      className={className}
      style={style}
      title={title}
      data-step={step}
      value={text}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        const parsed = parseFloat(raw.replace(",", "."));
        if (Number.isFinite(parsed)) {
          if ((min === undefined || parsed >= min) && (max === undefined || parsed <= max)) {
            onCommit(parsed);
          }
        }
      }}
      onBlur={() => {
        setFocused(false);
        commitText(text);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          (e.target as HTMLInputElement).blur();
        } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          const cur = Number.isFinite(parseFloat(text)) ? parseFloat(text) : value;
          const delta = e.key === "ArrowUp" ? step : -step;
          let next = Math.round((cur + delta) * 1000) / 1000;
          if (min !== undefined) next = Math.max(min, next);
          if (max !== undefined) next = Math.min(max, next);
          setText(String(next));
          onCommit(next);
        }
      }}
    />
  );
}

const DFM_STATUS_VI: Record<string, string> = {
  PASS: "ĐẠT",
  WARN: "LƯU Ý",
  FAIL: "KHÔNG ĐẠT",
};

interface Props {
  parts: CadPartDocument[];
  activePart: CadPartDocument;
  onSelectPart: (partId: string) => void;
  onDuplicatePart: (partId: string) => void;
  onPatchActivePart: (patch: Partial<CadPartDocument>) => void;
  savedProjectCount: number;
  onOpenSavedDrawings: () => void;
  onQuickSaveDrawing: () => void;
  unit: DisplayUnit;
  threadSize: string;
  holeFit: string;
  libraryItems: LibraryAccessoryItem[];
  materials: Record<string, MaterialProfile>;
  standards: CadStandardsResponse | null;
  cadResponse: CadResponse | null;
  meshData: CadMeshData | null;
  physics: PhysicsInfo | null;
  loadingCad: boolean;
  engineError: string | null;
  onRefreshLibraries: () => Promise<void>;
  onStatus: (msg: string) => void;
  onRebuild: () => void;
  onExport: (fmt: "stl" | "step" | "3mf" | "dxf") => void;
  onBackTo2D: () => void;
  onOpenTechnicalDrawing?: () => void;
  onStartFreeformFaceSketch?: (plane: {
    faceId: number | null;
    label: string;
    origin: [number, number, number];
    normal: [number, number, number];
  }) => void;
  onSendToAssembly: (part: CadPartDocument) => void;
  suggestedFemForceN?: number | null;
  onFemResultChange?: (res: FeaResult | null) => void;
}

export function Tab3DWorkspace({
  parts,
  activePart,
  onSelectPart,
  onDuplicatePart,
  onPatchActivePart,
  savedProjectCount,
  onOpenSavedDrawings,
  onQuickSaveDrawing,
  unit,
  threadSize,
  holeFit,
  libraryItems,
  materials,
  standards,
  cadResponse,
  meshData,
  physics,
  loadingCad,
  engineError,
  onRefreshLibraries,
  onStatus,
  onRebuild,
  onExport,
  onBackTo2D,
  onOpenTechnicalDrawing,
  onStartFreeformFaceSketch,
  onSendToAssembly,
  suggestedFemForceN = null,
  onFemResultChange,
}: Props) {
  const sketches = activePart.sketches;
  const activeSketchId = activePart.activeSketchId;
  const features = activePart.features;
  const placedAccessories = activePart.placedAccessories;

  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(
    features[0]?.id ?? null
  );
  const [selectedFace, setSelectedFace] = useState<number | null>(null);
  const [edgePickEnabled, setEdgePickEnabled] = useState(false);
  const [selectedEdgeIds, setSelectedEdgeIds] = useState<number[]>([]);
  const [ctxMenu, setCtxMenu] = useState<{ faceId: number; x: number; y: number } | null>(null);
  const [showAccessories, setShowAccessories] = useState(true);
  const [pickAccessoryId, setPickAccessoryId] = useState<string>(libraryItems[0]?.id ?? "shcs_m3x10");
  const [sectionConfig, setSectionConfig] = useState<SectionConfig>(DEFAULT_SECTION_CONFIG);
  const [showSectionPanel, setShowSectionPanel] = useState(false);
  const [caliperEnabled, setCaliperEnabled] = useState(false);
  const [caliper, setCaliper] = useState<CaliperMeasurement>({ p1: null, p2: null });
  const [drillClickActive, setDrillClickActive] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("iso");
  const [cameraPresetTick, setCameraPresetTick] = useState(0);
  const [displayStyle, setDisplayStyle] = useState<DisplayStyle>("shaded_edges");
  const [viewportTheme, setViewportTheme] = useState<ViewportTheme>("dark");
  const [showGrid, setShowGrid] = useState(true);
  const [partSearch, setPartSearch] = useState("");
  const [featUndoStack, setFeatUndoStack] = useState<CadFeature[][]>([]);
  const [featRedoStack, setFeatRedoStack] = useState<CadFeature[][]>([]);

  // Inline library modals right inside SolidWorks Tab 2
  const [showMaterialModal, setShowMaterialModal] = useState(false);
  const [showFastenerModal, setShowFastenerModal] = useState(false);

  // SolidWorks Sketch-on-Face / Offset Datum Plane inline composer
  const [showFaceSketchPanel, setShowFaceSketchPanel] = useState(false);
  const [fpSource, setFpSource] = useState<"selected_face" | "XY" | "XZ" | "YZ">("selected_face");
  const [fpOffsetMm, setFpOffsetMm] = useState<number>(0);
  const [fpFlipNormal, setFpFlipNormal] = useState<boolean>(false);
  const [fpOp, setFpOp] = useState<"boss" | "cut">("boss");
  const [fpShape, setFpShape] = useState<"rect" | "circle" | "ellipse" | "slot" | "existing_sketch">("rect");
  const [fpExistingSketchId, setFpExistingSketchId] = useState<string>(sketches[0]?.id ?? "sk_1");
  const [fpU, setFpU] = useState<number>(0);
  const [fpV, setFpV] = useState<number>(0);
  const [fpW, setFpW] = useState<number>(28);
  const [fpH, setFpH] = useState<number>(20);
  const [fpCornerR, setFpCornerR] = useState<number>(3);
  const [fpExtrudeH, setFpExtrudeH] = useState<number>(12);
  const [fpDraftDeg, setFpDraftDeg] = useState<number>(0);
  const [fpThroughAll, setFpThroughAll] = useState<boolean>(false);

  // Real 3D Tetrahedral FEM (Gmsh + SciPy sparse spsolve)
  const [showFemPanel, setShowFemPanel] = useState<boolean>(false);
  const [femForceN, setFemForceN] = useState<number>(25);
  const [femHeatW, setFemHeatW] = useState<number>(2.5);
  const [fixedFaceId, setFixedFaceId] = useState<number | null>(null);
  const [loadFaceId, setLoadFaceId] = useState<number | null>(null);
  const [femHeatmapMode, setFemHeatmapMode] = useState<"none" | "stress" | "thermal">("none");
  const [deformScale, setDeformScale] = useState<number>(0);
  const [deformAnimate, setDeformAnimate] = useState<boolean>(false);
  const [femBusy, setFemBusy] = useState<boolean>(false);
  const [femResult, setFemResult] = useState<FeaResult | null>(null);
  const [femError, setFemError] = useState<string | null>(null);

  // 3D Print Slicer Estimator
  const [showSlicerPanel, setShowSlicerPanel] = useState<boolean>(false);
  const [slicerLayerMm, setSlicerLayerMm] = useState<number>(0.2);
  const [slicerWalls, setSlicerWalls] = useState<number>(3);
  const [slicerBusy, setSlicerBusy] = useState<boolean>(false);
  const [slicerRes, setSlicerRes] = useState<SlicerResult | null>(null);

  useEffect(() => {
    if (suggestedFemForceN && suggestedFemForceN > 0) {
      setFemForceN(suggestedFemForceN);
      setShowFemPanel(true);
    }
  }, [suggestedFemForceN]);

  const runSlicerEstimate = async () => {
    if (!physics) return;
    setSlicerBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/slicer/estimate-part`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volume_cm3: physics.volume_cm3 ?? 10,
          surface_area_cm2: physics.surface_area_cm2 ?? 50,
          dimensions_mm: physics.dimensions_mm ?? [60, 40, 10],
          material_id: activePart.materialId,
          infill: activePart.infill,
          wall_loops: slicerWalls,
          layer_height_mm: slicerLayerMm,
          nozzle_mm: activePart.nozzleMm ?? 0.4,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as SlicerResult;
      setSlicerRes(data);
      onStatus(
        `Dự toán in 3D (${data.backend}): ${data.filament_mass_g.toFixed(1)} g | ${data.estimated_print_time_min.toFixed(0)} phút | $${data.estimated_cost_usd.toFixed(2)}`
      );
    } catch {
      onStatus("Lỗi dự toán in 3D (Slicer)");
    } finally {
      setSlicerBusy(false);
    }
  };

  const runReal3DFem = async () => {
    setFemBusy(true);
    setFemError(null);
    onStatus("Đang chia lưới tứ diện Gmsh & giải hệ FEM 3D bằng SciPy sparse...");
    try {
      const res = await fetch(`${API_BASE}/api/fea/analyze-part`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sketches: activePart.sketches,
          features: activePart.features,
          material_id: activePart.materialId,
          infill: activePart.infill,
          print_orientation: activePart.orientation,
          joint_force_n: femForceN,
          heat_load_w: femHeatW,
          target_face_id: loadFaceId ?? selectedFace,
          fixed_face_id: fixedFaceId,
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
      }
      const data = (await res.json()) as FeaResult;
      setFemResult(data);
      onFemResultChange?.(data);
      setFemHeatmapMode("stress");
      onStatus(
        `FEM 3D (${data.solver_backend}) hoàn tất: SF=${data.structural.safety_factor.toFixed(2)}x, ứng suất đỉnh ${data.structural.peak_von_mises_mpa.toFixed(2)} MPa`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Lỗi gọi bộ giải FEM 3D Gmsh";
      setFemError(msg);
      onStatus(`Lỗi FEM 3D: ${msg}`);
    } finally {
      setFemBusy(false);
    }
  };

  const selectedFeature = useMemo(
    () => features.find((f) => f.id === selectedFeatureId) ?? features[features.length - 1] ?? null,
    [features, selectedFeatureId]
  );

  useEffect(() => {
    setFeatUndoStack([]);
    setFeatRedoStack([]);
    setSelectedFace(null);
    setSelectedEdgeIds([]);
    setEdgePickEnabled(false);
    setCtxMenu(null);
    setShowFaceSketchPanel(false);
    setFemResult(null);
    setFixedFaceId(null);
    setLoadFaceId(null);
    setFemHeatmapMode("none");
    const primaryBoss = features.find((f) => f.type === "extrude_boss") ?? features[features.length - 1] ?? null;
    setSelectedFeatureId(primaryBoss?.id ?? null);
  }, [activePart.id]);

  // Close 3D context menu on outside click
  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [ctxMenu]);

  // Clear stale selectedFace if OpenCascade renumbered faces after a rebuild
  useEffect(() => {
    if (selectedFace === null) return;
    const exists = meshData?.face_metadata?.some((f) => f.face_id === selectedFace);
    if (!exists) setSelectedFace(null);
  }, [meshData, selectedFace]);

  const updateFeatures = (next: CadFeature[], recordHistory = true) => {
    if (recordHistory) {
      setFeatUndoStack((prev) => [...prev.slice(-24), features]);
      setFeatRedoStack([]);
    }
    onPatchActivePart({ features: next });
  };

  const handleFeatureUndo = () => {
    if (featUndoStack.length === 0) return;
    const prev = featUndoStack[featUndoStack.length - 1];
    setFeatUndoStack((s) => s.slice(0, -1));
    setFeatRedoStack((s) => [...s, features]);
    onPatchActivePart({ features: prev });
  };

  const handleFeatureRedo = () => {
    if (featRedoStack.length === 0) return;
    const next = featRedoStack[featRedoStack.length - 1];
    setFeatRedoStack((s) => s.slice(0, -1));
    setFeatUndoStack((s) => [...s, features]);
    onPatchActivePart({ features: next });
  };

  const resetSectionToDefault = () => {
    setSectionConfig({ ...DEFAULT_SECTION_CONFIG });
    onStatus("Đã tắt Mặt cắt 3D và trả chi tiết về nguyên khối mặc định");
  };

  const resetSectionParamsOnly = () => {
    setSectionConfig((prev) => ({
      ...DEFAULT_SECTION_CONFIG,
      mode: prev.mode === "off" ? "oblique" : prev.mode,
    }));
  };

  const resetAll3DView = () => {
    setSectionConfig({ ...DEFAULT_SECTION_CONFIG });
    setShowSectionPanel(false);
    setDisplayStyle("shaded_edges");
    setCaliperEnabled(false);
    setCaliper({ p1: null, p2: null });
    setDrillClickActive(false);
    triggerCamera("iso");
    onStatus("Đã khôi phục góc nhìn & mặt cắt Tab 2 về mặc định");
  };

  const updatePlacedAccessories = (next: PlacedAccessoryInstance[]) =>
    onPatchActivePart({ placedAccessories: next });

  const triggerCamera = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraPresetTick((t) => t + 1);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "z") {
        e.preventDefault();
        handleFeatureUndo();
      } else if ((e.ctrlKey || e.metaKey) && k === "y") {
        e.preventDefault();
        handleFeatureRedo();
      } else if (k === "f") {
        e.preventDefault();
        triggerCamera("iso");
      } else if (e.key === "Escape") {
        setCaliperEnabled(false);
        setDrillClickActive(false);
        setShowSectionPanel(false);
        setShowFaceSketchPanel(false);
      } else if (k === "1") triggerCamera("iso");
      else if (k === "2") triggerCamera("top");
      else if (k === "3") triggerCamera("front");
      else if (k === "4") triggerCamera("right");
      else if (k === "5") triggerCamera("left");
      else if (k === "6") triggerCamera("back");
      else if (k === "7") triggerCamera("bottom");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const addFeature = (type: CadFeatureType) => {
    const id = `f_${Math.random().toString(36).slice(2, 6)}`;
    const skId = activeSketchId || sketches[0]?.id || "sk_1";
    const skName = sketches.find((s) => s.id === skId)?.name ?? skId;

    let next: CadFeature;
    if (type === "extrude_boss") {
      next = {
        id,
        name: `Đùn khối (${skName})`,
        type,
        sketch_id: skId,
        plane: "XY",
        height_mm: 6,
        z_offset_mm: 0,
        symmetric: false,
        apply_sketch_cuts: true,
      };
      setDrillClickActive(false);
    } else if (type === "revolve_boss") {
      next = {
        id,
        name: `Quay tròn (${skName})`,
        type,
        sketch_id: skId,
        angle_deg: 360,
        revolve_axis: "Z",
      };
      setDrillClickActive(false);
    } else if (type === "loft_boss") {
      next = {
        id,
        name: "Chuyển tiếp vỏ cong (Loft)",
        type,
        loft_axis: "Z",
        ruled: false,
        loft_sections: [
          { shape: "rect", z_mm: 0, width_mm: 96, height_mm: 70, corner_radius_mm: 14 },
          { shape: "ellipse", z_mm: 24, width_mm: 84, height_mm: 60 },
          { shape: "ellipse", z_mm: 44, width_mm: 44, height_mm: 32 },
        ],
      };
      setDrillClickActive(false);
    } else if (type === "sweep_boss") {
      next = {
        id,
        name: "Quét đường cong (Sweep)",
        type,
        profile_shape: "ellipse",
        profile_w_mm: 16,
        profile_h_mm: 10,
        path_plane: "XZ",
        path_points: [
          [0, 0],
          [24, 26],
          [60, 30],
          [88, 12],
        ],
      };
      setDrillClickActive(false);
    } else if (type === "dome") {
      next = {
        id,
        name: "Vòm cong vỏ (Dome)",
        type,
        dome_height_mm: 16,
        dome_face: "top",
      };
      setDrillClickActive(false);
    } else if (type === "extrude_cut") {
      next = {
        id,
        name: `Cắt đùn (${skName})`,
        type,
        sketch_id: skId,
        plane: "XY",
        through_all: true,
        depth_mm: 4,
      };
      setDrillClickActive(false);
    } else if (type === "hole_wizard") {
      next = {
        id,
        name: `Khoan lỗ ${threadSize}`,
        type,
        thread_size: threadSize,
        hole_fit: holeFit,
        face: "top",
        through_all: true,
        depth_mm: 6,
        points: [[0, 0]],
      };
      setDrillClickActive(true);
      setCaliperEnabled(false);
    } else if (type === "fillet") {
      next = { id, name: "Bo tròn cạnh (Fillet)", type, radius_mm: 2.0, edges: "vertical" };
      setDrillClickActive(false);
    } else if (type === "chamfer") {
      next = { id, name: "Vát mép (Chamfer)", type, distance_mm: 1.0, edges: "top" };
      setDrillClickActive(false);
    } else if (type === "shell") {
      next = { id, name: "Rút rỗng vỏ (Shell)", type, wall_thickness_mm: 2.4, opening: "top" };
      setDrillClickActive(false);
    } else if (type === "pattern_3d") {
      next = {
        id,
        name: "Mảng 3D (Pattern)",
        type,
        pattern_mode: "linear",
        pattern_axis: "Z",
        count: 4,
        angle_span_deg: 360,
        count_x: 2,
        count_y: 1,
        spacing_x_mm: 40,
        spacing_y_mm: 40,
      };
      setDrillClickActive(false);
    } else if (type === "mounting_boss") {
      next = {
        id,
        name: "Trụ bắt vít nhựa (Boss)",
        type,
        outer_d_mm: 8.0,
        inner_d_mm: 3.2,
        height_mm: 12.0,
        z_base_mm: 0.0,
        points: [
          [20, 20],
          [-20, 20],
          [-20, -20],
          [20, -20],
        ],
      };
      setDrillClickActive(false);
    } else if (type === "split_body") {
      next = {
        id,
        name: "Tách vỏ (Split Body)",
        type,
        plane: "XY",
        z_offset_mm: 0,
        keep: "positive",
      };
      setDrillClickActive(false);
    } else {
      next = { id, name: "Đối xứng 3D (Mirror)", type, plane: "XZ" };
      setDrillClickActive(false);
    }

    updateFeatures([...features, next]);
    setSelectedFeatureId(id);
  };

  const patchFeature = (id: string, patch: Partial<CadFeature>) => {
    updateFeatures(features.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const moveFeature = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= features.length) return;
    const copy = [...features];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    updateFeatures(copy);
  };

  const removeFeature = (id: string) => {
    const remaining = features.filter((f) => f.id !== id);
    updateFeatures(remaining);
    if (selectedFeatureId === id) {
      setSelectedFeatureId(remaining[remaining.length - 1]?.id ?? null);
      setDrillClickActive(false);
    }
  };

  const insertAccessoryAt = (itemId: string, positions: [number, number, number][]) => {
    const item = libraryItems.find((it) => it.id === itemId) ?? libraryItems[0];
    if (!item) return;
    const created: PlacedAccessoryInstance[] = positions.map((pos) => ({
      uid: `acc_${Math.random().toString(36).slice(2, 8)}`,
      item_id: item.id,
      name: item.name,
      shape: item.shape,
      pos_mm: pos,
      rot_deg: [0, 0, 0],
      nominal_d_mm: item.nominal_d_mm,
      length_mm: item.length_mm,
      head_d_mm: item.head_d_mm,
      head_h_mm: item.head_h_mm,
      mass_g: item.mass_g,
      unit_price_usd: item.unit_price_usd,
      color: item.color,
    }));
    updatePlacedAccessories([...placedAccessories, ...created]);
    setShowAccessories(true);
  };

  const handleAttachToDrilledHoles = () => {
    const holes = cadResponse?.drilled_holes ?? [];
    if (holes.length === 0) return;
    const topZ = physics?.bbox_max_mm?.[2] ?? 4;
    const positions: [number, number, number][] = holes.map((h) => [
      h.pos_mm[0],
      h.pos_mm[1],
      Number(topZ.toFixed(2)),
    ]);
    insertAccessoryAt(pickAccessoryId, positions);
  };

  const handleDrillPick3D = (pt: [number, number, number]) => {
    const holeFeat =
      selectedFeature?.type === "hole_wizard"
        ? selectedFeature
        : [...features].reverse().find((f) => f.type === "hole_wizard");

    if (holeFeat) {
      const existing = holeFeat.points ?? [];
      patchFeature(holeFeat.id, { points: [...existing, [pt[0], pt[1]]] });
      setSelectedFeatureId(holeFeat.id);
    } else {
      const id = `f_${Math.random().toString(36).slice(2, 6)}`;
      const created: CadFeature = {
        id,
        name: `Khoan lỗ ${threadSize}`,
        type: "hole_wizard",
        thread_size: threadSize,
        hole_fit: holeFit,
        face: "top",
        through_all: true,
        depth_mm: 6,
        points: [[pt[0], pt[1]]],
      };
      updateFeatures([...features, created]);
      setSelectedFeatureId(id);
    }
  };

  const handleCaliperPick = (pt: [number, number, number]) => {
    setCaliper((prev) => {
      if (!prev.p1 || (prev.p1 && prev.p2)) return { p1: pt, p2: null };
      return { p1: prev.p1, p2: pt };
    });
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

  const selectedFaceMeta =
    selectedFace !== null
      ? meshData?.face_metadata?.find((f) => f.face_id === selectedFace)
      : undefined;

  // Compute active live 3D Reference Datum Plane for BOTH Display (WorkPlaneVisual) and CAD Kernel (unrotated!)
  const activePlaneFrames = useMemo(() => {
    if (!showFaceSketchPanel) return null;
    let dispOrigin: [number, number, number] = [0, 0, 0];
    let dispNormal: [number, number, number] = [0, 0, 1];
    let cadOrigin: [number, number, number] = [0, 0, 0];
    let cadNormal: [number, number, number] = [0, 0, 1];

    if (fpSource === "selected_face" && selectedFaceMeta) {
      dispOrigin = [...selectedFaceMeta.center_mm];
      dispNormal = [...selectedFaceMeta.normal];
      cadOrigin = [...(selectedFaceMeta.cad_center_mm ?? selectedFaceMeta.center_mm)];
      cadNormal = [...(selectedFaceMeta.cad_normal ?? selectedFaceMeta.normal)];
    } else if (fpSource === "XZ") {
      dispNormal = [0, -1, 0];
      cadNormal = [0, -1, 0];
    } else if (fpSource === "YZ") {
      dispNormal = [1, 0, 0];
      cadNormal = [1, 0, 0];
    }

    const applyOffset = (
      orig: [number, number, number],
      norm: [number, number, number]
    ): { origin: [number, number, number]; normal: [number, number, number] } => {
      const len = Math.hypot(norm[0], norm[1], norm[2]) || 1;
      const sign = fpFlipNormal ? -1 : 1;
      const nx = (norm[0] / len) * sign;
      const ny = (norm[1] / len) * sign;
      const nz = (norm[2] / len) * sign;
      return {
        origin: [
          Number((orig[0] + nx * fpOffsetMm).toFixed(3)),
          Number((orig[1] + ny * fpOffsetMm).toFixed(3)),
          Number((orig[2] + nz * fpOffsetMm).toFixed(3)),
        ],
        normal: [Number(nx.toFixed(4)), Number(ny.toFixed(4)), Number(nz.toFixed(4))],
      };
    };

    const disp = applyOffset(dispOrigin, dispNormal);
    const cad = applyOffset(cadOrigin, cadNormal);
    const size = Math.max(
      85,
      Math.min(220, (physics?.dimensions_mm ? Math.max(...physics.dimensions_mm) : 110) * 1.15)
    );
    const visual: DatumPlaneVisual = {
      origin: disp.origin,
      normal: disp.normal,
      size,
      preview: {
        op: fpOp,
        shape: fpShape,
        u: fpU,
        v: fpV,
        w: fpW,
        h: fpH,
        extrudeH: fpExtrudeH,
      },
    };
    return { visual, cad };
  }, [
    showFaceSketchPanel,
    fpSource,
    selectedFaceMeta,
    fpOffsetMm,
    fpFlipNormal,
    physics,
    fpOp,
    fpShape,
    fpU,
    fpV,
    fpW,
    fpH,
    fpExtrudeH,
  ]);

  const activeDatumPlane = activePlaneFrames?.visual ?? null;

  const handleApplyFaceSketchFeature = () => {
    if (!activePlaneFrames) return;
    const cadFrame = activePlaneFrames.cad;
    let targetSkId = fpExistingSketchId;
    let nextSketches = sketches;

    if (fpShape !== "existing_sketch") {
      const skId = `sk_face_${Math.random().toString(36).slice(2, 6)}`;
      const op: "add" | "cut" = fpOp === "cut" ? "cut" : "add";
      let ent: SketchEntity;
      if (fpShape === "circle") {
        ent = { id: `fe_${skId}`, type: "circle", op, x: fpU, y: fpV, radius: Math.max(1, fpW / 2) };
      } else if (fpShape === "ellipse") {
        ent = {
          id: `fe_${skId}`,
          type: "ellipse",
          op,
          x: fpU,
          y: fpV,
          rx: Math.max(1.5, fpW / 2),
          ry: Math.max(1.5, fpH / 2),
          rotation_deg: 0,
        };
      } else if (fpShape === "slot") {
        ent = {
          id: `fe_${skId}`,
          type: "slot",
          op,
          x: fpU,
          y: fpV,
          length: Math.max(4, fpW),
          height: Math.max(2, fpH),
          rotation_deg: 0,
        };
      } else {
        ent = {
          id: `fe_${skId}`,
          type: "rect",
          op,
          x: fpU,
          y: fpV,
          width: Math.max(2, fpW),
          height: Math.max(2, fpH),
          corner_radius: Math.max(0, fpCornerR),
          rotation_deg: 0,
        };
      }
      const planeTag =
        fpSource === "selected_face" && selectedFace !== null
          ? `Mặt #${selectedFace}`
          : `${fpSource}${fpOffsetMm !== 0 ? ` (${fpOffsetMm > 0 ? "+" : ""}${fpOffsetMm}mm)` : ""}`;
      const newSk: CadSketch = {
        id: skId,
        name: `Phác thảo ${planeTag}`,
        entities: [ent],
        plane: "CUSTOM",
        plane_origin: cadFrame.origin,
        plane_normal: cadFrame.normal,
      };
      nextSketches = [...sketches, newSk];
      targetSkId = skId;
    }

    const featId = `f_fp_${Math.random().toString(36).slice(2, 6)}`;
    const planeTag =
      fpSource === "selected_face" && selectedFace !== null ? `Mặt #${selectedFace}` : fpSource;
    const newFeat: CadFeature =
      fpOp === "boss"
        ? {
            id: featId,
            name: `Đùn trên ${planeTag} (+${fpExtrudeH}mm)`,
            type: "extrude_boss",
            sketch_id: targetSkId,
            plane: "CUSTOM",
            custom_origin: cadFrame.origin,
            custom_normal: cadFrame.normal,
            height_mm: Math.max(0.5, fpExtrudeH),
            z_offset_mm: 0,
            draft_deg: fpDraftDeg,
            symmetric: false,
            apply_sketch_cuts: true,
          }
        : {
            id: featId,
            name: `Cắt trên ${planeTag}`,
            type: "extrude_cut",
            sketch_id: targetSkId,
            plane: "CUSTOM",
            custom_origin: cadFrame.origin,
            custom_normal: cadFrame.normal,
            through_all: fpThroughAll,
            depth_mm: Math.max(0.5, fpExtrudeH),
          };

    setFeatUndoStack((prev) => [...prev.slice(-24), features]);
    setFeatRedoStack([]);
    onPatchActivePart({
      sketches: nextSketches,
      activeSketchId: targetSkId,
      features: [...features, newFeat],
    });
    setSelectedFeatureId(featId);
    setSelectedFace(null);
    setShowFaceSketchPanel(false);
    onStatus(
      fpOp === "boss"
        ? `Đã vẽ và đùn thêm khối +${fpExtrudeH} mm trực tiếp trên ${planeTag}`
        : `Đã vẽ và khoét cắt trên ${planeTag}`
    );
  };

  const createCurvedShellStarter = () => {
    const f1: CadFeature = {
      id: `f_loft_${Math.random().toString(36).slice(2, 6)}`,
      name: "Vỏ cong Robot (Loft 3 tiết diện)",
      type: "loft_boss",
      loft_axis: "Z",
      ruled: false,
      loft_sections: [
        { shape: "rect", z_mm: 0, width_mm: 100, height_mm: 74, corner_radius_mm: 15 },
        { shape: "ellipse", z_mm: 24, width_mm: 88, height_mm: 64 },
        { shape: "ellipse", z_mm: 46, width_mm: 46, height_mm: 34 },
      ],
    };
    const f2: CadFeature = {
      id: `f_sh_${Math.random().toString(36).slice(2, 6)}`,
      name: "Rút rỗng vỏ (2.2 mm)",
      type: "shell",
      wall_thickness_mm: 2.2,
      opening: "bottom",
    };
    updateFeatures([...features, f1, f2]);
    setSelectedFeatureId(f1.id);
    onStatus("Đã tạo Vỏ cong Robot mẫu (Loft 3 tiết diện + Rút rỗng 2.2 mm) — bạn có thể chỉnh từng tầng bên trái!");
  };

  const mat = materials[activePart.materialId];
  const featureLog = cadResponse?.feature_log ?? [];
  const dfmReport = cadResponse?.dfm_report;
  const drilledHoles = cadResponse?.drilled_holes ?? [];
  const partMassG = physics ? physics.mass_kg * 1000 : 0;
  const accessoriesMassG = placedAccessories.reduce((sum, a) => sum + a.mass_g, 0);
  const dims = physics?.dimensions_mm;
  const focusSize = dims ? Math.max(dims[0], dims[1], dims[2], 60) : 120;
  const featureIssues = featureLog.filter((l) => l.status === "ERROR" || l.status === "WARN");
  const isEmpty3D = !meshData || meshData.vertices.length === 0;
  const has3DViewOverride = sectionConfig.mode !== "off" || displayStyle !== "shaded_edges";
  const filteredParts = useMemo(() => {
    const pq = partSearch.trim().toLowerCase();
    if (!pq) return parts;
    return parts.filter((p) => p.name.toLowerCase().includes(pq));
  }, [parts, partSearch]);

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {/* SolidWorks Top Feature Command Ribbon */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "6px 12px",
          background: "#11161f",
          borderBottom: "1px solid #222a36",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
          <button className="btn" style={{ padding: "5px 8px" }} onClick={() => addFeature("extrude_boss")}>
            <Box size={13} color="#38bdf8" /> Đùn khối
          </button>
          {(() => {
            const boss =
              (selectedFeature?.type === "extrude_boss" ? selectedFeature : null) ??
              features.find((f) => f.type === "extrude_boss") ??
              null;
            if (!boss) return null;
            return (
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "2px 6px",
                  borderRadius: 5,
                  background: "rgba(14, 165, 233, 0.14)",
                  border: "1px solid rgba(56, 189, 248, 0.45)",
                  fontSize: 11,
                }}
                title="Chỉnh nhanh độ dày đùn khối 3D của hình 2D"
              >
                <span style={{ color: "#7dd3fc", fontWeight: 600 }}>Độ dày:</span>
                <CadNumberInput
                  min={0.5}
                  max={500}
                  step={0.5}
                  value={boss.height_mm ?? 5}
                  style={{ width: 48, padding: "1px 4px", fontSize: 11, textAlign: "right" }}
                  onCommit={(val) => patchFeature(boss.id, { height_mm: val })}
                />
                <span style={{ color: "#94a3b8", fontSize: 10 }}>mm</span>
              </div>
            );
          })()}
          <button className="btn" style={{ padding: "5px 8px" }} onClick={() => addFeature("revolve_boss")}>
            <RotateCw size={13} color="#a78bfa" /> Quay tròn
          </button>
          <button
            className="btn"
            style={{ padding: "5px 8px", borderColor: "rgba(56, 189, 248, 0.45)" }}
            onClick={() => addFeature("loft_boss")}
            title="Chuyển tiếp mượt nhiều tiết diện (SolidWorks Loft) để làm vỏ cong, mui robot, ống khí động"
          >
            <Layers size={13} color="#38bdf8" /> Vỏ cong (Loft)
          </button>
          <button
            className="btn"
            style={{ padding: "5px 8px" }}
            onClick={() => addFeature("sweep_boss")}
            title="Quét tiết diện dọc đường cong 3D B-Spline (SolidWorks Sweep) để làm tay cong, vòm, gân"
          >
            <Spline size={13} color="#34d399" /> Quét cong
          </button>
          <button
            className="btn"
            style={{ padding: "5px 8px" }}
            onClick={() => addFeature("dome")}
            title="Tạo vòm cong elip (SolidWorks Dome) lên mặt trên/đáy khối để làm vỏ đầu/nắp cong"
          >
            <Sparkles size={13} color="#fbbf24" /> Vòm cong
          </button>
          <button
            className={`btn ${showFaceSketchPanel ? "btn-primary" : ""}`}
            style={{ padding: "5px 8px", borderColor: "#0ea5e9" }}
            onClick={() => {
              setFpSource(selectedFaceMeta ? "selected_face" : "XY");
              setFpOffsetMm(0);
              setFpFlipNormal(false);
              setShowFaceSketchPanel((v) => !v);
            }}
            title="Chọn mặt phẳng trên khối 3D hoặc dịch mặt chuẩn (Datum Plane) để vẽ tiếp và đùn/cắt"
          >
            <PenTool size={12} /> Vẽ trên mặt
          </button>
          <span className="tool-divider" />
          <button className="btn" style={{ padding: "5px 8px" }} onClick={() => addFeature("extrude_cut")}>
            <Scissors size={13} color="#fb7185" /> Cắt đùn
          </button>
          <button
            className={`btn ${drillClickActive ? "btn-primary" : ""}`}
            style={{ padding: "5px 8px" }}
            onClick={() => addFeature("hole_wizard")}
          >
            <Crosshair size={13} /> Khoan lỗ
          </button>
          <button className="btn" style={{ padding: "5px 8px" }} onClick={() => addFeature("fillet")}>Bo tròn</button>
          <button className="btn" style={{ padding: "5px 8px" }} onClick={() => addFeature("chamfer")}>Vát mép</button>
          <button className="btn" style={{ padding: "5px 8px" }} onClick={() => addFeature("shell")}>
            <Square size={12} /> Rút rỗng
          </button>
          <button
            className="btn"
            style={{ padding: "5px 8px" }}
            onClick={() => addFeature("pattern_3d")}
            title="Nhân bản mảng 3D Tuyến tính hoặc Vòng tròn quanh trục"
          >
            <LayoutGrid size={12} color="#38bdf8" /> Mảng 3D
          </button>
          <button
            className="btn"
            style={{ padding: "5px 8px" }}
            onClick={() => addFeature("mounting_boss")}
            title="Tạo trụ bắt vít nhựa / insert nhiệt M2-M3 bên trong vỏ robot"
          >
            <Crosshair size={12} color="#f59e0b" /> Trụ vít
          </button>
          <button
            className="btn"
            style={{ padding: "5px 8px" }}
            onClick={() => addFeature("split_body")}
            title="Tách khối vỏ thành 2 nửa theo mặt phẳng để in 3D & lắp ghép"
          >
            <Scissors size={12} color="#c084fc" /> Tách vỏ
          </button>
          <button className="btn" style={{ padding: "5px 8px" }} onClick={() => addFeature("mirror")}>
            <FlipHorizontal2 size={13} /> Đối xứng
          </button>
          <span className="tool-divider" />
          <button className="tool-btn" onClick={handleFeatureUndo} disabled={featUndoStack.length === 0} title="Hoàn tác lệnh 3D (Ctrl+Z)">
            <Undo2 size={12} />
          </button>
          <button className="tool-btn" onClick={handleFeatureRedo} disabled={featRedoStack.length === 0} title="Làm lại lệnh 3D (Ctrl+Y)">
            <Redo2 size={12} />
          </button>
        </div>

        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
          <button className="tool-btn" title="Căn giữa mô hình 3D (Phím F)" onClick={() => triggerCamera("iso")}>
            <Maximize2 size={12} /> Căn giữa
          </button>
          <button className="tool-btn" title="Dựng lại 3D OpenCascade" onClick={onRebuild}>
            <RefreshCw size={12} />
          </button>
          <select
            className="select"
            style={{ width: 96, padding: "3px 5px", fontSize: 11 }}
            value={displayStyle}
            onChange={(e) => setDisplayStyle(e.target.value as DisplayStyle)}
          >
            <option value="shaded_edges">Khối + Cạnh</option>
            <option value="shaded">Khối mượt</option>
            <option value="xray">X-Ray trong suốt</option>
            <option value="wireframe">Khung dây</option>
          </select>
          <button
            className={`tool-btn ${viewportTheme === "light" ? "active" : ""}`}
            onClick={() => setViewportTheme((t) => (t === "dark" ? "light" : "dark"))}
            title="Đổi nền 3D Studio sáng (SolidWorks/Revit) / Nền tối CAD"
          >
            {viewportTheme === "light" ? <Sun size={12} /> : <Moon size={12} />}
          </button>
          <button
            className={`tool-btn ${showGrid ? "active" : ""}`}
            onClick={() => setShowGrid((v) => !v)}
            title="Ẩn/hiện lưới tọa độ"
          >
            <Grid size={12} />
          </button>
          <span className="tool-divider" />
          <button
            className={`tool-btn ${!caliperEnabled && !drillClickActive && !edgePickEnabled ? "active" : ""}`}
            onClick={() => {
              setCaliperEnabled(false);
              setDrillClickActive(false);
              setEdgePickEnabled(false);
            }}
          >
            <Target size={12} /> Chọn mặt
          </button>
          <button
            className={`tool-btn ${edgePickEnabled ? "active" : ""}`}
            onClick={() => {
              setEdgePickEnabled((v) => !v);
              setCaliperEnabled(false);
              setDrillClickActive(false);
              setSelectedFace(null);
            }}
            title="Chọn trực tiếp từng cạnh 3D để Bo tròn / Vát mép chính xác như SolidWorks"
          >
            <Spline size={12} /> Chọn cạnh{selectedEdgeIds.length > 0 ? ` (${selectedEdgeIds.length})` : ""}
          </button>
          <button
            className={`tool-btn ${caliperEnabled ? "active" : ""}`}
            onClick={() => {
              setCaliperEnabled((v) => !v);
              setDrillClickActive(false);
              setEdgePickEnabled(false);
              setCaliper({ p1: null, p2: null });
            }}
          >
            <Ruler size={12} /> Thước đo
          </button>
          <button
            className={`tool-btn ${showSectionPanel || sectionConfig.mode !== "off" ? "active" : ""}`}
            onClick={() => {
              const nextOpen = !showSectionPanel;
              setShowSectionPanel(nextOpen);
              if (nextOpen && sectionConfig.mode === "off") {
                setSectionConfig({ ...DEFAULT_SECTION_CONFIG, mode: "oblique" });
              }
            }}
            title="Mặt cắt SolidWorks 3D (X/Y/Z, Cắt chéo, Cắt góc 1/4)"
          >
            <Scissors size={12} />{" "}
            {sectionConfig.mode === "off"
              ? "Mặt cắt 3D"
              : sectionConfig.mode === "oblique"
              ? `Cắt chéo ${sectionConfig.azimuthDeg}°`
              : sectionConfig.mode === "quarter"
              ? "Cắt 1/4"
              : `Cắt ${sectionConfig.mode}`}
          </button>
          {has3DViewOverride && (
            <button
              className="btn"
              style={{
                padding: "3px 7px",
                fontSize: 10.5,
                borderColor: "#f59e0b",
                color: "#fcd34d",
                background: "rgba(245, 158, 11, 0.14)",
              }}
              onClick={resetAll3DView}
              title="Tắt mặt cắt và khôi phục hiển thị khối mặc định"
            >
              <RotateCcw size={11} /> Về mặc định
            </button>
          )}
          <button
            className={`tool-btn ${showAccessories ? "active" : ""}`}
            onClick={() => setShowAccessories((v) => !v)}
          >
            <Package size={12} /> Phụ kiện ({placedAccessories.length})
          </button>
          {onOpenTechnicalDrawing && !isEmpty3D && (
            <button
              className="btn"
              style={{ padding: "5px 8px", borderColor: "#38bdf8", color: "#7dd3fc" }}
              onClick={onOpenTechnicalDrawing}
              title="Xuất/Xem ngay Bản vẽ kỹ thuật ISO 3 Hình chiếu + 3D cho chi tiết này"
            >
              <FileText size={12} /> Bản vẽ 3 Mặt
            </button>
          )}
          <button
            className="btn btn-primary"
            style={{ padding: "5px 10px" }}
            disabled={isEmpty3D}
            onClick={() => onSendToAssembly(activePart)}
          >
            Đưa vào Lắp ghép <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* 2-Column SolidWorks Workspace */}
      <div className="workspace-body">
        <aside className="sidebar">
          {/* 0. Chọn Chi tiết cần dựng 3D & Kho bản vẽ đã lưu */}
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <Box size={13} /> Chi tiết 3D ({parts.length})
              </div>
              <div style={{ display: "flex", gap: 3 }}>
                <button className="tool-btn" style={{ fontSize: 10.5 }} onClick={onOpenSavedDrawings} title="Mở kho bản vẽ đã lưu">
                  <FolderOpen size={11} /> Kho ({savedProjectCount})
                </button>
                <button className="tool-btn" style={{ fontSize: 10.5 }} onClick={onQuickSaveDrawing} title="Lưu nhanh (Ctrl+S)">
                  <Save size={11} />
                </button>
                <button className="tool-btn" style={{ fontSize: 10.5 }} onClick={() => onDuplicatePart(activePart.id)} title="Nhân bản chi tiết này">
                  <Copy size={11} />
                </button>
                <button className="tool-btn" style={{ fontSize: 10.5 }} onClick={onBackTo2D}>
                  2D
                </button>
              </div>
            </div>
            {parts.length > 6 && (
              <div style={{ position: "relative" }}>
                <Search size={11} style={{ position: "absolute", left: 7, top: 7, color: "#64748b" }} />
                <input
                  className="input"
                  style={{ paddingLeft: 22, paddingTop: 3, paddingBottom: 3, fontSize: 10.5 }}
                  placeholder="Tìm nhanh chi tiết 3D..."
                  value={partSearch}
                  onChange={(e) => setPartSearch(e.target.value)}
                />
              </div>
            )}
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap", maxHeight: 120, overflowY: "auto" }}>
              {filteredParts.map((p) => (
                <button
                  key={p.id}
                  className={`seg-btn ${p.id === activePart.id ? "active" : ""}`}
                  style={{
                    fontSize: 11,
                    padding: "4px 8px",
                    border: "1px solid #222a36",
                    borderRadius: 5,
                  }}
                  onClick={() => onSelectPart(p.id)}
                >
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: p.color }} />
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* 1. FeatureManager Design Tree */}
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <Layers size={13} /> Cây tính năng 3D ({features.length})
              </div>
            </div>

            {activePart.importedMeshKey && (
              <div
                style={{
                  padding: "7px 9px",
                  borderRadius: 6,
                  marginBottom: 8,
                  background: activePart.useImportedMesh
                    ? "rgba(16, 185, 129, 0.1)"
                    : "rgba(56, 189, 248, 0.1)",
                  border: activePart.useImportedMesh
                    ? "1px solid rgba(16, 185, 129, 0.38)"
                    : "1px solid rgba(56, 189, 248, 0.38)",
                  fontSize: 11,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div style={{ fontWeight: 600, color: activePart.useImportedMesh ? "#6ee7b7" : "#7dd3fc" }}>
                  {activePart.useImportedMesh
                    ? "Đang hiển thị khối STL gốc từ gói mẫu GitHub"
                    : "Đang dựng lại từ Phác thảo 2D bằng OpenCascade B-Rep"}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  {activePart.useImportedMesh ? (
                    <button
                      className="btn"
                      style={{ padding: "3px 8px", fontSize: 10.5 }}
                      onClick={() => onPatchActivePart({ useImportedMesh: false })}
                    >
                      Chuyển sang dựng B-Rep từ 2D
                    </button>
                  ) : (
                    activePart.originalStlResponse && (
                      <button
                        className="btn"
                        style={{ padding: "3px 8px", fontSize: 10.5 }}
                        onClick={() =>
                          onPatchActivePart({
                            useImportedMesh: true,
                            cadResponse: activePart.originalStlResponse,
                          })
                        }
                      >
                        Khôi phục khối STL gốc GitHub
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            {features.length === 0 ? (
              <div style={{ fontSize: 11.5, color: "#64748b", padding: "3px 2px" }}>
                Chưa có lệnh 3D nào cho <b>{activePart.name}</b>. Vẽ biên dạng ở Tab 1 rồi bấm <b>Đùn khối</b> phía trên.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {features.map((feat, idx) => {
                  const isSel = selectedFeature?.id === feat.id;
                  const log = featureLog.find((l) => l.id === feat.id);
                  return (
                    <div
                      key={feat.id}
                      onClick={() => setSelectedFeatureId(feat.id)}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "6px 8px",
                        borderRadius: 6,
                        cursor: "pointer",
                        background: isSel ? "rgba(37, 99, 235, 0.14)" : "#0d121a",
                        border: isSel ? "1px solid rgba(56, 189, 248, 0.55)" : "1px solid #222a36",
                        opacity: feat.suppressed ? 0.48 : 1,
                      }}
                    >
                      <span style={{ fontSize: 11.5, fontWeight: 600, color: "#eef2f6" }}>
                        {idx + 1}. {feat.name}
                      </span>
                      <div style={{ display: "flex", gap: 2, alignItems: "center" }}>
                        {log && (
                          <span
                            className={`badge ${
                              log.status === "OK"
                                ? "badge-ok"
                                : log.status === "ERROR"
                                ? "badge-err"
                                : "badge-warn"
                            }`}
                          >
                            {STATUS_VI[log.status] ?? log.status}
                          </span>
                        )}
                        <button
                          className="tool-btn"
                          style={{ padding: "2px 3px" }}
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            moveFeature(idx, -1);
                          }}
                        >
                          <ArrowUp size={11} />
                        </button>
                        <button
                          className="tool-btn"
                          style={{ padding: "2px 3px" }}
                          disabled={idx === features.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            moveFeature(idx, 1);
                          }}
                        >
                          <ArrowDown size={11} />
                        </button>
                        <button
                          className="tool-btn"
                          style={{ padding: "2px 3px" }}
                          onClick={(e) => {
                            e.stopPropagation();
                            patchFeature(feat.id, { suppressed: !feat.suppressed });
                          }}
                        >
                          {feat.suppressed ? <EyeOff size={11} /> : <Eye size={11} />}
                        </button>
                        <button
                          className="tool-btn"
                          style={{ padding: "2px 3px" }}
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFeature(feat.id);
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

          {/* 2. PropertyManager cho lệnh đang chọn */}
          {selectedFeature && (
            <div className="section-card" style={{ borderColor: "rgba(56, 189, 248, 0.35)" }}>
              <div className="section-title" style={{ color: "#38bdf8" }}>
                Thuộc tính: {selectedFeature.name}
              </div>

              {selectedFeature.type === "extrude_boss" && (
                <>
                  <div className="btn-row">
                    <label className="field-label" style={{ flex: 1.5 }}>
                      <span>Bản phác thảo 2D</span>
                      <select
                        className="select"
                        value={selectedFeature.sketch_id ?? ""}
                        onChange={(e) => patchFeature(selectedFeature.id, { sketch_id: e.target.value })}
                      >
                        {sketches.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="field-label" style={{ width: 92 }}>
                      <span>Mặt phẳng</span>
                      <select
                        className="select"
                        value={selectedFeature.plane ?? "XY"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, {
                            plane: e.target.value as "XY" | "XZ" | "YZ" | "CUSTOM",
                          })
                        }
                      >
                        <option value="XY">Đáy XY</option>
                        <option value="XZ">Trước XZ</option>
                        <option value="YZ">Phải YZ</option>
                        {selectedFeature.plane === "CUSTOM" && <option value="CUSTOM">Mặt chọn 3D</option>}
                      </select>
                    </label>
                  </div>
                  <div className="btn-row">
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Độ dày đùn (mm)</span>
                      <CadNumberInput
                        min={0.5}
                        max={500}
                        step={0.5}
                        value={selectedFeature.height_mm ?? 5}
                        onCommit={(val) => patchFeature(selectedFeature.id, { height_mm: val })}
                      />
                    </label>
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Dịch mặt (mm)</span>
                      <CadNumberInput
                        step={0.5}
                        value={selectedFeature.z_offset_mm ?? 0}
                        onCommit={(val) => patchFeature(selectedFeature.id, { z_offset_mm: val })}
                      />
                    </label>
                    <label className="field-label" style={{ width: 72 }}>
                      <span>Côn Draft °</span>
                      <CadNumberInput
                        min={-35}
                        max={35}
                        step={1}
                        value={selectedFeature.draft_deg ?? 0}
                        onCommit={(val) => patchFeature(selectedFeature.id, { draft_deg: val })}
                      />
                    </label>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <input
                      type="range"
                      min={1}
                      max={60}
                      step={0.5}
                      value={Math.max(1, Math.min(60, selectedFeature.height_mm ?? 5))}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, { height_mm: Number(e.target.value) })
                      }
                    />
                    <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
                      {[2, 3, 5, 8, 10, 15, 20].map((presetMm) => {
                        const active = Math.abs((selectedFeature.height_mm ?? 5) - presetMm) < 0.01;
                        return (
                          <button
                            key={presetMm}
                            className={`tool-btn ${active ? "active" : ""}`}
                            style={{
                              flex: 1,
                              minWidth: 30,
                              justifyContent: "center",
                              padding: "2px 4px",
                              fontSize: 10,
                              border: "1px solid #263143",
                            }}
                            onClick={() => patchFeature(selectedFeature.id, { height_mm: presetMm })}
                          >
                            {presetMm}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={selectedFeature.symmetric ?? false}
                      onChange={(e) => patchFeature(selectedFeature.id, { symmetric: e.target.checked })}
                    />
                    Đùn đối xứng 2 phía qua mặt phẳng gốc
                  </label>
                </>
              )}

              {selectedFeature.type === "loft_boss" && (
                <>
                  <div className="btn-row">
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Trục chuyển tiếp</span>
                      <select
                        className="select"
                        value={selectedFeature.loft_axis ?? "Z"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { loft_axis: e.target.value as "Z" | "X" | "Y" })
                        }
                      >
                        <option value="Z">Đứng Z (Chồng tầng)</option>
                        <option value="X">Ngang X (Thân dọc)</option>
                        <option value="Y">Sâu Y (Vỏ ngang)</option>
                      </select>
                    </label>
                    <label className="check-row" style={{ alignSelf: "flex-end", paddingBottom: 4 }}>
                      <input
                        type="checkbox"
                        checked={!(selectedFeature.ruled ?? false)}
                        onChange={(e) => patchFeature(selectedFeature.id, { ruled: !e.target.checked })}
                      />
                      Cong mượt NURBS
                    </label>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    {(selectedFeature.loft_sections ?? []).map((sec, sIdx) => {
                      const updateSec = (patch: Partial<LoftSectionSpec>) => {
                        const nextSecs = (selectedFeature.loft_sections ?? []).map((s, i) =>
                          i === sIdx ? { ...s, ...patch } : s
                        );
                        patchFeature(selectedFeature.id, { loft_sections: nextSecs });
                      };
                      return (
                        <div
                          key={sIdx}
                          style={{
                            padding: "6px 7px",
                            background: "#0d121a",
                            border: "1px solid #222a36",
                            borderRadius: 6,
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                            fontSize: 10.5,
                          }}
                        >
                          <div className="field-row">
                            <span style={{ fontWeight: 700, color: "#7dd3fc" }}>Tiết diện #{sIdx + 1}</span>
                            <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                              <select
                                className="select"
                                style={{ width: 100, padding: "2px 4px", fontSize: 10.5 }}
                                value={sec.shape}
                                onChange={(e) =>
                                  updateSec({ shape: e.target.value as LoftSectionSpec["shape"] })
                                }
                              >
                                <option value="ellipse">Elip cong</option>
                                <option value="rect">Chữ nhật bo</option>
                                <option value="circle">Hình tròn</option>
                                <option value="sketch">Phác thảo 2D</option>
                              </select>
                              {(selectedFeature.loft_sections?.length ?? 0) > 2 && (
                                <button
                                  className="tool-btn"
                                  style={{ padding: "1px 3px" }}
                                  onClick={() =>
                                    patchFeature(selectedFeature.id, {
                                      loft_sections: (selectedFeature.loft_sections ?? []).filter(
                                        (_, i) => i !== sIdx
                                      ),
                                    })
                                  }
                                >
                                  <Trash2 size={10} />
                                </button>
                              )}
                            </div>
                          </div>
                          {sec.shape === "sketch" ? (
                            <div className="btn-row">
                              <label className="field-label" style={{ width: 64 }}>
                                <span>Cao (mm)</span>
                                <input
                                  type="number"
                                  step={2}
                                  className="input"
                                  style={{ padding: "2px 4px", fontSize: 10.5 }}
                                  value={sec.z_mm}
                                  onChange={(e) => updateSec({ z_mm: Number(e.target.value) })}
                                />
                              </label>
                              <label className="field-label" style={{ flex: 1 }}>
                                <span>Phác thảo</span>
                                <select
                                  className="select"
                                  style={{ padding: "2px 4px", fontSize: 10.5 }}
                                  value={sec.sketch_id ?? sketches[0]?.id ?? ""}
                                  onChange={(e) => updateSec({ sketch_id: e.target.value })}
                                >
                                  {sketches.map((s) => (
                                    <option key={s.id} value={s.id}>{s.name}</option>
                                  ))}
                                </select>
                              </label>
                            </div>
                          ) : (
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }}>
                              <label className="field-label">
                                <span>Cao</span>
                                <input
                                  type="number"
                                  step={2}
                                  className="input"
                                  style={{ padding: "2px 4px", fontSize: 10.5 }}
                                  value={sec.z_mm}
                                  onChange={(e) => updateSec({ z_mm: Number(e.target.value) })}
                                />
                              </label>
                              <label className="field-label">
                                <span>{sec.shape === "circle" ? "ĐK D" : "Dài"}</span>
                                <input
                                  type="number"
                                  step={2}
                                  className="input"
                                  style={{ padding: "2px 4px", fontSize: 10.5 }}
                                  value={sec.width_mm ?? 60}
                                  onChange={(e) =>
                                    updateSec({ width_mm: Math.max(4, Number(e.target.value)) })
                                  }
                                />
                              </label>
                              {sec.shape !== "circle" && (
                                <label className="field-label">
                                  <span>Rộng</span>
                                  <input
                                    type="number"
                                    step={2}
                                    className="input"
                                    style={{ padding: "2px 4px", fontSize: 10.5 }}
                                    value={sec.height_mm ?? 40}
                                    onChange={(e) =>
                                      updateSec({ height_mm: Math.max(4, Number(e.target.value)) })
                                    }
                                  />
                                </label>
                              )}
                              {sec.shape === "rect" && (
                                <label className="field-label">
                                  <span>Bo R</span>
                                  <input
                                    type="number"
                                    step={1}
                                    className="input"
                                    style={{ padding: "2px 4px", fontSize: 10.5 }}
                                    value={sec.corner_radius_mm ?? 8}
                                    onChange={(e) =>
                                      updateSec({ corner_radius_mm: Math.max(0, Number(e.target.value)) })
                                    }
                                  />
                                </label>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="btn-row">
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: 10.5 }}
                      onClick={() => {
                        const secs = selectedFeature.loft_sections ?? [];
                        const last = secs[secs.length - 1] ?? { shape: "ellipse", z_mm: 20, width_mm: 50, height_mm: 36 };
                        patchFeature(selectedFeature.id, {
                          loft_sections: [
                            ...secs,
                            {
                              shape: "ellipse",
                              z_mm: Number((last.z_mm + 18).toFixed(1)),
                              width_mm: Math.max(12, Math.round((last.width_mm ?? 50) * 0.72)),
                              height_mm: Math.max(10, Math.round((last.height_mm ?? 36) * 0.72)),
                            },
                          ],
                        });
                      }}
                    >
                      <Plus size={11} /> Thêm tầng tiết diện
                    </button>
                    <button
                      className="btn btn-primary"
                      style={{ fontSize: 10.5 }}
                      onClick={() => addFeature("shell")}
                      title="Thêm lệnh Rút rỗng ngay sau Loft để tạo vỏ mỏng in 3D"
                    >
                      <Square size={11} /> Rút rỗng vỏ
                    </button>
                  </div>
                </>
              )}

              {selectedFeature.type === "sweep_boss" && (
                <>
                  <div className="btn-row">
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Tiết diện quét</span>
                      <select
                        className="select"
                        value={selectedFeature.profile_shape ?? "ellipse"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, {
                            profile_shape: e.target.value as "circle" | "ellipse" | "rect" | "sketch",
                          })
                        }
                      >
                        <option value="ellipse">Elip</option>
                        <option value="circle">Ống tròn</option>
                        <option value="rect">Chữ nhật bo</option>
                        <option value="sketch">Phác thảo 2D</option>
                      </select>
                    </label>
                    <label className="field-label" style={{ width: 88 }}>
                      <span>Mặt cong</span>
                      <select
                        className="select"
                        value={selectedFeature.path_plane ?? "XZ"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, {
                            path_plane: e.target.value as "XZ" | "YZ" | "XY",
                          })
                        }
                      >
                        <option value="XZ">Đứng XZ</option>
                        <option value="YZ">Cạnh YZ</option>
                        <option value="XY">Bằng XY</option>
                      </select>
                    </label>
                  </div>
                  {selectedFeature.profile_shape !== "sketch" && (
                    <div className="btn-row">
                      <label className="field-label" style={{ flex: 1 }}>
                        <span>{selectedFeature.profile_shape === "circle" ? "Đường kính D (mm)" : "Rộng tiết diện (mm)"}</span>
                        <input
                          type="number"
                          step={1}
                          className="input"
                          value={selectedFeature.profile_w_mm ?? 16}
                          onChange={(e) =>
                            patchFeature(selectedFeature.id, { profile_w_mm: Math.max(2, Number(e.target.value)) })
                          }
                        />
                      </label>
                      {selectedFeature.profile_shape !== "circle" && (
                        <label className="field-label" style={{ flex: 1 }}>
                          <span>Cao tiết diện (mm)</span>
                          <input
                            type="number"
                            step={1}
                            className="input"
                            value={selectedFeature.profile_h_mm ?? 10}
                            onChange={(e) =>
                              patchFeature(selectedFeature.id, { profile_h_mm: Math.max(2, Number(e.target.value)) })
                            }
                          />
                        </label>
                      )}
                    </div>
                  )}
                  <div style={{ fontSize: 10.5, color: "#94a3b8", fontWeight: 600 }}>
                    Các điểm dẫn đường cong 3D Spline (U, V mm):
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    {(selectedFeature.path_points ?? []).map((pt, pIdx) => (
                      <div key={pIdx} style={{ display: "flex", gap: 4, alignItems: "center" }}>
                        <span style={{ fontSize: 10, color: "#64748b", width: 22 }}>P{pIdx + 1}</span>
                        <input
                          type="number"
                          step={2}
                          className="input"
                          style={{ padding: "2px 4px", fontSize: 10.5 }}
                          value={pt[0]}
                          onChange={(e) => {
                            const nextPts = (selectedFeature.path_points ?? []).map((p, i) =>
                              i === pIdx ? ([Number(e.target.value), p[1]] as [number, number]) : p
                            );
                            patchFeature(selectedFeature.id, { path_points: nextPts });
                          }}
                        />
                        <input
                          type="number"
                          step={2}
                          className="input"
                          style={{ padding: "2px 4px", fontSize: 10.5 }}
                          value={pt[1]}
                          onChange={(e) => {
                            const nextPts = (selectedFeature.path_points ?? []).map((p, i) =>
                              i === pIdx ? ([p[0], Number(e.target.value)] as [number, number]) : p
                            );
                            patchFeature(selectedFeature.id, { path_points: nextPts });
                          }}
                        />
                        {(selectedFeature.path_points?.length ?? 0) > 2 && (
                          <button
                            className="tool-btn"
                            style={{ padding: "2px 3px" }}
                            onClick={() =>
                              patchFeature(selectedFeature.id, {
                                path_points: (selectedFeature.path_points ?? []).filter((_, i) => i !== pIdx),
                              })
                            }
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <button
                    className="btn"
                    style={{ fontSize: 10.5 }}
                    onClick={() => {
                      const pts = selectedFeature.path_points ?? [[0, 0], [30, 20]];
                      const last = pts[pts.length - 1] ?? [30, 20];
                      patchFeature(selectedFeature.id, {
                        path_points: [...pts, [last[0] + 25, last[1]]],
                      });
                    }}
                  >
                    <Plus size={11} /> Thêm điểm uốn cong
                  </button>
                </>
              )}

              {selectedFeature.type === "dome" && (
                <div className="btn-row">
                  <label className="field-label" style={{ flex: 1 }}>
                    <span>Chiều cao vòm cong (mm)</span>
                    <input
                      type="number"
                      step={1}
                      className="input"
                      value={selectedFeature.dome_height_mm ?? 16}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, {
                          dome_height_mm: Math.max(2, Number(e.target.value)),
                        })
                      }
                    />
                  </label>
                  <label className="field-label" style={{ width: 96 }}>
                    <span>Gắn lên mặt</span>
                    <select
                      className="select"
                      value={selectedFeature.dome_face ?? "top"}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, {
                          dome_face: e.target.value as "top" | "bottom",
                        })
                      }
                    >
                      <option value="top">Mặt trên (+Z)</option>
                      <option value="bottom">Mặt đáy (-Z)</option>
                    </select>
                  </label>
                </div>
              )}

              {selectedFeature.type === "revolve_boss" && (
                <>
                  <label className="field-label">
                    <span>Bản phác thảo tiết diện</span>
                    <select
                      className="select"
                      value={selectedFeature.sketch_id ?? ""}
                      onChange={(e) => patchFeature(selectedFeature.id, { sketch_id: e.target.value })}
                    >
                      {sketches.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </label>
                  <div className="btn-row">
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Trục quay</span>
                      <select
                        className="select"
                        value={selectedFeature.revolve_axis ?? "Z"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { revolve_axis: e.target.value as "Z" | "X" })
                        }
                      >
                        <option value="Z">Trục đứng Z</option>
                        <option value="X">Trục ngang X</option>
                      </select>
                    </label>
                    <label className="field-label" style={{ width: 82 }}>
                      <span>Góc quay (°)</span>
                      <input
                        type="number"
                        min={10}
                        max={360}
                        step={15}
                        className="input"
                        value={selectedFeature.angle_deg ?? 360}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, {
                            angle_deg: Math.max(10, Math.min(360, Number(e.target.value))),
                          })
                        }
                      />
                    </label>
                  </div>
                </>
              )}

              {selectedFeature.type === "extrude_cut" && (
                <>
                  <div className="btn-row">
                    <label className="field-label" style={{ flex: 1.5 }}>
                      <span>Bản phác thảo cắt</span>
                      <select
                        className="select"
                        value={selectedFeature.sketch_id ?? ""}
                        onChange={(e) => patchFeature(selectedFeature.id, { sketch_id: e.target.value })}
                      >
                        {sketches.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="field-label" style={{ width: 92 }}>
                      <span>Hướng cắt</span>
                      <select
                        className="select"
                        value={selectedFeature.plane ?? "XY"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, {
                            plane: e.target.value as "XY" | "XZ" | "YZ" | "CUSTOM",
                          })
                        }
                      >
                        <option value="XY">Từ trên Z</option>
                        <option value="XZ">Từ trước Y</option>
                        <option value="YZ">Từ phải X</option>
                        {selectedFeature.plane === "CUSTOM" && <option value="CUSTOM">Mặt chọn 3D</option>}
                      </select>
                    </label>
                  </div>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={selectedFeature.through_all ?? true}
                      onChange={(e) => patchFeature(selectedFeature.id, { through_all: e.target.checked })}
                    />
                    Cắt xuyên suốt toàn khối
                  </label>
                  {!(selectedFeature.through_all ?? true) && (
                    <label className="field-label">
                      <span>Chiều sâu cắt (mm)</span>
                      <CadNumberInput
                        min={0.5}
                        step={0.5}
                        value={selectedFeature.depth_mm ?? 4}
                        onCommit={(val) => patchFeature(selectedFeature.id, { depth_mm: val })}
                      />
                    </label>
                  )}
                </>
              )}

              {selectedFeature.type === "hole_wizard" && (
                <>
                  <div className="btn-row">
                    <select
                      className="select"
                      style={{ width: 78 }}
                      value={selectedFeature.thread_size ?? "M3"}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, {
                          thread_size: e.target.value,
                          name: `Khoan lỗ ${e.target.value}`,
                        })
                      }
                    >
                      {(standards
                        ? Object.keys(standards.iso_metric_fasteners)
                        : ["M2", "M2.5", "M3", "M4", "M5", "M6", "M8"]
                      ).map((sz) => (
                        <option key={sz} value={sz}>{sz}</option>
                      ))}
                    </select>
                    <select
                      className="select"
                      style={{ flex: 1 }}
                      value={selectedFeature.hole_fit ?? "clearance_normal"}
                      onChange={(e) => patchFeature(selectedFeature.id, { hole_fit: e.target.value })}
                    >
                      {HOLE_FIT_VI.map((f) => (
                        <option key={f.id} value={f.id}>{f.label}</option>
                      ))}
                    </select>
                  </div>
                  <label className="field-label">
                    <span>Mặt khoan lỗ</span>
                    <select
                      className="select"
                      value={selectedFeature.face ?? "top"}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, { face: e.target.value as "top" | "front" | "right" })
                      }
                    >
                      <option value="top">Mặt trên (+Z xuống) — (X, Y)</option>
                      <option value="front">Mặt trước (-Y vào) — (X, Z)</option>
                      <option value="right">Mặt phải (+X vào) — (Y, Z)</option>
                    </select>
                  </label>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={selectedFeature.through_all ?? true}
                      onChange={(e) => patchFeature(selectedFeature.id, { through_all: e.target.checked })}
                    />
                    Khoan xuyên suốt
                  </label>
                  {!(selectedFeature.through_all ?? true) && (
                    <label className="field-label">
                      <span>Chiều sâu khoan (mm)</span>
                      <input
                        type="number"
                        step={0.5}
                        className="input"
                        value={selectedFeature.depth_mm ?? 6}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { depth_mm: Math.max(1, Number(e.target.value)) })
                        }
                      />
                    </label>
                  )}
                  <div className="btn-row">
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: 10.5, padding: "4px 6px" }}
                      onClick={() => {
                        const lx = (dims?.[0] ?? 100) / 2 - 10;
                        const ly = (dims?.[1] ?? 60) / 2 - 10;
                        patchFeature(selectedFeature.id, {
                          points: [
                            [Math.round(lx), Math.round(ly)],
                            [-Math.round(lx), Math.round(ly)],
                            [Math.round(lx), -Math.round(ly)],
                            [-Math.round(lx), -Math.round(ly)],
                          ],
                        });
                      }}
                    >
                      4 lỗ góc
                    </button>
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: 10.5, padding: "4px 6px" }}
                      onClick={() => {
                        const r = Math.max(12, Math.min(dims?.[0] ?? 80, dims?.[1] ?? 80) * 0.34);
                        const pts: [number, number][] = Array.from({ length: 6 }, (_, i) => [
                          Number((r * Math.cos((i * Math.PI) / 3)).toFixed(1)),
                          Number((r * Math.sin((i * Math.PI) / 3)).toFixed(1)),
                        ]);
                        patchFeature(selectedFeature.id, { points: pts });
                      }}
                    >
                      Vòng 6 lỗ (PCD)
                    </button>
                  </div>
                  <button
                    className={`btn ${drillClickActive ? "btn-primary" : ""}`}
                    onClick={() => {
                      setDrillClickActive((v) => !v);
                      setCaliperEnabled(false);
                    }}
                  >
                    <Crosshair size={13} />{" "}
                    {drillClickActive ? "Đang bật: Nhấp lên mặt 3D để khoan" : "Bật nhấp chuột khoan trên 3D"}
                  </button>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 100, overflowY: "auto" }}>
                    {(selectedFeature.points ?? []).map((pt, pIdx) => (
                      <div key={pIdx} style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 11 }}>
                        <span style={{ color: "#64748b", width: 22 }}>#{pIdx + 1}</span>
                        <input
                          type="number"
                          className="input"
                          style={{ flex: 1, padding: "3px 5px", fontSize: 11 }}
                          value={pt[0]}
                          onChange={(e) => {
                            const pts = [...(selectedFeature.points ?? [])];
                            pts[pIdx] = [Number(e.target.value), pt[1]];
                            patchFeature(selectedFeature.id, { points: pts });
                          }}
                        />
                        <input
                          type="number"
                          className="input"
                          style={{ flex: 1, padding: "3px 5px", fontSize: 11 }}
                          value={pt[1]}
                          onChange={(e) => {
                            const pts = [...(selectedFeature.points ?? [])];
                            pts[pIdx] = [pt[0], Number(e.target.value)];
                            patchFeature(selectedFeature.id, { points: pts });
                          }}
                        />
                        <button
                          className="tool-btn"
                          style={{ padding: "2px 4px" }}
                          onClick={() =>
                            patchFeature(selectedFeature.id, {
                              points: (selectedFeature.points ?? []).filter((_, i) => i !== pIdx),
                            })
                          }
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {selectedFeature.type === "fillet" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div className="btn-row">
                    <label className="field-label" style={{ width: 95 }}>
                      <span>Bán kính R (mm)</span>
                      <CadNumberInput
                        min={0.2}
                        step={0.5}
                        value={selectedFeature.radius_mm ?? 2}
                        onCommit={(val) => patchFeature(selectedFeature.id, { radius_mm: val })}
                      />
                    </label>
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Nhóm cạnh bo</span>
                      <select
                        className="select"
                        value={selectedFeature.edges ?? "vertical"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, {
                            edges: e.target.value as "vertical" | "top" | "bottom" | "all" | "selected",
                          })
                        }
                      >
                        <option value="vertical">Cạnh đứng (Z)</option>
                        <option value="top">Cạnh mặt trên</option>
                        <option value="bottom">Cạnh mặt đáy</option>
                        <option value="all">Tất cả cạnh</option>
                        <option value="selected">Cạnh đã chọn ({selectedFeature.edge_ids?.length ?? 0})</option>
                      </select>
                    </label>
                  </div>
                  <button
                    className={`btn ${edgePickEnabled ? "btn-primary" : ""}`}
                    style={{ fontSize: 10.5 }}
                    onClick={() => {
                      setEdgePickEnabled(true);
                      setCaliperEnabled(false);
                      setDrillClickActive(false);
                      setSelectedFace(null);
                    }}
                  >
                    <Spline size={12} /> Chọn lại cạnh trên 3D
                  </button>
                </div>
              )}

              {selectedFeature.type === "chamfer" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div className="btn-row">
                    <label className="field-label" style={{ width: 95 }}>
                      <span>Khoảng vát (mm)</span>
                      <CadNumberInput
                        min={0.2}
                        step={0.2}
                        value={selectedFeature.distance_mm ?? 1}
                        onCommit={(val) => patchFeature(selectedFeature.id, { distance_mm: val })}
                      />
                    </label>
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Nhóm cạnh vát</span>
                      <select
                        className="select"
                        value={selectedFeature.edges ?? "top"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, {
                            edges: e.target.value as "vertical" | "top" | "bottom" | "all" | "selected",
                          })
                        }
                      >
                        <option value="top">Cạnh mặt trên</option>
                        <option value="bottom">Cạnh mặt đáy</option>
                        <option value="vertical">Cạnh đứng (Z)</option>
                        <option value="all">Tất cả cạnh</option>
                        <option value="selected">Cạnh đã chọn ({selectedFeature.edge_ids?.length ?? 0})</option>
                      </select>
                    </label>
                  </div>
                  <button
                    className={`btn ${edgePickEnabled ? "btn-primary" : ""}`}
                    style={{ fontSize: 10.5 }}
                    onClick={() => {
                      setEdgePickEnabled(true);
                      setCaliperEnabled(false);
                      setDrillClickActive(false);
                      setSelectedFace(null);
                    }}
                  >
                    <Spline size={12} /> Chọn lại cạnh trên 3D
                  </button>
                </div>
              )}

              {selectedFeature.type === "pattern_3d" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div className="segmented" style={{ width: "100%" }}>
                    <button
                      className={`seg-btn ${(selectedFeature.pattern_mode ?? "linear") === "linear" ? "active" : ""}`}
                      style={{ flex: 1, justifyContent: "center", fontSize: 10.5 }}
                      onClick={() => patchFeature(selectedFeature.id, { pattern_mode: "linear" })}
                    >
                      Tuyến tính (XY)
                    </button>
                    <button
                      className={`seg-btn ${selectedFeature.pattern_mode === "circular" ? "active" : ""}`}
                      style={{ flex: 1, justifyContent: "center", fontSize: 10.5 }}
                      onClick={() => patchFeature(selectedFeature.id, { pattern_mode: "circular" })}
                    >
                      Vòng tròn
                    </button>
                  </div>
                  {selectedFeature.pattern_mode === "circular" ? (
                    <div className="btn-row">
                      <label className="field-label" style={{ width: 68 }}>
                        <span>Số bản</span>
                        <input
                          type="number"
                          min={2}
                          max={24}
                          className="input"
                          value={selectedFeature.count ?? 4}
                          onChange={(e) =>
                            patchFeature(selectedFeature.id, { count: Math.max(2, Math.min(24, Number(e.target.value))) })
                          }
                        />
                      </label>
                      <label className="field-label" style={{ width: 72 }}>
                        <span>Góc (°)</span>
                        <input
                          type="number"
                          min={15}
                          max={360}
                          step={15}
                          className="input"
                          value={selectedFeature.angle_span_deg ?? 360}
                          onChange={(e) =>
                            patchFeature(selectedFeature.id, {
                              angle_span_deg: Math.max(15, Math.min(360, Number(e.target.value))),
                            })
                          }
                        />
                      </label>
                      <label className="field-label" style={{ flex: 1 }}>
                        <span>Trục quay</span>
                        <select
                          className="select"
                          value={selectedFeature.pattern_axis ?? "Z"}
                          onChange={(e) =>
                            patchFeature(selectedFeature.id, { pattern_axis: e.target.value as "Z" | "X" | "Y" })
                          }
                        >
                          <option value="Z">Trục Z</option>
                          <option value="X">Trục X</option>
                          <option value="Y">Trục Y</option>
                        </select>
                      </label>
                    </div>
                  ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                      <label className="field-label">
                        <span>Số cột X</span>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          className="input"
                          value={selectedFeature.count_x ?? 2}
                          onChange={(e) =>
                            patchFeature(selectedFeature.id, { count_x: Math.max(1, Math.min(12, Number(e.target.value))) })
                          }
                        />
                      </label>
                      <label className="field-label">
                        <span>Bước X (mm)</span>
                        <input
                          type="number"
                          step={5}
                          className="input"
                          value={selectedFeature.spacing_x_mm ?? 40}
                          onChange={(e) => patchFeature(selectedFeature.id, { spacing_x_mm: Number(e.target.value) })}
                        />
                      </label>
                      <label className="field-label">
                        <span>Số hàng Y</span>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          className="input"
                          value={selectedFeature.count_y ?? 1}
                          onChange={(e) =>
                            patchFeature(selectedFeature.id, { count_y: Math.max(1, Math.min(12, Number(e.target.value))) })
                          }
                        />
                      </label>
                      <label className="field-label">
                        <span>Bước Y (mm)</span>
                        <input
                          type="number"
                          step={5}
                          className="input"
                          value={selectedFeature.spacing_y_mm ?? 40}
                          onChange={(e) => patchFeature(selectedFeature.id, { spacing_y_mm: Number(e.target.value) })}
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {selectedFeature.type === "mounting_boss" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    <label className="field-label">
                      <span>Ngoài D (mm)</span>
                      <input
                        type="number"
                        step={0.5}
                        className="input"
                        value={selectedFeature.outer_d_mm ?? 8}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { outer_d_mm: Math.max(3, Number(e.target.value)) })
                        }
                      />
                    </label>
                    <label className="field-label">
                      <span>Lỗ trong d (mm)</span>
                      <input
                        type="number"
                        step={0.2}
                        className="input"
                        value={selectedFeature.inner_d_mm ?? 3.2}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { inner_d_mm: Math.max(0.8, Number(e.target.value)) })
                        }
                      />
                    </label>
                    <label className="field-label">
                      <span>Chiều cao (mm)</span>
                      <input
                        type="number"
                        step={1}
                        className="input"
                        value={selectedFeature.height_mm ?? 12}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { height_mm: Math.max(2, Number(e.target.value)) })
                        }
                      />
                    </label>
                    <label className="field-label">
                      <span>Đáy Z (mm)</span>
                      <input
                        type="number"
                        step={0.5}
                        className="input"
                        value={selectedFeature.z_base_mm ?? 0}
                        onChange={(e) => patchFeature(selectedFeature.id, { z_base_mm: Number(e.target.value) })}
                      />
                    </label>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 110, overflowY: "auto" }}>
                    {(selectedFeature.points ?? []).map((pt, pIdx) => (
                      <div key={pIdx} style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 11 }}>
                        <span style={{ color: "#64748b", width: 22 }}>#{pIdx + 1}</span>
                        <input
                          type="number"
                          className="input"
                          style={{ flex: 1, padding: "2px 4px", fontSize: 11 }}
                          value={pt[0]}
                          onChange={(e) => {
                            const pts = [...(selectedFeature.points ?? [])];
                            pts[pIdx] = [Number(e.target.value), pt[1]];
                            patchFeature(selectedFeature.id, { points: pts });
                          }}
                        />
                        <input
                          type="number"
                          className="input"
                          style={{ flex: 1, padding: "2px 4px", fontSize: 11 }}
                          value={pt[1]}
                          onChange={(e) => {
                            const pts = [...(selectedFeature.points ?? [])];
                            pts[pIdx] = [pt[0], Number(e.target.value)];
                            patchFeature(selectedFeature.id, { points: pts });
                          }}
                        />
                        {(selectedFeature.points?.length ?? 0) > 1 && (
                          <button
                            className="tool-btn"
                            style={{ padding: "2px 4px" }}
                            onClick={() =>
                              patchFeature(selectedFeature.id, {
                                points: (selectedFeature.points ?? []).filter((_, i) => i !== pIdx),
                              })
                            }
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <button
                    className="btn"
                    style={{ fontSize: 10.5 }}
                    onClick={() =>
                      patchFeature(selectedFeature.id, {
                        points: [...(selectedFeature.points ?? []), [0, 0]],
                      })
                    }
                  >
                    <Plus size={11} /> Thêm tọa độ trụ (X, Y)
                  </button>
                </div>
              )}

              {selectedFeature.type === "split_body" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div className="btn-row">
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Mặt cắt tách vỏ</span>
                      <select
                        className="select"
                        value={selectedFeature.plane ?? "XY"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { plane: e.target.value as "XY" | "XZ" | "YZ" })
                        }
                      >
                        <option value="XY">Ngang XY (trục Z)</option>
                        <option value="XZ">Dọc XZ (trục Y)</option>
                        <option value="YZ">Ngang YZ (trục X)</option>
                      </select>
                    </label>
                    <label className="field-label" style={{ width: 88 }}>
                      <span>Vị trí (mm)</span>
                      <input
                        type="number"
                        step={1}
                        className="input"
                        value={selectedFeature.z_offset_mm ?? 0}
                        onChange={(e) => patchFeature(selectedFeature.id, { z_offset_mm: Number(e.target.value) })}
                      />
                    </label>
                  </div>
                  <div className="segmented" style={{ width: "100%" }}>
                    <button
                      className={`seg-btn ${(selectedFeature.keep ?? "positive") === "positive" ? "active" : ""}`}
                      style={{ flex: 1, justifyContent: "center", fontSize: 10.5 }}
                      onClick={() => patchFeature(selectedFeature.id, { keep: "positive" })}
                    >
                      Giữ nửa dương (+)
                    </button>
                    <button
                      className={`seg-btn ${selectedFeature.keep === "negative" ? "active" : ""}`}
                      style={{ flex: 1, justifyContent: "center", fontSize: 10.5 }}
                      onClick={() => patchFeature(selectedFeature.id, { keep: "negative" })}
                    >
                      Giữ nửa âm (-)
                    </button>
                  </div>
                </div>
              )}

              {selectedFeature.type === "shell" && (
                <div className="btn-row">
                  <label className="field-label" style={{ width: 95 }}>
                    <span>Dày thành (mm)</span>
                    <CadNumberInput
                      step={0.2}
                      min={0.8}
                      value={selectedFeature.wall_thickness_mm ?? 2.4}
                      onCommit={(val) => patchFeature(selectedFeature.id, { wall_thickness_mm: val })}
                    />
                  </label>
                  <label className="field-label" style={{ flex: 1 }}>
                    <span>Mặt khoét mở</span>
                    <select
                      className="select"
                      value={selectedFeature.opening ?? "top"}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, {
                          opening: e.target.value as "top" | "bottom" | "front" | "right",
                        })
                      }
                    >
                      <option value="top">Mặt trên (+Z)</option>
                      <option value="bottom">Mặt đáy (-Z)</option>
                      <option value="front">Mặt trước (-Y)</option>
                      <option value="right">Mặt phải (+X)</option>
                    </select>
                  </label>
                </div>
              )}

              {selectedFeature.type === "mirror" && (
                <label className="field-label">
                  <span>Mặt phẳng đối xứng</span>
                  <select
                    className="select"
                    value={selectedFeature.plane ?? "XZ"}
                    onChange={(e) =>
                      patchFeature(selectedFeature.id, { plane: e.target.value as "XY" | "XZ" | "YZ" })
                    }
                  >
                    <option value="XZ">Mặt phẳng XZ</option>
                    <option value="YZ">Mặt phẳng YZ</option>
                    <option value="XY">Mặt phẳng XY</option>
                  </select>
                </label>
              )}

              {(activePart.parameters?.length ?? 0) > 0 && (() => {
                const primaryField =
                  selectedFeature.type === "extrude_boss"
                    ? "height_mm"
                    : selectedFeature.type === "extrude_cut"
                    ? "depth_mm"
                    : selectedFeature.type === "fillet"
                    ? "radius_mm"
                    : selectedFeature.type === "chamfer"
                    ? "distance_mm"
                    : selectedFeature.type === "shell"
                    ? "wall_thickness_mm"
                    : null;
                if (!primaryField) return null;
                const pEntries = (activePart.parameters ?? []).map((x) => ({ name: x.name, value: x.value_mm }));
                return (
                  <label className="field-label" style={{ marginTop: 4 }}>
                    <span style={{ color: "#7dd3fc", fontSize: 10 }}>Công thức fx cho {primaryField} (mm)</span>
                    <input
                      className="input"
                      style={{ fontSize: 10.5, padding: "2px 6px" }}
                      placeholder="vd: wall_t * 2"
                      value={selectedFeature.exprs?.[primaryField] ?? ""}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const nextExprs = { ...(selectedFeature.exprs ?? {}), [primaryField]: raw };
                        const val = raw.trim() ? evalParamExpr(raw, pEntries) : null;
                        patchFeature(selectedFeature.id, {
                          exprs: nextExprs,
                          ...(val !== null && val > 0 ? { [primaryField]: Math.max(0.2, val) } : {}),
                        });
                      }}
                    />
                  </label>
                );
              })()}
            </div>
          )}

          {/* 3. Thư viện Vật liệu & Chế tạo (Tích hợp trực tiếp trong Tab 2 SolidWorks) */}
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <Hammer size={13} /> Vật liệu & Chế tạo
              </div>
              <button
                className="tool-btn"
                style={{ fontSize: 10.5 }}
                onClick={() => setShowMaterialModal(true)}
              >
                <Settings2 size={11} /> Sửa vật liệu
              </button>
            </div>
            <select
              className="select"
              value={activePart.process}
              onChange={(e) =>
                onPatchActivePart({ process: e.target.value as CadPartDocument["process"] })
              }
            >
              <option value="3d_print_fdm">In 3D nhựa (FDM)</option>
              <option value="laser_cut">Cắt Laser 2D</option>
              <option value="cnc_2d">Cắt CNC 2D / Waterjet</option>
              <option value="cnc_3axis">Phay CNC 3 trục</option>
            </select>

            <select
              className="select"
              value={activePart.materialId}
              onChange={(e) => onPatchActivePart({ materialId: e.target.value })}
            >
              {Object.entries(materials).map(([key, m]) => (
                <option key={key} value={key}>
                  {key} — {MATERIAL_CAT_VI[m.category] ?? m.category} ({m.density_g_cm3} g/cm3)
                </option>
              ))}
            </select>

            {activePart.process === "3d_print_fdm" && mat?.category === "3d_print_plastic" && (
              <label className="field-label">
                <span className="field-row">
                  <span>Độ đặc ruột in (Infill)</span>
                  <span className="num-val">{Math.round(activePart.infill * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0.15}
                  max={1.0}
                  step={0.05}
                  value={activePart.infill}
                  onChange={(e) => onPatchActivePart({ infill: Number(e.target.value) })}
                />
              </label>
            )}

            <label className="check-row">
              <input
                type="checkbox"
                checked={activePart.applyTolerance}
                onChange={(e) => onPatchActivePart({ applyTolerance: e.target.checked })}
              />
              Tự động bù dung sai lỗ khi xuất sản xuất
            </label>
          </div>

          {/* 4. Chèn Phụ kiện & Đinh vít (chủ động, kèm nút sửa thư viện) */}
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <Package size={13} /> Phụ kiện gắn chi tiết ({placedAccessories.length})
              </div>
              <button
                className="tool-btn"
                style={{ fontSize: 10.5 }}
                onClick={() => setShowFastenerModal(true)}
              >
                <Settings2 size={11} /> Sửa thư viện
              </button>
            </div>

            <select
              className="select"
              value={pickAccessoryId}
              onChange={(e) => setPickAccessoryId(e.target.value)}
            >
              {libraryItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} ({it.mass_g}g)
                </option>
              ))}
            </select>

            <div className="btn-row">
              <button
                className="btn"
                style={{ flex: 1, fontSize: 11 }}
                onClick={() => insertAccessoryAt(pickAccessoryId, [[0, 0, physics?.bbox_max_mm?.[2] ?? 0]])}
              >
                <Plus size={12} /> Chèn 1 cái
              </button>
              <button
                className="btn btn-primary"
                style={{ flex: 1.2, fontSize: 11 }}
                disabled={drilledHoles.length === 0}
                onClick={handleAttachToDrilledHoles}
              >
                Gắn vào {drilledHoles.length} lỗ
              </button>
            </div>

            {placedAccessories.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 130, overflowY: "auto" }}>
                {placedAccessories.map((acc) => (
                  <div
                    key={acc.uid}
                    style={{
                      background: "#0d121a",
                      border: "1px solid #222a36",
                      borderRadius: 5,
                      padding: "5px 6px",
                      fontSize: 10.5,
                    }}
                  >
                    <div className="field-row" style={{ marginBottom: 4 }}>
                      <span style={{ color: "#eef2f6", fontWeight: 600 }}>{acc.name}</span>
                      <button
                        className="tool-btn"
                        style={{ padding: "1px 3px" }}
                        onClick={() =>
                          updatePlacedAccessories(placedAccessories.filter((p) => p.uid !== acc.uid))
                        }
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                    <div style={{ display: "flex", gap: 4 }}>
                      {(["X", "Y", "Z"] as const).map((ax, i) => (
                        <label key={ax} style={{ display: "inline-flex", alignItems: "center", gap: 2, flex: 1, color: "#64748b" }}>
                          {ax}
                          <input
                            type="number"
                            className="input"
                            style={{ padding: "2px 4px", fontSize: 10.5 }}
                            value={acc.pos_mm[i]}
                            onChange={(e) => {
                              const pos: [number, number, number] = [...acc.pos_mm];
                              pos[i] = Number(e.target.value);
                              updatePlacedAccessories(
                                placedAccessories.map((p) => (p.uid === acc.uid ? { ...p, pos_mm: pos } : p))
                              );
                            }}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 5. Kiểm tra chế tạo (DFM) */}
          {dfmReport && (
            <div className="section-card">
              <div className="section-header">
                <div className="section-title">
                  {dfmReport.overall === "PASS" ? (
                    <CheckCircle2 size={13} color="#22c55e" />
                  ) : (
                    <AlertTriangle size={13} color={dfmReport.overall === "FAIL" ? "#ef4444" : "#eab308"} />
                  )}
                  Kiểm tra chế tạo (DFM)
                </div>
                <span
                  className={`badge ${
                    dfmReport.overall === "PASS"
                      ? "badge-ok"
                      : dfmReport.overall === "WARN"
                      ? "badge-warn"
                      : "badge-err"
                  }`}
                >
                  {DFM_STATUS_VI[dfmReport.overall] ?? dfmReport.overall}
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {dfmReport.checks.map((chk) => (
                  <div
                    key={chk.rule}
                    style={{
                      fontSize: 11,
                      padding: "5px 7px",
                      borderRadius: 5,
                      background: "#0d121a",
                      borderLeft: `3px solid ${
                        chk.status === "PASS" ? "#22c55e" : chk.status === "WARN" ? "#eab308" : "#ef4444"
                      }`,
                    }}
                  >
                    <div style={{ fontWeight: 600, color: "#eef2f6" }}>
                      [{DFM_STATUS_VI[chk.status] ?? chk.status}] {chk.rule}
                    </div>
                    <div style={{ color: "#94a3b8", marginTop: 2 }}>{chk.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5.5. Phân tích Bền 3D FEM thật (Gmsh + SciPy sparse) */}
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <Sparkles size={13} /> Phân tích Bền 3D FEM (Gmsh + SciPy)
              </div>
              <button
                className="tool-btn"
                style={{ fontSize: 10.5 }}
                onClick={() => setShowFemPanel((v) => !v)}
              >
                {showFemPanel ? "Thu gọn" : "Mở rộng"}
              </button>
            </div>
            {showFemPanel && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div className="btn-row">
                  <label className="field-label" style={{ flex: 1 }}>
                    <span>Lực tác dụng (N)</span>
                    <input
                      type="number"
                      className="input"
                      step={5}
                      value={femForceN}
                      onChange={(e) => setFemForceN(Number(e.target.value) || 0)}
                    />
                  </label>
                  <label className="field-label" style={{ flex: 1 }}>
                    <span>Nguồn nhiệt (W)</span>
                    <input
                      type="number"
                      className="input"
                      step={0.5}
                      min={0}
                      value={femHeatW}
                      onChange={(e) => setFemHeatW(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </label>
                </div>
                <div className="btn-row">
                  <button
                    className="btn"
                    style={{ flex: 1, fontSize: 10, padding: "3px 5px" }}
                    disabled={selectedFace === null}
                    onClick={() => setFixedFaceId(selectedFace)}
                    title="Gán mặt đang chọn trên 3D làm mặt ngàm cố định"
                  >
                    Ngàm: {fixedFaceId !== null ? `#${fixedFaceId}` : "Tự động"}
                  </button>
                  <button
                    className="btn"
                    style={{ flex: 1, fontSize: 10, padding: "3px 5px" }}
                    disabled={selectedFace === null}
                    onClick={() => setLoadFaceId(selectedFace)}
                    title="Gán mặt đang chọn trên 3D làm mặt đặt lực"
                  >
                    Lực: {loadFaceId !== null ? `#${loadFaceId}` : "Tự động"}
                  </button>
                  {(fixedFaceId !== null || loadFaceId !== null) && (
                    <button
                      className="tool-btn"
                      style={{ padding: "2px 5px" }}
                      title="Đặt lại điều kiện biên tự động"
                      onClick={() => {
                        setFixedFaceId(null);
                        setLoadFaceId(null);
                      }}
                    >
                      <RotateCcw size={10} />
                    </button>
                  )}
                </div>
                <button
                  className="btn btn-primary"
                  disabled={isEmpty3D || femBusy}
                  onClick={runReal3DFem}
                >
                  <RefreshCw size={12} /> {femBusy ? "Đang chia lưới & giải FEM 3D..." : "Chạy FEM 3D thật"}
                </button>
                {femResult && (
                  <div className="segmented" style={{ width: "100%" }}>
                    <button
                      className={`seg-btn ${femHeatmapMode === "none" ? "active" : ""}`}
                      style={{ flex: 1, justifyContent: "center", fontSize: 10 }}
                      onClick={() => {
                        setFemHeatmapMode("none");
                        setDeformScale(0);
                        setDeformAnimate(false);
                      }}
                    >
                      Màu gốc
                    </button>
                    <button
                      className={`seg-btn ${femHeatmapMode === "stress" ? "active" : ""}`}
                      style={{ flex: 1, justifyContent: "center", fontSize: 10 }}
                      onClick={() => setFemHeatmapMode("stress")}
                    >
                      Ứng suất
                    </button>
                    <button
                      className={`seg-btn ${femHeatmapMode === "thermal" ? "active" : ""}`}
                      style={{ flex: 1, justifyContent: "center", fontSize: 10 }}
                      onClick={() => setFemHeatmapMode("thermal")}
                    >
                      Nhiệt độ
                    </button>
                  </div>
                )}
                {femError && (
                  <div style={{ fontSize: 10.5, color: "#fca5a5", background: "rgba(127,29,29,0.35)", padding: "5px 7px", borderRadius: 5 }}>
                    {femError}
                  </div>
                )}
                {femResult && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 10.5 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ color: "#7dd3fc", fontFamily: "monospace", fontSize: 10 }}>
                        {femResult.solver_backend}
                      </span>
                      <span
                        className={`badge ${
                          femResult.structural.status === "SAFE"
                            ? "badge-ok"
                            : femResult.structural.status === "WARNING"
                            ? "badge-warn"
                            : "badge-err"
                        }`}
                      >
                        {femResult.structural.status}
                      </span>
                    </div>
                    <div className="spec-grid">
                      <div className="spec-chip">
                        <div className="spec-k">Von Mises Đỉnh</div>
                        <div className="spec-v">{femResult.structural.peak_von_mises_mpa.toFixed(2)} MPa</div>
                      </div>
                      <div className="spec-chip">
                        <div className="spec-k">Hệ số An toàn (SF)</div>
                        <div
                          className="spec-v"
                          style={{
                            color:
                              femResult.structural.safety_factor < 1.0
                                ? "#fca5a5"
                                : femResult.structural.safety_factor < 1.8
                                ? "#fde047"
                                : "#86efac",
                          }}
                        >
                          {femResult.structural.safety_factor.toFixed(2)}x
                        </div>
                      </div>
                      <div className="spec-chip">
                        <div className="spec-k">Chuyển vị tối đa</div>
                        <div className="spec-v">{femResult.structural.max_deflection_mm.toFixed(4)} mm</div>
                      </div>
                      <div className="spec-chip">
                        <div className="spec-k">Nhiệt độ đỉnh</div>
                        <div className="spec-v">{femResult.thermal.max_temp_c.toFixed(1)} °C</div>
                      </div>
                    </div>
                    {femResult.fem_mesh_stats && (
                      <div style={{ fontSize: 10, color: "#94a3b8" }}>
                        <span style={{ color: "#38bdf8", fontWeight: 600 }}>
                          {femResult.fem_mesh_stats.element_type ?? "C3D10"}
                        </span>
                        {" • "}
                        {femResult.fem_mesh_stats.constitutive_model === "orthotropic_3d"
                          ? "Trực hướng 3D"
                          : "Đẳng hướng"}
                        {" | "}
                        {femResult.fem_mesh_stats.node_count} nút | {femResult.fem_mesh_stats.tet_count} tứ diện |{" "}
                        {femResult.fem_mesh_stats.solve_time_ms.toFixed(0)} ms
                        {femResult.fem_mesh_stats.bc_mode ? ` | BC: ${femResult.fem_mesh_stats.bc_mode}` : ""}
                      </div>
                    )}
                    {femResult.heatmaps.displacement_mm && femResult.heatmaps.displacement_mm.length > 0 && (
                      <div
                        style={{
                          marginTop: 2,
                          padding: "5px 6px",
                          borderRadius: 5,
                          background: "#0b111b",
                          border: "1px solid #263143",
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 10 }}>
                          <span style={{ color: "#cbd5e1", fontWeight: 600 }}>Biến dạng 3D (Deformed)</span>
                          <span style={{ color: "#7dd3fc", fontFamily: "monospace" }}>
                            {deformScale > 0 ? `${deformScale}x` : "Gốc"}
                          </span>
                        </div>
                        <div style={{ display: "flex", gap: 3 }}>
                          {[0, 5, 15, 30].map((sc) => (
                            <button
                              key={sc}
                              className={`tool-btn ${deformScale === sc ? "active" : ""}`}
                              style={{ flex: 1, justifyContent: "center", fontSize: 9.5, padding: "2px 4px", border: "1px solid #263143" }}
                              onClick={() => {
                                setDeformScale(sc);
                                if (sc > 0 && femHeatmapMode === "none") setFemHeatmapMode("stress");
                                if (sc === 0) setDeformAnimate(false);
                              }}
                            >
                              {sc === 0 ? "0x" : `${sc}x`}
                            </button>
                          ))}
                          <button
                            className={`tool-btn ${deformAnimate ? "active" : ""}`}
                            style={{ fontSize: 9.5, padding: "2px 6px", border: "1px solid #263143" }}
                            disabled={deformScale === 0}
                            onClick={() => setDeformAnimate((v) => !v)}
                            title="Hoạt hình dao động biến dạng"
                          >
                            {deformAnimate ? "Dừng nhịp" : "Chạy nhịp"}
                          </button>
                        </div>
                      </div>
                    )}
                    {femResult.orientation_advisor && (
                      <div style={{ marginTop: 2, padding: "4px 6px", borderRadius: 5, background: "#0b111b", border: "1px solid #263143", fontSize: 10 }}>
                        <div style={{ color: "#7dd3fc", fontWeight: 600, marginBottom: 2 }}>
                          Gợi ý hướng in: {femResult.orientation_advisor.recommended} (Bền mỏi: {femResult.fatigue.status})
                        </div>
                        <div style={{ display: "flex", gap: 6, color: "#cbd5e1" }}>
                          {femResult.orientation_advisor.evaluations.map((ev) => (
                            <span key={ev.orientation}>
                              <b>{ev.orientation}</b>: {ev.safety_factor.toFixed(2)}x
                            </span>
                          ))}
                        </div>
                        <div style={{ color: "#94a3b8", marginTop: 2 }}>
                          Chu kỳ mỏi ước tính: {Math.round(femResult.fatigue.estimated_cycles).toLocaleString()} (Ngưỡng {femResult.fatigue.fatigue_limit_mpa.toFixed(1)} MPa)
                        </div>
                      </div>
                    )}
                    {(() => {
                      const recOrient = femResult.orientation_advisor?.recommended;
                      const canFixOrient = Boolean(recOrient && recOrient !== activePart.orientation);
                      const primaryBoss = features.find((f) => f.type === "extrude_boss") ?? null;
                      const canThicken = Boolean(femResult.structural.safety_factor < 1.5 && primaryBoss);
                      if (!canFixOrient && !canThicken) return null;
                      return (
                        <div
                          style={{
                            marginTop: 2,
                            padding: "5px 6px",
                            borderRadius: 5,
                            background: "rgba(14, 116, 144, 0.14)",
                            border: "1px solid rgba(56, 189, 248, 0.4)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                          }}
                        >
                          <div style={{ fontSize: 10, fontWeight: 700, color: "#7dd3fc" }}>
                            Đề xuất Sửa tự động thông minh
                          </div>
                          {canFixOrient && recOrient && (
                            <button
                              className="btn btn-primary"
                              style={{ fontSize: 10, padding: "4px 6px" }}
                              onClick={() => {
                                onPatchActivePart({ orientation: recOrient as CadPartDocument["orientation"] });
                                onStatus(`Đã áp dụng hướng in tối ưu ${recOrient} theo kết quả FEM 3D.`);
                              }}
                            >
                              Áp dụng hướng in tối ưu ({recOrient})
                            </button>
                          )}
                          {canThicken && primaryBoss && (
                            <button
                              className="btn"
                              style={{ fontSize: 10, padding: "4px 6px", borderColor: "#f59e0b", color: "#fde68a" }}
                              onClick={() => {
                                const curH = Number(primaryBoss.height_mm ?? 6);
                                const nextH = Math.min(200, Math.round(curH * 1.25 * 2) / 2);
                                patchFeature(primaryBoss.id, { height_mm: nextH });
                                onStatus(`Đã tăng độ dày "${primaryBoss.name}" từ ${curH.toFixed(1)} mm lên ${nextH.toFixed(1)} mm để tăng SF.`);
                              }}
                            >
                              Tự tăng độ dày +25% ({Number(primaryBoss.height_mm ?? 6).toFixed(1)} -&gt;{" "}
                              {Math.min(200, Math.round(Number(primaryBoss.height_mm ?? 6) * 1.25 * 2) / 2).toFixed(1)} mm)
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 5.6. Dự toán In 3D (Slicer CLI / Analytical Estimator) */}
          <div className="section-card">
            <div className="section-header">
              <div className="section-title">
                <Layers size={13} /> Dự toán In 3D (Slicer)
              </div>
              <button
                className="tool-btn"
                style={{ fontSize: 10.5 }}
                onClick={() => setShowSlicerPanel((v) => !v)}
              >
                {showSlicerPanel ? "Thu gọn" : "Mở rộng"}
              </button>
            </div>
            {showSlicerPanel && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div className="btn-row">
                  <label className="field-label" style={{ flex: 1 }}>
                    <span>Lớp in (mm)</span>
                    <select
                      className="select"
                      value={slicerLayerMm}
                      onChange={(e) => setSlicerLayerMm(Number(e.target.value))}
                    >
                      <option value={0.12}>0.12 (Mịn)</option>
                      <option value={0.2}>0.20 (Chuẩn)</option>
                      <option value={0.28}>0.28 (Nhanh)</option>
                    </select>
                  </label>
                  <label className="field-label" style={{ width: 82 }}>
                    <span>Số tường</span>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      className="input"
                      value={slicerWalls}
                      onChange={(e) => setSlicerWalls(Math.max(1, Math.min(8, Number(e.target.value) || 3)))}
                    />
                  </label>
                </div>
                <button
                  className="btn btn-primary"
                  disabled={isEmpty3D || !physics || slicerBusy}
                  onClick={runSlicerEstimate}
                >
                  <RefreshCw size={12} /> {slicerBusy ? "Đang tính..." : "Ước tính Thời gian & Nhựa"}
                </button>
                {slicerRes && (
                  <div className="spec-grid">
                    <div className="spec-chip">
                      <div className="spec-k">Khối lượng nhựa</div>
                      <div className="spec-v">{slicerRes.filament_mass_g.toFixed(1)} g</div>
                    </div>
                    <div className="spec-chip">
                      <div className="spec-k">Thời gian in</div>
                      <div className="spec-v">{slicerRes.estimated_print_time_min.toFixed(0)} phút</div>
                    </div>
                    <div className="spec-chip">
                      <div className="spec-k">Dây nhựa / Lớp</div>
                      <div className="spec-v">{slicerRes.filament_length_m.toFixed(1)} m / {slicerRes.layer_count}</div>
                    </div>
                    <div className="spec-chip">
                      <div className="spec-k">Chi phí ước tính</div>
                      <div className="spec-v">${slicerRes.estimated_cost_usd.toFixed(2)}</div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 6. Xuất file sản xuất */}
          <div className="section-card">
            <div className="section-title">
              <Download size={13} /> Xuất file chế tạo ({activePart.name})
            </div>
            <div className="btn-row">
              <button className="btn" style={{ flex: 1 }} disabled={isEmpty3D} onClick={() => onExport("stl")}>STL</button>
              <button className="btn" style={{ flex: 1 }} disabled={isEmpty3D} onClick={() => onExport("3mf")}>3MF</button>
              <button className="btn" style={{ flex: 1 }} disabled={isEmpty3D} onClick={() => onExport("dxf")}>DXF</button>
              <button className="btn btn-primary" style={{ flex: 1 }} disabled={isEmpty3D} onClick={() => onExport("step")}>STEP</button>
            </div>
          </div>
        </aside>

        {/* Viewport 3D SolidWorks */}
        <main className="viewport-pane">
          {(engineError || featureIssues.length > 0) && (
            <div
              style={{
                position: "absolute",
                top: 12,
                left: 12,
                zIndex: 20,
                maxWidth: 460,
                background: engineError ? "rgba(127, 29, 29, 0.94)" : "rgba(113, 63, 18, 0.94)",
                border: `1px solid ${engineError ? "#ef4444" : "#eab308"}`,
                borderRadius: 8,
                padding: "9px 12px",
                fontSize: 11.5,
                color: "#fef2f2",
                backdropFilter: "blur(8px)",
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: 3 }}>
                {engineError ? "Lỗi kết nối bộ giải CAD 3D" : "Thông báo dựng khối 3D"}
              </div>
              {engineError && <div style={{ lineHeight: 1.45 }}>{engineError}</div>}
              {!engineError &&
                featureIssues.map((iss) => (
                  <div key={iss.id} style={{ lineHeight: 1.4 }}>
                    [{iss.status}] {iss.message}
                  </div>
                ))}
            </div>
          )}

          {isEmpty3D && !engineError && (
            <div
              style={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                zIndex: 15,
                background: "rgba(17, 22, 31, 0.9)",
                border: "1px solid #222a36",
                borderRadius: 10,
                padding: "16px 20px",
                textAlign: "center",
                maxWidth: 360,
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 13.5, color: "#eef2f6", marginBottom: 6 }}>
                Chi tiết "{activePart.name}" chưa có khối 3D
              </div>
              <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 12 }}>
                Vẽ biên dạng ở Tab 1 rồi bấm <b>Đùn khối</b>, hoặc tạo trực tiếp vỏ cong hữu cơ bằng <b>Vỏ cong (Loft)</b> / <b>Quét cong (Sweep)</b> ngay tại Tab 2.
              </div>
              <div className="btn-row" style={{ justifyContent: "center" }}>
                <button className="btn btn-primary" onClick={createCurvedShellStarter}>
                  <Sparkles size={13} /> Tạo Vỏ cong Robot mẫu (Loft + Shell)
                </button>
                <button className="btn" onClick={onBackTo2D}>
                  Mở Tab 1 — Bản vẽ 2D
                </button>
              </div>
            </div>
          )}

          {/* Contextual SolidWorks Selected-Edge Action Pill (Edge Picking for Fillet/Chamfer) */}
          {edgePickEnabled && !isEmpty3D && (
            <div
              style={{
                position: "absolute",
                top: 12,
                left: "50%",
                transform: "translateX(-50%)",
                zIndex: 23,
                background: "rgba(15, 21, 32, 0.96)",
                border: "1px solid #facc15",
                borderRadius: 8,
                padding: "6px 10px",
                backdropFilter: "blur(8px)",
                display: "flex",
                alignItems: "center",
                gap: 7,
                fontSize: 11,
                boxShadow: "0 8px 24px rgba(0, 0, 0, 0.45)",
              }}
            >
              <span style={{ color: "#facc15", fontWeight: 700 }}>
                {selectedEdgeIds.length > 0
                  ? `Đã chọn ${selectedEdgeIds.length} cạnh 3D`
                  : "Chế độ Chọn cạnh: Nhấp lên cạnh vàng/xanh trên khối 3D"}
              </span>
              {selectedEdgeIds.length > 0 && (
                <>
                  <button
                    className="btn btn-primary"
                    style={{ padding: "3px 9px", fontSize: 11 }}
                    onClick={() => {
                      const id = `f_fil_${Math.random().toString(36).slice(2, 6)}`;
                      const feat: CadFeature = {
                        id,
                        name: `Bo tròn ${selectedEdgeIds.length} cạnh (R2)`,
                        type: "fillet",
                        radius_mm: 2.0,
                        edges: "selected",
                        edge_ids: [...selectedEdgeIds],
                      };
                      updateFeatures([...features, feat]);
                      setSelectedFeatureId(id);
                      setSelectedEdgeIds([]);
                      setEdgePickEnabled(false);
                      onStatus(`Đã bo tròn R2.0 mm cho ${feat.edge_ids?.length ?? 0} cạnh đã chọn`);
                    }}
                  >
                    Bo tròn cạnh chọn (R2)
                  </button>
                  <button
                    className="btn"
                    style={{ padding: "3px 8px", fontSize: 11 }}
                    onClick={() => {
                      const id = `f_ch_${Math.random().toString(36).slice(2, 6)}`;
                      const feat: CadFeature = {
                        id,
                        name: `Vát mép ${selectedEdgeIds.length} cạnh (1mm)`,
                        type: "chamfer",
                        distance_mm: 1.0,
                        edges: "selected",
                        edge_ids: [...selectedEdgeIds],
                      };
                      updateFeatures([...features, feat]);
                      setSelectedFeatureId(id);
                      setSelectedEdgeIds([]);
                      setEdgePickEnabled(false);
                      onStatus(`Đã vát mép 1.0 mm cho ${feat.edge_ids?.length ?? 0} cạnh đã chọn`);
                    }}
                  >
                    Vát mép cạnh chọn (1mm)
                  </button>
                  <button
                    className="tool-btn"
                    style={{ padding: "2px 6px", fontSize: 10.5 }}
                    onClick={() => setSelectedEdgeIds([])}
                  >
                    Bỏ chọn
                  </button>
                </>
              )}
              <button
                className="tool-btn"
                style={{ padding: "2px 4px" }}
                onClick={() => setEdgePickEnabled(false)}
              >
                <X size={11} />
              </button>
            </div>
          )}

          {/* Contextual SolidWorks Selected-Face Action Pill (Click any face -> Sketch & Extrude right on it!) */}
          {selectedFaceMeta && !showFaceSketchPanel && !caliperEnabled && !drillClickActive && !edgePickEnabled && !isEmpty3D && (
            <div
              style={{
                position: "absolute",
                top: 12,
                left: "50%",
                transform: "translateX(-50%)",
                zIndex: 22,
                background: "rgba(15, 21, 32, 0.94)",
                border: "1px solid rgba(56, 189, 248, 0.65)",
                borderRadius: 8,
                padding: "6px 10px",
                backdropFilter: "blur(8px)",
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 11,
                boxShadow: "0 8px 24px rgba(0, 0, 0, 0.4)",
              }}
            >
              <span style={{ color: "#38bdf8", fontWeight: 700 }}>
                Mặt #{selectedFaceMeta.face_id} ({selectedFaceMeta.is_planar ? "Phẳng" : "Cong"} • {selectedFaceMeta.area_mm2.toFixed(0)} mm²)
              </span>
              {onStartFreeformFaceSketch && (
                <button
                  className="btn btn-primary"
                  style={{ padding: "3px 9px", fontSize: 11 }}
                  onClick={() =>
                    onStartFreeformFaceSketch({
                      faceId: selectedFaceMeta.face_id,
                      label: `Mặt #${selectedFaceMeta.face_id}`,
                      origin: selectedFaceMeta.cad_center_mm ?? selectedFaceMeta.center_mm,
                      normal: selectedFaceMeta.cad_normal ?? selectedFaceMeta.normal,
                    })
                  }
                >
                  <PenTool size={11} /> Vẽ tự do 2D trên mặt này
                </button>
              )}
              <button
                className="btn"
                style={{ padding: "3px 9px", fontSize: 11 }}
                onClick={() => {
                  setFpSource("selected_face");
                  setFpOffsetMm(0);
                  setFpFlipNormal(false);
                  setFpOp("boss");
                  setShowFaceSketchPanel(true);
                }}
              >
                <Box size={11} /> Đùn nhanh
              </button>
              <button
                className="btn"
                style={{ padding: "3px 8px", fontSize: 11 }}
                onClick={() => {
                  setFpSource("selected_face");
                  setFpOffsetMm(0);
                  setFpFlipNormal(false);
                  setFpOp("cut");
                  setShowFaceSketchPanel(true);
                }}
              >
                <Scissors size={11} /> Khoét cắt
              </button>
              <button className="tool-btn" style={{ padding: "2px 4px" }} onClick={() => setSelectedFace(null)}>
                <X size={11} />
              </button>
            </div>
          )}

          {/* SolidWorks Floating Panel: Sketch on Face / Offset Datum Plane & Extrude Boss / Cut */}
          {showFaceSketchPanel && (
            <div
              style={{
                position: "absolute",
                top: 12,
                left: showSectionPanel ? 296 : 12,
                zIndex: 25,
                width: 292,
                background: "rgba(15, 21, 32, 0.96)",
                border: "1px solid rgba(56, 189, 248, 0.65)",
                borderRadius: 8,
                padding: "10px 12px",
                backdropFilter: "blur(8px)",
                display: "flex",
                flexDirection: "column",
                gap: 8,
                fontSize: 11.5,
                boxShadow: "0 12px 28px rgba(0, 0, 0, 0.5)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontWeight: 700, color: "#38bdf8", display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <PenTool size={13} /> Vẽ trên mặt phẳng 3D (Work Plane)
                </span>
                <button className="tool-btn" style={{ padding: "2px 4px" }} onClick={() => setShowFaceSketchPanel(false)}>
                  <X size={12} />
                </button>
              </div>

              {activePart.useImportedMesh && (
                <div style={{ padding: "5px 7px", borderRadius: 5, background: "rgba(245, 158, 11, 0.14)", border: "1px solid rgba(245, 158, 11, 0.4)", fontSize: 10.5, color: "#fde68a" }}>
                  Chi tiết đang là khối STL gốc (không tách Face ID). Khi bấm tạo khối, hệ thống sẽ chuyển sang dựng B-Rep OpenCascade.
                </div>
              )}

              <div className="btn-row">
                <label className="field-label" style={{ flex: 1.4 }}>
                  <span>Chọn mặt chuẩn (Datum Plane)</span>
                  <select
                    className="select"
                    value={fpSource === "selected_face" && !selectedFaceMeta ? "XY" : fpSource}
                    onChange={(e) => setFpSource(e.target.value as typeof fpSource)}
                  >
                    {selectedFaceMeta && (
                      <option value="selected_face">Mặt đang chọn #{selectedFaceMeta.face_id}</option>
                    )}
                    <option value="XY">Mặt chuẩn Đáy XY</option>
                    <option value="XZ">Mặt chuẩn Trước XZ</option>
                    <option value="YZ">Mặt chuẩn Phải YZ</option>
                  </select>
                </label>
                <label className="field-label" style={{ width: 82 }}>
                  <span>Offset (mm)</span>
                  <input
                    type="number"
                    step={1}
                    className="input"
                    value={fpOffsetMm}
                    onChange={(e) => setFpOffsetMm(Number(e.target.value))}
                  />
                </label>
              </div>

              <div className="segmented" style={{ width: "100%" }}>
                <button
                  className={`seg-btn ${fpOp === "boss" ? "active" : ""}`}
                  style={{ flex: 1, justifyContent: "center", fontSize: 11 }}
                  onClick={() => setFpOp("boss")}
                >
                  <Box size={11} /> Đùn thêm khối
                </button>
                <button
                  className={`seg-btn ${fpOp === "cut" ? "active" : ""}`}
                  style={{ flex: 1, justifyContent: "center", fontSize: 11 }}
                  onClick={() => setFpOp("cut")}
                >
                  <Scissors size={11} /> Khoét cắt sâu
                </button>
              </div>

              <label className="field-label">
                <span>Biên dạng vẽ trên mặt phẳng xanh</span>
                <select
                  className="select"
                  value={fpShape}
                  onChange={(e) => setFpShape(e.target.value as typeof fpShape)}
                >
                  <option value="rect">Chữ nhật bo góc</option>
                  <option value="circle">Hình tròn</option>
                  <option value="ellipse">Hình Elip cong</option>
                  <option value="slot">Rãnh trượt (Slot)</option>
                  <option value="existing_sketch">Dùng Phác thảo 2D đã vẽ ở Tab 1</option>
                </select>
              </label>

              {fpShape === "existing_sketch" ? (
                <label className="field-label">
                  <span>Chọn bản phác thảo Tab 1</span>
                  <select
                    className="select"
                    value={fpExistingSketchId}
                    onChange={(e) => setFpExistingSketchId(e.target.value)}
                  >
                    {sketches.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.entities.length})</option>
                    ))}
                  </select>
                </label>
              ) : (
                <>
                  <div className="btn-row">
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Dịch tâm U (mm)</span>
                      <input type="number" step={1} className="input" value={fpU} onChange={(e) => setFpU(Number(e.target.value))} />
                    </label>
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Dịch tâm V (mm)</span>
                      <input type="number" step={1} className="input" value={fpV} onChange={(e) => setFpV(Number(e.target.value))} />
                    </label>
                  </div>
                  <div className="btn-row">
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>{fpShape === "circle" ? "Đường kính D" : "Dài / Trục U"}</span>
                      <input type="number" step={1} className="input" value={fpW} onChange={(e) => setFpW(Math.max(2, Number(e.target.value)))} />
                    </label>
                    {fpShape !== "circle" && (
                      <label className="field-label" style={{ flex: 1 }}>
                        <span>Rộng / Trục V</span>
                        <input type="number" step={1} className="input" value={fpH} onChange={(e) => setFpH(Math.max(2, Number(e.target.value)))} />
                      </label>
                    )}
                    {fpShape === "rect" && (
                      <label className="field-label" style={{ width: 64 }}>
                        <span>Bo R</span>
                        <input type="number" step={0.5} className="input" value={fpCornerR} onChange={(e) => setFpCornerR(Math.max(0, Number(e.target.value)))} />
                      </label>
                    )}
                  </div>
                </>
              )}

              <div className="btn-row">
                <label className="field-label" style={{ flex: 1 }}>
                  <span>{fpOp === "boss" ? "Kéo dày ra (mm)" : "Chiều sâu cắt (mm)"}</span>
                  <input
                    type="number"
                    step={1}
                    disabled={fpOp === "cut" && fpThroughAll}
                    className="input"
                    value={fpExtrudeH}
                    onChange={(e) => setFpExtrudeH(Math.max(0.5, Number(e.target.value)))}
                  />
                </label>
                {fpOp === "boss" ? (
                  <label className="field-label" style={{ width: 84 }}>
                    <span>Góc côn (°)</span>
                    <input
                      type="number"
                      min={-30}
                      max={30}
                      step={1}
                      className="input"
                      value={fpDraftDeg}
                      onChange={(e) => setFpDraftDeg(Math.max(-35, Math.min(35, Number(e.target.value))))}
                    />
                  </label>
                ) : (
                  <label className="check-row" style={{ alignSelf: "flex-end", paddingBottom: 4, fontSize: 10.5 }}>
                    <input type="checkbox" checked={fpThroughAll} onChange={(e) => setFpThroughAll(e.target.checked)} />
                    Xuyên suốt
                  </label>
                )}
              </div>

              <div className="btn-row">
                <button
                  className="btn"
                  style={{ fontSize: 10.5 }}
                  onClick={() => setFpFlipNormal((v) => !v)}
                  title="Đảo hướng mũi tên vàng của mặt phẳng chuẩn"
                >
                  Đảo chiều
                </button>
                {onStartFreeformFaceSketch && activePlaneFrames && (
                  <button
                    className="btn"
                    style={{ fontSize: 10.5, borderColor: "#38bdf8", color: "#7dd3fc" }}
                    onClick={() => {
                      const label =
                        fpSource === "selected_face" && selectedFace !== null
                          ? `Mặt #${selectedFace}`
                          : `${fpSource}${fpOffsetMm !== 0 ? ` (${fpOffsetMm > 0 ? "+" : ""}${fpOffsetMm}mm)` : ""}`;
                      setShowFaceSketchPanel(false);
                      onStartFreeformFaceSketch({
                        faceId: fpSource === "selected_face" ? selectedFace : null,
                        label,
                        origin: activePlaneFrames.cad.origin,
                        normal: activePlaneFrames.cad.normal,
                      });
                    }}
                    title="Mở AutoCAD 2D để vẽ biên dạng bất kỳ (Spline, Đa giác, Lỗ ISO...) rồi đùn đúng lên mặt phẳng này"
                  >
                    <PenTool size={11} /> Vẽ tự do
                  </button>
                )}
                <button className="btn btn-primary" style={{ flex: 1, fontSize: 11 }} onClick={handleApplyFaceSketchFeature}>
                  <Plus size={12} /> {fpOp === "boss" ? "Đùn ngay" : "Cắt ngay"}
                </button>
              </div>
            </div>
          )}

          {showSectionPanel && (
            <div
              style={{
                position: "absolute",
                top: 12,
                left: 12,
                zIndex: 24,
                width: 274,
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
                  <Scissors size={13} /> Mặt cắt SolidWorks 3D
                </span>
                <button className="tool-btn" style={{ padding: "2px 4px" }} onClick={() => setShowSectionPanel(false)}>
                  <X size={12} />
                </button>
              </div>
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
                  <div className="btn-row">
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: 10, padding: "3px 5px" }}
                      onClick={() => setSectionConfig((p) => ({ ...p, mode: "oblique", azimuthDeg: 45, tiltDeg: 0, offset: 0 }))}
                    >
                      Chéo 45°
                    </button>
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: 10, padding: "3px 5px" }}
                      onClick={() => setSectionConfig((p) => ({ ...p, mode: "oblique", azimuthDeg: 35, tiltDeg: 28, offset: 0 }))}
                    >
                      Bổ xiên 3D
                    </button>
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: 10, padding: "3px 5px" }}
                      onClick={() => setSectionConfig((p) => ({ ...p, flip: !p.flip }))}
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
                      min={-Math.round(focusSize * 0.8)}
                      max={Math.round(focusSize * 0.8)}
                      step={1}
                      value={sectionConfig.offset}
                      onChange={(e) => setSectionConfig((p) => ({ ...p, offset: Number(e.target.value) }))}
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
                        min={-Math.round(focusSize * 0.8)}
                        max={Math.round(focusSize * 0.8)}
                        step={1}
                        value={sectionConfig.offsetB}
                        onChange={(e) => setSectionConfig((p) => ({ ...p, offsetB: Number(e.target.value) }))}
                      />
                    </label>
                  )}
                  {sectionConfig.mode === "oblique" && (
                    <>
                      <label className="field-label">
                        <span className="field-row">
                          <span>Góc xoay ngang</span>
                          <span className="num-val">{sectionConfig.azimuthDeg}°</span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          step={5}
                          value={sectionConfig.azimuthDeg}
                          onChange={(e) => setSectionConfig((p) => ({ ...p, azimuthDeg: Number(e.target.value) }))}
                        />
                      </label>
                      <label className="field-label">
                        <span className="field-row">
                          <span>Góc nghiêng đứng</span>
                          <span className="num-val">{sectionConfig.tiltDeg}°</span>
                        </span>
                        <input
                          type="range"
                          min={-75}
                          max={75}
                          step={5}
                          value={sectionConfig.tiltDeg}
                          onChange={(e) => setSectionConfig((p) => ({ ...p, tiltDeg: Number(e.target.value) }))}
                        />
                      </label>
                    </>
                  )}
                  <label className="check-row" style={{ fontSize: 11 }}>
                    <input
                      type="checkbox"
                      checked={sectionConfig.showPlane}
                      onChange={(e) => setSectionConfig((p) => ({ ...p, showPlane: e.target.checked }))}
                    />
                    Hiện khung mặt phẳng cắt trong suốt
                  </label>
                  <div className="btn-row" style={{ paddingTop: 4, borderTop: "1px solid #222a36" }}>
                    <button className="btn" style={{ flex: 1, fontSize: 10.5 }} onClick={resetSectionParamsOnly}>
                      <RotateCcw size={11} /> Reset góc
                    </button>
                    <button
                      className="btn"
                      style={{ flex: 1.15, fontSize: 10.5, borderColor: "#f59e0b", color: "#fcd34d" }}
                      onClick={resetSectionToDefault}
                    >
                      <RotateCcw size={11} /> Tắt & Về mặc định
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {drillClickActive && !engineError && !isEmpty3D && (
            <div className="overlay-card" style={{ borderColor: "#38bdf8", left: "50%", right: "auto", transform: "translateX(-50%)", top: 12 }}>
              <div style={{ fontWeight: 600, color: "#38bdf8", marginBottom: 2 }}>
                Chế độ Khoan lỗ trực tiếp (Hole Wizard)
              </div>
              <div style={{ fontSize: 11, color: "#cbd5e1" }}>
                Nhấp trực tiếp lên mặt khối 3D để đặt tâm lỗ <b>{selectedFeature?.thread_size ?? threadSize}</b> (nhấn <b>Esc</b> để thoát).
              </div>
            </div>
          )}

          {caliperEnabled && (
            <div className="overlay-card" style={{ left: "50%", right: "auto", transform: "translateX(-50%)", top: 12, borderColor: "#fb7185" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 4 }}>
                <span style={{ fontWeight: 600, color: "#fb7185" }}>Thước đo nhanh 3D</span>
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
                <div style={{ fontSize: 11, color: "#94a3b8" }}>
                  Nhấp chọn 2 điểm trên khối 3D để đo khoảng cách.
                </div>
              )}
            </div>
          )}

          {/* Bottom-left SolidWorks shortcut hint bar */}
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
            <b style={{ color: "#eef2f6" }}>1-7</b> ViewCube 3D | <b style={{ color: "#eef2f6" }}>F</b> Căn giữa |{" "}
            <b style={{ color: "#eef2f6" }}>Ctrl+Z/Y</b> Hoàn tác lệnh | <b style={{ color: "#eef2f6" }}>Esc</b> Thoát công cụ
          </div>

          <div className="hud-card">
            <div className="hud-title">
              {loadingCad ? "Đang dựng khối OpenCascade..." : `Thông số: ${activePart.name}`}
            </div>
            {physics ? (
              <div className="hud-grid">
                <div>
                  <div className="hud-item-k">Khối lượng</div>
                  <div className="hud-item-v">
                    {partMassG.toFixed(1)} g
                    {accessoriesMassG > 0 && (
                      <span style={{ fontSize: 10.5, color: "#94a3b8", fontWeight: 500 }}>
                        {" "}+ {accessoriesMassG.toFixed(1)} g phụ kiện
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="hud-item-k">Kích thước bao</div>
                  <div className="hud-item-v" style={{ fontSize: 11.5 }}>
                    {dims
                      ? `${formatUnit(dims[0], unit)} x ${formatUnit(dims[1], unit)} x ${formatUnit(dims[2], unit)}`
                      : "—"}
                  </div>
                </div>
                <div>
                  <div className="hud-item-k">Trọng tâm (mm)</div>
                  <div className="hud-item-v" style={{ fontSize: 11 }}>
                    [{physics.com_mm.map((v) => v.toFixed(1)).join(", ")}]
                  </div>
                </div>
                <div>
                  <div className="hud-item-k">Mặt đang chọn</div>
                  <div className="hud-item-v">
                    {selectedFace !== null ? `#${selectedFace}` : "Chưa chọn"}
                    {selectedFaceMeta && (
                      <span style={{ fontSize: 10.5, color: "#7dd3fc", fontWeight: 500 }}>
                        {" "}({selectedFaceMeta.area_mm2.toFixed(0)} mm2)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 11, color: "#94a3b8" }}>Chưa có khối 3D.</div>
            )}
          </div>

          {(() => {
            const numVerts = meshData ? Math.floor(meshData.vertices.length / 3) : 0;
            const rawVals =
              femHeatmapMode === "stress"
                ? femResult?.heatmaps.stress_mpa
                : femHeatmapMode === "thermal"
                ? femResult?.heatmaps.temperature_c
                : null;
            const validHeatmap = rawVals && rawVals.length === numVerts && numVerts > 0 ? rawVals : null;
            const activeHMode = validHeatmap ? femHeatmapMode : "none";
            let hMin = 0;
            let hMax = 0;
            if (validHeatmap) {
              hMin = Math.min(...validHeatmap);
              hMax = Math.max(...validHeatmap);
            }
            const hUnit = femHeatmapMode === "stress" ? "MPa" : "°C";
            return (
              <>
                {validHeatmap && femResult && (
                  <div
                    style={{
                      position: "absolute",
                      right: 14,
                      bottom: 14,
                      zIndex: 18,
                      width: 196,
                      padding: "8px 10px",
                      borderRadius: 7,
                      background: "rgba(15, 21, 32, 0.92)",
                      border: "1px solid #334155",
                      backdropFilter: "blur(6px)",
                      fontSize: 10,
                      color: "#e2e8f0",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600, marginBottom: 4 }}>
                      <span>{femHeatmapMode === "stress" ? "Von Mises (MPa)" : "Nhiệt độ (°C)"}</span>
                      <span style={{ color: "#7dd3fc", fontFamily: "monospace", fontSize: 9.5 }}>
                        {femResult.fem_mesh_stats?.bc_mode ?? "fem"}
                      </span>
                    </div>
                    <div
                      style={{
                        height: 8,
                        borderRadius: 4,
                        background: "linear-gradient(90deg, #1d4ed8, #06b6d4, #22c55e, #eab308, #ef4444)",
                      }}
                    />
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3, color: "#94a3b8" }}>
                      <span>{hMin.toFixed(femHeatmapMode === "stress" ? 2 : 1)} {hUnit}</span>
                      <span>{((hMin + hMax) / 2).toFixed(femHeatmapMode === "stress" ? 2 : 1)}</span>
                      <span>{hMax.toFixed(femHeatmapMode === "stress" ? 2 : 1)} {hUnit}</span>
                    </div>
                  </div>
                )}
                <CadViewport
                  mode="part"
                  meshData={meshData}
                  partColor={activePart.color}
                  assembly={null}
                  fasteners={[]}
                  placedAccessories={placedAccessories}
                  showFasteners={showAccessories}
                  displayStyle={displayStyle}
                  selectedFace={selectedFace}
                  onSelectFace={(fid) => {
                    setSelectedFace(fid);
                    if (showFaceSketchPanel) {
                      setFpSource("selected_face");
                      setFpOffsetMm(0);
                      setFpFlipNormal(false);
                    }
                  }}
                  edgePickEnabled={edgePickEnabled}
                  selectedEdgeIds={selectedEdgeIds}
                  onToggleEdge={(eid) => {
                    setSelectedEdgeIds((prev) =>
                      prev.includes(eid) ? prev.filter((x) => x !== eid) : [...prev, eid]
                    );
                  }}
                  onContextMenuFace={({ faceId, clientX, clientY }) => {
                    setCtxMenu({ faceId, x: clientX, y: clientY });
                  }}
                  heatmapMode={activeHMode}
                  heatmapValues={validHeatmap}
                  displacementValues={femResult?.heatmaps.displacement_mm ?? null}
                  deformScale={activeHMode !== "none" ? deformScale : 0}
                  deformAnimate={activeHMode !== "none" && deformAnimate}
                  sectionConfig={sectionConfig}
                  sectionAxis="off"
                  sectionOffset={0}
                  caliperEnabled={caliperEnabled}
                  caliper={caliper}
                  onCaliperPick={handleCaliperPick}
                  drillModeEnabled={drillClickActive}
                  onDrillPick={handleDrillPick3D}
                  cameraPreset={cameraPreset}
                  cameraPresetTick={cameraPresetTick}
                  onSelectCameraPreset={triggerCamera}
                  viewportTheme={viewportTheme}
                  showGrid={showGrid}
                  datumPlane={activeDatumPlane}
                  focusCenter={physics?.com_mm}
                  focusSize={focusSize}
                  showComAndSupport={false}
                />
              </>
            );
          })()}
        </main>
      </div>

      {ctxMenu && (() => {
        const meta = meshData?.face_metadata?.find((f) => f.face_id === ctxMenu.faceId);
        const mx = Math.min(window.innerWidth - 236, Math.max(8, ctxMenu.x));
        const my = Math.min(window.innerHeight - 250, Math.max(8, ctxMenu.y));
        return (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              left: mx,
              top: my,
              zIndex: 90,
              minWidth: 222,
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
            <div style={{ padding: "4px 8px", fontSize: 10.5, fontWeight: 700, color: "#38bdf8", borderBottom: "1px solid #1e293b", marginBottom: 2 }}>
              Mặt #{ctxMenu.faceId}{meta ? ` (${meta.is_planar ? "Phẳng" : "Cong"} • ${meta.area_mm2.toFixed(0)} mm²)` : ""}
            </div>
            {meta && onStartFreeformFaceSketch && (
              <button
                className="tool-btn"
                style={{ justifyContent: "flex-start" }}
                onClick={() => {
                  setCtxMenu(null);
                  onStartFreeformFaceSketch({
                    faceId: meta.face_id,
                    label: `Mặt #${meta.face_id}`,
                    origin: meta.cad_center_mm ?? meta.center_mm,
                    normal: meta.cad_normal ?? meta.normal,
                  });
                }}
              >
                <PenTool size={12} color="#38bdf8" /> Vẽ tự do 2D trên mặt #{ctxMenu.faceId}
              </button>
            )}
            <button
              className="tool-btn"
              style={{ justifyContent: "flex-start" }}
              onClick={() => {
                setSelectedFace(ctxMenu.faceId);
                setFpSource("selected_face");
                setFpOffsetMm(0);
                setFpFlipNormal(false);
                setFpOp("boss");
                setShowFaceSketchPanel(true);
                setCtxMenu(null);
              }}
            >
              <Box size={12} /> Đùn nhanh trên mặt #{ctxMenu.faceId}
            </button>
            <button
              className="tool-btn"
              style={{ justifyContent: "flex-start" }}
              onClick={() => {
                setSelectedFace(ctxMenu.faceId);
                setFpSource("selected_face");
                setFpOffsetMm(0);
                setFpFlipNormal(false);
                setFpOp("cut");
                setShowFaceSketchPanel(true);
                setCtxMenu(null);
              }}
            >
              <Scissors size={12} color="#fb7185" /> Khoét cắt mặt #{ctxMenu.faceId}
            </button>
            <button
              className="tool-btn"
              style={{ justifyContent: "flex-start" }}
              onClick={() => {
                setEdgePickEnabled(true);
                setCaliperEnabled(false);
                setDrillClickActive(false);
                setSelectedFace(null);
                setCtxMenu(null);
              }}
            >
              <Spline size={12} color="#facc15" /> Chuyển sang Chọn cạnh (Bo/Vát)
            </button>
            <button
              className="tool-btn"
              style={{ justifyContent: "flex-start" }}
              onClick={() => {
                setCaliperEnabled(true);
                setEdgePickEnabled(false);
                setDrillClickActive(false);
                setCaliper({ p1: null, p2: null });
                setCtxMenu(null);
              }}
            >
              <Ruler size={12} /> Bật Thước đo 3D
            </button>
            <button
              className="tool-btn"
              style={{ justifyContent: "flex-start" }}
              onClick={() => {
                triggerCamera("iso");
                setCtxMenu(null);
              }}
            >
              <Maximize2 size={12} /> Căn giữa khung nhìn
            </button>
          </div>
        );
      })()}

      {showMaterialModal && (
        <MaterialLibraryModal
          materials={materials}
          onClose={() => setShowMaterialModal(false)}
          onRefresh={onRefreshLibraries}
          onStatus={onStatus}
        />
      )}
      {showFastenerModal && (
        <FastenerLibraryModal
          items={libraryItems}
          onClose={() => setShowFastenerModal(false)}
          onRefresh={onRefreshLibraries}
          onStatus={onStatus}
        />
      )}
    </div>
  );
}
