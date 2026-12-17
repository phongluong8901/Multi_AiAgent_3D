import {
  Eye,
  EyeOff,
  FolderOpen,
  Layers,
  PenTool,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  CadFeature,
  CadFeatureType,
  CadSketch,
} from "../types/robocad";

export interface StarterCadDoc {
  id: string;
  label: string;
  sketches: CadSketch[];
  features: CadFeature[];
}

export const STARTER_CAD_DOCS: StarterCadDoc[] = [
  {
    id: "rover_chassis",
    label: "Khung gầm Rover tự do (Có thể chỉnh sửa)",
    sketches: [
      {
        id: "sk_base",
        name: "Phác thảo 1 — Khung đế",
        entities: [
          { id: "e_body", type: "rect", op: "add", x: 0, y: 0, width: 140, height: 90, corner_radius: 10 },
          { id: "e_slot", type: "slot", op: "cut", x: 0, y: 0, length: 44, height: 14, rotation_deg: 0 },
          { id: "e_h1", type: "iso_hole", op: "cut", x: 55, y: 32, thread_size: "M3", hole_fit: "clearance_normal" },
          { id: "e_h2", type: "iso_hole", op: "cut", x: -55, y: 32, thread_size: "M3", hole_fit: "clearance_normal" },
          { id: "e_h3", type: "iso_hole", op: "cut", x: 55, y: -32, thread_size: "M3", hole_fit: "clearance_normal" },
          { id: "e_h4", type: "iso_hole", op: "cut", x: -55, y: -32, thread_size: "M3", hole_fit: "clearance_normal" },
        ],
      },
      {
        id: "sk_boss",
        name: "Phác thảo 2 — Đế gắn cảm biến",
        entities: [
          { id: "e_ped", type: "circle", op: "add", x: 35, y: 0, radius: 14 },
          { id: "e_ped_h", type: "iso_hole", op: "cut", x: 35, y: 0, thread_size: "M3", hole_fit: "heat_set_insert" },
        ],
      },
    ],
    features: [
      {
        id: "f_ext1",
        name: "Đùn khối — Tấm đế chính",
        type: "extrude_boss",
        sketch_id: "sk_base",
        height_mm: 5,
        z_offset_mm: 0,
        symmetric: true,
        apply_sketch_cuts: true,
      },
      {
        id: "f_ext2",
        name: "Đùn khối — Trụ cảm biến",
        type: "extrude_boss",
        sketch_id: "sk_boss",
        height_mm: 8,
        z_offset_mm: 2.5,
        symmetric: false,
        apply_sketch_cuts: true,
        suppressed: false,
      },
    ],
  },
  {
    id: "robot_leg_link",
    label: "Thanh đòn chân Robot (Dogbone)",
    sketches: [
      {
        id: "sk_link",
        name: "Phác thảo 1 — Biên dạng chân",
        entities: [
          { id: "e_bar", type: "rect", op: "add", x: 0, y: 0, width: 100, height: 22, corner_radius: 2 },
          { id: "e_end1", type: "circle", op: "add", x: -50, y: 0, radius: 15 },
          { id: "e_end2", type: "circle", op: "add", x: 50, y: 0, radius: 15 },
          { id: "e_b1", type: "circle", op: "cut", x: -50, y: 0, radius: 6 },
          { id: "e_b2", type: "circle", op: "cut", x: 50, y: 0, radius: 6 },
          { id: "e_wslot", type: "slot", op: "cut", x: 0, y: 0, length: 54, height: 8, rotation_deg: 0 },
        ],
      },
    ],
    features: [
      {
        id: "f_link_ext",
        name: "Đùn khối — Thanh đòn 7 mm",
        type: "extrude_boss",
        sketch_id: "sk_link",
        height_mm: 7,
        z_offset_mm: 0,
        symmetric: true,
        apply_sketch_cuts: true,
      },
      {
        id: "f_link_ch",
        name: "Vát cạnh mặt trên",
        type: "chamfer",
        distance_mm: 0.8,
        edges: "top",
      },
    ],
  },
  {
    id: "custom_enclosure",
    label: "Vỏ hộp mạch rút rỗng (Shell)",
    sketches: [
      {
        id: "sk_box",
        name: "Phác thảo 1 — Biên dạng vỏ",
        entities: [
          { id: "e_outer", type: "rect", op: "add", x: 0, y: 0, width: 90, height: 60, corner_radius: 6 },
        ],
      },
    ],
    features: [
      {
        id: "f_box_ext",
        name: "Đùn khối — Hộp 24 mm",
        type: "extrude_boss",
        sketch_id: "sk_box",
        height_mm: 24,
        z_offset_mm: 0,
        symmetric: false,
        apply_sketch_cuts: true,
      },
      {
        id: "f_box_shell",
        name: "Rút rỗng thành 2.4 mm",
        type: "shell",
        wall_thickness_mm: 2.4,
      },
    ],
  },
  {
    id: "revolve_pulley",
    label: "Puly / Bánh đai quay tròn (Revolve 360°)",
    sketches: [
      {
        id: "sk_rev",
        name: "Phác thảo 1 — Tiết diện Puly (X > 0)",
        entities: [
          {
            id: "e_prof",
            type: "polygon",
            op: "add",
            points: [
              [6, 0],
              [28, 0],
              [28, 3],
              [23, 3],
              [23, 13],
              [28, 13],
              [28, 16],
              [14, 16],
              [14, 22],
              [6, 22],
            ],
          },
        ],
      },
    ],
    features: [
      {
        id: "f_rev1",
        name: "Quay tròn 360° (Trục Z)",
        type: "revolve_boss",
        sketch_id: "sk_rev",
        angle_deg: 360,
        revolve_axis: "Z",
      },
    ],
  },
  {
    id: "l_bracket_multiplane",
    label: "Ke góc L đa mặt phẳng (XY + XZ + Khoan mặt bên)",
    sketches: [
      {
        id: "sk_floor",
        name: "Phác thảo 1 — Mặt đáy (XY)",
        entities: [
          { id: "e_base", type: "rect", op: "add", x: 0, y: 0, width: 70, height: 40, corner_radius: 4 },
          { id: "e_bh1", type: "iso_hole", op: "cut", x: 18, y: 10, thread_size: "M3", hole_fit: "clearance_normal" },
          { id: "e_bh2", type: "iso_hole", op: "cut", x: 18, y: -10, thread_size: "M3", hole_fit: "clearance_normal" },
        ],
      },
      {
        id: "sk_wall",
        name: "Phác thảo 2 — Vách đứng (YZ)",
        entities: [
          { id: "e_wall", type: "rect", op: "add", x: 0, y: 24, width: 40, height: 48, corner_radius: 4 },
        ],
      },
    ],
    features: [
      {
        id: "f_base",
        name: "Đùn khối — Mặt đáy (XY)",
        type: "extrude_boss",
        sketch_id: "sk_floor",
        plane: "XY",
        height_mm: 5,
        z_offset_mm: 0,
        symmetric: false,
        apply_sketch_cuts: true,
      },
      {
        id: "f_wall",
        name: "Đùn khối — Vách đứng (YZ)",
        type: "extrude_boss",
        sketch_id: "sk_wall",
        plane: "YZ",
        height_mm: 5,
        z_offset_mm: -35,
        symmetric: false,
        apply_sketch_cuts: true,
      },
      {
        id: "f_side_holes",
        name: "Khoan lỗ M4 mặt bên (+X)",
        type: "hole_wizard",
        thread_size: "M4",
        hole_fit: "clearance_normal",
        face: "right",
        through_all: true,
        points: [
          [-10, 30],
          [10, 30],
        ],
      },
    ],
  },
  {
    id: "blank",
    label: "Bản vẽ trống (Tự vẽ từ đầu)",
    sketches: [
      {
        id: "sk_1",
        name: "Phác thảo 1",
        entities: [],
      },
    ],
    features: [
      {
        id: "f_ext1",
        name: "Đùn khối 1",
        type: "extrude_boss",
        sketch_id: "sk_1",
        height_mm: 5,
        z_offset_mm: 0,
        symmetric: true,
        apply_sketch_cuts: true,
      },
    ],
  },
];

