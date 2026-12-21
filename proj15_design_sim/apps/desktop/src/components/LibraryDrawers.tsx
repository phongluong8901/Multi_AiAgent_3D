import { useEffect, useState } from "react";
import { Box, CheckCircle2, Download, ExternalLink, FileUp, FolderOpen, Layers, PenTool, Plus, Save, Search, Trash2, X } from "lucide-react";
import type { FullRobotTemplate } from "../data/robotTemplates";
import type {
  CadMeshData,
  HardwarePartManifest,
  ImportedTemplateCatalogItem,
  LibraryAccessoryItem,
  MaterialProfile,
  SavedProjectSummary,
} from "../types/robocad";

export interface TemplateLoadOptions {
  mode: "replace" | "merge";
  pose: string;
  includeCadParts: boolean;
  includeWires: boolean;
}

import { API_BASE } from "../utils/desktopBridge";

const BLANK_ACCESSORY: LibraryAccessoryItem = {
  id: "custom_part_1",
  name: "Phụ kiện mới",
  category: "bolt",
  shape: "shcs_bolt",
  standard: "Custom",
  thread_size: "M3",
  nominal_d_mm: 3.0,
  length_mm: 12.0,
  head_d_mm: 5.5,
  head_h_mm: 3.0,
  hole_clearance_mm: 3.4,
  hole_tap_mm: 2.5,
  hole_counterbore_d_mm: 6.2,
  hole_counterbore_depth_mm: 3.3,
  mass_g: 1.0,
  unit_price_usd: 0.06,
  color: "#64748b",
  notes: "",
};

const BLANK_MATERIAL: MaterialProfile = {
  category: "3d_print_plastic",
  processes: ["3d_print_fdm"],
  density_g_cm3: 1.24,
  E_xy_mpa: 3000,
  E_z_mpa: 1800,
  yield_xy_mpa: 45,
  yield_z_mpa: 22,
  fatigue_limit_mpa: 14,
  tg_celsius: 65,
  thermal_conductivity_w_mk: 0.16,
  friction_sliding: 0.35,
  tolerance_hole_mm: 0.2,
  kerf_mm: 0.0,
  calibration_mass_factor: 1.0,
  cost_per_kg_usd: 20,
};

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(3, 7, 14, 0.78)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: "min(960px, 95vw)",
          height: "min(640px, 88vh)",
          background: "#11161f",
          border: "1px solid #323d4e",
          borderRadius: 10,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.6)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "10px 14px",
            borderBottom: "1px solid #222a36",
            background: "#171d28",
          }}
        >
          <span style={{ fontWeight: 700, fontSize: 13.5, color: "#eef2f6" }}>{title}</span>
          <button className="tool-btn" onClick={onClose}>
            <X size={15} /> Đóng
          </button>
        </div>
        <div style={{ flex: 1, display: "flex", minHeight: 0 }}>{children}</div>
      </div>
    </div>
  );
}

