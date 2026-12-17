import { useMemo, useState } from "react";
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
  FlipHorizontal2,
  FolderOpen,
  Hammer,
  Layers,
  Maximize2,
  Package,
  Plus,
  RefreshCw,
  RotateCw,
  Ruler,
  Save,
  Scissors,
  Settings2,
  Square,
  Target,
  Trash2,
} from "lucide-react";
import {
  CadViewport,
  CaliperMeasurement,
  CameraPreset,
  DisplayStyle,
  SectionAxis,
} from "./CadViewport";
import { FastenerLibraryModal, MaterialLibraryModal } from "./LibraryDrawers";
import type {
  CadFeature,
  CadFeatureType,
  CadMeshData,
  CadPartDocument,
  CadResponse,
  CadStandardsResponse,
  LibraryAccessoryItem,
  MaterialProfile,
  PhysicsInfo,
  PlacedAccessoryInstance,
} from "../types/robocad";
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
  onSendToAssembly: (part: CadPartDocument) => void;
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
  onSendToAssembly,
}: Props) {
  const sketches = activePart.sketches;
  const activeSketchId = activePart.activeSketchId;
  const features = activePart.features;
  const placedAccessories = activePart.placedAccessories;

  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(
    features[0]?.id ?? null
  );
  const [selectedFace, setSelectedFace] = useState<number | null>(null);
  const [showAccessories, setShowAccessories] = useState(true);
  const [pickAccessoryId, setPickAccessoryId] = useState<string>(libraryItems[0]?.id ?? "shcs_m3x10");
  const [sectionAxis, setSectionAxis] = useState<SectionAxis>("off");
  const [sectionOffset, setSectionOffset] = useState(0);
  const [caliperEnabled, setCaliperEnabled] = useState(false);
  const [caliper, setCaliper] = useState<CaliperMeasurement>({ p1: null, p2: null });
  const [drillClickActive, setDrillClickActive] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("iso");
  const [cameraPresetTick, setCameraPresetTick] = useState(0);
  const [displayStyle, setDisplayStyle] = useState<DisplayStyle>("shaded_edges");

  // Inline library modals right inside SolidWorks Tab 2
  const [showMaterialModal, setShowMaterialModal] = useState(false);
  const [showFastenerModal, setShowFastenerModal] = useState(false);

  const selectedFeature = useMemo(
    () => features.find((f) => f.id === selectedFeatureId) ?? features[features.length - 1] ?? null,
    [features, selectedFeatureId]
  );

  const updateFeatures = (next: CadFeature[]) => onPatchActivePart({ features: next });
  const updatePlacedAccessories = (next: PlacedAccessoryInstance[]) =>
    onPatchActivePart({ placedAccessories: next });

  const triggerCamera = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraPresetTick((t) => t + 1);
  };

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
          <button className="btn" style={{ padding: "5px 9px" }} onClick={() => addFeature("extrude_boss")}>
            <Box size={13} color="#38bdf8" /> Đùn khối
          </button>
          <button className="btn" style={{ padding: "5px 9px" }} onClick={() => addFeature("revolve_boss")}>
            <RotateCw size={13} color="#a78bfa" /> Quay tròn
          </button>
          <button className="btn" style={{ padding: "5px 9px" }} onClick={() => addFeature("extrude_cut")}>
            <Scissors size={13} color="#fb7185" /> Cắt đùn
          </button>
          <button
            className={`btn ${drillClickActive ? "btn-primary" : ""}`}
            style={{ padding: "5px 9px" }}
            onClick={() => addFeature("hole_wizard")}
          >
            <Crosshair size={13} /> Khoan lỗ ISO
          </button>
          <span className="tool-divider" />
          <button className="btn" style={{ padding: "5px 9px" }} onClick={() => addFeature("fillet")}>Bo tròn</button>
          <button className="btn" style={{ padding: "5px 9px" }} onClick={() => addFeature("chamfer")}>Vát mép</button>
          <button className="btn" style={{ padding: "5px 9px" }} onClick={() => addFeature("shell")}>
            <Square size={12} /> Rút rỗng
          </button>
          <button className="btn" style={{ padding: "5px 9px" }} onClick={() => addFeature("mirror")}>
            <FlipHorizontal2 size={13} /> Đối xứng
          </button>
        </div>

        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
          <div className="segmented">
            <button className={`seg-btn ${cameraPreset === "iso" ? "active" : ""}`} style={{ padding: "3px 7px", fontSize: 11 }} onClick={() => triggerCamera("iso")}>Iso</button>
            <button className={`seg-btn ${cameraPreset === "top" ? "active" : ""}`} style={{ padding: "3px 7px", fontSize: 11 }} onClick={() => triggerCamera("top")}>Trên</button>
            <button className={`seg-btn ${cameraPreset === "front" ? "active" : ""}`} style={{ padding: "3px 7px", fontSize: 11 }} onClick={() => triggerCamera("front")}>Trước</button>
            <button className={`seg-btn ${cameraPreset === "right" ? "active" : ""}`} style={{ padding: "3px 7px", fontSize: 11 }} onClick={() => triggerCamera("right")}>Phải</button>
          </div>
          <button className="tool-btn" title="Căn giữa mô hình 3D" onClick={() => triggerCamera("iso")}>
            <Maximize2 size={12} /> Căn giữa
          </button>
          <button className="tool-btn" title="Dựng lại 3D" onClick={onRebuild}>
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
            <option value="wireframe">Khung dây</option>
          </select>
          <span className="tool-divider" />
          <button
            className={`tool-btn ${!caliperEnabled && !drillClickActive ? "active" : ""}`}
            onClick={() => {
              setCaliperEnabled(false);
              setDrillClickActive(false);
            }}
          >
            <Target size={12} /> Chọn mặt
          </button>
          <button
            className={`tool-btn ${caliperEnabled ? "active" : ""}`}
            onClick={() => {
              setCaliperEnabled((v) => !v);
              setDrillClickActive(false);
              setCaliper({ p1: null, p2: null });
            }}
          >
            <Ruler size={12} /> Thước đo
          </button>
          <button
            className={`tool-btn ${sectionAxis !== "off" ? "active" : ""}`}
            onClick={() =>
              setSectionAxis((prev) =>
                prev === "off" ? "X" : prev === "X" ? "Y" : prev === "Y" ? "Z" : "off"
              )
            }
          >
            <Scissors size={12} /> Cắt: {sectionAxis === "off" ? "Tắt" : sectionAxis}
          </button>
          {sectionAxis !== "off" && (
            <input
              type="range"
              min={-100}
              max={100}
              value={sectionOffset}
              onChange={(e) => setSectionOffset(Number(e.target.value))}
              style={{ width: 72 }}
            />
          )}
          <button
            className={`tool-btn ${showAccessories ? "active" : ""}`}
            onClick={() => setShowAccessories((v) => !v)}
          >
            <Package size={12} /> Phụ kiện ({placedAccessories.length})
          </button>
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
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap", maxHeight: 116, overflowY: "auto" }}>
              {parts.map((p) => (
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
                    ? "Đang hiển thị khối STL gốc GitHub (pollen-robotics/microduck_rl)"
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
                    <label className="field-label" style={{ width: 84 }}>
                      <span>Mặt phẳng</span>
                      <select
                        className="select"
                        value={selectedFeature.plane ?? "XY"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { plane: e.target.value as "XY" | "XZ" | "YZ" })
                        }
                      >
                        <option value="XY">Đáy XY</option>
                        <option value="XZ">Trước XZ</option>
                        <option value="YZ">Phải YZ</option>
                      </select>
                    </label>
                  </div>
                  <div className="btn-row">
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Chiều cao đùn (mm)</span>
                      <input
                        type="number"
                        step={0.5}
                        className="input"
                        value={selectedFeature.height_mm ?? 5}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { height_mm: Math.max(0.5, Number(e.target.value)) })
                        }
                      />
                    </label>
                    <label className="field-label" style={{ flex: 1 }}>
                      <span>Dịch mặt phẳng (mm)</span>
                      <input
                        type="number"
                        step={0.5}
                        className="input"
                        value={selectedFeature.z_offset_mm ?? 0}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { z_offset_mm: Number(e.target.value) })
                        }
                      />
                    </label>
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
                    <label className="field-label" style={{ width: 84 }}>
                      <span>Hướng cắt</span>
                      <select
                        className="select"
                        value={selectedFeature.plane ?? "XY"}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { plane: e.target.value as "XY" | "XZ" | "YZ" })
                        }
                      >
                        <option value="XY">Từ trên Z</option>
                        <option value="XZ">Từ trước Y</option>
                        <option value="YZ">Từ phải X</option>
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
                      <input
                        type="number"
                        step={0.5}
                        className="input"
                        value={selectedFeature.depth_mm ?? 4}
                        onChange={(e) =>
                          patchFeature(selectedFeature.id, { depth_mm: Math.max(0.5, Number(e.target.value)) })
                        }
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
                <div className="btn-row">
                  <label className="field-label" style={{ width: 95 }}>
                    <span>Bán kính R (mm)</span>
                    <input
                      type="number"
                      step={0.5}
                      className="input"
                      value={selectedFeature.radius_mm ?? 2}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, { radius_mm: Math.max(0.2, Number(e.target.value)) })
                      }
                    />
                  </label>
                  <label className="field-label" style={{ flex: 1 }}>
                    <span>Nhóm cạnh bo</span>
                    <select
                      className="select"
                      value={selectedFeature.edges ?? "vertical"}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, {
                          edges: e.target.value as "vertical" | "top" | "bottom",
                        })
                      }
                    >
                      <option value="vertical">Cạnh đứng (Z)</option>
                      <option value="top">Cạnh mặt trên</option>
                      <option value="bottom">Cạnh mặt đáy</option>
                    </select>
                  </label>
                </div>
              )}

              {selectedFeature.type === "chamfer" && (
                <div className="btn-row">
                  <label className="field-label" style={{ width: 95 }}>
                    <span>Khoảng vát (mm)</span>
                    <input
                      type="number"
                      step={0.2}
                      className="input"
                      value={selectedFeature.distance_mm ?? 1}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, { distance_mm: Math.max(0.2, Number(e.target.value)) })
                      }
                    />
                  </label>
                  <label className="field-label" style={{ flex: 1 }}>
                    <span>Nhóm cạnh vát</span>
                    <select
                      className="select"
                      value={selectedFeature.edges ?? "top"}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, {
                          edges: e.target.value as "vertical" | "top" | "bottom",
                        })
                      }
                    >
                      <option value="top">Cạnh mặt trên</option>
                      <option value="bottom">Cạnh mặt đáy</option>
                      <option value="vertical">Cạnh đứng (Z)</option>
                    </select>
                  </label>
                </div>
              )}

              {selectedFeature.type === "shell" && (
                <div className="btn-row">
                  <label className="field-label" style={{ width: 95 }}>
                    <span>Dày thành (mm)</span>
                    <input
                      type="number"
                      step={0.2}
                      className="input"
                      value={selectedFeature.wall_thickness_mm ?? 2.4}
                      onChange={(e) =>
                        patchFeature(selectedFeature.id, { wall_thickness_mm: Math.max(0.8, Number(e.target.value)) })
                      }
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
                Hãy vẽ biên dạng ở Tab 1 (Bản vẽ 2D) rồi bấm <b>Đùn khối</b> hoặc <b>Quay tròn</b> để tạo khối 3D.
              </div>
              <button className="btn btn-primary" onClick={onBackTo2D}>
                Mở Tab 1 — Bản vẽ 2D
              </button>
            </div>
          )}

          {drillClickActive && !engineError && !isEmpty3D && (
            <div className="overlay-card" style={{ borderColor: "#38bdf8", left: 12, right: "auto" }}>
              <div style={{ fontWeight: 600, color: "#38bdf8", marginBottom: 2 }}>
                Chế độ Khoan lỗ trực tiếp (Hole Wizard)
              </div>
              <div style={{ fontSize: 11, color: "#cbd5e1" }}>
                Nhấp trực tiếp lên mặt khối 3D để đặt tâm lỗ <b>{selectedFeature?.thread_size ?? threadSize}</b>.
              </div>
            </div>
          )}

          {caliperEnabled && (
            <div className="overlay-card">
              <div style={{ fontWeight: 600, color: "#fb7185", marginBottom: 4 }}>
                Thước đo nhanh 3D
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
            onSelectFace={setSelectedFace}
            heatmapMode="none"
            heatmapValues={null}
            sectionAxis={sectionAxis}
            sectionOffset={sectionOffset}
            caliperEnabled={caliperEnabled}
            caliper={caliper}
            onCaliperPick={handleCaliperPick}
            drillModeEnabled={drillClickActive}
            onDrillPick={handleDrillPick3D}
            cameraPreset={cameraPreset}
            cameraPresetTick={cameraPresetTick}
            focusCenter={physics?.com_mm}
            focusSize={focusSize}
            showComAndSupport={false}
          />
        </main>
      </div>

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
