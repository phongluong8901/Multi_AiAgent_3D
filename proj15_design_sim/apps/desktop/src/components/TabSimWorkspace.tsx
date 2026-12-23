import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Battery,
  CheckCircle2,
  Cpu,
  Download,
  Gauge,
  Pause,
  Play,
  Radio,
  Scale,
  Sliders,
  Square,
  Tag,
  Trash2,
  Upload,
  Video,
  Wrench,
  XCircle,
} from "lucide-react";
import { SimViewport3D } from "./SimViewport3D";
import {
  cfdValueToRgb,
  type CfdCutPlane,
  type CfdFieldMode,
  type LbmCfdFieldData,
} from "./WindTunnel3DOverlay";
import { JointTrackingPlot, OdometryComparePlot, TelemetryCharts } from "./TelemetryCharts";
import type {
  AssemblySceneItem,
  DeployedMathController,
  HardwarePartManifest,
  MaterialProfile,
  SimActuatorConfig,
  SimBodyCatalogItem,
  SimControlConfig,
  SimHazardKind,
  SimHazardObject,
  SimSensorConfig,
  SimTrajectoryFrame,
  SimulationResult,
  SimWeightConfig,
  UploadedPolicyInfo,
} from "../types/robocad";
import { API_BASE, saveExportBlob } from "../utils/desktopBridge";

type BlockTab = "weight" | "actuator" | "sensor" | "control" | "impact";
type RightTab = "charts" | "actuators" | "sensors_bom";

const DAMAGE_LABEL_VI: Record<string, { label: string; cls: string }> = {
  SAFE: { label: "NGUYÊN VẸN", cls: "badge-ok" },
  PLASTIC_DEFORMATION: { label: "BIẾN DẠNG DẺO", cls: "badge-warn" },
  CRACK_DELAMINATION: { label: "NỨT / TÁCH LỚP", cls: "badge-warn" },
  FRACTURE_DESTROYED: { label: "GÃY VỠ / PHÁ HỦY", cls: "badge-err" },
};

interface Props {
  assemblyItems: AssemblySceneItem[];
  hardwareParts: HardwarePartManifest[];
  materials: Record<string, MaterialProfile>;
  deployedControllers?: DeployedMathController[];
  activeMathControllerId?: string | null;
  initialResult?: SimulationResult | null;
  onResultChange?: (res: SimulationResult) => void;
  onSendForceToFem?: (forceN: number) => void;
  onRefreshLibraries: () => Promise<void>;
  onStatus: (msg: string) => void;
}

const CTRL_LABEL_VI: Record<string, string> = {
  diff_drive: "Vi sai 2/4 bánh (Diff-Drive)",
  mecanum: "Đa hướng 4 bánh (Mecanum)",
  ik_quadruped: "Động học ngược 4 chân (IK Trot)",
  onnx_runner: "Chính sách RL ONNX / CPG",
};

const BUILTIN_TEMPLATES: Array<{ id: string; label: string; defaultCtrl: string }> = [
  { id: "microduck_official", label: "MicroDuck Official 15-DOF (MJCF + STL thật)", defaultCtrl: "onnx_runner" },
  { id: "orion_quadruped", label: "Orion Quadruped 12-DOF (URDF + STL thật)", defaultCtrl: "ik_quadruped" },
  { id: "4_wheel_rover", label: "Rover 4 bánh (JGA25 + 65mm)", defaultCtrl: "diff_drive" },
  { id: "2_wheel_balancer", label: "Robot 2 bánh tự cân bằng", defaultCtrl: "diff_drive" },
  { id: "quadruped_4leg", label: "Robot 4 chân (Quadruped IK)", defaultCtrl: "ik_quadruped" },
  { id: "biped_microduck", label: "Robot 2 chân tham số (6-DOF STS3215)", defaultCtrl: "onnx_runner" },
];

const COLAB_EXPORT_SNIPPET = `# Google Colab — Xuất Policy (.npz không cần onnxruntime)
import numpy as np
np.savez("microduck_policy.npz",
  w0=w0.astype(np.float32), b0=b0.astype(np.float32),
  w1=w1.astype(np.float32), b1=b1.astype(np.float32),
  activation=np.array(["tanh"]),
  action_scale=np.array([0.25], dtype=np.float32),
  control_hz=np.array([50.0], dtype=np.float32),
)
# Hoặc PyTorch ONNX:
# torch.onnx.export(policy, torch.randn(1, obs_dim), "policy.onnx")`;

