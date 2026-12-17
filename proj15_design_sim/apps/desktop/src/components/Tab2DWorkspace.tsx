import { useState } from "react";
import {
  ArrowRight,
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
  Settings2,
  Trash2,
} from "lucide-react";
import { Drawing2DPreview } from "./Drawing2DPreview";
import { FastenerLibraryModal } from "./LibraryDrawers";
import { SketchCanvas } from "./SketchCanvas";
import type {
  CadPartDocument,
  CadResponse,
  CadStandardsResponse,
  LibraryAccessoryItem,
  SketchEntity,
  SketchEntityOp,
} from "../types/robocad";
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
  regular_polygon: "Đa giác đều",
  slot: "Rãnh trượt",
  polygon: "Đa giác",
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
  onExportDxf: () => void;
  onGoTo3D: () => void;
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
  onExportDxf,
  onGoTo3D,
}: Props) {
  const [viewMode, setViewMode] = useState<"sketch" | "blueprint">("sketch");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showTitleBlockEditor, setShowTitleBlockEditor] = useState(false);
  const [showFastenerModal, setShowFastenerModal] = useState(false);
  const [selectedLibHoleId, setSelectedLibHoleId] = useState<string>(libraryItems[0]?.id ?? "shcs_m3x10");

  // Quick Add values stored in mm, displayed in active unit
  const [qType, setQType] = useState<"rect" | "circle" | "regular_polygon" | "slot" | "iso_hole">("rect");
  const [qOp, setQOp] = useState<SketchEntityOp>("add");
  const [qXMm, setQXMm] = useState<number>(0);
  const [qYMm, setQYMm] = useState<number>(0);
  const [qWMm, setQWMm] = useState<number>(100);
  const [qHMm, setQHMm] = useState<number>(60);
  const [qRMm, setQRMm] = useState<number>(20);
  const [qSides, setQSides] = useState<number>(6);

  const unitSpec = DISPLAY_UNITS[unit];
  const sketches = activePart.sketches;
  const activeSketch = sketches.find((s) => s.id === activePart.activeSketchId) ?? sketches[0];

  const handleQuickAdd = () => {
    if (!activeSketch) return;
    const id = `${qType}_${Math.random().toString(36).slice(2, 7)}`;
    let ent: SketchEntity;
    if (qType === "rect") {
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
      };
    } else if (qType === "circle") {
      ent = { id, type: "circle", op: qOp, x: qXMm, y: qYMm, radius: Math.max(0.5, qRMm) };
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
      ent = {
        id,
        type: "slot",
        op: qOp,
        x: qXMm,
        y: qYMm,
        length: Math.max(4, qWMm),
        height: Math.max(2, qHMm),
        rotation_deg: 0,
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
    if (e.type === "regular_polygon") return `${e.sides ?? 6} cạnh R=${formatUnit(e.radius ?? 0, unit)}`;
    if (e.type === "slot") return `${formatUnit(e.length ?? 0, unit)} x ${formatUnit(e.height ?? 0, unit)}`;
    if (e.type === "polygon") return `${e.points?.length ?? 0} đỉnh`;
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
          <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 168, overflowY: "auto" }}>
            {parts.map((p) => {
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
              style={{ flex: 1, justifyContent: "center" }}
              onClick={() => setViewMode("sketch")}
            >
              <PenTool size={12} /> Vẽ CAD 2D
            </button>
            <button
              className={`seg-btn ${viewMode === "blueprint" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center" }}
              onClick={() => setViewMode("blueprint")}
            >
              <Eye size={12} /> Bản vẽ cắt DXF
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

          {(qType === "rect" || qType === "slot") && (
            <div className="btn-row">
              <label className="field-label" style={{ flex: 1 }}>
                <span>{qType === "rect" ? "Dài" : "Dài rãnh"} ({unitSpec.label})</span>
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
        </div>

        {/* 5. Phác thảo & Đối tượng */}
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">
              Bản phác thảo ({sketches.length})
            </div>
            <button className="tool-btn" onClick={onAddSketch}>
              <Plus size={12} /> Thêm Sketch
            </button>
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
          <div className="btn-row">
            <button className="btn" style={{ flex: 1 }} onClick={onExportDxf}>
              <Download size={13} /> Xuất DXF
            </button>
            <button className="btn btn-primary" style={{ flex: 1.3 }} onClick={onGoTo3D}>
              Dựng 3D <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </aside>

      <main className="viewport-pane">
        {viewMode === "blueprint" ? (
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
          />
        ) : null}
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
