import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  Battery,
  Box,
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  Gauge,
  Layers,
  Play,
  Plus,
  Sparkles,
} from "lucide-react";
import type {
  AdvisorRequirementsInput,
  AdvisorResult,
  CadPartDocument,
  DesignSnapshot,
  FeaResult,
  MathSimResult,
  SimulationResult,
  SnapshotComparison,
} from "../types/robocad";
import { API_BASE, saveExportBlob } from "../utils/desktopBridge";

type ViewTab = "bundle" | "hardware" | "materials" | "ab_report";

interface Props {
  activePart: CadPartDocument | null;
  simResult: SimulationResult | null;
  femResult?: FeaResult | null;
  mathResult: MathSimResult | null;
  initialResult?: AdvisorResult | null;
  onResultChange?: (res: AdvisorResult) => void;
  onApplyMaterial: (materialId: string) => void;
  onAddHardwareBundle: (hardwareIds: Array<{ id: string; qty: number }>) => void;
  onStatus: (msg: string) => void;
}

function verdictBadgeClass(v: string): string {
  if (v === "RECOMMENDED") return "badge badge-ok";
  if (v === "ACCEPTABLE") return "badge badge-warn";
  return "badge badge-err";
}

function verdictLabelVi(v: string): string {
  if (v === "RECOMMENDED") return "ĐỀ XUẤT";
  if (v === "ACCEPTABLE") return "DÙNG ĐƯỢC";
  return "THIẾU TẢI";
}

function ScoreBar({ score }: { score: number }) {
  const color = score >= 72 ? "#22c55e" : score >= 50 ? "#eab308" : "#ef4444";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 82 }}>
      <div style={{ flex: 1, height: 6, borderRadius: 3, background: "#1e293b", overflow: "hidden" }}>
        <div style={{ width: `${Math.max(2, Math.min(100, score))}%`, height: "100%", background: color }} />
      </div>
      <span style={{ fontSize: 10.5, fontWeight: 600, color: "#e2e8f0", minWidth: 28, textAlign: "right" }}>
        {score.toFixed(0)}
      </span>
    </div>
  );
}

