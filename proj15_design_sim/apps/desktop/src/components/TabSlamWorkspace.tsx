import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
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
} from "lucide-react";
import type { AssemblySceneItem, SlamRunResult } from "../types/robocad";
import { API_BASE, saveExportBlob } from "../utils/desktopBridge";
import {
  createLiveGazeboState,
  GAZEBO_WORLDS,
  rebuildWorldCostmap,
  stepLiveGazebo,
  type LiveSimConfig,
  type LiveSimState,
  type ObstacleKind,
  computeAStarPath,
} from "../utils/liveGazeboEngine";
import {
  GazeboWorld3D,
  type CameraMode,
  type InteractionTool,
  type RvizDisplaysConfig,
} from "./GazeboWorld3D";

interface TabSlamWorkspaceProps {
  assemblyItems: AssemblySceneItem[];
  initialResult?: SlamRunResult | null;
  onResultChange?: (res: SlamRunResult) => void;
  onStatus: (msg: string) => void;
}

type TopicName = "/scan" | "/odom" | "/tf" | "/cmd_vel" | "/plan";
type SpawnKind = ObstacleKind | "person";

export function TabSlamWorkspace({
  assemblyItems,
  onStatus,
}: TabSlamWorkspaceProps) {
  const [presetId, setPresetId] = useState<string>("warehouse_logistics");
  const simRef = useRef<LiveSimState>(createLiveGazeboState("warehouse_logistics"));
  const [tickVersion, setTickVersion] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(true);
  const [tool, setTool] = useState<InteractionTool>("nav_goal");
  const [cameraMode, setCameraMode] = useState<CameraMode>("orbit");
  const [spawnKind, setSpawnKind] = useState<SpawnKind>("crate");
  const [topicTab, setTopicTab] = useState<TopicName>("/scan");
  const [exporting, setExporting] = useState<boolean>(false);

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
        setTickVersion((v) => v + 1);
        onStatus(`[INFO] 2D Nav Goal -> (${st.goal[0]}, ${st.goal[1]}) m | Đường đi A*: ${st.globalPath.length} nút`);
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
        onStatus(`[INFO] Đã thả '${spawnKind}' tại (${x.toFixed(2)}, ${y.toFixed(2)}) m — Đang tính lại bản đồ & đường đi A*`);
      }
    },
    [tool, spawnKind, onStatus]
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
            }}
          >
            <Trash2 size={11} /> Xóa vật cản đã thêm
          </button>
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

      {/* RIGHT PANE: Live Depth Feed, Metrics, ROS2 Topics & Nav2 Export */}
      <aside style={{ borderLeft: "1px solid #1e293b", padding: 10, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8, background: "#0c1220" }}>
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
