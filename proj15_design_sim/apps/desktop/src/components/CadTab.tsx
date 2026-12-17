import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Hammer,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { CadDesignerPanel, StarterCadDoc } from "./CadDesignerPanel";
import type {
  CadFeature,
  CadSketch,
  CadStandardsResponse,
  DfmReport,
  FastenersBundle,
  HoleSpec,
  MaterialProfile,
} from "../types/robocad";

export type CadAuthoringMode = "designer" | "wizard";

export type WizardType =
  | "plate"
  | "l_bracket"
  | "spur_gear"
  | "extrusion"
  | "servo_mount"
  | "enclosure"
  | "fastener_preview";

export type ManufacturingProcess = "3d_print_fdm" | "laser_cut" | "cnc_2d" | "cnc_3axis";

export interface CadState {
  process: ManufacturingProcess;
  wizardType: WizardType;
  plateLength: number;
  plateWidth: number;
  plateThickness: number;
  filletRadius: number;
  edgeMargin: number;
  holePattern: string;
  weightReduction: boolean;
  bracketUpright: number;
  bracketGusset: boolean;
  gearModule: number;
  gearTeeth: number;
  gearThickness: number;
  boreDiameter: number;
  extrusionProfile: number;
  extrusionLength: number;
  servoModel: string;
  encHeight: number;
  fastenerPreviewType: string;
  fastenerPreviewLen: number;
  useIsoHoles: boolean;
  threadSize: string;
  holeFit: string;
  customHoleDiameter: number;
  includeNut: boolean;
  materialId: string;
  infill: number;
  orientation: string;
  applyTolerance: boolean;
  kerfMm: number;
  nozzleMm: number;
  toolDiameterMm: number;
}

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

const DFM_STATUS_VI: Record<string, string> = {
  PASS: "ĐẠT",
  WARN: "LƯU Ý",
  FAIL: "KHÔNG ĐẠT",
};

interface Props {
  authoringMode: CadAuthoringMode;
  sketches: CadSketch[];
  activeSketchId: string;
  features: CadFeature[];
  featureLog?: Array<{ id: string; type: string; status: string; message: string }>;
  onSelectSketch: (id: string) => void;
  onAddSketch: () => void;
  onLoadStarter: (doc: StarterCadDoc) => void;
  onUpdateFeatures: (features: CadFeature[]) => void;
  onOpenSketchView: () => void;
  state: CadState;
  onChange: (patch: Partial<CadState>) => void;
  materials: Record<string, MaterialProfile>;
  standards: CadStandardsResponse | null;
  holeSpec: HoleSpec | null | undefined;
  fasteners: FastenersBundle | undefined;
  dfmReport: DfmReport | undefined;
}

