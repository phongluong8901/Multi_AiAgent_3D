import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  CircuitBoard,
  Cpu,
  Download,
  Layers,
  Maximize2,
  MousePointer2,
  Plus,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  Sliders,
  Trash2,
  Undo2,
  Redo2,
  Waypoints,
  Zap,
} from "lucide-react";
import type { AssemblySceneItem, AssemblyWireRoute } from "../types/robocad";
import { API_BASE, saveExportBlob } from "../utils/desktopBridge";
import {
  PcbViewport3D,
  SOLDERMASK_COLORS,
  type SolderMaskFinish,
} from "./PcbViewport3D";

interface PcbPin {
  num: string;
  name: string;
  x: number;
  y: number;
  drill_mm: number;
  pad_mm: number;
  pad_type?: "smd" | "tht";
  net: string;
}

interface PcbComponent {
  ref: string;
  catalog_key: string;
  label: string;
  footprint: string;
  lcsc: string;
  pad_type?: "smd" | "tht";
  x_mm: number;
  y_mm: number;
  rot_deg: number;
  w_mm: number;
  h_mm: number;
  height_mm: number;
  color: string;
  logic_v: number;
  pins: PcbPin[];
}

interface PcbNet {
  name: string;
  color: string;
  is_power: boolean;
  current_a: number;
  nodes: Array<{ ref: string; pin: string; pin_name: string; x_mm: number; y_mm: number }>;
}

interface PcbTrack {
  net: string;
  layer: "F.Cu" | "B.Cu";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width_mm: number;
  color: string;
  manual?: boolean;
}

interface PcbVia {
  net: string;
  x_mm: number;
  y_mm: number;
  drill_mm: number;
  outer_mm: number;
}

interface PcbIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
  ref?: string;
  x_mm?: number;
  y_mm?: number;
}

interface PcbDocument {
  board_name: string;
  width_mm: number;
  height_mm: number;
  copper_oz: number;
  temp_rise_c: number;
  layer_count?: number;
  router_backend?: string;
  route_time_ms?: number;
  gnd_pour?: boolean;
  layers: string[];
  components: PcbComponent[];
  mounting_holes: Array<{ id: string; x_mm: number; y_mm: number; drill_mm: number; pad_mm: number }>;
  nets: PcbNet[];
  tracks: PcbTrack[];
  vias: PcbVia[];
  ratsnest?: Array<{ net: string; x1: number; y1: number; x2: number; y2: number }>;
  erc_drc?: {
    erc_issues: PcbIssue[];
    drc_issues: PcbIssue[];
    error_count: number;
    warning_count: number;
    fab_ready: boolean;
    summary: string;
  };
}

interface CatalogItem {
  key: string;
  label: string;
  footprint: string;
  lcsc: string;
  w_mm: number;
  h_mm: number;
  height_mm: number;
  logic_v: number;
  color: string;
  pad_type: "smd" | "tht";
  pins: PcbPin[];
}

interface Ipc2221Result {
  recommended_width_mm: number;
  min_width_mm: number;
  voltage_drop_v: number;
  power_loss_w: number;
  estimated_temp_rise_c: number;
  verdict: string;
}

interface Ipc2141Result {
  target_z_ohm: number;
  achieved_z_ohm: number;
  recommended_width_mm: number;
  recommended_gap_mm: number;
  stackup: string;
  within_tolerance: boolean;
}

interface Props {
  assemblyItems: AssemblySceneItem[];
  assemblyWires: AssemblyWireRoute[];
  initialDoc?: Record<string, unknown> | null;
  onDocChange?: (doc: Record<string, unknown> | null) => void;
  onStatus: (msg: string) => void;
}

type PcbViewMode = "pcb_2d" | "schematic" | "preview_3d";
type PcbTool = "select" | "route_f" | "route_b";

const PRESET_OPTIONS = [
  { id: "rover_esp32_dual_motor", label: "Rover AMR (ESP32-S3 + TB6612 + LiDAR)" },
  { id: "quadruped_bus_servo_pdb", label: "PDB Robot 4 chân (Bus Servo + E-Stop)" },
  { id: "arm_stm32_can_controller", label: "Cánh tay Robot (STM32 + CAN Bus)" },
];

const COMMON_NETS = [
  "VBAT_RAW", "VBAT_FUSED", "VBAT_PROT", "5V", "3V3", "GND",
  "I2C_SDA", "I2C_SCL", "UART_TX", "UART_RX",
  "CAN_TX", "CAN_RX", "CAN_H", "CAN_L",
  "PWM_1", "PWM_2", "PWM_3", "PWM_4", "MOT_L", "MOT_R", "ESTOP_SIG",
];

function pinWorldXY(comp: PcbComponent, pin: PcbPin): [number, number] {
  const rad = (comp.rot_deg * Math.PI) / 180;
  const ca = Math.cos(rad);
  const sa = Math.sin(rad);
  return [comp.x_mm + pin.x * ca - pin.y * sa, comp.y_mm + pin.x * sa + pin.y * ca];
}

