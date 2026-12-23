import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Play,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import type {
  AssemblySceneItem,
  DeployedMathController,
  MathPreset,
  MathSimResult,
  MathStateDef,
} from "../types/robocad";
import { API_BASE } from "../utils/desktopBridge";
import { MathMotionAnimator } from "./MathMotionAnimator";
import { RoboticsToolboxPanel } from "./RoboticsToolboxPanel";
import { KalmanFilterPanel } from "./KalmanFilterPanel";
import { SimulinkBlockEditor } from "./SimulinkBlockEditor";

type CodeLang = "matlab_m" | "cpp_h" | "python_py";

interface SilVerifyResult {
  lang: CodeLang;
  status: "PASSED" | "WARN" | "FAILED";
  backend_used: string;
  primary_state: string;
  compile_time_ms: number;
  exec_time_ms: number;
  rmse_y: number | null;
  max_abs_err_y: number | null;
  rmse_u: number | null;
  max_abs_err_u: number | null;
  match_pct: number;
  error: string | null;
  console_log: string;
  t: number[];
  ref_y: number[];
  code_y: number[];
  ref_u: number[];
  code_u: number[];
}

const CURVE_COLORS = ["#38bdf8", "#f59e0b", "#22c55e", "#a78bfa", "#f43f5e", "#2dd4bf"];

interface Props {
  initialResult?: MathSimResult | null;
  assemblyItems?: AssemblySceneItem[];
  onResultChange?: (res: MathSimResult) => void;
  onControllerDeployed: (ctrl: DeployedMathController, switchToTab4: boolean) => void;
  onStatus: (msg: string) => void;
}

function MultiCurvePlot({
  title,
  t,
  series,
  keys,
  refKey,
  yLabel,
}: {
  title: string;
  t: number[];
  series: Record<string, number[]>;
  keys: string[];
  refKey?: string;
  yLabel: string;
}) {
  const w = 620;
  const h = 195;
  const padL = 52;
  const padR = 16;
  const padT = 26;
  const padB = 26;

  const validKeys = keys.filter((k) => Array.isArray(series[k]) && series[k].length >= 2);
  if (t.length < 2 || validKeys.length === 0) {
    return null;
  }

  const allVals: number[] = [];
  for (const k of validKeys) {
    for (const v of series[k]) allVals.push(v);
  }
  if (refKey && Array.isArray(series[refKey])) {
    for (const v of series[refKey]) allVals.push(v);
  }

  const minT = t[0];
  const maxT = t[t.length - 1];
  let minY = Math.min(...allVals);
  let maxY = Math.max(...allVals);
  if (Math.abs(maxY - minY) < 1e-6) {
    minY -= 1;
    maxY += 1;
  } else {
    const pad = (maxY - minY) * 0.08;
    minY -= pad;
    maxY += pad;
  }
  const spanT = Math.max(1e-6, maxT - minT);
  const spanY = Math.max(1e-6, maxY - minY);

  const toX = (tv: number) => padL + ((tv - minT) / spanT) * (w - padL - padR);
  const toY = (yv: number) => h - padB - ((yv - minY) / spanY) * (h - padT - padB);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => minY + f * spanY);
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => minT + f * spanT);

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{
        width: "100%",
        background: "#0a101d",
        border: "1px solid #1e293b",
        borderRadius: 7,
      }}
    >
      <text x={padL} y={16} fill="#e2e8f0" fontSize="11" fontWeight="600">
        {title}
      </text>
      {/* Legend */}
      <g transform={`translate(${w - padR}, 15)`}>
        {validKeys.map((k, i) => (
          <g key={k} transform={`translate(${-(validKeys.length - i) * 74}, 0)`}>
            <line x1={0} y1={-3} x2={12} y2={-3} stroke={CURVE_COLORS[i % CURVE_COLORS.length]} strokeWidth={2.2} />
            <text x={16} y={0} fill="#cbd5e1" fontSize="9.5">
              {k}
            </text>
          </g>
        ))}
      </g>

      {/* Grid lines */}
      {yTicks.map((yv, i) => {
        const py = toY(yv);
        return (
          <g key={`yt_${i}`}>
            <line x1={padL} y1={py} x2={w - padR} y2={py} stroke="#1a2436" strokeDasharray="3 3" />
            <text x={padL - 6} y={py + 3} textAnchor="end" fill="#64748b" fontSize="9">
              {yv.toFixed(Math.abs(yv) >= 10 ? 1 : 2)}
            </text>
          </g>
        );
      })}
      {xTicks.map((tv, i) => {
        const px = toX(tv);
        return (
          <g key={`xt_${i}`}>
            <line x1={px} y1={padT} x2={px} y2={h - padB} stroke="#1a2436" strokeDasharray="3 3" />
            <text x={px} y={h - 9} textAnchor="middle" fill="#64748b" fontSize="9">
              {tv.toFixed(2)}s
            </text>
          </g>
        );
      })}

      {/* Axes */}
      <line x1={padL} y1={padT} x2={padL} y2={h - padB} stroke="#334155" />
      <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="#334155" />
      <text x={12} y={(padT + h - padB) * 0.5} fill="#64748b" fontSize="9" transform={`rotate(-90 12 ${(padT + h - padB) * 0.5})`} textAnchor="middle">
        {yLabel}
      </text>

      {/* Reference dashed curve */}
      {refKey && Array.isArray(series[refKey]) && series[refKey].length >= 2 && (
        <polyline
          fill="none"
          stroke="#94a3b8"
          strokeWidth={1.3}
          strokeDasharray="5 4"
          points={series[refKey].map((yv, i) => `${toX(t[i]).toFixed(1)},${toY(yv).toFixed(1)}`).join(" ")}
        />
      )}

      {/* Data curves */}
      {validKeys.map((k, ki) => (
        <polyline
          key={k}
          fill="none"
          stroke={CURVE_COLORS[ki % CURVE_COLORS.length]}
          strokeWidth={2}
          points={series[k].map((yv, i) => `${toX(t[i]).toFixed(1)},${toY(yv).toFixed(1)}`).join(" ")}
        />
      ))}
    </svg>
  );
}