export function TabSimWorkspace({
  assemblyItems,
  hardwareParts,
  materials,
  deployedControllers = [],
  activeMathControllerId = null,
  initialResult = null,
  onResultChange,
  onSendForceToFem,
  onRefreshLibraries,
  onStatus,
}: Props) {
  const hasTab3 = assemblyItems.length > 0;
  const [sourceMode, setSourceMode] = useState<string>(hasTab3 ? "tab3_live" : "4_wheel_rover");
  const [blockTab, setBlockTab] = useState<BlockTab>("weight");
  const [rightTab, setRightTab] = useState<RightTab>("charts");

  // Environment + Block 1: Weight & Inertia
  const [weightCfg, setWeightCfg] = useState<SimWeightConfig>({
    mass_scale: 1.0,
    payload_kg: 0.0,
    com_offset_mm: [0, 0, 0],
  });
  const [gravityZ, setGravityZ] = useState(-9.81);
  const [surfaceFriction, setSurfaceFriction] = useState(0.85);
  const [airDensity, setAirDensity] = useState(1.225);
  const [windX, setWindX] = useState(0.0);
  const [windY, setWindY] = useState(0.0);
  const [dragCoeff, setDragCoeff] = useState(0.85);
  const [liftCoeff, setLiftCoeff] = useState(-0.15);
  const [showWindTunnel, setShowWindTunnel] = useState(false);
  const [showCutPlot, setShowCutPlot] = useState(false);
  const [cutPlane, setCutPlane] = useState<CfdCutPlane>("vertical_xz");
  const [cfdMode, setCfdMode] = useState<CfdFieldMode>("speed");
  const [bodyProfile, setBodyProfile] = useState<"rover" | "streamlined" | "biped" | "quadruped" | "box">("rover");
  const cfdCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [aeroReport, setAeroReport] = useState<{
    relative_speed_mps: number;
    reynolds_number: number;
    flow_regime: string;
    dynamic_pressure_pa: number;
    drag_force_n: number;
    lift_downforce_n: number;
    aero_power_loss_w: number;
    critical_tip_wind_mps: number;
    verdict: string;
    cfd_field?: LbmCfdFieldData | null;
  } | null>(null);

  useEffect(() => {
    const cv = cfdCanvasRef.current;
    const cf = aeroReport?.cfd_field;
    if (!cv || !cf) return;
    cv.width = cf.nx;
    cv.height = cf.ny;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(cf.nx, cf.ny);
    const fld =
      cfdMode === "pressure"
        ? cf.pressure_cp
        : cfdMode === "vorticity"
        ? cf.vorticity_field
        : cf.speed_field;
    for (let y = 0; y < cf.ny; y++) {
      const py = cf.ny - 1 - y;
      for (let x = 0; x < cf.nx; x++) {
        const idx = (py * cf.nx + x) * 4;
        if (cf.obstacle_mask[y]?.[x] === 1) {
          img.data[idx] = 15;
          img.data[idx + 1] = 23;
          img.data[idx + 2] = 42;
          img.data[idx + 3] = 255;
        } else {
          const [r, g, b] = cfdValueToRgb(fld[y]?.[x] ?? 0, cfdMode);
          img.data[idx] = r;
          img.data[idx + 1] = g;
          img.data[idx + 2] = b;
          img.data[idx + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [aeroReport, cfdMode]);
  const [hilCsv, setHilCsv] = useState("t_s,speed_mps,current_a\n0.0,0.0,0.3\n0.4,0.22,0.85\n0.8,0.39,1.05\n1.2,0.44,0.92\n1.6,0.45,0.88");
  const [hilResult, setHilResult] = useState<{
    samples_compared: number;
    rmse_current_a: number;
    correlation_r: number;
    verdict: string;
    recommended_calibration: { friction_scale: number; torque_scale: number; damping_scale: number };
  } | null>(null);

  const runHilCompare = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/sim/hil-compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sim_result: result, csv_text: hilCsv }),
      });
      if (!res.ok) throw new Error(await res.text());
      const d = await res.json();
      setHilResult(d);
      onStatus(`[INFO] So sánh HIL (${d.samples_compared} mẫu): RMSE=${d.rmse_current_a}A | r=${d.correlation_r}`);
    } catch (err) {
      onStatus(`[ERROR] Lỗi so sánh HIL CSV: ${String(err)}`);
    }
  };
  const [dropHeightM, setDropHeightM] = useState(0.0);

  // Real-to-Sim Calibration
  const [showCalib, setShowCalib] = useState(false);
  const matIds = useMemo(() => Object.keys(materials), [materials]);
  const [calibMat, setCalibMat] = useState<string>(matIds[0] ?? "PETG_Tough");
  const [calibSimG, setCalibSimG] = useState(120);
  const [calibRealG, setCalibRealG] = useState(128);
  const [calibSlipDeg, setCalibSlipDeg] = useState(28);
  const [calibrating, setCalibrating] = useState(false);

  // Block 2: Actuator & Battery
  const [actuatorCfg, setActuatorCfg] = useState<SimActuatorConfig>({
    torque_scale: 1.0,
    speed_scale: 1.0,
    efficiency_override: null,
    control_delay_ms_override: null,
    damping_scale: 1.0,
    battery_id_override: "",
  });

  // Block 3: Sensors
  const [sensorCfg, setSensorCfg] = useState<SimSensorConfig>({
    encoder_ppr: 400,
    wheel_slip_ratio: 0.03,
    imu_accel_noise_std: 0.12,
    imu_gyro_noise_std: 0.015,
    imu_gyro_bias_rps: 0.008,
    enable_contact_sensor: true,
  });

  // Block 4: Control Policy + External Colab Policy Manager
  const [controller, setController] = useState<string>("diff_drive");
  const [durationS, setDurationS] = useState(2.5);
  const [onnxPath, setOnnxPath] = useState("");
  const [policies, setPolicies] = useState<UploadedPolicyInfo[]>([]);
  const [selectedPolicyId, setSelectedPolicyId] = useState<string>("");
  const [policyActionScale, setPolicyActionScale] = useState<number>(0.25);
  const [policyControlHz, setPolicyControlHz] = useState<number>(50);
  const [policyObsMode, setPolicyObsMode] = useState<string>("auto");
  const [uploadingPolicy, setUploadingPolicy] = useState<boolean>(false);
  const [showColabSnippet, setShowColabSnippet] = useState<boolean>(false);
  const policyFileInputRef = useRef<HTMLInputElement | null>(null);
  const [controlCfg, setControlCfg] = useState<SimControlConfig>({
    target_linear_mps: 0.45,
    target_lateral_mps: 0.2,
    target_angular_rps: 0.2,
    gait_freq_hz: 1.6,
    stride_mm: 32,
    step_height_mm: 18,
    kp_scale: 1.0,
  });

  // Simulation result & playback
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SimulationResult | null>(initialResult);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showMjcf, setShowMjcf] = useState(false);

  const robotDimsMm = useMemo<[number, number, number]>(() => {
    const cat = result?.body_catalog ?? [];
    if (cat.length > 0) {
      let lx = 0, ly = 0, lz = 0;
      for (const b of cat) {
        if (b.id.startsWith("haz_") || b.role === "hazard") continue;
        const d = b.dims_mm ?? [40, 40, 30];
        lx = Math.max(lx, d[0]);
        ly = Math.max(ly, d[1]);
        lz += d[2] * 0.45;
      }
      if (lx > 40) return [Math.min(1200, Math.round(lx * 1.2)), Math.min(1200, Math.round(Math.max(ly, 100) * 1.15)), Math.min(900, Math.round(Math.max(lz, 100)))];
    }
    return [240, 180, 120];
  }, [result?.body_catalog]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetch(`${API_BASE}/api/sim/wind-tunnel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dims_mm: robotDimsMm,
          mass_kg: Math.max(0.4, result?.sim_summary?.total_mass_kg ?? 1.8),
          wind_mps: [windX, windY, 0],
          robot_speed_mps: Math.max(0.2, result?.sim_summary?.avg_speed_mps ?? 0.5),
          air_density: airDensity,
          drag_coeff: dragCoeff,
          lift_coeff: liftCoeff,
          body_profile: bodyProfile,
          run_lbm_cfd: true,
          cfd_resolution: "high",
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setAeroReport(d))
        .catch(() => {});
    }, 180);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windX, windY, dragCoeff, liftCoeff, airDensity, bodyProfile, robotDimsMm]);

  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState(1.0);
  const [followRobot, setFollowRobot] = useState(true);
  const [showPaths, setShowPaths] = useState(true);
  const [showLabels, setShowLabels] = useState(false);
  const [showForceMap, setShowForceMap] = useState(true);
  const [showForceArrows, setShowForceArrows] = useState(false);
  const [trackedJoint, setTrackedJoint] = useState<string>("");
  const [lastSimulatedSource, setLastSimulatedSource] = useState<string | null>(null);

  // Impact & Hazard Testing State (Falling Objects / Obstacles / Failure Evaluation)
  const [hazards, setHazards] = useState<SimHazardObject[]>([]);
  const [impactMaterialId, setImpactMaterialId] = useState<string>(matIds[0] ?? "PETG_Tough");
  const [shellWallMm, setShellWallMm] = useState<number>(2.5);
  const [hzKind, setHzKind] = useState<SimHazardKind>("falling_sphere");
  const [hzMassKg, setHzMassKg] = useState<number>(1.5);
  const [hzX, setHzX] = useState<number>(0);
  const [hzY, setHzY] = useState<number>(0);
  const [hzZ, setHzZ] = useState<number>(600);
  const [hzSizeMm, setHzSizeMm] = useState<number>(75);

  const addHazardQuick = (spec: Omit<SimHazardObject, "id">) => {
    const id = `hz_${Math.random().toString(36).slice(2, 7)}`;
    setHazards((prev) => [...prev, { id, ...spec }]);
    onStatus(`Đã thêm "${spec.name}" vào sàn mô phỏng.`);
  };

  // Live Interactive MuJoCo WebSocket (v5.0)
  const [liveMode, setLiveMode] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [livePaused, setLivePaused] = useState(false);
  const [liveRobotName, setLiveRobotName] = useState("");
  const [liveBodyCatalog, setLiveBodyCatalog] = useState<SimBodyCatalogItem[]>([]);
  const [liveFrames, setLiveFrames] = useState<SimTrajectoryFrame[]>([]);
  const [liveStats, setLiveStats] = useState<{
    t_s: number;
    voltage_v: number;
    peak_torque_nm: number;
    max_tilt_deg: number;
    contact_force_n: number;
    push_active: boolean;
    drop_active?: boolean;
    damage_level?: string;
    peak_impact_force_n?: number;
    peak_accel_g?: number;
    vx: number;
    vy: number;
    wz: number;
  } | null>(null);
  const [activeKeys, setActiveKeys] = useState<Record<string, boolean>>({});
  const wsRef = useRef<WebSocket | null>(null);
  const heldKeysRef = useRef<Set<string>>(new Set());
  const liveLatestFrameRef = useRef<SimTrajectoryFrame | null>(null);
  const liveLastUiSyncRef = useRef<number>(0);

  const stopLiveSim = () => {
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ cmd: "stop" }));
        }
        ws.close();
      } catch {
        // ignore
      }
    }
    heldKeysRef.current.clear();
    setActiveKeys({});
    setLiveConnected(false);
    setLivePaused(false);
    setLiveMode(false);
  };

  const sendLiveCmd = (payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const startLiveSim = () => {
    stopLiveSim();
    setPlaying(false);
    setErrorMsg(null);
    setLiveFrames([]);
    setLiveStats(null);
    setLiveMode(true);
    setLivePaused(false);

    let wsUrl: string;
    if (API_BASE && API_BASE.startsWith("http")) {
      const u = new URL(API_BASE);
      wsUrl = `${u.protocol === "https:" ? "wss:" : "ws:"}//${u.host}/ws/sim/live`;
    } else {
      wsUrl = `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws/sim/live`;
    }

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      const isMathLabCtrl = controller.startsWith("mathlab:");
      const initPayload: Record<string, unknown> = {
        template_id: sourceMode === "tab3_live" ? "4_wheel_rover" : sourceMode,
        controller_name: isMathLabCtrl ? undefined : controller,
        gravity_z: gravityZ,
        surface_friction: surfaceFriction,
        air_density: airDensity,
        wind_mps: [windX, windY, 0],
        drag_coeff: dragCoeff,
        weight_config: weightCfg,
        actuator_config: actuatorCfg,
        control_config: controlCfg,
        hazards,
        impact_material_id: impactMaterialId,
        shell_wall_mm: shellWallMm,
      };
      if (sourceMode === "tab3_live" && assemblyItems.length > 0) {
        initPayload.scene_items = assemblyItems.map((it) => ({
          uid: it.uid,
          source: it.source,
          ref_id: it.ref_id,
          mjcfSourceTemplateId: it.mjcfSourceTemplateId,
          mesh_key: it.mesh_key,
          name: it.name,
          category: it.category,
          pos_mm: it.pos_mm,
          rot_deg: it.rot_deg,
          dimensions_mm: it.dimensions_mm,
          mass_g: it.mass_g,
          color: it.color,
        }));
      }
      ws.send(JSON.stringify(initPayload));
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === "init") {
          setLiveConnected(true);
          setLiveRobotName(String(msg.robot_name ?? sourceMode));
          setLiveBodyCatalog(Array.isArray(msg.body_catalog) ? msg.body_catalog : []);
          onStatus(`Live MuJoCo đã kết nối (${msg.robot_name ?? sourceMode}) — dùng WASD để lái & nút Đẩy để thử nhiễu.`);
        } else if (msg.type === "frame" && msg.frame) {
          liveLatestFrameRef.current = msg.frame as SimTrajectoryFrame;
          const now = performance.now();
          if (now - liveLastUiSyncRef.current >= 160) {
            liveLastUiSyncRef.current = now;
            setLiveFrames((prev) => {
              const next = prev.length >= 60 ? prev.slice(prev.length - 59) : prev.slice();
              next.push(msg.frame as SimTrajectoryFrame);
              return next;
            });
            if (msg.stats) {
              setLiveStats(msg.stats);
              setLivePaused(Boolean(msg.stats.paused));
            }
          }
        } else if (msg.type === "error") {
          setErrorMsg(String(msg.detail ?? "Lỗi Live MuJoCo WebSocket"));
          stopLiveSim();
        }
      } catch {
        // ignore malformed frame
      }
    };

    ws.onerror = () => {
      setErrorMsg("Không thể mở kết nối WebSocket /ws/sim/live tới engines/server.py.");
      stopLiveSim();
    };

    ws.onclose = () => {
      setLiveConnected(false);
    };
  };

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!liveMode || !liveConnected) return;
    const emitDrive = () => {
      const k = heldKeysRef.current;
      const vx = (k.has("w") || k.has("arrowup") ? 0.65 : 0) + (k.has("s") || k.has("arrowdown") ? -0.65 : 0);
      const vy = (k.has("q") ? 0.45 : 0) + (k.has("e") ? -0.45 : 0);
      const wz = (k.has("a") || k.has("arrowleft") ? 1.8 : 0) + (k.has("d") || k.has("arrowright") ? -1.8 : 0);
      setActiveKeys({
        w: k.has("w") || k.has("arrowup"),
        a: k.has("a") || k.has("arrowleft"),
        s: k.has("s") || k.has("arrowdown"),
        d: k.has("d") || k.has("arrowright"),
        q: k.has("q"),
        e: k.has("e"),
      });
      sendLiveCmd({ cmd: "drive", vx, vy, wz });
    };
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (["w", "a", "s", "d", "q", "e", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        if (!heldKeysRef.current.has(key)) {
          heldKeysRef.current.add(key);
          emitDrive();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (heldKeysRef.current.has(key)) {
        heldKeysRef.current.delete(key);
        emitDrive();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [liveMode, liveConnected]);
  const [sweepBusy, setSweepBusy] = useState(false);
  const [sweepResult, setSweepResult] = useState<{
    robot_id: string;
    total_count: number;
    passed_count: number;
    pass_rate_pct: number;
    verdict: string;
    scenarios: Array<{
      id: string;
      label: string;
      displacement_m: number;
      max_tilt_deg: number;
      peak_torque_nm: number;
      brownout_risk: boolean;
      passed: boolean;
    }>;
  } | null>(null);

  const runDomainSweep = async () => {
    setSweepBusy(true);
    setSweepResult(null);
    onStatus("Đang chạy kiểm thử bền vững 5 kịch bản (Domain Randomization Sweep)...");
    try {
      const isMathLabCtrl = controller.startsWith("mathlab:");
      const payload: Record<string, unknown> = {
        controller: isMathLabCtrl ? undefined : controller,
        custom_controller_id: isMathLabCtrl ? controller.slice("mathlab:".length) : undefined,
        policy_id: controller === "onnx_runner" && selectedPolicyId ? selectedPolicyId : undefined,
        duration_s: 1.0,
      };
      if (sourceMode === "tab3_live" && assemblyItems.length > 0) {
        payload.scene_items = assemblyItems.map((it) => ({
          uid: it.uid,
          source: it.source,
          ref_id: it.ref_id,
          mjcfSourceTemplateId: it.mjcfSourceTemplateId,
          mesh_key: it.mesh_key,
          name: it.name,
          category: it.category,
          pos_mm: it.pos_mm,
          rot_deg: it.rot_deg,
          dimensions_mm: it.dimensions_mm,
          mass_g: it.mass_g,
          color: it.color,
        }));
      } else {
        payload.template_id = sourceMode === "tab3_live" ? "4_wheel_rover" : sourceMode;
      }
      const res = await fetch(`${API_BASE}/api/sim/domain-sweep`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSweepResult(data);
      onStatus(
        `Domain Sweep hoàn tất: ${data.passed_count}/${data.total_count} đạt (${data.pass_rate_pct}% — ${data.verdict})`
      );
    } catch {
      onStatus("Lỗi chạy Domain Randomization Sweep");
    } finally {
      setSweepBusy(false);
    }
  };
  const playAccRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const batteryChoices = useMemo(
    () => hardwareParts.filter((p) => p.category === "battery"),
    [hardwareParts]
  );

  // Sync default source if user loads an assembly in Tab 3 before opening Tab 4
  useEffect(() => {
    if (hasTab3 && sourceMode === "4_wheel_rover" && !result) {
      setSourceMode("tab3_live");
    }
  }, [hasTab3, sourceMode, result]);

  // Auto-select deployed MathLab controller when sent from Tab 5
  useEffect(() => {
    if (activeMathControllerId) {
      setController(`mathlab:${activeMathControllerId}`);
    }
  }, [activeMathControllerId]);

  // Sync external AI Pipeline or parent SimulationResult cleanly
  useEffect(() => {
    if (initialResult && initialResult !== result) {
      setResult(initialResult);
      setFrameIdx(0);
      playAccRef.current = 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialResult]);

  // Fetch uploaded Colab locomotion policies
  const refreshPolicies = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/sim/policies`);
      if (!res.ok) return;
      const data = await res.json();
      setPolicies((data.policies ?? []) as UploadedPolicyInfo[]);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    refreshPolicies();
  }, []);

  const handleUploadPolicyFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPolicy(true);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = "";
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const b64 = window.btoa(binary);
      const res = await fetch(`${API_BASE}/api/sim/policies/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          content_base64: b64,
          name: file.name.replace(/\.[^.]+$/, ""),
          action_scale: policyActionScale,
          control_hz: policyControlHz,
          obs_mode: policyObsMode,
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt.slice(0, 180));
      }
      const data = await res.json();
      const pol = data.policy as UploadedPolicyInfo;
      await refreshPolicies();
      setSelectedPolicyId(pol.id);
      setController("onnx_runner");
      onStatus(
        `Đã nạp locomotion policy "${pol.name}" (${pol.format.toUpperCase()}, obs=${pol.obs_dim ?? "?"} -> act=${pol.act_dim ?? "?"})`
      );
    } catch (err) {
      onStatus(`Lỗi nạp file policy: ${err instanceof Error ? err.message : "unknown"}`);
    } finally {
      setUploadingPolicy(false);
      e.target.value = "";
    }
  };

  const handleDeletePolicy = async (pid: string) => {
    try {
      await fetch(`${API_BASE}/api/sim/policies/${encodeURIComponent(pid)}`, { method: "DELETE" });
      if (selectedPolicyId === pid) setSelectedPolicyId("");
      await refreshPolicies();
      onStatus(`Đã xóa policy "${pid}"`);
    } catch {
      onStatus("Không thể xóa policy");
    }
  };

  const frames = result?.trajectory_frames ?? [];
  const totalFrames = frames.length;
  const currentTimeS = totalFrames > 0 ? frames[Math.min(frameIdx, totalFrames - 1)].t_s : 0;

  // Playback is now driven smoothly at 60 FPS inside SimViewport3D's useFrame hook
  // (avoiding 60 Hz React re-renders of this workspace component).

  // Space shortcut to toggle Play/Pause
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || totalFrames < 2) return;
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setFrameIdx((prev) => (prev >= totalFrames - 1 ? 0 : prev));
      setPlaying((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [totalFrames]);

  const handleCancelSim = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setRunning(false);
    onStatus("Đã hủy chạy mô phỏng MuJoCo");
  };

  const handleStopPlayback = () => {
    setPlaying(false);
    setFrameIdx(0);
    playAccRef.current = 0;
    onStatus("Đã dừng phát lại mô phỏng (về t = 0.00s)");
  };

  const handleRunSim = async () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setRunning(true);
    setErrorMsg(null);
    setPlaying(false);
    onStatus("Đang chạy mô phỏng động lực học 4-Block bằng MuJoCo...");
    try {
      const isMathLabCtrl = controller.startsWith("mathlab:");
      const payload: Record<string, unknown> = {
        controller: isMathLabCtrl ? undefined : controller,
        custom_controller_id: isMathLabCtrl ? controller.slice("mathlab:".length) : undefined,
        duration_s: durationS,
        gravity_z: gravityZ,
        surface_friction: surfaceFriction,
        air_density: airDensity,
        wind_mps: [windX, windY, 0],
        drag_coeff: dragCoeff,
        drop_height_m: dropHeightM,
        onnx_model_path: onnxPath.trim() || null,
        policy_id: controller === "onnx_runner" && selectedPolicyId ? selectedPolicyId : undefined,
        policy_config:
          controller === "onnx_runner" && selectedPolicyId
            ? {
                action_scale: policyActionScale,
                control_hz: policyControlHz,
                obs_mode: policyObsMode,
              }
            : undefined,
        weight_config: weightCfg,
        actuator_config: {
          ...actuatorCfg,
          battery_id_override: actuatorCfg.battery_id_override || undefined,
        },
        sensor_config: sensorCfg,
        control_config: controlCfg,
        hazards,
        impact_material_id: impactMaterialId,
        shell_wall_mm: shellWallMm,
      };
      if (sourceMode === "tab3_live" && assemblyItems.length > 0) {
        payload.scene_items = assemblyItems.map((it) => ({
          uid: it.uid,
          source: it.source,
          ref_id: it.ref_id,
          mjcfSourceTemplateId: it.mjcfSourceTemplateId,
          mesh_key: it.mesh_key,
          name: it.name,
          category: it.category,
          pos_mm: it.pos_mm,
          rot_deg: it.rot_deg,
          dimensions_mm: it.dimensions_mm,
          mass_g: it.mass_g,
          color: it.color,
        }));
      } else {
        payload.template_id = sourceMode === "tab3_live" ? "4_wheel_rover" : sourceMode;
      }

      const res = await fetch(`${API_BASE}/api/sim/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 200)}`);
      }
      const data = (await res.json()) as SimulationResult;
      setResult(data);
      onResultChange?.(data);
      setLastSimulatedSource(sourceMode);
      setFrameIdx(0);
      playAccRef.current = 0;
      setPlaying((data.trajectory_frames?.length ?? 0) >= 2);
      onStatus(
        `Mô phỏng ${data.sim_summary?.robot_name ?? sourceMode} (${data.solver_backend}) hoàn tất (${data.duration_s.toFixed(1)}s, quãng đường ${data.displacement_m.toFixed(2)}m)`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      const msg = err instanceof Error ? err.message : "Lỗi kết nối Python Sidecar";
      setErrorMsg(msg);
      onStatus(`Lỗi mô phỏng MuJoCo: ${msg}`);
    } finally {
      if (abortRef.current === ctrl) {
        abortRef.current = null;
      }
      setRunning(false);
    }
  };

  const handleExportGazebo = async (fmt: "urdf" | "sdf") => {
    try {
      const payload: Record<string, unknown> = {
        format: fmt,
        filename: `${sourceMode === "tab3_live" ? "tab3_robot" : sourceMode}_robocad`,
      };
      if (sourceMode === "tab3_live" && assemblyItems.length > 0) {
        payload.scene_items = assemblyItems.map((it) => ({
          uid: it.uid,
          source: it.source,
          ref_id: it.ref_id,
          name: it.name,
          category: it.category,
          pos_mm: it.pos_mm,
          rot_deg: it.rot_deg,
          dimensions_mm: it.dimensions_mm,
          mass_g: it.mass_g,
          color: it.color,
        }));
      } else {
        payload.template_id = sourceMode === "tab3_live" ? "4_wheel_rover" : sourceMode;
      }
      const res = await fetch(`${API_BASE}/api/sim/export-gazebo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.content_base64) {
        const bin = atob(data.content_base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: "application/xml;charset=utf-8" });
        const saved = await saveExportBlob(blob, data.filename ?? `robocad_${fmt}.${fmt}`);
        if (saved.cancelled) return;
      }
      onStatus(
        `Đã xuất ${fmt.toUpperCase()} (${fmt === "urdf" ? "RViz2" : "Gazebo SDF 1.9"}): ${data.path} (${data.size_bytes} bytes)`
      );
    } catch {
      onStatus(`Lỗi xuất file ${fmt.toUpperCase()}`);
    }
  };

  const handleExportMjcf = async () => {
    if (!result?.mjcf_xml) return;
    try {
      const res = await fetch(`${API_BASE}/api/sim/export-mjcf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mjcf_xml: result.mjcf_xml,
          filename: `robocad_${sourceMode}_${result.controller}`,
        }),
      });
      if (!res.ok) throw new Error("Export MJCF failed");
      const data = await res.json();
      if (data.content_base64) {
        const bin = atob(data.content_base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: "application/xml;charset=utf-8" });
        const saved = await saveExportBlob(blob, data.filename ?? "robocad_sim.xml");
        if (saved.cancelled) return;
      }
      onStatus(`Đã xuất MJCF XML tại ${data.path} (${data.size_bytes} bytes)`);
    } catch {
      onStatus("Xuất file MJCF XML thất bại");
    }
  };

  const handleExportTelemetryCsv = async () => {
    if (!result) return;
    const header = ["t_s", "voltage_v", "current_a", "power_w", "peak_torque_nm", "chassis_z_mm", "contact_force_n"];
    const rows = result.time_series.map((pt, idx) => [
      pt.t_s.toFixed(3),
      pt.voltage_v.toFixed(3),
      pt.current_a.toFixed(3),
      pt.power_w.toFixed(2),
      pt.peak_torque_nm.toFixed(4),
      pt.chassis_z_mm.toFixed(2),
      (result.trajectory_frames?.[idx]?.contact_force_n ?? 0).toFixed(2),
    ]);
    const csv = "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const saved = await saveExportBlob(blob, `robocad_telemetry_${sourceMode}.csv`);
    if (saved.cancelled) return;
    onStatus(`Đã xuất Telemetry CSV (${rows.length} mẫu)`);
  };

  const handleCalibrate = async () => {
    setCalibrating(true);
    try {
      const res = await fetch(`${API_BASE}/api/calibration/material`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          material_id: calibMat,
          simulated_mass_g: calibSimG,
          measured_mass_g: calibRealG,
          measured_slip_angle_deg: calibSlipDeg,
        }),
      });
      if (!res.ok) throw new Error("Calibration failed");
      const data = await res.json();
      await onRefreshLibraries();
      onStatus(
        `Đã hiệu chuẩn ${calibMat}: mass_factor=${data.updated.calibration_mass_factor}, friction=${data.updated.friction_sliding}`
      );
    } catch {
      onStatus("Không hiệu chuẩn được vật liệu (kiểm tra Python Sidecar)");
    } finally {
      setCalibrating(false);
    }
  };

  return (
    <div className="workspace-body" style={{ overflow: "hidden" }}>
      {/* LEFT SIDEBAR: 4-Block Configuration */}
      <aside className="sidebar" style={{ width: 328, gap: 8 }}>
        <div className="section-card">
          <div className="section-title">
            <Activity size={13} /> Nguồn mô hình Robot
          </div>
          <select
            className="select"
            value={sourceMode}
            onChange={(e) => {
              const val = e.target.value;
              setSourceMode(val);
              const tpl = BUILTIN_TEMPLATES.find((t) => t.id === val);
              if (tpl) setController(tpl.defaultCtrl);
            }}
          >
            <option value="tab3_live" disabled={!hasTab3}>
              {hasTab3
                ? `Cụm lắp ghép Tab 3 hiện tại (${assemblyItems.length} linh kiện)`
                : "Cụm lắp ghép Tab 3 (chưa có linh kiện)"}
            </option>
            {BUILTIN_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                Mẫu chuẩn: {t.label}
              </option>
            ))}
          </select>
        </div>

        {/* 5-Block Selector (Weight / Motor / Sensor / Control / Impact) */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 2 }}>
          {(
            [
              { id: "weight", label: "Tải", Icon: Scale },
              { id: "actuator", label: "Motor", Icon: Gauge },
              { id: "sensor", label: "C.biến", Icon: Radio },
              { id: "control", label: "Đ.khiển", Icon: Sliders },
              { id: "impact", label: "Va đập", Icon: AlertTriangle },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => setBlockTab(id)}
              className={`btn ${blockTab === id ? "btn-primary" : ""}`}
              style={{ padding: "5px 2px", fontSize: 9.8, gap: 2, justifyContent: "center" }}
            >
              <Icon size={10} /> {label}
            </button>
          ))}
        </div>

        {/* BLOCK 5: IMPACT, FALLING OBJECTS & OBSTACLES */}
        {blockTab === "impact" && (
          <div className="section-card" style={{ gap: 7 }}>
            <div className="section-title" style={{ color: "#fb923c" }}>
              <AlertTriangle size={12} /> Vật rơi, Vật cản & Thử phá hủy
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
              <button
                className="btn"
                style={{ fontSize: 10, padding: "4px 5px", justifyContent: "center" }}
                onClick={() =>
                  addHazardQuick({
                    name: "Khối rơi 1kg",
                    kind: "falling_weight",
                    pos_mm: [0, 0, 600],
                    dims_mm: [80, 80, 70],
                    mass_kg: 1.0,
                    color: "#f97316",
                  })
                }
              >
                + Khối 1kg (0.6m)
              </button>
              <button
                className="btn"
                style={{ fontSize: 10, padding: "4px 5px", justifyContent: "center", borderColor: "rgba(239,68,68,0.5)", color: "#fecaca" }}
                onClick={() =>
                  addHazardQuick({
                    name: "Bi thép IK10 2kg",
                    kind: "falling_sphere",
                    pos_mm: [0, 0, 800],
                    dims_mm: [76, 76, 76],
                    mass_kg: 2.0,
                    color: "#ef4444",
                  })
                }
              >
                + Bi thép 2kg (0.8m)
              </button>
              <button
                className="btn"
                style={{ fontSize: 10, padding: "4px 5px", justifyContent: "center" }}
                onClick={() =>
                  addHazardQuick({
                    name: "Tường chắn",
                    kind: "wall_obstacle",
                    pos_mm: [350, 0, 70],
                    dims_mm: [40, 320, 140],
                    mass_kg: 0,
                    color: "#d97706",
                  })
                }
              >
                + Tường (+350mm)
              </button>
              <button
                className="btn"
                style={{ fontSize: 10, padding: "4px 5px", justifyContent: "center" }}
                onClick={() =>
                  addHazardQuick({
                    name: "Gờ giảm tốc",
                    kind: "speed_bump",
                    pos_mm: [240, 0, 13],
                    dims_mm: [90, 360, 26],
                    mass_kg: 0,
                    color: "#eab308",
                  })
                }
              >
                + Gờ giảm tốc
              </button>
            </div>

            <div style={{ padding: 6, borderRadius: 6, background: "#0b111b", border: "1px solid #263143", display: "flex", flexDirection: "column", gap: 5 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 5 }}>
                <label className="field-label" style={{ fontSize: 10 }}>
                  <span>Loại vật</span>
                  <select className="select" value={hzKind} onChange={(e) => setHzKind(e.target.value as SimHazardKind)}>
                    <option value="falling_sphere">Bi thép rơi</option>
                    <option value="falling_weight">Khối rơi tự do</option>
                    <option value="wall_obstacle">Tường chắn cố định</option>
                    <option value="speed_bump">Gờ giảm tốc</option>
                  </select>
                </label>
                <label className="field-label" style={{ fontSize: 10 }}>
                  <span>Nặng (kg) / Cỡ</span>
                  <div style={{ display: "flex", gap: 3 }}>
                    <input className="input" type="number" step={0.25} min={0.1} value={hzMassKg} onChange={(e) => setHzMassKg(Number(e.target.value) || 0.5)} />
                    <input className="input" type="number" step={10} min={20} value={hzSizeMm} onChange={(e) => setHzSizeMm(Number(e.target.value) || 60)} title="Kích thước mm" />
                  </div>
                </label>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
                <label className="field-label" style={{ fontSize: 9.5 }}>
                  <span>X (mm)</span>
                  <input className="input" type="number" step={20} value={hzX} onChange={(e) => setHzX(Number(e.target.value) || 0)} />
                </label>
                <label className="field-label" style={{ fontSize: 9.5 }}>
                  <span>Y (mm)</span>
                  <input className="input" type="number" step={20} value={hzY} onChange={(e) => setHzY(Number(e.target.value) || 0)} />
                </label>
                <label className="field-label" style={{ fontSize: 9.5 }}>
                  <span>Z (mm)</span>
                  <input className="input" type="number" step={50} value={hzZ} onChange={(e) => setHzZ(Number(e.target.value) || 0)} />
                </label>
              </div>
              <button
                className="btn btn-primary"
                style={{ fontSize: 10.5, padding: "4px 6px", justifyContent: "center" }}
                onClick={() => {
                  const isWall = hzKind === "wall_obstacle";
                  const isBump = hzKind === "speed_bump";
                  addHazardQuick({
                    name: isWall ? "Tường chắn" : isBump ? "Gờ giảm tốc" : hzKind === "falling_sphere" ? `Bi ${hzMassKg}kg` : `Khối ${hzMassKg}kg`,
                    kind: hzKind,
                    pos_mm: [hzX, hzY, isBump ? 13 : isWall ? 70 : hzZ],
                    dims_mm: isWall ? [40, 320, 140] : isBump ? [90, 340, 26] : [hzSizeMm, hzSizeMm, hzSizeMm],
                    mass_kg: hzKind.startsWith("falling") ? hzMassKg : 0,
                  });
                }}
              >
                Thêm vào sàn mô phỏng
              </button>
            </div>

            {hazards.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#94a3b8" }}>
                  <span>Đang đặt ({hazards.length} vật)</span>
                  <button className="tool-btn" style={{ padding: "1px 5px", fontSize: 9.5 }} onClick={() => setHazards([])}>
                    Xóa hết
                  </button>
                </div>
                {hazards.map((hz) => (
                  <div
                    key={hz.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "3px 6px",
                      borderRadius: 4,
                      background: "#0d121a",
                      border: "1px solid #263143",
                      fontSize: 10,
                    }}
                  >
                    <span style={{ color: "#e2e8f0" }}>
                      <b>{hz.name}</b>{" "}
                      <span style={{ color: "#64748b" }}>
                        ({hz.pos_mm[0]}, {hz.pos_mm[1]}, {hz.pos_mm[2]} mm)
                      </span>
                    </span>
                    <button
                      className="tool-btn"
                      style={{ padding: "1px 4px" }}
                      onClick={() => setHazards((prev) => prev.filter((item) => item.id !== hz.id))}
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div style={{ borderTop: "1px solid #222a36", paddingTop: 6, display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 6 }}>
              <label className="field-label" style={{ fontSize: 10 }}>
                <span>Vật liệu vỏ kiểm tra phá hủy</span>
                <select className="select" value={impactMaterialId} onChange={(e) => setImpactMaterialId(e.target.value)}>
                  {matIds.map((mid) => (
                    <option key={mid} value={mid}>{mid}</option>
                  ))}
                </select>
              </label>
              <label className="field-label" style={{ fontSize: 10 }}>
                <span>Thành vỏ (mm)</span>
                <input
                  className="input"
                  type="number"
                  min={1.0}
                  max={10.0}
                  step={0.5}
                  value={shellWallMm}
                  onChange={(e) => setShellWallMm(Math.max(1.0, Math.min(10.0, Number(e.target.value) || 2.5)))}
                />
              </label>
            </div>
          </div>
        )}

        {/* BLOCK 1: WEIGHT, INERTIA & ENVIRONMENT */}
        {blockTab === "weight" && (
          <div className="section-card">
            <div className="section-title">
              <Scale size={12} /> Block 1: Khối lượng & Môi trường
            </div>
            <label className="field-label">
              <span className="field-row">
                <span>Hệ số nhân khối lượng</span>
                <span className="num-val">{weightCfg.mass_scale.toFixed(2)}x</span>
              </span>
              <input
                type="range"
                min={0.5}
                max={2.5}
                step={0.05}
                value={weightCfg.mass_scale}
                onChange={(e) => setWeightCfg((p) => ({ ...p, mass_scale: Number(e.target.value) }))}
              />
            </label>
            <label className="field-label">
              <span className="field-row">
                <span>Tải trọng mang thêm (Payload)</span>
                <span className="num-val">{weightCfg.payload_kg.toFixed(2)} kg</span>
              </span>
              <input
                type="range"
                min={0}
                max={3.0}
                step={0.05}
                value={weightCfg.payload_kg}
                onChange={(e) => setWeightCfg((p) => ({ ...p, payload_kg: Number(e.target.value) }))}
              />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 5 }}>
              {(["X", "Y", "Z"] as const).map((ax, i) => (
                <label key={ax} className="field-label" style={{ fontSize: 10.5 }}>
                  <span>Lệch CoM {ax} (mm)</span>
                  <input
                    className="input"
                    type="number"
                    value={weightCfg.com_offset_mm[i]}
                    onChange={(e) => {
                      const next: [number, number, number] = [...weightCfg.com_offset_mm];
                      next[i] = Number(e.target.value) || 0;
                      setWeightCfg((p) => ({ ...p, com_offset_mm: next }));
                    }}
                  />
                </label>
              ))}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              <label className="field-label">
                <span>Trọng lực Z (m/s2)</span>
                <input
                  className="input"
                  type="number"
                  step={0.1}
                  value={gravityZ}
                  onChange={(e) => setGravityZ(Number(e.target.value) || -9.81)}
                />
              </label>
              <label className="field-label">
                <span>Ma sát mặt sàn</span>
                <input
                  className="input"
                  type="number"
                  step={0.05}
                  min={0.05}
                  max={2.0}
                  value={surfaceFriction}
                  onChange={(e) => setSurfaceFriction(Math.max(0.05, Number(e.target.value) || 0.85))}
                />
              </label>
              <label className="field-label">
                <span>Độ cao thả rơi (m)</span>
                <input
                  className="input"
                  type="number"
                  step={0.05}
                  min={0}
                  max={2.0}
                  value={dropHeightM}
                  onChange={(e) => setDropHeightM(Math.max(0, Number(e.target.value) || 0))}
                />
              </label>
              <label className="field-label">
                <span>Khí quyển (kg/m3)</span>
                <input
                  className="input"
                  type="number"
                  step={0.1}
                  min={0}
                  max={5.0}
                  value={airDensity}
                  onChange={(e) => setAirDensity(Math.max(0, Number(e.target.value) || 0))}
                />
              </label>
              <label className="field-label">
                <span>Gió X (m/s)</span>
                <input className="input" type="number" step={0.5} value={windX} onChange={(e) => setWindX(Number(e.target.value) || 0)} />
              </label>
              <label className="field-label">
                <span>Gió Y (m/s)</span>
                <input className="input" type="number" step={0.5} value={windY} onChange={(e) => setWindY(Number(e.target.value) || 0)} />
              </label>
              <label className="field-label">
                <span>Hệ số cản Cd</span>
                <input className="input" type="number" step={0.05} min={0} max={2.5} value={dragCoeff} onChange={(e) => setDragCoeff(Math.max(0, Number(e.target.value) || 0))} />
              </label>
              <label className="field-label">
                <span>Hệ số nâng Cl</span>
                <input className="input" type="number" step={0.05} min={-2} max={2} value={liftCoeff} onChange={(e) => setLiftCoeff(Number(e.target.value) || 0)} />
              </label>
            </div>
            {/* Wind Tunnel Quick Presets & CFD Analytics Card */}
            <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid #1e293b", display: "flex", flexDirection: "column", gap: 5 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: "#22d3ee" }}>Hầm gió Khí động học (CFD 3D)</span>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <label style={{ fontSize: 9.5, display: "inline-flex", alignItems: "center", gap: 3, cursor: "pointer", color: "#cbd5e1" }}>
                    <input type="checkbox" checked={showCutPlot} onChange={(e) => setShowCutPlot(e.target.checked)} /> Cut Plot
                  </label>
                  {showCutPlot && (
                    <select
                      className="select"
                      style={{ width: 68, fontSize: 9, padding: "1px 2px" }}
                      value={cutPlane}
                      onChange={(e) => setCutPlane(e.target.value as CfdCutPlane)}
                    >
                      <option value="vertical_xz">Dọc XZ</option>
                      <option value="horizontal_xy">Ngang XY</option>
                    </select>
                  )}
                  <label style={{ fontSize: 9.5, display: "inline-flex", alignItems: "center", gap: 3, cursor: "pointer", color: "#cbd5e1" }}>
                    <input type="checkbox" checked={showWindTunnel} onChange={(e) => setShowWindTunnel(e.target.checked)} /> Ống dòng
                  </label>
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                {[
                  { label: "Tắt (0)", wx: 0, wy: 0 },
                  { label: "Nhẹ (5)", wx: -5, wy: 0 },
                  { label: "Ngược (12)", wx: -12, wy: 0 },
                  { label: "Bão ngang (18)", wx: -8, wy: 16 },
                  { label: "UAV (25)", wx: -25, wy: 0 },
                ].map((wp) => (
                  <button
                    key={wp.label}
                    className="btn"
                    style={{ fontSize: 9, padding: "2px 6px" }}
                    onClick={() => {
                      setWindX(wp.wx);
                      setWindY(wp.wy);
                      setShowWindTunnel(wp.wx !== 0 || wp.wy !== 0);
                    }}
                  >
                    {wp.label}
                  </button>
                ))}
              </div>
              {aeroReport && (
                <div style={{ fontSize: 9.5, color: "#cbd5e1", background: "#08101c", border: "1px solid rgba(6,182,212,0.35)", borderRadius: 5, padding: 6, lineHeight: 1.48 }}>
                  <div>Re = <b>{Math.round(aeroReport.reynolds_number).toLocaleString()}</b> ({aeroReport.flow_regime})</div>
                  <div>Áp suất động q = <b>{aeroReport.dynamic_pressure_pa} Pa</b> | Cản F_D = <b style={{ color: "#fb923c" }}>{aeroReport.drag_force_n} N</b></div>
                  <div>Ép/Nâng F_L = <b>{aeroReport.lift_downforce_n} N</b> | Hao gió = <b>{aeroReport.aero_power_loss_w} W</b></div>
                  <div>Ngưỡng lật xe V_tip = <b style={{ color: aeroReport.relative_speed_mps > aeroReport.critical_tip_wind_mps ? "#f87171" : "#4ade80" }}>{aeroReport.critical_tip_wind_mps} m/s</b></div>
                  <div style={{ marginTop: 2, color: "#bae6fd" }}>{aeroReport.verdict}</div>
                  {aeroReport.cfd_field && (
                    <div style={{ marginTop: 6, paddingTop: 5, borderTop: "1px solid #1e293b" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4, marginBottom: 4, flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 700, color: "#22d3ee" }}>
                          {aeroReport.cfd_field.solver_backend === "rust_native_mt" ? "RUST MT " : "LBM D2Q9 "}
                          ({aeroReport.cfd_field.nx}x{aeroReport.cfd_field.ny}) | Cd={aeroReport.cfd_field.lbm_cd}
                          {typeof aeroReport.cfd_field.solve_time_ms === "number" ? ` | ${aeroReport.cfd_field.solve_time_ms.toFixed(0)}ms` : ""}
                        </span>
                        <select
                          className="select"
                          style={{ width: 82, fontSize: 9.5, padding: "1px 3px" }}
                          value={bodyProfile}
                          onChange={(e) => setBodyProfile(e.target.value as "rover" | "streamlined" | "biped" | "quadruped" | "box")}
                        >
                          <option value="rover">Rover</option>
                          <option value="streamlined">Khí động</option>
                          <option value="biped">2 chân</option>
                          <option value="quadruped">4 chân</option>
                          <option value="box">Hộp vuông</option>
                        </select>
                      </div>
                      <div style={{ display: "flex", gap: 3, marginBottom: 4 }}>
                        {(["speed", "pressure", "vorticity"] as CfdFieldMode[]).map((m) => (
                          <button
                            key={m}
                            className={`btn ${cfdMode === m ? "btn-primary" : ""}`}
                            style={{ flex: 1, fontSize: 9, padding: "2px 4px" }}
                            onClick={() => setCfdMode(m)}
                          >
                            {m === "speed" ? "Vận tốc |u|" : m === "pressure" ? "Áp suất Cp" : "Xoáy Kármán"}
                          </button>
                        ))}
                      </div>
                      <canvas
                        ref={cfdCanvasRef}
                        style={{
                          width: "100%",
                          height: 82,
                          borderRadius: 4,
                          border: "1px solid #1e293b",
                          display: "block",
                          imageRendering: "auto",
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
            <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid #1e293b", display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#7dd3fc" }}>Hiệu chuẩn Thực nghiệm HIL (Sim-vs-Real CSV)</div>
              <textarea
                rows={3}
                className="input"
                style={{ fontSize: 9.5, fontFamily: "monospace", resize: "vertical" }}
                value={hilCsv}
                onChange={(e) => setHilCsv(e.target.value)}
              />
              <button className="btn" style={{ fontSize: 10 }} onClick={runHilCompare}>
                Đối chiếu log thật &amp; Gợi ý hiệu chỉnh
              </button>
              {hilResult && (
                <div style={{ fontSize: 9.5, color: "#cbd5e1", lineHeight: 1.4, background: "#0b1120", padding: 5, borderRadius: 4 }}>
                  <div><b>{hilResult.verdict}</b></div>
                  <div>RMSE dòng: {hilResult.rmse_current_a} A | Tương quan r: {hilResult.correlation_r}</div>
                  <div>Gợi ý: friction x{hilResult.recommended_calibration.friction_scale}, torque x{hilResult.recommended_calibration.torque_scale}</div>
                </div>
              )}
            </div>

            <button
              className="btn"
              style={{ marginTop: 4, fontSize: 11 }}
              onClick={() => setShowCalib((v) => !v)}
            >
              <Wrench size={11} /> Hiệu chuẩn Thực-sang-Ảo (Real-to-Sim)
            </button>
            {showCalib && (
              <div
                style={{
                  padding: 8,
                  borderRadius: 6,
                  background: "#0d131d",
                  border: "1px solid #263143",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <label className="field-label">
                  <span>Vật liệu hiệu chuẩn</span>
                  <select className="select" value={calibMat} onChange={(e) => setCalibMat(e.target.value)}>
                    {matIds.map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                  </select>
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
                  <label className="field-label">
                    <span>CAD tính (g)</span>
                    <input className="input" type="number" value={calibSimG} onChange={(e) => setCalibSimG(Number(e.target.value) || 1)} />
                  </label>
                  <label className="field-label">
                    <span>Cân thực tế (g)</span>
                    <input className="input" type="number" value={calibRealG} onChange={(e) => setCalibRealG(Number(e.target.value) || 1)} />
                  </label>
                </div>
                <label className="field-label">
                  <span>Góc trượt đo thực (độ)</span>
                  <input className="input" type="number" value={calibSlipDeg} onChange={(e) => setCalibSlipDeg(Number(e.target.value) || 20)} />
                </label>
                <button className="btn btn-primary" onClick={handleCalibrate} disabled={calibrating}>
                  {calibrating ? "Đang cập nhật..." : "Lưu hệ số hiệu chuẩn"}
                </button>
              </div>
            )}
          </div>
        )}

        {/* BLOCK 2: ACTUATOR & BATTERY */}
        {blockTab === "actuator" && (
          <div className="section-card">
            <div className="section-title">
              <Gauge size={12} /> Block 2: Động cơ & Nguồn pin
            </div>
            <label className="field-label">
              <span className="field-row">
                <span>Hệ số mô-men Stall Torque</span>
                <span className="num-val">{actuatorCfg.torque_scale.toFixed(2)}x</span>
              </span>
              <input
                type="range"
                min={0.4}
                max={2.5}
                step={0.05}
                value={actuatorCfg.torque_scale}
                onChange={(e) => setActuatorCfg((p) => ({ ...p, torque_scale: Number(e.target.value) }))}
              />
            </label>
            <label className="field-label">
              <span className="field-row">
                <span>Hệ số tốc độ No-Load RPM</span>
                <span className="num-val">{actuatorCfg.speed_scale.toFixed(2)}x</span>
              </span>
              <input
                type="range"
                min={0.4}
                max={2.5}
                step={0.05}
                value={actuatorCfg.speed_scale}
                onChange={(e) => setActuatorCfg((p) => ({ ...p, speed_scale: Number(e.target.value) }))}
              />
            </label>
            <label className="field-label">
              <span className="field-row">
                <span>Hệ số giảm chấn khớp (Damping)</span>
                <span className="num-val">{actuatorCfg.damping_scale.toFixed(2)}x</span>
              </span>
              <input
                type="range"
                min={0.2}
                max={4.0}
                step={0.1}
                value={actuatorCfg.damping_scale}
                onChange={(e) => setActuatorCfg((p) => ({ ...p, damping_scale: Number(e.target.value) }))}
              />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              <label className="field-label">
                <span>Hiệu suất hộp số</span>
                <input
                  className="input"
                  type="number"
                  min={0.3}
                  max={0.99}
                  step={0.05}
                  placeholder="Mặc định"
                  value={actuatorCfg.efficiency_override ?? ""}
                  onChange={(e) =>
                    setActuatorCfg((p) => ({
                      ...p,
                      efficiency_override: e.target.value === "" ? null : Number(e.target.value),
                    }))
                  }
                />
              </label>
              <label className="field-label">
                <span>Trễ điều khiển (ms)</span>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={100}
                  step={2}
                  placeholder="Mặc định"
                  value={actuatorCfg.control_delay_ms_override ?? ""}
                  onChange={(e) =>
                    setActuatorCfg((p) => ({
                      ...p,
                      control_delay_ms_override: e.target.value === "" ? null : Number(e.target.value),
                    }))
                  }
                />
              </label>
            </div>
            <label className="field-label">
              <span>Chọn Pin mô phỏng (ghi đè)</span>
              <select
                className="select"
                value={actuatorCfg.battery_id_override}
                onChange={(e) => setActuatorCfg((p) => ({ ...p, battery_id_override: e.target.value }))}
              >
                <option value="">Tự động theo cụm Robot</option>
                {batteryChoices.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {/* BLOCK 3: SENSOR NOISE & DRIFT */}
        {blockTab === "sensor" && (
          <div className="section-card">
            <div className="section-title">
              <Radio size={12} /> Block 3: Mô hình Cảm biến & Nhiễu
            </div>
            <label className="field-label">
              <span className="field-row">
                <span>Độ phân giải Encoder (PPR)</span>
                <span className="num-val">{sensorCfg.encoder_ppr}</span>
              </span>
              <input
                type="range"
                min={32}
                max={2048}
                step={16}
                value={sensorCfg.encoder_ppr}
                onChange={(e) => setSensorCfg((p) => ({ ...p, encoder_ppr: Number(e.target.value) }))}
              />
            </label>
            <label className="field-label">
              <span className="field-row">
                <span>Hệ số trượt bánh (Wheel Slip)</span>
                <span className="num-val">{(sensorCfg.wheel_slip_ratio * 100).toFixed(1)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={0.35}
                step={0.01}
                value={sensorCfg.wheel_slip_ratio}
                onChange={(e) => setSensorCfg((p) => ({ ...p, wheel_slip_ratio: Number(e.target.value) }))}
              />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              <label className="field-label">
                <span>Nhiễu Accel (m/s2)</span>
                <input
                  className="input"
                  type="number"
                  step={0.02}
                  min={0}
                  value={sensorCfg.imu_accel_noise_std}
                  onChange={(e) => setSensorCfg((p) => ({ ...p, imu_accel_noise_std: Math.max(0, Number(e.target.value) || 0) }))}
                />
              </label>
              <label className="field-label">
                <span>Nhiễu Gyro (rad/s)</span>
                <input
                  className="input"
                  type="number"
                  step={0.005}
                  min={0}
                  value={sensorCfg.imu_gyro_noise_std}
                  onChange={(e) => setSensorCfg((p) => ({ ...p, imu_gyro_noise_std: Math.max(0, Number(e.target.value) || 0) }))}
                />
              </label>
            </div>
            <label className="field-label">
              <span>Trôi điểm không Gyro Bias (rad/s)</span>
              <input
                className="input"
                type="number"
                step={0.002}
                value={sensorCfg.imu_gyro_bias_rps}
                onChange={(e) => setSensorCfg((p) => ({ ...p, imu_gyro_bias_rps: Number(e.target.value) || 0 }))}
              />
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={sensorCfg.enable_contact_sensor}
                onChange={(e) => setSensorCfg((p) => ({ ...p, enable_contact_sensor: e.target.checked }))}
              />
              Bật cảm biến lực tiếp xúc / va đập mặt đất
            </label>
          </div>
        )}

        {/* BLOCK 4: CONTROL POLICY */}
        {blockTab === "control" && (
          <div className="section-card">
            <div className="section-title">
              <Cpu size={12} /> Block 4: Bộ điều khiển (Policy)
            </div>
            <label className="field-label">
              <span>Thuật toán điều khiển</span>
              <select className="select" value={controller} onChange={(e) => setController(e.target.value)}>
                <option value="diff_drive">Vi sai 2/4 bánh (Diff-Drive)</option>
                <option value="mecanum">Đa hướng 4 bánh (Mecanum)</option>
                <option value="ik_quadruped">Động học ngược 4 chân (IK Trot)</option>
                <option value="onnx_runner">Chính sách RL ONNX / CPG Biped</option>
                {deployedControllers.length > 0 && (
                  <optgroup label="Bộ điều khiển nạp từ Tab 5 MathLab">
                    {deployedControllers.map((c) => (
                      <option key={c.id} value={`mathlab:${c.id}`}>
                        MathLab: {c.name} ({c.kind})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            <label className="field-label">
              <span className="field-row">
                <span>Thời gian mô phỏng</span>
                <span className="num-val">{durationS.toFixed(1)} s</span>
              </span>
              <input
                type="range"
                min={0.5}
                max={8.0}
                step={0.5}
                value={durationS}
                onChange={(e) => setDurationS(Number(e.target.value))}
              />
            </label>
            <label className="field-label">
              <span className="field-row">
                <span>Độ lợi điều khiển (KP/KV scale)</span>
                <span className="num-val">{controlCfg.kp_scale.toFixed(2)}x</span>
              </span>
              <input
                type="range"
                min={0.3}
                max={3.0}
                step={0.1}
                value={controlCfg.kp_scale}
                onChange={(e) => setControlCfg((p) => ({ ...p, kp_scale: Number(e.target.value) }))}
              />
            </label>

            {(controller === "diff_drive" || controller === "mecanum") && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                <label className="field-label">
                  <span>Vận tốc Vx (m/s)</span>
                  <input
                    className="input"
                    type="number"
                    step={0.05}
                    value={controlCfg.target_linear_mps}
                    onChange={(e) => setControlCfg((p) => ({ ...p, target_linear_mps: Number(e.target.value) || 0 }))}
                  />
                </label>
                {controller === "mecanum" && (
                  <label className="field-label">
                    <span>Trượt ngang Vy (m/s)</span>
                    <input
                      className="input"
                      type="number"
                      step={0.05}
                      value={controlCfg.target_lateral_mps}
                      onChange={(e) => setControlCfg((p) => ({ ...p, target_lateral_mps: Number(e.target.value) || 0 }))}
                    />
                  </label>
                )}
                <label className="field-label">
                  <span>Tốc độ quay Wz (rad/s)</span>
                  <input
                    className="input"
                    type="number"
                    step={0.05}
                    value={controlCfg.target_angular_rps}
                    onChange={(e) => setControlCfg((p) => ({ ...p, target_angular_rps: Number(e.target.value) || 0 }))}
                  />
                </label>
              </div>
            )}

            {(controller === "ik_quadruped" || controller === "onnx_runner") && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                <label className="field-label">
                  <span>Tần số bước (Hz)</span>
                  <input
                    className="input"
                    type="number"
                    step={0.1}
                    min={0.3}
                    max={4.0}
                    value={controlCfg.gait_freq_hz}
                    onChange={(e) => setControlCfg((p) => ({ ...p, gait_freq_hz: Number(e.target.value) || 1.6 }))}
                  />
                </label>
                {controller === "ik_quadruped" && (
                  <>
                    <label className="field-label">
                      <span>Sải bước (mm)</span>
                      <input
                        className="input"
                        type="number"
                        step={2}
                        value={controlCfg.stride_mm}
                        onChange={(e) => setControlCfg((p) => ({ ...p, stride_mm: Number(e.target.value) || 30 }))}
                      />
                    </label>
                    <label className="field-label">
                      <span>Nhấc chân (mm)</span>
                      <input
                        className="input"
                        type="number"
                        step={2}
                        value={controlCfg.step_height_mm}
                        onChange={(e) => setControlCfg((p) => ({ ...p, step_height_mm: Number(e.target.value) || 18 }))}
                      />
                    </label>
                  </>
                )}
              </div>
            )}

            {controller === "onnx_runner" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4, padding: 8, borderRadius: 6, background: "#0b111b", border: "1px solid #263143" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 10.5, fontWeight: 600, color: "#7dd3fc" }}>
                    Policy ngoài (Google Colab)
                  </span>
                  <button
                    className="btn"
                    style={{ padding: "2px 6px", fontSize: 10 }}
                    onClick={() => setShowColabSnippet((v) => !v)}
                  >
                    {showColabSnippet ? "Ẩn mẫu" : "Code Colab"}
                  </button>
                </div>

                {showColabSnippet && (
                  <pre
                    style={{
                      margin: 0,
                      padding: 6,
                      borderRadius: 5,
                      background: "#060a10",
                      border: "1px solid #1e293b",
                      color: "#cbd5e1",
                      fontSize: 9.5,
                      overflowX: "auto",
                      fontFamily: "Consolas, Monaco, monospace",
                    }}
                  >
                    {COLAB_EXPORT_SNIPPET}
                  </pre>
                )}

                <input
                  ref={policyFileInputRef}
                  type="file"
                  accept=".onnx,.npz,.json"
                  style={{ display: "none" }}
                  onChange={handleUploadPolicyFile}
                />
                <button
                  className="btn"
                  style={{ width: "100%", justifyContent: "center", borderColor: "#0284c7", color: "#bae6fd" }}
                  disabled={uploadingPolicy}
                  onClick={() => policyFileInputRef.current?.click()}
                >
                  <Upload size={12} /> {uploadingPolicy ? "Đang nạp..." : "Tải lên .onnx / .npz / .json"}
                </button>

                {policies.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10.5, color: "#94a3b8", cursor: "pointer" }}>
                      <input
                        type="radio"
                        checked={selectedPolicyId === ""}
                        onChange={() => setSelectedPolicyId("")}
                      />
                      <span>Mặc định (STAND / CPG an toàn)</span>
                    </label>
                    {policies.map((p) => (
                      <div
                        key={p.id}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 3,
                          padding: "5px 6px",
                          borderRadius: 5,
                          border: selectedPolicyId === p.id ? "1px solid #38bdf8" : "1px solid #1e293b",
                          background: selectedPolicyId === p.id ? "rgba(56,189,248,0.12)" : "#0f172a",
                          fontSize: 10.5,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
                          <label style={{ display: "flex", alignItems: "center", gap: 5, flex: 1, cursor: "pointer", minWidth: 0 }}>
                            <input
                              type="radio"
                              checked={selectedPolicyId === p.id}
                              onChange={() => {
                                setSelectedPolicyId(p.id);
                                setPolicyActionScale(p.action_scale);
                                setPolicyControlHz(p.control_hz);
                                setPolicyObsMode(p.obs_mode);
                                setController("onnx_runner");
                              }}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ color: "#e2e8f0", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {p.name}
                              </div>
                              <div style={{ fontSize: 9.2, color: p.runtime_ready ? "#86efac" : "#fde047" }}>
                                {p.builtin ? "TÍCH HỢP • " : "TỰ NẠP • "}
                                {p.format.toUpperCase()} • {p.obs_dim ?? "?"}{"->"}{p.act_dim ?? "?"} • {p.runtime_ready ? p.runtime_backend : "thiếu runtime"}
                              </div>
                            </div>
                          </label>
                          <div style={{ display: "flex", gap: 3 }}>
                            <a
                              className="btn"
                              style={{ padding: "2px 4px", textDecoration: "none" }}
                              href={`${API_BASE}/api/sim/policies/${encodeURIComponent(p.id)}/download`}
                              title="Tải file policy về máy (.onnx / .npz / .json)"
                            >
                              <Download size={10} />
                            </a>
                            {!p.builtin && (
                              <button
                                className="btn"
                                style={{ padding: "2px 4px" }}
                                onClick={() => handleDeletePolicy(p.id)}
                                title="Xóa policy"
                              >
                                <Trash2 size={10} />
                              </button>
                            )}
                          </div>
                        </div>
                        {p.description && (
                          <div style={{ fontSize: 9.2, color: "#94a3b8", lineHeight: 1.35 }}>{p.description}</div>
                        )}
                        {p.recommended_template && (
                          <button
                            className="btn"
                            style={{ fontSize: 9.5, padding: "2px 6px", justifyContent: "center" }}
                            onClick={() => {
                              setSourceMode(p.recommended_template!);
                              setController("onnx_runner");
                              setSelectedPolicyId(p.id);
                              setPolicyActionScale(p.action_scale);
                              setPolicyControlHz(p.control_hz);
                              setPolicyObsMode(p.obs_mode);
                              onStatus(`[INFO] Đã nạp policy '${p.name}' -> Robot mẫu '${p.recommended_template}'. Bấm 'Chạy mô phỏng' để kiểm chứng.`);
                            }}
                          >
                            <Play size={10} /> Chọn robot mẫu ({p.recommended_template})
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
                  <label className="field-label">
                    <span>Action Scale</span>
                    <input
                      className="input"
                      type="number"
                      step={0.05}
                      min={0.05}
                      max={15.0}
                      value={policyActionScale}
                      onChange={(e) => setPolicyActionScale(Number(e.target.value) || 0.25)}
                    />
                  </label>
                  <label className="field-label">
                    <span>Control Hz</span>
                    <input
                      className="input"
                      type="number"
                      step={10}
                      min={10}
                      max={200}
                      value={policyControlHz}
                      onChange={(e) => setPolicyControlHz(Number(e.target.value) || 50)}
                    />
                  </label>
                </div>
                <label className="field-label">
                  <span>Chuẩn Observation</span>
                  <select className="select" value={policyObsMode} onChange={(e) => setPolicyObsMode(e.target.value)}>
                    <option value="auto">Tự động (Auto)</option>
                    <option value="microduck_rl">microduck_rl (54D: gyro+g+cmd+q+dq+a+clk)</option>
                    <option value="go2_quadruped">go2_quadruped (48D: Unitree Go2 / Orion)</option>
                    <option value="balancer_pid">balancer_pid (12D: 2 bánh cân bằng)</option>
                    <option value="rover_vel">rover_vel (12D: Rover 4 bánh)</option>
                    <option value="qpos_qvel">qpos + qvel trực tiếp</option>
                  </select>
                </label>

                <label className="field-label">
                  <span>Hoặc đường dẫn cục bộ .onnx/.npz</span>
                  <input
                    className="input"
                    value={onnxPath}
                    placeholder="Tùy chọn (vd: D:\models\policy.npz)"
                    onChange={(e) => setOnnxPath(e.target.value)}
                  />
                </label>

                {result?.policy_runtime_info && (
                  <div style={{ fontSize: 10, color: "#93c5fd", borderTop: "1px solid #1e293b", paddingTop: 4, lineHeight: 1.45 }}>
                    Đang chạy: <b>{result.policy_runtime_info.mode}</b> ({result.policy_runtime_info.control_hz} Hz)
                    {typeof result.policy_runtime_info.inferences_count === "number" && result.policy_runtime_info.inferences_count > 0 && (
                      <div>
                        Suy luận: <b>{result.policy_runtime_info.inferences_count}</b> bước • TB{" "}
                        <b>{(result.policy_runtime_info.avg_inference_ms ?? 0).toFixed(3)} ms</b> • obs{" "}
                        {result.policy_runtime_info.obs_dim ?? "?"}{"->"}act {result.policy_runtime_info.act_dim ?? "?"}
                      </div>
                    )}
                    {result.policy_runtime_info.warning ? ` — ${result.policy_runtime_info.warning}` : ""}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="btn-row" style={{ flexDirection: "column" }}>
          {running ? (
            <button
              className="btn"
              style={{
                width: "100%",
                padding: "8px 12px",
                fontSize: 12.5,
                borderColor: "#ef4444",
                background: "rgba(239, 68, 68, 0.22)",
                color: "#fecaca",
              }}
              onClick={handleCancelSim}
            >
              <XCircle size={13} /> Hủy mô phỏng đang chạy
            </button>
          ) : (
            <button
              className="btn btn-primary"
              style={{ width: "100%", padding: "8px 12px", fontSize: 12.5 }}
              onClick={handleRunSim}
            >
              <Play size={13} /> Chạy mô phỏng MuJoCo
            </button>
          )}
          <button
            className="btn"
            style={{
              width: "100%",
              padding: "7px 12px",
              fontSize: 12,
              borderColor: liveMode ? "#22c55e" : "#0284c7",
              background: liveMode ? "rgba(34, 197, 94, 0.2)" : "rgba(2, 132, 199, 0.14)",
              color: liveMode ? "#bbf7d0" : "#bae6fd",
            }}
            onClick={() => (liveMode ? stopLiveSim() : startLiveSim())}
          >
            <Radio size={13} /> {liveMode ? "Dừng Tương tác Thực (Live WS)" : "Tương tác Thực (Live MuJoCo WS)"}
          </button>
          {result && !running && (
            <button
              className="btn"
              style={{
                width: "100%",
                borderColor: playing ? "#f59e0b" : "#334155",
                background: playing ? "rgba(245, 158, 11, 0.18)" : undefined,
                color: playing ? "#fde68a" : undefined,
              }}
              onClick={handleStopPlayback}
            >
              <Square size={12} /> Dừng & Đặt lại (t = 0.00s)
            </button>
          )}
          <button
            className="btn"
            style={{ width: "100%" }}
            onClick={handleExportMjcf}
            disabled={!result?.mjcf_xml}
          >
            <Download size={12} /> Xuất file MJCF (.xml)
          </button>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5, width: "100%" }}>
            <button
              className="btn"
              style={{ justifyContent: "center", fontSize: 11 }}
              onClick={() => handleExportGazebo("urdf")}
              title="Xuất mô hình URDF chuẩn ROS2 / RViz2"
            >
              <Download size={11} /> URDF (RViz2)
            </button>
            <button
              className="btn"
              style={{ justifyContent: "center", fontSize: 11 }}
              onClick={() => handleExportGazebo("sdf")}
              title="Xuất mô hình SDF 1.9 chuẩn Gazebo"
            >
              <Download size={11} /> SDF (Gazebo)
            </button>
          </div>
        </div>

        {lastSimulatedSource && lastSimulatedSource !== sourceMode && (
          <div
            style={{
              padding: "6px 8px",
              borderRadius: 5,
              background: "rgba(245, 158, 11, 0.14)",
              border: "1px solid rgba(245, 158, 11, 0.4)",
              color: "#fde68a",
              fontSize: 11,
            }}
          >
            Đã chọn nguồn khác — bấm <b>Chạy mô phỏng MuJoCo</b> để cập nhật mô hình 3D.
          </div>
        )}

        {errorMsg && (
          <div className="section-card" style={{ borderColor: "rgba(239,68,68,0.5)", background: "rgba(239,68,68,0.12)", color: "#fecaca", fontSize: 11 }}>
            <div style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
              <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{errorMsg}</span>
            </div>
          </div>
        )}
      </aside>

      {/* CENTER: 3D Locomotion Arena + Playback Controls */}
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, background: "#090e17" }}>
        {/* KPI Strip */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(6, 1fr)",
            gap: 6,
            padding: "7px 10px",
            background: "#11161f",
            borderBottom: "1px solid #222a36",
          }}
        >
          <div className="spec-chip">
            <div className="spec-k">Solver</div>
            <div className="spec-v" style={{ color: result?.solver_backend === "mujoco" ? "#86efac" : "#fde047" }}>
              {result ? result.solver_backend : "Chưa chạy"}
            </div>
          </div>
          <div className="spec-chip">
            <div className="spec-k">Tổng khối lượng</div>
            <div className="spec-v">
              {result?.sim_summary ? `${result.sim_summary.total_mass_kg.toFixed(2)} kg` : "—"}
            </div>
          </div>
          <div className="spec-chip">
            <div className="spec-k">Quãng đường</div>
            <div className="spec-v">{result ? `${result.displacement_m.toFixed(2)} m` : "—"}</div>
          </div>
          <div className="spec-chip">
            <div className="spec-k">Lực va đập đỉnh</div>
            <div className="spec-v">{result ? `${result.peak_shock_force_n.toFixed(1)} N` : "—"}</div>
          </div>
          <div className="spec-chip">
            <div className="spec-k">Pin chạy ước tính</div>
            <div className="spec-v">
              {result ? `${result.battery.estimated_runtime_min.toFixed(0)} phút` : "—"}
            </div>
          </div>
          <div className="spec-chip">
            <div className="spec-k">Lệch Odometry</div>
            <div className="spec-v">
              {result?.sim_summary ? `${result.sim_summary.odom_drift_mm.toFixed(0)} mm` : "—"}
            </div>
          </div>
        </div>

        {/* 3D Arena */}
        <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
          <SimViewport3D
            bodyCatalog={liveMode ? liveBodyCatalog : result?.body_catalog ?? []}
            frames={liveMode ? liveFrames : frames}
            sensorTelemetry={liveMode ? [] : result?.sensor_telemetry ?? []}
            assemblyItems={assemblyItems}
            frameIdx={liveMode ? Math.max(0, liveFrames.length - 1) : frameIdx}
            followRobot={followRobot}
            showPaths={showPaths}
            showLabels={showLabels}
            showForceMap={showForceMap}
            showForceArrows={showForceArrows}
            playing={!liveMode && playing}
            speed={speed}
            loop={loop}
            durationS={result?.duration_s ?? durationS}
            onFrameChange={(idx) => setFrameIdx(idx)}
            onPlaybackEnd={() => setPlaying(false)}
            liveMode={liveMode}
            liveLatestFrameRef={liveLatestFrameRef}
            windMps={[windX, windY, 0]}
            airDensity={airDensity}
            dragCoeff={dragCoeff}
            liftCoeff={liftCoeff}
            showWindTunnel={showWindTunnel}
            showCutPlot={showCutPlot}
            cutPlane={cutPlane}
            cfdField={aeroReport?.cfd_field ?? null}
            cfdMode={cfdMode}
            actuators={result?.actuators ?? []}
            onSendBodyForceToFem={onSendForceToFem}
          />

          {/* Live Interactive MuJoCo HUD (WASD + Push Perturbation) */}
          {liveMode && (
            <div
              style={{
                position: "absolute",
                top: 10,
                left: 10,
                right: 10,
                zIndex: 20,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "7px 10px",
                borderRadius: 8,
                background: "rgba(9, 14, 24, 0.92)",
                border: "1px solid rgba(34, 197, 94, 0.55)",
                backdropFilter: "blur(8px)",
                fontSize: 10.5,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span className="badge badge-ok" style={{ fontFamily: "monospace" }}>
                  {liveConnected ? "LIVE MUJOCO 25Hz" : "ĐANG KẾT NỐI..."}
                </span>
                <b style={{ color: "#e2e8f0" }}>{liveRobotName || sourceMode}</b>
                {liveStats && (
                  <span style={{ color: "#94a3b8", fontFamily: "monospace" }}>
                    t={liveStats.t_s.toFixed(2)}s | {liveStats.voltage_v.toFixed(2)}V |{" "}
                    {liveStats.peak_torque_nm.toFixed(2)} N.m | nghiêng {liveStats.max_tilt_deg.toFixed(1)}°
                    {liveStats.peak_impact_force_n ? ` | sốc ${liveStats.peak_impact_force_n.toFixed(0)}N` : ""}
                    {liveStats.push_active ? " | [PUSH]" : ""}
                  </span>
                )}
                {liveStats?.damage_level && (
                  <span className={`badge ${(DAMAGE_LABEL_VI[liveStats.damage_level] ?? DAMAGE_LABEL_VI.SAFE).cls}`}>
                    {(DAMAGE_LABEL_VI[liveStats.damage_level] ?? DAMAGE_LABEL_VI.SAFE).label}
                  </span>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                {["W", "A", "S", "D"].map((k) => {
                  const active = Boolean(activeKeys[k.toLowerCase()]);
                  return (
                    <span
                      key={k}
                      style={{
                        padding: "2px 6px",
                        borderRadius: 4,
                        fontFamily: "monospace",
                        fontWeight: 700,
                        border: active ? "1px solid #38bdf8" : "1px solid #334155",
                        background: active ? "rgba(56, 189, 248, 0.25)" : "#0f172a",
                        color: active ? "#e0f2fe" : "#94a3b8",
                      }}
                    >
                      {k}
                    </span>
                  );
                })}
                <span className="tool-divider" />
                <button className="btn" style={{ padding: "2px 7px", fontSize: 10 }} onClick={() => sendLiveCmd({ cmd: "push", fx: 15, fy: 0, fz: 0, duration_s: 0.16 })}>
                  Đẩy +X
                </button>
                <button className="btn" style={{ padding: "2px 7px", fontSize: 10 }} onClick={() => sendLiveCmd({ cmd: "push", fx: -15, fy: 0, fz: 0, duration_s: 0.16 })}>
                  Đẩy -X
                </button>
                <button className="btn" style={{ padding: "2px 7px", fontSize: 10 }} onClick={() => sendLiveCmd({ cmd: "push", fx: 0, fy: 12, fz: 0, duration_s: 0.16 })}>
                  Đẩy +Y
                </button>
                <button
                  className="btn"
                  style={{ padding: "2px 7px", fontSize: 10, borderColor: "#f59e0b", color: "#fde68a" }}
                  onClick={() => sendLiveCmd({ cmd: "push", fx: 30, fy: 12, fz: 0, duration_s: 0.18 })}
                >
                  Xô mạnh (30N)
                </button>
                <button
                  className="btn"
                  style={{ padding: "2px 7px", fontSize: 10, borderColor: "#ef4444", color: "#fecaca" }}
                  onClick={() => sendLiveCmd({ cmd: "drop_now", mass_kg: 1.5, height_mm: 650 })}
                >
                  Thả bi 1.5kg trên đầu
                </button>
                <span className="tool-divider" />
                <button
                  className="btn"
                  style={{ padding: "2px 7px", fontSize: 10 }}
                  onClick={() => sendLiveCmd({ cmd: livePaused ? "resume" : "pause" })}
                >
                  {livePaused ? <Play size={10} /> : <Pause size={10} />} {livePaused ? "Tiếp" : "Tạm dừng"}
                </button>
                <button className="btn" style={{ padding: "2px 7px", fontSize: 10 }} onClick={() => sendLiveCmd({ cmd: "reset" })}>
                  Đặt lại
                </button>
                <button
                  className="btn"
                  style={{ padding: "2px 7px", fontSize: 10, borderColor: "#ef4444", color: "#fecaca" }}
                  onClick={stopLiveSim}
                >
                  <Square size={10} /> Dừng Live
                </button>
              </div>
            </div>
          )}

          {/* Top-Left Robot Identity & Live State HUD */}
          {!liveMode && result && (
            <div
              style={{
                position: "absolute",
                top: 10,
                left: 10,
                padding: "7px 11px",
                borderRadius: 7,
                background: "rgba(11, 17, 29, 0.88)",
                border: "1px solid #2b3648",
                backdropFilter: "blur(8px)",
                display: "flex",
                flexDirection: "column",
                gap: 3,
                fontSize: 11,
                color: "#e2e8f0",
                pointerEvents: "none",
                maxWidth: 320,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span style={{ fontSize: 10, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 0.4 }}>
                  Đang mô phỏng:
                </span>
                <b style={{ color: "#7dd3fc" }}>
                  {result.sim_summary?.robot_name ??
                    BUILTIN_TEMPLATES.find((t) => t.id === lastSimulatedSource)?.label ??
                    "Robot"}
                </b>
              </div>
              <div style={{ fontSize: 10.5, color: "#94a3b8" }}>
                {CTRL_LABEL_VI[result.controller] ?? result.controller} •{" "}
                {result.sim_summary?.part_count ?? result.body_catalog?.length ?? 0} bộ phận
              </div>
              <div style={{ marginTop: 2 }}>
                <span
                  className={`badge ${
                    running
                      ? "badge-warn"
                      : playing
                        ? "badge-ok"
                        : frameIdx > 0
                          ? "badge-warn"
                          : ""
                  }`}
                  style={
                    !running && !playing && frameIdx === 0
                      ? { background: "rgba(100,116,139,0.22)", color: "#cbd5e1", border: "1px solid rgba(100,116,139,0.4)" }
                      : undefined
                  }
                >
                  {running
                    ? "ĐANG TÍNH MUJOCO..."
                    : playing
                      ? `ĐANG PHÁT (${speed}x)`
                      : frameIdx > 0
                        ? `TẠM DỪNG (${currentTimeS.toFixed(2)}s)`
                        : "ĐÃ DỪNG (t = 0.00s)"}
                </span>
              </div>
            </div>
          )}
          {!liveMode && !result && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                pointerEvents: "none",
              }}
            >
              <div
                style={{
                  background: "rgba(15, 23, 42, 0.88)",
                  border: "1px solid #334155",
                  borderRadius: 10,
                  padding: "16px 22px",
                  textAlign: "center",
                  color: "#cbd5e1",
                  maxWidth: 420,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13.5, color: "#7dd3fc", marginBottom: 6 }}>
                  Mô phỏng Động lực học 4-Block (MuJoCo)
                </div>
                <div style={{ fontSize: 12, lineHeight: 1.5 }}>
                  Chỉnh thông số Khối lượng, Động cơ, Cảm biến và Điều khiển bên trái, sau đó bấm <b>Chạy mô phỏng MuJoCo</b> để xem robot chuyển động trực tiếp trong không gian 3D.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Playback Controls */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "7px 12px",
            background: "#11161f",
            borderTop: "1px solid #222a36",
            fontSize: 11,
          }}
        >
          <button
            className="btn btn-primary"
            style={{ padding: "4px 10px" }}
            disabled={totalFrames < 2}
            onClick={() => {
              if (frameIdx >= totalFrames - 1) setFrameIdx(0);
              setPlaying((v) => !v);
            }}
            title="Phát / Tạm dừng (Phím Space)"
          >
            {playing ? <Pause size={12} /> : <Play size={12} />} {playing ? "Tạm dừng" : "Phát"}
          </button>
          <button
            className="btn"
            style={{
              padding: "4px 9px",
              borderColor: playing ? "#f59e0b" : "#334155",
              color: playing ? "#fde68a" : undefined,
            }}
            disabled={totalFrames < 2}
            onClick={handleStopPlayback}
            title="Dừng và đưa robot về t = 0.00s"
          >
            <Square size={11} /> Dừng
          </button>
          <span style={{ color: "#94a3b8", minWidth: 74, fontVariantNumeric: "tabular-nums" }}>
            {currentTimeS.toFixed(2)} / {(result?.duration_s ?? 0).toFixed(2)} s
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, totalFrames - 1)}
            value={Math.min(frameIdx, Math.max(0, totalFrames - 1))}
            disabled={totalFrames < 2}
            onChange={(e) => {
              setPlaying(false);
              setFrameIdx(Number(e.target.value));
            }}
            style={{ flex: 1 }}
          />
          <select
            className="select"
            style={{ width: 68, padding: "3px 4px", fontSize: 11 }}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            <option value={0.25}>0.25x</option>
            <option value={0.5}>0.5x</option>
            <option value={1}>1x</option>
            <option value={2}>2x</option>
          </select>
          <label className="check-row" style={{ fontSize: 11, whiteSpace: "nowrap" }}>
            <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
            Lặp
          </label>
          <label className="check-row" style={{ fontSize: 11, whiteSpace: "nowrap" }}>
            <input type="checkbox" checked={followRobot} onChange={(e) => setFollowRobot(e.target.checked)} />
            <Video size={11} /> Bám
          </label>
          <label className="check-row" style={{ fontSize: 11, whiteSpace: "nowrap" }}>
            <input type="checkbox" checked={showPaths} onChange={(e) => setShowPaths(e.target.checked)} />
            Quỹ đạo
          </label>
          <label className="check-row" style={{ fontSize: 11, whiteSpace: "nowrap" }}>
            <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} />
            <Tag size={11} /> Nhãn 3D
          </label>
          <label className="check-row" style={{ fontSize: 11, whiteSpace: "nowrap", color: showForceMap ? "#fca5a5" : undefined }}>
            <input type="checkbox" checked={showForceMap} onChange={(e) => setShowForceMap(e.target.checked)} />
            Nhiệt lực
          </label>
          <label className="check-row" style={{ fontSize: 11, whiteSpace: "nowrap", color: showForceArrows ? "#fde047" : undefined }}>
            <input type="checkbox" checked={showForceArrows} onChange={(e) => setShowForceArrows(e.target.checked)} />
            Vector 3D
          </label>
        </div>

        {/* Advisories strip */}
        {result?.sim_summary?.advisories && result.sim_summary.advisories.length > 0 && (
          <div
            style={{
              padding: "6px 12px",
              background: "#0d131d",
              borderTop: "1px solid #1e293b",
              fontSize: 11,
              display: "flex",
              flexWrap: "wrap",
              gap: 10,
              color: "#cbd5e1",
            }}
          >
            {result.sim_summary.advisories.map((adv, idx) => {
              const isWarn = adv.includes("Cảnh báo") || adv.includes("Nguy cơ") || adv.includes("Lực va đập");
              return (
                <span key={idx} style={{ display: "inline-flex", alignItems: "center", gap: 5, color: isWarn ? "#fde047" : "#86efac" }}>
                  {isWarn ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}
                  {adv}
                </span>
              );
            })}
          </div>
        )}
      </main>

      {/* RIGHT PANEL: Charts / Actuators & Battery / Sensors & BOM */}
      <aside
        className="sidebar"
        style={{ width: 348, borderRight: "none", borderLeft: "1px solid #222a36", gap: 8 }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
          <button className={`btn ${rightTab === "charts" ? "btn-primary" : ""}`} onClick={() => setRightTab("charts")}>
            Biểu đồ
          </button>
          <button className={`btn ${rightTab === "actuators" ? "btn-primary" : ""}`} onClick={() => setRightTab("actuators")}>
            Động cơ & Pin
          </button>
          <button className={`btn ${rightTab === "sensors_bom" ? "btn-primary" : ""}`} onClick={() => setRightTab("sensors_bom")}>
            Cảm biến & BOM
          </button>
        </div>

        {!result ? (
          <div className="section-card" style={{ color: "#94a3b8", fontSize: 11.5 }}>
            Kết quả biểu đồ Torque, sụt áp pin, tải động cơ và sai số cảm biến sẽ hiển thị tại đây sau khi chạy mô phỏng.
          </div>
        ) : rightTab === "charts" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {result.impact_assessment && (() => {
              const ia = result.impact_assessment;
              const badge = DAMAGE_LABEL_VI[ia.damage_level] ?? DAMAGE_LABEL_VI.SAFE;
              return (
                <div
                  className="section-card"
                  style={{
                    gap: 6,
                    borderColor:
                      ia.damage_level === "FRACTURE_DESTROYED"
                        ? "rgba(239,68,68,0.65)"
                        : ia.damage_level === "SAFE"
                        ? "rgba(34,197,94,0.4)"
                        : "rgba(245,158,11,0.55)",
                  }}
                >
                  <div className="section-header">
                    <div className="section-title" style={{ fontSize: 11 }}>
                      <AlertTriangle size={12} /> Đánh giá Va đập & Phá hủy
                    </div>
                    <span className={`badge ${badge.cls}`}>{badge.label}</span>
                  </div>
                  <div className="spec-grid">
                    <div className="spec-chip">
                      <div className="spec-k">Lực va đập đỉnh</div>
                      <div className="spec-v">{ia.peak_impact_force_n.toFixed(1)} N</div>
                    </div>
                    <div className="spec-chip">
                      <div className="spec-k">Gia tốc sốc</div>
                      <div className="spec-v">{ia.peak_accel_g.toFixed(1)} g</div>
                    </div>
                    <div className="spec-chip">
                      <div className="spec-k">Năng lượng</div>
                      <div className="spec-v">{ia.impact_energy_j.toFixed(2)} J</div>
                    </div>
                    <div className="spec-chip">
                      <div className="spec-k">Ứng suất ước tính</div>
                      <div className="spec-v">{ia.estimated_impact_stress_mpa.toFixed(1)} MPa</div>
                    </div>
                    <div className="spec-chip">
                      <div className="spec-k">SF XY ({ia.yield_xy_mpa} MPa)</div>
                      <div className="spec-v" style={{ color: ia.safety_factor_xy < 1 ? "#fca5a5" : "#86efac" }}>
                        {ia.safety_factor_xy.toFixed(2)}x
                      </div>
                    </div>
                    <div className="spec-chip">
                      <div className="spec-k">SF Z (Tách lớp)</div>
                      <div className="spec-v" style={{ color: ia.safety_factor_z < 1 ? "#fde047" : "#86efac" }}>
                        {ia.safety_factor_z.toFixed(2)}x
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: 10.5, color: "#cbd5e1", lineHeight: 1.4 }}>{ia.verdict_vi}</div>
                  {ia.damaged_parts.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 9.5 }}>
                      {ia.damaged_parts.slice(0, 4).map((dp) => (
                        <div key={dp.body_id} style={{ display: "flex", justifyContent: "space-between", color: "#94a3b8" }}>
                          <span>{dp.name}</span>
                          <span>
                            {dp.peak_force_n.toFixed(0)}N • {dp.estimated_stress_mpa.toFixed(1)}MPa • <b>{dp.status}</b>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {onSendForceToFem && ia.peak_impact_force_n > 1 && (
                    <button
                      className="btn"
                      style={{ width: "100%", justifyContent: "center", fontSize: 10.5, borderColor: "#f59e0b", color: "#fde68a" }}
                      onClick={() => onSendForceToFem(Math.round(ia.peak_impact_force_n))}
                    >
                      <Wrench size={11} /> Chuyển lực {Math.round(ia.peak_impact_force_n)} N sang FEM 3D Tab 2
                    </button>
                  )}
                </div>
              );
            })()}
            <TelemetryCharts
              data={result.time_series}
              cutoffVoltage={result.battery.cutoff_voltage_v}
              sensorData={result.sensor_telemetry}
              currentTimeS={currentTimeS}
            />
            {result.joint_tracking && result.joint_tracking.length >= 2 && (() => {
              const jointNames = Object.keys(result.joint_tracking[0]?.joints ?? {});
              const activeJoint = trackedJoint && jointNames.includes(trackedJoint) ? trackedJoint : (jointNames[0] ?? "");
              if (!activeJoint) return null;
              return (
                <div className="section-card" style={{ gap: 6 }}>
                  <div className="section-header">
                    <div className="section-title" style={{ fontSize: 11 }}>
                      Theo dõi khớp (q_actual vs q_target)
                    </div>
                    <select
                      className="select"
                      style={{ maxWidth: 150, padding: "2px 6px", fontSize: 10.5 }}
                      value={activeJoint}
                      onChange={(e) => setTrackedJoint(e.target.value)}
                    >
                      {jointNames.map((jn) => (
                        <option key={jn} value={jn}>
                          {jn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <JointTrackingPlot
                    tracking={result.joint_tracking}
                    jointName={activeJoint}
                    currentTimeS={currentTimeS}
                  />
                </div>
              );
            })()}
          </div>
        ) : rightTab === "actuators" ? (
          <>
            <div className="section-card">
              <div className="section-title">
                <Battery size={12} /> Đánh giá Nguồn Pin ({result.battery.battery_id})
              </div>
              <div className="spec-grid">
                <div className="spec-chip">
                  <div className="spec-k">Áp danh định</div>
                  <div className="spec-v">{result.battery.nominal_voltage_v.toFixed(2)} V</div>
                </div>
                <div className="spec-chip">
                  <div className="spec-k">Áp thấp nhất</div>
                  <div className="spec-v" style={{ color: result.battery.brownout_risk ? "#fca5a5" : "#86efac" }}>
                    {result.battery.min_voltage_v.toFixed(2)} V
                  </div>
                </div>
                <div className="spec-chip">
                  <div className="spec-k">Dòng TB / Đỉnh</div>
                  <div className="spec-v">
                    {result.battery.avg_current_a.toFixed(2)} / {result.battery.peak_current_a.toFixed(2)} A
                  </div>
                </div>
                <div className="spec-chip">
                  <div className="spec-k">Công suất Đỉnh</div>
                  <div className="spec-v">{result.battery.peak_power_w.toFixed(1)} W</div>
                </div>
              </div>
              <span className={`badge ${result.battery.brownout_risk ? "badge-err" : "badge-ok"}`}>
                {result.battery.brownout_risk
                  ? `CẢNH BÁO BROWNOUT (Ngưỡng cắt ${result.battery.cutoff_voltage_v.toFixed(1)}V)`
                  : `ĐIỆN ÁP AN TOÀN (Sụt tối đa ${result.battery.voltage_sag_v.toFixed(2)}V)`}
              </span>
            </div>

            <div className="section-card">
              <div className="section-title">
                <Gauge size={12} /> Tải trọng từng Khớp / Động cơ ({result.actuators.length})
              </div>
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>Khớp</th>
                    <th>Peak</th>
                    <th>% Tải</th>
                    <th>RPM</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {result.actuators.map((a) => (
                    <tr key={a.joint_name}>
                      <td title={a.hardware_name}>{a.joint_name}</td>
                      <td>{a.peak_torque_nm.toFixed(3)}</td>
                      <td>{a.utilization_pct.toFixed(0)}%</td>
                      <td>{a.peak_rpm.toFixed(0)}</td>
                      <td>
                        <span
                          className={`badge ${
                            a.status === "OVERLOAD"
                              ? "badge-err"
                              : a.status === "MARGINAL"
                                ? "badge-warn"
                                : "badge-ok"
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="section-card" style={{ gap: 6 }}>
              <div className="section-header">
                <div className="section-title">
                  <Activity size={12} /> Kiểm thử Bền vững (Domain Sweep)
                </div>
                {sweepResult && (
                  <span
                    className={`badge ${
                      sweepResult.verdict === "ROBUST"
                        ? "badge-ok"
                        : sweepResult.verdict === "MARGINAL"
                        ? "badge-warn"
                        : "badge-err"
                    }`}
                  >
                    {sweepResult.pass_rate_pct}% ({sweepResult.verdict})
                  </span>
                )}
              </div>
              <button
                className="btn btn-primary"
                style={{ fontSize: 10.5 }}
                disabled={sweepBusy}
                onClick={runDomainSweep}
              >
                <Play size={11} /> {sweepBusy ? "Đang chạy 5 kịch bản nhiễu..." : "Chạy Domain Randomization (5 kịch bản)"}
              </button>
              {sweepResult && (
                <table className="mini-table" style={{ fontSize: 10 }}>
                  <thead>
                    <tr>
                      <th>Kịch bản</th>
                      <th>Nghiêng</th>
                      <th>Quãng</th>
                      <th>KQ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sweepResult.scenarios.map((sc) => (
                      <tr key={sc.id}>
                        <td>{sc.label}</td>
                        <td>{sc.max_tilt_deg.toFixed(1)}°</td>
                        <td>{sc.displacement_m.toFixed(2)}m</td>
                        <td>
                          <span className={`badge ${sc.passed ? "badge-ok" : "badge-err"}`}>
                            {sc.passed ? "ĐẠT" : "LỖI"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        ) : (
          <>
            <OdometryComparePlot sensorData={result.sensor_telemetry ?? []} />

            <div className="section-card">
              <div className="section-title">Chỉ số Cảm biến & Ổn định</div>
              <div className="spec-grid">
                <div className="spec-chip">
                  <div className="spec-k">Lệch Odometry cuối</div>
                  <div className="spec-v">{(result.sim_summary?.odom_drift_mm ?? 0).toFixed(1)} mm</div>
                </div>
                <div className="spec-chip">
                  <div className="spec-k">Góc nghiêng tối đa</div>
                  <div className="spec-v">{(result.sim_summary?.max_tilt_deg ?? 0).toFixed(1)} deg</div>
                </div>
                <div className="spec-chip">
                  <div className="spec-k">Vận tốc TB</div>
                  <div className="spec-v">{(result.sim_summary?.avg_speed_mps ?? 0).toFixed(2)} m/s</div>
                </div>
                <div className="spec-chip">
                  <div className="spec-k">Lực va đập đỉnh</div>
                  <div className="spec-v">{result.peak_shock_force_n.toFixed(1)} N</div>
                </div>
              </div>
              <div className="btn-row" style={{ marginTop: 6 }}>
                <button className="btn" style={{ flex: 1, fontSize: 10.5 }} onClick={handleExportTelemetryCsv}>
                  <Download size={11} /> Xuất CSV Telemetry
                </button>
                {onSendForceToFem && (
                  <button
                    className="btn btn-primary"
                    style={{ flex: 1.1, fontSize: 10.5 }}
                    onClick={() => onSendForceToFem(Math.max(10, Math.round(result.peak_shock_force_n || 25)))}
                  >
                    <Scale size={11} /> Gửi lực sang FEM
                  </button>
                )}
              </div>
            </div>

            <div className="section-card">
              <div className="section-header">
                <div className="section-title">BOM Linh kiện dự toán</div>
                <span className="num-val" style={{ color: "#7dd3fc" }}>
                  ${result.bom.total_estimated_usd.toFixed(2)}
                </span>
              </div>
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>Linh kiện</th>
                    <th>SL</th>
                    <th>Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {result.bom.items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td>{item.qty}</td>
                      <td>${item.subtotal_usd.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="section-card">
              <button className="btn" onClick={() => setShowMjcf((v) => !v)}>
                {showMjcf ? "Ẩn MJCF XML" : "Xem mã MJCF XML"}
              </button>
              {showMjcf && (
                <textarea
                  readOnly
                  value={result.mjcf_xml}
                  rows={10}
                  style={{
                    width: "100%",
                    fontSize: 10,
                    fontFamily: "monospace",
                    background: "#080d14",
                    color: "#94a3b8",
                    border: "1px solid #1e293b",
                    borderRadius: 5,
                    padding: 6,
                  }}
                />
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