export function TabAdvisorWorkspace({
  activePart,
  simResult,
  femResult = null,
  mathResult,
  initialResult = null,
  onResultChange,
  onApplyMaterial,
  onAddHardwareBundle,
  onStatus,
}: Props) {
  const [viewTab, setViewTab] = useState<ViewTab>("bundle");
  const [req, setReq] = useState<AdvisorRequirementsInput>({
    target_safety_factor: 1.6,
    target_runtime_min: 30,
    ambient_temp_c: 30,
    process_filter: "all",
    actuator_filter: "all",
    mission_profile: "navigation_slam",
    manual_torque_nm: null,
    manual_rpm: null,
    manual_shock_n: null,
  });

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AdvisorResult | null>(initialResult);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hoveredParetoId, setHoveredParetoId] = useState<string | null>(null);
  const [showAddPart, setShowAddPart] = useState(false);
  const [cpName, setCpName] = useState("");
  const [cpCat, setCpCat] = useState<"motor" | "servo" | "battery" | "sensor" | "board">("motor");
  const [cpMassG, setCpMassG] = useState(85);
  const [cpPriceUsd, setCpPriceUsd] = useState(28);
  const [cpTorqueNm, setCpTorqueNm] = useState(0.95);
  const [cpRpm, setCpRpm] = useState(280);
  const [cpVoltage, setCpVoltage] = useState(12);
  const [cpCapacityMah, setCpCapacityMah] = useState(2200);

  // Snapshots & A/B Comparison
  const [snapLabel, setSnapLabel] = useState("Phuong_an_1");
  const [snapshots, setSnapshots] = useState<DesignSnapshot[]>([]);
  const [snapA, setSnapA] = useState("");
  const [snapB, setSnapB] = useState("");
  const [comparison, setComparison] = useState<SnapshotComparison | null>(null);
  const [reportPath, setReportPath] = useState<string | null>(null);

  const loadSnapshots = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/snapshots`);
      if (!res.ok) return;
      const data = await res.json();
      const list = (data.snapshots ?? []) as DesignSnapshot[];
      setSnapshots(list);
      if (list.length >= 1 && !snapA) setSnapA(list[0].id);
      if (list.length >= 2 && !snapB) setSnapB(list[1].id);
    } catch {
      // ignore
    }
  }, [snapA, snapB]);

  const runAdvisor = useCallback(async (overrideReq?: AdvisorRequirementsInput) => {
    const activeReq = overrideReq ?? req;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/advisor/recommend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sim_data: simResult
            ? {
                controller: simResult.controller,
                peak_shock_force_n: simResult.peak_shock_force_n,
                battery: simResult.battery,
                actuators: simResult.actuators,
                sim_summary: simResult.sim_summary,
              }
            : null,
          math_data: mathResult
            ? {
                name: mathResult.name,
                target_controller_kind: mathResult.target_controller_kind,
                params: mathResult.params,
                metrics: mathResult.metrics,
              }
            : null,
          part_physics: activePart?.cadResponse?.physics ?? null,
          fem_data: femResult
            ? {
                structural: femResult.structural,
                thermal: femResult.thermal,
              }
            : null,
          requirements: activeReq,
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
      }
      const data = (await res.json()) as AdvisorResult;
      setResult(data);
      onResultChange?.(data);
      onStatus(
        `Tab 6 Gợi ý: ${data.recommended_bundle.motor?.name ?? "—"} | Pin: ${data.recommended_bundle.battery?.name ?? "—"} | Vật liệu: ${data.recommended_bundle.material?.id ?? "—"}`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Lỗi kết nối Python Sidecar";
      setErrorMsg(msg);
      onStatus(`Lỗi phân tích Tab 6: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, [activePart?.cadResponse?.physics, femResult, mathResult, onResultChange, onStatus, req, simResult]);

  useEffect(() => {
    if (initialResult && initialResult !== result) {
      setResult(initialResult);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialResult]);

  useEffect(() => {
    loadSnapshots();
    if (!initialResult) {
      runAdvisor();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simResult, mathResult]);

  const handleSaveSnapshot = async () => {
    if (!result) return;
    const b = result.recommended_bundle;
    try {
      const res = await fetch(`${API_BASE}/api/snapshots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: snapLabel.trim() || `Phuong_an_${snapshots.length + 1}`,
          material_id: b.material?.id ?? activePart?.materialId ?? "PETG_Tough",
          wizard_type: "advisor_bundle",
          mass_g: b.total_hardware_mass_g,
          peak_torque_nm: result.derived_requirements.req_torque_nm,
          safety_factor: femResult ? Math.min(b.motor_torque_sf || 2, femResult.structural.safety_factor) : Math.min(b.motor_torque_sf || 2, b.material_sf_xy || 2),
          max_temp_c: femResult ? femResult.thermal.max_temp_c : req.ambient_temp_c + 15,
          print_time_min: 0,
          estimated_cost_usd: b.estimated_bom_usd,
        }),
      });
      if (!res.ok) throw new Error("Save snapshot failed");
      await loadSnapshots();
      setSnapLabel(`Phuong_an_${snapshots.length + 2}`);
      onStatus(`Đã lưu Snapshot "${snapLabel}" để so sánh A/B`);
    } catch {
      onStatus("Không lưu được Snapshot A/B");
    }
  };

  const handleCompareAB = async () => {
    if (!snapA || !snapB || snapA === snapB) {
      onStatus("Hãy chọn 2 Snapshot khác nhau để so sánh A/B");
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/snapshots/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_a: snapA, id_b: snapB }),
      });
      if (!res.ok) throw new Error("Compare failed");
      const data = (await res.json()) as SnapshotComparison;
      setComparison(data);
      onStatus(`Đã so sánh ${data.snapshot_a.label} vs ${data.snapshot_b.label}`);
    } catch {
      onStatus("So sánh Snapshot A/B thất bại");
    }
  };

  const handleExportHtmlReport = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/report/html`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `RoboCAD Studio — Đề xuất Linh kiện & Vật liệu (${result?.recommended_bundle.material?.id ?? ""})`,
          cad_physics: activePart?.cadResponse?.physics ?? null,
          simulation: simResult ?? null,
        }),
      });
      if (!res.ok) throw new Error("Report failed");
      const data = await res.json();
      setReportPath(String(data.path ?? ""));
      onStatus(`Đã xuất báo cáo kỹ thuật HTML tại ${data.path}`);
    } catch {
      onStatus("Không xuất được báo cáo kỹ thuật HTML");
    }
  };

  const handleExportBundleBomExcel = async () => {
    if (!result) return;
    const b = result.recommended_bundle;
    const assembly_items: Array<Record<string, unknown>> = [];
    if (b.motor) {
      for (let i = 0; i < b.actuator_qty; i++) {
        assembly_items.push({
          uid: `motor_${i}`,
          name: b.motor.name ?? b.motor.id,
          category: "motor",
          source: "registry",
          ref_id: b.motor.id,
          mass_g: b.motor.mass_g ?? 0,
          unit_price_usd: b.motor.unit_price_usd ?? 0,
        });
      }
    }
    if (b.battery) {
      assembly_items.push({
        uid: "battery_0",
        name: b.battery.name ?? b.battery.id,
        category: "battery",
        source: "registry",
        ref_id: b.battery.id,
        mass_g: b.battery.mass_g ?? 0,
        unit_price_usd: b.battery.unit_price_usd ?? 0,
      });
    }
    if (b.driver) {
      assembly_items.push({
        uid: "driver_0",
        name: b.driver.name ?? b.driver.id,
        category: "driver",
        source: "registry",
        ref_id: b.driver.id,
        mass_g: b.driver.mass_g ?? 0,
        unit_price_usd: b.driver.unit_price_usd ?? 0,
      });
    }
    if (b.board) {
      assembly_items.push({
        uid: "board_0",
        name: b.board.name ?? b.board.id,
        category: "board",
        source: "registry",
        ref_id: b.board.id,
        mass_g: b.board.mass_g ?? 0,
        unit_price_usd: b.board.unit_price_usd ?? 0,
      });
    }
    const partsPayload = activePart
      ? [
          {
            id: activePart.id,
            name: activePart.name,
            materialId: b.material?.id ?? activePart.materialId,
            process: activePart.process ?? "3d_print_fdm",
            cadResponse: activePart.cadResponse ? { physics: activePart.cadResponse.physics } : undefined,
          },
        ]
      : [];
    try {
      const res = await fetch(`${API_BASE}/api/bom/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: "robocad_advisor_bom",
          format: "xlsx",
          title: `RoboCAD Studio — BOM Đề xuất (${b.material?.id ?? "Combo"})`,
          parts: partsPayload,
          assembly_items,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.content_base64) {
        const bin = atob(data.content_base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        });
        const saved = await saveExportBlob(blob, data.filename ?? "robocad_advisor_bom.xlsx");
        if (saved.cancelled) return;
      }
      onStatus(`Đã xuất BOM Excel Combo tại ${data.path}`);
    } catch {
      onStatus("Lỗi xuất file BOM Excel (.xlsx)");
    }
  };

  const handleApplyFullBundleToTab3 = () => {
    if (!result) return;
    const b = result.recommended_bundle;
    const list: Array<{ id: string; qty: number }> = [];
    if (b.motor) list.push({ id: b.motor.id, qty: b.actuator_qty });
    if (b.battery) list.push({ id: b.battery.id, qty: 1 });
    if (b.driver) list.push({ id: b.driver.id, qty: 1 });
    if (b.board) list.push({ id: b.board.id, qty: 1 });
    if (list.length > 0) {
      onAddHardwareBundle(list);
    }
  };

  return (
    <div className="workspace-body" style={{ overflow: "hidden" }}>
      {/* LEFT SIDEBAR: Synced Sources & Engineering Targets */}
      <aside className="sidebar" style={{ width: 332, gap: 8 }}>
        <div className="section-card">
          <div className="section-title">
            <Sparkles size={13} /> Chế độ Tối ưu Nhanh (1-Click)
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
            {(
              [
                {
                  label: "Cân bằng",
                  patch: { target_safety_factor: 1.6, target_runtime_min: 30, process_filter: "all" },
                },
                {
                  label: "Siêu nhẹ / In 3D",
                  patch: { target_safety_factor: 1.4, target_runtime_min: 20, process_filter: "3d_print_fdm" },
                },
                {
                  label: "Chịu tải nặng (2.5x)",
                  patch: { target_safety_factor: 2.5, target_runtime_min: 30, process_filter: "all" },
                },
                {
                  label: "Chạy lâu (60 phút)",
                  patch: { target_safety_factor: 1.6, target_runtime_min: 60, process_filter: "all" },
                },
              ] as Array<{ label: string; patch: Partial<AdvisorRequirementsInput> }>
            ).map((preset) => (
              <button
                key={preset.label}
                className="btn"
                style={{ fontSize: 10.5, padding: "4px 6px", justifyContent: "center" }}
                disabled={loading}
                onClick={() => {
                  const nextReq: AdvisorRequirementsInput = { ...req, ...preset.patch };
                  setReq(nextReq);
                  runAdvisor(nextReq);
                  onStatus(`Tab 6 Smart Preset: Đã tối ưu theo chế độ "${preset.label}".`);
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 }}>
            {[
              { label: "Tab 2 CAD", ok: Boolean(activePart?.cadResponse?.physics) },
              { label: "Tab 2 FEM", ok: Boolean(femResult) },
              { label: "Tab 4 MuJoCo", ok: Boolean(simResult) },
              { label: "Tab 5 MathLab", ok: Boolean(mathResult) },
            ].map((src) => (
              <span
                key={src.label}
                style={{
                  fontSize: 9.5,
                  fontWeight: 600,
                  padding: "2px 6px",
                  borderRadius: 999,
                  background: src.ok ? "rgba(34, 197, 94, 0.14)" : "#0d131d",
                  border: `1px solid ${src.ok ? "rgba(34, 197, 94, 0.4)" : "#263143"}`,
                  color: src.ok ? "#86efac" : "#64748b",
                }}
              >
                {src.label}
              </span>
            ))}
          </div>
        </div>

        <div className="section-card">
          <div className="section-title">
            <Sparkles size={13} /> Nguồn số liệu đầu vào
          </div>

          <div
            style={{
              padding: "6px 8px",
              borderRadius: 5,
              background: simResult ? "rgba(34,197,94,0.1)" : "#0d131d",
              border: `1px solid ${simResult ? "rgba(34,197,94,0.35)" : "#1e293b"}`,
              fontSize: 11,
            }}
          >
            <div style={{ fontWeight: 600, color: simResult ? "#86efac" : "#94a3b8" }}>
              Tab 4 (MuJoCo): {simResult ? "Đã đồng bộ" : "Chưa chạy"}
            </div>
            {simResult ? (
              <div style={{ color: "#cbd5e1", marginTop: 2, fontSize: 10.5 }}>
                {simResult.sim_summary?.robot_name ?? simResult.controller} • Va đập{" "}
                {simResult.peak_shock_force_n.toFixed(1)} N • I_peak{" "}
                {simResult.battery.peak_current_a.toFixed(2)} A
              </div>
            ) : (
              <div style={{ color: "#64748b", fontSize: 10 }}>
                Chạy Tab 4 để lấy mô-men, RPM & sụt áp thực
              </div>
            )}
          </div>

          <div
            style={{
              padding: "6px 8px",
              borderRadius: 5,
              background: mathResult ? "rgba(56,189,248,0.1)" : "#0d131d",
              border: `1px solid ${mathResult ? "rgba(56,189,248,0.35)" : "#1e293b"}`,
              fontSize: 11,
            }}
          >
            <div style={{ fontWeight: 600, color: mathResult ? "#7dd3fc" : "#94a3b8" }}>
              Tab 5 (MathLab): {mathResult ? "Đã đồng bộ" : "Chưa chạy"}
            </div>
            {mathResult ? (
              <div style={{ color: "#cbd5e1", marginTop: 2, fontSize: 10.5 }}>
                {mathResult.name} • |u|_max {mathResult.metrics.peak_control.toFixed(2)} • OS{" "}
                {mathResult.metrics.overshoot_pct.toFixed(1)}%
              </div>
            ) : (
              <div style={{ color: "#64748b", fontSize: 10 }}>
                Chạy Tab 5 để đồng bộ hệ số PID / LQR & độ vọt lố
              </div>
            )}
          </div>

          <div
            style={{
              padding: "6px 8px",
              borderRadius: 5,
              background: activePart?.cadResponse?.physics ? "rgba(167,139,250,0.1)" : "#0d131d",
              border: `1px solid ${activePart?.cadResponse?.physics ? "rgba(167,139,250,0.35)" : "#1e293b"}`,
              fontSize: 11,
            }}
          >
            <div style={{ fontWeight: 600, color: activePart?.cadResponse?.physics ? "#c4b5fd" : "#94a3b8" }}>
              Tab 2 (CAD): {activePart?.name ?? "Chi tiết 1"}
            </div>
            <div style={{ color: "#94a3b8", fontSize: 10, marginTop: 2 }}>
              {activePart?.cadResponse?.physics?.dimensions_mm
                ? `${activePart.cadResponse.physics.dimensions_mm.map((v) => v.toFixed(0)).join(" x ")} mm • ${activePart.materialId}`
                : "Dùng kích thước khung mặc định 140x90x4 mm"}
            </div>
          </div>
        </div>

        <div className="section-card">
          <div className="section-title">Ràng buộc kỹ thuật mục tiêu</div>
          <label className="field-label">
            <span className="field-row">
              <span>Hệ số an toàn mục tiêu (SF)</span>
              <span className="num-val">{req.target_safety_factor.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={1.1}
              max={3.5}
              step={0.1}
              value={req.target_safety_factor}
              onChange={(e) => setReq((p) => ({ ...p, target_safety_factor: Number(e.target.value) }))}
            />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <label className="field-label">
              <span>Thời lượng pin (phút)</span>
              <input
                className="input"
                type="number"
                min={5}
                max={240}
                value={req.target_runtime_min}
                onChange={(e) => setReq((p) => ({ ...p, target_runtime_min: Math.max(5, Number(e.target.value) || 30) }))}
              />
            </label>
            <label className="field-label">
              <span>Nhiệt môi trường (C)</span>
              <input
                className="input"
                type="number"
                min={0}
                max={65}
                value={req.ambient_temp_c}
                onChange={(e) => setReq((p) => ({ ...p, ambient_temp_c: Number(e.target.value) || 30 }))}
              />
            </label>
          </div>
          <label className="field-label">
            <span>Lọc loại động cơ</span>
            <select
              className="select"
              value={req.actuator_filter}
              onChange={(e) => setReq((p) => ({ ...p, actuator_filter: e.target.value as AdvisorRequirementsInput["actuator_filter"] }))}
            >
              <option value="all">Tất cả (Motor DC + Bước + Servo)</option>
              <option value="motor">Chỉ Động cơ quay (DC / Stepper)</option>
              <option value="actuator">Chỉ Servo góc / Bus Servo</option>
            </select>
          </label>
          <label className="field-label">
            <span>Lọc vật liệu theo công nghệ</span>
            <select
              className="select"
              value={req.process_filter}
              onChange={(e) => setReq((p) => ({ ...p, process_filter: e.target.value as AdvisorRequirementsInput["process_filter"] }))}
            >
              <option value="all">Tất cả công nghệ</option>
              <option value="3d_print_fdm">In 3D FDM (PLA, PETG, ABS, PA-CF)</option>
              <option value="sheet_cut">Cắt tấm 2D (Acrylic, Carbon, Gỗ)</option>
              <option value="metal_cnc">Kim loại CNC (Nhôm 6061, Inox 304)</option>
            </select>
          </label>
          <label className="field-label">
            <span>Mục tiêu chọn Cảm biến</span>
            <select
              className="select"
              value={req.mission_profile || "navigation_slam"}
              onChange={(e) =>
                setReq((p) => ({
                  ...p,
                  mission_profile: e.target.value as AdvisorRequirementsInput["mission_profile"],
                }))
              }
            >
              <option value="navigation_slam">Bản đồ SLAM 2D &amp; Nav2 (LiDAR)</option>
              <option value="obstacle_3d_vision">Né vật cản 3D &amp; Vision (RGB-D)</option>
              <option value="balance_imu">Cân bằng / Chân đi bộ (IMU + LQR)</option>
              <option value="low_cost_edu">Tiết kiệm / Học tập (Siêu âm + IMU)</option>
            </select>
          </label>
        </div>

        <div className="section-card">
          <div className="section-title">Ghi đè thử nghiệm (What-If)</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 5 }}>
            <label className="field-label" style={{ fontSize: 10 }}>
              <span>Torque (N.m)</span>
              <input
                className="input"
                type="number"
                step="0.05"
                placeholder="Tự động"
                value={req.manual_torque_nm ?? ""}
                onChange={(e) => setReq((p) => ({ ...p, manual_torque_nm: e.target.value === "" ? null : Number(e.target.value) }))}
              />
            </label>
            <label className="field-label" style={{ fontSize: 10 }}>
              <span>RPM</span>
              <input
                className="input"
                type="number"
                step="10"
                placeholder="Tự động"
                value={req.manual_rpm ?? ""}
                onChange={(e) => setReq((p) => ({ ...p, manual_rpm: e.target.value === "" ? null : Number(e.target.value) }))}
              />
            </label>
            <label className="field-label" style={{ fontSize: 10 }}>
              <span>Va đập (N)</span>
              <input
                className="input"
                type="number"
                step="5"
                placeholder="Tự động"
                value={req.manual_shock_n ?? ""}
                onChange={(e) => setReq((p) => ({ ...p, manual_shock_n: e.target.value === "" ? null : Number(e.target.value) }))}
              />
            </label>
          </div>
        </div>

        <button className="btn btn-primary" style={{ width: "100%", padding: "8px 12px" }} onClick={() => runAdvisor()} disabled={loading}>
          <Play size={13} /> {loading ? "Đang chấm điểm..." : "Phân tích & Gợi ý Tối ưu"}
        </button>

        {errorMsg && (
          <div className="section-card" style={{ borderColor: "rgba(239,68,68,0.5)", background: "rgba(239,68,68,0.12)", color: "#fecaca", fontSize: 11 }}>
            {errorMsg}
          </div>
        )}
      </aside>

      {/* MAIN CONTENT */}
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, background: "#090e17", overflow: "hidden" }}>
        {/* Sub-tab navigation */}
        <div
          style={{
            display: "flex",
            gap: 6,
            padding: "8px 12px",
            background: "#11161f",
            borderBottom: "1px solid #222a36",
          }}
        >
          {(
            [
              { id: "bundle", label: "1. Combo Tối ưu & Áp dụng", Icon: Award },
              { id: "hardware", label: "2. Xếp hạng Động cơ / Pin / Mạch", Icon: Gauge },
              { id: "materials", label: "3. Xếp hạng Vật liệu Khung", Icon: Box },
              { id: "ab_report", label: "4. So sánh A/B & Báo cáo", Icon: FileText },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              className={`btn ${viewTab === id ? "btn-primary" : ""}`}
              onClick={() => setViewTab(id)}
            >
              <Icon size={12} /> {label}
            </button>
          ))}
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
          {!result ? (
            <div className="section-card" style={{ color: "#94a3b8" }}>
              Đang chờ dữ liệu phân tích...
            </div>
          ) : viewTab === "bundle" ? (
            <>
              {/* Recommended Bundle Hero Card */}
              <div
                className="section-card"
                style={{
                  borderColor: "rgba(56,189,248,0.45)",
                  background: "linear-gradient(135deg, rgba(14,116,144,0.18), rgba(15,23,42,0.95))",
                  gap: 10,
                }}
              >
                <div className="section-header">
                  <div className="section-title" style={{ color: "#7dd3fc", fontSize: 12 }}>
                    <Award size={15} /> Gói Cấu hình Tối ưu Đề xuất (Closed-Loop Sizing)
                  </div>
                  <span className="badge badge-ok">
                    BOM Dự toán: ${result.recommended_bundle.estimated_bom_usd.toFixed(2)}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: "#f1f5f9", lineHeight: 1.5 }}>
                  {result.recommended_bundle.summary}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8 }}>
                  <div className="spec-chip">
                    <div className="spec-k">Động cơ ({result.recommended_bundle.actuator_qty}x)</div>
                    <div className="spec-v" style={{ color: "#7dd3fc" }}>
                      {result.recommended_bundle.motor?.id ?? "—"}
                    </div>
                  </div>
                  <div className="spec-chip">
                    <div className="spec-k">Nguồn Pin</div>
                    <div className="spec-v" style={{ color: "#86efac" }}>
                      {result.recommended_bundle.battery?.id ?? "—"}
                    </div>
                  </div>
                  <div className="spec-chip">
                    <div className="spec-k">Driver</div>
                    <div className="spec-v">{result.recommended_bundle.driver?.id ?? "Tích hợp Bus"}</div>
                  </div>
                  <div className="spec-chip">
                    <div className="spec-k">Bo điều khiển</div>
                    <div className="spec-v">{result.recommended_bundle.board?.id ?? "—"}</div>
                  </div>
                  <div className="spec-chip">
                    <div className="spec-k">Vật liệu khung</div>
                    <div className="spec-v" style={{ color: "#c4b5fd" }}>
                      {result.recommended_bundle.material?.id ?? "—"}
                    </div>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                  <div className="spec-chip">
                    <div className="spec-k">SF Mô-men động cơ</div>
                    <div className="spec-v">{result.recommended_bundle.motor_torque_sf.toFixed(2)}x</div>
                  </div>
                  <div className="spec-chip">
                    <div className="spec-k">SF Bền uốn vật liệu (XY)</div>
                    <div className="spec-v">{result.recommended_bundle.material_sf_xy.toFixed(2)}x</div>
                  </div>
                  <div className="spec-chip">
                    <div className="spec-k">Thời lượng pin ước tính</div>
                    <div className="spec-v">{result.recommended_bundle.est_runtime_min.toFixed(0)} phút</div>
                  </div>
                  <div className="spec-chip">
                    <div className="spec-k">Tổng khối lượng phần cứng</div>
                    <div className="spec-v">{result.recommended_bundle.total_hardware_mass_g.toFixed(0)} g</div>
                  </div>
                </div>

                <div className="btn-row">
                  {result.recommended_bundle.material && (
                    <button
                      className="btn btn-primary"
                      onClick={() => onApplyMaterial(result.recommended_bundle.material!.id)}
                    >
                      <Box size={12} /> Áp dụng {result.recommended_bundle.material.id} vào Tab 2
                    </button>
                  )}
                  <button className="btn" onClick={handleApplyFullBundleToTab3}>
                    <Layers size={12} /> Thêm Combo Linh kiện vào Tab 3
                  </button>
                  <button className="btn" onClick={handleSaveSnapshot}>
                    <Sparkles size={12} /> Lưu Snapshot A/B
                  </button>
                  <button className="btn" onClick={handleExportHtmlReport}>
                    <FileText size={12} /> Xuất Báo cáo HTML
                  </button>
                  <button className="btn" onClick={handleExportBundleBomExcel}>
                    <Download size={12} /> Xuất BOM Excel (.xlsx)
                  </button>
                  <button className="btn" onClick={() => setShowAddPart((v) => !v)}>
                    <Plus size={12} /> Thêm linh kiện hãng ngoài
                  </button>
                </div>

                {showAddPart && (
                  <div style={{ marginTop: 8, padding: 10, borderRadius: 6, background: "#0d121a", border: "1px solid #263244", display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#7dd3fc" }}>Nhập linh kiện thực tế vào thư viện (POST /api/registry/parts)</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 120px 80px 80px", gap: 6 }}>
                      <input className="input" placeholder="Tên (VD: Maxon ECX 22)" value={cpName} onChange={(e) => setCpName(e.target.value)} />
                      <select className="select" value={cpCat} onChange={(e) => setCpCat(e.target.value as "motor" | "servo" | "battery" | "sensor" | "board")}>
                        <option value="motor">Motor DC/BLDC</option>
                        <option value="servo">Servo</option>
                        <option value="battery">Pin LiPo/Li-ion</option>
                        <option value="sensor">Cảm biến</option>
                        <option value="board">MCU / SBC</option>
                      </select>
                      <input type="number" className="input" placeholder="g" value={cpMassG} onChange={(e) => setCpMassG(Number(e.target.value))} title="Khối lượng (g)" />
                      <input type="number" className="input" placeholder="USD" value={cpPriceUsd} onChange={(e) => setCpPriceUsd(Number(e.target.value))} title="Giá (USD)" />
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                      {(cpCat === "motor" || cpCat === "servo") && (
                        <>
                          <label style={{ fontSize: 10, color: "#94a3b8" }}>Torque (N.m) <input type="number" step={0.05} className="input" style={{ width: 66 }} value={cpTorqueNm} onChange={(e) => setCpTorqueNm(Number(e.target.value))} /></label>
                          <label style={{ fontSize: 10, color: "#94a3b8" }}>RPM <input type="number" className="input" style={{ width: 66 }} value={cpRpm} onChange={(e) => setCpRpm(Number(e.target.value))} /></label>
                        </>
                      )}
                      {cpCat === "battery" && (
                        <>
                          <label style={{ fontSize: 10, color: "#94a3b8" }}>V <input type="number" step={0.1} className="input" style={{ width: 58 }} value={cpVoltage} onChange={(e) => setCpVoltage(Number(e.target.value))} /></label>
                          <label style={{ fontSize: 10, color: "#94a3b8" }}>mAh <input type="number" className="input" style={{ width: 70 }} value={cpCapacityMah} onChange={(e) => setCpCapacityMah(Number(e.target.value))} /></label>
                        </>
                      )}
                      <span style={{ flex: 1 }} />
                      <button
                        className="btn btn-primary"
                        style={{ fontSize: 10.5 }}
                        onClick={async () => {
                          if (!cpName.trim()) {
                            onStatus("[WARN] Vui lòng nhập tên linh kiện.");
                            return;
                          }
                          const slug = cpName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");
                          try {
                            const res = await fetch(`${API_BASE}/api/registry/parts`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                id: `custom_${slug}`,
                                name: cpName.trim(),
                                category: cpCat,
                                dimensions_mm: { length: 42, width: 32, height: 24 },
                                physics: { mass_kg: Math.max(0.005, cpMassG / 1000) },
                                commercial: { unit_price_usd: Math.max(0.5, cpPriceUsd) },
                                specs: {
                                  stall_torque_nm: cpTorqueNm,
                                  no_load_rpm: cpRpm,
                                  nominal_voltage_v: cpVoltage,
                                  capacity_mah: cpCapacityMah,
                                },
                              }),
                            });
                            if (!res.ok) throw new Error(await res.text());
                            onStatus(`[SUCCESS] Đã thêm linh kiện '${cpName.trim()}' vào thư viện — đang chấm điểm lại.`);
                            setCpName("");
                            setShowAddPart(false);
                            await runAdvisor();
                          } catch (err) {
                            onStatus(`[ERROR] Không thêm được linh kiện: ${String(err)}`);
                          }
                        }}
                      >
                        Lưu &amp; Phân tích lại
                      </button>
                    </div>
                  </div>
                )}

                {result.pareto_frontier && result.pareto_frontier.points.length > 0 && (() => {
                  const pf = result.pareto_frontier;
                  const pts = pf.points;
                  const W = 620, H = 225, PL = 52, PR = 20, PT = 24, PB = 34;
                  const minM = Math.min(...pts.map((p) => p.total_mass_g)) * 0.92;
                  const maxM = Math.max(...pts.map((p) => p.total_mass_g)) * 1.06;
                  const minC = Math.min(...pts.map((p) => p.total_cost_usd)) * 0.9;
                  const maxC = Math.max(...pts.map((p) => p.total_cost_usd)) * 1.08;
                  const toX = (m: number) => PL + ((m - minM) / Math.max(1, maxM - minM)) * (W - PL - PR);
                  const toY = (c: number) => H - PB - ((c - minC) / Math.max(1, maxC - minC)) * (H - PT - PB);
                  const paretoSorted = pts.filter((p) => p.pareto_optimal).sort((a, b) => a.total_mass_g - b.total_mass_g);
                  const lineD = paretoSorted.map((p, i) => `${i === 0 ? "M" : "L"}${toX(p.total_mass_g).toFixed(1)},${toY(p.total_cost_usd).toFixed(1)}`).join(" ");
                  const hovered = pts.find((p) => p.id === hoveredParetoId) ?? paretoSorted[0] ?? null;
                  return (
                    <div style={{ marginTop: 10, padding: 10, borderRadius: 6, background: "#0b1018", border: "1px solid #1e293b" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: "#e2e8f0" }}>
                          Biên tối ưu Pareto ({pf.pareto_count}/{pf.total_evaluated} cấu hình không bị trội)
                        </span>
                        <span style={{ fontSize: 10, color: "#64748b" }}>Click điểm xanh để áp dụng combo Motor + Pin + Vật liệu</span>
                      </div>
                      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: 225, background: "#070b12", borderRadius: 5 }}>
                        <line x1={PL} y1={PT} x2={PL} y2={H - PB} stroke="#334155" />
                        <line x1={PL} y1={H - PB} x2={W - PR} y2={H - PB} stroke="#334155" />
                        {lineD && <path d={lineD} fill="none" stroke="#22d3ee" strokeWidth={1.6} strokeDasharray="4 3" />}
                        {pts.map((p) => {
                          const r = Math.max(4, Math.min(10, 3 + p.est_runtime_min / 15));
                          const isHov = p.id === hoveredParetoId;
                          return (
                            <g
                              key={p.id}
                              style={{ cursor: p.pareto_optimal ? "pointer" : "default" }}
                              onMouseEnter={() => setHoveredParetoId(p.id)}
                              onClick={() => {
                                if (!p.pareto_optimal) return;
                                onApplyMaterial(p.material_id);
                                onAddHardwareBundle([
                                  { id: p.motor_id, qty: result.recommended_bundle.actuator_qty },
                                  { id: p.battery_id, qty: 1 },
                                ]);
                                onStatus(`[SUCCESS] Đã áp dụng điểm Pareto '${p.tag || p.motor_id}' (${p.total_mass_g}g, $${p.total_cost_usd}, ${p.est_runtime_min}p)`);
                              }}
                            >
                              <circle
                                cx={toX(p.total_mass_g)}
                                cy={toY(p.total_cost_usd)}
                                r={isHov ? r + 2 : r}
                                fill={p.tag ? "#f59e0b" : p.pareto_optimal ? "#22d3ee" : "#475569"}
                                fillOpacity={p.pareto_optimal ? 0.9 : 0.45}
                                stroke={isHov ? "#ffffff" : "none"}
                                strokeWidth={1.5}
                              />
                              {p.tag && (
                                <text x={toX(p.total_mass_g)} y={toY(p.total_cost_usd) - r - 4} textAnchor="middle" fill="#fde68a" fontSize="8.5" fontWeight="700">
                                  {p.tag}
                                </text>
                              )}
                            </g>
                          );
                        })}
                        <text x={(PL + W - PR) / 2} y={H - 8} textAnchor="middle" fill="#94a3b8" fontSize="10">Tổng khối lượng (g) — thấp hơn tốt hơn</text>
                        <text x={14} y={(PT + H - PB) / 2} textAnchor="middle" fill="#94a3b8" fontSize="10" transform={`rotate(-90 14 ${(PT + H - PB) / 2})`}>Chi phí (USD)</text>
                        <text x={W - PR} y={14} textAnchor="end" fill="#64748b" fontSize="9">Bán kính = Thời lượng pin (phút)</text>
                      </svg>
                      {hovered && (
                        <div style={{ marginTop: 6, fontSize: 10.5, color: "#cbd5e1", display: "flex", gap: 12, flexWrap: "wrap" }}>
                          <span><b>{hovered.tag || (hovered.pareto_optimal ? "Pareto" : "Bị trội")}:</b> {hovered.motor_name} + {hovered.battery_name} + {hovered.material_id}</span>
                          <span>Khối lượng: <b>{hovered.total_mass_g} g</b></span>
                          <span>Giá: <b>${hovered.total_cost_usd}</b></span>
                          <span>Pin: <b>{hovered.est_runtime_min} phút</b></span>
                          <span>SF: <b>{hovered.safety_factor}x</b></span>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Derived Requirements */}
              <div className="section-card">
                <div className="section-title">Thông số tải tổng hợp (Tab 4 + Tab 5 + Tab 2)</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                  <div className="spec-chip">
                    <div className="spec-k">Mô-men đỉnh / Thiết kế</div>
                    <div className="spec-v">
                      {result.derived_requirements.req_torque_nm.toFixed(3)} /{" "}
                      {result.derived_requirements.design_torque_nm.toFixed(3)} N.m
                    </div>
                  </div>
                  <div className="spec-chip">
                    <div className="spec-k">Tốc độ yêu cầu / Thiết kế</div>
                    <div className="spec-v">
                      {result.derived_requirements.req_rpm.toFixed(0)} /{" "}
                      {result.derived_requirements.design_rpm.toFixed(0)} RPM
                    </div>
                  </div>
                  <div className="spec-chip">
                    <div className="spec-k">Áp / Dòng đỉnh / TB</div>
                    <div className="spec-v">
                      {result.derived_requirements.req_voltage_v.toFixed(1)}V •{" "}
                      {result.derived_requirements.req_peak_current_a.toFixed(1)}A /{" "}
                      {result.derived_requirements.req_avg_current_a.toFixed(1)}A
                    </div>
                  </div>
                  <div className="spec-chip">
                    <div className="spec-k">Lực va đập / Ứng suất uốn</div>
                    <div className="spec-v">
                      {result.derived_requirements.req_shock_force_n.toFixed(1)} N •{" "}
                      {result.derived_requirements.est_bending_stress_mpa.toFixed(1)} MPa
                    </div>
                  </div>
                </div>
              </div>

              {/* Control Tuning Insights from Tab 5 */}
              <div className="section-card">
                <div className="section-title">Nhận xét & Liên kết từ Công thức Tab 5 & Mô phỏng Tab 4</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 11.5 }}>
                  {result.control_tuning_notes.map((n, i) => {
                    const isWarn = n.includes("Cảnh báo") || n.includes("nguy cơ") || n.includes("cao");
                    return (
                      <div key={i} style={{ display: "flex", gap: 7, alignItems: "flex-start", color: isWarn ? "#fde047" : "#cbd5e1" }}>
                        {isWarn ? <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 2 }} /> : <CheckCircle2 size={13} color="#22c55e" style={{ flexShrink: 0, marginTop: 2 }} />}
                        <span>{n}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : viewTab === "hardware" ? (
            <>
              <div className="section-card">
                <div className="section-title"><Gauge size={13} /> Xếp hạng Động cơ & Servo ({result.motors_ranked.length})</div>
                <table className="mini-table">
                  <thead>
                    <tr>
                      <th>Động cơ / Servo</th>
                      <th>Torque</th>
                      <th>RPM</th>
                      <th>SF</th>
                      <th>Điểm</th>
                      <th>Đánh giá</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.motors_ranked.map((m) => (
                      <tr key={m.id}>
                        <td title={m.reason}>
                          <b>{m.name}</b>
                          <div style={{ fontSize: 9.5, color: "#64748b" }}>{m.reason}</div>
                        </td>
                        <td>{m.stall_torque_nm.toFixed(2)} N.m</td>
                        <td>{m.no_load_rpm.toFixed(0)}</td>
                        <td>{m.torque_sf.toFixed(2)}x</td>
                        <td><ScoreBar score={m.score} /></td>
                        <td><span className={verdictBadgeClass(m.verdict)}>{verdictLabelVi(m.verdict)}</span></td>
                        <td>
                          <button className="btn" style={{ padding: "2px 6px", fontSize: 10 }} onClick={() => onAddHardwareBundle([{ id: m.id, qty: 1 }])}>
                            <Plus size={10} /> Tab 3
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="section-card">
                <div className="section-title"><Battery size={13} /> Xếp hạng Nguồn Pin ({result.batteries_ranked.length})</div>
                <table className="mini-table">
                  <thead>
                    <tr>
                      <th>Pin</th>
                      <th>Áp / Dung lượng</th>
                      <th>Vmin (Sụt áp)</th>
                      <th>Thời lượng</th>
                      <th>Điểm</th>
                      <th>Đánh giá</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.batteries_ranked.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <b>{b.name}</b>
                          <div style={{ fontSize: 9.5, color: "#64748b" }}>{b.reason}</div>
                        </td>
                        <td>{b.nominal_voltage_v}V / {b.capacity_mah} mAh</td>
                        <td>{b.min_voltage_v.toFixed(2)}V (-{b.voltage_sag_v.toFixed(2)}V)</td>
                        <td>{b.est_runtime_min.toFixed(0)} phút</td>
                        <td><ScoreBar score={b.score} /></td>
                        <td><span className={verdictBadgeClass(b.verdict)}>{verdictLabelVi(b.verdict)}</span></td>
                        <td>
                          <button className="btn" style={{ padding: "2px 6px", fontSize: 10 }} onClick={() => onAddHardwareBundle([{ id: b.id, qty: 1 }])}>
                            <Plus size={10} /> Tab 3
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="section-card">
                  <div className="section-title"><Cpu size={13} /> Bo điều khiển ({result.boards_ranked.length})</div>
                  <table className="mini-table">
                    <thead>
                      <tr><th>Bo mạch</th><th>Điểm</th><th>Giá</th><th></th></tr>
                    </thead>
                    <tbody>
                      {result.boards_ranked.slice(0, 6).map((b) => (
                        <tr key={b.id}>
                          <td title={b.reason}>
                            <b>{b.name}</b>
                            <div style={{ fontSize: 9.5, color: "#64748b" }}>{b.reason}</div>
                          </td>
                          <td><ScoreBar score={b.score} /></td>
                          <td>${b.unit_price_usd.toFixed(1)}</td>
                          <td>
                            <button className="btn" style={{ padding: "2px 5px", fontSize: 10 }} onClick={() => onAddHardwareBundle([{ id: b.id, qty: 1 }])}>
                              <Plus size={10} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="section-card">
                  <div className="section-title">Driver Động cơ ({result.drivers_ranked.length})</div>
                  <table className="mini-table">
                    <thead>
                      <tr><th>Driver</th><th>Điểm</th><th>Giá</th><th></th></tr>
                    </thead>
                    <tbody>
                      {result.drivers_ranked.map((d) => (
                        <tr key={d.id}>
                          <td>
                            <b>{d.name}</b>
                            <div style={{ fontSize: 9.5, color: "#64748b" }}>{d.reason}</div>
                          </td>
                          <td><ScoreBar score={d.score} /></td>
                          <td>${d.unit_price_usd.toFixed(1)}</td>
                          <td>
                            <button className="btn" style={{ padding: "2px 5px", fontSize: 10 }} onClick={() => onAddHardwareBundle([{ id: d.id, qty: 1 }])}>
                              <Plus size={10} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {result.sensors_ranked && result.sensors_ranked.length > 0 && (
                <div className="section-card">
                  <div className="section-title">Cảm biến đề xuất theo bài toán ({result.sensors_ranked.length})</div>
                  <table className="mini-table">
                    <thead>
                      <tr><th>Cảm biến</th><th>Điểm</th><th>Khối lượng</th><th>Giá</th><th></th></tr>
                    </thead>
                    <tbody>
                      {result.sensors_ranked.map((sn) => (
                        <tr key={sn.id}>
                          <td>
                            <b>{sn.name}</b>
                            <div style={{ fontSize: 9.5, color: "#64748b" }}>{sn.reason}</div>
                          </td>
                          <td><ScoreBar score={sn.score} /></td>
                          <td>{sn.mass_g} g</td>
                          <td>${sn.unit_price_usd.toFixed(1)}</td>
                          <td>
                            <button className="btn" style={{ padding: "2px 5px", fontSize: 10 }} onClick={() => onAddHardwareBundle([{ id: sn.id, qty: 1 }])}>
                              <Plus size={10} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : viewTab === "materials" ? (
            <div className="section-card">
              <div className="section-title"><Box size={13} /> Xếp hạng Vật liệu Khung & Vỏ ({result.materials_ranked.length})</div>
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>Vật liệu</th>
                    <th>Khối lượng riêng</th>
                    <th>Yield XY / Z</th>
                    <th>SF XY / Z</th>
                    <th>Biên Tg</th>
                    <th>Điểm</th>
                    <th>Đánh giá</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {result.materials_ranked.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <b>{m.id}</b>
                        <div style={{ fontSize: 9.5, color: "#64748b" }}>{m.reason}</div>
                      </td>
                      <td>{m.density_g_cm3} g/cm3</td>
                      <td>{m.yield_xy_mpa} / {m.yield_z_mpa} MPa</td>
                      <td>{m.sf_xy.toFixed(2)} / {m.sf_z.toFixed(2)}</td>
                      <td>{m.tg_margin_c >= 0 ? `+${m.tg_margin_c}` : m.tg_margin_c} C</td>
                      <td><ScoreBar score={m.score} /></td>
                      <td><span className={verdictBadgeClass(m.verdict)}>{verdictLabelVi(m.verdict)}</span></td>
                      <td>
                        <button className="btn" style={{ padding: "2px 6px", fontSize: 10 }} onClick={() => onApplyMaterial(m.id)}>
                          Chọn Tab 2
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <>
              <div className="section-card">
                <div className="section-title"><FileText size={13} /> Lưu Snapshot & So sánh Phương án A/B</div>
                <div style={{ display: "flex", gap: 6 }}>
                  <input className="input" value={snapLabel} onChange={(e) => setSnapLabel(e.target.value)} placeholder="Tên phương án..." />
                  <button className="btn btn-primary" onClick={handleSaveSnapshot}>
                    Lưu Snapshot
                  </button>
                  <button className="btn" onClick={handleExportHtmlReport}>
                    Xuất Báo cáo HTML
                  </button>
                </div>
                {reportPath && (
                  <div style={{ fontSize: 11, color: "#86efac" }}>
                    Đã xuất báo cáo HTML tại: <code>{reportPath}</code>
                  </div>
                )}

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 6, marginTop: 6 }}>
                  <select className="select" value={snapA} onChange={(e) => setSnapA(e.target.value)}>
                    <option value="">Chọn Snapshot A</option>
                    {snapshots.map((s) => (
                      <option key={s.id} value={s.id}>{s.label} ({s.material_id})</option>
                    ))}
                  </select>
                  <select className="select" value={snapB} onChange={(e) => setSnapB(e.target.value)}>
                    <option value="">Chọn Snapshot B</option>
                    {snapshots.map((s) => (
                      <option key={s.id} value={s.id}>{s.label} ({s.material_id})</option>
                    ))}
                  </select>
                  <button className="btn" onClick={handleCompareAB}>So sánh A vs B</button>
                </div>

                {comparison && (
                  <table className="mini-table" style={{ marginTop: 8 }}>
                    <thead>
                      <tr>
                        <th>Chỉ tiêu</th>
                        <th>A: {comparison.snapshot_a.label}</th>
                        <th>B: {comparison.snapshot_b.label}</th>
                        <th>Chênh lệch</th>
                        <th>Thắng</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparison.comparison.map((row) => (
                        <tr key={row.key}>
                          <td>{row.metric}</td>
                          <td>{row.a}</td>
                          <td>{row.b}</td>
                          <td>{row.delta >= 0 ? `+${row.delta}` : row.delta} ({row.delta_pct}%)</td>
                          <td>
                            <span className={`badge ${row.winner === "TIE" ? "" : "badge-ok"}`}>{row.winner}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