function PhasePlot({
  series,
  pair,
}: {
  series: Record<string, number[]>;
  pair: [string, string];
}) {
  const [xk, yk] = pair;
  const xs = series[xk] ?? [];
  const ys = series[yk] ?? [];
  const w = 620;
  const h = 168;
  const padL = 52;
  const padR = 16;
  const padT = 22;
  const padB = 24;

  if (xs.length < 2 || ys.length < 2) return null;

  let minX = Math.min(...xs);
  let maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  if (Math.abs(maxX - minX) < 1e-6) { minX -= 1; maxX += 1; }
  if (Math.abs(maxY - minY) < 1e-6) { minY -= 1; maxY += 1; }
  const pxPad = (maxX - minX) * 0.08;
  const pyPad = (maxY - minY) * 0.08;
  minX -= pxPad; maxX += pxPad; minY -= pyPad; maxY += pyPad;

  const toX = (v: number) => padL + ((v - minX) / (maxX - minX)) * (w - padL - padR);
  const toY = (v: number) => h - padB - ((v - minY) / (maxY - minY)) * (h - padT - padB);

  const pts = xs.map((xv, i) => `${toX(xv).toFixed(1)},${toY(ys[i]).toFixed(1)}`).join(" ");

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{
        width: "100%",
        background: "#0a101d",
        border: "1px solid #1e293b",
        borderRadius: 7,
      }}
    >
      <text x={padL} y={14} fill="#e2e8f0" fontSize="10.5" fontWeight="600">
        Đồ thị Pha / Quỹ đạo 2D ({xk} vs {yk})
      </text>
      <line x1={padL} y1={padT} x2={padL} y2={h - padB} stroke="#334155" />
      <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="#334155" />
      <polyline fill="none" stroke="#22c55e" strokeWidth={2} points={pts} />
      <circle cx={toX(xs[0])} cy={toY(ys[0])} r={4} fill="#38bdf8" />
      <circle cx={toX(xs[xs.length - 1])} cy={toY(ys[ys.length - 1])} r={4} fill="#f59e0b" />
      <text x={(padL + w - padR) * 0.5} y={h - 6} fill="#64748b" fontSize="9.5" textAnchor="middle">
        {xk} ({minX.toFixed(2)} .. {maxX.toFixed(2)})
      </text>
      <text x={padL + 6} y={padT + 11} fill="#64748b" fontSize="9">
        {yk}: {maxY.toFixed(2)}
      </text>
      <text x={w - padR} y={14} textAnchor="end" fill="#94a3b8" fontSize="9">
        Xanh: Bắt đầu | Cam: Kết thúc
      </text>
    </svg>
  );
}