export function CadTab({
  authoringMode,
  sketches,
  activeSketchId,
  features,
  featureLog,
  onSelectSketch,
  onAddSketch,
  onLoadStarter,
  onUpdateFeatures,
  onOpenSketchView,
  state,
  onChange,
  materials,
  standards,
  holeSpec,
  fasteners,
  dfmReport,
}: Props) {
  const mat = materials[state.materialId];

  return (
    <>
      {/* 1. Công nghệ gia công (In 3D & Cắt 2D/CNC) */}
      <div className="section-card">
        <div className="section-title">
          <Hammer size={13} /> Công nghệ chế tạo
        </div>
        <select
          className="select"
          value={state.process}
          onChange={(e) => {
            const nextProc = e.target.value as ManufacturingProcess;
            const patch: Partial<CadState> = { process: nextProc };
            if (nextProc === "laser_cut" && materials["Acrylic_PMMA_Laser"]) {
              patch.materialId = "Acrylic_PMMA_Laser";
              patch.orientation = "XY";
            } else if (nextProc === "cnc_2d" && materials["Carbon_Fiber_3K_Sheet"]) {
              patch.materialId = "Carbon_Fiber_3K_Sheet";
              patch.orientation = "XY";
            } else if (nextProc === "cnc_3axis" && materials["Aluminum_6061_T6"]) {
              patch.materialId = "Aluminum_6061_T6";
            } else if (nextProc === "3d_print_fdm" && materials["PLA_Standard"]) {
              patch.materialId = "PLA_Standard";
            }
            onChange(patch);
          }}
        >
          <option value="3d_print_fdm">In 3D nhựa (FDM)</option>
          <option value="laser_cut">Cắt Laser 2D (Mica / Gỗ / Thép tấm)</option>
          <option value="cnc_2d">Cắt CNC 2D / Waterjet (Carbon / Nhôm tấm)</option>
          <option value="cnc_3axis">Phay CNC 3 trục (Kim loại khối)</option>
        </select>

        {state.process === "3d_print_fdm" && (
          <label className="field-label">
            <span className="field-row">
              <span>Đầu phun (Nozzle)</span>
              <span className="num-val">{state.nozzleMm} mm</span>
            </span>
            <select
              className="select"
              value={state.nozzleMm}
              onChange={(e) => onChange({ nozzleMm: Number(e.target.value) })}
            >
              <option value={0.2}>0.2 mm (Chi tiết mịn)</option>
              <option value={0.4}>0.4 mm (Tiêu chuẩn)</option>
              <option value={0.6}>0.6 mm (Chịu lực / Sợi Carbon)</option>
              <option value={0.8}>0.8 mm (In nhanh thành dày)</option>
            </select>
          </label>
        )}

        {state.process === "laser_cut" && (
          <label className="field-label">
            <span className="field-row">
              <span>Bù khe cắt Laser (Kerf)</span>
              <span className="num-val">{state.kerfMm.toFixed(2)} mm</span>
            </span>
            <input
              type="range"
              min={0.05}
              max={0.35}
              step={0.01}
              value={state.kerfMm}
              onChange={(e) => onChange({ kerfMm: Number(e.target.value) })}
            />
          </label>
        )}

        {(state.process === "cnc_2d" || state.process === "cnc_3axis") && (
          <label className="field-label">
            <span className="field-row">
              <span>Đường kính dao phay (Endmill)</span>
              <span className="num-val">{state.toolDiameterMm} mm</span>
            </span>
            <select
              className="select"
              value={state.toolDiameterMm}
              onChange={(e) => onChange({ toolDiameterMm: Number(e.target.value) })}
            >
              <option value={2.0}>Dao 2.0 mm</option>
              <option value={3.175}>Dao 3.175 mm (1/8 inch)</option>
              <option value={4.0}>Dao 4.0 mm</option>
              <option value={6.0}>Dao 6.0 mm</option>
            </select>
          </label>
        )}
      </div>

      {/* 2. Thiết kế tự do (Sketch + Feature Tree) HOẶC Thư viện mẫu nhanh */}
      {authoringMode === "designer" ? (
        <CadDesignerPanel
          sketches={sketches}
          activeSketchId={activeSketchId}
          features={features}
          featureLog={featureLog}
          onSelectSketch={onSelectSketch}
          onAddSketch={onAddSketch}
          onLoadStarter={onLoadStarter}
          onUpdateFeatures={onUpdateFeatures}
          onOpenSketchView={onOpenSketchView}
        />
      ) : (
        <div className="section-card">
          <div className="section-title">
            <Wrench size={13} /> Thư viện mẫu tham số (7 mẫu)
          </div>
          <select
            className="select"
            value={state.wizardType}
            onChange={(e) => onChange({ wizardType: e.target.value as WizardType })}
          >
            <option value="plate">Tấm đế gá mạch / Khung tấm cắt</option>
            <option value="l_bracket">Ke góc L 90 độ (Có gân tăng cứng)</option>
            <option value="spur_gear">Bánh răng thẳng (Spur Gear)</option>
            <option value="extrusion">Nhôm định hình T-Slot (2020 / 3030)</option>
            <option value="servo_mount">Ngàm gá Servo (STS3215 / MG996R)</option>
            <option value="enclosure">Vỏ hộp mạch ngàm gài (Có trụ PCB + USB)</option>
            <option value="fastener_preview">Thư viện Đinh vít & Đai ốc ISO 3D</option>
          </select>

          {(state.wizardType === "plate" || state.wizardType === "enclosure") && (
            <>
              <label className="field-label">
                <span className="field-row">
                  <span>Chiều dài</span>
                  <span className="num-val">{state.plateLength} mm</span>
                </span>
                <input
                  type="range"
                  min={50}
                  max={240}
                  value={state.plateLength}
                  onChange={(e) => onChange({ plateLength: Number(e.target.value) })}
                />
              </label>
              <label className="field-label">
                <span className="field-row">
                  <span>Chiều rộng</span>
                  <span className="num-val">{state.plateWidth} mm</span>
                </span>
                <input
                  type="range"
                  min={35}
                  max={180}
                  value={state.plateWidth}
                  onChange={(e) => onChange({ plateWidth: Number(e.target.value) })}
                />
              </label>
            </>
          )}

          {state.wizardType === "plate" && (
            <>
              <label className="field-label">
                <span className="field-row">
                  <span>Độ dày tấm</span>
                  <span className="num-val">{state.plateThickness} mm</span>
                </span>
                <input
                  type="range"
                  min={1.5}
                  max={15}
                  step={0.5}
                  value={state.plateThickness}
                  onChange={(e) => onChange({ plateThickness: Number(e.target.value) })}
                />
              </label>
              <label className="field-label">
                <span className="field-row">
                  <span>Bo góc / Cách mép lỗ</span>
                  <span className="num-val">R{state.filletRadius} / {state.edgeMargin} mm</span>
                </span>
                <div className="btn-row">
                  <input
                    type="range"
                    min={0}
                    max={14}
                    step={1}
                    value={state.filletRadius}
                    onChange={(e) => onChange({ filletRadius: Number(e.target.value) })}
                    style={{ flex: 1 }}
                  />
                  <input
                    type="range"
                    min={4}
                    max={18}
                    step={1}
                    value={state.edgeMargin}
                    onChange={(e) => onChange({ edgeMargin: Number(e.target.value) })}
                    style={{ flex: 1 }}
                  />
                </div>
              </label>
              <label className="field-label">
                <span>Bố trí lỗ bắt vít</span>
                <select
                  className="select"
                  value={state.holePattern}
                  onChange={(e) => onChange({ holePattern: e.target.value })}
                >
                  <option value="corners_4">4 lỗ góc tiêu chuẩn</option>
                  <option value="grid_6">6 lỗ dọc biên</option>
                  <option value="bolt_circle_6">6 lỗ chia vòng tròn (PCD)</option>
                </select>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={state.weightReduction}
                  onChange={(e) => onChange({ weightReduction: e.target.checked })}
                />
                Khoét rỗng giữa để giảm khối lượng
              </label>
            </>
          )}

          {state.wizardType === "l_bracket" && (
            <>
              <label className="field-label">
                <span className="field-row">
                  <span>Cạnh đáy / Cạnh đứng</span>
                  <span className="num-val">{state.plateLength} / {state.bracketUpright} mm</span>
                </span>
                <div className="btn-row">
                  <input
                    type="range"
                    min={35}
                    max={140}
                    value={state.plateLength}
                    onChange={(e) => onChange({ plateLength: Number(e.target.value) })}
                    style={{ flex: 1 }}
                  />
                  <input
                    type="range"
                    min={30}
                    max={120}
                    value={state.bracketUpright}
                    onChange={(e) => onChange({ bracketUpright: Number(e.target.value) })}
                    style={{ flex: 1 }}
                  />
                </div>
              </label>
              <label className="field-label">
                <span className="field-row">
                  <span>Bề rộng / Độ dày</span>
                  <span className="num-val">{state.plateWidth} / {state.plateThickness} mm</span>
                </span>
                <div className="btn-row">
                  <input
                    type="range"
                    min={20}
                    max={90}
                    value={state.plateWidth}
                    onChange={(e) => onChange({ plateWidth: Number(e.target.value) })}
                    style={{ flex: 1 }}
                  />
                  <input
                    type="range"
                    min={2}
                    max={10}
                    step={0.5}
                    value={state.plateThickness}
                    onChange={(e) => onChange({ plateThickness: Number(e.target.value) })}
                    style={{ flex: 1 }}
                  />
                </div>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={state.bracketGusset}
                  onChange={(e) => onChange({ bracketGusset: e.target.checked })}
                />
                Thêm 2 gân tam giác tăng cứng
              </label>
            </>
          )}

          {state.wizardType === "spur_gear" && (
            <>
              <label className="field-label">
                <span className="field-row">
                  <span>Số răng</span>
                  <span className="num-val">{state.gearTeeth} răng</span>
                </span>
                <input
                  type="range"
                  min={10}
                  max={48}
                  value={state.gearTeeth}
                  onChange={(e) => onChange({ gearTeeth: Number(e.target.value) })}
                />
              </label>
              <label className="field-label">
                <span className="field-row">
                  <span>Mô-đun / Độ dày răng</span>
                  <span className="num-val">m{state.gearModule} / {state.gearThickness} mm</span>
                </span>
                <div className="btn-row">
                  <input
                    type="range"
                    min={1}
                    max={4}
                    step={0.5}
                    value={state.gearModule}
                    onChange={(e) => onChange({ gearModule: Number(e.target.value) })}
                    style={{ flex: 1 }}
                  />
                  <input
                    type="range"
                    min={3}
                    max={20}
                    value={state.gearThickness}
                    onChange={(e) => onChange({ gearThickness: Number(e.target.value) })}
                    style={{ flex: 1 }}
                  />
                </div>
              </label>
              <label className="field-label">
                <span className="field-row">
                  <span>Đường kính lỗ trục</span>
                  <span className="num-val">{state.boreDiameter} mm</span>
                </span>
                <input
                  type="range"
                  min={3}
                  max={16}
                  step={0.5}
                  value={state.boreDiameter}
                  onChange={(e) => onChange({ boreDiameter: Number(e.target.value) })}
                />
              </label>
            </>
          )}

          {state.wizardType === "extrusion" && (
            <>
              <select
                className="select"
                value={state.extrusionProfile}
                onChange={(e) => onChange({ extrusionProfile: Number(e.target.value) })}
              >
                <option value={20}>Nhôm 2020 (20 x 20 mm)</option>
                <option value={30}>Nhôm 3030 (30 x 30 mm)</option>
              </select>
              <label className="field-label">
                <span className="field-row">
                  <span>Chiều dài thanh</span>
                  <span className="num-val">{state.extrusionLength} mm</span>
                </span>
                <input
                  type="range"
                  min={60}
                  max={360}
                  step={10}
                  value={state.extrusionLength}
                  onChange={(e) => onChange({ extrusionLength: Number(e.target.value) })}
                />
              </label>
            </>
          )}

          {state.wizardType === "servo_mount" && (
            <select
              className="select"
              value={state.servoModel}
              onChange={(e) => onChange({ servoModel: e.target.value })}
            >
              <option value="STS3215">Feetech STS3215 (30 kg.cm)</option>
              <option value="MG996R">TowerPro MG996R (11 kg.cm)</option>
            </select>
          )}

          {state.wizardType === "enclosure" && (
            <label className="field-label">
              <span className="field-row">
                <span>Chiều cao hộp</span>
                <span className="num-val">{state.encHeight} mm</span>
              </span>
              <input
                type="range"
                min={16}
                max={60}
                value={state.encHeight}
                onChange={(e) => onChange({ encHeight: Number(e.target.value) })}
              />
            </label>
          )}

          {state.wizardType === "fastener_preview" && (
            <>
              <select
                className="select"
                value={state.fastenerPreviewType}
                onChange={(e) => onChange({ fastenerPreviewType: e.target.value })}
              >
                <option value="shcs_bolt">Bu-lông lục giác chìm ISO 4762 (SHCS)</option>
                <option value="hex_nut">Đai ốc lục giác ISO 4032</option>
                <option value="flat_washer">Vòng đệm phẳng ISO 7089</option>
                <option value="heat_set_insert">Ống ren đồng ép nhiệt (Heat-Set Insert)</option>
                <option value="hex_standoff">Trụ lục giác bắt mạch (Standoff)</option>
              </select>
              <label className="field-label">
                <span className="field-row">
                  <span>Chiều dài thân ốc</span>
                  <span className="num-val">{state.fastenerPreviewLen} mm</span>
                </span>
                <input
                  type="range"
                  min={6}
                  max={40}
                  step={2}
                  value={state.fastenerPreviewLen}
                  onChange={(e) => onChange({ fastenerPreviewLen: Number(e.target.value) })}
                />
              </label>
            </>
          )}
        </div>
      )}

      {/* 3. Chuẩn Lỗ & Đinh vít ISO */}
      <div className="section-card">
        <div className="section-title">
          <ShieldCheck size={13} /> Chuẩn lỗ & Đinh vít ISO
        </div>
        <div className="btn-row">
          <select
            className="select"
            style={{ width: 82 }}
            value={state.threadSize}
            onChange={(e) => onChange({ threadSize: e.target.value })}
          >
            {(standards
              ? Object.keys(standards.iso_metric_fasteners)
              : ["M2", "M2.5", "M3", "M4", "M5", "M6", "M8"]
            ).map((sz) => (
              <option key={sz} value={sz}>
                {sz}
              </option>
            ))}
          </select>
          <select
            className="select"
            style={{ flex: 1 }}
            value={state.holeFit}
            onChange={(e) => onChange({ holeFit: e.target.value })}
          >
            {HOLE_FIT_VI.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        <label className="check-row">
          <input
            type="checkbox"
            checked={state.applyTolerance}
            onChange={(e) => onChange({ applyTolerance: e.target.checked })}
          />
          Tự động bù dung sai lỗ ({holeSpec ? `${holeSpec.compensation_mm >= 0 ? "+" : ""}${holeSpec.compensation_mm} mm` : "tự động"})
        </label>

        <label className="check-row">
          <input
            type="checkbox"
            checked={state.includeNut}
            onChange={(e) => onChange({ includeNut: e.target.checked })}
          />
          Kèm đai ốc ISO 4032 (khi bắt xuyên)
        </label>

        {holeSpec && (
          <div style={{ fontSize: 11, color: "#7dd3fc", background: "#0d121a", padding: "6px 8px", borderRadius: 5, border: "1px solid #222a36" }}>
            Đường kính lỗ gia công: <b>{holeSpec.final_hole_d_mm.toFixed(2)} mm</b> ({holeSpec.thread_size})
          </div>
        )}

        {fasteners && fasteners.bom.length > 0 && (
          <table className="mini-table">
            <thead>
              <tr>
                <th>Danh mục ốc vít ISO</th>
                <th>SL</th>
                <th>KL</th>
              </tr>
            </thead>
            <tbody>
              {fasteners.bom.map((b) => (
                <tr key={b.standard}>
                  <td>{b.standard}</td>
                  <td>{b.qty}</td>
                  <td>{b.total_mass_g} g</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* 4. Vật liệu tiêu chuẩn */}
      <div className="section-card">
        <div className="section-title">
          <Cpu size={13} /> Vật liệu tiêu chuẩn
        </div>
        <select
          className="select"
          value={state.materialId}
          onChange={(e) => onChange({ materialId: e.target.value })}
        >
          {Object.entries(materials).map(([key, m]) => (
            <option key={key} value={key}>
              {key} — {MATERIAL_CAT_VI[m.category] ?? m.category}
            </option>
          ))}
        </select>

        {mat && (
          <div className="spec-grid">
            <div className="spec-chip">
              <div className="spec-k">Khối lượng riêng</div>
              <div className="spec-v">{mat.density_g_cm3} g/cm3</div>
            </div>
            <div className="spec-chip">
              <div className="spec-k">Giới hạn chảy XY/Z</div>
              <div className="spec-v">{mat.yield_xy_mpa} / {mat.yield_z_mpa} MPa</div>
            </div>
            <div className="spec-chip">
              <div className="spec-k">Nhiệt mềm (Tg)</div>
              <div className="spec-v">{mat.tg_celsius} C</div>
            </div>
            <div className="spec-chip">
              <div className="spec-k">Dung sai / Kerf</div>
              <div className="spec-v">{mat.tolerance_hole_mm} / {mat.kerf_mm ?? 0} mm</div>
            </div>
          </div>
        )}

        {state.process === "3d_print_fdm" && mat?.category === "3d_print_plastic" && (
          <>
            <label className="field-label">
              <span className="field-row">
                <span>Độ đặc ruột in (Infill)</span>
                <span className="num-val">{Math.round(state.infill * 100)}%</span>
              </span>
              <input
                type="range"
                min={0.15}
                max={1.0}
                step={0.05}
                value={state.infill}
                onChange={(e) => onChange({ infill: Number(e.target.value) })}
              />
            </label>
            <label className="field-label">
              <span>Hướng đặt bàn in</span>
              <select
                className="select"
                value={state.orientation}
                onChange={(e) => onChange({ orientation: e.target.value })}
              >
                <option value="XY">Nằm phẳng XY (Chịu uốn tốt nhất)</option>
                <option value="XZ">Dựng nghiêng XZ</option>
                <option value="YZ">Dựng đứng YZ</option>
              </select>
            </label>
          </>
        )}
      </div>

      {/* 5. Kiểm tra sản xuất (DFM) */}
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
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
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
    </>
  );
}