const STATUS_VI: Record<string, string> = {
  OK: "ĐẠT",
  WARN: "CẢNH BÁO",
  ERROR: "LỖI",
  SUPPRESSED: "TẠM ẨN",
};

interface Props {
  sketches: CadSketch[];
  activeSketchId: string;
  features: CadFeature[];
  featureLog?: Array<{ id: string; type: string; status: string; message: string }>;
  onSelectSketch: (id: string) => void;
  onAddSketch: () => void;
  onLoadStarter: (doc: StarterCadDoc) => void;
  onUpdateFeatures: (features: CadFeature[]) => void;
  onOpenSketchView: () => void;
}

export function CadDesignerPanel({
  sketches,
  activeSketchId,
  features,
  featureLog = [],
  onSelectSketch,
  onAddSketch,
  onLoadStarter,
  onUpdateFeatures,
  onOpenSketchView,
}: Props) {
  const addFeature = (type: CadFeatureType) => {
    const id = `f_${Math.random().toString(36).slice(2, 6)}`;
    let next: CadFeature;
    if (type === "extrude_boss") {
      next = {
        id,
        name: `Đùn khối (${sketches.find((s) => s.id === activeSketchId)?.name ?? activeSketchId})`,
        type,
        sketch_id: activeSketchId,
        height_mm: 6,
        z_offset_mm: 0,
        symmetric: false,
        apply_sketch_cuts: true,
      };
    } else if (type === "extrude_cut") {
      next = {
        id,
        name: "Cắt khoét",
        type,
        sketch_id: activeSketchId,
        through_all: true,
        depth_mm: 4,
      };
    } else if (type === "fillet") {
      next = { id, name: "Bo tròn cạnh (Fillet)", type, radius_mm: 2.0, edges: "vertical" };
    } else if (type === "chamfer") {
      next = { id, name: "Vát mép (Chamfer)", type, distance_mm: 1.0, edges: "top" };
    } else if (type === "shell") {
      next = { id, name: "Rút rỗng (Shell)", type, wall_thickness_mm: 2.4 };
    } else {
      next = { id, name: "Đối xứng 3D (Mirror)", type, plane: "XZ" };
    }
    onUpdateFeatures([...features, next]);
  };

  const patchFeature = (id: string, patch: Partial<CadFeature>) => {
    onUpdateFeatures(features.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const removeFeature = (id: string) => {
    onUpdateFeatures(features.filter((f) => f.id !== id));
  };

  return (
    <>
      {/* Tài liệu khởi đầu */}
      <div className="section-card">
        <div className="section-title">
          <FolderOpen size={13} /> Mẫu khởi tạo nhanh
        </div>
        <select
          className="select"
          defaultValue=""
          onChange={(e) => {
            const found = STARTER_CAD_DOCS.find((d) => d.id === e.target.value);
            if (found) {
              onLoadStarter(structuredClone(found));
            }
          }}
        >
          <option value="" disabled>
            Chọn bản vẽ trống hoặc mẫu cơ sở...
          </option>
          {STARTER_CAD_DOCS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      {/* Danh sách Bản phác thảo 2D */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">
            <PenTool size={13} /> Phác thảo 2D ({sketches.length})
          </div>
          <button className="tool-btn" onClick={onAddSketch}>
            <Plus size={12} /> Thêm mới
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {sketches.map((sk) => {
            const active = sk.id === activeSketchId;
            return (
              <div
                key={sk.id}
                onClick={() => {
                  onSelectSketch(sk.id);
                  onOpenSketchView();
                }}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "6px 8px",
                  borderRadius: 6,
                  cursor: "pointer",
                  background: active ? "rgba(37, 99, 235, 0.14)" : "#0d121a",
                  border: active ? "1px solid rgba(56, 189, 248, 0.5)" : "1px solid #222a36",
                  fontSize: 12,
                }}
              >
                <span>
                  <b>{sk.name}</b>{" "}
                  <span style={{ color: "#64748b", fontSize: 11 }}>({sk.entities.length} nét)</span>
                </span>
                <span style={{ fontSize: 10.5, color: "#38bdf8", fontWeight: 500 }}>Mở vẽ</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cây thao tác 3D (Feature Tree) */}
      <div className="section-card">
        <div className="section-title">
          <Layers size={13} /> Cây thao tác 3D (Feature Tree)
        </div>

        <div className="btn-row">
          <button className="btn" style={{ padding: "4px 7px", fontSize: 11 }} onClick={() => addFeature("extrude_boss")}>
            + Đùn khối
          </button>
          <button className="btn" style={{ padding: "4px 7px", fontSize: 11 }} onClick={() => addFeature("extrude_cut")}>
            + Cắt khoét
          </button>
          <button className="btn" style={{ padding: "4px 7px", fontSize: 11 }} onClick={() => addFeature("fillet")}>
            + Bo góc
          </button>
          <button className="btn" style={{ padding: "4px 7px", fontSize: 11 }} onClick={() => addFeature("chamfer")}>
            + Vát mép
          </button>
          <button className="btn" style={{ padding: "4px 7px", fontSize: 11 }} onClick={() => addFeature("shell")}>
            + Rút rỗng
          </button>
          <button className="btn" style={{ padding: "4px 7px", fontSize: 11 }} onClick={() => addFeature("mirror")}>
            + Đối xứng
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {features.map((feat, idx) => {
            const log = featureLog.find((l) => l.id === feat.id);
            return (
              <div
                key={feat.id}
                style={{
                  background: "#0d121a",
                  border: "1px solid #222a36",
                  borderRadius: 6,
                  padding: "7px 8px",
                  opacity: feat.suppressed ? 0.5 : 1,
                }}
              >
                <div className="field-row" style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: "#eef2f6" }}>
                    {idx + 1}. {feat.name}
                  </span>
                  <div style={{ display: "flex", gap: 3, alignItems: "center" }}>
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
                      style={{ padding: "2px 4px" }}
                      title={feat.suppressed ? "Hiện lại bước này" : "Tạm ẩn bước này"}
                      onClick={() => patchFeature(feat.id, { suppressed: !feat.suppressed })}
                    >
                      {feat.suppressed ? <EyeOff size={12} /> : <Eye size={12} />}
                    </button>
                    <button
                      className="tool-btn"
                      style={{ padding: "2px 4px" }}
                      title="Xóa bước này"
                      onClick={() => removeFeature(feat.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                {(feat.type === "extrude_boss" || feat.type === "extrude_cut") && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 11 }}>
                    <select
                      className="select"
                      style={{ flex: 1, padding: "3px 5px", fontSize: 11 }}
                      value={feat.sketch_id ?? ""}
                      onChange={(e) => patchFeature(feat.id, { sketch_id: e.target.value })}
                    >
                      {sketches.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    {feat.type === "extrude_boss" ? (
                      <>
                        <label style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#94a3b8" }}>
                          Cao
                          <input
                            type="number"
                            className="input"
                            style={{ width: 50, padding: "3px 4px", fontSize: 11 }}
                            value={feat.height_mm ?? 5}
                            onChange={(e) => patchFeature(feat.id, { height_mm: Math.max(0.5, Number(e.target.value)) })}
                          />
                        </label>
                        <label style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#94a3b8" }}>
                          Z0
                          <input
                            type="number"
                            className="input"
                            style={{ width: 46, padding: "3px 4px", fontSize: 11 }}
                            value={feat.z_offset_mm ?? 0}
                            onChange={(e) => patchFeature(feat.id, { z_offset_mm: Number(e.target.value) })}
                          />
                        </label>
                      </>
                    ) : (
                      <>
                        <label className="check-row" style={{ fontSize: 11 }}>
                          <input
                            type="checkbox"
                            checked={feat.through_all ?? true}
                            onChange={(e) => patchFeature(feat.id, { through_all: e.target.checked })}
                          />
                          Xuyên suốt
                        </label>
                        {!(feat.through_all ?? true) && (
                          <input
                            type="number"
                            className="input"
                            style={{ width: 52, padding: "3px 4px", fontSize: 11 }}
                            value={feat.depth_mm ?? 4}
                            onChange={(e) => patchFeature(feat.id, { depth_mm: Math.max(0.5, Number(e.target.value)) })}
                          />
                        )}
                      </>
                    )}
                  </div>
                )}

                {feat.type === "fillet" && (
                  <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 11 }}>
                    <span style={{ color: "#94a3b8" }}>Bán kính R</span>
                    <input
                      type="number"
                      step={0.5}
                      className="input"
                      style={{ width: 56, padding: "3px 4px", fontSize: 11 }}
                      value={feat.radius_mm ?? 2}
                      onChange={(e) => patchFeature(feat.id, { radius_mm: Math.max(0.2, Number(e.target.value)) })}
                    />
                    <select
                      className="select"
                      style={{ flex: 1, padding: "3px 5px", fontSize: 11 }}
                      value={feat.edges ?? "vertical"}
                      onChange={(e) => patchFeature(feat.id, { edges: e.target.value as "vertical" | "top" | "bottom" })}
                    >
                      <option value="vertical">Cạnh đứng (Z)</option>
                      <option value="top">Cạnh mặt trên</option>
                      <option value="bottom">Cạnh mặt đáy</option>
                    </select>
                  </div>
                )}

                {feat.type === "chamfer" && (
                  <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 11 }}>
                    <span style={{ color: "#94a3b8" }}>Vát (mm)</span>
                    <input
                      type="number"
                      step={0.2}
                      className="input"
                      style={{ width: 56, padding: "3px 4px", fontSize: 11 }}
                      value={feat.distance_mm ?? 1}
                      onChange={(e) => patchFeature(feat.id, { distance_mm: Math.max(0.2, Number(e.target.value)) })}
                    />
                    <select
                      className="select"
                      style={{ flex: 1, padding: "3px 5px", fontSize: 11 }}
                      value={feat.edges ?? "top"}
                      onChange={(e) => patchFeature(feat.id, { edges: e.target.value as "vertical" | "top" | "bottom" })}
                    >
                      <option value="top">Cạnh mặt trên</option>
                      <option value="bottom">Cạnh mặt đáy</option>
                      <option value="vertical">Cạnh đứng (Z)</option>
                    </select>
                  </div>
                )}

                {feat.type === "shell" && (
                  <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 11 }}>
                    <span style={{ color: "#94a3b8" }}>Độ dày thành (mm)</span>
                    <input
                      type="number"
                      step={0.2}
                      className="input"
                      style={{ width: 64, padding: "3px 4px", fontSize: 11 }}
                      value={feat.wall_thickness_mm ?? 2.4}
                      onChange={(e) => patchFeature(feat.id, { wall_thickness_mm: Math.max(0.8, Number(e.target.value)) })}
                    />
                  </div>
                )}

                {feat.type === "mirror" && (
                  <select
                    className="select"
                    style={{ padding: "3px 5px", fontSize: 11 }}
                    value={feat.plane ?? "XZ"}
                    onChange={(e) => patchFeature(feat.id, { plane: e.target.value as "XZ" | "YZ" })}
                  >
                    <option value="XZ">Đối xứng qua mặt phẳng XZ</option>
                    <option value="YZ">Đối xứng qua mặt phẳng YZ</option>
                  </select>
                )}

                {log && log.status === "ERROR" && (
                  <div style={{ fontSize: 10.5, color: "#fca5a5", marginTop: 4 }}>{log.message}</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