export function TabMathLabWorkspace({ initialResult = null, assemblyItems = [], onResultChange, onControllerDeployed, onStatus }: Props) {
  const [presets, setPresets] = useState<MathPreset[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState("dc_motor_pid");
  const [modelName, setModelName] = useState("Động cơ DC + Điều khiển tốc độ PID");
  const [targetKind, setTargetKind] = useState("motor_pid");
  const [params, setParams] = useState<Record<string, number>>({});
  const [states, setStates] = useState<MathStateDef[]>([]);
  const [controlExpr, setControlExpr] = useState("");
  const [auxExprs, setAuxExprs] = useState<Record<string, string>>({});
  const [dtS, setDtS] = useState(0.001);
  const [durationS, setDurationS] = useState(2.0);
  const [primaryState, setPrimaryState] = useState("w");
  const [refKey, setRefKey] = useState("ref");
  const [plotYKeys, setPlotYKeys] = useState<string[]>(["w", "i"]);
  const [phasePair, setPhasePair] = useState<[string, string]>(["w", "i"]);
  const [equationsLatex, setEquationsLatex] = useState<string[]>([]);

  const [newParamKey, setNewParamKey] = useState("");
  const [newParamVal, setNewParamVal] = useState(1.0);

  const [simResult, setSimResult] = useState<MathSimResult | null>(initialResult);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tuningBusy, setTuningBusy] = useState(false);
  const [bodeBusy, setBodeBusy] = useState(false);
  const [bodeData, setBodeData] = useState<{
    linearization_method?: string;
    poles?: Array<{ re: number; im: number }>;
    system_stable_linear?: boolean;
    freq_rad_s: number[];
    mag_db: number[];
    phase_deg: number[];
    phase_margin_deg: number | null;
    gain_margin_db: number | null;
    bandwidth_rad_s: number | null;
  } | null>(null);

  const handleAutoTunePid = async () => {
    setTuningBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/mathlab/autotune`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: modelName,
          target_controller_kind: targetKind,
          params,
          states,
          control_expr: controlExpr,
          aux_exprs: auxExprs,
          dt_s: dtS,
          duration_s: durationS,
          primary_state: primaryState,
          ref_key: refKey,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const nextParams = { ...params, ...(data.tuned_params ?? {}) };
      setParams(nextParams);
      onStatus(
        `Auto-Tune PID: giảm ITAE ${data.improvement_pct}% (${data.itae_before} -> ${data.itae_after}, ${data.evaluations} vòng RK4)`
      );
      runSimulation({ params: nextParams });
    } catch {
      onStatus("Lỗi chạy Auto-Tune PID (ITAE)");
    } finally {
      setTuningBusy(false);
    }
  };

  const handleComputeBode = async () => {
    setBodeBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/mathlab/bode`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_controller_kind: targetKind,
          params,
          states,
          control_expr: controlExpr,
          aux_exprs: auxExprs,
          primary_state: primaryState,
          ref_key: refKey,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setBodeData(data);
      onStatus(
        `Đã tính Bode: PM=${data.phase_margin_deg ?? "—"}° | GM=${data.gain_margin_db ?? "—"} dB | BW=${data.bandwidth_rad_s ?? "—"} rad/s`
      );
    } catch {
      onStatus("Lỗi tính biểu đồ Bode");
    } finally {
      setBodeBusy(false);
    }
  };

  const [codeLang, setCodeLang] = useState<CodeLang>("matlab_m");
  const [copied, setCopied] = useState(false);
  const [deployName, setDeployName] = useState("MathLab_DC_PID");
  const [deploying, setDeploying] = useState(false);

  const applyPreset = useCallback((p: MathPreset) => {
    setSelectedPresetId(p.id);
    setModelName(p.name);
    setTargetKind(p.target_controller_kind);
    setParams({ ...p.params });
    setStates(p.states.map((s) => ({ ...s })));
    setControlExpr(p.control_expr);
    setAuxExprs({ ...p.aux_exprs });
    setDtS(p.dt_s);
    setDurationS(p.duration_s);
    setPrimaryState(p.primary_state);
    setRefKey(p.ref_key);
    setPlotYKeys([...p.plot_y_keys]);
    setPhasePair([...p.phase_pair]);
    setEquationsLatex([...p.equations_latex]);
    setDeployName(`MathLab_${p.id}`);
  }, []);

  const runSimulation = useCallback(
    async (override?: Partial<{
      name: string;
      targetKind: string;
      params: Record<string, number>;
      states: MathStateDef[];
      controlExpr: string;
      auxExprs: Record<string, string>;
      dtS: number;
      durationS: number;
      primaryState: string;
      refKey: string;
      plotYKeys: string[];
      phasePair: [string, string];
      autoLqr: boolean;
    }>) => {
      setRunning(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`${API_BASE}/api/mathlab/simulate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: override?.name ?? modelName,
            target_controller_kind: override?.targetKind ?? targetKind,
            params: override?.params ?? params,
            states: override?.states ?? states,
            control_expr: override?.controlExpr ?? controlExpr,
            aux_exprs: override?.auxExprs ?? auxExprs,
            dt_s: override?.dtS ?? dtS,
            duration_s: override?.durationS ?? durationS,
            primary_state: override?.primaryState ?? primaryState,
            ref_key: override?.refKey ?? refKey,
            plot_y_keys: override?.plotYKeys ?? plotYKeys,
            phase_pair: override?.phasePair ?? phasePair,
            auto_lqr: Boolean(override?.autoLqr),
          }),
        });
        if (!res.ok) {
          let detail = `HTTP ${res.status}`;
          try {
            const ej = await res.json();
            if (ej?.detail) detail = String(ej.detail);
          } catch {
            // ignore
          }
          setErrorMsg(detail);
          onStatus(`MathLab lỗi: ${detail}`);
          return;
        }
        const data = (await res.json()) as MathSimResult;
        setSimResult(data);
        onResultChange?.(data);
        if (override?.autoLqr && data.metrics.lqr_gains) {
          setParams((prev) => ({ ...prev, ...data.metrics.lqr_gains }));
          onStatus(
            `MathLab: Đã giải tối ưu LQR qua SciPy CARE — K = [${Object.values(data.metrics.lqr_gains).join(", ")}]`
          );
        } else {
          onStatus(
            `MathLab hoàn tất (${data.metrics.stable ? "Ổn định" : "Phân kỳ"}, ${data.metrics.sample_count} mẫu, sinh code MATLAB/C++/Python)`
          );
        }
      } catch {
        const msg = "Không kết nối được Python Sidecar (127.0.0.1:18472)";
        setErrorMsg(msg);
        onStatus(msg);
      } finally {
        setRunning(false);
      }
    },
    [auxExprs, controlExpr, dtS, durationS, modelName, onResultChange, onStatus, params, phasePair, plotYKeys, primaryState, refKey, states, targetKind]
  );

  // Sync external AI Pipeline MathLab result
  useEffect(() => {
    if (initialResult && initialResult !== simResult) {
      setSimResult(initialResult);
      setModelName(initialResult.name);
      setTargetKind(initialResult.target_controller_kind);
      setParams({ ...initialResult.params });
      setStates(initialResult.states.map((s) => ({ ...s })));
      setPrimaryState(initialResult.primary_state);
      setRefKey(initialResult.ref_key);
      setPlotYKeys([...initialResult.plot_y_keys]);
      setPhasePair([...initialResult.phase_pair]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialResult]);

  // Load presets & run initial DC Motor PID model only when no result exists yet
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/api/mathlab/presets`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.presets?.length) return;
        const list = data.presets as MathPreset[];
        setPresets(list);
        if (initialResult) return;
        const initial = list[0];
        applyPreset(initial);
        runSimulation({
          name: initial.name,
          targetKind: initial.target_controller_kind,
          params: initial.params,
          states: initial.states,
          controlExpr: initial.control_expr,
          auxExprs: initial.aux_exprs,
          dtS: initial.dt_s,
          durationS: initial.duration_s,
          primaryState: initial.primary_state,
          refKey: initial.ref_key,
          plotYKeys: initial.plot_y_keys,
          phasePair: initial.phase_pair,
        });
      })
      .catch(() => {
        // ignore if sidecar offline
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentCode = useMemo(() => {
    if (!simResult) return "";
    return simResult.code[codeLang] || "";
  }, [simResult, codeLang]);

  const [codeDraft, setCodeDraft] = useState("");
  const [codeDirty, setCodeDirty] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [silResult, setSilResult] = useState<SilVerifyResult | null>(null);
  const [subMode, setSubMode] = useState<"robotics_3d" | "ode" | "kalman" | "simulink">("robotics_3d");

  useEffect(() => {
    setCodeDraft(currentCode);
    setCodeDirty(false);
    setSilResult(null);
  }, [currentCode]);

  const handleVerifyCode = async () => {
    if (!codeDraft.trim() || verifyingCode) return;
    setVerifyingCode(true);
    try {
      const res = await fetch(`${API_BASE}/api/mathlab/verify-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang: codeLang,
          code: codeDraft,
          name: modelName,
          target_controller_kind: targetKind,
          params,
          states,
          control_expr: controlExpr,
          aux_exprs: auxExprs,
          dt_s: dtS,
          duration_s: durationS,
          primary_state: primaryState,
          ref_key: refKey,
        }),
      });
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const ej = await res.json();
          if (ej?.detail) detail = String(ej.detail);
        } catch {
          // ignore
        }
        onStatus(`Kiểm chứng code SIL lỗi: ${detail}`);
        return;
      }
      const data = (await res.json()) as SilVerifyResult;
      setSilResult(data);
      onStatus(
        data.status === "PASSED"
          ? `SIL [${data.backend_used}] ĐẠT (${data.match_pct}% khớp, RMSE=${data.rmse_y ?? 0}, ${data.exec_time_ms} ms)`
          : data.status === "WARN"
          ? `SIL [${data.backend_used}] LỆCH NHẸ (${data.match_pct}% khớp, RMSE=${data.rmse_y ?? 0})`
          : `SIL [${data.backend_used}] LỖI: ${data.error ?? "Sai lệch lớn"}`
      );
    } catch {
      onStatus("Không kết nối được Python Sidecar khi kiểm chứng code SIL.");
    } finally {
      setVerifyingCode(false);
    }
  };

  const controlDiagnosis = useMemo(() => {
    if (!simResult) return null;
    const issues: Array<{ level: "err" | "warn"; text: string }> = [];
    if (simResult.metrics.diverged || !simResult.metrics.stable) {
      issues.push({
        level: "err",
        text: "Hệ thống phân kỳ hoặc mất ổn định. Cần giảm độ lợi hoặc tối ưu lại PID/LQR.",
      });
    }
    if (bodeData?.system_stable_linear === false) {
      issues.push({
        level: "err",
        text: "Cực hệ kín tuyến tính hóa nằm bên phải mặt phẳng phức (Re(p) > 0).",
      });
    }
    if (simResult.metrics.overshoot_pct > 15) {
      issues.push({
        level: "warn",
        text: `Độ vọt lố cao (${simResult.metrics.overshoot_pct.toFixed(1)}% > 15%), thiếu giảm chấn.`,
      });
    }
    if (Math.abs(simResult.metrics.steady_state_error) > 0.05) {
      issues.push({
        level: "warn",
        text: `Sai số xác lập lớn (${simResult.metrics.steady_state_error.toFixed(3)}), nên tăng khâu tích phân Ki.`,
      });
    }
    if (bodeData?.phase_margin_deg != null && bodeData.phase_margin_deg < 40) {
      issues.push({
        level: "warn",
        text: `Dự trữ pha thấp (${bodeData.phase_margin_deg.toFixed(1)} deg < 40 deg), dễ rung khi có trễ.`,
      });
    }
    const level: "ok" | "warn" | "err" = issues.some((i) => i.level === "err")
      ? "err"
      : issues.length > 0
      ? "warn"
      : "ok";
    return {
      level,
      issues:
        issues.length > 0
          ? issues
          : [
              {
                level: "ok" as const,
                text: "Bộ điều khiển đạt chuẩn ổn định, độ vọt lố và sai số xác lập tối ưu.",
              },
            ],
    };
  }, [simResult, bodeData]);

  const kdKey = useMemo(
    () => Object.keys(params).find((k) => k.toLowerCase() === "kd") ?? null,
    [params]
  );
  const kiKey = useMemo(
    () => Object.keys(params).find((k) => k.toLowerCase() === "ki") ?? null,
    [params]
  );

  const handleSmartParamBoost = (key: string, factor: number, label: string) => {
    const cur = params[key] ?? 0;
    const nextVal = Number((cur > 0 ? cur * factor : 0.25).toFixed(4));
    const nextParams = { ...params, [key]: nextVal };
    setParams(nextParams);
    runSimulation({ params: nextParams });
    onStatus(`MathLab Smart Fix: ${label} (${key}: ${cur.toFixed(3)} -> ${nextVal.toFixed(3)}).`);
  };

  const handleCopyCode = async () => {
    if (!codeDraft) return;
    try {
      await navigator.clipboard.writeText(codeDraft);
      setCopied(true);
      onStatus(`Đã sao chép mã nguồn ${codeLang === "matlab_m" ? "MATLAB (.m)" : codeLang === "cpp_h" ? "C/C++ (.h)" : "Python (.py)"}`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onStatus("Không sao chép được mã nguồn");
    }
  };

  const handleExportCode = async () => {
    if (!codeDraft) return;
    const ext = codeLang === "matlab_m" ? "m" : codeLang === "cpp_h" ? "h" : "py";
    try {
      const res = await fetch(`${API_BASE}/api/mathlab/export-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: codeDraft,
          filename: deployName || "robocad_mathlab",
          ext,
        }),
      });
      if (!res.ok) throw new Error("Export failed");
      const data = await res.json();
      onStatus(`Đã xuất mã nguồn tại ${data.path} (${data.size_bytes} bytes)`);
    } catch {
      onStatus("Xuất file mã nguồn thất bại");
    }
  };

  const handleDeployToSim = async (switchToTab4: boolean) => {
    setDeploying(true);
    try {
      const res = await fetch(`${API_BASE}/api/mathlab/deploy-to-sim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: deployName.trim() || modelName,
          target_controller_kind: targetKind,
          params,
          control_expr: controlExpr,
          aux_exprs: auxExprs,
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt.slice(0, 180));
      }
      const data = await res.json();
      const ctrl = data.controller as DeployedMathController;
      onControllerDeployed(ctrl, switchToTab4);
      onStatus(`Đã nạp bộ điều khiển "${ctrl.name}" vào Tab 4 (MuJoCo)`);
    } catch (err) {
      onStatus(`Không nạp được bộ điều khiển: ${err instanceof Error ? err.message : "Lỗi"}`);
    } finally {
      setDeploying(false);
    }
  };

  const auxKeys = useMemo(() => {
    if (!simResult) return ["u"];
    const extras = Object.keys(simResult.series).filter(
      (k) => k !== "u" && k !== simResult.ref_key && !simResult.states.some((s) => s.name === k)
    );
    return ["u", ...extras.slice(0, 4)];
  }, [simResult]);

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, overflow: "hidden" }}>
      {/* Top Sub-Mode Bar: Robotics 3D Toolbox vs ODE/PID/LQR */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "6px 12px",
          background: "#0d1320",
          borderBottom: "1px solid #1e293b",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "inline-flex", gap: 6 }}>
          <button
            className={`btn ${subMode === "robotics_3d" ? "btn-primary" : ""}`}
            style={{ fontSize: 11, padding: "4px 10px" }}
            onClick={() => setSubMode("robotics_3d")}
          >
            Robotics 3D Toolbox (DH • 6-DOF IK • Trajectory • RNEA • Firmware)
          </button>
          <button
            className={`btn ${subMode === "ode" ? "btn-primary" : ""}`}
            style={{ fontSize: 11, padding: "4px 10px" }}
            onClick={() => setSubMode("ode")}
          >
            Điều khiển ODE • PID • LQR • Bode • SIL
          </button>
          <button
            className={`btn ${subMode === "kalman" ? "btn-primary" : ""}`}
            style={{ fontSize: 11, padding: "4px 10px" }}
            onClick={() => setSubMode("kalman")}
          >
            Bộ lọc Kalman / EKF (Sensor Fusion)
          </button>
          <button
            className={`btn ${subMode === "simulink" ? "btn-primary" : ""}`}
            style={{ fontSize: 11, padding: "4px 10px" }}
            onClick={() => setSubMode("simulink")}
          >
            Sơ đồ Khối (Simulink)
          </button>
        </div>
        <span style={{ fontSize: 10, color: "#64748b" }}>
          {subMode === "robotics_3d"
            ? "SE(3) DH • DLS IK 6D • Quintic • Newton-Euler • ESP32 / STM32 / ROS2 / MATLAB"
            : subMode === "kalman"
              ? "Covariance P/Q/R • IMU Bias EKF • Mobile 2D EKF • C++17 / ROS2"
              : subMode === "simulink"
                ? "Kéo-thả Block Diagram • RK4 Scope • C++17 / Python / MATLAB Codegen"
                : "AST ODE • SciPy CARE LQR • Bode Jacobian • g++ SIL"}
        </span>
      </div>

      {subMode === "robotics_3d" ? (
        <RoboticsToolboxPanel onStatus={onStatus} onSyncMathSummary={onResultChange} assemblyItems={assemblyItems} />
      ) : subMode === "kalman" ? (
        <KalmanFilterPanel onStatus={onStatus} />
      ) : subMode === "simulink" ? (
        <SimulinkBlockEditor onStatus={onStatus} />
      ) : (
      <div className="workspace-body" style={{ overflow: "hidden", flex: 1, minHeight: 0 }}>
      {/* LEFT SIDEBAR: Formula & Parameter Editor */}
      <aside className="sidebar" style={{ width: 356, gap: 8 }}>
        <div className="section-card">
          <div className="section-title">
            <Calculator size={13} /> Mô hình Toán học (Kiểu MATLAB)
          </div>
          <select
            className="select"
            value={selectedPresetId}
            onChange={(e) => {
              const found = presets.find((p) => p.id === e.target.value);
              if (found) {
                applyPreset(found);
                runSimulation({
                  name: found.name,
                  targetKind: found.target_controller_kind,
                  params: found.params,
                  states: found.states,
                  controlExpr: found.control_expr,
                  auxExprs: found.aux_exprs,
                  dtS: found.dt_s,
                  durationS: found.duration_s,
                  primaryState: found.primary_state,
                  refKey: found.ref_key,
                  plotYKeys: found.plot_y_keys,
                  phasePair: found.phase_pair,
                });
              }
            }}
          >
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.category}] {p.name}
              </option>
            ))}
          </select>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <label className="field-label">
              <span>Thời gian T (s)</span>
              <input
                className="input"
                type="number"
                step={0.5}
                min={0.2}
                max={30}
                value={durationS}
                onChange={(e) => setDurationS(Math.max(0.2, Number(e.target.value) || 2))}
              />
            </label>
            <label className="field-label">
              <span>Bước dt (s)</span>
              <input
                className="input"
                type="number"
                step={0.001}
                min={0.0005}
                max={0.05}
                value={dtS}
                onChange={(e) => setDtS(Math.max(0.0005, Number(e.target.value) || 0.002))}
              />
            </label>
          </div>

          {targetKind === "balancer_lqr" && (
            <button
              className="btn"
              style={{ borderColor: "#818cf8", color: "#c7d2fe", background: "rgba(99,102,241,0.16)" }}
              onClick={() => runSimulation({ autoLqr: true })}
              disabled={running}
            >
              <Sparkles size={12} /> Tính tối ưu LQR tự động (SciPy CARE)
            </button>
          )}
          <div className="btn-row">
            <button
              className="btn"
              style={{ flex: 1, fontSize: 10.5 }}
              onClick={handleAutoTunePid}
              disabled={tuningBusy || running}
            >
              <Sparkles size={11} /> {tuningBusy ? "Đang dò..." : "Auto-Tune PID"}
            </button>
            <button
              className="btn"
              style={{ flex: 1, fontSize: 10.5 }}
              onClick={handleComputeBode}
              disabled={bodeBusy}
            >
              {bodeBusy ? "Đang tính..." : "Biểu đồ Bode"}
            </button>
          </div>
        </div>

        {/* Control Law */}
        <div className="section-card">
          <div className="section-title">Luật điều khiển: u = ...</div>
          <textarea
            className="input"
            rows={2}
            value={controlExpr}
            onChange={(e) => setControlExpr(e.target.value)}
            style={{ fontFamily: "monospace", fontSize: 11, resize: "vertical" }}
          />
          <div style={{ fontSize: 9.5, color: "#64748b" }}>
            Hàm hỗ trợ: sin, cos, tan, atan2, sqrt, abs, exp, log, clip(x,a,b), sat(x,m), sign, step, ramp, pi
          </div>
        </div>

        {/* Parameters Grid */}
        <div className="section-card">
          <div className="section-title">Tham số hệ thống (Params)</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
            {Object.entries(params).map(([k, v]) => (
              <div key={k} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <span style={{ fontSize: 10.5, color: "#94a3b8", minWidth: 46, fontFamily: "monospace" }}>
                  {k}
                </span>
                <input
                  className="input"
                  type="number"
                  step="any"
                  value={v}
                  style={{ padding: "3px 5px", fontSize: 11 }}
                  onChange={(e) =>
                    setParams((prev) => ({ ...prev, [k]: Number(e.target.value) }))
                  }
                />
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
            <input
              className="input"
              placeholder="Tên biến"
              value={newParamKey}
              onChange={(e) => setNewParamKey(e.target.value)}
              style={{ flex: 1, padding: "3px 6px", fontSize: 11 }}
            />
            <input
              className="input"
              type="number"
              value={newParamVal}
              onChange={(e) => setNewParamVal(Number(e.target.value))}
              style={{ width: 64, padding: "3px 5px", fontSize: 11 }}
            />
            <button
              className="btn"
              style={{ padding: "3px 7px" }}
              onClick={() => {
                const k = newParamKey.trim();
                if (!k) return;
                setParams((p) => ({ ...p, [k]: newParamVal }));
                setNewParamKey("");
              }}
              title="Thêm tham số"
            >
              <Plus size={12} />
            </button>
          </div>
        </div>

        {/* ODE States */}
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">Hệ phương trình vi phân (ODE)</div>
            <button
              className="btn"
              style={{ padding: "2px 6px", fontSize: 10 }}
              onClick={() =>
                setStates((prev) => [
                  ...prev,
                  { name: `x${prev.length + 1}`, label: `Biến ${prev.length + 1}`, unit: "", init: 0, expr: "0" },
                ])
              }
            >
              <Plus size={10} /> Thêm
            </button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {states.map((st, idx) => (
              <div
                key={idx}
                style={{
                  padding: 6,
                  borderRadius: 5,
                  background: "#0b111a",
                  border: "1px solid #1e293b",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
                  <input
                    className="input"
                    value={st.name}
                    style={{ width: 64, fontFamily: "monospace", fontSize: 11, padding: "2px 5px" }}
                    onChange={(e) =>
                      setStates((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                    }
                  />
                  <span style={{ fontSize: 10, color: "#64748b" }}>init:</span>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    value={st.init}
                    style={{ width: 62, fontSize: 11, padding: "2px 5px" }}
                    onChange={(e) =>
                      setStates((prev) => prev.map((x, i) => (i === idx ? { ...x, init: Number(e.target.value) || 0 } : x)))
                    }
                  />
                  <span style={{ flex: 1, fontSize: 10, color: "#64748b" }}>{st.unit}</span>
                  {states.length > 1 && (
                    <button
                      className="btn"
                      style={{ padding: "2px 4px" }}
                      onClick={() => setStates((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={10} />
                    </button>
                  )}
                </div>
                <input
                  className="input"
                  value={st.expr}
                  placeholder={`d(${st.name})/dt = ...`}
                  style={{ fontFamily: "monospace", fontSize: 10.5, padding: "3px 6px" }}
                  onChange={(e) =>
                    setStates((prev) => prev.map((x, i) => (i === idx ? { ...x, expr: e.target.value } : x)))
                  }
                />
              </div>
            ))}
          </div>
        </div>

        <button
          className="btn btn-primary"
          style={{ width: "100%", padding: "8px 12px", fontSize: 12.5 }}
          onClick={() => runSimulation()}
          disabled={running}
        >
          <Play size={13} /> {running ? "Đang giải RK4..." : "Chạy mô phỏng công thức"}
        </button>

        {errorMsg && (
          <div className="section-card" style={{ borderColor: "rgba(239,68,68,0.5)", background: "rgba(239,68,68,0.12)", color: "#fecaca", fontSize: 11 }}>
            <div style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
              <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{errorMsg}</span>
            </div>
          </div>
        )}
      </aside>

      {/* CENTER: Equations, Metrics & MATLAB-Style Plots */}
      <main style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 10, background: "#090e17", minWidth: 0 }}>
        {/* Equation Display Banner */}
        {equationsLatex.length > 0 && (
          <div className="section-card" style={{ background: "#0e1524", borderColor: "#243044", gap: 4 }}>
            <div style={{ fontSize: 11, color: "#7dd3fc", fontWeight: 600 }}>{modelName}</div>
            {equationsLatex.map((eq, i) => (
              <div key={i} style={{ fontFamily: "monospace", fontSize: 11, color: "#cbd5e1" }}>
                {eq}
              </div>
            ))}
          </div>
        )}

        {/* Metrics Strip */}
        {simResult && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 6 }}>
            <div className="spec-chip">
              <div className="spec-k">Trạng thái</div>
              <div
                className="spec-v"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  color: simResult.metrics.stable ? "#86efac" : "#fca5a5",
                }}
              >
                {simResult.metrics.stable ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                {simResult.metrics.stable ? "ỔN ĐỊNH" : "PHÂN KỲ"}
              </div>
            </div>
            <div className="spec-chip">
              <div className="spec-k">Giá trị cuối ({simResult.primary_state})</div>
              <div className="spec-v">{simResult.metrics.final_value.toFixed(3)}</div>
            </div>
            <div className="spec-chip">
              <div className="spec-k">Vọt lố (Overshoot)</div>
              <div className="spec-v">{simResult.metrics.overshoot_pct.toFixed(1)}%</div>
            </div>
            <div className="spec-chip">
              <div className="spec-k">Rise / Settle (s)</div>
              <div className="spec-v">
                {simResult.metrics.rise_time_s ?? "—"} / {simResult.metrics.settling_time_s ?? "—"}
              </div>
            </div>
            <div className="spec-chip">
              <div className="spec-k">Sai số xác lập</div>
              <div className="spec-v">{simResult.metrics.steady_state_error.toFixed(3)}</div>
            </div>
            <div className="spec-chip">
              <div className="spec-k">Đỉnh |u| / RMS</div>
              <div className="spec-v">
                {simResult.metrics.peak_control.toFixed(2)} / {simResult.metrics.rms_control.toFixed(2)}
              </div>
            </div>
          </div>
        )}

        {simResult?.metrics.diverged && (
          <div style={{ padding: "7px 10px", borderRadius: 6, background: "rgba(239,68,68,0.14)", border: "1px solid rgba(239,68,68,0.45)", color: "#fecaca", fontSize: 11.5 }}>
            {simResult.metrics.diverge_message}
          </div>
        )}

        {controlDiagnosis && (
          <div
            style={{
              padding: "7px 10px",
              borderRadius: 6,
              background:
                controlDiagnosis.level === "err"
                  ? "rgba(127, 29, 29, 0.25)"
                  : controlDiagnosis.level === "warn"
                  ? "rgba(120, 53, 15, 0.24)"
                  : "rgba(20, 83, 45, 0.22)",
              border: `1px solid ${
                controlDiagnosis.level === "err"
                  ? "rgba(239, 68, 68, 0.45)"
                  : controlDiagnosis.level === "warn"
                  ? "rgba(245, 158, 11, 0.45)"
                  : "rgba(34, 197, 94, 0.4)"
              }`,
              display: "flex",
              flexDirection: "column",
              gap: 5,
              fontSize: 11,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  fontWeight: 700,
                  color:
                    controlDiagnosis.level === "err"
                      ? "#fca5a5"
                      : controlDiagnosis.level === "warn"
                      ? "#fde68a"
                      : "#86efac",
                }}
              >
                <Sparkles size={12} /> Chẩn đoán Điều khiển Thông minh
              </span>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                <button
                  className="tool-btn"
                  style={{ fontSize: 10, padding: "2px 7px", borderColor: "#38bdf8", color: "#7dd3fc" }}
                  disabled={tuningBusy || running}
                  onClick={handleAutoTunePid}
                >
                  Tự tối ưu PID (ITAE)
                </button>
                {kdKey && (controlDiagnosis.level === "warn" || controlDiagnosis.level === "err") && (
                  <button
                    className="tool-btn"
                    style={{ fontSize: 10, padding: "2px 7px", borderColor: "#f59e0b", color: "#fde68a" }}
                    disabled={running}
                    onClick={() => handleSmartParamBoost(kdKey, 1.4, "Tăng giảm chấn Kd +40%")}
                  >
                    Tăng {kdKey} +40%
                  </button>
                )}
                {kiKey && simResult && Math.abs(simResult.metrics.steady_state_error) > 0.05 && (
                  <button
                    className="tool-btn"
                    style={{ fontSize: 10, padding: "2px 7px", borderColor: "#a78bfa", color: "#ddd6fe" }}
                    disabled={running}
                    onClick={() => handleSmartParamBoost(kiKey, 1.35, "Tăng tích phân Ki +35%")}
                  >
                    Tăng {kiKey} +35%
                  </button>
                )}
                {!bodeData && (
                  <button
                    className="tool-btn"
                    style={{ fontSize: 10, padding: "2px 7px" }}
                    disabled={running}
                    onClick={handleComputeBode}
                  >
                    Phân tích Bode &amp; Cực
                  </button>
                )}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, color: "#e2e8f0", fontSize: 10.5 }}>
              {controlDiagnosis.issues.map((it, idx) => (
                <div key={idx} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  {it.level === "ok" ? (
                    <CheckCircle2 size={11} color="#4ade80" />
                  ) : (
                    <AlertTriangle size={11} color={it.level === "err" ? "#f87171" : "#fbbf24"} />
                  )}
                  <span>{it.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {simResult && (
          <>
            <MathMotionAnimator
              simResult={simResult}
              params={params}
              onPatchParams={(patch, msg) => {
                const nextParams = { ...params, ...patch };
                setParams(nextParams);
                runSimulation({ params: nextParams });
                onStatus(msg);
              }}
            />
            <MultiCurvePlot
              title={`Đáp ứng Biến trạng thái (${plotYKeys.join(", ")})`}
              t={simResult.t}
              series={simResult.series}
              keys={plotYKeys}
              refKey={simResult.ref_key}
              yLabel="Trạng thái"
            />
            <MultiCurvePlot
              title={`Tín hiệu điều khiển & Biến phụ (${auxKeys.join(", ")})`}
              t={simResult.t}
              series={simResult.series}
              keys={auxKeys}
              yLabel="Điều khiển u"
            />
            <PhasePlot series={simResult.series} pair={phasePair} />
          </>
        )}

        {bodeData && bodeData.freq_rad_s.length >= 2 && (() => {
          const w = 620;
          const h = 118;
          const padL = 52;
          const padR = 16;
          const padT = 18;
          const padB = 18;
          const logs = bodeData.freq_rad_s.map((f) => Math.log10(Math.max(1e-4, f)));
          const minL = logs[0];
          const maxL = logs[logs.length - 1];
          const toX = (lx: number) => padL + ((lx - minL) / Math.max(1e-6, maxL - minL)) * (w - padL - padR);
          const buildPlot = (vals: number[], color: string, title: string, refLine?: number) => {
            let minY = Math.min(...vals);
            let maxY = Math.max(...vals);
            if (refLine !== undefined) {
              minY = Math.min(minY, refLine - 5);
              maxY = Math.max(maxY, refLine + 5);
            }
            const spanY = Math.max(1e-4, maxY - minY);
            const toY = (v: number) => h - padB - ((v - minY) / spanY) * (h - padT - padB);
            const pts = vals.map((v, i) => `${toX(logs[i]).toFixed(1)},${toY(v).toFixed(1)}`).join(" ");
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", background: "#0a101d", border: "1px solid #1e293b", borderRadius: 7 }}>
                <text x={padL} y={12} fill="#e2e8f0" fontSize="10" fontWeight="600">{title}</text>
                {refLine !== undefined && (
                  <line x1={padL} y1={toY(refLine)} x2={w - padR} y2={toY(refLine)} stroke="#ef4444" strokeDasharray="4 3" strokeWidth={0.9} />
                )}
                <line x1={padL} y1={padT} x2={padL} y2={h - padB} stroke="#334155" />
                <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="#334155" />
                <text x={4} y={padT + 6} fill="#64748b" fontSize="8.5">{maxY.toFixed(0)}</text>
                <text x={4} y={h - padB} fill="#64748b" fontSize="8.5">{minY.toFixed(0)}</text>
                <polyline fill="none" stroke={color} strokeWidth={1.8} points={pts} />
              </svg>
            );
          };
          return (
            <div className="section-card" style={{ gap: 6 }}>
              <div className="section-header" style={{ flexWrap: "wrap", gap: 6 }}>
                <div className="section-title" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span>Phân tích Miền tần số (Bode — scipy.signal)</span>
                  <span
                    className={`badge ${bodeData.system_stable_linear === false ? "badge-err" : "badge-ok"}`}
                    style={{ fontSize: 9.5 }}
                  >
                    {bodeData.linearization_method === "numerical_jacobian"
                      ? "Jacobian số (ODE tùy chỉnh)"
                      : "Hàm truyền giải tích"}
                  </span>
                </div>
                <span style={{ fontSize: 10.5, color: "#7dd3fc" }}>
                  PM: {bodeData.phase_margin_deg ?? "—"}° | GM: {bodeData.gain_margin_db ?? "—"} dB | BW: {bodeData.bandwidth_rad_s ?? "—"} rad/s
                </span>
              </div>
              {bodeData.poles && bodeData.poles.length > 0 && (
                <div style={{ fontSize: 10, color: "#94a3b8", fontFamily: "monospace" }}>
                  Cực kín (Poles):{" "}
                  {bodeData.poles
                    .map((z) => `${z.re >= 0 ? "+" : ""}${z.re}${Math.abs(z.im) > 0.001 ? `${z.im >= 0 ? "+" : ""}${z.im}j` : ""}`)
                    .join(", ")}
                </div>
              )}
              {buildPlot(bodeData.mag_db, "#38bdf8", "Biên độ |L(jw)| (dB)", 0)}
              {buildPlot(bodeData.phase_deg, "#f59e0b", "Pha ∠L(jw) (độ)", -180)}
            </div>
          );
        })()}
      </main>

      {/* RIGHT PANEL: Code Generator & Live Deploy to Tab 4 */}
      <aside className="sidebar" style={{ width: 390, borderRight: "none", borderLeft: "1px solid #222a36", gap: 8 }}>
        <div className="section-card" style={{ borderColor: "rgba(56,189,248,0.35)", background: "rgba(14,116,144,0.1)" }}>
          <div className="section-title" style={{ color: "#7dd3fc" }}>
            <Send size={12} /> Nạp trực tiếp vào Tab 4 (MuJoCo)
          </div>
          <label className="field-label">
            <span>Tên bộ điều khiển lưu lại</span>
            <input
              className="input"
              value={deployName}
              onChange={(e) => setDeployName(e.target.value)}
              placeholder="VD: LQR_CanBang_v1"
            />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <button
              className="btn btn-primary"
              disabled={!simResult || deploying}
              onClick={() => handleDeployToSim(true)}
            >
              <Send size={11} /> Nạp & Mở Tab 4
            </button>
            <button
              className="btn"
              disabled={!simResult || deploying}
              onClick={() => handleDeployToSim(false)}
            >
              Chỉ lưu Controller
            </button>
          </div>
        </div>

        <div className="section-card" style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          <div className="section-header">
            <div className="section-title">
              <Code2 size={12} /> Sinh mã &amp; Giả lập Code (SIL)
            </div>
            <div style={{ display: "inline-flex", gap: 4 }}>
              {codeDirty && (
                <button
                  className="btn"
                  style={{ padding: "3px 6px", fontSize: 10 }}
                  onClick={() => {
                    setCodeDraft(currentCode);
                    setCodeDirty(false);
                  }}
                  title="Khôi phục code tự sinh ban đầu"
                >
                  <RotateCcw size={10} /> Gốc
                </button>
              )}
              <button className="btn" style={{ padding: "3px 7px", fontSize: 10.5 }} onClick={handleCopyCode} disabled={!codeDraft}>
                {copied ? <Check size={11} /> : <Copy size={11} />} {copied ? "Đã chép" : "Chép"}
              </button>
              <button className="btn" style={{ padding: "3px 7px", fontSize: 10.5 }} onClick={handleExportCode} disabled={!codeDraft}>
                <Download size={11} /> Xuất
              </button>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
            {(
              [
                { id: "matlab_m", label: "MATLAB (.m)" },
                { id: "cpp_h", label: "C++ ESP32 (.h)" },
                { id: "python_py", label: "Python (.py)" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                className={`btn ${codeLang === tab.id ? "btn-primary" : ""}`}
                style={{ padding: "4px 4px", fontSize: 10.5 }}
                onClick={() => setCodeLang(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            className="btn btn-primary"
            style={{ width: "100%", padding: "6px 10px", fontSize: 11, background: "#0284c7", borderColor: "#38bdf8" }}
            disabled={!codeDraft.trim() || verifyingCode}
            onClick={handleVerifyCode}
          >
            <Play size={12} />{" "}
            {verifyingCode
              ? "Đang biên dịch & chạy giả lập Code..."
              : `Chạy giả lập Code ${codeLang === "matlab_m" ? "MATLAB (.m)" : codeLang === "cpp_h" ? "C++ (g++)" : "Python (.py)"} & Đối chiếu`}
          </button>

          <textarea
            value={codeDraft}
            onChange={(e) => {
              setCodeDraft(e.target.value);
              setCodeDirty(true);
            }}
            spellCheck={false}
            style={{
              flex: 1,
              minHeight: silResult ? 180 : 280,
              width: "100%",
              resize: "none",
              background: "#070b12",
              color: "#e2e8f0",
              border: `1px solid ${codeDirty ? "#38bdf8" : "#1e293b"}`,
              borderRadius: 6,
              padding: 8,
              fontFamily: "Consolas, 'Fira Code', monospace",
              fontSize: 10.5,
              lineHeight: 1.45,
            }}
          />

          {silResult && (() => {
            const hasCurves = silResult.t.length >= 2 && silResult.code_y.length === silResult.t.length;
            const w = 340;
            const h = 112;
            const padL = 38;
            const padR = 10;
            const padT = 16;
            const padB = 18;
            let refPts = "";
            let codePts = "";
            let minY = 0;
            let maxY = 1;
            if (hasCurves) {
              const allY = [...silResult.ref_y, ...silResult.code_y];
              minY = Math.min(...allY);
              maxY = Math.max(...allY);
              if (Math.abs(maxY - minY) < 1e-6) {
                minY -= 1;
                maxY += 1;
              }
              const t0 = silResult.t[0];
              const t1 = Math.max(t0 + 1e-6, silResult.t[silResult.t.length - 1]);
              const toX = (tv: number) => padL + ((tv - t0) / (t1 - t0)) * (w - padL - padR);
              const toY = (yv: number) => h - padB - ((yv - minY) / (maxY - minY)) * (h - padT - padB);
              refPts = silResult.t.map((tv, i) => `${toX(tv).toFixed(1)},${toY(silResult.ref_y[i]).toFixed(1)}`).join(" ");
              codePts = silResult.t.map((tv, i) => `${toX(tv).toFixed(1)},${toY(silResult.code_y[i]).toFixed(1)}`).join(" ");
            }
            const badgeClass =
              silResult.status === "PASSED"
                ? "badge-ok"
                : silResult.status === "WARN"
                ? "badge-warn"
                : "badge-err";
            const statusText =
              silResult.status === "PASSED"
                ? "ĐẠT (KHỚP CHUẨN)"
                : silResult.status === "WARN"
                ? "LỆCH NHẸ"
                : "LỖI / KHÔNG KHỚP";
            return (
              <div
                style={{
                  marginTop: 6,
                  padding: "7px 8px",
                  borderRadius: 6,
                  background: "#0a101d",
                  border: `1px solid ${
                    silResult.status === "PASSED"
                      ? "rgba(34, 197, 94, 0.45)"
                      : silResult.status === "WARN"
                      ? "rgba(245, 158, 11, 0.45)"
                      : "rgba(239, 68, 68, 0.5)"
                  }`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 5,
                  fontSize: 10,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700, color: "#e2e8f0" }}>
                    <Terminal size={11} color="#38bdf8" /> Kết quả giả lập SIL
                  </span>
                  <span className={`badge ${badgeClass}`} style={{ fontSize: 9 }}>
                    {statusText}
                  </span>
                </div>
                <div style={{ color: "#7dd3fc", fontFamily: "monospace", fontSize: 9.5 }}>
                  {silResult.backend_used} | {silResult.exec_time_ms.toFixed(0)} ms
                  {silResult.compile_time_ms > 0 ? ` (biên dịch ${silResult.compile_time_ms.toFixed(0)} ms)` : ""}
                </div>
                {silResult.error ? (
                  <pre
                    style={{
                      margin: 0,
                      padding: 6,
                      borderRadius: 4,
                      background: "rgba(127, 29, 29, 0.35)",
                      color: "#fecaca",
                      fontSize: 9.5,
                      whiteSpace: "pre-wrap",
                      maxHeight: 90,
                      overflowY: "auto",
                    }}
                  >
                    {silResult.error}
                  </pre>
                ) : (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
                      <div className="spec-chip" style={{ padding: "3px 5px" }}>
                        <div className="spec-k" style={{ fontSize: 8.5 }}>Độ khớp</div>
                        <div className="spec-v" style={{ fontSize: 10.5, color: silResult.match_pct >= 97 ? "#86efac" : "#fde047" }}>
                          {silResult.match_pct.toFixed(2)}%
                        </div>
                      </div>
                      <div className="spec-chip" style={{ padding: "3px 5px" }}>
                        <div className="spec-k" style={{ fontSize: 8.5 }}>RMSE ({silResult.primary_state})</div>
                        <div className="spec-v" style={{ fontSize: 10.5 }}>
                          {silResult.rmse_y != null ? silResult.rmse_y.toFixed(4) : "—"}
                        </div>
                      </div>
                      <div className="spec-chip" style={{ padding: "3px 5px" }}>
                        <div className="spec-k" style={{ fontSize: 8.5 }}>Sai số đỉnh</div>
                        <div className="spec-v" style={{ fontSize: 10.5 }}>
                          {silResult.max_abs_err_y != null ? silResult.max_abs_err_y.toFixed(4) : "—"}
                        </div>
                      </div>
                    </div>
                    {hasCurves && (
                      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", background: "#070b12", border: "1px solid #1e293b", borderRadius: 5 }}>
                        <text x={padL} y={11} fill="#cbd5e1" fontSize="8.5" fontWeight="600">
                          Đối chiếu {silResult.primary_state}(t): Chuẩn RK4 (xanh) vs Code SIL (cam đứt)
                        </text>
                        <line x1={padL} y1={padT} x2={padL} y2={h - padB} stroke="#334155" />
                        <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="#334155" />
                        <text x={3} y={padT + 5} fill="#64748b" fontSize="8">{maxY.toFixed(1)}</text>
                        <text x={3} y={h - padB} fill="#64748b" fontSize="8">{minY.toFixed(1)}</text>
                        <polyline fill="none" stroke="#38bdf8" strokeWidth={2.0} points={refPts} />
                        <polyline fill="none" stroke="#f59e0b" strokeWidth={1.6} strokeDasharray="5 3" points={codePts} />
                      </svg>
                    )}
                    <pre
                      style={{
                        margin: 0,
                        padding: 5,
                        borderRadius: 4,
                        background: "#070b12",
                        color: "#94a3b8",
                        fontSize: 9,
                        whiteSpace: "pre-wrap",
                        maxHeight: 54,
                        overflowY: "auto",
                      }}
                    >
                      {silResult.console_log}
                    </pre>
                  </>
                )}
              </div>
            );
          })()}
        </div>
      </aside>
      </div>
      )}
    </div>
  );
}
