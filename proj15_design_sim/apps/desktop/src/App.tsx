import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Award, Bot, Box, Calculator, ChevronDown, CircuitBoard, Download, FolderOpen, Layers, PanelLeftClose, PanelLeftOpen, PenTool, Radar, RotateCcw, Save, Search, Sparkles, X } from "lucide-react";
import {
  RobotTemplatesModal,
  SavedDrawingsModal,
  TemplateLoadOptions,
} from "./components/LibraryDrawers";
import { Tab2DWorkspace } from "./components/Tab2DWorkspace";
import type { ProjectedHoleSpec } from "./components/TabAssemblyWorkspace";

const AiCopilotDrawer = lazy(() =>
  import("./components/AiCopilotDrawer").then((m) => ({ default: m.AiCopilotDrawer }))
);
const Tab3DWorkspace = lazy(() =>
  import("./components/Tab3DWorkspace").then((m) => ({ default: m.Tab3DWorkspace }))
);
const TabAssemblyWorkspace = lazy(() =>
  import("./components/TabAssemblyWorkspace").then((m) => ({ default: m.TabAssemblyWorkspace }))
);
const TabSimWorkspace = lazy(() =>
  import("./components/TabSimWorkspace").then((m) => ({ default: m.TabSimWorkspace }))
);
const TabMathLabWorkspace = lazy(() =>
  import("./components/TabMathLabWorkspace").then((m) => ({ default: m.TabMathLabWorkspace }))
);
const TabAdvisorWorkspace = lazy(() =>
  import("./components/TabAdvisorWorkspace").then((m) => ({ default: m.TabAdvisorWorkspace }))
);
const TabSlamWorkspace = lazy(() =>
  import("./components/TabSlamWorkspace").then((m) => ({ default: m.TabSlamWorkspace }))
);
const TabPcbWorkspace = lazy(() =>
  import("./components/TabPcbWorkspace").then((m) => ({ default: m.TabPcbWorkspace }))
);
import { FullRobotTemplate, ROBOT_TEMPLATES } from "./data/robotTemplates";
import type {
  AdvisorResult,
  AiDesignResponse,
  AiPipelineResponse,
  AssemblyMateConstraint,
  AssemblySceneItem,
  AssemblyWireRoute,
  CadFeature,
  CadMeshData,
  CadPartDocument,
  CadResponse,
  CadStandardsResponse,
  DeployedMathController,
  FeaResult,
  HardwarePartManifest,
  ImportedTemplateCatalogItem,
  LibraryAccessoryItem,
  MaterialProfile,
  MathSimResult,
  SavedProjectSummary,
  SimulationResult,
  SketchEntity,
  SlamRunResult,
} from "./types/robocad";
import {
  DEFAULT_TITLE_BLOCK,
  DisplayUnit,
  PaperSheetId,
  TitleBlockMeta,
} from "./utils/units";
import {
  API_BASE,
  isNativeDesktopApp,
  openWorkspaceFolder,
  saveExportBlob,
} from "./utils/desktopBridge";
import { applyParametersToPart } from "./utils/paramEval";

interface OfficialMjcfCadPart extends CadPartDocument {
  stlPhysics?: CadResponse["physics"];
  stlDrawing2D?: CadResponse["drawing_2d"];
}

interface OfficialMjcfResponse {
  template_id?: string;
  pose: string;
  available_poses?: string[];
  meshes: Record<
    string,
    {
      vertices_b64: string;
      indices_b64: string;
      index_dtype: "uint16" | "uint32";
    }
  >;
  cadParts?: OfficialMjcfCadPart[];
  assemblyItems: AssemblySceneItem[];
  assemblyWires: AssemblyWireRoute[];
}

const AUTOSAVE_KEY = "robocad_autosave_v1";

interface PendingFaceSketch {
  sketchId: string;
  label: string;
  origin: [number, number, number];
  normal: [number, number, number];
}

interface AutosavePayload {
  savedAt: string;
  projectName: string;
  doc: Record<string, unknown>;
}

interface PaletteCommand {
  id: string;
  group: string;
  label: string;
  hint: string;
  run: () => void;
}

