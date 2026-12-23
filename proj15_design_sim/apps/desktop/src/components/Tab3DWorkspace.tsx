import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Box,
  CheckCircle2,
  Combine,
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
import type { LiveSketch3DState, LiveSketchTool } from "./CadSketch3DLayer";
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
  SketchTopologyData,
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

  // SolidWorks / Fusion 360 Native 3D Direct Sketching & Push/Pull Extrude
  const [showFaceSketchPanel, setShowFaceSketchPanel] = useState(false);
  const [liveSketch3D, setLiveSketch3D] = useState<LiveSketch3DState | null>(null);
  const [liveSketchFaceId, setLiveSketchFaceId] = useState<number | null>(null);
  const [liveSketchTopology, setLiveSketchTopology] = useState<SketchTopologyData | null>(null);
  const [sketchAlignTick, setSketchAlignTick] = useState<number>(0);
  const [liveBoolBusy, setLiveBoolBusy] = useState<boolean>(false);
  const [rollbackActiveCount, setRollbackActiveCount] = useState<number | null>(null);

  // Live OpenCascade planar topology for Direct 3D Face Sketcher
  useEffect(() => {
    if (!liveSketch3D || liveSketch3D.entities.length === 0) {
      setLiveSketchTopology(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/cad/sketch-topology`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entities: liveSketch3D.entities,
            material_id: activePart.materialId,
            process: activePart.process,
            apply_tolerance: activePart.applyTolerance,
            kerf_mm: activePart.kerfMm,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as SketchTopologyData;
        if (data?.ok) setLiveSketchTopology(data);
      } catch {
        // silent
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [liveSketch3D?.entities, activePart.materialId, activePart.process]);

  const handleTrim3DAtUv = async (uv: [number, number]) => {
    if (!liveSketch3D || liveSketch3D.entities.length === 0 || liveBoolBusy) return;
    setLiveBoolBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/cad/sketch-trim-segment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entities: liveSketch3D.entities,
          click_point: uv,
          tol_mm: 7.0,
          material_id: activePart.materialId,
          process: activePart.process,
          apply_tolerance: activePart.applyTolerance,
          kerf_mm: activePart.kerfMm,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.entities)) {
        setLiveSketch3D((prev) => (prev ? { ...prev, entities: data.entities as SketchEntity[] } : null));
        onStatus(`[SUCCESS] ${data.message}`);
      } else {
        onStatus(`[WARN] ${data?.message || data?.detail || "Không cắt được đoạn giao trong mặt 3D."}`);
      }
    } catch (err) {
      onStatus(`[ERROR] Lỗi Trim 3D: ${String(err)}`);
    } finally {
      setLiveBoolBusy(false);
    }
  };

  const handleConvertFaceEntities = async () => {
    if (!liveSketch3D || liveSketchFaceId === null || liveBoolBusy) return;
    setLiveBoolBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/cad/project-face`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sketches,
          features,
          face_id: liveSketchFaceId,
          origin: liveSketch3D.origin,
          normal: liveSketch3D.normal,
          material_id: activePart.materialId,
          process: activePart.process,
          apply_tolerance: activePart.applyTolerance,
          kerf_mm: activePart.kerfMm,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.entities)) {
        setLiveSketch3D((prev) =>
          prev ? { ...prev, entities: [...prev.entities, ...(data.entities as SketchEntity[])] } : null
        );
        onStatus(`[SUCCESS] ${data.message}`);
      } else {
        onStatus(`[WARN] ${data?.detail || data?.message || "Không chiếu được cạnh mặt 3D."}`);
      }
    } catch (err) {
      onStatus(`[ERROR] Lỗi Convert Entities: ${String(err)}`);
    } finally {
      setLiveBoolBusy(false);
    }
  };

  const applyRollbackToCount = (count: number | null) => {
    setRollbackActiveCount(count);
    const effCount = count === null ? features.length : count;
    const next = features.map((f, idx) => ({ ...f, suppressed: idx >= effCount }));
    updateFeatures(next);
    onStatus(
      count === null || count >= features.length
        ? "[INFO] Đã mở lại toàn bộ cây tính năng 3D."
        : `[INFO] Rollback về bước ${count}/${features.length} (đã tạm ẩn các bước phía sau).`
    );
  };

  const handleLiveSketchBoolean2D = async (op: "union" | "subtract" | "intersect" | "xor") => {
    if (!liveSketch3D || liveSketch3D.entities.length < 2 || liveBoolBusy) return;
    setLiveBoolBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/cad/sketch-boolean`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entities: liveSketch3D.entities,
          operation: op,
          material_id: activePart.materialId,
          process: activePart.process,
          apply_tolerance: activePart.applyTolerance,
          kerf_mm: activePart.kerfMm,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onStatus(`[ERROR] ${data?.detail || `HTTP ${res.status}`}`);
        return;
      }
      if (data.ok && Array.isArray(data.entities)) {
        setLiveSketch3D((prev) =>
          prev ? { ...prev, entities: data.entities as SketchEntity[], draftPts: [] } : null
        );
        onStatus(`[SUCCESS] ${data.message}`);
      } else {
        onStatus(`[WARN] ${data.message || "Không thể tổ hợp biên dạng 2D trong bản phác thảo 3D."}`);
      }
    } catch (err) {
      onStatus(`[ERROR] Lỗi Boolean 2D trên mặt 3D: ${String(err)}`);
    } finally {
      setLiveBoolBusy(false);
    }
  };

  const openInPlaceSketch = (
    tool: LiveSketchTool,
    plane: "selected_face" | "XY" | "XZ" | "YZ",
    customOrigin?: [number, number, number],
    customNormal?: [number, number, number],
    customLabel?: string
  ) => {
    let origin: [number, number, number] = [0, 0, 0];
    let normal: [number, number, number] = [0, 0, 1];
    let label = "Mặt đáy XY";
    let planeType: "XY" | "XZ" | "YZ" | "CUSTOM" = "XY";
    let pickedFaceId: number | null = null;
    if (customOrigin && customNormal) {
      origin = customOrigin;
      normal = customNormal;
      label = customLabel || "Mặt đã chọn";
      planeType = "CUSTOM";
    } else if (plane === "selected_face" && selectedFace !== null) {
      const fm = meshData?.face_metadata?.find((f) => f.face_id === selectedFace);
      if (fm) {
        origin = [...(fm.cad_center_mm ?? fm.center_mm)];
        normal = [...(fm.cad_normal ?? fm.normal)];
        label = `Mặt #${fm.face_id}`;
        planeType = "CUSTOM";
        pickedFaceId = fm.face_id;
      }
    } else if (plane === "XZ") {
      normal = [0, -1, 0];
      label = "Mặt đứng XZ";
      planeType = "XZ";
    } else if (plane === "YZ") {
      normal = [1, 0, 0];
      label = "Mặt cạnh YZ";
      planeType = "YZ";
    }
    setLiveSketchFaceId(pickedFaceId);
    setShowFaceSketchPanel(false);
    setLiveSketch3D({
      label,
      origin,
      normal,
      planeType,
      tool,
      entities: [],
      draftPts: [],
      gridSnapMm: 5,
      wallThickMm: 4.0,
      cornerRadiusMm: 2.0,
      holeThread: "M3",
      op: "boss",
      heightMm: 18,
      draftDeg: 0,
      symmetric: false,
      throughAll: false,
      flipNormal: false,
    });
    setSketchAlignTick((t) => t + 1);
    onStatus(`[INFO] Đang vẽ 3D trực tiếp trên ${label} — Chuột trái: Vẽ / Kéo mũi tên đùn | Chuột phải: Xoay 3D`);
  };

  const commitLiveSketchToSolid = () => {
    if (!liveSketch3D) return;
    let finalEnts = [...liveSketch3D.entities];
    if (finalEnts.length === 0 && liveSketch3D.draftPts.length >= 2) {
      if (liveSketch3D.tool === "curved_wall") {
        finalEnts = [
          {
            id: `sk3_cw_${Math.random().toString(36).slice(2, 6)}`,
            type: "curved_wall",
            op: liveSketch3D.op === "cut" ? "cut" : "add",
            points: liveSketch3D.draftPts,
            thickness_mm: liveSketch3D.wallThickMm,
          },
        ];
      } else if (liveSketch3D.tool === "spline" && liveSketch3D.draftPts.length >= 3) {
        finalEnts = [
          {
            id: `sk3_sp_${Math.random().toString(36).slice(2, 6)}`,
            type: "spline",
            op: liveSketch3D.op === "cut" ? "cut" : "add",
            points: liveSketch3D.draftPts,
          },
        ];
      } else if (liveSketch3D.tool === "line" && liveSketch3D.draftPts.length >= 3) {
        finalEnts = [
          {
            id: `sk3_pg_${Math.random().toString(36).slice(2, 6)}`,
            type: "polygon",
            op: liveSketch3D.op === "cut" ? "cut" : "add",
            points: liveSketch3D.draftPts,
          },
        ];
      }
    }
    if (finalEnts.length === 0) return;
    const skId = `sk_ip_${Math.random().toString(36).slice(2, 7)}`;
    const norm: [number, number, number] = liveSketch3D.flipNormal
      ? [-liveSketch3D.normal[0], -liveSketch3D.normal[1], -liveSketch3D.normal[2]]
      : [...liveSketch3D.normal];
    const newSk: CadSketch = {
      id: skId,
      name: `Sketch ${liveSketch3D.label}`,
      entities: finalEnts,
      plane: liveSketch3D.planeType,
      plane_origin: liveSketch3D.origin,
      plane_normal: norm,
    };
    const existingBodyNames = new Set<string>(["Body1"]);
    for (const f of features) {
      if (f.body_name && f.body_name.trim()) existingBodyNames.add(f.body_name.trim());
    }
    const nextNewBodyName = `Body${existingBodyNames.size + 1}`;
    const featId = `f_ip_${Math.random().toString(36).slice(2, 7)}`;
    const newFeat: CadFeature =
      liveSketch3D.op === "revolve"
        ? {
            id: featId,
            name: `Xoay tròn trên ${liveSketch3D.label}`,
            type: "revolve_boss",
            sketch_id: skId,
            revolve_axis: "Z",
            angle_deg: 360,
          }
        : liveSketch3D.op === "cut"
          ? {
              id: featId,
              name: `Khoét trên ${liveSketch3D.label}`,
              type: "extrude_cut",
              sketch_id: skId,
              plane: liveSketch3D.planeType,
              custom_origin: liveSketch3D.planeType === "CUSTOM" ? liveSketch3D.origin : undefined,
              custom_normal: liveSketch3D.planeType === "CUSTOM" ? norm : undefined,
              through_all: liveSketch3D.throughAll,
              depth_mm: Math.max(0.5, liveSketch3D.heightMm),
            }
          : {
              id: featId,
              name:
                liveSketch3D.op === "intersect"
                  ? `Giao khối trên ${liveSketch3D.label}`
                  : liveSketch3D.op === "xor"
                    ? `Cắt phần chồng giữa (XOR) ${liveSketch3D.label}`
                    : liveSketch3D.op === "new_body"
                      ? `Khối mới ${nextNewBodyName} (${liveSketch3D.label})`
                      : `Đùn trên ${liveSketch3D.label} (+${liveSketch3D.heightMm}mm)`,
              type: "extrude_boss",
              sketch_id: skId,
              plane: liveSketch3D.planeType,
              custom_origin: liveSketch3D.planeType === "CUSTOM" ? liveSketch3D.origin : undefined,
              custom_normal: liveSketch3D.planeType === "CUSTOM" ? norm : undefined,
              height_mm: Math.max(0.5, liveSketch3D.heightMm),
              z_offset_mm: 0,
              draft_deg: liveSketch3D.draftDeg,
              symmetric: liveSketch3D.symmetric,
              apply_sketch_cuts: true,
              boolean_op: liveSketch3D.op === "boss" ? "add" : liveSketch3D.op,
              body_name: liveSketch3D.op === "new_body" ? nextNewBodyName : undefined,
            };
    setFeatUndoStack((prev) => [...prev.slice(-24), features]);
    setFeatRedoStack([]);
    onPatchActivePart({
      sketches: [...sketches, newSk],
      activeSketchId: skId,
      features: [...features, newFeat],
    });
    setSelectedFeatureId(featId);
    const doneLabel = liveSketch3D.label;
    const doneH = liveSketch3D.heightMm;
    setLiveSketch3D(null);
    onStatus(`[SUCCESS] Đã dựng khối 3D trực tiếp từ ${doneLabel} (${doneH} mm)`);
  };

  // Keyboard shortcuts while live 3D sketching (Enter, Esc, Space Normal-To)
  useEffect(() => {
    if (!liveSketch3D) return;
    const onKey = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (ev.key === "Escape") {
        if (liveSketch3D.draftPts.length > 0) {
          setLiveSketch3D((prev) => (prev ? { ...prev, draftPts: [] } : null));
        } else {
          setLiveSketch3D(null);
        }
      } else if (ev.key === "Enter") {
        if (liveSketch3D.draftPts.length >= 2) {
          setLiveSketch3D((prev) => {
            if (!prev) return null;
            if (prev.tool === "curved_wall" && prev.draftPts.length >= 2) {
              return {
                ...prev,
                entities: [
                  ...prev.entities,
                  {
                    id: `sk3_cw_${Math.random().toString(36).slice(2, 6)}`,
                    type: "curved_wall",
                    op: prev.op === "cut" ? "cut" : "add",
                    points: prev.draftPts,
                    thickness_mm: prev.wallThickMm,
                  },
                ],
                draftPts: [],
              };
            }
            if (prev.tool === "spline" && prev.draftPts.length >= 3) {
              return {
                ...prev,
                entities: [
                  ...prev.entities,
                  {
                    id: `sk3_sp_${Math.random().toString(36).slice(2, 6)}`,
                    type: "spline",
                    op: prev.op === "cut" ? "cut" : "add",
                    points: prev.draftPts,
                  },
                ],
                draftPts: [],
              };
            }
            if (prev.tool === "line" && prev.draftPts.length >= 3) {
              return {
                ...prev,
                entities: [
                  ...prev.entities,
                  {
                    id: `sk3_pg_${Math.random().toString(36).slice(2, 6)}`,
                    type: "polygon",
                    op: prev.op === "cut" ? "cut" : "add",
                    points: prev.draftPts,
                  },
                ],
                draftPts: [],
              };
            }
            return prev;
          });
        } else if (liveSketch3D.entities.length > 0) {
          commitLiveSketchToSolid();
        }
      } else if (ev.key === " ") {
        ev.preventDefault();
        setSketchAlignTick((t) => t + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveSketch3D]);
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
  const [overhangBusy, setOverhangBusy] = useState<boolean>(false);
  const [overhangRes, setOverhangRes] = useState<{
    threshold_deg: number;
    overhang_area_mm2: number;
    overhang_pct: number;
    needs_support: boolean;
    status: string;
    advice: string;
  } | null>(null);

  const runOverhangCheck = async () => {
    if (!cadResponse || cadResponse.vertices.length < 9 || overhangBusy) return;
    setOverhangBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/cad/overhang-analysis`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vertices: Array.from(cadResponse.vertices),
          indices: Array.from(cadResponse.indices),
          threshold_deg: 45,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setOverhangRes(data);
      onStatus(data.advice);
    } catch {
      onStatus("Không phân tích được góc nhô Overhang FDM.");
    } finally {
      setOverhangBusy(false);
    }
  };
  const [slicerRes, setSlicerRes] = useState<SlicerResult | null>(null);
  const [cncToolDia, setCncToolDia] = useState<number>(3.0);
  const [cncMat, setCncMat] = useState<string>("alu_6061");
  const [cncBusy, setCncBusy] = useState<boolean>(false);
  const [cncInfo, setCncInfo] = useState<{ filename: string; cutting_speed_m_min: number; est_time_min: number; num_passes: number } | null>(null);

  const exportCncGcode = async () => {
    if (!cadResponse || cncBusy) return;
    setCncBusy(true);
    try {
      const dims = cadResponse.physics?.dimensions_mm ?? [100, 60, 4];
      const res = await fetch(`${API_BASE}/api/cad/cnc-gcode`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          length_mm: dims[0],
          width_mm: dims[1],
          thickness_mm: Math.max(1, dims[2]),
          tool_dia_mm: cncToolDia,
          material: cncMat,
          part_name: activePart.name.replace(/[^a-zA-Z0-9_-]+/g, "_") || "robocad_part",
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();
      setCncInfo({
        filename: d.filename,
        cutting_speed_m_min: d.stats.cutting_speed_m_min,
        est_time_min: d.stats.est_time_min,
        num_passes: d.stats.num_passes,
      });
      const blob = new Blob([d.gcode], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = d.filename;
      a.click();
      URL.revokeObjectURL(url);
      onStatus(`[SUCCESS] Đã xuất G-code CNC 3 trục: ${d.filename} (${d.stats.est_time_min} phút)`);
    } catch {
      onStatus("[ERROR] Không sinh được G-code CNC 3 trục.");
    } finally {
      setCncBusy(false);
    }
  };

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
    } else if (type === "rib") {
      next = {
        id,
        name: "Gân tăng cứng (Rib)",
        type,
        x1_mm: -25,
        y1_mm: 0,
        x2_mm: 25,
        y2_mm: 0,
        thickness_mm: 3.5,
        height_mm: 18,
        z_base_mm: 0,
        gusset: true,
      };
      setDrillClickActive(false);
    } else if (type === "revolve_cut") {
      next = {
        id,
        name: "Tiện rãnh (Revolve Cut)",
        type,
        sketch_id: skId,
        revolve_axis: "Z",
        angle_deg: 360,
      };
      setDrillClickActive(false);
    } else if (type === "gear_involute") {
      next = {
        id,
        name: "Bánh răng thân khai (ISO Gear)",
        type,
        module_mm: 2.0,
        teeth: 20,
        pressure_angle_deg: 20,
        thickness_mm: 8,
        bore_d_mm: 5,
        hub_d_mm: 14,
        hub_h_mm: 4,
        keyway_w_mm: 0,
        z_offset_mm: 0,
      };
      setDrillClickActive(false);
    } else if (type === "boolean_combine") {
      const bNames = Array.from(
        new Set([
          "Body1",
          ...features
            .filter((f) => f.body_name && f.body_name.trim())
            .map((f) => f.body_name!.trim()),
          "Body2",
        ])
      );
      next = {
        id,
        name: "Tổ hợp khối 3D (Combine)",
        type,
        combine_op: "xor",
        target_body: bNames[0] || "Body1",
        tool_body: bNames[1] || "Body2",
      };
      setDrillClickActive(false);
    } else if (type === "helix_sweep") {
      next = {
        id,
        name: "Xoắn ốc / Vít me TR",
        type,
        profile_shape: "trapezoidal",
        pitch_mm: 4.0,
        height_mm: 36.0,
        radius_mm: 6.0,
        profile_w_mm: 1.6,
        profile_h_mm: 1.5,
        add_core_shaft: true,
        lefthand: false,
        z_offset_mm: 0,
      };
      setDrillClickActive(false);
    } else if (type === "datum_plane") {
      next = {
        id,
        name: "Mặt chuẩn (Datum Plane)",
        type,
        base_plane: "XY",
        offset_mm: 20,
        tilt_x_deg: 0,
        tilt_y_deg: 0,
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
          <button
            className="btn"
            style={{ padding: "5px 8px" }}
            onClick={() => addFeature("rib")}
            title="Thêm gân tăng cứng / ke tam giác chịu lực (SolidWorks Rib)"
          >
            <Plus size={12} color="#34d399" /> Gân Rib
          </button>
          <button
            className="btn"
            style={{ padding: "5px 8px" }}
            onClick={() => addFeature("revolve_cut")}
            title="Tiện rãnh vòng bi / O-ring bằng phép quay trừ Boolean"
          >
            <RotateCw size={12} color="#f472b6" /> Tiện rãnh
          </button>
          <button
            className="btn"
            style={{ padding: "5px 8px" }}
            onClick={() => addFeature("gear_involute")}
            title="Sinh bánh răng thân khai chuẩn toán học ISO (module, Z, lỗ trục, then hoa)"
          >
            <Settings2 size={12} color="#38bdf8" /> Bánh răng
          </button>
          <button
            className="btn"
            style={{ padding: "5px 8px", borderColor: "rgba(245,158,11,0.5)" }}
            onClick={() => addFeature("boolean_combine")}
            title="Tổ hợp 2 khối 3D độc lập hoặc giữa 2 chi tiết khác nhau (Union / Subtract / Intersect / XOR)"
          >
            <Combine size={12} color="#fbbf24" /> Tổ hợp 3D
          </button>
          <button
            className="btn"
            style={{ padding: "5px 8px" }}
            onClick={() => addFeature("helix_sweep")}
            title="Tạo trục vít me ren thang TR, ren tam giác ISO hoặc lò xo xoắn ốc 3D thật (bd.Helix)"
          >
            <RotateCw size={12} color="#a78bfa" /> Vít me / Xoắn
          </button>
          <button
            className="btn"
            style={{ padding: "5px 8px" }}
            onClick={() => addFeature("datum_plane")}
            title="Tạo mặt phẳng chuẩn tham chiếu (Datum Plane) dịch chuyển/nghiêng để vẽ trực tiếp"
          >
            <Layers size={12} color="#22d3ee" /> Mặt chuẩn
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
            className="tool-btn"
            style={{ borderColor: "#22c55e", color: "#86efac" }}
            onClick={() => openInPlaceSketch("curved_wall", selectedFace !== null ? "selected_face" : "XY")}
            title="Vẽ trực tiếp đường cong / thành cong hoặc biên dạng 2D ngay trong Tab 2 rồi kéo dày"
          >
            <Spline size={12} /> Vẽ Mặt cong
          </button>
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
              <FileText size={12} /> Xuất 2D (3 Mặt + 3D)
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

            {/* Solid Bodies Folder (SolidWorks Multi-Body Manager) */}
            {(cadResponse?.bodies_metadata?.length ?? 0) > 0 && (
              <div
                style={{
                  marginBottom: 8,
                  padding: "6px 8px",
                  borderRadius: 6,
                  background: "rgba(168, 85, 247, 0.08)",
                  border: "1px solid rgba(168, 85, 247, 0.35)",
                  fontSize: 10.5,
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontWeight: 700, color: "#d8b4fe" }}>
                    Thân khối 3D ({cadResponse!.bodies_metadata!.length})
                  </span>
                  {cadResponse!.bodies_metadata!.length >= 2 && (
                    <button
                      className="btn"
                      style={{ fontSize: 9.5, padding: "2px 6px", borderColor: "#f59e0b", color: "#fde68a" }}
                      onClick={() => addFeature("boolean_combine")}
                    >
                      <Combine size={10} /> Tổ hợp 2 khối
                    </button>
                  )}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {cadResponse!.bodies_metadata!.map((b) => (
                    <span
                      key={b.name}
                      style={{
                        padding: "2px 6px",
                        borderRadius: 4,
                        background: "#0f172a",
                        border: "1px solid #334155",
                        color: "#e2e8f0",
                        fontSize: 10,
                      }}
                    >
                      <b>{b.name}</b> ({b.volume_cm3.toFixed(1)} cm3)
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Feature Rollback Bar */}
            {features.length >= 2 && (
              <div
                style={{
                  marginBottom: 8,
                  padding: "5px 8px",
                  borderRadius: 6,
                  background: "#0b111b",
                  border: "1px solid #263143",
                  fontSize: 10,
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ color: "#94a3b8" }}>
                    Thanh cuộn lịch sử (Rollback):{" "}
                    <b style={{ color: "#7dd3fc" }}>
                      {rollbackActiveCount === null ? features.length : rollbackActiveCount}/{features.length}
                    </b>
                  </span>
                  {rollbackActiveCount !== null && rollbackActiveCount < features.length && (
                    <button
                      className="tool-btn"
                      style={{ fontSize: 9.5, padding: "1px 5px" }}
                      onClick={() => applyRollbackToCount(null)}
                    >
                      Mở hết
                    </button>
                  )}
                </div>
                <input
                  type="range"
                  min={1}
                  max={features.length}
                  step={1}
                  value={rollbackActiveCount === null ? features.length : Math.min(features.length, rollbackActiveCount)}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    applyRollbackToCount(n >= features.length ? null : n);
                  }}
                />
              </div>
            )}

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

              {selectedFeature.type === "rib" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    <label className="field-label">
                      <span>X1 (mm)</span>
                      <input type="number" className="input" value={selectedFeature.x1_mm ?? -25} onChange={(e) => patchFeature(selectedFeature.id, { x1_mm: Number(e.target.value) })} />
                    </label>
                    <label className="field-label">
                      <span>Y1 (mm)</span>
                      <input type="number" className="input" value={selectedFeature.y1_mm ?? 0} onChange={(e) => patchFeature(selectedFeature.id, { y1_mm: Number(e.target.value) })} />
                    </label>
                    <label className="field-label">
                      <span>X2 (mm)</span>
                      <input type="number" className="input" value={selectedFeature.x2_mm ?? 25} onChange={(e) => patchFeature(selectedFeature.id, { x2_mm: Number(e.target.value) })} />
                    </label>
                    <label className="field-label">
                      <span>Y2 (mm)</span>
                      <input type="number" className="input" value={selectedFeature.y2_mm ?? 0} onChange={(e) => patchFeature(selectedFeature.id, { y2_mm: Number(e.target.value) })} />
                    </label>
                    <label className="field-label">
                      <span>Dày gân (mm)</span>
                      <input type="number" step={0.5} className="input" value={selectedFeature.thickness_mm ?? 3.5} onChange={(e) => patchFeature(selectedFeature.id, { thickness_mm: Math.max(1, Number(e.target.value)) })} />
                    </label>
                    <label className="field-label">
                      <span>Cao (mm)</span>
                      <input type="number" step={1} className="input" value={selectedFeature.height_mm ?? 18} onChange={(e) => patchFeature(selectedFeature.id, { height_mm: Math.max(2, Number(e.target.value)) })} />
                    </label>
                  </div>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#cbd5e1" }}>
                    <input type="checkbox" checked={selectedFeature.gusset !== false} onChange={(e) => patchFeature(selectedFeature.id, { gusset: e.target.checked })} />
                    Dạng ke tam giác (Gusset)
                  </label>
                </div>
              )}

              {selectedFeature.type === "revolve_cut" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  <label className="field-label">
                    <span>Trục quay cắt</span>
                    <select className="select" value={selectedFeature.revolve_axis ?? "Z"} onChange={(e) => patchFeature(selectedFeature.id, { revolve_axis: e.target.value as "Z" | "X" })}>
                      <option value="Z">Trục Z</option>
                      <option value="X">Trục X</option>
                    </select>
                  </label>
                  <label className="field-label">
                    <span>Góc quay (độ)</span>
                    <input type="number" min={10} max={360} className="input" value={selectedFeature.angle_deg ?? 360} onChange={(e) => patchFeature(selectedFeature.id, { angle_deg: Math.max(10, Math.min(360, Number(e.target.value))) })} />
                  </label>
                </div>
              )}

              {selectedFeature.type === "gear_involute" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  <label className="field-label">
                    <span>Module m (mm)</span>
                    <input type="number" step={0.5} min={0.5} max={10} className="input" value={selectedFeature.module_mm ?? 2.0} onChange={(e) => patchFeature(selectedFeature.id, { module_mm: Math.max(0.5, Number(e.target.value)) })} />
                  </label>
                  <label className="field-label">
                    <span>Số răng Z</span>
                    <input type="number" min={8} max={80} className="input" value={selectedFeature.teeth ?? 20} onChange={(e) => patchFeature(selectedFeature.id, { teeth: Math.max(8, Math.min(80, Math.round(Number(e.target.value)))) })} />
                  </label>
                  <label className="field-label">
                    <span>Bề dày (mm)</span>
                    <input type="number" step={0.5} min={1.5} className="input" value={selectedFeature.thickness_mm ?? 8} onChange={(e) => patchFeature(selectedFeature.id, { thickness_mm: Math.max(1.5, Number(e.target.value)) })} />
                  </label>
                  <label className="field-label">
                    <span>Lỗ trục Ø (mm)</span>
                    <input type="number" step={0.5} min={0} className="input" value={selectedFeature.bore_d_mm ?? 5} onChange={(e) => patchFeature(selectedFeature.id, { bore_d_mm: Math.max(0, Number(e.target.value)) })} />
                  </label>
                  <label className="field-label">
                    <span>May-ơ Ø (mm)</span>
                    <input type="number" step={0.5} min={0} className="input" value={selectedFeature.hub_d_mm ?? 14} onChange={(e) => patchFeature(selectedFeature.id, { hub_d_mm: Math.max(0, Number(e.target.value)) })} />
                  </label>
                  <label className="field-label">
                    <span>Then hoa (mm)</span>
                    <input type="number" step={0.5} min={0} className="input" value={selectedFeature.keyway_w_mm ?? 0} onChange={(e) => patchFeature(selectedFeature.id, { keyway_w_mm: Math.max(0, Number(e.target.value)) })} />
                  </label>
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

              {selectedFeature.type === "helix_sweep" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label className="field-label">
                    <span>Biên dạng ren / xoắn ốc</span>
                    <select
                      className="select"
                      value={selectedFeature.profile_shape ?? "trapezoidal"}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, {
                          profile_shape: e.target.value as "trapezoidal" | "triangular" | "circle" | "rect",
                        })
                      }
                    >
                      <option value="trapezoidal">Ren thang TR / Vít me</option>
                      <option value="triangular">Ren tam giác ISO</option>
                      <option value="rect">Ren vuông truyền lực</option>
                      <option value="circle">Lò xo tròn xoắn ốc</option>
                    </select>
                  </label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
                    <label className="field-label">
                      <span>Bước p (mm)</span>
                      <input type="number" step={0.5} min={0.8} className="input" value={selectedFeature.pitch_mm ?? 4} onChange={(e) => patchFeature(selectedFeature.id, { pitch_mm: Math.max(0.8, Number(e.target.value)) })} />
                    </label>
                    <label className="field-label">
                      <span>Cao H (mm)</span>
                      <input type="number" step={2} min={2} className="input" value={selectedFeature.height_mm ?? 36} onChange={(e) => patchFeature(selectedFeature.id, { height_mm: Math.max(2, Number(e.target.value)) })} />
                    </label>
                    <label className="field-label">
                      <span>Bán kính R</span>
                      <input type="number" step={0.5} min={1.5} className="input" value={selectedFeature.radius_mm ?? 6} onChange={(e) => patchFeature(selectedFeature.id, { radius_mm: Math.max(1.5, Number(e.target.value)) })} />
                    </label>
                    <label className="field-label">
                      <span>Rộng răng</span>
                      <input type="number" step={0.2} min={0.4} className="input" value={selectedFeature.profile_w_mm ?? 1.6} onChange={(e) => patchFeature(selectedFeature.id, { profile_w_mm: Math.max(0.4, Number(e.target.value)) })} />
                    </label>
                    <label className="field-label">
                      <span>Cao răng</span>
                      <input type="number" step={0.2} min={0.4} className="input" value={selectedFeature.profile_h_mm ?? 1.5} onChange={(e) => patchFeature(selectedFeature.id, { profile_h_mm: Math.max(0.4, Number(e.target.value)) })} />
                    </label>
                    <label className="field-label">
                      <span>Dịch Z</span>
                      <input type="number" step={1} className="input" value={selectedFeature.z_offset_mm ?? 0} onChange={(e) => patchFeature(selectedFeature.id, { z_offset_mm: Number(e.target.value) })} />
                    </label>
                  </div>
                  <div style={{ display: "flex", gap: 12, fontSize: 10.5 }}>
                    <label className="check-row">
                      <input type="checkbox" checked={selectedFeature.add_core_shaft ?? true} onChange={(e) => patchFeature(selectedFeature.id, { add_core_shaft: e.target.checked })} />
                      Tạo lõi trục đặc
                    </label>
                    <label className="check-row">
                      <input type="checkbox" checked={selectedFeature.lefthand ?? false} onChange={(e) => patchFeature(selectedFeature.id, { lefthand: e.target.checked })} />
                      Ren trái
                    </label>
                  </div>
                </div>
              )}

              {selectedFeature.type === "datum_plane" && (() => {
                const logEntry = featureLog.find((l) => l.id === selectedFeature.id);
                return (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
                      <label className="field-label">
                        <span>Mặt gốc</span>
                        <select
                          className="select"
                          value={selectedFeature.base_plane ?? "XY"}
                          onChange={(e) => patchFeature(selectedFeature.id, { base_plane: e.target.value as "XY" | "XZ" | "YZ" })}
                        >
                          <option value="XY">Mặt đáy XY</option>
                          <option value="XZ">Mặt đứng XZ</option>
                          <option value="YZ">Mặt cạnh YZ</option>
                        </select>
                      </label>
                      <label className="field-label">
                        <span>Khoảng dịch (mm)</span>
                        <input type="number" step={2} className="input" value={selectedFeature.offset_mm ?? 20} onChange={(e) => patchFeature(selectedFeature.id, { offset_mm: Number(e.target.value) })} />
                      </label>
                      <label className="field-label">
                        <span>Nghiêng X (deg)</span>
                        <input type="number" step={5} className="input" value={selectedFeature.tilt_x_deg ?? 0} onChange={(e) => patchFeature(selectedFeature.id, { tilt_x_deg: Number(e.target.value) })} />
                      </label>
                      <label className="field-label">
                        <span>Nghiêng Y (deg)</span>
                        <input type="number" step={5} className="input" value={selectedFeature.tilt_y_deg ?? 0} onChange={(e) => patchFeature(selectedFeature.id, { tilt_y_deg: Number(e.target.value) })} />
                      </label>
                    </div>
                    <button
                      className="btn btn-primary"
                      style={{ fontSize: 10.5, justifyContent: "center" }}
                      onClick={() => {
                        const dOrig = logEntry?.datum_origin ?? [0, 0, selectedFeature.offset_mm ?? 20];
                        const dNorm = logEntry?.datum_normal ?? [0, 0, 1];
                        openInPlaceSketch("rect", "XY", dOrig, dNorm, selectedFeature.name);
                      }}
                    >
                      <PenTool size={11} /> Vẽ trực tiếp trên mặt chuẩn này
                    </button>
                  </div>
                );
              })()}

              {selectedFeature.type === "boolean_combine" && (() => {
                const bodyCandidates = Array.from(
                  new Set([
                    "Body1",
                    "Body2",
                    ...features
                      .filter((f) => f.body_name && f.body_name.trim())
                      .map((f) => f.body_name!.trim()),
                  ])
                );
                const otherParts = parts.filter((p) => p.id !== activePart.id);
                return (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ fontSize: 10, color: "#fde68a" }}>
                      Có thể tổ hợp 2 thân khối (Body) trong cùng chi tiết hoặc lấy 1 chi tiết khác (Cross-Part) để trừ/giao!
                    </div>
                    <label className="field-label">
                      <span>Phép tổ hợp 3D</span>
                      <select
                        className="select"
                        value={selectedFeature.combine_op ?? "xor"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, {
                            combine_op: e.target.value as "union" | "subtract" | "intersect" | "xor",
                          })
                        }
                      >
                        <option value="union">Hợp nhất (Union)</option>
                        <option value="subtract">Trừ khối (Subtract: Target - Tool)</option>
                        <option value="intersect">Lấy phần giao chung (Intersect)</option>
                        <option value="xor">Cắt bỏ phần chồng giữa (XOR)</option>
                      </select>
                    </label>
                    <label className="field-label">
                      <span>Khối gốc (Target)</span>
                      <select
                        className="select"
                        value={selectedFeature.target_body ?? bodyCandidates[0] ?? "Body1"}
                        onChange={(e) => patchFeature(selectedFeature.id, { target_body: e.target.value })}
                      >
                        {bodyCandidates.map((bn) => (
                          <option key={bn} value={bn}>{bn}</option>
                        ))}
                      </select>
                    </label>
                    {otherParts.length > 0 && (
                      <label className="field-label">
                        <span>Hoặc dùng Chi tiết khác (Cross-Part)</span>
                        <select
                          className="select"
                          value={selectedFeature.tool_part_id ?? ""}
                          onChange={(e) =>
                            patchFeature(selectedFeature.id, {
                              tool_part_id: e.target.value || undefined,
                            })
                          }
                        >
                          <option value="">-- Dùng Body nội bộ --</option>
                          {otherParts.map((op) => (
                            <option key={op.id} value={op.id}>{op.name}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    {!selectedFeature.tool_part_id ? (
                      <label className="field-label">
                        <span>Khối công cụ (Tool Body)</span>
                        <select
                          className="select"
                          value={selectedFeature.tool_body ?? bodyCandidates[1] ?? "Body2"}
                          onChange={(e) => patchFeature(selectedFeature.id, { tool_body: e.target.value })}
                        >
                          {bodyCandidates.map((bn) => (
                            <option key={bn} value={bn}>{bn}</option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
                        {(["dX", "dY", "dZ"] as const).map((lbl, idx) => (
                          <label key={lbl} className="field-label">
                            <span>{lbl} (mm)</span>
                            <input
                              type="number"
                              step={1}
                              className="input"
                              value={(selectedFeature.tool_offset_mm ?? [0, 0, 0])[idx]}
                              onChange={(e) => {
                                const off: [number, number, number] = [...(selectedFeature.tool_offset_mm ?? [0, 0, 0])];
                                off[idx] = Number(e.target.value) || 0;
                                patchFeature(selectedFeature.id, { tool_offset_mm: off });
                              }}
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {["extrude_boss", "revolve_boss", "loft_boss", "sweep_boss", "dome", "gear_involute", "helix_sweep"].includes(selectedFeature.type) && (
                <div style={{ display: "flex", gap: 6, marginTop: 6, paddingTop: 6, borderTop: "1px solid #222a36" }}>
                  <label className="field-label" style={{ flex: 1.4 }}>
                    <span style={{ color: "#fbbf24", fontSize: 10 }}>Chế độ Boolean 3D</span>
                    <select
                      className="select"
                      value={selectedFeature.boolean_op ?? "add"}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, {
                          boolean_op: e.target.value as "add" | "cut" | "intersect" | "xor" | "new_body",
                        })
                      }
                    >
                      <option value="add">Cộng khối (+ Union)</option>
                      <option value="cut">Cắt trừ (- Subtract)</option>
                      <option value="intersect">Lấy phần giao (Intersect)</option>
                      <option value="xor">Cắt bỏ phần chồng giữa (XOR)</option>
                      <option value="new_body">Tách khối mới (New Body)</option>
                    </select>
                  </label>
                  {(selectedFeature.boolean_op === "new_body" || selectedFeature.body_name) && (
                    <label className="field-label" style={{ flex: 1 }}>
                      <span style={{ fontSize: 10 }}>Tên khối</span>
                      <input
                        className="input"
                        placeholder="vd: Body2"
                        value={selectedFeature.body_name ?? ""}
                        onChange={(e) => patchFeature(selectedFeature.id, { body_name: e.target.value })}
                      />
                    </label>
                  )}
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
                <button
                  className="btn"
                  style={{ fontSize: 10.5, borderColor: "#f59e0b", color: "#fde68a" }}
                  disabled={isEmpty3D || overhangBusy}
                  onClick={runOverhangCheck}
                >
                  {overhangBusy ? "Đang quét Overhang..." : "Kiểm tra Overhang (>45 deg)"}
                </button>
                {overhangRes && (
                  <div
                    style={{
                      padding: "5px 7px",
                      borderRadius: 5,
                      fontSize: 10,
                      background: overhangRes.needs_support ? "rgba(146,64,14,0.28)" : "rgba(20,83,45,0.28)",
                      border: `1px solid ${overhangRes.needs_support ? "rgba(245,158,11,0.45)" : "rgba(34,197,94,0.4)"}`,
                      color: overhangRes.needs_support ? "#fde68a" : "#86efac",
                    }}
                  >
                    <b>{overhangRes.overhang_pct.toFixed(1)}%</b> ({overhangRes.overhang_area_mm2.toFixed(1)} mm2) — {overhangRes.advice}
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
            <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid #1e293b", display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#93c5fd" }}>CAM Phay CNC 3 trục (GRBL / Fanuc .nc)</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 78px", gap: 4 }}>
                <select className="select" value={cncMat} onChange={(e) => setCncMat(e.target.value)}>
                  <option value="alu_6061">Nhôm 6061-T6</option>
                  <option value="pom_delrin">Nhựa POM/Delrin</option>
                  <option value="carbon_fr4">Carbon / FR4</option>
                  <option value="plywood">Plywood / MDF</option>
                </select>
                <select className="select" value={cncToolDia} onChange={(e) => setCncToolDia(Number(e.target.value))}>
                  <option value={2}>D2 mm</option>
                  <option value={3}>D3 mm</option>
                  <option value={4}>D4 mm</option>
                  <option value={6}>D6 mm</option>
                </select>
              </div>
              <button className="btn" disabled={isEmpty3D || cncBusy} onClick={exportCncGcode} style={{ fontSize: 10.5, borderColor: "#38bdf8", color: "#bae6fd" }}>
                {cncBusy ? "Đang sinh G-code..." : "Xuất G-code Phay CNC (.nc)"}
              </button>
              {cncInfo && (
                <div style={{ fontSize: 9.5, color: "#94a3b8" }}>
                  {cncInfo.num_passes} lớp | Vc={cncInfo.cutting_speed_m_min} m/ph | ~{cncInfo.est_time_min} phút
                </div>
              )}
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

          {isEmpty3D && !engineError && !liveSketch3D && (
            <div
              style={{
                position: "absolute",
                top: 12,
                left: "50%",
                transform: "translateX(-50%)",
                zIndex: 15,
                background: "rgba(15, 23, 42, 0.88)",
                border: "1px solid #334155",
                borderRadius: 999,
                padding: "6px 14px",
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 11.5,
                color: "#e2e8f0",
                backdropFilter: "blur(8px)",
                boxShadow: "0 6px 20px rgba(0,0,0,0.35)",
              }}
            >
              <span style={{ color: "#7dd3fc", fontWeight: 600 }}>
                Click trực tiếp mặt phẳng XY / XZ / YZ trong không gian 3D để bắt đầu vẽ
              </span>
              <span className="tool-divider" />
              <button className="btn btn-primary" style={{ padding: "3px 9px", fontSize: 10.5 }} onClick={() => openInPlaceSketch("curved_wall", "XY")}>
                <Spline size={12} /> Vẽ Mặt cong
              </button>
              <button className="btn" style={{ padding: "3px 9px", fontSize: 10.5 }} onClick={createCurvedShellStarter}>
                <Sparkles size={12} /> Vỏ mẫu
              </button>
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
              <button
                className="btn btn-primary"
                style={{ padding: "3px 9px", fontSize: 11 }}
                onClick={() =>
                  openInPlaceSketch(
                    "rect",
                    "selected_face",
                    selectedFaceMeta.cad_center_mm ?? selectedFaceMeta.center_mm,
                    selectedFaceMeta.cad_normal ?? selectedFaceMeta.normal,
                    `Mặt #${selectedFaceMeta.face_id}`
                  )
                }
              >
                <PenTool size={11} /> Vẽ trực tiếp trên mặt này
              </button>
              <button
                className="btn"
                style={{ padding: "3px 9px", fontSize: 11, borderColor: "#22c55e", color: "#86efac" }}
                onClick={() =>
                  openInPlaceSketch(
                    "curved_wall",
                    "selected_face",
                    selectedFaceMeta.cad_center_mm ?? selectedFaceMeta.center_mm,
                    selectedFaceMeta.cad_normal ?? selectedFaceMeta.normal,
                    `Mặt #${selectedFaceMeta.face_id}`
                  )
                }
              >
                <Spline size={11} /> Vẽ mặt cong
              </button>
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
                {activePlaneFrames && (
                  <button
                    className="btn"
                    style={{ fontSize: 10.5, borderColor: "#38bdf8", color: "#7dd3fc" }}
                    onClick={() => {
                      const label =
                        fpSource === "selected_face" && selectedFace !== null
                          ? `Mặt #${selectedFace}`
                          : `${fpSource}${fpOffsetMm !== 0 ? ` (${fpOffsetMm > 0 ? "+" : ""}${fpOffsetMm}mm)` : ""}`;
                      openInPlaceSketch(
                        "curved_wall",
                        "selected_face",
                        activePlaneFrames.cad.origin,
                        activePlaneFrames.cad.normal,
                        label
                      );
                    }}
                    title="Mở Sketcher ngay trong Tab 2 để vẽ mặt cong / spline / đa giác rồi kéo dày"
                  >
                    <PenTool size={11} /> Sketch tại chỗ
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
                  showOriginPlanes={isEmpty3D}
                  onSelectOriginPlane={(pl) => openInPlaceSketch("rect", pl)}
                  liveSketch3D={liveSketch3D}
                  onUpdateLiveSketch3D={(updater) =>
                    setLiveSketch3D((prev) => (prev ? updater(prev) : prev))
                  }
                  liveSketchTopology={liveSketchTopology}
                  onTrim3DAtUv={(uv) => void handleTrim3DAtUv(uv)}
                  sketchAlignTick={sketchAlignTick}
                  focusCenter={physics?.com_mm}
                  focusSize={focusSize}
                  showComAndSupport={false}
                />
              </>
            );
          })()}
          {/* Fusion 360 / SolidWorks Translucent Floating Sketch Toolbar + Push/Pull PropertyManager */}
          {liveSketch3D && (
            <>
              <div
                style={{
                  position: "absolute",
                  top: 10,
                  left: "50%",
                  transform: "translateX(-50%)",
                  zIndex: 28,
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "5px 8px",
                  borderRadius: 10,
                  background: "rgba(9, 15, 29, 0.90)",
                  border: "1px solid rgba(56, 189, 248, 0.55)",
                  backdropFilter: "blur(10px)",
                  boxShadow: "0 10px 28px rgba(0,0,0,0.45)",
                  flexWrap: "nowrap",
                  maxWidth: "96%",
                  overflowX: "auto",
                }}
              >
                <span style={{ fontSize: 10.5, fontWeight: 700, color: "#7dd3fc", paddingRight: 6, whiteSpace: "nowrap" }}>
                  {liveSketch3D.label}
                </span>
                {(
                  [
                    { id: "orbit", label: "Xoay 3D" },
                    { id: "line", label: "Đoạn thẳng" },
                    { id: "arc", label: "Cung 3đ" },
                    { id: "rect", label: "Chữ nhật" },
                    { id: "circle", label: "Tròn" },
                    { id: "spline", label: "Cong kín" },
                    { id: "curved_wall", label: "Thành cong" },
                    { id: "slot", label: "Rãnh" },
                    { id: "iso_hole", label: "Lỗ ISO" },
                    { id: "trim", label: "Cắt giao" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    className={`btn ${liveSketch3D.tool === t.id ? "btn-primary" : ""}`}
                    style={{
                      fontSize: 10.5,
                      padding: "3px 7px",
                      whiteSpace: "nowrap",
                      ...(t.id === "trim" && liveSketch3D.tool === "trim"
                        ? { background: "#d97706", borderColor: "#f59e0b" }
                        : {}),
                    }}
                    onClick={() => setLiveSketch3D((p) => (p ? { ...p, tool: t.id, draftPts: [] } : p))}
                  >
                    {t.label}
                  </button>
                ))}
                {liveSketchFaceId !== null && (
                  <button
                    className="btn"
                    style={{ fontSize: 10, padding: "3px 6px", borderColor: "#22d3ee", color: "#67e8f9", whiteSpace: "nowrap" }}
                    disabled={liveBoolBusy}
                    onClick={() => void handleConvertFaceEntities()}
                    title="SolidWorks Convert Entities: chiếu toàn bộ biên dạng ngoài & lỗ từ mặt 3D đang chọn vào bản phác thảo"
                  >
                    Chiếu cạnh mặt
                  </button>
                )}
                <span className="tool-divider" />
                <button
                  className="btn"
                  style={{ fontSize: 10, padding: "3px 6px" }}
                  onClick={() => setLiveSketch3D((p) => (p ? { ...p, gridSnapMm: p.gridSnapMm === 5 ? 1 : 5 } : p))}
                  title="Đổi bước bắt lưới"
                >
                  <Grid size={11} /> {liveSketch3D.gridSnapMm}mm
                </button>
                <button
                  className="btn"
                  style={{ fontSize: 10, padding: "3px 6px" }}
                  onClick={() => setSketchAlignTick((t) => t + 1)}
                  title="Nhìn vuông góc vào mặt đang vẽ (Space)"
                >
                  Vuông góc
                </button>
                {liveSketch3D.draftPts.length >= 2 && (
                  <button
                    className="btn"
                    style={{ fontSize: 10, padding: "3px 7px", borderColor: "#facc15", color: "#fef08a" }}
                    onClick={() => {
                      const ev = new KeyboardEvent("keydown", { key: "Enter" });
                      window.dispatchEvent(ev);
                    }}
                  >
                    Chốt nét ({liveSketch3D.draftPts.length})
                  </button>
                )}
                {liveSketch3D.entities.length > 0 && (
                  <button
                    className="btn"
                    style={{ fontSize: 10, padding: "3px 6px" }}
                    onClick={() => setLiveSketch3D((p) => (p ? { ...p, entities: p.entities.slice(0, -1) } : p))}
                    title="Xóa biên dạng vừa vẽ"
                  >
                    <Undo2 size={11} />
                  </button>
                )}
                <button
                  className="btn btn-primary"
                  style={{ fontSize: 10.5, padding: "4px 10px", background: "#16a34a", borderColor: "#22c55e", fontWeight: 700, whiteSpace: "nowrap" }}
                  disabled={liveSketch3D.entities.length === 0 && liveSketch3D.draftPts.length < 2}
                  onClick={commitLiveSketchToSolid}
                >
                  Hoàn tất 3D
                </button>
                <button
                  className="btn"
                  style={{ fontSize: 10.5, padding: "4px 7px" }}
                  onClick={() => setLiveSketch3D(null)}
                  title="Hủy (Esc)"
                >
                  <X size={12} />
                </button>
              </div>

              {/* Right-floating translucent PropertyManager pill */}
              <div
                style={{
                  position: "absolute",
                  top: 62,
                  right: 12,
                  zIndex: 27,
                  width: 214,
                  background: "rgba(9, 15, 29, 0.88)",
                  border: "1px solid #334155",
                  borderRadius: 9,
                  padding: 9,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  fontSize: 10.5,
                  color: "#e2e8f0",
                  backdropFilter: "blur(10px)",
                  boxShadow: "0 10px 28px rgba(0,0,0,0.45)",
                }}
              >
                <div style={{ fontWeight: 700, color: "#7dd3fc", fontSize: 10.5 }}>
                  Đẩy / Kéo khối 3D (Push-Pull)
                </div>
                <div style={{ fontSize: 9.5, color: "#94a3b8" }}>
                  Kéo mũi tên xanh ngay trên mô hình 3D hoặc nhập số chính xác bên dưới. Chuột phải để xoay góc nhìn.
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 3, width: "100%" }}>
                  <button
                    className={`seg-btn ${liveSketch3D.op === "boss" ? "active" : ""}`}
                    style={{ fontSize: 9.5, justifyContent: "center", padding: "3px 4px" }}
                    onClick={() => setLiveSketch3D((p) => (p ? { ...p, op: "boss" } : p))}
                  >
                    + Khối
                  </button>
                  <button
                    className={`seg-btn ${liveSketch3D.op === "cut" ? "active" : ""}`}
                    style={{ fontSize: 9.5, justifyContent: "center", padding: "3px 4px" }}
                    onClick={() => setLiveSketch3D((p) => (p ? { ...p, op: "cut" } : p))}
                  >
                    - Cắt
                  </button>
                  <button
                    className={`seg-btn ${liveSketch3D.op === "intersect" ? "active" : ""}`}
                    style={{
                      fontSize: 9.5,
                      justifyContent: "center",
                      padding: "3px 4px",
                      color: liveSketch3D.op === "intersect" ? "#67e8f9" : undefined,
                    }}
                    onClick={() => setLiveSketch3D((p) => (p ? { ...p, op: "intersect" } : p))}
                  >
                    Phần giao
                  </button>
                  <button
                    className={`seg-btn ${liveSketch3D.op === "xor" ? "active" : ""}`}
                    style={{
                      fontSize: 9.5,
                      justifyContent: "center",
                      padding: "3px 4px",
                      color: liveSketch3D.op === "xor" ? "#fde68a" : undefined,
                    }}
                    onClick={() => setLiveSketch3D((p) => (p ? { ...p, op: "xor" } : p))}
                  >
                    Cắt giữa
                  </button>
                  <button
                    className={`seg-btn ${liveSketch3D.op === "new_body" ? "active" : ""}`}
                    style={{
                      fontSize: 9.5,
                      justifyContent: "center",
                      padding: "3px 4px",
                      color: liveSketch3D.op === "new_body" ? "#d8b4fe" : undefined,
                    }}
                    onClick={() => setLiveSketch3D((p) => (p ? { ...p, op: "new_body" } : p))}
                  >
                    Khối mới
                  </button>
                  <button
                    className={`seg-btn ${liveSketch3D.op === "revolve" ? "active" : ""}`}
                    style={{ fontSize: 9.5, justifyContent: "center", padding: "3px 4px" }}
                    onClick={() => setLiveSketch3D((p) => (p ? { ...p, op: "revolve" } : p))}
                  >
                    Xoay
                  </button>
                </div>
                {liveSketch3D.entities.length >= 2 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 3, padding: "5px 6px", borderRadius: 6, background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.35)" }}>
                    <div style={{ fontSize: 9.5, color: "#fde68a", fontWeight: 600 }}>
                      Tổ hợp 2D trước khi đùn ({liveSketch3D.entities.length} nét)
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
                      <button className="btn" style={{ fontSize: 9.5, padding: "2px 4px", justifyContent: "center" }} disabled={liveBoolBusy} onClick={() => void handleLiveSketchBoolean2D("union")}>
                        Hợp biên
                      </button>
                      <button className="btn" style={{ fontSize: 9.5, padding: "2px 4px", justifyContent: "center" }} disabled={liveBoolBusy} onClick={() => void handleLiveSketchBoolean2D("subtract")}>
                        Cắt hiệu
                      </button>
                      <button className="btn" style={{ fontSize: 9.5, padding: "2px 4px", justifyContent: "center" }} disabled={liveBoolBusy} onClick={() => void handleLiveSketchBoolean2D("intersect")}>
                        Phần giao
                      </button>
                      <button className="btn" style={{ fontSize: 9.5, padding: "2px 4px", justifyContent: "center" }} disabled={liveBoolBusy} onClick={() => void handleLiveSketchBoolean2D("xor")}>
                        Cắt giữa (XOR)
                      </button>
                    </div>
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
                  <label className="field-label">
                    <span>Cao/Sâu (mm)</span>
                    <input
                      type="number"
                      step={1}
                      min={0.5}
                      max={250}
                      className="input"
                      value={liveSketch3D.heightMm}
                      onChange={(e) =>
                        setLiveSketch3D((p) =>
                          p ? { ...p, heightMm: Math.max(0.5, Number(e.target.value) || 10) } : p
                        )
                      }
                    />
                  </label>
                  <label className="field-label">
                    <span>Vát Draft (deg)</span>
                    <input
                      type="number"
                      step={1}
                      min={-30}
                      max={30}
                      className="input"
                      value={liveSketch3D.draftDeg}
                      onChange={(e) =>
                        setLiveSketch3D((p) => (p ? { ...p, draftDeg: Number(e.target.value) || 0 } : p))
                      }
                    />
                  </label>
                </div>
                {liveSketch3D.tool === "curved_wall" && (
                  <label className="field-label">
                    <span>Độ dày thành cong (mm)</span>
                    <input
                      type="number"
                      step={0.5}
                      min={1}
                      max={30}
                      className="input"
                      value={liveSketch3D.wallThickMm}
                      onChange={(e) =>
                        setLiveSketch3D((p) =>
                          p ? { ...p, wallThickMm: Math.max(1, Number(e.target.value) || 4) } : p
                        )
                      }
                    />
                  </label>
                )}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", fontSize: 10 }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 3, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={liveSketch3D.symmetric}
                      onChange={(e) => setLiveSketch3D((p) => (p ? { ...p, symmetric: e.target.checked } : p))}
                    />
                    Đối xứng
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 3, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={liveSketch3D.flipNormal}
                      onChange={(e) => setLiveSketch3D((p) => (p ? { ...p, flipNormal: e.target.checked } : p))}
                    />
                    Đảo chiều
                  </label>
                </div>
                <div style={{ display: "flex", gap: 4 }}>
                  <button
                    className="btn"
                    style={{ flex: 1, fontSize: 10 }}
                    onClick={() =>
                      setLiveSketch3D((p) =>
                        p
                          ? {
                              ...p,
                              entities: [
                                ...p.entities,
                                {
                                  id: `sk3_qc_${Math.random().toString(36).slice(2, 6)}`,
                                  type: "rect",
                                  op: p.op === "cut" ? "cut" : "add",
                                  x: 0,
                                  y: 0,
                                  width: 60,
                                  height: 40,
                                  corner_radius: 4,
                                },
                              ],
                            }
                          : p
                      )
                    }
                  >
                    + Khối 60x40
                  </button>
                  <button
                    className="btn"
                    style={{ flex: 1, fontSize: 10 }}
                    onClick={() =>
                      setLiveSketch3D((p) =>
                        p
                          ? {
                              ...p,
                              entities: [
                                ...p.entities,
                                {
                                  id: `sk3_qd_${Math.random().toString(36).slice(2, 6)}`,
                                  type: "circle",
                                  op: p.op === "cut" ? "cut" : "add",
                                  x: 0,
                                  y: 0,
                                  radius: 16,
                                },
                              ],
                            }
                          : p
                      )
                    }
                  >
                    + Tròn Ø32
                  </button>
                </div>
              </div>
            </>
          )}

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
            {meta && (
              <button
                className="tool-btn"
                style={{ justifyContent: "flex-start" }}
                onClick={() => {
                  setCtxMenu(null);
                  openInPlaceSketch(
                    "rect",
                    "selected_face",
                    meta.cad_center_mm ?? meta.center_mm,
                    meta.cad_normal ?? meta.normal,
                    `Mặt #${meta.face_id}`
                  );
                }}
              >
                <PenTool size={12} color="#38bdf8" /> Vẽ trực tiếp trên mặt #{ctxMenu.faceId}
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