/** Authentic IEEE/IEC Schematic Symbol SVG Renderer */
function SchematicSymbol({
  comp,
  x,
  y,
  selected,
  activeNet,
  isDark,
  onSelectComp,
  onSelectNet,
}: {
  comp: PcbComponent;
  x: number;
  y: number;
  selected: boolean;
  activeNet: string | null;
  isDark: boolean;
  onSelectComp: () => void;
  onSelectNet: (net: string) => void;
}) {
  const fg = isDark ? "#e2e8f0" : "#0f172a";
  const bodyBg = isDark ? "#111827" : "#fefce8";
  const stroke = selected ? "#38bdf8" : fg;
  const pinColor = isDark ? "#4ade80" : "#15803d";
  const k = comp.catalog_key;

  const isTwoPinPassive =
    k === "res_pullup" || k === "cap_decouple" || k === "cap_bulk" || k === "fuse_poly" || k === "tvs_diode";

  if (isTwoPinPassive) {
    const p0 = comp.pins[0];
    const p1 = comp.pins[1];
    return (
      <g transform={`translate(${x}, ${y})`} style={{ cursor: "pointer" }} onClick={onSelectComp}>
        {/* Lead wires */}
        <line x1={0} y1={28} x2={34} y2={28} stroke={pinColor} strokeWidth={1.6} />
        <line x1={82} y1={28} x2={116} y2={28} stroke={pinColor} strokeWidth={1.6} />
        {/* Real Electronic Symbol */}
        {k === "res_pullup" && (
          <polyline
            points="34,28 40,20 46,36 52,20 58,36 64,20 70,36 76,20 82,28"
            fill="none"
            stroke={stroke}
            strokeWidth={2}
          />
        )}
        {(k === "cap_decouple" || k === "cap_bulk") && (
          <>
            <line x1={34} y1={28} x2={53} y2={28} stroke={stroke} strokeWidth={1.8} />
            <line x1={53} y1={14} x2={53} y2={42} stroke={stroke} strokeWidth={2.4} />
            <line x1={63} y1={14} x2={63} y2={42} stroke={stroke} strokeWidth={2.4} />
            <line x1={63} y1={28} x2={82} y2={28} stroke={stroke} strokeWidth={1.8} />
            {k === "cap_bulk" && <text x={45} y={19} fontSize={10} fontWeight={700} fill={stroke}>+</text>}
          </>
        )}
        {k === "fuse_poly" && (
          <>
            <rect x={38} y={20} width={40} height={16} fill={bodyBg} stroke={stroke} strokeWidth={1.8} />
            <path d="M 38 28 Q 48 16 58 28 T 78 28" fill="none" stroke={stroke} strokeWidth={1.6} />
          </>
        )}
        {k === "tvs_diode" && (
          <>
            <line x1={34} y1={28} x2={82} y2={28} stroke={stroke} strokeWidth={1.6} />
            <polygon points="48,18 48,38 66,28" fill={stroke} />
            <polyline points="62,17 66,20 66,36 70,39" fill="none" stroke={stroke} strokeWidth={2} />
          </>
        )}
        {/* Net Labels */}
        {p0 && (
          <g onClick={(e) => { e.stopPropagation(); onSelectNet(p0.net); }}>
            <rect x={-4} y={12} width={34} height={12} rx={2} fill={activeNet === p0.net ? "#38bdf8" : "transparent"} />
            <text x={0} y={21} fontSize={8} fontWeight={700} fill={activeNet === p0.net ? "#090f1d" : "#0284c7"}>{p0.net}</text>
          </g>
        )}
        {p1 && (
          <g onClick={(e) => { e.stopPropagation(); onSelectNet(p1.net); }}>
            <rect x={84} y={12} width={38} height={12} rx={2} fill={activeNet === p1.net ? "#38bdf8" : "transparent"} />
            <text x={86} y={21} fontSize={8} fontWeight={700} fill={activeNet === p1.net ? "#090f1d" : "#0284c7"}>{p1.net}</text>
          </g>
        )}
        <text x={58} y={53} textAnchor="middle" fontSize={10} fontWeight={700} fill={fg}>{comp.ref}</text>
        <text x={58} y={64} textAnchor="middle" fontSize={8} fill={isDark ? "#94a3b8" : "#475569"}>{comp.label.slice(0, 22)}</text>
      </g>
    );
  }

  // IC / Connector / Module Box with protruding numbered pins & Net Flags
  const leftPins = comp.pins.filter((p) => p.x <= 0);
  const rightPins = comp.pins.filter((p) => p.x > 0);
  const rows = Math.max(leftPins.length, rightPins.length, 2);
  const boxH = Math.max(48, 22 + rows * 15);
  const boxW = 112;

  return (
    <g transform={`translate(${x}, ${y})`} style={{ cursor: "pointer" }} onClick={onSelectComp}>
      <rect x={44} y={14} width={boxW} height={boxH} rx={2} fill={bodyBg} stroke={stroke} strokeWidth={selected ? 2.4 : 1.7} />
      <text x={44} y={9} fontSize={10} fontWeight={700} fill={stroke}>{comp.ref}</text>
      <text x={44 + boxW} y={9} textAnchor="end" fontSize={8} fill={isDark ? "#94a3b8" : "#475569"}>{comp.lcsc}</text>
      <text x={44 + boxW * 0.5} y={14 + boxH + 11} textAnchor="middle" fontSize={8.5} fontWeight={600} fill={fg}>
        {comp.label.slice(0, 24)}
      </text>

      {leftPins.map((p, idx) => {
        const py = 28 + idx * 15;
        const hi = activeNet === p.net;
        return (
          <g key={`lp_${p.num}`} onClick={(e) => { e.stopPropagation(); onSelectNet(p.net); }}>
            <line x1={8} y1={py} x2={44} y2={py} stroke={hi ? "#38bdf8" : pinColor} strokeWidth={hi ? 2.4 : 1.4} />
            <circle cx={8} cy={py} r={2} fill={hi ? "#38bdf8" : pinColor} />
            <text x={40} y={py - 2.5} textAnchor="end" fontSize={7.2} fill={isDark ? "#94a3b8" : "#475569"}>{p.num}</text>
            <text x={48} y={py + 3} fontSize={8} fontWeight={600} fill={fg}>{p.name}</text>
            <text x={5} y={py + 3} textAnchor="end" fontSize={7.2} fontWeight={700} fill={hi ? "#38bdf8" : "#dc2626"}>{p.net}</text>
          </g>
        );
      })}
      {rightPins.map((p, idx) => {
        const py = 28 + idx * 15;
        const hi = activeNet === p.net;
        return (
          <g key={`rp_${p.num}`} onClick={(e) => { e.stopPropagation(); onSelectNet(p.net); }}>
            <line x1={44 + boxW} y1={py} x2={44 + boxW + 36} y2={py} stroke={hi ? "#38bdf8" : pinColor} strokeWidth={hi ? 2.4 : 1.4} />
            <circle cx={44 + boxW + 36} cy={py} r={2} fill={hi ? "#38bdf8" : pinColor} />
            <text x={48 + boxW} y={py - 2.5} fontSize={7.2} fill={isDark ? "#94a3b8" : "#475569"}>{p.num}</text>
            <text x={44 + boxW - 4} y={py + 3} textAnchor="end" fontSize={8} fontWeight={600} fill={fg}>{p.name}</text>
            <text x={44 + boxW + 39} y={py + 3} fontSize={7.2} fontWeight={700} fill={hi ? "#38bdf8" : "#0284c7"}>{p.net}</text>
          </g>
        );
      })}
    </g>
  );
}

