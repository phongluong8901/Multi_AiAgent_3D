import { useCallback, useEffect, useState } from "react";
import { Activity, Check, Copy, Play } from "lucide-react";
import { API_BASE } from "../utils/desktopBridge";

interface KalmanPreset {
  id: string;
  name: string;
  description: string;
  duration_s: number;
  dt_s: number;
  params: Record<string, number>;
}

interface KalmanResult {
  preset_id: string;
  name: string;
  t: number[];
  labels: { true: string; raw: string; meas: string; ekf: string };
  series: { true: number[]; raw: number[]; meas: number[]; ekf: number[]; bound_2sigma?: number[] };
  trajectories?: { true_xy: [number, number][]; odom_xy: [number, number][]; ekf_xy: [number, number][] };
  metrics: {
    rmse_raw: number;
    rmse_meas: number;
    rmse_ekf: number;
    rmse_reduction_pct: number;
    final_bias_est?: number;
    unit: string;
  };
  code: { cpp_h: string; python_py: string };
}

function SimplePlot({ res }: { res: KalmanResult }) {
  const w = 680;
  const h = 230;
  const padL = 52;
  const padR = 16;
  const padT = 24;
  const padB = 26;
  const n = res.t.length;
  if (n < 2) return null;

  const allVals = [...res.series.true, ...res.series.raw, ...res.series.ekf];
  const minT = res.t[0];
  const maxT = res.t[n - 1];
  let minY = Math.min(...allVals);
  let maxY = Math.max(...allVals);
  if (maxY - minY < 1e-3) {
    minY -= 1;
    maxY += 1;
  }
  const margin = (maxY - minY) * 0.1;
  minY -= margin;
  maxY += margin;

  const sx = (tv: number) => padL + ((tv - minT) / Math.max(1e-6, maxT - minT)) * (w - padL - padR);
  const sy = (yv: number) => padT + (1 - (yv - minY) / Math.max(1e-6, maxY - minY)) * (h - padT - padB);
  const toPath = (arr: number[]) =>
    arr.map((v, i) => `${i === 0 ? "M" : "L"}${sx(res.t[i]).toFixed(1)},${sy(v).toFixed(1)}`).join(" ");

  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} style={{ background: "#090f1d", border: "1px solid #1e293b", borderRadius: 8 }}>
      <text x={padL} y={15} fill="#cbd5e1" fontSize={11} fontWeight={600}>
        {res.name} ({res.metrics.unit})
      </text>
      <path d={toPath(res.series.raw)} fill="none" stroke="rgba(248,113,113,0.65)" strokeWidth={1.3} strokeDasharray="3 3" />
      <path d={toPath(res.series.true)} fill="none" stroke="#94a3b8" strokeWidth={1.6} />
      <path d={toPath(res.series.ekf)} fill="none" stroke="#38bdf8" strokeWidth={2.2} />
      <text x={padL} y={h - 6} fill="#64748b" fontSize={10}>t = {minT.toFixed(1)}s</text>
      <text x={w - padR} y={h - 6} textAnchor="end" fill="#64748b" fontSize={10}>t = {maxT.toFixed(1)}s</text>
      <text x={4} y={padT + 8} fill="#64748b" fontSize={9.5}>{maxY.toFixed(1)}</text>
      <text x={4} y={h - padB} fill="#64748b" fontSize={9.5}>{minY.toFixed(1)}</text>
    </svg>
  );
}

