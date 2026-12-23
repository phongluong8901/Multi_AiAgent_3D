import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Crosshair,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Layers,
  PenTool,
  Plus,
  Save,
  Scissors,
  Search,
  Settings2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Drawing2DPreview } from "./Drawing2DPreview";
import { FastenerLibraryModal } from "./LibraryDrawers";
import { OrthoThreeViewSheet } from "./OrthoThreeViewSheet";
import { SketchCanvas } from "./SketchCanvas";
import {
  applyGeometricConstraint,
  filletSketchEntity,
  generateMountingHolePattern,
  joinOpenEntitiesToClosedPolygon,
  offsetSketchEntity,
  runSmart2DDfmCheck,
} from "../utils/sketch2dOps";
import type {
  CadParameter,
  CadPartDocument,
  CadResponse,
  CadStandardsResponse,
  LibraryAccessoryItem,
  SketchEntity,
  SketchEntityOp,
  SketchTopologyData,
  StlOrthoViewsBundle,
} from "../types/robocad";
import { API_BASE } from "../utils/desktopBridge";
import { evalParamExpr } from "../utils/paramEval";
import {
  DISPLAY_UNITS,
  DisplayUnit,
  PAPER_SHEETS,
  PaperSheetId,
  TitleBlockMeta,
  formatUnit,
  fromMm,
  toMm,
} from "../utils/units";

const HOLE_FIT_VI: Array<{ id: string; label: string }> = [
  { id: "clearance_close", label: "Lỗ xuyên khít (Close)" },
  { id: "clearance_normal", label: "Lỗ xuyên chuẩn (Normal)" },
  { id: "clearance_loose", label: "Lỗ xuyên rộng (Loose)" },
  { id: "tap_pilot", label: "Lỗ khoan ta-rô ren" },
  { id: "heat_set_insert", label: "Ống ren đồng ép nhiệt (Heat-Set)" },
  { id: "counterbore", label: "Lỗ bậc chìm đầu ốc (Counterbore)" },
  { id: "countersink", label: "Lỗ vát côn 90 độ (Countersink)" },
];

const ENTITY_NAME_VI: Record<SketchEntity["type"], string> = {
  rect: "Chữ nhật",
  circle: "Hình tròn",
  ellipse: "Elip",
  regular_polygon: "Đa giác đều",
  slot: "Rãnh trượt",
  polygon: "Đa giác",
  spline: "Cong Spline",
  line: "Đoạn thẳng",
  arc: "Cung tròn 3D",
  curved_wall: "Thành cong",
  iso_hole: "Lỗ ISO",
};

interface Props {
  parts: CadPartDocument[];
  activePart: CadPartDocument;
  onSelectPart: (partId: string) => void;
  onAddPart: () => void;
  onDuplicatePart: (partId: string) => void;
  onRenamePart: (partId: string, name: string) => void;
  onDeletePart: (partId: string) => void;
  savedProjectCount: number;
  onOpenSavedDrawings: () => void;
  onQuickSaveDrawing: () => void;
  onSelectSketch: (sketchId: string) => void;
  onAddSketch: () => void;
  onDeleteSketch: (sketchId: string) => void;
  onUpdateActiveEntities: (entities: SketchEntity[]) => void;
  onUpdateParameters?: (params: CadParameter[]) => void;
  unit: DisplayUnit;
  onChangeUnit: (u: DisplayUnit) => void;
  paperSheet: PaperSheetId;
  onChangePaperSheet: (p: PaperSheetId) => void;
  titleBlock: TitleBlockMeta;
  onChangeTitleBlock: (tb: TitleBlockMeta) => void;
  threadSize: string;
  holeFit: string;
  onChangeThreadSize: (v: string) => void;
  onChangeHoleFit: (v: string) => void;
  onChangeKerfMm: (v: number) => void;
  standards: CadStandardsResponse | null;
  libraryItems: LibraryAccessoryItem[];
  onRefreshLibraries: () => Promise<void>;
  onStatus: (msg: string) => void;
  cadResponse: CadResponse | null;
  viewMode?: "sketch" | "ortho_3view" | "blueprint";
  onChangeViewMode?: (mode: "sketch" | "ortho_3view" | "blueprint") => void;
  pendingFaceSketch?: {
    sketchId: string;
    label: string;
    origin: [number, number, number];
    normal: [number, number, number];
  } | null;
  onFinishFaceSketch?: (op: "boss" | "cut", amountMm: number) => void;
  onCancelFaceSketch?: () => void;
  onExportDxf: () => void;
  onGoTo3D: (extrudeThicknessMm?: number) => void;
}