export function TabPcbWorkspace({ assemblyItems, assemblyWires, initialDoc = null, onDocChange, onStatus }: Props) {
  const [viewMode, setViewMode] = useState<PcbViewMode>("pcb_2d");
  const [presetId, setPresetId] = useState<string>("rover_esp32_dual_motor");
  const [doc, setDocState] = useState<PcbDocument | null>(() =>
    initialDoc && typeof initialDoc === "object" && Array.isArray((initialDoc as { components?: unknown }).components)
      ? (initialDoc as unknown as PcbDocument)
      : null
  );
  const [undoStack, setUndoStack] = useState<PcbDocument[]>([]);
  const [redoStack, setRedoStack] = useState<PcbDocument[]>([]);
  const [layerCount, setLayerCount] = useState<2 | 4>(() =>
    (initialDoc as { layer_count?: number } | null)?.layer_count === 4 ? 4 : 2
  );
  const [impTargetZ, setImpTargetZ] = useState<number>(90);
  const [impMode, setImpMode] = useState<string>("diff_microstrip");
  const [impResult, setImpResult] = useState<Ipc2141Result | null>(null);

  const setDoc = useCallback(
    (next: PcbDocument | null, pushHistory = false) => {
      setDocState((prev) => {
        if (pushHistory && prev && next) {
          setUndoStack((st) => [...st.slice(-24), structuredClone(prev)]);
          setRedoStack([]);
        }
        return next;
      });
      onDocChange?.(next ? (next as unknown as Record<string, unknown>) : null);
    },
    [onDocChange]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((st) => {
      if (st.length === 0) return st;
      const prevDoc = st[st.length - 1];
      if (doc) setRedoStack((r) => [...r.slice(-24), structuredClone(doc)]);
      setDocState(prevDoc);
      onDocChange?.(prevDoc as unknown as Record<string, unknown>);
      return st.slice(0, -1);
    });
  }, [doc, onDocChange]);

  const handleRedo = useCallback(() => {
    setRedoStack((st) => {
      if (st.length === 0) return st;
      const nextDoc = st[st.length - 1];
      if (doc) setUndoStack((u) => [...u.slice(-24), structuredClone(doc)]);
      setDocState(nextDoc);
      onDocChange?.(nextDoc as unknown as Record<string, unknown>);
      return st.slice(0, -1);
    });
  }, [doc, onDocChange]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [addCatalogKey, setAddCatalogKey] = useState<string>("res_pullup");
  const [loading, setLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  const [boardW, setBoardW] = useState<number>(100);
  const [boardH, setBoardH] = useState<number>(75);
  const [copperOz, setCopperOz] = useState<number>(1);
  const [tempRise, setTempRise] = useState<number>(20);
  const [finish, setFinish] = useState<SolderMaskFinish>("green");
  const [view3D, setView3D] = useState<"iso" | "top" | "bottom">("iso");
  const [view3DTick, setView3DTick] = useState<number>(0);
  const [schDark, setSchDark] = useState<boolean>(false);

  // Layer Manager state
  const [tool, setTool] = useState<PcbTool>("select");
  const [gridMm, setGridMm] = useState<number>(1.0);
  const [showFCu, setShowFCu] = useState<boolean>(true);
  const [showBCu, setShowBCu] = useState<boolean>(true);
  const [showGndPour, setShowGndPour] = useState<boolean>(true);
  const [showSilk, setShowSilk] = useState<boolean>(true);
  const [showVias, setShowVias] = useState<boolean>(true);
  const [showCourtyard, setShowCourtyard] = useState<boolean>(true);
  const [showRatsnest, setShowRatsnest] = useState<boolean>(true);
  const [showDrc, setShowDrc] = useState<boolean>(true);

  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [selectedNet, setSelectedNet] = useState<string | null>(null);
  const [routeStart, setRouteStart] = useState<{ net: string; x: number; y: number } | null>(null);
  const [cursorMm, setCursorMm] = useState<[number, number]>([0, 0]);

  // Smooth Pan & Zoom state for PCB 2D Canvas
  const [zoom, setZoom] = useState<number>(6.2);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 80, y: 55 });
  const panRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const dragRef = useRef<{ ref: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const svgWrapRef = useRef<HTMLDivElement | null>(null);

  // IPC-2221 Calculator state
  const [ipcCurrent, setIpcCurrent] = useState<number>(6.0);
  const [ipcLength, setIpcLength] = useState<number>(60.0);
  const [ipcResult, setIpcResult] = useState<Ipc2221Result | null>(null);

  const fitBoardToView = useCallback((bw: number, bh: number) => {
    const el = svgWrapRef.current;
    const cw = el?.clientWidth ?? 780;
    const ch = el?.clientHeight ?? 540;
    const z = Math.min((cw - 90) / bw, (ch - 90) / bh);
    setZoom(Math.max(2.5, Math.min(18, z)));
    setPan({ x: (cw - bw * z) * 0.5, y: (ch - bh * z) * 0.5 });
  }, []);

  const loadFromAssembly = useCallback(
    async (usePreset?: string) => {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/pcb/from-assembly`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assembly_items: usePreset ? null : assemblyItems,
            preset_id: usePreset || null,
            board_w_mm: usePreset ? null : boardW,
            board_h_mm: usePreset ? null : boardH,
            copper_oz: copperOz,
            temp_rise_c: tempRise,
          }),
        });
        if (!res.ok) throw new Error(await res.text());
        const data: PcbDocument = await res.json();
        setDoc(data);
        setBoardW(data.width_mm);
        setBoardH(data.height_mm);
        setSelectedRef(null);
        setRouteStart(null);
        setTimeout(() => fitBoardToView(data.width_mm, data.height_mm), 40);
        onStatus(
          `[INFO] PCB '${data.board_name}': ${data.components.length} linh kiện, ${data.tracks.length} đoạn mạch 45 deg, ${data.vias.length} via`
        );
      } catch (err) {
        onStatus(`[ERROR] Lỗi tạo bo PCB: ${String(err)}`);
      } finally {
        setLoading(false);
      }
    },
    [assemblyItems, boardW, boardH, copperOz, tempRise, fitBoardToView, onStatus]
  );

  const reRouteAndCheck = useCallback(
    async (nextDoc: PcbDocument) => {
      try {
        const res = await fetch(`${API_BASE}/api/pcb/route-and-check`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ doc: { ...nextDoc, layer_count: layerCount, gnd_pour: showGndPour } }),
        });
        if (!res.ok) throw new Error(await res.text());
        setDoc(await res.json(), true);
      } catch (err) {
        onStatus(`[ERROR] Lỗi auto-route / DRC: ${String(err)}`);
      }
    },
    [showGndPour, layerCount, onStatus, setDoc]
  );

  useEffect(() => {
    fetch(`${API_BASE}/api/pcb/impedance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target_z_ohm: impTargetZ, mode: impMode, layer_count: layerCount, copper_oz: copperOz }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setImpResult(d))
      .catch(() => {});
  }, [impTargetZ, impMode, layerCount, copperOz]);

  useEffect(() => {
    fetch(`${API_BASE}/api/pcb/catalog`)
      .then((r) => r.json())
      .then((d) => setCatalog(d.catalog || []))
      .catch(() => {});
    if (!doc) {
      loadFromAssembly(assemblyItems.length > 0 ? undefined : "rover_esp32_dual_motor");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/api/pcb/ipc2221`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current_a: ipcCurrent, copper_oz: copperOz, temp_rise_c: tempRise, length_mm: ipcLength }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setIpcResult(d))
      .catch(() => {});
  }, [ipcCurrent, ipcLength, copperOz, tempRise]);

  // Keyboard shortcuts: R rotate, Del delete, Esc cancel route
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (ev.key === "Escape") {
        setRouteStart(null);
        setTool("select");
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
        ev.preventDefault();
        handleUndo();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
        ev.preventDefault();
        handleRedo();
      } else if ((ev.key === "r" || ev.key === "R") && selectedRef && doc) {
        const next: PcbDocument = {
          ...doc,
          components: doc.components.map((c) => (c.ref === selectedRef ? { ...c, rot_deg: (c.rot_deg + 90) % 360 } : c)),
        };
        setDoc(next);
        reRouteAndCheck(next);
      } else if ((ev.key === "Delete" || ev.key === "Backspace") && selectedRef && doc) {
        const next: PcbDocument = {
          ...doc,
          components: doc.components.filter((c) => c.ref !== selectedRef),
        };
        setSelectedRef(null);
        setDoc(next);
        reRouteAndCheck(next);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedRef, doc, reRouteAndCheck]);

  const handleAddComponent = () => {
    if (!doc) return;
    const item = catalog.find((c) => c.key === addCatalogKey);
    if (!item) return;
    const prefix = item.key.startsWith("res") ? "R" : item.key.startsWith("cap") ? "C" : item.key.startsWith("fuse") ? "F" : item.key.includes("header") || item.key.includes("port") || item.key.includes("term") || item.key.includes("xt60") ? "J" : "U";
    let idx = 1;
    const existing = new Set(doc.components.map((c) => c.ref));
    while (existing.has(`${prefix}${idx}`)) idx++;
    const newComp: PcbComponent = {
      ref: `${prefix}${idx}`,
      catalog_key: item.key,
      label: item.label,
      footprint: item.footprint,
      lcsc: item.lcsc,
      pad_type: item.pad_type,
      x_mm: Number((doc.width_mm * 0.5).toFixed(1)),
      y_mm: Number((doc.height_mm * 0.5).toFixed(1)),
      rot_deg: 0,
      w_mm: item.w_mm,
      h_mm: item.h_mm,
      height_mm: item.height_mm,
      color: item.color,
      logic_v: item.logic_v,
      pins: item.pins.map((p) => ({ ...p })),
    };
    const next = { ...doc, components: [...doc.components, newComp] };
    setSelectedRef(newComp.ref);
    setDoc(next);
    reRouteAndCheck(next);
    onStatus(`[INFO] Đã thêm linh kiện ${newComp.ref} (${item.label}) vào giữa bo`);
  };

  const handleExportPack = useCallback(async () => {
    if (!doc) return;
    setExporting(true);
    try {
      const res = await fetch(`${API_BASE}/api/pcb/export-pack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doc: { ...doc, gnd_pour: showGndPour }, filename: doc.board_name || "robocad_pcb" }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      const bin = window.atob(data.content_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      await saveExportBlob(new Blob([bytes], { type: "application/zip" }), data.filename);
      onStatus(`[SUCCESS] Đã xuất gói JLCPCB/KiCad: ${data.filename} (${data.files.length} tệp)`);
    } catch (err) {
      onStatus(`[ERROR] Lỗi xuất Gerber/KiCad: ${String(err)}`);
    } finally {
      setExporting(false);
    }
  }, [doc, showGndPour, onStatus]);

  const selectedComp = useMemo(
    () => doc?.components.find((c) => c.ref === selectedRef) ?? null,
    [doc, selectedRef]
  );

  const maskColor = SOLDERMASK_COLORS[finish];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "256px 1fr 242px", height: "100%", overflow: "hidden", background: "#080c14", color: "#e2e8f0" }}>
      {/* LEFT PANE: Presets, Add Component, IPC-2221, ERC/DRC & Export */}
      <aside style={{ borderRight: "1px solid #1e293b", padding: 10, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8, background: "#0c1220" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <CircuitBoard size={16} color="#22c55e" />
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#f8fafc" }}>ECAD &amp; PCB Suite</div>
            <div style={{ fontSize: 9.5, color: "#94a3b8" }}>45 deg • GND Pour • KiCad • Gerber</div>
          </div>
        </div>

        {/* Sync / Preset */}
        <div className="section-card" style={{ gap: 5, padding: 8 }}>
          <button
            className="btn"
            style={{ width: "100%", justifyContent: "center", fontSize: 10.5, borderColor: "#22c55e", color: "#86efac", background: "rgba(34,197,94,0.12)" }}
            disabled={loading}
            onClick={() => loadFromAssembly(undefined)}
          >
            <RefreshCw size={11} /> Đồng bộ Tab 3 ({assemblyItems.length}/{assemblyWires.length})
          </button>
          <select className="select" value={presetId} onChange={(e) => { setPresetId(e.target.value); loadFromAssembly(e.target.value); }}>
            {PRESET_OPTIONS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
            <label className="field-label"><span>Rộng (mm)</span><input type="number" className="input" value={boardW} onChange={(e) => setBoardW(Number(e.target.value) || 80)} /></label>
            <label className="field-label"><span>Cao (mm)</span><input type="number" className="input" value={boardH} onChange={(e) => setBoardH(Number(e.target.value) || 60)} /></label>
            <label className="field-label"><span>Đồng (oz)</span><select className="select" value={copperOz} onChange={(e) => setCopperOz(Number(e.target.value))}><option value={1}>1 oz</option><option value={2}>2 oz</option></select></label>
            <label className="field-label"><span>Mặt nạ</span><select className="select" value={finish} onChange={(e) => setFinish(e.target.value as SolderMaskFinish)}>{Object.entries(SOLDERMASK_COLORS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          </div>
          {doc && (
            <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center", fontSize: 10.5 }} onClick={() => reRouteAndCheck({ ...doc, width_mm: boardW, height_mm: boardH, copper_oz: copperOz, temp_rise_c: tempRise })}>
              <Zap size={11} /> Auto-Route A* &amp; DRC
            </button>
          )}
          {doc?.router_backend && (
            <div style={{ fontSize: 9.2, color: doc.router_backend === "rust_astar_native" ? "#86efac" : "#94a3b8", textAlign: "center" }}>
              {doc.router_backend === "rust_astar_native" ? "Rust Native A*" : "Python A*"} • {doc.route_time_ms ?? 0} ms
            </div>
          )}
        </div>

        {/* Add Component from Catalog */}
        <div className="section-card" style={{ gap: 5, padding: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#93c5fd" }}>THƯ VIỆN LINH KIỆN ({catalog.length})</div>
          <div style={{ display: "flex", gap: 4 }}>
            <select className="select" style={{ flex: 1 }} value={addCatalogKey} onChange={(e) => setAddCatalogKey(e.target.value)}>
              {catalog.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
            <button className="btn" style={{ padding: "3px 7px" }} onClick={handleAddComponent} title="Thêm linh kiện lên bo">
              <Plus size={12} />
            </button>
          </div>
        </div>

        {/* IPC-2221 Calculator */}
        <div className="section-card" style={{ gap: 5, padding: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, fontWeight: 700, color: "#fbbf24" }}>
            <Sliders size={11} /> IPC-2221 ĐỘ RỘNG ĐƯỜNG ĐỒNG
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
            <label className="field-label"><span>I (A)</span><input type="number" step="0.5" className="input" value={ipcCurrent} onChange={(e) => setIpcCurrent(Number(e.target.value) || 0.5)} /></label>
            <label className="field-label"><span>L (mm)</span><input type="number" step="5" className="input" value={ipcLength} onChange={(e) => setIpcLength(Number(e.target.value) || 10)} /></label>
            <label className="field-label"><span>dT (C)</span><input type="number" step="5" className="input" value={tempRise} onChange={(e) => setTempRise(Number(e.target.value) || 20)} /></label>
          </div>
          {ipcResult && (
            <div style={{ fontSize: 10, color: "#cbd5e1", background: "#080c14", padding: 5, borderRadius: 4, border: "1px solid #1e293b", lineHeight: 1.45 }}>
              Rộng chuẩn: <b style={{ color: "#38bdf8" }}>{ipcResult.recommended_width_mm} mm</b> | dV: <b>{ipcResult.voltage_drop_v} V</b><br />
              Tổn hao: <b>{ipcResult.power_loss_w} W</b> | +{ipcResult.estimated_temp_rise_c} C ({ipcResult.verdict})
            </div>
          )}
        </div>

        {/* Stackup 2/4 Layers + IPC-2141 Impedance + Undo/Redo */}
        <div className="section-card" style={{ gap: 5, padding: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: "#38bdf8" }}>STACKUP &amp; IPC-2141</span>
            <div style={{ display: "flex", gap: 3 }}>
              <button className="tool-btn" disabled={undoStack.length === 0} onClick={handleUndo} title="Hoàn tác (Ctrl+Z)"><Undo2 size={11} /></button>
              <button className="tool-btn" disabled={redoStack.length === 0} onClick={handleRedo} title="Làm lại (Ctrl+Y)"><Redo2 size={11} /></button>
            </div>
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            {([2, 4] as const).map((lc) => (
              <button
                key={lc}
                className={`btn ${layerCount === lc ? "btn-primary" : ""}`}
                style={{ flex: 1, fontSize: 10, justifyContent: "center", padding: "3px 4px" }}
                onClick={() => {
                  setLayerCount(lc);
                  if (doc) reRouteAndCheck({ ...doc, layer_count: lc });
                }}
              >
                {lc} Lớp {lc === 4 ? "(GND/PWR)" : ""}
              </button>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
            <select className="select" style={{ fontSize: 9.5 }} value={impMode} onChange={(e) => setImpMode(e.target.value)}>
              <option value="diff_microstrip">Diff Microstrip</option>
              <option value="single_microstrip">Single Microstrip</option>
              <option value="diff_stripline">Diff Stripline</option>
            </select>
            <select className="select" style={{ fontSize: 9.5 }} value={impTargetZ} onChange={(e) => setImpTargetZ(Number(e.target.value))}>
              <option value={50}>50 Ohm (RF)</option>
              <option value={90}>90 Ohm (USB)</option>
              <option value={100}>100 Ohm (Eth)</option>
              <option value={120}>120 Ohm (CAN)</option>
            </select>
          </div>
          {impResult && (
            <div style={{ fontSize: 9.5, color: "#cbd5e1", background: "#080c14", padding: 5, borderRadius: 4, border: "1px solid #1e293b", lineHeight: 1.45 }}>
              W=<b>{impResult.recommended_width_mm}mm</b> | S=<b>{impResult.recommended_gap_mm}mm</b> -&gt; <b>{impResult.achieved_z_ohm} Ohm</b>
            </div>
          )}
        </div>

        {/* ERC / DRC Report */}
        {doc?.erc_drc && (
          <div style={{ background: "#111827", border: `1px solid ${doc.erc_drc.fab_ready ? "#15803d" : "#b91c1c"}`, borderRadius: 7, padding: 8, display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10.5, fontWeight: 700, color: doc.erc_drc.fab_ready ? "#86efac" : "#fca5a5" }}>
              {doc.erc_drc.fab_ready ? <CheckCircle2 size={12} /> : <ShieldAlert size={12} />}
              ERC/DRC: {doc.erc_drc.error_count} lỗi, {doc.erc_drc.warning_count} cảnh báo
            </div>
            <div style={{ maxHeight: 120, overflowY: "auto", display: "flex", flexDirection: "column", gap: 3 }}>
              {[...doc.erc_drc.erc_issues, ...doc.erc_drc.drc_issues].length === 0 ? (
                <div style={{ fontSize: 10, color: "#86efac" }}>Đạt chuẩn sản xuất JLCPCB 2 lớp.</div>
              ) : (
                [...doc.erc_drc.erc_issues, ...doc.erc_drc.drc_issues].map((iss, i) => (
                  <div key={i} style={{ fontSize: 9.5, padding: "3px 5px", borderRadius: 3, background: iss.severity === "error" ? "rgba(239,68,68,0.16)" : "rgba(245,158,11,0.12)", color: iss.severity === "error" ? "#fca5a5" : "#fde68a", display: "flex", gap: 4 }}>
                    <AlertTriangle size={10} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span><b>{iss.code}:</b> {iss.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <button className="btn btn-primary" disabled={!doc || exporting} onClick={handleExportPack} style={{ width: "100%", justifyContent: "center", padding: "8px 8px", fontSize: 11, fontWeight: 700 }}>
          <Download size={12} /> {exporting ? "Đang xuất..." : "Xuất JLCPCB / KiCad (.zip)"}
        </button>
      </aside>

      {/* CENTER FULL-VIEWPORT ECAD WORKSPACE */}
      <main style={{ display: "flex", flexDirection: "column", overflow: "hidden", position: "relative" }}>
        {/* Top Toolbar */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 10px", borderBottom: "1px solid #1e293b", background: "#0c1220", gap: 8, flexWrap: "wrap" }}>
          <div className="segmented">
            <button className={`seg-btn ${viewMode === "pcb_2d" ? "active" : ""}`} onClick={() => setViewMode("pcb_2d")}><Layers size={12} /> Layout PCB 2 lớp</button>
            <button className={`seg-btn ${viewMode === "schematic" ? "active" : ""}`} onClick={() => setViewMode("schematic")}><Cpu size={12} /> Sơ đồ nguyên lý</button>
            <button className={`seg-btn ${viewMode === "preview_3d" ? "active" : ""}`} onClick={() => setViewMode("preview_3d")}><Box size={12} /> 3D PCBA (WebGL)</button>
          </div>

          {viewMode === "pcb_2d" && (
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button className={`btn ${tool === "select" ? "btn-primary" : ""}`} style={{ fontSize: 10.5, padding: "3px 7px" }} onClick={() => { setTool("select"); setRouteStart(null); }}>
                <MousePointer2 size={11} /> Chọn / Kéo
              </button>
              <button className={`btn ${tool === "route_f" ? "btn-primary" : ""}`} style={{ fontSize: 10.5, padding: "3px 7px", borderColor: tool === "route_f" ? "#ef4444" : undefined }} onClick={() => setTool("route_f")}>
                <Waypoints size={11} /> Đi dây F.Cu
              </button>
              <button className={`btn ${tool === "route_b" ? "btn-primary" : ""}`} style={{ fontSize: 10.5, padding: "3px 7px", borderColor: tool === "route_b" ? "#3b82f6" : undefined }} onClick={() => setTool("route_b")}>
                <Waypoints size={11} /> Đi dây B.Cu
              </button>
              <select className="select" style={{ width: 68, fontSize: 10 }} value={gridMm} onChange={(e) => setGridMm(Number(e.target.value))}>
                <option value={0.5}>0.5mm</option>
                <option value={1.0}>1.0mm</option>
                <option value={2.54}>2.54mm</option>
              </select>
              <button className="btn" style={{ padding: "3px 6px" }} onClick={() => doc && fitBoardToView(doc.width_mm, doc.height_mm)} title="Căn vừa bo mạch">
                <Maximize2 size={12} />
              </button>
            </div>
          )}

          {viewMode === "schematic" && (
            <div className="btn-row" style={{ gap: 4 }}>
              <button className="btn" style={{ fontSize: 10.5, padding: "3px 8px" }} onClick={() => setSchDark((v) => !v)}>
                {schDark ? "Giấy trắng IEEE" : "Nền tối KiCad"}
              </button>
            </div>
          )}

          {viewMode === "preview_3d" && (
            <div className="btn-row" style={{ gap: 4 }}>
              <button className={`btn ${view3D === "iso" ? "btn-primary" : ""}`} style={{ fontSize: 10.5, padding: "3px 8px" }} onClick={() => { setView3D("iso"); setView3DTick((t) => t + 1); }}>3D Iso</button>
              <button className={`btn ${view3D === "top" ? "btn-primary" : ""}`} style={{ fontSize: 10.5, padding: "3px 8px" }} onClick={() => { setView3D("top"); setView3DTick((t) => t + 1); }}>Mặt trên (F.Cu)</button>
              <button className={`btn ${view3D === "bottom" ? "btn-primary" : ""}`} style={{ fontSize: 10.5, padding: "3px 8px" }} onClick={() => { setView3D("bottom"); setView3DTick((t) => t + 1); }}>Mặt dưới (B.Cu)</button>
            </div>
          )}
        </div>

        {/* Workspace Stage */}
        <div
          ref={svgWrapRef}
          style={{ flex: 1, position: "relative", overflow: "hidden", background: "#080c14" }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {!doc ? (
            <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: "#94a3b8" }}>
              Đang khởi tạo dự án ECAD...
            </div>
          ) : viewMode === "preview_3d" ? (
            <PcbViewport3D doc={doc} finish={finish} view={view3D} viewTick={view3DTick} />
          ) : viewMode === "schematic" ? (
            <div style={{ width: "100%", height: "100%", overflow: "auto", padding: 14, display: "flex", justifyContent: "center", background: schDark ? "#080c14" : "#cbd5e1" }}>
              <svg width={1040} height={680} viewBox="0 0 1040 680" style={{ background: schDark ? "#0b1120" : "#ffffff", border: `2px solid ${schDark ? "#334155" : "#0f172a"}`, boxShadow: "0 12px 30px rgba(0,0,0,0.4)" }}>
                {/* IEEE/IEC A4 Border & Title Block */}
                <rect x={12} y={12} width={1016} height={656} fill="none" stroke={schDark ? "#334155" : "#0f172a"} strokeWidth={1.6} />
                <g transform="translate(720, 598)">
                  <rect width={308} height={70} fill={schDark ? "#0f172a" : "#f1f5f9"} stroke={schDark ? "#475569" : "#0f172a"} strokeWidth={1.4} />
                  <line x1={0} y1={24} x2={308} y2={24} stroke={schDark ? "#475569" : "#0f172a"} />
                  <text x={10} y={16} fontSize={11} fontWeight={700} fill={schDark ? "#f8fafc" : "#0f172a"}>ROBOCAD ECAD — {doc.board_name.toUpperCase()}</text>
                  <text x={10} y={42} fontSize={9} fill={schDark ? "#94a3b8" : "#334155"}>Size: A4 | Rev: 1.0 | Components: {doc.components.length} | Nets: {doc.nets.length}</text>
                  <text x={10} y={58} fontSize={9} fill={schDark ? "#7dd3fc" : "#0369a1"}>Standard: IEEE 315 / IEC 60617 | Copper: {doc.copper_oz} oz FR4</text>
                </g>

                {/* Power Rail Distribution Banners */}
                <g transform="translate(28, 30)">
                  <line x1={0} y1={0} x2={980} y2={0} stroke="#dc2626" strokeWidth={1.5} />
                  <text x={4} y={-5} fontSize={8.5} fontWeight={700} fill="#dc2626">+VBAT_PROT ({doc.copper_oz}oz)</text>
                  <line x1={0} y1={14} x2={980} y2={14} stroke="#f59e0b" strokeWidth={1.3} />
                  <text x={4} y={11} fontSize={8} fontWeight={700} fill="#d97706">+5V RAIL</text>
                  <line x1={0} y1={28} x2={980} y2={28} stroke="#16a34a" strokeWidth={1.3} />
                  <text x={4} y={25} fontSize={8} fontWeight={700} fill="#15803d">+3V3 LOGIC</text>
                </g>

                {/* Real Electronic Component Symbols */}
                {doc.components.map((c, idx) => {
                  const col = idx % 4;
                  const row = Math.floor(idx / 4);
                  const sx = 32 + col * 246;
                  const sy = 76 + row * 145;
                  return (
                    <SchematicSymbol
                      key={c.ref}
                      comp={c}
                      x={sx}
                      y={sy}
                      selected={selectedRef === c.ref}
                      activeNet={selectedNet}
                      isDark={schDark}
                      onSelectComp={() => setSelectedRef(c.ref)}
                      onSelectNet={(n) => setSelectedNet(selectedNet === n ? null : n)}
                    />
                  );
                })}
              </svg>
            </div>
          ) : (
            /* INFINITE PAN & ZOOM KiCad 2-LAYER PCB LAYOUT CANVAS */
            <svg
              width="100%"
              height="100%"
              style={{ display: "block", cursor: tool !== "select" ? "crosshair" : "default", userSelect: "none" }}
              onWheel={(e) => {
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                const mx = e.clientX - rect.left;
                const my = e.clientY - rect.top;
                const factor = e.deltaY < 0 ? 1.14 : 0.88;
                const nextZoom = Math.max(1.8, Math.min(28, zoom * factor));
                const wx = (mx - pan.x) / zoom;
                const wy = (my - pan.y) / zoom;
                setZoom(nextZoom);
                setPan({ x: mx - wx * nextZoom, y: my - wy * nextZoom });
              }}
              onPointerDown={(e) => {
                if (e.button === 1 || e.button === 2) {
                  panRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
                  return;
                }
                if (e.button === 0 && tool === "select") {
                  setSelectedRef(null);
                  setRouteStart(null);
                }
              }}
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const wx = (e.clientX - rect.left - pan.x) / zoom;
                const wy = (e.clientY - rect.top - pan.y) / zoom;
                const gx = Math.round(wx / gridMm) * gridMm;
                const gy = Math.round(wy / gridMm) * gridMm;
                setCursorMm([Number(gx.toFixed(2)), Number(gy.toFixed(2))]);

                if (panRef.current) {
                  setPan({
                    x: panRef.current.origX + (e.clientX - panRef.current.startX),
                    y: panRef.current.origY + (e.clientY - panRef.current.startY),
                  });
                  return;
                }
                if (dragRef.current && doc) {
                  const nx = Math.round((dragRef.current.origX + (e.clientX - dragRef.current.startX) / zoom) / gridMm) * gridMm;
                  const ny = Math.round((dragRef.current.origY + (e.clientY - dragRef.current.startY) / zoom) / gridMm) * gridMm;
                  setDoc({
                    ...doc,
                    components: doc.components.map((c) =>
                      c.ref === dragRef.current?.ref
                        ? { ...c, x_mm: Number(Math.max(2, Math.min(doc.width_mm - 2, nx)).toFixed(2)), y_mm: Number(Math.max(2, Math.min(doc.height_mm - 2, ny)).toFixed(2)) }
                        : c
                    ),
                  });
                }
              }}
              onPointerUp={() => {
                panRef.current = null;
                if (dragRef.current && doc) {
                  dragRef.current = null;
                  reRouteAndCheck(doc);
                }
              }}
            >
              <defs>
                <pattern id="gndHatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="4" stroke="rgba(59,130,246,0.22)" strokeWidth="1" />
                </pattern>
              </defs>

              <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                {/* Board Substrate (Edge.Cuts) */}
                <rect x={0} y={0} width={doc.width_mm} height={doc.height_mm} rx={1.2} fill={maskColor.board} stroke="#eab308" strokeWidth={0.3} />

                {/* B.Cu GND Copper Pour Hatch */}
                {showGndPour && (
                  <rect x={0.8} y={0.8} width={doc.width_mm - 1.6} height={doc.height_mm - 1.6} fill="url(#gndHatch)" stroke="rgba(59,130,246,0.35)" strokeWidth={0.2} />
                )}

                {/* Engineering Dots Grid (5mm) */}
                {Array.from({ length: Math.floor(doc.width_mm / 5) + 1 }).map((_, ix) =>
                  Array.from({ length: Math.floor(doc.height_mm / 5) + 1 }).map((_, iy) => (
                    <circle key={`d_${ix}_${iy}`} cx={ix * 5} cy={iy * 5} r={0.12} fill="rgba(255,255,255,0.2)" />
                  ))
                )}

                {/* M3 Corner Mounting Holes */}
                {doc.mounting_holes.map((mh) => (
                  <g key={mh.id}>
                    <circle cx={mh.x_mm} cy={mh.y_mm} r={mh.pad_mm * 0.5} fill="#d4af37" />
                    <circle cx={mh.x_mm} cy={mh.y_mm} r={mh.drill_mm * 0.5} fill="#080c14" />
                  </g>
                ))}

                {/* B.Cu Copper Traces */}
                {showBCu && doc.tracks.filter((t) => t.layer === "B.Cu").map((t, i) => {
                  const hi = !selectedNet || selectedNet === t.net;
                  return (
                    <line key={`b_${i}`} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={hi ? "#3b82f6" : "rgba(59,130,246,0.18)"} strokeWidth={t.width_mm} strokeLinecap="round" onClick={(e) => { e.stopPropagation(); setSelectedNet(selectedNet === t.net ? null : t.net); }} />
                  );
                })}

                {/* F.Cu Copper Traces */}
                {showFCu && doc.tracks.filter((t) => t.layer === "F.Cu").map((t, i) => {
                  const hi = !selectedNet || selectedNet === t.net;
                  return (
                    <line key={`f_${i}`} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={hi ? "#ef4444" : "rgba(239,68,68,0.18)"} strokeWidth={t.width_mm} strokeLinecap="round" onClick={(e) => { e.stopPropagation(); setSelectedNet(selectedNet === t.net ? null : t.net); }} />
                  );
                })}

                {/* Ratsnest Airwires */}
                {showRatsnest && (doc.ratsnest || []).map((rn, i) => (
                  <line key={`rn_${i}`} x1={rn.x1} y1={rn.y1} x2={rn.x2} y2={rn.y2} stroke="rgba(226,232,240,0.32)" strokeWidth={0.14} strokeDasharray="0.8 0.8" />
                ))}

                {/* Plated Through-Hole Vias */}
                {showVias && doc.vias.map((v, i) => (
                  <g key={`v_${i}`}>
                    <circle cx={v.x_mm} cy={v.y_mm} r={v.outer_mm * 0.5} fill="#eab308" />
                    <circle cx={v.x_mm} cy={v.y_mm} r={v.drill_mm * 0.5} fill="#080c14" />
                  </g>
                ))}

                {/* Components, Realistic SMD/THT Pads & Silkscreen */}
                {doc.components.map((c) => {
                  const isSel = selectedRef === c.ref;
                  return (
                    <g
                      key={c.ref}
                      transform={`translate(${c.x_mm}, ${c.y_mm}) rotate(${c.rot_deg})`}
                      style={{ cursor: tool === "select" ? "move" : "crosshair" }}
                      onPointerDown={(e) => {
                        if (tool !== "select" || e.button !== 0) return;
                        e.stopPropagation();
                        setSelectedRef(c.ref);
                        dragRef.current = { ref: c.ref, startX: e.clientX, startY: e.clientY, origX: c.x_mm, origY: c.y_mm };
                      }}
                    >
                      {showCourtyard && (
                        <rect
                          x={-c.w_mm * 0.5}
                          y={-c.h_mm * 0.5}
                          width={c.w_mm}
                          height={c.h_mm}
                          fill={isSel ? "rgba(56,189,248,0.18)" : "rgba(15,23,42,0.42)"}
                          stroke={isSel ? "#38bdf8" : "#cbd5e1"}
                          strokeWidth={isSel ? 0.35 : 0.16}
                          strokeDasharray={showSilk ? undefined : "0.8 0.6"}
                        />
                      )}
                      {c.pins.map((p, pidx) => {
                        const isSmd = p.pad_type === "smd" || c.pad_type === "smd";
                        const hi = selectedNet === p.net;
                        return (
                          <g
                            key={p.num}
                            onPointerDown={(e) => {
                              if (tool === "select") return;
                              e.stopPropagation();
                              const [wx, wy] = pinWorldXY(c, p);
                              if (!routeStart) {
                                setRouteStart({ net: p.net, x: wx, y: wy });
                              } else {
                                const layer = tool === "route_b" ? "B.Cu" : "F.Cu";
                                const newTrack: PcbTrack = {
                                  net: routeStart.net,
                                  layer,
                                  x1: Number(routeStart.x.toFixed(2)),
                                  y1: Number(routeStart.y.toFixed(2)),
                                  x2: Number(wx.toFixed(2)),
                                  y2: Number(wy.toFixed(2)),
                                  width_mm: 0.35,
                                  color: layer === "F.Cu" ? "#ef4444" : "#3b82f6",
                                  manual: true,
                                };
                                const next = { ...doc, tracks: [...doc.tracks, newTrack] };
                                setDoc(next);
                                setRouteStart(null);
                                reRouteAndCheck(next);
                              }
                            }}
                          >
                            {isSmd || pidx === 0 ? (
                              <rect
                                x={p.x - p.pad_mm * 0.48}
                                y={p.y - p.pad_mm * 0.42}
                                width={p.pad_mm * 0.96}
                                height={p.pad_mm * 0.84}
                                rx={pidx === 0 ? 0.1 : 0.2}
                                fill={hi ? "#38bdf8" : "#d4af37"}
                              />
                            ) : (
                              <circle cx={p.x} cy={p.y} r={p.pad_mm * 0.5} fill={hi ? "#38bdf8" : "#d4af37"} />
                            )}
                            {!isSmd && <circle cx={p.x} cy={p.y} r={p.drill_mm * 0.46} fill="#080c14" />}
                            {zoom >= 7.5 && (
                              <text x={p.x} y={p.y + 0.35} textAnchor="middle" fontSize={0.7} fill="#0f172a" fontWeight={700} style={{ pointerEvents: "none" }}>
                                {p.num}
                              </text>
                            )}
                          </g>
                        );
                      })}
                      {showSilk && (
                        <text x={0} y={0.8} textAnchor="middle" fill="#f8fafc" fontSize={2.4} fontWeight={700} style={{ pointerEvents: "none" }}>
                          {c.ref}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Manual Routing Ghost Line */}
                {routeStart && (
                  <line x1={routeStart.x} y1={routeStart.y} x2={cursorMm[0]} y2={cursorMm[1]} stroke={tool === "route_b" ? "#60a5fa" : "#f87171"} strokeWidth={0.4} strokeDasharray="0.8 0.5" />
                )}

                {/* DRC Error Rings */}
                {showDrc && doc.erc_drc?.drc_issues.filter((i) => i.x_mm !== undefined && i.y_mm !== undefined).map((iss, idx) => (
                  <circle key={`drc_${idx}`} cx={iss.x_mm || 0} cy={iss.y_mm || 0} r={2.2} fill="rgba(239,68,68,0.22)" stroke="#ef4444" strokeWidth={0.35} />
                ))}
              </g>
            </svg>
          )}
        </div>

        {/* Bottom ECAD Status Bar */}
        <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 10px", fontSize: 10, background: "#0c1220", borderTop: "1px solid #1e293b", color: "#94a3b8", fontFamily: "monospace" }}>
          <span>X: {cursorMm[0].toFixed(2)} mm | Y: {cursorMm[1].toFixed(2)} mm | Grid: {gridMm} mm | Zoom: {zoom.toFixed(1)}x</span>
          <span>
            {doc ? `${doc.components.length} linh kiện • ${doc.nets.length} nets • ${doc.tracks.length} tracks • ${doc.vias.length} vias` : ""} | R: Xoay 90° | Del: Xóa | Chuột phải: Pan | Lăn chuột: Zoom
          </span>
        </div>
      </main>

      {/* RIGHT PANE: KiCad Layer Manager & Component / Pin-Net Inspector */}
      <aside style={{ borderLeft: "1px solid #1e293b", padding: 10, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, background: "#0c1220" }}>
        <div className="section-card" style={{ gap: 4, padding: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#cbd5e1", marginBottom: 2 }}>LỚP HIỂN THỊ (LAYERS)</div>
          {(
            [
              { label: "F.Cu (Mặt trên)", color: "#ef4444", val: showFCu, set: setShowFCu },
              { label: "B.Cu (Mặt dưới)", color: "#3b82f6", val: showBCu, set: setShowBCu },
              { label: "B.Cu GND Pour", color: "#60a5fa", val: showGndPour, set: setShowGndPour },
              { label: "F.SilkS (In lụa)", color: "#f8fafc", val: showSilk, set: setShowSilk },
              { label: "Vias xuyên lỗ", color: "#eab308", val: showVias, set: setShowVias },
              { label: "Courtyard biên", color: "#94a3b8", val: showCourtyard, set: setShowCourtyard },
              { label: "Ratsnest dây chờ", color: "#cbd5e1", val: showRatsnest, set: setShowRatsnest },
              { label: "Cảnh báo DRC", color: "#f87171", val: showDrc, set: setShowDrc },
            ] as const
          ).map((ly) => (
            <label key={ly.label} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10.5, cursor: "pointer" }}>
              <input type="checkbox" checked={ly.val} onChange={(e) => ly.set(e.target.checked)} />
              <span style={{ width: 9, height: 9, borderRadius: 2, background: ly.color, flexShrink: 0 }} />
              <span>{ly.label}</span>
            </label>
          ))}
        </div>

        {/* Selected Component & Pin-Net Inspector */}
        <div className="section-card" style={{ gap: 6, padding: 8, flex: 1 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#7dd3fc" }}>
            {selectedComp ? `LINH KIỆN: ${selectedComp.ref}` : "THUỘC TÍNH LINH KIỆN"}
          </div>
          {!selectedComp || !doc ? (
            <div style={{ fontSize: 10, color: "#64748b", lineHeight: 1.45 }}>
              Click một linh kiện trên mạch để chỉnh tọa độ, xoay 90°, xóa hoặc đổi Net của từng chân.
            </div>
          ) : (
            <>
              <div style={{ fontSize: 10, color: "#e2e8f0", fontWeight: 600 }}>{selectedComp.label}</div>
              <div style={{ fontSize: 9.5, color: "#64748b" }}>{selectedComp.footprint} | {selectedComp.lcsc}</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                <label className="field-label">
                  <span>X (mm)</span>
                  <input type="number" className="input" value={selectedComp.x_mm} onChange={(e) => {
                    const next = { ...doc, components: doc.components.map((c) => c.ref === selectedComp.ref ? { ...c, x_mm: Number(e.target.value) || 0 } : c) };
                    setDoc(next);
                  }} />
                </label>
                <label className="field-label">
                  <span>Y (mm)</span>
                  <input type="number" className="input" value={selectedComp.y_mm} onChange={(e) => {
                    const next = { ...doc, components: doc.components.map((c) => c.ref === selectedComp.ref ? { ...c, y_mm: Number(e.target.value) || 0 } : c) };
                    setDoc(next);
                  }} />
                </label>
              </div>
              <div style={{ display: "flex", gap: 4 }}>
                <button className="btn" style={{ flex: 1, fontSize: 10 }} onClick={() => {
                  const next = { ...doc, components: doc.components.map((c) => c.ref === selectedComp.ref ? { ...c, rot_deg: (c.rot_deg + 90) % 360 } : c) };
                  setDoc(next);
                  reRouteAndCheck(next);
                }}><RotateCw size={11} /> Xoay 90°</button>
                <button className="btn" style={{ fontSize: 10, borderColor: "#b91c1c", color: "#fca5a5" }} onClick={() => {
                  const next = { ...doc, components: doc.components.filter((c) => c.ref !== selectedComp.ref) };
                  setSelectedRef(null);
                  setDoc(next);
                  reRouteAndCheck(next);
                }}><Trash2 size={11} /></button>
              </div>

              <div style={{ fontSize: 9.5, fontWeight: 700, color: "#94a3b8", marginTop: 4 }}>GÁN NET CHO TỪNG CHÂN ({selectedComp.pins.length})</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 3, maxHeight: 220, overflowY: "auto" }}>
                {selectedComp.pins.map((p) => (
                  <div key={p.num} style={{ display: "grid", gridTemplateColumns: "46px 1fr", gap: 4, alignItems: "center", fontSize: 9.5 }}>
                    <span style={{ color: "#cbd5e1", fontFamily: "monospace" }}>{p.num}:{p.name}</span>
                    <select
                      className="select"
                      style={{ padding: "2px 4px", fontSize: 9.5 }}
                      value={p.net}
                      onChange={(e) => {
                        const next = {
                          ...doc,
                          components: doc.components.map((c) =>
                            c.ref === selectedComp.ref
                              ? { ...c, pins: c.pins.map((px) => (px.num === p.num ? { ...px, net: e.target.value } : px)) }
                              : c
                          ),
                        };
                        setDoc(next);
                        reRouteAndCheck(next);
                      }}
                    >
                      {[...new Set([p.net, ...COMMON_NETS])].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
