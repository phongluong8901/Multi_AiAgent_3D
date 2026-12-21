import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Crosshair,
  Download,
  Eye,
  MapPin,
  Pause,
  Play,
  Plus,
  Radar,
  RefreshCw,
  Sliders,
  Sparkles,
  Square,
  Terminal,
  Trash2,
} from "lucide-react";
import type {
  AssemblySceneItem,
  SlamMapPreset,
  SlamObstacle,
  SlamRunResult,
} from "../types/robocad";
import { API_BASE, saveExportBlob } from "../utils/desktopBridge";

interface TabSlamWorkspaceProps {
  assemblyItems: AssemblySceneItem[];
  initialResult?: SlamRunResult | null;
  onResultChange?: (res: SlamRunResult) => void;
  onStatus: (msg: string) => void;
}

type EditTool = "view" | "obstacle" | "waypoint";
type RosTopicTab = "scan" | "odom" | "cmd_vel";

function decodeOccupancyGrid(b64: string): Uint8Array {
  const bin = window.atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function buildPolarSectorPath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const span = endDeg - startDeg;
  if (span >= 359.5) {
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`;
  }
  // Robotics angle 0 deg = +X (right), CCW positive -> negate sin for SVG Y-down
  const a0 = (startDeg * Math.PI) / 180;
  const a1 = (endDeg * Math.PI) / 180;
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy - r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy - r * Math.sin(a1);
  const largeArc = span > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
}

export function TabSlamWorkspace({
  assemblyItems,
  initialResult = null,
  onResultChange,
  onStatus,
}: TabSlamWorkspaceProps) {
  const [presets, setPresets] = useState<SlamMapPreset[]>([]);
  const [presetId, setPresetId] = useState<string>("office_corridor");
  const [widthM, setWidthM] = useState<number>(8.0);
  const [heightM, setHeightM] = useState<number>(6.0);
  const [obstacles, setObstacles] = useState<SlamObstacle[]>([]);
  const [waypoints, setWaypoints] = useState<[number, number][]>([]);
  const [editTool, setEditTool] = useState<EditTool>("view");

  // Sensor & odometry parameters
  const [lidarMountZmm, setLidarMountZmm] = useState<number>(85);
  const [useCustomMountZ, setUseCustomMountZ] = useState<boolean>(false);
  const [numRays, setNumRays] = useState<number>(180);
  const [maxRangeM, setMaxRangeM] = useState<number>(6.0);
  const [rangeNoiseStd, setRangeNoiseStd] = useState<number>(0.015);
  const [odomNoiseStd, setOdomNoiseStd] = useState<number>(0.035);
  const [slipBias, setSlipBias] = useState<number>(0.04);
  const [gyroBiasRps, setGyroBiasRps] = useState<number>(0.015);
  const [robotSpeedMps, setRobotSpeedMps] = useState<number>(0.45);

  // Simulation result & playback
  const [result, setResult] = useState<SlamRunResult | null>(initialResult);
  const [running, setRunning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [frameIdx, setFrameIdx] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [playSpeed, setPlaySpeed] = useState<number>(1);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showRays, setShowRays] = useState<boolean>(true);
  const [showPaths, setShowPaths] = useState<boolean>(true);

  // Right panel ROS2 topic preview & live rosbridge WebSocket
  const [rosTab, setRosTab] = useState<RosTopicTab>("scan");
  const [copiedRos, setCopiedRos] = useState<boolean>(false);
  const [rosWsUrl, setRosWsUrl] = useState<string>("ws://127.0.0.1:9090");
  const [rosStatus, setRosStatus] = useState<"disconnected" | "connecting" | "connected" | "error">("disconnected");
  const [rosLiveMsgs, setRosLiveMsgs] = useState<Record<string, Record<string, unknown>>>({});
  const rosWsRef = useRef<WebSocket | null>(null);

  // Canvas & drag-to-draw obstacle state
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 720, h: 480 });
  const dragStartRef = useRef<[number, number] | null>(null);
  const [dragPreview, setDragPreview] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const didAutoRunRef = useRef<boolean>(false);

  const detectedLidar = useMemo(() => {
    return (
      assemblyItems.find((it) => {
        if (it.hidden) return false;
        const hay = `${it.ref_id} ${it.name}`.toLowerCase();
        return hay.includes("lidar") || hay.includes("rplidar");
      }) ?? null
    );
  }, [assemblyItems]);

  const decodedCells = useMemo(() => {
    if (!result?.cells_b64) return null;
    try {
      return decodeOccupancyGrid(result.cells_b64);
    } catch {
      return null;
    }
  }, [result?.cells_b64]);

  // Run SLAM simulation API
  const runSlam = useCallback(
    async (opts?: {
      presetId?: string;
      widthM?: number;
      heightM?: number;
      obstacles?: SlamObstacle[];
      waypoints?: [number, number][];
      lidarMountZOverride?: number;
    }) => {
      const targetPreset = opts?.presetId ?? presetId;
      const targetW = opts?.widthM ?? widthM;
      const targetH = opts?.heightM ?? heightM;
      const targetObs = opts?.obstacles ?? obstacles;
      const targetWps = opts?.waypoints ?? waypoints;
      const effectiveZ = opts?.lidarMountZOverride ?? lidarMountZmm;

      setRunning(true);
      setErrorMsg(null);
      setPlaying(false);
      try {
        const lidarMountOverride =
          opts?.lidarMountZOverride !== undefined || useCustomMountZ || !detectedLidar
            ? [detectedLidar?.pos_mm[0] ?? 0, detectedLidar?.pos_mm[1] ?? 0, effectiveZ]
            : null;
        const res = await fetch(`${API_BASE}/api/slam/run`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            preset_id: targetPreset,
            width_m: targetW,
            height_m: targetH,
            resolution_m: 0.05,
            obstacles: targetObs.length > 0 ? targetObs : null,
            waypoints: targetWps.length >= 2 ? targetWps : null,
            scene_items: assemblyItems.length > 0 ? assemblyItems.map((it) => ({
              uid: it.uid,
              ref_id: it.ref_id,
              name: it.name,
              pos_mm: it.pos_mm,
              dimensions_mm: it.dimensions_mm,
              hidden: it.hidden,
            })) : null,
            lidar_mount_mm: lidarMountOverride,
            num_rays: numRays,
            fov_deg: 360.0,
            max_range_m: maxRangeM,
            range_noise_std: rangeNoiseStd,
            odom_noise_std: odomNoiseStd,
            slip_bias: slipBias,
            gyro_bias_rps: gyroBiasRps,
            robot_speed_mps: robotSpeedMps,
            seed: 42,
          }),
        });
        if (!res.ok) {
          const txt = await res.text();
          throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
        }
        const data = (await res.json()) as SlamRunResult;
        setResult(data);
        onResultChange?.(data);
        setFrameIdx(Math.max(0, data.frames.length - 1));
        onStatus(
          `[SLAM] Hoàn tất: ATE Odom ${(data.metrics.ate_odom_rmse_m * 100).toFixed(1)} cm -> SLAM ${(data.metrics.ate_slam_rmse_m * 100).toFixed(1)} cm | Độ phủ ${data.metrics.map_coverage_pct}%`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Lỗi mô phỏng SLAM";
        setErrorMsg(msg);
        onStatus(`[ERROR] ${msg}`);
      } finally {
        setRunning(false);
      }
    },
    [
      assemblyItems,
      detectedLidar,
      gyroBiasRps,
      heightM,
      lidarMountZmm,
      maxRangeM,
      numRays,
      obstacles,
      odomNoiseStd,
      onResultChange,
      onStatus,
      presetId,
      rangeNoiseStd,
      robotSpeedMps,
      slipBias,
      useCustomMountZ,
      waypoints,
      widthM,
    ]
  );

  // Sync external AI Pipeline SLAM result into editor state
  useEffect(() => {
    if (initialResult && initialResult !== result) {
      setResult(initialResult);
      setPresetId(initialResult.preset_id);
      setWidthM(initialResult.width_m);
      setHeightM(initialResult.height_m);
      setObstacles(initialResult.obstacles);
      setWaypoints(initialResult.waypoints);
      setFrameIdx(Math.max(0, initialResult.frames.length - 1));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialResult]);

  // Fetch presets and auto-run once on mount only if no initialResult was supplied
  useEffect(() => {
    let cancelled = false;
    const loadPresets = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/slam/presets`);
        if (!res.ok) return;
        const json = await res.json();
        const list = (json.presets ?? []) as SlamMapPreset[];
        if (cancelled || list.length === 0) return;
        setPresets(list);
        if (initialResult) {
          didAutoRunRef.current = true;
          return;
        }
        const first = list.find((p) => p.id === "office_corridor") ?? list[0];
        setPresetId(first.id);
        setWidthM(first.width_m);
        setHeightM(first.height_m);
        setObstacles(first.obstacles);
        setWaypoints(first.waypoints);
        if (!didAutoRunRef.current) {
          didAutoRunRef.current = true;
          runSlam({
            presetId: first.id,
            widthM: first.width_m,
            heightM: first.height_m,
            obstacles: first.obstacles,
            waypoints: first.waypoints,
          });
        }
      } catch {
        // Offline handled by app header
      }
    };
    loadPresets();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync detected LiDAR height when switching assembly
  useEffect(() => {
    if (detectedLidar && !useCustomMountZ) {
      setLidarMountZmm(Math.round(detectedLidar.pos_mm[2]));
    }
  }, [detectedLidar, useCustomMountZ]);

  const handleSelectPreset = (id: string) => {
    const found = presets.find((p) => p.id === id);
    if (!found) return;
    setPresetId(found.id);
    setWidthM(found.width_m);
    setHeightM(found.height_m);
    setObstacles(found.obstacles);
    setWaypoints(found.waypoints);
    runSlam({
      presetId: found.id,
      widthM: found.width_m,
      heightM: found.height_m,
      obstacles: found.obstacles,
      waypoints: found.waypoints,
    });
  };

  const handleResetPreset = () => {
    const found = presets.find((p) => p.id === presetId);
    if (!found) return;
    setWidthM(found.width_m);
    setHeightM(found.height_m);
    setObstacles(found.obstacles);
    setWaypoints(found.waypoints);
    onStatus(`Đã khôi phục bản đồ mẫu "${found.name}"`);
  };

  const handleExportMap = async () => {
    if (!result) return;
    try {
      const res = await fetch(`${API_BASE}/api/slam/export-map`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: `${presetId}_robocad`,
          slam_result: result,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.zip_base64) {
        const bin = atob(data.zip_base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: "application/zip" });
        const saved = await saveExportBlob(blob, data.zip_filename ?? `${presetId}_ros2_bundle.zip`);
        if (saved.cancelled) return;
      }
      onStatus(
        `Đã xuất gói Map ROS2 ZIP (${data.zip_bytes ?? 0}B: .pgm, .yaml, .sdf, .json): ${data.zip_path ?? data.pgm_path}`
      );
    } catch {
      onStatus("[ERROR] Xuất bản đồ ROS2 (.pgm/.yaml) & Gazebo (.sdf) thất bại");
    }
  };

  const handlePlanAstarPath = async () => {
    const startXy: [number, number] =
      waypoints.length >= 2 ? waypoints[0] : [0.8, 0.8];
    const goalXy: [number, number] =
      waypoints.length >= 2
        ? waypoints[waypoints.length - 1]
        : [Number((widthM - 0.8).toFixed(2)), Number((heightM - 0.8).toFixed(2))];
    // Estimate robot inflation radius from Tab 3 assembly footprint
    let inflationM = 0.22;
    if (assemblyItems.length > 0) {
      const maxSpanMm = Math.max(
        ...assemblyItems.map((it) => Math.max(Math.abs(it.pos_mm[0]) + it.dimensions_mm.length * 0.5, Math.abs(it.pos_mm[1]) + it.dimensions_mm.width * 0.5))
      );
      inflationM = Math.max(0.15, Math.min(0.45, maxSpanMm / 1000.0 + 0.08));
    }
    try {
      const res = await fetch(`${API_BASE}/api/slam/plan-path`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          width_m: widthM,
          height_m: heightM,
          obstacles,
          start_xy: startXy,
          goal_xy: goalXy,
          resolution_m: 0.15,
          inflation_m: inflationM,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.found) {
        onStatus("A* không tìm được đường đi thông thoáng (hãy xóa bớt vật cản hoặc giảm bán kính).");
        return;
      }
      const nextWps = data.waypoints as [number, number][];
      setWaypoints(nextWps);
      onStatus(`A* đã tìm đường ${data.path_length_m} m (${nextWps.length} điểm, inflation=${inflationM.toFixed(2)}m)`);
      runSlam({ waypoints: nextWps });
    } catch {
      onStatus("[ERROR] Lỗi chạy bộ tìm đường A*");
    }
  };

  const suggestedLidarZmm = useMemo(() => {
    const blockers = assemblyItems.filter((it) => {
      if (it.hidden) return false;
      const hay = `${it.ref_id} ${it.name}`.toLowerCase();
      return !hay.includes("lidar") && !hay.includes("rplidar");
    });
    const maxTopZ =
      blockers.length > 0
        ? Math.max(...blockers.map((it) => it.pos_mm[2] + (it.dimensions_mm?.height ?? 20) * 0.5))
        : lidarMountZmm;
    return Math.min(450, Math.max(lidarMountZmm + 35, Math.ceil((maxTopZ + 25) / 5) * 5));
  }, [assemblyItems, lidarMountZmm]);

  const handleSmartRaiseLidar = () => {
    setUseCustomMountZ(true);
    setLidarMountZmm(suggestedLidarZmm);
    runSlam({ lidarMountZOverride: suggestedLidarZmm });
    onStatus(`Tab 7 Smart Fix: Đã tự nâng LiDAR lên ${suggestedLidarZmm} mm để thoát góc khuất thân xe.`);
  };

  // Cleanup live rosbridge WebSocket on unmount
  useEffect(() => {
    return () => {
      rosWsRef.current?.close();
      rosWsRef.current = null;
    };
  }, []);

  const handleToggleRosWs = () => {
    if (rosWsRef.current && (rosStatus === "connected" || rosStatus === "connecting")) {
      rosWsRef.current.close();
      rosWsRef.current = null;
      setRosStatus("disconnected");
      onStatus("Đã ngắt kết nối ROS2 rosbridge WebSocket");
      return;
    }
    try {
      setRosStatus("connecting");
      const ws = new WebSocket(rosWsUrl.trim());
      rosWsRef.current = ws;
      ws.onopen = () => {
        setRosStatus("connected");
        ws.send(JSON.stringify({ op: "subscribe", topic: "/scan", type: "sensor_msgs/msg/LaserScan" }));
        ws.send(JSON.stringify({ op: "subscribe", topic: "/odom", type: "nav_msgs/msg/Odometry" }));
        onStatus(`Đã kết nối ROS2 rosbridge tại ${rosWsUrl}`);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as { topic?: string; msg?: Record<string, unknown> };
          if (msg.topic && msg.msg) {
            const key = msg.topic.replace(/^\//, "");
            setRosLiveMsgs((prev) => ({ ...prev, [key]: msg.msg! }));
          }
        } catch {
          // ignore non-JSON frames
        }
      };
      ws.onerror = () => {
        setRosStatus("error");
        onStatus(`Không kết nối được ROS2 rosbridge tại ${rosWsUrl} (hãy bật ros2 launch rosbridge_server ...)`);
      };
      ws.onclose = () => {
        setRosStatus((prev) => (prev === "error" ? "error" : "disconnected"));
      };
    } catch {
      setRosStatus("error");
    }
  };

  // ResizeObserver for crisp high-DPI canvas
  useEffect(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, Math.floor(entry.contentRect.width));
        const h = Math.max(260, Math.floor(entry.contentRect.height));
        setCanvasSize({ w, h });
      }
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // Playback timer
  useEffect(() => {
    if (!playing || !result || result.frames.length === 0) return;
    const intervalMs = Math.max(25, Math.round(90 / playSpeed));
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => {
        if (prev >= result.frames.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [playSpeed, playing, result]);

  // Coordinate transform helpers (ENU: Y points UP)
  const mapTransform = useMemo(() => {
    const pad = 34;
    const availW = Math.max(100, canvasSize.w - pad * 2);
    const availH = Math.max(100, canvasSize.h - pad * 2);
    const scale = Math.min(availW / Math.max(1, widthM), availH / Math.max(1, heightM));
    const ox = (canvasSize.w - widthM * scale) * 0.5;
    const oy = (canvasSize.h + heightM * scale) * 0.5;
    return { scale, ox, oy };
  }, [canvasSize, heightM, widthM]);

  const toCanvas = useCallback(
    (wx: number, wy: number): [number, number] => [
      mapTransform.ox + wx * mapTransform.scale,
      mapTransform.oy - wy * mapTransform.scale,
    ],
    [mapTransform]
  );

  const toWorld = useCallback(
    (cx: number, cy: number): [number, number] => [
      Math.max(0, Math.min(widthM, (cx - mapTransform.ox) / mapTransform.scale)),
      Math.max(0, Math.min(heightM, (mapTransform.oy - cy) / mapTransform.scale)),
    ],
    [heightM, mapTransform, widthM]
  );

  // Draw RViz-style 2D canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(canvasSize.w * dpr);
    canvas.height = Math.floor(canvasSize.h * dpr);
    canvas.style.width = `${canvasSize.w}px`;
    canvas.style.height = `${canvasSize.h}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background
    ctx.fillStyle = "#080c12";
    ctx.fillRect(0, 0, canvasSize.w, canvasSize.h);

    const { scale } = mapTransform;
    const [bx0, by0] = toCanvas(0, heightM);
    const bw = widthM * scale;
    const bh = heightM * scale;

    // Map floor base
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(bx0, by0, bw, bh);

    // 1. Occupancy Grid Layer
    if (showGrid && result && decodedCells && decodedCells.length === result.grid_w * result.grid_h) {
      const gw = result.grid_w;
      const gh = result.grid_h;
      const cellW = (result.resolution_m * scale) + 0.35;
      const cellH = (result.resolution_m * scale) + 0.35;
      for (let gy = 0; gy < gh; gy++) {
        const wyTop = (gy + 1) * result.resolution_m;
        const rowOff = gy * gw;
        for (let gx = 0; gx < gw; gx++) {
          const val = decodedCells[rowOff + gx];
          if (val === 0) continue;
          const [px, py] = toCanvas(gx * result.resolution_m, wyTop);
          ctx.fillStyle = val === 1 ? "rgba(51, 65, 85, 0.72)" : "rgba(56, 189, 248, 0.92)";
          ctx.fillRect(px, py, cellW, cellH);
        }
      }
    }

    // 1m Metric Grid Lines & Axis Labels
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    ctx.font = "10px Inter, sans-serif";
    ctx.fillStyle = "#64748b";
    for (let x = 0; x <= Math.floor(widthM); x++) {
      const [px, pyBot] = toCanvas(x, 0);
      const [, pyTop] = toCanvas(x, heightM);
      ctx.beginPath();
      ctx.moveTo(px, pyTop);
      ctx.lineTo(px, pyBot);
      ctx.stroke();
      ctx.fillText(`${x}m`, px - 7, pyBot + 14);
    }
    for (let y = 0; y <= Math.floor(heightM); y++) {
      const [pxLeft, py] = toCanvas(0, y);
      const [pxRight] = toCanvas(widthM, y);
      ctx.beginPath();
      ctx.moveTo(pxLeft, py);
      ctx.lineTo(pxRight, py);
      ctx.stroke();
      ctx.fillText(`${y}m`, pxLeft - 24, py + 3);
    }

    // 2. Real Obstacles
    for (const obs of obstacles) {
      const [ox0, oy0] = toCanvas(obs.x, obs.y + obs.h);
      ctx.fillStyle = "rgba(100, 116, 139, 0.34)";
      ctx.strokeStyle = "rgba(148, 163, 184, 0.7)";
      ctx.lineWidth = 1.1;
      ctx.fillRect(ox0, oy0, obs.w * scale, obs.h * scale);
      ctx.strokeRect(ox0, oy0, obs.w * scale, obs.h * scale);
    }

    // Drag-to-draw obstacle preview
    if (dragPreview) {
      const [px, py] = toCanvas(dragPreview.x, dragPreview.y + dragPreview.h);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.fillStyle = "rgba(56, 189, 248, 0.2)";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.5;
      ctx.fillRect(px, py, dragPreview.w * scale, dragPreview.h * scale);
      ctx.strokeRect(px, py, dragPreview.w * scale, dragPreview.h * scale);
      ctx.restore();
    }

    // Waypoint polyline & numbered markers
    if (waypoints.length > 0) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.38)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      waypoints.forEach((wp, i) => {
        const [wx, wy] = toCanvas(wp[0], wp[1]);
        if (i === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      });
      ctx.stroke();
      ctx.restore();

      waypoints.forEach((wp, i) => {
        const [wx, wy] = toCanvas(wp[0], wp[1]);
        ctx.fillStyle = "#1e293b";
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(wx, wy, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "bold 9px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(i + 1), wx, wy + 0.5);
      });
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }

    const activeFrame =
      result && result.frames.length > 0
        ? result.frames[Math.min(frameIdx, result.frames.length - 1)]
        : null;

    // 3. Trajectories up to current frame
    if (showPaths && result && result.frames.length > 0) {
      const end = Math.min(frameIdx, result.frames.length - 1);
      const drawPath = (
        key: "true_pose" | "odom_pose" | "slam_pose",
        color: string,
        dash: number[],
        width: number
      ) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.setLineDash(dash);
        ctx.beginPath();
        for (let i = 0; i <= end; i++) {
          const p = result.frames[i][key];
          const [px, py] = toCanvas(p[0], p[1]);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      };

      drawPath("true_pose", "#22c55e", [], 2.2);
      drawPath("odom_pose", "#f59e0b", [6, 4], 1.8);
      drawPath("slam_pose", "#38bdf8", [], 2.0);
    }

    // 4. LiDAR Rays & Red Blocked Self-Occlusion Wedges
    if (showRays && result && activeFrame) {
      const [rx, ry, rth] = activeFrame.true_pose;
      const [rcx, rcy] = toCanvas(rx, ry);

      // Blocked blind-sector wedges in red
      if (result.occlusion.blocked_sectors.length > 0) {
        const wedgeR = Math.min(maxRangeM * 0.45, 2.2) * scale;
        for (const sec of result.occlusion.blocked_sectors) {
          const a0 = -(rth + (sec.start_deg * Math.PI) / 180);
          const a1 = -(rth + (sec.end_deg * Math.PI) / 180);
          ctx.fillStyle = "rgba(239, 68, 68, 0.24)";
          ctx.strokeStyle = "rgba(239, 68, 68, 0.65)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(rcx, rcy);
          ctx.arc(rcx, rcy, wedgeR, a0, a1, true);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      const relAngles = result.scan_rel_angles_rad;
      const ranges = activeFrame.scan_ranges_m;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.24)";
      ctx.lineWidth = 1;
      for (let i = 0; i < Math.min(relAngles.length, ranges.length); i++) {
        const d = ranges[i];
        const ang = rth + relAngles[i];
        const hx = rx + Math.cos(ang) * d;
        const hy = ry + Math.sin(ang) * d;
        const [hcx, hcy] = toCanvas(hx, hy);
        ctx.beginPath();
        ctx.moveTo(rcx, rcy);
        ctx.lineTo(hcx, hcy);
        ctx.stroke();

        ctx.fillStyle = d < 0.23 ? "#ef4444" : "#7dd3fc";
        ctx.fillRect(hcx - 1.5, hcy - 1.5, 3, 3);
      }
    }

    // 5. Robot footprint arrow at current frame
    if (activeFrame) {
      const [rx, ry, rth] = activeFrame.true_pose;
      const [rcx, rcy] = toCanvas(rx, ry);
      const rad = Math.max(9, 0.2 * scale);
      ctx.save();
      ctx.translate(rcx, rcy);
      ctx.rotate(-rth);
      ctx.fillStyle = "rgba(16, 185, 129, 0.28)";
      ctx.strokeStyle = "#22c55e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Heading arrow
      ctx.fillStyle = "#22c55e";
      ctx.beginPath();
      ctx.moveTo(rad + 4, 0);
      ctx.lineTo(-rad * 0.45, -rad * 0.55);
      ctx.lineTo(-rad * 0.15, 0);
      ctx.lineTo(-rad * 0.45, rad * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Outer frame border
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bx0, by0, bw, bh);
  }, [
    canvasSize,
    decodedCells,
    dragPreview,
    frameIdx,
    heightM,
    mapTransform,
    maxRangeM,
    obstacles,
    result,
    showGrid,
    showPaths,
    showRays,
    toCanvas,
    waypoints,
    widthM,
  ]);

  // Pointer handlers for map editing
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (editTool === "view") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const [wx, wy] = toWorld(e.clientX - rect.left, e.clientY - rect.top);
    if (editTool === "waypoint") {
      setWaypoints((prev) => [...prev, [Number(wx.toFixed(2)), Number(wy.toFixed(2))]]);
      onStatus(`Đã thêm Waypoint #${waypoints.length + 1} tại (${wx.toFixed(2)}m, ${wy.toFixed(2)}m)`);
      return;
    }
    if (editTool === "obstacle") {
      dragStartRef.current = [wx, wy];
      setDragPreview({ x: wx, y: wy, w: 0, h: 0 });
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (editTool !== "obstacle" || !dragStartRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const [wx, wy] = toWorld(e.clientX - rect.left, e.clientY - rect.top);
    const [sx, sy] = dragStartRef.current;
    setDragPreview({
      x: Math.min(sx, wx),
      y: Math.min(sy, wy),
      w: Math.abs(wx - sx),
      h: Math.abs(wy - sy),
    });
  };

  const handleCanvasMouseUp = () => {
    if (editTool !== "obstacle" || !dragStartRef.current || !dragPreview) return;
    if (dragPreview.w >= 0.15 && dragPreview.h >= 0.15) {
      const next: SlamObstacle = {
        id: `custom_obs_${Date.now().toString(36).slice(-4)}`,
        label: `Vật cản ${obstacles.length + 1}`,
        x: Number(dragPreview.x.toFixed(2)),
        y: Number(dragPreview.y.toFixed(2)),
        w: Number(dragPreview.w.toFixed(2)),
        h: Number(dragPreview.h.toFixed(2)),
      };
      setObstacles((prev) => [...prev, next]);
      onStatus(`Đã thêm vật cản ${next.w}m x ${next.h}m — bấm "Chạy mô phỏng" để cập nhật SLAM`);
    }
    dragStartRef.current = null;
    setDragPreview(null);
  };

  const rosPayloadText = useMemo(() => {
    if (rosStatus === "connected" && rosLiveMsgs[rosTab]) {
      return JSON.stringify(rosLiveMsgs[rosTab], null, 2);
    }
    if (!result) return "{}";
    return JSON.stringify(result.ros2_bridge_preview[rosTab] ?? {}, null, 2);
  }, [result, rosLiveMsgs, rosStatus, rosTab]);

  const handleCopyRosJson = () => {
    navigator.clipboard?.writeText(rosPayloadText).catch(() => undefined);
    setCopiedRos(true);
    window.setTimeout(() => setCopiedRos(false), 1400);
  };

  const activeFrame =
    result && result.frames.length > 0
      ? result.frames[Math.min(frameIdx, result.frames.length - 1)]
      : null;

  const maxBarErr = Math.max(
    0.05,
    result?.metrics.ate_odom_rmse_m ?? 0,
    result?.metrics.ate_slam_rmse_m ?? 0
  );

  return (
    <div className="workspace-body">
      {/* Left Sidebar: Map Presets, Sensors, Noise & Run */}
      <aside className="sidebar" style={{ width: 320 }}>
        <div className="section-card">
          <div className="section-header">
            <span className="section-title">
              <MapPin size={12} /> Môi trường bản đồ 2D
            </span>
            <button
              className="btn"
              style={{ padding: "2px 7px", fontSize: 10.5 }}
              onClick={handleResetPreset}
              title="Khôi phục bản đồ mẫu gốc"
            >
              <RefreshCw size={10} /> Mẫu gốc
            </button>
          </div>
          <label className="field-label">
            Chọn bản đồ có sẵn
            <select
              className="select"
              value={presetId}
              onChange={(e) => handleSelectPreset(e.target.value)}
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="segmented" style={{ width: "100%", justifyContent: "space-between" }}>
            <button
              className={`seg-btn ${editTool === "view" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center", fontSize: 11, padding: "4px 6px" }}
              onClick={() => setEditTool("view")}
            >
              <Eye size={12} /> Xem
            </button>
            <button
              className={`seg-btn ${editTool === "obstacle" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center", fontSize: 11, padding: "4px 6px" }}
              onClick={() => setEditTool("obstacle")}
            >
              <Plus size={12} /> Vật cản
            </button>
            <button
              className={`seg-btn ${editTool === "waypoint" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center", fontSize: 11, padding: "4px 6px" }}
              onClick={() => setEditTool("waypoint")}
            >
              <Crosshair size={12} /> Waypoint
            </button>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-secondary)" }}>
            <span>Vật cản: <b style={{ color: "var(--text-primary)" }}>{obstacles.length}</b></span>
            <span>Điểm đi: <b style={{ color: "var(--text-primary)" }}>{waypoints.length}</b></span>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              className="btn"
              style={{ flex: 1, fontSize: 11 }}
              disabled={obstacles.length <= 4}
              onClick={() => setObstacles((prev) => prev.slice(0, -1))}
            >
              <Trash2 size={11} /> Xóa vật cản
            </button>
            <button
              className="btn"
              style={{ flex: 1, fontSize: 11 }}
              disabled={waypoints.length <= 2}
              onClick={() => setWaypoints((prev) => prev.slice(0, -1))}
            >
              <Trash2 size={11} /> Xóa điểm
            </button>
          </div>
          <button
            className="btn btn-primary"
            style={{ width: "100%", fontSize: 11 }}
            disabled={waypoints.length < 2 || running}
            onClick={handlePlanAstarPath}
          >
            <Crosshair size={12} /> Tìm đường A* (Tránh vật cản)
          </button>
        </div>

        <div className="section-card">
          <div className="section-header">
            <span className="section-title">
              <Radar size={12} /> Cảm biến LiDAR 2D (Tab 3)
            </span>
          </div>
          <div
            style={{
              fontSize: 11,
              padding: "6px 8px",
              borderRadius: 6,
              border: detectedLidar ? "1px solid rgba(34,197,94,0.4)" : "1px solid rgba(234,179,8,0.35)",
              background: detectedLidar ? "rgba(34,197,94,0.08)" : "rgba(234,179,8,0.08)",
              color: detectedLidar ? "#bbf7d0" : "#fde68a",
            }}
          >
            {detectedLidar
              ? `Đồng bộ: ${detectedLidar.name} (Z = ${detectedLidar.pos_mm[2].toFixed(0)} mm)`
              : "Chưa gắn rplidar_a1 ở Tab 3 — dùng cao độ thử nghiệm"}
          </div>
          <label className="field-label">
            <div className="field-row">
              <span>Cao độ gắn LiDAR (mm)</span>
              <span className="num-val">{lidarMountZmm} mm</span>
            </div>
            <input
              type="range"
              min={20}
              max={220}
              step={5}
              value={lidarMountZmm}
              onChange={(e) => {
                setUseCustomMountZ(true);
                setLidarMountZmm(Number(e.target.value));
              }}
            />
          </label>
          <label className="field-label">
            <div className="field-row">
              <span>Số tia quét (Beams)</span>
              <span className="num-val">{numRays} tia</span>
            </div>
            <input
              type="range"
              min={72}
              max={360}
              step={12}
              value={numRays}
              onChange={(e) => setNumRays(Number(e.target.value))}
            />
          </label>
          <label className="field-label">
            <div className="field-row">
              <span>Tầm đo tối đa</span>
              <span className="num-val">{maxRangeM.toFixed(1)} m</span>
            </div>
            <input
              type="range"
              min={2.0}
              max={12.0}
              step={0.5}
              value={maxRangeM}
              onChange={(e) => setMaxRangeM(Number(e.target.value))}
            />
          </label>
          <label className="field-label">
            <div className="field-row">
              <span>Nhiễu đo khoảng cách</span>
              <span className="num-val">{(rangeNoiseStd * 100).toFixed(1)} cm</span>
            </div>
            <input
              type="range"
              min={0}
              max={0.08}
              step={0.005}
              value={rangeNoiseStd}
              onChange={(e) => setRangeNoiseStd(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="section-card">
          <div className="section-header">
            <span className="section-title">
              <Sliders size={12} /> Nhiễu Odometry & Quỹ đạo
            </span>
          </div>
          <label className="field-label">
            <div className="field-row">
              <span>Nhiễu bánh xe (Encoder)</span>
              <span className="num-val">{odomNoiseStd.toFixed(3)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={0.12}
              step={0.005}
              value={odomNoiseStd}
              onChange={(e) => setOdomNoiseStd(Number(e.target.value))}
            />
          </label>
          <label className="field-label">
            <div className="field-row">
              <span>Độ trượt (Wheel Slip)</span>
              <span className="num-val">{(slipBias * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min={-0.15}
              max={0.2}
              step={0.01}
              value={slipBias}
              onChange={(e) => setSlipBias(Number(e.target.value))}
            />
          </label>
          <label className="field-label">
            <div className="field-row">
              <span>Trôi Gyro IMU</span>
              <span className="num-val">{gyroBiasRps.toFixed(3)} rad/s</span>
            </div>
            <input
              type="range"
              min={-0.06}
              max={0.06}
              step={0.005}
              value={gyroBiasRps}
              onChange={(e) => setGyroBiasRps(Number(e.target.value))}
            />
          </label>
          <label className="field-label">
            <div className="field-row">
              <span>Tốc độ di chuyển</span>
              <span className="num-val">{robotSpeedMps.toFixed(2)} m/s</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.2}
              step={0.05}
              value={robotSpeedMps}
              onChange={(e) => setRobotSpeedMps(Number(e.target.value))}
            />
          </label>
        </div>

        <button
          className="btn btn-primary"
          style={{ width: "100%", padding: "8px 12px", justifyContent: "center", fontWeight: 600 }}
          disabled={running}
          onClick={() => runSlam()}
        >
          <Radar size={14} className={running ? "spin" : ""} />
          {running ? "Đang quét LiDAR & ghép bản đồ..." : "Chạy mô phỏng LiDAR & SLAM"}
        </button>

        <button
          className="btn"
          style={{ width: "100%", justifyContent: "center" }}
          disabled={!result}
          onClick={handleExportMap}
          title="Xuất ảnh nhị phân P5 .pgm + .yaml (ROS2 Nav2 map_server) và .sdf (Gazebo world 3D)"
        >
          <Download size={13} /> Xuất Map ROS2 (.pgm/.yaml) & .sdf
        </button>

        {errorMsg && (
          <div style={{ fontSize: 11, color: "#fca5a5", background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.4)", borderRadius: 6, padding: 8 }}>
            {errorMsg}
          </div>
        )}
      </aside>

      {/* Center Pane: KPIs + High-DPI RViz Canvas + Playback */}
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, background: "var(--bg-canvas)" }}>
        {/* 6 KPI Strip */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
            gap: 8,
            padding: "8px 12px",
            background: "var(--bg-surface)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          {[
            { label: "ATE Odom", value: result ? `${(result.metrics.ate_odom_rmse_m * 100).toFixed(1)} cm` : "--", color: "#f59e0b" },
            { label: "ATE SLAM", value: result ? `${(result.metrics.ate_slam_rmse_m * 100).toFixed(1)} cm` : "--", color: "#38bdf8" },
            {
              label: "Cải thiện",
              value: result ? `${result.metrics.ate_improvement_pct >= 0 ? "+" : ""}${result.metrics.ate_improvement_pct.toFixed(1)}%` : "--",
              color: result && result.metrics.ate_improvement_pct >= 0 ? "#22c55e" : "#f97316",
            },
            { label: "Độ phủ Map", value: result ? `${result.metrics.map_coverage_pct.toFixed(1)}%` : "--", color: "#e2e8f0" },
            {
              label: "Góc khuất",
              value: result ? `${result.occlusion.occluded_pct.toFixed(1)}%` : "--",
              color: result && result.occlusion.occluded_pct > 5 ? "#ef4444" : "#22c55e",
            },
            { label: "Quãng đường", value: result ? `${result.metrics.path_length_m.toFixed(1)} m` : "--", color: "#cbd5e1" },
          ].map((k) => (
            <div
              key={k.label}
              style={{
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
                borderRadius: 6,
                padding: "5px 9px",
              }}
            >
              <div style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>{k.label}</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: k.color, fontVariantNumeric: "tabular-nums" }}>{k.value}</div>
            </div>
          ))}
        </div>

        {/* Interactive Canvas */}
        <div ref={canvasWrapRef} style={{ flex: 1, position: "relative", minHeight: 260, overflow: "hidden" }}>
          <canvas
            ref={canvasRef}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            onMouseLeave={handleCanvasMouseUp}
            style={{
              display: "block",
              width: "100%",
              height: "100%",
              cursor: editTool === "obstacle" ? "crosshair" : editTool === "waypoint" ? "cell" : "default",
            }}
          />
          {/* Legend badge */}
          <div
            style={{
              position: "absolute",
              top: 10,
              right: 12,
              display: "flex",
              gap: 10,
              fontSize: 10.5,
              background: "rgba(17, 22, 31, 0.88)",
              border: "1px solid var(--border-subtle)",
              borderRadius: 6,
              padding: "4px 9px",
              color: "var(--text-secondary)",
            }}
          >
            <span><b style={{ color: "#22c55e" }}>--</b> Quỹ đạo thật</span>
            <span><b style={{ color: "#f59e0b" }}>--</b> Odometry nhiễu</span>
            <span><b style={{ color: "#38bdf8" }}>--</b> SLAM ghép tia</span>
            <span><b style={{ color: "#ef4444" }}>[]</b> Vùng khuất</span>
          </div>
          {editTool !== "view" && (
            <div
              style={{
                position: "absolute",
                top: 10,
                left: 12,
                fontSize: 11,
                background: "rgba(14, 116, 144, 0.25)",
                border: "1px solid rgba(56, 189, 248, 0.55)",
                color: "#e0f2fe",
                borderRadius: 6,
                padding: "4px 9px",
              }}
            >
              {editTool === "obstacle"
                ? "Kéo chuột trên bản đồ để vẽ thêm vật cản chữ nhật"
                : "Nhấp chuột trên bản đồ để nối thêm điểm Waypoint"}
            </div>
          )}
        </div>

        {/* Playback Controls */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 12px",
            background: "var(--bg-surface)",
            borderTop: "1px solid var(--border-subtle)",
            fontSize: 11.5,
          }}
        >
          <button
            className="btn btn-primary"
            style={{ padding: "4px 10px" }}
            disabled={!result || result.frames.length === 0}
            onClick={() => {
              if (!result) return;
              if (!playing && frameIdx >= result.frames.length - 1) {
                setFrameIdx(0);
              }
              setPlaying((p) => !p);
            }}
          >
            {playing ? <Pause size={12} /> : <Play size={12} />}
            {playing ? "Tạm dừng" : "Phát"}
          </button>
          <button
            className="btn"
            style={{ padding: "4px 8px" }}
            disabled={!result}
            onClick={() => {
              setPlaying(false);
              setFrameIdx(0);
            }}
          >
            <Square size={11} /> Dừng
          </button>
          <select
            className="select"
            style={{ width: 68, padding: "3px 5px" }}
            value={playSpeed}
            onChange={(e) => setPlaySpeed(Number(e.target.value))}
          >
            <option value={0.5}>0.5x</option>
            <option value={1}>1x</option>
            <option value={2}>2x</option>
          </select>
          <input
            type="range"
            style={{ flex: 1 }}
            min={0}
            max={Math.max(0, (result?.frames.length ?? 1) - 1)}
            value={frameIdx}
            onChange={(e) => {
              setPlaying(false);
              setFrameIdx(Number(e.target.value));
            }}
          />
          <span style={{ color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums", minWidth: 52, textAlign: "right" }}>
            {activeFrame ? `${activeFrame.t_s.toFixed(1)}s` : "0.0s"}
          </span>
          <span className="tool-divider" />
          <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
            <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} /> Grid
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
            <input type="checkbox" checked={showRays} onChange={(e) => setShowRays(e.target.checked)} /> Tia LiDAR
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
            <input type="checkbox" checked={showPaths} onChange={(e) => setShowPaths(e.target.checked)} /> Quỹ đạo
          </label>
        </div>
      </main>

      {/* Right Panel: Polar Occlusion Radar, ATE Comparison & ROS2 Bridge */}
      <aside
        className="sidebar"
        style={{
          width: 310,
          borderRight: "none",
          borderLeft: "1px solid var(--border-subtle)",
        }}
      >
        <div className="section-card">
          <div className="section-header">
            <span className="section-title">
              <Compass size={12} /> Radar góc khuất LiDAR 360
            </span>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 600,
                color: result && result.occlusion.occluded_pct > 0 ? "#fca5a5" : "#86efac",
              }}
            >
              {result ? `Thoáng ${result.occlusion.clear_pct.toFixed(0)}%` : "--"}
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <svg width="210" height="210" viewBox="0 0 210 210">
              <circle cx="105" cy="105" r="82" fill="rgba(34,197,94,0.12)" stroke="rgba(34,197,94,0.4)" strokeWidth="1.2" />
              <circle cx="105" cy="105" r="54" fill="none" stroke="rgba(148,163,184,0.22)" strokeDasharray="3 3" />
              <circle cx="105" cy="105" r="27" fill="none" stroke="rgba(148,163,184,0.2)" strokeDasharray="3 3" />
              <line x1="23" y1="105" x2="187" y2="105" stroke="rgba(148,163,184,0.18)" />
              <line x1="105" y1="23" x2="105" y2="187" stroke="rgba(148,163,184,0.18)" />
              {result?.occlusion.blocked_sectors.map((sec, idx) => (
                <path
                  key={`${sec.start_deg}_${idx}`}
                  d={buildPolarSectorPath(105, 105, 82, sec.start_deg, sec.end_deg)}
                  fill="rgba(239,68,68,0.48)"
                  stroke="#ef4444"
                  strokeWidth="1.2"
                >
                  <title>{`${sec.blocker_name}: ${sec.start_deg}° - ${sec.end_deg}°`}</title>
                </path>
              ))}
              <circle cx="105" cy="105" r="6" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.5" />
              <text x="190" y="108" fontSize="9.5" fill="#94a3b8">0°</text>
              <text x="98" y="16" fontSize="9.5" fill="#94a3b8">90°</text>
              <text x="2" y="108" fontSize="9.5" fill="#94a3b8">180°</text>
              <text x="94" y="201" fontSize="9.5" fill="#94a3b8">270°</text>
            </svg>
          </div>
          {result?.occlusion.blocked_sectors && result.occlusion.blocked_sectors.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {result.occlusion.blocked_sectors.map((s, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: 10.5,
                    color: "#fecaca",
                    background: "rgba(239,68,68,0.1)",
                    border: "1px solid rgba(239,68,68,0.3)",
                    borderRadius: 5,
                    padding: "3px 7px",
                  }}
                >
                  {s.blocker_name}: {s.start_deg}° - {s.end_deg}° (cách {s.min_dist_mm} mm)
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            {result?.occlusion.advisories.map((adv, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 6,
                  fontSize: 11,
                  color: result.occlusion.occluded_pct > 0 ? "#fde68a" : "#bbf7d0",
                  lineHeight: 1.35,
                }}
              >
                {result.occlusion.occluded_pct > 0 ? (
                  <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
                ) : (
                  <CheckCircle2 size={13} style={{ flexShrink: 0, marginTop: 1 }} />
                )}
                <span>{adv}</span>
              </div>
            ))}
          </div>
          {result && result.occlusion.occluded_pct > 2 && (
            <button
              className="btn btn-primary"
              style={{ marginTop: 4, fontSize: 10.5, padding: "5px 8px" }}
              disabled={running}
              onClick={handleSmartRaiseLidar}
            >
              <Sparkles size={12} /> Tự nâng LiDAR lên {suggestedLidarZmm} mm (hết khuất)
            </button>
          )}
        </div>

        <div className="section-card">
          <div className="section-header">
            <span className="section-title">So sánh sai số quỹ đạo (ATE)</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 11 }}>
            <div>
              <div className="field-row" style={{ marginBottom: 3 }}>
                <span style={{ color: "#fbbf24" }}>Odometry thuần (RMSE)</span>
                <span className="num-val">{result ? `${(result.metrics.ate_odom_rmse_m * 100).toFixed(2)} cm` : "--"}</span>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: "var(--bg-input)", overflow: "hidden" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${result ? Math.min(100, (result.metrics.ate_odom_rmse_m / maxBarErr) * 100) : 0}%`,
                    background: "linear-gradient(90deg, #d97706, #fbbf24)",
                  }}
                />
              </div>
            </div>
            <div>
              <div className="field-row" style={{ marginBottom: 3 }}>
                <span style={{ color: "#38bdf8" }}>Scan-Matching SLAM (RMSE)</span>
                <span className="num-val">{result ? `${(result.metrics.ate_slam_rmse_m * 100).toFixed(2)} cm` : "--"}</span>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: "var(--bg-input)", overflow: "hidden" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${result ? Math.min(100, (result.metrics.ate_slam_rmse_m / maxBarErr) * 100) : 0}%`,
                    background: "linear-gradient(90deg, #0284c7, #38bdf8)",
                  }}
                />
              </div>
            </div>
            {result && (
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, color: "var(--text-secondary)" }}>
                <span>Max Odom: {(result.metrics.max_odom_err_m * 100).toFixed(1)} cm</span>
                <span>Max SLAM: {(result.metrics.max_slam_err_m * 100).toFixed(1)} cm</span>
              </div>
            )}
          </div>
        </div>

        <div className="section-card" style={{ flex: 1, minHeight: 220 }}>
          <div className="section-header">
            <span className="section-title">
              <Terminal size={12} /> ROS2 Bridge (RViz2 Live)
            </span>
            <button
              className="btn"
              style={{ padding: "2px 6px", fontSize: 10.5 }}
              onClick={handleCopyRosJson}
              title="Sao chép JSON mẫu"
            >
              {copiedRos ? <Check size={10} /> : <Copy size={10} />}
              {copiedRos ? "Đã chép" : "Chép"}
            </button>
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            <input
              className="input"
              style={{ flex: 1, fontSize: 10.5, padding: "3px 6px" }}
              value={rosWsUrl}
              onChange={(e) => setRosWsUrl(e.target.value)}
              placeholder="ws://127.0.0.1:9090"
            />
            <button
              className="btn"
              style={{
                padding: "3px 7px",
                fontSize: 10.5,
                borderColor: rosStatus === "connected" ? "#22c55e" : rosStatus === "error" ? "#ef4444" : "#334155",
                color: rosStatus === "connected" ? "#86efac" : rosStatus === "error" ? "#fca5a5" : "#cbd5e1",
              }}
              onClick={handleToggleRosWs}
            >
              {rosStatus === "connected" ? "Ngắt" : rosStatus === "connecting" ? "Đang nối..." : "Kết nối"}
            </button>
          </div>
          <div style={{ fontSize: 10, color: rosStatus === "connected" ? "#86efac" : rosStatus === "error" ? "#fca5a5" : "#94a3b8" }}>
            {rosStatus === "connected"
              ? "Đang nhận dữ liệu thật trực tiếp từ ROS2 rosbridge_suite"
              : rosStatus === "error"
                ? "Chưa kết nối được rosbridge — đang hiển thị khung xem trước từ dữ liệu mô phỏng Tab 7"
                : "Chưa kết nối ROS2 ngoài — đang xem trước gói tin từ bản đồ Tab 7"}
          </div>
          <div className="segmented" style={{ width: "100%" }}>
            {(["scan", "odom", "cmd_vel"] as RosTopicTab[]).map((t) => (
              <button
                key={t}
                className={`seg-btn ${rosTab === t ? "active" : ""}`}
                style={{ flex: 1, justifyContent: "center", fontSize: 10.5, padding: "3px 5px" }}
                onClick={() => setRosTab(t)}
              >
                /{t}
              </button>
            ))}
          </div>
          <pre
            style={{
              margin: 0,
              padding: 8,
              borderRadius: 6,
              background: "var(--bg-input)",
              border: "1px solid var(--border-subtle)",
              color: "#cbd5e1",
              fontSize: 10,
              lineHeight: 1.38,
              overflow: "auto",
              flex: 1,
              maxHeight: 220,
              fontFamily: "Consolas, Monaco, monospace",
            }}
          >
            {rosPayloadText}
          </pre>
        </div>
      </aside>
    </div>
  );
}