export function Tab2DWorkspace({
  parts,
  activePart,
  onSelectPart,
  onAddPart,
  onDuplicatePart,
  onRenamePart,
  onDeletePart,
  savedProjectCount,
  onOpenSavedDrawings,
  onQuickSaveDrawing,
  onSelectSketch,
  onAddSketch,
  onDeleteSketch,
  onUpdateActiveEntities,
  onUpdateParameters,
  unit,
  onChangeUnit,
  paperSheet,
  onChangePaperSheet,
  titleBlock,
  onChangeTitleBlock,
  threadSize,
  holeFit,
  onChangeThreadSize,
  onChangeHoleFit,
  onChangeKerfMm,
  standards,
  libraryItems,
  onRefreshLibraries,
  onStatus,
  cadResponse,
  viewMode: controlledViewMode,
  onChangeViewMode,
  pendingFaceSketch = null,
  onFinishFaceSketch,
  onCancelFaceSketch,
  onExportDxf,
  onGoTo3D,
}: Props) {
  const [internalViewMode, setInternalViewMode] = useState<"sketch" | "ortho_3view" | "blueprint">("sketch");
  const [customOrthoViews, setCustomOrthoViews] = useState<StlOrthoViewsBundle | null>(null);
  const [buildingCustomOrtho, setBuildingCustomOrtho] = useState(false);
  const [smartMarginMm, setSmartMarginMm] = useState(6);
  const [smartBcdCount, setSmartBcdCount] = useState(6);
  const [smartBcdMm, setSmartBcdMm] = useState(0);
  const [partSearch, setPartSearch] = useState("");
  const [faceSketchDepthMm, setFaceSketchDepthMm] = useState(12);

  const effectiveOrthoViews = activePart.stlOrthoViews ?? customOrthoViews;
  const has3dMesh = Boolean(cadResponse && !cadResponse.empty && cadResponse.vertices.length >= 9);
  const meshFingerprint = has3dMesh
    ? `${cadResponse?.vertices.length ?? 0}_${cadResponse?.indices.length ?? 0}_${cadResponse?.physics?.volume_cm3 ?? 0}`
    : "";

  const rawViewMode = controlledViewMode ?? internalViewMode;
  const viewMode =
    rawViewMode === "ortho_3view" && !effectiveOrthoViews && !buildingCustomOrtho && !has3dMesh
      ? "sketch"
      : rawViewMode;
  const setViewMode = (m: "sketch" | "ortho_3view" | "blueprint") => {
    if (onChangeViewMode) onChangeViewMode(m);
    else setInternalViewMode(m);
  };

  useEffect(() => {
    setCustomOrthoViews(null);
  }, [activePart.id, meshFingerprint]);

  // Auto-generate 4-quadrant ISO technical drawing when entering ortho_3view for a custom B-Rep 3D part
  useEffect(() => {
    if (rawViewMode === "ortho_3view" && !activePart.stlOrthoViews && !customOrthoViews && has3dMesh && !buildingCustomOrtho) {
      void openOrtho3View();
    }
  }, [rawViewMode, activePart.id, activePart.stlOrthoViews, customOrthoViews, has3dMesh, meshFingerprint, buildingCustomOrtho]);

  const openOrtho3View = async () => {
    if (activePart.stlOrthoViews) {
      setViewMode("ortho_3view");
      return;
    }
    if (!cadResponse || cadResponse.empty || cadResponse.vertices.length < 9) {
      onStatus("Hãy vẽ phác thảo và bấm 'Dựng 3D' trước để tạo Bản vẽ kỹ thuật 3 mặt + 3D.");
      return;
    }
    setBuildingCustomOrtho(true);
    setViewMode("ortho_3view");
    try {
      const res = await fetch(`${API_BASE}/api/cad/technical-drawing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vertices: Array.from(cadResponse.vertices),
          indices: Array.from(cadResponse.indices),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bundle = (await res.json()) as StlOrthoViewsBundle;
      setCustomOrthoViews(bundle);
      onStatus(`Đã tạo bản vẽ kỹ thuật 3 hình chiếu + 3D Isometric cho "${activePart.name}"`);
    } catch {
      setViewMode("sketch");
      onStatus("Không tạo được bản vẽ 3 mặt (hãy khởi động lại engines/server.py bản mới)");
    } finally {
      setBuildingCustomOrtho(false);
    }
  };
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showTitleBlockEditor, setShowTitleBlockEditor] = useState(false);
  const [showFastenerModal, setShowFastenerModal] = useState(false);
  const [showParamsFx, setShowParamsFx] = useState(false);
  const [newParamName, setNewParamName] = useState("");
  const [newParamExpr, setNewParamExpr] = useState("100");
  const [fxExprW, setFxExprW] = useState("");
  const [fxExprH, setFxExprH] = useState("");
  const [importingDxf, setImportingDxf] = useState(false);
  const [booleanBusy, setBooleanBusy] = useState(false);
  const [topology, setTopology] = useState<SketchTopologyData | null>(null);
  const [offsetDistMm, setOffsetDistMm] = useState<number>(3);
  const [filletRadiusMm, setFilletRadiusMm] = useState<number>(4);

  const handleTrimSegment = async (pt: [number, number]) => {
    if (!activeSketch || activeSketch.entities.length === 0 || booleanBusy) return;
    setBooleanBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/cad/sketch-trim-segment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entities: activeSketch.entities,
          click_point: pt,
          tol_mm: 6.5,
          material_id: activePart.materialId,
          process: activePart.process,
          apply_tolerance: activePart.applyTolerance,
          kerf_mm: activePart.kerfMm,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.entities)) {
        onUpdateActiveEntities(data.entities as SketchEntity[]);
        setSelectedIds([]);
        onStatus(`[SUCCESS] ${data.message}`);
      } else {
        onStatus(`[WARN] ${data?.message || data?.detail || "Không tìm thấy đoạn giao để cắt."}`);
      }
    } catch (err) {
      onStatus(`[ERROR] Lỗi Power-Trim: ${String(err)}`);
    } finally {
      setBooleanBusy(false);
    }
  };

  const handleExtendAtPoint = async (pt: [number, number]) => {
    if (!activeSketch || activeSketch.entities.length < 2 || booleanBusy) return;
    setBooleanBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/cad/sketch-extend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entities: activeSketch.entities,
          click_point: pt,
          tol_mm: 18.0,
          material_id: activePart.materialId,
          process: activePart.process,
          apply_tolerance: activePart.applyTolerance,
          kerf_mm: activePart.kerfMm,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.entities)) {
        onUpdateActiveEntities(data.entities as SketchEntity[]);
        onStatus(`[SUCCESS] ${data.message}`);
      } else {
        onStatus(`[WARN] ${data?.message || data?.detail || "Không kéo dài được đoạn thẳng."}`);
      }
    } catch (err) {
      onStatus(`[ERROR] Lỗi Extend: ${String(err)}`);
    } finally {
      setBooleanBusy(false);
    }
  };

  const handleApplyRegions = async (regionIds: string[], mode: "keep" | "delete") => {
    if (!activeSketch || regionIds.length === 0 || booleanBusy) return;
    setBooleanBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/cad/sketch-regions-apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entities: activeSketch.entities,
          region_ids: regionIds,
          mode,
          material_id: activePart.materialId,
          process: activePart.process,
          apply_tolerance: activePart.applyTolerance,
          kerf_mm: activePart.kerfMm,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.entities)) {
        onUpdateActiveEntities(data.entities as SketchEntity[]);
        setSelectedIds([]);
        onStatus(`[SUCCESS] ${data.message}`);
      } else {
        onStatus(`[WARN] ${data?.message || data?.detail || "Không áp dụng được vùng kín."}`);
      }
    } catch (err) {
      onStatus(`[ERROR] Lỗi áp dụng vùng kín: ${String(err)}`);
    } finally {
      setBooleanBusy(false);
    }
  };

  const handleBoolean2D = async (op: "union" | "subtract" | "intersect" | "xor") => {
    if (!activeSketch || activeSketch.entities.length < 2 || booleanBusy) return;
    setBooleanBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/cad/sketch-boolean`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entities: activeSketch.entities,
          operation: op,
          target_ids: selectedIds.length >= 2 ? selectedIds : undefined,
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
        onUpdateActiveEntities(data.entities as SketchEntity[]);
        setSelectedIds([]);
        onStatus(`[SUCCESS] ${data.message}`);
      } else {
        onStatus(`[WARN] ${data.message || "Không thể thực hiện phép toán Boolean 2D."}`);
      }
    } catch (err) {
      onStatus(`[ERROR] Lỗi gọi API Boolean 2D: ${String(err)}`);
    } finally {
      setBooleanBusy(false);
    }
  };

  const handleTrimAtPoint = async (pt: [number, number]) => {
    if (!activeSketch || activeSketch.entities.length === 0 || booleanBusy) return;
    setBooleanBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/cad/sketch-boolean`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entities: activeSketch.entities,
          operation: "trim_region",
          target_ids: selectedIds.length >= 2 ? selectedIds : undefined,
          click_point: pt,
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
        onUpdateActiveEntities(data.entities as SketchEntity[]);
        setSelectedIds([]);
        onStatus(`[SUCCESS] ${data.message}`);
      } else {
        onStatus(`[WARN] ${data.message || "Hãy nhấp đúng vào vùng chồng giao nhau hoặc phần thừa."}`);
      }
    } catch (err) {
      onStatus(`[ERROR] Lỗi Trim 2D: ${String(err)}`);
    } finally {
      setBooleanBusy(false);
    }
  };

  const handleJoinEntities = async () => {
    if (!activeSketch || activeSketch.entities.length < 2 || booleanBusy) return;
    const joined = joinOpenEntitiesToClosedPolygon(activeSketch.entities, selectedIds, 2.0);
    if (joined.joinedCount >= 2) {
      onUpdateActiveEntities(joined.entities);
      setSelectedIds([]);
      onStatus(`[SUCCESS] ${joined.message}`);
      return;
    }
    // Fallback for overlapping closed shapes: merge via OpenCascade 2D Union
    await handleBoolean2D("union");
  };
  const primaryBossHeight =
    activePart.features.find((f) => f.type === "extrude_boss")?.height_mm ?? 5;
  const [extrudeMmText, setExtrudeMmText] = useState<string>(String(primaryBossHeight));
  useEffect(() => {
    setExtrudeMmText(String(primaryBossHeight));
  }, [activePart.id, primaryBossHeight]);
  const [selectedLibHoleId, setSelectedLibHoleId] = useState<string>(libraryItems[0]?.id ?? "shcs_m3x10");

  const handleImportDxfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeSketch) return;
    setImportingDxf(true);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const b64 = window.btoa(bin);
      const res = await fetch(`${API_BASE}/api/cad/import-dxf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, content_base64: b64 }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 140)}`);
      }
      const data = await res.json();
      const imported = (data.entities ?? []) as SketchEntity[];
      if (imported.length === 0) {
        onStatus("File DXF không có biên dạng kín hợp lệ.");
        return;
      }
      onUpdateActiveEntities([...activeSketch.entities, ...imported]);
      setViewMode("sketch");
      onStatus(`Đã nhập ${imported.length} biên dạng từ "${file.name}" (${data.bbox_mm?.[0]} x ${data.bbox_mm?.[1]} mm)`);
    } catch (err) {
      onStatus(`Lỗi nhập DXF: ${err instanceof Error ? err.message : "Không đọc được file"}`);
    } finally {
      setImportingDxf(false);
    }
  };

  // Quick Add values stored in mm, displayed in active unit
  const [qType, setQType] = useState<"rect" | "circle" | "ellipse" | "regular_polygon" | "slot" | "iso_hole">("rect");
  const [qOp, setQOp] = useState<SketchEntityOp>("add");
  const [qXMm, setQXMm] = useState<number>(0);
  const [qYMm, setQYMm] = useState<number>(0);
  const [qWMm, setQWMm] = useState<number>(100);
  const [qHMm, setQHMm] = useState<number>(60);
  const [qRMm, setQRMm] = useState<number>(20);
  const [qSides, setQSides] = useState<number>(6);
  const [gdtNominal, setGdtNominal] = useState<number>(8);
  const [gdtFit, setGdtFit] = useState<string>("H7/k6");
  const [gdtGrade, setGdtGrade] = useState<string>("m");
  const [gdtRes, setGdtRes] = useState<{
    fit_label: string;
    fit_type: string;
    iso2768_grade: string;
    general_linear_tol_mm: number;
    hole: { code: string; lower_um: number; upper_um: number; min_mm: number; max_mm: number };
    shaft: { code: string; lower_um: number; upper_um: number; min_mm: number; max_mm: number };
    min_clearance_um: number;
    max_clearance_um: number;
    gdt_callouts: Array<{ symbol: string; tolerance_mm: number; datum: string; note: string }>;
  } | null>(null);

  const runGdtCalc = async () => {
    try {
      const res = await fetch(
        `${API_BASE}/api/cad/iso286-fit?nominal_mm=${encodeURIComponent(String(gdtNominal))}&fit_code=${encodeURIComponent(gdtFit)}&iso2768_grade=${encodeURIComponent(gdtGrade)}`
      );
      if (res.ok) {
        const d = await res.json();
        setGdtRes(d);
        onStatus(`[INFO] Dung sai ISO 286 ${gdtFit} cho D${gdtNominal}mm (${d.iso2768_grade})`);
      }
    } catch {
      onStatus("[ERROR] Không tính được dung sai ISO 286 GD&T.");
    }
  };

  const unitSpec = DISPLAY_UNITS[unit];
  const sketches = activePart.sketches;
  const activeSketch = sketches.find((s) => s.id === activePart.activeSketchId) ?? sketches[0];

  // Live OpenCascade Planar Arrangement (Intersections + Atomic Split Segments + Shaded Contours)
  useEffect(() => {
    if (!activeSketch || activeSketch.entities.length === 0) {
      setTopology(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/cad/sketch-topology`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entities: activeSketch.entities,
            material_id: activePart.materialId,
            process: activePart.process,
            apply_tolerance: activePart.applyTolerance,
            kerf_mm: activePart.kerfMm,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as SketchTopologyData;
        if (data?.ok) setTopology(data);
      } catch {
        // silent background topology refresh
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [activeSketch?.id, activeSketch?.entities, activePart.materialId, activePart.process]);
  const smartDfmChecks = useMemo(
    () => runSmart2DDfmCheck(activeSketch?.entities ?? []),
    [activeSketch?.entities]
  );

  const handleSmartHolePattern = (mode: "corners_4" | "bolt_circle") => {
    if (!activeSketch) return;
    const { holes, summary } = generateMountingHolePattern(activeSketch.entities, mode, {
      marginMm: smartMarginMm,
      count: smartBcdCount,
      bcdMm: smartBcdMm,
      threadSize,
      holeFit,
    });
    onUpdateActiveEntities([...activeSketch.entities, ...holes]);
    setSelectedIds(holes.map((h) => h.id));
    onStatus(summary);
  };

  const handleQuickAdd = () => {
    if (!activeSketch) return;
    const id = `${qType}_${Math.random().toString(36).slice(2, 7)}`;
    let ent: SketchEntity;
    if (qType === "rect") {
      const exprs: Record<string, string> = {};
      if (fxExprW.trim() && evalParamExpr(fxExprW, (activePart.parameters ?? []).map((x) => ({ name: x.name, value: x.value_mm }))) !== null) {
        exprs.width = fxExprW.trim();
      }
      if (fxExprH.trim() && evalParamExpr(fxExprH, (activePart.parameters ?? []).map((x) => ({ name: x.name, value: x.value_mm }))) !== null) {
        exprs.height = fxExprH.trim();
      }
      ent = {
        id,
        type: "rect",
        op: qOp,
        x: qXMm,
        y: qYMm,
        width: Math.max(1, qWMm),
        height: Math.max(1, qHMm),
        corner_radius: 0,
        rotation_deg: 0,
        ...(Object.keys(exprs).length > 0 ? { exprs } : {}),
      };
    } else if (qType === "circle") {
      const exprs: Record<string, string> = {};
      if (fxExprW.trim() && evalParamExpr(fxExprW, (activePart.parameters ?? []).map((x) => ({ name: x.name, value: x.value_mm }))) !== null) {
        exprs.radius = fxExprW.trim();
      }
      ent = {
        id,
        type: "circle",
        op: qOp,
        x: qXMm,
        y: qYMm,
        radius: Math.max(0.5, qRMm),
        ...(Object.keys(exprs).length > 0 ? { exprs } : {}),
      };
    } else if (qType === "ellipse") {
      ent = {
        id,
        type: "ellipse",
        op: qOp,
        x: qXMm,
        y: qYMm,
        rx: Math.max(1, qWMm / 2),
        ry: Math.max(1, qHMm / 2),
        rotation_deg: 0,
      };
    } else if (qType === "regular_polygon") {
      ent = {
        id,
        type: "regular_polygon",
        op: qOp,
        x: qXMm,
        y: qYMm,
        radius: Math.max(1, qRMm),
        sides: Math.max(3, Math.min(16, qSides)),
        rotation_deg: 0,
      };
    } else if (qType === "slot") {
      const exprs: Record<string, string> = {};
      if (fxExprW.trim() && evalParamExpr(fxExprW, (activePart.parameters ?? []).map((x) => ({ name: x.name, value: x.value_mm }))) !== null) {
        exprs.length = fxExprW.trim();
      }
      if (fxExprH.trim() && evalParamExpr(fxExprH, (activePart.parameters ?? []).map((x) => ({ name: x.name, value: x.value_mm }))) !== null) {
        exprs.height = fxExprH.trim();
      }
      ent = {
        id,
        type: "slot",
        op: qOp,
        x: qXMm,
        y: qYMm,
        length: Math.max(4, qWMm),
        height: Math.max(2, qHMm),
        rotation_deg: 0,
        ...(Object.keys(exprs).length > 0 ? { exprs } : {}),
      };
    } else {
      ent = {
        id,
        type: "iso_hole",
        op: "cut",
        x: qXMm,
        y: qYMm,
        thread_size: threadSize,
        hole_fit: holeFit,
      };
    }
    onUpdateActiveEntities([...activeSketch.entities, ent]);
    setSelectedIds([id]);
    setViewMode("sketch");
  };

  const handleStampLibraryHole = () => {
    if (!activeSketch) return;
    const item = libraryItems.find((i) => i.id === selectedLibHoleId) ?? libraryItems[0];
    if (!item) return;

    const id = `libhole_${Math.random().toString(36).slice(2, 7)}`;
    const validThreads = ["M2", "M2.5", "M3", "M4", "M5", "M6", "M8"];
    let ent: SketchEntity;
    if (item.category === "bolt" && validThreads.includes(item.thread_size)) {
      ent = {
        id,
        type: "iso_hole",
        op: "cut",
        x: qXMm,
        y: qYMm,
        thread_size: item.thread_size,
        hole_fit: holeFit,
      };
    } else {
      // Exact bearing pocket / insert / standoff hole diameter from library
      const d = item.hole_clearance_mm || item.head_d_mm || 6;
      ent = {
        id,
        type: "circle",
        op: "cut",
        x: qXMm,
        y: qYMm,
        radius: Number((d / 2).toFixed(3)),
      };
    }
    onUpdateActiveEntities([...activeSketch.entities, ent]);
    setSelectedIds([id]);
    setViewMode("sketch");
    onStatus(`Đã chấm lỗ chuẩn cho "${item.name}" (D=${item.hole_clearance_mm} mm)`);
  };

  const describeEntity = (e: SketchEntity): string => {
    if (e.type === "rect") return `${formatUnit(e.width ?? 0, unit)} x ${formatUnit(e.height ?? 0, unit)}`;
    if (e.type === "circle") return `D=${formatUnit((e.radius ?? 0) * 2, unit)}`;
    if (e.type === "ellipse") return `${formatUnit((e.rx ?? 0) * 2, unit)} x ${formatUnit((e.ry ?? 0) * 2, unit)}`;
    if (e.type === "regular_polygon") return `${e.sides ?? 6} cạnh R=${formatUnit(e.radius ?? 0, unit)}`;
    if (e.type === "slot") return `${formatUnit(e.length ?? 0, unit)} x ${formatUnit(e.height ?? 0, unit)}`;
    if (e.type === "polygon" || e.type === "spline") return `${e.points?.length ?? 0} điểm`;
    return `${e.thread_size ?? "M3"}`;
  };

  return (
    <div className="workspace-body">
      <aside className="sidebar">
        {/* 1. Multi-Part Manager & Kho nhiều bản vẽ */}
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              <Layers size={13} /> Chi tiết & Bản vẽ ({parts.length})
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              <button
                className="tool-btn"
                style={{ padding: "3px 6px", fontSize: 10.5 }}
                onClick={onOpenSavedDrawings}
                title="Mở kho nhiều bản vẽ đã lưu trên máy"
              >
                <FolderOpen size={11} /> Kho ({savedProjectCount})
              </button>
              <button
                className="tool-btn"
                style={{ padding: "3px 6px", fontSize: 10.5 }}
                onClick={onQuickSaveDrawing}
                title="Lưu nhanh bản vẽ hiện tại (Ctrl+S)"
              >
                <Save size={11} /> Lưu
              </button>
              <button
                className="btn btn-primary"
                style={{ padding: "3px 7px", fontSize: 11 }}
                onClick={() => {
                  onAddPart();
                  setSelectedIds([]);
                }}
              >
                <Plus size={12} /> Mới
              </button>
            </div>
          </div>
          {parts.length > 6 && (
            <div style={{ position: "relative" }}>
              <Search size={11} style={{ position: "absolute", left: 7, top: 7, color: "#64748b" }} />
              <input
                className="input"
                style={{ paddingLeft: 22, paddingTop: 3, paddingBottom: 3, fontSize: 10.5 }}
                placeholder="Tìm nhanh chi tiết / bản vẽ..."
                value={partSearch}
                onChange={(e) => setPartSearch(e.target.value)}
              />
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 168, overflowY: "auto" }}>
            {parts
              .filter((p) => !partSearch.trim() || p.name.toLowerCase().includes(partSearch.trim().toLowerCase()))
              .map((p) => {
              const active = p.id === activePart.id;
              return (
                <div
                  key={p.id}
                  onClick={() => {
                    onSelectPart(p.id);
                    setSelectedIds([]);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    padding: "5px 7px",
                    borderRadius: 6,
                    cursor: "pointer",
                    background: active ? "rgba(37, 99, 235, 0.16)" : "#0d121a",
                    border: active ? "1px solid rgba(56, 189, 248, 0.6)" : "1px solid #222a36",
                  }}
                >
                  <span style={{ width: 9, height: 9, borderRadius: "50%", background: p.color, flexShrink: 0 }} />
                  {active ? (
                    <input
                      className="input"
                      style={{ flex: 1, padding: "2px 5px", fontSize: 11.5, fontWeight: 600 }}
                      value={p.name}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onRenamePart(p.id, e.target.value)}
                    />
                  ) : (
                    <span style={{ flex: 1, fontSize: 12, fontWeight: 500 }}>{p.name}</span>
                  )}
                  <span style={{ fontSize: 10, color: "#64748b" }}>
                    {p.features.length > 0 ? "3D" : "2D"}
                  </span>
                  <button
                    className="tool-btn"
                    style={{ padding: "2px 4px" }}
                    title="Nhân bản chi tiết này"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicatePart(p.id);
                    }}
                  >
                    <Copy size={11} />
                  </button>
                  {parts.length > 1 && (
                    <button
                      className="tool-btn"
                      style={{ padding: "2px 4px" }}
                      title="Xóa chi tiết"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePart(p.id);
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Đơn vị đo, Khổ giấy ISO & Khung tên kỹ thuật */}
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              <FileText size={13} /> Bản vẽ, Đơn vị & Khổ giấy
            </div>
            <button
              className="tool-btn"
              style={{ fontSize: 10.5 }}
              onClick={() => setShowTitleBlockEditor((v) => !v)}
            >
              Khung tên {showTitleBlockEditor ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </button>
          </div>

          <div className="btn-row">
            <label className="field-label" style={{ width: 88 }}>
              <span>Đơn vị đo</span>
              <select
                className="select"
                value={unit}
                onChange={(e) => onChangeUnit(e.target.value as DisplayUnit)}
              >
                {Object.values(DISPLAY_UNITS).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label" style={{ flex: 1 }}>
              <span>Khổ giấy bản vẽ</span>
              <select
                className="select"
                value={paperSheet}
                onChange={(e) => onChangePaperSheet(e.target.value as PaperSheetId)}
              >
                {Object.values(PAPER_SHEETS).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="segmented" style={{ width: "100%" }}>
            <button
              className={`seg-btn ${viewMode === "sketch" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center", fontSize: 11 }}
              onClick={() => setViewMode("sketch")}
            >
              <PenTool size={12} /> Vẽ 2D
            </button>
            {(activePart.stlOrthoViews || has3dMesh) && (
              <button
                className={`seg-btn ${viewMode === "ortho_3view" ? "active" : ""}`}
                style={{ flex: 1.35, justifyContent: "center", fontSize: 11 }}
                onClick={openOrtho3View}
                title="Bản vẽ kỹ thuật sản xuất chuẩn ISO: 3 Hình chiếu vuông góc (Đứng/Cạnh/Bằng) + 1 Mặt 3D Isometric + Kích thước lỗ & thành vỏ"
              >
                <Layers size={12} /> {buildingCustomOrtho ? "Đang dựng..." : "3 Mặt + 3D"}
              </button>
            )}
            <button
              className={`seg-btn ${viewMode === "blueprint" ? "active" : ""}`}
              style={{ flex: 0.95, justifyContent: "center", fontSize: 11 }}
              onClick={() => setViewMode("blueprint")}
            >
              <Eye size={12} /> DXF
            </button>
          </div>

          {showTitleBlockEditor && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 6, borderTop: "1px solid #222a36" }}>
              <div className="btn-row">
                <label className="field-label" style={{ width: 92 }}>
                  <span>Mã bản vẽ</span>
                  <input className="input" value={titleBlock.drawingCode} onChange={(e) => onChangeTitleBlock({ ...titleBlock, drawingCode: e.target.value })} />
                </label>
                <label className="field-label" style={{ flex: 1 }}>
                  <span>Tên bản vẽ</span>
                  <input className="input" value={titleBlock.drawingTitle} onChange={(e) => onChangeTitleBlock({ ...titleBlock, drawingTitle: e.target.value })} />
                </label>
              </div>
              <div className="btn-row">
                <label className="field-label" style={{ flex: 1 }}>
                  <span>Người vẽ</span>
                  <input className="input" value={titleBlock.author} onChange={(e) => onChangeTitleBlock({ ...titleBlock, author: e.target.value })} />
                </label>
                <label className="field-label" style={{ width: 64 }}>
                  <span>Tỉ lệ</span>
                  <input className="input" value={titleBlock.scale} onChange={(e) => onChangeTitleBlock({ ...titleBlock, scale: e.target.value })} />
                </label>
                <label className="field-label" style={{ width: 72 }}>
                  <span>Phiên bản</span>
                  <input className="input" value={titleBlock.revision} onChange={(e) => onChangeTitleBlock({ ...titleBlock, revision: e.target.value })} />
                </label>
              </div>
              <div className="btn-row">
                <label className="field-label" style={{ flex: 1 }}>
                  <span>Tiêu chuẩn dung sai</span>
                  <input className="input" value={titleBlock.standardNote} onChange={(e) => onChangeTitleBlock({ ...titleBlock, standardNote: e.target.value })} />
                </label>
                <label className="field-label" style={{ width: 105 }}>
                  <span>Ngày lập</span>
                  <input className="input" value={titleBlock.date} onChange={(e) => onChangeTitleBlock({ ...titleBlock, date: e.target.value })} />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* 2.5. Biến Tham số (fx) */}
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              <Settings2 size={13} /> Biến Tham số (fx) ({activePart.parameters?.length ?? 0})
            </div>
            <button
              className="tool-btn"
              style={{ fontSize: 10.5 }}
              onClick={() => setShowParamsFx((v) => !v)}
            >
              {showParamsFx ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              {showParamsFx ? "Thu gọn" : "Mở rộng"}
            </button>
          </div>
          {showParamsFx && (
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {(activePart.parameters ?? []).map((p, idx) => (
                <div key={p.name + idx} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10.5 }}>
                  <span style={{ fontFamily: "monospace", color: "#7dd3fc", minWidth: 58 }}>{p.name}</span>
                  <span style={{ color: "#64748b" }}>=</span>
                  <input
                    className="input"
                    style={{ flex: 1, padding: "2px 5px", fontSize: 10.5 }}
                    value={p.expr}
                    onChange={(e) => {
                      const list = [...(activePart.parameters ?? [])];
                      const nextExpr = e.target.value;
                      const prior = list.filter((_, i) => i !== idx).map((x) => ({ name: x.name, value: x.value_mm }));
                      const val = evalParamExpr(nextExpr, prior);
                      list[idx] = { ...p, expr: nextExpr, value_mm: val ?? p.value_mm };
                      onUpdateParameters?.(list);
                    }}
                  />
                  <span style={{ color: "#86efac", minWidth: 42, textAlign: "right", fontSize: 10 }}>
                    {p.value_mm.toFixed(1)}
                  </span>
                  <button
                    className="tool-btn"
                    style={{ padding: "1px 4px" }}
                    onClick={() => {
                      const list = (activePart.parameters ?? []).filter((_, i) => i !== idx);
                      onUpdateParameters?.(list);
                    }}
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
              ))}
              <div style={{ display: "flex", gap: 4 }}>
                <input
                  className="input"
                  style={{ width: 68, fontSize: 10.5, padding: "2px 5px" }}
                  placeholder="vd: plate_w"
                  value={newParamName}
                  onChange={(e) => setNewParamName(e.target.value)}
                />
                <input
                  className="input"
                  style={{ flex: 1, fontSize: 10.5, padding: "2px 5px" }}
                  placeholder="vd: 120 hoặc w*0.5"
                  value={newParamExpr}
                  onChange={(e) => setNewParamExpr(e.target.value)}
                />
                <button
                  className="btn btn-primary"
                  style={{ padding: "2px 7px", fontSize: 10.5 }}
                  onClick={() => {
                    const cleanName = newParamName.trim().replace(/[^a-zA-Z0-9_]/g, "");
                    if (!cleanName) return;
                    const existing = activePart.parameters ?? [];
                    const val = evalParamExpr(
                      newParamExpr,
                      existing.map((x) => ({ name: x.name, value: x.value_mm }))
                    );
                    if (val === null) {
                      onStatus(`Biểu thức không hợp lệ cho biến "${cleanName}": ${newParamExpr}`);
                      return;
                    }
                    const next: CadParameter[] = [
                      ...existing.filter((x) => x.name !== cleanName),
                      { name: cleanName, expr: newParamExpr.trim(), value_mm: val },
                    ];
                    onUpdateParameters?.(next);
                    setNewParamName("");
                    onStatus(`Đã lưu biến tham số ${cleanName} = ${val.toFixed(2)} mm`);
                  }}
                >
                  <Plus size={11} />
                </button>
              </div>
              {(activePart.parameters ?? []).length > 0 && (
                <div style={{ display: "flex", gap: 4, fontSize: 10, color: "#94a3b8" }}>
                  <input
                    className="input"
                    style={{ flex: 1, fontSize: 10, padding: "2px 5px" }}
                    placeholder="fx Dài (vd: plate_w)"
                    value={fxExprW}
                    onChange={(e) => {
                      setFxExprW(e.target.value);
                      const v = evalParamExpr(
                        e.target.value,
                        (activePart.parameters ?? []).map((x) => ({ name: x.name, value: x.value_mm }))
                      );
                      if (v !== null && v > 0) setQWMm(v);
                    }}
                  />
                  <input
                    className="input"
                    style={{ flex: 1, fontSize: 10, padding: "2px 5px" }}
                    placeholder="fx Rộng (vd: plate_w/2)"
                    value={fxExprH}
                    onChange={(e) => {
                      setFxExprH(e.target.value);
                      const v = evalParamExpr(
                        e.target.value,
                        (activePart.parameters ?? []).map((x) => ({ name: x.name, value: x.value_mm }))
                      );
                      if (v !== null && v > 0) setQHMm(v);
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Thêm nhanh hình bằng số đo chính xác theo đơn vị hiện tại */}
        <div className="section-card">
          <div className="section-title">
            <Plus size={13} /> Thêm nhanh theo kích thước ({unitSpec.label})
          </div>
          <div className="btn-row">
            <select
              className="select"
              style={{ flex: 1.3 }}
              value={qType}
              onChange={(e) => setQType(e.target.value as typeof qType)}
            >
              <option value="rect">Hình chữ nhật</option>
              <option value="circle">Hình tròn</option>
              <option value="ellipse">Hình Elip (Vỏ cong)</option>
              <option value="regular_polygon">Đa giác đều</option>
              <option value="slot">Rãnh trượt (Slot)</option>
              <option value="iso_hole">Lỗ chuẩn ISO</option>
            </select>
            {qType !== "iso_hole" && (
              <select
                className="select"
                style={{ width: 92 }}
                value={qOp}
                onChange={(e) => setQOp(e.target.value as SketchEntityOp)}
              >
                <option value="add">Tạo khối</option>
                <option value="cut">Khoét lỗ</option>
              </select>
            )}
          </div>

          <div className="btn-row">
            <label className="field-label" style={{ flex: 1 }}>
              <span>Tâm X ({unitSpec.label})</span>
              <input
                type="number"
                step={unitSpec.step}
                className="input"
                value={fromMm(qXMm, unit)}
                onChange={(e) => setQXMm(toMm(Number(e.target.value), unit))}
              />
            </label>
            <label className="field-label" style={{ flex: 1 }}>
              <span>Tâm Y ({unitSpec.label})</span>
              <input
                type="number"
                step={unitSpec.step}
                className="input"
                value={fromMm(qYMm, unit)}
                onChange={(e) => setQYMm(toMm(Number(e.target.value), unit))}
              />
            </label>
          </div>

          {(qType === "rect" || qType === "slot" || qType === "ellipse") && (
            <div className="btn-row">
              <label className="field-label" style={{ flex: 1 }}>
                <span>{qType === "rect" ? "Dài" : qType === "ellipse" ? "Trục dài X" : "Dài rãnh"} ({unitSpec.label})</span>
                <input
                  type="number"
                  step={unitSpec.step}
                  className="input"
                  value={fromMm(qWMm, unit)}
                  onChange={(e) => setQWMm(toMm(Number(e.target.value), unit))}
                />
              </label>
              <label className="field-label" style={{ flex: 1 }}>
                <span>{qType === "rect" ? "Rộng" : "Rộng rãnh"} ({unitSpec.label})</span>
                <input
                  type="number"
                  step={unitSpec.step}
                  className="input"
                  value={fromMm(qHMm, unit)}
                  onChange={(e) => setQHMm(toMm(Number(e.target.value), unit))}
                />
              </label>
            </div>
          )}

          {(qType === "circle" || qType === "regular_polygon") && (
            <div className="btn-row">
              <label className="field-label" style={{ flex: 1 }}>
                <span>Bán kính R ({unitSpec.label})</span>
                <input
                  type="number"
                  step={unitSpec.step}
                  className="input"
                  value={fromMm(qRMm, unit)}
                  onChange={(e) => setQRMm(toMm(Number(e.target.value), unit))}
                />
              </label>
              {qType === "regular_polygon" && (
                <label className="field-label" style={{ width: 84 }}>
                  <span>Số cạnh</span>
                  <input type="number" min={3} max={16} className="input" value={qSides} onChange={(e) => setQSides(Number(e.target.value))} />
                </label>
              )}
            </div>
          )}

          <button className="btn btn-primary" onClick={handleQuickAdd}>
            <Plus size={13} /> Đặt vào {activeSketch?.name}
          </button>
        </div>

        {/* 4. Thư viện Đinh vít & Lỗ chuẩn tích hợp trực tiếp trong Tab CAD 2D */}
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              <Crosshair size={13} /> Thư viện Lỗ & Đinh vít 2D
            </div>
            <button
              className="tool-btn"
              style={{ fontSize: 10.5 }}
              onClick={() => setShowFastenerModal(true)}
            >
              <Settings2 size={11} /> Sửa thư viện
            </button>
          </div>
          <div className="btn-row">
            <select
              className="select"
              style={{ width: 78 }}
              value={threadSize}
              onChange={(e) => onChangeThreadSize(e.target.value)}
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
              value={holeFit}
              onChange={(e) => onChangeHoleFit(e.target.value)}
            >
              {HOLE_FIT_VI.map((f) => (
                <option key={f.id} value={f.id}>{f.label}</option>
              ))}
            </select>
          </div>
          <label className="field-label">
            <span>Hoặc chấm lỗ theo linh kiện trong thư viện ({libraryItems.length})</span>
            <div className="btn-row">
              <select
                className="select"
                style={{ flex: 1 }}
                value={selectedLibHoleId}
                onChange={(e) => setSelectedLibHoleId(e.target.value)}
              >
                {libraryItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} (D={it.hole_clearance_mm}mm)
                  </option>
                ))}
              </select>
              <button className="btn" onClick={handleStampLibraryHole} title="Đặt lỗ tại tâm X,Y phía trên">
                <Plus size={12} /> Lỗ
              </button>
            </div>
          </label>
          <div
            style={{
              marginTop: 6,
              padding: "6px 7px",
              borderRadius: 6,
              background: "#0b111b",
              border: "1px solid #223047",
              display: "flex",
              flexDirection: "column",
              gap: 5,
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 700, color: "#7dd3fc" }}>Dung sai ISO 286 &amp; GD&amp;T Sản xuất</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
              <input type="number" min={3} max={120} className="input" value={gdtNominal} onChange={(e) => setGdtNominal(Number(e.target.value) || 8)} title="Đường kính danh nghĩa (mm)" />
              <select className="select" value={gdtFit} onChange={(e) => setGdtFit(e.target.value)}>
                <option value="H7/g6">H7/g6</option>
                <option value="H7/h6">H7/h6</option>
                <option value="H7/k6">H7/k6</option>
                <option value="H7/p6">H7/p6</option>
              </select>
              <select className="select" value={gdtGrade} onChange={(e) => setGdtGrade(e.target.value)}>
                <option value="f">2768-f</option>
                <option value="m">2768-m</option>
                <option value="c">2768-c</option>
              </select>
            </div>
            <button className="btn" style={{ fontSize: 10 }} onClick={runGdtCalc}>Tính dung sai lỗ / trục &amp; GD&amp;T</button>
            {gdtRes && (
              <div style={{ fontSize: 9.5, color: "#cbd5e1", lineHeight: 1.4 }}>
                <div><b>{gdtRes.fit_label}</b></div>
                <div>Lỗ {gdtRes.hole.code}: {gdtRes.hole.min_mm} .. {gdtRes.hole.max_mm} mm ({gdtRes.hole.lower_um}/{gdtRes.hole.upper_um} um)</div>
                <div>Trục {gdtRes.shaft.code}: {gdtRes.shaft.min_mm} .. {gdtRes.shaft.max_mm} mm ({gdtRes.shaft.lower_um}/{gdtRes.shaft.upper_um} um)</div>
                <div>{gdtRes.iso2768_grade}: +/-{gdtRes.general_linear_tol_mm} mm | Độ đảo/vuông góc: {gdtRes.gdt_callouts[1]?.tolerance_mm} mm</div>
              </div>
            )}
          </div>
          <div
            style={{
              marginTop: 6,
              padding: "6px 7px",
              borderRadius: 6,
              background: "#0b111b",
              border: "1px solid #223047",
              display: "flex",
              flexDirection: "column",
              gap: 5,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10.5, fontWeight: 700, color: "#7dd3fc" }}>
              <Sparkles size={11} /> Trợ lý Thông minh 2D
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
              <label className="field-label" style={{ gap: 2 }}>
                <span style={{ fontSize: 9.5 }}>Lề (mm)</span>
                <input
                  type="number"
                  className="input"
                  style={{ padding: "2px 4px", fontSize: 10.5 }}
                  value={smartMarginMm}
                  min={2}
                  step={0.5}
                  onChange={(e) => setSmartMarginMm(Number(e.target.value) || 6)}
                />
              </label>
              <label className="field-label" style={{ gap: 2 }}>
                <span style={{ fontSize: 9.5 }}>Số lỗ BCD</span>
                <input
                  type="number"
                  className="input"
                  style={{ padding: "2px 4px", fontSize: 10.5 }}
                  value={smartBcdCount}
                  min={3}
                  max={12}
                  onChange={(e) => setSmartBcdCount(Number(e.target.value) || 6)}
                />
              </label>
              <label className="field-label" style={{ gap: 2 }}>
                <span style={{ fontSize: 9.5 }}>BCD (0=tự)</span>
                <input
                  type="number"
                  className="input"
                  style={{ padding: "2px 4px", fontSize: 10.5 }}
                  value={smartBcdMm}
                  min={0}
                  step={1}
                  onChange={(e) => setSmartBcdMm(Number(e.target.value) || 0)}
                />
              </label>
            </div>
            <div className="btn-row" style={{ gap: 4 }}>
              <button
                className="btn"
                style={{ flex: 1, fontSize: 10, padding: "4px 5px" }}
                onClick={() => handleSmartHolePattern("corners_4")}
                title={`Tự tạo 4 lỗ góc ${threadSize} đối xứng theo biên dạng chính`}
              >
                + 4 lỗ góc
              </button>
              <button
                className="btn"
                style={{ flex: 1, fontSize: 10, padding: "4px 5px" }}
                onClick={() => handleSmartHolePattern("bolt_circle")}
                title={`Tự tạo vòng tròn lỗ mặt bích ${threadSize}`}
              >
                + Vòng tròn BCD
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {smartDfmChecks.map((ck, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 4,
                    fontSize: 9.5,
                    lineHeight: 1.35,
                    color: ck.level === "ok" ? "#86efac" : "#fde68a",
                  }}
                >
                  {ck.level === "ok" ? (
                    <CheckCircle2 size={11} style={{ flexShrink: 0, marginTop: 1 }} />
                  ) : (
                    <AlertTriangle size={11} style={{ flexShrink: 0, marginTop: 1 }} />
                  )}
                  <span>{ck.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 5. Phác thảo & Đối tượng */}
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              Bản phác thảo ({sketches.length})
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              <label
                className="tool-btn"
                style={{ cursor: importingDxf ? "wait" : "pointer", fontSize: 10.5 }}
                title="Nhập bản vẽ 2D .DXF vào Sketch hiện tại"
              >
                <Download size={11} /> {importingDxf ? "..." : "Nhập DXF"}
                <input
                  type="file"
                  accept=".dxf"
                  style={{ display: "none" }}
                  onChange={handleImportDxfFile}
                />
              </label>
              <button className="tool-btn" onClick={onAddSketch}>
                <Plus size={12} /> Thêm Sketch
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {sketches.map((sk) => {
              const active = sk.id === activePart.activeSketchId;
              return (
                <div
                  key={sk.id}
                  onClick={() => {
                    onSelectSketch(sk.id);
                    setSelectedIds([]);
                    setViewMode("sketch");
                  }}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "5px 8px",
                    borderRadius: 6,
                    cursor: "pointer",
                    background: active ? "rgba(37, 99, 235, 0.14)" : "#0d121a",
                    border: active ? "1px solid rgba(56, 189, 248, 0.5)" : "1px solid #222a36",
                    fontSize: 11.5,
                  }}
                >
                  <span>
                    <b>{sk.name}</b> <span style={{ color: "#64748b" }}>({sk.entities.length})</span>
                  </span>
                  {sketches.length > 1 && (
                    <button
                      className="tool-btn"
                      style={{ padding: "2px 4px" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSketch(sk.id);
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {activeSketch && activeSketch.entities.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 150, overflowY: "auto", marginTop: 4 }}>
              {activeSketch.entities.map((ent) => {
                const isCut = ent.op === "cut" || ent.type === "iso_hole";
                const isSel = selectedIds.includes(ent.id);
                return (
                  <div
                    key={ent.id}
                    onClick={(e) => {
                      if (e.shiftKey) {
                        setSelectedIds((prev) =>
                          prev.includes(ent.id) ? prev.filter((id) => id !== ent.id) : [...prev, ent.id]
                        );
                      } else {
                        setSelectedIds([ent.id]);
                      }
                      setViewMode("sketch");
                    }}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "4px 6px",
                      borderRadius: 5,
                      cursor: "pointer",
                      background: isSel ? "rgba(250, 204, 21, 0.12)" : "#0d121a",
                      border: isSel ? "1px solid #facc15" : "1px solid #222a36",
                      fontSize: 10.5,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                      <span className={`badge ${isCut ? "badge-err" : "badge-ok"}`}>
                        {isCut ? "KHOÉT" : "KHỐI"}
                      </span>
                      <span style={{ color: "#eef2f6", fontWeight: 500 }}>{ENTITY_NAME_VI[ent.type]}</span>
                      {ent.exprs && Object.values(ent.exprs).some((v) => String(v || "").trim().length > 0) && (
                        <span
                          style={{
                            fontSize: 9,
                            padding: "0 4px",
                            borderRadius: 3,
                            background: "rgba(56,189,248,0.18)",
                            color: "#7dd3fc",
                            fontFamily: "monospace",
                          }}
                          title={Object.entries(ent.exprs).map(([k, v]) => `${k}=${v}`).join(", ")}
                        >
                          fx
                        </span>
                      )}
                      <span style={{ color: "#64748b" }}>{describeEntity(ent)}</span>
                    </div>
                    <button
                      className="tool-btn"
                      style={{ padding: "2px 4px" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateActiveEntities(activeSketch.entities.filter((item) => item.id !== ent.id));
                        setSelectedIds((prev) => prev.filter((id) => id !== ent.id));
                      }}
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {activeSketch && selectedIds.length === 1 && (() => {
            const selEnt = activeSketch.entities.find((e) => e.id === selectedIds[0]);
            if (!selEnt) return null;
            const canOffset = ["rect", "circle", "ellipse", "regular_polygon", "slot", "polygon"].includes(selEnt.type);
            const canFillet = selEnt.type === "rect" || selEnt.type === "polygon";
            if (!canOffset && !canFillet) return null;
            return (
              <div style={{ marginTop: 6, padding: 6, borderRadius: 5, background: "#0b111b", border: "1px solid #263143", display: "flex", flexDirection: "column", gap: 5 }}>
                <div style={{ fontSize: 10, color: "#7dd3fc", fontWeight: 600 }}>
                  Chỉnh biên dạng 2D ({ENTITY_NAME_VI[selEnt.type]})
                </div>
                {canOffset && (
                  <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                    <input
                      type="number"
                      className="input"
                      style={{ width: 54, padding: "2px 4px", fontSize: 10 }}
                      min={0.5}
                      step={0.5}
                      value={offsetDistMm}
                      onChange={(e) => setOffsetDistMm(Math.max(0.5, Number(e.target.value) || 0.5))}
                      title="Khoảng cách Offset (mm)"
                    />
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: 10, padding: "2px 5px", justifyContent: "center" }}
                      onClick={() => {
                        const off = offsetSketchEntity(selEnt, Math.abs(offsetDistMm), selEnt.op);
                        if (!off) {
                          onStatus("Không thể Offset ngoài cho biên dạng này.");
                          return;
                        }
                        onUpdateActiveEntities([...activeSketch.entities, off]);
                        setSelectedIds([off.id]);
                        onStatus(`Đã tạo Offset ngoài +${Math.abs(offsetDistMm)} mm`);
                      }}
                    >
                      Offset +{offsetDistMm}
                    </button>
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: 10, padding: "2px 5px", justifyContent: "center" }}
                      onClick={() => {
                        const off = offsetSketchEntity(selEnt, -Math.abs(offsetDistMm), "cut");
                        if (!off) {
                          onStatus("Khoảng cách Offset trong quá lớn so với kích thước hình.");
                          return;
                        }
                        onUpdateActiveEntities([...activeSketch.entities, off]);
                        setSelectedIds([off.id]);
                        onStatus(`Đã tạo Offset trong (Cắt) -${Math.abs(offsetDistMm)} mm`);
                      }}
                    >
                      Offset -{offsetDistMm}
                    </button>
                  </div>
                )}
                {canFillet && (
                  <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                    <span style={{ fontSize: 10, color: "#94a3b8" }}>R (mm)</span>
                    <input
                      type="number"
                      className="input"
                      style={{ width: 54, padding: "2px 4px", fontSize: 10 }}
                      min={0.5}
                      step={0.5}
                      value={filletRadiusMm}
                      onChange={(e) => setFilletRadiusMm(Math.max(0.5, Number(e.target.value) || 0.5))}
                    />
                    <button
                      className="btn btn-primary"
                      style={{ flex: 1, fontSize: 10, padding: "2px 6px", justifyContent: "center" }}
                      onClick={() => {
                        const fil = filletSketchEntity(selEnt, filletRadiusMm);
                        if (!fil) {
                          onStatus("Bán kính bo góc 2D không hợp lệ.");
                          return;
                        }
                        onUpdateActiveEntities(
                          activeSketch.entities.map((it) => (it.id === selEnt.id ? fil : it))
                        );
                        onStatus(`Đã bo góc 2D bán kính R=${filletRadiusMm} mm`);
                      }}
                    >
                      Bo góc 2D (Fillet)
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {activeSketch && activeSketch.entities.length >= 2 && (
            <div style={{ marginTop: 6, padding: 6, borderRadius: 5, background: "#0b111b", border: "1px solid rgba(245,158,11,0.38)", display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: 10, color: "#fde68a", fontWeight: 600 }}>
                Tổ hợp biên dạng 2D (Boolean / Trim)
              </div>
              <div style={{ fontSize: 9.5, color: "#94a3b8" }}>
                Shift+Click để chọn riêng (hình đầu là hình gốc khi Cắt hiệu), hoặc áp dụng cho tất cả.
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                <button
                  className="btn"
                  style={{ fontSize: 10, padding: "3px 5px", justifyContent: "center" }}
                  disabled={booleanBusy}
                  onClick={() => void handleBoolean2D("union")}
                >
                  Hợp biên (Union)
                </button>
                <button
                  className="btn"
                  style={{ fontSize: 10, padding: "3px 5px", justifyContent: "center" }}
                  disabled={booleanBusy}
                  onClick={() => void handleBoolean2D("subtract")}
                >
                  Cắt hiệu (Sub)
                </button>
                <button
                  className="btn"
                  style={{ fontSize: 10, padding: "3px 5px", justifyContent: "center" }}
                  disabled={booleanBusy}
                  onClick={() => void handleBoolean2D("intersect")}
                >
                  Phần giao (Int)
                </button>
                <button
                  className="btn"
                  style={{ fontSize: 10, padding: "3px 5px", justifyContent: "center" }}
                  disabled={booleanBusy}
                  onClick={() => void handleBoolean2D("xor")}
                >
                  Cắt giữa (XOR)
                </button>
              </div>
              <button
                className="btn"
                style={{ fontSize: 10, padding: "3px 6px", justifyContent: "center" }}
                disabled={booleanBusy}
                onClick={() => void handleJoinEntities()}
              >
                Nối nét kín (Join)
              </button>
            </div>
          )}

          {activeSketch && selectedIds.length >= 2 && (
            <div style={{ marginTop: 6, padding: 6, borderRadius: 5, background: "#0b111b", border: "1px solid rgba(56,189,248,0.45)", display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: 10, color: "#7dd3fc", fontWeight: 600 }}>
                Ràng buộc hình học 2D ({selectedIds.length} đối tượng — giữ gốc hình đầu)
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                {(
                  [
                    ["concentric", "Đồng tâm"],
                    ["equal_size", "Bằng kích thước"],
                    ["align_h", "Thẳng ngang Y"],
                    ["align_v", "Thẳng dọc X"],
                  ] as const
                ).map(([kind, label]) => (
                  <button
                    key={kind}
                    className="btn"
                    style={{ fontSize: 10, padding: "3px 5px", justifyContent: "center" }}
                    onClick={() => {
                      const next = applyGeometricConstraint(activeSketch.entities, selectedIds, kind);
                      onUpdateActiveEntities(next);
                      onStatus(`Đã áp dụng ràng buộc 2D: ${label}`);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeSketch && selectedIds.length === 1 && (activePart.parameters?.length ?? 0) > 0 && (() => {
            const selEnt = activeSketch.entities.find((e) => e.id === selectedIds[0]);
            if (!selEnt) return null;
            const bindFields =
              selEnt.type === "rect"
                ? (["width", "height"] as const)
                : selEnt.type === "slot"
                ? (["length", "height"] as const)
                : selEnt.type === "circle" || selEnt.type === "regular_polygon"
                ? (["radius"] as const)
                : [];
            if (bindFields.length === 0) return null;
            const pEntries = (activePart.parameters ?? []).map((x) => ({ name: x.name, value: x.value_mm }));
            return (
              <div style={{ marginTop: 6, padding: 6, borderRadius: 5, background: "#0b111b", border: "1px solid #263143", display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ fontSize: 10, color: "#7dd3fc", fontWeight: 600 }}>
                  Gắn công thức fx cho hình đang chọn ({ENTITY_NAME_VI[selEnt.type]})
                </div>
                <div style={{ display: "flex", gap: 4 }}>
                  {bindFields.map((fld) => (
                    <label key={fld} className="field-label" style={{ flex: 1, fontSize: 9.5 }}>
                      <span>{fld}</span>
                      <input
                        className="input"
                        style={{ padding: "2px 4px", fontSize: 10 }}
                        placeholder="vd: plate_w"
                        value={selEnt.exprs?.[fld] ?? ""}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const nextExprs = { ...(selEnt.exprs ?? {}), [fld]: raw };
                          const val = raw.trim() ? evalParamExpr(raw, pEntries) : null;
                          onUpdateActiveEntities(
                            activeSketch.entities.map((it) =>
                              it.id === selEnt.id
                                ? {
                                    ...it,
                                    exprs: nextExprs,
                                    ...(val !== null && val > 0 ? { [fld]: Math.max(0.5, val) } : {}),
                                  }
                                : it
                            )
                          );
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>

        {/* 6. Bù Kerf DXF & Sang 3D */}
        <div className="section-card">
          <div className="section-title">
            <Scissors size={13} /> Xuất DXF & Dựng khối 3D
          </div>
          <label className="field-label">
            <span className="field-row">
              <span>Bù khe cắt Laser (Kerf)</span>
              <span className="num-val">{activePart.kerfMm.toFixed(2)} mm</span>
            </span>
            <input
              type="range"
              min={0.0}
              max={0.35}
              step={0.01}
              value={activePart.kerfMm}
              onChange={(e) => onChangeKerfMm(Number(e.target.value))}
            />
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11, color: "#cbd5e1" }}>
              <span>Độ dày đùn 3D (mm)</span>
              <input
                type="text"
                inputMode="decimal"
                className="input"
                style={{ width: 62, padding: "2px 6px", fontSize: 11, textAlign: "right" }}
                value={extrudeMmText}
                onChange={(e) => setExtrudeMmText(e.target.value)}
                onBlur={() => {
                  const v = parseFloat(extrudeMmText.replace(",", "."));
                  setExtrudeMmText(String(Number.isFinite(v) && v >= 0.5 ? v : primaryBossHeight));
                }}
              />
            </div>
            <div style={{ display: "flex", gap: 3 }}>
              {[2, 3, 5, 10, 20].map((v) => (
                <button
                  key={v}
                  className={`tool-btn ${Math.abs((parseFloat(extrudeMmText) || 0) - v) < 0.01 ? "active" : ""}`}
                  style={{ flex: 1, justifyContent: "center", padding: "2px 3px", fontSize: 10, border: "1px solid #263143" }}
                  onClick={() => setExtrudeMmText(String(v))}
                >
                  {v}mm
                </button>
              ))}
            </div>
          </div>
          <div className="btn-row">
            <button className="btn" style={{ flex: 1 }} onClick={onExportDxf}>
              <Download size={13} /> Xuất DXF
            </button>
            <button
              className="btn btn-primary"
              style={{ flex: 1.3 }}
              onClick={() => {
                const parsed = parseFloat(extrudeMmText.replace(",", "."));
                onGoTo3D(Number.isFinite(parsed) && parsed >= 0.5 ? parsed : undefined);
              }}
            >
              Dựng 3D <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </aside>

      <main className="viewport-pane" style={{ display: "flex", flexDirection: "column" }}>
        {pendingFaceSketch && pendingFaceSketch.sketchId === activePart.activeSketchId && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
              padding: "6px 12px",
              background: "rgba(14, 165, 233, 0.16)",
              borderBottom: "1px solid #38bdf8",
              fontSize: 11.5,
              flexShrink: 0,
            }}
          >
            <span style={{ color: "#e0f2fe", fontWeight: 600 }}>
              Đang vẽ phác thảo tự do trên <b style={{ color: "#7dd3fc" }}>{pendingFaceSketch.label}</b> — vẽ biên dạng 2D bất kỳ rồi hoàn tất để dựng lên mặt 3D
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#cbd5e1", fontSize: 11 }}>
                Dày / Sâu (mm)
                <input
                  type="number"
                  min={0.5}
                  step={1}
                  className="input"
                  style={{ width: 64, padding: "2px 5px", fontSize: 11 }}
                  value={faceSketchDepthMm}
                  onChange={(e) => setFaceSketchDepthMm(Math.max(0.5, Number(e.target.value)))}
                />
              </label>
              <button
                className="btn btn-primary"
                style={{ padding: "3px 9px", fontSize: 11 }}
                onClick={() => onFinishFaceSketch?.("boss", faceSketchDepthMm)}
              >
                Đùn khối lên mặt 3D
              </button>
              <button
                className="btn"
                style={{ padding: "3px 9px", fontSize: 11, borderColor: "#fb7185", color: "#fecdd3" }}
                onClick={() => onFinishFaceSketch?.("cut", faceSketchDepthMm)}
              >
                Khoét cắt vào mặt 3D
              </button>
              <button
                className="btn"
                style={{ padding: "3px 8px", fontSize: 11 }}
                onClick={() => onCancelFaceSketch?.()}
              >
                Hủy
              </button>
            </div>
          </div>
        )}
        {(activePart.stlOrthoViews || has3dMesh) && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              padding: "5px 12px",
              background: "#0f172a",
              borderBottom: "1px solid #222a36",
              fontSize: 11,
              flexShrink: 0,
            }}
          >
            <span style={{ color: "#94a3b8" }}>
              Bản vẽ kỹ thuật sản xuất chuẩn ISO:{" "}
              <b style={{ color: "#38bdf8" }}>3 Hình chiếu (Đứng / Cạnh / Bằng)</b> +{" "}
              <b style={{ color: "#86efac" }}>1 Hình chiếu trục đo 3D</b> +{" "}
              <b style={{ color: "#fbbf24" }}>Nét khuất &amp; Kích thước lỗ 3D</b>
            </span>
            <div className="segmented">
              <button
                className={`seg-btn ${viewMode === "ortho_3view" ? "active" : ""}`}
                style={{ padding: "2px 9px", fontSize: 10.5 }}
                onClick={openOrtho3View}
              >
                <Layers size={11} /> Bản vẽ kỹ thuật (3 Mặt + 3D)
              </button>
              <button
                className={`seg-btn ${viewMode === "sketch" ? "active" : ""}`}
                style={{ padding: "2px 9px", fontSize: 10.5 }}
                onClick={() => setViewMode("sketch")}
              >
                <PenTool size={11} /> Sửa phác thảo 2D
              </button>
            </div>
          </div>
        )}
        <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
        {viewMode === "ortho_3view" && effectiveOrthoViews ? (
          <OrthoThreeViewSheet
            partName={activePart.name}
            partColor={activePart.color}
            materialId={activePart.materialId}
            process={activePart.process}
            templateId={activePart.mjcfSourceTemplateId || "microduck_official"}
            meshKey={activePart.importedMeshKey}
            meshVertices={cadResponse?.vertices}
            meshIndices={cadResponse?.indices}
            physics={cadResponse?.physics ?? activePart.originalStlResponse?.physics ?? null}
            orthoViews={effectiveOrthoViews}
            unit={unit}
            titleBlock={titleBlock}
            onEditViewInAutoCad={(viewId) => {
              const target = activePart.sketches.find((s) => s.id.endsWith(`_${viewId}`));
              if (target) onSelectSketch(target.id);
              setViewMode("sketch");
            }}
            onStatus={onStatus}
          />
        ) : viewMode === "blueprint" ? (
          <Drawing2DPreview
            drawing={cadResponse?.drawing_2d ?? null}
            holeSpec={cadResponse?.hole_spec}
            materialId={activePart.materialId}
            processName={cadResponse?.dfm_report?.process_name ?? "Cắt 2D"}
            onExportDxf={onExportDxf}
          />
        ) : activeSketch ? (
          <SketchCanvas
            sketch={activeSketch}
            selectedIds={selectedIds}
            onSelectIds={setSelectedIds}
            activeThreadSize={threadSize}
            activeHoleFit={holeFit}
            unit={unit}
            paperSheet={paperSheet}
            titleBlock={titleBlock}
            partName={activePart.name}
            materialName={activePart.materialId}
            onUpdateEntities={onUpdateActiveEntities}
            onBuild3D={onGoTo3D}
            onRunBoolean2D={(op) => void handleBoolean2D(op)}
            onTrimAtPoint={(pt) => void handleTrimAtPoint(pt)}
            onJoinEntities={() => void handleJoinEntities()}
            booleanBusy={booleanBusy}
            topology={topology}
            onTrimSegment={(pt) => void handleTrimSegment(pt)}
            onExtendAtPoint={(pt) => void handleExtendAtPoint(pt)}
            onApplyRegions={(rids, mode) => void handleApplyRegions(rids, mode)}
          />
        ) : null}
        </div>
      </main>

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
