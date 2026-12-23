import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Camera,
  Code2,
  Crosshair,
  Download,
  Eye,
  Flag,
  MousePointer2,
  Pause,
  Play,
  Plus,
  Radar,
  RefreshCw,
  Terminal,
  Trash2,
  Upload,
} from "lucide-react";
import type { AssemblySceneItem, SlamRunResult } from "../types/robocad";
import { API_BASE, saveExportBlob } from "../utils/desktopBridge";
import {
  applyWorldSnapshot,
  createLiveGazeboState,
  exportWorldSnapshot,
  GAZEBO_WORLDS,
  rebuildWorldCostmap,
  setFleetCount,
  stepLiveGazebo,
  type LiveSimConfig,
  type LiveSimState,
  type ObstacleKind,
  type WorldSnapshot,
  computeAStarPath,
} from "../utils/liveGazeboEngine";
import {
  GazeboWorld3D,
  type CameraMode,
  type InteractionTool,
  type RvizDisplaysConfig,
  type SlamEvalReplayData,
} from "./GazeboWorld3D";

interface SlamPolicyItem {
  id: string;
  name: string;
  filename: string;
  format: "onnx" | "npz" | "json" | "py";
  obs_dim: number | null;
  act_dim: number | null;
  runtime_backend: string;
  builtin?: boolean;
  description?: string;
}

interface SlamEvalMetrics {
  goal_reached: boolean;
  final_dist_m: number;
  progress_pct: number;
  time_to_goal_s: number | null;
  path_length_m: number;
  collision_count: number;
  min_clearance_m: number;
  avg_speed_mps: number;
  avg_inference_ms: number;
  score_0_100: number;
  verdict: "PASS" | "WARN" | "FAIL";
}

interface SlamEvalResponse {
  policy_id: string;
  policy_name: string;
  format: string;
  runtime_backend: string;
  raycast_backend?: string;
  frames: Array<{ t: number; x: number; y: number; yaw: number; v: number; w: number; min_clearance_m: number }>;
  metrics: SlamEvalMetrics;
}

interface SlamBenchmarkRow extends SlamEvalMetrics {
  policy_id: string;
  policy_name: string;
  format: string;
  runtime_backend: string;
  error?: string;
}

const DEFAULT_CUSTOM_PY_TEMPLATE = `"""Thuat toan dieu huong tuy chinh (Sandbox an toan: chi math & np)."""
import math

def compute_cmd(scan_ranges, scan_angles, pose, goal, vel, dt):
    x, y, yaw = pose
    gx, gy = goal
    dx, dy = gx - x, gy - y
    dist = math.hypot(dx, dy)
    if dist < 0.35:
        return 0.0, 0.0
    bearing = math.atan2(math.sin(math.atan2(dy, dx) - yaw), math.cos(math.atan2(dy, dx) - yaw))
    front = [r for r, a in zip(scan_ranges, scan_angles) if abs(math.atan2(math.sin(a), math.cos(a))) < 0.65]
    left = [r for r, a in zip(scan_ranges, scan_angles) if 0.5 <= math.atan2(math.sin(a), math.cos(a)) < 1.8]
    right = [r for r, a in zip(scan_ranges, scan_angles) if -1.8 < math.atan2(math.sin(a), math.cos(a)) <= -0.5]
    f_min = min(front) if front else 6.0
    if f_min < 0.78:
        turn = 1.55 if (min(left) if left else 6.0) >= (min(right) if right else 6.0) else -1.55
        return 0.08, turn
    return 0.82 * min(1.0, dist / 0.8), max(-1.8, min(1.8, bearing * 2.0))
`;

interface TabSlamWorkspaceProps {
  assemblyItems: AssemblySceneItem[];
  initialResult?: SlamRunResult | null;
  onResultChange?: (res: SlamRunResult) => void;
  worldSnapshot?: WorldSnapshot | null;
  onWorldSnapshotChange?: (snap: WorldSnapshot) => void;
  onStatus: (msg: string) => void;
}

type TopicName = "/scan" | "/odom" | "/tf" | "/cmd_vel" | "/plan";
type SpawnKind = ObstacleKind | "person";