function buildBinaryStlBlob(mesh: CadMeshData): { blob: Blob; triCount: number } {
  const verts = mesh.vertices;
  const idx = mesh.indices;
  const triCount = Math.floor(idx.length / 3);
  const buffer = new ArrayBuffer(84 + triCount * 50);
  const view = new DataView(buffer);
  const header = "RoboCAD Studio Binary STL Export";
  for (let i = 0; i < header.length; i++) {
    view.setUint8(i, header.charCodeAt(i));
  }
  view.setUint32(80, triCount, true);

  let offset = 84;
  for (let t = 0; t < triCount; t++) {
    const i0 = idx[t * 3] * 3;
    const i1 = idx[t * 3 + 1] * 3;
    const i2 = idx[t * 3 + 2] * 3;

    const x0 = verts[i0], y0 = verts[i0 + 1], z0 = verts[i0 + 2];
    const x1 = verts[i1], y1 = verts[i1 + 1], z1 = verts[i1 + 2];
    const x2 = verts[i2], y2 = verts[i2 + 1], z2 = verts[i2 + 2];

    const ux = x1 - x0, uy = y1 - y0, uz = z1 - z0;
    const vx = x2 - x0, vy = y2 - y0, vz = z2 - z0;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    view.setFloat32(offset, nx, true); offset += 4;
    view.setFloat32(offset, ny, true); offset += 4;
    view.setFloat32(offset, nz, true); offset += 4;
    view.setFloat32(offset, x0, true); offset += 4;
    view.setFloat32(offset, y0, true); offset += 4;
    view.setFloat32(offset, z0, true); offset += 4;
    view.setFloat32(offset, x1, true); offset += 4;
    view.setFloat32(offset, y1, true); offset += 4;
    view.setFloat32(offset, z1, true); offset += 4;
    view.setFloat32(offset, x2, true); offset += 4;
    view.setFloat32(offset, y2, true); offset += 4;
    view.setFloat32(offset, z2, true); offset += 4;
    view.setUint16(offset, 0, true); offset += 2;
  }
  return { blob: new Blob([buffer], { type: "model/stl" }), triCount };
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const bin = window.atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function hydrateOfficialMjcfAssembly(
  payload: OfficialMjcfResponse,
  cachedMeshMap?: Map<string, CadMeshData>
): {
  cadParts: CadPartDocument[];
  items: AssemblySceneItem[];
  wires: AssemblyWireRoute[];
  meshMap: Map<string, CadMeshData>;
} {
  const meshMap = cachedMeshMap ? new Map(cachedMeshMap) : new Map<string, CadMeshData>();
  for (const [meshKey, encoded] of Object.entries(payload.meshes || {})) {
    if (meshMap.has(meshKey)) continue;
    const vBytes = decodeBase64ToBytes(encoded.vertices_b64);
    const iBytes = decodeBase64ToBytes(encoded.indices_b64);
    const vertices = new Float32Array(vBytes.buffer, vBytes.byteOffset, vBytes.byteLength / 4);
    const indices =
      encoded.index_dtype === "uint16"
        ? new Uint16Array(iBytes.buffer, iBytes.byteOffset, iBytes.byteLength / 2)
        : new Uint32Array(iBytes.buffer, iBytes.byteOffset, iBytes.byteLength / 4);
    meshMap.set(meshKey, {
      vertices,
      indices,
      face_ranges: [],
    });
  }

  const items = (payload.assemblyItems || []).map((it) => {
    const meshKey = it.mesh_key || it.ref_id.replace(/^mjcf_microduck_/, "");
    return {
      ...it,
      meshData: meshMap.get(meshKey) ?? null,
    };
  });

  const cadParts: CadPartDocument[] = (payload.cadParts || []).map((raw) => {
    const { stlPhysics, stlDrawing2D, ...partFields } = raw;
    const mesh = raw.importedMeshKey ? meshMap.get(raw.importedMeshKey) ?? null : null;
    const stlResp: CadResponse | null = mesh
      ? {
          vertices: mesh.vertices,
          indices: mesh.indices,
          face_ranges: [],
          face_metadata: [],
          empty: false,
          physics: stlPhysics ?? null,
          material_id: partFields.materialId,
          process: partFields.process,
          drawing_2d: stlDrawing2D ?? null,
          feature_log: [
            {
              id: "stl_official",
              type: "stl_official",
              status: "OK",
              message: "Khối 3D STL gốc từ gói mẫu GitHub (MJCF / URDF)",
            },
          ],
        }
      : null;

    return {
      ...partFields,
      useImportedMesh: Boolean(stlResp),
      cadResponse: stlResp,
      originalStlResponse: stlResp,
    };
  });

  return {
    cadParts,
    items,
    wires: payload.assemblyWires || [],
    meshMap,
  };
}

type MainTab = "cad_2d" | "solid_3d" | "assembly_3d" | "sim_4d" | "math_lab" | "advisor_6" | "slam_7" | "pcb_8";

const PART_COLORS = ["#64748b", "#0ea5e9", "#8b5cf6", "#14b8a6", "#f97316", "#ec4899"];

function createBlankPart(index: number): CadPartDocument {
  const id = `part_${index}_${Math.random().toString(36).slice(2, 5)}`;
  return {
    id,
    name: `Chi tiết ${index}`,
    color: PART_COLORS[(index - 1) % PART_COLORS.length],
    sketches: [{ id: "sk_1", name: "Phác thảo 1", entities: [] }],
    activeSketchId: "sk_1",
    features: [],
    placedAccessories: [],
    materialId: "PLA_Standard",
    process: "3d_print_fdm",
    infill: 0.4,
    orientation: "XY",
    applyTolerance: true,
    kerfMm: 0.15,
    nozzleMm: 0.4,
    toolDiameterMm: 3.175,
    cadResponse: null,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>("cad_2d");
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [showExportMenu, setShowExportMenu] = useState<boolean>(false);
  const [engineOnline, setEngineOnline] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("Đang kết nối bộ giải OpenCascade CAD...");

  // Thư viện từ đĩa (tích hợp trực tiếp vào Tab 1, Tab 2 và Tab 3)
  const [materials, setMaterials] = useState<Record<string, MaterialProfile>>({});
  const [standards, setStandards] = useState<CadStandardsResponse | null>(null);
  const [libraryItems, setLibraryItems] = useState<LibraryAccessoryItem[]>([]);
  const [hardwareParts, setHardwareParts] = useState<HardwarePartManifest[]>([]);
  const [savedProjects, setSavedProjects] = useState<SavedProjectSummary[]>([]);
  const [currentProjectName, setCurrentProjectName] = useState<string>("Ban_ve_1");
  const [showSavedDrawings, setShowSavedDrawings] = useState<boolean>(false);
  const [showTemplates, setShowTemplates] = useState<boolean>(false);
  const [importedTemplates, setImportedTemplates] = useState<ImportedTemplateCatalogItem[]>([]);
  const [loadingTemplateId, setLoadingTemplateId] = useState<string | null>(null);

  // Thiết lập bản vẽ CAD toàn cục
  const [unit, setUnit] = useState<DisplayUnit>("mm");
  const [paperSheet, setPaperSheet] = useState<PaperSheetId>("A4_L");
  const [titleBlock, setTitleBlock] = useState<TitleBlockMeta>(DEFAULT_TITLE_BLOCK);
  const [threadSize, setThreadSize] = useState<string>("M3");
  const [holeFit, setHoleFit] = useState<string>("clearance_normal");

  // Multi-Part Documents (bắt đầu hoàn toàn trống — không nạp bản vẽ mẫu sẵn)
  const [parts, setParts] = useState<CadPartDocument[]>(() => [createBlankPart(1)]);
  const [activePartId, setActivePartId] = useState<string>(() => "");
  const [assemblyItems, setAssemblyItems] = useState<AssemblySceneItem[]>([]);
  const [assemblyWires, setAssemblyWires] = useState<AssemblyWireRoute[]>([]);
  const [assemblyMates, setAssemblyMates] = useState<AssemblyMateConstraint[]>([]);
  const [tab2dViewMode, setTab2dViewMode] = useState<"sketch" | "ortho_3view" | "blueprint">("sketch");
  const [activeMjcfInfo, setActiveMjcfInfo] = useState<{
    templateId: string;
    pose: string;
    poses: string[];
  }>({
    templateId: "microduck_official",
    pose: "STAND",
    poses: ["STAND", "INIT", "SIT", "FOLD"],
  });

  const [cacheInfo, setCacheInfo] = useState<{ hit: boolean; hit_rate?: number } | null>(null);
  const [loadingCad, setLoadingCad] = useState(false);

  // Phase 1: Freeform Sketch-on-Face bridge, Autosave recovery & Command Palette
  const [pendingFaceSketch, setPendingFaceSketch] = useState<PendingFaceSketch | null>(null);
  const [recoveryOffer, setRecoveryOffer] = useState<AutosavePayload | null>(null);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteActiveIdx, setPaletteActiveIdx] = useState(0);
  const [showAiCopilot, setShowAiCopilot] = useState(false);
  const [deployedControllers, setDeployedControllers] = useState<DeployedMathController[]>([]);
  const [activeMathControllerId, setActiveMathControllerId] = useState<string | null>(null);
  const [lastSimResult, setLastSimResult] = useState<SimulationResult | null>(null);
  const [lastFemResult, setLastFemResult] = useState<FeaResult | null>(null);
  const [suggestedFemForceN, setSuggestedFemForceN] = useState<number | null>(null);
  const [lastMathResult, setLastMathResult] = useState<MathSimResult | null>(null);
  const [lastAdvisorResult, setLastAdvisorResult] = useState<AdvisorResult | null>(null);
  const [lastSlamResult, setLastSlamResult] = useState<SlamRunResult | null>(null);
  const [pcbDoc, setPcbDoc] = useState<Record<string, unknown> | null>(null);
  const [slamWorldSnapshot, setSlamWorldSnapshot] = useState<{
    presetId: string;
    obstacles: unknown[];
    actors: unknown[];
    goal: [number, number] | null;
    waypoints?: [number, number][];
    loopPatrol?: boolean;
    fleetCount?: number;
  } | null>(null);

  const reqSeqRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mjcfMeshCacheRef = useRef<Map<string, CadMeshData>>(new Map());
  const paletteInputRef = useRef<HTMLInputElement | null>(null);

  const activePart = useMemo(
    () => parts.find((p) => p.id === activePartId) ?? parts[0],
    [parts, activePartId]
  );

  // Ensure activePartId always points to an existing part
  useEffect(() => {
    if (activePart && activePart.id !== activePartId) {
      setActivePartId(activePart.id);
    }
  }, [activePart, activePartId]);

  const patchPart = useCallback((partId: string, patch: Partial<CadPartDocument>) => {
    setParts((prev) => prev.map((p) => (p.id === partId ? { ...p, ...patch } : p)));
  }, []);

  const patchActivePart = useCallback(
    (patch: Partial<CadPartDocument>) => {
      if (!activePart) return;
      // If user edits 3D features or sketches on an official STL part, switch to live OpenCascade rebuild
      const autoSwitchToBrep =
        activePart.useImportedMesh &&
        patch.useImportedMesh === undefined &&
        (patch.features !== undefined || patch.sketches !== undefined);
      patchPart(activePart.id, autoSwitchToBrep ? { ...patch, useImportedMesh: false } : patch);
    },
    [activePart, patchPart]
  );

  const refreshLibraries = useCallback(async () => {
    try {
      const [matRes, stdRes, libRes, hwRes, projRes, tplCatRes, ctrlRes] = await Promise.all([
        fetch(`${API_BASE}/api/materials`),
        fetch(`${API_BASE}/api/cad/standards`),
        fetch(`${API_BASE}/api/library/fasteners`),
        fetch(`${API_BASE}/api/registry/parts`),
        fetch(`${API_BASE}/api/projects`),
        fetch(`${API_BASE}/api/templates/catalog`),
        fetch(`${API_BASE}/api/mathlab/controllers`),
      ]);
      if (matRes.ok) setMaterials(await matRes.json());
      if (stdRes.ok) setStandards(await stdRes.json());
      if (libRes.ok) {
        const libJson = await libRes.json();
        setLibraryItems(libJson.items ?? []);
      }
      if (hwRes.ok) {
        const hwJson = await hwRes.json();
        setHardwareParts(hwJson.parts ?? []);
      }
      if (projRes.ok) {
        const pj = await projRes.json();
        setSavedProjects(pj.projects ?? []);
      }
      if (tplCatRes.ok) {
        const tc = await tplCatRes.json();
        setImportedTemplates(tc.templates ?? []);
      }
      if (ctrlRes.ok) {
        const cj = await ctrlRes.json();
        setDeployedControllers(cj.controllers ?? []);
      }
    } catch {
      // Handled by health check
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | null = null;

    const bootstrap = async () => {
      try {
        const healthRes = await fetch(`${API_BASE}/health`);
        if (!healthRes.ok) throw new Error("Engine offline");
        const healthData = await healthRes.json();
        if (cancelled) return;
        setEngineOnline(true);

        const caps: string[] = Array.isArray(healthData.capabilities) ? healthData.capabilities : [];
        if (!caps.includes("library_crud") || !caps.includes("mjcf_templates")) {
          setEngineError(
            "Python Sidecar đang chạy phiên bản cũ (thiếu API mẫu STL MicroDuck). Hãy tắt terminal server cũ và chạy lại: engines\\.venv\\Scripts\\python.exe engines\\server.py"
          );
          setStatusMsg("Cần khởi động lại engines/server.py bản mới");
        } else {
          setEngineError(null);
          setStatusMsg(
            isNativeDesktopApp()
              ? `App PC sẵn sàng — Edge WebView2 GPU + OpenCascade v${healthData.version ?? "3.6"}`
              : `Sẵn sàng — OpenCascade CAD + MuJoCo STL v${healthData.version ?? "3.6"}`
          );
        }

        await refreshLibraries();
      } catch {
        if (cancelled) return;
        setEngineOnline(false);
        setEngineError(
          "Đang kết nối Python Sidecar... Nếu chạy bản Web, hãy bật: engines\\.venv\\Scripts\\python.exe engines\\server.py"
        );
        setStatusMsg("Đang thử kết nối lại Python Sidecar...");
        retryTimer = window.setTimeout(bootstrap, 1400);
      }
    };
    bootstrap();
    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [refreshLibraries]);

  // Multi-Part CRUD
  const handleAddPart = () => {
    const next = createBlankPart(parts.length + 1);
    setParts((prev) => [...prev, next]);
    setActivePartId(next.id);
    setStatusMsg(`Đã thêm "${next.name}"`);
  };

  const handleDuplicatePart = (partId: string) => {
    const src = parts.find((p) => p.id === partId);
    if (!src) return;
    const cloned: CadPartDocument = {
      ...structuredClone({ ...src, cadResponse: null }),
      id: `part_${parts.length + 1}_${Math.random().toString(36).slice(2, 5)}`,
      name: `${src.name} (Bản sao)`,
      color: PART_COLORS[parts.length % PART_COLORS.length],
    };
    setParts((prev) => [...prev, cloned]);
    setActivePartId(cloned.id);
    setStatusMsg(`Đã nhân bản "${src.name}" thành "${cloned.name}"`);
  };

  const handleRenamePart = (partId: string, name: string) => {
    patchPart(partId, { name });
    setAssemblyItems((prev) =>
      prev.map((it) => (it.source === "custom_part" && it.ref_id === partId ? { ...it, name } : it))
    );
  };

  const handleDeletePart = (partId: string) => {
    if (parts.length <= 1) return;
    const remaining = parts.filter((p) => p.id !== partId);
    setParts(remaining);
    if (activePartId === partId) setActivePartId(remaining[0].id);
    setAssemblyItems((prev) => prev.filter((it) => !(it.source === "custom_part" && it.ref_id === partId)));
  };

  // Sketch management on activePart
  const handleUpdateActiveEntities = useCallback(
    (entities: SketchEntity[]) => {
      if (!activePart) return;
      patchPart(activePart.id, {
        useImportedMesh: false,
        sketches: activePart.sketches.map((s) =>
          s.id === activePart.activeSketchId ? { ...s, entities } : s
        ),
      });
    },
    [activePart, patchPart]
  );

  const handleAddSketch = () => {
    if (!activePart) return;
    const nextNum = activePart.sketches.length + 1;
    const id = `sk_${Date.now().toString(36).slice(-4)}`;
    patchPart(activePart.id, {
      sketches: [...activePart.sketches, { id, name: `Phác thảo ${nextNum}`, entities: [] }],
      activeSketchId: id,
    });
  };

  const handleDeleteSketch = (sketchId: string) => {
    if (!activePart || activePart.sketches.length <= 1) return;
    const remaining = activePart.sketches.filter((s) => s.id !== sketchId);
    patchPart(activePart.id, {
      sketches: remaining,
      activeSketchId: activePart.activeSketchId === sketchId ? remaining[0].id : activePart.activeSketchId,
    });
  };

  // Freeform 2D Sketch-on-Face bridge between Tab 2 (SolidWorks 3D) and Tab 1 (AutoCAD 2D)
  const handleStartFreeformFaceSketch = useCallback(
    (plane: {
      faceId: number | null;
      label: string;
      origin: [number, number, number];
      normal: [number, number, number];
    }) => {
      if (!activePart) return;
      const skId = `sk_ff_${Date.now().toString(36).slice(-5)}`;
      const nextSketch = {
        id: skId,
        name: `Phác thảo trên ${plane.label}`,
        entities: [] as SketchEntity[],
        plane: "CUSTOM" as const,
        plane_origin: plane.origin,
        plane_normal: plane.normal,
      };
      patchActivePart({
        sketches: [...activePart.sketches, nextSketch],
        activeSketchId: skId,
      });
      setPendingFaceSketch({
        sketchId: skId,
        label: plane.label,
        origin: plane.origin,
        normal: plane.normal,
      });
      setTab2dViewMode("sketch");
      setActiveTab("cad_2d");
      setStatusMsg(
        `Đang vẽ phác thảo tự do 2D trên ${plane.label}. Vẽ biên dạng xong bấm "Đùn khối" hoặc "Khoét cắt" trên thanh xanh phía trên.`
      );
    },
    [activePart, patchActivePart]
  );

  const handleFinishFaceSketch = useCallback(
    (op: "boss" | "cut", amountMm: number) => {
      if (!activePart || !pendingFaceSketch) return;
      const sk = activePart.sketches.find((s) => s.id === pendingFaceSketch.sketchId);
      if (!sk || sk.entities.length === 0) {
        setStatusMsg("Hãy vẽ ít nhất 1 biên dạng 2D (hình chữ nhật, tròn, elip, spline...) trước khi đùn/khoét.");
        return;
      }
      const amt = Math.max(0.2, Number(amountMm) || 10);
      const feat: CadFeature =
        op === "boss"
          ? {
              id: `f_ff_${Date.now().toString(36).slice(-5)}`,
              name: `Đùn lên ${pendingFaceSketch.label} (${amt}mm)`,
              type: "extrude_boss",
              sketch_id: pendingFaceSketch.sketchId,
              plane: "CUSTOM",
              custom_origin: pendingFaceSketch.origin,
              custom_normal: pendingFaceSketch.normal,
              height_mm: amt,
              z_offset_mm: 0,
              symmetric: false,
              apply_sketch_cuts: true,
            }
          : {
              id: `f_ff_${Date.now().toString(36).slice(-5)}`,
              name: `Khoét từ ${pendingFaceSketch.label} (${amt}mm)`,
              type: "extrude_cut",
              sketch_id: pendingFaceSketch.sketchId,
              plane: "CUSTOM",
              custom_origin: pendingFaceSketch.origin,
              custom_normal: pendingFaceSketch.normal,
              through_all: false,
              depth_mm: amt,
            };
      patchActivePart({ features: [...activePart.features, feat] });
      setPendingFaceSketch(null);
      setActiveTab("solid_3d");
      setStatusMsg(
        op === "boss"
          ? `Đã đùn khối ${amt} mm lên mặt ${pendingFaceSketch.label}`
          : `Đã khoét sâu ${amt} mm vào mặt ${pendingFaceSketch.label}`
      );
    },
    [activePart, pendingFaceSketch, patchActivePart]
  );

  const handleCancelFaceSketch = useCallback(() => {
    setPendingFaceSketch(null);
    setActiveTab("solid_3d");
    setStatusMsg("Đã hủy phác thảo tự do trên mặt 3D");
  }, []);

  // Tự động thêm lệnh Đùn khối khi chuyển sang Tab 2 nếu phác thảo có biên dạng chưa đùn
  const openSolid3DTab = useCallback((thicknessMm?: number) => {
    if (activePart) {
      const targetThickness =
        typeof thicknessMm === "number" && Number.isFinite(thicknessMm) && thicknessMm >= 0.5
          ? thicknessMm
          : null;
      const validIds = new Set(activePart.sketches.map((s) => s.id));
      let updatedThickness = false;
      const cleaned = activePart.features.map((f) => {
        let nextF = f;
        if (
          (f.type === "extrude_boss" || f.type === "extrude_cut" || f.type === "revolve_boss") &&
          f.sketch_id &&
          !validIds.has(f.sketch_id)
        ) {
          nextF = { ...nextF, sketch_id: activePart.activeSketchId };
        }
        if (
          targetThickness !== null &&
          !updatedThickness &&
          nextF.type === "extrude_boss" &&
          (!nextF.sketch_id || nextF.sketch_id === activePart.activeSketchId)
        ) {
          updatedThickness = true;
          if (nextF.height_mm !== targetThickness) {
            nextF = { ...nextF, height_mm: targetThickness };
          }
        }
        return nextF;
      });
      const referenced = new Set(
        cleaned
          .filter((f) => f.type === "extrude_boss" || f.type === "extrude_cut" || f.type === "revolve_boss")
          .map((f) => f.sketch_id)
      );
      const added: CadFeature[] = [];
      for (const sk of activePart.sketches) {
        const hasAdd = sk.entities.some((e) => e.op === "add" && e.type !== "iso_hole");
        if (hasAdd && !referenced.has(sk.id)) {
          added.push({
            id: `f_auto_${sk.id}`,
            name: `Đùn khối (${sk.name})`,
            type: "extrude_boss",
            sketch_id: sk.id,
            plane: "XY",
            height_mm: targetThickness ?? 5,
            z_offset_mm: 0,
            symmetric: false,
            apply_sketch_cuts: true,
          });
        }
      }
      if (added.length > 0 || cleaned.some((f, i) => f !== activePart.features[i])) {
        patchPart(activePart.id, { features: [...cleaned, ...added] });
      }
    }
    setActiveTab("solid_3d");
  }, [activePart, patchPart]);

  // Tự động chiếu lỗ bắt vít chuẩn Datasheet từ Board/Motor ở Tab 3 sang phác thảo 2D của Chi tiết tự vẽ
  const handleProjectMountingHoles = (
    targetPartId: string,
    holes: ProjectedHoleSpec[],
    sourceName: string
  ) => {
    const target = parts.find((p) => p.id === targetPartId);
    if (!target || holes.length === 0) return;

    const newEntities: SketchEntity[] = holes.map((h, i) => ({
      id: `proj_${Date.now().toString(36).slice(-4)}_${i}`,
      type: "iso_hole",
      op: "cut",
      x: h.x,
      y: h.y,
      thread_size: h.thread_size,
      hole_fit: "clearance_normal",
    }));

    const skId = target.activeSketchId || target.sketches[0]?.id;
    patchPart(targetPartId, {
      sketches: target.sketches.map((s) =>
        s.id === skId ? { ...s, entities: [...s.entities, ...newEntities] } : s
      ),
    });
    setActivePartId(targetPartId);
    setStatusMsg(`Đã khoan ${holes.length} lỗ bắt vít chuẩn của "${sourceName}" vào "${target.name}"`);
  };

  // Send built custom part from Tab 2 directly into Tab 3 Assembly
  const handleSendPartToAssembly = (part: CadPartDocument) => {
    const resp = part.cadResponse;
    if (!resp || resp.empty || resp.vertices.length === 0) {
      setStatusMsg(`Chi tiết "${part.name}" chưa có khối 3D`);
      return;
    }
    const alreadyIn = assemblyItems.some((it) => it.source === "custom_part" && it.ref_id === part.id);
    if (!alreadyIn) {
      const dims = resp.physics?.dimensions_mm ?? [60, 40, 5];
      const item: AssemblySceneItem = {
        uid: `asm_part_${Math.random().toString(36).slice(2, 7)}`,
        source: "custom_part",
        ref_id: part.id,
        name: part.name,
        category: "custom_part",
        pos_mm: [0, 0, 0],
        rot_deg: [0, 0, 0],
        dimensions_mm: { length: dims[0], width: dims[1], height: dims[2] },
        mass_g: Number(((resp.physics?.mass_kg ?? 0.02) * 1000).toFixed(1)),
        heat_w: 0,
        unit_price_usd: 0,
        color: part.color,
        meshData: {
          vertices: resp.vertices,
          indices: resp.indices,
          face_ranges: resp.face_ranges,
          face_metadata: resp.face_metadata,
          edge_metadata: resp.edge_metadata,
        },
      };
      setAssemblyItems((prev) => [...prev, item]);
    }
    setActiveTab("assembly_3d");
    setStatusMsg(`Đã đưa "${part.name}" sang Không gian Lắp ghép 3D`);
  };

  // Rebuild active part via OpenCascade & sync updated mesh into Tab 3 Assembly live
  const activePartBuildDeps = activePart
    ? JSON.stringify({
        id: activePart.id,
        useImportedMesh: Boolean(activePart.useImportedMesh),
        sketches: activePart.sketches,
        features: activePart.features,
        materialId: activePart.materialId,
        process: activePart.process,
        infill: activePart.infill,
        orientation: activePart.orientation,
        applyTolerance: activePart.applyTolerance,
        kerfMm: activePart.kerfMm,
        nozzleMm: activePart.nozzleMm,
        toolDiameterMm: activePart.toolDiameterMm,
      })
    : "";

  const rebuildActivePart = useCallback(async () => {
    if (!activePart) return;
    const partId = activePart.id;
    // Keep authentic official GitHub STL mesh intact in Tab 2 until user edits sketch/features
    if (activePart.useImportedMesh && activePart.originalStlResponse) {
      if (activePart.cadResponse !== activePart.originalStlResponse) {
        patchPart(partId, { cadResponse: activePart.originalStlResponse });
      }
      setLoadingCad(false);
      return;
    }
    if (activePart.features.length === 0) {
      patchPart(partId, { cadResponse: null });
      setLoadingCad(false);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoadingCad(true);
    try {
      const resolvedFeatures = activePart.features.map((f) => {
        if (f.type === "boolean_combine" && f.tool_part_id) {
          const toolPart = parts.find((p) => p.id === f.tool_part_id);
          if (toolPart && toolPart.id !== activePart.id) {
            return {
              ...f,
              tool_part_payload: {
                name: toolPart.name,
                sketches: toolPart.sketches,
                features: toolPart.features,
                offset_mm: f.tool_offset_mm ?? [0, 0, 0],
                rot_deg: f.tool_rot_deg ?? [0, 0, 0],
              },
            };
          }
        }
        return f;
      });
      const res = await fetch(`${API_BASE}/api/cad/build-model`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sketches: activePart.sketches,
          features: resolvedFeatures,
          material_id: activePart.materialId,
          infill: activePart.infill,
          process: activePart.process,
          orientation: activePart.orientation,
          apply_tolerance: activePart.applyTolerance,
          kerf_mm: activePart.kerfMm,
          nozzle_mm: activePart.nozzleMm,
          tool_diameter_mm: activePart.toolDiameterMm,
          include_nut: false,
        }),
      });
      if (seq !== reqSeqRef.current) return;

      if (res.status === 404) {
        setEngineError(
          "Server Python đang chạy bản cũ. Hãy khởi động lại: engines\\.venv\\Scripts\\python.exe engines\\server.py"
        );
        return;
      }
      if (!res.ok) {
        const errText = await res.text();
        setEngineError(`Lỗi HTTP ${res.status}: ${errText.slice(0, 180)}`);
        return;
      }

      const data: CadResponse = await res.json();
      if (seq !== reqSeqRef.current) return;

      patchPart(partId, { cadResponse: data });

      // Keep any custom_part instances in Tab 3 Assembly synced with the latest B-Rep mesh!
      if (!data.empty && data.vertices.length > 0) {
        const dims = data.physics?.dimensions_mm ?? [60, 40, 5];
        const freshMesh: CadMeshData = {
          vertices: data.vertices,
          indices: data.indices,
          face_ranges: data.face_ranges,
          face_metadata: data.face_metadata,
          edge_metadata: data.edge_metadata,
        };
        setAssemblyItems((prev) =>
          prev.map((it) =>
            it.source === "custom_part" && it.ref_id === partId
              ? {
                  ...it,
                  meshData: freshMesh,
                  dimensions_mm: { length: dims[0], width: dims[1], height: dims[2] },
                  mass_g: Number(((data.physics?.mass_kg ?? 0.02) * 1000).toFixed(1)),
                }
              : it
          )
        );
      }

      if (data.cache) {
        setCacheInfo({ hit: data.cache.hit, hit_rate: data.cache.hit_rate });
      }
      setEngineOnline(true);
      setEngineError(null);
    } catch {
      if (seq !== reqSeqRef.current) return;
      setEngineOnline(false);
      setEngineError(
        "Không kết nối được Python Sidecar (127.0.0.1:18472). Hãy chạy: engines\\.venv\\Scripts\\python.exe engines\\server.py"
      );
    } finally {
      if (seq === reqSeqRef.current) setLoadingCad(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePartBuildDeps]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      rebuildActivePart();
    }, 90);
    return () => window.clearTimeout(timer);
  }, [rebuildActivePart]);

  // Build serializable document for disk storage or JSON download
  const buildSerializableDoc = (onlyPart?: CadPartDocument) => {
    const targetParts = onlyPart ? [onlyPart] : parts;
    const strippedParts = targetParts.map(
      ({ cadResponse: _cr, originalStlResponse: _osr, stlOrthoViews: _ov, ...rest }) => rest
    );
    const strippedAsm = onlyPart ? [] : assemblyItems.map(({ meshData: _m, ...rest }) => rest);
    const wires = onlyPart ? [] : assemblyWires;
    const matesList = onlyPart ? [] : assemblyMates;
    return {
      format: "robocad-studio-project",
      version: "7.0",
      saved_at: new Date().toISOString(),
      unit,
      paperSheet,
      titleBlock,
      parts: strippedParts,
      assemblyItems: strippedAsm,
      assemblyWires: wires,
      assemblyMates: matesList,
      pcbDoc: onlyPart ? null : pcbDoc,
      slamWorldSnapshot: onlyPart ? null : slamWorldSnapshot,
    };
  };

  // Nạp toàn bộ bản mẫu Robot (VD: MicroDuck chính hãng Pollen Robotics STL / Rover SLAM)
  const handleLoadRobotTemplate = async (
    tpl: FullRobotTemplate,
    targetTab: "cad_2d" | "assembly_3d",
    options: TemplateLoadOptions
  ) => {
    setLoadingTemplateId(tpl.id);
    setStatusMsg(
      tpl.mjcfEndpoint
        ? `Đang nạp bản vẽ 3 hình chiếu/3 mặt cắt & ${tpl.stats?.assemblyItems ?? "các"} chi tiết STL từ "${tpl.name}" (tư thế ${options.pose})...`
        : `Đang dựng ${tpl.parts.length} chi tiết CAD của mẫu "${tpl.name}" bằng OpenCascade...`
    );
    try {
      const clonedParts: CadPartDocument[] = structuredClone(tpl.parts);
      const clonedAsm: AssemblySceneItem[] = structuredClone(tpl.assemblyItems);
      const clonedWires: AssemblyWireRoute[] = structuredClone(tpl.assemblyWires);

      const mjcfUrl = tpl.mjcfEndpoint
        ? tpl.mjcfEndpoint.replace(/pose=[^&]+/, `pose=${encodeURIComponent(options.pose)}`)
        : null;

      const mjcfPromise: Promise<OfficialMjcfResponse | null> = mjcfUrl
        ? fetch(`${API_BASE}${mjcfUrl}`).then(async (res) => {
            if (!res.ok) {
              throw new Error(`HTTP ${res.status} khi nạp ${mjcfUrl}`);
            }
            return (await res.json()) as OfficialMjcfResponse;
          })
        : Promise.resolve(null);

      const [builtResponses, mjcfPayload] = await Promise.all([
        Promise.all(
          clonedParts.map(async (part) => {
            try {
              const res = await fetch(`${API_BASE}/api/cad/build-model`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  sketches: part.sketches,
                  features: part.features,
                  material_id: part.materialId,
                  infill: part.infill,
                  process: part.process,
                  orientation: part.orientation,
                  apply_tolerance: part.applyTolerance,
                  kerf_mm: part.kerfMm,
                  nozzle_mm: part.nozzleMm,
                  tool_diameter_mm: part.toolDiameterMm,
                  include_nut: false,
                }),
              });
              if (!res.ok) return null;
              return (await res.json()) as CadResponse;
            } catch {
              return null;
            }
          })
        ),
        mjcfPromise,
      ]);

      const meshByPartId = new Map<string, { mesh: CadMeshData; dims: [number, number, number]; massG: number }>();
      clonedParts.forEach((p, idx) => {
        const resp = builtResponses[idx];
        if (resp) {
          p.cadResponse = resp;
          if (!resp.empty && resp.vertices.length > 0) {
            meshByPartId.set(p.id, {
              mesh: {
                vertices: resp.vertices,
                indices: resp.indices,
                face_ranges: resp.face_ranges,
                face_metadata: resp.face_metadata,
              },
              dims: resp.physics?.dimensions_mm ?? [60, 40, 5],
              massG: Number(((resp.physics?.mass_kg ?? 0.02) * 1000).toFixed(1)),
            });
          }
        }
      });

      let finalParts: CadPartDocument[] = clonedParts;
      let finalAsm: AssemblySceneItem[];
      let finalWires: AssemblyWireRoute[];

      if (mjcfPayload) {
        const hydrated = hydrateOfficialMjcfAssembly(mjcfPayload, mjcfMeshCacheRef.current);
        mjcfMeshCacheRef.current = hydrated.meshMap;
        if (hydrated.cadParts.length > 0) {
          finalParts = hydrated.cadParts;
        }
        finalAsm = hydrated.items;
        finalWires = options.includeWires ? hydrated.wires : [];
        setActiveMjcfInfo({
          templateId: mjcfPayload.template_id || "microduck_official",
          pose: mjcfPayload.pose || options.pose,
          poses: mjcfPayload.available_poses ?? ["STAND", "INIT", "SIT", "FOLD"],
        });
      } else {
        finalAsm = clonedAsm.map((it) => {
          if (it.source === "custom_part") {
            const built = meshByPartId.get(it.ref_id);
            if (built) {
              return {
                ...it,
                meshData: built.mesh,
                dimensions_mm: { length: built.dims[0], width: built.dims[1], height: built.dims[2] },
                mass_g: built.massG,
              };
            }
          }
          return it;
        });
        finalWires = options.includeWires ? clonedWires : [];
      }

      if (options.mode === "merge") {
        const suffix = Date.now().toString(36).slice(-4);
        if (options.includeCadParts && finalParts.length > 0) {
          const mergedParts = finalParts.map((p) => ({ ...p, id: `${p.id}_${suffix}` }));
          setParts((prev) => [...prev, ...mergedParts]);
        }
        const uidMap = new Map<string, string>();
        const shiftedAsm = finalAsm.map((it) => {
          const nextUid = `${it.uid}_${suffix}`;
          uidMap.set(it.uid, nextUid);
          return { ...it, uid: nextUid };
        });
        const shiftedWires = finalWires.map((w) => ({
          ...w,
          uid: `${w.uid}_${suffix}`,
          from_uid: uidMap.get(w.from_uid) ?? w.from_uid,
          to_uid: uidMap.get(w.to_uid) ?? w.to_uid,
        }));
        setAssemblyItems((prev) => [...prev, ...shiftedAsm]);
        setAssemblyWires((prev) => [...prev, ...shiftedWires]);
        if (targetTab === "cad_2d" && options.includeCadParts && finalParts.some((p) => p.stlOrthoViews)) {
          setTab2dViewMode("ortho_3view");
        }
        setActiveTab(targetTab);
        setStatusMsg(
          `Đã ghép thêm "${tpl.name}" vào dự án Custom hiện tại (${shiftedAsm.length} thành phần 3D, giữ nguyên bản vẽ của bạn)`
        );
      } else {
        const nextParts = options.includeCadParts && finalParts.length > 0 ? finalParts : [createBlankPart(1)];
        setUnit(tpl.unit);
        setPaperSheet(tpl.paperSheet);
        setTitleBlock(tpl.titleBlock);
        setCurrentProjectName(`${tpl.id}_custom`);
        setParts(nextParts);
        setActivePartId(nextParts[0].id);
        setAssemblyItems(finalAsm);
        setAssemblyWires(finalWires);
        setTab2dViewMode(Boolean(nextParts[0]?.stlOrthoViews) ? "ortho_3view" : "sketch");
        setActiveTab(targetTab);
        setStatusMsg(
          `Đã nạp mẫu "${tpl.name}" (${nextParts.length} chi tiết 3 hình chiếu/mặt cắt, ${finalAsm.length} thành phần 3D, ${finalWires.length} dây điện)`
        );
      }
    } catch (err) {
      setStatusMsg(
        `Không nạp được mẫu STL (${err instanceof Error ? err.message : "Lỗi kết nối"}). Hãy khởi động lại engines/server.py!`
      );
    } finally {
      setLoadingTemplateId(null);
    }
  };

  // Nạp gói Template MJCF + STL do người dùng đã Import trong workspace/imported_templates/
  const handleLoadImportedTemplate = async (
    item: ImportedTemplateCatalogItem,
    targetTab: "cad_2d" | "assembly_3d",
    options: TemplateLoadOptions
  ) => {
    setLoadingTemplateId(item.id);
    setStatusMsg(`Đang nạp gói Template đã import "${item.name}" từ ${item.folder}...`);
    try {
      const res = await fetch(
        `${API_BASE}/api/templates/mjcf/${encodeURIComponent(item.slug)}?pose=${encodeURIComponent(options.pose)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as OfficialMjcfResponse;
      const hydrated = hydrateOfficialMjcfAssembly(payload, mjcfMeshCacheRef.current);
      mjcfMeshCacheRef.current = hydrated.meshMap;

      const nextParts =
        options.includeCadParts && hydrated.cadParts.length > 0
          ? hydrated.cadParts
          : [createBlankPart(1)];
      const nextWires = options.includeWires ? hydrated.wires : [];

      if (options.mode === "merge") {
        const suffix = Date.now().toString(36).slice(-4);
        if (options.includeCadParts && hydrated.cadParts.length > 0) {
          setParts((prev) => [...prev, ...hydrated.cadParts.map((p) => ({ ...p, id: `${p.id}_${suffix}` }))]);
        }
        setAssemblyItems((prev) => [
          ...prev,
          ...hydrated.items.map((it) => ({ ...it, uid: `${it.uid}_${suffix}` })),
        ]);
      } else {
        setCurrentProjectName(`${item.slug}_custom`);
        setTitleBlock((prev) => ({
          ...prev,
          drawingCode: item.slug.toUpperCase().slice(0, 12),
          drawingTitle: item.name.toUpperCase(),
        }));
        setParts(nextParts);
        setActivePartId(nextParts[0].id);
        setAssemblyItems(hydrated.items);
        setAssemblyWires(nextWires);
      }
      setActiveMjcfInfo({
        templateId: item.slug,
        pose: payload.pose || options.pose,
        poses: payload.available_poses ?? item.available_poses ?? ["DEFAULT"],
      });
      if (options.includeCadParts && hydrated.cadParts.some((p) => p.stlOrthoViews)) {
        setTab2dViewMode("ortho_3view");
      }
      setActiveTab(targetTab);
      setStatusMsg(
        `Đã nạp gói "${item.name}" (${hydrated.cadParts.length} chi tiết 3 hình chiếu, ${hydrated.items.length} thành phần 3D)`
      );
    } catch (err) {
      setStatusMsg(
        `Không nạp được gói Template "${item.name}" (${err instanceof Error ? err.message : "Lỗi"})`
      );
    } finally {
      setLoadingTemplateId(null);
    }
  };

  // Đổi tư thế thực từ MuJoCo Keyframe cho MicroDuck hoặc bất kỳ gói MJCF nào đã Import
  const handleSwitchMjcfPose = async (pose: string) => {
    const tid = activeMjcfInfo.templateId || "microduck_official";
    try {
      setStatusMsg(`Đang chuyển tư thế sang ${pose}...`);
      const res = await fetch(
        `${API_BASE}/api/templates/mjcf/${encodeURIComponent(tid)}?pose=${encodeURIComponent(pose)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as OfficialMjcfResponse;
      const hydrated = hydrateOfficialMjcfAssembly(payload, mjcfMeshCacheRef.current);
      mjcfMeshCacheRef.current = hydrated.meshMap;
      setAssemblyItems((prev) => {
        const extraUserItems = prev.filter((it) => {
          const itemTid =
            it.mjcfSourceTemplateId ||
            (it.ref_id.startsWith("mjcf_microduck_") ? "microduck_official" : undefined);
          return itemTid !== tid;
        });
        return [...hydrated.items, ...extraUserItems];
      });
      setActiveMjcfInfo((prev) => ({
        ...prev,
        pose: payload.pose || pose,
        poses: payload.available_poses ?? prev.poses,
      }));
      setStatusMsg(`Đã chuyển sang tư thế ${pose} (${hydrated.items.length} chi tiết STL)`);
    } catch {
      setStatusMsg("Không đổi được tư thế MJCF (kiểm tra Python Sidecar)");
    }
  };

  const handleSaveProjectToDisk = async (name: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          kind: "project",
          document: buildSerializableDoc(),
        }),
      });
      if (!res.ok) throw new Error("Save failed");
      setCurrentProjectName(name);
      await refreshLibraries();
      setStatusMsg(`Đã lưu dự án "${name}" vào workspace/drawings/projects/`);
    } catch {
      setStatusMsg("Không lưu được bản vẽ vào Kho (kiểm tra Python Sidecar)");
    }
  };

  const handleSaveSinglePartToDisk = async (name: string) => {
    if (!activePart) return;
    try {
      const res = await fetch(`${API_BASE}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          kind: "single_part",
          document: buildSerializableDoc(activePart),
        }),
      });
      if (!res.ok) throw new Error("Save failed");
      await refreshLibraries();
      setStatusMsg(`Đã lưu riêng chi tiết "${name}" vào workspace/drawings/parts/`);
    } catch {
      setStatusMsg("Không lưu được chi tiết vào Kho");
    }
  };

  const handleQuickSaveDrawing = useCallback(() => {
    const name = currentProjectName || titleBlock.drawingTitle || "Ban_ve_1";
    handleSaveProjectToDisk(name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProjectName, titleBlock, parts, assemblyItems, unit, paperSheet]);

  const applyParsedProjectDoc = (parsed: Record<string, unknown>, label: string) => {
    if (typeof parsed.unit === "string") setUnit(parsed.unit as DisplayUnit);
    if (typeof parsed.paperSheet === "string") setPaperSheet(parsed.paperSheet as PaperSheetId);
    if (parsed.titleBlock && typeof parsed.titleBlock === "object") {
      setTitleBlock({ ...DEFAULT_TITLE_BLOCK, ...(parsed.titleBlock as Partial<TitleBlockMeta>) });
    }

    let loadedParts: CadPartDocument[] = [];
    if (Array.isArray(parsed.parts) && parsed.parts.length > 0) {
      loadedParts = parsed.parts as CadPartDocument[];
      setParts(loadedParts);
      setActivePartId(loadedParts[0].id);
    } else if (Array.isArray(parsed.sketches) && parsed.sketches.length > 0) {
      const p = createBlankPart(1);
      p.sketches = parsed.sketches as CadPartDocument["sketches"];
      p.activeSketchId = p.sketches[0].id;
      p.features = (parsed.features as CadFeature[]) ?? [];
      p.placedAccessories = (parsed.placedAccessories as CadPartDocument["placedAccessories"]) ?? [];
      loadedParts = [p];
      setParts([p]);
      setActivePartId(p.id);
    }

    const loadedAsm: AssemblySceneItem[] = Array.isArray(parsed.assemblyItems)
      ? (parsed.assemblyItems as AssemblySceneItem[])
      : [];
    setAssemblyItems(loadedAsm);

    if (parsed.pcbDoc && typeof parsed.pcbDoc === "object") {
      setPcbDoc(parsed.pcbDoc as Record<string, unknown>);
    }
    if (parsed.slamWorldSnapshot && typeof parsed.slamWorldSnapshot === "object") {
      setSlamWorldSnapshot(
        parsed.slamWorldSnapshot as {
          presetId: string;
          obstacles: unknown[];
          actors: unknown[];
          goal: [number, number] | null;
          waypoints?: [number, number][];
          loopPatrol?: boolean;
          fleetCount?: number;
        }
      );
    }

    // Re-hydrate STL meshes + 3-view/3-section drawings for ANY referenced MJCF template (MicroDuck or user ZIP)
    const neededTplIds = new Set<string>();
    for (const p of loadedParts) {
      if (p.mjcfSourceTemplateId) neededTplIds.add(p.mjcfSourceTemplateId);
      else if (p.id.startsWith("md_stl_") || (p.importedMeshKey && p.importedMeshKey.endsWith("__upright"))) {
        neededTplIds.add("microduck_official");
      }
    }
    for (const it of loadedAsm) {
      if (it.mjcfSourceTemplateId) neededTplIds.add(it.mjcfSourceTemplateId);
      else if (it.ref_id.startsWith("mjcf_microduck_")) neededTplIds.add("microduck_official");
    }

    if (neededTplIds.size > 0) {
      Promise.all(
        Array.from(neededTplIds).map(async (tid) => {
          try {
            const res = await fetch(`${API_BASE}/api/templates/mjcf/${encodeURIComponent(tid)}?pose=STAND`);
            if (!res.ok) return null;
            const payload = (await res.json()) as OfficialMjcfResponse;
            return { tid, payload, hydrated: hydrateOfficialMjcfAssembly(payload, mjcfMeshCacheRef.current) };
          } catch {
            return null;
          }
        })
      ).then((results) => {
        const valid = results.filter((r): r is NonNullable<typeof r> => r !== null);
        if (valid.length === 0) return;

        const combinedMeshMap = new Map(mjcfMeshCacheRef.current);
        const cadPartByMeshKey = new Map<string, CadPartDocument>();
        for (const r of valid) {
          r.hydrated.meshMap.forEach((v, k) => combinedMeshMap.set(k, v));
          for (const cp of r.hydrated.cadParts) {
            if (cp.importedMeshKey) cadPartByMeshKey.set(cp.importedMeshKey, cp);
          }
        }
        mjcfMeshCacheRef.current = combinedMeshMap;

        const first = valid[0];
        setActiveMjcfInfo({
          templateId: first.tid,
          pose: first.payload.pose || "STAND",
          poses: first.payload.available_poses ?? ["STAND", "INIT", "SIT", "FOLD"],
        });

        setParts((prev) =>
          prev.map((p) => {
            if (!p.importedMeshKey) return p;
            const refCp = cadPartByMeshKey.get(p.importedMeshKey);
            if (!refCp) return p;
            return {
              ...p,
              stlOrthoViews: p.stlOrthoViews ?? refCp.stlOrthoViews ?? null,
              originalStlResponse: refCp.originalStlResponse ?? null,
              cadResponse: p.useImportedMesh ? (refCp.originalStlResponse ?? p.cadResponse) : p.cadResponse,
            };
          })
        );

        setAssemblyItems((prev) =>
          prev.map((it) => {
            if (!it.ref_id.startsWith("mjcf_") || it.meshData) return it;
            const key = it.mesh_key || it.ref_id.replace(/^mjcf_[^_]+_/, "");
            return { ...it, meshData: combinedMeshMap.get(key) ?? null };
          })
        );
      });
    }

    if (Array.isArray(parsed.assemblyWires)) {
      setAssemblyWires(parsed.assemblyWires as AssemblyWireRoute[]);
    } else {
      setAssemblyWires([]);
    }
    if (Array.isArray(parsed.assemblyMates)) {
      setAssemblyMates(parsed.assemblyMates as AssemblyMateConstraint[]);
    } else {
      setAssemblyMates([]);
    }
    if (typeof parsed.project_name === "string") setCurrentProjectName(parsed.project_name);
    setStatusMsg(`Đã mở bản vẽ: ${label}`);
  };

  const handleOpenSavedProject = async (id: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/projects/${encodeURIComponent(id)}`);
      if (!res.ok) throw new Error("Load failed");
      const parsed = await res.json();
      applyParsedProjectDoc(parsed, parsed.project_name || id);
    } catch {
      setStatusMsg(`Không mở được bản vẽ "${id}"`);
    }
  };

  const handleMergePartsFromSavedProject = async (id: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/projects/${encodeURIComponent(id)}`);
      if (!res.ok) throw new Error("Load failed");
      const parsed = await res.json();
      if (Array.isArray(parsed.parts) && parsed.parts.length > 0) {
        const imported: CadPartDocument[] = (parsed.parts as CadPartDocument[]).map((p, idx) => ({
          ...p,
          id: `imp_${Date.now().toString(36).slice(-4)}_${idx}`,
          color: PART_COLORS[(parts.length + idx) % PART_COLORS.length],
          cadResponse: null,
        }));
        setParts((prev) => [...prev, ...imported]);
        setActivePartId(imported[0].id);
        setStatusMsg(`Đã ghép thêm ${imported.length} chi tiết từ "${parsed.project_name || id}"`);
      }
    } catch {
      setStatusMsg(`Không ghép được chi tiết từ "${id}"`);
    }
  };

  const handleDeleteSavedProject = async (id: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/projects/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        await refreshLibraries();
        setStatusMsg(`Đã xóa bản vẽ "${id}" khỏi Kho`);
      }
    } catch {
      // ignore
    }
  };

  // Quick add a 3D feature from the SolidWorks Command Palette (S / Ctrl+K)
  const addQuickFeatureFromPalette = useCallback(
    (type: CadFeature["type"]) => {
      if (!activePart) return;
      const fid = `f_${type}_${Date.now().toString(36).slice(-4)}`;
      const skId = activePart.activeSketchId || activePart.sketches[0]?.id;
      let feat: CadFeature;
      switch (type) {
        case "extrude_boss":
          feat = { id: fid, name: "Đùn khối (Extrude Boss)", type, sketch_id: skId, plane: "XY", height_mm: 10, z_offset_mm: 0, apply_sketch_cuts: true };
          break;
        case "loft_boss":
          feat = {
            id: fid,
            name: "Đùn chuyển tiết diện (Loft)",
            type,
            loft_axis: "Z",
            ruled: false,
            loft_sections: [
              { shape: "rect", z_mm: 0, width_mm: 80, height_mm: 60, corner_radius_mm: 10 },
              { shape: "ellipse", z_mm: 24, width_mm: 52, height_mm: 36 },
            ],
          };
          break;
        case "sweep_boss":
          feat = {
            id: fid,
            name: "Quét ống cong (Sweep)",
            type,
            profile_shape: "ellipse",
            profile_w_mm: 14,
            profile_h_mm: 10,
            path_plane: "XZ",
            path_points: [[0, 0], [20, 26], [52, 26], [70, 0]],
          };
          break;
        case "dome":
          feat = { id: fid, name: "Mái vòm (Dome)", type, dome_height_mm: 10, dome_face: "top" };
          break;
        case "pattern_3d":
          feat = {
            id: fid,
            name: "Mảng lặp 3D (Pattern)",
            type,
            pattern_mode: "linear",
            pattern_axis: "Z",
            count_x: 2,
            count_y: 2,
            spacing_x_mm: 40,
            spacing_y_mm: 40,
            count: 4,
            angle_span_deg: 360,
          };
          break;
        case "mounting_boss":
          feat = {
            id: fid,
            name: "Trụ bắt vít (Mounting Boss)",
            type,
            outer_d_mm: 7,
            thread_size: threadSize || "M3",
            height_mm: 12,
            z_base_mm: 0,
            points: [[-25, -20], [25, -20], [25, 20], [-25, 20]],
          };
          break;
        case "split_body":
          feat = {
            id: fid,
            name: "Tách vỏ (Split Body)",
            type,
            plane: "XY",
            z_offset_mm: 10,
            keep: "positive",
          };
          break;
        case "shell":
          feat = { id: fid, name: "Làm rỗng vỏ (Shell)", type, wall_thickness_mm: 2.2, opening: "bottom" };
          break;
        case "fillet":
          feat = { id: fid, name: "Bo tròn cạnh (Fillet)", type, radius_mm: 2, edges: "top" };
          break;
        case "chamfer":
          feat = { id: fid, name: "Vát mép (Chamfer)", type, distance_mm: 1, edges: "top" };
          break;
        case "hole_wizard":
          feat = {
            id: fid,
            name: `Lỗ ISO ${threadSize}`,
            type,
            thread_size: threadSize || "M3",
            hole_fit: holeFit || "clearance_normal",
            face: "top",
            through_all: true,
            points: [[0, 0]],
          };
          break;
        default:
          return;
      }
      patchActivePart({ features: [...activePart.features, feat] });
      setActiveTab("solid_3d");
      setStatusMsg(`Đã thêm lệnh "${feat.name}" từ bảng lệnh nhanh`);
    },
    [activePart, holeFit, patchActivePart, threadSize]
  );

  // Autosave check on mount (localStorage key "robocad_autosave_v1")
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as AutosavePayload;
      const doc = parsed?.doc;
      if (!doc || typeof doc !== "object") return;
      const docParts = Array.isArray(doc.parts) ? (doc.parts as CadPartDocument[]) : [];
      const docAsm = Array.isArray(doc.assemblyItems) ? (doc.assemblyItems as AssemblySceneItem[]) : [];
      const hasContent =
        docAsm.length > 0 ||
        Boolean(doc.pcbDoc) ||
        Boolean(doc.slamWorldSnapshot) ||
        docParts.some(
          (p) =>
            (Array.isArray(p.features) && p.features.length > 0) ||
            (Array.isArray(p.sketches) && p.sketches.some((s) => Array.isArray(s.entities) && s.entities.length > 0))
        );
      if (hasContent && typeof parsed.savedAt === "string") {
        setRecoveryOffer(parsed);
      }
    } catch {
      // ignore corrupted autosave
    }
  }, []);

  // Debounced autosave (2500 ms) whenever project has meaningful content
  useEffect(() => {
    const hasContent =
      assemblyItems.length > 0 ||
      Boolean(pcbDoc) ||
      Boolean(slamWorldSnapshot) ||
      parts.some(
        (p) =>
          p.features.length > 0 ||
          p.sketches.some((s) => s.entities.length > 0)
      );
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      try {
        const payload: AutosavePayload = {
          savedAt: new Date().toISOString(),
          projectName: currentProjectName || "Ban_ve_1",
          doc: buildSerializableDoc() as unknown as Record<string, unknown>,
        };
        window.localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
      } catch {
        // ignore quota errors
      }
    }, 2500);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, assemblyItems, assemblyWires, unit, paperSheet, titleBlock, currentProjectName, pcbDoc, slamWorldSnapshot]);

  const handleRestoreAutosave = () => {
    if (!recoveryOffer) return;
    applyParsedProjectDoc(recoveryOffer.doc, `Phiên tự lưu (${recoveryOffer.projectName})`);
    setCurrentProjectName(recoveryOffer.projectName);
    setRecoveryOffer(null);
  };

  const handleDismissAutosave = () => {
    setRecoveryOffer(null);
    try {
      window.localStorage.removeItem(AUTOSAVE_KEY);
    } catch {
      // ignore
    }
  };

  // Global shortcuts: Ctrl+S (save), Ctrl+K or S outside inputs (Command Palette), Esc (close palette)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleQuickSaveDrawing();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
        setPaletteQuery("");
        setPaletteActiveIdx(0);
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !isInputFocused && e.key.toLowerCase() === "s") {
        e.preventDefault();
        setShowCommandPalette(true);
        setPaletteQuery("");
        setPaletteActiveIdx(0);
        return;
      }
      if (e.key === "Escape" && showCommandPalette) {
        setShowCommandPalette(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleQuickSaveDrawing, showCommandPalette]);

  useEffect(() => {
    if (showCommandPalette) {
      window.setTimeout(() => paletteInputRef.current?.focus(), 20);
    }
  }, [showCommandPalette]);

  // Download standalone .robocad.json file (Native Windows Save Dialog in PC App mode)
  const handleSaveProject = async () => {
    const doc = buildSerializableDoc();
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
    const filename = `${currentProjectName || titleBlock.drawingCode || "robocad"}.robocad.json`;
    const res = await saveExportBlob(blob, filename);
    if (res.cancelled) return;
    setStatusMsg(res.path ? `Đã lưu dự án tại ${res.path}` : `Đã tải file ${filename}`);
  };

  const handleLoadProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      applyParsedProjectDoc(parsed, file.name);
    } catch {
      setStatusMsg("Tệp dự án .robocad.json không hợp lệ");
    } finally {
      e.target.value = "";
    }
  };

  const exportFile = async (fmt: "stl" | "step" | "3mf" | "dxf") => {
    if (!activePart) return;
    // Direct authentic binary STL export when inspecting an official/imported STL mesh
    if (fmt === "stl" && activePart.useImportedMesh && activePart.cadResponse && activePart.cadResponse.vertices.length > 0) {
      const { blob, triCount } = buildBinaryStlBlob(activePart.cadResponse);
      const safeName = activePart.name.replace(/[^a-zA-Z0-9_-]+/g, "_");
      const filename = `${safeName}_official.stl`;
      const saved = await saveExportBlob(blob, filename);
      if (saved.cancelled) return;
      setStatusMsg(
        saved.path
          ? `Đã lưu file STL gốc tại ${saved.path} (${triCount} tam giác, ${(blob.size / 1024).toFixed(1)} KB)`
          : `Đã tải trực tiếp file STL gốc "${filename}" (${triCount} tam giác, ${(blob.size / 1024).toFixed(1)} KB)`
      );
      return;
    }

    if (activePart.features.length === 0) {
      setStatusMsg("Cần dựng ít nhất 1 khối 3D trước khi xuất file");
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/cad/export-model`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sketches: activePart.sketches,
          features: activePart.features,
          material_id: activePart.materialId,
          format: fmt,
          apply_tolerance: activePart.applyTolerance,
          orientation: activePart.orientation,
          process: activePart.process,
          kerf_mm: activePart.kerfMm,
          filename: activePart.name.replace(/\s+/g, "_"),
        }),
      });
      if (!res.ok) throw new Error("Export failed");
      const data = await res.json();
      setStatusMsg(`Đã xuất ${fmt.toUpperCase()} tại ${data.path} (${data.size_bytes} bytes)`);
    } catch {
      setStatusMsg(`Xuất file ${fmt.toUpperCase()} thất bại`);
    }
  };

  const activeResp = activePart?.cadResponse ?? null;
  const activeMeshData: CadMeshData | null =
    activeResp && !activeResp.empty && activeResp.vertices.length > 0
      ? {
          vertices: activeResp.vertices,
          indices: activeResp.indices,
          face_ranges: activeResp.face_ranges,
          face_metadata: activeResp.face_metadata,
          edge_metadata: activeResp.edge_metadata,
        }
      : null;

  const handleApplyAiDesign = useCallback(
    async (result: AiDesignResponse) => {
      const incomingParts = Array.isArray(result.parts) ? result.parts : [];
      const builtEntries = await Promise.all(
        incomingParts.map(async (rawP, idx) => {
          const p: CadPartDocument = {
            id: rawP.id || `ai_part_${idx + 1}`,
            name: rawP.name || `Chi tiết AI ${idx + 1}`,
            color: rawP.color || PART_COLORS[idx % PART_COLORS.length],
            sketches: Array.isArray(rawP.sketches) && rawP.sketches.length > 0 ? rawP.sketches : [],
            activeSketchId:
              rawP.activeSketchId || (rawP.sketches && rawP.sketches[0]?.id) || "",
            features: Array.isArray(rawP.features) ? rawP.features : [],
            placedAccessories: [],
            materialId: rawP.materialId || activePart?.materialId || "PETG_Tough",
            process: rawP.process || activePart?.process || "3d_print_fdm",
            infill: typeof rawP.infill === "number" ? rawP.infill : 0.4,
            orientation: rawP.orientation || "XY",
            applyTolerance: rawP.applyTolerance !== false,
            kerfMm: typeof rawP.kerfMm === "number" ? rawP.kerfMm : 0.15,
            nozzleMm: typeof rawP.nozzleMm === "number" ? rawP.nozzleMm : 0.4,
            toolDiameterMm: typeof rawP.toolDiameterMm === "number" ? rawP.toolDiameterMm : 3.175,
            useImportedMesh: false,
            cadResponse: null,
          };
          if (p.features.length === 0) {
            return { part: p, resp: null as CadResponse | null };
          }
          try {
            const res = await fetch(`${API_BASE}/api/cad/build-model`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                sketches: p.sketches,
                features: p.features,
                material_id: p.materialId,
                infill: p.infill,
                process: p.process,
                orientation: p.orientation,
                apply_tolerance: p.applyTolerance,
                kerf_mm: p.kerfMm,
                nozzle_mm: p.nozzleMm,
                tool_diameter_mm: p.toolDiameterMm,
                include_nut: false,
              }),
            });
            if (!res.ok) return { part: p, resp: null as CadResponse | null };
            const data = (await res.json()) as CadResponse;
            p.cadResponse = data;
            return { part: p, resp: data };
          } catch {
            return { part: p, resp: null as CadResponse | null };
          }
        })
      );

      const hydratedParts = builtEntries.map((e) => e.part);
      const builtByPartId = new Map<
        string,
        { mesh: CadMeshData; dims: [number, number, number]; massG: number }
      >();
      for (const { part, resp } of builtEntries) {
        if (resp && !resp.empty && resp.vertices.length > 0) {
          builtByPartId.set(part.id, {
            mesh: {
              vertices: resp.vertices,
              indices: resp.indices,
              face_ranges: resp.face_ranges,
              face_metadata: resp.face_metadata,
              edge_metadata: resp.edge_metadata,
            },
            dims: resp.physics?.dimensions_mm ?? [60, 40, 5],
            massG: Number(((resp.physics?.mass_kg ?? 0.02) * 1000).toFixed(1)),
          });
        }
      }

      const hydrateAsmItems = (items: AssemblySceneItem[]): AssemblySceneItem[] =>
        items.map((it) => {
          if (it.source === "custom_part") {
            const built = builtByPartId.get(it.ref_id);
            if (built) {
              return {
                ...it,
                meshData: built.mesh,
                dimensions_mm: {
                  length: built.dims[0],
                  width: built.dims[1],
                  height: built.dims[2],
                },
                mass_g: built.massG,
              };
            }
          }
          return it;
        });

      if (result.apply_mode === "update_active_part" && activePart && hydratedParts.length >= 1) {
        const updated = hydratedParts[0];
        const nextActiveId = activePart.id;
        patchPart(nextActiveId, {
          name: updated.name,
          sketches: updated.sketches,
          activeSketchId: updated.activeSketchId,
          features: updated.features,
          materialId: updated.materialId,
          process: updated.process,
          infill: updated.infill,
          orientation: updated.orientation,
          useImportedMesh: false,
          cadResponse: updated.cadResponse,
        });
        const built = builtByPartId.get(updated.id);
        if (built) {
          setAssemblyItems((prev) =>
            prev.map((it) =>
              it.source === "custom_part" && it.ref_id === nextActiveId
                ? {
                    ...it,
                    name: updated.name,
                    meshData: built.mesh,
                    dimensions_mm: {
                      length: built.dims[0],
                      width: built.dims[1],
                      height: built.dims[2],
                    },
                    mass_g: built.massG,
                  }
                : it
            )
          );
        }
        if (result.assemblyItems.length > 0) {
          setAssemblyItems(hydrateAsmItems(result.assemblyItems));
          setAssemblyWires(result.assemblyWires);
        }
        setActiveTab(result.target_tab || "solid_3d");
        setStatusMsg(`AI Co-Pilot đã cập nhật "${updated.name}": ${result.summary}`);
      } else if (result.apply_mode === "add_part" && hydratedParts.length > 0) {
        setParts((prev) => [...prev, ...hydratedParts]);
        setActivePartId(hydratedParts[0].id);
        if (result.assemblyItems.length > 0) {
          setAssemblyItems((prev) => [...prev, ...hydrateAsmItems(result.assemblyItems)]);
        }
        if (result.assemblyWires.length > 0) {
          setAssemblyWires((prev) => [...prev, ...result.assemblyWires]);
        }
        setActiveTab(result.target_tab || "solid_3d");
        setStatusMsg(`AI Co-Pilot đã thêm ${hydratedParts.length} chi tiết: ${result.summary}`);
      } else {
        const nextParts = hydratedParts.length > 0 ? hydratedParts : [createBlankPart(1)];
        setParts(nextParts);
        setActivePartId(nextParts[0].id);
        setAssemblyItems(hydrateAsmItems(result.assemblyItems || []));
        setAssemblyWires(result.assemblyWires || []);
        if (result.project_name) setCurrentProjectName(result.project_name);
        setTitleBlock((prev) => ({
          ...prev,
          drawingTitle: (result.project_name || result.summary || prev.drawingTitle).toUpperCase().slice(0, 48),
        }));
        if (result.target_tab === "cad_2d") setTab2dViewMode("sketch");
        setActiveTab(result.target_tab || (result.assemblyItems.length > 0 ? "assembly_3d" : "solid_3d"));
        setStatusMsg(`AI Co-Pilot đã dựng sản phẩm mới: ${result.summary}`);
      }
    },
    [activePart, patchPart]
  );

  const handleApplyAiPipeline = useCallback(
    async (res: AiPipelineResponse) => {
      if (res.design_source === "official_mjcf" && res.official_mjcf_payload) {
        const hydrated = hydrateOfficialMjcfAssembly(
          res.official_mjcf_payload as unknown as OfficialMjcfResponse,
          mjcfMeshCacheRef.current
        );
        mjcfMeshCacheRef.current = hydrated.meshMap;
        if (hydrated.cadParts.length > 0) {
          setParts(hydrated.cadParts);
          setActivePartId(hydrated.cadParts[0].id);
        }
        setAssemblyItems(hydrated.items);
        setAssemblyWires(hydrated.wires);
        setActiveMjcfInfo({
          templateId: String(res.official_mjcf_payload.template_id ?? res.robot_archetype),
          pose: String(res.official_mjcf_payload.pose ?? "STAND"),
          poses: Array.isArray(res.official_mjcf_payload.available_poses)
            ? (res.official_mjcf_payload.available_poses as string[])
            : ["STAND", "INIT", "SIT", "FOLD"],
        });
        setTab2dViewMode("ortho_3view");
      } else if (res.cad_design) {
        await handleApplyAiDesign(res.cad_design);
      }

      if (res.project_name) {
        setCurrentProjectName(res.project_name);
        setTitleBlock((prev) => ({
          ...prev,
          drawingTitle: res.project_name.toUpperCase().slice(0, 48),
        }));
      }

      // Hydrate Tabs 4, 5, 6, 7 simultaneously!
      setLastSimResult(res.sim_result);
      setLastMathResult(res.math_result);
      if (res.deployed_controller) {
        setDeployedControllers((prev) => {
          const filtered = prev.filter((c) => c.id !== res.deployed_controller.id);
          return [res.deployed_controller, ...filtered];
        });
        setActiveMathControllerId(res.deployed_controller.id);
      }
      setLastAdvisorResult(res.advisor_result);
      setLastSlamResult(res.slam_result);

      setActiveTab("assembly_3d");
      setStatusMsg(`AI 7-Tab Pipeline đã hoàn tất "${res.project_name}" — bấm các Tab 1..7 để kiểm tra từng bước`);
    },
    [handleApplyAiDesign]
  );

  const aiCurrentContext = useMemo(() => {
    const activeDims = activePart?.cadResponse?.physics?.dimensions_mm ?? null;
    const compactActive = activePart
      ? {
          id: activePart.id,
          name: activePart.name,
          materialId: activePart.materialId,
          process: activePart.process,
          orientation: activePart.orientation,
          sketches: activePart.sketches,
          features: activePart.features,
        }
      : null;
    return {
      active_part: compactActive,
      active_part_dims_mm: activeDims,
      assembly_count: assemblyItems.length,
    };
  }, [activePart, assemblyItems.length]);

  const handleApplyRecommendedMaterial = useCallback(
    (materialId: string) => {
      if (!activePart) return;
      patchActivePart({ materialId });
      setStatusMsg(`Đã áp dụng vật liệu đề xuất "${materialId}" cho chi tiết "${activePart.name}"`);
    },
    [activePart, patchActivePart]
  );

  const handleAddRecommendedHardware = useCallback(
    (entries: Array<{ id: string; qty: number }>) => {
      const added: AssemblySceneItem[] = [];
      let offsetIdx = assemblyItems.length;
      for (const entry of entries) {
        const hw = hardwareParts.find((h) => h.id === entry.id);
        if (!hw) continue;
        const dims = hw.dimensions_mm ?? { length: 40, width: 30, height: 15 };
        const massG = Number((((hw.physics?.mass_kg ?? 0.03) * 1000)).toFixed(1));
        for (let k = 0; k < Math.max(1, entry.qty); k++) {
          const row = Math.floor(offsetIdx / 4);
          const col = offsetIdx % 4;
          added.push({
            uid: `adv_${hw.id}_${Date.now().toString(36).slice(-4)}_${offsetIdx}`,
            source: "hardware",
            ref_id: hw.id,
            name: entry.qty > 1 ? `${hw.name} #${k + 1}` : hw.name,
            category: hw.category,
            pos_mm: [col * 75 - 110, row * 65 - 40, dims.height * 0.5],
            rot_deg: [0, 0, 0],
            dimensions_mm: { length: dims.length, width: dims.width, height: dims.height },
            mass_g: massG,
            heat_w: hw.electrical_thermal?.heat_dissipation_w ?? 0,
            unit_price_usd: hw.unit_price_usd ?? 0,
            color:
              hw.category === "battery"
                ? "#eab308"
                : hw.category === "board"
                  ? "#10b981"
                  : hw.category === "driver"
                    ? "#ec4899"
                    : "#6366f1",
          });
          offsetIdx += 1;
        }
      }
      if (added.length > 0) {
        setAssemblyItems((prev) => [...prev, ...added]);
        setActiveTab("assembly_3d");
        setStatusMsg(`Đã thêm ${added.length} linh kiện đề xuất từ Tab 6 sang Không gian Lắp ghép Tab 3`);
      }
    },
    [assemblyItems.length, hardwareParts]
  );

  const paletteCommands: PaletteCommand[] = useMemo(
    () => [
      { id: "ai_copilot", group: "AI Co-Pilot", label: "Mở AI Tạo sản phẩm (Gemini / OpenAI / Ollama / Offline)", hint: "AI", run: () => setShowAiCopilot(true) },
      { id: "nav_2d_sketch", group: "Điều hướng", label: "Mở Tab 1 — Phác thảo 2D (AutoCAD)", hint: "Tab 1", run: () => { setTab2dViewMode("sketch"); setActiveTab("cad_2d"); } },
      { id: "nav_2d_ortho", group: "Điều hướng", label: "Mở Tab 1 — Bản vẽ kỹ thuật 3 mặt chiếu", hint: "ISO 4-Góc", run: () => { setTab2dViewMode("ortho_3view"); setActiveTab("cad_2d"); } },
      { id: "nav_3d", group: "Điều hướng", label: "Mở Tab 2 — Dựng khối 3D (SolidWorks)", hint: "Tab 2", run: openSolid3DTab },
      { id: "nav_asm", group: "Điều hướng", label: "Mở Tab 3 — Lắp ghép 3D", hint: "Tab 3", run: () => setActiveTab("assembly_3d") },
      { id: "nav_sim4", group: "Điều hướng", label: "Mở Tab 4 — Mô phỏng Động lực học 4-Block (MuJoCo)", hint: "Tab 4", run: () => setActiveTab("sim_4d") },
      { id: "nav_math5", group: "Điều hướng", label: "Mở Tab 5 — MathLab (Công thức & Sinh code MATLAB/C++)", hint: "Tab 5", run: () => setActiveTab("math_lab") },
      { id: "nav_adv6", group: "Điều hướng", label: "Mở Tab 6 — Gợi ý Chọn Động cơ / Pin / Vật liệu", hint: "Tab 6", run: () => setActiveTab("advisor_6") },
      { id: "nav_slam7", group: "Điều hướng", label: "Mở Tab 7 — Bản đồ, LiDAR 2D & SLAM Sandbox", hint: "Tab 7", run: () => setActiveTab("slam_7") },
      { id: "nav_pcb8", group: "Điều hướng", label: "Mở Tab 8 — Thiết kế Mạch điện, PCB 2 lớp & Gerber/KiCad", hint: "Tab 8", run: () => setActiveTab("pcb_8") },
      { id: "feat_extrude", group: "Lệnh 3D SolidWorks", label: "Đùn khối (Extrude Boss)", hint: "extrude_boss", run: () => addQuickFeatureFromPalette("extrude_boss") },
      { id: "feat_loft", group: "Lệnh 3D SolidWorks", label: "Đùn chuyển tiết diện (Loft Boss)", hint: "loft_boss", run: () => addQuickFeatureFromPalette("loft_boss") },
      { id: "feat_sweep", group: "Lệnh 3D SolidWorks", label: "Quét ống cong (Sweep Boss)", hint: "sweep_boss", run: () => addQuickFeatureFromPalette("sweep_boss") },
      { id: "feat_dome", group: "Lệnh 3D SolidWorks", label: "Mái vòm cong (Dome)", hint: "dome", run: () => addQuickFeatureFromPalette("dome") },
      { id: "feat_pattern", group: "Lệnh 3D SolidWorks", label: "Mảng lặp 3D (Linear / Circular Pattern)", hint: "pattern_3d", run: () => addQuickFeatureFromPalette("pattern_3d") },
      { id: "feat_boss", group: "Lệnh 3D SolidWorks", label: "Trụ bắt vít có lỗ (Mounting Boss)", hint: "mounting_boss", run: () => addQuickFeatureFromPalette("mounting_boss") },
      { id: "feat_split", group: "Lệnh 3D SolidWorks", label: "Tách đôi vỏ (Split Body)", hint: "split_body", run: () => addQuickFeatureFromPalette("split_body") },
      { id: "feat_shell", group: "Lệnh 3D SolidWorks", label: "Làm rỗng vỏ (Shell)", hint: "shell", run: () => addQuickFeatureFromPalette("shell") },
      { id: "feat_fillet", group: "Lệnh 3D SolidWorks", label: "Bo tròn cạnh (Fillet)", hint: "fillet", run: () => addQuickFeatureFromPalette("fillet") },
      { id: "feat_chamfer", group: "Lệnh 3D SolidWorks", label: "Vát mép cạnh (Chamfer)", hint: "chamfer", run: () => addQuickFeatureFromPalette("chamfer") },
      { id: "feat_hole", group: "Lệnh 3D SolidWorks", label: "Khoan lỗ ren chuẩn ISO (Hole Wizard)", hint: "hole_wizard", run: () => addQuickFeatureFromPalette("hole_wizard") },
      { id: "tpl_open", group: "Mẫu & Dự án", label: "Mở kho mẫu Robot (MicroDuck / Orion)", hint: "Templates", run: () => setShowTemplates(true) },
      { id: "proj_open", group: "Mẫu & Dự án", label: "Mở kho bản vẽ đã lưu", hint: "Ctrl+O", run: () => setShowSavedDrawings(true) },
      { id: "proj_save", group: "Mẫu & Dự án", label: "Lưu nhanh bản vẽ hiện tại", hint: "Ctrl+S", run: handleQuickSaveDrawing },
      { id: "exp_dxf", group: "Xuất file sản xuất", label: "Xuất bản vẽ AutoCAD DXF", hint: ".dxf", run: () => exportFile("dxf") },
      { id: "exp_stl", group: "Xuất file sản xuất", label: "Xuất lưới in 3D STL", hint: ".stl", run: () => exportFile("stl") },
      { id: "exp_3mf", group: "Xuất file sản xuất", label: "Xuất gói in 3D 3MF", hint: ".3mf", run: () => exportFile("3mf") },
      { id: "exp_step", group: "Xuất file sản xuất", label: "Xuất mô hình chính xác STEP", hint: ".step", run: () => exportFile("step") },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activePart, openSolid3DTab, addQuickFeatureFromPalette, handleQuickSaveDrawing]
  );

  const filteredPaletteCommands = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return paletteCommands;
    return paletteCommands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        c.hint.toLowerCase().includes(q)
    );
  }, [paletteCommands, paletteQuery]);

  const executePaletteCommand = (cmd: PaletteCommand | undefined) => {
    if (!cmd) return;
    setShowCommandPalette(false);
    setPaletteQuery("");
    cmd.run();
  };

  const formattedRecoveryTime = useMemo(() => {
    if (!recoveryOffer) return "";
    try {
      return new Date(recoveryOffer.savedAt).toLocaleString("vi-VN");
    } catch {
      return recoveryOffer.savedAt;
    }
  }, [recoveryOffer]);

  const activeTabMeta: Record<MainTab, string> = {
    cad_2d: "Bản vẽ 2D & ISO",
    solid_3d: "Dựng khối 3D (B-Rep)",
    assembly_3d: "Lắp ghép 3D",
    sim_4d: "Mô phỏng & CFD",
    math_lab: "MathLab & Robotics",
    advisor_6: "Tư vấn Linh kiện",
    slam_7: "Gazebo + RViz2",
    pcb_8: "Mạch điện & PCB",
  };

  return (
    <div className={`studio-shell ${focusMode ? "focus-mode-active" : ""}`}>
      {/* Minimal 40px Desktop Header (Fusion 360 / Linear / Foxglove style) */}
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <div className="brand-icon">
              <Box size={14} />
            </div>
            <span>RoboCAD Studio</span>
          </div>
          <div className="topbar-breadcrumb">
            <span>{activeTabMeta[activeTab]}</span>
            {activePart && (
              <>
                <span style={{ opacity: 0.45 }}>/</span>
                <b>{activePart.name}</b>
              </>
            )}
          </div>
        </div>

        <button
          className="cmd-pill"
          onClick={() => {
            setShowCommandPalette(true);
            setPaletteQuery("");
            setPaletteActiveIdx(0);
          }}
          title="Tìm nhanh lệnh, công cụ, chi tiết (Phím S hoặc Ctrl+K)"
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Search size={12} />
            <span>Tìm lệnh, công cụ, chi tiết...</span>
          </span>
          <kbd>Ctrl+K</kbd>
        </button>

        <div className="btn-row">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.robocad.json"
            style={{ display: "none" }}
            onChange={handleLoadProjectFile}
          />
          <button
            className="btn"
            style={{ borderColor: "rgba(56, 189, 248, 0.35)", color: "#7dd3fc" }}
            title="Mở bản mẫu Robot hoàn chỉnh"
            onClick={() => setShowTemplates(true)}
          >
            <Sparkles size={12} /> Mẫu
          </button>
          <button className="btn" title="Mở / Quản lý bản vẽ đã lưu" onClick={() => setShowSavedDrawings(true)}>
            <FolderOpen size={12} /> Kho ({savedProjects.length})
          </button>
          <button className="btn" title="Lưu nhanh (Ctrl+S)" onClick={handleQuickSaveDrawing}>
            <Save size={12} /> Lưu
          </button>

          <div className="export-menu-wrap">
            <button
              className="btn btn-primary"
              onClick={() => setShowExportMenu((v) => !v)}
              title="Xuất file sản xuất"
            >
              <Download size={12} /> Xuất <ChevronDown size={11} />
            </button>
            {showExportMenu && (
              <div className="export-popover" onMouseLeave={() => setShowExportMenu(false)}>
                <button onClick={() => { setShowExportMenu(false); exportFile("step"); }}>
                  <span>STEP (ISO-10303)</span><small>CAD 3D</small>
                </button>
                <button onClick={() => { setShowExportMenu(false); exportFile("stl"); }}>
                  <span>STL Mesh</span><small>In 3D</small>
                </button>
                <button onClick={() => { setShowExportMenu(false); exportFile("3mf"); }}>
                  <span>3MF Package</span><small>Slicer</small>
                </button>
                <button onClick={() => { setShowExportMenu(false); exportFile("dxf"); }}>
                  <span>DXF 1:1 mm</span><small>Laser/CNC</small>
                </button>
              </div>
            )}
          </div>

          <button
            className="btn"
            style={{
              borderColor: showAiCopilot ? "rgba(129,140,248,0.8)" : "rgba(99,102,241,0.45)",
              color: showAiCopilot ? "#eef2ff" : "#c7d2fe",
              background: showAiCopilot ? "rgba(99,102,241,0.28)" : "rgba(99,102,241,0.12)",
            }}
            title="AI Design Co-Pilot"
            onClick={() => setShowAiCopilot((v) => !v)}
          >
            <Bot size={12} /> AI
          </button>
          <button
            className="btn"
            onClick={() => setFocusMode((v) => !v)}
            title={focusMode ? "Hiện các thanh công cụ hai bên" : "Ẩn thanh hai bên để xem toàn màn hình 3D"}
          >
            {focusMode ? <PanelLeftOpen size={13} /> : <PanelLeftClose size={13} />}
          </button>
        </div>
      </header>

      {recoveryOffer && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            padding: "5px 14px",
            background: "rgba(47, 129, 247, 0.14)",
            borderBottom: "1px solid rgba(47, 129, 247, 0.35)",
            fontSize: 11.5,
            color: "#e0f2fe",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <RotateCcw size={12} color="#60a5fa" />
            Phát hiện phiên tự lưu lúc <b>{formattedRecoveryTime}</b> ({recoveryOffer.projectName})
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <button
              className="btn btn-primary"
              style={{ padding: "2px 9px", fontSize: 11 }}
              onClick={handleRestoreAutosave}
            >
              <RotateCcw size={11} /> Khôi phục
            </button>
            <button
              className="btn"
              style={{ padding: "2px 7px", fontSize: 11 }}
              onClick={handleDismissAutosave}
            >
              <X size={11} /> Bỏ qua
            </button>
          </span>
        </div>
      )}

      <div className="studio-main-row">
        {/* Sleek Left Vertical Activity Rail */}
        <nav className="activity-rail" aria-label="Workspace navigation">
          <button className={`rail-btn ${activeTab === "cad_2d" ? "active" : ""}`} onClick={() => setActiveTab("cad_2d")} title="Tab 1: Bản vẽ 2D AutoCAD & Bản vẽ kỹ thuật 3 mặt chiếu">
            <PenTool size={16} /><span>2D</span>
          </button>
          <button className={`rail-btn ${activeTab === "solid_3d" ? "active" : ""}`} onClick={() => openSolid3DTab()} title="Tab 2: Dựng khối 3D tham số SolidWorks / Fusion">
            <Box size={16} /><span>3D</span>
          </button>
          <button className={`rail-btn ${activeTab === "assembly_3d" ? "active" : ""}`} onClick={() => setActiveTab("assembly_3d")} title="Tab 3: Lắp ghép 3D & đi dây">
            <Layers size={16} /><span>Lắp</span>
            {assemblyItems.length > 0 && <i className="rail-badge">{assemblyItems.length}</i>}
          </button>
          <button className={`rail-btn ${activeTab === "sim_4d" ? "active" : ""}`} onClick={() => setActiveTab("sim_4d")} title="Tab 4: Mô phỏng MuJoCo, Lực & Hầm gió CFD">
            <Activity size={16} /><span>Sim</span>
          </button>
          <button className={`rail-btn ${activeTab === "math_lab" ? "active" : ""}`} onClick={() => setActiveTab("math_lab")} title="Tab 5: MathLab, Robotics 3D & Kalman EKF">
            <Calculator size={16} /><span>Math</span>
          </button>
          <button className={`rail-btn ${activeTab === "advisor_6" ? "active" : ""}`} onClick={() => setActiveTab("advisor_6")} title="Tab 6: Tư vấn Động cơ / Pin / Cảm biến / Vật liệu">
            <Award size={16} /><span>Chọn</span>
          </button>
          <button className={`rail-btn ${activeTab === "slam_7" ? "active" : ""}`} onClick={() => setActiveTab("slam_7")} title="Tab 7: Gazebo Harmonic + RViz2 Live">
            <Radar size={16} /><span>SLAM</span>
          </button>
          <button className={`rail-btn ${activeTab === "pcb_8" ? "active" : ""}`} onClick={() => setActiveTab("pcb_8")} title="Tab 8: Mạch điện tử, PCB 2 lớp & 3D PCBA">
            <CircuitBoard size={16} /><span>PCB</span>
          </button>
          <div className="rail-spacer" />
          <button className="rail-btn" onClick={() => setFocusMode((v) => !v)} title={focusMode ? "Mở lại thanh công cụ" : "Thu gọn thanh công cụ (Focus 3D)"}>
            {focusMode ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            <span>{focusMode ? "Mở" : "Gọn"}</span>
          </button>
        </nav>

        <div className="studio-workspace-host">

      {activeTab === "cad_2d" && activePart && (
        <Tab2DWorkspace
          parts={parts}
          activePart={activePart}
          onSelectPart={setActivePartId}
          onAddPart={handleAddPart}
          onDuplicatePart={handleDuplicatePart}
          onRenamePart={handleRenamePart}
          onDeletePart={handleDeletePart}
          savedProjectCount={savedProjects.length}
          onOpenSavedDrawings={() => setShowSavedDrawings(true)}
          onQuickSaveDrawing={handleQuickSaveDrawing}
          onSelectSketch={(skId) => patchActivePart({ activeSketchId: skId })}
          onAddSketch={handleAddSketch}
          onDeleteSketch={handleDeleteSketch}
          onUpdateActiveEntities={handleUpdateActiveEntities}
          onUpdateParameters={(params) => patchActivePart(applyParametersToPart(activePart, params))}
          unit={unit}
          onChangeUnit={setUnit}
          paperSheet={paperSheet}
          onChangePaperSheet={setPaperSheet}
          titleBlock={titleBlock}
          onChangeTitleBlock={setTitleBlock}
          threadSize={threadSize}
          holeFit={holeFit}
          onChangeThreadSize={setThreadSize}
          onChangeHoleFit={setHoleFit}
          onChangeKerfMm={(v) => patchActivePart({ kerfMm: v })}
          standards={standards}
          libraryItems={libraryItems}
          onRefreshLibraries={refreshLibraries}
          onStatus={setStatusMsg}
          cadResponse={activeResp}
          viewMode={tab2dViewMode}
          onChangeViewMode={setTab2dViewMode}
          pendingFaceSketch={pendingFaceSketch}
          onFinishFaceSketch={handleFinishFaceSketch}
          onCancelFaceSketch={handleCancelFaceSketch}
          onExportDxf={() => exportFile("dxf")}
          onGoTo3D={openSolid3DTab}
        />
      )}

      <Suspense
        fallback={
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "#94a3b8", fontSize: 13 }}>
            Đang tải phân hệ làm việc...
          </div>
        }
      >
        {activeTab === "solid_3d" && activePart && (
          <Tab3DWorkspace
            parts={parts}
            activePart={activePart}
            onSelectPart={setActivePartId}
            onDuplicatePart={handleDuplicatePart}
            onPatchActivePart={patchActivePart}
            savedProjectCount={savedProjects.length}
            onOpenSavedDrawings={() => setShowSavedDrawings(true)}
            onQuickSaveDrawing={handleQuickSaveDrawing}
            unit={unit}
            threadSize={threadSize}
            holeFit={holeFit}
            libraryItems={libraryItems}
            materials={materials}
            standards={standards}
            cadResponse={activeResp}
            meshData={activeMeshData}
            physics={activeResp?.physics ?? null}
            loadingCad={loadingCad}
            engineError={engineError}
            onRefreshLibraries={refreshLibraries}
            onStatus={setStatusMsg}
            onRebuild={rebuildActivePart}
            onExport={exportFile}
            onBackTo2D={() => setActiveTab("cad_2d")}
            onOpenTechnicalDrawing={() => {
              setTab2dViewMode("ortho_3view");
              setActiveTab("cad_2d");
            }}
            onStartFreeformFaceSketch={handleStartFreeformFaceSketch}
            onSendToAssembly={handleSendPartToAssembly}
            suggestedFemForceN={suggestedFemForceN}
            onFemResultChange={setLastFemResult}
          />
        )}

        {activeTab === "assembly_3d" && (
          <TabAssemblyWorkspace
            parts={parts}
            hardwareParts={hardwareParts}
            libraryItems={libraryItems}
            assemblyItems={assemblyItems}
            onUpdateAssemblyItems={setAssemblyItems}
            assemblyWires={assemblyWires}
            onUpdateAssemblyWires={setAssemblyWires}
            mates={assemblyMates}
            onUpdateMates={setAssemblyMates}
            onOpenTemplates={() => setShowTemplates(true)}
            activeMjcfPose={activeMjcfInfo.pose}
            activeMjcfPoses={activeMjcfInfo.poses}
            onSwitchMjcfPose={handleSwitchMjcfPose}
            onProjectMountingHoles={handleProjectMountingHoles}
            unit={unit}
            onRefreshLibraries={refreshLibraries}
            onStatus={setStatusMsg}
          />
        )}

        {activeTab === "sim_4d" && (
          <TabSimWorkspace
            assemblyItems={assemblyItems}
            hardwareParts={hardwareParts}
            materials={materials}
            deployedControllers={deployedControllers}
            activeMathControllerId={activeMathControllerId}
            initialResult={lastSimResult}
            onResultChange={setLastSimResult}
            onSendForceToFem={(f) => {
              setSuggestedFemForceN(f);
              setActiveTab("solid_3d");
              setStatusMsg(`Đã chuyển lực đỉnh ${f} N từ Tab 4 sang FEM 3D ở Tab 2`);
            }}
            onRefreshLibraries={refreshLibraries}
            onStatus={setStatusMsg}
          />
        )}

        {activeTab === "math_lab" && (
          <TabMathLabWorkspace
            initialResult={lastMathResult}
            assemblyItems={assemblyItems}
            onResultChange={setLastMathResult}
            onControllerDeployed={(ctrl, switchToTab4) => {
              setDeployedControllers((prev) => {
                const filtered = prev.filter((c) => c.id !== ctrl.id);
                return [ctrl, ...filtered];
              });
              setActiveMathControllerId(ctrl.id);
              if (switchToTab4) setActiveTab("sim_4d");
            }}
            onStatus={setStatusMsg}
          />
        )}

        {activeTab === "advisor_6" && (
          <TabAdvisorWorkspace
            activePart={activePart}
            simResult={lastSimResult}
            femResult={lastFemResult}
            mathResult={lastMathResult}
            initialResult={lastAdvisorResult}
            onResultChange={setLastAdvisorResult}
            onApplyMaterial={handleApplyRecommendedMaterial}
            onAddHardwareBundle={handleAddRecommendedHardware}
            onStatus={setStatusMsg}
          />
        )}

        {activeTab === "slam_7" && (
          <TabSlamWorkspace
            assemblyItems={assemblyItems}
            initialResult={lastSlamResult}
            onResultChange={setLastSlamResult}
            worldSnapshot={slamWorldSnapshot}
            onWorldSnapshotChange={setSlamWorldSnapshot}
            onStatus={setStatusMsg}
          />
        )}

        {activeTab === "pcb_8" && (
          <TabPcbWorkspace
            assemblyItems={assemblyItems}
            assemblyWires={assemblyWires}
            initialDoc={pcbDoc}
            onDocChange={setPcbDoc}
            onStatus={setStatusMsg}
          />
        )}
      </Suspense>
        </div>
      </div>

      {showTemplates && (
        <RobotTemplatesModal
          templates={ROBOT_TEMPLATES}
          importedTemplates={importedTemplates}
          loadingId={loadingTemplateId}
          onClose={() => setShowTemplates(false)}
          onLoadTemplate={handleLoadRobotTemplate}
          onLoadImportedTemplate={handleLoadImportedTemplate}
          onRefreshCatalog={refreshLibraries}
          onStatus={setStatusMsg}
        />
      )}

      {showSavedDrawings && (
        <SavedDrawingsModal
          savedProjects={savedProjects}
          currentProjectName={currentProjectName}
          activePartName={activePart?.name ?? "Chi tiết 1"}
          onClose={() => setShowSavedDrawings(false)}
          onSaveFullProject={handleSaveProjectToDisk}
          onSaveSinglePart={handleSaveSinglePartToDisk}
          onOpenProject={handleOpenSavedProject}
          onMergePartsFromProject={handleMergePartsFromSavedProject}
          onDeleteProject={handleDeleteSavedProject}
          onExportJsonFile={handleSaveProject}
          onImportJsonFile={() => fileInputRef.current?.click()}
        />
      )}

      {showCommandPalette && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(2, 6, 23, 0.65)",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            paddingTop: 92,
            zIndex: 1200,
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowCommandPalette(false);
          }}
        >
          <div
            style={{
              width: "min(560px, 92vw)",
              background: "#0f172a",
              border: "1px solid #334155",
              borderRadius: 10,
              boxShadow: "0 20px 60px rgba(0, 0, 0, 0.55)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 12px",
                borderBottom: "1px solid #1e293b",
              }}
            >
              <Search size={15} color="#38bdf8" />
              <input
                ref={paletteInputRef}
                value={paletteQuery}
                onChange={(e) => {
                  setPaletteQuery(e.target.value);
                  setPaletteActiveIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setPaletteActiveIdx((idx) =>
                      filteredPaletteCommands.length > 0 ? (idx + 1) % filteredPaletteCommands.length : 0
                    );
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setPaletteActiveIdx((idx) =>
                      filteredPaletteCommands.length > 0
                        ? (idx - 1 + filteredPaletteCommands.length) % filteredPaletteCommands.length
                        : 0
                    );
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    executePaletteCommand(filteredPaletteCommands[paletteActiveIdx]);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setShowCommandPalette(false);
                  }
                }}
                placeholder="Tìm lệnh nhanh: extrude, loft, pattern, boss, split, shell, step..."
                style={{
                  flex: 1,
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  color: "#f1f5f9",
                  fontSize: 13,
                }}
              />
              <button
                className="btn"
                style={{ padding: "2px 6px", fontSize: 11 }}
                onClick={() => setShowCommandPalette(false)}
                title="Đóng (Esc)"
              >
                <X size={12} />
              </button>
            </div>
            <div style={{ maxHeight: 360, overflowY: "auto", padding: 6 }}>
              {filteredPaletteCommands.length === 0 ? (
                <div style={{ padding: "18px 12px", textAlign: "center", color: "#94a3b8", fontSize: 12 }}>
                  Không tìm thấy lệnh phù hợp với "{paletteQuery}"
                </div>
              ) : (
                filteredPaletteCommands.map((cmd, idx) => {
                  const active = idx === paletteActiveIdx;
                  return (
                    <button
                      key={cmd.id}
                      onMouseEnter={() => setPaletteActiveIdx(idx)}
                      onClick={() => executePaletteCommand(cmd)}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        padding: "7px 10px",
                        border: "none",
                        borderRadius: 6,
                        cursor: "pointer",
                        textAlign: "left",
                        background: active ? "rgba(56, 189, 248, 0.18)" : "transparent",
                        color: active ? "#f8fafc" : "#cbd5e1",
                        fontSize: 12,
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        <span
                          style={{
                            fontSize: 10,
                            padding: "1px 6px",
                            borderRadius: 4,
                            background: "#1e293b",
                            color: "#7dd3fc",
                          }}
                        >
                          {cmd.group}
                        </span>
                        <span>{cmd.label}</span>
                      </span>
                      <span style={{ fontSize: 10, color: "#64748b", fontFamily: "monospace" }}>
                        {cmd.hint}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "6px 12px",
                borderTop: "1px solid #1e293b",
                fontSize: 10,
                color: "#64748b",
              }}
            >
              <span>Phím tắt: S / Ctrl+K mở bảng lệnh</span>
              <span>Lên/Xuống: Chọn | Enter: Chạy | Esc: Đóng</span>
            </div>
          </div>
        </div>
      )}

      {showAiCopilot && (
        <Suspense fallback={null}>
          <AiCopilotDrawer
            open={showAiCopilot}
            onClose={() => setShowAiCopilot(false)}
            currentContext={aiCurrentContext}
            onApplyDesign={handleApplyAiDesign}
            onApplyPipeline={handleApplyAiPipeline}
            onSwitchTab={(tab) => {
              if (tab === "solid_3d") openSolid3DTab();
              else setActiveTab(tab);
            }}
            onStatus={setStatusMsg}
          />
        </Suspense>
      )}

      <footer className="statusbar">
        <span>
          <span
            className="status-dot"
            style={{ background: engineOnline ? "#22c55e" : "#ef4444" }}
          />
          {statusMsg}
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {isNativeDesktopApp() && (
            <>
              <button
                className="tool-btn"
                style={{ padding: "1px 6px", fontSize: 10 }}
                onClick={() => openWorkspaceFolder("workspace/exports")}
                title="Mở thư mục workspace/exports trong Windows Explorer"
              >
                <FolderOpen size={10} /> Thư mục xuất
              </button>
              <span style={{ color: "#38bdf8", fontWeight: 600 }}>PC App (WebView2)</span>
              <span>|</span>
            </>
          )}
          Đơn vị: <b>{unit}</b>
          {" | "}Chi tiết: <b>{parts.length}</b>
          {" | "}OpenCascade:{" "}
          <b style={{ color: engineOnline ? "#86efac" : "#fca5a5" }}>
            {engineOnline ? "Sẵn sàng" : "Ngoại tuyến"}
          </b>
          {" | "}Bộ nhớ đệm:{" "}
          <b>
            {cacheInfo
              ? `${cacheInfo.hit ? "Trúng (HIT)" : "Tính mới"} (${Math.round((cacheInfo.hit_rate ?? 0) * 100)}%)`
              : "—"}
          </b>
        </span>
      </footer>
    </div>
  );
}