export function KalmanFilterPanel({ onStatus }: { onStatus: (msg: string) => void }) {
  const [presets, setPresets] = useState<KalmanPreset[]>([]);
  const [presetId, setPresetId] = useState<string>("imu_attitude_ekf");
  const [params, setParams] = useState<Record<string, number>>({});
  const [result, setResult] = useState<KalmanResult | null>(null);
  const [codeLang, setCodeLang] = useState<"cpp_h" | "python_py">("cpp_h");
  const [copied, setCopied] = useState(false);

  const runSim = useCallback(
    async (pid: string, pmap?: Record<string, number>) => {
      try {
        const res = await fetch(`${API_BASE}/api/mathlab/kalman/simulate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preset_id: pid, params: pmap }),
        });
        if (!res.ok) throw new Error(await res.text());
        const data: KalmanResult = await res.json();
        setResult(data);
        onStatus(`[INFO] EKF/Kalman '${pid}': RMSE giảm ${data.metrics.rmse_reduction_pct}% (${data.metrics.rmse_raw} -> ${data.metrics.rmse_ekf} ${data.metrics.unit})`);
      } catch (err) {
        onStatus(`[ERROR] Lỗi mô phỏng Kalman/EKF: ${String(err)}`);
      }
    },
    [onStatus]
  );

  useEffect(() => {
    fetch(`${API_BASE}/api/mathlab/kalman/presets`)
      .then((r) => r.json())
      .then((d) => {
        const list: KalmanPreset[] = d.presets || [];
        setPresets(list);
        if (list.length > 0) {
          setPresetId(list[0].id);
          setParams(list[0].params);
          runSim(list[0].id, list[0].params);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activePreset = presets.find((p) => p.id === presetId);
  const codeText = result ? result.code[codeLang] : "";

  return (
    <div className="workspace-body" style={{ overflow: "hidden", flex: 1, minHeight: 0 }}>
      <aside className="sidebar" style={{ width: 340, gap: 10 }}>
        <div className="section-card">
          <div className="section-title">
            <Activity size={13} /> Bộ lọc Kalman & EKF (Ma trận hiệp phương sai)
          </div>
          <select
            className="select"
            value={presetId}
            onChange={(e) => {
              const next = presets.find((p) => p.id === e.target.value);
              setPresetId(e.target.value);
              if (next) {
                setParams(next.params);
                runSim(next.id, next.params);
              }
            }}
          >
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {activePreset && (
            <div style={{ fontSize: 10.5, color: "#94a3b8", lineHeight: 1.4 }}>{activePreset.description}</div>
          )}
        </div>

        <div className="section-card">
          <div className="section-title">Chỉnh ma trận nhiễu Q (quá trình) & R (cảm biến)</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {Object.entries(params).map(([k, val]) => (
              <label key={k} className="field-label">
                <span>{k}</span>
                <input
                  type="number"
                  step="any"
                  className="input"
                  value={val}
                  onChange={(e) => setParams((prev) => ({ ...prev, [k]: Number(e.target.value) || 0 }))}
                />
              </label>
            ))}
          </div>
          <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={() => runSim(presetId, params)}>
            <Play size={12} /> Chạy lại EKF / Kalman
          </button>
        </div>

        {result && (
          <div className="section-card" style={{ borderColor: "#0284c7" }}>
            <div className="section-title">Kết quả lọc nhiễu & khử trôi</div>
            <div style={{ fontSize: 11.5, lineHeight: 1.6, color: "#e2e8f0" }}>
              <div>RMSE cảm biến thô: <b style={{ color: "#f87171" }}>{result.metrics.rmse_raw} {result.metrics.unit}</b></div>
              <div>RMSE sau EKF: <b style={{ color: "#38bdf8" }}>{result.metrics.rmse_ekf} {result.metrics.unit}</b></div>
              <div>Cải thiện độ chính xác: <b style={{ color: "#4ade80" }}>+{result.metrics.rmse_reduction_pct}%</b></div>
              {result.metrics.final_bias_est !== undefined && (
                <div>Gyro bias ước lượng: <b>{result.metrics.final_bias_est} rad/s</b></div>
              )}
            </div>
          </div>
        )}
      </aside>

      <main style={{ flex: 1, padding: 14, overflowY: "auto", display: "flex", flexDirection: "column", gap: 12 }}>
        {result && <SimplePlot res={result} />}
        {result?.trajectories && (
          <div className="section-card">
            <div className="section-title">Quỹ đạo 2D: Thật (xám) vs Odom thô (đỏ) vs EKF (xanh dương)</div>
            <svg width="100%" viewBox="0 0 640 200" style={{ background: "#090f1d", borderRadius: 8 }}>
              {(() => {
                const pts = [...result.trajectories!.true_xy, ...result.trajectories!.odom_xy, ...result.trajectories!.ekf_xy];
                const xs = pts.map((p) => p[0]);
                const ys = pts.map((p) => p[1]);
                const minX = Math.min(...xs) - 0.5;
                const maxX = Math.max(...xs) + 0.5;
                const minY = Math.min(...ys) - 0.5;
                const maxY = Math.max(...ys) + 0.5;
                const sx = (x: number) => 24 + ((x - minX) / Math.max(0.1, maxX - minX)) * 592;
                const sy = (y: number) => 180 - ((y - minY) / Math.max(0.1, maxY - minY)) * 160;
                const pStr = (arr: [number, number][]) => arr.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ");
                return (
                  <>
                    <path d={pStr(result.trajectories!.odom_xy)} fill="none" stroke="rgba(248,113,113,0.75)" strokeWidth={1.6} strokeDasharray="4 3" />
                    <path d={pStr(result.trajectories!.true_xy)} fill="none" stroke="#94a3b8" strokeWidth={1.8} />
                    <path d={pStr(result.trajectories!.ekf_xy)} fill="none" stroke="#38bdf8" strokeWidth={2.3} />
                  </>
                );
              })()}
            </svg>
          </div>
        )}

        <div className="section-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div className="segmented">
              <button className={`seg-btn ${codeLang === "cpp_h" ? "active" : ""}`} onClick={() => setCodeLang("cpp_h")}>C++17 (ESP32 / STM32)</button>
              <button className={`seg-btn ${codeLang === "python_py" ? "active" : ""}`} onClick={() => setCodeLang("python_py")}>Python / ROS2</button>
            </div>
            <button
              className="btn"
              onClick={() => {
                navigator.clipboard.writeText(codeText);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Đã chép" : "Sao chép code"}
            </button>
          </div>
          <pre style={{ margin: 0, padding: 10, background: "#090f1d", border: "1px solid #1e293b", borderRadius: 6, fontSize: 11, color: "#bae6fd", overflowX: "auto", maxHeight: 220 }}>
            {codeText}
          </pre>
        </div>
      </main>
    </div>
  );
}