export function TabSlamWorkspace({
  assemblyItems,
  worldSnapshot = null,
  onWorldSnapshotChange,
  onStatus,
}: TabSlamWorkspaceProps) {
  const [presetId, setPresetId] = useState<string>(worldSnapshot?.presetId || "warehouse_logistics");
  const simRef = useRef<LiveSimState>(
    (() => {
      const st = createLiveGazeboState(worldSnapshot?.presetId || "warehouse_logistics");
      if (worldSnapshot) applyWorldSnapshot(st, worldSnapshot);
      return st;
    })()
  );
  const [tickVersion, setTickVersion] = useState<number>(0);

  const syncWorldSnapshot = useCallback(() => {
    onWorldSnapshotChange?.(exportWorldSnapshot(simRef.current));
  }, [onWorldSnapshotChange]);

  useEffect(() => {
    return () => {
      onWorldSnapshotChange?.(exportWorldSnapshot(simRef.current));
    };
  }, [onWorldSnapshotChange]);
  const [playing, setPlaying] = useState<boolean>(true);
  const [tool, setTool] = useState<InteractionTool>("nav_goal");
  const [cameraMode, setCameraMode] = useState<CameraMode>("orbit");
  const [spawnKind, setSpawnKind] = useState<SpawnKind>("crate");
  const [topicTab, setTopicTab] = useState<TopicName>("/scan");
  const [exporting, setExporting] = useState<boolean>(false);

  // SLAM Policy (.onnx / .npz / .json) & Custom Algorithm (.py) Verification Lab
  const [slamPolicies, setSlamPolicies] = useState<SlamPolicyItem[]>([]);
  const [selectedSlamPolicyId, setSelectedSlamPolicyId] = useState<string>("nav_lidar_ppo");
  const [evalBusy, setEvalBusy] = useState<boolean>(false);
  const [evalResult, setEvalResult] = useState<SlamEvalResponse | null>(null);
  const [evalFrameIdx, setEvalFrameIdx] = useState<number>(0);
  const [benchBusy, setBenchBusy] = useState<boolean>(false);
  const [benchRows, setBenchRows] = useState<SlamBenchmarkRow[] | null>(null);
  const [showPyEditor, setShowPyEditor] = useState<boolean>(false);
  const [pyName, setPyName] = useState<string>("my_custom_nav");
  const [pyCode, setPyCode] = useState<string>(DEFAULT_CUSTOM_PY_TEMPLATE);
  const policyFileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshSlamPolicies = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/slam/policies`);
      if (!res.ok) return;
      const d = await res.json();
      const list = (d.policies ?? []) as SlamPolicyItem[];
      setSlamPolicies(list);
      if (list.length > 0 && !list.some((p) => p.id === selectedSlamPolicyId)) {
        setSelectedSlamPolicyId(list[0].id);
      }
    } catch {
      // ignore offline
    }
  }, [selectedSlamPolicyId]);

  useEffect(() => {
    void refreshSlamPolicies();
  }, [refreshSlamPolicies]);

  // Animate purple replay marker along evaluated policy trajectory
  useEffect(() => {
    if (!evalResult || evalResult.frames.length < 2) return;
    setEvalFrameIdx(0);
    const id = window.setInterval(() => {
      setEvalFrameIdx((prev) => (prev + 1) % evalResult.frames.length);
    }, 90);
    return () => window.clearInterval(id);
  }, [evalResult]);

  const evalReplay: SlamEvalReplayData | null = useMemo(() => {
    if (!evalResult || evalResult.frames.length < 2) return null;
    const f = evalResult.frames[Math.min(evalFrameIdx, evalResult.frames.length - 1)];
    return {
      policyName: evalResult.policy_name,
      path: evalResult.frames.map((fr) => [fr.x, fr.y] as [number, number]),
      activePose: f ? [f.x, f.y, f.yaw] : null,
    };
  }, [evalResult, evalFrameIdx]);

  const handleUploadSlamPolicy = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const b64 = window.btoa(bin);
      const res = await fetch(`${API_BASE}/api/slam/policies/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, content_base64: b64, name: file.name.replace(/\.[^.]+$/, "") }),
      });
      if (!res.ok) throw new Error(await res.text());
      const d = await res.json();
      await refreshSlamPolicies();
      setSelectedSlamPolicyId(d.policy.id);
      onStatus(`[SUCCESS] Đã nạp SLAM policy '${d.policy.name}' (${String(d.policy.format).toUpperCase()})`);
    } catch (err) {
      onStatus(`[ERROR] Lỗi nạp SLAM policy: ${String(err)}`);
    } finally {
      e.target.value = "";
    }
  };

  const handleSaveAndEvalPy = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/slam/policies/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: `${pyName.trim() || "my_custom_nav"}.py`,
          code_text: pyCode,
          name: pyName.trim() || "my_custom_nav",
          description: "Thuật toán Python tự viết trực tiếp trên Tab 7.",
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const d = await res.json();
      await refreshSlamPolicies();
      setSelectedSlamPolicyId(d.policy.id);
      setShowPyEditor(false);
      onStatus(`[SUCCESS] Đã lưu thuật toán '${d.policy.name}.py' — Đang chạy kiểm nghiệm.`);
      await runEvaluateSlamPolicy(d.policy.id);
    } catch (err) {
      onStatus(`[ERROR] Lỗi biên dịch thuật toán .py: ${String(err)}`);
    }
  };

  const runEvaluateSlamPolicy = async (pidOverride?: string) => {
    const pid = pidOverride || selectedSlamPolicyId;
    if (!pid) return;
    const st = simRef.current;
    const targetGoal = st.goal ?? [st.widthM - 1.4, st.heightM - 1.4];
    setEvalBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/slam/evaluate-policy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          policy_id: pid,
          width_m: st.widthM,
          height_m: st.heightM,
          obstacles: st.obstacles.map((o) => ({ id: o.id, label: o.label, x: o.x, y: o.y, w: o.w, h: o.h })),
          start_pose: [st.truePose[0], st.truePose[1], st.truePose[2]],
          goal: targetGoal,
          max_speed_mps: cfg.maxSpeedMps,
          max_range_m: cfg.maxRangeM,
          max_time_s: 30.0,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as SlamEvalResponse;
      setEvalResult(data);
      onStatus(
        `[SUCCESS] Kiểm nghiệm '${data.policy_name}' (${data.runtime_backend}): ${data.metrics.verdict} | Score ${data.metrics.score_0_100}/100 | Va chạm: ${data.metrics.collision_count}`
      );
    } catch (err) {
      onStatus(`[ERROR] Lỗi kiểm nghiệm SLAM policy: ${String(err)}`);
    } finally {
      setEvalBusy(false);
    }
  };

  const runBenchmarkSlam = async () => {
    const st = simRef.current;
    const targetGoal = st.goal ?? [st.widthM - 1.4, st.heightM - 1.4];
    setBenchBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/slam/benchmark`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          width_m: st.widthM,
          height_m: st.heightM,
          obstacles: st.obstacles.map((o) => ({ id: o.id, label: o.label, x: o.x, y: o.y, w: o.w, h: o.h })),
          start_pose: [st.truePose[0], st.truePose[1], st.truePose[2]],
          goal: targetGoal,
          max_speed_mps: cfg.maxSpeedMps,
          max_range_m: cfg.maxRangeM,
          max_time_s: 28.0,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setBenchRows((data.rankings ?? []) as SlamBenchmarkRow[]);
      onStatus(`[SUCCESS] Benchmark xong ${data.count} policy/thuật toán — Dẫn đầu: ${data.winner ?? "—"}`);
    } catch (err) {
      onStatus(`[ERROR] Lỗi Benchmark SLAM: ${String(err)}`);
    } finally {
      setBenchBusy(false);
    }
  };

  const [displays, setDisplays] = useState<RvizDisplaysConfig>({
    map: true,
    costmap: true,
    laserScan: true,
    laserFan: false,
    depthCloud: true,
    tf: true,
    globalPlan: true,
    localPlan: true,
    trails: true,
    actors: true,
    depthCone: false,
  });

  const [cfg, setCfg] = useState<LiveSimConfig>({
    maxSpeedMps: 0.9,
    maxRangeM: 6.5,
    lidarNoiseStd: 0.015,
    odomSlip: 0.04,
    enableDwa: true,
    showCostmapInTexture: true,
  });

  const cfgRef = useRef(cfg);
  useEffect(() => {
    cfgRef.current = { ...cfg, showCostmapInTexture: displays.costmap };
  }, [cfg, displays.costmap]);

  // Live WASD / Arrow Key Teleoperation
  const keysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        keysRef.current.add(k);
      } else if (k === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    const onUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, []);

  // Real-time simulation loop (60 Hz step, ~18 Hz HUD/texture sync for smooth performance)
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.005, (now - lastTs) / 1000));
      lastTs = now;

      let tv = 0;
      let tw = 0;
      const ks = keysRef.current;
      if (ks.has("w") || ks.has("arrowup")) tv += 1;
      if (ks.has("s") || ks.has("arrowdown")) tv -= 0.7;
      if (ks.has("a") || ks.has("arrowleft")) tw += 1;
      if (ks.has("d") || ks.has("arrowright")) tw -= 1;

      stepLiveGazebo(simRef.current, dt, cfgRef.current, tv !== 0 || tw !== 0 ? { v: tv, w: tw } : null);

      if (now - lastUiSync >= 55) {
        lastUiSync = now;
        setTickVersion((v) => v + 1);
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [playing]);

  const loadWorld = useCallback(
    (pid: string) => {
      setPresetId(pid);
      simRef.current = createLiveGazeboState(pid);
      setTickVersion((v) => v + 1);
      onStatus(`[INFO] Đã nạp môi trường Gazebo '${pid}' — Click sàn để gửi 2D Nav Goal hoặc nhấn WASD lái tay`);
    },
    [onStatus]
  );

  const handleFloorClick = useCallback(
    (x: number, y: number) => {
      const st = simRef.current;
      if (tool === "nav_goal") {
        st.goal = [Number(x.toFixed(2)), Number(y.toFixed(2))];
        st.goalReached = false;
        st.globalPath = computeAStarPath(st, [st.truePose[0], st.truePose[1]], st.goal);
        st.btState = "FOLLOWING";
        setTickVersion((v) => v + 1);
        syncWorldSnapshot();
        onStatus(`[INFO] 2D Nav Goal -> (${st.goal[0]}, ${st.goal[1]}) m | Đường đi A*: ${st.globalPath.length} nút`);
      } else if (tool === "waypoint") {
        const pt: [number, number] = [Number(x.toFixed(2)), Number(y.toFixed(2))];
        st.waypoints.push(pt);
        if (st.waypoints.length === 1) {
          st.activeWaypointIdx = 0;
          st.goal = [...pt];
          st.goalReached = false;
          st.globalPath = computeAStarPath(st, [st.truePose[0], st.truePose[1]], st.goal);
          st.btState = "FOLLOWING";
        }
        setTickVersion((v) => v + 1);
        syncWorldSnapshot();
        onStatus(`[INFO] Đã thêm Waypoint WP${st.waypoints.length} tại (${pt[0]}, ${pt[1]}) m`);
      } else if (tool === "pose_estimate") {
        st.truePose = [x, y, st.truePose[2]];
        st.odomPose = [x, y, st.truePose[2]];
        st.slamPose = [x, y, st.truePose[2]];
        if (st.goal) st.globalPath = computeAStarPath(st, [x, y], st.goal);
        setTickVersion((v) => v + 1);
        onStatus(`[INFO] Đã đặt lại tư thế robot tại (${x.toFixed(2)}, ${y.toFixed(2)}) m`);
      } else if (tool === "spawn") {
        if (spawnKind === "person") {
          st.actors.push({
            id: `act_${Date.now()}`,
            label: "Người mới",
            kind: "person",
            x0: x,
            y0: y,
            x,
            y,
            yaw: 0,
            radiusM: 0.27,
            speedMps: 0.65,
            axis: "x",
            spanM: 1.5,
            phase: 0,
          });
        } else {
          const w = spawnKind === "rack" ? 1.1 : spawnKind === "wall" ? 1.8 : 0.8;
          const h = spawnKind === "rack" ? 2.6 : spawnKind === "wall" ? 0.22 : 0.8;
          const heightM = spawnKind === "rack" ? 2.2 : spawnKind === "wall" ? 1.8 : 0.9;
          st.obstacles.push({
            id: `obs_${Date.now()}`,
            label: `Vật cản ${spawnKind}`,
            kind: spawnKind,
            x: x - w * 0.5,
            y: y - h * 0.5,
            w,
            h,
            heightM,
          });
          rebuildWorldCostmap(st);
        }
        setTickVersion((v) => v + 1);
        syncWorldSnapshot();
        onStatus(`[INFO] Đã thả '${spawnKind}' tại (${x.toFixed(2)}, ${y.toFixed(2)}) m — Đang tính lại bản đồ & đường đi A*`);
      }
    },
    [tool, spawnKind, onStatus, syncWorldSnapshot]
  );

  const exportRos2Nav2Zip = useCallback(async () => {
    const st = simRef.current;
    setExporting(true);
    try {
      const obsPayload = st.obstacles.map((o) => ({ id: o.id, label: o.label, x: o.x, y: o.y, w: o.w, h: o.h }));
      const wpsPayload = st.globalPath.length >= 2 ? st.globalPath : [[st.truePose[0], st.truePose[1]], st.goal ?? [st.widthM - 1, st.heightM - 1]];
      const runRes = await fetch(`${API_BASE}/api/slam/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preset_id: st.presetId,
          width_m: st.widthM,
          height_m: st.heightM,
          obstacles: obsPayload,
          waypoints: wpsPayload,
          num_rays: st.numRays,
          max_range_m: cfg.maxRangeM,
          enable_dwa: cfg.enableDwa,
        }),
      });
      if (!runRes.ok) throw new Error(await runRes.text());
      const slamData = await runRes.json();
      const expRes = await fetch(`${API_BASE}/api/slam/export-map`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: `gazebo_${st.presetId}`, slam_result: slamData }),
      });
      if (!expRes.ok) throw new Error(await expRes.text());
      const expData = await expRes.json();
      const bin = window.atob(expData.zip_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      await saveExportBlob(new Blob([bytes], { type: "application/zip" }), expData.zip_filename || `gazebo_${st.presetId}_ros2_bundle.zip`);
      onStatus(`[SUCCESS] Đã xuất trọn gói ROS2 Nav2 + Gazebo Harmonic SDF + slam_toolbox (${expData.zip_filename})`);
    } catch (err) {
      onStatus(`[ERROR] Lỗi xuất gói ROS2 Nav2: ${String(err)}`);
    } finally {
      setExporting(false);
    }
  }, [cfg.maxRangeM, cfg.enableDwa, onStatus]);

  const s = simRef.current;

  const rosTopicJson = useMemo(() => {
    const t = Number(s.simTimeS.toFixed(2));
    if (topicTab === "/scan") {
      return JSON.stringify({
        header: { stamp_s: t, frame_id: "laser_frame" },
        angle_min: 0.0,
        angle_max: 6.2832,
        range_max: cfg.maxRangeM,
        ranges_sample: Array.from(s.scanRanges.slice(0, 10)).map((v) => Number(v.toFixed(2))),
      }, null, 2);
    }
    if (topicTab === "/odom") {
      return JSON.stringify({
        header: { stamp_s: t, frame_id: "odom" },
        child_frame_id: "base_link",
        pose: { x: Number(s.odomPose[0].toFixed(3)), y: Number(s.odomPose[1].toFixed(3)), yaw: Number(s.odomPose[2].toFixed(3)) },
        twist: { linear_x: Number(s.vel[0].toFixed(3)), angular_z: Number(s.vel[1].toFixed(3)) },
      }, null, 2);
    }
    if (topicTab === "/tf") {
      return JSON.stringify({
        transforms: [
          { parent: "map", child: "odom", error_m: s.ateSlamM },
          { parent: "odom", child: "base_link", x: Number(s.truePose[0].toFixed(2)), y: Number(s.truePose[1].toFixed(2)) },
          { parent: "base_link", child: "laser_frame", z: 0.28 },
          { parent: "base_link", child: "camera_depth_frame", x: 0.205, z: 0.24 },
        ],
      }, null, 2);
    }
    if (topicTab === "/cmd_vel") {
      return JSON.stringify({
        linear: { x: Number(s.vel[0].toFixed(3)), y: 0, z: 0 },
        angular: { x: 0, y: 0, z: Number(s.vel[1].toFixed(3)) },
        source: s.dwaRollouts.length > 0 ? "nav2_dwa_local_planner" : "teleop_wasd",
      }, null, 2);
    }
    return JSON.stringify({
      header: { stamp_s: t, frame_id: "map" },
      goal: s.goal,
      poses_count: s.globalPath.length,
      goal_reached: s.goalReached,
      dwa_candidates: s.dwaRollouts.length,
    }, null, 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicTab, tickVersion, cfg.maxRangeM]);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "252px 1fr 272px", height: "100%", overflow: "hidden", background: "#080c14", color: "#e2e8f0" }}>
      {/* LEFT PANE: RViz2 Displays Tree + Gazebo Spawner */}
      <aside style={{ borderRight: "1px solid #1e293b", padding: 10, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8, background: "#0c1220" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <Radar size={16} color="#38bdf8" />
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#f8fafc" }}>Gazebo + RViz2 Live</div>
            <div style={{ fontSize: 9.5, color: "#94a3b8" }}>Nav2 A* • DWA • SLAM • PointCloud2</div>
          </div>
        </div>

        {/* World Preset */}
        <div className="section-card" style={{ gap: 5, padding: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#cbd5e1" }}>MÔI TRƯỜNG GAZEBO (.WORLD)</div>
          <select className="select" value={presetId} onChange={(e) => loadWorld(e.target.value)}>
            {GAZEBO_WORLDS.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <div style={{ fontSize: 9.5, color: "#64748b" }}>
            Tab 3 đang nạp: <b>{assemblyItems.length} chi tiết</b> | {s.obstacles.length} vật cản, {s.actors.length} thực thể động.
          </div>
        </div>

        {/* RViz2 Displays Tree */}
        <div className="section-card" style={{ gap: 4, padding: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, fontWeight: 700, color: "#7dd3fc" }}>
            <Eye size={11} /> DISPLAYS (RViz2 Topics)
          </div>
          {(
            [
              { key: "map", label: "Map / OccupancyGrid", topic: "/map", color: "#38bdf8" },
              { key: "costmap", label: "Costmap2D Inflation", topic: "/costmap", color: "#f97316" },
              { key: "laserScan", label: "LaserScan Points", topic: "/scan", color: "#fb7185" },
              { key: "laserFan", label: "Laser Ray Sweep", topic: "/scan_ray", color: "#f43f5e" },
              { key: "depthCloud", label: "Depth PointCloud2", topic: "/camera", color: "#2dd4bf" },
              { key: "tf", label: "TF Coordinate Tree", topic: "/tf", color: "#facc15" },
              { key: "globalPlan", label: "Global A* Plan", topic: "/plan", color: "#22c55e" },
              { key: "localPlan", label: "DWA Trajectory Fan", topic: "/local_plan", color: "#4ade80" },
              { key: "trails", label: "Odom vs True Trails", topic: "/odom", color: "#f59e0b" },
              { key: "actors", label: "Dynamic Actors", topic: "/actors", color: "#fb923c" },
              { key: "depthCone", label: "D435i Frustum Cone", topic: "/fov", color: "#60a5fa" },
            ] as const
          ).map((d) => (
            <label key={d.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 10, cursor: "pointer", padding: "1px 0" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <input
                  type="checkbox"
                  checked={displays[d.key]}
                  onChange={(e) => setDisplays((prev) => ({ ...prev, [d.key]: e.target.checked }))}
                />
                <span style={{ width: 8, height: 8, borderRadius: 2, background: d.color }} />
                <span>{d.label}</span>
              </span>
              <span style={{ fontSize: 8.5, color: "#64748b", fontFamily: "monospace" }}>{d.topic}</span>
            </label>
          ))}
        </div>

        {/* Gazebo Spawner */}
        <div className="section-card" style={{ gap: 5, padding: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#fde68a" }}>THẢ VẬT CẢN (GAZEBO SPAWNER)</div>
          <div style={{ display: "flex", gap: 4 }}>
            <select className="select" style={{ flex: 1 }} value={spawnKind} onChange={(e) => setSpawnKind(e.target.value as SpawnKind)}>
              <option value="crate">Thùng Pallet gỗ</option>
              <option value="rack">Kệ hàng 3 tầng</option>
              <option value="wall">Vách tường ngăn</option>
              <option value="pillar">Cột thép</option>
              <option value="person">Người đi bộ (động)</option>
            </select>
            <button
              className="btn"
              style={{ padding: "3px 7px" }}
              onClick={() => setTool("spawn")}
              title="Click sàn 3D để đặt vật cản"
            >
              <Plus size={12} />
            </button>
          </div>
          <button
            className="btn"
            style={{ width: "100%", justifyContent: "center", fontSize: 10 }}
            onClick={() => {
              s.obstacles = s.obstacles.filter((o) => !o.id.startsWith("obs_"));
              s.actors = s.actors.filter((a) => !a.id.startsWith("act_1"));
              rebuildWorldCostmap(s);
              setTickVersion((v) => v + 1);
              syncWorldSnapshot();
            }}
          >
            <Trash2 size={11} /> Xóa vật cản đã thêm
          </button>
        </div>

        {/* Nav2 Behavior Tree + Multi-Waypoint Patrol + Multi-Robot Fleet */}
        <div className="section-card" style={{ gap: 5, padding: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: "#7dd3fc" }}>NAV2 BT &amp; FLEET</span>
            <span
              style={{
                fontSize: 9,
                fontWeight: 700,
                padding: "1px 5px",
                borderRadius: 4,
                background:
                  s.btState === "RECOVERY_BACKUP" || s.btState === "RECOVERY_SPIN"
                    ? "rgba(239,68,68,0.22)"
                    : s.btState === "AVOIDING"
                    ? "rgba(245,158,11,0.22)"
                    : "rgba(34,197,94,0.18)",
                color:
                  s.btState === "RECOVERY_BACKUP" || s.btState === "RECOVERY_SPIN"
                    ? "#fca5a5"
                    : s.btState === "AVOIDING"
                    ? "#fde68a"
                    : "#86efac",
              }}
            >
              {s.btState}
            </span>
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            <button
              className={`btn ${tool === "waypoint" ? "btn-primary" : ""}`}
              style={{ flex: 1, justifyContent: "center", fontSize: 10 }}
              onClick={() => setTool("waypoint")}
            >
              <Flag size={10} /> + Waypoint ({s.waypoints.length})
            </button>
            <button
              className="btn"
              style={{ fontSize: 10, padding: "2px 6px" }}
              onClick={() => {
                s.waypoints = [];
                s.activeWaypointIdx = 0;
                setTickVersion((v) => v + 1);
                syncWorldSnapshot();
              }}
              title="Xóa hết Waypoint tuần tra"
            >
              <Trash2 size={10} />
            </button>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, color: "#cbd5e1", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={s.loopPatrol}
              onChange={(e) => {
                s.loopPatrol = e.target.checked;
                setTickVersion((v) => v + 1);
                syncWorldSnapshot();
              }}
            />
            Lặp vòng tuần tra (Patrol Loop)
          </label>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ fontSize: 10, color: "#94a3b8" }}>Fleet AMR:</span>
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                className={`btn ${s.fleetCount === n ? "btn-primary" : ""}`}
                style={{ flex: 1, fontSize: 10, padding: "2px 4px", justifyContent: "center" }}
                onClick={() => {
                  setFleetCount(s, n);
                  setTickVersion((v) => v + 1);
                  syncWorldSnapshot();
                  onStatus(`[INFO] Đã đặt đội hình Multi-Robot: ${n} AMR tự hành.`);
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* Sensor & Autonomy Tuning */}
        <div className="section-card" style={{ gap: 5, padding: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#cbd5e1" }}>THÔNG SỐ CẢM BIẾN &amp; NAV2</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
            <label className="field-label"><span>Tốc độ (m/s)</span><input type="number" step="0.1" min="0.2" max="2.0" className="input" value={cfg.maxSpeedMps} onChange={(e) => setCfg((c) => ({ ...c, maxSpeedMps: Number(e.target.value) || 0.8 }))} /></label>
            <label className="field-label"><span>Tầm LiDAR (m)</span><input type="number" step="0.5" min="2" max="14" className="input" value={cfg.maxRangeM} onChange={(e) => setCfg((c) => ({ ...c, maxRangeM: Number(e.target.value) || 6 }))} /></label>
            <label className="field-label"><span>Nhiễu LiDAR</span><input type="number" step="0.005" min="0" max="0.1" className="input" value={cfg.lidarNoiseStd} onChange={(e) => setCfg((c) => ({ ...c, lidarNoiseStd: Number(e.target.value) || 0 }))} /></label>
            <label className="field-label"><span>Trượt bánh</span><input type="number" step="0.01" min="0" max="0.25" className="input" value={cfg.odomSlip} onChange={(e) => setCfg((c) => ({ ...c, odomSlip: Number(e.target.value) || 0 }))} /></label>
          </div>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10, cursor: "pointer" }}>
            <input type="checkbox" checked={cfg.enableDwa} onChange={(e) => setCfg((c) => ({ ...c, enableDwa: e.target.checked }))} />
            Bật DWA tự né vật cản động thời gian thực
          </label>
        </div>
      </aside>

      {/* CENTER FULL-VIEWPORT 3D GAZEBO + RVIZ2 */}
      <main style={{ display: "flex", flexDirection: "column", overflow: "hidden", position: "relative" }}>
        {/* Top Interactive Control Ribbon */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 10px", background: "#0c1220", borderBottom: "1px solid #1e293b", gap: 6, flexWrap: "wrap" }}>
          <div className="btn-row" style={{ gap: 4 }}>
            <button className={`btn ${tool === "orbit" ? "btn-primary" : ""}`} style={{ fontSize: 10.5, padding: "3px 8px" }} onClick={() => setTool("orbit")}>
              <MousePointer2 size={11} /> Quan sát
            </button>
            <button className={`btn ${tool === "nav_goal" ? "btn-primary" : ""}`} style={{ fontSize: 10.5, padding: "3px 8px", background: tool === "nav_goal" ? "#16a34a" : undefined, borderColor: "#22c55e" }} onClick={() => setTool("nav_goal")}>
              <Flag size={11} /> 2D Nav Goal
            </button>
            <button className={`btn ${tool === "pose_estimate" ? "btn-primary" : ""}`} style={{ fontSize: 10.5, padding: "3px 8px" }} onClick={() => setTool("pose_estimate")}>
              <Crosshair size={11} /> 2D Pose
            </button>
            <button className={`btn ${tool === "spawn" ? "btn-primary" : ""}`} style={{ fontSize: 10.5, padding: "3px 8px" }} onClick={() => setTool("spawn")}>
              <Plus size={11} /> Đặt vật cản
            </button>
          </div>

          <div className="btn-row" style={{ gap: 4 }}>
            <button className="btn" style={{ fontSize: 10.5, padding: "3px 8px" }} onClick={() => setPlaying((p) => !p)}>
              {playing ? <Pause size={11} /> : <Play size={11} />} {playing ? "Tạm dừng" : "Chạy tiếp"}
            </button>
            <button className="btn" style={{ fontSize: 10.5, padding: "3px 8px" }} onClick={() => loadWorld(presetId)}>
              <RefreshCw size={11} /> Reset
            </button>
            <select className="select" style={{ width: 108, fontSize: 10 }} value={cameraMode} onChange={(e) => setCameraMode(e.target.value as CameraMode)}>
              <option value="orbit">Cam: Tự do</option>
              <option value="chase">Cam: Bám sau</option>
              <option value="fpv">Cam: FPV D435i</option>
            </select>
          </div>
        </div>

        {/* 3D Canvas Stage */}
        <div style={{ flex: 1, position: "relative", minHeight: 0 }}>
          <GazeboWorld3D
            simRef={simRef}
            tickVersion={tickVersion}
            displays={displays}
            tool={tool}
            cameraMode={cameraMode}
            evalReplay={evalReplay}
            onFloorClick={handleFloorClick}
          />
          {/* Minimal Floating Telemetry HUD */}
          <div
            style={{
              position: "absolute",
              left: 10,
              bottom: 10,
              background: "rgba(9,15,29,0.85)",
              border: "1px solid #334155",
              borderRadius: 6,
              padding: "4px 9px",
              fontSize: 10,
              fontFamily: "monospace",
              color: "#cbd5e1",
              pointerEvents: "none",
              display: "flex",
              gap: 10,
            }}
          >
            <span>t = {s.simTimeS.toFixed(1)}s</span>
            <span>v = {s.vel[0].toFixed(2)} m/s</span>
            <span>w = {s.vel[1].toFixed(2)} rad/s</span>
            <span style={{ color: "#38bdf8" }}>Phím WASD / Mũi tên: Lái tay</span>
            <span style={{ color: "#4ade80" }}>
              {tool === "nav_goal" ? "Click sàn để gửi 2D Nav Goal" : tool === "spawn" ? `Click sàn để thả ${spawnKind}` : tool === "pose_estimate" ? "Click sàn đặt lại vị trí" : "Kéo chuột xoay 3D"}
            </span>
          </div>
        </div>
      </main>

      {/* RIGHT PANE: Live Depth Feed, Policy Lab, Metrics, ROS2 Topics & Nav2 Export */}
      <aside style={{ borderLeft: "1px solid #1e293b", padding: 10, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8, background: "#0c1220" }}>
        {/* Policy (.onnx) & Python Algorithm Verification Lab */}
        <div className="section-card" style={{ gap: 5, padding: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: "#d8b4fe" }}>
              KIỂM NGHIỆM POLICY .ONNX / .PY
            </span>
            <input
              ref={policyFileInputRef}
              type="file"
              accept=".onnx,.npz,.json,.py"
              style={{ display: "none" }}
              onChange={handleUploadSlamPolicy}
            />
            <div style={{ display: "flex", gap: 3 }}>
              <button className="tool-btn" title="Nạp file .onnx / .npz / .json / .py từ máy" onClick={() => policyFileInputRef.current?.click()}>
                <Upload size={11} />
              </button>
              <button className="tool-btn" title="Viết/sửa thuật toán Python trực tiếp" onClick={() => setShowPyEditor((v) => !v)}>
                <Code2 size={11} />
              </button>
              {selectedSlamPolicyId && (
                <a
                  className="tool-btn"
                  href={`${API_BASE}/api/slam/policies/${encodeURIComponent(selectedSlamPolicyId)}/download`}
                  title="Tải file policy / thuật toán về máy"
                  style={{ display: "inline-flex", alignItems: "center" }}
                >
                  <Download size={11} />
                </a>
              )}
            </div>
          </div>

          <select
            className="select"
            style={{ fontSize: 10.5 }}
            value={selectedSlamPolicyId}
            onChange={(e) => setSelectedSlamPolicyId(e.target.value)}
          >
            {slamPolicies.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.format.toUpperCase()}] {p.name} {p.builtin ? "(Sẵn)" : "(Tự nạp)"}
              </option>
            ))}
          </select>

          <div style={{ display: "flex", gap: 4 }}>
            <button
              className="btn btn-primary"
              style={{ flex: 1, justifyContent: "center", fontSize: 10, padding: "4px 6px" }}
              disabled={evalBusy || !selectedSlamPolicyId}
              onClick={() => void runEvaluateSlamPolicy()}
            >
              <Play size={10} /> {evalBusy ? "Đang test..." : "Chạy kiểm nghiệm 3D"}
            </button>
            <button
              className="btn"
              style={{ fontSize: 10, padding: "4px 7px" }}
              disabled={benchBusy || slamPolicies.length === 0}
              onClick={() => void runBenchmarkSlam()}
              title="Chạy so sánh tất cả policy & thuật toán trên cùng bản đồ"
            >
              <BarChart3 size={10} /> {benchBusy ? "..." : "Benchmark"}
            </button>
          </div>

          {showPyEditor && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: 6, borderRadius: 5, background: "#070b12", border: "1px solid #334155" }}>
              <input className="input" style={{ fontSize: 10 }} value={pyName} onChange={(e) => setPyName(e.target.value)} placeholder="Tên thuật toán (.py)" />
              <textarea
                rows={7}
                className="input"
                style={{ fontSize: 9.2, fontFamily: "monospace", resize: "vertical" }}
                value={pyCode}
                onChange={(e) => setPyCode(e.target.value)}
              />
              <button className="btn btn-primary" style={{ fontSize: 10, justifyContent: "center" }} onClick={() => void handleSaveAndEvalPy()}>
                Lưu .py &amp; Chạy kiểm nghiệm
              </button>
            </div>
          )}

          {evalResult && (
            <div style={{ fontSize: 9.5, background: "#0a0e1a", border: `1px solid ${evalResult.metrics.verdict === "PASS" ? "#16a34a" : evalResult.metrics.verdict === "WARN" ? "#d97706" : "#dc2626"}`, borderRadius: 5, padding: 6, lineHeight: 1.45, color: "#cbd5e1" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, color: evalResult.metrics.verdict === "PASS" ? "#86efac" : evalResult.metrics.verdict === "WARN" ? "#fde68a" : "#fca5a5" }}>
                <span>{evalResult.metrics.verdict} — Score {evalResult.metrics.score_0_100}/100</span>
                <span>{evalResult.runtime_backend}{evalResult.raycast_backend === "rust_native" ? " + Rust" : ""}</span>
              </div>
              <div>
                Đích: <b>{evalResult.metrics.goal_reached ? `${evalResult.metrics.time_to_goal_s}s` : `${evalResult.metrics.progress_pct}%`}</b> | Va chạm: <b>{evalResult.metrics.collision_count}</b> | Hở min: <b>{evalResult.metrics.min_clearance_m}m</b>
              </div>
              <div>
                Quãng đường: <b>{evalResult.metrics.path_length_m}m</b> | Latency: <b>{evalResult.metrics.avg_inference_ms} ms</b>
              </div>
              <button className="btn" style={{ marginTop: 4, width: "100%", justifyContent: "center", fontSize: 9.5, padding: "2px 4px" }} onClick={() => setEvalResult(null)}>
                Ẩn quỹ đạo kiểm nghiệm (tím)
              </button>
            </div>
          )}

          {benchRows && benchRows.length > 0 && (
            <div style={{ fontSize: 9.2, background: "#070b12", border: "1px solid #1e293b", borderRadius: 5, padding: 5, display: "flex", flexDirection: "column", gap: 3 }}>
              <div style={{ fontWeight: 700, color: "#7dd3fc" }}>Bảng xếp hạng Benchmark (cùng bản đồ)</div>
              {benchRows.map((r, i) => (
                <div
                  key={r.policy_id}
                  style={{ display: "flex", justifyContent: "space-between", gap: 4, padding: "2px 4px", borderRadius: 3, background: i === 0 ? "rgba(34,197,94,0.12)" : "transparent", cursor: "pointer" }}
                  onClick={() => void runEvaluateSlamPolicy(r.policy_id)}
                  title="Click để phát lại quỹ đạo kiểm nghiệm trên 3D"
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#e2e8f0" }}>
                    #{i + 1} [{r.format.toUpperCase()}] {r.policy_name}
                  </span>
                  <b style={{ color: r.verdict === "PASS" ? "#86efac" : r.verdict === "WARN" ? "#fde68a" : "#fca5a5", flexShrink: 0 }}>
                    {r.score_0_100} ({r.verdict})
                  </b>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live rqt_image_view Depth Camera Feed */}
        <div className="section-card" style={{ gap: 5, padding: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10, fontWeight: 700, color: "#2dd4bf" }}>
              <Camera size={11} /> /camera/depth/image_raw
            </span>
            <span style={{ fontSize: 9.5, color: s.minDepthM < 0.7 ? "#f87171" : "#86efac", fontWeight: 700 }}>
              min {s.minDepthM.toFixed(2)}m
            </span>
          </div>
          <svg
            width="100%"
            viewBox={`0 0 ${s.depthCols} ${s.depthRows}`}
            preserveAspectRatio="none"
            style={{ height: 92, borderRadius: 5, border: "1px solid #334155", display: "block", background: "#080c14" }}
          >
            {Array.from({ length: s.depthRows }).map((_, ry) =>
              Array.from({ length: s.depthCols }).map((__, rx) => {
                const idx = ry * s.depthCols + rx;
                const d = s.depthMatrix[idx];
                const t = Math.max(0, Math.min(1, d / Math.max(0.5, cfg.maxRangeM)));
                const hue = Math.round(t * 235);
                return <rect key={idx} x={rx} y={ry} width={1.05} height={1.05} fill={`hsl(${hue}, 85%, 48%)`} />;
              })
            )}
          </svg>
        </div>

        {/* Live Telemetry Cards */}
        <div className="section-card" style={{ gap: 5, padding: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#cbd5e1" }}>CHỈ SỐ THỜI GIAN THỰC</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5, fontSize: 10 }}>
            <div style={{ background: "#080c14", padding: 6, borderRadius: 5, border: "1px solid #1e293b" }}>
              <div style={{ color: "#64748b", fontSize: 9 }}>Quét bản đồ</div>
              <div style={{ color: "#38bdf8", fontWeight: 700, fontSize: 13 }}>{s.coveragePct}%</div>
            </div>
            <div style={{ background: "#080c14", padding: 6, borderRadius: 5, border: "1px solid #1e293b" }}>
              <div style={{ color: "#64748b", fontSize: 9 }}>DWA Né động</div>
              <div style={{ color: "#fb923c", fontWeight: 700, fontSize: 13 }}>{s.dwaEvasions}x</div>
            </div>
            <div style={{ background: "#080c14", padding: 6, borderRadius: 5, border: "1px solid #1e293b" }}>
              <div style={{ color: "#64748b", fontSize: 9 }}>Sai số Odom</div>
              <div style={{ color: "#f59e0b", fontWeight: 700 }}>{s.ateOdomM.toFixed(3)} m</div>
            </div>
            <div style={{ background: "#080c14", padding: 6, borderRadius: 5, border: "1px solid #1e293b" }}>
              <div style={{ color: "#64748b", fontSize: 9 }}>Sai số SLAM</div>
              <div style={{ color: "#4ade80", fontWeight: 700 }}>{s.ateSlamM.toFixed(3)} m</div>
            </div>
          </div>
          <div style={{ fontSize: 9.5, color: "#94a3b8" }}>
            Trạng thái Nav2: <b style={{ color: s.goalReached ? "#38bdf8" : "#4ade80" }}>{s.goalReached ? "ĐÃ TỚI ĐÍCH" : "ĐANG TỰ HÀNH"}</b> | Khoảng trống min: <b>{s.minClearanceM < 9 ? `${s.minClearanceM} m` : "—"}</b>
          </div>
        </div>

        {/* Live ROS2 Topic Echo */}
        <div className="section-card" style={{ gap: 5, padding: 8, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, fontWeight: 700, color: "#cbd5e1" }}>
            <Terminal size={11} /> ROS2 TOPIC ECHO (Live)
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
            {(["/scan", "/odom", "/tf", "/cmd_vel", "/plan"] as TopicName[]).map((tn) => (
              <button
                key={tn}
                className={`btn ${topicTab === tn ? "btn-primary" : ""}`}
                style={{ fontSize: 9, padding: "2px 5px", fontFamily: "monospace" }}
                onClick={() => setTopicTab(tn)}
              >
                {tn}
              </button>
            ))}
          </div>
          <pre style={{ margin: 0, padding: 6, background: "#080c14", border: "1px solid #1e293b", borderRadius: 5, fontSize: 9.2, color: "#bae6fd", overflow: "auto", flex: 1, minHeight: 110 }}>
            {rosTopicJson}
          </pre>
        </div>

        {/* Production Export Button */}
        <button
          className="btn btn-primary"
          disabled={exporting}
          onClick={exportRos2Nav2Zip}
          style={{ width: "100%", justifyContent: "center", padding: "8px 10px", fontSize: 11, fontWeight: 700 }}
        >
          <Download size={12} /> {exporting ? "Đang xuất Nav2..." : "Xuất gói ROS2 Nav2 + Gazebo (.zip)"}
        </button>
        <div style={{ fontSize: 9.5, color: "#64748b", lineHeight: 1.35 }}>
          Gồm `nav2_params.yaml`, `slam_toolbox_params.yaml`, `bringup.launch.py`, `.sdf`, `.pgm`, `.yaml` sẵn sàng chạy trên Gazebo Harmonic thật.
        </div>
      </aside>
    </div>
  );
}