/* ---------- 1. Modal Thư viện Đinh vít & Phụ kiện (dùng trong Tab 1 & Tab 2) ---------- */
export function FastenerLibraryModal({
  items,
  onClose,
  onRefresh,
  onStatus,
}: {
  items: LibraryAccessoryItem[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onStatus: (m: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>(items[0]?.id ?? "");
  const [edit, setEdit] = useState<LibraryAccessoryItem>(items[0] ?? BLANK_ACCESSORY);

  useEffect(() => {
    const f = items.find((i) => i.id === selectedId);
    if (f) setEdit({ ...f });
  }, [items, selectedId]);

  const filtered = items.filter((i) => {
    const q = search.trim().toLowerCase();
    return !q || i.name.toLowerCase().includes(q) || i.thread_size.toLowerCase().includes(q) || i.id.toLowerCase().includes(q);
  });

  const saveItem = async () => {
    const res = await fetch(`${API_BASE}/api/library/fasteners`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(edit),
    });
    if (res.ok) {
      await onRefresh();
      setSelectedId(edit.id);
      onStatus(`Đã lưu phụ kiện "${edit.name}" vào thư viện`);
    }
  };

  const deleteItem = async () => {
    const res = await fetch(`${API_BASE}/api/library/fasteners/${edit.id}`, { method: "DELETE" });
    if (res.ok) {
      await onRefresh();
      setSelectedId("");
      onStatus(`Đã xóa "${edit.id}"`);
    }
  };

  return (
    <ModalShell title="Thư viện Đinh vít, Lỗ chuẩn & Phụ kiện cơ khí (Thêm / Chỉnh sửa)" onClose={onClose}>
      <div style={{ width: 290, borderRight: "1px solid #222a36", padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", gap: 6 }}>
          <div style={{ position: "relative", flex: 1 }}>
            <Search size={12} style={{ position: "absolute", left: 8, top: 8, color: "#64748b" }} />
            <input className="input" style={{ paddingLeft: 24 }} placeholder="Tìm M3, 608ZZ..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button
            className="btn btn-primary"
            onClick={() => {
              const id = `custom_${Date.now().toString(36).slice(-4)}`;
              setSelectedId(id);
              setEdit({ ...BLANK_ACCESSORY, id });
            }}
          >
            <Plus size={13} />
          </button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
          {filtered.map((it) => (
            <div
              key={it.id}
              onClick={() => setSelectedId(it.id)}
              style={{
                padding: "7px 8px",
                borderRadius: 6,
                cursor: "pointer",
                background: it.id === selectedId ? "rgba(37, 99, 235, 0.16)" : "#0d121a",
                border: it.id === selectedId ? "1px solid #38bdf8" : "1px solid #222a36",
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 11.5 }}>{it.name}</div>
              <div style={{ fontSize: 10.5, color: "#94a3b8" }}>
                {it.thread_size} | Lỗ xuyên: {it.hole_clearance_mm} mm | {it.mass_g} g
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ flex: 1, padding: 14, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="field-row">
          <span style={{ fontWeight: 600, color: "#38bdf8" }}>Thông số phụ kiện: {edit.id}</span>
          <div className="btn-row">
            <button className="btn" onClick={deleteItem}><Trash2 size={12} /> Xóa</button>
            <button className="btn btn-primary" onClick={saveItem}><Save size={12} /> Lưu thư viện</button>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 9 }}>
          <label className="field-label"><span>Mã ID</span><input className="input" value={edit.id} onChange={(e) => setEdit({ ...edit, id: e.target.value })} /></label>
          <label className="field-label" style={{ gridColumn: "span 2" }}><span>Tên hiển thị</span><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
          <label className="field-label">
            <span>Nhóm</span>
            <select className="select" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value as LibraryAccessoryItem["category"] })}>
              <option value="bolt">Bu-lông & Vít</option>
              <option value="nut_washer">Đai ốc & Vòng đệm</option>
              <option value="insert_standoff">Ống ren & Trụ đỡ</option>
              <option value="bearing_motion">Vòng bi & Truyền động</option>
              <option value="custom">Tùy chỉnh</option>
            </select>
          </label>
          <label className="field-label">
            <span>Hình 3D</span>
            <select className="select" value={edit.shape} onChange={(e) => setEdit({ ...edit, shape: e.target.value as LibraryAccessoryItem["shape"] })}>
              <option value="shcs_bolt">Bu-lông SHCS</option>
              <option value="bhcs_bolt">Vít đầu dù BHCS</option>
              <option value="fhcs_bolt">Vít côn FHCS</option>
              <option value="hex_nut">Đai ốc lục giác</option>
              <option value="flat_washer">Vòng đệm</option>
              <option value="t_nut">Ốc trượt 2020</option>
              <option value="heat_set_insert">Ống ren ép nhiệt</option>
              <option value="hex_standoff">Trụ Standoff</option>
              <option value="bearing">Vòng bi</option>
              <option value="coupler">Khớp nối trục</option>
              <option value="pulley">Puly đai</option>
            </select>
          </label>
          <label className="field-label"><span>Cỡ ren / Trục</span><input className="input" value={edit.thread_size} onChange={(e) => setEdit({ ...edit, thread_size: e.target.value })} /></label>
          <label className="field-label"><span>Đường kính thân (mm)</span><input type="number" step={0.1} className="input" value={edit.nominal_d_mm} onChange={(e) => setEdit({ ...edit, nominal_d_mm: Number(e.target.value) })} /></label>
          <label className="field-label"><span>Chiều dài / Dày (mm)</span><input type="number" step={0.5} className="input" value={edit.length_mm} onChange={(e) => setEdit({ ...edit, length_mm: Number(e.target.value) })} /></label>
          <label className="field-label"><span>Đường kính đầu / Ngoài (mm)</span><input type="number" step={0.1} className="input" value={edit.head_d_mm} onChange={(e) => setEdit({ ...edit, head_d_mm: Number(e.target.value) })} /></label>
          <label className="field-label"><span>Lỗ xuyên / Hốc lắp (mm)</span><input type="number" step={0.05} className="input" value={edit.hole_clearance_mm} onChange={(e) => setEdit({ ...edit, hole_clearance_mm: Number(e.target.value) })} /></label>
          <label className="field-label"><span>Khối lượng (g)</span><input type="number" step={0.05} className="input" value={edit.mass_g} onChange={(e) => setEdit({ ...edit, mass_g: Number(e.target.value) })} /></label>
          <label className="field-label"><span>Đơn giá (USD)</span><input type="number" step={0.01} className="input" value={edit.unit_price_usd} onChange={(e) => setEdit({ ...edit, unit_price_usd: Number(e.target.value) })} /></label>
          <label className="field-label" style={{ gridColumn: "span 3" }}><span>Ghi chú kỹ thuật</span><input className="input" value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></label>
        </div>
      </div>
    </ModalShell>
  );
}

/* ---------- 2. Modal Thư viện Vật liệu (dùng trong Tab 2 SolidWorks) ---------- */
export function MaterialLibraryModal({
  materials,
  onClose,
  onRefresh,
  onStatus,
}: {
  materials: Record<string, MaterialProfile>;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onStatus: (m: string) => void;
}) {
  const keys = Object.keys(materials);
  const [selectedId, setSelectedId] = useState(keys[0] ?? "PLA_Standard");
  const [editId, setEditId] = useState(keys[0] ?? "PLA_Standard");
  const [edit, setEdit] = useState<MaterialProfile>(materials[keys[0]] ?? BLANK_MATERIAL);

  useEffect(() => {
    if (selectedId && materials[selectedId]) {
      setEditId(selectedId);
      setEdit({ ...materials[selectedId] });
    }
  }, [selectedId, materials]);

  const saveMat = async () => {
    const clean = editId.trim().replace(/\s+/g, "_");
    if (!clean) return;
    const res = await fetch(`${API_BASE}/api/library/materials/${encodeURIComponent(clean)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(edit),
    });
    if (res.ok) {
      await onRefresh();
      setSelectedId(clean);
      onStatus(`Đã lưu vật liệu "${clean}"`);
    }
  };

  const deleteMat = async () => {
    const res = await fetch(`${API_BASE}/api/library/materials/${encodeURIComponent(editId)}`, { method: "DELETE" });
    if (res.ok) {
      await onRefresh();
      onStatus(`Đã xóa vật liệu "${editId}"`);
    }
  };

  return (
    <ModalShell title="Thư viện Vật liệu Chế tạo (In 3D, Cắt Laser/CNC, Kim loại)" onClose={onClose}>
      <div style={{ width: 260, borderRight: "1px solid #222a36", padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
        <button
          className="btn btn-primary"
          onClick={() => {
            const nid = `VatLieu_Moi_${keys.length + 1}`;
            setSelectedId(nid);
            setEditId(nid);
            setEdit({ ...BLANK_MATERIAL });
          }}
        >
          <Plus size={13} /> Thêm vật liệu mới
        </button>
        <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
          {keys.map((k) => (
            <div
              key={k}
              onClick={() => setSelectedId(k)}
              style={{
                padding: "7px 8px",
                borderRadius: 6,
                cursor: "pointer",
                background: k === selectedId ? "rgba(37, 99, 235, 0.16)" : "#0d121a",
                border: k === selectedId ? "1px solid #38bdf8" : "1px solid #222a36",
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 12 }}>{k}</div>
              <div style={{ fontSize: 10.5, color: "#94a3b8" }}>
                {materials[k].density_g_cm3} g/cm3 | Tg {materials[k].tg_celsius} C
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ flex: 1, padding: 14, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="field-row">
          <span style={{ fontWeight: 600, color: "#38bdf8" }}>Thông số cơ lý vật liệu</span>
          <div className="btn-row">
            <button className="btn" onClick={deleteMat}><Trash2 size={12} /> Xóa</button>
            <button className="btn btn-primary" onClick={saveMat}><Save size={12} /> Lưu vật liệu</button>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 9 }}>
          <label className="field-label" style={{ gridColumn: "span 2" }}><span>Tên mã vật liệu</span><input className="input" value={editId} onChange={(e) => setEditId(e.target.value)} /></label>
          <label className="field-label">
            <span>Nhóm</span>
            <select className="select" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>
              <option value="3d_print_plastic">Nhựa in 3D</option>
              <option value="sheet_cut">Tấm cắt 2D</option>
              <option value="metal_cnc">Kim loại CNC</option>
              <option value="elastomer">Cao su dẻo</option>
            </select>
          </label>
          <label className="field-label"><span>Khối lượng riêng (g/cm3)</span><input type="number" step={0.01} className="input" value={edit.density_g_cm3} onChange={(e) => setEdit({ ...edit, density_g_cm3: Number(e.target.value) })} /></label>
          <label className="field-label"><span>E_xy (MPa)</span><input type="number" className="input" value={edit.E_xy_mpa} onChange={(e) => setEdit({ ...edit, E_xy_mpa: Number(e.target.value) })} /></label>
          <label className="field-label"><span>E_z (MPa)</span><input type="number" className="input" value={edit.E_z_mpa} onChange={(e) => setEdit({ ...edit, E_z_mpa: Number(e.target.value) })} /></label>
          <label className="field-label"><span>Chảy XY (MPa)</span><input type="number" className="input" value={edit.yield_xy_mpa} onChange={(e) => setEdit({ ...edit, yield_xy_mpa: Number(e.target.value) })} /></label>
          <label className="field-label"><span>Chảy Z (MPa)</span><input type="number" className="input" value={edit.yield_z_mpa} onChange={(e) => setEdit({ ...edit, yield_z_mpa: Number(e.target.value) })} /></label>
          <label className="field-label"><span>Nhiệt mềm Tg (°C)</span><input type="number" className="input" value={edit.tg_celsius} onChange={(e) => setEdit({ ...edit, tg_celsius: Number(e.target.value) })} /></label>
          <label className="field-label"><span>Dung sai lỗ (mm)</span><input type="number" step={0.01} className="input" value={edit.tolerance_hole_mm} onChange={(e) => setEdit({ ...edit, tolerance_hole_mm: Number(e.target.value) })} /></label>
          <label className="field-label"><span>Kerf Laser (mm)</span><input type="number" step={0.01} className="input" value={edit.kerf_mm ?? 0} onChange={(e) => setEdit({ ...edit, kerf_mm: Number(e.target.value) })} /></label>
          <label className="field-label"><span>Đơn giá (USD/kg)</span><input type="number" step={0.5} className="input" value={edit.cost_per_kg_usd ?? 20} onChange={(e) => setEdit({ ...edit, cost_per_kg_usd: Number(e.target.value) })} /></label>
        </div>
      </div>
    </ModalShell>
  );
}

/* ---------- 3. Modal Thư viện Board & Động cơ (dùng trong Tab 3 Lắp ghép) ---------- */
export function HardwareLibraryModal({
  parts,
  onClose,
  onRefresh,
  onStatus,
}: {
  parts: HardwarePartManifest[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onStatus: (m: string) => void;
}) {
  const [selectedId, setSelectedId] = useState(parts[0]?.id ?? "");
  const [edit, setEdit] = useState<HardwarePartManifest>(
    parts[0] ?? {
      id: "custom_board_1",
      name: "Board mạch mới",
      category: "board",
      unit_price_usd: 10,
      dimensions_mm: { length: 50, width: 30, height: 12 },
      physics: { mass_kg: 0.015, com_mm: [0, 0, 0] },
      electrical_thermal: { heat_dissipation_w: 1.5 },
    }
  );

  useEffect(() => {
    const f = parts.find((p) => p.id === selectedId);
    if (f) setEdit(structuredClone(f));
  }, [parts, selectedId]);

  const savePart = async () => {
    const res = await fetch(`${API_BASE}/api/registry/parts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(edit),
    });
    if (res.ok) {
      await onRefresh();
      setSelectedId(edit.id);
      onStatus(`Đã lưu linh kiện "${edit.name}" vào thư viện phần cứng`);
    }
  };

  const deletePart = async () => {
    const res = await fetch(`${API_BASE}/api/registry/parts/${edit.id}`, { method: "DELETE" });
    if (res.ok) {
      await onRefresh();
      setSelectedId("");
      onStatus(`Đã xóa linh kiện "${edit.id}"`);
    }
  };

  return (
    <ModalShell title="Thư viện Board mạch, Động cơ, Servo & Pin (Thêm / Chỉnh sửa kích thước thật)" onClose={onClose}>
      <div style={{ width: 290, borderRight: "1px solid #222a36", padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
        <button
          className="btn btn-primary"
          onClick={() => {
            const nid = `custom_hw_${Date.now().toString(36).slice(-4)}`;
            setSelectedId(nid);
            setEdit({
              id: nid,
              name: "Board / Motor mới",
              category: "board",
              unit_price_usd: 10,
              dimensions_mm: { length: 50, width: 30, height: 14 },
              physics: { mass_kg: 0.02, com_mm: [0, 0, 0] },
              electrical_thermal: { heat_dissipation_w: 1.5 },
            });
          }}
        >
          <Plus size={13} /> Thêm Board / Motor mới
        </button>
        <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
          {parts.map((p) => (
            <div
              key={p.id}
              onClick={() => setSelectedId(p.id)}
              style={{
                padding: "7px 8px",
                borderRadius: 6,
                cursor: "pointer",
                background: p.id === selectedId ? "rgba(37, 99, 235, 0.16)" : "#0d121a",
                border: p.id === selectedId ? "1px solid #38bdf8" : "1px solid #222a36",
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 11.5 }}>{p.name}</div>
              <div style={{ fontSize: 10.5, color: "#94a3b8" }}>
                {p.dimensions_mm.length}x{p.dimensions_mm.width}x{p.dimensions_mm.height} mm | {(p.physics.mass_kg * 1000).toFixed(0)} g
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ flex: 1, padding: 14, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="field-row">
          <span style={{ fontWeight: 600, color: "#38bdf8" }}>Thông số kích thước & vật lý linh kiện</span>
          <div className="btn-row">
            <button className="btn" onClick={deletePart}><Trash2 size={12} /> Xóa</button>
            <button className="btn btn-primary" onClick={savePart}><Save size={12} /> Lưu linh kiện</button>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 9 }}>
          <label className="field-label"><span>Mã ID</span><input className="input" value={edit.id} onChange={(e) => setEdit({ ...edit, id: e.target.value })} /></label>
          <label className="field-label" style={{ gridColumn: "span 2" }}><span>Tên Board / Động cơ</span><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
          <label className="field-label">
            <span>Phân loại</span>
            <select className="select" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>
              <option value="board">Board mạch (ESP32 / Luckfox / OrangePi / RPi / Jetson)</option>
              <option value="motor">Động cơ (DC / NEMA17 / N20)</option>
              <option value="actuator">Servo (STS3215 / MG996R / SG90)</option>
              <option value="driver">Mạch Driver động cơ (L298N / TB6612)</option>
              <option value="sensor">Cảm biến (LiDAR / HC-SR04 / IMU / Camera)</option>
              <option value="frame">Khung & Gá (Nhôm 2020 / Gá chữ L)</option>
              <option value="battery">Pin / Nguồn</option>
              <option value="wheel">Bánh xe</option>
              <option value="bearing">Vòng bi</option>
            </select>
          </label>
          <label className="field-label"><span>Chiều dài X (mm)</span><input type="number" step={0.5} className="input" value={edit.dimensions_mm.length} onChange={(e) => setEdit({ ...edit, dimensions_mm: { ...edit.dimensions_mm, length: Number(e.target.value) } })} /></label>
          <label className="field-label"><span>Chiều rộng Y (mm)</span><input type="number" step={0.5} className="input" value={edit.dimensions_mm.width} onChange={(e) => setEdit({ ...edit, dimensions_mm: { ...edit.dimensions_mm, width: Number(e.target.value) } })} /></label>
          <label className="field-label"><span>Chiều cao Z (mm)</span><input type="number" step={0.5} className="input" value={edit.dimensions_mm.height} onChange={(e) => setEdit({ ...edit, dimensions_mm: { ...edit.dimensions_mm, height: Number(e.target.value) } })} /></label>
          <label className="field-label"><span>Khối lượng (gram)</span><input type="number" step={1} className="input" value={Number((edit.physics.mass_kg * 1000).toFixed(1))} onChange={(e) => setEdit({ ...edit, physics: { ...edit.physics, mass_kg: Number(e.target.value) / 1000 } })} /></label>
          <label className="field-label"><span>Công suất tỏa nhiệt (W)</span><input type="number" step={0.1} className="input" value={edit.electrical_thermal?.heat_dissipation_w ?? 1.0} onChange={(e) => setEdit({ ...edit, electrical_thermal: { ...edit.electrical_thermal, heat_dissipation_w: Number(e.target.value) } })} /></label>
          <label className="field-label"><span>Đơn giá (USD)</span><input type="number" step={0.5} className="input" value={edit.unit_price_usd ?? 5} onChange={(e) => setEdit({ ...edit, unit_price_usd: Number(e.target.value) })} /></label>
          <label className="field-label" style={{ gridColumn: "span 3" }}>
            <span>Nguồn Datasheet / Ghi chú kích thước chuẩn</span>
            <input className="input" value={edit.datasheet_source ?? ""} onChange={(e) => setEdit({ ...edit, datasheet_source: e.target.value })} />
          </label>
        </div>
      </div>
    </ModalShell>
  );
}

/* ---------- 4. Modal Nhập file 3D thật (.STEP / .STP / .STL) từ thư viện ngoài ---------- */
const EXTERNAL_CAD_SOURCES = [
  { name: "GrabCAD Library", url: "https://grabcad.com/library", desc: "Kho CAD 3D cộng đồng lớn nhất (ESP32, Raspberry Pi, Jetson, NEMA 17, LiDAR... tải dạng .STEP)" },
  { name: "TraceParts", url: "https://www.traceparts.com/", desc: "Mô hình STEP chính hãng từ nhà sản xuất (vòng bi, nhôm định hình 2020, gá động cơ, linh kiện cơ khí)" },
  { name: "McMaster-Carr", url: "https://www.mcmaster.com/", desc: "Bu-lông, đai ốc, ổ bi, trục vít, bánh răng chuẩn công nghiệp có file .STEP miễn phí từng chi tiết" },
  { name: "Raspberry Pi Mechanical STEP", url: "https://www.raspberrypi.com/documentation/computers/raspberry-pi.html", desc: "File STEP chính hãng từ Raspberry Pi Foundation" },
  { name: "KiCad Official 3D Models", url: "https://gitlab.com/kicad/libraries/kicad-packages3D", desc: "Thư viện STEP mã nguồn mở cho linh kiện điện tử & connector PCB" },
];

export function ExternalCadImportModal({
  onClose,
  onImported,
  onStatus,
}: {
  onClose: () => void;
  onImported: (manifest: HardwarePartManifest, mesh: CadMeshData | null) => Promise<void>;
  onStatus: (m: string) => void;
}) {
  const [importMode, setImportMode] = useState<"file" | "url">("file");
  const [file, setFile] = useState<File | null>(null);
  const [cadUrl, setCadUrl] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("board");
  const [massG, setMassG] = useState(25);
  const [heatW, setHeatW] = useState(1.0);
  const [priceUsd, setPriceUsd] = useState(10);
  const [sourceNote, setSourceNote] = useState("Tải từ GrabCAD / Manufacturer STEP");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleUpload = async () => {
    setBusy(true);
    setErr(null);
    try {
      let res: Response;
      if (importMode === "url") {
        if (!cadUrl.trim()) {
          throw new Error("Vui lòng dán đường dẫn URL trực tiếp tới file .step / .stp / .stl");
        }
        res = await fetch(`${API_BASE}/api/registry/parts/import-url`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: cadUrl.trim(),
            name: name.trim(),
            category,
            mass_g: massG,
            heat_w: heatW,
            unit_price_usd: priceUsd,
          }),
        });
      } else {
        if (!file) {
          throw new Error("Vui lòng chọn file .STEP, .STP hoặc .STL từ máy tính");
        }
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = "";
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
        }
        const b64 = btoa(binary);

        res = await fetch(`${API_BASE}/api/registry/parts/import-3d`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: file.name,
            content_base64: b64,
            name: name.trim() || file.name.replace(/\.(step|stp|stl)$/i, ""),
            category,
            mass_g: massG,
            heat_w: heatW,
            unit_price_usd: priceUsd,
            datasheet_source: sourceNote,
          }),
        });
      }
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt.slice(0, 220));
      }
      const data = await res.json();
      const manifest: HardwarePartManifest = data.manifest;
      const mesh: CadMeshData | null =
        Array.isArray(data.vertices) && data.vertices.length > 0
          ? { vertices: data.vertices, indices: data.indices, face_ranges: data.face_ranges ?? [] }
          : null;
      await onImported(manifest, mesh);
      onStatus(
        `Đã nhập file 3D "${manifest.name}" (${manifest.dimensions_mm.length}x${manifest.dimensions_mm.width}x${manifest.dimensions_mm.height} mm)`
      );
      onClose();
    } catch (e) {
      setErr(`Không nhập được file 3D: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title="Nhập mô hình 3D thật (.STEP / .STP / .STL) từ máy tính hoặc URL trực tiếp" onClose={onClose}>
      <div style={{ flex: 1.15, padding: 14, borderRight: "1px solid #222a36", overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="segmented" style={{ width: "100%" }}>
          <button className={`seg-btn ${importMode === "file" ? "active" : ""}`} style={{ flex: 1, justifyContent: "center" }} onClick={() => setImportMode("file")}>
            Chọn file từ máy (.STEP / .STL)
          </button>
          <button className={`seg-btn ${importMode === "url" ? "active" : ""}`} style={{ flex: 1, justifyContent: "center" }} onClick={() => setImportMode("url")}>
            Dán link URL trực tiếp (.STEP / .STL)
          </button>
        </div>

        {importMode === "file" ? (
          <label
            style={{
              border: "1px dashed #38bdf8",
              borderRadius: 8,
              padding: "14px 12px",
              textAlign: "center",
              background: "rgba(56, 189, 248, 0.06)",
              cursor: "pointer",
            }}
          >
            <FileUp size={20} color="#38bdf8" style={{ marginBottom: 4 }} />
            <div style={{ fontSize: 12, fontWeight: 600, color: "#eef2f6" }}>
              {file ? `Đã chọn: ${file.name} (${(file.size / 1024).toFixed(1)} KB)` : "Chọn file .STEP, .STP hoặc .STL"}
            </div>
            <div style={{ fontSize: 10.5, color: "#94a3b8", marginTop: 2 }}>
              OpenCascade tự động đo kích thước thật (mm) và lưu vào library/parts/
            </div>
            <input
              type="file"
              accept=".step,.stp,.stl"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                if (f && !name) setName(f.name.replace(/\.(step|stp|stl)$/i, ""));
              }}
            />
          </label>
        ) : (
          <label className="field-label">
            <span>URL trực tiếp tới file .step / .stl (VD: GitHub raw / Raspberry Pi / KiCad)</span>
            <input
              className="input"
              placeholder="https://raw.githubusercontent.com/.../part.step"
              value={cadUrl}
              onChange={(e) => setCadUrl(e.target.value)}
            />
          </label>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <label className="field-label" style={{ gridColumn: "span 2" }}>
            <span>Tên linh kiện hiển thị</span>
            <input className="input" placeholder="VD: Orange Pi 5 Pro / Motor 775 / LiDAR C1" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field-label">
            <span>Phân loại</span>
            <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="board">Board mạch</option>
              <option value="motor">Động cơ</option>
              <option value="actuator">Servo</option>
              <option value="driver">Driver động cơ</option>
              <option value="sensor">Cảm biến</option>
              <option value="frame">Khung / Gá</option>
              <option value="battery">Pin / Nguồn</option>
              <option value="wheel">Bánh xe</option>
            </select>
          </label>
          <label className="field-label">
            <span>Khối lượng (gram)</span>
            <input type="number" step={1} className="input" value={massG} onChange={(e) => setMassG(Number(e.target.value))} />
          </label>
          <label className="field-label">
            <span>Tỏa nhiệt (W)</span>
            <input type="number" step={0.1} className="input" value={heatW} onChange={(e) => setHeatW(Number(e.target.value))} />
          </label>
          <label className="field-label">
            <span>Đơn giá (USD)</span>
            <input type="number" step={0.5} className="input" value={priceUsd} onChange={(e) => setPriceUsd(Number(e.target.value))} />
          </label>
          <label className="field-label" style={{ gridColumn: "span 2" }}>
            <span>Nguồn mô hình (Ghi chú)</span>
            <input className="input" value={sourceNote} onChange={(e) => setSourceNote(e.target.value)} />
          </label>
        </div>

        {err && (
          <div style={{ fontSize: 11, color: "#fca5a5", background: "rgba(127,29,29,0.35)", padding: "6px 8px", borderRadius: 6, border: "1px solid #ef4444" }}>
            {err}
          </div>
        )}

        <button className="btn btn-primary" disabled={busy || (importMode === "file" ? !file : !cadUrl.trim())} onClick={handleUpload}>
          <FileUp size={13} /> {busy ? "Đang đọc mô hình bằng OpenCascade..." : "Nhập vào Thư viện & Lắp ngay vào 3D"}
        </button>
      </div>

      <div style={{ flex: 0.9, padding: 14, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8, background: "#0d121a" }}>
        <div style={{ fontWeight: 600, fontSize: 12.5, color: "#eef2f6" }}>
          Kho tải file CAD 3D chuẩn (.STEP) miễn phí (không cần tự vẽ)
        </div>
        <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.45 }}>
          Các linh kiện sẵn trong RoboCAD Studio (32+ mẫu Board, Motor, Sensor, Khung 2020) được dựng bằng OpenCascade theo đúng kích thước Datasheet nhà sản xuất. Nếu bạn cần hình dáng 3D chi tiết từng con tụ/jack cắm hoặc linh kiện đặc thù, hãy tải file <b>.STEP</b> từ các kho chính hãng sau rồi nạp trực tiếp ở cột trái:
        </div>
        {EXTERNAL_CAD_SOURCES.map((src) => (
          <a
            key={src.name}
            href={src.url}
            target="_blank"
            rel="noreferrer"
            style={{
              display: "block",
              padding: "8px 10px",
              borderRadius: 6,
              background: "#11161f",
              border: "1px solid #222a36",
              textDecoration: "none",
              color: "#eef2f6",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: 600, fontSize: 11.5, color: "#38bdf8" }}>
              <span>{src.name}</span>
              <ExternalLink size={12} />
            </div>
            <div style={{ fontSize: 10.5, color: "#94a3b8", marginTop: 3, lineHeight: 1.35 }}>
              {src.desc}
            </div>
          </a>
        ))}
      </div>
    </ModalShell>
  );
}

/* ---------- 5. Modal Kho Bản vẽ đã lưu (Lưu nhiều bản vẽ, Mở nhanh, Ghép chi tiết) ---------- */
export function SavedDrawingsModal({
  savedProjects,
  currentProjectName,
  activePartName,
  onClose,
  onSaveFullProject,
  onSaveSinglePart,
  onOpenProject,
  onMergePartsFromProject,
  onDeleteProject,
  onExportJsonFile,
  onImportJsonFile,
}: {
  savedProjects: SavedProjectSummary[];
  currentProjectName: string;
  activePartName: string;
  onClose: () => void;
  onSaveFullProject: (name: string) => Promise<void>;
  onSaveSinglePart: (name: string) => Promise<void>;
  onOpenProject: (id: string) => Promise<void>;
  onMergePartsFromProject: (id: string) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onExportJsonFile: () => void;
  onImportJsonFile: () => void;
}) {
  const [saveName, setSaveName] = useState(currentProjectName || "Ban_ve_moi");
  const [partSaveName, setPartSaveName] = useState(activePartName || "Chi_tiet_1");
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "project" | "single_part">("all");
  const [busy, setBusy] = useState(false);

  const filtered = savedProjects.filter((p) => {
    if (kindFilter !== "all" && p.kind !== kindFilter) return false;
    const q = search.trim().toLowerCase();
    return !q || p.name.toLowerCase().includes(q) || p.drawing_code.toLowerCase().includes(q);
  });

  const projectCount = savedProjects.filter((p) => p.kind !== "single_part").length;
  const partCount = savedProjects.filter((p) => p.kind === "single_part").length;

  return (
    <ModalShell title="Kho Bản vẽ Custom của bạn (Tách biệt hoàn toàn với Thư viện Mẫu)" onClose={onClose}>
      {/* Left column: Save current drawing or active single part */}
      <div style={{ width: 320, borderRight: "1px solid #222a36", padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="section-card">
          <div style={{ fontWeight: 600, fontSize: 12, color: "#38bdf8" }}>
            Lưu dự án Custom (Tab 1 + 2 + 3)
          </div>
          <div style={{ fontSize: 10, color: "#64748b" }}>
            Thư mục lưu: <code>workspace/drawings/projects/</code>
          </div>
          <label className="field-label">
            <span>Tên dự án</span>
            <input
              className="input"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="VD: Khung_Rover_4Banh_v2"
            />
          </label>
          <button
            className="btn btn-primary"
            disabled={busy || !saveName.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await onSaveFullProject(saveName.trim());
              } finally {
                setBusy(false);
              }
            }}
          >
            <Save size={13} /> Lưu dự án vào drawings/projects
          </button>
        </div>

        <div className="section-card">
          <div style={{ fontWeight: 600, fontSize: 12, color: "#86efac" }}>
            Lưu riêng chi tiết đang mở ({activePartName})
          </div>
          <div style={{ fontSize: 10, color: "#64748b" }}>
            Thư mục lưu: <code>workspace/drawings/parts/</code>
          </div>
          <label className="field-label">
            <span>Tên chi tiết đơn</span>
            <input
              className="input"
              value={partSaveName}
              onChange={(e) => setPartSaveName(e.target.value)}
              placeholder="VD: Gia_do_NEMA17_chuan"
            />
          </label>
          <button
            className="btn"
            style={{ borderColor: "#22c55e", color: "#86efac" }}
            disabled={busy || !partSaveName.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await onSaveSinglePart(partSaveName.trim());
              } finally {
                setBusy(false);
              }
            }}
          >
            <Save size={13} /> Lưu chi tiết vào drawings/parts
          </button>
        </div>

        <div className="section-card" style={{ marginTop: "auto" }}>
          <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>
            Xuất / Nhập file rời (.robocad.json)
          </div>
          <div className="btn-row">
            <button className="btn" style={{ flex: 1, fontSize: 11 }} onClick={onImportJsonFile}>
              <FolderOpen size={12} /> Mở file
            </button>
            <button className="btn" style={{ flex: 1, fontSize: 11 }} onClick={onExportJsonFile}>
              <Download size={12} /> Tải file
            </button>
          </div>
        </div>
      </div>

      {/* Right column: List of all saved drawings on disk */}
      <div style={{ flex: 1, padding: 14, display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
        <div className="segmented" style={{ width: "fit-content" }}>
          <button
            className={`seg-btn ${kindFilter === "all" ? "active" : ""}`}
            style={{ fontSize: 11 }}
            onClick={() => setKindFilter("all")}
          >
            Tất cả ({savedProjects.length})
          </button>
          <button
            className={`seg-btn ${kindFilter === "project" ? "active" : ""}`}
            style={{ fontSize: 11 }}
            onClick={() => setKindFilter("project")}
          >
            Dự án đầy đủ ({projectCount})
          </button>
          <button
            className={`seg-btn ${kindFilter === "single_part" ? "active" : ""}`}
            style={{ fontSize: 11 }}
            onClick={() => setKindFilter("single_part")}
          >
            Chi tiết đơn ({partCount})
          </button>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <div style={{ position: "relative", flex: 1 }}>
            <Search size={12} style={{ position: "absolute", left: 8, top: 8, color: "#64748b" }} />
            <input
              className="input"
              style={{ paddingLeft: 24 }}
              placeholder="Tìm bản vẽ Custom theo tên hoặc mã..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span style={{ fontSize: 11.5, color: "#94a3b8" }}>{filtered.length} bản vẽ</span>
        </div>

        {filtered.length === 0 ? (
          <div style={{ padding: 24, textAlign: "center", color: "#64748b", fontSize: 12 }}>
            Chưa có bản vẽ Custom nào trong <code>workspace/drawings/</code>. Nhập tên bên trái để lưu tách biệt hoàn toàn với thư viện mẫu.
          </div>
        ) : (
          <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
            {filtered.map((proj) => (
              <div
                key={proj.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  padding: "9px 11px",
                  borderRadius: 7,
                  background: "#0d121a",
                  border: "1px solid #222a36",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 600, fontSize: 12.5, color: "#eef2f6" }}>{proj.name}</span>
                    <span className={`badge ${proj.kind === "single_part" ? "badge-ok" : "badge-warn"}`} style={{ fontSize: 9.5 }}>
                      {proj.kind === "single_part" ? "CHI TIẾT ĐƠN" : "DỰ ÁN ĐẦY ĐỦ"}
                    </span>
                    <span style={{ fontSize: 9.5, color: "#64748b", fontFamily: "monospace" }}>
                      {proj.folder || (proj.kind === "single_part" ? "workspace/drawings/parts" : "workspace/drawings/projects")}
                    </span>
                  </div>
                  <div style={{ fontSize: 10.5, color: "#94a3b8", marginTop: 2 }}>
                    {proj.part_count} chi tiết | {proj.assembly_count} thành phần lắp ghép | Đơn vị: {proj.unit} | Lưu: {proj.saved_at || "—"}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 5, flexShrink: 0 }}>
                  <button
                    className="btn btn-primary"
                    style={{ padding: "4px 9px", fontSize: 11 }}
                    onClick={async () => {
                      await onOpenProject(proj.id);
                      onClose();
                    }}
                  >
                    <FolderOpen size={11} /> Mở
                  </button>
                  <button
                    className="btn"
                    style={{ padding: "4px 8px", fontSize: 11 }}
                    title="Nhập các chi tiết từ bản vẽ này thêm vào dự án đang mở"
                    onClick={async () => {
                      await onMergePartsFromProject(proj.id);
                      onClose();
                    }}
                  >
                    <Plus size={11} /> Ghép thêm
                  </button>
                  <button
                    className="tool-btn"
                    style={{ padding: "4px 6px" }}
                    title="Xóa bản vẽ khỏi kho"
                    onClick={() => onDeleteProject(proj.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
}

/* ---------- 6. Modal Kho & Import Bản mẫu Robot chuẩn (Tách rõ Mẫu hệ thống vs Mẫu Import vs Bản vẽ Custom) ---------- */
export function RobotTemplatesModal({
  templates,
  importedTemplates,
  loadingId,
  onClose,
  onLoadTemplate,
  onLoadImportedTemplate,
  onRefreshCatalog,
  onStatus,
}: {
  templates: FullRobotTemplate[];
  importedTemplates: ImportedTemplateCatalogItem[];
  loadingId: string | null;
  onClose: () => void;
  onLoadTemplate: (
    tpl: FullRobotTemplate,
    targetTab: "cad_2d" | "assembly_3d",
    options: TemplateLoadOptions
  ) => Promise<void>;
  onLoadImportedTemplate: (
    item: ImportedTemplateCatalogItem,
    targetTab: "cad_2d" | "assembly_3d",
    options: TemplateLoadOptions
  ) => Promise<void>;
  onRefreshCatalog: () => Promise<void>;
  onStatus: (msg: string) => void;
}) {
  const [activeSubTab, setActiveSubTab] = useState<"builtin" | "imported" | "import_zip">("builtin");
  const [loadMode, setLoadMode] = useState<"replace" | "merge">("replace");
  const [selectedPose, setSelectedPose] = useState<string>("STAND");
  const [includeCadParts, setIncludeCadParts] = useState<boolean>(true);
  const [includeWires, setIncludeWires] = useState<boolean>(true);

  // ZIP import form state
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipName, setZipName] = useState<string>("");
  const [zipSourceUrl, setZipSourceUrl] = useState<string>("");
  const [importingZip, setImportingZip] = useState<boolean>(false);
  const [zipError, setZipError] = useState<string | null>(null);

  const userImportedOnly = importedTemplates.filter((t) => t.origin === "imported");
  const currentOptions: TemplateLoadOptions = {
    mode: loadMode,
    pose: selectedPose,
    includeCadParts,
    includeWires,
  };

  const handleImportZip = async () => {
    if (!zipFile) return;
    setImportingZip(true);
    setZipError(null);
    try {
      const buf = await zipFile.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = "";
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      const res = await fetch(`${API_BASE}/api/templates/import-zip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: zipFile.name,
          content_base64: window.btoa(binary),
          name: zipName.trim() || zipFile.name.replace(/\.zip$/i, ""),
          source_url: zipSourceUrl.trim(),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
        throw new Error(err.detail || "Không thể nhập file ZIP");
      }
      const out = await res.json();
      await onRefreshCatalog();
      setZipFile(null);
      setZipName("");
      setZipSourceUrl("");
      setActiveSubTab("imported");
      onStatus(`Đã nhập gói Template "${out.template?.name}" vào ${out.template?.folder}`);
    } catch (e) {
      setZipError(e instanceof Error ? e.message : "Lỗi nhập gói ZIP");
    } finally {
      setImportingZip(false);
    }
  };

  const handleDeleteImported = async (id: string, name: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/templates/imported/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Xóa thất bại");
      await onRefreshCatalog();
      onStatus(`Đã xóa gói template "${name}" khỏi workspace/imported_templates/`);
    } catch {
      onStatus("Không xóa được gói template đã nhập");
    }
  };

  return (
    <ModalShell
      title="Kho & Import Bản mẫu Robot (Chuẩn hóa thư mục • Đủ 3 hình chiếu & 3 mặt cắt Tab 1)"
      onClose={onClose}
    >
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {/* Top Sub-tabs + Standard Import Options Bar */}
        <div
          style={{
            padding: "10px 16px",
            background: "#0d121a",
            borderBottom: "1px solid #222a36",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div className="segmented">
              <button
                className={`seg-btn ${activeSubTab === "builtin" ? "active" : ""}`}
                style={{ fontSize: 11.5 }}
                onClick={() => setActiveSubTab("builtin")}
              >
                <Layers size={12} /> Mẫu chuẩn ({templates.length})
              </button>
              <button
                className={`seg-btn ${activeSubTab === "imported" ? "active" : ""}`}
                style={{ fontSize: 11.5 }}
                onClick={() => setActiveSubTab("imported")}
              >
                <FolderOpen size={12} /> Mẫu bạn Import ({userImportedOnly.length})
              </button>
              <button
                className={`seg-btn ${activeSubTab === "import_zip" ? "active" : ""}`}
                style={{ fontSize: 11.5 }}
                onClick={() => setActiveSubTab("import_zip")}
              >
                <FileUp size={12} /> Import gói .ZIP (MJCF + STL)
              </button>
            </div>

            {activeSubTab !== "import_zip" && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 11 }}>
                <div className="segmented" title="Chọn mở dự án mới hay ghép thêm mà vẫn giữ các bản vẽ Custom đang vẽ">
                  <button
                    className={`seg-btn ${loadMode === "replace" ? "active" : ""}`}
                    style={{ fontSize: 10.5, padding: "3px 8px" }}
                    onClick={() => setLoadMode("replace")}
                  >
                    Mở mới (Thay thế)
                  </button>
                  <button
                    className={`seg-btn ${loadMode === "merge" ? "active" : ""}`}
                    style={{ fontSize: 10.5, padding: "3px 8px" }}
                    onClick={() => setLoadMode("merge")}
                  >
                    Ghép thêm (Giữ Custom)
                  </button>
                </div>

                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#cbd5e1" }}>
                  <span>Tư thế:</span>
                  <select
                    className="select"
                    style={{ width: 84, padding: "2px 5px", fontSize: 10.5 }}
                    value={selectedPose}
                    onChange={(e) => setSelectedPose(e.target.value)}
                  >
                    <option value="STAND">STAND</option>
                    <option value="INIT">INIT</option>
                    <option value="SIT">SIT</option>
                    <option value="FOLD">FOLD</option>
                  </select>
                </label>

                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#cbd5e1", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={includeCadParts}
                    onChange={(e) => setIncludeCadParts(e.target.checked)}
                  />
                  <span>Bản vẽ 3 hình chiếu (Tab 1/2)</span>
                </label>

                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#cbd5e1", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={includeWires}
                    onChange={(e) => setIncludeWires(e.target.checked)}
                  />
                  <span>Dây điện 3D</span>
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Body Content */}
        <div style={{ flex: 1, padding: 16, overflowY: "auto" }}>
          {activeSubTab === "builtin" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 14, alignContent: "start" }}>
              {templates.map((tpl) => {
                const isBusy = loadingId === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    style={{
                      background: "#0d121a",
                      border: "1px solid #2b3648",
                      borderRadius: 10,
                      padding: 14,
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14, color: "#eef2f6" }}>{tpl.name}</div>
                        <div style={{ fontSize: 11, color: "#38bdf8", marginTop: 2 }}>{tpl.subtitle}</div>
                        <div style={{ fontSize: 10, color: "#64748b", fontFamily: "monospace", marginTop: 2 }}>
                          Thư mục: {tpl.mjcfEndpoint ? "library/templates/microduck/" : "builtin/parametric"}
                        </div>
                      </div>
                      <span className="badge badge-ok" style={{ flexShrink: 0 }}>{tpl.badge}</span>
                    </div>

                    <div style={{ fontSize: 11.5, color: "#94a3b8", lineHeight: 1.5 }}>{tpl.description}</div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 4, background: "#11161f", padding: "8px 10px", borderRadius: 6, border: "1px solid #222a36" }}>
                      {tpl.highlights.map((h, i) => (
                        <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#cbd5e1" }}>
                          <CheckCircle2 size={12} color="#22c55e" style={{ flexShrink: 0 }} />
                          <span>{h}</span>
                        </div>
                      ))}
                    </div>

                    <div style={{ display: "flex", gap: 6, fontSize: 10.5, color: "#94a3b8", flexWrap: "wrap" }}>
                      <span className="badge badge-warn">
                        {tpl.stats?.cadParts ?? tpl.parts.length} chi tiết {tpl.mjcfEndpoint ? "STL 3 hình chiếu" : "CAD"}
                      </span>
                      <span className="badge badge-ok">
                        {tpl.stats?.assemblyItems ?? tpl.assemblyItems.length} thành phần 3D
                      </span>
                      <span className="badge badge-ok">
                        {tpl.stats?.wires ?? tpl.assemblyWires.length} dây điện 3D
                      </span>
                    </div>

                    <div className="btn-row" style={{ marginTop: "auto" }}>
                      <button
                        className="btn btn-primary"
                        style={{ flex: 1.3 }}
                        disabled={loadingId !== null}
                        onClick={async () => {
                          await onLoadTemplate(tpl, "assembly_3d", currentOptions);
                          onClose();
                        }}
                      >
                        <Layers size={13} />{" "}
                        {isBusy
                          ? "Đang nạp & trích 3 mặt cắt..."
                          : loadMode === "merge"
                          ? "Ghép thêm vào Tab 3"
                          : "Nạp & Xem Lắp ghép 3D"}
                      </button>
                      <button
                        className="btn"
                        style={{ flex: 1 }}
                        disabled={loadingId !== null}
                        onClick={async () => {
                          await onLoadTemplate(tpl, "cad_2d", currentOptions);
                          onClose();
                        }}
                      >
                        <PenTool size={12} /> Mở 3 hình chiếu (Tab 1)
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeSubTab === "imported" && (
            userImportedOnly.length === 0 ? (
              <div style={{ padding: 28, textAlign: "center", color: "#94a3b8", fontSize: 12 }}>
                Chưa có gói Template nào do bạn import trong <code>workspace/imported_templates/</code>.
                <div style={{ marginTop: 10 }}>
                  <button className="btn btn-primary" onClick={() => setActiveSubTab("import_zip")}>
                    <FileUp size={13} /> Import gói .ZIP (MJCF + STL) ngay
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 12 }}>
                {userImportedOnly.map((item) => {
                  const isBusy = loadingId === item.id;
                  return (
                    <div
                      key={item.id}
                      style={{
                        background: "#0d121a",
                        border: "1px solid #2b3648",
                        borderRadius: 10,
                        padding: 14,
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13.5, color: "#eef2f6" }}>{item.name}</div>
                          <div style={{ fontSize: 11, color: "#38bdf8" }}>{item.subtitle}</div>
                          <div style={{ fontSize: 10, color: "#64748b", fontFamily: "monospace", marginTop: 2 }}>
                            {item.folder} ({item.entry_xml})
                          </div>
                        </div>
                        <button
                          className="tool-btn"
                          title="Xóa gói template đã import"
                          onClick={() => handleDeleteImported(item.id, item.name)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <div style={{ fontSize: 11, color: "#94a3b8" }}>{item.description}</div>
                      <div className="btn-row" style={{ marginTop: "auto" }}>
                        <button
                          className="btn btn-primary"
                          style={{ flex: 1.2 }}
                          disabled={loadingId !== null}
                          onClick={async () => {
                            await onLoadImportedTemplate(item, "assembly_3d", currentOptions);
                            onClose();
                          }}
                        >
                          <Layers size={12} /> {isBusy ? "Đang nạp..." : "Nạp sang Tab 3"}
                        </button>
                        <button
                          className="btn"
                          style={{ flex: 1 }}
                          disabled={loadingId !== null}
                          onClick={async () => {
                            await onLoadImportedTemplate(item, "cad_2d", currentOptions);
                            onClose();
                          }}
                        >
                          <PenTool size={12} /> Mở 3 hình chiếu
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {activeSubTab === "import_zip" && (
            <div style={{ maxWidth: 560, margin: "0 auto", display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="section-card">
                <div style={{ fontWeight: 700, fontSize: 13, color: "#eef2f6" }}>
                  Import gói Robot MJCF + STL (.zip) vào workspace/imported_templates/
                </div>
                <div style={{ fontSize: 11.5, color: "#94a3b8", lineHeight: 1.5 }}>
                  Nén thư mục chứa file MuJoCo <code>.xml</code> và thư mục <code>assets/*.stl</code> thành file <code>.zip</code> rồi tải lên đây. Hệ thống sẽ lưu gọn vào thư mục riêng (không bao giờ lẫn với bản vẽ Custom của bạn), tự trích <b>3 hình chiếu + 3 mặt cắt (A-A, B-B, C-C)</b> cho Tab 1 và nạp đủ khối 3D cho Tab 2 &amp; Tab 3.
                </div>

                <label className="field-label">
                  <span>Chọn file .zip gói Robot (MJCF + STL)</span>
                  <input
                    type="file"
                    accept=".zip"
                    className="input"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      setZipFile(f);
                      if (f && !zipName) setZipName(f.name.replace(/\.zip$/i, ""));
                    }}
                  />
                </label>

                <label className="field-label">
                  <span>Tên hiển thị của Template</span>
                  <input
                    className="input"
                    value={zipName}
                    onChange={(e) => setZipName(e.target.value)}
                    placeholder="VD: Open_Duck_v2 hoặc SpotMicro_MJCF"
                  />
                </label>

                <label className="field-label">
                  <span>Link nguồn GitHub / Onshape (tùy chọn)</span>
                  <input
                    className="input"
                    value={zipSourceUrl}
                    onChange={(e) => setZipSourceUrl(e.target.value)}
                    placeholder="https://github.com/..."
                  />
                </label>

                {zipError && (
                  <div style={{ padding: "8px 10px", borderRadius: 6, background: "rgba(239,68,68,0.14)", border: "1px solid #ef4444", color: "#fecaca", fontSize: 11.5 }}>
                    {zipError}
                  </div>
                )}

                <button
                  className="btn btn-primary"
                  disabled={importingZip || !zipFile}
                  onClick={handleImportZip}
                >
                  <FileUp size={13} /> {importingZip ? "Đang giải nén & xác thực MuJoCo..." : "Nhập gói Template vào kho"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Clean Directory Architecture Footer */}
        <div
          style={{
            padding: "9px 16px",
            background: "#0b111b",
            borderTop: "1px solid #222a36",
            fontSize: 10.5,
            color: "#94a3b8",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Box size={13} color="#38bdf8" />
            <b>Cấu trúc thư mục tách biệt:</b>
          </span>
          <span style={{ fontFamily: "monospace", fontSize: 10 }}>
            Mẫu chuẩn: <b style={{ color: "#7dd3fc" }}>library/templates/</b> | Mẫu import:{" "}
            <b style={{ color: "#fbbf24" }}>workspace/imported_templates/</b> | Bản vẽ Custom:{" "}
            <b style={{ color: "#86efac" }}>workspace/drawings/projects/</b> &amp;{" "}
            <b style={{ color: "#86efac" }}>parts/</b>
          </span>
        </div>
      </div>
    </ModalShell>
  );
}
